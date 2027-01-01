/* Der Kern erinnert, das Modell entscheidet (27.12.2026)
 *   node agent/erinnerung-test.cjs
 * Tom: "Er soll nur quasi das Modell unterstuetzen duerfen." Laesst das Modell
 * etwas aus, gibt es drei Faelle: Es traegt beim zweiten Lesen etwas ein (gilt),
 * es sagt "nicht gemeint" (nichts passiert), oder die Lesung faellt aus (der
 * Kern fragt). Nie setzt der Kern selbst. Offline, keine Kosten. */
const vm = require("vm"), fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(fs.readFileSync(path.join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => null }); this.HO = HOTELS;", ctx);
let gut = 0, schlecht = 0, rufe = [], antwort = null;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
ctx.E = async (k) => { rufe.push(k); return typeof antwort === "function" ? antwort(k) : antwort; };
vm.runInContext("var Modell = { nachlesen: async () => null, erinnern: (k) => E(k) };", ctx);
const lauf = (du, frage, profil, x) => ({ profil: { vonPerson: {}, ...profil }, protokoll: [], zugSeit: 7, gefragtWie: {}, zuletztGefragt: frage, antwortAuf: frage, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: du }], ...x });
const kern = (l) => { const k = { lauf: l, gesagt: [], prot: [], notieren(e, d) { k.prot.push([e, d]); }, logZeile() {}, sagen(t) { k.gesagt.push(t); }, gespraechPush(n) { l.gespraech.push(n); }, standKurz: () => "", standAnzeigen() {}, sichern() {}, antwortWerten() {}, darf: () => true, freigabe: () => "suchen", eingabe() {}, denkpause: async () => {} }; return k; };
const zug = async (du, args, frage, profil = {}, x = {}) => { rufe = []; const l = lauf(du, frage, profil, x), k = kern(l); await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", ...args }, k); let f = null; try { f = WK.bestaetigungRueckfrage(l.profil, l); } catch { f = null; } return { p: l.profil, l, k, f, rufe: rufe.length }; };
(async () => {
  const VOLL = { zielId: "wien", flug: false, typ: "hotel", artGenannt: true };
  const ohne = (...f) => Object.fromEntries(Object.entries(VOLL).filter(([k]) => !f.includes(k)));
  // [Name, Satz, Frage, Stand davor, zweite Lesung, Feld im Stand, Wert danach, leere Lesung]
  const F = [
    ["Ziel", "Kreta", "ziel", ohne("zielId"), { zieleAuswahl: ["kreta"] }, (p) => p.zielId || (p.zieleAuswahl || [])[0] || null, "kreta", { zieleAuswahl: null }],
    ["Hotel", "Hotel", "art", ohne("typ", "artGenannt"), { typ: "hotel", artEgal: null }, (p) => p.typ || null, "hotel", { typ: null, artEgal: null }],
    ["Ferienwohnung", "eine Ferienwohnung", "art", ohne("typ", "artGenannt"), { typ: "apartment", artEgal: null }, (p) => p.typ || null, "apartment", { typ: null, artEgal: null }],
    ["beides", "beides", "art", ohne("typ", "artGenannt"), { typ: null, artEgal: true }, (p) => p.artEgal || null, true, { typ: null, artEgal: null }],
    ["ohne Flug", "ohne Flug", "flug", ohne("flug"), { flug: false }, (p) => p.flug ?? null, false, { flug: null }],
    ["mit Flug", "mit Flug bitte", "flug", ohne("flug"), { flug: true }, (p) => p.flug ?? null, true, { flug: null }],
    ["Anzahl", "5 Vorschläge", "anzahl", VOLL, { anzahlVorschlaege: 5 }, (p) => p.anzahlVorschlaege || null, 5, { anzahlVorschlaege: null }],
  ];
  for (const [n, du, frage, vor, ja, lies, soll, nein] of F) {
    antwort = ja; let r = await zug(du, {}, frage, vor);
    pruefe(`${n}: zweite Lesung gilt`, [lies(r.p), r.rufe], [soll, 1]);
    antwort = nein; r = await zug(du, {}, frage, vor);
    pruefe(`${n}: "nicht gemeint" setzt nichts und fragt nicht`, [lies(r.p), r.rufe, /richtig verstanden/.test(r.f?.satz || "")], [null, 1, false]);
    for (const [w, a] of [["Ausfall", null], ["Fehler", () => { throw new Error("x"); }], ["Unsinn", { quatsch: 1 }]]) {
      antwort = a; r = await zug(du, {}, frage, vor);
      pruefe(`${n}: ${w} setzt nichts, der Kern fragt`, [lies(r.p), /richtig verstanden|Kurz zur Sicherheit/.test(r.f?.satz || "")], [null, true]);
    }
  }
  /* Geratene Werte (28.12.2026, Tom: "Es hat jetzt direkt 2 Kinder auch gedacht"
     und "über Ostern" -> Maerz oder April) */
  {
    const N = { kinderzahl_genannt: { worte: null, antwort: "nein", zahl: null } }, J = (zahl, worte) => ({ kinderzahl_genannt: { worte, antwort: "ja", zahl } });
    const RE = { monat: 3, naechte: 8 }, beide = (a) => [a, { ...a, selbst_genannt: ["reisende", "zeit", "ziel", "dauer", "anreise"] }];
    for (const du of ["ich meine frau und meine jungs", "ich, mein mann und die kinder"]) for (const k of [2, 0]) for (const a of beide({ erwachsene: 2, kinder: k })) {
      if (k === 0 && /jungs/.test(du)) continue;
      antwort = N; let r = await zug(du, a, "reisende", RE);
      pruefe(`Kinder ohne Zahl, ${k} geraten "${du}"`, [r.p.erwachsene ?? null, r.p.kinder ?? null, r.l.kinderErwaehnt === true, r.rufe], [2, null, true, 1]);
      antwort = J(2, "lena und paul"); r = await zug(du, a, "reisende", RE);
      pruefe(`Modell bleibt bei der Zahl: Person bestaetigt "${du}"`, [r.p.kinder ?? null, /2 Erwachsene und 2 Kinder/.test(r.f?.satz || "")], [null, true]);
      antwort = null; r = await zug(du, a, "reisende", RE); pruefe(`Ausfall: nichts geraten "${du}"`, r.p.kinder ?? null, null);
    }
    for (const [du, a, e, k] of [["meine frau und meine beiden jungs", { erwachsene: 2, kinder: 2 }, 2, 2], ["zwei Erwachsene und zwei Kinder", { erwachsene: 2, kinder: 2 }, 2, 2], ["ich und meine Tochter", { erwachsene: 1, kinder: 1 }, 1, 1], ["meine Freundin und ich", { erwachsene: 2, kinder: 0 }, 2, 0]]) {
      antwort = N; const r = await zug(du, a, "reisende", RE); pruefe(`Zahl genannt, keine Erinnerung "${du}"`, [r.p.erwachsene, r.p.kinder, r.rufe], [e, k, 0]);
    }
    for (const w of [N, null]) for (const a of beide({ personenGesamt: 6, erwachsene: 3, kinder: 2 })) {
      antwort = w; const r = await zug("ich, mein bruder seine Frau und deren kinder", a, "reisende", RE); pruefe("Bruder, Frau und Kinder: auch keine geratene Gesamtzahl", [r.p.erwachsene ?? null, r.p.kinder ?? null, r.p.personen ?? null, r.l.kinderErwaehnt === true], [w ? 3 : null, null, null, true]);
    }
    for (const a of beide({ monate: [3, 4] })) for (const w of [{ monate: null }, { monate: [3] }, null]) { antwort = w; const r = await zug("gerne über ostern", a, "zeit"); pruefe(`Ostern ist ein Monat (${JSON.stringify(w)})`, [r.p.monat, r.p.monate ?? null], [3, null]); }
    antwort = { monate: [3, 5] }; let r = await zug("über ostern oder lieber im mai", { monate: [3, 5] }, "zeit"); pruefe("Ostern oder Mai bleibt eine Auswahl", r.p.monate, [3, 5]);
    // Nennt sie danach den Tag, ist der Vergleich vorbei
    antwort = null; r = await zug("am 28. märz", { anreise: "2027-03-28" }, "anreise", { monate: [3, 4], monat: 3, naechte: 8 }); pruefe("Tag beendet den Monatsvergleich", [r.p.monat, r.p.monate ?? null, r.p.anreise], [3, null, "2027-03-28"]);
    for (const [du, a, feld, lies] of [["ans meer", { ziel: "mallorca" }, "ziel", (p) => p.zielId], ["anfang juni", { monat: 6, anreise: "2027-06-01" }, "zeit", (p) => p.anreise], ["bald mal wieder", { monat: 1 }, "zeit", (p) => p.monat], ["so mittel", { naechte: 7 }, "dauer", (p) => p.naechte], ["meine geschwister kommen mit", { erwachsene: 3 }, "reisende", (p) => p.erwachsene]])
      for (const x of beide(a)) { antwort = (k) => Object.fromEntries(Object.keys(k.werkzeug.function.parameters.properties).map((q) => [q, null])); r = await zug(du, x, feld); pruefe(`geraten "${du}"`, lies(r.p) ?? null, null); }
  }
  // Flugklasse im ersten langen Satz ueberlesen (31.12.2026, echter Lauf)
  { const S = "Wir wollen zu zweit nach Mallorca, mit Flug ab Hamburg, Economy", A = { ziel: "mallorca", flug: true, flugAb: "Hamburg", erwachsene: 2 };
    for (const [w, soll] of [[{ flugKlasse: "economy" }, "economy"], [{ flugKlasse: null }, null], [null, null]]) { antwort = w; const r = await zug(S, A, null, {}); pruefe(`Klasse ueberlesen, zweite Lesung ${JSON.stringify(w)}`, [r.p.flugKlasse ?? null, r.rufe], [soll, 1]); }
    antwort = { flugKlasse: "business" }; let r = await zug("doch lieber busniess", {}, null, { ...VOLL, flug: true, flugKlasse: "economy" }); pruefe("Wechsel ueberlesen", r.p.flugKlasse, "business");
    const nie = async (du, a, vor) => { antwort = { flugKlasse: "business" }; const x = await zug(du, a, null, vor); return [rufe.some((k) => k.werkzeug.function.parameters.properties.flugKlasse), x.p.flugKlasse ?? null]; };
    const MIT = { ...VOLL, flug: true };
    for (const [n, du, a, vor, wert] of [["schon eingetragen", S, { ...A, flugKlasse: "economy" }, {}, "economy"], ["steht schon", "Economy wie gesagt", {}, { ...MIT, flugKlasse: "economy" }, "economy"], ["ohne Flug", "ohne Flug, Economy brauchen wir nicht", { flug: false }, {}, null], ["Frage", "was kostet business?", { nachricht_art: "frage" }, MIT, null],
      ["Business-Hotel", "gern ein Business-Hotel", {}, MIT, null], ["Geschaeftsreise", "ist eine Businessreise", {}, MIT, null], ["Premium-Zimmer", "ein Premium Zimmer wäre toll", {}, MIT, null], ["verneint", "keine Business Class bitte", {}, MIT, null], ["ohne Klasse", "mit Flug ab Hamburg", { flug: true, flugAb: "Hamburg" }, {}, null]])
      pruefe(`keine Klassen-Erinnerung: ${n}`, await nie(du, a, vor), [false, wert]); }
  // Vollstaendig gelesen: keine zweite Lesung, keine Wartezeit
  antwort = null;
  for (const [du, a, frage, vor] of [["Kreta", { ziel: "kreta" }, "ziel", ohne("zielId")], ["Hotel", { typ: "hotel" }, "art", ohne("typ", "artGenannt")], ["ohne Flug", { flug: false }, "flug", ohne("flug")], ["im Mai", { monat: 5 }, "zeit", VOLL], ["zu zweit", { erwachsene: 2, kinder: 0 }, "reisende", VOLL]]) pruefe(`"${du}" vollstaendig: kein zweiter Aufruf`, (await zug(du, a, frage, vor)).rufe, 0);
  // Gebiet: mehrere Regionen
  { const du = "nach Spanien", alle = WK.zieleAusText(du, { locker: true });
    antwort = { zieleAuswahl: alle }; let r = await zug(du, { ziel: alle[0] }, "ziel", ohne("zielId")); pruefe("Gebiet: das Modell ergaenzt", (r.p.zieleAuswahl || []).slice().sort(), alle.slice().sort());
    antwort = null; r = await zug(du, { ziel: alle[0] }, "ziel", ohne("zielId")); pruefe("Gebiet: ohne Lesung fragt der Kern", [r.p.zielId || null, !!r.f], [null, true]); }
  // Ersetzen oder dazu: ohne Lesung wird gefragt, nichts geht verloren
  { const r = await zug("doch lieber Kreta und Wien statt Mallorca", { zieleAuswahl: ["kreta", "wien"] }, null, { ...VOLL, zielId: null, zieleAuswahl: ["mallorca", "krabi"] });
    pruefe("Ersetzen ohne Lesung: alles bleibt, Frage steht", [["mallorca", "krabi", "kreta", "wien"].every((x) => (r.p.zieleAuswahl || []).includes(x)), /^Soll ich nur noch nach .* suchen oder weiter auch nach .*\?$/.test(r.f?.satz || "")], [true, true]);
    const w = Object.entries(r.f?.wirkung || {}); pruefe("Knopf 'Nur ...' ersetzt", w[0]?.[1].zieleAuswahl, ["kreta", "wien"]); pruefe("Knopf 'Auch ...' behaelt", (w[1]?.[1].zieleAuswahl || []).length, 4); }
  // "Wien oder Barcelona" nach "irgendwo warm": Wien bleibt stehen, waehrend er fragt
  { antwort = null; const r = await zug("lieber Wien oder Barcelona", { zieleAuswahl: ["wien", "barcelona"], frage_beantwortet: "ja" }, "ziel", { monat: 5, naechte: 7, typ: "hotel", artGenannt: true, richtung: "warm", zielOffen: true, zieleErlaubt: ["kreta", "mallorca", "barcelona"], flug: false });
    const w = WK.widerspruchRueckfrage(r.p, r.l), W = w?.wirkung || {}; pruefe("Wien steht in der Liste, die Frage kommt", [(r.p.zieleAuswahl || []).slice().sort(), w?.chips], [["barcelona", "wien"], ["Wien trotzdem", "Bei den warmen bleiben"]]);
    pruefe("Knoepfe: Wien trotzdem / bei den warmen bleiben", [(W["Wien trotzdem"]?.zieleAuswahl || []).slice().sort(), W["Bei den warmen bleiben"]?.zieleAuswahl], [["barcelona", "wien"], ["barcelona"]]); }
  // Wunschfrage
  for (const [a, soll] of [[{ ausstattungEgal: true }, true], [{ ausstattungEgal: null }, false], [null, false]]) { antwort = a; const r = await zug("ist mir alles gleich wichtig", {}, "gewichtung", VOLL, { wunschEndeVermutet: true }); pruefe(`Wunschfrage bei ${JSON.stringify(a)}`, !!r.l.wuenscheGenug, soll); }
  // Hausfragen: die sechs Saetze, bei denen das echte Modell das Feld wegliess
  const H = ["Petra Lofos", "Kastelli Chania", "Elia Estate"].map((n) => ctx.HO.find((h) => h.name === n).id), KARTEN = [H[1], H[2], H[0]], V = { letzteVorlage: H, kartenReihenfolge: KARTEN };
  for (const [du, i] of [["Wie ist das WLAN im ersten?", 0], ["Hat das letzte einen Aufzug?", 2], ["Sind im zweiten Hunde erlaubt?", 1], ["Ist das Essen im zweiten gut?", 1], ["Welches hat das bessere WLAN?", null], ["Was ist das Schlechteste am zweiten?", 1]]) {
    const id = i == null ? null : KARTEN[i]; antwort = { hausfrage: { ids: id ? [id] : KARTEN, vergleich: "nein", angaben: ["wifi"], bewertungen: [] } };
    const r = await zug(du, { nachricht_art: "frage" }, null, VOLL, { ...V }), s = rufe[0]?.stand || "";
    pruefe(`"${du}": Hinweis und Wahl`, [r.rufe, r.l.hausfrage?.ids, !id || s.includes(`(${id})`), s.includes("nie den Rang")], [1, id ? [id] : KARTEN, true, true]);
    pruefe(`"${du}": nur das fehlende Feld`, Object.keys(rufe[0]?.werkzeug.function.parameters.properties || {}), ["hausfrage"]);
  }
  antwort = { hausfrage: { ids: [], vergleich: "nein", angaben: [], bewertungen: [] } };
  pruefe("Keine Hausfrage: nichts erfunden", (await zug("Wie storniere ich eigentlich?", { nachricht_art: "frage" }, null, VOLL, { ...V })).l.hausfrage, null);
  // Tabelle in Kartenreihenfolge, "das zweite" nach einem Teilvergleich
  { const l = lauf("vergleich alle", null, { ...VOLL, monat: 5, naechte: 7, erwachsene: 2, kinder: 0 }, { ...V }), k = kern(l); let t = null; try { await WK.werkzeuge.haeuser_vergleichen.call(WK, { ids: H }, k); } catch (e) { t = e.message; }
    pruefe("Tabelle: Spalten wie die Karten", [l.letzterVergleich?.ids], [KARTEN]);
    const teil = lauf("buch das zweite", null, VOLL, { ...V, letzterVergleich: { ids: [KARTEN[0], KARTEN[2]], nutzerN: 0 } });
    pruefe("Teilvergleich: 'das zweite' ist unklar, er fragt", [WK.hausWiderspruch(KARTEN[1], teil), WK.hausWiderspruch(KARTEN[2], teil)], [KARTEN[2], KARTEN[1]]);
    const erst = lauf("buch das erste", null, VOLL, { ...V, letzterVergleich: { ids: [KARTEN[0], KARTEN[2]], nutzerN: 0 } }); pruefe("Teilvergleich: 'das erste' ist klar", WK.hausWiderspruch(KARTEN[0], erst), null);
    pruefe("Voller Vergleich: klar", WK.hausWiderspruch(KARTEN[1], lauf("buch das zweite", null, VOLL, { ...V, letzterVergleich: { ids: KARTEN, nutzerN: 0 } })), null); }
  // Flugtage ohne genanntes Haus: nie still das erste der internen Liste
  { const y = ctx.HO.filter((h) => h.type !== "apartment"), a = y[0], b = y.find((h) => h.ziel !== a.ziel); const l = lauf("wann kann ich fliegen?", null, { flug: true, monat: 5, naechte: 7 }, { letzteVorlage: [a.id, b.id], kartenReihenfolge: [b.id, a.id] });
    const h = KN.flugtageHilfe.call({ lauf: l }); pruefe("Flugtage: verschiedene Regionen, er fragt", [h?.frage, h?.chips], [true, [b.name, a.name]]); }
  // Echter Lauf 29.12.2026: Tag und "alles Erwachsene" blieben liegen, "doch kein Flug" fragte "ab ?"
  { const T = "Zu dritt, alles Erwachsene, ab dem 3. Juni 10 Nächte nach Teneriffa in eine Ferienwohnung", M = { erwachsene: 3, ziel: "teneriffa", monat: 6, naechte: 10, typ: "apartment" };
    antwort = { anreise: "2027-06-03", kinder: 0 }; let r = await zug(T, M, null, {}); pruefe("3. Juni und alles Erwachsene", [r.rufe, r.l.profil.anreise, r.l.profil.kinder, r.l.profil.erwachsene, r.l.profil.naechte], [1, "2027-06-03", 0, 3, 10]);
    antwort = { anreise: null, kinder: null }; r = await zug(T, M, null, {}); pruefe("Modell bleibt dabei: nichts gesetzt", [r.l.profil.anreise ?? null, r.l.profil.kinder ?? null], [null, null]);
    antwort = null; r = await zug("wir sind drei Erwachsene und fahren im Juni", { erwachsene: 3, monat: 6 }, null, {}); pruefe("ohne Tag, ohne 'alle': keine Zusatzlesung", r.rufe, 0);
    antwort = { anreise: "2027-06-03" }; r = await zug("ab dem 3. Juni nach Kreta", { ziel: "kreta", monat: 6, anreise: "" }, null, {}); pruefe("leeres Anreisefeld wird erinnert", [r.rufe, r.l.profil.anreise], [1, "2027-06-03"]);
    const Z = "im Juli für 2 Wochen nach Kreta"; antwort = { wochen: 2 }; r = await zug(Z, { ziel: "kreta", monate: [7] }, null, {}); pruefe("2 Wochen ueberlesen: erinnert", [r.rufe, r.l.profil.naechte], [1, 14]);
    antwort = { naechte: null, wochen: null }; r = await zug(Z, { ziel: "kreta", monate: [7] }, null, {}); pruefe("Modell bleibt dabei: keine Dauer", [r.rufe, r.l.profil.naechte ?? null], [1, null]);
    antwort = null; for (const t of ["wir reisen in 2 Wochen nach Kreta", "im Juli nach Kreta"]) { r = await zug(t, { ziel: "kreta" }, null, {}); pruefe(`keine Dauer: ${t}`, [r.rufe, r.l.profil.naechte ?? null], [0, null]); }
    r = await zug("10 Nächte nach Kreta", { ziel: "kreta", naechte: 10 }, null, {}); pruefe("Dauer schon da: keine Zusatzlesung", [r.rufe, r.l.profil.naechte], [0, 10]);
    r = await zug("ach komm, doch kein Flug", { flug: false, flugAb: "" }, null, { flug: true, flugAb: "Köln" }); pruefe("leerer Flughafen: keine Rueckfrage", [r.l.profil.flug, r.l.verworfenWert?.flugAb ?? null], [false, null]); }
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
