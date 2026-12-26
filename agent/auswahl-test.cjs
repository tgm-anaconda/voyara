/* Stufe 4 des Umbaus "Modell zuerst" (08.12.2026). */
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
  "data/faq.js", "agent/fluege.js", "agent/politik.js", "agent/werkzeugkasten.js", "agent/kern.js"]) {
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
  /* 1. Die Regel selbst */
  frisch();
  const E = (z, k, t = "x") => { const r = WK.wahlEntscheiden(KN, "test", z, k, t); return r?.wahl || (r?.fragen ? `fragen:${r.fragen.join("/")}` : null); };
  pruefe("Modell und Kern gleich: gilt", E("weiter", "weiter"), "weiter");
  pruefe("Nur das Modell liest: gilt", E("weiter", null), "weiter");
  pruefe("Modell und Kern verschieden: Rueckfrage mit beiden", E("selbst", "weiter"), "fragen:selbst/weiter");
  pruefe("Modell: keine; Kern liest etwas in kurzer Antwort: Rueckfrage", E("keine", "weiter", "mach weiter"), "fragen:weiter");
  pruefe("Modell: keine; langer Satz: normaler Weg", E("keine", "weiter", "ich weiss noch nicht so recht, was wir jetzt machen"), null);
  pruefe("Keine Lesung, Kern liest etwas: Rueckfrage, nicht allein entscheiden", E(null, "weiter"), "fragen:weiter");
  pruefe("Keine Lesung, Kern liest nichts: normaler Weg", E(null, null), null);
  KN.lauf.auswahlOffen = { art: "test", chips: {} };
  pruefe("Hoechstens eine Rueckfrage je Frage", E(null, "weiter"), null);

  /* 2. Anhalten */
  const anhalt = { werkzeug: "suchen", gesagt: true };
  frisch({ anhalt: { ...anhalt } }); lesung = "selbst";
  let r = await KN.anhaltAntwort("Weitermachen", {});
  pruefe("Anhalten: eigener Knopf gilt ohne Lesung", [r, lesungen, KN.lauf.fortsetzenMit], [false, 0, "suchen"]);
  frisch({ anhalt: { ...anhalt } }); lesung = "weiter";
  r = await KN.anhaltAntwort("jo, zieh das durch", {});
  pruefe("Anhalten: freie Antwort liest das Modell (weiter)", [r, lesungen, KN.lauf.fortsetzenMit], [false, 1, "suchen"]);
  frisch({ anhalt: { ...anhalt } }); lesung = "selbst";
  r = await KN.anhaltAntwort("passt, ab hier kuemmere ich mich", {});
  pruefe("Anhalten: Modell versteht 'selbst', der Kern hatte kein Muster", [r, /Seite gehört dir/.test(letzteFrage() || "")], [true, true]);
  frisch({ anhalt: { ...anhalt } }); lesung = "weiter";
  r = await KN.anhaltAntwort("ich mach selbst weiter", {});
  pruefe("Anhalten: Kern 'selbst', Modell 'weiter': Rueckfrage mit beiden", [r, letzteFrage(), KN.lauf.chips, !!KN.lauf.anhalt],
    [true, "Habe ich dich richtig verstanden: ich soll weitermachen, oder du suchst selbst weiter?", ["Weitermachen", "Ich suche selbst weiter"], true]);
  // ... und die Antwort darauf: ein Knopf
  r = await KN.anhaltAntwort("Ich suche selbst weiter", {});
  pruefe("Anhalten: Knopf der Rueckfrage gilt", [r, /Seite gehört dir/.test(letzteFrage() || "")], [true, true]);
  frisch({ anhalt: { ...anhalt } }); lesung = null;
  r = await KN.anhaltAntwort("mach weiter", {});
  pruefe("Anhalten: Lesung faellt aus: gezielte Rueckfrage statt allein entscheiden", [r, letzteFrage()], [true, "Habe ich dich richtig verstanden: ich soll weitermachen?"]);
  r = await KN.anhaltAntwort("hmm", {});
  pruefe("Anhalten: zweite unklare Antwort fragt nicht noch einmal", [r, KN.lauf.protokoll.filter((x) => x.e === "auswahl_rueckfrage").length], [false, 1]);
  frisch({ anhalt: { ...anhalt } }); lesung = null;
  await KN.anhaltAntwort("mach weiter", {});
  lesung = "weiter";
  r = await KN.anhaltAntwort("ja", {});
  pruefe("Anhalten: 'ja' auf die Rueckfrage", [r, KN.lauf.fortsetzenMit], [false, "suchen"]);

  frisch({ anhalt: { ...anhalt } }); lesung = "aendern";
  r = await KN.anhaltAntwort("eigentlich lieber nach Kreta", {});
  pruefe("Anhalten: getippte Aenderung geht ans Modell, kein fester Satz", [r, gesagt.filter((x) => x.wer === "bot").length], [false, 0]);
  frisch({ anhalt: { ...anhalt } }); lesung = null;
  r = await KN.anhaltAntwort("Ich möchte etwas ändern", {});
  pruefe("Anhalten: Knopf 'etwas aendern' bekommt den festen Satz", [r, /anders machen soll/.test(letzteFrage() || "")], [true, true]);

  /* 3. Budget-Halt */
  let vorgelegt = null;
  KN.auswahlVorlegen = async (ids) => { vorgelegt = ids; return []; };
  frisch({ budgetHalt: { ids: ["a", "b"], budget: 900 } }); lesung = "trotzdem"; vorgelegt = null;
  r = await KN.budgetAntwort("ok, lass mal sehen", {});
  pruefe("Budget-Halt: Modell versteht 'zeigen' ohne Wortmuster", [r, vorgelegt], [true, ["a", "b"]]);
  frisch({ budgetHalt: { ids: ["a"], budget: 900 } }); lesung = "keine"; vorgelegt = null;
  r = await KN.budgetAntwort("zeig mir lieber Häuser in Kreta mit Pool und mehr Platz", {});
  pruefe("Budget-Halt: 'zeig' in einem neuen Wunsch zeigt nicht", [r, vorgelegt], [false, null]);

  /* 4. Preisbezug */
  frisch({ profil: { erwachsene: 2 }, preisFrage: { betrag: 100, art: "bezug" }, chips: ["Für alle zusammen", "Pro Person"] }); lesung = "alle";
  r = await KN.budgetPruefen("Pro Person", {});
  pruefe("Preisbezug: Knopf 'Pro Person' gilt ohne Lesung", [r, lesungen, KN.lauf.preisDirekt], [false, 0, { feld: "maxPreis", wert: 200, proPerson: 100 }]);
  frisch({ profil: { erwachsene: 2 }, preisFrage: { betrag: 100, art: "bezug" } }); lesung = "person";
  r = await KN.budgetPruefen("je Nase", {});
  pruefe("Preisbezug: Modell liest 'je Nase' als pro Person, Kern rechnet", [r, KN.lauf.preisDirekt], [false, { feld: "maxPreis", wert: 200, proPerson: 100 }]);
  frisch({ profil: { erwachsene: 2 }, preisFrage: { betrag: 100, art: "bezug" } }); lesung = "alle";
  r = await KN.budgetPruefen("pro Person", {});
  pruefe("Preisbezug: Modell und Kern verschieden: Rueckfrage", [r, letzteFrage(), KN.lauf.preisDirekt || null],
    [true, "Habe ich dich richtig verstanden: 100 € pro Nacht für euch alle zusammen, oder 100 € pro Nacht pro Person?", null]);

  /* 5. Welches Haus */
  ctx.getItemById = (id) => ({ h1: { id: "h1", name: "Casa Sol" }, h2: { id: "h2", name: "Villa Mar" } })[id] || null;
  vm.runInContext("this.getItemById = getItemById;", ctx);
  frisch({ letzteVorlage: ["h1", "h2"], verlauf: [{ rolle: "bot", text: "Casa Sol liegt am Strand, Villa Mar im Ort." }] }); lesung = "h1";
  r = await KN.welchesHaus("buch das am Strand", {});
  pruefe("Welches Haus: Modell weiss es, keine Rueckfrage", [r, lesungen], [false, 1]);
  frisch({ letzteVorlage: ["h1", "h2"], verlauf: [{ rolle: "bot", text: "Casa Sol liegt am Strand, Villa Mar im Ort." }] }); lesung = "keine";
  r = await KN.welchesHaus("buch eins davon", {});
  pruefe("Welches Haus: unklar, der Kern fragt", [r, KN.lauf.chips], [true, ["Casa Sol buchen", "Villa Mar buchen"]]);

  /* 6. Kasse (Stufe 5, 08.12.2026) */
  frisch({ kasseZusageOffen: "h1" }); lesung = null;
  r = await KN.kasseZusageAntwort("Ja, abschließen", {});
  pruefe("Kasse: Knopf 'Ja, abschließen' -> weiter zur Pruefung", [r, KN.lauf.kasseZugesagt, KN.lauf.fortsetzenMit, lesungen], [false, "h1", "buchung_vorbereiten", 0]);
  frisch({ kasseZusageOffen: "h1" }); lesung = "ja";
  r = await KN.kasseZusageAntwort("jo mach das", {});
  pruefe("Kasse: getipptes Ja liest das Modell", [r, KN.lauf.kasseZugesagt], [false, "h1"]);
  frisch({ kasseZusageOffen: "h1" }); lesung = null;
  r = await KN.kasseZusageAntwort("Noch nicht", {});
  pruefe("Kasse: Knopf 'Noch nicht' wartet", [r, !KN.lauf.kasseZugesagt, /Sag einfach Bescheid/.test(letzteFrage() || "")], [true, true, true]);
  frisch({ kasseZusageOffen: "h1" }); lesung = "nein";
  r = await KN.kasseZusageAntwort("nein, erst noch ohne Versicherung", {});
  pruefe("Kasse: getipptes Nein mit Wunsch geht ans Modell", [r, !KN.lauf.kasseZugesagt], [false, true]);
  frisch({ flugNachfrage: "h1", profil: { flug: false, flugAb: "Frankfurt" } }); lesung = "mit";
  ctx.Flug = { set() {}, get: () => ({}) }; vm.runInContext("this.Flug = Flug;", ctx);
  r = await KN.flugNachfrageAntwort("na gut, dann doch mit", {});
  pruefe("Flug-Nachfrage: 'doch mit' setzt den Flug", [r, KN.lauf.profil.flug, KN.lauf.fortsetzenMit], [false, true, "buchung_vorbereiten"]);
  frisch({ flugNachfrage: "h1", profil: { flug: false } }); lesung = null;
  r = await KN.flugNachfrageAntwort("Ohne Flug", {});
  pruefe("Flug-Nachfrage: Knopf 'Ohne Flug' bleibt dabei", [r, KN.lauf.profil.flug, KN.lauf.fortsetzenMit], [false, false, "buchung_vorbereiten"]);
  frisch({ abschlussFrage: "h1" }); lesung = "pruefen";
  r = await KN.abschlussAntwort("ja mach du das", {});
  pruefe("Abschluss: Modell liest 'mach du' als pruefen", [r, KN.lauf.fortsetzenMit], [false, "buchung_abschliessen"]);
  frisch({ abschlussFrage: "h1" }); lesung = "selbst";
  r = await KN.abschlussAntwort("Ich prüfe selbst", {});
  pruefe("Abschluss: Knopf 'Ich prüfe selbst'", [r, KN.lauf.fortsetzenMit || null, /Buchung abschließen/.test(letzteFrage() || "")], [false, null, true]);
  frisch({ zimmerFrage: { id: "h1", namen: ["Doppelzimmer", "Familienzimmer"] } }); lesung = "Familienzimmer";
  r = await KN.zimmerAntwort("das grössere bitte", {});
  pruefe("Zimmer: Modell versteht 'das groessere', Buchung geht weiter", [r, KN.lauf.profil.zimmerTyp, KN.lauf.fortsetzenMit], [false, "Familienzimmer", "buchung_vorbereiten"]);
  // Absichten, die der Kern erkennt: das Modell bestaetigt, sonst geht die Nachricht ans Modell
  frisch(); lesung = "keine";
  r = await KN.kernAbsichtBestaetigt("der Flug geht um 9 Uhr", {}, "ankunft", "Ankunft am Haus");
  pruefe("Absicht: ohne Bestaetigung handelt der Kern nicht", r, false);
  frisch(); lesung = null;
  r = await KN.kernAbsichtBestaetigt("15 Uhr", {}, "ankunft", "Ankunft am Haus");
  pruefe("Absicht: faellt die Lesung aus, handelt der Kern nicht allein", r, false);
  frisch(); lesung = "ja";
  r = await KN.kernAbsichtBestaetigt("wir sind gegen 15 Uhr da", {}, "ankunft", "Ankunft am Haus");
  pruefe("Absicht: mit Bestaetigung handelt der Kern", r, true);

  /* Der Kern antwortet nie vor dem Modell (Tom, 26.12.2026): Liest es die
     Nachricht anders oder gar nicht, geht sie den normalen Weg. */
  const NACHT = { profil: { erwachsene: 2, kinder: 0, monat: 5 }, gefragt: "preis" };
  for (const [name, text, lauf, wie] of [["Kommazahl", "11,5 Nächte", { profil: { monat: 5 }, gefragt: "dauer" }, "kommaPruefen"], ["Preisangabe", "40 Euro pro Nacht", NACHT, "budgetPruefen"]]) {
    for (const [l, soll] of [["ja", true], ["keine", false], [null, false]]) {
      frisch(structuredClone(lauf)); lesung = l;
      r = await KN[wie](text, {});
      pruefe(`${name}: Modell liest ${l || "nichts"} - Kern ${soll ? "fragt" : "haelt sich heraus"}`, [!!r, lesungen > 0, !!letzteFrage()], [soll, true, soll]);
    }
  }
  frisch({ ...structuredClone(NACHT), chips: ["40 Euro pro Nacht"] }); lesung = "keine";
  r = await KN.budgetPruefen("40 Euro pro Nacht", {});
  pruefe("Preisangabe als Knopf: der Kern handelt ohne Lesung", [!!r, lesungen], [true, 0]);
  frisch({ profil: { erwachsene: 2, flugId: "x" }, flugWartet: "h1" }); lesung = "keine";
  r = await KN.flugAntwort("ist da ein Koffer dabei?", {});
  pruefe("Nach der Flugwahl: eine Frage bereitet nichts vor", [r, KN.lauf.fortsetzenMit || null, KN.lauf.flugWartet], [false, null, "h1"]);
  // Jede Vorstufe in eingabeInnen, die selbst antwortet, muss das Modell fragen
  const kq = require("fs").readFileSync(require("path").join(__dirname, "kern.js"), "utf8"), stueck = (n) => { const i = kq.search(new RegExp(`^  (async )?${n}\\(`, "m")); return kq.slice(i, kq.indexOf("\n  },", i)); };
  const vor = [...stueck("eingabeInnen").matchAll(/if \([^\n]*?(?:await )?this\.([a-zA-Z]+)\(t, opts\)\) return;/g)].map((m) => m[1]);
  pruefe("Alle Vorstufen lassen zuerst das Modell lesen", [vor.length >= 17, vor.filter((n) => !/auswahlKlaeren|kernAbsichtBestaetigt|modellSiehtEsAuch|auswahlLesen/.test(stueck(n)))], [true, []]);

  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
