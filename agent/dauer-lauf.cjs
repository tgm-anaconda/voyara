/* Aenderung der Dauer im echten Browser (24.12.2026)
 *
 *   node agent/dauer-lauf.cjs
 *
 * Lokaler Server auf 8777 noetig. Modell nachgestellt, /api abgeklemmt.
 * Das Modell meldet nur dauer_aenderung, gerechnet wird im Kern. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const B = "http://localhost:8777/";
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : schlecht++; if (!ok) console.log(`  FALSCH ${n}: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`); };
const INSG = "Wie viele Nächte sollen es insgesamt sein?";
async function gespraech(b, arm, start, zuege) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.route("**/api/**", (r) => r.abort());
  const p = await c.newPage(); p.setDefaultTimeout(9000); p.on("pageerror", (e) => { schlecht++; console.log("  SEITENFEHLER", e.message.slice(0, 200)); });
  await p.addInitScript(() => {
    const M = { "eine Woche länger": { dauer_aenderung: { art: "laenger", zahl: 1, einheit: "wochen" } }, "doppelt so lang": { dauer_aenderung: { art: "mal", zahl: 2 } },
      "zwei Wochen minus zwei Tage": { wochen: 2, dauer_aenderung: { art: "kuerzer", zahl: 2, einheit: "naechte" } }, "12": { naechte: 12 } };
    window.__voyaraDrehbuch = {
      async agent(nachrichten) {
        const i = nachrichten.map((x) => x.role).lastIndexOf("user"), du = nachrichten[i].content;
        if (nachrichten.slice(i + 1).some((x) => x.tool_calls)) return { text: "Alles klar.", chips: [], tool_calls: [] };
        return { text: "", chips: [], tool_calls: [{ id: "a" + Date.now(), type: "function", function: { name: "stand_merken", arguments: JSON.stringify({ nachricht_art: "antwort", frage_beantwortet: "ja", selbst_genannt: [M[du]?.naechte ? "naechte" : "dauer_aenderung"], ...(M[du] || {}) }) } }] };
      },
      async nachlesen(x) { return x?.thema === "dauer" ? M[x.antwort] || null : null; }, async text() { return { text: "", chips: [] }; },
    };
  });
  await p.goto(`${B}index.html?zugang=${arm}`); await p.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden && document.readyState === "complete");
  await p.click("#einstiegHaken"); await p.click("[data-weiter]"); await p.waitForTimeout(150); await p.click("[data-weiter]"); await p.waitForTimeout(300);
  await p.evaluate((start) => { const l = Kern.lauf; l.profil ||= {}; Object.assign(l.profil, { monat: 5, ...start }); l.profil.vonPerson = { ...(l.profil.vonPerson || {}), monat: true, ...(start.naechte ? { naechte: true } : {}) }; Kern.sichern(); }, start);
  for (const [du, soll, frage] of zuege) {
    await p.fill(".agent-rail textarea, .agent-rail input[type=text]", du); await p.keyboard.press("Enter");
    await p.waitForFunction((du) => { const v = Kern.lauf.verlauf || []; const i = v.map((x) => x.text).lastIndexOf(du); return i >= 0 && !Kern.laeuft && v.slice(i + 1).some((x) => x.rolle === "bot"); }, du, { timeout: 20000 });
    const e = await p.evaluate((du) => { const v = Kern.lauf.verlauf, i = v.map((x) => x.text).lastIndexOf(du); return { n: Kern.lauf.profil.naechte || null, bot: v.slice(i + 1).filter((x) => x.rolle === "bot").map((x) => x.text).join(" ") }; }, du);
    pruefe(`${arm}, ab ${start.naechte || "nichts"}: "${du}"`, [e.n, e.bot.includes(INSG)], [soll, frage]);
    console.log(`  ${arm} "${du}" -> ${e.n} | ${e.bot.slice(0, 130)}`);
  }
  await c.close();
}
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const alle = ["schublade", "fenster"].flatMap((arm) => [
    () => gespraech(b, arm, { naechte: 7 }, [["eine Woche länger", 14, false]]), () => gespraech(b, arm, { naechte: 7 }, [["doppelt so lang", 14, false]]),
    () => gespraech(b, arm, {}, [["zwei Wochen minus zwei Tage", 12, false]]), () => gespraech(b, arm, {}, [["eine Woche länger", null, true], ["12", 12, false]])]);
  for (let i = 0; i < alle.length; i += 4) await Promise.all(alle.slice(i, i + 4).map((f) => f().catch((e) => { schlecht++; console.log("  ABBRUCH", e.message.slice(0, 300)); })));
  await b.close(); console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
