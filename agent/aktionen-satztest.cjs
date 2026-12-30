/* Echtes Modell: Loest es die richtige Aktion aus? (30.12.2026)
 *   node agent/aktionen-satztest.cjs                        kostenlose Probe, sendet nichts
 *   FREIGABE_USD=0.05 node agent/aktionen-satztest.cjs --echt   braucht Toms Ja, je Lauf neu */
const ECHT = process.argv.includes("--echt"), MAX = +(process.env.FREIGABE_USD || 0);
if (ECHT && !(MAX > 0)) { console.log("Nicht gestartet: kostet Geld. Erst Toms Ja, dann FREIGABE_USD setzen."); process.exit(1); }
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null }); var Modell = { nachlesen: async () => null, erinnern: async () => null }; this.F = Flug; this.L = FLIGHTS;", ctx);
const { F, L } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const zug = async (du, args, frage, profil = {}) => {
  const l = { profil: { vonPerson: {}, flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: true, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }] };
  const k = { lauf: l, prot: [], notieren(e, d) { k.prot.push(e); }, logZeile() {}, sagen() {}, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k);
  return { p: l.profil, l, k, codes: F.codeListe(l.profil.flugAb).slice().sort().join(","), offen: !WK.fahrplan(JSON.parse(JSON.stringify(l.profil)), { ...l, gefragtWie: {} }).fertig.flugAb, sagt: (l.annahmeOffen || []).map((x) => x.text).join(" ") };
};
const API = "https://voyara-virid.vercel.app/api/agent", RESERVE = 0.007, RUFE_MAX = 30;
const W = (...x) => ({ kriterien: x.map((id) => ({ id, gewicht: 1 })), wuensche: x });
const fl = (p) => String(p.flugAb || "").split(", ").filter(Boolean).sort().join(), re = (p) => (p.zieleAuswahl?.length ? p.zieleAuswahl : [p.zielId]).slice().sort().join(), wu = (p) => (p.kriterien || []).map((k) => k.id).sort().join(), mo = (p) => (p.monate?.length ? p.monate : [p.monat]).join(), wer = (p) => `${p.erwachsene}+${p.kinder}`;
const T = [
  ["dann nehm düsseldorf und köln mit auf", { flugAb: "Düsseldorf" }, fl, "Düsseldorf,Köln"], ["hamburg doch nicht", { flugAb: "Hamburg, Berlin" }, fl, "Berlin"], ["fliegt ihr auch ab münchen?", { flugAb: "Hamburg, Berlin" }, fl, "Berlin,Hamburg"],
  ["köln geht auch", { flugAb: "Düsseldorf" }, fl, "Düsseldorf,Köln"], ["doch nur ab köln", { flugAb: "Düsseldorf, Köln" }, fl, "Köln"], ["hamburg raus, dafür münchen", { flugAb: "Hamburg, Berlin" }, fl, "Berlin,München"],
  ["nimm noch sardinien dazu", {}, re, "kreta,sardinien"], ["mallorca doch nicht", { zielId: null, zieleAuswahl: ["kreta", "mallorca", "sardinien"] }, re, "kreta,sardinien"], ["wie warm ist es denn auf mallorca?", {}, re, "kreta"], ["doch lieber mallorca", {}, re, "mallorca"],
  ["und ruhig soll es sein", W("pool"), wu, "pool,ruhe"], ["pool ist doch nicht so wichtig", W("pool", "ruhe"), wu, "ruhe"], ["den pool brauchen wir doch nicht", { ausstattung: ["pool", "sauna"] }, (p) => (p.ausstattung || []).join(), "sauna"],
  ["juli ginge auch", { monat: 6 }, mo, "6,7"], ["mai doch nicht", { monat: 5, monate: [5, 6] }, mo, "6"],
  ["meine mutter kommt noch mit", {}, wer, "3+0"], ["die kinder bleiben doch zuhause", { kinder: 2, kinderAlter: [4, 8] }, wer, "2+0"], ["mein bruder und seine tochter, 6, kommen auch mit", {}, wer, "3+1"],
  ["all inclusive bitte", { flugAb: "Hamburg, Berlin" }, (p) => `${fl(p)} ${p.verpflegung}`, "Berlin,Hamburg ai"],
];
const kosten = (u) => (Math.max(0, (u.eingabe || 0) - (u.zwischengespeichert || 0)) * 0.4 + (u.zwischengespeichert || 0) * 0.1 + (u.ausgabe || 0) * 1.6) / 1e6;
(async () => {
  let usd = 0, rufe = 0, ok = 0, n = 0, zeichen = 0, stand = "", zweite = null; const rec = [];
  const senden = async (k) => {
    if (usd + RESERVE > MAX || rufe >= RUFE_MAX) return { fehler: "Grenze" };
    rufe++; let j; try { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(k), signal: AbortSignal.timeout(30000) }); j = await r.json(); } catch (e) { j = { fehler: e.message }; }
    usd += j.verbrauch ? kosten(j.verbrauch) : RESERVE; return j;
  };
  const args = (j) => { try { return JSON.parse(j.tool_calls[0].function.arguments); } catch { return null; } };
  // Die zweite Lesung wie im Betrieb: derselbe Weg, dieselbe Laenge
  ctx.liesNoch = async (k) => { const j = await senden({ aufgabe: "agent", nachrichten: k.nachrichten, werkzeuge: [k.werkzeug], stand: `${stand}${k.stand}`.slice(-6000), werkzeugPflicht: "stand_merken" }); const z = args(j); zweite = { felder: Object.keys(k.werkzeug.function.parameters.properties), z, fehler: j.fehler }; return z; };
  for (const [du, vor, lies, soll] of T) {
    const profil = { vonPerson: {}, flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, personen: 2, typ: "hotel", artGenannt: true, flexibel: true, ...vor };
    const lauf = { ...JSON.parse(JSON.stringify(KN.lauf || {})), profil, gefragt: "preis", zuletztGefragt: "preis", zugSeit: 7, protokoll: [], verlauf: [], gespraech: [{ role: "assistant", content: "Alles klar. Hast du beim Preis eine feste Grenze, oder bist du da offen?" }, { role: "user", content: du }] };
    KN.lauf = lauf;
    const k = { aufgabe: "agent", nachrichten: lauf.gespraech, werkzeuge: WK.definitionen("suchen", lauf), stand: KN.standFuerModell?.() || "", werkzeugPflicht: "stand_merken" };
    zeichen += JSON.stringify(k).length;
    if (!ECHT) { console.log(`${du}  | Stand: ${lies(profil)} | soll ${soll}`); rufe++; continue; }
    stand = k.stand; zweite = null;
    const j = await senden(k), a = args(j);
    if (j.fehler === "Grenze") { console.log("NICHT MEHR DRAN (Deckel):", du); continue; }
    rec.push({ du, vor, a, verbrauch: j.verbrauch }); n++;
    if (!a) { console.log("FEHLER", du, JSON.stringify(j).slice(0, 160)); continue; }
    vm.runInContext("Modell.erinnern = (k) => liesNoch(k);", ctx);
    const roh = JSON.parse(JSON.stringify(a)), x = await zug(du, a, "preis", vor), ist = lies(x.p), gut = ist === soll; if (gut) ok++;
    const rest = Object.fromEntries(Object.entries(roh).filter(([f, v]) => v != null && v !== false && !(Array.isArray(v) && !v.length) && !["aktionen", "selbst_genannt", "belege", "nachricht_art", "frage_beantwortet", "unsicher"].includes(f)));
    console.log(`${gut ? "ok    " : "FALSCH"} ${du.padEnd(50)} => ${ist}${gut ? "" : ` (soll ${soll})`}\n         ${JSON.stringify(roh.aktionen)} | ${roh.nachricht_art} | sonst ${JSON.stringify(rest).slice(0, 220)}${zweite ? `\n         ZWEITE LESUNG ${JSON.stringify(zweite)}` : ""}`);
    rec[rec.length - 1].zweite = zweite;
  }
  if (ECHT) require("fs").writeFileSync(process.env.AUS || "/dev/null", JSON.stringify(rec));
  console.log(ECHT ? `${ok}/${n} richtig, ${rufe} Aufrufe, ${usd.toFixed(4)} USD` : `${rufe} Aufrufe geplant, ${zeichen} Zeichen, nichts gesendet`);
})();
