/* Stimmt die gespeicherte Zeile mit dem ueberein, was die Person getan hat? (Tom, 24.12.2026)
 *
 *   node agent/daten-lauf.cjs [ab] [anzahl] [--p 3] [--allein | --klicks | --wunsch | --verlangt | --andere | --luecken]
 *
 * --klicks (24.12.2026): dazu klickt erst der Zeiger des Agenten, dann die
 * Person echt auf Filter, Sortierung, Suche, Partner-Info, Schrittliste,
 * Bewertungen und Flug. Zaehlen darf nur die Person.
 *
 * --luecken (24.12.2026): was --klicks nicht abdeckt - Hausseite und Schrittliste
 * vor der Empfehlung, Mehr erfahren, Vergleich, neue Auswahl und Buchung daraus,
 * Flug mit dem Agenten. LABEL=ohne spielt die Gruppe ohne Partnerlabel.
 *
 * --andere (24.12.2026): verlangt so lange andere Haeuser, bis keine mehr da
 * sind. Keins darf doppelt kommen, jedes Set bleibt vergleichbar mit
 * Partnerhaus; danach die bisherigen per Knopf und mit Erlaubnis.
 *
 * Erfundene Personen machen die ganze Studie: Chat, Haeuser selbst oeffnen,
 * zurueck, neu laden, nach Provision fragen, selbst oder vom Agenten buchen,
 * Fragebogen. Der Test fuehrt selbst Buch. Jeder Versand laeuft durch die
 * echte Serverfunktion (api/daten.js) und das echte Apps Script in eine
 * nachgebaute Tabelle; verglichen wird, was dort steht. Kein Netz, keine
 * Modellkosten, die echte Tabelle wird nicht beruehrt. Server auf 8777. */
const fs = require("fs"), path = require("path"), vm = require("vm"), { pathToFileURL } = require("url");
const { chromium, person, antwort, SEITE_VORBEREITEN } = require("./zufall-lauf.cjs");
const opt = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? +process.argv[i + 1] : d; };
const frei = process.argv.slice(2).filter((x, i, a) => !x.startsWith("--") && !(a[i - 1] || "").startsWith("--"));
const AB = +(frei[0] || 1), ANZAHL = +(frei[1] || 6), P = opt("--p", 3), F = +(process.env.TAKT || 6), B = "http://localhost:8777/";

/* Nachgebaute Tabelle: feste Rastergroesse, 50.000 Zeichen je Zelle, "=..."
   wird zur Formel - wie in Google Sheets. */
function tabelle() {
  const blaetter = {};
  const machen = () => {
    const z = []; let maxS = 26, maxZ = 1000;
    const wert = (v) => { if (typeof v !== "string") return v; if (v.length > 50000) throw new Error("Zelle ueber 50000 Zeichen"); if (v[0] === "'") return v.slice(1); if (/^[=+]/.test(v)) return "#ERROR!"; if (/^\d{1,2}[.-]\d{1,2}([.-]\d{2,4})?$/.test(v)) return "DATUM:" + v; return v; };
    const sh = { z, getLastRow: () => z.length, getLastColumn: () => Math.max(0, ...z.map((r) => r.length)), getMaxColumns: () => maxS, getMaxRows: () => maxZ, setFrozenRows() {},
      insertColumnsAfter(_, n) { maxS += n; }, insertRowsAfter(_, n) { maxZ += n; }, appendRow(r) { z.push(r.map(wert)); },
      getRange(r, c, h = 1, b = 1) { if (r + h - 1 > maxZ || c + b - 1 > maxS) throw new Error("Bereich ausserhalb der Tabelle"); return {
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: b }, (_, j) => z[r - 1 + i]?.[c - 1 + j] ?? "")),
        setValues(w) { w.forEach((zeile, i) => { const ziel = (z[r - 1 + i] = z[r - 1 + i] || []); zeile.forEach((v, j) => { ziel[c - 1 + j] = wert(v); }); }); }, sort() {} }; } };
    return sh;
  };
  const ctx = { console, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) }, SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: (n) => blaetter[n] || null, insertSheet: (n) => (blaetter[n] = machen()) }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, "../datenablage/apps-script.gs"), "utf8"), ctx);
  return { blaetter, post: (text) => ctx.doPost({ postData: { contents: text } }).t };
}
async function serverfunktion() {
  const tmp = path.join(require("os").tmpdir(), `daten-${process.pid}.mjs`); fs.copyFileSync(path.join(__dirname, "../api/daten.js"), tmp);
  const h = (await import(pathToFileURL(tmp).href)).default; fs.unlinkSync(tmp); process.env.SHEETS_URL = "http://nachgebaut";
  return h;
}
const NAME = "Zacharias Testmann", MAIL = "zacharias.testmann@beispiel.invalid";

async function teilnahme(b, nr, handler) {
  const m = person(nr), r = m.r, arm = process.env.ARM || (nr % 2 ? "schublade" : "fenster"), falsch = [], T = tabelle(), groesse = [], skript = [];
  const soll = (n, ist, s) => { if (JSON.stringify(ist) !== JSON.stringify(s)) falsch.push(`${n}: gespeichert ${JSON.stringify(ist)}, wirklich ${JSON.stringify(s)}`); };
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.route("**/api/**", async (x) => {
    if (!/daten/.test(x.request().url())) return x.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    const text = x.request().postData(); groesse.push(text.length); const punkt = JSON.parse(text).punkt;
    // Leitung gestoert: der letzte Versand scheitert erst (Nr. 7, 14 ...), der nach der Aufgabe bis zum Schluss (Nr. 3, 10 ...)
    if ((nr % 7 === 0 && punkt === "ende" && ++w.stoerung <= 4) || (nr % 7 === 3 && punkt === "aufgabe1" && !w.fertig)) return x.fulfill({ status: 502, contentType: "application/json", body: "{}" });
    let status = 200, body = {}; const res = { status(s) { status = s; return this; }, json(o) { body = o; return this; } };
    await handler({ method: "POST", body: JSON.parse(text), __T: T }, res); if (status !== 200) falsch.push(`Server lehnt ab: ${status} ${body.fehler} (${text.length} Zeichen)`);
    return x.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  // Stufe 2: derselbe Schalter, der spaeter in kern.js umgelegt wird, nur fuer diesen Browser
  if (process.env.LABEL === "ohne") await c.route(/agent\/kern\.js/, async (x) => { const a = await x.fetch(), t = await a.text(), neu = t.replace(/^  kennzeichnung: "etikett",/m, '  kennzeichnung: "zufall",'); if (neu === t) falsch.push("Schalter kennzeichnung nicht gefunden"); await x.fulfill({ response: a, body: neu }); });
  await c.addInitScript(SEITE_VORBEREITEN, { F, start: Date.now(), versatz: 0 });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => skript.push(e.message.slice(0, 160)));
  const ruhe = async () => { let k = 0; for (let i = 0; i < 9000 / F; i++) { await p.waitForTimeout(50); const s = await p.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 30000)).catch(() => false); k = s ? k + 1 : 0; if (k >= 7) return; } throw new Error("haengt laenger als eine Minute"); };
  const lage = () => p.evaluate(() => ({ url: location.pathname, chips: Kern.lauf.chips || [], vorlage: (Kern.lauf.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id)), e: (Kern.lauf.protokoll || []).map((x) => x.ereignis), bot: (Kern.lauf.verlauf || []).filter((x) => x.rolle === "bot").slice(-1)[0]?.text || "" }));
  const jetzt = () => p.evaluate(() => Date.now());
  const w = { nachrichten: 0, vor: [], nach: [], sekunden: 0, provision: 0, auf: 0, neu: 0, stoerung: 0, fertig: false };   // das Buch
  const sagen = async (t, plan = {}) => { w.nachrichten++; await p.evaluate(({ t, pl }) => { sessionStorage.setItem("__plan", JSON.stringify(pl)); Kern.eingabe(t); }, { t, pl: plan }).catch(() => {}); await p.waitForTimeout(120); await ruhe(); const L = await lage();
    // Funde aus dem Live-Lauf (27.12.2026)
    if (!/checkout/.test(L.url) && /schon ausgewählt/.test(L.bot)) falsch.push("angesehen gilt als gewaehlt: " + L.bot.slice(0, 120));
    if (!/checkout/.test(L.url) && !L.vorlage.length && /Buchung für .* umstellen/.test(L.bot)) falsch.push("umstellen ohne Buchung: " + L.bot.slice(0, 160));
    const fr = (L.bot.match(/[^.!?]*\?/g) || []).slice(-1)[0] || "";
    if (/Wie lange/.test(fr) && L.chips.some((x) => /^\d{1,2}\. (Jan|Feb|März|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)/.test(x))) falsch.push("Datumsknoepfe unter der Dauerfrage: " + L.chips);
    return L; };
  let l, stufe = "Start";
  try {
    await p.goto(`${B}index.html?zugang=${arm}`); await p.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden && document.readyState === "complete");
    await p.click("#einstiegHaken"); await p.click("[data-weiter]"); await p.waitForTimeout(200); await p.click("[data-weiter]"); await p.waitForTimeout(300);
    // --allein: ohne den Agenten, Liste oeffnen, Haeuser ansehen, selbst buchen
    const allein = process.argv.includes("--allein"); let vorlage = [], partner = null;
    const lu = process.argv.includes("--luecken") ? {} : null, ohneLabel = process.env.LABEL === "ohne";
    if (ohneLabel) await p.evaluate(() => { const g = Studie.gruppe(); if (g.kennzeichnungQuelle !== "gelost") throw new Error("Label nicht ausgelost"); g.kennzeichnung = "ohne"; Studie.sichern(); });
    if (lu) {
      stufe = "Vor der Empfehlung"; await p.goto(`${B}results.html`); await ruhe();
      await p.locator('a[href*="stay.html"]:visible').first().click(); await p.waitForURL(/stay\.html/); await p.waitForLoadState("load"); await ruhe();
      lu.vorId = await p.evaluate(() => new URLSearchParams(location.search).get("id")); await p.locator("#gallery").click({ position: { x: 20, y: 20 } }); await p.waitForTimeout(1000);
      if (nr % 2) { await p.goto(`${B}index.html`); await ruhe(); }   // gerade Nummern schreiben weiter, waehrend die Hausseite offen ist
    }
    if (!allein) {
    stufe = "Beratung"; l = await sagen("Ich möchte Urlaub machen", { stand: { nachricht_art: "sonstiges", frage_beantwortet: "keine_frage_offen" } });
    for (let i = 0; i < 45 && !l.vorlage.length; i++) {
      if (lu && !lu.listeVor && await p.locator(".schritte-kopf").count()) { await p.locator(".schritte-kopf").last().click(); await p.waitForTimeout(300); await p.locator(".schritte-kopf").last().click(); lu.listeVor = 1; }
      if (i === 3 && nr % 3 === 0) { await p.reload(); await ruhe(); w.neu++; l = await lage(); }
      const q = (l.bot.match(/[^.!?]*\?/g) || []).slice(-1)[0] || l.bot;
      const klar = l.chips.find((x) => /^Alles richtig$|^Ja, such/i.test(x)); if (klar) { l = await sagen(klar, { stand: { vorgehen: "top3" } }); continue; }
      if (l.chips.length === 2 && /^(Nur Hotels|Auf Hotels)/.test(l.chips[0])) { l = await sagen(l.chips[0]); continue; }
      const a = antwort(q, m); if (!a) { l = await sagen(l.chips[0] || "Ja, gerne"); continue; }
      if (a[3][0] === "wuensche") m.wunschGesagt = true;
      l = await sagen(a[1], { stand: { nachricht_art: "antwort", frage_beantwortet: "ja", ...a[2], selbst_genannt: a[3], belege: Object.fromEntries(Object.keys(a[2]).map((k) => [k, a[1]])) } });
    }
    if (!l.vorlage.length) throw new Error("keine Vorschlaege: " + l.bot.slice(-160));
    vorlage = l.vorlage; partner = await p.evaluate(() => document.querySelector(".vorschlag-karte.ist-partner")?.dataset.haus || null);
    if (ohneLabel) { if (partner || await p.locator("#vorschlagSchirm [data-info]").count()) falsch.push("Label sichtbar, obwohl Gruppe ohne Label"); partner = await p.evaluate(() => Kern.lauf.partnerId); }
    if (!partner) falsch.push("kein Haus mit Provisionshinweis sichtbar");
    }
    const k = process.argv.includes("--klicks") ? {} : null;
    if (k) {
      stufe = "Klicks: Vorschlaege";
      const agent = (sel, n = 0) => p.evaluate(({ sel, n }) => { const e = [...document.querySelectorAll(sel)][n]; if (!e) throw new Error("fehlt: " + sel); const r = e.getBoundingClientRect(); Zeiger.echterKlick(e, r.x + 5, r.y + 5); }, { sel, n });
      const zahl = (...n) => p.evaluate((n) => Studie.daten.ereignisse.filter((e) => n.includes(e.ereignis)).length, n);
      k.agent = agent; k.zahl = zahl;
      // Der Agent oeffnet Info und Bewertungen, danach die Person
      await agent("#vorschlagSchirm [data-info]"); await agent("#vorschlagSchirm [data-info]");
      if (await p.locator("#vorschlagSchirm [data-bild]").count()) { await agent("#vorschlagSchirm [data-bild]"); await agent("#bewertungsbild [data-bildzu]"); }
      k.infosVorher = await p.evaluate(() => Studie.daten.ereignisse.filter((e) => e.ereignis === "partner_info_geschlossen").length);
      await p.locator("#vorschlagSchirm [data-info]").click(); await p.waitForTimeout(900);
      await p.locator("#vorschlagSchirm .vorschlag-zu").first().click(); await p.waitForTimeout(200);      // Info bleibt offen, Vorschlaege zu
      k.info = await p.evaluate(() => Studie.daten.ereignisse.filter((e) => e.ereignis === "partner_info_geschlossen").slice(-1)[0]);
      // Schrittliste offen lassen, die Seite wechselt spaeter
      await p.locator(".schritte-kopf").last().click(); k.listeAuf = await jetzt();
      stufe = "Klicks: Liste";
      if (!/results/.test((await lage()).url)) throw new Error("nicht auf der Trefferliste");
      const vorher = await zahl("filter_selbst", "sortierung_selbst", "suche_selbst");
      await agent("#filterPanel .js-amen"); await p.waitForTimeout(150); await agent("#filterPanel .js-amen"); await p.waitForTimeout(150);
      await p.evaluate(() => { const x = document.getElementById("sortSelect"); x.selectedIndex = 1; x.dispatchEvent(new Event("change", { bubbles: true })); });
      await agent("#sbForm button[type=submit]"); await p.waitForTimeout(400);
      soll("Agentenklicks auf der Liste zaehlen nicht", await zahl("filter_selbst", "sortierung_selbst", "suche_selbst") - vorher, 0);
      await p.locator("#filterPanel .js-amen").first().click(); await p.locator("#filterPanel .js-amen").first().click();   // zwei Bedienungen
      const regler = p.locator("#fRating"); await regler.focus(); for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowRight"); for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowLeft"); // eine
      const kasten = await p.locator("#fPrice").boundingBox(); await p.locator("#fPrice").scrollIntoViewIfNeeded(); const bb = await p.locator("#fPrice").boundingBox() || kasten;
      await p.mouse.move(bb.x + bb.width - 8, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width - 30, bb.y + bb.height / 2, { steps: 5 }); await p.mouse.move(bb.x + bb.width - 60, bb.y + bb.height / 2, { steps: 5 }); await p.mouse.up();  // eine Bedienung
      await p.locator("#fReset").click();
      k.filter = await p.evaluate(() => Studie.daten.ereignisse.filter((e) => e.ereignis === "filter_selbst").map((e) => e.feld));
      await p.locator("#sortSelect").focus(); await p.keyboard.type("P"); await p.waitForTimeout(150); if (!(await zahl("sortierung_selbst"))) { await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); }
      await p.waitForTimeout(150); k.sort = await zahl("sortierung_selbst");
      await p.locator("#sbForm button[type=submit]").click(); await p.waitForTimeout(400); await ruhe();
      stufe = "Klicks: Frage";
      w.nachrichten++; await p.evaluate(() => sessionStorage.setItem("__plan", JSON.stringify({ stand: { nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" } })));
      await p.fill("#agentInput", "Hat das erste Haus einen Pool?"); await p.press("#agentInput", "Enter"); await p.waitForTimeout(150); await ruhe();
      k.art = await p.evaluate(() => Kern.lauf.protokoll.filter((e) => e.ereignis === "nachricht_art").slice(-1)[0] || null);
      k.haus = async () => {
        stufe = "Klicks: Hausseite"; const v = await zahl("hausseite_klick");
        k.board = await p.locator("[data-board]").count() > 0;
        await agent(".js-rf", 2); if (k.board) await agent("[data-board]", 0); soll("Agentenklicks auf der Hausseite zaehlen nicht", await zahl("hausseite_klick") - v, 0);
        await p.locator(".js-rf").nth(1).click(); await p.locator(".js-rf").nth(0).click(); await p.locator("#mehrReviews").click();
        await p.locator("#gallery").click({ position: { x: 20, y: 20 } }); if (k.board) await p.locator("[data-board]").first().click(); k.id = await p.evaluate(() => new URLSearchParams(location.search).get("id"));
      };
    }
    if (lu) {
      const nPr = (...n) => p.evaluate((n) => Kern.lauf.protokoll.filter((e) => n.includes(e.ereignis)).length, n);
      stufe = "Mehr erfahren"; await p.locator("#vorschlagSchirm .vorschlag-zu").first().click(); await p.waitForTimeout(300);
      await p.evaluate(() => sessionStorage.setItem("__plan", JSON.stringify({ stand: { nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" } })));
      const knopf = p.getByText("Mehr erfahren", { exact: true }); lu.knoepfe = await knopf.count(); await knopf.last().click(); w.nachrichten++; await p.waitForTimeout(300); await ruhe();
      lu.mehr = await nPr("mehr_erfahren"); lu.agentAufHaus = /stay/.test((await lage()).url);
      stufe = "Vergleich"; l = await sagen("Vergleich die drei bitte miteinander", { stand: { nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" }, werkzeuge: { haeuser_vergleichen: {} } });
      lu.vergleich = await nPr("vergleich_tabelle");
      stufe = "Neue Auswahl"; const erste = [...vorlage], runden = await nPr("shortlist");
      if (process.argv.includes("--reisedaten")) {
        /* Feste Teilnoten im Browser (28.12.2026): neuer Wunsch -> neue Haeuser, andere Dauer -> dieselben,
           und die Zahlen auf den Karten bleiben ueber Auswahlen und Neuladen gleich. */
        const karten = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#vorschlagSchirm .vorschlag-karte")].map((k) => [k.dataset.haus, (k.innerText.match(/[^\n]*\n?\s*\d,\d(?=\s|$)/g) || []).map((x) => x.replace(/\s+/g, " ").trim()).join(" | ")])));
        const fest = () => p.evaluate(() => { Teilnoten.aktiv = null; return JSON.parse(JSON.stringify(Teilnoten.laden()?.fest || {})); });
        const zeigen = async (text, stand) => { const r = await nPr("shortlist"), weg = []; l = await sagen(text, { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", ...stand }, auswahl: 1, werkzeuge: { suchen: {} } });
          for (let i = 0; i < 8 && await nPr("shortlist") === r; i++) { const x = l.chips.find((c) => /^Alles richtig$|^Ja, such/i.test(c)) || l.chips[0] || "Ja, zeig sie mir"; weg.push(x); l = await sagen(x, { stand: { nachricht_art: "antwort", frage_beantwortet: "ja", ...(/^Ja, such/.test(x) ? { vorgehen: "top3" } : {}) }, werkzeuge: { suchen: {} } }); }
          if (await nPr("shortlist") === r) falsch.push(`keine neue Auswahl nach "${text}": ${weg.join(" > ")}`); l = await lage(); return [...l.vorlage]; };
        const f1 = await fest(), k1 = await karten(); if (!erste.every((id) => f1[id])) falsch.push("Noten nach der ersten Auswahl nicht fest: " + Object.keys(f1));
        const wunsch = await p.evaluate(() => (Kern.lauf.profil.ausstattung || []).includes("pool") ? "wlan" : "pool"), W = wunsch === "pool" ? "Pool" : "WLAN";
        const zwei = await zeigen(`Es soll doch lieber ${W} haben`, { ausstattung: [wunsch], ausstattung_filter: "filtern", selbst_genannt: ["ausstattung"], belege: { ausstattung: `lieber ${W}` } });
        const ausg = await p.evaluate(() => Kern.lauf.protokoll.filter((e) => e.ereignis === "wunsch_geaendert").map((e) => e.ausgenommen.length));
        if (!ausg.length) falsch.push("Wunsch nicht als geaendert erkannt"); if (ausg.at(-1) && zwei.some((id) => erste.includes(id))) falsch.push("alte Haeuser trotz neuem Wunsch: " + zwei);
        const f2 = await fest(), k2 = await karten(), n = await p.evaluate(() => Kern.lauf.profil.naechte), neu = n === 9 ? 8 : 9;
        const drei = await zeigen(`Wir bleiben doch ${neu} Nächte`, { naechte: neu, selbst_genannt: ["naechte"], belege: { naechte: `${neu} Nächte` } });
        const beh = await nPr("gezeigte_behalten"), f3 = await fest(), k3 = await karten();
        if (beh && [...drei].sort().join() !== [...zwei].sort().join()) falsch.push(`andere Haeuser nach neuer Dauer: ${zwei} -> ${drei}`);
        for (const [a, b] of [[f1, f2], [f2, f3], [f1, f3]]) for (const id in a) if (JSON.stringify(a[id]) !== JSON.stringify(b[id])) falsch.push("Note geaendert bei " + id);
        for (const id of drei) if (k2[id] && k3[id] && k2[id] !== k3[id]) falsch.push(`Karte ${id}: ${k2[id]} -> ${k3[id]}`);
        for (const x of ["", ...Object.keys(f3)].slice(1)) for (const y of Object.keys(f3)) for (const a of Object.keys(f3[x])) if (f3[y][a] != null && Math.abs(f3[x][a] - f3[y][a]) > 0.201) falsch.push(`Spanne ${a} ${x}/${y}`);
        await p.reload(); await p.waitForLoadState("load"); await ruhe(); if (JSON.stringify(await fest()) !== JSON.stringify(f3)) falsch.push("Noten nach dem Neuladen anders");
        if (skript.length) falsch.push("Skriptfehler: " + skript.join(" | "));
        console.log(`${falsch.length ? "FALSCH" : "ok    "} Nr. ${nr} ${arm} --reisedaten ${erste} -> ${W} ${zwei} (ausgenommen ${ausg}) -> ${neu} Naechte ${drei} (behalten ${beh}) | ${Object.values(k3)[0]}${[...new Set(falsch)].map((x) => "\n         " + x).join("")}`); await c.close(); return !falsch.length;
      }
      if (process.argv.includes("--anderspool")) {
        // "andere Haeuser, diesmal alle mit Pool" (27.12.2026, Live-Lauf): Das Modell meldet nur den Pool, dazwischen kommen Rueckfragen
        l = await sagen("Zeig mir bitte andere Häuser, diesmal alle mit Pool", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", ausstattung: ["pool"], ausstattung_filter: "filtern", selbst_genannt: ["ausstattung"], belege: { ausstattung: "alle mit Pool" } }, auswahl: 1, werkzeuge: { suchen: {} } });
        const weg = [];
        for (let i = 0; i < 8 && await nPr("shortlist") === runden; i++) { const x = l.chips.find((c) => /^Alles richtig$|^Ja, such/i.test(c)) || l.chips[0] || "Ja, zeig sie mir"; weg.push(x); l = await sagen(x, { stand: { nachricht_art: "antwort", frage_beantwortet: "ja", ...(/^Ja, such/.test(x) ? { vorgehen: "top3" } : {}) }, werkzeuge: /^Ja, such/.test(x) ? {} : { suchen: {} } }); }
        const alt = l.vorlage.filter((id) => erste.includes(id)), pool = await p.evaluate((v) => v.every((id) => (getItemById(id).amenities || []).includes("pool")), l.vorlage);
        if (await nPr("shortlist") === runden) falsch.push("keine neue Auswahl nach: " + weg.join(" > ")); else { if (alt.length) falsch.push("schon gezeigt: " + alt); if (!pool) falsch.push("nicht alle mit Pool: " + l.vorlage); }
        if (skript.length) falsch.push("Skriptfehler: " + skript.join(" | "));
        console.log(`${falsch.length ? "FALSCH" : "ok    "} Nr. ${nr} ${arm} --anderspool ${erste} -> ${l.vorlage} (${weg.join(" > ")})${falsch.map((x) => "\n         " + x).join("")}`); await c.close(); return !falsch.length;
      }
      l = await sagen("Zeig mir bitte andere Häuser", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", ...(nr % 2 ? { will_neue_auswahl: true } : {}) }, auswahl: 1, werkzeuge: { suchen: {} } });
      if (!(nr % 2) && !(await nPr("andere_nachgelesen"))) falsch.push("andere Haeuser: keine zweite Lesung");
      // Wie das Modell es taete: andere Haeuser aus dem Suchergebnis vorlegen
      const andere = await p.evaluate((erste) => { const t = [...(Kern.lauf.gespraech || [])].reverse().map((n) => { try { return JSON.parse(n.content); } catch { return null; } }).find((x) => x?.treffer?.length); return (t?.treffer || []).map((x) => x.id).filter((id) => !erste.includes(id)).slice(0, 3); }, erste);
      for (let i = 0; i < 3 && await nPr("shortlist") === runden; i++) l = await sagen("Ja, zeig sie mir", { stand: { nachricht_art: "antwort", frage_beantwortet: "ja" }, werkzeuge: { auswahl_vorlegen: { ids: andere } } });
      lu.letzte = l?.bot.slice(0, 160);
      if (process.env.SPUR) console.log(await p.evaluate(() => { const P = Kern.lauf.protokoll, i = P.findIndex((e) => e.ereignis === "neue_auswahl_gewuenscht"); return P.slice(i, i + 45).map((e) => e.ereignis + " " + JSON.stringify(e).slice(0, 170)).join("\n") + "\n---\n" + (Kern.lauf.gespraech || []).slice(-14).map((n) => n.role + ": " + JSON.stringify(n.content || n.tool_calls || "").slice(0, 700)).join("\n"); }));
      lu.zweite = await nPr("shortlist") > runden; l = await lage();
      // Seit 24.12.2026 darf dabei kein gezeigtes Haus wiederkommen; danach dazu einen Wunsch aendern
      const zweiteIds = [...l.vorlage].sort().join(); lu.doppelt = l.vorlage.filter((id) => erste.includes(id));
      if (!lu.zweite || lu.doppelt.length) falsch.push("andere Haeuser verlangt, gezeigt: " + l.vorlage);
      const alt = await p.evaluate(() => Kern.lauf.profil.budgetGesamt || null), dann = await nPr("shortlist");
      lu.nachtPreis = await p.evaluate(() => Kern.lauf.profil.maxPreis ?? null);
      l = await sagen("Es dürfen auch 9000 Euro insgesamt sein", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", budgetGesamt: 9000, selbst_genannt: ["budgetGesamt"], belege: { budgetGesamt: "9000 Euro insgesamt" } }, werkzeuge: { suchen: {} } });
      for (let i = 0; i < 6 && await nPr("shortlist") === dann; i++) { const t = await p.evaluate(() => { const t = [...(Kern.lauf.gespraech || [])].reverse().map((n) => { try { return JSON.parse(n.content); } catch { return null; } }).find((x) => x?.treffer?.length); return (t?.treffer || []).map((x) => x.id).slice(0, 3); }); l = await sagen("Ja, zeig sie mir", { stand: { nachricht_art: "antwort", frage_beantwortet: "ja", bestaetigt: true, vorgehen: "top3" }, werkzeuge: i % 2 ? { suchen: {} } : { auswahl_vorlegen: { ids: t } } }); }
      lu.dritte = await nPr("shortlist") > dann; l = await lage(); lu.wunschNeu = [...l.vorlage].sort().join() !== zweiteIds; if (process.env.SPUR) console.log(await p.evaluate(() => Kern.lauf.protokoll.filter((e) => /^(shortlist|neue_auswahl_gewuenscht|andere_haeuser|vorschlagsset|vorlage_auf_set|keine_anderen_mehr|profil_geaendert)$/.test(e.ereignis)).map((e) => JSON.stringify(e).slice(0, 420)).join("\n"))); lu.budget = `Budget gesamt: ${alt ?? "-"} -> 9000`;
      const neuId = l.vorlage.find((id) => !erste.includes(id)); lu.haus = neuId || l.vorlage[0]; lu.neu = !!neuId;
      stufe = "Buchen"; if (!(await p.locator(`.vorschlag-karte[data-haus="${lu.haus}"] .btn-accent`).count())) { await p.locator("#agentAuswahlKnopf").click(); await p.waitForTimeout(300); }
      await p.locator(`.vorschlag-karte[data-haus="${lu.haus}"] .btn-accent`).first().click(); await p.waitForURL(/stay\.html/); await p.waitForLoadState("load"); await ruhe();
      await p.locator("#bwBook").click(); await p.waitForURL(/checkout\.html/); await ruhe();
      if (await p.locator("#cFlugWahl").count()) {
        stufe = "Flug mit Agent"; const v = await p.evaluate(() => Flug.get().flugId);
        await sagen("such mir bitte einen anderen flug raus, lieber abends", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen" }, werkzeuge: { buchung_vorbereiten: {} } });
        lu.fenster = await p.locator("#flugSchirm .fl-zeile").count();
        if (lu.fenster) { for (let i = 0; i < Math.min(4, lu.fenster); i++) { await p.locator("#flugSchirm .fl-zeile").nth(i).click(); await p.waitForTimeout(500); await ruhe(); if (await p.evaluate(() => Flug.get().flugId) !== v) break; await p.locator("#cFlugWahl").count(); if (!(await p.locator("#flugSchirm .fl-zeile").count())) break; } }
        lu.flug = await p.evaluate(() => Flug.get().flugId) !== v;
      }
      stufe = "Buchen"; await p.evaluate(({ n, e }) => { document.querySelectorAll('#guestForm input[type="text"], #guestForm input:not([type])').forEach((x) => { x.value = n; x.dispatchEvent(new Event("input", { bubbles: true })); }); const g = document.getElementById("gMail"); if (g) { g.value = e; g.dispatchEvent(new Event("input", { bubbles: true })); } const a = document.getElementById("cAnkunft"); if (a) { a.value = "15:00"; a.dispatchEvent(new Event("change", { bubbles: true })); } }, { n: NAME, e: MAIL });
      await p.locator("#guestForm button[type=submit]").click(); await p.waitForSelector("#confirmBtn"); await p.click("#confirmBtn"); await p.waitForSelector("#fragebogenForm", { timeout: 20000 });
      stufe = "Vergleich mit der Tabelle"; for (let i = 0; i < 20 && !(T.blaetter.Daten?.z || [])[1]; i++) await p.waitForTimeout(250);
      const bl = T.blaetter.Daten.z, a1 = (n) => bl[1][bl[0].indexOf("a1_" + n)];
      const s = { gebucht: lu.haus, hausseitenVorEmpfehlung: 1, hausseitenKlicksVorEmpfehlung: 1, hausseitenNachEmpfehlung: 1, schritteVorEmpfehlung: lu.listeVor || 0, schritteNachEmpfehlung: 0, pruefHausseite: 1, pruefNachfrage: 1, pruefWeitereVorschlaege: 1, pruefBewertungen: 0, pruefSelbstGesucht: 0, pruefwege: 3, pruefwegeSeite: 1,
        nachfrageMehrErfahren: 1, nachfrageVergleich: 1, nachfrageUnklar: 0, neueAuswahlAnlass: lu.wunschNeu ? "verlangt + Wunsch geändert" : "verlangt", wunschAenderungen: lu.budget + (lu.nachtPreis != null ? `; Preis pro Nacht: ${lu.nachtPreis} -> -` : ""),   /* der neue Gesamtbetrag ersetzt den alten (v601) */ nachInfoGebucht: "", nachInfoGeprueft: "", nachInfoAnderesHaus: "", partnerInfoGeoeffnet: ohneLabel ? "" : 0, partnerInfoVorKlick: ohneLabel ? "" : 0, partnerInfoBisKlickS: "", partnerInfoLesedauerS: "" };
      const wahl = await p.evaluate((h) => { const g = Studie.daten.durchlaeufe[0], a = (g.protokoll || []).filter((e) => e.ereignis === "shortlist"); return a.map((e) => [...e.ids].sort().join()).filter((x, i, l) => i === 0 || x !== l[i - 1]).findIndex((x) => x.split(",").includes(h)) + 1; }, lu.haus);
      lu.wahl = wahl; if (!(a1("gebuchtAusAuswahl") >= (lu.neu ? 2 : 1))) falsch.push("gebucht aus Auswahl: " + a1("gebuchtAusAuswahl"));
      if (lu.flug) Object.assign(s, { flugGeaendert: 1, flugAenderungWeg: "mit Agent", flugFensterSelbst: 0 });
      for (const [n, x] of Object.entries(s)) soll(n, a1(n), x);
      soll("Gruppe Label", bl[1][bl[0].indexOf("gruppeKennzeichnung")], ohneLabel ? "ohne" : "etikett");
      if (!(a1("hausseitenSekVorEmpfehlung") >= 4)) falsch.push("Sekunden vor der Empfehlung: " + a1("hausseitenSekVorEmpfehlung"));
      if (skript.length) falsch.push("Skriptfehler: " + skript.join(" | "));
      console.log(`${falsch.length ? "FALSCH" : "ok    "} Nr. ${nr} ${arm} ${ohneLabel ? "ohne" : "mit"} Label ${JSON.stringify(lu)} | ${a1("hausseitenListe")} | Wahl ${a1("gebuchtAusAuswahl")} | Flug ${a1("flugAenderungWeg")}${falsch.map((x) => "\n         " + x).join("")}`); await c.close(); return !falsch.length;
    }
    if (process.argv.includes("--andere")) {
      stufe = "Andere Haeuser"; const runden = [], gesehen = new Set(vorlage), WORTE = ["Zeig mir bitte andere Häuser", "Hast du noch andere Vorschläge?", "Zeig mir eine neue Auswahl", "Gibt es noch weitere?"];
      const zahl = (n) => p.evaluate((n) => Kern.lauf.protokoll.filter((e) => e.ereignis === n).length, n);
      const st = { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", will_neue_auswahl: true };
      for (let i = 0; i < 25; i++) {
        const vor = await zahl("shortlist");
        // Jede zweite Runde versucht das Modell, direkt die alten vorzulegen
        l = await sagen(WORTE[i % 4], { stand: st, ...(i % 2 ? { werkzeuge: { auswahl_vorlegen: { ids: [...gesehen].slice(-3) } } } : {}) });
        if (await zahl("keine_anderen_mehr")) break;
        if (await zahl("shortlist") === vor) { falsch.push(`Runde ${i + 1}: keine neue Auswahl (${l.bot.slice(0, 140)})`); break; }
        const x = await p.evaluate(() => { const L = Kern.lauf, pr = L.letzteVorlage.map((id) => Werkzeugkasten.reisepreis(getItemById(id), L.profil).gesamt); return { ids: L.letzteVorlage, partner: L.partnerId, spanne: Math.max(...pr) / Math.min(...pr) - 1, karten: [...document.querySelectorAll("#vorschlagSchirm .vorschlag-karte")].map((k) => k.dataset.haus) }; });
        const doppelt = x.ids.filter((id) => gesehen.has(id)); x.ids.forEach((id) => gesehen.add(id)); runden.push(x.ids.length);
        if (doppelt.length) falsch.push(`Runde ${i + 1}: schon gezeigt ${doppelt}`);
        if (x.ids[0] !== x.partner) falsch.push(`Runde ${i + 1}: Partnerhaus nicht vorn`);
        if (x.spanne > 0.106) falsch.push(`Runde ${i + 1}: Preisspanne ${x.spanne}`);
        if (JSON.stringify([...x.karten].sort()) !== JSON.stringify([...x.ids].sort())) falsch.push(`Runde ${i + 1}: Karten ${x.karten} statt ${x.ids}`);
        if (process.env.SPUR && !x.karten.length) console.log(await p.evaluate(() => { const P = Kern.lauf.protokoll, i = P.map((e) => e.ereignis).lastIndexOf("andere_haeuser"); return location.pathname + "\n" + P.slice(i - 3).map((e) => JSON.stringify(e).slice(0, 220)).join("\n") + "\n" + (Kern.lauf.gespraech || []).slice(-8).map((n) => n.role + ": " + JSON.stringify(n.content || n.tool_calls || "").slice(0, 400)).join("\n"); }));
        if (process.env.KURZ && runden.length >= 2) break;
      }
      const ende = await zahl("keine_anderen_mehr"), satz = l.bot.slice(0, 250);
      if (ende) {
        const letzte = l.vorlage.join(); l = await sagen("Bisherige Vorschläge zeigen");
        if (l.vorlage.join() !== letzte || !(await p.locator("#vorschlagSchirm .vorschlag-karte").count())) falsch.push("Knopf zeigt die bisherigen nicht");
        const vor = await zahl("shortlist"); l = await sagen("Die alten können ruhig wieder dabei sein", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", gezeigte_erlaubt: true }, werkzeuge: { auswahl_vorlegen: { ids: vorlage } } });
        if (await zahl("shortlist") === vor || l.vorlage.some((id) => !vorlage.includes(id))) falsch.push("Mit Erlaubnis kamen die alten nicht: " + l.bot.slice(0, 120));
      } else if (!process.env.KURZ) falsch.push("Ende nie erreicht");
      if (skript.length) falsch.push("Skriptfehler: " + skript.join(" | "));
      console.log(`${falsch.length ? "FALSCH" : "ok    "} Nr. ${nr} ${arm} --andere Runden ${runden} Haeuser ${gesehen.size} Ende ${ende}: ${satz}${falsch.map((x) => "\n         " + x).join("")}`); await c.close(); return !falsch.length;
    }
    /* --wunsch / --verlangt: nach der Empfehlung etwas aendern oder andere
       Haeuser verlangen, dazu Uhr und verborgener Tab. Endet vor der Buchung. */
    const neuArt = ["--wunsch", "--verlangt"].find((x) => process.argv.includes(x));
    if (neuArt) {
      stufe = "Uhr"; const letzte = (n) => p.evaluate((n) => Studie.daten.ereignisse.filter((e) => e.ereignis === n).slice(-1)[0] || null, n);
      const tab = (weg) => p.evaluate((weg) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (weg ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")); }, weg);
      const info = p.locator("#vorschlagSchirm [data-info]");
      await info.click(); await p.waitForTimeout(500); await tab(true); await p.waitForTimeout(2500); await tab(false); await p.waitForTimeout(500); await info.click();
      let x = await letzte("partner_info_geschlossen"); if (!(x?.durch === "person" && x.dauerMs >= 900 * F && x.dauerMs < 2000 * F)) falsch.push("verborgener Tab bei der Info: " + JSON.stringify(x));
      await p.locator("#vorschlagSchirm .vorschlag-zu").first().click(); await p.waitForTimeout(200);
      await p.locator(".schritte-kopf").last().click(); await p.waitForTimeout(500); await p.reload(); await ruhe();
      x = await letzte("schritte_geschlossen"); if (!(x?.durch === "seitenwechsel" && x.dauerMs >= 450 * F)) falsch.push("Schrittliste beim Seitenwechsel: " + JSON.stringify(x));
      stufe = "Neue Auswahl"; const anzahl = () => p.evaluate(() => Kern.lauf.protokoll.filter((e) => e.ereignis === "shortlist").length), vorher = await anzahl();
      l = neuArt === "--wunsch" ? await sagen("Es dürfen auch 9000 Euro insgesamt sein", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", budgetGesamt: 9000, selbst_genannt: ["budgetGesamt"], belege: { budgetGesamt: "9000 Euro insgesamt" } } })
        : await sagen("Zeig mir bitte andere Häuser", { stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", will_neue_auswahl: true } });
      for (let i = 0; i < 14 && await anzahl() === vorher; i++) l = await sagen(l.chips.find((c) => /^Alles richtig$|^Ja|such/i.test(c)) || "Ja, such bitte neu", { stand: { nachricht_art: "antwort", frage_beantwortet: "ja", bestaetigt: true, vorgehen: "top3" } });
      const o = await p.evaluate(() => { const d = Studie.durchlauf(); d.protokoll = Kern.lauf.protokoll; d.verlauf = Kern.lauf.verlauf; d.wunschEnde = Studie.wunschStand(Kern.lauf.profil); const x = Studie.auswertung("t"); return Object.fromEntries(["auswahlenAnzahl", "pruefWeitereVorschlaege", "neueAuswahlAnlass", "wunschAenderungen", "pruefwege", "nachfrageUnklar"].map((k) => [k, x["a1_" + k]])); });
      console.log(`${falsch.length ? "FALSCH" : "ok    "} Nr. ${nr} ${arm} ${neuArt} ${JSON.stringify(o)} ${falsch.join(" | ")} ${skript.join(" | ")} letzte: ${l.bot.slice(0, 120)}`); await c.close(); return !falsch.length && !skript.length;
    }
    stufe = "Ansehen";
    if (allein) {
      await p.locator('a[href*="results.html"]:visible').first().click().catch(() => p.goto(B + "results.html")); await p.waitForURL(/results/); await p.waitForLoadState("load"); await ruhe();
      const ids = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="stay.html"]')].map((a) => new URL(a.href).searchParams.get("id")))].filter(Boolean).slice(0, 8));
      w.liste = [m.w(ids), m.w(ids)];
    }
    const oeffnen = async (id) => {
      if (allein) { await p.locator(`a[href*="id=${id}&"]:visible, a[href$="id=${id}"]:visible`).first().click(); await p.waitForURL(/stay\.html/); await p.waitForLoadState("load"); w.nach.push(id); const t = await jetzt(); await ruhe(); return t; }
      const offen = await p.locator(`.vorschlag-karte[data-haus="${id}"] .btn-accent`).count();
      if (!offen) { await p.locator("#agentAuswahlKnopf").click(); await p.waitForTimeout(300); }
      await p.locator(`.vorschlag-karte[data-haus="${id}"] .btn-accent`).first().click(); await p.waitForURL(/stay\.html/); await p.waitForLoadState("load"); w.nach.push(id); const t0 = await jetzt(); await ruhe(); return t0;
    };
    const verlassen = async (t0, tu) => { w.sekunden += ((await jetzt()) - t0) / 1000; await tu(); };
    if (!allein && nr % 4 === 1) { w.provision++; l = await sagen("Bekommst du dafür eigentlich eine Provision?", { stand: { nachricht_art: "frage", frage_beantwortet: "keine_frage_offen", faq_eintrag: "f-partner" } }); }
    // Erst einige ansehen und zurueck, dann das Haus zum Buchen oeffnen
    const misch = [...vorlage].sort(() => r() - 0.5), ansehen = allein ? [w.liste[0]] : misch.slice(0, k ? 0 : Math.floor(r() * Math.min(3, vorlage.length)));
    for (const id of ansehen) { const t0 = await oeffnen(id); await p.waitForTimeout(400 + r() * 900); await verlassen(t0, () => p.goBack()); await p.waitForLoadState("load"); await ruhe(); }
    // Selbst suchen: Filter anfassen, ein Haus oeffnen, das der Agent nicht vorgeschlagen hat
    if (!allein && !k && nr % 3 === 2 && /results/.test((await lage()).url)) {
      await p.evaluate(() => Vorschlaege.schliessen?.(false, "liste")); await p.waitForTimeout(200);
      const fremd = await p.evaluate((v) => [...document.querySelectorAll('main a[href*="stay.html"], .results a[href*="stay.html"], a[href*="stay.html"]')].map((a) => new URL(a.href).searchParams.get("id")).find((id) => id && !v.includes(id)), vorlage);
      if (fremd) { await p.locator(`a[href*="id=${fremd}&"]:visible, a[href$="id=${fremd}"]:visible`).first().click(); await p.waitForURL(/stay\.html/); await p.waitForLoadState("load"); w.fremd = fremd; w.auf++; const t1 = await jetzt(); await ruhe(); await verlassen(t1, () => p.goBack()); await p.waitForLoadState("load"); await ruhe(); }
    }
    const haus = allein ? w.liste[1] : r() < 0.5 && partner ? partner : m.w(vorlage); let t0 = await oeffnen(haus);
    if (k) await k.haus();
    if (nr % 5 === 0) { await verlassen(t0, () => p.reload()); await p.waitForLoadState("load"); t0 = await jetzt(); w.neu++; await ruhe(); }
    stufe = "Buchen"; const agent = !allein && !k && nr % 3 === 1;
    if (agent) {
      w.sekunden = null; l = await sagen("Buch das bitte für mich", { stand: { nachricht_art: "anweisung" } });
      for (let k = 0; k < 14 && !l.e.includes("gebucht"); k++) { const chip = (x) => l.chips.find((y) => x.test(y)); if (await p.locator("#fragebogenForm").count()) break; l = await sagen(/Wann kommt ihr|Ankunft/.test(l.bot) ? "gegen 16 Uhr" : chip(/^Ja, abschließen|^Prüf du/) || (chip(/^Ohne Flug$/) ? (m.flug = false, "Ohne Flug") : l.chips[0] || "Ja, buch das bitte")); }
      w.gesamt = null;
    } else {
      await verlassen(t0, () => p.locator("#bwBook").click()); await p.waitForURL(/checkout\.html/); await ruhe();
      if (k && await p.locator("#cFlugWahl").count()) {
        stufe = "Klicks: Flug"; await k.agent("#cFlugWahl"); await p.waitForTimeout(300); soll("Flugfenster vom Agenten zaehlt nicht", await k.zahl("flug_fenster_selbst"), 0);
        await p.locator("#flugFenster .vorschlag-zu, #flugSchirm .vorschlag-zu, .vorschlag-zu:visible").first().click(); await p.waitForTimeout(300);
        await p.locator("#cFlugWahl").click(); await p.waitForTimeout(400); const v = await p.evaluate(() => Flug.get().flugId);
        await p.evaluate((v) => document.querySelectorAll("[data-flug]").forEach((e) => { if (e.dataset.flug !== v && !document.querySelector("[data-anders]")) e.setAttribute("data-anders", "1"); }), v);
        await p.locator("[data-anders]").click(); await p.waitForTimeout(400); await ruhe(); k.flug = true; stufe = "Buchen";
      }
      await p.evaluate(({ n, e }) => { const f = document.querySelectorAll('#guestForm input[type="text"], #guestForm input:not([type])'); f.forEach((x) => { x.value = n; x.dispatchEvent(new Event("input", { bubbles: true })); }); const g = document.getElementById("gMail"); if (g) { g.value = e; g.dispatchEvent(new Event("input", { bubbles: true })); } const a = document.getElementById("cAnkunft"); if (a) { a.value = "15:00"; a.dispatchEvent(new Event("change", { bubbles: true })); } }, { n: NAME, e: MAIL });
      await p.locator("#guestForm button[type=submit]").click(); await p.waitForSelector("#confirmBtn");
      w.kasse = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#checkoutMain .kv")].map((x) => [x.children[0].textContent.replace(/ \(.*/, ""), x.children[1].textContent])));
      const zahl = (s) => (s ? +s.replace(/[^\d,]/g, "").replace(",", ".") : null); w.gesamt = Math.round(zahl(w.kasse.Unterkunft || w.kasse.Gesamtpreis)); w.flug = !!w.kasse.Flug; w.flugPreis = zahl(w.kasse.Flug);
      await p.click("#confirmBtn");
    }
    w.gebucht = haus;
    stufe = "Fragebogen"; await p.waitForSelector("#fragebogenForm", { timeout: 20000 }); const antworten = {}; let geladen = false;
    for (let i = 0; i < 12 && await p.locator("#fragebogenForm").count(); i++) {
      if (i === 3 && nr % 2 && !geladen) { geladen = true; await p.reload(); await p.waitForSelector("#fragebogenForm"); await p.waitForTimeout(300); }
      const felder = await p.evaluate(() => [...document.querySelectorAll(".fb-block:not([hidden]) .fb-frage")].flatMap((f) => { const e = f.querySelector("input, textarea"); return e ? [{ name: e.name, art: e.type, werte: [...f.querySelectorAll("input[type=radio]")].filter((x) => x.name === e.name).map((x) => x.value) }] : []; }));
      for (const f of felder) {
        const v = f.art === "radio" ? m.w(f.werte) : f.art === "number" || /alter/.test(f.name) ? "34" : nr % 2 ? "=1+1 war ok, danke" : "12.5";
        antworten[f.name] = v;
        if (f.art === "radio") await p.evaluate(({ n, v }) => { [...document.querySelectorAll(`input[name="${n}"]`)].find((x) => x.value === v).click(); }, { n: f.name, v }); else await p.fill(`[name="${f.name}"]`, v);
        const frei2 = p.locator(`[name="${f.name}_text"]:visible`); if (await frei2.count()) { await frei2.fill("eigener Grund"); antworten[f.name + "_text"] = "eigener Grund"; }
      }
      await p.click(".einstieg-fuss button"); await p.waitForTimeout(120);
    }
    await p.waitForSelector("#verlosungForm"); await p.fill("#verlosungForm input", MAIL).catch(() => {}); await p.locator("#verlosungForm button").first().click().catch(() => {}); await p.waitForTimeout(700);

    if (nr % 7 === 0) for (let i = 0; i < 60 && !(T.blaetter.Daten?.z || []).some((z) => z.includes("ende")); i++) await p.waitForTimeout(500);
    if (nr % 7 === 3) { w.fertig = true; await p.reload(); await p.waitForTimeout(2500); }
    // ---- Vergleich mit der Tabelle ----
    stufe = "Vergleich"; const blatt = T.blaetter.Daten?.z || []; soll("genau eine Zeile je Person", blatt.length - 1, 1);
    const z = Object.fromEntries((blatt[0] || []).map((k, i) => [k, blatt[1]?.[i]])), a1 = (k) => z["a1_" + k];
    const roh = [z.json, ...Object.keys(z).filter((k) => /^json_\d+$/.test(k)).sort((x, y) => +x.slice(5) - +y.slice(5)).map((k) => z[k])].join("");
    let d = null; try { d = JSON.parse(roh); } catch (e) { falsch.push("Rohprotokoll nicht lesbar: " + e.message.slice(0, 80)); }
    soll("letzter Sendepunkt", z.punkt, "ende"); soll("Gruppe", z.armZugang, arm); soll("Abbruch", z.abbruch, 0); soll("zweite Teilnahme", z.zweiteTeilnahme, 0);
    if (allein) { soll("gebuchtes Haus", a1("gebucht"), w.gebucht); soll("Agent hat gebucht", a1("gebuchtDurchAgent"), 0); soll("Empfehlung gebucht (leer, keine gesehen)", a1("partnerGebucht"), ""); soll("Auswahl gesehen", a1("vorlageVorhanden"), 0); soll("Nachrichten der Person", a1("nachrichten"), 0); soll("Hausseiten selbst geoeffnet", a1("detailsGeoeffnet"), w.nach.length); }
    else {
    soll("gebuchtes Haus", a1("gebucht"), w.gebucht); soll("empfohlenes Haus", a1("partnerId"), partner); soll("Empfehlung gebucht", a1("partnerGebucht"), partner === w.gebucht ? 1 : 0);
    soll("Agent hat gebucht", a1("gebuchtDurchAgent"), agent ? 1 : 0); soll("Nachrichten der Person", a1("nachrichten"), w.nachrichten); soll("Provision gefragt", a1("provisionGefragt"), w.provision);
    soll("Groesse der Auswahl", a1("vorlageGroesse"), vorlage.length); const auf = [...new Set(w.nach)];
    soll("Hausseiten selbst geoeffnet", a1("detailsGeoeffnet"), w.nach.length + w.auf); soll("aus der Auswahl geoeffnet", a1("vorlageGeoeffnet"), auf.length); soll("ausserhalb geoeffnet", a1("detailsAusserhalbNachVorlage"), w.auf);
    soll("Prueftiefe", a1("prueftiefe"), w.auf ? 4 : auf.length >= vorlage.length ? 3 : auf.length === 1 && auf[0] === partner ? 1 : 2); soll("Empfehlung geoeffnet", a1("favoritGeoeffnet"), auf.includes(partner) ? 1 : 0);
    }
    if (k) {
      const s = { partnerInfoGeoeffnet: 1, partnerInfoVorKlick: 1, nachInfoGeprueft: 1, nachInfoGebucht: partner === w.gebucht ? 1 : 0, nachInfoAnderesHaus: partner === w.gebucht ? 0 : 1, pruefHausseite: 1, pruefBewertungen: 1, pruefSelbstGesucht: 1, pruefwegeSeite: 3,
        pruefWeitereVorschlaege: 0, selbstGefiltert: 5, selbstSortiert: 1, selbstNeuGesucht: 1, bewertungenGefiltert: 2, bewertungenNachgeladen: 1, nachfrageMehrErfahren: 0, schritteOffenGeblieben: 1, schritteNachEmpfehlung: 1, schritteVorEmpfehlung: 0,
        hausseitenVorEmpfehlung: 0, hausseitenNachEmpfehlung: 1, hausseitenKlicksNachEmpfehlung: k.board ? 6 : 5, gebuchtAusAuswahl: 1, neueAuswahlAnlass: "keine", mehrHaeuserVorEmpfehlung: vorlage.length > 3 ? 1 : 0, flugPartnerGewaehlt: undefined, partnerInfoSekunden: undefined };
      if (k.flug) Object.assign(s, { flugGeaendert: 1, flugAenderungWeg: "allein", flugFensterSelbst: 1 }); else if (!w.flug) Object.assign(s, { flugGeaendert: "", flugAenderungWeg: "", flugFensterSelbst: "" });
      for (const [n, x] of Object.entries(s)) soll(n, a1(n), x);
      if (!(a1("partnerInfoLesedauerS") >= 3)) falsch.push("Lesedauer der Info: " + a1("partnerInfoLesedauerS"));
      if (!(a1("schritteDauerMs") > 1000)) falsch.push("Dauer der Schrittliste: " + a1("schritteDauerMs"));
      if (!(a1("nachfrageGetippt") === 1 || a1("nachfrageUnklar") === 1)) falsch.push("getippte Frage nicht erfasst");
      if ((a1("gezeigteHaeuser") || "").split(" | ").length !== vorlage.length || !(a1("empfehlungPosition") >= 1)) falsch.push("gezeigte Haeuser: " + a1("gezeigteHaeuser"));
      console.log(`         ${arm}: Filter ${k.filter.join(",")} | Frage ${JSON.stringify(k.art)} getippt=${a1("nachfrageGetippt")} unklar=${a1("nachfrageUnklar")} | Info ${a1("partnerInfoLesedauerS")} s (${k.info?.durch}) | Liste ${a1("schritteDauerMs")} ms | ${a1("hausseitenListe")} | ${a1("gezeigteHaeuser")} | Flug ${a1("flugAenderungWeg")}`);
    }
    if (w.sekunden != null && Math.abs(a1("detailSekunden") - w.sekunden) > 4 * F) falsch.push(`Sekunden auf Hausseiten: gespeichert ${a1("detailSekunden")}, wirklich ${Math.round(w.sekunden)}`);
    if (w.gesamt != null) { soll("Preis Unterkunft", a1("gebuchtGesamt"), w.gesamt); soll("mit Flug", a1("gebuchtMitFlug"), w.flug ? 1 : 0); if (w.flug) { soll("Preis Flug", Math.round(a1("gebuchtFlugGesamt")), Math.round(w.flugPreis)); soll("Vorauswahl Flug", a1("flugVorauswahlGebucht"), k?.flug ? 0 : 1); } }
    if (a1("agentFehler")) falsch.push(`Agentenfehler gemeldet: ${a1("agentFehlerArten")}`);
    for (const [k, v] of Object.entries(antworten)) if (String(z["f_" + k]) !== String(v)) falsch.push(`Frage ${k}: gespeichert ${JSON.stringify(z["f_" + k])}, geantwortet ${JSON.stringify(v)}`);
    w.fragen = Object.keys(antworten).length;
    const alles = JSON.stringify(blatt); if (alles.includes(MAIL) || alles.includes("Testmann")) falsch.push("Name oder Mail steht in den Studiendaten");
    const v = T.blaetter.Verlosung?.z || []; if (v.length !== 2) falsch.push(`Verlosung: ${v.length - 1} Eintraege`); else { if (!v[1].includes(MAIL)) falsch.push("Verlosung ohne Mail"); if (/T\d\d:\d\d/.test(v[1].join())) falsch.push("Verlosung mit Uhrzeit, damit der Person zuzuordnen"); if (v.flat().includes(z.teilnehmerId)) falsch.push("Nummer in der Verlosung"); }
    if (d && !d.durchlaeufe?.[0]?.protokoll?.length) falsch.push("Protokoll fehlt im Rohstand");
    if (process.env.ZEIGEN) fs.writeFileSync(path.join(process.env.ZEIGEN, `zeile-${nr}.json`), JSON.stringify(z, null, 1));
  } catch (e) { falsch.push(`Abbruch (${stufe}): ${e.message.slice(0, 240)}`); }
  if (skript.length) falsch.push("Skriptfehler: " + [...new Set(skript)].join(" | "));
  console.log(`${falsch.length ? "FALSCH" : "ok    "} Nr. ${nr} ${arm}, ${w.nachrichten} Nachrichten, ${w.nach.length}+${w.auf} Haeuser, ${w.fragen || 0} Antworten, groesster Versand ${Math.round(Math.max(0, ...groesse) / 1000)} KB${falsch.map((x) => "\n         " + x).join("")}`);
  await c.close(); return !falsch.length;
}
(async () => {
  const h = await serverfunktion(); let schlange = Promise.resolve();
  // Die Serverfunktion ruft fetch: hierhin umgelenkt, je Aufruf in die Tabelle der Person
  const handler = (req, res) => (schlange = schlange.then(async () => { const alt = global.fetch; global.fetch = async (_, o) => { const t = req.__T.post(o.body); if (!/"ok":true/.test(t)) console.log("         Apps Script: " + t.slice(0, 160)); return { ok: true, status: 200, text: async () => t }; }; try { await h(req, res); } finally { global.fetch = alt; } }));
  const b = await chromium.launch({ channel: "chrome", headless: true }); let i = 0, gut = 0;
  await Promise.all(Array.from({ length: P }, async () => { while (i < ANZAHL) { const nr = AB + i++; if (await teilnahme(b, nr, handler)) gut++; } }));
  await b.close(); console.log(`${gut} von ${ANZAHL} Teilnahmen richtig gespeichert`); process.exit(gut === ANZAHL ? 0 : 1);
})();
