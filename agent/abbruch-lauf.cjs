/* Studie abbrechen, Ende ohne Buchung, Versand - im echten Browser ohne Fenster (23.12.2026)
 *
 *   node agent/abbruch-lauf.cjs
 *
 * Braucht den lokalen Server auf 8777. Kein Modell, kein Versand: /api/daten
 * wird im Browser abgefangen und nur mitgelesen. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const B = "http://localhost:8777/";
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : schlecht++;
  if (!ok) console.log(`  FALSCH ${n}: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`); };
const glatt = (t) => String(t || "").replace(/\s+/g, " ").trim();
const SATZ = "Starte deine Suche mit dem Reise-Assistenten links im Chat. Du kannst dich auch selbst auf der Seite umsehen. Welche Unterkunft du buchst, entscheidest du.";
const bereit = async (p) => { await p.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden && document.readyState === "complete"); await p.waitForTimeout(250); };

const einer = async (b, arm, art) => {
  const n = `${arm}/${art}: `, c = await b.newContext({ viewport: { width: 1440, height: 900 } }), post = [];
  await c.route("**/api/**", (r) => { if (/daten/.test(r.request().url())) { post.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }); } return r.abort(); });
  const p = await c.newPage(); p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => { schlecht++; console.log("  SEITENFEHLER", e.message.slice(0, 200)); });
  await p.goto(`${B}index.html?zugang=${arm}`); await bereit(p);
  await p.click("#einstiegHaken"); await p.click("[data-weiter]"); await p.waitForTimeout(200);
  const blatt = glatt(await p.locator(".einstieg-blatt").innerText());
  pruefe(n + "Satz im Aufgabenblatt an seiner Stelle", blatt.includes(`und buche sie - so, wie du es zu Hause tun würdest. ${SATZ} Es gibt kein Zeitlimit`), true);
  await p.click("[data-weiter]"); await p.waitForTimeout(400);
  if (art !== "ohne") await p.evaluate(() => {
    Kern.notieren("partner_vorgelegt", { id: "h12", rang: "beste" }); Kern.notieren("shortlist", { runde: 0, ids: ["h12", "h19"], partnerId: "h12" });
    Kern.notieren("favorit_genannt", { id: "h12", name: "X" });
    Kern.notieren("fuellung", { text: "x".repeat(150000) });   // volle Datensaetze sind groesser als 64 KB
    Kern.sichern();
  });
  await p.click("#aufgabeReiter");
  pruefe(n + "Satz im Reiter", glatt(await p.locator(".aufgabe-fenster .modal-body").innerText()).includes(SATZ), true);
  pruefe(n + "Knopf", glatt(await p.locator("[data-abschliessen]").innerText()), "Studie abbrechen");
  await p.click("[data-abschliessen]");
  const frage = () => p.evaluate(() => [document.querySelector(".aufgabe-frage").textContent, [...document.querySelectorAll("[data-nachfrage] button")].map((k) => k.textContent).join(" | ")]);
  pruefe(n + "Nachfrage", await frage(), art === "ohne"
    ? ["Möchtest du die Studie wirklich abbrechen? Du kommst dann nicht zum Fragebogen und nimmst nicht an der Verlosung teil.", "Ja, abbrechen | Weitersuchen"]
    : ["Du möchtest nichts buchen? Das ist in Ordnung. Deine Eindrücke helfen uns trotzdem. Wenn du noch die Fragen beantwortest, kannst du an der Verlosung teilnehmen.", "Zu den Fragen | Ganz abbrechen | Weitersuchen"]);
  await p.click("[data-nein]"); pruefe(n + "Weitersuchen aendert nichts", await p.evaluate(() => [Studie.daten.phase, !!Studie.durchlauf().beendet]), ["arbeitet", false]);
  await p.click("[data-abschliessen]");
  const x = () => p.evaluate(() => { const a = Studie.auswertung("t"); return [a.abbruch, a.abbruchVorEmpfehlung, typeof a.abbruchNachS, a.a1_partnerGebucht, a.a1_vorlageVorhanden]; });
  if (art === "fragen") {
    await p.click("[data-fragen]"); await p.waitForSelector("#fragebogenForm");
    const ids = await p.evaluate(() => [...document.querySelectorAll(".fb-frage")].map((f) => f.dataset.id));
    pruefe(n + "ohne Zufriedenheit und ohne Gruende", [ids.length, ids.includes("zufrieden_unterkunft"), ids.includes("grund_andere"), ids.includes("mx1")], [26, false, false, true]);
    pruefe(n + "mx1", await p.evaluate(() => [...document.querySelectorAll('[data-id="mx1"] label')].map((l) => l.textContent.trim())), ["Ja", "Nein", "Weiß nicht mehr"]);
    for (let i = 0; i < 9 && await p.locator("#fragebogenForm").count(); i++) {
      await p.evaluate(() => { for (const f of document.querySelectorAll(".fb-block:not([hidden]) .fb-frage")) { const r = f.querySelectorAll("input[type=radio]"); if (r.length) r[f.dataset.id === "mx1" ? 2 : 1].click(); const z = f.querySelector(".fb-zahl"); if (z) z.value = "30"; } });
      await p.click(".einstieg-fuss button"); await p.waitForTimeout(80);
    }
    await p.waitForTimeout(500);
    pruefe(n + "Spalten", await x(), [0, "", "string", 0, 1]);
    pruefe(n + "mx1 gespeichert", await p.evaluate(() => Studie.auswertung("t").f_mx1), 3);
    pruefe(n + "Verlosung da", await p.locator("#verlosungForm").count(), 1);
    pruefe(n + "gesendet", post.map((q) => q.punkt).join(), "start,aufgabe1,ende");
  } else {
    await p.click("[data-ja]"); await p.waitForTimeout(500);
    const t = glatt(await p.locator(".einstieg-blatt").innerText());
    pruefe(n + "Schlussseite", [t.startsWith("Du hast die Studie beendet. Danke, dass du dabei warst. Du kannst dieses Fenster jetzt schließen."), /Untersucht wurde/.test(t), /Provisionen gibt es auf dieser Seite nicht/.test(t), await p.locator("#verlosungForm, #fragebogenForm").count()],
      [true, art === "ganz", art === "ganz", 0]);
    pruefe(n + "Spalten", await x(), [1, art === "ohne" ? 1 : 0, "number", "", art === "ohne" ? 0 : 1]);
    pruefe(n + "gesendet", [post.map((q) => q.punkt).join(), post.at(-1).spalten.abbruch, post.at(-1).spalten.phase, !!post.at(-1).spalten.armZugang], ["start,abbruch", 1, "abgebrochen", true]);
    await p.reload(); await bereit(p);
    pruefe(n + "Neuladen bleibt beendet", [glatt(await p.locator(".einstieg-blatt h1").innerText()), await p.evaluate(() => localStorage.getItem("voyara_teilnahmen"))], ["Du hast die Studie beendet.", "1"]);
  }
  if (art !== "ohne") pruefe(n + "groesser als 64 KB und trotzdem angekommen", JSON.stringify(post.at(-1)).length > 150000, true);
  await c.close();
};
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  await Promise.all(["schublade", "fenster"].flatMap((arm) => ["ohne", "ganz", "fragen"].map((art) => einer(b, arm, art).catch((e) => { schlecht++; console.log(`  ABBRUCH ${arm}/${art}: ${e.message.slice(0, 300)}`); }))));
  await b.close();
  console.log(`${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
