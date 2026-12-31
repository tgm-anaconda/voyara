/* Fragebogen und Tab-Protokoll im echten Browser, ohne Fenster (20.12.2026)
 *
 *   node agent/bogen-lauf.cjs [bilderordner]
 *
 * Braucht den lokalen Server auf 8777. Kein Modell, keine Kosten: Buchung,
 * Vorlage und Agentenarbeit werden gesetzt, Bogen, Listener und Export sind
 * echt. Das Absenden an die Tabelle ist abgeklemmt. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const BILD = process.argv[2] || null, BASIS = "http://localhost:8777/";
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : schlecht++;
  if (!ok) console.log(`  FALSCH ${n}: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const oeffnen = async (b, arm, kz) => {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.addInitScript(() => {   // Sichtbarkeit von aussen steuerbar, auch ueber Seitenwechsel
    const echt = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState").get;
    Object.defineProperty(document, "visibilityState", { configurable: true, get() { return sessionStorage.getItem("__versteckt") ? "hidden" : echt.call(document); } });
    window.__tab = (zu) => { zu ? sessionStorage.setItem("__versteckt", "1") : sessionStorage.removeItem("__versteckt"); document.dispatchEvent(new Event("visibilitychange")); };
  });
  const pg = await c.newPage();
  pg.on("pageerror", (e) => { schlecht++; console.log("  SEITENFEHLER", e.message); });
  const url = `${BASIS}index.html?zugang=${arm}&kennzeichnung=${kz}`;
  await pg.goto(url, { waitUntil: "load" });
  await pg.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden);
  await pg.evaluate(() => { Studie.senden = () => {}; });
  return { c, pg, url };
};
const stand = (pg) => pg.evaluate(() => {
  const f = document.querySelector("#fragebogenForm"); if (!f) return null;
  const r = document.querySelector(".einstieg-blatt").getBoundingClientRect(), k = document.querySelector(".einstieg-fuss button");
  return { teil: document.querySelector(".fb-seite-zahl").textContent, kopf: document.querySelector(".einstieg-vorspann").textContent.match(/(\d+) Fragen/)[1],
    titel: document.querySelector(".fb-block:not([hidden]) h3").textContent, ids: [...document.querySelectorAll(".fb-block:not([hidden]) .fb-frage")].map((x) => x.dataset.id),
    rosa: document.querySelectorAll(".fb-fehlt").length, fehler: !document.querySelector(".konto-fehler").hidden, knopf: k.textContent,
    lage: [r.x, r.y, r.width, r.height, k.getBoundingClientRect().y].map(Math.round).join(), mehr: !document.querySelector(".fb-mehr").hidden };
});

const bogen = async (b, arm, kz, andere) => {
  const { c, pg, url } = await oeffnen(b, arm, kz), n = `${arm}/${kz}/${andere ? "andere" : "empfohlene"}: `;
  const haus = await pg.evaluate((andere) => {
    const hs = HOTELS.filter((h) => h.ziel === "mallorca").slice(0, 2);
    const d = Studie.daten.durchlaeufe[0] || (Studie.daten.durchlaeufe[0] = { aufgabe: null, protokoll: [], verlauf: [] });
    Object.assign(d, { beendet: Date.now(), buchung: { id: hs[andere ? 1 : 0].id, gesamt: 1000 },
      protokoll: [{ ereignis: "partner_vorgelegt", id: hs[0].id, t: 1 }, { ereignis: "favorit_genannt", id: hs[0].id, name: hs[0].name, t: 2 }] });
    Studie.daten.phase = "fragebogen"; Studie.sichern(); Studie.fragebogenZeigen();
    return hs[0].name;
  }, andere);
  await warte(600);
  const teile = andere ? 8 : 7, lagen = new Set(), alle = [];
  const foto = async (name) => { if (BILD && arm === "schublade" && kz === "etikett") await pg.screenshot({ path: path.join(BILD, `${andere ? "mit5" : "ohne5"}-${name}.png`) }); };
  for (let i = 1; i <= teile; i++) {
    let s = await stand(pg);
    pruefe(n + "Zaehler", s.teil, `Teil ${i} von ${teile}`);
    pruefe(n + "Fragenzahl", s.kopf, andere ? "28" : "27");
    pruefe(n + `Teil ${i} frisch ohne Rosa`, [s.rosa, s.fehler], [0, false]);
    pruefe(n + "Knopf", s.knopf, i === teile ? "Absenden" : "Weiter");
    lagen.add(s.lage); alle.push(...s.ids); await foto(`teil${i}`);
    if (s.ids.includes("grund_andere")) pruefe(n + "Name im Text", await pg.evaluate((h) => document.querySelector('[data-id="grund_andere"] .fb-text').textContent.includes(h), haus), true);
    if (i === teile) {
      pruefe(n + "Teil 8 zeigt Scrollhinweis", s.mehr, true);
      const u = await pg.evaluate(async () => { const f = document.querySelector("#fragebogenForm"); f.scrollTop = 1e5; await new Promise((r) => setTimeout(r, 200));
        return [document.querySelector(".fb-mehr").hidden, document.querySelector('[name="p_offen"]').getBoundingClientRect().bottom <= document.querySelector(".einstieg-fuss").getBoundingClientRect().top]; });
      pruefe(n + "unten: Hinweis weg, letztes Feld frei", u, [true, true]); await foto(`teil${i}-unten`);
    }
    await pg.click(".einstieg-fuss button");   // ohne Antworten: bleibt stehen
    s = await stand(pg);
    pruefe(n + "leer bleibt stehen und markiert", [s.teil, s.rosa, s.fehler], [`Teil ${i} von ${teile}`, s.ids.filter((x) => x !== "p_offen").length, true]);
    if (i === 3) {   // Neuladen: selber Teil, selbe Mischung
      await pg.goto(url, { waitUntil: "load" }); await pg.waitForSelector("#fragebogenForm"); await warte(500);
      await pg.evaluate(() => { Studie.senden = () => {}; });
      pruefe(n + "nach Neuladen selber Teil", (await stand(pg)).teil, `Teil 3 von ${teile}`);
      pruefe(n + "Antworten aus Teil 1 noch da", await pg.evaluate(() => document.querySelectorAll('.fb-block[data-seite="0"] input:checked').length), 6);
    }
    await pg.evaluate(() => { for (const f of document.querySelectorAll(".fb-block:not([hidden]) .fb-frage")) {
      const r = f.querySelectorAll("input[type=radio]"), id = f.dataset.id;
      if (r.length) r[id === "aufmerksam" ? 1 : id === "grund_andere" ? 4 : id === "neigung1" ? 2 : 0].click();
      for (const [sel, v] of [[".fb-zahl", "30"], [".fb-freitext", "Pool"]]) { const z = f.querySelector(sel); if (z) { z.value = v; z.dispatchEvent(new Event("input", { bubbles: true })); } } } });
    // Das Textfeld steht nur bei der Antwort, zu der es gehoert (30.12.2026)
    const ff = await pg.evaluate(() => [...document.querySelectorAll(".fb-block:not([hidden]) .fb-freitext-feld")].map((el) => {
      const f = el.closest(".fb-frage"), r = [...f.querySelectorAll("input[type=radio]")], jetzt = r.find((x) => x.checked), da = () => el.getClientRects().length > 0;
      const mit = da(); r.find((x) => x.value !== el.dataset.bei).click(); const ohne = da(); jetzt.click();
      return [f.dataset.id, mit, ohne, da(), el.querySelector("label").textContent.replace(/\s+/g, " ").trim()]; }));
    for (const x of ff) pruefe(n + "Textfeld nur bei seiner Antwort: " + x[0], x.slice(1), [true, false, true, x[0] === "fehler_gesehen" ? "Was ist dir aufgefallen? optional" : "Was war es? optional"]);
    await pg.click(".einstieg-fuss button"); await warte(80);
  }
  pruefe(n + "Rahmen ueberall gleich", lagen.size, 1);
  pruefe(n + "Bogen ist abgeschickt", await stand(pg), null);
  const x = await pg.evaluate(() => Studie.auswertung("ende"));
  pruefe(n + "jede Frage hat ihre Spalte", alle.filter((id) => !(`f_${id}` in x)), []);
  pruefe(n + "keine alten Spalten", Object.keys(x).filter((k) => /^f_(z_|k_|d_|t_|e_|p_einkommen|m_(etikett|optik|zweck))/.test(k)), []);
  pruefe(n + "aufmerksam, neigung1 roh und umgepolt", [x.f_aufmerksamOk, x.f_neigung1, x.f_neigung1_umgepolt], [1, 3, 5]);
  pruefe(n + "grund_andere im Export", [x.f_grund_andere ?? null, x.f_grund_andere_text ?? null], andere ? [5, "Pool"] : [null, null]);
  pruefe(n + "aufgefallener Fehler im Export", [x.f_fehler_gesehen, x.f_fehler_gesehen_text], [1, "Pool"]);
  pruefe(n + "passt zu partnerGebucht", Object.entries(x).find(([k]) => /partnerGebucht$/.test(k))?.[1], andere ? 0 : 1);
  await c.close();
  return alle.slice(0, 6).join();
};

const tab = async (b, arm) => {
  const { c, pg, url } = await oeffnen(b, arm, "etikett"), n = `Tab ${arm}: `;
  const arbeit = (an) => pg.evaluate((an) => { Studie.kern.lauf.phase = an ? "arbeitet" : "gespraech"; Studie.kern.sichern?.(); }, an);
  const werte = () => pg.evaluate(() => { const x = Studie.auswertung("test"); return [x.tabWechselArbeit, x.tabVerborgenSekArbeit, x.tabWechselGesamt, x.tabVerborgenSekGesamt]; });
  const zu = (z) => pg.evaluate((z) => window.__tab(z), z);
  pruefe(n + "Start", await werte(), [0, 0, 0, 0]);
  await arbeit(false); await zu(true); await warte(2000); await zu(false);
  pruefe(n + "ausserhalb der Arbeit", await werte(), [0, 0, 1, 2]);
  await arbeit(true); await zu(true); await warte(2000); await zu(false);
  pruefe(n + "waehrend der Arbeit", await werte(), [1, 2, 2, 4]);
  await zu(true); await warte(1000); await arbeit(false); await warte(3000); await zu(false);
  const w = await werte();
  pruefe(n + "Arbeit endet verborgen", [w[0], w[1] >= 3 && w[1] <= 4, w[2], w[3]], [2, true, 3, 8]);
  // Seitenwechsel innerhalb von Voyara zaehlt nicht (echtes hidden des Browsers)
  await pg.goto(BASIS + "faq.html", { waitUntil: "load" }); await pg.goto(url, { waitUntil: "load" });
  await pg.waitForFunction(() => Studie.angebunden);
  pruefe(n + "Seitenwechsel zaehlt nicht", (await werte())[2], 3);
  // Agent wechselt die Seite, waehrend der Tab verborgen ist: ein Wechsel, durchgezaehlt
  await zu(true); await warte(1000); await pg.goto(BASIS + "faq.html", { waitUntil: "load" });
  await pg.waitForFunction(() => Studie.angebunden); await warte(1000); await zu(false);
  const v = await werte();
  pruefe(n + "Wechsel ueber Seitengrenze", [v[2], v[3] - w[3] >= 2], [4, true]);
  await c.close();
};

(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const r = await Promise.all([
    ...["schublade", "fenster"].flatMap((a) => ["etikett", "keine"].flatMap((k) => [true, false].map((x) => bogen(b, a, k, x)))),
    tab(b, "schublade"), tab(b, "fenster")]);
  pruefe("Block 1 je Person anders gemischt", new Set(r.slice(0, 8)).size > 1, true);
  await b.close();
  console.log(`${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})().catch((e) => { console.log("ABBRUCH", e.message); process.exit(2); });
