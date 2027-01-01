/* Toms Lauf mit v608 (31.12.2026), ohne Modell und ohne Kosten.
 *
 *   node agent/lauf608-test.cjs
 *
 * 1 Ein genannter Tag geht vor einer erfundenen Frist, der Monat zieht mit.
 * 2 "ist notiert" und "verschoben" nur, wenn es im Stand steht.
 * 3 Von zwei Flughaefen wird nur der moegliche bestaetigt.
 * 4 Was die Person auf der Seite aendert, wird erfragt und uebernommen.
 * 5 Jeder von Hand geschriebene Gaestesatz hat ein Urteil (Lob, Kritik, weder noch). */
const vm = require("vm"), fs = require("fs"), path = require("path"), { WK, KN, ctx } = require("./satzbank-daten.cjs").laden();
vm.runInContext(fs.readFileSync(path.join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var SEITE = []; var Werkzeuge = new Proxy({ seite: () => 'results', zustand: () => ({}), seitenAuswahl: () => SEITE.map((x) => ({ ...x, schluessel: x.art + '=' + x.wert })) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const kern = (l) => ({ lauf: l, prot: [], gesagt: [], notieren(e, d) { this.prot.push(e); }, logZeile() {}, sagen(s) { this.gesagt.push(s); }, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} });
const zug = async (du, args, profil = {}, frage = null) => {
  const l = { profil: { vonPerson: {}, flug: true, zielId: "kreta", monat: 3, naechte: 6, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: false, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }] };
  const k = kern(l); await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k);
  return { p: l.profil, l, k, tag: [l.profil.monat, l.profil.anreise || l.profil.von || null], frist: l.profil.anreiseAb || l.profil.anreiseBis || null, sagt: [...(l.annahmeOffen || []).map((x) => x.text), ...(l.abgeleitet || []).map((x) => x.satz)].join(" ") };
};
(async () => {
  // 1 Datum: Toms Saetze mit den aufgezeichneten Antworten des Modells
  const ostern = await zug("wie gesagt gerne einen tag nach ostern", { anreise: "2027-03-29", anreiseAb: "2027-04-11" }, { monat: null });
  pruefe("ein Tag nach Ostern", [ostern.tag, ostern.frist], [[3, "2027-03-29"], null]);
  const tag29 = { anreise: "2027-03-29", von: "2027-03-29", bis: "2027-04-04" };
  pruefe("doch lieber einen tag später", (await zug("nach doch lieber einen tag später", { anreise: "2027-03-30" }, tag29)).tag, [3, "2027-03-30"]);
  pruefe("... auch wenn der Monat schon falsch steht", (await zug("nach doch lieber einen tag später", { anreise: "2027-03-30" }, { ...tag29, monat: 4, anreiseAb: "2027-04-11" })).tag, [3, "2027-03-30"]);
  // Ueber die Monatsgrenze, in beide Richtungen
  for (const [du, alt, neu] of [["lieber einen tag später", "2027-03-31", "2027-04-01"], ["eine woche später bitte", "2027-03-29", "2027-04-05"], ["doch drei tage früher", "2027-04-02", "2027-03-30"], ["können wir zwei tage eher los", "2027-05-01", "2027-04-29"], ["verschieb das um eine woche nach hinten", "2027-06-28", "2027-07-05"]]) {
    const m = Number(alt.slice(5, 7)); pruefe(`"${du}" ab ${alt}`, (await zug(du, { anreise: neu }, { monat: m, anreise: alt, von: alt })).tag, [Number(neu.slice(5, 7)), neu]);
  }
  // Ohne Verschieben bleibt der Monat, wie bisher
  for (const du of ["ja passt", "wir sind zu zweit", "geht das auch später?", "später am abend essen wäre toll", "mein bruder kommt später nach"]) pruefe(`"${du}" ändert den Monat nicht`, (await zug(du, { anreise: "2027-04-08" }, tag29)).tag[0], 3);
  // Eine selbst genannte Frist bleibt
  for (const [du, a] of [["frühestens ab dem 5. märz", { anreiseAb: "2027-03-05" }], ["spätestens am 20. märz", { anreiseBis: "2027-03-20" }]]) pruefe(`"${du}" bleibt Frist`, (await zug(du, a, { flexibel: true })).frist, Object.values(a)[0]);
  // Vor der Suche: Tag und Monat gegeneinander
  { const l = { profil: { monat: 4, anreise: "2027-03-29" }, protokoll: [] }, k = kern(l), h = WK.zeitKonfliktHalt(k, l.profil);
    pruefe("Frage vor der Suche", [!!h, k.gesagt[0], l.chips], [true, "Bevor ich suche: Als Anreise habe ich den 29. März, als Reisemonat aber April. Möchtest du im März oder im April reisen?", ["Im März", "Im April"]]);
    pruefe("nur einmal", WK.zeitKonfliktHalt(k, l.profil), null);
    pruefe("ohne Widerspruch keine Frage", WK.zeitKonfliktHalt(kern({}), { monat: 3, anreise: "2027-03-29" }), null); }

  // 2 Bestaetigungen
  const P = { monat: 3, anreise: "2027-03-29", von: "2027-03-29", bis: "2027-04-04" };
  for (const [s, soll] of [["Ich habe die Anreise auf den 30. März verschoben.", true], ["Ich habe die Anreise auf den 29. März verschoben.", false], ["Der 30. März ist notiert.", true], ["Der 29. März ist notiert.", false], ["Soll ich auf den 30. März umstellen?", false], ["Am 30. März ist es meist mild.", false]]) pruefe(`unbelegter Tag: ${s}`, WK.tagUnbelegt(s, P), soll);
  for (const [s, soll] of [["Hamburg und Dortmund sind als Abflughäfen notiert.", true], ["Ich habe die Reise verschoben.", true], ["Ich habe daran nichts geändert.", true], ["Das ist noch nicht notiert.", false], ["Die Preise sind im März niedriger.", false]]) if (soll !== true || !/nichts/.test(s)) pruefe(`Quittung: ${s}`, WK.QUITTUNG.test(s), soll);

  // 3 Hamburg oder Dortmund
  const hh = await zug("gerne von hamburg oder dortmund", { flugAb: "Hamburg, Dortmund" }, {}, "flugAb");
  pruefe("nur Hamburg im Stand", hh.p.flugAb, "Hamburg"); pruefe("Satz", /Hamburg ist notiert\. Ab Dortmund gibt es auf Voyara leider keine Flüge\./.test(hh.sagt) ? true : hh.sagt);

  for (const [du, m] of [["dortmund oder hamburg", { flugAbAuswahl: ["Hamburg"] }], ["von Hamburg und auch ab Dortmund", { flugAb: "Hamburg" }]]) { const x = await zug(du, m, {}, "flugAb"); pruefe(`"${du}"`, [x.p.flugAb, (x.sagt.match(/Ab Dortmund gibt es/g) || []).length], ["Hamburg", 1]); }
  { const x = await zug("ab hamburg bitte, ich wohne in dortmund", { flugAb: "Hamburg" }, {}, "flugAb"); pruefe("Wohnort ist kein Abflugwunsch", /Dortmund gibt es/.test(x.sagt), false); }

  // 4 Aenderung auf der Seite
  const seite = (...x) => { ctx.__x = x; vm.runInContext("SEITE = __x", ctx); }, R = (id) => ({ art: "region", wert: id, label: ctx.ZIEL_NACH_ID?.[id]?.name || vm.runInContext(`ZIEL_NACH_ID[${JSON.stringify(id)}].name`, ctx) });
  const mit = (l) => l.map((x) => ({ ...x, schluessel: `${x.art}=${x.wert}` }));
  const klick = (vor, nach, profil) => { const l = { profil: { vonPerson: {}, typ: "hotel", artGenannt: true, monat: 3, ...profil }, protokoll: [], zugSeit: 1, seiteStandNachAgent: mit(vor) }; seite(...nach); WK.seiteDiffMerken(l, mit(nach)); const k = kern(l); return { l, k, halt: WK.seiteAenderungHalt(k, l.profil) }; };
  const drei = ["kreta", "marrakesch", "mallorca"];
  { const x = klick(drei.map(R), [R("kreta"), R("mallorca")], { zieleAuswahl: drei.slice() });
    pruefe("Marrakesch abgewählt: Frage", x.k.gesagt[0], "Bevor ich suche: Du hast auf der Seite Marrakesch abgewählt. Soll das so bleiben?");
    pruefe("Chips", x.l.chips, ["Ja, so lassen", "Nein, wie vorher"]);
    WK.seiteAenderungUebernehmen(x.l.profil, x.l.seitenAuswahlOffen); pruefe("Ja: draußen", [WK.zielListe(x.l.profil), x.l.profil.zieleAus], [["kreta", "mallorca"], ["marrakesch"]]); }
  pruefe("hin und zurück: keine Frage", klick(drei.map(R), drei.map(R), { zieleAuswahl: drei }).halt, null);
  { const x = klick([R("kreta")], [R("kreta"), R("mallorca")], { zielId: "kreta" }); pruefe("Region dazu: Frage", x.k.gesagt[0], "Bevor ich suche: Du hast auf der Seite Mallorca ausgewählt. Soll das so bleiben?");
    WK.seiteAenderungUebernehmen(x.l.profil, x.l.seitenAuswahlOffen); pruefe("Ja: beide", WK.zielListe(x.l.profil).sort(), ["kreta", "mallorca"]); }
  { const pool = { art: "ausstattung", wert: "pool", label: "Pool" }, x = klick([pool, R("kreta")], [R("kreta")], { zielId: "kreta", ausstattung: ["pool"] }); pruefe("Pool abgewählt: Frage", /Pool abgewählt/.test(x.k.gesagt[0] || "")); WK.seiteAenderungUebernehmen(x.l.profil, x.l.seitenAuswahlOffen); pruefe("Ja: Pool raus", x.l.profil.ausstattung, []); }
  pruefe("nichts geändert: keine Frage", klick([R("kreta")], [R("kreta")], { zielId: "kreta" }).halt, null);

  // 5 Kein Gaestesatz ohne Urteil
  const fehlt = vm.runInContext(`(() => { const da = new Set(), ohne = new Set(); for (const h of [...HOTELS, ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])]) for (const r of h.reviews || []) for (const x of aspektSaetzeAusText({ ...r, vonHand: true }, h)) { da.add(x.text + "|" + x.id); if (SATZ_URTEIL[x.text]?.[x.id] === undefined) ohne.add(x.text + " | " + x.id); } return { da: da.size, ohne: [...ohne] }; })()`, ctx);
  pruefe("Sätze gefunden", fehlt.da > 80 ? true : fehlt.da); pruefe("Sätze ohne Urteil", fehlt.ohne, []);
  const wert = (t, id) => vm.runInContext(`(aspektSaetzeAusText({ text: ${JSON.stringify(t)}, rating: 4 }, HOTELS[0]).find((x) => x.id === ${JSON.stringify(id)}) || {}).wertung ?? null`, ctx);
  pruefe("Nebenkosten sind Kritik", wert("Getränke und Spa treiben die Rechnung nach oben.", "getraenke"), -1); pruefe("Stille ist Lob", wert("Nachts hört man wirklich nichts.", "ruhe"), 1);
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
