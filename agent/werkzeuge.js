// Die Werkzeuge des Agenten.
//
// Jedes Werkzeug loest sich in echte Bedienelemente auf: Der Agent setzt keinen
// Zustand, er klickt Checkboxen, tippt in Felder und betaetigt Knoepfe. Was
// hier nicht als Bedienelement existiert, kann der Agent nicht - genau wie ein
// Mensch. Das haelt Agenten- und Nutzerpfad identisch und macht den Vergleich
// in der Studie sauber.
//
// Rueckgabe jedes Werkzeugs: { ok, text, daten? }
//   ok    - hat es geklappt
//   text  - eine Zeile fuer das Panel ("Filter gesetzt: 5 Sterne")
//   daten - was der Agent dabei erfahren hat, geht spaeter ans Modell

const Werkzeuge = {
  /* Einstellen schneller (11.12.2026, Tom nach dem Bericht-Film: "wenn er
     die Region einstellt und das Alter von den Leuten und die Anzahl der
     Leute, dann dauert das schon echt lange ... kann man schon echt noch um
     einiges reduzieren"). Gemessen: Reisende samt Alter 7,8 s, vier Regionen
     4,9 s. Fuer diese Handlungen faehrt der Zeiger 1,8-mal so schnell, danach
     wieder wie vorher - auch bei einem Abbruch (Muster wie beim Flugvergleich
     in werkzeugkasten.js). */
  EINSTELLEN_SCHNELLER: 1.8,
  /* Orte noch einmal doppelt so schnell, die uebrigen Filter wie die Reisenden
     (29.12.2026, Tom: "bei der Auswahl der unterschiedlichen Orte, da ist er
     echt sehr, sehr langsam"). Gemessen: zehn Orte 4,1 s.
     Wieder 30 % langsamer (29.12.2026, Tom: "man kann aktuell gar nicht mehr
     sehen, wie der die Region da einstellt"): zehn Orte 2,4 -> rund 3,2 s. */
  ORTE_SCHNELLER: 1.1,
  async schneller(fn, faktor = this.EINSTELLEN_SCHNELLER) {
    const vorher = Zeiger.tempo;
    Zeiger.tempo = (vorher || 1) * faktor;
    try { return await fn(); } finally { Zeiger.tempo = vorher; }
  },

  /* ==================================================================
     Wo bin ich gerade?
     ================================================================== */

  seite() {
    const p = location.pathname.split("/").pop() || "index.html";
    return p.replace(".html", "") || "index";
  },

  // Kompakter Bericht ueber die Seite. Geht spaeter als Kontext an das Modell -
  // bewusst nicht das DOM, sondern nur, was ein Mensch auf einen Blick saehe.
  zustand() {
    const bericht = { seite: this.seite() };

    // Nur, was gesetzt ist - die Vorbelegung der Maske (in 30 Tagen, eine
    // Woche) ist keine Angabe der Person und wurde sonst als solche gelesen
    if (typeof Reisedaten !== "undefined") {
      const f = Reisedaten.flex?.(), r = Reisedaten.roh();
      bericht.reisezeitraum = f ? { flexibel: true, monat: f.monat, naechte: f.naechte }
        : (r.von && r.bis ? r : null);
    }
    if (typeof Belegung !== "undefined") bericht.belegung = Belegung.get();

    if (this.seite() === "results" && typeof state !== "undefined") {
      bericht.typ = state.typ ?? state.type;
      bericht.ziel = state.ziel || null;
      bericht.aktiveFilter = {
        sterne: [...state.stars],
        kategorien: [...state.categories],
        ausstattung: [...state.amenities],
        maxPreis: state.priceMax,
        mindestbewertung: state.minRating || null,
        maxStrand: state.maxBeach,
        sortierung: state.sort,
      };
      const karten = [...document.querySelectorAll(".result-card")];
      bericht.trefferGesamt = karten.length;
      // Nur die ersten acht. Will der Agent mehr wissen, muss er erst filtern
      // oder sortieren - wie ein Mensch auch.
      bericht.treffer = karten.slice(0, 8).map((k) => this.kartenDaten(k)).filter(Boolean);
    }

    if (this.seite() === "stay") {
      const id = new URLSearchParams(location.search).get("id");
      const item = typeof getItemById === "function" ? getItemById(id) : null;
      if (item) bericht.unterkunft = { id: item.id, name: item.name, preis: item.pricePerNight, note: item.rating };
    }

    return bericht;
  },

  /* Preis- und Notenspanne der sichtbaren Karten (17.12.2026): das, was man
     beim Ueberfliegen der Liste mitnimmt - fuer den Schritte-Block. */
  listenSpanne() {
    const sichtbar = (el) => !!el.offsetParent && !el.hidden && el.getBoundingClientRect().height > 0;
    const karten = [...document.querySelectorAll("#resultList .result-card")].filter(sichtbar);
    const zahl = (t) => { const x = parseFloat(String(t || "").replace(/[^\d,]/g, "").replace(",", ".")); return Number.isFinite(x) ? x : null; };
    const preise = karten.map((k) => zahl(String(k.querySelector(".price-main")?.textContent || "").replace(/\./g, ""))).filter((x) => x != null);
    const noten = karten.map((k) => { const x = parseFloat(String(k.querySelector(".rating-score")?.textContent || "").replace(",", ".")); return Number.isFinite(x) ? x : null; }).filter((x) => x != null);
    if (!preise.length && !noten.length) return null;
    return { preisMin: preise.length ? Math.min(...preise) : null, preisMax: preise.length ? Math.max(...preise) : null,
      noteMin: noten.length ? Math.min(...noten) : null, noteMax: noten.length ? Math.max(...noten) : null, karten: karten.length };
  },
  // Die Haeuser, die gerade sichtbar in der Trefferliste stehen (fuer die Durchgangsregel, 12.12.2026)
  listenIds() {
    const sichtbar = (el) => !!el.offsetParent && !el.hidden && el.getBoundingClientRect().height > 0;
    return [...document.querySelectorAll("#resultList .result-card")].filter(sichtbar)
      .map((k) => { const a = k.querySelector('a[href*="id="]'); try { return a ? new URL(a.href, location.origin).searchParams.get("id") : null; } catch { return null; } })
      .filter(Boolean);
  },

  kartenDaten(karte) {
    const link = karte.querySelector('a[href*="id="]');
    if (!link) return null;
    const id = new URL(link.href, location.origin).searchParams.get("id");
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return null;
    return {
      id: item.id,
      name: item.name,
      ort: item.location,
      preis: typeof saisonpreis === "function" ? saisonpreis(item) : item.pricePerNight,
      note: item.rating,
      bewertungen: item.reviewCount,
      sterne: item.stars ?? null,
      strand: item.distanceToBeach,
    };
  },

  /* ==================================================================
     Hilfsmittel
     ================================================================== */

  // Ein Bedienelement suchen. Fehlt es, meldet das Werkzeug ehrlich Misserfolg,
  // statt still nichts zu tun - sonst behauptet der Agent Dinge, die er nicht
  // getan hat.
  finde(selektor, wurzel = document) {
    return wurzel.querySelector(selektor);
  },

  fehlt(was) {
    return { ok: false, text: `${was} ist auf dieser Seite nicht verfügbar.` };
  },

  /* Live steht, was fuer ein Filter gerade dran ist, nicht sein Wert - der
     steht im Bericht (Tom, 26.12.2026: "Setzt Bewertungsfilter"). */
  filterArt(input) {
    const art = { "js-star": "Sternefilter", "js-cat": "Filter für die Unterkunftsart", "js-amen": "Ausstattungsfilter", "js-board": "Verpflegungsfilter",
      "js-wlan": "WLAN-Filter", "js-rating": "Bewertungsfilter", "js-beach": "Strandfilter", "js-ziel": "Regionsfilter" };
    return art[Object.keys(art).find((k) => input.classList.contains(k))] || "Filter";
  },

  // Filterzeilen liegen als <input> in einem <label>. Geklickt wird das input
  // (dort haengt der change-Handler), angefahren wird die sichtbare Zeile.
  async klickeFilterZeile(input, hinweis) {
    if (!input) return false;
    // Live-Anzeige neben dem Ring: welcher Filter gerade dran ist (26.12.2026; Regionen nennt filterSetzen gesammelt)
    if (typeof Kern !== "undefined" && !input.classList.contains("js-ziel")) Kern.phase?.(`${(input.type === "checkbox" ? input.checked : /: alle$/.test(hinweis || "")) ? "Entfernt" : "Setzt"} ${this.filterArt(input)}`);
    const zeile = input.closest("label") || input;
    await Zeiger.insBlickfeld(zeile);
    let ziel = Zeiger.zielpunkt(zeile);
    /* Haken untereinander als schnelle Reihe (11.12.2026, Ben: "wenn er die
       unterschiedlichen Regionen anklickt, das geht auch viel, viel
       schneller"). Liegt die Zeile nah am Zeiger, ein kurzer Weg ohne
       Ueberschwingen und kaum Pause - sonst wie bisher. */
    // Nochmals schneller (11.12.2026 abends, Ben: "das geht auch noch ein bisschen schneller")
    const nah = Math.hypot(ziel.x - Zeiger.x, ziel.y - Zeiger.y) < 200;
    await Zeiger.bewegeZu(ziel.x, ziel.y, { ueberschwingen: !nah, faktor: nah ? 0.5 : 1 });
    if (Zeiger.abbruch) return false;
    ziel = await Zeiger.nachzielen(zeile, ziel);
    if (Zeiger.abbruch) return false;

    zeile.classList.add("agent-hover");
    Zeiger.beschrifte(hinweis);
    await Zeiger.warte(nah ? 30 : Zeiger.streu(150, 40));
    Zeiger.klickringZeigen();
    Zeiger.echterKlick(input, ziel.x, ziel.y);
    await Zeiger.warte(nah ? 25 : 110);
    zeile.classList.remove("agent-hover");
    Zeiger.beschrifte("");
    return true;
  },

  /* ==================================================================
     Suchen
     ================================================================== */

  async suchen({ typ = null, ziel = "", von = "", bis = "", erwachsene = null, kinder = null, kinderAlter = null, flug = null, flex = null } = {}) {
    if (!this.finde("#sbForm")) return this.fehlt("Die Suchmaske");

    const getan = [];
    let abweichung = null;

    // Zuerst die Art. Der Reiter baut die Maske neu auf, deshalb muss er vor
    // allen Feldern geklickt werden - sonst tippt der Agent in Felder, die
    // gleich darauf ersetzt werden.
    if (typ) {
      const reiter = this.finde(`.searchbox-tab[data-type="${typ}"]`);
      if (reiter && !reiter.classList.contains("active")) {
        // Auf der Trefferliste sind die Reiter ausgeblendet - dort ging der
        // Klick ins Leere. Unsichtbar heisst: nicht klicken, sondern melden.
        if (!Zeiger.sichtbar(reiter)) return { ok: false, text: "Die Art lässt sich hier nicht umstellen.", daten: { brauchtStartseite: true } };
        const wort = { apartment: "Ferienwohnungen", hotel: "Hotels", unterkunft: "Unterkünfte" }[typ] || "Unterkünfte";
        await Zeiger.klicke(reiter, { hinweis: wort });
        await Zeiger.warte(260);
        getan.push({ apartment: "Ferienwohnungen", hotel: "Hotels", unterkunft: "Unterkünfte" }[typ] || "Unterkünfte");
      }
    }

    // Der Schalter "feste Daten / flexibel" baut die Maske ebenfalls neu
    // auf - und loeschte damit das Reiseziel, wenn es schon eingetippt war.
    // Deshalb kommt er vor dem Ziel.
    const modus = this.finde(`input[name="sbDateMode"][value="${flex ? "flex" : "fest"}"]`);
    if (modus && !modus.checked) {
      await Zeiger.klicke(modus, { hinweis: flex ? "flexibel im Monat" : "feste Daten" });
      await Zeiger.warte(250);
    }

    // Nach Reiter- oder Moduswechsel ist die alte Formularreferenz veraltet
    const form = this.finde("#sbForm");
    if (!form) return this.fehlt("Die Suchmaske");

    const feldZiel = this.finde("#sbDest");
    if (feldZiel && ziel && feldZiel.value !== ziel) {
      await Zeiger.tippe(feldZiel, ziel, { hinweis: "Reiseziel" });
      getan.push(ziel);
    } else if (feldZiel && !ziel && feldZiel.value.trim()) {
      /* Ein fremdes Suchwort wird geleert (20.11.2026).
         ----------------------------------------------------------------
         Im Lauf vom 20.11.2026 hatte Ben selbst "Süden" ins Suchfeld
         geschrieben. Danach suchte der Agent fuer "eher kalt" - ohne ein
         einzelnes Ziel, also mit leerem `ziel` - und liess das Feld
         unberuehrt. "Süden" ging mit der Suche wieder ab, und die Liste
         zeigte "0 von 471 Ergebnissen für „Süden“". Sucht der Agent ohne
         Ziel, darf im Feld auch keins stehen. */
      await Zeiger.tippe(feldZiel, "", { hinweis: "Suchfeld leeren" });
      getan.push("Suchfeld geleert");
    }

    // Zeitraum: flexibel im Monat (Monat, Dauer) oder feste Daten
    if (flex) {
      const feldMonat = this.finde("#sbMonat");
      if (feldMonat && flex.monat && feldMonat.value !== flex.monat) {
        await Zeiger.setzeWert(feldMonat, flex.monat, { hinweis: "Reisemonat" });
        getan.push(`im ${feldMonat.options[feldMonat.selectedIndex]?.textContent || flex.monat}`);
      }
      const feldNaechte = this.finde("#sbNaechte");
      if (feldNaechte && flex.naechte && +feldNaechte.value !== +flex.naechte) {
        // Ein Auswahlfeld nimmt nur Werte an, die es kennt. Fehlt der
        // gewuenschte, wird der naechstliegende genommen und gemeldet -
        // vorher blieb das Feld stumm auf dem alten Wert stehen.
        const werte = [...feldNaechte.options].map((o) => +o.value);
        const ziel = werte.includes(+flex.naechte) ? +flex.naechte
          : werte.sort((a, b) => Math.abs(a - flex.naechte) - Math.abs(b - flex.naechte))[0];
        await Zeiger.setzeWert(feldNaechte, String(ziel), { hinweis: "Dauer" });
        getan.push(`${ziel} Nächte`);
        if (+ziel !== +flex.naechte) abweichung = `Die Maske kennt nur ${werte.sort((a, b) => a - b).join(", ")} Nächte - ich habe ${ziel} eingestellt.`;
      }
    } else {
      const feldVon = this.finde("#sbFrom");
      if (feldVon && von) {
        await Zeiger.setzeWert(feldVon, von, { hinweis: "Anreise" });
        getan.push(`ab ${von}`);
      }
      const feldBis = this.finde("#sbTo");
      if (feldBis && bis) {
        await Zeiger.setzeWert(feldBis, bis, { hinweis: "Abreise" });
        getan.push(`bis ${bis}`);
      }
    }

    if (erwachsene !== null || kinder !== null) {
      await this.schneller(() => this.belegungSetzen(erwachsene, kinder, kinderAlter));
      getan.push(`${erwachsene ?? "?"} Erwachsene${kinder ? `, ${kinder} Kinder${kinderAlter?.length ? ` (${kinderAlter.join(", ")} J.)` : ""}` : ""}`);
    }

    // Flug dazu: Haken und Leiste (Abflughafen, Klasse) - seit 21.11.2026
    // bei allen Unterkuenften, auch im gemeinsamen Reiter
    if (flug && ["hotel", "apartment", "unterkunft"].includes(typ)) {
      const haken = this.finde("#sbWithFlight");
      if (haken && haken.checked !== !!flug.mit) {
        await Zeiger.klicke(haken, { hinweis: flug.mit ? "mit Flug" : "ohne Flug" });
        await Zeiger.warte(200);
        getan.push(flug.mit ? "mit Flug" : "ohne Flug");
      }
      if (flug.mit) {
        /* Der Abflughafen ist seit dem 30.09.2026 eine Mehrfachauswahl.
           --------------------------------------------------------------
           Aus dem Auswahlmenue wurde ein Knopf mit Haken dahinter - der
           Agent muss ihn also aufklappen und ankreuzen wie ein Mensch,
           statt einen Wert zu setzen. Mehrere Flughaefen kommen als
           "BER,FRA" an. */
        const soll = typeof Flug !== "undefined" ? Flug.abListe(flug.ab || "") : [];
        const pop = this.finde("#sbFlightPop");
        const jetzt = pop ? [...pop.querySelectorAll(".js-sb-ab:checked")].map((el) => el.value) : [];
        const gleich = soll.length === jetzt.length && soll.every((c) => jetzt.includes(c));
        if (pop && flug.ab !== undefined && !gleich) {
          const knopf = this.finde("#sbFlightFrom");
          if (knopf && pop.hidden) { await Zeiger.klicke(knopf, { hinweis: "Abflughäfen" }); await Zeiger.warte(180); }
          for (const el of [...pop.querySelectorAll(".js-sb-ab")]) {
            const gewollt = soll.includes(el.value);
            if (el.checked !== gewollt) {
              await Zeiger.klicke(el, { hinweis: el.parentElement?.textContent?.trim() || el.value });
              await Zeiger.warte(90);
            }
          }
          const fertig = this.finde("#sbFlightApply");
          if (fertig) { await Zeiger.klicke(fertig, { hinweis: "übernehmen" }); await Zeiger.warte(150); }
          getan.push(`ab ${soll.length ? Flug.abText(soll.join(",")) : "günstigstem Flughafen"}`);
        }
        const feldKlasse = this.finde("#sbFlightClass");
        if (feldKlasse && flug.klasse && feldKlasse.value !== flug.klasse) {
          await Zeiger.setzeWert(feldKlasse, flug.klasse, { hinweis: "Klasse" });
          getan.push(flug.klasse);
        }
      }
    }

    // Auf der Ergebnisseite bleibt die Suche auf der Seite, ueberall sonst
    // fuehrt sie zu einem Seitenwechsel. Der Kern muss das wissen, um seinen
    // Stand vorher zu sichern.
    const wechselt = this.seite() !== "results";

    const aktuellesForm = this.finde("#sbForm") || form;
    const knopf = aktuellesForm.querySelector('button[type="submit"], .btn-accent');
    if (knopf) await Zeiger.klicke(knopf, { hinweis: "suchen" });
    else aktuellesForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

    await Zeiger.warte(400);
    return {
      ok: true,
      text: `Suche ausgeführt: ${getan.join(" · ") || "unverändert"}${abweichung ? ` (${abweichung})` : ""}`,
      daten: wechselt ? { navigiert: true } : this.zustand(),
    };
  },

  // Die Belegung liegt hinter einem Aufklapper. Der Agent oeffnet ihn sichtbar,
  // stellt ein und bestaetigt - alles ueber dieselben Knoepfe wie ein Mensch.
  async belegungSetzen(erwachsene, kinder, kinderAlter = null) {
    const ausloeser = this.finde("#sbGuests");
    if (!ausloeser) return false;

    /* Steht es schon so da, wird nichts angefasst.
       ----------------------------------------------------------------
       Der Agent klappte bei jeder Suche das Reisendenfeld auf und drueckte
       "uebernehmen", auch wenn sich an der Belegung nichts geaendert hatte.
       Fuer die Person sah es aus wie ein Zucken ohne Grund, und es lenkte
       von dem ab, was er wirklich tat. Die Werte stehen im Dokument, auch
       wenn der Aufklapper zu ist - man kann sie also lesen, ohne ihn zu
       oeffnen. */
    const zeilenJetzt = [...document.querySelectorAll("#sbRooms .stepper-row")];
    const wert = (i) => { const z = zeilenJetzt[i]; return z ? +z.querySelector(".stepper-value")?.textContent.trim() : null; };
    const alterJetzt = [...document.querySelectorAll("#sbRooms .js-age")].map((f) => +f.value);
    /* Hotels mit mehr als 6 Personen: mehrere Zimmer (29.11.2026). Die
       Maske kennt je Zimmer hoechstens 6. Verteilt wird gleichmaessig,
       Kinder zuerst ins erste Zimmer, soweit Platz ist. */
    const hotelMaske = !!this.finde("#sbAddRoom");
    const gesamt = (+erwachsene || 0) + (+kinder || 0);
    const zimmerSoll = hotelMaske && gesamt > 6 ? Math.ceil(gesamt / 6) : 1;
    const plan = [];
    {
      let e = +erwachsene || 0, k = +kinder || 0;
      for (let i = 0; i < zimmerSoll; i++) {
        const rest = zimmerSoll - i;
        const ei = Math.max(1, Math.ceil(e / rest));
        const ki = Math.min(k, 6 - ei);
        plan.push([ei, ki]); e -= ei; k -= ki;
      }
      if (k > 0 && plan.length) plan[plan.length - 1][1] += k;
    }
    const summe = (j) => zeilenJetzt.filter((_, i) => i % 2 === j).reduce((n, z) => n + (+z.querySelector(".stepper-value")?.textContent.trim() || 0), 0);
    const passtSchon = zeilenJetzt.length
      && zeilenJetzt.length === zimmerSoll * 2
      && (erwachsene == null || (zimmerSoll > 1 ? summe(0) : wert(0)) === +erwachsene)
      && (kinder == null || (zimmerSoll > 1 ? summe(1) : wert(1)) === +kinder)
      && (!Array.isArray(kinderAlter) || !kinderAlter.length
        || kinderAlter.every((a, i) => alterJetzt[i] === +a));
    if (passtSchon) return true;

    await Zeiger.klicke(ausloeser, { hinweis: "Reisende" });
    await Zeiger.warte(220);

    // Die Stepper heissen a+/a- fuer Erwachsene und c+/c- fuer Kinder,
    // jeweils je Zimmer. Der Agent klickt sie einzeln hoch oder runter.
    const stellen = async (kuerzel, reihe, sollwert) => {
      if (sollwert === null || sollwert === undefined) return;
      for (let schutz = 0; schutz < 10; schutz++) {
        const zeilen = [...document.querySelectorAll("#sbRooms .stepper-row")];
        const zeile = zeilen[reihe];
        if (!zeile) return;
        const ist = +zeile.querySelector(".stepper-value").textContent.trim();
        if (ist === sollwert) return;
        const knopf = zeile.querySelector(`.js-step[data-act="${kuerzel}${ist < sollwert ? "+" : "-"}"]`);
        if (!knopf || knopf.disabled) return;
        await Zeiger.klicke(knopf);
        await Zeiger.warte(120);
      }
    };

    if (hotelMaske) {
      // Zimmer dazunehmen oder entfernen, bis es passt
      for (let schutz = 0; schutz < 6; schutz++) {
        const n = document.querySelectorAll("#sbRooms .room-block").length;
        if (n === zimmerSoll) break;
        const knopf = n < zimmerSoll ? this.finde("#sbAddRoom") : [...document.querySelectorAll("#sbRooms .js-rm")].pop();
        if (!knopf || (n < zimmerSoll && knopf.style.display === "none")) break;
        await Zeiger.klicke(knopf, { hinweis: n < zimmerSoll ? "Zimmer dazu" : "Zimmer entfernen" });
        await Zeiger.warte(160);
      }
    }
    if (zimmerSoll > 1) {
      // Erst ueberall runter, dann hoch - sonst blockiert die Gesamtgrenze
      for (let i = 0; i < zimmerSoll; i++) { await stellen("c", 2 * i + 1, 0); await stellen("a", 2 * i, 1); }
      for (let i = 0; i < zimmerSoll; i++) { await stellen("a", 2 * i, plan[i][0]); await stellen("c", 2 * i + 1, plan[i][1]); }
    } else {
      await stellen("a", 0, erwachsene);   // erste Zeile: Erwachsene
      await stellen("c", 1, kinder);       // zweite Zeile: Kinder
    }

    // Alter der Kinder, sichtbar in den Auswahlfeldern
    if (Array.isArray(kinderAlter) && kinderAlter.length) {
      const felder = [...document.querySelectorAll("#sbRooms .js-age")];
      for (const [i, alter] of kinderAlter.entries()) {
        const feld = felder[i];
        if (feld && +feld.value !== +alter) await Zeiger.setzeWert(feld, String(alter), { hinweis: `Kind ${i + 1}: ${alter} Jahre` });
      }
    }

    const uebernehmen = this.finde("#sbApply");
    if (uebernehmen) await Zeiger.klicke(uebernehmen, { hinweis: "übernehmen" });
    return true;
  },

  /* ==================================================================
     Filtern und sortieren
     ================================================================== */

  async filterSetzen(wunsch = {}) { return this.schneller(() => this.filterSetzenJetzt(wunsch)); },
  async filterSetzenJetzt(wunsch = {}) {
    if (this.seite() !== "results") return this.fehlt("Die Filterspalte");
    const panel = this.finde("#filterPanel");
    if (!panel) return this.fehlt("Die Filterspalte");

    // In der Reihenfolge, in der er sie anfasst - fuer den Bericht (26.12.2026)
    const reihe = [], liste = (weg) => { const l = []; l.push = (...x) => { reihe.push(...x.map((text) => ({ weg, text }))); return Array.prototype.push.apply(l, x); }; return l; };
    const live = (text) => { if (typeof Kern !== "undefined") Kern.phase?.(text); };
    const gesetzt = liste(false);
    /* Was die Spalte auf diesem Reiter nicht hergibt.
       ----------------------------------------------------------------
       Bis zum 29.09.2026 uebersprang diese Funktion still, was sie nicht
       fand, und meldete trotzdem Erfolg - im schlimmsten Fall sogar "die
       Auswahl stand schon". Das Modell hielt den Filter danach fuer
       gesetzt und redete ueber eine Liste, die es nicht gab. Jetzt steht
       am Ende, was nicht ging, im Text und in den Daten. */
    const nichtGesetzt = [];
    const abgewaehlt = liste(true);

    /* Soll gegen Ist, je Gruppe.
       ----------------------------------------------------------------
       Gemeldet am 03.10.2026: Der Agent setzte die Filter bei jeder Suche
       neu - "Filter zuruecksetzen", dann alles noch einmal anklicken -,
       auch wenn sich nur der Preis geaendert hatte oder gar nichts. Der
       Rueckschritt war noetig, weil diese Funktion ueberzaehlige Haken
       nicht abnahm. Jetzt tut sie das selbst, Haken fuer Haken: Was
       stimmt, bleibt unberuehrt; was fehlt, kommt dazu; was zu viel ist,
       geht weg. */
    const abwaehlen = async (selektor, soll, label) => {
      const gewollt = new Set((soll || []).map(String));
      for (const wert of [...panel.querySelectorAll(selektor)].map((x) => x.value)) {
        const el = panel.querySelector(`${selektor}[value="${wert}"]`);   // frisch, siehe Regionen unten
        if (!el || !el.checked || gewollt.has(String(el.value)) || el.value === "") continue;
        const name = label(el.value);
        if (await this.klickeFilterZeile(el, name)) abgewaehlt.push(name);
      }
    };
    await abwaehlen(".js-star", wunsch.sterne, (v) => `${v} Sterne`);
    await abwaehlen(".js-cat", wunsch.kategorien, (v) => CATEGORY_LABELS?.[v] || v);
    await abwaehlen(".js-amen", wunsch.ausstattung, (v) => AMENITY_LABELS?.[v] || v);
    await abwaehlen(".js-board", wunsch.verpflegung, (v) => BOARD_LABELS?.[v] || v);
    // Einzelauswahl: Steht etwas, das nicht mehr gewollt ist, zurueck auf "Alle"
    // Bewertung ist seit dem 02.12.2026 ein Regler: nicht mehr gewollt -> ganz nach links
    {
      const r = this.finde("#fRating", panel);
      if (r && !wunsch.mindestbewertung && Number(r.value) > 0) live("Entfernt Bewertungsfilter");
      if (r && !wunsch.mindestbewertung && Number(r.value) > 0 && await Zeiger.setzeWert(r, "0", { hinweis: "Bewertung: alle" })) abgewaehlt.push("Bewertung");
    }
    for (const [sel, gewollt, alle, name] of [[".js-rating", wunsch.mindestbewertung, "0", "Bewertung"],
      [".js-beach", wunsch.maxStrand, "", "Strandnähe"]]) {
      const an = panel.querySelector(`${sel}:checked`);
      if (gewollt == null && an && String(an.value) !== alle) {
        const zurueck = this.finde(`${sel}[value="${alle}"]`, panel);
        if (zurueck && await this.klickeFilterZeile(zurueck, `${name}: alle`)) abgewaehlt.push(name);
      }
    }
    for (const [sel, an, name] of [[".js-wlan", wunsch.wlanInklusive, "WLAN ohne Aufpreis"]]) {
      const el = this.finde(sel, panel);
      if (el && el.checked && !an && await this.klickeFilterZeile(el, name)) abgewaehlt.push(name);
    }

    for (const stern of wunsch.sterne || []) {
      const el = this.finde(`.js-star[value="${stern}"]`, panel);
      if (!el) { nichtGesetzt.push(`${stern} Sterne`); continue; }
      if (!el.checked && await this.klickeFilterZeile(el, `${stern} Sterne`)) gesetzt.push(`${stern} Sterne`);
    }

    for (const kat of wunsch.kategorien || []) {
      const el = this.finde(`.js-cat[value="${kat}"]`, panel);
      if (el && !el.checked && await this.klickeFilterZeile(el, CATEGORY_LABELS?.[kat] || kat)) {
        gesetzt.push(CATEGORY_LABELS?.[kat] || kat);
      }
    }

    for (const a of wunsch.ausstattung || []) {
      const el = this.finde(`.js-amen[value="${a}"]`, panel);
      if (!el) { nichtGesetzt.push(AMENITY_LABELS?.[a] || a); continue; }
      if (!el.checked && await this.klickeFilterZeile(el, AMENITY_LABELS?.[a] || a)) {
        gesetzt.push(AMENITY_LABELS?.[a] || a);
      }
    }

    /* Mehrere Regionen auf einmal.
       ----------------------------------------------------------------
       Der Nutzer am 27.09.2026: Auf "ich moechte eine warme Region" sagte
       der Agent, alle warmen seien ausgewaehlt - links stand weiter
       "Alle Ziele". Er konnte es gar nicht: Das Feld liess nur eine
       Region zu. Jetzt sind es Haken, und "eher warm" ist eine Handlung,
       die man sieht.

       Ueberzaehlige Haken werden abgewaehlt. Ohne das bliebe nach einem
       Wechsel von "warm" zu "kalt" beides stehen, und die Liste zeigte
       Lappland neben Mallorca. */
    if (wunsch.ziele !== undefined) await this.schneller(async () => {
      const soll = new Set(wunsch.ziele || []);
      const namen = [], weg = [];
      const nenne = (x) => `${x.length === 1 ? "Region" : "Regionen"} ${x.length > 6 ? `${x.slice(0, 4).join(", ")} und ${x.length - 4} weitere` : x.join(", ")}`;
      const namenVon = (f) => [...panel.querySelectorAll(".js-ziel")].filter(f).map((x) => ZIEL_NACH_ID?.[x.value]?.name || x.value);
      const neu = namenVon((x) => soll.has(x.value) && !x.checked && !x.disabled), zuViel = namenVon((x) => !soll.has(x.value) && x.checked);
      window.listeSpaeter = neu.length + zuViel.length > 1;
      if (neu.length) live("Setzt Regionsfilter"); else if (zuViel.length) live("Entfernt Regionsfilter");
      /* Jede Zeile frisch holen (26.12.2026): Aendert ein Haken die
         Preisspanne, zeichnet die Seite die Spalte neu. Die vorher
         gesammelten Zeilen gab es dann nicht mehr, die Klicks gingen ins
         Leere, und neben "Kreta" blieben zehn Regionen angehakt. */
      for (const wert of [...panel.querySelectorAll(".js-ziel")].map((x) => x.value)) {
        const el = panel.querySelector(`.js-ziel[value="${wert}"]`);
        if (!el) continue;
        const gewollt = soll.has(el.value);
        if (el.checked === gewollt) continue;
        /* Gesperrt heisst: Die Region hat in diesem Monat keine Saison.
           Der Kern zaehlt sie ohnehin nicht mehr mit - hier wird nur
           gemeldet, dass der Haken nicht zu setzen war, damit das Modell
           nicht behauptet, die Region sei eingestellt. */
        if (el.disabled) {
          if (gewollt) nichtGesetzt.push(ZIEL_NACH_ID?.[el.value]?.name || el.value);
          continue;
        }
        const name = ZIEL_NACH_ID?.[el.value]?.name || el.value;
        if (await this.klickeFilterZeile(el, name)) (gewollt ? namen : weg).push(name);
      }
      if (weg.length) abgewaehlt.push(nenne(weg));
      if (namen.length) gesetzt.push(nenne(namen));
    }, this.ORTE_SCHNELLER).finally(() => {
      const offen = window.listeSpaeter === "offen";
      window.listeSpaeter = false;
      if (offen && typeof renderResults === "function") renderResults();
    });

    for (const b of wunsch.verpflegung || []) {
      const el = this.finde(`.js-board[value="${b}"]`, panel);
      if (!el) { nichtGesetzt.push(BOARD_LABELS?.[b] || b); continue; }
      if (!el.checked && await this.klickeFilterZeile(el, BOARD_LABELS?.[b] || b)) {
        gesetzt.push(BOARD_LABELS?.[b] || b);
      }
    }

    // WLAN ohne Aufpreis. (Den Schalter "nur reduzierte Haeuser" gibt es
    // seit dem 19.11.2026 nicht mehr - es gibt keine reduzierten Haeuser.)
    if (wunsch.wlanInklusive) {
      const el = this.finde(".js-wlan", panel);
      if (!el) nichtGesetzt.push("WLAN ohne Aufpreis");
      else if (!el.checked && await this.klickeFilterZeile(el, "WLAN ohne Aufpreis")) gesetzt.push("WLAN ohne Aufpreis");
    }

    if (wunsch.mindestbewertung) {
      const soll = Math.round(Number(wunsch.mindestbewertung) * 10) / 10;
      const regler = this.finde("#fRating", panel);
      if (regler) {
        if (Math.abs(Number(regler.value) - soll) >= 0.05) live("Setzt Bewertungsfilter");
        if (Math.abs(Number(regler.value) - soll) < 0.05) { /* steht schon */ }
        else if (await Zeiger.setzeWert(regler, String(soll), { hinweis: "Bewertung" }) && Math.abs(Number(regler.value) - soll) < 0.05) gesetzt.push(`Bewertung ab ${soll.toFixed(1).replace(".", ",")}`);
        else nichtGesetzt.push(`Bewertung ab ${soll.toFixed(1).replace(".", ",")}`);
      } else {
        const el = this.finde(`.js-rating[value="${wunsch.mindestbewertung}"]`, panel);
        if (el && !el.checked && await this.klickeFilterZeile(el, "Bewertung")) gesetzt.push(`Bewertung ab ${String(wunsch.mindestbewertung).replace(".", ",")}`);
        else if (!el) nichtGesetzt.push(`Bewertung ab ${String(wunsch.mindestbewertung).replace(".", ",")}`);
      }
    }

    if (wunsch.maxStrand !== undefined && wunsch.maxStrand !== null) {
      const el = this.finde(`.js-beach[value="${wunsch.maxStrand}"]`, panel);
      if (el && !el.checked && await this.klickeFilterZeile(el, "Strandnähe")) {
        gesetzt.push(el.closest("label")?.querySelector("span")?.textContent.trim() || "strandnah");
      }
    }

    /* Der Preisregler wird gezogen, nicht geklickt.
       ----------------------------------------------------------------
       Der Rueckgabewert wird ausgewertet: `Zeiger.setzeWert` gibt false
       zurueck, wenn das Element nicht sichtbar ist, und bis zum
       29.09.2026 stand die Preisgrenze trotzdem im Bericht. Der Agent
       meldete "bis 220 €", waehrend der Regler auf 448 stand - gefunden
       von der Seitenpruefung. Bei den Haken war das nie moeglich, dort
       wurde der Rueckgabewert immer geprueft. */
    // Ein Regler, der nicht mehr gewollt ist, geht auf "ohne Grenze"
    for (const [id, gewollt, name] of [["#fPrice", wunsch.maxPreis, "Preisgrenze"], ["#fGesamt", wunsch.budgetGesamt, "Gesamtbudget"]]) {
      const r = this.finde(id, panel);
      if (r && !gewollt && r.max && Number(r.value) < Number(r.max)) live("Entfernt Preisfilter");
      if (r && !gewollt && r.max && Number(r.value) < Number(r.max)
        && await Zeiger.setzeWert(r, String(r.max), { hinweis: `${name} aufheben` })) abgewaehlt.push(name);
    }
    if (wunsch.maxPreis) {
      const regler = this.finde("#fPrice", panel);
      if (regler && Number(regler.value) !== Number(wunsch.maxPreis)) live("Setzt Preisfilter");
      if (!regler) nichtGesetzt.push(`Preisgrenze ${wunsch.maxPreis} €`);
      else if (Number(regler.value) === Number(wunsch.maxPreis)) { /* steht schon */ }
      else if (await Zeiger.setzeWert(regler, String(wunsch.maxPreis), { hinweis: "Preisgrenze" })
        && Number(regler.value) === Number(wunsch.maxPreis)) {
        gesetzt.push(`bis ${Number(wunsch.maxPreis).toLocaleString("de-DE")} € pro Nacht`);
      } else nichtGesetzt.push(`Preisgrenze ${wunsch.maxPreis} €`);
    }

    /* Der Gesamtregler. Steht die Grenze fuer die ganze Reise, gehoert sie
       hierher und nicht an den Nachtregler - siehe filterWerte. */
    if (wunsch.budgetGesamt) {
      const regler = this.finde("#fGesamt", panel);
      if (!regler) nichtGesetzt.push(`Gesamtbudget ${wunsch.budgetGesamt} €`);
      else {
        const max = Number(regler.max);
        const wert = Math.min(max, Number(wunsch.budgetGesamt));
        if (Number(regler.value) !== wert) live("Setzt Preisfilter");
        if (Number(regler.value) === wert) { /* steht schon */ }
        else if (await Zeiger.setzeWert(regler, String(wert), { hinweis: "Gesamtbudget" })
          && Number(regler.value) === wert) gesetzt.push(`bis ${wert.toLocaleString("de-DE")} € gesamt`);
        else nichtGesetzt.push(`Gesamtbudget ${wunsch.budgetGesamt} €`);
      }
    }

    await Zeiger.warte(300);
    /* Zurueck zur Trefferzahl, ruhig (21.11.2026).
       ----------------------------------------------------------------
       Gemeldet: "Die Auswahl vom Pool war voellig verbuggt. Er war
       irgendwie im Impressum." Nachgestellt im Fenster von 1000 x 650:
       Dort steht die Filterspalte nicht fest, sie ist ueber 2600 Pixel
       lang, und fuer "Pool" rollt das Fenster weit hinunter. Faellt die
       Liste dann auf null, wird die Seite kurz - die Sicht bleibt unten
       an der Spalte und an der Fusszeile haengen, Trefferzahl und
       "Nichts gefunden" liegen ausser Sicht. Danach sprang das
       Durchgehen ohne Uebergang nach oben.
       Nur wenn wirklich geklickt wurde und die Zahl nicht zu sehen ist. */
    if (gesetzt.length || abgewaehlt.length) {
      const zahl = this.finde("#resultsCount");
      if (zahl && !Zeiger.imBlick(zahl) && !Zeiger.abbruch) {
        const kopf = this.finde("#resultsTitle") || zahl;
        window.scrollTo({ top: Math.max(0, window.scrollY + kopf.getBoundingClientRect().top - 140), behavior: "smooth" });
        await Zeiger.warteAufScrollende();
      }
    }
    const treffer = document.querySelectorAll(".result-card").length;
    const rest = nichtGesetzt.length ? ` · nicht einstellbar auf dieser Liste: ${nichtGesetzt.join(", ")}` : "";
    return {
      ok: true,
      text: (gesetzt.length || abgewaehlt.length)
        ? `Filter ${[gesetzt.length ? `gesetzt: ${gesetzt.join(", ")}` : null, abgewaehlt.length ? `abgewählt: ${abgewaehlt.join(", ")}` : null].filter(Boolean).join(" · ")} · noch ${treffer} Treffer${rest}`
        : (nichtGesetzt.length
          ? `Nichts eingestellt: ${nichtGesetzt.join(", ")} gibt es auf dieser Liste nicht als Filter.`
          : "Es gab nichts zu filtern, die Auswahl stand schon."),
      daten: { ...this.zustand(), nichtGesetzt, gesetzt: [...gesetzt], abgewaehlt: [...abgewaehlt], reihe, abdruck: this.filterAbdruck() },
    };
  },

  /* Ein Fingerabdruck der Filterspalte.
     ------------------------------------------------------------------
     Gemeldet am 01.10.2026: Die Person war auf den Hotelreiter gewechselt
     - ein Seitenwechsel, der die Spalte zuruecksetzt - und bat den Agenten
     danach, die Filter wieder zu setzen. Er antwortete "Die Filter sind
     schon gesetzt und die Liste steht bereit". Aus seiner Sicht stimmte
     das: Er vergleicht seinen eigenen Stand mit dem, womit er zuletzt
     gefiltert hat, und der hatte sich nicht geaendert. Nur stand auf der
     Seite nichts mehr davon.

     Also wird nicht mehr der Stand mit sich selbst verglichen, sondern
     mit der Seite. Der Abdruck haelt fest, was die Spalte wirklich
     anzeigt: welcher Reiter, welche Haken, welcher Preisregler. Aendert
     er sich, ohne dass der Agent etwas getan hat, war jemand anderes dran. */
  /* Was auf der Seite schon ausgewaehlt ist (04.12.2026).
     ------------------------------------------------------------------
     Ben: "Strandhotel war ohne Grund voreingestellt ... Der Bot soll
     sagen, bevor er startet, was der Nutzer schon ausgewaehlt hat und ob
     er das beibehalten soll." Gelesen wird der gemerkte Filterstand der
     Seite (er gilt auf jedem Reiter und ueberlebt den Seitenwechsel), auf
     der Trefferseite der lebende Stand. Die Preisregler fehlen mit
     Absicht: Ihr Ruhewert haengt vom Monat ab, ein "gesetzt" laesst sich
     ausserhalb der Trefferseite nicht sicher erkennen. Der Gesamtregler
     hat "ohne Grenze" als Ruhewert und ist deshalb dabei. */
  // alles: auch Regionen und der Nachtpreis - nur fuer den Vergleich vorher/nachher (31.12.2026)
  seitenAuswahl({ alles = false } = {}) {
    let g = null;
    try {
      if (this.seite() === "results" && typeof state !== "undefined") {
        g = { categories: [...state.categories], stars: [...state.stars], amenities: [...state.amenities], boards: [...state.boards],
          minRating: state.minRating, maxBeach: state.maxBeach, wlanFrei: state.wlanFrei, minBedrooms: state.minBedrooms, gesamtMax: state.gesamtMax,
          ziele: [...(state.ziele || [])], nacht: alles && typeof priceBounds === "function" && state.priceMax < priceBounds().max ? state.priceMax : null };
      } else g = JSON.parse(sessionStorage.getItem("voyara_filter") || "null");
    } catch { g = null; }
    if (!g) return [];
    const raus = [];
    const L = (o, k) => (typeof o !== "undefined" && o?.[k]) || k;
    for (const k of g.categories || []) raus.push({ art: "kategorie", wert: k, label: L(typeof CATEGORY_LABELS !== "undefined" ? CATEGORY_LABELS : null, k) });
    for (const k of g.stars || []) raus.push({ art: "sterne", wert: String(k), label: `${k} Sterne` });
    for (const k of g.amenities || []) raus.push({ art: "ausstattung", wert: k, label: L(typeof AMENITY_LABELS !== "undefined" ? AMENITY_LABELS : null, k) });
    for (const k of g.boards || []) raus.push({ art: "verpflegung", wert: k, label: L(typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS : null, k) });
    if (Number(g.minRating) > 0) raus.push({ art: "bewertung", wert: Number(g.minRating), label: `Bewertung ab ${String(g.minRating).replace(".", ",")}` });
    if (g.maxBeach != null && g.maxBeach !== "") raus.push({ art: "strand", wert: Number(g.maxBeach), label: Number(g.maxBeach) < 1 ? "direkt am Strand" : `bis ${g.maxBeach} km zum Strand` });
    if (g.wlanFrei) raus.push({ art: "wlan", wert: true, label: "WLAN ohne Aufpreis" });
    if (g.gesamtMax != null) raus.push({ art: "gesamt", wert: Number(g.gesamtMax), label: `höchstens ${g.gesamtMax} € gesamt` });
    if (alles) {
      for (const k of g.ziele || []) raus.push({ art: "region", wert: k, label: (typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[k]?.name) || k });
      if (g.nacht != null) raus.push({ art: "nacht", wert: Number(g.nacht), label: `höchstens ${g.nacht} € pro Nacht` });
    }
    return raus.map((x) => ({ ...x, schluessel: `${x.art}=${x.wert}` }));
  },

  filterAbdruck() {
    if (typeof document === "undefined") return null;
    if (this.seite() !== "results") return null;
    // Spalte noch nicht aufgebaut (gleich nach dem Laden): kein Abdruck - sonst
    // galt die leere Spalte als "Person hat die Filter geaendert" (12.12.2026)
    if (!document.querySelector("#filterPanel input")) return null;
    const haken = [...document.querySelectorAll("#filterPanel input:checked")]
      .map((e) => `${(e.className || "").split(" ")[0]}=${e.value}`).sort();
    const preis = document.getElementById("fPrice");
    const typ = typeof state !== "undefined" ? (state.typ ?? state.type ?? null) : null;
    return JSON.stringify([typ, haken, preis ? String(preis.value) : null]);
  },

  async sortieren(nach) {
    const auswahl = this.finde("#sortSelect");
    if (!auswahl) return this.fehlt("Die Sortierung");
    const option = [...auswahl.options].find((o) => o.value === nach);
    if (!option) return { ok: false, text: `Sortierung "${nach}" gibt es hier nicht.` };
    // Steht die Sortierung schon so, wird sie nicht noch einmal gesetzt -
    // sonst blinkt bei jeder Suche kurz eine Auswahl auf, die niemand
    // geaendert hat.
    if (auswahl.value === nach) return { ok: true, text: `Sortierung steht schon auf: ${option.textContent}`, daten: this.zustand() };

    await Zeiger.setzeWert(auswahl, nach, { hinweis: "sortieren" });
    await Zeiger.warte(300);
    return { ok: true, text: `Sortiert nach: ${option.textContent}`, daten: this.zustand() };
  },

  /* ==================================================================
     Ergebnisse ansehen
     ================================================================== */

  // Der Agent scrollt die Liste durch, statt sie stumm auszulesen. Ohne diese
  // Geste wirken seine Aussagen, als kaemen sie aus dem Nichts.
  async ergebnisseLesen(anzahl = 5, { halteIds = null, vorVorlage = false } = {}) {
    const alle = [...document.querySelectorAll(".result-card")];
    const karten = alle.slice(0, anzahl);
    if (!karten.length) return { ok: true, text: "Keine Treffer zum Ansehen.", daten: { treffer: [] } };
    /* Halte ueber die ganze Liste, nicht an den ersten acht (21.11.2026).
       ----------------------------------------------------------------
       Ben: "Er hat sich immer nur die ersten acht Haeuser angeguckt. Das
       ist halt unnatuerlich." Mit `halteIds` haelt er bei den Haeusern,
       die fuer die Vorlage in Frage kommen - dort, wo sie in der Liste
       stehen. Fehlen sie auf der Seite, ergaenzen gleichmaessig verteilte
       Karten bis drei. Was zurueckgegeben wird (`treffer`), bleibt die
       Stichprobe der ersten `anzahl` - sonst verschoebe die Bewegung das
       Ergebnis. Die Vorlage waehlt ohnehin aus dem ganzen Katalog. */
    const sichtbareKarten = alle.filter((k) => k.offsetParent !== null || k.getClientRects().length);
    let halte = karten;
    /* Gleichmaessig ueber die Liste, nicht oben gehaeuft (10.12.2026, Ben,
       siebter Lauf: "bei geringeren Anzahlen guckt er sich so komisch die
       ersten 4 Haeuser im Detail an und scrollt dann am Ende alles durch -
       er soll konstant einmal durchgehen"). Vorher hielt er an den drei
       staerksten Kandidaten - und die stehen bei Sortierung nach Bewertung
       oben. Jetzt liegen die Halte bei 20, 50 und 80 Prozent der Liste
       (bei kurzen Listen einer in der Mitte, bei sehr kurzen keiner); steht
       ein Kandidat in der Naehe einer Stelle, haelt er dort. */
    {
      const n = sichtbareKarten.length;
      /* Seit 30.12.2026 haelt er vor der Vorlage nirgends mehr an (Tom): einmal ruhig
         durch, angesehen werden die Haeuser gleich danach im Rundgang. */
      const anteile = vorVorlage ? [] : n >= 6 ? [0.2, 0.5, 0.8] : n >= 3 ? [0.5] : [];
      const pos = new Map(sichtbareKarten.map((k, i) => [this.kartenDaten(k)?.id, i]));
      const kandidaten = (Array.isArray(halteIds) ? halteIds : []).filter((id) => pos.has(id)).map((id) => pos.get(id));
      const gewaehlt = [];
      for (const a of anteile) {
        const ziel = Math.round(a * (n - 1));
        const nah = kandidaten.filter((i) => Math.abs(i - ziel) <= Math.max(1, Math.round(n * 0.12)) && !gewaehlt.includes(i))
          .sort((x, y) => Math.abs(x - ziel) - Math.abs(y - ziel))[0];
        const i = nah ?? ziel;
        if (!gewaehlt.includes(i)) gewaehlt.push(i);
      }
      halte = gewaehlt.sort((x, y) => x - y).map((i) => sichtbareKarten[i]).filter(Boolean);
    }

    /* Gelesen werden die ersten Karten - durchlaufen wird die ganze Liste.
       ----------------------------------------------------------------
       Der Nutzer am 30.09.2026: "So hat er ja nicht alle gescannt, und
       wir wollen ja wirklich so tun, als wuerde der Agent alles
       scannen." Er hat recht, und es ist nicht nur Optik: Der Kern
       rechnet ohnehin ueber den ganzen Katalog (`imKatalog`), die
       gelesenen Karten sind nur die Stichprobe von der Seite. Die
       Bewegung zeigt jetzt, was er wirklich ueberblickt.

       Welche Karten in die Auswertung gehen, aendert sich dabei nicht -
       es bleiben dieselben ersten `anzahl`. Sonst waere mit einer
       Bewegung auch das Ergebnis der Erhebung verschoben. */
    const beiHalt = async (karte) => {
      // Am Halt steht, was auf der Karte zu sehen ist: Name und Note.
      // Bewertungen liest er erst auf der Hausseite (21.11.2026).
      const d = this.kartenDaten(karte);
      const item = d && typeof getItemById === "function" ? getItemById(d.id) : null;
      const note = item?.rating != null ? String(item.rating).replace(".", ",") : null;
      await Zeiger.lies(karte, { dauer: 320, hinweis: item ? `${item.name}${note ? ` · ${note} von 5` : ""}` : "vergleiche" });
    };
    const r = await this.scrollDurch({
      elemente: alle, halte, beiHalt, zaehlwort: Werkzeugkasten.artWortJetzt(true), tempoMs: 22, zielSek: 3.5, ganzOben: true, maxPxS: 20000,   // 2,5 wieder 3,5 s (12.12.2026: zu schnell, man sah die Haeuser nicht mehr); 13.12.2026 12000 -> 20000 (Tom: "schnell durchgegangen ... Cursor ruhig")
     
    });
    // Dieselbe Selbstpruefung wie bei den Bewertungen: Steht die Seite still,
    // waehrend der Agent "vergleicht", steht das im Protokoll. Bei wenigen
    // Karten passt die Liste auf den Schirm - dann ist Stillstand richtig.
    if (!r.gescrollt && alle.length >= 8 && typeof Kern !== "undefined") {
      Kern.notieren?.("scroll_ohne_wirkung", { wo: "trefferliste", karten: alle.length });
    }
    const treffer = karten.map((k) => this.kartenDaten(k)).filter(Boolean);
    return { ok: true, text: `${treffer.length} Angebote verglichen.`, daten: { treffer, gescrollt: r.gescrollt } };
  },

  /* Einmal ganz durch, mit Halt unterwegs.
     ------------------------------------------------------------------
     Dieselbe Bewegung fuer die Trefferliste und fuer die Bewertungen,
     damit es nicht zwei Fassungen gibt, die auseinanderlaufen. Der
     Nutzer am 30.09.2026 zu beiden Stellen: "Er muss einfach einen ganz
     schnellen Durchlauf machen, die komplette Seite runterscrollen und
     dann wieder hoch", und unterwegs "zum Beispiel bei 30 von 100
     anhalten, den genauer scannen, weiterscrollen".

     Drei Dinge macht sie richtig, die vorher falsch waren:

       - Gemessen wird am ersten und letzten Element, nicht am Kasten
         darum. Der hatte im Moment der Messung die Hoehe 0, und damit
         war die Scrollstrecke null Pixel, waehrend der Zaehler lief.
         Gemessen wird so lange, bis die Seite wirklich steht.
       - Die Schrittweite ist 0,8 Fensterhoehen. Vorher waren es feste
         18 Spruenge, bei einer langen Liste also drei Bildschirme auf
         einmal - das sieht aus wie Ueberspringen, nicht wie Lesen.
       - Der Zaehler haengt an der Scrollposition, nicht an einem eigenen
         Takt. Am Ende steht deshalb genau die Zahl da, die es gibt.

     `halte` sind Elemente, an denen angehalten wird; `beiHalt` bekommt
     das Element und die laufende Nummer. Rueckgabe sagt, ob sich
     wirklich etwas bewegt hat. */
  /* Senkrechte Bewegungsunschaerfe fuer scrollDurch (12.12.2026).
     Ein SVG-Filter, den alle Karten der Liste teilen; geaendert wird nur
     seine Staerke, weich nachgefuehrt (rund 0,1 s). weg() nimmt ihn ab. */
  unschaerfe(elemente) {
    const leer = { setze() {}, weg() {} };
    if (typeof document === "undefined" || !document.body || !elemente?.length) return leer;
    const NS = "http://www.w3.org/2000/svg";
    let blur = document.getElementById("vyBewegungsBlur");
    if (!blur) {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
      svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
      const f = document.createElementNS(NS, "filter");
      f.id = "vyBewegung"; f.setAttribute("x", "0"); f.setAttribute("y", "-20%"); f.setAttribute("width", "100%"); f.setAttribute("height", "140%");
      f.setAttribute("color-interpolation-filters", "sRGB");
      blur = document.createElementNS(NS, "feGaussianBlur");
      blur.id = "vyBewegungsBlur"; blur.setAttribute("stdDeviation", "0 0");
      f.appendChild(blur); svg.appendChild(f); document.body.appendChild(svg);
    }
    let jetzt = 0, hoechste = 0, an = false;
    const schreibe = (w) => {
      jetzt = w < 0.15 ? 0 : w;
      blur.setAttribute("stdDeviation", `0 ${jetzt.toFixed(2)}`);
      const soll = jetzt > 0;
      if (soll !== an) { an = soll; for (const el of elemente) el.style.filter = soll ? "url(#vyBewegung)" : ""; }
      hoechste = Math.max(hoechste, jetzt);
    };
    return {
      setze(ziel, sofort = false) {
        if (document.hidden) return;
        const w = sofort ? ziel : jetzt + (ziel - jetzt) * 0.3;
        if (Math.abs(w - jetzt) > 0.05 || (w < 0.15 && jetzt)) schreibe(w);
      },
      weg() {
        schreibe(0);
        try { if (hoechste && typeof Kern !== "undefined") Kern.notieren?.("bewegungsunschaerfe", { max: Math.round(hoechste * 10) / 10, elemente: elemente.length }); } catch { /* ohne Kern */ }
      },
    };
  },

  async scrollDurch({ elemente, halte = [], beiHalt = null, zaehlwort = "", tempoMs = 24, zielSek = 7, zurueck = true, ganzOben = false, ab = null, bisHalt = false, maxPxS = 24000, haltFaktor = 1 }) {
    // Unschaerfe nur bei den Bewertungen (13.12.2026, Tom: "bei den Bewertungen viel gebracht. Bei den Hotels war das ... komisch")
    const unscharf = zaehlwort === "Bewertungen";
    /* Erst losscrollen, wenn die Seite steht (19.11.2026).
       Ben: "Die Seite hat noch gar nicht richtig geladen und er scrollt
       schon so ganz verrueckt runter." Gewartet wird auf das Ende des
       Ladens, hoechstens drei Sekunden - laedt etwas gar nicht, soll der
       Agent nicht stehen bleiben. */
    for (let i = 0; i < 30 && (document.readyState !== "complete" || (typeof applyScenes === "function" && applyScenes.laedt)) && !Zeiger.abbruch; i++) await Zeiger.warte(100);
    // Gezaehlt wird nur, was auf der Seite zu sehen ist - ausgeblendete
    // Karten (Filter, Saison) liefen sonst im Zaehler mit
    elemente = elemente.filter((el) => el.offsetParent !== null || el.getClientRects().length);
    const mass = await this.strecke(elemente);
    if (!mass) {
      // Zu kurz zum Scrollen: dann nur die Haltepunkte ansehen
      for (let i = 0; i < halte.length && !Zeiger.abbruch; i++) {
        if (beiHalt) await beiHalt(halte[i], i + 1);
      }
      return { gescrollt: false, strecke: 0, gesamt: elemente.length };
    }
    const { von, bis } = mass;
    const gesamt = elemente.length;
    /* Die Oberkante jeder Karte, einmal gemessen.
       ------------------------------------------------------------------
       Daran haengt der Zaehler. Bis zum 02.10.2026 rechnete er mit dem
       Anteil der SCROLLSTRECKE: `Math.round(gesamt * anteil)`. Das ist
       eine Schaetzung, und man sieht sie - die Zahl sprang, bevor sich
       etwas bewegte, und bei verschieden hohen Karten passte sie nie.
       Der Nutzer: "Es muss ja wirklich pro Kachel, die er ueberfliegt,
       eine Zahl hochgehen. Das kann man doch bestimmt auch echt
       einbauen, ohne dass man es so schlecht faken muss."

       Jetzt zaehlt, was wirklich durch das Fenster gelaufen ist: Eine
       Karte zaehlt, sobald ihre Oberkante den unteren Rand erreicht hat.
       Die Zahl kann damit gar nicht mehr von der Bewegung abweichen. */
    /* Gezaehlt wird die Oberkante, aber mit Abzug (09.11.2026).
       ------------------------------------------------------------------
       Gemeldet: "Er hat bei 476 aufgehoert, was an sich auch richtig war,
       aber er war noch nicht mit allen Hotels durch optisch."

       Nachgemessen: Der Zaehler stand bei 476 von 476, als noch 643
       Pixel zu scrollen waren. Grund war diese Zeile - eine Karte galt
       als gesehen, sobald ihre OBERKANTE den unteren Fensterrand
       erreichte. Die letzten Karten eines Fensters zaehlten damit immer
       eine Fensterhoehe zu frueh, und am Ende stand die volle Zahl da,
       waehrend unten noch Haeuser vorbeiliefen.

       Jetzt zaehlt eine Karte, wenn sie wirklich im Bild war: ihre
       Oberkante muss die Mitte des Fensters passiert haben. Die Zahl
       laeuft damit der Bewegung hinterher statt voraus, und das ist die
       richtige Richtung - sie beschreibt, was man gesehen HAT. */
    const kanten = elemente.map((el) => window.scrollY + el.getBoundingClientRect().top);
    const gesehen = (bisY) => {
      const rand = bisY + window.innerHeight * 0.5;
      let n = 0;
      for (const k of kanten) if (k <= rand) n++;
      return Math.min(gesamt, n);
    };
    /* Kleinere Schritte als bisher (0,8 Fensterhoehen): Bei 0,35 wirkt es
       wie Lesen statt wie Blaettern, und zwischen zwei Schritten aendert
       sich der Zaehler um wenige Karten statt um ein Dutzend. Die
       Gesamtdauer bleibt gleich, der Takt passt sich an. */
    /* Der Zeiger faehrt mit (09.11.2026)
       ------------------------------------------------------------------
       Gemeldet: "Dieser Cursor mit der Suche ist irgendwie unten links
       gewesen, obwohl er schon bei den Hotels runtergescrollt hat. Der
       war irgendwie verbuggt und nicht an der richtigen Stelle."

       Richtig gesehen, und es war kein Fehler, sondern eine Luecke:
       Diese Schleife hat den Zeiger nie angefasst. Er stand da, wo ihn
       die letzte Handlung abgestellt hatte - bei der Filterspalte, also
       unten links -, und zaehlte von dort aus Hotels, die ganz woanders
       vorbeiliefen. Nur an den Haltepunkten sprang er auf eine Karte.

       Jetzt bleibt er an der Karte, die gerade in der Mitte des Fensters
       steht. Gesetzt wird die Stelle ohne Animation (`setzePosition`):
       `bewegeZu` wuerde bei jedem Schritt eine eigene Fahrt starten und
       die Schleife ausbremsen. */
    /* Feste Hoehe, die Karten laufen darunter durch (21.11.2026).
       Klebte der Zeiger an der Oberkante der Karte in der Mitte, wanderte
       er mit ihr nach oben und sprang beim Wechsel zur naechsten Karte
       wieder zurueck - ein Saegezahn, sobald die Seite fliessend laeuft.
       So steht er wie eine ruhende Hand ueber der Liste. */
    let ruheY = null;   // bei Listen von oben: Hoehe der ersten Karte (13.12.2026)
    const ruhePunkt = () => {
      if (Zeiger.armB?.() || !Zeiger.el) return null;
      const mitte = ruheY ?? window.innerHeight * 0.42;
      let beste = null, abstand = Infinity;
      for (const el of elemente) {
        const k = el.getBoundingClientRect();
        if (k.bottom < 0 || k.top > window.innerHeight) continue;
        const d = Math.abs(k.top + k.height / 2 - mitte);
        if (d < abstand) { abstand = d; beste = k; }
      }
      if (!beste) return null;
      return { x: Math.round(beste.left + Math.min(beste.width * 0.3, 120)), y: Math.round(mitte) };
    };
    const zeigerMitfuehren = () => {
      const r = ruhePunkt();
      if (!r) return;
      Zeiger.zeigen();
      Zeiger.setzePosition(r.x, r.y);
    };
    // Hin zur Ruhestelle gleiten statt springen: am Anfang (der Zeiger kam
    // von woanders, gemessen bis 608 Pixel) und nach jedem Halt (70 bis
    // 106 Pixel von der Haltekarte zurueck).
    const zurRuhe = async () => {
      const r = ruhePunkt();
      if (!r || Zeiger.abbruch) return;
      const k = Zeiger.el.getBoundingClientRect();
      if (Math.hypot(k.left - r.x, k.top - r.y) > 4) { Zeiger.zeigen(); await Zeiger.bewegeZu(r.x, r.y, { ueberschwingen: false, faktor: imHalt ? haltFaktor : 1 }); }
    };
    /* Fliessend statt in Spruengen (21.11.2026).
       ------------------------------------------------------------------
       Ben: "Er ist jetzt so komisch verbuggt immer im oberen Bereich und
       man kann gar nicht mehr richtig wahrnehmen, was er macht. Das ist so
       ein ganz unruhiges Verhalten." Gemessen bei 435 Hotels: Die Seite
       sprang in Schritten von 315 Pixeln (einmal 3411), dazwischen stand
       sie in den meisten Bildern still, rund 14.000 Pixel pro Sekunde.
       Die alte Rechnung peilte 2,5 Sekunden fuer jede Liste an - bei
       140.000 Pixeln Seite geht das nur als Geflacker.

       Jetzt rollt die Seite Bild fuer Bild mit fester Geschwindigkeit:
       mindestens 3000, hoechstens 6000 Pixel pro Sekunde, sonst rund 20
       Sekunden fuer die ganze Strecke. Eine lange Liste dauert damit
       laenger - Bens Entscheidung: "Zur Not dauert das halt einfach ein
       bisschen laenger." Im Hintergrundtab gibt es keine Bilder; dort
       springt die Seite ans Ende, statt stehenzubleiben. */
    /* Schneller, aber weiter fliessend (22.11.2026). Ben: "30 Sekunden ist
       echt schon sehr lang ... im besten Fall maximal 25." Ziel 17 statt 20
       Sekunden fuer die Strecke, hoechstens 7500 statt 6000 Pixel pro
       Sekunde - weiterhin Bild fuer Bild (rund 125 Pixel je Bild bei 60
       Bildern pro Sekunde), also ohne die Spruenge von damals. */
    /* Feste Zeit statt fester Geschwindigkeit (06.12.2026). Ben: "wenn er
       so eine 600 Seiten Hotelliste sich anschaut, dann braucht er dafuer
       teilweise 50 Sekunden. Und eigentlich hatten wir ja gesagt, 30
       Sekunden soll schon maximal sein ... so schnell, dass es trotzdem
       nicht verbuggt aussieht, aber man das Gefuehl hat, er geht die Liste
       durch." Gemessen: 14 s je Liste und 14 s je Bewertungsliste, bei
       zwei Haeusern 66 s fuer den ganzen Zug. Jetzt hat jede Strecke eine
       Zielzeit (Liste 7 s, Bewertungen 3 s), egal wie lang sie ist -
       weiter Bild fuer Bild, ohne Spruenge. */
    /* Reine Durchgaenge schneller (11.12.2026, Tom: "das Runterscrollen auf
       der Seite, das kann er schon noch ein bisschen schneller machen. Vor
       allem bei diesen Durchgaengen, wo er halt wirklich nur runterscrollt").
       Obergrenze 24000 -> 32000 Pixel pro Sekunde; bei langen Listen griff
       die alte Grenze und die Zielzeit wurde nie erreicht. */
    /* Zurueck auf 24000 (12.12.2026): Bei 32000 liefen zwischen zwei
       Filmbildern 12 Haeuser durch, sichtbar waren 3 - "er scrollt
       vielleicht 30 Haeuser und gibt es an als 600". Der Zaehler war
       ehrlich, aber die Bewegung zeigte die Menge nicht mehr. */
    /* Haeuserlisten hoechstens 12000 (12.12.2026, Ben: "dann gerne nochmal so
       anpassen"): jedes Haus laeuft sichtbar durchs Bild, rund 3 Karten je
       Bildschirmhoehe und Zehntelsekunde statt 9-12. 600 Haeuser dauern
       damit rund 15 statt 7 s. Bewertungslisten bleiben bei 24000. */
    const geschwindigkeit = Math.min(maxPxS, Math.max(2500, (bis - von) / zielSek));
    const naechstesBild = () => new Promise((f) => (document.hidden
      ? setTimeout(() => f(performance.now()), 16)
      : requestAnimationFrame(f)));
    let imHalt = false;
    const startY = window.scrollY;
    let weiteste = startY;
    let naechstes = 0;
    let y = von;
    /* Der Zaehler haengt an der echten Position, nicht an der geplanten.
       ------------------------------------------------------------------
       Gemeldet am 02.10.2026: "Er scrollt drei Hotels runter und dann
       springt die Zahl schon von 0 bis 70 und dann scrollt er erst bis zur
       70. Stelle. Bleibt kurz stehen, dann springt die Zahl von 70 auf 120
       und danach scrollt er dann erst zur 120. Stelle. Also es geht nicht
       auf die gesamte Scrolldauer kontinuierlich hoch die Zahl."

       Die Ursache stand hier: Gezaehlt wurde gegen `y` - die Stelle, zu
       der gleich gescrollt WERDEN SOLL. Bei einem Haltepunkt springt `y`
       auf dessen Position, und die Zahl sprang mit, bevor sich das Bild
       bewegt hatte. Die Zahl lief der Bewegung also voraus, und genau das
       sieht man.

       Jetzt wird `window.scrollY` gelesen, also wo die Seite wirklich
       steht. Die Zahl kann der Bewegung damit nicht mehr vorauslaufen.
       Und sie laeuft nur nach oben: Ein Haltepunkt scrollt gelegentlich
       ein Stueck zurueck, und eine Zahl, die beim Durchgehen wieder
       kleiner wird, liest sich als Fehler. */
    let hoechste = 0;
    const beschriften = () => {
      if (!zaehlwort) return;
      hoechste = Math.max(hoechste, gesehen(window.scrollY));
      Zeiger.beschrifte?.(`${Math.max(1, hoechste)} von ${gesamt} ${zaehlwort}`);
    };
    /* Immer von oben anfangen - sichtbar (11.12.2026, Ben: "wenn er unten
       bei den Filtern ist, scannt er von unten ... er soll immer von oben
       anfangen, sonst erkennt man das Schema nicht"). Bisher sprang die
       Seite ohne Bewegung an den Anfang, und der Zeiger blieb unten bei den
       Filtern stehen. Jetzt rollt die Seite sichtbar nach oben, der Zeiger
       faehrt auf das erste Element, dann geht es nach unten. */
    try { if (typeof Kern !== "undefined") Kern.notieren?.("scan_von_oben", { vorher: Math.round(window.scrollY), von: Math.round(ab != null ? ab : von), elemente: elemente.length }); } catch { /* ohne Kern */ }
    /* Bei Listen ganz an den Seitenanfang, dort 2 Sekunden stehen, dann
       erst los (11.12.2026, Ben: "ganz nach oben auf die Seite scrollen
       und dann kurz 2 Sekunden warten und dann erst mit der Recherche
       beginnen ... so ist es jetzt 'n bisschen zu schnell"). Die 2 s
       sind echte Sekunden, unabhaengig vom Tempo-Regler. */
    if (ganzOben) {
      if (window.scrollY > 4) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        await Zeiger.warteAufScrollende?.();
      }
      /* Erst auf die erste Karte, dort ruhig stehen, dann los (13.12.2026, Tom: "dass er erst auf die erste
         Karte geht, wirklich vielleicht eine halbe Sekunde kurz wartet und dann anfaengt"). Der Zeiger gleitet
         in der Pause oben zu seiner Ruhestelle ueber der ersten Karte; danach bewegt er sich beim Scrollen
         nicht mehr. Die 2 s oben (A15) zaehlen ab hier, mindestens 0,5 s steht er still auf der Karte. */
      const vorZeiger = performance.now();
      if (window.scrollY > 4) window.scrollTo({ top: 0, behavior: "instant" });
      // Die Ruhestelle liegt auf der ersten Karte und bleibt in dieser Hoehe, waehrend die Liste darunter durchlaeuft
      const erste = elemente[0]?.getBoundingClientRect();
      if (erste) ruheY = Math.round(Math.min(window.innerHeight * 0.6, Math.max(window.innerHeight * 0.42, erste.top + Math.min(90, erste.height / 3))));
      await zurRuhe();
      // 17.12.2026 Tom: "dieses Warten am Anfang etwas lang" - 2 s -> 1,2 s (A15 bleibt: Pause oben, mind. 0,5 s auf der Karte)
      const ruhig = Math.max(500, this.PAUSE_OBEN_MS - (performance.now() - vorZeiger));
      try { if (typeof Kern !== "undefined") Kern.notieren?.("pause_oben", { ms: Math.round(performance.now() - vorZeiger + ruhig) }); } catch { /* ohne Kern */ }
      await Zeiger.warte(ruhig * (Zeiger.tempo || 1));
    }
    /* Ein Zug von oben nach unten, ohne Zwischenhalt (11.12.2026 abends,
       Ben: "dieses Scrollen vom Anfang an der Seite aktuell ein bisschen
       unnatuerlich ... ganz am Anfang sehr gut"). Ursache: Seit dem
       11.12. lief der Anfang in drei Stuecken - weich nach oben, weich
       zum Listenanfang, dort halten, Zeiger auf die erste Karte, Zeiger
       zur Ruhestelle, dann erst der gleichmaessige Zug. Jetzt beginnt
       der gleichmaessige Zug dort, wo die Seite steht (oben bzw. bei
       `ab`), und der Zeiger gleitet einmal zur Ruhestelle. */
    if (ganzOben || ab != null) {
      if (ab != null && Math.abs(window.scrollY - ab) > 4) window.scrollTo({ top: ab, behavior: "instant" });
      y = ab != null ? window.scrollY : Math.min(window.scrollY, von);
    } else {
      if (Math.abs(window.scrollY - von) > 40) {
        window.scrollTo({ top: von, behavior: "smooth" });
        await Zeiger.warteAufScrollende?.();
      }
      window.scrollTo({ top: von, behavior: "instant" });
    }
    beschriften();
    /* Die Zahl folgt jeder Bewegung, nicht nur den Schritten.
       ----------------------------------------------------------------
       Gemeldet am 03.10.2026: Die Zahl springt, und danach scrollt er.
       Beschriftet wurde nur nach jedem Schritt und nach jedem Halt; das
       weiche Scrollen zu einem Haltepunkt lief ohne Zahl, und am Ende
       stand der Sprung. Jetzt liest ein Takt alle 40 ms die echte
       Position - die Zahl laeuft mit, Karte fuer Karte. */
    // Derselbe Takt fuehrt den Zeiger mit - auch waehrend des weichen
    // Scrollens zu einem Haltepunkt, wo die Schleife unten nicht laeuft.
    /* Waehrend eines Halts schweigt der Takt (21.11.2026): Er setzte den
       Zeiger alle 40 ms auf die Liste zurueck, waehrend `Zeiger.lies` ihn
       zur Haltekarte fuhr, und ueberschrieb dessen Beschriftung ("sieht
       sich X genauer an") mit dem Zaehler. Beides flackerte. */
    const ticker = setInterval(() => { if (imHalt) return; zeigerMitfuehren(); if (zaehlwort) beschriften(); }, 40);
    /* Bewegungsunschaerfe (12.12.2026, Tom: "so 'n gewissen Blur-Effekt ...
       wie bei so 'nem Spielautomaten, dass man dadurch das klarer macht,
       dass da aktuell 'ne schnelle Bewegung ist"). Senkrecht, nur auf den
       Karten - Zeiger und Zaehler bleiben scharf. Staerke nach der echten
       Geschwindigkeit; kurz vor jedem Halt blendet sie aus, die Karte, bei
       der er anhaelt, ist scharf. Haeuser- und Bewertungslisten. */
    const blur = unscharf ? this.unschaerfe(elemente) : { setze() {}, weg() {} };
    const halten = async (el, nr) => {
      blur.setze(0, true);
      imHalt = true;
      Zeiger.nurAbwaerts = true;   // beim Halt nie zurueckscrollen (17.12.2026)
      try { if (beiHalt) await beiHalt(el, nr); await zurRuhe(); } finally { imHalt = false; Zeiger.nurAbwaerts = false; }
    };
    try {
    imHalt = true;
    try { await zurRuhe(); } finally { imHalt = false; }
    let zuletzt = await naechstesBild();
    while (y < bis && !Zeiger.abbruch) {
      // Ein Halt, sobald die naechste Haltekarte in der Mitte des Fensters
      // steht. Dort ist sie ganz im Bild, und `Zeiger.lies` muss nicht
      // mehr scrollen - vorher lag der Halt bis zu einer halben
      // Fensterhoehe voraus und die Seite ruckte dafuer zurueck.
      while (naechstes < halte.length && !Zeiger.abbruch) {
        const el = halte[naechstes];
        const k = el.getBoundingClientRect();
        if (k.top + Math.min(k.height, window.innerHeight * 0.6) / 2 > window.innerHeight * 0.5) break;
        await halten(el, naechstes + 1);
        naechstes += 1;
        y = Math.max(y, window.scrollY);
        // Nach dem Halt wieder die Zahl - der Halt hat den Zeiger
        // beschriftet, und ohne das stand dort bis zum naechsten Schritt
        // "Bewertung 3 von 5" statt des Zaehlers.
        beschriften();
        zuletzt = await naechstesBild();   // die Haltezeit zaehlt nicht als Strecke
      }
      // Stichprobe im Durchgang: nach dem letzten Halt stehen bleiben, dort geht es ins Haus (11.12.2026)
      if (bisHalt && naechstes >= halte.length) break;
      const jetzt = await naechstesBild();
      const dt = Math.min(50, Math.max(0, jetzt - zuletzt));
      zuletzt = jetzt;
      y = document.hidden ? bis : Math.min(bis, y + geschwindigkeit * dt / 1000);
      {
        // Naht ein Halt (in rund 0,18 s erreicht), wird die Liste wieder scharf
        let ziel = Math.min(10, geschwindigkeit / 2000);
        const naechsterHalt = halte[naechstes];
        if (naechsterHalt) {
          const k = naechsterHalt.getBoundingClientRect();
          const rest = k.top + Math.min(k.height, window.innerHeight * 0.6) / 2 - window.innerHeight * 0.5;
          if (rest < geschwindigkeit * 0.18) ziel = 0;
        }
        if (bis - y < geschwindigkeit * 0.18) ziel = 0;
        blur.setze(ziel);
      }
      window.scrollTo({ top: y, behavior: "instant" });   // "instant": style.css setzt scroll-behavior: smooth, und mit "auto" lief die Seite dem Zaehler hinterher
      weiteste = Math.max(weiteste, window.scrollY);
      zeigerMitfuehren();
      beschriften();
    }
    // Was noch offen ist, weil die Strecke vorher zu Ende war
    while (naechstes < halte.length && !Zeiger.abbruch) {
      await halten(halte[naechstes], naechstes + 1);
      naechstes += 1;
    }
    } finally { if (ticker) clearInterval(ticker); blur.weg(); }
    if (zaehlwort && !Zeiger.abbruch && !bisHalt) {
      // Am Ende steht unten die letzte Karte im Bild - die Zahl kommt
      // dort von selbst an; gesetzt wird sie nur, falls die letzte Karte
      // niedriger ist als der Rand
      beschriften();
      if (hoechste < gesamt) Zeiger.beschrifte?.(`${gesamt} von ${gesamt} ${zaehlwort}`);
      await Zeiger.warte(160);
    }
    const gescrollt = Math.abs(weiteste - startY) > 8;
    Zeiger.beschrifte?.("");
    // Zurueck nach oben sichtbar statt mit einem Sprung - der Sprung war
    // das "super schnell wieder nach oben" vom 02.10.2026
    if (!zurueck) return { gescrollt, strecke: bis - von, gesamt };   // der naechste Schritt scrollt selbst dorthin, wo er hinwill
    window.scrollTo({ top: von, behavior: "smooth" });
    /* Warten, bis die Seite oben steht (21.11.2026). Mit festen 450 ms
       lief der naechste Schritt schon los, waehrend die Seite noch ueber
       100.000 Pixel zuruecklief. Die Notbremse von `warteAufScrollende`
       (1,2 s) bleibt; danach steht die Seite in jedem Fall oben. */
    await Zeiger.warteAufScrollende();
    if (Math.abs(window.scrollY - von) > 4) window.scrollTo({ top: von, behavior: "instant" });
    return { gescrollt, strecke: bis - von, gesamt };
  },

  /* Die Strecke ueber eine Reihe von Elementen - gemessen an ihnen
     selbst, nicht am Kasten darum, und so lange wiederholt, bis die
     Seite steht. Gibt null zurueck, wenn es nichts zu scrollen gibt. */
  async strecke(elemente) {
    for (let versuch = 0; versuch < 8; versuch++) {
      if (elemente.length) {
        const oben = elemente[0].getBoundingClientRect();
        const unten = elemente[elemente.length - 1].getBoundingClientRect();
        const hoehe = (unten.bottom + window.scrollY) - (oben.top + window.scrollY);
        if (hoehe > window.innerHeight) {
          return {
            von: window.scrollY + oben.top - 120,
            bis: window.scrollY + unten.bottom - window.innerHeight + 80,
            hoehe,
          };
        }
      }
      await new Promise((f) => setTimeout(f, 60));
    }
    return null;
  },

  /* Nach einem Filter: Suchen klicken und die Zahl ablesen (21.11.2026).
     ------------------------------------------------------------------
     Ben: "Nachdem man zum Beispiel sowas wie Fruehstueck ausgewaehlt hat,
     finde ich es gut, dass er den Filter dann setzt und nochmal auf
     Suchen klickt. Aber da soll er sich dann nur an den Ausgaben von der
     Seite orientieren, wie viele Hotels das bedeuten wuerde. Aber er soll
     nicht schon mal alle Haeuser scannen."

     Die Zahl kommt von der Seite ("26 von 462 Ergebnissen"), und der
     Zeiger bleibt einen Moment darauf - so sieht man, woher der Agent sie
     hat. Der Suchknopf ist derselbe, den auch die Person drueckt. */
  async trefferZahlZeigen() {
    if (this.seite() !== "results") return this.fehlt("Die Trefferliste");
    /* Ohne Klick auf "Suchen" (22.11.2026). Ben: Die Filter wirken sofort,
       der Klick aenderte nichts und wirkte verwirrend. Der Zeiger faehrt
       direkt zur Trefferzahl - woher die Zahl kommt, sieht man weiter. */
    const knopf = null;
    const zahl = this.finde("#resultsCount");
    const treffer = this.zustand().trefferGesamt;
    if (zahl) await Zeiger.lies(zahl, { dauer: 900, hinweis: "liest die Trefferzahl" });
    return { ok: true, text: `Trefferzahl abgelesen: ${treffer ?? "?"}`, daten: { treffer, geklickt: !!knopf } };
  },

  /* Einmal ganz durch die Liste.
     ------------------------------------------------------------------
     Der Nutzer am 27.09.2026: "Wenn er schon mal guckt, wie viele Hotels
     es gibt, dann sollte er auf jeden Fall einmal komplett runterscrollen
     - das macht er aktuell noch nicht."

     Das ist der Unterschied zwischen "ich habe 41 Haeuser gefunden" als
     Behauptung und als Beobachtung. Gescrollt wird schnell, mit einem
     Zaehler daneben: Niemand liest 41 Karten einzeln, und so tut der
     Agent auch nicht so. In die einzelnen Haeuser geht er hier noch
     nicht - das kommt spaeter, wenn die engere Auswahl steht. */
  /* Optionen (06.12.2026): Nach einer Aenderung (Budget, Verpflegung,
     Wuensche) geht er kuerzer durch und haelt bei zwei, drei Haeusern -
     Ben: "Er soll dann ja die Tabelle durchgehen, 'n paar Haeuser kurz
     scannen und dann weitergehen." Die erste Umschau bleibt ohne Halte
     (Ben, 21.11.). */
  /* Flug in der Suchmaske sichtbar einstellen (06.12.2026): Haken "Flug
     dazubuchen", Abflughafen, Klasse. Keine Suche - an den Haeusern aendert
     der Flug nichts. Die Maske schreibt jede Aenderung sofort in Flug.set. */
  async flugInMaskeSetzen({ mit = true, ab = null, klasse = null } = {}) {
    const gesetzt = [];
    const box = this.finde("#sbWithFlight");
    if (box && box.checked !== !!mit) { await Zeiger.klicke(box, { hinweis: mit ? "Flug dazubuchen" : "ohne Flug" }); gesetzt.push(mit ? "Flug" : "ohne Flug"); }
    if (mit && ab && typeof Flug !== "undefined") {
      // Alle genannten, nicht nur der erste (29.12.2026)
      const soll = Flug.codeListe(ab);
      const knopf = this.finde("#sbFlightFrom");
      const pop = this.finde("#sbFlightPop");
      /* Gegen die Haken in der Maske pruefen, nicht gegen den gemerkten
         Flugstand (10.12.2026, Bens siebter Lauf): Stand Stuttgart schon im
         Speicher, klickte der Agent nur "Flug dazubuchen" - und Flughafen
         und Klasse waren wie von selbst ausgefuellt. */
      const angehakt = [...pop?.querySelectorAll(".js-sb-ab:checked") || []].map((el) => el.value);
      if (soll.length && knopf && pop && !(angehakt.length === soll.length && soll.every((c) => angehakt.includes(c)))) {
        await Zeiger.klicke(knopf, { hinweis: "Abflughafen" });
        for (const el of pop.querySelectorAll(".js-sb-ab")) {
          if (el.checked && !soll.includes(el.value)) await Zeiger.klicke(el, { hinweis: el.value });
          if (!el.checked && soll.includes(el.value)) await Zeiger.klicke(el, { hinweis: Flug.abText(el.value) });
        }
        const ok = this.finde("#sbFlightApply");
        if (ok) await Zeiger.klicke(ok, { hinweis: "übernehmen" });
        gesetzt.push(`ab ${Flug.abText(soll.join(","))}`);
      }
    }
    if (mit && klasse) {
      const sel = this.finde("#sbFlightClass");
      if (sel && sel.value !== klasse) {
        await Zeiger.setzeWert(sel, klasse, { hinweis: "Klasse" });
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        gesetzt.push(typeof Flug !== "undefined" && Flug.KLASSEN[klasse] ? Flug.KLASSEN[klasse].label : klasse);
      }
    }
    /* G19 Nach jeder Aenderung in der Suchmaske auf "Suchen" (09.12.2026).
       Ben, sechster Lauf: "Immer wenn er irgendwas an der Seite einstellt,
       soll er noch mal neu auf Suchen klicken, weil das veraendert ja Sachen
       an der Seite." Die Filterspalte wirkt weiter sofort (22.11.2026). */
    let gesucht = false;
    if (gesetzt.length) {
      const form = this.finde("#sbForm");
      const knopf = form?.querySelector('button[type="submit"], .btn-accent');
      if (knopf) { await Zeiger.klicke(knopf, { hinweis: "suchen" }); gesucht = true; await Zeiger.warte(400); }
    }
    return { ok: true, text: gesetzt.length ? `In der Suchmaske eingestellt und gesucht: ${gesetzt.join(", ")}.` : "Der Flug stand schon so in der Suchmaske.", daten: { gesetzt, gesucht } };
  },

  async listeUeberfliegen({ zielSek = 3.5, halteAnteile = [], halteHinweis = null } = {}) {
    const liste = this.finde("#resultList");
    if (!liste) return this.fehlt("Die Trefferliste");
    /* Nur, was wirklich buchbar in der Liste steht.
       ------------------------------------------------------------------
       Gemeldet am 02.10.2026: "Er zaehlt von 0 bis 205 Hotels hoch,
       obwohl er die Filter schon gesetzt hatte und am Ende nur 125
       rauskamen. Die Zahl darf dann halt auch nur maximal die Zahl sein,
       die auch buchbar sind. Und auch nur die Hotels darf man dann dort
       runterscrollen."

       Karten, die die Seite ausgeblendet hat (ausserhalb der Saison,
       weggefiltert), zaehlen nicht mehr mit und werden auch nicht mehr
       abgefahren. Eine Zahl, eine Quelle - dieselbe Regel wie bei den
       Regionenzahlen in der Filterspalte. */
    const sichtbar = (el) => !!el.offsetParent && !el.hidden && el.getBoundingClientRect().height > 0;
    const alleKarten = [...liste.querySelectorAll(".result-card")];
    const karten = alleKarten.filter(sichtbar);
    if (karten.length !== alleKarten.length && typeof Kern !== "undefined") {
      Kern.notieren?.("karten_ausgeblendet", { sichtbar: karten.length, gesamt: alleKarten.length });
    }
    if (!karten.length) {
      // Bei null Treffern zeigt der Zeiger auf das, was die Seite sagt,
      // statt dort stehen zu bleiben, wo der letzte Filter war (21.11.2026)
      const leer = this.finde(".result-empty") || this.finde("#resultsCount");
      if (leer && !Zeiger.abbruch) await Zeiger.lies(leer, { dauer: 900, hinweis: "keine Treffer" });
      return { ok: true, text: "Keine Treffer zum Durchsehen.", daten: { karten: 0, gescrollt: false } };
    }

    /* Vier Halte, von oben nach unten, und er merkt sie sich.
       ----------------------------------------------------------------
       Der Nutzer am 02.10.2026 beschreibt den Ablauf, den er erwartet:
       "Dass er einfach wirklich von oben bis unten runtergeht und dann
       bei manchen Hotels stoppt" - und weiter, als besserer Vorschlag
       als der bisherige: "dass er quasi, waehrend er die Hotels
       durchgeht und immer stoppt, dass da dann steht: speichere Hotel
       fuer spaetere Ansicht. Dann kann er nachher auch zwischen den
       Product Detail Pages springen."

       Hier laeuft davon der erste Teil: von oben nach unten, mit Halten,
       und die Halte liegen jetzt auch im ersten Drittel - der frueheste
       lag bei 30 Prozent, davor lief die Liste ohne jeden Halt durch, und
       das war der Teil, der wirr wirkte.

       Was hier NICHT steht, und das ist wichtig: "merkt sich X" waere an
       dieser Stelle gelogen. Diese Umschau laeuft, BEVOR die engere
       Auswahl feststeht - welche Haeuser er spaeter oeffnet, entscheidet
       die Rangfolge aus dem Gespraech, nicht dieser Durchgang. Der Halt
       heisst deshalb, was er ist: Er sieht sich eines genauer an. Das
       Merken gehoert in den zweiten Durchgang (haeuser_ansehen), wo die
       Auswahl bekannt ist - das steht noch aus. */
    /* Keine Halte mehr in der ersten Umschau (21.11.2026). Ben: "Er haelt
       jetzt schon bei den ersten Recherchen an bei manchen Haeusern. Das
       ist einfach nur unnoetige Zeitverschwendung und macht noch gar
       keinen Sinn, dass er sich jetzt manche Haeuser schon im Detail
       anguckt. Das soll erst bei spaeteren Durchlaeufen passieren, wenn er
       auf der Suche nach einem passenden Haus ist." Dort (ergebnisseLesen,
       Rundgang) bleiben die Halte. */
    const anteile = halteAnteile;
    const halte = anteile.map((a) => karten[Math.round(a * (karten.length - 1))])
      .filter((el, i, liste) => el && liste.indexOf(el) === i);
    const gesehen = [];
    const beiHalt = async (el, nr) => {
      el.classList.add("agent-gelesen");
      const name = el.querySelector(".hotel-name")?.textContent?.trim() || "";
      await Zeiger.lies(el, { dauer: halteHinweis ? 650 : 520, hinweis: halteHinweis ? `${halteHinweis}${name ? `: ${name}` : ""}` : (name ? `sieht sich ${name} genauer an` : "sieht genauer hin") });
      if (name) gesehen.push(name);
      if (typeof Kern !== "undefined") Kern.notieren?.("haus_ueberflogen", { name, nr });
    };

    const r = await this.scrollDurch({ elemente: karten, halte, beiHalt, zaehlwort: Werkzeugkasten.artWortJetzt(true), tempoMs: 22, zielSek, ganzOben: true, maxPxS: 20000 });
    // Dieselbe Selbstpruefung wie bei den Bewertungen
    if (!r.gescrollt && karten.length > 6 && typeof Kern !== "undefined") {
      Kern.notieren?.("scroll_ohne_wirkung", { wo: "trefferliste_ueberflogen", karten: karten.length });
    }
    return {
      ok: true,
      text: `${Werkzeugkasten.artZahl(karten.length, Kern.lauf?.profil || {})} durchgesehen.`,
      daten: { karten: karten.length, gescrollt: r.gescrollt, angesehen: gesehen },
    };
  },

  /* Sichtbar zur Karte des naechsten Hauses, kurz dort stehen (31.12.2026, Tom:
     die Seiten gingen "quasi ueber direkte Links" auf). Nach der Rueckkehr ist die
     Liste manchmal noch nicht gezeichnet - dann fehlte die Karte, und es blieb nur
     der direkte Weg. Deshalb hoechstens 2 s warten; fehlt sie dann noch, steht es
     im Protokoll. */
  async karteAnsteuern(id) {
    const finden = () => [...document.querySelectorAll("#resultList .result-card")].find((k) => k.offsetParent
      && [...k.querySelectorAll('a[href*="id="]')].some((a) => { try { return new URL(a.getAttribute("href"), location.href).searchParams.get("id") === id; } catch { return false; } })) || null;
    let karte = finden();
    for (let i = 0; !karte && i < 20 && !Zeiger.abbruch; i++) { await Zeiger.warte(100); karte = finden(); }
    if (typeof Kern !== "undefined") Kern.notieren?.("rundgang_karte", { id, gefunden: !!karte });
    if (karte && !Zeiger.abbruch) await Zeiger.lies(karte, { dauer: 350, hinweis: getItemById(id)?.name || "" });
    return !!karte;
  },

  async unterkunftOeffnen(id) {
    /* Genau dieses Haus: "id=h18" steckt auch in "id=h185". Deshalb die
       Adresse lesen statt nur den Anfang vergleichen. */
    const genau = (sel) => [...document.querySelectorAll(sel)].find((a) => {
      try { return new URL(a.getAttribute("href"), location.href).searchParams.get("id") === id; } catch { return false; }
    }) || null;
    const knopf = genau(`a.btn-primary[href*="id=${id}"]`) || genau(`a.hotel-name[href*="id=${id}"]`);
    if (typeof Kern !== "undefined") Kern.phase?.(`Öffnet die Hausseite: ${getItemById(id)?.name || "Haus"}`);
    if (!knopf) return { ok: false, text: `${id} ist in der Liste gerade nicht sichtbar.` };

    const item = typeof getItemById === "function" ? getItemById(id) : null;
    const name = item?.name || id;
    await Zeiger.klicke(knopf, { hinweis: `öffne ${name}` });
    // Danach folgt ein Seitenwechsel. Der Kern speichert vorher seinen Stand.
    // Kein Text: der Kern hat den Schritt bereits angesagt, sonst stuende
    // "Ich oeffne X" und "Oeffne X" direkt untereinander.
    return { ok: true, daten: { navigiert: true, id } };
  },

  /* ==================================================================
     Bewertungen - der eigentliche Mehrwert
     ================================================================== */

  // Hier zahlt sich data/bewertungen.js aus: Der Agent kann sagen, was ein
  // Mensch erst nach langem Lesen saehe. Ohne dieses Werkzeug ist der Agent
  // nur eine schnellere Suchmaske.
  /* Bewertungen sichtbar durchgehen.
     ------------------------------------------------------------------
     Bis zum 23.09.2026 suchte diese Stelle "#reviewList". So heisst der
     Kasten auf der Hausseite nicht - er heisst ".review-list" und liegt
     in "#reviewPanel". Der Selektor griff also nie: Der Agent sagte,
     was die Gaeste loben und kritisieren, waehrend die Seite
     stillstand. Genau das ist der Punkt, an dem ein Werkzeug-Agent
     unglaubwuerdig wird - er behauptet Arbeit, die man nicht sieht.

     Jetzt faehrt er zuerst den Notenkasten an, geht dann einzelne
     Bewertungen durch (bevorzugt die, die den gefragten Aspekt
     erwaehnen) und laedt notfalls nach. Das dauert sechs bis zehn
     Sekunden. Die Bilanz zieht er weiter aus den Daten und nicht aus
     dem DOM - gelesen wird trotzdem, und zwar sichtbar. */
  /* Gezielt statt durchscrollen (09.12.2026). Ben: "dass er nicht durch die
     Bewertungen durchscrollt, sondern dass er bewusst auf die Seite geht und
     dann auf 2 Bewertungen geht, wo bewusst was zu den Punkten steht, die man
     gesagt hat ... dass man da dann auch Zeit hat, das kurz mitzulesen."
     Fuer die Stichprobe zu einem Wunsch: zum Bewertungskasten, zwei
     Bewertungen, die den Wunsch nennen, je einige Sekunden markiert. Keine
     Bewertung, die in dieser Sitzung schon markiert war (ausschluss). */
  // Was in dieser Sitzung schon markiert war (Kern.lauf.markiert), und das Merken danach
  schonMarkiert() { return typeof Kern !== "undefined" && Array.isArray(Kern.lauf?.markiert) ? Kern.lauf.markiert : []; },
  markiertMerken(texte) {
    if (typeof Kern === "undefined" || !Kern.lauf) return;
    Kern.lauf.markiert = [...new Set([...(Kern.lauf.markiert || []), ...texte.filter(Boolean)])].slice(-200);
  },

  /* Die Stelle zeigen, an der ein gelesener Kommentar steht (09.12.2026,
     Ben: "kannst du mir zeigen, wo diese Kommentare stehen" - und: nur die
     Inhalte nehmen, auf denen er auch stehen geblieben ist). Sucht den
     Kommentar im Bewertungskasten, laedt bei Bedarf nach, faehrt hin und
     markiert ihn. */
  async zitatZeigen(text, { dauer = 2600 } = {}) {
    const panel = this.finde("#reviewPanel");
    const ziel = String(text || "").trim().slice(0, 60);
    if (!panel || !ziel) return { ok: false, daten: { gefunden: false } };
    const suche = () => [...panel.querySelectorAll(".review-item")].find((el) => (el.querySelector("p")?.textContent || "").includes(ziel));
    let el = suche();
    if (!el && typeof window !== "undefined" && typeof window.bewertungenAufstocken === "function") {
      const item = typeof getItemById === "function" ? getItemById(new URLSearchParams(location.search).get("id")) : null;
      window.bewertungenAufstocken(item?.reviewCount || 500);
      await Zeiger.warte(250);
      el = suche();
    }
    if (!el) return { ok: false, daten: { gefunden: false } };
    await Zeiger.lies(el, { dauer, hinweis: "hier steht die Bewertung" });
    return { ok: true, daten: { gefunden: true } };
  },

  /* Gezielt Bewertungen zu EINEM Thema lesen (neu am 10.12.2026).
     ------------------------------------------------------------------
     Ben, siebter Lauf: "Er war bei Preis-Leistungs-Angaben, obwohl es um
     Sauberkeit ging" und "eine ist zu wenig, er stoppt auch zu lange".
     Die Ursache stand in den Daten: Der Marker "+ Sauberkeit" sagte nur,
     DASS der Aspekt vorkam - gelesen und zitiert wurde dann irgendein Satz
     der Bewertung, und kurze Stichwort-Bewertungen ("Top.") trugen den
     Marker, ohne das Thema ueberhaupt zu nennen. Jetzt traegt jeder Satz
     zum Thema eine Klammer (stay.js textMitAspektSaetzen), und gelesen
     wird genau dieser Satz:
       - `plus` lobende und `minus` kritische Saetze, zusammen `anzahl`;
         fehlt eine Seite, fuellt die andere auf
       - kein Satz, den er in diesem Gespraech schon gelesen hat
       - die Lesezeit richtet sich nach der Laenge des Satzes
     Reicht die erste Seite nicht, laedt er einmal sichtbar nach. */
  ASPEKT_ID(aspekt) {
    const a = String(aspekt || "").toLowerCase();
    if (typeof ASPEKTE === "undefined") return a;
    return (ASPEKTE.find((x) => x.id === a || String(x.label).toLowerCase() === a) || {}).id || a;
  },
  lesezeit(text) {
    // Schneller als ein Mensch, aber lesbar: kurzer Satz kurz, langer laenger
    // 45 Zeichen: gut 1,3 s auf der Uhr (geteilt durch das Tempo), 120 Zeichen: gut 2,3 s
    // 11.12.2026 (Ben: "kurz stehen bleibt und die scannt"): kuerzer, 45 Zeichen knapp 0,9 s auf der Uhr
    // 11.12.2026 abends: drei Saetze je Wunsch, also bis zu neun Halte je Haus - je Halt kuerzer (Ben: "muss halt nicht so Ewigkeiten brauchen")
    return Math.max(350, Math.min(750, 200 + String(text || "").length * 5));
  },
  /* Mehrere Wuensche in einem Durchgang (11.12.2026, Ben: "dass er sich
     merkt, er soll Essen und Sauberkeit auf allen Seiten kontrollieren, und
     dann wirklich alle Kommentare durchscrollt ... und bei denen, die mit
     Sauberkeit und Essen zu tun haben, kurz stehen bleibt"). `aspekt` darf
     ein Thema oder eine Liste sein; je Thema gelten anzahl/plus/minus.
     `vorrat`: so viele Bewertungen laedt er vorher in einem Zug (wie frueher
     beim Durchrauschen), damit er wirklich viele Kommentare durchscrollt. */
  /* Unten bei der letzten Bewertung kurz stehen bleiben (17.12.2026, Tom:
     "wenn er alle Bewertungen durchgescannt hat, unten wirklich 1 Sekunde
     kurz wartet ... Man hat nicht mal das Gefuehl, dass er schon ganz unten
     war"). Gilt in beiden Armen gleich. */
  UNTEN_HALT_MS: 1000,
  PAUSE_OBEN_MS: 1200,   // vor jeder Liste oben (A15), bis 17.12.2026: 2000
  async untenKurzHalten() {
    if (!Zeiger.abbruch) await Zeiger.warte(this.UNTEN_HALT_MS);
    if (typeof Kern !== "undefined") Kern.notieren?.("bewertungen_unten_gehalten", { ms: this.UNTEN_HALT_MS });
  },

  // Ein kurzer Blick auf die Eckdaten der Hausseite (30.12.2026, "Mehr erfahren")
  async eckdatenAnsehen() {
    const block = document.querySelector("#aboutPanel .fact")?.parentElement;
    if (block && !Zeiger.abbruch) { if (typeof Kern !== "undefined") Kern.phase?.("Sieht sich die Eckdaten an"); await Zeiger.lies(block, { dauer: 420, faktor: 0.6, hinweis: "Eckdaten" }); }
  },
  /* Einmal zuegig durch alle Bewertungen, mit Halt nur an den uebergebenen Saetzen
     (30.12.2026). Dieselbe Bewegung wie im Rundgang (bewertungenGezielt). */
  async bewertungenDurch(id, texte = [], thema = "") {
    const panel = this.finde("#reviewPanel"), item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!panel) return { ok: false, daten: { gelesen: 0 } };
    if (typeof Kern !== "undefined") Kern.phase?.(thema ? `Liest Bewertungen zu ${thema}` : "Liest die Bewertungen");
    const alle = item?.reviewCount || 30;
    if (typeof window.bewertungenAufstocken === "function" && panel.querySelectorAll(".review-item").length < alle) { window.bewertungenAufstocken(alle); await Zeiger.warte(200); }
    const wahl = texte.map((t) => [...panel.querySelectorAll(".aspekt-satz")].find((s) => s.textContent.trim() === String(t).trim())).filter(Boolean);
    const karten = [...panel.querySelectorAll(".review-item")], halte = [...new Set(wahl.map((s) => s.closest(".review-item")))].sort((x, y) => karten.indexOf(x) - karten.indexOf(y));
    const lesen = (s) => (Zeiger.abbruch ? null : Zeiger.lies(s, { dauer: this.lesezeit(s.textContent.trim()), zeile: true, faktor: 0.5, hinweis: `${thema}: ${s.dataset.wertung === "1" ? "Lob" : "Kritik"}` }));
    if (karten.length >= 4) {
      await this.scrollDurch({ elemente: karten, halte, zaehlwort: "Bewertungen", tempoMs: 16, zielSek: karten.length > 15 ? 2.4 : 1.6, zurueck: false, haltFaktor: 0.5, maxPxS: 34000,
        beiHalt: async (karte) => { for (const s of wahl.filter((x) => x.closest(".review-item") === karte)) await lesen(s); } });
      await this.untenKurzHalten();
    } else for (const s of wahl) await lesen(s);
    if (typeof Kern !== "undefined") Kern.notieren?.("mehr_durchgescrollt", { id, karten: karten.length, halte: halte.length });
    return { ok: true, daten: { gelesen: wahl.length } };
  },

  async bewertungenGezielt(id, { aspekt = "", anzahl = 3, plus = 2, minus = 1, ausschluss = [], durchscrollen = true, vorrat = 0, wechselSatz = -1, live = null } = {}) {
    const panel = this.finde("#reviewPanel");
    const themen = (Array.isArray(aspekt) ? aspekt : [aspekt]).map((a) => ({ aid: this.ASPEKT_ID(a), roh: a })).filter((x) => x.aid);
    if (!panel || !themen.length) return { ok: false, text: "Kein Bewertungskasten.", daten: { gelesen: [] } };
    const labelVon = (x) => (typeof ASPEKT_LABELS !== "undefined" && ASPEKT_LABELS[x.aid]) || x.roh;
    if (typeof Kern !== "undefined") Kern.phase?.(live || `Liest Bewertungen zu ${themen.map(labelVon).join(", ")}`);
    if (vorrat && typeof window.bewertungenAufstocken === "function" && panel.querySelectorAll(".review-item").length < vorrat) {
      window.bewertungenAufstocken(vorrat);
      await Zeiger.warte(200);
    }
    const gelesenAlle = Object.values((typeof Kern !== "undefined" && Kern.lauf?.gelesenZitate) || {}).flat().map((z) => z?.text || "");
    const schon = new Set([...(ausschluss || []), ...this.schonMarkiert(), ...gelesenAlle]);
    const waehle = (aid, auchGelesen, ti = 0) => {
      // Nur Saetze, die bei allen Haeusern aehnlich schwer wiegen (30.12.2026, data/bewertungen.js SATZ_KURZ)
      const alle = [...panel.querySelectorAll(`.review-item .aspekt-satz[data-aspekt="${aid}"]`)].filter((s) => (auchGelesen || !schon.has(s.textContent.trim())) && (typeof satzVergleichbar !== "function" || satzVergleichbar(s.textContent.trim())));
      const gut = alle.filter((s) => s.dataset.wertung === "1"), schlecht = alle.filter((s) => s.dataset.wertung !== "1");
      const nP = Math.min(plus, gut.length), nM = Math.min(minus, schlecht.length);
      const rest = anzahl - nP - nM;
      /* Ueber die ganze Liste verteilt statt die ersten (11.12.2026 abends,
         Ben: "als wuerde er nur bei den ersten 30 ... dass er dann mal bei
         230 noch einen findet und bei 400 noch mal einen"). Die Liste wird
         in gleich grosse Abschnitte geteilt, aus jedem ein Satz. */
      const verteilt = (liste, n) => {
        if (n <= 0) return [];
        if (liste.length <= n) return [...liste];
        const raus = [];
        for (let i = 0; i < n; i++) {
          const lo = Math.floor((i * liste.length) / n), hi = Math.max(lo + 1, Math.floor(((i + 1) * liste.length) / n));
          raus.push(liste[lo + Math.floor(Math.random() * (hi - lo))]);
        }
        return raus;
      };
      /* Bei nur zwei Saetzen je Wunsch (Stichprobe, 13.12.2026) bekommt jeder Satz einen festen Abschnitt
         der Liste: sonst lagen bei vier Halten manchmal alle vorne (a306: 17-51 von 403, A19). Bei 2k Abschnitten
         nimmt Wunsch ti das Lob aus Abschnitt 2ti und die Kritik aus 2k-1-2ti - so ist immer einer hinten dabei. */
      const abschnitt = (liste, nr, von) => { const lo = Math.floor((nr * liste.length) / von), hi = Math.floor(((nr + 1) * liste.length) / von); return hi > lo ? liste.slice(lo, hi) : liste; };
      const k2 = 2 * themen.length, fest = anzahl <= 2 && nP + Math.max(0, rest) === 1 && nM === 1;
      if (anzahl === 1 && wechselSatz >= 0) {
        // Ein Satz je Wunsch: abwechselnd Lob und Kritik (14.12.2026), fehlt die eine Seite, die andere
        const kritisch = (ti + wechselSatz) % 2 === 1;
        const erst = kritisch ? schlecht : gut, sonst = kritisch ? gut : schlecht;
        return verteilt(erst.length ? erst : sonst, 1);
      }
      const lob = fest ? verteilt(abschnitt(gut, 2 * ti, k2), 1) : verteilt(gut, nP + Math.max(0, rest)), krit = fest ? verteilt(abschnitt(schlecht, k2 - 1 - 2 * ti, k2), 1) : verteilt(schlecht, nM);
      const wahl = [...lob, ...krit];
      if (wahl.length < anzahl) wahl.push(...schlecht.filter((x) => !krit.includes(x)).slice(0, anzahl - wahl.length));
      return wahl.slice(0, anzahl);
    };
    /* Die Mischung bleibt (11.12.2026 abends): Waren die lobenden Saetze
       schon in anderen Haeusern gelesen, fuellte er bisher mit Kritik auf -
       das dritte Haus las sich dann nur kritisch, obwohl seine Teilnote gut
       ist. Jetzt lieber ein schon gelesener Lob-Satz als ein verzerrtes Bild. */
    const zaehle = (w) => ({ p: w.filter((s) => s.dataset.wertung === "1").length, m: w.filter((s) => s.dataset.wertung !== "1").length });
    /* Ab drei Wuenschen hoechstens vier Halte (31.12.2026, Tom: vier Haeuser mit vier
       Wuenschen dauerten 133 s): zwei Lob, zwei Kritik, Lob beim ersten Wunsch, Kritik
       beim zweiten und so weiter - in jedem Haus gleich, damit keins durch die Auswahl
       besser wirkt. Bei drei Wuenschen bekommt der erste beides. */
    const knappeWahl = themen.length > 2 && anzahl === 2 && plus === 1 && minus === 1;
    const seiten = (ti) => (themen.length === 3 ? [[1, -1], [1], [-1]][ti] : [ti % 2 ? -1 : 1]);
    const alleWahl = () => themen.map((x, ti) => {
      if (knappeWahl) {
        const zwei = (auch) => waehle(x.aid, auch, ti), erst = zwei(false), dann = zwei(true);
        return seiten(ti).map((v) => { const passt = (s) => (s.dataset.wertung === "1" ? 1 : -1) === v; return erst.find(passt) || dann.find(passt) || erst[0] || dann[0]; }).filter((s, i, l) => s && l.indexOf(s) === i);
      }
      let w = waehle(x.aid, false, ti);
      const z = zaehle(w);
      if (w.length < anzahl || z.p < plus) {
        const w2 = waehle(x.aid, true, ti), z2 = zaehle(w2);
        if (w2.length > w.length || (z2.p > z.p && w2.length >= w.length)) w = w2;   // lieber einmal doppelt als ein leerer oder schiefer Hausbesuch
      }
      return w;
    });
    let jeThema = alleWahl();
    const mehr = this.finde("#mehrReviews", panel);
    // Nachladen nur, wenn zu wenige da sind (die erste Seite zeigt jede Schwaeche mindestens einmal kritisch)
    if (jeThema.some((w, ti) => w.length < (knappeWahl ? seiten(ti).length : anzahl)) && mehr) {
      await Zeiger.klicke(mehr, { hinweis: "lädt weitere Bewertungen" });
      await Zeiger.warte(300);
      jeThema = alleWahl();
    }
    const thema = new Map();
    jeThema.forEach((w, i) => w.forEach((s) => thema.set(s, themen[i])));
    // In der Reihenfolge der Seite lesen - von oben nach unten, wie ein Mensch
    const alleSaetze = [...panel.querySelectorAll(".aspekt-satz")];
    const wahl = [...new Set(jeThema.flat())].sort((x, y) => alleSaetze.indexOf(x) - alleSaetze.indexOf(y));
    const gelesen = [];
    const lesen = async (s) => {
      if (Zeiger.abbruch) return;
      const text = s.textContent.trim();
      const el = s.closest(".review-item");
      const label = labelVon(thema.get(s));
      await Zeiger.lies(s, { dauer: this.lesezeit(text), zeile: true, faktor: 0.5, hinweis: `${label}: ${s.dataset.wertung === "1" ? "Lob" : "Kritik"}` });   // kuerzere Zeigerfahrt am Halt (13.12.2026, Tom: "noch ein bisschen schneller abgehandelt")
      gelesen.push({ autor: el?.querySelector(".review-who strong")?.textContent?.trim() || "", titel: el?.querySelector("h4")?.textContent?.trim() || "",
        text, wertung: s.dataset.wertung === "1" ? 1 : -1, thema: label });
    };
    /* Durch die Kommentare scrollen und an den passenden Saetzen anhalten
       (10.12.2026, Ben: "die Kommentare durchscrollen, das wollte ich").
       Ein zuegiger Durchgang durch die geladenen Bewertungen von oben nach
       unten; gehalten wird nur dort, wo ein gewaehlter Satz steht. Danach
       geht es nicht wieder hoch. Geschuetzt in der Abnahmeliste (A5). */
    const karten = [...panel.querySelectorAll(".review-item")];
    if (durchscrollen && wahl.length && karten.length >= 4 && typeof this.scrollDurch === "function") {
      const halte = [...new Set(wahl.map((s) => s.closest(".review-item")))];
      await this.scrollDurch({ elemente: karten, halte, zaehlwort: "Bewertungen", tempoMs: 16, zielSek: karten.length > 15 ? 2.4 : 1.6, zurueck: false, haltFaktor: 0.5, maxPxS: 34000,   // 24000 -> 34000 (14.12.2026, Tom: Bewertungen schneller durchscrollen)
        beiHalt: async (karte) => { for (const s of wahl.filter((x) => x.closest(".review-item") === karte)) await lesen(s); } });
      await this.untenKurzHalten();
      if (typeof Kern !== "undefined") Kern.notieren?.("kommentare_durchgescrollt", { id, karten: karten.length, halte: halte.length, themen: themen.map(labelVon), haltStellen: halte.map((h) => karten.indexOf(h)) });
    } else {
      for (const s of wahl) await lesen(s);
    }
    this.markiertMerken(gelesen.map((g) => g.text));
    return { ok: true, text: `${gelesen.length} Bewertungen zu ${themen.map(labelVon).join(" und ")} gelesen.`, daten: { gelesen } };
  },

  async bewertungenLesen(id, { aspekt = "", anzahl = 4, zielSek = 3, ausschluss = [] } = {}) {
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return { ok: false, text: `${id} kenne ich nicht.` };
    if (typeof aspektKurzfassung !== "function") return this.fehlt("Die Bewertungsauswertung");

    const gelesen = [];
    let durchgesehen = 0;
    let gescrollt = null;
    const panel = this.finde("#reviewPanel");
    if (panel) {
      const kopf = this.finde(".review-summary", panel);
      if (kopf) await Zeiger.lies(kopf, { dauer: 300, hinweis: `Gesamtnote` });

      /* Der schnelle Gang durch die Bewertungen.
         ----------------------------------------------------------------
         Zwei Rueckmeldungen des Nutzers, die zusammengehoeren. Erst:
         "Es waere cooler, wenn es aussieht, als wuerde er ganz schnell
         ganz viele Bewertungen scannen." Dann, am 27.09.2026: "Er
         scrollt nicht ansatzweise 200 Kommentare runter, es ist viel zu
         langsam, man nimmt selbst wahr, dass es gar nicht so viele
         sind."

         Er hat beide Male dasselbe gemeint. Der Zaehler lief bis 398,
         waehrend zehn Karten im Dokument standen - jeder, der hinsieht,
         merkt das. Die Loesung ist nicht, den Zaehler zu verstecken,
         sondern die Bewertungen wirklich zu laden: Der Agent klickt
         "Weitere Bewertungen laden", bis vierzig bis fuenfzig Stimmen da
         sind, und geht dann schnell durch. Der Zaehler zaehlt danach,
         was tatsaechlich unter dem Zeiger durchlaeuft.

         Die 398 bleiben trotzdem richtig - aber als das, was sie sind:
         eine Auswertung ueber alle Datensaetze, nicht ein Lesevorgang.
         Das steht im Ergebnissatz, nicht am Zeiger. */
      /* Erst aufstocken, dann durchrauschen.
         ----------------------------------------------------------------
         Zehnmal auf "mehr laden" zu klicken dauert laenger als das
         Scrollen danach und sieht nach nichts aus. Die Hausseite stellt
         dem Agenten deshalb einen eigenen Weg bereit: hundert Stimmen in
         einem Zug. Fuer die Person bleibt es bei zehn je Klick - der
         Unterschied ist gewollt und ist das, was er ihr voraushat. */
      const menge = item.reviewCount || 0;   // alle (06.12.2026), vorher hoechstens 100
      let geladen = panel.querySelectorAll(".review-item").length;
      if (typeof window.bewertungenAufstocken === "function" && menge > geladen) {
        // Ehrlich, wie viele von wie vielen (C13, 21.11.2026)
        Zeiger.beschrifte?.((item.reviewCount || 0) > menge ? `${menge} von ${item.reviewCount.toLocaleString("de-DE")} Bewertungen laden` : `${menge} Bewertungen laden`);
        geladen = window.bewertungenAufstocken(menge) || geladen;
        await Zeiger.warte(260);
      }

      /* Ein Durchgang statt zwei.
         ----------------------------------------------------------------
         Bis zum 30.09.2026 lief das hier in zwei Etappen: erst ganz durch
         die Liste mit hochlaufendem Zaehler, dann zurueck nach oben, dann
         noch einmal hinunter zu den einzelnen Stimmen. Der Nutzer: "Das
         ist halt irgendwie komisch gemacht." Er hat recht - kein Mensch
         liest so. Die Bewegung selbst steht jetzt in `scrollDurch`, wo
         auch die Trefferliste sie holt. */
      // Bewertungen, die den gefragten Aspekt ueberhaupt erwaehnen. Die
      // Marker unter jeder Bewertung tragen das Label ("+ Essen"), danach
      // laesst sich filtern, ohne den Text zu durchsuchen.
      const suche = String(aspekt || "").toLowerCase();
      const auswahl = () => {
        const alle = [...panel.querySelectorAll(".review-item")];
        if (!suche) return alle;
        const treffer = alle.filter((el) => [...el.querySelectorAll(".aspekt-marker .marker")]
          .some((m) => m.textContent.toLowerCase().includes(suche)));
        return treffer.length ? treffer : alle;
      };

      let liste = auswahl();
      // Steht zu dem Aspekt auf der ersten Seite kaum etwas, wird
      // nachgeladen - so wuerde ein Mensch es auch machen.
      const mehr = this.finde("#mehrReviews", panel);
      if (suche && liste.length < 2 && mehr) {
        await Zeiger.klicke(mehr, { hinweis: "lädt weitere Bewertungen" });
        await Zeiger.warte(450);
        liste = auswahl();
      }

      /* Welche Stimmen er sich heraussucht - und wo.
         ----------------------------------------------------------------
         Zwei Anforderungen, die zusammengehen muessen. Der Nutzer am
         27.09.2026: "Das duerfen nicht die ersten vier sein." Und am
         30.09.2026: "Dann haelt er zum Beispiel bei 30 von 100 an, scannt
         den genauer, scrollt weiter, haelt bei 70 an, dann bei 90."

         Also legen drei Baender fest, WO angehalten wird, und der Inhalt
         entscheidet, WELCHE Stimme es innerhalb des Bandes wird: im
         ersten eine, die den Wunsch lobt, im zweiten eine mit Kritik.
         Lob allein liest sich wie Werbung. */
      const lobt = (el) => [...el.querySelectorAll(".aspekt-marker .marker.plus")]
        .some((m) => !suche || m.textContent.toLowerCase().includes(suche));
      const bemaengelt = (el) => el.querySelector(".aspekt-marker .marker.minus");
      const wieViele = Math.max(1, Math.min(anzahl, 5));
      const baender = wieViele === 1 ? [0.5]
        : Array.from({ length: wieViele }, (_, i) => 0.28 + (0.62 * i) / (wieViele - 1));
      const gewaehlt = [];
      // Keine Bewertung zweimal markieren, auch nicht bei einem anderen Haus (09.12.2026, Ben)
      const schonMarkiert = new Set([...(ausschluss || []), ...this.schonMarkiert()]);
      const fenster = Math.max(2, Math.round(liste.length * 0.08));
      const suchen = (mitte, pred) => {
        for (let d = 0; d <= fenster; d++) {
          for (const j of [mitte - d, mitte + d]) {
            const el = liste[j];
            if (el && !gewaehlt.includes(el) && !schonMarkiert.has(el.querySelector("p")?.textContent?.trim() || "") && (!pred || pred(el))) return el;
          }
        }
        return null;
      };
      baender.forEach((anteil, i) => {
        const mitte = Math.min(liste.length - 1, Math.max(0, Math.round(anteil * (liste.length - 1))));
        const wunsch = i === 0 ? lobt : (i === 1 ? bemaengelt : null);
        const el = suchen(mitte, wunsch) || suchen(mitte, null);
        if (el) gewaehlt.push(el);
      });
      // In der Reihenfolge der Seite, nicht der Auswahl - sonst springt
      // der Zeiger hoch und runter
      const reihenfolge = liste.filter((el) => gewaehlt.includes(el));

      const lesen = async (el, nummer) => {
        /* Markiert, damit sichtbar ist, WELCHE Stimmen er sich angesehen
           hat - sonst bleibt eine Pause vor einer Textwand bedeutungslos.
           Nicht "agent-liest": Das ist die Hervorhebung des Zeigers, und
           die nimmt er am Ende jeder Bewegung selbst wieder weg. */
        /* Seit 09.12.2026 ohne bleibende Markierung (Ben: "muss nicht auf
           den Hausseiten so vermerkt werden, das ist uebertrieben"). Das
           Anhalten des Zeigers zeigt, wo er liest. */
        const autor = el.querySelector(".review-who strong")?.textContent?.trim() || "";
        const note = el.querySelector(".review-rating")?.textContent?.trim() || "";
        const titel = el.querySelector("h4")?.textContent?.trim() || "";
        const text = el.querySelector("p")?.textContent?.trim() || "";
        /* Welche Aspekte diese Stimme nennt, und mit welchem Vorzeichen.
           --------------------------------------------------------------
           Gemeldet am 02.10.2026: Der Agent zitierte "Das Essen war
           richtig gut" und sagte im selben Atemzug, das Essen sei "eher
           nicht so gut". Beides stimmte fuer sich - die Teilnote lag bei
           6,7, und diese eine Stimme war positiv. Nur gehoerte sie nicht
           zu dem Satz, den sie belegen sollte.

           Ein Zitat kann nur belegen, wenn man weiss, wovon es spricht.
           Die Marker unter jeder Bewertung sagen das ("+ Essen",
           "- Sauberkeit"); von hier an reisen sie mit, und der Kern waehlt
           danach aus. */
        const aspekte = {};
        for (const m of el.querySelectorAll(".aspekt-marker .marker")) {
          const label = m.textContent.replace(/^[+\u2212-]\s*/, "").trim();
          if (label) aspekte[label] = m.classList.contains("minus") ? -1 : 1;
        }
        await Zeiger.lies(el, { dauer: 480, hinweis: `Bewertung ${nummer} von ${reihenfolge.length}${autor ? `: ${autor}` : ""}` });
        gelesen.push({ autor, note, titel, text, aspekte });
        this.markiertMerken([text]);
      };

      /* Dieselbe Bewegung wie in der Trefferliste - eine Funktion, zwei
         Stellen. `scrollDurch` misst selbst nach, haelt an den gewaehlten
         Stimmen an und fuehrt den Zaehler mit der Scrollposition. */
      const alleKarten = [...panel.querySelectorAll(".review-item")];
      const lauf = await this.scrollDurch({
        elemente: alleKarten, halte: reihenfolge, beiHalt: lesen, zaehlwort: "Bewertungen", tempoMs: 24, zielSek, zurueck: false,
      });
      await this.untenKurzHalten();
      gescrollt = lauf.gescrollt;
      /* Der Schritt prueft sich selbst: Eine hochlaufende Zahl neben
         einer Seite, die stillsteht, behauptet Arbeit, die nicht
         stattfindet - zweimal gemeldet, beide Male still. */
      if (!gescrollt && alleKarten.length > 12 && typeof Kern !== "undefined") {
        Kern.notieren?.("scroll_ohne_wirkung", { wo: "bewertungen", id, karten: geladen });
      }

      /* Zwei Zahlen, zwei Bedeutungen - und beide muessen stimmen.
         ----------------------------------------------------------------
         `durchgesehen` ist, was tatsaechlich unter dem Zeiger durchlief.
         Die Bilanz weiter unten rechnet ueber alle Datensaetze des
         Hauses; das steht im Ergebnissatz und ist etwas anderes als
         Lesen. */
      durchgesehen = geladen;

      // Die Markierungen bleiben stehen, bis der Agent die Seite verlaesst:
      // Wer danach hinsieht, soll nachvollziehen koennen, worauf sich sein
      // Satz stuetzt. Beim naechsten Haus faengt es ohnehin von vorn an.
    }

    // Ohne Bewertungskasten auf der Seite (Trefferliste, Startseite) kommen
    // die Stimmen aus denselben Daten, aus denen die Seite sie baut. Ohne
    // sie erfand das Modell den Inhalt: Auf "was sagen die Gaeste konkret
    // zum Essen" kam "sie schaetzen Qualitaet und Vielfalt" - ein Satz, den
    // keine Bewertung hergibt. Jetzt steht echter Wortlaut im Ergebnis.
    if (!gelesen.length && typeof bewertungenFuer === "function") {
      const suche = String(aspekt || "").toLowerCase();
      const vorrat = bewertungenFuer(item, 0, 20);
      const passt = (r) => !suche || Object.keys(r.aspekte || {})
        .some((a) => ((typeof ASPEKT_NACH_ID !== "undefined" && ASPEKT_NACH_ID[a]?.label) || a).toLowerCase().includes(suche));
      for (const r of vorrat.filter(passt).slice(0, anzahl)) {
        const marken = {};
        for (const [id, w] of Object.entries(r.aspekte || {})) {
          marken[(typeof ASPEKT_LABELS !== "undefined" && ASPEKT_LABELS[id]) || id] = w > 0 ? 1 : -1;
        }
        gelesen.push({ autor: r.author, note: String(r.rating), titel: r.title, text: r.text, aspekte: marken });
      }
    }

    const k = aspektKurzfassung(item);
    const bilanz = (k.bilanz || []).map((a) => ({
      aspekt: a.label,
      erwaehnungen: a.erwaehnungen,
      anteilPositiv: Math.round(a.anteilPositiv * 100) / 100,
      konstruiert: !!a.konstruiert,
    }));

    // "Lage und Sauberkeit und Service" liest sich falsch - das letzte Glied
    // bekommt "und", die davor Kommas.
    const aufzaehlen = (liste) => liste.length < 2
      ? (liste[0] || "")
      : `${liste.slice(0, -1).join(", ")} und ${liste[liste.length - 1]}`;

    // "Gelobt wird Sauberkeit und Lage" waere falsch - bei mehreren Gliedern
    // steht das Verb im Plural.
    const verb = k.staerken.length > 1 ? "werden" : "wird";
    const satz = k.staerken.length
      ? `Gelobt ${verb} vor allem ${aufzaehlen(k.staerken)}${k.schwaechen.length ? `, kritisiert ${aufzaehlen(k.schwaechen)}` : ""}.`
      : "Die Bewertungen fallen über alle Punkte hinweg gleichmäßig aus.";

    return {
      ok: true,
      text: `${item.reviewCount} Bewertungen ausgewertet. ${satz}`,
      daten: {
        id: item.id, name: item.name, note: item.rating, anzahl: item.reviewCount,
        gelobt: k.staerken, kritisiert: k.schwaechen, bilanz,
        sichtbarGelesen: panel ? gelesen.length : 0, stimmen: gelesen,
        durchgesehen: durchgesehen || null, gescrollt,
      },
    };
  },

  /* Ein Haus wirklich ansehen - so, wie ein Mensch es taete.
     ------------------------------------------------------------------
     Der Agent hatte bis zum 23.09.2026 keinen Grund, eine Hausseite zu
     oeffnen, bevor er sie vorschlaegt: Alles, was er wissen muss, steht
     im Katalog. Fuer die teilnehmende Person ist genau das der
     Unterschied zwischen "er hat nachgesehen" und "er behauptet etwas".
     Dieser Schritt kostet Zeit und bringt technisch nichts - er ist der
     Gegenstand der Untersuchung.

     Der Reihe nach: Notenkasten, einzelne Bewertungen (bevorzugt die
     zum genannten Wunsch), das Zimmer, das zur Gruppe passt, und die
     gewuenschte Verpflegung. Zimmer und Verpflegung werden wirklich
     gesetzt, nicht nur betrachtet - sie gelten spaeter in der Kasse. */
  /* Der Hausbesuch im Rundgang - ein festes Schema (10.12.2026).
     ------------------------------------------------------------------
     Ben, siebter Lauf: "Jetzt geht er wirklich immer nur auf den Aspekt
     Schlafzimmer, dann auf Gesamtpreis und dann auf irgendeinen Kommentar
     mit Sauberkeit" - und: "alle Aktionen, die auf der Seite passieren,
     muessen voellig klar definiert sein". Die Ursache: Fuer "Lage" fuhr er
     den ERSTEN Fakt der Seite an, und der ist bei Ferienwohnungen
     "Schlafzimmer"; je Haus wechselte zudem der eine Blick. Jetzt ist jedes
     Haus gleich, von oben nach unten, wie die Seite aufgebaut ist:
       0. Bilder (kurzer Blick, liegt oben im Bild)
       1. Lage (Hotel: Strand oder Zentrum) bzw. Groesse und Belegung
          (Ferienwohnung) - gefunden am Text, nicht an der Stelle
       2. Ausstattung
       3. Zimmer, das fuer die Gruppe passt (nur Hotels)
       4. Verpflegung, wenn eine gewuenscht ist
       5. Gesamtpreis
       6. Bewertungen: einmal zuegig durch die Kommentare scrollen und an
          zwei Saetzen zum Wunsch der
          Person (ein lobender, ein kritischer, wenn es ihn gibt); ohne
          Wunsch zur Staerke des Hauses. Lesezeit nach Satzlaenge. */
  async hausPruefen(id, { aspekt = "", aspekte = null, verpflegung = null, personenProZimmer = 0, knapp = false, fokus = 0 } = {}) {
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return { ok: false, text: `${id} kenne ich nicht.` };
    const schritte = [];
    const gesehen = [];
    const phase = (x) => { if (typeof Kern !== "undefined") Kern.phase?.(x); };   // das Haus nennt schon "Prueft die Hausseite" (Tom, 26.12.2026)
    let gelesenText = false;
    const inhalt = {};   // was er sichtbar angesehen hat, fuer den Bericht (26.12.2026)
    const fakt = (re) => [...document.querySelectorAll(".fact")].find((f) => re.test(f.textContent || ""));

    // 0. Ein Blick auf die Bilder oben - liegt ohnehin im Bild, kostet keinen Weg
    const bild = document.querySelector("#gallery img, #gallery .scene, #gallery > *");
    if (bild && !Zeiger.abbruch) { phase("Sieht sich die Bilder an"); await Zeiger.lies(bild, { dauer: 245, faktor: 0.6, hinweis: "Bilder" }); gesehen.push("Bilder"); }

    /* Die ganze Seite von oben nach unten (11.12.2026, Ben: "er geht immer
       nur auf Naehe zum Strand ... immer nur auf den ersten von diesen 4,
       die direkt unterm Profil sind. Da sollte er alle durchgehen ... dass
       es wirklich so aussieht, als wuerde er die gesamte Seite scannen.")
       Jetzt: Beschreibung, jede der Kennzahlen unter dem Profil einzeln,
       mehrere Ausstattungsmerkmale, alle Zimmerzeilen - je kurz. */
    const kurzText = (el) => [...el.querySelectorAll("strong, span")].map((x) => x.textContent.trim()).filter(Boolean).join(" ");

    // 1. Beschreibung und alle Kennzahlen (Lage bzw. Groesse)
    if (!Zeiger.abbruch) {
      const text = document.querySelector("#aboutPanel > p");
      if (text) { phase("Liest die Beschreibung"); await Zeiger.lies(text, { dauer: 210, faktor: 0.6, hinweis: "Beschreibung" }); if (!Zeiger.abbruch) gelesenText = true; }
      phase(item.type === "apartment" ? "Prüft Größe und Belegung" : "Prüft Lage und Check-in");
      const fakten = [...document.querySelectorAll("#aboutPanel .fact")];
      for (const f of fakten) {
        if (Zeiger.abbruch) break;
        await Zeiger.lies(f, { dauer: 154, faktor: 0.6, hinweis: kurzText(f) });
        (inhalt.lage ||= []).push(kurzText(f));
      }
      if (fakten.length) {
        gesehen.push(item.type === "apartment" ? "Größe" : "Lage");
        try { if (typeof Kern !== "undefined") Kern.notieren?.("kennzahlen_gelesen", { id, anzahl: fakten.length }); } catch { /* ohne Kern */ }
      }
      if (item.distanceToBeach != null) schritte.push(item.distanceToBeach === 0 ? "direkt am Strand" : `${String(item.distanceToBeach).replace(".", ",")} km zum Strand`);
    }

    inhalt.angesehen = [gesehen.includes("Bilder") && "Bilder", gelesenText && "Beschreibung"].filter(Boolean);
    // 2. Ausstattung als ganzer Block (11.12.2026 abends, Ben: "den kann er auch als Ganzes einmal kurz scannen ... die einzelnen Aspekte ... wirkt ein bisschen komisch")
    const ausst = document.querySelector(".amenity-grid");
    if (ausst && !Zeiger.abbruch) { phase("Prüft die Ausstattung"); await Zeiger.lies(ausst, { dauer: 315, faktor: 0.6, hinweis: "Ausstattung" }); gesehen.push("Ausstattung"); inhalt.ausstattung = [...ausst.querySelectorAll(".amenity")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).filter(Boolean); }

    /* 3. Zimmer: nachsehen, nicht waehlen (03.10.2026). Gezaehlt wird an den
       Daten - Zimmergroesse gegen Personen je Zimmer -, gewaehlt wird hier
       nichts; das Zimmer klaert die Person vor dem Buchen. */
    if (!Zeiger.abbruch && item.type !== "apartment" && item.rooms?.length) {
      phase("Prüft Zimmer und Verpflegung");
      const zeilen = [...document.querySelectorAll(".room-row")];
      const proZimmer = personenProZimmer || 1;
      const i = item.rooms.findIndex((r) => (r.maxGuests || 0) >= proZimmer);
      const passend = i > -1 ? zeilen[i] : null;
      // Nur das passende Zimmer (31.12.2026, Tom: jede Zeile einzeln anzufahren "ist ja unnötig")
      if ((passend || zeilen[0]) && !Zeiger.abbruch) await Zeiger.lies(passend || zeilen[0], { dauer: 210, faktor: 0.6, hinweis: "Zimmer prüfen" });
      if (passend) gesehen.push("Zimmer");
      if (!Zeiger.abbruch) {
        const z = item.rooms[i];
        inhalt.zimmer = `${item.rooms.length} ${item.rooms.length === 1 ? "Art" : "Arten"}, ${z ? `passend für ${proZimmer} ${proZimmer === 1 ? "Person" : "Personen"}: ${z.name}${z.size ? `, ${z.size} m²` : ""}` : `keine groß genug für ${proZimmer} Personen`}`;
      }
      const groesser = item.rooms.filter((r) => (r.maxGuests || 0) >= proZimmer).length;
      schritte.push(groesser
        ? `${groesser} ${groesser === 1 ? "Zimmer ist" : "Zimmer sind"} groß genug für ${proZimmer} ${proZimmer === 1 ? "Person" : "Personen"}`
        : `kein Zimmer für ${proZimmer} Personen`);
    }

    // 4. Verpflegung, wenn eine gewuenscht ist
    if (!Zeiger.abbruch && verpflegung && typeof BOARD_LABELS !== "undefined") {
      const label = BOARD_LABELS[verpflegung];
      const chip = [...document.querySelectorAll(".js-board")].find((x) => x.textContent.trim().startsWith(label));
      if (chip && !chip.classList.contains("active")) {
        await Zeiger.klicke(chip, { hinweis: label });
        schritte.push(`${label} eingestellt`);
        inhalt.verpflegung = `${label} ist eingestellt`;
      } else if (!chip) {
        schritte.push(`${label} gibt es hier nicht`);
        inhalt.verpflegung = `${label} gibt es hier nicht`;
      } else inhalt.verpflegung = `${label} ist eingestellt`;
      gesehen.push("Verpflegung");
    }

    // 5. Gesamtpreis
    const preis = document.querySelector(".bw-total");
    if (preis && !Zeiger.abbruch) { phase("Prüft den Preis"); await Zeiger.lies(preis, { dauer: 245, faktor: 0.6, hinweis: "Gesamtpreis" }); gesehen.push("Preis"); }
    // Was auf der Seite stand, fuer die Inhaltszeile im Schritte-Block (17.12.2026, Gleichwertigkeit Beobachtung/Bericht)
    const preisGesehen = preis ? (preis.querySelector("strong")?.textContent || "").trim() || null : null;
    const preisMitFlug = preis ? /mit Flug/.test(preis.textContent || "") : false;

    // 6. Bewertungen
    const kf = typeof aspektKurzfassung === "function" ? aspektKurzfassung(item) : { bilanz: [], staerken: [], schwaechen: [] };
    const bilanz = (kf.bilanz || []).map((a) => ({ aspekt: a.label, erwaehnungen: a.erwaehnungen, anteilPositiv: Math.round(a.anteilPositiv * 100) / 100, konstruiert: !!a.konstruiert }));
    /* Alle Wuensche der Person, nicht nur der erste (11.12.2026, Ben). Je
       Wunsch das Thema dieses Hauses (Essen bei Ferienwohnungen = Kueche).
       Ohne Wunsch: die Staerke des Hauses. */
    const zuHaus = (label) => {
      if (!label || typeof Werkzeugkasten === "undefined" || typeof ASPEKTE === "undefined") return label;
      const id0 = (ASPEKTE.find((x) => x.label === label || x.id === label) || {}).id;
      const ersatz = id0 ? Werkzeugkasten.aspektFuerHaus(item, id0) : null;
      return ersatz ? (ASPEKTE.find((x) => x.id === ersatz) || {}).label || label : (id0 ? null : label);
    };
    let wuensche = [...new Set((aspekte && aspekte.length ? aspekte : [aspekt]).map(zuHaus).filter(Boolean))];
    if (!wuensche.length) wuensche = [kf.staerken?.[0] || bilanz[0]?.aspekt].filter(Boolean);
    let stimmen = [];
    if (!Zeiger.abbruch && wuensche.length) {
      /* Viele Kommentare durchscrollen, an einem Satz je Wunsch kurz anhalten
         (11.12.2026: zwei je Wunsch machten bei zwei Wuenschen 25 s je Haus;
         Ben: "kurz stehen bleibt und die scannt"). Bei nur einem Wunsch zwei
         Saetze, ein lobender und ein kritischer. */
      // (vorher: proWunsch 1 bei mehreren Wuenschen - seit 11.12.2026 abends drei je Wunsch, siehe unten)
      // Alle Bewertungen des Hauses laden, nicht nur 30 (11.12.2026 abends, Ben: "geht er jetzt ja immer nur 30 Bewertungen durch")
      // Drei Aussagen je Wunsch, zwei lobende und eine kritische (11.12.2026 abends, Ben: "pro Suchkriterium ... 3 Aussagen")
      /* Ab 4 Haeusern ein Satz je Wunsch (14.12.2026, Tom: bei 4+ Haeusern "die Recherche 'n bisschen reduziert").
         Damit das nicht nur Lob wird, wechseln Lob und Kritik: je Wunsch abwechselnd, versetzt je Haus (fokus). */
      let g = await this.bewertungenGezielt(id, knapp
        ? { aspekt: wuensche, anzahl: 2, plus: 1, minus: 1, vorrat: item.reviewCount || 30 }   // 17.12.2026 (Tom): auch bei 4+ Haeusern je Wunsch ein Lob und eine Kritik - sonst wirkt ein Haus durch die Satzauswahl besser (vorher abwechselnd je Haus, wechselSatz)
        : { aspekt: wuensche, anzahl: 2, plus: 1, minus: 1, vorrat: item.reviewCount || 30 });   // 2 statt 3 Saetze je Wunsch wie die Stichprobe (14.12.2026, Tom: Rundgang zu lang)
      // Steht zu keinem Wunsch etwas in den Bewertungen, liest er zur Staerke des Hauses - nie ein leerer Hausbesuch (Abnahme A6)
      const ersatz = kf.staerken?.find((x) => !wuensche.includes(x)) || bilanz.find((b) => !wuensche.includes(b.aspekt))?.aspekt;
      if (!(g.daten?.gelesen || []).length && ersatz && !Zeiger.abbruch) { wuensche = [ersatz]; g = await this.bewertungenGezielt(id, { aspekt: ersatz, anzahl: 2, plus: 1, minus: 1 }); }
      stimmen = (g.daten?.gelesen || []).map((x) => ({ autor: x.autor, titel: x.titel, text: x.text, thema: x.thema, wertung: x.wertung }));
      if (stimmen.length) {
        const themenText = [...new Set(stimmen.map((x) => x.thema))].join(" und ");
        const zahl = `${stimmen.length} ${stimmen.length === 1 ? "Bewertung" : "Bewertungen"} zu ${themenText}`;
        schritte.unshift(`${zahl} gelesen`); gesehen.push(zahl);
      }
    }
    if (typeof Kern !== "undefined" && Kern.lauf && stimmen.length) (Kern.lauf.gelesenZitate ||= {})[id] = stimmen;

    return { ok: true, text: `${item.name}: ${schritte.join(", ") || "angesehen"}.`,
      daten: { id, name: item.name, schritte, gesehen, zimmer: null, durchgesehen: null, stimmen, bilanz, preisGesehen, preisMitFlug, inhalt } };
  },

  /* Kurz hineinschauen, ohne etwas anzufassen.
     ------------------------------------------------------------------
     Wunsch des Nutzers vom 27.09.2026: Der Agent soll waehrend der
     Suche "nicht nur scrollen innerhalb des Bereichs, sondern vielleicht
     auch mal in ein, zwei Hotels reingehen. Einfach nur kurz einmal die
     Seite angucken, dann wieder raus. Er muss ja noch nicht direkt die
     Bewertung ansehen, aber dass er sich anguckt, okay, gibt es
     ueberhaupt eine Halbpension und so."

     Das ist der Unterschied zwischen einer Aussage aus dem Katalog und
     einer, die jemand nachgesehen hat. Deshalb wird hier nichts
     geklickt und nichts gewaehlt: Zimmer und Verpflegung werden
     angefahren und gelesen, die Seite bleibt, wie sie war. Was der
     Agent hier sieht, darf er danach sagen - vor dem Rundgang hat er
     dazu nichts in der Hand. Bewertungen bleiben aussen vor; die sind
     Sache des Rundgangs und dauern zehnmal so lange. */
  /* Auf der Hausseite gezielt nachsehen (25.11.2026): umrandet genau die
     Zahlen, ueber die der Agent gleich spricht. Klickt und waehlt nichts. */
  async hausNachsehen(id, { fakten = [], merkmale = [], aspekte = [], unbekannt = false } = {}, { schnell = false } = {}) {
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return { ok: false, text: "" };
    // Ferienwohnungen zeigen Strand und Zentrum nur in der Kopfzeile (13.12.2026) - dort auch suchen
    const fakt = (re) => [...document.querySelectorAll(".fact")].find((f) => re.test(f.textContent || ""))
      || [...document.querySelectorAll(".detail-sub span")].find((f) => re.test(f.textContent || ""));
    const WO = {
      note: () => document.querySelector(".detail-head .rating-chip"),
      strand: () => fakt(/strand/i), zentrum: () => fakt(/zentrum/i), flughafen: () => fakt(/flughafen/i),
      preis: () => document.querySelector("#bookingWidget .bw-total") || document.querySelector("#bookingWidget .bw-price"),
      zimmer: () => document.querySelector(".room-row.selected") || document.querySelector(".room-row"),
      verpflegung: () => document.querySelector(".board-chip.active") || document.querySelector(".board-options")
        // Ferienwohnung: keine Verpflegung buchbar, Selbstversorgung - die Kueche zeigen (13.12.2026)
        || (item.type === "apartment" ? [...document.querySelectorAll("#amenityPanel .amenity")].find((x) => /küche/i.test(x.textContent || "")) : null),
    };
    const NAME = { note: "Gästenote", strand: "Strand", zentrum: "Zentrum", flughafen: "Flughafen", preis: "Preis", zimmer: "Zimmer", verpflegung: "Verpflegung" };
    const wertVon = { note: () => `Gästenote ${String(item.rating).replace(".", ",")}`, preis: (el) => `Gesamtpreis ${el.querySelector("strong")?.textContent.trim() || ""}`.trim(),
      zimmer: (el) => `Zimmer ${el.querySelector("h4")?.textContent.trim() || ""}`.trim(), verpflegung: (el) => (item.type === "apartment" ? "Selbstversorgung (Küche)" : `Verpflegung ${(el.querySelector("strong")?.textContent || el.textContent).trim().split("\n")[0].trim()}`) };
    const strecke = (el) => ([...el.querySelectorAll("strong, span")].map((x) => x.textContent.trim()).filter(Boolean).join(" ") || el.textContent.replace(/\s+/g, " ").trim());
    const liste = fakten.filter((x) => x !== "note" || !aspekte.length).map((x) => ({ el: WO[x]?.(), wert: wertVon[x] || strecke, was: x === "verpflegung" && item.type === "apartment" ? "Selbstversorgung (Küche)" : NAME[x] }));
    for (const m of merkmale) {
      const l = (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[m]) || m;
      const wlan = m === "wifi" && (item.amenities || []).includes(m) && typeof wlanText === "function" ? wlanText(item) : null;   // mit Gebuehr, wie auf der Seite
      const el = [...document.querySelectorAll("#amenityPanel .amenity")].find((x) => (x.textContent || "").trim() === (wlan || l))
        || document.querySelector("#amenityPanel .amenity-grid");
      liste.push({ el, was: wlan ? "WLAN" : l, wert: () => wlan || `${m === "wifi" ? "WLAN" : l} ${(item.amenities || []).includes(m) ? "ja" : "nein"}` });
    }
    for (const x of aspekte) {
      const l = (typeof ASPEKT_LABELS !== "undefined" && ASPEKT_LABELS[x]) || x;
      /* Die Teilnoten stehen seit 27.09.2026 nicht mehr auf der Seite, der Agent zaehlt sie aus den Bewertungen -
         also auf den Bewertungskasten zeigen statt "keine Angabe" (13.12.2026) */
      liste.push({ el: [...document.querySelectorAll("#reviewPanel .aspekt-zeile")].find((z) => (z.querySelector(".aspekt-name")?.textContent || "").trim() === l)
        || document.querySelector("#reviewPanel .review-summary") || document.querySelector("#reviewPanel"), was: `${l} (aus den Bewertungen)`,
        wert: () => { const b = typeof aspektbilanz === "function" ? (aspektbilanz(item) || []).find((y) => y.id === x) : null;
          if (b && !b.konstruiert) return `${l} in den Bewertungen erwähnt`;
          return b && typeof Politik !== "undefined" ? `${l} ${String(Politik.teilnote(b.anteilPositiv)).replace(".", ",")} von 10 in den Bewertungen` : `${l} in den Bewertungen nicht erwähnt`; } });
    }
    const gesehen = [], fehlt = [], werte = [];
    /* Hoechstens drei Halte je Haus (28.12.2026, Tom): Beschreibung, Ausstattung,
       der obere Teil der Bewertungen. Bisher fuhr er jede Angabe einzeln an, bei
       einem Vergleich 19-mal je Haus. Die Werte sammelt er weiter vollstaendig. */
    const beschreibung = document.querySelector("#aboutPanel .fact-row") || document.querySelector("#aboutPanel") || document.querySelector(".detail-head");
    const ausstattung = document.querySelector("#amenityPanel .amenity-grid") || document.querySelector("#amenityPanel"), stimmen = document.querySelector("#reviewPanel .review-summary");
    const halte = [];   // { el, was: [..], rang }
    const halt = (el, was, rang) => { if (!el) return; const da = halte.find((x) => x.el === el); if (da) { if (!da.was.includes(was)) da.was.push(was); } else halte.push({ el, was: [was], rang }); };
    if (unbekannt) { halt(ausstattung, "Ausstattung", 2); halt(stimmen, "Bewertungen", 3); werte.push("in Ausstattung und Bewertungen keine Angabe dazu"); }
    const merkmalEls = liste.filter((x) => x.el?.closest("#amenityPanel")).map((x) => x.el), lageEls = liste.filter((x) => x.el?.closest(".fact-row")).map((x) => x.el);
    for (const { el, was, wert } of liste) {
      /* Steht die Angabe auf dieser Seite nicht (13.12.2026): auf die Kennzahlen
         zeigen, "keine Angabe" sagen und es weitergeben - damit nichts geraten wird. */
      if (!el) { halt(beschreibung, `keine Angabe: ${was}`, 1); if (!fehlt.includes(was)) { fehlt.push(was); werte.push(`${was} keine Angabe`); } continue; }
      if (el.closest("#amenityPanel")) halt(new Set(merkmalEls).size > 1 ? ausstattung : el, was, 2);
      else if (el.closest("#reviewPanel")) halt(stimmen || el, was, 3);
      else if (el.closest(".fact-row")) halt(new Set(lageEls).size > 1 ? beschreibung : el, was, 1);
      else halt(el, was, 4);
      if (!gesehen.includes(was)) { gesehen.push(was); werte.push(wert ? wert(el) : was); }
    }
    const oben = (x) => x.el.getBoundingClientRect().top;
    for (const h of halte.sort((x, y) => x.rang - y.rang).slice(0, 3).sort((x, y) => oben(x) - oben(y))) {
      if (Zeiger.abbruch) break;
      await Zeiger.lies(h.el, { dauer: (schnell ? 450 : 650) + Math.min(3, h.was.length - 1) * 250, hinweis: h.was.length > 2 ? ({ 1: "Beschreibung", 2: "Ausstattung", 3: "Bewertungen" }[h.rang] || h.was[0]) : h.was.join(", ") });
    }
    if (fehlt.length && typeof Kern !== "undefined") Kern.notieren?.("angabe_fehlt", { id, fehlt });
    return { ok: true, text: `${item.name}: ${gesehen.join(", ") || "angesehen"}${fehlt.length ? ` (auf der Seite keine Angabe: ${fehlt.join(", ")})` : ""}.`, daten: { id, gesehen, fehlt, werte } };
  },

  async hausUeberfliegen(id) {
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return { ok: false, text: `${id} kenne ich nicht.` };
    const schritte = [];

    const zimmerZeilen = [...document.querySelectorAll(".room-row")];
    if (zimmerZeilen.length && !Zeiger.abbruch) {
      await Zeiger.lies(zimmerZeilen[0], { dauer: 600, hinweis: "Zimmer ansehen" });
      const namen = zimmerZeilen.map((z) => z.querySelector("h4")?.textContent?.trim()).filter(Boolean);
      const zuKlein = zimmerZeilen.filter((z) => z.classList.contains("zu-klein")).length;
      schritte.push(namen.length === 1
        ? `${namen[0]}`
        : `${namen.length} Zimmerarten${zuKlein ? `, davon ${zuKlein} zu klein für die Gruppe` : ""}`);
    }

    const chips = [...document.querySelectorAll(".js-board")];
    if (chips.length && !Zeiger.abbruch) {
      await Zeiger.lies(chips[0].closest(".board-options") || chips[0], { dauer: 700, hinweis: "Verpflegung ansehen" });
      // Der Text des Knopfes traegt Bezeichnung und Aufpreis in zwei Zeilen
      const verpflegung = chips.map((c) => (c.textContent || "").trim().split("\n")[0].trim()).filter(Boolean);
      schritte.push(`Verpflegung: ${verpflegung.join(", ")}`);
    }

    return { ok: true, text: `${item.name}: ${schritte.join(" · ") || "angesehen"}.`,
      daten: { id, name: item.name, schritte,
        verpflegung: (item.boards || []).map((b) => b.key),
        zimmer: (item.rooms || []).map((r) => r.name) } };
  },

  /* Bewertungen mehrerer Treffer sichten, ohne die Liste zu verlassen.
     ------------------------------------------------------------------
     Das ist der Schritt, den ein Mensch nicht macht: fuenf Haeuser
     durchsehen, bevor man eines oeffnet. Der Agent faehrt die Karten
     sichtbar an, damit nachvollziehbar bleibt, worueber er gerade
     nachdenkt - und zieht die Bilanz aus den Daten, nicht aus dem DOM.
     Ohne die sichtbare Bewegung waere der Schritt fuer die teilnehmende
     Person eine Blackbox, und genau das soll er nicht sein. */
  async bewertungenSichten(was = 5) {
    if (typeof aspektbilanz !== "function") return this.fehlt("Die Bewertungsauswertung");
    // Entweder die ersten n Karten (vor der Auswahl) oder genau die
    // Haeuser, ueber die der Agent gleich etwas sagen will.
    const ids = Array.isArray(was) ? was : null;
    const alle = [...document.querySelectorAll(".result-card")];
    const karten = ids
      ? ids.map((id) => alle.find((k) => this.kartenDaten(k)?.id === id)).filter(Boolean)
      : alle.slice(0, was);
    if (!karten.length) return { ok: true, text: "Nichts zu sichten.", daten: { gesichtet: [] } };

    const gesichtet = [];
    for (const karte of karten) {
      if (Zeiger.abbruch) break;
      const daten = this.kartenDaten(karte);
      if (!daten) continue;
      const item = typeof getItemById === "function" ? getItemById(daten.id) : null;
      if (!item) continue;
      await Zeiger.lies(karte, { dauer: 620, hinweis: `${item.name}: Bewertungen` });
      gesichtet.push(daten.id);
    }
    // "Haeuser" passt nicht auf Ferienwohnungen
    const wohnungen = gesichtet.some((id) =>
      (typeof getItemById === "function" ? getItemById(id)?.type : null) === "apartment");
    const wort = wohnungen
      ? (gesichtet.length === 1 ? "Wohnung" : "Wohnungen")
      : (gesichtet.length === 1 ? "Haus" : "Häuser");
    return {
      ok: true,
      text: `${gesichtet.length} ${wort} im Detail durchgesehen, insgesamt ${gesichtet
        .map((id) => (typeof getItemById === "function" ? getItemById(id)?.reviewCount : 0) || 0)
        .reduce((a, b) => a + b, 0)
        .toLocaleString("de-DE")} Bewertungen.`,
      daten: { gesichtet },
    };
  },

  hatSuchmaske() {
    return !!this.finde("#sbForm");
  },

  // Auf die Startseite wechseln, weil die Suche hier nicht moeglich ist.
  // Sichtbar ueber das Logo geklickt, nicht per location.href - der Weg soll
  // nachvollziehbar bleiben.
  async zurStartseite() {
    // Frueher klickte der Zeiger dafuer auf das Logo oben links - fuer die
    // Person sah das aus wie ein Klick ins Leere. Der Seitenwechsel
    // passiert jetzt direkt; im Log steht er trotzdem.
    await Zeiger.warte(400);
    location.href = "index.html";
    return { ok: true, daten: { navigiert: true } };
  },

  /* Die Art auf der Trefferliste wechseln, ueber den Reiter im Kopf
     (21.11.2026). Ben: "Wenn man nur auf Hotels umsteigt, dass er dann
     die Filter neu setzt" - der Agent ging dafuer zur Startseite und
     fuellte die ganze Maske neu aus. Seit dem 20.11.2026 nehmen die Reiter
     Ziel, Daten und Reisende mit, die Filter stehen im Sitzungsspeicher.
     Ein Klick genuegt also. Fehlt der Reiter oder ist er nicht zu sehen,
     meldet die Funktion das, und es bleibt beim Weg ueber die Startseite. */
  async reiterWechseln(typ) {
    const reiter = [...document.querySelectorAll(".header-nav a")].find((a) =>
      new URLSearchParams((a.getAttribute("href") || "").split("?")[1] || "").get("type") === typ);
    if (!reiter || !Zeiger.sichtbar(reiter)) return { ok: false, text: "Kein Reiter für diese Art." };
    const wort = { apartment: "Ferienwohnungen", hotel: "Hotels", unterkunft: "Unterkünfte" }[typ] || "Unterkünfte";
    await Zeiger.klicke(reiter, { hinweis: wort });
    return { ok: true, text: `Reiter ${wort}`, daten: { navigiert: true } };
  },

  // Zurueck aus einer Detailseite in die Trefferliste. Wird gebraucht, wenn
  // jemand nach dem Ansehen eines Vorschlags doch einen anderen will.
  /* Zurueck zu einer bestimmten Listenadresse ueber den sichtbaren Pfeil
     (09.12.2026). Ben: Der Agent soll nicht "automatisch springen", sondern
     wie ein Mensch den Zurueck-Pfeil nehmen. Der Pfeil bekommt die
     gemerkte Adresse (mit Zeitraum, Reisenden, Filtern), dann wird er
     geklickt. Ohne Pfeil (andere Seite) bleibt der direkte Weg. */
  async zurueckUeberPfeil(ziel) {
    if (typeof Kern !== "undefined") Kern.phase?.("Geht zurück zur Trefferliste");
    const knopf = typeof document !== "undefined" ? this.finde("#zurueckZurListe") : null;
    if (knopf && ziel && /results\.html/.test(String(ziel))) {
      knopf.setAttribute("href", ziel);
      await Zeiger.klicke(knopf, { hinweis: "zurück zur Liste" });
      return { ok: true, text: "Zurück zur Trefferliste.", daten: { navigiert: true, pfeil: true } };
    }
    await Zeiger.warte(250);
    location.href = ziel;
    return { ok: true, text: "Zurück zur Trefferliste.", daten: { navigiert: true, pfeil: false } };
  },

  async zurueckZurListe() {
    if (typeof Kern !== "undefined") Kern.phase?.("Geht zurück zur Trefferliste");
    // Zuerst der Zurueck-Pfeil (seit 20.11.2026), dann die Brotkrumen -
    // beide fuehren zur gemerkten Suche. Nicht der Reiter im Kopf: der
    // beginnt eine neue Suche und verliert die Filter.
    const knopf = this.finde("#zurueckZurListe") || this.finde(".breadcrumb a[href*='results']") || this.finde("a[href*='results.html']");
    if (knopf) {
      await Zeiger.klicke(knopf, { hinweis: "zurück zur Liste" });
      return { ok: true, text: "Zurück zur Trefferliste.", daten: { navigiert: true } };
    }
    history.back();
    return { ok: true, text: "Zurück zur Trefferliste.", daten: { navigiert: true } };
  },

  /* ==================================================================
     Merken und buchen
     ================================================================== */

  async merken(id) {
    const knopf = this.finde(`[data-wish="${id}"]`) || this.finde("#detailWish");
    if (!knopf) return { ok: false, text: "Kein Merken-Knopf auf dieser Seite." };
    if (typeof Wishlist !== "undefined" && Wishlist.has(id)) {
      return { ok: true, text: "Steht schon auf dem Merkzettel." };
    }
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    await Zeiger.klicke(knopf, { hinweis: "merken" });
    return { ok: true, text: `${item?.name || id} vorgemerkt.` };
  },

  // Fuehrt bis zur Buchungsseite. Ob der Agent dort auch abschliesst, regelt
  // die Autonomiestufe in agent/kern.js - nicht dieses Werkzeug.
  async zurBuchung(id, verpflegung = null, anreise = null, zimmerTyp = null) {
    // Flexibel gesucht: erst den Anreisetag eintragen, sonst gibt es
    // keinen Buchungsknopf
    const feldAnreise = this.finde("#bwAnreise");
    if (feldAnreise) {
      if (!anreise && !feldAnreise.value) return { ok: false, text: "Der Anreisetag fehlt noch.", daten: { anreiseFehlt: true } };
      if (anreise && feldAnreise.value !== anreise) {
        await Zeiger.setzeWert(feldAnreise, anreise, { hinweis: "Anreise" });
        await Zeiger.warte(300);
        // Ein Auswahlfeld (Flugtage) nimmt nur seine Optionen an
        const jetzt = this.finde("#bwAnreise");
        if (jetzt && jetzt.value !== anreise) return { ok: false, text: `Der ${anreise} ist hier kein möglicher Anreisetag.`, daten: { anreiseFehlt: true } };
      }
    }
    // Verpflegung einstellen, wenn eine gewuenscht war. Sichtbar, wie
    // jeder andere Schritt - und wenn das Haus sie nicht anbietet, wird
    // das gesagt statt still uebergangen.
    let hinweis = "";
    if (verpflegung && typeof BOARD_LABELS !== "undefined") {
      const label = BOARD_LABELS[verpflegung];
      const chip = [...document.querySelectorAll(".js-board")].find((b) => b.textContent.trim().startsWith(label));
      if (chip) {
        if (!chip.classList.contains("active")) await Zeiger.klicke(chip, { hinweis: label });
      } else {
        hinweis = ` ${label} gibt es hier nicht - ich habe die Standardverpflegung gelassen.`;
      }
    }
    // Das Zimmer, das die Person gewaehlt hat - sichtbar eingestellt, sonst
    // nimmt die Kasse das vorausgewaehlte (gemeldet am 03.10.2026)
    if (zimmerTyp) {
      const item = typeof getItemById === "function" ? getItemById(id) : null;
      const i = (item?.rooms || []).findIndex((r) => String(r.name).toLowerCase() === String(zimmerTyp).toLowerCase());
      const zk = i > -1 ? document.querySelector(`.js-room[data-room="${i}"]`) : null;
      if (zk && !zk.closest(".room-row")?.classList.contains("selected")) {
        await Zeiger.klicke(zk, { hinweis: zimmerTyp });
        await Zeiger.warte(250);
      }
    }
    const knopf = this.finde("#bwBook, .bw-book, .booking-widget .btn-accent")
      || this.finde(`.js-book[data-id="${id}"]`);
    if (!knopf) return this.fehlt("Der Buchungsknopf");
    await Zeiger.klicke(knopf, { hinweis: "zur Buchung" });
    return { ok: true, text: "Buchungsstrecke geöffnet." + hinweis, daten: { navigiert: true, id } };
  },

  // Die Buchungsstrecke hat drei Schritte: Gastdaten, Pruefen, Bestaetigung.
  //
  // Die Gastdaten kommen aus dem Voyara-Konto der Person - so, wie ein
  // echter Kaufagent mit dem hinterlegten Profil arbeitet. Erfinden darf
  // der Agent nichts: Gibt es kein Konto und sind die Felder leer, nennt
  // er, was fehlt, und wartet. Erfundene Personendaten waeren in einer
  // Studie doppelt falsch - fremde Daten, und im Protokoll stuende eine
  // Eingabe, die die Person nie gemacht hat.
  //
  // Bis wohin er geht, regelt die Freigabestufe in agent/kern.js:
  // "vorbereiten" endet vor dem letzten Klick mit einer Zusammenfassung,
  // "buchen" schliesst ab.
  /* ==================================================================
     Die Kasse bedienen: zuruecknehmen, umstellen, nachsehen
     ------------------------------------------------------------------
     Wunsch des Nutzers vom 03.10.2026: "Ich moechte bitte keine
     Reiseruecktrittsversicherung, und kann man auch anders als mit
     Kreditkarte zahlen?" - der Agent soll zurueckgehen, abwaehlen, das
     Feld der Zahlungsart sichtbar ansehen und sagen, was moeglich ist.
     Alles hier ist sichtbar: Zeiger, Klick, Scrollen. Gelesen wird aus
     der Seite (Kasse.stand), nicht aus dem Weltwissen des Modells.
     ================================================================== */
  async kasseSchrittEins() {
    if (this.seite() !== "checkout") return false;
    if (this.finde("#guestForm")) return true;
    const zurueck = this.finde("#backBtn");
    if (!zurueck) return false;
    await Zeiger.klicke(zurueck, { hinweis: "zurück zu deinen Daten" });
    await Zeiger.warte(350);
    return !!this.finde("#guestForm");
  },

  // Eine Versicherung gibt es seit 16.12.2026 nicht mehr - nur noch die Zahlungsart
  async kasseAendern({ zahlung = null } = {}) {
    if (this.seite() !== "checkout" || typeof Kasse === "undefined") return this.fehlt("Die Kasse");
    const vorher = Kasse.stand();
    const getan = [];
    if (!(await this.kasseSchrittEins())) return this.fehlt("Das Formular der Kasse");
    if (zahlung) {
      const el = this.finde(`.js-zahlung[value="${zahlung}"]`);
      if (el && !el.checked) {
        await Zeiger.klicke(el, { hinweis: zahlung === "karte" ? "Kreditkarte" : "Lastschrift" });
        await Zeiger.warte(250);
        if (el.checked) getan.push(`zahlung_${zahlung}`);
      }
    }
    const nachher = Kasse.stand();
    return { ok: true, text: getan.length ? "In der Kasse umgestellt." : "In der Kasse war schon alles so eingestellt.",
      daten: { getan, vorher, nachher } };
  },

  // Die Felder sichtbar ansehen, bevor er etwas dazu sagt
  async kasseAnsehen() {
    if (this.seite() !== "checkout" || typeof Kasse === "undefined") return this.fehlt("Die Kasse");
    await this.kasseSchrittEins();
    const ziel = this.finde(".js-zahlung")?.closest("label");
    if (ziel) await Zeiger.lies(ziel, { dauer: 900, hinweis: "Zahlungsarten" });
    const zweite = [...document.querySelectorAll(".js-zahlung")][1]?.closest("label");
    if (zweite) await Zeiger.lies(zweite, { dauer: 600, hinweis: "Zahlungsarten" });
    return { ok: true, text: "Kasse angesehen.", daten: Kasse.stand() };
  },

  async buchungAbschliessen({ nurVorbereiten = false, daten = {}, bisZusage = false } = {}) {
    // Schritt 2 oder 3: Bestaetigungsknopf liegt schon vor
    let knopf = this.finde("#confirmBtn");

    if (!knopf) {
      /* Schritt 1: das Formular.
         ----------------------------------------------------------------
         Seit dem 27.09.2026 sind es fuenf Abschnitte statt vier Feldern.
         Der Agent fuellt, was er hat, und sagt, was fehlt - er raet
         nichts. Namen und Geburtsdaten kennt niemand ausser der Person;
         sie muessen aus dem Gespraech kommen.

         (Die vorausgewaehlte Versicherung gibt es seit 16.12.2026 nicht mehr.) */
      const form = this.finde("#guestForm");
      if (!form) return this.fehlt("Die Buchungsstrecke");

      const konto = (typeof Account !== "undefined" && Account.konto?.()) || null;
      const geaendert = [];
      const fehlt = [];

      const namen = daten.namen || [];
      const zeilen = [...document.querySelectorAll(".reisender-zeile")];
      for (let i = 0; i < zeilen.length; i++) {
        const feldName = this.finde(`#rName${i}`);
        if (feldName && !feldName.value.trim()) {
          const wert = namen[i] || (i === 0 && konto ? `${konto.vorname} ${konto.nachname}`.trim() : "");
          if (wert) {
            await Zeiger.tippe(feldName, wert, { hinweis: i === 0 && !namen[i] ? "Name aus deinem Konto" : `Reisende ${i + 1}` });
            /* Auf die Liste "ausgefuellt" kommt nur, was danach wirklich im
               Feld steht (20.11.2026, Pruefung der Regeln, Runde 3). Sonst
               stand ein Feld bei abgebrochenem Tippen zugleich unter
               "ausgefuellt" und unter "fehlt" - und dieser Bericht ist
               Gegenstand von H2. */
            if (feldName.value.trim()) geaendert.push(`Name ${i + 1}`);
          }
        }
        if (feldName && !feldName.value.trim()) fehlt.push(`Name der ${i + 1}. Person`);
      }
      /* Geburtsdatum und Gepaeck je Person sind mit der Entschlankung
         entfallen (02.11.2026). Das Ausfuellen dafuer stand hier noch und
         suchte Felder, die es nicht mehr gibt - stumm wirkungslos, aber es
         haette den naechsten Leser glauben lassen, der Agent fuelle sie. */

      const feldMail = this.finde("#gMail");
      if (konto && feldMail && !feldMail.value.trim() && konto.mail) {
        await Zeiger.tippe(feldMail, konto.mail, { hinweis: "E-Mail aus deinem Konto" });
        if (feldMail.value.trim()) geaendert.push("E-Mail");
      }
      if (feldMail && !feldMail.value.trim()) fehlt.push("E-Mail");

      /* Die Ankunftszeit rechnet er aus, statt sie zu erfragen.
         ----------------------------------------------------------------
         Landung plus eine Stunde Transfer, aufgerundet auf die volle
         Stunde. Das ist die Art Ableitung, die ein Mensch im Kopf machen
         muesste und dabei oft daneben liegt - und sie wird gesagt, nicht
         stumm gesetzt. */
      const feldAnkunft = this.finde("#cAnkunft");
      if (feldAnkunft && daten.ankunft && (!feldAnkunft.value || (daten.ankunftErsetzen && feldAnkunft.value !== daten.ankunft))) {
        const moeglich = [...feldAnkunft.options].map((o) => o.value).filter(Boolean);
        const treffer = moeglich.includes(daten.ankunft) ? daten.ankunft : moeglich[moeglich.length - 1];
        await Zeiger.setzeWert(feldAnkunft, treffer, { hinweis: "Ankunft am Haus" });
        if (feldAnkunft.value) geaendert.push(`Ankunft ${feldAnkunft.value}${daten.ankunftGrund ? ` (${daten.ankunftGrund})` : ""}`);
      }
      // Ohne Landezeit keine Schaetzung: fragen statt raten
      if (feldAnkunft && !feldAnkunft.value) fehlt.push("ungefähre Ankunftszeit am Haus");

      /* Erst fragen, dann zur Pruefung (Ben, 08.12.2026). Statt auf den
         Haken zum Studienhinweis (entfallen) haelt der Agent hier an und
         fragt "Soll ich die Buchung abschliessen?". Erst nach dem Ja klickt
         er weiter zur Pruefseite (Werkzeugkasten, kasseZugesagt). */
      if (bisZusage && !fehlt.length) {
        this.zuletztGeaendert = geaendert;
        return { ok: false, daten: { wartetAufZusage: true, fehlt: [], geaendert },
          text: "Alles eingetragen - vor dem Weiter zur Pruefung fragt der Agent, ob er abschliessen soll." };
      }

      if (fehlt.length) {
        // Einmal fragen, alles auf einmal - nicht Feld fuer Feld
        const liste = [...new Set(fehlt)].slice(0, 6).join(", ");
        return {
          ok: false,
          daten: { wartetAufDaten: true, fehlt, geaendert },
          text: `Für die Buchung fehlen noch: ${liste}. Die habe ich nirgendwo stehen - sag sie mir einfach, dann trage ich sie ein.`,
        };
      }

      // Was er getan hat, merkt sich das Werkzeug ueber den Seitenwechsel
      // hinweg - der Bericht entsteht erst nach dem naechsten Schritt.
      this.zuletztGeaendert = geaendert;
      const weiter = form.querySelector('button[type="submit"]');
      if (!weiter) return this.fehlt("Der Weiter-Knopf");
      await Zeiger.klicke(weiter, { hinweis: "weiter zur Prüfung" });
      await Zeiger.warte(500);
      knopf = this.finde("#confirmBtn");
      if (!knopf) return this.fehlt("Der Bestätigungsknopf");
    }

    if (nurVorbereiten) {
      return { ok: true, text: "Die Buchung liegt zur Prüfung bereit.", daten: { vorbereitet: true, geaendert: this.zuletztGeaendert || [] } };
    }

    const geklickt = await Zeiger.klicke(knopf, { hinweis: "Buchung abschließen" });
    await Zeiger.warte(400);
    // Erst wenn die Bestaetigung wirklich steht, ist gebucht. Vorher meldete
    // der Agent Erfolg, auch wenn der Klick gar nicht ausgeloest wurde.
    const bestaetigt = !document.getElementById("confirmBtn") && /bestätigt|buchungsnummer/i.test(document.getElementById("checkoutMain")?.innerText || "");
    if (!geklickt || !bestaetigt) {
      return { ok: false, text: "Der letzte Klick ist nicht durchgegangen. Sag der Person, dass sie den Knopf 'Buchung abschließen' selbst drücken kann.", daten: { gebucht: false } };
    }
    return { ok: true, text: "Buchung abgeschlossen — simuliert, es wurde nichts gebucht.", daten: { gebucht: true } };
  },

  // Was auf der Pruefseite steht, fuer die Gegenzeichnung im Chat. Liest
  // die Seite, statt selbst zu rechnen - der Agent soll vorlegen, was die
  // Person auch sieht.
  /* Die Pruefung vor dem Abschluss (Ben, 06.12.2026): "Wenn es nur der
     Klick des letzten Buttons ist, ist es ja wirklich egal, wer das
     drueckt ... die Nutzung des Agenten soll ja auch irgendwie 'n Mehrwert
     bringen." Der Agent geht die Zusammenfassung sichtbar durch und
     vergleicht sie mit dem, was im Gespraech feststeht. Geprueft wird nur,
     was dort wirklich feststeht - ein offener Punkt gilt nicht als Fehler. */
  /* Die Pruefung vor dem Abschluss, Punkt fuer Punkt (09.12.2026).
     ------------------------------------------------------------------
     Ben: "Die Pruefung der Buchung war viel zu gering ausgefallen. Das
     haette er wesentlich langsamer und kontrollierter machen sollen und
     wirklich jeden einzelnen Punkt durchgehen." Jetzt wird jede Angabe
     auf der Seite markiert und eine Weile stehen gelassen; `melden`
     bekommt jeden Punkt sofort (fuer die Zeile im Chat), nicht erst am
     Ende. Geprueft wird auch die Ankunftszeit gegen den Flug (Bens Lauf:
     Landung 08:27, im Formular "nach 22:00"). */
  async buchungPruefen(soll = {}, { melden = null, dauer = 1300 } = {}) {
    const block = this.finde("#checkoutMain");
    if (!block) return { ok: false, text: "Die Zusammenfassung ist nicht offen.", daten: { punkte: [] } };
    const bloecke = [...block.querySelectorAll(".review-block")];
    const kopf = bloecke[0];
    const text = (kopf?.textContent || "").replace(/\s+/g, " ");
    const kv = (b, re) => [...(b?.querySelectorAll(".kv") || [])].find((k) => re.test(k.querySelector("span")?.textContent || ""));
    const wert = (k) => (k?.querySelector("strong")?.textContent || "").trim();
    const punkte = [];
    const pruefe = async (name, ok, ist, el, hinweis) => {
      if (el) await Zeiger.lies(el, { dauer, hinweis: hinweis || `prüft ${name}` });
      const pk = { name, ok: !!ok, ist: ist || null };
      punkte.push(pk);
      if (melden) { try { await melden(pk); } catch { /* nur Anzeige */ } }
    };
    const unterzeile = kopf?.querySelector("p");
    if (soll.haus) await pruefe("Unterkunft", text.includes(soll.haus), [kopf?.querySelector("h3")?.textContent.trim(), soll.zimmer].filter(Boolean).join(", "), kopf?.querySelector("h3") || kopf, "prüft die Unterkunft");
    if (soll.von && soll.bis && typeof Reisedaten !== "undefined") {
      const r = Reisedaten.roh();
      await pruefe("Zeitraum", r.von === soll.von && r.bis === soll.bis, Reisedaten.text?.() || `${r.von} bis ${r.bis}`, unterzeile, "prüft den Zeitraum");
    }
    if (soll.zimmer && !punkte.some((x) => x.name === "Unterkunft")) await pruefe("Zimmer", text.includes(soll.zimmer), soll.zimmer, unterzeile);
    if (soll.verpflegung) await pruefe("Verpflegung", text.includes(soll.verpflegung), text.includes(soll.verpflegung) ? soll.verpflegung : `nicht ${soll.verpflegung}`, unterzeile, "prüft die Verpflegung");
    const reisendeBlock = bloecke.find((b) => /Reisende/.test(b.querySelector("h3")?.textContent || ""));
    if (reisendeBlock) {
      const zeilen = [...reisendeBlock.querySelectorAll(".kv")];
      const kinder = zeilen.filter((z) => /Kind/.test(z.querySelector("span")?.textContent || "")).length;
      const ist = `${zeilen.length - kinder} ${zeilen.length - kinder === 1 ? "Erwachsener" : "Erwachsene"}${kinder ? `, ${kinder} ${kinder === 1 ? "Kind" : "Kinder"}` : ""}`;
      if (soll.personen) await pruefe("Reisende", zeilen.length === soll.personen, ist, reisendeBlock, "prüft die Reisenden");
      await pruefe("Namen", zeilen.length && zeilen.every((z) => (z.querySelector("strong")?.textContent || "-").trim() !== "-"), zeilen.map((z) => wert(z)).join(", "), zeilen[0] || reisendeBlock, "prüft die Namen");
    }
    if (soll.flug && typeof Flug !== "undefined") {
      const f = Flug.get() || {};
      const v = typeof FLIGHTS !== "undefined" && f.flugId ? FLIGHTS.find((x) => x.id === f.flugId) : null;
      const klasse = { economy: "Economy", premium: "Premium Economy", business: "Business" }[f.klasse || "economy"] || f.klasse;
      const ist = v ? `${v.airline}, ${v.depart} bis ${v.arrive}, ${klasse}` : null;
      await pruefe("Flug", !!f.flugId && (!soll.flugKlasse || (f.klasse || "economy") === soll.flugKlasse), ist, kv(kopf, /^Flug/) || kopf, "prüft den Flug");
    }
    // "Ohne Flug" besprochen, aber einer ist dabei (24.12.2026)
    if (soll.ohneFlug && kv(kopf, /^Flug/)) await pruefe("Flug", false, "ist noch dabei", kv(kopf, /^Flug/), "prüft den Flug");
    const kontakt = bloecke.find((b) => /Kontakt/.test(b.querySelector("h3")?.textContent || ""));
    if (kontakt) {
      const mail = kv(kontakt, /E-Mail/);
      await pruefe("E-Mail", wert(mail) && wert(mail) !== "-", wert(mail), mail, "prüft die E-Mail");
      const an = kv(kontakt, /Ankunft/);
      if (an) await pruefe("Ankunft", !soll.ankunft || wert(an) === soll.ankunft, `${wert(an)}${soll.ankunftGrund ? ` (${soll.ankunftGrund})` : ""}`, an, "prüft die Ankunftszeit");
    }
    const preis = kv(kopf, /Gesamtpreis/);
    if (preis) await pruefe("Gesamtpreis", true, wert(preis), preis, "prüft den Gesamtpreis");
    const falsch = punkte.filter((x) => !x.ok);
    return { ok: !falsch.length, text: falsch.length ? `Passt nicht: ${falsch.map((x) => x.name).join(", ")}` : "Alles passt.", daten: { punkte } };
  },

  buchungsZusammenfassung() {
    const block = this.finde("#checkoutMain");
    if (!block) return null;
    const titel = block.querySelector(".review-block h3")?.textContent.trim();
    const zeitraum = block.querySelector(".review-block p")?.textContent.trim();
    const kv = [...block.querySelectorAll(".kv")].map((k) => [k.querySelector("span")?.textContent.trim(), k.querySelector("strong")?.textContent.trim()]);
    const wert = (label) => kv.find(([l]) => l === label)?.[1] || null;
    if (!titel) return null;
    // Zeitraum aus der Adresse (from/to), nicht aus der Untertitelzeile -
    // dort stehen Zimmer, Verpflegung und Flug
    const zeit = typeof Reisedaten !== "undefined" && Reisedaten.text() ? Reisedaten.text() : zeitraum;
    // Die Untertitelzeile beginnt mit demselben Zeitraum - ohne dieses
    // Abschneiden stand er zweimal in der Ansage
    let details = String(zeitraum || "");
    if (zeit && details.startsWith(zeit)) details = details.slice(zeit.length).replace(/^\s*·\s*/, "");
    details = details.replace(/ · /g, ", ");
    // Mit Flug steht die Unterkunft als eigene Zeile da - das Budget gilt nur fuer sie (06.12.2026)
    return { titel, zeitraum: zeit, details, gesamt: wert("Gesamtpreis"), unterkunft: wert("Unterkunft") || wert("Gesamtpreis"), name: wert("Name"), mail: wert("E-Mail") };
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Werkzeuge };
