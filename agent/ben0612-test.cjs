/* Regeln aus Bens Durchlauf vom 06.12.2026 - damit sie nicht wieder verloren gehen.
 *   node agent/ben0612-test.cjs
 * Jeder Block nennt den Fehler aus dem Durchlauf und prueft die Ursache, nicht
 * nur den Einzelfall (z. B. alle Feiertage, nicht nur Weihnachten). */
const fs = require("fs"), vm = require("vm");
const B = __dirname + "/../";
const stumm = { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, getElementById() { return null; } };
const ctx = { console, URLSearchParams, Date, window: { location: { search: "" }, addEventListener() {} }, document: stumm,
  localStorage: { getItem() { return null; }, setItem() {} }, sessionStorage: { getItem() { return null; }, setItem() {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(B + "components.js", "utf8") + ";this.Reisedaten=Reisedaten;", ctx);
vm.runInContext(fs.readFileSync(B + "agent/werkzeugkasten.js", "utf8") + ";this.Werkzeugkasten=Werkzeugkasten;", ctx);
vm.runInContext("this.MONATSNAMEN = Reisedaten.MONATSNAMEN;", ctx);
const R = ctx.Reisedaten, W = ctx.Werkzeugkasten;
let gut = 0, alle = 0;
const pruefe = (name, ist, soll) => {
  alle++;
  const ok = JSON.stringify(ist) === JSON.stringify(soll);
  if (ok) gut++; else console.log("FALSCH", name, "ist", JSON.stringify(ist), "soll", JSON.stringify(soll));
};
const tag = (s) => new Date(`${s}T12:00:00`);

/* 1. Das Jahr eines Monats - EINE Regel (Reisedaten.reisejahr).
      Fehler: "Dezember" am 06.12. wurde Dezember des Folgejahres. */
pruefe("Dezember am 06.12. ist dieses Jahr", R.reisejahr(12, tag("2026-12-06")), 2026);
pruefe("Dezember am 26.12. ist naechstes Jahr (zu wenig Monat uebrig)", R.reisejahr(12, tag("2026-12-26")), 2027);
pruefe("November am 06.12. ist naechstes Jahr", R.reisejahr(11, tag("2026-12-06")), 2027);
pruefe("Maerz am 06.12. ist naechstes Jahr", R.reisejahr(3, tag("2026-12-06")), 2027);
pruefe("Juli am 06.05. ist dieses Jahr", R.reisejahr(7, tag("2026-05-06")), 2026);
pruefe("Mai am 26.05. ist naechstes Jahr", R.reisejahr(5, tag("2026-05-26")), 2027);
pruefe("Monatsauswahl der Seite folgt derselben Regel",
  R.laufenderMonatGeht() ? R.monateZurWahl()[0].schluessel.slice(5) : "uebersprungen",
  R.laufenderMonatGeht() ? String(new Date().getMonth() + 1).padStart(2, "0") : "uebersprungen");
const kernJahr = W.flexWahl({ monat: new Date().getMonth() + 1 }).jahr;
pruefe("Kern (flexWahl) und Seite rechnen gleich", kernJahr, R.reisejahr(new Date().getMonth() + 1));
const pol = fs.readFileSync(B + "agent/politik.js", "utf8");
pruefe("Politik nutzt die gemeinsame Regel", /Reisedaten\.reisejahr\(monat\)/.test(pol) ? "ja" : "nein", "ja");

/* 2. "N Tage nach/vor <Feiertag>" fuer jeden Feiertag, nicht nur Ostern.
      Fehler: "einen Tag nach Weihnachten" wurde verworfen, dreimal nachgefragt. */
const ft = (t) => { const f = W.festerTag(t); return f ? [f.tag, f.monat, !!f.gerechnet] : null; };
// Seit 09.12.2026 ab dem 25. gezaehlt (Ben, sechster Lauf: "nach Weihnachten ... den 26.")
pruefe("einen Tag nach Weihnachten = 26.12.", ft("einen tag nach weihnachten würde ich gerne losfliegen"), [26, 12, true]);
pruefe("zwei Tage nach Weihnachten = 27.12.", ft("zwei tage nach weihnachten"), [27, 12, true]);
pruefe("direkt nach Silvester = 1.1.", ft("direkt nach silvester"), [1, 1, true]);
pruefe("einen Tag vor Heiligabend = 23.12.", ft("einen tag vor heiligabend"), [23, 12, true]);
pruefe("einen Tag nach dem Reformationstag = 1.11.", ft("einen tag nach dem reformationstag"), [1, 11, true]);
pruefe("Ostern weiter wie bisher", (W.festerTag("einen tag nach ostern") || {}).gerechnet, true);
pruefe("ohne Feiertag nichts", ft("einen tag nach der arbeit"), null);
pruefe("am Reformationstag bleibt ein fester Tag", ft("am reformationstag"), [31, 10, false]);

/* 3. "maximal 17 Grad" ist eher kalt.
      Fehler: "kalt" verworfen, die Frage "warm oder kalt?" kam noch einmal. */
for (const [t, soll] of [["also maximal 17 grad", "kalt"], ["höchstens 15°", "kalt"], ["bis 10 Grad bitte", "kalt"], ["nicht wärmer als 12 grad", "kalt"],
  ["mindestens 25 grad", "warm"], ["über 20 grad", "warm"], ["ab 24 Grad", "warm"], ["es soll warm sein", null], ["17 grad", null]]) {
  pruefe(`Grad: "${t}"`, W.gradRichtung(t), soll);
}

/* 4. Die Monatsknoepfe folgen der genannten Jahreszeit.
      Fehler: auf "gerne im Winter" kamen Januar, Februar, Maerz. */
const knoepfe = (p) => (W.auswahlStattVorschlag("zeit", p, {}) || {}).chips || [];
pruefe("Winter: nur Wintermonate", knoepfe({ jahreszeit: "winter" }).filter((x) => !/aus$/.test(x)).every((m) => ["Dezember", "Januar", "Februar"].includes(m)) ? "ja" : knoepfe({ jahreszeit: "winter" }).join(","), "ja");
pruefe("Sommer: nur Sommermonate", knoepfe({ jahreszeit: "sommer" }).filter((x) => !/aus$/.test(x)).every((m) => ["Juni", "Juli", "August"].includes(m)) ? "ja" : "nein", "ja");
pruefe("ohne Jahreszeit: drei Monate", knoepfe({}).filter((x) => !/aus$/.test(x)).length, 3);

/* 5. Eine Rueckfrage bezieht sich auf die offene Frage des Agenten.
      Fehler: bei offener Flugklasse verglich der Kern dreimal die Hotels. */
pruefe("Bezug: offene Flugklasse", /Flugklassen/.test(W.frageBezug({ flugFrageOffen: "klasse" })) ? "ja" : "nein", "ja");
pruefe("Bezug: nichts offen, kein Zusatz", W.frageBezug({}), "");
const zw = (text, lauf = {}) => W.zwang({}, { letzteVorlage: ["h1", "h2", "h3"], gespraech: [{ role: "user", content: text }], zugSeit: 1, ...lauf });
pruefe("Vergleich bei offener Flugfrage: kein Hotelvergleich", zw("was ist der unterschied zwischen den dreien?", { flugFrageOffen: "klasse" }) === "haus_details" ? "haus_details" : "frei", "frei");
pruefe("'wie unterscheiden sich die klassen?': kein Hotelvergleich", zw("wie unterscheiden sich die klassen?") === "haus_details" ? "haus_details" : "frei", "frei");
pruefe("Vergleich: das Modell sagt Hausfrage", zw("worin unterscheiden sie sich?", { hausfrage: { zug: 1, ids: [], vergleich: "unterschiede", angaben: [], bewertungen: [] } }), "haeuser_vergleichen");
pruefe("Vergleich: ohne Entscheidung des Modells nichts erzwingen", zw("worin unterscheiden sie sich?") || "frei", "frei");

/* 6. Dieselbe Aktion zweimal hintereinander nur nach Rueckfrage. */
(async () => {
  const prot = [];
  const kern = { lauf: { profil: {}, gespraech: [{ role: "user", content: "Worin unterscheiden sie sich?" }] }, notieren: (e, d) => prot.push({ e, ...d }) };
  W.letzteSeitenAktion = null;
  // erster Aufruf: wird registriert (wir brechen danach ab, indem wir das Werkzeug nicht ausfuehren lassen)
  const orig = W.werkzeuge?.haus_details;
  if (W.werkzeuge) W.werkzeuge.haus_details = async () => ({ ergebnis: { gezeigt: true } });
  await W.ausfuehren("haus_details", { id: "h255" }, kern).catch(() => null);
  kern.lauf.gespraech.push({ role: "user", content: "was ist der unterschied zwischen den dreien?" });
  const zweit = await W.ausfuehren("haus_details", { id: "h255" }, kern).catch((e) => ({ fehler: String(e) }));
  pruefe("Zweiter gleicher Vergleich: Rueckfrage statt Ausfuehrung", zweit?.ergebnis?.nichtAusgefuehrt === true ? "rueckfrage" : JSON.stringify(zweit).slice(0, 80), "rueckfrage");
  kern.lauf.gespraech.push({ role: "user", content: "zeig mir den vergleich bitte noch einmal" });
  const dritt = await W.ausfuehren("haus_details", { id: "h255" }, kern).catch((e) => ({ fehler: String(e) }));
  pruefe("'noch einmal' ist ein Auftrag", dritt?.ergebnis?.nichtAusgefuehrt === true ? "rueckfrage" : "ausgefuehrt", "ausgefuehrt");
  if (W.werkzeuge && orig) W.werkzeuge.haus_details = orig;

  /* 7. Knopfzeile ohne "CHIPS:" (Server). Fehler: "Sauberkeit | Essen | Lage" im Text. */
  const api = fs.readFileSync(B + "api/agent.js", "utf8");
  const teil = api.match(/const KNOPFZEILE[\s\S]*?\n}\n/)[0] + api.match(/function saetzeEntdoppeln[\s\S]*?\n}\n/)[0];
  const chipsTrennen = new Function(`${teil}; return chipsTrennen;`)();
  pruefe("Knopfzeile ohne Kennung wird Knoepfe", chipsTrennen("Sauberkeit | Essen | Lage\nGibt es da welche?"), { text: "Gibt es da welche?", chips: ["Sauberkeit", "Essen", "Lage"] });
  pruefe("Knopfzeile mit Kennung wie bisher", chipsTrennen("Passt das?\nCHIPS: Ja | Nein").chips, ["Ja", "Nein"]);
  pruefe("Normaler Text bleibt", chipsTrennen("Preis 1.355 € (A), 1.343 € (B). Was ist dir wichtig?").chips, []);

  /* 8. Flugantworten: das Modell liest, der Kern prueft. Fehler: "busniess" wurde Economy. */
  pruefe("busniess + Modell business", W.flugWertPruefen("klasse", { flugKlasse: "business" }, "icih will busniess fliegen")?.flugKlasse ?? null, "business");
  pruefe("Modellwert ohne Beleg", W.flugWertPruefen("klasse", { flugKlasse: "premium" }, "ich will business"), null);
  pruefe("Rueckfrage erkannt", W.FLUG_RUECKFRAGE.test("was ist der unterschied zwischen den klassen") ? "ja" : "nein", "ja");
  pruefe("Antwort ist keine Rueckfrage", W.FLUG_RUECKFRAGE.test("business bitte") ? "ja" : "nein", "nein");

  console.log(`${gut} richtig, ${alle - gut} falsch`);
  process.exitCode = gut === alle ? 0 : 1;
})();
