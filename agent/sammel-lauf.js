/* Sammelfrage-Lauf (25.11.2026) - ganze Gespraeche bis zur Sammelfrage, ohne
   Modell. Aufruf: node agent/unsichtbar.cjs agent/sammel-lauf.js [arm]
   Schritte: du = Nachricht, stand = was das Modell meldet, tu = Klick. */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  const V = (o) => ({ frage_beantwortet: "ja", ...o });
  const ALLES = (anders = {}) => [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) },
    { du: anders.wer || "wir sind 2 erwachsene", stand: V(anders.werStand || { erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "nach Mallorca", stand: V({ ziel: "mallorca" }) },
    { du: "Nur die Unterkunft", stand: V({ flug: false }) }, { du: "Halbpension", stand: V({ verpflegung: "halb" }) }, { du: "bis 220 euro pro nacht", stand: V({ maxPreis: 220 }) }, { du: "Für alle zusammen", stand: V({ maxPreis: 220 }) }, { du: "Egal", stand: V({ bewertungEgal: true }) },
    { du: "am 7. Juli", stand: V({ anreise: "2027-07-07" }) }, { du: "ist mir alles gleich wichtig", stand: V({}) }];
  const hak = (nicht) => `(() => { document.querySelectorAll("#agentMessages .sammel:not(.fertig) input").forEach((k) => { if (!${JSON.stringify(nicht)}.includes(k.value)) k.click(); }); document.querySelector("#agentMessages .sammel:not(.fertig) button").click(); })()`;
  const WEITER = `document.querySelector("#agentMessages .sammel:not(.fertig) button").click()`;
  const NACHLADEN = "location.reload()";
  const SZENEN = {
    alles_richtig: { s: [...ALLES(), { tu: hak([]), du: "Alles richtig", stand: V({}) }],
      ok: (p, c, l) => [/markiere, was ich richtig/.test(c) || "keine Sammelfrage", l.sammelBestaetigt?.Ziel === "Mallorca" || "nicht bestaetigt", (c.match(/markiere, was ich/g) || []).length === 1 || "mehrfach gefragt", /passt das, oder möchtest du mehr vergleichen|nur \d+ Hotels|bleiben/.test(c.split("Alles richtig")[1] || "") || "geht nicht weiter", p.zielId === "mallorca" && p.maxPreis === 220 || "Stand veraendert"] },
    ziel_falsch: { s: [...ALLES(), { tu: hak(["Ziel"]), du: "Alles richtig, außer: Ziel", stand: V({ ziel: "mallorca" }) }, { du: "nach Kreta", stand: V({ ziel: "kreta" }) }],
      // 10.12.2026 (Ben, siebter Lauf): nachfragen statt loeschen - der Stand bleibt, der Kern fragt, was sich aendern soll
      ok: (p, c) => [/Was soll ich bei „Ziel“ ändern\? Im Moment habe ich: Mallorca/.test(c) || "fragt nicht nach", !/wieder raus/.test(c) || "loescht noch", p.zielId === "kreta" || "Ziel " + p.zielId, p.maxPreis === 220 && p.naechte === 10 && p.erwachsene === 2 || "anderes verloren"] },
    reisende_falsch: { s: [...ALLES({ wer: "ich und meine zwei mädels", werStand: { erwachsene: 1, kinder: 0, personenGesamt: 3 } }), { tu: hak(["Wer"]), du: "Alles richtig, außer: Reisende", stand: V({ erwachsene: 3 }) }, { du: "3 Erwachsene", stand: V({ erwachsene: 3, kinder: 0 }) }],
      ok: (p, c) => [/Was soll ich bei „Reisende“ ändern\?/.test(c) || "fragt nicht nach", p.erwachsene === 3 && p.kinder === 0 || `Reisende ${p.erwachsene}/${p.kinder}`, p.zielId === "mallorca" || "Ziel verloren"] },
    zwei_falsch: { s: [...ALLES(), { tu: hak(["Essen", "Dauer"]), du: "Alles richtig, außer: Dauer, Verpflegung", stand: V({}) }, { du: "7 Nächte", stand: V({ naechte: 7 }) }, { du: "All Inclusive", stand: V({ verpflegung: "ai" }) }],
      ok: (p, c) => [p.naechte === 7 || "Naechte " + p.naechte, p.verpflegung === "ai" || "Essen " + p.verpflegung, p.zielId === "mallorca" || "Ziel verloren"] },
    nichts_markiert: { s: [...ALLES(), { tu: WEITER, du: null }, { du: "Doch, alles richtig", stand: V({}) }],
      ok: (p, c, l) => [/Stimmt wirklich nichts davon/.test(c) || "fragt nicht nach", p.zielId === "mallorca" && p.maxPreis === 220 || "Stand geloescht", !l.sammelOffen || "bleibt offen"] },
    getippt_ja: { s: [...ALLES(), { du: "ja passt", stand: V({}) }], ok: (p, c, l) => [!l.sammelOffen || "bleibt offen", p.zielId === "mallorca" || "Ziel weg", (c.match(/markiere, was ich/g) || []).length === 1 || "mehrfach gefragt"] },
    getippt_korrektur: { s: [...ALLES(), { du: "der Preis stimmt nicht, eher 180 pro Nacht", stand: V({ maxPreis: 180, selbst_genannt: ["maxPreis"] }) }], ok: (p, c, l) => [p.maxPreis === 180 || "Preis " + p.maxPreis, p.zielId === "mallorca" || "Ziel weg"] },
    nachladen: { s: [...ALLES(), { tu: NACHLADEN, du: null }, { tu: hak([]), du: "Alles richtig", stand: V({}) }], ok: (p, c, l) => [l.sammelBestaetigt?.Ziel === "Mallorca" || "nach Neuladen nicht klickbar", p.zielId === "mallorca" || "Ziel weg"] },
    nur_gefragt_kreta: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "wir sind 2 erwachsene", stand: V({ erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "was wäre denn mit Kreta?", stand: V({ ziel: "kreta" }), werkzeuge: { suchen: { ziel: "kreta" } } }, { du: "Ja", stand: V({}) }],
      ok: (p, c) => [/richtig verstanden: Du möchtest nach Kreta/.test(c) || "fragt nicht nach", p.zielId === "kreta" || "nach Ja: " + p.zielId] },
    nur_gefragt_nein: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "wir sind 2 erwachsene", stand: V({ erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "was wäre denn mit Kreta?", stand: V({ ziel: "kreta" }), werkzeuge: { suchen: { ziel: "kreta" } } }, { du: "Nein: lieber Sardinien", stand: V({ ziel: "sardinien" }) }],
      ok: (p, c) => [p.zielId === "sardinien" || "Ziel " + p.zielId] },
    zwei_lesungen_verschieden: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "meine kleinen Süßen sind ja gar nicht mehr 17 und 19, sondern mittlerweile 23 und 25", stand: V({ erwachsene: 2, kinder: 2, kinderAlter: [17, 19] }), zweit: { erwachsene: 2, kinder: 0, unklar: false } }, { du: "2 Erwachsene und keine Kinder", stand: V({ erwachsene: 4 }) }],
      // 06.12.2026: beide Lesungen stehen zur Wahl (vorher Ja/Nein auf die zweite); das Modell meldet beim Klick Unsinn (4), der Knopf gilt
      ok: (p, c) => [/Da bin ich nicht sicher: Seid ihr 2 Erwachsene und 2 Kinder, oder 2 Erwachsene und keine Kinder\?/.test(c) || "fragt nicht nach", p.erwachsene === 2 && p.kinder === 0 || `Reisende ${p.erwachsene}/${p.kinder}`] },
    /* v612 (01.01.2027): Toms Lauf mit v611 - dieselben falschen ersten Lesungen */
    lauf611_pfingsten: { s: [{ du: "gerne über pfingsten", stand: V({ monat: 5 }) }, { du: "am freitag", stand: V({ anreise: "2027-05-14" }) }, { du: "11 nächte", stand: V({ naechte: 11 }) }, { du: "wir sind 4 erwachsene", stand: V({ erwachsene: 4, kinder: 0 }) }, { du: "hotel", stand: V({ typ: "hotel" }) }, { du: "eher kalt", stand: V({ richtung: "kalt" }) },
        { du: "bis 15 würde ich sagen", stand: V({ mindestGrad: 0 }), zweit: { grad: 15 } }, { du: "15 grad", stand: V({ hoechstensGrad: 15 }), zweit: { grad: 15 } }],
      ok: (p, c) => [/Wollt ihr am Freitag, 14\. Mai, oder am Samstag, 15\. Mai, anreisen\?/.test(c) || "Pfingstfrage fehlt", (c.match(/Anreisetag|Wollt ihr am Freitag/g) || []).length <= 1 || "zweimal nach dem Tag", /05-14$/.test(p.anreise || p.von || "") || "Anreise " + p.anreise, p.mindestGrad === 15 || "Grad " + p.mindestGrad] },
    lauf611_billigstes: { s: [...ALLES().slice(0, 8), { du: "das billigste für uns", stand: V({ preisEgal: true }), zweit: { art: "guenstig", betrag: null, fuer: "unklar" } }, { du: "So günstig wie möglich", stand: V({ preisGuenstig: true }), zweit: { art: "guenstig", betrag: null, fuer: "unklar" } }],
      ok: (p, c) => [/Kurz zur Sicherheit: Der Preis ist dir egal oder so günstig wie möglich\?/.test(c) || "fragt nicht nach", p.preisGuenstig === true || "nicht gemerkt", !p.maxPreis || "Preis " + p.maxPreis] },
    // Kontrolllesung (01.01.2027): falsch gelesen, was gar nicht gefragt war
    kontrolle_nebenbei: { s: [...ALLES().slice(0, 8), { du: "bis 150 pro Nacht für uns zusammen, und doch lieber Halbpension", stand: V({ maxPreis: 150, verpflegung: "voll" }), kontrolle: { preis: { betrag: 150, fuer: "nacht", art: "grenze" }, verpflegung: { verpflegung: "halb" } } }, { du: "Halbpension", stand: V({ verpflegung: "halb" }) }],
      ok: (p, c) => [/Kurz zur Sicherheit: Vollpension oder Halbpension\?/.test(c) || "fragt nicht nach", p.verpflegung === "halb" || "Essen " + p.verpflegung, p.maxPreis === 150 || "Preis " + p.maxPreis] },
    kontrolle_uebersehen: { s: [...ALLES().slice(0, 8), { du: "bis 150 pro Nacht, und ab Stuttgart bitte", stand: V({ maxPreis: 150 }) }, { du: "Für alle zusammen", stand: V({}), rest: "Stuttgart", kontrolle: { flugAb: { orte: ["Stuttgart"], egal: false } } }, { du: "Ja", stand: V({ bestaetigt: true }) }],
      // Erst kommt die Preisfrage, die Rueckfrage zum Flughafen wartet und geht nicht verloren
      ok: (p, c) => [/Stuttgart/.test(c.split("ab Stuttgart bitte")[1] || "") || "geht still unter", p.maxPreis === 150 || "Preis " + p.maxPreis, /^Stuttgart/.test(p.flugAb || "") || "Flughafen " + p.flugAb] },
    kontrolle_gleich: { s: [...ALLES().slice(0, 8), { du: "bis 150 pro Nacht für uns zusammen, mit Halbpension", stand: V({ maxPreis: 150, verpflegung: "halb" }), kontrolle: { preis: { betrag: 150, fuer: "nacht", art: "grenze" }, verpflegung: { verpflegung: "halb" } } }],
      ok: (p, c) => [!/Kurz zur Sicherheit|richtig verstanden: (Halb|bis)/.test(c) || "fragt unnoetig", p.verpflegung === "halb" || "Essen", p.maxPreis === 150 || "Preis"] },
    billigstes_sofort: { s: [...ALLES().slice(0, 8), { du: "das billigste für uns", stand: V({ preisGuenstig: true }), zweit: { art: "guenstig", betrag: null, fuer: "unklar" } }],
      ok: (p, c) => [p.preisGuenstig === true || "nicht gemerkt", /zuerst unter den günstigsten Häusern/.test(c) || "sagt es nicht", !/Was heißt|Kurz zur Sicherheit/.test(c) || "fragt unnoetig"] },
    // Einordnung (02.01.2027, Tom): Erzaehltes wird nie direkt eingestellt, der Agent fragt
    einordnung_ja: { s: [...ALLES().slice(0, 8), { du: "bis 150 pro Nacht für uns zusammen, letztes Mal hatten wir Vollpension", stand: V({ maxPreis: 150, verpflegung: "voll" }), ordnung: { preis: "wunsch", verpflegung: "frueher" }, kontrolle: { preis: { betrag: 150, fuer: "nacht", art: "grenze" } } }, { du: "Ja", stand: V({ bestaetigt: true }) }],
      ok: (p, c) => [/auch für deine Reise: Vollpension\?/.test(c) || "fragt nicht nach", p.verpflegung === "voll" || "nach Ja: " + p.verpflegung, p.maxPreis === 150 || "Preis " + p.maxPreis] },
    einordnung_offen: { s: [...ALLES().slice(0, 8), { du: "bis 150 pro Nacht für uns zusammen, letztes Mal hatten wir Vollpension", stand: V({ maxPreis: 150, verpflegung: "voll" }), ordnung: { preis: "wunsch", verpflegung: "frueher" }, kontrolle: { preis: { betrag: 150, fuer: "nacht", art: "grenze" } } }],
      ok: (p, c) => [/auch für deine Reise: Vollpension\?/.test(c) || "fragt nicht nach", p.verpflegung !== "voll" || "still eingestellt", p.maxPreis === 150 || "Preis " + p.maxPreis] },
    // Zwei Fragen in einer (02.01.2027, Tom): Monat mit Tag, Dauer mit Reisenden
    buendel_alles: { s: [{ du: "ein Hotel am Meer", stand: V({ typ: "hotel" }) }, { du: "am 12. Juli", stand: V({ monat: 7, anreise: "2027-07-12" }) }, { du: "10 Nächte, 2 Erwachsene und keine Kinder", stand: V({ naechte: 10, erwachsene: 2, kinder: 0 }) }],
      ok: (p, c) => [/Wann soll es losgehen, und hast du schon einen genauen Tag im Kopf\?/.test(c) || "Zeitfrage fehlt", /Wie lange soll die Reise werden, und wer reist mit\?/.test(c) || "Dauerfrage fehlt", !/Weißt du im Juli|Wer reist mit\?|Sind Kinder/.test(c) || "fragt doppelt", /07-12$/.test(p.anreise || "") || "Anreise " + p.anreise, p.naechte === 10 && p.erwachsene === 2 && p.kinder === 0 || `Stand ${p.naechte}/${p.erwachsene}/${p.kinder}`] },
    buendel_nur_monat: { s: [{ du: "ein Hotel am Meer", stand: V({ typ: "hotel" }) }, { du: "im Juli", stand: V({ monat: 7 }) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "2 Erwachsene, keine Kinder", stand: V({ erwachsene: 2, kinder: 0 }) }],
      ok: (p, c) => [!/Weißt du im Juli/.test(c) || "fragt den Tag noch einmal", /flexibel im Juli/.test(c) || "sagt flexibel nicht", /DU: 10 Nächte\nAGENT: [^\n]*Wer reist mit\?/.test(c) || "fragt die Reisenden nicht nach", p.naechte === 10 && p.erwachsene === 2 || "Stand"] },
    buendel_nur_reisende: { s: [{ du: "ein Hotel am Meer", stand: V({ typ: "hotel" }) }, { du: "im Juli", stand: V({ monat: 7 }) }, { du: "2 Erwachsene, keine Kinder", stand: V({ erwachsene: 2, kinder: 0 }) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }],
      ok: (p, c) => [/keine Kinder\nAGENT: [^\n]*(wie viele Nächte|Wie lange)[^\n]*\?/.test(c) || "fragt die Dauer nicht nach", p.naechte === 10 && p.erwachsene === 2 || `Stand ${p.naechte}/${p.erwachsene}`] },
    buendel_nackte_zahl: { s: [{ du: "ein Hotel am Meer", stand: V({ typ: "hotel" }) }, { du: "im Juli", stand: V({ monat: 7 }) }, { du: "4", stand: V({ naechte: 4 }) }, { du: "4 Personen", stand: V({ personenGesamt: 4 }) }],
      ok: (p, c) => [/Kurz zur Sicherheit: 4 Nächte oder 4 Personen\?/.test(c) || "fragt nicht nach", !p.naechte || "Nächte still gesetzt " + p.naechte, p.personen === 4 || "Personen " + p.personen] },
    buendel_zwei_zahlen: { s: [{ du: "ein Hotel am Meer", stand: V({ typ: "hotel" }) }, { du: "im Juli", stand: V({ monat: 7 }) }, { du: "10 und 2", stand: V({ erwachsene: 10, kinder: 2 }) }, { du: "Ja", stand: V({ bestaetigt: true }) }],
      ok: (p, c) => [/richtig verstanden: 10 Nächte und 2 Personen\?/.test(c) || "fragt nicht nach", p.naechte === 10 && p.personen === 2 || `Stand ${p.naechte}/${p.personen}`] },
    buendel_ende_monat: { s: [{ du: "ein Hotel am Meer", stand: V({ typ: "hotel" }) }, { du: "Ende Juli", stand: V({ monat: 7 }) }],
      ok: (p, c) => [/genauen Anreisetag|An welchem Tag/.test(c) || "fragt den Tag nicht nach"] },
    zwei_lesungen_unklar: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "mit unserer Bande", stand: V({ erwachsene: 2, kinder: 2 }), zweit: { erwachsene: null, kinder: null, unklar: true } }, { du: "2 Erwachsene und 1 Kind, sie ist 6", stand: V({ erwachsene: 2, kinder: 1, kinderAlter: [6] }), zweit: { erwachsene: 2, kinder: 1, unklar: false } }],
      ok: (p, c) => [p.erwachsene === 2 && p.kinder === 1 || `Reisende ${p.erwachsene}/${p.kinder}`, /[Ww]ie viele|[Ww]er reist|insgesamt/.test(c.split("Bande")[1] || "") || "fragt nicht neu"] },
    zwei_lesungen_gleich: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "ich und meine Mutter", stand: V({ erwachsene: 2, kinder: 0 }), zweit: { erwachsene: 2, kinder: 0, unklar: false } }],
      ok: (p, c) => [p.erwachsene === 2 && p.kinder === 0 || "Reisende", !/richtig verstanden/.test(c) || "fragt unnoetig"] },
    zweite_haengt: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "ich und meine Mutter", stand: V({ erwachsene: 2, kinder: 0 }), zweit: "haengt" }],
      ok: (p) => [p.erwachsene === 2 && p.kinder === 0 || "Reisende"] },
    dauer_verschieden: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "zwei Wochen, minus die zwei Tage für die Anreise", stand: V({ naechte: 14 }), zweit: { naechte: 12, unklar: false } }, { du: "Ja", stand: V({ naechte: 14 }) }, { du: "12 Nächte", stand: V({ naechte: 12 }) }],
      ok: (p, c) => [/Kurz zur Sicherheit: 14 Nächte oder 12 Nächte\?/.test(c) || "fragt nicht nach", /DU: Ja\nAGENT: [^\n]*Meinst du 14 oder 12 Nächte\?/.test(c) || "fragt nach dem Ja nicht noch einmal", !/14 Nächte merke/.test(c) || "nimmt nach dem Ja 14", p.naechte === 12 || "Naechte " + p.naechte] },
    dauer_zweimal_ja: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "zwei Wochen, minus die zwei Tage für die Anreise", stand: V({ naechte: 14 }), zweit: { naechte: 12, unklar: false } }, { du: "ja genau", stand: V({ naechte: 14 }), zweit: { naechte: 14, unklar: false } }, { du: "Ja", stand: V({ naechte: 14 }) }],
      ok: (p, c) => [/Meinst du 14 oder 12 Nächte\?/.test(c) || "fragt nicht noch einmal", p.naechte == null || "Naechte " + p.naechte] },
    dauer_ersatz: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "Montag bis Freitag derselben Woche ungefähr, denke ich", stand: { frage_beantwortet: "nein" }, zweit: { naechte: 4, unklar: false } }],
      ok: (p, c) => [p.naechte === 4 || "Naechte " + p.naechte, !/Wie lange/.test(c.split("derselben Woche")[1] || "") || "fragt noch einmal"] },
    zeit_verschieden_nein: { s: [{ du: "wie immer im Juni, nein, diesmal im September", stand: V({ monat: 6 }), zweit: { monat: 9, unklar: false } }, { du: "Nein: Oktober", stand: V({ monat: 10 }), zweit: { monat: 10, unklar: false } }],
      ok: (p, c) => [/richtig verstanden: September/.test(c) || "fragt nicht nach", p.monat === 10 || "Monat " + p.monat] },
    preis_verschieden: { s: [...ALLES().slice(0, 8), { du: "pack auf 160 noch einen Zwanziger drauf", stand: V({ maxPreis: 20 }), zweit: { betrag: 180, fuer: "nacht" } }, { du: "Ja", stand: V({}) }],
      ok: (p, c) => [/180/.test(c) || "fragt nicht nach", p.maxPreis === 180 || "Preis " + p.maxPreis] },
    unklar_nur_einmal: { s: [{ du: "irgendwann zwischen Mai und Juli", stand: V({ monat: 5 }), zweit: { monat: null, unklar: true } }, { du: "na dann irgendwie Mai rum, schätze ich", stand: V({ monat: 5 }), zweit: { monat: null, unklar: true } }],
      ok: (p, c) => [p.monat === 5 || "Monat " + p.monat + " - Schleife"] },
    ort_mit_fragezeichen: { s: [...ALLES().slice(0, 5), { du: "habt ihr auch was in Kapstadt?", stand: V({ ziel: "kapstadt" }) }, { du: "Nein: Sardinien", stand: V({ ziel: "sardinien" }) }],
      ok: (p, c) => [/Du möchtest nach Kapstadt/.test(c) || "fragt nicht nach", p.zielId === "sardinien" || "Ziel " + p.zielId] },
    ort_mit_anhaengsel: { s: [...ALLES().slice(0, 5), { du: "wir wollen nach Kreta, geht das?", stand: V({ ziel: "kreta" }) }], ok: (p, c) => [p.zielId === "kreta" || "Ziel " + p.zielId] },
    nein_prefill: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "wir sind 2 erwachsene", stand: V({ erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "in die Stadt, die niemals schläft", stand: { frage_beantwortet: "nein_klaert_noch", ziel: "newyork" } },
        { tu: `[...document.querySelectorAll("#agentSuggestions .chip")].find((x) => /^Nein/.test(x.textContent)).click()`, du: null, pruef: `document.getElementById("agentInput").value` }, { du: "Nein: Barcelona", stand: V({ ziel: "barcelona" }) }],
      ok: (p, c, l, w) => [/richtig verstanden: Du möchtest nach New York/.test(c) || "fragt nicht nach", w.includes("Nein: ") || "Feld: " + JSON.stringify(w), p.zielId === "barcelona" || "Ziel " + p.zielId, !/DU: Nein: \.\.\./.test(c) || "Chip wurde abgeschickt"] },
    nein_modell_bleibt_stur: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "wir sind 2 erwachsene", stand: V({ erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "in die Stadt, die niemals schläft", stand: { frage_beantwortet: "nein_klaert_noch", ziel: "newyork" } }, { du: "Nein: nicht die", stand: V({ ziel: "newyork" }) }],
      ok: (p, c) => [p.zielId !== "newyork" || "verneinter Wert kam zurueck", (c.match(/Du möchtest nach New York/g) || []).length === 1 || "fragt dasselbe nochmal"] },
    ja_getippt: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "wir sind 2 erwachsene", stand: V({ erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "in die Stadt, die niemals schläft", stand: { frage_beantwortet: "nein_klaert_noch", ziel: "newyork" } }, { du: "ja genau", stand: V({ ziel: "wien" }) }],
      ok: (p) => [p.zielId === "newyork" || "Ziel " + p.zielId] },
    // 01.01.2027, Toms Lauf mit v610
    nein_blank: { s: [...ALLES(), { du: "nein", stand: V({}) }], ok: (p, c, l) => [/DU: nein\nAGENT: Was soll ich ändern\? Im Moment habe ich:/.test(c) || "fragt nicht nach", !l.sammelBestaetigt?.Ziel || "gilt als bestaetigt", p.zielId === "mallorca" || "Ziel weg"] },
    jahr_zu_weit: { s: [...ALLES().slice(0, 8), { du: "ich möchte lieber in 2029 reisen", stand: { frage_beantwortet: "nein_klaert_noch", aktionen: [{ was: "anreise", art: "ersetzen", werte: ["2029-07-07"] }] } }, { du: "Ja", stand: V({}) }],
      ok: (p, c) => [/Juli 2029 ist hier noch nicht buchbar/.test(c) || "sagt es nicht", (c.match(/2029 ist hier/g) || []).length === 1 || "sagt es doppelt", p.monat === 7 || "Monat " + p.monat] },
    preis_slang: { s: [...ALLES().slice(0, 8), { du: "es soll billig sein", stand: V({ maxPreis: 90, unbestimmt: { preis: "billig" } }) }, { du: "ein fuffi pro nase", stand: V({ maxPreis: 50 }) }],
      ok: (p, c) => [/Wie viel darf es ungefähr höchstens kosten/.test(c) || "fragt nicht offen", p.maxPreis === 100 && p.preisProPerson === 50 || `Preis ${p.maxPreis}/${p.preisProPerson}`, /50 € pro Person/.test(c) || "sagt die Rechnung nicht"] },
    preis_slang_bezug: { s: [...ALLES().slice(0, 8), { du: "es soll billig sein", stand: V({ maxPreis: 90, unbestimmt: { preis: "billig" } }) }, { du: "50 takken", stand: V({ maxPreis: 50 }) }, { du: "Pro Person", stand: V({}) }],
      ok: (p, c) => [/für euch alle zusammen oder pro Person/.test(c) || "fragt nicht nach dem Bezug", p.maxPreis === 100 || "Preis " + p.maxPreis] },
    schnee_wunsch: { s: [...ALLES().slice(0, 11), { du: "gerne auf sauberkeit und schnee achten", stand: V({ wuensche: ["sauberkeit", "umgebung"] }) }],
      ok: (p, c) => [(c.match(/Nach Schnee kann ich hier nicht gezielt suchen\. Im Juli ist er auf Mallorca eher nicht zu erwarten\./g) || []).length === 1 || "antwortet nicht genau einmal", (p.kriterien || []).some((k) => k.id === "sauberkeit") || "Sauberkeit verloren"] },
    ohne_tirol: { s: [{ du: "im Juli", stand: V({ monat: 7 }) }, { du: "flexibel", stand: V({}) }, { du: "10 Nächte", stand: V({ naechte: 10 }) }, { du: "wir sind 2 erwachsene", stand: V({ erwachsene: 2, kinder: 0, personenGesamt: 2 }) }, { du: "Hotel", stand: V({ typ: "hotel" }) }, { du: "eher kalt", stand: V({ richtung: "kalt" }) }, { du: "wobei bitte doch ohne tirol", stand: V({ aktionen: [{ was: "ziel", art: "weg", werte: ["tirol"] }] }) }],
      ok: (p, c) => [(p.zieleAus || []).includes("tirol") || "Tirol nicht raus", !/Tirol soll nicht in die Suche\?/.test(c) || "fragt noch einmal"] },
  };

  const initDrehbuch = () => {
    let S = null;
    try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null"); } catch { S = null; }
    if (!S) return;
    const id = () => "call_" + Math.random().toString(36).slice(2, 10);
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: id(), type: "function", function: { name, arguments: JSON.stringify(args || {}) } }], verbrauch: null, dauer: null });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, stand, pflicht) {
        await new Promise((f) => setTimeout(f, 60));
        let iu = -1;
        for (let i = nachrichten.length - 1; i >= 0; i--) if (nachrichten[i].role === "user") { iu = i; break; }
        const du = iu >= 0 ? String(nachrichten[iu].content || "") : "";
        const schritt = S.find((x) => x.du === du) || {};
        const danach = nachrichten.slice(iu + 1);
        const gerufen = danach.filter((m) => m.role === "assistant" && m.tool_calls).flatMap((m) => m.tool_calls.map((t) => t.function.name));
        const standArgs = { nachricht_art: "antwort", frage_beantwortet: "ja", ...(schritt.stand || {}) };
        if (typeof pflicht === "string" && pflicht) return ruf(pflicht, pflicht === "stand_merken" ? standArgs : ((schritt.werkzeuge || {})[pflicht] || {}));
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", standArgs);
        for (const [name, args] of Object.entries(schritt.werkzeuge || {})) if (!gerufen.includes(name)) return ruf(name, args);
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
      async nachlesen(k) { if (k?.thema === "auswahl") return k.gegenprobe ? { wahl: k.gegenprobe } : null; const s = S.find((x) => x.du === k.antwort); if (s?.zweit === "haengt") return new Promise(() => {}); /* Gemerkter Rest: "ab Stuttgart bitte. Für alle zusammen" */ if (k?.thema === "kontrolle") { const kt = S.find((x) => x.kontrolle && (x.du === k.antwort || (x.rest && k.antwort.includes(x.rest) && k.antwort.endsWith(x.du)))); return kt ? { ...(kt.ordnung ? { einordnung: kt.ordnung } : {}), frage_beantwortet: "ja", angaben: kt.kontrolle } : null; } return s?.zweit || null; },
      async text() { return { text: "", chips: [], verbrauch: null }; },
    };
  };

  const namen = Object.keys(SZENEN);
  const browser = page.context().browser();
  const aus = {};
  const einer = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage(); const fehler = [];
    pg.on("pageerror", (e) => fehler.push(e.message.slice(0, 120)));
    await ctx.addInitScript(initDrehbuch);
    const ruhe = async () => { let r = 0; for (let i = 0; i < 300; i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 6) return true; } return false; };
    let haengt = false; const werte = [];
    try {
      await pg.goto(BASIS + "index.html?zugang=" + ARM);
      await pg.evaluate((s) => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem("__drehbuchSkript", JSON.stringify(s)); }, SZENEN[name].s);
      await pg.goto(BASIS + "index.html?zugang=" + ARM + "&t=2"); await pg.waitForTimeout(1200);
      await pg.evaluate(() => document.querySelector(".einstieg")?.remove()); await ruhe();
      for (const schritt of SZENEN[name].s) {
        if (schritt.tu) { try { await pg.evaluate((x) => { (0, eval)(x); return true; }, schritt.tu); } catch (e) { if (/null|undefined/.test(e.message)) haengt = "Klick: " + e.message.slice(0, 60); } }
        else { try { await pg.evaluate((t) => { Kern.eingabe(t); return true; }, schritt.du); } catch { /* Seitenwechsel */ } }
        if (schritt.pruef) { await pg.waitForTimeout(300); werte.push(await pg.evaluate((x) => (0, eval)(x), schritt.pruef)); }
        await pg.waitForTimeout(400); if (!(await ruhe()) && schritt.du !== null) haengt = true;
        try { await pg.evaluate(() => document.querySelector(".einstieg")?.remove()); } catch { /* egal */ }
      }
      const e = await pg.evaluate(() => ({ p: Kern.lauf.profil || {}, l: { sammelBestaetigt: Kern.lauf.sammelBestaetigt, sammelOffen: Kern.lauf.sammelOffen, herkunft: Kern.lauf.herkunft }, chat: (Kern.lauf.verlauf || []).filter((n) => !["schritte", "sammel"].includes(n.rolle)).map((n) => `${n.rolle === "user" ? "DU" : "AGENT"}: ${String(n.text || "").replace(/\s+/g, " ")}`) }));
      const c = e.chat.join("\n"), verstoss = SZENEN[name].ok(e.p, c, e.l, werte).filter((x) => x !== true);
      const agent = e.chat.filter((x) => x.startsWith("AGENT")).map((x) => x.slice(7));
      for (const a of new Set(agent)) if (a.length > 25 && agent.filter((x) => x === a).length > 2) verstoss.push("dreimal dieselbe Nachricht: " + a.slice(0, 60));
      if (/undefined|\bNaN\b|\[object/.test(c)) verstoss.push("undefined im Chat");
      if (agent.some((x) => !x.trim())) verstoss.push("leere Nachricht");
      if (haengt) verstoss.push("haengt " + (haengt === true ? "" : haengt)); if (fehler.length) verstoss.push("Skriptfehler: " + fehler[0]);
      aus[name] = { am: SZENEN[name].am || '', verstoss, chat: e.chat };
    } catch (e) { aus[name] = { verstoss: ["Abbruch " + e.message.slice(0, 120)] }; }
    await ctx.close();
  };
  for (let i = 0; i < namen.length; i += 4) await Promise.all(namen.slice(i, i + 4).map(einer));
  const schlecht = namen.filter((n) => aus[n].verstoss.length);
  return JSON.stringify({ arm: ARM, gesamt: namen.length, gut: namen.length - schlecht.length, schlecht: schlecht.map((n) => ({ n, ...aus[n] })) }, null, 1);
}
