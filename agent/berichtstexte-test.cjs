/* Freigegebene Wortlaute fuer Live-Anzeige und Bericht (Tom, 26.12.2026).
 * Live: Taetigkeit ohne Wert. Bericht: derselbe Schritt mit Werten, nie ein Zitat.
 *   node agent/berichtstexte-test.cjs */
const fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK } = laden();
const wurzel = path.join(__dirname, ".."), lies = (d) => fs.readFileSync(path.join(wurzel, process.env.VOYARA_QUELLE || "", d), "utf8");
const wz = lies("agent/werkzeuge.js"), wk = lies("agent/werkzeugkasten.js"), kn = lies("agent/kern.js"), co = lies("components.js");
let gut = 0, schlecht = 0;
const pruefe = (name, ok, ist = "") => { if (ok) gut++; else { schlecht++; console.log(`!!  ${name}  ${ist}`); } };
const st = [{ thema: "Sauberkeit", wertung: 1, autor: "Annika", text: "Sehr sauber" }, { thema: "Essen", wertung: -1, autor: "Bernd", text: "Kalt serviert" }];
const zeilen = String(WK.stimmenZeilen(st));
pruefe("Bewertungen: Themen genannt", /Bewertungen gelesen zu: Sauberkeit, Essen/.test(zeilen), zeilen);
pruefe("Bewertungen: kein Zitat, kein Name", !/Annika|Bernd|Sehr sauber|Kalt|„|positiv|negativ/.test(zeilen), zeilen);
const sp = WK.spanneText({ preisMin: 297, preisMax: 390, noteMin: 4.2, noteMax: 4.7 });
pruefe("Spanne mit Bewertungen", /297 € bis 390 € pro Nacht/.test(sp) && /Bewertungen 4,2 bis 4,7/.test(sp), sp);
pruefe("Kasse nachgesehen", /In der Kasse nachgesehen: Zahlungsarten/.test(WK.logText("kasse_aendern", { nachsehen: "zahlungsarten" })));
for (const t of ["Preisfilter", "Bewertungsfilter", "Regionsfilter", "Verpflegungsfilter", "Ausstattungsfilter", "Sternefilter", "Strandfilter", "WLAN-Filter"]) pruefe(`Live-Text ${t}`, wz.includes(t));
pruefe("Suchmaske live ohne Werte", !/F(ü|ue)llt die Suchmaske aus: /.test(wk + kn));
pruefe("Monat live ohne Wert", wk.includes("Stellt den Reisemonat um") && !/Stellt die Liste auf \$/.test(wk));
pruefe("Zugeklappte Zeile", co.includes("Arbeitsschritte nachlesen: "));
const anzeige = [...(wz + wk).matchAll(/(?:phase|live|logZeile)\(([`"][^`"]*[`"])/g)].map((m) => m[1]);
pruefe("Schritte gefunden", anzeige.length > 5, String(anzeige.length));
pruefe("Kein Wort zu Provision", !anzeige.some((x) => /provision|partnerhaus/i.test(x)));
// Abgleich mit der Notiz Zeile fuer Zeile (26.12.2026)
pruefe("Kasse live: nachsehen", WK.phaseText("kasse_aendern", {}, { nachsehen: "zahlungsarten" }) === "Prüft die Buchung");
pruefe("Kasse live: Zahlungsart aendern", WK.phaseText("kasse_aendern", {}, { zahlung: "karte" }) === "Bereitet die Buchung vor");
pruefe("Haus ausgebucht: Reisedaten nur geprueft", WK.logText("reisedaten_aendern", {}, null, { frei: false }) === "Reisedaten geprüft" && WK.logText("reisedaten_aendern", {}, null, { ok: true }) === "Reisedaten geändert");
pruefe("Zahlungsfrage wird nicht als Aenderung berichtet", /delete a\.zahlung; a\.nachsehen = "zahlungsarten"/.test(wk));
pruefe("Bewertungssuche: Ergebnis steht darunter", /Bewertungen durchsucht nach „\$\{begriff\}“: \$\{item\.name\}\\n/.test(wk));
pruefe("Einzelfrage: Öffnet die Hausseite", /Öffnet die Hausseite: \$\{getItemById\(r\.ids\[r\.i\]\)/.test(wk));
pruefe("Auswahl live", WK.PHASEN.auswahl_vorlegen === "Stellt die Vorschläge zusammen" && !/stellt zusammen…/.test(kn));
pruefe("Verpflegung ist eingestellt", !/verpflegung = `\$\{label\} eingestellt/.test(wz));
pruefe("Zahlungsart war schon so: keine Aenderung berichtet", WK.logText("kasse_aendern", { zahlung: "karte" }, null, { zahlung: "karte", vorher: { zahlung: "karte" } }) === null && /geändert: Kreditkarte/.test(WK.logText("kasse_aendern", { zahlung: "karte" }, null, { zahlung: "karte", vorher: { zahlung: "lastschrift" } })));
{ const i = kn.indexOf("async kasseBedienen("), s = kn.slice(i, kn.indexOf("\n  },", i)); pruefe("Kurzer Weg in der Kasse: live und im Bericht", /this\.phase\(/.test(s) && (s.match(/schritt\(\{/g) || []).length === 3 && /schritteAblegen\(\)/.test(s)); }
console.log(`${gut} richtig, ${schlecht} falsch`);
process.exit(schlecht ? 1 : 0);
