/* Lange Gespraeche duerfen den Agenten nie stumm machen (27.12.2026)
 *   node agent/laenge-test.cjs
 * Schickt Gespraeche jeder Laenge, wie der Kern sie kuerzt, durch den echten
 * Server-Code (api/agent.js, OpenAI ersetzt) und prueft das Sicherheitsnetz im
 * Browser-Teil (modell.js). Offline, keine Kosten. */
const fs = require("fs"), path = require("path"), vm = require("vm"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
let gut = 0, schlecht = 0; const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const HAEUSER = { profil: {}, letzteVorlage: ["h12", "h13", "h19"], kartenReihenfolge: ["h12", "h13", "h19"], gespraech: [], protokoll: [] };
const reden = (zuege, satz, tool) => Array.from({ length: zuege }, (_, i) => [{ role: "user", content: "u".repeat(satz) }, { role: "assistant", content: null, tool_calls: [{ id: `c${i}`, type: "function", function: { name: "stand_merken", arguments: '{"monat":5}' } }] }, { role: "tool", tool_call_id: `c${i}`, content: "t".repeat(tool) }, { role: "assistant", content: "a".repeat(satz * 2) }]).flat().concat({ role: "user", content: "Und das zweite?" });
(async () => {
  const server = await require("./server-probe.cjs")();
  const paare = (l) => l.every((n, i) => n.role !== "tool" || (l[i - 1]?.tool_calls || []).some((c) => c.id === n.tool_call_id));
  for (const stufe of ["suchen", "vorbereiten", "buchen"]) for (const lf of [null, HAEUSER]) { const werkzeuge = WK.definitionen(stufe, lf);
    pruefe(`Werkzeugliste ${stufe} hat Luft (unter 90.000)`, JSON.stringify(werkzeuge).length < 90000);
    for (const [z, s, t] of [[1, 20, 100], [5, 100, 3000], [10, 300, 8000], [30, 200, 9000], [80, 400, 9000], [15, 20000, 9000], [3, 60000, 60000], [60, 50, 300]]) {
      KN.lauf = { gespraech: reden(z, s, t), protokoll: [], profil: {} }; const nachrichten = KN.gespraechFuerModell.call(new Proxy({}, { get: (o, k) => (k === "lauf" ? KN.lauf : k === "notieren" || k === "sichern" ? () => {} : KN[k]) }));
      const r = await server({ aufgabe: "agent", nachrichten, werkzeuge, stand: "s".repeat(9000), werkzeugPflicht: "stand_merken" });
      pruefe(`${stufe}, ${z} Zuege zu ${s}/${t} Zeichen`, [r.status, nachrichten.at(-1).content, paare(nachrichten)], [200, "Und das zweite?", true]); } }
  // Sicherheitsnetz: Der Server lehnt doch einmal ab
  vm.runInContext(fs.readFileSync(path.join(__dirname, "modell.js"), "utf8") + "\nthis.MO = Modell;", ctx); const M = ctx.MO;
  let gesendet = []; const antworten = (f) => { gesendet = []; ctx.fetch = async (u, o) => { const k = JSON.parse(o.body), s = f(k, gesendet.length); gesendet.push(k); return { ok: s === 200, status: s, json: async () => ({ ok: true, text: "da", tool_calls: [] }) }; }; M.fehler = 0; M.aus = false; };
  const lang = reden(20, 300, 2000);
  antworten((k) => (JSON.stringify(k.nachrichten).length > 9000 ? 413 : 200)); let r = await M.agent(lang, [], "s", false);
  pruefe("413: ein zweiter, kurzer Versuch gelingt", [r?.text, gesendet.length, M.fehler, paare(gesendet[1].nachrichten), gesendet[1].nachrichten[0].role, gesendet[1].nachrichten.at(-1).content], ["da", 2, 0, true, "user", "Und das zweite?"]);
  antworten(() => 200); r = await M.agent(lang, [], "s", false); pruefe("Normalfall: ein Aufruf, ungekuerzt", [r?.text, gesendet.length, gesendet[0].nachrichten.length], ["da", 1, lang.length]);
  // Einfuegen im Chat bei der freien Aufgabe (keine Vorgaben)
  pruefe("Einfuegen ohne Vorgaben bricht nicht ab", /\.\.\.\(a\.vorgaben \|\| \[\]\)/.test(fs.readFileSync(path.join(__dirname, "studie.js"), "utf8")));
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
