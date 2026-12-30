// Der sichtbare Mauszeiger des Agenten.
//
// Diese Datei entscheidet darüber, ob der Agent wie eine arbeitende KI wirkt
// oder wie ein Skript, das Zustände umschaltet. Sie kennt die Website nicht -
// sie bekommt ein DOM-Element und faehrt es an. Was angefahren wird, legt
// agent/werkzeuge.js fest.
//
// Grundsatz: Der Zeiger loest echte Ereignisse aus (pointerdown, mousedown,
// mouseup, click) an den tatsaechlichen Koordinaten. Kein element.click() als
// Abkuerzung, sonst laufen Handler ins Leere, die an pointerdown haengen.

const Zeiger = {
  /* --- Stellschrauben ---------------------------------------------------
     Alle Zeiten haengen an `tempo`. Fuer Pilottests laesst sich damit die
     ganze Choreografie beschleunigen, ohne vierzig Zahlen anzufassen.
     Im Experiment wird dieser Wert eingefroren.                          */
  tempo: 1.0,

  el: null,          // der Zeiger selbst
  ring: null,        // Klickring
  x: 0,
  y: 0,
  aktiv: false,      // faehrt gerade eine Aktion
  abbruch: false,    // Nutzer hat uebernommen
  driftId: null,

  /* ==================================================================
     Aufbau
     ================================================================== */

  mount() {
    if (this.el) return;

    const huelle = document.createElement("div");
    huelle.id = "agentZeiger";
    huelle.setAttribute("aria-hidden", "true");
    huelle.innerHTML = `
      <svg viewBox="0 0 24 24" width="22" height="22">
        <path d="M4 2 L4 19 L8.5 14.5 L11.5 21 L14 20 L11 13.5 L18 13.5 Z"
              fill="#0f6e5c" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
      </svg>
      <span class="agent-zeiger-marke">Assistent</span>`;
    document.body.appendChild(huelle);
    this.el = huelle;

    const ring = document.createElement("div");
    ring.id = "agentKlickring";
    ring.setAttribute("aria-hidden", "true");
    document.body.appendChild(ring);
    this.ring = ring;

    // Startposition: der Sitzplatz des Agenten, also unten am Panel. Von dort
    // faehrt er los, wenn er das erste Mal etwas tut.
    const rail = document.getElementById("agentRail");
    const kasten = rail ? rail.getBoundingClientRect() : null;
    this.setzePosition(
      kasten ? kasten.right - 26 : 60,
      kasten ? kasten.bottom - 120 : window.innerHeight - 120,
    );
  },

  // Nach einem Seitenwechsel erscheint der Zeiger dort, wo er vorher stand.
  // Ohne das springt er bei jedem Klick auf "Details ansehen" in die Mitte
  // und der ganze Eindruck ist zerstoert.
  wiederherstellen(pos) {
    this.mount();
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
      this.setzePosition(pos.x, pos.y);
      this.zeigen();
    }
  },

  position() {
    return { x: this.x, y: this.y };
  },

  setzePosition(x, y) {
    this.x = x;
    this.y = y;
    if (this.el) this.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (this.ring) this.ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  },

  /* In Arm B bleibt der Zeiger unsichtbar (25.10.2026).
     ------------------------------------------------------------------
     Er fahrt weiter, haelt weiter an und braucht weiter dieselbe Zeit -
     die Choreografie ist identisch, nur sieht man sie nicht. Das ist der
     Kern des Aufbaus: Was der Agent tut, bleibt gleich, nur die Sicht
     darauf wird genommen. Die Sperre sitzt hier an EINER Stelle, in
     zeigen(), und nicht an den vier Aufrufern - sonst waere ein
     fuenfter Aufruf irgendwann ein unbemerktes Leck. */
  armB() {
    return typeof document !== "undefined" && document.body
      && document.body.classList.contains("agent-fenster");
  },
  zeigen() { if (this.armB()) return; this.el?.classList.add("sichtbar"); },
  verbergen() { this.el?.classList.remove("sichtbar"); },

  /* ==================================================================
     Zeitliches
     ================================================================== */

  ms(wert) { return wert / this.tempo; },

  warte(dauer) {
    // Im Hintergrundtab drosselt der Browser setTimeout auf bis zu eine Minute.
    // Der Agent bliebe dann mitten im Lauf stehen - etwa mit geoeffnetem
    // Belegungsfeld und halb eingestellter Suche - und waere nach der Rueckkehr
    // in einem Zustand, den niemand mehr versteht. Also im Hintergrund ohne
    // Pause weiterarbeiten: sehen kann die Bewegung dort ohnehin niemand,
    // und der Lauf kommt sauber zu Ende.
    if (document.hidden) return Promise.resolve();
    return new Promise((fertig) => {
      // Fenster zu schmal (start.js, fensterWaechter): weiter erst, wenn es wieder breit ist
      const weiter = () => (document.body?.classList.contains("fenster-zu-schmal") && !this.abbruch && !document.hidden
        ? setTimeout(weiter, 250) : fertig());
      setTimeout(weiter, this.ms(dauer));
    });
  },

  // Streuung um einen Wert, damit nichts im exakten Takt passiert
  streu(mitte, spanne) {
    return mitte + (Math.random() * 2 - 1) * spanne;
  },

  /* ==================================================================
     Bewegung
     ================================================================== */

  // Lineare Bewegung liest sich sofort als Maschine. Deshalb eine leichte
  // Kurve ueber eine quadratische Bezier, dazu Beschleunigen und Abbremsen.
  async bewegeZu(zielX, zielY, { ueberschwingen = true, faktor = 1 } = {}) {
    this.mount();
    this.zeigen();
    this.driftStoppen();

    const startX = this.x;
    const startY = this.y;
    const dx = zielX - startX;
    const dy = zielY - startY;
    const distanz = Math.hypot(dx, dy);
    if (distanz < 2) return;

    // Kurze Wege schnell, lange spuerbar - aber gedeckelt, sonst wirkt es zaeh
    const dauer = Math.min(900, 160 + distanz * 0.35) * faktor;   // faktor < 1: Regler und Haken in Reihe (11.12.2026)

    // Kontrollpunkt seitlich versetzt: senkrecht zur Strecke, Staerke waechst
    // mit der Distanz, Richtung zufaellig. Das ergibt die Kurve.
    const seite = Math.random() < 0.5 ? 1 : -1;
    const bauch = Math.min(distanz * 0.18, 90) * seite;
    const mx = startX + dx / 2 - (dy / distanz) * bauch;
    const my = startY + dy / 2 + (dx / distanz) * bauch;

    // Ueberschwingen: bei langen Wegen ein paar Pixel ueber das Ziel hinaus
    // und zurueck. Das ist der Effekt, der am meisten ausmacht.
    const ueber = ueberschwingen && distanz > 220;
    const uX = ueber ? zielX + (dx / distanz) * this.streu(6, 2) : zielX;
    const uY = ueber ? zielY + (dy / distanz) * this.streu(6, 2) : zielY;

    await this.entlangBezier(startX, startY, mx, my, uX, uY, dauer);
    if (ueber) {
      await this.entlangBezier(uX, uY, uX, uY, zielX, zielY, 130);
    }
  },

  entlangBezier(x0, y0, cx, cy, x1, y1, dauer) {
    const gesamt = this.ms(dauer);

    // In einem Hintergrundtab liefert requestAnimationFrame keine Bilder mehr.
    // Ohne diesen Ausstieg bliebe der Agent stehen, sobald jemand den Tab
    // wechselt - und waere nach der Rueckkehr fuer immer eingefroren.
    if (document.hidden) {
      this.setzePosition(x1, y1);
      return Promise.resolve();
    }

    return new Promise((fertig) => {
      const start = performance.now();
      let beendet = false;
      const abschliessen = () => {
        if (beendet) return;
        beendet = true;
        clearTimeout(notausId);
        fertig();
      };
      // Zweiter Sicherungsgurt: Wird der Tab mitten in der Bewegung versteckt,
      // springt der Zeiger ans Ziel und der Ablauf laeuft weiter.
      const notausId = setTimeout(() => {
        this.setzePosition(x1, y1);
        abschliessen();
      }, gesamt + 1200);

      const schritt = (jetzt) => {
        if (this.abbruch || beendet) return abschliessen();
        const t = Math.min(1, (jetzt - start) / gesamt);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const g = 1 - e;
        this.setzePosition(
          g * g * x0 + 2 * g * e * cx + e * e * x1,
          g * g * y0 + 2 * g * e * cy + e * e * y1,
        );
        if (t < 1) requestAnimationFrame(schritt); else abschliessen();
      };
      requestAnimationFrame(schritt);
    });
  },

  /* ==================================================================
     Sichtfeld
     ================================================================== */

  /* Was "im Blick" heisst.
     ------------------------------------------------------------------
     Hier stand ein Rand von 60 Pixeln oben und 40 unten: Alles
     dazwischen galt als sichtbar, also auch ein Knopf, der gerade noch
     am unteren Rand klebt. Der Zeiger scrollte dann nicht, klickte am
     Bildrand, und man sah ihm nicht zu. Gemeldet am 02.10.2026:
     "Manchmal waehlt er Filter aus, und dann sieht man die Maus quasi
     gar nicht, waehrend er diese Filter auswaehlt."

     Jetzt ein Komfortband um die Mitte. Was ausserhalb liegt, wird in
     die Mitte geholt - die Kamera geht also mit dem Zeiger mit. Ein
     Element, das hoeher ist als das Band (eine ganze Filterspalte),
     kann nicht hineinpassen; bei ihm zaehlt, dass sein Anfang im oberen
     Halbbild steht. */
  imBlick(el) {
    const k = el.getBoundingClientRect();
    const h = window.innerHeight || 800;
    const oben = Math.max(60, h * 0.2);
    const unten = h * 0.82;
    if (k.height > unten - oben) return k.top >= 0 && k.top <= h * 0.5;
    return k.top >= oben && k.bottom <= unten;
  },

  // Ein Element, das nicht gezeichnet ist (display none, ausgeblendeter
  // Reiter), hat keine Flaeche - ein Klick darauf ginge an 0/0. Solche
  // Elemente bedient der Zeiger nicht.
  sichtbar(el) {
    if (!el || !el.isConnected) return false;
    const k = el.getBoundingClientRect();
    if (k.width < 2 || k.height < 2) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none";
  },

  // Ein Agent, der auf etwas klickt, das man nicht sieht, zerstoert die
  // Illusion. Also erst scrollen, warten bis es steht, dann anfahren.
  async insBlickfeld(el) {
    if (this.imBlick(el)) return;
    /* Beim Durchscrollen einer Liste nie zurueck nach oben (17.12.2026, Tom:
       "zurueck scrollen soll er nicht, sowohl bei den Haeusern als auch bei
       den Bewertungen"). Steht die Haltekarte schon etwas zu weit oben, liest
       er sie dort, wo sie ist - solange sie noch sichtbar ist. */
    if (this.nurAbwaerts) {
      const k0 = el.getBoundingClientRect();
      const h0 = window.innerHeight || 800;
      if ((k0.top + Math.min(k0.height, h0) / 2) - h0 / 2 < 0 && k0.bottom > 60) {
        try { if (typeof Kern !== "undefined") Kern.notieren?.("nicht_zurueckgescrollt", { oben: Math.round(k0.top) }); } catch { /* egal */ }
        return;
      }
    }
    /* Hoeher als der Bildschirm: der Anfang gehoert ins Bild. Zentriert lag er weit
       darueber, und der Zeiger fuhr aus dem Bild (28.12.2026, Tom). */
    const hoch = el.getBoundingClientRect().height > (window.innerHeight || 800) * 0.6;
    if (hoch) window.scrollBy({ top: el.getBoundingClientRect().top - Math.max(90, (window.innerHeight || 800) * 0.15), behavior: "smooth" });
    else el.scrollIntoView({ behavior: "smooth", block: "center" });
    /* Warten, bis das ELEMENT steht, nicht nur das Fenster (21.11.2026).
       Gemessen in der Trefferliste bei 1500 x 1130: Der Zielpunkt fuer
       "Fruehstueck" wurde bei 799 Pixeln berechnet, geklickt wurde, als
       die Zeile bei 550 stand. Die Filterspalte hat einen eigenen
       Scrollbereich und rollte noch weich nach, waehrend das Fenster
       laengst stand - `warteAufScrollende` sah nur das Fenster, und der
       Zeiger fuhr auf ein Ziel, das sich noch bewegte. */
    await this.warteBisRuhig(el);
    /* Zweiter Anlauf, wenn das Element in einem eigenen Scrollbereich
       sitzt: `scrollIntoView` bewegt dann nur diesen Bereich, und das
       Fenster bleibt stehen - der Zeiger faehrt trotzdem ans Ziel, nur
       sieht man ihn nicht. Dann wird das Fenster selbst nachgezogen. */
    if (hoch || this.imBlick(el) || this.abbruch) return;
    const k = el.getBoundingClientRect();
    const h = window.innerHeight || 800;
    const versatz = (k.top + k.height / 2) - h / 2;
    if (Math.abs(versatz) > 30) {
      window.scrollBy({ top: versatz, behavior: "smooth" });
      await this.warteBisRuhig(el);
    }
  },

  /* Hat sich das Ziel waehrend der Fahrt bewegt (nachrollender Bereich,
     neu gezeichnete Liste), wird einmal nachgezielt - sonst klickt der
     Zeiger sichtbar neben die Stelle, die tatsaechlich reagiert. */
  async nachzielen(el, ziel) {
    const k = el.getBoundingClientRect();
    if (ziel.x >= k.left && ziel.x <= k.right && ziel.y >= k.top && ziel.y <= k.bottom) return ziel;
    await this.warteBisRuhig(el);
    const neu = this.zielpunkt(el);
    await this.bewegeZu(neu.x, neu.y, { ueberschwingen: false });
    return neu;
  },

  // Bis ein Element fuenf Bilder lang an derselben Stelle steht - egal,
  // welcher Scrollbereich es bewegt. Notausstieg nach 1,5 Sekunden; im
  // Hintergrundtab gibt es keine Bilder, dort geht es sofort weiter.
  warteBisRuhig(el) {
    if (document.hidden || !el) return Promise.resolve();
    return new Promise((fertig) => {
      let letzte = el.getBoundingClientRect().top;
      let ruhe = 0;
      const notaus = setTimeout(fertig, 1500);
      const pruefen = () => {
        if (this.abbruch) { clearTimeout(notaus); return fertig(); }
        const jetzt = el.getBoundingClientRect().top;
        if (Math.abs(jetzt - letzte) < 1) {
          if (++ruhe > 4) { clearTimeout(notaus); return fertig(); }
        } else {
          ruhe = 0;
        }
        letzte = jetzt;
        requestAnimationFrame(pruefen);
      };
      requestAnimationFrame(pruefen);
    });
  },

  warteAufScrollende() {
    if (document.hidden) return Promise.resolve();
    return new Promise((fertig) => {
      let letzte = window.scrollY;
      let ruhe = 0;
      const pruefen = () => {
        if (this.abbruch) return fertig();
        if (Math.abs(window.scrollY - letzte) < 1) {
          if (++ruhe > 3) return fertig();
        } else {
          ruhe = 0;
        }
        letzte = window.scrollY;
        requestAnimationFrame(pruefen);
      };
      requestAnimationFrame(pruefen);
      setTimeout(fertig, 1200);   // Notausstieg, falls der Scroll haengt
    });
  },

  // Zielpunkt streuen: millimetergenaue Treffer in der Elementmitte wirken
  // maschinell. Plus/minus 15 Prozent der Groesse, aber innerhalb des Rands.
  zielpunkt(el) {
    const k = el.getBoundingClientRect();
    return {
      x: k.left + k.width / 2 + this.streu(0, Math.min(k.width * 0.15, 14)),
      y: k.top + k.height / 2 + this.streu(0, Math.min(k.height * 0.15, 8)),
    };
  },

  /* ==================================================================
     Klicken
     ================================================================== */

  async klicke(el, { hinweis = "" } = {}) {
    if (!el || this.abbruch) return false;
    if (!this.sichtbar(el)) { console.warn("Zeiger: Element nicht sichtbar", el); return false; }
    this.aktiv = true;

    await this.insBlickfeld(el);
    if (this.abbruch) return false;

    let ziel = this.zielpunkt(el);
    await this.bewegeZu(ziel.x, ziel.y);
    if (this.abbruch) return false;
    ziel = await this.nachzielen(el, ziel);
    if (this.abbruch) return false;

    // Menschen klicken nicht in dem Moment, in dem der Zeiger ankommt
    el.classList.add("agent-hover");
    if (hinweis) this.beschrifte(hinweis);
    await this.warte(this.streu(185, 65));
    if (this.abbruch) { el.classList.remove("agent-hover"); return false; }

    this.klickringZeigen();
    this.el.classList.add("drueckt");
    await this.warte(70);

    this.echterKlick(el, ziel.x, ziel.y);

    await this.warte(90);
    this.el.classList.remove("drueckt");
    el.classList.remove("agent-hover");
    this.beschrifte("");
    this.aktiv = false;
    return true;
  },

  // Die volle Ereigniskette an den echten Koordinaten. element.click() wuerde
  // Handler ueberspringen, die an pointerdown oder mousedown haengen.
  echterKlick(el, x, y) {
    const gemeinsam = {
      bubbles: true, cancelable: true, composed: true,
      clientX: x, clientY: y, view: window, button: 0,
    };
    el.dispatchEvent(new PointerEvent("pointerdown", { ...gemeinsam, pointerType: "mouse", isPrimary: true }));
    el.dispatchEvent(new MouseEvent("mousedown", gemeinsam));
    el.dispatchEvent(new PointerEvent("pointerup", { ...gemeinsam, pointerType: "mouse", isPrimary: true }));
    el.dispatchEvent(new MouseEvent("mouseup", gemeinsam));
    el.dispatchEvent(new MouseEvent("click", gemeinsam));
  },

  klickringZeigen() {
    // Kein gruener Kreis neben dem Mauszeiger mehr (30.12.2026, Tom: "extrem verwirrend").
    // Der Klick bleibt am Zeiger selbst sichtbar (.drueckt).
    return;
    // Der Ring liegt auf z-index 8999, also ueber dem Vollbild-Chat - er
    // waere in Arm B das sichtbarste Leck von allen.
    if (this.armB()) return;
    if (!this.ring) return;
    this.ring.classList.remove("puls");
    void this.ring.offsetWidth;        // Neustart der Animation erzwingen
    this.ring.classList.add("puls");
  },

  /* ==================================================================
     Tippen
     ================================================================== */

  async tippe(el, text, { hinweis = "" } = {}) {
    if (!el || this.abbruch) return false;
    if (!this.sichtbar(el)) { console.warn("Zeiger: Element nicht sichtbar", el); return false; }
    this.aktiv = true;

    await this.insBlickfeld(el);
    const ziel = this.zielpunkt(el);
    await this.bewegeZu(ziel.x, ziel.y);
    if (this.abbruch) return false;

    if (hinweis) this.beschrifte(hinweis);
    this.klickringZeigen();
    this.echterKlick(el, ziel.x, ziel.y);
    el.focus();
    await this.warte(160);

    el.value = "";
    // Auch ein Leeren muss die Seite mitbekommen (20.11.2026) - sonst
    // haelt eine Vorschlagsliste am Feld noch das alte Wort fest
    if (!String(text).length) el.dispatchEvent(new Event("input", { bubbles: true }));
    for (const zeichen of String(text)) {
      if (this.abbruch) break;
      el.value += zeichen;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      await this.warte(this.streu(80, 26));
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));

    this.beschrifte("");
    this.aktiv = false;
    return true;
  },

  // Datumsfelder und Auswahlfelder werden nicht Zeichen fuer Zeichen bedient -
  // das entspricht auch im Browser nicht der Wirklichkeit.
  async setzeWert(el, wert, { hinweis = "" } = {}) {
    if (!el || this.abbruch) return false;
    if (!this.sichtbar(el)) { console.warn("Zeiger: Element nicht sichtbar", el); return false; }
    this.aktiv = true;

    await this.insBlickfeld(el);
    /* Regler werden am Knopf gegriffen und gezogen (10.12.2026, Ben,
       siebter Lauf): "Er ist ueber das Feld gehovert, aber hat den Cursor
       nicht richtig an die Position gepackt - und dann ist der Regler so
       magisch auf die richtige Stelle." Jetzt faehrt der Zeiger zum Knopf,
       drueckt, zieht in kleinen Schritten zum Zielwert und laesst los. */
    if (el.type === "range") return this.zieheRegler(el, wert, { hinweis });
    const ziel = this.zielpunkt(el);
    await this.bewegeZu(ziel.x, ziel.y);
    if (this.abbruch) return false;

    if (hinweis) this.beschrifte(hinweis);
    el.classList.add("agent-hover");
    await this.warte(this.streu(190, 60));

    this.klickringZeigen();
    el.value = wert;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));

    await this.warte(120);
    el.classList.remove("agent-hover");
    this.beschrifte("");
    this.aktiv = false;
    return true;
  },

  // Wo der Knopf eines Reglers bei einem Wert steht (Bildschirmpunkt)
  reglerPunkt(el, wert) {
    const k = el.getBoundingClientRect();
    const min = Number(el.min || 0), max = Number(el.max || 100);
    const anteil = max > min ? Math.min(1, Math.max(0, (Number(wert) - min) / (max - min))) : 0;
    const knopf = Math.min(18, k.height || 18);   // Knopfbreite: der Weg endet eine halbe Breite vor dem Rand
    return { x: k.left + knopf / 2 + anteil * Math.max(0, k.width - knopf), y: k.top + k.height / 2 };
  },

  /* Regler: Knopf anklicken, dann die Zielstelle auf der Leiste anklicken
     (11.12.2026 abends, Ben: "er muss ja den Cursor auch nicht schieben ...
     Er kann doch einfach auf den Cursor kurz klicken und dann den Cursor an
     die richtige Position klicken, ohne ihn zu verschieben ... wesentlich
     schneller"). Vorher zog er den Knopf in bis zu 18 Schritten. Der Name
     bleibt, damit alle Aufrufer gleich bleiben. */
  async zieheRegler(el, wert, { hinweis = "" } = {}) {
    const von = Number(el.value), nach = Number(wert);
    const start = this.reglerPunkt(el, von);
    await this.bewegeZu(start.x, start.y, { faktor: 0.6 });
    if (this.abbruch) { this.aktiv = false; return false; }
    if (hinweis) this.beschrifte(hinweis);
    el.classList.add("agent-hover");
    this.klickringZeigen();                    // 1. Klick: auf den Knopf
    await this.warte(this.streu(70, 15));
    const ziel = this.reglerPunkt(el, nach);
    await this.bewegeZu(ziel.x, ziel.y, { ueberschwingen: false, faktor: 0.5 });
    if (this.abbruch) { el.classList.remove("agent-hover"); this.aktiv = false; return false; }
    this.klickringZeigen();                    // 2. Klick: auf die Zielstelle
    el.value = String(wert);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    // Fuer die Abnahme (A2): erst der Knopf, dann die Zielstelle angeklickt
    try { if (typeof Kern !== "undefined") Kern.notieren?.("regler_gezogen", { regler: el.id || null, von, nach, art: "klick", klicks: 2, startX: Math.round(start.x), zielX: Math.round(ziel.x) }); } catch { /* ohne Kern */ }
    await this.warte(50);
    el.classList.remove("agent-hover");
    this.beschrifte("");
    this.aktiv = false;
    return !this.abbruch;
  },

  /* ==================================================================
     Lesen
     ================================================================== */

  // Der Agent "liest" einen Bereich: hinfahren, kurz verweilen, den Bereich
  // hervorheben. Ohne diese Geste wirken Aussagen ueber Bewertungen, als
  // kaemen sie aus dem Nichts.
  async lies(el, { dauer = 900, hinweis = "", zeile = false, faktor = 1 } = {}) {
    if (!el || this.abbruch) return false;
    this.aktiv = true;

    await this.insBlickfeld(el);
    const k = el.getBoundingClientRect();
    // zeile: ein einzelner Satz im Fliesstext - auf seine Mitte zeigen, nicht darunter
    const hf = window.innerHeight || 800, y = zeile ? k.top + Math.min(k.height / 2, 12) : k.top + 26;
    await this.bewegeZu(k.left + Math.min(k.width * 0.3, 120), Math.min(hf - 40, Math.max(70, y)), { faktor });   // faktor < 1: kuerzere Fahrt an Bewertungs-Halten (13.12.2026)
    if (this.abbruch) return false;

    el.classList.add("agent-liest");
    if (hinweis) this.beschrifte(hinweis);
    await this.warte(dauer);
    el.classList.remove("agent-liest");
    this.beschrifte("");
    this.aktiv = false;
    return true;
  },

  /* ==================================================================
     Beschriftung und Denkpause
     ================================================================== */

  // Kurzer Text neben dem Zeiger: "setze Filter", "oeffne Vale Dourado".
  // Macht jede Aktion nachvollziehbar, auch wenn man das Panel nicht liest.
  beschrifte(text) {
    const marke = this.el?.querySelector(".agent-zeiger-marke");
    if (marke) marke.textContent = text || "Assistent";
  },

  // Ein vollkommen stillstehender Zeiger wirkt eingefroren. Waehrend auf das
  // Modell gewartet wird, driftet er minimal.
  denkt(an = true) {
    this.mount();
    this.el.classList.toggle("denkt", an);
    if (an) {
      this.zeigen();
      if (this.driftId) return;
      const heimX = this.x;
      const heimY = this.y;
      const start = performance.now();
      const schritt = (jetzt) => {
        if (!this.el?.classList.contains("denkt")) return this.driftStoppen();
        const t = (jetzt - start) / 1000;
        this.setzePosition(
          heimX + Math.sin(t * 0.9) * 2.5,
          heimY + Math.cos(t * 0.7) * 2.0,
        );
        this.driftId = requestAnimationFrame(schritt);
      };
      this.driftId = requestAnimationFrame(schritt);
    } else {
      this.driftStoppen();
    }
  },

  driftStoppen() {
    if (this.driftId) cancelAnimationFrame(this.driftId);
    this.driftId = null;
    this.el?.classList.remove("denkt");
  },

  /* ==================================================================
     Uebernahme durch die teilnehmende Person
     ================================================================== */

  // Haelt die laufende Aktion an. Wird von der Uebernahme-Sperre gerufen.
  anhalten() {
    this.abbruch = true;
    this.aktiv = false;
    this.driftStoppen();
    document.querySelectorAll(".agent-hover, .agent-liest")
      .forEach((el) => el.classList.remove("agent-hover", "agent-liest"));
    this.beschrifte("");
  },

  freigeben() {
    this.abbruch = false;
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Zeiger };
