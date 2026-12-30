/* Geht etwas still verloren, das das Modell gemeldet hat? (30.12.2026)
 *   node agent/verlust-test.cjs
 * Toms Lauf: "lieber ueber april fliegen so am 8" - das Modell hatte es verstanden, der Kern
 * warf den Tag weg, und niemand erfuhr es. Hier aendert sich jedes Feld einmal, waehrend schon
 * ein anderer Wert feststeht. Erlaubt ist: uebernommen, nachgefragt oder offen gesagt. Offline. */
const vm = require("vm"), fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(fs.readFileSync(path.join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null }); var Modell = { nachlesen: async () => null, erinnern: async () => null }; this.F = Flug; this.L = FLIGHTS;", ctx);
const { F } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const zug = async (du, args, frage, profil = {}) => {
  const l = { profil: { vonPerson: {}, flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: true, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }] };
  const k = { lauf: l, prot: [], notieren(e, d) { k.prot.push(e); }, logZeile() {}, sagen() {}, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k);
  return { p: l.profil, l, k, codes: F.codeListe(l.profil.flugAb).slice().sort().join(","), offen: !WK.fahrplan(JSON.parse(JSON.stringify(l.profil)), { ...l, gefragtWie: {} }).fertig.flugAb, sagt: [...(l.annahmeOffen || []).map((x) => x.text), ...(l.abgeleitet || []).map((x) => x.satz)].join(" ") };
};
const ALT={monat:3,von:"2027-03-10",bis:"2027-03-17",anreise:"2027-03-10",naechte:7,maxPreis:150,verpflegung:"halb",flugAb:"Hamburg",flugKlasse:"economy",mindestbewertung:4,vonPerson:{monat:true,anreise:true,naechte:true}};
const F1=[
["april 8 nur von","lieber über april fliegen so am 8",{von:"2027-04-08",bis:"2027-04-15"},p=>p.monat===4&&/-04-08/.test(p.anreise||p.von)],
["april 8 anreise","lieber im april am 8.",{anreise:"2027-04-08"},p=>p.monat===4&&/-04-08/.test(p.anreise||"")],
["8.4.","doch lieber 8.4.",{anreise:"2027-04-08"},p=>p.monat===4],
["einen monat spaeter","lieber einen monat später am 8.",{anreise:"2027-04-08"},p=>p.monat===4],
["einen monat spaeter ohne tag","lieber einen monat später",{monat:4},p=>p.monat===4],
["monat tippfehler","lieber im aprl am 8.",{anreise:"2027-04-08",monat:4},p=>p.monat===4&&/-04-08/.test(p.anreise||"")],
["monat tippf ohne monat","lieber im aprl am 8.",{anreise:"2027-04-08"},p=>p.monat===4],
["abk","lieber am 8. apr",{anreise:"2027-04-08"},p=>p.monat===4],
["8ter april","ne lieber den 8ten april",{von:"2027-04-08"},p=>p.monat===4&&/-04-08/.test(p.anreise||p.von)],
["tag gleicher monat","lieber am 12.",{anreise:"2027-03-12"},p=>/-03-12/.test(p.anreise)],
["tag gleicher monat von","lieber ab dem 12.",{von:"2027-03-12",bis:"2027-03-19"},p=>/-03-12/.test(p.anreise||"")||/-03-12/.test(p.von||"")],
["zeitraum anderer monat","doch vom 5. bis 12. mai",{von:"2027-05-05",bis:"2027-05-12"},p=>p.monat===5&&/-05-05/.test(p.von)],
["zeitraum laenger","doch vom 5. bis 15. mai",{von:"2027-05-05",bis:"2027-05-15"},p=>p.monat===5&&p.naechte===10],
["nach ostern","lieber nach ostern",{monat:4},p=>p.monat===4],
["naechte","lieber 10 nächte",{naechte:10},p=>p.naechte===10],
["naechte wort","lieber zehn tage",{naechte:10},p=>p.naechte===10],
["wochen","doch zwei wochen",{wochen:2},p=>p.naechte===14],
["wochen als n","doch zwei wochen",{naechte:14},p=>p.naechte===14],
["verlaengern","mach drei nächte mehr",{dauer_aenderung:{art:"laenger",zahl:3,einheit:"naechte"}},p=>p.naechte===10],
["drei erw","wir sind doch zu dritt",{personenGesamt:3},p=>(p.erwachsene||0)+(p.kinder||0)===3||p.personen===3],
["erw 3","doch drei erwachsene",{erwachsene:3},p=>p.erwachsene===3],
["kind dazu","unser sohn kommt noch mit, er ist 6",{kinder:1,kinderAlter:[6]},p=>p.kinder===1&&String(p.kinderAlter)==="6"],
["kind dazu total","meine mutter kommt noch mit",{erwachsene:3},p=>p.erwachsene===3],
["preis","doch bis 200 euro die nacht",{maxPreis:200},p=>p.maxPreis===200],
["preis wort","doch zweihundert euro pro nacht",{maxPreis:200},p=>p.maxPreis===200],
["preis egal","preis ist mir jetzt doch egal",{preisEgal:true},p=>p.maxPreis==null],
["budget","insgesamt höchstens 2000 euro",{budgetGesamt:2000},p=>p.budgetGesamt===2000],
["note","lieber mindestens 4,5 bewertung",{mindestbewertung:4.5},p=>p.mindestbewertung===4.5],
["sterne","mindestens 4 sterne bitte",{mindestSterne:4},p=>p.mindestSterne===4||p.sterne===4||(p.mindestbewertung===4)],
["verpfl","doch lieber all inclusive",{verpflegung:"ai"},p=>p.verpflegung==="ai"],
["verpfl umg","essen möchten wir komplett im hotel, alles drin",{verpflegung:"ai"},p=>p.verpflegung==="ai"],
["nur frueh","morgens essen reicht uns doch",{verpflegung:"fruehstueck"},p=>p.verpflegung==="fruehstueck"],
["art","doch lieber eine ferienwohnung",{typ:"apartment"},p=>p.typ==="apartment"],
["art umg","lieber was mit eigener küche statt hotel",{typ:"apartment"},p=>p.typ==="apartment"],
["ohne flug","doch ohne flug",{flug:false},p=>p.flug===false],
["ohne flug umg","wir reisen doch selbst an",{flug:false},p=>p.flug===false],
["flugab","lieber ab köln",{flugAb:"Köln"},p=>/Köln/.test(p.flugAb)],
["flugab tipp","lieber ab kölln",{flugAb:"Köln"},p=>/Köln/.test(p.flugAb)],
["flugab dazu","düsseldorf geht auch noch",{flugAbAuswahl:["Hamburg","Düsseldorf"]},p=>/Hamburg/.test(p.flugAb)&&/sseldorf/.test(p.flugAb)],
["klasse","lieber business",{flugKlasse:"business"},p=>p.flugKlasse==="business"],
["preis kurz","lieber bis 90",{maxPreis:90},p=>p.maxPreis===90],
["preis und tag","lieber am 24.4. und bis 90 euro",{maxPreis:90,anreise:"2027-04-24"},p=>p.maxPreis===90&&p.monat===4],
["koffer","mit koffer bitte",{flugKoffer:true},p=>p.flugKoffer===true],
["zeit","lieber abends fliegen",{flugZeit:"abend"},p=>p.flugZeit==="abend"],
["stopps","umstieg ist ok",{flugStopps:"egal"},p=>p.flugStopps==="egal"],
["ziel","doch lieber mallorca",{ziel:"mallorca"},p=>p.zielId==="mallorca"],
["ziel weg","kreta doch nicht",{zieleAus:["kreta"]},p=>p.zielId!=="kreta"],
["ziel egal","region ist doch egal",{zielOffen:true},p=>!p.zielId],
["waermer","lieber wärmer, mindestens 25 grad",{mindestGrad:25,richtung:"warm"},p=>p.mindestGrad===25],
["strand","höchstens 500 meter zum strand",{maxStrandMeter:500},p=>p.maxStrandMeter===500],
["spaetestens","spätestens am 20. märz los",{anreiseBis:"2027-03-20"},p=>/03-20/.test(p.anreiseBis||"")],
["fruehestens","frühestens am 15. april",{anreiseAb:"2027-04-15"},p=>p.monat===4],
["monate","mai oder juni wäre doch besser",{monate:[5,6]},p=>p.monat!==3],
["wuensche","ruhe wäre mir noch wichtig",{wuensche:["ruhe"]},p=>(p.kriterien||[]).some(k=>k.id==="ruhe")],
["ausst","mit pool bitte",{ausstattung:["pool"]},p=>JSON.stringify(p).includes("pool")],
["am 8. april direkt","ne doch lieber am 8. april",{anreise:"2027-04-08"},p=>p.monat===4&&/-04-08/.test(p.von)&&/-04-15/.test(p.bis)],
["dez","lieber am 20. dezember",{anreise:"2026-12-20"},p=>p.monat===12],
["8 als naechte","lieber 8 nächte",{naechte:8},p=>p.naechte===8&&p.monat===3],
["geburtstag","am 12. hat sie geburtstag",{anreise:"2027-03-12"},p=>true],
["frueh gleicher monat","frühestens am 15. märz",{anreiseAb:"2027-03-15"},p=>p.monat===3&&!p.anreise],
["spaet vorher","spätestens am 20. februar",{anreiseBis:"2027-02-20"},p=>p.monat===2&&!p.anreise],
["zimmer","doch zwei zimmer",{zimmer:2},p=>p.zimmer===2],
];
const zwei = (n) => String(n).padStart(2, "0");
const MONATE = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
(async () => {
  const lauf = async (n, du, args, ok, profil) => {
    const r = await zug(du, JSON.parse(JSON.stringify(args)), null, JSON.parse(JSON.stringify(profil)));
    const q = WK.bestaetigungRueckfrage(r.p, r.l);
    pruefe(`${n}: "${du}"`, !!ok(r.p) || !!q?.satz || !!r.sagt, true);
    return { r, q };
  };
  for (const [n, du, args, ok] of F1) await lauf(n, du, args, ok, ALT);
  // Jeder feste Monat gegen jeden neuen, in vier Schreibweisen und beiden Feldern: gilt sofort, ohne Rueckfrage
  for (let von = 1; von <= 12; von++) for (let nach = 1; nach <= 12; nach++) for (const tag of [8, 24]) {
    const j = WK.reisejahr(von), jn = WK.reisejahr(nach), d = `${jn}-${zwei(nach)}-${zwei(tag)}`, a = `${j}-${zwei(von)}-15`;
    const p0 = { ...ALT, monat: von, von: a, anreise: a, bis: new Date(new Date(a).getTime() + 7 * 864e5).toISOString().slice(0, 10), vonPerson: { monat: true, anreise: true, naechte: true } };
    const bis = new Date(new Date(d).getTime() + 7 * 864e5).toISOString().slice(0, 10);
    for (const du of [`lieber über ${MONATE[nach - 1]} fliegen so am ${tag}`, `doch lieber am ${tag}. ${MONATE[nach - 1]}`, `ne lieber ${tag}.${nach}.`, `lieber den ${tag}ten ${MONATE[nach - 1]}`])
      for (const args of [{ anreise: d }, { von: d, bis }, { von: d, bis, monat: nach }]) {
        const { r, q } = await lauf(`${von}->${nach}`, du, args, () => true, p0);
        pruefe(`${von}->${nach} ${du} ${Object.keys(args)}: gilt`, [r.p.monat, r.p.anreise, r.p.von, r.p.bis, q?.satz || null], [nach, d, d, bis, null]);
      }
  }
  console.log(`${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
