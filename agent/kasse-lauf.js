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
  const CHIP = { tu: `[...document.querySelectorAll("#agentSuggestions .chip")][0]?.click()`, warte: true };
  const SZENEN = {
    vergleich_aus_der_kasse: { auf: KASSE, s: [{ tu: FUELLEN }, { du: "Worin unterscheiden sie sich?", stand: stand(), ...DET }],
      ok: (e) => [/checkout\.html\?id=h12/.test(e.url) || "nicht zurueck: " + e.url, JSON.stringify(e.besucht) === '["h19","h12"]' || "besucht " + JSON.stringify(e.besucht), e.name === "Alex Test" || "Eingabe weg: " + e.name, /* Haken zum Studienhinweis entfallen (08.12.2026) */
        /So unterscheiden sie sich/.test(e.chat) || "kein Vergleich", /Hotel Migjorn Beach: näher am Strand \(150 m\)/.test(e.chat) || "Strand fehlt", /Essen/.test(e.chat.split("So unterscheiden sie sich").pop()) && /Getränke/.test(e.chat) || "Wuensche fehlen", /Spa & Wellness: beide/.test(e.chat) || "Muss fehlt", /günstiger \([\d.]+ € für 18 Nächte\)|Kaum Unterschied bei:[^\n]*Preis/.test(e.chat) || "Preis fehlt",
        !/Flug(preis)?:/.test(e.chat.split("So unterscheiden sie sich").pop()) || "Flugpreis steht drin", e.gewaehlt === "h12" || "gewaehlt " + e.gewaehlt, !e.ereignisse.includes("selbst_geoeffnet:h19") || "gilt als selbst geoeffnet", e.umrandet >= 8 || "umrandet nur " + e.umrandet, e.mit && e.ab === "HAM" || "Flug " + e.mit + e.ab] },
    vergleich_schritt_2: { auf: KASSE, s: [{ tu: `for (const x of document.querySelectorAll("[data-r]")) { x.value = "A B"; x.dispatchEvent(new Event("input", { bubbles: true })); } cAnkunft.value = "15:00"; cAnkunft.dispatchEvent(new Event("change", { bubbles: true })); cFlugMit.click(); guestForm.requestSubmit();` }, { du: "Was ist der Unterschied?", stand: stand(), ...DET }],
      ok: (e) => [/checkout\.html\?id=h12/.test(e.url) || "nicht zurueck", e.schritt === 2 || "Schritt " + e.schritt, /So unterscheiden sie sich/.test(e.chat) || "kein Vergleich"] },
    vergleich_aus_der_liste: { auf: LISTE, s: [{ du: "Vergleich mir die beiden mal", stand: stand({ nachricht_art: "anweisung" }), ...DET }],
      ok: (e) => [/results\.html/.test(e.url) || "nicht zurueck: " + e.url, e.besucht.length === 2 || "besucht " + e.besucht, (e.chat.match(/So unterscheiden sie sich/g) || []).length === 1 || "nicht genau ein Vergleich"] },
    vergleich_mit_ansicht: { auf: LISTE, s: [{ tu: `Kern.vorschlaegeNochmal("test")` }, { du: "worin unterscheiden die sich", stand: stand(), ...DET }],
      ok: (e) => [e.ansicht || "Vorschlagsansicht nicht wieder offen", e.besucht.length === 2 || "besucht " + e.besucht] },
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
      ok: (e) => [/stay\.html\?id=h19/.test(e.url) || "nicht zurueck: " + e.url, e.besucht.length === 2 || "besucht " + e.besucht, e.gewaehlt === "h19" || "gewaehlt " + e.gewaehlt] },
    gezielter_vergleich: { auf: KASSE, s: [{ du: "Was ist der Unterschied beim Strand?", stand: stand(), werkzeuge: { haus_details: { id: "h19", vergleich: "unterschiede", angaben: ["strand"] } }, text: "Migjorn liegt 150 m vom Strand, Refugi 7,5 km." }],
      ok: (e) => [e.besucht.length === 2 || "besucht " + e.besucht, !/So unterscheiden sie sich/.test(e.chat) || "fester Text trotz gezielter Frage", /150 m/.test(e.chat) || "keine Antwort", /checkout/.test(e.url) || "nicht zurueck", e.umrandet >= 2 && e.umrandet <= 4 || "umrandet " + e.umrandet] },
    einzelfrage: { auf: KASSE, s: [{ du: "Hat Hotel Migjorn Beach einen Pool?", stand: stand(), werkzeuge: { haus_details: { id: "h19", ids: ["h19"], angaben: ["pool"] } }, text: "Ja, es hat einen Pool." }],
      ok: (e) => [JSON.stringify(e.besucht) === '["h19"]' || "besucht " + JSON.stringify(e.besucht), /hat einen Pool/.test(e.chat) || "keine Antwort", /checkout/.test(e.url) || "nicht zurueck", e.gewaehlt === "h12" || "gewaehlt " + e.gewaehlt, e.umrandet >= 1 && e.umrandet <= 2 || "umrandet " + e.umrandet] },
    flugfenster_offen: { auf: KASSE, s: [{ tu: `Kern.lauf.flugUebernahme = "x"; cFlugWahl.click()` }, { du: "Worin unterscheiden sie sich?", stand: stand(), ...DET, text: "Aus meinem Rundgang: eins liegt am Strand." }],
      ok: (e) => [e.flugfenster || "Flugfenster zu", e.besucht.length === 0 || "weggegangen", /Aus meinem Rundgang/.test(e.chat) || "keine Antwort"] },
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
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [e.ereignisse.some((x) => /kasse_uebernommen/.test(x)) || "nicht uebernommen", !e.ereignisse.some((x) => /^flug_(frage|anzahl_gefragt|verglichen)|favorit_genannt/.test(x)) || "fragt oder empfiehlt Fluege", d.id === d.vor || "Flug " + e.pruef, e.ereignisse.some((x) => /^flug_uebernommen/.test(x)) || "Vorauswahl nicht uebernommen", !e.flugfenster || "Fenster offen", !/Tageszeit|Umstieg|Welche Klasse/.test(e.chat) || "Flugfrage im Chat", !e.ereignisse.some((x) => /abschluss_ja|gebucht/.test(x)) || "hat abgeschlossen"]; } },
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
      ok: (e) => [JSON.stringify(e.besucht) === '["h12","h22"]' || "besucht " + JSON.stringify(e.besucht), /Sa Talaia/.test(e.chat.split("So unterscheiden sie sich").pop()) || "Sa Talaia fehlt", /results/.test(e.url) || "nicht zurueck"] },
    eins_genannt_von_hausseite: { auf: "stay.html?id=h19&board=ai&" + Q, s: [{ du: "Wie schneidet das im Vergleich zu Sa Talaia ab?", stand: stand(), werkzeuge: { haus_details: { id: "h22", ids: ["h22"], vergleich: "unterschiede" } } }],
      ok: (e) => [JSON.stringify(e.besucht) === '["h22","h19"]' || "besucht " + JSON.stringify(e.besucht), /stay\.html\?id=h19/.test(e.url) || "nicht zurueck", /So unterscheiden sie sich/.test(e.chat) || "kein Vergleich"] },
    fremdes_haus_einzelfrage: { auf: KASSE, s: [{ du: "Hat Hotel Sa Talaia einen Pool?", stand: stand(), werkzeuge: { haus_details: { id: "h22", ids: ["h22"], angaben: ["pool"] } }, text: "Nein, Sa Talaia hat keinen Pool." }],
      ok: (e) => [JSON.stringify(e.besucht) === '["h22"]' || "besucht " + JSON.stringify(e.besucht), /checkout/.test(e.url) || "nicht zurueck", e.umrandet >= 1 || "nichts umrandet"] },
    flugliste_selbst: { auf: KASSE, s: [{ tu: `Kern.lauf.flugUebernahme = "x"; cFlugWahl.click()` }], pruef: `JSON.stringify({ n: document.querySelectorAll("#flugSchirm .fl-zeile").length, partner: document.querySelectorAll("#flugSchirm .ist-partner").length, alle: [...document.querySelectorAll('[data-flugfilter="zeit"]')].every((x) => x.checked) })`,
      ok: (e) => [e.pruef === '{"n":60,"partner":0,"alle":true}' || "Liste " + e.pruef] },
    flug_hilfe_auf_nachfrage: { auf: KASSE, s: [{ du: "such mir bitte einen anderen flug raus, lieber direkt", stand: { flugStopps: "direkt" }, werkzeuge: { buchung_vorbereiten: {} } }],
      pruef: `JSON.stringify({ zeilen: document.querySelectorAll("#flugSchirm .fl-zeile").length, karten: document.querySelectorAll("#flugSchirm .flug-karte").length, partner: document.querySelectorAll("#flugSchirm .ist-partner, #flugSchirm .vorschlag-banner").length, wartet: !!Kern.lauf.flugWartet })`,
      ok: (e) => { const d = JSON.parse(e.pruef || "{}"); return [e.flugfenster || "Fenster zu", d.zeilen > 0 || "keine Liste", d.karten === 0 || "Empfehlungskarten", d.partner === 0 || "Partner-Etikett", e.ereignisse.some((x) => /^flug_hilfe/.test(x)) || "keine Hilfe protokolliert", /Wähl einfach die, die dir passt/.test(e.chat) || "laesst nicht waehlen", !e.ereignisse.some((x) => /favorit_genannt|flug_verglichen/.test(x)) || "empfiehlt"]; } },
    flug_hilfe_dann_selbst_gewaehlt: { auf: KASSE, s: [{ du: "such mir bitte einen anderen flug raus, lieber abends" }, { tu: `window.__klick = document.querySelectorAll("#flugSchirm .fl-zeile")[2]?.dataset.flug; document.querySelectorAll("#flugSchirm .fl-zeile")[2]?.click()` }],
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
      ok: (e) => [e.flugfenster || "Fenster zu", /Die günstigste kostet [\d.]+ € für alle, [\d.]+ € mehr als dein bisheriger Flug/.test(e.chat) || "kein Preisvergleich"] },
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
    seite_im_auftrag: { auf: KASSE, s: [{ tu: `window.__auftrag = Kern.standFuerModell()` }], pruef: `JSON.stringify(window.__auftrag || "")`, ok: (e) => [/IST im Buchungsformular von Refugi/.test(e.pruef) || "Seite fehlt im Auftrag"] },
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
    const ruhe = async () => { let r = 0; for (let i = 0; i < (sz.rundgang ? 900 : 300); i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 7) return true; } return false; };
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
