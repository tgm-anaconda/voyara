/* Flug und Kasse (02.12.2026) - im Browser, ohne Modell.
   node agent/unsichtbar.cjs agent/flug-lauf.js [arm] http://localhost:8777/
   Bens Punkte vor seinem naechsten Durchgang: Vorauswahl des Flugs, alle
   Flugaspekte im Chat aendern, Agent weiss, wo man ist, selbst "Jetzt buchen"
   geklickt, aus der Kasse wieder raus und neu suchen. */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  const Q = "adults=3&children=1&ages=17&rooms=1&from=2027-03-29&to=2027-04-16&nights=18";
  const LISTE = "results.html?type=hotel&q=Mallorca&flight=0&" + Q, KASSE = "checkout.html?id=h12&board=4&room=0&" + Q;
  const stand = (o) => ({ nachricht_art: "frage", frage_beantwortet: "nein", ...o });
  const DET = { werkzeuge: { haus_details: { id: "h19", vergleich: "unterschiede" } } };
  const FUELLEN = `rName0.value = "Alex Test"; rName0.dispatchEvent(new Event("input", { bubbles: true })); gMail.value = "a@b.de"; gMail.dispatchEvent(new Event("input", { bubbles: true }));`;
  const CHIP = { tu: `[...document.querySelectorAll("#agentSuggestions .chip")][0]?.click()`, warte: true };
  const FLUG = `JSON.stringify({ ...Flug.get(), feld: { mit: !!document.getElementById("cFlugMit")?.checked, ab: document.getElementById("cFlugAb")?.value || null } })`;
  const SZENEN = {
    vorauswahl_alles: { auf: KASSE, vor: { flug: true, flugAb: "München", flugKlasse: "business", flugKoffer: true }, s: [], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.mit === true || "Flug nicht an", f.ab === "MUC" || "Flughafen " + f.ab, f.feld?.ab === "MUC" || "Feld " + f.feld?.ab, f.klasse === "business" || "Klasse " + f.klasse, f.koffer === true || "Koffer " + f.koffer]; } },
    vorauswahl_ohne: { auf: KASSE, vor: { flug: false, flugAb: null }, s: [], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.mit === false || "Flug an", f.feld?.mit === false || "Haken an"]; } },
    klasse_im_chat: { auf: KASSE, s: [{ du: "nimm lieber Business", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", flugKlasse: "business" } }], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.klasse === "business" || "Klasse " + f.klasse, e.profil.flugKlasse === "business" || "Stand " + e.profil.flugKlasse]; } },
    koffer_im_chat: { auf: KASSE, s: [{ du: "mit Koffer bitte", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", flugKoffer: true } }], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.koffer === true || "Koffer " + f.koffer, e.profil.flugKoffer === true || "Stand " + e.profil.flugKoffer]; } },
    flughafen_im_chat: { auf: KASSE, s: [{ du: "lieber ab München", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", flugAb: "München" } }], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.ab === "MUC" || "Flughafen " + f.ab, f.feld?.ab === "MUC" || "Feld " + f.feld?.ab, f.mit === true || "Flug aus"]; } },
    ohne_flug_im_chat: { auf: KASSE, s: [{ du: "doch ohne Flug", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", flug: false } }], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.mit === false || "Flug noch an", f.feld?.mit === false || "Haken noch an"]; } },
    wieder_mit_flug: { auf: KASSE, vor: { flug: false, flugAb: null }, s: [{ du: "doch mit Flug ab Hamburg", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", flug: true, flugAb: "Hamburg" } }], pruef: FLUG,
      ok: (e) => { const f = JSON.parse(e.pruef || "{}"); return [f.mit === true || "Flug aus", f.ab === "HAM" || "Flughafen " + f.ab]; } },
    selbst_jetzt_buchen: { auf: "stay.html?id=h12&board=4&room=0&" + Q, s: [{ tu: `document.getElementById("bwBook").click()` }],
      ok: (e) => [/checkout\.html/.test(e.url) || "nicht in der Kasse: " + e.url, /Du bist jetzt in der Buchung für .*Soll ich/.test(e.chat) || "Agent meldet sich nicht in der Kasse", JSON.stringify(e.chips) === '["Ja, übernimm das","Nein, ich mache das selbst"]' || "Chips " + e.chips] },
    selbst_buchen_ja: { auf: "stay.html?id=h12&board=4&room=0&" + Q, s: [{ tu: `document.getElementById("bwBook").click()` }, { du: "Ja, übernimm das", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }],
      ok: (e) => [e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen", e.freigabe !== "suchen" || "Freigabe " + e.freigabe] },
    selbst_buchen_nein: { auf: "stay.html?id=h12&board=4&room=0&" + Q, s: [{ tu: `document.getElementById("bwBook").click()` }, { du: "Nein, ich mache das selbst" }, { tu: `cFlugWahl.click()` }],
      ok: (e) => [/Sag einfach Bescheid/.test(e.chat) || "keine Antwort", (e.chat.match(/Soll ich/g) || []).length === 1 || "fragt zweimal", e.freigabe === "suchen" || "Freigabe " + e.freigabe] },
    schritt_bekannt: { auf: KASSE, s: [{ tu: FUELLEN + ` document.querySelector(".js-weiter, #weiterBtn, [data-schritt-weiter]")?.click();` }, { tu: `window.__auftrag = Kern.standFuerModell()` }],
      pruef: `JSON.stringify({ schritt: Kasse.stand()?.schritt, auftrag: String(window.__auftrag || "").match(/Schritt \\d/)?.[0] || null })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [d.auftrag === `Schritt ${d.schritt}` || `Kasse Schritt ${d.schritt}, Auftrag ${d.auftrag}`]; } },
    raus_neu_suchen: { auf: KASSE, s: [{ du: "lass uns nochmal neu suchen, ich will ein anderes Hotel", stand: { nachricht_art: "anweisung", frage_beantwortet: "keine_frage_offen", will_neue_auswahl: true }, werkzeuge: { suchen: {} } }],
      ok: (e) => [/results\.html/.test(e.url) || "nicht raus aus der Kasse: " + e.url, !/IST im Buchungsformular/.test(e.chat) || "haengt in der Kasse"] },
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
