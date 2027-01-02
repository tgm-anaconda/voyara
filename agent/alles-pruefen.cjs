/* Alles pruefen (25.11.2026) - ein Befehl vor jedem Commit.
 *
 *   node agent/alles-pruefen.cjs           alle kostenlosen Suiten
 *   node agent/alles-pruefen.cjs --seite   dazu Browserlaeufe ohne Fenster
 *                                          (lokaler Server auf 8777 noetig)
 *
 * Ben (25.11.): "Dann wird das, was wir behoben haben, wieder kaputt gemacht."
 * Deshalb zaehlt eine Aenderung erst, wenn hier nichts rot ist - auch die
 * gespeicherten Antworten des echten Modells (modellbank). */
const { execFileSync, execFile } = require("child_process"), path = require("path");
// Browserlaeufe brauchen laenger (Reihenfolge: 48 Szenen, ueber 10 Minuten) - dort 30 Minuten
const lauf = (datei, ...args) => { try { return { aus: execFileSync("node", [path.join(__dirname, datei), ...args], { encoding: "utf8", maxBuffer: 6e7, timeout: datei === "unsichtbar.cjs" ? 1800000 : 580000 }), code: 0 }; } catch (e) { return { aus: String(e.stdout || "") + String(e.stderr || ""), code: e.status || 1 }; } };
const zahl = (re) => (t) => { const m = t.match(re); return m ? m.slice(1).map(Number) : null; };
const voll = (t, re) => [...t.matchAll(re)].length > 0 && [...t.matchAll(re)].every((m) => m[1] === m[2]);
const SUITEN = [
  ["Modellbank (echte Antworten)", "modellbank-test.cjs", (r) => r.code === 0, /GESAMT .*/],
  ["Chips und Schreibweisen", "chip-test.cjs", (r) => voll(r.aus, /(\d+)\/(\d+)/g), /Chip allein.*/],
  ["Kern-Haertetest", "kernhaerte-test.cjs", (r) => r.code === 0 && voll(r.aus, /(\d+)\/(\d+)/g), /frage \d.*/],
  ["Annahme (Modell richtig)", "annahme-test.cjs", (r) => { const z = zahl(/GESAMT (\d+)\/(\d+)/)(r.aus); return !!z && z[0] >= 1353; }, /GESAMT .*/],
  ["Muster", "muster-test.cjs", (r) => r.code === 0, /^\d+\/\d+/m],
  ["Luecken", "luecken-test.cjs", (r) => voll(r.aus, /^(\d+)\/(\d+)/gm), /^\d+\/\d+/m],
  ["Satzbank", "satzbank-test.cjs", (r) => /GESAMT\s+96\s+\d+\s+96\s+\+0\s+96\s+9\/9/.test(r.aus) && /16\/16/.test(r.aus), /GESAMT.*/],
  ["Fehler aus echten Laeufen", "echtfehler-test.cjs", (r) => r.code === 0, /\d+\/\d+ Saetze.*/],
  ["Nichts still verlieren", "nichts-verlieren-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Wortlaut Live-Anzeige und Bericht", "berichtstexte-test.cjs", (r) => r.code === 0, /\d+ richtig.*/],
  ["Lange Gespraeche und Server", "laenge-test.cjs", (r) => r.code === 0, /\d+ richtig.*/],
  ["Kern erinnert, Modell entscheidet", "erinnerung-test.cjs", (r) => r.code === 0, /\d+ richtig.*/],
  ["Eingrenzen, Flugwunsch, Textbedenken", "eingrenzen-test.cjs", (r) => r.code === 0, /\d+ richtig.*/],
  ["Unsaubere Modellantworten", "livelauf-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Toms Lauf mit v605", "lauf605-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Kurzformen der Gaestesaetze", "kurzform-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Toms Lauf mit v607", "lauf607-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Toms Lauf mit v608", "lauf608-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Zwei Temperaturgrenzen 1", "grad-test.cjs 0/4", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Zwei Temperaturgrenzen 2", "grad-test.cjs 1/4", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Zwei Temperaturgrenzen 3", "grad-test.cjs 2/4", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Zwei Temperaturgrenzen 4", "grad-test.cjs 3/4", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Breiter Test 1", "breit-test.cjs 1 1500", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Breiter Test 2", "breit-test.cjs 2 1500", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Breiter Test 3", "breit-test.cjs 3 1500", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Breiter Test 4", "breit-test.cjs 4 1500", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Einordnung der Kontrolle", "einordnung-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Nachricht ohne Wunsch 1", "ohnewunsch-test.cjs 0", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Nachricht ohne Wunsch 2", "ohnewunsch-test.cjs 1", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Nachricht ohne Wunsch 3", "ohnewunsch-test.cjs 2", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Nachricht ohne Wunsch 4", "ohnewunsch-test.cjs 3", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Kontrolllesung, echte Antworten", "kontrolle-echt-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Kontrolllesung", "kontrolle-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Jede Frage mal jeder Fehler", "lauf612-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Toms Lauf mit v610", "lauf610-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Nichts geht still verloren", "verlust-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  // Jedes Feld in jedem Stand: nichts verloren, nichts unnoetig gefragt, nichts anderes geaendert (30.12.2026)
  ...[1, 2, 3, 4].map((i) => [`Jede Angabe kommt an (${i} von 4)`, `eingang-test.cjs ${i}/4 --kurz`, (r) => r.code === 0, /\d+ richtig, \d+ falsch/]),
  ["Mehrere Angaben auf einmal", "mehrfach-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Aktionen dazu, weg, ersetzen", "aktionen-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Welches Haus, welches Thema", "hausfrage-test.cjs", (r) => r.code === 0, /\d+ richtig.*/],
  ["Wortregeln des Kerns", "wortregel-test.cjs", (r) => r.code === 0, /\d+ Stellen.*/],
  ["Feste Teilnoten, neue Haeuser", "teilnoten-test.cjs", (r) => r.code === 0, /\d+ richtig, \d+ falsch/],
  ["Klickpaket, jede Spalte", "klick-test.cjs", (r) => r.code === 0, /\d+ richtig.*/],
  ...["durchgang", "anzeige", "liste", "befunde", "katalog", "regionsfilter", "tracking", "zweimalzwei", "auswahlregel", "regeln", "leser", "ablehnung", "leser-stress", "fehler", "grenzen", "waechter", "ben0612", "auswahl", "durchlauf4", "durchlauf5", "durchlauf6", "regelprobe", "dauer", "messung"].map((n) => [n, `${n}-test.cjs`, (r) => { const z = zahl(/(\d+) richtig, (\d+) falsch/)(r.aus) || (/(\d+) richtig/.test(r.aus) ? [1, 0] : null); return !!z && z[1] === 0; }, /\d+ richtig.*/]),
];
let rot = 0;
/* Vier Suiten zugleich (24.12.2026): Jede laeuft in ihrem eigenen Prozess und
   haengt von keiner anderen ab; die Ausgabe bleibt in fester Reihenfolge. */
const laufParallel = (datei) => new Promise((f) => execFile("node", [path.join(__dirname, datei.split(" ")[0]), ...datei.split(" ").slice(1)], { encoding: "utf8", maxBuffer: 6e7, timeout: 580000 },
  (e, aus, err) => f(e ? { aus: String(aus || "") + String(err || ""), code: e.code || 1 } : { aus, code: 0 })));
(async () => {
const ergebnis = []; let naechste = 0;
await Promise.all([1, 2, 3, 4].map(async () => { while (naechste < SUITEN.length) { const i = naechste++; ergebnis[i] = await laufParallel(SUITEN[i][1]); } }));
SUITEN.forEach(([name, , gut, zeile], i) => {
  const r = ergebnis[i], ok = gut(r); if (!ok) rot++;
  console.log(`${ok ? "OK  " : "ROT "} ${name.padEnd(30)} ${(r.aus.match(zeile) || ["keine Zahl"])[0].slice(0, 110)}`);
});
/* --seite: alle Browserlaeufe beider Gruppen (06.12.2026). Rot ist ein Lauf,
   wenn eine Szene scheitert ODER der Waechter einen Grundsatz verletzt sieht
   (waechter.js) - egal in welcher Szene. Dazu die Zugdauern ueber 30 s. */
const LAEUFE = ["protokoll", "seitenauswahl", "kasse", "flug", "altfehler", "sammel", "reihenfolge", "spaet"];
if (process.argv.includes("--seite")) for (const arm of ["schublade", "fenster"]) for (const name of LAEUFE) {
  const r = lauf("unsichtbar.cjs", path.join(__dirname, name + "-lauf.js"), arm); let d = null; try { d = JSON.parse(r.aus); } catch { d = null; }
  const g = d?.grundsaetze || [];
  const ok = d && d.gut === d.gesamt && !g.length; if (!ok) rot++;
  console.log(`${ok ? "OK  " : "ROT "} ${(name + ", " + arm).padEnd(30)} ${d ? `${d.gut}/${d.gesamt}${g.length ? ` GRUNDSATZ ${g.join(" | ").slice(0, 300)}` : ""}${(d.zugLang || []).length ? ` (${d.zugLang.length} Zuege ueber 30 s)` : ""} ${d.schlecht.map((x) => x.n + ": " + x.verstoss[0]).join("; ")}` : r.aus.slice(0, 120)}`);
}
console.log(rot ? `\n${rot} ROT - nicht committen` : "\nAlles gruen");
process.exitCode = rot ? 1 : 0;
})();
