/* Eine Teilnahme in mehreren Tabs, im echten Browser ohne Fenster (23.12.2026)
 *
 *   node agent/tab-lauf.cjs [arm]      (sonst wird gelost)
 *
 * Braucht den lokalen Server auf 8777. Kein Modell, kein Versand: /api ist
 * abgeklemmt. Geprueft wird agent/teilnahme.js: neuer Tab, Neuladen,
 * Zurueck, Ereignisse aus beiden Tabs, zweite Teilnahme, 30-Minuten-Grenze. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const B = "http://localhost:8777/";
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : schlecht++;
  if (!ok) console.log(`  FALSCH ${n}: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`); };
const bereit = async (p) => { p.setDefaultTimeout(12000); await p.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden && document.readyState === "complete"); await p.waitForTimeout(300); };
const stand = async (p) => { await bereit(p); return p.evaluate(() => ({ id: Studie.daten.teilnehmerId, arm: STELLSCHRAUBEN.zugang, phase: Studie.daten.phase, hinweis: !!document.querySelector("#einstiegHaken") })); };
const neu = async (b) => {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.route("**/api/**", (r) => r.abort());
  c.on("page", (p) => p.on("pageerror", (e) => { schlecht++; console.log("  SEITENFEHLER", e.message.slice(0, 200)); }));
  return c;
};
const anfangen = async (c, adresse = "index.html") => {
  const p = await c.newPage(); await p.goto(B + adresse); await bereit(p);
  await p.click("#einstiegHaken"); await p.click("[data-weiter]");
  await p.evaluate(() => { document.querySelector(".einstieg [data-los]")?.click(); });
  await p.waitForTimeout(200);
  if ((await p.evaluate(() => Studie.daten.phase)) !== "arbeitet") {
    await p.evaluate(() => { Studie.durchlaufAnlegen(); Studie.phaseSetzen("arbeitet"); document.querySelectorAll(".einstieg").forEach((e) => e.remove()); document.body.classList.remove("startschirm-offen"); });
  }
  return p;
};
const neuerTab = async (c, p, auswahl, art = {}) => { const [q] = await Promise.all([c.waitForEvent("page"), p.locator(auswahl).first().click(art)]); await bereit(q); return q; };
// Playwright-Tabs melden immer "visible"; der Wechsel wird deshalb nachgestellt
const verlassen = (p) => p.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
const kommen = async (p) => { await p.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); }).catch(() => {}); await p.waitForTimeout(700); await bereit(p); };
const HAUS = '.result-card a.btn[href*="stay.html"]';

const SZENEN = {
  async cmd_klick(b) {
    const c = await neu(b), p = await anfangen(c), s0 = await stand(p);
    await p.goto(B + "results.html?type=hotel"); await bereit(p);
    pruefe("Seitenwechsel: gleicher Stand", await stand(p), s0);
    for (const [n, art] of [["Cmd-Klick", { modifiers: ["Meta"] }], ["Mausrad", { button: "middle" }]]) {
      const q = await neuerTab(c, p, HAUS, art);
      pruefe(n + ": Nummer, Gruppe, Phase uebernommen, kein Hinweis", await stand(q), s0);
      await q.close();
    }
    await p.reload(); pruefe("Neuladen", await stand(p), s0);
    await p.goto(B + "faq.html"); await bereit(p); await p.goBack(); pruefe("Zurueck", await stand(p), s0);
    pruefe("beide Klicks gezaehlt", await p.evaluate(() => Studie.daten.ereignisse.filter((e) => e.ereignis === "detail_geoeffnet" && !e.agent).length), 2);
    await c.close();
  },
  async beide_tabs(b) {
    const c = await neu(b), p = await anfangen(c);
    await p.goto(B + "results.html?type=hotel"); await bereit(p);
    const q = await neuerTab(c, p, HAUS, { modifiers: ["Meta"] });
    // In B: sprechen, Protokoll, Ereignis. In A gleichzeitig ein Ereignis ohne Kenntnis von B.
    await verlassen(p);
    await q.evaluate(() => { Studie.notieren("probe_b"); Kern.notieren("kern_b"); Kern.lauf.profil.naechte = 9; Kern.nachricht?.("x"); Kern.lauf.verlauf.push({ rolle: "user", text: "aus B", zeit: Date.now() }); Kern.sichern(); });
    await p.evaluate(() => { Studie.notieren("probe_a"); Kern.notieren("kern_a"); Kern.sichern(); });
    const hat = (x) => x.evaluate(() => { const l = JSON.parse(localStorage.getItem(Teilnahme.LAUF)), s = JSON.parse(localStorage.getItem(Teilnahme.STUDIE));
      return [["probe_a", "probe_b"].every((n) => s.ereignisse.some((e) => e.ereignis === n)), ["kern_a", "kern_b"].every((n) => l.protokoll.some((e) => e.ereignis === n)), l.verlauf.filter((n) => n.text === "aus B").length, l.profil.naechte]; });
    pruefe("gemeinsamer Stand: beide Ereignisse, Gespraech aus B", await hat(p), [true, true, 1, 9]);
    await verlassen(q); await kommen(p);
    pruefe("Tab A holt das Gespraech aus B", await p.evaluate(() => [Kern.lauf.profil.naechte, Kern.lauf.verlauf.filter((n) => n.text === "aus B").length, Kern.lauf.protokoll.filter((e) => /^kern_[ab]$/.test(e.ereignis)).length]), [9, 1, 2]);
    // Jetzt A: sprechen; danach bucht B, ohne A gesehen zu haben
    await p.evaluate(() => { Kern.lauf.verlauf.push({ rolle: "user", text: "aus A", zeit: Date.now() }); Kern.notieren("spaeter_a"); Kern.sichern(); Studie.notieren("probe_a2"); });
    await q.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); Studie.buchungBestaetigt({ id: "h12", gesamt: 900, naechte: 9 }); Studie.aufgabeAbschliessen("gebucht"); });
    const e = await q.evaluate(() => { const d = Studie.daten.durchlaeufe[0], x = Studie.auswertung("t"); return [d.protokoll.some((e) => e.ereignis === "spaeter_a"), d.verlauf.filter((n) => /^aus [AB]$/.test(n.text)).map((n) => n.text).join(), Studie.daten.ereignisse.filter((e) => /^probe/.test(e.ereignis)).length, x.a1_gebucht, x.zweiteTeilnahme]; });
    pruefe("Abschluss in B enthaelt alles aus A", e, [true, "aus B,aus A", 3, "h12", 0]);
    await kommen(p);
    pruefe("Tab A steht danach ebenfalls im Fragebogen", (await stand(p)).phase, "fragebogen");
    pruefe("Buchung auch in A", await p.evaluate(() => Studie.durchlauf().buchung?.id), "h12");
    // Ende in A: B ist abgelaufen und schickt nichts mehr
    await p.evaluate(() => { Studie.daten.fragebogen = { m_k1: 5 }; Studie.daten.beendet = Date.now(); Studie.sichern(); Studie.phaseSetzen("aufloesung"); Studie.aufloesungZeigen(); });
    pruefe("nach dem Ende bleibt nur die Markierung", await p.evaluate(() => Object.keys(localStorage).filter((k) => /^voyara_/.test(k)).map((k) => k + "=" + localStorage.getItem(k))), ["voyara_teilnahmen=1"]);
    await kommen(q);
    pruefe("Tab B zeigt nur noch das Ende", await q.evaluate(() => { let n = 0; Studie.post = async () => { n++; return true; }; Studie.senden("aufgabe1"); return [Studie.daten.phase, !!document.querySelector(".studie-fertig"), !!document.querySelector(".einstieg:not(.studie-fertig)"), n, localStorage.getItem(Teilnahme.META)]; }), ["fertig", true, false, 0, null]);
    pruefe("Schlussseite in A bleibt beim Neuladen", await (async () => { await p.reload(); return (await stand(p)).phase; })(), "aufloesung");
    await c.close();
  },
  async agent_arbeitet(b) {
    const c = await neu(b), p = await anfangen(c);
    await p.goto(B + "results.html?type=hotel"); await bereit(p);
    await p.evaluate(() => { Kern.lauf.ausstehend = { calls: [], i: 0, stufe: 1 }; Kern.lauf.phase = "arbeitet"; Kern.laeuft = true; Kern.sichern(); });
    const q = await neuerTab(c, p, HAUS, { modifiers: ["Meta"] });
    pruefe("der neue Tab arbeitet nicht mit", await q.evaluate(() => [Kern.lauf.ausstehend, Kern.lauf.phase, Kern.laeuft]), [null, "gespraech", false]);
    pruefe("in A laeuft die Arbeit weiter", await p.evaluate(() => [!!Kern.lauf.ausstehend, JSON.parse(sessionStorage.getItem("voyara_agent_lauf")).phase]), [true, "arbeitet"]);
    await p.evaluate(() => { Kern.lauf.ausstehend = null; Kern.laeuft = false; Kern.lauf.phase = "gespraech"; Kern.lauf.profil.monat = 7; Kern.lauf.verlauf.push({ rolle: "bot", text: "fertig in A", zeit: Date.now() }); Kern.sichern(); });
    await kommen(q);
    pruefe("B holt das Ergebnis aus A", await q.evaluate(() => [Kern.lauf.profil.monat, Kern.lauf.verlauf.filter((n) => n.text === "fertig in A").length]), [7, 1]);
    await c.close();
  },
  async zweiter_start(b) {
    const c = await neu(b), p = await anfangen(c), s0 = await stand(p);
    await p.evaluate(() => { Wishlist.toggle("h12"); Studie.phaseSetzen("aufloesung"); Studie.aufloesungZeigen(); });
    const q = await c.newPage(); await q.goto(B + "index.html"); const s1 = await stand(q);
    pruefe("neuer Tab nach dem Ende: neue Nummer, Hinweis", [s1.id !== s0.id, s1.phase, s1.hinweis], [true, "hinweis", true]);
    pruefe("zweiteTeilnahme und leerer Merkzettel", await q.evaluate(() => [Studie.auswertung("t").zweiteTeilnahme, Wishlist.count(), Kern.lauf.verlauf.filter((n) => n.rolle === "user").length]), [1, 0, 0]);
    await q.close();
    await p.click("[data-fertig]"); pruefe("erste Teilnahme zaehlt als erste", await p.evaluate(() => Studie.auswertung("t").zweiteTeilnahme), 0);
    pruefe("Schlussseite steht und hat keinen Knopf", await p.evaluate(() => [!!document.querySelector(".studie-fertig"), document.querySelectorAll(".studie-fertig button").length]), [true, 0]);
    await p.reload(); await bereit(p); pruefe("Schlussseite bleibt nach dem Neuladen", await p.evaluate(() => !!document.querySelector(".studie-fertig")), true);
    await p.evaluate(() => document.querySelector('a[href="index.html"]').click()).catch(() => {}); await p.waitForTimeout(800); await bereit(p);
    pruefe("im selben Tab weitergeklickt: bleibt beendet", (await stand(p)).phase, "fertig");
    await p.goto(B + "index.html"); const s2 = await stand(p);
    pruefe("im selben Tab von aussen neu: neue Teilnahme", [s2.id !== s0.id, s2.hinweis, await p.evaluate(() => Studie.auswertung("t").zweiteTeilnahme)], [true, true, 1]);
    await c.close();
  },
  async dreissig_minuten(b) {
    const c = await neu(b), p = await anfangen(c), s0 = await stand(p);
    const alt = (min) => p.evaluate((min) => { const m = JSON.parse(localStorage.getItem(Teilnahme.META)); m.t = Date.now() - min * 60000; localStorage.setItem(Teilnahme.META, JSON.stringify(m)); }, min);
    await alt(29); let q = await c.newPage(); await q.goto(B + "results.html?type=hotel"); pruefe("nach 29 Minuten: dieselbe", (await stand(q)).id, s0.id); await q.close();
    await alt(31); q = await c.newPage(); await q.goto(B + "index.html"); const s1 = await stand(q);
    pruefe("nach 31 Minuten: neue Teilnahme", [s1.id !== s0.id, s1.hinweis, await q.evaluate(() => Studie.auswertung("t").zweiteTeilnahme)], [true, true, 1]);
    await kommen(p); pruefe("der alte Tab gilt nicht mehr", (await stand(p)).phase, "fertig");
    pruefe("der neue Stand ist unberuehrt", await q.evaluate(() => JSON.parse(localStorage.getItem(Teilnahme.META)).id === Studie.daten.teilnehmerId), true);
    await c.close();
  },
  async nur_hinweis_und_testlink(b) {
    const c = await neu(b), p = await c.newPage(); await p.goto(B + "index.html"); const s0 = await stand(p);
    const q = await c.newPage(); await q.goto(B + "index.html"); pruefe("Hinweis in zwei Tabs: eine Teilnahme", await stand(q), s0);
    await q.click("#einstiegHaken"); await q.click("[data-weiter]"); await kommen(p);
    pruefe("Einwilligung in B gilt auch in A", [(await stand(p)).phase, (await stand(p)).hinweis], ["aufgabe", false]);
    const r = await c.newPage(); await r.goto(B + "index.html?zugang=fenster"); const s1 = await stand(r);
    pruefe("Testlink beginnt neu, in der genannten Gruppe", [s1.id !== s0.id, s1.arm, s1.hinweis], [true, "fenster", true]);
    await c.close();
  },
};
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const nur = (process.env.NUR || "").split(",").filter(Boolean), namen = Object.keys(SZENEN).filter((n) => !nur.length || nur.includes(n));
  await Promise.all(namen.map((n) => SZENEN[n](b).catch((e) => { schlecht++; console.log(`  ABBRUCH ${n}: ${e.message.slice(0, 300)}`); })));
  await b.close();
  console.log(`${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
