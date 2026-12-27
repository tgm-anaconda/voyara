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
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
