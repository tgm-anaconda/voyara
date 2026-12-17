/* Abnahme der Agenten-Bewegungen (10.12.2026) - im Browser, ohne Modell.
   node agent/unsichtbar.cjs agent/abnahme-lauf.js schublade http://localhost:8777/
   Mit Video:  VIDEO=<ordner> node agent/unsichtbar.cjs agent/abnahme-lauf.js schublade

   Ben, siebter Lauf: "Kannst du eine Umgebung schaffen, wo du die Codes auch
   optisch testen kannst ... damit wir nicht so unendlich viele
   Korrekturschleifen machen muessen" - und: "wichtig, dass du Funktionen
   nicht wieder loeschst ... auf der Seite rumklicken, die Kommentare
   durchscrollen, das wollte ich."

   Ein ganzes Gespraech wie Bens siebter Lauf, mit Drehbuch statt Modell; Kern
   und Seite laufen echt. Jede abgenommene Bewegung hat eine Pruefung
   (ABNAHME, A1-A24). Faellt eine Bewegung weg, wird der Lauf ROT - so geht
   nichts Abgenommenes mehr still verloren. Die Liste steht auch im Vault
   ("Abnahmeliste Agent"). */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  const R = (o) => ({ nachricht_art: "antwort", frage_beantwortet: "ja", ...o });
  const SCHRITTE = [
    { du: "Ich möchte im Juli verreisen", roh: true, stand: R({ monat: 7 }) },
    { du: "am 4. Juli", roh: true, nurWenn: "Tag|Anreise", stand: R({ anreise: "2027-07-04" }) },
    { du: "14 Nächte", roh: true, nurWenn: "lange", stand: R({ naechte: 14 }) },
    { du: "wir sind 4 Erwachsene und 2 Kinder", roh: true, nurWenn: "mit|Wer|wie viele", stand: R({ erwachsene: 4, kinder: 2, personenGesamt: 6 }) },
    { du: "4 und 9", roh: true, nurWenn: "alt", stand: R({ kinderAlter: [4, 9] }) },
    { du: "Beides zeigen", roh: true, nurWenn: "Hotel", stand: R({ artEgal: true }) },
    { du: "eher kalt", roh: true, nurWenn: "warm|kalt|Ziel", stand: R({ richtung: "kalt" }) },
    { du: "bis 21 Grad", roh: true, nurWenn: "Grad|kühl", stand: R({ mindestGrad: 21 }) },
    { du: "Mit Flug", roh: true, nurWenn: "Flug", stand: R({ flug: true }) },
    { du: "Stuttgart", roh: true, nurWenn: "Flughafen", stand: R({ flugAb: "Stuttgart" }) },
    { du: "Economy", roh: true, nurWenn: "Klasse", stand: R({ flugKlasse: "economy" }), merke: "flug" },
    { du: "Bei beidem bleiben", nurWenn: "nur bei Hotels gibt", stand: R({ verpflegungEgal: true }) },
    { du: "5000 euro", roh: true, nurWenn: "Grenze|Preis", stand: R({ budgetGesamt: 5000 }), merke: "budget" },
    { du: "Ab 4,5", nurWenn: "Bewertungen|Mindestnote|Note", stand: R({ mindestbewertung: 4.5 }), merke: "note" },
    { du: "Bei 5.000 € bleiben", roh: true, nurWenn: "Wie möchtest du|würde eher", stand: R({ budgetGesamt: 5000 }) },
    { du: "Sauberkeit", roh: true, nurWenn: "achten|Aspekte", stand: R({ wuensche: ["sauberkeit"] }), merke: "sauberkeit" },
    { du: "Essen", roh: true, nurWenn: "noch etwas|neben|weitere", stand: R({ wuensche: ["sauberkeit", "essen"] }), merke: "essen" },
    { du: "Nein, das war's", roh: true, nurWenn: "noch etwas|neben|weitermachen|weitere", stand: R({ beratung: "auswahl" }) },
    { du: "Alles richtig, außer: Ziel", roh: true, nurWenn: "markiere", stand: R({}), merke: "korrektur" },
    { du: "alle so lassen, nur ohne Tirol", roh: true, nurWenn: "ändern", stand: R({ zieleAus: ["tirol"] }), merke: "ohne_tirol" },
    { du: "Alles richtig", roh: true, nurWenn: "markiere|Stimmt es so", stand: R({ beratung: "auswahl" }) },
    { du: "Ja, such sie raus", roh: true, nurWenn: "passt das|zusammen|zeigen", stand: R({}), merke: "rundgang" },
    // Schnellblick (12.12.2026): erst kurz bei allen nachsehen, beim zweiten Mal aus dem Wissen
    { du: "Welches ist am nächsten am Flughafen?", roh: true, stand: R({ nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" }), werkzeuge: { haus_details: { id: "__vorlage0" } }, text: "Am nächsten am Flughafen liegt das erste Haus.", merke: "flughafen" },
    { du: "Und welches war nochmal am nächsten am Flughafen?", roh: true, stand: R({ nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" }), werkzeuge: { haus_details: { id: "__vorlage0" } }, text: "Wie vorhin nachgesehen: das erste Haus.", merke: "flughafen2" },
  ];
  const nach = (e, m) => (e.schritte.find((s) => s.merke === m) || {}).neu || "";
  const ev = (e, name) => e.prot.filter((x) => x.ereignis === name);
  const alleZeilen = (e) => e.bloecke.flat();
  /* Die Abnahmeliste: jede Bewegung, die Ben will, mit ihrer Pruefung.
     Ergebnis je Punkt: true oder ein Satz, was fehlt. */
  const ABNAHME = (e) => {
    const rundIds = (ev(e, "rundgang_start").slice(-1)[0] || {}).ids || [];
    const stich = ev(e, "bewertungen_gelesen").filter((x) => x.wo === "stichprobe");
    return {
      "A1 Schritte sagen genau, was er tut": [
        !alleZeilen(e).some((z) => /^Suche: /.test(z)) || "noch 'Suche: ...'-Zeilen",
        alleZeilen(e).some((z) => /^Filter gesetzt: /.test(z)) || "keine Filter-Zeile",
        alleZeilen(e).some((z) => /^(Trefferliste durchgesehen|Geänderte Trefferliste durchgesehen|Trefferzahl geprüft): /.test(z)) || "keine Listen-Zeile",
        e.bloecke.every((b) => new Set(b).size === b.length) || "doppelte Zeile in einem Block",
      ],
      "A2 Regler: erst Knopf, dann Zielstelle angeklickt": [
        ev(e, "regler_gezogen").length > 0 || "kein Regler gezogen",
        ev(e, "regler_gezogen").every((x) => x.art === "klick" && x.klicks === 2) || "Regler nicht über Knopf und Zielstelle geklickt",
      ],
      "A3 Flug sichtbar eingestellt (nichts vorbelegt)": [
        (() => { const f = ev(e, "flug_in_maske").slice(-1)[0]; return !f || (f.gesetzt || []).length >= 3 || "nur " + JSON.stringify(f?.gesetzt); })(),
        e.flugStand?.ab === "STR" || "Flugstand ab=" + e.flugStand?.ab,
      ],
      /* A4 13.12.2026 auf Toms Wunsch: 2 statt 3 Saetze je Wunsch. A4 geaendert am 11.12.2026 abends auf Bens Wunsch: erst alle Wuensche klaeren, dann EINE Stichprobe fuer alle (vorher eine je Wunsch) */
      "A4 Eine Stichprobe nach der Wunschrunde für alle Wünsche: 3 Häuser, je bis 2 Sätze je Wunsch": [
        ev(e, "stichprobe_start").length === 1 || ev(e, "stichprobe_start").length + " Stichproben statt einer",
        (ev(e, "stichprobe_start")[0] || {}).aspekte >= 2 || "Stichprobe nicht für alle Wünsche",
        (() => { const w = ev(e, "wuensche_abgewunken")[0]; const s = ev(e, "stichprobe_start")[0]; return (w && s && s.t > w.t) || "Stichprobe vor dem Ende der Wunschrunde"; })(),
        stich.length >= 6 || "nur " + stich.length + " Hausbesuche in Stichproben",
        stich.every((x) => x.einzelne >= 1 && x.einzelne <= 2) || "Satzzahl: " + stich.map((x) => x.einzelne).join(","),
        !/Ein Gast schreibt|bei [A-ZÄÖÜ][^:]+: (sehr gut|gut|gemischt)/.test(nach(e, "sauberkeit") + nach(e, "essen")) || "bewertet einzelne Häuser im Chat",
      ],
      "A5 Kommentare durchgescrollt": [
        ev(e, "kommentare_durchgescrollt").length >= rundIds.length || `${ev(e, "kommentare_durchgescrollt").length} von ${rundIds.length} Häusern`,
      ],
      "A6 Hausbesuch nach festem Schema": [
        rundIds.length > 0 || "kein Rundgang",
        // 17.12.2026: Die Schrittzeile nennt jetzt Inhalte (Preis, Bewertungen) statt der Stationen; das Schema steht im Protokoll (haus_schema)
        ev(e, "haus_schema").filter((x) => { const g = (x.gesehen || []).join(", "); return /Bilder/.test(g) && /Lage|Größe/.test(g) && /Ausstattung/.test(g) && /Preis/.test(g) && /\d Bewertung/.test(g); }).length >= rundIds.length || "Schema fehlt: " + JSON.stringify(ev(e, "haus_schema").map((x) => x.gesehen)),
        alleZeilen(e).filter((x) => /^Hausseite geprüft: /.test(x)).length >= rundIds.length || "keine Inhaltszeile je Haus",
      ],
      "A12 Stichprobe: zwischen zwei Häusern über die Trefferliste": [
        ev(e, "stichprobe_ueber_liste").length >= 2 * ev(e, "stichprobe_start").length || `nur ${ev(e, "stichprobe_ueber_liste").length} Wege über die Liste bei ${ev(e, "stichprobe_start").length} Stichproben`,
      ],
      "A13 Hausbesuch: alle Wünsche in den Kommentaren": [
        (() => { const i = e.prot.findIndex((x) => x.ereignis === "rundgang_start"); const d = e.prot.slice(i).filter((x) => x.ereignis === "kommentare_durchgescrollt"); return d.some((x) => (x.themen || []).length >= 2) || "nur " + JSON.stringify(d.map((x) => x.themen)); })(),
        (() => { const i = e.prot.findIndex((x) => x.ereignis === "rundgang_start"); const d = e.prot.slice(i).filter((x) => x.ereignis === "kommentare_durchgescrollt"); return d.every((x) => x.karten >= 20) || "zu wenige Kommentare: " + d.map((x) => x.karten).join(","); })(),
      ],
      "A14 Jeder Scan beginnt oben": [
        ev(e, "scan_von_oben").length > 0 || "kein Scan protokolliert",
      ],
      "A15 Vor jeder Liste: ganz oben 2 Sekunden Pause": [
        ev(e, "pause_oben").length > 0 || "keine Pause oben",
      ],
      "A19 Bewertungen: Halte über die ganze Liste verteilt": [
        (() => { const d = ev(e, "kommentare_durchgescrollt").filter((x) => x.karten > 60 && (x.haltStellen || []).length >= 3); return (d.length && d.every((x) => Math.max(...x.haltStellen) > x.karten * 0.5)) || "Halte nur vorne: " + d.map((x) => `${Math.max(...(x.haltStellen || [0]))}/${x.karten}`).join(","); })(),
      ],
      "A20 Nach der Stichprobe: allgemeiner Eindruck, keine Häuser": [
        /grundlegendes Bild/.test(e.chat) || "kein Eindruck im Chat",
        (() => { const satz = (e.chat.split("\n").find((z) => /grundlegendes Bild/.test(z)) || ""); const namen = ev(e, "stichprobe_start").flatMap((x) => x.ids || []).map((id) => e.namen?.[id]).filter(Boolean); return !namen.some((n) => satz.includes(n)) || "nennt ein Haus"; })(),
      ],
      "A21 Mehr erfahren: Lage plus gelesene Aussagen je Wunsch": [
        (e.mehr || []).length > 0 || "keine Zusammenfassung",
        (e.mehr || []).every((t) => /Das Haus (liegt|ist)/.test(t) && /Bewertungen, die ich dazu gelesen habe/.test(t)) || "Schema fehlt: " + String((e.mehr || [])[0] || "").slice(0, 200),
      ],
      /* A25-A27 17.12.2026 (Toms Film-Rückmeldung zu v564) */
      "A25 Nach einem Bewertungs-Wunsch keine Trefferzahl-Prüfung": [
        !/Das ändert nichts an der Liste/.test(nach(e, "sauberkeit") + nach(e, "essen")) || "sagt nach Sauberkeit/Essen etwas zur Trefferzahl",
      ],
      "A26 Bewertungen: unten kurz gehalten": [
        ev(e, "bewertungen_unten_gehalten").length >= ev(e, "kommentare_durchgescrollt").length || `${ev(e, "bewertungen_unten_gehalten").length} Halte unten bei ${ev(e, "kommentare_durchgescrollt").length} Durchgängen`,
      ],
      "A27 Nachsehen aus der Auswahl: Vorschlagsansicht bleibt offen": [
        (() => { const i = e.prot.findIndex((x) => x.ereignis === "nachsehen_start" && x.schnell); if (i < 0) return "kein Schnellblick"; const j = e.prot.findIndex((x, k) => k > i && x.ereignis === "vorschlag_geklickt_agent"); return !e.prot.slice(i, j < 0 ? undefined : j).some((x) => x.ereignis === "vorschlagsansicht_zu" || x.ereignis === "vorschlaege_erneut_agent") || "schließt die Ansicht und öffnet sie neu"; })(),
      ],
      "A17 Stichprobe im Scrollen: anhalten, Haus öffnen, zurück an dieselbe Stelle, weiterscrollen": [
        (() => { const d = ev(e, "stichprobe_im_durchgang"); const st = ev(e, "stichprobe_start"); return d.filter((x) => x.bis !== "ende").length >= 3 * st.length || `nur ${d.length} Halte bei ${st.length} Stichproben`; })(),
        (() => { const d = ev(e, "stichprobe_im_durchgang"); for (let i = 1; i < d.length; i++) if (d[i].bis !== "ende" && d[i - 1].bis !== "ende" && d[i].scrollY + 5 < d[i - 1].scrollY) return "scrollt zurück statt weiter"; return true; })(),   // je Stichprobe: nach "ende" beginnt die naechste oben
        ev(e, "stichprobe_im_durchgang").some((x) => x.bis === "ende") || "Rest der Liste nicht gescrollt",
      ],
      "A18 Rundgang: alle Bewertungen des Hauses durchgescrollt (nicht nur 30)": [
        (() => { const i = e.prot.findIndex((x) => x.ereignis === "rundgang_start"); const d = e.prot.slice(i).filter((x) => x.ereignis === "kommentare_durchgescrollt"); return (d.length && d.every((x) => x.karten > 30)) || "nur " + d.map((x) => x.karten).join(","); })(),
      ],
      "A16 Hausseite: alle Kennzahlen unter dem Profil einzeln": [
        ev(e, "kennzahlen_gelesen").length > 0 || "keine Kennzahlen gelesen",
        ev(e, "kennzahlen_gelesen").every((x) => x.anzahl >= 3) || "nur einzelne Kennzahl",
      ],
      "A7 Korrektur: nachfragen statt löschen": [
        /Was soll ich bei „Ziel“ ändern\? Im Moment habe ich:/.test(e.chat) || "fragt nicht nach",
        !/wieder raus/.test(e.chat) || "löscht noch",
        (e.profil.zieleAus || []).includes("tirol") || "Ausschluss fehlt",
        e.profil.richtung === "kalt" || "Richtung verloren: " + e.profil.richtung,
      ],
      "A8 Keine Temperaturfrage nach der Vorlage": [
        !/Wie kalt darf es|Wie kühl höchstens/.test(nach(e, "rundgang")) || "fragt nach Grad",
      ],
      "A9 Agent und Seite zählen gleich": [
        ev(e, "zahl_abweichung").length === 0 || "Abweichung: " + JSON.stringify(ev(e, "zahl_abweichung")[0]),
      ],
      "A22 Bewegungsunschärfe beim schnellen Scrollen durch die Bewertungen (13.12.: nicht mehr bei den Häusern)": [
        ev(e, "bewegungsunschaerfe").some((x) => x.max >= 4) || "keine Unschärfe: " + JSON.stringify(ev(e, "bewegungsunschaerfe").slice(0, 3)),
      ],
      "A23 Ganze Liste nur bei der ersten Suche oder ab 40 % geänderter Häuser (auch vor der Vorlage; bis 13.12. ein Viertel), ohne feste Halte, sonst nur die Zahl": [
        ev(e, "liste_regel").some((x) => x.ganz === false) || "nie nur die Zahl gelesen",
        ev(e, "haus_ueberflogen").length === 0 || `${ev(e, "haus_ueberflogen").length} feste Halte in den Listendurchgaengen`,
        ev(e, "liste_regel").filter((x) => x.ganz && x.vorher != null && !x.stichprobe).every((x) => x.wechsel >= 0.40) || "Durchgang unter 40 %: " + JSON.stringify(ev(e, "liste_regel")),
        ev(e, "liste_regel").filter((x) => x.ganz === false && x.vorher != null).every((x) => x.wechsel < 0.40 || x.schonImZug) || "nur Zahl trotz großer Änderung",
        ev(e, "liste_regel").filter((x) => x.ganz === false && !x.wunschRunde && !x.vorlage).every((x) => x.satz || x.gleich) || "nur Zahl ohne Satz",
        // 17.12.2026: gleiche Zahl ohne eigenen Ausschluss -> kein Satz
        !/Das ändert nichts an der Liste: weiterhin [^.]*\.(?! In )/.test(e.chat) || "'Das ändert nichts' ohne Grund",
        /Das ändert nichts an der Liste|Jetzt noch \d+|Jetzt \d+ .* statt \d+/.test(e.chat) || "kein Satz zur neuen Zahl (z. B. nach 'ohne Tirol')",
      ],
      "A24 Schnellblick: über die Vorschlagsansicht von Haus zu Haus, Agent-Klicks getrennt, beim zweiten Mal aus dem Wissen": [
        ev(e, "nachsehen_start").some((x) => x.schnell && x.vergleich) || "kein Schnellblick: " + JSON.stringify(ev(e, "nachsehen_start")),
        ev(e, "vorschlag_geklickt_agent").length >= 1 || "keine Karte in der Ansicht angeklickt",
        (() => { const i = e.prot.findIndex((x) => x.ereignis === "nachsehen_start" && x.schnell); return i < 0 || !e.prot.slice(i).some((x) => ["vorschlag_geklickt", "vorschlaege_erneut"].includes(x.ereignis)) || "Agent-Klick als Klick der Person gezählt"; })(),
        ev(e, "nachsehen_aus_wissen").length >= 1 || "zweite Frage: wieder hingegangen",
      ],
      "A10 Tempo +15 %": [ Number(e.tempo) >= 0.69 || "Tempo " + e.tempo ],
      "A11 Vorschläge liegen vor": [ (e.vorlage || []).length >= 2 || "keine Vorlage" ],
    };
  };
  const SZENEN = {
    abnahme: { s: SCHRITTE, liste: ABNAHME,
      ok: (e) => Object.entries(ABNAHME(e)).flatMap(([k, l]) => l.filter((x) => x !== true).map((x) => `${k}: ${x}`)) },
  };
  const initDrehbuch = () => {
    let S = null;
    try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null"); } catch { S = null; }
    if (!S) return;
    const id = () => "call_" + Math.random().toString(36).slice(2, 10);
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: id(), type: "function", function: { name, arguments: JSON.stringify(args || {}) } }], verbrauch: null, dauer: null });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, st, pflicht) {
        await new Promise((f) => setTimeout(f, 60));
        try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null") || S; } catch { /* alt */ }
        let iu = -1;
        for (let i = nachrichten.length - 1; i >= 0; i--) if (nachrichten[i].role === "user") { iu = i; break; }
        const du = iu >= 0 ? String(nachrichten[iu].content || "") : "";
        const schritt = S.find((x) => x.du === du) || {};
        const gerufen = nachrichten.slice(iu + 1).filter((m) => m.role === "assistant" && m.tool_calls).flatMap((m) => m.tool_calls.map((t) => t.function.name));
        const ersetzeV = (args) => { const K = typeof Kern !== "undefined" ? Kern : null; const v = (K?.lauf?.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id)); return JSON.parse(JSON.stringify(args || {}).replace(/"__vorlage0"/g, JSON.stringify(v[0] || ""))); };
        const standArgs = schritt.roh ? { ...(schritt.stand || {}) } : { nachricht_art: "antwort", frage_beantwortet: "ja", ...(schritt.stand || {}) };
        if (typeof pflicht === "string" && pflicht) return ruf(pflicht, pflicht === "stand_merken" ? standArgs : ersetzeV((schritt.werkzeuge || {})[pflicht] || {}));
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", standArgs);
        // "__vorlage0": das erste vorgelegte Haus (die echte id kennt das Skript vorher nicht)
        for (const [name, args] of Object.entries(schritt.werkzeuge || {})) if (!gerufen.includes(name)) return ruf(name, ersetzeV(args));
        let text = schritt.text || null;
        if (!text) {
          const lt = [...nachrichten].reverse().find((m) => m.role === "tool");
          let als = "";
          try { als = JSON.parse(lt?.content || "{}").alsNaechstes || ""; } catch { als = ""; }
          const m = String(als).match(/So wuerde der Chat sie stellen: "(.*?)" Du darfst/);
          text = m ? m[1] : "Alles klar.";
        }
        return { text, chips: [], tool_calls: [], verbrauch: null, dauer: null };
      },
      // Auswahl-Lesung (08.12.2026): das Modell liest wie der Kern; die echte Lesung misst auswahl-satztest.cjs
      async nachlesen(k) { const s = S.find((x) => x.du === k.antwort); if (k?.thema === "auswahl") return s?.auswahl !== undefined ? s.auswahl : (k.gegenprobe ? { wahl: k.gegenprobe } : null); return (localStorage.getItem("__drehbuchZweit") && s?.zweit) || null; },
      async text() { return { text: "", chips: [], verbrauch: null }; },
    };
  };
  const namen = Object.keys(SZENEN);
  const browser = page.context().browser();
  const aus = {};
  const einer = async (name) => {
    const sz = SZENEN[name];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage(); const fehler = [];
    pg.on("pageerror", (e) => fehler.push(e.message.slice(0, 120)));
    await ctx.addInitScript(initDrehbuch);
    // Fuer den Film: der Willkommensschirm der Studie liegt sonst nach jedem Seitenwechsel ueber allem
    await ctx.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".einstieg{display:none!important}"; document.head.appendChild(s); document.body.classList.remove("startschirm-offen"); }); });
    const weg = () => pg.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
    const ruhe = async () => { let r = 0; for (let i = 0; i < 720; i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 6) return true; } return false; };
    const skript = sz.s.map((x) => ({ ...x }));
    const speichern = () => pg.evaluate((s) => { localStorage.setItem("__drehbuchSkript", JSON.stringify(s.list)); localStorage.setItem("__drehbuchZweit", s.zweit ? "1" : ""); }, { list: skript, zweit: !!sz.mitZweit });
    let haengt = false;
    const schritte = [];
    try {
      await pg.goto(BASIS + "index.html?zugang=" + ARM);
      await pg.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
      await speichern();
      if (sz.filter) await pg.evaluate((f) => sessionStorage.setItem("voyara_filter", JSON.stringify(f)), sz.filter);
      await pg.goto(BASIS + "index.html?zugang=" + ARM + "&t=2"); await pg.waitForTimeout(1300); await weg(); await ruhe();
      for (const schritt of skript) {
        if (schritt.nurWenn) {
          const letzte = await pg.evaluate(() => { const v = (Kern.lauf.verlauf || []).filter((n) => n.rolle === "bot"); return v.length ? String(v[v.length - 1].text || "") : ""; }).catch(() => "");
          if (!new RegExp(schritt.nurWenn, "i").test(letzte)) continue;
        }
        if (schritt.chip != null) {
          const c = await pg.evaluate(() => Kern.lauf.chips || []);
          schritt.du = c[schritt.chip] || "Ja"; await speichern();
        }
        // Freigabe wie im echten Durchlauf (dort stieg sie auf der Hausseite durch "buchen")
        if (schritt.freigabe) await pg.evaluate((f) => { Kern.lauf.freigabe = f; Kern.sichern(); }, schritt.freigabe).catch(() => {});
        const vorher = await pg.evaluate(() => (Kern.lauf.verlauf || []).length).catch(() => 0);
        const protVorher = await pg.evaluate(() => (Kern.lauf.protokoll || []).length).catch(() => 0);
        const t0 = Date.now();
        if (schritt.klick) {
          // Ein Klick der Person statt einer Nachricht (z. B. eine Flugkarte)
          try { await pg.locator(schritt.klick).first().click({ timeout: 5000 }); } catch { /* nicht da */ }
        } else {
          try { await pg.evaluate((t) => { Kern.eingabe(t); return true; }, schritt.du); } catch { /* Seitenwechsel */ }
        }
        await pg.waitForTimeout(400); if (!(await ruhe())) haengt = "bei: " + schritt.du; await weg();
        const z = await pg.evaluate((v) => ({ monat: Kern.lauf.profil?.monat ?? null, neu: (Kern.lauf.verlauf || []).slice(v).filter((n) => n.rolle === "bot").map((n) => n.text).join(" | ") }), vorher).catch(() => ({}));
        const ereig = await pg.evaluate((v) => (Kern.lauf.protokoll || []).slice(v).map((x) => x.ereignis).filter((x) => !["phase", "verlauf_geflickt", "schritte_abgelegt"].includes(x)).join(","), protVorher).catch(() => "");
        schritte.push({ du: schritt.du, merke: schritt.merke, ms: Date.now() - t0, ereig, ...z });
      }
      const e = await pg.evaluate(() => ({ profil: Kern.lauf.profil, url: location.pathname,
        seiteFilter: typeof state !== "undefined" ? { kat: [...(state.categories || [])], typ: state.type, sterne: [...(state.stars || [])], boards: [...(state.boards || [])], amen: [...(state.amenities || [])], minRating: state.minRating, maxBeach: state.maxBeach, gesamtMax: state.gesamtMax, priceMax: state.priceMax,
          regler: (() => { const r = document.getElementById("fGesamt"); return r ? { min: r.min, max: r.max, wert: r.value } : null; })(), karten: document.querySelectorAll(".result-card").length } : {},
        nichtGesetzt: Kern.lauf.nichtGesetzt || null,
        ereignisse: (Kern.lauf.protokoll || []).map((x) => x.ereignis),
        phasen: (Kern.lauf.protokoll || []).filter((x) => x.ereignis === "phase").map((x) => x.text),
        werkzeugEnde: (Kern.lauf.gespraech || []).slice(-14).map((n) => `${n.role}: ${n.tool_calls ? n.tool_calls.map((t) => t.function.name + " " + t.function.arguments).join(";") : String(n.content || "").slice(0, 220)}`),
        vorlage: Kern.lauf.letzteVorlage || null,
        auswahlen: (Kern.lauf.auswahlen || []).map((a) => `${a.typ}:${(a.ids || []).length}`),
        umAnzahl: (() => { const pr = Kern.lauf.protokoll || []; const i = pr.map((x) => x.ereignis).lastIndexOf("anzahl_gewaehlt"); return i < 0 ? [] : pr.slice(i, i + 14).map((x) => JSON.stringify(x).slice(0, 260)); })(),
        // Zeitstempel ab der letzten Suche vor dem Rundgang - zum Messen der Zugdauer
        zeiten: (() => { const pr = Kern.lauf.protokoll || []; const i = pr.map((x) => x.ereignis).lastIndexOf("rundgang_start"); if (i < 0) return []; let j = i; while (j > 0 && pr[j].ereignis !== "zugdauer") j--; const t0 = pr[j]?.t || pr[i].t; return pr.slice(j + 1).filter((x) => ["phase", "rundgang_start", "rundgang_ueber_liste", "rundgang_fertig", "suche", "bewertungen_gelesen", "zugdauer", "haus_ueberflogen"].includes(x.ereignis)).slice(0, 40).map((x) => `${((x.t - t0) / 1000).toFixed(1)}s ${x.ereignis} ${x.text || x.naechstes || x.ms || ""}`); })(),
        dauer: (Kern.lauf.protokoll || []).filter((x) => x.ereignis === "zugdauer").map((x) => [x.ms, x.text]),
        chat: (Kern.lauf.verlauf || []).filter((n) => n.rolle !== "schritte").map((n) => `${n.rolle === "user" ? "DU" : "AGENT"}: ${String(n.text || "")}`).join("\n"),
        prot: (Kern.lauf.protokoll || []).filter((x) => x.ereignis !== "verlauf_geflickt"),
        bloecke: (Kern.lauf.verlauf || []).filter((n) => n.rolle === "schritte").map((n) => (n.schritte || []).map((s) => s.text)),
        tempo: typeof STELLSCHRAUBEN !== "undefined" ? STELLSCHRAUBEN.tempo : null,
        nachrichten: (Kern.lauf.verlauf || []).filter((n) => n.rolle === "user" || n.rolle === "bot").map((n) => ({ rolle: n.rolle, text: String(n.text || "").slice(0, 200), zeit: n.zeit || null })),
        flugStand: typeof Flug !== "undefined" ? Flug.get() : null,
        namen: Object.fromEntries((Kern.lauf.protokoll || []).filter((x) => x.ereignis === "stichprobe_start").flatMap((x) => x.ids || []).map((id) => [id, getItemById(id)?.name || id])),
        mehr: (Kern.lauf.letzteVorlage || []).slice(0, 3).map((x, i) => { const id = typeof x === "string" ? x : x?.id; try { return Werkzeugkasten.hausSchema(getItemById(id), Kern.lauf.profil || {}, i, Kern.lauf) || ""; } catch (f) { return "Fehler " + f.message; } }) }));
      e.schritte = schritte;
      const verstoss = sz.ok(e).filter((x) => x !== true);
      if (/undefined|\bNaN\b|\[object/.test(e.chat)) verstoss.push("undefined im Chat");
      if (haengt) verstoss.push("haengt " + haengt); if (fehler.length) verstoss.push("Skriptfehler: " + fehler[0]);
      aus[name] = { film: { prot: e.prot.filter((x) => ["phase", "suche", "regler_gezogen", "flug_in_maske", "stichprobe_start", "bewertungen_gelesen", "kommentare_durchgescrollt", "rundgang_start", "korrektur_gefragt", "vorschlagsansicht", "sammel_gezeigt", "scan_von_oben", "stichprobe_ueber_liste", "rundgang_ueber_liste", "pause_oben", "kennzahlen_gelesen", "stichprobe_im_durchgang", "wuensche_abgewunken", "liste_regel", "nachsehen_start", "vorschlag_geklickt_agent", "nachsehen_aus_wissen", "rahmen_zurueck", "selbst_geoeffnet", "filter_fremd_geaendert", "vorschlaege_erneut", "vorschlaege_erneut_agent", "bewertungen_unten_gehalten", "vorschlagsansicht_zu"].includes(x.ereignis)), nachrichten: e.nachrichten }, abnahme: sz.liste ? sz.liste(e) : null, bloecke: e.bloecke, verstoss, werkzeugEnde: e.werkzeugEnde, vorlage: e.vorlage, zeiten: e.zeiten, seite: e.seiteFilter, nichtGesetzt: e.nichtGesetzt, chat: e.chat, auswahlen: e.auswahlen, umAnzahl: e.umAnzahl, schritte: schritte.map((s) => `${(s.ms / 1000).toFixed(1)}s ${s.du} -> ${String(s.neu || "").slice(0, 160)}  [${String(s.ereig || "").slice(0, 300)}]`), dauer: e.dauer, mehr: e.mehr };
    } catch (e) { aus[name] = { verstoss: ["Abbruch " + e.message.slice(0, 160)] }; }
    await ctx.close();
  };
  await Promise.all(namen.map(einer));
  const schlecht = namen.filter((n) => aus[n].verstoss.length);
  return JSON.stringify({ film: Object.fromEntries(namen.map((n) => [n, aus[n].film])), abnahme: Object.fromEntries(namen.map((n) => [n, aus[n].abnahme])), bloecke: Object.fromEntries(namen.map((n) => [n, aus[n].bloecke])), arm: ARM, gesamt: namen.length, gut: namen.length - schlecht.length, schlecht: schlecht.map((n) => ({ n, ...aus[n] })), alle: Object.fromEntries(namen.map((n) => [n, aus[n].schritte])), diag: Object.fromEntries(namen.map((n) => [n, { seite: aus[n].seite, nichtGesetzt: aus[n].nichtGesetzt, zeiten: aus[n].zeiten, chat: aus[n].chat, mehr: aus[n].mehr }])) }, null, 1);
}
