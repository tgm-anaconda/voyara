/* Bens fuenfter Lauf (09.12.2026): Grundsaetze G11 bis G15 an seinen Faellen. node agent/durchlauf5-test.cjs */
const fs = require("fs"), vm = require("vm");
const B = "/Users/tom-gabrielmielicki/Desktop/Bachelor Arbeit/Website/";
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

const ctx = { console, window: {},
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
  "data/faq.js", "data/bewertungen.js", "data/teilnoten.js", "agent/fluege.js", "agent/politik.js", "agent/werkzeugkasten.js", "agent/kern.js"]) {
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
  nachrichtArt: "antwort", runde: 1, zugSeit: 7, gefragt: frage, zuletztGefragt: frage, gefragtVorher: frage, gesagt: [] },
  notieren() {}, standAnzeigen() {}, sagen() {}, sichern() {}, gespraechPush() {}, logZeile() {}, kuerzen() {}, darf: () => true, standKurz: () => "" });
const merke = async (text, args, frage, vor = {}) => {
  const p = JSON.parse(JSON.stringify({ ...BEN5, ...vor })), k = kern(p, text, frage);
  try { await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...args }, k); } catch (e) { console.log("FEHLER", e.stack.split("\n").slice(0,3).join(" | ")); schlecht++; return { fehler: e.message }; }
  return { p, k };
};

(async () => {
  /* G11 Kalender: Lauf am Mittwoch, 09.12.2026 */
  const kal = WK.kalenderText(new Date(2026, 11, 9, 8, 45));
  pruefe("G11: Morgen ist Donnerstag", /Morgen: Donnerstag, 10\.12\.2026/.test(kal), true);
  pruefe("G11: uebernaechste Woche Freitag ist der 25.12.", /uebernaechste Woche: [^;]*Fr 25\.12\./.test(kal), true);
  pruefe("G11: Ortszeit kurz nach Mitternacht", /Heute: Donnerstag, 10\.12\.2026/.test(WK.kalenderText(new Date(2026, 11, 10, 0, 20))), true);

  /* G11 naechster Flughafen */
  const nf = WK.naechsterFlughafen({ name: "Hoffenheim", lat: 49.276, lon: 8.851 });
  pruefe("G11: Hoffenheim -> Stuttgart, Frankfurt als zweiter", [nf.name, nf.km, nf.zweiter?.name], ["Stuttgart", 71, "Frankfurt"]);
  pruefe("G11: ohne Lage kein Flughafen", WK.naechsterFlughafen({ name: "irgendwo" }), null);
  const fh = await merke("gerne der nächste flughafen von hoffenheim", { flugAb: "Frankfurt", wohnort: { name: "Hoffenheim", lat: 49.28, lon: 8.85 } }, "flugAb", { flugAb: null });
  pruefe("G11: Kern rechnet statt Modell (Stuttgart statt Frankfurt)", fh.p?.flugAb, "Stuttgart");
  const fh2 = await merke("gerne der nächste flughafen von hoffenheim", { flugAb: "Frankfurt" }, "flugAb", { flugAb: null });
  pruefe("G11: ohne Lage kein geratener Flughafen, Ort gilt als genannt", [fh2.p?.flugAb ?? null, !!fh2.k?.lauf.flugNaheOffen], [null, false]);

  /* G12 Gegenfrage legt nichts fest */
  const bf = await merke("wo habe ich die beste beinfreiheit von den 3", { flugKlasse: "business", nachricht_art: "frage" }, "flugKlasse");
  pruefe("G12: Beinfreiheit-Frage setzt keine Klasse", bf.p?.flugKlasse ?? null, null);
  const bk = await merke("dann nehme ich business", { flugKlasse: "business" }, "flugKlasse");
  pruefe("G12: 'dann nehme ich business' setzt die Klasse", bk.p?.flugKlasse, "business");
  const vp = await merke("dann nehme ich business", { verpflegungEgal: true, verpflegung: "ai" }, "verpflegung", { flugKlasse: "business" });
  pruefe("G12: Antwort auf anderes Thema setzt keine Verpflegung", [vp.p?.verpflegung ?? null, !!vp.p?.verpflegungEgal], [null, false]);
  pruefe("G12: Verpflegung bleibt offen und kommt wieder", WK.fahrplan(vp.p, { gefragtWie: {}, besprochen: { verpflegung: true }, gespraech: [] }).fertig.verpflegung, false);
  const vh = await merke("Halbpension bitte", { verpflegung: "halb" }, "verpflegung", { flugKlasse: "business" });
  pruefe("G12 Gegenprobe: Halbpension wird genommen", vh.p?.verpflegung, "halb");
  const ve = await merke("ist mir egal", { verpflegungEgal: true }, "verpflegung", { flugKlasse: "business" });
  pruefe("G12 Gegenprobe: egal wird genommen", !!ve.p?.verpflegungEgal, true);
  const vb = await merke("Business und Halbpension", { verpflegung: "halb", flugKlasse: "business" }, "verpflegung");
  pruefe("G12 Gegenprobe: beides genannt, beides genommen", [vb.p?.verpflegung, vb.p?.flugKlasse], ["halb", "business"]);
  const vw = await merke("wie eben beim Hotel in Wien, 140", { maxPreis: 140, selbst_genannt: ["maxPreis"] }, "preis");
  pruefe("G12 Gegenprobe: W-Anfang ohne Frage bleibt Antwort", vw.p?.maxPreis, 140);

  /* G13 Treffer ist nicht Antwort */
  const fq = (art) => WK.zwang({ typ: "hotel" }, { gespraech: [{ role: "user", content: "was ist morgen für ein wochentag?" }], nachrichtArt: "frage", artVomModell: art, gefragtWie: {} });
  pruefe("G13: Modell erkennt Frage, waehlt keinen Eintrag -> kein FAQ", fq("frage") === "faq_nachschlagen", false);
  pruefe("G13: auch ohne Urteil des Modells erzwingt kein Stichwort das FAQ (27.12.2026)", fq(null) === "faq_nachschlagen", false);
  const fe = WK.zwang({ typ: "hotel" }, { gespraech: [{ role: "user", content: "kann ich an jedem tag anreisen?" }], nachrichtArt: "frage", artVomModell: "frage", faqEintrag: { id: "f-flugtage", zug: 3 }, zugSeit: 3, gefragtWie: {} });
  pruefe("G13: Eintrag vom Modell gewaehlt -> FAQ", fe, "faq_nachschlagen");

  /* G15 Seite folgt dem Stand */
  const l15 = { gespraech: [{ role: "user", content: "Ab 19 Grad" }], nachrichtArt: "antwort", gefragtWie: {}, besprochen: {}, gesuchtMit: "alt",
    gesuchtRegion: WK.regionSchluessel({ zielOffen: true }), letzteVorlage: [] };
  const p15 = { ...BEN5, flugAb: null };
  pruefe("G15: neue Regionen -> sofort suchen", WK.zwang(p15, l15), "suchen");
  pruefe("G15: einmal je Regionsstand", WK.zwang(p15, l15) === "suchen" && l15.regionSucheFuer !== WK.regionSchluessel(p15), false);

  const l15v = { ...l15, regionSucheFuer: null, regionVergleich: { vorher: ["mallorca"], gefragt: false } };
  pruefe("G15: waehrend des Regionsvergleichs fuehrt der Vergleich", WK.zwang(p15, l15v) === "suchen" && l15v.regionSucheFuer === WK.regionSchluessel(p15), false);
  const fr = { gespraech: [{ role: "user", content: "was für regionen empfiehlst du mir denn noch?" }], nachrichtArt: "frage", artVomModell: "frage", gefragtWie: {}, besprochen: {},
    gesuchtMit: "alt", letzteVorlage: [], regionVergleich: { vorher: ["mallorca"], gefragt: false } };
  pruefe("G13: Frage bei laufendem Regionsvergleich -> suchen (Altfehler engstelle_region)", WK.zwang({ ...BEN5, zielOffen: true }, fr), "suchen");
  pruefe("G13: ohne Regionsvergleich bleibt die Frage ohne Arbeitsmodus", WK.zwang({ ...BEN5, zielOffen: true }, { ...fr, regionVergleich: null }) === "suchen", false);

  /* Flug oben in der Suchmaske und in der Verstanden-Liste */
  const quelle5 = fs.readFileSync(B + "agent/werkzeugkasten.js", "utf8");
  pruefe("Flug: Suche traegt ihn ein, wenn Flug, Flughafen und Klasse stehen", /flugGeklaert \? \{ mit: true/.test(quelle5), true);
  pruefe("Flug: Maskenvergleich erwartet den eingetragenen Flug (kein 'immer ohne Flug')", /\(q\.get\("flight"\) \|\| "0"\) === "1"/.test(quelle5) && !/p\.flug == null \|\| \(q\.get\("flight"\)/.test(quelle5), true);
  pruefe("Abweichungssatz ohne doppelte Verneinung", /"nicht alles"\} in der Suchmaske nicht/.test(quelle5), false);
  const ek = PO.eckdaten({ ...BEN5, flugKlasse: "business" }).find((x) => x.feld === "Flug");
  pruefe("Verstanden-Liste: Flug ja ab Frankfurt, Business", ek?.wert, "ja ab Frankfurt, Business");

  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
