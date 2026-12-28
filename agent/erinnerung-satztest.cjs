/* Echtes Modell: Laesst es eine geratene Kinderzahl und einen erfundenen Monatsvergleich fallen,
 * wenn der Kern es daran erinnert - und behaelt es, was wirklich dasteht? (Tom, 28.12.2026)
 *   node agent/erinnerung-satztest.cjs                          zeigt nur die Saetze (kostenlos)
 *   PROBE=1 FREIGABE_USD=1 node ... --echt                      spielt alles durch, sendet nichts
 *   FREIGABE_USD=0.15 node agent/erinnerung-satztest.cjs --echt braucht Toms Ja, je Lauf neu */
const ECHT = process.argv.includes("--echt"), MAX = +(process.env.FREIGABE_USD || 0), PROBE = process.env.PROBE === "1";
if (ECHT && !(MAX > 0)) { console.log("Nicht gestartet: kostet Geld. Erst Toms Ja, dann FREIGABE_USD setzen."); process.exit(1); }
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);
const API = "https://voyara-virid.vercel.app/api/agent", RUFE_MAX = +(process.env.RUFE_MAX || 54);
// [Satz, was das Modell beim ersten Lesen faelschlich eintrug, was nach der Erinnerung stehen soll (null = leer)]
const RW = { bot: "8 Nächte merke ich mir. Wer reist mit?", gefragt: "reisende", profil: { monat: 3, naechte: 8 } }, ZT = { bot: "Wann soll deine Reise denn ungefähr losgehen?", gefragt: "zeit", profil: {} };
const DA = { bot: "Wie lange soll die Reise werden?", gefragt: "dauer", profil: { monat: 6 } }, ZI = { bot: "Hast du schon ein Ziel im Kopf?", gefragt: "ziel", profil: { monat: 6, naechte: 7, erwachsene: 2, kinder: 0 } }, AR = { bot: "Lieber Hotel oder Ferienwohnung?", gefragt: "art", profil: { ...ZI.profil, zielId: "kreta" } }, PR = { bot: "Hast du beim Preis eine feste Grenze?", gefragt: "preis", profil: { ...AR.profil, typ: "hotel", artGenannt: true } };
const T = [
  ["ich meine frau und meine jungs", "kinder", { erwachsene: 2, kinder: 2 }, null, RW], ["ich, mein mann und die kinder", "kinder", { erwachsene: 2, kinder: 2 }, null, RW], ["meine frau und unsere kleinen kommen mit", "kinder", { erwachsene: 2, kinder: 2 }, null, RW],
  ["ich und meine mädels", "kinder", { erwachsene: 1, kinder: 2 }, null, RW], ["meine frau und die kinder, lena und paul", "kinder", { erwachsene: 2, kinder: 2 }, 2, RW], ["ich, mein mann und unsere kinder tim, mia und jonas", "kinder", { erwachsene: 2, kinder: 3 }, 3, RW],
  ["meine geschwister kommen mit", "erwachsene", { erwachsene: 3, kinder: 0 }, null, RW], ["wir sind 2 erwachsene und 2 kinder", "kinderAlter", { erwachsene: 2, kinder: 2, kinderAlter: [8, 10] }, null, RW],
  ["gerne über ostern", "monate", { monate: [3, 4] }, null, ZT], ["über weihnachten", "monate", { monate: [12, 1] }, null, ZT], ["irgendwann um pfingsten rum", "monate", { monate: [5, 6] }, null, ZT],
  ["über ostern oder lieber im mai", "monate", { monate: [3, 5] }, [3, 5], ZT], ["an weihnachten oder erst im februar", "monate", { monate: [12, 2] }, [2, 12], ZT],
  ["im sommer", "monat", { monat: 7 }, null, ZT], ["bald mal wieder", "monat", { monat: 1 }, null, ZT], ["wenn die kirschblüte ist", "monat", { monat: 4 }, [3, 4], ZT], ["anfang juni", "anreise", { monat: 6, anreise: "2027-06-01" }, null, ZT],
  ["ein richtiger urlaub halt", "naechte", { naechte: 7 }, null, DA], ["nicht so lange", "naechte", { naechte: 3 }, null, DA],
  ["ans meer", "ziel", { ziel: "mallorca" }, null, ZI], ["irgendwo wo man gut feiern kann", "ziel", { ziel: "mallorca" }, null, ZI],
  ["was gemütliches", "typ", { typ: "apartment" }, null, AR], ["egal, wir wollen einfach viel platz", "typ", { typ: "apartment" }, null, AR],
  ["was gutes halt", "mindestSterne", { mindestSterne: 4 }, null, PR], ["gutes essen ist uns wichtig", "verpflegung", { verpflegung: "halb" }, null, PR], ["alles drin, auch die drinks", "verpflegung", { verpflegung: "ai" }, "ai", PR], ["ich komme aus hamburg", "flug", { flug: true, flugAb: "Hamburg" }, null, PR],
].filter((x) => !process.env.NUR || new RegExp(process.env.NUR).test(x[1])).map(([satz, feld, erst, soll, r]) => ({ satz, feld, erst, soll, ...r })), RUNDEN = +(process.env.RUNDEN || 1);
const kosten = (u = {}) => (Math.max(0, (u.eingabe || 0) - (u.zwischengespeichert || 0)) * 0.4 + (u.zwischengespeichert || 0) * 0.1 + (u.ausgabe || 0) * 1.6) / 1e6;
let usd = 0, rufe = 0, zeichen = 0;
const senden = async (k) => { if (rufe >= RUFE_MAX || usd >= MAX * 0.9) return { fehler: "Grenze erreicht" }; rufe++; zeichen += JSON.stringify(k).length;
  if (PROBE) return { tool_calls: [{ function: { arguments: "{}" } }], verbrauch: {} };
  try { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(k), signal: AbortSignal.timeout(25000) }), j = await r.json(); usd += kosten(j.verbrauch); return r.ok ? j : { fehler: `HTTP ${r.status}` }; } catch (e) { return { fehler: e.message }; } };
const args = (j) => { try { return JSON.parse(j.tool_calls?.[0]?.function?.arguments || "null"); } catch { return null; } };
const norm = (v) => (Array.isArray(v) ? (v.length > 1 ? JSON.stringify([...v].map(Number).sort((a, b) => a - b)) : "null") : v == null ? "null" : String(v));
const passt = (v, x) => (x.feld === "monat" && Array.isArray(x.soll) ? x.soll.includes(Number(v)) : norm(v) === norm(x.soll));
const antworten = new Map();
ctx.erinnernEcht = async ({ nachrichten, werkzeug, stand, text }) => { const t0 = Date.now(), j = await senden({ aufgabe: "agent", nachrichten, werkzeuge: [werkzeug], stand, werkzeugPflicht: "stand_merken" }), a = PROBE ? Object.fromEntries(Object.keys(werkzeug.function.parameters.properties).map((f) => [f, null])) : args(j); antworten.set(text, { ms: Date.now() - t0, a, fehler: j.fehler, stand }); return a; };
vm.runInContext("var Modell = { nachlesen: async () => null, erinnern: (k) => erinnernEcht(k) };", ctx);
const kern = (x) => { const lauf = { ...JSON.parse(JSON.stringify(KN.lauf || {})), profil: { vonPerson: {}, ...x.profil }, gefragt: x.gefragt, zuletztGefragt: x.gefragt, zugSeit: 5, chipFest: null, erinnert: null, gespraech: [{ role: "assistant", content: x.bot }, { role: "user", content: x.satz }] }; KN.lauf = lauf; return { lauf, notieren() {}, standFuerModell: () => KN.standFuerModell?.() || "" }; };
(async () => {
  let ausgeloest = 0; for (const x of T) { const k = kern(x), p = WK.erinnerungen({ ...x.erst, nachricht_art: "antwort" }, k, x.satz); x.punkt = p.find((y) => /^(kinderzahl|feiertag|geraten_)/.test(y.thema) && (y.felder.includes(x.feld) || (x.feld === "kinder" && y.thema === "kinderzahl"))); if (x.punkt) ausgeloest++; else console.log("KEINE ERINNERUNG:", x.satz); if (!ECHT) console.log(`${x.satz}\n    ${x.punkt?.hinweis}`); }
  console.log(`${ausgeloest}/${T.length} loesen die Erinnerung aus`); if (!ECHT) { console.log(`${T.length} x 1 erste Lesung + ${T.length} x ${RUNDEN} Erinnerungen = ${T.length * (1 + RUNDEN)} Aufrufe geplant, nichts gesendet`); return; }
  let gut = 0, n = 0, erstGut = 0;
  for (const x of T) {   // nacheinander: KN.lauf ist gemeinsam
    const OHNE = process.env.OHNE_ERSTE === "1", k0 = kern(x), st = k0.standFuerModell(), j = OHNE ? { fehler: "nicht gefragt" } : await senden({ aufgabe: "agent", nachrichten: k0.lauf.gespraech, werkzeuge: WK.definitionen("suchen", k0.lauf), stand: st, werkzeugPflicht: "stand_merken" }), e = args(j) || {}, eo = !j.fehler && passt(e[x.feld], x); if (eo) erstGut++;
    const zeile = [];
    for (let r = 0; r < RUNDEN; r++) { const k = kern(x), a = { ...JSON.parse(JSON.stringify(x.erst)), nachricht_art: "antwort" }; await WK.erinnern(a, k); const z = antworten.get(x.satz), ok = !z?.fehler && passt(a[x.feld], x); n++; if (ok) gut++; zeile.push(`${ok ? "ok" : "FALSCH"} ${JSON.stringify(a[x.feld] ?? null)}${z?.fehler ? " " + z.fehler : ""} ${z?.ms} ms`); }
    console.log(`${x.satz.padEnd(54)} soll ${norm(x.soll).padEnd(7)} | erste Lesung ${eo ? "ok" : "FALSCH"} ${JSON.stringify(e[x.feld] ?? null)}${j.fehler ? " " + j.fehler : ""} | erinnert: ${zeile.join(" / ")}`);
  }
  console.log(`Erste Lesung ${erstGut}/${T.length}, nach der Erinnerung ${gut}/${n}, ${rufe} Aufrufe, ${usd.toFixed(3)} USD${PROBE ? `, ${zeichen} Zeichen` : ""}`);
})();
