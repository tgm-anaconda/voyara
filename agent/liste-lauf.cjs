/* Die sichtbare Verstanden-Liste im echten Browser (26.12.2026)
 * ------------------------------------------------------------------
 * liste-test.cjs prueft den Stand, dieser Lauf die Seite: zufaellige
 * Gespraeche mit vielen Aenderungen, nach JEDER Nachricht muss die Liste
 * ueber dem Chat dem Stand gleichen, die Haken der Suche, und das
 * Letztgesagte muss dastehen. Modell nachgestellt, keine Kosten.
 *   node agent/liste-lauf.cjs <ab> <anzahl> [fenster|schublade]   Server auf 8777 noetig */
const { chromium } = require(process.env.HOME + "/.npm/_npx/9833c18b2d85bc59/node_modules/playwright");
const BASIS = "http://localhost:8777/", AB = +(process.argv[2] || 1), ZAHL = +(process.argv[3] || 4), NURARM = process.argv[4] || null;
  const initDrehbuch = () => {
    let S = null;
    try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null"); } catch { S = null; }
    if (!S) return;
    const id = () => "call_" + Math.random().toString(36).slice(2, 10);
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: id(), type: "function", function: { name, arguments: JSON.stringify(args || {}) } }], verbrauch: null, dauer: null });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, st, pflicht) {
        await new Promise((f) => setTimeout(f, 60));
        try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null") || S; } catch { /* alt */ }
        let iu = -1;
        for (let i = nachrichten.length - 1; i >= 0; i--) if (nachrichten[i].role === "user") { iu = i; break; }
        const du = iu >= 0 ? String(nachrichten[iu].content || "") : "";
        const schritt = S.find((x) => x.du === du) || {};
        const gerufen = nachrichten.slice(iu + 1).filter((m) => m.role === "assistant" && m.tool_calls).flatMap((m) => m.tool_calls.map((t) => t.function.name));
        const ersetzeV = (args) => { const K = typeof Kern !== "undefined" ? Kern : null; const v = (K?.lauf?.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id)); return JSON.parse(JSON.stringify(args || {}).replace(/"__vorlage0"/g, JSON.stringify(v[0] || ""))); };
        const standArgs = schritt.roh ? { ...(schritt.stand || {}) } : { nachricht_art: "antwort", frage_beantwortet: "ja", ...(schritt.stand || {}) };
        if (typeof pflicht === "string" && pflicht) return ruf(pflicht, pflicht === "stand_merken" ? standArgs : ersetzeV((schritt.werkzeuge || {})[pflicht] || {}));
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", standArgs);
        // "__vorlage0": das erste vorgelegte Haus (die echte id kennt das Skript vorher nicht)
        for (const [name, args] of Object.entries(schritt.werkzeuge || {})) if (!gerufen.includes(name)) return ruf(name, ersetzeV(args));
        let text = schritt.text || null;
        if (!text) {
          const lt = [...nachrichten].reverse().find((m) => m.role === "tool");
          let als = "";
          try { als = JSON.parse(lt?.content || "{}").alsNaechstes || ""; } catch { als = ""; }
          const m = String(als).match(/So wuerde der Chat sie stellen: "(.*?)" Du darfst/);
          text = m ? m[1] : "Alles klar.";
        }
        return { text, chips: [], tool_calls: [], verbrauch: null, dauer: null };
      },
      // Auswahl-Lesung (08.12.2026): das Modell liest wie der Kern; die echte Lesung misst auswahl-satztest.cjs
      async nachlesen(k) { const s = S.find((x) => x.du === k.antwort); if (k?.thema === "art") return s?.art || null; if (k?.thema === "auswahl") return s?.auswahl !== undefined ? s.auswahl : (k.gegenprobe ? { wahl: k.gegenprobe } : null); return (localStorage.getItem("__drehbuchZweit") && s?.zweit) || null; },
      async text() { return { text: "", chips: [], verbrauch: null }; },
    };
  };

const G = [ // [Zeile, Moeglichkeiten: [Text, Meldung des Modells, was dastehen muss]]
  ["Ziel", [["Kreta", { ziel: "kreta" }, /^Kreta$/], ["doch lieber Mallorca", { ziel: "mallorca" }, /^Mallorca$/], ["lieber Wien oder Barcelona", { zieleAuswahl: ["wien", "barcelona"] }, /^(Wien und Barcelona|Barcelona und Wien)$/], ["Ziel ist doch egal", { zielOffen: true }, /alle Regionen|:/], ["doch lieber ans Meer", { richtung: "strand" }, null]]],
  ["Zeit", [["doch lieber im September", { monat: 9 }, /September/], ["doch lieber im Mai", { monat: 5 }, /Mai/]]],
  ["Dauer", [["doch 10 Nächte", { naechte: 10 }, /^10 /], ["nur 5 Nächte", { naechte: 5 }, /^5 /]]],
  ["Wer", [["wir sind doch 4 Erwachsene, keine Kinder", { erwachsene: 4, kinder: 0, personenGesamt: 4 }, /^4 Erw/], ["2 Erwachsene und 1 Kind, 6 Jahre", { erwachsene: 2, kinder: 1, kinderAlter: [6], personenGesamt: 3 }, /1 Kind \(6 J\.\)/]]],
  ["Art", [["doch Ferienwohnung", { typ: "apartment" }, /^Ferienwohnung$/], ["doch Hotel", { typ: "hotel" }, /^Hotel$/]]],
  ["Bis", [["bis 150 Euro pro Nacht", { maxPreis: 150 }, /^150 /], ["Preis ist egal", { preisEgal: true }, false]]],
  ["Note", [["Bewertung ab 4,5", { mindestbewertung: 4.5 }, /4,5/], ["Bewertung ist egal", { bewertungEgal: true }, false]]],
  ["Flug", [["mit Flug ab Hamburg", { flug: true, flugAb: "Hamburg" }, /ab Hamburg/], ["doch ohne Flug", { flug: false }, /^nein$/], ["mit Flug ab Dortmund", { flug: true, flugAb: "Dortmund" }, /ab Düsseldorf/]]],
  ["Anreise", [["am 3. Juni", { anreise: "2027-06-03" }, null], ["am 12. Mai", { anreise: "2027-05-12" }, null]]],
];
// Feste Szenen (Nummer ab 101): was im Browser aufgefallen ist
const W = (feld, n) => { const [du, stand, soll] = G.find((x) => x[0] === feld)[1][n]; return { du, stand, feld, soll }; };
const FEST = [
  [W("Anreise", 1), W("Anreise", 0), { du: "im Juni", stand: { monat: 6 }, feld: "Daten", soll: /^03\.06/ }],
  [W("Anreise", 1), W("Anreise", 0), { du: "dann im Mai bleiben", stand: { monat: 5 }, feld: "Daten", soll: /^12\.05/ }, W("Dauer", 0)],
  [W("Anreise", 0), W("Zeit", 0), W("Ziel", 2), W("Ziel", 3), W("Ziel", 0), W("Ziel", 4)],
  [W("Flug", 0), W("Flug", 2), W("Flug", 1), W("Ziel", 2), W("Ziel", 4), W("Zeit", 0)],
  [W("Ziel", 0), W("Ziel", 3), { du: "aber nicht Krabi", stand: { zieleAus: ["krabi"] }, feld: "Nicht", soll: /^Krabi$/ }, { du: "Krabi ist doch ok", stand: { ziel: "krabi" }, feld: "Nicht", soll: false }, W("Bis", 1)],
  // Nach dem Monatsvergleich noch einmal beide Monate: waehlen, nicht von vorn vergleichen (26.12.2026)
  [{ du: "lieber im Juli oder August, was günstiger ist", stand: { monate: [7, 8] }, feld: "Zeit", soll: /Juli/ }, { du: "im Juli oder August, was günstiger ist", stand: { monate: [7, 8] }, feld: "Zeit", soll: /^(Juli|August) \(verglichen/ }, W("Dauer", 0)],
];
const zufall = (saat) => () => { saat = (saat + 0x6D2B79F5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true }); let gut = 0; const falsch = [];
  for (let nr = AB; nr < AB + ZAHL; nr++) {
    const z = zufall(nr * 7919), w = (l) => l[Math.floor(z() * l.length)], arm = NURARM || (nr % 2 ? "fenster" : "schublade");
    const skript = [{ du: "Mai, 7 Nächte, 2 Erwachsene, Hotel, irgendwo warm", stand: { monat: 5, naechte: 7, erwachsene: 2, kinder: 0, personenGesamt: 2, typ: "hotel", richtung: "warm" } }], vorher = {};
    if (nr > 100) skript.push(...FEST[nr - 101]);
    while (nr <= 100 && skript.length < 9) { const [feld, l] = w(G), [du, stand, soll] = w(l); if (vorher[feld] === du || skript.some((x) => x.du === du)) { if (z() < 0.05) break; continue; } vorher[feld] = du; skript.push({ du, stand, feld, soll }); }
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage(), F = (t, s) => falsch.push(`Gespraech ${nr} (${arm}) "${s?.du || ""}": ${t}`);
    pg.on("pageerror", (e) => F("Skriptfehler " + e.message.slice(0, 140)));
    await ctx.route(/\/api\/|script\.google|openai/, (r) => r.fulfill({ status: 200, body: "{}" })); await ctx.addInitScript(initDrehbuch);
    const weg = () => pg.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
    const ruhe = async () => { let r = 0; for (let i = 0; i < 360; i++) { await pg.waitForTimeout(250); const s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)).catch(() => false); r = s ? r + 1 : 0; if (r >= 4) return true; } return false; };
    await pg.goto(BASIS + "index.html?zugang=" + arm); await pg.evaluate((s) => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem("__drehbuchSkript", JSON.stringify(s)); }, skript);
    await pg.goto(BASIS + "index.html?zugang=" + arm + "&t=2"); await pg.waitForTimeout(1000); await weg(); await ruhe();
    for (const s of skript) {
      const v = await pg.evaluate(() => (Kern.lauf.verlauf || []).length); await pg.evaluate((t) => { Kern.eingabe(t); return 1; }, s.du).catch(() => {}); await pg.waitForTimeout(300);
      if (!await ruhe()) { F("haengt", s); break; } await weg();
      const e = await pg.evaluate((v) => { const p = Kern.lauf.profil || {}; const soll = Politik.eckdaten(p); const kasten = document.getElementById("agentEckdaten");
        return { soll: soll.map((x) => `${x.feld} ${x.wert}`), ist: [...(kasten?.querySelectorAll(".eckdaten-chip") || [])].map((c) => `${c.querySelector("i").textContent} ${c.querySelector("b").textContent}`), such: Werkzeugkasten.zielListe(p, { nurInSaison: true }), haken: [...document.querySelectorAll(".js-ziel:checked")].map((x) => x.value), gesucht: Kern.lauf.gesuchtMit === Werkzeugkasten.eckdatenSchluessel(p) && Kern.lauf.gefiltertMit === Werkzeugkasten.filterSchluessel(p),
          sagt: (Kern.lauf.verlauf || []).slice(v).filter((x) => x.rolle === "bot").map((x) => x.text).join(" ") }; }, v);
      const c = (t, ok) => { if (ok) gut++; else F(`${t} | Liste: ${e.ist.join(" · ")} | Stand: ${e.soll.join(" · ")} | sagt: ${e.sagt.slice(0, 260)}`, s); };
      c("Liste ungleich Stand", JSON.stringify(e.ist) === JSON.stringify(e.soll));
      if (e.haken.length && e.gesucht) c(`Haken ${e.haken} ungleich Suche ${e.such}`, JSON.stringify([...e.haken].sort()) === JSON.stringify([...e.such].sort()));
      const zeile = e.ist.filter((x) => x.startsWith(s.feld + " ")).map((x) => x.slice(s.feld.length + 1)), fragt = /\?/.test(e.sagt);
      if (s.soll === false) c("Zeile bleibt stehen", !zeile.length); 
      // Fragt er erst nach, ob der Preis fuer alle gilt, darf die Zeile noch fehlen; ein schon gewaehlter Flughafen bleibt, wenn er es sagt
      else if (s.soll) c("Letztgesagtes fehlt", (zeile.length === 1 && s.soll.test(zeile[0])) || (s.feld === "Bis" && /150 €[^?]*pro Person\?/.test(e.sagt)) || /Am nächsten liegt Düsseldorf[^.]*\. Eingestellt bleibt erst mal/.test(e.sagt));
      if (/ans Meer|in die Berge/.test(s.du)) c("Gradfrage trotz Meer", !/Wie (warm|kühl)/.test(e.sagt) && !/(Warm|Kalt) heißt/.test(e.sagt));
      if (s.feld === "Anreise") { const [, t, m] = s.du.match(/(\d+)\. (\w+)/), da = e.ist.join(" ").includes(`${String(t).padStart(2, "0")}.${m === "Mai" ? "05" : "06"}.`); c("Tag weder uebernommen noch nachgefragt", da || (fragt && new RegExp(m).test(e.sagt))); }
      if (/Dortmund/.test(s.du)) c("Flughafen ohne Grund", /Dortmund[\s\S]*Düsseldorf/.test(e.sagt));
      c("Platzhalter im Text", !/undefined|NaN|\bnull\b|\[object/.test(e.sagt));
      if (process.env.ZEIG) console.log(`${nr} ${arm} DU ${s.du}\n   ${e.ist.join(" · ")}\n   ${e.sagt}`);
    }
    await ctx.close();
  }
  await b.close(); falsch.forEach((x) => console.log("  FEHLT: " + x)); console.log(`${gut} richtig, ${falsch.length} falsch`); process.exit(falsch.length ? 1 : 0);
})();
