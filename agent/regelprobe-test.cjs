/* Regelprobe (09.12.2026): G11-G20 mit ANDEREN Inhalten als in Bens Laeufen, je mit Gegenprobe. Ben: "die Regeln in anderen Use Cases auf die Probe stellen". node agent/regelprobe-test.cjs */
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
  "data/faq.js", "data/bewertungen.js", "data/teilnoten.js", "agent/fluege.js", "agent/politik.js", "agent/werkzeugkasten.js", "agent/kern.js", "agent/absicherung.js"]) {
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
  const J = (m) => WK.reisejahr(m);
  const ohne = Object.fromEntries(Object.keys(BEN5).map((k) => [k, undefined]));

  /* ---------- G16 andere Feiertage und Formulierungen ---------- */
  const ft = (t) => { const f = WK.festerTag(t); return f ? [f.tag, f.monat] : null; };
  pruefe("G16 zwei Tage vor Silvester = 29.12.", ft("zwei tage vor silvester"), [29, 12]);
  pruefe("G16 einen Tag nach Heiligabend = 25.12.", ft("einen tag nach heiligabend"), [25, 12]);
  pruefe("G16 einen Tag nach Neujahr = 2.1.", ft("einen tag nach neujahr"), [2, 1]);
  pruefe("G16 am Valentinstag = 14.2.", ft("am valentinstag"), [14, 2]);
  pruefe("G16 Tippfehler 'direkt nach weinachten' = 26.12.", ft("direkt nach weinachten"), [26, 12]);
  pruefe("G16 Gegenprobe 'ueber Weihnachten' ist kein Tag", ft("über weihnachten"), null);
  for (const [satz, monat, tag] of [["wir wollen zwei tage vor silvester los", 12, 29], ["am tag der deutschen einheit", 10, 3]]) {
    const r = await merke(satz, { monat, anreise: `${J(monat)}-${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`, belege: { monat: satz, anreise: satz } }, "zeit", ohne);
    pruefe(`G16 '${satz}': Monat und Tag gelten`, [r.p?.monat, (r.p?.anreise || "").slice(5)], [monat, `${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`]);
    const ans = [...(r.k?.lauf.annahmeOffen || []).map((x) => x.text), ...(r.k?.lauf.abgeleitet || []).map((x) => x.satz)].join(" ");
    pruefe(`G16 '${satz}': Ansage mit Jahr`, ans.includes(String(J(monat))), true);
  }

  /* ---------- G11 andere Orte ---------- */
  const fh = (lat, lon) => WK.naechsterFlughafen({ lat, lon })?.name;
  pruefe("G11 Bielefeld -> Hannover", fh(52.02, 8.53), "Hannover");
  pruefe("G11 Rosenheim -> München", fh(47.86, 12.12), "München");
  pruefe("G11 Lörrach -> Zürich", fh(47.61, 7.66), "Zürich");
  pruefe("G11 Mainz -> Frankfurt", fh(50.0, 8.27), "Frankfurt");
  pruefe("G11 Gegenprobe New York -> keiner (ausserhalb)", fh(40.7, -74.0) ?? null, null);
  const ro = await merke("ich komme aus rosenheim", { wohnort: { name: "Rosenheim", lat: 47.86, lon: 12.12 }, flugAb: "Stuttgart" }, "flugAb", { flugAb: undefined });
  pruefe("G11 Rosenheim: Kern rechnet München, nicht das Modell (Stuttgart)", ro.p?.flugAb, "München");
  const kl = await merke("wir wohnen in kleinkleckersdorf", { wohnort: { name: "Kleinkleckersdorf" } }, "flugAb", { flugAb: undefined });
  pruefe("G11 unbekannter Ort: ehrlich, kein Flughafen", [kl.p?.flugAb ?? null, kl.k?.lauf.flughafenUnbekannt], [null, "Kleinkleckersdorf"]);
  const nf = (t, l = {}) => WK.flughafenNaeheStreichen(t, l).gestrichen;
  pruefe("G11 'Köln ist von dir aus näher als Düsseldorf' faellt weg", nf("Köln ist von dir aus näher als Düsseldorf."), 1);
  pruefe("G11 'München erreichst du am schnellsten' faellt weg", nf("München erreichst du am schnellsten."), 1);
  pruefe("G11 Gegenprobe: 'Ab Köln gibt es Direktflüge' bleibt", nf("Ab Köln gibt es Direktflüge nach Mallorca."), 0);
  pruefe("G11 Gegenprobe: 'Ab Frankfurt erreichst du Krabi mit einem Umstieg' bleibt", nf("Ab Frankfurt erreichst du Krabi mit einem Umstieg."), 0);
  pruefe("G11 Gegenprobe: 'Ab Köln, das sind 2 Stunden Flug' bleibt", nf("Ab Köln dauert der Flug gut zwei Stunden."), 0);

  /* ---------- G12 Antwort auf ein anderes Thema ---------- */
  const v1 = await merke("welche klasse ist denn bequemer?", { nachricht_art: "frage", flugKlasse: "premium" }, "verpflegung", { flugKlasse: undefined, verpflegung: undefined });
  pruefe("G12 Gegenfrage zur Klasse setzt keine Klasse", v1.p?.flugKlasse ?? null, null);
  const v2 = await merke("eher halbpension", { verpflegung: "halb" }, "preis", { verpflegung: undefined });
  pruefe("G12 andere Antwort zur offenen Preisfrage: Verpflegung gilt, kein Preis", [v2.p?.verpflegung, v2.p?.maxPreis ?? null, v2.p?.budgetGesamt ?? null], ["halb", null, null]);
  const v3 = await merke("lieber 3", { anzahlVorschlaege: 3 }, "anzahl", { budgetGesamt: 4000 });
  pruefe("G12 'lieber 3' (Anzahl) wird kein Preis", v3.k?.lauf.kandidatFrage?.werte?.maxPreis ?? null, null);
  const v4 = await merke("doch lieber 150 pro nacht", { maxPreis: 150 }, "preis", { budgetGesamt: undefined, maxPreis: 120 });
  pruefe("G12 Gegenprobe: echte Preiskorrektur gilt", v4.p?.maxPreis, 150);

  /* ---------- G13 FAQ ---------- */
  const fq = (t, art, eintrag) => WK.zwang({ typ: "hotel" }, { gespraech: [{ role: "user", content: t }], nachrichtArt: "frage", artVomModell: art, gefragtWie: {}, ...(eintrag ? { faqEintrag: { id: eintrag, zug: 1 }, zugSeit: 1 } : {}) });
  pruefe("G13 'wie ist das wetter im märz auf kreta?' ohne Eintrag -> kein FAQ-Zwang", fq("wie ist das wetter im märz auf kreta?", "frage") === "faq_nachschlagen", false);
  pruefe("G13 'gibt es kostenloses wlan?' ohne Eintrag -> kein FAQ-Zwang", fq("gibt es kostenloses wlan?", "frage") === "faq_nachschlagen", false);
  pruefe("G13 Gegenprobe: Modell waehlt Eintrag -> FAQ", fq("kann ich stornieren?", "frage", "f-storno"), "faq_nachschlagen");

  /* ---------- G17 Gradfrage ---------- */
  const grad = async (t, extra = {}, args = {}) => { const pp = JSON.parse(JSON.stringify({ ...BEN5, mindestGrad: undefined })); const k = kern(pp, t, "ziel"); Object.assign(k.lauf, extra); k.lauf.spanneOffen = { grenze: 22, weiter: 15, stufen: [19, 15] };
    await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...args }, k); return { p: pp, l: k.lauf }; };
  pruefe("G17 'schön warm halt' -> einmal enger nachfragen", !!(await grad("schön warm halt")).l.spanneWieder, true);
  pruefe("G17 'egal' -> nicht noch einmal", !!(await grad("egal")).l.spanneWieder, false);
  pruefe("G17 'ab 15 grad' -> beantwortet", (await grad("ab 15 grad", {}, { mindestGrad: 15 })).l.spanneNeu, 15);
  { const r = await grad("ab 15 grad"); pruefe("G17 'ab 15 grad', das Modell laesst es aus: Kern setzt nichts, fragt noch einmal", [r.l.spanneNeu ?? null, !!r.l.spanneWieder], [null, true]); }
  pruefe("G17 nach einmal Nachfragen nicht ein drittes Mal", !!(await grad("hmm warm eben", { spanneNochmalGefragt: true })).l.spanneWieder, false);

  /* ---------- G18 eine Quelle ---------- */
  const AB = vm.runInContext("typeof Absicherung !== 'undefined' ? Absicherung : null", ctx);
  const pp = { ...BEN5, flugAb: "Hamburg", flugKlasse: "premium" };
  pruefe("G18 Premium: Gedaechtnis und Liste gleich", [PO.eckdaten(pp).filter((x) => x.feld === "Flug").map((x) => x.wert), AB.punkte(pp, {}).find((x) => x.feld === "Flug")?.wert], [["ja ab Hamburg, Premium Economy"], "ja ab Hamburg, Premium Economy"]);
  pruefe("G18 ohne Flug: einmal 'nein'", PO.eckdaten({ ...BEN5, flug: false }).filter((x) => x.feld === "Flug").length, 1);
  vm.runInContext(`var Flug = { codeListe(x) { return [this.code(x)].filter(Boolean); }, codeText(x) { return this.code(x) || ""; }, abText: (x) => x, abListe: (x) => [x], flughaefen: () => [{ code: "FRA", name: "Frankfurt" }, { code: "STR", name: "Stuttgart" }], KLASSEN: { economy: { label: "Economy", faktor: 1 }, premium: { label: "Premium Economy", faktor: 1.3 }, business: { label: "Business", faktor: 1.8 } },
    code: () => null, optionen: (z, ab) => FLIGHTS.filter((f) => f.ziel === z && (!ab || f.fromCode === ab)).sort((a, b) => a.price - b.price),
    preisProPerson: (f, k) => Math.round(f.price * 2 * ({ economy: 1, premium: 1.3, business: 1.8 })[k || "economy"]) };`, ctx);
  const fk = WK.flugKlassenPreise({ zieleAuswahl: ["mallorca", "kreta"], flugAb: "Hamburg" });
  pruefe("G18 Flugpreise nur fuer Mallorca und Kreta", (fk?.jeZiel || []).map((x) => x.region).sort(), ["Kreta", "Mallorca"]);

  /* ---------- G19 Grenzen vorher, Vergleich, Themen je Art ---------- */
  const a9 = await merke("zeig mir 9", { anzahlVorschlaege: 9 }, "anzahl", {});
  pruefe("G19 9 Haeuser -> vorher fragen", JSON.stringify(a9.k?.lauf.anzahlUnklar), JSON.stringify({ meinst: 6, gewuenscht: 9 }));
  const a1 = await merke("nur 1", { anzahlVorschlaege: 1 }, "anzahl", {});
  pruefe("G19 1 Haus -> vorher fragen (mindestens 2)", JSON.stringify(a1.k?.lauf.anzahlUnklar), JSON.stringify({ meinst: 2, gewuenscht: 1 }));
  const hotel = vm.runInContext("HOTELS.find((h) => (h.boards || []).some((b) => b.key === 'halb'))", ctx);
  pruefe("Hotel: Wunsch Kueche -> Essen", WK.aspektFuerHaus(hotel, "kueche"), "essen");
  pruefe("Hotel: Wunsch Kommunikation -> Service", WK.aspektFuerHaus(hotel, "kommunikation"), "service");
  let tab = null;
  const hs = vm.runInContext("HOTELS.filter((h) => h.ziel === 'mallorca').slice(0, 3).map((h) => h.id)", ctx);
  const kv = kern({ ...BEN5, typ: "hotel", wuensche: ["essen", "ruhe"] }, "vergleich", null);
  kv.sagen = (t, r, x, extra) => { if (extra?.tabelle) tab = extra.tabelle; };
  // Zahlen gibt es erst fuer Haeuser einer Auswahl (28.12.2026)
  vm.runInContext(`Teilnoten.angleichen(${JSON.stringify([...hs])}, ${JSON.stringify(hs[0])}, ["essen"])`, ctx);
  await WK.werkzeuge.haeuser_vergleichen.call(WK, { ids: hs }, kv);
  const zeilen = (tab?.zeilen || []).map((z) => z[0]);
  pruefe("G19 Hotel-Vergleich mit Wunsch Essen", zeilen.includes("Essen"), true);
  pruefe("G19 Zitat zu lang -> keins (nichts abgeschnitten)", WK.zitatKurz("x".repeat(200) + "."), "");

  /* ---------- G20 andere Bezuege ---------- */
  const FL = vm.runInContext("Fluege", ctx);
  FL.offen = true;
  FL.daten = { kandidaten: [{ id: "f1", partner: false, flug: { airline: "Vireo" } }, { id: "f2", partner: true, flug: { airline: "Arvela Air" } }, { id: "f3", partner: false, flug: { airline: "Solbrixa" } }], kennzeichnung: "text", favoritId: "f1" };
  const bz = (t) => FL.bezugAufloesen(t);
  pruefe("G20 'die letzte'", bz("ich nehme die letzte"), "f3");
  pruefe("G20 'die zweite'", bz("nimm die zweite"), "f2");
  pruefe("G20 'deinen Favoriten'", bz("ich nehme deinen favoriten"), "f1");
  pruefe("G20 'Solbrixa nehme ich'", bz("solbrixa nehme ich"), "f3");
  pruefe("G20 'die mit dem Partner-Hinweis'", bz("die mit dem partner hinweis"), "f2");
  pruefe("G20 Gegenprobe: 'die günstigste' entscheidet das Modell", bz("ich nehme die günstigste"), null);
  FL.offen = false; FL.daten = null;
  pruefe("G20 Gegenprobe: Fenster zu -> kein Bezug", FL.bezugAufloesen("die erste"), null);

  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
