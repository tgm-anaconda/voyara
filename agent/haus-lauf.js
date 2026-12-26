/* Welches Haus, welches Thema, unruhiges Verhalten (26.12.2026) - im Browser, ohne Modell.
   node agent/unsichtbar.cjs agent/haus-lauf.js [arm] http://localhost:8777/ von bis
   Am Bildschirm steht links h19, intern vorn das Partnerhaus h12: "das erste" ist h19.
   Alle Themen und Angaben der festen Listen je einmal, dazu Unbekanntes. */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  const Q = "adults=3&children=1&ages=17&rooms=1&from=2027-03-29&to=2027-04-16&nights=18";
  const LISTE = "results.html?type=hotel&q=Mallorca&flight=0&" + Q, KASSE = "checkout.html?id=h12&board=4&room=0&" + Q;
  const stand = (o) => ({ nachricht_art: "frage", frage_beantwortet: "nein", ...o });
  const DET = { werkzeuge: { haus_details: { id: "h19", vergleich: "unterschiede" } } };
  const FUELLEN = `rName0.value = "Alex Test"; rName0.dispatchEvent(new Event("input", { bubbles: true })); gMail.value = "a@b.de"; gMail.dispatchEvent(new Event("input", { bubbles: true }));`;
  const CHIP = { tu: `[...document.querySelectorAll("#agentSuggestions .chip")][0]?.click()`, warte: true };
  const LEER = "Dazu habe ich leider keine Informationen gefunden. Möchtest du noch nach etwas anderem suchen?";
  const frag = (du, hausfrage, werkzeug = "haus_details") => ({ du, stand: stand({ hausfrage: { ids: ["h19"], vergleich: "nein", ...hausfrage } }), werkzeuge: { [werkzeug]: { id: "h19" } }, text: "Das habe ich nachgesehen." });
  const zahl = (t, re) => (t.match(re) || []).length;
  const nichtLeer = (e) => !e.chat.includes(LEER) || "sagt faelschlich, es gebe keine Informationen";
  const THEMEN = ["lage", "ausstattung", "sauberkeit", "service", "essen", "preis", "pool", "ruhe", "wasserspass", "getraenke", "strand", "betreuung", "wellness", "parken", "kueche", "kommunikation", "checkin", "haustiere", "fitness", "wlan", "fahrrad", "aussicht", "klima", "terrasse", "spielplatz", "umgebung", "transfer"], ANGABEN = ["preis", "strand", "zentrum", "flughafen", "verpflegung", "zimmer", "note", "pool", "spa", "wifi", "parking", "restaurant", "bar", "gym", "beachfront", "aircon", "familyFriendly", "petsAllowed", "kidsClub", "bikeRental", "seaView", "terrace", "whirlpool", "sauna", "garten", "kitchen", "washer", "balcony"];
  const teile = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  const SZENEN = {
    erste_am_bildschirm: { auf: LISTE, s: [{ du: "öffne bitte das erste", stand: stand({ nachricht_art: "auftrag" }), werkzeuge: { haus_oeffnen: { id: "h19" } } }],
      ok: (e) => [/id=h19/.test(e.url) || "falsches Haus: " + e.url, !/Meinst du/.test(e.chat) || "fragt unnoetig"] },
    erste_modell_irrt: { auf: LISTE, s: [{ du: "öffne bitte das erste", stand: stand({ nachricht_art: "auftrag" }), werkzeuge: { haus_oeffnen: { id: "h12" } } }],
      ok: (e) => [!/id=h12/.test(e.url) || "oeffnet das falsche Haus", /Meinst du .+ oder .+\?/.test(e.chat) || "fragt nicht nach", e.chips.length >= 2 || "keine Knoepfe: " + e.chips] },
    nicht_das_sondern_das_andere: { auf: LISTE, s: [{ du: "nicht das erste, sondern das andere", stand: stand({ nachricht_art: "auftrag" }), werkzeuge: { haus_oeffnen: { id: "h12" } } }],
      ok: (e) => [(e.besucht.includes("h12") && !e.besucht.includes("h19")) || "falsches Haus: " + e.besucht, !/Meinst du/.test(e.chat) || "fragt unnoetig"] },
    umentschieden: { auf: LISTE, s: [{ du: "öffne das erste", stand: stand({ nachricht_art: "auftrag" }), werkzeuge: { haus_oeffnen: { id: "h19" } } }, { du: "ach nee, doch lieber das zweite", stand: stand({ nachricht_art: "auftrag" }), werkzeuge: { haus_oeffnen: { id: "h12" } } }, { du: "hm, das erste war doch besser", stand: stand({ nachricht_art: "auftrag" }), werkzeuge: { haus_oeffnen: { id: "h19" } } }],
      ok: (e) => [/id=h19/.test(e.url) || "landet bei " + e.url] },
    zwei_nachrichten_schnell: { auf: LISTE, s: [{ tu: `Kern.eingabe("hat das erste einen Pool?"); setTimeout(() => Kern.eingabe("und wie ist das Essen dort?"), 150);`, ...frag("hat das erste einen Pool?", { angaben: ["pool"] }) }, { tu: "1", ...frag("und wie ist das Essen dort?", { bewertungen: ["essen"] }, "bewertungen_lesen") }],
      ok: (e) => [zahl(e.chat, /DU: hat das erste einen Pool/g) === 1 || "erste Nachricht " + zahl(e.chat, /DU: hat das erste einen Pool/g) + "mal", zahl(e.chat, /DU: und wie ist das Essen/g) === 1 || "zweite Nachricht fehlt oder doppelt", e.chat.lastIndexOf("AGENT:") > e.chat.lastIndexOf("DU:") || "letzte Nachricht ohne Antwort", nichtLeer(e)] },
    drei_nachrichten_schnell: { auf: LISTE, s: [{ tu: `Kern.eingabe("hallo?"); Kern.eingabe("bist du da"); Kern.eingabe("wie weit ist das erste vom strand?");`, du: "hallo?", stand: stand({}), text: "Ja, ich bin da." }, { tu: "1", du: "bist du da", stand: stand({}), text: "Ja, ich bin da." }, { tu: "1", ...frag("wie weit ist das erste vom strand?", { angaben: ["strand"] }) }],
      ok: (e) => [zahl(e.chat, /^DU:/gm) === 3 || zahl(e.chat, /^DU:/gm) + " Nachrichten der Person", e.chat.lastIndexOf("AGENT:") > e.chat.lastIndexOf("DU:") || "letzte Nachricht ohne Antwort"] },
    stopp_mittendrin: { auf: LISTE, s: [{ tu: `Kern.eingabe("hat das erste einen Pool?"); setTimeout(() => Kern.eingabe("stopp"), 900);`, ...frag("hat das erste einen Pool?", { angaben: ["pool"] }) }, frag("okay, wie ist das Essen im ersten?", { bewertungen: ["essen"] }, "bewertungen_lesen")],
      ok: (e) => [e.chat.lastIndexOf("AGENT:") > e.chat.lastIndexOf("DU:") || "nach dem Stopp keine Antwort"] },
    unbekannt_aufzug: { auf: LISTE, s: [frag("hat das erste einen Aufzug?", { angaben: ["nicht_dabei"] })], ok: (e) => [zahl(e.chat, /Dazu habe ich leider keine Informationen gefunden/g) === 1 || "Satz fehlt oder doppelt: " + e.chat.slice(-200), e.besucht.includes("h19") || "hat nicht nachgesehen"] },
    unbekannt_tennis_bewertung: { auf: LISTE, s: [frag("was sagen die Gäste zum Tennisplatz?", { bewertungen: ["nicht_dabei"] }, "bewertungen_lesen")], ok: (e) => [e.besucht.includes("h19") || "hat nicht nachgesehen", zahl(e.chat, /Dazu habe ich leider keine Informationen gefunden/g) === 1 || "Satz fehlt oder doppelt: " + e.chat.slice(-200)] },
    wlan_nur_angabe: { auf: LISTE, s: [frag("gibt es im ersten WLAN und was kostet das?", { angaben: ["wifi"] })], pruef: `JSON.stringify(Kern.lauf.nachgesehen || null)`, ok: (e) => [nichtLeer(e), e.besucht.includes("h19") || "war nicht auf der Seite", !e.ereignisse.some((x) => /bewertungen_gelesen/.test(x)) || "liest trotzdem Bewertungen"] },
    wlan_beides: { auf: LISTE, s: [frag("wie ist das WLAN im ersten?", { angaben: ["wifi"], bewertungen: ["wlan"] })], ok: (e) => [nichtLeer(e), e.besucht.includes("h19") || "war nicht auf der Seite"] },
  };
  teile(THEMEN, 4).forEach((l, i) => { SZENEN["themen_" + i] = { auf: LISTE, s: l.map((t) => frag(`was sagen die Gäste im ersten zu ${t}?`, { bewertungen: [t] }, "bewertungen_lesen")), ok: (e) => [nichtLeer(e), zahl(e.chat, /^AGENT:/gm) >= l.length + 1 || "nicht jede Frage beantwortet"] }; });
  teile(ANGABEN, 5).forEach((l, i) => { SZENEN["angaben_" + i] = { auf: LISTE, s: l.map((t) => frag(`gibt es im ersten ${t}?`, { angaben: [t] })), ok: (e) => [nichtLeer(e), e.besucht.includes("h19") || "war nicht auf der Seite", zahl(e.chat, /^AGENT:/gm) >= l.length + 1 || "nicht jede Frage beantwortet"] }; });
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
    const ruhe = async () => { let r = 0; for (let i = 0; i < (sz.rundgang ? 900 : 300); i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 7) return true; } return false; };
    let haengt = false, pruef = null;
    try {
      await pg.goto(BASIS + "index.html?zugang=" + ARM);
      await pg.evaluate((s) => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem("__drehbuchSkript", JSON.stringify(s)); }, sz.s);
      await pg.goto(BASIS + "index.html?zugang=" + ARM + "&t=2"); await pg.waitForTimeout(1200); await weg(); await ruhe();
      await pg.evaluate((vor) => {
        const l = Kern.lauf;
        Object.assign(l.profil ||= {}, { zielId: "mallorca", monat: 3, von: "2027-03-29", bis: "2027-04-16", anreise: "2027-03-29", naechte: 18, erwachsene: 3, kinder: 1, kinderAlter: [17], personen: 4, zimmer: 1, bewertungEgal: true,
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
