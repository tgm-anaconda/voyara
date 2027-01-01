/* Kontrolllesung (01.01.2027, Tom): Jede getippte Nachricht liest das Modell ein
   zweites Mal ganz, mit der gestellten Frage, ohne das Ergebnis der ersten Lesung.
   Hier liest die erste Lesung absichtlich falsch oder gar nichts - als Antwort auf
   die Frage, waehrend eine andere Frage offen ist und als spaetere Aenderung. Nichts
   davon darf still falsch im Stand stehen oder still verloren gehen. Ohne echtes Modell. */
const R=__dirname+"/",vm=require("vm"),{WK,KN,ctx}=require(R+"satzbank-daten.cjs").laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung;",ctx);ctx.AB.lesung=null;
const J=JSON.stringify,c=(x)=>JSON.parse(J(x)),n=()=>{};
const FR={zeit:"Wann soll es losgehen?",dauer:"Wie lange soll die Reise werden?",reisende:"Wer reist mit?",art:"Hotel oder Ferienwohnung?",ziel:"Wohin soll es gehen?",flug:"Soll ein Flug dazu, oder nur die Unterkunft?",flugAb:"Von welchem Flughafen?",verpflegung:"Welche Verpflegung soll es sein?",preis:"Hast du beim Preis eine feste Grenze, oder bist du da offen?",bewertung:"Wie gut sollen die Gästebewertungen mindestens sein?",anreise:"An welchem Tag im Juni wollt ihr anreisen?",anzahl:"Wie viele Häuser soll ich dir zusammenstellen?"};
const VOLL={monat:6,naechte:7,erwachsene:2,kinder:0,personen:2,typ:"hotel",artGenannt:true,flug:true,flugAb:"Hamburg",zielId:"kreta",verpflegung:"fruehstueck",maxPreis:150,mindestbewertung:4,anreise:"2027-06-10"};
const LEER={zeit:["monat","anreise"],dauer:["naechte"],reisende:["erwachsene","kinder","personen"],art:["typ","artGenannt"],ziel:["zielId"],flug:["flug","flugAb"],flugAb:["flugAb"],verpflegung:["verpflegung"],preis:["maxPreis"],bewertung:["mindestbewertung"],anreise:["anreise"],anzahl:[]};
// falsche erste Lesung: Auslassung, Egal statt Wert, falscher Wert
const B=[
["zeit","im August",{monat:8},{monat:8},[{},{monat:7}],{monat:8,unklar:false}],
["dauer","10 Nächte",{naechte:10},{naechte:10},[{},{naechte:12},{naechte:1}],{naechte:10,unklar:false}],
["reisende","wir sind 4 Erwachsene",{},{erwachsene:4},[{},{erwachsene:3,kinder:0},{erwachsene:2,kinder:2}],{erwachsene:4,kinder:0,unklar:false}],
["art","lieber eine Ferienwohnung",{},{typ:"apartment"},[{},{typ:"hotel"},{artEgal:true}],{typ:"ferienwohnung"}],
["ziel","nach Sardinien",{},{zielId:"sardinien"},[{},{ziel:"mallorca"},{zielOffen:true}],null],
["flug","ohne Flug bitte",{},{flug:false},[{},{flug:true}],null],
["flugAb","ab Stuttgart",{},{flugAb:"Stuttgart"},[{},{flugAb:"Hannover"},{flugAbEgal:true}],{orte:["Stuttgart"],egal:false}],
["verpflegung","mit Halbpension",{},{verpflegung:"halb"},[{},{verpflegung:"voll"},{verpflegungEgal:true}],{verpflegung:"halb"}],
["preis","höchstens 200 Euro pro Nacht",{},{maxPreis:200},[{},{maxPreis:20},{preisEgal:true},{budgetGesamt:200}],{art:"grenze",betrag:200,fuer:"nacht"}],
["preis","das billigste",{},{preisGuenstig:true},[{},{preisEgal:true},{maxPreis:50}],{art:"guenstig",betrag:null,fuer:"unklar"}],
["bewertung","Bewertung mindestens 4,7",{},{mindestbewertung:4.7},[{},{mindestbewertung:4.5},{bewertungEgal:true}],{note:4.7,art:"note"}],
["anreise","am 14. Juni",{},{anreise:"-06-14"},[{},{anreise:"2027-06-04"},{anreise:"2027-06-15"}],{tag:14,monat:6}],
["strand","höchstens 300 Meter zum Strand",{},{maxStrand:1},[{},{maxStrandMeter:3000},{strandEgal:true}],{meter:300}],
["pool","mit Pool bitte",{},{_wunsch:"pool"},[{},{wuensche:["ruhe"]}],null]];
LEER.strand=["maxStrand"];LEER.pool=[];
const K={ziel:["ziel",{orte:["Sardinien"],offen:false}],flug:["flug",{flug:false}],art:["unterkunft",{typ:"ferienwohnung"}]};
let gut=0,schlecht=0;const fehler=[],soll=(n,ok,i="")=>{if(ok)gut++;else{schlecht++;fehler.push(n+" "+i)}};
const bauen=(du,prof,gef,bot)=>{const p={vonPerson:{},...c(prof)};const l={profil:p,protokoll:[],annahmeOffen:[],gefragtWie:{},verlauf:[{rolle:"bot",text:bot}],nachrichtArt:"antwort",runde:1,zugSeit:77,log:[],gefragt:gef,zuletztGefragt:gef,gefragtVorher:gef,antwortAuf:gef,chips:[],gespraech:[{role:"assistant",content:bot},{role:"user",content:du}]};
 const k={lauf:l,notieren(e,d){l.protokoll.push({ereignis:e,...d})},freigabe:()=>"suchen",darf:()=>false,standKurz:()=>"",logZeile:n,sagen:n,standAnzeigen:n,sichern:n,antwortWerten:n,gespraechPush:n,sagenUndMerken:n};KN.lauf=l;return{p,l,k}};
const zug=async({l,k,p},du,a,angaben,drittes,gef=null,art="antwort",zweit=null)=>{const rufe=[];
 ctx.__l=async(x)=>{rufe.push(x);return x.thema==="kontrolle"?(angaben?{frage_beantwortet:"unklar",angaben:c(angaben)}:null):zweit&&zweit[x.thema]||null};
 ctx.__e=async(x)=>{rufe.push({thema:"nachsehen",felder:Object.keys(x.werkzeug.function.parameters.properties)});if(!drittes)return null;const f=Object.keys(x.werkzeug.function.parameters.properties);return Object.fromEntries(f.map((y)=>[y,drittes[y]??null]))};
 vm.runInContext("var Modell={nachlesen:(x)=>__l(x),erinnern:(x)=>__e(x)};",ctx);
 ctx.AB.nachlesenStarten(k,du);if(gef){WK.fahrplanChipLesen(k,gef,du);WK.antwortSelbstLesen?.(k,gef,du)}
 await WK.werkzeuge.stand_merken.call(WK,{nachricht_art:art,frage_beantwortet:"ja",selbst_genannt:Object.keys(a),...c(a)},k);
 return{rufe,frage:WK.bestaetigungRueckfrage(p,l)}};
(async()=>{const T={};
for(const [th,du,_x,ziel,erste,zweit] of B)for(const a of erste)for(const lage of ["Frage offen","andere Frage offen","Änderung"])for(const nach of ["richtig","ausfall"]){
 if(th==="pool")continue;                                       // Wuensche liest die Erinnerung (erinnerung-test)
 const prof=c(VOLL);if(lage!=="Änderung")for(const f of LEER[th])delete prof[f];if(prof.erwachsene==null)delete prof.personen;
 const fth=th==="strand"?"ausstattung":th,gef=lage==="Frage offen"?fth:lage==="andere Frage offen"?(fth==="ausstattung"?"bewertung":"ausstattung"):null,bot=gef?FR[gef]||"Worauf kommt es dir bei der Unterkunft an?":"Ich habe dir drei Häuser herausgesucht.";
 const x=bauen(du,prof,gef,bot),{p,l}=x,[kt,kw]=K[th]||[th,zweit],name=`${lage} | ${th} "${du}" erste ${J(a)} nachsehen ${nach}`;
 const DRITT={monat:8,naechte:10,erwachsene:4,kinder:0,typ:"apartment",ziel:"sardinien",flug:false,flugAb:"Stuttgart",verpflegung:"halb",mindestbewertung:4.7,anreise:"2027-06-14",maxStrandMeter:300,...(du.includes("billigste")?{preisGuenstig:true}:{maxPreis:200})};
 const FELD={zeit:["monat"],dauer:["naechte"],reisende:["erwachsene","kinder"],art:["typ"],ziel:["ziel"],flug:["flug"],flugAb:["flugAb"],verpflegung:["verpflegung"],preis:["maxPreis","preisGuenstig"],bewertung:["mindestbewertung"],anreise:["anreise"],strand:["maxStrandMeter"]}[th];
 let r;try{r=await zug(x,du,a,{[kt]:kw},nach==="richtig"?Object.fromEntries(FELD.map((f)=>[f,DRITT[f]])):null,gef,lage==="Änderung"?"anweisung":"antwort",{[kt]:kw})}catch(e){soll(name,false,"ABSTURZ "+e.message);continue}
 const passt=(q)=>Object.entries(ziel).every(([f,w])=>f==="anreise"?String(q[f]||"").endsWith(w):f==="flugAb"?String(q[f]||"").startsWith(w):J(q[f])===J(w));
 const ok=passt(p),fr=r.frage?.satz||(l.datumOffen||l.spanneWieder?"(offen)":"")||(l.annahmeOffen||[]).map((y)=>y.text).join(" ");
 const MAP={ziel:"zielId",maxStrandMeter:"maxStrand"},falsch=Object.entries(a).some(([f,w])=>{const g=MAP[f]||f;return J(p[g])!==J(prof[g])&&p[g]!=null&&p[g]!==false});
 const neu=WK.fahrplan(p,l)?.naechstes===fth&&!falsch,e=ok?"richtig":fr?"fragt nach":neu?"fragt neu":falsch?"FALSCH STILL":"GEHT UNTER";
 (T[lage]||={})[e]=(T[lage][e]||0)+1;soll(name,/^[a-z]/.test(e),e+" "+J(l.protokoll.filter((y)=>/kontroll|nachgel|erinnert|verworf/.test(y.ereignis))).slice(0,400));
 // Ein Klick auf die richtige Antwort setzt sie
 if(!ok&&r.frage?.wirkung){const ch=r.frage.chips.find((y)=>{const q={...c(p),...(r.frage.wirkung[y]||{})};return passt(q)});soll(name+" Knopf",!!ch,J(r.frage));soll(name+" Satz",!/undefined|null|\[object|true|false/.test(r.frage.satz),r.frage.satz)}
}
// --- Einzelne Regeln
const Q="Wie gut sollen die Gästebewertungen mindestens sein?";
{const x=bauen("ab 4,5 und doch lieber halbpension",{...VOLL,mindestbewertung:undefined},"bewertung",Q),r=await zug(x,"ab 4,5 und doch lieber halbpension",{mindestbewertung:4.5,verpflegung:"voll"},{bewertung:{note:4.5,art:"note"},verpflegung:{verpflegung:"halb"}},null,"bewertung");
 soll("Toms Beispiel: Note gilt",x.p.mindestbewertung===4.5,x.p.mindestbewertung);soll("Toms Beispiel: fragt",/Vollpension oder Halbpension\?/.test(r.frage?.satz||""),r.frage?.satz);
 const kt=r.rufe.find((y)=>y.thema==="kontrolle");soll("Frage geht mit",kt?.frage===Q,J(kt));soll("Ergebnis der ersten Lesung geht nicht mit",!/voll/i.test(J(kt)),J(kt))}
{const x=bauen("halbpension und hotel, ab stuttgart",{...VOLL,verpflegung:undefined,typ:undefined,artGenannt:false,flugAb:undefined},"verpflegung",FR.verpflegung),r=await zug(x,"halbpension und hotel, ab stuttgart",{verpflegung:"voll",typ:"apartment",flugAb:"Hannover"},{verpflegung:{verpflegung:"halb"},unterkunft:{typ:"hotel"},flugAb:{orte:["Stuttgart"],egal:false}},null);
 const saetze=[];let f=r.frage;for(let i=0;i<4&&f;i++){saetze.push(f.satz);(x.l.bestaetigtGefragt||={})[f.schluessel]=true;Object.assign(x.p,f.wirkung[f.chips[1]]);x.l.zugSeit++;x.l.leseKonflikt=null;f=WK.bestaetigungRueckfrage(x.p,x.l)}
 soll("drei Widersprueche nacheinander gefragt",saetze.length===3&&x.p.verpflegung==="halb"&&x.p.typ==="hotel"&&/^Stuttgart/.test(x.p.flugAb||""),J([saetze,x.p.verpflegung,x.p.typ,x.p.flugAb]))}
// Steht schon eine andere Rueckfrage an, wartet die der Kontrolle
{const x=bauen("ab stuttgart",VOLL,null,"Ich habe dir drei Häuser herausgesucht.");await zug(x,"ab stuttgart",{},{flugAb:{orte:["Stuttgart"],egal:false}},null);x.l.zugSeit++;const f=WK.bestaetigungRueckfrage(x.p,x.l);soll("Rueckfrage wartet",/Stuttgart\?/.test(f?.satz||""),J(f));
 (x.l.bestaetigtGefragt||={})[f?.schluessel]=true;x.l.zugSeit++;soll("nur einmal gefragt",!WK.bestaetigungRueckfrage(x.p,x.l))}
// Die Kontrolle bestaetigt den alten Stand, die erste Lesung aendert ihn: zur Wahl stellen
{const x=bauen("bis 150, und weiter mit halbpension",{...VOLL,verpflegung:"halb"},null,"Ich habe dir drei Häuser herausgesucht."),r=await zug(x,"bis 150, und weiter mit halbpension",{verpflegung:"voll"},{verpflegung:{verpflegung:"halb"}},null);soll("alter Stand zur Wahl",/Vollpension oder Halbpension\?/.test(r.frage?.satz||"")&&x.p.verpflegung==="halb",J([r.frage,x.p.verpflegung]))}
// Abflughafen, obwohl bisher kein Flug gewuenscht war
{const x=bauen("und ab stuttgart bitte",{...VOLL,flug:false,flugAb:undefined},null,"Ich habe dir drei Häuser herausgesucht."),r=await zug(x,"und ab stuttgart bitte",{},{flugAb:{orte:["Stuttgart"],egal:false}},null);soll("Abflughafen ohne Flug",/Stuttgart\?/.test(r.frage?.satz||""),J([r.frage,x.l.konfliktReihe,x.l.kandidatFrage]))}
// "überrasch mich" bei festem Ziel: fragen, nicht still uebergehen
for(const an of [null,{ziel:{orte:[],offen:true}}]){const x=bauen("überrasch mich",VOLL,null,"Ich habe dir drei Häuser herausgesucht."),r=await zug(x,"überrasch mich",{zielOffen:true},an,null);soll("überrasch mich",x.p.zielId==="kreta"&&/Reiseziel bist du offen\?/.test(r.frage?.satz||"")&&r.frage.wirkung.Ja?.zielOffen===true,J([r.frage,x.p.zielId,x.l.kandidatFrage]))}
// Kein Alarm, wo keiner sein soll
for(const [du,a,an,art,pruef] of [["was kostet halbpension?",{},{verpflegung:{verpflegung:"halb"}},"frage",(p)=>p.verpflegung==="fruehstueck"],["ja genau",{},{verpflegung:{verpflegung:"halb"}},"antwort",(p)=>p.verpflegung==="fruehstueck"],
 ["letztes jahr waren wir auf sardinien",{},{ziel:{orte:["Sardinien"]}},"antwort",(p)=>p.zielId==="kreta"],["mach weiter so",{},{},"antwort",()=>true],["ab hamburg bleibt",{flugAb:"Hamburg"},{flugAb:{orte:["Hamburg"],egal:false}},"antwort",(p)=>p.flugAb==="Hamburg"],
 ["lieber 10 nächte",{naechte:10},{dauer:{naechte:10}},"antwort",(p)=>p.naechte===10&&p.maxPreis===150]]){const x=bauen(du,VOLL,null,"Ich habe dir drei Häuser herausgesucht."),r=await zug(x,du,a,an,{},null,art);soll(`kein Alarm: ${du}`,pruef(x.p)&&!r.frage,J([r.frage,x.p]).slice(0,300))}
// Faellt die Kontrolle aus oder kommt Unsinn, laeuft alles wie ohne sie
for(const an of [null,"quatsch",[],{verpflegung:"halb"},{verpflegung:{verpflegung:"pizza"}},{zeit:{monat:99}},{anreise:{tag:77}},{ziel:{orte:["Atlantis"]}}]){const x=bauen("mit halbpension",{...VOLL,verpflegung:undefined},"verpflegung",FR.verpflegung);try{await zug(x,"mit halbpension",{verpflegung:"halb"},an,{verpflegung:"halb"},"verpflegung");soll("Ausfall "+J(an),x.p.verpflegung==="halb",J(x.p.verpflegung))}catch(e){soll("Ausfall "+J(an),false,e.message)}}
// Server kennt jedes Thema der Kontrolle
{const api=require("fs").readFileSync(R+"../api/agent.js","utf8"),t=api.slice(api.indexOf("NACHLESEN.kontrolle"),api.indexOf("function nachlesenKoerper"));for(const th of Object.keys(ctx.AB.KONTROLLE))soll("Server kennt "+th,t.includes(`"${th==="art"?"unterkunft":th}"`))}
console.table(T);console.log(`${gut} richtig, ${schlecht} falsch`);console.log(fehler.slice(0,+process.env.N||25).join("\n"));process.exit(schlecht?1:0)})();
