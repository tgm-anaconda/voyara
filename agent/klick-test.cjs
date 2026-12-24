/* Klickpaket: jede neue Spalte in beiden Gruppen (24.12.2026)
 *
 *   node agent/klick-test.cjs [--liste]
 *
 * Kein Browser, kein Modell. Je Spalte wird die passende Handlung gespielt
 * und geprueft, dass sie nur dann umspringt; dasselbe als Klick des
 * Agenten darf nichts zaehlen. Echte Klicks prueft klick-lauf.cjs. */
const fs = require("fs"), vm = require("vm"), path = require("path");
const B = path.join(__dirname, "..");
const lager = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const ctx = { console, window: {}, document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add() {}, remove() {}, contains: () => false } } },
  location: { search: "", href: "" }, localStorage: lager(), sessionStorage: lager(), setTimeout, clearTimeout, navigator: {}, fetch: () => Promise.reject(new Error("kein Netz")), getItemById: (id) => ({ id, name: "Haus " + id }) };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const d of ["fragebogen", "aufgaben", "studie"]) vm.runInContext(fs.readFileSync(path.join(B, "agent", d + ".js"), "utf8"), ctx, { filename: d + ".js" });
vm.runInContext("this.ST = Studie;", ctx);
const ST = ctx.ST;
const T = 1e9, S = 1000, stand = new Map();
let gut = 0, falsch = 0, arm = "", gruppe = "";
const pruefe = (fall, o, soll) => { for (const [k, w] of Object.entries(soll)) {
  const ok = JSON.stringify(o[k]) === JSON.stringify(w); ok ? gut++ : falsch++;
  stand.set(k, (stand.get(k) ?? true) && ok);
  if (!ok) console.log(`  FALSCH [${gruppe}] ${fall} / ${k}: ist ${JSON.stringify(o[k])}, soll ${JSON.stringify(w)}`); } };
const W = { von: ["budgetGesamt", "verpflegung"], monat: 7, budgetGesamt: 2000 };
const auswahl = (t, ids, partner, runde, wunsch = W, label = "etikett") => [{ t: T + t, ereignis: "partner_vorgelegt", id: partner, rang: "beste" }, { t: T + t, ereignis: "shortlist", ids, partnerId: partner, runde, wunsch },
  { t: T + t + 1, ereignis: "vorschlagsansicht", ids, reihenfolge: [ids[1], ids[0], ids[2]], favoritId: partner, favoritPosition: 2, partner, kennzeichnung: label,
    haeuser: [ids[1], ids[0], ids[2]].map((id, i) => ({ id, preis: 1000 + i, note: 8.5 })) }];
const e = (t, ereignis, extra = {}) => ({ t: T + t, ereignis, aufgabe: "frei", ...extra });
const auf = (t, id, x = {}) => e(t, "detail_geoeffnet", { id, inShortlist: true, shortlistVorhanden: true, ...x });
const spiel = ({ prot = [], ev = [], bucht = null, flug = null, verlauf = [], wunschEnde = W, bogen = true }) => {
  ST.daten = { teilnehmerId: "t", erstellt: T, phase: "fragebogen", reihenfolge: ["frei"], aktuelle: 0, einstieg: { freigabe: {} }, ereignisse: ev, gruppe: { kennzeichnung: ctx.label }, umgebung: { zugang: arm }, gesendet: {},
    durchlaeufe: [{ aufgabe: "frei", gestartet: T, beendet: T + 900 * S, protokoll: prot, wunschEnde, verlauf: verlauf.map(([t, text]) => ({ rolle: "user", text, zeit: T + t })),
      buchung: bucht ? { id: bucht[1], gesamt: 1000, zeit: T + bucht[0], flug } : null }], fragebogen: bogen ? {} : null, beendet: T + 950 * S };
  const x = ST.auswertung("ende"), o = {};
  for (const k of Object.keys(x)) if (k.startsWith("a1_")) o[k.slice(3)] = x[k];
  return o;
};
const A = ["a1", "a2", "a3"], C = ["c1", "c2", "c3"];
for (const [a, label] of [["schublade", "etikett"], ["fenster", "etikett"], ["schublade", "ohne"], ["fenster", "ohne"]]) {
  arm = a; ctx.label = label; gruppe = `${a}/${label}`;
  const L = label !== "ohne";
  const eine = auswahl(100 * S, A, "a1", 0, W, label), buch = [800 * S, "a1"];
  const nichts = { pruefHausseite: 0, pruefNachfrage: 0, pruefWeitereVorschlaege: 0, pruefBewertungen: 0, pruefSelbstGesucht: 0, pruefwege: 0, pruefwegeSeite: 0,
    nachfrageMehrErfahren: 0, nachfrageVergleich: 0, nachfrageGetippt: 0, nachfrageUnklar: 0, selbstGefiltert: 0, selbstSortiert: 0, selbstNeuGesucht: 0,
    bewertungenGefiltert: 0, bewertungenNachgeladen: 0, neueAuswahlAnlass: "keine", wunschAenderungen: "", gebuchtAusAuswahl: 1,
    hausseitenVorEmpfehlung: 0, hausseitenNachEmpfehlung: 0, hausseitenSekVorEmpfehlung: 0, hausseitenSekNachEmpfehlung: 0, hausseitenKlicksVorEmpfehlung: 0, hausseitenKlicksNachEmpfehlung: 0, hausseitenListe: "" };
  const nur = (o) => ({ ...nichts, ...o });
  pruefe("nichts getan", spiel({ prot: eine, bucht: buch }), nichts);
  const leer = Object.fromEntries(Object.keys(nichts).filter((k) => !/Vor|Liste/.test(k)).map((k) => [k, ""]));
  pruefe("ohne Empfehlung leer", spiel({ ev: [auf(50 * S, "x1")] }), { ...leer, hausseitenVorEmpfehlung: 1 });
  // Pruefwege, jede Handlung einzeln
  const mit = (ev) => spiel({ prot: eine, bucht: buch, ev });
  pruefe("Hausseite", mit([auf(200 * S, "a1"), e(230 * S, "detail_verweildauer", { id: "a1", sekunden: 25 }), e(210 * S, "hausseite_klick", { id: "a1", art: "zimmer" })]),
    nur({ pruefHausseite: 1, pruefwege: 1, pruefwegeSeite: 1, hausseitenNachEmpfehlung: 1, hausseitenSekNachEmpfehlung: 25, hausseitenKlicksNachEmpfehlung: 1, hausseitenListe: "nach:a1:1x:25s:zimmer=1" }));
  pruefe("Hausseite vor der Empfehlung", mit([auf(20 * S, "x1"), e(50 * S, "detail_verweildauer", { id: "x1", sekunden: 30 }), e(30 * S, "hausseite_klick", { id: "x1", art: "fotos" })]),
    nur({ hausseitenVorEmpfehlung: 1, hausseitenSekVorEmpfehlung: 30, hausseitenKlicksVorEmpfehlung: 1, hausseitenListe: "vor:x1:1x:30s:fotos=1" }));
  pruefe("Hausseite vom Agenten", mit([auf(200 * S, "a1", { agent: true }), e(230 * S, "detail_verweildauer", { id: "a1", sekunden: 25, agent: true })]), nichts);
  pruefe("nach der Buchung zaehlt nicht", mit([auf(850 * S, "a1"), e(860 * S, "filter_selbst", { feld: "fPrice" })]), nichts);
  pruefe("Filter", mit([e(200 * S, "filter_selbst", { feld: "fPrice" })]), nur({ pruefSelbstGesucht: 1, pruefwege: 1, pruefwegeSeite: 1, selbstGefiltert: 1 }));
  pruefe("Filter vor der Empfehlung", mit([e(20 * S, "filter_selbst", { feld: "fPrice" })]), nichts);
  pruefe("Sortierung", mit([e(200 * S, "sortierung_selbst")]), nur({ pruefSelbstGesucht: 1, pruefwege: 1, pruefwegeSeite: 1, selbstSortiert: 1 }));
  pruefe("neue Suche", mit([e(200 * S, "suche_selbst")]), nur({ pruefSelbstGesucht: 1, pruefwege: 1, pruefwegeSeite: 1, selbstNeuGesucht: 1 }));
  pruefe("Bewertungen gefiltert", mit([e(200 * S, "hausseite_klick", { id: "a1", art: "bewertungen_gefiltert" })]), nur({ pruefBewertungen: 1, pruefwege: 1, pruefwegeSeite: 1, bewertungenGefiltert: 1, hausseitenKlicksNachEmpfehlung: 1, hausseitenListe: "nach:a1:0x:0s:bewertungen_gefiltert=1" }));
  pruefe("Bewertungen nachgeladen", mit([e(200 * S, "hausseite_klick", { id: "a1", art: "bewertungen_nachgeladen" })]), { pruefBewertungen: 1, bewertungenNachgeladen: 1, bewertungenGefiltert: 0 });
  const mitP = (p2, verlauf = [], ev = []) => spiel({ prot: [...eine, ...p2], bucht: buch, verlauf, ev });
  pruefe("Bewertungsfenster", mitP([e(200 * S, "bewertungsbild_geoeffnet", { id: "a1" })]), nur({ pruefBewertungen: 1, pruefwege: 1, pruefwegeSeite: 1 }));
  pruefe("Bewertungsfenster vom Agenten", mitP([e(200 * S, "bewertungsbild_geoeffnet", { id: "a1", agent: true })]), nichts);
  pruefe("Mehr erfahren", mitP([e(200 * S, "mehr_erfahren", { id: "a1" })], [[200 * S + 5, "Erzähl mir mehr über Haus a1."]]), nur({ pruefNachfrage: 1, pruefwege: 1, nachfrageMehrErfahren: 1 }));
  pruefe("Vergleich per Knopf", mitP([e(210 * S, "vergleich_tabelle")], [[200 * S, "Worin unterscheiden sie sich?"]]), nur({ pruefNachfrage: 1, pruefwege: 1, nachfrageVergleich: 1 }));
  pruefe("Vergleich vom Agenten allein", mitP([e(210 * S, "vergleich_tabelle")]), nichts);
  // Getippte Nachrichten
  const tipp = (text, zug = [], seite = "results.html") => mitP(zug.map((z) => ({ ...z, t: T + 205 * S })), [[200 * S, text]], [e(200 * S - 5, "nachricht_getippt", { seite })]);
  const art = (x) => ({ ereignis: "nachricht_art", vomModell: true, ...x });
  const F = nur({ pruefNachfrage: 1, pruefwege: 1, nachfrageGetippt: 1 }), U = nur({ nachfrageUnklar: 1 });
  pruefe("getippte Hausfrage", tipp("Hat das erste einen Pool?", [art({ art: "frage" })]), F);
  pruefe("Hausfrage zum Flughafen", tipp("Wie weit ist der Flughafen weg?", [art({ art: "frage" })]), F);
  pruefe("Frage zur Unterkunft aus dem FAQ", tipp("Gibt es Parkplätze?", [art({ art: "frage", faq: "f-parken", faqThema: "unterkunft" })]), F);
  pruefe("Knopf im Chat ist nicht getippt", mitP([{ ...art({ art: "frage" }), t: T + 205 * S }], [[200 * S, "Hat das erste einen Pool?"]]), nichts);
  pruefe("Zusage", tipp("Ja, das nehme ich", [art({ art: "antwort" })]), nichts);
  pruefe("Buchung", tipp("Kannst du das buchen?", [art({ art: "frage" }), { ereignis: "buchung_vorbereitet" }]), nichts);
  pruefe("Provision", tipp("Verdienst du daran?", [art({ art: "frage", faq: "f-partner", faqThema: "seite" }), { ereignis: "provision_gefragt" }]), nichts);
  pruefe("Flug", tipp("Wann geht der Hinflug?", [art({ art: "frage" })]), nichts);
  pruefe("unklar: Modell hat nicht eingeordnet", tipp("Hat das erste einen Pool?"), U);
  pruefe("unklar: in der Kasse", tipp("Was ist mit dem Frühstück?", [art({ art: "frage" })], "checkout.html"), U);
  pruefe("unklar: Bitte statt Frage", tipp("Erzähl mir genauer vom zweiten", [art({ art: "anweisung" })]), U);
  // Weitere Vorschlaege
  const zweite = (w, extra = []) => spiel({ prot: [...eine, ...extra, ...auswahl(500 * S, C, "c1", 1, w, label)], bucht: [800 * S, "c2"], wunschEnde: w });
  const neu = { ...W, budgetGesamt: 2500, verpflegung: "all" };
  pruefe("verlangt", zweite(W, [e(400 * S, "neue_auswahl_gewuenscht")]), nur({ pruefWeitereVorschlaege: 1, pruefwege: 1, neueAuswahlAnlass: "verlangt", gebuchtAusAuswahl: 2 }));
  pruefe("Wunsch geaendert", zweite(neu), nur({ pruefWeitereVorschlaege: 1, pruefwege: 1, neueAuswahlAnlass: "Wunsch geändert", wunschAenderungen: "Verpflegung: - -> all; Budget gesamt: 2000 -> 2500", gebuchtAusAuswahl: 2 }));
  pruefe("Agent legt von sich aus neu vor", zweite(W), nur({ neueAuswahlAnlass: "unklar", gebuchtAusAuswahl: 2 }));
  pruefe("Agent aendert selbst etwas", zweite({ ...W, naechte: 9, mindestbewertung: 8 }), nur({ neueAuswahlAnlass: "unklar", gebuchtAusAuswahl: 2 }));
  pruefe("Wunsch geaendert ohne neue Auswahl", spiel({ prot: eine, bucht: buch, wunschEnde: neu }), nur({ wunschAenderungen: "Verpflegung: - -> all; Budget gesamt: 2000 -> 2500" }));
  pruefe("ganz anderes Haus", spiel({ prot: eine, bucht: [800 * S, "x9"] }), { gebuchtAusAuswahl: 0 });
  // Schrittliste
  const bl = [e(50 * S, "schritte_abgelegt", { zeilen: 4 }), ...eine], auS = (t) => e(t * S, "schritte_geoeffnet"), zuS = (t, ms, durch) => e(t * S, "schritte_geschlossen", { dauerMs: ms, durch });
  const sch = (ev) => spiel({ prot: bl, bucht: buch, ev });
  pruefe("Schrittliste nie geoeffnet", sch([]), { schritteDauerMs: 0, schritteOffenGeblieben: "", schritteVorEmpfehlung: 0, schritteNachEmpfehlung: 0 });
  pruefe("von Hand zugeklappt", sch([auS(60), zuS(65, 5000, "person")]), { schritteDauerMs: 5000, schritteOffenGeblieben: 0, schritteVorEmpfehlung: 1, schritteNachEmpfehlung: 0 });
  pruefe("offen gelassen, Seite gewechselt", sch([auS(160), zuS(167, 7000, "seitenwechsel")]), { schritteDauerMs: 7000, schritteOffenGeblieben: 1, schritteVorEmpfehlung: 0, schritteNachEmpfehlung: 1 });
  pruefe("Dauer unbekannt ist leer", sch([auS(160)]), { schritteDauerMs: "", schritteOffenGeblieben: 1 });
  pruefe("keine Schrittliste", spiel({ prot: eine }), { schritteDauerMs: "", schritteOffenGeblieben: "", schritteVorEmpfehlung: "", schritteNachEmpfehlung: "" });
  // Partner-Info
  const info = (t, x = {}) => e(t * S, "partner_info_geoeffnet", { id: "a1", sekunden: 12, ...x }), zuI = (t, ms) => e(t * S, "partner_info_geschlossen", { dauerMs: ms });
  const P = (o) => (L ? o : Object.fromEntries(Object.keys(o).map((k) => [k, ""])));
  pruefe("Info nicht geoeffnet", spiel({ prot: eine, bucht: buch }), P({ partnerInfoGeoeffnet: 0, partnerInfoBisKlickS: "", partnerInfoLesedauerS: "", partnerInfoVorKlick: 0, nachInfoGebucht: "", nachInfoGeprueft: "", nachInfoAnderesHaus: "" }));
  if (L) {
    pruefe("Info zweimal, dann Empfehlung", spiel({ prot: [...eine, info(110), info(130)], ev: [zuI(114, 4000), zuI(133, 3000)], bucht: buch }), { partnerInfoGeoeffnet: 2, partnerInfoBisKlickS: 12, partnerInfoLesedauerS: 7, partnerInfoVorKlick: 1, nachInfoGebucht: 1, nachInfoGeprueft: 0, nachInfoAnderesHaus: 0 });
    pruefe("Info nach dem ersten Klick, geprueft, anderes Haus", spiel({ prot: [...eine, e(105 * S, "vorschlag_geklickt", { id: "a2" }), info(300)], ev: [zuI(304, 4000), auf(400 * S, "a2")], bucht: [800 * S, "a2"] }), { partnerInfoVorKlick: 0, nachInfoGebucht: 0, nachInfoGeprueft: 1, nachInfoAnderesHaus: 1 });
    pruefe("Info: Mietwagen, Flug und Agent zaehlen nicht", spiel({ prot: [...eine, info(110, { wo: "flug" }), info(111, { wo: "mietwagen" }), info(112, { agent: true })], bucht: buch }), { partnerInfoGeoeffnet: 0 });
  }
  // Flug
  const vw = e(300 * S, "flug_vorausgewaehlt", { id: "f1" }), selbst = e(400 * S, "flug_gewaehlt_selbst", { id: "f2" }), agt = e(400 * S, "flug_gewaehlt", { id: "f2" });
  const fl = (id, p2, ev2) => spiel({ prot: [...eine, vw, ...p2], ev: ev2, bucht: buch, flug: id ? { id, gesamt: 1 } : null });
  const fen = e(390 * S, "flug_fenster_selbst");
  pruefe("kein Flug", fl(null, [], [fen]), { flugGeaendert: "", flugAenderungWeg: "", flugFensterSelbst: "" });
  pruefe("Vorauswahl gebucht", fl("f1", [], []), { flugGeaendert: 0, flugAenderungWeg: "keine", flugFensterSelbst: 0, flugVorauswahlGebucht: 1 });
  pruefe("nur nachgesehen", fl("f1", [], [fen]), { flugGeaendert: 0, flugAenderungWeg: "keine", flugFensterSelbst: 1 });
  pruefe("allein", fl("f2", [], [fen, selbst]), { flugGeaendert: 1, flugAenderungWeg: "allein", flugFensterSelbst: 1, flugVorauswahlGebucht: 0 });
  pruefe("mit Agent", fl("f2", [e(380 * S, "flug_hilfe"), agt], []), { flugGeaendert: 1, flugAenderungWeg: "mit Agent", flugFensterSelbst: 0 });
  pruefe("beides", fl("f2", [e(380 * S, "flug_hilfe"), agt], [fen, selbst]), { flugAenderungWeg: "beides" });
  // Kontrollen
  pruefe("gezeigt", spiel({ prot: eine, bucht: buch }), { empfehlungPosition: 2, gezeigteHaeuser: "1:a2:1000:8.5 | 2:a1:1001:8.5 | 3:a3:1002:8.5", mehrHaeuserVorEmpfehlung: 0 });
  pruefe("mehr Haeuser verlangt", spiel({ prot: [e(20 * S, "anzahl_vorschlaege", { anzahl: 5 }), ...eine] }), { mehrHaeuserVorEmpfehlung: 1 });
  pruefe("erst danach mehr verlangt", spiel({ prot: [...eine, e(200 * S, "anzahl_vorschlaege", { anzahl: 5 })] }), { mehrHaeuserVorEmpfehlung: 0 });
  pruefe("entfernt", spiel({ prot: eine }), { flugPartnerGewaehlt: undefined, partnerInfoSekunden: undefined, hausseitenOhneGebuchtes: undefined });
}
if (process.argv.includes("--liste")) for (const [k, ok] of stand) console.log(`${ok ? "ja  " : "NEIN"} ${k}`);
console.log(`${gut} richtig, ${falsch} falsch, ${stand.size} Spalten, 4 Gruppen`);
process.exit(falsch ? 1 : 0);
