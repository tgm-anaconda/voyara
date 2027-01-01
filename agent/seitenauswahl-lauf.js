/* Schon ausgewaehlte Filter (04.12.2026) - im Browser, ohne Modell.
   node agent/unsichtbar.cjs agent/seitenauswahl-lauf.js [arm] http://localhost:8777/
   Ben: "Strandhotel war ohne Grund voreingestellt ... Der Bot soll sagen,
   bevor er startet, was der Nutzer schon ausgewaehlt hat und ob er das
   beibehalten soll." Und: bei "beides" duerfen Hotelfilter nicht unsichtbar
   wirken, die Liste muss zeigen, was der Agent zaehlt. */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  const Q = "adults=2&children=0&rooms=1&from=2027-03-29&to=2027-04-05&nights=7";
  const LISTE = "results.html?type=hotel&q=Mallorca&flight=0&" + Q;
  const ROH = { verpflegung: null, verpflegungEgal: true, bewertungEgal: true, maxPreis: null, preisEgal: true, ausstattung: [], flug: false, flugAb: null, erwachsene: 2, kinder: 0, kinderAlter: [], personen: 2, von: "2027-03-29", bis: "2027-04-05", anreise: "2027-03-29", naechte: 7 };
  const LOS = { du: "such mal los", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen" }, werkzeuge: { suchen: {} } };
  const SEITE = `JSON.stringify({ kat: typeof state !== "undefined" ? [...state.categories] : null, amen: typeof state !== "undefined" ? [...state.amenities] : null, karten: document.querySelectorAll(".result-card").length })`;
  const REG = { zielId: null, zieleAuswahl: ["kreta", "marrakesch", "mallorca"] }, DREI_REG = "results.html?type=hotel&flight=0&" + Q;
  const GERN = { du: "danke dir", stand: { nachricht_art: "smalltalk", frage_beantwortet: "keine_frage_offen" }, text: "Gern." };
  const KLICK = (id) => ({ tu: `document.querySelector('.js-ziel[value="${id}"]').click()` });
  const ZIELE = `JSON.stringify([...document.querySelectorAll(".js-ziel:checked")].map((x) => x.value))`;
  const SZENEN = {
    fragt_vorher: { auf: LISTE, frisch: true, vor: ROH, filter: { categories: ["strand"], amenities: ["pool"] }, s: [LOS],
      ok: (e) => [/Bevor ich suche: Auf der Seite sind schon Strandhotel und Pool ausgewählt\. Soll ich das/.test(e.chat) || "keine Frage", JSON.stringify(e.chips) === '["Ja, beibehalten","Nein, herausnehmen"]' || "Chips " + e.chips, !e.ereignisse.includes("suche") || "hat schon gesucht"] },
    behalten: { auf: LISTE, frisch: true, vor: ROH, filter: { categories: ["strand"], amenities: ["pool"] }, s: [LOS, { du: "Ja, beibehalten", werkzeuge: { suchen: {} } }], pruef: SEITE,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [(e.profil.kategorien || []).includes("strand") || "Strandhotel nicht im Stand", (e.profil.ausstattung || []).includes("pool") || "Pool nicht im Stand", (d.kat || []).includes("strand") || "Strandhotel nicht auf der Seite", (d.amen || []).includes("pool") || "Pool nicht auf der Seite", (e.chat.match(/Bevor ich suche/g) || []).length === 1 || "fragt zweimal", e.ereignisse.includes("seitenauswahl_behalten") || "nicht gelesen"]; } },
    herausnehmen: { auf: LISTE, frisch: true, vor: ROH, filter: { categories: ["strand"], amenities: ["pool"] }, s: [LOS, { du: "Nein, herausnehmen", werkzeuge: { suchen: {} } }], pruef: SEITE,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [!(e.profil.kategorien || []).includes("strand") || "Strandhotel im Stand", (d.kat || []).length === 0 || "Strandhotel noch auf der Seite", (d.amen || []).length === 0 || "Pool noch auf der Seite", (e.chat.match(/Bevor ich suche/g) || []).length === 1 || "fragt zweimal", e.ereignisse.includes("seitenauswahl_entfernt") || "nicht gelesen"]; } },
    nichts_ausgewaehlt: { auf: LISTE, frisch: true, vor: ROH, s: [LOS],
      ok: (e) => [!/Bevor ich suche/.test(e.chat) || "fragt ohne Grund", e.ereignisse.includes("suche") || "hat nicht gesucht"] },
    gesagtes_nicht_fragen: { auf: LISTE, frisch: true, vor: { ...ROH, ausstattung: ["pool"] }, filter: { amenities: ["pool"] }, s: [LOS],
      ok: (e) => [!/Bevor ich suche/.test(e.chat) || "fragt nach Gesagtem", e.ereignisse.includes("suche") || "hat nicht gesucht"] },
    beides_ohne_hotelfilter: { auf: "results.html?type=unterkunft&q=Mallorca&flight=0&" + Q, frisch: true, vor: { ...ROH, typ: null, artEgal: true }, filter: { categories: ["strand"] }, s: [LOS], pruef: SEITE,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); const z = e.ereignisse.filter((x) => /zahl_abweichung/.test(x)); return [!/Strandhotel/.test(e.chat) || "fragt Strandhotel bei beides", z.length === 0 || "Zahl weicht ab", d.karten > 0 || "keine Karten"]; } },
    /* Was die Person auf der Seite aendert (31.12.2026, Toms Lauf mit v608): Marrakesch abgewaehlt,
       der Agent setzte es still wieder. Jetzt fragt er vor der Suche und haelt sich an die Antwort. */
    region_weg_frage: { auf: DREI_REG, frisch: true, vor: { ...ROH, ...REG }, filter: { ziele: REG.zieleAuswahl }, s: [GERN, KLICK("marrakesch"), LOS], pruef: ZIELE,
      ok: (e) => [/Bevor ich suche: Du hast auf der Seite Marrakesch abgewählt\. Soll das so bleiben\?/.test(e.chat) || "keine Frage", JSON.stringify(e.chips) === '["Ja, so lassen","Nein, wie vorher"]' || "Chips " + e.chips, !JSON.parse(e.pruef).includes("marrakesch") || "Marrakesch schon wieder gesetzt"] },
    region_weg_ja: { auf: DREI_REG, frisch: true, vor: { ...ROH, ...REG }, filter: { ziele: REG.zieleAuswahl }, s: [GERN, KLICK("marrakesch"), LOS, { du: "Ja, so lassen", werkzeuge: { suchen: {} } }], pruef: ZIELE,
      ok: (e) => [(e.profil.zieleAus || []).includes("marrakesch") || "nicht im Stand ausgeschlossen", !JSON.parse(e.pruef).includes("marrakesch") || "Marrakesch wieder auf der Seite", JSON.parse(e.pruef).includes("kreta") || "Kreta fehlt", (e.chat.match(/Bevor ich suche/g) || []).length === 1 || "fragt nicht genau einmal", e.ereignisse.includes("suche") || "hat nicht gesucht"] },
    region_weg_nein: { auf: DREI_REG, frisch: true, vor: { ...ROH, ...REG }, filter: { ziele: REG.zieleAuswahl }, s: [GERN, KLICK("marrakesch"), LOS, { du: "Nein, wie vorher", werkzeuge: { suchen: {} } }], pruef: ZIELE,
      ok: (e) => [!(e.profil.zieleAus || []).includes("marrakesch") || "im Stand ausgeschlossen", JSON.parse(e.pruef).includes("marrakesch") || "Marrakesch nicht wieder gesetzt", (e.chat.match(/Bevor ich suche/g) || []).length === 1 || "fragt nicht genau einmal", e.ereignisse.includes("suche") || "hat nicht gesucht"] },
    region_hin_und_zurueck: { auf: DREI_REG, frisch: true, vor: { ...ROH, ...REG }, filter: { ziele: REG.zieleAuswahl }, s: [GERN, KLICK("marrakesch"), KLICK("marrakesch"), LOS],
      ok: (e) => [!/Bevor ich suche/.test(e.chat) || "fragt ohne Grund", e.ereignisse.includes("suche") || "hat nicht gesucht"] },
    zwei_aenderungen: { auf: DREI_REG, frisch: true, vor: { ...ROH, ...REG, ausstattung: ["pool"] }, filter: { ziele: REG.zieleAuswahl, amenities: ["pool"] }, s: [GERN, KLICK("marrakesch"), { tu: `document.querySelector('#filterPanel input[value="pool"]').click()` }, LOS],
      ok: (e) => [(e.chat.match(/Bevor ich suche/g) || []).length === 1 || "nicht genau eine Frage", /(Marrakesch und Pool|Pool und Marrakesch) abgewählt/.test(e.chat) || "nicht beides genannt"] },
  };
  const initDrehbuch = () => {
    let S = null;
    try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null"); } catch { S = null; }
    // Mitschreiben: welche Hausseiten, was umrandet wurde
    document.addEventListener("DOMContentLoaded", () => {
      try {
        const q = new URLSearchParams(location.search), b = JSON.parse(sessionStorage.getItem("__besucht") || "[]");
        if (/stay\.html/.test(location.pathname) && sessionStorage.getItem("__zaehlen")) { b.push(q.get("id")); sessionStorage.setItem("__besucht", JSON.stringify(b)); }
        new MutationObserver((l) => { for (const m of l) if (m.target.classList?.contains("agent-liest") && !(m.oldValue || "").includes("agent-liest")) sessionStorage.setItem("__umrandet", String(+(sessionStorage.getItem("__umrandet") || 0) + 1)); })
          .observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
      } catch { /* egal */ }
    });
    if (!S) return;
    const id = () => "call_" + Math.random().toString(36).slice(2, 10);
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: id(), type: "function", function: { name, arguments: JSON.stringify(args || {}) } }], verbrauch: null, dauer: null });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, st, pflicht) {
        await new Promise((f) => setTimeout(f, 60));
        let iu = -1;
        for (let i = nachrichten.length - 1; i >= 0; i--) if (nachrichten[i].role === "user") { iu = i; break; }
        const du = iu >= 0 ? String(nachrichten[iu].content || "") : "";
        const schritt = S.find((x) => x.du === du) || {};
        const gerufen = nachrichten.slice(iu + 1).filter((m) => m.role === "assistant" && m.tool_calls).flatMap((m) => m.tool_calls.map((t) => t.function.name));
        const standArgs = { nachricht_art: "antwort", frage_beantwortet: "ja", ...(schritt.stand || {}) };
        if (typeof pflicht === "string" && pflicht) return ruf(pflicht, pflicht === "stand_merken" ? standArgs : ((schritt.werkzeuge || {})[pflicht] || {}));
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", standArgs);
        for (const [name, args] of Object.entries(schritt.werkzeuge || {})) if (!gerufen.includes(name)) return ruf(name, args);
        return { text: schritt.text || "Alles klar.", chips: [], tool_calls: [], verbrauch: null, dauer: null };
      },
      // Auswahl-Lesung (08.12.2026): das Modell liest wie der Kern; die echte Lesung misst auswahl-satztest.cjs
      async nachlesen(k) { return k?.thema === "auswahl" ? (k.gegenprobe ? { wahl: k.gegenprobe } : null) : null; },
      async text() { return { text: "", chips: [], verbrauch: null }; },
    };
  };
  const namen = Object.keys(SZENEN);
  const browser = page.context().browser();
  const aus = {};
  const einer = async (name) => {
    const sz = SZENEN[name];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage(); const fehler = [];
    pg.on("pageerror", (e) => fehler.push(e.message.slice(0, 120)));
    await ctx.addInitScript(initDrehbuch);
    const weg = () => pg.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
    const ruhe = async () => { let r = 0; for (let i = 0; i < (sz.rundgang ? 900 : 600); i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 7) return true; } return false; };
    let haengt = false, pruef = null;
    try {
      await pg.goto(BASIS + "index.html?zugang=" + ARM);
      await pg.evaluate((s) => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem("__drehbuchSkript", JSON.stringify(s)); }, sz.s);
      await pg.goto(BASIS + "index.html?zugang=" + ARM + "&t=2"); await pg.waitForTimeout(1200); await weg(); await ruhe();
      await pg.evaluate((vor) => {
        const l = Kern.lauf;
        Object.assign(l.profil ||= {}, { zielId: "mallorca", monat: 3, von: "2027-03-29", bis: "2027-04-16", anreise: "2027-03-29", naechte: 18, erwachsene: 3, kinder: 1, kinderAlter: [17], personen: 4, zimmer: 1,
          typ: "hotel", artGenannt: true, verpflegung: "ai", maxPreis: 400, ausstattung: ["spa"], kriterien: [{ id: "essen", gewicht: 1 }, { id: "getraenke", gewicht: 1 }], beratung: "auswahl", vorgehen: "top3", gewichtungEgal: true,
          flug: true, flugAb: "Hamburg", anzahlVorschlaege: 2, vonPerson: { zielId: true, monat: true, naechte: true, erwachsene: true, kinder: true, typ: true, verpflegung: true, maxPreis: true, flug: true, flugAb: true }, ...vor });
        const p = l.profil, fp = Werkzeugkasten.fahrplan(p, l);
        l.letzteVorlage = ["h12", "h19"]; l.kartenReihenfolge = ["h19", "h12"]; l.partnerId = "h12"; l.gewaehlt = "h12"; l.vorlagen = 1;
        if (vor.__frisch) { l.letzteVorlage = []; l.kartenReihenfolge = null; l.partnerId = null; l.gewaehlt = null; l.vorlagen = 0; delete p.__frisch; }
        l.gesuchtMit = Werkzeugkasten.eckdatenSchluessel(p); l.gefiltertMit = Werkzeugkasten.filterSchluessel(p); l.vorgehenFuer = fp.schluessel + p.vorgehen; l.vorlageFuer = Werkzeugkasten.vorlageSchluessel(p);
        l.sammelBestaetigt = Object.fromEntries(Absicherung.punkte(p, l).map((x) => [x.feld, x.wert])); l.wuenscheGenug = true; l.preisGezaehlt = "maxPreis:400"; if (vor.__frisch) { l.vorgehenFuer = null; l.vorlageFuer = null; }
        l.gespraech.push({ role: "user", content: "hi" }, { role: "assistant", content: "Ich habe dir zwei Hotels zusammengestellt." });
        Kern.sichern();
      }, { ...(sz.vor || {}), ...(sz.frisch ? { __frisch: true } : {}) });
      if (sz.filter) await pg.evaluate((f) => sessionStorage.setItem("voyara_filter", JSON.stringify(f)), sz.filter);
      await pg.goto(BASIS + sz.auf); await pg.waitForTimeout(1300); await weg(); await ruhe();
      await pg.evaluate(() => { sessionStorage.setItem("__zaehlen", "1"); sessionStorage.setItem("__umrandet", "0"); });
      for (const schritt of sz.s) {
        if (schritt.tu) { try { await pg.evaluate((x) => { (0, eval)(x); return true; }, schritt.tu); } catch (e) { if (!/context|navig/i.test(e.message)) haengt = "Klick: " + e.message.slice(0, 90); } }
        else { try { await pg.evaluate((t) => { Kern.eingabe(t); return true; }, schritt.du); } catch { /* Seitenwechsel */ } }
        await pg.waitForTimeout(500); if (!(await ruhe())) haengt = true; await weg();
      }
      if (sz.pruef) pruef = await pg.evaluate((x) => (0, eval)(x), sz.pruef);
      await pg.waitForTimeout(400);
      const e = await pg.evaluate(() => ({ url: location.pathname + location.search, besucht: JSON.parse(sessionStorage.getItem("__besucht") || "[]"), umrandet: +(sessionStorage.getItem("__umrandet") || 0),
        name: document.getElementById("rName0")?.value || null, haken: !!document.getElementById("gTerms")?.checked, schritt: typeof Kasse !== "undefined" ? Kasse.stand()?.schritt : null,
        profil: Kern.lauf.profil, vorlage: (Kern.lauf.letzteVorlage || []).length, partnerDrin: (Kern.lauf.letzteVorlage || []).includes(Kern.lauf.partnerId),
        spanne: (() => { const x = (Kern.lauf.letzteVorlage || []).map((i) => Werkzeugkasten.reisepreis(getItemById(i), Kern.lauf.profil)?.gesamt).filter(Boolean); return x.length ? Math.max(...x) / Math.min(...x) - 1 : null; })(),
        mit: !!document.getElementById("cFlugMit")?.checked, ab: document.getElementById("cFlugAb")?.value || null, gewaehlt: Kern.lauf.gewaehlt, freigabe: Kern.freigabe(), chips: Kern.lauf.chips || [],
        ansicht: typeof Vorschlaege !== "undefined" && !!Vorschlaege.offen, flugfenster: typeof Fluege !== "undefined" && !!Fluege.offen, leiste: document.getElementById("agentAuswahlLeiste")?.hidden === false,
        seite: document.body.innerText, ereignisse: (Kern.lauf.protokoll || []).map((x) => x.ereignis + (x.id ? ":" + x.id : "")),
        chat: (Kern.lauf.verlauf || []).filter((n) => n.rolle !== "schritte").map((n) => `${n.rolle === "user" ? "DU" : "AGENT"}: ${String(n.text || "")}`).join("\n") }));
      e.pruef = pruef;
      const verstoss = sz.ok(e).filter((x) => x !== true);
      if (/undefined|\bNaN\b|\[object/.test(e.chat)) verstoss.push("undefined im Chat");
      if (haengt) verstoss.push("haengt " + (haengt === true ? "" : haengt)); if (fehler.length) verstoss.push("Skriptfehler: " + fehler[0]);
      aus[name] = { verstoss, chat: e.chat, ereignisse: e.ereignisse.slice(-25) };
    } catch (e) { aus[name] = { verstoss: ["Abbruch " + e.message.slice(0, 160)] }; }
    await ctx.close();
  };
  for (let i = 0; i < namen.length; i += 4) await Promise.all(namen.slice(i, i + 4).map(einer));
  const schlecht = namen.filter((n) => aus[n].verstoss.length);
  return JSON.stringify({ arm: ARM, gesamt: namen.length, gut: namen.length - schlecht.length, schlecht: schlecht.map((n) => ({ n, ...aus[n] }))}, null, 1);
}
