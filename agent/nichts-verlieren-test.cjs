/* Der Kern verliert nichts still (27.12.2026, Tom: "Ich muss mich darauf
 * verlassen koennen, dass sowas nicht passiert").
 * Links ein Satz, wie ihn Menschen schreiben, dann die RICHTIGE Lesung des
 * Modells. Der Kern muss sie uebernehmen oder nachfragen - nie weglassen und nie
 * durch einen anderen Wert ersetzen. Danach die Gegenprobe: erfundene Werte.
 *   node agent/nichts-verlieren-test.cjs        (ZEIGEN=1 zeigt die Rueckfragen) */
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung;", ctx);
ctx.AB.lesung = null;
const PR = { gefragt: "preis", bot: "Hast du beim Preis eine feste Grenze?", profil: { monat: 6, naechte: 7, erwachsene: 2, kinder: 0 } };
const lauf=async(du,a,{bot="",profil={},gefragt=null}={})=>{const p={vonPerson:{},...JSON.parse(JSON.stringify(profil))},n=()=>{};
 const kern={lauf:{profil:p,protokoll:[],annahmeOffen:[],gefragtWie:{},verlauf:bot?[{rolle:"bot",text:bot}]:[],nachrichtArt:"antwort",runde:1,zugSeit:77,log:[],gefragt,zuletztGefragt:gefragt,gespraech:[...(bot?[{role:"assistant",content:bot}]:[]),{role:"user",content:du}]},
 notieren(e,d){this.lauf.protokoll.push({ereignis:e,...d})},freigabe:()=>"suchen",darf:()=>false,standKurz:()=>"",logZeile:n,sagen:n,standAnzeigen:n,sichern:n,antwortWerten:n,gespraechPush:n,sagenUndMerken:n};
 KN.lauf=kern.lauf;WK.antwortSelbstLesen?.(kern,gefragt,du);await WK.werkzeuge.stand_merken.call(WK,{nachricht_art:"antwort",...JSON.parse(JSON.stringify(a))},kern);
 const l=kern.lauf;return{p,frage:WK.bestaetigungRueckfrage(p,l)?.satz||"",ev:l.protokoll}};
const Z=(p)=>p.zielId||(p.zieleAuswahl||[]).join("+");
const W={gefragt:"reisende",bot:"Wer reist mit?",profil:{monat:6,naechte:7}},D={gefragt:"dauer",bot:"Wie lange soll die Reise werden?",profil:{monat:6}},T={gefragt:"zeit",bot:"Wann soll es losgehen?"},O={};
const g=(f,w)=>(r)=>JSON.stringify(r.p[f]??null)===JSON.stringify(w);
const F=[
["ich, meine Frau und unsere zwei Racker",{erwachsene:2,kinder:2},(r)=>r.p.erwachsene===2&&r.p.kinder===2,W],
["mein Mann, ich und die Kleine",{erwachsene:2,kinder:1},(r)=>r.p.erwachsene===2&&r.p.kinder===1,W],
["ich und meine drei Mädels",{erwachsene:4,kinder:0},(r)=>r.p.erwachsene===4,W],
["meine Freundin und ihre Eltern und ich",{erwachsene:4},(r)=>r.p.erwachsene===4,W],
["wir fahren als Paar mit unserem Sohn",{erwachsene:2,kinder:1},(r)=>r.p.erwachsene===2&&r.p.kinder===1,W],
["mein Kumpel Jonas und ich",{erwachsene:2},(r)=>r.p.erwachsene===2,W],["Lisa, Max und ich",{erwachsene:3},(r)=>r.p.erwachsene===3,W],
["die Family, also zwei Große und ein Baby",{erwachsene:2,kinder:1},(r)=>r.p.erwachsene===2&&r.p.kinder===1,W],
["meine Eltern kommen mit",{erwachsene:3},(r)=>r.p.erwachsene===3,W],["nur Schatzi und ich",{erwachsene:2},(r)=>r.p.erwachsene===2,O],
["ich und meine Kinder, 5 und 7",{erwachsene:1,kinder:2,kinderAlter:[5,7]},(r)=>r.p.erwachsene===1&&r.p.kinder===2&&(r.p.kinderAlter||[]).length===2,W],
["mein Kleiner ist gerade eingeschult",{erwachsene:1,kinder:1,kinderAlter:[6]},(r)=>r.p.kinder===1,W],
["gerne so anderthalb Wochen",{naechte:10},g("naechte",10),D],["sieben Mal schlafen",{naechte:7},g("naechte",7),O],["von Freitag bis Sonntag",{naechte:2},g("naechte",2),D],
["einen halben Monat",{naechte:14},g("naechte",14),D],["10",{naechte:10},g("naechte",10),D],["nen Monat vielleicht",{naechte:28},g("naechte",28),D],
["zu Halloween",{monat:10},g("monat",10),T],["in den Osterferien",{monat:3},(r)=>r.p.monat!=null||r.p.monate,T],["wenn die Kirschblüte ist",{monat:4},g("monat",4),T],["Ende des Jahres, Dezember halt",{monat:12},g("monat",12),T],
["im Wonnemonat",{monat:5},g("monat",5),T],["direkt nach Karneval",{monat:2},(r)=>r.p.monat!=null,T],["im Juli oder August",{monate:[7,8]},(r)=>r.p.monat||r.p.monate||r.ev.some(x=>/vergleich|monate/.test(x.ereignis)),T],
["Malle",{ziel:"mallorca"},(r)=>Z(r.p)==="mallorca",{gefragt:"ziel",bot:"Wohin?"}],["auf die Balearen",{ziel:"mallorca"},(r)=>Z(r.p)==="mallorca",{gefragt:"ziel",bot:"Wohin?"}],
["irgendwo wo die Sonne scheint",{richtung:"warm"},g("richtung","warm"),O],["Hitze pur",{richtung:"warm"},g("richtung","warm"),O],["ich will Schnee sehen",{richtung:"kalt"},g("richtung","kalt"),O],
["wohin ist mir schnuppe",{zielOffen:true},g("zielOffen",true),O],["Preis spielt keine Rolle",{preisEgal:true},g("preisEgal",true),O],["Geld ist kein Thema",{preisEgal:true},g("preisEgal",true),O],
["ob Hotel oder Wohnung ist mir gleich",{artEgal:true},g("artEgal",true),O],["die Bewertung juckt mich nicht",{bewertungEgal:true},g("bewertungEgal",true),O],["Essen regeln wir schon selbst",{verpflegungEgal:true},(r)=>r.p.verpflegungEgal||r.p.verpflegung,O],
["wir kochen gern selbst",{typ:"apartment"},g("typ","apartment"),O],["was mit Zimmerservice",{typ:"hotel"},g("typ","hotel"),O],["Hauptsache kein Hotel",{typ:"apartment"},g("typ","apartment"),O],
["mit dem Flieger",{flug:true},g("flug",true),O],["wir kommen mit dem Wohnmobil",{flug:false},g("flug",false),O],["Hinflug brauchen wir auch",{flug:true},g("flug",true),O],
["nicht mit dem Auto, lieber fliegen",{flug:true},g("flug",true),O],["wir fahren nicht selbst, wir fliegen",{flug:true},g("flug",true),O],
["Economy reicht, Business muss nicht sein",{flugKlasse:"economy"},g("flugKlasse","economy"),{profil:{flug:true}}],["Holzklasse",{flugKlasse:"economy"},g("flugKlasse","economy"),{profil:{flug:true}}],
["nicht nur Frühstück, sondern auch Abendessen",{verpflegung:"halb"},g("verpflegung","halb"),{gefragt:"verpflegung",bot:"Welche Verpflegung?",profil:{typ:"hotel"}}],
["bitte kein All Inclusive, morgens und abends reicht",{verpflegung:"halb"},g("verpflegung","halb"),{gefragt:"verpflegung",bot:"Welche Verpflegung?",profil:{typ:"hotel"}}],
["alles drin, auch die Drinks",{verpflegung:"ai"},g("verpflegung","ai"),{profil:{typ:"hotel"}}],["morgens was zu futtern wäre nett",{verpflegung:"fruehstueck"},g("verpflegung","fruehstueck"),{profil:{typ:"hotel"}}],
["höchstens nen Hunni die Nacht",{maxPreis:100},g("maxPreis",100),{gefragt:"preis",bot:"Hast du eine Preisgrenze?"}],["nicht mehr als 2 Mille für alles",{budgetGesamt:2000},g("budgetGesamt",2000),{gefragt:"preis",bot:"Hast du eine Preisgrenze?"}],
["Wellness muss sein, also Sauna",{ausstattung:["spa"],ausstattung_filter:"filtern"},(r)=>(r.p.ausstattung||[]).length>0,O],["planschen sollte man können",{ausstattung:["pool"],ausstattung_filter:"filtern"},(r)=>(r.p.ausstattung||[]).length>0,O],["der Wauwau kommt mit",{ausstattung:["petsAllowed"],ausstattung_filter:"filtern"},(r)=>(r.p.ausstattung||[]).length>0,O],
["wo ich wohne? In Dortmund, also Düsseldorf",{flugAb:"Düsseldorf"},g("flugAb","Düsseldorf"),{gefragt:"flugAb",bot:"Ab welchem Flughafen?",profil:{flug:true}}],
["ich hätte gern was ruhiges, was meinst du, geht Kreta?",{ziel:"kreta"},(r)=>Z(r.p)==="kreta",O],["wie im letzten Jahr, Kreta",{ziel:"kreta"},(r)=>Z(r.p)==="kreta",{gefragt:"ziel",bot:"Wohin?"}],
["am Nikolaustag anreisen",{anreise:"2026-12-06"},(r)=>/12-06$/.test(r.p.anreise||""),{profil:{monat:12}}],["gleich am ersten Wochenende",{anreise:"2027-06-05"},(r)=>!!r.p.anreise,{gefragt:"anreise",bot:"An welchem Tag?",profil:{monat:6}}],
// Betraege in Umgangssprache, Kinder und Gruppen (27.12.2026)
["2k",{budgetGesamt:2000},g("budgetGesamt",2000),PR],["maximal 2,5k",{budgetGesamt:2500},g("budgetGesamt",2500),PR],["2 Riesen",{budgetGesamt:2000},g("budgetGesamt",2000),PR],["so 3 tausend Euro",{budgetGesamt:3000},g("budgetGesamt",3000),PR],
["3 Hunnis die Nacht",{maxPreis:300},g("maxPreis",300),PR],["1.500 €",{budgetGesamt:1500},g("budgetGesamt",1500),PR],["150 die Nacht",{maxPreis:150},g("maxPreis",150),PR],["höchstens 250 pro Nacht, Anreise am 10. Januar",{maxPreis:250},g("maxPreis",250),PR],
// Dauer in Naechten gesagt, vom Modell in Wochen gemeldet (27.12.2026, Live-Lauf)
["wir sind zwei Erwachsene und bleiben 7 Nächte",{erwachsene:2,wochen:1},(r)=>r.p.erwachsene===2&&r.p.naechte===7,{gefragt:"anreise",bot:"An welchem Tag wollt ihr anreisen?",profil:{monat:6}}],
["14 Tage wären schön",{wochen:2},g("naechte",14),O],["10 Nächte",{wochen:1.43},g("naechte",10),D],
["wir reisen ohne Kinder, nur mein Mann und ich",{erwachsene:2,kinder:0},(r)=>r.p.erwachsene===2&&!(r.p.kinder>0),W],["mein Mann, ich und die Kinder",{erwachsene:2},(r)=>r.p.erwachsene===2&&r.p.kinder==null,W],
];
// Erfunden: Das darf nicht ungefragt im Stand landen
const ERFUNDEN = [["hi", { zielOffen: true, preisEgal: true, artEgal: true }], ["hi wie gehts", { zielOffen: true, artEgal: true }], ["du siehst heute fantastisch aus", { zielOffen: true, preisEgal: true }], ["hauptsache warm", { monat: 10 }],
  ["du siehst gut aus", { erwachsene: 2, typ: "hotel", naechte: 7 }], ["es soll billig sein", { maxPreis: 588 }], ["im August zwei Wochen Mallorca", { typ: "hotel" }], ["Hauptsache nicht All Inclusive", { verpflegung: "halb" }],
  ["mit der ganzen Familie", { erwachsene: 2, kinder: 2 }], ["ich und meine Jungs", { erwachsene: 1, kinder: 3 }], ["wir fliegen nicht, wir nehmen das Auto", { flug: true }], ["mit der Bahn", { flug: true }]];
const FELD = { ziel: "zielId", personenGesamt: "personen" };
(async () => {
  let rot = 0, n = 0;
  for (const plus of [false, true]) for (const [du, a, gut, c] of F) {
    n++;
    const r = await lauf(du, plus ? { ...a, selbst_genannt: Object.keys(a), frage_beantwortet: "ja" } : a, c);
    // Nachfragen ist erlaubt - ein ANDERER Wert als der des Modells nicht
    const fremd = Object.entries(a).filter(([f, w]) => typeof w !== "object" && r.p[FELD[f] || f] != null && r.p[FELD[f] || f] !== w && !(f === "erwachsene" || f === "monat" || f === "ziel"));
    if (!gut(r) && (!r.frage || fremd.length)) { rot++; console.log(`FALSCH ${plus ? "(mit Meldung) " : ""}"${du}": ${fremd.length ? `ersetzt ${JSON.stringify(fremd)}` : "still verloren"}`); }
    else if (!gut(r) && process.env.ZEIGEN) console.log(`fragt  "${du}" -> ${r.frage}`);
  }
  for (const [du, a] of ERFUNDEN) {
    n++;
    const r = await lauf(du, a), da = Object.keys(a).filter((f) => r.p[FELD[f] || f] === a[f]);
    if (da.length) { rot++; console.log(`FALSCH erfunden und uebernommen "${du}": ${da}`); }
    else if (process.env.ZEIGEN) console.log(`abgewehrt "${du}" -> ${r.frage}`);
  }
  /* Funde aus dem Live-Lauf vom 27.12.2026 */
  const soll = (name, ok, was = "") => { n++; if (!ok) { rot++; console.log(`FALSCH ${name}: ${was}`); } };
  for (const du of ["wir sind zwei Erwachsene", "am 7. Juni", "Zimmer 7 bitte"]) { const r = await lauf(du, { wochen: 1 }, { gefragt: "reisende", bot: "Wer reist mit?" }); soll(`erfundene Woche "${du}"`, r.p.naechte == null, r.p.naechte); }
  // Kann der Kern die Dauer nicht deuten, zaehlt die zweite Lesung, auch wenn nach etwas anderem gefragt war
  ctx.AB.lesung = { roh: "zu zweit, 10 Tage", frage: "An welchem Tag?", gefragt: "anreise", je: { dauer: Promise.resolve({ naechte: 10, wochen: null, unklar: false }) } };
  let r = await lauf("zu zweit, 10 Tage", { erwachsene: 2, wochen: 1 }, { gefragt: "anreise", bot: "An welchem Tag?" }); ctx.AB.lesung = null;
  soll("zweite Lesung der Dauer", r.p.naechte === 10, r.p.naechte);
  const A = (t, f) => WK.auswahlAnsage(t, f), P = ["\\bpool\\b"];
  for (const [t, w] of [["Ich habe dir drei Hotels mit Pool und Frühstück rausgesucht, die in dein Budget passen. Welches möchtest du sehen?", "Ich habe dir drei Hotels mit Frühstück rausgesucht, die in dein Budget passen. Welches möchtest du sehen?"],
    ["Ich habe drei Hotels mit Frühstück und Pool gefunden.", "Ich habe drei Hotels mit Frühstück gefunden."], ["Ich habe drei Hotels mit Frühstück, Pool und Sauna gefunden.", "Ich habe drei Hotels mit Frühstück und Sauna gefunden."],
    ["Ich habe dir drei Hotels mit Pool rausgesucht.", "Ich habe dir drei Hotels rausgesucht."], ["Ich habe drei Hotels rausgesucht, nur die Finca hat einen Pool.", null], ["Das Hotel hat keinen Pool.", null], ["Soll ich nur Hotels mit Pool suchen?", null]])
    soll("Ansage der Auswahl", A(t, P) === (w ?? t), A(t, P));
  soll("Ansage ohne Fehlendes", A("Drei Hotels mit Pool\ngefunden.", []) === "Drei Hotels mit Pool\ngefunden.");
  // Andere Haeuser: Das Wort loest nur die zweite Lesung aus, sie entscheidet
  const echt = ctx.AB.auswahlLesen; let gelesen = 0;
  const andere = async (du, a, liest, vorlage = ["h03", "h14", "h24"]) => { gelesen = 0; ctx.AB.auswahlLesen = async () => { gelesen++; return liest; };
    const k = { lauf: { gespraech: [{ role: "user", content: du }], letzteVorlage: vorlage, zugSeit: 5 }, notieren() {} }, x = { ...a }; await WK.andereNachlesen(x, k); return x.will_neue_auswahl === true; };
  for (const du of ["Zeig mir bitte andere Häuser, diesmal alle mit Pool", "hast du noch weitere Vorschläge, aber günstiger?", "noch drei Hotels bitte, mit Meerblick", "gibts was anderes am Strand", "zeig mir mal neue schöne Ferienwohnungen", "Alternativen?"]) {
    soll(`andere "${du}"`, await andere(du, {}, "andere") && gelesen === 1, `Lesungen ${gelesen}`);
    soll(`andere, Lesung sagt nein "${du}"`, !(await andere(du, {}, "gezeigte")) && !(await andere(du, {}, null)));
  }
  for (const du of ["Hat das Petit Hotel einen Pool?", "vergleich die drei bitte", "das zweite gefällt mir", "doch lieber mit Halbpension", "ich möchte mehr Ruhe"]) { await andere(du, {}, "andere"); soll(`keine Lesung "${du}"`, gelesen === 0); }
  await andere("andere Häuser", {}, "andere", []); soll("ohne Auswahl keine Lesung", gelesen === 0);
  ctx.AB.auswahlLesen = echt;
  console.log(`${n - rot} richtig, ${rot} falsch`);
  process.exit(rot ? 1 : 0);
})();
