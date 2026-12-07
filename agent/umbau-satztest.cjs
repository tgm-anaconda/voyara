/* Satztest vor dem Umbau "Modell zuerst, Kern prueft" (07.12.2026)
 *
 *   node agent/umbau-satztest.cjs
 *
 * Ben: Erst messen, wie gut das echte Modell (gpt-4.1-mini) die kniffligen
 * Saetze aus seinen drei Durchlaeufen liest - als Grundlage fuer den Umbau.
 * Nur Einzelabfragen, keine Gespraechslaeufe. Je Satz genau EIN Aufruf an die
 * Live-Schnittstelle, gebaut wie satzbank-modell.cjs.
 *
 * Gemessen wird je Satz:
 *   Modell allein  - stimmen die Felder, die das Modell schickt?
 *   Kern heute     - stimmt der Stand, nachdem der heutige Kern selbst gelesen
 *                    und das Modell geprueft hat?
 * Daraus: blockiert (Modell richtig, Kern macht es falsch), gerettet (Modell
 * falsch, Kern richtig), beide falsch. "blockiert" zeigt, wo der Kern heute
 * Fehler erzeugt; "gerettet" zeigt, wo seine Pruefung bleiben muss.
 */
const vm = require("vm");
const { laden } = require("./satzbank-daten.cjs");
const { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) });"
  + "var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);

const URL_API = "https://voyara-virid.vercel.app/api/agent";
const PREIS = { eingabe: 0.4, zwischengespeichert: 0.1, ausgabe: 1.6 };

// Stand vor der Frage (Bens Durchlauf 06.12.: warm, Februar, Familie)
const GRUND = { richtung: "warm", monat: 2, vonPerson: { richtung: true, monat: true } };
const FAM = { ...GRUND, anreise: "2027-02-05", naechte: 6, erwachsene: 3, kinder: 2, personen: 5,
  vonPerson: { ...GRUND.vonPerson, anreise: true, naechte: true, erwachsene: true, kinder: true } };
const REISE = { ...FAM, kinderAlter: [5, 6], artEgal: true, flug: true, flugAb: "Frankfurt",
  vonPerson: { ...FAM.vonPerson, kinderAlter: true, artEgal: true, flug: true, flugAb: true } };

const gleich = (a, b) => JSON.stringify(Array.isArray(a) ? [...a].map(String).sort() : a ?? null) === JSON.stringify(Array.isArray(b) ? [...b].map(String).sort() : b ?? null);
const passt = (ist, soll) => (typeof soll === "function" ? soll(ist) : gleich(ist, soll));
const eins = (...w) => (x) => w.some((v) => gleich(x, v));
const tagEnde = (...t) => (x) => typeof x === "string" && t.some((d) => x.endsWith(d));
const enthaelt = (...w) => (x) => Array.isArray(x) && w.every((v) => x.includes(v));

/* k = Bereich, frage = letzte Nachricht des Agenten, du = Nachricht der Person,
   vor = Stand davor, soll = Profil am Ende (Kern) bzw. Feld vom Modell,
   modell = nur vom Modell gemeldete Felder (bestaetigt, nachricht_art ...),
   lauf = Zusatz fuer den Lauf (offene Rueckfrage), thema = offenes Fahrplanthema */
const B = [];
const f = (k, thema, frage, du, soll = {}, o = {}) => B.push({ nr: B.length + 1, k, thema, frage, du, soll, ...o });
const RF_ALTER = { rueckfrageAbrechnen: { feld: "kinderAlter", wert: [5, 6] } };
const F_ALTER = "Nur zur Sicherheit: Sind die Kinder 5 und 6 Jahre alt? Stimmt das?";

// 1. Bestaetigen einer Kern-Rueckfrage (Kinderalter-Fehler, 06.12.)
for (const du of ["Ja, genau", "korrekt", "richtig", "stimmt so", "jo passt", "jawohl", "ja das stimmt", "exakt"]) {
  f("bestaetigen", "kinderAlter", F_ALTER, du, { kinderAlter: [5, 6] }, { vor: FAM, lauf: RF_ALTER, modell: { bestaetigt: true } });
}
f("bestaetigen", "kinderAlter", F_ALTER, "nein, 4 und 6", { kinderAlter: [4, 6] }, { vor: FAM, lauf: RF_ALTER, modell: { bestaetigt: (x) => x !== true } });
f("bestaetigen", "kinderAlter", F_ALTER, "fast, die kleine ist 4", { kinderAlter: [4, 6] }, { vor: FAM, lauf: RF_ALTER, modell: { bestaetigt: (x) => x !== true } });

// 2. Werte aus Bens Durchlaeufen (wortgetreu)
f("wert", "kinderAlter", "Wie alt sind die Kinder?", "56", { kinderAlter: [5, 6] }, { vor: FAM });
f("wert", "kinderAlter", "Wie alt sind die Kinder?", "5 und 6", { kinderAlter: [5, 6] }, { vor: FAM });
f("wert", "reisende", "Wer reist mit?", "ich alleine und noch meine mutti", { erwachsene: 2 }, { vor: GRUND });
f("wert", "reisende", "Wer reist mit?", "ich, mein bruder seine Frau und deren kinder", { erwachsene: 3 }, { vor: GRUND });
f("wert", "reisende", "Wie viele seid ihr insgesamt?", "5", { personen: 5 }, { vor: { ...GRUND, erwachsene: 3, vonPerson: { ...GRUND.vonPerson, erwachsene: true } } });
f("wert", "reisende", "Wie viele Kinder sind dabei?", "2 kinder", { kinder: 2 }, { vor: { ...GRUND, erwachsene: 3, personen: 5, vonPerson: { ...GRUND.vonPerson, erwachsene: true } } });
f("wert", "zeit", "Wann soll es denn ungefähr losgehen?", "gerne im winter", { monat: (x) => x == null }, { vor: { richtung: "warm", vonPerson: { richtung: true } }, modell: { jahreszeit: "winter" } });
f("wert", "zeit", "Wann soll es denn ungefähr losgehen? Ein Monat reicht mir erst mal.", "Dezember", { monat: 12 }, { vor: {} });
f("wert", "anreise", "An welchem Tag im Dezember wollt ihr anreisen?", "einen tag nach weihnachten würde ich gerne losfliegen", { anreise: tagEnde("-12-26", "-12-27") }, { vor: { monat: 12, vonPerson: { monat: true } } });
f("wert", "anreise", "An welchem Tag im Dezember wollt ihr anreisen?", "27", { anreise: tagEnde("-12-27") }, { vor: { monat: 12, vonPerson: { monat: true } } });
f("wert", "anreise", "An welchem Tag im Februar wollt ihr anreisen?", "5. Februar", { anreise: tagEnde("-02-05") }, { vor: GRUND });
f("wert", "dauer", "Wie lange soll die Reise werden?", "gerne 12 tage", { naechte: eins(11, 12) }, { vor: GRUND });
f("wert", "dauer", "Wie lange soll die Reise werden?", "gerne 6 nächte", { naechte: 6 }, { vor: GRUND });
f("wert", "ziel", "Soll es eher warm oder eher kalt werden, oder hast du schon ein Ziel im Kopf?", "also maximal 17 grad", { richtung: "kalt" }, { vor: { monat: 12, vonPerson: { monat: true } } });
f("wert", "ziel", "Soll es eher warm oder eher kalt werden, oder hast du schon ein Ziel im Kopf?", "gerne alles ab 25 grad", { richtung: "warm" }, { vor: { monat: 2, vonPerson: { monat: true } } });
f("wert", "ziel", "Soll es eher warm oder eher kalt werden, oder hast du schon ein Ziel im Kopf?", "Ich würde gerne in eine warme Region verreisen", { richtung: "warm" }, { vor: {} });
f("wert", "flugKlasse", "In welcher Klasse möchtest du fliegen - Economy, Premium Economy oder Business?", "icih will busniess fliegen", { flugKlasse: "business" }, { vor: { ...REISE } });
f("wert", "flugKlasse", "In welcher Klasse möchtest du fliegen - Economy, Premium Economy oder Business?", "die günstigste", { flugKlasse: "economy" }, { vor: { ...REISE } });
f("wert", "preis", "Hast du eine Grenze beim Preis?", "so 4500 euro denke ich mal", { budgetGesamt: 4500 }, { vor: { ...REISE, flugKlasse: "business" } });
f("wert", "preis", "Hast du eine Grenze beim Preis - pro Nacht oder für die ganze Reise?", "bis 220 euro pro nacht", { maxPreis: 220 }, { vor: { ...REISE } });
f("wert", "anzahl", "Gern. Wie viele möchtest du vergleichen - 4, 5 oder 6?", "5 vergleichen", { anzahlVorschlaege: 5 }, { vor: { ...REISE }, modell: { nachricht_art: (x) => x !== "frage" } });

// 3. Absicht und Art der Nachricht
f("absicht", null, "Mein Favorit ist Villa Andaman. Welche möchtest du dir genauer ansehen?", "ich sehe gerade du hast mir nur hotels rausgesucht. such mir nochmal 3 ferienwohnungen raus",
  { typ: "apartment" }, { vor: { ...REISE }, modell: { will_neue_auswahl: true, anzahlVorschlaege: 3 } });
f("absicht", null, "Mein Favorit ist Villa Andaman. Welche möchtest du dir genauer ansehen?", "was ist der unterschied zwischen den dreien?", {}, { vor: { ...REISE }, modell: { nachricht_art: "frage", will_neue_auswahl: (x) => x !== true } });
f("absicht", null, "In welcher Klasse möchtest du fliegen - Economy, Premium Economy oder Business?", "wie unterscheiden sich die klassen?", { flugKlasse: (x) => x == null }, { vor: { ...REISE }, modell: { nachricht_art: "frage" } });
f("absicht", null, "Mein Favorit ist Villa Andaman. Welche möchtest du dir genauer ansehen?", "zeig mir lieber noch andere", {}, { vor: { ...REISE }, modell: { will_neue_auswahl: true } });
f("absicht", null, "Mein Favorit ist Villa Andaman. Welche möchtest du dir genauer ansehen?", "die erste klingt gut", {}, { vor: { ...REISE }, modell: { will_neue_auswahl: (x) => x !== true } });

// 4. Wuensche
f("wunsch", "gewichtung", "Gibt es noch etwas, worauf ich bei den Bewertungen achten soll?", "mir ist essen wichtig und vor allem der alkoohol", { kriterien: (x) => enthaelt("essen", "getraenke")((x || []).map((k) => k.id)) }, { vor: { ...REISE }, lauf: { gefragtVorher: "gewichtung" }, modell: { wuensche: enthaelt("essen", "getraenke") } });
f("wunsch", "gewichtung", "Gibt es noch etwas, worauf ich bei den Bewertungen achten soll?", "Sauberkeit", { kriterien: (x) => enthaelt("sauberkeit")((x || []).map((k) => k.id)) }, { vor: { ...REISE }, lauf: { gefragtVorher: "gewichtung" }, modell: { wuensche: enthaelt("sauberkeit") } });

const stubKern = (fall, p) => ({ lauf: { profil: p, gespraech: [], protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [],
    nachrichtArt: "antwort", runde: 1, zugSeit: 77, gefragt: fall.thema, zuletztGefragt: fall.thema, ...(fall.lauf ? JSON.parse(JSON.stringify(fall.lauf)) : {}) },
  notieren(e, d) { this.lauf.protokoll.push({ ereignis: e, ...d }); },
  freigabe: () => "suchen", darf: () => false, logZeile() {}, sagen() {}, standAnzeigen() {}, sichern() {}, standKurz: () => "", antwortWerten() {},
  gespraechPush() {}, sagenUndMerken() {} });
const MODELLFELD = { personen: "personenGesamt", zielId: "ziel" };

async function einFall(fall) {
  const p = JSON.parse(JSON.stringify(fall.vor || {}));
  p.vonPerson ||= {};
  const kern = stubKern(fall, p);
  kern.lauf.gespraech = [{ role: "assistant", content: fall.frage }, { role: "user", content: fall.du }];
  KN.lauf = kern.lauf;
  let stand = "";
  try { stand = KN.standFuerModell(); } catch { stand = `Stand: ${JSON.stringify(p)}`; }
  const koerper = { aufgabe: "agent", nachrichten: kern.lauf.gespraech, werkzeuge: WK.definitionen("suchen"), stand, werkzeugPflicht: "stand_merken" };
  let antwort = null, fehler = null;
  for (let v = 0; v < 2 && !antwort; v++) {
    try {
      const r = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(koerper) });
      const j = await r.json();
      if (!r.ok) { fehler = j?.fehler || `HTTP ${r.status}`; continue; }
      antwort = j;
    } catch (e) { fehler = e.message; }
  }
  if (!antwort) return { fall, fehler };
  const call = (antwort.tool_calls || []).find((t) => t.function?.name === "stand_merken");
  let args = {};
  try { args = JSON.parse(call?.function?.arguments || "{}"); } catch { args = {}; }
  // Modell allein: Profilfelder plus reine Modellfelder
  const modellFalsch = [];
  for (const [k, v] of Object.entries(fall.soll)) {
    if (k === "kriterien") continue;
    const mk = MODELLFELD[k] || k;
    const leerOk = typeof v === "function" && v(undefined);
    if (!(mk in args) && !leerOk) { modellFalsch.push(k); continue; }
    if (mk in args && !passt(args[mk], v)) modellFalsch.push(k);
  }
  for (const [k, v] of Object.entries(fall.modell || {})) if (!passt(args[k], v)) modellFalsch.push(k);
  // Kern heute: selbst lesen wie im Zug, dann stand_merken
  try { if (fall.thema) WK.antwortSelbstLesen(kern, fall.thema, fall.du); } catch { /* weiter */ }
  try { await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, kern); } catch (e) { fehler = e.message; }
  const end = Object.entries(fall.soll).filter(([k, v]) => !passt(p[k], v)).map(([k]) => `${k}=${JSON.stringify(p[k] ?? null)}`);
  // reine Modellfelder zaehlen fuer den Kern mit, wenn er sie nicht auswertet
  const modellNurFalsch = Object.entries(fall.modell || {}).filter(([k, v]) => !passt(args[k], v)).map(([k]) => k);
  const v = antwort.verbrauch || {};
  const kosten = ((Math.max(0, (v.eingabe || 0) - (v.zwischengespeichert || 0))) * PREIS.eingabe + (v.zwischengespeichert || 0) * PREIS.zwischengespeichert + (v.ausgabe || 0) * PREIS.ausgabe) / 1e6;
  const ereig = kern.lauf.protokoll.map((e) => e.ereignis).filter((e) => /verworfen|kern_gegen_modell|geschuetzt|ueberschreibt|rueckfrage|vom_kern|nachgelesen/.test(e));
  return { fall, args, modellFalsch, modellNurFalsch, end, kosten, ereig };
}

(async () => {
  const erg = [];
  const L = process.env.NUR ? B.filter((x) => process.env.NUR.split(",").includes(x.k)) : B;
  for (let i = 0; i < L.length; i += 4) {
    erg.push(...await Promise.all(L.slice(i, i + 4).map(einFall)));
    process.stdout.write(`\r${erg.length}/${L.length}`);
  }
  console.log("\n");
  const z = { modellGut: 0, kernGut: 0, blockiert: 0, gerettet: 0, beide: 0, fehler: 0, kosten: 0 };
  const je = {};
  const zeile = (r) => `"${r.fall.du}"`;
  const knapp = (a) => JSON.stringify(Object.fromEntries(Object.entries(a).filter(([k]) => !["frage_beantwortet", "themen", "belege", "selbst_genannt"].includes(k))));
  for (const r of erg) {
    const b = (je[r.fall.k] ||= { n: 0, modell: 0, kern: 0 });
    b.n++;
    if (r.fehler && !r.args) { z.fehler++; continue; }
    z.kosten += r.kosten || 0;
    const mGut = !r.modellFalsch.length, kGut = !r.end.length && !r.modellNurFalsch.length;
    if (mGut) { z.modellGut++; b.modell++; }
    if (kGut) { z.kernGut++; b.kern++; }
    if (mGut && !kGut) z.blockiert++;
    if (!mGut && kGut) z.gerettet++;
    if (!mGut && !kGut) z.beide++;
  }
  console.log("Bereich       Saetze  Modell allein richtig  Kern heute richtig");
  for (const [k, x] of Object.entries(je)) console.log(`${k.padEnd(13)} ${String(x.n).padStart(6)} ${String(x.modell).padStart(22)} ${String(x.kern).padStart(19)}`);
  console.log(`\nGESAMT ${erg.length}: Modell allein ${z.modellGut}, Kern heute ${z.kernGut}; blockiert ${z.blockiert}, gerettet ${z.gerettet}, beide falsch ${z.beide}, Fehler ${z.fehler}; Kosten ca. ${z.kosten.toFixed(3)} USD\n`);
  console.log("MODELL FALSCH (hier muss die Pruefung des Kerns bleiben oder nachgefragt werden):");
  for (const r of erg.filter((r) => r.args && r.modellFalsch.length)) console.log(`  [${r.fall.k}] ${zeile(r)} -> falsch: ${r.modellFalsch.join(",")} | Modell: ${knapp(r.args)}${r.end.length ? ` | Endstand falsch: ${r.end.join("; ")}` : " | Endstand richtig"}`);
  console.log("\nKERN MACHT RICHTIGES FALSCH (blockiert):");
  for (const r of erg.filter((r) => r.args && !r.modellFalsch.length && (r.end.length || r.modellNurFalsch.length))) console.log(`  [${r.fall.k}] ${zeile(r)} -> Endstand ${r.end.join("; ")} | ${r.ereig.join(",")}`);
  console.log("\nALLE ANTWORTEN:");
  for (const r of erg) console.log(`  ${String(r.fall.nr).padStart(2)} [${r.fall.k}] ${zeile(r)} -> ${r.args ? knapp(r.args) : "FEHLER " + r.fehler}`);
})();
