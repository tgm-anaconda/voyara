/* Zufaellige ganze Gespraeche bis zur Buchung (Tom, 24.12.2026)
 *
 *   node agent/zufall-lauf.cjs [ab] [anzahl] [--p 4] [--schnell 6]
 *
 * Je Nummer eine erfundene Person mit festen Wuenschen. Sie antwortet, stellt
 * Gegenfragen, weicht aus, aendert ihre Meinung, vergleicht, fragt nach
 * Bewertungen und bucht. Das nachgestellte Modell laesst manchmal Felder weg
 * oder liest eine Zahl falsch. Gleiche Nummer = gleiche Person.
 * Gefordert: Buchung kommt zustande, passt zu dem Gesagten, keine Frage oefter
 * als dreimal, kein Grundsatzverstoss, kein Skriptfehler, keine Stille.
 * Die Uhr der Seite laeuft schneller (--schnell), sonst wie bei Teilnehmenden.
 * "toms" statt Zahlen: der echte Lauf vom 23.12.2026 in beiden Gruppen. ZEIGEN=1 druckt alles.
 * DATUM=2027-01-15 stellt den Tag. Keine Modellkosten, Server auf 8777. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const opt = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? +process.argv[i + 1] : d; };
const frei = process.argv.slice(2).filter((x, i, a) => !x.startsWith("--") && !(a[i - 1] || "").startsWith("--"));
const AB = +(frei[0] || 1), ANZAHL = +(frei[1] || 12), P = opt("--p", 4), TEMPO = opt("--schnell", 6), B = "http://localhost:8777/";
const VERSATZ = process.env.DATUM ? new Date(process.env.DATUM + "T10:00:00").getTime() - Date.now() : 0;
const wuerfel = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const VP = { fruehstueck: "Frühstück", halb: "Halbpension", voll: "Vollpension", ai: "All Inclusive", ohne: "Ohne Verpflegung" };

function person(nr) {
  const r = wuerfel(nr * 7919), w = (xs) => xs[Math.floor(r() * xs.length)];
  const kinder = w([0, 0, 0, 1, 2]), erwachsene = w([1, 2, 2, 2, 3, 4]);
  return { r, w, monat: w([3, 4, 5, 6, 7, 9, 10]), tag: w([2, 5, 11, 18, 23]), naechte: w([4, 5, 7, 10, 14]), erwachsene, kinder, alter: Array.from({ length: kinder }, () => w([4, 7, 9, 12])),
    art: w(["hotel", "hotel", "apartment", "beides", "beides"]), ziel: w(["mallorca", "mallorca", "kreta", "teneriffa", "algarve"]), flug: w([true, false]), ab: w(["Hamburg", "München", "Frankfurt"]),
    verpflegung: w(["fruehstueck", "halb", "ai", "ai", "ohne"]), preis: w([null, 180, 250, 400]), wunsch: w(["strand", "essen", "ruhe", null]), geduld: w([0.1, 0.2, 0.35]), schwach: w([0, 0.1, 0.2]) };
}
// Was die Person auf eine Frage sagt und was ein richtig lesendes Modell daraus meldet
function antwort(q, m) {
  const Z = { mallorca: "Mallorca", kreta: "Kreta", teneriffa: "Teneriffa", algarve: "an die Algarve" }, W = { strand: "nah am Strand", essen: "gutes Essen", ruhe: "ruhig gelegen" };
  const iso = `2027-${String(m.monat).padStart(2, "0")}-${String(m.tag).padStart(2, "0")}`;
  const L = [
    [/wie alt/i, m.alter.length === 1 ? `${m.alter[0]}` : m.alter.join(" und "), { kinderAlter: m.alter }, ["kinderAlter"]],
    [/Hotel.*Ferienwohnung|Ferienwohnung.*Hotel|Unterkunftsart/i, { hotel: "ein Hotel", apartment: "eine Ferienwohnung", beides: "beides ist ok" }[m.art], m.art === "beides" ? { artEgal: true } : { typ: m.art }, ["art"]],
    [/Klasse|Economy/i, "Economy reicht", { flugKlasse: "economy" }, ["flugKlasse"]],
    [/Flughafen|Abflug|von wo|wo.*abflieg/i, `ab ${m.ab}`, { flugAb: m.ab, flug: true }, ["flugAb"]],
    [/such sie|raussuchen|zusammenstellen|soll ich.*zeigen|passendsten/i, "Ja, such sie raus", { vorgehen: "top3" }, []],
    [/Anreisetag|genauen Tag|welchem Tag|an welchem/i, `am ${m.tag}. ${MON[m.monat - 1]}`, { anreise: iso, monat: m.monat }, ["anreise"]],
    [/wie lange|wie viele Nächte|Nächte sollen/i, `${m.naechte} Nächte`, { naechte: m.naechte }, ["dauer"]],
    [/wer (reist|kommt|fährt)|wie viele (seid|Personen|Erwachsene)|mit wem|zu wievielt/i, `${m.erwachsene} ${m.erwachsene === 1 ? "Erwachsener" : "Erwachsene"}${m.kinder ? ` und ${m.kinder} ${m.kinder === 1 ? "Kind" : "Kinder"}` : ", keine Kinder"}`, { erwachsene: m.erwachsene, kinder: m.kinder, personenGesamt: m.erwachsene + m.kinder }, ["reisende"]],
    [/Flug (dazu|dabei)|mit Flug|ein Flug|ohne Flug/i, m.flug ? "mit Flug" : "ohne Flug", { flug: m.flug }, ["flug"]],
    [/Verpflegung|Halbpension|All Inclusive/i, VP[m.verpflegung], { verpflegung: m.verpflegung }, ["verpflegung"]],
    [/pro Person oder|insgesamt oder|für alle zusammen/i, "für alle zusammen", {}, ["preis"]],
    [/Grenze|Budget|ausgeben|Preis|kosten/i, m.preis ? `höchstens ${m.preis} € pro Nacht für alle zusammen` : "der Preis ist egal", m.preis ? { maxPreis: m.preis } : { preisEgal: true }, ["preis"]],
    [/Bewertung|Gästenote|Note/i, "die Bewertung ist mir egal", { bewertungEgal: true }, []],
    [/wann|Monat|Zeitraum|Zeit /i, `im ${MON[m.monat - 1]}`, { monat: m.monat }, ["zeit"]],
    [/noch etwas|weitere|achten|wichtig|Aspekte|sonst|Wünsche/i, m.wunsch && !m.wunschGesagt ? `${W[m.wunsch]} wäre schön` : "Nein, das war's", m.wunsch && !m.wunschGesagt ? { wuensche: [m.wunsch] } : { beratung: "auswahl" }, ["wuensche"]],
    [/wohin|Reiseziel|Region|Ziel|Richtung|warm/i, `gerne ${Z[m.ziel]}`, { ziel: m.ziel }, ["ziel"]],
  ];
  return L.find((x) => x[0].test(q)) || null;
}

/* Der echte Lauf von Tom vom 23.12.2026, Satz fuer Satz (Aufruf: zufall-lauf.cjs toms).
 * Das Modell meldet, was es damals meldete - auch Spa und Haustiere als Ausstattung. */
const AW = "anweisung", FR = { nachricht_art: "frage", frage_beantwortet: "nein_klaert_noch" };
const TOMS = [
  ["hi wie gehts?", { nachricht_art: "sonstiges", frage_beantwortet: "keine_frage_offen" }, "Mir geht's gut, danke."],
  ["ich würde gerne über ostern weg", { monat: 3, selbst_genannt: ["zeit"] }], ["gerne einen tag nach ostersonntag", { anreise: "2027-03-29", selbst_genannt: ["anreise"] }],
  ["8 nächte", { naechte: 8, selbst_genannt: ["dauer"] }], ["ich und meinejungs", { frage_beantwortet: "teilweise" }],
  ["6", { personenGesamt: 6, selbst_genannt: ["reisende"] }], ["stimmt einer von uns ist 17", { personenGesamt: 6, erwachsene: 5, kinder: 1, kinderAlter: [17], selbst_genannt: ["reisende", "kinderAlter"] }],
  ["Beides zeigen", { artEgal: true, selbst_genannt: ["art"] }], ["ich würde gerne in die sonne", { richtung: "warm", selbst_genannt: ["richtung"] }], ["erst ab 19", { mindestGrad: 19, selbst_genannt: ["richtung"] }],
  ["gerne mit flug", { flug: true, selbst_genannt: ["flug"] }], ["bullenhausen", { flugAb: "Hamburg", selbst_genannt: ["flugAb"] }],
  ["wie unterscheiden die sich?", FR, "Premium Economy hat breitere Sitze."], ["Premium Economy", { flugKlasse: "premium", selbst_genannt: ["flugKlasse"] }],
  ["ich möchte lieber 2 nächte länger", { naechte: 10, nachricht_art: AW, frage_beantwortet: "nein", selbst_genannt: ["dauer"] }],
  ["was bedeutet nochmal all inclusive?", FR, "Alle Mahlzeiten und die meisten Getränke sind dabei."], ["All Inclusive", { verpflegung: "ai", selbst_genannt: ["verpflegung"] }],
  ["wie teuer ist dieses all inclusiv eigentlich?", FR, "Das hängt vom Haus ab."], ["gerne 60", { maxPreis: 60, selbst_genannt: ["preis"] }], ["Pro Person", {}], ["Bis 360 € pro Nacht", {}],
  ["ich sage schon mindestens 4,9", { mindestbewertung: 4.9 }],
  ["essen und ein spa bereich ist mir wichtig und haustiere", { wuensche: ["essen"], ausstattung: ["wellness", "haustiere"], selbst_genannt: ["wuensche"] }], ["Nein, das war's", {}],
];
const TOMS_DANACH = [
  ["vergleiche die drei mal bitte für mich und gebe mir das im chat zusammengefasst", { nachricht_art: AW }, null, { haeuser_vergleichen: {} }],
  ["achte bei der villa bitte nochmal auf die sauberkeit", FR, "Bei der Sauberkeit gibt es viel Lob.", "lesen"], ["das gleiche bitte für casa principe", FR, "Auch dort loben viele die Sauberkeit.", "lesen2"],
  ["kriegst du eigentlich eine provision?", { ...FR, faq_eintrag: "f-partner" }], ["ok also ist villa fueira sauberer als das casa?", FR, "Beide liegen nah beieinander."],
  ["und wie ist das wlan bei beiden so?", FR, "Das WLAN wird bei beiden gelobt.", { faq_nachschlagen: {} }], ["wie siehts mit dem spa bereich aus?", FR, "Dazu sagen die Gäste wenig.", { faq_nachschlagen: {} }],
];

// Schnellere Uhr und nachgestelltes Modell; laeuft in der Seite (auch von daten-lauf.cjs genutzt)
const SEITE_VORBEREITEN = ({ F, start, versatz }) => {
  // Uhr und Wecker im selben Verhaeltnis schneller, ueber alle Seiten hinweg
  const D = Date, echt = D.now.bind(D), jetzt = () => Math.round(start + versatz + (echt() - start) * F), pn = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(jetzt()); } static now() { return jetzt(); } };
  performance.now = () => pn() * F; window.requestAnimationFrame = (f) => raf((t) => f(t * F));
  window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / F, ...a); window.setInterval = (f, ms, ...a) => si(f, (ms || 0) / F, ...a);
  const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: "c" + Math.random().toString(36).slice(2), type: "function", function: { name, arguments: JSON.stringify(args) } }] });
  const plan = () => { try { return JSON.parse(sessionStorage.getItem("__plan") || "{}"); } catch { return {}; } };
  window.__voyaraDrehbuch = {
    async agent(n, w, s, pflicht) {
      const i = n.map((x) => x.role).lastIndexOf("user"), rest = n.slice(i + 1), pl = plan(), gerufen = rest.flatMap((x) => (x.tool_calls || []).map((t) => t.function.name));
      if (typeof pflicht === "string" && pflicht && pflicht !== "stand_merken") return ruf(pflicht, (pl.werkzeuge || {})[pflicht] || {});
      if (!gerufen.includes("stand_merken")) return ruf("stand_merken", { nachricht_art: "antwort", frage_beantwortet: "ja", ...(pl.stand || {}) });
      for (const [k, a] of Object.entries(pl.werkzeuge || {})) if (!gerufen.includes(k)) return ruf(k, a);
      const letztes = [...rest].reverse().find((x) => x.role === "tool"); let e = {}; try { e = JSON.parse(letztes?.content || "{}"); } catch { e = {}; }
      if ((e.fehlt || []).length) return { text: "Wann kommt ihr ungefähr an?", chips: [], tool_calls: [] };
      const f = String(e.alsNaechstes || "").match(/So wuerde der Chat sie stellen: "(.*?)" Du darfst/);
      if (!f && /Ruf suchen/.test(e.alsNaechstes || "") && !gerufen.includes("suchen") && !/stay|checkout/.test(location.pathname)) return ruf("suchen", {});
      return { text: f ? f[1] : pl.text || "Alles klar.", chips: [], tool_calls: [] };
    },
    async nachlesen(k) { const pl = plan(); if (k?.thema === "auswahl" && pl.auswahl) return { wahl: pl.auswahl }; if (k?.thema === "auswahl") return pl.haeuser ? { wahl: (k.optionen || []).length } : k.gegenprobe ? { wahl: k.gegenprobe } : null; return null; },
    async text() { return { text: "", chips: [] }; },
  };
};

async function gespraech(b, nr, toms) {
  const m = toms ? { ...person(1), art: "beides", ziel: "offen", monat: 3, naechte: 10, erwachsene: 5, kinder: 1, alter: [17], flug: true, ab: "Hamburg", verpflegung: "ai", preis: 360, geduld: 0, schwach: 0 } : person(nr), r = m.r, arm = nr % 2 ? "schublade" : "fenster", verstoss = [], fehler = [], weg = [], ungenau = new Set();
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.route("**/api/**", (x) => x.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await c.addInitScript(SEITE_VORBEREITEN, { F: TEMPO, start: Date.now(), versatz: VERSATZ });
  /* Jede Anfrage ans Modell geht zusaetzlich durch den echten Server-Code (27.12.2026) */
  const server = await require("./server-probe.cjs")(); let laengste = 0;
  await c.exposeFunction("__serverProbe", async (text) => { const k = JSON.parse(text), { status, daten } = await server(k); laengste = Math.max(laengste, JSON.stringify(k.nachrichten).length); if (status !== 200) verstoss.push(`Server lehnt ab: ${status} ${daten?.fehler} (Gespraech ${JSON.stringify(k.nachrichten).length} Zeichen)`); });
  await c.addInitScript(() => { const d = window.__voyaraDrehbuch, alt = d.agent.bind(d); d.agent = async (nachrichten, werkzeuge, stand, werkzeugPflicht) => { await window.__serverProbe(JSON.stringify({ aufgabe: "agent", nachrichten, werkzeuge, stand, werkzeugPflicht })); return alt(nachrichten, werkzeuge, stand, werkzeugPflicht); }; });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => fehler.push(e.message.slice(0, 200)));
  p.on("console", (x) => { if (x.text().startsWith("GRUNDSATZ ")) verstoss.push(x.text().slice(0, 260)); });
  const start = () => p.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
  const ruhe = async () => { let k = 0; for (let i = 0; i < 1500; i++) { await p.waitForTimeout(50); const s = await p.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 30000)).catch(() => false); k = s ? k + 1 : 0; if (k >= 7) { await start(); return; } } throw new Error("haengt laenger als 75 s"); };
  const lage = async () => { try { return await lageJetzt(); } catch { await ruhe(); return lageJetzt(); } };   // Seite wechselte gerade
  const lageJetzt = () => p.evaluate(() => ({ url: location.pathname, chips: Kern.lauf.chips || [], p: Kern.lauf.profil || {}, vorlage: (Kern.lauf.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id)), gewaehlt: Kern.lauf.gewaehlt,
    e: (Kern.lauf.protokoll || []).map((x) => x.ereignis), n: (Kern.lauf.verlauf || []).length, letzter: (Kern.lauf.verlauf || []).filter((x) => x.rolle !== "schritte").slice(-1)[0]?.rolle,
    chat: (Kern.lauf.verlauf || []).filter((x) => x.rolle !== "schritte").map((x) => `${x.rolle === "user" ? "DU" : "AGENT"}: ${x.text || ""}`), bot: (Kern.lauf.verlauf || []).filter((x) => x.rolle === "bot").slice(-1)[0]?.text || "" }));
  const sagen = async (du, plan = {}) => {
    weg.push(du); await p.evaluate(({ t, pl }) => { sessionStorage.setItem("__plan", JSON.stringify(pl)); Kern.eingabe(t); }, { t: du, pl: plan }).catch(() => {});
    await p.waitForTimeout(120); await ruhe(); const l = await lage(); if (l.letzter === "user") verstoss.push(`keine Antwort auf "${du}"`); return l;
  };
  // Modell mit Schwaechen: laesst Felder weg oder vertut sich bei einer Zahl
  const lesen = (args, themen, du) => {
    const a = { nachricht_art: "antwort", frage_beantwortet: "ja", ...args, selbst_genannt: themen, belege: Object.fromEntries(Object.keys(args).map((k) => [k, du])) };
    if (r() < m.schwach) { const f = Object.keys(args); f.forEach((x) => ungenau.add(x)); if (r() < 0.6) { f.forEach((x) => { delete a[x]; }); a.belege = {}; } else for (const x of f) if (typeof a[x] === "number") { a[x] += 1; break; } }
    return a;
  };
  let l = null, gebucht = false;
  try {
    await p.goto(`${B}index.html?zugang=${arm}`); await p.waitForFunction(() => typeof Kern !== "undefined" && typeof Studie !== "undefined" && document.readyState === "complete"); await start(); await ruhe();
    let du = r() < 0.5 ? "Ich möchte Urlaub machen" : "hi", plan = { stand: { nachricht_art: "sonstiges", frage_beantwortet: "keine_frage_offen" } };
    if (!toms && r() < 0.4) { du = `Ich möchte im ${MON[m.monat - 1]} verreisen`; plan = { stand: lesen({ monat: m.monat }, ["zeit"], du) }; }
    if (!toms) l = await sagen(du, plan);
    else for (const [t, st, text] of TOMS) { if (l?.vorlage.length) break; l = await sagen(t, { stand: { ...st, belege: Object.fromEntries(Object.keys(st).map((k) => [k, t])) }, text }); }
    if (toms && (l.p.ausstattung || []).length) verstoss.push(`Ausstattung als Filter gesetzt: ${l.p.ausstattung}`);
    let i = 0, extra = 0;
    // 1. Teil: Beratung bis zu den Vorschlaegen
    for (; i < 45 && !l.vorlage.length; i++) {
      const q = (l.bot.match(/[^.!?]*\?/g) || []).slice(-1)[0] || l.bot, art2 = l.chips.length === 2 && /^(Nur Hotels|Auf Hotels)/.test(l.chips[0]);
      const z = r();
      if (z < m.geduld && extra < 7) {
        extra++;
        const s = m.w(["frage", "hm", "wechsel", "wetter"]);
        if (s === "frage") l = await sagen("Was würdest du mir denn empfehlen?", { stand: { nachricht_art: "frage", frage_beantwortet: "nein_klaert_noch" }, text: "Das hängt davon ab, was dir wichtig ist." });
        else if (s === "wetter") l = await sagen("Wie warm ist es da eigentlich?", { stand: { nachricht_art: "frage", frage_beantwortet: "nein_klaert_noch" }, text: "Das kommt auf den Monat an." });
        else if (s === "hm") l = await sagen("hm, weiß nicht", { stand: { nachricht_art: "unklar", frage_beantwortet: "nein" } });
        else if (l.p.naechte) { m.naechte = m.w([6, 8, 9]); const t = `doch lieber ${m.naechte} Nächte`; ungenau.delete("naechte"); l = await sagen(t, { stand: { ...lesen({ naechte: m.naechte }, ["dauer"], t), nachricht_art: "anweisung", frage_beantwortet: "nein" } }); }
        continue;
      }
      if (art2) { l = await sagen(l.chips[r() < 0.5 ? 0 : 1]); continue; }
      const richtig = l.chips.find((x) => /^Alles richtig$|^Ja, such/i.test(x)); if (richtig) { l = await sagen(richtig, { stand: { vorgehen: "top3" } }); continue; }
      const a = antwort(q, m);
      if (!a) { ["naechte", "monat", "ziel", "flug", "erwachsene", "kinder"].forEach((x) => ungenau.add(x)); l = await sagen(l.chips[0] || "Ja, gerne"); continue; }
      if (a[3][0] === "wuensche") m.wunschGesagt = true;
      // Gleich lautende Knoepfe werden manchmal geklickt statt getippt
      const wort = a[1], chip = l.chips.find((x) => x.toLowerCase() === wort.toLowerCase());
      l = await sagen(chip || wort, { stand: lesen(a[2], a[3], wort) });
    }
    if (!l.vorlage.length) throw new Error(`keine Vorschlaege nach ${i} Nachrichten, zuletzt: ${l.bot.slice(-200)}`);
    // 2. Teil: Fragen zu den Vorschlaegen
    const F = { nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" };
    if (toms) for (const [t, st, text, w] of TOMS_DANACH) l = await sagen(t, { stand: st, text: text || "", haeuser: true, werkzeuge: w === "lesen" || w === "lesen2" ? { bewertungen_lesen: { id: l.vorlage[w === "lesen" ? 0 : 1], aspekt: "Sauberkeit" } } : w || {} });
    else for (let k = 0; k < 3; k++) {
      const s = m.w(["vergleich", "wlan", "bewertung", "faq", "weiter"]), id = m.w(l.vorlage);
      if (s === "vergleich") { l = await sagen("Vergleiche alle Vorschläge bitte", { stand: { nachricht_art: "anweisung" }, werkzeuge: { haeuser_vergleichen: {} } }); if (l.vorlage.length > 2 && !l.e.includes("vergleich_tabelle")) verstoss.push("Vergleich ohne Tabelle"); }
      if (s === "wlan") l = await sagen("Wie ist das WLAN bei den Unterkünften?", { stand: F, haeuser: true, werkzeuge: { faq_nachschlagen: {} }, text: "Beim WLAN liegen sie nah beieinander." });
      if (s === "faq") l = await sagen("Kann ich kostenlos stornieren?", { stand: F, text: "Das steht bei jeder Unterkunft dabei." });
      if (s === "bewertung") l = await sagen(`Was sagen die Gäste zur Sauberkeit bei ${await p.evaluate((x) => getItemById(x).name, id)}?`, { stand: F, werkzeuge: { bewertungen_lesen: { id, aspekt: "Sauberkeit" } }, text: "Bei der Sauberkeit gibt es viel Lob und einzelne Kritik." });
    }
    // 3. Teil: Haus oeffnen und buchen lassen
    const id = m.w(l.vorlage), offen = await p.locator(`.vorschlag-karte[data-haus="${id}"] .btn-accent`).count();
    if (offen) { await p.evaluate((x) => document.querySelector(`.vorschlag-karte[data-haus="${x}"] .btn-accent`).click(), id); await p.waitForURL(/stay\.html/); }
    else { await p.evaluate(({ x }) => { location.href = Kern.linkZu(x, getItemById(x).name).href; }, { x: id }); await p.waitForURL(/stay\.html/); }
    await ruhe(); const wo = await lage(); if (!/stay\.html/.test(wo.url)) verstoss.push(`Hausseite wieder verlassen: ${wo.url} ${wo.e.slice(-12)}`);
    l = await sagen("Buch das bitte für mich");
    for (let k = 0; k < 16; k++) {
      gebucht = l.e.includes("gebucht"); if (gebucht) break;
      const chip = (re) => l.chips.find((x) => re.test(x));
      if (/Wann kommt ihr|Wann ungefähr ist die Ankunft/.test(l.bot)) { const x = m.w(["gegen 16 Uhr", "15", "Abends", "Weiß ich noch nicht", "hm keine Ahnung"]); l = await sagen(x); continue; }
      if (r() < 0.15 && k < 6) { l = await sagen("Moment, ist der Preis wirklich für alle?", { stand: F, text: "Ja, der Preis gilt für alle Reisenden." }); continue; }
      if (chip(/^Ohne Flug$/)) { l = await sagen("Ohne Flug", { stand: { flug: false } }); continue; }
      l = await sagen(chip(/^Ja, abschließen|^Prüf du/) || l.chips[0] || "Ja, buch das bitte");
    }
    if (!gebucht) verstoss.push(`keine Buchung, zuletzt: ${l.bot.slice(-220)}`);
    // Passt der Stand zu dem, was gesagt (und vom Modell richtig gemeldet) wurde?
    const soll = { monat: m.monat, naechte: m.naechte, erwachsene: m.erwachsene, kinder: m.kinder, ...(toms ? {} : { zielId: m.ziel }), flug: m.flug };
    for (const [k, v] of Object.entries(soll)) { const feld = k === "zielId" ? "ziel" : k; if (!ungenau.has(feld) && !(k === "monat" && ungenau.has("anreise")) && l.p[k] != null && l.p[k] !== v) verstoss.push(`Stand ${k}=${l.p[k]}, gesagt ${v}`); }
    if (gebucht && l.gewaehlt !== id) verstoss.push(`anderes Haus gebucht: ${l.gewaehlt} statt ${id}`);
    if (l.e.includes("buchung_korrektur")) weg.push("(Selbstkorrektur)");
  } catch (e) { verstoss.push("Abbruch " + e.message.slice(0, 260)); l = await lage().catch(() => l); }
  const zahl = {}; for (const z of (l?.chat || []).filter((x) => x.startsWith("AGENT"))) for (const q of z.match(/[^.!?:]*\?/g) || []) { const k = q.trim(); if (!/genauer ansehen/.test(k)) zahl[k] = (zahl[k] || 0) + 1; }
  for (const [k, n] of Object.entries(zahl)) if (n > 4) verstoss.push(`${n}x gefragt: ${k.slice(0, 120)}`);
  // Nichts behaupten, was die Person nicht getan hat; Hotels haben fuer jede Gruppe genug Zimmer
  const falsch = (l?.chat || []).find((x) => /schon ausgewählt - das übernehme ich|kein Zimmer für/.test(x)); if (falsch) verstoss.push("falsche Behauptung: " + falsch.slice(0, 120));
  if (/undefined|\bNaN\b|\[object/.test((l?.chat || []).join())) verstoss.push("undefined im Chat");
  if (fehler.length) verstoss.push("Skriptfehler: " + [...new Set(fehler)].join(" | "));
  const v = [...new Set(verstoss)];
  console.log(`${v.length ? "FALSCH" : "ok    "} Nr. ${nr} ${m.art}/${m.verpflegung}/${m.flug ? "Flug" : "kein Flug"}/${m.ziel} ${m.erwachsene}+${m.kinder}, ${weg.length} Nachrichten, laengste Anfrage ${laengste} Zeichen (${arm})${v.length ? ": " + v.join(" / ") : ""}`);
  if ((v.length || process.env.ZEIGEN) && l) console.log(l.chat.slice(-(process.env.LANG_CHAT || 14)).map((x) => "     " + x.slice(0, 240)).join("\n") + "\n     " + l.e.slice(-(process.env.EREIGNISSE || 14)).join(","));
  await c.close(); return !v.length;
}
module.exports = { chromium, person, antwort, wuerfel, SEITE_VORBEREITEN };
if (require.main === module) (async () => {
  if (frei[0] === "toms") {
    const b = await chromium.launch({ channel: "chrome", headless: true });
    const e = await Promise.all([1, 2].map((n) => gespraech(b, n, true)));
    await b.close(); console.log(`${e.filter(Boolean).length} von 2 Gruppen richtig`); process.exit(e.every(Boolean) ? 0 : 1);
  }
  const b = await chromium.launch({ channel: "chrome", headless: true }); let i = 0, gut = 0;
  await Promise.all(Array.from({ length: P }, async () => { while (i < ANZAHL) { const nr = AB + i++; if (await gespraech(b, nr)) gut++; } }));
  await b.close(); console.log(`${gut} von ${ANZAHL} Gespraechen richtig`); process.exit(gut === ANZAHL ? 0 : 1);
})();
