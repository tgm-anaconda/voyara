/* Wo liest der Kern Woerter der Person? (26.12.2026)
 *   node agent/wortregel-test.cjs            prueft gegen agent/wortregeln.json
 *   node agent/wortregel-test.cjs --neu      schreibt die Zahlen neu (erst NACH dem Einordnen)
 * Tom: "Wir wollen nicht, dass der Kern sowas entscheidet ... ich moechte nicht,
 * dass sowas dann wieder durchrutscht." Jede Funktion, die Text der Person mit
 * Wortmustern liest, steht mit ihrer Zahl an Mustern und einer Einordnung im
 * Verzeichnis. Kommt eine Funktion oder ein Muster dazu, wird der Test rot. */
const fs = require("fs"), path = require("path"), W = path.join(__dirname, "..") + "/", V = path.join(__dirname, "wortregeln.json");
const heute = {};
for (const f of ["kern", "werkzeugkasten", "werkzeuge", "politik", "absicherung", "vorschlaege", "fluege", "waechter"]) {
  const z = fs.readFileSync(`${W}agent/${f}.js`, "utf8").split("\n"), fns = [];
  z.forEach((l, i) => { const m = l.match(/^ {2,4}(?:async )?([a-zA-Z_äöü]+)\s*\([^)]*\)?.*\{\s*$/) || l.match(/^ {2,4}([a-zA-Z_]+): (?:async )?(?:\([^)]*\)|\w+) =>/); if (m && !/^(if|for|while|switch|catch|function|return)$/.test(m[1])) fns.push({ n: m[1], i }); });
  fns.forEach((x, k) => {
    const body = z.slice(x.i, fns[k + 1]?.i ?? z.length).map((l) => l.replace(/\/\/.*$/, "")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    if (!/role === "user"|letztePerson|letzteNachricht|personSagt|letzteP\b/.test(body) && !/^\s*(async )?\w+\((t|text|roh|satz|frage|nachricht|eingabe|antwort)\b/.test(z[x.i])) return;
    const n = (body.match(/\/(?![\/*])(?:\\.|[^\/\n\\])+\/[gimsu]*\.test\(|\.match\(|\.matchAll\(|[A-Z_]{4,}\.test\(|\.includes\((?:w|l|n|String\(w)/g) || []).length;
    if (n) heute[`${f}:${x.n}`] = Math.max(n, heute[`${f}:${x.n}`] || 0);
  });
}
const alt = fs.existsSync(V) ? JSON.parse(fs.readFileSync(V, "utf8")) : {};
if (process.argv.includes("--neu")) { const neu = {}; for (const k of Object.keys(heute).sort()) neu[k] = { muster: heute[k], art: alt[k]?.art || "NICHT EINGEORDNET" }; fs.writeFileSync(V, JSON.stringify(neu, null, 1) + "\n"); console.log("geschrieben"); process.exit(0); }
const rot = [];
for (const [k, n] of Object.entries(heute)) { if (!alt[k]) rot.push(`NEU, nicht eingeordnet: ${k} (${n} Muster)`); else if (n > alt[k].muster) rot.push(`MEHR Wortmuster als eingeordnet: ${k} (${alt[k].muster} -> ${n})`); else if (/NICHT EINGEORDNET/.test(alt[k].art)) rot.push(`ohne Einordnung: ${k}`); }
/* Diese Woerter duerfen nirgends mehr ueber Haus, Vergleich oder Thema entscheiden */
const wk = fs.readFileSync(`${W}agent/werkzeugkasten.js`, "utf8"); for (const x of ["hausAusVorlage", "VERGLEICH_FRAGE", "VERGLEICH_PUNKT"]) if (wk.includes(x)) rot.push(`${x} ist wieder da`);
rot.forEach((x) => console.log("  " + x)); console.log(`${Object.keys(heute).length} Stellen, ${rot.length} nicht eingeordnet`); process.exit(rot.length ? 1 : 0);
