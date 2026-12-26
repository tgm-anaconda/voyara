/* Fehler aus den zehn echten Gespraechen vom 26.12.2026, offline nachgestellt:
 * links der Satz der Person, dann was das Modell meldete, dann was gelten muss.
 *   node agent/echtfehler-test.cjs */
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung;", ctx);
ctx.AB.lesung = null;
const lauf = async (du, a, { bot = "", profil = {}, gefragt = null, kand = null } = {}) => {
  const p = { vonPerson: {}, ...profil }, n = () => {};
  const kern = { lauf: { profil: p, protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: bot ? [{ rolle: "bot", text: bot }] : [], nachrichtArt: "antwort", runde: 1, zugSeit: 77, log: [],
    gefragt, zuletztGefragt: gefragt, engstelleOffen: kand ? { feld: "ziel", kandidaten: kand } : null,
    gespraech: [...(bot ? [{ role: "assistant", content: bot }] : []), { role: "user", content: du }] },
  notieren(e, d) { this.lauf.protokoll.push({ ereignis: e, ...d }); }, freigabe: () => "suchen", darf: () => false, standKurz: () => "",
  logZeile: n, sagen: n, standAnzeigen: n, sichern: n, antwortWerten: n, gespraechPush: n, sagenUndMerken: n };
  KN.lauf = kern.lauf;
  WK.antwortSelbstLesen?.(kern, gefragt, du);
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: /\?/.test(du) ? "frage" : "antwort", ...a }, kern);
  return { p, frage: WK.bestaetigungRueckfrage(p, kern.lauf)?.satz || "", log: JSON.stringify(kern.lauf) };
};
const ziel = (p) => p.zielId || (p.zieleAuswahl || []).join("+") || "";
const FEST = { profil: { vonPerson: { monat: true, anreise: true, naechte: true }, monat: 6, naechte: 12, anreise: "2027-06-03", von: "2027-06-03", bis: "2027-06-15", erwachsene: 3, kinder: 0 }, bot: "Hast du beim Preis eine feste Grenze?" };
const ENG = { profil: { monat: 7, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", zielId: "algarve", maxPreis: 588, mindestSterne: 5 }, bot: "Was soll ich ändern?",
  kand: [{ feld: "ziel", kurz: "Andere Regionen", werte: { zielId: null, zieleAuswahl: [], zielOffen: true } }, { feld: "sterne3", kurz: "3 Sterne", werte: { mindestSterne: 3 } }] };
const SPANNE = { profil: { monat: 7, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel" }, bot: "Pro Nacht kosten sie 43 bis 588 €. Welcher Monat soll es sein?" };
const DAUER = { gefragt: "dauer", profil: { monat: 6 }, bot: "Wie lange soll die Reise werden?" };
const FREI = { profil: { monat: 7, naechte: 7, typ: "hotel" }, bot: "Welcher Monat soll es sein?" }, WER = { gefragt: "reisende", profil: { monat: 6 }, bot: "Wer reist denn alles mit?" };
const zielDa = (r) => ziel(r.p) !== "" || /richtig verstanden|gemeint/i.test(r.frage), zielWeg = (r) => ziel(r.p) === "" && !/richtig verstanden: nach|gemeint/i.test(r.frage);
const F = [
  // Ziel vom Modell weggelassen: der Kern fragt nach, setzt aber nichts still
  ["Eine Woche Mallorca im Juni", {}, zielDa], ["Hallo, Teneriffa zu zweit im März mit Flug", {}, zielDa], ["Sardinien im Mai, 7 Nächte, such mir bitte drei raus", {}, zielDa],
  ["Letztes Jahr waren wir auf Mallorca, dieses Jahr mal was anderes", {}, zielWeg], ["Bloß nicht Mallorca, sonst ist alles offen", {}, zielWeg], ["Ist Mallorca im Juni schön?", {}, zielWeg],
  ["Mallorca kennen wir schon, 2 Erwachsene im Juni", {}, zielWeg], ["Mallorca ist mir zu teuer, 2 Erwachsene", {}, zielWeg],
  ["Mallorca im September zu zweit. Wie ist da das Wetter?", { ziel: "mallorca", monat: 9, erwachsene: 2 }, (r) => ziel(r.p) === "mallorca" && r.p.monat === 9],
  // Ort, den es hier nicht gibt, vom Modell still ersetzt
  ["Ich will im März auf die Malediven, 10 Tage", { monat: 3, naechte: 10, ziel: "krabi" }, (r) => ziel(r.p) !== "krabi" && /gibt es auf Voyara leider nicht/.test(r.log)],
  ["in die Berge zum Wandern", { ziel: "tirol" }, (r) => !/ziel_vom_modell_ersetzt/.test(r.log)], ["nach Kreta im Mai", { ziel: "kreta" }, (r) => ziel(r.p) === "kreta"],
  // Monat als Liste, Dauer abgekuerzt, Personenzahl geraten
  ["wollen im Juli nach Kreta", { monate: [7], ziel: "kreta" }, (r) => r.p.monat === 7], ["2 wo", { wochen: 2 }, (r) => r.p.naechte === 14, DAUER], ["2 wochen", { wochen: 2 }, (r) => r.p.naechte === 14, DAUER],
  ["alle erwachsen", { erwachsene: 1 }, (r) => r.p.erwachsene == null], ["ich bin erwachsen, reise allein", { erwachsene: 1 }, (r) => r.p.erwachsene === 1], ["wir sind alle erwachsen, zu dritt", { erwachsene: 3 }, (r) => r.p.erwachsene === 3],
  // Feste Tage freigeben
  ["eigentlich sind wir beim Datum doch flexibel", { monatUeberlassen: true }, (r) => !r.p.anreise && !r.p.von && r.p.monat === 6 && r.p.naechte === 12, FEST],
  ["sind wir da beim Datum flexibel?", { monatUeberlassen: true }, (r) => r.p.anreise === "2027-06-03", FEST], ["der Flughafen ist egal", { monatUeberlassen: true }, (r) => r.p.anreise === "2027-06-03", FEST],
  // Welche Vorgabe faellt: die genannte, nicht die erste der Liste
  ["dann lass die Sterne und den Preis offen", { ausweiten: "ja", vorgaben_weg: ["sterne", "preis"] }, (r) => ziel(r.p) === "algarve" && r.p.mindestSterne == null && r.p.maxPreis == null, ENG],
  ["Sterne egal", { ausweiten: "ja", vorgaben_weg: ["sterne"] }, (r) => ziel(r.p) === "algarve" && r.p.mindestSterne == null && r.p.maxPreis === 588, ENG],
  // Schickt das Modell nur "ja", obwohl anderes genannt ist: nichts loesen (26.12.2026)
  ["dann lass die Sterne und den Preis offen", { ausweiten: "ja" }, (r) => ziel(r.p) === "algarve" && r.p.mindestSterne === 5 && r.p.maxPreis === 588, ENG],
  ["ja bitte", { ausweiten: "ja" }, (r) => ziel(r.p) === "" && r.p.mindestSterne === 5, ENG], ["3 Sterne reichen", { ausweiten: "sterne3" }, (r) => r.p.mindestSterne === 3, ENG],
  ["nein, die Sterne bleiben", { ausweiten: "nein" }, (r) => r.p.mindestSterne === 5 && ziel(r.p) === "algarve", ENG],
  // Keine geratene Zahl: offen fragen, nie mit dem Schaetzwert (Tom, 26.12.2026)
  ["es soll billig sein", { maxPreis: 588 }, (r) => r.p.maxPreis == null && /ungefähr höchstens kosten/.test(r.frage) && !/588/.test(r.frage), FREI],
  ["es soll billig sein", { unbestimmt: { preis: "billig" } }, (r) => r.p.maxPreis == null && /Was heißt „billig“ für dich/.test(r.frage), FREI],
  ["wir sind 2 und wollen es günstig", { maxPreis: 100, erwachsene: 2 }, (r) => r.p.maxPreis == null && r.p.erwachsene === 2 && /höchstens kosten/.test(r.frage), FREI],
  ["fünfhundert Euro", { maxPreis: 500 }, (r) => r.p.maxPreis === 500 && !r.frage, FREI], ["fünfhundert", { maxPreis: 500, unbestimmt: { preis: "fünfhundert" } }, (r) => r.p.maxPreis === 500, FREI],
  ["anderthalb tausend insgesamt", { budgetGesamt: 1500 }, (r) => r.p.budgetGesamt === 1500, FREI], ["nen Hunni pro Nacht", { maxPreis: 100 }, (r) => r.p.maxPreis === 100 || /100 €/.test(r.frage), FREI],
  ["ja", { maxPreis: 200 }, (r) => r.p.maxPreis === 200, { ...FREI, bot: "Passt es dir bis 200 € pro Nacht?" }],
  ["ein paar Tage", { naechte: 4 }, (r) => r.p.naechte == null && /Wie viele Nächte/.test(r.frage), DAUER], ["ein paar Tage", { unbestimmt: { dauer: "ein paar Tage" } }, (r) => /„ein paar Tage“/.test(r.frage), DAUER],
  ["eine Woche", { wochen: 1 }, (r) => r.p.naechte === 7, DAUER], ["ein langes Wochenende", { naechte: 3 }, (r) => r.p.naechte === 3, DAUER], ["zehn Tage", { naechte: 10 }, (r) => r.p.naechte === 10, DAUER],
  ["mit der ganzen Familie", { erwachsene: 2, kinder: 2 }, (r) => r.p.erwachsene == null && /Wie viele Erwachsene und wie viele Kinder/.test(r.frage), WER],
  ["meine Frau und ich", { erwachsene: 2, kinder: 0, unbestimmt: { reisende: "meine Frau und ich" } }, (r) => r.p.erwachsene === 2 && !/genau\?/.test(r.frage), WER],
  ["wir sind eine vierköpfige Familie", { personenGesamt: 4 }, (r) => !/genau\?/.test(r.frage), WER], ["zu dritt, alles Erwachsene", { erwachsene: 3 }, (r) => r.p.erwachsene === 3, WER],
  // "insgesamt" in Worten, und das vage Wort im falschen Feld (zweiter echter Lauf 26.12.2026)
  ["insgesamt anderthalb tausend", { maxPreis: 1500 }, (r) => r.p.budgetGesamt === 1500 && r.p.maxPreis == null, FREI], ["fünfhundert pro Nacht für alle zusammen", { maxPreis: 500 }, (r) => r.p.maxPreis === 500 && r.p.budgetGesamt == null, FREI],
  ["höchstens fünfhundert Euro die Nacht", { maxPreis: 500 }, (r) => r.p.maxPreis === 500, FREI], ["insgesamt 1500 Euro", { maxPreis: 1500 }, (r) => r.p.budgetGesamt === 1500, FREI], ["fünfhundert pro Person insgesamt", { maxPreis: 500 }, (r) => r.p.budgetGesamt == null, FREI],
  ["wir sind 2 und wollen es günstig", { personenGesamt: 2, preis: "günstig" }, (r) => /Was heißt „günstig“ für dich/.test(r.frage) && r.p.personen === 2, FREI],
  ["ich fahre mit der ganzen Familie", { personenGesamt: null, reisende: "ganze Familie" }, (r) => /Wie viele Erwachsene/.test(r.frage), WER], ["ich fahre mit der ganzen Familie", { reisende: "ganzen Familie" }, (r) => /Wie viele Erwachsene/.test(r.frage), WER],
  ["wir sind 2 und wollen es günstig", { personenGesamt: 2, preis: "billig" }, (r) => /höchstens kosten/.test(r.frage) && !/billig/.test(r.frage) && r.p.personen === 2, FREI],
  ["wir hätten gern einen Pool", { ausstattung: ["pool"], unbestimmt: { preis: "" } }, (r) => !/kosten/.test(r.frage), FREI], ["zwei Wochen", { dauer: "zwei Wochen" }, (r) => r.p.naechte === 14 || /Nächte/.test(r.frage), DAUER],
  // Vom Modell faelschlich als unbestimmt gemeldet (echter Lauf 26.12.2026): fragen, nicht verlieren
  ["höchstens fünfhundert Euro die Nacht", { unbestimmt: { preis: "höchstens fünfhundert Euro die Nacht" } }, (r) => /bis 500 € pro Nacht|am besten als Zahl/.test(r.frage), FREI], ["nen Hunni pro Nacht", { unbestimmt: { preis: "billig" } }, (r) => /100 €|höchstens kosten/.test(r.frage), FREI],
  ["insgesamt anderthalb tausend", { unbestimmt: { preis: "insgesamt anderthalb tausend" } }, (r) => /1\.?500 €|höchstens kosten/.test(r.frage), FREI], ["eine Woche", { unbestimmt: { dauer: "eine Woche" } }, (r) => r.p.naechte === 7 || /7 Nächte/.test(r.frage), DAUER],
  ["zu dritt", { unbestimmt: { reisende: "zu dritt" } }, (r) => /3 Personen|Erwachsene/.test(r.frage) || r.p.personen === 3, WER],
  // Im Zweifel fragen statt still verwerfen (Tom, 26.12.2026) - aber nur, wenn das Modell es als selbst genannt meldet
  ["wir wollen was mit eigenem Herd", { typ: "apartment", selbst_genannt: ["typ"] }, (r) => !r.p.typ && /richtig verstanden: eine Ferienwohnung/.test(r.frage), { profil: { monat: 6 } }],
  ["im August zwei Wochen Mallorca", { typ: "hotel", monat: 8, ziel: "mallorca" }, (r) => !r.p.typ && !/Hotel/.test(r.frage), {}],
  ["vom dritten bis zum zehnten", { von: "2027-06-03", bis: "2027-06-10", selbst_genannt: ["von", "bis"] }, (r) => r.p.anreise === "2027-06-03" || r.p.von === "2027-06-03" || /3\. Juni/.test(r.frage), { profil: { monat: 6 } }],
  ["irgendwann im Juni", { von: "2027-06-01", bis: "2027-06-08", monat: 6 }, (r) => !r.p.von && !/1\. Juni/.test(r.frage), { profil: { monat: 6 } }],
  // Das Ende einer Preisspanne ist kein genannter Betrag
  ["es soll billig sein, aber mindestens 5 Sterne", { maxPreis: 588, mindestSterne: 5 }, (r) => r.p.maxPreis == null && r.p.mindestSterne === 5, SPANNE],
  ["5 Sterne bis 300 Euro", { maxPreis: 300, mindestSterne: 5 }, (r) => r.p.maxPreis === 300, SPANNE], ["höchstens zweihundert", { maxPreis: 200 }, (r) => r.p.maxPreis === 200, SPANNE],
  ["ja", { maxPreis: 200 }, (r) => r.p.maxPreis === 200, { ...SPANNE, bot: "Passt es dir bis 200 € pro Nacht?" }],
];
(async () => {
  let gut = 0;
  for (const [du, a, soll, lage] of F) {
    let r, ok = false;
    try { r = await lauf(du, a, lage && { ...lage, profil: structuredClone(lage.profil) }); ok = !!soll(r); } catch (e) { r = { p: {}, frage: `FEHLER ${e.message}` }; }
    if (ok) gut++; else console.log(`!!  ${du}  ->  Ziel ${ziel(r.p) || "-"}, Monat ${r.p.monat ?? "-"}, Naechte ${r.p.naechte ?? "-"}, Erw ${r.p.erwachsene ?? "-"}, Preis ${r.p.maxPreis ?? "-"}, Sterne ${r.p.mindestSterne ?? "-"} | ${r.frage}`);
  }
  // Eine Kommazahl gehoert nur zur Dauer, wenn die Einheit direkt dahinter steht
  const KOMMA = [["Mai, 7 Nächte, Hotel, Bewertung ab 4,0, bis 400 Euro", null, false], ["am 12.5. für 7 Nächte", null, false], ["7 Nächte, Note 4.5", "dauer", false], ["Bewertung 4,5", "dauer", false],
    ["11,5 Nächte", null, true], ["1,5 Wochen", "dauer", true], ["11,5", "dauer", true], ["2,5 Personen", null, true], ["3,5 oder 4 Nächte", null, true]];
  for (const [t, g, soll] of KOMMA) { if (!!KN.kommaFrage(t, g, {}) === soll) gut++; else console.log(`!!  Kommazahl: ${t}`); }
  const ALLE = F.length + KOMMA.length;
  console.log(`${gut}/${ALLE} Saetze aus echten Laeufen richtig`);
  process.exit(gut === ALLE ? 0 : 1);
})();
