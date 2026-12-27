/* Echtes Modell: erkennt es Haus, Thema und Art der Frage? (Toms Ja vom 27.12.2026: EIN Lauf, hoechstens 68 Aufrufe und 0,10 USD)
 *   node agent/hausfrage-satztest.cjs                       zeigt nur die Saetze (kostenlos)
 *   FREIGABE_USD=0.10 node agent/hausfrage-satztest.cjs --echt */
const ECHT = process.argv.includes("--echt"), MAX = +(process.env.FREIGABE_USD || 0);
if (ECHT && !(MAX > 0)) { console.log("Nicht gestartet: kostet Geld. Erst Toms Ja, dann FREIGABE_USD setzen."); process.exit(1); }
const fs = require("fs"), path = require("path"), ORDNER = path.dirname(process.env.DATEN || __filename), vm = require("vm"), { laden } = require(process.env.DATEN || "./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(fs.readFileSync(path.join(ORDNER, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);
const API = "https://voyara-virid.vercel.app/api/agent", P = "h12", A = "h13", C = "h19";   // Bildschirm: C, P, A
KN.lauf = { ...(KN.lauf || {}), profil: { zielId: "mallorca", monat: 5, von: "2027-05-10", bis: "2027-05-17", anreise: "2027-05-10", naechte: 7, erwachsene: 2, kinder: 0, personen: 2, zimmer: 1, typ: "hotel", artGenannt: true, verpflegung: "ai", maxPreis: 400, bewertungEgal: true, ausstattung: ["pool"], beratung: "auswahl", vorgehen: "top3", gewichtungEgal: true, flug: false, anzahlVorschlaege: 3, vonPerson: { zielId: true, monat: true, naechte: true, erwachsene: true, kinder: true, typ: true, verpflegung: true, maxPreis: true, flug: true } }, protokoll: [], gespraech: [], verlauf: [], letzteVorlage: [P, C, A], kartenReihenfolge: [C, P, A], partnerId: P, vorlagen: 1, zugSeit: 9 };
const nenn = (id) => vm.runInContext(`getItemById("${id}").name`, ctx), N = { [P]: nenn(P), [A]: nenn(A), [C]: nenn(C) };
const g = (l, ...x) => { const m = [...(l || [])].sort().join(); return x.some((y) => [...y].sort().join() === m); };
// [Satz, Haeuser (null = egal), Angaben (Moeglichkeiten), Bewertungen (Moeglichkeiten), Vergleich]
const T = [
  ["Gibt es im ersten WLAN und was kostet das?", [C], [["wifi"]], [[]]], ["Was sagen die Gäste zum WLAN im ersten?", [C], [[]], [["wlan"]]], ["Wie ist das WLAN im ersten?", [C], [["wifi"]], [["wlan"]]],
  ["Hat das zweite einen Pool?", [P], [["pool"]], [[]]], ["Wie ist der Pool im dritten so?", [A], [["pool"], []], [["pool"], ["poolbereich"]]], ["Hat das letzte einen Aufzug?", [A], [["nicht_dabei"]], [[], ["nicht_dabei"]]],
  ["Kann man da beim ersten Tennis spielen?", [C], [["nicht_dabei"]], [[], ["nicht_dabei"]]], ["Gibt es am zweiten Hotel eine Ladesäule fürs E-Auto?", [P], [["nicht_dabei"], ["parking"], ["nicht_dabei", "parking"]], [[], ["nicht_dabei"]]],
  [`Ist es im ${N[A]} laut?`, [A], [[]], [["ruhe"], ["laerm"], ["lage", "ruhe"]]], [`Was kostet das ${N[C]} insgesamt?`, [C], [["preis"]], [[]]], ["Wie weit ist das erste vom Strand weg?", [C], [["strand"], ["beachfront", "strand"]], [[]]],
  ["Sind im zweiten Hunde erlaubt?", [P], [["petsAllowed"]], [[]]], ["Ist das Essen im zweiten gut?", [P], [[]], [["essen"]]], ["Wie sauber ist das dritte laut Bewertungen?", [A], [[]], [["sauberkeit"]]],
  ["Worin unterscheiden sich die drei?", null, null, null, "x"], ["Mach mir mal eine Tabelle mit allen drei", null, null, null, "tabelle"], ["Vergleich das erste und das dritte", [C, A], null, null, "x"], ["Welches von denen hat den besseren Strand?", null, null, null, null],
  ["Welches hat das bessere WLAN?", null, null, null, null], ["Nicht das erste, sondern das andere daneben, hat das eine Sauna?", [P], [["sauna"]], [[]]], ["Was ist das Schlechteste am zweiten?", [P], null, null],
  ["Hat eins davon einen Kinderclub?", null, [["kidsClub"]], [[]]], ["Gibt es beim ersten eine Klimaanlage und funktioniert die auch?", [C], [["aircon"]], [["klima"]]], ["Und wie sieht's mit Parken beim letzten aus?", [A], [["parking"]], [[], ["parken"]]],
  // Hier darf KEINE Hausfrage stehen
  ["Zeig mir lieber andere Hotels", "keine"], ["Doch lieber zwei Wochen", "keine"], ["Danke, das reicht mir erstmal", "keine"], ["Wie storniere ich eigentlich?", "keine"],
  // Ziele: dazu oder statt
  ["Nimm noch Kreta mit dazu", "ziel", false], ["Doch lieber Kreta statt Mallorca", "ziel", true], ["Eigentlich will ich nur nach Kreta", "ziel", true], ["Kreta fände ich auch spannend", "ziel", false],
  // Andere Auswahl
  ["Such mir bitte ganz neue raus", "neu"], ["Hast du noch andere?", "neu"],
];
if (T.length > 40) throw new Error("zu viele");
{ const l = KN.lauf, p = l.profil; l.gesuchtMit = WK.eckdatenSchluessel(p); l.gefiltertMit = WK.filterSchluessel(p); l.vorgehenFuer = WK.fahrplan(p, l).schluessel + p.vorgehen; l.vorlageFuer = WK.vorlageSchluessel(p); l.wuenscheGenug = true; }
const stand = (KN.standFuerModell ? KN.standFuerModell() : "") || "";
const urteil = (x, a) => { const h = a.hausfrage; const [, ids, an, be, ve] = x;
  if (ids === "keine") return !h || !(h.ids || []).length && !(h.angaben || []).length && !(h.bewertungen || []).length; if (ids === "ziel") return a.ziele_ersetzen === an || (an === false && a.ziele_ersetzen == null); if (ids === "neu") return !h || !(h.angaben || []).length;
  if (!h) return false; return (!ids || g(h.ids, ids)) && (!an || g(h.angaben, ...an)) && (!be || g(h.bewertungen, ...be)) && (ve == null || (ve === "x" ? h.vergleich !== "nein" : h.vergleich === ve)); };
if (!ECHT) { console.log(stand.slice(0, 2500)); console.log(JSON.stringify(N)); T.forEach((x) => console.log(x[0])); console.log(`${T.length} Aufrufe geplant, nichts gesendet`); process.exit(0); }
/* Seit v593 liest das Modell nach einem Hinweis des Kerns ein zweites Mal: dieselbe
   Funktion wie auf der Seite (WK.erinnern), hoechstens 34 + 34 Aufrufe. PROBE=1 sendet nichts. */
const RUFE_MAX = 68, PROBE = process.env.PROBE === "1";
const kosten = (u = {}) => (Math.max(0, (u.eingabe || 0) - (u.zwischengespeichert || 0)) * 0.4 + (u.zwischengespeichert || 0) * 0.1 + (u.ausgabe || 0) * 1.6) / 1e6;
const senden = async (k) => { if (rufe >= RUFE_MAX || usd >= MAX * 0.9) return { fehler: "Grenze erreicht" }; rufe++;
  if (PROBE) return { ok: true, tool_calls: [{ function: { name: "stand_merken", arguments: k.werkzeuge.length === 1 ? JSON.stringify({ hausfrage: { ids: [C], vergleich: "nein", angaben: ["wifi"], bewertungen: ["wlan"] } }) : "{}" } }], verbrauch: { eingabe: 100, ausgabe: 10 } };
  try { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(k), signal: AbortSignal.timeout(25000) }); const j = await r.json(); usd += kosten(j.verbrauch); return r.ok ? j : { fehler: `HTTP ${r.status} ${JSON.stringify(j).slice(0, 160)}` }; } catch (e) { return { fehler: e.message }; } };
const zweite = new Map();
ctx.erinnernEcht = async ({ nachrichten, werkzeug, stand: st, text }) => { const t0 = Date.now(), j = await senden({ aufgabe: "agent", nachrichten, werkzeuge: [werkzeug], stand: st, werkzeugPflicht: "stand_merken" });
  let a = null; try { a = JSON.parse(j.tool_calls?.[0]?.function?.arguments || "null"); } catch { a = null; } zweite.set(text, { ms: Date.now() - t0, felder: Object.keys(werkzeug.function.parameters.properties), a, fehler: j.fehler }); return a; };
vm.runInContext("var Modell = { nachlesen: async () => null, erinnern: (k) => erinnernEcht(k) };", ctx);
let usd = 0, rufe = 0; const roh = [], offen = [...T];
(async () => { await Promise.all(Array.from({ length: 3 }, async () => { while (offen.length && usd < MAX * 0.9 && rufe < RUFE_MAX) { const x = offen.shift();
  const nachrichten = [{ role: "assistant", content: `Hier sind drei Hotels: ${N[C]}, ${N[P]} und ${N[A]}.` }, { role: "user", content: x[0] }];
  const j = await senden({ aufgabe: "agent", nachrichten, werkzeuge: WK.definitionen("suchen", KN.lauf), stand, werkzeugPflicht: "stand_merken" });
  let a = {}; try { a = JSON.parse(j.tool_calls?.[0]?.function?.arguments || "{}"); } catch { /* leer */ } const erst = !j.fehler && urteil(x, a), kern = { lauf: { ...JSON.parse(JSON.stringify(KN.lauf)), gespraech: nachrichten }, notieren() {}, standFuerModell: () => stand };
  if (!j.fehler) { const w = WK.erinnern(a, kern); if (w) await w; } const z = zweite.get(x[0]);
  roh.push({ satz: x[0], a, erst, zweite: z || null, ok: !j.fehler && urteil(x, a), fehler: j.fehler || z?.fehler }); } }));
  for (const x of T) { const r = roh.find((y) => y.satz === x[0]); if (r) console.log(`${r.ok ? "ok    " : "FALSCH"} ${x[0].padEnd(66)} ${r.fehler ? "Fehler " + r.fehler : JSON.stringify({ art: r.a.nachricht_art, h: r.a.hausfrage, e: r.a.ziele_ersetzen, z: r.a.zieleAuswahl || r.a.ziel, neu: r.a.will_neue_auswahl })}${r.zweite ? ` | 2. Lesung ${r.zweite.ms} ms ${r.zweite.felder} (vorher ${r.erst ? "richtig" : "falsch"})` : ""}`); }
  if (process.env.AUS) require("fs").writeFileSync(process.env.AUS, JSON.stringify(roh, null, 1)); console.log(`${roh.filter((x) => x.ok).length}/${roh.length} richtig (nur erste Lesung ${roh.filter((x) => x.erst).length}), ${rufe} Aufrufe, ${usd.toFixed(3)} USD`); })();
