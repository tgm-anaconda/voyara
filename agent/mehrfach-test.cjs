/* Mehrere Angaben auf einmal (29.12.2026)
 *   node agent/mehrfach-test.cjs
 * Tom: "das mit dem flughafen klappt bei mehrfacher auswahl immer noch nicht".
 * Das Modell hatte beide Flughaefen gemeldet, der Kern hat sie verloren.
 * Geprueft: Stand, Suchmaske, Preis, Text. Offline, keine Kosten. */
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null }); var Modell = { nachlesen: async () => null, erinnern: async () => null }; this.F = Flug; this.L = FLIGHTS;", ctx);
const { F, L } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const zug = async (du, args, frage, profil = {}) => {
  const l = { profil: { vonPerson: {}, flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: true, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }] };
  const k = { lauf: l, prot: [], notieren(e, d) { k.prot.push(e); }, logZeile() {}, sagen() {}, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k);
  return { p: l.profil, l, k, codes: F.codeListe(l.profil.flugAb).slice().sort().join(","), offen: !WK.fahrplan(JSON.parse(JSON.stringify(l.profil)), { ...l, gefragtWie: {} }).fertig.flugAb, sagt: (l.annahmeOffen || []).map((x) => x.text).join(" ") };
};
(async () => {
  const D = "Düsseldorf", K = "Köln", AUS = (x) => ({ flugAbAuswahl: x }), EGAL = (x) => ({ flugAbAuswahl: x, flugAbEgal: true });
  const FAELLE = [ // Satz, Modell, Stand davor, Codes danach, Frage noch offen
    ["dann nehm düsseldorf und köln mit auf", EGAL(["duesseldorf", "koeln"]), { flugAb: D }, "CGN,DUS", false],
    ["such mal düsseldorf und köln das geht beides für uns", EGAL([D, K]), { flugAb: D }, "CGN,DUS", false],
    ["düsseldorf und köln", AUS([D, K]), {}, "CGN,DUS", false],
    ["düsseldorf und köln", { flugAb: "Düsseldorf und Köln" }, {}, "CGN,DUS", false],
    ["köln, düsseldorf und frankfurt", EGAL([K, D, "Frankfurt"]), {}, "CGN,DUS,FRA", false],
    ["nur düsseldorf und köln", AUS([D, K]), { flugAb: "Hamburg" }, "CGN,DUS", false],
    ["düsseldorf oder köln, beides geht", EGAL([D, K]), {}, "CGN,DUS", false],
    ["nimm noch köln dazu", { flugAb: K }, { flugAb: D }, "CGN,DUS", false],
    ["nimm doch noch köln mit dazu", AUS([K]), { flugAb: D }, "CGN,DUS", false],
    ["köln geht auch", { flugAb: K }, { flugAb: D }, "CGN,DUS", false],
    ["und berlin noch zusätzlich", { flugAb: "Berlin" }, { flugAb: "Düsseldorf, Köln" }, "BER,CGN,DUS", false],
    ["doch lieber köln", { flugAb: K }, { flugAb: D }, "CGN", false],
    ["köln statt düsseldorf", { flugAb: K }, { flugAb: D }, "CGN", false],
    ["köln passt noch besser", { flugAb: K }, { flugAb: D }, "CGN", false],
    ["köln ist noch näher", { flugAb: K }, { flugAb: D }, "CGN", false],
    ["ab köln, auch wenn es teurer ist", { flugAb: K }, { flugAb: D }, "CGN", false],
    ["nur noch köln", { flugAb: K }, { flugAb: "Düsseldorf, Köln" }, "CGN", false],
    ["köln doch nicht", { flugAb: D }, { flugAb: "Düsseldorf, Köln" }, "DUS", false],
    ["Beide offen lassen", { flugAbEgal: true }, { flugAb: "Düsseldorf, Köln", flugAbAuswahl: ["DUS", "CGN"] }, "CGN,DUS", false],
    ["Beide offen lassen", { flugAbEgal: true }, { flugAbEgal: true, flugAbAuswahl: ["DUS", "CGN"] }, "CGN,DUS", false],
    ["flughafen ist mir doch egal", { flugAbEgal: true }, { flugAb: "Düsseldorf, Köln" }, "", false],
    ["berlin oder frankfurt", AUS(["Berlin", "Frankfurt"]), {}, "", true],
    ["köln oder düsseldorf", AUS([K, D]), { flugAb: "Hamburg" }, "", true],
    ["hannover und münchen, je nachdem was billiger ist", EGAL(["Hannover", "München"]), {}, "", true],
    ["Business", { flugKlasse: "business" }, { flugAb: "Düsseldorf, Köln" }, "CGN,DUS", false],
    ["Beides zeigen", { artEgal: true }, { flugAb: K, flugAbAuswahl: ["DUS", "CGN"] }, "CGN", false],
    ["dortmund oder köln", AUS(["Dortmund", K]), {}, "CGN", false],
  ];
  for (const [du, a, vor, codes, offen] of FAELLE) {
    const r = await zug(du, a, "flugAb", vor), n = `"${du}" ${JSON.stringify(a)}`;
    pruefe(n, [r.codes, r.offen], [codes, offen]);
    pruefe(`${n}: keine erfundene Ableitung`, /n(ä|ae)chste/.test(r.sagt), false);
    // Rueckfrage "richtig verstanden?" waere bei klaren Angaben falsch
    pruefe(`${n}: nichts als verworfen gemerkt`, r.l.verworfenWert?.flugAb ?? null, null);
    if (codes) pruefe(`${n}: Suchmaske bekommt alle`, F.codeListe(F.codeText(r.p.flugAb)).slice().sort().join(","), codes);
  }
  pruefe("Dortmund wird erklaert", /Ab Dortmund gibt es/.test((await zug("dortmund oder köln", AUS(["Dortmund", K]), "flugAb")).sagt));
  { const r = await zug("fliegt ihr auch ab köln?", { nachricht_art: "frage", frage_beantwortet: "nein", flugAb: K }, null, { flugAb: D }); pruefe("Bei einer Frage nimmt der Kern nichts dazu, es gilt der Wert des Modells", r.codes, "CGN"); }
  // Erinnerung: nur einer eingetragen, zwei im Satz
  { const e = (du, a) => WK.erinnerungen(a, { lauf: { profil: { flug: true }, gespraech: [{ role: "user", content: du }], verlauf: [] } }, du).some((x) => x.thema === "flughaefen");
    pruefe("Erinnerung bei zwei Flughaefen", [e("düsseldorf und köln", { flugAb: D }), e("köln statt düsseldorf", { flugAb: K }), e("ab köln", { flugAb: K }), e("düsseldorf und köln", AUS([D, K]))], [true, false, false, false]); }
  // Text des Modells
  const text = (ab, t) => { KN.lauf = { profil: { flug: true, flugAb: ab }, gespraech: [{ role: "user", content: "Business" }] }; return KN.flughafenFalsch(t).length; };
  pruefe("Beide genannt ist richtig", text("Düsseldorf, Köln", "Der Flug ist ab Düsseldorf und Köln eingestellt."), 0);
  pruefe("Dortmund ist falsch", text("Düsseldorf, Köln", "Der Flug ist ab Dortmund, Düsseldorf und Köln offen."), 1);
  pruefe("Dortmund erklaert ist richtig", text("Düsseldorf", "Ab Dortmund gibt es leider keine Flüge."), 0);
  pruefe("Name fuer den Ersatzsatz", KN.flugAbName(), D);
  // Preise je Klasse: ab dem gewaehlten Flughafen, nicht ab dem guenstigsten
  for (const ab of ["Hamburg", "Zürich", "Düsseldorf, Köln"]) {
    const c = F.codeListe(ab), min = Math.min(...L.filter((f) => f.ziel === "kreta" && c.includes(f.fromCode)).map((f) => F.preisProPerson(f, "economy")));
    pruefe(`Klassenpreis ab ${ab}`, WK.flugKlassenPreise({ zielId: "kreta", flugAb: ab }).proPersonHinUndZurueck.Economy, min);
  }
  /* Dieselbe Frage bei allen anderen Angaben: zwei auf einmal, etwas dazu.
     Nichts darf still verschwinden: Entweder steht beides im Stand, oder er fragt. */
  for (const [n, du, a, vor, lies, soll] of [
    ["Regionen", "kreta und mallorca", { zieleAuswahl: ["kreta", "mallorca"] }, { zielId: null }, (p) => (p.zieleAuswahl || []).slice().sort(), ["kreta", "mallorca"]],
    ["Region dazu", "nimm noch mallorca dazu", { ziel: "mallorca", ziele_ersetzen: false }, {}, (p) => (p.zieleAuswahl || []).slice().sort(), ["kreta", "mallorca"]],
    ["Ferienwohnung dazu", "ferienwohnungen gerne auch", { artEgal: true }, {}, (p) => [p.typ ?? null, p.artEgal], [null, true]],
    ["Monate", "mai oder juni", { monate: [5, 6] }, { monat: null }, (p) => p.monate, [5, 6]],
    ["Wuensche", "pool und wellness", { wuensche: ["pool", "wellness"] }, {}, (p) => (p.kriterien || []).map((k) => k.id).sort(), ["pool", "wellness"]],
    ["Wunsch dazu", "und noch ein pool dazu", { wuensche: ["pool"] }, { kriterien: [{ id: "wellness", gewicht: 1 }], wuensche: ["wellness"] }, (p) => (p.kriterien || []).map((k) => k.id).sort(), ["pool", "wellness"]],
  ]) { const r = await zug(du, a, null, vor); pruefe(`Andere Angaben: ${n}`, lies(r.p), soll); }
  { const r = await zug("hotel und ferienwohnung", { artEgal: true }, "art", { typ: null, artGenannt: false }), f = WK.bestaetigungRueckfrage(r.p, r.l); pruefe("Andere Angaben: Hotel und Ferienwohnung wird nachgefragt", [r.p.typ ?? null, f?.wirkung?.Ja?.artEgal], [null, true]); }
  // Felder mit nur EINEM Platz: kurz nachfragen statt still einen Wert nehmen
  for (const [du, a, feld, knoepfe] of [
    ["halbpension oder all inclusive", { verpflegung: "halb" }, "verpflegung", ["Halbpension", "All Inclusive"]],
    ["halbpension und all inclusive sind beide ok", { verpflegung: "ai" }, "verpflegung", ["Halbpension", "All Inclusive"]],
    ["frühstück, halbpension", { verpflegung: "halb" }, "verpflegung", ["Frühstück", "Halbpension"]],
    ["economy oder premium", { flugKlasse: "economy" }, "flugKlasse", ["Economy", "Premium Economy"]],
    ["premium economy oder business", { flugKlasse: "premium" }, "flugKlasse", ["Premium Economy", "Business"]],
  ]) for (const x of [{}, { selbst_genannt: [feld] }]) {
    const r = await zug(du, { ...a, ...x }, feld), f = WK.bestaetigungRueckfrage(r.p, r.l);
    pruefe(`Zwei Werte "${du}"`, [r.p[feld] ?? null, f?.chips, f && f.wirkung[knoepfe[1]] != null], [null, knoepfe, true]);
  }
  for (const [du, a, feld, soll] of [["all inclusive", { verpflegung: "ai" }, "verpflegung", "ai"], ["all inclusive statt halbpension", { verpflegung: "ai" }, "verpflegung", "ai"], ["lieber all inclusive, sonst halbpension", { verpflegung: "ai" }, "verpflegung", "ai"],
    ["premium economy", { flugKlasse: "premium" }, "flugKlasse", "premium"], ["premium", { flugKlasse: "premium" }, "flugKlasse", "premium"], ["business und mit koffer", { flugKlasse: "business", flugKoffer: true }, "flugKlasse", "business"],
    ["morgens oder abends", { flugZeit: "frueh" }, "flugZeit", "frueh,abend"], ["nachmittags", { flugZeit: "abend" }, "flugZeit", "abend"], ["morgens, nicht abends", { flugZeit: "frueh" }, "flugZeit", "frueh"]]) {
    const r = await zug(du, a, feld); pruefe(`Ein Wert "${du}"`, r.p[feld] ?? null, soll); }
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
