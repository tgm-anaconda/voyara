/* Der echte Endpunkt (api/agent.js) ohne OpenAI (27.12.2026).
   Die Browsertests antworten mit einem Drehbuch und umgehen damit den Server.
   Deshalb fiel nicht auf, dass er lange Gespraeche mit 413 ablehnte (Toms Lauf).
   probe(koerper) schickt eine Anfrage durch den echten Code und liefert den
   Status; OpenAI ist ersetzt, es kostet nichts und geht nichts hinaus. */
const fs = require("fs"), path = require("path");
module.exports = async function serverLaden(datei = process.env.SERVER_CODE || path.join(__dirname, "../api/agent.js")) {
  process.env.OPENAI_API_KEY ||= "nur-fuer-den-test";
  const falsch = `const fetch = async (u, o) => { globalThis.__letzteAnfrage = JSON.parse(o.body); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }], usage: {} }), text: async () => "" }; };\nconst console = { log() {}, error() {}, warn() {}, info() {} };\n`;
  const m = await import("data:text/javascript;base64," + Buffer.from(falsch + fs.readFileSync(datei, "utf8")).toString("base64"));
  return async (koerper) => { let status = 200, daten = null; const res = { setHeader() {}, status(s) { status = s; return res; }, json(d) { daten = d; return res; }, end() { return res; } };
    await m.default({ method: "POST", headers: {}, body: JSON.parse(JSON.stringify(koerper)), socket: {} }, res); return { status, daten }; };
};
