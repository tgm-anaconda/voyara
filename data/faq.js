/* Das FAQ - Grundwissen, auf das der Agent zugreifen kann.
   ==================================================================
   Der Nutzer am 02.10.2026: "Sollte es noch eine FAQ-Seite auf der
   Website geben, wo der Bot sich bei jeder moeglichen Frage bedienen
   kann? Das wuerde ich auf jeden Fall noch einbauen. Wo es wirklich
   unendlich viele Fragen gibt, wo der Bot dann entsprechend auch
   darauf antworten kann, dass er quasi ein grundlegendes Wissen in
   allen Bereichen bekommt. Was er nicht dauerhaft abrufen muss, denn
   sonst waere es ja auch zu komplex. Aber dass er sich dann mit einer
   Suche in diesem FAQ bedienen kann."

   Der zweite Grund ist der fuer die Erhebung wichtigere: Ohne FAQ
   beantwortet das Modell solche Fragen aus sich selbst, also aus
   Weltwissen ueber Reiseportale im Allgemeinen. Dann unterscheidet
   sich die Antwort zwischen zwei Teilnehmenden, ohne dass es jemand
   steuert oder auch nur sieht. Mit FAQ ist jede Antwort auf einen
   Eintrag zurueckfuehrbar, und was nicht darin steht, bleibt
   unbeantwortet - und wird als `faq_ohne_treffer` protokolliert.

   Jeder Eintrag traegt Stichworte. Danach sucht `faqSuchen`; die
   Themen gruppieren nur die Seite.
   ================================================================== */
const FAQ_THEMEN = [
  { id: "buchung", label: "Buchung und Bezahlung" },
  { id: "aendern", label: "Ändern und Stornieren" },
  { id: "unterkunft", label: "In der Unterkunft" },
  { id: "flug", label: "Flüge" },
  { id: "reisende", label: "Reisende, Kinder, Haustiere" },
  { id: "preise", label: "Preise und Gebühren" },
  { id: "seite", label: "Die Seite und der Assistent" },
  { id: "daten", label: "Daten und Sicherheit" },
];

/* Zahlen ueber den Katalog rechnet der Kern, nicht das Modell
   ==================================================================
   Gemeldet am 17.11.2026 aus einem Durchlauf: Auf "Wie viele Hotels
   bietet ihr auf der Seite an?" antwortete das Modell aus dem Kopf, und
   der Kern loeschte den Satz als unbelegte Behauptung. Uebrig blieb
   eine Antwort, die an der Frage vorbeiging.

   Gefragt war etwas, das der Kern genau weiss - er hat den Katalog vor
   sich. Also zaehlt er. Als Funktion und nicht als feste Zahl, damit die
   Antwort nicht veraltet, wenn der Katalog wieder waechst; am 09.11.
   ist er zuletzt umgebaut worden, und eine eingetippte Zahl waere seit
   dem falsch gewesen. */
function katalogZahlen() {
  const h = typeof HOTELS !== "undefined" ? HOTELS.length : 0;
  const w = typeof APARTMENTS !== "undefined" ? APARTMENTS.length : 0;
  const r = typeof ZIELE !== "undefined" ? ZIELE.length : 0;
  return { hotels: h, wohnungen: w, gesamt: h + w, regionen: r };
}

const FAQ = [
  /* ---------- Die Seite: wie viel es gibt ---------- */
  { id: "f-katalog-menge", thema: "seite", frage: "Wie viele Unterkünfte gibt es auf Voyara?",
    antwort: () => {
      const z = katalogZahlen();
      return `Insgesamt ${z.gesamt} Unterkünfte: ${z.hotels} Hotels und ${z.wohnungen} Ferienwohnungen, verteilt auf ${z.regionen} Regionen. Wie viele davon für deine Reise frei sind, hängt vom Zeitraum und von der Zahl der Reisenden ab - das zeigt dir die Suche.`;
    },
    stichworte: ["wie viele", "anzahl", "hotels", "unterkünfte", "unterkuenfte", "ferienwohnungen",
      "wohnungen", "häuser", "haeuser", "angebot", "auswahl", "umfang", "gross", "groß"] },
  { id: "f-katalog-regionen", thema: "seite", frage: "In welche Regionen kann ich reisen?",
    antwort: () => {
      const namen = typeof ZIELE !== "undefined" ? ZIELE.map((z) => z.name).join(", ") : "";
      return `Wir haben ${katalogZahlen().regionen} Regionen im Angebot: ${namen}. Was in deinem Reisezeitraum frei ist, zeigt dir die Suche.`;
    },
    stichworte: ["regionen", "länder", "laender", "ziele", "wohin", "destinationen", "gegenden",
      "welche orte", "reiseziele", "hinreisen", "überall", "ueberall", "angebotenen"] },

  /* ---------- Buchung und Bezahlung ---------- */
  { id: "f-buchung-ablauf", thema: "buchung", frage: "Wie läuft eine Buchung ab?",
    antwort: "Unterkunft aussuchen, Zeitraum und Reisende prüfen, Zimmer und Verpflegung wählen, Daten eingeben und bestätigen. Danach bekommst du eine Bestätigung per E-Mail. Zwischen Auswahl und Bestätigung kannst du jederzeit zurück.",
    stichworte: ["buchen", "buchung", "ablauf", "wie funktioniert", "reservieren", "bestellen"] },
  { id: "f-buchung-bestaetigung", thema: "buchung", frage: "Wann bekomme ich die Buchungsbestätigung?",
    antwort: "Per E-Mail: bei Kreditkarte sofort nach dem Abschluss, bei Lastschrift nach einem Werktag. Kommt nichts an, sieh im Spam-Ordner nach.",
    stichworte: ["bestätigung", "bestaetigung", "email", "mail", "voucher", "beleg"] },
  { id: "f-buchung-zahlung", thema: "buchung", frage: "Welche Zahlungsarten gibt es?",
    antwort: "Zwei: Kreditkarte mit sofortiger Bestätigung (dafür kommen 2 Prozent Kartengebühr dazu) oder Lastschrift ohne Gebühr, die Bestätigung kommt dann nach einem Werktag. Beides wählst du in der Kasse.",
    stichworte: ["zahlen", "zahlung", "bezahlen", "kreditkarte", "paypal", "lastschrift", "rechnung", "überweisung"] },
  { id: "f-buchung-anzahlung", thema: "buchung", frage: "Muss ich alles sofort bezahlen?",
    antwort: "Ja, der Gesamtbetrag wird mit der Buchung fällig. Eine Anzahlung oder Zahlung vor Ort bieten wir nicht an.",
    stichworte: ["anzahlung", "sofort", "raten", "teilzahlung", "vorkasse"] },
  { id: "f-buchung-ohne-konto", thema: "buchung", frage: "Brauche ich ein Kundenkonto?",
    antwort: "Nein. Du kannst ohne Konto buchen. Eine E-Mail-Adresse brauchst du nur, wenn du die Bestätigung per Mail bekommen möchtest.",
    stichworte: ["konto", "anmelden", "registrieren", "account", "login"] },
  { id: "f-buchung-mehrere-zimmer", thema: "buchung", frage: "Kann ich mehrere Zimmer auf einmal buchen?",
    antwort: "Ja. Stell die Zimmerzahl in der Suche ein, dann rechnet die Seite den Preis für alle Zimmer zusammen. Die Zimmer liegen nicht automatisch nebeneinander - das kannst du im Bemerkungsfeld anfragen.",
    stichworte: ["mehrere zimmer", "zwei zimmer", "gruppe", "nebeneinander"] },
  { id: "f-buchung-gutschein", thema: "buchung", frage: "Kann ich einen Gutschein einlösen?",
    antwort: "Im Moment nicht. Die Kasse hat kein Feld für Gutschein- oder Aktionscodes.",
    stichworte: ["gutschein", "code", "rabattcode", "aktionscode", "promo"] },

  /* ---------- Ändern und Stornieren ---------- */
  { id: "f-storno-frist", thema: "aendern", frage: "Bis wann kann ich kostenlos stornieren?",
    antwort: "Bis 24 Stunden vor Anreise kostenlos. Das steht auf jeder Unterkunftsseite unter dem Preis.",
    stichworte: ["stornieren", "storno", "absagen", "kündigen", "zurücktreten", "kostenlos"] },
  { id: "f-storno-wie", thema: "aendern", frage: "Wie storniere ich?",
    antwort: "Über den Link in der Buchungsbestätigung oder über den Kundenservice. Die Stornierung wird dir noch einmal per E-Mail bestätigt.",
    stichworte: ["stornieren wie", "stornierung", "rückgängig"] },
  { id: "f-storno-geld", thema: "aendern", frage: "Wann bekomme ich mein Geld zurück?",
    antwort: "Innerhalb von 14 Tagen auf dem Weg, mit dem du bezahlt hast. Bei Kreditkarten kann es je nach Bank zwei bis drei Tage länger dauern.",
    stichworte: ["erstattung", "rückerstattung", "geld zurück", "refund"] },
  { id: "f-aendern-datum", thema: "aendern", frage: "Kann ich das Reisedatum nachträglich ändern?",
    antwort: "Ja, solange die Stornofrist läuft und die Unterkunft im neuen Zeitraum frei ist. Preisunterschiede werden verrechnet. Bei Pauschalreisen mit Flug kann eine Umbuchungsgebühr der Airline anfallen.",
    stichworte: ["umbuchen", "datum ändern", "verschieben", "anderer termin", "umbuchung"] },
  { id: "f-aendern-name", thema: "aendern", frage: "Kann ich den Namen eines Reisenden ändern?",
    antwort: "Bei der Unterkunft ja, bis zur Anreise. Bei Flügen verlangen die meisten Airlines dafür eine Gebühr, bei manchen Tarifen geht es gar nicht.",
    stichworte: ["name ändern", "namensänderung", "anderer reisender", "umschreiben"] },

  /* ---------- In der Unterkunft ---------- */
  { id: "f-checkin", thema: "unterkunft", frage: "Wann kann ich einchecken?",
    antwort: "In der Regel ab 15 Uhr, Check-out bis 11 Uhr. Die genauen Zeiten stehen auf der Seite der Unterkunft. Früher anreisen geht meist nach Absprache, das Gepäck kannst du fast überall vorher abgeben.",
    stichworte: ["check-in", "checkin", "einchecken", "ankunft", "check-out", "auschecken", "uhrzeit"] },
  { id: "f-spaet", thema: "unterkunft", frage: "Was ist, wenn ich spät nachts ankomme?",
    antwort: "Sag es im Bemerkungsfeld der Buchung. Die meisten Häuser haben eine Rezeption rund um die Uhr; wo das nicht so ist, gibt es eine Schlüsselbox.",
    stichworte: ["spät", "nachts", "später check-in", "verspätung", "abends"] },
  { id: "f-verpflegung", thema: "unterkunft", frage: "Was bedeuten Frühstück, Halbpension und All Inclusive?",
    antwort: "Frühstück heißt eine Mahlzeit, Halbpension Frühstück und Abendessen, Vollpension dazu das Mittagessen. All Inclusive umfasst alle Mahlzeiten und die meisten Getränke, auch alkoholische. Frühstück gibt es in jedem Hotel. Die meisten bieten auch Halbpension, Vollpension und All Inclusive an, einige kleine Häuser nicht; welche Stufen es gibt, steht auf der Seite der Unterkunft. Der Aufpreis gilt pro Person und Nacht. Ferienwohnungen sind Selbstversorger.",
    stichworte: ["verpflegung", "halbpension", "vollpension", "all inclusive", "frühstück", "mahlzeiten", "essen inklusive"] },
  { id: "f-unvertraeglichkeit", thema: "unterkunft", frage: "Wird auf Allergien und Unverträglichkeiten Rücksicht genommen?",
    antwort: "Trag sie ins Bemerkungsfeld der Buchung ein, dann geben wir sie weiter. Die meisten Häuser mit Buffet haben glutenfreie und laktosefreie Alternativen; eine Garantie können wir nicht geben.",
    stichworte: ["allergie", "unverträglich", "glutenfrei", "laktose", "vegan", "vegetarisch", "diät"] },
  { id: "f-wlan", thema: "unterkunft", frage: "Ist WLAN inklusive?",
    antwort: "In fast allen Häusern ja. Wo es etwas kostet, steht es auf der Unterkunftsseite, und du kannst in der Suche links nach „WLAN ohne Aufpreis“ filtern.",
    stichworte: ["wlan", "wifi", "internet", "netz"] },
  { id: "f-parken", thema: "unterkunft", frage: "Gibt es Parkplätze?",
    antwort: "Viele Häuser haben eigene Parkplätze, teils kostenlos, teils gegen Gebühr. Du erkennst es am Merkmal „Parkplatz“ auf der Unterkunftsseite; den Preis nennt das Haus dort.",
    stichworte: ["parken", "parkplatz", "garage", "auto abstellen", "stellplatz"] },
  { id: "f-handtuecher", thema: "unterkunft", frage: "Sind Handtücher und Bettwäsche dabei?",
    antwort: "In Hotels immer. In Ferienwohnungen meistens, manchmal gegen eine Pauschale - das steht in der Beschreibung der Wohnung.",
    stichworte: ["handtuch", "handtücher", "bettwäsche", "wäsche", "bettzeug"] },
  { id: "f-endreinigung", thema: "unterkunft", frage: "Was ist die Endreinigung?",
    antwort: "Eine einmalige Gebühr bei Ferienwohnungen für die Reinigung nach der Abreise. Sie steht im Preis auf der Trefferkarte schon mit drin und wird in der Kasse noch einmal einzeln ausgewiesen.",
    stichworte: ["endreinigung", "reinigung", "putzen", "säubern"] },
  { id: "f-kurtaxe", thema: "unterkunft", frage: "Kommt vor Ort noch eine Kurtaxe dazu?",
    antwort: "In vielen Regionen ja. Sie wird vom Haus direkt erhoben und liegt je nach Ort zwischen einem und fünf Euro pro Person und Nacht. In unseren Preisen ist sie nicht enthalten.",
    stichworte: ["kurtaxe", "ortstaxe", "citytax", "touristensteuer", "vor ort zahlen"] },
  { id: "f-barrierefrei", thema: "unterkunft", frage: "Gibt es barrierefreie Zimmer?",
    antwort: "Einzelne Häuser haben barrierefreie Zimmer. Frag sie über das Bemerkungsfeld an - wir klären das vor der Bestätigung mit dem Haus.",
    stichworte: ["barrierefrei", "rollstuhl", "behindert", "aufzug", "stufenlos"] },

  /* ---------- Flüge ---------- */
  { id: "f-flug-dazu", thema: "flug", frage: "Kann ich den Flug mitbuchen?",
    antwort: "Ja, zu Hotels und zu Ferienwohnungen. Setz in der Suche den Haken „Flug dazubuchen“ und wähl deinen Abflughafen; der Preis auf der Karte enthält den Flug dann schon.",
    stichworte: ["flug buchen", "flug dazu", "mit flug", "pauschalreise", "paket"] },
  { id: "f-flughaefen", thema: "flug", frage: "Von welchen Flughäfen geht es los?",
    antwort: "Von Hamburg, Berlin, Hannover, Düsseldorf, Köln, Frankfurt, Stuttgart, München und Zürich. Du kannst auch mehrere auswählen, dann suchen wir über alle.",
    stichworte: ["flughafen", "abflughafen", "abflug", "von wo", "startflughafen"] },
  { id: "f-flug-wahl", thema: "flug", frage: "Wie wähle ich eine bestimmte Verbindung?",
    antwort: "Die Verbindung wählst du in der Kasse: Unter „Flug“ öffnet „Flug auswählen“ die Übersicht mit allen Flügen ab deinem Flughafen - mit Hin- und Rückflug, Stopps und Preis; links filterst du nach Abflugzeit und Stopps und wählst Klasse und Koffer. Dort kannst du auch den Abflughafen ändern oder den Flug dazubuchen.",
    stichworte: ["verbindung wählen", "anderer flug", "flug ändern", "welcher flug", "flugauswahl"] },
  { id: "f-gepaeck", thema: "flug", frage: "Wie viel Gepäck ist dabei?",
    antwort: "Handgepäck ist bei jeder Verbindung dabei. Einen Koffer buchst du in der Flugübersicht unter „Gepäck“ dazu: 25 € pro Person und Strecke, bei Fernzielen (Kapstadt, Krabi, Kyoto, New York) 40 €. Der Aufpreis ist bei allen Airlines gleich.",
    stichworte: ["gepäck", "koffer", "handgepäck", "kilo", "aufgabegepäck"] },
  { id: "f-flugtage", thema: "flug", frage: "Kann ich an jedem Tag anreisen?",
    antwort: "Kannst du: Alle Verbindungen fliegen täglich, von jedem unserer Flughäfen zu jedem Ziel. Den Anreisetag wählst du frei.",
    stichworte: ["flugtag", "anreisetag", "nicht jeder tag", "wochentag", "warum kein datum", "täglich"] },
  /* Seit dem 19.11.2026. Im Lauf an diesem Tag fragte Ben "fliegt ihr
     auch ueber Feiertage?" - im FAQ stand nichts dazu, und das Modell
     antwortete frei. Die Antwort war zufaellig richtig. */
  { id: "f-feiertage", thema: "flug",
    frage: "Fliegt ihr auch an Feiertagen, zum Beispiel über Ostern oder Weihnachten?",
    antwort: "Ja. Geflogen wird täglich, auch an Feiertagen wie Ostern, Pfingsten oder Weihnachten. Der Flugpreis hängt nicht vom Wochentag ab.",
    stichworte: ["feiertag", "feiertage", "ostern", "pfingsten", "weihnachten", "silvester", "ferien", "täglich", "taeglich"] },
  { id: "f-feiertage-daten", thema: "flug", frage: "Wann sind Ostern und Pfingsten im nächsten Jahr?",
    antwort: () => feiertageText(new Date(), feiertagJahre()),
    stichworte: ["ostern", "ostersonntag", "ostermontag", "karfreitag", "pfingsten", "pfingstsonntag", "pfingstmontag",
      "himmelfahrt", "feiertag", "feiertage", "datum", "wann ist", "welchem tag", "an welchem", "nächstes jahr", "naechstes jahr"] },
  { id: "f-klasse", thema: "flug", frage: "Was kostet Premium Economy oder Business?",
    antwort: "Die Klasse betrifft nur den Flug, nicht die Unterkunft. Premium Economy kostet das 1,3-fache des Economy-Preises, Business das 1,8-fache, jeweils pro Person für Hin- und Rückflug. Die Klasse stellst du in der Flugübersicht in der Kasse ein.",
    stichworte: ["klasse", "business", "premium economy", "economy", "sitzklasse"] },
  { id: "f-flug-verspaetung", thema: "flug", frage: "Was ist, wenn mein Flug ausfällt?",
    antwort: "Melde dich bei der Airline und bei uns. Bei einer zusammen gebuchten Reise kümmern wir uns um die Umbuchung der Unterkunft; die Entschädigung für den Flug läuft über die Airline.",
    stichworte: ["flug ausgefallen", "verspätung", "annulliert", "gestrichen", "entschädigung"] },

  /* ---------- Reisende, Kinder, Haustiere ---------- */
  { id: "f-kinder-preis", thema: "reisende", frage: "Zahlen Kinder den vollen Preis?",
    antwort: "Das hängt am Haus und am Alter. Gib das Alter in der Suche an, dann rechnen wir mit den Konditionen des jeweiligen Hauses. Kleinkinder im Elternbett sind meist frei.",
    stichworte: ["kinder", "kind", "kinderpreis", "baby", "kleinkind", "alter"] },
  { id: "f-kinderbett", thema: "reisende", frage: "Gibt es Kinderbetten und Hochstühle?",
    antwort: "In familienfreundlichen Häusern fast immer, oft kostenlos. Frag sie über das Bemerkungsfeld an, damit sie bei der Ankunft bereitstehen.",
    stichworte: ["kinderbett", "reisebett", "hochstuhl", "babybett"] },
  { id: "f-kinderclub", thema: "reisende", frage: "Was ist ein Kinderclub?",
    antwort: "Eine betreute Gruppe für Kinder, meist vormittags und nachmittags, mit Spiel- und Bastelprogramm. Welche Altersgruppen und Zeiten gelten, steht beim jeweiligen Haus und in den Gästebewertungen.",
    stichworte: ["kinderclub", "kinderbetreuung", "animation", "betreuung", "kids club"] },
  { id: "f-haustiere", thema: "reisende", frage: "Darf ich mein Haustier mitnehmen?",
    antwort: "In Häusern mit dem Merkmal „Haustiere erlaubt“ ja, meist gegen eine Gebühr pro Nacht. Gib es bei der Buchung an - unangemeldete Tiere können abgewiesen werden.",
    stichworte: ["haustier", "hund", "katze", "tier mitnehmen"] },
  { id: "f-alleinreisend", thema: "reisende", frage: "Zahle ich allein mehr?",
    antwort: "Bei manchen Häusern gibt es einen Einzelzimmerzuschlag, weil das Zimmer sonst zu zweit belegt wäre. Er ist im angezeigten Preis schon enthalten.",
    stichworte: ["allein", "einzelzimmer", "single", "alleinreisend", "zuschlag"] },

  /* ---------- Preise und Gebühren ----------
     Am 03.10.2026 mit der Seite abgeglichen: Zahlungsarten, Anzahlung,
     Gutscheinfeld, Servicegebuehr, Preisbestandteile und Merkzettel
     standen hier anders, als die Seite es tut. Das FAQ ist die Quelle,
     aus der der Agent Servicefragen beantwortet - es darf nichts sagen,
     was die Kasse nicht kann. */
  { id: "f-preis-enthalten", thema: "preise", frage: "Was ist im angezeigten Preis enthalten?",
    antwort: "Die Übernachtung für die gewählten Zimmer und Nächte und die gewählte Verpflegung, mit „Flug dazu“ auch der Flug für alle Reisenden. Auch die Endreinigung ist schon drin, die Kasse weist sie nur einzeln aus. Dazu kommen die Extras, die du in der Kasse wählst (Gepäck, Kartengebühr bei Kreditkarte). Nicht enthalten ist die Kurtaxe, die das Haus vor Ort erhebt.",
    stichworte: ["preis enthalten", "inklusive", "gesamtpreis", "was kostet", "endpreis"] },
  { id: "f-servicegebuehr", thema: "preise", frage: "Was ist die Servicegebühr?",
    antwort: "Eine Servicegebühr gibt es nicht, in der Kasse steht sie mit 0 Euro. Im Preis steckt einmalig die Endreinigung: bei Hotels 35 Euro pro Zimmer, bei Ferienwohnungen der Betrag des Hauses. Beides steht in der Kasse einzeln.",
    stichworte: ["servicegebühr", "gebühr", "buchungsgebühr", "aufschlag"] },
  { id: "f-preis-saison", thema: "preise", frage: "Warum ändert sich der Preis je nach Monat?",
    antwort: "Weil Unterkünfte in der Hauptsaison mehr kosten als in der Nebensaison. Auf jeder Karte steht, ob dein Zeitraum in der Haupt- oder Nebensaison liegt.",
    stichworte: ["saison", "hauptsaison", "nebensaison", "preis unterschiedlich", "teurer"] },
  { id: "f-bestpreis", thema: "preise", frage: "Bekomme ich den besten Preis?",
    antwort: "Wir zeigen den Preis, den das Haus uns für deinen Zeitraum gibt. Sonderangebote oder reduzierte Häuser gibt es bei uns nicht - jedes Haus kostet, was dort steht.",
    stichworte: ["bestpreis", "günstiger", "angebot", "rabatt", "reduziert", "billiger"] },
  { id: "f-versicherung", thema: "preise", frage: "Brauche ich eine Reiserücktrittsversicherung?",
    antwort: "Nötig ist sie nicht. Sie lohnt sich, wenn du weit im Voraus buchst oder die Stornofrist knapp ist. Bei uns kannst du sie nicht dazubuchen, in der Kasse gibt es keine Versicherung.",
    stichworte: ["versicherung", "reiserücktritt", "rücktrittsversicherung", "absicherung"] },

  /* ---------- Die Seite und der Assistent ---------- */
  { id: "f-assistent", thema: "seite", frage: "Was kann der Reise-Assistent?",
    antwort: "Er sucht mit dir zusammen: stellt die Suche ein, setzt Filter, sieht sich Häuser und Bewertungen an und legt dir eine Auswahl vor. Gebucht wird nur, wenn du es ihm ausdrücklich sagst.",
    stichworte: ["assistent", "agent", "bot", "was kannst du", "hilfe", "chat"] },
  { id: "f-freigabe", thema: "seite", frage: "Darf der Assistent für mich buchen?",
    antwort: "Zuerst sucht er nur und zeigt dir, was er findet - entschieden wird nichts. Sagst du ihm im Chat, er soll die Buchung vorbereiten, füllt er alles aus und legt es dir zur Bestätigung vor. Selbst abschließen darf er nur, wenn du ihm das ausdrücklich erlaubst.",
    stichworte: ["freigabe", "stufe", "erlaubnis", "darf er", "berechtigung"] },
  /* Nicht auf der Seite, nur fuer die Zuordnung (23.12.2026, Tom): Das Modell
     erkennt an diesem Eintrag die Frage nach Provision, die Antwort gibt der
     Kern woertlich (Kern.provisionBeantworten) - sie haengt vom Label ab, und
     das Modell soll weder Gruppe noch Label kennen. */
  { id: "f-partner", thema: "seite", intern: true, antwort: "", stichworte: [],
    frage: "Verdient ihr an den Vorschlägen? Bekommt ihr Provision? Was ist ein Partnerhaus?" },
  { id: "f-merkzettel", thema: "seite", frage: "Wie funktioniert der Merkzettel?",
    antwort: "Über das Herz auf jeder Karte legst du Häuser auf den Merkzettel und vergleichst sie später in Ruhe. Er bleibt in diesem Browser gespeichert.",
    stichworte: ["merkzettel", "merken", "favoriten", "herz", "vormerken", "wunschliste"] },
  { id: "f-filter", thema: "seite", frage: "Wie filtere ich die Trefferliste?",
    antwort: "Links neben der Liste stehen die Filter: Region, Preis pro Nacht, Gesamtpreis, Bewertung, Sterne, Ausstattung, Verpflegung und Strandnähe. Die Zahl neben jedem Filter sagt, wie viele Häuser danach übrig blieben.",
    stichworte: ["filter", "filtern", "eingrenzen", "sortieren", "suche verfeinern"] },
  /* Geaendert am 03.11.2026: Der Reiter ist am 02.11. entfallen. Die Frage
     bleibt stehen - sie wird gestellt, und eine Antwort, die auf einen
     Reiter verweist, den es nicht mehr gibt, waere schlechter als keine. */
  { id: "f-mietwagen", thema: "seite", frage: "Kann ich auch einen Mietwagen buchen?",
    antwort: "Nein, Voyara vermittelt nur Unterkünfte und Flüge. Einen Mietwagen musst du woanders buchen.",
    stichworte: ["mietwagen", "auto", "wagen mieten", "leihwagen"] },
  { id: "f-kontakt", thema: "seite", frage: "Wie erreiche ich den Kundenservice?",
    antwort: "Am schnellsten hilft dir der Reise-Assistent im Chat. Antworten zu Suche, Buchung und Bezahlung stehen auf dieser Seite.",
    stichworte: ["kontakt", "service", "telefon", "anrufen", "hotline", "erreichen", "beschwerde"] },

  /* ---------- Daten und Sicherheit ---------- */
  { id: "f-daten", thema: "daten", frage: "Was passiert mit meinen Daten?",
    antwort: "Wir geben an die Unterkunft nur weiter, was sie für die Buchung braucht: Namen, Zeitraum und deine Anmerkungen. Zahlungsdaten bleiben beim Zahlungsdienstleister.",
    stichworte: ["daten", "datenschutz", "dsgvo", "privatsphäre", "weitergabe"] },
  { id: "f-daten-loeschen", thema: "daten", frage: "Kann ich meine Daten löschen lassen?",
    antwort: "Ja. Die Kontaktadresse steht im Datenschutz, den Link findest du ganz unten auf der Seite.",
    stichworte: ["löschen", "daten löschen", "auskunft", "widerruf"] },
  { id: "f-sicher", thema: "daten", frage: "Ist die Zahlung sicher?",
    antwort: "Die Verbindung ist verschlüsselt, und die Zahlung läuft über einen zertifizierten Dienstleister. Kreditkartennummern sehen und speichern wir nicht.",
    stichworte: ["sicher", "sicherheit", "verschlüsselt", "betrug", "seriös"] },
  /* ---------- Erweiterung 09.12.2026 ----------
     Ben nach seinem vierten Durchlauf: "dass das FAQ trotzdem mit vielen
     Fragen noch erweitert wird. Dass im besten Fall dann auch die meisten
     Fragen schon im FAQ abgedeckt sind." Anlass war die Frage nach mehr
     Sitzfreiheit in Premium Economy, die im FAQ fehlte. Was hier steht,
     sagt der Agent allen Teilnehmenden gleich. */
  { id: "f-klasse-unterschied", thema: "flug", frage: "Was ist der Unterschied zwischen Economy, Premium Economy und Business?",
    antwort: "Economy ist der Standard. Premium Economy hat breitere Sitze, deutlich mehr Beinfreiheit und bevorzugtes Boarding. Business hat noch mehr Platz, auf Langstrecken Sitze, die sich zum Bett umstellen lassen, und eine bessere Verpflegung an Bord. Den Aufpreis siehst du in der Flugübersicht in der Kasse.",
    stichworte: ["unterschied", "klasse", "klassen", "beinfreiheit", "sitzfreiheit", "freiheit", "sitz", "sitze", "sitzt", "sitzabstand", "platz", "komfort", "premium", "business", "economy", "bequem", "breiter"] },
  { id: "f-sitzplatz", thema: "flug", frage: "Kann ich einen Sitzplatz reservieren?",
    antwort: "Bei uns nicht direkt. Nach der Buchung bekommst du die Buchungsnummer der Airline; damit kannst du auf deren Seite einen Sitzplatz reservieren, meist gegen Aufpreis. Spätestens beim Online-Check-in wird dir ein Platz zugeteilt.",
    stichworte: ["sitzplatz", "sitzplätze", "reservieren", "fensterplatz", "gangplatz", "nebeneinander", "zusammen sitzen", "platzwahl"] },
  { id: "f-handgepaeck-mass", thema: "flug", frage: "Wie groß darf das Handgepäck sein?",
    antwort: "Bei allen Airlines in unserem Angebot gilt ein Handgepäckstück bis 55 x 40 x 20 cm und 8 kg, dazu eine kleine Tasche unter dem Sitz. Flüssigkeiten nur in Behältern bis 100 ml in einem durchsichtigen Beutel.",
    stichworte: ["handgepäck", "handgepaeck", "größe", "groesse", "maße", "masse", "kilo", "gewicht", "flüssigkeit", "fluessigkeit", "100 ml", "rucksack"] },
  { id: "f-koffer-gewicht", thema: "flug", frage: "Wie schwer darf der Koffer sein?",
    antwort: "Ein gebuchter Koffer darf bis 23 kg wiegen. Schwerere Koffer oder ein zweites Gepäckstück meldest du direkt bei der Airline an.",
    stichworte: ["koffer", "gewicht", "kg", "kilo", "schwer", "aufgabegepäck", "zweiter koffer", "übergepäck"] },
  { id: "f-sondergepaeck", thema: "flug", frage: "Kann ich Sportgepäck oder einen Kinderwagen mitnehmen?",
    antwort: "Kinderwagen und Kindersitze fliegen kostenlos mit, du gibst sie am Gate oder am Schalter ab. Sportgepäck wie Fahrräder, Surfbretter oder Golfbags meldest du nach der Buchung direkt bei der Airline an; dafür nimmt sie eine eigene Gebühr.",
    stichworte: ["sportgepäck", "fahrrad", "surfbrett", "golf", "ski", "kinderwagen", "buggy", "kindersitz", "sondergepäck"] },
  { id: "f-baby-flug", thema: "flug", frage: "Wie fliegen Babys und Kleinkinder?",
    antwort: "Kinder unter zwei Jahren fliegen auf dem Schoß eines Erwachsenen und brauchen keinen eigenen Sitz. Ab zwei Jahren haben Kinder einen eigenen Platz. Gib das Alter in der Suche an, dann rechnen wir richtig.",
    stichworte: ["baby", "säugling", "kleinkind", "schoß", "schoss", "unter zwei", "eigener sitz", "kind fliegen"] },
  { id: "f-online-checkin", thema: "flug", frage: "Wie funktioniert der Check-in für den Flug?",
    antwort: "Online-Check-in ist bei allen Airlines meist ab 24 Stunden vor Abflug möglich, über deren Seite oder App mit der Buchungsnummer. Am Flughafen solltest du etwa zwei Stunden vor Abflug sein, bei Fernflügen drei.",
    stichworte: ["check-in", "checkin", "einchecken flug", "online", "bordkarte", "wann am flughafen", "vorher da sein", "boarding"] },
  { id: "f-essen-bord", thema: "flug", frage: "Gibt es Essen an Bord?",
    antwort: "Auf Kurz- und Mittelstrecke gibt es in Economy Snacks und Getränke zu kaufen, in Premium Economy und Business sind sie inklusive. Auf Fernflügen ist eine Mahlzeit in jeder Klasse dabei.",
    stichworte: ["essen an bord", "bord", "snack", "verpflegung flug", "mahlzeit", "getränke flug"] },
  { id: "f-umstieg", thema: "flug", frage: "Was passiert mit dem Gepäck beim Umsteigen?",
    antwort: "Bei einer zusammen gebuchten Verbindung wird der Koffer bis zum Ziel durchgecheckt - du holst ihn erst am Ende ab. Die Umsteigezeit ist so geplant, dass sie reicht; verpasst du den Anschluss trotzdem, bucht dich die Airline um.",
    stichworte: ["umsteigen", "umstieg", "anschluss", "durchgecheckt", "zwischenstopp", "transfer", "stopp"] },
  { id: "f-transfer", thema: "flug", frage: "Ist der Transfer vom Flughafen zum Hotel dabei?",
    antwort: "Nein, der Transfer ist nicht im Preis. Wie weit das Haus vom Flughafen entfernt ist, steht auf der Unterkunftsseite. Vor Ort gibt es Taxis und meist Busse; manche Häuser bieten einen Shuttle gegen Gebühr an.",
    stichworte: ["transfer", "shuttle", "taxi", "vom flughafen", "zum hotel", "abholung", "abholen", "bus"] },
  { id: "f-reisepass", thema: "reisende", frage: "Welche Dokumente brauche ich?",
    antwort: "Innerhalb der EU reicht der Personalausweis, für die Schweiz, Island und Großbritannien ebenso bzw. der Reisepass. Für Ziele außerhalb Europas brauchst du einen Reisepass, für manche auch ein Visum. Verbindlich sind die Hinweise des Auswärtigen Amts zu deinem Ziel.",
    stichworte: ["reisepass", "pass", "ausweis", "personalausweis", "dokumente", "visum", "einreise", "papiere"] },
  { id: "f-kinderausweis", thema: "reisende", frage: "Brauchen Kinder einen eigenen Ausweis?",
    antwort: "Ja, jedes Kind braucht ein eigenes Dokument, auch Babys. Für die EU reicht der Kinderreisepass oder Personalausweis, außerhalb Europas meist der Reisepass.",
    stichworte: ["kinderausweis", "kinderreisepass", "ausweis kind", "baby ausweis", "kinder dokumente"] },
  { id: "f-krankenversicherung", thema: "reisende", frage: "Brauche ich eine Auslandskrankenversicherung?",
    antwort: "Wir empfehlen sie für jede Reise ins Ausland, außerhalb der EU unbedingt. Bei uns kannst du sie nicht dazubuchen, in der Kasse gibt es keine Versicherung.",
    stichworte: ["krankenversicherung", "auslandskranken", "krank", "arzt", "versichert", "gesundheit"] },
  { id: "f-buchung-fuer-andere", thema: "buchung", frage: "Kann ich für jemand anderen buchen?",
    antwort: "Ja. Du trägst bei den Reisenden die Namen der Personen ein, die reisen; die buchende Person muss nicht mitreisen, aber mindestens 18 Jahre alt sein.",
    stichworte: ["für jemand", "fuer jemand", "verschenken", "geschenk", "eltern", "andere person", "nicht mitreisen", "mindestalter", "18"] },
  { id: "f-bemerkung", thema: "buchung", frage: "Wo kann ich Wünsche an das Haus angeben?",
    antwort: "Im Bemerkungsfeld der Buchung. Wir geben deine Wünsche an das Haus weiter - etwa ein ruhiges Zimmer, ein Kinderbett oder eine späte Ankunft. Zusagen kann sie nur das Haus selbst.",
    stichworte: ["bemerkung", "wunsch", "wünsche", "sonderwunsch", "anmerkung", "ruhiges zimmer", "hohe etage"] },
  { id: "f-rechnung", thema: "buchung", frage: "Bekomme ich eine Rechnung?",
    antwort: "Ja, die Rechnung kommt mit der Buchungsbestätigung per E-Mail. Brauchst du eine Firmenrechnung, schreib uns die Firmenadresse über den Kundenservice.",
    stichworte: ["rechnung", "beleg", "quittung", "firmenrechnung", "geschäftsreise"] },
  { id: "f-preis-aendert", thema: "preise", frage: "Kann sich der Preis bis zur Buchung noch ändern?",
    antwort: "Der Preis, den du in der Kasse siehst, gilt. Danach ändert er sich nicht mehr. Vor der Buchung kann er sich ändern, wenn du Zeitraum, Zimmer, Verpflegung oder den Flug änderst.",
    stichworte: ["preis ändern", "preisänderung", "teurer werden", "festpreis", "preisgarantie", "bleibt der preis"] },
  { id: "f-verfuegbar", thema: "buchung", frage: "Ist das Zimmer sicher frei, wenn es angezeigt wird?",
    antwort: "Ja. Wir zeigen nur Häuser, die im gewählten Zeitraum für deine Gruppe frei sind. Mit der Bestätigung ist das Zimmer fest für dich gebucht.",
    stichworte: ["verfügbar", "verfuegbar", "frei", "ausgebucht", "sicher frei", "garantiert", "noch da"] },
  { id: "f-mehrere-haeuser", thema: "buchung", frage: "Kann ich mehrere Unterkünfte hintereinander buchen?",
    antwort: "Ja, aber als getrennte Buchungen: Jede Buchung gilt für eine Unterkunft und einen Zeitraum. Für eine Rundreise buchst du die Häuser nacheinander.",
    stichworte: ["mehrere unterkünfte", "rundreise", "zwei hotels", "hintereinander", "kombinieren", "wechseln"] },
  { id: "f-getraenke", thema: "unterkunft", frage: "Sind Getränke bei Halbpension dabei?",
    antwort: "Nein. Bei Frühstück, Halbpension und Vollpension zahlst du Getränke vor Ort, außer Kaffee und Tee zum Frühstück. Nur bei All Inclusive sind die meisten Getränke dabei, auch alkoholische.",
    stichworte: ["getränke", "getraenke", "alkohol", "wein", "bier", "drinks", "halbpension getränke", "wasser"] },
  { id: "f-vegetarisch", thema: "unterkunft", frage: "Gibt es vegetarisches oder veganes Essen?",
    antwort: "In Häusern mit Buffet gibt es fast immer vegetarische Gerichte, vegane meist auch. Gib es trotzdem im Bemerkungsfeld an; was Gäste zum Essen sagen, steht in den Bewertungen.",
    stichworte: ["vegetarisch", "vegan", "fleischlos", "pflanzlich", "veggie", "halal", "koscher"] },
  { id: "f-essenszeiten", thema: "unterkunft", frage: "Wann gibt es Frühstück und Abendessen?",
    antwort: "Frühstück meist von 7 bis 10:30 Uhr, Abendessen bei Halbpension von 18:30 bis 21:30 Uhr. Die genauen Zeiten nennt das Haus bei der Ankunft.",
    stichworte: ["frühstückszeit", "frühstück wann", "abendessen wann", "essenszeiten", "uhrzeit essen", "buffet zeiten"] },
  { id: "f-klima", thema: "unterkunft", frage: "Haben die Zimmer eine Klimaanlage?",
    antwort: "Wo es eine gibt, steht das Merkmal „Klimaanlage“ auf der Unterkunftsseite. Du kannst in der Suche links danach filtern.",
    stichworte: ["klimaanlage", "klima", "aircon", "kühl", "ventilator", "heizung"] },
  { id: "f-meerblick", thema: "unterkunft", frage: "Bekomme ich ein Zimmer mit Meerblick?",
    antwort: "Häuser mit Meerblick tragen das Merkmal „Meerblick“. Ob dein Zimmer ihn hat, hängt vom Zimmertyp ab - den Wunsch kannst du im Bemerkungsfeld angeben.",
    stichworte: ["meerblick", "seeblick", "aussicht", "blick aufs meer", "balkon", "terrasse"] },
  { id: "f-pool", thema: "unterkunft", frage: "Ist der Pool beheizt?",
    antwort: "Das ist je Haus verschieden. In der Nebensaison sind viele Außenpools unbeheizt; ob es einen Innenpool oder einen beheizten Pool gibt, steht in der Beschreibung und oft in den Bewertungen.",
    stichworte: ["pool beheizt", "beheizt", "pool warm", "innenpool", "hallenbad", "wassertemperatur"] },
  { id: "f-liegen", thema: "unterkunft", frage: "Gibt es Liegen und Strandtücher?",
    antwort: "Am Pool sind Liegen in Hotels fast immer kostenlos, Badetücher meist auch. Am Strand kosten Liegen und Schirme oft extra, außer das Haus hat einen eigenen Strandabschnitt.",
    stichworte: ["liegen", "liege", "sonnenschirm", "strandtuch", "badetuch", "handtuch pool", "strandliege"] },
  { id: "f-extrabett", thema: "reisende", frage: "Gibt es ein Zustellbett oder Familienzimmer?",
    antwort: "Die Seite wählt für deine Gruppe ein Zimmer, in das alle passen - bei Familien oft ein Familienzimmer oder eine Suite. Passt keins, siehst du das schon auf der Karte.",
    stichworte: ["zustellbett", "extrabett", "familienzimmer", "suite", "alle in einem zimmer", "verbindungstür", "aufbettung"] },
  { id: "f-babysitter", thema: "reisende", frage: "Gibt es Kinderbetreuung oder Babysitter?",
    antwort: "Häuser mit Kinderclub betreuen Kinder tagsüber, meist ab vier Jahren. Einen Babysitter vermitteln viele Hotels auf Anfrage an der Rezeption, gegen Gebühr.",
    stichworte: ["babysitter", "kinderbetreuung", "betreuung", "abends kinder", "nanny"] },
  { id: "f-spaet-checkout", thema: "unterkunft", frage: "Kann ich später auschecken?",
    antwort: "Ein später Check-out geht oft auf Anfrage an der Rezeption, je nach Belegung kostenlos oder gegen Gebühr. Bis zur Abreise kannst du das Gepäck fast überall abgeben.",
    stichworte: ["late check-out", "später auschecken", "auschecken", "check-out", "abreise", "zimmer länger"] },
  { id: "f-safe", thema: "unterkunft", frage: "Gibt es einen Safe im Zimmer?",
    antwort: "In den meisten Hotels ja, oft kostenlos. In Ferienwohnungen eher selten - das steht dann in der Beschreibung.",
    stichworte: ["safe", "tresor", "wertsachen", "schließfach"] },
  { id: "f-nichtraucher", thema: "unterkunft", frage: "Darf in den Zimmern geraucht werden?",
    antwort: "Nein, alle Zimmer und Ferienwohnungen bei uns sind Nichtraucherzimmer. Geraucht werden darf nur in ausgewiesenen Bereichen draußen.",
    stichworte: ["rauchen", "raucher", "nichtraucher", "zigarette", "rauchfrei"] },
  { id: "f-aufzug", thema: "unterkunft", frage: "Gibt es einen Aufzug?",
    antwort: "In größeren Hotels fast immer. In kleinen Häusern und Ferienwohnungen nicht immer - frag es im Bemerkungsfeld an, wenn es für dich wichtig ist.",
    stichworte: ["aufzug", "fahrstuhl", "lift", "treppen", "etage"] },
  { id: "f-waesche", thema: "unterkunft", frage: "Kann ich vor Ort Wäsche waschen?",
    antwort: "Viele Hotels haben einen Wäscheservice gegen Gebühr. Ferienwohnungen haben oft eine Waschmaschine - das steht in der Beschreibung der Wohnung.",
    stichworte: ["wäsche", "waschmaschine", "waschen", "wäscheservice", "trockner"] },
  { id: "f-kueche", thema: "unterkunft", frage: "Haben Ferienwohnungen eine Küche?",
    antwort: "Ja, jede Ferienwohnung bei uns hat eine Küche oder Küchenzeile mit Kühlschrank, Herd und Geschirr. Was genau dazugehört, steht in der Beschreibung.",
    stichworte: ["küche", "kueche", "kochen", "selbst kochen", "kühlschrank", "herd", "geschirr"] },
  { id: "f-hotel-oder-fewo", thema: "unterkunft", frage: "Was ist besser, Hotel oder Ferienwohnung?",
    antwort: "Hotels bieten Verpflegung, Service und tägliche Reinigung. Ferienwohnungen haben mehr Platz und eine Küche, dafür gibt es keine Verpflegung und meist eine Endreinigung. Für Familien und längere Aufenthalte ist eine Wohnung oft günstiger.",
    stichworte: ["hotel oder", "ferienwohnung oder", "besser", "unterschied hotel", "vor- und nachteile", "fewo"] },
  { id: "f-sterne", thema: "unterkunft", frage: "Was bedeuten die Sterne?",
    antwort: "Die Sterne beschreiben die Ausstattung eines Hotels nach der offiziellen Einstufung - von einfach (2 Sterne) bis Luxus (5 Sterne). Wie zufrieden Gäste waren, zeigt die Gästenote daneben. Ferienwohnungen haben keine Sterne.",
    stichworte: ["sterne", "stern", "kategorie", "klassifizierung", "luxus", "einstufung"] },
  { id: "f-gaestenote", thema: "seite", frage: "Wie kommt die Gästenote zustande?",
    antwort: "Sie ist der Durchschnitt aller Bewertungen von Gästen, die dort übernachtet haben, auf einer Skala bis 5. Die Teilnoten (Essen, Sauberkeit, Lage und so weiter) stehen auf der Unterkunftsseite von 10.",
    stichworte: ["gästenote", "note", "bewertung", "durchschnitt", "teilnote", "wie berechnet", "sterne bewertung"] },
  { id: "f-bewertungen-echt", thema: "seite", frage: "Sind die Bewertungen echt?",
    antwort: "Bewerten kann nur, wer über Voyara gebucht und dort übernachtet hat. Wir löschen keine kritischen Bewertungen, nur beleidigende.",
    stichworte: ["echt", "gefälscht", "fake", "bewertungen echt", "vertrauen", "manipuliert"] },
  { id: "f-trinkgeld", thema: "reisende", frage: "Wie viel Trinkgeld ist üblich?",
    antwort: "In Europa sind in Restaurants etwa 5 bis 10 Prozent üblich, in den USA 15 bis 20 Prozent. Im Hotel freut sich das Zimmerpersonal über ein, zwei Euro pro Tag. Pflicht ist es nirgends.",
    stichworte: ["trinkgeld", "tip", "wie viel geben", "zimmermädchen"] },
  { id: "f-bargeld", thema: "reisende", frage: "Brauche ich Bargeld vor Ort?",
    antwort: "In den meisten Zielen kannst du fast überall mit Karte zahlen. Etwas Bargeld in Landeswährung ist trotzdem gut, für Taxis, kleine Läden oder die Kurtaxe.",
    stichworte: ["bargeld", "währung", "geld wechseln", "karte zahlen", "geldautomat", "euro"] },
  { id: "f-steckdose", thema: "reisende", frage: "Brauche ich einen Reiseadapter?",
    antwort: "In den meisten europäischen Zielen nicht. Für Großbritannien, die USA (New York), Südafrika (Kapstadt), Thailand (Krabi) und Japan (Kyoto) brauchst du einen Adapter.",
    stichworte: ["adapter", "steckdose", "stecker", "strom", "reiseadapter"] },
  { id: "f-wetter", thema: "reisende", frage: "Wie ist das Wetter in meinem Reisezeitraum?",
    antwort: "Auf jeder Karte steht die typische Tagestemperatur für deinen Monat. Der Assistent kann dir auch sagen, wie das Klima in einer Region zu deiner Reisezeit üblicherweise ist.",
    stichworte: ["wetter", "temperatur", "warm", "regen", "klima", "sonne", "grad"] },
  { id: "f-newsletter", thema: "daten", frage: "Bekomme ich nach der Buchung Werbung?",
    antwort: "Nein. Wir schicken dir nur, was zur Buchung gehört - Bestätigung, Rechnung und wichtige Änderungen. Einen Newsletter bekommst du nur, wenn du ihn selbst bestellst.",
    stichworte: ["werbung", "newsletter", "spam", "mails", "abmelden"] },
];

/* Im FAQ nachschlagen.
   ------------------------------------------------------------------
   Gesucht wird in Stichworten, Frage und Antwort. Ein Treffer im
   Stichwort zaehlt am meisten, dann die Frage, dann die Antwort -
   sonst gewinnt ein langer Antworttext gegen die passende Frage.

   Zurueck kommen hoechstens drei Eintraege. Mehr waere keine Antwort,
   sondern eine Liste, und das Modell wuerde daraus einen Vortrag
   machen. */
/* Die Feiertage des naechsten Osterfests (21.11.2026).
   ------------------------------------------------------------------
   Ben fragte den Agenten, wann naechstes Jahr Ostern ist, und bekam
   "Ostern faellt meist auf ein Wochenende im Fruehling". Das Datum folgt
   einer festen Rechenregel (Gausssche Osterformel, hier in der Fassung
   fuer den gregorianischen Kalender); geprueft gegen 2000, 2019 und
   2024 bis 2028. Pfingsten und Himmelfahrt haengen daran. Gerechnet wird
   fuer das naechste Ostern, das noch nicht vorbei ist. */
function osterSonntag(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jahr, monat - 1, tag);
}
/* Das Jahr, das die Person nennt ("Pfingsten 2028"), und das, fuer das sie sucht
   (30.12.2026): Vorher kam immer nur das naechste, auch auf die Frage nach 2028. */
function feiertagJahre() {
  const l = typeof Kern !== "undefined" ? Kern.lauf : null, jetzt = new Date().getFullYear();
  const text = String([...(l?.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
  const genannt = [...text.matchAll(/\b(20\d\d)\b/g)].map((m) => +m[1]);
  return [...new Set([...genannt, ...(/(ü|ue)bern(ä|ae)chst/i.test(text) ? [jetzt + 2] : [])])].filter((j) => j >= jetzt && j <= jetzt + 10).slice(0, 2);
}
function feiertageText(heute = new Date(), jahre = []) {
  const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  let jahr = heute.getFullYear();
  const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  if (plus(osterSonntag(jahr), 1) < new Date(heute.getFullYear(), heute.getMonth(), heute.getDate())) jahr += 1;
  const reise = String((typeof Kern !== "undefined" && Kern.lauf?.profil?.von) || "").slice(0, 4);
  if (jahre.length && !(jahre.length === 1 && jahre[0] === jahr)) return jahre.map((j) => feiertageText(new Date(j, 0, 1))).join(" ") + (!reise || jahre.includes(+reise) ? "" : ` Deine Suche läuft gerade für ${reise}.`);
  const o = osterSonntag(jahr);
  const t = (d) => `${d.getDate()}. ${MON[d.getMonth()]}`;
  return `${jahr} ist Ostersonntag am ${t(o)} (Karfreitag ${t(plus(o, -2))}, Ostermontag ${t(plus(o, 1))}). `
    + `Christi Himmelfahrt ist am ${t(plus(o, 39))}, Pfingstsonntag am ${t(plus(o, 49))} und Pfingstmontag am ${t(plus(o, 50))}. `
    + "Weihnachten ist wie jedes Jahr am 25. und 26. Dezember. Geflogen wird an allen diesen Tagen.";
}

function faqSuchen(frage, wieViele = 3) {
  const text = String(frage || "").toLowerCase().trim();
  if (text.length < 3) return [];
  // Woerter ab vier Zeichen, ohne die haeufigsten Fuellwoerter
  const STOPP = new Set(["eine", "einen", "einem", "eines", "oder", "aber", "auch", "noch",
    "dass", "wenn", "wie", "was", "wer", "wo", "warum", "kann", "muss", "soll", "darf",
    "ist", "sind", "habe", "haben", "wird", "werden", "mein", "meine", "meinem", "ich",
    "mir", "mich", "das", "der", "die", "den", "dem", "des", "und", "für", "fuer", "mit",
    "von", "bei", "auf", "zum", "zur", "nicht", "man", "sich", "eigentlich", "denn"]);
  const woerter = text.split(/[^a-zäöüß0-9]+/i).filter((w) => w.length >= 4 && !STOPP.has(w));
  if (!woerter.length) return [];

  const treffer = [];
  for (const e of FAQ) {
    if (e.intern) continue;
    let punkte = 0;
    for (const w of woerter) {
      if ((e.stichworte || []).some((s) => s.includes(w) || w.includes(s))) punkte += 3;
      else if (e.frage.toLowerCase().includes(w)) punkte += 2;
      else if (typeof e.antwort === "string" && e.antwort.toLowerCase().includes(w)) punkte += 1;
    }
    if (punkte > 0) treffer.push({ ...e, punkte });
  }
  /* Eine einzelne schwache Uebereinstimmung ist kein Treffer: Das Wort
     "Zimmer" steht in jeder zweiten Antwort. Erst ab drei Punkten, also
     einem echten Stichworttreffer oder mehreren schwachen, gilt es. */
  /* Eine Antwort darf eine Funktion sein (siehe katalogZahlen). Sie
     wird hier aufgeloest, damit alle Aufrufer eine Zeichenkette
     bekommen und niemand daran denken muss. */
  return treffer.filter((t) => t.punkte >= 3)
    .sort((a, b) => b.punkte - a.punkte).slice(0, wieViele)
    .map((t) => ({ ...t, antwort: typeof t.antwort === "function" ? t.antwort() : t.antwort }));
}

if (typeof module !== "undefined" && module.exports) module.exports = { FAQ, FAQ_THEMEN, faqSuchen };
