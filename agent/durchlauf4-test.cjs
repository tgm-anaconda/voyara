/* Bens vierter Durchlauf (09.12.2026): Regeln aus dem Umsetzungsplan. node agent/durchlauf4-test.cjs */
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
ctx.Absicherung = { WARTEN_MS: 50, async auswahlLesen() { lesungen++; return lesung; } };
vm.runInContext("this.Absicherung = Absicherung;", ctx);
ctx.AgentPanel = { setSuggestions() {}, oeffnen() {}, platzMachen() {} };
const gesagt = [];
const frisch = (lauf = {}) => {
  KN.lauf = { profil: {}, gespraech: [{ role: "assistant", content: "Wie soll es weitergehen?" }], verlauf: [], protokoll: [], chips: [], ...lauf };
  KN.sagen = (s, wer) => gesagt.push({ s, wer: wer || "bot" });
  KN.gespraechPush = (n) => KN.lauf.gespraech.push(n);
  KN.notieren = (e, d) => KN.lauf.protokoll.push({ e, ...d });
  KN.sichern = () => {};
  KN.standAnzeigen = () => {};
  gesagt.length = 0; lesungen = 0;
};
const letzteFrage = () => [...gesagt].reverse().find((x) => x.wer === "bot")?.s || null;

(async () => {
  /* 1. Getippte Antwort auf eine Knopffrage: das Modell waehlt den Knopf, er wirkt wie ein Klick */
  const wirkung = { "Auf Hotels festlegen": { typ: "hotel", artGenannt: true, artEgal: false }, "Bei beidem bleiben": { verpflegungEgal: true } };
  frisch({ chipWirkung: { ...wirkung }, chipThema: "art", chipModell: Object.keys(wirkung).join("|") });
  KN.lauf.gespraech.push({ role: "assistant", content: "Weil es Verpflegung nur bei Hotels gibt: Sollen wir uns auf Hotels festlegen ... oder erst mal bei beidem bleiben und das später klären?" });
  lesung = "Bei beidem bleiben";
  await KN.knopfFrageLesen("lass uns das später entscheiden", {});
  pruefe("Knopffrage: Modell liest 'Bei beidem bleiben'", KN.lauf.chipGewaehlt, "Bei beidem bleiben");
  WK.chipAntwortLesen(KN, "lass uns das später entscheiden");
  pruefe("Knopffrage: Wirkung wie beim Klick", [KN.lauf.profil.verpflegungEgal, KN.lauf.chipGewaehlt], [true, null]);
  frisch({ chipWirkung: { ...wirkung }, chipThema: "art", chipModell: Object.keys(wirkung).join("|") }); lesung = "keine";
  await KN.knopfFrageLesen("was ist denn der unterschied?", {});
  pruefe("Knopffrage: 'keine' -> normaler Weg, nichts gesetzt", [KN.lauf.chipGewaehlt, KN.lauf.profil.verpflegungEgal], [null, undefined]);
  frisch({ chipWirkung: { ...wirkung }, chipThema: "art", chipModell: Object.keys(wirkung).join("|") }); lesung = "Bei beidem bleiben";
  await KN.knopfFrageLesen("Bei beidem bleiben", {});
  pruefe("Knopffrage: echter Klick braucht keine Lesung", lesungen, 0);
  frisch({ chipWirkung: { Ja: {} }, chipThema: null, chipModell: null }); lesung = "Ja";
  await KN.knopfFrageLesen("jo", {});
  pruefe("Knopffrage: nur Fragen des Fahrplans (chipModell)", lesungen, 0);
  const bew = { "Ab 4,0": { mindestbewertung: 4.0 }, "Ab 4,5": { mindestbewertung: 4.5 }, Egal: { bewertungEgal: true } };
  frisch({ chipWirkung: { ...bew }, chipThema: "bewertung", chipModell: Object.keys(bew).join("|") }); lesung = "Ab 4,5";
  await KN.knopfFrageLesen("also alles unter vier halbe wäre skandal", {});
  WK.chipAntwortLesen(KN, "also alles unter vier halbe wäre skandal");
  pruefe("Bewertungsfrage: 'vier halbe' -> 4,5", KN.lauf.profil.mindestbewertung, 4.5);

  /* 2. Wuensche ohne Feld, die es doch gibt */
  pruefe("Wunsch: Entfernung zum Strand -> strandnah", WK.wunschZuordnen("entfernung zum strand"), "strandnah");
  pruefe("Wunsch: Alkohol -> getraenke", WK.wunschZuordnen("alkohol"), "getraenke");
  pruefe("Wunsch: Weinfeld bleibt unbekannt", WK.wunschZuordnen("nähe zu einem weinfeld"), null);
  /* 22.12.2026, Toms Lauf: "Tierfreundlichkeit" wurde zu Service ("freundlich" steckt darin) */
  pruefe("Wunsch: Tier freundlichkeit -> haustiere, nicht service", [WK.wunschZuordnen("Tier freundlichkeit"), WK.wunschZuordnen("tierfreundlichkeit")], ["haustiere", "haustiere"]);
  pruefe("Wunsch: freundliches Personal -> service", WK.wunschZuordnen("freundliches Personal"), "service");
  const POL = vm.runInContext("Politik", ctx);
  pruefe("Wunschliste: Haustiere und Wellness lesen ihren Bewertungsbereich", [POL.kriterium("haustiere")?.aspekt, POL.kriterium("wellness")?.aspekt], ["haustiere", "wellness"]);
  pruefe("Kern liest neue Wuensche nicht selbst ('hundert Euro', 'mit Hund')", [POL.kriterienAusText("bis hundert euro").map((k) => k.id), POL.kriterienAusText("wir kommen mit hund").map((k) => k.id)], [[], []]);

  /* 3. Zitate: Kritik nie aus einem Wunsch, kein Satz zweimal */
  const it = (id) => KAT.find((h) => h.id === id) || vm.runInContext(`getItemById("${id}")`, ctx);
  const p = { kriterien: [{ id: "essen", gewicht: 1 }, { id: "sauberkeit", gewicht: 1 }], erwachsene: 2, kinder: 0 };
  const lauf = { zitate: [] };
  const texte = ["h35", "h219", "h177", "h472"].map((id) => String(WK.hausSchema(it(id), p, 0, lauf) || ""));
  const kritik = texte.map((t) => (t.match(/Kritisch: „([^“]+)“/) || [])[1]).filter(Boolean);
  const lob = texte.map((t) => (t.match(/schreibt: „([^“]+)“/) || [])[1]).filter(Boolean);
  pruefe("Zitate: kein Satz zweimal ueber vier Haeuser", new Set([...kritik, ...lob]).size, kritik.length + lob.length);
  pruefe("Zitate: es gibt Zitate", kritik.length >= 3, true);
  const essenWort = /essen|frühstück|buffet|küche|abendessen|gericht|speise|koch/i;
  pruefe("Zitate: Kritik nie zum Wunsch Essen", kritik.filter((k) => essenWort.test(k)), []);
  pruefe("Zitate: gemerkt", lauf.zitate.length >= kritik.length + lob.length, true);

  /* 4. Fakten zum Haus */
  const fakten = WK.hausFakten(it("h35"), { naechte: 7, erwachsene: 3, kinder: 2, monat: 3 });
  pruefe("Fakten: Zeilen", fakten.map((z) => z[0]), ["Haus", "Preis", "Strand", "Flughafen", "Ausstattung", "Verpflegung", "Gästenote"]);
  pruefe("Fakten: Strand 400 m", fakten.find((z) => z[0] === "Strand")[1], "400 m");

  /* 5. Vergleich als Tabelle */
  frisch({ letzteVorlage: ["h35", "h219", "h177"], favoritId: "h35", profil: { naechte: 7, erwachsene: 2, kinder: 0, monat: 6, kriterien: [{ id: "essen", gewicht: 1 }] } });
  let tabelle = null;
  KN.sagen = (s, wer, l, extra) => { gesagt.push({ s, wer: wer || "bot" }); if (extra?.tabelle) tabelle = extra; };
  // Zahlen gibt es erst fuer Haeuser einer Auswahl (28.12.2026)
  await WK.werkzeuge.haeuser_vergleichen.call(WK, {}, KN);
  pruefe("Vergleich ohne Auswahl: keine Teilnote", tabelle.tabelle.zeilen.some((z) => z[0] === "Essen"), false);
  vm.runInContext('Teilnoten.angleichen(["h35", "h219", "h177"], "h35", ["essen"])', ctx);
  const v = await WK.werkzeuge.haeuser_vergleichen.call(WK, {}, KN);
  pruefe("Vergleich: gesagt", v.ergebnis.gesagt, true);
  pruefe("Vergleich: Spalten = Haeuser", tabelle.tabelle.kopf.length, 4);
  pruefe("Vergleich: Zeilen enthalten Gesamt, Strand, Gästenote, Essen", ["Gesamt", "Strand", "Gästenote", "Essen"].every((k) => tabelle.tabelle.zeilen.some((z) => z[0] === k)), true);
  pruefe("Vergleich: Satz nennt die Empfehlung", /Punta Granito/.test(tabelle.nachTabelle), true);
  pruefe("Vergleich: zwingt bei 'vergleich mal alle'", (() => { KN.lauf.gespraech.push({ role: "user", content: "vergleich mal alle" }); KN.lauf.hausfrage = { zug: KN.lauf.zugSeit || 0, ids: [], vergleich: "tabelle", angaben: [], bewertungen: [] }; return WK.zwang({}, KN.lauf); })(), "haeuser_vergleichen");
  pruefe("Vergleich: nur einmal je Nachricht", WK.zwang({}, KN.lauf), null);

  /* 6. Partner nicht das teuerste, wenn es gleich gute Sets gibt */
  let teuerst = 0, sets = 0;
  for (const ziel of ["mallorca", "kreta", "sardinien", "algarve", "teneriffa", "barcelona", "ostsee", "suedtirol"]) {
    const liste = KAT.filter((h) => h.ziel === ziel).sort((a, b) => b.rating - a.rating);
    const r = WK.vergleichsSet(liste, { naechte: 7, erwachsene: 2, kinder: 0, monat: 6 }, 4);
    if (!r.haeuser.length) continue;
    sets++;
    const preise = r.haeuser.map((h) => WK.reisepreis(h, { naechte: 7, erwachsene: 2, kinder: 0, monat: 6 })?.gesamt || 0);
    const best = r.haeuser.reduce((a, b) => (b.rating > a.rating ? b : a));
    if (preise[r.haeuser.indexOf(best)] === Math.max(...preise) && r.haeuser.filter((h) => h.rating === best.rating).length === 1) teuerst++;
  }
  console.log(`  (Info) Sets, in denen das bestbewertete Haus das teuerste ist: ${teuerst} von ${sets}`);
  pruefe("Partnerregel: Sets werden gebildet", sets > 0, true);

  /* 7. Ankunft vor 12 Uhr -> 12:00 */
  vm.runInContext(`this.__an = (() => { const Fl = { lesen: () => ({ flugId: "fx" }) }; return Fl; })();`, ctx);
  const flugAlt = ctx.Flug; const FL = ctx.FLIGHTS;
  ctx.Flug = { lesen: () => ({ flugId: "fx" }) }; vm.runInContext("Flug = this.Flug;", ctx);
  vm.runInContext(`FLIGHTS.push({ id: "fx", ziel: "sardinien", arrive: "08:27" });`, ctx);
  frisch({ gewaehlt: "h35", profil: { flug: true } });
  const d = WK.formulardaten(KN);
  pruefe("Ankunft: Landung 08:27 -> 12:00", [d.ankunft, /ab 12 Uhr/.test(d.ankunftGrund)], ["12:00", true]);

  /* 8. FAQ: Sitzfreiheit hat jetzt einen Eintrag */
  const f = vm.runInContext(`faqSuchen("und hat man da dann mehr sitzt freiheit oder wie?", 1).map((e) => e.id)`, ctx);
  pruefe("FAQ: Sitzfreiheit gefunden", f, ["f-klasse-unterschied"]);
  pruefe("FAQ: deutlich erweitert", vm.runInContext("FAQ.length", ctx) >= 90, true);

  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
