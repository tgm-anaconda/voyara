/* Breiter Test (02.01.2027): zufaellige Nachrichten ueber neun Themen, drei von vier mit
 * einem kuenstlichen Lesefehler (fehlt, falsch, erfunden). Arbeitet die Kontrolllesung,
 * darf nichts unbemerkt falsch im Stand landen.
 *   node agent/breit-test.cjs <saat> [anzahl] [einstellung]
 * einstellung: alles, ohneKontrolle, ohneNachlesen, ohneErinnern, nackt, nurNachlesen,
 * nurErinnern. KO=ausfall, kontrolleFalsch, kontrolleZusatz: auch die Kontrolle irrt
 * (nur zum Messen). Kostet nichts, kein echtes Modell. */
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
async function main(){for(let i=0;i<N;i++){
 const wahr=voll(),anz=w([1,1,2,2,3]),themen=[];while(themen.length<anz){const t=w(TH);if(!themen.includes(t))themen.push(t)}
 const neu=zz()<.5;const gef=neu?themen[0]:null;
 if(neu)for(const t of themen)for(const f of Object.keys(V[t][0][3]))delete wahr[f];
 const ist=c(wahr),it=themen.map(t=>{let x;do{x=w(V[t])}while(!neu&&Object.entries(x[3]).every(([f,y])=>J(wahr[f]??null)===J(y)));return x});
 for(const x of it)for(const[f,y]of Object.entries(x[3]))if(y===null)delete wahr[f];else wahr[f]=y;
 const vor=neu?"":w(["doch lieber ","ach, ich hätte es gern ","ändere das bitte: ",""]),du=vor+it.map(x=>x[0]).join(w([" und "," , "," und dann noch "]));
 const fehler=w(["keiner","weg","falsch","zusatz"]),ft=w(themen),form={},akt=[];
 for(const[k,t]of themen.entries()){let f=it[k][1];if(t===ft&&fehler==="weg")continue;if(t===ft&&fehler==="falsch"){let y;do{y=w(V[t])}while(J(y[1])===J(f));f=y[1]}
  if(!neu&&AKT[t]&&zz()<.6)akt.push({was:AKT[t],art:"ersetzen",werte:[String(Object.values(f)[0])]});else Object.assign(form,f)}
 if(fehler==="zusatz"){const t=w(TH.filter(t=>!themen.includes(t)));if(t){let y=w(V[t]);if(Object.entries(y[3]).every(([f,v])=>J(wahr[f]??null)===J(v)))y=V[t].find(z=>z!==y);Object.assign(form,y[1])}}
 if(akt.length)form.aktionen=akt;
 const ko=process.env.KO||"richtig",an=Object.assign({},...it.map(x=>x[2]));
 if(ko==="kontrolleFalsch"){const kt=w(themen),i=themen.indexOf(kt),key=Object.keys(it[i][2])[0];if(zz()<.5)delete an[key];else{let y;do{y=w(V[kt])}while(J(y[2])===J(it[i][2]));Object.assign(an,c(y[2]))}}
 if(ko==="kontrolleZusatz"){const t=w(TH.filter(t=>!themen.includes(t)));let y=w(V[t]);if(Object.entries(y[3]).every(([f,v])=>J(wahr[f]??null)===J(v)))y=V[t].find(z=>z!==y);Object.assign(an,c(y[2]))}
 ctx.__l=async q=>ko==="ausfall"?null:q.thema==="kontrolle"?c({frage_beantwortet:neu?"ja":"nein",angaben:an}):c(an[q.thema]||null);
 const alle=Object.assign({},...it.map(x=>x[1])),e3=w(["richtig","richtig","ausfall"]);
 ctx.__e=async q=>!erinnernAn||e3==="ausfall"?null:Object.fromEntries(Object.keys(q.werkzeug.function.parameters.properties).map(f=>[f,alle[f]??null]));
 vm.runInContext("var Modell={nachlesen:x=>__l(x),erinnern:x=>__e(x)};",ctx);
 const p={...ist,vonPerson:{}},l={...c(BASIS),profil:p,protokoll:[],annahmeOffen:[],gefragtWie:{},verlauf:[],nachrichtArt:"antwort",runde:1,zugSeit:++zug,log:[],gefragt:gef,zuletztGefragt:gef,gefragtVorher:gef,antwortAuf:gef,chips:[],chipFest:null,erinnert:null,gespraech:[{role:"assistant",content:gef?FR[gef]:"Ich habe dir drei Häuser herausgesucht. Möchtest du zu einem mehr erfahren?"},{role:"user",content:du}]};
 const k={lauf:l,notieren(e,d){l.protokoll.push({ereignis:e,...d})},freigabe:()=>"suchen",darf:()=>false,standKurz:()=>"",logZeile:n,sagen:n,standAnzeigen:n,sichern:n,antwortWerten:n,gespraechPush:n,sagenUndMerken:n,standFuerModell:()=>""};KN.lauf=l;
 try{ctx.AB.nachlesenStarten(k,du);if(gef){WK.fahrplanChipLesen(k,gef,du);WK.antwortSelbstLesen?.(k,gef,du)}await WK.werkzeuge.stand_merken.call(WK,{nachricht_art:neu?"antwort":"anweisung",frage_beantwortet:neu?"ja":"nein",...c(form)},k)}catch(e){abst.push(du+" "+e.stack.slice(0,200));continue}
 const fr=WK.bestaetigungRueckfrage(p,l)?.satz||(l.datumOffen||l.spanneWieder||l.leseKonflikt||(l.konfliktReihe||[]).length?"(offen)":"")||(l.annahmeOffen||[]).map(x=>x.text).join(" ");
 const diff=FELD.filter(f=>{const a=wahr[f]??null,b=p[f]??null;if(leer(a)&&leer(b)&&f!=="flug")return false;if(f==="flugAb")return!String(b||"").startsWith(a||"#");return J(a)!==J(b)});
 // Fehlt nur der Wert der offenen Frage, fragt der Fahrplan ohnehin neu
 const nochmal=diff.length&&neu&&diff.every(f=>p[f]==null&&themen.some(t=>f in V[t][0][3]&&WK.fahrplan(p,l)?.naechstes===t));
 const r=!diff.length?(fr?"richtig, mit Satz":"richtig"):fr?"falsch, fragt/sagt":nochmal?"falsch, fragt neu":"STILL FALSCH";
 (T[fehler]||={})[r]=(T[fehler][r]||0)+1;
 if(r==="STILL FALSCH"){const key=`${fehler} | ${fehler==="zusatz"?"":ft} | Kontrolle ${ko} | dritter ${e3} | ${neu?"Antwort":"Aenderung"}${form.aktionen?" (Aktion)":""}`;(still[key]||=[]).push(`${du} => ${J(form)} :: ${diff.map(f=>f+"="+J(p[f]??null)+" statt "+J(wahr[f]??null)).join(", ")}`)}
}
const falsch=Object.values(still).flat(),ges=Object.values(T).flatMap(x=>Object.values(x)).reduce((x,y)=>x+y,0);
falsch.slice(0,8).forEach(x=>console.log("  FALSCH "+x));abst.slice(0,3).forEach(x=>console.log("  ABSTURZ "+x));
if(process.env.ZEIGEN)console.table(T);
console.log(`${ges-falsch.length} richtig, ${falsch.length+abst.length} falsch`);process.exit(falsch.length||abst.length?1:0)}main();
