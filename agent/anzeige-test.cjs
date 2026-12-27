/* Anzeige = Stand = Suche (26.12.2026)
 * ------------------------------------------------------------------
 * Toms Lauf: "wobei lieber ohne krabi" - oben stand Krabi weiter unter
 * "Ziel"; "gerne von Dortmund" wurde still "guenstigster Flughafen".
 * Statt Einzelfaelle: zufaellige Gespraeche, nach JEDER Nachricht wird
 * geprueft, ob sich Anzeige, Suche und der Text fuers Modell widersprechen
 * und ob das Letztgesagte gilt. Modell nachgestellt, keine Kosten.
 *   node agent/anzeige-test.cjs        SAAT=5 N=3000 node agent/anzeige-test.cjs */
const fs = require("fs"), vm = require("vm");
const B = process.env.BASIS || "/Users/tom-gabrielmielicki/Desktop/Bachelor Arbeit/Website/";
/* Gegenprobe gegen einen frei waehlbaren Stand (17.11.2026).
   ------------------------------------------------------------------
   `--alt` nimmt wie bisher die Sicherung vom 15.11. Die enthaelt aber
   nur die damals geaenderten Dateien - wer eine Pruefung schreibt, die
   werkzeugkasten.js betrifft, probiert damit gegen die AKTUELLE Datei
   und kann gar nicht fehlschlagen. Genau das ist am 15.11. passiert und
   heute noch einmal.

   Deshalb: `--alt=_backup/17-11-ausweg/` prueft gegen den genannten
   Ordner. Wer eine neue Pruefung schreibt, nennt in ihrem Kommentar den
   Ordner, gegen den sie belegt ist. */
const altArg = null;
const alt = !!altArg;
const altOrdner = altArg && altArg.includes("=") ? altArg.split("=")[1] : "_backup/2026-11-15-favorit/";
const quelle = alt ? B + altOrdner.replace(/\/?$/, "/") : B;

const ctx = { console, window: { location: { search: "", href: "" }, addEventListener() {}, dispatchEvent() {} },
  document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null,
    createElement: () => ({ setAttribute() {}, append() {}, appendChild() {}, querySelector: () => null, classList: { add() {}, remove() {} }, style: {} }),
    head: { appendChild() {} },
    body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} } },
    documentElement: { classList: { add() {}, remove() {} } }, addEventListener() {} },
  location: { search: "", href: "" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {} }, setTimeout, clearTimeout,
  fetch: () => Promise.reject(new Error("kein Netz")),
  navigator: { userAgent: "test" }, matchMedia: () => ({ matches: false, addEventListener() {} }),
  URLSearchParams, URL, Date, JSON, Math, Promise, Intl,
  requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout,
  addEventListener() {}, removeEventListener() {}, screen: { width: 1440, height: 900 },
  innerWidth: 1440, innerHeight: 900, scrollTo() {}, getComputedStyle: () => ({ getPropertyValue: () => "" }) };
ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of ["data/ziele.js", "data/hotels.js", "data/inventory.js", "data/auswahl.js", "data/bildpfade.js",
  "data/faq.js", "data/bewertungen.js", "data/teilnoten.js", "agent/fluege.js", "FLUG", "agent/politik.js", "agent/werkzeugkasten.js", "agent/kern.js", "agent/absicherung.js"]) {
  /* Die Sicherung haelt nur die geaenderten Dateien, flach abgelegt.
     Alles andere kommt aus dem Projekt - sonst misst die Gegenprobe
     fehlende Dateien statt alten Code. */
  /* Auch Datendateien kommen aus der Sicherung, wenn sie dort liegen -
     sonst misst die Gegenprobe zu einem alten Code den neuen Katalog,
     und Pruefungen zur Ausstattung bestehen auf beiden Seiten (gefunden
     am 09.11.2026). */
  const flach = quelle + f.replace(/^(agent|data)\//, "");
  // Nur in der Gegenprobe: Ohne --alt ist `quelle` die Projektwurzel, und
  // der flache Name trifft dort andere Dateien (faq.js statt data/faq.js).
  if (f === "FLUG") { const c = fs.readFileSync(B + "components.js", "utf8"); const i = c.indexOf("const Flug = {"); vm.runInContext(c.slice(i, c.indexOf("\n};", i) + 3), ctx); continue; }
  const pfad = (alt && fs.existsSync(flach)) ? flach : B + f;
  try { vm.runInContext(fs.readFileSync(pfad, "utf8"), ctx, { filename: f }); }
  catch (e) { console.log("LADEFEHLER", f, e.message.slice(0, 160)); process.exit(2); }
}
vm.runInContext("this.PO=typeof Politik!=='undefined'?Politik:null;"
  + "this.AL=typeof AMENITY_LABELS!=='undefined'?AMENITY_LABELS:null;"
  + "this.WK=typeof Werkzeugkasten!=='undefined'?Werkzeugkasten:null;"
  + "this.KN=typeof Kern!=='undefined'?Kern:null;"
  // Die Kataloge sind `const` im Skript und haengen nicht am Kontext -
  // geholt wird deshalb ueber den Werkzeugkasten, von innen.
  + "this.KAT=Werkzeugkasten.katalog({ typ: 'hotel' });", ctx);
const { WK, KN, KAT, PO, AL } = ctx;
/* Seit 26.11.2026 ist die Saisonsperre aus. Pruefungen, deren Szenario
   die Sperre brauchte, um eng zu werden, laufen mit eingeschalteter Sperre
   - sie pruefen den Mechanismus, nicht die Saisonregel. */
const sperre = (an) => { try { vm.runInContext(`if (typeof SAISON_SPERRE !== "undefined") SAISON_SPERRE = ${an};`, ctx); } catch {} };

if (!WK || !KN) { console.log("Werkzeugkasten oder Kern nicht geladen"); process.exit(2); }
/* Umbau "Modell zuerst", Stufe 4 (08.12.2026): Antworten auf Fragen des
 * Kerns mit festen Moeglichkeiten liest das Modell (zweite Lesung), der
 * Kern liest nur gegen und fragt hoechstens einmal nach.
 *   node agent/auswahl-test.cjs */
let gut = 0, schlecht = 0;
const pruefe = (name, ist, soll) => {
  const a = JSON.stringify(ist), b = JSON.stringify(soll);
  if (a === b) gut++; else { schlecht++; console.log(`  FEHLT: ${name}\n    ist  ${a}\n    soll ${b}`); }
};
// Die zweite Lesung, nachgestellt: liefert, was der Fall vorgibt, und zaehlt die Aufrufe
let lesung = null, lesungen = 0;
// Ohne Absicherung: die zweite Lesung spielt hier keine Rolle
ctx.AgentPanel = { setSuggestions() {}, oeffnen() {}, platzMachen() {} };

const BEN5 = { monat: 12, anreise: "2026-12-18", naechte: 3, von: "2026-12-18", bis: "2026-12-21", kinder: 3, personen: 10, typ: "hotel", artGenannt: true,
  erwachsene: 7, kinderAlter: [5, 4, 17], vorgehen: "top3", richtung: "warm", zieleErlaubt: ["krabi", "kapstadt", "teneriffa", "marrakesch"], zielOffen: true, mindestGrad: 19,
  flug: true, flugAb: "Frankfurt", flugAbEgal: false, vonPerson: {} };
const kern = (p, text, frage) => ({ lauf: { profil: p, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: text }], protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [],
  nachrichtArt: "antwort", runde: 1, zugSeit: 7, gefragt: null, zuletztGefragt: frage, antwortAuf: frage, gefragtVorher: null, /* wie im echten Ablauf (26.12.2026) */ gesagt: [] },
  notieren() {}, standAnzeigen() {}, sagen() {}, sichern() {}, gespraechPush() {}, logZeile() {}, kuerzen() {}, darf: () => true, standKurz: () => "" });
const merke = async (text, args, frage, vor = {}) => {
  const p = JSON.parse(JSON.stringify({ ...BEN5, ...vor })), k = kern(p, text, frage);
  try { await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...args }, k); } catch (e) { console.log("FEHLER", e.stack.split("\n").slice(0,3).join(" | ")); schlecht++; return { fehler: e.message }; }
  return { p, k };
};



(async () => {
  let zweit = null, gelesen = 0;
  ctx.L = async (k) => { gelesen++; return zweit ? zweit(k) : null; };
  vm.runInContext("var Modell = { nachlesen: (k) => L(k) };", ctx);
  /* 0. Frage nach dem naechsten Flughafen (26.12.2026, Toms zweiter Lauf):
        immer eine Antwort, nie ein still gesetzter Flughafen */
  {
    const V = { monat: 3, naechte: 8, erwachsene: 2, kinder: 0, artEgal: true, artGenannt: true, richtung: "warm", zielOffen: true, zieleErlaubt: ["krabi", "kreta"], flug: true, vonPerson: {} };
    const nah = async (t, vor, l, art, args) => { const p = { ...JSON.parse(JSON.stringify(V)), ...vor }, k = kern(p, t, l?.auf || "flugAb"); Object.assign(k.lauf, l || {}); await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: art || "frage", ...args }, k);
      return { ab: p.flugAb || null, sagt: (k.lauf.abgeleitet || []).map((x) => x.satz).join(" "), l: k.lauf }; };
    for (const t of ["was ist denn am nächsten von dortmund? +", "was ist denn am nächsten von dortmund", "welcher flughafen ist denn der nächste von dortmund?", "wie weit ist düsseldorf von dortmund entfernt?", "und welcher ist näher an dortmund, köln oder düsseldorf?"])
      for (const args of [{}, { flugAb: "Düsseldorf" }, { flugAbEgal: true }]) for (const art of ["antwort", "frage"]) {
        const r = await nah(t, {}, null, art, args);
        pruefe(`Naehe beantwortet: ${t} ${JSON.stringify(args)} ${art}`, [r.ab, /Von Dortmund aus liegt Düsseldorf am nächsten \(etwa 64 km Luftlinie, Köln etwa 80 km\)/.test(r.sagt)], [null, true]);
      }
    let r = await nah("ist köln nicht näher?", { flugAb: "Düsseldorf" }, { ortGenannt: { name: "Dortmund", lat: 51.518, lon: 7.612 }, auf: "flugKlasse" });
    pruefe("Naehe: Ort aus dem Gespraech, Flughafen bleibt", [r.ab, /Dortmund.*Köln etwa 80 km.*Von dort suche ich auch/.test(r.sagt)], ["Düsseldorf", true]);
    r = await nah("welcher ist denn am nächsten?", {}); pruefe("Naehe ohne Ort: fragt nach dem Ort", [r.ab, !!r.l.flugNaheOffen], [null, true]);
    r = await nah("welcher ist am nächsten?", { flugAb: "Köln" }); pruefe("Naehe ohne Ort, Flughafen steht: sagt, was fehlt", [r.ab, /sobald du mir deinen Ort nennst/.test(r.sagt)], ["Köln", true]);
    zweit = (k) => (k.thema === "ort" ? { ort: "Bielefeld", lat: 52.02, lon: 8.53 } : null);
    r = await nah("welcher ist der nächste von bielefeld?", {}); pruefe("Naehe: Ort ohne Flughafen", [r.ab, /Von Bielefeld aus liegt Hannover/.test(r.sagt)], [null, true]);
    zweit = null;
    r = await nah("welcher ist der nächste von hintertupfingen?", {}); pruefe("Naehe: Ort unbekannt, ehrlich", [r.ab, /nicht sicher sagen/.test(r.sagt)], [null, true]);
    for (const t of ["welches hotel ist am nächsten am strand?", "wie weit ist das hotel vom flughafen entfernt?", "geht es auch nächste woche?"]) { r = await nah(t, { flugAb: "Köln" }, { auf: "verpflegung" }); pruefe(`Keine Flughafenfrage: ${t}`, [r.ab, r.sagt], ["Köln", ""]); }
    const L = { zugSeit: 7, naheGesagt: { zug: 7, namen: ["Düsseldorf", "Köln"] } };
    pruefe("Naehe: Modell wiederholt nicht, Rueckfrage bleibt", WK.flughafenNaeheStreichen("Von Dortmund aus ist Düsseldorf der nächste Flughafen. Soll ich Düsseldorf als nächsten Flughafen nehmen?", L).text, "Soll ich Düsseldorf als nächsten Flughafen nehmen?");
    for (const f of ["index", "results", "stay", "checkout", "faq", "info", "merkzettel"]) { const h = fs.readFileSync(B + f + ".html", "utf8"); pruefe(`Seitenwechsel ohne Luecke: ${f}.html`, [/rel = "expect"; warte\.href = "#seiteFertig"/.test(h), h.split('id="seiteFertig"').length], [true, 2]); }
  }
  for (const [t, p, soll] of [["am 3. Juni", { monat: 5, anreise: "2027-05-12", von: "2027-05-12", bis: "2027-05-19" }, 6], ["bis 3. Juni", { monat: 5, anreise: "2027-05-28" }, null], ["zurück am 3. Juni", { monat: 5, anreise: "2027-05-28" }, null], ["am 20. Mai", { monat: 5, anreise: "2027-05-12" }, null], ["doch lieber im Juni", { monat: 5, anreise: "2027-05-12" }, null], ["150 Euro", { monat: 5, anreise: "2027-05-12" }, null]])
    pruefe(`Neuer Tag im anderen Monat: "${t}"`, WK.datumWiderspruch(p, t, { auchFest: true })?.genannt ?? null, soll);
  /* 1. Feste Faelle: was es nicht gibt, wird nicht still zu "egal" */
  const VOR = { monat: 3, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, richtung: "warm", zielOffen: true, zieleErlaubt: ["krabi", "kapstadt"], flug: true, vonPerson: {} };
  const zug = async (t, a, f, vor = {}) => { const p = JSON.parse(JSON.stringify({ ...VOR, ...vor })), k = kern(p, t, f); await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...a }, k);
    return { p, l: k.lauf, sagt: [...(k.lauf.abgeleitet || []).map((x) => x.satz), ...(k.lauf.annahmeOffen || []).map((x) => x.text)].join(" ") }; };
  for (const [t, a, ab, re] of [
    ["gerne von Dortmund", { flugAbEgal: true }, "Düsseldorf", /^Ab Dortmund gibt es auf Voyara leider keine Flüge\. Am nächsten liegt Düsseldorf/],
    ["gerne von Dortmund", { flugAb: "Dortmund" }, "Düsseldorf", /^Ab Dortmund gibt es/], ["ab Dortmund", {}, "Düsseldorf", /^Ab Dortmund gibt es/],
    ["Bremen", { flugAb: "Bremen" }, "Hannover", /^Ab Bremen gibt es/], ["Leipzig wäre super", { flugAbEgal: true }, "Berlin", /^Ab Leipzig gibt es/],
    ["ich wohne in Bremen", { flugAb: "Hamburg" }, "Hannover", /^Von Bremen aus ist Hannover/], ["Hamburg", { flugAb: "Hamburg" }, "Hamburg", /^$/],
  ]) { const r = await zug(t, a, "flugAb"); pruefe(`Flughafen "${t}" ${JSON.stringify(a)}`, [r.p.flugAb, !!r.p.flugAbEgal, re.test(r.sagt)], [ab, false, true]); }
  for (const t of ["mir egal", "hauptsache günstig", "keine Ahnung", "such du aus"]) { const r = await zug(t, { flugAbEgal: true }, "flugAb"); pruefe(`Flughafen "${t}" bleibt egal`, [r.p.flugAb ?? null, r.p.flugAbEgal], [null, true]); }
  { const r = await zug("fliegt ihr auch ab Bremen?", { nachricht_art: "frage", frage_beantwortet: "nein" }, "flugAb"); pruefe("Eine Frage legt keinen Flughafen fest", [r.p.flugAb ?? null, !!r.p.flugAbEgal], [null, false]); }
  { const r = await zug("fliegt ihr auch ab Bremen?", { flugAb: "Bremen", frage_beantwortet: "teilweise" }, "flugAb"); pruefe("Auch wenn das Modell die Frage Antwort nennt", r.p.flugAb ?? null, null); }
  { const r = await zug("oder geht auch Karlsruhe", { flugAb: "Karlsruhe" }, "flugAb", { flugAb: "Hamburg" }); pruefe("Ein schon gewaehlter Flughafen bleibt", r.p.flugAb, "Hamburg"); }
  { const r = await zug("Kleinkleckersdorf", { flugAbEgal: true }, "flugAb"); pruefe("Ohne zweite Lesung bleibt es wie bisher", r.p.flugAbEgal, true); }
  for (const [ab, re] of [["Hamburg", /Am nächsten liegt Düsseldorf \(etwa 64 km Luftlinie\)\. Eingestellt bleibt erst mal Hamburg - sag Bescheid/], ["Düsseldorf", /Düsseldorf \(etwa 64 km Luftlinie\), das ist schon eingestellt/]]) {
    const r = await zug("mit Flug ab Dortmund", { flug: true, flugAb: "Dortmund" }, "anreise", { flugAb: ab }); pruefe(`Ab Dortmund, ${ab} steht: bleibt und wird gesagt`, [r.p.flugAb, re.test(r.sagt + JSON.stringify(r.l))], [ab, true]); }
  zweit = (k) => (k.thema === "egal" ? { egal: "nein", genannt: k.antwort } : null);
  { const r = await zug("Kleinkleckersdorf", { flugAbEgal: true }, "flugAb"); pruefe("Unbekannter Ort: fragen, nicht guenstigster", [r.p.flugAb ?? null, !!r.p.flugAbEgal, r.l.flughafenUnbekannt], [null, false, "Kleinkleckersdorf"]); }
  { const r = await zug("vegan", { verpflegungEgal: true }, "verpflegung"); pruefe("vegan ist nicht egal", [!!r.p.verpflegungEgal, r.l.nichtEgal?.genannt], [false, "vegan"]); }
  { const r = await zug("Campingplatz", { artEgal: true }, "art", { typ: undefined, artGenannt: undefined }); pruefe("Campingplatz ist nicht egal", [!!r.p.artEgal, r.l.nichtEgal?.genannt], [false, "Campingplatz"]); }
  { const vorher = gelesen; const r = await zug("egal", { verpflegungEgal: true }, "verpflegung"); pruefe("egal bleibt egal, ohne zweite Lesung", [r.p.verpflegungEgal, gelesen - vorher], [true, 0]); }
  zweit = () => ({ egal: "ja", genannt: null });
  { const r = await zug("machen wir vor Ort", { verpflegungEgal: true }, "verpflegung"); pruefe("Sagt die zweite Lesung egal, gilt es", r.p.verpflegungEgal, true); }
  zweit = null;
  /* Region gewechselt, Vorgabe aufgehoben, mehrere Verneinungen (26.12.2026, im Browser gefunden) */
  const FREI = { richtung: undefined, zielOffen: undefined, zieleErlaubt: undefined };
  for (const [t, a, soll] of [["oder doch lieber Teneriffa und Mallorca", ["teneriffa", "mallorca"], ["mallorca", "teneriffa"]], ["Kreta oder Mallorca", ["kreta", "mallorca"], ["kreta", "mallorca"]],
    ["gerne auch Mallorca und Teneriffa", ["mallorca", "teneriffa"], ["kreta", "mallorca", "teneriffa"]], ["Hotel bitte", ["mallorca", "teneriffa"], ["kreta"]]]) {
    const r = await zug(t, { zieleAuswahl: a, ...(/lieber/.test(t) ? { ziele_ersetzen: true } : {}) }, "ziel", { ...FREI, zielId: "kreta", monat: 5 }); pruefe(`Nach Kreta: "${t}"`, [...WK.zielListe(r.p)].sort(), soll); }
  for (const [t, soll] of [["Hotel, ohne Flug, aber nicht nach Marrakesch und nicht nach Kreta", ["kreta", "marrakesch"]], ["ohne Flug, gerne nach Kreta", []], ["keine Kinder, kein Flug, nicht Wien", ["wien"]], ["Gerne Kreta, aber Mallorca bitte nicht", ["mallorca"]], ["ohne Kinder, nach Kreta, Mallorca nicht", ["mallorca"]]])
    pruefe(`Abgelehnt in "${t}"`, [...KN.ausschlussLesen(t)].sort(), soll);
  // Alltagssaetze (26.12.2026): 19 davon galten faelschlich als Absage an die Region
  for (const [t, soll] of [["Kreta im Juni ohne Flug",""],["Mallorca Juni 1 Woche zu zweit Hotel ohne Flug",""],["Kreta ohne Kinder",""],["Nach Kreta aber nicht zu teuer",""],["Kreta aber nicht so touristisch",""],["Kreta kein Flug nötig",""],
["gerne Kreta wir haben keine Kinder",""],["Teneriffa hauptsache nicht zu kalt",""],["Mallorca muss aber nicht direkt am Strand sein",""],["Kreta wäre toll nur nicht im August",""],["Lissabon nicht länger als 5 Tage",""],["Kreta oder Mallorca Verpflegung brauchen wir nicht",""],["Kreta und bitte kein Hotel",""],["nach Wien und nicht mehr als 500 euro",""],["Kreta warum nicht",""],["Mallorca, wieso nicht",""],["Kreta nicht schlecht",""],["ich war noch nie auf Kreta",""],["Kreta kenne ich noch nicht, da will ich hin",""],["Kreta all inclusive ohne Schnickschnack",""],["Kreta ohne Verpflegung bitte",""],["Mallorca ohne Partymeile",""],["Barcelona, Flug brauche ich nicht",""],["ich weiß noch nicht ob Kreta oder Wien",""],["Kreta geht nicht anders",""],
["Kreta nicht","kreta"],["Kreta bitte nicht","kreta"],["Kreta lieber nicht","kreta"],["Kreta auf keinen Fall","kreta"],["Kreta kommt nicht in Frage","kreta"],["Kreta ist keine Option","kreta"],["Kreta raus","kreta"],["alles außer Kreta","kreta"],["alles ausser Kreta und Wien","kreta,wien"],["ohne Kreta","kreta"],["warm aber ohne Krabi","krabi"],["wobei lieber ohne krabi","krabi"],["nicht nach Kreta oder Wien","kreta,wien"],["Kreta möchte ich nicht","kreta"],["Kreta mag ich nicht so","kreta"],["Kreta nicht mehr","kreta"],["nach Kreta will ich nicht","kreta"],["kein Kreta","kreta"],["Kreta gefällt mir nicht","kreta"],["bloß nicht Mallorca","mallorca"],["Kreta kannst du weglassen","kreta"],["Kreta nicht, zu teuer","kreta"],["nicht schon wieder Mallorca","mallorca"]]) pruefe(`Abgelehnt in "${t}"`, [...KN.ausschlussLesen(t)].sort().join(","), soll);
  // Fragt der Kern zum Betrag nach, geht der Rest der Nachricht nicht verloren
  for (const [t, betrag, soll] of [["Mallorca Juni zu zweit, max 200 euro insgesamt, 5 Sterne", 200, "Mallorca Juni zu zweit, 5 Sterne"], ["120 euro pro nacht und halbpension", 120, "und halbpension"], ["max 1.500 € insgesamt", 1500, null], ["so 70 euro", 70, null], ["bis 100 Euro pro Nacht bitte", 100, null]]) {
    const l = {}; KN.restMerken.call({ lauf: l, notieren() {} }, t, KN.betragMuster(betrag)); pruefe(`Rest von "${t}"`, l.mitgesagt, soll); }
  for (const [f, wert, neu] of [["verpflegung", "halb", { verpflegungEgal: true }], ["mindestbewertung", 4.5, { bewertungEgal: true }], ["budgetGesamt", 2500, { preisEgal: true }], ["maxStrand", 0.5, { strandEgal: true }], ["mindestSterne", 5, {}]]) {
    const vor = { ...VOR, ...FREI, monat: 5, zielId: "kreta", flug: false, [f]: wert }, nach = { ...vor, ...neu }; delete nach[f];
    const s = WK.aenderungsSatz(nach, vor, [Object.keys(neu)[0], f].filter(Boolean)); pruefe(`Aufgehoben ${f}: ganzer Satz`, !s || (/^Ohne /.test(s) && !/undefined|null|NaN/.test(s)), true); if (process.env.ZEIG) console.log("   ", s); }
  for (const [t, f, soll] of [["Ferienwohnung ist auch ok", "verpflegung", [null, true]], ["beides", "art", [null, true]], ["ist mir egal", "verpflegung", ["hotel", false]]]) { const r = await zug(t, { artEgal: true }, f); pruefe(`Nach Hotel: "${t}"`, [r.p.typ ?? null, !!r.p.artEgal], soll); }
  { const r = await zug("Türkei", { ziel: "tuerkei" }, "ziel", { richtung: undefined, zielOffen: undefined, zieleErlaubt: undefined }); pruefe("Ort so geschrieben wie gesagt", /^Türkei gibt es/.test(r.sagt), true); }
  { const g = WK.guenstigsterFlughafen(["kreta"], null), b = WK.guenstigsterFlughafen(["kreta"], null, "business"); pruefe("Flugpreis in der gewaehlten Klasse", [b.ab, b.preis], [g.ab, Math.round(g.preis * 1.8)]); }

  /* 2. Zufaellige Gespraeche */
  vm.runInContext("this.ZNI=ZIEL_NACH_ID;this.ZI=ZIELE", ctx);
  const ids = ctx.ZI.map((z) => z.id), nm = (i) => ctx.ZNI[i].name;
  let zf = +process.env.SAAT || 7; const z = () => { zf = (zf + 0x6D2B79F5) | 0; let t = Math.imul(zf ^ (zf >>> 15), 1 | zf); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const w = (l) => l[Math.floor(z() * l.length)];
  const n2 = (k) => [...ids].sort(() => z() - 0.5).slice(0, k);
  const SCH = [
    () => { const m = w(["Januar","März","Mai","Juli","Oktober"]); return [m, { monat: { Januar: 1, März: 3, Mai: 5, Juli: 7, Oktober: 10 }[m] }, "zeit"]; },
    () => ["eher warm", { richtung: "warm" }, "ziel"], () => ["lieber kalt", { richtung: "kalt" }, "ziel"], () => ["ans Meer", { richtung: "meer" }, "ziel"],
    () => { const [i] = n2(1); return [`lieber ohne ${nm(i)}`, { zieleAus: [i] }, w(["flug", "verpflegung", "ziel"])]; },
    () => { const [i, j] = n2(2); return [`nicht ${nm(i)} und nicht ${nm(j)}`, { zieleAus: [i, j] }, "ziel"]; },
    () => { const [i] = n2(1); return [`doch lieber nach ${nm(i)}`, { ziel: i }, "ziel"]; },
    () => { const [i, j] = n2(2); return [`${nm(i)} oder ${nm(j)}`, { zieleAuswahl: [i, j] }, "ziel"]; },
    () => { const v = w(["halb", "ai", "fruehstueck"]); return [{ halb: "Halbpension", ai: "All Inclusive", fruehstueck: "Frühstück" }[v], { verpflegung: v }, "verpflegung"]; },
    () => ["Verpflegung ist egal", { verpflegungEgal: true }, "verpflegung"],
    () => { const v = w([80, 120, 200]); return [`bis ${v} Euro pro Nacht`, { maxPreis: v }, "preis"]; }, () => { const v = w([1500, 4000]); return [`insgesamt ${v} Euro`, { budgetGesamt: v }, "preis"]; }, () => ["Preis ist egal", { preisEgal: true }, "preis"],
    () => ["Ferienwohnung", { typ: "apartment" }, "art"], () => ["Hotel", { typ: "hotel" }, "art"], () => ["beides ist ok, egal", { artEgal: true }, "art"],
    () => ["mindestens 4,5 Bewertung", { mindestbewertung: 4.5 }, "bewertung"], () => ["Bewertung egal", { bewertungEgal: true }, "bewertung"], () => ["4 Sterne", { mindestSterne: 4 }, "bewertung"],
    () => ["nah am Strand, 500 m", { maxStrandMeter: 500 }, "ausstattung"], () => ["Strand ist egal", { strandEgal: true }, "ausstattung"], () => ["mit Pool", { ausstattung: ["pool"] }, "ausstattung"],
    () => ["mit Flug", { flug: true }, "flug"], () => ["doch ohne Flug", { flug: false }, "flug"], () => { const f = w(["Hamburg", "München"]); return [`ab ${f}`, { flugAb: f }, "flugAb"]; }, () => ["Flughafen egal", { flugAbEgal: true }, "flugAb"], () => ["Business", { flugKlasse: "business" }, "flugKlasse"],
    () => { const v = w([5, 7, 14]); return [`${v} Nächte`, { naechte: v }, "dauer"]; }, () => { const v = w([1, 2, 4]); return [`${v} Erwachsene`, { erwachsene: v, kinder: 0 }, "reisende"]; },
  ];
  const fehl = {}; const F = (art, d) => { (fehl[art] ||= []).push(d); };
  const N = +process.env.N || 1200; let zuege = 0;
  for (let i = 0; i < N; i++) {
    let p = { vonPerson: {} }; const weg = [];
    for (let s = 0; s < 9; s++) {
      const [t, a, f] = w(SCH)(); weg.push(t); zuege++;
      const vorher = JSON.parse(JSON.stringify(p));
      const k = kern(p, t, f); k.FESTE_FELDER = KN.FESTE_FELDER; k.lauf.lageFuer = "x"; const fest = KN.festeWerte.call(k); try { await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...a }, k); } catch (e) { F("absturz", e.message + " | " + weg.join(" > ")); break; }
      KN.festeWerteSichern.call(k, fest);   // wie am Ende jedes echten Zugs
      if (/undefined|NaN|\bnull\b/.test([k.lauf.aenderungSatz, ...(k.lauf.annahmeOffen || []).map((x) => x.text), ...(k.lauf.abgeleitet || []).map((x) => x.satz)].join(" "))) F("platzhalter_im_satz", `${k.lauf.aenderungSatz} || ${weg.join(" > ")}`);
      const e = PO.eckdaten(p), v = (x) => e.filter((y) => y.feld === x).map((y) => y.wert), ort = weg.join(" > ");
      const ziel = v("Ziel")[0] || "", nicht = v("Nicht")[0] || "";
      const drin = ids.filter((x) => ziel.includes(nm(x))), aus = ids.filter((x) => nicht.includes(nm(x)));
      if (drin.some((x) => aus.includes(x))) F("in_ziel_und_nicht", ort);
      const such = WK.zielListe(p, { nurInSaison: true });
      if (drin.length && JSON.stringify([...drin].sort()) !== JSON.stringify([...such].sort())) F("ziel_ungleich_suche", `${ziel} || sucht ${such.map(nm)} || ${ort}`);
      if (!drin.length && such.length && !aus.length && !(p.richtung && !p.monat)) F("ziel_fehlt", `${ziel} || sucht ${such.map(nm)} || ${ort}`);
      let st = ""; try { st = KN.standKurz.call({ lauf: { ...k.lauf, profil: p } }); } catch (x) { st = ""; F("standKurz_fehler", x.message); }
      const ohneNicht = st.replace(/NICHT [^;]*/g, ""); for (const x of p.zieleAus || []) if (ohneNicht.includes(nm(x))) { F("modellstand_nennt_ausgeschlossenes", st.slice(0, 200) + " || " + ort); break; }
      for (const x of new Set(e.map((y) => y.feld))) if (!["Muss", "Wichtig"].includes(x) && v(x).length > 1) F("feld_doppelt:" + x, `${v(x)} || ${ort}`);
      if (v("Note").length && v("Bewertung").length) F("note_und_egal", ort);
      if (p.verpflegung && p.verpflegungEgal) F("essen_und_egal", ort);
      if ((p.maxPreis || p.budgetGesamt) && p.preisEgal) F("preis_und_egal", ort);
      if (p.flugAb && p.flugAbEgal) F("flugab_und_egal", ort);
      if (a.verpflegungEgal && p.verpflegung) F("egal_kommt_nicht_an:essen", `${p.verpflegung} || ${ort}`);
      if (a.preisEgal && (p.maxPreis || p.budgetGesamt)) F("egal_kommt_nicht_an:preis", ort);
      if (a.bewertungEgal && p.mindestbewertung) F("egal_kommt_nicht_an:bewertung", ort);
      if (a.strandEgal && p.maxStrand != null) F("egal_kommt_nicht_an:strand", ort);
      if (a.flugAbEgal && p.flugAb && p.flugAb === vorher.flugAb) F("egal_kommt_nicht_an:flugAb", ort);
      for (const [fa, fp] of [["verpflegung","verpflegung"],["maxPreis","maxPreis"],["budgetGesamt","budgetGesamt"],["typ","typ"],["mindestbewertung","mindestbewertung"],["mindestSterne","mindestSterne"],["flug","flug"],["flugAb","flugAb"],["naechte","naechte"],["erwachsene","erwachsene"],["ziel","zielId"],["monat","monat"]]) if (a[fa] != null && p[fp] !== a[fa]) (fa === "ziel" && p.zielVorgemerkt === a.ziel) || F("wert_kommt_nicht_an:" + fa, `${a[fa]}->${p[fp]} [${Object.keys(k.lauf).filter((q)=>/frage|konflikt|offen|vorschlag|verworfen/i.test(q)&&k.lauf[q]).map((q)=>q+":"+JSON.stringify(k.lauf[q]).slice(0,90))}] || ${ort}`);
      if (a.zieleAus && a.zieleAus.some((x) => !(p.zieleAus || []).includes(x))) F("wert_kommt_nicht_an:zieleAus", ort);
      if (a.artEgal && p.typ) F("egal_kommt_nicht_an:art", ort);
      if (a.zieleAuswahl && !p.zieleVorgemerkt && !k.lauf.zielKonflikt && a.zieleAuswahl.some((x) => !(p.zieleAus || []).includes(x) && !WK.zielListe(p).includes(x))) F("wert_kommt_nicht_an:zieleAuswahl", `sucht ${WK.zielListe(p).map(nm)} || ${ort}`);
      if (a.ziel && (p.zieleAus || []).includes(a.ziel)) F("ziel_bleibt_ausgeschlossen", ort);
    }
  }
  for (const [k, l] of Object.entries(fehl)) { schlecht += 1; console.log(`  WIDERSPRUCH ${k}: ${l.length}`); [...l].sort((a, b) => a.length - b.length).slice(0, 3).forEach((x) => console.log("     " + x.slice(0, 420))); }
  gut += zuege;
  console.log(`${gut} richtig, ${schlecht} falsch (${N} Gespraeche, ${zuege} Nachrichten)`);
  process.exit(schlecht ? 1 : 0);
})();
