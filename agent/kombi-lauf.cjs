/* Jede Kombination bis zur Buchung (Tom, 24.12.2026)
 *
 *   node agent/kombi-lauf.cjs [kombi|fehler|alle] [namensteil] [--p 4]
 *
 * kombi:  Unterkunftsart x Verpflegung x Flug, dazu Gegenfrage und keine
 *         Antwort auf die Frage zur Art. Jeder Weg endet in einer Buchung.
 * fehler: In der fertigen Kasse wird je eine Angabe verstellt. Der Agent
 *         muss sie selbst richtigstellen oder einen Ausweg nennen.
 * Dazu gilt ueberall: keine Frage oefter als dreimal, kein Skriptfehler.
 * Das Modell ist nachgestellt (keine Kosten), Server auf 8777, ohne Fenster. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const B = "http://localhost:8777/", iP = process.argv.indexOf("--p"), P = iP > 0 ? +process.argv[iP + 1] : 4;
const [WAS = "alle", TEIL = ""] = process.argv.slice(2).filter((x, i, a) => x !== "--p" && a[i - 1] !== "--p");
const ZEIT = "from=2027-05-04&to=2027-05-11&adults=2&children=0&rooms=1";
const ART = { hotel: { typ: "hotel", artGenannt: true }, wohnung: { typ: "apartment", artGenannt: true }, beides: { artEgal: true } };
const faelle = [];
if (WAS !== "fehler") {
  for (const art of Object.keys(ART)) for (const verpflegung of ["ohne", "fruehstueck", "ai"]) for (const flug of [false, true]) {
    // Bei "beides" mit Verpflegung fragt der Kern: beide Antworten, dazu Gegenfrage und Schweigen
    const wege = art === "beides" && verpflegung !== "ohne" ? ["erster", "zweiter", "gegenfrage", "schweigen"] : ["erster"];
    for (const weg of wege) faelle.push({ name: `${art}, ${verpflegung}, ${flug ? "mit" : "ohne"} Flug${wege.length > 1 ? `, ${weg}` : ""}`, art, verpflegung, flug, weg });
  }
}
if (WAS !== "kombi") {
  const F = { art: "hotel", verpflegung: "ai", flug: true, weg: "erster" };
  faelle.push(
    { ...F, name: "Fehler Verpflegung", falsch: "Verpflegung", tu: `const u = new URL(location.href); u.searchParams.delete("board"); u.searchParams.set("board", "0"); location.href = u.href` },
    { ...F, name: "Fehler Zeitraum", falsch: "Zeitraum", tu: `const u = new URL(location.href); u.searchParams.set("from", "2027-05-05"); u.searchParams.set("to", "2027-05-12"); location.href = u.href` },
    { ...F, name: "Fehler Reisende", falsch: "Reisende", tu: `reisende.push({ name: "Dritte Person", gepaeck: "hand", kind: false, alter: null }); Kasse.zeichnen()` },
    { ...F, name: "Fehler Flugklasse", falsch: "Flug", profil: { flugKlasse: "premium" }, tu: `Flug.set({ klasse: "economy" }); Kasse.zeichnen()` },
    // Den nimmt der Kern schon vor der Pruefung heraus - dann muss der Preis ohne Flug dastehen
    { ...F, name: "Fehler Flug zu viel", flug: false, falsch: "Flug", vorher: /✓ Gesamtpreis: 1\.239/, tu: `Flug.set({ mit: true, ab: "HAM", flugId: Flug.vorauswahl("mallorca")?.id }); Kasse.zeichnen()` },
    { ...F, name: "Fehler Ankunft", flug: false, profil: { ankunft: "18:00" }, falsch: "Ankunft", tu: `ankunft = "15:00"; Kasse.zeichnen()` },
    // Laesst sich nie richtigstellen: Der Agent muss sagen, was nicht geht, und einen Ausweg nennen
    { ...F, name: "Sackgasse Verpflegung", falsch: "Verpflegung", sackgasse: true, tu: `sessionStorage.setItem("__sackgasse", "1"); location.reload()` });
}
const [VON, BIS] = /^\d+-\d+$/.test(TEIL) ? TEIL.split("-").map(Number) : [0, 999];   // "8-15": nur diese Faelle (voll-lauf)
const laufe = faelle.slice(VON, BIS + 1).filter((f) => BIS < 999 || f.name.toLowerCase().includes(TEIL.toLowerCase()));

async function einer(b, f, nr) {
  const arm = nr % 2 ? "fenster" : "schublade", verstoss = [], fehler = [];
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await c.addInitScript(() => {
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: "c" + Math.random().toString(36).slice(2), type: "function", function: { name, arguments: JSON.stringify(args) } }] });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, stand, pflicht) {
        const i = nachrichten.map((x) => x.role).lastIndexOf("user"), du = String(nachrichten[i]?.content || "");
        const gerufen = nachrichten.slice(i + 1).flatMap((m) => (m.tool_calls || []).map((t) => t.function.name));
        const frage = /\?$/.test(du);
        const st = { nachricht_art: frage ? "frage" : "antwort", frage_beantwortet: /^(hm|Was)/.test(du) ? "nein" : "ja" };
        if (typeof pflicht === "string" && pflicht && pflicht !== "stand_merken") return ruf(pflicht, {});
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", st);
        // Wie das echte Modell: fehlt eine Angabe im Formular, fragt es danach
        let werk = {}; try { werk = JSON.parse(nachrichten.slice(i + 1).reverse().find((m) => m.role === "tool" && /"fehlt"/.test(m.content))?.content || "{}"); } catch { werk = {}; }
        if ((werk.fehlt || []).length) return { text: `Wann kommt ihr ungefähr an?`, chips: [], tool_calls: [] };
        if (window.__zeigen) console.log("WERKZEUG " + String([...nachrichten].reverse().find((m) => m.role === "tool")?.content || "").slice(0, 1500));
        return { text: frage ? "Hotels haben Verpflegung, Ferienwohnungen eine Küche." : "Alles klar.", chips: [], tool_calls: [] };
      },
      async nachlesen(k) { return k?.thema === "auswahl" && k.gegenprobe ? { wahl: k.gegenprobe } : null; }, async text() { return { text: "", chips: [] }; },
    };
    // Sackgasse: Das Haus zeigt die Verpflegung in der Kasse nie an
    if (sessionStorage.getItem("__sackgasse")) document.addEventListener("DOMContentLoaded", () => { const w = Werkzeuge.buchungPruefen.bind(Werkzeuge); Werkzeuge.buchungPruefen = (soll, o) => w({ ...soll, ...(soll.verpflegung ? { verpflegung: "Vollpension Plus" } : {}) }, o); });
  });
  const p = await c.newPage(); p.setDefaultTimeout(15000); if (process.env.WERKZEUG) { await c.addInitScript(() => { window.__zeigen = true; }); p.on("console", (m) => { if (m.text().startsWith("WERKZEUG")) console.log(m.text()); }); } p.on("pageerror", (e) => fehler.push(e.message.slice(0, 160)));
  const weg = () => p.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
  const ruhe = async () => { let r = 0; for (let i = 0; i < 800; i++) { await p.waitForTimeout(200); const s = await p.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)).catch(() => false); r = s ? r + 1 : 0; if (r >= 6) { await weg(); return true; } } verstoss.push("haengt"); return false; };
  const lage = () => p.evaluate(() => ({ url: location.pathname, vorlage: (Kern.lauf.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id)), chips: Kern.lauf.chips || [], p: Kern.lauf.profil,
    ereignisse: (Kern.lauf.protokoll || []).map((x) => x.ereignis), gebucht: /Buchung bestätigt/.test(document.getElementById("checkoutMain")?.innerText || "") || (Kern.lauf.protokoll || []).some((x) => x.ereignis === "gebucht"),
    chat: (Kern.lauf.verlauf || []).filter((n) => n.rolle !== "schritte").map((n) => `${n.rolle === "user" ? "DU" : "AGENT"}: ${n.text || ""}`),
    bot: (Kern.lauf.verlauf || []).filter((x) => x.rolle === "bot").slice(-1)[0]?.text || "" }));
  const sagen = async (t) => { await p.evaluate((x) => { Kern.eingabe(x); }, t).catch(() => {}); await p.waitForTimeout(400); await ruhe(); };
  let l = null, verstellt = false;
  try {
    await p.goto(`${B}index.html?zugang=${arm}`); await p.waitForFunction(() => typeof Kern !== "undefined" && document.readyState === "complete"); await weg(); await ruhe();
    await p.evaluate((vor) => {
      sessionStorage.clear(); const x = Kern.lauf;
      Object.assign(x.profil ||= {}, { zielId: "mallorca", monat: 5, von: "2027-05-04", bis: "2027-05-11", anreise: "2027-05-04", naechte: 7, erwachsene: 2, kinder: 0, personen: 2, zimmer: 1, bewertungEgal: true, maxPreis: 400,
        kriterien: [{ id: "strand", gewicht: 1 }], beratung: "auswahl", vorgehen: "top3", gewichtungEgal: true, anzahlVorschlaege: 3, vonPerson: { zielId: true, monat: true, naechte: true, erwachsene: true, verpflegung: true, maxPreis: true, flug: true }, ...vor });
      x.wuenscheGenug = true; x.mietwagenGefragt = true; x.preisGezaehlt = "maxPreis:400";
      x.gespraech.push({ role: "user", content: "hi" }, { role: "assistant", content: "Soll ich noch auf etwas achten?" });
      const fp = Werkzeugkasten.fahrplan(x.profil, x);
      x.gesuchtMit = Werkzeugkasten.eckdatenSchluessel(x.profil); x.sammelBestaetigt = Object.fromEntries(Absicherung.punkte(x.profil, x).map((y) => [y.feld, y.wert]));
      void fp; Kern.sichern();
    }, { ...ART[f.art], verpflegung: f.verpflegung, flug: f.flug, ...(f.flug ? { flugAb: "Hamburg" } : {}), ...(f.profil || {}) });
    const typ = f.art === "hotel" ? "hotel" : f.art === "wohnung" ? "apartment" : "unterkunft";
    await p.goto(`${B}results.html?type=${typ}&q=Mallorca&flight=${f.flug ? 1 : 0}&${ZEIT}`); await ruhe();
    await sagen("Nein, das war's");
    let stumm = 0, gebeten = false, still = 0, letzte = "";
    for (let i = 0; i < 22; i++) {
      l = await lage(); if (l.gebucht) break;
      const merk = l.bot + l.url + l.vorlage; still = merk === letzte || /nicht ganz einordnen|^Alles klar\.$/.test(l.bot) ? still + 1 : 0; letzte = merk; if (still > 3) break;
      const chip = (re) => l.chips.find((x) => re.test(x));
      const artFrage = l.chips.length === 2 && /^(Nur Hotels|Auf Hotels)/.test(l.chips[0]) && /ohne/i.test(l.chips[1]);
      const zusage = chip(/^Ja, abschließen/) && !l.gebucht ? "Ja, abschließen" : null, pruefe = zusage || chip(/^Prüf du/);
      if (artFrage && f.weg === "schweigen") { await sagen(["hm", "hm hm", "hmm"][stumm++] || "hmmm"); continue; }
      if (artFrage && f.weg === "gegenfrage" && !stumm) { stumm++; await sagen("Was ist denn der Unterschied?"); continue; }
      if (artFrage) { await sagen(l.chips[f.weg === "zweiter" ? 1 : 0]); continue; }
      if (f.falsch && pruefe && /checkout/.test(l.url) && !verstellt && chip(/^Prüf du/)) { verstellt = true; await p.evaluate((x) => { setTimeout(() => (0, eval)(x), 30); }, f.tu); await p.waitForTimeout(900); await ruhe(); await sagen(pruefe); continue; }
      if (f.sackgasse && l.ereignisse.includes("buchung_korrektur_geht_nicht")) { if (l.chips.length !== 2) verstoss.push("Sackgasse ohne Auswege"); await sagen(l.chips[0]); continue; }
      if (zusage) { await sagen(zusage); continue; }
      if (/Wann kommt ihr|Wann ungefähr ist die Ankunft/.test(l.bot)) { await sagen("gegen 15 Uhr"); continue; }
      if (chip(/^Prüf du/)) { await sagen(chip(/^Prüf du/)); continue; }
      if (l.vorlage.length && !gebeten) { gebeten = true; const id = l.vorlage[0]; await p.evaluate((x) => { document.querySelector(`.vorschlag-karte[data-haus="${x}"] .btn-accent`).click(); }, id); await p.waitForURL(/stay\.html/); await ruhe(); await sagen("Buch das bitte für mich"); continue; }
      await sagen(chip(/^(Ja|Passt|Alles richtig|Egal|Mach|Nein)/i) || l.chips[0] || "Ja");
    }
    l = await lage();
    if (!l.gebucht) verstoss.push(`keine Buchung (${l.url}, zuletzt: ${l.bot.slice(-160)})`);
    if (f.vorher) { if (!f.vorher.test(l.chat.join("\n"))) verstoss.push("Flug steckt noch im Preis"); }
    else if (f.falsch) { if (!l.ereignisse.includes("buchung_korrektur")) verstoss.push("kein Korrekturversuch"); else if (!f.sackgasse && !l.ereignisse.includes("buchung_korrigiert")) verstoss.push("nicht richtiggestellt"); }
    if (!f.falsch && l.ereignisse.includes("buchung_korrektur")) verstoss.push("Pruefung findet Fehler, wo keiner ist");
    const zahl = {}; for (const z of l.chat.filter((x) => x.startsWith("AGENT"))) for (const q of z.match(/[^.!?]*\?/g) || []) { const k = q.trim(); zahl[k] = (zahl[k] || 0) + 1; }
    for (const [k, n] of Object.entries(zahl)) if (n > 3) verstoss.push(`${n}x gefragt: ${k}`);
    if (/undefined|\bNaN\b|\[object/.test(l.chat.join())) verstoss.push("undefined im Chat");
    const typen = f.art === "beides" && f.verpflegung !== "ohne" ? null : f.art;
    if (typen === "hotel" && l.p.typ !== "hotel") verstoss.push("Art verloren");
  } catch (e) { verstoss.push("Abbruch " + e.message.slice(0, 200)); }
  if (fehler.length) verstoss.push("Skriptfehler: " + fehler[0]);
  console.log(`${verstoss.length ? "FALSCH" : "ok    "} ${f.name} (${arm})${verstoss.length ? ": " + verstoss.join(" / ") : ""}`);
  if (l && (verstoss.length || process.env.ZEIGEN)) console.log(l.chat.slice(-(process.env.LANG_CHAT || 18)).map((x) => "     " + x.slice(0, 260)).join("\n") + "\n     " + l.ereignisse.slice(-(process.env.EREIGNISSE || 14)).join(","));
  await c.close(); return !verstoss.length;
}
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true }); let i = 0, gut = 0;
  await Promise.all(Array.from({ length: P }, async () => { while (i < laufe.length) { const nr = i++; if (await einer(b, laufe[nr], nr)) gut++; } }));
  await b.close(); console.log(`${gut} von ${laufe.length} Wegen richtig`); process.exit(gut === laufe.length ? 0 : 1);
})();
