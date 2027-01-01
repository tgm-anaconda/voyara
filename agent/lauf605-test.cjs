/* Toms Lauf mit v605 (30.12.2026): Monat mit Tag geaendert, Kinder, Arbeit ohne Anlass
 *   node agent/lauf605-test.cjs
 * Mit den aufgezeichneten Antworten des Modells und mit Varianten. Offline, keine Kosten. */
const vm = require("vm"), fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(fs.readFileSync(path.join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null }); var Modell = { nachlesen: async () => null, erinnern: async () => null }; this.F = Flug; this.L = FLIGHTS;", ctx);
const { F, L } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const zug = async (du, args, frage, profil = {}) => {
  const l = { profil: { vonPerson: {}, flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: true, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }] };
  const k = { lauf: l, prot: [], notieren(e, d) { k.prot.push(e); }, logZeile() {}, sagen() {}, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k);
  return { p: l.profil, l, k, codes: F.codeListe(l.profil.flugAb).slice().sort().join(","), offen: !WK.fahrplan(JSON.parse(JSON.stringify(l.profil)), { ...l, gefragtWie: {} }).fertig.flugAb, sagt: [...(l.annahmeOffen || []).map((x) => x.text), ...(l.abgeleitet || []).map((x) => x.satz)].join(" ") };
};
const A = (was, art, ...werte) => ({ was, art, werte });
const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const zwei = (n) => String(n).padStart(2, "0");
(async () => {
  // 1 Datum in einem anderen Monat: genau der gemeldete Fall und alle Monate, vor und nach dem alten
  const alt = { monat: 3, naechte: 7, anreise: "2027-03-26", von: "2027-03-26", bis: "2027-04-02", flexibel: false };
  const tag = (x) => [x.p.monat, x.p.anreise || x.p.von || null];
  const ohneJahr = ([m, d]) => [m, String(d).slice(5)];   // das Jahr rechnet der Kern (naechster Termin)
  pruefe("Toms Satz", tag(await zug("lieber über april fliegen so am 8", { aktionen: [A("von", "ersetzen", "2027-04-08"), A("bis", "ersetzen", "2027-04-15")] }, null, { ...alt })), [4, "2027-04-08"]);
  for (let m = 1; m <= 12; m++) { if (m === 3) continue;
    const d = `2027-${zwei(m)}-08`, e = `2027-${zwei(m)}-15`, n = MON[m - 1];
    for (const du of [`lieber im ${n}, so am 8.`, `doch am 8. ${n}`, `8.${m}. passt besser`, `lieber über ${n.toLowerCase()} fliegen so am 8`])
      for (const [wie, args] of [["von/bis", { von: d, bis: e }], ["Aktion von", { aktionen: [A("von", "ersetzen", d), A("bis", "ersetzen", e)] }], ["anreise", { anreise: d }], ["mit Monat", { monat: m, anreise: d }]])
        pruefe(`"${du}" (${wie})`, ohneJahr(tag(await zug(du, args, null, { ...alt }))), [m, d.slice(5)]);
  }
  // Der Tag bleibt weg, wenn die Person den Monat nicht genannt hat (das Modell hat ihn dann erfunden)
  for (const du of ["ja passt", "wir sind zu zweit", "nicht im april", "geht das auch im april?"]) pruefe(`"${du}" aendert den Monat nicht`, (await zug(du, { von: "2027-04-08", bis: "2027-04-15" }, null, { ...alt })).p.monat, 3);
  pruefe("nur der Monat: Tag wird neu gefragt", tag(await zug("doch lieber april", { aktionen: [A("monat", "ersetzen", "4")] }, null, { ...alt })), [4, null]);

  // 2 Kinder: die Namen der Ausstattung kommen als Wunsch an, unbekannte Wuensche werden offen gesagt
  const kr = (x) => (x.p.kriterien || []).map((k) => k.id).sort();
  const E = { zielId: "mallorca", monat: 4, kinder: 1, kinderAlter: [6] };
  pruefe("Toms Satz: kinderfreundlichkeit", kr(await zug("sauberkeit, pool und spa und kinderfreundllichkeit", { aktionen: [A("wuensche", "dazu", "sauberkeit", "pool", "spa", "familyFriendly"), A("ausstattung", "dazu", "pool", "spa", "familyFriendly")] }, "gewichtung", E)).includes("familie"));
  for (const [du, w, id] of [["kinderfreundlich soll es sein", "familyFriendly", "familie"], ["ein kinderclub wäre toll", "kidsClub", "kinderclub"], ["kinder disco ist mir wichtig", "kinderclub", "kinderclub"], ["wellness bitte", "spa", "wellness"], ["mit meerblick", "seaView", "meerblick"]])
    pruefe(`${w} wird ${id}`, kr(await zug(du, { aktionen: [A("wunsch", "dazu", w)] }, "gewichtung", E)).includes(id));
  // Kein passendes Haus hat einen Kinderclub: das sagt er, und nur einmal
  const eng = { ...E, mindestbewertung: 4.7, zieleAuswahl: ["mallorca", "kreta"], zielId: null };
  const x = await zug("kinder disco ist mir wichtig", { aktionen: [A("wuensche", "dazu", "kinderclub")] }, "gewichtung", eng);
  pruefe("Kinderdisco: offen gesagt", /finde ich bei den \d+ passenden Hotels nichts, auch nicht in den Bewertungen/.test(x.sagt) ? true : x.sagt);
  console.log("   Satz:", x.sagt);
  const viel = await zug("kinderclub wäre toll", { aktionen: [A("wuensche", "dazu", "kinderclub")] }, "gewichtung", { ...E, zielId: null, zielOffen: true });
  pruefe("viele Haeuser: kein Satz", /finde ich bei den/.test(viel.sagt), false);
  const u = await zug("ein eigener hubschrauberlandeplatz", { wuensche: ["hubschrauberlandeplatz"] }, "gewichtung", eng);
  pruefe("Unbekannter Wunsch: offen gesagt oder an das Modell", /nicht gezielt suchen/.test(u.sagt) || u.k.prot.includes("wunsch_ohne_feld"));
  console.log("   Satz:", u.sagt || "(sagt das Modell)");
  // Familienfreundlich zaehlt weiter als ausgewiesenes Merkmal, nicht als Bewertungsanteil
  const g = vm.runInContext(`(() => { const p = { kriterien: [{ id: "familie", gewicht: 1 }], erwachsene: 2, kinder: 1, kinderAlter: [6], monat: 4, naechte: 7 }; const mit = HOTELS.filter((h) => (h.amenities || []).includes("familyFriendly")).slice(0, 40), ohne = HOTELS.filter((h) => !(h.amenities || []).includes("familyFriendly")).slice(0, 40); const w = (l) => Politik.bewerten(l, p).map((r) => (r.gruende || r.teile || []).length); return { mit: mit.length, art: typeof w(mit)[0] }; })()`, ctx);
  pruefe("Politik bewertet Familie ohne Fehler", g.mit > 20);

  // 3 Seite von der Person veraendert: keine Suche, solange sich nichts aendert
  for (const profil of [{ zielId: "mallorca", verpflegung: "ai" }, { zielId: null, zieleAuswahl: ["mallorca", "kreta"], verpflegungEgal: true }]) {
    const p = { vonPerson: {}, monat: 5, naechte: 7, erwachsene: 2, kinder: 0, typ: "hotel", artGenannt: true, flexibel: true, flug: true, flugAb: "Köln", flugKlasse: "economy", beratung: "auswahl", vorgehen: "top3", ...profil };
    const l = { profil: p, protokoll: [], gefragtWie: {}, gespraech: [{ role: "user", content: "Feste Grenze" }] };
    l.gesuchtMit = WK.eckdatenSchluessel(p); l.gefiltertMit = WK.filterSchluessel(p);
    const vorher = WK.fahrplan(p, l), mark = { ...l, gesuchtMit: WK.SEITE_PERSON + l.gesuchtMit, gefiltertMit: WK.SEITE_PERSON + l.gefiltertMit }, nachher = WK.fahrplan(p, mark);
    pruefe("Phase bleibt nach eigenem Klick", [nachher.phase, nachher.naechstes], [vorher.phase, vorher.naechstes]);
    pruefe("keine Suche angeordnet", nachher.phase === "suche", false);
    const anders = { ...p, verpflegung: "hp", verpflegungEgal: false };
    pruefe("nach einer Aenderung wird gesucht", [WK.fahrplan(anders, { ...mark, profil: anders }).phase, WK.fahrplan(anders, { ...l, profil: anders }).phase].map((f, i, a) => f === a[1]), [true, true]);
  }
  // 4 Auftraege zum Flug: was als Auftrag gilt und was nicht
  vm.runInContext("Object.assign(Fluege, { offen: true, daten: { kandidaten: [{ id: 'a', preis: 300, flug: { airline: 'X' } }, { id: 'b', preis: 200, flug: { airline: 'Y' } }] } });", ctx);
  WK.flugInKasse = () => true;
  const lf = { flugGenanntId: "b", flugWartet: true };
  for (const du of ["buch die", "buch den", "ja, buch die bitte", "nimm die", "ok dann buch diese", "buche ihn", "buch mir den flug"]) pruefe(`"${du}" meint die genannte`, WK.flugAuftragIm(du, lf)?.id || null, "b");
  for (const [du, s, f] of [["buch den günstigsten", "guenstigste", false], ["nimm den billigsten", "guenstigste", false], ["buch einfach die früheste", "frueheste", false], ["mach noch mit umstieg und mit koffer und buch dann den günstigsten", "guenstigste", true], ["buch den günstigsten ab köln", "guenstigste", true]])
    pruefe(`"${du}"`, [WK.flugAuftragIm(du, lf)?.suche || null, !!WK.flugAuftragIm(du, lf)?.filter], [s, f]);
  for (const du of ["buch noch nicht", "buch die nicht", "ich buche die selbst", "buch das hotel", "soll ich den günstigsten nehmen?", "buch das zimmer", "zeig mir den günstigsten", "nimm den günstigsten nicht", "welche ist die beste", "ich nehme später den günstigsten"]) pruefe(`"${du}" ist kein Auftrag`, WK.flugAuftragIm(du, lf), null);
  // 31.12.2026: "nimm" gilt auch bei geschlossenem Fenster wie "buch"; "nimm die" braucht einen genannten Flug
  vm.runInContext("Fluege.offen = false;", ctx);
  for (const [du, s] of [["nimm den günstigsten flug", "guenstigste"], ["ich nehme den frühesten", "frueheste"], ["buch den günstigsten", "guenstigste"], ["nimm die", null], ["zeig mir den günstigsten", null], ["nimm das günstigste zimmer", null], ["nimm lieber business", null], ["nimm den günstigsten nicht", null]]) pruefe(`Fenster zu: "${du}"`, WK.flugAuftragIm(du, lf)?.suche || null, s);
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
