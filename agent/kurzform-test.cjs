/* Kurzformen und Staerke der Gaestesaetze (30.12.2026), ohne Modell und ohne Kosten.
 *   node agent/kurzform-test.cjs
 * Jeder feste Satz hat eine Kurzform oder ist als zu stark markiert; je Thema bleiben
 * genug vergleichbare Saetze; der Satz nach "Mehr erfahren" stimmt fuer jedes Paar. */
const vm = require("vm"), fs = require("fs"), B = __dirname + "/../";
const { WK, ctx } = require("./satzbank-daten.cjs").laden();
try { vm.runInContext(fs.readFileSync(B + "data/bewertungen.js", "utf8"), ctx, { filename: "bewertungen.js" }); } catch { /* schon geladen */ }
const [A, K] = vm.runInContext("[ASPEKTE, SATZ_KURZ]", ctx), satz = (s) => (typeof s === "string" ? s : s[0]);
let gut = 0, schlecht = 0; const pruefe = (n, ok) => { if (ok) gut++; else { schlecht++; console.log("FALSCH " + n); } };
const alle = new Set();
for (const a of A) for (const [art, l] of [["plus", a.plus || []], ["minus", a.minus || []]]) {
  for (const s of l.map(satz)) { alle.add(s); pruefe(`Eintrag fehlt: ${s}`, s in K);
    if (K[s]) pruefe(`Kurzform ungeeignet: ${K[s]}`, K[s].length <= 60 && !/[.„“–—]/.test(K[s]) && K[s].trim() === K[s]); }
  pruefe(`${a.id} ${art}: mindestens zwei vergleichbare Saetze`, l.filter((s) => K[satz(s)]).length >= 2);
}
pruefe("kein Eintrag ohne Satz: " + Object.keys(K).filter((s) => !alle.has(s)), Object.keys(K).every((s) => alle.has(s)));
const it = vm.runInContext("getItemById('h161')", ctx), p = { erwachsene: 2, kinder: 0, kriterien: [] };
for (const a of A) for (const l of a.plus || []) for (const m of a.minus || []) {
  const g = [{ text: satz(l), wertung: 1, thema: a.label }, { text: satz(m), wertung: -1, thema: a.label }];
  const lauf = { zitate: [], gelesenZitate: { h161: g } }, t = String(WK.hausSchema(it, p, 0, lauf) || ""), soll = K[satz(l)] && K[satz(m)];
  pruefe(`${a.id}: ${satz(l)} / ${satz(m)}`, soll ? t.includes(`Zu ${a.label} lobt ein Gast ${K[satz(l)]}, ein anderer bemängelt ${K[satz(m)]}.`) : !/lobt ein Gast/.test(t));
  pruefe("kein Rohwert", !/undefined|null|NaN/.test(t));
}
{ const lauf = { zitate: [], gelesenZitate: { h161: [{ text: satz(A[2].plus[0]), wertung: 1, thema: A[2].label }, { text: satz(A[4].minus[0]), wertung: -1, thema: A[4].label }] } };
  pruefe("Lob und Kritik aus zwei Themen", String(WK.hausSchema(it, p, 0, lauf)).includes("Zu Sauberkeit lobt ein Gast das blitzsaubere Zimmer, zu Essen bemängelt ein anderer das überschaubare Frühstück.")); }
console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
