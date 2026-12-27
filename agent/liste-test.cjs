/* Verstanden-Liste und eigene Entscheidungen, allgemein (26.12.2026)
 * ------------------------------------------------------------------
 * Tom: "dass generell solche Sachen nicht vorkommen ... nicht immer nur
 * fuer den Kontext testen, den wir da jetzt hatten mit Krabi".
 *  A  Jede Zeile der Liste: setzen, aendern, aufheben, wieder setzen, aus
 *     vielen Ausgangslagen. Das Alte verschwindet, das Neue steht da, und
 *     keine andere Zeile aendert sich, ohne dass der Agent etwas dazu sagt.
 *  B  Jede Region einzeln: ausschliessen, wieder zulassen.
 * Modell nachgestellt, keine Kosten.   node agent/liste-test.cjs */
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
  let zf = +process.env.SAAT || 3; const z = () => { zf = (zf + 0x6D2B79F5) | 0; let t = Math.imul(zf ^ (zf >>> 15), 1 | zf); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  vm.runInContext("var Modell = { nachlesen: async () => null };this.ZNI=ZIEL_NACH_ID;this.ZI=ZIELE", ctx);
  const ids = ctx.ZI.map((x) => x.id), nm = (i) => ctx.ZNI[i].name;
  /* [Zeile, Frage, [[was die Person sagt, was das Modell meldet, was dastehen muss (null = Zeile weg)], ...]] */
  const M = [
    ["Zeit", "zeit", [["Mai", { monat: 5 }, /^Mai$/], ["doch lieber September", { monat: 9 }, /^September$/], ["Juli oder August", { monate: [7, 8] }, /Juli.*August/], ["dann Juni", { monat: 6 }, /^Juni$/]]],
    ["Dauer", "dauer", [["5 Nächte", { naechte: 5 }, /^5 /], ["doch 10 Nächte", { naechte: 10 }, /^10 /], ["eine Woche länger", { dauer_aenderung: { art: "laenger", zahl: 1, einheit: "wochen" } }, /^17 /], ["zwei Wochen", { wochen: 2 }, /^14 /]]],
    ["Wer", "reisende", [["2 Erwachsene, keine Kinder", { erwachsene: 2, kinder: 0 }, /^2 Erw\. \+ keine Kinder$/], ["doch 2 Erwachsene und 1 Kind, 6 Jahre", { erwachsene: 2, kinder: 1, kinderAlter: [6] }, /^2 Erw\. \+ 1 Kind \(6 J\.\)$/], ["zwei Kinder, 4 und 9", { erwachsene: 2, kinder: 2, kinderAlter: [4, 9] }, /^2 Erw\. \+ 2 Kinder \(4, 9 J\.\)$/], ["die Kinder bleiben zuhause, 2 Erwachsene", { erwachsene: 2, kinder: 0 }, /^2 Erw\. \+ keine Kinder$/], ["wir sind doch 4 Erwachsene, keine Kinder", { erwachsene: 4, kinder: 0 }, /^4 Erw\. \+ keine Kinder$/]]],
    ["Zimmer", "zimmer", [["2 Zimmer bitte", { zimmer: 2 }, /^2$/], ["doch 3 Zimmer", { zimmer: 3 }, /^3$/], ["ein Zimmer reicht", { zimmer: 1 }, null]], { erwachsene: 4, kinder: 0, personen: 4 }],
    ["Art", "art", [["Hotel", { typ: "hotel" }, /^Hotel$/], ["doch Ferienwohnung", { typ: "apartment" }, /^Ferienwohnung$/], ["beides ist ok, egal", { artEgal: true }, /^Hotels und/], ["dann doch Hotel", { typ: "hotel" }, /^Hotel$/]]],
    ["Essen", "verpflegung", [["Halbpension", { verpflegung: "halb" }, /^Halbpension/], ["lieber All Inclusive", { verpflegung: "ai" }, /^All/], ["Verpflegung ist egal", { verpflegungEgal: true }, null], ["nur Frühstück", { verpflegung: "fruehstueck" }, /Frühstück/]], { typ: "hotel", artGenannt: true }],
    ["Bis", "preis", [["bis 120 Euro pro Nacht", { maxPreis: 120 }, /^120 /], ["doch 180 Euro pro Nacht", { maxPreis: 180 }, /^180 /], ["Preis ist egal", { preisEgal: true }, null], ["bis 90 Euro pro Nacht", { maxPreis: 90 }, /^90 /]]],
    ["Budget", "preis", [["insgesamt 3000 Euro", { budgetGesamt: 3000 }, /^3000 /], ["insgesamt doch 4000 Euro", { budgetGesamt: 4000 }, /^4000 /], ["Preis ist egal", { preisEgal: true }, null], ["insgesamt 5000 Euro", { budgetGesamt: 5000 }, /^5000 /]]],
    ["Sterne", "bewertung", [["mindestens 4 Sterne", { mindestSterne: 4 }, /ab 4/], ["doch 5 Sterne", { mindestSterne: 5 }, /ab 5/], ["Sterne sind egal", { bewertungEgal: true }, null], ["3 Sterne reichen", { mindestSterne: 3 }, /ab 3/]], { typ: "hotel", artGenannt: true }],
    ["Note", "bewertung", [["Bewertung ab 4,5", { mindestbewertung: 4.5 }, /4,5/], ["Bewertung ab 4,2 reicht", { mindestbewertung: 4.2 }, /4,2/], ["Bewertung ist egal", { bewertungEgal: true }, null], ["Bewertung ab 4,7", { mindestbewertung: 4.7 }, /4,7/]]],
    ["Strand", "ausstattung", [["höchstens 500 m zum Strand", { maxStrandMeter: 500 }, /500 m|1 km/, /1 km/], ["200 m zum Strand", { maxStrandMeter: 200 }, /200 m/], ["Strand ist egal", { strandEgal: true }, /^egal$/], ["höchstens 1000 m zum Strand", { maxStrandMeter: 1000 }, /1 km|1000 m/]]],
    ["Flug", "flug", [["mit Flug", { flug: true }, /^ja/], ["ohne Flug", { flug: false }, /^nein$/], ["doch mit Flug", { flug: true }, /^ja/]]],
    ["Flug", "flugAb", [["ab Hamburg", { flugAb: "Hamburg" }, /ab Hamburg/], ["doch ab München", { flugAb: "München" }, /ab München/], ["Flughafen ist egal", { flugAbEgal: true }, /günstigster Flughafen/], ["ab Berlin", { flugAb: "Berlin" }, /ab Berlin/]], { flug: true }],
    ["Flug", "flugKlasse", [["Economy", { flugKlasse: "economy" }, /Economy/], ["doch Business", { flugKlasse: "business" }, /Business/], ["Premium Economy", { flugKlasse: "premium" }, /Premium Economy/]], { flug: true, flugAb: "Berlin" }],
    ["Anreise", "anreise", [["am 12. Mai", { anreise: "2027-05-12" }, /12\.05/], ["doch am 20. Mai", { anreise: "2027-05-20" }, /20\.05/]], { monat: 5, naechte: 7 }],
    ["Ziel", "ziel", [["Kreta", { ziel: "kreta" }, /^Kreta$/], ["doch Mallorca", { ziel: "mallorca" }, /^Mallorca$/], ["Wien oder Barcelona", { zieleAuswahl: ["wien", "barcelona"], ziele_ersetzen: true }, /^(Wien und Barcelona|Barcelona und Wien)$/], ["Ziel ist egal", { zielOffen: true }, /alle Regionen/], ["ans Meer", { richtung: "strand" }, /Meer|Strand/i], ["nach Kapstadt", { ziel: "kapstadt" }, /^Kapstadt$/]], { monat: 5 }],
  ];
  // Mischzeilen: Anreise steht je nach Stand als "Anreise" oder "Daten"
  const ZEILE = (e, f) => e.filter((x) => (f === "Anreise" ? ["Anreise", "Daten"] : [f]).includes(x.feld)).map((x) => x.wert);
  // Zeilen, die zusammengehoeren: Aendert sich die eine, darf die andere mitgehen
  const PAAR = { Bis: ["Budget", "Preis"], Budget: ["Bis", "Preis"], Anreise: ["Zeit", "Daten", "Dauer"], Zeit: ["Daten", "Anreise"], Dauer: ["Daten"], Sterne: ["Bewertung", "Note"], Note: ["Bewertung", "Sterne"], Ziel: ["Nicht"], Zimmer: [], Strand: ["Muss"] };
  // Woran man erkennt, dass ein Satz diese Zeile wirklich betrifft
  const WORT = { Ziel: /region|ziel|nur in|suche ich/i, Nicht: /ohne|nicht|region/i, Art: /hotel|wohnung/i, Zeit: /januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|monat/i, Wer: /erwachsen|kind|person|reis/i, Zimmer: /zimmer/i, Daten: /\d\.|tag|flexib|anreise/i, Anreise: /\d\.|tag|anreise/i, Dauer: /nächte|nacht|woche/i, Flug: /flug|flieg|business|economy|ab [A-ZÄÖÜ]/, Strand: /strand/i, Sterne: /stern/i, Note: /note|bewertung/i, Essen: /pension|inclusive|frühstück|verpfleg|essen/i, Budget: /€|budget|preis/i, Bis: /€|budget|preis/i, Preis: /€|budget|preis/i, Bewertung: /note|bewertung|stern/i, Muss: /./, Wichtig: /./ };
  const fehl = {}; const F = (art, d) => (fehl[art] ||= new Map()).set(d, (fehl[art].get(d) || 0) + 1); let schritte = 0;
  const einZug = async (p, t, a, frage) => {
    const k = kern(p, t, frage); k.FESTE_FELDER = KN.FESTE_FELDER; k.lauf.lageFuer = "x"; const fest = KN.festeWerte.call(k), er = []; k.notieren = (e, d) => er.push(e + JSON.stringify(d || {}).slice(0, 90));
    await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...a }, k); KN.festeWerteSichern.call(k, fest);
    const l = k.lauf; return { er, sagt: [l.aenderungSatz, l.uebernahmeSatz, ...(l.abgeleitet || []).map((x) => x.satz), ...(l.annahmeOffen || []).map((x) => x.text || x)].filter(Boolean).join(" "), fragt: !!(l.zielKonflikt || l.datumWiderspruch || l.nichtEgal || l.flughafenUnbekannt || l.standWiderspruch) };
  };
  const zeig = (o) => JSON.stringify(o).slice(0, 200);
  const START = Array.from({ length: +process.env.N || 5 }, (_, i) => i);
  for (const i of START) for (const [feld, frage, folge, vor] of M) {
    // Ausgangslage: zufaellige Teilmenge der anderen Angaben, auf dem echten Weg eingetragen
    const p = { vonPerson: {}, flexibel: true, ...JSON.parse(JSON.stringify(vor || {})) }; const weg = [];
    if (i) for (const [f2, fr2, fo2, v2] of M) { if (f2 === feld || (PAAR[feld] || []).includes(f2) || z() < 0.45) continue; const [t, a] = fo2[Math.floor(z() * fo2.length)]; weg.push(t); Object.entries(v2 || {}).forEach(([x, y]) => { if (p[x] == null) p[x] = y; }); await einZug(p, t, a, fr2); }
    Object.assign(p, JSON.parse(JSON.stringify(vor || {})));
    for (const [t, a, soll, sagt] of folge) {
      schritte++; const vorher = PO.eckdaten(p); let r; try { r = await einZug(p, t, a, frage); } catch (e) { F("absturz", e.message + " bei " + t); break; }
      const nach = PO.eckdaten(p), ist = ZEILE(nach, feld), lage = ` | "${t}" ${i ? "nach " + weg.join(" > ") : "(leer)"}`;
      const gut1 = soll === null ? !ist.length : ist.length === 1 && soll.test(ist[0]);
      if (!gut1 && !r.fragt) F(`${feld}: "${t}"`, `steht: ${zeig(ist)}, soll ${soll}${r.sagt ? " SAGT: " + r.sagt.slice(0, 160) : ""}${lage}`);
      if (sagt && ist[0] && !/500 m/.test(ist[0]) && !sagt.test(r.sagt)) F(`${feld}: gerundet ohne Ansage`, `${ist}${lage}`);
      const als = (e) => { const o = {}; e.forEach((x) => (o[x.feld] ||= []).push(x.wert)); return o; }, A = als(vorher), B2 = als(nach);
      for (const x of new Set([...Object.keys(A), ...Object.keys(B2)])) if (x !== feld && !(PAAR[feld] || []).includes(x) && zeig(A[x] || null) !== zeig(B2[x] || null) && !(WORT[x] || /./).test(r.sagt) && !r.fragt) F(`STILL ${feld} aendert ${x}`, `${zeig(A[x] || null)} wird ${zeig(B2[x] || null)}${lage}`);
      weg.push(t);
    }
  }
  /* Ziel loesen: nur, wenn die Person vom Ziel spricht; dann immer mit Satz */
  for (const [t, a, frage, vor, ziel, satz] of [
    ["Ziel ist doch egal", { zielOffen: true }, "preis", { zielId: "kreta" }, /alle Regionen/, /nicht mehr nur in Kreta, sondern in allen Regionen/],
    ["egal", { zielOffen: true }, "ziel", { zieleAuswahl: ["wien", "kreta"] }, /alle Regionen/, /nicht mehr nur in Wien und Kreta/],
    ["doch lieber in die Berge", { richtung: "berge" }, "preis", { zielId: "kreta" }, /^in die Berge: /, /nicht mehr nur in Kreta, sondern in den Bergen/],
    ["doch lieber irgendwo warm", { richtung: "warm" }, "flug", { zielId: "lappland" }, /^eher warm: /, /nicht mehr nur in Lappland, sondern in den warmen/],
    ["Preis ist egal", { preisEgal: true, zielOffen: true }, "preis", { zielId: "kreta" }, /^Kreta$/, null], ["egal", { zielOffen: true, verpflegungEgal: true }, "verpflegung", { zielId: "kreta" }, /^Kreta$/, null],
    ["lieber nah am Strand", { richtung: "strand" }, "ausstattung", { zielId: "barcelona" }, /^Barcelona$/, null], ["hauptsache warm", { richtung: "warm" }, "preis", { zielId: "kreta" }, /^Kreta$/, null],
    ["doch lieber ans Meer", { richtung: "strand" }, "preis", { zielId: "kreta" }, /^Kreta$/, null], ["Kreta, doch lieber ans Meer", { richtung: "strand", ziel: "kreta" }, "ziel", { zielId: "wien" }, /^Kreta$/, null],
  ]) { schritte++; const p = { vonPerson: { zielId: !!vor.zielId, zieleAuswahl: !!vor.zieleAuswahl }, flexibel: true, monat: 5, ...vor }, r = await einZug(p, t, a, frage), i = ZEILE(PO.eckdaten(p), "Ziel"); if (i.length !== 1 || !ziel.test(i[0]) || (satz ? !satz.test(r.sagt) : /nicht mehr nur/.test(r.sagt))) F("Ziel loesen", `"${t}" steht ${zeig(i)} SAGT ${r.sagt.slice(0, 200)}`); if (process.env.SATZ) console.log(`${t}: ${r.sagt}`); }
  /* Jede Richtung in jedem Monat: der Satz passt zur Richtung */
  for (const th of PO.THEMEN) for (let monat = 1; monat <= 12; monat++) {
    schritte++; const p = { vonPerson: {}, flexibel: true, monat }, r = await einZug(p, th.woerter[0], { richtung: th.id }, "ziel"), istTemp = ["warm", "kalt"].includes(th.id);
    if (/(Warm|Kalt) heißt/.test(r.sagt) && !new RegExp(`^${th.id}`, "i").test(r.sagt) || (!istTemp && (!r.sagt || WK.spanneRueckfrage(p, {})))) F("Begruendung passt nicht zur Richtung", `${th.id} im Monat ${monat}: ${r.sagt.slice(0, 160)}`);
    if (process.env.SATZ && monat === 5) console.log(`[${th.id}] ${r.sagt}`);
  }
  /* B. Jede Region: raus und wieder rein, bei Richtung, Auswahl und offenem Ziel */
  for (const id of ids) for (const [name, vor] of [["Richtung", { monat: 5, richtung: "strand", zielOffen: true, zieleErlaubt: [...ids] }], ["Auswahl", { monat: 5, zieleAuswahl: [id, ...ids.filter((x) => x !== id).slice(0, 2)] }], ["offen", { monat: 5, zielOffen: true }], ["fest", { monat: 5, zielId: id }]]) {
    const p = { vonPerson: {}, ...JSON.parse(JSON.stringify(vor)) }; const zl = (f) => ZEILE(PO.eckdaten(p), f).join(" ");
    for (const [t, a, drin] of [[`lieber ohne ${nm(id)}`, { zieleAus: [id] }, false], [`${nm(id)} ist doch ok`, { ziel: id }, true], [`ne, doch nicht ${nm(id)}`, { zieleAus: [id] }, false]]) {
      schritte++; await einZug(p, t, a, "verpflegung"); const such = WK.zielListe(p, { nurInSaison: true });
      if (drin ? !(zl("Ziel").includes(nm(id)) && !zl("Nicht").includes(nm(id)) && such.includes(id)) : (zl("Ziel").includes(nm(id)) || !zl("Nicht").includes(nm(id)) || such.includes(id))) F(`Region ${name}: ${drin ? "wieder rein" : "raus"}`, `"${t}" Ziel: ${zl("Ziel").slice(0, 90)} | Nicht: ${zl("Nicht")} | sucht ${such.length}`);
    }
  }
  for (const [k, m] of Object.entries(fehl)) { schlecht++; const l = [...m.keys()].sort((a, b) => a.length - b.length); console.log(`  ${k}: ${l.length}x`); l.slice(0, +process.env.ZEIG || 2).forEach((x) => console.log("     " + x.slice(0, 460))); }
  gut += schritte; console.log(`${gut} richtig, ${schlecht} falsch (${schritte} Aenderungen)`); process.exit(schlecht ? 1 : 0);
})();
