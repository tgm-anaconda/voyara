/* Einordnung der Kontrolllesung (02.01.2027, Tom): Wunsch, Frage, frueher, andere oder
   Feststellung. Ist es kein Wunsch und die erste Lesung will trotzdem etwas aendern, darf
   nichts still umgestellt werden: Der Agent fragt, "Ja" setzt genau diesen Wert.
   Ist es ein Wunsch, darf keine Rueckfrage dazukommen. Kostenlos, ohne Modell. */
const vm = require("vm"), { WK, KN, ctx } = require("./satzbank-daten.cjs").laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung;", ctx);
const J = JSON.stringify, c = (x) => (x == null ? x : JSON.parse(J(x))), n = () => {}, BASIS = c(KN.lauf || {});
const V = { monat: 6, naechte: 7, erwachsene: 2, kinder: 0, personen: 2, typ: "hotel", artGenannt: true, flug: true, flugAb: "Hamburg", zielId: "kreta", verpflegung: "fruehstueck", maxPreis: 150, mindestbewertung: 4 };
// Thema: [Wort im Satz, erste Lesung als Feld, als Aktion, Kontrolle, Feld im Stand, neuer Wert, was die Ja-Antwort setzt]
const TH = {
  flugAb: ["ab köln", { flugAb: "Köln" }, ["flugAb", "Koeln"], { flugAb: { orte: ["köln"], egal: false } }, "flugAb", /^Köln/],
  ziel: ["nach sardinien", { ziel: "sardinien" }, ["ziel", "sardinien"], { ziel: { orte: ["sardinien"], offen: false } }, "zielId", "sardinien"],
  zeit: ["im august", { monat: 8 }, ["monat", "8"], { zeit: { monat: 8 } }, "monat", 8],
  dauer: ["14 nächte", { naechte: 14 }, ["naechte", "14"], { dauer: { naechte: 14 } }, "naechte", 14],
  reisende: ["3 erwachsene", { erwachsene: 3 }, ["erwachsene", "3"], { reisende: { erwachsene: 3, kinder: 0 } }, "erwachsene", 3],
  verpflegung: ["all inclusive", { verpflegung: "ai" }, ["verpflegung", "ai"], { verpflegung: { verpflegung: "ai" } }, "verpflegung", "ai"],
  art: ["eine ferienwohnung", { typ: "apartment" }, ["typ", "apartment"], { unterkunft: { typ: "ferienwohnung" } }, "typ", "apartment"],
  preis: ["bis 200 euro pro nacht", { maxPreis: 200 }, ["maxPreis", "200"], { preis: { betrag: 200, fuer: "nacht", art: "grenze" } }, "maxPreis", 200],
  bewertung: ["mindestens note 4,5", { mindestbewertung: 4.5 }, ["mindestbewertung", "4.5"], { bewertung: { note: 4.5, art: "note" } }, "mindestbewertung", 4.5],
  flug: ["ohne flug", { flug: false }, ["flug", "false"], { flug: { flug: false } }, "flug", false],
};
const SATZ = { andere: (w) => `meine nachbarn machen das immer so, ${w}`, frueher: (w) => `letztes mal hatten wir ${w}, das war super`, feststellung: (w) => `${w} ist ja auch sehr beliebt`, frage: (w) => `wie ist das denn ${w}`, wunsch: (w) => `wir möchten doch lieber ${w}` };
const FRAGE = { flugAb: "Von welchem Flughafen möchtest du fliegen?", ziel: "Hast du schon ein Ziel im Kopf?", zeit: "Wann möchtest du ungefähr losfliegen?", dauer: "Wie lange soll die Reise werden?", reisende: "Wer reist mit?", verpflegung: "Welche Verpflegung soll es sein?", art: "Soll es ein Hotel werden oder eine Ferienwohnung?", preis: "Hast du beim Preis eine feste Grenze?", bewertung: "Wie gut sollen die Gästebewertungen mindestens sein?", flug: "Soll ein Flug dazu?" };
let gut = 0; const schlecht = [], zahl = {};
async function zug(du, prof, erste, ko, gef, nach) {
  const bot = gef ? FRAGE[gef] : "Ich habe dir drei Häuser herausgesucht. Möchtest du zu einem mehr erfahren?", p = { vonPerson: {}, ...c(prof) };
  const l = { ...c(BASIS), profil: p, protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [{ rolle: "bot", text: bot }], nachrichtArt: "antwort", runde: 1, zugSeit: 77, log: [], gefragt: gef, zuletztGefragt: gef, gefragtVorher: gef, antwortAuf: gef, chips: [], chipFest: null, erinnert: null, gespraech: [{ role: "assistant", content: bot }, { role: "user", content: du }] };
  const k = { lauf: l, notieren(e, d) { l.protokoll.push({ ereignis: e, ...d }); }, freigabe: () => "suchen", darf: () => false, standKurz: () => "", logZeile: n, sagen: n, standAnzeigen: n, sichern: n, antwortWerten: n, gespraechPush: n, sagenUndMerken: n, standFuerModell: () => "" };
  KN.lauf = l;
  ctx.__l = async (q) => (q.thema === "kontrolle" ? c(ko) : c(Object.values(nach?.kurz || {})[0] ?? null));
  ctx.__e = async (q) => { if (!nach?.dritter) return null; const F = Object.keys(q.werkzeug.function.parameters.properties); return Object.fromEntries(F.map((f) => [f, nach.dritter[f] ?? null])); };
  vm.runInContext("var Modell = { nachlesen: (x) => __l(x), erinnern: (x) => __e(x) };", ctx);
  ctx.AB.nachlesenStarten(k, du); if (gef) { WK.fahrplanChipLesen(k, gef, du); WK.antwortSelbstLesen?.(k, gef, du); }
  await WK.werkzeuge.stand_merken.call(WK, c(erste), k);
  return { p, l, fr: WK.bestaetigungRueckfrage(p, l) };
}
const passt = (soll, x) => (soll instanceof RegExp ? soll.test(String(x || "")) : J(x ?? null) === J(soll));
(async () => {
  const ohne = { zielId: ["zielId"], flugAb: ["flugAb"], erwachsene: ["erwachsene", "kinder", "personen"], typ: ["typ", "artGenannt"] };
  for (const [th, [wort, feld, akt, kon, f, neu]] of Object.entries(TH)) for (const stand of ["voll", "leer"]) for (const form of ["feld", "ersetzen", "dazu"]) for (const gef of [null, th]) for (const art of Object.keys(SATZ)) for (const richtig of [true, false]) {
    if (form === "dazu" && !["flugAb", "ziel"].includes(th) || gef && stand === "voll" && form === "dazu") continue;
    const prof = stand === "voll" ? V : Object.fromEntries(Object.entries(V).filter(([x]) => !(ohne[f] || [f]).includes(x)));
    const erste = form === "feld" ? { ...feld, nachricht_art: "antwort" } : { aktionen: [{ was: akt[0], art: form, werte: [akt[1]] }] };
    const kt = th === "art" ? "unterkunft" : th, du = SATZ[art](wort), sagt = richtig ? art : art === "wunsch" ? "feststellung" : null;
    if (!sagt) continue;
    const ko = { einordnung: { [kt]: sagt }, frage_beantwortet: "unklar", angaben: sagt === "wunsch" ? kon : richtig ? {} : kon };
    let r; try { r = await zug(du, prof, erste, ko, gef, { kurz: { x: kon[kt] }, dritter: feld }); } catch (e) { schlecht.push(`ABSTURZ ${th} ${e.message}`); continue; }
    const jetzt = r.p[f] ?? null, alt = prof[f] ?? null, still = J(jetzt) !== J(alt), name = `${th}/${stand}/${form}/${gef ? "gefragt" : "frei"}/${art}${richtig ? "" : " falsch eingeordnet"}`;
    const w = r.fr?.wirkung?.[r.fr.chips?.[0]] || {}, ja = form === "dazu" && stand === "voll" ? true : passt(neu, w[f]);
    let u;
    if (sagt === "wunsch") u = form === "dazu" ? "gilt" : passt(neu, jetzt) ? (r.fr ? "gilt, fragt unnoetig" : "gilt") : r.fr ? "fragt" : "NICHT UEBERNOMMEN";
    else u = still ? "STILL UMGESTELLT" : r.fr ? (ja ? "fragt, Ja setzt" : `FRAGT FALSCH ${J(w)}`) : "ohne Frage verworfen";
    if (sagt !== "wunsch" && r.fr && !/auch für deine Reise/.test(r.fr.satz)) u = `FALSCHER WORTLAUT ${r.fr.satz}`;
    const gruppe = sagt === "wunsch" ? "Wunsch" : richtig ? "kein Wunsch" : "Wunsch, falsch eingeordnet";
    ((zahl[gruppe] ||= {})[u.replace(/ \{.*/, "")] ||= 0); zahl[gruppe][u.replace(/ \{.*/, "")] += 1;
    if (/[A-Z]{4}/.test(u) || (gruppe !== "kein Wunsch" && u === "ohne Frage verworfen")) schlecht.push(`${name}: ${u} "${du}" ${f}=${J(jetzt)} ${r.fr?.satz || ""} ${process.env.ZEIGEN ? J(r.l.protokoll) : ""}`); else gut++;
    if (process.env.SAETZE && r.fr) console.log(name, "|", du, "|", r.fr.satz);
  }
  // Echte Lesungen vom 02.01.2027 (v614), bei denen etwas still umgestellt wurde
  const A = (was, art, ...werte) => ({ aktionen: [{ was, art, werte }] }), soll = (x, ok, i) => { if (ok) gut++; else schlecht.push(`${x}: ${J(i)}`); };
  const leer = { frage_beantwortet: "nein", angaben: {} };
  let r = await zug("letztes jahr waren wir auf mallorca, das war super", V, A("ziel", "ersetzen", "mallorca"), leer, null, { dritter: { ziel: "mallorca", zielOffen: false } });
  soll("Mallorca ohne Einordnung", r.p.zielId === "kreta" && /Mallorca/.test(r.fr?.satz || ""), [r.p.zielId, r.fr?.satz]);
  r = await zug("aber höchstens 28 grad bitte", { naechte: 7, erwachsene: 2, kinder: 0, personen: 2, typ: "hotel", artGenannt: true, monat: 6, richtung: "warm" }, A("mindestGrad", "ersetzen", "28"), { frage_beantwortet: "nein", angaben: { grad: { grad: 28, art: "hoechstens" } } }, null, { dritter: { mindestGrad: null, hoechstensGrad: 28 } });
  soll("hoechstens 28 ohne falsche Rueckfrage", r.p.gegenGrad === 28 && r.p.mindestGrad == null && !r.fr, [r.p.mindestGrad, r.p.gegenGrad, r.fr?.satz]);
  r = await zug("ein kollege war im september auf sardinien und fand es toll", V, A("zieleAuswahl", "dazu", "sardinien"), { einordnung: { ziel: "andere", zeit: "andere" }, ...leer }, null, {});
  soll("Kollege auf Sardinien", r.p.zielId === "kreta" && r.p.monat === 6 && /auch für deine Reise: .*Sardinien/.test(r.fr?.satz || ""), [r.p.zielId, r.p.zieleAuswahl, r.fr?.satz]);
  console.table(zahl); console.log(`${gut} richtig, ${schlecht.length} falsch`); console.log(schlecht.slice(0, 60).join("\n")); process.exit(schlecht.length ? 1 : 0);
})();
