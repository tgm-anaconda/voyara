/* Aktionen des Modells: dazu, weg, ersetzen (30.12.2026)
 *   node agent/aktionen-test.cjs
 * Tom: "bestimmte aktionen die der kern kann und was das modell dann ausloesen
 * kann ... so soll das ueberall gebaut sein". Geprueft wird jede Kategorie in
 * allen Kombinationen aus ein bis drei Werten. Offline, keine Kosten. */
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
const satz = { dazu: (x) => `nimm ${x} noch dazu`, weg: (x) => `${x} doch nicht`, ersetzen: (x) => `doch lieber ${x}` };
const liste = (v) => [...(v || [])].map(String).sort();
// [Kategorie, Werte, wie es im Stand steht, wie man es wieder ausliest]
const KAT = [
  ["flughafen", ["Hamburg", "Berlin", "Köln", "Düsseldorf"], (w) => ({ flugAb: w.join(", ") || undefined }), (p) => String(p.flugAb || "").split(", ").filter(Boolean)],
  ["region", ["kreta", "mallorca", "sardinien", "algarve"], (w) => (w.length === 1 ? { zielId: w[0] } : { zielId: null, zieleAuswahl: w.slice() }), (p) => (p.zieleAuswahl?.length ? p.zieleAuswahl : p.zielId ? [p.zielId] : [])],
  ["wunsch", ["pool", "ruhe", "essen", "wellness"], (w) => ({ kriterien: w.map((id) => ({ id, gewicht: 1 })) }), (p) => (p.kriterien || []).map((k) => k.id)],
  ["ausstattung", ["pool", "sauna", "gym", "parking"], (w) => ({ ausstattung: w.slice() }), (p) => p.ausstattung || []],
  ["monat", ["5", "6", "7", "9"], (w) => (w.length === 1 ? { monat: +w[0] } : { monat: +w[0], monate: w.map(Number) }), (p) => (p.monate?.length ? p.monate : p.monat ? [p.monat] : [])],
];
const NAME = { kreta: "kreta", mallorca: "mallorca", sardinien: "sardinien", algarve: "algarve", gym: "fitnessraum", parking: "parkplatz", ruhe: "ruhe", 5: "mai", 6: "juni", 7: "juli", 9: "september" };
const teil = (w) => w.reduce((a, x) => a.concat(a.map((y) => [...y, x])), [[]]).filter((x) => x.length);
const hart = (k) => k.prot.includes("aktion_gesichert");
(async () => {
  let gesichert = 0, faelle = 0;
  for (const [was, werte, rein, raus] of KAT) for (const vor of teil(werte).filter((x) => x.length <= 3)) for (const art of ["dazu", "weg", "ersetzen"]) for (const w of teil(werte).filter((x) => x.length <= 2)) {
    if (art === "weg" && !w.every((x) => vor.includes(x))) continue;
    if (art === "weg" && w.length === vor.length && was === "monat") continue;
    const soll = art === "dazu" ? [...new Set([...vor, ...w])] : art === "weg" ? vor.filter((x) => !w.includes(x)) : w;
    const du = satz[art](w.map((x) => NAME[x] || x.toLowerCase()).join(" und "));
    // mit und ohne die Felder von frueher: das Modell fuellt sie oft zusaetzlich aus
    for (const alt of [{}, { flughafen: { flugAbAuswahl: w }, region: { zieleAuswahl: w }, wunsch: { wuensche: w }, ausstattung: { ausstattung: w }, monat: { monat: +w[0] } }[was]]) {
      const v = { flugAb: "Hamburg", ...rein(vor) }; if (was !== "flughafen") delete v.flugAb;
      const x = await zug(du, { ...alt, aktionen: [{ was, art, werte: w }] }, null, v); faelle++;
      if (hart(x.k)) gesichert++;
      pruefe(`${was} ${vor} | ${art} ${w}${Object.keys(alt).length ? " (Felder doppelt)" : ""}`, liste(raus(x.p)), liste(soll));
      const f = WK.bestaetigungRueckfrage(x.p, x.l); pruefe(`${was} ${vor} | ${art} ${w}: keine Rueckfrage`, f ? f.frage || true : null, null);
      // Der Kern stellt nach dem Zug verlorene feste Werte wieder her: nicht das, was die Person gerade abgewaehlt hat
      if (art === "weg") { KN.lauf = x.l; const fest = Object.fromEntries(Object.entries(v).filter(([f2, y]) => y != null && ["flugAb", "zielId", "zieleAuswahl", "monat"].includes(f2))); KN.notieren = () => {}; KN.standAnzeigen = () => {}; KN.sichern = () => {}; KN.festeWerteSichern(fest); pruefe(`${was} ${vor} | ${art} ${w}: kommt nicht zurueck`, liste(raus(x.p)), liste(soll)); }
    }
  }
  const R = (p) => [p.erwachsene, p.kinder, (p.kinderAlter || []).length];
  for (const [du, akt, vor, soll, mehr] of [
    ["meine mutter kommt noch mit", [["erwachsene", "dazu", "1"]], {}, [3, 0, 0]],
    ["meine mutter kommt noch mit", [["erwachsene", "dazu", "1"]], {}, [3, 0, 0], { erwachsene: 1 }],
    ["zwei freunde kommen dazu", [["erwachsene", "dazu", "2"]], {}, [4, 0, 0]],
    ["ein kind kommt noch mit, 5 jahre", [["kinder", "dazu", "1"]], { kinder: 1, kinderAlter: [8] }, [2, 2, 2], { kinderAlter: [5] }],
    ["die kinder bleiben zuhause", [["kinder", "weg", "2"]], { kinder: 2, kinderAlter: [4, 8] }, [2, 0, 0]],
    ["ein kind bleibt zuhause", [["kinder", "weg", "1"]], { kinder: 2, kinderAlter: [4, 8] }, [2, 1, 0]],
    ["mein mann kommt doch nicht mit", [["erwachsene", "weg", "1"]], {}, [1, 0, 0]],
    ["meine schwester und ihr kind, 3, kommen mit", [["erwachsene", "dazu", "1"], ["kinder", "dazu", "1"]], {}, [3, 1, 1], { kinderAlter: [3] }],
    ["doch 4 erwachsene", [["erwachsene", "ersetzen", "4"]], {}, [4, 0, 0]],
  ]) { const x = await zug(du, { ...mehr, aktionen: akt.map(([was, art, w]) => ({ was, art, werte: [w] })) }, null, { personen: 2, ...vor }); if (hart(x.k)) gesichert++; faelle++; pruefe(`Reisende "${du}" ${JSON.stringify(mehr || {})}`, R(x.p), soll); pruefe(`Reisende "${du}": Summe`, x.p.personen, soll[0] + soll[1]); }
  // Mehrere Aktionen auf einmal, Fragen, Unbekanntes, keine Aktion
  const A = (was, art, ...werte) => ({ was, art, werte });
  for (const [n, du, a, vor, lies, soll] of [
    ["Tausch als weg und dazu", "köln statt hamburg", { aktionen: [A("flughafen", "weg", "Hamburg"), A("flughafen", "dazu", "Köln")] }, { flugAb: "Hamburg, Berlin" }, (p) => p.flugAb, "Berlin, Köln"],
    ["Zwei Kategorien", "hamburg doch nicht und kreta noch dazu", { aktionen: [A("flughafen", "weg", "Hamburg"), A("region", "dazu", "kreta")] }, { flugAb: "Hamburg, Berlin", zielId: "mallorca" }, (p) => [p.flugAb, liste(p.zieleAuswahl)], ["Berlin", ["kreta", "mallorca"]]],
    ["Echter Lauf 29.12.: Frage", "fliegt ihr auch ab münchen?", { nachricht_art: "frage", flugAbAuswahl: ["hamburg", "berlin", "muenchen"], aktionen: [] }, { flugAb: "Hamburg, Berlin" }, (p) => [p.flugAb, p.flugAbAuswahl || []], ["Hamburg, Berlin", []]],
    ["Echter Lauf 29.12.: danach weg", "hamburg doch nicht", { flugAbAuswahl: ["berlin", "muenchen"], aktionen: [A("flughafen", "weg", "hamburg")] }, { flugAb: "Hamburg, Berlin" }, (p) => p.flugAb, "Berlin"],
    ["Bitte als Frage, Lesung faellt aus: nichts geaendert", "kannst du köln noch dazunehmen?", { nachricht_art: "frage", aktionen: [A("flughafen", "dazu", "Köln")] }, { flugAb: "Berlin" }, (p) => p.flugAb, "Berlin"],
    ["Dortmund gibt es nicht: bisheriger Weg", "doch lieber dortmund", { flugAb: "Dortmund", aktionen: [A("flughafen", "ersetzen", "Dortmund")] }, { flugAb: "Berlin" }, (p) => p.flugAb, (await zug("doch lieber dortmund", { flugAb: "Dortmund" }, null, { flugAb: "Berlin" })).p.flugAb],
    ["Keine Aktion: bisheriger Weg", "doch lieber köln", { flugAb: "Köln" }, { flugAb: "Berlin" }, (p) => p.flugAb, "Köln"],
    ["Aktion leer, Wert trotzdem", "doch lieber köln", { flugAb: "Köln", aktionen: [] }, { flugAb: "Berlin" }, (p) => p.flugAb, "Köln"],
    ["Pool steht als Bedingung, das Modell sagt Wunsch", "pool ist doch nicht wichtig", { aktionen: [A("wunsch", "weg", "pool")] }, { ausstattung: ["pool", "sauna"] }, (p) => p.ausstattung, ["sauna"]],
    ["Monat als Wort", "juli ginge auch", { aktionen: [A("monat", "dazu", "Juli")] }, { monat: 5 }, (p) => p.monate, [5, 7]],
  ]) { const x = await zug(du, a, null, vor); faelle++; pruefe(n, lies(x.p), soll); }
  /* Die 19 Antworten des echten Modells vom 30.12.2026, woertlich. `liest` ist die
     Antwort auf die Erinnerung (null = darf nicht noetig sein). Faellt die Lesung
     aus, darf nichts Falsches dastehen: der alte Stand oder das Richtige. */
  const fl = (p) => String(p.flugAb || "").split(", ").filter(Boolean).sort().join(), re = (p) => (p.zieleAuswahl?.length ? p.zieleAuswahl : [p.zielId]).slice().sort().join(), wu = (p) => (p.kriterien || []).map((k) => k.id).sort().join(), mo = (p) => (p.monate?.length ? p.monate : [p.monat]).join(), wer = (p) => `${p.erwachsene}+${p.kinder}`;
  const W = (...x) => ({ kriterien: x.map((id) => ({ id, gewicht: 1 })), wuensche: x });
  for (const [du, akt, vor, lies, soll, liest] of [
    ["dann nehm düsseldorf und köln mit auf", [A("flugAb", "dazu", "koeln")], { flugAb: "Düsseldorf" }, fl, "Düsseldorf,Köln", null],
    ["hamburg doch nicht", [A("flugAb", "ersetzen", "Berlin")], { flugAb: "Hamburg, Berlin" }, fl, "Berlin", null],
    ["fliegt ihr auch ab münchen?", [A("flugAb", "ersetzen", "muenchen")], { flugAb: "Hamburg, Berlin" }, fl, "Berlin,Hamburg", { danach_gilt_flughafen: "Berlin und Hamburg" }],
    ["köln geht auch", [A("flugAb", "ersetzen", "koeln")], { flugAb: "Düsseldorf" }, fl, "Düsseldorf,Köln", { danach_gilt_flughafen: "Düsseldorf und Köln" }],
    ["doch nur ab köln", [A("flugAb", "ersetzen", "koeln")], { flugAb: "Düsseldorf, Köln" }, fl, "Köln", null],
    ["hamburg raus, dafür münchen", [A("flugAb", "ersetzen", "München")], { flugAb: "Hamburg, Berlin" }, fl, "Berlin,München", { danach_gilt_flughafen: "Berlin und München" }],
    ["nimm noch sardinien dazu", [A("region", "dazu", "sardinien")], {}, re, "kreta,sardinien", null],
    ["mallorca doch nicht", [A("zieleAus", "dazu", "mallorca")], { zielId: null, zieleAuswahl: ["kreta", "mallorca", "sardinien"] }, re, "kreta,sardinien", null],
    ["wie warm ist es denn auf mallorca?", [], {}, re, "kreta", null],
    ["doch lieber mallorca", [A("region", "ersetzen", "mallorca")], {}, re, "mallorca", null],
    ["und ruhig soll es sein", [A("wunsch", "dazu", "ruhe")], W("pool"), wu, "pool,ruhe", null],
    ["pool ist doch nicht so wichtig", [A("wuensche", "weg", "pool")], W("pool", "ruhe"), wu, "ruhe", null],
    ["den pool brauchen wir doch nicht", [A("ausstattung", "weg", "pool")], { ausstattung: ["pool", "sauna"] }, (p) => (p.ausstattung || []).join(), "sauna", null],
    ["juli ginge auch", [A("monat", "dazu", "7")], { monat: 6 }, mo, "6,7", null],
    ["mai doch nicht", [A("monat", "ersetzen", "5")], { monat: 5, monate: [5, 6] }, mo, "6", { danach_gilt_monat: "Juni" }],
    ["meine mutter kommt noch mit", [A("erwachsene", "dazu", "1")], {}, wer, "3+0", null],
    ["die kinder bleiben doch zuhause", [A("kinder", "ersetzen", "0")], { kinder: 2, kinderAlter: [4, 8] }, wer, "2+0", null],
    ["mein bruder und seine tochter, 6, kommen auch mit", [A("erwachsene", "dazu", "1"), A("kinder", "dazu", "1"), A("kinderAlter", "dazu", "6")], {}, (p) => `${wer(p)} ${(p.kinderAlter || []).join()}`, "3+1 6", null],
    ["all inclusive bitte", [A("verpflegung", "ersetzen", "ai")], { flugAb: "Hamburg, Berlin" }, (p) => `${fl(p)} ${p.verpflegung}`, "Berlin,Hamburg ai", null],
  ]) for (const da of [true, false]) {
    let gefragt = null, falsch = null;
    ctx.liesNoch = async (k) => { const f = Object.keys(k.werkzeug.function.parameters.properties).filter((x) => /^danach/.test(x)); if (!f.length) return null; gefragt = k; for (const [n, w] of Object.entries(liest || {})) if (!k.werkzeug.function.parameters.properties[n]?.enum?.includes(w)) falsch = [n, w, k.werkzeug.function.parameters.properties[n]?.enum]; return da ? liest : null; };
    vm.runInContext("Modell.erinnern = (k) => liesNoch(k);", ctx);
    const x = await zug(du, { aktionen: JSON.parse(JSON.stringify(akt)) }, "preis", vor), ist = lies(x.p); faelle++;
    pruefe(`Echt "${du}": zweite Lesung nur bei Bedarf`, !!gefragt, !!liest);
    pruefe(`Echt "${du}": Antwort steht zur Wahl`, falsch, null);
    if (da || !liest) pruefe(`Echt "${du}"`, ist, soll);
    else pruefe(`Echt "${du}" ohne Lesung (${ist})`, [soll, lies({ zielId: "kreta", monat: 5, erwachsene: 2, kinder: 0, ...vor })].includes(ist), true);
  }
  vm.runInContext("Modell.erinnern = async () => null;", ctx);
  // Das Formular: Pflicht, sobald etwas steht, sonst gar nicht da
  const feld = (profil) => { const s = WK.definitionen(null, { profil }).find((d) => d.function.name === "stand_merken").function.parameters; return ["aktionen" in s.properties, (s.required || []).includes("aktionen")]; };
  pruefe("Formular am Anfang ohne Aktionen", feld({}), [false, false]);
  pruefe("Formular mit Stand: Pflicht", feld({ monat: 5 }), [true, true]);
  // Die Regel steht im Auftrag, sobald etwas eingetragen ist, und kein Feld widerspricht ihr
  { const profil = { flugAb: "Hamburg, Berlin", zielId: "kreta", monat: 5, erwachsene: 2, kinder: 0, kriterien: [{ id: "pool" }] };
    KN.lauf = { profil, gespraech: [], verlauf: [], protokoll: [] };
    const st = KN.standFuerModell(), P = WK.definitionen(null, { profil }).find((d) => d.function.name === "stand_merken").function.parameters.properties;
    pruefe("Regel im Auftrag, mit dem aktuellen Stand", /REGEL FUER AENDERUNGEN: Eingetragen ist flugAb: Hamburg, Berlin; ziel: kreta; wuensche: pool/.test(st), true);
    pruefe("Regel liegt vor der Laengengrenze des Servers (6000)", st.indexOf("in ihr eigenes Feld.") > 0 && st.indexOf("in ihr eigenes Feld.") < 6000, true);
    pruefe("Wuensche widersprechen nicht mehr", /alle bisher genannten/.test(P.wuensche.description), false);
    pruefe("Am Anfang keine Regel", WK.aktionRegel({}), ""); }
  // Knopfzeilen ganz entfernen (echter Lauf 29.12.2026)
  for (const [vor, nach] of [
    ["Bitte wähle aus: Keine Kinder | Ein Kind. An welchem Tag im Juli soll es losgehen?", "An welchem Tag im Juli soll es losgehen?"],
    ["Mit wem reist ihr denn? Bitte wähle aus: Keine Kinder | Ein Kind.", "Mit wem reist ihr denn?"],
    ["Gibt es da welche? Sauberkeit | Essen | Lage", "Gibt es da welche?"],
    ["CHIPS: Nein, das war's | Essen | Ruhe Fällt dir noch etwas ein?", "Fällt dir noch etwas ein?"],
  ]) pruefe(`Knopfzeile "${vor}"`, WK.knopfzeileEntfernen(vor, []).text, nach);
  console.log(`${gut} richtig, ${schlecht} falsch (${faelle} Aktionen, ${gesichert} erst am Ende gesichert)`);
  process.exit(schlecht ? 1 : 0);
})();
