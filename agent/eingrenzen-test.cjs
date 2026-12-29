/* Eingrenzen, Flugwuensche, Textbedenken (28.12.2026)
 *   node agent/eingrenzen-test.cjs
 * Tom: "teurere Hotels noch sehen oder billigere ... in einem Gesamtpreis",
 * "ist es moeglich, auch noch einen Umstiegflug zu bekommen, der noch billiger
 * ist". Nicht ein Fall, sondern viele Ziele, Budgets und Reisen. Offline. */
const vm = require("vm"), fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
for (const f of ["data/bewertungen.js", "data/teilnoten.js"]) { const p = path.join(__dirname, "..", f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), ctx); }
const V = (x) => vm.runInContext(x, ctx);
let gut = 0, schlecht = 0; const zaehl = {};
const soll = (n, ok, mehr = "") => { if (ok) gut++; else { schlecht++; if (schlecht < 25) console.log(`FALSCH ${n} ${typeof mehr === "string" ? mehr : JSON.stringify(mehr)}`); } };
const hol = (id) => V(`getItemById(${JSON.stringify(id)})`), preis = (h, p) => WK.reisepreis(h, p)?.gesamt;
const kern = (l) => { const k = { lauf: { gespraech: [], protokoll: [], ...l }, prot: [], notieren(e, d) { k.prot.push([e, d]); } }; return k; };
const HO = V('[...HOTELS, ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])]');
const ziele = [...new Set(HO.map((h) => h.ziel))];
// 1 Preisrichtung und Budget ueber viele Reisen
for (const z of [null, ...ziele]) for (const [erw, kin, n, monat] of [[2, 0, 7, 6], [2, 2, 10, 3]]) {
  const p = { zielId: z || undefined, typ: "hotel", erwachsene: erw, kinder: kin, kinderAlter: kin ? [8, 11] : [], personen: erw + kin, naechte: n, monat, flug: false, kriterien: [], vonPerson: {} };
  const alle = WK.katalogTreffer(p, WK.filterAusStand(p)); if (alle.length < 6) continue;
  const s = alle.slice().sort((a, b) => preis(a, p) - preis(b, p)), mitte = s.slice(Math.floor(s.length / 2) - 1, Math.floor(s.length / 2) + 2), ids = mitte.map((h) => h.id), P = mitte.map((h) => preis(h, p));
  for (const richtung of ["teurer", "guenstiger"]) {
    const k = kern({ profil: p, letzteVorlage: ids, preisRichtung: { richtung, ids } }), e = WK.vorratEingrenzen(k, alle, 3);
    zaehl[e.richtungFehlt ? "richtung_fehlt" : "richtung_ok"] = (zaehl[e.richtungFehlt ? "richtung_fehlt" : "richtung_ok"] || 0) + 1;
    soll(`Richtung ${richtung} ${z}`, e.richtungFehlt || e.liste.every((h) => (richtung === "teurer" ? preis(h, p) > Math.max(...P) : preis(h, p) < Math.min(...P))));
    const ku = kern({ profil: p, letzteVorlage: ids, preisRichtung: { richtung, ids: [(richtung === "teurer" ? s.at(-1) : s[0]).id] } });
    soll(`Richtung ${richtung} am Rand ehrlich ${z}`, WK.vorratEingrenzen(ku, alle, 3).richtungFehlt === richtung);
  }
  for (const [richtung, w, hoch] of [["naeher_am_strand", (h) => h.distanceToBeach, 0], ["zentraler", (h) => h.distanceToCenter, 0], ["besser_bewertet", (h) => h.rating, 1], ["mehr_sterne", (h) => h.stars, 1]]) {
    const W = mitte.map(w).filter((x) => x != null), e = WK.vorratEingrenzen(kern({ profil: p, letzteVorlage: ids, preisRichtung: { richtung, ids } }), alle, 3); if (!W.length) continue;
    const kn = `${richtung}_${e.richtungFehlt ? "fehlt" : "ok"}`; zaehl[kn] = (zaehl[kn] || 0) + 1;
    soll(`${richtung} ${z}`, e.richtungFehlt || e.liste.every((h) => (hoch ? w(h) >= Math.max(...W) : w(h) <= Math.min(...W))));
  }
  for (const b of [s.at(-1), s[Math.floor(s.length / 2)]].map((h) => Math.ceil(preis(h, p)))) {
    const q = { ...p, budgetGesamt: b }, da = WK.katalogTreffer(q, WK.filterAusStand(q)), k = kern({ profil: q }), e = WK.vorratEingrenzen(k, da, 3), ev = k.prot.find((x) => x[0] === "vorrat_budget");
    if (ev) zaehl[ev[1].gilt ? "budget_gilt" : "budget_gilt_nicht"] = (zaehl[ev[1].gilt ? "budget_gilt" : "budget_gilt_nicht"] || 0) + 1;
    soll(`Budget ${b} ${z}`, e.liste.every((h) => preis(h, q) <= b) && (!ev?.[1].gilt || e.liste.every((h) => preis(h, q) >= 0.7 * b)));
    soll(`Budget nimmt nichts weg ${z}`, da.length < 2 || e.liste.length >= 2, [da.length, e.liste.length]);
    soll(`Budget ohne Band bei "guenstig" ${z}`, WK.vorratEingrenzen(kern({ profil: { ...q, sortierung: "preis" } }), da, 3).liste.length === da.length);
  }
}
// 2 Fluege: Lage nennt nur echte Preise, jeder Wunsch ist einstellbar
const FL = V("FLIGHTS"), F = V("Flug"); V("STELLSCHRAUBEN.flugEmpfehlung = false;");
let st = { mit: true, flugId: null, klasse: null, koffer: false, ab: "HAM" };
F.lesen = () => ({ ...st }); F.get = () => ({ ...st }); F.set = (x) => { st = { ...st, ...x }; };
for (const z of [...new Set(FL.map((f) => f.ziel))]) for (const ab of [...new Set(FL.filter((f) => f.ziel === z).map((f) => f.fromCode))].slice(0, 4)) {
  st = { mit: true, flugId: null, klasse: null, koffer: false, ab }; const haus = HO.find((h) => h.ziel === z); if (!haus) continue;
  const p = { erwachsene: 2, kinder: 1 }, t = WK.flugLage(haus, p), g = F.wahl(z);
  const hier = FL.filter((f) => f.ziel === z && f.fromCode === ab), echt = new Set(FL.filter((f) => f.ziel === z).map((f) => WK.flugKosten(f, p).toLocaleString("de-DE")));
  soll(`Fluglage nennt den gesetzten Flug ${z} ${ab}`, !!g && t.includes(`${g.airline} ab ${g.from} ${g.depart}`), t.slice(0, 120));
  soll(`Fluglage nur echte Preise ${z} ${ab}`, (t.match(/[\d.]+(?= €)/g) || []).every((x) => echt.has(x)));
  for (const [n, um] of [["direkt", false], ["mit Umstieg", true]]) { const l = hier.filter((f) => !!f.stops === um);
    soll(`Fluglage ${n} ${z} ${ab}`, l.length ? t.includes(`${n} ab ${Math.min(...l.map((f) => WK.flugKosten(f, p))).toLocaleString("de-DE")} €`) : t.includes(`${n}: keine`)); zaehl[`flug_${n}_${l.length ? "da" : "fehlt"}`] = (zaehl[`flug_${n}_${l.length ? "da" : "fehlt"}`] || 0) + 1; }
}
(async () => {
  // 3 Flugwunsch in der Kasse: oeffnet nur, wenn er etwas aendert
  const haus = HO.find((h) => FL.some((f) => f.ziel === h.ziel && f.stops) && FL.some((f) => f.ziel === h.ziel && !f.stops));
  V("var Werkzeuge = { seite: () => 'checkout' }, Kasse = { stand: () => ({ id: '" + haus.id + "', schritt: 1 }) };"); let auf = 0; const alt = WK.kasseFlugVorauswahl; WK.kasseFlugVorauswahl = async () => { auf++; return { ergebnis: {} }; };
  const wunsch = async (a, prof = {}, ge = Object.keys(a), stand = {}) => { auf = 0; const fr = FL.find((f) => f.ziel === haus.ziel && !f.stops); st = { mit: true, flugId: fr.id, klasse: null, koffer: false, ab: fr.fromCode, ...stand }; const k = kern({ profil: { erwachsene: 2, kinder: 0, flug: true, flugId: fr.id, ...prof, ...a } }); await WK.flugWunschInKasse(k, a, ge); return auf; };
  soll("Umstieg gewuenscht, Direktflug gesetzt", await wunsch({ flugStopps: "umstieg" }) === 1);
  soll("Umstieg schon im Profil, nichts neu, passt aber nicht", await wunsch({ flugStopps: "umstieg" }, {}, []) === 1);
  soll("nur direkt, schon direkt, nichts neu", await wunsch({ flugStopps: "direkt" }, {}, []) === 0);
  soll("Business", await wunsch({ flugKlasse: "business" }) === 1); soll("Koffer", await wunsch({ flugKoffer: true }) === 1);
  soll("Hotelwunsch ohne Flugfeld", await wunsch({ zimmer: 2 }) === 0); soll("ohne Flug, auch an der Kasse keiner", await wunsch({ flugStopps: "umstieg" }, { flug: false }, ["flugStopps"], { mit: false }) === 0);
  soll("kein Flug auf der Seite", await wunsch({ flugStopps: "umstieg" }, {}, ["flugStopps"], { mit: false }) === 0);
  WK.kasseFlugVorauswahl = alt;
  const k = kern({ profil: { erwachsene: 2, kinder: 0 } }), us = FL.filter((f) => f.ziel === haus.ziel && f.stops); V("Fluege").daten = { kandidaten: us.map((flug) => ({ flug })) };
  const b = Math.min(...us.map((f) => WK.flugKosten(f, k.lauf.profil)));
  for (const [d, w] of [[100, "100 € weniger als"], [-50, "50 € mehr als"], [0, "genauso viel wie"]]) { k.lauf.flugVorher = { preis: b + d }; soll(`Preissatz ${d}`, WK.flugPreisSatz(k).includes(w)); }
  // 4 Bedenken gegen eine Antwort: nur echte, nichts aus Werkzeug oder FAQ
  const K = Object.create(KN), B = (text, l) => { K.lauf = { profil: {}, gespraech: [{ role: "user", content: "Frage" }], gesuchtMit: "x", gelesen: {}, ...l }; return K.textBedenken(text).map((x) => x.art).join(); };
  const tool = (o) => [{ role: "user", content: "Frage" }, { role: "tool", content: JSON.stringify(o) }], dr = HO.slice(0, 3).map((h) => h.id);
  for (const [n, t, l, w] of [
    ["falsche Zahl", "Ich habe dir vier passende Hotels gefunden.", { letzteVorlage: dr }, "anzahl"], ["richtige Zahl", "Ich habe dir drei Hotels gefunden.", { letzteVorlage: dr }, ""],
    ["noch weitere", "Es gibt noch 5 weitere Hotels.", { letzteVorlage: dr }, ""], ["Zahl aus Werkzeug", "Dafür kommen 5 Hotels infrage.", { letzteVorlage: dr, gespraech: tool({ treffer: 5 }) }, ""],
    ["Eigenschaft ohne Beleg", "Das Haus hat eine Sauna.", {}, "eigenschaft"], ["Eigenschaft aus dem FAQ", "Die Sauna kostet oft extra.", { gespraech: tool({ antwort: "Sauna und Spa kosten je nach Haus extra." }) }, ""],
    ["Eigenschaft nur im Hinweis", "Das Haus hat eine Sauna.", { gespraech: tool({ hinweis: "Nenn die Sauna nur mit Beleg" }) }, "eigenschaft"], ["von der Person genannt", "Ich achte auf die Sauna.", { gespraech: [{ role: "user", content: "mit Sauna bitte" }] }, ""],
    ["Urteil ungelesen", `Das ${hol(dr[0]).name} ist sehr sauber und wird gelobt.`, { letzteVorlage: dr }, "urteil"], ["Urteil gelesen", `Das ${hol(dr[0]).name} ist sehr sauber und wird gelobt.`, { letzteVorlage: dr, gelesen: { [dr[0]]: 1 } }, ""],
    ["Rueckfrage", "Soll es eine Sauna haben?", {}, ""]]) soll(`Bedenken: ${n}`, B(t, l) === w, B(t, l));
  // 4b Die zweite Lesung wird bei jeder dieser Formulierungen gefragt, bei anderen nicht
  const fr = async (du) => { let n = 0; ctx.__l = async () => { n++; return "besser_bewertet"; }; V("Absicherung.auswahlLesen = () => __l();"); const k = kern({ letzteVorlage: dr, zugSeit: 3, gespraech: [{ role: "user", content: du }] }), a = {}; await WK.andereNachlesen(a, k); return [n, a.anders_als_gezeigte || null]; };
  for (const du of ["gibt es auch was näher am Strand?", "lieber zentraler", "habt ihr besser bewertete?", "mit mehr Sternen bitte", "teurere gerne", "die sind mir zu teuer", "was Günstigeres?", "darf ruhig mehr kosten", "preiswertere bitte"]) { const e = await fr(du); soll(`Lesung "${du}"`, e[0] === 1 && e[1] === "besser_bewertet", e); }
  for (const du of ["hat das zweite einen Pool?", "wir sind zu viert", "doch lieber mit Flug", "danke"]) { const e = await fr(du); soll(`keine Lesung "${du}"`, e[0] === 0, e); }
  // 5 Gruende, warum ein Haus wegfaellt: Summe stimmt
  for (const z of ziele.slice(0, 20)) { const p = { zielId: z, typ: "hotel", erwachsene: 4, kinder: 0, personen: 4, naechte: 7, monat: 3, vonPerson: {}, kriterien: [] }, g = WK.ausschlussGruende(p, WK.filterAusStand(p));
    if (!g) continue; const weg = (g.fallenWeg || []).reduce((s, x) => s + parseInt(x, 10), 0); soll(`Gruende ${z}`, g.passend + weg === g.freiImMonat && g.passend === WK.katalogTreffer(p, WK.filterAusStand(p)).length, g); }
  // 5b Verneint eingetragen: Das Modell liest noch einmal und entscheidet; der Kern loescht nur ohne Lesung
  for (const [du, feld, wert, wort] of [["Halbpension muss nicht sein", "verpflegung", "halb"], ["Kein Hotel, bitte", "typ", "hotel"], ["nicht im März", "monat", 3], ["Business Class eher nicht", "flugKlasse", "business"]]) for (const [z, soll1] of [[wert, wert], [null, undefined], ["ausfall", undefined]]) {
    const k = kern({ profil: {}, zugSeit: 9, gespraech: [{ role: "user", content: du }] }); let gefragt = 0; ctx.__e = async () => { gefragt++; return z === "ausfall" ? null : { [feld]: z }; };
    V("var Modell = { erinnern: (x) => __e(x) };"); const a = { [feld]: wert, nachricht_art: "antwort" }; k.standFuerModell = () => "";
    await WK.erinnern(a, k); WK.verneinungPruefen(a, k); soll(`verneint ${feld} Lesung ${z}`, gefragt === 1 && a[feld] === soll1, [gefragt, a[feld]]); }
  // 5c Ueberlesener Wunsch: Das Modell liest noch einmal, nichts Bisheriges geht verloren
  for (const [du, a0, p0, z, soll1, n] of [["und Sauberkeit ist uns wichtig", {}, { kriterien: [{ id: "pool" }] }, ["sauberkeit"], "pool,sauberkeit", 1], ["Pool und Sauberkeit bitte", { wuensche: ["pool"] }, {}, ["pool", "sauberkeit"], "pool,sauberkeit", 1],
    ["sauber war es letztes Mal", {}, {}, [], undefined, 1], ["Sauberkeit bitte", { wuensche: ["sauberkeit"] }, {}, null, "sauberkeit", 0], ["Pool muss nicht sein", {}, {}, null, undefined, 0], ["Ist es dort sauber?", {}, {}, null, undefined, 0], ["Halbpension", { verpflegung: "halb" }, {}, null, undefined, 0], ["mit Pool", { ausstattung: ["pool"] }, {}, null, undefined, 0]]) {
    const k = kern({ profil: p0, zugSeit: 9, gespraech: [{ role: "user", content: du }] }); let da = 0; ctx.__e = async (x) => { if (!x.werkzeug.function.parameters.properties.wuensche) return {}; da++; return { wuensche: z }; };
    V("var Modell = { erinnern: (x) => __e(x) };"); const a = { nachricht_art: "antwort", ...a0 }; k.standFuerModell = () => ""; await WK.erinnern(a, k); soll(`Wunsch "${du}"`, da === n && a.wuensche?.join() === soll1, [da, a.wuensche]); }
  // 5d Nichts doppelt: Osterdaten und Betraege
  { const so = WK.osterDatum(0), p = { monat: so.getMonth() + 1, vonPerson: { monat: true } };
    if (WK.osterDatum(-2).getMonth() === so.getMonth()) { soll("Ostern Daten einmal", !/\d/.test(WK.datumRueckfrage(p, { zeitankerDatum: { name: "Ostern" } }, "über Ostern").satz)); soll("Ostern Daten sonst", /\d/.test(WK.datumRueckfrage(p, {}, "über Ostern").satz)); }
    const k = kern({ zuletztGemerkt: ["budgetGesamt"], profil: { budgetGesamt: 6000 } }); soll("Betrag schon gesagt", WK.aufnahmeSatz(k, "Mit 6.000 € insgesamt bleibt genug.") === null, WK.aufnahmeSatz(k, "Mit 6.000 € insgesamt bleibt genug.")); soll("Betrag sonst", /6\.?000/.test(WK.aufnahmeSatz(k, "Gern.") || ""), WK.aufnahmeSatz(k, "Gern.")); }
  // 6 Zwei Haeuser, kein Superlativ
  soll("zu zweit", WK.zuZweit("X ist am günstigsten und am nächsten am Strand.", 2) === "X ist günstiger und näher am Strand." && WK.zuZweit("am günstigsten", 3) === "am günstigsten");
  console.log(`${gut} richtig, ${schlecht} falsch`); if (process.argv[2]) console.log(JSON.stringify(zaehl));
  process.exit(schlecht ? 1 : 0);
})();
