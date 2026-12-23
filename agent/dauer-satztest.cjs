/* Echtes Modell: meldet es Wochen als Wochen? (23.12.2026)
 *   FREIGABE_USD=0.20 node agent/dauer-satztest.cjs [n]     n Wiederholungen je Satz (Standard 2)
 * Erste Lesung: Einzelabfragen an die Live-Schnittstelle mit dem Formular aus
 * diesem Ordner. ACHTUNG: rund 0,06 USD je Durchgang, vorher Guthaben pruefen
 * (am 23.12.2026 war es nach vielen Messungen aufgebraucht). Mit ZWEIT=1 zusaetzlich die zweite Lesung (erst sinnvoll, wenn
 * api/agent.js hochgeladen ist). Legt keine Testzeile an. */
// Bremse (23.12.2026, Tom): kostet echtes Guthaben. Nur nach Toms ausdruecklichem Ja, je Ja ein Lauf.
const MAX_USD = +(process.env.FREIGABE_USD || 0);
if (!(MAX_USD > 0)) { console.log("Nicht gestartet: Dieser Test ruft das echte Modell auf und kostet Geld. Erst Toms Ja holen, dann FREIGABE_USD=<Hoechstbetrag> setzen."); process.exit(1); }
const vm = require("vm");
const { laden } = require("./satzbank-daten.cjs");
const { WK, KN, ctx } = laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null });", ctx);
const URL_API = "https://voyara-virid.vercel.app/api/agent", N = +(process.argv[2] || 2);
const F = "Wie lange soll die Reise werden?", H = [10, 11];
// [Nachricht, Soll (Zahl oder zwei Zahlen = Rueckfrage), Stand vorher]
const S = [["1, 5wochen", H], ["1,5wochen", H], ["1.5 wochen", H], ["1, 5 wochen", H], ["eine und eine halbe woche", H], ["anderthalb Wochen", H], ["eineinhalb wochen", H], ["1 1/2 Wochen", H], ["ne woche und ne halbe", H],
  ["zweieinhalb wochen", [17, 18]], ["eine Woche", 7], ["ne woche halt", 7], ["zwei wochen", 14], ["2 wochen", 14], ["14 tage", 14], ["zehn Tage", 10], ["9", 9], ["9 nächte", 9], ["ein langes wochenende", [3, 4]],
  ["eine woche und drei tage", 10], ["zwei wochen minus zwei tage", 12], ["eine woche ist zu kurz, lieber zehn tage", 10], ["nicht länger als eine woche", 7],
  ["mach eine woche länger", 17, 10], ["doch lieber zwei wochen", 14, 10], ["zwei nächte mehr", 12, 10], ["eine woche weniger", 7, 14],  ["eine woche mehr", 17, 10], ["können wir eine woche dranhängen", 17, 10], ["zwei tage kürzer", 8, 10], ["doppelt so lang", 20, 10], ["lieber 1,5 wochen", H, 7], ["im juli für zwei wochen nach kreta", 14]];
const post = async (b) => { for (let v = 0; v < 2; v++) { try { const r = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b), signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); } catch { /* noch einmal */ } } return null; };
async function ein([du, soll, vor]) {
  const p = { monat: 3, vonPerson: { monat: true }, ...(vor ? { naechte: vor, erwachsene: 2, kinder: 0 } : {}) };
  if (vor) Object.assign(p.vonPerson, { naechte: true, erwachsene: true, kinder: true });
  const frage = vor ? "Möchtest du einen Flug dazu?" : F, thema = vor ? "flug" : "dauer";
  KN.lauf = { profil: p, protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [], runde: 1, zugSeit: 77, gefragt: thema, zuletztGefragt: thema, gespraech: [{ role: "assistant", content: frage }, { role: "user", content: du }] };
  let stand; try { stand = KN.standFuerModell(); } catch { stand = "Stand: " + JSON.stringify(p); }
  const [j, z] = await Promise.all([post({ aufgabe: "agent", nachrichten: KN.lauf.gespraech, werkzeuge: WK.definitionen("suchen"), stand, werkzeugPflicht: "stand_merken" }),
    process.env.ZWEIT ? post({ aufgabe: "nachlesen", thema: "dauer", frage, antwort: du, davor: [], stand: vor ? `${vor} Nächte` : "" }) : null]);
  // Aelterer Stand (VOYARA_QUELLE): dort meldete das Modell die Naechte selbst
  const werte = (x) => { if (!WK.dauerAusAngabe) return x?.naechte ?? null; const r = WK.dauerAusAngabe(x || {}, { text: du, frage, stand: vor || null }); return r ? r.naechte ?? r.halb ?? `streit ${r.streit}` : null; };
  const passt = (x) => JSON.stringify(x) === JSON.stringify(soll) || (du.includes("langes") && soll.includes(x)) || (!WK.dauerAusAngabe && Array.isArray(soll) && soll.includes(x));
  let a = null; try { a = JSON.parse(j.tool_calls[0].function.arguments); } catch { a = null; }
  const e = werte(a), zw = z ? werte(z.gelesen) : undefined;
  return { du, soll, a: a && { n: a.naechte, w: a.wochen, art: a.nachricht_art }, e, ok: passt(e), ...(process.env.ZWEIT ? { z: z?.gelesen, zw, zok: passt(zw) } : {}), v: j?.verbrauch };
}
const kosten = (erg) => erg.reduce((s, r) => s + (r.v ? ((r.v.eingabe - (r.v.zwischengespeichert || 0)) * 0.4 + (r.v.zwischengespeichert || 0) * 0.1 + r.v.ausgabe * 1.6) / 1e6 : 0), 0);
(async () => {
  const L = Array.from({ length: N }, () => S).flat(), erg = [];
  let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < L.length && kosten(erg) < MAX_USD * 0.9) erg.push(await ein(L[i++])); }));
  for (const r of erg.filter((r) => !r.ok || r.zok === false)) console.log(JSON.stringify({ ...r, v: undefined }));
  const k = kosten(erg);
  if (process.env.AUS) require("fs").writeFileSync(process.env.AUS, JSON.stringify(erg, null, 1));
  console.log(`Erste Lesung ${erg.filter((r) => r.ok).length}/${erg.length}${process.env.ZWEIT ? `, zweite ${erg.filter((r) => r.zok).length}/${erg.length}` : ""}; ohne Antwort ${erg.filter((r) => !r.a).length}; Kosten ca. ${k.toFixed(3)} USD`);
})();
