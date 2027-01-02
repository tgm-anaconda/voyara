/* Zwei Temperaturgrenzen (02.01.2027, Tom: "warme Region, aber maximal 30 Grad" und
   "kalte Region, aber mindestens 5 Grad"). Jeder Satz wird mit richtigen und falschen
   Lesungen durchgespielt. Kostenlos, ohne Modell.
   Verboten ist nur eins: still etwas anderes suchen, als dasteht. */
const vm = require("vm"), { WK, KN, ctx } = require("./satzbank-daten.cjs").laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); var AgentPanel = new Proxy({}, { get: () => () => null }); this.AB = Absicherung;", ctx);
const J = JSON.stringify, c = (x) => (x == null ? x : JSON.parse(J(x))), n = () => {}, BASIS = c(KN.lauf || {});
const grad = vm.runInContext("(id, m) => grad(ZIEL_NACH_ID[id], m)", ctx), zeile = vm.runInContext("(p) => (Politik.eckdaten(p).find((x) => x.feld === 'Ziel') || {}).wert || ''", ctx);
const regionen = vm.runInContext("(r, p) => Werkzeugkasten.regionenFuerRichtung(Politik.THEMEN.find((t) => t.id === r), p)", ctx);
const Z = { naechte: 7, erwachsene: 2, kinder: 0, personen: 2, typ: "hotel", artGenannt: true };
// [Satz, Richtung im Satz, Stand davor, mindestens, hoechstens]; Stand in Worten der Person: lo, hi
const W = { richtung: "warm" }, K = { richtung: "kalt" };
const nurTeil = (process.argv[2] || "").match(/^(\d)\/(\d)$/);
const S = [
  ["eine warme region, aber maximal 30 grad, sonst ist mir das zu heiß", "warm", {}, null, 30], ["warm, mindestens 20 aber höchstens 30 grad", "warm", {}, 20, 30],
  ["warm aber nicht wärmer als 28 grad", "warm", {}, null, 28], ["was warmes, mindestens 25 grad", "warm", {}, 25, null], ["warm, zwischen 22 und 27 grad", "warm", {}, 22, 27],
  ["eine kalte region, aber mindestens 5 grad", "kalt", {}, 5, null], ["kalt, höchstens 10 grad", "kalt", {}, null, 10], ["kalt, aber nicht unter 3 grad", "kalt", {}, 3, null], ["kühl, zwischen 5 und 15 grad", "kalt", {}, 5, 15],
  ["aber maximal 30 grad bitte", null, W, null, 30], ["aber maximal 28 grad bitte", null, { ...W, lo: 20 }, 20, 28], ["mindestens 24 grad", null, { ...W, hi: 30 }, 24, 30],
  ["aber mindestens 5 grad bitte", null, { ...K, hi: 15 }, 5, 15], ["höchstens 12 grad", null, { ...K, lo: 2 }, 2, 12], ["höchstens 15 grad", null, K, null, 15],
  ["lieber maximal 25 grad", null, { ...W, lo: 20, hi: 30 }, 20, 25], ["dann lieber mindestens 23 grad", null, { ...W, lo: 20, hi: 30 }, 23, 30],
  ["ans meer, aber höchstens 30 grad", "strand", {}, null, 30], ["in die berge, mindestens 15 grad", "berge", {}, 15, null],
];
const feld = (r, lo, hi) => (r === "kalt" ? { ...(hi != null ? { mindestGrad: hi } : {}), ...(lo != null ? { gegenGrad: lo } : {}) } : { ...(lo != null ? { mindestGrad: lo } : {}), ...(hi != null ? { gegenGrad: hi } : {}) });
const form = (lo, hi) => ({ ...(lo != null ? { mindestGrad: lo } : {}), ...(hi != null ? { hoechstensGrad: hi } : {}) });
const zahl = { richtig: 0, fragt: 0, sagt: 0, still: 0 }, still = new Map(), abst = [];
async function fall([du, rNeu, vor, lo, hi], monat, erste, ko, nach) {
  const r = rNeu || vor.richtung, p = { ...c(Z), monat, vonPerson: {}, ...(vor.richtung ? { richtung: vor.richtung, ...feld(vor.richtung, vor.lo, vor.hi), zielOffen: true } : {}) };
  if (vor.richtung) p.zieleErlaubt = regionen(vor.richtung, p);
  const l = { ...c(BASIS), profil: p, protokoll: [], annahmeOffen: [], gefragtWie: {}, verlauf: [], nachrichtArt: "antwort", runde: 1, zugSeit: 77, log: [], chips: [], chipFest: null, erinnert: null, gespraech: [{ role: "assistant", content: "Worauf kommt es dir an?" }, { role: "user", content: du }] };
  const k = { lauf: l, notieren(e, d) { l.protokoll.push({ ereignis: e, ...d }); }, freigabe: () => "suchen", darf: () => false, standKurz: () => "", logZeile: n, sagen: n, standAnzeigen: n, sichern: n, antwortWerten: n, gespraechPush: n, sagenUndMerken: n, standFuerModell: () => "" };
  KN.lauf = l; const neuLo = new RegExp(`(?<!\\d)${lo}(?!\\d)`).test(du) ? lo : null, neuHi = new RegExp(`(?<!\\d)${hi}(?!\\d)`).test(du) ? hi : null;
  ctx.__l = async (q) => (q.thema === "kontrolle" ? c(ko) : null);
  ctx.__e = async (q) => { if (nach === "ausfall") return null; const F = Object.keys(q.werkzeug.function.parameters.properties), w = { ...form(neuLo, neuHi), richtung: rNeu }; return Object.fromEntries(F.map((f) => [f, w[f] ?? null])); };
  vm.runInContext("var Modell = { nachlesen: (x) => __l(x), erinnern: (x) => __e(x) };", ctx);
  ctx.AB.nachlesenStarten(k, du);
  try { await WK.werkzeuge.stand_merken.call(WK, c(erste), k); } catch (e) { abst.push(`${du} ${J(erste)} ${e.message}`); return; }
  const soll = feld(r, lo, hi), ist = { mindestGrad: p.mindestGrad ?? null, gegenGrad: p.gegenGrad ?? null }, gleich = p.richtung === r && ist.mindestGrad === (soll.mindestGrad ?? null) && ist.gegenGrad === (soll.gegenGrad ?? null);
  const t = (p.zieleErlaubt || []).map((id) => grad(id, monat)), passt = (x) => (lo == null || x >= lo) && (hi == null || x <= hi);
  const fr = WK.bestaetigungRueckfrage(p, l)?.satz || (l.spanneWieder ? "(offen)" : null), hin = [...(l.annahmeOffen || []).map((x) => x.text), l.richtungGesagt || "", ...(l.ableitungen || []).map((x) => x.text || x)].join(" ");
  const art = gleich && t.length && t.every(passt) ? "richtig" : fr ? "fragt" : gleich && /leider keine Region|sind das/.test(hin) || /keine passende/.test(hin) ? "sagt" : "still";
  zahl[art] += 1;
  if (gleich && lo != null && hi != null && !zeile(p).includes(`${lo} bis ${hi} Grad`)) abst.push(`Anzeige: ${du}: ${zeile(p)}`);
  if (art === "still") { const s = `"${du}" ${J(erste)} Kontrolle ${J(ko?.angaben?.grad ?? null)} ${nach}: ${J(ist)} ${p.richtung}`; if (!still.has(s)) still.set(s, { monate: [], hin, t }); still.get(s).monate.push(monat); }
}
// Mehrere Nachrichten nacheinander: [Name, Monat, [[Satz, erste Lesung], ...], Richtung, mindestens, hoechstens, in welchen Grenzen die Regionen liegen muessen]
const FOLGEN = [
  ["erst Grenze, dann warm", 7, [["nicht über 30 grad bitte", { hoechstensGrad: 30 }], ["eher warm", { richtung: "warm" }]], "warm", null, 30],
  ["erst Grenze, dann kalt", 7, [["mindestens 5 grad", { mindestGrad: 5 }], ["eher kalt", { richtung: "kalt" }]], "kalt", 5, null],
  ["erst Untergrenze, dann warm", 7, [["mindestens 25 grad", { mindestGrad: 25 }], ["eher warm", { richtung: "warm" }]], "warm", 25, null],
  ["Grenze weg", 7, [["warm aber maximal 30 grad", { richtung: "warm", hoechstensGrad: 30 }], ["die obergrenze bei der temperatur kannst du wieder rausnehmen", { hoechstensGrad: null, selbst_genannt: ["hoechstensGrad"] }]], "warm", null, null, [22, 50], 11],
  ["warm zu kalt", 11, [["warm, mindestens 25 grad", { richtung: "warm", mindestGrad: 25 }], ["ach nee, doch lieber kalt", { richtung: "kalt" }]], "kalt", null, null, [-30, 16]],
  ["kalt zu warm", 7, [["kalt, aber mindestens 5 grad", { richtung: "kalt", mindestGrad: 5 }], ["doch lieber was warmes", { richtung: "warm" }]], "warm", null, null, [22, 50]],
  ["Obergrenze verschoben", 7, [["warm aber maximal 30 grad", { richtung: "warm", hoechstensGrad: 30 }], ["lieber maximal 28 grad", { hoechstensGrad: 28 }]], "warm", null, 28],
  ["Monat danach", null, [["warm aber maximal 30 grad", { richtung: "warm", hoechstensGrad: 30 }], ["im juli", { monat: 7 }]], "warm", null, 30],
  ["Monat gewechselt", 5, [["warm aber maximal 30 grad", { richtung: "warm", hoechstensGrad: 30 }], ["doch lieber im juli", { monat: 7 }]], "warm", null, 30],
  ["maximal heißt nicht kalt", 7, [["warm bitte", { richtung: "warm" }], ["aber maximal 30 grad", { richtung: "kalt", hoechstensGrad: 30 }]], "warm", null, 30],
  ["Personen sind keine Grad", 7, [["kalt bitte", { richtung: "kalt" }], ["wir sind mindestens 4 leute", { mindestGrad: 4 }]], "kalt", null, null, [-30, 30]],
];
async function folge([name, monat, zuege, r, lo, hi, in_, anzahl]) {
  const p = { ...c(Z), ...(monat ? { monat } : {}), vonPerson: {} }, l = { ...c(BASIS), profil: p, protokoll: [], gefragtWie: {}, verlauf: [], nachrichtArt: "antwort", runde: 1, log: [], chips: [], gespraech: [] };
  const k = { lauf: l, notieren(e, d) { l.protokoll.push({ ereignis: e, ...d }); }, freigabe: () => "suchen", darf: () => false, standKurz: () => "", logZeile: n, sagen: n, standAnzeigen: n, sichern: n, antwortWerten: n, gespraechPush: n, sagenUndMerken: n, standFuerModell: () => "" };
  KN.lauf = l; ctx.__n = async () => null; vm.runInContext("var Modell = { nachlesen: () => __n(), erinnern: () => __n() };", ctx);
  let z = 0;
  for (const [du, er] of zuege) { Object.assign(l, { zugSeit: ++z, annahmeOffen: [], chipFest: null, erinnert: null }); l.gespraech.push({ role: "assistant", content: "Und sonst?" }, { role: "user", content: du }); await WK.werkzeuge.stand_merken.call(WK, c(er), k); WK.richtungNachziehen(k, p); }
  const soll = feld(r, lo, hi), [u, o] = in_ || [lo ?? -50, hi ?? 50], t = (p.zieleErlaubt || []).map((id) => grad(id, p.monat));
  const ok = p.richtung === r && (p.mindestGrad ?? null) === (soll.mindestGrad ?? null) && (p.gegenGrad ?? null) === (soll.gegenGrad ?? null) && t.length && t.every((x) => x >= u && x <= o) && (!anzahl || t.length >= anzahl);
  return ok ? null : `${name}: ${p.richtung} ${J([p.mindestGrad, p.gegenGrad])} Regionen ${t.join(" ")} | Frage ${WK.bestaetigungRueckfrage(p, l)?.satz} | ${(l.annahmeOffen || []).map((x) => x.text).join(" ").slice(0, 200)}`;
}
(async () => {
  let fGut = 0;
  if (!nurTeil || +nurTeil[1] === 0) for (const f of FOLGEN) { const x = await folge(f).catch((e) => `${f[0]}: Absturz ${e.stack.slice(0, 200)}`); if (x) abst.push(`Folge ${x}`); else fGut += 1; }
  for (const s of S.filter((_, i) => !nurTeil || i % +nurTeil[2] === +nurTeil[1])) {
    const [du, rNeu, , lo, hi] = s, nL = new RegExp(`(?<!\\d)${lo}(?!\\d)`).test(du) ? lo : null, nH = new RegExp(`(?<!\\d)${hi}(?!\\d)`).test(du) ? hi : null, R = rNeu ? { richtung: rNeu } : {};
    const lesungen = [{ ...R, ...form(nL, nH) }, { ...R, ...form(nH, nL) }, { ...R, ...(nL != null && nH != null ? form(nL, null) : {}) }];
    const e1 = nH != null ? { grad: nH, art: "hoechstens" } : { grad: nL, art: "mindestens" }, falsch = { grad: e1.grad, art: e1.art === "hoechstens" ? "mindestens" : "hoechstens" };
    for (let m = 1; m <= 12; m++) for (const er of lesungen) for (const g of [e1, null, { ...e1, art: "unklar" }, falsch]) for (const nach of ["richtig", "ausfall"]) {
      // Lassen beide Lesungen die Zahl weg, kann niemand etwas merken: kein Fall
      const fehlt = er.mindestGrad == null && er.hoechstensGrad == null; if (fehlt && (!g || nach === "ausfall")) continue;
      await fall(s, m, er, { frage_beantwortet: "ja", angaben: g ? { grad: g } : {} }, nach);
    }
  }
  for (const [s, x] of [...still].slice(0, 40)) console.log(`  STILL ${s} Monate ${x.monate.join(",")} | Regionen ${x.t.join(" ")} | ${x.hin.slice(0, 120)}`);
  [...new Set(abst)].slice(0, 12).forEach((x) => console.log("  ABSTURZ/ANZEIGE", x));
  const falsch = zahl.still + abst.length;
  console.log(J(zahl)); console.log(`${fGut + zahl.richtig + zahl.fragt + zahl.sagt} richtig, ${falsch} falsch`); process.exit(falsch ? 1 : 0);
})();
