/* Jede Frage mal jeder Fehler (v612, 01.01.2027)
   ------------------------------------------------------------------
   Toms Lauf mit v611: "bis 15" wurde bestaetigt, aber nicht gespeichert, "das
   billigste fuer uns" wurde zu "Preis egal". Hier antwortet die Person auf jede
   Frage des Chats, und das Modell liest in der ersten Lesung absichtlich falsch
   oder gar nichts. Die zweite Lesung liest richtig. Am Ende darf nie ein falscher
   Wert im Stand stehen, ohne dass der Agent nachfragt. Ohne echtes Modell. */
const R = __dirname + "/", vm = require("vm"), fs = require("fs"), { WK, KN, ctx } = require(R + "satzbank-daten.cjs").laden();
vm.runInContext(fs.readFileSync(R + "../data/bewertungen.js", "utf8"), ctx);
eval(fs.readFileSync(R + "lauf610-test.cjs", "utf8").split("\n").find((x) => x.startsWith('vm.runInContext("var SEITE')));
const AB = vm.runInContext("Absicherung", ctx), API = fs.readFileSync(R + "../api/agent.js", "utf8");
let gut = 0, falsch = 0; const fehler = [];
const soll = (name, ok, info = "") => { if (ok) gut++; else { falsch++; fehler.push(`${name} ${info}`); } };
const kern = (l) => ({ lauf: l, prot: [], notieren(e, d) { this.prot.push(e); void d; }, logZeile() {}, sagen() {}, gespraechPush() {}, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "", freigabeSetzen() {}, phase() {} });
const basis = { flug: true, zielId: "kreta", monat: 5, naechte: 7, erwachsene: 4, kinder: 0, personen: 4, typ: "hotel", artGenannt: true, flexibel: false, anreise: "2027-05-14" };
const KALT = { zielId: null, zielOffen: true, richtung: "kalt", zieleErlaubt: ["lappland", "island", "ostsee", "tirol", "kapstadt"] }, WARM = { ...KALT, richtung: "warm", zieleErlaubt: ["kreta", "mallorca", "teneriffa"] };
const SP = { spanneOffen: { grenze: 20, weiter: 24, stufen: [12, 20, 24] } }, SW = { spanneOffen: { grenze: 22, weiter: 18, stufen: [22, 18] } };
const PREIS = "Hast du beim Preis eine feste Grenze, oder bist du da offen?", NOTE = "Wie gut sollen die Gästebewertungen mindestens sein?", ESSEN = "Welche Verpflegung soll es sein?";
// Thema, Frage, Antwort, richtiger Stand, richtige zweite Lesung, erste Lesungen, Stand davor, Lauf davor
const F = [
  ["grad", "Bis wie viel Grad soll ich suchen?", "bis 15 würde ich sagen", { mindestGrad: 15 }, { grad: 15 }, [{}, { hoechstensGrad: 15 }, { mindestGrad: 15 }, { mindestGrad: 0 }, { mindestGrad: 20 }, { hoechstensGrad: 12 }], KALT, SP],
  ["grad", "Bis wie viel Grad soll ich suchen?", "fünfzehn", { mindestGrad: 15 }, { grad: 15 }, [{ hoechstensGrad: 15 }, { mindestGrad: 0 }, { hoechstensGrad: 12 }], KALT, SP],
  ["grad", "Wie warm soll es mindestens sein?", "ab 24 grad", { mindestGrad: 24 }, { grad: 24 }, [{ mindestGrad: 24 }, { mindestGrad: 18 }, { mindestGrad: 30 }], WARM, SW],
  ["preis", PREIS, "das billigste für uns", { preisGuenstig: true }, { art: "guenstig", betrag: null, fuer: "unklar" }, [{ preisGuenstig: true }, {}, { preisEgal: true }, { maxPreis: 50 }, { unbestimmt: { preis: "das billigste" } }], {}],
  ["preis", PREIS, "höchstens 3000 für alles", { budgetGesamt: 3000 }, { art: "grenze", betrag: 3000, fuer: "gesamt" }, [{ budgetGesamt: 3000 }, {}, { preisEgal: true }, { preisGuenstig: true }], {}],
  ["preis", PREIS, "nicht zu teuer bitte", null, { art: "unklar", betrag: null, fuer: "unklar" }, [{ preisEgal: true }, { maxPreis: 100 }, { unbestimmt: { preis: "nicht zu teuer" } }], {}],
  ["preis", PREIS, "ist mir egal", { preisEgal: true }, { art: "egal", betrag: null, fuer: "unklar" }, [{ preisEgal: true }, {}], {}],
  ["bewertung", NOTE, "mindestens 4,7", { mindestbewertung: 4.7 }, { note: 4.7, art: "note" }, [{ mindestbewertung: 4.7 }, {}, { bewertungEgal: true }, { mindestbewertung: 4 }, { mindestbewertung: 4.5 }], {}],
  ["bewertung", NOTE, "möglichst die besten", { bewertungGut: true }, { note: null, art: "gut" }, [{ bewertungGut: true }, {}, { bewertungEgal: true }], {}],
  ["verpflegung", ESSEN, "halbpension", { verpflegung: "halb" }, { verpflegung: "halb" }, [{ verpflegung: "halb" }, {}, { verpflegungEgal: true }, { verpflegung: "voll" }, { verpflegung: "ai" }], {}],
  ["art", "Hotel oder Ferienwohnung?", "lieber eine ferienwohnung", { typ: "apartment" }, { typ: "ferienwohnung" }, [{ typ: "apartment" }, {}, { artEgal: true }, { typ: "hotel" }], { typ: null, artGenannt: false }],
  ["flugAb", "Von welchem Flughafen?", "ab stuttgart", { flugAb: "Stuttgart" }, { orte: ["Stuttgart"], egal: false }, [{ flugAb: "Stuttgart" }, {}, { flugAbEgal: true }, { flugAb: "Hamburg" }], {}],
  ["anreise", "An welchem Tag im Mai wollt ihr anreisen?", "am 14.", { anreise: "2027-05-14" }, { tag: 14, monat: null }, [{ anreise: "2027-05-14" }, {}, { anreise: "2027-05-04" }, { anreise: "2027-05-15" }], { anreise: null }],
  ["ausstattung", "Wie nah soll es am Strand sein?", "höchstens 300 meter zum strand", { maxStrand: 1 }, { meter: 300 }, [{ maxStrandMeter: 300 }, {}, { strandEgal: true }, { maxStrandMeter: 3000 }], {}],
  ["anzahl", "Wie viele Häuser soll ich dir zusammenstellen?", "vier", { anzahlVorschlaege: 4 }, { anzahl: 4 }, [{ anzahlVorschlaege: 4 }, {}, { anzahlVorschlaege: 3 }], {}],
  ["dauer", "Wie lange soll die Reise werden?", "10 nächte", { naechte: 10 }, { naechte: 10 }, [{ naechte: 10 }, {}, { naechte: 1 }, { naechte: 7 }], { naechte: null }],
];
const J = JSON.stringify, FELD = { maxStrandMeter: "maxStrand" };
(async () => {
  for (const [th, frage, du, ziel, zweit, ersteAlle, prof, lz] of F) for (const erste of ersteAlle) for (const lesung of ["richtig", "ausfall"]) {
    const name = `${th} "${du}" erste ${J(erste)} zweite ${lesung}`;
    const l = { profil: JSON.parse(J({ vonPerson: {}, ...basis, ...prof })), protokoll: [], zugSeit: 7, gefragt: lz ? null : th, gefragtVorher: lz ? null : th, gefragtWie: { [th]: 1 }, antwortAuf: lz ? null : th, verlauf: [{ rolle: "bot", text: frage }], gespraech: [{ role: "assistant", content: frage }, { role: "user", content: du }], chips: [], ...JSON.parse(J(lz || {})) };
    const k = kern(l), vor = JSON.parse(J(l.profil));
    ctx.__lies = async (x) => (x.thema === "egal" || x.thema === "auswahl" ? null : lesung === "richtig" ? zweit : null);
    vm.runInContext("var Modell = { nachlesen: (x) => __lies(x), erinnern: async () => null };", ctx);
    AB.nachlesenStarten(k, du);
    // Wie im Gespraech: Antworten im Wortlaut eines Knopfs und reine Zahlen liest der Kern vorher mit
    WK.fahrplanChipLesen(k, l.gefragt, du); WK.antwortSelbstLesen(k, l.gefragt, du);
    try { await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", selbst_genannt: [], ...JSON.parse(J(erste)) }, k); } catch (e) { soll(name, false, "Absturz " + e.message); continue; }
    const p = l.profil;
    const richtig = !!ziel && Object.entries(ziel).every(([f, w]) => (f === "anreise" ? String(p[f] || "").slice(5) === w.slice(5) : J(p[f]) === J(w)));
    const nachfrage = !!l.spanneWieder || !!WK.bestaetigungRueckfrage(p, l);
    const offen = WK.fahrplan(p, l)?.naechstes === th;
    // Was das Modell falsch las, steht danach noch da
    const drin = Object.entries(erste).filter(([f, w]) => w !== true || /Egal|Guenstig|Gut/.test(f)).some(([f]) => { const g = FELD[f] || (f === "hoechstensGrad" ? "mindestGrad" : f); return p[g] != null && p[g] !== false && J(p[g]) !== J(vor[g]); });
    if (lesung === "richtig") {
      soll(name, richtig || nachfrage || (offen && !drin), J({ stand: Object.fromEntries(Object.keys(ziel || erste).map((f) => [f, p[f]])), prot: k.prot }));
      // Beide Lesungen gleich: ohne jede Nachfrage gespeichert
      if (ziel && J(erste) === J(ersteAlle[0]) && th !== "grad") soll(name + " ohne Nachfrage", richtig && !nachfrage, J(k.prot));
    } else if (ziel && J(erste) === J(ersteAlle[0])) soll(name + " gilt auch allein", richtig || offen || nachfrage || !Object.keys(erste).length, J(k.prot));
    // Die Nachfrage loest sich auf: ein Klick auf den richtigen Wert setzt ihn
    const rf = lesung === "richtig" && ziel ? WK.bestaetigungRueckfrage(p, l) : null;
    if (rf?.wirkung && l.leseKonflikt?.werte) {
      const c = rf.chips[1]; l.chipWirkung = rf.wirkung; l.chipThema = rf.thema; WK.chipAntwortLesen(k, c);
      soll(name + " Klick " + c, Object.entries(ziel).every(([f, w]) => (f === "anreise" ? String(l.profil[f] || "").slice(5) === w.slice(5) : J(l.profil[f]) === J(w))), J(rf));
      soll(name + " Satz", /^Kurz zur Sicherheit: .+ oder .+\?$/.test(rf.satz) && !/undefined|null|\[object/.test(rf.satz), rf.satz);
    }
  }
  /* Jede Frage des Fahrplans ist abgesichert. Kommt eine dazu, wird der Test rot. Mit Grund ausgenommen: */
  const AUSNAHME = { kinderAlter: "Netz und eigene Rueckfrage", ziel: "Fragezeichen-Regel, Sammelfrage", flug: "Notnagel und Rueckfrage", flugKlasse: "Erinnerung und Rueckfrage", vorgehen: "Ablauf", weiter: "Ablauf", beratung: "Ablauf", ausstattung: "Erinnerung wuensche, zweite Lesung strand", gewichtung: "Erinnerung wuensche" };
  const AN = vm.runInContext("STELLSCHRAUBEN", ctx).nachlesen;
  for (const th of Object.keys(WK.THEMEN)) soll(`Frage ${th} abgesichert`, AN.includes(th) || AUSNAHME[th], "zweite Lesung oder Grund fehlt");
  const LES = API.slice(API.indexOf("const NACHLESEN"), API.indexOf("function nachlesenKoerper"));
  for (const th of AN) { soll(`zweite Lesung ${th} im Server`, new RegExp(`\\n  ${th === "art" ? "unterkunft" : th}: \\{`).test(LES)); soll(`Gruppe ${th}`, !!AB.GRUPPE[th]); }
  // Jedes Feld, in das eine Frage fuehrt, darf das Modell auch als "selbst genannt" melden
  const def = WK.alleDefinitionen().find((d) => d.function.name === "stand_merken").function.parameters.properties;
  for (const [th, felder] of Object.entries(WK.THEMA_FELDER)) for (const f of felder) { if (def[f]) soll(`${th}: ${f} im Formular nennbar`, WK.FORMULAR_FELDER.includes(f) || ["personenGesamt", "wochen", "dauer_aenderung", "vorgehen", "artEgal", "kinderAlter"].includes(f)); else soll(`${th}: ${f} gibt es`, f === "zieleErlaubt" || ["preisEgal"].includes(f), "Feld fehlt im Formular"); }

  // Keine Bestaetigung ohne Speicherung
  const G = (du) => [{ role: "assistant", content: "Bis wie viel Grad soll ich suchen?" }, { role: "user", content: du }];
  const leer = { profil: { ...basis, zielId: null, richtung: "kalt" }, gespraech: G("bis 15 würde ich sagen") };
  for (const s of ["Bis 15 Grad ist also die Obergrenze, das passt gut zur Richtung kalt.", "Alles klar, höchstens 15 Grad.", "Gut, dann suche ich nach Häusern ab 4,8 Sternen.", "Verstanden, höchstens 2000 Euro also.", "Okay, dann achte ich auf den günstigsten Preis.", "Super, 12 Nächte also.", "Dann also mit Halbpension."]) soll(`nicht bestaetigt: ${s}`, WK.nichtGespeichert(s, leer));
  const voll = { profil: { ...basis, zielId: null, richtung: "kalt", mindestGrad: 15, mindestbewertung: 4.8, budgetGesamt: 2000, preisGuenstig: true, naechte: 12, verpflegung: "halb" }, gespraech: G("bis 15 würde ich sagen") };
  for (const s of ["Bis 15 Grad ist also die Obergrenze.", "Alles klar, höchstens 15 Grad.", "Gut, dann suche ich nach Häusern ab 4,8 Sternen.", "Verstanden, höchstens 2000 Euro also.", "Verstanden, höchstens 2.000 € also.", "Okay, dann achte ich auf den günstigsten Preis.", "Super, 12 Nächte also.", "Dann also mit Halbpension."]) soll(`bestaetigt: ${s}`, !WK.nichtGespeichert(s, voll));
  for (const s of ["Im Mai hat Island bis 10 Grad.", "Die Häuser kosten ab 90 Euro pro Nacht.", "Danke, vier Erwachsene also.", "Bis 15 Grad?", "Hotels gibt es dort ab 4 Sternen.", "Alles klar, Kreta hat im Mai ab 22 Grad."]) soll(`Auskunft bleibt: ${s}`, !WK.nichtGespeichert(s, leer));

  // Die offene Frage steht im Auftrag
  const mitFrage = (gespraech, l) => Object.assign(Object.create(KN), { lauf: { gespraech, profil: {}, ...l } });
  const z = mitFrage(G("bis 15"), { spanneOffen: {} }).zuletztGefragtZeile();
  soll("offene Gradfrage im Auftrag", /Bis wie viel Grad soll ich suchen\?/.test(z) && /hoechstensGrad/.test(z) && !/naechte/.test(z), z);
  soll("nach einem Werkzeug nicht mehr", mitFrage([...G("bis 15"), { role: "tool", content: "{}" }], { spanneOffen: {} }).zuletztGefragtZeile() === null);

  // Pfingsten wie Ostern
  const pf = WK.osterDatum(49), lp = { profil: { monat: pf.getMonth() + 1, vonPerson: { monat: true } } }, d = WK.datumRueckfrage(lp.profil, lp, "gerne über pfingsten");
  if (WK.osterDatum(47).getMonth() === pf.getMonth()) { soll("Pfingsten: Freitag oder Samstag", /^Wollt ihr am Freitag, \d+\. \S+, oder am Samstag, \d+\. \S+, anreisen\?$/.test(d?.satz || ""), d?.satz); soll("Pfingsten nur einmal", !/Freitag/.test(WK.datumRueckfrage(lp.profil, lp, "gerne über pfingsten")?.satz || "")); }

  // Obergrenze bei warmen Zielen: seit 02.01.2027 eine eigene Grenze (Tom: "warm, aber maximal 30 Grad")
  const lw = { profil: { ...basis, ...WARM, vonPerson: {} }, zugSeit: 1, gespraech: G("höchstens 28 grad") }, kw = kern(lw), aw = { hoechstensGrad: 28 }; WK.gradFelder(aw, kw);
  soll("warm und Obergrenze ist die zweite Grenze", aw.gegenGrad === 28 && aw.mindestGrad == null, aw);

  // So guenstig wie moeglich: guenstigster Teil, Hotels und Ferienwohnungen getrennt, Auswahl bleibt vergleichbar
  const preis = (q) => (h) => WK.preisRang(q)(h);
  const ZIELE = vm.runInContext("ZIELE", ctx).map((x) => x.id); let alleN = 0; const anteile = {};
  for (const ziel of ZIELE) for (const typ of ["hotel", "apartment"]) for (const w of [3, 5]) {
    const q = { ...basis, zielId: ziel, typ, erwachsene: 2, personen: 2, preisGuenstig: true, preisEgal: true }, da = WK.katalogTreffer(q, WK.filterAusStand(q)); if (da.length < 8) continue;
    const k = kern({ profil: q }), partnerFuer = (ids) => ({ id: [...ids].sort()[0] }), e = WK.vorratEingrenzen(k, da, w, partnerFuer); alleN++;
    const a = k.lauf.guenstigAnteil;
    const ohne = kern({ profil: { ...q, preisGuenstig: false } }), vorher = WK.vorratEingrenzen(ohne, da, w, partnerFuer);
    const set = WK.partnerUndSet(e.liste, q, w, { partnerFuer }), setV = WK.partnerUndSet(vorher.liste, { ...q, preisGuenstig: false }, w, { partnerFuer }); anteile[a] = (anteile[a] || 0) + 1;
    soll(`guenstig ${ziel} ${typ} ${w}: gleich viele Haeuser`, (set?.anzahl || 0) >= Math.min(w, setV?.anzahl || 0), `${set?.anzahl} statt ${setV?.anzahl}`);
    if (a && typeof WK.preisRang === "function") { const pr = preis(q), werte = da.map(pr).filter((x) => x != null).sort((x, y) => x - y), grenze = werte[Math.ceil(werte.length * a) - 1]; soll(`guenstig ${ziel} ${typ}: nur aus dem guenstigsten Teil`, e.liste.every((h) => pr(h) <= grenze)); }
    soll(`guenstig ${ziel} ${typ}: Partnerhaus dabei`, !set || !!set.partner);
  }
  soll("guenstig geprueft", alleN > 20, String(alleN));
  for (const f of fehler.slice(0, 40)) console.log("  ✗ " + f.slice(0, 420));
  console.log(`So guenstig wie moeglich, verwendeter Anteil je Region und Art: ${J(anteile)}`);
  console.log(`${gut} richtig, ${falsch} falsch`);
  process.exit(falsch ? 1 : 0);
})();
