/* Welches Haus, welches Thema, Angabe oder Bewertung (26.12.2026)
 *   node agent/hausfrage-test.cjs
 * Tom: "Wir wollen nicht, dass der Kern sowas entscheidet." Geprueft wird, dass
 * der Kern die Wahl des Modells ausfuehrt, bei Widerspruch fragt statt zu
 * ueberschreiben, "das erste" nach dem Bildschirm zaehlt und Unbekanntes
 * unbekannt bleibt. Offline, keine Kosten. */
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(require("fs").readFileSync(require("path").join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false }; var AgentPanel = new Proxy({}, { get: () => () => null }); this.D = { ASPEKTE, ASPEKT_LABELS, AMENITY_LABELS, HOTELS, APARTMENTS, bewertungenSuchen, wlanGebuehr, wlanText };", ctx);
const { D } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const H = ["Petra Lofos", "Kastelli Chania", "Elia Estate"].map((n) => D.HOTELS.find((h) => h.name === n).id), [P, K, E] = H;
const REIHEN = [[P, K, E], [P, E, K], [K, P, E], [K, E, P], [E, P, K], [E, K, P]];
// Intern steht das Partnerhaus (P) immer vorn, auf dem Bildschirm nicht
const lauf = (du, karten, x = {}) => ({ profil: {}, protokoll: [], zugSeit: 5, letzteVorlage: [P, K, E], kartenReihenfolge: karten, partnerId: P, gespraech: [{ role: "user", content: du }], ...x });
const kern = (l) => { const k = { lauf: l, gesagt: [], notieren() {}, logZeile() {}, sagen(t) { k.gesagt.push(t); }, gespraechPush(n) { l.gespraech.push(n); }, sperreAn() {}, sperreAus() {}, phase() {}, darf: () => true, freigabe: () => "vorbereiten", denkpause: async () => {}, sichern() {} }; return k; };
(async () => {
  for (const r of REIHEN) {
    pruefe("Reihenfolge wie auf dem Bildschirm", WK.vorlageSichtbar(lauf("x", r)), r);
    ["erste", "zweite", "dritte"].forEach((w, i) => { for (const s of [`ich nehme das ${w}`, `buch bitte das ${w}`, `was kostet das ${w}?`, `zum ${w}n hab ich eine Frage`]) pruefe(`"${s}"`, WK.hausNennungen(lauf(s, r)).map((x) => x.id), [r[i]]); });
    pruefe("das letzte", WK.hausNennungen(lauf("dann das letzte", r)).map((x) => x.id), [r[2]]);
    // Zwei genannte: der Kern hat keine Meinung, das Modell gilt
    for (const [s, i] of [["nicht das erste, sondern das zweite", 1], ["das erste ist mir zu teuer, buch das zweite", 1], ["statt dem ersten lieber das dritte", 2], ["nicht das erste, sondern das andere", 1], ["alle außer dem ersten", 1], ["lieber ein anderes als das erste", 1]]) for (const h of H) pruefe(`Modell gilt: "${s}"`, WK.hausWiderspruch(h, lauf(s, r)), null);
    // Ein Haus genannt, das Modell meint ein anderes: Rueckfrage, nichts ausgefuehrt
    const l = lauf("buch das erste", r), k = kern(l); let lief = 0; const alt = WK.werkzeuge.haus_oeffnen; WK.werkzeuge.haus_oeffnen = async (a) => { lief = a.id; return { ergebnis: {} }; };
    const e = await WK.ausfuehren("haus_oeffnen", { id: r[1] }, k); pruefe("Widerspruch: nicht ausgefuehrt", [lief, !!e.ergebnis.nichtAusgefuehrt, k.gesagt.length], [0, true, 1]);
    await WK.ausfuehren("haus_oeffnen", { id: r[0] }, kern(lauf("buch das erste", r))); pruefe("Einig: ausgefuehrt", lief, r[0]);
    l.gespraech.push({ role: "user", content: "das erste" }); lief = 0; await WK.ausfuehren("haus_oeffnen", { id: r[2] }, k); pruefe("nie zwei Rueckfragen hintereinander", lief, r[2]); WK.werkzeuge.haus_oeffnen = alt;
  }
  for (const s of ["Petra Lofos gefällt mir nicht, nimm Elia Estate", "Elia Estate bitte, nicht Petra Lofos"]) pruefe(`"${s}"`, WK.hausWiderspruch(E, lauf(s, H)), null);
  for (const s of ["das erste Mal im Urlaub", "das erste Wochenende im Mai", "die erste Woche", "der dritte Tag", "zum 1. Mai", "das erste Kind ist 5"]) pruefe(`kein Haus: "${s}"`, WK.hausNennungen(lauf(s, H)), []);

  for (const s of ["nein", "nein danke", "das reicht so", "das war's", "such los", "passt so, danke", "verpflegung ist egal, sonst nichts weiter"]) pruefe(`genug: "${s}"`, KN.WUNSCH_GENUG.test(s));
  for (const s of ["ist mir alles gleich wichtig", "alles egal", "nichts Besonderes", "nein, keine", "keine besonderen Wünsche", "mir ist nichts besonders wichtig", "nee du kannst suchen", "kannst loslegen", "such einfach los"]) pruefe(`kein Wunsch: "${s}"`, KN.WUNSCH_KEINER.test(s) || KN.WUNSCH_GENUG.test(s));
  for (const s of ["das ist alles sehr teuer", "Sauberkeit ist mir wichtig", "das ist mir wichtig", "nichts Lautes", "keine laute Gegend", "nicht egal", "ist das alles?", "egal, Hauptsache sauber", "mir ist das Essen egal, aber Ruhe", "kannst du auf Ruhe achten"]) pruefe(`doch ein Wunsch: "${s}"`, !KN.WUNSCH_KEINER.test(s));
  for (const s of ["das ist alles sehr teuer", "weiter weg vom Strand bitte", "nein, lieber mit Pool", "alles mit Balkon", "nichts Lautes", "keine mehr am Strand, lieber Stadt"]) pruefe(`nicht genug: "${s}"`, KN.WUNSCH_GENUG.test(s), false);
  for (const s of ["3 sind mir zu wenig", "nicht 3", "bitte keine 2 zeigen"]) pruefe(`keine reine Anzahl: "${s}"`, !!WK.reinerWert(s), false);
  for (const s of ["5", "5 vorschläge", "drei"]) pruefe(`reine Anzahl: "${s}"`, !!WK.reinerWert(s));

  // Jedes Thema und jede Angabe der Listen kommt genau so an, Unbekanntes bleibt unbekannt
  for (const a of D.ASPEKTE) { const pk = WK.nachsehPunkte(WK.hausfrageLesen({ ids: [P], bewertungen: [a.id] }), {}); pruefe(`Thema ${a.label}`, [pk.fakten, pk.merkmale, pk.aspekte, pk.unbekannt], [[], [], [a.id], false]);
    for (const t of [a.id, a.label]) pruefe(`Name ${t}`, WK.themenIm(t), [a.id]); }
  for (const m of Object.keys(D.AMENITY_LABELS)) { const pk = WK.nachsehPunkte(WK.hausfrageLesen({ ids: [P], angaben: [m] }), {}); pruefe(`Ausstattung ${m}`, [pk.fakten, pk.merkmale, pk.aspekte, pk.unbekannt], [[], [m], [], false]); }
  for (const f of Object.keys(WK.FAKTEN)) pruefe(`Angabe ${f}`, WK.nachsehPunkte(WK.hausfrageLesen({ ids: [P], angaben: [f] }), {}).fakten, [f]);
  for (const u of ["nicht_dabei", "aufzug", "tennis", "Ladesäule", "golf", "disco"]) for (const feld of ["angaben", "bewertungen"]) { const pk = WK.nachsehPunkte(WK.hausfrageLesen({ ids: [P], [feld]: [u] }), { ausstattung: ["pool"], kriterien: [{ id: "essen" }] }); pruefe(`unbekannt ${feld} ${u}`, [pk.fakten, pk.merkmale, pk.aspekte, pk.unbekannt], [[], [], [], true]); }
  { const k = kern(lauf("hat das einen Aufzug?", H)); WK.nichtsGefunden(k); pruefe("Satz bei Unbekanntem", k.gesagt, ["Dazu habe ich leider keine Informationen gefunden. Möchtest du noch nach etwas anderem suchen?"]); }

  // WLAN: Angabe mit Gebuehr, Bewertungen genau zum Thema
  let mit = 0; for (const h of [...D.HOTELS, ...D.APARTMENTS]) { if (!(h.amenities || []).includes("wifi")) continue; const w = WK.kompakt(h, {}).wlan; if (w !== D.wlanText(h)) pruefe(`WLAN ${h.id}`, w, D.wlanText(h)); if (D.wlanGebuehr(h)) { mit++; if (!/€ pro Tag/.test(w)) pruefe(`Gebuehr ${h.id}`, w, "mit Preis"); } } pruefe("es gibt Haeuser mit WLAN-Gebuehr", mit > 100);
  for (const [w, soll] of [["Spa", "wellness"], ["Bar", "getraenke"], ["Klimaanlage", "klima"], ["Strand", "strand"], ["WLAN", "wlan"]]) pruefe(`Suche "${w}"`, D.bewertungenSuchen(D.HOTELS[0], w)?.aspekt, soll);
  for (const h of D.HOTELS.slice(0, 40)) for (const w of ["Aufzug", "Tennis", "Ladesäule"]) pruefe(`"${w}" ohne Thema`, D.bewertungenSuchen(h, w, 120, "nicht_dabei")?.aspekt ?? null, null);

  // Welches Werkzeug laeuft, folgt nur der Entscheidung des Modells
  const zw = (du, h) => WK.zwang({}, lauf(du, H, { nachrichtArt: "frage", artVomModell: "frage", hausfrage: h ? { zug: 5, ...WK.hausfrageLesen(h) } : null }));
  pruefe("tabelle", zw("x", { ids: H, vergleich: "tabelle" }), "haeuser_vergleichen"); pruefe("unterschiede", zw("x", { ids: H, vergleich: "unterschiede" }), "haeuser_vergleichen");   // 28.12.2026: jeder Vergleich ist eine Tabelle
  pruefe("nur Bewertungen", zw("x", { ids: [K], bewertungen: ["wlan"] }), "bewertungen_lesen"); pruefe("nur Angaben", zw("x", { ids: [K], angaben: ["wifi"] }), "haus_details"); pruefe("beides", zw("x", { ids: [K], angaben: ["wifi"], bewertungen: ["wlan"] }), "haus_details");
  for (const s of ["vergleich mal alle vorschläge", "welches ist das beste?", "worin unterscheiden sie sich?", "was sagen die Gäste so?", "gibt es Kritik an dem Hotel?"]) pruefe(`ohne Modell kein Zwang: "${s}"`, ["haus_details", "haeuser_vergleichen", "bewertungen_lesen"].includes(zw(s, null)), false);
  const alt = lauf("x", H, { hausfrage: { zug: 4, ...WK.hausfrageLesen({ ids: [K], angaben: ["wifi"] }) } }); pruefe("alte Entscheidung gilt nicht weiter", WK.hausfrageJetzt(alt), null);
  // Pflichtfeld nur, wenn Haeuser vorliegen; leer heisst keine Hausfrage; ein Haus ohne Thema erzwingt nichts
  const form = (l) => WK.definitionen("suchen", l).find((d) => d.function.name === "stand_merken").function.parameters;
  pruefe("ohne Haeuser freiwillig", (form({ letzteVorlage: [] }).required || []).includes("hausfrage"), false); pruefe("mit Haeusern Pflicht", form({ letzteVorlage: H }).required.includes("hausfrage")); pruefe("steht vorn", Object.keys(form({ letzteVorlage: H }).properties)[0], "hausfrage");
  pruefe("gleiche Felder", Object.keys(form({ letzteVorlage: H }).properties).sort(), Object.keys(form(null).properties).sort());
  pruefe("leer ist keine Hausfrage", WK.hausfrageLesen({ ids: [], vergleich: "nein", angaben: [], bewertungen: [] }), null);
  { const nurHaus = (art) => WK.zwang({}, lauf("buch das zweite", H, { nachrichtArt: art, artVomModell: art, hausfrage: { zug: 5, ...WK.hausfrageLesen({ ids: [K], vergleich: "nein", angaben: [], bewertungen: [] }) } }));
    pruefe("buch das zweite: kein Nachsehen", nurHaus("anweisung") === "haus_details", false); pruefe("Frage nach dem Haus: nachsehen", nurHaus("frage"), "haus_details"); }
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
