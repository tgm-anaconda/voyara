/* Nachrichten ohne Wunsch (02.01.2027): Fragen, Erzaehltes, Zustimmung. Das Modell
 * erfindet dazu jede moegliche Angabe, als Feld und als Aktion. Feststehendes darf sich
 * dann nie unbemerkt aendern.   node agent/ohnewunsch-test.cjs <0-3>   (kostenlos) */
const R=__dirname+"/",vm=require("vm"),{WK,KN,ctx}=require(R+"satzbank-daten.cjs").laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung; this.SS = STELLSCHRAUBEN;",ctx);
const J=JSON.stringify,c=x=>x==null?x:JSON.parse(J(x)),n=()=>{},[saat,N,ein]=[+process.argv[2]||1,+process.argv[3]||500,process.argv[4]||"alles"];
let s=saat*7919;const zz=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296},w=a=>a[Math.floor(zz()*a.length)];
if(ein==="ohneKontrolle"||ein==="nackt"||ein==="nurNachlesen")ctx.SS.kontrolle=false;
if(ein==="ohneNachlesen"||ein==="nackt"||ein==="nurErinnern")ctx.SS.nachlesen=[];if(ein==="nurErinnern")ctx.SS.kontrolle=false;
const erinnernAn=!["ohneErinnern","nackt","nurNachlesen"].includes(ein);
// Thema: [Satz, Formular, Kontrolle, Stand]
const V={
zeit:[["im juli",7],["im august",8],["im mai",5],["im oktober",10],["anfang september",9],["irgendwann im juni",6]].map(([t,m])=>[t,{monat:m},{zeit:{monat:m,unklar:false}},{monat:m}]),
dauer:[["10 nächte",10],["zwei wochen",14],["eine woche",7],["5 nächte",5],["neun nächte",9],["12 übernachtungen",12]].map(([t,m])=>[t,{naechte:m},{dauer:{naechte:m}},{naechte:m}]),
reisende:[["zwei erwachsene",2,0],["zu dritt, drei erwachsene",3,0],["zwei erwachsene und ein kind",2,1],["ich reise allein",1,0],["vier erwachsene",4,0]].map(([t,e,k])=>[t,{erwachsene:e,kinder:k},{reisende:{erwachsene:e,kinder:k,unklar:false}},{erwachsene:e,kinder:k}]),
art:[["ein hotel","hotel"],["eine ferienwohnung","apartment"]].map(([t,x])=>[t,{typ:x},{unterkunft:{typ:x==="hotel"?"hotel":"ferienwohnung"}},{typ:x}]),
ziel:[["nach mallorca","mallorca"],["nach kreta","kreta"],["an die algarve","algarve"],["nach barcelona","barcelona"],["nach teneriffa","teneriffa"],["nach sardinien","sardinien"]].map(([t,x])=>[t,{ziel:x},{ziel:{orte:[x],offen:false}},{zielId:x}]),
flugAb:[["ab köln","Köln"],["ab hamburg","Hamburg"],["ab frankfurt","Frankfurt"],["ab stuttgart","Stuttgart"],["ab berlin","Berlin"]].map(([t,x])=>[t,{flugAb:x},{flugAb:{orte:[x],egal:false}},{flugAb:x}]),
verpflegung:[["mit halbpension","halb"],["all inclusive","ai"],["nur mit frühstück","fruehstueck"],["ohne verpflegung","ohne"],["mit vollpension","voll"]].map(([t,x])=>[t,{verpflegung:x},{verpflegung:{verpflegung:x}},{verpflegung:x}]),
preis:[["höchstens 180 euro pro nacht für alle zusammen","maxPreis",180,"nacht"],["maximal 220 euro die nacht für die ganze unterkunft","maxPreis",220,"nacht"],["insgesamt höchstens 2500 euro für die ganze reise","budgetGesamt",2500,"gesamt"],["budget 3000 euro insgesamt","budgetGesamt",3000,"gesamt"]].map(([t,f,b,a])=>[t,{[f]:b},{preis:{betrag:b,fuer:a,art:"grenze"}},{[f]:b,[f==="maxPreis"?"budgetGesamt":"maxPreis"]:null}]),
bewertung:[["ab 4,5 bei den bewertungen",4.5],["bewertung mindestens 4,0",4],["mindestens 4,2 bei den gästebewertungen",4.2]].map(([t,x])=>[t,{mindestbewertung:x},{bewertung:{note:x,art:"note"}},{mindestbewertung:x}])};
const TH=Object.keys(V),AKT={ziel:"ziel",flugAb:"flugAb",zeit:"monat"},KO={art:"unterkunft"};
const FR={zeit:"Wann möchtest du ungefähr losfliegen?",dauer:"Wie lange soll die Reise werden?",reisende:"Wer reist mit?",art:"Soll es ein Hotel werden, eine Ferienwohnung, oder darf ich dir beides zusammen zeigen?",ziel:"Soll es eher in eine warme oder eher in eine kalte Gegend gehen, oder hast du schon ein Ziel im Kopf?",flugAb:"Von welchem Flughafen möchtest du fliegen?",verpflegung:"Welche Verpflegung soll es sein - All Inclusive, Halbpension, nur Frühstück, oder ist dir das egal?",preis:"Hast du beim Preis eine feste Grenze, oder bist du da offen?",bewertung:"Wie gut sollen die Gästebewertungen mindestens sein - ab 4,0, ab 4,5, oder ist dir das egal?"};
const BASIS=c(KN.lauf||{}),MERK={},T={},still={},abst=[];let zug=0;
const voll=()=>{const st={};for(const t of TH)Object.assign(st,w(V[t])[3]);return{...st,flug:true,personen:2,artGenannt:true}};
const FELD=["monat","naechte","erwachsene","kinder","typ","zielId","flugAb","verpflegung","maxPreis","budgetGesamt","mindestbewertung","flug","zieleAuswahl","ausstattung","anreise"];
const leer=x=>x==null||x===0||x===false||Array.isArray(x)&&!x.length||x==="";

const NIX=[["was kostet halbpension?","frage"],["gibt es da auch ferienwohnungen?","frage"],["fliegt ihr auch ab münchen?","frage"],["wie warm ist es da im august?","frage"],["was ist mit kreta, ist das schöner?","frage"],["wie weit ist es zum strand?","frage"],["letztes jahr waren wir auf sardinien, das war super","sonstiges"],["im hotel letztes mal hatten wir all inclusive, das war uns zu viel","sonstiges"],["meine schwester war im juli auf teneriffa","sonstiges"],["früher haben wir immer 3000 euro ausgegeben","sonstiges"],["das zweite gefällt mir gut","sonstiges"],["klingt gut, danke","sonstiges"],["hmm, da muss ich kurz überlegen","sonstiges"],["ok super","sonstiges"],["erzähl mir mehr über das erste hotel","sonstiges"],["mein kollege war da mal 14 nächte","sonstiges"],["die bewertungen sehen gut aus","sonstiges"],["hauptsache wir kommen mal raus","sonstiges"],["kann ich das später noch ändern?","frage"],["warum hast du mir das vorgeschlagen?","frage"]];
const Tn={},Sn={};(async()=>{const nr=+process.argv[2]%4;for(const[qi,[du,art]]of NIX.entries()){if(qi%4!==nr)continue;for(const t of TH)for(const wert of V[t])for(const akt of [0,1])for(const ko of [process.env.KO||"leer"])for(const e3 of ["richtig"]){
 const ist=voll();if(Object.entries(wert[3]).every(([f,v])=>J(ist[f]??null)===J(v)))continue;if(akt&&!AKT[t])continue;
 const form=akt?{aktionen:[{was:AKT[t],art:"ersetzen",werte:[String(Object.values(wert[1])[0])]}]}:c(wert[1]);
 ctx.__l=async q=>ko==="ausfall"?null:q.thema==="kontrolle"?{frage_beantwortet:"nein",angaben:{}}:null;ctx.__e=async q=>e3==="ausfall"?null:Object.fromEntries(Object.keys(q.werkzeug.function.parameters.properties).map(f=>[f,null]));
 vm.runInContext("var Modell={nachlesen:x=>__l(x),erinnern:x=>__e(x)};",ctx);
 const p={...c(ist),vonPerson:{}},l={...c(BASIS),profil:p,protokoll:[],annahmeOffen:[],gefragtWie:{},verlauf:[],nachrichtArt:"antwort",runde:1,zugSeit:++zug,log:[],gefragt:null,chips:[],chipFest:null,erinnert:null,gespraech:[{role:"assistant",content:"Ich habe dir drei Häuser herausgesucht. Möchtest du zu einem mehr erfahren?"},{role:"user",content:du}]};
 const k={lauf:l,notieren(e,d){l.protokoll.push({ereignis:e,...d})},freigabe:()=>"suchen",darf:()=>false,standKurz:()=>"",logZeile:n,sagen:n,standAnzeigen:n,sichern:n,antwortWerten:n,gespraechPush:n,sagenUndMerken:n,standFuerModell:()=>""};KN.lauf=l;
 try{ctx.AB.nachlesenStarten(k,du);await WK.werkzeuge.stand_merken.call(WK,{nachricht_art:art,frage_beantwortet:"nein",...form},k)}catch(e){abst.push(e.stack.slice(0,200));continue}
 const fr=WK.bestaetigungRueckfrage(p,l)?.satz||(l.leseKonflikt||l.datumOffen?"(offen)":"")||(l.annahmeOffen||[]).map(x=>x.text).join(" "),diff=FELD.filter(f=>!(leer(ist[f])&&leer(p[f]))&&J(ist[f]??null)!==J(p[f]??null));
 const r=!diff.length?(fr?"bleibt, fragt":"bleibt"):fr?"geaendert, sagt es":"STILL GEAENDERT",key=`Kontrolle ${ko}, dritter ${e3}`;(Tn[key]||={})[r]=(Tn[key][r]||0)+1;if(r==="STILL GEAENDERT")(Sn[key+" | "+t+(akt?" Aktion":"")]||=[]).push(du+" "+J(form));if(r==="bleibt, fragt"&&ko==="leer"&&e3==="richtig")(Sn["unnoetig gefragt | "+t]||=[]).push(du+" "+J(form)+" -> "+fr)}}
 const falsch=Object.entries(Sn).filter(([x])=>x.startsWith("Kontrolle")).flatMap(([,v])=>v),ges=Object.values(Tn).flatMap(x=>Object.values(x)).reduce((x,y)=>x+y,0);
 falsch.slice(0,8).forEach(x=>console.log("  FALSCH "+x));abst.slice(0,3).forEach(x=>console.log("  ABSTURZ "+x));if(process.env.ZEIGEN)console.log(Tn,Sn);
 console.log(`${ges-falsch.length} richtig, ${falsch.length+abst.length} falsch`);process.exit(falsch.length||abst.length?1:0)})();
