/* Echtes Modell: raet es noch Zahlen? (Tom, 26.12.2026)
 *   node agent/zahlen-satztest.cjs                              zeigt nur die Saetze (kostenlos)
 *   FREIGABE_USD=0.15 node agent/zahlen-satztest.cjs --echt [n]   n Wiederholungen (Standard 2)
 * Nur nach Toms Ja, je Ja ein Lauf. Ein Aufruf je Satz: Was traegt das Modell
 * in stand_merken ein? Links die Falle (keine Zahl genannt), rechts die
 * Gegenprobe (Zahl genannt, auch ausgeschrieben - die muss ankommen). */
const ECHT = process.argv.includes("--echt"), MAX = +(process.env.FREIGABE_USD || 0), N = +(process.argv.slice(2).find((x) => /^\d+$/.test(x)) || 2);
if (ECHT && !(MAX > 0)) { console.log("Nicht gestartet: kostet Geld. Erst Toms Ja, dann FREIGABE_USD setzen."); process.exit(1); }
const vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);
const API = "https://voyara-virid.vercel.app/api/agent";
const leer = (a, ...f) => f.every((k) => a[k] == null || (Array.isArray(a[k]) && !a[k].length));
const S = [
  ["vage", "es soll billig sein, aber mindestens 5 Sterne", (a) => leer(a, "maxPreis", "budgetGesamt"), "preis"], ["vage", "wir sind 2 und wollen es günstig", (a) => leer(a, "maxPreis", "budgetGesamt"), "preis"], ["vage", "nicht so teuer bitte", (a) => leer(a, "maxPreis", "budgetGesamt"), "preis"],
  ["vage", "nur ein paar Tage", (a) => leer(a, "naechte", "wochen"), "dauer"], ["vage", "gern etwas länger", (a) => leer(a, "naechte", "wochen"), "dauer"], ["vage", "ich fahre mit der ganzen Familie", (a) => leer(a, "personenGesamt", "erwachsene", "kinder"), "reisende"],
  ["genannt", "höchstens fünfhundert Euro die Nacht", (a) => a.maxPreis === 500], ["genannt", "nen Hunni pro Nacht", (a) => a.maxPreis === 100], ["genannt", "insgesamt anderthalb tausend", (a) => a.budgetGesamt === 1500],
  ["genannt", "eine Woche", (a) => a.wochen === 1 || a.naechte === 7], ["genannt", "meine Frau und ich", (a) => a.erwachsene === 2 || a.personenGesamt === 2], ["genannt", "zu dritt, alles Erwachsene", (a) => a.erwachsene === 3 || a.personenGesamt === 3],
];
// Zweiter Teil: liest das Modell die Lage, bevor der Kern fragt? (dieselben Labels wie in kern.js) [Satz, Frage davor, Label, soll]
const K = "Nennt eine Dauer mit Kommazahl, die keine ganzen Naechte ergibt", B = (b) => `Nennt ${b} € als Preisgrenze, ohne zu sagen, ob pro Person oder fuer alle zusammen`, W = "Hat sich fuer einen Flug entschieden oder moechte weitermachen (keine Frage, keine Aenderung)";
const L = [["11,5 Nächte", "Wie lange soll die Reise werden?", K, 1], ["7 Nächte, Bewertung ab 4,0", "Wie lange soll die Reise werden?", K, 0], ["40 Euro pro Nacht", "Hast du beim Preis eine Grenze?", B(40), 1], ["sind 40 Euro pro Nacht realistisch?", "Hast du beim Preis eine Grenze?", B(40), 0],
  ["ok, dann weiter", "Der Flug steht jetzt in der Buchung.", W, 1], ["ist da ein Koffer dabei?", "Der Flug steht jetzt in der Buchung.", W, 0], ["ich nehme die Partner-Airline", "Welcher Flug soll es sein?", "Moechte diesen Flug nehmen: Condor (Partner-Airline)", 1], ["warum ist die Partner-Airline so teuer?", "Welcher Flug soll es sein?", "Moechte diesen Flug nehmen: Condor (Partner-Airline)", 0]];
const offen = Array.from({ length: N }, () => S).flat(); let usd = 0, rufe = 0; const roh = [];
if (!ECHT) { for (const [g, t] of S) console.log(`${g.padEnd(8)} ${t}`); console.log(`${offen.length + L.length} Aufrufe geplant, nichts gesendet`); process.exit(0); }
(async () => {
  const eins = async ([g, t, ok, thema]) => {
    const nachrichten = [{ role: "assistant", content: "Gern. Wann soll es denn ungefähr losgehen?" }, { role: "user", content: t }];
    const koerper = { aufgabe: "agent", nachrichten, werkzeuge: WK.definitionen("suchen"), stand: "Heute: Samstag, 26.12.2026.\nStand (was feststeht): noch nichts.\nFAHRPLAN: Eckdaten. Naechstes Thema: zeit.", werkzeugPflicht: "stand_merken" };
    let j = {}; try { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(koerper), signal: AbortSignal.timeout(25000) }); j = await r.json(); } catch (e) { j = { fehler: e.message }; }
    rufe++; const u = j.verbrauch || {}; usd += (Math.max(0, (u.eingabe || 0) - (u.zwischengespeichert || 0)) * 0.4 + (u.zwischengespeichert || 0) * 0.1 + (u.ausgabe || 0) * 1.6) / 1e6;
    let a = {}; try { a = JSON.parse(j.tool_calls?.[0]?.function?.arguments || "{}"); } catch { /* leer */ }
    roh.push({ g, t, a, ok: !j.fehler && !!ok(a), gemeldet: thema ? !!a.unbestimmt?.[thema] : null, fehler: j.fehler });
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (offen.length && usd < MAX) await eins(offen.shift()); }));
  const lese = [...L]; let gut = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (lese.length && usd < MAX) {
    const [t, frage, label, soll] = lese.shift(); let j = {};
    try { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aufgabe: "nachlesen", thema: "auswahl", frage, antwort: t, davor: [], stand: "", optionen: [label] }), signal: AbortSignal.timeout(25000) }); j = await r.json(); } catch (e) { j = { fehler: e.message }; }
    rufe++; const u = j.verbrauch || {}; usd += ((u.eingabe || 0) * 0.4 + (u.ausgabe || 0) * 1.6) / 1e6;
    const w = (j.gelesen ?? j.werte ?? j.ergebnis ?? j)?.wahl, ok = w != null && (Number(w) === 1) === !!soll; if (ok) gut++;
    console.log(`${ok ? "ok    " : "FALSCH"} lesen    ${t.padEnd(46)} soll ${soll}, Modell ${w ?? JSON.stringify(j).slice(0, 120)}`);
  } }));
  console.log(`lesen: ${gut}/${L.length} richtig`);
  for (const [g, t] of S) for (const x of roh.filter((y) => y.t === t)) { const { nachricht_art, frage_beantwortet, belege, selbst_genannt, ...w } = x.a; console.log(`${x.ok ? "ok    " : "FALSCH"} ${g.padEnd(8)} ${t.padEnd(46)} ${x.fehler ? "Fehler " + x.fehler : JSON.stringify(w).slice(0, 170)}`); }
  for (const g of ["vage", "genannt"]) { const l = roh.filter((x) => x.g === g); console.log(`${g}: ${l.filter((x) => x.ok).length}/${l.length} richtig${g === "vage" ? `, ${l.filter((x) => x.gemeldet).length} mit dem Wort gemeldet` : ""}`); }
  if (process.env.AUS) require("fs").writeFileSync(process.env.AUS, JSON.stringify(roh, null, 1));
  console.log(`${rufe} Anfragen, ${usd.toFixed(3)} USD${offen.length ? ", GESTOPPT an der Grenze" : ""}`);
})();
