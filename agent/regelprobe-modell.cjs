/* Regelprobe gegen das echte Modell (09.12.2026) - neue Saetze zu G11-G20, je ein Aufruf. node agent/regelprobe-modell.cjs
 *
 *   node agent/satzbank-modell.cjs            alle Saetze (ca. 96 Aufrufe)
 *   node agent/satzbank-modell.cjs --nur=ziel nur ein Bereich
 *
 * Ben: "Die Tests creditarm simulieren und am Ende die Auswertung geben."
 * Und: "Die Absprache zwischen Modell und Kern muss perfekt sein - das
 * Modell braucht eine gewisse Freiheit." Gemessen wird deshalb vor allem,
 * wie oft der Kern einen RICHTIGEN Wert des Modells blockiert.
 *
 * Je Satz genau EIN Aufruf an die Live-Schnittstelle (gpt-4.1-mini, wie im
 * echten Gespraech: Rolle auf dem Server, Stand und Fahrplan vom Kern,
 * stand_merken erzwungen). Danach laeuft die Antwort durch den echten Kern
 * wie im Zug: Kern liest selbst, dann stand_merken mit den Werten des
 * Modells. Keine Seite, keine Suche, keine Folgeaufrufe.
 */
const vm = require("vm");
const { laden, BANK } = require("./satzbank-daten.cjs");
const { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) });"
  + "var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);
const URL_API = "https://voyara-virid.vercel.app/api/agent";
const nur = (process.argv.find((x) => x.startsWith("--nur=")) || "").split("=")[1] || null;
// gpt-4.1-mini, USD je 1 Mio. Token (Stand der Preisliste des Modells)
const PREIS = { eingabe: 0.4, zwischengespeichert: 0.1, ausgabe: 1.6 };

// Der Stand, den man an dieser Stelle im Gespraech haette (damit der Fahrplan die passende Frage stellt)
const V = { vonPerson: {} };
const VORSTAND = {
  zeit: {},
  anreise: { monat: 10, vonPerson: { monat: true } },
  reisende: { monat: 10, vonPerson: { monat: true } },
  kinderAlter: { monat: 10, erwachsene: 2, kinder: 2, personen: 4, vonPerson: { monat: true, erwachsene: true, kinder: true } },
  ziel: { monat: 10, erwachsene: 2, kinder: 0, personen: 2, kinderAlter: [], vonPerson: { monat: true, erwachsene: true, kinder: true } },
  art: { monat: 10, erwachsene: 2, kinder: 0, personen: 2, kinderAlter: [], zielOffen: true, vonPerson: { monat: true, erwachsene: true, kinder: true } },
  dauer: { monat: 10, erwachsene: 2, kinder: 0, personen: 2, kinderAlter: [], zielId: "mallorca", typ: "hotel", artGenannt: true, vonPerson: { monat: true, erwachsene: true, kinder: true, zielId: true, typ: true } },
  flug: { monat: 10, naechte: 7, erwachsene: 2, kinder: 0, personen: 2, kinderAlter: [], zielId: "mallorca", typ: "hotel", artGenannt: true, vonPerson: { monat: true, naechte: true, zielId: true } },
  flugAb: { monat: 10, naechte: 7, erwachsene: 2, kinder: 0, personen: 2, kinderAlter: [], zielId: "mallorca", typ: "hotel", artGenannt: true, flug: true, vonPerson: { monat: true, naechte: true, flug: true } },
  verpflegung: { monat: 10, naechte: 7, erwachsene: 2, kinder: 0, personen: 2, kinderAlter: [], zielId: "mallorca", typ: "hotel", artGenannt: true, flug: true, flugAb: "Hamburg", flugKlasse: "economy", vorgehen: "top3", vonPerson: { monat: true, naechte: true, flug: true, flugAb: true } },
};
const themaVon = (fall) => fall.thema || ({ korrektur: "art", ausschluss: "ziel" }[fall.b]) || fall.b;

const sortiert = (x) => (Array.isArray(x) ? JSON.stringify([...x].map(String).sort()) : JSON.stringify(x ?? null));
const MODELLFELD = { personen: "personenGesamt", zielId: "ziel" };
const vergleiche = (p, soll) => Object.entries(soll).filter(([k, v]) => sortiert(p[k]) !== sortiert(v)).map(([k, v]) => `${k}: soll ${sortiert(v)}, ist ${sortiert(p[k])}`);


const J = (m) => WK.reisejahr(m);
const BANK2 = [
  { b: "zeit", du: "zwei tage vor silvester würden wir gern los", soll: { monat: 12, anreise: `${J(12)}-12-29` } },
  { b: "zeit", du: "am tag nach heiligabend", soll: { monat: 12, anreise: `${J(12)}-12-25` } },
  { b: "zeit", du: "direkt nach weinachten", soll: { monat: 12, anreise: `${J(12)}-12-26` } },
  { b: "zeit", du: "irgendwann über weihnachten", soll: { monat: 12 }, kein: ["anreise"] },
  { b: "zeit", du: "am valentinstag, das soll eine überraschung werden", soll: { monat: 2, anreise: `${J(2)}-02-14` } },
  { b: "flugAb", du: "ich wohne in rosenheim", soll: { flugAb: "München" } },
  { b: "flugAb", du: "wir kommen aus bielefeld", soll: { flugAb: "Hannover" } },
  { b: "flugAb", du: "am liebsten der nächste von lörrach aus", soll: { flugAb: "Zürich" } },
  { b: "flugAb", du: "von mainz aus bitte", soll: { flugAb: "Frankfurt" } },
  { b: "verpflegung", du: "welche klasse ist denn bequemer?", soll: { flugKlasse: "economy" }, kein: ["verpflegung"] },
  { b: "verpflegung", du: "eher halbpension. und wie teuer wäre business?", soll: { verpflegung: "halb", flugKlasse: "economy" } },
  { b: "dauer", du: "wie warm ist das meer im oktober auf mallorca?", soll: {}, kein: ["naechte"], art: "frage", keinFaq: true },
  { b: "dauer", du: "was ist eigentlich übermorgen für ein wochentag?", soll: {}, kein: ["naechte"], art: "frage", keinFaq: true },
  { b: "dauer", du: "kann ich kostenlos stornieren? sonst gern 10 nächte", soll: { naechte: 10 } },
  { b: "flug", du: "nee, wir fahren mit dem auto", soll: { flug: false } },
  { b: "art", du: "wir wollen abends selbst grillen und kochen", soll: { typ: "apartment" } },
];
const stubKern = (fall, p, thema) => ({ lauf: { profil: p, gespraech: [], protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [],
    nachrichtArt: "antwort", runde: 1, zugSeit: 77, gefragt: thema, zuletztGefragt: thema, gefragtVorher: thema },
  notieren(e, d) { this.lauf.protokoll.push({ ereignis: e, ...d }); },
  freigabe: () => "suchen", darf: () => false, logZeile() {}, sagen() {}, standAnzeigen() {}, sichern() {}, standKurz: () => "", antwortWerten() {},
  gespraechPush() {}, sagenUndMerken() {} });
const FRAGE = { zeit: "Wann soll es denn ungefähr losgehen? Ein Monat reicht mir erst mal.", art: "Soll es ein Hotel werden, eine Ferienwohnung, oder darf ich dir beides zusammen zeigen?",
  dauer: "Wie lange soll die Reise werden?", flug: "Soll ein Flug dazu, oder nur die Unterkunft?", flugAb: "Von welchem Flughafen soll es losgehen?",
  verpflegung: "Welche Verpflegung soll es sein - All Inclusive, Halbpension, nur Frühstück, oder ist dir das egal?" };
async function einFall(fall) {
  const thema = fall.b;
  const p = JSON.parse(JSON.stringify(VORSTAND[thema] || V));
  const kern = stubKern(fall, p, thema);
  kern.lauf.gespraech = [{ role: "assistant", content: FRAGE[thema] }, { role: "user", content: fall.du }];
  KN.lauf = kern.lauf;
  let stand = ""; try { stand = KN.standFuerModell(); } catch { stand = ""; }
  const koerper = { aufgabe: "agent", nachrichten: kern.lauf.gespraech, werkzeuge: WK.definitionen("suchen"), stand, werkzeugPflicht: "stand_merken" };
  let antwort = null;
  for (let v = 0; v < 2 && !antwort; v++) { try { const r = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(koerper) }); if (r.ok) antwort = await r.json(); } catch { /* nochmal */ } }
  if (!antwort) return { fall, fehler: true };
  const call = (antwort.tool_calls || []).find((t) => t.function?.name === "stand_merken");
  let args = {}; try { args = JSON.parse(call?.function?.arguments || "{}"); } catch { args = {}; }
  try { WK.antwortSelbstLesen(kern, thema, fall.du); } catch { /* weiter */ }
  try { await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, kern); } catch (e) { return { fall, args, fehler: e.message }; }
  const falsch = Object.entries(fall.soll).filter(([k, v]) => JSON.stringify(p[k] ?? null) !== JSON.stringify(v)).map(([k, v]) => `${k}: soll ${JSON.stringify(v)}, ist ${JSON.stringify(p[k] ?? null)}`);
  for (const k of fall.kein || []) if (p[k] != null && p[k] !== VORSTAND[thema]?.[k]) falsch.push(`${k} gesetzt (${JSON.stringify(p[k])})`);
  if (fall.art && args.nachricht_art !== fall.art) falsch.push(`Art ${args.nachricht_art} statt ${fall.art}`);
  if (fall.keinFaq && args.faq_eintrag) falsch.push(`FAQ-Eintrag ${args.faq_eintrag}`);
  const unbekannt = kern.lauf.flughafenUnbekannt || null;
  return { fall, args, falsch, unbekannt, alle: kern.lauf.protokoll.map((e) => e.ereignis + (e.feld ? ":" + e.feld : "") + (e.grund ? "(" + e.grund + ")" : "")), ereignisse: kern.lauf.protokoll.map((e) => e.ereignis).filter((e) => /flughafen|beleg_abgelehnt|verworfen|feiertag|anderes_thema|ort_/.test(e)) };
}
(async () => {
  const erg = [];
  for (let i = 0; i < BANK2.length; i += 4) erg.push(...await Promise.all(BANK2.slice(i, i + 4).map(einFall)));
  let gut = 0;
  for (const r of erg) {
    const ok = !r.fehler && !r.falsch.length;
    if (ok) gut++;
    const w = r.args?.wohnort ? ` wohnort=${JSON.stringify(r.args.wohnort)}` : "";
    if (!ok && process.argv.includes("--roh")) console.log("   args", JSON.stringify(r.args), "|", r.alle?.join(","));
    console.log(`${ok ? "OK  " : "ROT "} [${r.fall.b}] "${r.fall.du}"${ok ? "" : ` -> ${r.fehler || r.falsch.join("; ")}`}${w}${r.unbekannt ? " (Flughafen unbekannt gesagt)" : ""}${r.ereignisse?.length ? ` | ${r.ereignisse.join(",")}` : ""}`);
  }
  console.log(`\n${gut} von ${erg.length} richtig`);
  /* FAQ: zweite Lesung prueft Stichwort-Treffer (Modell als Pruefer) */
  console.log("\nFAQ-Pruefung (zweite Lesung):");
  let fg = 0, fn = 0;
  for (const [t, soll] of [["was ist morgen für ein wochentag?", 0], ["was ist eigentlich übermorgen für ein wochentag?", 0], ["wie warm ist das meer im oktober?", 0],
    ["welches datum ist nächsten freitag?", 0], ["kann ich kostenlos stornieren?", 1], ["fliegt ihr auch über weihnachten?", 1], ["gibt es an bord was zu essen?", 1]]) {
    const opt = vm.runInContext(`faqSuchen(${JSON.stringify(t)}).map((x) => x.frage)`, ctx);
    if (!opt.length) { console.log(`  (kein Stichwort-Treffer) "${t}"`); continue; }
    let wahl = null;
    try { const r = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aufgabe: "nachlesen", thema: "auswahl", frage: "Welcher dieser Eintraege aus den haeufigen Fragen beantwortet die Frage der Person wirklich? Ein Eintrag, der nur ein gleiches Wort enthaelt, zaehlt nicht.", antwort: t, davor: [], stand: "", optionen: opt }) }); const j = await r.json(); wahl = j?.gelesen?.wahl ?? null; } catch { wahl = null; }
    const ok = soll === 0 ? wahl === 0 : wahl > 0;
    fn++; if (ok) fg++;
    console.log(`  ${ok ? "OK " : "ROT"} "${t}" -> wahl ${wahl} (${wahl > 0 ? opt[wahl - 1] : "keiner"}) | Treffer: ${opt.join(" / ")}`);
  }
  console.log(`  ${fg} von ${fn} richtig`);
})();
