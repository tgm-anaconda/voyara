/* Drei Regeln fuer alles, was das Modell meldet (30.12.2026, Tom: "das muss in Zukunft besser werden")
 *   node agent/eingang-test.cjs [teil/teile] [--alle]
 * 1 Nichts geht still verloren: gemeldet und gesagt heisst uebernommen, nachgefragt oder offen gesagt.
 * 2 Nichts wird unnoetig gefragt: was im Stand steht, wird nicht noch einmal bestaetigt.
 * 3 Nichts anderes aendert sich mit.
 * Jedes Feld, viele Saetze, fuenf Staende, dazu je zwei Angaben in einem Satz und das Modell,
 * das den alten Stand wiederholt oder Werte erfindet. Offline. */
const vm = require("vm"), fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(fs.readFileSync(path.join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => globalThis.SEITE || 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null }); var Modell = { nachlesen: async () => null, erinnern: async () => null }; this.F = Flug; this.L = FLIGHTS;", ctx);
const { F } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const zug = async (du, args, frage, profil = {}, extra = {}) => { const gesagt = [];
  const l = { profil: { vonPerson: {}, flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: true, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }], ...extra };
  const k = { lauf: l, prot: [], notieren(e, d) { k.prot.push(e); }, logZeile() {}, sagen(t) { gesagt.push(t); }, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k);
  return { p: l.profil, l, k, codes: F.codeListe(l.profil.flugAb).slice().sort().join(","), offen: !WK.fahrplan(JSON.parse(JSON.stringify(l.profil)), { ...l, gefragtWie: {} }).fertig.flugAb, sagt: [...(l.annahmeOffen || []).map((x) => x.text), ...(l.abgeleitet || []).map((x) => x.satz), ...gesagt].join(" ") };
};

const ALLE = process.argv.includes("--alle"), VOLL = process.argv.includes("--voll"), KURZ = process.argv.includes("--kurz");
const S = (o) => ({ zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, personen: 2, typ: "hotel", artGenannt: true, flug: true, flugAb: "Hamburg", flugKlasse: "economy", verpflegung: "halb", maxPreis: 150, mindestbewertung: 4, flexibel: true,
  vonPerson: { zielId: true, monat: true, naechte: true, erwachsene: true, typ: true, flug: true, flugAb: true, flugKlasse: true, verpflegung: true, maxPreis: true, mindestbewertung: true }, ...o });
const LEER = { zielId: null, monat: null, naechte: null, erwachsene: null, kinder: null, typ: null, artGenannt: false, flug: null, flexibel: null, vonPerson: {} };
const STAENDE = {
  leer: { p: LEER }, voll: { p: S() }, tag: { p: S({ anreise: "2027-05-10", von: "2027-05-10", bis: "2027-05-17", flexibel: false }) },
  karten: { p: S({ anreise: "2027-05-10", von: "2027-05-10", bis: "2027-05-17", flexibel: false }), l: { letzteVorlage: ["h1", "h2", "h3"], gesehen: [] } },
  budget: { p: S({ maxPreis: null, budgetGesamt: 3000 }) },
  // Eine andere Frage ist offen, die Person antwortet aber auf etwas anderes
  gefragt: { p: S({ verpflegung: null }), l: { zuletztGefragt: "verpflegung", gefragtVorher: "verpflegung" }, frage: "Welche Verpflegung wünschst du dir?" },
  // Im Buchungsformular mit festem Tag
  kasse: { p: S({ anreise: "2027-05-10", von: "2027-05-10", bis: "2027-05-17", flexibel: false }), seite: "checkout" },
};
const hat = (p, id) => (p.kriterien || []).some((k) => k.id === id) || (p.ausstattung || []).includes(id);
// Feld: [Name, Saetze, Argumente, steht im Stand, was sich mitaendern darf]
const ZEIT = ["monat", "monate", "von", "bis", "anreise", "flexibel", "jahreszeit", "anreiseAb", "anreiseBis", "monatEgal"], WER = ["erwachsene", "kinder", "personen", "kinderAlter", "zimmer"], GELD = ["maxPreis", "budgetGesamt", "preisEgal", "budget"], WO = ["zielId", "zieleAuswahl", "zieleAus", "zieleErlaubt", "zielOffen", "richtung", "mindestGrad"];
const FELDER = [
  ["monat", ["im august", "august wäre gut", "wir wollen im august weg"], { monat: 8 }, (p) => p.monat === 8, ZEIT],
  ["tag", ["am 12. august", "anreise 12.8.", "los gehts am 12. aug", "ab dem 12. august"], { anreise: "2027-08-12" }, (p) => p.monat === 8 && /08-12/.test(p.anreise || p.von || ""), ZEIT],
  ["tag+monat", ["am 12. august", "anreise am 12.08."], { monat: 8, anreise: "2027-08-12" }, (p) => p.monat === 8 && /08-12/.test(p.anreise || ""), ZEIT],
  ["zeitraum", ["vom 12. bis 22. august", "12.8. bis 22.8.", "vom 12.8. - 22.8."], { von: "2027-08-12", bis: "2027-08-22" }, (p) => /08-12/.test(p.von || "") && p.naechte === 10, [...ZEIT, "naechte"]],
  ["naechte", ["10 nächte", "für 10 nächte", "10 tage", "zehn nächte"], { naechte: 10 }, (p) => p.naechte === 10, ["naechte", "bis"]],
  ["wochen", ["2 wochen", "zwei wochen", "für zwei wochen"], { wochen: 2 }, (p) => p.naechte === 14, ["naechte", "bis"]],
  ["erwachsene", ["3 erwachsene", "drei erwachsene", "wir sind 3 erwachsene"], { erwachsene: 3 }, (p) => p.erwachsene === 3, WER],
  ["familie", ["2 erwachsene und 1 kind, 6 jahre", "wir zwei und unsere tochter (6)"], { erwachsene: 2, kinder: 1, kinderAlter: [6] }, (p) => p.erwachsene === 2 && p.kinder === 1 && String(p.kinderAlter) === "6", WER],
  ["zimmer", ["2 zimmer", "zwei zimmer"], { zimmer: 2 }, (p) => p.zimmer === 2, ["zimmer"]],
  ["maxPreis", ["bis 200 euro pro nacht", "maximal 200€ die nacht", "höchstens zweihundert euro pro nacht"], { maxPreis: 200 }, (p) => p.maxPreis === 200, GELD],
  ["budget", ["insgesamt höchstens 2500 euro", "2500 € für die ganze reise"], { budgetGesamt: 2500 }, (p) => p.budgetGesamt === 2500, GELD],
  ["preisEgal", ["preis ist egal", "der preis spielt keine rolle"], { preisEgal: true }, (p) => p.preisEgal === true && !p.maxPreis && !p.budgetGesamt, GELD],
  ["preisGuenstig", ["das billigste für uns", "so günstig wie möglich"], { preisGuenstig: true }, (p) => p.preisGuenstig === true && !p.maxPreis && !p.budgetGesamt, [...GELD, "preisGuenstig"]],
  ["noteGut", ["möglichst gut bewertet"], { bewertungGut: true }, (p) => p.bewertungGut === true, ["mindestbewertung", "bewertungEgal", "bewertungGut", "kriterien"]],
  ["hoechstensGrad", ["höchstens 15 grad", "es soll höchstens 15 grad warm sein"], { richtung: "kalt", hoechstensGrad: 15 }, (p) => p.mindestGrad === 15, WO],
  ["note", ["mindestens 4,5 bewertung", "bewertung ab 4,5"], { mindestbewertung: 4.5 }, (p) => p.mindestbewertung === 4.5, ["mindestbewertung", "bewertungEgal"]],
  ["noteEgal", ["bewertung ist egal"], { bewertungEgal: true }, (p) => p.bewertungEgal === true && !p.mindestbewertung, ["mindestbewertung", "bewertungEgal"]],
  ["sterne", ["mindestens 4 sterne", "ab vier sterne"], { mindestSterne: 4 }, (p) => p.mindestSterne === 4, ["mindestSterne", "sterneGenau", "bewertungEgal"]],
  ["strand", ["höchstens 1 km zum strand", "maximal 1000 meter zum strand"], { maxStrandMeter: 1000 }, (p) => p.maxStrand != null || p.maxStrandMeter === 1000, ["maxStrand", "maxStrandMeter", "strandEgal"]],
  ["verpflegung", ["all inclusive", "mit all inclusive bitte"], { verpflegung: "ai" }, (p) => p.verpflegung === "ai", ["verpflegung", "verpflegungEgal", "typ", "artEgal"]],
  ["fruehstueck", ["nur frühstück", "mit frühstück"], { verpflegung: "fruehstueck" }, (p) => p.verpflegung === "fruehstueck", ["verpflegung", "verpflegungEgal"]],
  ["verpflEgal", ["verpflegung ist egal"], { verpflegungEgal: true }, (p) => p.verpflegungEgal === true && !p.verpflegung, ["verpflegung", "verpflegungEgal"]],
  ["wohnung", ["eine ferienwohnung", "ein apartment"], { typ: "apartment" }, (p) => p.typ === "apartment", ["typ", "artEgal", "verpflegung", "verpflegungEgal", "mindestSterne"]],
  ["beides", ["hotel oder ferienwohnung ist mir egal", "beides geht, hotel und ferienwohnung"], { artEgal: true }, (p) => p.artEgal === true && !p.typ, ["typ", "artEgal"]],
  ["ohneFlug", ["ohne flug", "wir brauchen keinen flug"], { flug: false }, (p) => p.flug === false, ["flug", "flugAb", "flugKlasse", "flugAbEgal", "flugAbAuswahl"]],
  ["mitFlug", ["mit flug", "flug bitte dazu"], { flug: true }, (p) => p.flug === true, ["flug"]],
  ["flugAb", ["ab köln", "von köln aus", "abflug köln"], { flugAb: "Köln" }, (p) => p.flugAb === "Köln", ["flug", "flugAb", "flugAbEgal", "flugAbAuswahl"]],
  ["flugAb2", ["ab köln und düsseldorf"], { flugAbAuswahl: ["Köln", "Düsseldorf"] }, (p) => /Köln/.test(p.flugAb) && /Düsseldorf/.test(p.flugAb), ["flug", "flugAb", "flugAbEgal", "flugAbAuswahl"]],
  ["klasse", ["business class", "in der business"], { flugKlasse: "business" }, (p) => p.flugKlasse === "business", ["flugKlasse", "flug"]],
  ["koffer", ["mit koffer", "mit aufgabegepäck"], { flugKoffer: true }, (p) => p.flugKoffer === true, ["flugKoffer", "flug"]],
  ["direkt", ["nur direktflüge", "ohne umsteigen"], { flugStopps: "direkt" }, (p) => p.flugStopps === "direkt", ["flugStopps", "flug"]],
  ["flugzeit", ["morgens fliegen", "am liebsten früh fliegen"], { flugZeit: "frueh" }, (p) => p.flugZeit === "frueh", ["flugZeit", "flug"]],
  ["ziel", ["nach mallorca", "mallorca"], { ziel: "mallorca" }, (p) => p.zielId === "mallorca" || (p.zieleAuswahl || []).includes("mallorca"), WO],
  ["ziele", ["mallorca oder sardinien", "nach mallorca oder sardinien"], { zieleAuswahl: ["mallorca", "sardinien"] }, (p) => ["mallorca", "sardinien"].every((z) => (p.zieleAuswahl || []).includes(z)), WO],
  ["ohneZiel", ["nicht nach mallorca", "auf keinen fall mallorca"], { zieleAus: ["mallorca"] }, (p) => (p.zieleAus || []).includes("mallorca"), WO],
  ["zielEgal", ["region ist mir egal", "das ziel ist egal"], { zielOffen: true }, (p) => !p.zielId && p.zielOffen === true, WO],
  ["warm", ["eher warm", "irgendwo wo es warm ist"], { richtung: "warm" }, (p) => p.richtung === "warm", WO],
  ["grad", ["mindestens 25 grad", "es soll mindestens 25 grad warm sein"], { richtung: "warm", mindestGrad: 25 }, (p) => p.mindestGrad === 25, WO],
  ["ruhe", ["ruhe ist mir wichtig", "es soll ruhig sein"], { wuensche: ["ruhe"] }, (p) => hat(p, "ruhe"), []],
  ["sauber", ["sauberkeit ist mir wichtig"], { wuensche: ["sauberkeit"] }, (p) => hat(p, "sauberkeit"), []],
  ["pool", ["es muss einen pool haben", "nur mit pool"], { ausstattung: ["pool"], ausstattung_filter: "filtern" }, (p) => (p.ausstattung || []).includes("pool"), ["ausstattung"]],
  ["wlan", ["gutes wlan wäre wichtig"], { wuensche: ["wlan"] }, (p) => hat(p, "wlan"), []],
  ["haustier", ["mein hund kommt mit"], { ausstattung: ["petsAllowed"], ausstattung_filter: "fragen" }, (p) => hat(p, "petsAllowed") || hat(p, "haustiere"), ["ausstattung"]],
  ["jahreszeit", ["im sommer", "irgendwann im sommer"], { jahreszeit: "sommer" }, (p) => p.jahreszeit === "sommer" || [6, 7, 8].includes(p.monat), ZEIT],
  ["monate", ["juli oder august", "im juli oder august"], { monate: [7, 8] }, (p) => (p.monate || []).join() === "7,8", ZEIT],
  ["frueh", ["frühestens am 12. august"], { anreiseAb: "2027-08-12" }, (p) => /08-12/.test(p.anreiseAb || "") && (!p.monat || p.monat >= 8), ZEIT],
  ["spaet", ["spätestens am 12. august"], { anreiseBis: "2027-08-12" }, (p) => /08-12/.test(p.anreiseBis || ""), ZEIT],
  ["personen", ["wir sind zu viert", "vier leute"], { personenGesamt: 4 }, (p) => (p.erwachsene || 0) + (p.kinder || 0) === 4 || p.personen === 4 || p.personenGesamt === 4, [...WER, "personenGesamt"]],
  ["laenger", ["eine woche länger", "1 woche länger"], { dauer_aenderung: { art: "laenger", zahl: 1, einheit: "wochen" } }, (p) => p.naechte === 14, ["naechte", "bis"]],
  ["nichtsMehr", ["ich brauche nichts besonderes"], { ausstattungEgal: true }, (p) => p.ausstattungEgal === true || (p.kriterien || []).length > 0, ["ausstattungEgal"]],
  ["monatEgal", ["der monat ist mir egal", "such du den monat aus"], { monatUeberlassen: true }, (p, r) => p.monatEgal === true || p.monat != null || r.k.prot.includes("jahreszeit_gefragt"), ZEIT],
  ["strandEgal", ["die nähe zum strand ist egal"], { strandEgal: true }, (p) => p.strandEgal === true && !p.maxStrandMeter, ["maxStrand", "maxStrandMeter", "strandEgal"]],
  ["wlanFrei", ["wlan muss inklusive sein"], { wlanInklusive: true }, (p) => p.wlanInklusive === true, ["wlanInklusive"]],
  ["abEgal", ["abflughafen ist egal", "von wo wir fliegen ist egal"], { flugAbEgal: true }, (p) => p.flugAbEgal === true, ["flug", "flugAb", "flugAbEgal", "flugAbAuswahl"]],
  ["unbekannt", ["ein billardtisch wäre toll"], { wunsch_unbekannt: ["billardtisch"] }, (p, r) => /billard/i.test(JSON.stringify([p, r.l, r.gesagt])), []],
  ["wohnort", ["wir wohnen in bielefeld", "ich komme aus bielefeld"], { wohnort: { name: "Bielefeld", lat: 52.02, lon: 8.53 } }, (p) => !!p.flugAb, ["flug", "flugAb", "flugAbEgal", "flugAbAuswahl"]],
  ["anzahl", ["zeig mir 5 vorschläge", "5 häuser bitte"], { anzahlVorschlaege: 5 }, (p) => p.anzahlVorschlaege === 5, ["anzahlVorschlaege", "vorgehen"]],
];
const BEOB = [...ZEIT, ...WER, ...GELD, ...WO, "naechte", "typ", "artEgal", "verpflegung", "verpflegungEgal", "flug", "flugAb", "flugKlasse", "flugKoffer", "flugStopps", "flugZeit", "mindestbewertung", "bewertungEgal", "mindestSterne", "maxStrand", "strandEgal", "anzahlVorschlaege", "vorgehen", "ausstattung"];
const norm = (v) => (v == null || v === false || (Array.isArray(v) && !v.length) ? null : v);
// Ohne Bezug keine Aenderung; "ne" ist nur vorn erlaubt, wo schon etwas steht
const VOR = { leer: ["", "ich hätte gern ", "ach und "], sonst: ["", "lieber ", "doch lieber ", "ne ", "ach und "] };
const funde = {}; let faelle = 0;
const fund = (regel, stand, feld, du, was) => { schlecht++; ((funde[regel] ||= {})[feld] ||= []).push(`${stand} | ${du} | ${was}`); };
const kl = (x) => JSON.parse(JSON.stringify(x));
const fall = async (standName, namen, du, args, oks, darf, { echo, sollStand } = {}) => {
  if (standName === "leer" && /laenger/.test(namen)) return;   // laenger als was? Die Frage nach der Dauer kommt ohnehin
  faelle++; const st = STAENDE[standName], p0 = kl(st.p);
  let r, q; ctx.SEITE = st.seite || null; ctx.globalThis && (ctx.globalThis.SEITE = ctx.SEITE);
  try { r = await zug(du, kl(args), st.frage || null, kl({ ...p0, ...(sollStand || {}) }), st.l); q = WK.bestaetigungRueckfrage(r.p, r.l); } catch (e) { fund("0 Absturz", standName, namen, du, e.message.slice(0, 90)); return; }
  const frage = q?.satz || (r.l.datumWiderspruch && r.l.datumWiderspruch.satz) || r.kernfrage || null, ist = oks.every((ok) => ok(r.p, r));
  let sauber = true;
  if (!ist && !frage && !r.sagt) { sauber = false; fund("1 still verloren", standName, namen, du, (r.k.prot || []).filter((x) => /verworf|nicht|wartet|weg|sperr/.test(x)).join(",") || "keine Spur"); }
  // Gewollt: "nur noch dort oder auch weiter Kreta?"; ein erfundener Wert darf nachgefragt werden
  if (ist && frage && !/filter/.test(q?.schluessel || "") && !(/^Soll ich nur noch nach/.test(frage) && /ziele?\b/.test(namen)) && !/^erfunden/.test(namen) && !(standName === "leer" && /abEgal/.test(namen) && /mit Flug/.test(frage))) { sauber = false; fund("2 unnoetig gefragt", standName, namen, du, frage); }
  const mit = BEOB.filter((f) => !darf.includes(f) && JSON.stringify(norm(r.p[f])) !== JSON.stringify(norm(p0[f])));
  if (mit.length && standName !== "leer") { sauber = false; fund("3 anderes geaendert", standName, namen, du, mit.map((f) => `${f}: ${JSON.stringify(norm(p0[f]))} -> ${JSON.stringify(norm(r.p[f]))}`).join("; ") + (r.sagt ? " SAGT " + r.sagt.slice(0, 80) : "")); }
  if (sauber) gut++;
};
// Was das Modell gern mitschickt: den ganzen Stand noch einmal
const alsArgs = (p) => { const a = {}; for (const [f, g] of [["zielId", "ziel"], ["monat"], ["naechte"], ["erwachsene"], ["kinder"], ["typ"], ["flug"], ["flugAb"], ["flugKlasse"], ["verpflegung"], ["maxPreis"], ["budgetGesamt"], ["mindestbewertung"], ["anreise"]]) if (p[f] != null) a[g || f] = p[f]; return a; };
const ERFUNDEN = { monat: 9, naechte: 12, erwachsene: 4, maxPreis: 95, budgetGesamt: 4550, mindestbewertung: 3.7, flugKlasse: "premium", verpflegung: "voll", flugAb: "Berlin", typ: "apartment", anreise: "2027-09-03", mindestGrad: 31, mindestSterne: 5, zimmer: 3, anzahlVorschlaege: 4 };
/* Vollstaendig: Kommt ein Feld dazu, das hier niemand prueft, wird der Test rot. Mit Grund ausgenommen: */
const ANDERSWO = { selbst_genannt: "Beleg", belege: "Beleg", unsicher: "Beleg", frage_beantwortet: "Einordnung", nachricht_art: "Einordnung", unbestimmt: "Einordnung", hausfrage: "hausfrage-test", faq_eintrag: "Antworttext",
  aktionen: "aktionen-test", ausweiten: "Eingrenzen-Szenen", vorgaben_weg: "Eingrenzen-Szenen", ziele_ersetzen: "mehrfach-test", will_neue_auswahl: "Szenen neue Haeuser", anders_als_gezeigte: "Szenen neue Haeuser", gezeigte_erlaubt: "Szenen neue Haeuser",
  bestaetigt: "Zusage, eigene Tests", weiter: "Ablauf", beratung: "Ablauf", vorgehen: "Ablauf", zimmerTyp: "Hausseite", flugSuche: "flug-lauf", reisende: "kasse-lauf" };
const vollstaendig = () => {
  const def = WK.alleDefinitionen().map((x) => x.function || x).find((x) => x.name === "stand_merken"), da = new Set(FELDER.flatMap((x) => Object.keys(x[2])));
  for (const f of Object.keys(def.parameters.properties)) if (!da.has(f) && !ANDERSWO[f]) fund("4 Feld ohne Pruefung", "-", f, "-", "in FELDER aufnehmen oder in ANDERSWO begruenden");
};
// Die Reisedaten aendern sich auch ueber ein zweites Werkzeug: Tag, Zeitraum und Dauer muessen danach zusammenpassen
const reisedaten = async () => {
  for (const st of ["voll", "tag", "budget"]) for (const a of [{ anreise: "2027-05-14" }, { anreise: "2027-08-12" }, { monat: 8 }, { naechte: 10 }, { anreise: "2027-05-14", naechte: 5 }, { wochen: 2 }, { monat: 8, anreise: "2027-08-12", naechte: 3 }]) {
    faelle++; ctx.SEITE = null; const p = kl(STAENDE[st].p), soll = { ...p, ...a };
    const k = { lauf: { profil: p, protokoll: [], gespraech: [{ role: "user", content: a.wochen ? "zwei wochen" : "ändern" }] }, notieren() {}, standAnzeigen() {}, sichern() {}, sagen() {}, sperreAn() {}, sperreAus() {} };
    try { await WK.werkzeuge.reisedaten_aendern.call(WK, { ...a }, k, 1); } catch (e) { fund("0 Absturz", st, "reisedaten", JSON.stringify(a), e.message.slice(0, 90)); continue; }
    const n = a.wochen ? 14 : soll.naechte, tag = a.anreise || (a.monat ? null : p.anreise) || null;
    const bis = tag ? new Date(new Date(tag + "T12:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10) : null;
    const ist = [p.naechte, p.monat, p.anreise || null, p.von || null, p.bis || null], ok = [n, tag ? Number(tag.slice(5, 7)) : (a.monat || 5), tag, tag, bis];
    if (JSON.stringify(ist) === JSON.stringify(ok) && !!p.flexibel === !tag) gut++; else fund("3 anderes geaendert", st, "reisedaten_aendern", JSON.stringify(a), JSON.stringify(ist) + " statt " + JSON.stringify(ok) + " flexibel " + p.flexibel);
  }
};
(async () => {
  const [teil, teile] = (process.argv[2] || "1/1").split("/").map(Number); let nr = 0;
  const dran = () => nr++ % teile === teil - 1;
  for (const st of Object.keys(STAENDE)) {
    for (const [n, saetze, args, ok, darf] of FELDER) for (const s of saetze) for (const v of st === "leer" ? VOR.leer : VOR.sonst) {
      if (dran()) await fall(st, n, v + s, args, [ok], darf);
      if (st !== "leer" && v !== "ne " && dran()) await fall(st, n + " + Echo", v + s, { ...alsArgs(STAENDE[st].p), ...args }, [ok], darf);
    }
    // Zwei Angaben in einem Satz
    for (let i = 0; i < FELDER.length; i++) for (let j = 0; j < FELDER.length; j++) {
      if (i === j) continue;
      if (KURZ && (i * 7 + j) % 9 !== Object.keys(STAENDE).indexOf(st) % 9) continue;
      if (!KURZ && !VOLL && !["leer", "voll", "kasse"].includes(st) && (i + j) % 4 !== Object.keys(STAENDE).indexOf(st) % 4) continue;   // ein festes Viertel, --voll prueft alle
      const A = FELDER[i], B = FELDER[j];
      if ([A[0], B[0]].includes("ohneFlug") && [A[0], B[0]].some((x) => /^(direkt|koffer|flugzeit|klasse|flugAb2?|mitFlug)$/.test(x))) continue;   // widerspricht sich
      if (Object.keys(A[2]).some((k) => k in B[2] && k !== "wuensche" && k !== "ausstattung") || (A[4].length && A[4].some((x) => B[4].includes(x) && x !== "flug"))) continue;
      const args = { ...A[2], ...B[2] }; if (A[2].wuensche && B[2].wuensche) args.wuensche = [...A[2].wuensche, ...B[2].wuensche]; if (A[2].ausstattung && B[2].ausstattung) args.ausstattung = [...A[2].ausstattung, ...B[2].ausstattung];
      if (dran()) await fall(st, `${A[0]} & ${B[0]}`, `${st === "leer" ? "" : "lieber "}${A[1][0]} und ${B[1][0]}`, args, [A[3], B[3]], [...A[4], ...B[4]]);
    }
  }
  // Erfindet das Modell einen Wert, den niemand gesagt hat, bleibt der Stand, und niemand wird damit belaestigt
  for (const st of ["voll", "tag", "karten", "budget"]) for (const [f, w] of Object.entries(ERFUNDEN)) for (const du of ["ja passt", "economy", "nein das wars", "ruhe wäre noch gut", "zeig mir die häuser"]) if (dran()) await fall(st, `erfunden ${f}`, du, { [f]: w }, [(p) => JSON.stringify(norm(p[f])) === JSON.stringify(norm(STAENDE[st].p[f]))], []);
  if (teil === 1) { vollstaendig(); await reisedaten(); }
  const sum = {};
  for (const [r, x] of Object.entries(funde)) { const n = Object.values(x).reduce((a, b) => a + b.length, 0); console.log(`\n== ${r}: ${n}`); for (const [f, l] of Object.entries(x).sort((a, b) => b[1].length - a[1].length).slice(0, ALLE ? 999 : 40)) { console.log(` ${f} (${l.length})`); for (const z of l.slice(0, ALLE ? 99 : 2)) console.log("    " + z.slice(0, 260)); } sum[r] = n; }
  console.log(`${gut} richtig, ${schlecht} falsch (${faelle} Faelle)`); process.exit(schlecht ? 1 : 0);
})();
