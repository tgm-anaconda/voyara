/* Dauer: das Modell sagt, was gemeint ist, der Kern rechnet (23.12.2026, Tom).
 *   node agent/dauer-test.cjs
 * Spielt einen ganzen Zug nach: Kern liest mit, erste Lesung (stand_merken),
 * zweite Lesung, Rueckfrage. Gegenprobe: VOYARA_QUELLE="_backup/<ordner>/". */
const vm = require("vm");
const { laden } = require("./satzbank-daten.cjs");
const { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) });"
  + "var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung;", ctx);
const AB = ctx.AB;
let gut = 0, schlecht = 0;
const pruefe = (name, ist, soll) => { const a = JSON.stringify(ist), b = JSON.stringify(soll); if (a === b) gut++; else { schlecht++; console.log(`  FEHLT: ${name}\n    ist  ${a}\n    soll ${b}`); } };

async function zug(du, erste, zweite = null, { vor = {}, frage = "Wie lange soll die Reise werden?", thema = "dauer", lauf = {} } = {}) {
  const p = { monat: 3, vonPerson: { monat: true, ...(vor.naechte ? { naechte: true } : {}) }, ...JSON.parse(JSON.stringify(vor)) };
  const kern = { lauf: { profil: p, protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [], nachrichtArt: "antwort", runde: 1, zugSeit: 77,
      gefragt: thema, zuletztGefragt: thema, gefragtVorher: thema, gespraech: [{ role: "assistant", content: frage }, { role: "user", content: du }], ...lauf },
    notieren(e, d) { this.lauf.protokoll.push({ ereignis: e, ...d }); }, freigabe: () => "suchen", darf: () => false, logZeile() {}, sagen() {}, standAnzeigen() {}, sichern() {},
    standKurz: () => "", antwortWerten() {}, gespraechPush() {}, sagenUndMerken() {} };
  KN.lauf = kern.lauf;
  WK.antwortSelbstLesen(kern, thema, du);
  AB.lesung = zweite ? { roh: du, frage, gefragt: thema, je: { dauer: Promise.resolve(zweite) } } : null;
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...erste }, kern);
  const r = WK.bestaetigungRueckfrage(p, kern.lauf);
  return { n: p.naechte ?? null, frage: r?.satz || null, chips: r?.chips || null, wirkung: r?.wirkung || null };
}
const HALB = "1,5 Wochen sind 10,5 Nächte, und halbe Nächte gibt es leider nicht. Meinst du 10 oder 11 Nächte?";

(async () => {
  let r;
  // Toms zwei Saetze
  for (const du of ["1, 5wochen", "1,5wochen", "1, 5 wochen", "eine und eine halbe woche", "anderthalb Wochen", "eineinhalb wochen", "1 1/2 Wochen"]) {
    r = await zug(du, { wochen: 1.5, selbst_genannt: ["wochen"] }, { wochen: 1.5, naechte: null, unklar: false });
    pruefe(`"${du}": fragt 10 oder 11`, [r.n, r.frage, r.chips], [null, HALB, ["10 Nächte", "11 Nächte"]]);
    pruefe(`"${du}": Knopf setzt den Wert`, r.wirkung, { "10 Nächte": { naechte: 10 }, "11 Nächte": { naechte: 11 } });
  }
  r = await zug("1, 5wochen", { naechte: 12 }, { wochen: 1.5 });
  pruefe("Erste rechnet selbst falsch (12), zweite meldet 1,5: 10 oder 11", [r.n, r.frage], [null, HALB]);
  r = await zug("1, 5wochen", { wochen: 1.5 }, null);
  pruefe("Zweite Lesung faellt aus", [r.n, r.frage], [null, HALB]);
  r = await zug("1, 5wochen", { wochen: 1.5, naechte: 12 }, null);
  pruefe("Wochen und falsch gerechnete Naechte zugleich", r.frage, HALB);
  r = await zug("1, 5wochen", {}, { naechte: null, unklar: true });
  pruefe("Niemand liefert etwas: nie mehr 35", [r.n, /35/.test(r.frage || "")], [null, false]);
  r = await zug("anderthalb Wochen, also zehn", { wochen: 1.5, naechte: 10 }, { wochen: 1.5 });
  pruefe("Genannte Zahl entscheidet", [r.n, r.frage], [10, null]);
  // Ganze Wochen und Naechte: ohne Rueckfrage
  for (const [du, a, z, soll] of [["eine Woche", { wochen: 1 }, { wochen: 1 }, 7], ["zwei wochen", { wochen: 2 }, { wochen: 2 }, 14], ["zwei wochen", { naechte: 14 }, { wochen: 2 }, 14], ["zwei wochen", { wochen: 2, naechte: 14 }, null, 14],
    ["9", { naechte: 9 }, { naechte: 9 }, 9], ["10 Tage", { naechte: 10 }, { naechte: 10 }, 10], ["eine woche und drei tage", { naechte: 10 }, { naechte: 10 }, 10], ["zwei wochen minus zwei tage", { naechte: 12 }, { naechte: 12 }, 12],
    ["zweieinhalb wochen, also 17 nächte", { naechte: 17 }, { wochen: 2.5 }, 17], ["zwei wochen", { wochen: 2 }, null, 14]]) {
    r = await zug(du, a, z); pruefe(`"${du}" ${JSON.stringify(a)}`, [r.n, r.frage], [soll, null]);
  }
  // Der Kern ueberschreibt das Modell nicht
  r = await zug("so neun nächte, 5 wochen vorher war ich krank", { naechte: 9 }, { naechte: 9 });
  pruefe("Kern liest anders: Modell gilt", [r.n, r.frage], [9, null]);
  // Beide Lesungen verschieden: beide zur Wahl
  r = await zug("so lang wie die osterferien ungefähr", { naechte: 11 }, { naechte: 12 });
  pruefe("Zwei Lesungen: beide zur Wahl", [r.n, r.frage, r.chips], [null, "Kurz zur Sicherheit: 11 Nächte oder 12 Nächte?", ["11 Nächte", "12 Nächte"]]);
  // Schiedsrichter: Text "10 Nächte", Modell 9
  r = await zug("10 nächte", { naechte: 9 }, { naechte: 10 });
  pruefe("Schiedsrichter bestaetigt 10", [r.n, r.frage], [10, null]);
  r = await zug("10 nächte", { naechte: 9 }, null);
  pruefe("Ohne Schiedsrichter: nachfragen", [r.n, r.frage], [null, "Kurz zur Sicherheit: 9 Nächte oder 10 Nächte?"]);
  r = await zug("10 nächte", { naechte: 9 }, { naechte: 11 });
  pruefe("Drei Werte: offen fragen, keine Knoepfe", [r.n, r.frage, r.chips], [null, "Da bin ich mir nicht sicher: Wie viele Nächte sollen es genau sein?", []]);
  // "14 oder 12 Naechte?" - nur "Ja" ist keine Wahl (23.12.2026, Tom)
  for (const du of ["Ja", "ja genau", "Ja, bitte.", "ok"]) {
    r = await zug(du, { naechte: 14 }, { naechte: 14 }, { lauf: { dauerJa: WK.dauerWahlJa([14, 12], du) } });
    pruefe(`Entweder-oder, "${du}": noch einmal fragen`, [r.n, r.frage, r.chips], [null, "Meinst du 14 oder 12 Nächte?", ["14 Nächte", "12 Nächte"]]);
  }
  r = await zug("Ja", { naechte: 14 }, { naechte: 14 }, { lauf: { dauerJa: [14, 12], bestaetigtGefragt: { "lesen:naechte:12:14:ja": true } } });
  pruefe("Zweites Ja: nichts uebernehmen", r.n, null);
  for (const du of ["ja, 12", "die zwölf", "Ja, die längere"]) pruefe(`"${du}" ist eine Wahl`, WK.dauerWahlJa([14, 12], du), null);
  // Das Modell liefert nichts: der Kern springt ein, aber fragt nur
  r = await zug("zwei wochen", {}, null);
  pruefe("Notnagel: der Kern fragt", [r.n, /14 Nächte/.test(r.frage || "")], [null, true]);
  r = await zug("zwei wochen", {}, { wochen: 2 });
  pruefe("Nur die zweite Lesung liefert", [r.n, r.frage], [14, null]);
  r = await zug("zwei wochen", { naechte: 7 }, null);
  pruefe("Falsches Modell und zweite Lesung faellt aus: der Kern fragt", [r.n, r.frage], [null, "Kurz zur Sicherheit: 7 Nächte oder 14 Nächte?"]);
  r = await zug("ein langes wochenende", { wochen: 1, naechte: 3 }, { naechte: 3 });
  pruefe("Ein Wochenende ist keine Woche", [r.n, r.frage], [3, null]);
  // Aenderungen gegenueber vorher: "eine Woche laenger" sind nicht 7 Naechte
  r = await zug("mach eine woche länger", { naechte: 17, selbst_genannt: ["naechte"] }, { naechte: 17 }, { vor: { naechte: 10 }, thema: "flug" });
  pruefe("Eine Woche laenger", [r.n, r.frage], [17, null]);
  r = await zug("mach eine woche länger", { wochen: 1, naechte: 17, selbst_genannt: ["wochen"] }, { wochen: 1, naechte: 17 }, { vor: { naechte: 10 }, thema: "flug" });
  pruefe("Eine Woche laenger, Wochen faelschlich gemeldet", [r.n, r.frage], [17, null]);
  for (const [du, vor, soll] of [["zwei nächte mehr", 10, 12], ["eine woche kürzer bitte", 14, 7], ["doppelt so lang", 10, 20]]) {
    r = await zug(du, { naechte: soll, selbst_genannt: ["naechte"] }, { naechte: soll }, { vor: { naechte: vor }, thema: "flug" }); pruefe(`"${du}" bleibt richtig`, [r.n, r.frage], [soll, null]);
  }
  r = await zug("eine woche und drei tage", { wochen: 1, naechte: 10 }, { naechte: 10 });
  pruefe("Wochen und Naechte widersprechen sich: Schiedsrichter", [r.n, r.frage], [10, null]);
  r = await zug("mach eine woche länger", { wochen: 1 }, null, { vor: { naechte: 10 }, thema: "flug" });
  pruefe("... auch ohne Naechte nie 7", r.n, 10);
  r = await zug("doch lieber zwei wochen", { wochen: 2, selbst_genannt: ["wochen"] }, { wochen: 2 }, { vor: { naechte: 10 }, thema: "flug" });
  pruefe("Korrektur auf zwei Wochen", [r.n, r.frage], [14, null]);
  r = await zug("nicht länger als eine Woche", { wochen: 1 }, { wochen: 1 }, { vor: { naechte: 10 } });
  pruefe("Nicht laenger als eine Woche", r.n, 7);
  // Erfunden oder nur gefragt
  r = await zug("Hamburg", { wochen: 2, flugAb: "Hamburg" }, null, { thema: "flugAb", frage: "Von wo aus fliegt ihr?" });
  pruefe("Wochen ohne Anhalt werden nicht uebernommen", r.n, null);
  r = await zug("gehen auch 1,5 wochen?", { wochen: 1.5, nachricht_art: "frage", frage_beantwortet: "nein" }, { wochen: 1.5 });
  pruefe("Eine Frage legt nichts fest", [r.n, r.frage], [null, null]);
  r = await zug("10 wochen", { wochen: 10 }, { wochen: 10 });
  pruefe("Ueber der Seitengrenze", r.n, null);
  /* Schritt 2 (24.12.2026): Das Modell meldet nur, was sich wie aendert, der Kern rechnet */
  const INSG = "Wie viele Nächte sollen es insgesamt sein?";
  const L = (zahl, einheit = "naechte") => ({ dauer_aenderung: { art: "laenger", zahl, einheit } }), K = (zahl, einheit = "naechte") => ({ dauer_aenderung: { art: "kuerzer", zahl, einheit } }), M = (zahl) => ({ dauer_aenderung: { art: "mal", zahl } });
  for (const [du, vor, meldung, soll] of [["eine Woche länger", 7, L(1, "wochen"), 14], ["doppelt so lang", 7, M(2), 14], ["zwei Wochen minus zwei Tage", null, { wochen: 2, ...K(2) }, 12],
    ["zwei Wochen minus zwei Tage", 7, { wochen: 2, ...K(2) }, 12], ["zwei nächte mehr", 10, L(2), 12], ["drei tage kürzer bitte", 10, K(3), 7], ["halb so lang", 14, M(0.5), 7], ["können wir da noch drei tage dranhängen", 7, L(3), 10],
    ["zehn Nächte plus zwei", null, { naechte: 10, ...L(2) }, 12], ["eine Woche länger, also zwei Wochen", 7, { wochen: 2, ...L(1, "wochen") }, 14], ["mach eine woche länger", 10, { wochen: 1, ...L(1, "wochen") }, 17],
    ["mach eine woche länger", 10, { naechte: 16, ...L(1, "wochen") }, 17], ["3 nächte mehr", 10, { naechte: 3, ...L(3) }, 13], ["2 Wochen + 1 Tag", null, { wochen: 2, ...L(1) }, 15]]) {
    for (const [wie, a, z] of [["beide", meldung, meldung], ["nur erste", meldung, null], ["nur zweite", {}, meldung]]) {
      r = await zug(du, a, z, { vor: vor ? { naechte: vor } : {} });
      pruefe(`Aenderung "${du}" ab ${vor} (${wie})`, [r.n, r.frage], [soll, null]);
    }
  }
  // Gleichzeitig zu einem anderen Thema gefragt
  r = await zug("eine Woche länger", L(1, "wochen"), L(1, "wochen"), { vor: { naechte: 7 }, thema: "flug", frage: "Soll ein Flug dazu?" });
  pruefe("Aenderung waehrend einer anderen Frage", [r.n, r.frage], [14, null]);
  // Keine Dauer, auf die sie sich bezieht
  for (const [wie, a, z] of [["beide", L(1, "wochen"), L(1, "wochen")], ["nur erste", L(1, "wochen"), null], ["nur zweite", {}, L(1, "wochen")], ["erste raet eine Zahl", { naechte: 14 }, L(1, "wochen")], ["zweite raet eine Zahl", L(1, "wochen"), { naechte: 14 }]]) {
    r = await zug("eine Woche länger", a, z);
    pruefe(`Ohne Dauer: nach der Gesamtzahl fragen (${wie})`, [r.n, r.frage, r.chips], [null, INSG, []]);
  }
  r = await zug("doppelt so lang", M(2), M(2)); pruefe("Doppelt ohne Dauer", [r.n, r.frage], [null, INSG]);
  r = await zug("zwei Wochen minus zwei Tage", K(2), { wochen: 2, ...K(2) });
  pruefe("Erste vergisst die Ausgangsdauer, zweite hat sie", [r.n, r.frage], [12, null]);
  r = await zug("eine Woche länger", L(1, "wochen"), null, { lauf: { bestaetigtGefragt: { "dauer:insgesamt": true } } });
  pruefe("Dieselbe Frage kommt nur einmal, danach der normale Weg", [r.n, r.frage], [null, null]);
  // Halbe Naechte, Grenzen, Fragen, Erfundenes
  r = await zug("halb so lang", M(0.5), M(0.5), { vor: { naechte: 7 } });
  pruefe("Halbe Naechte aus einer Aenderung", [r.n, r.frage, r.chips], [7, "Das wären 3,5 Nächte, und halbe Nächte gibt es leider nicht. Meinst du 3 oder 4 Nächte?", ["3 Nächte", "4 Nächte"]]);
  r = await zug("eine Woche kürzer", K(1, "wochen"), K(1, "wochen"), { vor: { naechte: 7 } });
  pruefe("Es bliebe nichts uebrig: Stand bleibt, nachfragen", [r.n, r.frage], [7, INSG]);
  r = await zug("fünf Nächte weniger", { ...K(5), selbst_genannt: ["dauer_aenderung"] }, null, { vor: { naechte: 4 } });
  pruefe("... und die Zahl der Aenderung wird nicht zur Dauer", [r.n, r.frage], [4, INSG]);
  r = await zug("fünf Wochen länger", L(5, "wochen"), L(5, "wochen"), { vor: { naechte: 14 } });
  pruefe("Seitengrenze gilt weiter", r.n, 14);
  r = await zug("geht auch eine Woche länger?", { ...L(1, "wochen"), nachricht_art: "frage", frage_beantwortet: "nein" }, L(1, "wochen"));
  pruefe("Eine Frage ohne Dauer loest keine Rueckfrage aus", [r.n, r.frage], [null, null]);
  r = await zug("nicht länger als eine Woche", { wochen: 1, ...L(1, "wochen") }, { wochen: 1 }, { vor: { naechte: 10 } });
  pruefe("Obergrenze ist keine Aenderung", r.n, 7);
  r = await zug("zwei wochen", { wochen: 2, ...L(2, "wochen") }, { wochen: 2 });
  pruefe("Aenderung ohne Anhalt im Text wird nicht gerechnet", [r.n, r.frage], [14, null]);
  r = await zug("Hamburg", { flugAb: "Hamburg", ...L(1, "wochen") }, null, { vor: { naechte: 7 }, thema: "flugAb", frage: "Von wo aus fliegt ihr?" });
  pruefe("Erfundene Aenderung aendert nichts", [r.n, r.frage], [7, null]);
  for (const kaputt of [{ art: "laenger" }, { art: "anders", zahl: 2 }, "zwei", { art: "laenger", zahl: -3 }, null]) {
    r = await zug("zwei nächte mehr", { dauer_aenderung: kaputt }, null, { vor: { naechte: 7 } }); pruefe(`Unbrauchbare Meldung ${JSON.stringify(kaputt)}`, r.n, 7);
  }
  // Zwei Aufrufe im selben Zug rechnen nicht zweimal
  { const k = { lauf: { profil: { naechte: 14 }, dauerVorher: 7, zugSeit: 5, gespraech: [{ role: "user", content: "eine Woche länger" }] }, notieren() {} };
    const a = L(1, "wochen"); WK.dauerUebersetzen(a, k); pruefe("Zweiter Aufruf im selben Zug", a, { naechte: 14 }); }

  // Dasselbe Werkzeug auf der Hausseite
  { const k = (naechte) => ({ lauf: { profil: { monat: 5, naechte }, dauerVorher: naechte, zugSeit: 5, protokoll: [], gespraech: [{ role: "user", content: "eine Woche länger" }] }, notieren() {}, sperreAus() {}, freigabe: () => "suchen", standAnzeigen() {}, sichern() {}, logZeile() {} });
    const e = await WK.werkzeuge.reisedaten_aendern.call(WK, { ...L(1, "wochen"), nurPruefen: true }, k(7)); pruefe("reisedaten_aendern rechnet", e.ergebnis.naechte, 14);
    const o = await WK.werkzeuge.reisedaten_aendern.call(WK, { ...L(1, "wochen"), nurPruefen: true }, k(null)); pruefe("reisedaten_aendern fragt ohne Dauer", /insgesamt/.test(o.ergebnis.fehler || ""), true); }

  // Andere Rueckfragen bleiben stehen
  const l = { leseKonflikt: { feld: "personen", zug: 1 }, zugSeit: 1 };
  WK.dauerFragen && pruefe("Verdraengt keine andere Rueckfrage", [WK.dauerFragen({ lauf: l }, { streit: [9, 10] }), l.leseKonflikt.feld], [false, "personen"]);
  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
