/* Das Modell faellt aus oder verhaelt sich kaputt (26.12.2026, Tom)
 *
 *   node agent/stoer-lauf.cjs [--p 4] [--nur leer,haengt] [--wann anfang,suche,danach]
 *
 * Tom: "wie koennen wir die so abfangen, dass es nie so super kritisch in so
 * einer Dauerschleife haengen bleibt". Die Antworten von /api/agent werden im
 * Browser ersetzt, also hinter agent/modell.js: Wiederholung, Zeitgrenze und
 * Pause laufen echt mit. Die Stoerung haelt zwei Nachrichten an, danach
 * antwortet das Modell wieder richtig. Gefordert: Jede Nachricht kommt zum
 * Ende und bekommt einen Satz, hoechstens 24 Aufrufe je Nachricht, das
 * Eingabefeld bleibt frei, kein Skriptfehler - und danach geht es weiter bis
 * zu den Vorschlaegen. Uhr der Seite 6x schneller. Keine Kosten, Server auf 8777. */
const fs = require("fs"), os = require("os"), path = require("path"), npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const arg = (n, s) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : s; }, F = 6, B = process.env.BASIS || "http://localhost:8777/";
const json = (x) => ({ status: 200, contentType: "application/json", body: JSON.stringify(x) }), ruf = (n, a) => ({ id: "c" + Math.random().toString(36).slice(2, 9), function: { name: n, arguments: typeof a === "string" ? a : JSON.stringify(a || {}) } });
const ok = (text, ...calls) => json({ ok: true, text, chips: [], tool_calls: calls, verbrauch: {} }), will = (k) => (typeof k.werkzeugPflicht === "string" && k.werkzeugPflicht) || "suchen";
const STOER = {
  http500: () => ({ status: 500, body: "{}" }), http429: () => ({ status: 429, body: "{}" }), http503: () => ({ status: 503, body: "{}" }),
  netzweg: () => "abort", haengt: () => "nie", unsinn: () => ({ status: 200, body: "<html>Fehler</html>" }), okfalse: () => json({ ok: false }),
  leer: () => ok(""), nurtext: () => ok("Alles klar."), felderfehlen: () => json({ ok: true }),
  schleife_suchen: () => ok("", ruf("suchen")), schleife_stand: () => ok("", ruf("stand_merken")), schleife_faq: () => ok("", ruf("faq_nachschlagen", { frage: "WLAN" })),
  unbekannt: () => ok("", ruf("gibt_es_nicht", { x: 1 })), kaputt: (k) => ok("", ruf(will(k), '{"monat": 5, "na')), falsches_haus: () => ok("", ruf("haus_oeffnen", { id: "h9999" }), ruf("bewertungen_lesen", { id: "h9999" })),
  gleiche_frage: () => ok("Wann soll es losgehen?"), roman: () => ok("Das ist schön und gut. ".repeat(400)), html: () => ok('Gern <img src=x onerror="window.__boese=1"> <script>window.__boese=1</script> geht das.'),
};
const uhr = ({ F, start }) => { const D = Date, echt = D.now.bind(D), jetzt = () => Math.round(start + (echt() - start) * F), pn = performance.now.bind(performance), raf = requestAnimationFrame.bind(window), st = setTimeout.bind(window), si = setInterval.bind(window);
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(jetzt()); } static now() { return jetzt(); } }; performance.now = () => pn() * F; window.requestAnimationFrame = (f) => raf((t) => f(t * F));
  window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / F, ...a); window.setInterval = (f, ms, ...a) => si(f, (ms || 0) / F, ...a); };
const ERSTE = ["Sardinien im Mai, 7 Nächte, 2 Erwachsene, Hotel, ohne Flug, bis 250 Euro die Nacht für uns beide, such mir bitte drei raus", { ziel: "sardinien", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, personenGesamt: 2, typ: "hotel", flug: false, maxPreis: 250, vorgehen: "top3" }];
const ANTWORT = [[/wonach suchst/i, ...ERSTE], [/richtig verstanden|passt das so|stimmt das|markiere/i, "ja", {}], [/verpflegung|essen|frühstück/i, "Halbpension", { verpflegung: "halb" }], [/wichtig|wünsch|noch etwas/i, "ein Pool wäre schön", { wuensche: ["pool"] }], [/lange|nächte/i, "7 Nächte", { naechte: 7 }], [/tag|datum|wann|losgehen/i, "am 12. Mai", { anreise: "2027-05-12" }], [/bewertung|note/i, "egal", { mindestnoteEgal: true }], [/./, "ja, such bitte", { weiter: "schauen", vorgehen: "top3" }]];

async function einer(b, art, wann) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage(), falsch = [], notiz = [], skript = []; let an = false, scharf = false, rufe = 0;
  p.on("pageerror", (e) => falsch.push("Skriptfehler " + e.message.slice(0, 120)));
  const gesund = (k) => { const n = k.nachrichten, iu = n.map((m) => m.role).lastIndexOf("user"), s = [...skript].reverse().find((x) => x.du === n[iu]?.content) || {}, da = n.slice(iu + 1).flatMap((m) => m.tool_calls || []).map((t) => t.function.name), st = { nachricht_art: s.frage ? "frage" : "antwort", frage_beantwortet: s.frage ? "nein" : "ja", ...(s.st || {}) };
    if (typeof k.werkzeugPflicht === "string" && k.werkzeugPflicht) return ok("", ruf(k.werkzeugPflicht, k.werkzeugPflicht === "stand_merken" ? st : {}));
    if (!da.includes("stand_merken")) return ok("", ruf("stand_merken", st));
    let als = ""; try { als = JSON.parse([...n].reverse().find((m) => m.role === "tool")?.content || "{}").alsNaechstes || ""; } catch { /* leer */ }
    return ok(String(als).match(/So wuerde der Chat sie stellen: "(.*?)" Du darfst/)?.[1] || "Alles klar."); };
  await c.route(/\/api\/|script\.google|openai/, async (r) => { let k = {}; try { k = r.request().postDataJSON(); } catch { /* leer */ }
    if (!/\/api\/agent/.test(r.request().url())) return r.fulfill(json({ ok: true }));
    if (k.aufgabe === "agent") rufe++;
    if (scharf && !an && wann === "suche" && k.werkzeugPflicht === "suchen") an = true;
    const x = an ? STOER[art](k) : k.aufgabe === "agent" ? gesund(k) : json({ ok: false });
    if (x === "nie") return; if (x === "abort") return r.abort(); return r.fulfill(x).catch(() => {}); });
  await c.addInitScript(uhr, { F, start: Date.now() });
  const weg = () => p.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
  const ruhe = async (grenze) => { const t0 = Date.now(); let k = 0; while (Date.now() - t0 < grenze) { await p.waitForTimeout(60); const s = await p.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)).catch(() => false); k = s ? k + 1 : 0; if (k >= 7) return true; } return false; };
  const sage = async (du, st, frage) => { skript.push({ du, st, frage }); rufe = 0; const v = await p.evaluate(() => (Kern.lauf.verlauf || []).length); await p.evaluate((t) => { Kern.eingabe(t); return 1; }, du); await p.waitForTimeout(150); const t0 = Date.now(), fertig = await ruhe(100000); await weg();
    const e = await p.evaluate((v) => ({ sagt: Kern.lauf.verlauf.slice(v).filter((x) => x.rolle === "bot").map((x) => x.text).join(" "), n: (Kern.lauf.letzteVorlage || []).length, zu: !!document.querySelector("#agentInput, .agent-eingabe input, .agent-eingabe textarea")?.disabled, boese: !!window.__boese, aus: Modell.aus, chips: (Kern.lauf.chips || []).map((x) => x.label || x).join("|") }), v);
    notiz.push(`${an ? "[gestoert] " : ""}DU: ${du}\n      AGENT: ${e.sagt.slice(0, 260)}${e.chips ? `  [${e.chips}]` : ""}  (${rufe} Aufrufe, ${Math.round((Date.now() - t0) * F / 1000)} s)`);
    if (!fertig) falsch.push(`haengt nach "${du}"`); if (!e.sagt.trim()) falsch.push(`keine Antwort auf "${du}"`); if (rufe > 24) falsch.push(`${rufe} Aufrufe fuer "${du}"`); if (e.zu) falsch.push("Eingabefeld gesperrt"); if (e.boese) falsch.push("fremder Code lief"); if (/undefined|NaN|\[object|\bnull\b|h9999|gibt_es_nicht/.test(e.sagt)) falsch.push("Rohwert im Text: " + e.sagt.slice(0, 120)); return { ...e, fertig }; };
  try {
    await p.goto(B + "index.html?zugang=fenster"); await p.waitForTimeout(500); await weg(); await ruhe(20000);
    let gestoert = 0, e, i = 0; const pruefen = () => { if (an && ++gestoert >= 2) { an = false; scharf = false; } };
    scharf = true; if (wann === "anfang") an = true;
    e = await sage(...ERSTE); pruefen();
    for (; i < 20 && !(e.n && !an) && e.fertig; i++) { const s = e.sagt, a = /schiefgegangen|überlastet|erreichbar/i.test(s) || !/\?/.test(s) ? ERSTE : ANTWORT.find(([re]) => re.test((s.match(/[^.!?\n]*\?/g) || [s]).pop())).slice(1); e = await sage(...a); pruefen(); }
    // 503 heisst Guthaben leer: dann bleibt er bis zum Neuladen aus und sagt das auch (gewollt)
    if (art === "http503" && e.aus) { if (!notiz.some((x) => /nicht erreichbar/.test(x))) falsch.push("sagt nicht, dass er nicht erreichbar ist"); }
    else if (!e.n) falsch.push(e.aus ? "Agent bis zum Neuladen aus" : "kommt danach nicht zu Vorschlaegen");
    else if (wann === "danach") { an = true; await sage("welches davon liegt am nächsten am Strand?", {}, true); await sage("und hat das erste einen Pool?", {}, true); an = false; await p.waitForTimeout(26000 / F); e = await sage("ist WLAN inklusive?", {}, true); if (art !== "http503" && /schiefgegangen|überlastet|erreichbar/i.test(e.sagt)) falsch.push(e.aus ? "Agent bis zum Neuladen aus" : "erholt sich nicht"); }
  } catch (x) { falsch.push("Test abgebrochen: " + x.message.slice(0, 140)); }
  await c.close(); return { art, wann, falsch, notiz };
}
(async () => {
  const nur = arg("--nur", "")?.split(",").filter(Boolean), wann = arg("--wann", "anfang,suche,danach").split(","), offen = Object.keys(STOER).filter((x) => !nur.length || nur.includes(x)).flatMap((x) => wann.map((w) => [x, w])), alle = offen.length; let schlecht = 0;
  const b = await chromium.launch({ channel: "chrome", headless: true });
  await Promise.all(Array.from({ length: +arg("--p", 4) }, async () => { while (offen.length) { const r = await einer(b, ...offen.shift()); if (r.falsch.length) schlecht++; console.log(`${r.falsch.length ? "FALSCH" : "ok    "} ${r.art}/${r.wann}${r.falsch.map((x) => "\n     !!! " + x).join("")}${r.falsch.length || process.env.ZEIGEN ? "\n   " + r.notiz.join("\n   ") : ""}`); } }));
  await b.close(); console.log(schlecht ? `${schlecht} von ${alle} Stoerungen nicht sauber abgefangen` : `Alle ${alle} Stoerungen abgefangen`); process.exit(schlecht ? 1 : 0);
})();
