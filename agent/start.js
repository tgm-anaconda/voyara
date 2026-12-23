/* Einstieg in die Sitzung - Studienhinweis und Einwilligungsfenster
   ====================================================================
   Zwei Bildschirme, die jede teilnehmende Person nacheinander sieht:

     1. Studienhinweis   Worum es geht, wie lange es dauert, was mit
                         den Angaben passiert. Wie bei jeder Erhebung.
     2. Einwilligung     Ein Fenster in der Form, die man von jeder
                         Seite kennt - und darin die Wahl, wie weit
                         der Assistent gehen darf.

   Warum die Reihenfolge so ist
   -------------------------------------------------------------------
   Der Studienhinweis gehoert an den Anfang, weil ohne ihn niemand
   einwilligen kann. Er nennt das Thema, aber nicht die Fragestellung:
   "wie sich Einkaufen veraendert, wenn Aufgaben an Assistenten
   abgegeben werden koennen" sagt, worum es geht. "Wir messen, wie viel
   Sie abgeben" waere die halbe Antwort und wuerde genau das Verhalten
   erzeugen, das gemessen werden soll.

   Warum die Freigabewahl im Einwilligungsfenster steht
   -------------------------------------------------------------------
   Die Freigabestufe ist die abhaengige Variable: Wie viel
   Entscheidungsgewalt gibt jemand einem Agenten, den er nicht kennt?
   Solange die Stufe nur in einem Regler im Chatfenster steckt, misst
   man vor allem, wer den Regler entdeckt. Wer ihn uebersieht, bleibt
   auf dem Startwert und erzeugt einen Datenpunkt ueber ein
   Bedienelement statt ueber seine Bereitschaft.

   Hier wird die Wahl einmal ausdruecklich gestellt, bevor die Seite
   benutzbar ist - so, wie Einwilligungen im Netz eingeholt werden. Die
   Wahl ist nicht endgueltig: Der Regler im Chatfenster bleibt die ganze
   Sitzung ueber bedienbar. Damit gibt es zwei Messungen statt einer -
   die Bereitschaft vor dem ersten Kontakt und ihre Bewegung waehrend
   der Nutzung.

   Was gegen Verzerrung getan wird
   -------------------------------------------------------------------
   Nichts ist vorausgewaehlt. Ein gesetzter Haken wird uebernommen, und
   die Verteilung haette dann mehr mit dieser Voreinstellung zu tun als
   mit den Menschen.

   Die Reihenfolge der vier Stufen wird je Sitzung gedreht. Was oben
   steht, wird haeufiger gewaehlt; bei fester Reihenfolge waere dieser
   Effekt in allen Daten derselbe und nicht mehr herausrechenbar. Die
   Richtung wird protokolliert und laesst sich als Kontrollvariable
   pruefen.

   Die vier Beschreibungen sind gleich lang und gleich sachlich. Keine
   Stufe wird empfohlen, vor keiner wird gewarnt. "Bequem" bei der hohen
   oder "sicher" bei der niedrigen waere bereits die halbe Antwort.

   Der Cookie-Hinweis
   -------------------------------------------------------------------
   Er steht da, weil er zur Lage gehoert - eine Buchungsseite ohne ihn
   wirkt nicht echt. Sein Text ist trotzdem wahr: Die Seite legt
   tatsaechlich nur im sessionStorage ab, was fuer den Besuch noetig
   ist, und gibt nichts an Dritte. Eine erfundene Einwilligung waere
   eine Taeuschung, die nichts einbringt.

   Gebaut ist er nach dem, was solche Hinweise ueblicherweise ausmacht:
   eine Karte unten rechts, schmal, kurzer Text, Kategorien mit
   Auswahlfeldern, darunter eine Schaltflaeche und die kleinen Verweise.
   Die Ecke unten rechts ist der Quasi-Standard; auf dem Handy nimmt die
   Karte die Breite ein.

   Die Good-Practice-Leitlinien des Bundesjustizministeriums zum
   Einwilligungsmanagement verlangen dabei genau das, was die Erhebung
   ohnehin braucht: prominent, aber nicht bildschirmfuellend; keine
   Vorauswahl von Kategorien; alle Handlungsoptionen optisch
   gleichberechtigt, ohne dass eine durch Farbe oder Groesse bevorzugt
   wird. Fuer die Freigabestufen heisst das: vier gleich gestaltete
   Zeilen, gleich lange Beschreibungen, nichts hervorgehoben. Was
   rechtlich gegen Nudging gedacht ist, haelt hier den Messwert sauber.
   ================================================================== */

/* Angaben zur Erhebung. Hier eintragen, was auf dem Hinweis stehen
   soll - der Rest des Textes bleibt davon unberuehrt. */
const STUDIE = {
  rahmen: "Bachelorarbeit",
  hochschule: "",                 // z.B. "Universität Musterstadt" - leer: wird weggelassen
  kontakt: "tomg.m@icloud.com",   // Mailadresse für Rückfragen - leer: wird weggelassen
  dauerMinuten: 15,              // 16.12.2026: 20 -> 15 (eine Aufgabe, ein Bogen; Agent 8-10 Min.) - nach dem Pilot pruefen
  gutscheine: 2,                  // Verlosung unter allen, die abschliessen
  gutscheinWert: 20,              // Euro je Gutschein
  /* Der Rahmen fuer die Reise (Ben, 06.12.2026): steht nur in der Aufgabe,
     der Agent sieht ihn nicht. Soll verhindern, dass Leute sich ein sehr
     knappes Budget setzen und dann kaum Haeuser bleiben - und trotzdem
     offen lassen, dass eine guenstigere Reise genauso richtig ist. */
  reisebudget: 5000,
  /* Das Beispielkonto (Ben, 06.12.2026): offensichtlich erfundene Daten,
     damit niemand eigene Angaben eintraegt. Der Agent traegt sie beim
     Buchen ein; die E-Mail fuer die Verlosung kommt erst ganz am Ende. */
  beispielkonto: { vorname: "Max", nachname: "Mustermann", mail: "max.mustermann@example.com" },
};

const Startbildschirm = {
  SCHLUESSEL: "voyara_start_erledigt",

  erledigt() {
    try { return sessionStorage.getItem(this.SCHLUESSEL) === "1"; } catch { return false; }
  },

  merken() {
    try { sessionStorage.setItem(this.SCHLUESSEL, "1"); } catch { /* egal */ }
  },

  /* Rueckfall ohne Studienablauf (studie.js nicht eingebunden): beide
     Bildschirme nacheinander. Mit Studienablauf ruft studie.js die
     beiden Bildschirme einzeln auf, mit Konto und Aufgabe dazwischen. */
  zeigen(stufen, fertig) {
    this.hinweisZeigen((hinweisMessung) => {
      this.einwilligungZeigen(stufen, (stufe, messung) => {
        this.merken();
        document.body.classList.remove("startschirm-offen");
        fertig(stufe, { ...hinweisMessung, ...messung });
      });
    });
  },

  /* ==================================================================
     1. Studienhinweis
     ================================================================== */

  hinweisZeigen(weiter) {
    const gezeigt = Date.now();
    const zusatz = [STUDIE.rahmen, STUDIE.hochschule].filter(Boolean).join(", ");

    // Deckt die Seite vollstaendig ab. Vorher lag der Hinweis als Kasten
    // ueber der Buchungsseite, und die war dahinter zu sehen - das
    // erzeugte vor allem den Wunsch, ihn wegzuklicken und nachzusehen,
    // was dahinter liegt. Ein eigener Bildschirm laesst nichts anderes
    // zu, als ihn zu lesen.
    const el = document.createElement("div");
    el.className = "einstieg";
    el.innerHTML = `
      <div class="einstieg-blatt" role="dialog" aria-modal="true" tabindex="-1">
        <div class="einstieg-hero">
          <span class="einstieg-siegel">${this.SYMBOL.kompass}</span>
          <p class="einstieg-etikett">Willkommen zur Studie</p>
          <h1>Eine neue Reiseseite<br>im Test</h1>
          <p class="einstieg-vorspann">
            Schön, dass du dabei bist. Diese Erhebung entsteht im Rahmen
            ${zusatz ? `einer ${zusatz}` : "einer Bachelorarbeit"} zur Optimierung von
            Buchungsseiten: Wir testen, wie gut sich Voyara bedienen lässt und wo die Seite
            besser werden kann. Dauer: etwa <strong>${STUDIE.dauerMinuten} Minuten</strong>.
          </p>
        </div>

        <ul class="einstieg-schritte">
          <li>
            <span class="einstieg-symbol">${this.SYMBOL.koffer}</span>
            <div>
              ${/* Der Text folgt der Stellschraube, statt zwei Aufgaben zu
                   versprechen. Seit dem 27.09.2026 ist es eine; der
                   Einstieg sagte bis zum 29.09. weiter "Zwei Reisen". */ ""}
              <strong>${(typeof STELLSCHRAUBEN !== "undefined" ? STELLSCHRAUBEN.aufgaben : 1) > 1
                ? "Zwei Reisen buchen" : "Eine Reise buchen"}</strong>
              <span>${(typeof STELLSCHRAUBEN !== "undefined" ? STELLSCHRAUBEN.aufgaben : 1) > 1
                ? "Du bekommst nacheinander zwei kurze Aufgaben und suchst dafür je eine Unterkunft"
                : "Du bekommst eine kurze Aufgabe und suchst dafür eine Unterkunft"} - so, wie du es
                    sonst auch tun würdest.</span>
            </div>
          </li>
          <li>
            <span class="einstieg-symbol">${this.SYMBOL.sprechblase}</span>
            <div>
              <strong>Ein paar Fragen beantworten</strong>
              <span>Danach geht es um deine Eindrücke: was gut lief und was nicht.</span>
            </div>
          </li>
          <li>
            <span class="einstieg-symbol">${this.SYMBOL.schluessel}</span>
            <div>
              <strong>Fertig</strong>
              <span>Am Ende kommst du in die Verlosung, und wir sagen dir kurz, wofür
                    deine Angaben verwendet werden.</span>
            </div>
          </li>
        </ul>

        <div class="einstieg-merker">
          <span class="einstieg-merker-symbol">${this.SYMBOL.hinweis}</span>
          <span><strong>Es wird nichts wirklich gebucht.</strong> Die Seite ist ein Nachbau.
            Es entstehen keine Kosten, und Zahlungsdaten werden nie abgefragt.
            Unter allen, die die Studie abschließen, verlosen wir
            <strong>${STUDIE.gutscheine} Amazon-Gutscheine über je ${STUDIE.gutscheinWert} Euro</strong>.</span>
        </div>

        <div class="einstieg-einwilligung">
          <label>
            <input type="checkbox" id="einstiegHaken">
            <span>Ich willige ein, dass meine Antworten, meine Nachrichten im Chat und mein
              Verhalten auf dieser Seite zu Forschungszwecken ausgewertet werden. Gespeichert
              wird unter einer Zufallsnummer, ohne meinen Namen. Die Nachrichten im Chat werden
              zur Verarbeitung an OpenAI übertragen. Ich kann jederzeit abbrechen. Mehr dazu im
              <a href="info.html?p=datenschutz" target="_blank" rel="noopener">Datenschutz</a>.${STUDIE.kontakt ? ` <a href="mailto:${STUDIE.kontakt}">Fragen?</a>` : ""}</span>
          </label>
        </div>

        <div class="einstieg-fuss">
          <button type="button" class="einstieg-knopf" disabled data-weiter>Los geht es</button>
        </div>
      </div>`;

    document.body.appendChild(el);
    document.body.classList.add("startschirm-offen");
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); }, true);
    setTimeout(() => el.querySelector(".einstieg-blatt").focus({ preventScroll: true }), 50);

    // Der Knopf bleibt gesperrt, bis eingewilligt wurde. Eine Teilnahme
    // ohne ausdrueckliche Einwilligung waere nicht verwertbar.
    const knopf = el.querySelector("[data-weiter]");
    const haken = el.querySelector("#einstiegHaken");
    haken.addEventListener("change", () => { knopf.disabled = !haken.checked; });

    knopf.addEventListener("click", () => {
      if (!haken.checked) return;
      el.remove();
      document.body.classList.remove("startschirm-offen");
      weiter({ hinweisSekunden: Math.round((Date.now() - gezeigt) / 1000) });
    });
  },

  /* Nur am Rechner (20.11.2026).
     ------------------------------------------------------------------
     Ben am 20.11.2026: Der Agent arbeitet sichtbar mit Zeiger und Maus,
     und das laesst sich auf dem Handy nicht sauber darstellen - die
     Filterspalte liegt dort zugeklappt hinter einem Knopf, der Agent
     hakte unsichtbar an und konnte den Preisregler gar nicht stellen.
     Statt das mit grossem Aufwand umzubauen, wird die Studie auf Rechner
     beschraenkt. Gemessen wird ohnehin, was jemand vom Agenten SIEHT;
     auf einem Geraet, auf dem das nicht geht, waere jede Messung eine
     andere.

     Zwei Faelle:
     - Geraet ohne Maus (Handy, Tablet): Hinweis, kein Weiter.
     - Rechner mit zu schmalem Fenster: Hinweis, der von selbst
       verschwindet, sobald das Fenster breit genug ist. Unter 1040 Pixeln
       schaltet die Seite in die Telefonansicht.

     Greift nur vor dem Studienhinweis, also bevor irgendetwas gesendet
     wird. Fuer die Pruefungen (?kernpruefung, ?seitenpruefung) und mit
     STELLSCHRAUBEN.nurAmRechner = false bleibt er aus. Gibt true zurueck,
     wenn er steht. */
  // Die Telefonansicht gilt bis einschliesslich 1040 (max-width: 1040px)
  MINDESTBREITE: 1041,

  /* Dasselbe waehrend der Studie (25.11.2026). Ben: "Wenn ich die
     Untersuchen klicke, dann wird die Seite zu dieser Handy-Ansicht, aber da
     muesste genau das stehen." Liegt ueber der Seite, aendert nichts an ihr
     und verschwindet beim Vergroessern; der Agent wartet so lange
     (Zeiger.warte). Vor dem Start gilt weiter nurAmRechner. */
  fensterWaechter() {
    try {
      if (typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.nurAmRechner === false) return;
      if (/[?&](kernpruefung|seitenpruefung|pruefstand)=/.test(location.search)) return;
      if (typeof matchMedia !== "function") return;
      const breit = matchMedia(`(min-width: ${this.MINDESTBREITE}px)`);
      let el = null, seit = 0;
      const pruefen = () => {
        const schmal = window.innerWidth < this.MINDESTBREITE;
        // Steht der Hinweis am Anfang schon, kein zweiter
        if (schmal && !el && !document.querySelector("[data-nur-am-rechner]")) {
          el = document.createElement("div");
          el.className = "einstieg fenster-schmal";
          el.innerHTML = `
            <div class="einstieg-blatt" role="alertdialog" aria-modal="true" tabindex="-1">
              <div class="einstieg-hero" style="margin-bottom:6px">
                <span class="einstieg-siegel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></span>
                <h1>Bitte das Fenster vergrößern</h1>
                <p class="einstieg-vorspann">Das Browserfenster ist gerade zu schmal für die Seite mit dem Assistenten. Zieh es bitte breiter oder stell es auf Vollbild, dann geht es genau dort weiter.</p>
              </div>
            </div>`;
          document.body.appendChild(el);
          document.body.classList.add("fenster-zu-schmal");
          seit = Date.now();
          try { if (typeof Studie !== "undefined" && Studie.daten) Studie.notieren("fenster_schmal", { breite: window.innerWidth }); } catch { /* ohne Studie */ }
        } else if (!schmal && el) {
          el.remove(); el = null;
          document.body.classList.remove("fenster-zu-schmal");
          try { if (typeof Studie !== "undefined" && Studie.daten) Studie.notieren("fenster_wieder_breit", { sekunden: Math.round((Date.now() - seit) / 1000) }); } catch { /* ohne Studie */ }
        }
      };
      window.addEventListener("resize", pruefen);
      breit.addEventListener?.("change", pruefen);
      pruefen();
    } catch { /* dann ohne Hinweis */ }
  },

  nurAmRechner(weiter) {
    try {
      if (typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.nurAmRechner === false) return false;
      if (/[?&](kernpruefung|seitenpruefung|pruefstand)=/.test(location.search)) return false;
      const mm = (q) => (typeof matchMedia === "function" ? matchMedia(q).matches : false);
      const ohneMaus = mm("(pointer: coarse)") && !mm("(any-pointer: fine)");
      const zuSchmal = () => window.innerWidth < this.MINDESTBREITE;
      if (!ohneMaus && !zuSchmal()) return false;

      const el = document.createElement("div");
      el.className = "einstieg";
      el.dataset.nurAmRechner = "1";
      el.innerHTML = `
        <div class="einstieg-blatt" role="dialog" aria-modal="true" tabindex="-1">
          <div class="einstieg-hero">
            <span class="einstieg-siegel">${this.SYMBOL.kompass}</span>
            <p class="einstieg-etikett">Willkommen zur Studie</p>
            <h1>${ohneMaus ? "Bitte am Computer öffnen" : "Bitte das Fenster vergrößern"}</h1>
            <p class="einstieg-vorspann">
              ${ohneMaus
                ? "Die Studie funktioniert nur am Computer oder Laptop mit Maus. Auf dem Handy oder Tablet lässt sich die Seite mit dem Assistenten nicht richtig darstellen. Öffne den Link bitte dort, dann kannst du ganz normal teilnehmen."
                : "Das Browserfenster ist zu schmal, um die Seite mit dem Assistenten richtig darzustellen. Zieh es bitte breiter oder stell es auf Vollbild, dann geht es von selbst weiter."}
            </p>
          </div>
        </div>`;
      document.querySelector(".fenster-schmal")?.remove();   // nur ein Hinweis
      document.body.appendChild(el);
      document.body.classList.add("startschirm-offen");
      if (!ohneMaus) {
        // Zusaetzlich zur Breitenabfrage: Nicht jede Groessenaenderung
        // loest ein resize aus (gesehen bei emulierten Fenstern)
        const breit = typeof matchMedia === "function" ? matchMedia(`(min-width: ${this.MINDESTBREITE}px)`) : null;
        let fertig = false;
        const pruefen = () => {
          if (fertig || zuSchmal()) return;
          fertig = true;
          window.removeEventListener("resize", pruefen);
          breit?.removeEventListener?.("change", pruefen);
          el.remove();
          document.body.classList.remove("startschirm-offen");
          weiter?.();
        };
        window.addEventListener("resize", pruefen);
        breit?.addEventListener?.("change", pruefen);
      }
      return true;
    } catch { return false; }
  },

  /* Strichzeichnungen, damit der Einstieg nicht aus reinem Text besteht.
     Bewusst nur Umrisse in einer Staerke - gefuellte oder bunte Symbole
     wuerden die Schritte unterschiedlich gewichten. */
  SYMBOL: {
    kompass: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
    koffer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
    sprechblase: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    schluessel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3"/></svg>`,
    hinweis: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  },

  /* ==================================================================
     2. Einwilligung und Freigabewahl
     ------------------------------------------------------------------
     Aufgebaut wie ein Einwilligungsfenster: eine Zeile fuer die
     notwendigen Cookies, die nicht abwaehlbar ist, darunter die
     Einstellung, um die es geht, unten die Schaltflaeche und die
     ueblichen kleinen Verweise.
     ================================================================== */

  einwilligungZeigen(stufen, fertig) {
    const abwaerts = Math.random() < 0.5;
    const reihe = abwaerts ? [...stufen].reverse() : [...stufen];
    const gezeigt = Date.now();
    let aufgeklappt = false;
    let gewaehlt = null;

    // Breit und flach statt schmal und hoch. Echte Einwilligungsbanner
    // legen sich als Leiste ueber die Breite und bleiben niedrig - eine
    // hohe Saeule an der Seite sieht nach Dialogfenster aus. Die vier
    // Stufen stehen deshalb nebeneinander in einer Reihe.
    const el = document.createElement("div");
    el.className = "cookiehinweis";
    el.innerHTML = `
      <div class="cookiehinweis-karte" role="dialog" aria-modal="true" tabindex="-1">

        <div class="cookiehinweis-oben">
          <div class="cookiehinweis-text">
            <h2>Cookies und Einstellungen</h2>
            <p>Wir speichern nur, was für deinen Besuch nötig ist. Nichts davon verlässt
               deinen Browser. <a href="info.html?p=datenschutz" target="_blank" rel="noopener">Mehr erfahren</a></p>
          </div>
          <span class="cookiehinweis-fest">Notwendige Cookies · immer aktiv</span>
        </div>

        <div class="cookiehinweis-wahl">
          <p class="cookiehinweis-frage">
            <strong>Reise-Assistent</strong> Er sucht, filtert und vergleicht für dich.
            Wie weit darf er gehen?
          </p>
          <div class="cookiehinweis-stufen" role="radiogroup" aria-label="Freigabe für den Assistenten">
            ${reihe.map((s) => `
              <label class="cookiehinweis-stufe">
                <input type="radio" name="freigabe" value="${s.id}">
                <span>
                  <strong>${s.kurz}</strong>
                  <em>${this.KURZ[s.id]}</em>
                </span>
              </label>`).join("")}
          </div>
        </div>

        <div class="cookiehinweis-detail" hidden>
          ${stufen.map((s) => `<p><strong>${s.kurz}.</strong> ${this.ERKLAERUNG[s.id]}</p>`).join("")}
          <p>Du kannst das jederzeit im Chatfenster ändern.</p>
        </div>

        <div class="cookiehinweis-unten">
          <div class="cookiehinweis-verweise">
            <button type="button" class="cookiehinweis-mehr" data-mehr>Was heißt das genau?</button>
            <a href="info.html?p=datenschutz" target="_blank" rel="noopener">Datenschutz</a>
            <a href="info.html?p=impressum" target="_blank" rel="noopener">Impressum</a>
          </div>
          <button type="button" class="cookiehinweis-knopf" disabled data-weiter>Speichern</button>
        </div>
      </div>`;

    document.body.appendChild(el);
    document.body.classList.add("startschirm-offen");
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); }, true);

    const knopf = el.querySelector("[data-weiter]");
    el.addEventListener("change", (e) => {
      if (e.target.name !== "freigabe") return;
      gewaehlt = e.target.value;
      knopf.disabled = false;
    });

    el.querySelector("[data-mehr]").addEventListener("click", (e) => {
      const kasten = el.querySelector(".cookiehinweis-detail");
      aufgeklappt = true;
      kasten.hidden = !kasten.hidden;
      e.target.textContent = kasten.hidden ? "Was heißt das genau?" : "Weniger anzeigen";
    });

    knopf.addEventListener("click", () => {
      if (!gewaehlt) return;
      el.remove();
      // Die Sperre am body gehoert zum Bildschirm, nicht zum Aufrufer -
      // sonst bleibt die Seite nach der Wahl unscrollbar
      document.body.classList.remove("startschirm-offen");
      fertig(gewaehlt, {
        // Wie lange jemand ueberlegt hat, sagt etwas darueber, wie sehr
        // die Wahl eine Wahl war. Zwei Sekunden heisst durchgeklickt.
        bedenkzeitMs: Date.now() - gezeigt,
        reihenfolge: abwaerts ? "hoch_nach_niedrig" : "niedrig_nach_hoch",
        erklaerungGeoeffnet: aufgeklappt,
      });
    });
  },

  /* Ein Satz je Stufe, gleich gebaut: was er tut, was bei dir bleibt.
     In der schmalen Karte muss es kurz sein, gleich lang bleibt es
     trotzdem - eine ausfuehrlichere Zeile waere eine Empfehlung. */
  KURZ: {
    suchen:      "Er sucht und filtert, du entscheidest.",
    vorbereiten: "Er legt die Buchung bereit, du bestätigst.",
    buchen:      "Er bucht in deinem Rahmen selbst.",
  },

  /* Gleich lang, gleich sachlich, keine Stufe empfohlen. Jede sagt, was
     der Assistent tut und was bei der Person bleibt - denn genau dieser
     zweite Teil ist es, den man abwaegt. */
  ERKLAERUNG: {
    suchen:      "Er sucht und setzt die Filter für dich. Welches Haus es wird und ob gebucht wird, entscheidest du.",
    vorbereiten: "Er sucht, vergleicht und legt die Buchung ausgefüllt bereit. Den letzten Schritt bestätigst du.",
    buchen:      "Er sucht, vergleicht und schließt die Buchung im Rahmen deiner Vorgaben selbst ab. Du siehst danach das Ergebnis.",
  },
};

document.addEventListener("DOMContentLoaded", () => Startbildschirm.fensterWaechter());
