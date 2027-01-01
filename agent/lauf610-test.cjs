/* Toms Lauf mit v610 (01.01.2027), ohne Modell und ohne Kosten.
 *
 *   node agent/lauf610-test.cjs
 *
 * 1 Betraege in Umgangssprache, pro Person, auch nach der Rueckfrage des Kerns.
 * 2 Schnee, Nordlichter und fremde Wuensche bekommen eine Antwort.
 * 3 Ein Jahr ausserhalb der zwoelf Monate wird gesagt, nicht still umgerechnet.
 * 4 Ein blankes Nein auf die Sammelfrage ist kein Ja.
 * 5 "ohne Tirol" ist ein Ausschluss, auch wenn Tirol nicht einzeln dasteht.
 * 6 Die neue Zahl steht nur einmal da. */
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

const J = new Date().getFullYear(), fam = { erwachsene: 2, kinder: 3, personen: 5, kinderAlter: [4, 4, 4], typ: "apartment", zielId: null, zielOffen: true, flug: false, monat: 3, naechte: 7, von: null, bis: null };
const frage = (l, p) => WK.bestaetigungRueckfrage(p, l);

(async () => {
  // ---------- 1 Preis ----------
  for (const [t, soll] of [["ein fuffi", 50], ["maximal nen Fuffi", 50], ["fuffzig", 50], ["zwei fuffis", 100], ["n hunni", 100], ["zwei hunnis", 200], ["2 hunnis", 200], ["nen halben hunni", 50], ["ein zwanni", 20],
    ["50 takken pro nacht pro person", 50], ["noch nen zwanni drauf", null], ["der hund kommt mit", null], ["250 euro", 250], ["2k", 2000], ["höchstens 120 pro nacht, am 10. Januar", 120]]) pruefe(`Betrag "${t}"`, WK.betragAusText(t), soll);
  const pruefPreis = async (satz, { gefragt = null, bot = "Wie viel darf es ungefähr höchstens kosten, pro Nacht oder für den ganzen Aufenthalt?", profil = {} } = {}) => {
    const l = { profil: { ...fam, vonPerson: {}, ...profil }, gefragt, verlauf: [{ rolle: "bot", text: bot }], gespraech: [], chips: [] };
    const k = Object.assign(Object.create(KN), { lauf: l, sagt: null, notieren() {}, auswahlKlaeren: async (t, o, art, opt, kern) => ({ wahl: kern }), modellSiehtEsAuch: async () => true, sagen() {}, gespraechPush() {}, sichern() {}, sagenUndMerken(s) { this.sagt = s; }, restMerken() {} });
    await k.budgetPruefen(satz, {}); return { d: l.preisDirekt || null, sagt: k.sagt };
  };
  for (const s of ["50 takken pro nacht pro person", "50 pro nase", "ein fuffi pro kopf", "50 je Erwachsenen", "50 pro mann pro nacht"]) pruefe(`pro Person: ${s}`, (await pruefPreis(s)).d, { feld: "maxPreis", wert: 250, proPerson: 50 });
  for (const s of ["50 takken", "maximal ein fuffi sag ich", "50"]) pruefe(`Bezug offen: ${s}`, (await pruefPreis(s)).sagt, "Gelten die 50 € pro Nacht für euch alle zusammen oder pro Person?");
  pruefe("kein Preis: Koffer pro Person", (await pruefPreis("2 koffer pro person", { bot: "Wie fliegt ihr?" })), { d: null, sagt: null });
  pruefe("kein Preis: Zahl zu anderem Thema", (await pruefPreis("12", { bot: "Wie viele Nächte sollen es sein?" })), { d: null, sagt: null });
  for (const [s, n] of [["maximal ein fuffi", 50], ["n hunni höchstens", 100], ["zwei hunnis für alle", 200], ["ein zwanni pro nacht", 20]]) { const z = await zug(s, { maxPreis: n }, { ...fam }, "preis"); pruefe(`Modellwert bleibt: ${s}`, z.p.maxPreis ?? null, n); }
  for (const typ of ["apartment", "hotel"]) { const z = await zug("50 takken pro nacht pro person", { maxPreis: 50 }, { ...fam, typ }, "preis"); pruefe(`${typ}: mal Personen`, [z.p.maxPreis, z.p.preisProPerson, /50 € pro Person, bei 5 Reisenden/.test(z.sagt)], [250, 50, true]); }
  { const z = await zug("die kinder sind jeweils 4", { kinderAlter: [4, 4, 4] }, { ...fam, kinderAlter: [], maxPreis: 200 }, "kinderAlter"); pruefe("jeweils beim Alter rechnet nichts um", z.p.maxPreis, 200); }
  { const z = await zug("ein koffer pro person", { koffer: 1 }, { ...fam, maxPreis: 200 }, "koffer"); pruefe("Koffer pro Person rechnet nichts um", z.p.maxPreis, 200); }
  { const z = await zug("n pfund pro nase", { maxPreis: 20 }, { ...fam }, "preis"), f = frage(z.l, z.p); pruefe("Unbekanntes Wort: vorlegen, nicht setzen", [z.p.maxPreis ?? null, f?.satz], [null, "Meinst du 20 € pro Nacht für euch alle zusammen oder pro Person?"]); }
  { const z = await zug("n pfund pro nacht", { maxPreis: 20 }, { ...fam, erwachsene: 1, kinder: 0, personen: 1, kinderAlter: [] }, "preis"), f = frage(z.l, z.p); pruefe("... allein: Ja/Nein", f?.satz, "Habe ich dich richtig verstanden: höchstens 20 € pro Nacht?"); }
  for (const s of ["es soll billig sein", "günstig pro nacht", "nicht zu teuer pro person", "normal halt"]) { const z = await zug(s, { maxPreis: 90 }, { ...fam }, "preis"), f = frage(z.l, z.p); pruefe(`Ohne Zahl bleibt offen: ${s}`, [z.p.maxPreis ?? null, /90/.test(f?.satz || ""), /Wie viel darf es/.test(f?.satz || "")], [null, false, true]); }

  // ---------- 2 Wuensche ----------
  for (const s of ["gerne auf spa sauberkeit und schnee achten", "du sollst noch gucken ob es schnee gibt zu der zeit", "wir wollen ski fahren"]) {
    const z = await zug(s, { wuensche: ["umgebung"] }, { ...fam, anreise: `${J}-03-28`, zieleErlaubt: ["lappland", "wien", "ostsee", "tirol"] }, "gewichtung");
    pruefe(`Schnee: ${s}`, z.sagt.includes("Nach Schnee kann ich hier nicht gezielt suchen. Ende März ist er in Lappland sehr wahrscheinlich, in Tirol vor allem weiter oben in den Bergen zu erwarten, in Wien und an der Ostsee eher nicht zu erwarten."));
  }
  { const z = await zug("polarlichter wären toll", { wuensche: [] }, { ...fam, zieleErlaubt: ["lappland", "wien"] }, "gewichtung"); pruefe("Polarlichter", z.sagt.includes("Im März sind sie in Lappland bei klarem Himmel gut möglich, in Wien eher nicht zu erwarten.")); }
  { const z = await zug("bitte ohne schnee", {}, { ...fam }, "gewichtung"); pruefe("Ohne Schnee: kein Satz", /Nach Schnee/.test(z.sagt), false); }
  { const z = await zug("wir wollen in den schnee", { richtung: "kalt" }, { ...fam, monat: null, naechte: null }, "ziel"); pruefe("Schnee als Richtung ohne Monat: kein Satz", /Nach Schnee/.test(z.sagt), false); }
  { const z = await zug("schnee im juli", {}, { ...fam, monat: 7, zielId: "kreta" }, "gewichtung"); pruefe("Juli auf Kreta", z.sagt.includes("Im Juli ist er auf Kreta eher nicht zu erwarten.")); }
  const punkt = (du, a) => WK.erinnerungen({ nachricht_art: "antwort", ...a }, kern({ profil: { ...fam, vonPerson: {} }, gespraech: [{ role: "user", content: du }] }), du).find((x) => x.thema === "wunsch_unbekannt");
  pruefe("Falsches Merkmal: noch einmal lesen", !!punkt("und ein weinberg in der nähe", { wuensche: ["umgebung"] }));
  pruefe("Passendes Wort: keine zweite Lesung", !!punkt("schöne ausflüge in der umgebung", { wuensche: ["umgebung"] }), false);
  pruefe("Pool: keine zweite Lesung", !!punkt("pool wäre super", { wuensche: ["pool"] }), false);
  { const a = { wuensche: ["umgebung"] }, x = punkt("und ein weinberg in der nähe", a); pruefe("Nur Worte der Person zaehlen", [x.werten({ wunsch_unbekannt: ["Hafen"] }), x.werten({ wunsch_unbekannt: ["weinberg"] })], [false, true]); }

  // ---------- 3 Jahr ----------
  const weit = J + 1 + (new Date().getMonth() === 11 ? 1 : 0) + (WK.reisejahr(3) > J ? 1 : 0);
  for (const s of [`ich möchte lieber in ${weit} reisen`, `doch erst ${weit}`]) {
    const z = await zug(s, { aktionen: [{ was: "anreise", art: "ersetzen", werte: [`${weit}-03-28`] }] }, { ...fam, anreise: `${WK.reisejahr(3)}-03-30`, naechte: null, flexibel: true }, "dauer"), f = frage(z.l, z.p);
    pruefe(`Jahr: ${s}`, [z.p.anreise, f?.satz], [`${WK.reisejahr(3)}-03-30`, `März ${weit} ist hier noch nicht buchbar, die Suche reicht nur etwa zwölf Monate voraus. Ich bleibe deshalb beim 30. März ${WK.reisejahr(3)}. Passt das für dich?`]);
  }
  { const z = await zug(`im märz ${weit}`, { monat: 3 }, { ...fam, monat: null }, "zeit"), f = frage(z.l, z.p); pruefe("Nur Monat und Jahr", /Ich bleibe deshalb bei März/.test(f?.satz || "")); }
  for (const s of ["2028 euro insgesamt", "budget 2050", `im märz ${WK.reisejahr(3)}`, "wir waren 2019 schon da", "am 30. märz"]) pruefe(`Kein Jahr zu weit: ${s}`, WK.jahrZuWeit(s, 3), null);
  pruefe("Falsches Jahr im Modellsatz", [WK.jahrUnbelegt(`Die Anreise ist am 28. März ${weit}.`, { monat: 3 }), WK.jahrUnbelegt(`Die Anreise ist am 28. März ${WK.reisejahr(3)}.`, { monat: 3 }), WK.jahrUnbelegt(`März ${weit} ist noch nicht buchbar.`, { monat: 3 })], [true, false, false]);

  // ---------- 4 Nein ----------
  const AB = require("vm").runInContext("Absicherung", ctx);
  const sammel = (t, n = 1) => { const punkte = [{ feld: "W", label: "Wichtig", wert: "Spa" }, { feld: "Z", label: "Ziel", wert: "Wien" }].slice(0, n), l = { sammelOffen: { punkte }, verlauf: [] }; const k = { ...kern(l), sagenUndMerken(s) { this.satz = s; } }; return [AB.korrekturAntwort(k, t), k.satz || null, l.sammelBestaetigt || null]; };
  for (const t of ["nein", "Nein.", "ne", "nö", "falsch", "stimmt nicht", "das stimmt so nicht", "nein, das stimmt nicht", "passt nicht"]) pruefe(`Nein: ${t}`, sammel(t), [true, "Was soll ich bei „Wichtig“ ändern? Im Moment habe ich: Spa.", {}]);
  pruefe("Nein bei mehreren", sammel("nein", 2)[1], "Was soll ich ändern? Im Moment habe ich: Wichtig: Spa; Ziel: Wien.");
  for (const t of ["ja", "nein, lieber nach Kreta", "passt", "stimmt", "nein danke, alles gut so", "der preis stimmt nicht, eher 200"]) pruefe(`Kein blankes Nein: ${t}`, sammel(t)[0], false);

  // ---------- 5 Region weg ----------
  for (const [s, id] of [["wobei bitte doch ohne tirol", "tirol"], ["tirol scheidet aus", "tirol"], ["auf island hab ich keine lust", "island"], ["die ostsee bitte weglassen", "ostsee"]]) {
    const z = await zug(s, { aktionen: [{ was: "ziel", art: "weg", werte: [id] }] }, { ...fam, richtung: "kalt" }, "gewichtung");
    pruefe(`Weg: ${s}`, [z.p.zieleAus, frage(z.l, z.p)?.thema === "ziel"], [[id], false]);
  }
  { const z = await zug("ist tirol teurer als wien?", { nachricht_art: "frage", aktionen: [{ was: "ziel", art: "weg", werte: ["tirol"] }] }, { ...fam, richtung: "kalt" }); pruefe("Frage schliesst nichts aus", z.p.zieleAus || [], []); }
  { const z = await zug("lieber etwas ruhiges", { aktionen: [{ was: "ziel", art: "weg", werte: ["tirol"] }] }, { ...fam, richtung: "kalt" }); pruefe("Nicht genannt: nichts ausschliessen", z.p.zieleAus || [], []); }

  // ---------- 6 Zahl einmal ----------
  const Z = (k, m) => WK.zahlNurEinmal(k, m), K = "Mit einer Note ab 4,7 bleiben 35 Ferienwohnungen statt 58 - die anderen fallen damit raus.";
  pruefe("gleiche Zahl", Z(K, "Es gibt 35 passende Ferienwohnungen in Wien und an der Ostsee."), "Mit einer Note ab 4,7 fallen 23 weg.");
  pruefe("andere Zahl bleibt", Z(K, "Es gibt 12 Ferienwohnungen in Wien."), K);
  pruefe("ohne Zahl bleibt", Z(K, "Alles klar."), K);
  pruefe("135 ist nicht 35", Z(K, "Es gibt 135 Ferienwohnungen."), K);
  pruefe("dazu", Z("Ohne Kinder kommen 4 Hotels dazu, jetzt sind es 20 statt 16.", "Das sind 20 Hotels."), "Ohne Kinder kommen 4 Hotels dazu.");
  pruefe("leer", Z("", "Es gibt 35 Hotels."), "");
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
