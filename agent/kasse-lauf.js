/* Kasse, Vergleich, Uebernahme (25.11.2026) - im Browser, ohne Modell.
   node agent/unsichtbar.cjs agent/kasse-lauf.js [arm] http://localhost:8777/ von bis
   Aus Bens Durchgang: nachsehen statt behaupten, zurueck an dieselbe Stelle,
   Flug aus dem Gespraech, Angebot beim Flugfenster, "such einen Flug fuer mich". */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  const Q = "adults=3&children=1&ages=17&rooms=1&from=2027-03-29&to=2027-04-16&nights=18";
  const LISTE = "results.html?type=hotel&q=Mallorca&flight=0&" + Q, KASSE = "checkout.html?id=h12&board=4&room=0&" + Q;
  const stand = (o) => ({ nachricht_art: "frage", frage_beantwortet: "nein", ...o });
  const DET = { werkzeuge: { haus_details: { id: "h19", vergleich: "unterschiede" } } };
  const FUELLEN = `rName0.value = "Alex Test"; rName0.dispatchEvent(new Event("input", { bubbles: true })); gMail.value = "a@b.de"; gMail.dispatchEvent(new Event("input", { bubbles: true }));`;
  const FLUGSTAND = `JSON.stringify((() => { const k = Fluege.daten?.kandidaten || [], f = Fluege.daten?.filter || {}, pr = [...k].map((x) => x.preis); return { n: k.length, zeit: f.zeit || null, stopps: f.stopps, ab: k[0]?.flug.fromCode, erster: pr[0], max: Math.max(...pr), gewaehlt: !!Kern.lauf.profil.flugId,
    falsch: k.filter((x) => (f.zeit && !f.zeit.split(",").includes(x.flug.zeitfenster)) || (f.stopps === "umstieg" && !x.flug.stops) || (f.stopps === "direkt" && x.flug.stops)).length }; })())`;
  const MERKE = `sessionStorage.setItem("__start", Flug.get().flugId || "");`;
  // Das Modell wiederholt nach der Wahl die alten Flugfelder, wie im echten Lauf
  const ECHO = `{ const D = window.__voyaraDrehbuch, alt = D.agent.bind(D); D.agent = async (n, w, st, pf) => { const r = await alt(n, w, st, pf), t = [...n].reverse().find((x) => x.role === "user")?.content || ""; for (const c of r.tool_calls || []) if (c.function.name === "stand_merken" && /^Ich nehme den Flug/.test(t)) c.function.arguments = JSON.stringify({ ...JSON.parse(c.function.arguments), flugStopps: "umstieg", flugAb: "Hamburg", flugSuche: "guenstigste" }); return r; }; }`;
  const GENOMMEN = `JSON.stringify((() => { const id = Flug.get().flugId, f = FLIGHTS.find((x) => x.id === id), p = Kern.lauf.profil, art = Flug.optionen("mallorca").filter((x) => !!x.stops === !!f?.stops && x.fromCode === f?.fromCode), preis = (x) => Flug.preisProPerson(x, p.flugKlasse || null, p.flugKoffer ?? null); return { id, stops: f?.stops, neu: id !== sessionStorage.getItem("__start"), preis: f && preis(f), min: Math.min(...art.map(preis)), billigster: !!f && preis(f) === Math.min(...art.map(preis)) }; })())`;
  const gebucht = (e) => [!e.flugfenster || "Fenster noch offen", !e.besucht.length || "Hausseite besucht", e.ereignisse.some((x) => /^flug_gewaehlt/.test(x)) || "kein Flug gewaehlt", e.ereignisse.some((x) => /kasse_uebernommen|kasse_zusage_gefragt/.test(x)) || "Buchung nicht fortgesetzt"];
  const MAERZ = { tu: `Object.assign(Kern.lauf.profil, { monat: 3, anreise: "2027-03-10", von: "2027-03-10", bis: "2027-03-17", naechte: 7, vonPerson: { monat: true, anreise: true, naechte: true } })` };
  const TAGE = `[Kern.lauf.profil.monat, Kern.lauf.profil.von, Kern.lauf.profil.bis].join(" ")`;
  const BEIDE = [{ was: "flughafen", art: "ersetzen", werte: ["Düsseldorf", "Köln"] }];
  const ABSTAND = `JSON.stringify((() => { const k = Fluege.daten?.kandidaten || [], id = Flug.get().flugId, f = FLIGHTS.find((x) => x.id === id), p = Kern.lauf.profil, preis = (x) => Flug.preisProPerson(x, p.flugKlasse || null, p.flugKoffer ?? null), alle = Flug.optionen("mallorca").filter((x) => ["DUS", "CGN"].includes(x.fromCode) && !x.stops).map(preis);   // die Liste beginnt mit Direktfluegen (30.12.2026)
    return { orte: [...document.querySelectorAll('[data-flugfilter="ort"]')].map((x) => ({ code: x.value, an: x.checked, preis: x.closest("label").querySelector(".count").textContent.trim() })), liste: [...new Set(k.map((x) => x.flug.fromCode))].sort(), sortiert: k.every((x, i) => !i || k[i - 1].preis <= x.preis), id, von: f?.fromCode, preis: f && preis(f), minBeide: alle.length ? Math.min(...alle) : null, geklickt: window.name || null }; })())`;
  const CHIP = { tu: `[...document.querySelectorAll("#agentSuggestions .chip")][0]?.click()`, warte: true };
  // Genau eine Tabelle mit n Haeusern
  const tab = (e, n) => (e.tab.length === 1 && e.tab[0].t.kopf.length === n + 1) || "Tabelle: " + e.tab.map((x) => x.t.kopf.length - 1);
  const zeile = (e, k) => { const z = e.tab[0]?.t.zeilen.find((x) => x[0] === k); return z ? z.slice(1).join(" | ") : null; };
  const SZENEN = {
    vergleich_aus_der_kasse: { auf: KASSE, s: [{ tu: FUELLEN }, { du: "Worin unterscheiden sie sich?", stand: stand(), ...DET }],
      ok: (e) => [/checkout\.html\?id=h12/.test(e.url) || "nicht zurueck: " + e.url, !e.besucht.length || "besucht " + JSON.stringify(e.besucht), tab(e, 2), e.name === "Alex Test" || "Eingabe weg: " + e.name, /* Haken zum Studienhinweis entfallen (08.12.2026) */
        !!zeile(e, "Strand") || "Strand fehlt", !!zeile(e, "Gästenote") || "Note fehlt", /Gesamt/.test(JSON.stringify(e.tab)) || "Preis fehlt", !/genauer ansehen/.test(JSON.stringify(e.tab)) || "fragt in der Kasse nach dem Ansehen",
        e.gewaehlt === "h12" || "gewaehlt " + e.gewaehlt, !e.ereignisse.includes("selbst_geoeffnet:h19") || "gilt als selbst geoeffnet", e.mit && e.ab === "HAM" || "Flug " + e.mit + e.ab] },
    vergleich_schritt_2: { auf: KASSE, s: [{ tu: `for (const x of document.querySelectorAll("[data-r]")) { x.value = "A B"; x.dispatchEvent(new Event("input", { bubbles: true })); } cAnkunft.value = "15:00"; cAnkunft.dispatchEvent(new Event("change", { bubbles: true })); cFlugMit.click(); guestForm.requestSubmit();` }, { du: "Was ist der Unterschied?", stand: stand(), ...DET }],
      ok: (e) => [/checkout\.html\?id=h12/.test(e.url) || "nicht zurueck", e.schritt === 2 || "Schritt " + e.schritt, tab(e, 2)] },
    vergleich_aus_der_liste: { auf: LISTE, s: [{ du: "Vergleich mir die beiden mal", stand: stand({ nachricht_art: "anweisung" }), ...DET }],
      ok: (e) => [/results\.html/.test(e.url) || "nicht zurueck: " + e.url, !e.besucht.length || "besucht " + e.besucht, tab(e, 2), /genauer ansehen/.test(JSON.stringify(e.tab)) || "Frage fehlt"] },
    vergleich_mit_ansicht: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeNochmal("test")` }, { du: "worin unterscheiden die sich", stand: stand(), ...DET }],
      ok: (e) => [!e.besucht.length || "besucht " + e.besucht, tab(e, 2)] },
    /* Toms Lauf (24.12.2026): Die Vorschlaege bleiben offen, wenn er sie im Chat vergleicht oder eine
       Frage zu ihnen beantwortet; Nachfragen zu Bewertungen lesen zwei lobende und einen kritischen Satz. */
    tabelle_ansicht_bleibt: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeNochmal("test")` }, { du: "vergleiche die beiden mal bitte für mich und gib mir das im chat", stand: stand({ nachricht_art: "anweisung" }), werkzeuge: { haeuser_vergleichen: {} } }],
      ok: (e) => [e.ansicht || "Vorschlaege zu", e.ereignisse.includes("vergleich_tabelle") || "keine Tabelle", !e.ereignisse.includes("vorschlagsansicht_zu") || "Vorschlaege zwischendurch geschlossen"] },
    wlan_der_vorschlaege: { auf: LISTE, s: [{ tu: `/* ohne feste Noten: keine Zahl, kein "undefined" */ Teilnoten.aktiv = null; sessionStorage.removeItem(Teilnoten.SCHLUESSEL); Kern.vorschlaegeNochmal("test"); window.__voyaraDrehbuch.nachlesen = async (k) => (k?.thema === "auswahl" ? { wahl: (k.optionen || []).length } : null)` }, { du: "und wie ist das wlan bei beiden so?", stand: stand(), werkzeuge: { faq_nachschlagen: {} }, text: "Beim WLAN liegen beide ähnlich." }],
      pruef: `JSON.stringify(JSON.parse([...Kern.lauf.gespraech].reverse().find((n) => n.role === "tool" && /frageZuDenVorschlaegen/.test(n.content))?.content || "{}").jeHaus || [])`,
      ok: (e) => { const d = JSON.parse(e.pruef || "[]"); return [d.length === 2 || "nicht je Haus beantwortet: " + e.pruef, d.every((h) => h.themen?.[0]?.thema === "WLAN") || "anderes Thema", e.ansicht || "Vorschlaege zu", !e.ereignisse.includes("vorschlagsansicht_zu") || "Vorschlaege zwischendurch geschlossen", /results/.test(e.url) || "ins FAQ gefahren"]; } },
    faq_bleibt_faq: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeNochmal("test"); window.__voyaraDrehbuch.nachlesen = async (k) => (k?.thema === "auswahl" ? { wahl: 1 } : null)` }, { du: "Ist WLAN bei Voyara immer inklusive?", stand: stand(), werkzeuge: { faq_nachschlagen: {} }, text: "Ja, meistens." }],
      ok: (e) => [e.ereignisse.some((x) => /^faq_treffer$/.test(x)) || "FAQ nicht beantwortet", !e.ereignisse.includes("frage_zu_vorschlaegen") || "als Hausfrage gelesen"] },
    nachfrage_bewertungen: { auf: "stay.html?id=h19&board=ai&" + Q, s: [{ du: "Was sagen die Gäste zum Essen?", stand: stand(), werkzeuge: { bewertungen_lesen: { id: "h19", aspekt: "Essen" } }, text: "Beim Essen loben viele die Auswahl." }],
      pruef: `JSON.stringify((JSON.parse([...Kern.lauf.gespraech].reverse().find((n) => n.role === "tool" && /"stimmen"/.test(n.content))?.content || "{}").stimmen || []).map((x) => x.tendenz || "-"))`,
      ok: (e) => { const d = JSON.parse(e.pruef || "[]"); return [d.filter((x) => x === "lobend").length === 2 || "Lob: " + e.pruef, d.filter((x) => x === "kritisch").length === 1 || "Kritik: " + e.pruef]; } },
    vergleich_von_der_hausseite: { auf: "stay.html?id=h19&board=ai&" + Q, s: [{ du: "Wo ist der Unterschied zwischen den beiden?", stand: stand(), ...DET }],
      ok: (e) => [/stay\.html\?id=h19/.test(e.url) || "nicht zurueck: " + e.url, !e.besucht.length || "besucht " + e.besucht, tab(e, 2), e.gewaehlt === "h19" || "gewaehlt " + e.gewaehlt] },
    gezielter_vergleich: { auf: KASSE, s: [{ du: "Was ist der Unterschied beim Strand?", stand: stand(), werkzeuge: { haus_details: { id: "h19", vergleich: "unterschiede", angaben: ["strand"] } }, text: "Migjorn liegt 150 m vom Strand, Refugi 7,5 km." }],
      ok: (e) => [e.besucht.length === 2 || "besucht " + e.besucht, !e.tab.length || "Tabelle trotz gezielter Frage", /150 m/.test(e.chat) || "keine Antwort", /checkout/.test(e.url) || "nicht zurueck", e.umrandet === 2 || "umrandet " + e.umrandet, !e.zeigerRaus || "Zeiger ausserhalb: " + e.zeigerRaus] },
    einzelfrage: { auf: KASSE, s: [{ du: "Hat Hotel Migjorn Beach einen Pool?", stand: stand(), werkzeuge: { haus_details: { id: "h19", ids: ["h19"], angaben: ["pool"] } }, text: "Ja, es hat einen Pool." }],
      ok: (e) => [JSON.stringify(e.besucht) === '["h19"]' || "besucht " + JSON.stringify(e.besucht), /hat einen Pool/.test(e.chat) || "keine Antwort", /checkout/.test(e.url) || "nicht zurueck", e.gewaehlt === "h12" || "gewaehlt " + e.gewaehlt, e.umrandet >= 1 && e.umrandet <= 2 || "umrandet " + e.umrandet] },
    flugfenster_offen: { auf: KASSE, s: [{ tu: `Kern.lauf.flugUebernahme = "x"; cFlugWahl.click()` }, { du: "Worin unterscheiden sie sich?", stand: stand(), ...DET, text: "Aus meinem Rundgang: eins liegt am Strand." }],
      ok: (e) => [e.flugfenster || "Flugfenster zu", e.besucht.length === 0 || "weggegangen", tab(e, 2)] },
    /* Ohne Flugempfehlung (16.12.2026, STELLSCHRAUBEN.flugEmpfehlung = false):
       Der guenstigste Direktflug ist vorausgewaehlt, das Fenster oeffnet ohne
       Frage des Agenten, er hilft nur auf Nachfrage. Die Szenen fuer den
       alten Ablauf stehen unten in ALT_MIT_FLUGEMPFEHLUNG. */
    flug_vorausgewaehlt: { auf: KASSE, s: [],
      pruef: `JSON.stringify((() => { const st = Flug.get(), v = Flug.vorauswahl("mallorca"), alle = Flug.optionen("mallorca"); return { id: st.flugId, vor: v && v.id, stops: v && v.stops, direktGuenstigst: alle.filter((f) => !f.stops)[0]?.id, text: /Vorausgewählt: der günstigste Direktflug/.test(document.getElementById("checkoutMain").innerText), gewaehlt: !!Kasse.stand()?.flugGewaehlt }; })())`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [d.id && d.id === d.vor || "nicht vorausgewaehlt: " + e.pruef, d.stops === 0 || "kein Direktflug", d.vor === d.direktGuenstigst || "nicht der guenstigste Direktflug", d.text || "Hinweis fehlt", d.gewaehlt || "Kasse: nicht gewaehlt", e.ereignisse.some((x) => /^flug_vorausgewaehlt/.test(x)) || "nicht protokolliert", !/Flug noch nicht|Noch kein Flug/.test(e.seite) || "steht als nicht gewaehlt"]; } },
    flugfenster_ohne_frage: { auf: KASSE, s: [{ tu: `cFlugWahl.click()` }, { tu: `Fluege.schliessen(); cFlugWahl.click()` }],
      pruef: `JSON.stringify({ partner: document.querySelectorAll("#flugSchirm .ist-partner, #flugSchirm .vorschlag-banner").length, karten: document.querySelectorAll("#flugSchirm .flug-karte").length })`,
      ok: (e) => [!/Soll ich den Flug/.test(e.chat) || "fragt nach dem Flug", e.flugfenster || "Fenster zu", e.freigabe === "suchen" || "Freigabe " + e.freigabe, e.pruef === '{"partner":0,"karten":0}' || "Etikett oder Karten: " + e.pruef] },
    uebernahme_ohne_flugfragen: { auf: KASSE, s: [{ du: "mach du das", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }],
      pruef: `JSON.stringify({ id: Flug.get().flugId, vor: Flug.vorauswahl("mallorca")?.id })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen", !e.ereignisse.some((x) => /^flug_(frage|anzahl_gefragt|verglichen)|favorit_genannt/.test(x)) || "fragt oder empfiehlt Fluege", d.id === d.vor || "Flug " + e.pruef, e.ereignisse.some((x) => /^flug_uebernommen/.test(x)) || "Vorauswahl nicht uebernommen", !e.flugfenster || "Fenster offen", !/Tageszeit|Umstieg|Welche Klasse/.test(e.chat.replace(/Mit Umstieg ginge es günstiger, ab [\d.]+ €\./, "")) || "Flugfrage im Chat", !e.ereignisse.some((x) => /abschluss_ja|gebucht/.test(x)) || "hat abgeschlossen"]; } },
    submit_ohne_frage: { auf: KASSE, s: [{ tu: `for (const x of document.querySelectorAll("[data-r]")) { x.value = "A B"; x.dispatchEvent(new Event("input", { bubbles: true })); } cAnkunft.value = "15:00"; cAnkunft.dispatchEvent(new Event("change", { bubbles: true })); guestForm.requestSubmit();` }],
      ok: (e) => [!/Soll ich den Flug/.test(e.chat) || "fragt nach dem Flug", !e.flugfenster || "Fenster offen", e.schritt === 2 || "Schritt " + e.schritt] },
    auftrag_flug: { auf: KASSE, s: [{ du: "such einen flug für mich", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }],
      ok: (e) => [e.freigabe === "vorbereiten" || "Freigabe " + e.freigabe, e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen", !/erst in der Kasse/.test(e.chat) || "vertroestet"] },
    auftrag_mach_du: { auf: KASSE, s: [{ du: "mach du das", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }], ok: (e) => [e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen"] },
    kein_auftrag: { auf: KASSE, s: [{ du: "ich suche mir den flug selbst", stand: stand(), text: "Gern." }, { du: "warum ist der Flug so teuer?", stand: stand(), text: "Weil." }, { du: "ich buche das jetzt nicht", stand: stand(), text: "Okay." }],
      ok: (e) => [e.freigabe === "suchen" || "Freigabe " + e.freigabe, !e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "faelschlich uebernommen"] },
    flug_nein_im_gespraech: { auf: KASSE, vor: { flug: false, flugAb: null }, s: [], ok: (e) => [!e.mit || "Flug angehakt"] },
    kein_link_im_chat: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeMerken()` }], ok: (e) => [!/Die Vorschläge ansehen/.test(e.seite) || "Link noch da", e.leiste || "Leiste fehlt"] },
    region_dazu: { auf: LISTE, vor: { anzahlVorschlaege: null, ausstattung: [], flug: false, flugAb: null, maxPreis: null, preisEgal: true, verpflegung: "fruehstueck" }, frisch: true, s: [{ du: "Nein, das war's", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { du: "Lieber mehr vergleichen", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { du: "Region dazunehmen", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { tu: `[...document.querySelectorAll("#agentSuggestions .chip")].find((x) => / dazu$/.test(x.textContent)).click()` }], rundgang: true,
      ok: (e) => [/passt das/.test(e.chat) || "fragt nicht nach der Anzahl", /Möchtest du davon welche in deine Auswahl aufnehmen/.test(e.chat) || "keine Regionsfrage", e.profil.zieleAuswahl?.length === 2 && ["kreta", "algarve", "sardinien", "teneriffa", "krabi", "kapstadt", "barcelona", "lissabon", "ostsee"].includes(e.profil.zieleAuswahl[1]) || "Ziele " + JSON.stringify(e.profil.zieleAuswahl), !/markiere, was ich/.test(e.chat.split("dazu\nAGENT")[1] || "") || "Sammelfrage nach dem Klick", !e.ereignisse.slice(0, e.ereignisse.indexOf("region_vor_rundgang")).includes("rundgang_start") || "Rundgang vor der Regionsfrage", (e.chat.match(/passt das/g) || []).length === 2 || "zweite Anzahlfrage fehlt: " + (e.chat.match(/passt das/g) || []).length] },
    sechs_verlangt: { auf: LISTE, vor: { anzahlVorschlaege: 6, ausstattung: [], flug: false, flugAb: null, maxPreis: null, preisEgal: true, verpflegung: "fruehstueck" }, frisch: true, s: [{ du: "Nein, das war's", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { tu: `[...document.querySelectorAll("#agentSuggestions .chip")].find((x) => /zeigen$/.test(x.textContent)).click()` }], rundgang: true,
      ok: (e) => [/Preislich passen gerade \d Hotels gut zusammen/.test(e.chat) || "sagt es nicht", e.profil.anzahlVorschlaege < 6 || "bleibt 6", e.vorlage === e.profil.anzahlVorschlaege || "vorgelegt " + e.vorlage + " statt " + e.profil.anzahlVorschlaege, e.spanne <= 0.106 || "Spanne " + e.spanne, e.partnerDrin || "Partner nicht dabei", !/liegen sie allerdings auseinander/.test(e.chat) || "sagt auseinander"] },
    zwei_genannte: { auf: LISTE, s: [{ du: "Vergleich mal Refugi de Muntanya mit Hotel Sa Talaia", stand: stand({ nachricht_art: "anweisung" }), werkzeuge: { haus_details: { id: "h12", ids: ["h12", "h22"], vergleich: "unterschiede" } } }],
      ok: (e) => [!e.besucht.length || "besucht " + e.besucht, tab(e, 2), /Sa Talaia/.test(JSON.stringify(e.tab)) || "Sa Talaia fehlt", /results/.test(e.url) || "nicht zurueck"] },
    /* Toms Lauf 28.12.2026: das Modell verteilt "Haus 1 und 2" auf id und ids, nennt nur eines oder nimmt "nein" im einen Feld */
    vergleich_verteilt: { auf: LISTE, s: [{ du: "vergleiche haus 1 und 2", stand: stand({ hausfrage: { ids: ["h19"], vergleich: "nein" } }), werkzeuge: { haus_details: { id: "h12", vergleich: "unterschiede" } } }], ok: (e) => [!e.besucht.length || "besucht " + e.besucht, tab(e, 2)] },
    vergleich_drei: { auf: LISTE, s: [{ du: "vergleiche mal h19, h12 und Hotel Sa Talaia", stand: stand({ hausfrage: { ids: ["h19", "h12", "h22"], vergleich: "unterschiede" } }), werkzeuge: { haus_details: { id: "h19" } } }], ok: (e) => [!e.besucht.length || "besucht " + e.besucht, tab(e, 3)] },
    vergleich_zentrum: { auf: LISTE, s: [{ du: "welches liegt näher am Zentrum?", stand: stand({ hausfrage: { ids: ["h19", "h12"], vergleich: "unterschiede", angaben: ["zentrum"] } }), werkzeuge: { haus_details: { id: "h19" } }, text: "Am nächsten liegt das erste mit 700 m." }], ok: (e) => [e.besucht.length === 2 || "besucht " + e.besucht, !e.tab.length || "Tabelle trotz gezielter Frage", e.umrandet === 2 || "umrandet " + e.umrandet, /results/.test(e.url) || "nicht zurueck"] },
    vergleich_zentrum_tabelle: { auf: LISTE, s: [{ du: "mach mir eine Tabelle mit der Entfernung zum Zentrum", stand: stand({ hausfrage: { ids: ["h19", "h12"], vergleich: "tabelle", angaben: ["zentrum"] } }), werkzeuge: { haus_details: { id: "h19" } } }], ok: (e) => [!e.besucht.length || "besucht " + e.besucht, tab(e, 2), !!zeile(e, "Zentrum") || "Zentrum fehlt"] },
    folge_der_karten: { auf: LISTE, s: [{ du: "warum steht das erste ganz oben?", stand: stand({ hausfrage: { ids: ["h19"], vergleich: "nein", angaben: ["preis"] } }), text: "Das steht oben, weil es am besten zu dir passt." }],
      ok: (e) => [!e.besucht.length || "besucht " + e.besucht, /Die Reihenfolge der Karten ist zufällig\. Alle passen zu deinen Vorgaben\./.test(e.chat) || "Zufall fehlt", !/am besten zu dir/.test(e.chat) || "erfundener Grund bleibt"] },
    first_class: { auf: KASSE, s: [{ du: "ich will First Class fliegen", stand: { nachricht_art: "anweisung", flugKlasse: "business" } }], ok: (e) => [(e.chat.match(/First Class gibt es auf Voyara nicht, ich nehme Business\./g) || []).length === 1 || "Satz fehlt oder doppelt", e.profil.flugKlasse === "business" || "Klasse " + e.profil.flugKlasse] },
    vergleich_verdreht: { auf: LISTE, s: [{ du: "welches ist am nächsten am Flughafen?", stand: stand({ hausfrage: { ids: ["h19", "h12"], vergleich: "nein", angaben: ["flughafen"] } }), werkzeuge: { haus_details: { id: "h19", angaben: ["flughafen"] } }, text: "Hotel Migjorn Beach ist 47 Kilometer vom Flughafen entfernt, das ist näher als das andere Hotel, das 36 Kilometer entfernt ist." }],
      ok: (e) => [e.besucht.length === 2 || "besucht " + e.besucht, /Am nächsten am Flughafen liegt Refugi de Muntanya \(36 km\), danach Hotel Migjorn Beach \(47 km\)/.test(e.chat) || "falsche Reihenfolge bleibt", !/das ist näher als/.test(e.chat) || "falscher Satz steht noch da", !/deinen Ort/.test(e.chat) || "Abflughafen verwechselt", e.ereignisse.includes("text_erinnert") || "nicht erinnert"] },
    vergleich_nur_zwei_von_dreien: { auf: LISTE, s: [{ du: "liegt h19 oder Sa Talaia näher am Strand?", stand: stand({ hausfrage: { ids: ["h19"], vergleich: "nein" } }), werkzeuge: { haus_details: { id: "h22", vergleich: "unterschiede", angaben: ["strand"] } } }], ok: (e) => [e.besucht.length === 2 && !e.besucht.includes("h12") || "besucht " + e.besucht, e.umrandet === 2 || "umrandet " + e.umrandet] },
    karte_nur_ansehen: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeNochmal("test")` }, { tu: `document.querySelector(".vorschlag-karte .vorschlag-bild").click(); document.querySelector(".vorschlag-karte h3, .vorschlag-karte strong")?.click();` }], ok: (e) => [/results/.test(e.url) || "Karte oeffnet das Haus", e.ansicht || "Ansicht zu"] },
    karte_ansehen_knopf: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeNochmal("test")` }, { tu: `document.querySelector('[data-ansehen="h19"]').click()` }], ok: (e) => [/stay\.html\?id=h19/.test(e.url) || "Ansehen oeffnet nicht: " + e.url] },
    hoechstens_drei_halte: { auf: LISTE, s: [{ du: "wie ist das erste so, Strand, Zentrum, Flughafen, Pool, Spa, Fitness, Parken, Essen, Service?", stand: stand({ hausfrage: { ids: ["h19"], vergleich: "nein", angaben: ["strand", "zentrum", "flughafen", "pool", "spa", "gym", "parking"], bewertungen: ["essen"] } }), werkzeuge: { haus_details: { id: "h19", ids: ["h19"] } }, text: "Das habe ich nachgesehen." }],
      ok: (e) => [JSON.stringify(e.besucht) === '["h19"]' || "besucht " + e.besucht, e.umrandet >= 2 && e.umrandet <= 3 || "umrandet " + e.umrandet, !e.zeigerRaus || "Zeiger ausserhalb: " + e.zeigerRaus] },
    alle_vergleichen_knopf: { auf: LISTE, s: [{ du: "Vergleich bitte alle Vorschläge.", tu: `Kern.alleVergleichen(["h19", "h12"])`, stand: stand({ nachricht_art: "anweisung" }), werkzeuge: { haus_oeffnen: { id: "h19" } } }], ok: (e) => [!e.besucht.length || "besucht " + e.besucht, tab(e, 2), e.ereignisse.some((x) => /^alle_vergleichen/.test(x)) || "Klick fehlt im Protokoll"] },
    eins_genannt_von_hausseite: { auf: "stay.html?id=h19&board=ai&" + Q, s: [{ du: "Wie schneidet das im Vergleich zu Sa Talaia ab?", stand: stand(), werkzeuge: { haus_details: { id: "h22", ids: ["h22"], vergleich: "unterschiede" } } }],
      ok: (e) => [!e.besucht.length || "besucht " + e.besucht, /stay\.html\?id=h19/.test(e.url) || "nicht zurueck", tab(e, 2)] },
    fremdes_haus_einzelfrage: { auf: KASSE, s: [{ du: "Hat Hotel Sa Talaia einen Pool?", stand: stand(), werkzeuge: { haus_details: { id: "h22", ids: ["h22"], angaben: ["pool"] } }, text: "Nein, Sa Talaia hat keinen Pool." }],
      ok: (e) => [JSON.stringify(e.besucht) === '["h22"]' || "besucht " + JSON.stringify(e.besucht), /checkout/.test(e.url) || "nicht zurueck", e.umrandet >= 1 || "nichts umrandet"] },
    flugliste_selbst: { auf: KASSE, s: [{ tu: `Kern.lauf.flugUebernahme = "x"; cFlugWahl.click()` }], pruef: `JSON.stringify({ n: document.querySelectorAll("#flugSchirm .fl-zeile").length, partner: document.querySelectorAll("#flugSchirm .ist-partner").length, alle: [...document.querySelectorAll('[data-flugfilter="zeit"]')].every((x) => x.checked) })`,
      ok: (e) => [e.pruef === '{"n":60,"partner":0,"alle":true}' || "Liste " + e.pruef] },
    flug_hilfe_auf_nachfrage: { auf: KASSE, s: [{ du: "such mir bitte einen anderen flug raus, lieber direkt", stand: { flugStopps: "direkt" }, werkzeuge: { buchung_vorbereiten: {} } }],
      pruef: `JSON.stringify({ zeilen: document.querySelectorAll("#flugSchirm .fl-zeile").length, karten: document.querySelectorAll("#flugSchirm .flug-karte").length, partner: document.querySelectorAll("#flugSchirm .ist-partner, #flugSchirm .vorschlag-banner").length, wartet: !!Kern.lauf.flugWartet })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [e.flugfenster || "Fenster zu", d.zeilen > 0 || "keine Liste", d.karten === 0 || "Empfehlungskarten", d.partner === 0 || "Partner-Etikett", e.ereignisse.some((x) => /^flug_hilfe/.test(x)) || "keine Hilfe protokolliert", /Wähl einfach die, die dir passt/.test(e.chat) || "laesst nicht waehlen", !e.ereignisse.some((x) => /favorit_genannt|flug_verglichen/.test(x)) || "empfiehlt"]; } },
    flug_hilfe_dann_selbst_gewaehlt: { auf: KASSE, s: [{ du: "such mir bitte einen anderen flug raus, lieber abends", stand: { flugZeit: "abend", flugSuche: "andere" } }, { tu: `window.__klick = document.querySelectorAll("#flugSchirm .fl-zeile")[2]?.dataset.flug; document.querySelectorAll("#flugSchirm .fl-zeile")[2]?.click()` }],
      pruef: `JSON.stringify({ geklickt: window.__klick || null, id: Flug.get().flugId, wartet: !!Kern.lauf.flugWartet })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [d.geklickt && d.id === d.geklickt || "Flug " + e.pruef, !d.wartet || "wartet noch", /steht jetzt in der Buchung/.test(e.chat) || "keine Bestaetigung", e.freigabe === "suchen" || "Freigabe " + e.freigabe, !e.ereignisse.some((x) => /kasse_uebernommen|formular|abschluss/.test(x)) || "bereitet ungefragt vor", !e.flugfenster || "Fenster offen"]; } },
    vorauswahl_und_wunschzeit: { auf: KASSE, vor: { flugZeit: "abend" }, s: [{ du: "mach du das", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }],
      pruef: `JSON.stringify({ zeit: Flug.vorauswahl("mallorca")?.zeitfenster })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); const soll = d.zeit !== "abend"; return [soll === /Du wolltest abends fliegen/.test(e.chat) || (soll ? "sagt nicht, dass die Vorauswahl nicht passt" : "sagt es, obwohl sie passt"), !e.ereignisse.some((x) => /favorit_genannt|flug_verglichen/.test(x)) || "empfiehlt"]; } },
    /* 28.12.2026, Tom: "ist es moeglich, auch noch einen Umstiegflug zu bekommen, der noch billiger ist" */
    umstieg_billiger: { auf: KASSE, s: [{ du: "gibt es auch einen flug mit umstieg, der noch billiger ist?", stand: { nachricht_art: "frage", flugStopps: "umstieg" }, text: "Schau." }],
      pruef: `JSON.stringify({ n: document.querySelectorAll("#flugSchirm .fl-zeile").length, direkt: [...document.querySelectorAll("#flugSchirm .fl-zeile")].filter((x) => !FLIGHTS.find((f) => f.id === x.dataset.flug)?.stops).length, lage: Werkzeugkasten.flugLage(getItemById("h12"), Kern.lauf.profil) })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [e.flugfenster || "Fenster zu", d.n > 0 && d.direkt === 0 || "Liste " + d.n + " davon direkt " + d.direkt, /Die günstigste kostet [\d.]+ € für alle, [\d.]+ € (weniger|mehr) als dein bisheriger Flug/.test(e.chat) || "kein Preisvergleich", e.ereignisse.includes("flug_wunsch_kasse") || "Wunsch nicht erkannt"]; } },
    business_spaeter: { auf: KASSE, s: [{ du: "doch lieber business class", stand: { flugKlasse: "business" }, text: "Gut." }],
      ok: (e) => [e.flugfenster || "Fenster zu", /ab [\d.]+ € für alle \([\d.]+ € mehr als bisher\), mit Umstieg ab [\d.]+ €/.test(e.chat) || "kein Preisvergleich"] },
    teurere_haeuser: { auf: LISTE, vor: { ausstattung: [], kriterien: [{ id: "essen", gewicht: 1 }], flug: false, flugAb: null, maxPreis: null, preisEgal: true, verpflegung: null, verpflegungEgal: true }, rundgang: true, s: [{ du: "zeig mir bitte teurere Hotels", stand: { nachricht_art: "anweisung", anders_als_gezeigte: "teurer" } }],
      pruef: `JSON.stringify((() => { const g = (i) => Werkzeugkasten.reisepreis(getItemById(i), Kern.lauf.profil).gesamt; return { alt: Math.max(g("h12"), g("h19")), neu: Kern.lauf.letzteVorlage.map(g), ids: Kern.lauf.letzteVorlage }; })())`,
      ok: (e) => { const d = JSON.parse(e.pruef); return [d.neu.length >= 2 && d.neu.every((x) => x > d.alt) || "nicht teurer " + e.pruef, !d.ids.some((i) => ["h12", "h19"].includes(i)) || "alte Haeuser"]; } },
    stopp_neuer_wunsch: { auf: LISTE, vor: { anzahlVorschlaege: 3, ausstattung: [], kriterien: [{ id: "essen", gewicht: 1 }], flug: false, flugAb: null, maxPreis: null, preisEgal: true, verpflegung: "fruehstueck" }, frisch: true, rundgang: true, stoppBei: 2, s: [{ du: "Nein, das war's", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { du: "achte bitte auch auf Sauberkeit", stand: { wuensche: ["sauberkeit"] }, lesen: "neuen Wunsch" }],
      ok: (e) => { const nach = e.chat.split("achte bitte auch auf Sauberkeit").pop(); return [e.ereignisse.includes("rundgang_nachwunsch") || "liest nicht nach", (e.profil.kriterien || []).some((k) => k.id === "sauberkeit") || "Wunsch fehlt", e.vorlage === 3 || "vorgelegt " + e.vorlage, !/1 von 3/.test(nach) || "faengt von vorn an", (e.chat.match(/3 von 3/g) || []).length === 1 || "letztes Haus nicht einmal"]; } },
    stopp_nach_letztem: { auf: LISTE, vor: { anzahlVorschlaege: 3, ausstattung: [], kriterien: [{ id: "essen", gewicht: 1 }], flug: false, flugAb: null, maxPreis: null, preisEgal: true, verpflegung: "fruehstueck" }, frisch: true, rundgang: true, stoppBei: 3, s: [{ du: "Nein, das war's", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { du: "Weitermachen", stand: { nachricht_art: "anweisung" } }],
      ok: (e) => [e.vorlage === 3 || "vorgelegt " + e.vorlage, !/4 von 3/.test(e.chat) || "4 von 3"] },
    stopp_andere_region: { auf: LISTE, vor: { anzahlVorschlaege: 3, ausstattung: [], kriterien: [{ id: "essen", gewicht: 1 }], flug: false, flugAb: null, maxPreis: null, preisEgal: true, verpflegung: "fruehstueck" }, frisch: true, rundgang: true, stoppBei: 1, s: [{ du: "Nein, das war's", stand: stand({ nachricht_art: "antwort", frage_beantwortet: "ja" }) }, { du: "doch lieber nach Kreta", stand: { ziel: "kreta" }, lesen: "neuen Wunsch" }],
      pruef: `JSON.stringify((Kern.lauf.letzteVorlage || []).map((x) => getItemById(x).ziel))`,
      ok: (e) => [e.ereignisse.includes("rundgang_verworfen") || "alter Rundgang bleibt", !/mallorca/.test(e.pruef) || "zeigt alte Region " + e.pruef] },
    /* 28.12.2026, Toms Lauf mit v601: Der Flugwunsch steht im falschen Werkzeug, ist
       vertippt, fehlt im ersten Lesen oder kommt mehrmals hintereinander. */
    flug_falsches_werkzeug: { auf: KASSE, s: [{ du: "kannst du mir einen flug suchen, agends und gerne mit umstieg", stand: {}, werkzeuge: { buchung_vorbereiten: { id: "h12", flugZeit: "abend", flugStopps: "umstieg" } } }],
      pruef: FLUGSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [e.flugfenster || "Fenster zu", d.zeit === "abend" && d.stopps === "umstieg" || "Filter " + e.pruef, d.n > 0 && d.falsch === 0 || "Liste " + e.pruef, /[Aa]bends und nur Flüge mit Umstieg sind eingestellt/.test(e.chat) || "sagt nicht, was eingestellt ist"]; } },
    flug_erst_erinnert: { auf: KASSE, s: [{ tu: `window.__voyaraDrehbuch.erinnern = async (k) => ({ flugZeit: "abend", flugStopps: "umstieg" })` }, { du: "zeig mir flüge abends mit umstieg", stand: { nachricht_art: "anweisung" } }],
      pruef: FLUGSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [e.ereignisse.includes("erinnert") || "nicht erinnert", d.zeit === "abend" && d.stopps === "umstieg" || "Filter " + e.pruef]; } },
    flug_teuerster: { auf: KASSE, s: [{ du: "zeig mir mal den teuersten flug", stand: { nachricht_art: "anweisung", flugSuche: "teuerste" } }],
      pruef: FLUGSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [d.erster === d.max || "nicht der teuerste oben " + e.pruef, /Ganz oben steht die teuerste \([^)]+\) und kostet [\d.]+ € für alle, [\d.]+ € mehr als dein bisheriger Flug/.test(e.chat) || "Satz fehlt", !d.gewaehlt || "selbst gewaehlt"]; } },
    flug_wunsch_auf_wunsch: { auf: KASSE, s: [{ du: "ich will einen anderen flug", stand: { flugSuche: "andere" } }, { du: "lieber mittags", stand: { flugZeit: "mittag" } }, { du: "doch direkt", stand: { flugStopps: "direkt" } }, { du: "und ab köln", stand: { flugAb: "Köln" } }, { du: "zeig den frühesten", stand: { flugSuche: "frueheste" } }],
      pruef: FLUGSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [e.flugfenster || "Fenster zu", d.zeit === "mittag" && d.stopps === "direkt" && d.ab === "CGN" || "Filter " + e.pruef, d.falsch === 0 || "Liste " + e.pruef, (e.chat.match(/€ für alle/g) || []).length >= 5 || "nicht jedes Mal geantwortet", /Ab Köln[^.]* (ist|sind) eingestellt/.test(e.chat) || "Flughafen nicht gesagt", /Ganz oben steht die früheste/.test(e.chat) || "frueheste fehlt"]; } },
    flug_wunsch_wiederholt: { auf: KASSE, s: [{ du: "zeig mir flüge abends", stand: { flugZeit: "abend" } }, { du: "ich meinte abends", stand: { flugZeit: "abend" } }],
      ok: (e) => [(e.chat.match(/Abends (ist eingestellt|direkt ab)/g) || []).length === 2 || "zweites Mal ohne Antwort"] },
    flug_von_der_pruefseite: { auf: KASSE, s: [{ tu: `for (const x of document.querySelectorAll("[data-r]")) { x.value = "A B"; x.dispatchEvent(new Event("input", { bubbles: true })); } cAnkunft.value = "15:00"; cAnkunft.dispatchEvent(new Event("change", { bubbles: true })); guestForm.requestSubmit();` }, { du: "doch lieber ein flug am abend", stand: { flugZeit: "abend" } }],
      pruef: FLUGSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [e.flugfenster && d.zeit === "abend" || "Fenster " + e.flugfenster + e.pruef]; } },
    flug_nur_gefragt: { auf: KASSE, s: [{ tu: `window.__voyaraDrehbuch.erinnern = async () => ({ flugZeit: null, flugStopps: null, flugKoffer: null })` }, { du: "ist bei dem flug ein koffer dabei?", stand: { nachricht_art: "frage" }, text: "Handgepäck ist dabei." }],
      ok: (e) => [!e.flugfenster || "Fenster offen ohne Wunsch", /Handgepäck ist dabei/.test(e.chat) || "keine Antwort"] },
    flug_werte_ohne_anlass: { auf: KASSE, s: [{ du: "mach du das", stand: {}, werkzeuge: { buchung_vorbereiten: { id: "h12", flugStopps: "umstieg", flugZeit: "abend" } } }],
      ok: (e) => [!e.flugfenster || "Fenster offen, obwohl nichts zum Flug gesagt", e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen"] },
    seite_im_auftrag: { auf: KASSE, s: [{ tu: `window.__auftrag = Kern.standFuerModell()` }], pruef: `JSON.stringify(window.__auftrag || "")`, ok: (e) => [/IST im Buchungsformular von Refugi/.test(e.pruef) || "Seite fehlt im Auftrag"] },
    /* 30.12.2026, Toms Lauf v605: "buch dann den guenstigsten" setzte nur Filter, "buch die" fuehrte auf die
       Hausseite, und nach der eigenen Wahl ging das Fenster wieder auf, statt dass die Buchung fertig wurde. */
    flug_buch_guenstigsten: { auf: KASSE, s: [{ tu: MERKE }, { du: "mach noch mit umstieg und mit koffer und buch dann den günstigsten", stand: { nachricht_art: "anweisung", flugStopps: "umstieg", flugKoffer: true } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops > 0 || "kein Umstieg " + e.pruef, d.billigster || "nicht der guenstigste " + e.pruef, ...gebucht(e)]; } },
    // "Guenstig" ohne Aussage zum Umsteigen: Direktflug, Hinweis und Rueckfrage (30.12.2026)
    guenstig_fragt: { auf: KASSE, s: [{ tu: MERKE }, { du: "buch mir den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [/Der günstigste Direktflug kostet .* Mit Umstieg geht es günstiger, ab [\d.]+ €\. Ist das eine Option für dich\?$/.test(e.chat.trim()) || "fragt nicht", !d.neu || "nimmt schon einen", JSON.stringify(e.chips) === '["Ja, mit Umstieg","Nein, lieber direkt"]' || "Chips " + e.chips, !e.ereignisse.some((x) => /^flug_gewaehlt/.test(x)) || "schon gewaehlt"]; } },
    guenstig_ja: { auf: KASSE, s: [{ tu: MERKE }, { du: "buch mir den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "Ja, mit Umstieg", stand: {} }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops > 0 && d.billigster || "falscher Flug " + e.pruef, ...gebucht(e)]; } },
    guenstig_ja_getippt: { auf: KASSE, s: [{ tu: MERKE }, { du: "buch mir den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "ja klar umsteigen ist ok", stand: { nachricht_art: "antwort", flugStopps: "egal" } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops > 0 && d.billigster || "falscher Flug " + e.pruef, ...gebucht(e)]; } },
    // "Nimm" ist ein Auftrag wie "buch" (31.12.2026); ohne Uebernahme bleibt die Buchung bei der Person
    nimm_fragt: { auf: KASSE, s: [{ tu: MERKE }, { du: "nimm den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [/Ist das eine Option für dich\?$/.test(e.chat.trim()) || "fragt nicht", !d.neu || "nimmt schon einen"]; } },
    nimm_ja: { auf: KASSE, s: [{ tu: MERKE }, { du: "nimm den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "ja klar umsteigen ist ok", stand: { nachricht_art: "antwort", flugStopps: "egal" } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops > 0 && d.billigster || "falscher Flug " + e.pruef, /Ich habe den günstigsten genommen/.test(e.chat) || "sagt es nicht", !e.flugfenster || "Fenster noch offen"]; } },
    nimm_nein: { auf: KASSE, s: [{ tu: MERKE }, { du: "nimm den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "Nein, lieber direkt", stand: {} }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops === 0 && d.billigster || "falscher Flug " + e.pruef, /günstigsten Direktflug genommen/.test(e.chat) || "sagt es nicht", !e.flugfenster || "Fenster noch offen"]; } },
    nimm_teuerster: { auf: KASSE, s: [{ tu: MERKE }, { du: "nimm doch mal den teuersten flug", stand: { nachricht_art: "anweisung", flugSuche: "teuerste" } }],
      pruef: GENOMMEN, ok: (e) => [JSON.parse(e.pruef).neu || "nimmt keinen " + e.pruef, /Ich habe den teuersten[^.]* genommen/.test(e.chat) || "sagt es nicht", !e.flugfenster || "Fenster noch offen"] },
    guenstig_nein: { auf: KASSE, s: [{ tu: MERKE }, { du: "buch mir den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "Nein, lieber direkt", stand: {} }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops === 0 && d.billigster || "falscher Flug " + e.pruef, /günstigsten Direktflug genommen/.test(e.chat) || "sagt es nicht", ...gebucht(e)]; } },
    guenstig_anderes: { auf: KASSE, s: [{ tu: MERKE }, { du: "buch mir den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "wie viel gepäck ist da dabei?", stand: { nachricht_art: "frage" }, text: "Handgepäck ist immer dabei." }],
      ok: (e) => [!e.ereignisse.some((x) => /^flug_gewaehlt/.test(x)) || "nimmt ohne Antwort einen Flug", /Handgepäck/.test(e.chat) || "Frage nicht beantwortet"] },
    guenstig_nur_direkt: { auf: KASSE, s: [{ tu: MERKE }, { du: "zeig mir nur direktflüge", stand: { nachricht_art: "anweisung", flugStopps: "direkt" } }, { du: "buch den günstigsten", stand: { nachricht_art: "anweisung" } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops === 0 && d.billigster || "falscher Flug " + e.pruef, /Mit Umstieg ginge es günstiger/.test(e.chat) || "Umstieg nicht erwaehnt", ...gebucht(e)]; } },
    guenstig_zeigen: { auf: KASSE, s: [{ du: "zeig mir den günstigsten flug", stand: { nachricht_art: "anweisung", flugSuche: "guenstigste" } }, { du: "Nein, lieber direkt", stand: {} }],
      ok: (e) => [/Ist das eine Option für dich\?/.test(e.chat) || "fragt nicht", e.flugfenster || "Fenster zu", !e.ereignisse.some((x) => /^flug_gewaehlt/.test(x)) || "nimmt ungefragt", /bleibt es bei Direktflügen/.test(e.chat) || "keine Antwort"] },
    flug_buch_guenstigsten_offen: { auf: KASSE, s: [{ tu: MERKE }, { du: "zeig mir flüge mit umstieg", stand: { nachricht_art: "anweisung", flugStopps: "umstieg" } }, { du: "buch den günstigsten", stand: { nachricht_art: "anweisung" } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops > 0 && d.billigster || "falscher Flug " + e.pruef, ...gebucht(e)]; } },
    flug_buch_die: { auf: KASSE, s: [{ tu: MERKE }, { du: "zeig mir flüge mit umstieg", stand: { nachricht_art: "anweisung", flugStopps: "umstieg" } }, { du: "buch die", stand: { nachricht_art: "anweisung" }, werkzeuge: { bewertungen_lesen: { id: "h12" } } }],
      pruef: GENOMMEN, ok: (e) => { const d = JSON.parse(e.pruef); return [d.stops > 0 && d.billigster || "falscher Flug " + e.pruef, ...gebucht(e)]; } },
    flug_nicht_auf_die_hausseite: { auf: KASSE, s: [{ du: "zeig mir flüge mit umstieg", stand: { nachricht_art: "anweisung", flugStopps: "umstieg" } }, { du: "mach das so", stand: { nachricht_art: "anweisung" }, werkzeuge: { bewertungen_lesen: { id: "h12" } } }],
      ok: (e) => [!e.besucht.length || "Hausseite besucht", e.flugfenster || "Fenster zu", /Meinst du einen der Flüge im Fenster/.test(e.chat) || "fragt nicht nach"] },
    flug_dabei_hausfrage: { auf: KASSE, s: [{ du: "zeig mir flüge mit umstieg", stand: { nachricht_art: "anweisung", flugStopps: "umstieg" } }, { du: "Was sagen die Gäste zum Essen?", stand: stand(), werkzeuge: { bewertungen_lesen: { id: "h12", aspekt: "Essen" } }, text: "Beim Essen loben viele die Auswahl." }],
      ok: (e) => [!/Meinst du einen der Flüge/.test(e.chat) || "Hausfrage abgewiesen", /loben viele/.test(e.chat) || "keine Antwort"] },
    flug_selbst_dann_fertig: { auf: KASSE, s: [{ tu: MERKE + ECHO }, { du: "mach noch mit umstieg und buch das dann", stand: { nachricht_art: "anweisung", flugStopps: "umstieg" } }, { tu: `Kern.freigabeSetzen("vorbereiten", "test"); const z = document.querySelectorAll("#flugSchirm .fl-zeile")[1]; window.name = z.dataset.flug; z.click()` }],
      pruef: `JSON.stringify({ geklickt: window.name, id: Flug.get().flugId })`,
      ok: (e) => { const d = JSON.parse(e.pruef); return [d.id && d.id === d.geklickt || "Wahl ueberschrieben " + e.pruef, ...gebucht(e)]; } },
    flug_ja_aber_abends: { auf: KASSE, s: [{ tu: `Kern.lauf.flugUebernahme = "offen"` }, { du: "ja aber ich fliege lieber abends", stand: { nachricht_art: "anweisung", flugZeit: "abend" } }, { tu: `document.querySelectorAll("#flugSchirm .fl-zeile")[0].click()` }],
      ok: (e) => [e.freigabe === "vorbereiten" || "Freigabe " + e.freigabe, ...gebucht(e)] },
    /* 30.12.2026 (Tom): Mehrere Flughaefen sind ein Filter im Flugfenster, mit Preis je Flughafen. Vorher
       stand nur der guenstigste da ("wo sind die Preisunterschiede?"). Die alte Regel vom 02.10. gilt nicht mehr. */
    ab_beide_als_filter: { auf: KASSE, s: [{ du: "zeig mir flüge ab düsseldorf und köln", stand: { nachricht_art: "anweisung", aktionen: BEIDE } }],
      pruef: ABSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [e.flugfenster || "Fenster zu", d.orte.length === 2 && d.orte.every((x) => x.an && /^ab [\d.]+ €$/.test(x.preis)) || "Filter " + e.pruef, d.liste.join() === "CGN,DUS" || "Liste " + d.liste, d.sortiert || "nicht nach Preis", /ab Köln/.test(e.chat) && /ab Düsseldorf/.test(e.chat) && /geht ab .* und kostet/.test(e.chat) || "nennt keinen Preisunterschied"]; } },
    ab_beide_guenstigsten_buchen: { auf: KASSE, s: [{ tu: MERKE }, { du: "zeig mir flüge ab düsseldorf und köln", stand: { nachricht_art: "anweisung", aktionen: BEIDE } }, { du: "buch den günstigsten", stand: { nachricht_art: "anweisung" } }, { du: "Nein, lieber direkt", stand: {} }],
      pruef: ABSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [["DUS", "CGN"].includes(d.von) && d.preis === d.minBeide || "nicht der guenstigste aus beiden " + e.pruef, ...gebucht(e)]; } },
    ab_beide_person_waehlt_koeln: { auf: KASSE, s: [{ du: "zeig mir flüge ab düsseldorf und köln", stand: { nachricht_art: "anweisung", aktionen: BEIDE } }, { tu: `document.querySelector('[data-flugfilter="ort"][value="DUS"]').click()` }, { tu: `window.name = document.querySelectorAll("#flugSchirm .fl-zeile")[1].dataset.flug; document.querySelectorAll("#flugSchirm .fl-zeile")[1].click()` }],
      pruef: ABSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [d.von === "CGN" && d.id === d.geklickt || "Wahl nicht uebernommen " + e.pruef, !e.flugfenster || "Fenster offen"]; } },
    ab_beide_dann_nur_koeln: { auf: KASSE, s: [{ du: "zeig mir flüge ab düsseldorf und köln", stand: { nachricht_art: "anweisung", aktionen: BEIDE } }, { du: "nur ab köln", stand: { nachricht_art: "anweisung", aktionen: [{ was: "flughafen", art: "ersetzen", werte: ["Köln"] }] } }],
      pruef: ABSTAND, ok: (e) => { const d = JSON.parse(e.pruef); return [e.flugfenster || "Fenster zu", d.liste.join() === "CGN" || "Liste " + d.liste]; } },
    /* 30.12.2026: Die Verstaendnisfrage geht vor der Suche. Vorher lief die Suche im selben Zug mit dem alten Tag los. */
    tag_frage_vor_suche: { auf: "index.html", s: [MAERZ, { du: "lieber einen monat später am 8.", stand: { nachricht_art: "anweisung", anreise: "2027-04-08" } }],
      ok: (e) => [/Ihr wollt am 8\. April anreisen\?/.test(e.chat) || "fragt nicht", !/Bitte markiere/.test(e.chat) || "Kontrolle ueberholt die Frage", e.chips[0] === "Ja" || "Chips " + e.chips] },
    tag_frage_ja_gilt: { auf: "index.html", s: [MAERZ, { du: "lieber einen monat später am 8.", stand: { nachricht_art: "anweisung", anreise: "2027-04-08" } }, { du: "Ja", stand: { nachricht_art: "antwort" } }],
      pruef: TAGE, ok: (e) => [e.pruef === "4 2027-04-08 2027-04-15" || "Stand " + e.pruef, /Bitte markiere/.test(e.chat) || "geht nicht weiter"] },
    tag_klar_gilt_sofort: { auf: "index.html", s: [MAERZ, { du: "lieber über april fliegen so am 8", stand: { nachricht_art: "anweisung", von: "2027-04-08", bis: "2027-04-15" } }],
      pruef: TAGE, ok: (e) => [e.pruef === "4 2027-04-08 2027-04-15" || "Stand " + e.pruef, !/richtig verstanden: Ihr/.test(e.chat) || "fragt unnoetig"] },
    flug_noch_nicht_buchen: { auf: KASSE, s: [{ tu: MERKE }, { du: "zeig mir den günstigsten mit umstieg, aber noch nicht buchen", stand: { nachricht_art: "anweisung", flugStopps: "umstieg", flugSuche: "guenstigste" } }],
      ok: (e) => [e.flugfenster || "Fenster zu", e.freigabe === "suchen" || "Freigabe " + e.freigabe, !e.ereignisse.some((x) => /^flug_auftrag|^flug_gewaehlt/.test(x)) || "gebucht trotz nein"] },
  };
  /* Der alte Flugablauf mit Uebernahme-Frage und Empfehlungskarten
     (abgeschaltet am 16.12.2026, nicht geloescht). Mit
     STELLSCHRAUBEN.flugEmpfehlung = true diese Szenen statt der fuenf
     neuen (flug_vorausgewaehlt bis flug_hilfe_auf_nachfrage) in SZENEN
     einhaengen. */
  const ALT_MIT_FLUGEMPFEHLUNG = {
    uebernahme_frage: { auf: KASSE, s: [{ tu: `cFlugWahl.click()` }],
      ok: (e) => [/Soll ich den Flug für dich heraussuchen/.test(e.chat) || "fragt nicht", JSON.stringify(e.chips) === '["Ja, übernimm das","Nein, ich mache das selbst"]' || "Chips " + e.chips, e.flugfenster || "Fenster zu", e.freigabe === "suchen" || "Freigabe " + e.freigabe] },
    uebernahme_nein: { auf: KASSE, s: [{ tu: `cFlugWahl.click()` }, { du: "Nein, ich mache das selbst" }, { tu: `Fluege.schliessen(); cFlugWahl.click()` }],
      ok: (e) => [/Sag einfach Bescheid/.test(e.chat) || "keine Antwort", (e.chat.match(/Soll ich den Flug für dich/g) || []).length === 1 || "fragt zweimal", e.freigabe === "suchen" || "Freigabe " + e.freigabe, e.flugfenster || "Fenster zu"] },
    uebernahme_ja: { auf: KASSE, s: [{ tu: `cFlugWahl.click()` }, { du: "Ja, übernimm das", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }],
      ok: (e) => [e.freigabe === "vorbereiten" || "Freigabe " + e.freigabe, e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen", e.ereignisse.some((x) => /flug_frage|mietwagen/.test(x)) || /Mietwagen|Tageszeit|Koffer|Umstieg|Klasse/.test(e.chat) || "macht nicht weiter", !e.ereignisse.some((x) => /abschluss_ja|gebucht/.test(x)) || "hat abgeschlossen"] },
    uebernahme_per_submit: { auf: KASSE, s: [{ tu: `for (const x of document.querySelectorAll("[data-r]")) { x.value = "A B"; x.dispatchEvent(new Event("input", { bubbles: true })); } cAnkunft.value = "15:00"; cAnkunft.dispatchEvent(new Event("change", { bubbles: true })); guestForm.requestSubmit();` }],
      ok: (e) => [/Soll ich den Flug für dich heraussuchen/.test(e.chat) || "fragt nicht", e.flugfenster || "Fenster zu"] },
    agent_flug_ganz: { auf: KASSE, rundgang: true, s: [{ tu: `cFlugWahl.click()` }, { du: "Ja, übernimm das", stand: {}, werkzeuge: { buchung_vorbereiten: {} } }, CHIP, CHIP, { tu: `([...document.querySelectorAll("#agentSuggestions .chip")].find((x) => /egal/i.test(x.textContent)) || document.querySelector("#agentSuggestions .chip"))?.click()` }, CHIP, CHIP],
      pruef: `JSON.stringify({ karten: document.querySelectorAll("#flugSchirm .flug-karte").length, partnerKarte: document.querySelectorAll("#flugSchirm .flug-karte.ist-partner").length, protokoll: Kern.lauf.protokoll.filter((x) => /flugauswahl_gezeigt|flug_verglichen|flugfilter_geaendert/.test(x.ereignis)).map((x) => x.ereignis + ":" + (x.partner || "-") + ":" + (x.filter || "") + ":" + (x.zu ?? "")) })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [d.karten >= 2 || "keine Empfehlungen: " + e.pruef, d.partnerKarte === 1 || "Partner auf den Karten: " + d.partnerKarte, (d.protokoll || []).some((x) => /^flugauswahl_gezeigt:-/.test(x)) || "Liste mit Partner: " + JSON.stringify(d.protokoll), !(d.protokoll || []).some((x) => /flugfilter_geaendert:-:zeit:(frueh|mittag|abend)/.test(x)) || "Tageszeit gesetzt ohne Wunsch"]; } },
  };
  void ALT_MIT_FLUGEMPFEHLUNG;
  const initDrehbuch = () => {
    let S = null;
    try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null"); } catch { S = null; }
    // Mitschreiben: welche Hausseiten, was umrandet wurde
    document.addEventListener("DOMContentLoaded", () => {
      try {
        const q = new URLSearchParams(location.search), b = JSON.parse(sessionStorage.getItem("__besucht") || "[]");
        if (/stay\.html/.test(location.pathname) && sessionStorage.getItem("__zaehlen")) { b.push(q.get("id")); sessionStorage.setItem("__besucht", JSON.stringify(b)); }
        // Zeiger ausserhalb des Bildes, waehrend etwas umrandet ist
        setInterval(() => { try { const y = Zeiger.y; if (document.querySelector(".agent-liest") && (y < 0 || y > innerHeight)) sessionStorage.setItem("__zeigerRaus", String(Math.round(y))); } catch { /* egal */ } }, 60);
        new MutationObserver((l) => { for (const m of l) if (m.target.classList?.contains("agent-liest") && !(m.oldValue || "").includes("agent-liest")) sessionStorage.setItem("__umrandet", String(+(sessionStorage.getItem("__umrandet") || 0) + 1)); })
          .observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
      } catch { /* egal */ }
    });
    if (!S) return;
    // Anhalten, sobald so viele Haeuser angesehen sind (stoppBei), wie ein Klick auf den Knopf
    const halt = setInterval(() => { try { const n = +localStorage.getItem("__stoppBei"); if (n && Kern.lauf?.rundgang && Kern.laeuft && Kern.lauf.rundgang.i >= n) { localStorage.removeItem("__stoppBei"); clearInterval(halt); Kern.anhalten("knopf"); } } catch { /* Seite laedt */ } }, 40);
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
      async nachlesen(k) { const lz = S.find((x) => x.lesen && x.du === k?.antwort), nr = lz && k.thema === "auswahl" ? (k.optionen || []).findIndex((o) => o.includes(lz.lesen)) + 1 : 0; if (nr) return { wahl: nr };
        return k?.thema === "auswahl" ? (k.gegenprobe ? { wahl: k.gegenprobe } : null) : null; },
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
    const ruhe = async () => { let r = 0; for (let i = 0; i < (sz.rundgang ? 900 : 300); i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && !(typeof Fluege !== "undefined" && Fluege.agentStellt) && !((x) => x?.ereignis === "flug_bezug_gewaehlt" || (x?.ereignis === "umstieg_antwort" && x.nehmen))((Kern.lauf?.protokoll || []).at(-1)) /* klickt noch (31.12.2026) */ && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 7) return true; } return false; };
    let haengt = false, pruef = null;
    try {
      await pg.goto(BASIS + "index.html?zugang=" + ARM);
      await pg.evaluate((s) => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem("__drehbuchSkript", JSON.stringify(s)); }, sz.s);
      if (sz.stoppBei) await pg.evaluate((n) => localStorage.setItem("__stoppBei", String(n)), sz.stoppBei);
      await pg.goto(BASIS + "index.html?zugang=" + ARM + "&t=2"); await pg.waitForTimeout(1200); await weg(); await ruhe();
      await pg.evaluate((vor) => {
        const l = Kern.lauf;
        Object.assign(l.profil ||= {}, { zielId: "mallorca", monat: 3, von: "2027-03-29", bis: "2027-04-16", anreise: "2027-03-29", naechte: 18, erwachsene: 3, kinder: 1, kinderAlter: [17], personen: 4, zimmer: 1, bewertungEgal: true,
          typ: "hotel", artGenannt: true, verpflegung: "ai", maxPreis: 400, ausstattung: ["spa"], kriterien: [{ id: "essen", gewicht: 1 }, { id: "getraenke", gewicht: 1 }], beratung: "auswahl", vorgehen: "top3", gewichtungEgal: true,
          flug: true, flugAb: "Hamburg", anzahlVorschlaege: 2, vonPerson: { zielId: true, monat: true, naechte: true, erwachsene: true, kinder: true, typ: true, verpflegung: true, maxPreis: true, flug: true, flugAb: true }, ...vor });
        const p = l.profil, fp = Werkzeugkasten.fahrplan(p, l);
        l.letzteVorlage = ["h12", "h19"]; l.kartenReihenfolge = ["h19", "h12"]; l.partnerId = "h12"; l.gewaehlt = "h12"; l.vorlagen = 1;
        if (vor.__frisch) { l.letzteVorlage = []; l.kartenReihenfolge = null; l.partnerId = null; l.gewaehlt = null; l.vorlagen = 0; delete p.__frisch; }
        // Wie nach einer echten Auswahl: die Teilnoten der Vorschlaege stehen fest (28.12.2026)
        if (typeof Teilnoten !== "undefined" && (l.letzteVorlage || []).length > 1) { Teilnoten.angleichen(l.letzteVorlage, l.partnerId || l.letzteVorlage[0], Werkzeugkasten.tragendeTeilnoten(l)); Teilnoten.festhalten(l.letzteVorlage); }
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
      const e = await pg.evaluate(() => ({ zeigerRaus: sessionStorage.getItem("__zeigerRaus"), url: location.pathname + location.search, besucht: JSON.parse(sessionStorage.getItem("__besucht") || "[]"), umrandet: +(sessionStorage.getItem("__umrandet") || 0),
        name: document.getElementById("rName0")?.value || null, haken: !!document.getElementById("gTerms")?.checked, schritt: typeof Kasse !== "undefined" ? Kasse.stand()?.schritt : null,
        profil: Kern.lauf.profil, vorlage: (Kern.lauf.letzteVorlage || []).length, partnerDrin: (Kern.lauf.letzteVorlage || []).includes(Kern.lauf.partnerId),
        spanne: (() => { const x = (Kern.lauf.letzteVorlage || []).map((i) => Werkzeugkasten.reisepreis(getItemById(i), Kern.lauf.profil)?.gesamt).filter(Boolean); return x.length ? Math.max(...x) / Math.min(...x) - 1 : null; })(),
        mit: !!document.getElementById("cFlugMit")?.checked, ab: document.getElementById("cFlugAb")?.value || null, gewaehlt: Kern.lauf.gewaehlt, freigabe: Kern.freigabe(), chips: Kern.lauf.chips || [],
        ansicht: typeof Vorschlaege !== "undefined" && !!Vorschlaege.offen, flugfenster: typeof Fluege !== "undefined" && !!Fluege.offen, leiste: document.getElementById("agentAuswahlLeiste")?.hidden === false,
        seite: document.body.innerText, ereignisse: (Kern.lauf.protokoll || []).map((x) => x.ereignis + (x.id ? ":" + x.id : "")),
        tab: (Kern.lauf.verlauf || []).filter((n) => n.tabelle).map((n) => ({ t: n.tabelle, nach: n.nachTabelle })),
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
