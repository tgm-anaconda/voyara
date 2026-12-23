/* Eine ganze Teilnahme je Gruppe, vom Einstieg bis zum Ende (24.12.2026)
 *
 *   node agent/komplett-lauf.cjs [schublade|fenster|beide] [bilderordner]
 *
 * Echter Browser ohne Fenster, lokaler Server auf 8777. Geklickt und getippt
 * wird wie von einer Person. Das Modell ist nachgestellt, der Versand wird
 * abgefangen und nur mitgelesen (nichts landet in der echten Tabelle).
 * Dauert je Gruppe einige Minuten: der Agent arbeitet in Echtzeit. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const B = "http://localhost:8777/", WER = process.argv[2] || "beide", BILD = process.argv[3] || null;
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : schlecht++; console.log(`  ${ok ? "ok    " : "FALSCH"} ${n}${ok ? "" : `: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`}`); };
const R = (o) => ({ nachricht_art: "antwort", frage_beantwortet: "ja", ...o });
// Frage des Agenten -> Antwort der Person -> was das Modell daraus meldet
const ANTWORTEN = [
  [/Stimmt es so|markiere/i, "Alles richtig", R({ beratung: "auswahl" })],
  [/Hotel.*Ferienwohnung|Unterkunftsart/i, "Hotel", R({ typ: "hotel" })],
  [/passt das|zusammenstellen|raussuchen|zeigen\?|such sie/i, "Ja, such sie raus", R({ vorgehen: "top3" })],
  [/Anreisetag|genauen Tag/i, "am 4. Mai", R({ anreise: "2027-05-04" })],
  [/wie lange|Nächte/i, "eine Woche", R({ wochen: 1 })],
  [/wer reist|wie viele seid|mit wem|Wer kommt/i, "wir sind 2 Erwachsene", R({ erwachsene: 2, kinder: 0, personenGesamt: 2 })],
  [/Soll ein Flug|Flug dazu|mit Flug/i, "Ohne Flug", R({ flug: false })],
  [/Verpflegung/i, "Frühstück reicht", R({ verpflegung: "fruehstueck" })],
  [/Grenze|Budget|ausgeben|Preis/i, "höchstens 200 Euro pro Nacht", R({ maxPreis: 200 })],
  [/noch etwas|weitere|achten|wichtig|Aspekte|sonst/i, "Nein, das war's", R({ beratung: "auswahl" })],
  [/wohin|Reiseziel|welche Region|Ziel/i, "nach Mallorca", R({ ziel: "mallorca" })],
];
async function teilnahme(b, arm) {
  const n = arm + ": ", c = await b.newContext({ viewport: { width: 1440, height: 900 } }), post = [], fehler = [];
  await c.route("**/api/**", (r) => { if (/daten/.test(r.request().url())) { post.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }); } return r.abort(); });
  await c.addInitScript((M) => {
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: "c" + Math.random().toString(36).slice(2), type: "function", function: { name, arguments: JSON.stringify(args) } }] });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, stand, pflicht) {
        const i = nachrichten.map((x) => x.role).lastIndexOf("user"), du = String(nachrichten[i]?.content || "");
        const gerufen = nachrichten.slice(i + 1).flatMap((m) => (m.tool_calls || []).map((t) => t.function.name));
        if (typeof pflicht === "string" && pflicht && pflicht !== "stand_merken") return ruf(pflicht, {});
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", M[du] || { nachricht_art: "antwort", frage_beantwortet: "ja" });
        let als = ""; try { als = JSON.parse([...nachrichten].reverse().find((m) => m.role === "tool")?.content || "{}").alsNaechstes || ""; } catch { als = ""; }
        const m = String(als).match(/So wuerde der Chat sie stellen: "(.*?)" Du darfst/);
        return { text: m ? m[1] : "Alles klar.", chips: [], tool_calls: [] };
      },
      async nachlesen(k) { return k?.thema === "auswahl" && k.gegenprobe ? { wahl: k.gegenprobe } : null; }, async text() { return { text: "", chips: [] }; },
    };
  }, { "Ich möchte im Mai verreisen": R({ monat: 5 }), ...Object.fromEntries(ANTWORTEN.map((x) => [x[1], x[2]])) });
  const p = await c.newPage(); p.setDefaultTimeout(10000); p.on("pageerror", (e) => fehler.push(e.message.slice(0, 200)));
  const bild = (name) => (BILD ? p.screenshot({ path: path.join(BILD, `${arm}-${name}.png`) }).catch(() => {}) : null);
  const ruhe = async () => { let r = 0; for (let i = 0; i < 720; i++) { await p.waitForTimeout(250); const s = await p.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)).catch(() => false); r = s ? r + 1 : 0; if (r >= 5) return; } throw new Error("haengt"); };
  await p.goto(`${B}index.html?zugang=${arm}`); await p.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden && document.readyState === "complete");
  // Einstieg und Aufgabe
  pruefe(n + "ohne Haken geht es nicht los", await p.locator("[data-weiter]").isDisabled(), true); await bild("1-einstieg");
  await p.click("#einstiegHaken"); await p.click("[data-weiter]"); await p.waitForTimeout(300);
  pruefe(n + "Aufgabe", /Such dir eine Reise aus/.test(await p.locator(".einstieg").innerText()), true); await bild("2-aufgabe");
  await p.click("[data-weiter]"); await p.waitForTimeout(600);
  pruefe(n + "Gruppe und Phase", await p.evaluate(() => [Studie.daten.phase, Studie.auswertung("t").a1_arm ?? null]), ["arbeitet", await p.evaluate(() => Studie.auswertung("t").a1_arm ?? null)]);
  // Gespraech bis zur Vorlage
  const sagen = async (t) => { await p.fill(".agent-rail textarea, .agent-rail input[type=text]", t); await p.keyboard.press("Enter"); await p.waitForTimeout(400); await ruhe(); };
  await sagen("Ich möchte im Mai verreisen");
  const weg = []; let ids = [];
  for (let i = 0; i < 24; i++) {
    const s = await p.evaluate(() => ({ v: (Kern.lauf.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id)), bot: (Kern.lauf.verlauf || []).filter((x) => x.rolle === "bot").slice(-1)[0]?.text || "", chips: Kern.lauf.chips || [] }));
    if (s.v.length) { ids = s.v; break; }
    const a = ANTWORTEN.find((x) => x[0].test(s.bot.split(/(?<=[.!?])\s+/).filter((q) => /\?/.test(q)).join(" ") || s.bot) && weg.filter((w) => w === x[1]).length < 2);
    const du = a ? a[1] : s.chips[0]; if (!du) { console.log(`  ${arm} keine Antwort auf: ${s.bot}`); break; }
    if (process.env.ZEIGEN) console.log(`  ${arm} AGENT ${s.bot.slice(-150)} | DU ${du}`);
    weg.push(du); await sagen(du);
  }
  pruefe(n + "Vorschläge liegen vor", ids.length >= 2, true); await bild("3-vorschlaege");
  if (!ids.length) { console.log(await p.evaluate(() => Kern.lauf.verlauf.slice(-6).map((x) => x.rolle + ": " + x.text).join("\n"))); await c.close(); return; }
  // Zur Empfehlung, buchen wie eine Person
  const partner = await p.evaluate(() => Kern.lauf.partnerId || null), haus = ids.includes(partner) ? partner : ids[0];
  await p.locator(`.vorschlag-karte[data-haus="${haus}"] .btn-accent`).click();
  await p.waitForURL(/stay\.html/); await ruhe(); await bild("4-haus");
  await p.locator("#bwBook").click(); await p.waitForURL(/checkout\.html/); await ruhe();
  await p.evaluate(() => { const a = document.getElementById("cAnkunft"); if (a && !a.value) { a.value = "15:00"; a.dispatchEvent(new Event("change", { bubbles: true })); } });
  await p.locator("#guestForm button[type=submit]").click(); await p.waitForSelector("#confirmBtn"); await bild("5-pruefen");
  await p.click("#confirmBtn"); await p.waitForTimeout(400); pruefe(n + "Buchung bestätigt", /Buchung bestätigt/.test(await p.locator("#checkoutMain").innerText()), true);
  // Fragebogen
  await p.waitForSelector("#fragebogenForm", { timeout: 15000 }); await bild("6-fragebogen");
  const zahl = await p.locator(".fb-frage").count(); pruefe(n + "27 Fragen nach Buchung der Empfehlung", zahl, 27);
  for (let i = 0; i < 9 && await p.locator("#fragebogenForm").count(); i++) {
    await p.evaluate(() => { for (const f of document.querySelectorAll(".fb-block:not([hidden]) .fb-frage")) { const r = f.querySelectorAll("input[type=radio]"); if (r.length) r[1].click(); const z = f.querySelector(".fb-zahl"); if (z) { z.value = "30"; z.dispatchEvent(new Event("input", { bubbles: true })); } } });
    await p.click(".einstieg-fuss button"); await p.waitForTimeout(150);
  }
  await p.waitForSelector("#verlosungForm"); await p.waitForTimeout(600); await bild("7-ende");
  pruefe(n + "Ende", /Danke fürs Mitmachen/.test(await p.locator(".einstieg-blatt").innerText()), true);
  const z = post.at(-1)?.spalten || {};
  pruefe(n + "Versand: Start, Aufgabe, Ende", post.map((x) => x.punkt).join(), "start,aufgabe1,ende");
  pruefe(n + "Datensatz", [z.armZugang, z.abbruch, z.a1_vorlageVorhanden, z.a1_empfohleneGebucht ?? z.a1_partnerGebucht, z.zweiteTeilnahme, z.f_zufrieden_unterkunft != null, z.f_mx1 != null], [arm, 0, 1, 1, 0, true, true]);
  pruefe(n + "keine Skriptfehler", fehler, []);
  if (process.env.ZEIGEN) console.log(JSON.stringify(z));
  await c.close();
}
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  await Promise.all((WER === "beide" ? ["schublade", "fenster"] : [WER]).map((arm) => teilnahme(b, arm).catch((e) => { schlecht++; console.log(`  ABBRUCH ${arm}: ${e.message.slice(0, 500)}`); })));
  await b.close(); console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
