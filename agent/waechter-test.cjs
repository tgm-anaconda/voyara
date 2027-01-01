/* Waechter-Test (06.12.2026): Erkennt der Waechter Verstoesse - und nur die?
 *   node agent/waechter-test.cjs
 * Jeder Fall: Stand vorher, Nachricht(en), Stand nachher, Saetze des Agenten,
 * Ereignisse im Zug -> erwartete Regeln (leer = kein Verstoss). */
const fs = require("fs"), vm = require("vm");
const ctx = { console }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + "/waechter.js", "utf8") + "\nthis.Waechter = Waechter;", ctx);
const Waechter = ctx.Waechter;
ctx.Werkzeugkasten = { seiteZeigtStand: (p, l) => !!l.__stand, seitenAuswahlWunsch: () => new Set(), seitenTyp: () => "hotel" };
const fall = (name, { vor = {}, nach = {}, du, botDavor = "", saetze = [], gemeldet = null, ereignisse = [], stand = false, verlauf = [] }, erwartet) => ({ name, vor, nach, du, botDavor, saetze, gemeldet, ereignisse, stand, verlauf, erwartet });
const F = [
  // G1 Monat - der Fehler vom 04.12.2026
  fall("sommer wird juli", { du: "gerne im sommer", nach: { monat: 7 } }, ["beleg_monat"]),
  fall("juli genannt", { du: "im Juli", nach: { monat: 7 } }, []),
  fall("datum genannt", { du: "ab dem 08.08", nach: { monat: 8, anreise: "2027-08-08" } }, []),
  fall("ja auf monatsvorschlag", { du: "ja gerne", botDavor: "Soll ich August nehmen?", nach: { monat: 8 } }, []),
  fall("ja auf anderes", { du: "ja gerne", botDavor: "Soll ich mit Flug suchen?", nach: { monat: 8 } }, ["beleg_monat"]),
  fall("egal such du aus", { du: "Egal, such du aus", nach: { monat: 8 } }, []),
  fall("monat bleibt", { du: "eher kalt", vor: { monat: 8 }, nach: { monat: 8 } }, []),
  // G2 Reisende
  fall("zahl genannt", { du: "ich und meine zwei kleinen 7,19", nach: { erwachsene: 1, kinder: 2 } }, []),
  fall("mit frau", { du: "mit meiner Frau", nach: { erwachsene: 2, kinder: 0 } }, []),
  fall("reisende erfunden", { du: "eher kalt bitte", nach: { erwachsene: 2, kinder: 0 } }, ["beleg_reisende"]),
  // G3 Dauer
  fall("2,5 wochen", { du: "2,5 Wochen", nach: { naechte: 17 } }, []),
  fall("dauer erfunden", { du: "beides", nach: { naechte: 7 } }, ["beleg_dauer"]),
  // G4 Budget
  fall("3500", { du: "3500 €", nach: { budgetGesamt: 3500 } }, []),
  fall("ja auf anheben", { du: "Ja", botDavor: "Ich würde eher bis 4.550 € suchen. Wie möchtest du es?", nach: { budgetGesamt: 4550 } }, []),
  fall("pro person oder zusammen", { du: "Für alle zusammen", botDavor: "Gelten die 40 € pro Person oder für alle zusammen?", vor: { maxPreis: 20 }, nach: { maxPreis: 40 } }, []),
  fall("relativ in tagen", { du: "Gerne in ungefähr 70 Tagen", nach: { monat: 2 } }, []),
  fall("alle erwachsen", { du: "wir sind alle erwachsen", vor: { erwachsene: 2, kinder: 1 }, nach: { erwachsene: 3, kinder: 0 } }, []),
  fall("fuffi", { du: "ein fuffi pro nase", nach: { maxPreis: 100 } }, []),
  fall("budget erfunden", { du: "frühstück", nach: { maxPreis: 200 } }, ["beleg_budget"]),
  // G5 Knappheit
  fall("knapp vor stand", { du: "nur Hotels", saetze: ["Mit 3.500 € bleiben nur 4 Hotels."] }, ["knappheit_ohne_stand"]),
  fall("knapp nach stand", { du: "nur Hotels", stand: true, saetze: ["Mit 3.500 € bleiben nur 4 Hotels."] }, []),
  fall("nur hotels ist keine knappheit", { du: "nur Hotels", saetze: ["Gut, dann suche ich nur Hotels."] }, []),
  fall("region ist keine knappheit", { du: "max 10 grad", saetze: ["Bis 10 Grad gibt es im August leider keine Region."] }, []),
  // G6 Zahl
  fall("zahl weicht ab", { du: "such", ereignisse: [{ ereignis: "zahl_abweichung", agent: 13, karten: 40 }] }, ["zahl_ungleich_karten"]),
  fall("zahl weicht ab, gesagt", { du: "such", ereignisse: [{ ereignis: "zahl_abweichung", agent: 13, karten: 40, nichtEinstellbar: ["Strandhotel"] }] }, []),
  // G8 Schleife
  fall("dreimal gleiche frage", { du: "hm", verlauf: ["Wann möchtest du reisen?", "Ok. Wann möchtest du reisen?", "Wann möchtest du reisen?"] }, ["schleife"]),
  fall("zweimal ist ok", { du: "hm", verlauf: ["Wohin?", "Wann möchtest du reisen?", "Wann möchtest du reisen?"] }, []),
  // G9 Bruchstueck im Chat (Bens Durchlauf 06.12.2026)
  fall("knopfzeile im text", { du: "such bis 1400", saetze: ["Sauberkeit | Essen | Lage Budget 1400 € gesamt statt Budget 900 € gesamt - damit kommen 28 Hotels dazu."] }, ["text_bruchstueck"]),
  fall("roher aenderungssatz", { du: "such bis 1400", saetze: ["Budget 1400 € gesamt statt Budget 900 € gesamt - damit kommen 28 Hotels dazu."] }, ["text_bruchstueck"]),
  fall("ganzer aenderungssatz ok", { du: "such bis 1400", saetze: ["Mit 1.400 € statt 900 € kommen 28 Hotels dazu, jetzt sind es 30 statt 2."] }, []),
  // G12 gemeldet, aber weg (Toms Lauf mit v605)
  fall("8. april verloren", { du: "lieber im april, so am 8. april", vor: { monat: 3 }, nach: {}, gemeldet: { von: "2027-04-08", monat: 4 }, saetze: ["Ich schaue mal."] }, ["angabe_verloren"]),
  fall("8. april steht", { du: "lieber am 8. april", vor: { monat: 3 }, nach: { monat: 4, anreise: "2027-04-08" }, gemeldet: { anreise: "2027-04-08" } }, []),
  fall("8. april nachgefragt", { du: "lieber am 8. april", vor: { monat: 3 }, nach: {}, gemeldet: { anreise: "2027-04-08" }, saetze: ["Habe ich dich richtig verstanden: Ihr wollt am 8. April anreisen?"] }, []),
  fall("all inclusive verloren", { du: "mit all inclusive", gemeldet: { verpflegung: "ai" }, saetze: ["Wohin soll es gehen?"] }, ["angabe_verloren"]),
  fall("selbst korrigierter monat", { du: "wie immer im juni, nein, diesmal im september", nach: { monat: 9 }, gemeldet: { monat: 6 } }, []),
  fall("monat nachgefragt", { du: "wie immer im juni, nein, diesmal im september", gemeldet: { monat: 6 }, saetze: ["Verstehe ich dich richtig, im September?"] }, []),
  fall("andere frage zaehlt nicht", { du: "im juni", gemeldet: { monat: 6 }, saetze: ["Im September ist es schön. Mit Flug?"] }, ["angabe_verloren"]),
  fall("korrektur geht verloren", { du: "erst im juni, nein, diesmal im september", vor: { monat: 6 }, gemeldet: { monat: 9 }, saetze: ["Ich schaue mal."] }, ["angabe_verloren"]),
  fall("selbst korrigierte dauer", { du: "7 nächte, ach nein 10 nächte", nach: { naechte: 10 }, gemeldet: { naechte: 7 } }, []),
  fall("dauer geht verloren", { du: "7 nächte, ach nein 10 nächte", vor: { naechte: 7 }, gemeldet: { naechte: 10 }, saetze: ["Ich schaue mal."] }, ["angabe_verloren"]),
  fall("erfundenes darf weg", { du: "ja passt", gemeldet: { verpflegung: "voll", naechte: 12, monat: 9 } }, []),
  fall("frage aendert nichts", { du: "was kostet es im august?", gemeldet: { monat: 8 } }, []),
  // G10 Datum (aus "Dezember, am 27." wurde am 06.12. der 27.12. des Folgejahres)
  fall("datum ein jahr zu weit", { du: "27", nach: { von: (() => { const d = new Date(Date.now() + 400 * 86400000); return d.toISOString().slice(0, 10); })(), anreise: "x" } }, ["datum_unplausibel"]),
  fall("datum in drei wochen ok", { du: "am 27.", nach: { von: (() => { const d = new Date(Date.now() + 21 * 86400000); return d.toISOString().slice(0, 10); })(), anreise: "x" } }, []),
];
let gut = 0;
for (const f of F) {
  const prot = [];
  const kern = { lauf: { profil: { ...f.vor }, verlauf: [{ rolle: "bot", text: f.botDavor }], protokoll: [] }, notieren(e, d) { prot.push({ ereignis: e, ...d }); this.lauf.protokoll.push({ ereignis: e, ...d }); } };
  Waechter.beginnen(kern, f.du);
  if (f.gemeldet) Waechter.gemeldet(kern, "stand_merken", f.gemeldet);
  Object.assign(kern.lauf.profil, f.nach);
  kern.lauf.__stand = f.stand;
  for (const s of f.saetze) { Waechter.satz(kern, s); kern.lauf.verlauf.push({ rolle: "bot", text: s }); }
  for (const t of f.verlauf) kern.lauf.verlauf.push({ rolle: "bot", text: t });
  kern.lauf.protokoll.push(...f.ereignisse);
  const orig = console.warn; console.warn = () => {};
  const v = Waechter.abschliessen(kern).map((x) => x.regel);
  console.warn = orig;
  const ok = JSON.stringify([...new Set(v)].sort()) === JSON.stringify([...f.erwartet].sort());
  if (ok) gut++; else console.log("FALSCH", f.name, "->", v.join(",") || "nichts", "erwartet", f.erwartet.join(",") || "nichts");
}
console.log(`${gut} richtig, ${F.length - gut} falsch`);
process.exitCode = gut === F.length ? 0 : 1;
