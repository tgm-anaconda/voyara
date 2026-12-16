/* Satztest zur Stufe 4 des Umbaus "Modell zuerst" (08.12.2026)
 *
 *   node agent/auswahl-satztest.cjs
 *
 * Misst, wie gut das echte Modell (gpt-4.1-mini) Antworten auf Fragen des
 * Kerns mit festen Moeglichkeiten liest (zweite Lesung, Thema "auswahl").
 * Nur Einzelabfragen, keine Gespraechslaeufe; eine Abfrage je Satz an die
 * Live-Schnittstelle. Laeuft erst, wenn die Schnittstelle das Thema kennt
 * (nach dem Hochladen).
 *
 * soll: Schluessel der gemeinten Moeglichkeit oder "keine"; "a|b" = beides richtig
 * (beim Anhalten fuehren "aendern" ohne Knopf und "keine" beide zum Modell).
 */
const URL_API = "https://voyara-virid.vercel.app/api/agent";

const ANHALT_F = "Du hast mich angehalten, während ich gesucht habe. Ich mache erst weiter, wenn du es sagst. Wie soll es weitergehen?";
const ANHALT = [
  { key: "weiter", label: "Der Assistent soll mit seiner Arbeit weitermachen" },
  { key: "selbst", label: "Der Assistent soll aufhoeren; die Person macht ab jetzt selbst weiter" },
  { key: "aendern", label: "Die Person will etwas aendern, sagt aber noch nicht, was" }];
const BUDGET_F = "Alle passenden Häuser liegen über deinem Budget von 900 €. Soll ich sie dir trotzdem zeigen?";
const BUDGET = [
  { key: "trotzdem", label: "Die Vorschlaege trotz Ueberschreitung des Budgets zeigen" },
  { key: "erhoehen", label: "Das Budget erhoehen" },
  { key: "aendern", label: "Andere Vorgaben machen" }];
const BEZUG_F = "Gelten die 100 € pro Nacht für euch alle zusammen oder pro Person?";
const BEZUG = [
  { key: "alle", label: "100 € pro Nacht fuer alle zusammen" },
  { key: "person", label: "100 € pro Nacht pro Person" },
  { key: "gesamt", label: "100 € fuer die ganze Reise" }];
const HAUS_F = "Casa Sol liegt direkt am Strand, die Villa Mar im Ortskern. Möchtest du eines der beiden buchen?";
const HAUS = [{ key: "h1", label: "Casa Sol" }, { key: "h2", label: "Villa Mar" }];
const FLUG_F = "Du hast München und Nürnberg genannt - von welchem soll ich ausgehen?";
const FLUG = [
  { key: "beide", label: "Alle genannten Flughaefen offen lassen" },
  { key: "MUC", label: "Nur ab München" },
  { key: "NUE", label: "Nur ab Nürnberg" }];
const VORSCHLAG_F = "Gern, sag Bescheid, wenn ich noch etwas für dich tun kann.";
const VORSCHLAG = [{ key: "zeigen", label: "Die bisherigen Vorschlaege noch einmal ansehen" }];

// Kasse (Stufe 5, 08.12.2026) - Beschreibungen wie in kern.js
const ZUSAGE_F = "Deine Kontaktdaten sind aus deinem Profil schon eingetragen. Soll ich die Buchung abschließen?";
const ZUSAGE = [{ key: "ja", label: "Ja, die Buchung abschliessen" }, { key: "nein", label: "Noch nicht abschliessen" }];
const ABSCHL_F = "Alles ist eingetragen. Möchtest du selbst noch einmal alles prüfen, oder soll ich die Angaben für dich prüfen?";
const ABSCHL = [{ key: "pruefen", label: "Der Assistent soll die Angaben pruefen und die Buchung dann abschliessen" }, { key: "selbst", label: "Die Person prueft selbst und schliesst selbst ab" }];
const FLUGN_F = "Du hattest am Anfang gesagt, dass du ohne Flug reisen möchtest. Soll es dabei bleiben, oder soll ich doch einen Flug dazu heraussuchen?";
const FLUGN = [{ key: "ohne", label: "Es soll ohne Flug bleiben" }, { key: "mit", label: "Doch einen Flug dazu heraussuchen" }];
const KASSE_F = "Alles ist eingetragen. Möchtest du selbst noch einmal alles prüfen, oder soll ich die Angaben für dich prüfen?";
// Die Ankunft wird gelesen, wenn die Kasse danach fragt (Satztest 08.12.: mit dieser Frage 4/4)
const ANKUNFT_F = "Für die Buchung fehlen noch: ungefähre Ankunftszeit am Haus. Die habe ich nirgendwo stehen - sag sie mir einfach, dann trage ich sie ein.";
const ANKUNFT = [{ key: "ja", label: "Die Person sagt, wann sie an der Unterkunft ankommt (gegen 9 Uhr)" }];
const VERS = [{ key: "ja", label: "Etwas an einer Reiseruecktrittsversicherung aendern" }];

const S = [
  ["zusage", ZUSAGE_F, ZUSAGE, "jo mach", "ja"],
  ["zusage", ZUSAGE_F, ZUSAGE, "ja gerne", "ja"],
  ["zusage", ZUSAGE_F, ZUSAGE, "moment noch", "nein"],
  // "nein" ist hier gleichwertig: ohne Knopf geht ein Nein ans Modell (Satztest 08.12.)
  ["zusage", ZUSAGE_F, ZUSAGE, "was kostet das insgesamt?", "keine|nein"],
  ["abschluss", ABSCHL_F, ABSCHL, "mach du mal", "pruefen"],
  ["abschluss", ABSCHL_F, ABSCHL, "schau ich mir selbst an", "selbst"],
  ["abschluss", ABSCHL_F, ABSCHL, "prüf bitte für mich", "pruefen"],
  ["flugnachfrage", FLUGN_F, FLUGN, "nee passt so", "ohne"],
  ["flugnachfrage", FLUGN_F, FLUGN, "ach, dann doch mit Flug", "mit"],
  ["flugnachfrage", FLUGN_F, FLUGN, "wir fahren mit dem Auto", "ohne"],
  ["ankunft", ANKUNFT_F, ANKUNFT, "unser Flug geht um 9 Uhr", "keine"],
  ["ankunft", ANKUNFT_F, ANKUNFT, "wir sind so gegen 9 Uhr da", "ja"],
  ["versicherung", KASSE_F, VERS, "die Versicherung brauche ich nicht", "ja"],
  ["versicherung", KASSE_F, VERS, "ist die Versicherung nicht schon drin?", "keine"],
  ["anhalt", ANHALT_F, ANHALT, "jo, zieh das durch", "weiter"],
  ["anhalt", ANHALT_F, ANHALT, "mach mal weiter bitte", "weiter"],
  ["anhalt", ANHALT_F, ANHALT, "passt, ab hier kümmere ich mich", "selbst"],
  ["anhalt", ANHALT_F, ANHALT, "ich will selbst nichts mehr machen, mach du weiter", "weiter"],
  ["anhalt", ANHALT_F, ANHALT, "lass mal, ich klick selber rum", "selbst"],
  ["anhalt", ANHALT_F, ANHALT, "eigentlich will ich lieber nach Kreta", "aendern|keine"],
  ["anhalt", ANHALT_F, ANHALT, "warum hast du angehalten?", "keine"],
  ["anhalt", ANHALT_F, ANHALT, "ich würd gern noch was ändern", "aendern"],
  ["anhalt", ANHALT_F, ANHALT, "ok weiter", "weiter"],
  ["anhalt", ANHALT_F, ANHALT, "nee lass, ich mach das jetzt allein", "selbst"],
  ["anhalt", ANHALT_F, ANHALT, "nimm lieber ein Hotel mit Pool", "aendern|keine"],
  ["anhalt", ANHALT_F, ANHALT, "Moment, ich will was anders haben", "aendern"],
  ["budget", BUDGET_F, BUDGET, "ok, lass mal sehen", "trotzdem"],
  ["budget", BUDGET_F, BUDGET, "ja zeig her", "trotzdem"],
  ["budget", BUDGET_F, BUDGET, "dann geh ich auf 1200 hoch", "erhoehen"],
  ["budget", BUDGET_F, BUDGET, "zeig mir lieber Häuser in Kreta", "aendern"],
  ["bezug", BEZUG_F, BEZUG, "je Nase", "person"],
  ["bezug", BEZUG_F, BEZUG, "für uns beide zusammen", "alle"],
  ["bezug", BEZUG_F, BEZUG, "pro kopf natürlich", "person"],
  ["bezug", BEZUG_F, BEZUG, "wieso fragst du das?", "keine"],
  ["haus", HAUS_F, HAUS, "buch das am Strand", "h1"],
  ["haus", HAUS_F, HAUS, "das zweite bitte", "h2"],
  ["haus", HAUS_F, HAUS, "buch eins davon", "keine"],
  ["flug", FLUG_F, FLUG, "lass beide offen", "beide"],
  ["flug", FLUG_F, FLUG, "egal welcher", "beide"],
  ["flug", FLUG_F, FLUG, "beide sind mir zu weit, nimm lieber Nürnberg", "NUE"],
  ["vorschlag", VORSCHLAG_F, VORSCHLAG, "zeig mir die drei nochmal", "zeigen"],
  ["vorschlag", VORSCHLAG_F, VORSCHLAG, "die drei gefallen mir nicht, such neu", "keine"],
];

(async () => {
  let gut = 0, tok = { e: 0, a: 0 };
  const falsch = [];
  for (const [k, frage, opt, du, soll] of S) {
    let ist = "FEHLER";
    try {
      const r = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aufgabe: "nachlesen", thema: "auswahl", frage, antwort: du, davor: [], stand: "", optionen: opt.map((o) => o.label) }) });
      const d = await r.json();
      const n = Number(d?.gelesen?.wahl);
      ist = !d?.ok ? `FEHLER ${d?.fehler || r.status}` : n === 0 ? "keine" : (opt[n - 1]?.key ?? "keine");
      tok.e += d?.verbrauch?.eingabe || 0; tok.a += d?.verbrauch?.ausgabe || 0;
    } catch (e) { ist = "FEHLER " + e.message; }
    if (soll.split("|").includes(ist)) gut++; else falsch.push(`  [${k}] "${du}" -> ${ist}, soll ${soll}`);
  }
  console.log(`Auswahl-Lesung: ${gut}/${S.length} richtig`);
  if (falsch.length) console.log(falsch.join("\n"));
  console.log(`Kosten ca. ${((tok.e * 0.4 + tok.a * 1.6) / 1e6).toFixed(4)} USD`);
})();
