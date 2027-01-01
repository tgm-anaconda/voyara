/* Voller Lauf vor dem Commit - parallel statt nacheinander (13.12.2026)
 *
 *   node agent/voll-lauf.cjs [--aus <ordner>] [--film <bilderordner>] [--p 3] [--nur szenen|abnahme|pruefen|kombi|zufall|daten]
 *
 * Tom: "Das darf doch nicht so lange dauern." Bisher liefen alles-pruefen,
 * beide Abnahmen und die 16 Szenen nacheinander (gut 80 Minuten, die
 * Szenen allein rund 70). Jetzt laufen sie gleichzeitig in getrennten,
 * unsichtbaren Browsern (hoechstens --p auf einmal). Der Agent arbeitet in
 * jedem Lauf in Echtzeit wie fuer Teilnehmende - am Tempo wird nichts
 * geaendert, nur die Laeufe warten nicht mehr aufeinander.
 *
 * Die Szenen fahren ihre einzelnen Gespraeche ebenfalls gestueckelt
 * (je Lauf in Teilen von --stueck Szenen), damit die langen Laeufe
 * (protokoll, reihenfolge, altfehler) nicht allein das Ende bestimmen.
 * Ergebnis: eine Zeile je Teil und am Ende ALLES GRUEN oder ROT. */
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const AUS = path.resolve(arg("--aus", path.join(os.tmpdir(), "voyara-lauf")));
const FILM = arg("--film", "");
/* Hoechstens 3 gleichzeitig (13.12.2026): Mit 6 lief der erste Versuch in 25 statt gut 80 Minuten, aber
   unter der Last kippten zeitabhaengige Szenen (Zugdauer, Abbrueche beim Seitenwechsel) - Fehlalarme. */
const P = +arg("--p", "3");
const STUECK = +arg("--stueck", "4");
const NUR = arg("--nur", "");
const WURZEL = path.resolve(__dirname, "..");
fs.mkdirSync(AUS, { recursive: true });
for (const f of fs.readdirSync(AUS)) if (/\.(json|txt)$/.test(f)) fs.rmSync(path.join(AUS, f));

const LAEUFE = ["kasse", "flug", "protokoll", "seitenauswahl", "spaet", "altfehler", "sammel", "reihenfolge", "haus"];
const ARME = ["schublade", "fenster"];

/* Wie viele Szenen hat ein Lauf? Gezaehlt am 13.12.2026 (Feld gesamt der Ergebnisse). Waechst ein Lauf,
   faengt ein zusaetzliches letztes Stueck den Rest auf (ein leeres Stueck meldet 0/0 und zaehlt als gruen). */
const SZENEN_ZAHL = { kasse: 72, flug: 12, protokoll: 6, seitenauswahl: 6, spaet: 18, altfehler: 29, sammel: 31, reihenfolge: 48, haus: 24 };
const szenenZahl = (n) => (SZENEN_ZAHL[n] || 1) + 1;

const auftraege = [];
if (!NUR || NUR === "pruefen") auftraege.push({ name: "alles-pruefen", cmd: ["node", ["agent/alles-pruefen.cjs"]], aus: "pruefen.txt", art: "pruefen" });
// Alle Angaben, alle Paare, alle Staende (30.12.2026)
if (!NUR || NUR === "pruefen") for (let i = 1; i <= 7; i++) auftraege.push({ name: `eingang [${i}]`, cmd: ["node", ["agent/eingang-test.cjs", `${i}/7`]], aus: `eingang_${i}.txt`, art: "liste" });
if (!NUR || NUR === "abnahme") for (const arm of ARME) {
  const env = arm === "schublade" && FILM ? { FILM, AUFKLAPPEN: "1" } : {};
  auftraege.push({ name: `abnahme ${arm}${env.FILM ? " (Film)" : ""}`, cmd: ["node", ["agent/unsichtbar.cjs", path.join(WURZEL, "agent/abnahme-lauf.js"), arm]], env, aus: `abnahme_${arm}.json`, art: "lauf" });
}
if (!NUR || NUR === "szenen") for (const arm of ARME) for (const n of LAEUFE) {
  const z = szenenZahl(n);
  for (let von = 0; von < z; von += STUECK) {
    const bis = von + STUECK >= z ? 999 : von + STUECK;   // das letzte Stueck nimmt alles mit, auch neue Szenen (30.12.2026)
    auftraege.push({ name: `${n},${arm}${z > STUECK ? ` [${von}-${bis - 1}]` : ""}`, cmd: ["node", ["agent/unsichtbar.cjs", path.join(WURZEL, `agent/${n}-lauf.js`), arm, "http://localhost:8777/", String(von), String(bis)]],
      aus: `e_${n}_${arm}_${von}.json`, art: "lauf" });
  }
}

// Verstanden-Liste auf der Seite nach jeder Aenderung (26.12.2026)
if (!NUR || NUR === "liste") for (const [ab, n, arm] of [[1, 6], [7, 6], [13, 6], [19, 6], [101, 6, "fenster"], [101, 6, "schublade"]]) auftraege.push({ name: `liste [${ab}-${ab + n - 1}]${arm ? ` ${arm}` : ""}`, cmd: ["node", ["agent/liste-lauf.cjs", String(ab), String(n), ...(arm ? [arm] : [])]], aus: `liste_${ab}${arm || ""}.txt`, art: "liste" });
/* Jede Kombination bis zur Buchung und eingebaute Buchungsfehler (24.12.2026) */
// Ganze Gespraeche: Toms Lauf vom 23.12. und 24 erfundene Personen (24.12.2026)
if (!NUR || NUR === "zufall") {
  auftraege.push({ name: "zuhoeren", cmd: ["node", ["agent/zuhoeren-lauf.cjs"]], aus: "zuhoeren.txt", art: "zufall" });
  auftraege.push({ name: "zufall toms", cmd: ["node", ["agent/zufall-lauf.cjs", "toms"]], aus: "zufall_toms.txt", art: "zufall" });
  for (let ab = 1; ab <= 24; ab += 6) auftraege.push({ name: `zufall [${ab}-${ab + 5}]`, cmd: ["node", ["agent/zufall-lauf.cjs", String(ab), "6", "--p", "1"]], aus: `zufall_${ab}.txt`, art: "zufall" });
}
// Gespeicherte Zeile gegen das, was die Person getan hat; beide Gruppen gleich (24.12.2026)
if (!NUR || NUR === "daten") {
  for (let ab = 1; ab <= 24; ab += 6) auftraege.push({ name: `daten [${ab}-${ab + 5}]`, cmd: ["node", ["agent/daten-lauf.cjs", String(ab), "6", "--p", "1"]], aus: `daten_${ab}.txt`, art: "zufall" });
  for (const nr of [41, 42]) auftraege.push({ name: `daten Klicks [${nr}]`, cmd: ["node", ["agent/daten-lauf.cjs", String(nr), "1", "--p", "1", "--klicks"]], aus: `daten_klicks_${nr}.txt`, art: "zufall" });
  for (const [nr, label] of [[41, "etikett"], [42, "etikett"], [43, "ohne"], [44, "ohne"]]) auftraege.push({ name: `daten Luecken [${nr}, ${label}]`, cmd: ["env", [`LABEL=${label}`, "node", "agent/daten-lauf.cjs", String(nr), "1", "--p", "1", "--luecken"]], aus: `daten_luecken_${nr}.txt`, art: "zufall" });
  for (const [nr, kurz] of [[41, "1"], [42, ""], [43, "1"], [44, ""]]) auftraege.push({ name: `daten andere Haeuser [${nr}]`, cmd: ["env", [`KURZ=${kurz}`, "node", "agent/daten-lauf.cjs", String(nr), "1", "--p", "1", "--andere"]], aus: `daten_andere_${nr}.txt`, art: "zufall" });
  for (const nr of [41, 42, 44]) auftraege.push({ name: `daten andere mit Pool [${nr}]`, cmd: ["node", ["agent/daten-lauf.cjs", String(nr), "1", "--p", "1", "--luecken", "--anderspool"]], aus: `daten_pool_${nr}.txt`, art: "zufall" });
  for (const nr of [41, 42, 43, 44]) auftraege.push({ name: `daten feste Noten [${nr}]`, cmd: ["node", ["agent/daten-lauf.cjs", String(nr), "1", "--p", "1", "--luecken", "--reisedaten"]], aus: `daten_noten_${nr}.txt`, art: "zufall" });
  auftraege.push({ name: "daten ohne Agent", cmd: ["node", ["agent/daten-lauf.cjs", "31", "6", "--p", "1", "--allein"]], aus: "daten_allein.txt", art: "zufall" });
  auftraege.push({ name: "beide Gruppen", cmd: ["node", ["agent/arme-lauf.cjs", "21", "4"]], aus: "arme.txt", art: "zufall" });
}
if (!NUR || NUR === "kombi") for (let von = 0; von < 40; von += 4) auftraege.push({ name: `kombi [${von}-${von + 3}]`, cmd: ["node", ["agent/kombi-lauf.cjs", "alle", `${von}-${von + 3}`, "--p", "1"]], aus: `kombi_${von}.txt`, art: "kombi" });

const bewerten = (a, text) => {
  if (a.art === "liste") { const m = text.match(/(\d+) richtig, (\d+) falsch/); return { ok: !!m && +m[1] > 0 && m[2] === "0", info: (m ? m[0] : "KEIN ERGEBNIS") + text.split("\n").filter((l) => /FEHLT:/.test(l)).map((l) => " " + l.slice(0, 300)).join(";") }; }
  if (a.art === "zufall") { const m = text.match(/(\d+) von (\d+) (Gespraechen|Gruppen|Teilnahmen|Personen) (richtig|in beiden)/); return { ok: !!m && m[1] === m[2], info: (m ? m[0] : "KEIN ERGEBNIS") + text.split("\n").filter((l) => /^FALSCH/.test(l)).map((l) => " " + l.slice(0, 300)).join(";") }; }
  if (a.art === "kombi") { const m = text.match(/(\d+) von (\d+) Wegen richtig/); return { ok: !!m && m[1] === m[2], info: (m ? m[0] : "KEIN ERGEBNIS") + text.split("\n").filter((l) => /^FALSCH/.test(l)).map((l) => " " + l.slice(0, 300)).join(";") }; }
  if (a.art === "pruefen") return { ok: /Alles gruen/.test(text), info: (text.trim().split("\n").filter((l) => !/^OK /.test(l)).slice(-4).join(" | ")).slice(0, 300) };
  let d = null; try { d = JSON.parse(text.slice(text.indexOf("{"))); } catch { /* kaputt */ }
  if (!d) return { ok: false, info: "KEIN ERGEBNIS " + text.slice(0, 200) };
  const g = d.grundsaetze || [];
  const lang = (d.zugLang || []).map((x) => { try { const j = JSON.parse(x); return `${Math.round(j.ms / 1000)}s "${j.text}"${j.rundgang ? " (Rundgang)" : ""}`; } catch { return x; } });
  const ok = d.gut === d.gesamt && !g.length;   // 0/0 = leeres Reststueck
  return { ok, info: `${d.gut}/${d.gesamt}${g.length ? " GRUNDSATZ " + g.join(" | ").slice(0, 300) : ""}${(d.schlecht || []).map((x) => " " + x.n + ": " + String((x.verstoss || []).join(" / ")).slice(0, 400)).join(";")}${lang.length ? " | lang: " + lang.join(", ") : ""}` };
};

// Nur bestimmte Teile, z. B. --teile "^(kasse|kombi)" (26.12.2026)
const TEILE = arg("--teile", "");
if (TEILE) auftraege.splice(0, auftraege.length, ...auftraege.filter((a) => new RegExp(TEILE).test(a.name)));

const start = Date.now();
let naechster = 0, laufend = 0, rot = 0;
const ergebnisse = [];
const fertig = () => {
  const min = ((Date.now() - start) / 60000).toFixed(1);
  console.log(`\n${rot ? "ROT" : "ALLES GRUEN"} - ${auftraege.length} Teile in ${min} min, Ausgaben in ${AUS}`);
  process.exit(rot ? 1 : 0);
};
const los = () => {
  while (laufend < P && naechster < auftraege.length) {
    const a = auftraege[naechster++]; laufend++;
    const t0 = Date.now(); let text = "";
    const kind = spawn(a.cmd[0], a.cmd[1], { cwd: WURZEL, env: { ...process.env, ...(a.env || {}) } });
    kind.stdout.on("data", (b) => { text += b; });
    kind.stderr.on("data", () => {});
    const wecker = setTimeout(() => kind.kill("SIGKILL"), 25 * 60000);
    kind.on("close", () => {
      clearTimeout(wecker);
      fs.writeFileSync(path.join(AUS, a.aus), text);
      const e = bewerten(a, text); if (!e.ok) rot++;
      ergebnisse.push({ a, e });
      console.log(`${e.ok ? "OK " : "ROT"} ${a.name.padEnd(30)} ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s  ${e.info}`);
      laufend--; if (naechster >= auftraege.length && laufend === 0) fertig(); else los();
    });
  }
};
console.log(`${auftraege.length} Teile, bis zu ${P} gleichzeitig`);
los();
