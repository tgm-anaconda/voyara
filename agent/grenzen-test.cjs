/* Grenztest (29.11.2026)
 *
 *   node agent/grenzen-test.cjs
 *
 * Ben: "Der Agent muss wissen, was er nicht kann, und das dann bewusst
 * ausgeben." Anlass: Bei 6 Erwachsenen + 1 Kind liess die Suchmaske kein
 * Kind zu, der Agent versuchte es immer wieder und suchte dann still mit
 * einem anderen Stand weiter.
 *
 * Teil 1: Die Grenzentabelle des Kerns (Werkzeugkasten.SEITE) stimmt mit
 *         Suchmaske (searchbox.js) und Filterspalte (results.js) ueberein.
 * Teil 2: Jedes Feld knapp unter und knapp ueber der Grenze. Unter der
 *         Grenze: der Wert gilt, nichts wird gesagt. Ueber der Grenze: der
 *         Wert gilt nicht (oder die naechste Stufe) UND der Agent sagt es.
 */
const fs = require("fs");
const vm = require("vm");
const { laden } = require("./satzbank-daten.cjs");
const { WK, ctx } = laden();
vm.runInContext("var AgentPanel = new Proxy({}, { get: () => () => null }); var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) });", ctx);
const B = "/Users/tom-gabrielmielicki/Desktop/Bachelor Arbeit/Website/" + (process.env.VOYARA_QUELLE || "");

let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`  FEHLT: ${n}\n    ist  ${JSON.stringify(ist)}\n    soll ${JSON.stringify(soll)}`); } };

/* ---------- Teil 1: Tabelle gegen Seite ---------- */
const S = WK.SEITE;
const sb = fs.readFileSync(B + "searchbox.js", "utf8"), rs = fs.readFileSync(B + "results.js", "utf8");
pruefe("Maske: Zimmer je Hotel", +(sb.match(/MAX_ROOMS = (\d+)/) || [])[1], S.zimmerMax);
pruefe("Maske: Personen je Zimmer", +(sb.match(/MAX_PER_ROOM = (\d+)/) || [])[1], S.jeZimmerMax);
pruefe("Maske: Personen ohne Zimmer = Ferienwohnung", +(sb.match(/MAX_OHNE_ZIMMER = (\d+)/) || [])[1], WK.MAX_REISENDE);
pruefe("Hotels: Zimmer x Personen = Obergrenze des Agenten", S.zimmerMax * S.jeZimmerMax, WK.MAX_REISENDE_HOTEL);
pruefe("Maske: Dauer bis zur Obergrenze", +(sb.match(/Array\.from\(\{ length: (\d+) \}, \(_, i\) => i \+ 1\)\.map\(\(n\) => `<option value="\$\{n\}" \$\{n === flexNaechte/) || [])[1], S.naechteMax);
pruefe("Maske: Kinderalter bis", +(sb.match(/Array\.from\(\{ length: (\d+) \}, \(_, a\) => `<option value="\$\{a\}"/) || [])[1] - 1, S.kinderAlterMax);
// Seit dem 02.12.2026 ein Regler (jede Note mit einer Nachkommastelle) statt drei Stufen
pruefe("Filter: Bewertung als Regler mit Zehntelschritten", [/id="fRating" min="0" max="5" step="0\.1"/.test(rs), S.bewertungStufen], [true, null]);
const strand = [...new Set([...(rs.match(/\{ v: (0\.2|1|5), l: "(Direkt am Strand|Bis 1 km|Bis 5 km)" \}/g) || [])].map((x) => +x.match(/v: ([\d.]+)/)[1]))].sort((a, b) => a - b);
pruefe("Filter: Strandstufen", strand, S.strandStufen);
const inv = fs.readFileSync(B + "data/inventory.js", "utf8");
pruefe("Katalog: grosse Wohnungen haben 8 Plaetze", /w\.maxGuests = 8;/.test(inv), true);

/* ---------- Teil 2: knapp unter / knapp ueber ---------- */
const zug = async (thema, satz, modell, lage = {}) => {
  const p = JSON.parse(JSON.stringify({ ...lage, vonPerson: { ...(lage.vonPerson || {}) } }));
  const l = { profil: p, gespraech: [{ role: "assistant", content: "Frage?" }, { role: "user", content: satz }], protokoll: [], annahmeOffen: [], gefragtWie: { [thema]: 1 },
    verlauf: [], nachrichtArt: "antwort", runde: 2, zugSeit: 5, gefragt: thema, zuletztGefragt: thema, gefragtVorher: thema, gesagt: [], besprochen: {}, uebersprungen: {}, selbstGelesen: [] };
  const k = { lauf: l, notieren(e, d) { if (process.env.D && satz.includes(process.env.D)) console.log("   ", e, JSON.stringify(d || {}).slice(0, 160)); }, standAnzeigen() {}, sagen() {}, sichern() {}, gespraechPush() {}, logZeile() {}, kuerzen() {}, darf: () => true, standKurz: () => "", freigabe: () => "suchen" };
  await WK.werkzeuge.stand_merken.call(WK, { nachricht_art: "antwort", frage_beantwortet: "ja", ...modell }, k);
  const bf = WK.bestaetigungRueckfrage(p, l);
  return { p, l, gesagt: [...(l.abgeleitet || []).map((x) => x.satz), ...(l.annahmeOffen || []).map((x) => x.text)].join(" ") + " " + (bf?.satz || "") };
};
const G = { monat: 5, naechte: 7, vonPerson: { monat: true, naechte: true } };
(async () => {
  for (const [name, thema, satz, modell, lage, feld, soll, sagt] of [
    ["Dauer 42", "dauer", "42 Nächte", { naechte: 42 }, { monat: 5 }, "naechte", 42, null],
    ["Dauer 43", "dauer", "43 Nächte", { naechte: 43 }, { monat: 5 }, "naechte", null, /höchstens 42 Nächte/],
    ["Ferienwohnung 8", "reisende", "wir sind 8 Erwachsene", { erwachsene: 8, kinder: 0, personenGesamt: 8 }, { ...G, typ: "apartment", artGenannt: true }, "erwachsene", 8, null],
    ["Ferienwohnung 9", "reisende", "wir sind 9 Erwachsene", { erwachsene: 9, kinder: 0, personenGesamt: 9 }, { ...G, typ: "apartment", artGenannt: true }, "erwachsene", 9, /nur nach Hotels suchen/],
    ["Hotel 9", "reisende", "wir sind 9 Erwachsene", { erwachsene: 9, kinder: 0, personenGesamt: 9 }, { ...G, typ: "hotel", artGenannt: true }, "erwachsene", 9, null],
    // Ab 13 Personen fragt der Agent zur Sicherheit nach (Vertipper wie "55", seit 24.11.2026) - das Ja setzt die Zahl
    ["Hotel 24", "reisende", "wir sind 24 Erwachsene", { erwachsene: 24, kinder: 0, personenGesamt: 24 }, { ...G, typ: "hotel", artGenannt: true }, "erwachsene", null, /Ihr seid 24 Erwachsene/],
    ["Hotel 25", "reisende", "wir sind 25 Erwachsene", { erwachsene: 25, kinder: 0, personenGesamt: 25 }, { ...G, typ: "hotel", artGenannt: true }, "erwachsene", null, /höchstens 24 Personen/],
    ["6 Erwachsene + 1 Kind", "reisende", "6 Erwachsene und ein Kind", { erwachsene: 6, kinder: 1, personenGesamt: 7 }, G, "kinder", 1, null],
    ["Anzahl 6", "anzahl", "6", { anzahlVorschlaege: 6 }, {}, "anzahlVorschlaege", 6, null],
    // Seit 09.12.2026 (G19): erst fragen, dann vorlegen - kein stilles 6
    ["Anzahl 7", "anzahl", "zeig mir 7", { anzahlVorschlaege: 7 }, {}, "anzahlVorschlaege", null, null],
    ["Strand 1 km", "wuensche", "bis 1 km zum Strand", { maxStrandMeter: 1000 }, {}, "maxStrand", 1, null],
    ["Strand 500 m", "wuensche", "höchstens 500 m zum Strand", { maxStrandMeter: 500 }, {}, "maxStrand", 1, /Ich nehme bis 1 km/],
    ["Strand 8 km", "wuensche", "bis 8 km zum Strand", { maxStrandMeter: 8000 }, {}, "maxStrand", null, /lasse ich den Filter weg/],
    ["Bewertung 4,5", "wuensche", "ab 4,5", { mindestbewertung: 4.5 }, {}, "mindestbewertung", 4.5, null],
    ["Bewertung 4,2", "wuensche", "ab 4,2", { mindestbewertung: 4.2 }, {}, "mindestbewertung", 4.2, null],
    ["Bewertung 4,25", "wuensche", "ab 4,25", { mindestbewertung: 4.25 }, {}, "mindestbewertung", 4.3, null],
    ["Flughafen Hamburg", "flugAb", "ab Hamburg", { flugAb: "Hamburg" }, { ...G, flug: true }, "flugAb", "Hamburg", null],
    ["Flughafen Bremen", "flugAb", "ab Bremen", { flugAb: "Bremen" }, { ...G, flug: true }, "flugAb", "Hannover", /Ab Bremen gibt es auf Voyara leider keine Flüge/],   // seit 26.12.2026 mit dem naechsten Flughafen
    ["Ziel Kreta", "ziel", "nach Kreta", { ziel: "kreta" }, G, "zielId", "kreta", null],
    ["Ziel Bali", "ziel", "nach Bali", { ziel: "bali" }, G, "zielId", null, /Bali gibt es auf Voyara leider nicht/],
  ]) {
    let r;
    try { r = await zug(thema, satz, modell, lage); } catch (e) { pruefe(`${name}: kein Absturz`, e.message, null); continue; }
    pruefe(`${name}: Wert`, r.p[feld] ?? null, soll);
    pruefe(`${name}: ${sagt ? "sagt die Grenze" : "sagt nichts dazu"}`, sagt ? sagt.test(r.gesagt) : !/höchstens|leider|nur ab|nur als|bis 6 Häuser|Filter weg/.test(r.gesagt), true);
  }

  {
    const r7 = await zug("anzahl", "zeig mir 7", { anzahlVorschlaege: 7 }, {});
    pruefe("Anzahl 7: Grenze steht als Frage an (vor der Arbeit)", JSON.stringify(r7.l.anzahlUnklar || null), JSON.stringify({ meinst: 6, gewuenscht: 7 }));
  }

  /* ---------- Preise der grossen Wohnungen ---------- */
  const w = vm.runInContext("APARTMENTS.find((a) => a.grundPlaetze)", ctx);
  const preis = (n) => vm.runInContext(`nachtpreisGruppe(APARTMENTS.find((a) => a.id === "${w.id}"), 7, { erwachsene: ${n} })`, ctx);
  pruefe("Wohnung: kleine Gruppe zahlt den Grundpreis", preis(2), vm.runInContext(`preisImMonat(APARTMENTS.find((a) => a.id === "${w.id}"), 7)`, ctx));
  pruefe("Wohnung: 8 Personen zahlen mehr als 2", preis(8) > preis(2), true);
  // Staffel (09.12.2026, Ben): Fixpreis bis 4 Personen, ab der 5. je Person ein fester Betrag
  const grund = vm.runInContext(`preisImMonat(APARTMENTS.find((a) => a.id === "${w.id}"), 7)`, ctx);
  pruefe("Staffel: 4 Personen zahlen den Fixpreis", preis(4), grund);
  pruefe("Staffel: jede weitere Person kostet gleich viel", preis(6) - preis(5), preis(5) - preis(4));
  pruefe("Staffel: Zuschlag je Person 30 % des Fixpreises (auf 5 € gerundet)", preis(5) - preis(4), Math.max(5, Math.round(grund * 0.3 / 5) * 5));
  const klein = vm.runInContext("APARTMENTS.find((a) => !a.grundPlaetze && a.maxGuests >= 6)", ctx);
  if (klein) pruefe("Staffel: gilt fuer jede Wohnung, nicht nur vergroesserte", vm.runInContext(`nachtpreisGruppe(APARTMENTS.find((a) => a.id === "${klein.id}"), 7, { erwachsene: 6 }) > nachtpreisGruppe(APARTMENTS.find((a) => a.id === "${klein.id}"), 7, { erwachsene: 4 })`, ctx), true);
  // Nicht still lockern, was die Person gesagt hat (10.12.2026)
  {
    const lock = (vp) => vm.runInContext(`(() => { const p = { mindestbewertung: 4.5, verpflegung: "halb", vonPerson: ${JSON.stringify(vp)} }; const g = Werkzeugkasten.lockernBis(p, () => []); return { g, p }; })()`, ctx);
    const selbst = lock({ mindestbewertung: true, verpflegung: true });
    pruefe("Lockern: Selbst genannte Note und Verpflegung bleiben", [selbst.g.length, selbst.p.mindestbewertung, selbst.p.verpflegung], [0, 4.5, "halb"]);
    const abgeleitet = lock({});
    pruefe("Lockern: Abgeleitetes darf weichen (Gegenprobe)", abgeleitet.g.length > 0, true);
  }
  const h = vm.runInContext("HOTELS[0]", ctx);
  pruefe("Hotel: 12 Personen bekommen genug Zimmer", vm.runInContext(`zimmerZahlFuer(HOTELS[0], { erwachsene: 12 })`, ctx) * Math.max(...h.rooms.map((r) => r.maxGuests)) >= 12, true);

  console.log(`\n${gut} richtig, ${schlecht} falsch`);
  if (schlecht) process.exitCode = 1;
})();
