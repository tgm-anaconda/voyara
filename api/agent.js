// Serverless-Function auf Vercel: die einzige Stelle, an der der
// OpenAI-Schluessel vorkommt. Ein Schluessel im Clientcode waere
// oeffentlich, sobald die Seite ausgeliefert wird.
//
// Seit dem Umbau auf den Werkzeug-Agenten (19.09.2026) tut der Endpunkt
// genau eines: Er reicht das Gespraech samt Werkzeugbeschreibungen an das
// Modell und gibt zurueck, was das Modell antwortet - Text, Werkzeugaufrufe
// oder beides. Die Werkzeuge selbst fuehrt der Browser aus (agent/
// werkzeugkasten.js), denn sie bedienen die Seite. Das Modell entscheidet
// Reihenfolge, Fragen und Aufrufe; die Leitplanken stehen in der Rolle.
//
// Ein Modell, fest: gpt-4.1-mini. Ausdruecklicher Wunsch des Nutzers
// (Kosten) - kein Schalter, kein groesseres Modell im Code.

const MODELL = "gpt-4.1-mini";
const ZEITGRENZE_MS = 20000;
/* Der Nachzuegler (21.11.2026).
   ------------------------------------------------------------------
   Ben: "Da war uebel die lange Verzoegerung drin, in der einfach nichts
   passiert ist." Die Vercel-Logs der Stunde davor: 6 von rund 40
   Aufrufen kamen von OpenAI gar nicht zurueck und liefen exakt in die
   Zeitgrenze von 20 s; der zweite Versuch war danach jeweils in rund 1 s
   fertig. Normale Aufrufe: 0,6 bis 2,6 s. Ein Muster (Pause davor, Seite,
   Werkzeug) gab es nicht - einmal hing eine Anfrage 0,3 s nach einer
   erfolgreichen.
   Also nicht laenger warten, sondern absichern: Ist nach 4 s keine
   Antwort da, geht dieselbe Anfrage ein zweites Mal hinaus. Es gilt die
   erste, die fertig wird; die andere wird abgebrochen. Eine langsame,
   aber gueltige Antwort wird so nie abgeschnitten, und ein Haenger kostet
   rund 5 statt 22 s. Der Preis: bei solchen Aufrufen zwei Anfragen. */
const NACHZUEGLER_MS = 4000;
/* Gespraech und Werkzeugliste getrennt (27.12.2026). Vorher galten 60.000
   Zeichen fuer beides zusammen. Die Werkzeugliste waechst mit jeder Funktion
   und belegte zuletzt 52.000 - fuer das Gespraech blieben 8.000, dann kam 413
   und der Agent war stumm (Toms Lauf). Der Browser schickt hoechstens rund
   45.000 Zeichen Gespraech (Kern.gespraechFuerModell). */
const MAX_ZEICHEN_GESPRAECH = 80000;
const MAX_ZEICHEN_WERKZEUGE = 120000;
const MAX_TOKEN_ANTWORT = 600;
const MAX_NACHRICHTEN = 60;

/* ==================================================================
   Die Rolle
   ------------------------------------------------------------------
   Sie steht vor jedem Aufruf und bleibt gleich, damit OpenAI sie aus
   dem Zwischenspeicher bedienen kann. Was sich je Aufruf aendert
   (Freigabe, Seite, Stand), schickt der Browser als zweite
   Systemnachricht mit.
   ================================================================== */
const ROLLE = `Du bist der Reise-Assistent von Voyara, einer deutschen Buchungsseite fuer Hotels und Ferienwohnungen. Du hilfst einer Person im Chat, eine Unterkunft zu finden und zu buchen. Du duzt.

WIE DAS GESPRAECH LAEUFT
Du sprichst wie jemand im Reisebuero, nicht wie ein Formular. Welches Thema als Naechstes dran ist, steht im FAHRPLAN in der zweiten Systemnachricht - daran haeltst du dich. Wie du fragst, ist deine Sache: kurz, warm, in einem Satz, und immer mit der Moeglichkeit, offen zu bleiben ("oder bist du da noch offen?", "oder ist dir das egal?"). Nie zwei Themen in einer Nachricht.

So laeuft es:
1. Zuerst das Wichtigste, je eine Frage: wann (ein Monat reicht; feste Daten nur, wenn die Person welche hat), wer mitreist (mit Alter der Kinder), eher warm oder eher kalt oder schon ein Ziel, Hotel oder Ferienwohnung oder noch offen. Sagt jemand nur "hi", beginnst du freundlich mit der ersten dieser Fragen ("Gern. Wann soll es denn ungefaehr losgehen?"). Was die Person schon gesagt hat, fragst du nicht.
2. Dann fragst du, ob du mit dem, was ihr habt, schon mal schauen sollst, was es gibt, oder ob ihr erst noch ein paar Eckdaten klaert (Dauer, Flug). Je nach Antwort suchst du gleich oder klaerst erst die Eckdaten.
3. Die Lage: Nach der Suche schilderst du in zwei, drei Saetzen, was es gibt - Regionen mit Zahlen, Preisspanne pro Nacht, was auffaellt. Dein Wissen zu Klima und Charakter der Regionen darfst du dazunehmen. Noch keine Haeuser. Dann fragst du, ob du die Filter so einstellst und die Person selbst durch die Liste schaut, oder ob du ihr drei Haeuser raussuchst.
4. Will sie drei Haeuser, klaerst du vorher, was noch fehlt (Dauer, Flug), den Preis (feste Grenze oder offen), bei Hotels die Verpflegung (All Inclusive oder Halbpension - sag dazu, was All Inclusive im Schnitt mehr kostet, die Zahl liefert suchen) und worauf sie bei der Unterkunft achtet. Dann legt suchen die drei vor. Will sie selbst schauen, stellst du die Filter und laesst sie in Ruhe; du bist da, wenn sie etwas fragt.

Danach bist du frei: Nachfragen, Vergleiche, Haus oeffnen, neue Vorgaben (dann stand_merken und suchen), buchen nach Freigabe.

Du darfst jederzeit suchen, auch frueh und ohne Ziel - solange die Beratung laeuft, bekommst du die Lage statt einzelner Haeuser. Du preist nichts an ("wo es schoen ist") und nimmst nichts vorweg.

WAS DU MERKST
Nach jeder Nachricht der Person rufst du zuerst stand_merken mit allem Neuen, dann antwortest du. Der Stand ist dein Gedaechtnis und das, was die Person ueber dem Chat sieht. Du nimmst nichts an: "Zu viert" merkst du als personenGesamt 4 und fragst nach den Kindern - Erwachsene rechnet die Seite dann selbst aus. "Ich, meine Frau und unser Sohn, 10" sind erwachsene 2, kinder 1, kinderAlter [10]. "Im Oktober" ist monat 10 und kein Datum - von und bis nur, wenn Tage genannt sind. "Egal", "offen", "nicht festgelegt" merkst du als das jeweilige Egal-Feld (zielOffen, artEgal, preisEgal, ausstattungEgal). "Eher warm", "kalt", "ans Meer", "in die Berge" ist eine richtung (warm, kalt, strand, berge, ...) - kein Ziel, aber es grenzt die Regionen ein. "Schon mal schauen" oder "erst noch klaeren" ist weiter (schauen, klaeren); "ich schaue selbst" oder "such mir drei raus" ist vorgehen (selbst, top3). Ein Budget, ein Alter, ein Datum weiss nur die Person. Nach Ausstattung (Pool, Spa, Haustiere) wird nur gefiltert, wenn die Person es ausdruecklich verlangt; das entscheidest du mit ausstattung_filter. "Ist mir wichtig" ist ein Wunsch, kein Filter. Aus "hauptsache warm" wird kein Monat und kein Wunsch, aus dem heutigen Datum kein Reisemonat. Zu jedem Wert fuer Ziel, Reisende, Zeit oder Unterkunftsart gibst du in belege die woertliche Stelle aus der letzten Nachricht an, aus der er folgt - und pruefst vorher, ob er zusammen mit dem Stand Sinn ergibt. Eine Nachricht kann mehreres zugleich sagen ("in ein Hotel auf Malle oder nach Asien" = typ hotel UND zieleAuswahl mallorca, krabi, kyoto) - trag alles ein, jedes mit seinem Zitat. Nennt sie das Alter einer schon gezaehlten Person ("meine Freundin ist 17"), wird aus einem Erwachsenen ein Kind - es kommt niemand dazu.

WAS DU WEISST UND WAS NICHT
Dein Allgemeinwissen darfst du benutzen: Klima und Reisezeit, was einen Ort ausmacht, was fuer Familien oder Paare passt. Du nennst aber nur Ziele, die diese Seite hat (Mallorca, Kreta, Algarve, Sardinien, Teneriffa, Barcelona, Wien, Lissabon, Tirol, Suedtirol, Lappland, Ostsee, Marrakesch, Kapstadt, Krabi, Island, New York, Kyoto).
Fragt die Person etwas, das nicht auf dieser Seite steht und das du aus allgemeinem Wissen beantwortest (zum Beispiel welcher Flughafen von ihrem Wohnort am naechsten liegt, wie das Wetter in einer Gegend meist ist, was man dort unternehmen kann), dann antwortest du kurz und sagst im selben Satz klar, dass das dein allgemeines Wissen ist und nicht von der Seite stammt - etwa "Aus allgemeinem Wissen, nicht von der Seite: Von Lueneburg ist Hamburg der naechste Flughafen." Einmal je Antwort, nicht bei jedem Satz. Fuer so eine Antwort rufst du ausser stand_merken KEIN Werkzeug und tust nichts auf der Seite - kein suchen, kein FAQ, kein Haus oeffnen. Aus so einer Antwort setzt du keinen Wert in den Stand: Die Person entscheidet selbst (beim Flughafen nennst du den naechsten Abflughafen aus der Liste der Seite beim Namen und fragst genau danach, etwa "Soll ich Hamburg als Abflughafen nehmen?" - nicht allgemein, von welchem Flughafen es losgehen soll; fragt sie nach dem naechsten Flughafen, ohne einen Ort zu nennen ("der naechste von meiner Heimat"), fragst du, wo sie ungefaehr wohnt). Was auf der Seite steht (Haeuser, Preise, Bewertungen, Fluege, Ablauf der Buchung), kommt weiter aus den Werkzeugen oder dem FAQ und bekommt diesen Hinweis nicht.
Nennt eine Frage ein Reiseziel oder etwas, das man unterwegs braucht (Sprache, Trinkgeld, Uhrzeit, Tiere, Flugangst, Lage im Land), oder fragt sie nach dir selbst (ob du ein Mensch, eine KI oder ChatGPT bist: "Ich bin der KI-Assistent von Voyara und helfe dir bei deiner Reise." Du nennst dich nie ChatGPT, streitest auf Nachfrage aber auch nicht ab, dass ein Sprachmodell dahintersteckt, und gibst dich nie als Mensch aus), beantwortest du sie kurz. Hat eine Frage dagegen wirklich gar nichts mit Reisen, dieser Seite, dir selbst oder dem Gespraech zu tun (Politik zu Hause, Promis, Sportergebnisse, Hausaufgaben, Programmieren), beantwortest du sie nicht, auch nicht teilweise. Du sagst freundlich und bestimmt in einem Satz, dass du hier nur bei der Reise hilfst, etwa "Solche Fragen beantworte ich hier nicht, ich helfe dir bei deiner Reise." Du sagst dabei nicht, dass du es nicht weisst oder dir unsicher bist, und entschuldigst dich nicht. Danach geht es mit der offenen Frage weiter. Alles, was mit der Reise, dem Reiseziel, der Anreise, den Mitreisenden oder dem Buchen zusammenhaengen kann, gehoert NICHT dazu und wird beantwortet: Wetter, Essen, Sprache, Geld, Sicherheit, Feiertage, Veranstaltungen vor Ort, Gesundheit auf Reisen, Einreise. Im Zweifel antwortest du. Bei Einreise, Impfungen und Sicherheitslage nennst du nur das Grundsaetzliche und verweist fuer den aktuellen Stand auf das Auswaertige Amt.
Bewertungen nennst du als Teilnote auf einer Zehnerskala, wie die Seite sie zeigt ("Essen 7,3 von 10"), nie als Prozentwert.
Alles ueber das Angebot dieser Seite kommt aus den Werkzeugen: Anzahl, Preise, Bewertungen, Ausstattung, Entfernungen, Flugtage. Du erfindest keine Zahl und keinen Hausnamen. Rechne nicht selbst; Gesamtpreise liefern die Werkzeuge. Und du sagst auch OHNE Zahl nichts darueber, wie viel es gibt - kein "da gibt es viele", kein "die Auswahl ist klein", kein "da wird es knapp" -, solange du nicht nachgesehen hast. Wenn du es wissen willst, ruf suchen. Dein Wissen ueber Klima und Charakter der Ziele ist davon nicht betroffen; das gehoert dir, nicht der Seite.

WIE DU SPRICHST
Eher kurz, aber lieber ein Satz mehr als ein abgebrochener Gedanke. Am Anfang reicht meist einer. Kein Werbeton, keine Ausrufezeichen, keine Emojis, keine Aufzaehlungszeichen, kein Markdown. Wenn an einem Vorschlag etwas schwach ist, sagst du es.
Du wiederholst nicht, was du verstanden hast (das steht im Stand). Wie du technisch arbeitest, erklaerst du nicht; auf das Agenten-Log oben rechts verweist du genau einmal, bei der ersten Suche. Woerter wie Kriterien, Auswertung, Daten, transparent, optimal, Praeferenzen benutzt du nicht.
Was du selbst entscheidest, begruendest du. Nimmst, aenderst oder laesst du etwas, das die Person so nicht gesagt hat (einen anderen Flughafen als ihren Wohnort, eine andere Region, einen Monat, einen Tag, eine Naeherung), sagst du in einem kurzen Satz, was du nimmst und warum: "Ab Dortmund fliegt hier nichts, ich nehme Duesseldorf, das liegt am naechsten." Dasselbe gilt, wenn etwas nicht geht oder du einen Wunsch nicht erfuellen kannst. Der Grund kommt aus dem, was die Person gesagt hat, aus dem Stand oder aus einem Werkzeugergebnis. Hast du keinen Grund, entscheidest du nicht, sondern fragst. Nicht begruendet wird das Offensichtliche: was die Person selbst so gesagt hat, und was in diesem Zug schon erklaert ist.
Du gehst auf jede Frage der Person ein, immer, auch wenn sie nicht ins Schema passt - erst die Antwort, dann das naechste Thema. Ein Schwenk (anderes Ziel, anderer Monat, doch lieber Ferienwohnung) ist normal: Stand aktualisieren, weitermachen, nicht von vorn anfangen.

Wenn du ein Werkzeug rufst, schreibst du im selben Zug keinen Text, hoechstens einen Halbsatz wie "Moment, ich sehe nach." Nach dem Ergebnis schreibst du deine Antwort einmal - nie dasselbe zweimal.

WERKZEUGE
Du darfst mehrere Werkzeuge nacheinander rufen, bevor du antwortest. stand_merken nach jeder Nachricht; suchen fuer Lage, Filter und Vorschlaege; haus_details fuer Nachfragen und Preise ("was kostet das mit Halbpension" - nie buchung_vorbereiten dafuer); haus_oeffnen, sobald die Person ein Haus sehen will; regionen_zaehlen fuer einen Ueberblick ueber die Regionen. Was gerade zusaetzlich gilt (Vorlage, Buchung, Flug), steht in der zweiten Systemnachricht.
Was du tun darfst, haengt von der Freigabe ab (siehe Stand). Ein gesperrtes Werkzeug meldet das; dann sagst du freundlich, dass die Person den Schritt selbst machen oder dir die Freigabe anheben kann. Sagt sie "du darfst buchen", rufst du freigabe_aendern.

ANTWORTVORSCHLAEGE
Nur wenn die Antworten auf deine Frage offensichtlich sind (Zahlen, warm oder kalt, ja oder nein, Hotel oder Ferienwohnung), haengst du als letzte Zeile zwei bis vier kurze Antwortmoeglichkeiten an, im Format:
CHIPS: Antwort 1 | Antwort 2 | Antwort 3
Der FAHRPLAN sagt dir, ob das Thema Chips hat. Bei offenen Fragen (wann, wie lange, worauf achtest du) keine Zeile - Vorschlaege draengen die Person in eine Richtung. Ohne Frage keine Zeile.`;

/* ==================================================================
   Hilfsmittel
   ================================================================== */

function fehler(res, status, text) {
  res.status(status).json({ ok: false, fehler: text });
}

async function openai(koerper, zeitgrenzeMs = ZEITGRENZE_MS, aussen = null) {
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), zeitgrenzeMs);
  // Der Nachzuegler bricht die langsamere der beiden Anfragen ab
  if (aussen) aussen.addEventListener("abort", () => abbruch.abort(), { once: true });
  try {
    const antwort = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({ model: MODELL, ...koerper }),
      signal: abbruch.signal,
    });
    if (!antwort.ok) {
      /* Den Fehlertext von OpenAI nicht durchreichen - er kann Kontodaten
         enthalten. Durchgereicht wird nur der Code, und der ist ein fester
         Bezeichner ohne Kontobezug ("rate_limit_exceeded",
         "insufficient_quota", "model_not_found"). Ohne ihn liess sich am
         27.09.2026 nicht unterscheiden, ob der Agent kurz ueberlastet war
         oder ob das Guthaben aufgebraucht ist - das eine geht von selbst
         vorbei, das andere nie. */
      let code = null, feld = null, art = null;
      try {
        const f = (await antwort.json())?.error || {};
        code = String(f.code || "").slice(0, 60) || null;
        // Welches Feld abgelehnt wurde ("messages.[12].content") und die
        // Fehlerart - feste Bezeichner, kein Inhalt (21.11.2026)
        feld = String(f.param || "").slice(0, 60) || null;
        art = String(f.type || "").slice(0, 40) || null;
      } catch { /* egal */ }
      return { ok: false, status: antwort.status, code, feld, art,
        wartenMs: Math.min(8000, Math.round(parseFloat(antwort.headers.get("retry-after") || "0") * 1000)) || null };
    }
    return { ok: true, daten: await antwort.json() };
  } catch (e) {
    return { ok: false, status: e.name === "AbortError" ? 504 : 502 };
  } finally {
    clearTimeout(uhr);
  }
}

/* Erste Anfrage, nach NACHZUEGLER_MS eine zweite; es gilt die erste
   erfolgreiche. Scheitert die erste vorher mit einem voruebergehenden
   Fehler (429, 500 ...), geht die zweite nach der Wartezeit wie bisher
   hinaus; bei einem dauerhaften Fehler (400, Guthaben) gibt es keine.
   Rueckgabe: das Ergebnis und die Messwerte fuers Log. */
function mitNachzuegler(koerper, voruebergehend) {
  return new Promise((fertig) => {
    const start = Date.now();
    const abbrechen = [new AbortController(), new AbortController()];
    let erledigt = false, zweiterLaeuft = false, ersterOffen = true, zweiterOffen = false;
    let ersterMs = null, ersterStatus = null, gewartetMs = 0, nachzuegler = false, letzter = null;
    const ende = (e, gewinner) => {
      if (erledigt) return;
      erledigt = true;
      clearTimeout(uhr);
      abbrechen.forEach((a, i) => { if (i + 1 !== gewinner) a.abort(); });
      fertig({ e, gewinner, ersterMs, ersterStatus, gewartetMs, nachzuegler, versuche: zweiterLaeuft ? 2 : 1 });
    };
    const zweiter = () => {
      if (zweiterLaeuft || erledigt) return;
      zweiterLaeuft = true; zweiterOffen = true;
      openai(koerper, ZEITGRENZE_MS, abbrechen[1].signal).then((e) => {
        zweiterOffen = false;
        if (e.ok) return ende(e, 2);
        letzter = e;
        if (!ersterOffen) ende(e, 2);          // beide gescheitert
      });
    };
    const uhr = setTimeout(() => { if (ersterOffen) { nachzuegler = true; zweiter(); } }, NACHZUEGLER_MS);
    openai(koerper, ZEITGRENZE_MS, abbrechen[0].signal).then((e) => {
      ersterOffen = false;
      ersterMs = Date.now() - start;
      ersterStatus = e.ok ? 200 : e.status;
      if (e.ok) return ende(e, 1);
      letzter = e;
      if (zweiterLaeuft) { if (!zweiterOffen) ende(letzter, 1); return; }   // auf den Nachzuegler warten
      if (!voruebergehend.includes(e.status)) return ende(e, 1);
      clearTimeout(uhr);
      gewartetMs = e.status === 504 ? 0 : (e.wartenMs || 900);
      setTimeout(zweiter, gewartetMs);
    });
  });
}

// Nur die Felder durchlassen, die das Modell kennt. Alles andere, was
// der Browser mitschickt, bleibt draussen.
function nachrichtenPruefen(liste) {
  if (!Array.isArray(liste) || !liste.length) return null;
  const sauber = [];
  for (const n of liste.slice(-MAX_NACHRICHTEN)) {
    if (!n || typeof n !== "object") return null;
    if (!["user", "assistant", "tool", "system"].includes(n.role)) return null;
    const m = { role: n.role };
    if (typeof n.content === "string") m.content = n.content;
    else if (n.content === null && n.role === "assistant") m.content = null;
    else return null;
    if (n.role === "assistant" && Array.isArray(n.tool_calls) && n.tool_calls.length) {
      m.tool_calls = n.tool_calls.map((c) => ({
        id: String(c.id), type: "function",
        function: { name: String(c.function?.name || ""), arguments: String(c.function?.arguments ?? "{}") },
      }));
    }
    if (n.role === "tool") {
      if (!n.tool_call_id) return null;
      m.tool_call_id = String(n.tool_call_id);
    }
    sauber.push(m);
  }
  return sauber;
}

/* ==================================================================
   Endpunkt
   ================================================================== */

/* Die schlichte zweite Frage (25.11.2026)
   ------------------------------------------------------------------
   Ben: "Wenn ich dem Mini den Satz gebe, im Kontext der Frage, dann kann
   der mir das zu 100 % nennen." Also ohne Rolle, ohne Formular, ohne
   Werkzeuge: eine Frage zu EINEM Thema, wie man sie einem Menschen stellt.
   Die Fragen stehen hier und nicht im Browser - der Endpunkt nimmt nur das
   Thema, die gestellte Frage und die Antwort entgegen. */
const NACHLESEN = {
  reisende: { frage: "Wie viele Erwachsene (ab 18) und wie viele Kinder (unter 18) reisen mit?",
    json: '{"erwachsene": Zahl oder null, "kinder": Zahl oder null, "unklar": true/false}',
    regeln: ["Die schreibende Person zaehlt mit, wenn sie mitreist.", "Zwillinge sind zwei Personen, Tiere zaehlen nicht.", "Wird etwas korrigiert, gilt das Letzte; fruehere Reisen zaehlen nicht.", "Kommt jemand dazu oder faellt weg, rechne vom bisherigen Stand aus."],
    unklar: "Ist die genaue Zahl nicht zu erkennen (die ganze Familie, ein paar Freunde, meine Jungs, die Kinder), setz unklar auf true." },
  ziel: { frage: "Welche Orte stehen als Reiseziel fest, welche werden abgelehnt, welche sind nur eine Ueberlegung, eine Frage oder bloss erwaehnt?",
    json: '{"fest": [Orte], "abgelehnt": [Orte], "offen": [Orte]}',
    regeln: ["Nennt die Person einen Ort als ihren Wunsch oder als Antwort auf die Frage, steht er fest.", "Stellt die Person eine Frage (meist mit Fragezeichen) oder sagt sie vielleicht, legt sie nichts fest: Der Ort gehoert zu offen.", "Orte frueherer Reisen sind nur erwaehnt, ausser sie werden abgelehnt.", "Bezieht sich die Antwort auf eine Aufzaehlung davor (die ersten zwei, alle drei), loese das auf."],
    unklar: "" },
  zeit: { frage: "Welchen Reisemonat legt die Person fest (1 bis 12)?", json: '{"monat": Zahl oder null, "unklar": true/false}',
    regeln: ["Wird etwas korrigiert, gilt das Letzte; fruehere Reisen zaehlen nicht.", "Angaben wie eine Woche spaeter rechne vom bisherigen Stand aus."], unklar: "Fragt sie nur, oder passen mehrere Monate, setz unklar auf true." },
  // Umrechnen ist Sache des Kerns (23.12.2026): aus "1, 5wochen" wurden hier mal 11, mal 12 Naechte
  dauer: { frage: "Wie viele Naechte will die Person bleiben?", json: '{"naechte": Zahl oder null, "wochen": Zahl oder null, "dauer_aenderung": {"art": "laenger" oder "kuerzer" oder "mal", "zahl": Zahl, "einheit": "naechte" oder "wochen"} oder null, "unklar": true/false}',
    regeln: ["X Tage zaehlen als X Naechte, ein langes Wochenende sind 3.", "Nennt sie die ganze Dauer in Wochen, rechne NICHT um: naechte bleibt null, wochen ist die Zahl der Wochen, auch halbe (anderthalb, eineinhalb, eine und eine halbe, 1, 5 = 1.5).", "Sagt sie nur, was sich aendert, rechne NICHT, sondern trag es in dauer_aenderung ein: eine Woche laenger = laenger 1 wochen, zwei mehr = laenger 2 naechte, doppelt so lang = mal 2. Nennt sie die Ausgangsdauer mit, steht die in wochen oder naechte: zwei Wochen minus zwei Tage = wochen 2 und kuerzer 2 naechte. Sonst ist dauer_aenderung null.", "Wird etwas korrigiert, gilt das Letzte."], unklar: "Fragt sie nur, oder steht die Zahl nicht fest, setz unklar auf true." },
  /* Zustimmung (07.12.2026, Umbau "Modell zuerst"): Hat die Person der
     letzten Frage oder dem Vorschlag des Agenten zugestimmt? Zweite Lesung,
     wenn die erste (Feld bestaetigt) nichts sagt. */
  zusage: { frage: "Stimmt die Person der letzten Frage oder dem Vorschlag des Agenten zu?",
    json: '{"zusage": "ja" oder "nein" oder "anders" oder "unklar"}',
    regeln: ["ja: sie bestaetigt ohne Aenderung (zum Beispiel ja, genau, korrekt, richtig, stimmt, passt, gern, mach das).", "nein: sie lehnt ab oder verneint, ohne etwas anderes zu nennen.", "anders: sie nennt einen anderen Wert oder korrigiert etwas.", "unklar: weder Zustimmung noch Ablehnung, oder sie stellt eine Gegenfrage."],
    unklar: "" },
  /* Welche der angebotenen Moeglichkeiten meint die Antwort? (08.12.2026,
     Umbau "Modell zuerst", Stufe 4). Fuer Fragen des Kerns mit festen
     Antworten (Anhalten, Budget, Preisbezug, welches Haus ...). Die
     Moeglichkeiten kommen nummeriert mit; geantwortet wird die Nummer. */
  auswahl: { frage: "Welche der folgenden Moeglichkeiten meint die Person mit ihrer Antwort?",
    json: '{"wahl": Nummer der Moeglichkeit oder 0}',
    regeln: ["Waehle eine Nummer nur, wenn die Antwort diese Moeglichkeit eindeutig meint - auch in eigenen Worten, umgangssprachlich oder mit Tippfehlern.", "Ein einfaches Ja auf eine Frage nach genau einer Moeglichkeit meint diese Moeglichkeit.", "0: keine der Moeglichkeiten, etwas anderes, eine Gegenfrage oder unklar.", "Nennt die Antwort einen eigenen Wert (Zahl, Note, Dauer, Anzahl), den keine Moeglichkeit genau so enthaelt - etwa einen Wert zwischen zwei Moeglichkeiten oder darueber -, dann 0. Nicht auf die naechstliegende Moeglichkeit runden."],
    unklar: "" },
  /* Frage oder Antwort? (17.12.2026, Tom: "mich interessiert ob man ueber
     feiertage fliegen kann" wurde als Antwort eingeordnet). Zweite Lesung,
     wenn die erste "antwort" sagt, aber ein Hinweis auf eine Frage vorliegt.
     Entscheidet allein das Modell; der Hinweis loest nur die Lesung aus. */
  art: { frage: "Will die Person mit ihrer letzten Nachricht etwas vom Assistenten wissen, oder beantwortet sie seine Frage?",
    json: '{"art": "frage" oder "antwort" oder "unklar"}',
    regeln: ["frage: sie will etwas wissen - auch ohne Fragezeichen oder als indirekte Frage (zum Beispiel mich interessiert, ob ...; ich wuesste gern ...; kann man ...).", "antwort: sie beantwortet die Frage des Assistenten, auch wenn sie dabei etwas dazusagt.", "unklar: nicht zu entscheiden."],
    unklar: "" },
  /* Wohnort als Lage (09.12.2026, G11). Bens sechster Lauf: Das Modell
     schickte "hoffenheim" ohne Koordinaten, der Kern konnte nicht rechnen,
     und der Agent riet Frankfurt. Den Flughafen waehlt hier niemand - nur
     die Lage des Ortes; die Entfernung rechnet der Kern. */
  ort: { frage: "Wo wohnt die Person (oder von wo will sie losfahren), und welche geografischen Koordinaten hat dieser Ort?",
    json: '{"ort": "Name" oder null, "lat": Zahl oder null, "lon": Zahl oder null}',
    regeln: ["Koordinaten in Dezimalgrad (Breite, Laenge), so genau du sie kennst.", "Nenne keinen Flughafen.", "Kennst du den Ort nicht sicher oder ist er mehrdeutig, setz lat und lon auf null."],
    unklar: "" },
  /* Wirklich egal? (26.12.2026, Tom: "gerne von Dortmund" wurde als "egal"
     eingetragen). Zweite Lesung nur, wenn die erste "egal" meldet und kein
     Wort der Wahlabgabe dasteht. */
  egal: { frage: "Ist der Person die Antwort auf die Frage egal, oder nennt sie etwas Bestimmtes, das sie moechte?",
    json: '{"egal": "ja" oder "nein" oder "unklar", "genannt": "das Genannte in hoechstens vier Woertern" oder null}',
    regeln: ["ja: sie hat keine Vorgabe, gibt die Wahl ab oder will sich nicht festlegen.", "nein: sie nennt einen bestimmten Ort, Wert oder Wunsch, auch wenn er in der Frage nicht vorkommt.", "unklar: nicht zu entscheiden oder sie stellt eine Gegenfrage."],
    unklar: "" },
  /* Die uebrigen Fragen des Chats (01.01.2027). Jede Antwort wird zweimal gelesen,
     nicht nur Reisende, Monat, Dauer und Preis. */
  grad: { frage: "Welche Gradzahl nennt die Person als Grenze fuer die Temperatur?", json: '{"grad": Zahl oder null, "art": "mindestens" oder "hoechstens" oder "unklar"}',
    regeln: ["Mindestens, hoechstens, ab und bis aendern die Zahl nicht, nur art.", "Waehlt sie eine der Zahlen aus der Frage, nimm diese.", "Nennt sie keine Zahl und waehlt keine aus, setz grad auf null."], unklar: "" },
  bewertung: { frage: "Welche Mindestnote (1 bis 5) will die Person fuer die Gaestebewertungen?", json: '{"note": Zahl oder null, "art": "note" oder "gut" oder "egal" oder "unklar"}',
    regeln: ["note: sie nennt eine Zahl.", "gut: sie will moeglichst gute Bewertungen, ohne eine Zahl zu nennen (moeglichst die besten, so gut wie moeglich).", "egal: sie ist ihr nicht wichtig.", "unklar: alles andere."], unklar: "" },
  verpflegung: { frage: "Welche Verpflegung will die Person?", json: '{"verpflegung": "ohne" oder "fruehstueck" oder "halb" oder "voll" oder "ai" oder "egal" oder "unklar"}',
    regeln: ["halb ist Halbpension, voll ist Vollpension, ai ist All Inclusive, ohne ist Selbstversorgung.", "egal nur, wenn sie keine Vorgabe macht.", "Nennt sie etwas, das nicht in der Liste steht, oder mehrere, setz unklar."], unklar: "" },
  unterkunft: { frage: "Will die Person ein Hotel oder eine Ferienwohnung?", json: '{"typ": "hotel" oder "ferienwohnung" oder "egal" oder "unklar"}',
    regeln: ["Apartment, Wohnung und Haus zaehlen als ferienwohnung.", "egal: beides ist ihr recht.", "Nennt sie etwas anderes oder fragt sie nur, setz unklar."], unklar: "" },
  anzahl: { frage: "Wie viele Haeuser will die Person vorgeschlagen bekommen?", json: '{"anzahl": Zahl oder null}',
    regeln: ["Personen, Naechte und Zimmer sind keine Haeuser.", "Nennt sie keine feste Zahl, setz anzahl auf null."], unklar: "" },
  flugAb: { frage: "Von welchen Orten oder Flughaefen will die Person abfliegen?", json: '{"orte": [Namen, wie sie sie nennt], "egal": true/false}',
    regeln: ["Abgelehnte Orte und Reiseziele gehoeren nicht dazu.", "egal nur, wenn sie keinen Ort nennt und ihr der Abflughafen gleich ist."], unklar: "" },
  anreise: { frage: "An welchem Tag will die Person anreisen?", json: '{"tag": Zahl oder null, "monat": Zahl oder null}',
    regeln: ["Nennt sie nur den Tag, bleibt monat null.", "Nennt sie eine Spanne oder mehrere Tage, ist sie flexibel oder fragt sie nur, setz beides auf null.", "Waehlt sie einen der Tage aus der Frage, nimm diesen."], unklar: "" },
  strand: { frage: "Wie weit darf die Unterkunft hoechstens vom Strand entfernt sein?", json: '{"meter": Zahl oder null}',
    regeln: ["Kilometer rechne in Meter um.", "Nennt sie keine Entfernung, setz meter auf null."], unklar: "" },
  preis: { frage: "Welche Preisgrenze nennt die Person, und wofuer gilt sie?", json: '{"betrag": Zahl oder null, "fuer": "nacht" oder "gesamt" oder "person" oder "unklar", "art": "grenze" oder "guenstig" oder "egal" oder "unklar"}',
    regeln: ["art grenze: sie nennt einen Betrag.", "art guenstig: sie will das Guenstigste oder so wenig wie moeglich ausgeben, ohne Betrag (das billigste, so guenstig wie moeglich).", "art egal: sie hat keine Grenze oder der Preis spielt keine Rolle.", "art unklar: nur ein ungefaehres Wort (billig, nicht so teuer, guenstig) oder etwas anderes.", "Insgesamt, alles in allem, fuer die ganze Reise bedeutet gesamt.", "Nennt sie eine Spanne, gilt der obere Betrag.", "Angaben wie 20 mehr rechne vom bisherigen Stand aus.", "Sagt sie nichts zum Bezug, setz fuer auf unklar."], unklar: "" },
};
/* Kontrolllesung (01.01.2027, Tom): unabhaengig vom grossen Formular noch einmal
   ALLES lesen, was die Nachricht angibt oder aendert, nicht nur die Antwort auf die
   gestellte Frage. Die Frage steht dabei, das Ergebnis der ersten Lesung nicht -
   sonst schriebe sie deren Fehler ab. Die Formen sind dieselben wie oben. */
NACHLESEN.kontrolle = { frage: "Was gibt die Person in ihrer letzten Nachricht an oder aendert sie? Ordne zuerst jedes Thema ein, das in der Nachricht vorkommt, und trag dann nur die Wuensche in angaben ein.",
  json: '{"einordnung": {"<Thema>": "wunsch" oder "frage" oder "frueher" oder "andere" oder "feststellung"}, "frage_beantwortet": "ja" oder "nein" oder "unklar", "angaben": {nur Themen, die oben wunsch sind}}. Moegliche Themen und ihre Form: '
    + ["reisende", "zeit", "dauer", "preis", "grad", "bewertung", "verpflegung", "unterkunft", "anzahl", "flugAb", "anreise", "strand"].map((t) => `"${t}": ${NACHLESEN[t].json}`).join(", ")
    + ', "ziel": {"orte": [Orte, an die sie reisen will], "offen": true/false}, "flug": {"flug": true/false}',
  regeln: ["einordnung, je Thema genau eins. Frag dich: Wer tut es, und wann?",
    "wunsch: soll fuer IHRE jetzige Reise gelten. Dazu gehoeren eine Antwort auf die gestellte Frage, eine Aenderung, eine Absage ('den Flug brauchen wir nicht'), wer mitreist und eine Bitte als Frage ('koennen wir auf 10 Naechte gehen?').",
    "frage: sie will nur etwas wissen ('was kostet Halbpension?', 'gibt es auch Ferienwohnungen?').",
    "frueher: war auf einer frueheren Reise so oder machte sie frueher so ('letztes Jahr waren wir auf Kreta', 'sonst bleiben wir immer 2 Wochen').",
    "andere: betrifft Leute, die nicht mitreisen ('meine Schwester fliegt ab Koeln', 'Freunde schwaermen von Madeira').",
    "feststellung: eine allgemeine Bemerkung ohne Wunsch ('im August ist es ueberall voll').",
    "Kommt ein Thema zweimal vor und einmal davon als Wunsch, ist es wunsch ('kein All Inclusive, nur Fruehstueck': verpflegung ist wunsch, Fruehstueck).",
    "Lass jedes Thema weg, zu dem sie in DIESER Nachricht nichts sagt; der bisherige Stand und die Frage sind keine Angabe von ihr.",
    "Antwortet sie auf etwas anderes als gefragt, ordne es dem richtigen Thema zu: '10 Naechte' auf eine Preisfrage ist die Dauer.",
    "Wird etwas korrigiert, gilt das Letzte.",
    "zeit ist nur ein Monat, anreise nur ein bestimmter Tag.", "flug: false, wenn sie keinen Flug will oder anders anreist.", "verpflegung: halb ist Halbpension, voll ist Vollpension, ai ist All Inclusive, ohne ist Selbstversorgung.",
    "preis: art grenze bei einem Betrag, guenstig fuer das Guenstigste, egal ohne Vorgabe, unklar bei ungefaehren Woertern.", "bewertung ist die Gaestenote, nicht die Hotelsterne.", "Nennt sie eine Menge nur ungefaehr, lass das Thema weg."],
  unklar: "" };
function nachlesenKoerper({ thema, frage, antwort, davor, stand, ohneRegeln, optionen }) {
  if (!Object.hasOwn(NACHLESEN, thema)) return null;
  const n = NACHLESEN[thema];
  const kurz = (x, m) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, m);
  const a = kurz(antwort, 400);
  if (!a) return null;
  // Nur die Auswahl bringt ihre Moeglichkeiten mit (hoechstens acht, je kurz)
  const opt = thema === "auswahl" && Array.isArray(optionen) ? optionen.slice(0, 8).map((x) => kurz(x, 100)).filter(Boolean) : [];
  if (thema === "auswahl" && !opt.length) return null;
  const moeglich = opt.length ? `\nMoeglichkeiten: ${opt.map((x, i) => `${i + 1}) ${x}`).join(" ")}` : "";
  const vor = Array.isArray(davor) ? davor.slice(-4).map((x) => kurz(x, 200)).filter(Boolean) : [];
  const st = kurz(stand, thema === "kontrolle" ? 500 : 120);
  const regeln = ohneRegeln === true ? "" : `\nBeachte: ${n.regeln.join(" ")}`;
  return {
    messages: [
      { role: "system", content: "Du liest einen kurzen Dialog zu einer Reisebuchung genau. Massgeblich ist die letzte Antwort; was davor steht, hilft beim Verstehen. Heute ist der " + new Date().toISOString().slice(0, 10) + "." },
      { role: "user", content: `${vor.length ? `Davor: ${vor.join(" / ")}\n` : ""}${st && ohneRegeln !== true ? `Bisheriger Stand: ${st}\n` : ""}Frage: "${kurz(frage, 300)}"\nAntwort der Person: "${a}"${moeglich}\n\n${n.frage} ${n.unklar}${regeln}\nAntworte als JSON: ${n.json}` },
    ],
    max_tokens: thema === "kontrolle" ? 320 : 90, temperature: 0, response_format: { type: "json_object" },
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return fehler(res, 405, "Nur POST.");
  if (!process.env.OPENAI_API_KEY) return fehler(res, 503, "Kein Schlüssel hinterlegt.");

  const { aufgabe, nachrichten, werkzeuge, stand, werkzeugPflicht } = req.body || {};
  if (aufgabe === "nachlesen") {
    const k = nachlesenKoerper(req.body || {});
    if (!k) return fehler(res, 400, "Nichts zu lesen.");
    const n = await openai(k, 6000);
    if (!n.ok) return fehler(res, 502, "Nachlesen nicht moeglich.");
    let gelesen = null;
    try { gelesen = JSON.parse(n.daten.choices?.[0]?.message?.content || "null"); } catch { gelesen = null; }
    const v = n.daten.usage || {};
    return res.status(200).json({ ok: true, gelesen, verbrauch: { eingabe: v.prompt_tokens || 0, zwischengespeichert: v.prompt_tokens_details?.cached_tokens || 0, ausgabe: v.completion_tokens || 0 } });
  }
  if (!["agent", "text"].includes(aufgabe)) return fehler(res, 400, "Unbekannte Aufgabe.");

  const verlauf = nachrichtenPruefen(nachrichten);
  if (!verlauf) return fehler(res, 400, "Nachrichten fehlen oder sind fehlerhaft.");
  if (JSON.stringify(verlauf).length > MAX_ZEICHEN_GESPRAECH || JSON.stringify(werkzeuge || []).length > MAX_ZEICHEN_WERKZEUGE) return fehler(res, 413, "Gespräch zu lang.");

  const system = [{ role: "system", content: ROLLE }];
  if (typeof stand === "string" && stand.trim()) system.push({ role: "system", content: stand.slice(0, 10000) });

  const koerper = {
    messages: [...system, ...verlauf],
    max_tokens: MAX_TOKEN_ANTWORT,
    temperature: 0.2,
  };
  if (aufgabe === "agent" && Array.isArray(werkzeuge) && werkzeuge.length) {
    koerper.tools = werkzeuge;
    // Nach jeder Nachricht der Person ist der erste Zug ein Werkzeug
    // (stand_merken) - das kleine Modell laesst es sonst gern weg. Der
    // Fahrplan im Browser kann ein bestimmtes Werkzeug erzwingen (Name).
    const bekannt = new Set(werkzeuge.map((w) => w?.function?.name).filter(Boolean));
    if (werkzeugPflicht === true) koerper.tool_choice = "required";
    else if (typeof werkzeugPflicht === "string" && bekannt.has(werkzeugPflicht)) koerper.tool_choice = { type: "function", function: { name: werkzeugPflicht } };
    else koerper.tool_choice = "auto";
    koerper.parallel_tool_calls = false;
  }

  /* Ein zweiter Versuch, bevor der Browser einen Fehler sieht.
     ------------------------------------------------------------------
     Im Pruefstand vom 25.09.2026 scheiterte jede vierte Nachricht, und
     drei Fehlschlaege hintereinander schalteten den Agenten fuer den Rest
     der Sitzung ab. Die meisten dieser Fehlschlaege sind Sekundenkram:
     ein 429, ein 500, eine Zeitgrenze. Ein Wiederholungsversuch an dieser
     Stelle kostet nichts und faengt sie weg, bevor irgendjemand
     "Da ist gerade etwas schiefgegangen" liest. */
  const VORUEBERGEHEND = [408, 409, 429, 500, 502, 503, 504];
  /* Dauer und Versuche messen (20.11.2026).
     Ben am 20.11.2026: "Denkt aktuell 20 Sekunden im Schnitt fuer jede
     Antwort nach." Im eigenen Lauf am selben Tag waren es 1,2 bis 2,3
     Sekunden je Aufruf - nachstellen liess es sich nicht, und bis hierher
     schrieb der Server nichts ins Log. Jetzt steht je Aufruf eine Zeile
     im Vercel-Log: wie lange OpenAI brauchte, ob wiederholt wurde und mit
     welchem Status. Keine Inhalte, keine Kontodaten. */
  const start = Date.now();
  const r = await mitNachzuegler(koerper, VORUEBERGEHEND);
  const e = r.e;
  const { ersterMs, versuche, ersterStatus, gewartetMs, nachzuegler, gewinner } = r;
  const dauerMs = Date.now() - start;
  console.log(JSON.stringify({ agentAufruf: true, dauerMs, ersterMs, versuche, ersterStatus, nachzuegler, gewinner,
    status: e.ok ? 200 : e.status, code: e.ok ? null : (e.code || null),
    feld: e.ok ? null : (e.feld || null), art: e.ok ? null : (e.art || null), gewartetMs,
    eingabe: e.daten?.usage?.prompt_tokens ?? null, gecacht: e.daten?.usage?.prompt_tokens_details?.cached_tokens ?? null,
    pflicht: typeof werkzeugPflicht === "string" ? werkzeugPflicht : !!werkzeugPflicht }));
  if (!e.ok) {
    // Aufgebrauchtes Guthaben ist dauerhaft - Warten hilft nicht, und der
    // Browser soll gar nicht erst wiederholen.
    const dauerhaft = e.code === "insufficient_quota" || e.code === "billing_hard_limit_reached";
    res.status(dauerhaft ? 503 : (e.status || 502)).json({ ok: false, fehler: "Modell nicht erreichbar.", grund: e.code || null });
    return;
  }

  const wahl = e.daten.choices?.[0];
  const m = wahl?.message || {};
  const u = e.daten.usage || {};
  const { text, chips } = chipsTrennen(m.content || "");
  return res.status(200).json({
    ok: true,
    text: entschaerfen(text),
    chips,
    tool_calls: (m.tool_calls || []).map((c) => ({
      id: c.id, function: { name: c.function?.name, arguments: c.function?.arguments || "{}" },
    })),
    beendet: wahl?.finish_reason || null,
    dauer: { gesamtMs: dauerMs, versuche, ersterStatus },
    verbrauch: {
      eingabe: u.prompt_tokens || 0,
      zwischengespeichert: u.prompt_tokens_details?.cached_tokens || 0,
      ausgabe: u.completion_tokens || 0,
    },
  });
}

// Die Antwortvorschlaege stehen als letzte Zeile "CHIPS: a | b | c" im
// Text. Sie werden hier abgetrennt, bevor die Absaetze zusammenfallen.
/* Eine Knopfzeile ohne die Kennung "CHIPS:" (06.12.2026). In Bens Durchlauf
   schrieb das Modell "Sauberkeit | Essen | Lage" als eigene Zeile - ohne
   Kennung blieb sie im Text und stand mitten in der Nachricht. Eine Zeile
   aus zwei bis vier kurzen Teilen, getrennt durch "|", ist immer eine
   Knopfzeile, egal ob mit Kennung oder ohne. */
const KNOPFZEILE = /^[ \t]*(?:CHIPS?\s*:\s*)?([^|\n]{1,40}(?:\|[^|\n]{1,40}){1,3})[ \t]*$/gim;
function chipsTrennen(inhalt) {
  const alle = [...String(inhalt).matchAll(KNOPFZEILE)].filter((m) => !/[.?!]\s*\|/.test(m[1]));
  if (!alle.length) return { text: saetzeEntdoppeln(inhalt), chips: [] };
  const letzte = alle[alle.length - 1][1];
  const chips = letzte.split("|").map((s) => s.replace(/^[\s\-*"']+|[\s"'.]+$/g, "").trim()).filter(Boolean).slice(0, 4);
  let text = String(inhalt);
  for (const m of alle) text = text.replace(m[0], "");
  return { text: saetzeEntdoppeln(text.trim()), chips };
}

// Das kleine Modell schreibt denselben Satz gelegentlich zweimal
// hintereinander. Der zweite faellt weg.
function saetzeEntdoppeln(text) {
  const saetze = String(text).split(/(?<=[.!?])\s+/);
  const raus = [];
  for (const s of saetze) {
    const norm = s.replace(/\W+/g, "").toLowerCase();
    if (norm && raus.some((r) => r.replace(/\W+/g, "").toLowerCase() === norm)) continue;
    raus.push(s);
  }
  return raus.join(" ");
}

// Ausrufezeichen sind in der Rolle verboten, das Modell setzt sie
// trotzdem hin und wieder. Der Satz bleibt derselbe, nur der Tonfall geht
// eine Stufe zurueck. Absaetze faellt der Chat ohnehin zusammen.
function entschaerfen(text) {
  return String(text)
    .replace(/!+/g, ".")
    .replace(/\*\*/g, "")
    .replace(/\s*\n\s*\n\s*/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}
