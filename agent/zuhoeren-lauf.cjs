/* Hoert der Agent zu? Toms Gespraech vom 27.12.2026 im Browser, mit dem, was das
 * echte Modell damals gemeldet hat, und allen denkbaren zweiten Lesungen.
 *   node agent/zuhoeren-lauf.cjs        (Server auf 8777, kein echtes Modell) */
const { chromium } = require("./zufall-lauf.cjs"), B = "http://localhost:8777/";
const REISE = (stand, zweit) => ({ du: "ich meine frau und meine kleinen", stand, zweit });
const ANFANG = [{ du: "hi wie gehts", stand: {}, text: "Hallo, mir geht's gut, danke. Wann soll deine Reise denn ungefähr losgehen?" },
  { du: "du siehst heute fantastisch aus", stand: {}, text: "Danke für das Kompliment. Hast du schon eine Vorstellung, wann es losgehen soll?" },
  { du: "ja gerne über halloween", stand: { monat: 10, selbst_genannt: ["monat"] }, zweit: { monat: 10 } }, { du: "11 Nächte", stand: { naechte: 11 }, zweit: { naechte: 11 } }];
const S22 = { erwachsene: 2, kinder: 2 }, DUMM = /(sind|reist|ist|kommen|oder sind) (auch )?(ein )?kind(er)? (mit )?(dabei|mit)|Wer reist|nicht sicher verstanden|insgesamt/i;
const F = [
  ["Erwachsene klar, Kinder unklar", REISE(S22, { erwachsene: 2, kinder: null, unklar: true }), /2 Erwachsene/, /Wie viele Kinder/, [{ du: "zwei", stand: { kinder: 2 }, zweit: { erwachsene: 2, kinder: 2 } }]],
  ["wie oben, Knopf", REISE(S22, { erwachsene: 2, kinder: null, unklar: true }), /2 Erwachsene/, /Wie viele Kinder/, [{ du: "Zwei Kinder", stand: {} }]],
  ["zweite Lesung ohne 'unklar'", REISE(S22, { erwachsene: 2, kinder: null, unklar: false }), /2 Erwachsene/, /Wie viele Kinder/, [{ du: "2", stand: { kinder: 2 }, zweit: { erwachsene: 2, kinder: 2 } }]],
  ["alles unklar", REISE(S22, { erwachsene: null, kinder: null, unklar: true }), /./, /Wie viele Erwachsene und wie viele Kinder/, [{ du: "4", stand: { personenGesamt: 4, ...S22 }, zweit: { erwachsene: 2, kinder: 2 } }]],
  ["alles unklar, dann nur die Summe", REISE(S22, { erwachsene: null, kinder: null, unklar: true }), /./, /Wie viele Erwachsene und wie viele Kinder/, [{ du: "wir sind 4", stand: { personenGesamt: 4 }, zweit: { unklar: true }, frage: /wie viele von euch 4 sind Kinder/i }, { du: "Zwei Kinder", stand: {} }]],
  ["zweite Lesung faellt aus", REISE(S22, null), /./, /Kinder/, [{ du: "2 Erwachsene und 2 Kinder", stand: S22, zweit: S22 }]],
  ["Zahl steht da", { du: "ich, meine frau und meine zwei kleinen", stand: S22, zweit: { erwachsene: 2, kinder: null, unklar: true } }, /beiden Kinder/, /alt/, []],
  ["Gegenprobe ohne Kinder", { du: "ich und meine frau", stand: { erwachsene: 2 }, zweit: { erwachsene: 2, kinder: 0 } }, /./, /Kind/, [], true],
];
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true }); let rot = 0, i = 0;
  const einer = async ([name, reise, soll, frage, danach, ohneDumm]) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), falsch = [];
    await c.route("**/api/**", (x) => x.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await c.addInitScript(() => { let nr = 0; const plan = () => window.__plan || {};
      const ruf = (n, a) => ({ text: "", chips: [], tool_calls: [{ id: "c" + ++nr, type: "function", function: { name: n, arguments: JSON.stringify(a) } }] });
      window.__voyaraDrehbuch = { async agent(m, w, s, pflicht) { const k = m.map((x) => x.role).lastIndexOf("user"), da = m.slice(k + 1).flatMap((x) => (x.tool_calls || []).map((t) => t.function.name));
        if (!da.includes("stand_merken")) return ruf("stand_merken", plan().stand || {}); if (typeof pflicht === "string" && pflicht !== "stand_merken") return ruf(pflicht, {}); return { text: plan().text || "Alles klar.", chips: [], tool_calls: [] }; },
        async nachlesen(k) { return ["reisende", "zeit", "dauer"].includes(k?.thema) ? plan().zweit || null : null; }, async text() { return { text: "", chips: [] }; } }; });
    const p = await c.newPage(); p.setDefaultTimeout(30000); p.on("pageerror", (e) => falsch.push("Skriptfehler " + e.message));
    await p.goto(B + "index.html?zugang=" + (i % 2 ? "schublade" : "fenster")); await p.waitForFunction(() => typeof Kern !== "undefined" && document.readyState === "complete");
    await p.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); });
    const sagen = async (z) => { await p.evaluate((x) => { window.__plan = x; Kern.eingabe(x.du); }, z); let r = 0; for (let k = 0; k < 300 && r < 4; k++) { await p.waitForTimeout(100); r = await p.evaluate(() => !Kern.laeuft && !Kern.lauf.ausstehend) ? r + 1 : 0; }
      return p.evaluate(() => ({ p: Kern.lauf.profil, chips: Kern.lauf.chips, t: (() => { const v = Kern.lauf.verlauf.filter((x) => x.rolle !== "schritte"); return v.slice(v.map((x) => x.rolle).lastIndexOf("user") + 1).map((x) => x.text).join(" "); })() })); };
    const log = []; let l; const zug = async (z) => { l = await sagen(z); log.push(`DU: ${z.du}\n     AGENT: ${l.t}  [${(l.chips || []).join(" | ")}]`); return l; };
    for (const z of ANFANG) { await zug(z); if (/fantastisch/.test(z.du) && !(/Kompliment/.test(l.t) && !/verstanden/.test(l.t))) falsch.push("geht nicht auf das Kompliment ein"); if (/halloween/.test(z.du) && /anderen Monat/.test(l.t)) falsch.push("Halloween mit anderem Monat"); }
    await zug(reise); if (!soll.test(l.t)) falsch.push(`sagt nicht ${soll}`); if (!frage.test(l.t)) falsch.push(`fragt nicht ${frage}`); if (!ohneDumm && DUMM.test(l.t)) falsch.push("fragt, was schon gesagt ist");
    for (const z of danach) { await zug(z); if (z.frage && !z.frage.test(l.t)) falsch.push(`fragt nicht ${z.frage}`); if (DUMM.test(l.t)) falsch.push("fragt, was schon gesagt ist"); }
    if (danach.length && !(l.p.erwachsene === 2 && l.p.kinder === 2)) falsch.push(`Stand ${l.p.erwachsene}+${l.p.kinder}`);
    if (falsch.length) rot++; console.log(`${falsch.length ? "FALSCH" : "ok    "} ${name} ${falsch.join(" / ")}`); if (falsch.length || process.env.ZEIGEN) console.log("     " + log.slice(process.env.ZEIGEN ? 0 : -3).join("\n     ")); await c.close();
  };
  await Promise.all([0, 1, 2].map(async () => { while (i < F.length) await einer(F[i++]); }));
  await b.close(); console.log(`${F.length - rot} von ${F.length} Gespraechen richtig`); process.exit(rot ? 1 : 0);
})();
