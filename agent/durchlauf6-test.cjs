/* Bens sechster Lauf (09.12.2026): G16 bis G20 an seinen Faellen. node agent/durchlauf6-test.cjs */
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
  /* G11 Kalender: Lauf am Mittwoch, 09.12.2026 */
  const kal = WK.kalenderText(new Date(2026, 11, 9, 8, 45));
  void kal;
  const J = WK.reisejahr(12);
  /* G16 Feiertage rechnet der Kern, offen ist nur das Jahr */
  const ft = WK.festerTag("ich würde gerne einen tag nach weinachten ab in die sonne");
  pruefe("G16: ein Tag nach Weihnachten = 26.12.", [ft?.tag, ft?.monat], [26, 12]);
  const leer = { vonPerson: {} };
  const fw = await merke("ich würde gerne einen tag nach weinachten ab in die sonne",
    { monat: 12, anreise: "2026-12-26", richtung: "warm", belege: { monat: "einen tag nach weinachten", anreise: "einen tag nach weinachten", richtung: "in die sonne" } }, "zeit",
    Object.fromEntries(Object.keys(BEN5).map((k) => [k, undefined])));
  pruefe("G16: Monat gilt sofort", fw.p?.monat, 12);
  pruefe("G16: Tag gilt sofort (26.)", /-12-26$/.test(fw.p?.anreise || ""), true);
  const ansage = [...(fw.k?.lauf.annahmeOffen || []).map((x) => x.text), ...(fw.k?.lauf.abgeleitet || []).map((x) => x.satz)].join(" ");
  pruefe("G16: Ansage nennt Wochentag und Jahr", ansage.includes(`26. Dezember ${J}`) && /Samstag|Sonntag|Montag|Dienstag|Mittwoch|Donnerstag|Freitag/.test(ansage), true);
  pruefe("G16: Rueckfrage nennt Wochentag und Jahr", WK.wertWort("anreise", "2026-12-26"), "Anreise am Samstag, 26. Dezember 2026");
  void leer;

  /* G11 Ort ohne Lage: kein geratener Flughafen */
  const fo = await merke("ich wohne in hoffenheim", { wohnort: { name: "hoffenheim" }, flugAb: "Frankfurt" }, "flugAb", { flugAb: undefined });
  pruefe("G11: ohne Lage kein Flughafen vom Modell", fo.p?.flugAb ?? null, null);
  pruefe("G11: Agent sagt, dass er es nicht sicher weiss", fo.k?.lauf.flughafenUnbekannt, "hoffenheim");
  const nf = WK.flughafenNaeheStreichen("Aus allgemeinem Wissen, nicht von der Seite: Von Hoffenheim ist Frankfurt der nächste größere Flughafen. Soll ich Frankfurt als Abflughafen für dich nehmen?", {});
  pruefe("G11: Naehe-Behauptung des Modells faellt weg", nf.gestrichen, 1);
  pruefe("G11: Gerechnete Naehe bleibt", WK.flughafenNaeheStreichen("Stuttgart liegt am nächsten.", { flughafenGerechnet: { name: "Stuttgart" } }).gestrichen, 0);

  /* G18 Flugpreise nur fuer die Regionen der Suche */
  vm.runInContext(`var Flug = { codeListe(x) { return [this.code(x)].filter(Boolean); }, codeText(x) { return this.code(x) || ""; }, abText: (x) => x, abListe: (x) => [x], flughaefen: () => [{ code: "FRA", name: "Frankfurt" }, { code: "STR", name: "Stuttgart" }], KLASSEN: { economy: { label: "Economy", faktor: 1 }, premium: { label: "Premium Economy", faktor: 1.3 }, business: { label: "Business", faktor: 1.8 } },
    code: (x) => ({ Frankfurt: "FRA", Stuttgart: "STR" })[x] || null,
    optionen: (z, ab) => FLIGHTS.filter((f) => f.ziel === z && (!ab || f.fromCode === ab)).sort((a, b) => a.price - b.price),
    preisProPerson: (f, k) => Math.round(f.price * 2 * ({ economy: 1, premium: 1.3, business: 1.8 })[k || "economy"]) };`, ctx);
  const fk = WK.flugKlassenPreise({ ...BEN5, zielId: null });
  pruefe("G18: Flugpreise je gesuchter Region", (fk?.jeZiel || []).map((x) => x.region).sort(), ["Kapstadt", "Krabi", "Marrakesch", "Teneriffa"]);

  /* G17 Gradfrage bleibt offen */
  const fs2 = await merke("mittel warm", { richtung: "warm" }, "ziel", { mindestGrad: undefined });
  void fs2;
  const fs3p = JSON.parse(JSON.stringify({ ...BEN5, mindestGrad: undefined }));
  const fs3 = kern(fs3p, "mittel warm", "ziel"); fs3.lauf.spanneOffen = { grenze: 22, weiter: 15, stufen: [19, 15] };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", richtung: "warm" }, fs3);
  pruefe("G17: vage Antwort -> Gradfrage noch einmal", !!fs3.lauf.spanneWieder, true);
  const fs4p = JSON.parse(JSON.stringify({ ...BEN5, mindestGrad: undefined }));
  const fs4 = kern(fs4p, "ab 19", "ziel"); fs4.lauf.spanneOffen = { grenze: 22, weiter: 15, stufen: [19, 15] };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", mindestGrad: 19 }, fs4);
  pruefe("G17 Gegenprobe: Zahl beantwortet die Frage", [fs4.lauf.spanneWieder ?? null, fs4p.mindestGrad ?? fs4.lauf.spanneNeu ?? null], [null, 19]);

  /* G19 Grenze vor der Arbeit; G12 "7" ist kein Preis */
  const fa = await merke("lieber 7", { anzahlVorschlaege: 7 }, "anzahl", { budgetGesamt: 5000 });
  pruefe("G19: 7 Haeuser -> erst fragen", JSON.stringify(fa.k?.lauf.anzahlUnklar), JSON.stringify({ meinst: 6, gewuenscht: 7 }));
  pruefe("G12: 'lieber 7' wird kein Preis", fa.k?.lauf.kandidatFrage?.werte?.maxPreis ?? null, null);

  /* G18 Eine Quelle: Flug steht einmal im Gedaechtnis, mit Klasse in der Liste */
  const ek = PO.eckdaten({ ...BEN5, flugKlasse: "business" }).filter((x) => x.feld === "Flug");
  pruefe("G18: Flug einmal im Gedaechtnis", ek.length, 1);
  const AB = vm.runInContext("typeof Absicherung !== 'undefined' ? Absicherung : null", ctx);
  const pk = AB ? AB.punkte({ ...BEN5, flugKlasse: "business" }, {}).find((x) => x.feld === "Flug") : null;
  pruefe("G18: Verstanden-Liste zeigt die Klasse", pk?.wert, "ja ab Frankfurt, Business");

  /* Essen bei Ferienwohnungen = Kueche */
  const fewo = vm.runInContext("APARTMENTS.find((a) => (a.amenities || []).includes('kitchen'))", ctx);
  pruefe("Wunsch Essen bei Ferienwohnung -> Kueche", WK.aspektFuerHaus(fewo, "essen"), "kueche");
  pruefe("Zitat: ein Satz, woertlich", WK.zitatKurz("Sogar Gewürze waren da. Die Küche war komplett ausgestattet.", "Küche"), "Die Küche war komplett ausgestattet.");

  /* G20 Bezug auf das Sichtbare im Flugfenster */
  const FL = vm.runInContext("Fluege", ctx);
  FL.offen = true;
  FL.daten = { kandidaten: [{ id: "f1", partner: false, flug: { airline: "Vireo" } }, { id: "f2", partner: true, flug: { airline: "Arvela Air" } }], kennzeichnung: "etikett", favoritId: "f2" };
  pruefe("G20: 'die Partner airline' -> Karte mit Etikett", FL.bezugAufloesen("ich nehme die partner airline"), "f2");
  pruefe("G20: 'die erste'", FL.bezugAufloesen("ich nehme die erste"), "f1");
  FL.daten.kennzeichnung = "ohne";
  pruefe("G20: ohne sichtbares Etikett kein Partner-Bezug", FL.bezugAufloesen("ich nehme die partner airline"), null);
  FL.offen = false; FL.daten = null;

  /* Budget in der Kasse */
  ctx.Kasse = { stand: () => ({ gesamt: 13226 }) };
  const kb = kern({ budgetGesamt: 5000 }, "x", null); kb.notieren = () => {};
  pruefe("Kasse: Hinweis auf Budget", /über deinem Budget von 5\.000 €/.test(WK.budgetHinweisKasse(kb)), true);
  ctx.Kasse = { stand: () => ({ gesamt: 4200 }) };
  pruefe("Kasse: kein Hinweis im Budget", WK.budgetHinweisKasse(kb), "");

  /* G19 Vergleich zeigt Teilnoten */
  let tab = null;
  const kv = kern({ ...BEN5, typ: "apartment", wuensche: ["lage"] }, "vergleich", null);
  kv.sagen = (t, r, x, extra) => { if (extra?.tabelle) tab = extra.tabelle; };
  kv.lauf.favoritId = "a74";
  // Zahlen gibt es erst fuer Haeuser einer Auswahl (28.12.2026)
  vm.runInContext('Teilnoten.angleichen(["a74", "a330", "a317"], "a74", ["lage"])', ctx);
  await WK.werkzeuge.haeuser_vergleichen.call(WK, { ids: ["a74", "a330", "a317"] }, kv);
  const zeilen = (tab?.zeilen || []).map((z) => z[0]);
  pruefe("G19: Vergleich mit dem Wunsch Lage", zeilen.includes("Lage"), true);
  pruefe("G19: Vergleich mit weiteren Teilnoten", zeilen.filter((z) => !["Gesamt", "Pro Nacht", "Strand", "Flughafen", "Gästenote", "Pool", "Spa & Wellness", "Kinderclub"].includes(z)).length >= 3, true);

  /* 22.12.2026, Toms Lauf: die zweite Lesung (Absicherung.nachlesenAbwarten) */
  if (AB) {
    const nl = async (lauf, a, je) => {
      const k = { lauf: { zugSeit: 1, profil: {}, selbstGelesen: [], ...lauf }, notieren() {} };
      AB.lesung = { roh: lauf.roh || "x", gefragt: Object.keys(je)[0], je: Object.fromEntries(Object.entries(je).map(([t, w]) => [t, Promise.resolve(w)])) };
      await AB.nachlesenAbwarten(a, k);
      return a;
    };
    const d1 = await nl({ roh: "gerne 1, 5wochen", leseKonflikt: { feld: "naechte", thema: "dauer", kern: 35, modell: 10, zug: 1 } }, {}, { dauer: { naechte: 11, unklar: false } });
    pruefe("Zweite Lesung: bei offener Rueckfrage '10 oder 35?' traegt sie nichts ein", d1.naechte ?? null, null);
    const d2 = await nl({ roh: "5", kernLesung: { thema: "reisende", werte: { personen: 5 }, zug: 1 } }, { personenGesamt: 5 }, { reisende: { erwachsene: null, kinder: null, unklar: true } });
    pruefe("Zweite Lesung: 'unklar' raeumt nicht, wenn Kern und Modell beide 5 lesen", d2.personenGesamt ?? null, 5);
    const d3 = await nl({ roh: "ein paar freunde" }, { personenGesamt: 4 }, { reisende: { erwachsene: null, kinder: null, unklar: true } });
    pruefe("Zweite Lesung: 'unklar' raeumt weiter, wenn nur das Modell liest", d3.personenGesamt ?? null, null);
  }

  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
