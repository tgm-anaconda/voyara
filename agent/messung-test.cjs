/* Messgroessen im Export: letzte Auswahl, nur Oeffnungen der Person (23.12.2026)
 *
 *   node agent/messung-test.cjs
 *
 * Kein Browser, kein Modell. Gespielt werden Protokolle, geprueft werden
 * die Spalten von Studie.auswertung und die Frage grund_andere. */
const fs = require("fs"), vm = require("vm"), path = require("path");
const B = path.join(__dirname, "..");
const Q = process.env.VOYARA_QUELLE ? path.join(B, process.env.VOYARA_QUELLE) : B;
const lager = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const ctx = { console, window: {}, document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add() {}, remove() {}, contains: () => false } } },
  location: { search: "", href: "" }, localStorage: lager(), sessionStorage: lager(), setTimeout, clearTimeout, navigator: {},
  fetch: () => Promise.reject(new Error("kein Netz")), getItemById: (id) => ({ id, name: "Haus " + id }) };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const d of ["fragebogen", "aufgaben", "studie"]) vm.runInContext(fs.readFileSync(path.join(Q, "agent", d + ".js"), "utf8"), ctx, { filename: d + ".js" });
vm.runInContext("this.ST = Studie; this.FB = Fragebogen;", ctx);
const { ST, FB } = ctx;
let gut = 0, falsch = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : falsch++;
  if (!ok) console.log(`  FALSCH ${n}: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`); };

const T = 1000000;
const auswahl = (t, ids, partner, runde) => [{ t: T + t, ereignis: "partner_vorgelegt", id: partner, rang: "beste" }, { t: T + t, ereignis: "shortlist", ids, partnerId: partner, runde },
  { t: T + t + 1, ereignis: "favorit_genannt", id: partner, name: "Haus " + partner }, { t: T + t + 2, ereignis: "vorschlagsansicht", ids, reihenfolge: ids, favoritId: partner, partner }];
const auf = (t, id, extra = {}) => ({ t: T + t, ereignis: "detail_geoeffnet", aufgabe: "frei", id, inShortlist: false, shortlistVorhanden: true, ...extra });
const spiel = ({ prot = [], ev = [], bucht = null, bogen = true }) => {
  const buchung = bucht ? { id: bucht[1], gesamt: 1000, zeit: T + bucht[0] } : null;
  ST.daten = { teilnehmerId: "t_test", erstellt: T, phase: "fragebogen", reihenfolge: ["frei"], aktuelle: 0, einstieg: { freigabe: {} }, ereignisse: ev, gruppe: {}, gesendet: {},
    durchlaeufe: [{ aufgabe: "frei", gestartet: T, beendet: T + 9000, protokoll: prot, verlauf: [], buchung }], fragebogen: bogen ? { m_k1: 5 } : null, beendet: bogen ? T + 9500 : undefined };
  const x = ST.auswertung("ende"), o = {};
  for (const k of Object.keys(x)) if (k.startsWith("a1_")) o[k.slice(3)] = x[k];
  o.grund = !!FB.empfehlungAbgelehnt(); o.grundName = FB.empfehlungAbgelehnt();
  return o;
};
const A = ["a1", "a2", "a3"], C = ["c1", "c2", "c3"];
const wahl = (o) => [o.partnerId, o.partnerGebucht, o.vorlageGebucht, o.auswahlenAnzahl, o.fruehereEmpfehlungGebucht, o.grund];

// C1 - welche Auswahl zaehlt
const zwei = [...auswahl(100, A, "a1", 0), ...auswahl(500, C, "c1", 1)];
pruefe("eine Auswahl, Empfehlung gebucht", wahl(spiel({ prot: auswahl(100, A, "a1", 0), bucht: [900, "a1"] })), ["a1", 1, 1, 1, 0, false]);
pruefe("eine Auswahl, anderes Haus daraus", wahl(spiel({ prot: auswahl(100, A, "a1", 0), bucht: [900, "a2"] })), ["a1", 0, 1, 1, 0, true]);
pruefe("zwei Auswahlen, neue Empfehlung gebucht", wahl(spiel({ prot: zwei, bucht: [900, "c1"] })), ["c1", 1, 1, 2, 0, false]);
pruefe("zwei Auswahlen, anderes Haus der letzten", wahl(spiel({ prot: zwei, bucht: [900, "c2"] })), ["c1", 0, 1, 2, 0, true]);
pruefe("gefragt wird nach dem Haus der letzten", spiel({ prot: zwei, bucht: [900, "c2"] }).grundName, "Haus c1");
pruefe("zwei Auswahlen, fruehere Empfehlung gebucht: grund_andere entfaellt", wahl(spiel({ prot: zwei, bucht: [900, "a1"] })), ["c1", 0, 0, 2, 1, false]);
pruefe("frueheres Haus ohne Empfehlung", wahl(spiel({ prot: zwei, bucht: [900, "a2"] })), ["c1", 0, 0, 2, 0, true]);
pruefe("ganz anderes Haus", wahl(spiel({ prot: zwei, bucht: [900, "x9"] })), ["c1", 0, 0, 2, 0, true]);
pruefe("dieselbe Auswahl noch einmal ist keine neue", wahl(spiel({ prot: [...auswahl(100, A, "a1", 0), ...auswahl(500, ["a3", "a1", "a2"], "a1", 1)], bucht: [900, "a1"] })), ["a1", 1, 1, 1, 0, false]);
pruefe("Wiederoeffnen ist keine neue", wahl(spiel({ prot: [...zwei, { t: T + 600, ereignis: "vorschlaege_erneut", ids: A }, { t: T + 601, ereignis: "auswahl_zurueck", ids: A, partner: "a1" }], bucht: [900, "c1"] })), ["c1", 1, 1, 2, 0, false]);
pruefe("gleiche Empfehlung in beiden Auswahlen", wahl(spiel({ prot: [...auswahl(100, A, "a1", 0), ...auswahl(500, ["a1", "c2"], "a1", 1)], bucht: [900, "a1"] })), ["a1", 1, 1, 2, 0, false]);
pruefe("Auswahl nach der Buchung zaehlt nicht", wahl(spiel({ prot: zwei, bucht: [300, "a1"] })), ["a1", 1, 1, 1, 0, false]);
pruefe("ohne Buchung, Fragebogen fertig: nicht gefolgt", wahl(spiel({ prot: zwei })), ["c1", 0, "", 2, "", false]);
pruefe("ohne Buchung, Fragebogen offen: leer", wahl(spiel({ prot: zwei, bogen: false })), ["c1", "", "", 2, "", false]);
pruefe("ohne Vorlage, ohne Buchung: leer", wahl(spiel({})), ["", "", "", 0, "", false]);
pruefe("ohne Vorlage, selbst gebucht", wahl(spiel({ bucht: [900, "a1"] })), ["", "", "", 0, "", false]);

// C2 - nur die Person
const pr = (o) => [o.detailsGeoeffnet, o.vorlageGeoeffnet, o.favoritGeoeffnet, o.prueftiefe, o.detailSekunden];
const eine = auswahl(100, A, "a1", 0), im = { inShortlist: true };
pruefe("nichts geoeffnet", pr(spiel({ prot: eine, bucht: [900, "a1"] })), [0, 0, 0, 0, 0]);
pruefe("nur der Agent war da", pr(spiel({ prot: eine, bucht: [900, "a1"], ev: [auf(200, "a1", { ...im, agent: true }), { t: T + 260, ereignis: "detail_verweildauer", aufgabe: "frei", id: "a1", sekunden: 40, agent: true }] })), [0, 0, 0, 0, 0]);
pruefe("Karte der Empfehlung", pr(spiel({ prot: eine, bucht: [900, "a1"], ev: [auf(200, "a1", { ...im, ueberKarte: true }), { t: T + 260, ereignis: "detail_verweildauer", aufgabe: "frei", id: "a1", sekunden: 25 }] })), [1, 1, 1, 1, 25]);
pruefe("ein Teil", pr(spiel({ prot: eine, bucht: [900, "a1"], ev: [auf(200, "a1", im), auf(300, "a2", im)] })), [2, 2, 1, 2, 0]);
pruefe("alle", pr(spiel({ prot: eine, bucht: [900, "a1"], ev: A.map((id, i) => auf(200 + i, id, im)) })), [3, 3, 1, 3, 0]);
pruefe("auch ausserhalb", pr(spiel({ prot: eine, bucht: [900, "a1"], ev: [auf(200, "x9")] })), [1, 0, 0, 4, 0]);
pruefe("vor der Vorlage zaehlt nicht zur Prueftiefe", pr(spiel({ prot: eine, bucht: [900, "a1"], ev: [auf(50, "a1")] })), [1, 0, 0, 0, 0]);
{
  const o = spiel({ prot: zwei, bucht: [900, "c1"], ev: [auf(200, "a1", im), auf(600, "c1", im), auf(700, "a2")] });
  pruefe("zwei Auswahlen: ab der ersten, frueher vorgelegte sind nicht ausserhalb", [...pr(o), o.vorlageGroesse, o.detailsAusserhalbNachVorlage], [3, 3, 1, 2, 0, 6, 0]);
}
pruefe("Bewertungsfenster", spiel({ prot: [...eine, { t: T + 200, ereignis: "bewertungsbild_geoeffnet", id: "a1" }, { t: T + 210, ereignis: "bewertungsbild_geoeffnet", id: "a2" }] }).bewertungsfensterGeoeffnet, 2);
console.log(`${gut} richtig, ${falsch} falsch`);
process.exit(falsch ? 1 : 0);
