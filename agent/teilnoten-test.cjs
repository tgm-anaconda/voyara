/* Feste Teilnoten (27.12.2026, Tom): node agent/teilnoten-test.cjs
 * Einmal gezeigt, aendert sich keine Note mehr; neue Haeuser richten sich danach. Ohne Modell, ohne Browser. */
const vm = require("vm"), fs = require("fs");
const { laden } = require("./satzbank-daten.cjs");
const { WK, ctx } = laden();
const Q = "/Users/tom-gabrielmielicki/Desktop/Bachelor Arbeit/Website/" + (process.env.VOYARA_QUELLE || "");
vm.runInContext(`var AgentPanel = new Proxy({}, { get: () => () => null }); var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) });
var sessionStorage = (() => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; })();`, ctx);
const hat = (n) => vm.runInContext(`typeof ${n} !== "undefined"`, ctx);
if (!hat("aspektbilanzRechnen")) vm.runInContext(fs.readFileSync(Q + "data/bewertungen.js", "utf8"), ctx);
if (!hat("Teilnoten")) vm.runInContext(fs.readFileSync(Q + "data/teilnoten.js", "utf8"), ctx);
const g = (n) => vm.runInContext(n, ctx);
const TN = g("Teilnoten"), Pol = g("Politik"), ZIELE = g("ZIELE"), saison = g("saisonPassung"), bilanz = g("aspektbilanz"), haus = g("getItemById");
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else if (++schlecht <= 12) console.log(`  FEHLT: ${n}\n    ist  ${JSON.stringify(ist)}\n    soll ${JSON.stringify(soll)}`); };
const leeren = () => { TN.aktiv = null; vm.runInContext("sessionStorage.removeItem('voyara_teilnoten')", ctx); };
const note = (id, a) => { const e = bilanz(haus(id)).find((x) => x.id === a); return e ? Math.round(e.anteilPositiv * 100) / 10 : null; };
const r1 = (x) => Math.round(x * 10) / 10;
// Die Rechnung bis v598, fuer die erste Auswahl
const alt = (ids, partnerId, wunsch) => {
  const items = ids.map(haus), roh = new Map(items.map((it) => [it.id, TN.roh(it)]));
  const gem = Object.keys(roh.get(ids[0])).filter((a) => items.every((it) => roh.get(it.id)[a] != null));
  const streu = (id, a) => { let h = 0; for (const c of `${id}|${a}`) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 2 === 0 ? 0 : -0.1; };
  const E = new Map(items.map((it) => [it.id, TN.erwaehnt(it)])), erw = (a) => items.reduce((s, it) => s + (E.get(it.id)[a] || 0), 0);
  const nach = (l) => l.sort((x, y) => erw(y) - erw(x) || x.localeCompare(y));
  let tr = wunsch.filter((a) => gem.includes(a)); if (!tr.length) tr = nach([...gem]).slice(0, 2);
  const rest = nach(gem.filter((a) => !tr.includes(a))), andere = ids.filter((id) => id !== partnerId), vorn = {};
  rest.forEach((a, i) => { if (i < andere.length) vorn[a] = andere[i]; });
  const z = {}; for (const id of ids) z[id] = {};
  for (const a of gem) { const b = Math.min(9.7, Math.max(5, r1(items.reduce((s, it) => s + roh.get(it.id)[a], 0) / items.length)));
    for (const id of ids) z[id][a] = r1(id === partnerId && tr.includes(a) ? b + 0.1 : vorn[a] === id ? b + 0.1 : b + streu(id, a)); }
  return z;
};
const T = (p) => { const l = WK.katalogTreffer(p, WK.filterAusStand(p)), b = Pol.bewerten(l.map((h) => ({ id: h.id, preis: WK.preis(h, p.monat, p) })), { kriterien: p.kriterien || [], budget: null }), r = new Map(b.map((k, i) => [k.id, i])); return [...l].sort((x, y) => r.get(x.id) - r.get(y.id)); };
const W = (l) => l.map((id) => ({ id, gewicht: 1 })), pf = (ids) => (ids.length ? { id: ids[0] } : null);
const spanne = (hs, p) => { const x = hs.map((h) => WK.reisepreis(h, p).gesamt).sort((a, b) => a - b); return x[x.length - 1] / x[0] - 1; };
const stat = { sets: 0, vorher: 0, nachher: 0, getauscht: 0, s0: 0, s1: 0, smax: 0, partnerWeg: 0, vorn: 0, vornMoeglich: 0 };
const jeder = process.argv.includes("--alle") ? 1 : 5;
let nr = 0;
for (const typ of ["hotel", "apartment"]) for (const z of ZIELE) for (let m = 1; m <= 12; m += 3) for (const [k1, k2] of [[["essen"], ["lage"]], [[], ["sauberkeit"]], [["lage", "service"], []]]) {
  if (saison(z, m) < 0.5 || nr++ % jeder) continue;
  leeren();
  const p = { typ, zielId: z.id, monat: m, naechte: 7, erwachsene: 2, kinder: 0, kinderAlter: [], kriterien: W(k1) };
  const wunsch = (q, h) => q.kriterien.map((k) => Pol.kriterium(k.id)?.aspekt).filter(Boolean).map((a) => WK.aspektFuerHaus(h, a) || a);
  const l1 = T(p), x1 = WK.partnerUndSet(l1, p, 3, { partnerFuer: pf });
  if (!x1 || x1.set.haeuser.length < 3) continue;
  const ids1 = x1.set.haeuser.map((h) => h.id), w1 = wunsch(p, haus(x1.partner.id));
  pruefe("Vor der Auswahl keine Zahl", bilanz(haus(ids1[0])).some((b) => b.konstruiert), false);
  TN.angleichen(ids1, x1.partner.id, w1);
  pruefe(`Erste Auswahl wie bisher ${ids1}`, JSON.parse(JSON.stringify(TN.laden().ziel)), alt(ids1, x1.partner.id, w1));
  TN.festhalten(ids1);
  const gezeigt = JSON.parse(JSON.stringify(TN.laden().fest)), basis = { ...TN.laden().basis };
  pruefe("Rangfolge rechnet mit den eigentlichen Noten", T(p).map((h) => h.id).join() === l1.map((h) => h.id).join());
  for (const [n, q, weg, fest] of [["andere", p, true, null], ["Wunsch", { ...p, kriterien: W(k2) }, false, x1.partner.id], ["andere+Wunsch", { ...p, kriterien: W(k2) }, true, null]]) {
    TN.aktiv = null;   // wie nach dem Neuladen
    const vor = vm.runInContext("sessionStorage.getItem('voyara_teilnoten')", ctx);
    const l2 = T(q).filter((h) => !weg || !ids1.includes(h.id)); if (l2.length < 3) continue;
    const roh = WK.partnerUndSet(l2, q, 3, { fest, partnerFuer: pf }); if (!roh) continue;
    pruefe("Das empfohlene Haus liegt im Set", roh.set.haeuser.some((h) => h.id === roh.partner.id));
    const neu = WK.naehereHaeuser(roh, l2, q), hs = neu.set.haeuser, pid = neu.partner.id;
    const ab = (s) => { const th = WK.kartenThemen(s, q); return Math.max(0, ...s.filter((h) => h.id !== pid && !gezeigt[h.id]).flatMap((h) => th.map((a) => (basis[a] == null ? 0 : Math.abs(TN.roh(h)[a] - basis[a]))))); };
    stat.sets++; if (ab(roh.set.haeuser) > 3) stat.vorher++; if (ab(hs) > 3) stat.nachher++;
    if (hs.some((h) => !roh.set.haeuser.includes(h))) stat.getauscht++;
    stat.s0 += spanne(roh.set.haeuser, q); stat.s1 += spanne(hs, q); stat.smax = Math.max(stat.smax, spanne(hs, q));
    pruefe("Tausch macht die Abweichung nie groesser", ab(hs) <= ab(roh.set.haeuser) + 1e-9);
    pruefe("Preise bleiben nah", spanne(hs, q) <= 0.1051);
    pruefe("Gleich viele Haeuser, empfohlenes bleibt", [hs.length, hs.some((h) => h.id === pid)], [roh.set.haeuser.length, true]);
    const ids2 = hs.map((h) => h.id), w2 = wunsch(q, haus(pid)); TN.angleichen(ids2, pid, w2); TN.festhalten(ids2);
    for (const id of ids1) for (const a of Object.keys(gezeigt[id])) pruefe(`${n}: ${id} ${a} bleibt`, note(id, a), gezeigt[id][a]);
    const F = TN.laden().fest, tr = TN.laden().info.tragend.split(",").filter(Boolean), beide = [...new Set([...ids1, ...ids2])];
    for (const a of new Set(beide.flatMap((id) => Object.keys(F[id])))) { const v = beide.map((id) => F[id][a]).filter((x) => x != null); pruefe(`${n}: Spanne ${a} hoechstens 0,2`, r1(Math.max(...v) - Math.min(...v)) <= 0.2); }
    for (const id of ids2) if (id !== pid && !gezeigt[id]) {
      for (const a of tr) pruefe(`${n}: ${id} bei ${a} nicht ueber dem empfohlenen`, F[id][a] <= F[pid][a]);
      stat.vornMoeglich++; if (Object.keys(F[id]).some((a) => !tr.includes(a) && F[id][a] > F[pid][a])) stat.vorn++;
    }
    TN.aktiv = null; vm.runInContext("sessionStorage", ctx).setItem("voyara_teilnoten", vor);
  }
}
pruefe("Genug Auswahlen geprueft", stat.sets > 60);
pruefe("Jedes neue andere Haus liegt irgendwo vorn", stat.vorn, stat.vornMoeglich);
leeren();
{ // Was der Agent nennt
  const h = haus("h03"), zahl = () => WK.themenJeHaus(["h03"], ["essen"])[0].themen[0].teilnoteVon10 ?? null;
  pruefe("Vor der Auswahl: keine Zahl, aber Stimmen", [zahl(), WK.themenJeHaus(["h03"], ["essen"])[0].themen[0].stimmen.length > 0], [null, true]);
  TN.angleichen(["h03", "h14", "h24"], "h03", ["lage"]); TN.festhalten(["h03", "h14", "h24"]); const eins = zahl();
  TN.angleichen(["h10", "h20"], "h10", ["lage"]); TN.festhalten(["h10", "h20"]);
  pruefe("Haus fehlt in der zweiten Auswahl, Note bleibt", [eins > 0, zahl()], [true, eins]);
  pruefe("Nur zusammengestellt, nicht gezeigt: zaehlt nicht", (() => { leeren(); TN.angleichen(["h10", "h20"], "h10", []); TN.angleichen(["h03", "h14", "h24"], "h03", ["lage"]); return zahl(); })(), eins);
  leeren(); pruefe("Neue Sitzung: nichts uebernommen", zahl(), null);
  pruefe("Gesamtnote unveraendert", h.rating, 4.9);
}
{ // Neuer Wunsch: neue Haeuser. Andere Reisedaten: dieselben (28.12.2026)
  let neuerWunsch = 0, alleNeu = 0, daten = 0, geblieben = 0, n = 0;
  for (const typ of ["hotel", "apartment"]) for (const z of ZIELE) for (const m of [3, 6, 9]) {
    if (saison(z, m) < 0.5 || n++ % 2) continue; leeren();
    const p = { typ, zielId: z.id, monat: m, naechte: 7, erwachsene: 2, kinder: 0, kinderAlter: [], kriterien: W(["essen"]) };
    const l1 = T(p), x = WK.partnerUndSet(l1, p, 3, { partnerFuer: pf }); if (!x || x.anzahl < 3) continue;
    const ids = x.set.haeuser.map((h) => h.id);
    const K = (q, mehr = {}) => ({ notieren() {}, lauf: { profil: q, letzteVorlage: ids, auswahlen: [{ ids }], partnerId: x.partner.id, gezeigtWunsch: WK.wunschSchluessel(p), ...mehr } });
    const q = { ...p, kriterien: W(["lage"]) }, l2 = T(q), o = WK.ohneGezeigte(K(q), l2, 3, pf); neuerWunsch++;
    if (!o.some((h) => ids.includes(h.id))) alleNeu++;
    else pruefe("Alte nur, wenn neue kein volles Set ergeben", (WK.partnerUndSet(l2.filter((h) => !ids.includes(h.id)), q, 3, { partnerFuer: pf })?.anzahl || 0) < 3);
    pruefe("Neuer Wunsch: nichts behalten", WK.gezeigteBehalten(K(q), l2, 3), null);
    pruefe("Ausdruecklich erlaubt: alte duerfen dabei sein", WK.ohneGezeigte(K(q, { gezeigteOk: true }), l2, 3, pf).length, l2.length);
    for (const d of [{ naechte: 10 }, { erwachsene: 3 }, { flug: true }]) {
      const r = { ...p, ...d }, l3 = T(r), b = WK.gezeigteBehalten(K(r), l3, 3); daten++;
      pruefe("Reisedaten: nichts ausgeschlossen", WK.ohneGezeigte(K(r), l3, 3, pf).length, l3.length);
      if (b) { geblieben++; pruefe("Dieselben Haeuser", b.set.haeuser.map((h) => h.id).sort(), [...ids].sort()); pruefe("Weiter vergleichbar", b.set.spanne <= 0.1051); }
      else pruefe("Nicht behalten nur mit Grund", !ids.every((id) => l3.some((h) => h.id === id)) || spanne(ids.map(haus), r) > 0.105);
    }
  }
  pruefe("Genug Faelle", neuerWunsch > 15);
  console.log(`neuer Wunsch: ${alleNeu} von ${neuerWunsch} nur neue Haeuser | andere Reisedaten: ${geblieben} von ${daten} dieselben`);
}
console.log(`${gut} richtig, ${schlecht} falsch | zweite Auswahlen ${stat.sets}, getauscht ${stat.getauscht}, ueber 3 Punkte ${stat.vorher} -> ${stat.nachher}, Preisspanne im Mittel ${(100 * stat.s0 / stat.sets).toFixed(1)} -> ${(100 * stat.s1 / stat.sets).toFixed(1)} %, hoechstens ${(100 * stat.smax).toFixed(1)} %`);
process.exit(schlecht ? 1 : 0);
