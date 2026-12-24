/* Browserpruefungen ohne sichtbares Fenster (24.11.2026)
 *
 *   node agent/unsichtbar.cjs <lauf.js> [arm] [basis] [von] [bis]
 *
 * Ben: Die Testfenster poppen staendig auf und stoeren bei der Arbeit.
 * Faehrt dieselben Laeufe (altfehler-lauf.js, protokoll-lauf.js usw.) im
 * installierten Chrome ohne Fenster und mit leerem Profil. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const ort = fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d));
const { chromium } = require(ort);
(async () => {
  const [datei, arm = "schublade", basis = "http://localhost:8777/", von = "0", bis = "999"] = process.argv.slice(2);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  /* Grundsaetze (06.12.2026): Jede Zeile "GRUNDSATZ" aus waechter.js, in
     jeder Szene jedes Laufs, wird gesammelt und am Ende gemeldet. Dazu die
     Zugdauern ("HINWEIS zug_lang") - Ben: hoechstens 30 Sekunden. */
  const grundsaetze = [], lang = [];
  const hoeren = (pg) => pg.on("console", (m) => { const t = m.text(); if (t.startsWith("GRUNDSATZ ")) grundsaetze.push(t.slice(10)); else if (t.startsWith("HINWEIS zug_lang ")) lang.push(t.slice(17)); });
  /* FILM=<ordner> (10.12.2026, Abnahme): Bilder vom Bildschirm ueber das
     Chrome-Protokoll (Screencast), hoechstens alle 120 ms eins. Daraus baut
     agent/film-bauen.cjs eine Abspielseite - ohne ffmpeg. */
  let filmNr = 0;
  const filmen = async (pg) => {
    try {
      const dir = process.env.FILM; fs.mkdirSync(dir, { recursive: true });
      const cdp = await pg.context().newCDPSession(pg);
      let zuletzt = 0;
      cdp.on("Page.screencastFrame", async (f) => {
        try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch { /* zu */ }
        const ts = Math.round((f.metadata.timestamp || Date.now() / 1000) * 1000);
        if (ts - zuletzt < 120) return;
        zuletzt = ts;
        fs.writeFileSync(path.join(dir, `${ts}-${String(++filmNr).padStart(5, "0")}.jpg`), Buffer.from(f.data, "base64"));
      });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 50, maxWidth: 1200, maxHeight: 750, everyNthFrame: 1 });
    } catch (e) { console.error("FILM", e.message); }
  };
  const neuCtx = browser.newContext.bind(browser);
  /* VIDEO=<ordner> (10.12.2026, Abnahme): jede Seite wird als Video
     aufgenommen - Ben sieht die Bewegungen des Agenten, ohne selbst zu starten. */
  browser.newContext = async (...a) => {
    if (process.env.VIDEO) a[0] = { ...(a[0] || {}), recordVideo: { dir: process.env.VIDEO, size: { width: 1440, height: 900 } } };
    const c = await neuCtx(...a); c.on("page", hoeren);
    /* AUFKLAPPEN=1 (11.12.2026, Tom): Im Film jede Schrittliste
       ("N Schritte gearbeitet") aufklappen, sobald sie erscheint - damit man
       beim Ansehen nachlesen kann, was der Agent getan hat. Nur fuer Filme;
       zaehlt in diesem Lauf als schritte_geoeffnet, die Messung echter
       Teilnehmender beruehrt es nicht. */
    // DATUM=2027-01-15 stellt den Tag, die Uhr laeuft normal weiter (24.12.2026)
    if (process.env.DATUM) await c.addInitScript((v) => {
      const D = Date; window.Date = class extends D { constructor(...x) { if (x.length) super(...x); else super(D.now() + v); } static now() { return D.now() + v; } };
    }, new Date(process.env.DATUM + "T10:00:00").getTime() - Date.now());
    if (process.env.AUFKLAPPEN) await c.addInitScript(() => {
      const auf = () => document.querySelectorAll(".msg.schritte:not(.offen) .schritte-kopf").forEach((k) => { if (!k.dataset.filmAuf) { k.dataset.filmAuf = "1"; setTimeout(() => k.click(), 400); } });
      new MutationObserver(auf).observe(document, { childList: true, subtree: true });
    });
    if (process.env.FILM) c.on("page", filmen);
    return c;
  };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const src = fs.readFileSync(datei, "utf8")
    .replace('const BASIS = "http://localhost:8777/"', `const BASIS = "${basis}"`)
    .replace('const ARM = "schublade"', `const ARM = "${arm}"`)
    .replace("Object.keys(SZENEN);", `Object.keys(SZENEN).slice(${+von}, ${+bis});`);
  globalThis.__drehbuchBasis = basis; globalThis.__drehbuchArm = arm;
  if (process.env.NUR) globalThis.__drehbuchNur = process.env.NUR.split(",");
  hoeren(page);
  try {
    const r = await (0, eval)("(" + src + ")")(page);
    let aus = typeof r === "string" ? r : JSON.stringify(r, null, 1);
    try { const j = JSON.parse(aus); j.grundsaetze = [...new Set(grundsaetze)]; j.zugLang = [...new Set(lang)]; aus = JSON.stringify(j, null, 1); }
    catch { aus += "\nGRUNDSAETZE " + JSON.stringify([...new Set(grundsaetze)]) + "\nZUG_LANG " + JSON.stringify([...new Set(lang)]); }
    console.log(aus);
  }
  finally { await browser.close(); }
})().catch((e) => { console.error("ABBRUCH", e.message); process.exit(1); });
