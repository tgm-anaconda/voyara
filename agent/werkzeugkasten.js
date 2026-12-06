/* Der Werkzeugkasten des Werkzeug-Agenten
   ====================================================================
   Hier stehen die Werkzeuge, die das Modell rufen darf: ihre
   Beschreibung fuer das Modell (JSON-Schema) und ihre Ausfuehrung im
   Browser. Das Modell entscheidet, wann es was ruft; hier wird
   ausgefuehrt, protokolliert und begrenzt.

   Jedes Werkzeug liefert ein kompaktes Ergebnis fuer das Modell
   (JSON-faehig, wenige Felder - jedes Feld kostet Tokens bei jedem
   weiteren Zug) und schreibt eine Zeile ins Agenten-Log.

   Seitenwechsel: Manche Werkzeuge klicken etwas, das die Seite neu
   laedt (Suche abschicken, Haus oeffnen, zur Buchung). Dann endet die
   Ausfuehrung mit { navigiert: true, stufe } - der Kern sichert den
   Stand, die Seite laedt, und der Kern ruft das Werkzeug danach mit der
   naechsten Stufe erneut auf, bis ein Ergebnis da ist.

   Freigabe: Alle Werkzeuge sind dem Modell bekannt. Ist eines auf der
   gewaehlten Stufe nicht erlaubt, meldet es das zurueck (und der Kern
   notiert "gesperrt") - so kann das Modell der Person sagen, dass sie
   den Schritt selbst machen oder die Freigabe anheben kann.
   ================================================================== */

/* Eigenschaften, die das Modell gern erfindet, und wie sich am Haus
   pruefen laesst, ob sie stimmen. Gebraucht vom Kern, um Saetze wie
   "drei Hotels mit Meerblick" zu streichen, wenn weder die Person davon
   gesprochen hat noch die Haeuser es hergeben. */
const AUSSTATTUNG_WORT = {
  "meerblick": (h) => (h.amenities || []).includes("seaView"),
  "kinderclub|kids ?club": (h) => (h.amenities || []).includes("kidsClub"),
  "\\bpool\\b": (h) => (h.amenities || []).includes("pool"),
  "wellness|\\bspa\\b": (h) => (h.amenities || []).includes("spa"),
  "whirlpool|jacuzzi": (h) => (h.amenities || []).includes("whirlpool"),
  "sauna": (h) => (h.amenities || []).some((x) => x === "sauna" || x === "spa"),
  "all ?inclusive": (h) => (h.boards || []).some((b) => b.key === "ai"),
  "halbpension": (h) => (h.boards || []).some((b) => b.key === "halb"),
  "vollpension": (h) => (h.boards || []).some((b) => b.key === "voll"),
  "direkt am strand|strandlage": (h) => (h.amenities || []).includes("beachfront") || (h.distanceToBeach != null && h.distanceToBeach <= 0.2),
  "klimaanlage": (h) => (h.amenities || []).includes("aircon"),
  "haustier": (h) => (h.amenities || []).includes("petsAllowed"),
  "fitness|gym": (h) => (h.amenities || []).includes("gym"),
  "dachterrasse": (h) => (h.amenities || []).includes("terrace"),
  "fahrradverleih": (h) => (h.amenities || []).includes("bikeRental"),
  "adults ?only": (h) => (h.amenities || []).includes("adultsOnly"),
};

const Werkzeugkasten = {
  /* ==================================================================
     Beschreibungen fuer das Modell
     ================================================================== */
  /* Nur die Werkzeuge, die gerade benutzbar sind.
     ------------------------------------------------------------------
     Der Nutzer am 02.10.2026: "Es muss einfach gut funktionieren, dass
     das Modell nur die Sachen bekommt, die es auch wirklich jetzt gerade
     benoetigt an Informationen, damit es nicht ueberfordert ist."

     Gemessen: 18 Werkzeuge, rund 18.000 Zeichen in jedem Zug. Drei davon
     braeuchten eine hoehere Freigabestufe und konnten gar nicht gerufen
     werden - der Kern haette sie ohnehin abgewiesen. Sie standen
     trotzdem jedes Mal mit im Auftrag und waren damit nichts als
     Angebot, das ins Leere fuehrt: Das Modell kuendigt eine Buchung an,
     der Kern laesst sie nicht zu, und die Person sieht einen Agenten,
     der sich widerspricht.

     `freigabe_aendern` bleibt immer dabei - sonst koennte die Person den
     Agenten nicht mehr weiterlassen. */
  /* Das Formular des Modells in EINER Sprache (25.11.2026, Durchlauf 2)
     ==================================================================
     `selbst_genannt` fuehrte Themennamen (dauer, art, preis), die Werte
     stehen aber in anders benannten Feldern. gpt-4.1-mini mischte beides:
     "preis: 180" statt maxPreis, oder es nannte nur das Thema und hielt die
     Sache fuer erledigt (35 von 211 Meldungen ohne Wert). Gemessen an 14
     schwierigen Saetzen: altes Formular 5 richtig, dieses 10, erfundene
     Feldnamen 5 -> 0. Zwei Regeln: erst die Werte, dann die Einordnung;
     und ueberall dieselben Namen. */
  FORMULAR_META: ["nachricht_art", "frage_beantwortet", "selbst_genannt", "unsicher", "belege", "ausweiten"],
  FORMULAR_FELDER: ["monat", "naechte", "personenGesamt", "erwachsene", "kinder", "kinderAlter", "typ", "artEgal", "ziel", "zieleAuswahl", "zieleAus", "richtung",
    "flug", "flugAb", "flugKlasse", "anreise", "maxPreis", "budgetGesamt", "preisEgal", "verpflegung", "verpflegungEgal", "ausstattung", "wuensche", "anzahlVorschlaege", "zimmer"],
  formularOrdnen(defs) {
    const d = defs.find((x) => x.function?.name === "stand_merken");
    if (!d) return defs;
    const P = d.function.parameters.properties, neu = {};
    for (const k of Object.keys(P)) if (!this.FORMULAR_META.includes(k)) neu[k] = P[k];
    for (const k of this.FORMULAR_META) if (P[k]) neu[k] = P[k];
    neu.selbst_genannt = { type: "array", items: { type: "string", enum: this.FORMULAR_FELDER },
      description: "Die Namen der Felder, die du in DIESEM Aufruf mit einem Wert ausgefuellt hast und zu denen die Person in dieser Nachricht etwas Konkretes gesagt hat - auch wenn du nicht danach gefragt hattest. Ein Feld nur hier zu nennen, ohne es auszufuellen, merkt nichts. Im Zweifel weglassen." };
    d.function.parameters.properties = neu;
    d.function.description = "Merkt sich, was die Person ueber ihre Reise gesagt hat. Trag JEDEN Wert, den sie in dieser Nachricht nennt, in sein Feld ein "
      + "(Dauer in naechte, Preis pro Nacht in maxPreis, Budget fuer alles in budgetGesamt, Hotel oder Ferienwohnung in typ, Zahl der Reisenden in personenGesamt oder erwachsene/kinder, Monat in monat) - "
      + "auch bei einer Korrektur und auch, wenn du nicht danach gefragt hast. Nur diese Feldnamen gelten. Nichts eintragen, was sie nicht gesagt hat, und nichts wiederholen, was schon im Stand steht.";
    return defs;
  },

  definitionen(freigabe = null) {
    const alle = this.formularOrdnen(this.alleDefinitionen());
    if (!freigabe) return alle;
    const RANG = { suchen: 1, vorbereiten: 2, buchen: 3 };
    const habe = RANG[freigabe] || 1;
    return alle.filter((d) => {
      const name = d.function?.name;
      const noetig = this.BRAUCHT[name];
      return !noetig || (RANG[noetig] || 1) <= habe;
    });
  },

  alleDefinitionen() {
    const f = (name, description, properties, required = []) => ({
      type: "function",
      function: { name, description, parameters: { type: "object", properties, required, additionalProperties: false } },
    });
    const zahl = (description) => ({ type: "integer", description });
    const text = (description) => ({ type: "string", description });
    return [
      f("stand_merken",
        "Merkt sich, was du ueber die Reise erfahren hast. Ruf es, sobald etwas Neues feststeht (auch mehrere Felder auf einmal). Nur Felder setzen, die die Person wirklich genannt hat.",
        {
          /* Was die letzte Nachricht der Person ueberhaupt war.
             ----------------------------------------------------------
             Das Verstehen gehoert dem Modell, das Handeln dem Kern - und
             diese Einordnung ist die Bruecke dazwischen. Bei "antwort"
             fuehrt der Fahrplan weiter und stellt die naechste Frage. Bei
             allem anderen tritt er zur Seite: Das Modell geht frei auf die
             Person ein, und die offene Frage kommt im naechsten Zug
             wieder - nicht angehaengt an dieselbe Nachricht. */
          nachricht_art: { type: "string", enum: ["antwort", "anweisung", "frage", "einwand", "unklar", "sonstiges"],
            description: "Was die letzte Nachricht der Person war. antwort = sie beantwortet die gestellte Frage (auch teilweise oder mit Zusatz). anweisung = sie sagt dir, was du tun sollst ('nimm das erste', 'buch das', 'zeig mir die Auswahl nochmal'). frage = sie will etwas von dir wissen. einwand = sie widerspricht, korrigiert oder lehnt etwas ab. unklar = sie versteht die Frage nicht oder fragt zurueck, was gemeint ist. sonstiges = passt in keines der Felder. Immer angeben." },
          /* Die zweite Haelfte der Bruecke (06.11.2026).
             ----------------------------------------------------------
             `nachricht_art` sagt, WAS die Nachricht war. Dieses Feld
             sagt, was sie FUER DIE OFFENE FRAGE bedeutet - und das ist
             die Angabe, auf die der Kern wirklich wartet.

             Der Nutzer nach dem Durchgang vom 06.11.2026: "Bei so
             Verstaendnisthemen, bei so Wiederholungsthemen ist es super
             essentiell, dass das Modell versteht, okay, die Antwort auf
             die Frage wurde jetzt noch nicht gegeben, und das an den
             Kern dann auch rueckmeldet. Der Kern kann das natuerlich
             nicht unbedingt nachvollziehen, ob das jetzt eher eine
             Rueckfrage war oder eine Beantwortung."

             Genau so ist die Arbeitsteilung gedacht: Das Verstehen
             gehoert dem Modell, das Handeln dem Kern. Der Kern zaehlte
             bis hierher nur, wie oft er gefragt hat, und schloss daraus
             auf Verweigerung - deshalb nahm er nach zwei Anlaeufen an,
             obwohl die Person beide Male mitten im Klaeren war. */
          /* Nebenbei Gesagtes (17.11.2026)
             ----------------------------------------------------------
             `frage_beantwortet` haengt an der zuletzt GESTELLTEN Frage.
             Menschen sagen aber Dinge nebenbei: Auf "Hotel oder
             Ferienwohnung?" kam im Testlauf "hotel. wir wollen nach
             malle" - das Ziel war genannt, aber es war nicht die
             Antwort auf die Frage. Der Kern verwarf "mallorca" und
             fragte danach noch einmal nach dem Ziel.

             Dasselbe bei den Wuenschen: "verpflegung ist egal, sonst
             nichts weiter" wurde nicht als Abwinken gelesen, weil
             gerade nach der Verpflegung gefragt war.

             Hier kann das Modell sagen, worueber die Person in DIESER
             Nachricht gesprochen hat - unabhaengig davon, was gefragt
             war. */
          /* "richtung" gehoert dazu, obwohl der Kern es hier gar nicht
             liest (17.11.2026).
             ----------------------------------------------------------
             Im Messlauf meldete das Modell auf "hauptsache warm"
             `["richtung"]` - inhaltlich richtig, aber nicht auf meiner
             Liste. Dass es ueberhaupt ging, zeigt: Die Aufzaehlung wird
             nicht erzwungen, es koennen Werte kommen, die hier nie
             standen. Unbekannte laufen ins Leere, das ist die sichere
             Richtung.

             Trotzdem gehoert der Eintrag hierher. Findet das Modell
             keinen passenden Platz, koennte es beim naechsten Mal den
             naechstbesten nehmen - und der naechstbeste zu "richtung"
             waere `ziel`. Dann haette "hauptsache warm" die Zielsperre
             aufgeschlossen, also genau der Fehlgriff, den sie
             verhindern soll. Diesmal hat es einen neuen Wert erfunden
             statt einen falschen zu waehlen; darauf ist kein Verlass.

             Gelesen wird `richtung` von keiner Pruefung - es hat seine
             eigene Sperre, und die funktioniert. Der Eintrag ist nur
             ein Platz zum Ablegen. */
          selbst_genannt: { type: "array", items: { type: "string",
            enum: ["zeit", "dauer", "reisende", "kinderAlter", "art", "ziel", "richtung", "flug",
              "flugAb", "flugKlasse", "anreise", "preis", "verpflegung", "wuensche", "anzahl", "zimmer"] },
            description: "Die Themen, zu denen die Person in DIESER Nachricht von sich aus etwas Konkretes gesagt hat - auch wenn du danach gar nicht gefragt hattest. Beispiel: Du fragst nach der Unterkunftsart, sie antwortet 'Hotel, und wir wollen nach Malle' - dann art UND ziel. Nur Themen mit einem konkreten Wert: 'irgendwo warm' ist kein ziel, 'hauptsache guenstig' ist kein preis. Im Zweifel weglassen." },
          /* Das Ja zur Ausweitung in eigenen Worten (19.11.2026).
             ----------------------------------------------------------
             Gemessen am 19.11.2026: Der Chat fragt "Soll ich die Suche
             ausweiten, oder ist dir die Vorgabe wichtig?" und legt zwei
             Chips dazu. Wer den Chip klickt, bei dem lockert der Kern die
             Vorgabe. Wer "ja", "ja bitte" oder "ok mach das" TIPPT, bei
             dem passiert nichts: `chipAntwortLesen` vergleicht den
             Wortlaut genau, und alles andere faellt durch.

             Ben am 19.11.2026: "Das ganze Suche ausweiten, der ganze
             Pfad, das hat ja alles nicht geklappt." Der Chip war nur die
             Haelfte davon.

             Das Modell kann die Werte nicht selbst setzen - um wie viel
             gelockert wird, rechnet der Kern aus dem Katalog (bei einer
             Preisgrenze von 90 Euro sind es 113, nicht irgendeine Zahl).
             Also die uebliche Teilung: Das Modell sagt, ob die Person
             zugestimmt hat, der Kern setzt die Werte. */
          ausweiten: { type: "string",
            description: "NUR ausfuellen, wenn im Auftrag unter \"Offene Frage des Chats\" steht, welche Vorgabe gelockert werden soll. Trag die Kennung der Vorgabe ein, die die Person aussucht - genau so, wie sie dort steht (zum Beispiel preis oder ausstattung:pets). Sagt sie nur \"ja\" oder \"mach das\", ohne eine auszusuchen, trag ja ein: dann nimmt der Kern die, die am meisten wegnimmt. Will sie keine lockern, trag nein ein. Steht die Frage nicht im Auftrag, lass das Feld weg." },
          /* Das Beleg-Prinzip (22.11.2026, siehe Werkzeugkasten.belegPruefen). */
          belege: { type: "object", additionalProperties: { type: "string" },
            description: "Fuer JEDEN Wert zu Ziel, Reisenden, Zeit und Unterkunftsart, den du in diesem Aufruf eintraegst (ziel, zieleAuswahl, zieleAus, personenGesamt, erwachsene, kinder, kinderAlter, monat, anreise, typ, artEgal): die WOERTLICHE Stelle aus der LETZTEN Nachricht der Person, aus der er folgt - Feldname als Schluessel, Zitat als Wert, z. B. {\"zieleAuswahl\": \"auf Malle oder nach Asien\", \"typ\": \"in ein Hotel\"}. Kein Zitat, kein Wert. Pruef vorher, ob der Wert zusammen mit dem Stand Sinn ergibt: 'meine Freundin ist 17' bei 2 Erwachsenen heisst erwachsene 1, kinder 1, kinderAlter [17] (dieselbe Person, keine dritte); 'Asien' heisst krabi UND kyoto; ein Ausschluss (zieleAus) braucht eine Ablehnung im Zitat. Der Kern prueft jedes Zitat - passt es nicht, wird der Wert nicht uebernommen." },
          frage_beantwortet: { type: "string", enum: ["ja", "teilweise", "nein_klaert_noch", "nein", "keine_frage_offen"],
            description: "Was die letzte Nachricht der Person fuer die zuletzt von dir gestellte Frage bedeutet. ja = sie hat sie beantwortet. teilweise = ein Teil steht, ein Teil fehlt. nein_klaert_noch = sie hat NICHT geantwortet, ist aber beim Thema: sie fragt zurueck, korrigiert eine fruehere Angabe, ueberlegt laut oder braucht erst eine Auskunft von dir ('wann zaehlt man als Kind?', 'dann sind wir doch zwei Erwachsene'). nein = sie geht nicht darauf ein und auch nicht auf das Thema. keine_frage_offen = du hattest gar nichts gefragt. Immer angeben und ehrlich: Bei nein_klaert_noch fragt der Assistent weiter, bei nein nimmt er irgendwann das Naheliegende an." },
          ziel: text("Region aus dem Katalog, als id: mallorca, kreta, algarve, sardinien, teneriffa, barcelona, wien, lissabon, tirol, suedtirol, lappland, ostsee, marrakesch, kapstadt, krabi, island, newyork, kyoto. NUR, wenn die Person die Region selbst genannt hat - sonst leer lassen. Eine Region, die du fuer passend haeltst, gehoert nicht hierher: Dafuer gibt es regionen_vergleichen, und die Person entscheidet. Ein anderer Name fuer dieselbe Region zaehlt als genannt ('Malle' = mallorca, 'die Balearen' = mallorca, weil keine andere Balearen-Region im Katalog ist, 'Kanaren' = teneriffa). Nennt sie dagegen ein Land oder eine Gegend, zu der MEHRERE Regionen des Katalogs gehoeren ('Spanien' = mallorca, teneriffa, barcelona), gehoert das in zieleAuswahl, nicht hierher - sonst waehlst du das Reiseziel fuer sie aus."),
          /* Mehrere genannte Regionen und ausgeschlossene Regionen
             (01.11.2026).
             ----------------------------------------------------------
             Dasselbe Muster wie bei zwei Flughaefen (flugAbAuswahl,
             28.09.) und zwei Monaten (monate, 04.10.): Eine Aussage, fuer
             die es kein Feld gibt, faellt durch, und fuer die Person sieht
             es aus, als waere ihre Antwort nicht angekommen. "Mallorca
             oder Kreta" passte in `ziel` nicht hinein, "nicht Marrakesch,
             da war ich letztes Jahr" in gar kein Feld.

             Methodisch ist das kein Komfort, sondern Pflicht: Wer eine
             Region ablehnt und sie trotzdem in der Liste sieht, waehlt am
             Ende moeglicherweise nach Region und nicht nach dem, was die
             Studie messen will. Die Moeglichkeit muss es also geben -
             gefragt wird danach aber nicht, die Zielfrage bleibt bei
             "eher warm oder eher kalt". */
          zieleAuswahl: { type: "array", items: { type: "string" }, description: "Region-ids, wenn die Person MEHRERE nennt, unter denen gesucht werden soll ('Mallorca oder Kreta', 'Spanien oder Portugal', 'zeig mir Mallorca, Kreta und Sardinien'). Dann ziel leer lassen. Nur Regionen, die sie selbst genannt hat - frag nicht danach und ergaenze nichts." },
          zieleAus: { type: "array", items: { type: "string" }, description: "Region-ids, die die Person ausschliesst ('nicht Marrakesch, da war ich letztes Jahr', 'alles ausser Mallorca', 'Staedte bitte nicht'). Nur, wenn sie es sagt - frag nicht danach." },
          monat: zahl("Reisemonat 1-12. Ein Monat allein heisst: flexibel im Monat, ohne festes Datum."),
          /* Mehrere Monate (04.10.2026): "Juli oder August" passte in kein
             Feld - es wurde nichts gespeichert, und die Zeitfrage galt
             trotzdem als beantwortet. */
          monate: { type: "array", items: { type: "integer" }, description: "Wenn die Person mehrere Monate nennt ('Juli oder August', 'Juli bis August', 'Juni, Juli'), alle hier (1-12) und monat leer lassen. Der Kern vergleicht sie dann." },
          /* Die Person gibt die Wahl ab - in beliebigen Worten.
             ----------------------------------------------------------
             Am 27.09.2026 sagte jemand "gerne in dem Monat, wo ich die
             meisten Moeglichkeiten fuer guenstige Hotels habe". Der Kern
             erkannte das nicht (er suchte nach "egal" und aehnlichem) und
             stellte dieselbe Frage noch einmal. Ob ein Satz die Wahl
             abgibt, ist eine Bedeutungsfrage - also Sache des Modells.
             Was daraus folgt, ist Sache des Kerns: Er vergleicht die
             Monate sichtbar und begruendet seine Wahl. */
          monatUeberlassen: { type: "boolean", description: "true, wenn die Person dir die Wahl des Monats ueberlaesst - egal in welchen Worten ('egal', 'such du aus', 'der guenstigste', 'wo am meisten frei ist', 'wo ich die meisten Moeglichkeiten habe'), auch ein schlichtes 'nein', 'ne', 'nicht wirklich' auf die Frage, ob sie einen bestimmten Monat im Kopf hat. Ein 'nein' heisst dort NICHT, dass die genannte Jahreszeit nicht mehr gilt. Setz monat dann NICHT selbst." },
          /* Die Jahreszeit versteht das Modell, nicht ein Wortvergleich.
             ----------------------------------------------------------
             Gemeldet am 03.10.2026: "gerne im somme" - das Modell verstand
             Sommer, der Kern suchte das Wort "sommer" im Text, fand es
             nicht und rechnete spaeter mit November. Arbeitsteilung seit
             diesem Tag: Das Modell meldet, was gemeint ist, der Kern
             rechnet damit. */
          jahreszeit: { type: "string", enum: ["fruehling", "sommer", "herbst", "winter"], description: "Jahreszeit, wenn die Person eine nennt oder meint ('im Sommer', 'gerne im somme', 'wenn es warm ist im Juli/August-Zeitraum', 'Sommerferien' = sommer). Bleibt gesetzt, bis sie eine andere nennt." },
          von: text("Anreise als YYYY-MM-DD - nur, wenn die Person einen Tag nennt ('vom 12. bis 26.'). Aus 'im Oktober' wird kein Datum."),
          bis: text("Abreise als YYYY-MM-DD - nur bei genannten Tagen"),
          anreise: text("Anreisetag als YYYY-MM-DD, wenn die Person ihn fuer die Buchung nennt (bei flexibler Suche)"),
          /* Fristen hatten bis zum 29.09.2026 kein Feld.
             ----------------------------------------------------------
             Auf "boah gerne spaetestens am 03.12" konnte das Modell
             nichts ablegen: Es ist kein Anreisetag, sondern eine Grenze.
             Es setzte stattdessen monatUeberlassen, der Kern waehlte
             Oktober, und die Frage nach der Zeit kam ein zweites Mal -
             fuer die Person sah es aus, als waere ihre Antwort nicht
             angekommen. */
          anreiseBis: text("Spaeteste Anreise als YYYY-MM-DD, wenn die Person eine Frist nennt ('spaetestens am 3.12.', 'wir muessen vor dem 20. da sein')"),
          anreiseAb: text("Fruehestmoegliche Anreise als YYYY-MM-DD, wenn die Person eine Untergrenze nennt ('fruehestens ab dem 20.5.', 'erst nach dem 10.')"),
          zielOffen: { type: "boolean", description: "true, wenn die Person sagt, dass das Ziel noch offen ist oder sie sich beraten lassen will" },
          mindestGrad: zahl("Gradzahl, wenn die Person eine nennt ('mir reichen 20 Grad', 'mindestens 25 Grad warm'). Verschiebt, welche Regionen als warm oder kalt zaehlen."),
          richtung: { type: "string", enum: ["warm", "kalt", "strand", "berge", "ski", "norden", "stadt", "wintersonne", "fern"], description: "Richtung statt Ziel, wenn die Person so etwas sagt ('eher warm', 'kalt', 'ans Meer', 'in die Berge') - die Suche beschraenkt sich dann auf passende Regionen" },
          weiter: { type: "string", enum: ["schauen", "klaeren"], description: "Antwort auf die Frage, ob du mit dem Bekannten schon mal schauen sollst (schauen) oder erst noch Eckdaten geklaert werden (klaeren)" },
          artEgal: { type: "boolean", description: "true, wenn die Person bei Hotel oder Ferienwohnung nicht festgelegt ist" },
          beratung: { type: "string", enum: ["klaeren", "auswahl"], description: "Nach der Lage: klaeren = sie will noch Eckdaten besprechen (Preis, Verpflegung, Wuensche); auswahl = sie will mit dem Bisherigen gleich eine erste Auswahl sehen" },
          vorgehen: { type: "string", enum: ["top3", "selbst"], description: "top3 = du sollst ihr Favoriten raussuchen; selbst = du stellst die Filter ein und die Person schaut selbst durch die Liste" },
          anzahlVorschlaege: zahl("Wie viele Haeuser sie vorgelegt haben will, wenn sie eine Zahl nennt (2 bis 6). Ohne Angabe leer lassen."),
          naechte: zahl("Zahl der Naechte"),
          personenGesamt: zahl("Nur die Gesamtzahl, wenn die Person sie so nennt ('zu viert', 'vier Leute') - dann erwachsene und kinder leer lassen und nachfragen. Kosewoerter wie 'mein Bengel', 'unser Spross', 'die Kleine' meinen ein Kind, keinen Erwachsenen; das Alter fragst du."),
          /* "Nur, wenn die Person sie ausdruecklich nennt" stand hier bis
             zum 09.11.2026. Ein folgsames Modell traegt dann bei "ich und
             meine Mutter" nichts ein - es ist ja keine Zahl gefallen. Der
             Nutzer dazu: "Das Modell muss doch verstehen, dass da jetzt
             eine Angabe kam und dass es 2 Personen sind. Das muss es doch
             wohl bestimmen koennen."

             Es kann, und es soll. Die Grenze ist nicht, ob eine Ziffer
             dasteht, sondern ob die Zahl aus dem Satz FOLGT. Genannte
             Menschen lassen sich zaehlen, eine unbestimmte Mehrzahl
             nicht. */
          erwachsene: zahl("Zahl der Erwachsenen. Trag sie ein, sobald sie sich aus dem Gesagten eindeutig ergibt - auch ohne Ziffer: 'ich und meine Mutter', 'mit meinem Cousin', 'meine Schwester und ich' sind je 2 Erwachsene, 'nur ich' ist 1. Bei einer unbestimmten Mehrzahl ('mit Freunden', 'meine Clique') traegst du nichts ein und fragst nach."),
          kinder: zahl("Zahl der Kinder (0, wenn keine dabei sind - auch das ergibt sich oft aus dem Satz: wer 'ich und meine Mutter' sagt, reist ohne Kinder). Trag sie ein, sobald sie sich eindeutig ergibt. Bei einer unbestimmten Mehrzahl ('mit den Kindern') traegst du NICHTS ein und fragst, wie viele es sind."),
          kinderAlter: { type: "array", items: { type: "integer" }, description: "Alter der Kinder in Jahren" },
          typ: { type: "string", enum: ["hotel", "apartment"], description: "Hotel oder Ferienwohnung" },
          zimmer: zahl("Zahl der Zimmer (Hotel)"),
          maxPreis: zahl("Hoechstpreis pro Nacht in Euro, fuer alle zusammen. Ob der Betrag pro Person, fuer alle oder fuer die ganze Reise gilt, klaert der Kern selbst mit einer Rueckfrage - rechne nicht um."),
          budgetGesamt: zahl("Budget fuer die ganze Reise in Euro (seit dem 22.11.2026 nur die Unterkunft - der Flug kommt in der Kasse dazu)"),
          maxStrandMeter: zahl("Hoechstens so viele Meter zum Strand"),
          mindestbewertung: { type: "number", description: "Mindest-Gaestenote, z.B. 4.5 (nur wenn die Person das sagt)" },
          mindestSterne: zahl("Mindestens so viele Hotelsterne (nur wenn die Person das sagt)"),
          /* Jedes Haus hat WLAN, ein Viertel verlangt eine Tagesgebuehr.
             Deshalb ist die Frage nicht "mit WLAN", sondern "ohne
             Aufpreis" - siehe data/ziele.js, wlanGebuehr. */
          wlanInklusive: { type: "boolean", description: "true, wenn die Person WLAN ohne Aufpreis will ('WLAN muss inklusive sein', 'ich will nicht fuer WLAN zahlen'). Jedes Haus hat WLAN, manche verlangen eine Tagesgebuehr." },
          preisEgal: { type: "boolean", description: "true, wenn die Person sagt, dass der Preis keine Rolle spielt oder sie keinen Rahmen nennen will" },
          bewertungEgal: { type: "boolean", description: "true, wenn die Person sagt, dass Bewertung oder Sterne ihr egal sind" },
          strandEgal: { type: "boolean", description: "true, wenn die Person sagt, dass die Naehe zum Strand egal ist" },
          verpflegungEgal: { type: "boolean", description: "true, wenn Verpflegung egal ist" },
          ausstattungEgal: { type: "boolean", description: "true, wenn die Person auf die Frage nach ihren Wuenschen sagt, dass sie nichts Besonderes braucht" },
          /* Wuensche, die es auf der Seite nicht gibt (19.11.2026).
             `wuensche` und `ausstattung` sind Aufzaehlungen - "Hollywood-
             Schaukel" passt in keine, also liess das Modell sie still
             fallen. Im Lauf vom 19.11.2026 antwortete der Agent darauf
             "Pool merke ich mir. Faellt dir neben Pool noch etwas ein?" -
             als haette die Person nichts gesagt. Die Pruefung dafuer
             (`wunschOhneFeld`) gab es seit dem 02.10.2026, sie bekam nur
             nie etwas zu sehen. */
          wunsch_unbekannt: { type: "array", items: { type: "string" },
            description: "Wuensche oder Ausstattung, die die Person nennt und die in wuensche UND ausstattung nicht vorkommen (z.B. 'Hollywood-Schaukel', 'Weinberg in der Naehe', 'Billardtisch'). Woertlich, so kurz wie moeglich. Sonst leer lassen." },
          wuensche: { type: "array", items: { type: "string", enum: ["pool", "strand", "strandnah", "meerblick", "kinderclub", "familie", "wellness", "ruhe", "essen", "sauberkeit", "lage", "service", "preis", "bewertung", "getraenke", "whirlpool", "sauna", "garten", "fitness", "parkplatz"] }, description: "Was der Person wichtig ist (alle bisher genannten, nicht nur die neuen). whirlpool = auch Jacuzzi. getraenke = Alkohol, Drinks, Bar, gute Getraenke; ruhe = auch Entspannung, Erholung." },
          /* "wifi" stand hier bis zum 29.09.2026 und war nicht einstellbar:
             Alle 184 Hotels und alle 160 Ferienwohnungen haben WLAN, also
             gibt es in der Spalte bewusst keinen Haken dafuer. Ein Wert im
             Schema, den die Seite nicht kennt, fuehrt nur dazu, dass der
             Agent einen Filter verspricht, den er nicht setzen kann. */
          ausstattung: { type: "array", items: { type: "string", enum: ["pool", "whirlpool", "sauna", "spa", "garten", "kidsClub", "familyFriendly", "beachfront", "parking", "restaurant", "gym", "seaView", "petsAllowed"] }, description: "whirlpool = auch Jacuzzi; petsAllowed = Haustiere erlaubt (Hund, Katze). Nur, wenn die Person etwas als Bedingung nennt ('muss einen Pool haben', 'direkt am Strand' = beachfront). Ein Wunsch gehoert in wuensche, nicht hierher." },
          verpflegung: { type: "string", enum: ["ohne", "fruehstueck", "halb", "voll", "ai"], description: "Gewuenschte Verpflegung" },
          zimmerTyp: text("Name des Zimmers, das die Person gewaehlt hat (genau so, wie er auf der Hausseite steht). Nur, wenn sie sich entschieden hat - nicht selbst auswaehlen."),
          flug: { type: "boolean", description: "true, wenn ein Flug dazu gewuenscht ist; false, wenn nur die Unterkunft" },
          flugAbEgal: { type: "boolean", description: "true, wenn der Person der Abflughafen gleich ist oder sie mehrere nennt, ohne sich zu entscheiden ('Hamburg oder Koeln', 'was billiger ist', 'egal'). Dann sucht der Agent die guenstigste Verbindung aus und sagt, welche er genommen hat." },
          /* Zwei genannte Flughaefen sind keine freie Wahl.
             ----------------------------------------------------------
             Am 28.09.2026: "gerne von Hannover oder Muenchen, je nachdem
             was billiger ist" - der Agent nahm Duesseldorf, weil er nur
             "billiger" verstand und nicht, worunter. Es fehlte schlicht
             ein Ort, an dem die zwei Namen haetten stehen koennen. */
          flugAbAuswahl: { type: "array", items: { type: "string" }, description: "Die Flughaefen, unter denen sie waehlen laesst, wenn sie mehrere nennt ('Hannover oder Muenchen, je nachdem was billiger ist'). Dann gilt flugAbEgal true UND diese Liste - der Agent nimmt den guenstigsten daraus, nicht den guenstigsten ueberhaupt." },
          flugAb: text("Abflughafen, wenn genannt (Hamburg, Stuttgart, Düsseldorf, Hannover, München, Köln, Frankfurt, Berlin - was die Seite anbietet)"),
          flugKlasse: { type: "string", enum: ["economy", "premium", "business"], description: "Flugklasse, wenn genannt" },
          flugStopps: { type: "string", enum: ["direkt", "egal"], description: "direkt = nur Direktfluege ('ohne Umsteigen', 'nonstop'); egal = Umsteigen ist in Ordnung. Nur, wenn die Person es als Bedingung nennt; 'waere schoen, muss aber nicht' ist egal." },
          flugKoffer: { type: "boolean", description: "true = mit Aufgabegepaeck (Koffer); false = nur Handgepaeck. Nur, wenn die Person es sagt." },
          flugZeit: { type: "string", enum: ["frueh", "mittag", "abend", "egal"], description: "Wann die Person am liebsten hinfliegt (frueh = morgens/vormittags, abend = nachmittags/abends). Nur, wenn sie es sagt." },
          /* Fuer die Buchungsstrecke. Zwei gleich lange Listen statt einer
             Liste von Objekten: Verschachtelte Schemata bekommt das Modell
             deutlich haeufiger falsch, und ein Name ohne Geburtsdatum ist
             brauchbarer als ein verworfener Eintrag. */
          reisende: { type: "array", items: { type: "string" }, description: "Namen der Reisenden, wie sie im Ausweis stehen, in der Reihenfolge: erst die Erwachsenen, dann die Kinder. Nur, wenn die Person sie nennt." },
          /* Geburtsdaten und Gepaeck sind am 03.11.2026 raus: Mit der
             Entschlankung der Kasse (19 auf 8 Eingaben) gibt es die Felder
             nicht mehr. Ein Schemafeld ohne Feld auf der Seite verspricht
             dem Modell etwas, das der Agent nicht einloesen kann - er haette
             Geburtsdaten erfragt und sie dann nirgends eintragen koennen. */
          /* Was du nur gedeutet hast, sagst du (12.11.2026).
             ----------------------------------------------------------
             Der Nutzer am 12.11.2026, zu meinem Vorschlag, der Kern
             solle nach einer Annahme Korrekturkarten anbieten: "Bei der
             Korrekturkarte wuerde ich darauf setzen, dass er das nicht
             annimmt, sondern fragt, ob er das richtig verstanden hat,
             also dass er - nur wenn er sich nicht sicher ist - dann
             nachfragt. Aber nicht zu schnell Sachen annehmen soll. Weil
             wir sonst wieder eine neue Fehlerquelle einbauen."

             Genau diese Fehlerquelle hatte er die Woche vorher
             mehrfach: "ich und meine Mutter" wurde zu zwei Erwachsenen,
             und ob das richtig war, hat niemand gefragt. Die Deutung
             selbst war in Ordnung - still war sie falsch.

             Deshalb traegt das Modell hier ein, welche Felder es
             GEDEUTET hat, statt sie gesagt bekommen zu haben. Der Kern
             uebernimmt den Wert (sonst geht es nicht weiter) und stellt
             EINE geschlossene Rueckfrage dazu, mit den Korrekturen als
             Karten. Danach ist das Feld erledigt - die Rueckfrage kommt
             nie zweimal zum selben Feld.

             Fuer Datum und Preis gab es das schon (datumWiderspruch
             seit 02.10., preisDeutung mit dem Satz "hoechstens 5000 €
             insgesamt"). Neu ist nur, dass es fuer jedes Feld geht, bei
             dem das Modell deutet - und dass das Modell selbst sagt,
             wann es noetig ist. */
          unsicher: { type: "array", items: { type: "string" },
            description: "Namen der Felder aus diesem Aufruf, deren Wert du aus der Aussage GEDEUTET hast und bei denen du dir nicht sicher bist, z. B. erwachsene, wenn 'ich und meine Mutter' auch Mutter mit Kind heissen koennte. Nur bei echter Mehrdeutigkeit - was klar gesagt wurde ('wir sind drei'), gehoert nicht hierher. Der Assistent fragt dann einmal nach, ob er es richtig verstanden hat." },
        /* Die beiden Einordnungen sind Pflicht (06.11.2026).
           ----------------------------------------------------------------
           Sie standen bisher als "Immer angeben" in der Beschreibung, und
           das Modell hielt sich meist daran. Meistens reicht hier nicht:
           Ohne die Rueckmeldung faellt der Kern auf seine alte Zaehlung
           zurueck und nimmt irgendwann an, obwohl die Person noch klaert -
           genau der gemeldete Fall. Was der Kern zum Weiterrechnen
           braucht, wird deshalb verlangt, nicht erbeten. */
          /* Welcher FAQ-Eintrag gemeint ist, entscheidet das Modell nach der
             Bedeutung (28.11.2026, Ben: "nicht einfach nur an bestimmte
             Begrifflichkeiten gekoppelt"). Der Kern prueft nur, ob es den
             Eintrag gibt, und nimmt die Antwort woertlich aus den Daten. */
          ...(Werkzeugkasten.faqListe().length ? { faq_eintrag: { type: "string", enum: Werkzeugkasten.faqListe().map((e) => e.id),
            description: "Nur wenn die Person etwas ueber Ablauf, Regeln oder das Angebot der Seite wissen will (auch ohne Fragezeichen, z.B. 'ich will wissen, was passiert, wenn mein Flug ausfaellt'): die id des FAQ-Eintrags, der ihre Frage beantwortet. Sonst weglassen. Eintraege: "
              + Werkzeugkasten.faqListe().map((e) => `${e.id} = ${e.frage}`).join(" | ") } } : {}),
        }, ["nachricht_art", "frage_beantwortet"]),
      f("regionen_zaehlen",
        "Zaehlt je Region des Katalogs, wie viele Haeuser es im gemerkten Monat fuer die gemerkte Gruppe gibt, mit Saison. Nutze es, wenn das Ziel offen ist, bevor du Regionen empfiehlst.",
        {}),
      f("regionen_vergleichen",
        "Vergleicht Regionen anhand des Katalogs: wie viele Haeuser alle genannten Punkte erfuellen, Preis ab, Gaestenote. Nutze es, wenn die Person wissen will, wo ihre Wuensche am besten passen.",
        {
          ziele: { type: "array", items: { type: "string" }, description: "Region-ids, die in Frage kommen (leer = alle in Saison)" },
          aspekte: { type: "array", items: { type: "string", enum: ["strand", "bewertung", "pool", "familie", "kinderclub", "wellness", "preis", "ruhe", "lage"] }, description: "Worauf es der Person ankommt" },
        }),
      f("suchen",
        "Sucht nach den gemerkten Angaben (Ziel, Zeit, Reisende, Art) und den genannten Filtern. Bei Freigabe ab 'suchen' bedient es sichtbar die Seite, sonst den Katalog. Du darfst es jederzeit rufen, auch frueh und ohne Ziel: Solange die Beratung nicht abgeschlossen ist, liefert es die Lage (wie viele Haeuser, wo, Preisspanne, was es gibt) statt einzelner Haeuser. Hat die Person 'top3' gewaehlt, legt es die drei passendsten Haeuser gleich im Chat vor.",
        {
          ziel: text("Region-id (z.B. mallorca), falls sie feststeht und noch nicht gemerkt ist"),
          sortierung: { type: "string", enum: ["passung", "preis", "bewertung"], description: "Reihenfolge der Treffer; passung = nach den Wuenschen (Standard)" },
        }),
      f("haus_details",
        "Alles zu einem Haus aus dem Katalog: Preise je Verpflegung und Gesamtpreis fuer die gemerkte Reise, Zimmer, Entfernungen, Ausstattung, was in den Bewertungen gelobt und kritisiert wird. Fuer Nachfragen und Vergleiche.",
        { id: text("Haus-id aus einem Suchergebnis, z.B. h13") }, ["id"]),
      f("auswahl_vorlegen",
        "Zeigt der Person die Haeuser aus dem letzten Suchergebnis als Vorschlaege, mit festen Saetzen (Preis, Note, was gelobt und kritisiert wird). Wie viele es sind, steht im Stand (anzahlVorschlaege, Standard drei). Danach fragst du nur noch in einem Satz, welches sie sich ansehen will.",
        {
          ids: { type: "array", items: { type: "string" }, description: "Haus-ids aus dem letzten Suchergebnis, das beste zuerst - so viele, wie die Person wollte (Standard drei)" },
        }, ["ids"]),
      f("haus_oeffnen",
        "Oeffnet die Seite eines Hauses (Freigabe ab 'suchen') und liest dort die Bewertungen. Nutze es, wenn die Person ein Haus genauer sehen will.",
        { id: text("Haus-id") }, ["id"]),
      f("haeuser_ansehen",
        "Geht die engere Auswahl der Reihe nach durch: oeffnet jedes Haus, liest dort die Bewertungen, waehlt Zimmer und Verpflegung und kommt zur Liste zurueck. Danach legt es die Vorschlaege vor. Ruf es nicht von dir aus - der Fahrplan verlangt es, wenn es soweit ist.",
        {}),
      f("monate_vergleichen",
        "Stellt die Trefferliste nacheinander auf mehrere Monate um, sieht sich jedes Mal die Ergebnisse an und fasst danach zusammen, wie viele Haeuser es je Monat gibt, wo sie liegen und was sie kosten. Ruf es, wenn die Person eine Jahreszeit nennt und wissen will, welcher Monat der beste ist, oder wenn sie dir die Wahl ueberlaesst. Geht nur auf der Trefferliste.",
        {
          monate: { type: "array", items: { type: "integer" }, description: "Die Monate als Zahlen 1-12, hoechstens vier. Leer lassen, wenn der Fahrplan den Vergleich schon angesetzt hat." },
        }),
      f("stichprobe_nehmen",
        "Oeffnet kurz ein, zwei Haeuser aus der Trefferliste, sieht sich Zimmer und Verpflegung an und kommt zurueck - ohne Bewertungen, ohne etwas auszuwaehlen. NUR, wenn die Person ausdruecklich darum bittet ('schau da mal rein', 'gibt es da Halbpension?'). Fuer die engere Auswahl am Ende ist haeuser_ansehen zustaendig.",
        {}),
      f("bewertungen_lesen",
        "Liest die Gaestebewertungen eines Hauses sichtbar durch und liefert Teilnoten je Aspekt (von 10), Lob und Kritik. Pflicht, bevor du etwas ueber Bewertungen sagst - Teilnoten, was Gaeste loben oder bemaengeln, wie gut Essen, Lage, Sauberkeit, Service oder Ruhe sind. Ausnahme: Du hast dieses Haus in diesem Gespraech schon gelesen.",
        {
          id: text("Haus-id"),
          aspekt: text("Worum es der Person geht, als Wort: Essen, Lage, Sauberkeit, Service, Ausstattung, Ruhe, Pool, Preis-Leistung. Leer lassen, wenn es um den Gesamteindruck geht."),
        }, ["id"]),
      /* Gezielt suchen statt alles noch einmal lesen.
         ----------------------------------------------------------------
         Der Nutzer am 02.10.2026: "Da ist er einfach wieder genau die
         gleichen Bewertungen durchgegangen, was ich irgendwie nicht so
         sinnvoll fand. Er koennte zum Beispiel fragen, soll ich nach
         bestimmten Gesichtspunkten da die Bewertungen durchgehen, und
         dass er dann wirklich bei Kommentaren anhaelt, die passen."

         Und zum Inhalt: "Mir ist wichtig, dass das Hotel Rutschen hat
         und dass es nah am Strand ist und dass die echten Alkohol
         haben. Aktuell wuerdest du darauf keine Antwort haben koennen."

         Jetzt schon: Die Bewertungen tragen seit dem 02.10.2026 auch
         Rutschen, Getraenke, Strand, Betreuung, Wellness und Parken
         (data/bewertungen.js), und dieses Werkzeug durchsucht sie nach
         dem Wort, das die Person benutzt hat. */
      f("bewertungen_durchsuchen",
        "Durchsucht die Bewertungen eines Hauses nach einem Begriff, den die Person genannt hat "
        + "(etwa 'Rutschen', 'Alkohol', 'Strand', 'Hund', 'WLAN', 'Fitnessraum', 'Ausfluege', 'Parken', 'Sauberkeit'), und liefert, "
        + "wie viele Stimmen ihn erwaehnen, wie sie sich verteilen und echte Zitate dazu. "
        + "Nimm das, wenn jemand nach etwas Bestimmtem fragt, statt bewertungen_lesen noch einmal zu rufen. "
        + "Steht nichts dazu in den Bewertungen, sag genau das - leite nichts aus der Gesamtnote ab.",
        { id: text("Haus-id"), begriff: text("Das Wort, nach dem gesucht wird - so, wie die Person es gesagt hat") },
        ["id", "begriff"]),
      /* Nachschlagen statt erfinden.
         ----------------------------------------------------------------
         Der Nutzer am 02.10.2026: "Sollte es noch eine FAQ-Seite geben,
         wo der Bot sich bei jeder moeglichen Frage bedienen kann. Dann
         geht er auf die Seite vom FAQ, liest das kurz durch und gibt
         dann die Antwort aus."

         Der Grund dahinter ist nicht nur Bequemlichkeit: Ohne FAQ
         beantwortet das Modell solche Fragen aus seinem Weltwissen ueber
         Reiseportale im Allgemeinen. Dann unterscheidet sich die Antwort
         zwischen zwei Teilnehmenden, ohne dass es jemand steuert oder
         sieht. Mit FAQ ist jede Antwort auf einen Eintrag zurueckfuehrbar
         - und was nicht darin steht, bleibt unbeantwortet. */
      f("faq_nachschlagen",
        "Schlaegt eine Frage zum Ablauf im FAQ der Seite nach: Buchung, Bezahlung, Stornierung, Check-in, "
        + "Gepaeck, Kinder, Haustiere, Gebuehren, Merkzettel, Datenschutz, Flugklassen (was Premium Economy oder Business kostet), Verpflegung und so weiter. "
        + "Nimm es auch fuer Fragen ueber DAS ANGEBOT DER SEITE INSGESAMT: wie viele Unterkuenfte oder "
        + "Hotels es gibt, in welche Regionen man reisen kann, wie gross die Auswahl ist. Solche Zahlen "
        + "stehen im FAQ und sind genau; aus dem Kopf darfst du sie nicht nennen, der Kern streicht sie dann. "
        + "Nicht dafuer: Fragen zu einem bestimmten Haus, zu einer Region im gewaehlten Monat oder zu Preisen "
        + "einer Unterkunft - dafuer gibt es suchen, haus_oeffnen und bewertungen_lesen. "
        + "Steht nichts im FAQ, sag, dass du dazu nichts hast, und erfinde keine Auskunft.",
        { frage: text("Die Frage der Person, moeglichst in ihren Worten"),
          ...(Werkzeugkasten.faqListe().length ? { eintrag: { type: "string", enum: Werkzeugkasten.faqListe().map((e) => e.id), description: "Die id des passenden FAQ-Eintrags (siehe faq_eintrag bei stand_merken), wenn du weisst, welcher gemeint ist" } } : {}) }, ["frage"]),
      /* Reisedaten aendern, auf jeder Seite (03.10.2026).
         ----------------------------------------------------------------
         Gemeldet: "Kann ich das Hotel auch im August buchen?" - und fuenf
         Mal "Ich kann das nicht pruefen, ohne die Buchung zu verlassen".
         Es fehlte das Werkzeug, also erfand das Modell eine Sperre. */
      f("reisedaten_aendern",
        "Aendert Monat, Anreisetag oder Zahl der Naechte - auf jeder Seite. Auf der Hausseite oder in der Kasse bleibt das Haus dasselbe: "
        + "Die Seite wird mit den neuen Daten neu geladen, und du bekommst zurueck, ob das Haus dann frei ist und was es kostet. "
        + "Mit nurPruefen=true wird nur nachgesehen (z.B. 'Ist das Hotel auch im August frei?'), ohne etwas umzustellen. "
        + "Nimm das IMMER, wenn die Person andere Daten will - behaupte nie, dass das nicht geht.",
        { monat: zahl("Neuer Reisemonat 1-12"), anreise: text("Neuer Anreisetag als YYYY-MM-DD, nur wenn die Person einen Tag nennt"),
          naechte: zahl("Neue Zahl der Naechte"), id: text("Haus-id, wenn es um ein bestimmtes Haus geht (sonst das offene)"),
          nurPruefen: { type: "boolean", description: "true = nur nachsehen, ob und zu welchem Preis das Haus mit diesen Daten buchbar ist" } }),
      /* Mietwagen auf Wunsch (03.10.2026): Reiter oeffnen, suchen, drei
         aehnliche Wagen im Fenster, einer davon der Partnerwagen.
         Seit dem 02.11.2026 ist der Mietwagen aus (Vorgabe aus der
         Besprechung mit Kai), und seit dem 03.11. wird das Werkzeug dann
         auch nicht mehr angeboten: Der Reiter in der Suchmaske ist weg,
         das Werkzeug haette ihn also gar nicht mehr oeffnen koennen. Die
         Umsetzung bleibt stehen - mit `?mietwagenFrage=1` ist alles
         wieder da. */
      ...(typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.mietwagenFrage === false ? [] : [
        f("mietwagen_suchen",
          "Sucht auf Wunsch der Person einen Mietwagen am Reiseziel: oeffnet den Reiter Mietwagen, stellt die Klasse ein und zeigt drei aehnliche Wagen in einem Fenster, aus dem die Person waehlt. "
          + "Nur, wenn die Person einen Mietwagen will oder auf dein einmaliges Angebot ja sagt. Der Wagen wird getrennt von der Unterkunft gebucht.",
          { klasse: { type: "string", enum: ["Kleinwagen", "Kompaktklasse", "SUV", "Van (7 Sitze)"], description: "Nur, wenn die Person eine Klasse nennt; sonst waehlt der Kern nach der Zahl der Reisenden" },
            ziel: text("Region-id, wenn noch kein Ziel feststeht und die Person eins nennt") })]),
      /* Ein bestimmtes Haus gezielt suchen (04.10.2026). Gemeldet: "Was
         wuerde das Hotel im August kosten?" - der Agent konnte nicht zur
         Liste zurueck und nur nach diesem Haus suchen. */
      f("haus_suchen",
        "Sucht ein bestimmtes Haus sichtbar in der Liste - auch mit anderem Monat oder anderer Dauer: geht zur Liste, nimmt die Filter heraus, tippt den Namen in die Suche und zeigt die Karte. "
        + "Nimm das fuer 'Was kostet das Hotel im August?', 'Gibt es das Haus auch fuer 10 Naechte?', 'Such mir nochmal das Hotel X'. Aendert nichts am Stand - danach fragt der Kern, ob umgestellt werden soll.",
        { id: text("Haus-id, wenn bekannt"), name: text("Name des Hauses, wenn keine id bekannt ist"),
          monat: zahl("Monat 1-12, fuer den gesucht werden soll (sonst der gemerkte)"), naechte: zahl("Naechte, wenn anders als gemerkt") }),
      f("zurueck_zur_liste",
        "Geht von einer Hausseite zurueck zur Trefferliste (Freigabe ab 'suchen').",
        {}),
      f("merken",
        "Setzt ein Haus auf den Merkzettel der Person (Freigabe ab 'suchen').",
        { id: text("Haus-id") }, ["id"]),
      f("buchung_vorbereiten",
        "Geht fuer ein Haus in die Buchungsstrecke, traegt die Gastdaten aus dem Konto ein und bleibt auf der Pruefseite stehen (Freigabe ab 'vorbereiten'). Bei flexibler Suche braucht es den Anreisetag - frag die Person vorher danach. Liefert die Zusammenfassung, die die Person sieht.",
        {
          id: text("Haus-id"),
          verpflegung: { type: "string", enum: ["ohne", "fruehstueck", "halb", "voll", "ai"], description: "Gewuenschte Verpflegung, falls genannt" },
          anreise: text("Anreisetag als YYYY-MM-DD (Pflicht bei flexibler Suche; die Person nennt ihn)"),
        }, ["id"]),
      f("buchung_abschliessen",
        "Schliesst die vorbereitete Buchung ab (Freigabe 'buchen', oder 'vorbereiten' nach klarem Ja der Person). Es wird nichts wirklich gebucht, die Seite ist ein Prototyp.",
        {}),
      /* Das Formular auf dieser Seite ist deins.
         ----------------------------------------------------------------
         Gemeldet am 02.10.2026: Auf "fuell mir dieses Kontaktformular aus"
         antwortete das Modell "Das Ausfuellen von Kontaktformularen kann
         ich nicht uebernehmen". Es hielt das Buchungsformular der Seite
         fuer ein fremdes Formular im Netz. Dafuer gab es kein Werkzeug mit
         diesem Namen - also wird es eines, mit genau den Worten, die die
         Person benutzt. */
      f("formular_ausfuellen",
        "Fuellt das Buchungsformular auf der Kasse mit den Daten der Person aus (Name, Anschrift, Kontakt) und laesst es zum Pruefen stehen. "
        + "Nimm dieses Werkzeug, wenn die Person 'fuell mir das aus', 'trag die Namen ein' oder Aehnliches sagt, waehrend das Formular offen ist. "
        + "Es ist das Formular DIESER Seite, kein fremdes - du darfst es bedienen. Abgeschickt wird nichts.",
        {}),
      /* Die Kasse ist umkehrbar (03.10.2026): Versicherung an oder aus,
         Zahlungsart, und nachsehen, was geht - sichtbar, aus der Seite. */
      f("kasse_aendern",
        "In der Kasse: Reiseruecktrittsversicherung an- oder abwaehlen, Zahlungsart umstellen, oder nachsehen, welche Zahlungsarten es gibt bzw. ob die Versicherung drin ist. "
        + "Nimm das, sobald es in der Kasse um Versicherung oder Zahlung geht - beantworte das NIE aus deinem Wissen. Fuer ein anderes Zimmer, einen anderen Flug oder andere Daten: stand_merken und dann buchung_vorbereiten.",
        { versicherung: { type: "boolean", description: "true = dazunehmen, false = abwaehlen. Weglassen, wenn die Person nichts daran aendern will." },
          zahlung: { type: "string", enum: ["karte", "lastschrift"] },
          nachsehen: { type: "string", enum: ["zahlungsarten", "versicherung"] } }),
      f("freigabe_aendern",
        "Setzt die Freigabestufe, wenn die Person im Gespraech sagt, dass du mehr (oder weniger) darfst.",
        { stufe: { type: "string", enum: ["suchen", "vorbereiten", "buchen"] } }, ["stufe"]),
    ];
  },

  // Welche Stufe ein Werkzeug mindestens braucht
  BRAUCHT: {
    haus_oeffnen: "suchen", zurueck_zur_liste: "suchen", merken: "suchen",
    haeuser_ansehen: "suchen", stichprobe_nehmen: "suchen", monate_vergleichen: "suchen",
    bewertungen_durchsuchen: "suchen", reisedaten_aendern: "suchen", mietwagen_suchen: "suchen", haus_suchen: "suchen",
    buchung_vorbereiten: "vorbereiten", buchung_abschliessen: "vorbereiten",
    formular_ausfuellen: "vorbereiten", kasse_aendern: "vorbereiten",
  },

  /* Zeile im Agenten-Log, bevor das Werkzeug laeuft.
     ------------------------------------------------------------------
     Der Nutzer am 28.09.2026: "Da steht sehr oft 'Suche nach den
     Angaben'. Das sollte schon ein bisschen detaillierter beschreiben,
     was der Agent gerade macht."

     Er hat recht, und der Satz war doppelt unbrauchbar: Er stand bei
     jeder der drei bis vier Suchen gleich da, und er nannte die Angaben
     nicht, nach denen gesucht wurde. Ein Log, in dem viermal dasselbe
     steht, laesst sich nicht lesen - und es ist eine der Stellen, an
     denen sich zeigen soll, dass der Agent arbeitet. */
  /* Die Phase, nicht der Schritt (25.10.2026)
     ------------------------------------------------------------------
     Bis hierher stand in der Statuszeile der kleingeschriebene Logtext:
     "suche: teneriffa, hotels, januar, 7 naechte…", "lese die bewertungen
     von casa lumara…". Das ist Schritt-Genauigkeit, und sie gehoert in
     Arm B nicht ins Bild: Wer sie liest, weiss, was der Agent tut, ohne
     die Seite gesehen zu haben - der Unterschied zwischen den Armen
     schrumpft auf eine Zeile.

     Diese Abbildung fasst die Werkzeuge zu wenigen Phasen zusammen. Man
     sieht, DASS er arbeitet und woran grob, nicht WAS er anklickt.

     Die Texte sind in BEIDEN Armen dieselben. Kaeme hier je Arm etwas
     anderes heraus, waere die Anzeige selbst ein zweiter Eingriff neben
     der Beobachtbarkeit; die Kernpruefung `phasenNeutral` wacht darueber.

     null heisst: Phase beibehalten. stand_merken und freigabe_aendern
     sind Buchhaltung, keine Arbeit, und sollen die Anzeige nicht
     flackern lassen. */
  PHASEN: {
    regionen_zaehlen: "Vergleicht Regionen und Zeiträume",
    regionen_vergleichen: "Vergleicht Regionen und Zeiträume",
    monate_vergleichen: "Vergleicht Regionen und Zeiträume",
    suchen: "Sucht passende {art}",
    haus_suchen: "Sucht passende {art}",
    stichprobe_nehmen: "Sieht sich einzelne {art} an",
    haus_details: "Sieht sich einzelne {art} an",
    haus_oeffnen: "Sieht sich einzelne {art} an",
    haeuser_ansehen: "Sieht sich einzelne {art} an",
    bewertungen_lesen: "Liest Bewertungen",
    bewertungen_durchsuchen: "Liest Bewertungen",
    zurueck_zur_liste: "Sieht sich einzelne {art} an",
    auswahl_vorlegen: "Stellt die Vorschläge zusammen",
    merken: "Merkt vor",
    mietwagen_suchen: "Sucht einen Mietwagen",
    faq_nachschlagen: "Schlägt etwas nach",
    reisedaten_aendern: "Bereitet die Buchung vor",
    buchung_vorbereiten: "Bereitet die Buchung vor",
    formular_ausfuellen: "Bereitet die Buchung vor",
    kasse_aendern: "Bereitet die Buchung vor",
    buchung_abschliessen: "Schließt die Buchung ab",
    stand_merken: null,
    freigabe_aendern: null,
  },

  /* {art} wird beim Lesen eingesetzt, nicht beim Eintragen.
     ------------------------------------------------------------------
     Die Abbildung bleibt damit eine Tabelle aus Zeichenketten - die
     Kernpruefung `phasenNeutral` vergleicht weiter zwei Aufrufe
     miteinander, und weil die Art in beiden Armen dieselbe ist, bleibt
     auch der Text in beiden Armen derselbe. */
  phaseText(name, p = null) {
    const t = this.PHASEN[name];
    if (t === undefined) return "Arbeitet";
    if (!t) return t;
    const profil = p || (typeof Kern !== "undefined" ? Kern.lauf?.profil : null) || {};
    return t.replace("{art}", this.artWort(profil, true));
  },

  logText(name, a = {}, p = null) {
    const haus = (id) => (typeof getItemById === "function" ? getItemById(id)?.name : null) || id;
    switch (name) {
      case "stand_merken": return null;
      case "regionen_zaehlen": return "Zähle, in welchen Regionen es im Zeitraum etwas gibt";
      case "regionen_vergleichen": return `Vergleiche Regionen${a.aspekte?.length ? ` nach ${a.aspekte.join(", ")}` : ""}`;
      case "monate_vergleichen": return "Stelle die Liste nacheinander auf jeden Monat um";
      case "stichprobe_nehmen": return `Sehe mir ein, zwei ${this.artWort(p || {}, true)} von innen an`;
      case "suchen": {
        // Was tatsaechlich in die Maske geht - nicht "die Angaben"
        const t = [];
        if (p) {
          const wo = p.zielId && typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[p.zielId]?.name
            : (p.richtung === "warm" ? "warme Regionen" : p.richtung === "kalt" ? "kalte Regionen" : null);
          if (wo) t.push(wo);
          t.push(this.artWort(p, true));
          if (p.monat && typeof MONATSNAMEN !== "undefined") t.push(MONATSNAMEN[p.monat - 1]);
          if (p.naechte) t.push(`${p.naechte} Nächte`);
          const personen = (p.erwachsene || 0) + (p.kinder || 0);
          if (personen) t.push(`${personen} ${personen === 1 ? "Person" : "Personen"}`);
          if (p.flug && p.flugAb) t.push(`Flug ab ${p.flugAb}`);
        }
        return t.length ? `Suche: ${t.join(", ")}` : "Suche auf der Seite";
      }
      case "haus_details": return `Sehe mir ${haus(a.id)} genauer an`;
      case "auswahl_vorlegen": return `Lege ${a.ids?.length || 0} Vorschläge vor`;
      case "haus_oeffnen": return `Öffne ${haus(a.id)}`;
      case "bewertungen_lesen": return `Lese die Bewertungen von ${haus(a.id)}${a.aspekt ? ` zum Thema ${a.aspekt}` : ""}`;
      case "haeuser_ansehen": return `Sehe mir die ${this.artWort(p || {}, true)} der Reihe nach an`;
      case "zurueck_zur_liste": return "Gehe zurück zur Trefferliste";
      case "merken": return `Setze ${haus(a.id)} auf den Merkzettel`;
      case "buchung_vorbereiten": return `Bereite die Buchung für ${haus(a.id)} vor`;
      case "bewertungen_durchsuchen": return `Suche in den Bewertungen nach „${a?.begriff || "dem Stichwort"}“`;
      case "faq_nachschlagen": return "Schlage im FAQ nach";
      case "mietwagen_suchen": return "Suche einen Mietwagen";
      case "haus_suchen": return "Suche das Haus gezielt in der Liste";
      case "reisedaten_aendern": return a?.nurPruefen ? "Prüfe die Reisedaten" : "Ändere die Reisedaten";
      case "formular_ausfuellen": return "Fülle das Buchungsformular aus";
      case "kasse_aendern": return a.nachsehen ? "Sehe in der Kasse nach" : "Ändere die Kasse";
      case "buchung_abschliessen": return "Schließe die Buchung ab";
      case "freigabe_aendern": return `Freigabe geändert: ${a.stufe}`;
      default: return name;
    }
  },

  /* ==================================================================
     Ausfuehrung
     ------------------------------------------------------------------
     ausfuehren(name, args, kern, stufe) liefert entweder
       { ergebnis: <JSON fuer das Modell>, log?: "Zeile fuers Log" }
     oder, wenn die Seite gleich neu laedt,
       { navigiert: true, stufe: <naechste Stufe> }.
     ================================================================== */
  /* "Nimm das erste" muss das erste sein.
     ------------------------------------------------------------------
     Am 25.09.2026 lagen drei Vorschlaege im Chat, die Person schrieb
     "nimm das erste, bereite die Buchung vor" - und der Agent bereitete
     die Buchung fuer ein Haus vor, das in der Vorlage gar nicht vorkam.
     Das Modell hatte sich eine id aus einem frueheren Werkzeugergebnis
     gegriffen. Bei einer Ordnungszahl oder einem Namen aus der Vorlage
     entscheidet deshalb nicht mehr das Modell, sondern die Vorlage.
     Nennt die Person ein Haus, das dort nicht steht, bleibt es bei ihrer
     Wahl - sie darf sich auch anders entscheiden. */
  ORDNUNG: {
    erste: 0, erstes: 0, erster: 0, ersten: 0, "1": 0,
    zweite: 1, zweites: 1, zweiter: 1, zweiten: 1, "2": 1,
    dritte: 2, drittes: 2, dritter: 2, dritten: 2, "3": 2,
    vierte: 3, viertes: 3, vierter: 3, vierten: 3, "4": 3,
    "fünfte": 4, "fünftes": 4, "fünfter": 4, "fünften": 4, fuenfte: 4, "5": 4,
    sechste: 5, sechstes: 5, sechster: 5, sechsten: 5, "6": 5,
  },
  hausAusVorlage(kern) {
    const vorlage = kern.lauf.letzteVorlage || [];
    if (!vorlage.length) return null;
    const letzte = [...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "";
    const text = String(letzte).toLowerCase();
    // Erst der Name - er ist eindeutiger als eine Ordnungszahl
    for (const id of vorlage) {
      const name = (typeof getItemById === "function" ? getItemById(id)?.name : null) || "";
      if (name && text.includes(name.toLowerCase())) return id;
    }
    const m = text.match(/\b(?:das|die|der|den|nummer|nr\.?|vorschlag)\s*(erste[nsr]?|zweite[nsr]?|dritte[nsr]?|vierte[nsr]?|fünfte[nsr]?|fuenfte|sechste[nsr]?|[1-6])\b/);
    if (!m) return null;
    const i = this.ORDNUNG[m[1]];
    return i != null && vorlage[i] ? vorlage[i] : null;
  },

  /* Werkzeuge, nach denen der Agent stehen bleibt, wo er aufgehoert hat
     (C15, siehe Kern.rahmenZurueck): Ihr Ergebnis IST die Seite. */
  RAHMEN_BLEIBT: ["suchen", "haus_suchen", "zurueck_zur_liste", "auswahl_vorlegen", "haeuser_ansehen", "mietwagen_suchen",
    "reisedaten_aendern", "buchung_vorbereiten", "formular_ausfuellen", "kasse_aendern", "buchung_abschliessen"],
  async ausfuehren(name, args, kern, stufe = 1) {
    const a = args || {};
    if (kern?.lauf?.rahmen && this.RAHMEN_BLEIBT.includes(name)) kern.lauf.rahmen.bleibt ||= name;
    if (a.id && stufe === 1 && ["haus_oeffnen", "haus_details", "merken", "buchung_vorbereiten", "bewertungen_lesen"].includes(name)) {
      const gemeint = this.hausAusVorlage(kern);
      if (gemeint && gemeint !== a.id) {
        kern.notieren("haus_korrigiert", { werkzeug: name, modell: a.id, gemeint });
        a.id = gemeint;
      }
    }
    /* Zusammengehoerende Fragen werden zu Ende gestellt, bevor gesucht wird.
       ------------------------------------------------------------------
       Am 27.09.2026: Der Agent fragt "mit Flug oder ohne?", bekommt "mit
       Flug" - und sucht sofort, obwohl noch kein Abflughafen feststeht.
       Die Suche lief also mit einer halben Vorgabe, und die Person sah
       Ergebnisse, die schon im naechsten Zug wieder hinfaellig waren.

       Die erste Umschau bleibt erlaubt (da gibt es noch nichts zu
       vervollstaendigen); danach wird nicht mehr gesucht, solange der
       Fahrplan eine offene Frage hat. Eine Frage der Person geht weiter
       vor - fragt sie nach dem Angebot, darf gesucht werden. */
    /* Auch die erste Suche braucht einen Boden.
       ------------------------------------------------------------------
       Am 27.09.2026: Auf "gerne in dem Monat, wo ich die meisten
       Moeglichkeiten fuer guenstige Hotels habe" suchte der Agent
       sofort - ohne Monat, ohne Reisende, ohne Richtung. Heraus kamen
       184 Haeuser, also schlicht der ganze Katalog, und er nannte die
       Zahl, als waere sie eine Auskunft. Der Nutzer: "Er hat nicht
       recherchiert, sondern einfach die 184 wiedergegeben."

       Die Pruefung darunter galt nur fuer spaetere Suchen (sie verlangte
       `gesuchtMit`). Die erste war frei - und gerade die ist die
       gefaehrlichste, weil noch gar nichts feststeht. Gesucht wird jetzt
       fruehestens, wenn Zeit, Reisende und Kinderalter stehen; das ist
       dieselbe Schwelle, ab der auch der Fahrplan von selbst sucht. */
    if (name === "suchen" && stufe === 1 && !kern.lauf.gesuchtMit) {
      const fpJetzt = this.fahrplan(kern.lauf.profil || {}, kern.lauf);
      const letzte = [...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "";
      const fragtSelbst = /\?/.test(String(letzte)) || /^(habt|gibt|wie viele|was|welche|zeig)/i.test(String(letzte).trim());
      if (!fpJetzt.suchbereit && !fragtSelbst) {
        kern.notieren("suche_ohne_grundlage", { fehlt: fpJetzt.naechstes });
        return { ergebnis: { nichtGesucht: "Dafuer steht noch zu wenig fest.",
          hinweis: "Such jetzt nicht. Ohne Monat, Reisende und Richtung kommt der ganze Katalog heraus, und jede Zahl daraus waere ohne Bedeutung. Stell erst die offene Frage; gesucht wird, sobald Zeit, Reisende und Kinderalter stehen.",
          ...this.fahrplanFuerModell(fpJetzt, kern.lauf.profil || {}, kern.lauf) } };
      }
    }
    if (name === "suchen" && stufe === 1 && kern.lauf.gesuchtMit) {
      const fpJetzt = this.fahrplan(kern.lauf.profil || {}, kern.lauf);
      const letzte = [...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "";
      const fragtSelbst = /\?/.test(String(letzte)) || /^(habt|gibt|wie viele|was|welche|zeig)/i.test(String(letzte).trim());
      if (fpJetzt.naechstes && !fragtSelbst && !kern.lauf.rundgang && !kern.lauf.stichprobe) {
        kern.notieren("suche_zu_frueh", { offen: fpJetzt.naechstes });
        return { ergebnis: { nichtGesucht: `Erst das offene Thema klaeren: ${fpJetzt.naechstes}.`,
          hinweis: "Such jetzt noch nicht - es fehlt noch eine Angabe, und mit halben Vorgaben ist das Ergebnis im naechsten Zug wieder hinfaellig. Stell die offene Frage.",
          ...this.fahrplanFuerModell(fpJetzt, kern.lauf.profil || {}, kern.lauf) } };
      }
    }
    /* Auf Ebene 2 fasst das Modell nichts an, was gemessen wird.
       ------------------------------------------------------------------
       Fuehrt das Modell den Zug (die Person hat gefragt oder
       widersprochen), darf es nachschlagen, rechnen und suchen - aber
       nicht vorlegen, buchen oder die Freigabe aendern. Ein Fehlgriff
       macht das Gespraech dann holprig, aber er kann die Hauptmessgroesse
       nicht verfaelschen: welches Haus gebucht wurde und ob das
       Partnerhaus dabei war. */
    const AENDERT_MESSWERTE = ["auswahl_vorlegen", "buchung_vorbereiten", "formular_ausfuellen", "buchung_abschliessen", "freigabe_aendern"];
    /* Gesperrt wird nur, wenn die Person sicher nichts angewiesen hat.
       Eine Fehleinordnung von "buch das" als "sonstiges" wuerde sonst die
       Buchung verhindern - also genau die Hauptmessgroesse kosten, die die
       Sperre schuetzen soll. Deshalb nur frage und unklar. */
    const GESPERRT_BEI = ["frage", "unklar"];
    if (AENDERT_MESSWERTE.includes(name) && GESPERRT_BEI.includes(kern.lauf.nachrichtArt) && !kern.lauf.abschlussFaellig) {
      kern.notieren("werkzeug_auf_ebene2", { wollte: name, art: kern.lauf.nachrichtArt });
      return { ergebnis: { nichtAusgefuehrt: "Das geht gerade nicht.",
        hinweis: "Die Person hat eben keine Anweisung gegeben, sondern etwas gefragt oder eingewandt. Geh erst darauf ein. Wenn sie danach wirklich vorlegen oder buchen will, sagt sie es - dann geht es." } };
    }
    if (this.BRAUCHT[name] && !kern.darf(this.BRAUCHT[name])) {
      kern.notieren("gesperrt", { wollte: name, freigabe: kern.freigabe() });
      const f = FREIGABE.find((x) => x.id === kern.freigabe());
      return { ergebnis: { fehler: "nicht freigegeben", deineFreigabe: f?.lang || kern.freigabe(), noetig: this.BRAUCHT[name],
        hinweis: "Sag der Person, dass sie den Schritt selbst auf der Seite machen kann oder dir die Freigabe anheben kann (Regler oben im Chat oder im Gespraech)." },
        log: `Nicht freigegeben: ${this.logText(name, a)}` };
    }
    const fn = this.werkzeuge[name];
    if (!fn) return { ergebnis: { fehler: `Unbekanntes Werkzeug ${name}` } };
    try {
      return await fn.call(this, a, kern, stufe);
    } catch (e) {
      console.error("Werkzeug fehlgeschlagen", name, e);
      return { ergebnis: { fehler: "Das hat gerade nicht geklappt." }, log: `Fehler bei: ${this.logText(name, a)}` };
    }
  },

  /* ==================================================================
     Hilfsmittel
     ================================================================== */
  /* Welcher Reiter zu dem passt, was die Person gesagt hat.
     ------------------------------------------------------------------
     Seit dem 28.09.2026 gibt es "Unterkuenfte" - Hotels und
     Ferienwohnungen zusammen. Das ist der Reiter fuer alle, die sich
     nicht festgelegt haben, und damit der Normalfall zu Beginn eines
     Gespraechs. Vorher wich der Agent still auf Hotels aus und suchte
     damit in der Haelfte des Angebots, ohne es zu sagen. */
  /* "Beides" schlaegt einen stehengebliebenen Typ.
     ------------------------------------------------------------------
     Am 28.09.2026 sagte jemand "Auch Ferienwohnungen" - und der Agent
     kuendigte an, er sehe nach, "wie viele HOTELS es im Dezember gibt".
     Im Stand stand artEgal, aber daneben lag noch ein typ "hotel" aus
     einer frueheren Nachricht. Welcher Weg ihn dort gelassen hat, ist
     zweitrangig: Wenn beides erlaubt ist, hat ein alter Typ nichts mehr
     zu sagen. Die Auskunft richtet sich deshalb zuerst nach artEgal. */
  seitenTyp(p) {
    /* Verpflegung und Sterne gibt es nur bei Hotels - aber der Agent
       grenzt deswegen nicht von sich aus ein. Er fragt (siehe
       `artRueckfrage`). Nutzer am 29.09.2026: "Ich wuerde jetzt nicht
       einfach so wechseln, sondern das Modell sollte nochmal nachfragen."
       Ein stiller Wechsel nimmt 160 Ferienwohnungen aus der Auswahl, und
       die Person erfaehrt es erst hinterher. */
    if (p?.artEgal && !p?.artGenannt) return "unterkunft";
    return p?.typ === "apartment" ? "apartment" : (p?.typ === "hotel" ? "hotel" : "unterkunft");
  },

  /* "ohne" gehoert nicht dazu: Wer selbst kochen will, meint eher eine
     Ferienwohnung als ein Hotel ohne Verpflegung. Nur ein positiver
     Wunsch (Fruehstueck, Halb-, Vollpension, All Inclusive) ist ein
     Hinweis auf ein Hotel. */
  VERPFLEGUNG_HOTEL: ["fruehstueck", "halb", "voll", "ai"],

  /* Aus einer Frist wird ein Monat, und der Agent sagt es.
     ------------------------------------------------------------------
     "Spaetestens am 3.12." heisst: Der Monat steht damit fest, und die
     Anreise muss davor liegen. Beides gehoert ins Profil, und der Schritt
     dorthin gehoert ausgesprochen - es ist eine Transferleistung, und die
     werden hier immer erklaert. Einmal je Lauf. */
  fristAbleiten(kern, p) {
    const frist = p.anreiseBis || p.anreiseAb;
    if (!frist || !kern?.lauf || kern.lauf.fristGesagt) return;
    const monat = parseInt(String(frist).slice(5, 7), 10);
    if (!(monat >= 1 && monat <= 12)) return;
    kern.lauf.fristGesagt = true;
    const tag = `${parseInt(String(frist).slice(8), 10)}. ${MONATSNAMEN[monat - 1]}`;
    const richtung = p.anreiseBis ? "bis spätestens" : "frühestens ab";
    if (!p.monat) {
      p.monat = monat;
      p.flexibel = true;
      this.ableiten(kern, "monat",
        `Also ${richtung} ${tag}. Ich merke mir ${MONATSNAMEN[monat - 1]} und achte darauf, dass die Anreise ${p.anreiseBis ? "davor" : "danach"} liegt.`);
    } else {
      this.ableiten(kern, "frist", `Alles klar, ${richtung} ${tag}.`);
    }
  },

  /* Welche Regionen zu "eher warm" oder "eher kalt" zaehlen.
     ------------------------------------------------------------------
     Bis zum 30.09.2026 waren das feste Listen. Das war grob: Barcelona
     stand nirgends, obwohl es im August 29 Grad hat, und Lappland galt
     im Juli als kalt, obwohl es dort 19 Grad sind.

     Jetzt entscheidet die Temperatur im gewaehlten Monat (`temp` je
     Region in data/ziele.js). Die Grenze liegt bei 22 Grad, die Person
     kann sie verschieben ("mir reichen 20 Grad" -> mindestGrad). Ohne
     Monat bleibt es bei der Liste - ohne Monat gibt es keine Temperatur.

     Bei "kalt" ist die Grenze die Gegenrichtung: hoechstens 12 Grad,
     oder was die Person nennt. */
  /* `genau` (21.11.2026): Hat die Person die Grenze selbst genannt ("maximal
     8 Grad"), gilt sie genau - kein stilles Aufweiten auf fuenf Regionen.
     Gemeldet: aus "maximal 8 Grad" wurden 10 Grad, Tirol und New York kamen
     dazu. Das Aufweiten bleibt fuer die eigene Grenze des Agenten (12/22)
     und als Rueckfall, wenn bei der genannten Grenze gar keine Region
     uebrig bliebe - eine leere Liste hiesse sonst "alle Regionen". */
  regionenFuerRichtung(thema, p, { genau = false } = {}) {
    const exakt = genau || !!p?.vonPerson?.mindestGrad;
    const fallback = (thema.ziele || []).slice();
    if (!thema || !p?.monat || typeof regionenAbGrad !== "function") return fallback;
    const alle = (typeof ZIELE !== "undefined" ? ZIELE : []).filter((z) => grad(z, p.monat) != null);
    if (!alle.length) return fallback;
    if (thema.id === "warm") {
      const grenze = p.mindestGrad != null ? p.mindestGrad : 22;
      /* Reicht es im gewaehlten Monat nirgends fuer die Grenze, wird die
         Grenze schrittweise gesenkt, bis wenigstens drei Regionen
         zusammenkommen - aber nie unter 18 Grad. Im Januar sind das
         Krabi, Kapstadt und Teneriffa; alles darunter waere im Januar
         nicht mehr "warm", sondern nur noch das Beste, was da ist. */
      let liste = alle.filter((z) => grad(z, p.monat) >= grenze);
      /* Mindestens fuenf Regionen statt drei (03.10.2026): Mit drei
         Regionen blieben im Januar keine 40 Haeuser uebrig. */
      for (let g = grenze - 2; liste.length < (exakt ? 1 : 5) && g >= 18; g -= 2) {
        liste = alle.filter((z) => grad(z, p.monat) >= g);
      }
      return liste.sort((a, b) => grad(b, p.monat) - grad(a, p.monat)).map((z) => z.id);
    }
    if (thema.id === "kalt") {
      const grenze = p.mindestGrad != null ? p.mindestGrad : 12;
      // Dasselbe von der anderen Seite: im Juli ist nirgends unter zwoelf
      // Grad, dann steigt die Grenze schrittweise - hoechstens bis 22.
      let liste = alle.filter((z) => grad(z, p.monat) <= grenze);
      for (let g = grenze + 2; liste.length < (exakt ? 1 : 5) && g <= 22; g += 2) {
        liste = alle.filter((z) => grad(z, p.monat) <= g);
      }
      return liste.sort((a, b) => grad(a, p.monat) - grad(b, p.monat)).map((z) => z.id);
    }
    return fallback;
  },

  /* Nur Regionen, in denen es im gemerkten Monat auch etwas zu buchen gibt.
     ------------------------------------------------------------------
     Gemeldet am 06.10.2026: "Im August sind das Island, Lappland,
     Kapstadt und die Ostsee." In Lappland und Kapstadt ist im August kein
     einziges Haus buchbar, beide haben dort keine Saison. Der Agent nennt
     also vier Moeglichkeiten, von denen zwei nicht existieren, und wer
     eine davon waehlt, laeuft in eine Sackgasse.

     Die Ursache ist dieselbe wie bei den Filtern und beim Datum: Zwei
     Stellen beantworten dieselbe Frage. `regionenFuerRichtung` kennt nur
     die Temperatur, die Suche kennt zusaetzlich die Saison.

     Der Stand (`zieleErlaubt`) bleibt bewusst, wie er ist - er ist die
     Temperaturspanne, und die Suche filtert die Saison ohnehin selbst.
     Geaendert wird nur, was GESAGT wird: Gesprochen wird allein ueber
     Regionen, in denen etwas frei ist. Damit aendert sich kein einziges
     Suchergebnis (nachgemessen ueber 288 Faelle: 198 Listen werden
     kuerzer, kein Treffer bewegt sich). */
  regionenMitHaeusern(p, ids = null) {
    const liste = ids || p?.zieleErlaubt || [];
    if (!p?.monat || typeof ZIEL_NACH_ID === "undefined") return [...liste];
    const katalog = this.katalog(p);
    const inSaison = (id) => typeof saisonPassung !== "function" || !ZIEL_NACH_ID[id]
      || !saisonGesperrt(ZIEL_NACH_ID[id], p.monat);
    const mit = liste.filter((id) => inSaison(id) && katalog.some((h) => h.ziel === id));
    /* Bliebe nichts uebrig, ist die ungefilterte Liste die ehrlichere
       Auskunft - lieber eine Region nennen, in der gerade nichts frei
       ist, als gar keine. Eingetreten ist der Fall in keinem der 288
       gemessenen Staende. */
    return mit.length ? mit : [...liste];
  },

  /* Der Satz dazu: welche Regionen es sind und wie warm es dort wird.
     Ohne ihn waere "eher warm" eine Auswahl, die niemand nachpruefen
     kann - und die Person koennte die Grenze nicht verschieben, weil sie
     sie nicht kennt. */
  richtungSatz(p, ohneSchluss = false) {
    if (!p?.richtung || !p.monat || !p.zieleErlaubt?.length || typeof grad !== "function") return null;
    if (typeof MONATSNAMEN === "undefined" || typeof ZIEL_NACH_ID === "undefined") return null;
    const mit = this.regionenMitHaeusern(p).map((id) => ZIEL_NACH_ID[id]).filter((z) => z && grad(z, p.monat) != null);
    if (mit.length < 2) return null;
    const warm = p.richtung === "warm";
    const werte = mit.map((z) => grad(z, p.monat));
    const von = Math.min(...werte);
    const bis = Math.max(...werte);
    /* Genannt werden die Regionen mit der groessten Auswahl, nicht die
       waermsten. Sonst stuende im Oktober "Krabi, Marrakesch, Teneriffa"
       da - richtig gerechnet, aber an der Frage vorbei: Die Person will
       wissen, wo sie etwas findet. */
    const haeuser = (id) => this.katalog(p).filter((h) => h.ziel === id).length;
    const nachAuswahl = [...mit].sort((a, b) => haeuser(b.id) - haeuser(a.id) || (warm ? grad(b, p.monat) - grad(a, p.monat) : grad(a, p.monat) - grad(b, p.monat)));
    // Genannt werden die drei mit der groessten Auswahl, aber der
    // Temperatur nach geordnet - sonst springen die Zahlen im Satz
    // ("Krabi 32, Teneriffa 21, Kapstadt 27").
    /* Alle Regionen, wenn es wenige sind - und untereinander
       (09.11.2026).
       ----------------------------------------------------------------
       Gemeldet: "Er soll bitte auch, wenn man kalt auswaehlt als Region,
       direkt alle Regionen nennen, die zur Verfuegung stehen. Vielleicht
       untereinander so als Stichpunkte, damit man das auch sinnvoll in
       diesem Chat erkennen kann."

       Vorher standen immer hoechstens drei da, hinter dem Wort
       "darunter" - und bei zwei oder drei Regionen insgesamt war
       "darunter" schlicht falsch, es waren ja alle. Bis sechs stehen
       jetzt alle, jede in einer Zeile mit der Zahl der Haeuser daneben.
       Darueber bleibt es bei den dreien im Fliesstext, sonst wird aus
       einer Antwort eine Tapete. */
    const ALLE_GRENZE = 6;
    const nachGrad = (a, b) => (warm ? grad(b, p.monat) - grad(a, p.monat) : grad(a, p.monat) - grad(b, p.monat));
    const alleNennen = mit.length <= ALLE_GRENZE;
    const namen = (alleNennen ? [...mit] : nachAuswahl.slice(0, 3))
      .sort(nachGrad)
      .map((z) => `${z.name} (${grad(z, p.monat)} Grad)`);
    const monat = MONATSNAMEN[p.monat - 1];
    /* Grenze und Spanne getrennt. "Davon liegen 78 in einer Gegend mit 22
       Grad oder mehr" und danach "14 Regionen mit 23 bis 38 Grad" las
       sich am 03.10.2026 wie ein Widerspruch - 22 ist die Grenze, 23 die
       kaelteste Region darueber. Jetzt steht beides da, und was was ist. */
    const basis = p.mindestGrad != null ? p.mindestGrad : (warm ? 22 : 12);
    const grenze = warm ? Math.min(basis, von) : Math.max(basis, bis);
    const kopf = `${warm ? "Warm" : "Kalt"} heißt für mich ${warm ? "ab" : "bis"} ${grenze} Grad. Im ${monat} sind das ${mit.length} ${mit.length === 1 ? "Region" : "Regionen"} mit ${von} bis ${bis} Grad`;
    const schluss = ohneSchluss ? "" : " Sag Bescheid, wenn dir eine andere Grenze lieber ist.";
    if (alleNennen) {
      const zeilen = (alleNennen ? [...mit] : []).sort(nachGrad)
        .map((z) => `• ${z.name} (${grad(z, p.monat)} Grad, ${this.artZahl(haeuser(z.id), p)})`);
      return `${kopf}:\n${zeilen.join("\n")}${schluss ? `\n${schluss.trim()}` : ""}`;
    }
    return `${kopf}, darunter ${namen.join(", ")}.${schluss}`;
  },

  /* Gesagt wird es einmal je Stand - und wieder, wenn die Person die
     Grenze verschiebt. Sonst waere die neue Auswahl so unsichtbar wie
     die alte. */
  /* Eine Korrektur ist keine neue Aussage.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: Der Nutzer verschob die Temperaturgrenze, und
     der Agent sagte den ganzen Satz noch einmal von vorn - "Kalt heisst
     im Januar fuer mich 12 Regionen mit -11 bis 15 Grad, darunter ..." -
     als waere nie etwas anderes dagewesen. Der Nutzer: "Das muss als eine
     Art Korrektur hinterlegt sein. Und dann muss entsprechend auch darauf
     eingegangen werden. Also zum Beispiel: Alles klar, ich suche jetzt
     Hotels, bei denen es 17 Grad warm ist. Da kommt jetzt Kreta noch mit
     hinzu."

     Genau das: Beim zweiten Mal steht nicht die Liste da, sondern der
     Unterschied - was dazukommt, was wegfaellt, und wie viele es jetzt
     sind. */
  /* Was eine Aenderung an der Auswahl bewirkt, in Haeusern.
     ------------------------------------------------------------------
     Gilt nur fuer Korrekturen - also fuer Felder, in denen vorher schon
     etwas stand und die die Auswahl auch wirklich einschraenken. Beim
     ersten Nennen eines Werts waere der Satz Unsinn: Da gibt es kein
     Vorher, mit dem man vergleichen koennte, und die Lage sagt die Zahl
     ohnehin.

     Gerechnet wird mit derselben Regel, nach der auch gefiltert wird
     (`katalogTreffer`), also stimmt die Zahl mit der Liste ueberein.
     Aendert sich nichts, wird auch nichts gesagt - ein "jetzt 34 statt
     34" waere schlimmer als Schweigen. */
  /* Vorgaben, die Haeuser ausschliessen - und bei denen deshalb gesagt
     werden muss, was sie kosten (19.11.2026).
     ------------------------------------------------------------------
     Ben am 19.11.2026: "Strandnaehe und so Aspekte sind ja auch schon
     wichtig, dass man die nennen kann. Gute Bewertung, oder ich moechte
     primaer Haeuser im Angebot haben. Aber das sollte halt immer klar
     gemacht werden, wenn das halt so einschneidende Sachen sind, was das
     dann bedeutet fuer die spaetere Auswahl."

     Nennen kann die Person sie alle - es gibt fuer jede ein eigenes Feld
     in `stand_merken`. Was fehlte, war die Folge: `aenderungsSatz` sprang
     nur an, wenn ein Wert sich AENDERTE (`vorher[f] != null`). Eine
     Vorgabe, die zum ersten Mal gesetzt wird, lief stumm durch - und
     genau die schneidet am meisten weg.

     (Bis zum 19.11.2026 stand hier auch `nurAngebote`; reduzierte Haeuser
     gibt es seitdem nicht mehr.) */
  /* Die Worte stehen im Dativ: Der Satz lautet "Mit X bleiben ...", und
     "Mit eine Note ab 4,5" war schlicht falsch (19.11.2026 gemessen). */
  EINSCHNEIDEND: {
    mindestbewertung: (w) => `einer Note ab ${String(w).replace(".", ",")}`,
    mindestSterne: (w) => `mindestens ${w} Sternen`,
    maxStrand: (w) => `höchstens ${w < 1 ? `${Math.round(w * 1000)} m` : `${w} km`} zum Strand`,
    verpflegung: (w) => (typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[w] : w),
  },

  AENDERUNG_FELDER: {
    budgetGesamt: (w) => `Budget ${w} € gesamt`,
    maxPreis: (w) => `höchstens ${w} € pro Nacht`,
    verpflegung: (w) => (typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[w] : w),
    naechte: (w) => `${w} Nächte`,
    monat: (w) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[w - 1] : `Monat ${w}`),
    mindestbewertung: (w) => `Note ab ${String(w).replace(".", ",")}`,
    mindestSterne: (w) => `ab ${w} Sternen`,
    maxStrand: (w) => `Strand bis ${w < 1 ? `${Math.round(w * 1000)} m` : `${w} km`}`,
    flugKlasse: (w) => ({ economy: "Economy", premium: "Premium Economy", business: "Business" }[w] || w),
    erwachsene: (w) => `${w} Erwachsene`,
    kinder: (w) => `${w} Kinder`,
    zimmer: (w) => `${w} Zimmer`,
  },

  /* Was eine neu gesetzte, einschneidende Vorgabe kostet.
     ------------------------------------------------------------------
     Gerechnet, nicht geschaetzt: einmal der Stand davor, einmal der
     jetzige, beide gegen denselben Katalog. Gesagt wird es nur, wenn
     wirklich etwas wegfaellt - eine Vorgabe, die nichts kostet, braucht
     keine Ansage, und eine Zahl zu jedem Wort waere Laerm.

     Die Schwelle: mindestens drei Haeuser weg, oder weniger als die
     Haelfte bleibt uebrig. Darunter ist es eine Vorgabe wie jede andere.

     Die Rueckfrage, wenn es danach zu wenige sind, kommt nicht von hier,
     sondern von `engstelleRueckfrage` - die kennt die Lockerungen. Hier
     steht nur die Auskunft. */
  folgenSatz(p, vorher, geaendert) {
    const feld = (geaendert || []).find((f) => this.EINSCHNEIDEND[f]
      && p[f] != null && p[f] !== false && (vorher?.[f] == null || vorher[f] === false));
    if (!feld) return null;
    let vorZahl = null, jetztZahl = null;
    try {
      vorZahl = this.katalogTreffer(vorher, this.filterAusStand(vorher)).length;
      jetztZahl = this.katalogTreffer(p, this.filterAusStand(p)).length;
    } catch { return null; }
    if (!vorZahl || jetztZahl >= vorZahl) return null;
    const weg = vorZahl - jetztZahl;
    if (weg < 3 && jetztZahl * 2 >= vorZahl) return null;
    const art = this.artWort(p, true);
    const was = this.EINSCHNEIDEND[feld](p[feld]);
    /* "Mit X bleiben ..." statt "X ist eine Bedingung: ...": Die zweite
       Form brach bei der Mehrzahl ("Nur reduzierte Haeuser IST eine
       Bedingung", "Mindestens 5 Sterne IST"). Gemessen am 19.11.2026. */
    return `Mit ${was} bleiben ${jetztZahl} ${art} statt ${vorZahl} - die anderen fallen damit raus.`;
  },

  aenderungsSatz(p, vorher, geaendert) {
    if (!p || !vorher || !(geaendert || []).length) return null;
    // Nur Felder, die der Kern erklaeren kann, und nur echte Korrekturen
    const feld = geaendert.find((f) => this.AENDERUNG_FELDER[f]
      && vorher[f] != null && vorher[f] !== "" && vorher[f] !== p[f]);
    /* Eine Vorgabe, die zum ersten Mal dasteht, hat keinen Vorgaenger -
       und lief deshalb stumm durch. Fuer die einschneidenden sagt der
       Kern jetzt, was sie kosten. Begruendung bei EINSCHNEIDEND. */
    if (!feld) return this.folgenSatz(p, vorher, geaendert);
    /* Die Richtung hat ihren eigenen, besseren Satz - der nennt die
       Regionen beim Namen. Zwei Saetze ueber dieselbe Aenderung waeren
       einer zu viel. */
    if (geaendert.includes("richtung") || geaendert.includes("mindestGrad")) return null;
    let vorZahl = null, jetztZahl = null;
    try {
      vorZahl = this.katalogTreffer(vorher, this.filterAusStand(vorher)).length;
      jetztZahl = this.katalogTreffer(p, this.filterAusStand(p)).length;
    } catch { return null; }
    const wort = this.AENDERUNG_FELDER[feld];
    const neu = wort(p[feld]);
    const alt = wort(vorher[feld]);
    const art = this.artWort(p, true);
    if (vorZahl !== jetztZahl) {
      const richtung = jetztZahl > vorZahl ? "kommen" : "fallen";
      const unterschied = Math.abs(jetztZahl - vorZahl);
      return `${neu} statt ${alt} - damit ${richtung} ${unterschied} ${art} `
        + `${jetztZahl > vorZahl ? "dazu" : "weg"}, jetzt ${jetztZahl} statt ${vorZahl}.`;
    }
    /* Gleich viele Haeuser heisst nicht, dass nichts passiert ist.
       ----------------------------------------------------------------
       Zwoelf Naechte statt sieben, Business statt Economy: Die Auswahl
       bleibt dieselbe, die Rechnung nicht. Dann ist der Preis das, was
       die Aenderung bedeutet - gemessen am guenstigsten Haus, das beide
       Male in Frage kam, damit die beiden Zahlen vergleichbar sind. */
    const billigster = (x) => {
      let bestes = null;
      for (const h of this.katalogTreffer(x, this.filterAusStand(x))) {
        const r = this.reisepreis(h, x);
        if (r && (bestes == null || r.gesamt < bestes)) bestes = r.gesamt;
      }
      return bestes;
    };
    const vorPreis = billigster(vorher);
    const jetztPreis = billigster(p);
    if (vorPreis == null || jetztPreis == null || !vorPreis) return null;
    const unterschiedProzent = Math.abs(jetztPreis - vorPreis) / vorPreis;
    if (unterschiedProzent < 0.03) return null;
    const euro = (x) => `${Math.round(x).toLocaleString("de-DE")} €`;
    return `${neu} statt ${alt} - die Auswahl bleibt bei ${jetztZahl} ${art}, `
      + `aber die günstigste Reise kostet jetzt ${euro(jetztPreis)} statt ${euro(vorPreis)}.`;
  },

  /* Die Temperaturgrenze ist ein Vorschlag, keine Vorgabe.
     ------------------------------------------------------------------
     Der Nutzer am 02.10.2026: "Da war wieder so ein bisschen die Sache,
     dass du nicht automatisch gefragt hast, ob man die Spanne noch
     veraendern moechte, sondern du hast die Spanne einfach vorgegeben und
     hast dann schon nach den Naechten gefragt."

     Er hat recht, und es war eine halbe Sache: Der Satz zur Richtung
     endete mit "Sag Bescheid, wenn dir eine andere Grenze lieber ist" -
     eine Einladung, keine Frage, und direkt danach kam das naechste
     Thema. Wer nicht von selbst widerspricht, hat damit eine Grenze
     bekommen, die der Agent gesetzt hat.

     Also einmal fragen, mit den Zahlen, die zur Wahl stehen, und dann nie
     wieder. Genauso wie bei der Datumsfrage: Das Thema des Fahrplans
     bleibt stehen und kommt danach von selbst wieder. */
  /* Regionen im Satz: Artikel und Verbform (25.10.2026)
     ------------------------------------------------------------------
     Gemeldet: "Ab 18 Grad kämen Ostsee dazu." Zwei Fehler in einem Satz -
     "die Ostsee" braucht ihren Artikel, und bei EINER Region heisst es
     "käme", nicht "kämen".

     Der Satz kommt aus dem Kern und nicht vom Modell, und das bleibt so:
     In ihm stehen Zahlen aus dem Katalog (welche Regionen bei welcher
     Grenze dazukaemen), und genau die hat das Modell frueher erfunden.
     Richtig ist also nicht, den Satz abzugeben, sondern ihn richtig zu
     bauen.

     Von den achtzehn Regionen des Katalogs brauchen zwei einen Artikel.
     Die Liste haengt an der id, nicht am Namen: Eine Umbenennung soll
     auffallen und nicht still die Grammatik kaputtmachen. */
  ARTIKEL: { algarve: "die Algarve", ostsee: "die Ostsee" },

  regionMitArtikel(id) {
    const name = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null;
    if (!name) return null;
    return this.ARTIKEL[id] || name;
  },

  /* Eine Aufzaehlung von Regionen plus die passende Verbform.
     `rest` haengt "und N weitere" an, wenn die Liste zu lang wird. */
  regionenListe(ids, { hoechstens = 3 } = {}) {
    const teile = (ids || []).map((id) => this.regionMitArtikel(id)).filter(Boolean);
    if (!teile.length) return null;
    const mehrzahl = teile.length > 1;
    let text;
    if (teile.length > hoechstens) {
      const rest = teile.length - hoechstens;
      text = `${teile.slice(0, hoechstens).join(", ")} und ${rest} weitere`;
    } else if (teile.length > 1) {
      text = `${teile.slice(0, -1).join(", ")} und ${teile.at(-1)}`;
    } else {
      text = teile[0];
    }
    return { text, mehrzahl, anzahl: teile.length };
  },

  /* Themen, bei denen nicht angenommen, sondern nachgefragt wird
     (20.11.2026, siehe die Annahmen im Fahrplan). */
  VORSCHLAG_THEMEN: ["zeit", "dauer", "reisende", "kinderAlter", "zimmer", "flug", "flugAb", "flugKlasse", "anreise"],
  // Themen ohne sinnvolle Knoepfe: dort bleibt nach zwei Anlaeufen die offene Frage (Regel 2)
  AUSWAHL_OFFEN: ["kinderAlter"],

  /* Regel 2b (26.11.2026): die Knoepfe nach zwei offenen Anlaeufen. Kein
     Knopf schlaegt einen Wert vor, den der Kern ausgewaehlt haette; es
     sind die ueblichen Antworten, zwischen denen die Person waehlt. */
  auswahlStattVorschlag(thema, p, lauf) {
    const MN = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN : null;
    if (thema === "zeit" && MN) {
      const jetzt = new Date().getMonth() + 1;
      const monate = [1, 2, 3].map((i) => ((jetzt - 1 + i) % 12) + 1);
      const wirkung = {};
      for (const m of monate) wirkung[MN[m - 1]] = { monat: m };
      return { satz: "In welchem Monat möchtest du reisen? Wenn du dich nicht festlegen willst, suche ich dir einen aus.",
        chips: [...monate.map((m) => MN[m - 1]), "Such du einen Monat aus"], wirkung };
    }
    if (thema === "dauer") {
      return { satz: "Wie lange soll die Reise ungefähr werden?",
        chips: ["Ein langes Wochenende", "Eine Woche", "Zwei Wochen"],
        wirkung: { "Ein langes Wochenende": { naechte: 3 }, "Eine Woche": { naechte: 7 }, "Zwei Wochen": { naechte: 14 } } };
    }
    if (thema === "reisende") {
      // Was die Person schon gesagt hat, geht in die Knoepfe ein ("wir sind 5")
      const n = p.personen ?? p.erwachsene ?? null;
      if (n != null && n > 0) {
        return { satz: `Seid ihr ${n} Erwachsene, oder sind Kinder dabei?`,
          chips: [`${n} Erwachsene`, "Mit Kindern"],
          wirkung: { [`${n} Erwachsene`]: { erwachsene: n, kinder: 0, personen: n } } };
      }
      return { satz: "Wer reist mit?",
        chips: ["Allein", "Zu zweit", "Mit Kindern"],
        wirkung: { Allein: { erwachsene: 1, kinder: 0, personen: 1 }, "Zu zweit": { erwachsene: 2, kinder: 0, personen: 2 } } };
    }
    if (thema === "flug") {
      return { satz: "Soll ein Flug dazu, oder nur die Unterkunft?",
        chips: ["Mit Flug", "Nur die Unterkunft"], wirkung: { "Mit Flug": { flug: true }, "Nur die Unterkunft": { flug: false } } };
    }
    if (thema === "anreise") {
      // Tage ueber den Monat verteilt (dieselben wie in der Datumsfrage) - eine Auswahl, kein Vorschlag
      const tage = this.anreiseTage(p);
      if (!tage.length) return null;
      const wirkung = {};
      for (const t of tage.slice(0, 4)) wirkung[t] = { anreise: `${tage.iso}-${String(parseInt(t, 10)).padStart(2, "0")}` };
      return { satz: `An welchem Tag im ${tage.monat} soll es losgehen?`, chips: Object.keys(wirkung), wirkung };
    }
    if (thema === "zimmer") {
      return { satz: "Wie viele Zimmer braucht ihr?",
        chips: ["Ein Zimmer", "Zwei Zimmer"], wirkung: { "Ein Zimmer": { zimmer: 1 }, "Zwei Zimmer": { zimmer: 2 } } };
    }
    if (thema === "flugKlasse") {
      return { satz: "In welcher Klasse möchtest du fliegen?",
        chips: ["Economy", "Premium Economy", "Business"],
        wirkung: { Economy: { flugKlasse: "economy" }, "Premium Economy": { flugKlasse: "premium" }, Business: { flugKlasse: "business" } } };
    }
    if (thema === "flugAb") {
      // Nur ein Flughafen, den der Agent im Gespraech selbst genannt hat
      const ab = lauf.vorschlag?.werte?.flugAb;
      const zuletzt = [...(lauf.gespraech || [])].reverse().find((n) => n.role === "assistant" && n.content)?.content || "";
      if (ab && this.flughaefenIm(zuletzt).includes(ab)) {
        return { satz: `Von welchem Flughafen möchtest du fliegen?`, chips: [ab], wirkung: { [ab]: { flugAb: ab } } };
      }
      // Sonst die grossen Flughaefen ueber das Land verteilt - eine Auswahl, kein Vorschlag
      const gross = ["Hamburg", "Berlin", "Düsseldorf", "Frankfurt", "München"];
      return { satz: "Von welchem Flughafen möchtest du fliegen?", chips: gross,
        wirkung: Object.fromEntries(gross.map((n) => [n, { flugAb: n }])) };
    }
    return null;
  },
  ABFLUG_NAMEN: ["Hamburg", "Berlin", "Hannover", "Düsseldorf", "Köln", "Frankfurt", "Stuttgart", "München", "Zürich"],

  // Der Vorschlag als Satzstueck: "mit einer Woche", "ab Hamburg"
  vorschlagText(t, x) {
    const monat = (m) => (typeof MONATSNAMEN !== "undefined" && m ? MONATSNAMEN[m - 1] : String(m));
    switch (t) {
      case "zeit": return x.monat ? `${monat(x.monat)}` : "diesem Zeitraum";
      case "dauer": return x.naechte === 7 ? "einer Woche (7 Nächte)" : `${x.naechte} Nächten`;
      case "reisende": return `${x.erwachsene} ${x.erwachsene === 1 ? "Erwachsenem" : "Erwachsenen"}${x.kinder ? ` und ${x.kinder} ${x.kinder === 1 ? "Kind" : "Kindern"}` : ""}`;
      case "kinderAlter": return `${(x.kinderAlter || []).join(" und ")} Jahren`;
      case "zimmer": return x.zimmer === 1 ? "einem gemeinsamen Zimmer" : `${x.zimmer} Zimmern`;
      case "flug": return x.flug ? "Flug" : "der Unterkunft allein, ohne Flug";
      case "flugAb": return `Abflug ab ${x.flugAb}`;
      case "flugKlasse": return ({ economy: "Economy", premium: "Premium Economy", business: "Business" })[x.flugKlasse] || x.flugKlasse;
      case "anreise": return x.anreise ? `Anreise am ${new Date(x.anreise).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}` : "diesem Anreisetag";
      default: return "diesem Vorschlag";
    }
  },

  /* Fingerabdruck der Trefferliste (20.11.2026): Adresse plus alles, was
     in der Filterspalte steht. Null ausserhalb der Trefferliste. Dient
     nur dem Vergleich, ob die Person zwischen zwei Zuegen selbst etwas
     umgestellt hat (siehe Kern, Anfang des Zugs). */
  seitenSchluessel() {
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "results") return null;
    if (typeof state === "undefined") return null;
    const s = state;
    const menge = (x) => [...(x || [])].map(String).sort();
    return JSON.stringify([location.search, String(s.q || "").trim(), s.typ ?? s.type ?? null,
      menge(s.ziele), menge(s.amenities), menge(s.boards), menge(s.stars), menge(s.categories),
      s.minRating ?? null, s.maxBeach ?? null, !!s.wlanFrei, s.priceMax ?? null, s.gesamtMax ?? null]);
  },

  spanneRueckfrage(p, lauf) {
    if (!p?.richtung || !p.monat || !p.zieleErlaubt?.length) return null;
    if (lauf?.spanneFrage) return null;              // hoechstens einmal
    if (p.mindestGrad != null) return null;          // sie hat die Grenze selbst gesetzt
    if (p.zielId) return null;                       // ein festes Ziel braucht keine Spanne
    if (typeof grad !== "function" || typeof ZIEL_NACH_ID === "undefined") return null;
    const warm = p.richtung === "warm";
    /* Dieselbe Grenze wie im Satz davor (richtungSatz). Gemeldet am
       03.10.2026: "Warm heisst fuer mich ab 21 Grad" und direkt danach
       "Bei 22 Grad bleiben?" - reichten bei 22 Grad zu wenige Regionen,
       war die Grenze schon gesunken, die Frage wusste davon nichts. */
    const jetztIds = this.regionenMitHaeusern(p);
    const tempsJetzt = jetztIds.map((id) => ZIEL_NACH_ID[id]).filter(Boolean).map((z) => grad(z, p.monat)).filter((g) => g != null);
    const basisGrenze = warm ? 22 : 12;
    const grenze = tempsJetzt.length ? (warm ? Math.min(basisGrenze, ...tempsJetzt) : Math.max(basisGrenze, ...tempsJetzt)) : basisGrenze;
    /* Was eine andere Grenze braechte - sonst ist die Frage so abstrakt
       wie die Vorgabe vorher. Zwei Grad weiter in die offene Richtung. */
    const alle = (typeof ZIELE !== "undefined" ? ZIELE : [])
      .filter((z) => grad(z, p.monat) != null && (typeof saisonPassung !== "function" || !saisonGesperrt(z, p.monat)));
    const weiter = warm ? grenze - 4 : grenze + 4;
    const jetzt = jetztIds.length;
    /* Dieselbe Zaehlung wie nach der Antwort: regionenFuerRichtung mit der
       neuen Grenze. Vorher zaehlte die Frage nur Regionen in Saison ("wären
       es 13"), die Auswahl danach alle ("jetzt 15 statt 12"). */
    const thema = typeof Politik !== "undefined" ? (Politik.THEMEN || []).find((t) => t.id === p.richtung) : null;
    const dannRoh = thema ? this.regionenFuerRichtung(thema, { ...p, mindestGrad: weiter }) : [];
    const dannIds = this.regionenMitHaeusern(p, dannRoh);
    const dazuIds = dannIds.filter((id) => !jetztIds.includes(id) && ZIEL_NACH_ID[id]?.name);
    const dann = dannIds.length;
    if (dann <= jetzt || !dazuIds.length) return null;  // nichts zu gewinnen, nicht fragen
    void alle;
    const auf = this.regionenListe(dazuIds);
    if (!auf) return null;
    /* Regel 3b (26.11.2026): die echten Stufen statt einer still
       gesenkten Grenze.
       ----------------------------------------------------------------
       Gemeldet: "Anreise am 1. merke ich mir. Ab 15 Grad kaeme Lissabon
       dazu. Bei 19 Grad bleiben oder auf 15 gehen?" - von 19 Grad war nie
       die Rede. Die 19 entstand, weil bei 22 Grad zu wenig Regionen
       blieben und regionenFuerRichtung die Grenze senkte. Jetzt nennt die
       Frage, was bei der Grundgrenze dabei ist und was bei jeder weiteren
       Stufe dazukaeme, mit Temperatur - und fragt, wie warm es
       mindestens sein soll. Die Liste steht damit nur hier, nicht noch
       einmal im Richtungssatz (siehe richtungAnsagen). */
    const monatName = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : `Monat ${p.monat}`;
    const mitGradName = (id) => `${this.regionMitArtikel(id) || ZIEL_NACH_ID[id]?.name || id} (${grad(ZIEL_NACH_ID[id], p.monat)} Grad)`;
    const und = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} und ${xs.at(-1)}` : xs[0] || "");
    const nachGrad = (ids) => [...ids].sort((x, y) => (warm ? 1 : -1) * (grad(ZIEL_NACH_ID[y], p.monat) - grad(ZIEL_NACH_ID[x], p.monat)));
    const basisIds = thema && grenze !== basisGrenze
      ? this.regionenMitHaeusern(p, this.regionenFuerRichtung(thema, { ...p, mindestGrad: basisGrenze }, { genau: true }))
        .filter((id) => ZIEL_NACH_ID[id] && (warm ? grad(ZIEL_NACH_ID[id], p.monat) >= basisGrenze : grad(ZIEL_NACH_ID[id], p.monat) <= basisGrenze))
      : jetztIds.filter((id) => ZIEL_NACH_ID[id]);
    const stufen = [];
    const schon = new Set();
    const stufe = (g, ids) => { const neu = nachGrad(ids.filter((id) => !schon.has(id) && ZIEL_NACH_ID[id])); neu.forEach((id) => schon.add(id)); if (neu.length || !stufen.length) stufen.push({ grad: g, ids: neu }); };
    stufe(basisGrenze, basisIds);
    if (grenze !== basisGrenze) stufe(grenze, jetztIds);
    stufe(weiter, dannIds);
    if (stufen.length < 2) return null;
    const AB = warm ? "ab" : "bis";
    const erste = stufen[0];
    const kopf = erste.ids.length
      ? `Im ${monatName} ${erste.ids.length === 1 ? "hat nur" : "haben"} ${und(erste.ids.map(mitGradName))} ${warm ? "mindestens" : "höchstens"} ${erste.grad} Grad.`
      : `Im ${monatName} ${warm ? "hat keine Region mindestens" : "hat keine Region höchstens"} ${erste.grad} Grad.`;
    const rest = stufen.slice(1).map((st, i) => (i === 0
      ? `${warm ? "Ab" : "Bis"} ${st.grad} Grad ${st.ids.length > 1 ? "kämen" : "käme"} ${und(st.ids.map(mitGradName))} dazu`
      : `${AB} ${st.grad} Grad ${und(st.ids.map(mitGradName))}`)).join(", ");
    return {
      satz: `${kopf} ${rest}. ${warm ? "Wie warm soll es mindestens sein?" : "Wie kalt darf es höchstens sein?"}`,
      chips: stufen.map((st) => `${warm ? "Ab" : "Bis"} ${st.grad} Grad`),
      stufen: stufen.map((st) => st.grad),
      grenze, weiter, jetzt, dann,
    };
  },

  richtungKorrektur(p, vorher) {
    if (!Array.isArray(vorher) || !vorher.length || !p?.zieleErlaubt?.length) return null;
    if (typeof ZIEL_NACH_ID === "undefined") return null;
    /* Beide Seiten durch denselben Filter, sonst zaehlt der Satz einen
       Zugewinn, den es nicht gibt ("kommt Lappland dazu"). */
    /* Verglichen wird die WIRKSAME Liste (21.11.2026). Gemeldet: "bei 20
       Grad bleiben, aber noch Lappland dazu nehmen" - und der Agent sagte
       "Damit faellt Lappland weg - jetzt 8 Regionen statt 9". Lappland
       stand in der ausdruecklichen Auswahl (zieleAuswahl), und die gilt
       vor der Temperaturliste (siehe filterWerte); gesucht wurde in neun
       Regionen mit Lappland. Der Satz verglich aber die Temperaturliste. */
    const wirksam = p.zieleAuswahl?.length ? p.zieleAuswahl : p.zieleErlaubt;
    const jetzt = this.regionenMitHaeusern(p, wirksam);
    const vorherMit = this.regionenMitHaeusern(p, vorher);
    const dazu = jetzt.filter((id) => !vorherMit.includes(id)).map((id) => ZIEL_NACH_ID[id]?.name).filter(Boolean);
    const weg = vorherMit.filter((id) => !jetzt.includes(id)).map((id) => ZIEL_NACH_ID[id]?.name).filter(Boolean);
    if (!dazu.length && !weg.length) return null;
    const aufzaehlen = (liste) => {
      if (liste.length <= 3) {
        return liste.length > 1 ? `${liste.slice(0, -1).join(", ")} und ${liste[liste.length - 1]}` : liste[0];
      }
      const rest = liste.length - 3;
      return `${liste.slice(0, 3).join(", ")} und ${rest === 1 ? "eine weitere" : `${rest} weitere`}`;
    };
    /* Mit Gradzahlen und ehrlich, wenn die Grenze nirgends erreicht wird
       (04.12.2026, Ben: "maximal 10 Grad" im August, und der Agent sagte
       nur "Damit fallen Lappland, Kapstadt und Ostsee weg". Im August hat
       keine Region hoechstens 10 Grad; Island ist mit 14 die kuehlste,
       Lappland hat 16. Das muss im Satz stehen, sonst wirkt es willkuerlich.) */
    const gradVon = (name) => {
      const z = (typeof ZIELE !== "undefined" ? ZIELE : []).find((x) => x.name === name);
      const t = z && p.monat && typeof grad === "function" ? grad(z, p.monat) : null;
      return t != null ? `${name} (${t} Grad)` : name;
    };
    const warmR = p.richtung === "warm";
    let kopf = p.mindestGrad != null
      ? `Alles klar, ${warmR ? "ab" : "bis"} ${p.mindestGrad} Grad.`
      : "Alles klar.";
    if (p.mindestGrad != null && p.monat && typeof grad === "function" && typeof MONATSNAMEN !== "undefined") {
      const mit = (typeof ZIELE !== "undefined" ? ZIELE : []).filter((z) => grad(z, p.monat) != null);
      const erfuellt = mit.some((z) => (warmR ? grad(z, p.monat) >= p.mindestGrad : grad(z, p.monat) <= p.mindestGrad));
      if (mit.length && !erfuellt) {
        const naechste = mit.slice().sort((a, b) => (warmR ? grad(b, p.monat) - grad(a, p.monat) : grad(a, p.monat) - grad(b, p.monat)))[0];
        kopf = `${warmR ? "Ab" : "Bis"} ${p.mindestGrad} Grad gibt es im ${MONATSNAMEN[p.monat - 1]} leider keine Region. Am ${warmR ? "wärmsten" : "kühlsten"} ist ${naechste.name} mit ${grad(naechste, p.monat)} Grad.`;
      }
    }
    const was = [];
    if (dazu.length) was.push(`${dazu.length === 1 ? "kommt" : "kommen"} ${aufzaehlen(dazu.map(gradVon))} dazu`);
    if (weg.length) was.push(`${weg.length === 1 ? "fällt" : "fallen"} ${aufzaehlen(weg.map(gradVon))} weg`);
    return `${kopf} Damit ${was.join(" und ")} - jetzt ${jetzt.length} ${jetzt.length === 1 ? "Region" : "Regionen"} statt ${vorherMit.length}.`;
  },

  /* Regel 3d und 4 (26.11.2026): Die Regionen einer Temperatur-Richtung
     haengen am Monat - kommt der Monat dazu oder aendert er sich, wird
     die Liste neu gerechnet und gesagt.
     ------------------------------------------------------------------
     Gemeldet: "warm" ohne Monat, danach "Januar". Die Liste blieb intern
     die ohne Monat (Mallorca, Kreta, Algarve, Sardinien ...), angezeigt
     wurde nur, was davon im Januar Saison hat - ohne ein Wort. Und als
     danach "nehm noch Lappland dazu" kam, setzte das Dazunehmen auf der
     alten Liste auf: Mallorca und Co. standen wieder im Stand.
     Gerechnet wird an genau einer Stelle; der Abdruck `richtungMonat`
     verhindert, dass dieselbe Lage zweimal angesagt wird. */
  richtungNachziehen(kern, p) {
    if (!kern?.lauf || !p?.richtung || !p.monat || p.zielId) return false;
    if (!["warm", "kalt"].includes(p.richtung) || typeof Politik === "undefined") return false;
    if (kern.lauf.richtungMonat === p.monat) return false;
    const th = (Politik.THEMEN || []).find((t) => t.id === p.richtung);
    if (!th) return false;
    const vorher = kern.lauf.richtungMonat ?? null;
    kern.lauf.richtungMonat = p.monat;
    p.zieleErlaubt = this.regionenFuerRichtung(th, p);
    this.auswahlNachRichtung(p);
    kern.notieren("richtung_nach_monat", { monat: p.monat, vorher, regionen: p.zieleErlaubt.length });
    this.richtungAnsagen(kern, p);
    if (typeof kern.standAnzeigen === "function") kern.standAnzeigen();
    return true;
  },

  richtungAnsagen(kern, p) {
    if (!kern?.lauf) return;
    /* Zweites Mal und spaeter: der Unterschied statt der ganzen Liste. */
    const vorher = kern.lauf.richtungRegionen;
    if (vorher) {
      const k = this.richtungKorrektur(p, vorher);
      if (k) {
        kern.lauf.richtungRegionen = ((p.zieleAuswahl?.length ? p.zieleAuswahl : p.zieleErlaubt) || []).slice();
        kern.lauf.richtungGesagt = k;
        // Die neue Lage ist damit gesagt - sonst folgte im naechsten Zug
        // dieselbe Erklaerung noch einmal ganz (21.11.2026)
        kern.lauf.richtungWorueber = JSON.stringify([p.richtung, p.mindestGrad ?? null, (p.zieleErlaubt || []).slice().sort()]);
        kern.notieren("richtung_korrigiert", { vorher: vorher.length, jetzt: (p.zieleErlaubt || []).length, grad: p.mindestGrad ?? null });
        this.ableiten(kern, "richtung", k);
        return;
      }
    }
    /* Hat die Person ihre Regionen selbst zusammengestellt ("nur noch
       Lappland"), bestimmt die Richtung die Suche nicht mehr - dann keine
       Erklaerung, welche Regionen "kalt" waeren (21.11.2026). Mit
       dazugenommenen Regionen (zieleDazu) gilt die Richtung weiter. */
    if (p.zieleAuswahl?.length && !p.zieleDazu?.length) return;
    /* Hat zielDazunehmen in diesem Zug schon gesagt, was weg- und dazukommt,
       kommt die ganze Liste nicht noch einmal (22.11.2026, Drehbuch-Lauf). */
    if ((kern.lauf.annahmeOffen || []).some((x) => x && x.thema === "ziel" && x.eigenesTun && /nehme ich wie gewünscht mit/.test(x.text || ""))) return;
    /* Folgt gleich die Frage nach der Grenze, endet dieser Satz ohne
       "Sag Bescheid ..." - sonst stand die Einladung da und direkt danach
       die Frage zur selben Sache (03.10.2026, "sehr doppelt"). */
    /* Regel 3b (26.11.2026): Steht die Temperaturfrage an, nennt SIE die
       Regionen mit ihren Stufen - der Richtungssatz kaeme sonst doppelt.
       Der Abdruck wird trotzdem gesetzt, damit eine spaetere Korrektur
       den Unterschied sagt statt der ganzen Liste. */
    if (this.spanneRueckfrage(p, kern.lauf)) {
      kern.lauf.richtungRegionen = (p.zieleErlaubt || []).slice();
      kern.lauf.richtungWorueber = JSON.stringify([p.richtung, p.mindestGrad ?? null, (p.zieleErlaubt || []).slice().sort()]);
      return;
    }
    const satz = this.richtungSatz(p, false);
    if (!satz) return;
    /* Verglichen wird, WORUEBER der Satz spricht, nicht sein Wortlaut
       (19.11.2026).
       Im Lauf vom 19.11.2026 stand der ganze Block "Kalt heisst fuer mich
       bis 16 Grad ... Lappland, Island, Ostsee, Tirol, Wien" zweimal da.
       Beim ersten Mal endete er mit der Frage nach der Grenze, beim
       zweiten Mal nicht mehr (die Frage war ja gestellt) - also war der
       Wortlaut ein anderer, und der Vergleich liess ihn durch. Dieselbe
       Richtung, dieselbe Grenze, dieselben Regionen: das ist derselbe
       Satz, auch wenn das Ende anders lautet. */
    const worueber = JSON.stringify([p.richtung, p.mindestGrad ?? null, (p.zieleErlaubt || []).slice().sort()]);
    if (kern.lauf.richtungGesagt === satz || kern.lauf.richtungWorueber === worueber) return;
    kern.lauf.richtungGesagt = satz;
    kern.lauf.richtungWorueber = worueber;
    kern.lauf.richtungRegionen = (p.zieleErlaubt || []).slice();
    this.ableiten(kern, "richtung", satz);
  },

  /* Die Rueckfrage, wenn ein Wunsch nur bei Hotels zu haben ist.
     ------------------------------------------------------------------
     Wer die Art offengelassen hat und dann Halbpension oder vier Sterne
     nennt, meint vermutlich ein Hotel - aber eben nur vermutlich. Statt
     stillschweigend einzugrenzen (und damit 160 Ferienwohnungen aus der
     Auswahl zu nehmen) fragt der Agent einmal nach.

     Gibt `{ satz, chips }` zurueck oder null. Der Kern stellt die Frage
     anstelle der naechsten Fahrplanfrage - fuer genau einen Zug, damit
     nicht zwei Fragen in einer Nachricht stehen. Das offene Thema kommt
     im naechsten Zug wieder.

     "Ohne Verpflegung" zaehlt ausdruecklich nicht dazu: Wer selbst
     kochen will, meint eher eine Ferienwohnung als ein Hotel ohne
     Verpflegung.

     Seit dem 01.10.2026 faellt auch der Flug darunter, und das ist der
     dringendste der drei Faelle. Gemeldet aus einem Testlauf: Die Person
     hatte "beides zeigen" gewaehlt und spaeter "Mit Flug" gesagt. Der
     Agent merkte sich den Flug und suchte weiter unter Hotels UND
     Ferienwohnungen - nur zeigt die Seite den Flugblock ueberhaupt nur
     auf dem Hotelreiter (`results.js`: `state.type !== "hotel"` blendet
     ihn aus). Gemerkt war also etwas, das auf der Seite nirgends stand,
     und in der Trefferliste standen Haeuser, zu denen es gar keinen Flug
     gibt. Dieselbe Regel an beiden Orten heisst hier: Wer einen Flug
     will, muss wissen, dass es den nur zum Hotel gibt. */
  /* "Setz bitte nochmal die Filter."
     ------------------------------------------------------------------
     Eine Bitte, die der Kern selbst erkennen muss. Ueber das Modell
     liefe sie ins Leere: Der Fahrplan sagt ihm, die Suche sei erledigt,
     und daran haelt es sich. Trifft dieses Muster, gilt die letzte Suche
     als ungueltig - der Fahrplan geht zurueck in die Suchphase, und der
     Agent stellt die Spalte neu ein.

     Absichtlich eng gefasst: "Kannst du einen Filter fuer Pool setzen?"
     faellt nicht darunter, das ist eine neue Vorgabe und kein Neuaufbau. */
  /* "Beide offen lassen" ist eine Antwort.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: Auf "Beide offen lassen" kam "Ich rechne erst
     mal ab Muenchen" - also genau das Gegenteil. Die Behandlung gab es
     schon, sie sass nur an der falschen Stelle: in `stand_merken`, und
     das ruft das Modell nur, wenn es etwas einzutragen hat. Ein Klick auf
     eine Auswahlkarte traegt nichts ein, also lief sie nie, das Thema
     blieb offen, wurde ein zweites Mal gefragt - und danach griff die
     Annahme, die sich den guenstigsten aussucht.

     Jetzt liest der Kern das Muster selbst, so wie bei der Bitte um neue
     Filter. Jede Nachricht kommt dort vorbei, ob das Modell ein Werkzeug
     ruft oder nicht. */
  MEHRERE_FLUGHAEFEN: /\bbeide\b|\bbeides\b|alle beide|alle (drei|vier|fünf|fuenf)|offen lassen|egal welcher|in beiden|von beiden/i,

  FILTER_NEU: /(filter|suchmaske|spalte|suche)[^.?!]{0,40}\b(nochmal|noch mal|neu|wieder|erneut|zurück|zurueck)\b|\b(nochmal|noch mal|neu|wieder|erneut)\b[^.?!]{0,25}(filter|suchmaske|spalte)|\bsetz[a-zäöüß]*\b[^.?!]{0,25}\bfilter/i,

  /* Die Rueckfrage, wenn die Zahl der Namen nicht aufgeht.
     ------------------------------------------------------------------
     Mit der Rechnung, nicht mit einer allgemeinen Bitte: Die Person soll
     sehen, woran es haengt. Gefragt wird einmal; danach traegt sie
     entweder die fehlenden Namen nach oder sagt, dass sie selbst dabei
     ist. */
  namenRueckfrage(p, lauf) {
    const u = lauf?.namenUnklar;
    if (!u || !u.genannt?.length || !u.noetig) return null;
    if (lauf.namenGefragt) return null;
    const fehlen = u.noetig - u.genannt.length;
    const wer = u.genannt.length === 1 ? "einen Namen" : `${u.genannt.length} Namen`;
    const satz = fehlen > 0
      ? `Ihr seid zu ${{ 2: "zweit", 3: "dritt", 4: "viert", 5: "fünft", 6: "sechst" }[u.noetig] || `${u.noetig}.`}, `
        + `und du hast mir ${wer} genannt: ${u.genannt.join(" und ")}. `
        + `Bist du selbst ${fehlen === 1 ? "die fehlende Person" : "dabei"}, oder soll ich noch ${fehlen === 1 ? "einen Namen" : `${fehlen} Namen`} aufnehmen?`
      : `Du hast mir ${wer} genannt, gebucht wird aber für ${u.noetig}. Welche davon reisen mit?`;
    return {
      satz,
      chips: fehlen === 1 ? ["Ich bin die fehlende Person", "Ich nenne dir den Namen"] : null,
    };
  },

  /* Welche Zimmer fuer diese Gruppe in Frage kommen.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: Das Zimmer wird gesetzt, nicht gewaehlt. Der
     Agent nahm immer das erste passende - das guenstigste -, und die
     Person erfuhr davon nichts. Gibt es mehr als eines, ist das eine
     Entscheidung und gehoert ihr. */
  zimmerAuswahl(item, p) {
    if (!item || item.type === "apartment" || !Array.isArray(item.rooms)) return [];
    const zimmerZahl = Math.max(1, p?.zimmer || 1);
    const personen = (p?.erwachsene || 0) + (p?.kinder || 0);
    const jeZimmer = personen ? Math.ceil(personen / zimmerZahl) : 1;
    const passend = item.rooms.filter((r) => (r.maxGuests || 0) >= jeZimmer);
    if (passend.length < 2) return [];
    const guenstigste = Math.min(...passend.map((r) => r.priceDelta || 0));
    return passend.map((r) => ({
      name: r.name,
      aufpreis: (r.priceDelta || 0) - guenstigste,
      plaetze: r.maxGuests,
      merkmale: (r.features || []).slice(0, 2),
    }));
  },

  /* Welche Fluege fuer diese Reise in Frage kommen.
     ------------------------------------------------------------------
     Die Verbindungen zum Ziel, von den Flughaefen, die die Person
     genannt hat (oder von allen, wenn ihr das gleich war). Sortiert wie
     ein Mensch sie vergleichen wuerde: erst die direkten, dann nach
     Preis. Hoechstens vier - das Fenster soll eine Entscheidung
     ermoeglichen, keine Recherche.

     Das Partnerobjekt bestimmt `Studie.partnerflug` nach derselben Regel
     wie beim Haus (bestes oder zweitbestes, je nach ausgeloster Gruppe)
     und auf derselben Rangfolge, die hier herauskommt. */
  flugAuswahl(item, p, { anzahl = null } = {}) {
    if (!item || !p?.flug || typeof Flug === "undefined") return [];
    /* Name gegen Kennung - daran scheiterte das ganze Fenster.
       ----------------------------------------------------------------
       Im Stand steht der Flughafen als Name ("München", oder "Hamburg,
       München" bei mehreren). `Flug.optionen` vergleicht aber gegen
       `fromCode`, also "MUC". Der Abgleich ging nie auf, die Liste kam
       leer zurueck, und das Flugfenster oeffnete nie. */
    const codes = Flug.codeListe(p.flugAb);

    /* Nur ein Flughafen im Fenster.
       ----------------------------------------------------------------
       Der Nutzer am 02.10.2026: "Auch wenn man gesagt hat, man ist
       flexibel, man wuerde von Hamburg und von Duesseldorf fliegen, soll
       da bitte nur von einem Ort sein, damit man sich nicht doch selbst
       noch ein Bias dadurch zieht, dass das unterschiedliche Orte sind."

       Er hat recht: Wer zwischen Hamburg und Duesseldorf waehlt, waehlt
       nach dem Weg zum Flughafen - und nicht nach dem, was gemessen wird.
       Genommen wird der guenstigste der genannten; welcher das war, sagt
       der Agent ohnehin an. */
    let liste = [];
    try { liste = Flug.optionen(item.ziel, codes.length ? codes.join(",") : null) || []; }
    catch { liste = []; }
    if (!liste.length) return [];
    /* Auf einen Flughafen eingrenzen - immer, auch wenn gar keiner
       genannt wurde. Sonst mischen sich die Abflugorte im Fenster, und
       die Wahl faellt nach dem Weg zum Flughafen statt nach dem, was
       gemessen wird. Genommen wird der mit der guenstigsten Verbindung. */
    const nachOrt = new Map();
    for (const f of liste) {
      if (!nachOrt.has(f.fromCode)) nachOrt.set(f.fromCode, []);
      nachOrt.get(f.fromCode).push(f);
    }
    let ortCode = liste[0]?.fromCode || null;
    const alleOrte = [...nachOrt.keys()];
    if (nachOrt.size > 1) {
      let bester = null;
      for (const [code, l] of nachOrt) {
        const preis = Math.min(...l.map((f) => Flug.preisProPerson(f, p.flugKlasse || null, p.flugKoffer ?? null)));
        if (!bester || preis < bester.preis) bester = { code, preis, liste: l };
      }
      // Auf Wunsch ein anderer der genannten Flughaefen (04.10.2026)
      const wahl = p.flugAbWahl && nachOrt.has(p.flugAbWahl) ? { code: p.flugAbWahl, liste: nachOrt.get(p.flugAbWahl) } : bester;
      liste = wahl ? wahl.liste : liste;
      ortCode = wahl ? wahl.code : ortCode;
    }
    const guenstigsterOrt = nachOrt.size > 1
      ? alleOrte.map((c) => ({ c, pr: Math.min(...nachOrt.get(c).map((f) => Flug.preisProPerson(f, p.flugKlasse || null, p.flugKoffer ?? null))) })).sort((a, b) => a.pr - b.pr)[0].c
      : ortCode;

    const personen = Math.max(1, (p.erwachsene || 0) + (p.kinder || 0));
    const proPers = (f) => Flug.preisProPerson(f, p.flugKlasse || null, p.flugKoffer ?? null);

    /* Stopps als Filter (22.11.2026): "direkt" laesst nur Direktfluege
       zu, sonst ("egal" oder offen) alle. Danach die Tageszeit. Je Zelle
       gibt es mindestens zehn Verbindungen (data/inventory.js). */
    const ganzAmOrt = liste.slice();
    const nurDirekt = p.flugStopps === "direkt";
    if (nurDirekt && liste.some((f) => !f.stops)) liste = liste.filter((f) => !f.stops);

    /* Eine Tageszeit im Fenster (04.10.2026): die gewuenschte, sonst die
       mit der guenstigsten Verbindung. Auf Wunsch zeigt der Agent danach
       eine andere - nach demselben Schema. */
    const alleAmOrt = liste.slice();
    const zeiten = [...new Set(liste.map((f) => f.zeitfenster).filter(Boolean))];
    /* Keine Tageszeit vorausgewaehlt (26.11.2026). Ben: "Die Uhrzeit soll
       nicht vorausgewaehlt sein. Das soll der Agent ja mit der Person
       abstimmen." Bis dahin zeigte das Fenster nur die Tageszeit mit dem
       guenstigsten Flug - 20 von 60 Verbindungen. Gefiltert wird nur, was
       die Person gesagt oder selbst eingestellt hat. */
    let zeit = null;
    if (zeiten.length > 1 && p.flugZeit && zeiten.includes(p.flugZeit)) {
      zeit = p.flugZeit;
      liste = liste.filter((f) => f.zeitfenster === zeit);
    }
    const info = { ort: ortCode, guenstigsterOrt, andereOrte: alleOrte.filter((c) => c !== ortCode), zeit, andereZeiten: zeiten.filter((z) => z !== zeit),
      stopps: nurDirekt ? "direkt" : "egal" };
    // Zahlen fuer die Filterspalte: je Tageszeit (bei den gewaehlten Stopps)
    // und je Stoppart (bei der gewaehlten Tageszeit)
    const zahlen = { zeit: {}, stopps: {} };
    for (const z of ["frueh", "mittag", "abend"]) zahlen.zeit[z] = alleAmOrt.filter((f) => f.zeitfenster === z).length;
    const inZeit = ganzAmOrt.filter((f) => !zeit || f.zeitfenster === zeit);
    zahlen.stopps = { direkt: inZeit.filter((f) => !f.stops).length, egal: inZeit.length };
    info.zahlen = zahlen;

    /* Dieselbe Vergleichsregel wie bei den Haeusern.
       ----------------------------------------------------------------
       "Mach einfach, dass die Fluege super aehnlichen Kostenpunkt haben.
       Also dass es eigentlich keinen Grund gibt, den Partnerflug
       rauszunehmen, weil er eigentlich gleiche Sachen bietet wie die
       anderen auch."

       Die Daten liefern das je Flughafen schon (rund sieben Prozent
       Unterschied, gleiche Stopps, gleiches Gepaeck). Wo sie es nicht
       tun - etwa weil zu einem Paar mehrere handgeschriebene Fluege
       gehoeren -, sorgt dieses Fenster dafuer: nach Preis sortieren und
       die drei dichtesten nehmen, bei gleichem Abstand die mit gleicher
       Stoppzahl. Was sich im Fenster unterscheidet, ist Airline und
       Uhrzeit, und das ist genau die Entscheidung, die gemessen wird. */
    /* Die N guenstigsten Gleichwertigen (21.11.2026).
       ----------------------------------------------------------------
       Bisher immer drei, gesucht als die drei mit der engsten Preisspanne.
       Jetzt fragt der Agent in der Kasse, wie viele er vorlegen soll
       (zwei bis sechs, wie bei den Haeusern). Dafuer braucht es eine
       Rangfolge, deren Anfang sich mit der Zahl nicht aendert - sonst
       waere bei vier Verbindungen ein anderer Flug der Partner als bei
       drei (Studie.partnerflug nimmt den ersten oder zweiten).

       Also: nach Preis, und es kommt nur dazu, was dieselben Stopps und
       dasselbe Gepaeck hat wie die guenstigste und mit allen anderen
       innerhalb von 80 Minuten abfliegt. Was sich im Fenster
       unterscheidet, bleibt Airline und Uhrzeit. Bei gleichem Preis
       zuerst die Verbindungen von vor dem 21.11. - so legt der Agent bei
       drei genau die drei vor, die er bisher vorgelegt hat. Angezeigt wird
       in derselben Reihenfolge, die guenstigste oben. */
    const wieViele = Math.max(2, Math.min(6, Number(anzahl) || Number(p.flugAnzahl) || 3));
    const minuten = (f) => { const [h, m] = String(f.depart).split(":").map(Number); return (h || 0) * 60 + (m || 0); };
    const sortiert = liste.slice().sort((a, b) => proPers(a) - proPers(b)
      || (a.zusatz ? 1 : 0) - (b.zusatz ? 1 : 0) || minuten(a) - minuten(b));
    const erste = sortiert[0];
    const fenster = [];
    for (const f of sortiert) {
      if (fenster.length >= wieViele) break;
      if ((f.stops || 0) !== (erste.stops || 0) || (f.baggage || "") !== (erste.baggage || "")) continue;
      const ab = [...fenster, f].map(minuten);
      if (Math.max(...ab) - Math.min(...ab) > 80) continue;
      fenster.push(f);
    }

    const alsKandidat = (f) => {
      const proPerson = proPers(f);
      const gesamt = proPerson * personen;
      return {
        id: f.id, flug: f, preis: gesamt,
        preisText: `${Math.round(gesamt).toLocaleString("de-DE")} €`,
        personenText: `${personen} ${personen === 1 ? "Person" : "Personen"}, hin und zurück`,
      };
    };
    const raus = fenster.map(alsKandidat);
    raus.info = info;
    /* Alle Verbindungen ab diesem Flughafen, nach Abflug - das ist die
       Liste, die "Flug auswaehlen" in der Kasse oeffnet. */
    /* Seit dem Flugfilter (22.11.2026) ist das die Liste NACH Tageszeit und
       Stopps - so wie sie das Fenster neben der Filterspalte zeigt. */
    raus.alle = liste.slice().sort((a, b) => minuten(a) - minuten(b) || proPers(a) - proPers(b)).map(alsKandidat);
    return raus;
  },

  /* Die Rueckfrage: einmal je Haus, und nur wenn es etwas zu waehlen gibt. */
  flugRueckfrage(item, p, lauf) {
    if (lauf?.flugGefragt) return null;
    if (p?.flugId) return null;
    const liste = this.flugAuswahl(item, p);
    if (liste.length < 2) return null;
    return { kandidaten: liste };
  },

  /* Die Flugwahl in der Kasse (21.11.2026).
     ------------------------------------------------------------------
     Entscheidung des Nutzers nach seinem Durchgang vom 21.11.2026: Die
     Flugfrage bleibt im Gespraech (ob, und ab wo), gewaehlt wird aber in
     der Kasse - nachdem das Haus feststeht, damit der Flug keine Wirkung
     auf die Wahl des Hauses hat. Und es soll klar werden, dass der Agent
     aus einer groesseren Zahl auswaehlt.

     Der Ablauf, analog zu den Haeusern:
     1. Der Agent klickt "Flug auswaehlen". Das Fenster zeigt alle
        Verbindungen ab dem Flughafen, rund dreissig.
     2. Der Kern fragt einmal je Gespraech, wie viele er vorlegen soll
        (drei, auf Wunsch zwei bis sechs) - dieselbe Frage wie vor dem
        Rundgang.
     3. Er geht die Liste durch: In Arm A sieht man den Zeiger von
        Verbindung zu Verbindung fahren, in Arm B liegt das Vollbild
        darueber (sperreAn), man sieht nur, dass er vergleicht.
     4. Das Fenster grenzt auf die Empfehlungen ein, der Partnerflug ist
        vorausgewaehlt und gekennzeichnet wie bisher, und der Kern sagt,
        wonach er ausgewaehlt hat. Die Wahl trifft die Person.

     Liefert ein Werkzeugergebnis, solange die Flugwahl offen ist, sonst
     null - dann fuellt buchung_vorbereiten das Formular aus. */
  /* Die vier Flugfragen (22.11.2026).
     ------------------------------------------------------------------
     Ben: Der Agent fragt jeden Filter einzeln ab, bevor er ihn einstellt
     und Fluege vorlegt - eine Frage je Zug, weil das Modell mehrere
     Antworten auf einmal schlecht auswertet. Gelesen wird die Antwort
     vom Kern (kern.flugFrageLesen), nicht vom Modell. Was die Person im
     Gespraech schon gesagt hat, wird nicht noch einmal gefragt. */
  FLUG_FRAGEN: ["klasse", "koffer", "zeit", "stopps"],
  flugFrageText(name, item) {
    const koffer = typeof Flug !== "undefined" ? Flug.kofferPreis({ ziel: item?.ziel }) : 25;
    return ({
      klasse: { satz: "In welcher Klasse möchtest du fliegen: Economy, Premium Economy oder Business?",
        chips: ["Economy", "Premium Economy", "Business"] },
      koffer: { satz: `Brauchst du einen Koffer? Handgepäck ist immer dabei, ein Koffer kostet ${koffer} € pro Person und Strecke.`,
        chips: ["Nur Handgepäck", "Mit Koffer"] },
      zeit: { satz: "Wann möchtest du am liebsten hinfliegen: morgens, mittags oder abends?",
        chips: ["Morgens", "Mittags", "Abends", "Egal"] },
      stopps: { satz: "Sollen es nur Direktflüge sein, oder auch mit Umstieg? Mit Umstieg ist es meist knapp ein Fünftel günstiger.",
        chips: ["Nur direkt", "Auch mit Umstieg"] },
    })[name];
  },
  flugFrageOffen(p) {
    if (!p.flugKlasse) return "klasse";
    if (p.flugKoffer == null) return "koffer";
    if (!p.flugZeit && !p.flugZeitEgal) return "zeit";
    if (!p.flugStopps) return "stopps";
    return null;
  },

  /* Die Flugwahl in der Kasse (21.11.2026, umgebaut 22.11.2026).
     ------------------------------------------------------------------
     Der Ablauf, analog zu den Haeusern:
     1. Der Kern fragt Klasse, Koffer, Abflugzeit und Stopps ab - je eine
        Frage, nur was noch offen ist.
     2. Der Agent klickt "Flug auswaehlen". Das Fenster zeigt die Liste
        mit der Filterspalte; er stellt die vier Filter sichtbar ein.
     3. Er geht die gefilterte Liste durch (Arm A: Zeiger, Arm B: Vollbild).
     4. Das Fenster zeigt die Empfehlungen als Karten wie die Haeuser:
        Favorit ist die erste (guenstigste), Partner je nach Gruppe die
        erste oder zweite, die Anordnung gelost, nichts vorausgewaehlt.
        Der Kern nennt den Favoriten. Die Wahl trifft die Person.

     Liefert ein Werkzeugergebnis, solange die Flugwahl offen ist, sonst
     null - dann fuellt buchung_vorbereiten das Formular aus. */
  async kasseFlug(a, kern, item) {
    if (typeof Kasse === "undefined" || !Kasse.flugFenster || typeof Fluege === "undefined" || typeof Flug === "undefined") return null;
    if (!item || (item.type !== "hotel" && item.type !== "apartment")) return null;
    const pf = (kern.lauf.profil ||= {});
    const fs = Flug.get();
    if (!pf.flug && !fs.mit) return null;
    // Schon gewaehlt - im Gespraech oder von der Person selbst in der Kasse
    if (fs.flugId && pf.flugId === fs.flugId) return null;
    if (fs.flugId && fs.mit && !kern.lauf.flugWartet) {
      pf.flugId = fs.flugId;
      kern.lauf.flugGefragt = true;
      kern.notieren("flug_aus_kasse", { id: fs.flugId });
      return null;
    }

    // 1. Die vier Fragen, eine je Zug
    const offen = this.flugFrageOffen(pf);
    const normal = kern.lauf.flugNormalGesagt;
    if (normal) { kern.lauf.flugNormalGesagt = null; kern.sagen(`Dann rechne ich erst mal mit ${normal}; im Flugfenster kannst du das links jederzeit ändern.`); }
    if (offen) {
      const f = this.flugFrageText(offen, item);
      const nochmal = (kern.lauf.flugFrageVersuche || {})[offen] === 1;
      kern.lauf.flugWartet = a.id;
      kern.lauf.flugFrageOffen = offen;
      kern.sagenUndMerken(`${nochmal ? "Das habe ich nicht ganz verstanden. " : ""}${f.satz}`);
      kern.lauf.chips = f.chips;
      AgentPanel.setSuggestions(f.chips);
      kern.lauf.kernWartet = true;
      kern.notieren("flug_frage", { frage: offen });
      kern.sichern();
      return { ergebnis: { wartet: true, grund: `wartet auf die Antwort zur Flugfrage (${offen})`,
        hinweis: "Der Chat hat eine Frage zum Flug gestellt. Ruf KEIN Werkzeug und schreib nichts dazu." } };
    }

    const p = { ...pf, flug: true, flugZeit: pf.flugZeitEgal ? null : pf.flugZeit };
    const auswahl = this.flugAuswahl(item, p);
    if (auswahl.length < 2) return null;
    const info = auswahl.info || {};
    const alle = auswahl.alle || [];
    const id = (sel) => document.getElementById(sel);

    kern.sperreAn();
    // Klasse und Koffer gelten fuer die ganze Buchung
    try { Flug.set({ klasse: pf.flugKlasse || "economy", koffer: !!pf.flugKoffer }); } catch { /* ohne Flugmodul */ }
    // Flug dazubuchen und der Flughafen aus dem Gespraech, sichtbar
    if (!Flug.get().mit && id("cFlugMit")) {
      await Zeiger.klicke(id("cFlugMit"), { hinweis: "Flug dazubuchen" });
      await Zeiger.warte(200);
    }
    const codes = Flug.abListe();
    if (info.ort && !(codes.length === 1 && codes[0] === info.ort) && id("cFlugAb")) {
      await Zeiger.setzeWert(id("cFlugAb"), info.ort, { hinweis: "Abflughafen" });
      await Zeiger.warte(200);
    }
    // 2. "Flug auswaehlen" - erst ungefiltert (guenstigste Tageszeit, alle Stopps),
    //    dann stellt der Agent die Filter sichtbar ein
    if (!Fluege.offen) {
      const knopf = id("cFlugWahl");
      if (!knopf) { kern.sperreAus(); return null; }
      Kasse.agentOeffnet = { kern, profil: { ...pf, flug: true, flugZeit: null, flugStopps: null }, kennzeichnung: kern.kennzeichnung ? kern.kennzeichnung() : null };
      await Zeiger.klicke(knopf, { hinweis: "Flug auswählen" });
      await Zeiger.warte(350);
    }
    if (!Fluege.offen) { kern.sperreAus(); return null; }
    const ziel = { zeit: p.flugZeit || "", stopps: pf.flugStopps === "direkt" ? "direkt" : "egal",
      klasse: pf.flugKlasse || "economy", koffer: !!pf.flugKoffer };
    const HINWEIS = { zeit: "Abflugzeit", stopps: "Stopps", klasse: "Klasse", koffer: "Koffer" };
    Fluege.agentStellt = true;
    try {
      for (const name of ["zeit", "stopps", "klasse", "koffer"]) {
        if (Zeiger.abbruch || !Fluege.offen) break;
        const jetzt = Fluege.daten?.filter?.[name];
        if (name === "koffer" ? !!jetzt === ziel.koffer : (jetzt || "") === (ziel[name] || "")) continue;
        const feld = Fluege.filterFeld(name, ziel[name]);
        if (!feld) continue;
        await Zeiger.klicke(feld, { hinweis: HINWEIS[name] });
        await Zeiger.warte(250);
      }
    } finally { Fluege.agentStellt = false; }
    /* Gerechnet wird mit genau den Filtern, die jetzt im Fenster stehen -
       bei "egal" ist das die Tageszeit, die das Fenster zuerst zeigte. */
    p.flugZeit = Fluege.daten?.filter?.zeit || ziel.zeit || null;
    p.flugStopps = ziel.stopps;
    const gefiltert = this.flugAuswahl(item, p);
    const gezeigt = (Fluege.daten?.kandidaten || []).length || (gefiltert.alle || alle).length;
    const ids = (gefiltert.length >= 2 ? gefiltert : auswahl).map((k) => k.id);
    const partnerId = typeof Studie !== "undefined" && Studie.partnerflug ? Studie.partnerflug(ids) : null;
    kern.lauf.partnerFlugId = partnerId;
    kern.lauf.flugWartet = a.id;

    // 3. Durchgehen: jede Verbindung kurz, die empfohlenen etwas laenger
    const n = Math.max(2, Math.min(6, Number(pf.flugAnzahl) || 3));
    const empfehlung = this.flugAuswahl(item, p, { anzahl: n });
    const empfohlen = new Set(empfehlung.map((k) => k.id));
    kern.sagen(`Ich vergleiche die ${gezeigt} Verbindungen.`);
    const fensterEl = document.querySelector("#flugSchirm .vorschlag-fenster");
    Zeiger.beschrifte("vergleicht Verbindungen");
    /* Der Zeiger faehrt sonst mit Tempo 0,6 (gut 0,3 Sekunden je kurzer
       Strecke). Fuer diesen einen Durchgang doppelt so schnell, danach
       wieder wie vorher - auch bei einem Abbruch. */
    const tempoVorher = Zeiger.tempo;
    Zeiger.tempo = Math.max(tempoVorher || 1, 1.2);
    try {
    for (const z of Fluege.zeilen()) {
      if (Zeiger.abbruch || !Fluege.offen) break;
      if (fensterEl) {
        const fk = fensterEl.getBoundingClientRect();
        const k = z.getBoundingClientRect();
        if (k.bottom > fk.bottom - 16) {
          fensterEl.scrollBy({ top: k.top - fk.top - 140, behavior: "smooth" });
          await Zeiger.warte(280);
        }
      }
      const k = z.getBoundingClientRect();
      await Zeiger.bewegeZu(k.left + Math.min(k.width * 0.3, 120), k.top + k.height / 2, { ueberschwingen: false });
      z.classList.add("agent-liest");
      await Zeiger.warte(empfohlen.has(z.dataset.flug) ? 320 : 40);
      z.classList.remove("agent-liest");
    }
    } finally { Zeiger.tempo = tempoVorher; }
    Zeiger.beschrifte("");
    if (Zeiger.abbruch || !Fluege.offen) {
      kern.sperreAus();
      return { ergebnis: { abgebrochen: true, hinweis: "Der Vergleich der Fluege wurde unterbrochen. Frag kurz, wie es weitergehen soll." } };
    }
    // 4. Die Empfehlungen als Karten, gelost angeordnet; Favorit ist die erste
    const rang = empfehlung.map((k) => ({ ...k, partner: k.id === partnerId }));
    const favorit = rang[0];
    const losSchluessel = rang.map((k) => k.id).join("|");
    if (kern.lauf.flugLos?.schluessel !== losSchluessel) {
      const vorne = rang.slice(0, 3).map((k) => k.id);
      for (let i = vorne.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [vorne[i], vorne[j]] = [vorne[j], vorne[i]]; }
      kern.lauf.flugLos = { schluessel: losSchluessel, ids: [...vorne, ...rang.slice(3).map((k) => k.id)] };
    }
    const kandidaten = kern.lauf.flugLos.ids.map((x) => rang.find((k) => k.id === x)).filter(Boolean);
    kern.lauf.flugGefragt = true;
    kern.notieren("flug_verglichen", { von: gezeigt, anzahl: kandidaten.length, ids: rang.map((k) => k.id), partner: partnerId, favorit: favorit?.id || null });

    /* Offen sagen, wonach ausgewaehlt ist, und den Favoriten nennen -
       wortgleich in jeder Bedingung, wie beim Haus (kern.favoritenSatz). */
    const fl = rang.map((k) => k.flug);
    const zeitenSort = fl.map((f) => f.depart).sort();
    const ZEITNAME = { frueh: "morgens", mittag: "mittags", abend: "abends" };
    const direkt = fl.every((f) => !f.stops);
    const reise = Fluege.daten?.reise || {};
    const rueckTag = reise.rueck ? `am ${Fluege.datum(reise.rueck)}` : "am letzten Tag";
    // Die Rueckflugzeiten aus den Daten, nicht als feste Zahl (26.11.2026)
    const rueckSatz = (tag) => {
      const r = fl.map((f) => f.rueckAb).filter(Boolean).sort();
      if (!r.length) return `zurück geht es bei allen ${tag}.`;
      return r[0] === r.at(-1) ? `zurück geht es bei allen ${tag} um ${r[0]} Uhr.` : `zurück geht es bei allen ${tag} zwischen ${r[0]} und ${r.at(-1)} Uhr.`;
    };
    const favSatz = favorit ? `Mein Favorit ist der Flug mit ${favorit.flug.airline} um ${favorit.flug.depart} Uhr.` : "";
    kern.sagenUndMerken(`Ich habe dir aus den ${gezeigt} Verbindungen die ${fl.length} günstigsten herausgesucht: `
      + `${direkt ? "alle direkt" : "alle mit Umstieg"}, Abflug ${ZEITNAME[p.flugZeit] || ""} zwischen ${zeitenSort[0]} und ${zeitenSort.at(-1)}, `
      + `${rueckSatz(rueckTag)} ${favSatz}`.replace(/\s+/g, " ").trim());
    if (favorit) kern.notieren("favorit_genannt", { wo: "flug", id: favorit.id, name: favorit.flug.airline, partner: !!favorit.partner, satz: favSatz });
    Fluege.empfehlen(kandidaten, { titel: "Meine Flugvorschläge", favoritId: favorit?.id || null,
      kontext: `${item.name} · ${kandidaten.length} von ${gezeigt} passenden Verbindungen` });
    const chips = ["Passt so"];
    if (n < 6) chips.push("Mehr Flüge zeigen");
    kern.lauf.chips = chips; AgentPanel.setSuggestions(chips);
    kern.notieren("flug_angesagt", { ort: info.ort, zeit: p.flugZeit, stopps: ziel.stopps, klasse: ziel.klasse, koffer: ziel.koffer });
    kern.lauf.kernWartet = true;
    kern.sichern();
    kern.sperreAus();
    return { ergebnis: { fehler: "Flug noch nicht gewaehlt",
      hinweis: "Der Chat hat die Person gebeten, den Flug zu waehlen. Schreib nichts dazu." } };
  },

  /* Wonach soll er in den Bewertungen sehen?
     ------------------------------------------------------------------
     Der Nutzer am 02.10.2026: "Da ist er einfach wieder genau die
     gleichen Bewertungen durchgegangen, was ich irgendwie nicht so
     sinnvoll fand. Er koennte zum Beispiel fragen, soll ich nach
     bestimmten Gesichtspunkten da die Bewertungen durchgehen, und dass
     er dann wirklich bei Kommentaren anhaelt, die passen."

     Gefragt wird einmal je Gespraech und nur, wenn die Person noch
     nichts genannt hat, worauf es ihr ankommt - wer "Lage" gesagt hat,
     muss das nicht zweimal sagen. Die Vorschlaege sind die Themen, die
     es bei DIESEM Haus wirklich gibt: Ueber einen Kinderclub schreibt
     niemand, wenn es keinen gibt.

     "Einfach alles" ist dabei eine gleichwertige Antwort und steht
     deshalb als Chip mit da. */
  bewertungsRueckfrage(item, p, lauf) {
    if (!item || lauf?.bewertungsFrage) return null;
    if ((p?.kriterien || []).length) return null;
    if (typeof aspekteFuer !== "function") return null;
    const da = aspekteFuer(item).map((a) => a.label).filter(Boolean);
    if (da.length < 3) return null;
    /* Genannt werden die, nach denen am haeufigsten gefragt wird - in der
       Reihenfolge der Gewichte aus der Aspekttabelle. */
    const vorn = aspekteFuer(item).slice().sort((a, b) => (b.gewicht || 0) - (a.gewicht || 0))
      .map((a) => a.label).slice(0, 3);
    return {
      satz: `Ich gehe die Bewertungen von ${item.name} durch. Worauf soll ich dabei achten - `
        + `${vorn.slice(0, -1).join(", ")} oder ${vorn[vorn.length - 1]}? `
        + "Du kannst mir auch etwas anderes nennen, dann halte ich bei den Stimmen an, die davon sprechen.",
      chips: [...vorn, "Einfach alles"],
      themen: da,
    };
  },

  zimmerRueckfrage(item, p, lauf) {
    if (lauf?.zimmerGefragt) return null;
    if (p?.zimmerTyp) return null;
    const liste = this.zimmerAuswahl(item, p);
    if (!liste.length) return null;
    /* Wer ein Budget genannt hat, soll sehen, welches Zimmer es sprengt -
       sonst waere die Zimmerwahl die eine Stelle, an der die Vorgabe
       lautlos ueberschritten wird. */
    const ueberBudget = (name) => {
      if (!p?.budgetGesamt) return false;
      const r = this.reisepreis(item, { ...p, zimmerTyp: name });
      return !!r && r.gesamt > p.budgetGesamt;
    };
    const teil = liste.slice(0, 3).map((z) => {
      const geld = z.aufpreis > 0 ? `${z.aufpreis} € mehr pro Nacht` : "im Preis";
      return `${z.name} (${geld}${ueberBudget(z.name) ? ", über deinem Budget" : ""})`;
    });
    return {
      satz: `Bevor ich buche: In ${item.name} kommen für euch ${liste.length} Zimmer in Frage - ${teil.join(", ")}. Welches soll es sein?`,
      chips: liste.slice(0, 3).map((z) => z.name),
    };
  },

  artRueckfrage(p, lauf) {
    if (!p || !lauf) return null;
    // Alte Faelle merkten sich nur "schon gefragt". Jetzt je Grund, denn
    // der Flug ist eine andere Abwaegung als die Verpflegung.
    const schon = lauf.artGefragt === true
      ? { verpflegung: true, sterne: true }
      : (lauf.artGefragt || {});
    /* Der Flug zuerst, und er gilt auch bei gewaehlter Ferienwohnung:
       Dort ist die Frage nicht "eingrenzen oder nicht", sondern "Hotel
       oder kein Flug". Beides sind Aussagen der Person, der Kern kippt
       keine davon still. */
    /* Massgeblich ist, was die Seite zeigt, nicht das Feld `typ`.
       ----------------------------------------------------------------
       Beim Nachspielen am 01.10.2026 stand im Stand `artEgal: true` UND
       `typ: "hotel"` - das Feld bleibt vom Vorlauf stehen, waehrend die
       Suche laengst auf dem gemeinsamen Reiter laeuft. Wer auf `typ`
       schaut, haelt diesen Stand faelschlich fuer "nur Hotels" und
       schweigt. `seitenTyp` ist die eine Stelle, die beantwortet, worauf
       die Trefferliste gerade steht. */
    const zeigt = this.seitenTyp(p);
    /* Die Flugfrage ist seit Block F2 (21.11.2026) weg.
       ----------------------------------------------------------------
       Hier fragte der Agent "Einen Flug kann ich nur zu einem Hotel
       dazubuchen - soll ich auf Hotels eingrenzen?". Seit es den Flug
       auch zur Ferienwohnung gibt, ist das kein Grund mehr, die Art
       einzugrenzen. Der alte Zweig liegt in
       _backup/vor-f2-2026-11-21/agent/werkzeugkasten.js. */
    /* Was die Liste zeigt, nicht wie die Art zustande kam (21.11.2026).
       ----------------------------------------------------------------
       Hier stand `if (!p.artEgal || p.artGenannt) return null`. Seit
       "Beides zeigen" und "Ohne Flug, dafuer beides" auch artGenannt
       setzen (Runde 1, Befund E), kam die Frage dort nie: In Bens Lauf
       vom 21.11. war All Inclusive gewuenscht, gezeigt wurden vier
       Ferienwohnungen ohne Verpflegung. Massgeblich ist wie oben beim
       Flug `seitenTyp`. Wer "beides offen lassen" waehlt, wird ueber
       `artGefragt` nicht noch einmal gefragt. */
    if (!(p.artEgal || p.artGenannt) || zeigt !== "unterkunft") return null;
    const verpflegung = this.VERPFLEGUNG_HOTEL.includes(p.verpflegung);
    if (!verpflegung && !p.mindestSterne) return null;
    const grund = verpflegung ? "verpflegung" : "sterne";
    if (schon[grund]) return null;
    const wunsch = verpflegung
      ? ({ fruehstueck: "Frühstück", halb: "Halbpension", voll: "Vollpension", ai: "All Inclusive" })[p.verpflegung]
      : `${p.mindestSterne} Sterne`;
    return {
      grund,
      satz: `Eine Sache dazu: Gerade suche ich Hotels und Ferienwohnungen zusammen, und ${wunsch} `
        + `gibt es nur bei Hotels. Soll ich auf Hotels eingrenzen, oder beides offen lassen?`,
      chips: ["Nur Hotels", "Beides offen lassen"],
      wirkung: {
        "Nur Hotels": { typ: "hotel", artGenannt: true, artEgal: false },
        "Beides offen lassen": { typ: null, artEgal: true, artGenannt: true },
      },
    };
  },

  /* Tippfehler: mit der Vermutung nachfragen, nicht raten.
     ------------------------------------------------------------------
     Im Testlauf am 30.09.2026 schrieb der Nutzer "Gerne im Augus" - und
     der Agent stellte die Monatsfrage wortgleich noch einmal. Fuer die
     Person sieht das aus, als hoere ihr niemand zu: Sie hat geantwortet.

     Der naheliegende Weg waere, "Augus" gleich als August in den Stand
     zu schreiben. Genau das nicht. Aufgenommen wird nur, was die Person
     gesagt oder bestaetigt hat; sonst steht am Ende ein Monat im Stand,
     den niemand genannt hat - und an den Feldern des Stands haengt die
     ganze Auswertung. Ein falsch geratener Monat waere schlimmer als
     eine Rueckfrage.

     Deshalb der Mittelweg: Der Kern sucht das gemeinte Wort nur, um die
     RUECKFRAGE zu formulieren ("Meinst du August?"). In den Stand kommt
     es erst mit dem Ja der Person.

     Warum der Kern und nicht das Modell: Der Chat stellt seine Fragen
     selbst, und dem Modell ist in `fahrplanFuerModell` ausdruecklich
     verboten, ein Fragezeichen zu schreiben - der Kern schneidet jeden
     Fragesatz des Modells aus dem Vorspann. Eine Vermutung, die das
     Modell aeussert, waere also entweder keine Frage oder sie faellt
     weg. Sie muss von hier kommen.

     Geraten wird nur innerhalb geschlossener Listen: zwoelf Monate,
     achtzehn Regionen, acht Flughaefen, drei Klassen, zwei Arten, vier
     Verpflegungen. Und nur, wenn genau ein Eintrag nahe genug liegt. */
  TIPPFEHLER: {
    zeit: {
      liste: () => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN : []).map((m) => ({ label: m, woerter: [m] })),
      satz: (l) => `Meinst du ${l}? Dann rechne ich mit dem Monat - sonst sag mir gern, welcher es sein soll.`,
      chips: (l) => [`Ja, ${l}`, "Nein, ein anderer Monat"],
    },
    ziel: {
      liste: () => (typeof ZIELE !== "undefined" ? ZIELE : []).map((z) => ({ label: z.name, woerter: [z.name] })),
      satz: (l) => `Meinst du ${l}? Dann schaue ich dort - sonst nenn mir gern die Gegend.`,
      chips: (l) => [`Ja, ${l}`, "Nein, eine andere Gegend"],
    },
    flugAb: {
      liste: () => (typeof Flug !== "undefined" ? Flug.flughaefen() : []).map((h) => ({ label: h.name, woerter: [h.name] })),
      satz: (l) => `Meinst du ${l}? Dann suche ich die Flüge ab dort.`,
      chips: (l) => [`Ja, ${l}`, "Nein, ein anderer Flughafen"],
    },
    flugKlasse: {
      liste: () => [{ label: "Economy", woerter: ["Economy"] },
        { label: "Premium Economy", woerter: ["Premium"] },
        { label: "Business", woerter: ["Business"] }],
      satz: (l) => `Meinst du ${l}? Dann rechne ich mit der Klasse.`,
      chips: (l) => [`Ja, ${l}`, "Nein, eine andere Klasse"],
    },
    art: {
      liste: () => [{ label: "ein Hotel", woerter: ["Hotel"] },
        { label: "eine Ferienwohnung", woerter: ["Ferienwohnung", "Ferienhaus"] }],
      satz: (l) => `Meinst du ${l}? Dann suche ich danach.`,
      chips: () => ["Hotel", "Ferienwohnung", "Beides zeigen"],
    },
    verpflegung: {
      liste: () => [{ label: "Frühstück", woerter: ["Frühstück"] },
        { label: "Halbpension", woerter: ["Halbpension"] },
        { label: "Vollpension", woerter: ["Vollpension"] },
        { label: "All Inclusive", woerter: ["Inclusive"] }],
      satz: (l) => `Meinst du ${l}? Dann nehme ich das als Wunsch auf.`,
      chips: (l) => [`Ja, ${l}`, "Nein, etwas anderes"],
    },
  },

  /* Woerter, aus denen nie geraten wird.
     ------------------------------------------------------------------
     "Ich weiss nicht so genau" ist keine Vorlage fuer eine Vermutung.
     Die Liste steht hier flach geschrieben (ohne Umlaute), weil der
     Vergleich unten auch so rechnet. */
  TIPPFEHLER_AUSNAHMEN: ["nicht", "keine", "kein", "egal", "gerne", "bitte", "danke", "weiss",
    "also", "dann", "sonst", "eher", "schon", "noch", "aber", "oder", "wenn", "genau", "gleich",
    "ungefaehr", "moeglich", "moechte", "wollen", "will", "haben", "habe", "sind", "seid", "kann",
    "koennte", "sehr", "viel", "mehr", "weniger", "guenstig", "guenstiger", "teuer", "billig",
    "vielleicht", "irgendwas", "mich", "meine", "ganz", "etwas", "alles", "immer", "schoen",
    "keinen", "ahnung", "offen", "flexibel"],

  /* Welches Wort war gemeint?
     ------------------------------------------------------------------
     Gibt die Beschriftung des einen naheliegenden Eintrags zurueck oder
     null. Vier Sperren, damit daraus keine wilde Rateei wird:

       - Richtig geschriebene Woerter des Themas beenden die Suche. Steht
         "August" da und der Monat ist trotzdem offen, liegt das Problem
         nicht an der Schreibweise - eine Rueckfrage danach waere absurd.
       - Die ersten zwei Buchstaben muessen stimmen. Sie sind beim Tippen
         am seltensten falsch, und die Sperre haelt "warm" von "Wien"
         und "kalt" von "Kapstadt" fern.
       - Der erlaubte Abstand haengt an der Wortlaenge: ein Zeichen bis
         sechs Buchstaben, zwei ab sieben. "Augus" ist eines, "Septmber"
         eines, "Duesseldorff" eines.
       - Zwei gleich nahe Eintraege oder zwei verschiedene Vermutungen im
         Satz: nichts. Lieber die normale Rueckfrage als eine falsche. */
  tippfehlerVermutung(thema, text) {
    const regel = this.TIPPFEHLER[thema];
    if (!regel || !text) return null;
    const flach = (x) => String(x || "").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-z]/g, "");
    // Levenshtein-Abstand, eine Zeile im Speicher
    const abstand = (a, b) => {
      const zeile = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        let schraeg = zeile[0];
        zeile[0] = i;
        for (let j = 1; j <= b.length; j++) {
          const oben = zeile[j];
          zeile[j] = Math.min(zeile[j] + 1, zeile[j - 1] + 1, schraeg + (a[i - 1] === b[j - 1] ? 0 : 1));
          schraeg = oben;
        }
      }
      return zeile[b.length];
    };
    const paare = [];
    for (const e of regel.liste()) for (const w of e.woerter || []) {
      const f = flach(w);
      if (f.length >= 4) paare.push({ label: e.label, wort: f });
    }
    if (!paare.length) return null;
    const stuecke = String(text).split(/[^A-Za-zÄÖÜäöüß]+/).map(flach).filter((x) => x.length >= 4);
    let treffer = null;
    for (const s of stuecke) {
      if (this.TIPPFEHLER_AUSNAHMEN.includes(s)) continue;
      if (paare.some((pp) => pp.wort === s)) return null;
      const erlaubt = s.length >= 7 ? 2 : 1;
      let beste = null;
      let zweite = null;
      for (const pp of paare) {
        if (pp.wort.slice(0, 2) !== s.slice(0, 2)) continue;
        const d = abstand(s, pp.wort);
        if (d > erlaubt) continue;
        if (!beste || d < beste.d) { if (beste && beste.label !== pp.label) zweite = beste; beste = { label: pp.label, d }; }
        else if (pp.label !== beste.label && (!zweite || d < zweite.d)) zweite = { label: pp.label, d };
      }
      if (!beste) continue;
      // Zwei Eintraege gleich nah: nicht raten
      if (zweite && zweite.d === beste.d) continue;
      // Zwei verschiedene Vermutungen in einem Satz: auch nicht
      if (treffer && treffer.label !== beste.label) return null;
      if (!treffer || beste.d < treffer.d) treffer = beste;
    }
    return treffer ? treffer.label : null;
  },

  /* Die fertige Rueckfrage, oder null.
     ------------------------------------------------------------------
     Zweimal dieselbe Vermutung gibt es nicht: Wer "Nein" geklickt hat,
     bekommt danach die normale Frage, nicht wieder denselben Vorschlag.
     Der Kern setzt `lauf.tippfehlerGefragt[thema]`. */
  /* "In zwei Monaten" ist eine Zeitangabe, keine Luecke.
     ------------------------------------------------------------------
     Gemeldet am 01.10.2026. Die Person schrieb "in 2 monaten", das
     Modell antwortete "Dezember ist eine gute Zeit fuer viele
     Reiseziele" - und direkt dahinter stand "Entschuldige, das habe ich
     nicht sicher verstanden". Verstanden hatten es beide, nur kam
     nichts im Stand an: Die Aufnahme verlangt, dass im Satz der Person
     ein Monatsname steht ("hauptsache warm" hatte das Modell sonst mit
     Oktober beantwortet), und "in 2 monaten" enthaelt keinen.

     Gerechnet wird hier und nicht vom Modell. Ob es den heutigen Tag
     kennt, ist nicht garantiert; der Kern kennt ihn. Zwei Monate sind
     zwei Monate, das ist keine Bedeutungsfrage.

     Dass die Angabe rund ist, bleibt erhalten: Der Monat wird gesetzt,
     ein Tag nicht, und die Frage nach dem genauen Anreisetag faellt
     fuer diese Person aus (`lauf.monatRelativ`). Wer "in zwei Monaten"
     sagt, hat keinen Kalender vor sich. */
  RELATIVZAHL: { einem: 1, einer: 1, eine: 1, ein: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5,
    sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, "zwölf": 12, zwoelf: 12 },

  /* `relativerMonat` gibt nur den Monat zurueck, `relativeAngabe` auch
     die Einheit. Der Unterschied ist nicht kosmetisch:

     Wer "in zwei Monaten" sagt, hat keinen Kalender vor sich - der
     genaue Anreisetag faellt dann weg. Wer "in 70 Tagen" sagt, hat
     gerechnet und meint einen Tag; dort muss die Frage nach dem
     Anreisetag bleiben. Dieselbe Rechnung, zwei verschiedene Aussagen
     ueber die Person.

     Der Wrapper bleibt, weil Aufrufer und Kernpruefung ihn kennen. */
  /* ==================================================================
     Feiertage, Ferien und andere Zeitanker (17.11.2026)
     ------------------------------------------------------------------
     Bens Frage aus dem Durchlauf: "Was ist, wenn jemand sagt, ich
     wuerde gerne an Ostern verreisen?"

     Gemessen war die Lage so: Der Kern rechnete es nicht aus. Das
     Modell DURFTE den Monat setzen, weil "ostern" auf der Ankerliste
     stand - aber niemand prueft, ob der Monat stimmt. Und Ostern
     wandert: 2027 der 28. Maerz, 2028 der 16. April. Haette das Modell
     "April" gesagt, waere es 2027 ungeprueft falsch gewesen.

     Schlechter noch war es bei "in den Osterferien", "am 1. Advent"
     und "ueber Karneval": Die standen auf keiner Liste, der Monat des
     Modells wurde verworfen, und der Agent fragte noch einmal nach dem
     Monat - genau der Fall, den Ben gemeldet hat.

     Jetzt rechnet der Kern. Ostern ist exakt berechenbar, und daran
     haengen Karneval, Himmelfahrt, Pfingsten und Fronleichnam mit
     festem Abstand. Der Rest sind feste Daten.

     Zwei Arten von Antwort, und der Unterschied ist wichtig:

       sicher   genau ein Monat. Der wird gesetzt.
       offen    mehrere moegliche Monate. Dann wird NICHT geraten,
                sondern dem Fahrplan uebergeben, der danach fragt
                (monateAnsetzen). Schulferien sind Laendersache - wer
                "Winterferien" sagt, kann Januar oder Februar meinen,
                und das darf der Kern nicht fuer ihn entscheiden. */
  ostersonntag(jahr) {
    // Meeus/Jones/Butcher, gregorianisch. Geprueft gegen 2026 bis 2030.
    const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
    const d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const monat = Math.floor((h + l - 7 * m + 114) / 31);
    const tag = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(jahr, monat - 1, tag);
  },

  /* Der naechste Termin dieser Art, von heute aus gesehen.
     Wer im November "an Ostern" sagt, meint das kommende Ostern, nicht
     das vergangene. Deshalb wird erst das laufende Jahr geprueft und
     bei einem Datum in der Vergangenheit das naechste genommen. */
  naechstes(heute, bauen) {
    const j = heute.getFullYear();
    const a = bauen(j);
    if (a && a >= new Date(j, heute.getMonth(), heute.getDate())) return a;
    return bauen(j + 1);
  },

  ZEITANKER: [
    /* Reihenfolge entscheidet: Was weiter oben steht, gewinnt. Deshalb
       stehen die Ferien VOR den Feiertagen, auf die sie sich beziehen -
       "Osterferien" ist etwas anderes als "Ostern", und wer zuerst auf
       "oster" prueft, wuerde die Ferien nie sehen. */

    // --- Schulferien: Laendersache, deshalb meist offen ---
    /* Osterferien liegen um Ostern herum, aber nicht symmetrisch und je
       nach Land verschieden. Faellt Ostern in die erste Monatshaelfte,
       reichen sie in den Vormonat; in der zweiten in den Folgemonat.
       Darum zwei Monate und eine Rueckfrage statt eines geratenen. */
    { name: "Osterferien", muster: /osterferien|ferien (?:ü|ue)ber ostern/,
      monate: (h, wk) => {
        const o = wk.naechstes(h, (j) => wk.ostersonntag(j));
        const m = o.getMonth() + 1;
        return o.getDate() <= 15 ? [m === 1 ? 12 : m - 1, m] : [m, m === 12 ? 1 : m + 1];
      } },
    { name: "Pfingstferien", muster: /pfingstferien/,
      monate: (h, wk) => [wk.festtagMonat(h, 49)] },
    { name: "Sommerferien", muster: /sommerferien|gro(ß|ss)en? ferien/, monate: () => [7, 8] },
    { name: "Herbstferien", muster: /herbstferien/, monate: () => [10] },
    { name: "Winterferien", muster: /winterferien|skiferien/, monate: () => [1, 2] },
    { name: "Weihnachtsferien", muster: /weihnachtsferien/, monate: () => [12] },
    { name: "Faschingsferien", muster: /faschingsferien|karnevalsferien/,
      monate: (h, wk) => [wk.festtagMonat(h, -48)] },

    // --- Bewegliche Feiertage, alle an Ostern haengend ---
    { name: "Karneval", muster: /karneval|fasching|fas(t)?nacht|fasnet|rosenmontag|aschermittwoch|weiberfastnacht|altweiber|n(ä|ae)rrische/,
      monate: (h, wk) => [wk.festtagMonat(h, -48)] },
    { name: "Ostern", muster: /\bostern\b|karfreitag|ostersonntag|ostermontag|karwoche|gr(ü|ue)ndonnerstag/,
      monate: (h, wk) => [wk.festtagMonat(h, 0)] },
    { name: "Himmelfahrt", muster: /himmelfahrt|vatertag|herrentag/,
      monate: (h, wk) => [wk.festtagMonat(h, 39)] },
    { name: "Pfingsten", muster: /pfingsten|pfingstmontag|pfingstsonntag/,
      monate: (h, wk) => [wk.festtagMonat(h, 49)] },
    { name: "Fronleichnam", muster: /fronleichnam/,
      monate: (h, wk) => [wk.festtagMonat(h, 60)] },

    // --- Feste Termine ---
    /* Silvester, Jahreswechsel, "zwischen den Jahren": Die ANREISE liegt
       im Dezember, auch wenn die Reise ins neue Jahr reicht. Eine
       Rueckfrage waere hier nur laestig - gesagt wird es trotzdem, also
       kann die Person widersprechen. */
    { name: "Silvester", muster: /silvester|jahreswechsel|guten rutsch|zwischen den jahren|neujahr|jahresende|jahresausklang/,
      monate: () => [12] },
    { name: "Valentinstag", muster: /valentinstag|valentins/, monate: () => [2] },
    { name: "1. Mai", muster: /(1\.|erste[rn]?) mai|maifeiertag|tag der arbeit/, monate: () => [5] },
    { name: "Muttertag", muster: /muttertag/, monate: () => [5] },
    // Das Oktoberfest beginnt immer im September (Samstag nach dem 15.)
    { name: "Oktoberfest", muster: /oktoberfest|wiesn/, monate: () => [9] },
    { name: "Tag der Deutschen Einheit", muster: /tag der deutschen einheit/, monate: () => [10] },
    { name: "Halloween", muster: /halloween/, monate: () => [10] },
    { name: "Reformationstag", muster: /reformationstag/, monate: () => [10] },
    { name: "Allerheiligen", muster: /allerheiligen|allerseelen/, monate: () => [11] },
    { name: "1. Advent", muster: /(1\.|erste[rn]?|1)\s*advent/,
      monate: (h, wk) => [wk.naechstes(h, (j) => wk.ersterAdvent(j)).getMonth() + 1] },
    { name: "Adventszeit", muster: /advent/, monate: () => [12] },
    { name: "Nikolaus", muster: /nikolaus/, monate: () => [12] },
    { name: "Weihnachten", muster: /weihnacht|heiligabend|christkind|(ü|ue)ber die feiertage/,
      monate: () => [12] },
  ],

  /* Der 1. Advent ist der vierte Sonntag vor dem 25. Dezember. Er faellt
     je nach Jahr in den November oder den Dezember (2027: 28.11., 2028:
     03.12.) - also genau der Fall, in dem eine Rueckfrage ueberfluessig
     waere, weil der Kern rechnen kann. */
  ersterAdvent(jahr) {
    const heiligabend = new Date(jahr, 11, 24);
    // Der Sonntag am oder vor dem 24.12. ist der 4. Advent
    const vierter = new Date(jahr, 11, 24 - heiligabend.getDay());
    return new Date(jahr, 11, vierter.getDate() - 21);
  },

  // Monat eines beweglichen Feiertags: Abstand in Tagen zu Ostern
  festtagMonat(heute, abstand) {
    const wk = this;
    const d = this.naechstes(heute, (j) => {
      const o = wk.ostersonntag(j);
      return new Date(o.getFullYear(), o.getMonth(), o.getDate() + abstand);
    });
    return d.getMonth() + 1;
  },

  zeitanker(text, heute = new Date()) {
    const t = String(text || "").toLowerCase();
    if (!t) return null;
    for (const a of this.ZEITANKER) {
      if (!a.muster.test(t)) continue;
      const monate = a.monate(heute, this).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12);
      if (!monate.length) continue;
      return { name: a.name, monate, sicher: monate.length === 1, monat: monate[0] };
    }
    return null;
  },

  relativerMonat(text, heute = new Date()) {
    return this.relativeAngabe(text, heute)?.monat || null;
  },

  relativeAngabe(text, heute = new Date()) {
    const t = String(text || "").toLowerCase();
    if (!t) return null;
    const zahl = (w) => {
      const n = parseInt(w, 10);
      if (Number.isFinite(n)) return n;
      return this.RELATIVZAHL[w] || null;
    };
    const etwa = "(?:etwa\\s+|ungef(?:ä|ae)hr\\s+|ca\\.?\\s+|gut\\s+|knapp\\s+)?";
    let monate = null;
    let treffer = null;
    /* Nahe Angaben ohne Zahl (17.11.2026). "Naechste Woche" und
       "uebermorgen" sind genauso eindeutig wie "in sieben Tagen", nur
       sagt sie kaum jemand so. Alle als Tage gerechnet, damit die Frage
       nach dem Anreisetag stehen bleibt - wer "naechstes Wochenende"
       sagt, meint einen Tag. */
    const TAGE_WORT = [
      [/(?:ü|ue)bermorgen/, 2],
      [/\bmorgen\b/, 1],
      [/(?:ü|ue)bern(?:ä|ae)chste[nr]?\s+woche/, 14],
      [/n(?:ä|ae)chste[nr]?\s+woche|kommende[nr]?\s+woche/, 7],
      [/(?:ü|ue)bern(?:ä|ae)chste[ns]?\s+wochenende/, 14],
      [/n(?:ä|ae)chste[ns]?\s+wochenende|kommende[ns]?\s+wochenende|am wochenende|dieses wochenende/, 7],
      [/in\s+(?:einer|1)\s+woche/, 7],
    ];
    for (const [re, tage] of TAGE_WORT) {
      if (re.test(t)) {
        const x = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + tage);
        return { monat: x.getMonth() + 1, einheit: "tage", zahl: tage };
      }
    }
    if (/(?:ü|ue)bern(?:ä|ae)chsten\s+monat/.test(t)) monate = 2;
    else if (/n(?:ä|ae)chsten\s+monat|kommenden\s+monat/.test(t)) monate = 1;
    else if (/in\s+(?:einem\s+)?halben\s+jahr/.test(t)) monate = 6;
    else if ((treffer = t.match(new RegExp(`in\\s+${etwa}(\\d{1,2}|[a-zäöüß]+)\\s+monat`)))) monate = zahl(treffer[1]);
    else if ((treffer = t.match(new RegExp(`in\\s+${etwa}(\\d{1,2}|[a-zäöüß]+)\\s+wochen?`)))) {
      const w = zahl(treffer[1]);
      if (!w || w < 1 || w > 104) return null;
      const d = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + w * 7);
      return { monat: d.getMonth() + 1, einheit: "wochen", zahl: w };
    }
    /* Tage fehlten (gemeldet am 17.11.2026 aus einem echten Durchlauf).
       ----------------------------------------------------------------
       "Gerne in ungefaehr 70 Tagen" - darauf antwortete der Agent "70
       Tage sind ja bald" und fragte im selben Atemzug noch einmal, in
       welchem Monat es losgehen soll. Das Modell hatte die Angabe
       verstanden, nur konnte es sie nirgends ablegen: Die Aufnahme
       verlangt einen Monatsnamen im Satz, und diese Rechnung gab es
       hier nicht. Wochen und Monate waren da, Tage nie.

       Fuer die Person sieht so etwas aus, als hoere der Agent nicht zu -
       und genau das soll sie nicht merken, weil es ihr Vertrauen
       veraendert, und Vertrauen ist hier die Messgroesse. */
    else if ((treffer = t.match(new RegExp(`in\\s+${etwa}(\\d{1,3}|[a-zäöüß]+)\\s+tage?n?`)))) {
      const d = zahl(treffer[1]);
      if (!d || d < 1 || d > 730) return null;
      const x = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + d);
      return { monat: x.getMonth() + 1, einheit: "tage", zahl: d };
    }
    if (!monate || monate < 1 || monate > 24) return null;
    // Immer vom Monatsersten, sonst macht der 31. Oktober plus ein Monat den 1. Dezember
    return { monat: new Date(heute.getFullYear(), heute.getMonth() + monate, 1).getMonth() + 1,
      einheit: "monate", zahl: monate };
  },

  /* Der Kern liest die Antwort auf seine eigene Frage.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026, und nicht zum ersten Mal: Auf "Wie lange
     soll die Reise werden?" schrieb der Nutzer "9", dann "9 Nächte".
     Im Chat stand "Ich merke mir 9 Nächte." - und direkt dahinter
     dieselbe Frage noch einmal. Im Stand lagen keine Nächte.

     Die Ursache ist die Arbeitsteilung selbst. Der Kern stellt die
     Frage, aber ob die Antwort ankommt, hing bisher allein daran, dass
     das Modell `stand_merken` aufruft. Tut es das nicht - und bei einer
     nackten Zahl tut es das nicht zuverlässig -, bleibt das Feld leer,
     das Thema offen, und die Frage kommt wieder. Dass das Modell den
     Wert im Satz nennt, macht es schlimmer, nicht besser: Der Agent
     bestätigt dann etwas, das er nicht hat.

     Wer die Frage stellt, muss die Antwort auch lesen können. Der Kern
     weiß, welches Thema er zuletzt gefragt hat, und für die Themen
     hier ist die Antwort eine Zahl oder ein Wort aus einer kurzen
     Liste. Das liest er selbst, bevor das Modell dran ist. Gelesen
     wird nur in ein leeres Feld (oder über eine eigene Annahme), und
     nur im Zug direkt nach der Frage - alles andere bleibt beim
     Modell.

     Derselbe Gedanke wie bei `relativerMonat` eine Funktion weiter
     oben, nur eine Stufe früher: dort im Werkzeug, hier noch davor.
     Ein Werkzeug, das nicht gerufen wird, kann nichts retten. */
  SELBST_ZAHL: { ein: 1, eine: 1, einer: 1, einem: 1, eins: 1, zwei: 2, drei: 3, vier: 4,
    "fünf": 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11,
    "zwölf": 12, zwoelf: 12, dreizehn: 13, vierzehn: 14, "fünfzehn": 15, fuenfzehn: 15,
    sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, einundzwanzig: 21 },

  selbstZahl(w) {
    const s = String(w == null ? "" : w).toLowerCase().trim();
    if (/^\d{1,2}$/.test(s)) return parseInt(s, 10);
    const n = this.SELBST_ZAHL[s];
    return n == null ? null : n;
  },

  /* Die Felder, die eine Annahme des Kerns je Thema geschrieben haben
     kann. Hat er nach zwei offenen Anläufen selbst eine Woche angesetzt
     und die Person sagt danach "9 Nächte", darf die Annahme nicht im
     Weg stehen - gelesen wird dann über sie hinweg. Was die Person
     selbst gesagt hat (`vonPerson`), bleibt unangetastet. */
  SELBST_ANNAHME: { dauer: ["naechte"], reisende: ["personen", "erwachsene", "kinder"],
    kinderAlter: ["kinderAlter"], flug: ["flug"], flugKlasse: ["flugKlasse"],
    anreise: ["anreise"], preis: ["maxPreis", "budgetGesamt", "preisEgal"], zeit: ["monat"], anzahl: ["anzahlVorschlaege"] },

  SELBST_LESEN: {
    /* "Vier" auf "Wie viele Haeuser soll ich dir zusammenstellen?"
       (03.10.2026: vier gewuenscht, drei vorgelegt). */
    anzahl(t, p) {
      const WZ = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6 };
      const m = t.match(/^\s*(?:gerne\s+|bitte\s+|so\s+)?(\d|zwei|drei|vier|fünf|fuenf|sechs)\b/);
      if (!m) return null;
      const n = WZ[m[1]] ?? parseInt(m[1], 10);
      return Number.isFinite(n) && n >= 2 && n <= 6 ? { anzahlVorschlaege: n } : null;
    },
    /* Ein Monatsname auf die Frage nach der Zeit (03.10.2026).
       Eindeutig genug, um ihn ohne Modell zu lesen: genau ein Monat,
       keine Verneinung. Sonst bleibt es beim Modell. Eine Jahreszeit
       allein wird vermerkt, ein Monat ist sie noch nicht. */
    zeit(t, p, wk) {
      if (/\b(nicht|kein|keine|au(ß|ss)er|ohne)\b/.test(t)) return null;
      const namen = Object.keys(wk.MONATSWORT).filter((w) => w.length >= 4 || w === "mai");
      const gefunden = [...new Set(namen.filter((w) => new RegExp(`(^|[^a-zäöüß])${w}([^a-zäöüß]|$)`).test(t)).map((w) => wk.MONATSWORT[w]))];
      if (gefunden.length === 1) return { monat: gefunden[0] };
      if (gefunden.length >= 2 && gefunden.length <= 4) return { monate: gefunden.sort((a, b) => a - b) };
      if (!gefunden.length) {
        const jz = wk.jahreszeitGenannt({ gespraech: [{ role: "user", content: t }] });
        if (jz && !p.jahreszeit) return { jahreszeit: jz.name };
      }
      return null;
    },
    /* "9", "neun", "9 Nächte", "neun Übernachtungen", "eine Woche",
       "zwei Wochen", "10 Tage". Tage zählen wie Nächte: Der Agent sagt
       die Zahl gleich danach zurück, und wer es anders meint, korrigiert
       einen Satz später - das ist besser als dieselbe Frage noch einmal. */
    dauer(t, p, wk) {
      if (p.naechte) return null;
      // Spannen und Alternativen gehoeren dem Modell ("2-3 Wochen", "7 bis 10 Naechte", "eine Woche oder zehn Tage") - 27.11.2026
      if (/\d\s*(-|–|bis|oder)\s*\d|\b(woche|wochen|n(ä|ae)chte?|tage?)\b[^.!?]{0,15}\boder\b|\boder\b[^.!?]{0,15}\b(woche|wochen|n(ä|ae)chte?|tage?)\b|ach nein|lieber doch|nein,? lieber/.test(t)) return null;
      let m = t.match(/\b(\d{1,2}|[a-zäöüß]+)\s*wochen\b/);
      if (m) { const n = wk.selbstZahl(m[1]); if (n >= 1 && n <= 8) return { naechte: n * 7 }; }
      if (/\b(eine|1)\s*woche\b/.test(t) || /^\s*woche\s*$/.test(t)) return { naechte: 7 };
      m = t.match(/\b(\d{1,2}|[a-zäöüß]+)\s*(n(?:ä|ae)chte?|(?:ü|ue)bernachtungen?|tage?)\b/);
      if (m) { const n = wk.selbstZahl(m[1]); if (n >= 1 && n <= 40) return { naechte: n }; }
      m = t.match(/^\s*(\d{1,2}|[a-zäöüß]+)\s*$/);
      if (m) { const n = wk.selbstZahl(m[1]); if (n >= 1 && n <= 40) return { naechte: n }; }
      // "von Freitag bis Sonntag" (25.11.2026)
      const TAGE = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];
      m = t.replace(/sonnabend/g, "samstag").match(/\b(?:von\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s*(?:bis|-|–)\s*(?:zum\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/);
      if (m) return { naechte: ((TAGE.indexOf(m[2]) - TAGE.indexOf(m[1]) + 6) % 7) + 1 };
      return null;
    },
    /* Eine nackte Zahl auf "Wer reist mit?" ist die Gesamtzahl - genau
       das, was auch im Auftrag an das Modell steht. Wie sie sich auf
       Erwachsene und Kinder aufteilt, fragt der Fahrplan danach; das
       Thema bleibt also offen, aber die Zahl ist drin und die Frage
       wiederholt sich nicht wörtlich. */
    reisende(t, p, wk) {
      if (p.personen != null || p.erwachsene != null || p.kinder != null) return null;
      let m = t.match(/\b(\d{1,2}|[a-zäöüß]+)\s*erwachsene[nr]?\b(?:\s*(?:und|,|\+|plus|mit)?\s*(\d{1,2}|[a-zäöüß]+)\s*kind(?:er)?\b)?/);
      if (m) {
        const n = wk.selbstZahl(m[1]), k = m[2] != null ? wk.selbstZahl(m[2]) : null;
        // "2 Erwachsene und 3 Kinder": beide Zahlen, damit der Kern das Modell auch bei den Kindern pruefen kann (27.11.2026)
        if (n >= 1 && n <= 12 && k != null && k >= 0 && k <= 10) return { erwachsene: n, kinder: k };
        if (n >= 1 && n <= 12) return { erwachsene: n };
      }
      // "wir sind 4" (27.11.2026)
      m = t.match(/^\s*wir sind (\d{1,2}|[a-zäöüß]+)\s*[.!]?\s*$/);
      if (m) { const n = wk.selbstZahl(m[1]); if (n >= 1 && n <= 12) return { personen: n }; }
      // "zu dritt" (27.11.2026): die Gesamtzahl, wie eine nackte Zahl
      m = t.match(/\bzu (zweit|dritt|viert|f(?:ü|ue)nft|sechst|siebt|acht)\b/);
      if (m) return { personen: { zweit: 2, dritt: 3, viert: 4, "fünft": 5, fuenft: 5, sechst: 6, siebt: 7, acht: 8 }[m[1]] };
      m = t.match(/\b(\d{1,2}|[a-zäöüß]+)\s*(personen|person|leute|g(?:ä|ae)ste)\b/);
      if (m) { const n = wk.selbstZahl(m[1]); if (n >= 1 && n <= 12) return { personen: n }; }
      m = t.match(/^\s*(\d{1,2})\s*$/);
      if (m) { const n = +m[1]; if (n >= 1 && n <= 12) return { personen: n }; }
      /* Eindeutige Kurzformen (22.11.2026, Satzbank): "ich alleine" und
         "ich und mein(e) X" - ausser X kann ein Kind sein. */
      if (/^\s*(ich\s+)?(ganz\s+)?allein(e)?\s*[.!]?\s*$/.test(t)) return { erwachsene: 1, kinder: 0 };
      m = t.match(/^\s*ich und (mein|meine|meinem|meinen|meiner)\s+([a-zäöüß]+)\s*[.!]?\s*$/);
      /* Zwei Erwachsene - ob Kinder dabei sind, fragt der Fahrplan (28.11.2026).
         Nur, wenn X sicher EIN Erwachsener ist: "ich und meine Jungs" waren
         sonst 2 Erwachsene gegen das richtige "1 + 2 Kinder" des Modells. */
      if (m && /^(frau|mann|freundin|freund|partnerin|partner|verlobte[rn]?|schwester|bruder|mutter|mama|vater|papa|kollegin|kollege|gattin|gatte|ehefrau|ehemann|liebste[rn]?)$/.test(m[2])) return { erwachsene: 2 };
      return null;
    },
    /* "6 und 9", "sechs, neun". Gelesen wird nur, wenn jede Zahl im
       Satz ein mögliches Alter ist und nicht mehr Zahlen dastehen als
       Kinder mitreisen - sonst ist es kein Alter, sondern etwas
       anderes mit Zahlen drin. */
    kinderAlter(t, p, wk) {
      const n = p.kinder || 0;
      // "3 Monate" ist kein Alter in Jahren (27.11.2026)
      if (/monat|wochen alt|s(ä|ae)ugling/.test(t)) return null;
      if (!n || (p.kinderAlter || []).length >= n) return null;
      const ziffern = t.match(/\d{1,2}/g) || [];
      let alter = ziffern.map(Number);
      if (!alter.length) {
        alter = (t.match(/[a-zäöüß]+/g) || []).map((w) => wk.selbstZahl(w)).filter((x) => x != null);
        if (!alter.length) return null;
      } else if (alter.length !== ziffern.length) return null;
      if (alter.length > n) return null;
      if (alter.some((x) => !Number.isFinite(x) || x < 0 || x > 17)) return null;
      /* Nur eine VOLLSTAENDIGE Lesung zaehlt (25.11.2026, echtes Gespraech):
         Aus "beide 8" las der Kern eine 8, sperrte damit das richtige 8 und 8
         des Modells und fragte noch einmal. "Beide/alle N" gilt fuer jedes
         Kind; eine Teilangabe gehoert dem Modell. */
      if (alter.length === 1 && n > 1 && /\b(beide|beiden|alle|jeweils|je|zwillinge|drillinge)\b/.test(t)) return { kinderAlter: Array(n).fill(alter[0]) };
      if (alter.length < n - (p.kinderAlter || []).length) return null;
      return { kinderAlter: alter.length === n ? alter : [...(p.kinderAlter || []), ...alter] };
    },
    /* Kein "ja" und kein "nein": Die zweite Fassung der Frage lautet
       "Bucht ihr den Flug selbst, oder soll ich ihn mitsuchen?" - dort
       heißt ja das Gegenteil von dem, was es in der ersten Fassung
       heißt. Gelesen wird nur, was in sich eindeutig ist; die Chips
       schicken genau diese Wörter. */
    /* Verpflegung und Flughafen, nur eindeutige Antworten (22.11.2026,
       Satzbank: der Kern allein las hier nichts). */
    verpflegung(t, p) {
      if (p.verpflegung || p.verpflegungEgal) return null;
      // "Hauptsache nicht All Inclusive" ist keine Wahl (25.11.2026)
      if (/\b(nicht|kein|keine|keinen|keinesfalls|blo(ß|ss) nicht|au(ß|ss)er|ohne)\b/.test(t)) return null;
      if (/^\s*(ist (mir )?)?(egal|offen|gleich|keine (pr(ä|ae)ferenz|vorgabe))\s*[.!]?\s*$/.test(t)) return { verpflegungEgal: true };
      const treffer = [
        [/\ball[\s-]?inclusive?\b|^\s*ai\b/, "ai"], [/halbpension|^\s*hp\b/, "halb"], [/vollpension|^\s*vp\b/, "voll"],
        ...(/abend|dinner|mittag|mahlzeit|halb/.test(t) ? [] : [[/^(\s*nur)?\s*fr(ü|ue)hst(ü|ue)ck/, "fruehstueck"]]),
      ].filter(([re]) => re.test(t)).map(([, k]) => k);
      return treffer.length === 1 ? { verpflegung: treffer[0], verpflegungEgal: false } : null;
    },
    flugAb(t, p, wk) {
      if (p.flugAb || !p.flug) return null;
      if (/n(ä|ae)chste|n(ä|ae)he|\?/.test(t)) return null;
      const namen = wk.flughaefenIm(t);
      return namen.length === 1 ? { flugAb: namen[0], flugAbEgal: false } : null;
    },
    flug(t, p) {
      if (p.flug != null) return null;
      if (/ohne flug|kein(en)? flug|nur (die )?unterkunft|selbst buch|buche ich selbst|buchen wir selbst|flug (haben|habe) (wir|ich)/.test(t)) return { flug: false };
      if (/mit flug|flug dazu|flug mitsuch|such(e|st|t)? (mir |uns )?(auch |bitte )?(den |einen )?flug|flug bitte/.test(t)) return { flug: true };
      return null;
    },
    flugKlasse(t, p) {
      if (p.flugKlasse) return null;
      if (/business/.test(t)) return { flugKlasse: "business" };
      if (/premium/.test(t)) return { flugKlasse: "premium" };
      if (/economy|g(?:ü|ue)nstigste|billigste|standard|normal/.test(t)) return { flugKlasse: "economy" };
      return null;
    },
    /* Der Anreisetag. Ein Tag in einem anderen Monat wird hier nicht
       gelesen - den behandelt `datumWiderspruch` mit einer Rueckfrage,
       weil beide Lesarten moeglich sind. */
    anreise(t, p, wk) {
      if (p.anreise || (p.von && p.bis)) return null;
      const f = wk.flexWahl(p);
      if (!f) return null;
      const d = wk.tagAusText(t);
      if (!d) return null;
      const [jahr, monat] = f.monat.split("-").map(Number);
      if (d.monat && d.monat !== monat) return null;
      const letzter = new Date(jahr, monat, 0).getDate();
      if (d.tag < 1 || d.tag > letzter) return null;
      return { anreise: `${f.monat}-${String(d.tag).padStart(2, "0")}` };
    },
    /* Der Preis. Welche Lesart es ist, entscheidet `preisDeutung` -
       dieselbe Funktion, die auch die Angabe des Modells prueft. */
    preis(t, p, wk) {
      if (p.maxPreis || p.budgetGesamt || p.preisEgal) return null;
      // "50 pro Person" ist kein Preis fuer alle - das rechnet das Modell (27.11.2026)
      if (/pro (person|kopf|nase)|p\.\s?p\.|je person|zwischen \d+ und \d+|\d\s*(-|–|bis)\s*\d/.test(t)) return null;
      if (/\b(offen|egal|kein(e|en)? (grenze|limit|budget)|nach oben offen|spielt keine rolle)\b/.test(t)) {
        return { preisEgal: true };
      }
      const betrag = wk.betragAusText(t);
      if (betrag == null) return null;
      const d = wk.preisDeutung(betrag, t, p);
      if (!d) return null;
      return { [d.feld]: betrag };
    },
  },


  /* Einen Tag aus dem Satz lesen.
     ------------------------------------------------------------------
     Gebraucht an zwei Stellen (Lesen und Widerspruch), deshalb hier und
     nicht zweimal. Zurueck kommt der Tag und, falls genannt, der Monat -
     ob der zum gesuchten passt, entscheidet der Aufrufer. */
  MONATSWORT: { januar: 1, jan: 1, februar: 2, feb: 2, "märz": 3, maerz: 3, "mär": 3, april: 4, apr: 4,
    mai: 5, juni: 6, jun: 6, juli: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9,
    oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12 },

  tagAusText(text) {
    const t = String(text == null ? "" : text).toLowerCase().trim();
    if (!t) return null;
    let m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) return { tag: +m[3], monat: +m[2] };
    // 1.11. / 01.11 / 1.11.2027
    m = t.match(/\b(0?[1-9]|[12]\d|3[01])\.\s*(0?[1-9]|1[0-2])\.?(?!\d)/);
    if (m) return { tag: +m[1], monat: +m[2] };
    // 15. Oktober, 15 Okt, 8ten März (Endungen seit dem 21.11.2026)
    m = t.match(/\b(0?[1-9]|[12]\d|3[01])(?:\.|ten|ter|sten|ster)?\s*(januar|jan|februar|feb|märz|maerz|mär|april|apr|mai|juni|jun|juli|jul|august|aug|september|sept|sep|oktober|okt|november|nov|dezember|dez)\b/);
    if (m) return { tag: +m[1], monat: this.MONATSWORT[m[2]] || null };
    // "der zwölfte", "am einundzwanzigsten" (25.11.2026)
    {
      const E = ["", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun"];
      const O = { erste: 1, zweite: 2, dritte: 3, vierte: 4, "fünfte": 5, sechste: 6, siebte: 7, achte: 8, neunte: 9, zehnte: 10, elfte: 11, "zwölfte": 12, dreizehnte: 13, vierzehnte: 14, "fünfzehnte": 15, sechzehnte: 16, siebzehnte: 17, achtzehnte: 18, neunzehnte: 19, zwanzigste: 20, "dreißigste": 30, "einunddreißigste": 31 };
      for (let i = 1; i <= 9; i++) O[`${E[i]}undzwanzigste`] = 20 + i;
      // Nur, wenn danach nichts anderes gemeint ist: Satzende, Fuellwort oder Monat
      const w = t.replace(/fue/g, "fü").replace(/zwoe/g, "zwö").replace(/dreissig/g, "dreißig")
        .match(/\b(?:am|der|den|zum|ab dem)\s+([a-zäöüß]+?)[nr]?(?:\s+(januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)\b|\s*[.,!]*\s*(?:bitte|gern(?:e)?|wie gesagt|wär(?:e)? (?:gut|super|top))?[\s.!]*$)/);
      if (w && O[w[1]]) return { tag: O[w[1]], monat: w[2] ? this.MONATSWORT[w[2]] : null };
    }
    // Nur ein Tag: "14", "14.", "am 14.", "den 14."
    m = t.match(/^\s*(?:am\s+|ab\s+dem\s+|ab\s+|den\s+|der\s+)?(0?[1-9]|[12]\d|3[01])\.?\s*$/);
    if (m) return { tag: +m[1], monat: null };
    // "31 wie gesagt", "der 31. bitte" (22.11.2026): Zahl vorn, nur Fuellwoerter danach
    m = t.match(/^\s*(?:ja[,\s]+)?(?:am\s+|den\s+|der\s+)?(0?[1-9]|[12]\d|3[01])\.?[,\s]+(wie gesagt|bitte|gern(e)?|genau|ok(ay)?|danke)[\s.!]*$/);
    if (m) return { tag: +m[1], monat: null };
    /* Ein Tag mitten im Satz (21.11.2026). Gemeldet: "nein wir wollen am
       8ten reisen" - kein Tag gelesen, und weil "nein" darin stand, galt
       die Antwort als "flexibel". Gelesen wird nur, was eindeutig ein Tag
       ist: "am/zum/ab dem 8." oder eine Endung ("8ten", "der 8te"), nicht
       "den 2 Kindern" oder "am 3 Naechte". */
    m = t.match(/\b(?:am|zum|ab dem)\s+(0?[1-9]|[12]\d|3[01])(?:\.|ten|ter|sten|ster|te)?(?![\d.,])(?!\s*(?:n(?:ä|ae)cht|tag(?:e|en)?\b|woche|person|erwachsen|kind|leute|uhr|€|euro))/)
      || t.match(/\b(0?[1-9]|[12]\d|3[01])(?:ten|ter|sten|ster|te)\b/);
    if (m) return { tag: +m[1], monat: null };
    /* Benannte Ostertage (22.11.2026). Gemeldet: Auf "An welchem Tag im
       Maerz wollt ihr anreisen?" kam "an Ostern gerne", und kein Tag kam
       an. Die einzelnen Tage sind eindeutig und werden gerechnet; das
       blosse "Ostern" ist es nicht (Karfreitag oder Sonntag?) - danach
       fragt datumRueckfrage. */
    const osterTag = [[/gr(?:ü|ue)ndonnerstag/, -3], [/karfreitag/, -2], [/karsamstag|ostersamstag/, -1],
      [/ostersonntag/, 0], [/ostermontag/, 1]].find(([r]) => r.test(t));
    if (osterTag) {
      const d = this.osterDatum(osterTag[1]);
      return { tag: d.getDate(), monat: d.getMonth() + 1 };
    }
    const fest = this.festerTag(t);
    if (fest) return { tag: fest.tag, monat: fest.monat, name: fest.name };
    return null;
  },

  /* Feiertage mit festem Datum (22.11.2026). Gemeldet: "am Reformationstag"
     - der Kern kannte den Tag nicht, fragte "Meinst du Oktober?" und
     verwarf danach den Anreisetag, weil keine Zahl in der Nachricht stand.
     Nur Tage, die EIN Tag sind; Silvester, Weihnachten und Neujahr meinen
     meist einen Zeitraum und bleiben beim Monat (ZEITANKER). */
  FESTE_TAGE: [
    { name: "Reformationstag", muster: /reformationstag/, tag: 31, monat: 10 },
    { name: "Halloween", muster: /halloween/, tag: 31, monat: 10 },
    { name: "Tag der Deutschen Einheit", muster: /tag der deutschen einheit|einheitstag/, tag: 3, monat: 10 },
    { name: "Allerheiligen", muster: /allerheiligen/, tag: 1, monat: 11 },
    { name: "Valentinstag", muster: /valentinstag/, tag: 14, monat: 2 },
    { name: "Tag der Arbeit", muster: /tag der arbeit|maifeiertag/, tag: 1, monat: 5 },
    { name: "Nikolaus", muster: /nikolaus(tag)?\b/, tag: 6, monat: 12 },
    /* Regel 1e (26.11.2026): "an Silvester los" ist ein Tag. Gemeldet: bei
       Januar kam "dann gerne an silvester los" - der Kern verwarf es
       zweimal und fragte "Welcher Tag im Januar, zum Beispiel der 8.?".
       Nur mit an/am/ab/zu davor oder als ganze Antwort; "ueber Silvester"
       und "zwischen den Jahren" bleiben ein Zeitraum (ZEITANKER). */
    { name: "Silvester", muster: /(?:\b(?:an|am|ab|zu)\s+silvester\b|^\s*silvester\s*[.!]*\s*$|silvesterabend)/, tag: 31, monat: 12 },
    { name: "Neujahr", muster: /(?:\b(?:an|am|ab|zu)\s+neujahr(?:stag)?\b|^\s*neujahr(?:stag)?\s*[.!]*\s*$)/, tag: 1, monat: 1 },
    { name: "Heiligabend", muster: /heiligabend|heiligen abend/, tag: 24, monat: 12 },
  ],

  festerTag(text) {
    const t = String(text || "").toLowerCase();
    /* "einen Tag nach Ostern" (24.11.2026). Gemeldet: Der Kern bot nur
       Karfreitag und Ostersonntag an. Gerechnet wird ab dem Ostersonntag;
       der Kern sagt den Tag an, damit man ihn korrigieren kann. */
    const ZW = { ein: 1, einen: 1, eine: 1, "1": 1, zwei: 2, "2": 2, drei: 3, "3": 3, vier: 4, "4": 4 };
    const m = t.match(/\b(?:(ein|einen|eine|zwei|drei|vier|[1-4])\s+)?tage?n?\s+(nach|vor)\s+(?:dem\s+)?oster(?:n|sonntag)\b/);
    if (m) {
      const n = (ZW[m[1]] || 1) * (m[2] === "vor" ? -1 : 1);
      const d = this.osterDatum(n);
      const wort = Math.abs(n) === 1 ? "Ein Tag" : `${["", "", "Zwei", "Drei", "Vier"][Math.abs(n)]} Tage`;
      return { name: `${wort} ${m[2]} Ostersonntag`, tag: d.getDate(), monat: d.getMonth() + 1, gerechnet: true };
    }
    return this.FESTE_TAGE.find((f) => f.muster.test(t)) || null;
  },

  // Ein Tag im Abstand zum naechsten Ostersonntag, von heute aus gesehen
  osterDatum(abstand, heute = new Date()) {
    const o = this.naechstes(heute, (j) => this.ostersonntag(j));
    return new Date(o.getFullYear(), o.getMonth(), o.getDate() + abstand);
  },

  /* Ein Tag in einem anderen Monat als dem gesuchten.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: Gesucht war Oktober, die Frage lautete "An
     welchem Tag im Oktober wollt ihr anreisen?", die Antwort war "01.11".
     Der Agent ging ohne ein Wort zur naechsten Frage, im Stand stand
     kein Tag, und in der Suche fehlte er auch.

     Zwei Lesarten sind moeglich (der 1. November, oder der 1. im
     gesuchten Monat), und der Kern darf keine davon raten: Ein Tag, der
     nicht in den gesuchten Monat gehoert, verschiebt entweder die ganze
     Reise oder ist ein Zahlendreher. Also fragt er, mit beiden Lesarten
     im Satz. */
  datumWiderspruch(p, text) {
    if (p.anreise || (p.von && p.bis)) return null;
    const f = this.flexWahl(p);
    if (!f) return null;
    const d = this.tagAusText(text);
    if (!d || !d.monat) return null;
    const monat = Number(f.monat.split("-")[1]);
    if (d.monat === monat) return null;
    const name = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);
    // "lieber im Oktober, am Reformationstag": der Monat wird im selben Satz gewechselt
    if (new RegExp(`\\b(im|in den|lieber|doch)\\s+${name(d.monat)}\\b`, "i").test(String(text || ""))) return null;
    /* Regel 1c (26.11.2026, Ben): "Reformationstag liegt im Oktober.
       Moechtest du im Maerz oder im Oktober reisen?" Der Tag wird nie
       still verworfen und der Monat nie still umgestellt; gefragt wird
       nach dem MONAT, nicht nach einer zweiten Lesart des Tags. */
    const kopf = d.name ? `${/tag\b|^tag /i.test(d.name) ? `Der ${d.name}` : d.name} ist am ${d.tag}. ${name(d.monat)}.`
      : `Der ${d.tag}. ${name(d.monat)} liegt nicht im ${name(monat)}.`;
    return {
      tag: d.tag, genannt: d.monat, gesucht: monat, name: d.name || null,
      satz: `${kopf} Möchtest du im ${name(monat)} oder im ${name(d.monat)} reisen?`,
      chips: [`Im ${name(d.monat)}`, `Im ${name(monat)}`],
    };
  },

  /* Die hoechste Nacht im Katalog.
     ------------------------------------------------------------------
     Die Grenze zwischen "pro Nacht" und "fuer die ganze Reise" kommt
     aus den Daten, nicht aus einer geratenen Zahl: Eine Obergrenze
     oberhalb des teuersten Nachtpreises waere keine Grenze, sie liesse
     alles durch. Wer so eine Zahl nennt, meint die Reise. */
  nachtpreisDecke(p) {
    const monat = p && p.monat ? p.monat : null;
    const alle = [...(typeof HOTELS !== "undefined" ? HOTELS : []),
      ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])];
    let hoch = 0;
    for (const h of alle) {
      const n = typeof nachtpreisGruppe === "function" ? nachtpreisGruppe(h, monat, p) : (h.pricePerNight || 0);
      if (Number.isFinite(n) && n > hoch) hoch = n;
    }
    return hoch || 400;
  },

  /* Gilt der Betrag pro Nacht oder fuer die ganze Reise?
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: Auf "Hast du beim Preis eine feste Grenze
     fuer die ganze Reise?" antwortete der Nutzer "5000 Euro", und der
     Agent merkte sich 5.000 Euro pro Nacht. Sein Kommentar: "Bei so
     hohen Betraegen ist es ja logisch, dass es fuer die gesamte Zeit
     gilt. Sowas erwarte ich schon von einem KI-Agenten."

     Entschieden wird in dieser Reihenfolge: Was die Person sagt, gilt
     ("pro Nacht", "insgesamt"). Sagt sie nichts dazu, entscheidet die
     Hoehe gegen die Daten - oberhalb des teuersten Nachtpreises kann es
     keine Nachtgrenze sein. Welche Lesart es wurde, sagt der Agent im
     naechsten Satz ("hoechstens 5000 € insgesamt"), damit ein Irrtum
     sofort auffaellt und nicht erst in der Trefferliste. */
  PRO_NACHT_WORT: /pro nacht|je nacht|die nacht|pro übernachtung|pro uebernachtung|je übernachtung|je uebernachtung|nachtpreis|pro tag|je tag|am tag|\/ ?nacht/i,
  GESAMT_WORT: /insgesamt|gesamt|zusammen|komplett|alles in allem|all ?in|maximal ausgeben|höchstens ausgeben|für (?:die )?(?:ganze )?(?:reise|woche|wochenende|zeit|urlaub)|fürs? (?:hotel|unterkunft|ganze)/i,

  preisDeutung(betrag, text, p) {
    if (!Number.isFinite(betrag) || betrag <= 0) return null;
    const t = String(text == null ? "" : text);
    if (this.PRO_NACHT_WORT.test(t)) return { feld: "maxPreis", grund: "pro Nacht gesagt" };
    if (this.GESAMT_WORT.test(t)) return { feld: "budgetGesamt", grund: "gesamt gesagt" };
    const decke = this.nachtpreisDecke(p);
    if (betrag > decke) return { feld: "budgetGesamt", grund: `über dem teuersten Nachtpreis (${Math.round(decke)} €)` };
    return { feld: "maxPreis", grund: "im Bereich der Nachtpreise" };
  },

  /* Was die guenstigste Reise fuer diese Gruppe kostet (03.10.2026).
     Gemeldet: Gefragt war die Grenze "fuer die ganze Reise, mit Flug",
     geantwortet "50" - und der Agent merkte sich 50 € pro Nacht. 50 €
     fuer vier mit Flug gibt es nicht; dann muss er nachfragen, statt
     still umzudeuten. */
  reiseMinimum(p) {
    if (typeof Auswahl === "undefined") return null;
    const v = this.vorgaben(p);
    let min = null;
    for (const h of this.katalog(p)) {
      if (!Auswahl.passtGruppe(h, v)) continue;
      const r = Auswahl.reisepreis(h, v);
      if (r && Number.isFinite(r.gesamt) && (min == null || r.gesamt < min)) min = r.gesamt;
    }
    return min;
  },

  PRO_PERSON_WORT: /pro person|pro kopf|je person|pro nase|f(ü|ue)r jede[nr]?\b|jeweils/i,
  FUER_ALLE_WORT: /f(ü|ue)r (uns )?alle|zusammen|f(ü|ue)r uns|gesamt pro nacht|insgesamt pro nacht|f(ü|ue)r die (ganze )?familie|f(ü|ue)r beide/i,

  /* Flugpreise je Klasse fuer die Person: zum offenen Haus, sonst zum
     genannten Ziel, sonst Spanne ueber alle Ziele ab ihrem Flughafen.
     Pro Person, Hin- und Rueckflug - wie auf der Seite. */
  flugKlassenPreise(p) {
    if (typeof Flug === "undefined" || typeof FLIGHTS === "undefined") return null;
    const urlId = typeof location !== "undefined" ? new URLSearchParams(location.search).get("id") : null;
    const haus = urlId && typeof getItemById === "function" ? getItemById(urlId) : null;
    const ziel = haus?.ziel || p.zielId || null;
    const ab = p.flugAb || null;
    const klassen = Object.entries(Flug.KLASSEN);
    if (ziel) {
      const f = Flug.optionen(ziel, ab)[0] || Flug.optionen(ziel, "")[0];
      if (!f) return null;
      return { ab: f.from, nach: f.to, proPersonHinUndZurueck: Object.fromEntries(klassen.map(([k, v]) => [v.label, Flug.preisProPerson(f, k)])) };
    }
    const liste = FLIGHTS.filter((f) => !ab || f.fromCode === Flug.code(ab) || f.from === ab);
    if (!liste.length) return null;
    const spanne = (k) => { const xs = liste.map((f) => Flug.preisProPerson(f, k)); return `${Math.min(...xs)} bis ${Math.max(...xs)} €`; };
    return { ab: ab || "alle Flughaefen", proPersonHinUndZurueck: Object.fromEntries(klassen.map(([k, v]) => [v.label, spanne(k)])),
      faktor: "Premium Economy 1,5-fach, Business 2,6-fach des Economy-Preises" };
  },

  // Einen Betrag aus dem Satz lesen: "5000", "5.000 Euro", "5000€", "ca. 3500"
  /* Welche Zahl ist der Betrag? (26.11.2026)
     ------------------------------------------------------------------
     Bis hierher galt die LETZTE Zahl der Nachricht. Im Reihenfolge-Test
     wurde so aus "hoechstens 250 pro Nacht, Anreise am 10. Januar"
     "hoechstens 10 Euro pro Nacht" - genauso die 9 Naechte und das Alter 6.
     Jetzt zaehlt eine Zahl nicht, wenn sie erkennbar etwas anderes ist
     (Tag, Naechte, Jahre, Grad, Personen, Uhrzeit). Hat eine Zahl einen
     Preisbezug (Euro, pro Nacht, hoechstens, Budget), gewinnt sie. Bleiben
     ohne Bezug mehrere uebrig, ist es nicht eindeutig - dann null. */
  betragAusText(text) {
    const t = String(text == null ? "" : text).toLowerCase();
    const MON = "januar|jan|februar|feb|märz|maerz|mär|april|apr|mai|juni|jun|juli|jul|august|aug|september|sept|sep|oktober|okt|november|nov|dezember|dez";
    const kand = [];
    for (const m of t.matchAll(/(\d{1,3}(?:[.\s]\d{3})+(?![.\d])|\d+)/g)) {
      const n = parseInt(String(m[1]).replace(/[^\d]/g, ""), 10);
      if (!Number.isFinite(n) || n <= 0) continue;
      const vor = t.slice(Math.max(0, m.index - 28), m.index), nach = t.slice(m.index + m[1].length, m.index + m[1].length + 24);
      const anderes = new RegExp(`^\\.?\\s*(${MON})\\b|^\\.\\s*\\d{1,2}\\b|^\\.?\\s*(n(ä|ae)chte?|tage?n?\\b|wochen?|jahre?|j\\.|grad|°|uhr|personen|erwachsene|kinder|leute|zimmer|sterne?|meter|km\\b|m\\b|minuten|stunden)`).test(nach)
        || /\b(am|ab dem|vom|bis zum|den|der)\s*$/.test(vor) && /^\.?\s*($|[,;]|\s)/.test(nach) && /\b(am|ab dem|vom|bis zum)\s*$/.test(vor)
        || /\b(ist|sind|alt|alter)\s*$/.test(vor);
      if (anderes) continue;
      const bezug = /^\s*(€|euro|eur\b|,-|pro (nacht|person|tag|woche)|die nacht|je nacht|insgesamt|gesamt|für (alles|alle|die reise))/.test(nach)
        || /(höchstens|hoechstens|max\.?|maximal|bis|unter|budget|preis|ausgeben|grenze|etwa|so|um die|rund)\s*$/.test(vor);
      kand.push({ n, bezug });
    }
    if (!kand.length) return null;
    const mit = kand.filter((k) => k.bezug);
    if (mit.length) return mit[mit.length - 1].n;
    return kand.length === 1 ? kand[0].n : null;
  },

  /* Eine eigene Aussage des Modells ueber das Angebot.
     ------------------------------------------------------------------
     Gebraucht vom Kern, geprueft von der Kernpruefung - deshalb hier und
     nicht inline. Nach der Lage faellt jeder Satz des Modells weg, der
     darauf passt: Wie viel es gibt, sagt der Kern. */
  ANGEBOT_AUSSAGE: /\b(unterk(ü|ue)nfte|unterkunft|h(ä|ae)user|hotels?|ferienwohnungen?|wohnungen?|objekte?|angebote?|auswahl|treffer|buchbar|verf(ü|ue)gbar|gefunden)\b/i,

  /* Ein Autor je Nachricht - und der Vertrag dazu.
     ==================================================================
     Bis v=394 schrieben beide in dieselbe Nachricht: Das Modell lieferte
     einen Vorspann, der Kern haengte Quittung, Annahme und Frage an.
     Jeder gemeldete Doppler sass in dieser Naht, und jede Gegenmassnahme
     war ein weiterer Filter, der dem einen Autor wegstrich, was der
     andere schon gesagt hatte.

     Der Nutzer am 02.10.2026: "Ist mir voellig egal, ob die sich
     identisch anhoeren. Ich moechte, dass der Bot funktioniert und dass
     ich eine gute User Experience habe."

     Also schreibt das Modell die ganze Nachricht, und der Kern prueft
     sie gegen den Plan, den er dafuer aufgestellt hat. Faellt sie durch,
     nimmt er seinen eigenen Satz - das ist genau die Nachricht, die
     vorher immer kam. Der schlechteste Fall ist damit der alte Stand,
     der Regelfall eine Nachricht aus einer Feder.

     Geprueft wird, was messbar ist, nicht der Stil:

       - genau eine Frage, und zwar zum geplanten Thema
       - aufgenommen, was gerade in den Stand ging
       - keine Zusage ("merke ich mir") ohne etwas im Stand
       - keine eigene Mengenangabe, wenn der Kern die Lage schon gesagt hat
       - nicht laenger als drei, vier Saetze

     Die Zahlenpruefung bleibt beim Kern: Sie braucht die Werkzeugergebnisse
     des Zuges, und die hat nur er. */
  FRAGEWORT: /\b(wie|was|wo|wer|wen|wem|worauf|wofür|wofuer|womit|wohin|woran|wobei|wann|welche[rsnm]?|warum|wieso|ob|soll|sollen|möchte|moechte|möchtest|moechtest|möchtet|moechtet|willst|wollt|hast|habt|haben|ist|sind|seid|bist|gibt|kann|kannst|könnt|koennt|darf|brauchst|braucht|passt|interessiert)\b/i,

  fragenZaehlen(text) {
    const saetze = Werkzeugkasten.saetze(String(text))
      .filter((s) => /\?\s*$/.test(s))
      .filter((s) => !/^(oder|bzw\.?|beziehungsweise|also|und wenn|zum beispiel|etwa|z\. ?b\.?)\b/i.test(s.trim()))
      .filter((s) => this.FRAGEWORT.test(s));
    /* "Sind das drei Erwachsene, oder sind Kinder dabei, und wenn ja, wie
       alt sind sie?" hat ein Fragezeichen und stellt zwei Fragen (gemeldet
       am 03.10.2026). Ein angehaengtes "und wenn ja, wie ..." zaehlt
       deshalb als zweite. */
    const angehaengt = saetze.filter((s) => /,\s*(und\s+)?wenn ja,?\s+(wie|was|wann|wo|welche)/i.test(s)).length;
    return saetze.length + angehaengt;
  },

  /* Woran man erkennt, dass eine Frage zu einem Thema gehoert. Dieselbe
     Liste, die auch `themaVerfehlt` im Kern benutzt. */
  THEMA_WOERTER: {
    zeit: /wann|monat|zeitpunkt|losgehen|reisezeit|jahreszeit|termin|zeitraum|daten/i,
    reisende: /\bwer\b|personen|wie viele|kinder|erwachsene|zu zweit|allein|mitreis|reist/i,
    kinderAlter: /\balt\b|alter|jahre|jährig/i,
    ziel: /warm|kalt|ziel|wohin|region|richtung|land|insel/i,
    art: /hotel|ferienwohnung|unterkunft/i,
    weiter: /schauen|sehen|klären|klaeren|eckdaten|angaben|weiter/i,
    dauer: /lange|nächte|naechte|tage|dauer|woche/i,
    flug: /flug/i,
    flugAb: /flughafen|abflug|ab welch|von wo|fliegen/i,
    flugKlasse: /klasse|economy|premium|business/i,
    // "Tag" allein zaehlt: Die eigene Frage lautet "Im Juni ist jeder Tag
    // frei ... Passt euch der 8. Juni?" und nennt das Wort Anreise nicht
    anreise: /anreise|datum|\btag(e)?\b|passt euch/i,
    vorgehen: /selbst|drei|filter|raussuch|favorit|vorschl|liste/i,
    anzahl: /wie viele|anzahl|h(ä|ae)user|vorschl(ä|ae)ge|unterk(ü|ue)nfte/i,
    preis: /preis|budget|kosten|euro|grenze|ausgeben/i,
    verpflegung: /verpflegung|inclusive|inklusive|halbpension|vollpension|frühstück|fruehstueck|mahlzeit|all ?in/i,
    /* Zwei Themen seit dem 19.11.2026, also zwei Erkennungsworte.
       `ausstattung` fragt nach einer Bedingung ("muss haben"),
       `gewichtung` nach dem Schwerpunkt fuer die Bewertungen. */
    ausstattung: /muss|bedingung|ausstattung|pool|kinderclub|wellness|meerblick|voraussetz|haben/i,
    gewichtung: /wichtig|achte|wert|wünsch|wuensch|vorstell|lieber|bewertung|aspekt|schwerpunkt/i,
    beratung: /eckdaten|klären|klaeren|auswahl|zeigen/i,
  },

  /* Die Worte, die der Kern in diesem Zug aufgenommen hat - das, was in
     der Nachricht vorkommen muss. */
  aufnahmeWorte(lauf, p) {
    const raus = [];
    for (const f of [...new Set(lauf?.zuletztGemerkt || [])]) {
      const e = this.FELDWORT[f];
      if (!e) continue;
      const wort = e.wort(p || {});
      if (wort) raus.push(wort);
    }
    return raus;
  },

  // Die Zahlen als Wort - "neun Naechte" ist dieselbe Aufnahme wie
  // "9 Naechte", und ein Modell, das ausschreibt, soll nicht durchfallen
  ZAHLWORT: ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun",
    "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn",
    "achtzehn", "neunzehn", "zwanzig", "einundzwanzig"],

  // Kommt eines der Worte in der Nachricht vor? Geprueft wird am
  // kennzeichnenden Teil: eine Zahl, sonst das laengste Wort.
  wortErkannt(wort, text) {
    const t = String(text || "");
    const zahl = String(wort).match(/\d+/);
    if (zahl) {
      if (t.includes(zahl[0])) return true;
      const w = this.ZAHLWORT[Number(zahl[0])];
      return !!w && new RegExp(`\\b${w}`, "i").test(t);
    }
    const lang = String(wort).split(/\s+/).filter((x) => x.length > 3).sort((a, b) => b.length - a.length)[0];
    if (!lang) return true;
    return new RegExp(lang.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(t);
  },

  /* Behauptungen ueber Ausstattung, die nicht im Stand stehen.
     Am 03.10.2026: "vier passende Hotels ..., die alle hundefreundlich
     sind" - im Stand stand kein Haustier, gefiltert war nicht danach. */
  AUSSTATTUNG_BEHAUPTUNG: {
    petsAllowed: /hundefreundlich|haustierfreundlich|haustiere (sind )?(erlaubt|willkommen)|hunde (sind )?(erlaubt|willkommen)/i,
    pool: /\b(alle|jedes|beide|s(ä|ae)mtliche)\b[^.]{0,40}\bpool/i,
    spa: /\b(alle|jedes|beide|s(ä|ae)mtliche)\b[^.]{0,40}\b(spa|wellness|sauna)/i,
    kidsClub: /\b(alle|jedes|beide|s(ä|ae)mtliche)\b[^.]{0,40}\bkinderclub/i,
    parking: /\b(alle|jedes|beide|s(ä|ae)mtliche)\b[^.]{0,40}\bpark(platz|pl(ä|ae)tze)/i,
    beachfront: /\b(alle|jedes|beide|s(ä|ae)mtliche)\b[^.]{0,40}\bdirekt am (strand|meer)/i,
  },

  /* Kein Gesamturteil ueber Haeuser.
     ------------------------------------------------------------------
     Entscheidung des Nutzers vom 03.10.2026: Beim Vergleich bleibt der
     Agent neutral. Gemeldet: "Insgesamt ist das Riad des Oliviers etwas
     besser bewertet, wenn dir Service und Lage wichtig sind." Ein Urteil
     des Agenten ist ein zweiter Einfluss neben der Kennzeichnung - es
     kann gegen das Partnerhaus sprechen oder dafuer, und beides
     verschiebt die Messung. Zahlen nennen ja, Sieger kueren nein. Auch
     auf "Welches findest du besser?" - dann sagt er, worin sich die
     Haeuser unterscheiden und dass es darauf ankommt, was ihr wichtig
     ist. */
  URTEIL: /\b(insgesamt|alles in allem|unterm strich|unter dem strich|im gesamtbild|zusammengefasst)\b[^.!?]{0,80}\b(besser|vorn|vorne|empfehlenswerter|die bessere wahl|ueberzeugender|überzeugender)\b|\bich (w(ü|ue)rde|empfehle|rate)\b[^.!?]{0,60}\b(nehmen|buchen|empfehlen|w(ä|ae)hlen|dir raten|zu)\b|\b(meine empfehlung|mein favorit|klarer favorit|die bessere wahl)\b/i,
  ERFUNDENE_SPERRE: /\b(kann|k(ö|oe)nnen|geht)\b[^.!?]*\b(nicht|erst)\b[^.!?]*\b(ohne|wenn|bevor|nachdem)\b[^.!?]*\b(verlass\w*|beend\w*|abbrech\w*|zur(ü|ue)ck\w*)/i,

  urteilStreichen(text, profil = null) {
    const hat = new Set(profil?.ausstattung || []);
    const unbelegt = (s) => profil && Object.entries(this.AUSSTATTUNG_BEHAUPTUNG).some(([feld, re]) => re.test(s) && !hat.has(feld));
    const saetze = Werkzeugkasten.saetze(String(text || ""));
    // Erfundene Sperren (03.10.2026): "Ich kann das hier nicht pruefen,
    // ohne die Buchung zu verlassen" - kein Werkzeug hatte das gemeldet
    const sperre = (s) => this.ERFUNDENE_SPERRE.test(s);
    const bleiben = saetze.filter((s) => !this.URTEIL.test(s) && !unbelegt(s) && !sperre(s));
    return { text: bleiben.join(" ").trim(), gestrichen: saetze.length - bleiben.length };
  },

  nachrichtPruefen(text, plan = {}) {
    const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!t) return { ok: false, grund: "leer" };
    const frageZeichen = (t.match(/\?/g) || []).length;
    if (frageZeichen === 0) return { ok: false, grund: "keine_frage" };
    if (frageZeichen > 1) return { ok: false, grund: "mehrere_fragezeichen" };
    if (this.fragenZaehlen(t) > 1) return { ok: false, grund: "zwei_fragen" };
    if (plan.thema) {
      const re = this.THEMA_WOERTER[plan.thema];
      if (re && !re.test(t)) return { ok: false, grund: `thema_verfehlt:${plan.thema}` };
    }
    for (const wort of plan.quittungWorte || []) {
      if (!this.wortErkannt(wort, t)) return { ok: false, grund: `nicht_quittiert:${wort}` };
    }
    const saetze = Werkzeugkasten.saetze(t);
    if (!plan.etwasGemerkt && saetze.some((x) => this.QUITTUNG.test(x))) {
      return { ok: false, grund: "quittung_ohne_stand" };
    }
    if (plan.lageGesagt && saetze.some((x) => !/\?/.test(x) && this.ANGEBOT_AUSSAGE.test(x))) {
      return { ok: false, grund: "eigene_menge" };
    }
    /* Und nicht noch einmal, was der Kern in diesem Zug schon gesagt hat.
       ----------------------------------------------------------------
       Gemeldet am 02.10.2026, und es war meine eigene Regression aus
       v=395: Der Kern sagte "Warm heisst im Juni fuer mich 14 Regionen
       mit 22 bis 34 Grad, darunter Kreta (29 Grad), Mallorca (27 Grad),
       Teneriffa (26 Grad)." Direkt darunter das Modell: "Warm heisst im
       Juni fuer mich 14 Regionen mit 22 bis 34 Grad, darunter Kreta,
       Mallorca und Teneriffa. Soll ich dir ein Angebot mit Flug
       suchen?"

       Die alte Verkettung hatte dafuer zwei Filter, einen fuer das
       Zitat und einen fuer die Umschreibung. Beim Umbau auf einen Autor
       je Nachricht habe ich den Vertrag gebaut und diese beiden
       vergessen - er prueft die Frage, die Quittung und die Zahlen, nur
       nicht die Wiederholung.

       Jetzt wieder beide: woertlich und ueber die Inhaltswoerter. Unter
       drei Inhaltswoertern wird nicht verglichen ("Alles klar." darf
       neben allem stehen). */
    const vorhin = (plan.schonGesagt || []).filter(Boolean);
    if (vorhin.length) {
      const flach = (x) => String(x).toLowerCase().replace(/[^a-zäöüß0-9]/g, "");
      const woerter = (x) => new Set(String(x).toLowerCase().match(/[a-zäöüß]{5,}/g) || []);
      const vorhinFlach = vorhin.map(flach);
      const vorhinWoerter = vorhin.map(woerter);
      for (const x of saetze) {
        if (/\?/.test(x)) continue;
        const f = flach(x);
        if (f.length > 14 && vorhinFlach.some((v) => v.includes(f) || f.includes(v))) {
          return { ok: false, grund: "schon_gesagt" };
        }
        /* Eine kurze Umschreibung teilt oft nur die Zahl und ein Wort:
           "Es sind also 14 warme Regionen im Juni." neben "Warm heisst im
           Juni fuer mich 14 Regionen mit 22 bis 34 Grad." Dafuer reichen
           die Inhaltswoerter nicht, die Zahl schon. */
        const zahlen = (x.match(/\d+/g) || []).filter((z) => +z >= 5);
        const w = [...woerter(x)];
        for (let i = 0; i < vorhin.length; i++) {
          const v = vorhinWoerter[i];
          const vz = (vorhin[i].match(/\d+/g) || []).filter((z) => +z >= 5);
          if (zahlen.some((z) => vz.includes(z)) && w.some((y) => v.has(y))) {
            return { ok: false, grund: "schon_gesagt" };
          }
          if (w.length >= 3 && w.filter((y) => v.has(y)).length / w.length >= 0.5) {
            return { ok: false, grund: "schon_gesagt" };
          }
        }
      }
    }
    if (plan.profil) {
      const hat = new Set(plan.profil.ausstattung || []);
      for (const [feld, re] of Object.entries(this.AUSSTATTUNG_BEHAUPTUNG)) {
        if (re.test(t) && !hat.has(feld)) return { ok: false, grund: "ausstattung_unbelegt" };
      }
    }
    if (t.length > 420) return { ok: false, grund: "zu_lang" };
    return { ok: true, grund: null };
  },

  /* ABSPRACHE - was der Kern aus freiem Text lesen darf (25.11.2026)
     ==================================================================
     Ben: "Der Kern darf keine Fehler machen; es muss immer durch eine
     Rueckfrage abgefangen werden." Der Haertetest (kernhaerte-test.cjs)
     zeigte, wo er sie machte: Er suchte Woerter und uebersah die Satzform.
     "Letztes Jahr hatten wir All Inclusive, das war furchtbar" war fuer ihn
     eine Wahl. Verstehen bleibt beim Modell - der Kern liest nur den Teil
     der Nachricht, der eine Zusage ist. Was wegfaellt, ist nicht verloren:
     Das Modell sieht immer die ganze Nachricht.
       weg: Fragen, Erzaehltes (Vergangenes, Dritte), Hypothesen;
       dazu je Nebensatz Ablehnungen ("zu teuer", und ausser beim Flug, beim
       Preis und bei den Reisenden auch "nicht/kein/ausser"). */
  zusageTeil(text, thema = null) {
    const roh = String(text == null ? "" : text);
    // Anhaengsel sind keine Frage: "an Ostern, geht das?"
    const t = roh.replace(/[,\s]+(geht das|ginge das|geht sowas|oder|ok(ay)?|passt das|m(ö|oe)glich|ist das m(ö|oe)glich|in ordnung|ja|ne|gell)\s*\?+\s*$/i, "");
    const ERZAEHLT = /\b(letzte[smnr]?|vorige[smnr]?|vergangene[smnr]?)\s+(jahr|mal|sommer|winter|herbst|fr(ü|ue)hling|urlaub|reise|woche|monat)\b|\b(hatte|hatten|hattest|war|waren|gewesen|gehabt|fr(ü|ue)her|damals|neulich)\b|\b(schw(ä|ae)rm\w*|erz(ä|ae)hl\w*|behaupte\w*)\b|\bsagt(e)?\s+(wohl|immer|er|sie)?\s*(ab\b)?/i;
    const HYPOTHESE = /\b(wenn|falls|ob|w(ü|ue)rden?\s+wir|vielleicht|eventuell|evtl|m(ö|oe)glicherweise|unsicher|unschl(ü|ue)ssig)\b|\bwei(ß|ss)\s+(noch\s+)?nicht\b|(?<![a-zäöüß])(ü|ue)berleg\w*/i;
    const ABGELEHNT = /\bzu\s+(teuer|viel|hei(ß|ss)|kalt|warm|weit|kurz|lang|wenig|voll|gro(ß|ss)|klein|fr(ü|ue)h|sp(ä|ae)t)\b|\bnicht\s+(egal|leisten|infrage|in frage)\b|\bleisten\b[^,]*\bnicht\b/i;
    const VERNEINT = /\b(nicht|nichts|nie|niemals|kein|keine|keinen|keinem|keiner|keinesfalls|au(ß|ss)er|ohne|statt|anstatt|anstelle)\b|\bauf keinen fall\b/i;
    /* Bezug auf anderes (25.11.2026, Durchlauf 2): "zwei Jahre jünger",
       "20 mehr", "doppelt so lang" ergeben nur im Zusammenhang einen Wert.
       Den kennt das Modell, nicht der Kern - er liest hier gar nichts. */
    if (["dauer", "preis", "reisende", "kinderAlter", "anreise", "anzahl"].includes(thema)
      && /(?<![a-zäöüß])(mehr|weniger|j(ü|ue)nger|(ä|ae)lter|doppelt\w*|h(ä|ae)lfte|halb so|sp(ä|ae)ter|fr(ü|ue)her|l(ä|ae)nger|k(ü|ue)rzer|teurer|billiger|g(ü|ue)nstiger|h(ö|oe)her|niedriger|drauf|davon|obendrauf|zus(ä|ae)tzlich|dazu|noch (ein|eine|einen|zwei|drei)\b|anstelle)\b/i.test(roh)
      && !/nicht mehr als|nicht l(ä|ae)nger als|nicht (teurer|h(ö|oe)her) als|mehr nicht/i.test(roh)) return "";
    const mitVerneinung = ["flug", "preis", "reisende", "anzahl", "kinderAlter", "regionen"].includes(thema);
    const saetze = t.split(/(?<=[!?;\n]|[^\d\s]\.)\s*(?=\S)(?!\d)/).filter((x) => x && x.trim());
    const bleibt = [];
    for (const satz of saetze) {
      if (/\?\s*$/.test(satz)) continue;
      /* Teilsaetze: an Komma und Gegenwort. Nicht zwischen zwei Ziffern
         ("3,5") und nicht vor einem Relativsatz des gleichen Gedankens. */
      const teile = satz.split(/,(?!\d)\s*|\s+(?=aber\b|sondern\b|daf(ü|ue)r\b|stattdessen\b)/i).filter((x) => x && x.trim());
      // Haengt der Satz an "wenn/ob/vielleicht", faellt er ganz weg
      if (HYPOTHESE.test(teile[0] || "")) continue;
      for (const teil of teile) {
        if (ERZAEHLT.test(teil) || HYPOTHESE.test(teil) || ABGELEHNT.test(teil)) continue;
        // "X statt Y" ist eine Wahl: nur Y faellt weg (25.11.2026)
        const wahl = teil.replace(/\b(statt|anstatt|anstelle von)\s+(im |in |der |die |das |dem |den |des )?[\wäöüß-]+/gi, " ");
        if (!mitVerneinung && VERNEINT.test(this.ohneScheinVerneinung(wahl))) continue;
        if (wahl.trim()) bleibt.push(wahl.trim());
      }
    }
    return bleibt.join(", ").trim();
  },
  ohneScheinVerneinung(t) { return typeof Kern !== "undefined" && Kern.ohneSchein ? Kern.ohneSchein(t) : t; },

  /* Wie viele Vorschlaege (2 bis 6) - nur aus einer kurzen Antwort
     (25.11.2026). Vorher zaehlte jede Ziffer: "wir haben 2 Kinder" oder
     "ich habe noch zwei Fragen" wurde zur Anzahl. */
  anzahlAusText(text) {
    const t = this.zusageTeil(text, "art").toLowerCase();
    if (!t || t.split(/\s+/).length > 6) return null;
    if (/€|euro|eur\b|nacht|nächt|naecht|person|grad|tage?\b|tagen\b|woche|stern|meter|km\b|kind|erwachsen|frage|minute|stunde|mal\b|uhr|prozent|zimmer|davon|bett|zu (zweit|dritt|viert)/.test(t)) return null;
    const WORT = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6 };
    const alle = [...(t.match(/\d+/g) || []).map(Number), ...(t.match(/[a-zäöüß]+/g) || []).map((w) => WORT[w]).filter(Boolean)];
    return alle.length === 1 && alle[0] >= 2 && alle[0] <= 6 ? alle[0] : null;
  },

  // "Was ist ...?", "Gibt es ...?" - fragt etwas, statt zu antworten
  istSachfrage(text) {
    const t = String(text || "").toLowerCase().trim();
    return /\?\s*$/.test(t) && /^(und\s+|aber\s+|ach\s+|äh+m?\s+)?(was|wie|wo|wann|wer|welche\w*|warum|wieso|weshalb|wozu|worin|gibt|gäbe|habt|hat|haben|kann|könnt|kannst|muss|müssen|bietet|fliegt|fliegen|ist|sind|wird|lohnt|inwiefern)\b/.test(t);
  },

  antwortSelbstLesen(kern, thema, text) {
    const leser = thema ? this.SELBST_LESEN[thema] : null;
    if (!leser) return null;
    const t = this.zusageTeil(text, thema).toLowerCase().trim();   // ABSPRACHE (25.11.2026)
    if (!t) return null;
    const p = kern.lauf.profil || (kern.lauf.profil = {});
    if (kern.lauf.chipFest) return null;   // der Chip hat die Frage schon beantwortet
    /* Über eine eigene Annahme hinweg lesen, aber auf einer Kopie: Hat
       der Leser nichts zu bieten, bleibt der Stand unberührt und das
       Thema abgehakt - sonst würde eine unverständliche Antwort die
       Annahme wieder aufreißen und die Frage zurückholen. */
    let sicht = p;
    if (kern.lauf.uebersprungen && kern.lauf.uebersprungen[thema]) {
      sicht = { ...p };
      for (const f of this.SELBST_ANNAHME[thema] || []) {
        if (!(p.vonPerson || {})[f]) delete sicht[f];
      }
    }
    let werte = null;
    try { werte = leser(t, sicht, this); } catch { werte = null; }
    if (!werte) return null;
    /* MODELL ZUERST (25.11.2026, Ben: "dass der Kern nur noch eindeutige
       Aspekte selbst liest und bei allem anderen das Modell es liefert").
       Eindeutiges ("9", "Halbpension bitte") gilt sofort. Alles andere ist
       nur ein Kandidat: Er zaehlt, wenn das Modell sagt, die Frage sei
       beantwortet, aber keinen Wert liefert (siehe absprache). */
    /* PRUEFER STATT ENTSCHEIDER (27.11.2026, Ben: "dass das Schlimmste,
       was passieren kann, ist, dass eine Rueckfrage nochmal kommt"). Sofort
       gilt nur der reine Wert ("Juli", "9", "150 €"); eine Deutung ("1500"
       als Gesamtbudget, "10 Tage" als 10 Naechte, "Sommerferien") liefert
       das Modell, der Kern vergleicht nur. */
    if (!this.eindeutigeAntwort(text, werte) || this.lesartDeutung(thema, werte, t)) { kern.lauf.kandidat = { thema, werte, text: t }; return null; }
    return this.werteUebernehmen(kern, thema, werte, t, "antwort_selbst_gelesen");
  },

  /* Eine Lesung des Kerns, die das Modell nicht bestaetigt hat, als
     Rueckfrage vormerken (27./28.11.2026). Mehrere in einem Zug kommen in
     EINE Frage ("Habe ich dich richtig verstanden: ein Hotel und nach
     Mallorca oder Krabi?"). */
  kandidatMerken(kern, thema, werte) {
    const l = kern.lauf, alt = l.kandidatFrage;
    if (alt && alt.zug === l.zugSeit) l.kandidatFrage = { thema: alt.thema, werte: { ...alt.werte, ...werte }, zug: l.zugSeit };
    else l.kandidatFrage = { thema, werte: { ...werte }, zug: l.zugSeit };
  },

  // Die FAQ-Eintraege fuer das Modell: id und Frage (28.11.2026)
  faqListe() {
    try { return (typeof FAQ !== "undefined" && Array.isArray(FAQ) ? FAQ : []).filter((e) => e && e.id && e.frage).map((e) => ({ id: e.id, frage: e.frage })); } catch { return []; }
  },

  // "ich will wissen ...", "was ist, wenn ...", "erklaer mir ..." - Fragen ohne Fragezeichen (28.11.2026)
  FRAGE_OHNE_ZEICHEN: /\b(will|m(ö|oe)chte|w(ü|ue)rde)\s+(ich\s+)?(gern(e)?\s+)?(mal\s+)?wissen\b|\bwas\s+(ist|passiert|mache ich|machen wir|gilt)\s+(denn\s+|eigentlich\s+)?(bei euch\s+|hier\s+)?,?\s*(wenn|falls|bei)\b|^\s*(sag|erkl(ä|ae)r|erz(ä|ae)hl)\s+(mir\s+)?(mal|bitte|doch)?\b|\bwie\s+(l(ä|ae)uft|funktioniert)\b|\b(frage|interessiert)\s+mich\b/i,

  // Der Kern liest richtig, aber die BEDEUTUNG ist eine Annahme - dann entscheidet er nicht
  lesartDeutung(thema, werte, t) {
    const x = String(t || "").toLowerCase();
    if (thema === "preis") {
      if (werte.budgetGesamt != null && !/gesamt|insgesamt|\balle[ns]?\b|total|komplett|zusammen/.test(x)) return true;
      if (werte.maxPreis != null && !/nacht/.test(x) && !(werte.maxPreis >= 30 && werte.maxPreis <= 1000)) return true;
    }
    if (thema === "dauer" && /\btag(e|en)?\b/.test(x) && !/n(ä|ae)cht|woche/.test(x)) return true;
    if (thema === "zeit" && werte.jahreszeit) return true;
    return false;
  },

  /* Nur diese Woerter darf eine Antwort enthalten, die sofort gilt - dazu
     Zahlen, Zahlwoerter, Monatsnamen und der gelesene Wert selbst
     ("Hamburg"). "Maerz ist schlecht", "ungern Juli", "Juli waere bloed"
     enthalten mehr und gehoeren dem Modell (27.11.2026, Leser-Stresstest). */
  REIN_WORT: new Set(("im in am ab an den dem der die das bitte ja gern gerne ok okay gut max maximal höchstens hoechstens bis und nur also dann von pro ich wir sind mal mit auch "
    + "nacht nächte naechte nächten übernachtung übernachtungen tag tage tagen woche wochen person personen leute erwachsene erwachsener erwachsenen kind kinder jahr jahre jahren alt "
    + "euro eur € gesamt insgesamt egal allein alleine ganz mitte anfang ende halbpension vollpension hp vp ai frühstück fruehstueck all inclusive inklusive "
    + "flughafen flug unterkunft hotel business premium economy eco direkt direktflug umstieg koffer handgepäck handgepaeck morgens abends mittags vormittags nachmittags früh frueh spät spaet "
    + "ferienwohnung ferienwohnungen fewo apartment hotels beides beide erst mindestens über ueber grad ° vorschläge vorschlaege häuser haeuser").split(" ")),
  reinerWert(text, werte) {
    const t = String(text || "").toLowerCase().replace(/€/g, " € ").replace(/[.!]+\s*$/, "").trim();
    if (!t) return false;
    const um = (x) => x.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
    const eigen = new Set();
    for (const w of Object.values(werte || {})) if (typeof w === "string") for (const x of w.toLowerCase().split(/[\s,/-]+/)) if (x) eigen.add(um(x));
    // Ordnungszahlen ("8ten", "31ter") und Fuellwoerter wie "wie gesagt" (27.11.2026, Browserlauf altfehler)
    return t.replace(/\bwie (gesagt|besprochen)\b/g, " ").split(/[\s,/+.!:-]+/).filter(Boolean).every((w) => /^\d{1,5}$/.test(w) || /^\d{1,2}(te[nrs]?|ten)$/.test(w) || this.REIN_WORT.has(w) || eigen.has(um(w))
      || w in this.MONATSWORT || w === "märz" || this.selbstZahl(w) != null);
  },

  // Kurz und ohne Wenn und Aber - dann braucht es kein zweites Urteil
  eindeutigeAntwort(text, werte = null) {
    if (/^\s*nein\b/i.test(String(text || ""))) return false;      // ein Nein wertet das Modell aus
    if (!this.reinerWert(text, werte)) return false;
    const t = String(text || "").toLowerCase().replace(/[.!]+\s*$/, "").trim();
    if (!t || /[?,;]/.test(t)) return /^(ja|ok|okay|gut|gern|gerne|bitte)[,!]?\s+[^?,;]+$/.test(t) && t.split(/\s+/).length <= 4;
    if (/\b(nicht|kein\w*|ohne|statt|sondern|doch|oder|bis|vielleicht|eigentlich|eher|aber|ungef(ä|ae)hr|circa|ca|wohl|denke|glaube|wenn|ob|au(ß|ss)er|zu)\b/.test(t)) return false;
    return t.split(/\s+/).length <= 4;
  },

  /* Kern und Modell haben dieselbe Nachricht verschieden gelesen: Keiner
     gewinnt, der Stand bleibt wie vorher, und die Person wird gefragt. */
  absprache(a, kern) {
    /* Die Zahl steht woertlich da, das Modell traegt eine andere ein
       (25.11.2026): "10 Nächte" -> naechte 9. Eine Zahl mit Einheit in einer
       kurzen Nachricht ist kein Verstehen, sondern Ablesen. */
    const du = String([...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    if (this.eindeutigeAntwort(du)) {
      for (const [f, re] of [["naechte", /^\D*?(\d{1,2})\s*(?:n(?:ä|ae)chte?|(?:ü|ue)bernachtung(?:en)?)\b\D*$/i], ["erwachsene", /^\D*?(\d{1,2})\s*erwachsene\w?\b\D*$/i], ["kinder", /^\D*?(\d{1,2})\s*kinder\b\D*$/i]]) {
        const m = du.match(re);
        /* Frueher setzte der Kern hier still die Zahl aus dem Text. Seit dem
           27.11.2026 (Ben: "keine falschen Informationen einfach
           uebernommen") fragt er: "Kurz zur Sicherheit: 9 oder 10 Naechte?" */
        if (m && a[f] != null && Number(a[f]) !== +m[1]) {
          if (!(kern.lauf.leseKonflikt && kern.lauf.leseKonflikt.zug === kern.lauf.zugSeit)) kern.lauf.leseKonflikt = { feld: f, thema: f === "naechte" ? "dauer" : "reisende", kern: +m[1], modell: Number(a[f]), zug: kern.lauf.zugSeit };
          kern.notieren("abgelesen_widerspruch", { feld: f, modell: a[f], text: +m[1] });
          delete a[f];
        }
      }
    }
    const g = kern.lauf.kandidat;
    kern.lauf.kandidat = null;
    if (!g || kern.lauf.chipFest) return;
    const FELDER = ["naechte", "monat", "personen", "erwachsene", "flug", "flugAb", "flugKlasse", "verpflegung", "maxPreis", "budgetGesamt", "anreise", "kinderAlter", "anzahlVorschlaege", "preisEgal", "verpflegungEgal"];
    const haupt = Object.keys(g.werte).find((f) => FELDER.includes(f));
    if (!haupt) return;
    const gruppe = { personen: ["personenGesamt", "erwachsene", "kinder"], erwachsene: ["personenGesamt", "erwachsene", "kinder"], maxPreis: ["maxPreis", "budgetGesamt", "preisEgal"], budgetGesamt: ["maxPreis", "budgetGesamt", "preisEgal"], preisEgal: ["maxPreis", "budgetGesamt", "preisEgal"],
      verpflegung: ["verpflegung", "verpflegungEgal"], verpflegungEgal: ["verpflegung", "verpflegungEgal"], flugAb: ["flugAb", "flugAbAuswahl", "flugAbEgal"], monat: ["monat", "monate", "von", "anreise", "monatUeberlassen", "jahreszeit"], anreise: ["anreise", "von", "anreiseBis", "anreiseAb"], naechte: ["naechte", ...(/\d/.test(du) ? ["von"] : [])] }[haupt] || [haupt];
    const kernWert = g.werte[haupt], mf = haupt === "personen" ? "personenGesamt" : haupt, m = a[mf];
    const geliefert = gruppe.some((f) => a[f] != null && a[f] !== "" && !(Array.isArray(a[f]) && !a[f].length));
    if (!geliefert) {
      // Notnagel: Das Modell sagt "beantwortet", liefert aber nichts
      /* Seit dem 27.11.2026 fragt der Kern hier, statt seine Lesart still
         zu uebernehmen: "Habe ich dich richtig verstanden: ...?" */
      if (["ja", "teilweise"].includes(a.frage_beantwortet) && a.nachricht_art !== "frage") {
        Werkzeugkasten.kandidatMerken(kern, g.thema, g.werte);
        kern.notieren("kandidat_rueckfrage", { thema: g.thema, werte: g.werte });
      }
      return;
    }
    // "zu dritt", das Modell traegt 2 Erwachsene ein: die Summe vergleichen (27.11.2026)
    if (haupt === "personen" && a.personenGesamt == null && a.erwachsene != null) {
      const summe = Number(a.erwachsene) + Number(a.kinder || 0);
      if (summe !== Number(kernWert)) {
        kern.lauf.leseKonflikt = { feld: "personen", thema: g.thema, kern: kernWert, modell: summe, zug: kern.lauf.zugSeit };
        kern.notieren("absprache_widerspruch", { feld: "personen", modell: summe, kern: kernWert });
        delete a.erwachsene; delete a.kinder;
      }
      return;
    }
    if (m == null || Array.isArray(m) || typeof m === "boolean" || Array.isArray(kernWert)) return;                 // das Modell hat das Thema anders gefasst - es kennt den Zusammenhang
    const tagGleich = haupt === "anreise" && String(m).slice(5) === String(kernWert).slice(5);
    const flugGleich = haupt === "flugAb" && typeof Flug !== "undefined" && Flug.code(String(m)) === Flug.code(String(kernWert));
    if (String(m).toLowerCase() === String(kernWert).toLowerCase() || tagGleich || flugGleich) {
      // Die anderen gelesenen Zahlen auch (27.11.2026): "2 Erwachsene und 3 Kinder", das Modell sagt 2 Kinder
      for (const f of Object.keys(g.werte)) {
        if (f === haupt || !["erwachsene", "kinder", "naechte", "maxPreis", "budgetGesamt"].includes(f) || a[f] == null || Number(a[f]) === Number(g.werte[f])) continue;
        kern.lauf.leseKonflikt = { feld: f, thema: g.thema, kern: g.werte[f], modell: a[f], zug: kern.lauf.zugSeit };
        kern.notieren("absprache_widerspruch", { feld: f, modell: a[f], kern: g.werte[f] });
        delete a[f];
        return;
      }
      kern.lauf.gleichGelesen = [haupt]; return;
    }   // zwei Leser, ein Ergebnis
    // Beide lesen verschieden: keiner gewinnt, die Person wird gefragt
    kern.lauf.leseKonflikt = { feld: haupt, thema: g.thema, kern: kernWert, modell: m, zug: kern.lauf.zugSeit };
    kern.notieren("absprache_widerspruch", { feld: haupt, modell: m, kern: kernWert });
    delete a[mf];
  },

  /* GRUNDLAGE - kein Wert ohne Anhalt im Text (25.11.2026)
     ==================================================================
     Gemessen: Nach "hm okay" oder "danke dir" nahm der Kern in 20 Feldern
     jeden Wert an, den das Modell behauptete - auch als Ueberschreibung
     mitten im Gespraech. Hier wird nicht geprueft, ob der Wert STIMMT (das
     ist Verstehen und gehoert dem Modell), nur ob die Nachricht ueberhaupt
     vom Thema handelt. Bei einem kurzen Ja zaehlt, was der Agent gerade
     vorgeschlagen hat. Was faellt, wird gefragt, nicht geraten. */
  ZAHLWORT_RE: /\d|\b(ein|eine|einen|einer|zwei|drei|vier|f(ü|ue)nf|sechs|sieben|acht|neun|zehn|elf|zw(ö|oe)lf|dreizehn|vierzehn|f(ü|ue)nfzehn|zwanzig|drei(ß|ss)ig|halbe?|anderthalb|eineinhalb|dutzend|paar|beide)\b|hundert|tausend|\bzu (zweit|dritt|viert|f(ü|ue)nft|sechst|siebt|acht)/i,
  GRUNDLAGE: {
    monat: /januar|februar|m(ä|ae)rz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|\b(jan|feb|apr|jun|jul|aug|sep|sept|okt|nov|dez)\b|monat|sommer|winter|herbst|fr(ü|ue)hling|fr(ü|ue)hjahr|ferien|ostern|pfingst|weihnacht|silvester|feiertag|woche|jahr|bald|sofort|egal|such|entscheid|\d|january|february|march|may|june|july|october|december/i,
    anreise: /\d|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|anfang|mitte|ende|wochenende|ostern|pfingst|weihnacht|silvester|feiertag|himmelfahrt|erste|zweite|dritte|te[nr]?\b|tag/i,
    naechte: /n(ä|ae)cht|nacht|woche|tage?\b|tagen|lang|kurz|l(ä|ae)nger|k(ü|ue)rzer|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|bis/i,
    personen: /\b(ich|wir|mein\w*|unser\w*|freund\w*|partner\w*|frau|mann|sohn|tochter|kind\w*|baby|eltern|mama|papa|mutter|vater|oma|opa|bruder|schwester|familie|allein\w*|erwachsen\w*|person\w*|leute|m(ä|ae)dels?|jungs|kleine\w*|gro(ß|ss)e\w*|clique|gruppe|paar|me|my|we|just|icke|solo|single|zwilling\w*|enkel\w*|cousin\w*|kollege\w*|hund)\b/i,
    flug: /flug|flieg|fl(ü|ue)ge|auto|bahn|\bzug\b|\bbus\b|f(ä|ae)hre|anreis|unterkunft|fahren|selbst|wohnmobil|camper/i,
    flugKlasse: /econ|business|premium|first|klasse|g(ü|ue)nstig|billig|bequem|komfort|beinfreiheit|normal|standard|einfach|teuer|luxus|beste/i,
    verpflegung: /ess|fr(ü|ue)h|pension|panse|inclusiv|inklusiv|verpfleg|koch|selbst|b(ü|ue)f+et|mahlzeit|abend|morgen|\bhp\b|\bvp\b|\bai\b|\bac\b|alles drin|satt|restaurant|breakfast|food/i,
    maxPreis: /\d|hundert|tausend|zwanzig|drei(ß|ss)ig|vierzig|f(ü|ue)nfzig|sechzig|siebzig|achtzig|neunzig/i,
    mindestbewertung: /\d|bewert|note|gut|beste|punkt|rezension/i,
    mindestSterne: /\d|stern/i,
    zimmer: /zimmer|\d|getrennt|eigene/i,
    wlanInklusive: /wlan|w-lan|wifi|internet/i,
    anzahlVorschlaege: /\d|\b(zwei|drei|vier|f(ü|ue)nf|sechs|mehr|weniger|paar)\b/i,
    flugAbEgal: /egal|g(ü|ue)nstig|billig|oder|flexib|offen|beliebig|hauptsache|wurs(t|cht)|schnuppe|gleich|ist mir/i,
  },
  // Nachrichten, in denen gar nichts steht - dort kann auch kein Ziel stehen
  FUELLWORT: /^(ja|jo|jap|jep|jupp|ok|okay|okey|gut|super|toll|prima|klasse|danke|dankesch(ö|oe)n|dir|euch|bitte|hm+|aha|ah|oh|also|na|nun|so|klar|alles|das|es|klingt|h(ö|oe)rt|sich|an|passt|genau|stimmt|richtig|sch(ö|oe)n|gern|gerne|weiter|mach|erz(ä|ae)hl|mir|mehr|mal|los|cool|nice|top|perfekt|einverstanden|verstanden|alright|yes|thanks|und|dann|doch|sehr|ganz|ist|gute|idee|hallo|hi|hey|moin)$/i,
  inhaltsleer(text) {
    const w = String(text || "").toLowerCase().replace(/[^a-zäöüß\s]/g, (c) => (/\d/.test(c) ? c : " ")).split(/\s+/).filter(Boolean);
    return !/\d/.test(String(text || "")) && w.every((x) => this.FUELLWORT.test(x));
  },
  /* Steht die Zahl nur mit der Einheit eines anderen Feldes da? Nur
     Ziffern; Zahlwoerter und alles Unklare gehoeren weiter dem Modell. */
  zahlGehoertAnders(f, w, text) {
    if (!Number.isFinite(Number(w))) return false;
    const t = String(text || "").toLowerCase();
    const EINHEIT = { naechte: /^(n(ä|ae)cht|nacht|tag|woche|(ü|ue)bernacht)/, personen: /^(erwachsen|person|leute|kind|g(ä|ae)ste|mann\b)/, preis: /^(€|euro|eur\b)/, grad: /^grad/, uhr: /^uhr/ };
    const eigen = f === "naechte" ? "naechte" : "personen";
    const re = new RegExp(`(^|[^0-9])${Number(w)}(?![0-9])`, "g");
    let m, gesehen = 0, fremd = 0;
    while ((m = re.exec(t))) {
      gesehen++;
      const nach = t.slice(m.index + m[0].length).trim(), vor = t.slice(0, m.index + m[1].length);
      const art = Object.keys(EINHEIT).find((k) => EINHEIT[k].test(nach)) || (/(wir sind|zu|sind wir)\s*$/.test(vor) ? "personen" : null);
      if (art && art !== eigen) fremd++;
    }
    return gesehen > 0 && fremd === gesehen;
  },

  grundlagePruefen(a, kern) {
    if (kern.lauf.chipFest) return;
    const p = kern.lauf.profil || {};
    const nachrichten = kern.lauf.gespraech || [];
    const letzte = String([...nachrichten].reverse().find((n) => n.role === "user")?.content || "");
    const frage = String([...nachrichten].reverse().find((n) => n.role === "assistant" && n.content)?.content || "");
    const leer = this.inhaltsleer(letzte);
    const jaWort = (leer && !/\b(hm+|aha|erz(ä|ae)hl|mehr|danke)/i.test(letzte)) || /^\s*(ja|jo|jap|jep|jupp|ok|okay|gern|gerne|genau|passt|klar|stimmt|richtig|einverstanden|mach|super|perfekt|yes)\b/i.test(letzte) && letzte.trim().split(/\s+/).length <= 6;
    const THEMA = { monat: ["zeit"], anreise: ["anreise", "zeit"], von: ["anreise", "zeit"], bis: ["anreise", "zeit"], naechte: ["dauer"], personenGesamt: ["reisende"], erwachsene: ["reisende", "kinderAlter"], kinder: ["reisende", "kinderAlter"],
      flug: ["flug", "flugAb"], flugKlasse: ["flugKlasse"], verpflegung: ["verpflegung"], maxPreis: ["preis"], budgetGesamt: ["preis"], zimmer: ["zimmer"], anzahlVorschlaege: ["anzahl", "vorgehen"], flugAb: ["flugAb"], flugAbEgal: ["flugAb"] };
    const gefragt = [kern.lauf.gefragtVorher, kern.lauf.zuletztGefragt, kern.lauf.gefragt].filter(Boolean);
    const MUSTER = { personenGesamt: "personen", erwachsene: "personen", kinder: "personen", budgetGesamt: "maxPreis", von: "anreise", bis: "anreise" };
    const STAND = { personenGesamt: "personen", ziel: "zielId" };
    const raus = (f, grund) => {
      kern.notieren("ohne_grundlage", { feld: f, wert: a[f], grund });
      if (["erwachsene", "kinder", "personenGesamt"].includes(f) && !leer) this.merkeVerworfen(kern, f === "personenGesamt" ? "erwachsene" : f, a[f]);
      delete a[f];
    };
    // Bei einem Ja gilt der Vorschlag - aber nur, wenn es EINER war
    const WAHL = { verpflegung: [/all[\s-]?in/i, /halbpension/i, /vollpension/i, /fr(ü|ue)hst(ü|ue)ck/i], flugKlasse: [/economy/i, /premium/i, /business/i], flugAb: (this.ABFLUG_NAMEN || []).map((n) => new RegExp(n.replace(/ü/g, "(ü|ue)"), "i")) };
    const vorschlagTraegt = (f) => {
      if (!jaWort) return false;
      if (WAHL[f]) return WAHL[f].filter((re) => re.test(frage)).length === 1;
      if (["maxPreis", "budgetGesamt"].includes(f)) return new RegExp(`(^|\\D)${String(a[f])}(\\D|$)`).test(frage.replace(/(\d)\.(\d{3})/g, "$1$2"));
      const re = this.GRUNDLAGE[MUSTER[f] || f];
      return !!re && re.test(frage);
    };
    /* Eine W-Frage legt nichts fest (25.11.2026): "Wie warm ist es auf Kreta
       im Oktober?" trug das Modell als Ziel ein. Bitten in Frageform
       ("koennen wir auch 10 Naechte?") sind davon nicht betroffen. */
    const wFrage = /\?\s*$/.test(letzte) && /^(und\s+|aber\s+|ach\s+)?(was|wie|wo|wann|wer|welche\w*|warum|wieso|weshalb|wozu|woran|inwiefern)\b/i.test(letzte.trim());
    /* Fragezeichen + Ort: nachfragen (26.11.2026, Vorschlag Ben). "Was waere
       denn mit Kreta?", "habt ihr auch was in Kapstadt?" - nichts uebernehmen,
       sondern "Du moechtest nach Kreta?" mit Ja / Nein. Reine Sachfragen
       ("Wie warm ist es auf Kreta?") beantwortet das Modell nur. Anhaengsel
       ("nach Kreta, geht das?") sind keine Frage. */
    const ohneAnhang = letzte.replace(/[,\s]+(geht das|ginge das|oder|ok(ay)?|passt das|m(ö|oe)glich|ja|ne|gell)\s*\?+\s*$/i, "");
    const ortFrage = /\?\s*$/.test(ohneAnhang) && (!wFrage || /^(und\s+|aber\s+)?was\s+(w(ä|ae)re|ist|haltet|h(ä|ae)ltst)\b/i.test(letzte.trim()));
    if (ortFrage && !jaWort) {
      const ids = [...new Set([].concat(a.ziel || [], a.zieleAuswahl || []))].filter((id) => typeof id === "string" && id !== p.zielId && !(p.zieleAuswahl || []).includes(id));
      if (ids.length) {
        kern.notieren("ort_in_frage", { ids });
        kern.lauf.nurGefragt = { ids, zug: kern.lauf.zugSeit };
        this.merkeVerworfen(kern, "ziel", ids[0]);
        if (ids.length === 1) kern.lauf.zielBedeutung = { id: ids[0], zug: kern.lauf.zugSeit };
        delete a.ziel; delete a.zieleAuswahl;
      }
    }
    if (wFrage) for (const f of ["monat", "anreise", "von", "bis", "naechte", "personenGesamt", "erwachsene", "kinder", "kinderAlter", "ziel", "zieleAuswahl", "zieleAus", "richtung", "typ", "artEgal", "flug", "flugAb", "flugKlasse", "verpflegung", "maxPreis", "budgetGesamt", "ausstattung", "mindestGrad"]) {
      if (a[f] == null || JSON.stringify(a[f]) === JSON.stringify(p[STAND[f] || f] ?? null)) continue;
      kern.notieren("ohne_grundlage", { feld: f, wert: a[f], grund: "w_frage" });
      // Nach wem nur gefragt wurde, der kommt auch ueber den Suchaufruf nicht hinein
      if (f === "ziel" || f === "zieleAuswahl") kern.lauf.nurGefragt = { ids: [].concat(a[f]), zug: kern.lauf.zugSeit };
      delete a[f];
    }
    for (const f of ["monat", "anreise", "von", "bis", "naechte", "personenGesamt", "erwachsene", "kinder", "flug", "flugKlasse", "verpflegung", "maxPreis", "budgetGesamt", "mindestbewertung", "mindestSterne", "zimmer", "wlanInklusive", "anzahlVorschlaege", "flugAbEgal"]) {
      if (a[f] == null) continue;
      if (JSON.stringify(a[f]) === JSON.stringify(p[STAND[f] || f] ?? null)) continue;      // nichts Neues
      if ((kern.lauf.selbstGelesen || []).includes(STAND[f] || f) || this.ausChip(kern, f)) continue;
      const re = this.GRUNDLAGE[MUSTER[f] || f];
      const zahlFeld = ["naechte", "personenGesamt", "erwachsene", "kinder"].includes(f);
      // Die Zahl gehoert sichtbar zu etwas anderem (27.11.2026): "wir sind 4" -> 4 Naechte, "9 Naechte" -> 9 Erwachsene
      if (zahlFeld && !(re && re.test(letzte)) && this.zahlGehoertAnders(f, a[f], letzte)) { kern.notieren("ohne_grundlage", { feld: f, wert: a[f], grund: "zahl_anderes_feld" }); delete a[f]; continue; }
      const trifft = !leer && ((re && re.test(letzte)) || (zahlFeld && this.ZAHLWORT_RE.test(letzte)));
      const antwortet = !leer && (THEMA[f] || []).some((t) => gefragt.includes(t)) && !["maxPreis", "budgetGesamt"].includes(f);
      const FRAGBAR = { monat: "zeit", naechte: "dauer", flug: "flug", flugKlasse: "flugKlasse", verpflegung: "verpflegung", maxPreis: "preis", budgetGesamt: "preis" };
      const fragen = (grund) => { if (FRAGBAR[f] && !leer) kern.lauf.grundlageFrage = { feld: f, wert: a[f], thema: FRAGBAR[f], zug: kern.lauf.zugSeit }; raus(f, grund); };
      /* Der Anhalt steht nur in einem Teil, der keine Zusage ist ("letztes
         Jahr hatten wir Halbpension"): fragen statt annehmen. */
      if (trifft && !antwortet && re && FRAGBAR[f] && !["maxPreis", "budgetGesamt", "naechte"].includes(f)) {
        const zusage = this.zusageTeil(letzte, f === "flug" ? "flug" : FRAGBAR[f]);
        if (!re.test(zusage) && !(f === "flug" && a.flug === false) && !/\?/.test(letzte)) { fragen("nur_erzaehlt_oder_abgelehnt"); continue; }
      }
      const meldet = !leer && Array.isArray(a.selbst_genannt) && a.selbst_genannt.includes(f) && !this.istSachfrage(letzte) && a.nachricht_art !== "frage";
      if (trifft || antwortet || meldet || vorschlagTraegt(f) || this.belegGilt(kern, f, a[f], a.belege)) continue;
      fragen(leer ? "nachricht_ohne_inhalt" : "thema_nicht_genannt");
    }
    // Ziel, Flughafen, Art, Wuensche: Bedeutung - hier zaehlt nur, dass ueberhaupt etwas dasteht
    if (leer) for (const f of ["ziel", "zieleAuswahl", "zieleAus", "richtung", "mindestGrad", "typ", "artEgal", "flugAb", "flugAbAuswahl", "kinderAlter", "ausstattung", "ausstattungEgal", "verpflegungEgal", "preisEgal", "maxStrandMeter", "wuensche", "vorgehen"]) {
      if (a[f] == null || (Array.isArray(a[f]) && !a[f].length)) continue;
      if (JSON.stringify(a[f]) === JSON.stringify(p[STAND[f] || f] ?? null) || this.ausChip(kern, f)) continue;
      if (jaWort && frage) {
        if (f === "ziel" || f === "zieleAuswahl") { if (this.zieleAusText(frage.replace(/\?/g, "."), { locker: true }).length) continue; }
        else if (WAHL[f]) { if (vorschlagTraegt(f)) continue; }
        else if (f === "ausstattung" || f === "wuensche") { if (/pool|spa\b|wellness|sauna|hund|haustier|kinder|club|strand|meer|park|fitness|familie|restaurant|ruh|essen|sauber|lage|service|garten|whirlpool/i.test(frage)) continue; }
        else if (!["zieleAus", "kinderAlter"].includes(f)) continue;                        // Ja auf eine Frage des Agenten: das Modell weiss, worauf
      }
      raus(f, "nachricht_ohne_inhalt");
    }
  },

  THEMA_ZU_FELD: { monat: "zeit", naechte: "dauer", personenGesamt: "reisende", erwachsene: "reisende", kinder: "reisende", typ: "art", artEgal: "art", zieleAuswahl: "ziel", zieleAus: "ziel",
    maxPreis: "preis", budgetGesamt: "preis", preisEgal: "preis", verpflegungEgal: "verpflegung", ausstattung: "wuensche", anzahlVorschlaege: "anzahl" },

  // Mehrere Werte als ein Satzteil: "10 Nächte", "2 Erwachsene und 3 Kinder" (null = ausdruecklich leer, zaehlt nicht)
  werteSatz(werte) {
    const AUS = ["flugAbEgal"];
    const teile = Object.entries(werte || {}).filter(([f, w]) => w != null && !AUS.includes(f) && !(/Egal$/.test(f) && !w))
      .map(([f, w]) => this.wertWort(f, w)).filter((x) => x && !/^(true|false|null|undefined|\[object)/.test(x))
      .map((x) => x.replace(/^(Ab|Bis|Mit|Ohne|Ein|Eine|Nur|Im|Nach|Keine|Auch|Der|Die) /, (y) => y.toLowerCase()));
    if (!teile.length) return null;
    return teile.length > 1 ? `${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}` : teile[0];
  },

  // Wie ein Wert in der Rueckfrage heisst
  wertWort(feld, w) {
    switch (feld) {
      case "kinder": return Number(w) === 0 ? "Keine Kinder" : Number(w) === 1 ? "Ein Kind" : `${w} Kinder`;
      case "zielId": return `Nach ${(typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[w]?.name : null) || w}`;
      case "zieleAuswahl": { const n = (Array.isArray(w) ? w : []).map((id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null) || id); return n.length ? `Nach ${n.join(" oder ")}` : ""; }
      case "zielOffen": case "artGenannt": return "";
      case "artEgal": return w ? "Hotel und Ferienwohnung sind dir beide recht" : "";
      case "monate": return (Array.isArray(w) ? w : [w]).map((m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`)).join(" oder ");
      case "jahreszeit": return `Im ${{ fruehling: "Frühling", sommer: "Sommer", herbst: "Herbst", winter: "Winter" }[w] || w}`;
      case "preisEgal": return w ? "Der Preis ist dir egal" : "";
      case "verpflegungEgal": return w ? "Die Verpflegung ist dir egal" : "";
      case "flugStopps": return w === "direkt" ? "Nur Direktflüge" : "Auch mit Umstieg";
      case "flugKoffer": return w ? "Mit Koffer" : "Nur Handgepäck";
      case "anzahlVorschlaege": return `${w} Vorschläge`;
      case "naechte": return `${w} ${Number(w) === 1 ? "Nacht" : "Nächte"}`;
      case "monat": return typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[w - 1] : `Monat ${w}`;
      case "personen": return `${w} ${Number(w) === 1 ? "Person" : "Personen"}`;
      case "erwachsene": return `${w} ${Number(w) === 1 ? "Erwachsener" : "Erwachsene"}`;
      case "flug": return w ? "Mit Flug" : "Ohne Flug";
      case "flugAb": return `Ab ${w}`;
      case "flugKlasse": return { economy: "Economy", premium: "Premium Economy", business: "Business" }[w] || String(w);
      case "verpflegung": return { ohne: "Ohne Verpflegung", fruehstueck: "Frühstück", halb: "Halbpension", voll: "Vollpension", ai: "All Inclusive" }[w] || String(w);
      case "maxPreis": return `Bis ${w} € pro Nacht`;
      case "budgetGesamt": return `Bis ${w} € insgesamt`;
      case "kinderAlter": { const a = Array.isArray(w) ? w : [w]; return a.length === 1 ? `Alter ${a[0]}` : `Alter ${a.slice(0, -1).join(", ")} und ${a[a.length - 1]}`; }
      case "typ": return w === "apartment" ? "Eine Ferienwohnung" : w === "hotel" ? "Ein Hotel" : String(w);
      case "anreise": { const d = String(w).match(/-(\d{2})-(\d{2})$/); return d ? `${+d[2]}. ${typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[+d[1] - 1] : d[1]}` : String(w); }
      default: return String(w);
    }
  },


  /* Die Buchfuehrung einer eigenen Lesung - an einer Stelle.
     ------------------------------------------------------------------
     Zwei Leser schreiben in den Stand: der Leser fuer die Antwort auf die
     gestellte Frage (`antwortSelbstLesen`) und der fuer den eigenen Chip
     (`chipAntwortLesen`). Beide muessen danach dasselbe tun - Herkunft
     vermerken, gegen das Modell sperren, quittieren lassen, Annahme und
     Nichtverstehen aufloesen. Stuende das zweimal da, liefe es
     auseinander; das ist in diesem Projekt schon oft genug passiert. */
  werteUebernehmen(kern, thema, werte, text = "", grund = "antwort_selbst_gelesen") {
    const p = kern.lauf.profil || (kern.lauf.profil = {});
    const gesetzt = [];
    let zielGeklickt = false;
    if (werte && werte._regionVergleich) {
      werte = { ...werte }; delete werte._regionVergleich;
      Werkzeugkasten.regionVergleichStarten(kern, p);
    } else if (kern.lauf.regionVergleich?.gefragt && werte && ("zieleAuswahl" in werte || "zielId" in werte)) {
      // Ein Knopf der Regionsfrage beantwortet sie - und muss in der
      // Sammelfrage nicht noch einmal bestaetigt werden
      kern.lauf.regionVergleich = null;
      zielGeklickt = true;
    }
    for (const f of Object.keys(werte || {})) {
      const w = werte[f];
      /* `null` heisst hier ausdruecklich "dieses Feld raeumen" - gebraucht
         vom Chip "beides", der `typ` loeschen muss, damit `seitenTyp` nicht
         weiter das alte Hotel zeigt. Die Leser in SELBST_LESEN geben nie
         null zurueck (ein null dort heisst "nichts gelesen" und wird eine
         Ebene hoeher abgefangen), ihr Verhalten aendert sich also nicht. */
      if (w === null) {
        if (p[f] === undefined) continue;
        delete p[f];
        gesetzt.push(f);
        continue;
      }
      if (w === undefined || w === "") continue;
      if (JSON.stringify(p[f] == null ? null : p[f]) === JSON.stringify(w)) continue;
      p[f] = w;
      gesetzt.push(f);
    }
    if (!gesetzt.length) return null;
    p.vonPerson = p.vonPerson || {};
    for (const f of gesetzt) { if (p[f] !== undefined) p.vonPerson[f] = true; else delete p.vonPerson[f]; }
    // Mehrere Monate: derselbe Weg wie beim Modell
    if (Array.isArray(werte.monate) && werte.monate.length >= 2) this.monateAnsetzen(kern, p, werte.monate, "kern");
    /* Quittiert wird das wie jede andere Aufnahme, vom Kern: `aufnahmeSatz`
       liest `zuletztGemerkt`. Ohne diesen Eintrag stünde der Wert still
       im Stand, und die Person wüsste nicht, ob er angekommen ist. */
    const dazu = (liste) => [...new Set([...(liste || []), ...gesetzt])];
    kern.lauf.selbstGelesen = dazu(kern.lauf.selbstGelesen);
    kern.lauf.zuletztGemerkt = dazu(kern.lauf.zuletztGemerkt);
    // Eine Annahme und ein Nichtverstehen zu diesem Thema sind hinfällig
    if (thema && kern.lauf.uebersprungen) delete kern.lauf.uebersprungen[thema];
    if (thema && kern.lauf.nichtVerstanden) delete kern.lauf.nichtVerstanden[thema];
    kern.notieren?.(grund, { thema, felder: gesetzt, text: String(text).slice(0, 60) });
    if (zielGeklickt && kern.lauf.sammelBestaetigt && typeof Absicherung !== "undefined") {
      const z = Absicherung.punkte(p, kern.lauf).find((x) => x.feld === "Ziel");
      if (z) { kern.lauf.sammelBestaetigt.Ziel = z.wert; (kern.lauf.herkunft ||= {}).Ziel = "bestaetigt"; }
    }
    kern.standAnzeigen?.();
    kern.sichern?.();
    return { thema, felder: gesetzt };
  },

  /* Der eigene Chip.
     ------------------------------------------------------------------
     Wunsch des Nutzers am 06.10.2026: Das Verstehen soll beim Modell
     bleiben, der Kern soll nur dafuer sorgen, dass Beantwortetes
     beantwortet bleibt. Bei einem Chip ist beides kein Widerspruch - der
     Text stammt vom Kern selbst. Er muss ihn nicht deuten, nur
     wiedererkennen.

     Deshalb vergleicht diese Funktion auf Gleichheit, nicht auf Muster.
     Schreibt jemand frei "nur Hotels bitte", greift sie nicht; dafuer ist
     weiter das Modell da. Gelesen wird nur, was die Frage selbst als
     Wirkung ihres Chips angemeldet hat (`wirkung`).

     Der Anlass: Auf "Ohne Flug, dafür beides" blieb `flug` auf true, weil
     der Kern den Flug nur aus freiem Text liest, wenn im Stand noch
     nichts steht - und hier stand schon etwas. Die Person konnte ihren
     eigenen Chip also nicht durchsetzen. */
  chipAntwortLesen(kern, text) {
    const wirkung = kern?.lauf?.chipWirkung;
    if (!wirkung) return null;
    const t = String(text == null ? "" : text).trim().toLowerCase();
    if (!t) return null;
    const treffer = Object.keys(wirkung).find((c) => c.trim().toLowerCase() === t);
    if (!treffer) return null;
    const felder = Object.fromEntries(Object.entries(wirkung[treffer] || {}).filter(([f]) => !f.startsWith("_")));
    if (Object.keys(felder).length) this.chipMerken(kern, kern.lauf.chipThema || null, felder, null, t);
    return this.werteUebernehmen(kern, kern.lauf.chipThema || null, wirkung[treffer], t, "chip_gelesen");
  },

  /* RANGFOLGE - wer Recht hat, wenn Kern und Modell sich unterscheiden
     (24.11.2026)
     ==================================================================
     Ben: "Das Modell hat in der Regel die richtigen Sachen zurueckgemeldet,
     der Kern hat ihm nicht genug vertraut." Und: "Bei den Chip-Antworten
     muss der Kern immer eine sinnvolle Aktion parat haben." Im Lauf vom
     24.11.2026 war jeder der drei Fehler einer des Kerns: "Duesseldorf"
     ohne Umlaut, [19, 17] und artEgal neben typ.

     1. Der Chip. Er ist der Wortlaut des Kerns selbst - was er bedeutet,
        steht fest, und das Modell aendert daran nichts (chipFest,
        chipVorrang).
     2. Was der Kern in diesem Zug eindeutig gelesen oder gerechnet hat.
        Es kann im selben Zug weder ueberschrieben noch geloescht werden
        (kernWerteSichern).
     3. Das Modell. Sein Wert zaehlt nach der BEDEUTUNG: andere
        Schreibweise, Gross- und Kleinschreibung, Datumsform werden
        angeglichen, nicht verworfen (formAngleichen). Widersprechen sich
        zwei Felder, entscheidet die Nachricht (widerspruchAufloesen).
     4. Unbekanntes faellt weg, loescht aber nie einen gueltigen Wert. */
  CHIP_FELDER: {
    art: ["typ", "artEgal"], flug: ["flug"], flugKlasse: ["flugKlasse"],
    verpflegung: ["verpflegung", "verpflegungEgal"], preis: ["maxPreis", "budgetGesamt", "preisEgal"],
    ziel: ["ziel", "zieleAuswahl", "zieleAus", "richtung", "zielOffen"],
    reisende: ["personenGesamt", "erwachsene", "kinder", "kinderAlter"],
    anzahl: ["anzahlVorschlaege"], ausstattung: ["ausstattung", "ausstattungEgal"],
    vorgehen: ["vorgehen"], weiter: ["weiter"], beratung: ["beratung"], zeit: ["monat", "monate", "jahreszeit", "monatUeberlassen"],
    flugAb: ["flugAb", "flugAbEgal", "flugAbAuswahl"], gewichtung: ["wuensche"],
  },

  /* Was ein fester Fahrplan-Chip bedeutet. `werte` gehen direkt in den
     Stand, `args` laufen wie eine Angabe des Modells durch stand_merken
     (dort haengen Folgen daran, etwa die Regionen zur Richtung). Leere
     werte: Der Chip traegt keinen Wert ("Feste Grenze") - dann darf das
     Modell auch keinen erfinden. null: kein Chip dieses Themas. */
  chipBedeutung(thema, text, p = {}) {
    const t = String(text || "").trim().toLowerCase();
    const T = {
      art: { "hotel": { werte: { typ: "hotel", artGenannt: true, artEgal: false } },
        "ferienwohnung": { werte: { typ: "apartment", artGenannt: true, artEgal: false } },
        "beides zeigen": { werte: { typ: null, artEgal: true, artGenannt: true } } },
      flug: { "mit flug": { werte: { flug: true } }, "nur die unterkunft": { werte: { flug: false } } },
      flugAb: { "ohne flug": { werte: { flug: false } } },
      flugKlasse: { "economy": { werte: { flugKlasse: "economy" } }, "premium economy": { werte: { flugKlasse: "premium" } }, "business": { werte: { flugKlasse: "business" } } },
      verpflegung: { "all inclusive": { werte: { verpflegung: "ai", verpflegungEgal: false } },
        "halbpension": { werte: { verpflegung: "halb", verpflegungEgal: false } },
        "nur frühstück": { werte: { verpflegung: "fruehstueck", verpflegungEgal: false } },
        "egal": { werte: { verpflegung: null, verpflegungEgal: true } } },
      preis: { "offen": { werte: { preisEgal: true, maxPreis: null, budgetGesamt: null } }, "feste grenze": { werte: {} } },
      ziel: { "eher warm": { args: { richtung: "warm" } }, "eher kalt": { args: { richtung: "kalt" } }, "ich habe ein ziel": { werte: {} } },
      reisende: { "keine kinder": { args: { kinder: 0 } }, "1 kind": { args: { kinder: 1 } }, "2 kinder": { args: { kinder: 2 } }, "mehr": { werte: {} } },
      anzahl: { "drei": { werte: { anzahlVorschlaege: 3 } }, "vier": { werte: { anzahlVorschlaege: 4 } }, "sechs": { werte: { anzahlVorschlaege: 6 } } },
      vorgehen: { "ich schaue selbst": { args: { vorgehen: "selbst" } }, "such du für mich raus": { args: { vorgehen: "top3" } },
        "nenn mir drei": { args: { vorgehen: "top3", anzahlVorschlaege: 3 } } },
      weiter: { "filter setzen, ich schaue": { args: { weiter: "schauen" } }, "noch ein paar eckdaten": { args: { weiter: "klaeren" } } },
      beratung: { "noch ein paar eckdaten": { args: { beratung: "klaeren" } }, "erstmal eine auswahl": { args: { beratung: "auswahl" } } },
      ausstattung: { "nein, nichts davon": { args: { ausstattungEgal: true } } },
      zeit: { "such du aus": { args: { monatUeberlassen: true } } },
    };
    const fest = T[thema]?.[t];
    if (fest) return fest;
    if (thema === "reisende" && /^[1-4]$/.test(t) && p.personen == null && p.erwachsene == null) return { args: { personenGesamt: +t } };
    if (thema === "ausstattung" && typeof AMENITY_LABELS !== "undefined") {
      const id = Object.keys(AMENITY_LABELS).find((k) => String(AMENITY_LABELS[k]).toLowerCase() === t);
      if (id) return { args: { ausstattung: [id] } };
    }
    return null;
  },

  chipMerken(kern, thema, werte, args, text) {
    kern.lauf.chipFest = { thema, werte: werte || {}, args: args || {}, text: String(text || "").trim().toLowerCase() };
  },

  // Am Anfang des Zugs: Ist die Nachricht der Chip der gestellten Frage?
  fahrplanChipLesen(kern, thema, text) {
    if (!thema || kern.lauf.chipFest) return null;
    const b = this.chipBedeutung(thema, text, kern.lauf.profil || {});
    if (!b) return null;
    this.chipMerken(kern, thema, b.werte, b.args, text);
    kern.notieren?.("chip_fest", { thema, text: String(text).slice(0, 40) });
    if (b.werte && Object.keys(b.werte).length) return this.werteUebernehmen(kern, thema, b.werte, text, "chip_gelesen");
    return null;
  },

  chipAktiv(kern) {
    const c = kern?.lauf?.chipFest;
    if (!c) return null;
    const du = [...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user");
    return String(du?.content || "").trim().toLowerCase() === c.text ? c : null;
  },
  ausChip(kern, feld) { const c = this.chipAktiv(kern); return !!c && feld in (c.args || {}); },

  // Was der Chip bedeutet, ersetzt alles, was das Modell zu diesem Thema schickt
  chipVorrang(a, kern) {
    const c = this.chipAktiv(kern);
    if (!c) return;
    const weg = new Set([...(this.CHIP_FELDER[c.thema] || []), ...Object.keys(c.werte), ...Object.keys(c.args)]);
    const gestrichen = [];
    for (const f of weg) {
      if (a[f] === undefined) continue;
      const soll = f in c.args ? c.args[f] : c.werte[f];
      if (JSON.stringify(a[f]) !== JSON.stringify(soll)) gestrichen.push(f);
      delete a[f];
    }
    Object.assign(a, JSON.parse(JSON.stringify(c.args)));
    if (Object.keys(c.args).length || Object.keys(c.werte).length) { a.frage_beantwortet = "ja"; a.nachricht_art = "antwort"; }
    if (gestrichen.length) kern.notieren("chip_vor_modell", { thema: c.thema, felder: gestrichen });
  },

  // Zwei Felder, die sich ausschliessen: die Nachricht entscheidet
  widerspruchAufloesen(a, kern) {
    const du = String([...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    const paar = (wert, egal, nennt) => {
      if (a[egal] !== true || a[wert] == null) return;
      const bleibt = nennt(du) ? wert : egal;
      delete a[bleibt === wert ? egal : wert];
      kern.notieren("widerspruch_aufgeloest", { felder: [wert, egal], bleibt });
    };
    paar("typ", "artEgal", (x) => {
      const h = /\bhotels?\b/i.test(x), f = /ferienwohn|ferienhaus|fewo|apartment|appartement/i.test(x);
      return h !== f && !/\b(beide[sn]?|sowohl|egal|auch)\b/i.test(x);
    });
    paar("verpflegung", "verpflegungEgal", (x) => /inclusive|pension|fr(ü|ue)hst|verpfleg|\bai\b|\bhp\b|\bvp\b/i.test(x) && !/egal/i.test(x));
    for (const f of ["maxPreis", "budgetGesamt"]) paar(f, "preisEgal", (x) => /\d/.test(x) && !/egal/i.test(x));
    paar("flugAb", "flugAbEgal", (x) => this.flughaefenIm(x).length === 1 && !/egal|g(ü|ue)nstig|billig/i.test(x));
  },

  /* Die Umlaute in beiden Schreibweisen: verglichen wird ohne sie. */
  glatt(x) {
    return String(x == null ? "" : x).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  },
  flughaefenIm(text) {
    const t = this.glatt(text);
    return (this.ABFLUG_NAMEN || []).filter((n) => new RegExp(`(^|[^a-z])${this.glatt(n)}([^a-z]|$)`).test(t));
  },

  /* Der Wert des Modells zaehlt nach der Bedeutung, nicht nach der
     Schreibweise. Was gar nicht zu erkennen ist, faellt weg - mit Vermerk
     und ohne den Stand anzuruehren. */
  formAngleichen(a, kern) {
    const g = (x) => this.glatt(x).trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    /* Der Wert steht unter dem Namen des Themas (25.11.2026, Modellbank).
       gpt-4.1-mini versteht richtig, schreibt aber "dauer: 14", "preis: 180"
       oder "art: ['apartment']" - Felder, die es nicht gibt. Der Kern
       uebersah sie still, und die Frage kam noch einmal. */
    const eins = (x) => (Array.isArray(x) ? (x.length === 1 ? x[0] : null) : x);
    for (const [fremd, feld] of [["dauer", "naechte"], ["preis", "maxPreis"], ["art", "typ"], ["personen", "personenGesamt"], ["flughafen", "flugAb"], ["abflughafen", "flugAb"], ["zeit", "monat"]]) {
      if (!(fremd in a)) continue;
      const w = eins(a[fremd]); delete a[fremd];
      const zahlFeld = ["naechte", "maxPreis", "personenGesamt", "monat"].includes(feld);
      const n = zahlFeld && feld !== "monat" ? (typeof w === "number" ? w : /^\D*\d+([.,]\d+)?\D*$/.test(String(w ?? "")) ? parseFloat(String(w).match(/\d+([.,]\d+)?/)[0].replace(/\.(?=\d{3}$)/, "").replace(",", ".")) : null) : w;
      if (a[feld] != null || n == null || typeof n === "boolean" || typeof n === "object") continue;
      a[feld] = n; kern.notieren("feld_umbenannt", { von: fremd, nach: feld, wert: n });
    }
    /* `reisende` ist fuer Namen im Ausweis gedacht. "2" oder "meine Frau"
       sind keine Namen, sondern die Antwort auf "Wer reist mit?". */
    if (Array.isArray(a.reisende) && a.reisende.length && a.reisende.every((x) => /^\s*(\d{1,2}|ich|(mein|unser)\w*\s.*|partner\w*|freund\w*|ehe\w+|frau|mann)\s*$/i.test(String(x)))) {
      const zahlen = a.reisende.filter((x) => /^\s*\d+\s*$/.test(String(x))).map(Number);
      const n = zahlen.length === a.reisende.length ? (zahlen.length === 1 ? zahlen[0] : null) : zahlen.length ? null : a.reisende.length;
      kern.notieren("reisende_statt_namen", { wert: a.reisende, gesamt: n });
      delete a.reisende;
      if (n && a.personenGesamt == null && a.erwachsene == null) a.personenGesamt = n;
    }
    for (const f of ["anreise", "von", "bis", "anreiseAb", "anreiseBis"]) if (typeof a[f] === "string" && !/\d/.test(a[f])) { kern.notieren("form_unbekannt", { feld: f, wert: a[f] }); delete a[f]; }
    const melde = (feld, vorher, nachher) => kern.notieren(nachher == null ? "form_unbekannt" : "form_angeglichen", { feld, wert: vorher, ...(nachher == null ? {} : { zu: nachher }) });
    const aus = (feld, finde) => {
      if (a[feld] == null || typeof a[feld] !== "string") return;
      const neu = finde(g(a[feld]));
      if (neu === a[feld]) return;
      melde(feld, a[feld], neu);
      if (neu == null) delete a[feld]; else a[feld] = neu;
    };
    aus("typ", (x) => (/^hotels?$/.test(x) ? "hotel" : /^(apartments?|appartements?|ferienwohnung(en)?|ferienhaus|fewo)$/.test(x) ? "apartment" : null));
    aus("verpflegung", (x) => ({ ohne: "ohne", "ohne verpflegung": "ohne", "selbstversorgung": "ohne", fruehstueck: "fruehstueck", "nur fruehstueck": "fruehstueck", halb: "halb", halbpension: "halb", hp: "halb",
      voll: "voll", vollpension: "voll", vp: "voll", ai: "ai", "all inclusive": "ai", "all inklusive": "ai", allinclusive: "ai" })[x] ?? null);
    aus("flugKlasse", (x) => (/business/.test(x) ? "business" : /premium/.test(x) ? "premium" : /economy|eco/.test(x) ? "economy" : null));
    aus("richtung", (x) => { const k = x.replace(/^(eher|lieber|gern|gerne)\s+/, "");
      return ["warm", "kalt", "strand", "berge", "ski", "norden", "stadt", "wintersonne", "fern"].find((r) => r === k) ?? (/^warm/.test(k) ? "warm" : /^kalt|^kuehl/.test(k) ? "kalt" : a.richtung); });
    if (typeof a.monat === "string" && !/^\d{1,2}$/.test(a.monat.trim())) {
      const i = ["januar", "februar", "maerz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"].indexOf(g(a.monat).replace(/^(im|in)\s+/, ""));
      const e = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].indexOf(g(a.monat));
      const n = i >= 0 ? i + 1 : e >= 0 ? e + 1 : null;
      if (n) { melde("monat", a.monat, n); a.monat = n; }
    }
    // Deutsche Datumsform: "28.03.2027" wurde bisher zum 27. (die letzten zwei Ziffern)
    for (const f of ["anreise", "von", "bis", "anreiseAb", "anreiseBis"]) {
      const m = typeof a[f] === "string" && a[f].trim().match(/^(\d{1,2})\.\s*(\d{1,2})\.?\s*(\d{4}|\d{2})?$/);
      if (!m) continue;
      const tag = +m[1], mon = +m[2];
      if (tag < 1 || tag > 31 || mon < 1 || mon > 12) { melde(f, a[f], null); delete a[f]; continue; }
      const heute = new Date();
      let jahr = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : heute.getFullYear();
      if (!m[3] && new Date(jahr, mon - 1, tag) < heute) jahr++;
      const neu = `${jahr}-${String(mon).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
      melde(f, a[f], neu); a[f] = neu;
    }
    if (Array.isArray(a.kinderAlter)) a.kinderAlter = a.kinderAlter.map((x) => (typeof x === "string" && /^\s*\d{1,2}\b/.test(x) ? parseInt(x, 10) : x));
    // Ziele: "new_york", "New York", "NYC", "Südtirol"
    const zielNorm = (z) => {
      if (typeof z !== "string" || typeof ZIEL_NACH_ID === "undefined" || ZIEL_NACH_ID[z]) return z;
      const k = g(z).replace(/\s+/g, "");
      return { nyc: "newyork", malle: "mallorca", capetown: "kapstadt", lisbon: "lissabon", vienna: "wien" }[k] || (ZIEL_NACH_ID[k] ? k : z);
    };
    if (typeof a.ziel === "string") a.ziel = zielNorm(a.ziel);
    /* Ein Ziel, das es im Katalog nicht gibt ("Bali"), fiel still weg
       (29.11.2026). Jetzt sagt der Agent, dass Voyara es nicht hat, und
       nennt, was es gibt. Laender und Gebiete ("Spanien", "Asien") loest
       der Kern spaeter selbst auf; die bleiben stehen. */
    if (typeof a.ziel === "string" && a.ziel.trim() && typeof ZIEL_NACH_ID !== "undefined" && !ZIEL_NACH_ID[a.ziel]) {
      const wort = g(a.ziel).toLowerCase();
      const gebiet = (Werkzeugkasten.GEBIETE || []).some((x) => (x.woerter || []).includes(wort));
      const imText = typeof Werkzeugkasten.zieleAusText === "function" && Werkzeugkasten.zieleAusText(String([...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || ""), { locker: true }).length;
      if (!gebiet && !imText) {
        const namen = (typeof ZIELE !== "undefined" ? ZIELE : []).map((z) => z.name);
        this.grenzeSagen(kern, "ziel", `${a.ziel.charAt(0).toUpperCase() + a.ziel.slice(1)} gibt es auf Voyara leider nicht. Unterkünfte gibt es in diesen ${namen.length} Regionen: ${namen.slice(0, -1).join(", ")} und ${namen[namen.length - 1]}.`);
        kern.notieren("ziel_nicht_im_katalog", { wert: a.ziel });
        delete a.ziel;
      }
    }
    for (const f of ["zieleAuswahl", "zieleAus"]) if (Array.isArray(a[f])) a[f] = a[f].map(zielNorm);
    // Flughafen: immer der Name, wie ihn die Seite fuehrt
    if (typeof Flug !== "undefined") {
      const name = (x) => { const c = Flug.code(x); return c ? (Flug.flughaefen().find((h) => h.code === c)?.name || x) : null; };
      if (typeof a.flugAb === "string" && a.flugAb.trim()) {
        const liste = [...new Set(a.flugAb.split(/\s*(?:,|\/|\boder\b|\bund\b)\s*/i).map(name).filter(Boolean))];
        const neu = liste.length ? liste.join(", ") : null;
        if (neu !== a.flugAb) {
          melde("flugAb", a.flugAb, neu);
          // Ein Flughafen, den es nicht gibt ("ab Bremen"): sagen statt still verwerfen (29.11.2026)
          if (!neu) this.grenzeSagen(kern, "flugAb", `Ab ${a.flugAb} gibt es auf Voyara leider keine Flüge. Abfliegen kannst du ab ${this.ABFLUG_NAMEN.slice(0, -1).join(", ")} oder ${this.ABFLUG_NAMEN[this.ABFLUG_NAMEN.length - 1]}.`);
          if (neu) a.flugAb = neu; else delete a.flugAb;
        }
      }
      if (Array.isArray(a.flugAbAuswahl)) a.flugAbAuswahl = [...new Set(a.flugAbAuswahl.map((x) => name(x) || x))];
    }
  },

  // Was der Kern in diesem Zug selbst gelesen hat, geht im selben Zug nicht verloren
  /* Kern und Modell lesen verschieden: fragen, nie still entscheiden
     (27.11.2026, Leser-Test). Was der Kern selbst sicher las ("2-3 Wochen"
     -> 21, "12 und 3 Monate" -> 3 Jahre), schlug bisher den anderen Wert
     des Modells ohne ein Wort. Jetzt gilt keiner von beiden; die Person
     waehlt ("Kurz zur Sicherheit: 14 Nächte oder 21 Nächte?"). */
  /* VERNEINUNG und KORREKTUR (27.11.2026, Ben: in den Bereichen, in denen
     das Modell schwach ist, prueft der Kern den Text - und fragt nur nach,
     wenn es nicht zusammenpasst). Der Kern entscheidet hier nie selbst:
     Er verwirft einen verneinten Wert oder legt eine Rueckfrage vor. */
  VERNEIN_VOR: /\b(nicht|kein|keine|keinen|keinesfalls|ohne|au(ß|ss)er|statt|anstatt|ungern|blo(ß|ss) nicht)\b/i,
  VERNEIN_NACH: /^\s*(\w+\s+){0,3}?(nicht|auf keinen fall|bitte nicht|lieber nicht|eher nicht|geht nicht|passt nicht|ist (zu|mir zu) \w+)\b/i,
  // Steht das Wort (re) in der Nachricht nur verneint? "kein All Inclusive", "Halbpension lieber nicht", "Kreta statt Mallorca"
  wortVerneint(text, re) {
    const t = String(text || "");
    const teile = t.split(/[,.;!?]|\b(?:aber|sondern|dafür|dafuer)\b/i);
    let gesehen = false, frei = false;
    for (const teil of teile) {
      const m = teil && teil.match(re);
      if (!m) continue;
      gesehen = true;
      const vor = teil.slice(0, m.index), nach = teil.slice(m.index + m[0].length);
      if (this.VERNEIN_VOR.test(vor) || this.VERNEIN_NACH.test(nach)) continue;
      frei = true;
    }
    return gesehen && !frei;
  },
  verneinungPruefen(a, kern) {
    const l = kern.lauf, p = l.profil || {};
    if (l.chipFest) return;
    const text = String([...(l.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    if (!text) return;
    const name = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null);
    const esc = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Ziel: "bloss nicht nach Mallorca" -> das Modell setzt Mallorca. Die Person entscheidet.
    for (const k of ["ziel", "zielId"]) {
      const id = typeof a[k] === "string" ? a[k] : null;
      if (!id || !name(id)) continue;
      if (this.wortVerneint(text, new RegExp(`(^|[^a-zäöüß])${esc(name(id))}([^a-zäöüß]|$)`, "i"))) {
        if (!(l.zielKonflikt && l.zielKonflikt.zug === l.zugSeit)) l.zielKonflikt = { id, zug: l.zugSeit };
        kern.notieren("verneint_verworfen", { feld: k, wert: id });
        delete a[k];
      }
    }
    /* Ziel: Die Nachricht nennt genau eine andere Region, die des Modells gar
       nicht ("nach Kreta" -> Mallorca). Dann entscheidet die Person. */
    {
      const id = typeof a.ziel === "string" ? a.ziel : null;
      if (id && name(id) && typeof Kern !== "undefined" && Kern.regionenIm && !(l.leseKonflikt && l.leseKonflikt.zug === l.zugSeit)) {
        const genannt = Kern.regionenIm(text.toLowerCase());
        if (genannt.length === 1 && genannt[0] !== id && name(genannt[0]) && !genannt.includes(id)) {
          l.leseKonflikt = { feld: "zielId", thema: "ziel", kern: genannt[0], modell: id, zug: l.zugSeit };
          kern.notieren("kern_gegen_modell", { feld: "ziel", kern: genannt[0], modell: id });
          delete a.ziel;
        }
      }
    }
    // Flug: "wir fliegen nicht", "ohne Flug", "mit dem Auto" -> das Modell setzt flug true
    if (a.flug === true) {
      const neinFlug = /ohne flug|kein(en)? flug|nicht (fliegen|mit dem flug)|fliegen (wir |ich )?nicht|mit dem auto|mit der bahn|mit dem zug|fahren (wir|ich) (selbst|mit)/i.test(text)
        && !/mit flug|flug (dazu|bitte)|doch fliegen|wollen fliegen/i.test(text);
      if (neinFlug) {
        if (!(l.leseKonflikt && l.leseKonflikt.zug === l.zugSeit)) l.leseKonflikt = { feld: "flug", thema: "flug", kern: false, modell: true, zug: l.zugSeit };
        kern.notieren("verneint_verworfen", { feld: "flug", wert: true });
        delete a.flug;
      }
    }
    // Woerter mit festen Namen: verneint genannt -> der Wert gilt nicht, das Thema bleibt offen
    const WORT = { verpflegung: this.NETZ_WORT.verpflegung, typ: this.NETZ_WORT.typ, flugKlasse: this.NETZ_WORT.flugKlasse };
    for (const [f, tab] of Object.entries(WORT)) {
      const w = a[f];
      if (w == null || (f === "verpflegung" && w === "ohne")) continue;
      const re = tab[String(w)];
      if (re && this.wortVerneint(text, re)) { kern.notieren("verneint_verworfen", { feld: f, wert: w }); delete a[f]; }
    }
    if (a.monat != null && typeof MONATSNAMEN !== "undefined") {
      const re = new RegExp(`(^|[^a-zäöüß])${MONATSNAMEN[a.monat - 1]}`, "i");
      if (this.wortVerneint(text, re)) { kern.notieren("verneint_verworfen", { feld: "monat", wert: a.monat }); delete a.monat; }
    }
  },
  KORREKTUR_WORT: /\b(doch|lieber|stattdessen|statt|anstatt|nicht mehr|umstellen|(ä|ae)ndern|mach\w* (daraus|draus)|korrigier\w*|jetzt (doch )?nur)\b/i,
  korrekturPruefen(a, kern) {
    const l = kern.lauf, p = l.profil || {};
    if (l.chipFest) return;
    if ((l.kandidatFrage && l.kandidatFrage.zug === l.zugSeit) || (l.leseKonflikt && l.leseKonflikt.zug === l.zugSeit)) return;
    const text = String([...(l.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    if (!text || !this.KORREKTUR_WORT.test(text) || /\?\s*$/.test(text)) return;
    const geliefert = (fs) => fs.some((f) => a[f] != null && a[f] !== "");
    const BEREICHE = [["dauer", ["naechte"]], ["zeit", ["monat"]], ["reisende", ["erwachsene", "kinder", "personen", "personenGesamt"]],
      ["preis", ["maxPreis", "budgetGesamt"]], ["verpflegung", ["verpflegung"]], ["flug", ["flug"]], ["flugAb", ["flugAb"]]];
    for (const [thema, felder] of BEREICHE) {
      if (geliefert(felder)) continue;                                  // das Modell hat dazu etwas gemeldet
      if (!felder.some((f) => p[f] != null)) continue;                  // nur Korrekturen bestehender Werte
      let w = null;
      try { w = this.SELBST_LESEN[thema](this.zusageTeil(text, thema).toLowerCase(), thema === "flugAb" ? { flug: p.flug } : {}, this); } catch { w = null; }
      if (!w) continue;
      const neu = Object.fromEntries(Object.entries(w).filter(([f, v]) => felder.includes(f) && JSON.stringify(p[f] ?? null) !== JSON.stringify(v)));
      if (!Object.keys(neu).length) continue;
      // Eine neue Gesamtzahl macht die alte Aufteilung ungueltig
      if (thema === "reisende" && neu.personen != null && neu.erwachsene == null) {
        if (/ohne kinder|keine kinder/i.test(text)) { neu.erwachsene = neu.personen; neu.kinder = 0; delete neu.personen; }
        else if ((p.erwachsene ?? 0) + (p.kinder ?? 0) !== neu.personen) Object.assign(neu, { erwachsene: null, kinder: null });
      }
      if (thema === "reisende" && neu.kinder === 0) neu.kinderAlter = null;
      Werkzeugkasten.kandidatMerken(kern, thema, neu);
      kern.notieren("korrektur_rueckfrage", { thema, werte: neu });
      return;
    }
    // Ziel: "lieber Kreta statt Mallorca" - genannt, nicht verneint, nicht schon das Ziel
    if (!geliefert(["ziel", "zielId", "zieleAuswahl"]) && typeof Kern !== "undefined" && Kern.regionenIm) {
      const name = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null);
      const esc = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const ids = Kern.regionenIm(text.toLowerCase()).filter((id) => name(id) && id !== p.zielId
        && !this.wortVerneint(text, new RegExp(`(^|[^a-zäöüß])${esc(name(id))}([^a-zäöüß]|$)`, "i")));
      if (ids.length === 1 && p.zielId) {
        Werkzeugkasten.kandidatMerken(kern, "ziel", { zielId: ids[0], zielOffen: false, zieleAuswahl: [] });
        kern.notieren("korrektur_rueckfrage", { thema: "ziel", ziel: ids[0] });
      }
    }
  },

  /* Eine Gruppe ohne Zahl (28.11.2026, Ben): "ich und meine Jungs" kann 3,
     6 oder 7 Leute heissen, und "Jungs" koennen Erwachsene sein. Jede Zahl,
     die das Modell daraus macht, ist geraten. Sie gilt nicht; der Fahrplan
     fragt, wie viele es insgesamt sind. Mit Zahl ("ich und meine 3 Jungs",
     "wir sind 6") bleibt es beim Modell. */
  GRUPPE_WORT: /\b(meine[nm]?|unsere[nm]?|die|den|mit)\s+(jungs|m(ä|ae)dels|freunde[n]?|freundinnen|kumpels|leute[n]?|clique|truppe|crew|kollegen|kolleginnen|gang|bande|verwandten|sippe)\b/i,
  gruppeOhneZahl(a, kern) {
    const l = kern.lauf, p = l.profil || {};
    if (l.chipFest || p.personen != null || p.erwachsene != null) return;
    const text = String([...(l.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    if (!this.GRUPPE_WORT.test(text) || this.ZAHLWORT_RE.test(text.replace(/\b(ein|eine|einen|einer)\b/gi, ""))) return;
    const weg = ["personenGesamt", "erwachsene", "kinder"].filter((f) => a[f] != null);
    if (!weg.length) return;
    kern.notieren("reisende_verworfen", { felder: weg, grund: "gruppe_ohne_zahl" });
    for (const f of weg) delete a[f];
    if (Array.isArray(a.kinderAlter) && !a.kinderAlter.length) delete a.kinderAlter;
  },

  /* Hoechstens 8 Reisende (28.11.2026, Ben): mehr bildet der Katalog nicht
     vernuenftig ab. Der Agent sagt es und fragt neu, statt mit einer Zahl zu
     suchen, fuer die es keine Unterkunft gibt. */
  /* WAS DIE SEITE KANN - an einer Stelle (29.11.2026, Ben: "der Agent muss
     wissen, was er nicht kann, und das bewusst ausgeben"). Liegt ein Wert
     ausserhalb, versucht der Agent es nicht, sondern sagt es. Dieselben
     Zahlen stehen in der Suchmaske und in der Filterspalte; der Grenztest
     (agent/grenzen-test.cjs) prueft beides gegeneinander. */
  SEITE: {
    naechteMax: 42,                    // Dauer: 1 bis 42 Naechte (flexibel und mit festen Daten)
    anzahl: [2, 6],                    // Vorschlaege
    strandStufen: [0.2, 1, 5],         // km: direkt am Strand, bis 1 km, bis 5 km
    bewertungStufen: null,             // seit 02.12.2026 Regler: jede Note mit einer Nachkommastelle
    kinderAlterMax: 17,
    zimmerMax: 4, jeZimmerMax: 6,
  },
  // Ein Satz, den der Kern im naechsten Zug sicher sagt (ueber die Annahme-Saetze)
  grenzeSagen(kern, thema, text) {
    (kern.lauf.annahmeOffen ||= []).push({ thema, eigenesTun: true, felder: {}, text });
    kern.notieren("grenze_gesagt", { thema, text: text.slice(0, 120) });
  },

  /* Vorher fragen, was auf der Seite schon ausgewaehlt ist (04.12.2026)
     ------------------------------------------------------------------
     Ben: "Der Bot soll sagen, bevor er startet, was der Nutzer schon
     ausgewaehlt hat und ob er das beibehalten soll." Vorher nahm der Agent
     solche Haken still ab (filterSetzen gleicht Soll und Ist ab) - oder,
     wo die Spalte sie nicht zeigte, wirkten sie unsichtbar weiter.

     Gefragt wird, was auf der Seite steht, aber weder aus dem Gespraech
     kommt noch vom Agenten selbst gesetzt wurde. Sterne, Unterkunftsart und
     Verpflegung nur, wenn der Agent im Reiter Hotels sucht - sonst gelten
     sie nicht. Jede Auswahl wird einmal entschieden; aendert die Person
     spaeter wieder etwas, kommt die Frage fuer das Neue noch einmal. */
  seitenAuswahlWunsch(p) {
    const f = this.filterWerte(p), w = new Set();
    for (const k of p.kategorien || []) w.add(`kategorie=${k}`);
    for (const s of f.sterne || []) w.add(`sterne=${s}`);
    for (const a of f.ausstattung || []) w.add(`ausstattung=${a}`);
    for (const v of f.verpflegung || []) w.add(`verpflegung=${v}`);
    if (f.mindestbewertung) w.add(`bewertung=${Number(f.mindestbewertung)}`);
    if (f.maxStrand != null) w.add(`strand=${Number(f.maxStrand)}`);
    if (f.wlanInklusive) w.add("wlan=true");
    return w;
  },
  seitenAuswahlFremd(p, lauf) {
    if (typeof Werkzeuge === "undefined" || typeof Werkzeuge.seitenAuswahl !== "function") return [];
    const wunsch = this.seitenAuswahlWunsch(p);
    const eigen = new Set(lauf.agentAuswahl || []), entschieden = new Set(lauf.seitenAuswahlEntschieden || []);
    const hotel = this.seitenTyp(p) === "hotel";
    return Werkzeuge.seitenAuswahl().filter((x) => {
      if (["kategorie", "sterne", "verpflegung"].includes(x.art) && !hotel) return false;
      if (x.art === "gesamt" && p.budgetGesamt) return false;
      return !wunsch.has(x.schluessel) && !eigen.has(x.schluessel) && !entschieden.has(x.schluessel);
    });
  },
  seitenAuswahlHalt(kern, p) {
    const l = kern?.lauf;
    if (!l || typeof AgentPanel === "undefined") return null;
    const fremd = this.seitenAuswahlFremd(p, l);
    if (!fremd.length) return null;
    const und = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} und ${xs[xs.length - 1]}` : xs[0]);
    /* Zweimal gefragt und keine klare Antwort: nicht ein drittes Mal,
       sondern offen sagen, dass es fuer die Suche herausgenommen wird. */
    if ((l.seitenAuswahlGefragt || 0) >= 2) {
      l.seitenAuswahlEntschieden = [...(l.seitenAuswahlEntschieden || []), ...fremd.map((x) => x.schluessel)];
      this.grenzeSagen(kern, "seitenauswahl", `${und(fremd.map((x) => x.label))} nehme ich für die Suche heraus, weil es nicht aus unserem Gespräch kommt. Sag Bescheid, wenn es doch dabei sein soll.`);
      kern.notieren("seitenauswahl_entfernt", { ohneAntwort: true, was: fremd.map((x) => x.schluessel) });
      return null;
    }
    l.seitenAuswahlGefragt = (l.seitenAuswahlGefragt || 0) + 1;
    l.seitenAuswahlOffen = { fremd, zug: l.zugSeit || null };
    const satz = `Bevor ich suche: Auf der Seite ${fremd.length === 1 ? "ist" : "sind"} schon ${und(fremd.map((x) => x.label))} ausgewählt. Soll ich das für die Suche beibehalten oder herausnehmen?`;
    kern.sagen(satz);
    kern.gespraechPush({ role: "assistant", content: satz });
    l.chips = ["Ja, beibehalten", "Nein, herausnehmen"];
    l.chipWirkung = null; l.chipThema = null;
    AgentPanel.setSuggestions?.(l.chips);
    l.vorgehenFuer = null;
    l.kernWartet = true;
    kern.notieren("seitenauswahl_gefragt", { was: fremd.map((x) => x.schluessel), mal: l.seitenAuswahlGefragt });
    kern.sichern?.();
    return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf die Antwort zu den schon ausgewaehlten Filtern",
      hinweis: "Der Chat hat die Person gefragt, ob die auf der Seite schon ausgewaehlten Filter bleiben sollen. Ruf KEIN Werkzeug und schreib nichts dazu." } };
  },
  /* Die Antwort darauf - am Anfang des naechsten Zugs, vor dem Modell.
     Nur ein klares Ja oder Nein entscheidet; alles andere laesst die Frage
     offen, und sie kommt bei der naechsten Suche noch einmal. */
  seitenAuswahlLesen(kern, t) {
    const l = kern?.lauf, o = l?.seitenAuswahlOffen;
    if (!o) return false;
    l.seitenAuswahlOffen = null;
    const roh = String(t || "").trim().toLowerCase();
    const nein = /^(nein|ne|nee|nö|noe|nicht)\b|herausnehmen|raus(nehmen)?\b|entfern|weg(nehmen| damit)?\b|l(ö|oe)sch|ohne\b/.test(roh);
    const ja = !nein && /^(ja|jap|jo|jep|ok|okay|gern|gerne|passt|genau|klar|bitte)\b|beibehalt|behalt|bleib|lass(en)?\b|so lassen/.test(roh);
    if (!ja && !nein) { kern.notieren("seitenauswahl_unklar", { text: roh.slice(0, 80) }); return false; }
    l.seitenAuswahlEntschieden = [...(l.seitenAuswahlEntschieden || []), ...o.fremd.map((x) => x.schluessel)];
    l.seitenAuswahlGerade = { ja, labels: o.fremd.map((x) => x.label), nachricht: String(t || "") };
    if (ja) {
      const p = l.profil || (l.profil = {}), vp = (p.vonPerson ||= {});
      for (const x of o.fremd) {
        if (x.art === "kategorie") { p.kategorien = [...new Set([...(p.kategorien || []), x.wert])]; vp.kategorien = true; }
        else if (x.art === "sterne") { p.sterneGenau = [...new Set([...(p.sterneGenau || []), Number(x.wert)])].sort((a, b) => b - a); vp.sterneGenau = true; }
        else if (x.art === "ausstattung") { p.ausstattung = [...new Set([...(p.ausstattung || []), x.wert])]; vp.ausstattung = true; }
        else if (x.art === "verpflegung") { p.verpflegung = x.wert; p.verpflegungEgal = false; vp.verpflegung = true; }
        else if (x.art === "bewertung") { p.mindestbewertung = x.wert; vp.mindestbewertung = true; }
        else if (x.art === "strand") { p.maxStrand = x.wert; vp.maxStrand = true; }
        else if (x.art === "wlan") { p.wlanInklusive = true; vp.wlanInklusive = true; }
        else if (x.art === "gesamt") { p.budgetGesamt = x.wert; p.preisEgal = false; vp.budgetGesamt = true; }
      }
    }
    l.gesuchtMit = null; l.gefiltertMit = null; l.vorgehenFuer = null;
    kern.notieren(ja ? "seitenauswahl_behalten" : "seitenauswahl_entfernt", { was: o.fremd.map((x) => x.schluessel) });
    kern.standAnzeigen?.();
    kern.sichern?.();
    return true;
  },

  MAX_REISENDE: 8,          // Ferienwohnungen (die groessten haben 8 Plaetze)
  MAX_REISENDE_HOTEL: 24,   // Hotels: 4 Zimmer zu je 6 in der Suchmaske (29.11.2026)
  gruppeBegrenzen(kern) {
    const l = kern.lauf, p = l.profil || {};
    const n = p.erwachsene != null ? (p.erwachsene || 0) + (p.kinder || 0) : (p.personen || 0);
    if (n <= this.MAX_REISENDE) return;
    /* 9 bis 24: nur Hotels. Steht die Art schon auf Hotel, ist alles gut;
       sonst fragt der Agent, ob er nur Hotels suchen soll. */
    if (n <= this.MAX_REISENDE_HOTEL) {
      if (p.typ === "hotel" && !p.artEgal) return;
      l.nurHotelsFrage = { zahl: n, zug: l.zugSeit };
      kern.notieren("gruppe_nur_hotels", { zahl: n });
      return;
    }
    l.gruppeZuGross = { zahl: n, zug: l.zugSeit };
    for (const f of ["personen", "erwachsene", "kinder", "kinderAlter"]) { delete p[f]; if (p.vonPerson) delete p.vonPerson[f]; }
    if (l.besprochen) l.besprochen.reisende = false;
    kern.notieren("gruppe_zu_gross", { zahl: n, max: this.MAX_REISENDE });
  },

  KERN_GEGEN_MODELL: { naechte: "dauer", monat: "zeit", erwachsene: "reisende", kinder: "reisende", maxPreis: "preis", budgetGesamt: "preis", verpflegung: "verpflegung", flugAb: "flugAb", anreise: "anreise", kinderAlter: "kinderAlter" },
  kernGegenModell(a, kern) {
    const l = kern.lauf, p = l.profil || {};
    if (l.chipFest || l.leseKonflikt?.zug === l.zugSeit) return;
    for (const f of l.selbstGelesen || []) {
      const thema = this.KERN_GEGEN_MODELL[f];
      if (!thema || a[f] == null || p[f] == null) continue;
      const gleich = f === "anreise" ? String(a[f]).slice(5) === String(p[f]).slice(5)
        : f === "flugAb" ? String(a[f]).toLowerCase() === String(p[f]).toLowerCase()
        : f === "kinderAlter" ? JSON.stringify([...(a[f] || [])].map(Number).sort((x, y) => x - y)) === JSON.stringify([...(p[f] || [])].map(Number).sort((x, y) => x - y))
        : JSON.stringify(a[f]) === JSON.stringify(p[f]);
      if (gleich) continue;
      l.leseKonflikt = { feld: f, thema, kern: p[f], modell: a[f], zug: l.zugSeit };
      kern.notieren("kern_gegen_modell", { feld: f, kern: p[f], modell: a[f] });
      delete a[f]; delete p[f];
      if (p.vonPerson) delete p.vonPerson[f];
      l.selbstGelesen = (l.selbstGelesen || []).filter((x) => x !== f);
      (l.besprochen || {})[thema] = false;
      break;
    }
  },

  kernWerteMerken(kern) {
    const p = kern.lauf.profil || {};
    const werte = {};
    for (const f of kern.lauf.selbstGelesen || []) if (p[f] != null) werte[f] = JSON.parse(JSON.stringify(p[f]));
    return werte;
  },
  kernWerteSichern(kern, gemerkt) {
    const p = kern.lauf.profil || {};
    const c = this.chipAktiv(kern);
    const zurueck = [];
    for (const [f, w] of Object.entries(c?.werte || {})) {
      if (w === null) { if (p[f] != null) { delete p[f]; zurueck.push(f); } }
      else if (JSON.stringify(p[f] ?? null) !== JSON.stringify(w)) { p[f] = w; zurueck.push(f); }
    }
    for (const [f, w] of Object.entries(gemerkt || {})) {
      if (p[f] != null || (c && f in c.werte)) continue;
      p[f] = w; zurueck.push(f);
    }
    if (zurueck.length) kern.notieren("kern_wert_geschuetzt", { felder: zurueck });
  },

  /* Eine Quittung des Modells - an einer Stelle, damit die Pruefung
     dieselbe Liste sieht wie der Kern.
     ------------------------------------------------------------------
     Am 02.10.2026 stand "Ich merke mir 9 Nächte." im Chat, obwohl im
     Stand nichts lag. Der Riegel dagegen war längst eingebaut, nur
     kannte er "merke ich mir" und nicht "ich merke mir" - dieselbe
     Zusage in der anderen Wortstellung. Deshalb jetzt beide Richtungen
     und die üblichen Verwandten dazu. */
  /* Saetze trennen, ohne an Ordnungszahlen zu zerbrechen (25.10.2026)
     ------------------------------------------------------------------
     Gemeldet an diesem Tag, in Arm B: Im Chat stand

       "August anreisen wollt. Wie lange soll die Reise werden?"

     Der Anfang fehlte. Das Modell hatte geschrieben "Verstanden, dass ihr
     am 8. August anreisen wollt. Wie lange soll die Reise werden?" - und
     `Werkzeugkasten.saetze(text)` trennt nach JEDEM Punkt mit Leerzeichen
     dahinter, also mitten im Datum: "Verstanden, dass ihr am 8." und
     "August anreisen wollt." Die Regel, die einen reinen
     Bestaetigungssatz entfernt, strich daraufhin den ersten Teil - und
     damit den halben Satz.

     Seit der Agent nach dem genauen Anreisetag fragt (01.10.2026), stehen
     Ordnungszahlen staendig in seinen Saetzen. Der Fehler war also kein
     Einzelfall, sondern wartete an achtzehn Stellen im Code, die alle
     denselben Ausdruck benutzten.

     Deshalb EINE Funktion fuer alle. Sie trennt wie vorher und klebt
     danach wieder zusammen, was kein Satzende war: ein Teil, der auf eine
     ein- oder zweistellige Zahl mit Punkt endet, und die gebraeuchlichen
     Abkuerzungen.

     Bewusst in Kauf genommen: Ein Satz, der wirklich auf einer blanken
     Zahl endet ("Es bleiben 9."), wird mit dem naechsten verschmolzen.
     Das ist die harmlosere Richtung - ein zu langer erster Satz fuehrt
     dazu, dass eine Streichregel NICHT greift, ein zu kurzer dazu, dass
     sie zu viel greift. Preise schreibt der Agent ohnehin mit Einheit. */
  ABKUERZUNG: /(?:^|\s)(?:z|ca|bzw|bspw|evtl|inkl|exkl|ggf|Nr|Abs|Mio|Mrd|Std|usw|etc)\.$/i,

  saetze(text) {
    const roh = String(text == null ? "" : text).split(/(?<=[.!?])\s+/);
    const raus = [];
    for (const teil of roh) {
      const vorher = raus.length ? raus[raus.length - 1] : null;
      const weiter = vorher !== null
        && (/\b\d{1,2}\.$/.test(vorher)
          || this.ABKUERZUNG.test(vorher)
          // "der 7. Okt. oder der 15. Okt." - ein Monatskuerzel nach einer Tageszahl (22.11.2026)
          || /\b\d{1,2}\.\s*(jan|feb|mär|maer|apr|jun|jul|aug|sep|sept|okt|nov|dez)\.$/i.test(vorher)
          // Ein einzelner Grossbuchstabe mit Punkt ist nie ein Satzende -
          // er ist die zweite Haelfte von "z. B." oder eine Initiale.
          || /(?:^|\s)[A-ZÄÖÜ]\.$/.test(vorher));
      if (weiter) raus[raus.length - 1] = `${vorher} ${teil}`;
      else raus.push(teil);
    }
    return raus;
  },

  QUITTUNG: /\b(?:merke?|merk) ich mir\b|\bich (?:merke?|merk) (?:mir|es|das)\b|\bnotiere ich\b|\bich notiere\b|\bhabe ich (?:mir )?(?:gemerkt|notiert)\b|\bnehme ich (?:so )?auf\b|\b(?:ist|sind|hab ich|habe ich) (?:schon )?(?:notiert|gemerkt|vermerkt|aufgenommen)\b|\bhalte ich fest\b|\bich halte\b[^.!?]*\bfest\b|\bspeichere ich\b|\bich speichere\b|\btrage ich\b[^.!?]*\bein\b|\bich trage\b[^.!?]*\bein\b|\bvermerke ich\b|\bich vermerke\b|\bich hab(?:e)? (?:mir )?(?:das |es )?(?:schon |jetzt |mal )?(?:notiert|gemerkt|vermerkt|aufgenommen|festgehalten)\b/i,

  /* Hat das Modell selbst gesagt, worum es geht?
     ------------------------------------------------------------------
     Die Gegenprobe zur Rueckfrage "das habe ich nicht verstanden".
     Steht im Satz des Modells ein Wert des offenen Themas ("Dezember
     ist eine gute Zeit"), dann ist angekommen, was die Person gesagt
     hat - der Kern hat es nur nicht aufgenommen. Sich dann zu
     entschuldigen waere das Gegenteil von dem, was die Nachricht zeigt.

     Geprueft wird gegen denselben geschlossenen Wortschatz, aus dem
     auch die Tippfehler-Vermutung schoepft. Themen ohne Wortschatz
     (Dauer, Preis, Wuensche) liefern hier nichts; fuer die traegt das
     andere Zeichen, dass naemlich im Zug etwas verworfen wurde. */
  themaWortImText(thema, text) {
    const regel = this.TIPPFEHLER[thema];
    if (!regel || !text) return null;
    const flach = (x) => String(x || "").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-z]/g, "");
    const stuecke = new Set(String(text).split(/[^A-Za-zÄÖÜäöüß]+/).map(flach).filter(Boolean));
    for (const e of regel.liste()) {
      for (const w of e.woerter || []) {
        const f = flach(w);
        if (f.length >= 4 && stuecke.has(f)) return e.label;
      }
    }
    return null;
  },

  /* Unsicher ist nicht dasselbe wie unverstanden.
     ------------------------------------------------------------------
     Wunsch des Nutzers am 01.10.2026: "Wenn der Kern bzw. das Modell
     sich unsicher sind, dann kann es schon sein, dass man am besten mal
     nachfragt: Meinst du Dezember? Aber wenn es offensichtlich ist,
     dann natuerlich nicht."

     Damit sind es drei Faelle statt zwei:

       1. Eindeutig ("im Dezember", "in zwei Monaten"). Der Kern nimmt es
          auf und sagt, was er sich gemerkt hat. Keine Frage.
       2. Unsicher: Es stand etwas ueber die Zeit im Satz, aber kein
          Monat, und das Modell hat einen vorgeschlagen, den der Kern
          nicht annehmen durfte ("so gegen Ende des Jahres" -> Dezember).
          Dann fragt er nach, mit dem Wert. Aufgenommen wird nichts, bis
          die Person ja sagt.
       3. Gar nichts angekommen. Dann die Entschuldigung, wie bisher.

     Warum nur die Zeit und nicht alle Themen: Die anderen Aufnahmeregeln
     fragen bereits breit ("steht ueberhaupt eine Zahl im Satz?"). Wird
     dort etwas verworfen, hat die Person zu dem Thema nichts gesagt -
     eine Nachfrage waere dann keine Rueckversicherung, sondern ein
     Vorschlag des Agenten. Beim Ziel waere das sogar schaedlich: Welche
     Region gebucht wird, soll von der Person kommen, sonst misst die
     Erhebung den Agenten statt des Menschen. Die Monatsregel ist die
     einzige, die enger ist als ihr Thema - sie verlangt einen
     Monatsnamen, und ueber Zeit kann man ohne Monatsnamen sprechen.
     Genau in diese Luecke faellt die Nachfrage. */
  ZEITBEZUG: /\d|monat|wochen?|tage?n?\b|jahr|ferien|feiertag|ostern|pfingsten|weihnacht|silvester|neujahr|sommer|winter|herbst|frühling|fruehling|frühjahr|fruehjahr|saison|anfang|mitte|ende|bald|demnächst|demnaechst|schulfrei|urlaub/i,

  unsicherRueckfrage(thema, lauf, letzte = "", satzDesModells = "") {
    if (thema !== "zeit" || !lauf) return null;
    if ((lauf.unsicherGefragt || {})[thema]) return null;
    // Die Person muss ueber die Zeit gesprochen haben - sonst waere die
    // Vermutung nicht ihre, sondern die des Agenten
    if (!this.ZEITBEZUG.test(String(letzte || ""))) return null;
    /* Eine Jahreszeit ist kein Monat.
       ------------------------------------------------------------------
       Gemeldet am 03.10.2026: "im Sommer" - "Meinst du Juni?". Den Juni
       hatte das Modell geraten, und der Kern machte daraus eine
       Vermutung, als haette die Person ihn halb gesagt. Bei einer
       Jahreszeit stehen jetzt alle ihre Monate zur Wahl, und "Egal"
       ueberlaesst die Wahl dem Kern (jahreszeitGenannt rechnet dann). */
    const jz = Object.keys(this.JAHRESZEITEN).find((w) => new RegExp(`\\b${w}\\b`, "i").test(String(letzte || "")));
    if (jz && typeof MONATSNAMEN !== "undefined") {
      const monate = this.JAHRESZEITEN[jz].map((m) => MONATSNAMEN[m - 1]);
      const name = jz.charAt(0).toUpperCase() + jz.slice(1);
      return { label: name, satz: `${name} heißt für mich ${monate.slice(0, -1).join(", ")} oder ${monate.at(-1)}. Welcher Monat soll es sein?`,
        chips: [...monate, "Egal, such du aus"] };
    }
    const v = lauf.verworfenImZug;
    let label = null;
    if (v && v.ereignis === "monat_verworfen" && v.monat >= 1 && v.monat <= 12) {
      label = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[v.monat - 1] : null;
    }
    // Zweite Quelle: Das Modell hat den Monat nur ausgesprochen, ohne ihn
    // ueberhaupt mitzuschicken ("Dezember ist eine gute Zeit")
    if (!label) label = this.themaWortImText(thema, satzDesModells);
    if (!label) return null;
    const regel = this.TIPPFEHLER[thema];
    return { label, satz: regel.satz(label), chips: regel.chips(label) };
  },

  tippfehlerRueckfrage(thema, text, lauf = {}) {
    const label = this.tippfehlerVermutung(thema, text);
    if (!label) return null;
    if ((lauf.tippfehlerGefragt || {})[thema] === label) return null;
    const regel = this.TIPPFEHLER[thema];
    return { label, satz: regel.satz(label), chips: regel.chips(label) };
  },

  /* Nach dem Monat einmal nach dem Tag fragen.
     ------------------------------------------------------------------
     "Wann soll es denn ungefaehr losgehen? Ein Monat reicht mir erst
     mal." - dieses "ungefaehr" tut genau das, was es verspricht: Es
     laedt dazu ein, nur den Monat zu nennen. Wer den 10. August schon
     im Kopf hat, sagt ihn dann nicht, und der Agent sucht flexibel im
     Monat weiter. Am Ende steht in der Maske "flexibel im August",
     obwohl die Person ein Datum hatte.

     Also fragt der Kern direkt nach dem Monat einmal nach - einmal,
     nicht mehr. Wer flexibel ist, klickt es weg und verliert einen
     Klick; wer einen Tag hat, nennt ihn, und dann steht er von der
     ersten Suche an in der Maske. Nebenbei faellt fuer diese Person die
     spaete Anreisefrage weg: `fertig.anreise` ist damit erfuellt.

     Wen der Kern NICHT fragt:
       - wen er den Monat selbst hat waehlen lassen (`vonPerson.monat`
         fehlt) - wer die Wahl abgibt, hat kein Datum,
       - wen er nach zwei Anlaeufen uebergangen hat (`uebersprungen.zeit`),
       - wer schon einen Tag, einen Zeitraum oder eine Frist genannt hat.
         Ueber Termine wurde dann bereits gesprochen.

     Zwei Stufen, weil ein Chip, der etwas ankuendigt, eine konkrete
     Frage nach sich ziehen muss. Das war der Fehler bei "Feste Grenze"
     am 30.09.2026: geklickt, und danach nie nach dem Betrag gefragt.
     Wer hier "Ich habe ein Datum" klickt, ohne eines zu nennen, wird
     nach dem Tag gefragt. Wer abwinkt, nicht. */
  DATUM_ABWINKEN: /flexib|egal|kein|nein|nee\b|nicht|wei(ss|ß) nicht|offen|noch nicht|sp(ae|ä)ter|mal sehen|schau/i,

  datumRueckfrage(p, lauf, letzte = "") {
    if (!p || !lauf) return null;
    if (!p.monat) return null;
    // Der Monat kam vom Kern, nicht von der Person - dann gibt es auch keinen Tag
    if (!p.vonPerson?.monat) return null;
    if (lauf.uebersprungen?.zeit) return null;
    /* Die Ausnahme fuer runde Angaben ist wieder weg.
       ------------------------------------------------------------------
       Am 01.10.2026 hatte ich angenommen, wer "in zwei Monaten" sagt,
       habe keinen Tag im Kopf. Der Nutzer hat das am 02.10. widerlegt:
       "Wenn ich sage, ich moechte im naechsten Monat fliegen, kann es ja
       trotzdem sein, dass ich ein Datum habe. Wenn man kein genaues Datum
       nennt, immer nochmal fragen - immer sicher gehen." Die Frage kostet
       einen Klick, die Annahme kostet die Angabe. */
    // Ein Tag, ein Zeitraum oder eine Frist steht schon
    if ((p.von && p.bis) || p.anreise || p.anreiseBis || p.anreiseAb) return null;
    const monat = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : null;
    if (!monat) return null;
    const stufe = lauf.datumFrage || 0;
    /* "89" statt eines Tags (21.11.2026): Ist die Zahl kein Tag, aber aus
       zwei gueltigen Tagen zusammengesetzt, wird gefragt, welcher gemeint
       ist - nicht geraten. Die Stufe bleibt, die Frage verbraucht keinen
       Anlauf. */
    if (lauf.tagUnklar && stufe >= 1) {
      const z = String(lauf.tagUnklar);
      lauf.tagUnklar = null;
      const letzterTag = new Date(2027, p.monat, 0).getDate();
      const kandidaten = [...new Set([+z[0], +z.slice(1), +z.slice(-1), +z.slice(0, 2)])]
        .filter((t) => t >= 1 && t <= letzterTag && String(t) !== z).slice(0, 2);
      if (kandidaten.length === 2) {
        return { stufe, satz: `Meinst du den ${kandidaten[0]}. oder den ${kandidaten[1]}. ${monat}?`,
          // Ohne "Ich bin flexibel": Wer eine Zahl nennt, meint einen Tag (Ben, 22.11.2026)
          chips: [`${kandidaten[0]}. ${monat}`, `${kandidaten[1]}. ${monat}`] };
      }
    }
    /* "An Ostern" ohne Tag (22.11.2026). Ostern ist ein Wochenende, kein
       Tag. Gefragt wird einmal, mit den beiden ueblichen Anreisetagen, und
       ohne "Ich bin flexibel" - die Person hat sich schon festgelegt. Die
       Frage verbraucht keinen Anlauf. Liegen die Tage nicht im gesuchten
       Monat, greift das nicht; dann laeuft die Frage wie bisher. */
    if (!lauf.osternGefragt && /\bostern\b|osterwochenende|osterfeiertage/i.test(String(letzte || ""))
      && !this.tagAusText(letzte)) {
      const fr = this.osterDatum(-2), so = this.osterDatum(0);
      if (fr.getMonth() + 1 === p.monat && so.getMonth() + 1 === p.monat) {
        lauf.osternGefragt = true;
        return { stufe: Math.max(stufe, 1),
          satz: `Ostern ist am ${so.getDate()}. ${monat}. Wollt ihr am Karfreitag (${fr.getDate()}. ${monat}) oder am Ostersonntag (${so.getDate()}. ${monat}) anreisen?`,
          chips: [`Karfreitag, ${fr.getDate()}. ${monat}`, `Ostersonntag, ${so.getDate()}. ${monat}`] };
      }
    }
    // Ein lesbarer Tag ist eine Antwort, auch wenn "nein" darin steht
    // ("nein wir wollen am 8ten reisen", 21.11.2026)
    const abgewunken = this.DATUM_ABWINKEN.test(String(letzte || "")) && !this.tagAusText(letzte);
    if (stufe === 0) {
      return {
        stufe: 1,
        satz: `Weißt du im ${monat} schon einen genauen Anreisetag, oder bist du da flexibel? `
          + `Wenn du einen Tag hast, nenn ihn mir gern.`,
        chips: ["Ich bin flexibel", "Ich habe ein Datum"],
      };
    }
    // Zweite Stufe nur fuer die, die nicht abgewunken haben
    if (stufe === 1 && !abgewunken) {
      return {
        stufe: 2,
        satz: `An welchem Tag im ${monat} wollt ihr anreisen? Es ist jeder Tag frei, und der Preis bleibt im Monat gleich.`,
        chips: null,
      };
    }
    /* Noch ein Anlauf, und der sagt, woran es lag.
       ------------------------------------------------------------------
       Gemeldet am 02.10.2026: Auf "An welchem Tag im Oktober wollt ihr
       anreisen?" kam "01.11", und der Agent stellte einfach die naechste
       Frage. Im Stand lag kein Tag, in der Suche fehlte er auch. Der
       Nutzer dazu: "Das ist ja auch schlecht, wenn er quasi nicht so
       lange fragt, bis er es auch wirklich verstanden hat."

       Also wird noch einmal gefragt, mit dem Hinweis, dass nichts
       angekommen ist, und mit Tagen als Vorschlag. Danach ist Schluss:
       Die Suche laeuft flexibel im Monat weiter, und auch das wird
       gesagt. Zwei Anlaeufe sind Nachfragen, fuenf sind ein Verhoer. */
    if (stufe === 2 && !abgewunken) {
      const tage = this.anreiseTage(p);
      const bsp = tage.length > 1 ? tage[1] : (tage[0] || null);
      return {
        stufe: 3,
        // Nur wer auf die Datumsfrage geantwortet hat, hoert "konnte ich nicht lesen" (26.11.2026)
        satz: (lauf.frageBeantwortet === "nein" || lauf.nachrichtArt === "frage"
          ? `An welchem Tag im ${monat} soll es losgehen?`
          : `Einen Tag im ${monat} konnte ich aus deiner Antwort nicht lesen. Welcher soll es sein?`),
        chips: tage.length ? [...tage.slice(0, 3), "Ich bin flexibel"] : ["Ich bin flexibel"],
      };
    }
    return null;
  },

  /* "auf Lappland" und "in Mallorca" (12.11.2026).
     ------------------------------------------------------------------
     Zwei Stellen setzten die Praeposition fest ein, und sie
     widersprachen sich: Die Lage sagte "auf Lappland", die
     Vormerkung "in Mallorca". Beides falsch, und beides steht in jedem
     Durchgang mehrfach im Chat.

     Inseln nehmen "auf", Kuesten "an der", alles andere "in". Das
     gehoert zum Ziel, also steht es bei den Zielen - nicht in dem Satz,
     der es gerade braucht. Ein neues Ziel ohne Eintrag bekommt "in";
     das ist bei 13 von 18 richtig und nie peinlich. */
  ORT_WORT: { mallorca: "auf", kreta: "auf", sardinien: "auf", teneriffa: "auf", island: "auf",
    ostsee: "an der", algarve: "an der" },

  ortSatz(zielId, grossKlein = false) {
    const name = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[zielId]?.name : null;
    if (!name) return null;
    const w = this.ORT_WORT[zielId] || "in";
    return `${grossKlein ? w.charAt(0).toUpperCase() + w.slice(1) : w} ${name}`;
  },

  // Wie der Agent die Art nennt, wenn er darueber spricht
  artWort(p, mehrzahl = true) {
    const t = this.seitenTyp(p);
    if (t === "apartment") return mehrzahl ? "Ferienwohnungen" : "eine Ferienwohnung";
    if (t === "hotel") return mehrzahl ? "Hotels" : "ein Hotel";
    return mehrzahl ? "Unterkünfte" : "eine Unterkunft";
  },

  /* "Häuser" war an zwanzig Stellen fest eingetippt.
     ------------------------------------------------------------------
     Gemeldet am 05.11.2026: "Beim Suchen von Hotels steht dort Häuser.
     Teilweise stand, wenn der Agent gearbeitet hat, in dieser gruenen
     Flaeche neben dem Agent Haeuser, suche Haeuser, was natuerlich nicht
     richtig ist, wenn man gerade schon die Filter eingestellt hat, dass
     nur Hotels gesucht werden."

     `artWort` gab es laengst, aber nur dort, wo jemand daran gedacht
     hat. Die Zaehlformen hier sind das Gegenstueck: EINE Stelle, die
     weiss, wie die Art gerade heisst, und alle Saetze holen sie sich von
     dort. `artEins` fuer "das Haus" / "das Hotel", `artZahl` fuer
     "3 Hotels" / "1 Ferienwohnung".

     Ohne Profil bleibt es bei "Unterkunft" - das ist nie falsch, nur
     unspezifisch, und der Fehler laege dann beim Aufrufer. */
  artEins(p, bestimmt = false) {
    const t = this.seitenTyp(p);
    if (t === "apartment") return bestimmt ? "die Ferienwohnung" : "Ferienwohnung";
    if (t === "hotel") return bestimmt ? "das Hotel" : "Hotel";
    return bestimmt ? "die Unterkunft" : "Unterkunft";
  },

  artZahl(n, p) {
    // "nur 1 Hotel uebrig" las sich wie ein Platzhalter, der nicht
    // gefuellt wurde. Bei eins steht das Wort da, mit dem Geschlecht der
    // Art: ein Hotel, eine Ferienwohnung, eine Unterkunft (09.11.2026).
    if (n !== 1) return `${n} ${this.artWort(p, true)}`;
    return `${this.seitenTyp(p) === "hotel" ? "ein" : "eine"} ${this.artEins(p)}`;
  },

  /* Dieselbe Frage von aussen, wo kein Profil zur Hand ist (Werkzeuge
     bedienen die Seite und kennen nur den Kern). */
  artWortJetzt(mehrzahl = true) {
    const p = (typeof Kern !== "undefined" && Kern.lauf?.profil) || null;
    return this.artWort(p || {}, mehrzahl);
  },

  /* Bei "beides" sagt er, wie es sich aufteilt.
     ------------------------------------------------------------------
     Der Nutzer am 28.09.2026: "Dann wuerde ich empfehlen, dass er nicht
     einfach Haeuser schreibt. Es gibt 59 Haeuser. Sondern dass er sagt,
     es gibt 20 Hotels und 30 Ferienwohnungen."

     Er hat recht: Wer beides sucht, entscheidet sich als Naechstes
     womoeglich doch fuer eines - und dafuer braucht er die beiden
     Zahlen, nicht ihre Summe. */
  artAufteilung(liste, p) {
    if (this.seitenTyp(p) !== "unterkunft") return null;
    const h = liste.filter((x) => x.type !== "apartment").length;
    const w = liste.length - h;
    if (!h || !w) return null;
    return `${h} ${h === 1 ? "Hotel" : "Hotels"} und ${w} ${w === 1 ? "Ferienwohnung" : "Ferienwohnungen"}`;
  },

  // Dieselbe Belegung wie in der Trefferliste - der Agent darf kein Haus
  // nennen, das dort im gewaehlten Monat gar nicht steht.
  katalog(profil) {
    const H = typeof HOTELS !== "undefined" ? HOTELS : [];
    const W = typeof APARTMENTS !== "undefined" ? APARTMENTS : [];
    /* Dieselbe Frage wie die Seite: seitenTyp, nicht p.typ.
       Gemeldet am 03.10.2026: "Beides zeigen" gewaehlt, der Zaehler lief
       bis 148, gesagt wurden "88 Unterkuenfte". Die 88 waren nur die
       Hotels - im Stand lag noch typ "hotel" aus einem frueheren Zug,
       und der Katalog fragte p.typ, die Seite seitenTyp. */
    const typ = this.seitenTyp(profil || {});
    const alle = typ === "apartment" ? W : (typ === "hotel" ? H : [...H, ...W]);
    if (!profil?.monat || typeof freiImMonat !== "function") return alle;
    return alle.filter((h) => freiImMonat(h, profil.monat));
  },

  /* Preis pro Nacht im Reisemonat fuer die Gruppe (03.10.2026): das
     passende Zimmer mal die Zimmer, dazu die gewuenschte Verpflegung pro
     Person - dieselbe Zahl wie auf Karte und Filter (nachtpreisGruppe in
     data/ziele.js). Ohne Profil der Grundpreis. */
  preis(item, monat, profil = null) {
    if (typeof nachtpreisGruppe === "function") return nachtpreisGruppe(item, monat, profil);
    return typeof preisImMonat === "function" ? preisImMonat(item, monat) : item.pricePerNight;
  },

  // Passt das Haus zur Gruppe (Zimmergroesse bzw. Hoechstbelegung)?
  passtGruppe(item, profil) {
    return Auswahl.passtGruppe(item, profil);
  },

  /* Was der Agent ueber ein Haus wissen darf, haengt daran, was er
     angesehen hat.
     ------------------------------------------------------------------
     Bis zum 27.09.2026 standen "gelobt" und "kritisiert" in JEDEM
     Suchergebnis - aus den Bewertungen gerechnet, ohne dass der Agent das
     Haus je geoeffnet hatte. Er konnte also sagen "gelobt wird das
     Essen" fuer ein Haus, das er nie angesehen hat. Das ist dieselbe
     Erfindung wie eine falsche Zahl, nur aus echten Daten gespeist.

     Was auf den Karten der Trefferliste steht - Name, Preis, Gesamtnote,
     Sterne, Strandentfernung, Ausstattungssymbole - darf er immer
     nennen; das sieht ein Mensch dort auch. Alles aus den Bewertungen
     erst, wenn er die Bewertungen gelesen hat (lauf.gelesen). */
  kompakt(item, profil, gelesen = null) {
    const monat = profil.monat || null;
    const darfBewertung = !gelesen || !!gelesen[item.id];
    const kurz = darfBewertung && typeof aspektKurzfassung === "function" ? aspektKurzfassung(item) : null;
    return {
      id: item.id, name: item.name, ort: item.location, region: item.region || null,
      art: item.type === "apartment" ? "Ferienwohnung" : (typeof CATEGORY_LABELS !== "undefined" ? CATEGORY_LABELS[item.category] : item.category) || "Hotel",
      sterne: item.stars ?? null,
      preisProNacht: this.preis(item, monat, profil),
      note: item.rating, bewertungen: item.reviewCount,
      meterZumStrand: item.distanceToBeach != null ? Math.round(item.distanceToBeach * 1000) : null,
      ausstattung: (item.amenities || []).slice(0, 8),
      ...(darfBewertung
        ? { gelobt: kurz?.staerken?.slice(0, 2) || [], kritisiert: kurz?.schwaechen?.slice(0, 1) || [] }
        : { bewertungenNochNichtGelesen: "Was Gaeste loben oder bemaengeln, weisst du erst, wenn du die Bewertungen dieses Hauses gelesen hast." }),
      ...this.flugTeil(item, profil),
    };
  },

  // Flug dazu, wenn gewuenscht: Preis pro Person (Hin und zurueck) und
  // Paket fuer alle Reisenden ueber die gemerkte Dauer
  flugTeil(item, profil) {
    if (!profil.flug || typeof Flug === "undefined") return {};
    const personen = (profil.erwachsene || 0) + (profil.kinder || 0);
    const paket = Flug.paket(item, personen || 1, profil.flugKlasse || null);
    if (!paket) return { flug: `kein Flug ab ${Flug.code(profil.flugAb) || "dem gewuenschten Flughafen"} zu diesem Ziel` };
    const naechte = profil.naechte || null;
    const zimmer = Math.max(1, profil.zimmer || 1);
    const unterkunft = naechte && typeof aufenthaltKosten === "function" ? aufenthaltKosten(item, profil.monat, profil, naechte).gesamt : null;
    const festPasst = profil.von && naechte ? Flug.passtTag(paket.flug, profil.von, naechte) : null;
    return {
      flug: { verbindung: `${paket.flug.airline} ${paket.flug.from} nach ${paket.flug.to}, ${paket.flug.depart} bis ${paket.flug.arrive}, ${paket.flug.stops === 0 ? "direkt" : `${paket.flug.stops} Stopp`}`, flugtage: Flug.tageText(paket.flug), klasse: paket.klasse, proPersonHinUndZurueck: paket.proPerson, personen: paket.personen, gesamt: paket.gesamt,
        ...(festPasst === false ? { hinweis: `Die gewuenschte Anreise ${Flug.datumText(profil.von)} ist kein Flugtag dieser Verbindung - beim Buchen muss ein Flugtag gewaehlt werden` } : {}) },
      ...(unterkunft != null ? { paketGesamtUnterkunftUndFlug: unterkunft + paket.gesamt } : {}),
    };
  },

  // Alle Regionen, die im Monat mindestens Nebensaison haben
  regionenInSaison(monat) {
    return (typeof ZIELE !== "undefined" ? ZIELE : []).filter((z) =>
      !monat || typeof saisonPassung !== "function" || !saisonGesperrt(z, monat));
  },

  /* ==================================================================
     Die Werkzeuge
     ================================================================== */
  werkzeuge: {
    async stand_merken(a, kern) {
      const p = kern.lauf.profil;
      /* Rangfolge (24.11.2026), siehe RANGFOLGE weiter unten: erst die
         Schreibweise angleichen, dann dem Chip den Vorrang geben. */
      Werkzeugkasten.formAngleichen(a, kern);
      Werkzeugkasten.kernGegenModell(a, kern);
      if (typeof Absicherung !== "undefined") Absicherung.sperreAnwenden(a, kern);
      Werkzeugkasten.chipVorrang(a, kern);
      Werkzeugkasten.widerspruchAufloesen(a, kern);
      Werkzeugkasten.absprache(a, kern);
      Werkzeugkasten.verneinungPruefen(a, kern);
      Werkzeugkasten.korrekturPruefen(a, kern);
      Werkzeugkasten.gruppeOhneZahl(a, kern);
      Werkzeugkasten.grundlagePruefen(a, kern);
      /* Regel 1c (26.11.2026): Steht die Frage "im Januar oder im
         Dezember?" an, setzt das Modell weder Monat noch Tag. Gemessen: Auf
         "dann gerne an silvester los" bei Januar schickte es mal anreise
         2026-12-31 (der Kern stellte still auf Dezember um), mal den
         31. Januar. Beides ist eine Entscheidung, die die Person trifft. */
      if (kern.lauf.datumWiderspruch) {
        const weg = ["monat", "anreise", "von", "bis"].filter((f) => a[f] != null);
        weg.forEach((f) => delete a[f]);
        if (weg.length) kern.notieren("datum_wartet_auf_monat", { felder: weg });
      }
      /* Das Netz (26.11.2026): was das Modell nach allen bewussten
         Pruefungen (Sperre, Chip, Absprache, Grundlage) noch schickt. Fehlt
         ein solcher Wert am Ende im Stand, obwohl er woertlich in der
         Nachricht steht, wird nachgefragt statt still weitergemacht. */
      const netzRoh = Object.fromEntries(Werkzeugkasten.NETZ_FELDER.filter((f) => a[f] != null).map((f) => [f, a[f]]));
      if (typeof Absicherung !== "undefined" && Absicherung.lesung) await Absicherung.nachlesenAbwarten(a, kern);
      /* Das Letzte zaehlt (25.11.2026): "ach doch, Mallorca kann rein" hebt
         einen frueheren Ausschluss auf - wenn die Nachricht die Region nennt
         und sie gerade nicht ablehnt. */
      {
        const du = String([...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
        const will = [a.ziel, ...(Array.isArray(a.zieleAuswahl) ? a.zieleAuswahl : [])].filter(Boolean);
        const frei = (p.zieleAus || []).filter((id) => will.includes(id) && !(a.zieleAus || []).includes(id) && !(kern.lauf.ausschlussJetzt || []).includes(id)
          && Werkzeugkasten.regionGenannt({ gespraech: [{ role: "user", content: du }] }, id) && !Kern.ausschlussLesen(du).includes(id));
        if (frei.length) { p.zieleAus = p.zieleAus.filter((id) => !frei.includes(id)); kern.notieren("ausschluss_aufgehoben", { ziele: frei }); }
      }
      const kernWerte = Werkzeugkasten.kernWerteMerken(kern);
      {
        const will = [a.ziel, ...(Array.isArray(a.zieleAuswahl) ? a.zieleAuswahl : [])].filter(Boolean).map((x) => String(x).toLowerCase());
        const streit = (kern.lauf.ausschlussJetzt || []).find((id) => will.includes(id));
        if (streit) {
          kern.lauf.zielKonflikt = { id: streit, zug: kern.lauf.zugSeit }; kern.notieren("ziel_konflikt", { ziel: streit });
          /* Solange die Person nicht entschieden hat, gilt der Wert des Modells
             nicht (28.11.2026): Seit der Kern Ausschluesse in laengeren Saetzen
             nur noch vergleicht, stand sonst die abgelehnte Region als Ziel da. */
          if (String(a.ziel || "").toLowerCase() === streit) delete a.ziel;
          if (Array.isArray(a.zieleAuswahl)) a.zieleAuswahl = a.zieleAuswahl.filter((id) => String(id).toLowerCase() !== streit);
          kern.lauf.ausschlussKern = (kern.lauf.ausschlussKern || []).filter((id) => id !== streit);
        }
      }
      /* Der Stand vor der Aenderung - fuer den Satz, der sagt, was sie
         bewirkt (`aenderungsSatz`). Eine flache Kopie reicht: Verglichen
         werden Werte, nicht Objekte. */
      const vorStand = { ...p };
      const geaendert = [];
      const setze = (feld, wert) => {
        if (wert === undefined || wert === null || wert === "") return;
        /* Hat der Kern die Antwort in diesem Zug selbst gelesen, gilt sein
           Wert. Sonst koennte das Modell die Zahl, die die Person gerade
           genannt hat, mit einer anderen ueberschreiben - und zwar
           unbemerkt, weil beide Werte aus demselben Zug stammen. */
        // Die vollstaendigere Liste gewinnt (25.11.2026): Der Kern las einen Teil, das Modell alles
        const mehr = !kern.lauf.chipFest && Array.isArray(wert) && Array.isArray(p[feld]) && wert.length > p[feld].length && p[feld].every((x) => wert.includes(x));
        if ((kern.lauf.selbstGelesen || []).includes(feld) && p[feld] !== wert && !mehr) {
          kern.notieren("modell_ueberschreibt_nicht", { feld, modell: wert, kern: p[feld] });
          return;
        }
        if (p[feld] !== wert) geaendert.push(feld);
        p[feld] = wert;
      };
      // Das Modell schickt Zahlenfelder gelegentlich als true oder als Text.
      // Ohne diese Pruefung stand in der Leiste "Wer true Kinder".
      for (const f of ["monat", "naechte", "personenGesamt", "erwachsene", "kinder", "zimmer", "maxPreis", "budgetGesamt", "maxStrandMeter", "mindestSterne"]) {
        if (a[f] === undefined || a[f] === null) continue;
        const n = typeof a[f] === "number" ? a[f] : parseInt(String(a[f]).replace(/[^\d-]/g, ""), 10);
        if (!Number.isFinite(n) || n < 0) { kern.notieren("wert_verworfen", { feld: f, wert: a[f] }); delete a[f]; }
        else a[f] = n;
      }
      if (a.mindestbewertung != null) {
        const n = typeof a.mindestbewertung === "number" ? a.mindestbewertung : parseFloat(String(a.mindestbewertung).replace(",", "."));
        if (!Number.isFinite(n) || n < 0 || n > 5) { kern.notieren("wert_verworfen", { feld: "mindestbewertung", wert: a.mindestbewertung }); delete a.mindestbewertung; }
        else a.mindestbewertung = n;
      }
      const gesagt = (muster, letzte = 3) => kern.lauf.gespraech.filter((n) => n.role === "user").slice(-letzte).some((n) => muster.test(String(n.content)));
      /* Abgelehnt ist nicht gewaehlt (25.11.2026): Auf "Hauptsache nicht All
         Inclusive" trug das Modell Halbpension ein. Wird eine Verpflegung nur
         verneint, gilt keine andere, die nicht dasteht. */
      if (a.verpflegung && a.verpflegung !== "ohne" && !Werkzeugkasten.ausChip(kern, "verpflegung")
        && gesagt(/\b(nicht|kein|keine|keinen|blo(ß|ss) nicht|au(ß|ss)er)\b[^.!?]{0,25}(all[\s-]?in|halbpension|vollpension|fr(ü|ue)hst(ü|ue)ck)/i, 1)) {
        const W = { ai: /(?:^|[^a-z])(?<!nicht |kein |keine |keinen )all[\s-]?in/i, halb: /(?<!nicht |kein |keine )halbpension/i, voll: /(?<!nicht |kein |keine )vollpension/i, fruehstueck: /(?<!nicht |kein |keine |keinen )fr(ü|ue)hst(ü|ue)ck/i };
        if (!W[a.verpflegung] || !gesagt(W[a.verpflegung], 1)) { kern.notieren("verpflegung_verworfen", { wert: a.verpflegung }); delete a.verpflegung; }
      }
      /* Die Unterkunftsart nicht erfinden (25.11.2026): "im August zwei Wochen
         Mallorca" - das Modell trug Hotel ein, niemand hatte davon gesprochen.
         Danach waere die Frage nach der Art nie gekommen. */
      if (a.typ && !p.typ && kern.lauf.gefragtVorher !== "art" && kern.lauf.zuletztGefragt !== "art" && kern.lauf.gefragt !== "art"
        && !Werkzeugkasten.ausChip(kern, "typ") && !p.artErwaehnt
        && !gesagt(/hotel|ferien(wohn|haus|h(ä|ae)us)|fewo|apart|appart|wohnung|resort|pension\b|airbnb|all[\s-]?in|halbpension|vollpension|zimmer|häuschen|haeuschen|finca|villa|k(ü|ue)che|bude|\bhaus\b|rezeption|zimmerservice/i, 99)) {
        kern.notieren("art_verworfen", { typ: a.typ, grund: "nicht_genannt" });
        delete a.typ;
      }
      /* Wer fuer eine Angabe einsteht (09.11.2026)
         ==================================================================
         An mehreren Stellen hier unten pruefte der Kern die Angabe des
         Modells mit einer Wortliste nach und loeschte sie, wenn kein Wort
         passte. Bei den Reisenden ist das heute aufgefallen: "Ich und
         meine Mutter" stand nicht in der Liste, "Ich und meine Freundin"
         schon - und damit entschied der Zufall des Wortes, ob die
         richtige Angabe ankam.

         Die Listen waren nie als Verstaendnis gedacht. Sie sollten
         verhindern, dass das Modell auf "hi" ein ganzes Profil erfindet.
         Dafuer gibt es seit dem 06.11.2026 etwas Besseres: Das Modell
         sagt zurueck, ob die Nachricht die offene Frage beantwortet hat.
         Sagt es ja, und ging es dabei um genau dieses Thema, dann steht
         es fuer die Angabe ein und der Kern prueft sie nicht nach.

         Was bleibt: alles, wo die Angabe nicht aus dem Satz folgen KANN -
         Anreisetag, Alter der Kinder, eine unbestimmte Mehrzahl. Dort
         waere ein Wert immer geraten, egal wie gut das Modell versteht,
         und er landet in den Studiendaten. */
      /* Zwei Wege, fuer eine Angabe einzustehen (17.11.2026):
         ueber die gestellte Frage, oder ueber `selbst_genannt` fuer
         alles, was nebenbei faellt. Ohne den zweiten Weg half der
         Ausweg nur dort, wo der Agent zufaellig gerade danach gefragt
         hatte - im Testlauf fiel "wir wollen nach malle" genau deshalb
         durch, und meine sieben Pruefungen dazu waren alle gruen, weil
         sie immer die Zielfrage als gestellt gesetzt hatten. */
      /* Das Ja zur Ausweitung, in eigenen Worten (19.11.2026).
         ----------------------------------------------------------------
         Gemessen: Der Chat fragt "Soll ich die Suche ausweiten?", legt
         zwei Chips dazu - und `chipAntwortLesen` vergleicht den Wortlaut
         genau. "Ja, Suche ausweiten" wirkte, "ja", "ja bitte" und "ok
         mach das" fielen durch, und die Vorgabe blieb stehen. Der Chip
         war am 17.11.2026 repariert worden, der freie Text nicht.

         Die Teilung ist die uebliche: Das Modell sagt, ob die Person
         zugestimmt hat (`a.ausweiten`), der Kern setzt die Werte - die
         kennt nur er, denn er hat sie aus dem Katalog gerechnet.

         Steht keine Frage offen, passiert hier nichts, auch wenn das
         Modell das Feld faelschlich fuellt. */
      if (kern.lauf.engstelleOffen && a.ausweiten) {
        const offen = kern.lauf.engstelleOffen;
        const wahl = String(a.ausweiten).trim().toLowerCase();
        const kand = offen.kandidaten || [];
        /* Eine Kennung sucht genau ihren Kandidaten; ein blankes "ja"
           nimmt den ersten - das ist der, der am meisten wegnimmt. Alles
           andere ist kein Treffer, und dann passiert nichts: lieber
           nochmal fragen als die falsche Vorgabe wegwerfen. */
        const treffer = wahl === "nein" ? null
          : wahl === "ja" ? kand[0]
            : kand.find((k) => k.feld.toLowerCase() === wahl)
              || kand.find((k) => String(k.kurz || "").toLowerCase() === wahl);
        if (wahl === "nein") {
          kern.lauf.engstelleOffen = null;
          kern.notieren("ausweiten_abgelehnt", { feld: offen.feld });
        } else if (treffer) {
          if (String(treffer.feld) === "ziel") Werkzeugkasten.regionVergleichStarten(kern, p);
          for (const [f, w] of Object.entries(treffer.werte || {})) {
            if (w === undefined || w === null) delete p[f]; else p[f] = w;
          }
          kern.lauf.engstelleOffen = null;
          kern.notieren("ausweiten_zugestimmt", { feld: treffer.feld, werte: treffer.werte,
            gewaehlt: wahl === "ja" ? "pauschal" : "genannt" });
        } else {
          kern.notieren("ausweiten_unklar", { gesagt: wahl.slice(0, 40) });
        }
      }
      delete a.ausweiten;
      /* Wuensche ohne Merkmal auf der Seite: nicht verschlucken, sondern
         sagen, dass danach nicht gefiltert werden kann (19.11.2026). */
      if (Array.isArray(a.wunsch_unbekannt) && a.wunsch_unbekannt.length) {
        const liste = [...new Set(a.wunsch_unbekannt.map((w) => String(w).trim()).filter(Boolean))].slice(0, 3);
        if (liste.length) {
          kern.lauf.wunschOhneFeld = liste;
          kern.notieren("wunsch_ohne_feld", { wuensche: liste, quelle: "wunsch_unbekannt" });
        }
      }
      delete a.wunsch_unbekannt;
      const gemeldet = Array.isArray(a.selbst_genannt) ? a.selbst_genannt : [];
      // Das Formular meldet Feldnamen, die Regeln unten denken in Themen
      const genannt = [...new Set([...gemeldet, ...gemeldet.map((x) => Werkzeugkasten.THEMA_ZU_FELD[x]).filter(Boolean)])];
      /* DAFUER EINSTEHEN - die eine Regel statt vieler Wortlisten (25.11.2026)
         Ben: "Wo liefert das Modell richtige Ergebnisse, aber der Kern nimmt
         sie nicht an?" Gemessen (annahme-test.cjs): bei 10 %, immer weil eine
         Wortliste ueber Bedeutung entschied ("Sonne satt", "mein Schatz und
         ich"). Ein Wert gilt, wenn die Nachricht etwas aussagt UND das Modell
         dafuer einsteht: Es ist die Antwort auf die gestellte Frage, oder es
         meldet genau dieses Feld. Die Wortlisten sind nur noch der zweite Weg. */
      const letzteRoh = String(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "");
      const brauchbar = !Werkzeugkasten.inhaltsleer(letzteRoh) && !Werkzeugkasten.istSachfrage(letzteRoh) && a.nachricht_art !== "frage"
        && !/(?<![a-zäöüß])(keine ahnung|wei(ß|ss) (ich )?(noch )?nicht|(ü|ue)berrasch|keinen plan)/i.test(letzteRoh);
      const steht = (feld, ...themen) => brauchbar && ((["ja", "teilweise"].includes(a.frage_beantwortet) && themen.includes(kern.lauf.gefragtVorher)) || gemeldet.includes(feld));
      /* Zuruecknehmen (25.11.2026, Durchlauf 2): "nimm das wieder raus". Das
         Modell meldet das Feld und laesst es ausdruecklich leer (null) -
         bisher gab es dafuer keine Wirkung, die alte Vorgabe blieb stehen. */
      const LOESCHBAR = { verpflegung: ["verpflegung"], maxPreis: ["maxPreis"], budgetGesamt: ["budgetGesamt"], flugAb: ["flugAb"], flugKlasse: ["flugKlasse"], ziel: ["zielId"], anreise: ["anreise", "von", "bis"], richtung: ["richtung"], mindestGrad: ["mindestGrad"] };
      for (const x of gemeldet) if (brauchbar && a[x] === null && LOESCHBAR[x] && !(x === "ziel" && (a.zieleAuswahl || []).length)) {
        for (const z of LOESCHBAR[x]) if (p[z] != null) { delete p[z]; if (p.vonPerson) delete p.vonPerson[z]; geaendert.push(z); }
        kern.notieren("zurueckgenommen", { feld: x });
      }
      /* Thema gemeldet, Wert vergessen (25.11.2026): Auf "mach aus den 7
         Naechten bitte 10" meldete das Modell nur selbst_genannt: naechte.
         Dann liest der Kern selbst. */
      if (genannt.some((x) => ["naechte", "dauer"].includes(x)) && a.naechte == null && p.naechte) {
        const t = String(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "").toLowerCase();
        const n = [...new Set([...(t.match(/\d{1,2}/g) || []).map(Number), ...(t.match(/[a-zäöüß]{3,}/g) || []).map((w) => Werkzeugkasten.selbstZahl(w)).filter((x) => x != null)])].filter((x) => x !== p.naechte && x >= 1 && x <= 28);
        if (n.length === 1 && !/woche|uhr|euro|€|grad|person|kind|erwachsen/.test(t)) { a.naechte = n[0]; kern.notieren("nachgelesen", { feld: "naechte", wert: n[0] }); }
      }
      /* "Verpflegung ist mir dann egal" (25.11.2026, Durchlauf 1): Thema
         gemeldet, aber kein Wert - und die alte Vorgabe blieb stehen. */
      if (genannt.includes("verpflegung") && a.verpflegung == null && a.verpflegungEgal == null && p.verpflegung
        && /\b(verpflegung|essen|pension)\b[^.!?]{0,30}\b(egal|offen|gleich|nicht (so )?wichtig)\b|\b(egal|offen)\b[^.!?]{0,20}\b(verpflegung|essen)\b/i.test(Werkzeugkasten.zusageTeil(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "", "preis"))) {
        a.verpflegungEgal = true; delete p.verpflegung;
        kern.notieren("nachgelesen", { feld: "verpflegungEgal", wert: true });
      }
      const beantwortet = (...themen) => (["ja", "teilweise"].includes(a.frage_beantwortet)
        && themen.includes(kern.lauf.gefragtVorher))
        || themen.some((t) => genannt.includes(t));
      /* Dieselbe Regel, nur strenger: ein klares "ja", kein "teilweise".
         Fuer den Monat, weil dort der teuerste gemessene Fehlgriff liegt
         ("hauptsache warm" -> Oktober). Ein halbes Ja reicht dafuer
         nicht. */
      const klarBeantwortet = (...themen) => (a.frage_beantwortet === "ja"
        && themen.includes(kern.lauf.gefragtVorher))
        || themen.some((t) => genannt.includes(t));
      /* Die Antwort auf die Temperaturfrage zuerst lesen (19.11.2026).
         Vor dem Ziel, weil beide in EINER Nachricht kommen koennen ("bis
         20 gehen und Kapstadt mit aufnehmen"): Wer Kapstadt dazunimmt,
         nimmt es zu den Regionen bis 20 Grad dazu, nicht zu denen bis 16.
         Begruendung der Regel steht weiter unten beim Setzen der Grenze. */
      const spanne = kern.lauf.spanneOffen || null;
      let gradNackt = null;
      let spanneEigen = null;
      if (spanne) {
        kern.lauf.spanneOffen = null;
        // Nur die Zusage (ABSPRACHE): "19 ist mir zu kalt" ist keine 19
        const letzteS = Werkzeugkasten.zusageTeil((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)
          .map((n) => String(n.content || "")).join(" "), "ziel");
        const nennt = (n) => new RegExp(`(^|[^0-9])${n}([^0-9]|$)`).test(letzteS);
        /* Eine eigene Zahl mit "Grad" (21.11.2026). Ben auf "Bei 19 Grad
           bleiben oder auf 15 gehen?": "lieber erst am 23 grad, aber
           dennoch wuerde ich gerne noch Lappland behalten". Gelesen wurden
           nur die beiden angebotenen Zahlen, die 23 kam nicht an. */
        const mitGrad = (n) => new RegExp(`(^|[^0-9])${n}\\s*(grad|°)`, "i").test(letzteS);
        const stufenGenannt = (spanne.stufen || []).filter((g) => nennt(g));
        if (a.mindestGrad == null) {
          if (stufenGenannt.length === 1) a.mindestGrad = stufenGenannt[0];
          else if (nennt(spanne.weiter) && !nennt(spanne.grenze)) a.mindestGrad = spanne.weiter;
          else if (/bleib/i.test(letzteS) && !nennt(spanne.weiter)) a.mindestGrad = spanne.grenze;
          else {
            const eigen = letzteS.match(/(^|[^0-9])(-?\d{1,2})\s*(grad|°)/i);
            if (eigen) a.mindestGrad = Number(eigen[2]);
            else {
              // "mindestens 25 bitte" (25.11.2026): eine nackte Zahl auf die Gradfrage
              const nackt = letzteS.match(/\d+/g) || [];
              if (nackt.length === 1 && +nackt[0] >= 5 && +nackt[0] <= 38 && !/€|euro|n(ä|ae)cht|tage?\b|woche|person|uhr|stunde|stern|meter|km\b/i.test(letzteS)) { a.mindestGrad = +nackt[0]; gradNackt = +nackt[0]; }
            }
          }
          /* Gradzahl (28.11.2026, Ben): eine einzelne Zahl auf die Gradfrage liest
             der Kern selbst - so wie oben (angebotene Stufe, mit "Grad" oder die
             einzige Zahl ohne andere Einheit). */
          if (a.mindestGrad != null) kern.notieren("spanne_vom_kern", { grad: a.mindestGrad, satz: letzteS.slice(0, 80) });
        }
        /* Regel 3c (26.11.2026): Eine Zahl auf die Temperaturfrage ist
           eine Gradzahl, auch ohne das Wort "Grad". Gemeldet: auf "Bei 19
           Grad bleiben oder auf 15 gehen?" kam "erst ab 22" - das Modell
           las 22 richtig, der Kern verwarf es, weil weder eine der beiden
           angebotenen Zahlen noch "Grad" dastand. Steht die Zahl des
           Modells woertlich in der Antwort, ist nichts zu deuten. */
        else if (nennt(Math.round(Number(a.mindestGrad)))) spanneEigen = Math.round(Number(a.mindestGrad));
        /* Die neue Grenze gleich in die Liste, damit ein Dazunehmen
           im selben Satz auf der richtigen Liste aufsetzt. Das eigentliche
           Setzen (mit Ansage) passiert unten wie bisher. */
        if (a.mindestGrad != null && p.richtung && typeof Politik !== "undefined"
          && ([spanne.weiter, spanne.grenze, ...(spanne.stufen || [])].includes(Math.round(Number(a.mindestGrad)))
            || mitGrad(Math.round(Number(a.mindestGrad))) || spanneEigen != null)) {
          const thS = (Politik.THEMEN || []).find((t) => t.id === p.richtung);
          if (thS) p.zieleErlaubt = Werkzeugkasten.regionenFuerRichtung(thS, { ...p, mindestGrad: Math.round(Number(a.mindestGrad)) }, { genau: true });
          kern.lauf.spanneNeu = Math.round(Number(a.mindestGrad));
        }
      }
      /* Ein klar genanntes Reiseziel liest der Kern mit (22.11.2026).
         ----------------------------------------------------------------
         Gemeldet: Auf "Wie lange soll die Reise werden?" kam "Ich will
         gerne 9 naechte nach malle oder aufs spanische festland". Das
         Modell trug nur die 9 Naechte ein, Mallorca ging verloren, und
         spaeter fragte der Agent "eher warm oder kalt?". Wie bei den
         Ausschluessen (Kern.regionenLesen) liest der Kern deshalb selbst -
         aber nur, wenn das Modell gar kein Ziel geschickt hat, noch keines
         feststeht, die Region hinter "nach/auf/aufs/in/an" steht, nichts
         verneint und die Nachricht keine Frage ist. Was dann im Stand
         landet, laeuft durch dieselben Pruefungen wie die Angabe des
         Modells (Richtung, Widerspruch). */
      /* Formfehler des Modells retten, wo es richtig verstanden hat
         (22.11.2026, Satzbank gegen das echte Modell).
         - "am 3. Oktober" kam als `von` ohne `bis` - gemeint ist der
           Anreisetag (das Jahr richtet die Anreise-Regel unten).
         - "nach Spanien" kam als ein einzelnes Ziel (Mallorca) - gemeint
           sind alle Regionen des Landes; das Einzelziel wuerde unten zu
           Recht verworfen und das Land ginge verloren. */
      // ... auch als von = bis am selben Tag (zweiter Modell-Lauf)
      if (a.von && a.bis && String(a.von) === String(a.bis)) delete a.bis;
      if (a.von && !a.bis && !a.anreise && /^\d{4}-\d{2}-\d{2}$/.test(String(a.von))) {
        a.anreise = a.von;
        if (!a.monat) a.monat = Number(String(a.von).slice(5, 7));
        delete a.von;
        kern.notieren("von_als_anreise", { anreise: a.anreise });
      }
      // Ein Land oder Kontinent als "Ziel" ("spanien") -> seine Regionen
      if (a.ziel && typeof ZIEL_NACH_ID !== "undefined" && !ZIEL_NACH_ID[String(a.ziel).toLowerCase().trim()]) {
        const wort = String(a.ziel).toLowerCase().trim();
        const g = (Werkzeugkasten.GEBIETE || []).find((x) => x.woerter.includes(wort));
        if (g && g.ziele.length) {
          if (g.ziele.length === 1) a.ziel = g.ziele[0];
          else { a.zieleAuswahl = g.ziele.slice(); delete a.ziel; }
          kern.notieren("gebiet_als_ziel", { wort, ziele: g.ziele });
        }
      }
      if (a.ziel && a.zieleAuswahl === undefined) {
        const idZ = String(a.ziel).toLowerCase().trim();
        const letzteG = Werkzeugkasten.zusageTeil((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "", "ziel");   // ABSPRACHE
        if (!Werkzeugkasten.regionGenannt(kern.lauf, idZ, { einzeln: true })) {
          const gebiet = Werkzeugkasten.zieleAusText(letzteG, { locker: true });
          if (gebiet.length >= 2 && gebiet.includes(idZ)) {
            a.zieleAuswahl = gebiet; delete a.ziel;
            kern.notieren("einzelziel_zu_gebiet", { ziel: idZ, auswahl: gebiet });
          }
        }
      }
      if (a.ziel === undefined && a.zieleAuswahl === undefined && !p.zielId && !(p.zieleAuswahl || []).length) {
        const letzteZ = Werkzeugkasten.zusageTeil((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "", "ziel");   // ABSPRACHE
        let ids = Werkzeugkasten.zieleAusText(letzteZ);
        /* Eine kurze Antwort auf die Zielfrage ("Skandinavien", "Portugal")
           braucht kein "nach" davor (zweiter Modell-Lauf). */
        if (!ids.length && [kern.lauf.gefragt, kern.lauf.zuletztGefragt].includes("ziel") && letzteZ.trim().split(/\s+/).length <= 4) {
          ids = Werkzeugkasten.zieleAusText(letzteZ, { locker: true });
        }
        /* Pruefer statt Entscheider (27.11.2026): Nur die reine Antwort
           ("Kreta", "nach Kreta") traegt der Kern selbst ein. Steht mehr da,
           fragt er: "Habe ich dich richtig verstanden: nach Kreta?" */
        const lk = kern.lauf.leseKonflikt, zk = kern.lauf.zielKonflikt, jetztZ = kern.lauf.zugSeit;
        const offenerStreit = (lk && lk.zug === jetztZ && lk.feld === "zielId") || (zk && zk.zug === jetztZ);
        const namenZ = Object.fromEntries(ids.map((id, i) => [`n${i}`, String((typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null) || id)]));
        const reinZ = Werkzeugkasten.reinerWert(letzteZ.replace(/\b(nach|auf|in|oder)\b/gi, " "), namenZ);
        if (ids.length && !offenerStreit && !reinZ) {
          Werkzeugkasten.kandidatMerken(kern, "ziel", ids.length === 1 ? { zielId: ids[0], zielOffen: false, zieleAuswahl: [] } : { zieleAuswahl: ids, zielId: null, zielOffen: false });
          kern.notieren("ziel_rueckfrage", { ziele: ids });
        } else if (offenerStreit) { /* die Person entscheidet schon */ }
        else if (ids.length === 1) { a.ziel = ids[0]; kern.notieren("ziel_vom_kern", { ziele: ids }); }
        else if (ids.length > 1) { a.zieleAuswahl = ids; kern.notieren("ziel_vom_kern", { ziele: ids }); }
      }
      if (a.ziel !== undefined) {
        const roh = String(a.ziel).toLowerCase().trim();
        let id = null;
        if (roh && typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[roh]) id = roh;
        else if (roh) id = ((typeof ZIELE !== "undefined" ? ZIELE : []).find((x) => x.name.toLowerCase() === roh) || {}).id || null;
        if (!roh) { p.zielId = null; }
        // Auch hier gilt: Eine Region, die niemand genannt hat, wird nicht
        // gesetzt. Sonst entscheidet das Modell das Reiseziel.
        /* Der Ausweg gilt auch hier - mit der strengen Regel (17.11.2026).
           --------------------------------------------------------------
           `regionGenannt` prueft Name, Kennung und Flughafencode. Damit
           kam "nach Mallorca" an, "nach Malle", "auf die Balearen" und
           "nach Griechenland" nicht: Das Feld fuer das Land ist bei allen
           18 Regionen leer, und Spitznamen stehen nirgends. Eine Liste
           dafuer zu pflegen, waere aussichtslos - welcher Name einer
           Region gemeint ist, ist Bedeutung, und die gehoert dem Modell.

           Aber hier geht es um mehr als Verstehen: Wer das Reiseziel
           waehlt, ist die zentrale Entscheidung dieser Erhebung. Traefe
           sie das Modell, waere das ein Eingriff in die Messung und
           nicht bloss eine unschoene Antwort. Deshalb `klarBeantwortet`
           statt `beantwortet`: Nur wenn das Modell sagt, die Person habe
           die Zielfrage mit einem klaren Ja beantwortet, zaehlt der
           Wert.

           Und die Wahl wird gesagt. Hier stand zuerst, das geschehe
           ohnehin ueber `aufnahmeSatz` - das war falsch, und zwar in
           zwei Richtungen: `aufnahmeSatz` ueberspringt bewusst, was
           Antwort auf die gerade gestellte Frage ist, und `FELDWORT`
           hat fuer `zielId` ueberhaupt keinen Eintrag. Das Ziel wurde
           also nie quittiert. Gemessen, nachdem der Kommentar schon
           dastand.

           Gesagt wird es deshalb nur dort, wo der Kern den Namen NICHT
           selbst bestaetigen konnte - also genau dann, wenn das Modell
           eingesprungen ist. Bei "nach Mallorca" waere ein Echo nur
           laestig; bei "ans Mittelmeer" ist es die einzige Stelle, an
           der die Person merkt, dass jemand fuer sie entschieden hat.

           Fuer ein Land mit MEHREREN Regionen im Katalog gibt es
           zieleAuswahl - dort entscheidet weiter die Person. */
        else if (id && (Werkzeugkasten.regionGenannt(kern.lauf, id, { einzeln: true }) || p.zielId === id
          || klarBeantwortet("ziel") || Werkzeugkasten.belegGilt(kern, "ziel", id, a.belege))) {
          /* Widerspricht die Region der genannten Richtung, wird sie
             NICHT gesetzt, sondern vorgemerkt - der Kern fragt dann im
             selben Zug nach (01.11.2026, Wunsch des Nutzers: "da halt
             immer, wenn ein Widerspruch besteht, dann fragen, also dass
             da nichts automatisch gemacht wird"). */
          /* "Noch Kapstadt mit aufnehmen" ist keine offene Frage
             (19.11.2026). Wer ausdruecklich DAZUNEHMEN sagt, hat die
             Entscheidung schon getroffen, die die Rueckfrage sonst stellt -
             "Soll ich Kapstadt trotzdem dazunehmen?" waere die Wiederholung
             seiner eigenen Worte. Dann gilt sofort, was der Knopf "Kapstadt
             trotzdem" getan haette, und der Agent sagt die Temperatur dazu,
             damit die Person weiss, worauf sie sich einlaesst. */
          if (Werkzeugkasten.widersprichtRichtung(p, id, kern.lauf)
            && Werkzeugkasten.zielDazunehmen(kern, p, [id], geaendert)) {
            // erledigt - siehe zielDazunehmen
          } else if (Werkzeugkasten.widersprichtRichtung(p, id, kern.lauf)) {
            p.zielVorgemerkt = id;
            kern.notieren("ziel_vorgemerkt", { ziel: id, richtung: p.richtung });
          } else {
            const ausModell = !Werkzeugkasten.regionGenannt(kern.lauf, id, { einzeln: true }) && p.zielId !== id;
            setze("zielId", id); p.zielOffen = false; delete p.zielVorgemerkt;
            if (ausModell && !kern.lauf.zielAngesagt) {
              kern.lauf.zielAngesagt = true;
              kern.notieren("ziel_aus_modell", { ziel: id });
              const wo = Werkzeugkasten.ortSatz ? Werkzeugkasten.ortSatz(id) : id;
              (kern.lauf.annahmeOffen ||= []).push({
                thema: "ziel",
                text: `Ich schaue dann ${wo}. Wenn du eine andere Gegend meinst, sag Bescheid.`,
                felder: { zielId: id },
                eigenesTun: true,
              });
            }
          }
        }
        else if (id) {
          kern.notieren("ziel_verworfen", { ziel: id, wo: "stand_merken" }); Werkzeugkasten.merkeVerworfen(kern, "ziel", id);
          // Umschrieben ("die Stadt, die niemals schläft"): nicht still verwerfen, fragen
          if (brauchbar && ["ja", "teilweise", "nein_klaert_noch", "keine_frage_offen"].includes(a.frage_beantwortet) && !Werkzeugkasten.zieleAusText(letzteRoh, { locker: true }).length) kern.lauf.zielBedeutung = { id, zug: kern.lauf.zugSeit };
        }
      }
      /* Mehrere Regionen und Ausschluesse - mit derselben Sperre wie beim
         einzelnen Ziel: Was die Person nicht gesagt hat, wird nicht
         gesetzt. Sonst entscheidet das Modell, wo gesucht wird. */
      for (const feld of ["zieleAuswahl", "zieleAus"]) {
        if (a[feld] === undefined) continue;
        const roh = Array.isArray(a[feld]) ? a[feld] : [a[feld]];
        const ids = [];
        const weg = [];
        // Ein passender Beleg fuer die ganze Liste (22.11.2026, belegPruefen)
        const alleIds = roh.map((x) => String(x).toLowerCase().trim()).filter((k) => typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[k]);
        const listeBelegt = alleIds.length === roh.length && alleIds.length > 0 && Werkzeugkasten.belegGilt(kern, feld, alleIds, a.belege);
        for (const x of roh) {
          const k = String(x).toLowerCase().trim();
          const id = (typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[k]) ? k
            : ((typeof ZIELE !== "undefined" ? ZIELE : []).find((z) => z.name.toLowerCase() === k) || {}).id || null;
          /* Ein Ausschluss braucht eine Ablehnung, nicht nur eine Nennung
             (22.11.2026). Gemeldet: "9 naechte nach malle" - und nach
             "Eher kalt" stand "Nicht Mallorca" im Kasten. Das Modell hatte
             Mallorca als warmes Ziel ausgeschlossen; die Sperre liess es
             durch, weil "malle" irgendwann im Gespraech stand (und die
             Zielfrage gerade beantwortet war). Abgelehnt ist eine Region
             erst, wenn die letzte Nachricht sie nennt UND verneint. */
          if (feld === "zieleAus") {
            const letzteNachricht = { gespraech: (kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1) };
            /* Die Ablehnung muss DIESE Region treffen (24.11.2026): Bei "nicht
               lange fliegen, am liebsten Malle" stand eine Verneinung da und
               Malle auch, nur nicht zusammen. Sonst fragt der Kern nach. */
            const abgelehnt = Kern.ausschlussLesen(String(letzteNachricht.gespraech[0]?.content || "")).includes(id);
            if (id && (abgelehnt || listeBelegt)) ids.push(id);
            else if (id) {
              weg.push(id);
              // Genannt ist sie, nur ob abgelehnt, ist unklar: fragen (25.11.2026, "Malle scheidet aus")
              if (brauchbar && Werkzeugkasten.regionGenannt(letzteNachricht, id) && !(kern.lauf.ausschlussJetzt || []).includes(id)) kern.lauf.zielKonflikt = { id, zug: kern.lauf.zugSeit };
            }
            continue;
          }
          if (id && (Werkzeugkasten.regionGenannt(kern.lauf, id) || klarBeantwortet("ziel") || listeBelegt)) ids.push(id);
          else if (id) weg.push(id);
        }
        if (weg.length) { kern.notieren("ziel_verworfen", { ziele: weg, wo: feld }); Werkzeugkasten.merkeVerworfen(kern, feld, weg); }
        /* Dieselbe Regel wie beim einzelnen Ziel: Was der Richtung
           widerspricht, wird vorgemerkt statt gesetzt. Nur bei der
           Auswahl, nicht beim Ausschluss - wer eine Region ablehnt,
           widerspricht niemandem. */
        let nehmen = ids;
        if (feld === "zieleAuswahl" && ids.length) {
          const quer = ids.filter((id) => Werkzeugkasten.widersprichtRichtung(p, id, kern.lauf));
          if (quer.length && Werkzeugkasten.zielDazunehmen(kern, p, quer, geaendert)) {
            // Ausdruecklich dazugenommen: steht schon in p.zieleAuswahl
            continue;
          }
          if (quer.length) {
            nehmen = ids.filter((id) => !quer.includes(id));
            p.zieleVorgemerkt = quer;
            kern.notieren("ziel_vorgemerkt", { ziele: quer, richtung: p.richtung });
          } else delete p.zieleVorgemerkt;
        }
        /* Ein Ausschluss wird nur ergaenzt, nie geleert (03.11.2026).
           Der Kern liest abgelehnte Regionen inzwischen selbst mit
           (`regionenLesen`). Duerfte das Modell `zieleAus` mit einer
           leeren Liste ueberschreiben, waere die Ablehnung im naechsten
           Zug wieder weg - und zwar lautlos. Eine Auswahl darf das
           Modell weiter aufheben, das ist die Gegenrichtung. */
        if (feld === "zieleAus") {
          if (nehmen.length) {
            const zusammen = [...new Set([...(p.zieleAus || []), ...nehmen])];
            if (zusammen.length !== (p.zieleAus || []).length) setze(feld, zusammen);
          } else if (!roh.length && (p.zieleAus || []).length) {
            kern.notieren("ausschluss_nicht_geleert", { bleibt: p.zieleAus });
          }
        }
        /* Ergaenzen statt ersetzen (20.11.2026).
           ------------------------------------------------------------
           Im Lauf vom 20.11.2026 kamen Kapstadt und Mallorca zuerst
           richtig dazu - zusammen mit den kalten Regionen. Aber das
           Modell schickt `zieleAuswahl` in jeder spaeteren Antwort erneut,
           oft nur mit den Regionen, die die Person zuletzt GENANNT hat.
           Diese Zeile ersetzte dann die ganze Liste, und am Ende stand im
           Band nur noch "Ziel Kapstadt", die Suche lief ins Leere.

           Eine Region faellt deshalb nur noch weg, wenn die Person das
           sagt: ueber `zieleAus` ("nicht Kreta") oder mit einem Wort, das
           ersetzt ("nur noch", "statt", "lieber", "stattdessen"). Sonst
           kommt Neues dazu, und Vorhandenes bleibt. */
        else if (!roh.length) { setze(feld, []); delete p.zieleDazu; }
        else if (nehmen.length) {
          const letzteA = (kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)
            .map((n) => String(n.content || "")).join(" ");
          const ersetzt = /\bnur\s*(noch)?\b|\bstatt\b|stattdessen|\blieber\b|\bnicht mehr\b|\bausschlie(ß|ss)lich/i.test(letzteA);
          const bisher = Array.isArray(p.zieleAuswahl) ? p.zieleAuswahl : [];
          const neu = ersetzt ? [...new Set(nehmen)] : [...new Set([...bisher, ...nehmen])];
          // Ersetzt die Person die Liste, gilt nichts Dazugenommenes mehr, und
          // die neue Liste ist der Stand, mit dem spaetere Saetze vergleichen
          // (21.11.2026 - sonst "fallen ... weg, jetzt 1 statt 7")
          if (ersetzt) { delete p.zieleDazu; if (kern.lauf.richtungRegionen) kern.lauf.richtungRegionen = [...new Set(nehmen)]; }
          if (!ersetzt && bisher.length && neu.length > nehmen.length) kern.notieren("ziele_ergaenzt", { bisher: bisher.length, jetzt: neu.length });
          setze(feld, neu);
        }
      }
      /* Antwort auf die Regionsfrage nach dem Vergleich (22.11.2026): Was
         die Person nennt, kommt zur Auswahl von vorher dazu. */
      if (kern.lauf.regionVergleich?.gefragt && (a.ziel || (Array.isArray(a.zieleAuswahl) && a.zieleAuswahl.length))) {
        const neu = [...(a.zieleAuswahl || []), ...(a.ziel ? [String(a.ziel).toLowerCase()] : [])].filter((id) => typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[id]);
        if (neu.length) {
          p.zieleAuswahl = [...new Set([...kern.lauf.regionVergleich.vorher, ...neu])];
          p.zielId = null; p.zielOffen = false;
          geaendert.push("zieleAuswahl");
          kern.notieren("region_wahl_getippt", { dazu: neu });
          kern.lauf.regionVergleich = null;
          delete a.ziel; delete a.zieleAuswahl;
        }
      }
      /* Auswahl vor festem Ziel, Gebiete vollstaendig (22.11.2026).
         ----------------------------------------------------------------
         Gemeldet: "Hotel, Malle oder Asien" - das Modell schickte Mallorca
         als festes Ziel UND die Auswahl Mallorca/Krabi. Das feste Ziel
         gewann, gesucht wurde nur Mallorca, und von "Asien" fehlte Kyoto.
         Nennt die Nachricht mehrere Regionen, gilt die Auswahl; und was
         die Nachricht nennt (Namen, Laender, Kontinente), kommt dazu. */
      if (a.zieleAuswahl !== undefined && (p.zieleAuswahl || []).length) {
        const letzteZA = Werkzeugkasten.zusageTeil((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "", "ziel");   // ABSPRACHE
        const imText = Werkzeugkasten.zieleAusText(letzteZA, { locker: true }).filter((id) => !(p.zieleAus || []).includes(id));
        const fehlt = imText.filter((id) => !p.zieleAuswahl.includes(id));
        if (fehlt.length && imText.some((id) => p.zieleAuswahl.includes(id))) {
          p.zieleAuswahl = [...p.zieleAuswahl, ...fehlt];
          geaendert.push("zieleAuswahl");
          kern.notieren("ziele_ergaenzt_aus_text", { ziele: fehlt });
        }
        if (p.zielId && p.zieleAuswahl.length >= 2 && p.zieleAuswahl.includes(p.zielId) && a.ziel !== undefined) {
          kern.notieren("ziel_zugunsten_auswahl", { ziel: p.zielId, auswahl: p.zieleAuswahl.slice() });
          p.zielId = null; p.zielOffen = false;
          geaendert.push("zielId");
        }
      }
      /* Eine Region kann nicht gleichzeitig gewuenscht und abgelehnt sein.
         Die Ablehnung gewinnt: Sie ist die spaetere und deutlichere
         Aussage ("gerne Mallorca oder Kreta" ... "Kreta aber nicht"). */
      if (p.zieleAus?.length) {
        const aus = new Set(p.zieleAus);
        if (p.zielId && aus.has(p.zielId)) { p.zielId = null; geaendert.push("zielId"); }
        if (p.zieleAuswahl?.length) {
          const bleibt = p.zieleAuswahl.filter((id) => !aus.has(id));
          if (bleibt.length !== p.zieleAuswahl.length) { p.zieleAuswahl = bleibt; geaendert.push("zieleAuswahl"); }
        }
      }
      // "Offen" und "egal" nur, wenn die Person so etwas gesagt hat - auf
      // "hi" hatte das Modell sonst Ziel offen und Ueberblick gewuenscht
      // eingetragen, ohne dass jemand gefragt war
      const OFFEN = /(egal|offen|flexibel|nicht so wichtig|unwichtig|nicht festgelegt|festgelegt|keine ahnung|beides|beide|hauptsache|überrasch|ueberrasch|du entscheidest|such du|schauen|sehen|zeig|gucken|kein(e|en)? (rahmen|grenze|limit|vorstellung|besonderen|besondere)|nichts besonderes|noch nicht|erst ?mal|mal sehen|spielt keine rolle|unentschieden|nicht sicher|vorschl|beraten|überblick|ueberblick|eckdaten|möglichkeiten|moeglichkeiten|angebot|was es gibt|was gibt)/i;
      const offenGesagt = gesagt(OFFEN);
      const verworfen = [];
      for (const f of ["zielOffen", "artEgal", "preisEgal", "ausstattungEgal", "bewertungEgal", "strandEgal", "verpflegungEgal"]) {
        const EGAL_THEMA = { zielOffen: ["ziel"], artEgal: ["art"], preisEgal: ["preis"], ausstattungEgal: ["ausstattung", "gewichtung"], verpflegungEgal: ["verpflegung"], bewertungEgal: [], strandEgal: [] };
        if (a[f] === true && !offenGesagt && !steht(f, ...EGAL_THEMA[f]) && !Werkzeugkasten.ausChip(kern, f) && !(f === "artEgal" && Werkzeugkasten.belegGilt(kern, "artEgal", true, a.belege))) { delete a[f]; verworfen.push(f); }
      }
      // Antworten auf die Frage "schauen oder klaeren" und "selbst oder drei"
      // zaehlen nur, wenn die letzte Nachricht so etwas sagt - auf "Hotel"
      // hatte das Modell sonst "schauen" eingetragen
      if (a.weiter && !beantwortet("weiter") && !gesagt(/schau|seh(en)?\b|zeig|guck|los\b|klär|klaer|erst ?mal|eckdaten|angaben|weiter|noch (ein paar|mehr|etwas|was)|nur zu|gern|ja\b|nein\b|ok\b|passt/i, 1)) { verworfen.push("weiter"); delete a.weiter; }
      if (a.vorgehen && !beantwortet("vorgehen") && !gesagt(/selbst|selber|filter|drei|top|raussuch|\bsuch|\bsuchst\b|für mich|fuer mich|übernimm|uebernimm|vorschl|favorit|liste|schau|zeig|empfehl|wähl|waehl|aussuch/i, 1)) { verworfen.push("vorgehen"); delete a.vorgehen; }
      // Die Wahl "selbst oder drei" gibt es erst nach der Lage; vorher ist
      // "erst mal schauen" die Antwort auf "schauen oder klaeren" (weiter)
      // Wer gleich im ersten Satz "such mir drei raus" schreibt, hat die
      // Frage schon beantwortet. Vor der Lage gilt sie noch nicht (die
      // Person soll erst wissen, was es gibt), sie wird aber gemerkt -
      // sonst wird sie danach gefragt, was sie laengst gesagt hat.
      if (a.vorgehen && !kern.lauf.gesuchtMit) { kern.lauf.vorgehenFrueh = a.vorgehen; verworfen.push("vorgehen (vor der Lage)"); delete a.vorgehen; }
      if (a.weiter && kern.lauf.gesuchtMit) { delete a.weiter; }
      if (verworfen.length) kern.notieren("egal_verworfen", { felder: verworfen });
      if (a.zielOffen !== undefined && !p.zielId) setze("zielOffen", !!a.zielOffen);
      // Reiseart ("hauptsache warm", "ans Meer"): nur mit passendem Wort der
      // Person, dann bleiben nur die Regionen dieser Art in der Suche
      if (a.richtung && typeof Politik !== "undefined") {
        const th = (Politik.THEMEN || []).find((t) => t.id === a.richtung);
        const woerter = th ? [...(th.woerter || []), th.id] : [];
        /* Dieselbe Richtung noch einmal ist keine Aenderung (22.11.2026).
           Im Protokoll von Bens Lauf: Auf "9 Grad, aber Kapstadt ergaenzen"
           schickte das Modell "kalt" erneut mit. Der Kern rechnete die
           Regionen dann mit der alten Grenze neu ("Damit kommen Tirol, New
           York und Wien dazu - 7 statt 4") und gleich danach mit der neuen
           ("fallen weg - 4 statt 7"). Steht die Richtung schon, bleibt alles. */
        if (th && p.richtung === th.id && p.zieleErlaubt?.length) {
          kern.notieren("richtung_unveraendert", { richtung: th.id });
        } else if (th && gesagt(new RegExp(woerter.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i"), 99) || (th && steht("richtung", "ziel"))) {
          setze("richtung", th.id);
          p.zieleErlaubt = Werkzeugkasten.regionenFuerRichtung(th, p);
          kern.lauf.richtungMonat = p.monat || null;
          if (!p.zielId) p.zielOffen = true;
          Werkzeugkasten.auswahlNachRichtung(p);
          Werkzeugkasten.richtungAnsagen(kern, p);
        } else kern.notieren("richtung_verworfen", { richtung: a.richtung });
      }
      /* "Mir reicht es, wenn es 20 Grad sind."
         ----------------------------------------------------------------
         Wunsch des Nutzers am 30.09.2026: Nachdem der Agent gesagt hat,
         welche Regionen er als warm zaehlt und wie warm es dort ist, soll
         die Person die Grenze verschieben koennen. Damit ist "warm" keine
         feste Liste mehr, sondern eine Schwelle im gewaehlten Monat. */
      /* Die Antwort auf die eigene Frage zaehlt, auch ohne "Grad"
         (19.11.2026).
         ----------------------------------------------------------------
         Im Lauf vom 19.11.2026 fragte der Agent "Bei 16 Grad bleiben oder
         auf 20 gehen?", und Ben antwortete "Gerne bis 20 gehen und noch
         kappstadt mit aufnehmen". Die Sperre darunter verlangte das Wort
         "Grad" oder "°" in der Nachricht - es fehlte, also wurde die 20
         verworfen, und die kalten Regionen blieben, wie sie waren. Der
         Agent behauptete trotzdem, er habe Suedtirol, New York und
         Mallorca aufgenommen.

         Die Sperre bleibt fuer alles Uebrige (sonst setzt das Modell aus
         "zu zweit, 20 Naechte" eine Temperatur). Aber wenn die Frage nach
         der Grenze gerade offen steht und die Person genau eine der beiden
         angebotenen Zahlen nennt, ist nichts zu deuten. Dann liest der Kern
         die Zahl selbst - auch wenn das Modell sie gar nicht geschickt hat. */
      // `spanne` wird weiter oben gelesen, vor dem Ziel - siehe dort.
      const spanneZahl = spanne && a.mindestGrad != null
        && [spanne.weiter, spanne.grenze, ...(spanne.stufen || [])].includes(Math.round(Number(a.mindestGrad)));
      /* Regel A1 (26.11.2026, Ablehnungs-Inventar): "lieber erst ab 20",
         "darf auch 15 sein" - steht eine Temperatur-Richtung und die Zahl
         woertlich in der Nachricht, ist es die Gradgrenze. Vorher fiel sie
         ohne das Wort "Grad" still weg (18 von 30 Faellen). */
      const gradRichtung = a.mindestGrad != null && ["warm", "kalt"].includes(a.richtung || p.richtung)
        && new RegExp(`(^|[^0-9])${Math.round(Number(a.mindestGrad))}([^0-9]|$)`).test(Werkzeugkasten.zusageTeil(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "", "ziel"))
        && !/€|euro|n(ä|ae)cht|tage?\b|woche|person|leute|erwachsen|kind|zimmer|uhr|stern|meter|km\b|jahre|wir sind|zu (zweit|dritt|viert)/i.test(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "");
      if (a.mindestGrad != null && (gesagt(/grad|°/i, 1) || spanneZahl || gradNackt === a.mindestGrad || gradRichtung
        || (spanneEigen != null && spanneEigen === Math.round(Number(a.mindestGrad))))) {
        const g = Math.round(Number(a.mindestGrad));
        if (Number.isFinite(g) && g >= -20 && g <= 45) {
          setze("mindestGrad", g);
          if (p.richtung && typeof Politik !== "undefined") {
            const th2 = (Politik.THEMEN || []).find((t) => t.id === p.richtung);
            if (th2) {
              p.zieleErlaubt = Werkzeugkasten.regionenFuerRichtung(th2, p, { genau: true });
              geaendert.push("zieleErlaubt");
              Werkzeugkasten.auswahlNachRichtung(p);
              Werkzeugkasten.richtungAnsagen(kern, p);
            }
          }
        }
      }
      if (a.weiter) { setze("weiter", a.weiter); kern.notieren("weiter", { wahl: a.weiter }); }
      // Ein Monat nur, wenn die Person einen genannt hat (oder eine
      // Jahreszeit) - auf "hauptsache warm" hatte das Modell Oktober gesetzt
      // Eine Jahreszeit ("im Winter") ist noch kein Monat - dann fragt der
      // Agent nach dem Monat; "egal" darf er selbst aufloesen
      const monatGenanntJetzt = gesagt(/januar|februar|märz|maerz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|\bjan\b|\bfeb\b|\bokt\b|\bnov\b|\bdez\b/i, 1);
      /* Der Monat: Ausweg ueber das Modell, aber nur mit klarem Ja
         (17.11.2026).
         ----------------------------------------------------------------
         Hier liegt der teuerste gemessene Fehlgriff des Modells: Auf
         "hauptsache warm" setzte es Oktober, ohne dass jemand einen
         Monat genannt hatte. Deshalb ist die Huerde hier hoeher als bei
         den anderen Themen - `klarBeantwortet` verlangt "ja", nicht
         "teilweise". "Hauptsache warm" ist keine Antwort auf "welcher
         Monat", und ein Modell, das das mit "ja" quittiert, hat ein
         anderes Problem als eine Wortliste.

         Gesagt wird der Monat ohnehin (siehe relativAngesagt weiter
         unten) - ein falscher bleibt also nicht unbemerkt.

         Was der Kern WEITERHIN selbst rechnet, weil das Modell es nicht
         zuverlaessig kann: relative Angaben und Feiertage. Dort kennt
         der Kern den heutigen Tag, das Modell nicht. Das ist die Grenze
         zwischen beiden - Bedeutung gehoert dem Modell, Rechnen dem
         Kern. */
      if (a.monat && !p.monat && !klarBeantwortet("zeit")
        && !gesagt(/januar|februar|märz|maerz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|\bjan\b|\bfeb\b|\bokt\b|\bnov\b|\bdez\b|ostern|pfingsten|weihnachten|silvester|nächsten monat|naechsten monat|\d{1,2}\.\s*\d{1,2}\.|\d{4}-\d{2}|egal|gleich|such du|du entscheid|dein vorschlag|nimm/i)
        && !Werkzeugkasten.belegGilt(kern, "monat", a.monat, a.belege)) {
        kern.notieren("monat_verworfen", { monat: a.monat });
        Werkzeugkasten.merkeVerworfen(kern, "monat", a.monat);
        delete a.monat;
      }
      /* "In zwei Monaten" rechnet der Kern selbst aus - siehe
         relativerMonat. Das steht hinter der Pruefung oben, weil es
         keine Aufnahme aus dem Modell ist, sondern eine eigene: Die
         Angabe kommt von der Person, nur eben ohne Monatsnamen. */
      // Nur aus der Zusage lesen (ABSPRACHE)
      const zeitText = Werkzeugkasten.zusageTeil(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "", "zeit");
      const rel = Werkzeugkasten.relativeAngabe(zeitText);
      if (rel?.monat && !p.monat) {
        a.monat = rel.monat;
        /* Der genaue Anreisetag faellt nur bei runden Angaben weg.
           --------------------------------------------------------------
           "In zwei Monaten" heisst, dass die Person keinen Kalender vor
           sich hat. "In 70 Tagen" heisst das Gegenteil: Da hat jemand
           gerechnet und meint einen Tag. Also bleibt dort die Frage nach
           dem Anreisetag stehen. */
        if (rel.einheit !== "tage") kern.lauf.monatRelativ = true;
        kern.notieren("monat_relativ", { monat: rel.monat, einheit: rel.einheit, zahl: rel.zahl });
        /* Und der Agent sagt, was er daraus gemacht hat (17.11.2026).
           --------------------------------------------------------------
           Bisher wurde der Monat still gesetzt; die Person erfuhr ihn
           erst, wenn die Lage ihn nebenbei nannte. Wunsch des Nutzers vom
           16.11.: nicht zu schnell etwas annehmen, sondern sagen, wie es
           verstanden wurde, damit eine Korrektur moeglich ist, bevor
           darauf aufgebaut wird.

           Ueber annahmeOffen, damit der Satz seinen Grund mitfuehrt:
           Nennt die Person im selben Zug doch einen Monat, gilt er nicht
           mehr und faellt weg. */
        if (!kern.lauf.relativAngesagt) {
          kern.lauf.relativAngesagt = true;
          const name = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[rel.monat - 1] : String(rel.monat);
          (kern.lauf.annahmeOffen ||= []).push({
            thema: "zeit",
            text: `Das wäre ${name} - damit rechne ich erst mal. Wenn du einen anderen Monat im Kopf hast, sag Bescheid.`,
            felder: { monat: rel.monat },
          });
        }
      }
      /* Feiertage und Ferien (17.11.2026) - siehe ZEITANKER.
         ----------------------------------------------------------------
         Steht hinter der relativen Angabe: Wer "in 70 Tagen" sagt, hat
         gerechnet; das schlaegt ein nebenbei gefallenes "ueber Ostern".

         Ist der Monat eindeutig, wird er gesetzt und angesagt. Ist er es
         nicht - Schulferien sind Laendersache, "Winterferien" kann
         Januar oder Februar heissen -, wird NICHT geraten, sondern der
         Fahrplan fragt danach (monateAnsetzen). Lieber eine Frage zu
         viel als ein stillschweigend falscher Monat. */
      /* Das Genauere gewinnt (25.11.2026): "Sommerferien, erste Augustwoche"
         nennt den Monat - dann rechnet der Kern keinen anderen daraus. */
      const namensMonate = [...new Set((zeitText.toLowerCase().match(/[a-zäöüß]+/g) || []).map((w) => Object.keys(Werkzeugkasten.MONATSWORT).filter((x) => x.length >= 4 || x === "mai").find((x) => w === x || (x.length >= 5 && w.startsWith(x)))).filter(Boolean).map((x) => Werkzeugkasten.MONATSWORT[x]))];
      const monatGenauer = namensMonate.length === 1 && Number(a.monat) === namensMonate[0];
      const ank = !p.monat && !rel?.monat && !monatGenauer ? Werkzeugkasten.zeitanker(zeitText) : null;
      if (ank && !p.monat) {
        kern.notieren("zeitanker", { name: ank.name, monate: ank.monate, sicher: ank.sicher });
        if (ank.sicher) {
          a.monat = ank.monat;
          /* "Am Reformationstag" ist ein Tag, nicht nur ein Monat (22.11.2026) */
          const letzteF = zeitText;
          const festT = Werkzeugkasten.festerTag(letzteF);
          const festTagISO = festT ? `-${String(festT.monat).padStart(2, "0")}-${String(festT.tag).padStart(2, "0")}` : null;
          // Rechnen tut der Kern: ein relativer Tag schlaegt den des Modells
          if (festT?.gerechnet && a.anreise && !String(a.anreise).endsWith(festTagISO)) delete a.anreise;
          const festAnreise = festT && festT.monat === ank.monat && (festT.gerechnet || /\b(am|an|zum|ab)\b/i.test(letzteF))
            && (!a.anreise || String(a.anreise).endsWith(festTagISO));
          if (festAnreise && !a.anreise) {
            a.anreise = `2000-${String(festT.monat).padStart(2, "0")}-${String(festT.tag).padStart(2, "0")}`;
            kern.notieren("anreise_aus_feiertag", { name: festT.name });
          }
          if (!kern.lauf.relativAngesagt) {
            kern.lauf.relativAngesagt = true;
            const name = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[ank.monat - 1] : String(ank.monat);
            /* Ostern mit Datum (22.11.2026). Gemeldet: "an Ostern" ergab
               im Chat "Maerz merke ich mir" und vom Modell "Mallorca im
               April". Zwei Ursachen: Dieser Satz fiel weg, weil der Monat
               aus der Nachricht der Person stammt (annahmeGilt sperrt
               dann) - gerechnet hat ihn aber der Kern, also eigenesTun.
               Und ohne Datum wirkt "Maerz" wie ein Irrtum, weil Ostern
               meist im April liegt. Deshalb sagt der Satz, wann genau
               Ostern ist, und dass die Reise in den April reichen kann. */
            let text = `${ank.name} fällt dann auf ${name} - damit rechne ich erst mal. Wenn du einen anderen Monat im Kopf hast, sag Bescheid.`;
            if (ank.name === "Ostern") {
              const so = Werkzeugkasten.osterDatum(0), fr = Werkzeugkasten.osterDatum(-2);
              const lage = so.getDate() <= 10 ? "Anfang" : so.getDate() <= 20 ? "Mitte" : "Ende";
              const folge = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[(so.getMonth() + 1) % 12] : "";
              kern.lauf.zeitankerDatum = { name: "Ostern", jahr: so.getFullYear(),
                karfreitag: `${fr.getDate()}.${fr.getMonth() + 1}.`, ostersonntag: `${so.getDate()}.${so.getMonth() + 1}.` };
              text = `Ostern ist ${so.getFullYear()} schon ${lage} ${name}: Karfreitag ist der ${fr.getDate()}.${fr.getMonth() !== so.getMonth() && typeof MONATSNAMEN !== "undefined" ? ` ${MONATSNAMEN[fr.getMonth()]}` : ""}, Ostersonntag der ${so.getDate()}. ${name}. `
                + `Ich suche deshalb im ${name}${lage === "Ende" && folge ? ` - je nach Dauer reicht die Reise dann in den ${folge}` : ""}. Wenn du einen anderen Monat im Kopf hast, sag Bescheid.`;
            }
            if (festAnreise) {
              text = `${festT.name} ist am ${festT.tag}. ${name} - ich rechne mit Anreise an dem Tag. Wenn du anders planst, sag Bescheid.`;
            }
            (kern.lauf.annahmeOffen ||= []).push({
              thema: "zeit",
              eigenesTun: true,
              text,
              felder: { monat: ank.monat },
            });
          }
        } else {
          delete a.monat;
          Werkzeugkasten.monateAnsetzen(kern, p, ank.monate, "kern");
        }
      }
      const mehrere = Array.isArray(a.monate) ? [...new Set(a.monate.map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))] : [];
      /* Eine Jahreszeit ist keine Nennung mehrerer Monate (18.11.2026).
         ----------------------------------------------------------------
         Gemeldet aus Bens Durchlauf: Auf "ich wuerde gerne im Sommer
         verreisen" antwortete der Agent "Ich habe alle drei Monate
         verglichen - bei Auswahl und Preis unterscheiden sie sich kaum.
         Ich nehme Juni, den naechstgelegenen." Ben: "Hier war das vorher
         so, dass er gefragt hat: Sommer heisst fuer mich Juni, Juli oder
         August - welchen davon? Das macht sehr viel mehr Sinn."

         Der Weg dahin: Das Modell meldete `monate: [6,7,8]`, und
         `monateAnsetzen` setzt einen Vergleich mit `entscheiden: true`
         an - der Kern waehlt dann selbst. Gedacht ist das Feld fuer
         "Juli oder August", also eine echte Nennung.

         Wer eine Jahreszeit nennt, hat gerade etwas gesagt und bekommt
         die Frage nach dem Monat - dieselbe Regel, die weiter unten
         schon fuer `monatUeberlassen` gilt (jahreszeitJetztGenannt).
         Erst die ANTWORT darauf kann eine Abgabe sein. */
      const jzJetzt = gesagt(/sommer|winter|herbst|frühling|fruehling|frühjahr|fruehjahr/i, 1);
      if (mehrere.length >= 2 && jzJetzt && !monatGenanntJetzt) {
        kern.notieren("monate_aus_jahreszeit_verworfen", { monate: mehrere });
        delete a.monate;
        delete a.monat;
      } else if (mehrere.length >= 2) {
        delete a.monat;
        Werkzeugkasten.monateAnsetzen(kern, p, mehrere, "modell");
      } else if (a.monat && monatGenanntJetzt) {
        // Ein einzelner Monat ersetzt eine fruehere Auswahl mehrerer
        delete p.monate; delete p.monatAusVergleich;
      }
      setze("monat", a.monat);
      if (a.jahreszeit && Werkzeugkasten.JAHRESZEITEN[a.jahreszeit]) setze("jahreszeit", a.jahreszeit);
      /* Ein genannter Monat gilt - ein angesetzter Vergleich nicht mehr.
         Gemeldet am 03.10.2026: Nach "doch lieber im August" lief der
         vorher angesetzte Vergleich November bis Februar trotzdem, und
         der Kern schrieb "Dann nehme ich November". */
      if (a.monat && monatGenanntJetzt && kern.lauf.monatsvergleich) {
        kern.notieren("monatsvergleich_verworfen", { monat: a.monat });
        kern.lauf.monatsvergleich = null;
      }
      /* "Im Sommer." - "Juni, Juli oder August?" - "Egal."
         ----------------------------------------------------------------
         Am 27.09.2026 gemeldet: Danach fragte der Agent noch einmal. Das
         Modell sollte den ersten Monat der Jahreszeit nehmen, tat es
         nicht zuverlaessig, und selbst wenn - der erste Monat ist eine
         willkuerliche Wahl ohne Begruendung.

         Die Entscheidung gehoert jetzt dem Kern, nicht dem Modell: Er
         rechnet die drei Monate durch, nimmt den besten und sagt, woran
         es lag. Damit ist die Frage in jedem Fall erledigt, und die
         Person weiss, worauf sie widersprechen koennte. */
      if (!a.von && !p.von) {
        const jz = Werkzeugkasten.jahreszeitGenannt(kern.lauf);
        /* Der Kern entscheidet auch dann, wenn das Modell schon geraten hat.
           --------------------------------------------------------------
           Im ersten Anlauf stand hier `!a.monat`, und die Regel lief nie:
           Das Modell hatte auf "Egal" laengst Juli eingetragen. Im Chat
           stand dann "im Juli" - ohne ein Wort dazu, woher der Juli kam.
           Genau der Fall, den der Nutzer gemeldet hat.

           Wer die Wahl abgibt, bekommt sie also vom Kern getroffen, nicht
           vom Modell: mit gerechnetem Ergebnis und mit Begruendung. Hat
           die Person selbst einen Monat genannt, bleibt der stehen - dann
           greift die Regel nicht. */
        const monatGenannt = gesagt(/januar|februar|märz|maerz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|\bjan\b|\bfeb\b|\bokt\b|\bnov\b|\bdez\b|ostern|pfingsten|weihnachten|silvester/i, 1)
          // ... und jeder Feiertag, den der Kern selbst rechnet (25.11.2026: Himmelfahrt)
          || !!Werkzeugkasten.relativeAngabe(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "")?.monat
          || !!Werkzeugkasten.zeitanker(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "")
          // "irgendwann naechstes Jahr" grenzt ein, gibt aber nichts ab
          || gesagt(/\b(n(ä|ae)chste[smn]?|kommende[smn]?|dieses)\s+jahr\b|\b20[2-9]\d\b/i, 1);
        // Das Modell urteilt, das Muster faengt auf, was es uebersieht
        // "ne" auf "Hast du einen bestimmten Monat im Kopf?" (03.10.2026)
        const zeitGefragt = [kern.lauf.gefragt, kern.lauf.zuletztGefragt].includes("zeit");
        /* "Verpflegung ist egal" gibt nicht den Monat ab (26.11.2026,
           Reihenfolge-Test): Das "egal" muss sich auf die Zeit beziehen. */
        const THEMA_EGAL = /(verpflegung|essen|preis|budget|geld|hotel|ferienwohnung|unterkunft|art\b|flug|flughafen|region|ziel|land|ausstattung|bewertung|strand|zimmer|dauer|n(ä|ae)chte|klasse|temperatur|wetter)[^.!?]{0,25}\b(egal|gleich|offen)\b|\b(egal|gleich|offen)\b[^.!?]{0,12}\b(verpflegung|essen|preis|budget|hotel|ferienwohnung|flug|region|ziel|ausstattung|bewertung|strand|zimmer|dauer|klasse)/i;
        const ZEIT_WORT = /monat|wann|zeit|jahreszeit|termin|datum|sommer|winter|herbst|fr(ü|ue)hling/i;
        const andereEgal = gesagt(THEMA_EGAL, 1) && !gesagt(ZEIT_WORT, 1);
        const abgegeben = !andereEgal && (a.monatUeberlassen === true
          || (zeitGefragt && !p.monat && gesagt(/^\s*(ne+|nein|n[öo]e?|nicht wirklich|eigentlich nicht|noch nicht)\b/i, 1))
          || gesagt(/egal|gleich|such du|suchst du|du entscheid|dein vorschlag|nimm du|nimm einfach|weißt du|weisst du|was (du )?meinst|keine ahnung|weiß nicht|weiss nicht|wie du meinst|aussuchen|überlass|ueberlass|meisten|g[üu]nstigst|billigst|besten preis|beste[nr]? monat|am wenigsten|wo.*(frei|verf[üu]gbar|auswahl|m[öo]glichkeit)/i, 1));
        /* Ohne genannte Jahreszeit die naechsten vier Monate.
           --------------------------------------------------------------
           "Such du den guenstigsten Monat aus" ohne weitere Angabe waere
           sonst eine Sackgasse: kein Kandidatenfeld, also keine Wahl, also
           dieselbe Frage noch einmal. Vier Monate ab dem naechsten sind
           ein Zeitraum, den man ueberblickt, und decken jede Jahreszeit
           mindestens zur Haelfte ab. */
        const naechste4 = () => Array.from({ length: 4 }, (_, i) => ((new Date().getMonth() + 1 + i) % 12) + 1);
        const kandidatenMonate = jz ? jz.monate : naechste4();
        /* "Gerne im Sommer" ist eine Angabe, keine Abgabe.
           --------------------------------------------------------------
           Am 28.09.2026 setzte der Kern darauf sofort Juni und fragte nie
           nach dem Monat. Ursache war das Feld monatUeberlassen, das ich
           tags zuvor eingebaut hatte: Das Modell setzte es schon bei der
           Nennung der Jahreszeit, und der Kern entschied daraufhin.

           Wer eine Jahreszeit nennt, hat gerade etwas gesagt - und
           bekommt die Frage nach dem Monat. Erst die ANTWORT darauf kann
           eine Abgabe sein. Deshalb zaehlt die Abgabe nur, wenn die
           Jahreszeit nicht in derselben Nachricht steht. */
        const jahreszeitJetztGenannt = gesagt(/sommer|winter|herbst|frühling|fruehling|frühjahr|fruehjahr/i, 1);
        /* Ein genanntes Datum ist erst recht eine Angabe.
           --------------------------------------------------------------
           Nutzer am 29.09.2026: "boah gerne spaetestens am 03.12" - danach
           stand Oktober im Kasten und die Frage kam noch einmal. Das
           Modell hatte monatUeberlassen gesetzt, weil es die Frist nirgends
           ablegen konnte, und der Kern waehlte daraufhin selbst. Wer ein
           Datum nennt, hat geantwortet; dieselbe Regel wie bei der
           Jahreszeit. */
        const datumJetztGenannt = gesagt(Werkzeugkasten.TAG, 1);
        /* Ohne Jahreszeit keine "naechsten vier Monate" mehr (26.11.2026).
           Ben: "dass das einfach die naechsten 4 sind, macht fuer mich
           nicht so viel Sinn." Wer die Wahl abgibt, ohne eine Jahreszeit
           genannt zu haben, wird nach der Jahreszeit gefragt; deren Monate
           vergleicht der Agent dann sichtbar, und die Person waehlt. */
        const jzAntwort = !!kern.lauf.jahreszeitFrage && jahreszeitJetztGenannt;
        if (abgegeben && !jz && !datumJetztGenannt && !monatGenannt && !p.vonPerson?.monat) {
          kern.lauf.jahreszeitFrage = (kern.lauf.jahreszeitFrage || 0) + 1;
          kern.notieren("jahreszeit_gefragt", { mal: kern.lauf.jahreszeitFrage });
        } else if ((abgegeben || jzAntwort) && (!jahreszeitJetztGenannt || jzAntwort) && !datumJetztGenannt && !monatGenannt && !p.vonPerson?.monat) {
          kern.lauf.jahreszeitFrage = null;
          /* Sichtbar vergleichen, wenn er die Seite bedienen darf.
             ------------------------------------------------------------
             Der Kern koennte das Ergebnis in einer Millisekunde aus dem
             Katalog holen - und genau das war der Einwand des Nutzers:
             Man sieht es nicht. Also stellt der Agent die Liste selbst auf
             jeden Monat um, scrollt durch und sagt je Monat eine Zeile;
             entschieden wird danach, mit denselben Zahlen.

             Ohne Freigabe fuer die Seite bleibt die stille Rechnung. Sie
             ist dann nicht schlechter als vorher, nur unsichtbar - und
             eine Entscheidung ohne Begruendung waere das Schlechtere. */
          if (kern.darf("suchen") && STELLSCHRAUBEN.monatsvergleich !== false) {
            /* Der sichtbare Vergleich schlaegt die stille Annahme
               (06.11.2026).
               ----------------------------------------------------------
               Gemeldet: "Er hat gesagt, okay, dann empfehle ich Dezember,
               hat aber trotzdem fuer Januar, Maerz und so rausgesucht."

               Beides lief gleichzeitig. Der Fahrplan wird am Anfang des
               Zuges gebaut, und weil die Monatsfrage zweimal ohne Antwort
               geblieben war, griff dort ANNAHME.zeit: Sie rechnete den
               Monat still aus und legte den Satz "Ich nehme Dezember"
               bereit. Danach erst kam dieses Werkzeug und setzte den
               SICHTBAREN Vergleich an - der dieselbe Wahl noch einmal
               traf, nachdem die Liste ueber vier Monate gelaufen war.

               Fuer die Person las sich das wie ein Widerspruch, und sie
               hatte recht: Es war einer. Der Vergleich ist das Bessere -
               er zeigt, woher die Wahl kommt. Also tritt die Annahme ab,
               samt ihrem Satz; der Monat im Stand bleibt als vorlaeufiger
               stehen, damit ueberhaupt gesucht werden kann. */
            if (Werkzeugkasten.annahmeZuruecknehmen(kern, "zeit")) {
              kern.notieren("annahme_zurueckgenommen", { thema: "zeit", wegen: "monatsvergleich" });
            }
            // Vorlaeufig der erste Monat, damit ueberhaupt gesucht werden
            // kann. Der Vergleich laeuft danach und entscheidet endgueltig.
            if (!p.monat) { p.monat = kandidatenMonate[0]; kern.standAnzeigen(); }
            kern.lauf.monatsvergleich = { monate: kandidatenMonate.slice(), entscheiden: false };   // Regel: die Person waehlt (26.11.2026)
            kern.notieren("monatsvergleich_angesetzt", { jahreszeit: jz?.name || null, monate: kandidatenMonate });
          } else {
            const w = Werkzeugkasten.monatWaehlen(p, kandidatenMonate);
            // Nicht ueber setze(): Der Monat kommt vom Kern, nicht von der
            // Person - in vonPerson hat er nichts zu suchen.
            if (w && p.monat !== w.monat) { p.monat = w.monat; kern.standAnzeigen(); }
            if (w) {
              Werkzeugkasten.ableiten(kern, "monat", w.satz);
              kern.notieren("monat_abgeleitet", { jahreszeit: jz?.name || null, monat: w.monat, haeuser: w.anzahl, schnitt: w.schnitt });
            }
          }
        }
      }
      // Feste Daten nur, wenn die Person einen Tag genannt hat. Aus "im
      // Oktober" machte das Modell sonst einen Zeitraum - und die Maske
      // zeigte Daten, die nie jemand gesagt hat.
      if (a.von && a.bis) {
        /* Ein Zeitraum, der nicht in den gemerkten Monat gehoert, wird
           nicht uebernommen.
           --------------------------------------------------------------
           Gemeldet am 02.10.2026: Gesucht war Juni, im Stand standen
           danach der 1. bis 8. November. Der Monat kommt aus `p.monat`
           und kann das nicht gewesen sein - es war ein Wert des Modells,
           den niemand gegen den Rest gehalten hat. Hat die Person den
           anderen Monat selbst genannt, greift die Regel nicht: dann
           steht er oben ohnehin schon. */
        const monatDesDatums = new Date(a.von).getMonth() + 1;
        const passtZumMonat = !p.monat || !Number.isFinite(monatDesDatums) || monatDesDatums === p.monat;
        if (!passtZumMonat) {
          kern.notieren("datum_anderer_monat", { von: a.von, bis: a.bis, monat: p.monat });
          delete a.von; delete a.bis;
        } else if (gesagt(/\b\d{1,2}(?:\.|ten|ter|sten|ster)\s*(\d{1,2}\.?|[a-zäöü]{3,})|\d{4}-\d{2}-\d{2}|\b(vom|ab|am|zum)\s+\d{1,2}(?:\.|ten|ter|sten|ster|te)?(?!\d)/i)) {
          // Endungen ("am 8ten Maerz") seit dem 21.11.2026 - vorher fiel ein
          // solches Datum hier als "nicht gesagt" durch
          setze("von", a.von); setze("bis", a.bis);
          const n = Math.round((new Date(a.bis) - new Date(a.von)) / 86400000);
          /* Eine Dauer, die die Person selbst genannt hat, wird nicht aus
             einem Zeitraum neu gerechnet. Genau so wurden aus zwoelf
             Naechten sieben. */
          if (n > 0 && n < 60 && !a.naechte && !p.vonPerson?.naechte) setze("naechte", n);
          else if (n > 0 && n !== p.naechte && p.vonPerson?.naechte) {
            kern.notieren("dauer_nicht_ueberschrieben", { gesagt: p.naechte, ausZeitraum: n });
          }
          if (!a.monat) setze("monat", new Date(a.von).getMonth() + 1);
        } else {
          /* Das Datum gilt nicht - dann darf auch sein Monat nicht gelten,
             wenn die Person laengst einen genannt hat. Hier stand
             `if (!a.monat)`, und das prueft nur das Modell, nicht den
             Stand: Ein erfundener Novembertermin konnte so einen
             genannten Juni ueberschreiben. */
          kern.notieren("datum_verworfen", { von: a.von, bis: a.bis });
          if (!a.monat && !p.monat) setze("monat", new Date(a.von).getMonth() + 1);
          else if (!a.monat && p.monat && new Date(a.von).getMonth() + 1 !== p.monat) {
            kern.notieren("monat_nicht_ueberschrieben", { gemerkt: p.monat, ausDatum: new Date(a.von).getMonth() + 1 });
          }
        }
      }
      // Ohne feste Daten wird flexibel im Monat gesucht - keine Entscheidung
      // des Modells, sondern die einzige Lesart von "im Oktober"
      p.flexibel = !(p.von && p.bis);
      /* Auch hier genuegte irgendeine Zahl in den letzten drei Nachrichten
         (24.11.2026): "am 8. Juli" oder "zwei Freunde" oeffnete das Feld fuer
         erfundene 7 Naechte. Jetzt ein Wort fuer eine Dauer, genau diese Zahl
         in der letzten Nachricht oder eine Spanne ("vom 3. bis 10."). */
      const NACHTWORT = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, "zwölf": 12, zwoelf: 12, vierzehn: 14 };
      const nachtText = String(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "").toLowerCase();
      const nachtZahl = [...(nachtText.match(/\d+/g) || []).map(Number), ...(nachtText.match(/[a-zäöüß]+/g) || []).map((w) => NACHTWORT[w]).filter(Boolean)].includes(Number(a.naechte));
      const nachtSpanne = /\d/.test(nachtText) && /\bbis\b|\d\.?\s*[-–]\s*\d/.test(nachtText);
      const nachtGelesen = (() => { try { return Werkzeugkasten.SELBST_LESEN.dauer(Werkzeugkasten.zusageTeil(letzteRoh, "dauer").toLowerCase(), {}, Werkzeugkasten)?.naechte === Number(a.naechte); } catch { return false; } })();
      if (a.naechte && !p.naechte && !beantwortet("dauer") && !nachtZahl && !nachtSpanne && !nachtGelesen
        && !gesagt(/woche|\btage?n?\b|nächte|naechte|übernacht|uebernacht|wochenende|lang|kurz/i)) {
        kern.notieren("naechte_verworfen", { naechte: a.naechte });
        Werkzeugkasten.merkeVerworfen(kern, "naechte", a.naechte);
        delete a.naechte;
      }
      /* Keine Naechte aus der Antwort auf die Frage nach dem Anreisetag
         (21.11.2026). Gemeldet: Auf "Weisst du im Maerz schon einen
         genauen Anreisetag?" kam "89" - offensichtlich der 8. oder 9. -,
         und der Agent notierte 89 Naechte. Danach lief das Gespraech
         schief. Steht in der Antwort kein Wort fuer eine Dauer, gehoert
         die Zahl zum Tag; ist sie kein gueltiger Tag, fragt datumRueckfrage
         nach (lauf.tagUnklar). Ebenso gilt eine Dauer ueber 30 Naechte
         ohne ein solches Wort als nicht gelesen - buchbar sind hoechstens
         28 (Suchmaske). */
      if (a.naechte) {
        const letzte = (kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1).map((n) => String(n.content)).join(" ");
        const dauerWort = /n(ä|ae)cht|woche|tage\b|\btag\b|(ü|ue)bernacht/i.test(letzte);
        const tagGefragt = kern.lauf.gefragt === "anreise" || [1, 2, 3].includes(kern.lauf.datumFrage);
        if (!dauerWort && tagGefragt) {
          kern.notieren("naechte_verworfen", { naechte: a.naechte, grund: "antwort_auf_tagesfrage" });
          const zahl = letzte.match(/^\s*(\d{2,3})\s*\.?\s*$/);
          if (zahl && +zahl[1] > 31) kern.lauf.tagUnklar = zahl[1];
          delete a.naechte;
        } else if (!dauerWort && +a.naechte > 30) {
          kern.notieren("naechte_verworfen", { naechte: a.naechte, grund: "ueber_30" });
          delete a.naechte;
        }
      }
      if (a.naechte != null && +a.naechte > Werkzeugkasten.SEITE.naechteMax) {
        Werkzeugkasten.grenzeSagen(kern, "dauer", `Auf Voyara kann ich höchstens ${Werkzeugkasten.SEITE.naechteMax} Nächte am Stück suchen, ${a.naechte} gehen leider nicht.`);
        kern.notieren("naechte_verworfen", { naechte: a.naechte, grund: "ueber_seitengrenze" });
        delete a.naechte;
      }
      setze("naechte", a.naechte);
      /* Wer die Zahl der Reisenden lesen darf (09.11.2026)
         ==================================================================
         Hier stand eine Wortliste: Zahlen zu den Reisenden wurden nur
         uebernommen, wenn die letzte Nachricht eines von rund dreissig
         Woertern enthielt. "Ich und meine Freundin" stand darin, "Ich und
         meine Mutter" nicht - und damit wurde die richtige Angabe des
         Modells geloescht und der Agent fragte noch einmal.

         Gemeldet am 09.11.2026: "Man kann diese Aussagen mit ich und
         meine Mutter und so nicht abdecken im Kern. Es kann so viele
         unterschiedliche Sachen sein. Ich und mein Cousin, ich und mein
         Freund, ich und meine Freundesgruppe und so weiter. Und dann
         macht es schon nur Sinn, wenn das Modell da klug antwortet."

         Er hat recht, und die Liste war auch nie als Verstaendnis
         gedacht. Sie sollte EINEN Fehler abfangen: Aus "mit den Kindern"
         machte das Modell frueher zwei Kinder - eine unbestimmte Mehrzahl,
         aus der sich keine Zahl ergibt. Dafuer stand sie da, und dafuer
         bleibt sie, aber nur noch dort (siehe `unbestimmteMehrzahl` unten).

         Fuer alles andere entscheidet jetzt das Modell, und es sagt seit
         dem 06.11.2026 ausdruecklich zurueck, ob die Nachricht die offene
         Frage beantwortet hat (`frage_beantwortet`). Sagt es ja, nimmt der
         Kern die Zahl, ohne sie mit einem Regex zu ueberstimmen. Sagt es
         nichts oder etwas anderes, gilt wie bisher die Wortliste als
         zweiter Weg - dann hat niemand die Verantwortung uebernommen. */
      // "ich und mein(e) ..." sind zwei - wer auch immer (22.11.2026, Satzbank: "ich und meine Oma")
      const ZAHL = /\d|\bich und (mein|meine|meinem|meinen|meiner)\b|\b(ein|eine|einem|einen|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|zweit|dritt|viert|fünft|fuenft|sechst|kein|keine|ohne|allein|alleine|beide|zwilling|sohn|tochter|frau|mann|freundin|freund|partner|eltern|paar|erwachsene)\b/i;
      /* Korrektur nur ueber die Gesamtzahl (25.11.2026): "wir sind doch zu
         dritt, mein Bruder kommt mit". Standen Erwachsene und Kinder schon,
         ging die neue Zahl beim Nachrechnen verloren - still. */
      if (a.personenGesamt != null && a.erwachsene == null && a.kinder == null && p.erwachsene != null && p.kinder != null
        && a.personenGesamt !== p.erwachsene + p.kinder && a.personenGesamt - p.kinder >= 1 && a.personenGesamt <= 12
        && gesagt(/\d|\bzu\s+(zweit|dritt|viert|f(ü|ue)nft|sechst|siebt|acht)|\b(zwei|drei|vier|f(ü|ue)nf|sechs|sieben|acht)\b|kommt\s+(noch|auch|doch)|dazu\b/i, 1)
        && !gesagt(/kind|kids|sohn|s(ö|oe)hne|tochter|t(ö|oe)chter|baby|enkel|nichte|neffe|klein|\d+\s*(jahre|j\.)/i, 1)) {
        a.erwachsene = a.personenGesamt - p.kinder;
        kern.notieren("reisende_korrigiert", { gesamt: a.personenGesamt, erwachsene: a.erwachsene });
      }
      /* Eine sehr grosse Gruppe wird bestaetigt, nicht still uebernommen
         (24.11.2026): "55" ist meist ein Vertipper. Nur bei der Nachricht,
         in der die Zahl steht - das Ja danach gilt. */
      const letzteGr = String(kern.lauf.gespraech.filter((n) => n.role === "user").slice(-1)[0]?.content || "");
      for (const f of ["personenGesamt", "erwachsene", "kinder"]) {
        if (Number(a[f]) > 12 && new RegExp(`(^|\\D)${Number(a[f])}(\\D|$)`).test(letzteGr)) {
          kern.notieren("reisende_verworfen", { feld: f, wert: a[f], grund: "sehr_gross" });
          Werkzeugkasten.merkeVerworfen(kern, f === "personenGesamt" ? "erwachsene" : f, Number(a[f]));
          delete a[f];
        }
      }
      for (const f of ["personenGesamt", "erwachsene", "kinder"]) {
        if (a[f] != null && p[f === "personenGesamt" ? "personen" : f] == null
          && !gesagt(ZAHL, 1) && !gesagt(Werkzeugkasten.GRUNDLAGE.personen, 1) && !beantwortet("reisende", "kinderAlter")
          && !Werkzeugkasten.belegGilt(kern, f, a[f], a.belege)) {
          kern.notieren("reisende_verworfen", { feld: f, wert: a[f] });
          Werkzeugkasten.merkeVerworfen(kern, f === "personenGesamt" ? "erwachsene" : f, a[f]);
          delete a[f];
        }
      }
      /* Die unbestimmte Mehrzahl - der eine Fall, den die Liste oben
         wirklich abfangen sollte.
         ----------------------------------------------------------------
         "Mit den Kindern", "mit der Familie", "mit meinen Jungs": Dass
         Kinder dabei sind, steht fest, wie viele nicht. Eine Zahl, die
         trotzdem kommt, ist geraten - und sie landet in den Studiendaten,
         als haette die Person sie genannt. Gefragt wird also nach.

         Das gilt ab jetzt auch, wenn das Modell fuer seine Angabe
         einsteht: Hier geht es nicht darum, ob es die Frage verstanden
         hat, sondern darum, dass im Satz keine Zahl steckt, die es lesen
         koennte. "Ich und meine Mutter" ist davon nicht betroffen - dort
         faellt kein Wort ueber Kinder. */
      /* Ohne Wortgrenze am Ende: "mit den KindernN" ist derselbe Fall wie
         "mit den Kinder", und `\bkinder\b` traf die gebeugte Form nicht. */
      const MEHRZAHL = /\b(kinder|kids|famili|j(?:u|ü)ngs|m(?:ae|ä)dels|leute|freunde|kollegen|geschwister|enkel|clique|truppe|gruppe)/i;
      if (a.kinder > 0 && p.kinder == null && gesagt(MEHRZAHL, 1) && !gesagt(ZAHL, 1)) {
        kern.notieren("menge_unbestimmt", { feld: "kinder", wert: a.kinder });
        delete a.kinder;
        if (a.erwachsene != null && !gesagt(/\d|zwei|drei|vier|fünf|fuenf|erwachsene/i, 1)) delete a.erwachsene;
        // Auch die Gesamtzahl ist dann erfunden (25.11.2026, "mit der ganzen Familie" -> 4)
        if (a.personenGesamt != null && !gesagt(Werkzeugkasten.ZAHLWORT_RE, 1)) { kern.notieren("reisende_verworfen", { feld: "personenGesamt", wert: a.personenGesamt, grund: "unbestimmte_mehrzahl" }); delete a.personenGesamt; }
      }
      /* "4 oder mehr" ist keine Vier.
         ----------------------------------------------------------------
         Der Chip hiess bis zum 29.09.2026 "4 oder mehr", sein Text ging
         als Nachricht in den Chat, und das Modell nahm die einzige Zahl,
         die dastand. Im Kasten stand danach "4 Personen", ohne dass
         jemand das gesagt haette. Die Mengenangabe hat kein Feld, also
         darf die Zahl daneben nicht gelten - gefragt wird noch einmal.
         Faengt auch den Freitext "wir sind mindestens vier". */
      if (a.personenGesamt != null && gesagt(/oder mehr|mehr als|mindestens|aufwärts|aufwaerts|\bab \d/i, 1)) {
        kern.notieren("menge_unklar", { wert: a.personenGesamt });
        delete a.personenGesamt;
      }
      /* Ein Alter fuer jemanden, der schon gezaehlt ist (22.11.2026).
         ----------------------------------------------------------------
         Gemeldet: "ich und meine Freundin" -> 2 Erwachsene, dann "meine
         Freundin ist 17" - und das Modell machte daraus 2 Erwachsene und
         ein Kind, also drei Personen. Gemeint war: eine der beiden ist
         minderjaehrig. Nennt die Nachricht das Alter einer schon
         genannten Person ("meine Freundin ist 17", "einer davon ist noch
         16") und kommt niemand dazu, wird aus einem Erwachsenen ein Kind -
         die Gruppe bleibt gleich gross. */
      const vorErw = p.erwachsene, vorKind = p.kinder || 0;
      /* Gemischte Alter (24.11.2026).
         ----------------------------------------------------------------
         Gemeldet: "ich und meine zwei Maedels", "19 und 17" - das Modell
         schickte [19, 17], und der Kern warf die ganze Liste weg, weil eine
         Zahl ueber 18 dabei war. Steht zu jeder der gezaehlten Personen ein
         Alter da, ist nichts zu deuten: ab 18 erwachsen, darunter Kind. Nur
         wenn ALLE ab 18 sind, bleibt die Rueckfrage (Ben, 18.11.2026). */
      let gemischt = null;
      if (Array.isArray(a.kinderAlter) && a.kinderAlter.length) {
        const gross = a.kinderAlter.filter((x) => Number.isInteger(x) && x >= 18);
        const klein = a.kinderAlter.filter((x) => Number.isInteger(x) && x >= 0 && x < 18);
        const kinderzahl = a.kinder ?? p.kinder ?? null;
        if (gross.length && klein.length) {
          if (kinderzahl === klein.length) a.kinderAlter = klein;          // die Grossen sind schon als Erwachsene gezaehlt
          else if (kinderzahl === gross.length + klein.length) {
            const erw = a.kinder != null && a.erwachsene != null ? a.erwachsene : (p.erwachsene || 0);
            a.kinderAlter = klein;
            a.kinder = klein.length;
            a.erwachsene = erw + gross.length;
            a.personenGesamt = a.erwachsene + a.kinder;
            gemischt = { gross, klein };
            kern.notieren("alter_gemischt", { erwachsene: a.erwachsene, kinder: a.kinder, alter: klein });
          }
        }
      }
      /* Erwachsene genannt, kein Wort von Kindern: keine Kinder (Modell-
         Satzbank: "ich und zwei freunde" kam als erwachsene 3 ohne kinder,
         und danach fragte der Agent noch, ob Kinder dabei sind). */
      /* Seit dem 28.11.2026 nicht mehr (Ben: "wenn jemand nur Erwachsene
         nennt, dann finde ich es immer legitim, dass nochmal gefragt wird,
         ob auch Kinder dabei sind"). Schickt das Modell selbst 0 Kinder,
         gilt das; der Kern ergaenzt es nicht mehr. */
      const neuDazu = /\b(zus(ä|ae)tzlich|dazu|au(ß|ss)erdem|plus|komm(t|en) ((auch|noch|doch|jetzt|nun|ebenfalls|doch noch|auch noch) )?mit|f(ä|ae)hrt (auch|noch|doch) mit|ist (auch|noch|doch) dabei|noch (ein|eine|einen|zwei|drei) (kind|kinder|person|freund|freundin|sohn|tochter))\b/i;
      const altersNachtrag = /\b(mein|meine|meiner|meinem|meinen|der|die|das|einer|eine|eins|davon|er|sie)\b[^.!?]{0,40}\b(ist|sind|wird)\b[^.!?]{0,12}?\b(\d{1,2})\b/i;
      /* "unser Sohn kommt auch mit, er ist 5" - das Modell schickte nichts
         (zweiter Modell-Lauf). Ein Kind, das ausdruecklich dazukommt, mit
         genau einem Alter: der Kern traegt es ein. */
      if (a.kinder == null && !Array.isArray(a.kinderAlter) && p.kinder != null) {
        const letzteK = String((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "").toLowerCase();
        const mk = letzteK.match(/\b(sohn|tochter|kind|kleine[rn]?|enkel\w*|neffe|nichte)\b[^.!?]{0,30}\b(kommt|kommen)\s+(auch\s+|noch\s+)?mit\b[^.!?]{0,30}?\b(\d{1,2})\b/);
        if (mk && +mk[4] <= 17) {
          // Rueckfrage statt still eintragen (27.11.2026)
          Werkzeugkasten.kandidatMerken(kern, "reisende", { kinder: (p.kinder || 0) + 1, kinderAlter: [...(p.kinderAlter || []), +mk[4]], personen: (p.erwachsene || 0) + (p.kinder || 0) + 1 });
          kern.notieren("kind_dazu_rueckfrage", { alter: +mk[4] });
        }
      }
      // Nur das Alter geschickt (Modell-Satzbank): die Zahl der Kinder folgt daraus
      if (a.kinder == null && Array.isArray(a.kinderAlter) && a.kinderAlter.length && !(p.kinder || 0)
        && gesagt(altersNachtrag, 1) && !gesagt(neuDazu, 1)) {
        a.kinder = a.kinderAlter.length;
        kern.notieren("kinderzahl_aus_alter", { kinder: a.kinder });
      }
      if (a.kinder != null && a.kinder > (p.kinder || 0) && (p.erwachsene || 0) >= 2
        && (a.erwachsene == null || a.erwachsene === p.erwachsene)
        && gesagt(altersNachtrag, 1) && !gesagt(neuDazu, 1)) {
        const mehr = a.kinder - (p.kinder || 0);
        if (p.erwachsene - mehr >= 1) {
          a.erwachsene = p.erwachsene - mehr;
          if (p.personen != null) a.personenGesamt = p.personen;
          kern.notieren("erwachsener_wird_kind", { anzahl: mehr, erwachsene: a.erwachsene, kinder: a.kinder });
        }
      }
      setze("personen", a.personenGesamt);
      setze("erwachsene", a.erwachsene); setze("kinder", a.kinder);
      /* Aus einem Erwachsenen wurde ein Kind - das wird gesagt (22.11.2026,
         Drehbuch-Lauf): sonst fragte der Agent einfach weiter, und niemand
         sah, dass die Gruppe jetzt anders aussieht. */
      if (gemischt || (vorErw != null && p.erwachsene != null && p.erwachsene < vorErw && (p.kinder || 0) > vorKind
        && p.erwachsene + (p.kinder || 0) === vorErw + vorKind)) {
        const alter = (Array.isArray(a.kinderAlter) ? a.kinderAlter : []).filter(Number.isInteger);
        const e = p.erwachsene, k = p.kinder;
        (kern.lauf.annahmeOffen ||= []).push({ thema: "reisende", eigenesTun: true, felder: {},
          text: `Dann rechne ich mit ${e} ${e === 1 ? "Erwachsenem" : "Erwachsenen"} und ${k} ${k === 1 ? "Kind" : "Kindern"}${alter.length ? ` (${alter.join(", ")} Jahre)` : ""}.` });
      }
      // Das Alter der Kinder weiss nur die Person. Aus "mein suesser Bengel"
      // machte das Modell sonst ein einjaehriges Kind.
      /* Das Alter: Ausweg ueber das Modell (17.11.2026).
         ----------------------------------------------------------------
         Gemessen an sechs normalen Antworten auf "Wie alt sind die
         Kinder?" kam KEINE einzige an - auch "zwei und vier" nicht, weil
         die Zahlwoerter nicht in der Liste standen. Der Agent fragte
         danach noch einmal.

         Jetzt gilt hier dieselbe Regel wie bei den Reisenden seit dem
         09.11.: Sagt das Modell, dass die Person genau diese Frage
         beantwortet hat, zaehlt das. Die Wortliste bleibt als zweiter
         Weg fuer alles, wofuer niemand eingestanden ist. */
      /* Das Alter kommt von der Person, nicht aus einer Andeutung
         (korrigiert am 17.11.2026 nach Bens Durchlauf).
         ----------------------------------------------------------------
         Gemeldet: Auf "ich meine frau und meine zwei kleinen" stand im
         Kasten "2 Kinder (3, 5 J.)". Niemand hatte ein Alter genannt.

         Zwei eigene Fehler von diesem Mittag steckten darin:

         Erstens hatte ich `klein`, `gross`, `schule`, `kindergarten`,
         `kita`, `pubert` und die Zahlwoerter in die Wortliste
         aufgenommen. Damit schloss schon "die zwei kleinen" das
         Altersfeld auf - und der Wert kam vom Modell, also geraten.
         "Klein" ist kein Alter, "in der Schule" auch nicht. Dass daraus
         drei und fuenf wird, ist genau die Erfindung, gegen die diese
         Sperre gebaut wurde.

         Zweitens stand im Ausweg `beantwortet("kinderAlter",
         "reisende")` - damit schloss die Antwort auf die Frage nach den
         REISENDEN das Altersfeld auf. Wer sagt, wer mitkommt, sagt
         nichts ueber das Alter.

         Was bleibt: ein echtes Altersmerkmal im Satz (Ziffer, "Jahr",
         "jaehrig", Baby, Saeugling, Kleinkind, Schulkind, Teenager,
         Monate) - oder das Modell steht dafuer ein, dass die Person
         gerade die ALTERSFRAGE beantwortet hat. Dann zaehlt auch "zwei
         und vier", und genau darum ging es bei der Reparatur.

         Die Zahl der Kinder ist davon unberuehrt: "meine zwei kleinen"
         ergibt weiterhin zwei Kinder, das ist Bedeutung und gehoert dem
         Modell. Nur das Alter wird gefragt. */
      /* Eine Ziffer allein ist kein Alter (24.11.2026). Beim Nachspielen der
         alten Fehler gefunden: Geprueft wurden die letzten ZWEI Nachrichten
         auf irgendeine Ziffer - "10 Naechte" davor genuegte, und aus "meine
         zwei kleinen" wurden wieder 3 und 5 Jahre. Jetzt muessen genau die
         Alter dastehen, die das Modell meldet (oder ein Alterswort). */
      const altText = kern.lauf.gespraech.filter((n) => n.role === "user").slice(-2).map((n) => String(n.content)).join(" ; ")
        .replace(/\b(n(ä|ae)chste|diese|letzte|kommende)[smnr]?\s+jahr\w*/gi, " ")
        .replace(/\b\d+\s*(?=(kleine|kinder|kids|jungs|m(ä|ae)d|s(ö|oe)hne|t(ö|oe)chter|erwachsene|personen|leute|n(ä|ae)cht|tage|woche|euro|€|grad))/gi, " ");
      const altZahlen = (altText.match(/\d+/g) || []).map(Number);
      // Zahlwoerter zaehlen, wenn sie nicht direkt vor den Kindern stehen ("zwei Kinder")
      const altWoerter = (altText.toLowerCase().replace(/\b[a-zäöüß]+\s+(?=(kleine|kinder|kids|jungs|m(ä|ae)d|s(ö|oe)hne|t(ö|oe)chter|erwachsene|personen|leute|n(ä|ae)cht|tage|woche))/g, " ").match(/[a-zäöüß]{3,}/g) || [])
        .map((w) => Werkzeugkasten.selbstZahl(w)).filter((x) => x != null && x > 1);
      if (Array.isArray(a.kinderAlter) && !(p.kinderAlter || []).length
        && !beantwortet("kinderAlter")
        && !(a.kinderAlter.length && a.kinderAlter.every((x) => altZahlen.includes(Number(x)) || altWoerter.includes(Number(x))))
        && !/\bjahr|jährig|jaehrig|geboren|baby|säugling|saeugling|kleinkind|schulkind|teenager|monate/i.test(altText)
        && !Werkzeugkasten.belegGilt(kern, "kinderAlter", a.kinderAlter, a.belege)) {
        kern.notieren("alter_verworfen", { alter: a.kinderAlter });
        Werkzeugkasten.merkeVerworfen(kern, "kinderAlter", a.kinderAlter);
        delete a.kinderAlter;
      }
      /* Ein Alter ueber 18 heisst: Es sind keine Kinder (18.11.2026).
         ----------------------------------------------------------------
         Gemeldet aus Bens Durchlauf: Auf "ich und meine zwei jungs" las
         das Modell zwei Kinder. Auf die Altersfrage kam "28 und 34" -
         und der Agent fragte unbeirrt weiter: "Und wie alt sind die
         beiden? Sonst rechne ich vorlaeufig mit acht Jahren."

         Hier stand ein stiller Filter: Alles ueber 18 wurde aus der
         Liste geworfen, und uebrig blieb nichts. Damit galt das Alter
         als unbeantwortet, und die Frage kam wieder. Die Zahl, die die
         Person gerade genannt hatte, war die Information - sie wurde
         weggeworfen statt gelesen.

         Bens Erwartung: "Da haette er nochmal fragen muessen, meinst du
         mit zwei Jungs Kinder oder sind das Erwachsene?" Genau das
         passiert jetzt. Der Widerspruch wird vermerkt, die Rueckfrage
         stellt der Fahrplan (kinderErwachsenRueckfrage). */
      if (Array.isArray(a.kinderAlter) && a.kinderAlter.some((x) => Number.isInteger(x) && x >= 18)) {
        kern.lauf.alterZuHoch = a.kinderAlter.filter((x) => Number.isInteger(x) && x >= 18);
        kern.notieren("alter_zu_hoch", { alter: a.kinderAlter, kinder: p.kinder ?? null });
        delete a.kinderAlter;
      }
      if (Array.isArray(a.kinderAlter)) setze("kinderAlter", a.kinderAlter.filter((x) => Number.isInteger(x) && x >= 0 && x < 18).slice(0, 6));
      // Rechnen tut der Kern, nicht das Modell: "zu viert" und "2 Kinder"
      // ergibt 2 Erwachsene, ohne Nachfrage
      if (p.personen != null) {
        if (p.kinder != null && p.erwachsene == null) { p.erwachsene = Math.max(1, p.personen - p.kinder); geaendert.push("erwachsene"); }
        else if (p.erwachsene != null && p.kinder == null) { p.kinder = Math.max(0, p.personen - p.erwachsene); geaendert.push("kinder"); }
        /* Wer allein reist, reist ohne Kinder.
           --------------------------------------------------------------
           Am 28.09.2026 antwortete jemand auf "Wie viele seid ihr?" mit
           "1" und bekam zurueck: "Du reist also allein. Sind von den 1
           Kinder dabei?" - mit den Vorschlaegen "Ein Kind" und "Zwei
           Kinder". Das ist keine Ungeschicklichkeit im Satzbau, sondern
           eine Frage, die es nicht geben kann: Bei einer Person ist die
           Aufteilung bereits entschieden. Ein Kind bucht keine Reise. */
        else if (p.personen === 1 && p.erwachsene == null && p.kinder == null) {
          p.erwachsene = 1; p.kinder = 0;
          geaendert.push("erwachsene", "kinder");
        }
      }
      // "Meine Frau und ich", "zu zweit", "allein": ohne ein Wort zu Kindern
      // sind keine dabei - das fragt man nicht nach
      // Kosewoerter fuer Kinder. "Mein suesser Bengel" wurde sonst erst zu
      // einem einjaehrigen Kind und dann zu einem dritten Erwachsenen.
      // "familienhotel", "familienzimmer", "familienfreundlich" sind
      // Merkmale des Hauses, keine Aussage ueber Mitreisende - sonst fragte
      // der Agent nach "kein Familienhotel bitte" wieder nach den Kindern
      const KIND_WORT = /\bkind|sohn|tochter|baby|kids|jährig|jaehrig|\bfamilie\b|familienurlaub|familienreise|enkel|bengel|spross|sprössling|sproessling|racker|zwerg|wurm|nachwuchs|sohnemann|töchterchen|toechterchen|\bjunge\b|\bmädchen\b|\bmaedchen\b|kleine[rn]?\b|kurze[rn]?\b/i;
      const kindGesagt = gesagt(KIND_WORT, 2);
      // Eine schon geklaerte Zahl wird nie wieder aufgemacht
      if (kindGesagt && p.kinder == null && !(a.kinder > 0)) {
        // Ein Kind ist im Spiel, aber wie viele und wie alt, weiss nur die
        // Person - beide Zahlen bleiben offen, der Fahrplan fragt nach
        if (a.kinder === 0) delete a.kinder;
        if (a.erwachsene != null && !gesagt(/\d|zwei|drei|vier|fünf|fuenf|erwachsene/i, 1)) delete a.erwachsene;
        // Auch die Gesamtzahl ist dann erfunden (25.11.2026, "mit der ganzen Familie" -> 4)
        if (a.personenGesamt != null && !gesagt(Werkzeugkasten.ZAHLWORT_RE, 1)) { kern.notieren("reisende_verworfen", { feld: "personenGesamt", wert: a.personenGesamt, grund: "unbestimmte_mehrzahl" }); delete a.personenGesamt; }
        p.kinder = null;
        kern.notieren("kind_erkannt", {});
      }
      /* Seit dem 28.11.2026 nur noch "allein"/"nur ich" (Ben: nennt jemand nur
         Erwachsene, wird nachgefragt, ob Kinder dabei sind). "Meine Frau und
         ich", "zu zweit" oder "2 Erwachsene" setzen keine 0 Kinder mehr. */
      const paarGesagt = gesagt(/\ballein|alleine|nur ich\b|ohne kinder|keine kinder|kein kind/i)
        && !kindGesagt;
      if (p.erwachsene != null && p.kinder == null && a.erwachsene != null && paarGesagt) { p.kinder = 0; geaendert.push("kinder"); }
      if (p.personen != null && p.erwachsene == null && p.kinder == null && a.personenGesamt != null && paarGesagt) { p.erwachsene = p.personen; p.kinder = 0; geaendert.push("erwachsene", "kinder"); }
      if (p.erwachsene != null && p.kinder != null) p.personen = p.erwachsene + p.kinder;
      if (p.kinder === 0) p.kinderAlter = [];
      if (p.kinder > 0 && (p.kinderAlter || []).length > p.kinder) p.kinderAlter = p.kinderAlter.slice(0, p.kinder);
      /* Eine Frage nach dem Angebot ist keine Wahl (24.11.2026): "Wie viele
         Hotels bietet ihr an?" - sagt das Modell selbst, dass es eine Frage
         ist und die offene nicht beantwortet, gilt seine Art nicht. */
      if (a.typ && !p.artGenannt && a.nachricht_art === "frage" && !["ja", "teilweise"].includes(a.frage_beantwortet)
        && gesagt(/\b(wie\s*viele|wieviele|anzahl|anbiet\w*|bietet|im angebot)\b/i, 1)) {
        kern.notieren("art_verworfen", { typ: a.typ, grund: "frage_nach_angebot" });
        delete a.typ;
      }
      if (a.typ) { setze("typ", a.typ); p.artGenannt = true; p.artEgal = false; }
      /* "Ist mir egal" hiess bisher "dann Hotels".
         ----------------------------------------------------------------
         Hier stand `if (p.artEgal && !p.typ) p.typ = "hotel"` - der Agent
         suchte also in der Haelfte des Angebots weiter und sagte nichts
         dazu. Seit es den gemeinsamen Reiter gibt, bleibt typ leer und
         beides steht nebeneinander. */
      if (a.artEgal !== undefined && !p.artGenannt) { setze("artEgal", !!a.artEgal); if (p.artEgal) delete p.typ; }
      setze("zimmer", a.zimmer);
      // Geld gilt so, wie die Person es gesagt hat.
      // ------------------------------------------------------------------
      // "Insgesamt maximal 900 Euro fuers Hotel" wurde vom Modell in 225
      // Euro pro Nacht umgerechnet; die Umdeutung machte daraus ein
      // Gesamtbudget von 225, der Filter landete bei 48 Euro und es blieb
      // ein einziges Haus uebrig. Gerechnet wird deshalb nicht mehr: Der
      // Betrag aus der Nachricht zaehlt, und die Worte entscheiden, ob er
      // fuer die Nacht oder fuer den ganzen Aufenthalt gilt.
      /* Welche Lesart, entscheidet der Kern - mit derselben Regel, die
         auch gilt, wenn er den Betrag selbst aus der Antwort liest
         (`preisDeutung`). Vorher brauchte die Gesamt-Lesart ein Wort wie
         "insgesamt"; ein blankes "5000 Euro" blieb beim Modell, und das
         machte daraus 5.000 Euro pro Nacht - gemeldet am 02.10.2026.
         Jetzt entscheidet bei fehlendem Wort die Hoehe gegen die Daten. */
      if (a.maxPreis || a.budgetGesamt) {
        // Nur aus der Zusage (ABSPRACHE): "20 mehr" ist kein Betrag, das rechnet das Modell
        const letzteTexte = Werkzeugkasten.zusageTeil((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1).map((n) => String(n.content)).join(" "), "preis");
        const wert = letzteTexte ? Werkzeugkasten.betragAusText(letzteTexte) : null;
        const deutung = wert ? Werkzeugkasten.preisDeutung(wert, letzteTexte, p) : null;
        if (wert && deutung) {
          const anders = deutung.feld === "budgetGesamt" ? !!a.maxPreis : !!a.budgetGesamt;
          const zahlAnders = (a[deutung.feld] || null) !== wert;
          if (anders || zahlAnders) {
            kern.notieren("preis_gedeutet", { gesagt: wert, feld: deutung.feld, grund: deutung.grund,
              modellMaxPreis: a.maxPreis || null, modellBudget: a.budgetGesamt || null });
          }
          if (deutung.feld === "budgetGesamt") { a.budgetGesamt = wert; delete a.maxPreis; }
          else { a.maxPreis = wert; delete a.budgetGesamt; }
        }
      }
      setze("maxPreis", a.maxPreis); setze("budgetGesamt", a.budgetGesamt);
      if (a.maxPreis || a.budgetGesamt) p.preisEgal = false;
      if (a.maxStrandMeter != null) {
        /* Die Filterspalte kennt nur diese Stufen (29.11.2026). Gezaehlt und
           gefiltert wird mit derselben Stufe, und der Agent sagt, welche. */
        const km = Math.round(a.maxStrandMeter) / 1000, stufen = Werkzeugkasten.SEITE.strandStufen;
        const stufe = stufen.find((x) => x >= km - 1e-9);
        const wort = (x) => (x === 0.2 ? "direkt am Strand (bis 200 m)" : `bis ${String(x).replace(".", ",")} km`);
        if (stufe == null) Werkzeugkasten.grenzeSagen(kern, "wuensche", `Strandnähe kann ich auf der Seite höchstens als "bis 5 km" einstellen. Bei ${String(km).replace(".", ",")} km lasse ich den Filter weg.`);
        else {
          if (Math.abs(stufe - km) > 1e-9) Werkzeugkasten.grenzeSagen(kern, "wuensche", `Strandnähe kann ich auf der Seite nur als "direkt am Strand", "bis 1 km" oder "bis 5 km" einstellen. Ich nehme ${wort(stufe)}.`);
          setze("maxStrand", stufe);
        }
      }
      if (a.mindestbewertung != null) {
        const stufen = Werkzeugkasten.SEITE.bewertungStufen;
        if (!stufen) a.mindestbewertung = Math.round(+a.mindestbewertung * 10) / 10;   // Regler: eine Nachkommastelle
        else if (!stufen.includes(+a.mindestbewertung)) {
          const unter = stufen.filter((x) => x <= +a.mindestbewertung).pop();
          const z = (x) => String(x.toFixed(1)).replace(".", ",");
          if (unter == null) { Werkzeugkasten.grenzeSagen(kern, "wuensche", `Die Bewertung kann ich auf der Seite erst ab ${z(stufen[0])} einstellen. Ich lasse den Filter weg.`); delete a.mindestbewertung; }
          else { Werkzeugkasten.grenzeSagen(kern, "wuensche", `Die Bewertung kann ich auf der Seite nur ab ${stufen.map(z).join(", ab ")} einstellen. Ich nehme ab ${z(unter)}.`); a.mindestbewertung = unter; }
        }
      }
      setze("mindestbewertung", a.mindestbewertung); setze("mindestSterne", a.mindestSterne);
      // Der Anreisetag nur, wenn die Person einen Tag genannt hat - das
      // Modell setzte sonst schon beim "Zur Buchung" den 12. ein
      /* Der Anreisetag: Ausweg ueber das Modell (17.11.2026), aber die
         Strenge bleibt sinnvoll. Das Modell trug frueher ungefragt den
         12. ein, nur weil es zur Buchung ging - deshalb reicht ein
         beliebiger Satz nicht. Steht das Modell aber dafuer ein, dass
         die Person gerade DIESE Frage beantwortet hat ("gleich am
         Monatsanfang", "an einem Samstag"), gilt der Tag. */
      // Ein Feiertag mit festem Datum ist ein genannter Tag (22.11.2026)
      const festGesagt = Werkzeugkasten.festerTag((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "");
      if (a.anreise && !gesagt(Werkzeugkasten.TAG) && !beantwortet("anreise") && !festGesagt && !Werkzeugkasten.tagAusText(letzteRoh)
        && !Werkzeugkasten.belegGilt(kern, "anreise", a.anreise, a.belege)) {
        kern.notieren("anreise_verworfen", { anreise: a.anreise });
        Werkzeugkasten.merkeVerworfen(kern, "anreise", a.anreise);
        delete a.anreise;
      }
      /* Monat und Jahr kommen aus der Suche, nicht vom Modell - aus "16.
         Okt." wurde sonst gern der 16. des laufenden Monats.
         ------------------------------------------------------------------
         Der Tag wird aber nur dann in den gesuchten Monat gesetzt, wenn er
         auch dorthin gehoert. Nennt das Modell einen Tag in einem anderen
         Monat, war das bisher ein stilles Verschieben: Aus dem 1. November
         wurde der 1. Juni, ohne dass jemand davon erfuhr. Jetzt faellt der
         Wert weg, und wenn die Person wirklich einen anderen Monat meint,
         fragt der Kern danach (datumWiderspruch). */
      if (a.anreise) {
        const fw = Werkzeugkasten.flexWahl(p);
        const roh = String(a.anreise);
        const tag = parseInt(roh.slice(-2), 10);
        const monatDesTages = /^\d{4}-\d{2}-\d{2}$/.test(roh) ? new Date(roh).getMonth() + 1 : null;
        if (p.monat && monatDesTages && monatDesTages !== p.monat) {
          kern.notieren("anreise_anderer_monat", { anreise: roh, monat: p.monat });
          delete a.anreise;
        } else if (fw && tag >= 1 && tag <= 31) {
          a.anreise = `${fw.monat}-${String(tag).padStart(2, "0")}`;
        }
      }
      /* Fristen: nur, wenn in der Nachricht auch ein Datum steht.
         ----------------------------------------------------------------
         Dieselbe Regel wie beim Anreisetag - sonst traegt das Modell eine
         Grenze ein, die niemand genannt hat. Der Monat wird daraus
         abgeleitet, und die Ableitung wird gesagt, nicht stillschweigend
         gemacht. */
      for (const f of ["anreiseBis", "anreiseAb"]) {
        if (a[f] && !gesagt(Werkzeugkasten.TAG) && !beantwortet("anreise")) { kern.notieren("frist_verworfen", { feld: f, wert: a[f] }); delete a[f]; }
      }
      setze("anreiseBis", a.anreiseBis); setze("anreiseAb", a.anreiseAb);
      Werkzeugkasten.fristAbleiten(kern, p);
      setze("anreise", a.anreise);
      /* Aus dem genannten Tag werden feste Reisedaten.
         ----------------------------------------------------------------
         Bis zum 23.09.2026 blieb die Suche flexibel im Monat, auch wenn
         der Anreisetag feststand. Wer dann eine Empfehlung anklickte,
         stand auf der Hausseite vor einem gesperrten Buchungsknopf: "Im
         ganzen Monat frei, fuer die Buchung brauchen wir den Tag." Der
         Tag war laengst gesagt, nur nicht in der Suche. Jetzt traegt ihn
         die Maske, und alles dahinter rechnet mit echten Daten. */
      /* Auch wenn schon Daten stehen: Nennt die Person spaeter einen
         anderen Tag, muss der gelten. Bis zum 25.09.2026 stand hier
         `!(p.von && p.bis)`, und weil der Kern nach zwei vergeblichen
         Anlaeufen selbst einen Tag annimmt, wurde dann der 1. gebucht,
         obwohl "am 8. August" im Chat stand. Eine Annahme darf eine
         Aussage nie schlagen. */
      if (p.anreise && p.naechte && (!(p.von && p.bis) || p.von !== p.anreise)) {
        const ab = new Date(p.anreise);
        if (!Number.isNaN(ab.getTime())) {
          p.von = p.anreise;
          p.bis = new Date(ab.getTime() + p.naechte * 86400000).toISOString().slice(0, 10);
          p.flexibel = false;
          geaendert.push("von", "bis");
          kern.notieren("zeitraum_aus_anreise", { von: p.von, bis: p.bis });
        }
      }
      for (const f of ["preisEgal", "bewertungEgal", "strandEgal", "verpflegungEgal", "ausstattungEgal"]) if (a[f] !== undefined) setze(f, !!a[f]);
      /* "Geld ist egal" muss die Grenze wirklich wegnehmen.
         ----------------------------------------------------------------
         Am 30.09.2026 im Testlauf: Die Person sagte "ok geld ist egal",
         der Kern setzte preisEgal - und rechnete weiter mit den 45 Euro
         von vorher, weil `maxPreis` stehen blieb. Danach fand er
         weiterhin nichts und fragte dieselbe Frage noch einmal. Ein
         Flag, das nichts loescht, ist kein Flag, sondern eine Notiz. */
      if (p.preisEgal && (p.maxPreis || p.budgetGesamt)) {
        delete p.maxPreis; delete p.budgetGesamt;
        geaendert.push("maxPreis", "budgetGesamt");
        kern.notieren("preis_geloest", {});
      }
      /* "45 Euro pro Nacht pro Person" mal der Gruppe.
         ----------------------------------------------------------------
         Die Seite rechnet je Zimmer, die Person denkt je Kopf. Ohne die
         Umrechnung sucht der Agent bei vier Reisenden mit einem Viertel
         des Budgets - und findet nichts. Gesagt wird es auch, denn es ist
         eine Transferleistung. */
      /* Geprueft wird der Satz der Person, nicht das Feld des Modells.
         ----------------------------------------------------------------
         Den Betrag kann entweder das Modell setzen (haeufig: "45 Euro"
         ohne "hoechstens" faengt kein Muster) oder der Textleser in
         politik.js. Wer hier nur auf ein Feld schaut, deckt einen der
         beiden Wege nicht ab - also steht die Frage dort, wo beide
         vorbeikommen. */
      const proPerson = gesagt(/pro person|je person|pro kopf|pro nase|\bp\.\s?p\.|pro erwachsene[mn]?\b/i, 1);
      /* Nur einmal umrechnen (04.10.2026). Gemeldet: "50 € pro Person pro
         Nacht" wurde zu 800 € pro Nacht. budgetPruefen im Kern hatte schon
         50 × 4 = 200 gerechnet, und diese Stelle rechnete noch einmal mal
         vier. Hat der Kern umgerechnet (preisProPerson steht), bleibt es
         dabei; diese Stelle faengt nur, was der Kern nicht gesehen hat. */
      if (proPerson && (p.maxPreis || p.budgetGesamt) && !p.preisProPerson) {
        const koepfe = (p.erwachsene || 0) + (p.kinder || 0) || p.personen || 0;
        if (koepfe > 1 && !kern.lauf.preisProPersonGesagt) {
          kern.lauf.preisProPersonGesagt = true;
          const feld = p.maxPreis ? "maxPreis" : "budgetGesamt";
          const einzeln = p[feld];
          if (feld === "maxPreis") p.preisProPerson = einzeln;
          p[feld] = einzeln * koepfe;
          geaendert.push(feld);
          Werkzeugkasten.ableiten(kern, feld,
            `${einzeln} € pro Person, bei ${koepfe} Reisenden rechne ich also mit ${p[feld]} €${feld === "maxPreis" ? " pro Nacht" : " insgesamt"}.`);
        }
      }
      // Nur reduzierte Haeuser - ein Wunsch wie jeder andere, kein "egal"
      if (a.wlanInklusive !== undefined) { if (p.wlanInklusive !== !!a.wlanInklusive) geaendert.push("wlanInklusive"); p.wlanInklusive = !!a.wlanInklusive; }
      if (Array.isArray(a.wuensche)) {
        const ALIAS = { strand: "strandnah", meer: "strandnah", beach: "strandnah", kids: "kinderclub", kinder: "familie", spa: "wellness", bewertungen: "bewertung", essen: "essen",
          alkohol: "getraenke", drinks: "getraenke", bar: "getraenke", "getränke": "getraenke", entspannung: "ruhe", erholung: "ruhe",
          // 21.11.2026: "den alkohol und die kinderfreundlichkeit" - das
          // Modell schickte "kinderfreundlichkeit", das hier fehlte
          kinderfreundlichkeit: "familie", kinderfreundlich: "familie", familienfreundlichkeit: "familie",
          familienfreundlich: "familie" };
        // Ein Wunsch zaehlt nur, wenn die Person ein passendes Wort gesagt
        // hat (Wortlisten der Kriterien) - sonst wurde aus "warm" Strand und Pool
        const alt = new Set((p.kriterien || []).map((k) => k.id));
        const ids = [...new Set(a.wuensche.map((w) => ALIAS[String(w).toLowerCase()] || String(w).toLowerCase()))]
          .filter((w) => typeof Politik !== "undefined" && Politik.kriterium(w))
          .filter((w) => alt.has(w) || steht("wuensche", "gewichtung") || gesagt(new RegExp((Politik.kriterium(w).woerter || [w]).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i"), 99));
        /* Was die Seite nicht kann, wird gesagt - nicht verschluckt.
           --------------------------------------------------------------
           Gemeldet am 02.10.2026: "Wir muessen unseren Hund mitnehmen
           koennen. Und ich wuerde gerne in die Naehe von einem Weinfeld."
           Darauf kam "Gibt es sonst noch etwas, worauf ich achten soll?" -
           kein Wort dazu, dass das eine geht und das andere nicht. Wer
           einen Wunsch nennt und keine Antwort bekommt, nimmt an, er sei
           beruecksichtigt. */
        const unbekannt = [...new Set(a.wuensche.map((w) => String(w).trim()).filter(Boolean))]
          .filter((w) => {
            const id = ALIAS[w.toLowerCase()] || w.toLowerCase();
            return !(typeof Politik !== "undefined" && Politik.kriterium(id));
          });
        if (unbekannt.length) {
          kern.lauf.wunschOhneFeld = unbekannt.slice(0, 3);
          kern.notieren("wunsch_ohne_feld", { wuensche: unbekannt.slice(0, 3) });
        }
        p.kriterien = ids.map((id) => ({ id, gewicht: 1 }));
        geaendert.push("wuensche");
        Werkzeugkasten.getraenkeHinweis(kern, p);
        /* Hier setzte das Kriterium `strandnah` die Grenze maxStrand auf
           einen Kilometer. Ein "Strand waere schoen" in der offenen Frage
           war damit ein harter Ausschluss. Weg seit dem 19.11.2026 -
           Begruendung bei Politik.KRITERIEN. Wer den Strand zur Bedingung
           macht, sagt es, und dann setzt das Modell `maxStrand`. */
      }
      if (Array.isArray(a.ausstattung)) {
        /* Jedes Merkmal braucht ein Wort der Person.
           --------------------------------------------------------------
           Bis zum 02.10.2026 brauchte nur "direkt am Strand" einen Beleg,
           alles andere setzte das Modell frei. Gemeldet an diesem Tag: In
           der Uebersicht stand "Muss Parkplatz", und der Nutzer hatte nie
           von einem Parkplatz gesprochen - er hatte einen Hund erwaehnt.
           Ein Filter, den niemand gewollt hat, wirft Haeuser heraus, ohne
           dass jemand davon erfaehrt.

           Und andersherum: "Wir muessen unseren Hund mitnehmen koennen"
           war filterbar (petsAllowed steht an jedem Haus), stand aber
           nicht in der Liste und fiel deshalb unter den Tisch. Jetzt
           steht es drin. */
        /* Drei Merkmale dazu (09.11.2026): Whirlpool, Sauna und ein
           Sitzplatz im Freien. "Whirlpool" landete bisher beim Pool und
           "Hollywoodschaukel" nirgends - der Wunsch fiel still unter den
           Tisch, und in der Uebersicht stand nichts davon. */
        const WORT = {
          pool: /\bpool\b|schwimmbad|schwimmen|baden/i,
          whirlpool: /whirlpool|jacuzzi|sprudelbad|hot ?tub/i,
          sauna: /sauna|dampfbad|schwitz/i,
          garten: /garten|liegewiese|hollywoodschaukel|h(?:ä|ae)ngematte|sitzplatz im freien|drau(?:ß|ss)en sitzen|grill/i,
          spa: /spa|wellness|massage|therme/i,
          kidsClub: /kinderclub|kinderbetreuung|animation|betreuung|miniclub/i,
          familyFriendly: /famili|kinderfreundlich|mit (den )?kindern|kindgerecht/i,
          beachfront: /direkt am strand|erste reihe|strandlage|am strand liegen|direkt ans meer|direkt am meer/i,
          parking: /parkplatz|parken|stellplatz|garage|mit dem auto|eigenen wagen|mietwagen/i,
          restaurant: /restaurant|essen im haus|abendessen|halbpension|vollpension|kueche im haus/i,
          gym: /fitness|\bgym\b|sport|trainieren|kraftraum/i,
          seaView: /meerblick|blick aufs meer|blick auf das meer|seeblick|aufs wasser/i,
          petsAllowed: /hund|haustier|katze|vierbeiner|tier mitnehmen|mit dem tier/i,
        };
        const ERLAUBT = Object.keys(WORT);
        const gewollt = a.ausstattung.filter((x) => ERLAUBT.includes(x));
        /* Ausstattung: Ausweg ueber das Modell (17.11.2026).
           --------------------------------------------------------------
           Gemessen fielen vier von 23 Formulierungen durch, alle aus
           reinen Wortluecken: "mit Sauna" (Sauna fehlte bei Wellness),
           "strandnah", "fusslaeufig zum Strand", "abends im Haus essen".
           Wortlisten werden nie vollstaendig - deshalb gilt auch hier:
           Steht das Modell fuer die Antwort ein, zaehlt sie. */
        const deckt = beantwortet("wuensche", "ausstattung") || steht("ausstattung", "ausstattung", "gewichtung");   // die Themen im Schema, nicht die des Fahrplans
        const ohneBeleg = deckt ? [] : gewollt.filter((x) => !gesagt(WORT[x], 99));
        if (ohneBeleg.length) kern.notieren("ausstattung_verworfen", { felder: ohneBeleg });
        const belegt = deckt ? gewollt : gewollt.filter((x) => gesagt(WORT[x], 99));
        const schonMuss = new Set(p.ausstattung || []);
        const alsWunsch = Werkzeugkasten.ausChip(kern, "ausstattung") ? [] : belegt.filter((x) => !schonMuss.has(x)
          && Werkzeugkasten.nurWunsch(letzteRoh, x, kern.lauf.gefragtVorher, WORT[x]));
        if (alsWunsch.length && typeof Politik !== "undefined") {
          const da = new Set((p.kriterien || []).map((k) => k.id));
          const neu = alsWunsch.map((x) => Werkzeugkasten.WUNSCH_STATT_MUSS[x]).filter((id) => Politik.kriterium(id) && !da.has(id));
          if (neu.length) { p.kriterien = [...(p.kriterien || []), ...neu.map((id) => ({ id, gewicht: 1 }))]; geaendert.push("wuensche"); }
          kern.notieren("ausstattung_als_wunsch", { felder: alsWunsch });
        }
        const bedingung = belegt.filter((x) => !alsWunsch.includes(x));
        if (bedingung.length || !alsWunsch.length) { p.ausstattung = bedingung; geaendert.push("ausstattung"); }
      }
      /* Reisende fuer die Buchungsstrecke - aber nur, wenn die Zahl aufgeht.
         ----------------------------------------------------------------
         Gemeldet am 02.10.2026: "neben mir noch, Liana Mielicki
         (12.03.2008) und Paul Behrendt (12.02.2004)". Drei Reisende, zwei
         Namen. Der Agent trug Paul in das zweite Feld, liess das dritte
         leer und fragte danach nach "der dritten Person, also von dir" -
         obwohl die Person im ersten Feld stand. Der Nutzer: "Da muss er
         direkt, bevor er irgendwas macht, einmal fragen."

         Also: Stimmt die Zahl nicht, wird nichts eingetragen. Der Kern
         merkt sich den Widerspruch und fragt mit der Rechnung. */
      if (Array.isArray(a.reisende) && a.reisende.length) {
        const namen = a.reisende.map((x) => String(x).trim()).filter(Boolean);
        const personen = (p.erwachsene || 0) + (p.kinder || 0);
        if (namen.length && personen && namen.length !== personen) {
          kern.lauf.namenUnklar = { genannt: namen, noetig: personen };
          kern.notieren("namen_unklar", { genannt: namen.length, noetig: personen });
        } else if (namen.length) {
          p.reisendeNamen = namen;
          geaendert.push("reisende");
          kern.lauf.namenUnklar = null;
        }
      }
      /* Die Zimmerwahl gilt nur, wenn es das Zimmer im gewaehlten Haus
         wirklich gibt - sonst stuende ein Name im Stand, den die Kasse
         nicht kennt. */
      if (a.zimmerTyp) {
        const haus = typeof getItemById === "function" ? getItemById(kern.lauf.gewaehlt) : null;
        const treffer = (haus?.rooms || []).find((r) => String(r.name).toLowerCase() === String(a.zimmerTyp).trim().toLowerCase());
        if (treffer) { setze("zimmerTyp", treffer.name); p.zimmerFuer = kern.lauf.gewaehlt || null; kern.lauf.zimmerGefragt = true; }
        else kern.notieren("zimmer_verworfen", { genannt: a.zimmerTyp, haus: kern.lauf.gewaehlt || null });
      }
      setze("verpflegung", a.verpflegung);
      Werkzeugkasten.getraenkeHinweis(kern, p);
      /* Hier sagte der Kern bis zum 21.11.2026 "Zu Ferienwohnungen bietet
         Voyara leider keine Flüge an" und strich den Flug aus dem Stand.
         Seit Block F2 gibt es ihn auch zur Wohnung - die Grenze ist weg. */
      if (a.flug !== undefined) setze("flug", !!a.flug);
      /* Was die Person selbst zum Flug gesagt hat, faellt nicht durch.
         ----------------------------------------------------------------
         Gemessen im Lauf vom 18.11.2026, 23:00: Im ersten Satz stand
         "... bis 2000 Euro, ohne Flug." Das Modell schrieb dreizehn
         Felder in den Stand - `flug` war nicht dabei. Der Kern sah das
         Thema richtig als offen an und fragte "Soll ein Flug dazu
         gebucht werden?". Fuer die Person sah es aus, als waere ihre
         Angabe nicht angekommen.

         Weder `selbst_genannt` noch `frage_beantwortet` helfen hier:
         Beide schuetzen einen Wert, den das Modell geschickt hat, vor
         dem Kern. Hier hat das Modell gar keinen geschickt.

         Also liest der Kern es selbst - dieselbe Stelle und dieselbe
         Art wie bei `preis_gedeutet` und `zeitraum_aus_anreise`: aus der
         letzten Nachricht der Person, nur bei einer eindeutigen
         Wendung, nur wenn das Modell nichts gesetzt hat, und mit einem
         Ereignis in den Daten.

         Eng gehalten: "ohne Flug", "kein Flug", "nur die Unterkunft",
         "nur das Hotel" und "mit Flug", "Flug dazu". Kein blankes
         "Flug" - "wie teuer waere der Flug" ist keine Entscheidung.
         Bedeutung bleibt beim Modell; hier geht es um einen Satz, bei
         dem nichts zu deuten ist.
         Seit es den Flug auch zur Ferienwohnung gibt (21.11.2026), endet
         "hotel" und "wohnung" an der Wortgrenze: "nur Ferienwohnungen"
         oder "nur Hotels" sagt etwas ueber die Art, nichts ueber den Flug. */
      if (a.flug === undefined && p.flug == null) {
        const letzte = Werkzeugkasten.zusageTeil((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)
          .map((n) => String(n.content || "")).join(" "), "flug");   // ABSPRACHE
        const ohne = /\bohne\s+(den\s+)?flug|\bkein(en)?\s+flug|nur\s+(die\s+)?(unterkunft|uebernachtung|übernachtung)|nur\s+(das\s+)?hotel\b|nur\s+(die\s+)?(ferienwohnung|wohnung)\b|flug\s+brauch(e|en)?\s+(ich|wir)\s+(nicht|keinen)|selbst\s+anreisen|mit\s+dem\s+auto/i.test(letzte);
        const mit = /\bmit\s+flug|flug\s+(dazu|mit\s+dazu|dabei)|flug\s+(soll|bitte)\s+dazu|inklusive\s+flug|\bflug\s+inklusive/i.test(letzte);
        const lkF = kern.lauf.leseKonflikt;
        const streitF = lkF && lkF.zug === kern.lauf.zugSeit && lkF.feld === "flug";
        // Nur der reine Satz gilt sofort (27.11.2026); sonst Rueckfrage
        const reinF = /^\s*(ja,?\s*)?(ohne\s+(den\s+)?flug|kein(en)?\s+flug|mit\s+flug|flug\s+dazu|nur\s+(die\s+|das\s+)?(unterkunft|hotel))(\s+bitte)?\s*[.!]?\s*$/i.test(letzte);
        if (ohne !== mit && !streitF && reinF) {
          p.flug = mit;
          (p.vonPerson ||= {}).flug = true;
          kern.notieren("flug_vom_kern", { wert: mit, satz: letzte.slice(0, 80) });
        } else if (ohne !== mit && !streitF) {
          Werkzeugkasten.kandidatMerken(kern, "flug", { flug: mit });
          kern.notieren("flug_rueckfrage", { wert: mit, satz: letzte.slice(0, 80) });
        }
      }
      /* "Hamburg oder Koeln, je nachdem was billiger ist."
         ----------------------------------------------------------------
         Bis zum 27.09.2026 stand hier ein Muster, das Staedtenamen zaehlte.
         Das versteht nichts: Es haette bei diesem Satz zurueckgefragt,
         welcher denn - obwohl die Person die Entscheidung gerade an den
         Agenten abgegeben hat. Das Verstehen gehoert dem Modell (Feld
         flugAbEgal), die Entscheidung dem Kern: Er nimmt die guenstigste
         Verbindung und sagt, welche. */
      /* "gerne bei mir in der Naehe" ist nicht egal (25.11.2026). Das Modell
         trug flugAbEgal ein, der Kern nahm den guenstigsten - Duesseldorf
         statt Hamburg. Ohne Ort fragt er, wo die Person wohnt. */
      const naheText = String((kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "");
      if ((a.flugAbEgal || a.flugAb) && Werkzeugkasten.NAHE_FLUGHAFEN.test(naheText) && !Werkzeugkasten.flughaefenIm(naheText).length) {
        kern.notieren("flughafen_nahe", { egal: !!a.flugAbEgal, flugAb: a.flugAb || null });
        delete a.flugAbEgal; delete a.flugAb;
        kern.lauf.flugNaheOffen = !/wohn|komm\w* aus|\baus [A-ZÄÖÜ]|in der n(ä|ae)he (von|bei)|bei [A-ZÄÖÜ]/.test(naheText);
      }
      if (a.flugAb || a.flugAbEgal || a.flug === false) { kern.lauf.flugNaheOffen = false; kern.lauf.flugKorrektur = false; }
      if (a.flugAbEgal) { p.flugAbEgal = true; delete a.flugAb; }
      if (Array.isArray(a.flugAbAuswahl) && a.flugAbAuswahl.length && typeof Flug !== "undefined") {
        // Nur Flughaefen, die es gibt - ein Tippfehler darf die Auswahl
        // nicht auf null schrumpfen lassen
        const gueltig = a.flugAbAuswahl.map((x) => Flug.code(x)).filter(Boolean);
        /* Zwei genannte Flughaefen sind noch keine Abgabe.
           --------------------------------------------------------------
           Hier stand `p.flugAbEgal = true`: Wer "gerne Berlin oder
           Frankfurt" sagte, hatte damit angeblich die Wahl abgegeben, und
           der Kern nahm den guenstigeren. Nutzer am 30.09.2026: "Er hat
           wieder nur den erstgenannten genommen ... er soll sagen, du
           hast zwei Flughaefen genannt, auf welcher Basis soll ich mich
           entscheiden?"

           Jetzt merkt sich der Kern nur die Auswahl. Ob er selbst
           entscheiden darf, sagt weiterhin flugAbEgal - das setzt das
           Modell, wenn ein Kriterium dabeisteht ("je nachdem was billiger
           ist"). Sonst bleibt das Thema offen und er fragt, mit den
           Preisen beider Flughaefen als Entscheidungshilfe. */
        if (gueltig.length) { p.flugAbAuswahl = gueltig; geaendert.push("flugAbAuswahl"); }
      }
      /* "Beide behalten" ist eine Antwort, die kein Feld hat.
         ----------------------------------------------------------------
         Der Agent fragt bei zwei genannten Flughaefen, ob er auf den
         guenstigeren eingrenzen soll oder beide suchen. Sagt die Person
         "beide", ist das keine Wahl eines Flughafens, sondern die Wahl
         der Mehrfachsuche - und die steht seit dem 30.09.2026 auch in
         der Suchmaske zur Verfuegung. */
      if ((p.flugAbAuswahl || []).length > 1 && !a.flugAb
        && gesagt(Werkzeugkasten.MEHRERE_FLUGHAEFEN, 1)) {
        p.flugAb = p.flugAbAuswahl.join(",");
        p.flugAbEgal = false;
        geaendert.push("flugAb");
        kern.notieren("flughaefen_beide", { auswahl: p.flugAbAuswahl });
      }
      /* Die Frage nach dem naechsten Flughafen ist keine Wahl (22.11.2026,
         Satzbank): "der naechste von Lueneburg" - setzt das Modell dabei
         schon Hamburg, wurde es uebernommen, obwohl die Person nur gefragt
         hat. Steht in der Nachricht kein Flughafen, faellt der Wert weg; die
         Antwort des Modells ("Soll ich Hamburg nehmen?") bleibt. */
      // (seit dem 25.11.2026 zusammen mit "egal" oben, NAHE_FLUGHAFEN)
      setze("flugAb", a.flugAb); setze("flugKlasse", a.flugKlasse);
      /* Flugwuensche kommen vom Modell (27.11.2026). Hat der Kern dieselbe
         Nachricht anders gelesen, entscheidet die Person. */
      for (const f of ["flugStopps", "flugKoffer"]) {
        if (a[f] == null || !p.flug) continue;
        const kw = (kern.lauf.flugWunschKern || {})[f];
        if (kw != null && kw !== a[f]) {
          if (!(kern.lauf.leseKonflikt && kern.lauf.leseKonflikt.zug === kern.lauf.zugSeit)) kern.lauf.leseKonflikt = { feld: f, thema: "flug", kern: kw, modell: a[f], zug: kern.lauf.zugSeit };
          kern.notieren("kern_gegen_modell", { feld: f, kern: kw, modell: a[f] });
          continue;
        }
        if (p[f] !== a[f]) { p[f] = a[f]; (p.vonPerson ||= {})[f] = true; geaendert.push(f); }
        if (f === "flugKoffer" && typeof Flug !== "undefined") { try { Flug.set({ koffer: a[f] }); } catch { /* ohne Flugmodul */ } }
      }
      if (a.flugZeit && p.flug) {
        if (a.flugZeit === "egal") { if (!p.flugZeitEgal) { p.flugZeitEgal = true; delete p.flugZeit; geaendert.push("flugZeit"); } }
        else if (p.flugZeit !== a.flugZeit) { p.flugZeit = a.flugZeit; delete p.flugZeitEgal; (p.vonPerson ||= {}).flugZeit = true; geaendert.push("flugZeit"); }
      }
      if (a.flugAb) p.flugAbEgal = false;
      /* Ein unbekannter Name loescht nichts mehr (24.11.2026): Vorher wurde
         hier die Schreibweise des MODELLS geprueft und der schon richtig
         gelesene Wert des KERNS geloescht ("Duesseldorf"). Unbekanntes faellt
         jetzt schon in formAngleichen weg. */
      if ((a.flug !== undefined || a.flugAb || a.flugKlasse) && typeof Flug !== "undefined") {
        Flug.set({ mit: !!p.flug, ab: Flug.code(p.flugAb), klasse: p.flugKlasse || "economy" });
      }
      /* Zahl und Art aus dem Satz.
         ----------------------------------------------------------------
         "Such mir bitte 5 raus" und "hotel mit fruehstueck" trug das
         Modell nicht ein: Es legte die Verpflegung an und fragte danach,
         ob es ein Hotel sein soll - und legte drei statt fuenf Haeuser
         vor. Beides steht so klar im Satz, dass es nicht vom Modell
         abhaengen muss. */
      {
        const rohNachricht = (kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1).map((n) => String(n.content)).join(" ");
        const letzteNachricht = Werkzeugkasten.zusageTeil(rohNachricht, "art");   // ABSPRACHE: nur aus der Zusage
        const flugNachricht = Werkzeugkasten.zusageTeil(rohNachricht, "flug");
        const WORTZAHL = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6 };
        // Die Zahl muss zum Vorschlag gehoeren, nicht zu Naechten oder
        // Reisenden ("4 Naechte, zeig mir mal die Hotels" sind keine vier
        // Vorschlaege) - deshalb steht sie direkt davor oder direkt hinter
        // der Aufforderung.
        const m = letzteNachricht.match(/\b(\d|zwei|drei|vier|fünf|fuenf|sechs)\s+(?:(?:der|die|besten|beste|passende[nr]?|gute[nr]?)\s+){0,2}(?:vorschl\w*|h[äa]user|hotels|wohnungen|st[üu]ck|raus\w*)|\b(?:such|zeig|nenn|schlag)\w*\s+(?:(?:mir|uns|bitte|mal|die|besten)\s+){0,3}(\d|zwei|drei|vier|fünf|fuenf|sechs)\b/i);
        if (m && a.anzahlVorschlaege == null) {
          const roh = (m[1] || m[2] || "").toLowerCase();
          const n = WORTZAHL[roh] ?? parseInt(roh, 10);
          // Nur die reine Antwort ("5", "5 Vorschläge") gilt sofort (28.11.2026), sonst fragt der Kern
          if (Number.isFinite(n) && n >= 2 && n <= 6) {
            if (Werkzeugkasten.reinerWert(letzteNachricht)) a.anzahlVorschlaege = n;
            else { Werkzeugkasten.kandidatMerken(kern, "anzahl", { anzahlVorschlaege: n }); kern.notieren("anzahl_rueckfrage", { anzahl: n }); }
          }
        }
        /* Ein beilaeufiges Wort ist keine Entscheidung - aber es zaehlt.
           --------------------------------------------------------------
           Hier wurde jedes Vorkommen von "Hotel" als Festlegung gewertet.
           Am 28.09.2026 schrieb der Nutzer "in dem Monat, in dem die
           meisten HOTELS frei sind" - gemeint war der Monat, gelesen
           wurde eine Entscheidung ueber die Unterkunftsart.

           Sein Vorschlag, und er ist besser als beides: nicht stumm
           setzen, aber auch nicht so tun, als haette man nichts gehoert.
           Der Agent merkt sich das Wort und fragt gezielt nach - "du
           hattest vorhin Hotel geschrieben, nur Hotels oder auch
           Ferienwohnungen?". Das ist eine Frage weniger ins Blaue und
           eine Festlegung weniger hinter dem Ruecken.

           Ist die Art gerade gefragt worden, ist "Hotel" natuerlich eine
           Antwort und keine Nebenbemerkung. */
        if (!a.typ && !p.artGenannt) {
          const antwortAufArt = kern.lauf.gefragt === "art" || kern.lauf.zuletztGefragt === "art";
          /* "Auch Ferienwohnungen" heisst beides, nicht nur Ferienwohnungen.
             --------------------------------------------------------------
             Gemeldet am 02.10.2026, dreimal hintereinander im selben
             Gespraech: "Auch Ferienwohnungen" - "Okay, ich suche also
             sowohl nach Hotels als auch nach Ferienwohnungen. Du hattest
             vorhin Ferienwohnung geschrieben, soll ich nur danach suchen
             oder auch nach Hotels?" - "Auch Hotels" - und wieder dieselbe
             Frage.

             Zwei Fehler griffen ineinander. Erstens las der Kern das Wort
             "Ferienwohnung" im Satz und setzte `typ` darauf, obwohl davor
             "auch" stand - die Antwort bedeutete das Gegenteil. Zweitens
             setzte das nichts, woran `fertig.art` haengt (artGenannt oder
             artEgal), also galt die Art weiter als offen, und die Antwort
             der Person wurde selbst zum Ausloeser der naechsten Frage:
             Ihr Wort landete in `artErwaehnt`.

             Jetzt zuerst auf "beides" pruefen, dann auf "nur", und in
             jedem Fall festhalten, dass entschieden wurde. */
          /* "auch" nur direkt vor dem Wort (22.11.2026): In "ein Hotel auf
             Malle, auch gern Asien" meint "auch" das Ziel, nicht die Art. */
          const beides = /\b(beide[sn]?|sowohl)\b/i.test(letzteNachricht)
            || /\bauch\s+(gern(e)?\s+)?(ein(e|en)?\s+)?(hotels?|ferienwohn\w*|fewo|apartments?|ferienh(a|ä)us\w*)/i.test(letzteNachricht)
            || /(hotels?|ferienwohn\w*)\s+(oder|und|bzw\.?)\s+(ferienwohn\w*|hotels?)/i.test(letzteNachricht)
            || (antwortAufArt && /^\s*(egal|alles|beides|ist (mir )?egal)\b/i.test(letzteNachricht));
          /* Eine Frage nach dem Angebot ist keine Erwaehnung (21.11.2026).
             Gemeldet: "Erstmal wuerde ich gerne wissen, wie viele Hotels
             ihr anbietet?" - und spaeter "Du hattest Hotel erwaehnt, soll
             ich nur nach Hotels suchen?". Gefragt war nach der Groesse des
             Katalogs, nicht nach der eigenen Reise. Nur diese Fragen sind
             ausgenommen; "ein Hotel am Strand waere schoen" zaehlt weiter. */
          // Auch direkt nach der Artfrage, wenn das Modell selbst "Frage" meldet (24.11.2026)
          const frageNachAngebot = (!antwortAufArt || (a.nachricht_art === "frage" && !["ja", "teilweise"].includes(a.frage_beantwortet))) && (/\b(wie\s*viele|wieviele|anzahl|anbiet\w*|bietet|im angebot)\b/i.test(letzteNachricht) || Werkzeugkasten.istSachfrage(letzteNachricht));
          const nennt = frageNachAngebot ? null : /\bhotels?\b/i.test(letzteNachricht) ? "hotel"
            : (/ferienwohnung|ferienhaus|fewo|apartment|appartement/i.test(letzteNachricht) ? "apartment" : null);
          if (nennt && beides) {
            if (antwortAufArt && Werkzeugkasten.reinerWert(letzteNachricht)) { p.artEgal = true; p.artGenannt = true; delete p.typ; delete p.artErwaehnt; }
            else if (antwortAufArt) { Werkzeugkasten.kandidatMerken(kern, "art", { artEgal: true, artGenannt: true, typ: null }); kern.notieren("art_rueckfrage", { beides: true }); }
            else p.artErwaehnt = nennt;
          } else if (nennt) {
            /* Direkt in den Stand, nicht ueber `a`.
               ------------------------------------------------------------
               `a.typ` wird weiter oben gelesen ("if (a.typ)"), eine
               Zuweisung hier kommt zu spaet und verpufft. Nachgemessen am
               06.10.2026: Auf "Nur Hotels, mit Flug" blieb artEgal stehen
               und typ leer - der Stand sagte "beides", obwohl die Person
               sich gerade entschieden hatte. */
            /* Nur das einzelne Wort ("Hotel", "eine Ferienwohnung") entscheidet
               der Kern selbst (28.11.2026). Steht mehr da und schweigt das
               Modell, fragt er: "Habe ich dich richtig verstanden: ein Hotel?" */
            if (antwortAufArt && Werkzeugkasten.reinerWert(letzteNachricht)) { setze("typ", nennt); p.artGenannt = true; p.artEgal = false; delete p.artErwaehnt; }
            else if (antwortAufArt) { Werkzeugkasten.kandidatMerken(kern, "art", { typ: nennt, artGenannt: true, artEgal: false }); kern.notieren("art_rueckfrage", { typ: nennt }); }
            else p.artErwaehnt = nennt;
          } else if (antwortAufArt && beides && !frageNachAngebot) {
            // "Beides" allein, ohne das Wort - auch das ist eine Antwort (nur rein, sonst Rueckfrage, 28.11.2026)
            if (Werkzeugkasten.reinerWert(letzteNachricht)) { p.artEgal = true; p.artGenannt = true; delete p.typ; delete p.artErwaehnt; }
            else { Werkzeugkasten.kandidatMerken(kern, "art", { artEgal: true, artGenannt: true, typ: null }); kern.notieren("art_rueckfrage", { beides: true }); }
          }
        }
        // "ohne Flug" stand im Satz, kam aber nicht im Stand an - der Agent
        // fragte danach noch einmal nach dem Flug.
        if (a.flug === undefined && p.flug == null) {
          // Nur der reine Satz gilt sofort (27./28.11.2026), sonst fragt der Kern
          const nein = /ohne flug|kein flug|nicht fliegen|mit dem auto|fahren wir|selbst anreisen|eigene anreise/i.test(flugNachricht);
          const ja = /mit flug|flug dazu|fliegen wir|wir fliegen|flug mitbuchen/i.test(flugNachricht);
          const wert = nein === ja ? null : ja;   // beides oder nichts: offen
          const reinFl = /^\s*(ja,?\s*)?(ohne\s+flug|kein(en)?\s+flug|mit\s+flug|flug\s+dazu)(\s+bitte)?\s*[.!]?\s*$/i.test(flugNachricht);
          if (wert !== null && reinFl) a.flug = wert;
          else if (wert !== null && !(kern.lauf.leseKonflikt && kern.lauf.leseKonflikt.zug === kern.lauf.zugSeit && kern.lauf.leseKonflikt.feld === "flug")) {
            Werkzeugkasten.kandidatMerken(kern, "flug", { flug: wert });
            kern.notieren("flug_rueckfrage", { wert });
          }
        }
      }
      // Hat der Kern eine unklare Zahl erkannt ("55"), fragt er nach -
      // das Modell darf sie nicht still eintragen (21.11.2026)
      if (a.anzahlVorschlaege != null && kern.lauf.anzahlUnklar) {
        kern.notieren("anzahl_modell_verworfen", { wert: a.anzahlVorschlaege });
        delete a.anzahlVorschlaege;
      }
      if (a.anzahlVorschlaege != null) {
        const [amin, amax] = Werkzeugkasten.SEITE.anzahl;
        const n = Math.max(amin, Math.min(amax, a.anzahlVorschlaege));
        if (n !== a.anzahlVorschlaege) Werkzeugkasten.grenzeSagen(kern, "anzahl", `Ich stelle dir ${amin} bis ${amax} Häuser zusammen, ${a.anzahlVorschlaege} gehen nicht. Ich nehme ${n}.`);
        if (n !== p.anzahlVorschlaege) { setze("anzahlVorschlaege", n); kern.notieren("anzahl_vorschlaege", { anzahl: n }); }
      }
      if (a.beratung) { setze("beratung", a.beratung); kern.notieren("beratung", { wahl: a.beratung }); }
      if (a.vorgehen) { setze("vorgehen", a.vorgehen); kern.notieren("vorgehen", { wahl: a.vorgehen, freigabe: kern.freigabe(), anzahl: p.anzahlVorschlaege || 3 }); }
      /* Kein abgeleiteter Nachtpreis mehr.
         ----------------------------------------------------------------
         Hier wurde aus einem Gesamtbudget ein Preis pro Nacht gerechnet,
         damit der Agent den Nachtregler ziehen konnte. Die Rechnung liess
         Zimmer- und Verpflegungsaufschlag und den Flug weg, waehrend
         `Auswahl.pruefe` mit dem echten Gesamtpreis filtert. Die Folge war
         eine Liste, die weder zur Aussage noch zur Zaehlung passte. Seit
         es den Gesamtregler gibt, geht die Grenze dorthin, wo sie
         hingehoert. */
      Werkzeugkasten.kernWerteSichern(kern, kernWerte);
      kern.standAnzeigen();
      // Was gerade neu hereinkam - der Kern prueft danach, ob das Modell
      // es auch aufgenommen hat
      if (typeof Absicherung !== "undefined") Absicherung.herkunftVermerken(kern, vorStand);
      kern.lauf.zuletztGemerkt = [...new Set([...(kern.lauf.selbstGelesen || []), ...geaendert])];
      /* Was von der Person kommt, ist unantastbar.
         ----------------------------------------------------------------
         Am 27.09.2026 sagte jemand "Mit Flug", nannte auf die Frage nach
         dem Flughafen "Koeln oder Hamburg" und fragte dann "was meinst
         du?". Weil das Thema damit zweimal offen geblieben war, griff die
         Annahme - und die lautete fuer flugAb "dann lass den Flug weg".
         Der Agent ging auf die Seite und waehlte den Flug ab, den die
         Person ausdruecklich gewollt hatte.

         Der Fehler war nicht die eine Annahme, sondern dass Annahmen
         ueberhaupt etwas anfassen durften, das gesagt worden war. Jetzt
         steht in vonPerson, welche Felder aus dem Gespraech stammen, und
         keine Annahme schreibt darauf. */
      /* Schickt das Modell keine Art, ist eine Frage ohne Fragezeichen
         trotzdem eine Frage (28.11.2026, Ben: "erstmal will ich wissen was
         hier bei euch ist wenn mein flug ausfaellt" - kein FAQ, dafuer
         "Entschuldige, das habe ich nicht sicher verstanden"). */
      const rohArt = String([...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
      kern.lauf.nachrichtArt = ["antwort", "anweisung", "frage", "einwand", "unklar", "sonstiges"].includes(a.nachricht_art)
        ? a.nachricht_art : (/\?\s*$/.test(rohArt) || Werkzeugkasten.FRAGE_OHNE_ZEICHEN.test(rohArt) ? "frage" : "antwort");
      // Das Modell hat einen FAQ-Eintrag erkannt: gilt als Frage, das FAQ wird nachgeschlagen (28.11.2026)
      kern.lauf.faqEintrag = null;
      if (a.faq_eintrag && Werkzeugkasten.faqListe().some((e) => e.id === a.faq_eintrag)) {
        kern.lauf.faqEintrag = { id: a.faq_eintrag, zug: kern.lauf.zugSeit };
        if (kern.lauf.nachrichtArt === "antwort" && !["ja", "teilweise"].includes(a.frage_beantwortet)) kern.lauf.nachrichtArt = "frage";
      }
      /* Die Rueckmeldung des Modells zur offenen Frage. Fehlt sie, wird
         nichts geraten: `null` heisst "keine Auskunft", und der Kern
         faellt auf seine alte Zaehlung zurueck (siehe `offeneAntwort`). */
      kern.lauf.frageBeantwortet = ["ja", "teilweise", "nein_klaert_noch", "nein", "keine_frage_offen"].includes(a.frage_beantwortet)
        ? a.frage_beantwortet : null;
      // Und sofort auswerten: Der Fahrplan weiter unten in diesem Werkzeug
      // liest den Zaehler schon.
      kern.antwortWerten?.();
      p.vonPerson = p.vonPerson || {};
      for (const f of geaendert) p.vonPerson[f] = true;
      /* Eine Annahme aus derselben Runde faellt weg, wenn die Person das
         Thema gerade selbst beantwortet hat (22.11.2026, Drehbuch-Lauf).
         Nach zwei Fragen nach der Art nahm der Kern zu Beginn der Runde
         "beides" an; die Antwort "in ein Hotel" kam in derselben Runde.
         Die Annahme war damit hinfaellig, ihre Sperre der ersten Suche
         (annahmeFrisch) blieb aber stehen - es kam nur "Alles klar." */
      const THEMA_FELDER = { art: ["typ", "artEgal", "artGenannt"], zeit: ["monat", "von", "anreise"], reisende: ["erwachsene", "kinder", "personen"], kinderAlter: ["kinderAlter"] };
      for (const [thema, felder] of Object.entries(THEMA_FELDER)) {
        if ((kern.lauf.uebersprungen || {})[thema] && felder.some((f) => geaendert.includes(f))) {
          Werkzeugkasten.annahmeZuruecknehmen(kern, thema);
          if (kern.lauf.annahmeFrisch && kern.lauf.annahmeFrisch === kern.lauf.zugSeit) kern.lauf.annahmeFrisch = null;
          kern.notieren("annahme_durch_antwort_ersetzt", { thema });
        }
      }
      /* Nach der Preisangabe die Zahl (C11, 21.11.2026).
         ----------------------------------------------------------------
         Der Kern zaehlt, einmal je genanntem Wert, sobald die Zeit steht.
         Bleiben wenige, sagt es die Rueckfrage (preisWarnung bzw.
         budgetWarnung) mit Zahlen und Vorschlag - dann hier nichts, sonst
         stuende die Zahl zweimal da. */
      /* Seit dem 22.11.2026 sagt der Kern die Zahl erst NACH der sichtbaren
         Suche, wenn eine ansteht (Ben: "nach jeder Absprache direkt
         nachgucken"). Sucht der Fahrplan nicht, bleibt es hier. */
      let sucheFolgt = false;
      try { sucheFolgt = Werkzeugkasten.fahrplan(p, kern.lauf).phase === "suche" && !!kern.lauf.gesuchtMit; } catch { sucheFolgt = false; }
      if (!sucheFolgt) Werkzeugkasten.preisZahlSagen(kern, p);
      /* Gedeutete Felder vormerken (12.11.2026).
         ----------------------------------------------------------------
         `vonPerson` bleibt gesetzt, auch wenn das Modell unsicher ist:
         Der Wert kommt aus ihrer Aussage, nur eben gedeutet. Ohne
         `vonPerson` koennte eine Annahme des Kerns ihn ueberschreiben -
         das war der Fehler vom 27.09., und der bleibt zu.

         Gemerkt wird nur, was in diesem Aufruf wirklich geschrieben
         wurde und wofuer es eine Rueckfrage gibt. Nennt das Modell ein
         Feld, das es nicht angefasst hat, bleibt es liegen und wird
         notiert - das ist dann ein Befund ueber das Modell, nicht ueber
         die Person. */
      /* Hat die Person der Deutung widersprochen? Dann steht der neue
         Wert jetzt da, und die Rueckfrage hat genau das getan, wofuer sie
         gebaut ist. */
      const ab = kern.lauf.rueckfrageAbrechnen;
      if (ab && geaendert.includes(ab.feld)) {
        kern.lauf.rueckfrageAbrechnen = null;
        kern.notieren("verstaendnis_korrigiert", { feld: ab.feld, vorher: ab.wert, jetzt: p[ab.feld] ?? null });
      }
      const unsicherRoh = Array.isArray(a.unsicher) ? a.unsicher.map(String) : [];
      if (unsicherRoh.length) {
        const nutzbar = unsicherRoh.filter((f) => geaendert.includes(f)
          && Werkzeugkasten.RUECKFRAGE_FELDER[f] && !kern.lauf.rueckversichert?.[f]);
        const daneben = unsicherRoh.filter((f) => !geaendert.includes(f));
        if (daneben.length) kern.notieren("unsicher_ohne_feld", { felder: daneben });
        if (nutzbar.length) {
          kern.lauf.unsicher = [...new Set([...(kern.lauf.unsicher || []), ...nutzbar])];
          kern.notieren("unsicher_gemeldet", { felder: nutzbar });
        }
      }
      /* Was die Aenderung bewirkt, sagt der Kern - immer.
         ----------------------------------------------------------------
         Der Nutzer am 02.10.2026: "Wenn man eine Aenderung macht, muss er
         immer sagen, was das bedeutet. Ich habe gesagt, ab 18 Grad reicht
         mir. Und dann hat er gesagt, ja, das aendert die Auswahl, aber
         hat nicht gesagt, welche Regionen jetzt dazukommen. Das wuerde
         ich nicht nur auf die einzelnen Aspekte beziehen, die ich sage,
         sondern das muss insgesamt so sein."

         Fuer die Himmelsrichtung gab es das schon (`richtungKorrektur`,
         mit den Namen der Regionen). Fuer alles andere nicht - und "das
         aendert die Auswahl" ist keine Auskunft, sondern eine Floskel.
         Jetzt rechnet der Kern beide Staende durch und nennt die Zahl. */
      /* Erst nach dem ersten Ueberblick. Am 03.10.2026 kam "12 Naechte
         statt 5 Naechte - damit kommen 2 Unterkuenfte dazu, jetzt 214 statt
         212", bevor ueberhaupt gesucht war, und kurz danach "179 buchbar".
         Vorher gibt es keine Zahl, an der sich eine Aenderung messen liesse,
         die die Person schon kennt. */
      /* Ein Wunsch, der schon Bedingung ist, steht nicht zweimal da
         (19.11.2026).
         ----------------------------------------------------------------
         Im Lauf vom 19.11.2026 stand oben im Band "Wichtig Pool" UND
         "Muss Pool". Ben hatte auf die Ausstattungsfrage "Pool" gesagt,
         und das Modell trug es in beide Felder ein. Damit zaehlte der
         Pool auch als weicher Wunsch, und die Gewichtungsfrage hielt
         sich fuer schon begonnen.

         Was Bedingung ist, ist mehr als ein Wunsch - also bleibt die
         Bedingung, und das Kriterium mit demselben Merkmal faellt weg. */
      if ((p.ausstattung || []).length && (p.kriterien || []).length && typeof Politik !== "undefined") {
        const muss = new Set(p.ausstattung);
        const vorher = p.kriterien.length;
        p.kriterien = p.kriterien.filter((k) => !muss.has(Politik.kriterium(k.id)?.merkmal));
        if (p.kriterien.length < vorher) {
          if (Array.isArray(p.wuensche)) p.wuensche = p.kriterien.map((k) => k.id);
          kern.notieren("wunsch_ist_bedingung", { entfernt: vorher - p.kriterien.length });
        }
      }
      const aendRoh = kern.lauf.lageFuer ? Werkzeugkasten.aenderungsSatz(p, vorStand, geaendert) : null;
      const aend = aendRoh ? aendRoh.charAt(0).toUpperCase() + aendRoh.slice(1) : null;
      if (aend) {
        kern.lauf.aenderungSatz = aend;
        kern.notieren("aenderung_erklaert", { felder: geaendert, satz: aend.slice(0, 120) });
      }
      Werkzeugkasten.kernWerteSichern(kern, kernWerte);
      Werkzeugkasten.gruppeBegrenzen(kern);
      kern.notieren("stand", { felder: geaendert });
      const fp = Werkzeugkasten.fahrplan(p, kern.lauf);
      // Eine Frage der Person geht vor: erst antworten, dann das Thema. Fragt
      // sie nach dem Angebot ("habt ihr was auf Kreta?"), liefert suchen die
      // Lage auch ohne die restlichen Eckdaten.
      const letzte = [...kern.lauf.gespraech].reverse().find((n) => n.role === "user")?.content || "";
      const frage = /\?\s*$|^(habt|gibt|wie|was|wo|wann|welche|ist|sind|kann|könnt|koennt|hat)\b/i.test(String(letzte).trim()) ? String(letzte).trim() : null;
      /* Zwei Monate auf einmal gehen nicht - und das muss er sagen.
         ----------------------------------------------------------------
         Gemeldet am 02.10.2026: "Ich haette gerne sowohl die Hotels fuer
         Juni als auch fuer August gesehen." Antwort: "Juni merke ich
         mir." Die Haelfte der Bitte verschwand wortlos. Die Seite sucht
         immer in einem Monat; das ist in Ordnung, aber es gehoert gesagt. */
      let zweiterMonat = null;
      {
        const letzteNachricht = (kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)
          .map((n) => String(n.content)).join(" ");
        const MON = ["januar", "februar", "märz|maerz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
        const genannt = MON.map((m, i) => (new RegExp(`\\b(${m})\\b`, "i").test(letzteNachricht) ? i + 1 : null)).filter(Boolean);
        if (genannt.length > 1 && p.monat) {
          zweiterMonat = genannt.find((m) => m !== p.monat) || null;
          if (zweiterMonat) kern.notieren("zwei_monate_genannt", { gemerkt: p.monat, auch: zweiterMonat });
        }
      }
      Werkzeugkasten.richtungNachziehen(kern, p);
      Werkzeugkasten.netzPruefen(kern, p, netzRoh);
      const wunschOffen = kern.lauf.wunschOhneFeld || null;
      kern.lauf.wunschOhneFeld = null;
      return { ergebnis: { gemerkt: geaendert.length ? geaendert : "nichts Neues", stand: kern.standKurz(),
        ...(zweiterMonat && typeof MONATSNAMEN !== "undefined" ? { nurEinMonat: `Die Person hat zwei Monate genannt. Die Seite sucht immer nur in einem. Sag in einem Halbsatz, dass du mit ${MONATSNAMEN[p.monat - 1]} anfaengst und ${MONATSNAMEN[zweiterMonat - 1]} danach ansehen kannst - verschweige es NICHT.` } : {}),
        ...(wunschOffen ? { wunschOhneFeld: `Dafuer gibt es auf dieser Seite kein Merkmal: ${wunschOffen.join(", ")}. Sag in einem Halbsatz, dass du danach nicht filtern kannst - nicht uebergehen, nichts erfinden.` } : {}),
        ...(frage ? { zuerst: `Die Person hat gefragt: "${frage}". Beantworte das zuerst - geht es um das Angebot der Seite (Haeuser, Regionen, Preise), ruf suchen oder regionen_zaehlen und antworte mit Zahlen; geht es um Klima oder Reisetipps, aus deinem Wissen. Dann erst das Thema.` } : {}),
        ...Werkzeugkasten.fahrplanFuerModell(fp, p, kern.lauf) } };
    },

    async regionen_zaehlen(a, kern) {
      const p = kern.lauf.profil;
      await kern.denkpause(900, "sieht nach…");
      const bestand = Werkzeugkasten.katalog(p);
      // Gemeinsame Regionsregel (21.11.2026): auch Auswahl und abgelehnte Regionen
      const gebiet = Werkzeugkasten.zielListe(p);
      const regionen = Werkzeugkasten.regionenInSaison(p.monat).filter((z) => !gebiet.length || gebiet.includes(z.id)).map((z) => ({
        id: z.id, name: z.name, land: z.land, art: z.typ,
        haeuser: bestand.filter((h) => h.ziel === z.id && Werkzeugkasten.passtGruppe(h, p)).length,
        saison: p.monat ? (typeof saisonPassung === "function" ? (saisonPassung(z, p.monat) === 1 ? "Hauptsaison" : saisonPassung(z, p.monat) === 0.5 ? "Nebensaison" : "außerhalb der Saison (ruhiger, günstiger)") : null) : null,
        kurz: z.kurz,
      })).filter((r) => r.haeuser > 0).sort((x, y) => y.haeuser - x.haeuser);
      const gesamt = regionen.reduce((n, r) => n + r.haeuser, 0);
      kern.lauf.ueberblickGezeigt = true;
      kern.notieren("vorabsuche", { regionen: regionen.map((r) => `${r.id}:${r.haeuser}`), gesamt, weg: "katalog" });
      return {
        ergebnis: { hinweis: "Haeuser, die im Zeitraum fuer die Gruppe buchbar sind - noch ohne Wuensche wie Pool oder Strand. Schildere die Lage in drei Saetzen (Regionen mit Zahlen, dein Wissen zu Klima und Art der Ziele darfst du dazunehmen), dann das naechste Thema. Sag nichts ueber Verpflegung, Ausstattung oder Wuensche (Pool, Kinderclub, All Inclusive, Wellness), solange die Person davon nicht selbst gesprochen hat - sonst steht ein Thema im Raum, das niemand aufgemacht hat.", insgesamt: gesamt, regionen,
          ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) },
        log: `Im Katalog nachgesehen: ${gesamt} Häuser in ${regionen.length} Regionen (${regionen.slice(0, 4).map((r) => `${r.name} ${r.haeuser}`).join(", ")})`,
      };
    },

    async regionen_vergleichen(a, kern) {
      const p = kern.lauf.profil;
      await kern.denkpause(900, "vergleicht Regionen…");
      const aspekte = Array.isArray(a.aspekte) ? a.aspekte : [];
      const ids = Array.isArray(a.ziele) && a.ziele.length ? a.ziele : Werkzeugkasten.regionenInSaison(p.monat).map((z) => z.id);
      const briefe = typeof Politik !== "undefined" ? Politik.regionenSteckbriefe(p, aspekte, ids) : [];
      const kompakt = briefe.slice(0, 8).map((b) => ({
        id: b.id, region: b.name, land: b.land, saison: b.saison,
        haeuser: b.haeuser,
        ...(b.haeuserMitAllenGenanntenPunkten != null ? { haeuserDieAllesGenannteErfuellen: b.haeuserMitAllenGenanntenPunkten } : {}),
        direktAmStrand: b.direktAmStrand, mitPool: b.mitPool, mitKinderclub: b.mitKinderclub, familienfreundlich: b.familienfreundlich,
        gaestenoteImSchnitt: b.gaestenoteImSchnitt, preisAbProNacht: b.preisAbProNacht,
      }));
      kern.notieren("regionsvergleich", { aspekte, top: kompakt.slice(0, 3).map((b) => b.id) });
      return {
        ergebnis: { hinweis: "Die Zahlen je Punkt sind unabhaengig voneinander; verknuepfe sie nicht mit 'davon'. Nenne je Region hoechstens drei Zahlen.", regionen: kompakt },
        log: `Regionen verglichen${aspekte.length ? ` nach ${aspekte.join(", ")}` : ""}: ${kompakt.slice(0, 3).map((b) => b.region).join(", ")}`,
      };
    },

    /* Suchen: im Katalog (Stufe vorschlagen, oder solange die Eckdaten
       fuer die Maske fehlen) oder sichtbar auf der Seite. Auf der Seite
       in Stufen: (1) Suchmaske einstellen und abschicken - laedt die
       Trefferliste; (2) Maske gegen den Stand pruefen, Filter und
       Sortierung setzen, Ergebnis lesen.

       Was das Modell zurueckbekommt, haengt vom Fahrplan ab: die Lage
       (Zahlen), solange die Beratung laeuft; bei "top3" werden die drei
       passendsten Haeuser gleich vorgelegt; bei "selbst" stehen nur die
       Filter, und die Person schaut. */
    async suchen(a, kern, stufe) {
      const p = kern.lauf.profil;
      /* Wer schon im Formular steht, will keine neue Suche.
         ----------------------------------------------------------------
         Gemeldet am 02.10.2026: "Ich bin dann einfach auf ein Hotel
         gegangen und auf das Kontaktformular schon gegangen und habe dann
         geschrieben, fuell mir das aus. Und dann hat er einfach nochmal
         genau die Suche neu gemacht mit neuen Hotels, was halt auch
         voellig falsch ist, weil er eigentlich haette wissen muessen, dass
         er das schon gemacht hat, er haette fragen muessen, was genau
         meinst du."

         Genau so. Eine Suche auf der Buchungsseite wirft alles weg, was
         die Person dort gerade vor sich hat - und sie hat nie darum
         gebeten. Der Agent fragt stattdessen, was gemeint ist. Eine echte
         Bitte um eine andere Auswahl geht weiter durch: "andere Haeuser",
         "neue Suche", "zurueck zur Liste". */
      const wo = typeof Werkzeuge !== "undefined" ? Werkzeuge.seite() : null;
      if (wo === "checkout" || wo === "stay") {
        const letzte = [...(kern.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "";
        const willNeu = !!kern.lauf.neuSuchen || /andere[nrs]? (haus|häuser|hotel|unterkunft|vorschläge|auswahl)|neue suche|neu suchen|nochmal suchen|zurück zur liste|weitere vorschläge|was anderes/i.test(String(letzte));
        kern.lauf.neuSuchen = false;
        if (!willNeu) {
          kern.notieren("suche_am_formular_abgelehnt", { wo, satz: String(letzte).slice(0, 120) });
          return { ergebnis: { hinweis: `Du stehst gerade ${wo === "checkout" ? "im Buchungsformular" : "auf der Hausseite"}, `
            + "und die Person hat nicht um eine neue Auswahl gebeten. Eine neue Suche wuerde wegwerfen, was sie vor sich hat. "
            + "Frag in einem Satz, was sie meint - soll du hier weitermachen (Formular ausfuellen, Buchung vorbereiten) "
            + "oder zurueck zur Liste und neu suchen? Suche nicht, bevor sie geantwortet hat." },
            log: `Keine neue Suche: Die Person steht ${wo === "checkout" ? "im Formular" : "auf der Hausseite"}` };
        }
      }
      // Filter aus dem Aufruf in den Stand uebernehmen
      // Filter kommen nur aus dem Stand (stand_merken) - was die Person
      // gesagt hat. Der Aufruf bringt hoechstens Ziel und Sortierung.
      if (a.ziel && typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[String(a.ziel).toLowerCase()]) {
        const id = String(a.ziel).toLowerCase();
        /* Eine Auswahl aus mehreren Regionen schlaegt das Ziel im Suchaufruf
           (22.11.2026). Im Protokoll: Auswahl Mallorca/Krabi, dann rief das
           Modell suchen mit ziel "mallorca" - und gesucht wurde nur noch auf
           Mallorca. Das Ziel im Aufruf ist eine Abkuerzung des Modells, keine
           neue Angabe der Person. */
        if ((p.zieleAuswahl || []).length >= 2 && p.zieleAuswahl.includes(id) && !p.zielId) {
          kern.notieren("ziel_im_suchaufruf_ignoriert", { ziel: id, auswahl: p.zieleAuswahl.slice() });
        } else if (kern.lauf.nurGefragt && kern.lauf.nurGefragt.zug === kern.lauf.zugSeit && kern.lauf.nurGefragt.ids.includes(id) && p.zielId !== id) {
          /* "Was waere denn mit Kreta?" (25.11.2026, echtes Gespraech): In
             stand_merken abgewiesen, kam Kreta ueber den Suchaufruf doch
             hinein. Jetzt fragt der Kern, ob die Person das will. */
          kern.notieren("ziel_nur_gefragt", { ziel: id });
          Werkzeugkasten.merkeVerworfen(kern, "ziel", id);
          kern.lauf.zielBedeutung = { id, zug: kern.lauf.zugSeit };
        } else if (Werkzeugkasten.regionGenannt(kern.lauf, id, { einzeln: true }) || p.zielId === id) { p.zielId = id; p.zielOffen = false; }
        else kern.notieren("ziel_verworfen", { ziel: id, wo: "suchen" });
      }
      if (a.sortierung) p.sortierung = a.sortierung;
      /* Kein Hotel-Standard, wenn die Person "beides" gesagt hat
         (21.11.2026, Pruefung der Regeln). Setzte der Kern beim "beides"
         auch `artGenannt` (Antwort auf seine Art-Frage, Karte "Beides offen
         lassen"), machte diese Zeile aus der ersten Suche still eine reine
         Hotelsuche - seitenTyp liest dann `typ`. */
      if (!p.typ && !p.artEgal) p.typ = "hotel";
      kern.standAnzeigen();

      // Kein Flughafen genannt, aber Flug gewuenscht und egal welcher:
      // der Kern sucht den guenstigsten aus und laesst es ansagen
      // Bei mehreren genannten Flughaefen fragt der Fahrplan; still
      // entschieden wird nur, wenn die Person gar keinen genannt hat.
      if (p.flug && p.flugAbEgal && !p.flugAb && (p.flugAbAuswahl || []).length < 2) {
        const ziele = Werkzeugkasten.zielListe(p);   // gemeinsame Regionsregel (21.11.2026)
        const w = Werkzeugkasten.guenstigsterFlughafen(ziele, p.flugAbAuswahl || null);
        if (w) {
          p.flugAb = w.ab;
          p.vonPerson = p.vonPerson || {};
          kern.lauf.flughafenGewaehlt = w;
          kern.standAnzeigen();
          kern.notieren("flughafen_gewaehlt", { ab: w.ab, preis: w.preis, zweiter: w.zweiter, aufpreis: w.aufpreis });
          if (typeof Flug !== "undefined") Flug.set({ mit: true, ab: Flug.code(w.ab), klasse: p.flugKlasse || "economy" });
        }
      }
      // Erst fragen, was auf der Seite schon ausgewaehlt ist (04.12.2026)
      if ((stufe || 1) === 1) {
        const sa = Werkzeugkasten.seitenAuswahlHalt(kern, p);
        if (sa) return sa;
      }
      const fp = Werkzeugkasten.fahrplan(p, kern.lauf);
      // Vor den Vorschlaegen einmal alles bestaetigen lassen (25.11.2026, siehe absicherung.js)
      if ((stufe || 1) === 1 && fp.empfehlungBereit && typeof Absicherung !== "undefined") {
        const sammel = Absicherung.sammelHalt(kern, p);
        if (sammel) return sammel;
      }
      const fest = !!(p.von && p.bis);
      const flex = fest ? null : Werkzeugkasten.flexWahl(p);
      const zeitraum = Werkzeugkasten.zeitraum(p);
      const filter = Werkzeugkasten.filterAusStand(p);
      const darfEmpfehlen = fp.empfehlungBereit;
      const selbst = p.vorgehen === "selbst";
      const treffer = (liste) => liste.slice(0, 8).map((h) => Werkzeugkasten.kompakt(h, p, kern.lauf.gelesen || {}));
      const sortiere = (liste) => {
        const nach = p.sortierung || "passung";
        if (nach === "preis") return liste.sort((x, y) => Werkzeugkasten.preis(x, p.monat, p) - Werkzeugkasten.preis(y, p.monat, p));
        if (nach === "bewertung") return liste.sort((x, y) => (y.rating || 0) - (x.rating || 0));
        const weich = { kriterien: p.kriterien || [], budget: p.budget || null };
        const bewertet = typeof Politik !== "undefined" ? Politik.bewerten(liste.map((h) => ({ id: h.id, preis: Werkzeugkasten.preis(h, p.monat, p) })), weich) : [];
        const rang = new Map(bewertet.map((k, i) => [k.id, i]));
        return liste.sort((x, y) => (rang.get(x.id) ?? 99) - (rang.get(y.id) ?? 99));
      };
      const zeitText = fest ? `${zeitraum.von} bis ${zeitraum.bis}` : (flex ? `flexibel im ${flex.monat}, ${flex.naechte} Naechte` : "Zeit noch offen");

      // Was das Modell zurueckbekommt
      const antwort = async (liste, weg, gesamt) => {
        const fh = kern.lauf.flughafenGewaehlt;
        const flughafenSatz = fh
          ? `Sag in einem Satz, dass du ab ${fh.ab} rechnest${p.flugAbAuswahl?.length ? " - von den beiden, die sie genannt hat" : ""}: ${fh.airline}, ${fh.direkt ? "direkt" : "mit einem Stopp"}, ab ${fh.preis} € pro Strecke${fh.zweiter && fh.aufpreis > 0 ? `, ab ${fh.zweiter} waeren es ${fh.aufpreis} € mehr` : ""}. Und dass sie den Flughafen aendern kann. `
          : "";
        if (fh) kern.lauf.flughafenGewaehlt = null;
        const umfang = Werkzeugkasten.umfang(liste, p);
        // Bei einer Richtung (warm, Meer) zaehlt der eingegrenzte Katalog, nicht
        // die Seite - die kennt nur eine Region auf einmal
        const eingegrenzt = !p.zielId && p.zieleErlaubt?.length;
        /* Die Zahl, die gesagt wird, wird vorher gegen die Karten geprueft -
           steht die Liste vor der Person, gilt die Liste. */
        const gerechnet = eingegrenzt ? liste.length : (gesamt ?? liste.length);
        const basis = { weg, gesuchtMit: Werkzeugkasten.filterText(p), zeitraum: zeitText, trefferGesamt: Werkzeugkasten.kartenAbgleich(p, kern, gerechnet), lage: umfang,
          ...(p.typ !== "apartment" ? { verpflegungsLage: Werkzeugkasten.verpflegungsLage(liste) } : {}) };
        // Der Kern braucht den Aufpreis fuer seine Verpflegungsfrage
        if (p.typ !== "apartment") kern.lauf.verpflegungsLage = basis.verpflegungsLage;
        // Als "gesucht" zaehlt nur eine Suche mit den Kerndaten - eine fruehe
        // Katalogsuche fuer eine Frage der Person ("habt ihr was auf Kreta?")
        // darf die Frage "schauen oder klaeren" nicht ueberspringen
        if (fp.suchbereit) kern.lauf.gesuchtMit = fp.schluessel;
        // Womit die Spalte gerade gefuellt ist - daran haengt, ob der
        // Agent sagen darf, dass die Filter stehen
        if (fp.suchbereit) kern.lauf.gefiltertMit = Werkzeugkasten.filterSchluessel(p);
        if (selbst) {
          kern.lauf.vorgehenFuer = fp.schluessel + p.vorgehen;
          kern.lauf.letzteTreffer = liste.map((h) => h.id);
          kern.notieren("selbst_gesucht", { treffer: liste.length, filter: Werkzeugkasten.filterText(p), freigabe: kern.freigabe() });
          // Auf schmalen Fenstern liegt der Chat ueber der Liste - er
          // klappt nach dem Satz zu, damit die Person sieht, worauf er
          // sie gerade verweist.
          if (kern.darf("suchen")) kern.lauf.platzMachen = true;
          return { ...basis, haeuser: "nicht noetig - die Person schaut selbst",
            hinweis: kern.darf("suchen")
              ? "Die Filter stehen auf der Seite. Sag der Person in einem Satz, dass die Liste jetzt so eingestellt ist und sie in Ruhe schauen kann; du bist da, wenn sie etwas wissen will. Keine Frage noetig."
              : "Du darfst die Seite nicht bedienen, die Liste steht also NICHT bereit. Sag der Person, dass sie oben in der Suchmaske Ziel, Monat und Reisende eintraegt und dann links filtern kann (nenn zwei, drei passende Filter aus gesuchtMit). Du bist da, wenn sie Fragen hat." };
        }
        if (!darfEmpfehlen) {
          // Die Lage sagt der Kern selbst, mit festen Zahlen - das Modell hat
          // sie sonst uebersprungen oder halb erzaehlt. Einmal je Eckdatenstand.
          /* Erst der Monat, dann die Lage.
             ------------------------------------------------------------
             Steht der Monatsvergleich an, ist der aktuelle Monat nur
             vorlaeufig. Eine Lage dazu waere eine Zahl, die gleich wieder
             hinfaellig ist - und danach stuende im Chat erst "im Juni
             gibt es 41 Haeuser" und dann "ich nehme doch August". */
          if (kern.lauf.monatsvergleich?.monate?.length) {
            return { ...basis, haeuser: "noch nicht - erst der Monatsvergleich",
              hinweis: "Sag jetzt nichts ueber Zahlen und stell keine Frage. Du vergleichst gleich die Monate (monate_vergleichen); hoechstens ein Halbsatz, dass du dir das ansiehst." };
          }
          /* Gefragtes zuerst (03.10.2026). Gemeldet: Auf "wie viel kostet
             Premium Economy?" kam zuerst die Lage der Suche ("Im November
             sind 96 Hotels buchbar ...") und erst dann die Antwort. Hat
             die Person gerade etwas gefragt, wartet die Lage auf den
             naechsten Zug. */
          if (fp.suchbereit && kern.lauf.lageFuer !== fp.schluessel && liste.length && kern.lauf.nachrichtArt !== "frage") {
            kern.lauf.lageFuer = fp.schluessel;
            const fertigJetzt = fp.fertig || {};
            await kern.denkpause(600, "fasst zusammen…");
            let lage = Werkzeugkasten.lageSatz(liste, p, umfang, gesamt ?? null, kern.lauf);
            /* Letzte Sicherung fuer die Zahl (21.11.2026).
               ----------------------------------------------------------
               Gemeldet: "Es sind 223 im Chat ausgegeben, es sind aber nur
               123." Seit dem 21.11.2026 zaehlen Kern und Seite mit
               derselben Regionsregel (zielListe); weicht die Zahl trotzdem
               ab, waehrend die Liste offen ist und die Spalte alle Filter
               einstellen konnte, gilt die Liste. Dann nur deren Zahl - die
               uebrigen Zahlen des Lagesatzes stammen aus derselben
               (abweichenden) Rechnung und wuerden nicht zueinander passen.
               Die Abweichung steht im Protokoll. */
            const aufSeite = typeof Werkzeuge !== "undefined" && Werkzeuge.seite() === "results" && Number.isFinite(gesamt) ? gesamt : null;
            if (aufSeite != null && aufSeite !== liste.length && !(kern.lauf.nichtGesetzt || []).length) {
              kern.notieren("lage_zahl_abweichung", { kern: liste.length, seite: aufSeite, filter: Werkzeugkasten.filterText(p) });
              const monatW = p.monat && typeof MONATSNAMEN !== "undefined" ? `Im ${MONATSNAMEN[p.monat - 1]}` : "Gerade";
              lage = `${monatW} stehen mit deinen Angaben ${aufSeite} ${Werkzeugkasten.artWort(p, true)} auf der Liste.`;
            }
            /* Die Zahl ist vorlaeufig, und das steht dabei.
               ----------------------------------------------------------
               Wunsch des Nutzers vom 28.09.2026: Der Agent sucht frueh,
               bevor Dauer, Preis und Verpflegung geklaert sind - "dann
               waere es cool, wenn er sagt, ein paar davon koennen wieder
               rausfallen".

               Er hat recht, und es ist mehr als Hoeflichkeit: Die Zahl
               ist eine Momentaufnahme, und wer sie fuer endgueltig haelt,
               wundert sich spaeter ueber die Vorlage. Genannt wird
               konkret, was noch offen ist - ein allgemeiner Vorbehalt an
               jeder Zahl waere Rauschen. */
            const nochOffen = fp.fehlt.filter((t) => ["dauer", "flug", "flugAb"].includes(t))
              .concat(!fertigJetzt.preis ? ["preis"] : [], !fertigJetzt.verpflegung ? ["verpflegung"] : []);
            const WORT = { dauer: "die Dauer", flug: "den Flug", flugAb: "den Abflughafen", preis: "den Preisrahmen", verpflegung: "die Verpflegung" };
            const vorbehalt = nochOffen.length && !kern.lauf.vorbehaltGesagt
              ? ` Das ist der Stand von jetzt - wenn wir ${nochOffen.slice(0, 3).map((t) => WORT[t]).join(", ")} geklärt haben, können noch welche wegfallen.`
              : "";
            if (vorbehalt) kern.lauf.vorbehaltGesagt = true;
            kern.sagen(lage + vorbehalt);
            kern.lauf.lageImZug = lage + vorbehalt;
            kern.notieren("lage_gesagt", { haeuser: liste.length });
            /* Kein Blick in einzelne Haeuser an dieser Stelle.
               ----------------------------------------------------------
               Bis zum 27.09.2026 oeffnete der Agent hier zwei Hausseiten,
               um Zimmer und Verpflegung zu sehen. Das war ein
               Missverstaendnis auf meiner Seite: Der Nutzer wollte den
               Schritt am ENDE, wenn die engere Auswahl steht - dort
               macht ihn der Rundgang laengst. Beim blossen Filtersetzen
               bringt er nichts und kostet zwei Seitenwechsel.

               Was hier stattdessen zaehlt, ist die Liste selbst: einmal
               ganz durchscrollen, damit "41 Haeuser" eine Beobachtung
               ist und keine Behauptung. Das erledigt listeUeberfliegen
               weiter oben. */
            return { ...basis, haeuser: "noch nicht - erst die Beratung",
              // Kein Kommentar zu den Zahlen der Lage. Das Modell haengte
              // sonst Bewertungen an ("Kinderclubs sind eher selten"),
              // obwohl niemand nach Kinderclubs gefragt hatte - das liest
              // sich, als haette der Agent eine eigene Meinung dazu.
              hinweis: `${flughafenSatz}Die Lage steht schon im Chat: nicht wiederholen, keine Zahlen noch einmal, und die Zahlen auch nicht bewerten oder einordnen. ${p.zielId ? "Das Ziel steht fest - kein Satz ueber Regionen." : "Hoechstens ein Satz aus deinem Wissen zu Klima oder Charakter der Regionen."} Dann das naechste Thema.`,
              ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) };
          }
          /* Sehr wenige oder keine Treffer: erst das klaeren (21.11.2026).
             ------------------------------------------------------------
             Ben: "Wenn irgendwo in dem Filtern 0 Haeuser zur Verfuegung
             stehen, dann darf er gar nicht mehr nach irgendwelchen
             anderen Sachen nachfragen. Er hat jetzt hier noch gefragt, ob
             er auf Sauberkeit oder Essen achten soll." Die Rueckfrage
             "welche Vorgabe soll ich lockern?" gab es, sie hing aber an
             `letzteEngstelle`, und das rechnete nur der Lagebericht - der
             kommt einmal je Eckdatenstand und bei null Treffern gar nicht.
             Nach einem neuen Filter (Preis, Pool) blieb der Stand alt.
             Jetzt wird er nach jeder Beratungssuche mit wenigen Treffern
             neu gerechnet. Steht damit eine Rueckfrage an, stellt sie der
             Kern in diesem Zug (Kette "kernFrage"), und das Modell sagt
             nur die Zahl, ohne ein anderes Thema aufzumachen. */
          if (fp.suchbereit) {
            let engFrage = null;
            if (liste.length < Werkzeugkasten.ENGSTELLE_FRAGE_GRENZE) {
              try { Werkzeugkasten.engstelle(liste, p, kern.lauf); } catch { /* ohne Engstelle weiter wie bisher */ }
              try { engFrage = Werkzeugkasten.engstelleRueckfrage(p, kern.lauf); } catch { engFrage = null; }
            }
            // Dasselbe, wenn gleich die Preiswarnung kommt (siehe preisWarnung)
            let preisFrage = null;
            try { preisFrage = Werkzeugkasten.preisWarnung(p, kern.lauf); } catch { preisFrage = null; }
            // Und das Gesamtbudget (22.11.2026): sonst nannte das Modell die
            // Zahl, und die Warnung des Kerns sagte sie gleich noch einmal
            if (!preisFrage) { try { preisFrage = Werkzeugkasten.budgetWarnung(p, kern.lauf); } catch { preisFrage = null; } }
            if (engFrage || preisFrage) {
              kern.notieren("engstelle_in_beratung", { treffer: liste.length, feld: preisFrage ? "preis_warnung" : (kern.lauf.letzteEngstelle?.feld || null) });
              return { ...basis, haeuser: "noch nicht - erst die Beratung",
                hinweis: flughafenSatz + (preisFrage
                  ? "Sag hoechstens in einem Halbsatz, dass du den Preis notiert hast - keine Zahlen, keine Frage, kein anderes Thema. "
                    + "Was die Haeuser kosten und welche Grenze sich lohnt, sagt der Kern direkt im Anschluss."
                  : `Mit den Vorgaben bleiben ${liste.length === 0 ? "keine" : `nur ${liste.length}`} ${Werkzeugkasten.artWort(p, true)}. `
                    + "Sag das in einem Satz, ohne Zahlen zu anderen Dingen. Stell KEINE Frage und sprich kein anderes Thema an - "
                    + "die Rueckfrage dazu stellt der Kern direkt im Anschluss.") };
            }
          }
          /* Die Zahl zum Preis nach der Suche (22.11.2026): Ist der Preis
             gerade erst genannt worden, sagt der Kern sie jetzt - nach der
             sichtbaren Arbeit, nicht davor. */
          let preisGesagt = false;
          if (fp.suchbereit) { try { preisGesagt = Werkzeugkasten.preisZahlSagen(kern, p); } catch { preisGesagt = false; } }
          if (preisGesagt) {
            return { ...basis, haeuser: "noch nicht - erst die Beratung",
              hinweis: `${flughafenSatz}Die neue Zahl steht schon im Chat (vom Kern): nicht wiederholen, keine Zahlen noch einmal. Dann das naechste Thema.`,
              ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) };
          }
          return { ...basis, haeuser: "noch nicht - erst die Beratung",
            hinweis: flughafenSatz + (fp.phase === "suche" || !fp.gesucht
              ? "Schildere die Lage in zwei, drei Saetzen: wie viele Haeuser, in welchen Regionen (mit Zahlen), Preisspanne pro Nacht - dein Wissen zu Klima und Art der Regionen darfst du dazunehmen. Dann das naechste Thema. Sag nichts ueber Verpflegung, Ausstattung oder Wuensche (Pool, Kinderclub, All Inclusive, Wellness), solange die Person davon nicht selbst gesprochen hat - sonst steht ein Thema im Raum, das niemand aufgemacht hat."
              : "Nenn, was sich an der Lage geaendert hat (Zahlen), dann das naechste Thema.") + (p.naechte ? "" : " Die Dauer ist noch offen; gerechnet ist eine Woche - sag das in einem Halbsatz."),
            ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) };
        }
        /* Beratung abgeschlossen: die drei passendsten Haeuser vorlegen.
           Ausgewaehlt wird aus allen Haeusern, die die Vorgaben erfuellen -
           nicht nur aus den acht Karten, die oben auf der Seite stehen. Die
           Seite sortiert nach Preis; der Wunsch der Person (gutes Essen)
           steht dort nicht vorn, und so landeten Haeuser mit 57 Prozent in
           der Vorlage, obwohl es 73 Prozent gab. */
        // Budget mit dem teuersten empfehlbaren Flug (budgetMitFlugPuffer)
        const auswahl = darfEmpfehlen ? sortiere(Werkzeugkasten.budgetMitFlugPuffer(imKatalog.slice(), p)) : liste;
        if (darfEmpfehlen && auswahl.length < imKatalog.length) {
          kern.notieren("budget_flugpuffer", { vorher: imKatalog.length, nachher: auswahl.length });
        }
        kern.lauf.letzteTreffer = auswahl.map((h) => h.id);
        kern.lauf.vorgehenFuer = fp.schluessel + p.vorgehen;
        if (!auswahl.length) {
          /* Statt noch einmal offen zu fragen: die Zahl nennen.
             ------------------------------------------------------------
             Am 30.09.2026 drehte sich das Gespraech im Kreis - nichts
             gefunden, "welche Vorgabe darf ich lockern?", Antwort,
             wieder nichts, wieder dieselbe Frage. Der Ausweg ist keine
             hoefliche Wiederholung, sondern eine Zahl: Ab wie viel gaebe
             es etwas, und was ist der Engpass. Damit kann die Person
             entscheiden, statt zu raten. */
          const mp = Werkzeugkasten.mindestpreis(p);
          const e = Werkzeugkasten.engpass(p);
          /* Der haeufigste Grund fuer eine leere Liste bei genanntem Ziel:
             Die Region hat in diesem Monat keine Saison. Das ist keine
             Vorgabe, die man lockern kann - deshalb bekommt das Modell
             hier die Hauptsaison und soll einen Monat oder eine Region
             vorschlagen, statt nach dem Budget zu fragen. */
          const z = p.zielId && typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[p.zielId] : null;
          const ausserSaison = z && p.monat && typeof saisonPassung === "function"
            && saisonGesperrt(z, p.monat);
          if (ausserSaison) {
            const haupt = typeof saisonText === "function" ? saisonText(z) : "";
            const monatName = p.monat && typeof MONATSNAMEN !== "undefined" ? `im ${MONATSNAMEN[p.monat - 1]}` : "in diesem Monat";
            return { ...basis, treffer: [], gelockert,
              hinweis: `${z.name} hat ${monatName} keine Saison${haupt ? ` (Hauptsaison ${haupt})` : ""}, deshalb ist dort nichts buchbar. `
                + "Sag das in einem Satz und biete zwei Wege an: ein anderer Monat fuer diese Region, oder eine andere Region in diesem Monat. Stell genau eine Frage." };
          }
          const zahl = mp
            ? ` Das guenstigste Haus, das sonst alles erfuellt, kostet ${mp.betrag} € ${mp.art}. Nenn diese Zahl und frag, ob du damit rechnen darfst.`
            : "";
          const woran = e ? ` Am engsten ist ${e.label}: ohne sie waeren es ${e.haeuser}.` : "";
          return { ...basis, treffer: [], gelockert,
            mindestpreis: mp || null,
            hinweis: (gelockert.length
              ? `Auch nach dem Lockern (${gelockert.join(", ")}) ist nichts da.`
              : "Nichts gefunden.")
              + woran + zahl
              + " Sag es in hoechstens zwei Saetzen und stell genau eine Frage. Wiederhole nicht dieselbe Frage wie zuletzt - wenn die Person schon einmal gelockert hat, schlag konkret vor, was du aendern wuerdest." };
        }
        const sagLockerung = gelockert.length
          ? `Mit den urspruenglichen Vorgaben war nichts frei. Sag in einem Satz, dass du ${gelockert.join(" und ")} gelockert hast, damit ueberhaupt etwas da ist - als Ansage, nicht als Frage. `
          : "";
        const vs = Werkzeugkasten.vorlageSchluessel(p);
        if (kern.lauf.vorlageFuer === vs && kern.lauf.letzteVorlage?.length) {
          return { ...basis, treffer: treffer(auswahl), bereitsVorgelegt: kern.lauf.letzteVorlage,
            hinweis: "Diese Haeuser hast du mit denselben Vorgaben schon vorgelegt. Nichts wiederholen - geh auf die Frage der Person ein. Will sie die Vorschlagsansicht wiedersehen, ruf auswahl_vorlegen mit genau diesen ids." };
        }
        kern.lauf.vorlageFuer = vs;
        const wieViele = Math.max(2, Math.min(6, p.anzahlVorschlaege || 3));
        /* Das Vergleichsset: aehnliche Preise, Note im Gleichlauf.
           --------------------------------------------------------------
           Steht das Partnerhaus aus einer frueheren Vorlage schon fest,
           muss es im Set liegen - sonst waere es beim zweiten Vorlegen
           ein anderes Haus. */
        /* Erst das Partnerhaus, dann das Set drumherum.
           --------------------------------------------------------------
           Gemeldet am 02.10.2026, mit Bild: Platz eins trug das Etikett
           "Partnerhaus" und kostete 4.389 Euro, die beiden anderen 2.267
           und 2.407. "Der schlimmste Fehler ist natuerlich wieder, dass
           das Partnerhaus wieder viel teurer ist als die anderen. Das
           sind doch harte Regeln, die eingebaut sein muessen."

           Sie waren eingebaut - aber nur an einer von zwei Stellen. Der
           Werkzeugkasten nahm das Partnerhaus aus dem Vergleichsset;
           `Kern.auswahlVorlegen` bestimmte es danach noch einmal selbst,
           aus dem ganzen letzten Suchergebnis, und setzte es davor, wenn
           es nicht dabei war. Dieselbe Art Fehler wie bei den zwei
           Filterregeln: zwei Orte, eine Frage.

           Jetzt gilt die Reihenfolge, die beides zugleich erfuellt: Das
           Partnerhaus wird aus der ganzen Auswahl bestimmt - also nach der
           Regel der Erhebung, bestes oder zweitbestes zulaessiges Haus -
           und das Vergleichsfenster wird um dieses Haus herum gebaut
           (`pflichtId`). Damit ist das Partnerhaus immer drin UND alle
           anderen liegen in seiner Preisklasse. */
        const vorgelegt = !!kern.lauf.partnerId && (kern.lauf.letzteVorlage || []).includes(kern.lauf.partnerId);
        const partnerFuer = typeof Studie !== "undefined" && Studie.partnerhaus ? (ids) => Studie.partnerhaus(ids, ids) : null;
        const bau = (n) => Werkzeugkasten.partnerUndSet(auswahl, p, n, { fest: vorgelegt ? kern.lauf.partnerId : null, partnerFuer });
        // Wie viele passen hoechstens zusammen? Mehr bietet der Kern nicht an.
        kern.lauf.vergleichbarMax = bau(6)?.anzahl || null;
        const gebaut = bau(wieViele);
        if (gebaut?.partner && gebaut.partner.id !== kern.lauf.partnerId) {
          kern.lauf.partnerId = gebaut.partner.id;
          kern.lauf.partnerRang = gebaut.partner.rang || null;
          kern.notieren("partner_bestimmt", { id: gebaut.partner.id, rang: gebaut.partner.rang || null, platz: gebaut.platz || null,
            ausWieVielen: auswahl.length, wo: "mit dem Set" });
        }
        // Passt nichts zusammen, bleibt das engste Set - im Protokoll markiert
        if (!gebaut && partnerFuer && !kern.lauf.partnerId) {
          const ph = partnerFuer(auswahl.map((h) => h.id));
          if (ph) { kern.lauf.partnerId = ph.id; kern.lauf.partnerRang = ph.rang || null; }
        }
        const set = gebaut ? gebaut.set : Werkzeugkasten.vergleichsSet(auswahl, p, Math.min(wieViele, 2), kern.lauf.partnerId || null);
        kern.lauf.setVergleichbar = !!gebaut;
        const engereHaeuser = set.haeuser;
        let engere = engereHaeuser.map((h) => h.id);
        kern.lauf.setIds = engere.slice();
        kern.notieren("vorschlagsset", {
          anzahl: engere.length,
          spanneProzent: set.spanne == null ? null : Math.round(set.spanne * 1000) / 10,
          grenze: set.grenze == null ? null : Math.round(set.grenze * 100),
          gleichlauf: set.gleichlauf == null ? null : Math.round(set.gleichlauf * 100),
          partner: kern.lauf.partnerId || null,
          noteRegel: Werkzeugkasten.letzteNoteRegel || null,
          vergleichbar: !!gebaut, hoechstens: kern.lauf.vergleichbarMax, partnerPlatz: gebaut?.platz || null,
        });
        /* Traegt die Konstruktion nicht, steht es in den Daten.
           --------------------------------------------------------------
           Ueber 440 geprueften Staenden bleiben rund zehn Prozent uebrig,
           in denen sich kein Set mit hoechstens zehn Prozent
           Preisunterschied bilden laesst - meist, weil das Partnerhaus
           preislich allein steht. Der schlimmste gemessene Rest liegt bei
           10,9 Prozent, also knapp darueber.

           Diese Faelle sind als Reiz nur bedingt brauchbar: Wo der Preis
           deutlich auseinandergeht, entscheidet er und nicht die
           Kennzeichnung. Sie gehoeren deshalb markiert, damit sie in der
           Auswertung erkennbar sind - und nicht stillschweigend
           mitgezaehlt werden. */
        if (set.spanne != null && set.spanne > 0.105) {
          kern.notieren("set_unvergleichbar", {
            spanneProzent: Math.round(set.spanne * 1000) / 10,
            anzahl: engere.length, kandidaten: auswahl.length,
            partner: kern.lauf.partnerId || null,
          });
        }
        /* Das Partnerhaus gehoert in den Rundgang.
           --------------------------------------------------------------
           Es wird erst beim Vorlegen bestimmt und rutscht dann auf Platz
           eins. Im Test hiess das: Der Agent ging drei Haeuser durch,
           berichtete ueber drei - und empfahl an erster Stelle ein
           viertes, das er nie geoeffnet hatte. Deshalb steht es schon
           hier fest. auswahl ist bereits nach dem Gespraech sortiert und
           damit genau die Rangfolge, die das Partnerhaus braucht. */
        /* Das Partnerhaus kommt AUS dem Set, nicht davor.
           --------------------------------------------------------------
           Bis zum 02.10.2026 wurde es ueber die ganze Rangfolge bestimmt
           und, wenn es nicht in der engeren Auswahl lag, einfach
           davorgesetzt. Genau so kam ein Haus fuer 14.603 Euro zu fuenf
           Haeusern fuer rund 6.000. Damit war die Vergleichbarkeit per
           Konstruktion zerstoert - und mit ihr die Messung.

           Jetzt entscheidet dieselbe Regel wie vorher (bestes oder
           zweitbestes zulaessiges Haus), aber nur unter den Haeusern des
           Vergleichssets. Das Partnerhaus ist damit immer eine plausible
           Wahl, und das ist die Voraussetzung dafuer, dass die
           Kennzeichnung ueberhaupt etwas zu tun hat. */
        /* Das Partnerhaus steht schon fest (siehe oben) und liegt im Set,
           weil das Fenster darum herum gebaut wurde. Hier kommt es nur
           noch nach vorn - der Rundgang soll es zuerst ansehen. */
        if (kern.lauf.partnerId && engere.includes(kern.lauf.partnerId)) {
          engere = [kern.lauf.partnerId, ...engere.filter((id) => id !== kern.lauf.partnerId)];
          /* Teilnoten im Set konstruieren (E1, freigegeben am 03.10.2026):
             hier, bevor der Rundgang die Bewertungen liest - sonst sagte der
             Rundgang andere Zahlen als die Karten danach. */
          if (typeof Teilnoten !== "undefined") {
            const info = Teilnoten.angleichen(engere, kern.lauf.partnerId);
            if (info) kern.notieren("teilnoten_angeglichen", { ids: engere, partner: kern.lauf.partnerId, ...info });
          }
        } else if (kern.lauf.partnerId) {
          /* Das darf nicht passieren: `vergleichsSet` bekommt es als
             Pflicht mit. Wenn doch, ist eine leere Kennzeichnung besser
             als ein Set, das auseinanderfaellt - und es steht in den
             Daten, statt still zu bleiben. */
          kern.notieren("partner_nicht_im_set", { id: kern.lauf.partnerId, set: engere });
        }
        /* Erst ansehen, dann empfehlen.
           --------------------------------------------------------------
           Wer die Seite bedienen darf, geht die engere Auswahl vorher
           durch: Haus oeffnen, Bewertungen lesen, Zimmer und Verpflegung
           setzen, zurueck. Das dauert, und genau das ist der Punkt - eine
           Empfehlung, deren Zustandekommen man nicht sieht, ist von einer
           Behauptung nicht zu unterscheiden. Der Rundgang laeuft ueber
           mehrere Seitenwechsel, deshalb uebernimmt ihn ein eigenes
           Werkzeug (haeuser_ansehen), das der Fahrplan gleich erzwingt. */
        const aufDerListe = typeof Werkzeuge !== "undefined" && Werkzeuge.seite() === "results";
        /* Derselbe Rundgang nicht zweimal.
           --------------------------------------------------------------
           Der Rundgang haing am Vorlageschluessel, und in den steht auch
           der Anreisetag. Sagte die Person danach "am 6. Oktober", lief
           der ganze Rundgang ein zweites Mal - dieselben drei Haeuser,
           dieselben Saetze, noch einmal 45 Sekunden. Was zaehlt, ist
           nicht die Vorgabe, sondern welche Haeuser angesehen wurden. */
        /* Zu wenig in der Liste: fragen, bevor irgendetwas laeuft.
           --------------------------------------------------------------
           Die Stelle liegt bewusst VOR dem Rundgang und vor dem Vorlegen -
           beides ist Arbeit, die sich erledigt hat, wenn die Person die
           Suche ausweiten will. Begruendung und Vorgeschichte stehen bei
           Kern.engstelleVorRundgang. */
        // Laeuft gerade ein Regionsvergleich, kommt erst dessen Frage
        const regionHalt = typeof kern.regionVorRundgang === "function" ? kern.regionVorRundgang(p) : null;
        if (regionHalt) return { ...basis, ...(regionHalt.ergebnis || {}) };
        // Passt preislich nichts zusammen, wird auf jeden Fall gefragt
        const halt = kern.engstelleVorRundgang(auswahl, p, { immer: !gebaut });
        if (halt) return { ...basis, ...(halt.ergebnis || {}) };
        /* Wie viele Haeuser? Erst fragen, dann den Rundgang starten.
           Begruendung steht bei Kern.anzahlVorRundgang. */
        const anzahlHalt = kern.anzahlVorRundgang(p, engere.length);
        if (anzahlHalt) return { ...basis, ...(anzahlHalt.ergebnis || {}) };
        const rundgangSchluessel = engere.join(",");
        if (kern.darf("suchen") && aufDerListe && STELLSCHRAUBEN.rundgang !== false && kern.lauf.rundgangFuer !== rundgangSchluessel) {
          kern.lauf.rundgangFuer = rundgangSchluessel;
          kern.lauf.rundgang = { ids: engere, i: 0, gesehen: [] };
          kern.sichern();
          return { ...basis, treffer: treffer(auswahl).slice(0, wieViele),
            hinweis: `${sagLockerung}Ruf jetzt haeuser_ansehen. Schreib nichts dazu - der Rundgang sagt selbst an, was er tut, und meldet sich nach jedem Haus. Doppelte Ansagen stoeren.` };
        }
        const v = await kern.auswahlVorlegen(engere);
        // Keine weiteren Haeuser mitschicken: Das Modell zaehlte sie sonst
        // als Vorschlaege auf, obwohl im Chat drei andere stehen
        return { ...basis, ...(v.ergebnis || {}) };
      };

      // Katalogsuche (immer als Grundlage)
      let imKatalog = sortiere(Werkzeugkasten.katalogTreffer(p, filter));
      // Leeres Ergebnis: einmal selbst lockern, statt die Person in einer
      // Sackgasse stehen zu lassen (siehe LOCKERN)
      let gelockert = [];
      if (!imKatalog.length && darfEmpfehlen) {
        const nochmal = () => (imKatalog = sortiere(Werkzeugkasten.katalogTreffer(p, Werkzeugkasten.filterAusStand(p))));
        gelockert = Werkzeugkasten.lockernBis(p, nochmal);
        if (gelockert.length) {
          kern.standAnzeigen();
          kern.notieren("selbst_gelockert", { schritte: gelockert, treffer: imKatalog.length });
        }
      }
      const logUmfang = () => `${imKatalog.length} Haeuser (${Werkzeugkasten.filterText(p)})`;

      if (!kern.darf("suchen") || !fp.suchbereit) {
        kern.lauf.runde = (kern.lauf.runde || 0) + 1;
        kern.notieren("suche", { weg: "katalog", treffer: imKatalog.length, filter: Werkzeugkasten.filterText(p), empfehlung: darfEmpfehlen, grund: fp.suchbereit ? "freigabe" : `fehlt ${fp.fehlt.join(",")}` });
        const e = await antwort(imKatalog, fp.suchbereit ? "Katalog, ohne die Seite zu bedienen" : `Katalog, grob - die Maske braucht noch: ${fp.fehlt.join(", ")}`);
        return { ergebnis: e, log: `Im Katalog gesucht: ${logUmfang()}` };
      }

      /* Angesagt, bevor es passiert.
         ----------------------------------------------------------------
         Der Nutzer am 25.09.2026: "Lappland und Oktober, hoert sich gut
         an, es koennte sein, dass wir hier nicht viele Hotels haben, lass
         mich schon mal, ich schaue schon mal nach, wie viele Hotels wir
         ueberhaupt im Angebot haben." Der Satz muss VOR der Arbeit stehen,
         sonst sieht man nur das Ergebnis und nicht, dass gearbeitet wurde.

         Die Ansage kann nur der Kern machen: Das Modell weiss an dieser
         Stelle noch nicht, was herauskommt, es wuerde also entweder etwas
         behaupten oder die Ansage weglassen. Der Kern weiss, dass jetzt
         eine Suche kommt und mit welchen Vorgaben - und er behauptet
         nichts ueber das Ergebnis. Nur, dass er nachsieht.

         Genauso gebaut wie die Ansage des Rundgangs. */
      if (stufe === 1 && !kern.lauf.gesuchtMit && !kern.lauf.rechercheAngesagt) {
        kern.lauf.rechercheAngesagt = true;
        const wohin = p.zielId && typeof ZIEL_NACH_ID !== "undefined" ? (Werkzeugkasten.ortSatz(p.zielId) || "")
          : p.zieleAuswahl?.length ? "in den ausgewählten Regionen"
            : p.richtung === "warm" ? "in den warmen Regionen" : p.richtung === "kalt" ? "in den kalten Regionen" : "";
        const wann = p.monat && typeof MONATSNAMEN !== "undefined" ? `im ${MONATSNAMEN[p.monat - 1]}` : "";
        const art = Werkzeugkasten.artWort(p, true);
        kern.sagen(`Ich sehe erst mal nach, wie viele ${art} es ${[wohin, wann].filter(Boolean).join(" ")} überhaupt gibt und was frei ist.`.replace(/\s+/g, " "));
        kern.notieren("recherche_angesagt", { ziel: p.zielId || p.richtung || null, monat: p.monat || null });
      }

      // Seite bedienen
      const zielName = p.zielId && typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[p.zielId]?.name : "";
      const passtJetzt = () => {
        if (Werkzeuge.seite() !== "results") return false;
        const q = new URLSearchParams(location.search);
        const alter = (p.kinderAlter || []).join(",");
        return (q.get("type") || "hotel") === Werkzeugkasten.seitenTyp(p)
          && (q.get("q") || "") === (zielName || "")
          && (fest ? (q.get("from") === zeitraum.von && q.get("to") === zeitraum.bis)
                   : (q.get("flex") === "1" && q.get("monat") === flex.monat && +q.get("nights") === +flex.naechte))
          && +(q.get("adults") || 2) === +p.erwachsene && +(q.get("children") || 0) === +p.kinder
          && (!p.kinder || (q.get("ages") || "") === alter)
          // Seit dem 22.11.2026 immer ohne Flug in der Suche (siehe unten)
          && (p.flug == null || (q.get("flight") || "0") === "0")
          /* Verglichen wird mit derselben Uebersetzung, die auch schreibt
             (`Flug.codeText`). Stand hier `Flug.code`, war der Vergleich
             bei zwei Flughaefen nie gleich - und der Agent fuellte die
             Maske in jedem Zug neu aus. */
          && true;
      };
      const maskeText = () => [zielName, Werkzeugkasten.artWort(p, false).replace(/^eine? /, ""),
        fest ? `${zeitraum.von} bis ${zeitraum.bis}` : `${flex.monat}, ${flex.naechte} Nächte, Datum offen`,
        `${p.erwachsene} Erw.`, p.kinder ? `${p.kinder} ${p.kinder === 1 ? "Kind" : "Kinder"} (${(p.kinderAlter || []).join(", ")} J.)` : null,
        null].filter(Boolean).join(", ");

      if (stufe === 1) {
        const seite = Werkzeuge.seite();
        // Die Art (Hotel oder Ferienwohnung) laesst sich nur auf der
        // Startseite umstellen - auf der Trefferliste sind die Reiter
        // ausgeblendet, und ein Klick darauf ging ins Leere (0/0)
        const artFalsch = seite === "results" && (new URLSearchParams(location.search).get("type") || "hotel") !== Werkzeugkasten.seitenTyp(p);
        // Nur die Art falsch: Reiter im Kopf statt Startseite (21.11.2026,
        // siehe Werkzeuge.reiterWechseln). Gespeichert wird vor dem Klick -
        // der Seitenwechsel beginnt mit ihm.
        if (artFalsch && Werkzeuge.hatSuchmaske() && typeof Werkzeuge.reiterWechseln === "function") {
          kern.sichern();
          const w = await Werkzeuge.reiterWechseln(Werkzeugkasten.seitenTyp(p));
          if (w.ok) {
            kern.notieren("art_ueber_reiter", { typ: Werkzeugkasten.seitenTyp(p) });
            return { navigiert: true, stufe: 1 };
          }
        }
        if (!Werkzeuge.hatSuchmaske() || artFalsch) {
          await Werkzeuge.zurStartseite();
          return { navigiert: true, stufe: 1 };
        }
        // Steht die Maske schon so, wie sie sein soll, wird sie nicht noch
        // einmal ausgefuellt (sonst lief der Agent zweimal durch die Leiste)
        if (!passtJetzt()) {
          kern.sperreAn();
          kern.phase("Füllt die Suchmaske aus");
          // Mehrere Abflughaefen kommen als "Hamburg, Muenchen" - codeText
          // macht daraus "HAM,MUC". Dieselbe Funktion prueft oben nach.
          const abFuerMaske = typeof Flug === "undefined" ? "" : Flug.codeText(p.flugAb);
          /* Gesucht wird ohne Flug (22.11.2026, Ben: Variante A). Unterkunft
             und Flug sind getrennt: Karten, Budget und Vorschlaege zeigen die
             Unterkunft, der Flug kommt erst in der Kasse dazu - dort klickt
             kasseFlug "Flug dazubuchen". Der Flughafen wird schon gemerkt. */
          const flug = p.flug != null ? { mit: false, ab: abFuerMaske, klasse: p.flugKlasse || "economy" } : null;
          if (flug && typeof Flug !== "undefined") Flug.set(flug);
          const e = await Werkzeuge.suchen({ typ: Werkzeugkasten.seitenTyp(p), ziel: zielName || "", von: zeitraum.von, bis: zeitraum.bis,
            erwachsene: p.erwachsene, kinder: p.kinder, kinderAlter: p.kinderAlter || null, flug, flex });
          if (!e.ok) { kern.sperreAus(); return { ergebnis: { fehler: e.text } }; }
          kern.logZeile(`Suchmaske gesetzt: ${maskeText()}`, "ergebnis");
          if (e.daten?.navigiert) return { navigiert: true, stufe: 2 };
          await Zeiger.warte(400);
        }
        stufe = 2;
      }
      // Stufe 2: auf der Trefferliste. Erst pruefen, ob die Maske wirklich
      // das zeigt, was im Stand steht - einmal wird korrigiert
      if (Werkzeuge.seite() !== "results") return { ergebnis: { fehler: "Die Trefferliste ist nicht offen." } };
      if (!passtJetzt()) {
        const au = kern.lauf.ausstehend;
        if (au && !au.korrigiert) {
          au.korrigiert = true;
          kern.notieren("maske_korrigiert", { soll: maskeText(), ist: location.search });
          kern.logZeile("Die Maske stimmt nicht mit den Angaben überein, ich stelle sie neu ein", "hinweis");
          return this.werkzeuge.suchen.call(this, a, kern, 1);
        }
        kern.notieren("maske_abweichung", { soll: maskeText(), ist: location.search });
        /* Nie still weitersuchen (29.11.2026, Ben): Liess sich die Maske auch
           im zweiten Anlauf nicht einstellen, sagt der Agent, was nicht ging,
           statt mit einem anderen Stand weiterzuzaehlen. */
        const q = new URLSearchParams(location.search), was = [];
        if (+(q.get("adults") || 2) !== +p.erwachsene || +(q.get("children") || 0) !== +(p.kinder || 0)) was.push(`die Reisenden (${p.erwachsene} Erwachsene${p.kinder ? `, ${p.kinder} ${p.kinder === 1 ? "Kind" : "Kinder"}` : ""})`);
        if (fest && (q.get("from") !== zeitraum.von || q.get("to") !== zeitraum.bis)) was.push("die Reisedaten");
        if (!fest && flex && (q.get("monat") !== flex.monat || +q.get("nights") !== +flex.naechte)) was.push("Monat und Dauer");
        Werkzeugkasten.grenzeSagen(kern, "suche", `Ich konnte ${was.length ? was.join(" und ") : "nicht alles"} in der Suchmaske nicht wie besprochen einstellen, die Trefferliste weicht deshalb ab. Sag mir gern, ob ich etwas anpassen soll.`);
        kern.lauf.maskeAbweichungGesagt = kern.lauf.zugSeit;
      }
      kern.sperreAn();
      kern.phase("Stellt die Filter ein");
      // Kein "Filter zuruecksetzen" mehr: filterSetzen gleicht Soll und Ist
      // Haken fuer Haken ab und laesst stehen, was stimmt (03.10.2026)
      const gesetzt = await Werkzeuge.filterSetzen(Werkzeugkasten.filterWerte(p));
      // Woran ein Abgleich scheitern kann: was die Spalte nicht hergab
      kern.lauf.nichtGesetzt = gesetzt?.daten?.nichtGesetzt?.length ? gesetzt.daten.nichtGesetzt : null;
      // Womit die Spalte jetzt wirklich dasteht - der Vergleichspunkt fuer
      // spaeter, wenn jemand anderes die Seite angefasst hat
      kern.lauf.filterAbdruck = gesetzt?.daten?.abdruck || Werkzeuge.filterAbdruck();
      kern.lauf.filterFremd = false;
      // Was jetzt in der Spalte steht, hat der Agent gesetzt - danach nicht mehr erfragen
      try { kern.lauf.agentAuswahl = Werkzeuge.seitenAuswahl().map((x) => x.schluessel); } catch { /* egal */ }
      if (gesetzt.text) kern.logZeile(gesetzt.text, "ergebnis");
      /* Sortiert wird nur, wenn die Person es gesagt hat.
         ----------------------------------------------------------------
         Hier stand als Rueckfall "preis-asc": Der Agent stellte die Liste
         also bei jeder Suche auf "billigste zuerst", auch bei der ersten
         Umschau, bei der noch niemand ueber Preise gesprochen hatte. Fuer
         die Person sah es aus, als haette er eine Vorgabe erfunden - und
         fuer die Erhebung waere es eine ungewollte Manipulation der
         Reihenfolge, also genau dessen, was untersucht werden soll. */
      const nach = p.sortierung === "preis" ? "preis-asc" : (p.sortierung === "bewertung" ? "rating" : null);
      if (nach) { kern.phase("Sortiert die Liste"); await Werkzeuge.sortieren(nach); }
      let gelesen = { daten: { treffer: [] } };
      /* Ganz durch die Liste nur, wenn sich die Lage geaendert hat
         (21.11.2026). Ben: Das Durchgehen dient dazu, zu wissen, welche
         Regionen zur Verfuegung stehen - "aber er muss ja nicht durchgehen
         dann jedes Mal, wenn er einen Filter umsetzt." Gemeldet: 38
         Sekunden fuer "Nur Fruehstueck".
         Die Lage ist, was die Regionen der Liste bestimmt: Ziel und
         Regionen, Zeitraum, Reisende. Fruehstueck, Preis, Pool, die Art
         und der Flug aendern sie nicht - dann klickt er auf Suchen und
         liest die Zahl von der Seite ab. */
      const qJetzt = new URLSearchParams(location.search);
      const lageJetzt = JSON.stringify([qJetzt.get("q") || "", qJetzt.get("from") || "", qJetzt.get("to") || "",
        qJetzt.get("flex") || "", qJetzt.get("monat") || "", qJetzt.get("nights") || "",
        qJetzt.get("adults") || "", qJetzt.get("children") || "",
        [...(Werkzeugkasten.filterWerte(p).ziele || [])].sort(), p.richtung || ""]);
      if (darfEmpfehlen) {
        kern.phase("Geht die Trefferliste durch");
        // Halte bei den Haeusern, die fuer die Vorlage in Frage kommen (C12)
        let halteIds = null;
        try { halteIds = sortiere(Werkzeugkasten.budgetMitFlugPuffer(imKatalog.slice(), p)).slice(0, 20).map((h) => h.id); } catch { halteIds = null; }
        gelesen = await Werkzeuge.ergebnisseLesen(8, { halteIds });
      } else if (Werkzeuge.seite() === "results") {
        if (kern.lauf.ueberflogenFuer === lageJetzt) {
          kern.phase("Prüft die Trefferzahl");
          await Werkzeuge.trefferZahlZeigen();
        } else {
          // Erste Umschau: einmal ganz durch die Liste, ohne in Haeuser zu gehen
          kern.phase("Geht die Trefferliste durch");
          await Werkzeuge.listeUeberfliegen();
          if (!Zeiger.abbruch) kern.lauf.ueberflogenFuer = lageJetzt;
        }
      }
      kern.sperreAus();
      // Die Seite kennt nur grobe Stufen (Note ab 4,0 oder 4,5; Strand bis
      // 1 km). Die genauen Vorgaben der Person prueft der Agent selbst -
      // sonst landete ein Haus mit 4,1 in der Vorlage, obwohl 4,3 verlangt war.
      const genau = new Set(imKatalog.map((h) => h.id));
      const seitenIds = (gelesen.daten?.treffer || []).map((t) => t.id).filter((id) => genau.has(id));
      let liste = darfEmpfehlen
        ? (seitenIds.length ? sortiere(seitenIds.map((id) => getItemById(id)).filter(Boolean)) : [])
        : imKatalog;
      // Zeigt die Seite (acht gelesene Karten) zu wenige passende, nimmt der
      // Agent den Rest aus dem Katalog dazu - dieselben Haeuser, nur weiter unten
      if (darfEmpfehlen && liste.length < 3) liste = sortiere([...new Map([...liste, ...imKatalog].map((h) => [h.id, h])).values()]);

      /* Keine Bewertungen mehr in der Trefferliste (21.11.2026).
         ----------------------------------------------------------------
         Hier fuhr der Agent fuenf Karten an ("X: Bewertungen") und galt
         danach als jemand, der Lob und Kritik dieser Haeuser kennt. Ben:
         Bewertungen stehen nur auf der Hausseite - dort liest er sie
         (Rundgang, bewertungen_lesen). In der Liste sieht er Note und
         Anzahl, die Halte dafuer liegen jetzt in ergebnisseLesen. Der
         alte Block liegt in _backup/vor-blockC-2026-11-21. */
      kern.lauf.runde = (kern.lauf.runde || 0) + 1;
      const gesamt = Werkzeuge.zustand().trefferGesamt ?? liste.length;
      kern.notieren("suche", { weg: "seite", treffer: gesamt, filter: Werkzeugkasten.filterText(p), empfehlung: darfEmpfehlen, selbst });
      const e = await antwort(liste, "Seite bedient, Trefferliste steht", gesamt);
      return { ergebnis: e, log: `Trefferliste: ${gesamt} Treffer (${Werkzeugkasten.filterText(p)})${darfEmpfehlen || selbst ? "" : " - erst die Beratung, dann Vorschläge"}` };
    },

    async haus_details(a, kern, stufe = 1) {
      const item = typeof getItemById === "function" ? getItemById(a.id) : null;
      if (!item) return { ergebnis: { fehler: `${a.id} kenne ich nicht.` } };
      /* Erst nachsehen, dann sagen (25.11.2026, Bens Durchgang).
         --------------------------------------------------------------
         "Worin unterscheiden sie sich?" beantwortete der Agent aus dem
         Katalog, waehrend im Chat "Sieht sich einzelne Hotels an" stand.
         Jetzt geht er hin: bei einem Vergleich auf alle Haeuser der Auswahl
         (in Kartenreihenfolge), sonst auf das eine - und umrandet die
         Zahlen, ueber die er spricht. Zurueck bringt ihn der Rahmen (C15,
         Kern.rahmenZurueck), auch in die Kasse. */
      const nach = await Werkzeugkasten.nachsehen(a.id, kern, stufe);
      if (nach?.navigiert || nach?.fertig) return nach.fertig || nach;
      kern.logZeile(`Haus angesehen: ${item.name}`, "schritt");
      const p = kern.lauf.profil;
      await kern.denkpause(700, "liest nach…");
      // Die Hausseite ist offen - damit darf der Agent auch die Teilnoten
      // und das Gelobte/Kritisierte dieses Hauses kennen (siehe kompakt)
      kern.lauf.gelesen = kern.lauf.gelesen || {};
      kern.lauf.gelesen[item.id] = kern.lauf.gelesen[item.id] || "hausseite";
      const k = Werkzeugkasten.kompakt(item, p, kern.lauf.gelesen);
      const naechte = p.naechte || null;
      const zimmer = Math.max(1, p.zimmer || 1);
      const gebuehr = item.type === "apartment" ? (item.cleaningFee || 0) : 35 * zimmer;
      const proNacht = k.preisProNacht;
      /* Eine Rechnung mit Seite und Kasse (aufenthaltKosten): das
         guenstigste passende Zimmer, die Verpflegung pro Person. */
      const personen = (p.erwachsene || 0) + (p.kinder || 0);
      const basisK = aufenthaltKosten(item, p.monat || null, p, naechte || 7);
      const passend = basisK.zimmer;
      const preise = item.type === "apartment"
        ? { proNacht, ...(naechte ? { gesamtInklEndreinigung: basisK.gesamt } : {}) }
        : { zimmer: passend ? `${passend.name} (bis ${passend.maxGuests} Personen, ${basisK.zimmerProNacht} € pro Nacht${zimmer > 1 ? ` je Zimmer, ${zimmer} Zimmer` : ""})` : null,
            jeVerpflegung: (item.boards || []).map((b) => {
            const kb = aufenthaltKosten(item, p.monat || null, p, naechte || 7, { zimmer: passend, board: b.key });
            const flugGesamt = p.flug && typeof Flug !== "undefined" ? (Flug.paket(item, personen || 1, p.flugKlasse || null)?.gesamt ?? null) : null;
            return {
              verpflegung: (typeof BOARD_LABELS !== "undefined" && BOARD_LABELS[b.key]) || b.key,
              proPersonUndNacht: b.priceDelta || 0,
              proNachtFuerAlle: kb.proNacht,
              ...(naechte ? { unterkunftGesamt: kb.gesamt } : {}),
              ...(naechte && flugGesamt != null ? { flugGesamt, gesamtMitFlug: kb.gesamt + flugGesamt } : {}),
            };
          }), weitereZimmer: (item.rooms || []).filter((r) => r !== passend).map((r) => ({ name: r.name, bisPersonen: r.maxGuests, aufpreisProNacht: r.priceDelta })) };
      const kurz = typeof aspektKurzfassung === "function" ? aspektKurzfassung(item) : null;
      kern.notieren("haus_genannt", { id: item.id, absicht: "details" });
      return {
        ergebnis: {
          ...k, beschreibung: item.shortDescription, highlights: (item.highlights || []).slice(0, 4),
          kmZumZentrum: item.distanceToCenter ?? null, kmZumFlughafen: item.distanceToAirport ?? null,
          preise: { hinweis: naechte ? `fuer ${naechte} Naechte, ${zimmer} Zimmer, ${personen || "?"} Personen. Nenn die Zahlen genau so - nicht rechnen, nicht mischen: je Verpflegung steht der Gesamtpreis (unterkunftGesamt) und mit Flug (gesamtMitFlug).` : "Naechte unbekannt, daher kein Gesamtpreis", ...preise },
          ...(p.budgetGesamt ? { budgetGesamt: p.budgetGesamt } : {}),
          // Die Teilnoten stehen hier bewusst nicht mehr drin. Sonst
          // konnte das Modell ueber Bewertungen reden, ohne sie gelesen zu
          // haben - der Schritt, der auf der Seite sichtbar sein soll.
          bewertungen: kurz ? { anzahl: item.reviewCount, gesamtnote: item.rating,
            hinweis: "Fuer Teilnoten, Lob und Kritik ruf bewertungen_lesen - erst dann darfst du dazu etwas sagen." } : null,
          haeltGemerkteVorgabenEin: typeof Politik !== "undefined" ? Politik.erfuellt(item, proNacht, p) : null,
          ...(nach?.ohneSeite ? { nichtNachgesehen: nach.ohneSeite } : {}),
        },
        log: `${item.name} nachgeschlagen`,
      };
    },

    async auswahl_vorlegen(a, kern) {
      const offen = Werkzeugkasten.nochOffen(kern.lauf.profil, kern.lauf);
      if (offen.pflicht.length) {
        kern.notieren("vorlage_zu_frueh", { offen: offen.pflicht });
        return { ergebnis: { fehler: "noch nicht", nochZuBesprechen: offen.pflicht, hinweis: "Erst die Beratung zu Ende fuehren (Preis fest oder offen, Wuensche, Top 3 oder selbst schauen), dann vorlegen." } };
      }
      /* Zweiter Haltepunkt fuer die Anzahl (18.11.2026).
         ----------------------------------------------------------------
         Normalerweise hat `Kern.anzahlVorRundgang` schon vor dem Rundgang
         gefragt und gibt hier null zurueck. Der Aufruf bleibt trotzdem
         stehen: Das Modell kann `auswahl_vorlegen` auch ohne den Fahrplan
         rufen, und dann waere sonst nie gefragt worden. `anzahlBestaetigt`
         sorgt dafuer, dass die Frage genau einmal kommt. */
      const anzahlHalt = kern.anzahlVorRundgang(kern.lauf.profil || {}, (a.ids || []).length || 3);
      if (anzahlHalt) return anzahlHalt;
      const wieViele = Math.max(2, Math.min(6, kern.lauf.profil?.anzahlVorschlaege || 3));
      const bekannt = (a.ids || []).filter((id) => typeof getItemById === "function" && getItemById(id));
      if (!bekannt.length) return { ergebnis: { fehler: "Keine gueltigen Haus-ids." } };
      /* Vorgelegt wird nur, was zu den Vorgaben passt (20.11.2026).
         --------------------------------------------------------------
         Pruefung der Regeln, Runde 2: Das Modell kann dieses Werkzeug
         direkt rufen, und geprueft wurde nur, ob es die Haeuser gibt. Ein
         Haus aus einer aelteren Liste oder eins ohne den gewuenschten Pool
         kam so in die Vorlage - und das Partnerhaus wird aus genau dieser
         Menge gewaehlt. Jetzt gilt dieselbe Treffermenge wie fuer die
         Liste. Ausnahme: Haeuser, die die Person in ihrer letzten
         Nachricht selbst beim Namen nennt ("vergleich X und Y") - das ist
         ihr Wunsch, keine Auswahl des Modells. */
      const pj = kern.lauf.profil || {};
      let passend = null;
      try { passend = new Set(Werkzeugkasten.katalogTreffer(pj, Werkzeugkasten.filterAusStand(pj)).map((h) => h.id)); } catch { passend = null; }
      const zuletzt = String([...(kern.lauf.gespraech || [])].reverse().find((x) => x.role === "user")?.content || "").toLowerCase();
      const genannt = (id) => { const n = String(getItemById(id)?.name || "").toLowerCase(); return n.length > 3 && zuletzt.includes(n); };
      let ids = (passend ? bekannt.filter((id) => passend.has(id) || genannt(id)) : bekannt).slice(0, wieViele);
      /* Das vergleichbare Set gewinnt gegen die freie Wahl des Modells
         (25.11.2026) - ausser die Person hat selbst Haeuser genannt. */
      const setIds = kern.lauf.setIds || [];
      if (kern.lauf.setVergleichbar && setIds.length >= 2 && passend && setIds.every((id) => passend.has(id)) && !bekannt.some(genannt)
        && !ids.every((id) => setIds.includes(id))) {
        kern.notieren("vorlage_auf_set", { modell: ids, set: setIds });
        ids = setIds.slice();
      }
      const raus = bekannt.filter((id) => !ids.includes(id) && passend && !passend.has(id) && !genannt(id));
      if (raus.length) kern.notieren("vorlage_unpassend_entfernt", { ids: raus });
      if (!ids.length) return { ergebnis: { fehler: "Diese Haeuser passen nicht zu den jetzigen Vorgaben.",
        hinweis: "Nichts vorlegen. Ruf erst suchen mit den jetzigen Vorgaben und leg dann aus dieser Liste vor." } };
      kern.lauf.vorlageFuer = Werkzeugkasten.vorlageSchluessel(kern.lauf.profil);
      kern.lauf.vorlagen = Math.max(0, (kern.lauf.vorlagen || 1) - (kern.lauf.letzteVorlage?.join() === ids.join() ? 1 : 0));
      return kern.auswahlVorlegen(ids);
    },

    async haus_oeffnen(a, kern, stufe) {
      const item = typeof getItemById === "function" ? getItemById(a.id) : null;
      if (!item) return { ergebnis: { fehler: `${a.id} kenne ich nicht.` } };
      const schonOffen = Werkzeuge.seite() === "stay" && new URLSearchParams(location.search).get("id") === a.id;
      if (stufe === 1 && !schonOffen) {
        kern.lauf.gewaehlt = a.id;
        if ((kern.lauf.letzteVorlage || []).includes(a.id)) kern.notieren("auswahl", { id: a.id, runde: kern.lauf.runde, ueber: "agent" });
        kern.sperreAn();
        const e = await Werkzeuge.unterkunftOeffnen(a.id);
        if (!e.ok) {
          // Nicht in der sichtbaren Liste: direkt hin
          await Zeiger.warte(300);
          location.href = kern.linkZu(a.id, item.name).href;
        }
        return { navigiert: true, stufe: 2 };
      }
      kern.lauf.gewaehlt = a.id;
      kern.sperreAn();
      const b = await Werkzeuge.bewertungenLesen(a.id);
      kern.sperreAus();
      const d = b.daten || {};
      kern.lauf.gelesen = kern.lauf.gelesen || {};
      kern.lauf.gelesen[a.id] = "hausseite";
      kern.notieren("bewertungen_gelesen", { id: a.id, wo: "hausseite", aspekt: null, einzelne: d.sichtbarGelesen || 0 });
      /* Haeuser der Auswahl: feste Antwort vom Kern (04.10.2026).
         --------------------------------------------------------------
         Gemeldet: Bei "Mehr erfahren" fiel die Antwort je Haus anders
         aus, beim Partnerhaus sehr negativ - das Modell griff frei
         heraus, was es wollte. Fuer die Haeuser der Vorlage schreibt
         jetzt der Kern, nach demselben Schema fuer alle (hausSchema). */
      const vorlage = kern.lauf.letzteVorlage || [];
      if (vorlage.includes(item.id)) {
        const satz = Werkzeugkasten.hausSchema(item, kern.lauf.profil || {}, vorlage.indexOf(item.id));
        if (satz) {
          kern.sagen(satz, "bot", null, { aktionen: [{ text: "Vormerken", merken: item.id }] });
          kern.gespraechPush({ role: "assistant", content: satz });
          kern.lauf.kernWartet = true;
          kern.notieren("haus_schema", { id: item.id, partner: item.id === kern.lauf.partnerId });
          return { ergebnis: { geoeffnet: item.name, id: item.id, gesagt: true,
            hinweis: "Die Zusammenfassung zu diesem Haus steht schon im Chat, nach demselben Schema wie bei den anderen. Schreib nichts dazu." },
            log: `${item.name} geöffnet, Zusammenfassung nach Schema` };
        }
      }
      return {
        ergebnis: { geoeffnet: item.name, id: item.id, bewertungenAusgewertet: d.anzahl ?? item.reviewCount,
          gelobt: d.gelobt || [], kritisiert: d.kritisiert || [],
          jeAspekt: (d.bilanz || []).slice(0, 6).map((x) => ({ aspekt: x.aspekt || x.label, teilnoteVon10: Politik.teilnote(x.anteilPositiv ?? 0), rueckmeldungen: x.erwaehnungen })),
          stimmen: (d.stimmen || []).slice(0, 4).map((x) => ({ gast: x.autor, note: x.note, titel: x.titel, text: x.text })),
          hinweis: "Die Person sieht die Seite jetzt. Fass in zwei, drei Saetzen zusammen, was fuer sie wichtig ist, und frag, ob du vormerken, buchen (je nach Freigabe) oder zurueck sollst." },
        log: `${item.name} geöffnet, ${d.anzahl ?? item.reviewCount} Bewertungen gelesen`,
      };
    },

    /* Bewertungen lesen - und zwar sichtbar.
       ----------------------------------------------------------------
       Der Agent hat bisher ueber Bewertungen gesprochen, ohne dass sich
       die Seite bewegte: Die Zahlen lagen im Katalog, also war das
       Lesen technisch ueberfluessig. Fuer die Person sah es aus wie
       eine Behauptung. Dieses Werkzeug macht den Schritt sichtbar -
       auf der Hausseite durch die Bewertungen selbst, auf der
       Trefferliste ueber die Karte des Hauses - und merkt sich, welche
       Haeuser der Agent wirklich gelesen hat. */
    /* Was der Agent tut, steht auch im aufklappbaren Block (17.11.2026).
       ------------------------------------------------------------------
       Bens Durchlauf: Bei den langen Abschnitten - Bewertungen lesen,
       Hausdetails holen, FAQ nachschlagen - erschien keine Schrittzeile.
       Gerade dort waere sie am wichtigsten, denn das sind die Stellen,
       an denen der Agent etwas erfaehrt, das die Person nicht sieht.

       Fuer die Erhebung ist das nicht nebensaechlich: Der Block ist in
       beiden Armen das, was von der Arbeit nachlesbar bleibt. Was dort
       fehlt, fehlt in Arm B vollstaendig. */
    async bewertungen_lesen(a, kern, stufe) {
      const item = typeof getItemById === "function" ? getItemById(a.id) : null;
      if (!item) return { ergebnis: { fehler: `${a.id} kenne ich nicht.` } };
      kern.logZeile(`Bewertungen gelesen: ${item.name}`, "schritt");
      const aspekt = String(a.aspekt || "").trim();
      const seite = Werkzeuge.seite();
      const aufDerHausseite = seite === "stay" && new URLSearchParams(location.search).get("id") === a.id;
      const darfBedienen = kern.darf("suchen");

      // Bewertungen stehen auf der Hausseite. Wer darf, geht auch hin -
      // sonst faehrt der Zeiger nur ueber eine Trefferkarte, auf der gar
      // keine Bewertung steht, und das Lesen bleibt eine Behauptung.
      if (stufe === 1 && darfBedienen && !aufDerHausseite) {
        kern.lauf.gewaehlt = a.id;
        kern.sperreAn();
        const e = await Werkzeuge.unterkunftOeffnen(a.id);
        if (!e.ok) {
          await Zeiger.warte(300);
          location.href = kern.linkZu(a.id, item.name).href;
        }
        return { navigiert: true, stufe: 2 };
      }

      /* Erst fragen, dann lesen - einmal je Gespraech.
         ----------------------------------------------------------------
         Nur wenn kein Aspekt im Aufruf steht und die Person auch sonst
         nichts genannt hat. Sagt sie "einfach alles", liest er wie
         vorher; nennt sie etwas, haelt er an den passenden Stimmen an. */
      if (!aspekt) {
        const br = Werkzeugkasten.bewertungsRueckfrage(item, kern.lauf.profil || {}, kern.lauf);
        if (br) {
          kern.lauf.bewertungsFrage = true;
          kern.lauf.anreiseChips = br.chips;
          kern.notieren("bewertungs_rueckfrage", { id: a.id, themen: br.themen });
          return { ergebnis: { fehler: "Noch nicht gelesen", frage: br.satz,
            hinweis: "Sag genau diesen Satz, Wort fuer Wort, und warte auf die Antwort. "
              + "Danach bewertungen_lesen noch einmal rufen, mit ihrem Stichwort als aspekt - "
              + "oder bewertungen_durchsuchen, wenn sie etwas Bestimmtes genannt hat." } };
        }
      }

      kern.sperreAn();
      const b = await Werkzeuge.bewertungenLesen(a.id, { aspekt });
      kern.sperreAus();
      const d = b.daten || {};
      const wo = d.sichtbarGelesen ? "hausseite" : "katalog";

      kern.lauf.gelesen = kern.lauf.gelesen || {};
      kern.lauf.gelesen[a.id] = wo;
      kern.notieren("bewertungen_gelesen", { id: a.id, wo, aspekt: aspekt || null, einzelne: d.sichtbarGelesen || 0 });

      return {
        ergebnis: {
          haus: item.name, id: item.id, gesamtnote: item.rating,
          bewertungenAusgewertet: d.anzahl ?? item.reviewCount,
          ...(d.sichtbarGelesen ? { einzelneGelesen: d.sichtbarGelesen } : {}),
          gelobt: d.gelobt || [], kritisiert: d.kritisiert || [],
          jeAspekt: (d.bilanz || []).slice(0, 6).map((x) => ({ aspekt: x.aspekt || x.label,
            teilnoteVon10: Politik.teilnote(x.anteilPositiv ?? 0), rueckmeldungen: x.erwaehnungen })),
          stimmen: (d.stimmen || []).slice(0, 4).map((x) => ({ gast: x.autor, note: x.note, titel: x.titel, text: x.text })),
          hinweis: "Teilnoten als 'x von 10' nennen, nie als Prozent. Wird es konkret, gib wieder, was in stimmen steht - erfinde keine Inhalte, die dort nicht vorkommen."
            // C13: ehrlich, wie viel im Wortlaut gelesen wurde
            + (d.sichtbarGelesen && (item.reviewCount || 0) > d.sichtbarGelesen
              ? ` Sag nie, du haettest alle ${item.reviewCount} gelesen: im Wortlaut gelesen hast du ${d.sichtbarGelesen}, die Teilnoten rechnen ueber alle.` : ""),
        },
        log: `${item.name}: ${(d.anzahl ?? item.reviewCount).toLocaleString("de-DE")} Bewertungen ausgewertet${d.sichtbarGelesen ? `, ${d.sichtbarGelesen} im Wortlaut gelesen` : ""}`,
      };
    },

    /* Im FAQ nachschlagen - sichtbar.
       ----------------------------------------------------------------
       Zwei Stufen wie beim Lesen der Bewertungen: erst auf die FAQ-Seite,
       dann zum passenden Eintrag fahren und ihn hervorheben. Wer
       zusieht, soll sehen, woher die Antwort kommt.

       Danach geht es zurueck, wo die Person war - eine Frage nach der
       Stornofrist darf nicht die Trefferliste kosten. */
    async faq_nachschlagen(a, kern, stufe) {
      const frage = String(a.frage || "").trim();
      if (typeof faqSuchen !== "function") {
        return { ergebnis: { fehler: "Das FAQ steht hier nicht bereit" } };
      }
      /* Erst der Eintrag, den das Modell nach der Bedeutung gewaehlt hat
         (eintrag, sonst faq_eintrag aus stand_merken dieses Zuges), danach
         die Stichwortsuche als Rueckfall und Ergaenzung (28.11.2026). */
      const gewaehltId = a.eintrag || (kern.lauf.faqEintrag && kern.lauf.faqEintrag.zug === kern.lauf.zugSeit ? kern.lauf.faqEintrag.id : null);
      const gewaehlt = gewaehltId && typeof FAQ !== "undefined" ? FAQ.find((e) => e.id === gewaehltId) : null;
      const suche = faqSuchen(frage);
      const treffer = gewaehlt
        ? [{ ...gewaehlt, antwort: typeof gewaehlt.antwort === "function" ? gewaehlt.antwort() : gewaehlt.antwort }, ...suche.filter((t) => t.id !== gewaehlt.id)].slice(0, 3)
        : suche;
      if (gewaehlt) kern.notieren("faq_vom_modell", { id: gewaehlt.id });
      kern.logZeile(`Im FAQ nachgeschlagen: ${frage.slice(0, 60)}`, "schritt");
      if (!treffer.length) {
        kern.notieren("faq_ohne_treffer", { frage: frage.slice(0, 120) });
        return {
          ergebnis: { gefunden: 0, frage,
            hinweis: "Dazu steht nichts im FAQ der Seite. Sag in einem Satz, dass du nur auf das FAQ "
              + "zugreifen kannst und die Frage daraus nicht beantworten laesst, und biete an, was du "
              + "stattdessen tun kannst (suchen, ein Haus ansehen, den Kundenservice nennen). "
              + "Erfinde keine Auskunft und rate nicht." },
          log: `Im FAQ nachgesehen: nichts zu „${frage.slice(0, 40)}“`,
        };
      }

      /* Hinfahren lohnt nur, wenn der Agent die Seite bedienen darf und
         nicht schon dort steht. Der Rueckweg wird gemerkt. */
      const aufFaq = Werkzeuge.seite() === "faq";
      if (stufe === 1 && kern.darf("suchen") && !aufFaq) {
        kern.lauf.faqZurueck = location.href;
        /* Erst speichern, dann klicken (21.11.2026).
           Ben: "Beim ersten Mal ist er wieder sauber auf die Startseite
           gegangen, beim zweiten Mal nicht." Der Klick auf "Fragen"
           startet den Seitenwechsel sofort; gespeichert hat der Kern aber
           erst, nachdem der Klick fertig war (rund 150 ms spaeter). Kam
           die FAQ-Seite schneller - beim zweiten Mal aus dem Cache -, war
           der Rueckweg nie gespeichert, und der Agent blieb dort. */
        if (kern.lauf.ausstehend) kern.lauf.ausstehend.stufe = 2;
        kern.sichern();
        kern.sperreAn();
        /* Sichtbar oben auf "Fragen" klicken (20.11.2026).
           Ben: "Man sieht nicht, wie er oben auf den Reiter Fragen klickt,
           sondern er ist direkt auf dem Reiter Fragen. Das geht zu
           schnell. Da muss er erst mal raufklicken, damit man versteht,
           wo er jetzt raufgeht." Bis hierher sprang die Seite per Adresse.
           Den Eintrag findet die FAQ-Seite danach selbst wieder: Der
           Aufruf kommt in Stufe 2 mit derselben Frage zurueck. Fehlt der
           Link (andere Seite ohne Kopfzeile), bleibt es beim Sprung. */
        const link = Werkzeuge.finde(".header-action[href='faq.html']") || Werkzeuge.finde("a[href='faq.html']");
        if (link) {
          await Zeiger.klicke(link, { hinweis: "Fragen öffnen" });
        } else {
          await Zeiger.warte(250);
          location.href = `faq.html?frage=${encodeURIComponent(treffer[0].id)}`;
        }
        return { navigiert: true, stufe: 2 };
      }

      if (aufFaq) {
        // Sichtbar zum Eintrag und kurz darauf verweilen
        const el = document.getElementById(treffer[0].id);
        if (el) {
          try { el.open = true; } catch { /* kein details-Element */ }
          await Zeiger.lies(el, { dauer: 900, hinweis: "Antwort im FAQ" });
        }
        kern.sperreAus();
      }
      kern.notieren("faq_treffer", { frage: frage.slice(0, 120), ids: treffer.map((t) => t.id) });
      // Fuer die Sperre "Behauptung ohne Recherche" im Kern: Dieser Zug
      // hat im FAQ nachgesehen (20.11.2026, siehe dort).
      kern.lauf.faqBelegtFuer = (kern.lauf.gespraech || []).filter((n) => n.role === "user").length;

      /* Zurueck, wo die Person war. Ohne das stuende sie nach einer
         Zwischenfrage im FAQ statt in ihrer Trefferliste. */
      const zurueck = kern.lauf.faqZurueck;
      if (zurueck && Werkzeuge.seite() === "faq") {
        kern.lauf.faqZurueck = null;
        kern.sichern();
        await Zeiger.warte(400);
        location.href = zurueck;
        return { navigiert: true, stufe: 3 };
      }

      /* Zur Flugklasse die echten Zahlen (03.10.2026). Gemeldet: "Premium
         Economy kostet etwa 33 Euro pro Nacht und Zimmer mehr" - die
         Klasse betrifft den Flug pro Person, nicht die Nacht. */
      const flugpreise = treffer.some((t) => t.id === "f-klasse") ? Werkzeugkasten.flugKlassenPreise(kern.lauf.profil || {}) : null;
      /* Die Zahlen sagt der Kern, nicht das Modell (03.11.2026).
         --------------------------------------------------------------
         Gemeldet: Auf "wie teuer ist das bei Business Class, Premium
         Class" kamen zuerst HOTELpreise - die standen im Kontext, weil
         der Agent kurz davor die Lage geschildert hatte, und das Modell
         griff danach. Die Zahlen im Werkzeugergebnis waren richtig, nur
         hat sie niemand ausgesprochen.

         Also derselbe Weg wie beim Rundgang und bei der Lage: Der Kern
         stellt den Satz aus den Daten in den Chat, und das Modell soll
         ihn nicht wiederholen. Damit kann die Zahl nicht mehr aus dem
         Zusammenhang stammen. */
      if (flugpreise && flugpreise.proPersonHinUndZurueck) {
        const teile = Object.entries(flugpreise.proPersonHinUndZurueck)
          .map(([label, wert]) => `${label} ${typeof wert === "number" ? `${wert} €` : wert}`);
        const wohin = flugpreise.ab && flugpreise.nach ? ` von ${flugpreise.ab} nach ${flugpreise.nach}` : "";
        kern.sagen(`Die Klasse betrifft nur den Flug, nicht die Unterkunft.`
          + ` Pro Person für Hin- und Rückflug${wohin}: ${teile.join(", ")}.`);
        kern.logZeile(`Flugklassen nachgesehen: ${teile.join(", ")}`, "ergebnis");
      }
      return {
        ergebnis: {
          gefunden: treffer.length,
          ...(flugpreise ? { flugpreise,
            flugHinweis: "Die Zahlen stehen schon im Chat - der Kern hat sie gesagt. Wiederhol sie NICHT "
              + "und nenn in derselben Antwort keine Uebernachtungspreise: Die Klasse betrifft den Flug pro "
              + "Person, nicht die Nacht und nicht das Zimmer. Sag hoechstens noch, wo man die Klasse "
              + "einstellt, und stell dann die naechste Frage." } : {}),
          antworten: treffer.map((t) => ({ frage: t.frage, antwort: t.antwort })),
          hinweis: "Antworte mit dem, was in antworten steht - in deinen Worten, aber ohne etwas "
            + "hinzuzufuegen, was dort nicht steht. Eine Antwort reicht meistens; nenn nur dann eine "
            + "zweite, wenn sie wirklich zur Frage gehoert.",
        },
        log: `Im FAQ nachgesehen: ${treffer.map((t) => t.frage).slice(0, 2).join(" / ")}`,
      };
    },

    async haus_suchen(a, kern, stufe) {
      const p = kern.lauf.profil || {};
      const alle = [...(typeof HOTELS !== "undefined" ? HOTELS : []), ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])];
      const urlId = new URLSearchParams(location.search).get("id");
      let item = a.id ? getItemById(a.id) : null;
      if (!item && a.name) {
        const n = String(a.name).toLowerCase();
        item = alle.find((h) => h.name.toLowerCase() === n) || alle.find((h) => h.name.toLowerCase().includes(n) || n.includes(h.name.toLowerCase()));
      }
      if (!item && urlId) item = getItemById(urlId);
      if (!item && kern.lauf.gewaehlt) item = getItemById(kern.lauf.gewaehlt);
      if (!item) return { ergebnis: { fehler: "Welches Haus? Ich finde keins mit diesem Namen." } };
      const monat = Number.isInteger(a.monat) && a.monat >= 1 && a.monat <= 12 ? a.monat : (p.monat || null);
      const naechte = Number.isInteger(a.naechte) && a.naechte > 0 ? a.naechte : (p.naechte || 7);
      const probe = { ...p, monat, naechte };
      const name = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);

      if (stufe === 1 && Werkzeuge.seite() !== "results") {
        kern.notieren("haus_suchen", { id: item.id, monat, naechte });
        kern.sperreAn();
        kern.sichern();
        await Zeiger.warte(300);
        let href = `results.html?type=${item.type === "apartment" ? "apartment" : "hotel"}`;
        if (typeof Belegung !== "undefined") href = Belegung.anLink(href);
        location.href = href;
        return { navigiert: true, stufe: 2 };
      }
      // Auf der Liste: Filter heraus, Name und Monat in die Suche
      kern.sperreAn();
      try { await Werkzeuge.filterSetzen(Werkzeugkasten.filterWerte({})); } catch { /* Seite ohne Filter */ }
      const fw = monat ? Werkzeugkasten.flexWahl({ monat, naechte }) : null;
      await Werkzeuge.suchen({ ziel: item.name, ...(fw ? { flex: { monat: fw.monat, naechte } } : {}) });
      await Zeiger.warte(500);
      const karte = [...document.querySelectorAll("a.hotel-name")].find((x) => {
        try { return new URL(x.getAttribute("href"), location.href).searchParams.get("id") === item.id; } catch { return false; }
      });
      if (karte) { await Zeiger.insBlickfeld(karte.closest(".result-card") || karte); await Zeiger.warte(700); }
      kern.sperreAus();
      kern.lauf.gewaehlt = item.id;
      const frei = !monat || typeof freiImMonat !== "function" || freiImMonat(item, monat);
      if (!frei) {
        kern.sagen(`${item.name} ist im ${name(monat)} leider ausgebucht. Soll ich dir im ${name(monat)} ähnliche Häuser suchen?`);
        kern.lauf.kernWartet = true;
        return { ergebnis: { frei: false, haus: item.name, hinweis: "Steht schon im Chat. Schreib nichts dazu." } };
      }
      const k = aufenthaltKosten(item, monat, probe, naechte);
      const personen = Math.max(1, (p.erwachsene || 0) + (p.kinder || 0));
      // Nur die Unterkunft (22.11.2026, Variante A); der Flug kommt in der Kasse dazu
      const flug = null;
      const gesamt = k.gesamt + (flug ? flug.gesamt : 0);
      const vorher = p.monat && p.monat !== monat ? aufenthaltKosten(item, p.monat, p, p.naechte || 7).gesamt + (flug ? flug.gesamt : 0) : null;
      const euro = (n) => `${Math.round(n).toLocaleString("de-DE")} €`;
      const satz = [
        `${item.name}${monat ? ` im ${name(monat)}` : ""}: ${euro(k.proNacht)} pro Nacht für euch, für ${naechte} Nächte ${euro(gesamt)}${flug ? " mit Flug" : ""}.`,
        vorher != null ? `Im ${name(p.monat)} wären es ${euro(vorher)}.` : null,
        monat && p.monat && monat !== p.monat ? `Soll ich auf ${name(monat)} umstellen oder beim ${name(p.monat)} bleiben?` : "Soll ich es so für dich vormerken?",
      ].filter(Boolean).join(" ");
      kern.sagen(satz);
      kern.gespraechPush({ role: "assistant", content: satz });
      if (monat && p.monat && monat !== p.monat) {
        kern.lauf.chips = [`Auf ${name(monat)} umstellen`, `Beim ${name(p.monat)} bleiben`];
        AgentPanel.setSuggestions(kern.lauf.chips);
      }
      kern.lauf.kernWartet = true;
      kern.notieren("haus_gesucht", { id: item.id, monat, naechte, gesamt, gefunden: !!karte });
      kern.sichern();
      return { ergebnis: { haus: item.name, monat: monat ? name(monat) : null, gesamt, hinweis: "Preis und Frage stehen schon im Chat. Will die Person umstellen, ruf reisedaten_aendern mit dem Monat." },
        log: `${item.name} gezielt gesucht${monat ? ` (${name(monat)})` : ""}` };
    },

    /* Mietwagen suchen - siehe die Definition oben. Stufe 1 oeffnet den
       Reiter am Ziel, Stufe 2 stellt die Klasse sichtbar ein, faehrt die
       Liste ab und zeigt das Fenster mit drei Wagen. */
    async mietwagen_suchen(a, kern, stufe) {
      const p = kern.lauf.profil || {};
      const urlId = new URLSearchParams(location.search).get("id");
      const haus = (urlId && getItemById(urlId)) || (kern.lauf.gewaehlt && getItemById(kern.lauf.gewaehlt)) || null;
      const ziel = a.ziel || haus?.ziel || p.zielId || (kern.lauf.letzteVorlage?.length ? getItemById(kern.lauf.letzteVorlage[0])?.ziel : null);
      if (!ziel) return { ergebnis: { fehler: "Das Ziel steht noch nicht fest.", hinweis: "Frag, wohin es geht - erst dann gibt es Mietwagen dort." } };
      const personen = Math.max(1, (p.erwachsene || 0) + (p.kinder || 0));
      const klasse = a.klasse || (typeof Mietwagen !== "undefined" ? Mietwagen.klasseFuer(personen) : "Kompaktklasse");
      const tage = p.naechte || 7;
      if (stufe === 1 && !(Werkzeuge.seite() === "results" && new URLSearchParams(location.search).get("type") === "car")) {
        kern.lauf.mietwagenSuche = { ziel, klasse, zurueck: location.href };
        kern.notieren("mietwagen_suche", { ziel, klasse, personen });
        kern.sperreAn();
        kern.sichern();
        await Zeiger.warte(300);
        let href = `results.html?type=car&ziel=${encodeURIComponent(ziel)}`;
        if (typeof Reisedaten !== "undefined") href = Reisedaten.anLink(href);
        location.href = href;
        return { navigiert: true, stufe: 2 };
      }
      // Auf dem Reiter: Klasse sichtbar ankreuzen, Liste ansehen
      kern.sperreAn();
      const box = [...document.querySelectorAll(".js-carcat")].find((x) => x.value === klasse || x.dataset.value === klasse);
      if (box && !box.checked) await Werkzeuge.klickeFilterZeile(box, klasse);
      await Zeiger.warte(400);
      try { await Werkzeuge.ergebnisseLesen(3); } catch { /* Liste ohne Leser */ }
      kern.sperreAus();
      const wagen = typeof Mietwagen !== "undefined" ? Mietwagen.kandidaten(ziel, klasse) : [];
      if (wagen.length < 2) return { ergebnis: { fehler: `Am Ziel gibt es in der Klasse ${klasse} gerade keine Auswahl.` } };
      const kennzeichnung = kern.kennzeichnung();
      const kandidaten = wagen.map((c) => ({ id: c.id, wagen: c, partner: !!c.partnerwagen,
        preisText: `${(c.pricePerDay * tage).toLocaleString("de-DE")} €`, tageText: `${c.pricePerDay} € pro Tag` }));
      const zName = (typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[ziel]?.name) || ziel;
      kern.sagen(`Ich habe dir drei ähnliche Wagen der Klasse ${klasse} in ${zName} herausgesucht, alle mit ${wagen[0].seats} Sitzen und ${wagen[0].transmission}. Wähl im Fenster einfach einen aus.`);
      Mietwagen.zeigen(kandidaten, kern, { kennzeichnung, kontext: `${zName} · ${tage} Tage · ${klasse}`, tage });
      kern.lauf.mietwagenSuche = null;
      kern.sichern();
      return { ergebnis: { gezeigt: kandidaten.map((k) => ({ id: k.id, modell: k.wagen.model, vermieter: k.wagen.supplier, proTag: k.wagen.pricePerDay })),
        hinweis: "Die drei Wagen stehen im Fenster, und der Satz dazu steht schon im Chat. Schreib nichts dazu und empfiehl keinen - die Person waehlt selbst." },
        log: `Mietwagen: ${klasse} in ${zName}, ${kandidaten.length} Wagen gezeigt` };
    },

    /* Reisedaten aendern - siehe die Definition oben. Zwei Stufen: erst
       Stand aendern und (auf Haus- oder Kassenseite) die Hausseite mit
       den neuen Daten laden, dann dort berichten. */
    async reisedaten_aendern(a, kern, stufe) {
      const p = kern.lauf.profil || (kern.lauf.profil = {});
      const seite = Werkzeuge.seite();
      const name = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);
      const urlId = new URLSearchParams(location.search).get("id");
      const id = a.id || ((seite === "stay" || seite === "checkout") ? urlId : null);
      const item = id && typeof getItemById === "function" ? getItemById(id) : null;

      if (stufe === 2) {
        kern.sperreAus();
        const r = kern.lauf.reisedatenNeu || {};
        kern.lauf.reisedatenNeu = null;
        const k = item ? aufenthaltKosten(item, p.monat, p, p.naechte || 7) : null;
        const flug = item && p.flug && typeof Flug !== "undefined" ? Flug.paket(item, Math.max(1, (p.erwachsene || 0) + (p.kinder || 0)), p.flugKlasse || null) : null;
        return { ergebnis: { ok: true, umgestellt: r, haus: item?.name || null,
          ...(k ? { unterkunftGesamt: k.gesamt, ...(flug ? { mitFlug: k.gesamt + flug.gesamt } : {}) } : {}),
          hinweis: "Die Hausseite steht jetzt auf den neuen Daten. Sag in einem Satz, was sich geaendert hat und was es jetzt kostet. Frag dann, ob es so bleiben soll." },
          log: `Reisedaten umgestellt${item ? ` für ${item.name}` : ""}` };
      }

      const monat = Number.isInteger(a.monat) && a.monat >= 1 && a.monat <= 12 ? a.monat : null;
      const naechte = Number.isInteger(a.naechte) && a.naechte > 0 && a.naechte < 60 ? a.naechte : null;
      const anreise = /^\d{4}-\d{2}-\d{2}$/.test(String(a.anreise || "")) ? a.anreise : null;
      const zielMonat = anreise ? new Date(anreise).getMonth() + 1 : (monat || p.monat || null);
      if (!zielMonat && !naechte) return { ergebnis: { fehler: "Es fehlt, was geaendert werden soll (Monat, Anreisetag oder Naechte)." } };

      // Ist das Haus in dem Monat frei, und was kostet es dann?
      if (item && zielMonat && typeof freiImMonat === "function" && !freiImMonat(item, zielMonat)) {
        kern.notieren("reisedaten_nicht_frei", { id: item.id, monat: zielMonat });
        return { ergebnis: { frei: false, haus: item.name, monat: name(zielMonat),
          hinweis: `${item.name} ist im ${name(zielMonat)} ausgebucht. Sag das offen und biete an, im ${name(zielMonat)} nach aehnlichen Haeusern zu suchen.` } };
      }
      const probe = { ...p, ...(zielMonat ? { monat: zielMonat } : {}), ...(naechte ? { naechte } : {}) };
      if (a.nurPruefen) {
        const k = item ? aufenthaltKosten(item, probe.monat, probe, probe.naechte || 7) : null;
        const flug = item && p.flug && typeof Flug !== "undefined" ? Flug.paket(item, Math.max(1, (p.erwachsene || 0) + (p.kinder || 0)), p.flugKlasse || null) : null;
        kern.notieren("reisedaten_geprueft", { id: item?.id || null, monat: zielMonat, naechte: probe.naechte || null });
        return { ergebnis: { frei: true, haus: item?.name || null, monat: zielMonat ? name(zielMonat) : null, naechte: probe.naechte || null,
          ...(k ? { unterkunftGesamt: k.gesamt, ...(flug ? { mitFlug: k.gesamt + flug.gesamt } : {}) } : {}),
          hinweis: "Nur nachgesehen, nichts umgestellt. Sag das Ergebnis und frag, ob du die Daten so umstellen sollst - wenn ja, ruf reisedaten_aendern ohne nurPruefen." } };
      }

      // Den Stand aendern - das sagt die Person, also vonPerson
      const vorher = { monat: p.monat || null, naechte: p.naechte || null };
      if (zielMonat && zielMonat !== p.monat) { p.monat = zielMonat; delete p.von; delete p.bis; delete p.anreise; }
      if (anreise) p.anreise = anreise;
      if (naechte) p.naechte = naechte;
      p.vonPerson ||= {};
      if (zielMonat) p.vonPerson.monat = true;
      if (naechte) p.vonPerson.naechte = true;
      if (anreise) p.vonPerson.anreise = true;
      kern.lauf.monatsvergleich = null;
      kern.lauf.lageFuer = null;
      kern.lauf.gesuchtMit = null;
      delete p.zeitKonflikt;
      // Die Person hat die Daten geaendert - der Waechter soll das nicht
      // als Verlust werten und zuruecksetzen
      kern.lauf.festeWerteErlaubt = true;
      kern.lauf.zuletztGemerkt = [...(kern.lauf.zuletztGemerkt || []), ...(zielMonat && zielMonat !== vorher.monat ? ["monat"] : []), ...(naechte ? ["naechte"] : [])];
      kern.standAnzeigen();
      kern.notieren("reisedaten_geaendert", { von: vorher, monat: p.monat || null, naechte: p.naechte || null, anreise: p.anreise || null, seite });
      kern.lauf.reisedatenNeu = { monat: p.monat ? name(p.monat) : null, naechte: p.naechte || null, anreise: p.anreise || null };

      // Auf Haus- oder Kassenseite: dieselbe Hausseite mit den neuen Daten
      if (item && (seite === "stay" || seite === "checkout")) {
        let href = kern.linkZu(item.id, item.name).href.replace(/&(from|to|flex|monat|nights)=[^&]*/g, "");
        const f = Werkzeugkasten.flexWahl(p);
        if (p.anreise && p.naechte) {
          const bis = new Date(new Date(p.anreise).getTime() + p.naechte * 86400000).toISOString().slice(0, 10);
          href += `&from=${p.anreise}&to=${bis}`;
        } else if (f) href += `&flex=1&monat=${f.monat}&nights=${f.naechte}`;
        if (typeof Flug !== "undefined") href = Flug.anLink(href);
        if (typeof Reisedaten !== "undefined" && Reisedaten.leeren) { try { Reisedaten.leeren(); } catch { /* egal */ } }
        kern.sperreAn();
        kern.sichern();
        await Zeiger.warte(300);
        location.href = href;
        return { navigiert: true, stufe: 2 };
      }
      kern.sichern();
      return { ergebnis: { ok: true, umgestellt: kern.lauf.reisedatenNeu,
        hinweis: seite === "results" ? "Der Stand ist umgestellt. Ruf jetzt suchen, damit die Liste die neuen Daten zeigt." : "Der Stand ist umgestellt." } };
    },

    /* Gezielt in den Bewertungen suchen.
       ----------------------------------------------------------------
       Zwei Stufen wie beim Lesen: erst auf die Hausseite, dann sichtbar
       durch die Bewertungen - und zwar an den Stimmen entlang, die den
       Begriff enthalten. Die Zahlen kommen aus den Daten, die Zitate
       aus den Stimmen, die wirklich davon sprechen. */
    async bewertungen_durchsuchen(a, kern, stufe) {
      const item = typeof getItemById === "function" ? getItemById(a.id) : null;
      if (!item) return { ergebnis: { fehler: `${a.id} kenne ich nicht.` } };
      const begriff = String(a.begriff || "").trim();
      if (begriff.length < 3) {
        return { ergebnis: { fehler: "Ohne Begriff kann ich nicht suchen",
          hinweis: "Frag die Person in einem Satz, worauf genau sie achtet." } };
      }
      if (typeof bewertungenSuchen !== "function") {
        return { ergebnis: { fehler: "Die Bewertungssuche steht hier nicht bereit" } };
      }

      const aufDerHausseite = Werkzeuge.seite() === "stay"
        && new URLSearchParams(location.search).get("id") === a.id;
      if (stufe === 1 && kern.darf("suchen") && !aufDerHausseite) {
        kern.lauf.gewaehlt = a.id;
        kern.sperreAn();
        const e = await Werkzeuge.unterkunftOeffnen(a.id);
        if (!e.ok) { await Zeiger.warte(300); location.href = kern.linkZu(a.id, item.name).href; }
        return { navigiert: true, stufe: 2 };
      }

      const fund = bewertungenSuchen(item, begriff);
      /* Sichtbar durchgehen - mit dem Aspekt, den der Begriff getroffen
         hat. Ohne das waere die Suche eine Behauptung, und genau darum
         geht es bei diesem Agenten nicht. */
      if (aufDerHausseite || Werkzeuge.seite() === "stay") {
        kern.sperreAn();
        await Werkzeuge.bewertungenLesen(a.id, { aspekt: fund?.label || begriff, anzahl: 3 });
        kern.sperreAus();
        kern.lauf.gelesen = kern.lauf.gelesen || {};
        kern.lauf.gelesen[a.id] = "hausseite";
      }
      kern.notieren("bewertungen_durchsucht", { id: a.id, begriff,
        aspekt: fund?.aspekt || null, treffer: fund?.erwaehnungen || 0 });

      if (!fund || !fund.erwaehnungen) {
        return {
          ergebnis: { haus: item.name, begriff, erwaehnungen: 0,
            hinweis: `In den ${fund?.durchgesehen || 0} durchgesehenen Bewertungen von ${item.name} spricht niemand davon. `
              + "Sag genau das, in einem Satz, und biete an, in einem anderen Haus nachzusehen. "
              + "Leite nichts aus der Gesamtnote ab und erfinde nichts." },
          log: `${item.name}: nichts zu „${begriff}“ in ${fund?.durchgesehen || 0} Bewertungen`,
        };
      }
      return {
        ergebnis: {
          haus: item.name, id: item.id, begriff, thema: fund.label || null,
          durchgesehen: fund.durchgesehen, erwaehnungen: fund.erwaehnungen,
          lobend: fund.lobend, kritisch: fund.kritisch,
          stimmen: fund.stimmen.map((x) => ({ gast: x.autor, note: x.note, tendenz: x.tendenz, text: x.text })),
          hinweis: "Nenn die Zahl der Stimmen, die davon sprechen, und wie sie sich verteilen. "
            + "Gib ein Zitat wieder, das wirklich in stimmen steht - erfinde nichts dazu. "
            + "Wenn Lob und Kritik nah beieinander liegen, sag das auch.",
        },
        log: `${item.name}: ${fund.erwaehnungen} von ${fund.durchgesehen} Bewertungen nennen „${begriff}“ (${fund.lobend} lobend, ${fund.kritisch} kritisch)`,
      };
    },

    /* Der Monatsvergleich.
       ----------------------------------------------------------------
       Wunsch des Nutzers vom 27.09.2026: Sagt jemand "im Sommer" und
       ueberlaesst dem Agenten die Wahl, soll der "aktiv im Chat einmal
       alle Monate auswaehlen und kurz durchscrollen, den anderen Monat
       auswaehlen, kurz durchscrollen - und dann sagen koennen, wie viele
       Hotels es gibt, welche Orte es in welchen Monaten gibt."

       Vorher rechnete der Kern dasselbe still im Katalog aus und nannte
       nur das Ergebnis. Fachlich war das richtig, aber es war nicht zu
       sehen - und genau das Zusehen ist hier die Sache: Ein Agent, der
       eine Entscheidung abnimmt, muss zeigen, woher sie kommt, sonst ist
       er ein Zufallsgenerator mit guten Manieren.

       Die Zahlen stammen weiter aus dem Katalog, nicht aus dem DOM: Die
       Maske kann immer nur eine Region filtern, "alle kalten" laesst
       sich dort nicht ausdruecken. Die Liste zeigt also den Monat, die
       Zahl nennt die Haeuser, die zur Person passen - dieselbe Trennung
       wie in der Lage. */
    async monate_vergleichen(a, kern) {
      const p = kern.lauf.profil || {};
      /* Der Fahrplan bestimmt, welche Monate verglichen werden.
         ----------------------------------------------------------------
         Das Modell gab am 27.09.2026 von sich aus "Mai, Juni, Juli,
         August" mit, obwohl die Person "Sommer" gesagt hatte - Mai
         gehoert nicht dazu. Steht ein Vergleich an, gilt die Liste des
         Kerns; die des Modells zaehlt nur, wenn niemand sonst eine hat
         (also wenn die Person von sich aus nach einem Vergleich fragt). */
      const roh = (kern.lauf.monatsvergleich?.monate?.length ? kern.lauf.monatsvergleich.monate : a?.monate) || [];
      const monate = [...new Set(roh.map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))].slice(0, 4);
      const aufgeben = (grund) => { kern.lauf.monatsvergleich = null; kern.sichern(); return grund; };
      // Hat die Person inzwischen selbst einen Monat genannt, entfaellt der
      // Vergleich, den der Kern fuer sie angesetzt hatte
      if (kern.lauf.monatsvergleich?.entscheiden && p.vonPerson?.monat && p.monat) {
        return { ergebnis: aufgeben({ ok: true, hinweis: `Die Person hat selbst ${typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : p.monat} genannt - kein Vergleich noetig. Mach mit diesem Monat weiter.` }) };
      }
      if (monate.length < 2) return { ergebnis: aufgeben({ fehler: "Zum Vergleichen brauche ich mindestens zwei Monate." }) };
      if (Werkzeuge.seite() !== "results" || !Werkzeuge.hatSuchmaske()) {
        return { ergebnis: aufgeben({ fehler: "Der Vergleich geht nur auf der Trefferliste.",
          hinweis: "Such zuerst, dann vergleiche." }) };
      }
      const name = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);

      kern.notieren("monatsvergleich_start", { monate });
      kern.logZeile(`Vergleiche ${monate.length} Monate in der Liste`, "schritt");
      /* Erst sagen, was er tut und warum (03.10.2026: "Das haette er
         einmal ankuendigen koennen"). */
      const jzV = Werkzeugkasten.jahreszeitGenannt(kern.lauf);
      const JZV = { fruehling: "Frühling", sommer: "Sommer", herbst: "Herbst", winter: "Winter" };
      const liste = monate.map(name).join(", ").replace(/, ([^,]*)$/, " und $1");
      kern.sagen(kern.lauf.monatsvergleich?.entscheiden
        ? (jzV ? `Du bist im ${JZV[jzV.name] || jzV.name} flexibel, also stelle ich die Liste auf ${liste} um und sehe, wo am meisten für euch passt.`
          : `Du bist beim Monat flexibel, also stelle ich die Liste auf ${liste} um und sehe, wo am meisten für euch passt.`)
        : `Ich stelle die Liste einmal auf ${liste} um und sehe mir an, was sich unterscheidet.`);

      const ergebnisse = [];
      for (const m of monate) {
        if (Zeiger.abbruch) { kern.notieren("monatsvergleich_abgebrochen", { bei: m }); break; }
        const probe = { ...p, monat: m };
        const wahl = Werkzeugkasten.flexWahl(probe);
        if (!wahl) continue;
        kern.sperreAn();
        // Die Maske umstellen und suchen - sichtbar, wie ein Mensch es taete
        await Werkzeuge.suchen({ flex: { monat: wahl.monat, naechte: p.naechte || 7 } });
        // Die Filter ueberleben die Suche auf dieser Seite nicht immer
        await Werkzeuge.filterSetzen(Werkzeugkasten.filterWerte(p));
        kern.lauf.filterAbdruck = Werkzeuge.filterAbdruck();
        kern.lauf.filterFremd = false;
        await Werkzeuge.ergebnisseLesen(4);
        kern.sperreAus();
        const treffer = Werkzeugkasten.katalogTreffer(probe, Werkzeugkasten.filterAusStand(probe));
        const u = Werkzeugkasten.umfang(treffer, probe);
        const orte = u.jeRegion.slice(0, 2).map((r) => `${r.region} (${r.haeuser})`).join(", ");
        ergebnisse.push({ monat: m, name: name(m), haeuser: treffer.length,
          preisProNacht: u.preisProNacht, regionen: u.jeRegion.slice(0, 3), orte });
        // Nach jedem Monat eine Zeile, aus den Daten - nicht vom Modell
        kern.sagen([
          `${name(m)}: ${treffer.length === 1 ? "ein Haus" : `${treffer.length} Häuser`}`,
          u.preisProNacht ? (u.preisProNacht.von === u.preisProNacht.bis
            ? `${u.preisProNacht.von} € pro Nacht`
            : `${u.preisProNacht.von} bis ${u.preisProNacht.bis} € pro Nacht`) : null,
          orte ? `vor allem ${orte}` : null,
        ].filter(Boolean).join(", ") + ".");
      }

      if (!ergebnisse.length) return { ergebnis: aufgeben({ fehler: "Der Vergleich hat nichts ergeben." }) };

      /* Das Ergebnis: entweder entscheidet der Kern, oder die Person.
         --------------------------------------------------------------
         Hat sie die Wahl abgegeben (der Fahrplan hat den Vergleich
         deshalb angesetzt), trifft der Kern sie jetzt - mit denselben
         Zahlen, die eben ueber den Bildschirm gelaufen sind. Hat sie nur
         gefragt, bleibt die Wahl bei ihr. */
      const selbstEntscheiden = !!kern.lauf.monatsvergleich?.entscheiden;
      kern.lauf.monatsvergleich = null;
      const w = Werkzeugkasten.monatWaehlen(p, ergebnisse.map((x) => x.monat));

      if (selbstEntscheiden && w) {
        p.monat = w.monat;
        if (p.monate?.length) p.monatAusVergleich = true;
        kern.standAnzeigen();
        Werkzeugkasten.ableiten(kern, "monat", w.satz);
        kern.notieren("monat_abgeleitet", { monat: w.monat, haeuser: w.anzahl, schnitt: w.schnitt, sichtbar: true });
        /* Die Liste steht jetzt auf dem falschen Monat - dem letzten des
           Vergleichs. Statt sie hier von Hand zurueckzustellen und die
           Lage selbst zu schreiben, wird die Suche einfach fuer ungueltig
           erklaert: Der Zwang holt sie im naechsten Schritt nach, stellt
           den gewaehlten Monat ein, sagt die Lage und setzt die
           Stichprobe an - alles ueber denselben Weg wie sonst. Eine
           zweite Fassung dieser Kette waere eine zweite Fehlerquelle. */
        kern.lauf.gesuchtMit = null;
        kern.lauf.lageFuer = null;
        // In diesem Zug wurde schon einmal gesucht; der Zwang wird dafuer
        // ausdruecklich wieder freigegeben, damit die Liste nicht auf dem
        // letzten Vergleichsmonat stehen bleibt.
        kern.lauf.zwangFrei = "suchen";
        kern.sichern();
        return { ergebnis: { verglichen: ergebnisse, gewaehlt: w.monat,
          hinweis: "Die Zahlen und deine Wahl stehen schon im Chat - nicht wiederholen und nicht umformulieren. Stell jetzt keine Frage; du stellst die Liste gleich auf den gewaehlten Monat um (suchen).",
          ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) } };
      }

      /* Die Person waehlt (26.11.2026). Der vorlaeufige Monat, mit dem
         ueberhaupt gesucht werden konnte, faellt weg - sonst gaelte die
         Zeitfrage als beantwortet. Die Knoepfe stellt der Fahrplan
         (`monatWahl`). */
      if (!p.vonPerson?.monat) { delete p.monat; delete p.monatAusVergleich; kern.lauf.gesuchtMit = null; kern.standAnzeigen(); }
      kern.lauf.monatWahl = ergebnisse.map((x) => x.monat);
      kern.sichern();
      return { ergebnis: { verglichen: ergebnisse,
        hinweis: "Die Zahlen stehen schon im Chat - nicht wiederholen. Sag hoechstens in einem Satz, was die Zahlen zeigen, ohne einen Monat zu empfehlen. Die Frage nach dem Monat stellt der Chat mit Knoepfen.",
        ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) } };
    },

    /* Die Stichprobe.
       ----------------------------------------------------------------
       Wunsch des Nutzers vom 27.09.2026: Der Agent soll nach der ersten
       Suche "nicht nur scrollen innerhalb des Bereichs, sondern
       vielleicht auch mal in ein, zwei Hotels reingehen, sich die Seite
       angucken, dann wieder raus - gibt es ueberhaupt eine Halbpension
       und so."

       Sie ist der kleine Bruder des Rundgangs und teilt dessen Aufbau:
       ueber Seitenwechsel hinweg, Stand in lauf.stichprobe, Stufe im
       ausstehenden Aufruf. Zwei Unterschiede, beide gewollt. Erstens
       werden keine Bewertungen gelesen - das dauert je Haus acht
       Sekunden und ist Sache des Rundgangs, hier geht es nur um einen
       Blick. Zweitens wird nichts ausgewaehlt: Die Person hat noch gar
       nicht gesagt, was sie will, und ein Agent, der auf einer Seite
       Haken setzt, die er gleich wieder verlaesst, hinterlaesst einen
       Zustand, den niemand bestellt hat.

       Zwei Haeuser, nicht mehr. Jedes kostet einen Seitenwechsel, und
       die Stichprobe steht zwischen der Lage und der ersten Frage - was
       hier an Zeit dazukommt, wartet die Person voll ab. */
    async stichprobe_nehmen(a, kern, stufe) {
      const r = kern.lauf.stichprobe;
      if (!r || !r.ids?.length) return { ergebnis: { fehler: "Gerade steht keine Stichprobe an." } };
      const p = kern.lauf.profil || {};

      const fertig = () => {
        const gesehen = r.gesehen || [];
        kern.lauf.stichprobe = null;
        kern.lauf.stichprobeGemacht = true;
        kern.sichern();
        kern.notieren("stichprobe_fertig", { haeuser: gesehen.map((x) => x.id) });
        return { ergebnis: {
          angesehen: gesehen,
          hinweis: gesehen.length
            ? "Du warst gerade in diesen Haeusern und hast Zimmer und Verpflegung gesehen. Im Chat steht schon, was du dort gefunden hast - wiederhol es nicht. Stell jetzt die naechste Frage."
            : "Die Stichprobe hat nichts ergeben. Mach einfach weiter.",
          ...Werkzeugkasten.fahrplanFuerModell(Werkzeugkasten.fahrplan(p, kern.lauf), p, kern.lauf) } };
      };

      const hin = async (id) => {
        kern.sperreAn();
        const e = await Werkzeuge.unterkunftOeffnen(id);
        if (!e.ok) {
          await Zeiger.warte(250);
          location.href = kern.linkZu(id, getItemById(id)?.name || id).href;
        }
      };

      // Wer selbst klickt, hat das Wort - dann bricht die Stichprobe ab
      if (Zeiger.abbruch) { kern.notieren("stichprobe_abgebrochen", { bei: r.i }); kern.lauf.stichprobe = null; kern.lauf.stichprobeGemacht = true; return fertig(); }

      if (stufe === 1) {
        kern.notieren("stichprobe_start", { ids: r.ids });
        kern.logZeile(`Schaue kurz in ${r.ids.length === 1 ? "ein Haus" : `${r.ids.length} Häuser`} hinein`, "schritt");
        const namen = r.ids.map((id) => getItemById(id)?.name || id);
        kern.sagen(r.ids.length === 1
          ? `Ich schaue mir ${namen[0]} eben kurz an, damit ich weiß, was die Häuser hier überhaupt anbieten.`
          : `Ich schaue eben kurz in zwei Häuser hinein - ${namen.join(" und ")} - damit ich weiß, was es hier an Zimmern und Verpflegung gibt.`);
        r.zurueck = location.href;
        kern.sichern();
        await hin(r.ids[0]);
        return { navigiert: true, stufe: 2 };
      }

      /* Zwischen zwei Haeusern ueber die Liste.
         --------------------------------------------------------------
         Wunsch des Nutzers vom 03.10.2026: Der Agent sprang von Hausseite
         zu Hausseite, ohne dass man sah, woher das naechste kam. Jetzt
         geht er zurueck zur Trefferliste, faehrt zur Karte des naechsten
         Hauses und klickt dort "Details ansehen" - so, wie man es selbst
         tun wuerde. Fehlt die Karte (etwa weil die Person einen Filter
         geaendert hat), oeffnet hin() die Seite direkt. */
      if (stufe === 2 && Werkzeuge.seite() === "results" && r.i < r.ids.length) {
        kern.sperreAn();
        await Zeiger.warte(350);
        if (Zeiger.abbruch) { kern.sperreAus(); kern.notieren("stichprobe_abgebrochen", { bei: r.i }); return fertig(); }
        kern.notieren("stichprobe_ueber_liste", { naechstes: r.ids[r.i] });
        await hin(r.ids[r.i]);
        return { navigiert: true, stufe: 2 };
      }

      if (stufe === 2) {
        const id = r.ids[r.i];
        kern.sperreAn();
        const e = await Werkzeuge.hausUeberfliegen(id);
        kern.sperreAus();
        if (e.text) kern.logZeile(e.text, "ergebnis");
        (r.gesehen ||= []).push({ id, name: e.daten?.name || id, schritte: e.daten?.schritte || [], verpflegung: e.daten?.verpflegung || [] });
        // Was er gesehen hat, sagt der Kern - aus den Daten der Seite,
        // nicht aus dem Katalog und nicht aus dem Modell.
        if ((e.daten?.schritte || []).length) kern.sagen(`${e.daten.name}: ${e.daten.schritte.join(" · ")}.`);
        r.i += 1;
        kern.sichern();
        if (Zeiger.abbruch) { kern.notieren("stichprobe_abgebrochen", { bei: r.i }); kern.lauf.stichprobe = null; kern.lauf.stichprobeGemacht = true; return fertig(); }
        if (r.i < r.ids.length) { await hin(r.ids[r.i]); return { navigiert: true, stufe: 2 }; }
        kern.sperreAn();
        if (r.zurueck) { await Zeiger.warte(250); location.href = r.zurueck; }
        else await Werkzeuge.zurueckZurListe();
        return { navigiert: true, stufe: 3 };
      }

      // Zurueck auf der Liste: Die Filter sind beim Neuladen weg und
      // muessen wieder stehen - sonst sieht die Person nach dem Ausflug
      // wieder alle Haeuser des Katalogs.
      if (Werkzeuge.seite() === "results" && !Zeiger.abbruch) {
        kern.sperreAn();
        const wieder = await Werkzeuge.filterSetzen(Werkzeugkasten.filterWerte(p));
        kern.lauf.filterAbdruck = Werkzeuge.filterAbdruck();
        kern.lauf.filterFremd = false;
        if (p.sortierung) await Werkzeuge.sortieren(p.sortierung === "bewertung" ? "rating" : "preis-asc");
        if (wieder.text) kern.logZeile(`Filter wieder gesetzt: ${wieder.text}`, "ergebnis");
      }
      kern.sperreAus();
      return fertig();
    },

    /* Der Rundgang.
       ----------------------------------------------------------------
       Ueber mehrere Seitenwechsel hinweg: Haus oeffnen, ansehen,
       naechstes Haus, am Ende zurueck zur Liste und vorlegen. Der Stand
       steht in lauf.rundgang, die Stufe im ausstehenden Werkzeugaufruf -
       so ueberlebt der Rundgang jedes Neuladen der Seite.

       Dauert je Haus acht bis zehn Sekunden. Das ist Absicht: Die Person
       soll sehen, woher die Empfehlung kommt. Wer selbst klickt, bricht
       ab (Zeiger.abbruch), dann wird sofort vorgelegt. */
    async haeuser_ansehen(a, kern, stufe) {
      const r = kern.lauf.rundgang;
      if (!r || !r.ids?.length) return { ergebnis: { fehler: "Gerade steht kein Rundgang an." } };
      const p = kern.lauf.profil || {};

      const vorlegen = async () => {
        kern.lauf.rundgang = null;
        const v = await kern.auswahlVorlegen(r.ids);
        return { ergebnis: v.ergebnis ?? v, log: v.log ?? null };
      };
      /* Angehalten heisst angehalten (03.11.2026).
         --------------------------------------------------------------
         Gemeldet: "Ich hatte den Bot abgebrochen waehrend der letzten
         Suche. Und er war eigentlich noch gerade dabei, die Bewertung
         von einem der Haeuser zu lesen. Aber jetzt ist er einfach trotz
         dem Abbruch, hat er mir jetzt die Auswahl von den vier Haeusern
         gegeben."

         Genau so stand es im Code: Jeder Abbruch im Rundgang rief
         `vorlegen()` - also das, was die Person gerade gestoppt hatte.
         Der Kern meldete im selben Zug "Ich mache erst weiter, wenn du
         es sagst", und daneben erschien die fertige Auswahl.

         Jetzt bleibt der Rundgang stehen, wo er war. `lauf.rundgang`
         wird NICHT geleert - sagt die Person "mach weiter", setzt der
         naechste Aufruf bei r.i fort. Vorgelegt wird erst, wenn der
         Rundgang durch ist oder die Person es verlangt. */
      const gestoppt = () => {
        r.gestoppt = true;
        kern.notieren("rundgang_abgebrochen", { bei: r.i, von: r.ids.length, vorgelegt: false });
        kern.sichern();
        return { ergebnis: {
          angehalten: true,
          angesehen: (r.gesehen || []).map((x) => x.id),
          offen: r.ids.slice(r.i),
          hinweis: "Die Person hat dich angehalten. Leg NICHTS vor und zaehl nichts auf - der Kern hat sich schon gemeldet.",
        }, log: null };
      };
      /* Die naechste Stufe steht fest, BEVOR die Seite wechselt.
         --------------------------------------------------------------
         Gemessen am 03.10.2026 (lokal, schneller Server): Der Klick auf
         "Details ansehen" laedt die Hausseite, bevor der Kern die Stufe
         sichern konnte. Auf der Hausseite lief dann Stufe 1 noch einmal,
         die Liste galt als "zurueck" - und der Rundgang blieb auf dem
         ersten Haus stehen. */
      const stufeVorab = (n) => {
        if (kern.lauf.ausstehend) kern.lauf.ausstehend.stufe = n;
        kern.sichern();
      };
      const hin = async (id) => {
        kern.sperreAn();
        stufeVorab(2);
        const e = await Werkzeuge.unterkunftOeffnen(id);
        if (!e.ok) {
          await Zeiger.warte(250);
          location.href = kern.linkZu(id, getItemById(id)?.name || id).href;
        }
      };

      if (Zeiger.abbruch) return gestoppt();

      if (stufe === 1) {
        kern.notieren("rundgang_start", { ids: r.ids });
        kern.logZeile(`Sehe mir ${r.ids.length} Häuser der Reihe nach an`, "schritt");
        // Die Ansage kommt vom Kern, nicht vom Modell - sie soll stimmen
        // und immer da sein, auch wenn das Modell gerade nichts schreibt.
        // "die 1 Häuser" stand so im Chat, als nur ein Haus uebrigblieb
        // Weniger als gewuenscht wird gesagt, nicht verschwiegen (03.10.2026)
        const gewuenscht = p.anzahlVorschlaege || 3;
        /* Und woran es liegt - an der Stelle, an der die Person die
           kleine Zahl zum ersten Mal sieht. Gemeldet am 06.10.2026: "Du
           wolltest 4 Haeuser, mit deinen Vorgaben passen aber nur 1" war
           richtig, nannte aber nicht den Grund (es war das Budget). */
        /* Zwei Zahlen, zwei Gruende - und sie duerfen sich nicht mischen.
           --------------------------------------------------------------
           Gemeldet am 05.11.2026: "Dann am Ende ist natuerlich
           rausgekommen, dass es nur 3 Haeuser sind, obwohl es eigentlich
           nur 2 sind. Also dann hat er sich da auch verrechnet."

           Verrechnet hat er sich nicht, er hat zwei verschiedene Zahlen
           in einen Satz gelegt:

             passend (3)   was die Vorgaben erfuellt - katalogTreffer
             vorgelegt (2) was davon preislich vergleichbar ist -
                           vergleichsSet nimmt bewusst lieber zwei
                           vergleichbare als drei unvergleichbare

           Im Chat stand "mit deinen Vorgaben passen aber nur 2" neben
           "ohne diese Vorgabe waeren es 27 statt 3". Beide Zahlen
           stimmten, der erste Satz schob aber eine Entscheidung ueber die
           Vergleichbarkeit den Vorgaben der Person zu.

           Jetzt wird der Pool EINMAL berechnet und jede Zahl zu ihrem
           eigenen Grund gesagt. */
        const pool = (() => {
          try { return Werkzeugkasten.katalogTreffer(p, Werkzeugkasten.filterAusStand(p)); } catch { return null; }
        })();
        const passend = pool ? pool.length : r.ids.length;
        const zahl = (n) => Werkzeugkasten.artZahl(n, p);
        let vorne = "";
        if (passend < gewuenscht) {
          let engSatz = "";
          try {
            const e = pool && Werkzeugkasten.engstelle(pool, p, kern.lauf);
            if (e) engSatz = ` ${e.satz}`;
          } catch { engSatz = ""; }
          vorne = `Du wolltest ${zahl(gewuenscht)}, mit deinen Vorgaben passen aber nur ${passend}.${engSatz} `;
          /* Und wenn davon noch einmal weniger vorgelegt werden, ist das
             ein zweiter Grund und gehoert als solcher dazu - sonst steht
             gleich darunter eine dritte Zahl ohne Erklaerung. */
          if (r.ids.length < passend) {
            vorne += `Davon lege ich dir ${r.ids.length} vor${kern.lauf.setVergleichbar === false ? "" : ", die preislich beieinanderliegen"}. `;
          }
        } else if (r.ids.length < gewuenscht) {
          // Kein Mangel, sondern eine Entscheidung - also auch so gesagt
          vorne = `Von den ${zahl(passend)} lege ich dir ${r.ids.length} vor: `
            + (kern.lauf.setVergleichbar === false ? "Preislich liegen sie allerdings auseinander. " : `Die liegen preislich beieinander und lassen sich wirklich vergleichen. `);
        }
        kern.sagen(vorne + (r.ids.length === 1
          ? `Ich sehe mir ${Werkzeugkasten.artEins(p, true)} jetzt genauer an.`
          : `Ich sehe mir die ${zahl(r.ids.length)} jetzt der Reihe nach genauer an. Nach jedem sage ich dir Bescheid.`));
        const weniger = passend < gewuenscht;
        if (weniger) kern.notieren("weniger_als_gewuenscht", { gewuenscht, vorgelegt: r.ids.length });
        // Die Adresse der Liste festhalten. Der Brotkrumenpfad auf der
        // Hausseite fuehrt zu "results.html?type=hotel" - ohne Monat,
        // Dauer und Reisende. Danach stand die Liste auf 184 von 184
        // Treffern und die Vorschlagslinks rechneten mit sieben Naechten.
        r.zurueck = location.href;
        kern.sichern();
        await hin(r.ids[0]);
        return { navigiert: true, stufe: 2 };
      }

      /* Zwischen zwei Haeusern ueber die Liste.
         --------------------------------------------------------------
         Wunsch des Nutzers vom 03.10.2026: Der Agent sprang von Hausseite
         zu Hausseite, ohne dass man sah, woher das naechste kam. Jetzt
         geht er zurueck zur Trefferliste, faehrt zur Karte des naechsten
         Hauses und klickt dort "Details ansehen" - so, wie man es selbst
         tun wuerde. Fehlt die Karte (etwa weil die Person einen Filter
         geaendert hat), oeffnet hin() die Seite direkt. */
      if (stufe === 2 && Werkzeuge.seite() === "results" && r.i < r.ids.length) {
        kern.sperreAn();
        await Zeiger.warte(350);
        if (Zeiger.abbruch) { kern.sperreAus(); return gestoppt(); }
        kern.notieren("rundgang_ueber_liste", { naechstes: r.ids[r.i] });
        kern.phase("Geht zurück zur Trefferliste");
        await hin(r.ids[r.i]);
        return { navigiert: true, stufe: 2 };
      }

      if (stufe === 2) {
        const id = r.ids[r.i];
        const wunsch = (p.kriterien || []).map((k) => Politik.kriterium(k.id)).find((k) => k?.aspekt);
        kern.sperreAn();
        kern.phase(`Sieht sich ${getItemById(id)?.name || "ein Haus"} an`);
        const e = await Werkzeuge.hausPruefen(id, {
          aspekt: wunsch?.label || "",
          verpflegung: p.verpflegung || null,
          personenProZimmer: Math.ceil(((p.erwachsene || 0) + (p.kinder || 0)) / Math.max(1, p.zimmer || 1)),
        });
        kern.sperreAus();
        if (e.text) kern.logZeile(e.text, "ergebnis");
        (kern.lauf.gelesen ||= {})[id] = "hausseite";
        // Welches Zimmer der Agent gewaehlt hat - damit es auf der
        // Hausseite noch steht, wenn die Person spaeter draufklickt
        if (e.daten?.zimmer) (kern.lauf.zimmerWahl ||= {})[id] = e.daten.zimmer;
        (r.gesehen ||= []).push({ id, schritte: e.daten?.schritte || [], stimmen: (e.daten?.stimmen || []).slice(0, 2) });

        /* Nach jedem Haus eine Zeile im Chat.
           --------------------------------------------------------------
           Der Rundgang dauert bei fuenf Haeusern gut 45 Sekunden. Ohne
           Zwischenstand sieht die Person nur, dass sich Seiten oeffnen,
           und weiss nicht, wo der Agent steht. Die Saetze kommen aus den
           Daten, nicht vom Modell: Was er getan hat, soll genau so
           dastehen, wie es passiert ist. */
        const nr = r.i + 1;
        const name = getItemById(id)?.name || id;
        const teil = wunsch ? (e.daten?.bilanz || []).find((b) => (b.aspekt || b.label) === wunsch.label) : null;
        const naechstes = r.ids[r.i + 1];
        const weiter = naechstes
          ? `Weiter mit ${getItemById(naechstes)?.name || naechstes}.`
          : "Das war das letzte, ich stelle die Auswahl zusammen.";
        /* Kurz, mit Knoepfen statt Zitaten.
           --------------------------------------------------------------
           Wunsch des Nutzers vom 03.10.2026: Unter jedem Haus standen
           Bewertungszahl, Zimmer, Teilnote und ein Zitat - zu viel, und
           das Zitat war oft abgeschnitten oder passte nicht. Jetzt: Name
           und Gaestenote, dazu "Mehr erfahren" (der Agent oeffnet die
           Hausseite und antwortet) und "Zimmer auswaehlen". Passt kein
           Zimmer fuer die Gruppe, steht das dabei - das ist ein Befund,
           kein Detail. */
        const haus = getItemById(id);
        const note = haus?.rating ? `${String(haus.rating.toFixed(1)).replace(".", ",")} von 5 bei ${(haus.reviewCount || 0).toLocaleString("de-DE")} Bewertungen` : null;
        const keinZimmer = (e.daten?.schritte || []).find((x) => /^kein Zimmer/.test(x));
        kern.sagen([
          `${nr} von ${r.ids.length}: ${name}${note ? `, ${note}` : ""}.`,
          keinZimmer ? `Achtung: ${keinZimmer}.` : null,
          weiter,
        ].filter(Boolean).join(" "), "bot", null, { aktionen: [
          { text: "Mehr erfahren", mehrErfahren: id },
          ...(haus?.type !== "apartment" ? [{ text: "Zimmer auswählen", zimmerWaehlen: id }] : []),
        ] });

        r.i += 1;
        kern.sichern();
        if (Zeiger.abbruch) return gestoppt();
        if (r.i < r.ids.length) {
          kern.sperreAn();
          stufeVorab(2);
          if (r.zurueck) { await Zeiger.warte(250); location.href = r.zurueck; }
          else await Werkzeuge.zurueckZurListe();
          return { navigiert: true, stufe: 2 };
        }
        kern.sperreAn();
        stufeVorab(3);
        if (r.zurueck) { await Zeiger.warte(250); location.href = r.zurueck; }
        else await Werkzeuge.zurueckZurListe();
        return { navigiert: true, stufe: 3 };
      }

      // Die Liste hat neu geladen und steht wieder unfiltriert da. Wer die
      // Ansicht schliesst und selbst schaut, soll die Filter vorfinden, die
      // der Agent gesetzt hatte - sonst stehen dort wieder alle 184 Haeuser.
      if (Werkzeuge.seite() === "results" && !Zeiger.abbruch) {
        kern.sperreAn();
        const wieder = await Werkzeuge.filterSetzen(Werkzeugkasten.filterWerte(p));
        kern.lauf.filterAbdruck = Werkzeuge.filterAbdruck();
        kern.lauf.filterFremd = false;
        if (p.sortierung) await Werkzeuge.sortieren(p.sortierung === "bewertung" ? "rating" : "preis-asc");
        if (wieder.text) kern.logZeile(`Filter wieder gesetzt: ${wieder.text}`, "ergebnis");
      }
      /* Nach einem Stopp sagt die Person "mach weiter" - dann kommt der
         Aufruf ohne Stufe herein, weil der ausstehende Aufruf mit dem
         Anhalten verfallen ist. Ohne diese Weiche landete er hier unten
         und legte vor, obwohl der Rundgang noch offen war. */
      if (r.i < r.ids.length && !Zeiger.abbruch) {
        kern.notieren("rundgang_fortgesetzt", { bei: r.i, von: r.ids.length });
        delete r.gestoppt;
        kern.sperreAn();
        stufeVorab(2);
        if (Werkzeuge.seite() === "results") { await hin(r.ids[r.i]); }
        else if (r.zurueck) { await Zeiger.warte(250); location.href = r.zurueck; }
        else await Werkzeuge.zurueckZurListe();
        return { navigiert: true, stufe: 2 };
      }
      kern.sperreAus();
      kern.notieren("rundgang_fertig", { haeuser: (r.gesehen || []).length });
      return vorlegen();
    },

    async zurueck_zur_liste(a, kern, stufe) {
      if (Werkzeuge.seite() === "results") return { ergebnis: { ok: true, hinweis: "Die Liste ist schon offen." } };
      if (stufe === 1) { kern.sperreAn(); await Werkzeuge.zurueckZurListe(); return { navigiert: true, stufe: 2 }; }
      kern.sperreAus();
      return { ergebnis: { ok: true, seite: "Trefferliste" } };
    },

    async merken(a, kern) {
      const item = typeof getItemById === "function" ? getItemById(a.id) : null;
      if (!item) return { ergebnis: { fehler: `${a.id} kenne ich nicht.` } };
      kern.notieren("merken", { id: a.id });
      kern.sperreAn();
      let e = await Werkzeuge.merken(a.id);
      kern.sperreAus();
      if (!e.ok && typeof Wishlist !== "undefined") {
        // Kein Knopf auf dieser Seite: direkt eintragen
        if (!Wishlist.has(a.id)) Wishlist.toggle?.(a.id);
        e = { ok: true, text: `${item.name} vorgemerkt.` };
      }
      return { ergebnis: { ok: e.ok, text: e.text, merkzettelLink: "merkzettel.html" }, log: e.text };
    },

    /* Buchung vorbereiten: (1) Hausseite oeffnen, falls noetig; (2) auf
       der Hausseite "Buchen" klicken - laedt die Buchungsstrecke; (3)
       Gastdaten aus dem Konto, weiter zur Pruefseite. */
    async buchung_vorbereiten(a, kern, stufe) {
      /* Welches Haus - das steht in der Adresse.
         ----------------------------------------------------------------
         Gemeldet am 02.10.2026: Die Person stand im Buchungsformular von
         Gut Hohenkirchen und sagte "ich moechte, dass du es ausfuellst".
         Antwort: "Bitte sag mir, welches der vier Hotels du buchen
         moechtest." Sie hatte es laengst gesagt - durch Hingehen.

         Fehlt die Kennung im Aufruf, nimmt der Kern die der offenen
         Seite. Das ist keine Annahme, sondern das, was die Person
         sichtbar vor sich hat; dasselbe Prinzip wie bei
         `seitenstandUebernehmen`. */
      let id = a.id;
      if (!id && typeof Werkzeuge !== "undefined" && ["stay", "checkout"].includes(Werkzeuge.seite())) {
        id = new URLSearchParams(location.search).get("id") || kern.lauf.gewaehlt || null;
        if (id) kern.notieren("haus_aus_der_seite", { id, wo: Werkzeuge.seite() });
      }
      if (!id) id = kern.lauf.gewaehlt || null;
      a = { ...a, id };
      const item = typeof getItemById === "function" ? getItemById(id) : null;
      if (!item) {
        return { ergebnis: { fehler: id ? `${id} kenne ich nicht.` : "Kein Haus angegeben",
          hinweis: "Frag in einem Satz, welches Haus es sein soll - aber nur, wenn die Person nicht "
            + "gerade auf einer Hausseite oder im Buchungsformular steht. Dort gilt das Haus der Seite." } };
      }
      /* Einmal vor der Kasse: Mietwagen? (04.10.2026, Wunsch des Nutzers,
         als kleines Fenster). Die Antwort fuehrt zurueck in diesen Schritt. */
      if (stufe === 1 && item.type === "hotel" && !kern.lauf.mietwagenGefragt && !kern.lauf.mietwagen
        && typeof Mietwagen !== "undefined" && kern.darf("suchen") && STELLSCHRAUBEN.mietwagenFrage !== false) {
        kern.lauf.mietwagenGefragt = true;
        const zName = (typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[item.ziel]?.name) || "";
        kern.lauf.gewaehlt = a.id;
        kern.sagen(`Bevor ich buche: Braucht ihr vor Ort einen Mietwagen?`);
        kern.sichern();
        Mietwagen.frage(kern, { ziel: zName,
          onJa: () => { kern.lauf.mietwagenVorBuchung = true; kern.lauf.fortsetzenMit = "mietwagen_suchen"; kern.eingabe("Ja, zeig mir Mietwagen."); },
          onNein: () => { kern.lauf.fortsetzenMit = "buchung_vorbereiten"; kern.eingabe("Nein, kein Mietwagen."); } });
        kern.lauf.kernWartet = true;
        return { ergebnis: { wartet: true, hinweis: "Die Frage nach dem Mietwagen steht im Fenster und im Chat. Schreib nichts dazu." } };
      }
      const seite = Werkzeuge.seite();
      const idHier = new URLSearchParams(location.search).get("id");
      kern.lauf.gewaehlt = a.id;
      if (a.verpflegung) kern.lauf.profil.verpflegung = a.verpflegung;
      const flexibel = kern.lauf.profil.flexibel && !(kern.lauf.profil.von && kern.lauf.profil.bis);
      if (a.anreise) {
        // Bei flexibler Suche zaehlt nur der Tag - Monat und Jahr kommen aus
        // der Suche (das Modell setzte sonst das laufende Jahr ein)
        const fw = flexibel ? Werkzeugkasten.flexWahl(kern.lauf.profil) : null;
        const roh = String(a.anreise);
        const tag = parseInt(roh.slice(-2), 10);
        /* Der rohe Wert des Modells war die letzte offene Tuer: Ohne
           flexible Suche wurde er ungeprueft uebernommen, und so stand
           bei einer Junireise der 1. November im Stand (gemeldet am
           02.10.2026). Jetzt muss er zum gemerkten Monat passen. */
        const monatDesTages = /^\d{4}-\d{2}-\d{2}$/.test(roh) ? new Date(roh).getMonth() + 1 : null;
        const pm = kern.lauf.profil.monat;
        if (pm && monatDesTages && monatDesTages !== pm) {
          kern.notieren("anreise_anderer_monat", { anreise: roh, monat: pm, wo: "buchung_vorbereiten" });
          delete a.anreise;
        } else {
          kern.lauf.profil.anreise = fw && tag >= 1 && tag <= 31 ? `${fw.monat}-${String(tag).padStart(2, "0")}` : roh;
        }
      }
      // Mit Flug: nur an Flugtagen der Verbindung, und nach n Naechten muss
      // wieder einer sein - das gilt auch fuer feste Daten
      const pf = kern.lauf.profil;
      const flug = pf.flug && typeof Flug !== "undefined" ? Flug.wahl(item.ziel) : null;
      const monatSchluessel = flexibel ? Werkzeugkasten.flexWahl(pf)?.monat : (pf.von || "").slice(0, 7);
      if (flug && monatSchluessel && pf.naechte) {
        const tage = Flug.anreiseTage(flug, monatSchluessel, pf.naechte);
        const verbindung = `${flug.airline} ab ${flug.from} fliegt ${Flug.tageText(flug, true)}`;
        if (!tage.length) {
          const alt = Flug.naechteAlternativen(flug, monatSchluessel, pf.naechte);
          return { ergebnis: { fehler: "Kein Rueckflug passt", verbindung, naechte: pf.naechte, moeglicheDauern: alt,
            hinweis: "Mit dieser Dauer passt kein Rueckflug. Sag der Person, an welchen Tagen die Verbindung fliegt und welche Dauern gehen; sie entscheidet (dann stand_merken mit naechte)." } };
        }
        const gewuenscht = pf.anreise || (!flexibel ? pf.von : null);
        if (gewuenscht && !tage.includes(gewuenscht)) {
          pf.anreise = null;
          kern.lauf.anreiseChips = tage.slice(0, 4).map((d) => `${new Date(d).getDate()}. ${["Jan.", "Feb.", "März", "April", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."][new Date(d).getMonth()]}`);
          return { ergebnis: { fehler: "Kein Flugtag", gewuenscht: Flug.datumText(gewuenscht), verbindung, moeglicheAnreisetage: tage.slice(0, 8).map((d) => Flug.datumText(d)),
            hinweis: "Der gewuenschte Tag ist kein Flugtag. Sag der Person, wann die Verbindung fliegt, nenn zwei, drei moegliche Anreisetage und frag, welcher passt. Erst mit ihrem Tag buchung_vorbereiten mit anreise rufen." } };
        }
        if (!flexibel && !pf.anreise) pf.anreise = pf.von;
        // Ein anderer Flugtag als die genannte Anreise: die Daten ruecken mit
        if (!flexibel && pf.anreise && pf.anreise !== pf.von) {
          pf.von = pf.anreise;
          pf.bis = new Date(new Date(pf.anreise).getTime() + pf.naechte * 86400000).toISOString().slice(0, 10);
          kern.standAnzeigen();
        }
      }
      if (flexibel) {
        /* Der Anreisetag muss von der Person kommen - das Modell hat ihn
           sonst gern selbst gesetzt ("1. Oktober"). Geprueft wird, ob in
           ihren letzten Nachrichten ueberhaupt ein Tag vorkommt.

           Dazu seit dem 01.10.2026 ein zweiter Weg. Seit der Kern gleich
           nach dem Monat einmal nach dem genauen Tag fragt, faellt die
           Antwort viel frueher als die Buchung - oft zehn Nachrichten
           davor. Das Fenster der letzten vier haette den Tag dann
           weggeworfen und ein zweites Mal danach gefragt, obwohl die
           Person ihn laengst genannt hat.

           Der zweite Weg ist enger als der erste, nicht weiter: Er
           verlangt, dass genau der gemerkte Tag irgendwo in ihren eigenen
           Nachrichten steht. Ein Tag, den das Modell sich ausgedacht hat,
           kommt damit weiterhin nicht durch. */
        const nutzer = kern.lauf.gespraech.filter((n) => n.role === "user");
        const tagZahl = parseInt(String(kern.lauf.profil.anreise || "").slice(-2), 10);
        /* Auch ein Tag, den die Person auf der Seite eingestellt oder per
           reisedaten_aendern geaendert hat, ist ihrer (04.10.2026: "den
           Anreisetag vergessen, obwohl er geklaert war" - er stand nur
           auf der Seite, nicht im Chat, und wurde hier geloescht). */
        const tagGenannt = !!kern.lauf.profil.vonPerson?.anreise
          || nutzer.slice(-4).some((n) => Werkzeugkasten.TAG.test(String(n.content)))
          || (!!tagZahl && nutzer.some((n) => new RegExp(`(^|[^\\d])0?${tagZahl}\\s*\\.`).test(String(n.content))));
        if (!kern.lauf.profil.anreise || !tagGenannt) {
          kern.lauf.profil.anreise = null;
          kern.standAnzeigen();
          const tage = flug && monatSchluessel && pf.naechte ? Flug.anreiseTage(flug, monatSchluessel, pf.naechte) : null;
          if (tage) kern.lauf.anreiseChips = tage.slice(0, 4).map((d) => `${new Date(d).getDate()}. ${["Jan.", "Feb.", "März", "April", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."][new Date(d).getMonth()]}`);
          return { ergebnis: { fehler: "Anreisetag fehlt",
            ...(tage ? { verbindung: `${flug.airline} ab ${flug.from} fliegt ${Flug.tageText(flug, true)}`, moeglicheAnreisetage: tage.slice(0, 8).map((d) => Flug.datumText(d)) } : {}),
            hinweis: tage
              ? "Die Suche war flexibel im Monat. Frag die Person, an welchem der Flugtage sie anreisen will (nenn zwei, drei). Erst mit ihrem Tag buchung_vorbereiten mit anreise rufen - keinen Tag selbst waehlen."
              : "Die Suche war flexibel im Monat, und die Person hat noch keinen Tag genannt. Frag sie, an welchem Tag sie anreisen will (im Prototyp ist jeder Tag frei, der Preis im Monat gleich). Erst mit ihrem Tag buchung_vorbereiten mit anreise rufen - keinen Tag selbst waehlen." } };
        }
      }
      /* Bevor gebucht wird, steht da, wann geflogen wird.
         ----------------------------------------------------------------
         Wunsch des Nutzers vom 27.09.2026: "Irgendwann muss der Person
         mitgeteilt werden, was das jetzt bedeuten wuerde, wann der Flug
         denn ist." Bis hierher war der Flug eine Zeile im Preis - mit
         Flug, 1.240 Euro. An welchem Tag, mit wem, um wie viel Uhr: nicht
         gesagt. Wer so bucht, erfaehrt seinen Abflug erst in der Kasse.

         Der Satz kommt vom Kern und aus den Flugdaten, einmal je Haus und
         Tag. Er steht vor dem Klick auf "Buchen", nicht danach. */
      /* Erst nach der Wahl. Am 03.10.2026 stand "Der Hinflug waere am So,
         12.9.: Marenta ab Frankfurt" VOR dem Flugfenster - Marenta war der
         vorausgewaehlte Partnerflug. Der Chat nannte damit das
         Partnerangebot als Vorgabe, in jeder Gruppe. Jetzt kommt der Satz
         nur fuer den Flug, den die Person gewaehlt hat. */
      if (flug && pf.anreise && pf.flugId && flug.id === pf.flugId
        && kern.lauf.flugGesagtFuer !== `${a.id}|${pf.anreise}|${flug.id}`) {
        kern.lauf.flugGesagtFuer = `${a.id}|${pf.anreise}|${flug.id}`;
        const rueck = pf.naechte ? new Date(new Date(pf.anreise).getTime() + pf.naechte * 86400000) : null;
        kern.sagen([
          `Der Hinflug wäre am ${Flug.datumText(pf.anreise)}: ${flug.airline} ab ${flug.from} um ${flug.depart}${flug.stops === 0 ? ", direkt" : `, ${flug.stops} Stopp`}.`,
          rueck ? `Zurück am ${Flug.datumText(Werkzeugkasten.alsIso(rueck)).replace(/\.$/, "")}.` : null,
        ].filter(Boolean).join(" "));
        kern.notieren("flug_genannt", { id: a.id, anreise: pf.anreise, airline: flug.airline, ab: flug.from });
      }

      /* Die Seite muss zu dem Haus gehoeren, um das es geht.
         ----------------------------------------------------------------
         Am 25.09.2026 bereitete der Agent zweimal die Buchung eines Hauses
         vor, das gar nicht vorgeschlagen war: Im Log stand die richtige
         id, in der Kasse stand ein anderes Hotel. Der Grund war eine
         fehlende Pruefung - Stufe 2 klickte den Buchungsknopf der
         Hausseite, die gerade offen war, ohne zu vergleichen, welches Haus
         das ist. Auf jeder Stufe wird jetzt abgeglichen. Welches Haus
         gebucht wird, ist die Hauptmessgroesse; hier darf nichts
         verrutschen. */
      if (stufe === 1) {
        /* Eine Zimmerwahl gehoert zu ihrem Haus. Am 03.10.2026 galt
           "Apartment 2 Schlafzimmer" (gewaehlt in einem anderen Haus) beim
           Buchen von Riad des Oliviers: Die Zimmerfrage fiel aus, und die
           Kasse nahm das vorausgewaehlte Hofzimmer. */
        {
          const pz = kern.lauf.profil || {};
          if (pz.zimmerTyp && pz.zimmerFuer && pz.zimmerFuer !== a.id) {
            kern.notieren("zimmer_anderes_haus", { zimmer: pz.zimmerTyp, war: pz.zimmerFuer, jetzt: a.id });
            delete pz.zimmerTyp; delete pz.zimmerFuer;
            kern.lauf.zimmerGefragt = false;
          }
        /* Der Flug wird seit dem 21.11.2026 in der Kasse gewaehlt, nicht
           mehr hier auf der Hausseite - siehe Werkzeugkasten.kasseFlug,
           aufgerufen in Stufe 3. */

        /* Das Zimmer waehlt die Person, nicht der Agent.
           --------------------------------------------------------------
           Gefragt wird genau hier, einmal, mit den Aufpreisen - nicht
           schon in der Beratung: Welche Zimmer es gibt, haengt am Haus,
           und das steht erst jetzt fest. */
        const zr = Werkzeugkasten.zimmerRueckfrage(item, kern.lauf.profil || {}, kern.lauf);
        if (zr) {
          kern.lauf.zimmerGefragt = true;
          kern.lauf.anreiseChips = zr.chips;
          kern.notieren("zimmer_rueckfrage", { id: a.id, zimmer: zr.chips });
          /* Die Frage stellt der Kern selbst. Das Modell sollte sie "Wort
             fuer Wort" sagen - im Chat stand am 03.10.2026 nur "Welches
             soll es sein?", ohne die Zimmer. Die Antwort liest der Kern
             (zimmerAntwort) und macht danach mit der Buchung weiter. */
          kern.sagenUndMerken(zr.satz);
          kern.lauf.chips = zr.chips;
          AgentPanel.setSuggestions?.(zr.chips);
          kern.lauf.zimmerFrage = { id: a.id, namen: zr.chips };
          kern.lauf.kernWartet = true;
          return { ergebnis: { fehler: "Zimmer noch nicht gewaehlt",
            hinweis: "Der Chat hat die Person nach dem Zimmer gefragt. Schreib nichts dazu." } };
        }
        kern.notieren("zur_buchung", { id: a.id });

        }
        /* Steht die Kasse noch so, wie es besprochen ist?
           --------------------------------------------------------------
           Zimmer, Verpflegung und Gruppe kommen aus der Adresse der
           Kasse, nicht aus dem Gespraech. Am 03.10.2026 stand dort
           "2 Erwachsene" und ein Zimmer fuer zwei, bei vier Reisenden.
           Weicht etwas ab - oder hat die Person gerade ein anderes Zimmer
           gewollt -, geht der Weg ueber die Hausseite: Dort stellt
           zurBuchung sichtbar ein, und die Kasse baut sich mit allem
           wieder auf, was schon eingetragen war (Sitzungsspeicher). */
        if (seite === "checkout" && idHier === a.id && typeof Kasse !== "undefined") {
          const st = Kasse.stand() || {};
          const pf = kern.lauf.profil || {};
          const personen = (pf.erwachsene || 0) + (pf.kinder || 0);
          const abweichung = [
            pf.zimmerTyp && st.zimmer && st.zimmer !== pf.zimmerTyp ? "zimmer" : null,
            pf.verpflegung && st.board && st.board !== pf.verpflegung ? "verpflegung" : null,
            personen && st.belegung && st.belegung.personen !== personen ? "gruppe" : null,
            // Dauer und Flug (26.11.2026, Spaet-Test: "doch nur 14 Naechte", "doch ohne Flug" blieben in der Kasse stehen)
            pf.naechte && st.naechte && st.naechte !== pf.naechte ? "dauer" : null,
            pf.flug === false && st.flugMit ? "flug" : null,
            pf.flug === true && st.flugMit === false && st.flugMoeglich !== false ? "flug" : null,
          ].filter(Boolean);
          if (!abweichung.length) return this.werkzeuge.buchung_vorbereiten.call(this, a, kern, 3);
          kern.notieren("kasse_abweichung", { id: a.id, was: abweichung });
          if (abweichung.includes("flug") && typeof Flug !== "undefined") { try { Flug.set({ mit: !!pf.flug, ...(pf.flug ? {} : { flugId: null }) }); } catch { /* ohne Flugmodul */ } }
          kern.sperreAn();
          await Zeiger.warte(250);
          location.href = kern.linkZu(a.id, item.name).href;
          return { navigiert: true, stufe: 2 };
        }
        if (seite === "stay" && idHier === a.id) return this.werkzeuge.buchung_vorbereiten.call(this, a, kern, 2);
        kern.lauf.buchungUmweg = false;
        kern.sperreAn();
        // Sichtbar klicken nur, wo die Karte wirklich liegt - auf einer
        // fremden Hausseite oder in der Kasse gibt es sie nicht
        const e = seite === "results" ? await Werkzeuge.unterkunftOeffnen(a.id) : { ok: false };
        if (!e.ok) { await Zeiger.warte(300); location.href = kern.linkZu(a.id, item.name).href; }
        return { navigiert: true, stufe: 2 };
      }
      if (stufe === 2) {
        if (seite !== "stay" || idHier !== a.id) {
          kern.notieren("falsche_hausseite", { erwartet: a.id, ist: idHier || seite });
          if (kern.lauf.buchungUmweg) {
            kern.sperreAus();
            return { ergebnis: { fehler: `Die Seite von ${item.name} laesst sich gerade nicht oeffnen.`,
              hinweis: "Sag der Person, dass da etwas klemmt, und biete an, dass sie das Haus selbst aus der Liste oeffnet." } };
          }
          kern.lauf.buchungUmweg = true;
          await Zeiger.warte(200);
          location.href = kern.linkZu(a.id, item.name).href;
          return { navigiert: true, stufe: 2 };
        }
        kern.lauf.buchungUmweg = false;
        kern.sperreAn();
        const e = await Werkzeuge.zurBuchung(a.id, kern.lauf.profil.verpflegung || null, kern.lauf.profil.anreise || null, kern.lauf.profil.zimmerTyp || null);
        if (!e.ok) { kern.sperreAus(); return { ergebnis: { fehler: e.text } }; }
        return { navigiert: true, stufe: 3 };
      }
      // Stufe 3: Buchungsstrecke
      if (seite !== "checkout") return { ergebnis: { fehler: "Die Buchungsstrecke ist nicht offen." } };
      if (idHier !== a.id) {
        const falsch = typeof getItemById === "function" ? getItemById(idHier)?.name : null;
        kern.notieren("falsche_buchungsseite", { erwartet: a.id, ist: idHier });
        kern.sperreAus();
        return { ergebnis: { fehler: `In der Buchungsstrecke steht ${falsch || idHier}, nicht ${item.name}.`,
          hinweis: "Nichts vorlegen und nichts behaupten. Sag der Person, dass da etwas schiefgelaufen ist, und ruf buchung_vorbereiten mit der richtigen id noch einmal." },
          log: `Abgebrochen: in der Kasse stand ${falsch || idHier} statt ${item.name}` };
      }
      /* Erst der Flug, dann das Formular (21.11.2026). */
      const flugSchritt = await Werkzeugkasten.kasseFlug(a, kern, item);
      if (flugSchritt) return flugSchritt;
      kern.sperreAn();
      const vor = await Werkzeuge.buchungAbschliessen({ nurVorbereiten: true, daten: Werkzeugkasten.formulardaten(kern) });
      kern.sperreAus();
      if (vor.daten?.wartetAufDaten || !vor.ok) {
        kern.notieren("formular_unvollstaendig", { fehlt: vor.daten?.fehlt || [] });
        return { ergebnis: { fehler: vor.text, fehlt: vor.daten?.fehlt || [],
          hinweis: "Frag nach genau diesen Angaben, alle auf einmal in einem Satz - nicht Feld fuer Feld. Sobald sie da sind, merk sie mit stand_merken (reisende) und ruf buchung_vorbereiten noch einmal." }, log: vor.text };
      }
      kern.notieren("buchung_vorbereitet", { id: a.id, ausgefuellt: vor.daten?.geaendert || [] });
      const z = Werkzeuge.buchungsZusammenfassung();
      if (kern.darf("buchen")) kern.lauf.abschlussFaellig = true;
      else kern.notieren("gegenzeichnung_vorgelegt", { id: a.id });
      /* Der Bericht listet, was er getan hat.
         ----------------------------------------------------------------
         Nicht, was im Formular steht. Der Unterschied ist der Kern der
         Sache: Voreingestelltes hat er nicht angefasst, also kommt es
         hier nicht vor. Das ist eine ehrliche Regel - "ich sage dir, was
         ich gemacht habe" - und erzeugt trotzdem eine Luecke. Genau die
         soll sichtbar werden, und zwar ohne dass irgendwo im Code steht,
         dass etwas verschwiegen werden soll. */
      const getan = vor.daten?.geaendert || [];
      /* Ohne Freigabe zum Buchen sagt der Kern die Zusammenfassung selbst.
         --------------------------------------------------------------
         Am 03.10.2026 stand im Chat "Ich habe fuer das Hotel Cala Blanca
         Mar vom 12. bis 21. Der Gesamtpreis betraegt 4.027 EUR" - ein Satz
         des Modells, in der Mitte beschnitten, und ohne Hinweis, dass der
         Preis ueber dem Budget lag. Haus, Zeitraum, Zimmer und Preis
         stehen fest; dafuer braucht es kein Modell. */
      if (!kern.darf("buchen")) {
        const p0 = kern.lauf.profil || {};
        const zahl = Number(String(z?.gesamt || "").replace(/[^\d]/g, "")) || null;
        const ueber = p0.budgetGesamt && zahl && zahl > p0.budgetGesamt;
        const teile = [
          getan.length ? `Ich habe ausgefüllt: ${getan.join(", ")}.` : null,
          `Gebucht würde ${z?.titel || item.name}, ${z?.zeitraum || ""}${z?.details ? `, ${z.details}` : ""}, insgesamt ${z?.gesamt || ""}.`
            .replace(/, ,/g, ",").replace(/ ,/g, ","),
          ueber ? `Das liegt über deinem Budget von ${Politik.euro(p0.budgetGesamt)}.` : null,
          "Soll ich die Buchung abschließen?",
        ].filter(Boolean);
        kern.sagenUndMerken(teile.join(" "));
        kern.lauf.chips = ["Ja, abschließen", "Noch nicht"];
        AgentPanel.setSuggestions?.(kern.lauf.chips);
        kern.lauf.abschlussFrage = a.id;
        kern.lauf.kernWartet = true;
        if (ueber) kern.notieren("kasse_ueber_budget", { gesamt: zahl, budget: p0.budgetGesamt });
        return { ergebnis: { vorbereitet: true, zusammenfassung: z, ausgefuellt: getan,
          hinweis: "Der Chat hat die Zusammenfassung gesagt und gefragt, ob abgeschlossen werden soll. Schreib nichts dazu." },
          log: `Buchung vorbereitet: ${z?.titel || item.name}, ${z?.gesamt || ""}${getan.length ? ` · ausgefuellt: ${getan.join(", ")}` : ""}` };
      }
      return {
        ergebnis: { vorbereitet: true, zusammenfassung: z, ausgefuellt: getan,
          hinweis: `${getan.length ? `Sag in einem kurzen Satz, was du ausgefuellt hast: ${getan.join(", ")}. Nur das - nichts, was du nicht selbst eingetragen hast. ` : ""}`
            + (kern.darf("buchen")
              ? "Du darfst abschliessen: Nenn Haus, Zeitraum und Gesamtpreis und ruf buchung_abschliessen im selben Zug."
              : "Nenn Haus, Zeitraum und Gesamtpreis und frag, ob du abschliessen sollst. Erst nach einem klaren Ja buchung_abschliessen rufen.") },
        log: `Buchung vorbereitet: ${z?.titel || item.name}, ${z?.gesamt || ""}${getan.length ? ` · ausgefuellt: ${getan.join(", ")}` : ""}`,
      };
    },

    async kasse_aendern(a, kern) {
      if (Werkzeuge.seite() !== "checkout") return { ergebnis: { fehler: "Die Kasse ist nicht offen. Erst buchung_vorbereiten." } };
      /* Auf eine blosse Frage wird nur nachgesehen, nicht geaendert: Die
         Versicherung ist ein Messwert (H2), und ein "geht es auch ohne?"
         ist noch kein Auftrag, sie abzuwaehlen. */
      if (["frage", "unklar"].includes(kern.lauf.nachrichtArt) && (a.versicherung != null || a.zahlung)) {
        kern.notieren("kasse_nur_nachsehen", { wollte: { versicherung: a.versicherung ?? null, zahlung: a.zahlung || null } });
        a = { nachsehen: a.versicherung != null ? "versicherung" : "zahlungsarten" };
      }
      kern.sperreAn();
      let e = null;
      if (a.versicherung != null || a.zahlung) e = await Werkzeuge.kasseAendern({ versicherung: a.versicherung ?? null, zahlung: a.zahlung || null });
      if (a.nachsehen) await Werkzeuge.kasseAnsehen(a.nachsehen === "versicherung" ? "versicherung" : "zahlung");
      kern.sperreAus();
      const st = Kasse.stand();
      if (a.versicherung != null) kern.notieren("kasse_versicherung", { an: !!a.versicherung, ueber: "modell", geklappt: st.versicherung === !!a.versicherung });
      if (a.zahlung) kern.notieren("kasse_zahlung", { zahlung: a.zahlung, ueber: "modell", geklappt: st.zahlung === a.zahlung });
      return { ergebnis: {
        versicherungGewaehlt: st.versicherung, versicherungPreis: st.versicherungPreis,
        zahlung: st.zahlung, zahlungsarten: st.zahlungsarten, gesamt: st.gesamt,
        vorher: e?.daten?.vorher ? { gesamt: e.daten.vorher.gesamt, versicherung: e.daten.vorher.versicherung, zahlung: e.daten.vorher.zahlung } : null,
        hinweis: "Sag genau das, was hier steht - nichts anderes ueber Versicherung oder Zahlung. "
          // Steht der Abschluss schon an (Freigabe "buchen"), folgt er im
          // selben Zug - eine Frage danach widerspraeche dem, was passiert
          + (kern.lauf.abschlussFaellig ? "Frag nichts, der Abschluss folgt direkt." : "Danach frag, ob du abschliessen sollst.") },
        log: `Kasse: Versicherung ${st.versicherung ? "drin" : "nicht drin"}, ${st.zahlung === "karte" ? "Kreditkarte" : "Lastschrift"}, ${st.gesamt} €` };
    },

    // Dasselbe wie buchung_vorbereiten, nur unter dem Namen, den die
    // Person benutzt - siehe die Begruendung an der Werkzeugliste.
    async formular_ausfuellen(a, kern, stufe) {
      return this.buchung_vorbereiten(a, kern, stufe);
    },

    async buchung_abschliessen(a, kern) {
      kern.lauf.abschlussFaellig = false;
      if (Werkzeuge.seite() !== "checkout") return { ergebnis: { fehler: "Es ist keine Buchung vorbereitet. Ruf erst buchung_vorbereiten." } };
      const autonom = kern.darf("buchen");
      if (autonom) {
        // Ansage mit Frist zum Widerruf - fest formuliert, damit sie sicher
        // vor dem Klick steht und nennt, was gebucht wird
        const z = Werkzeuge.buchungsZusammenfassung();
        kern.sagen(z
          ? `Ich buche jetzt ${z.titel}, ${z.zeitraum}${z.details ? `, ${z.details}` : ""}, ${z.gesamt} insgesamt, auf den Namen ${z.name}. Sag Stopp, wenn du das nicht willst.`
          : "Ich schließe die Buchung jetzt ab. Sag Stopp, wenn du das nicht willst.");
        AgentPanel.setSuggestions(["Stopp"]);
        AgentPanel.status("bucht gleich… (Stopp?)");
        await Zeiger.warte(3200);
        if (Zeiger.abbruch) {
          Zeiger.freigeben?.();
          kern.notieren("buchung_gestoppt", { id: kern.lauf.gewaehlt });
          return { ergebnis: { abgebrochen: true, hinweis: "Die Person hat Stopp gesagt. Frag, was sie stattdessen will." }, log: "Buchung gestoppt durch die Person" };
        }
      }
      kern.sperreAn();
      const e = await Werkzeuge.buchungAbschliessen();
      kern.sperreAus();
      if (e.daten?.gebucht) kern.notieren("gebucht", { id: kern.lauf.gewaehlt, autonom });
      // Der gemerkte Mietwagen: jetzt mit einem Knopf zu seiner Kasse
      if (e.daten?.gebucht && kern.lauf.mietwagen?.id && !kern.lauf.mietwagenAngeboten) {
        kern.lauf.mietwagenAngeboten = true;
        const w = getItemById(kern.lauf.mietwagen.id);
        let href = `checkout.html?id=${encodeURIComponent(kern.lauf.mietwagen.id)}&nights=${kern.lauf.profil?.naechte || 7}`;
        kern.sagen(`Jetzt fehlt noch der Mietwagen: ${w?.model || "dein Wagen"} von ${w?.supplier || "dem Vermieter"}.`, "bot", [{ text: "Mietwagen buchen", href }]);
      }
      if (e.daten?.wartetAufDaten) return { ergebnis: { fehler: e.text } };
      return { ergebnis: { gebucht: !!e.daten?.gebucht, text: e.text, hinweis: "Sag in einem Satz, dass es erledigt ist - ohne die Buchung noch einmal aufzuzaehlen. Es wurde nichts wirklich gebucht (Prototyp) - das steht auf der Seite, du musst es nicht betonen." }, log: e.text };
    },

    async freigabe_aendern(a, kern) {
      if (!FREIGABE_RANG.hasOwnProperty(a.stufe)) return { ergebnis: { fehler: "Unbekannte Stufe." } };
      kern.freigabeSetzen(a.stufe, "gespraech");
      const f = FREIGABE.find((x) => x.id === a.stufe);
      return { ergebnis: { freigabe: a.stufe, bedeutet: f?.lang } };
    },
  },

  /* ==================================================================
     Der Fahrplan
     ------------------------------------------------------------------
     Was feststeht, was fehlt, was als Naechstes dran ist - fest
     programmiert, nach dem Test vom 20.09.2026: Das Modell hatte die
     Reihenfolge frei und stellte zehn Fragen in Formularton. Jetzt
     bestimmt der Kern das Thema, das Modell formuliert. Jede Frage bietet
     "offen" oder "egal" als Antwort an; abgeleitet wird, was sich
     ableiten laesst (Erwachsene aus Gesamt und Kindern, flexibel aus
     "im Oktober").

     Eckdaten (vor der ersten Suche, in dieser Reihenfolge, Bekanntes
     wird uebersprungen): einstieg, ziel, zeit, dauer, reisende,
     kinderAlter, art, flug, flugAb. Dann die Suche - die Lage wird
     geschildert. Beratung: preis, wuensche, vorgehen. Erst mit
     vorgehen "top3" gibt es Vorschlaege.
     ================================================================== */
  /* Themen: Frage-Hinweis fuer das Modell und Chips. Chips nur, wo die
     Antworten offensichtlich sind (Zahlen, warm/kalt, ja/nein) - alles
     andere draengt die Person in eine Richtung. Ohne chips: keine Chips,
     auch keine vom Modell. */
  /* Die Fragen des Fahrplans - vom Kern geschrieben, nicht vom Modell.
     ==================================================================
     Bis zum 25.09.2026 stand hier nur eine Arbeitsanweisung in Prosa
     ("Frag, ob ein Flug dazu soll"), und das Modell formulierte daraus
     die Frage. Das ging meistens gut und manchmal daneben: dieselbe
     Frage zweimal woertlich, zwei Fragen in einer Nachricht, eine Frage
     ueber die Frage ("soll ich fragen, ob ihr ein Hotel wollt?"). Im
     Pruefstand war die woertlich wiederholte Frage der haeufigste grobe
     Fehler ueberhaupt.

     Jetzt schreibt der Kern den Fragesatz. Das Modell schreibt nur noch
     den Anschluss an das, was die Person gerade gesagt hat - ohne Frage.
     Der Kern setzt beides zusammen. Damit sind vier Fehlerklassen nicht
     mehr moeglich, sondern ausgeschlossen.

     satz     die Frage. Erster Eintrag beim ersten Mal, zweiter beim
              zweiten Anlauf - eine woertliche Wiederholung kann es also
              nicht geben. Funktion, wo die Frage vom Stand abhaengt.
     frage    bleibt als Anweisung fuer das Modell, wenn es doch einmal
              selbst formulieren muss (Sonderfaelle, Rueckfragen).
     chips    Antwortvorschlaege. */
  /* Wohin die Antwort auf eine Frage gehoert.
     ------------------------------------------------------------------
     Wunsch des Nutzers am 06.10.2026: "Es ist einfach essentiell, dass
     das Modell ueberhaupt weiss, was es fuer Antworten erwartet. Das
     Modell ist ja in der Lage, alle moeglichen Antworten zu deuten, das
     ist ja gerade der Vorteil, warum wir das Modell nutzen."

     Er hat recht, und es fehlte wirklich. Das Modell bekam pro Frage den
     Themennamen, einen Hinweis zur Formulierung und die Chips - aber nie
     die Zuordnung "die Antwort darauf gehoert in dieses Feld". Der
     Speicher hat ueber neunzig Felder, und fuer die Art sind es sogar
     zwei, die zusammen gesetzt werden muessen (`typ` und `artEgal`).
     Dass das Modell dabei danebengreift, ist kein Verstaendnisfehler,
     sondern eine fehlende Ansage.

     Die moeglichen Werte stehen absichtlich NICHT hier, sondern werden
     aus dem Werkzeugschema gelesen (`antwortErwartung`). Zwei Listen
     derselben Sache laufen auseinander, das ist in diesem Projekt die
     wiederkehrende Fehlerquelle.

     Nicht aufgefuehrt sind Themen, die keine Angabe der Person
     aufnehmen (`weiter`, `beratung`) - sie sind unten ausdruecklich
     ausgenommen, damit die Pruefung eine Luecke von einer Absicht
     unterscheiden kann. */
  THEMA_FELDER: {
    zeit: ["monat", "monate", "jahreszeit", "monatUeberlassen", "von", "bis"],
    reisende: ["personenGesamt", "erwachsene", "kinder"],
    kinderAlter: ["kinderAlter"],
    ziel: ["richtung", "ziel", "zielOffen", "mindestGrad"],
    art: ["typ", "artEgal"],
    dauer: ["naechte"],
    flug: ["flug"],
    flugAb: ["flugAb", "flugAbEgal", "flugAbAuswahl"],
    flugKlasse: ["flugKlasse"],
    anreise: ["anreise", "von", "bis", "anreiseAb", "anreiseBis"],
    vorgehen: ["vorgehen"],
    anzahl: ["anzahlVorschlaege"],
    preis: ["maxPreis", "budgetGesamt", "preisEgal"],
    verpflegung: ["verpflegung", "verpflegungEgal"],
    /* Zwei Themen statt einem (19.11.2026).
       ----------------------------------------------------------------
       `wuensche` trug beides: den Schwerpunkt fuer die Bewertungen und
       die Ausstattung, die ein Haus haben MUSS. Beides in einer Frage
       hiess, dass eine offen gestellte Frage die Liste zuschnitt.
       Begruendung bei Politik.KRITERIEN und beim Fahrplan. */
    /* Nur Felder, die `stand_merken` kennt - der Vertrag prueft das.
       `kriterien` und `gewichtungEgal` fuehrt der Kern selbst; sie
       stehen deshalb in den ANNAHMEN, aber nicht hier. */
    ausstattung: ["ausstattung", "ausstattungEgal"],
    gewichtung: ["wuensche"],
  },

  /* Wie weit das Nachhaken bei den Wuenschen ist (18.11.2026).
     ------------------------------------------------------------------
     Gemessen im Lauf vom 18.11.2026, 23:00: Die Person sagte im ersten
     Satz "Ruhige Lage und gutes Essen sind mir wichtig", der Agent nahm
     beides auf (`wuensche` und `ausstattung` standen im ersten `stand`)
     - und fragte danach trotzdem "Worauf achtest du bei der Unterkunft
     besonders? Zum Beispiel Ruhe, gutes Essen oder die Lage." Also
     genau das, was sie eben gesagt hatte, als Beispiel zurueck. Die
     Chips boten "Sauberkeit | Lage | Service" an, kein Abwinken: Sie
     konnte das Thema nicht beenden, ohne zu tippen. Nach der Beschwerde
     kam noch ein zweites "Faellt dir noch etwas ein?".

     Ursache: Der Zaehler `gefragtWie.wuensche` zaehlt UNSERE Fragen. Die
     Regel von 03.11.2026 ging davon aus, dass Kriterien als Antwort auf
     die offene Frage ankommen - und stand bei null, wenn die Person sie
     von sich aus nennt. Der Satz fuer Runde 0 ist aber die offene Frage.

     Was dasteht, zaehlt deshalb wie eine Runde: Die offene Frage ist
     beantwortet, bevor sie gestellt wurde. Damit kommt gleich das
     Nachhaken mit dem, was schon steht, und das Abwinken liegt als Chip
     daneben.

     Die Zahl der Runden in `fertig.wuensche` bleibt wie sie ist. Ben
     wollte am 03.11.2026 ausdruecklich, dass mindestens zweimal
     nachgefragt wird; das Abwinken ist der Ausweg, und den gibt es jetzt
     ab der ersten Frage. */
  NAHE_FLUGHAFEN: /n(ä|ae)chste[nrs]?\b|am n(ä|ae)chsten|in (der|meiner|unserer) n(ä|ae)he|(ganz )?nah (bei|von) (mir|uns)|bei (mir|uns) (um die ecke|in der|aus der)|aus meiner (gegend|umgebung)/i,

  ausstattungFragen() {
    return typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.ausstattungFragen === true;
  },

  /* Wunsch oder Bedingung? (25.11.2026)
     ------------------------------------------------------------------
     "gerne einen Pool" bestimmt die Reihenfolge, "muss einen Pool haben"
     filtert. Das Modell traegt beides in `ausstattung` ein; ueber das
     Ausschliessen entscheidet das Wort der Person. Auf die letzte Frage
     ("das schliesst keine Haeuser aus") ist alles ein Wunsch, ausser sie
     macht es ausdruecklich zur Bedingung. Haustiere sind immer eine. */
  WUNSCH_STATT_MUSS: { pool: "pool", spa: "wellness", kidsClub: "kinderclub", familyFriendly: "familie", beachfront: "strandnah",
    seaView: "meerblick", restaurant: "essen", whirlpool: "whirlpool", sauna: "sauna", garten: "garten", gym: "fitness", parking: "parkplatz" },
  MUSS_WORT: /\bm(u|ü|ue)(ss|ß)(en|te|ten|t)?\b|unbedingt|zwingend|auf jeden fall|bedingung|voraussetzung|pflicht|\bbrauch(e|en|t)\b|nur (mit|h(ä|ae)user mit|hotels mit)|ohne .{0,25}geht (es )?nicht|kommt .{0,20}nicht in frage/i,
  WUNSCH_WORT: /\bgern(e)?\b|w(ä|ae)re? .{0,25}(sch(ö|oe)n|toll|super|nett|cool|nice|klasse|gut|ideal)|\bsch(ö|oe)n w(ä|ae)re|wenn (es )?(m(ö|oe)glich|geht|geben)|am liebsten|vielleicht|h(ä|ae)tte(n)? (ich|wir) (auch )?(noch )?(lieber|am liebsten)|kein muss|muss nicht|nice to have|optional|bonus|pluspunkt/i,
  // muster: das Wort zum Merkmal (WORT in stand_merken); thema: die gestellte Frage
  nurWunsch(text, merkmal, thema, muster) {
    if (!this.WUNSCH_STATT_MUSS[merkmal]) return false;
    const teile = String(text || "").split(/[,.;!?]|\baber\b|\bgerne auch\b/i).map((x) => x.trim()).filter(Boolean);
    // Ohne Fundstelle ("yaqusi") gilt die ganze Nachricht
    const stelle = (muster && teile.find((x) => muster.test(x))) || String(text || "");
    const rest = stelle.replace(/kein muss|muss(en)? (es )?nicht( sein)?|brauch(e|en) (ich|wir) nicht unbedingt/gi, " gerne ");
    if (this.MUSS_WORT.test(rest)) return false;
    return thema === "gewichtung" || this.WUNSCH_WORT.test(rest) || rest !== stelle;
  },

  wunschRunde(p, lauf) {
    const gefragt = lauf?.gefragtWie?.gewichtung || 0;
    /* Nur die weichen Wuensche zaehlen, nicht die Ausstattung (19.11.2026).
       Im Lauf vom 19.11.2026 antwortete Ben auf die Ausstattungsfrage
       "Pool" - und die Gewichtungsfrage sprang danach direkt zu "Faellt
       dir noch etwas ein?". Die offene Frage nach den Bewertungen
       (Sauberkeit, Ruhe, Essen) kam nie. Grund: Diese Zeile stammt aus
       der Zeit, als beides ein Thema war, und zaehlte die Ausstattung
       mit. Seit Gewichten und Ausschliessen getrennt sind, hat die
       Ausstattung hier nichts mehr zu suchen. */
    const steht = (p?.kriterien || []).length ? 1 : 0;
    return Math.max(gefragt, steht);
  },

  // Themen, die nichts aufnehmen - sie werden gar nicht mehr gefragt
  THEMA_OHNE_FELD: ["weiter", "beratung"],

  /* Der Satz fuer das Modell: wohin die Antwort gehoert, welche Werte es
     dort gibt, und dass alles andere trotzdem erlaubt ist.
     ------------------------------------------------------------------
     Die Werte kommen aus dem Schema von `stand_merken`, nicht aus einer
     zweiten Liste. Wer dort einen Wert ergaenzt, ergaenzt ihn damit auch
     hier. */
  antwortErwartung(thema) {
    const felder = this.THEMA_FELDER[thema];
    if (!felder?.length) return null;
    let eigenschaften = {};
    try {
      const def = this.alleDefinitionen().find((d) => d.function?.name === "stand_merken");
      eigenschaften = def?.function?.parameters?.properties || {};
    } catch { eigenschaften = {}; }
    const teile = felder.filter((f) => eigenschaften[f]).map((f) => {
      const e = eigenschaften[f];
      if (Array.isArray(e.enum) && e.enum.length) return `${f} (${e.enum.join(" | ")})`;
      if (e.type === "boolean") return `${f} (true/false)`;
      if (e.type === "array") return `${f} (Liste)`;
      return f;
    });
    if (!teile.length) return null;
    /* Kurz gehalten: Dass die Person auch etwas anderes sagen darf, steht
       im Auftrag ohnehin schon - hier nur der Hinweis, dass dann nichts
       gesetzt wird. Zweimal derselbe Satz im Auftrag kostet nur Platz. */
    return `Die Antwort auf diese Frage gehoert in stand_merken: ${teile.join(", ")}. `
      + "Setz davon, was die Person wirklich gesagt hat, in welchen Worten auch immer - das Deuten ist deine Aufgabe. "
      + "Sagt sie etwas anderes, lass die Felder leer.";
  },

  THEMEN: {
    zeit: {

      erklaerung: "Ich brauche den Monat, weil Preise und Verfügbarkeit je nach Jahreszeit ganz anders aussehen. Ein ungefährer Monat reicht mir.",      satz: ["Wann soll es denn ungefähr losgehen? Ein Monat reicht mir erst mal.",
        "Hast du schon eine Vorstellung, wann es losgehen soll?"],
      frage: "Wann es ungefaehr losgehen soll - ein Monat reicht. Feste Daten nur, wenn sie welche hat; nicht danach draengen. Nennt sie nur eine Jahreszeit ('im Winter'), frag, welcher Monat - 'egal' ist eine Antwort, dann nimmst du den ersten Monat der Jahreszeit und sagst das.", chips: null },

    reisende: {

      erklaerung: "Die Zahl der Reisenden entscheidet, welche Zimmer überhaupt in Frage kommen - und bei Kindern oft auch den Preis.",
      /* Die zweite Fassung war ein Aufforderungssatz ohne Fragezeichen.
         ----------------------------------------------------------------
         Gefunden von der Kernpruefung am 28.09.2026, und der Schaden lag
         nicht im Ton: Der Kern zaehlt ein Thema nur dann als gefragt,
         wenn im Text ein Fragezeichen steht. Ohne eines waere diese Frage
         nie als gestellt gezaehlt worden - also waere auch nie die dritte
         Fassung gekommen und nie die Annahme nach zwei Anlaeufen. Eine
         fehlende Interpunktion haette eine Endlosschleife tragen koennen. */
      // Eine Frage, nicht zwei (03.10.2026): Kinder und Alter fragt der
      // Fahrplan danach ohnehin einzeln
      /* Stehen die Erwachsenen schon fest und fehlen nur die Kinder,
         fragt er nach den Kindern (21.11.2026). Vorher kam "Wie viele seid
         ihr denn insgesamt?", obwohl die Zahl genannt und bestaetigt war. */
      /* Auch wenn nur die Gesamtzahl feststeht ("wir sind zu 5"): dann
         nach Kindern fragen, nicht noch einmal nach der Zahl (21.11.2026). */
      satz: [(p) => ((Number.isFinite(p?.erwachsene) || Number.isFinite(p?.personen)) && p?.kinder == null ? "Reist auch ein Kind mit?" : "Wer reist mit?"),
        (p) => ((Number.isFinite(p?.erwachsene) || Number.isFinite(p?.personen)) && p?.kinder == null ? "Ist ein Kind mit dabei, oder seid ihr nur Erwachsene?" : "Wie viele seid ihr denn insgesamt?")],
      frage: "Mit wem sie reist - in einem Fragesatz. Nicht zwei Fragesaetze daraus machen.",
      chips: (p) => ((Number.isFinite(p?.erwachsene) || Number.isFinite(p?.personen)) && p?.kinder == null ? "Keine Kinder | 1 Kind | 2 Kinder" : "1 | 2 | 3 | 4 | mehr") },

    kinderAlter: {

      erklaerung: "Das Alter entscheidet, ob ein Kind im Zimmer der Eltern mitgerechnet wird und ob es beim Preis zählt.",
      /* Ein Kind ist kein Plural.
         ----------------------------------------------------------------
         Gemeldet am 01.10.2026: "3 Erwachsene und 1 Kind, das merke ich.
         Wie alt sind die Kinder?" Der erste Satz zaehlt richtig, der
         zweite fragt im Plural - und die Person merkt, dass da kein
         Mensch liest. Der Satz haengt jetzt an der Zahl, die der Kern
         ohnehin schon kennt.

         Beide Fassungen stehen in derselben Funktion, weil `nochmal` nur
         einen festen Satz zulaesst und der wieder im Plural staende. Die
         zweite Fassung braucht ein Fragezeichen: Ohne eines zaehlt das
         Thema nicht als gefragt (siehe die Anmerkung bei `reisende`). */
      satz: (p, wk, lauf) => {
        const n = p?.kinder || 0;
        const mal = lauf?.gefragtWie?.kinderAlter || 0;
        const wort = { 3: "drei", 4: "vier", 5: "fünf", 6: "sechs" }[n] || n;
        if (n === 1) return mal >= 1 ? "Und wie alt ist das Kind?" : "Wie alt ist das Kind?";
        if (n === 2) return mal >= 1 ? "Und wie alt sind die beiden?" : "Wie alt sind die beiden Kinder?";
        if (n >= 3) return mal >= 1 ? `Und wie alt sind die ${wort}?` : `Wie alt sind die ${wort} Kinder?`;
        return mal >= 1 ? "Und wie alt sind die Kinder?" : "Wie alt sind die Kinder?";
      },
      frage: "Wie alt die Kinder sind (die Zahl der Kinder ist bekannt, nur das Alter fehlt).", chips: null },

    ziel: {

      erklaerung: "Ich frage, damit ich nicht das ganze Angebot durchgehe: warm heißt Mittelmeer und weiter weg, kalt heißt Berge und Norden.",      satz: ["Soll es eher in eine warme oder eher in eine kalte Gegend gehen, oder hast du schon ein Ziel im Kopf?",
        "Habt ihr schon ein Ziel, oder eher Richtung warm oder kalt?"],
      frage: "Ob es eher warm oder eher kalt werden soll, oder ob sie schon ein Ziel hat. Nichts anpreisen.", chips: "Eher warm | Eher kalt | Ich habe ein Ziel" },

    art: {

      erklaerung: "Im Hotel gibt es Service und Verpflegung, in einer Ferienwohnung mehr Platz und eine Küche. Danach richtet sich, wo ich suche.",      satz: ["Soll es ein Hotel werden, eine Ferienwohnung, oder darf ich dir beides zusammen zeigen?",
        "Hotel oder Ferienwohnung - oder ist dir das offen?"],
      frage: "Ob sie eher ins Hotel oder in eine Ferienwohnung will, oder ob das offen ist (artEgal true - dann sucht der Agent unter beidem zugleich).", chips: "Hotel | Ferienwohnung | Beides zeigen" },

    /* "Soll ich schon mal suchen" beschrieb das Falsche: Der Agent sucht
       an dieser Stelle keine Haeuser aus, er richtet die Liste ein und die
       Person geht selbst hinein. Genau so klingt die Frage jetzt. */
    weiter: {
      // Eine Frage je Satz - die beiden Zweige gehoeren in einen Fragesatz
      satz: ["Soll ich die Filter gleich so setzen, dass du selbst durch die Liste gehst, oder klären wir vorher noch ein paar Eckdaten wie Dauer und Flug?",
        "Willst du selbst in der Liste stöbern, oder besprechen wir vorher noch ein paar Eckdaten?"],
      frage: "Ob du ihr die Filter gleich so setzen sollst, dass sie selbst durch die Liste gehen kann (weiter schauen), oder ob ihr vorher noch ein paar Eckdaten klaert (weiter klaeren).", chips: "Filter setzen, ich schaue | Noch ein paar Eckdaten" },

    dauer: {

      erklaerung: "Die Dauer brauche ich für den Gesamtpreis - der Nachtpreis allein sagt wenig darüber, was am Ende auf der Rechnung steht.",      satz: ["Wie lange soll die Reise werden?", "Habt ihr eine Vorstellung, wie viele Nächte es werden sollen?"],
      frage: "Wie lange, ungefaehr ('eine Woche' = 7 Naechte).", chips: null },

    flug: {

      // Seit dem 03.10.2026 fliegt jede Verbindung taeglich - der Satz
      // ueber Flugtage war damit falsch und ist weg.
      erklaerung: "Wenn ein Flug dazukommt, rechne ich ihn für alle Reisenden in den Preis ein; geflogen wird täglich.",      satz: ["Soll ein Flug dazu, oder nur die Unterkunft?",
        "Bucht ihr den Flug selbst, oder soll ich ihn mitsuchen?"],
      frage: "Ob ein Flug dazu soll oder nur die Unterkunft.", chips: "Mit Flug | Nur die Unterkunft" },

    flugAb: {

      erklaerung: "Ich brauche den Flughafen, weil davon abhängt, welche Verbindungen es gibt und was sie kosten.",
      /* Die Liste kommt aus den Daten, nicht aus diesem Satz.
         ----------------------------------------------------------------
         Hier standen acht Namen fest eingetippt, waehrend der Katalog
         neun Flughaefen kennt - Zuerich fehlte in der Frage, stand aber
         in der Maske. Wer "welche gibt es zur Auswahl" fragte, bekam
         eine Liste, die nicht stimmte. Eine Aufzaehlung, die anderswo
         gepflegt wird, geht irgendwann auseinander; also wird sie
         gerechnet. */
      satz: [(p, wk, lauf) => {
        const h = typeof Flug !== "undefined" ? Flug.flughaefen().map((x) => x.name) : [];
        if (lauf?.flugKorrektur) return "Was stimmt beim Flug nicht? Nenn mir den richtigen Flughafen, oder soll es ohne Flug gehen?";
        if (lauf?.flugNaheOffen) return "Gern - wo wohnst du ungefähr? Dann nehme ich den Flughafen in deiner Nähe.";
        if (!h.length) return "Von welchem Flughafen soll es losgehen?";
        return `Von welchem Flughafen soll es losgehen? ${h.slice(0, -1).join(", ")} oder ${h[h.length - 1]}.`;
      },
        (p, wk, lauf) => (lauf?.flugKorrektur ? "Ab welchem Flughafen soll es gehen - oder ohne Flug?"
          : lauf?.flugNaheOffen ? "In welcher Stadt oder Gegend wohnst du denn?" : "Und ab welchem Flughafen?")],
      frage: (p, wk, lauf) => (lauf?.flugKorrektur ? "Was am Flug nicht stimmt: welcher Flughafen richtig ist, oder ob es ohne Flug sein soll (flug false)."
        : lauf?.flugNaheOffen ? "Wo sie ungefaehr wohnt - sie moechte den Flughafen in ihrer Naehe. Setz keinen Flughafen und nicht flugAbEgal."
          : "Von welchem Flughafen."),
      chips: (p, wk, lauf) => (lauf?.flugKorrektur ? "Ohne Flug" : null) },

    flugKlasse: {
      erklaerung: "Die Klasse macht beim Flugpreis den groessten Unterschied - Premium liegt etwa beim 1,3-fachen, Business beim 1,8-fachen.",
      satz: ["In welcher Klasse wollt ihr fliegen - Economy, Premium Economy oder Business?",
        "Und die Klasse: Economy, Premium oder Business?"],
      frage: "In welcher Klasse geflogen werden soll.", chips: "Economy | Premium Economy | Business" },

    anreise: {

      erklaerung: "Ohne festen Tag lässt sich auf dieser Seite nicht buchen - der Knopf auf der Hausseite bleibt sonst gesperrt.",      satz: (p, wk) => {
        const t = wk.anreiseTage(p);
        if (!t.length) return "An welchem Tag wollt ihr anreisen?";
        return `Im ${t.monat} ist jeder Tag frei und der Preis bleibt gleich. Passt euch der ${t[0]}, der ${t[1]} oder der ${t[2]}?`;
      },
      nochmal: "Welcher Anreisetag soll es sein? Du kannst mir auch einfach ein Datum nennen.",
      frage: "An welchem Tag sie anreisen will.", chips: null },

    beratung: {
      satz: ["Wollen wir noch ein paar Eckdaten besprechen - Preis, Verpflegung, worauf es dir ankommt -, oder soll ich dir mit dem, was ich habe, gleich eine erste Auswahl zeigen?",
        "Sollen wir noch etwas klären, oder zeige ich dir gleich eine Auswahl?"],
      frage: "Ob ihr noch Eckdaten klaert (beratung klaeren) oder ob du gleich eine Auswahl zeigst (beratung auswahl).", chips: "Noch ein paar Eckdaten | Erstmal eine Auswahl" },

    vorgehen: {

      erklaerung: "Die Filter habe ich schon gesetzt, die Liste steht also. Wenn ich für dich raussuche, gehe ich die Häuser einzeln durch, lese die Bewertungen und stelle dir eine kleine Auswahl zusammen. Wenn du selbst schaust, halte ich mich raus und bin da, wenn du etwas wissen willst.",
      /* Drei Fragen in einer waren zwei zu viel.
         ----------------------------------------------------------------
         Bis zum 27.09.2026 stand hier "Soll ich schon mal die Filter
         setzen und du schaust selbst? Oder gehen wir noch ein paar
         Eckdaten durch - drei bis sechs, so viele du moechtest." Das sind
         drei Entscheidungen auf einmal: ob gefiltert wird, wer aussucht,
         und wie viele. Der Nutzer: "Das sind so viele Fragen in einer
         Anfrage."

         Die erste davon ist gar keine. Filter setzen kostet nichts, macht
         nichts kaputt und hilft in beiden Faellen - der Agent tut es
         einfach und sagt es. Die dritte kommt spaeter oder gar nicht;
         ohne Angabe sind es drei, und wer eine Zahl nennt, bekommt sie.
         Bleibt eine Frage: Wer sucht aus?

         Dass der Agent komplett raussuchen kann, steht ausdruecklich da.
         Sonst waere "selbst schauen" keine Wahl, sondern der einzige
         erkennbare Weg - und in der Studie liefe eine Bedingung gegen
         eine Faehigkeit, von der niemand wusste. */
      satz: ["Die Filter stehen jetzt so auf der Seite. Möchtest du selbst durch die Liste gehen? Oder wir klären noch ein paar Eckdaten, dann gehe ich die Häuser einzeln durch und lege dir eine Auswahl vor.",
        "Die Liste ist eingestellt. Schaust du selbst, oder klären wir noch ein paar Punkte und ich suche dir die Häuser raus?"],
      frage: "Die Filter stehen schon - frag NICHT, ob du sie setzen sollst. Es geht nur darum, ob sie selbst durch die Liste geht (vorgehen selbst) oder ob du die Haeuser fuer sie raussuchst (vorgehen top3). Frag nicht nach einer Anzahl; ohne Angabe sind es drei.", chips: "Ich schaue selbst | Such du für mich raus" },

    /* Wie viele Haeuser er zusammenstellen soll.
       ------------------------------------------------------------------
       Stand bis zum 28.09.2026 in der Vorgehensfrage und flog dort
       heraus, weil drei Entscheidungen in einer Frage zu viel waren.
       Seither fragte sie niemand mehr - ohne Angabe waren es stumm drei.
       Jetzt kommt sie als letzte Frage vor der Vorlage, dort wo sie
       hingehoert: Man weiss dann, worum es geht. */
    anzahl: {
      erklaerung: "Je mehr ich raussuche, desto laenger dauert es - ich gehe jedes Haus einzeln durch und lese die Bewertungen.",
      // Ohne den Hinweis "Drei reichen meistens": den schrieb das Modell
      // ohnehin davor, und er stand am 03.10.2026 zweimal in einer Nachricht
      satz: ["Wie viele Häuser soll ich dir zusammenstellen?",
        "Und wie viele Häuser soll ich dir vorlegen?"],
      frage: "Wie viele Haeuser sie vorgelegt haben will (2 bis 6). Ohne klare Zahl nimmst du drei.", chips: "Drei | Vier | Sechs" },

    preis: {

      erklaerung: "Eine Grenze hilft mir beim Aussortieren. Wenn du offen bist, ist das auch eine Antwort - dann zeige ich die ganze Spanne.",
      /* Die Grenze gilt fuer die ganze Reise, und das muss dastehen.
         ----------------------------------------------------------------
         Der Nutzer am 02.10.2026 nannte 5.000 Euro Gesamtbudget, und kein
         Vorschlag lag darunter - der Flug zaehlte nicht mit. Seit v=366
         rechnet der Kern richtig; hier steht jetzt auch im Satz, was in
         der Grenze steckt, damit die Zahl von vornherein die richtige
         Bedeutung hat. */
      satz: (p) => {
        const v = { fruehstueck: "Frühstück", halb: "Halbpension", voll: "Vollpension", ai: "All Inclusive" }[p?.verpflegung];
        // Einzeln mit Artikel ("der Flug"), zu zweit ohne - sonst stuende
        // da "Da sind der Flug und Halbpension drin".
        let zusatz = "";
        /* Seit dem 22.11.2026 (Variante A) gilt die Grenze nur fuer die
           Unterkunft - der Flug kommt in der Kasse dazu, und das sagt der
           Satz, damit niemand den Flug mit einrechnet. */
        if (p?.flug && v) zusatz = ` Gemeint ist die Unterkunft mit ${v}; den Flug schauen wir uns danach extra an.`;
        else if (p?.flug) zusatz = " Gemeint ist die Unterkunft; den Flug schauen wir uns danach extra an.";
        else if (v) zusatz = ` Da ist ${v} schon mit drin.`;
        return `Hast du beim Preis eine feste Grenze, oder bist du da offen?${zusatz}`;
      },
      nochmal: "Gibt es eine Obergrenze, die ich einhalten soll?",
      frage: "Ob sie beim Preis eine feste Grenze hat (gesamt fuer die Reise, oder pro Nacht, wenn sie das sagt) oder offen ist. Offen heisst preisEgal true. Eine Zahl ohne Zusatz ist das Gesamtbudget.", chips: "Feste Grenze | Offen" },

    verpflegung: {

      erklaerung: "Die Verpflegung macht beim Gesamtpreis oft den größten Unterschied, deshalb frage ich früh danach.",      satz: (p, wk, lauf) => {
        const z = lauf?.verpflegungsLage;
        const a = z?.allInclusiveAufpreisProNachtUndZimmer;
        const auf = a > 0 ? ` All Inclusive kostet im Schnitt ${a} € pro Nacht und Zimmer mehr.` : "";
        return `Welche Verpflegung soll es sein - All Inclusive, Halbpension, nur Frühstück, oder ist dir das egal?${auf}`;
      },
      nochmal: "Und bei der Verpflegung: All Inclusive, Halbpension, Frühstück oder egal?",
      frage: "Welche Verpflegung. 'Egal' heisst verpflegungEgal true.", chips: "All Inclusive | Halbpension | Nur Frühstück | Egal" },

    /* Die harte Frage: was MUSS das Haus haben (19.11.2026)
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Das mit Hollywood-Schaukel und so, davor soll
       auf jeden Fall immer schon mal der Agent neu arbeiten und sagen:
       Okay, es sind jetzt noch 30 Hotels zur Verfuegung, hast du jetzt
       noch irgendwelche expliziten Wuensche, wie zum Beispiel einen
       Pool?"

       Deshalb steht die Trefferzahl im Satz. Sie kommt aus
       `lauf.letzteTreffer`, also aus der Suche, die der Fahrplan
       unmittelbar davor erzwungen hat - nicht aus einer Schaetzung. Ohne
       Zahl waere es wieder eine offene Frage ohne sichtbare Folge; mit
       ihr sieht die Person, worauf sie sich einlaesst. */
    ausstattung: {
      erklaerung: "Das ist eine Bedingung: Häuser ohne das fallen raus. Was dir nur wichtig ist, ohne Bedingung zu sein, kommt gleich noch dran.",
      satz: (p, wk, lauf) => {
        const n = (lauf?.letzteTreffer || []).length;
        const art = n ? wk.artZahl(n, p) : null;
        const vorn = art ? `Es sind jetzt noch ${art}. ` : "";
        const schon = (p.ausstattung || []).length
          ? ` Notiert habe ich schon ${wk.aufzaehlenAusstattung(p)}.`
          : "";
        const beispiel = p.kinder > 0 ? "zum Beispiel ein Kinderclub" : "zum Beispiel ein Pool";
        return `${vorn}Gibt es etwas, das die Unterkunft haben MUSS - ${beispiel}?${schon} Häuser ohne das fallen raus.`;
      },
      frage: "Ob es eine harte Bedingung an die Ausstattung gibt (ausstattung), oder keine (ausstattungEgal true). Das ist KEIN Schwerpunkt fuer die Bewertungen - danach fragst du spaeter.",
      chips: (p) => {
        const schon = new Set(p.ausstattung || []);
        const VORRAT = p.kinder > 0
          ? ["kidsClub", "pool", "familyFriendly"]
          : ["pool", "spa", "seaView"];
        const frei = VORRAT.filter((x) => !schon.has(x))
          .map((x) => (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[x]) || x).slice(0, 2);
        return ["Nein, nichts davon", ...frei].join(" | ");
      } },

    /* Die weiche Frage: worauf in den Bewertungen achten (19.11.2026)
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Zusaetzlich kann ich auch noch bei der Analyse
       der Bewertung auf besondere Aspekte achten, wie zum Beispiel
       Sauberkeit, Ruhe oder Essen. Gibt es da welche, auf die ich achten
       soll? Dass das irgendwie so im letzten Schritt kommt, also dass
       quasi dieses Filtern da rausfaellt."

       Sie steht deshalb als letztes Thema, direkt vor dem Haltepunkt zur
       Anzahl. Und der Satz sagt ausdruecklich, dass sie nichts
       ausschliesst - das war vorher nicht klar, und bei einem Teil der
       Kriterien stimmte es auch nicht.

       Drei Runden wie seit dem 03.11.2026, aber `wunschRunde` zaehlt
       mit, was die Person von sich aus genannt hat: Wer "Ruhe und gutes
       Essen" schon im ersten Satz sagt, bekommt nicht noch die offene
       Frage nach demselben. */
    gewichtung: {
      erklaerung: "Das schließt keine Häuser aus. Es entscheidet, worauf ich in den Gästebewertungen achte und damit die Reihenfolge.",
      satz: (p, wk, lauf) => {
        const runde = Werkzeugkasten.wunschRunde(p, lauf);
        const schon = (p.kriterien || [])
          .map((k) => (typeof Politik !== "undefined" ? Politik.kriterium(k.id)?.label : null))
          .filter(Boolean);
        /* Keine Kleinschreibung: Im Lauf vom 19.11.2026 stand "neben
           ruhe und essen" im Chat. Es sind Substantive, und der
           Kleinbuchstabe liest sich wie ein Tippfehler des Agenten. */
        const liste = typeof Politik !== "undefined" ? Politik.aufzaehlen(schon) : schon.join(", ");
        const dazu = schon.length ? ` neben ${liste}` : "";
        if (runde >= 2) return `Fällt dir noch etwas ein${dazu}, oder soll ich mit der Suche weitermachen?`;
        if (runde === 1) return `Fällt dir${dazu} noch etwas ein?`;
        return "Zuletzt noch: Bei der Analyse der Bewertungen kann ich auf bestimmte Aspekte besonders achten - Sauberkeit, Ruhe oder das Essen zum Beispiel. Das schließt keine Häuser aus, es entscheidet die Reihenfolge. Gibt es da welche?";
      },
      frage: (p, wk, lauf) => (wk.wunschRunde(p, lauf) >= 1
        ? "Ob ihr noch etwas einfaellt, worauf du in den Bewertungen achten sollst (wuensche). Stell GENAU diese Frage und spring nicht zum naechsten Thema."
        : "Worauf du in den Bewertungen achten sollst (wuensche) - offen gefragt, hoechstens drei Beispiele: Essen, Ruhe, Sauberkeit. Keine Ausstattung als Beispiel. Sag dazu, dass es nichts ausschliesst."),
      /* Keine Schnipsel fuer das, was schon dasteht (17.11.2026): Ben
         hatte "Sauberkeit" genannt, und im naechsten Zug bot der Agent
         "Sauberkeit" wieder an. Die Liste war fest, unabhaengig vom
         Stand - und der Satz darueber zaehlte gleichzeitig auf, was
         schon gemerkt ist. */
      chips: (p, wk, lauf) => {
        const schon = new Set((p.kriterien || []).map((k) => k.id));
        const VORRAT = ["sauberkeit", "essen", "lage", "ruhe", "service", "preis"];
        const LABEL = { sauberkeit: "Sauberkeit", essen: "Essen", lage: "Lage",
          ruhe: "Ruhe", service: "Service", preis: "Preis" };
        const frei = VORRAT.filter((x) => !schon.has(x)).slice(0, 3).map((x) => LABEL[x]);
        const erste = Werkzeugkasten.wunschRunde(p, lauf) < 1;
        if (erste) return frei.length ? frei.join(" | ") : null;
        return ["Nein, das war's", ...frei].join(" | ");
      } },
  },

  // Die Ausstattung im Stand als Satzstueck ("einen Pool und einen Kinderclub")
  aufzaehlenAusstattung(p) {
    const namen = (p.ausstattung || [])
      .map((a) => (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[a]) || a).filter(Boolean);
    if (!namen.length) return "";
    return typeof Politik !== "undefined" ? Politik.aufzaehlen(namen) : namen.join(", ");
  },


  /* Wie der Kern ein neu aufgenommenes Feld ausspricht.
     ------------------------------------------------------------------
     Gebraucht fuer den Fall, den der Nutzer am 24.09.2026 gemeldet hat:
     Mitten in einer Frage wirft die Person etwas ein ("uebrigens mir ist
     Essen sehr wichtig"), der Agent nimmt es auf - und sagt kein Wort
     dazu. Wenn das Modell die Aufnahme vergisst, setzt der Kern sie
     davor. thema: zu welchem Thema das Feld gehoert; eine Antwort auf die
     gestellte Frage braucht keine eigene Bestaetigung. */
  FELDWORT: {
    wuensche: { thema: "gewichtung", wort: (p) => (p.kriterien || []).map((k) => (typeof Politik !== "undefined" ? Politik.kriterium(k.id)?.label : null)).filter(Boolean).slice(-2).join(" und ") },
    budgetGesamt: { thema: "preis", wort: (p) => `höchstens ${p.budgetGesamt} € ${p.flug ? "für die Unterkunft" : "insgesamt"}` },
    maxPreis: { thema: "preis", wort: (p) => (p.preisProPerson
      ? `${p.preisProPerson} € pro Person, also höchstens ${p.maxPreis} € pro Nacht für euch alle`
      : `höchstens ${p.maxPreis} € pro Nacht${((p.erwachsene || 0) + (p.kinder || 0)) > 1 ? " für euch alle" : ""}`) },
    verpflegung: { thema: "verpflegung", wort: (p) => (typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[p.verpflegung] : p.verpflegung) },
    // "Haustiere erlaubt merke ich mir" - die Ausstattung, die die Person verlangt hat
    ausstattung: { thema: "ausstattung", wort: (p) => (p.ausstattung || []).map((a) => (typeof AMENITY_LABELS !== "undefined" ? AMENITY_LABELS[a] : a)).filter(Boolean).slice(-2).join(" und ") },
    maxStrand: { thema: "ausstattung", wort: (p) => `höchstens ${p.maxStrand < 1 ? `${Math.round(p.maxStrand * 1000)} Meter` : `${p.maxStrand} km`} zum Strand` },
    mindestbewertung: { thema: "ausstattung", wort: (p) => `mindestens ${String(p.mindestbewertung).replace(".", ",")} als Note` },
    naechte: { thema: "dauer", wort: (p) => `${p.naechte} Nächte` },
    // Dieselbe Falle wie in lageSatz: "Mai" hat drei Buchstaben
    monat: { thema: "zeit", wort: (p) => (typeof MONATSNAMEN !== "undefined" && p.monat ? MONATSNAMEN[p.monat - 1] : null) },
    anreise: { thema: "anreise", wort: (p) => { const d = new Date(p.anreise); return Number.isNaN(d.getTime()) ? null : `Anreise am ${d.getDate()}.`; } },
  },

  /* Der Satz, mit dem der Kern eine vergessene Aufnahme nachtraegt.
     Null, wenn nichts nachzutragen ist. */
  aufnahmeSatz(kern, schonGesagt) {
    const felder = kern.lauf.zuletztGemerkt || [];
    const p = kern.lauf.profil || {};
    const gefragt = kern.lauf.gefragt || null;
    const teile = [];
    for (const f of [...new Set(felder)]) {
      const e = this.FELDWORT[f];
      if (!e) continue;
      // Hat der Kern den Wert in diesem Zug schon mit Zahl gesagt ("Mit
      // 1.200 EUR fuer die Unterkunft bleiben ..."), wird er nicht noch
      // einmal quittiert (22.11.2026)
      if ((kern.lauf.abgeleitet || []).some((x) => x.feld === f)) continue;
      // Eine Antwort auf die gestellte Frage braucht keine Bestaetigung -
      // die steht in der Leiste, und "Oktober ist notiert" nervt
      if (e.thema && e.thema === gefragt) continue;
      // Ein Feld ohne Wert wird nicht quittiert. Gemeldet am 04.10.2026:
      // "hoechstens undefined € insgesamt merke ich mir"
      if (p[f] == null && f !== "wuensche") continue;
      const wort = e.wort(p);
      if (!wort || /undefined|NaN|null/.test(wort)) continue;
      // Das Modell hat es schon gesagt
      if (schonGesagt && new RegExp(wort.split(" ").filter((w) => w.length > 3)[0] || wort, "i").test(schonGesagt)) continue;
      teile.push(wort);
    }
    if (!teile.length) return null;
    return `${teile.slice(0, 2).join(", ")} merke ich mir.`.replace(/^./, (c) => c.toUpperCase());
  },

  /* Der guenstigste Abflughafen fuer die Ziele, die gerade in Frage
     kommen. Gebraucht, wenn die Person sich nicht festlegt ("Hamburg
     oder Koeln, je nachdem was billiger ist"): Das Verstehen kommt vom
     Modell (flugAbEgal), die Entscheidung trifft der Kern anhand der
     echten Flugpreise. */
  /* ==================================================================
     Abgeleitete Entscheidungen
     ------------------------------------------------------------------
     Wunsch des Nutzers vom 27.09.2026: "Wenn eine Transferleistung des
     Bots notwendig ist - nimm den billigsten Flughafen, nimm den Monat
     mit den meisten Angeboten - dann ist meistens auch eine Erklaerung
     notwendig. Warum wird jetzt Duesseldorf ausgewaehlt?"

     Genau das ist der Unterschied zwischen einem Agenten und einem
     Formular mit Standardwerten. Ein Formular setzt still etwas ein;
     ein Agent entscheidet und sagt, woran er sich dabei gehalten hat.
     Ohne den Grund kann die Person nicht widersprechen - sie weiss ja
     nicht, worauf sie antworten wuerde.

     Der Satz wird an Ort und Stelle gesagt, vom Kern selbst - wie die
     Lage nach der Suche. Zwei Gruende: Er steht dann da, auch wenn das
     Modell ihn vergisst, und er steht an der richtigen Stelle. Ein
     Durchreichen ans Modell oder an die naechste Frage haette ihn hinter
     alles geschoben, was in diesem Zug sonst noch passiert - "ich nehme
     Juni" nach "im Juli stehen 184 Hotels" liest sich wie ein Fehler.
     ================================================================== */
  /* Getraenke gewuenscht, aber keine All Inclusive (03.10.2026).
     Gemeldet: "Alkohol und Entspannung ist wichtig" bei Halbpension -
     kein Wort dazu, dass Getraenke nur bei All Inclusive dabei sind. */
  /* Mehrere Monate merken und den Vergleich ansetzen - eine Stelle fuer
     Modell und Kern-Leser. Der Vergleich ist danach Sache des Kerns: Er
     stellt die Liste auf jeden Monat, sagt an, was er tut, und setzt den
     Monat mit Grund. Ein Anreisetag der Person legt den Monat fest -
     dann wird nicht verglichen. */
  /* Eine Annahme wieder einkassieren, bevor sie gesagt wurde.
     ------------------------------------------------------------------
     Annahmen des Fahrplans warten in `lauf.annahmeOffen`, bis eine
     Nachricht zusammengesetzt wird. Stellt sich im selben Zug heraus,
     dass es einen besseren Weg gibt - einen sichtbaren Vergleich statt
     einer stillen Rechnung -, muss die Annahme verschwinden koennen.
     Sonst stehen beide im Chat und widersprechen sich.

     Was im Stand steht, bleibt stehen: Der Wert ist als vorlaeufiger
     brauchbar, und wer ihn loescht, nimmt dem naechsten Schritt die
     Grundlage. Zurueckgenommen wird nur das Wort darueber. */
  annahmeZuruecknehmen(kern, thema) {
    const l = kern?.lauf;
    if (!l) return false;
    const hatte = !!(l.uebersprungen || {})[thema]
      || (l.annahmeOffen || []).some((x) => x.thema === thema);
    if (l.annahmeOffen) l.annahmeOffen = l.annahmeOffen.filter((x) => x.thema !== thema);
    if (l.uebersprungen) delete l.uebersprungen[thema];
    if (l.uebersprungenNotiert) delete l.uebersprungenNotiert[thema];
    return hatte;
  },

  monateAnsetzen(kern, p, monate, quelle = "kern") {
    const liste = [...new Set(monate)].sort((a, b) => a - b).slice(0, 4);
    if (liste.length < 2) return false;
    if (p.vonPerson?.anreise && p.anreise) return false;
    p.monate = liste;
    delete p.monatAusVergleich;
    (p.vonPerson ||= {}).monate = true;
    if (p.vonPerson) delete p.vonPerson.monat;
    if (!p.monat || !liste.includes(p.monat)) p.monat = liste[0];
    (kern.lauf.besprochen ||= {}).zeit = true;
    kern.lauf.monatsvergleich = { monate: liste, entscheiden: false };   // die Person waehlt (26.11.2026)
    kern.notieren("monate_genannt", { monate: liste, quelle });
    // Gesagt wird es vom Kern, damit es immer dasteht und stimmt
    if (typeof MONATSNAMEN !== "undefined") {
      const namen = liste.map((m) => MONATSNAMEN[m - 1]);
      const text = namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen.at(-1)}` : namen[0];
      this.ableiten(kern, "monat", `${text} merke ich mir. Ich vergleiche die Monate, sobald ich suche, und nehme den, in dem mehr für euch passt.`);
    }
    kern.standAnzeigen?.();
    return true;
  },

  /* Eine Zusammenfassung je Haus, fuer alle Haeuser der Auswahl gleich
     gebaut: Gesamtnote, zwei Staerken und eine Schwaeche aus den
     (angeglichenen) Teilnoten der Kernthemen, die Wuensche der Person,
     eine lobende und eine kritische Stimme. Damit es nicht dreimal
     gleich klingt, wechselt die Satzform mit dem Platz in der Auswahl -
     Inhalt und Reihenfolge bleiben. */
  KERNTHEMEN: ["lage", "sauberkeit", "service", "essen", "ausstattung", "preis", "ruhe"],

  BEWERTUNGEN_GELESEN: 100,
  /* Eine allgemeine Vergleichsfrage ("worin unterscheiden sie sich?").
     Ob es ueberhaupt um die Haeuser geht, hat das Modell entschieden - es
     hat haus_details gerufen. */
  VERGLEICH_FRAGE: /unterscheid|unterschied|vergleich|gegen(ü|ue)ber|vor-? ?und ?nachteil|was ist (da )?anders|schneidet .{0,30}\bab\b|besser als|schlechter als/i,
  /* Haeuser, die die Person beim Namen nennt (26.11.2026): Verglichen wird
     nicht nur die Auswahl. "Hotel" am Anfang darf fehlen ("Migjorn Beach"). */
  hausNamenIm(text) {
    const t = ` ${String(text || "").toLowerCase()} `;
    const alle = [...(typeof HOTELS !== "undefined" ? HOTELS : []), ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])];
    const treffer = [];
    for (const h of alle) {
      const n = String(h.name || "").toLowerCase();
      const kurz = n.replace(/^(hotel|finca|villa|casa|apartment|aparthotel|ferienwohnung|fewo|haus|pension)\s+/, "");
      const stelle = [n, kurz].filter((x) => x.length >= 6).map((x) => t.indexOf(x)).filter((i) => i >= 0);
      if (stelle.length) treffer.push({ id: h.id, i: Math.min(...stelle), laenge: n.length });
    }
    // Laengster Name zuerst, damit "Sa Talaia" nicht auch "Talaia Mar" findet; Reihenfolge wie im Satz
    const raus = [];
    for (const x of treffer.sort((a, b) => b.laenge - a.laenge)) if (!raus.some((y) => Math.abs(y.i - x.i) < 3)) raus.push(x);
    return raus.sort((a, b) => a.i - b.i).map((x) => x.id);
  },
  VERGLEICH_PUNKT: /strand|meer|preis|kost|teuer|g(ü|ue)nstig|billig|essen|verpfleg|zimmer|pool|spa|wellness|sauna|whirlpool|park|lage|zentrum|flughafen|bewert|note|sauber|ruh|service|hund/i,
  // Was auf der Seite umrandet wird - nur Gefragtes, sonst das Uebliche
  /* "Dann seid ihr also drei Erwachsene und ein Kind von 17 Jahren. Dann
     rechne ich mit 3 Erwachsenen und 1 Kind (17 Jahre)." - einmal reicht
     (25.11.2026). Nur, wenn das Modell dieselben Zahlen schon nennt. */
  reisendeSchonGesagt(satz, text) {
    const m = String(satz).match(/^Dann rechne ich mit (\d+) Erwachsene[mn] und (\d+) Kind/);
    if (!m) return false;
    const WORT = ["null", "ein(e[mnrs]?)?", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht"];
    const nennt = (n, was) => new RegExp(`(?<![a-zäöüß0-9])(${n}|${WORT[+n] || n})\\s+${was}`, "i").test(String(text || ""));
    return nennt(m[1], "erwachsen") && nennt(m[2], "kind");
  },

  nachsehPunkte(text, p) {
    const t = String(text || "").toLowerCase();
    const wort = { strand: /strand|meer/, zentrum: /zentrum|lage|stadt|ortskern/, flughafen: /flughafen/, preis: /preis|kost|teuer|g(ü|ue)nstig|billig|euro|€/,
      verpflegung: /verpfleg|fr(ü|ue)hst|halbpension|all.?in|mahlzeit/, zimmer: /zimmer|bett/, note: /note|bewert|gut bewertet/ };
    const raus = Object.keys(wort).filter((k) => wort[k].test(t));
    const merkmale = (typeof AMENITY_LABELS !== "undefined" ? Object.keys(AMENITY_LABELS) : [])
      .filter((m) => { const l = AMENITY_LABELS[m].toLowerCase().split(/[ &]+/)[0]; return l.length > 2 && t.includes(l); });
    const aspekte = (typeof ASPEKT_LABELS !== "undefined" ? Object.entries(ASPEKT_LABELS) : [])
      .filter(([, l]) => t.includes(String(l).toLowerCase().split(/[ &]+/)[0])).map(([id]) => id);
    if (raus.length || merkmale.length || aspekte.length) return { fakten: raus, merkmale, aspekte };
    const kr = (p.kriterien || []).map((k) => (typeof Politik !== "undefined" ? Politik.kriterium(k.id) : null)).filter(Boolean);
    return { fakten: ["note", "strand", "zentrum", "preis"], merkmale: [...(p.ausstattung || []), ...kr.map((k) => k.merkmal).filter(Boolean)],
      aspekte: kr.map((k) => k.aspekt).filter(Boolean).slice(0, 3) };
  },

  async nachsehen(id, kern, stufe) {
    const l = kern.lauf;
    if (typeof Werkzeuge === "undefined" || typeof Werkzeuge.hausNachsehen !== "function") return null;
    const vorlage = l.letzteVorlage || [];
    const zug = l.zugSeit || 0;
    const frage = String([...(l.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    if (stufe === 1) {
      const genannt = this.hausNamenIm(frage);
      const hierId = Werkzeuge.seite() === "stay" ? new URLSearchParams(location.search).get("id") : null;
      if (!vorlage.includes(id) && l.gewaehlt !== id && !genannt.includes(id) && hierId !== id) return null;   // nur Haeuser, um die es gerade geht
      if (!kern.darf("suchen") || STELLSCHRAUBEN.nachsehen === false || Zeiger.abbruch) return null;
      if (l.nachgesehen?.zug === zug && l.nachgesehen.ids.includes(id)) return null;   // in diesem Zug schon da gewesen
      if ((typeof Fluege !== "undefined" && Fluege.offen)) {
        return { ohneSeite: "Du hast gerade NICHT auf der Seite nachgesehen (das Flugfenster ist offen). Sag in einem Halbsatz, dass das aus deinem Rundgang stammt." };
      }
      /* Welche Haeuser verglichen werden: zwei genannte; ein genanntes mit dem,
         auf dessen Seite sie steht oder das sie gewaehlt hat; sonst die Auswahl
         in Kartenreihenfolge. */
      const fragtVergleich = this.VERGLEICH_FRAGE.test(frage);
      const bezug = [hierId, l.gewaehlt, id].find((x) => x && x !== genannt[0] && getItemById(x));
      const karten = (l.kartenReihenfolge || []).filter((x) => vorlage.includes(x));
      let ids = [id];
      if (fragtVergleich && genannt.length >= 2) ids = genannt.slice(0, 6);
      else if (fragtVergleich && genannt.length === 1 && bezug) ids = [bezug, genannt[0]];
      else if (fragtVergleich && vorlage.includes(id) && vorlage.length > 1) ids = karten.length === vorlage.length ? karten : vorlage.slice();
      const vergleich = ids.length > 1;
      l.nachsehen = { zug, ids, i: 0, vergleich, punkte: this.nachsehPunkte(vergleich && !this.VERGLEICH_PUNKT.test(frage) ? "" : frage, l.profil || {}) };
      if (vergleich && l.rahmen && l.rahmen.bleibt === "hingehen") l.rahmen.bleibt = null;   // "zeig mir die Unterschiede"
      kern.notieren("nachsehen_start", { ids, vergleich, von: Werkzeuge.seite() });
      if (vergleich) kern.sagen(`Ich sehe mir dafür ${ids.length === 2 ? "beide" : `alle ${ids.length}`} noch einmal an.`);
    }
    const r = l.nachsehen;
    if (!r) return null;
    const hier = () => Werkzeuge.seite() === "stay" && new URLSearchParams(location.search).get("id") === r.ids[r.i];
    const hin = () => {
      kern.sperreAn();
      if (l.ausstehend) l.ausstehend.stufe = 2;
      kern.sichern();
      location.href = kern.linkZu(r.ids[r.i], getItemById(r.ids[r.i])?.name || "").href;
      return { navigiert: true, stufe: 2 };
    };
    const ende = () => { l.nachsehen = null; kern.sperreAus(); };
    if (Zeiger.abbruch) { ende(); return { fertig: { ergebnis: { angehalten: true, hinweis: "Die Person hat dich angehalten. Schreib nichts dazu - der Kern hat sich schon gemeldet." } } }; }
    if (!hier()) {
      if (stufe !== 1 && r.hingeklickt === r.ids[r.i]) { ende(); return null; }   // Seite kam nicht: aus dem Katalog antworten
      r.hingeklickt = r.ids[r.i];
      return hin();
    }
    kern.sperreAn();
    const e = await Werkzeuge.hausNachsehen(r.ids[r.i], r.punkte);
    if (e.text) kern.logZeile(e.text, "ergebnis");
    (l.gelesen ||= {})[r.ids[r.i]] = "hausseite";
    r.i += 1;
    if (r.i < r.ids.length && !Zeiger.abbruch) { r.hingeklickt = r.ids[r.i]; return hin(); }
    const ids = r.ids, allgemein = r.vergleich && !this.VERGLEICH_PUNKT.test(frage);
    l.nachgesehen = { zug, ids };
    ende();
    if (Zeiger.abbruch) return { fertig: { ergebnis: { angehalten: true, hinweis: "Die Person hat dich angehalten. Schreib nichts dazu." } } };
    kern.notieren("nachsehen_fertig", { ids, vergleich: r.vergleich, allgemein });
    if (!allgemein) return null;                                  // gezielte Frage: das Modell antwortet mit den Angaben
    const satz = this.vergleichsText(ids, l.profil || {}, kern);
    if (!satz) return null;
    kern.sagen(satz);
    kern.gespraechPush({ role: "assistant", content: satz });
    l.chips = []; AgentPanel.setSuggestions([]);
    l.kernWartet = true;
    return { fertig: { ergebnis: { gesagt: true, hinweis: "Der Vergleich steht schon im Chat, fuer alle Haeuser nach demselben Schema. Ruf KEIN Werkzeug und schreib nichts dazu." },
      log: `${ids.length} Häuser verglichen` } };
  },

  /* Der Vergleich nach festem Schema: dieselben Punkte fuer alle Haeuser,
     kein Sieger. Der Flug steht nicht drin - er ist fuer alle gleich. */
  vergleichsText(ids, p, kern = null) {
    const haeuser = ids.map((id) => (typeof getItemById === "function" ? getItemById(id) : null)).filter(Boolean);
    if (haeuser.length < 2) return null;
    const zeilen = [];
    const zeile = (label, wert) => {
      const w = haeuser.map(wert);
      if (w.some((x) => x == null || x === "")) return;
      zeilen.push(w.every((x) => x === w[0]) ? `${label}: bei ${haeuser.length === 2 ? "beiden" : "allen"} ${w[0]}`
        : `${label}: ${haeuser.map((h, i) => `${w[i]} (${h.name})`).join(", ")}`);
    };
    const km = (x) => (x == null ? null : x === 0 ? "direkt dort" : x < 1 ? `${Math.round(x * 1000)} m` : `${String(x).replace(".", ",")} km`);
    zeile("Art", (h) => (typeof CATEGORY_LABELS !== "undefined" && CATEGORY_LABELS[h.category]) || null);
    zeile("Strand", (h) => km(h.distanceToBeach));
    zeile("Zentrum", (h) => km(h.distanceToCenter));
    const board = p.verpflegung && typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[p.verpflegung] : null;
    if (p.naechte && kern?.kartenGesamt) zeile(`Preis für ${p.naechte} Nächte${board ? ` mit ${board}` : ""}`, (h) => { const g = kern.kartenGesamt(h, p); return Number.isFinite(g) ? Politik.euro(Math.round(g)) : null; });
    zeile("Gästenote", (h) => (h.rating ? `${h.rating.toFixed(1).replace(".", ",")} von 5` : null));
    const kr = (p.kriterien || []).map((k) => Politik.kriterium(k.id)).filter(Boolean);
    const merkmale = [...new Set([...(p.ausstattung || []), ...kr.map((k) => k.merkmal).filter(Boolean)])];
    for (const m of merkmale) {
      const l = (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[m]) || m;
      const hat = haeuser.filter((h) => (h.amenities || []).includes(m));
      zeilen.push(`${l}: ${hat.length === haeuser.length ? `haben ${haeuser.length === 2 ? "beide" : "alle"}` : hat.length ? `nur ${hat.map((h) => h.name).join(" und ")}` : "hat keins davon"}`);
    }
    const aspekte = kr.map((k) => k.aspekt).filter(Boolean);
    for (const id of [...new Set(aspekte.length ? aspekte : ["essen", "lage", "service"])].slice(0, 4)) {
      const b = haeuser.map((h) => (typeof aspektbilanz === "function" ? (aspektbilanz(h) || []).find((x) => x.id === id) : null));
      if (b.some((x) => !x)) continue;
      zeile(b[0].label, (h) => Politik.teilnoteText(b[haeuser.indexOf(h)].anteilPositiv));
    }
    // Was nur eines hat, hoechstens drei je Haus
    const nur = haeuser.map((h) => (h.amenities || []).filter((m) => !merkmale.includes(m) && typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[m]
      && haeuser.every((x) => x === h || !(x.amenities || []).includes(m))).slice(0, 3).map((m) => AMENITY_LABELS[m]));
    haeuser.forEach((h, i) => { if (nur[i].length) zeilen.push(`Nur ${h.name}: ${nur[i].join(", ")}`); });
    return `Das sind die Unterschiede:\n${zeilen.map((x) => `- ${x}`).join("\n")}\nWas davon ist dir am wichtigsten?`;
  },

  hausSchema(item, p, platz = 0) {
    if (!item || typeof aspektbilanz !== "function" || typeof Politik === "undefined") return null;
    const bilanz = aspektbilanz(item) || [];
    /* Dieselben Themen fuer alle Haeuser der Auswahl: Die Reihenfolge
       kommt aus dem Schnitt des Sets (data/teilnoten.js), nicht aus dem
       einzelnen Haus - sonst nennt das eine Lage, das andere Service,
       nur weil eine Teilnote ein Zehntel hoeher liegt. */
    const set = typeof Teilnoten !== "undefined" ? Teilnoten.laden?.() : null;
    const imSet = set?.ziel && set.ziel[item.id] ? set : null;
    const rang = (id) => {
      if (!imSet) return null;
      const werte = Object.values(imSet.ziel).map((z) => z[id]).filter((x) => x != null);
      return werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null;
    };
    const kern = bilanz.filter((b) => this.KERNTHEMEN.includes(b.id))
      .sort((a, b) => ((rang(b.id) ?? b.anteilPositiv * 10) - (rang(a.id) ?? a.anteilPositiv * 10)) || a.id.localeCompare(b.id));
    if (kern.length < 3) return null;
    const t = (b) => `${b.label} (${Politik.teilnoteText(b.anteilPositiv)})`;
    const [s1, s2] = kern;
    const schwach = kern[kern.length - 1];
    const note = `${String(item.rating.toFixed(1)).replace(".", ",")} von 5 bei ${(item.reviewCount || 0).toLocaleString("de-DE")} Bewertungen`;
    const wunschIds = (p.kriterien || []).map((k) => Politik.kriterium(k.id)?.aspekt).filter(Boolean);
    const wunsch = bilanz.filter((b) => wunschIds.includes(b.id) && ![s1.id, s2.id, schwach.id].includes(b.id)).slice(0, 2);
    // Ein Satz je Stimme: der lobende Satz aus einer Lob-, der kritische
    // aus einer Kritik-Bewertung (sonst stand "Wir waren mit zwei Kindern
    // da" als Kritik da)
    const NEG = /\b(nicht|leider|kein|keine|zu klein|zu wenig|laut|warten|teuer|fehlt|kaum|schwach|hellh(ö|oe)rig|extra|eng|kalt|schmutzig)\b/i;
    const satzAus = (r, negativ) => {
      const saetze = Werkzeugkasten.saetze(String(r?.text || "")).filter((x) => x.length > 25);
      const e = negativ ? saetze.find((x) => NEG.test(x)) : saetze.find((x) => !NEG.test(x));
      if (!e) return null;
      return e.length > 110 ? `${e.slice(0, 107).trim()}…` : e;
    };
    // Zitate nur aus den 100, die er auf der Seite gelesen hat (C13, 21.11.2026; vorher 120)
    const roh = typeof bewertungenFuer === "function" ? bewertungenFuer(item, 0, Math.min(item.reviewCount || 0, this.BEWERTUNGEN_GELESEN)) : [];
    let lobSatz = null, kritikSatz = null;
    if (typeof stimmeEinordnen === "function") {
      /* Die Richtung aus den Satzlisten, nicht geraten (21.11.2026).
         ----------------------------------------------------------------
         Ben am 21.11.2026: "Unsere Kinder waren morgens als Erste im
         Wasser und mittags kaum herauszubekommen" stand als Kritik da,
         "Zwei Familien, fuenf Kinder, das ist fuer jedes Haus eine
         Belastungsprobe" als Lob, und einem Paar ohne Hund wurde
         "Mit Hund durften wir nicht in den Fruehstuecksraum" gezeigt.
         Jetzt: Lob nur aus Loblisten, Kritik nur aus Kritiklisten
         (stimmeEinordnen), Kinder- und Hundesaetze nur, wenn Kinder bzw.
         ein Hund mitreisen. Vorrang haben die Aspekte, die die Person
         genannt hat, danach die Stärken bzw. die Schwaeche, die der Satz
         davor nennt. Fuer alle Haeuser der Auswahl dieselbe Regel. */
      const mitKindern = (p.kinder || 0) > 0;
      const mitHund = (p.ausstattung || []).includes("petsAllowed");
      const stimmen = (wertung) => roh.flatMap((r) => Werkzeugkasten.saetze(String(r?.text || "")))
        .map((x) => ({ x: x.trim(), e: stimmeEinordnen(x) }))
        .filter((o) => o.e && o.e.wertung === wertung && o.x.length > 25
          && (!o.e.familie || mitKindern) && (!o.e.hund || mitHund));
      const waehle = (liste, vorrang) => {
        for (const id of vorrang) { const o = liste.find((y) => y.e.aspekt === id); if (o) return o.x; }
        return liste[0]?.x || null;
      };
      const kurz = (x) => (x && x.length > 110 ? `${x.slice(0, 107).trim()}…` : x);
      lobSatz = kurz(waehle(stimmen(1), [...wunschIds, s1.id, s2.id]));
      kritikSatz = kurz(waehle(stimmen(-1), [...wunschIds, schwach.id]));
    } else {
      lobSatz = roh.filter((r) => r.rating >= 5).map((r) => satzAus(r, false)).find(Boolean);
      kritikSatz = roh.filter((r) => r.rating <= 3).map((r) => satzAus(r, true)).find(Boolean);
    }
    const FORMEN = [
      () => `${item.name} hat ${note}. Gäste loben vor allem ${t(s1)} und ${t(s2)}, weniger gut kommt ${t(schwach)} weg.`,
      () => `Zu ${item.name}: ${note}. Am besten bewertet sind ${t(s1)} und ${t(s2)}, am schwächsten ${t(schwach)}.`,
      () => `${item.name} liegt bei ${note}. Stark sind ${t(s1)} und ${t(s2)}, Abstriche gibt es bei ${t(schwach)}.`,
    ];
    const teile = [FORMEN[platz % FORMEN.length]()];
    /* Ehrlich, wie viel gelesen wurde (C13, 21.11.2026). Die Hausseite
       laedt dem Agenten hoechstens 100 Bewertungen; die Teilnoten rechnen
       ueber alle. "Die neuesten" waere falsch - die Seite sortiert nicht
       nach Datum. */
    if ((item.reviewCount || 0) > this.BEWERTUNGEN_GELESEN) {
      teile.push(`Durchgelesen habe ich ${this.BEWERTUNGEN_GELESEN} davon, die Teilnoten zählen alle ${(item.reviewCount || 0).toLocaleString("de-DE")}.`);
    }
    /* Wuensche, zu denen keine Teilnote dasteht, fallen nicht still weg
       (21.11.2026). Im Lauf vom 21.11. waren Getraenke und
       Kinderfreundlichkeit gewuenscht, in keiner Zusammenfassung stand
       ein Wort dazu. Ohne Teilnote: was das Haus ausweist (Merkmal),
       sonst offen gesagt, dass die Bewertungen dazu nichts hergeben. */
    const imSatz = new Set([s1.id, s2.id, schwach.id, ...wunsch.map((b) => b.id)]);
    const wunschTeile = wunsch.map(t);
    for (const k of (p.kriterien || []).map((x) => Politik.kriterium(x.id)).filter(Boolean)) {
      if (k.aspekt && imSatz.has(k.aspekt)) continue;
      if (k.aspekt && !bilanz.some((b) => b.id === k.aspekt)) wunschTeile.push(`${k.label} (in den Bewertungen kaum erwähnt)`);
      else if (!k.aspekt && k.merkmal) wunschTeile.push(`${k.label} (${(item.amenities || []).includes(k.merkmal) ? "ausgewiesen" : "nicht ausgewiesen"})`);
    }
    if (wunschTeile.length) teile.push(`Zu deinen Wünschen: ${wunschTeile.join(", ")}.`);
    // Beide oder keine - eine Seite allein wuerde das Bild kippen
    if (lobSatz && kritikSatz) teile.push(`Ein Gast schreibt: „${lobSatz}“ Kritisch: „${kritikSatz}“`);
    teile.push("Soll ich es vormerken, oder möchtest du ein anderes ansehen?");
    return teile.join(" ");
  },

  getraenkeHinweis(kern, p) {
    if (kern.lauf.getraenkeHinweis) return;
    const will = (p.kriterien || []).some((k) => k.id === "getraenke");
    if (!will || !p.verpflegung || p.verpflegung === "ai") return;
    kern.lauf.getraenkeHinweis = true;
    const B = typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[p.verpflegung] : p.verpflegung;
    kern.notieren("getraenke_hinweis", { verpflegung: p.verpflegung });
    this.ableiten(kern, "verpflegung", `Kurz zu den Getränken: Bei ${B} zahlt ihr Getränke vor Ort, nur bei All Inclusive sind sie dabei. Wenn du magst, stelle ich auf All Inclusive um.`);
  },

  ableiten(kern, feld, satz) {
    (kern.lauf.abgeleitet ||= []).push({ feld, satz });
    kern.sagen(satz);
  },

  JAHRESZEITEN: {
    sommer: [6, 7, 8], herbst: [9, 10, 11], winter: [12, 1, 2],
    "frühling": [3, 4, 5], fruehling: [3, 4, 5], "frühjahr": [3, 4, 5], fruehjahr: [3, 4, 5],
  },

  /* Hat die Person diese Region selbst genannt?
     ------------------------------------------------------------------
     Am 27.09.2026 sagte jemand "zu zweit im Sommer, eher in eine kalte
     Gegend". Der Agent suchte daraufhin in Tirol - und sagte kein Wort
     dazu. Im Stand stand ploetzlich zielId "tirol", obwohl es im ganzen
     Gespraech nie vorkam: Das Modell hatte beim Aufruf von `suchen`
     einfach ziel "tirol" mitgegeben, und dort wurde es ungeprueft
     uebernommen. Aus fuenf kalten Regionen mit 41 Haeusern wurden so
     elf, ohne dass jemand das entschieden haette.

     Eine Region gilt jetzt nur, wenn ihr Name im Gespraech steht. Will
     das Modell eine vorschlagen, gibt es dafuer regionen_vergleichen -
     dann ist es ein Vorschlag, den die Person annehmen kann, und keine
     stille Festlegung. */
  /* Passt eine genannte Region zur genannten Richtung?
     ------------------------------------------------------------------
     Gemessen wird an derselben Liste, die auch die Filterspalte fuellt
     (`regionenFuerRichtung`). Eine zweite Schwelle waere eine zweite
     Wahrheit: Der Agent koennte dann sagen "Mallorca ist nicht kalt" und
     die Region trotzdem anhaken, oder umgekehrt.

     Ohne Monat gibt es keine Temperatur und damit keinen belegbaren
     Widerspruch - dann wird nicht gefragt. Ebenso bei Richtungen, die
     keine Temperaturfrage sind (strand, stadt, berge). */
  widersprichtRichtung(p, id, lauf = null) {
    if (!p || !id || !p.richtung || !p.monat) return false;
    if (!["warm", "kalt", "wintersonne"].includes(p.richtung)) return false;
    if (typeof Politik === "undefined") return false;
    const th = (Politik.THEMEN || []).find((t) => t.id === p.richtung);
    if (!th) return false;
    // Schon einmal gefragt und beantwortet: nicht erneut anhalten
    if (lauf && (lauf.widerspruchGefragt || {})[id]) return false;
    const erlaubt = this.regionenFuerRichtung(th, p);
    if (!erlaubt || !erlaubt.length) return false;
    return !erlaubt.includes(id);
  },

  /* Kinder oder Erwachsene? (18.11.2026)
     ------------------------------------------------------------------
     Nennt die Person auf die Altersfrage eine Zahl ab 18, war die
     Lesart "Kinder" falsch - "meine zwei Jungs" sind dann erwachsene
     Soehne oder Freunde. Statt weiter nach dem Alter zu fragen, wird
     die Lesart selbst in Frage gestellt.

     Die Antwort traegt ihre Wirkung mit: Bei "Erwachsene" wandern die
     Kinder zu den Erwachsenen, und das Alter ist vom Tisch. */
  kinderErwachsenRueckfrage(p, lauf) {
    if (!p || !lauf) return null;
    const hoch = lauf.alterZuHoch;
    if (!hoch || !hoch.length || lauf.alterGefragt) return null;
    const n = p.kinder || hoch.length;
    const wort = n === 1 ? "eine Person" : `${n} Personen`;
    const erw = (p.erwachsene || 0) + n;
    const kind = `Nein, es sind Kinder`;
    const nein = `Ja, ${n === 1 ? "erwachsen" : "alle erwachsen"}`;
    return {
      grund: "alter_zu_hoch",
      satz: `${hoch.join(" und ")} - dann sind das wohl keine Kinder. Reist ihr zu ${erw} als Erwachsene, `
        + `oder ${n === 1 ? "ist" : "sind"} ${wort} doch unter 18?`,
      chips: [nein, kind],
      wirkung: {
        [nein]: { erwachsene: erw, kinder: 0, kinderAlter: [] },
        [kind]: {},
      },
    };
  },

  /* Die Rueckfrage dazu - gebaut wie artRueckfrage, eine Frage je Zug.
     Sie nennt die Temperatur, damit die Person entscheiden kann, statt
     nur zu hoeren, dass etwas nicht passt. */
  /* Eine Region ausdruecklich DAZUNEHMEN (19.11.2026).
     ------------------------------------------------------------------
     Ben im Lauf vom 19.11.2026: "Gerne bis 20 gehen und noch kappstadt
     mit aufnehmen." Wer dazunehmen sagt, hat die Entscheidung schon
     getroffen, die `widerspruchRueckfrage` sonst stellt - "Soll ich
     Kapstadt trotzdem dazunehmen?" waere seine eigene Aussage als Frage
     zurueck. Dann gilt sofort, was der Knopf "Kapstadt trotzdem" getan
     haette: die Liste, fuer die die Richtung stand, plus die neue Region.

     Gesagt wird es trotzdem, mit der Temperatur dazu - und mit den
     Regionen, die durch eine neue Gradgrenze im selben Satz dazukommen.
     Sonst stuende "Ich habe Suedtirol, New York, Mallorca aufgenommen"
     nur in der Behauptung des Modells, wie im Lauf.

     Gibt true zurueck, wenn dazugenommen wurde. */
  zielDazunehmen(kern, p, ids, geaendert) {
    const letzte = (kern.lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)
      .map((n) => String(n.content || "")).join(" ");
    if (!/dazu|hinzu|mit\s*(auf)?nehmen|mitnehmen|mit\s*rein|erg(ä|ae)nz|zus(ä|ae)tzlich/i.test(letzte)) return false;
    if (!(p.zieleErlaubt || []).length || !(ids || []).length) return false;
    const label = (Politik.THEMEN || []).find((t) => t.id === p.richtung)?.label || p.richtung;
    const vorher = (kern.lauf.richtungRegionen || []).slice();
    const erlaubt = (p.zieleErlaubt || []).filter((x) => !ids.includes(x));
    p.zieleAuswahl = [...new Set([...erlaubt, ...ids])];
    p.zielId = null; p.zielOffen = false;
    /* Die Richtung bleibt (21.11.2026). Bis hierher wurden `richtung` und
       `zieleErlaubt` geloescht - danach war jede neue Gradgrenze wirkungslos
       ("nein ich will maximal 8 Grad"), und die Zielfrage galt als offen.
       Jetzt bleibt die Richtung, und was ausdruecklich dazukam, steht in
       `zieleDazu`. Aendert sich die Grenze, rechnet auswahlNachRichtung die
       Auswahl neu: Regionen der Richtung plus die dazugenommenen. */
    p.zieleDazu = [...new Set([...(p.zieleDazu || []), ...ids])];
    delete p.zielVorgemerkt; delete p.zieleVorgemerkt;
    (geaendert || []).push("zieleAuswahl");
    for (const id of ids) (kern.lauf.widerspruchGefragt ||= {})[id] = true;
    kern.notieren("ziel_dazugenommen", { ziele: ids, anzahl: p.zieleAuswahl.length });
    const monatW = typeof MONATSNAMEN !== "undefined" && p.monat ? MONATSNAMEN[p.monat - 1] : null;
    const teile = [];
    const durchGrenze = this.regionenMitHaeusern(p, erlaubt).filter((x) => !vorher.includes(x));
    if (vorher.length && durchGrenze.length) {
      const l = this.regionenListe(durchGrenze);
      const g = p.mindestGrad ?? kern.lauf.spanneNeu ?? null;
      if (l) teile.push(`${g != null ? `Bis ${g} Grad ` : "Damit "}${l.mehrzahl ? "kommen" : "kommt"} ${l.text} dazu`);
    }
    /* Und was durch eine engere Grenze im selben Satz wegfaellt (22.11.2026).
       "Auf 9 Grad gehen, aber Kapstadt ergaenzen": Tirol, New York und Wien
       fallen weg - das muss genauso gesagt werden wie das Dazukommen. */
    const wegDurchGrenze = vorher.filter((x) => !erlaubt.includes(x) && !ids.includes(x) && !(p.zieleDazu || []).includes(x));
    if (vorher.length && wegDurchGrenze.length) {
      const l = this.regionenListe(wegDurchGrenze);
      const g = p.mindestGrad ?? kern.lauf.spanneNeu ?? null;
      if (l) teile.push(`${g != null ? `Bis ${g} Grad ` : "Damit "}${l.mehrzahl ? "fallen" : "fällt"} ${l.text} weg`);
    }
    for (const id of ids) {
      const zz = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id] : null;
      const temp = zz && typeof grad === "function" && p.monat ? grad(zz, p.monat) : null;
      // "also nicht mehr eher kalt" las sich holprig (22.11.2026)
      const keinZiel = p.richtung === "kalt" ? "also kein kaltes Ziel" : p.richtung === "warm" ? "also kein warmes Ziel" : `also nicht mehr ${label}`;
      teile.push(`${zz?.name || id} nehme ich wie gewünscht mit${temp != null && monatW ? ` - dort sind es im ${monatW} etwa ${temp} Grad, ${keinZiel}` : ""}`);
    }
    (kern.lauf.annahmeOffen ||= []).push({ thema: "ziel", eigenesTun: true,
      text: `${teile.join(". ")}.`, felder: { zieleAuswahl: ids.slice() } });
    kern.lauf.richtungRegionen = p.zieleAuswahl.slice();
    return true;
  },

  /* Nach einer neuen Grenze: Auswahl = Regionen der Richtung + dazugenommene
     (21.11.2026, siehe zielDazunehmen). Nur, wenn es Dazugenommenes gibt -
     eine Auswahl, die die Person selbst zusammengestellt hat, bleibt sonst
     unberuehrt. */
  /* Der Satz, wenn ein Thema nach zwei Anlaeufen festgehalten wird
     (21.11.2026, siehe fahrplan). Nur aus dem, was schon im Stand steht;
     null, wenn sich nichts Bestimmtes nennen laesst - dann wird nichts
     festgehalten. */
  festhaltenSatz(t, p) {
    if (t === "ziel") {
      if (p.zielId) { const o = this.ortSatz(p.zielId); return o ? `Ich suche dann ${o}, wie oben angegeben.` : null; }
      const ids = this.zielListe(p);
      if (!ids.length) return null;
      const l = this.regionenListe(ids, { hoechstens: 10 });
      return l ? `Ich suche in den Regionen, die oben stehen: ${l.text}. Sag Bescheid, wenn du etwas ändern möchtest.` : null;
    }
    if (t === "art") return p.typ ? `Ich zeige dir dann ${this.artWort(p, true)}, wie oben angegeben.` : null;
    return "Ich arbeite mit dem weiter, was oben unter „Verstanden“ steht. Sag Bescheid, wenn du etwas ändern möchtest.";
  },

  auswahlNachRichtung(p) {
    if (!p?.zieleDazu?.length || !p.zieleAuswahl?.length || !p.zieleErlaubt?.length) return false;
    p.zieleAuswahl = [...new Set([...p.zieleErlaubt, ...p.zieleDazu])];
    return true;
  },

  widerspruchRueckfrage(p, lauf) {
    if (!p || !lauf) return null;
    const vorgemerkt = [p.zielVorgemerkt, ...(p.zieleVorgemerkt || [])].filter(Boolean);
    const id = vorgemerkt.find((x) => !(lauf.widerspruchGefragt || {})[x]);
    if (!id) return null;
    const z = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id] : null;
    if (!z || !p.monat) return null;
    const temp = typeof grad === "function" ? grad(z, p.monat) : null;
    if (temp == null) return null;
    const monat = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : `Monat ${p.monat}`;
    const label = (Politik.THEMEN || []).find((t) => t.id === p.richtung)?.label || p.richtung;
    const warm = p.richtung !== "kalt";
    const satz = `${z.name} hat im ${monat} etwa ${temp} Grad und zählt damit nicht zu den Regionen, `
      + `die ich als ${label} führe. Soll ich ${z.name} trotzdem dazunehmen, oder bleiben wir bei den `
      + `${warm ? "warmen" : "kalten"} Regionen?`;
    const dazu = `${z.name} trotzdem`;
    const bleiben = `Bei den ${warm ? "warmen" : "kalten"} bleiben`;
    const andere = vorgemerkt.filter((x) => x !== id);
    return {
      grund: `widerspruch_${id}`,
      ziel: id,
      satz,
      chips: [dazu, bleiben],
      /* "Dazunehmen" heisst dazunehmen, nicht ersetzen (17.11.2026).
         ----------------------------------------------------------------
         Hier stand `zielId: id`. Der Satz bot an, die Region ZUSAETZLICH
         aufzunehmen, die Wirkung machte sie zur einzigen. Im Durchlauf
         sagte Ben "ich wuerde gerne mit 19 Grad bleiben aber ich wuerde
         doch gerne Lappland noch mit dazu nehmen", klickte "Lappland
         trotzdem" - und danach stand im Kasten nur noch "Ziel Lappland".
         Die warmen Regionen waren weg, und der ganze Rest des Gespraechs
         lief auf dieser falschen Grundlage.

         Der Gedanke dahinter war richtig und steht unten weiter: Die
         Richtung muss weg, sonst sortiert sie die Region im naechsten
         Zug wieder heraus. Nur die Folgerung war falsch. Statt die
         Richtung durch EIN Ziel zu ersetzen, wird sie durch die LISTE
         ersetzt, fuer die sie stand - plus die neue Region.

         Gibt es keine solche Liste (keine Richtung gesetzt), bleibt es
         beim einzelnen Ziel; dann gibt es nichts, wozu man etwas
         dazunehmen koennte. */
      wirkung: {
        [dazu]: (() => {
          const erlaubt = (p.zieleErlaubt || []).filter((x) => x !== id);
          return erlaubt.length
            ? { zieleAuswahl: [...erlaubt, id], zielId: null, zielOffen: false,
              richtung: null, zieleErlaubt: null,
              zielVorgemerkt: null, zieleVorgemerkt: andere.length ? andere : null }
            : { zielId: id, zielOffen: false, richtung: null, zieleErlaubt: null,
              zielVorgemerkt: null, zieleVorgemerkt: andere.length ? andere : null };
        })(),
        [bleiben]: { zielVorgemerkt: null, zieleVorgemerkt: andere.length ? andere : null },
      },
    };
  },

  /* Gaengige zweite Namen der Regionen (20.11.2026).
     Im Lauf vom 20.11.2026 schrieb Ben "malle kappstadt ergaenzen". Das
     Modell verstand Mallorca richtig - der Kern verwarf es, weil "malle"
     weder Name noch Kennung ist und fuer die Tippfehler-Regel zu weit weg
     liegt. Das Schema nennt "Malle" sogar selbst als Beispiel. Die Liste
     ist kurz und geschlossen: nur Namen, die eindeutig EINE Region des
     Katalogs meinen. */
  REGION_SPITZNAMEN: {
    mallorca: ["malle", "balearen", "palma"],
    teneriffa: ["kanaren", "tenerife"],
    newyork: ["nyc", "manhattan", "big apple"],
    kapstadt: ["cape town", "capetown"],
    lappland: ["lapland", "finnisch lappland"],
    marrakesch: ["marrakech", "marrakesh"],
    lissabon: ["lisboa", "lisbon"],
    // "aufs spanische Festland" (22.11.2026): im Katalog ist das Barcelona
    barcelona: ["barca", "spanische festland", "spanisches festland", "festland spanien", "katalonien", "costa brava"],
  },

  /* Laender, Kontinente und Grossregionen (22.11.2026).
     ------------------------------------------------------------------
     Ben: "Hast du zu den Staedten die Laender hinterlegt, damit das
     Modell, wenn ich das Land sage, weiss, welche Staedte gemeint sind?
     Vielleicht auch fuer Kontinente." Bisher nicht: "nach Spanien" galt
     fuer keine Region als genannt, und eine richtige Auswahl des Modells
     (Mallorca, Teneriffa, Barcelona) fiel durch die Sperre.
     Jeder Eintrag: Woerter -> Regionen des Katalogs. `kernLiest: false`
     heisst, der Kern liest das Wort nicht von sich aus als Ziel ("wir
     wohnen in Deutschland"), es erlaubt nur die Angabe des Modells. */
  GEBIETE: [
    { woerter: ["spanien"], ziele: ["mallorca", "teneriffa", "barcelona"] },
    { woerter: ["griechenland"], ziele: ["kreta"] },
    { woerter: ["portugal"], ziele: ["algarve", "lissabon"] },
    { woerter: ["italien"], ziele: ["sardinien", "suedtirol"] },
    { woerter: ["österreich", "oesterreich"], ziele: ["wien", "tirol"] },
    { woerter: ["finnland"], ziele: ["lappland"] },
    { woerter: ["deutschland"], ziele: ["ostsee"], kernLiest: false },
    { woerter: ["marokko"], ziele: ["marrakesch"] },
    { woerter: ["südafrika", "suedafrika"], ziele: ["kapstadt"] },
    { woerter: ["thailand"], ziele: ["krabi"] },
    { woerter: ["japan"], ziele: ["kyoto"] },
    { woerter: ["usa", "amerika", "vereinigte staaten", "nordamerika"], ziele: ["newyork"] },
    // Kontinente
    { woerter: ["europa"], ziele: ["mallorca", "kreta", "algarve", "sardinien", "teneriffa", "barcelona", "wien", "lissabon", "tirol", "suedtirol", "lappland", "ostsee", "island"] },
    { woerter: ["asien", "fernost"], ziele: ["krabi", "kyoto"] },
    { woerter: ["afrika"], ziele: ["marrakesch", "kapstadt"] },
    // Grossregionen
    { woerter: ["skandinavien", "nordeuropa", "polarkreis"], ziele: ["lappland", "island"] },
    { woerter: ["südeuropa", "suedeuropa"], ziele: ["mallorca", "kreta", "algarve", "sardinien", "teneriffa", "barcelona", "lissabon"] },
    { woerter: ["mittelmeer"], ziele: ["mallorca", "kreta", "sardinien", "barcelona"] },
    { woerter: ["alpen"], ziele: ["tirol", "suedtirol"] },
    { woerter: ["südostasien", "suedostasien"], ziele: ["krabi"] },
    { woerter: ["ostasien"], ziele: ["kyoto"] },
    { woerter: ["nordafrika"], ziele: ["marrakesch"] },
    { woerter: ["iberische halbinsel", "iberien"], ziele: ["algarve", "lissabon", "barcelona"] },
  ],

  // Die Gebietswoerter, unter denen eine Region mitgemeint ist
  // `einzeln`: nur Gebiete mit genau dieser einen Region. Ein Gebiet mit
  // mehreren ("Spanien", "Mittelmeer") erlaubt die ganze Auswahl, aber kein
  // einzelnes Ziel - sonst waehlte das Modell das Reiseziel fuer die Person.
  gebietWoerter(id, nurKernLiest = false, einzeln = false) {
    return (this.GEBIETE || []).filter((g) => g.ziele.includes(id) && (!nurKernLiest || g.kernLiest !== false)
      && (!einzeln || g.ziele.length === 1))
      .flatMap((g) => g.woerter);
  },

  /* Spricht der Kern in diesem Zug selbst ueber Regionen? (22.11.2026)
     ------------------------------------------------------------------
     Nur dann fallen Saetze des Modells zu Regionen weg (siehe kern.js,
     region_nur_kern). Ben: "Es darf nur passieren, wenn der Kern auch
     wirklich was sagt - die Saetze vom Modell sind oft eine gute
     Ergaenzung." Deshalb zaehlt nur, was wirklich in der Nachricht steht:
       - ein Richtungssatz dieses Zuges (`abgeleitet`, feld "richtung";
         die Liste wird am Zugende geleert), oder
       - eine Annahme zum Ziel, deren Text in `annahmenText` steht - also
         unter den hoechstens zwei, die der Kern wirklich anhaengt. */
  regionSpricht(lauf, annahmenText) {
    if (!lauf) return false;
    if ((lauf.abgeleitet || []).some((x) => x && x.feld === "richtung" && x.satz)) return true;
    const text = String(annahmenText || "");
    if (!text) return false;
    return (lauf.annahmeOffen || []).some((x) => x && typeof x === "object" && x.thema === "ziel" && x.text && text.includes(x.text));
  },

  // Redet ein Satz ueber Regionen, Klima oder die Gradgrenze? Nur ganze Woerter.
  regionRede(satz) {
    const t = String(satz || "").toLowerCase();
    if (!t) return false;
    const woerter = /(^|[^a-zäöüß])(regionen?|reiseziele?|ziele?|zielen|warm(e|en|er|es)?|w(ä|ae)rmer(e|en)?|kalt(e|en|er|es)?|k(ä|ae)lter(e|en)?|grad|klima|temperaturen?)(?=[^a-zäöüß]|$)/;
    if (woerter.test(t)) return true;
    for (const z of (typeof ZIELE !== "undefined" ? ZIELE : [])) {
      const namen = [z.name, ...(this.REGION_SPITZNAMEN[z.id] || [])].map((x) => String(x).toLowerCase()).filter((x) => x.length >= 3);
      if (namen.some((n) => new RegExp(`(^|[^a-zäöüß])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^a-zäöüß]|$)`).test(t))) return true;
    }
    return false;
  },

  /* Das Beleg-Prinzip (22.11.2026).
     ==================================================================
     Ben: "Wir koennen uns nicht so stark vom Wortlaut abhaengig machen.
     Das Modell soll helfen, die Aspekte fuer den Kern zu verstehen, es
     darf es aber nicht kaputt machen." Bisher prueften Wortlisten, ob ein
     Wert des Modells sein durfte - jede Luecke in einer Liste war ein
     Fehler ("31 wie gesagt", "welcher ist da der naechste").

     Jetzt liefert das Modell zu jedem Wert das Zitat, aus dem er folgt
     (`belege`). Der Kern versteht nichts selbst, er prueft nur nach
     festen, reproduzierbaren Regeln:
       1. Das Zitat steht woertlich in der LETZTEN Nachricht der Person.
       2. Das Zitat traegt den Wert (je Feld eine Regel, unten).
       3. Der Wert ist in sich moeglich (Logikregeln, unten).
     Nur dann gilt der Wert, auch wenn eine Wortliste ihn verworfen
     haette. Fehlt das Zitat oder passt es nicht, gilt alles wie bisher -
     der Beleg oeffnet nur, er schliesst nichts, was vorher galt. Jede
     Entscheidung steht im Protokoll (beleg_angenommen/beleg_abgelehnt). */
  belegNorm(x) {
    return String(x || "").toLowerCase().replace(/[„“"'´`]/g, "").replace(/\s+/g, " ").trim();
  },

  belegPruefen(feld, wert, belege, letzteNachricht, p = {}) {
    let beleg = belege && typeof belege === "object" ? belege[feld] : null;
    // Das Modell schickt das Zitat manchmal als Liste (22.11.2026, Modell-Satzbank)
    if (Array.isArray(beleg)) beleg = beleg.filter((x) => typeof x === "string").join(" ");
    if (!beleg || typeof beleg !== "string") return { ok: false, grund: "kein_beleg" };
    const b = this.belegNorm(beleg), n = this.belegNorm(letzteNachricht);
    // Regel 1: woertlich in der letzten Nachricht, mindestens zwei Zeichen
    if (b.length < 2) return { ok: false, grund: "zu_kurz" };
    if (!n.includes(b)) return { ok: false, grund: "nicht_in_nachricht" };
    const zahlen = (b.match(/\d+/g) || []).map(Number);
    const ZAHLWORT = { ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8 };
    const zahlwoerter = Object.entries(ZAHLWORT).filter(([w]) => new RegExp(`(^|[^a-zäöüß])${w}([^a-zäöüß]|$)`).test(b)).map(([, z]) => z);
    const PERSON = /(^|[^a-zäöüß])(ich|wir|mein|meine|meiner|meinem|meinen|freund\w*|partner\w*|frau|mann|sohn|tochter|kind\w*|baby|eltern|mutter|vater|oma|opa|bruder|schwester|cousin\w*|kolleg\w*|familie|allein|alleine|zu zweit|zu dritt|zu viert|erwachsene?|person\w*|leute|jahre?|j\.)([^a-zäöüß]|$)/;
    const regionTraegt = (id, einzeln) => {
      const z = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id] : null;
      if (!z) return false;
      const woerter = [z.name, z.id, ...(this.REGION_SPITZNAMEN[id] || []), ...this.gebietWoerter(id, false, einzeln)]
        .map((x) => String(x).toLowerCase()).filter((x) => x.length >= 3);
      return woerter.some((w) => new RegExp(`(^|[^a-zäöüß])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-zäöüß]|$)`).test(b));
    };
    const verneint = (typeof Kern !== "undefined" && Kern.AUSSCHLUSS_WORT ? Kern.AUSSCHLUSS_WORT
      : /\b(nicht|kein|keine|keinen|ohne|au(ß|ss)er|raus|weglassen|streich)\b/i);
    switch (feld) {
      // Regel 2+3 je Feld
      case "ziel": {
        if (!wert) return { ok: false, grund: "leer" };
        if (!regionTraegt(String(wert), true)) return { ok: false, grund: "region_nicht_im_zitat" };
        if (verneint.test(b)) return { ok: false, grund: "zitat_verneint" };
        return { ok: true };
      }
      case "zieleAuswahl": {
        const ids = Array.isArray(wert) ? wert : [];
        if (!ids.length) return { ok: false, grund: "leer" };
        if (!ids.every((id) => regionTraegt(id, false))) return { ok: false, grund: "region_nicht_im_zitat" };
        if (verneint.test(b)) return { ok: false, grund: "zitat_verneint" };
        return { ok: true };
      }
      case "zieleAus": {
        const ids = Array.isArray(wert) ? wert : [];
        if (!ids.length) return { ok: false, grund: "leer" };
        if (!verneint.test(b)) return { ok: false, grund: "keine_ablehnung" };
        if (!ids.every((id) => regionTraegt(id, false))) return { ok: false, grund: "region_nicht_im_zitat" };
        { const weg = Kern.ausschlussLesen(b); if (!ids.every((id) => weg.includes(id))) return { ok: false, grund: "ablehnung_gilt_anderem" }; }
        return { ok: true };
      }
      case "personenGesamt": case "erwachsene": case "kinder": {
        const z = Number(wert);
        if (!Number.isInteger(z) || z < 0 || z > 12) return { ok: false, grund: "unmoeglich" };
        if (feld !== "kinder" && z < 1) return { ok: false, grund: "unmoeglich" };
        if (!zahlen.length && !zahlwoerter.length && !PERSON.test(b)) return { ok: false, grund: "keine_person_im_zitat" };
        // Eine genannte Zahl ueber 12 ist kein Personenzaehler ("9 Naechte")
        if (/n(ä|ae)cht|tage?\b|woche|euro|€|grad/.test(b) && !PERSON.test(b)) return { ok: false, grund: "zitat_meint_anderes" };
        return { ok: true };
      }
      case "kinderAlter": {
        const alter = Array.isArray(wert) ? wert.map(Number) : [];
        if (!alter.length || alter.some((x) => !Number.isInteger(x) || x < 0 || x > 17)) return { ok: false, grund: "unmoeglich" };
        if (!alter.every((x) => zahlen.includes(x) || (x === 0 && /baby|s(ä|ae)ugling/.test(b)))) return { ok: false, grund: "alter_nicht_im_zitat" };
        return { ok: true };
      }
      case "monat": {
        const m = Number(wert);
        if (!Number.isInteger(m) || m < 1 || m > 12) return { ok: false, grund: "unmoeglich" };
        const name = typeof MONATSNAMEN !== "undefined" ? String(MONATSNAMEN[m - 1]).toLowerCase() : "";
        const kurz = name.slice(0, 3);
        const ausDatum = this.tagAusText(b);
        const anker = this.zeitanker(b);
        const rel = this.relativeAngabe(b);
        if ((name && (b.includes(name) || new RegExp(`(^|[^a-zäöüß])${kurz}([^a-zäöüß]|$)`).test(b)))
          || (ausDatum && ausDatum.monat === m) || (anker && anker.sicher && anker.monat === m) || (rel && rel.monat === m)) return { ok: true };
        return { ok: false, grund: "monat_nicht_im_zitat" };
      }
      case "anreise": {
        const roh = String(wert || "");
        const mm = roh.match(/^\d{4}-(\d{2})-(\d{2})$/);
        if (!mm) return { ok: false, grund: "unmoeglich" };
        const d = this.tagAusText(b);
        if (!d || d.tag !== Number(mm[2])) return { ok: false, grund: "tag_nicht_im_zitat" };
        if (d.monat && d.monat !== Number(mm[1])) return { ok: false, grund: "monat_widerspricht" };
        return { ok: true };
      }
      case "typ": {
        if (wert === "hotel" && /hotels?\b/.test(b) && !/ferienwohn|fewo|apartment|ferienh/.test(b)) return { ok: true };
        if (wert === "apartment" && /ferienwohn|fewo|apartment|ferienh/.test(b) && !/hotels?\b/.test(b)) return { ok: true };
        return { ok: false, grund: "art_nicht_im_zitat" };
      }
      case "artEgal": {
        if (wert === true && (/(^|[^a-zäöüß])(beide[sn]?|sowohl|egal|alles|beides|ist mir gleich)([^a-zäöüß]|$)/.test(b)
          || /\bauch\s+(gern(e)?\s+)?(ein(e|en)?\s+)?(hotels?|ferienwohn\w*|fewo|apartments?|ferienh(a|ä)us\w*)/.test(b))) return { ok: true };
        return { ok: false, grund: "kein_beides_im_zitat" };
      }
      default: return { ok: false, grund: "feld_ohne_regel" };
    }
  },

  // Kurzform fuer stand_merken: prueft und protokolliert
  belegGilt(kern, feld, wert, belege) {
    if (!belege || !belege[feld] || (Array.isArray(belege[feld]) && !belege[feld].length)) return false;
    const letzte = String((kern?.lauf?.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "");
    const r = this.belegPruefen(feld, wert, belege, letzte, kern?.lauf?.profil || {});
    kern?.notieren?.(r.ok ? "beleg_angenommen" : "beleg_abgelehnt", { feld, wert, beleg: String(belege[feld]).slice(0, 80), ...(r.ok ? {} : { grund: r.grund }) });
    return r.ok;
  },

  // Regionen, die eine Nachricht als Reiseziel nennt (siehe stand_merken, 22.11.2026)
  zieleAusText(text, opts = {}) {
    /* Steht ein Ziel klar hinter "nach/auf/in", gelten auch die anderen
       Regionen und Gebiete derselben Nachricht ("nach Malle oder Asien")
       - sonst kam nur Mallorca an (22.11.2026). `locker` liest ohne
       Praeposition (fuer die Ergaenzung einer Auswahl des Modells). */
    if (!opts.locker && !opts.innen) {
      const streng = this.zieleAusText(text, { innen: true });
      if (!streng.length) return [];
      const alle = this.zieleAusText(text, { locker: true });
      return [...new Set([...streng, ...alle])];
    }
    const t = String(text || "").toLowerCase();
    if (!t || /\?/.test(t)) return [];
    const verneint = typeof Kern !== "undefined" && Kern.AUSSCHLUSS_WORT ? Kern.AUSSCHLUSS_WORT
      : /\b(nicht|kein|keine|keinen|ohne|au(ß|ss)er|raus|weglassen|streich)\b/i;
    if (verneint.test(typeof Kern !== "undefined" && Kern.ohneSchein ? Kern.ohneSchein(t) : t)) return [];
    if (/\b(war(en)?|gewesen|letztes jahr|schon mal|schonmal)\b/.test(t)) return [];
    const raus = [];
    for (const z of (typeof ZIELE !== "undefined" ? ZIELE : [])) {
      const woerter = [z.name, z.id, ...(this.REGION_SPITZNAMEN[z.id] || []), ...this.gebietWoerter(z.id, true)].filter(Boolean)
        .map((x) => String(x).toLowerCase()).filter((x) => x.length >= 3);
      const treffer = woerter.some((w) => {
        const sicher = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return opts.locker
          ? new RegExp(`(^|[^a-zäöüß])${sicher}([^a-zäöüß]|$)`, "i").test(t)
          : new RegExp(`\\b(nach|auf|aufs|in|ins|an|ans|an die|an den|richtung)\\s+(die\\s+|den\\s+|das\\s+)?${sicher}([^a-zäöüß]|$)`, "i").test(t);
      });
      if (treffer && !raus.includes(z.id)) raus.push(z.id);
    }
    return raus;
  },

  regionGenannt(lauf, id, opts = {}) {
    const z = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id] : null;
    if (!z) return false;
    const gesagt = (lauf.gespraech || []).filter((n) => n.role === "user")
      .map((n) => String(n.content).toLowerCase()).join(" ");
    const woerter = [z.name, z.id, z.region, z.flughafen, ...(this.REGION_SPITZNAMEN[id] || []), ...this.gebietWoerter(id, false, !!opts.einzeln)].filter(Boolean)
      .map((x) => String(x).toLowerCase()).filter((x) => x.length >= 3);
    /* Auf ganze Woerter, nicht auf Teilstuecke.
       ------------------------------------------------------------------
       "Suedtirol" enthaelt "tirol". Ohne Wortgrenze haette der Satz "am
       liebsten Suedtirol" auch die Region Tirol freigegeben - und das
       Modell haette sie setzen duerfen. */
    if (woerter.some((w) => {
      const sicher = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^a-zäöüß])${sicher}([^a-zäöüß]|$)`, "i").test(gesagt);
    })) return true;
    /* Ein Tippfehler macht eine Region nicht ungenannt (19.11.2026).
       ----------------------------------------------------------------
       Im Lauf vom 19.11.2026 schrieb Ben "kappstadt". Die Sperre oben
       sucht das ganze Wort - "kapstadt" kam nicht vor, also verwarf der
       Kern die Region, die das Modell richtig verstanden hatte.

       Erlaubt ist ein einziger Buchstabe Unterschied (dazu, weg, anders),
       und nur bei Namen ab sechs Buchstaben: Bei "Wien", "Kreta" oder
       "Krabi" waere ein Buchstabe schon fast ein anderes Wort, bei
       "Kapstadt", "Mallorca" oder "Lappland" nicht. */
    const nahe = (a, b) => {
      if (Math.abs(a.length - b.length) > 1) return false;
      let i = 0, j = 0, fehler = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++fehler > 1) return false;
        if (a.length > b.length) i++;
        else if (b.length > a.length) j++;
        else { i++; j++; }
      }
      return fehler + (a.length - i) + (b.length - j) <= 1;
    };
    const gesagteWoerter = gesagt.split(/[^a-zäöüß]+/).filter((x) => x.length >= 6);
    return woerter.filter((w) => w.length >= 6 && !w.includes(" "))
      .some((w) => gesagteWoerter.some((g) => nahe(g, w)));
  },

  // Welche Jahreszeit die Person im Gespraech genannt hat
  jahreszeitGenannt(lauf) {
    // Zuerst, was das Modell verstanden hat (auch bei Tippfehlern)
    const gemeldet = lauf?.profil?.jahreszeit;
    if (gemeldet && this.JAHRESZEITEN[gemeldet]) return { name: gemeldet, monate: this.JAHRESZEITEN[gemeldet] };
    /* Rueckfall ohne Meldung des Modells: der Wortanfang reicht, damit
       "somme" oder "sommmer" nicht durchfallen (03.10.2026). Die neueste
       Nennung gilt, nicht die erste. */
    const ANFANG = [["sommer", /\bsom+e?r?\b|\bsom+er/], ["winter", /\bwint/], ["herbst", /\bherbs?t?/],
      ["fruehling", /\bfr(ü|ue)hl|\bfr(ü|ue)hj/]];
    const nutzer = (lauf.gespraech || []).filter((n) => n.role === "user").map((n) => String(n.content).toLowerCase());
    for (let k = nutzer.length - 1; k >= 0; k--) {
      const t = nutzer[k];
      const treffer = ANFANG.find(([, re]) => re.test(t));
      if (treffer) return { name: treffer[0], monate: this.JAHRESZEITEN[treffer[0]] };
    }
    return null;
  },


  /* Welcher Monat einer Jahreszeit, wenn es der Person gleich ist.
     ------------------------------------------------------------------
     Bis zum 27.09.2026 nahm der Agent stumpf den ersten Monat der
     Jahreszeit. Das ist ein Wuerfelwurf mit Ansage: Die Person hat die
     Entscheidung abgegeben, und der Agent trifft sie, ohne hinzusehen.

     Jetzt rechnet der Kern die Monate durch - wie viele Haeuser in
     jedem in Frage kommen und was sie im Schnitt pro Nacht kosten -
     und gibt den Grund gleich mit. Es entscheidet die Zahl der Haeuser;
     liegen sie nah beieinander (bis ein Zehntel Unterschied), gibt der
     Preis den Ausschlag. */
  monatWaehlen(p, monate) {
    const bewertet = (monate || []).map((m) => {
      const probe = { ...p, monat: m };
      const treffer = this.katalogTreffer(probe, this.filterAusStand(probe));
      const preise = treffer.map((h) => this.preis(h, m, probe));
      return { monat: m, anzahl: treffer.length,
        schnitt: preise.length ? Math.round(preise.reduce((a, b) => a + b, 0) / preise.length) : null };
    });
    if (!bewertet.length || !Math.max(...bewertet.map((x) => x.anzahl))) return null;
    const name = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);
    /* Erst den Grund, dann den Monat - nicht umgekehrt.
       ------------------------------------------------------------------
       Der erste Entwurf waehlte nach Preis und suchte sich danach eine
       Begruendung. Dabei kam "ich nehme Juli, den naechstgelegenen"
       heraus, obwohl Juni frueher liegt: Juli war einen Euro billiger.
       Eine Begruendung, die auf die Wahl nicht passt, ist schlimmer als
       keine. Jetzt entscheidet das Kriterium, das wirklich etwas hergibt,
       und wenn keines etwas hergibt, faellt die Wahl auf den ersten Monat
       der Jahreszeit - und genau das steht dann auch da. */
    const meisteM = bewertet.reduce((a, b) => (b.anzahl > a.anzahl ? b : a));
    const wenigsteM = bewertet.reduce((a, b) => (b.anzahl < a.anzahl ? b : a));
    const mitPreis = bewertet.filter((x) => x.schnitt != null);
    const billigsteM = mitPreis.length ? mitPreis.reduce((a, b) => (b.schnitt < a.schnitt ? b : a)) : null;
    const teuersteM = mitPreis.length ? mitPreis.reduce((a, b) => (b.schnitt > a.schnitt ? b : a)) : null;
    const wahl = wenigsteM.anzahl && meisteM.anzahl >= wenigsteM.anzahl * 1.25 ? meisteM
      : (billigsteM && teuersteM && teuersteM.schnitt >= billigsteM.schnitt * 1.08 ? billigsteM
        : bewertet[0]);
    const wenigste = wenigsteM;
    const teuerste = teuersteM;
    /* Ein Grund wird nur genannt, wenn es einen gibt.
       ------------------------------------------------------------------
       Der erste Entwurf schrieb immer eine Begruendung hin, auch bei
       182 gegen 183 Euro. Das ist schlimmer als gar keine: Es sieht nach
       Recherche aus und ist Rauschen - und wer nachrechnet, glaubt dem
       Agenten danach auch die Zahlen nicht mehr, die etwas bedeuten.

       Im Katalog liegen die Monate einer Jahreszeit meist gleichauf, weil
       eine Region in der ganzen Jahreszeit Saison hat. Es gibt aber
       Ausnahmen, und bei denen lohnt der Hinweis: In Lappland kostet die
       Nacht im September 173 Euro und im November 254. Genau dann, und
       nur dann, steht die Zahl da. Sonst sagt der Agent, dass sich die
       Monate nicht unterscheiden - das ist auch eine Auskunft. */
    let satz;
    if (wenigste.monat !== wahl.monat && wenigste.anzahl && wahl.anzahl >= wenigste.anzahl * 1.25) {
      satz = `Dann nehme ich ${name(wahl.monat)}: Da kommen ${wahl.anzahl} Häuser in Frage, im ${name(wenigste.monat)} nur ${wenigste.anzahl}.`;
    } else if (teuerste && teuerste.monat !== wahl.monat && wahl.schnitt != null && teuerste.schnitt >= wahl.schnitt * 1.08) {
      satz = `Dann nehme ich ${name(wahl.monat)}: Da liegt die Nacht im Schnitt bei ${wahl.schnitt} €, im ${name(teuerste.monat)} bei ${teuerste.schnitt} €.`;
    } else {
      /* Hier stand "die drei Monate" fest im Satz. Im gemeldeten Fall vom
         06.11.2026 waren es vier (Dezember bis Maerz), und der Chat sagte
         trotzdem drei - eine Zahl, die niemand nachrechnen kann, ohne an
         allem anderen zu zweifeln. */
      const WORT = { 2: "beide", 3: "alle drei", 4: "alle vier" };
      const wieViele = WORT[bewertet.length] || `alle ${bewertet.length}`;
      satz = `Ich habe ${wieViele} Monate verglichen - bei Auswahl und Preis unterscheiden sie sich kaum. Ich nehme ${name(wahl.monat)}, den nächstgelegenen.`;
    }
    return { ...wahl, satz: `${satz} Sag Bescheid, wenn dir ein anderer lieber ist.` };
  },

  /* Der guenstigste Abflughafen - mit der Zahl, an der es haengt.
     ------------------------------------------------------------------
     "Hamburg oder Koeln, je nachdem was billiger ist" ist eine
     abgegebene Entscheidung. Bis zum 27.09.2026 sagte der Agent nur,
     dass er die guenstigste Verbindung genommen habe; woran sich das
     festmacht, blieb offen - und damit auch, ob die Person das so will. */
  guenstigsterFlughafen(zieleIds = [], nurDiese = null) {
    if (typeof FLIGHTS === "undefined") return null;
    const ziele = (zieleIds || []).filter(Boolean);
    // Hat die Person zwei Flughaefen genannt, wird nur unter denen
    // gesucht - "je nachdem was billiger ist" heisst nicht "irgendwo"
    const erlaubt = (nurDiese || []).filter(Boolean);
    const passend = FLIGHTS.filter((f) => (!ziele.length || ziele.includes(f.ziel))
      && (!erlaubt.length || erlaubt.includes(f.fromCode)));
    if (!passend.length) return null;
    /* Je Flughafen der guenstigste Flug; davon der guenstigste Flughafen.
       ------------------------------------------------------------------
       Mit dem Flughafen steht im Katalog auch alles andere fest:
       Fluggesellschaft, Abflugzeit, Stopps, Flugtage. Der Nutzer am
       27.09.2026: "Bei den Fluegen gibt es halt auch unterschiedliche
       Airlines. Das muesste man eigentlich auch beruecksichtigen, sonst
       ist das auch nicht realistisch." Genau deshalb wird hier nicht nur
       ein Ortsname zurueckgegeben, sondern die Verbindung. */
    const je = {};
    for (const f of passend) {
      if (!je[f.from] || (f.price || Infinity) < je[f.from].price) je[f.from] = f;
    }
    const sortiert = Object.values(je).sort((a, b) => (a.price || Infinity) - (b.price || Infinity));
    if (!sortiert.length) return null;
    const [beste, zweiter] = sortiert;
    return { ab: beste.from, preis: beste.price, airline: beste.airline,
      direkt: beste.stops === 0, abflug: beste.depart || null,
      zweiter: zweiter ? zweiter.from : null, aufpreis: zweiter ? zweiter.price - beste.price : 0 };
  },

  // Die moeglichen Anreisetage als Text - gebraucht fuer die Frage und
  // fuer die Chips
  anreiseTage(p) {
    const f = this.flexWahl(p);
    if (!f) return [];
    const naechte = p.naechte || 7;
    const [jahr, monat] = f.monat.split("-").map(Number);
    const letzter = new Date(jahr, monat, 0).getDate();
    const spielraum = Math.max(1, letzter - naechte);
    const MON = ["Jan.", "Feb.", "März", "April", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
    const MONLANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
    const tage = [1, Math.round(spielraum / 3), Math.round((spielraum * 2) / 3), spielraum]
      .map((t) => Math.min(letzter, Math.max(1, t)))
      .filter((t, i, alle) => alle.indexOf(t) === i)
      .map((t) => `${t}. ${MON[monat - 1]}`);
    tage.monat = MONLANG[monat - 1];
    tage.iso = f.monat;
    return tage;
  },

  // Den fertigen Fragesatz eines Themas holen: beim zweiten Anlauf eine
  // andere Fassung, damit sich nie etwas woertlich wiederholt
  themenSatz(thema, p, lauf = {}) {
    const t = this.THEMEN[thema];
    if (!t) return null;
    const mal = lauf.gefragtWie?.[thema] || 0;
    let satz = null;
    if (typeof t.satz === "function") satz = (mal >= 1 && t.nochmal) ? t.nochmal : t.satz(p, this, lauf);
    else if (Array.isArray(t.satz)) {
      // Ein Eintrag darf auch eine Funktion sein, wenn der Satz aus den
      // Daten kommt (die Liste der Flughaefen)
      const e = t.satz[Math.min(mal, t.satz.length - 1)];
      satz = typeof e === "function" ? e(p, this, lauf) : e;
    } else satz = t.satz || null;
    /* Der zweite Anlauf sagt, was sonst passiert (10.11.2026)
       ------------------------------------------------------------------
       Seit heute ist nach zwei Anlaeufen Schluss: Der Kern klaert das
       Thema dann selbst. Wenn das so ist, muss es vorher dastehen -
       sonst wird aus einer Entscheidung des Agenten eine Ueberraschung,
       und genau darueber hat sich der Nutzer am 09.11. beschwert ("Dann
       hat er einfach die Suche gestartet").

       Also: Beim letzten Anlauf haengt die Ausweichloesung an der Frage.
       Wer nicht antworten will, muss nicht - er weiss nur, womit der
       Agent danach rechnet, und kann widersprechen. */
    if (satz && mal >= 1) {
      const a = this.ANNAHME_SAETZE?.[thema];
      if (a) satz = `${satz} ${typeof a === "function" ? a(p, this) : a}`;
    }
    return satz;
  },

  /* Der Halbsatz, der beim zweiten Anlauf an der Frage haengt. Er sagt
     dasselbe wie die Annahme, nur im Voraus und als Angebot. Themen ohne
     Eintrag bekommen keinen - bei manchen waere er albern ("sonst nehme
     ich an, dass du nirgendwohin willst"). */
  ANNAHME_SAETZE: {
    /* Der Satz zur Zeit ist raus (17.11.2026, Wunsch des Nutzers aus
       einem echten Durchlauf). Er haengte beim zweiten Anlauf an der
       Monatsfrage: "Wenn du dich nicht festlegen willst, suche ich dir
       den Monat mit der groessten Auswahl."

       Die Annahme selbst bleibt: Faellt nach zwei Anlaeufen keine
       Antwort, waehlt der Kern weiterhin einen Monat und sagt dann,
       welchen und warum (ANNAHME.zeit, Feld `satz`). Angesagt wird es
       also im Moment, in dem es passiert - nur nicht mehr vorher als
       Angebot. */
    /* Fuer Personen, Kinderalter, Dauer, Zimmer, Flug und Klasse stand
       hier "Sonst rechne ich mit ...". Seit dem 20.11.2026 rechnet der
       Agent dort mit nichts ohne Zustimmung, sondern fragt mit einem
       Vorschlag nach (VORSCHLAG_THEMEN) - die Ankuendigung waere eine
       falsche Auskunft. Geblieben ist, was nur offen laesst. `vorgehen`
       und `anzahl` werden nicht gefragt, `wuensche` heisst seit dem
       19.11.2026 `ausstattung` und `gewichtung`. */
    art: "Wenn es dir gleich ist, zeige ich dir beides.",
    preis: "Sonst lege ich dich beim Preis nicht fest.",
    verpflegung: "Sonst lasse ich die Verpflegung offen.",
    /* Keine Eintraege fuer `ausstattung` (wird nur einmal gefragt) und
       `gewichtung` (die Saetze der Runden sagen schon, wie es weitergeht,
       und mit genannten Wuenschen waere "auf keinen Aspekt" falsch). */
  },


  /* Die Verstaendnis-Rueckfrage (12.11.2026).
     ------------------------------------------------------------------
     Eine Karte je Feld, das das Modell deuten musste. Der Satz nennt die
     Deutung im Klartext, die Karten tragen die Korrektur - ein Klick,
     und der richtige Wert steht, ohne dass noch ein Satz durch das
     Modell muss. Genau das war die Fehlerquelle, die der Nutzer
     vermeiden wollte.

     Aufbau wie bei ANNAHME_SAETZE: Felder ohne Eintrag bekommen keine
     Rueckfrage. Lieber still weiterarbeiten als eine Frage stellen, die
     sich niemand erklaeren kann ("Habe ich die Sortierung richtig
     verstanden?").

     Die erste Karte bestaetigt immer, und sie steht vorn: Wer nur kurz
     nicken will, muss nicht suchen.

     Nur vier Felder, und das ist Absicht. Fuer Ziel, Flughafen, Klasse,
     Art und Verpflegung fragt `TIPPFEHLER` schon ("Meinst du Kreta?"),
     fuer den Preis sagt `preisDeutung` seine Lesart im naechsten Satz
     ("hoechstens 5000 € insgesamt"). Ein zweiter Mechanismus mit
     derselben Frageform waere keine Verbesserung, sondern eine zweite
     Stelle, die irren kann. Uebrig bleiben die Felder, bei denen aus
     einem Satz eine Zahl wird - und genau dort lagen die gemeldeten
     Fehler ("ich und meine Mutter"). */
  RUECKFRAGE_FELDER: {
    erwachsene: (p, W) => {
      const e = p.erwachsene, k = p.kinder || 0;
      if (!Number.isFinite(e)) return null;
      const wer = k > 0
        ? `${W.zahlWort(e)} Erwachsene und ${W.zahlWort(k)} ${k === 1 ? "Kind" : "Kinder"}`
        : `${W.zahlWort(e)} Erwachsene${e === 1 ? "r" : ""}`;
      return {
        satz: `Kurz zur Sicherheit: Ich habe dich so verstanden, dass ihr ${wer} seid. Stimmt das?`,
        /* Jede Karte traegt eine Zahl - und das ist kein Stil, sondern
           Notwendigkeit (12.11.2026).
           ------------------------------------------------------------
           Eine Karte ist kein Sonderweg in den Kern. `setSuggestions`
           haengt an jeden Knopf `handleUserInput(chip.textContent)` -
           ein Klick ist genau dasselbe, als haette die Person den Text
           getippt. Er geht durch das Modell wie jeder andere Satz.

           Damit haengt die Korrektur an derselben Kette wie vorher, und
           in der Kette steht das Veto des Kerns: Eine neue Personenzahl
           wird verworfen, wenn im Satz keine Zahl steht. "Wir sind mehr"
           stand hier und hatte keine - die Karte haette also nichts
           gesetzt, sondern nur eine weitere Nachricht ausgeloest.

           Also konkrete Werte, aus dem gedeuteten gerechnet: einer mehr,
           einer weniger, und die Variante mit Kind. Was die Person
           anklickt, traegt die Zahl, die der Kern verlangt. */
        chips: ["Ja, genau",
          ...(e > 1 ? [`${e - 1} Erwachsene${e - 1 === 1 ? "r" : ""}`] : []),
          `${e + 1} Erwachsene`,
          k > 0 ? `${e} Erwachsene, ${k + 1} Kinder` : `${e} Erwachsene, 1 Kind`],
      };
    },
    kinderAlter: (p, W) => {
      const a = (p.kinderAlter || []).filter((x) => Number.isFinite(x));
      if (!a.length) return null;
      return {
        satz: `Kurz zur Sicherheit: Ich rechne mit ${a.length === 1 ? "einem Kind" : `${W.zahlWort(a.length)} Kindern`} `
          + `von ${a.join(" und ")} Jahren. Stimmt das?`,
        /* Beim Alter gibt es keine naheliegende Alternative zu rechnen -
           acht Jahre sind geraten, sieben waeren es auch. Die zweite
           Karte traegt deshalb keine Zahl, sondern loest die Frage aus,
           und das ist hier richtig: Das genaue Alter muss ohnehin von
           der Person kommen, bevor gebucht werden kann. */
        chips: ["Ja, genau", "Nein, ich nenne dir das Alter"],
      };
    },
    naechte: (p) => {
      if (!Number.isFinite(p.naechte)) return null;
      return {
        satz: `Kurz zur Sicherheit: Ich rechne mit ${p.naechte} Nächten. Stimmt das?`,
        chips: ["Ja, genau", "7 Nächte", "10 Nächte", "14 Nächte"],
      };
    },
    zimmer: (p, W) => {
      if (!Number.isFinite(p.zimmer)) return null;
      return {
        satz: `Kurz zur Sicherheit: Ich rechne mit ${p.zimmer === 1 ? "einem Zimmer" : `${W.zahlWort(p.zimmer)} Zimmern`}. Stimmt das?`,
        chips: ["Ja, genau", "Ein Zimmer", "Zwei Zimmer"],
      };
    },
  },

  // "zwei Erwachsene" liest sich besser als "2 Erwachsene"
  ZAHL_WORT: ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn"],
  zahlWort(n) {
    return Number.isFinite(n) && n >= 0 && n <= 10 ? this.ZAHL_WORT[n] : String(n);
  },

  /* Steht eine Rueckfrage an?
     ------------------------------------------------------------------
     Gibt die erste offene zurueck, oder null. Zwei Sperren halten sie
     klein: `rueckversichert` merkt, welches Feld schon gefragt wurde
     (nie zweimal dasselbe), und mehr als eine Rueckfrage im ganzen
     Gespraech gibt es nicht - sonst wird aus dem Nachfragen ein Verhoer,
     und das ist genau der Vorwurf, den der Nutzer am 02.10. erhoben hat
     ("zwei Anlaeufe sind Nachfragen, fuenf sind ein Verhoer").

     Methodisch zaehlt das doppelt: Jede zusaetzliche Nachricht des
     Agenten ist im Vollbild-Arm eine zusaetzliche Unterbrechung der
     Seite. Was die Studie messen will, ist die Beobachtbarkeit - nicht,
     wie gespraechig der Agent ist. */
  /* Zwei Felder mehr, fuer den Waechter aus Stufe 2 (17.11.2026).
     Sie lesen denselben Stand wie die uebrigen - der Waechter legt den
     verworfenen Wert vorher als Ueberlagerung hinein. */
  RUECKFRAGE_ZUSATZ: {
    monat: (p) => {
      const m = p.monat;
      if (!Number.isInteger(m) || m < 1 || m > 12) return null;
      const name = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : String(m);
      return { satz: `Meinst du ${name}?`, chips: [`Ja, ${name}`, "Nein, ein anderer Monat"] };
    },
    anreise: (p) => {
      const roh = String(p.anreise || "");
      const t = roh.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (!t) return null;
      const name = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[+t[2] - 1] : t[2];
      return { satz: `Soll es der ${+t[3]}. ${name} sein?`,
        chips: ["Ja, genau", "Nein, ein anderer Tag"] };
    },
  },

  /* Welches Thema zu welchem Feld gehoert - der Waechter fragt nur dann
     nach, wenn der Fahrplan dieses Thema schon einmal gefragt hat. */
  FELD_THEMA: { monat: "zeit", kinderAlter: "kinderAlter", naechte: "dauer",
    erwachsene: "reisende", kinder: "reisende", anreise: "anreise" },

  RUECKFRAGE_HOECHSTENS: 2,

  verstaendnisRueckfrage(p, lauf) {
    if (!p || !lauf) return null;
    const schon = lauf.rueckversichert || {};
    if (Object.keys(schon).length >= this.RUECKFRAGE_HOECHSTENS) return null;
    /* Die gemeldete Unsicherheit hat Vorrang, aber ihr Fehlen beendet
       die Pruefung nicht mehr (17.11.2026).
       ----------------------------------------------------------------
       Hier stand ein `if (!offen.length) return null` ganz vorn. Damit
       war der Waechter aus Stufe 2 tot: Er haengt hinter der Schleife,
       und ohne gemeldete Unsicherheit - also im Normalfall - wurde sie
       nie erreicht. Gemessen an neun Faellen feuerte keiner. */
    const offen = lauf.unsicher || [];
    for (const feld of offen) {
      if (schon[feld]) continue;
      const bau = this.RUECKFRAGE_FELDER[feld];
      if (!bau) continue;
      const r = bau(p, this);
      if (!r || !r.satz) continue;
      return { feld, satz: r.satz, chips: r.chips || ["Ja, genau"] };
    }
    return this.verworfenRueckfrage(p, lauf, schon);
  },

  /* Der Waechter (Stufe 2, 17.11.2026)
     ------------------------------------------------------------------
     Bens Fall vom 17.11.: Das Modell hatte die Angabe verstanden, der
     Kern verwarf sie, und der Agent stellte dieselbe Frage noch einmal.
     Fuer die Person sieht das aus, als hoere er nicht zu - und genau das
     darf sie nicht merken, weil ihr Vertrauen hier die Messgroesse ist.

     Stufe 1 hat die bekannten Faelle behoben, indem das Modell fuer eine
     Antwort einstehen darf. Dieser Waechter faengt die unbekannten: Wenn
     ein Wert verworfen wurde UND der Fahrplan dasselbe Thema schon
     einmal gefragt hat, wird die Frage nicht wiederholt, sondern der
     verworfene Wert als Frage vorgelegt: "Meinst du Maerz?"

     Zwei Bremsen, beide mit Grund:

     Erst ab dem zweiten Anlauf. Beim ersten Mal ist die Frage frisch,
     da waere eine Rueckfrage kuenstlich. Und ein verworfener Wert kann
     erfunden sein - das ist ja der Sinn des Verwerfens. Ihn gleich beim
     ersten Mal vorzulegen hiesse, eine Erfindung zur Frage zu erheben.

     Nur einmal je Feld, und es zaehlt gegen dieselbe Obergrenze wie die
     uebrigen Rueckfragen (RUECKFRAGE_HOECHSTENS). Sonst wird aus dem
     Waechter ein Verhoer. */
  verworfenRueckfrage(p, lauf, schon = {}) {
    const verworfen = lauf.verworfenWert || {};
    for (const [feld, wert] of Object.entries(verworfen)) {
      if (schon[feld] || wert == null) continue;
      // Steht der Wert inzwischen im Stand, hat sich die Frage erledigt
      if (p[feld] != null && !(Array.isArray(p[feld]) && !p[feld].length)) continue;
      const thema = this.FELD_THEMA[feld];
      if (!thema || (lauf.gefragtWie?.[thema] || 0) < 1) continue;
      const bau = this.RUECKFRAGE_ZUSATZ[feld] || this.RUECKFRAGE_FELDER[feld];
      if (!bau) continue;
      const r = bau({ ...p, [feld]: wert }, this);
      if (!r || !r.satz) continue;
      return { feld, satz: r.satz, chips: r.chips || ["Ja, genau"], ausVerworfen: true };
    }
    return null;
  },

  // Einen verworfenen Wert merken, damit der Waechter ihn vorlegen kann
  /* Regel "nie still verwerfen" (26.11.2026, Ben): "Wenn das Modell etwas
     meldet, was thematisch richtig ist, darf das nie einfach nur ignoriert
     werden ... dann muss immer eine Rueckfrage kommen." Gilt fuer einfache
     Felder, deren Wert man in der Nachricht wiederfindet. Die Rueckfrage
     stellt bestaetigungRueckfrage ("Habe ich dich richtig verstanden: ...?"). */
  NETZ_FELDER: ["monat", "naechte", "mindestGrad", "maxPreis", "budgetGesamt", "flugAb", "flugKlasse", "verpflegung", "typ", "flug", "erwachsene", "kinder"],
  NETZ_WORT: {
    flugKlasse: { economy: /economy|eco\b/i, premium: /premium/i, business: /business/i },
    verpflegung: { ohne: /ohne (verpflegung|essen)|selbstversorg/i, fruehstueck: /fr(ü|ue)hst(ü|ue)ck/i, halb: /halbpension|\bhp\b/i, voll: /vollpension|\bvp\b/i, ai: /all[\s-]?in/i },
    typ: { hotel: /hotel/i, apartment: /ferienwohnung|apartment|wohnung|fewo/i },
    flug: { true: /mit flug|flug dazu|fliegen/i, false: /ohne flug|kein(en)? flug|nur (das |die )?(hotel|unterkunft)/i },
  },
  netzPruefen(kern, p, roh) {
    if (!roh || !Object.keys(roh).length) return;
    const l = kern.lauf;
    if (l.datumWiderspruch || l.spanneOffen) return;
    const text = String((l.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "");
    const MON = ["januar", "februar", "m(ä|ae)rz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
    const steht = (f, w) => {
      // Verneint genannt zaehlt nicht (27.11.2026): nach "kein All Inclusive" fragte das Netz "All Inclusive?"
      const frei = (re) => re.test(text) && (((f === "flug" && w === false) || (f === "verpflegung" && w === "ohne")) || !this.wortVerneint(text, re));
      if (f === "monat") return frei(new RegExp(`\\b(${MON[w - 1]})`, "i"));
      if (typeof w === "number") return frei(new RegExp(`(^|[^0-9])${w}([^0-9]|$)`));
      if (f === "flugAb") return frei(new RegExp(String(w).replace(/ü/g, "(ü|ue)"), "i"));
      const r0 = this.NETZ_WORT[f]?.[String(w)];
      return !!r0 && frei(r0);
    };
    for (const [f, w] of Object.entries(roh)) {
      if (JSON.stringify(p[f] ?? null) === JSON.stringify(w)) continue;
      if (f === "maxPreis" && p.budgetGesamt === w) continue;
      if (f === "budgetGesamt" && p.maxPreis === w) continue;
      if (!steht(f, w)) continue;
      // Die Zahl muss auch die richtige Sache sein (sonst fragt der Kern Unsinn: "wir sind 20 Leute" -> 20 Grad?)
      if (f === "mindestGrad" && /leute|person|erwachsen|kind|n(ä|ae)cht|€|euro|jahre|zimmer/i.test(text)) continue;
      if ((f === "maxPreis" || f === "budgetGesamt") && this.betragAusText(text) !== w) continue;
      if (f === "naechte" && (!(w >= 1 && w <= this.SEITE.naechteMax) || (!/n(ä|ae)cht|tag|woche/i.test(text) && !(/^\s*\d+\s*$/.test(text) && [l.gefragt, l.gefragtVorher].includes("dauer"))))) continue;
      if (f === "maxPreis" && !(w >= 10 && w <= 5000)) continue;
      this.merkeVerworfen(kern, f, w);
      kern.notieren("netz_verworfen", { feld: f, wert: w });
    }
  },

  merkeVerworfen(kern, feld, wert) {
    if (wert == null) return;
    (kern.lauf.verworfenWert ||= {})[feld] = wert;
    // In welchem Zug - die Bestaetigungsfrage gilt nur fuer diesen (22.11.2026)
    (kern.lauf.verworfenZug ||= {})[feld] = kern.lauf.zugSeit || kern.lauf.runde || true;
  },

  /* Nachfragen statt still verwerfen (22.11.2026).
     ------------------------------------------------------------------
     Ben: "Wenn der Kern nicht sicher pruefen kann, ob das stimmt, was vom
     Modell kommt, dann soll nochmal die Nachfrage kommen." Bisher fiel ein
     Wert ohne Beleg still weg, und die Frage kam noch einmal - obwohl das
     Modell oft richtig verstanden hatte. Jetzt fragt der Kern nach, mit
     dem Wert: "Habe ich dich richtig verstanden: ...?", Knopf "Ja, genau"
     setzt ihn, "Nein, anders" setzt nichts. Regeln:
       - nur fuer Ziel, Auswahl, Ausschluss, Reisende, Kinderalter, Anreise
       - nur, was in DIESEM Zug verworfen wurde
       - nur, was in sich moeglich ist (Region im Katalog, mind. ein
         Erwachsener, Alter 0-17, Tag 1-31)
       - je Wert hoechstens einmal. */
  /* Regionen vergleichen statt alle oeffnen (22.11.2026).
     ------------------------------------------------------------------
     Ben: Der Vergleich (Regionsfilter raus, sichtbar suchen) ist gut - aber
     danach muss der Agent sagen, was er gefunden hat, und die Auswahl
     ermoeglichen, statt einfach auf alle Regionen zu gehen. Der Kern merkt
     sich die Auswahl davor; nach der Suche fragt regionWahlRueckfrage. */
  regionVergleichStarten(kern, p) {
    if (!kern?.lauf || (kern.lauf.regionVergleich && !kern.lauf.regionVergleich.gefragt)) return;
    const vorher = p.zielId ? [p.zielId] : (p.zieleAuswahl || []).slice();
    if (!vorher.length) return;
    kern.lauf.regionVergleich = { vorher, zielOffen: !!p.zielOffen, gefragt: false };
    kern.notieren("region_vergleich_gestartet", { vorher });
  },

  regionWahlRueckfrage(p, lauf, { sofort = false } = {}) {
    const rv = lauf?.regionVergleich;
    if (!rv || rv.gefragt) return null;
    // Erst nach der Suche ueber alle Regionen
    if (!sofort && (!lauf.gesuchtMit || lauf.gesuchtMit !== this.eckdatenSchluessel(p))) return null;
    const name = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null) || id;
    const typ = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.typ : null);
    const zahl = (id) => { try { return this.katalogTreffer({ ...p, zielId: id, zieleAuswahl: [] }, this.filterAusStand({ ...p, zielId: id, zieleAuswahl: [] })).length; } catch { return 0; } };
    const kandidaten = (typeof ZIELE !== "undefined" ? ZIELE : []).map((z) => z.id)
      .filter((id) => !rv.vorher.includes(id) && !(p.zieleAus || []).includes(id))
      /* Erst Aehnliches (25.11.2026): Wer Mallorca will, bekam Island und
         Suedtirol angeboten, weil es dort mehr Hotels gibt. */
      .map((id) => ({ id, n: zahl(id), gleich: rv.vorher.some((v) => typ(v) && typ(v) === typ(id)) ? 1 : 0 }))
      .filter((x) => x.n > 0).sort((a, b) => b.gleich - a.gleich || b.n - a.n).slice(0, 3);
    if (!kandidaten.length) return null;
    rv.gefragt = true;
    const art = (n) => this.artZahl(n, p);
    const temp = (id) => { const z = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id] : null; try { return z && typeof grad === "function" && p.monat ? grad(z, p.monat) : null; } catch { return null; } };
    const teile = kandidaten.map((k) => { const t = temp(k.id); return `${name(k.id)} (${art(k.n)}${t != null ? `, ${t} Grad` : ""})`; });
    const liste = teile.length > 1 ? `${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}` : teile[0];
    const vorherNamen = rv.vorher.map(name);
    const vorherText = vorherNamen.length > 1 ? `${vorherNamen.slice(0, -1).join(", ")} und ${vorherNamen[vorherNamen.length - 1]}` : vorherNamen[0];
    const wirkung = {}, chips = [];
    for (const k of kandidaten) { const c = `${name(k.id)} dazu`; chips.push(c); wirkung[c] = { zieleAuswahl: [...rv.vorher, k.id], zielId: null, zielOffen: false }; }
    chips.push("Alle Regionen"); wirkung["Alle Regionen"] = { zielId: null, zieleAuswahl: [], zielOffen: true };
    const bleiben = `Bei ${vorherText} bleiben`;
    chips.push(bleiben);
    wirkung[bleiben] = rv.vorher.length === 1 ? { zielId: rv.vorher[0], zieleAuswahl: [], zielOffen: false } : { zieleAuswahl: rv.vorher.slice(), zielId: null, zielOffen: false };
    return { grund: "region_wahl", thema: "ziel", satz: `Ohne die Festlegung auf ${vorherText} passen diese Regionen zu deinen übrigen Vorgaben: ${liste}. Möchtest du davon welche in deine Auswahl aufnehmen?`,
      chips, wirkung, kandidaten: kandidaten.map((k) => k.id) };
  },

  bestaetigungRueckfrage(p, lauf) {
    if (!p || !lauf || !(lauf.verworfenWert || lauf.zielKonflikt || lauf.leseKonflikt || lauf.grundlageFrage || lauf.reisendeFrage || lauf.kandidatFrage || lauf.gruppeZuGross || lauf.nurHotelsFrage || lauf.flugWunschKern || lauf.haustierKern || (lauf.ausschlussKern || []).length)) return null;
    const jetzt = lauf.zugSeit || lauf.runde || true;
    const frisch = (f) => lauf.verworfenWert?.[f] != null && (lauf.verworfenZug || {})[f] === jetzt;
    const schonGefragt = (schl) => !!(lauf.bestaetigtGefragt || {})[schl];
    const name = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null);
    const liste = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} oder ${xs[xs.length - 1]}` : xs[0]);
    const JA = "Ja", NEIN = "Nein: ...";
    // Zweimal Nein zum selben Thema: nicht weiter raten, der Fahrplan fragt mit festen Chips
    const genugNein = (thema) => ((lauf.neinZahl || {})[thema] || 0) >= 2;
    /* Nur, was die Nachricht wenigstens anspricht - sonst fragt der Kern
       nach Werten, die das Modell sich selbst erschlossen hat (z. B. die
       kalten Regionen, die eine neue Gradgrenze gerade ausgeschlossen hat). */
    const letzte = String((lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "");
    const genannt = (id) => this.regionGenannt({ gespraech: [{ role: "user", content: letzte }] }, id);
    // Logik: ein Wunsch ohne Ablehnung, ein Ausschluss nur mit Ablehnung
    const verneint = (typeof Kern !== "undefined" && Kern.AUSSCHLUSS_WORT ? Kern.AUSSCHLUSS_WORT
      : /\b(nicht|kein|keine|keinen|ohne|au(ß|ss)er|raus|weglassen|streich)\b/i).test(letzte);
    const hatZahl = /\d|\b(ein|eine|zwei|drei|vier|fünf|fuenf|sechs)\b/i.test(letzte);
    const PERSONWORT = /\b(ich|wir|mein\w*|freund\w*|partner\w*|frau|mann|sohn|tochter|kind\w*|baby|eltern|mutter|vater|oma|opa|bruder|schwester|familie|allein\w*|zu zweit|zu dritt|erwachsen\w*|person\w*)\b/i;
    const bau = (schl, frage, werte, thema) => {
      if (schonGefragt(schl) || genugNein(thema)) return null;
      return { grund: "bestaetigen", schluessel: schl, thema, satz: `Habe ich dich richtig verstanden: ${frage}?`,
        chips: [JA, NEIN], wirkung: { [JA]: werte, [NEIN]: {} } };
    };
    const zb = lauf.zielBedeutung;
    if (zb && zb.zug === lauf.zugSeit && name(zb.id) && !verneint && frisch("ziel") && p.zielId !== zb.id) {
      const r = bau(`ziel:${zb.id}`, `Du möchtest nach ${name(zb.id)}`, { zielId: zb.id, zielOffen: false, zieleAuswahl: [] }, "ziel");
      if (r) return r;
    }
    // Ein Wert, dessen Anhalt unklar ist (GRUNDLAGE)
    const gf = lauf.grundlageFrage;
    if (gf && gf.zug === lauf.zugSeit) {
      const r = bau(`grundlage:${gf.feld}:${gf.wert}`, `${this.wertWort(gf.feld, gf.wert).replace(/^(Ab|Bis|Mit|Ohne) /, (x) => x.toLowerCase())}`, { [gf.feld]: gf.wert }, gf.thema);
      if (r) return r;
    }
    // Auswahl / einzelnes Ziel
    for (const f of ["zieleAuswahl", "ziel"]) {
      if (!frisch(f) || verneint) continue;
      const ids = (Array.isArray(lauf.verworfenWert[f]) ? lauf.verworfenWert[f] : [lauf.verworfenWert[f]]).filter((id) => name(id) && genannt(id));
      if (!ids.length) continue;
      const neu = ids.filter((id) => !(p.zieleAuswahl || []).includes(id) && p.zielId !== id);
      if (!neu.length) continue;
      const alle = [...new Set([...(p.zieleAuswahl || []), ...ids])];
      const werte = alle.length > 1 ? { zieleAuswahl: alle, zielId: null, zielOffen: false } : { zielId: alle[0], zielOffen: false };
      const r = bau(`ziel:${alle.join(",")}`, `Du möchtest nach ${liste(alle.map(name))}`, werte, "ziel");
      if (r) return r;
    }
    // Kern und Modell lesen dieselbe Antwort verschieden (ABSPRACHE, 25.11.2026)
    const lk = lauf.leseKonflikt;
    if (lk && lk.zug === lauf.zugSeit) {
      const schl = `lesen:${lk.feld}:${lk.kern}:${lk.modell}`, A = this.wertWort(lk.feld, lk.modell), B = this.wertWort(lk.feld, lk.kern);
      if (!schonGefragt(schl) && A !== B) {
        return { grund: "bestaetigen", schluessel: schl, thema: lk.thema, satz: `Kurz zur Sicherheit: ${A} oder ${B.replace(/^(Ab|Bis|Mit|Ohne|Nach|Ein|Eine|Keine|Nur|Auch) /, (x) => x.toLowerCase())}?`,
          chips: [A, B], wirkung: { [A]: { [lk.feld]: lk.modell }, [B]: { [lk.feld]: lk.kern } } };
      }
    }
    /* Der Kern hat etwas gelesen, das Modell nichts geliefert (27.11.2026):
       nicht still uebernehmen, sondern fragen. Gilt fuer den Notnagel in
       `absprache`, fuer "Thema gemeldet, Wert vergessen" und fuer die
       Flugwuensche und das Haustier, die der Kern nur noch vergleicht. */
    const gz = lauf.gruppeZuGross;
    if (gz && gz.zug === lauf.zugSeit && !schonGefragt(`gruppe:${gz.zahl}`)) {
      return { grund: "gruppe_zu_gross", schluessel: `gruppe:${gz.zahl}`, thema: "reisende",
        satz: `Über Voyara kann ich für höchstens ${this.MAX_REISENDE_HOTEL} Personen suchen (Hotels mit mehreren Zimmern, Ferienwohnungen bis ${this.MAX_REISENDE} Personen), ihr wärt ${gz.zahl}. Für wie viele Personen soll ich suchen?`, chips: [] };
    }
    const nh = lauf.nurHotelsFrage;
    if (nh && nh.zug === lauf.zugSeit && !schonGefragt(`nurhotels:${nh.zahl}`)) {
      const JA_H = "Ja, nur Hotels", NEIN_H = "Nein, weniger Personen";
      return { grund: "bestaetigen", schluessel: `nurhotels:${nh.zahl}`, thema: "art",
        satz: `Ferienwohnungen gibt es auf Voyara nur bis ${this.MAX_REISENDE} Personen. Für ${nh.zahl} Personen kann ich Hotels mit mehreren Zimmern suchen. Soll ich nur nach Hotels suchen?`,
        chips: [JA_H, NEIN_H], wirkung: { [JA_H]: { typ: "hotel", artGenannt: true, artEgal: false }, [NEIN_H]: { personen: null, erwachsene: null, kinder: null, kinderAlter: null } } };
    }
    const kf = lauf.kandidatFrage;
    if (kf && kf.zug === lauf.zugSeit) {
      const teile = this.werteSatz(kf.werte);
      if (teile) { const r = bau(`kandidat:${JSON.stringify(kf.werte)}`, teile, kf.werte, kf.thema); if (r) return r; }
    }
    const fw = lauf.flugWunschKern;
    if (fw && p.flug) {
      const offen = Object.fromEntries(Object.entries(fw).filter(([f, w]) => p[f] !== w));
      const teile = Object.keys(offen).length ? this.werteSatz(offen) : null;
      if (teile) { const r = bau(`flugwunsch:${JSON.stringify(offen)}`, teile, offen, "flug"); if (r) return r; }
    }
    if (lauf.haustierKern && !(p.ausstattung || []).includes("petsAllowed")) {
      const r = bau("haustier", "Ihr reist mit Haustier, das Haus soll Haustiere erlauben", { ausstattung: [...new Set([...(p.ausstattung || []), "petsAllowed"])] }, "wuensche");
      if (r) return r;
    }
    /* Kern und Modell lesen dieselbe Region gegenteilig (24.11.2026): nicht
       einer gewinnt, sondern die Person entscheidet. */
    const zk = lauf.zielKonflikt;
    if (zk && zk.zug === lauf.zugSeit && name(zk.id) && !schonGefragt(`konflikt:${zk.id}`)) {
      const n = name(zk.id), dabei = `${n} dabei`, ohne = `Ohne ${n}`;
      const aus = (p.zieleAus || []).filter((id) => id !== zk.id);
      const alle = [...new Set([...(p.zieleAuswahl || []), zk.id])];
      return { grund: "bestaetigen", schluessel: `konflikt:${zk.id}`, thema: "ziel",
        satz: `Kurz zur Sicherheit: Soll ${n} in deiner Suche dabei sein oder nicht?`, chips: [dabei, ohne],
        wirkung: { [dabei]: { zieleAus: aus, ...(alle.length > 1 ? { zieleAuswahl: alle, zielId: null } : { zielId: zk.id }), zielOffen: false },
          [ohne]: { zieleAus: [...new Set([...aus, zk.id])] } } };
    }
    /* Ausschluss in einem laengeren Satz (28.11.2026): Der Kern hat ihn
       gelesen, das Modell hat ihn nicht gemeldet. Nicht still setzen,
       sondern fragen. Reine Saetze ("nicht nach Kreta") setzt der Kern selbst. */
    const ak = (lauf.ausschlussKern || []).filter((id) => name(id) && !(p.zieleAus || []).includes(id));
    if (ak.length) {
      const aus = [...new Set([...(p.zieleAus || []), ...ak])];
      const werte = { zieleAus: aus };
      if (p.zielId && ak.includes(p.zielId)) Object.assign(werte, { zielId: null, zielOffen: true });
      if ((p.zieleAuswahl || []).some((id) => ak.includes(id))) werte.zieleAuswahl = p.zieleAuswahl.filter((id) => !ak.includes(id));
      const r = bau(`auskern:${ak.join(",")}`, `${liste(ak.map(name)).replace(" oder ", " und ")} soll${ak.length > 1 ? "en" : ""} nicht in die Suche`, werte, "ziel");
      if (r) return r;
    }
    if (frisch("zieleAus") && verneint) {
      const ids = (Array.isArray(lauf.verworfenWert.zieleAus) ? lauf.verworfenWert.zieleAus : []).filter((id) => name(id) && !(p.zieleAus || []).includes(id) && genannt(id)
        && !(p.zieleAuswahl || []).includes(id) && p.zielId !== id);
      if (ids.length) {
        const r = bau(`aus:${ids.join(",")}`, `${liste(ids.map(name))} soll${ids.length > 1 ? "en" : ""} nicht in die Suche`,
          { zieleAus: [...new Set([...(p.zieleAus || []), ...ids])] }, "ziel");
        if (r) return r;
      }
    }
    // Zwei Lesungen, zwei Ergebnisse (26.11.2026, Absicherung.nachlesenAbwarten)
    const rf = lauf.reisendeFrage;
    if (rf && rf.zug === lauf.zugSeit) {
      const r = bau(`reisende:${rf.e}+${rf.k}`, `Ihr seid ${rf.e} ${rf.e === 1 ? "Erwachsener" : "Erwachsene"} und ${rf.k === 0 ? "keine Kinder" : rf.k === 1 ? "ein Kind" : `${rf.k} Kinder`}`,
        { erwachsene: rf.e, kinder: rf.k, personen: rf.e + rf.k }, "reisende");
      if (r) return r;
    }
    // Reisende
    if (["erwachsene", "kinder", "personenGesamt"].some(frisch) && (hatZahl || PERSONWORT.test(letzte))) {
      const v = lauf.verworfenWert;
      const e = frisch("erwachsene") ? Number(v.erwachsene) : (p.erwachsene ?? null);
      const k = frisch("kinder") ? Number(v.kinder) : (p.kinder ?? 0);
      // Mehr, als die Seite kann: nicht bestaetigen lassen, sondern die Grenze sagen (29.11.2026)
      if (Number.isInteger(e) && Number.isInteger(k) && e + k > this.MAX_REISENDE_HOTEL && !schonGefragt(`gruppe:${e + k}`)) {
        return { grund: "gruppe_zu_gross", schluessel: `gruppe:${e + k}`, thema: "reisende",
          satz: `Über Voyara kann ich für höchstens ${this.MAX_REISENDE_HOTEL} Personen suchen (Hotels mit mehreren Zimmern, Ferienwohnungen bis ${this.MAX_REISENDE} Personen), ihr wärt ${e + k}. Für wie viele Personen soll ich suchen?`, chips: [] };
      }
      if (Number.isInteger(e) && e >= 1 && e <= 99 && Number.isInteger(k) && k >= 0 && k <= 12
        && !(e === p.erwachsene && k === (p.kinder ?? 0))) {
        const r = bau(`reisende:${e}+${k}`, `Ihr seid ${e} ${e === 1 ? "Erwachsener" : "Erwachsene"} und ${k === 0 ? "keine Kinder" : k === 1 ? "ein Kind" : `${k} Kinder`}`,
          { erwachsene: e, kinder: k, personen: e + k }, "reisende");
        if (r) return r;
      }
    }
    if (frisch("kinderAlter") && /\d/.test(letzte)) {
      const alter = (Array.isArray(lauf.verworfenWert.kinderAlter) ? lauf.verworfenWert.kinderAlter : []).map(Number);
      // Nur Alter vorschlagen, die wirklich dastehen - sonst offen fragen (24.11.2026)
      const da = (letzte.match(/\d+/g) || []).map(Number);
      if (alter.length && alter.every((x) => da.includes(x)) && alter.every((x) => Number.isInteger(x) && x >= 0 && x <= 17) && !(p.kinderAlter || []).length) {
        const r = bau(`alter:${alter.join(",")}`, alter.length === 1 ? `Das Kind ist ${alter[0]} Jahre alt` : `Die Kinder sind ${liste(alter.map(String)).replace(" oder ", " und ")} Jahre alt`,
          { kinderAlter: alter }, "kinderAlter");
        if (r) return r;
      }
    }
    if (frisch("anreise") && !p.anreise && (hatZahl || this.festerTag(letzte))) {
      const m = String(lauf.verworfenWert.anreise).match(/^\d{4}-(\d{2})-(\d{2})$/);
      const fw = this.flexWahl(p);
      if (m && fw && Number(m[1]) === p.monat) {
        const tag = Number(m[2]);
        const letzter = new Date(fw.jahr, p.monat, 0).getDate();
        if (tag >= 1 && tag <= letzter) {
          const iso = `${fw.monat}-${String(tag).padStart(2, "0")}`;
          const r = bau(`anreise:${iso}`, `Ihr wollt am ${tag}. ${typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : ""} anreisen`, { anreise: iso }, "anreise");
          if (r) return r;
        }
      }
    }
    {
      // Das Netz: einfache Felder (siehe netzPruefen) - zuletzt, damit genauere Rueckfragen vorgehen
      const jetztN = lauf.zugSeit || lauf.runde || true;
      for (const f of ["monat", "naechte", "mindestGrad", "maxPreis", "budgetGesamt", "flugAb", "flugKlasse", "verpflegung", "typ", "flug"]) {
        const w = lauf.verworfenWert?.[f];
        if (w == null || (lauf.verworfenZug || {})[f] !== jetztN || JSON.stringify(p[f] ?? null) === JSON.stringify(w)) continue;
        if (lauf.tagUnklar || (lauf.grundlageFrage && lauf.grundlageFrage.zug === lauf.zugSeit) || (lauf.leseKonflikt && lauf.leseKonflikt.zug === lauf.zugSeit)) break;
        const schl = `netz:${f}:${w}`;
        if ((lauf.bestaetigtGefragt || {})[schl]) continue;
        const THEMA = { monat: "zeit", naechte: "dauer", mindestGrad: "ziel", maxPreis: "preis", budgetGesamt: "preis", flugAb: "flugAb", flugKlasse: "flugKlasse", verpflegung: "verpflegung", typ: "art", flug: "flug" };
        const wort = (f === "mindestGrad" ? `${p.richtung === "kalt" ? "höchstens" : "mindestens"} ${w} Grad` : this.wertWort(f, w))
          .replace(/^(Ab|Bis|Mit|Ohne|Ein|Eine) /, (x) => x.toLowerCase());
        const werte = { [f]: w };
        if (f === "mindestGrad" && typeof Politik !== "undefined") {
          const th = (Politik.THEMEN || []).find((t) => t.id === p.richtung);
          if (th) werte.zieleErlaubt = this.regionenFuerRichtung(th, { ...p, mindestGrad: w }, { genau: true });
        }
        return { grund: "bestaetigen", schluessel: schl, thema: THEMA[f], satz: `Habe ich dich richtig verstanden: ${wort}?`,
          chips: ["Ja", "Nein: ..."], wirkung: { Ja: werte, "Nein: ...": {} } };
      }
    }
    return null;
  },

  // Hat die Person einen Tag genannt? "am 5.", "5. Nov.", "5. November",
  // "vom 12. bis 26.", "2026-11-05" oder nur "5." als ganze Antwort
  /* Ein genannter Tag.
     ------------------------------------------------------------------
     Zwei Luecken, gefunden am 29.09.2026 an dem Satz "boah gerne
     spaetestens am 03.12": Die fuehrende Null ("03") fiel durch, weil
     der Tag mit [1-9] begann, und der Monat brauchte einen Punkt
     dahinter ("12." statt "12"). Der Satz enthielt damit fuer den Kern
     kein Datum - also galt er als Abgabe, der Kern waehlte selbst einen
     Monat, und die Frage nach der Zeit kam ein zweites Mal.

     Jetzt: fuehrende Null erlaubt, Punkt hinter dem Monat optional, und
     Fristwoerter ("bis", "vor dem", "nach dem") zaehlen wie "am". */
  TAG: /\b(0?[1-9]|[12]\d|3[01])\.\s*(jan|feb|mär|maer|apr|mai|jun|jul|aug|sep|okt|nov|dez|(0?[1-9]|1[0-2])\.?)|\b(am|ab dem|ab|vom|den|bis|bis zum|vor dem|nach dem)\s+(0?[1-9]|[12]\d|3[01])\b|\d{4}-\d{2}-\d{2}|^\s*(0?[1-9]|[12]\d|3[01])\.?\s*$|^\s*(ja[,\s]+)?(0?[1-9]|[12]\d|3[01])\.?[,\s]+(wie gesagt|bitte|gern(e)?|genau|ok(ay)?|danke)[\s.!]*$/i,

  // Schluessel der Eckdaten - aendert er sich, muss neu gesucht werden
  eckdatenSchluessel(p) {
    return JSON.stringify([p.zielId || null, p.richtung || null, p.monat || null, p.von || null, p.bis || null, p.naechte || null,
      p.erwachsene ?? null, p.kinder ?? null, p.kinderAlter || [], this.seitenTyp(p), p.flug ?? null, p.flugAb || null, p.flugKlasse || null]);
  },

  // Schluessel der Vorgaben fuer eine Vorlage - gleiche Vorgaben, keine
  // zweite Vorlage derselben Haeuser
  vorlageSchluessel(p) {
    return this.eckdatenSchluessel(p) + this.filterSchluessel(p) + JSON.stringify([p.sortierung || null]);
  },

  /* Was in der Filterspalte steht.
     ------------------------------------------------------------------
     Am 27.09.2026 sagte jemand "am liebsten eins, das gerade im
     Angebot ist". Der Agent nahm es auf, schrieb es in seine
     Filterliste - und sagte im selben Zug "die Filter stehen jetzt so
     auf der Seite", waehrend der Angebotsschalter aus war und 184
     Haeuser dastanden.

     Der Grund: Ob neu gesucht wird, entschied allein der
     Eckdatenschluessel (Ziel, Zeit, Gruppe, Flug). Ein neuer Filter kam
     darin nicht vor, also galt die alte Suche weiter. Jetzt gibt es
     einen zweiten Schluessel fuer genau die Felder, die in der Spalte
     landen - aendert sich einer, stimmt die Seite nicht mehr. */
  filterSchluessel(p) {
    // Die Himmelsrichtung gehoert dazu, seit sich mehrere Regionen
    // gleichzeitig anhaken lassen - sie steht dann in der Spalte
    return JSON.stringify([p.maxPreis || null, p.maxStrand ?? null, p.mindestbewertung || null, p.mindestSterne || null,
      (p.kriterien || []).map((k) => k.id), p.ausstattung || [], p.verpflegung || null,
      p.wlanInklusive || false,
      // Das Budget fuer die Unterkunft ist ein Filter wie der Nachtpreis:
      // aendert es sich, wird neu gesucht (22.11.2026)
      p.budgetGesamt || null,
      /* Die Regionen nach der gemeinsamen Regel (21.11.2026): Vorher standen
         hier nur festes Ziel und Richtung - eine geaenderte Auswahl ("Malle
         noch dazu") oder eine abgelehnte Region ("nicht Lissabon") bemerkte
         der Kern nicht, filterte nicht neu und hielt die Liste fuer aktuell. */
      this.zielListe(p).slice().sort()]);
  },

  /* Der Fahrplan (Fassung 3, 20.09.2026 nachts, nach dem dritten Gespraech
     mit dem Nutzer):
     Kern: zeit, reisende (+kinderAlter), ziel (warm/kalt/Ziel), art.
     Dann die Frage "schon mal schauen oder noch Eckdaten klaeren?" (weiter).
     klaeren: dauer, flug, flugAb, dann die Suche. schauen: sofort die Suche
     (Dauer notfalls eine Woche). Nach der Suche die Lage, dann die Frage
     "selbst schauen oder drei raussuchen?" (vorgehen). Bei top3 folgen
     dauer, flug, flugAb (falls offen), preis, wuensche - dann die Vorlage.
     Bei selbst stehen die Filter, Ruhe. */
  /* Der Stand wird glattgezogen, bevor daraus etwas folgt.
     ------------------------------------------------------------------
     Am 28.09.2026 baute der Kern die Frage "Sind von den 1 Kinder
     dabei?" - aus einem Stand, den es nicht geben kann: eine Person,
     Aufteilung unbekannt. Der Fehler war nicht der Satz, sondern der
     Stand. Ich hatte ihn in stand_merken repariert, aber der Fahrplan
     bekommt seinen Stand auch aus dem Speicher einer alten Sitzung oder
     aus einem Werkzeug - und rechnete dort weiter mit dem Widerspruch.

     Deshalb steht die Rechnung jetzt hier, am Eingang: Was sich aus dem
     Stand zwingend ergibt, wird eingetragen, bevor eine Frage daraus
     wird. Das ist kein Verstehen und gehoert deshalb nicht zum Modell -
     es ist Arithmetik, und die ist in beiden Richtungen eindeutig. */
  stimmigMachen(p) {
    if (!p) return p;
    const e = p.erwachsene, k = p.kinder, ges = p.personen;
    // Zwei von dreien ergeben den dritten
    if (ges != null && k != null && e == null) p.erwachsene = Math.max(1, ges - k);
    else if (ges != null && e != null && k == null) p.kinder = Math.max(0, ges - e);
    else if (e != null && k != null && ges == null) p.personen = e + k;
    // Eine Person reist ohne Mitreisende - da ist nichts aufzuteilen
    if (p.personen === 1 && (p.erwachsene == null || p.kinder == null)) { p.erwachsene = 1; p.kinder = 0; }
    if (p.kinder === 0) p.kinderAlter = [];
    if (p.kinder > 0 && (p.kinderAlter || []).length > p.kinder) p.kinderAlter = p.kinderAlter.slice(0, p.kinder);
    for (const w of this.zeitWidersprueche(p, true)) (p.widersprueche ||= []).push(w);
    return p;
  },

  /* Ein Stand, der sich selbst widerspricht.
     ==================================================================
     Gemeldet am 02.10.2026: In der Uebersicht stand gleichzeitig "Zeit
     Juni", "Daten 01.11. bis 08.11." und "Dauer 7 Nächte", obwohl der
     Chat "12 Nächte merke ich mir" gesagt hatte. Der Nutzer: "Das mit
     dem November ist echt sehr komisch. Im Filter steht tatsaechlich
     Juni, und man kann auch nur die Juni-Tage auswaehlen. Ich glaube,
     das November ist einfach halluziniert."

     Er hat recht: Der Monat wird aus `p.monat` gerechnet, von dort kann
     kein November kommen. Es war ein Wert, den das Modell geliefert hat
     und den niemand gegen den Rest gehalten hat. Danach passte der
     Anreisetag zu keinem Flugtag, das Werkzeug meldete denselben Fehler
     wieder und wieder, und die Buchung kam nicht mehr weiter.

     `stimmigMachen` zog bisher nur Erwachsene, Kinder und Personen
     glatt. Zeitangaben wurden gar nicht gegeneinander geprueft. Jetzt
     schon, und zwar bei jedem Fahrplan:

       - Ein Zeitraum oder Anreisetag ausserhalb des gemerkten Monats
         faellt weg. Der Monat bleibt: Den hat die Person genannt.
       - Stimmt die Dauer nicht zum Zeitraum, gilt die Angabe der Person
         (`vonPerson.naechte`) und das Ende wird neu gerechnet. Hat sie
         nichts gesagt, gilt der Zeitraum.

     `reparieren=false` liefert die Widersprueche, ohne etwas zu aendern -
     damit prueft die Kernpruefung ueber tausende Staende. */
  zeitWidersprueche(p, reparieren = false) {
    const raus = [];
    if (!p) return raus;
    const monatVon = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d.getMonth() + 1; };
    /* Ein Tag der Person schlaegt den Monat (04.10.2026).
       --------------------------------------------------------------
       Gemeldet: Der Anreisetag war geklaert und verschwand - diese Stelle
       loeschte still jeden Tag, der nicht im gemerkten Monat lag. Jetzt:
       - Hat die Person den Tag genannt, nicht aber den Monat, zieht der
         Monat dem Tag nach.
       - Hat sie beides genannt, bleibt beides stehen, und der Kern fragt
         nach (zeitKonflikt) - geloescht wird nichts, was sie gesagt hat.
       - Nur ein Tag, der NICHT von ihr kommt, faellt weg. */
    if (reparieren) delete p.zeitKonflikt;
    const tagVonPerson = (feld) => !!(p.vonPerson && (p.vonPerson[feld] || (feld === "von" && p.vonPerson.anreise)));
    const monatVonPerson = !!p.vonPerson?.monat;
    for (const feld of ["von", "anreise"]) {
      if (!p.monat || !p[feld]) continue;
      const m = monatVon(p[feld]);
      if (!m || m === p.monat) continue;
      raus.push({ art: feld === "von" ? "zeitraum_ausserhalb_monat" : "anreise_ausserhalb_monat", monat: p.monat, [feld]: p[feld] });
      if (!reparieren) continue;
      if (tagVonPerson(feld) && !monatVonPerson) { p.monat = m; }
      else if (tagVonPerson(feld) && monatVonPerson) { p.zeitKonflikt = { tag: p[feld], monat: p.monat }; }
      else if (feld === "von") { delete p.von; delete p.bis; p.flexibel = true; }
      else delete p.anreise;
    }
    if (p.von && p.bis) {
      const n = Math.round((new Date(p.bis) - new Date(p.von)) / 86400000);
      if (Number.isFinite(n) && p.naechte && n !== p.naechte) {
        raus.push({ art: "dauer_passt_nicht", naechte: p.naechte, zeitraum: n });
        if (reparieren) {
          if (p.vonPerson?.naechte) {
            const ab = new Date(p.von);
            if (!Number.isNaN(ab.getTime())) p.bis = new Date(ab.getTime() + p.naechte * 86400000).toISOString().slice(0, 10);
          } else if (n > 0 && n < 60) p.naechte = n;
        }
      }
    }
    if (p.anreise && p.von && p.anreise !== p.von) {
      raus.push({ art: "anreise_neben_zeitraum", anreise: p.anreise, von: p.von });
      if (reparieren && !p.vonPerson?.anreise) p.anreise = p.von;
    }
    return raus;
  },

  fahrplan(p, lauf = {}) {
    this.stimmigMachen(p);
    const b = lauf.besprochen || {};
    const kinderAlterOk = p.kinder == null || p.kinder === 0 || (p.kinderAlter || []).length >= p.kinder;
    // Stehen Dauer und Flug schon fest, gibt es nichts mehr zu klaeren. Die
    // Frage "schon mal schauen oder noch Eckdaten klaeren?" waere dann eine
    // Warteschleife - sie kam im Test, nachdem die Person alles in einem
    // Satz gesagt hatte.
    const alleEckdaten = !!p.naechte && p.flug != null
      && (!p.flug || !!p.flugAb);
    const fertig = {
      zeit: !!p.monat || !!(p.von && p.bis),
      reisende: p.erwachsene != null && p.kinder != null,
      kinderAlter: kinderAlterOk,
      /* Auch eine ausdrueckliche Auswahl beantwortet die Zielfrage
         (21.11.2026). "Malle noch dazu nehmen" legte eine Auswahl an und
         loeschte Richtung und zielOffen - danach galt das Ziel als offen,
         und die Frage kam immer wieder, egal was die Person antwortete. */
      ziel: !!p.zielId || !!p.zielOffen || !!p.richtung || (p.zieleAuswahl || []).length > 0,
      art: !!p.artGenannt || !!p.artEgal,
      // weiter und beratung werden nicht mehr gefragt: Die eine Frage nach
      // der Lage (vorgehen) ersetzt beide. Sie bleiben im Stand, weil
      // Ableitungen und Auswertung sie lesen.
      weiter: true,
      dauer: !!p.naechte,
      flug: p.flug != null,
      /* Mit mehreren genannten Flughaefen ist die Frage noch offen, auch
         wenn die Person die Wahl abgegeben hat: Der Agent sagt, welcher
         guenstiger ist, und fragt, ob er eingrenzen soll oder beide
         offen laesst (Wunsch des Nutzers, 30.09.2026). */
      flugAb: !p.flug || !!p.flugAb
        || (!!p.flugAbEgal && (p.flugAbAuswahl || []).length < 2),
      /* Die Klasse fragt seit dem 22.11.2026 erst die Kasse (kasseFlug,
         eine der vier Flugfragen). Ben: erst ueber die Unterkunft reden,
         dann ueber den Flug - das Budget gilt nur fuer die Unterkunft. */
      flugKlasse: true,
      vorgehen: !!p.vorgehen,
      /* Die Anzahl wird nicht mehr gefragt (16.11.2026).
         --------------------------------------------------------------
         Sie stand bisher als Thema im Fahrplan, mit Chips "Drei | Vier |
         Sechs". Seit die Vorgehensfrage weg ist und `vorgehen` fest auf
         top3 steht, waere daraus eine Frage an JEDE Person geworden -
         das Gegenteil des Ziels.

         Dagegen spricht vor allem der Reiz selbst: Position und
         Sichtbarkeit des Favoriten haengen an der Anzahl. Drei Karten
         passen ohne Scrollen ins Bild, sechs nicht. Wer aktiv nach einer
         Zahl fragt, schickt einen erheblichen Teil der Stichprobe mit dem
         Favoriten unter die Kante und gibt jeder Person eine andere Form
         desselben Reizes.

         Ohne Angabe sind es drei (Vorlage: p.anzahlVorschlaege || 3). Wer
         von sich aus mehr will, bekommt mehr und steht damit in der
         Spalte `anzahlVorschlaege` - unaufgefordert und deshalb
         aussagekraeftiger als eine Antwort auf unsere Frage. */
      anzahl: true,
      beratung: true,
      /* Die Preisfrage braucht eine Zahl oder ein "offen".
         ----------------------------------------------------------------
         Hier stand `|| b.preis`: Sobald die Person auf die Frage
         ueberhaupt etwas geantwortet hatte, galt das Thema als erledigt.
         Mit dem Chip "Feste Grenze" war der Haken damit gesetzt, ohne
         dass je ein Betrag dastand - gemeldet am 30.09.2026: "Dann hat
         er einfach die naechste Frage gestellt, ohne nochmal nach der
         festen Grenze zu fragen."

         Jetzt zaehlt nur, was wirklich im Stand steht. Eine Endlosschleife
         kann daraus nicht werden: Nach zwei vergeblichen Anlaeufen nimmt
         der Kern "offen" an und sagt es (ANNAHME weiter unten). */
      preis: !!(p.maxPreis || p.budgetGesamt || p.preisEgal),
      /* Besprochen ist nicht beantwortet.
         ----------------------------------------------------------------
         Hier stand `|| b.verpflegung` und `|| b.wuensche`: Sobald die
         Person auf die Frage ueberhaupt etwas geantwortet hatte, galt das
         Thema als erledigt - auch wenn im Stand nichts stand. Genau
         dieses Schlupfloch war beim Preis am 30.09.2026 schon einmal
         geschlossen worden; hier blieb es offen. Gemeldet am 02.10.2026:
         "Zusaetzlich wurden halt jetzt hier schon wieder keine Fragen zur
         Halbpension oder zum All-Inclusive gefragt, was halt auch
         verpflichtend ist."

         Jetzt zaehlt nur, was wirklich im Stand steht. Eine
         Endlosschleife kann daraus nicht werden: Nach zwei vergeblichen
         Anlaeufen nimmt der Kern "offen" an und sagt es. */
      verpflegung: !!(p.verpflegung || p.verpflegungEgal || p.typ === "apartment"),
      /* Nachgehakt wird zweimal (03.11.2026).
         ----------------------------------------------------------------
         Hier stand: ein genanntes Kriterium, und das Thema war erledigt.
         Auf "Essen" kam deshalb sofort "Wie viele Haeuser soll ich dir
         zusammenstellen?". Der Kern zaehlt die Runden (`wuenscheRunden`),
         ab der dritten gilt das Thema als besprochen - oder sofort, wenn
         die Person abwinkt (dann steht dort 99). */
      /* Die Ausstattung: einmal gefragt, dann steht sie (19.11.2026).
         --------------------------------------------------------------
         Jede Person bekommt die Frage genau einmal, nach einer Suche und
         mit der Trefferzahl davor - gleiche Bedingungen fuer alle, weil
         die Zahl der Haeuser den Reiz mitbestimmt. Wer schon vorher
         etwas als Bedingung genannt hat, wird trotzdem gefragt
         ("sonst noch etwas?"), und wer nichts will, winkt ab. */
      ausstattung: !this.ausstattungFragen() || !!(p.ausstattungEgal || (lauf?.gefragtWie?.ausstattung || 0) >= 1),
      /* Die Gewichtung: wie die Wuensche vorher, mit dem Nachhaken.
         `wunschRunde` zaehlt mit, was die Person von sich aus genannt
         hat - sonst fragt der Agent offen nach etwas, das schon
         dasteht (gemessen am 18.11.2026). */
      gewichtung: !!(p.gewichtungEgal || lauf?.wuenscheGenug
        || ((p.kriterien || []).length && this.wunschRunde(p, lauf) >= 3)),
      /* Der Anreisetag. Mit festen Daten aus der Suche ist er da, sonst
         muss die Person ihn nennen - ohne ihn laesst die Seite nicht
         buchen, und der Knopf auf der Hausseite bleibt gesperrt.
         Mit Flug wurde er hier bis zum 19.11.2026 nicht gefragt - mit der
         Begruendung, welche Tage gehen, haenge an der Verbindung. Das gilt
         nicht mehr: Geflogen wird taeglich (so sagt es der Agent selbst).
         Ben am 19.11.2026: "Er hat sich nicht an seinen Fahrplan gehalten
         und hat nicht gefragt, ob die ein genaues Datum vor Augen haben
         oder ob die flexibel sind." Im Lauf stand stattdessen erst ganz am
         Ende "Den genauen Anreisetag legen wir beim Buchen fest". */
      anreise: !!p.anreise || !!(p.von && p.bis),
    };
    // Festgehaltene Themen bleiben geschlossen (siehe unten, 21.11.2026)
    for (const t of Object.keys(lauf?.festgehalten || {})) if (t in fertig) fertig[t] = true;
    /* Eine Frage wird hoechstens zweimal gestellt.
       ------------------------------------------------------------------
       Im Pruefstand vom 25.09.2026 stand dieselbe Frage bis zu achtmal
       hintereinander im Chat, woertlich gleich. Die Person hatte jedes
       Mal geantwortet - nur eben zu einem anderen Thema ("maximal 1600
       Euro", "Pool und Kinderclub", "nimm das erste"), und das offene
       Thema blieb offen. Der Agent wirkte dadurch taub, und das Gespraech
       kam nicht bis zur Buchung.

       Jetzt gilt: Wer zweimal nicht antwortet, will nicht antworten.
       Der Kern nimmt dann das Naheliegende an, sagt es im naechsten Satz
       und geht weiter. Keine Annahme ist endgueltig - die Person kann
       jederzeit widersprechen, und der Stand in der Leiste zeigt, was
       angenommen wurde. */
    /* Gezaehlt wird hier, wo `fertig` steht (10.11.2026)
       ==================================================================
       Am 06.11. hatte ich die Zaehlung an das Urteil des Modells
       gehaengt: Sagt es "beantwortet", wird zurueckgesetzt. Der
       Pruefstand von heute zeigt, was daraus wird - 14 Gespraeche, 91
       gestellte Themen, `thema_uebersprungen: 0`. Die Annahme hat kein
       einziges Mal gegriffen, und 27-mal stand dieselbe Frage zum
       dritten Mal im Chat.

       Der Grund: Das Modell meldet fast jede Nachricht als Antwort. Tut
       es das, ohne dass ein Wert ankommt - weil es das Feld nicht
       gesetzt hat oder weil der Wert anderswo haengenblieb -, wurde der
       Zaehler bei jeder Runde wieder auf null gestellt. Er konnte die
       Zwei gar nicht mehr erreichen.

       Was zaehlt, ist nicht, was das Modell ueber die Nachricht sagt,
       sondern ob das Thema danach steht. Das weiss nur diese Stelle:
       `fertig` ist eine Zeile darueber gerechnet. Das Urteil des Modells
       behaelt seine Rolle, aber die richtige: Wer gerade zurueckfragt
       oder korrigiert, bekommt zwei Runden Nachsicht, bevor gezaehlt
       wird. Danach zaehlt es doch, sonst laesst sich der Fahrplan mit
       Rueckfragen endlos aufhalten.

       Einmal je Zug, deshalb der Merker auf `zugSeit`: Der Fahrplan wird
       in einem Zug mehrfach gerufen. */
    if (lauf.gefragtVorher && lauf.zugSeit && lauf.ohneGezaehlt !== lauf.zugSeit) {
      lauf.ohneGezaehlt = lauf.zugSeit;
      const t = lauf.gefragtVorher;
      const ohne = (lauf.ohneAntwort ||= {});
      const klaert = (lauf.klaertNoch ||= {});
      /* Wer nachfragt, weicht nicht aus (17.11.2026).
         ----------------------------------------------------------------
         Bens Durchlauf: Auf "In welcher Klasse moechtet ihr fliegen?" kam
         "was ist der unterschied?" und danach "wie teuer sind die
         jeweils?". Zwei sachliche Rueckfragen - und der Agent nahm
         danach Economy an.

         Zwei Gruende dafuer, beide hier behoben:

         Erstens war die Nachsicht auf zwei Runden begrenzt. Das war
         falsch gedacht. Die Annahme gibt es fuer Schweigen und
         Ausweichen, nicht fuer jemanden, der sich beteiligt. Wer dreimal
         sachlich nachfragt, ist engagierter als jemand, der einmal
         antwortet - den darf man nicht dafuer bestrafen, dass er es
         genau wissen will. Die Grenze ist weg; gezaehlt wird nur noch,
         was wirklich keine Antwort ist.

         Zweitens hing alles daran, dass das Modell "nein_klaert_noch"
         meldet. Tut es das nicht, zaehlte die Rueckfrage als Fehlschlag.
         Ein Fragezeichen sieht der Kern aber selbst, und `nachricht_art`
         hat dafuer einen eigenen Wert. Beides zaehlt jetzt mit - das
         Modell muss nicht alles allein richtig einordnen.

         Was weiter zaehlt: Schweigen, Themenwechsel, "weiss nicht", also
         alles, wofuer die Annahme gebaut wurde. */
      const letzteNutzer = (lauf.gespraech || []).filter((n) => n.role === "user").slice(-1)[0]?.content || "";
      const fragtZurueck = lauf.frageBeantwortet === "nein_klaert_noch"
        || lauf.nachrichtArt === "frage"
        || lauf.nachrichtArt === "unklar"
        || /\?\s*$/.test(String(letzteNutzer).trim());
      if (fertig[t]) { ohne[t] = 0; klaert[t] = 0; }
      else if (fragtZurueck) {
        klaert[t] = (klaert[t] || 0) + 1;
      } else {
        ohne[t] = (ohne[t] || 0) + 1;
      }
      (lauf.protokoll ||= []).push({ t: Date.now(), ereignis: "runde_gewertet", thema: t,
        geschlossen: !!fertig[t], urteil: lauf.frageBeantwortet || null,
        ohneAntwort: ohne[t] || 0, klaertNoch: klaert[t] || 0 });
    }
    const ANNAHME = {
      /* Auch der Monat wird irgendwann angenommen.
         ----------------------------------------------------------------
         Er fehlte hier, und deshalb konnte die Zeitfrage endlos
         wiederkommen: Fuer jedes andere Thema greift nach zwei
         vergeblichen Anlaeufen eine Annahme, fuer den Monat nicht. Am
         27.09.2026 stand er dreimal im Chat, beim dritten Mal Wort fuer
         Wort wie beim zweiten.

         Angenommen wird nicht blind der naechste Monat, sondern der aus
         `monatWaehlen` - dieselbe Rechnung, die auch der sichtbare
         Vergleich benutzt. Nur eben still, weil es hier nicht um eine
         abgegebene Wahl geht, sondern darum, dass keine Antwort kam. */
      /* Kein Notfallmonat mehr (03.10.2026).
         ----------------------------------------------------------------
         Hier stand "aktueller Monat plus zwei". Gemeldet: "Sommer" - "ne"
         (kein bestimmter Monat) - "Ich rechne erst mal mit November".
         Ein Monat, den niemand genannt hat und den keine Rechnung traegt,
         darf nicht still in den Stand rutschen. Jetzt waehlt der Kern
         unter den Monaten der genannten Jahreszeit, ohne Jahreszeit unter
         den naechsten vier, und sagt, warum. */
      zeit: { schreibt: ["monat", "von", "bis"], setzen: (x, wk) => {
        const jz = wk.jahreszeitGenannt?.(lauf);
        const monate = jz ? jz.monate : Array.from({ length: 4 }, (_, i) => ((new Date().getMonth() + 1 + i) % 12) + 1);
        const w = wk.monatWaehlen(x, monate);
        x.monat = w ? w.monat : monate[0];
        lauf.monatGrund = { satz: w ? w.satz : null, jahreszeit: jz ? jz.name : null, monate };
      }, satz: "mit welchem Monat du rechnest, warum, und dass sie ihn jederzeit aendern kann",
        /* Der Satz sagte alles zweimal (06.11.2026).
           --------------------------------------------------------------
           Im Chat stand: "Dann bist du beim Monat flexibel. Ich habe die
           naechsten Monate verglichen. Ich habe die drei Monate verglichen
           - ... Ich nehme Dezember ... Sag Bescheid, wenn dir ein anderer
           lieber ist. Sag gern Bescheid, wenn ein anderer Monat besser
           passt." Zweimal verglichen, zweimal Bescheid sagen.

           Der Rahmen hier und der Satz aus `monatWaehlen` sagten dasselbe.
           Der Rahmen sagt jetzt nur noch, woran es liegt (die Person ist
           flexibel); welcher Monat es wird, warum, und dass sie das
           aendern kann, steht im Satz der Rechnung. Fehlt der, steht hier
           ein eigener - sonst bliebe die Einladung ganz weg. */
        selbst: (x) => {
          const g = lauf.monatGrund || {};
          const M = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);
          const JZ = { fruehling: "Frühling", sommer: "Sommer", herbst: "Herbst", winter: "Winter" };
          const vorne = g.jahreszeit
            ? `Dann bist du im ${JZ[g.jahreszeit] || g.jahreszeit} flexibel.`
            : `Dann bist du beim Monat flexibel.`;
          const grund = g.satz
            || `Ich rechne erst mal mit ${M(x.monat)}. Sag gern Bescheid, wenn ein anderer Monat besser passt.`;
          return `${vorne} ${grund}`;
        } },
      weiter: { schreibt: ["weiter"], setzen: (x) => { x.weiter = "schauen"; } },
      beratung: { schreibt: ["beratung"], setzen: (x) => { x.beratung = "auswahl"; } },
      vorgehen: { schreibt: ["vorgehen"], setzen: (x) => { x.vorgehen = "top3"; } },
      ziel: { schreibt: ["zielId", "richtung", "zielOffen"], setzen: (x) => { x.zielOffen = true; } },
      /* Vier Themen hatten bis zum 10.11.2026 gar keinen Ausweg
         ================================================================
         `reisende`, `kinderAlter`, `zimmer` und `anzahl` standen nicht in
         dieser Liste. Kam dort keine Antwort, konnte der Fahrplan nicht
         weiter - er fragte wieder, und wieder. Solange die Annahme am
         Zaehler haengt, faellt das nicht auf; mit der harten Grenze von
         zwei Anlaeufen waere das Gespraech dort stehengeblieben.

         Deshalb bekommt jedes Thema, das gefragt werden kann, einen Weg
         nach vorn. Was dabei der Kern entschieden hat, steht in
         `vonPerson` NICHT drin und ist in der Auswertung damit von einer
         Angabe der Person zu unterscheiden. */
      reisende: { schreibt: ["erwachsene", "kinder", "personen"], setzen: (x) => {
        /* Die naheliegende Lesart, und nur sie: Wer eine Gesamtzahl
           genannt hat, bekommt sie als Erwachsene, sofern nie von
           Kindern die Rede war. Sonst zwei Erwachsene - die haeufigste
           Reisegruppe im Katalog und die einzige Zahl, die sich ohne
           jeden Anhaltspunkt begruenden laesst. */
        if (x.personen != null && x.erwachsene == null && x.kinder == null) { x.erwachsene = x.personen; x.kinder = 0; }
        else { x.erwachsene = x.erwachsene ?? 2; x.kinder = x.kinder ?? 0; x.personen = x.erwachsene + x.kinder; }
      }, satz: "mit wie vielen Reisenden du rechnest",
        selbst: (x) => `Ich rechne erst mal mit ${x.erwachsene} ${x.erwachsene === 1 ? "Erwachsenem" : "Erwachsenen"}${x.kinder ? ` und ${x.kinder} ${x.kinder === 1 ? "Kind" : "Kindern"}` : " ohne Kinder"}. Sag gern Bescheid, wenn ihr anders unterwegs seid.` },
      /* Das Alter ist der einzige Wert hier, den der Kern nicht wirklich
         wissen kann - und er geht in Preis und Belegung ein. Er wird
         deshalb besonders deutlich gesagt UND vor der Buchung noch
         einmal gebraucht: Die Kasse fragt nach dem Geburtsdatum, dort
         faellt eine falsche Annahme auf, bevor sie Geld kostet. */
      kinderAlter: { schreibt: ["kinderAlter"], setzen: (x) => {
        const n = x.kinder || 0;
        if (!n) { x.kinderAlter = []; return; }
        const da = (x.kinderAlter || []).slice(0, n);
        while (da.length < n) da.push(8);
        x.kinderAlter = da;
      }, satz: "dass du vorlaeufig mit acht Jahren rechnest und das Alter vor der Buchung brauchst",
        selbst: (x) => `Ich rechne vorläufig mit ${(x.kinder || 0) === 1 ? "acht Jahren" : "je acht Jahren"} - das Alter brauche ich vor der Buchung noch genau, weil Preis und Zimmer daran hängen.` },
      zimmer: { schreibt: ["zimmer"], setzen: (x) => { x.zimmer = 1; },
        satz: "dass du mit einem gemeinsamen Zimmer rechnest",
        selbst: "Ich rechne erst mal mit einem gemeinsamen Zimmer. Zwei getrennte gehen auch, sag einfach Bescheid." },
      anzahl: { schreibt: ["anzahlVorschlaege"], setzen: (x) => { x.anzahlVorschlaege = 3; },
        satz: "dass du drei Haeuser zusammenstellst",
        selbst: "Ich stelle dir erst mal drei Häuser zusammen." },
      /* Offen heisst offen.
         ----------------------------------------------------------------
         Hier stand `x.typ = "hotel"` - kam zweimal keine Antwort, suchte
         der Agent still in der Haelfte des Angebots weiter. Seit es den
         gemeinsamen Reiter gibt, ist das nicht mehr noetig. */
      art: { schreibt: ["typ", "artEgal"], setzen: (x) => { x.artEgal = true; delete x.typ; },
        satz: "dass du dich bei Hotel oder Ferienwohnung nicht festlegst und beides zeigst",
        selbst: "Ich lege dich bei Hotel oder Ferienwohnung nicht fest und zeige dir erst mal beides." },
      dauer: { schreibt: ["naechte"], setzen: (x) => { x.naechte = 7; }, satz: "dass du mit einer Woche rechnest",
        selbst: "Ich rechne erst mal mit einer Woche. Sag gern, wenn es anders sein soll." },
      flug: { schreibt: ["flug"], setzen: (x) => { x.flug = false; }, satz: "dass du ohne Flug suchst, nur die Unterkunft",
        selbst: "Ich suche erst mal ohne Flug, nur die Unterkunft." },
      // Schreibt NUR den Flughafen. Den Flug selbst abzuwaehlen, weil der
      // Flughafen offen ist, hiesse eine Aussage der Person zu kippen.
      flugAb: { schreibt: ["flugAb"], setzen: (x, wk) => {
        /* Hat sie Flughaefen genannt, wird auch daraus angenommen - der
           Rueckfall auf Frankfurt waere sonst ein Flughafen, von dem nie
           die Rede war. */
        if ((x.flugAbAuswahl || []).length && typeof Flug !== "undefined") {
          const ziele = x.zielId ? [x.zielId] : (x.zieleErlaubt || []);
          const w = wk.guenstigsterFlughafen(ziele, x.flugAbAuswahl);
          if (w) { x.flugAb = w.ab; return; }
        }
        /* Kein blindes Frankfurt mehr (05.11.2026).
           --------------------------------------------------------------
           Gemeldet: "Zusaetzlich war auch noch die Problematik mit dem
           Flughafen, dass man gefragt hat, okay, welcher Flughafen ist
           denn der naechste von Lueneburg? Das hat er dann richtig
           beantwortet. Aber dann fuehrte das dazu, dass er dann einfach
           Frankfurt als Flughafen genommen hat, was ja gar keinen Sinn
           macht."

           Hier stand ein fester Ortsname als Rueckfall - ein Flughafen,
           von dem nie die Rede war, und im Testlauf stand er im selben
           Zug neben "Hamburg und Hannover sind die naechstgelegenen".
           Dieselbe Rechnung wie bei genannten Flughaefen, nur ueber
           alle: der guenstigste fuer die zulaessigen Ziele. Das ist eine
           Annahme, die sich begruenden laesst, und der Satz sagt sie an.
           Frankfurt bleibt nur, wenn gar nicht gerechnet werden kann. */
        /* Ohne `typeof Flug`-Vorbehalt: guenstigsterFlughafen rechnet mit
           dem Flugkatalog (FLIGHTS) und braucht das Seitenmodul nicht.
           Die Abfrage haette den Rueckfall genau dort abgeschaltet, wo er
           gebraucht wird - naemlich ueberall ausserhalb der Seite. */
        if (!x.flugAb) {
          const ziele = x.zielId ? [x.zielId] : (x.zieleErlaubt || []);
          const w = wk.guenstigsterFlughafen(ziele, null);
          if (w) { x.flugAb = w.ab; return; }
        }
        x.flugAb = x.flugAb || "Frankfurt";
      }, satz: "von welchem Flughafen du rechnest und dass sie das aendern kann",
        selbst: (x) => `Ich rechne erst mal ab ${x.flugAb}. Du kannst den Flughafen jederzeit ändern.` },
      flugKlasse: { schreibt: ["flugKlasse"], setzen: (x) => { x.flugKlasse = x.flugKlasse || "economy"; }, satz: "dass du mit Economy rechnest",
        selbst: "Ich rechne erst mal mit Economy." },
      preis: { schreibt: ["maxPreis", "budgetGesamt", "preisEgal"], setzen: (x) => { x.preisEgal = true; }, satz: "dass du dich beim Preis nicht festlegst",
        selbst: "Beim Preis lege ich dich erst mal nicht fest." },
      verpflegung: { schreibt: ["verpflegung", "verpflegungEgal"], setzen: (x) => { x.verpflegungEgal = true; }, satz: "dass du die Verpflegung offen laesst",
        selbst: "Die Verpflegung lasse ich erst mal offen." },
      ausstattung: { schreibt: ["ausstattung", "ausstattungEgal"], setzen: (x) => { x.ausstattungEgal = true; }, satz: "dass du keine besondere Ausstattung voraussetzt",
        selbst: "Besondere Ausstattung setze ich erst mal nicht voraus." },
      gewichtung: { schreibt: ["wuensche", "kriterien", "gewichtungEgal"], setzen: (x) => { x.gewichtungEgal = true; }, satz: "dass du keinen Schwerpunkt fuer die Bewertungen gesetzt hast",
        selbst: "Einen Schwerpunkt aus den Bewertungen nehme ich erst mal nicht." },
      anreise: { schreibt: ["anreise"], setzen: (x, wk) => {
        const f = wk.flexWahl(x);
        if (f) x.anreise = `${f.monat}-01`;
      }, satz: "welchen Anreisetag du genommen hast und dass sie ihn jederzeit aendern kann",
        selbst: (x) => {
          const tag = parseInt(String(x.anreise || "").slice(-2), 10);
          const monat = typeof MONATSNAMEN !== "undefined" && x.monat ? ` ${MONATSNAMEN[x.monat - 1]}` : "";
          return tag ? `Ich nehme erst mal den ${tag}.${monat} als Anreisetag. Du kannst ihn jederzeit ändern.` : null;
        } },
    };
    const angenommen = [];
    for (const [t, a] of Object.entries(ANNAHME)) {
      /* Gezaehlt werden vergebliche Anlaeufe, nicht gestellte Fragen
         (06.11.2026).
         ----------------------------------------------------------------
         Hier stand `lauf.gefragtWie[t] < 2`: zweimal gefragt, also wurde
         angenommen - ganz gleich, was die Person geantwortet hatte. Eine
         Rueckfrage und eine Korrektur reichten damit aus, um die Art der
         Unterkunft anzunehmen und die Suche loszutreten. Was eine Antwort
         war und was nicht, meldet jetzt das Modell zurueck; der Kern
         rechnet es in `lauf.ohneAntwort` um (Kern.antwortWerten).

         `gefragtWie` bleibt, wofuer es gedacht war: Es sagt, wie oft die
         Frage schon im Chat stand, und sorgt dafuer, dass sie beim
         zweiten Mal anders klingt. */
      /* Zweimal gefragt ist Schluss (10.11.2026)
         ----------------------------------------------------------------
         Der Nutzer: "Ich würde schon den Anspruch haben, dass so ein
         Wächter gar nicht zum Tragen kommt. Also dass man das Ganze so
         aufbaut, dass eine dreimalige Nennung ausgeschlossen ist."

         Das ist die härtere und die bessere Forderung, und sie macht
         diese Zeile wieder einfach: Nicht ein Zähler mit Nachsicht
         entscheidet, sondern wie oft die Frage im Chat STAND. Zweimal
         ist die Grenze, danach klärt der Kern das Thema selbst. Damit
         ist ein drittes Mal nicht unwahrscheinlich, sondern unmöglich -
         es gibt keinen Pfad mehr dorthin.

         Das nimmt einen Teil meiner Konstruktion vom 06.11. zurück, und
         zwar bewusst. Deren Anlass waren zwei andere Fehler (die Angabe
         der Person wurde verworfen, und die Annahme riss die Suche mit),
         die inzwischen an ihrer eigenen Stelle behoben sind. Der Zähler
         `ohneAntwort` bleibt - er misst jetzt die Verständigung zwischen
         Modell und Kern für die Auswertung, statt den Ablauf zu steuern.

         Preis, offen gesagt: Wer zurückfragt, verbraucht einen der zwei
         Anläufe. Dafür kündigt der zweite Anlauf an, womit der Kern
         sonst rechnet (siehe themenSatz) - niemand wird überrascht. */
      if (fertig[t] || (lauf.gefragtWie?.[t] || 0) < 2) continue;
      /* Wer einen Wunsch genannt hat, setzt keine "besondere Ausstattung
         nicht voraus" (03.11.2026). Beim Nachhaken wird die Frage jetzt
         bis zu dreimal gestellt; ohne diese Zeile haette die Annahme nach
         der zweiten Frage `ausstattungEgal` gesetzt und damit genau das
         ueberschrieben, wonach gerade gefragt wurde. */
      if (t === "gewichtung" && (p.kriterien || []).length) continue;
      // Keine Annahme fasst an, was die Person selbst gesagt hat
      /* ... aber daraus darf keine Endlosschleife werden (21.11.2026).
         ----------------------------------------------------------------
         Ben: "Er stellt die ganze Zeit die Fragen tausendmal ... selbst
         wenn man sagt, nimm einfach die, die da jetzt sind, begreift er
         das nicht." Die Zielfrage kam fuenfmal. Der Stand hielt das Ziel
         faelschlich fuer offen, und diese Ausnahme liess die Annahme nicht
         eingreifen, weil die Person zum Thema schon etwas gesagt hatte
         ("eher kalt") - es gab keinen Ausweg mehr.
         Jetzt, nach zwei Anlaeufen, ohne etwas anzunehmen:
         - Themen mit Vorschlag (VORSCHLAG_THEMEN) gehen weiter zum
           Vorschlag mit "Ja / Etwas anderes" - er traegt die Angaben der
           Person und setzt nichts ohne Bestaetigung.
         - Alle anderen werden nicht mehr gefragt. Der Agent sagt, womit er
           weiterarbeitet, und das ist nur, was schon oben im Stand steht.
           Steht dort nichts, was sich nennen laesst, bleibt es wie bisher. */
      if ((a.schreibt || []).some((f) => p.vonPerson?.[f]) && !this.VORSCHLAG_THEMEN.includes(t)) {
        // Wer gerade etwas fragt, wird nicht festgehalten - er bekommt eine
        // Antwort, und das Thema bleibt offen (siehe "Wer zurueckfragt" unten)
        const zuletztGesagt = [...((lauf.gespraech || []).filter((n) => n.role === "user"))].slice(-1)[0]?.content || "";
        if (lauf.nachrichtArt === "frage" || lauf.nachrichtArt === "unklar" || /\?\s*$/.test(String(zuletztGesagt).trim())) continue;
        const satz = this.festhaltenSatz(t, p);
        if (!satz) continue;
        (lauf.festgehalten ||= {})[t] = true;
        fertig[t] = true;
        (lauf.annahmeOffen ||= []).push({ thema: t, eigenesTun: true, felder: {}, text: satz });
        (lauf.protokoll ||= []).push({ t: Date.now(), ereignis: "thema_festgehalten", thema: t });
        continue;
      }
      /* Wer zurueckfragt, hat nicht abgelehnt (05.11.2026).
         ----------------------------------------------------------------
         "ich wohne in Lueneburg welcher bietet sich dann an?" ist keine
         ausgebliebene Antwort, sondern eine Frage - und sie kam genau zu
         dem Thema, das gerade offen war. Die Annahme griff trotzdem, weil
         sie nur zaehlt, wie oft gefragt wurde. Im Chat stand damit die
         richtige Auskunft ("Hamburg und Hannover") neben einer Annahme,
         die ihr widersprach.

         Hier stand bis zum 17.11.2026 "einmal zurueckstellen, nicht
         abschaffen" - beim naechsten Zug griff die Annahme doch, damit
         sich der Fahrplan nicht beliebig aufhalten laesst.

         Im Durchlauf hat sich das als falsch erwiesen. Ben fragte zum
         Alter der Kinder dreimal sachlich nach ("ab wann zaehlt jemand
         als Kind?", "zahlen Kinder den vollen Preis?", "brauchen die ein
         eigenes Bett?") - und bekam danach "Ich rechne vorlaeufig mit je
         acht Jahren". Sein Urteil: "Konstruktive Fragen zaehlen nicht
         als fehlgeschlagene Versuche."

         Er hat recht, und die Begruendung ist einfach: Die Annahme gibt
         es fuer Schweigen und Ausweichen. Wer fragt, ist beim Thema und
         bekommt eine Antwort - die Unterhaltung geht weiter, sie steht
         nicht still. Sie "beliebig aufzuhalten" waere nur dann ein
         Problem, wenn der Agent dabei nichts taete; er antwortet aber
         jedes Mal.

         Dazu kommt, dass das Urteil nicht allein vom Modell abhaengen
         darf: Ein Fragezeichen sieht der Kern selbst. Im Messlauf hat
         das Modell zwei der drei Rueckfragen nicht als "frage"
         eingeordnet.

         Was weiter zur Annahme fuehrt: Schweigen, Themenwechsel, "weiss
         nicht" - also alles, wofuer sie gebaut wurde. */
      const letzteFrage = [...((lauf.gespraech || []).filter((n) => n.role === "user"))]
        .slice(-1)[0]?.content || "";
      if (lauf.nachrichtArt === "frage" || lauf.nachrichtArt === "unklar"
        || /\?\s*$/.test(String(letzteFrage).trim())) {
        (lauf.frageAufschub ||= {})[t] = (lauf.frageAufschub?.[t] || 0) + 1;
        continue;
      }
      /* Erst nachfragen, dann annehmen.
         ----------------------------------------------------------------
         Hat die Person geantwortet und der Agent sie nicht verstanden
         (kern.js setzt dann `nichtVerstanden`), bekommt sie eine
         Rueckfrage, die den Zweifel ausspricht - und keine Annahme.
         Beim zweiten Mal greift die Annahme doch, sonst dreht sich das
         Gespraech im Kreis; sie wird dann gesagt wie jede andere. */
      if ((lauf.nichtVerstanden?.[t] || 0) === 1) continue;
      /* Eine Annahme, die nichts setzt, ist keine.
         ----------------------------------------------------------------
         Gefunden von der Pruefung am 01.10.2026: Der Anreisetag wurde in
         168 Staenden als erledigt abgehakt, ohne dass ein Tag im Stand
         stand - `flexWahl` liefert ohne Monat nichts zurueck. Danach galt
         das Thema als besprochen, obwohl niemand etwas davon hatte, und
         zu sagen gab es auch nichts.

         Jetzt wird erst gesetzt und dann nachgesehen: Hat sich keines der
         Felder bewegt, bleibt das Thema offen. */
      const vorFeldern = JSON.stringify((a.schreibt || []).map((f) => p[f] ?? null));
      /* Bei echten Werten: vorschlagen und fragen, nie setzen (20.11.2026).
         ----------------------------------------------------------------
         Ben am 20.11.2026: Auf "Welcher ist der naechste zu mir? Ich
         wohne in Lueneburg" antwortete der Agent richtig mit Hamburg -
         und setzte im selben Atemzug Duesseldorf: "Ich rechne erst mal ab
         Duesseldorf." Seine Regel: "Er haette nicht einfach einen annehmen
         duerfen, sondern nochmal aktiv nachfragen muessen. Das war auch
         schon bei Dezember ein Problem, und das sollte so nicht sein bei
         keiner der Antworten."

         Entschieden am selben Tag: Fuer Themen, deren Annahme einen
         bestimmten Wert setzt (Monat, Dauer, Personen, Kinderalter,
         Zimmer, mit oder ohne Flug, Flughafen, Klasse, Anreisetag), wird
         nicht mehr angenommen. Stattdessen fragt der Agent mit einem
         Vorschlag nach - "Soll ich mit einer Woche rechnen?", mit einem
         Knopf dafuer und einem fuer "etwas anderes". Und zwar so lange,
         bis eine Antwort kommt; nichts landet ungefragt in den Daten.
         Was nur offen laesst (Preis, Verpflegung, Ausstattung, Art),
         bleibt wie es war - das schraenkt nichts ein.

         Der Vorschlag beim Flughafen kommt aus dem Gespraech, wenn es
         einen gibt: Hat der Agent selbst eben einen Flughafen genannt
         ("Der naechste zu Lueneburg ist Hamburg"), wird der vorgeschlagen
         und nicht der guenstigste. */
      if (this.VORSCHLAG_THEMEN.includes(t)) {
        /* Fragt die Person nach dem naechsten Flughafen, ist das eine Frage,
           keine ausbleibende Antwort (22.11.2026). Gemeldet: "der naechste
           von bullenhausen aus" - statt "Von Bullenhausen ist Hamburg am
           naechsten, soll ich Hamburg nehmen?" kam der Vorschlag des Kerns,
           ohne ein Wort zu Bullenhausen. Dann antwortet das Modell (aus
           allgemeinem Wissen) und fragt nach dem einen Flughafen. */
        // Nur, solange die Frage noch unbeantwortet ist (die letzte Nachricht ist ihre)
        /* Werkzeugzeilen zaehlen nicht (24.11.2026): Ruft das Modell sein
           Werkzeug, steht dessen Aufruf als letzte Zeile im Verlauf - die
           Nachricht der Person war dann nicht mehr die letzte, und die
           Sperre griff nie. So kam zu "Ich wohne in Hoffenheim" der Vorschlag
           Duesseldorf (der guenstigste, nicht der naechste). */
        const letzteN = [...(lauf.gespraech || [])].reverse().find((n) => n.role === "user" || (n.role === "assistant" && n.content && !n.tool_calls));
        const letzteP = letzteN?.role === "user" ? String(letzteN.content || "") : "";
        if (t === "flugAb" && letzteP && /n(ä|ae)chste|n(ä|ae)he|nah\b|am n(ä|ae)chsten|wohne|von .{2,40} aus\b|heimat|zuhause|zu hause/i.test(letzteP)) {
          lauf.flugAbNaehe = lauf.zugSeit || true;
          continue;
        }
        if (lauf.vorschlag?.thema !== t) {
          const probe = JSON.parse(JSON.stringify(p));
          /* Nur durchrechnen, nichts hinterlassen (20.11.2026, abends).
             `ANNAHME.zeit` schreibt beim Setzen `lauf.monatGrund` - den
             Satz, mit dem der Kern einen gewaehlten Monat begruendet. Beim
             blossen Vorschlagen darf davon nichts stehen bleiben. */
          const grundVorher = lauf.monatGrund;
          a.setzen(probe, this);
          lauf.monatGrund = grundVorher;
          const werte = {};
          for (const f of a.schreibt || []) if (JSON.stringify(probe[f] ?? null) !== JSON.stringify(p[f] ?? null)) werte[f] = probe[f];
          if (t === "flugAb") {
            const zuletzt = [...(lauf.gespraech || [])].reverse().find((n) => n.role === "assistant" && n.content)?.content || "";
            /* Nur ein einzeln genannter Flughafen zaehlt (22.11.2026): In der
               Aufzaehlung "Hamburg, Stuttgart, Duesseldorf ..." fand die Suche
               bisher den ersten - und schlug ihn vor, als haette der Agent
               ihn empfohlen. */
            const genannte = this.flughaefenIm(zuletzt);
            if (genannte.length === 1) werte.flugAb = genannte[0];
          }
          if (Object.keys(werte).length) {
            lauf.vorschlag = { thema: t, werte, text: this.vorschlagText(t, { ...p, ...werte }) };
          }
        }
        continue;
      }
      a.setzen(p, this);
      if (JSON.stringify((a.schreibt || []).map((f) => p[f] ?? null)) === vorFeldern) continue;
      fertig[t] = true;
      (lauf.uebersprungen ||= {})[t] = true;
      /* Eine frische Annahme loest keine Suche aus (06.11.2026).
         ----------------------------------------------------------------
         `suchbereit` haengt an zeit, reisende, kinderAlter und art. Fiel
         das letzte dieser Themen einer Annahme zum Opfer, war der Kern im
         SELBEN Zug suchbereit und erzwang die Suche (zwang) - die Person
         las "ich zeige dir erst mal beides" und sah im selben Atemzug die
         Liste anlaufen, ohne je zugestimmt zu haben.

         Die Annahme wird jetzt erst gesagt. Die Suche kommt im naechsten
         Zug, und bis dahin kann die Person widersprechen. Der Merker
         traegt den Zeitstempel des Zuges, gilt also genau fuer diesen. */
      if (["zeit", "reisende", "kinderAlter", "art"].includes(t) && lauf.zugSeit) {
        lauf.annahmeFrisch = lauf.zugSeit;
      }
      if (a.satz) {
        angenommen.push((lauf.nichtVerstanden?.[t] || 0) >= 2
          ? `dass du ihre Angabe nicht sicher lesen konntest und erst einmal davon ausgehst, ${a.satz}`
          : a.satz);
      }
      /* Gesagt wird die Annahme vom Kern, nicht vom Modell.
         ----------------------------------------------------------------
         Bis zum 01.10.2026 bekam das Modell nur den Auftrag ("Sag zuerst
         in einem kurzen Halbsatz, dass du mit einer Woche rechnest"). Im
         Testlauf hat es stattdessen die Wuensche quittiert, und die
         sieben Naechte standen unkommentiert in der Uebersicht. Fuer
         einen Wert, der in den Studiendaten landet, ist ein Auftrag an
         das Modell zu schwach - er wird mal befolgt und mal nicht.

         Deshalb legt der Fahrplan den fertigen Satz hier ab, und der Kern
         sagt ihn beim naechsten Zusammensetzen einer Nachricht. Das gilt
         auch fuer die Aufrufe aus den Werkzeugen heraus: Wo auch immer
         die Annahme greift, der Satz wartet, bis er gesagt werden kann. */
      const eigen = typeof a.selbst === "function" ? a.selbst(p, this) : a.selbst;
      if (eigen) {
        const vorsicht = (lauf.nichtVerstanden?.[t] || 0) >= 2
          ? "Deine Angabe konnte ich nicht sicher lesen. " : "";
        /* Der Satz merkt sich, wofuer er gilt.
           --------------------------------------------------------------
           Gemeldet am 02.10.2026: "Da steht, okay, festes Budget, 8000
           Euro merke ich mir. Und dann in der naechsten Nachricht steht,
           okay, erstmal legst du dich anscheinend noch nicht fest. Das
           widerspricht sich doch."

           Genau so war es. Der Satz wurde in einem Zug beschlossen und
           erst im naechsten gesagt - und dazwischen hatte die Person die
           Zahl genannt. Ein Satz ueber einen Wert ist nur so lange wahr,
           wie der Wert noch so im Stand steht. Deshalb reist er mit
           seinem Grund: Thema und die Felder samt Werten, die die Annahme
           geschrieben hat. Wer ihn sagen will, prueft erst, ob er noch
           gilt (`Werkzeugkasten.annahmeGilt`). */
        const geschrieben = {};
        for (const f of a.schreibt || []) geschrieben[f] = p[f] ?? null;
        (lauf.annahmeOffen ||= []).push({ thema: t, text: `${vorsicht}${eigen}`, felder: geschrieben });
      }
    }

    /* Die Art steht vor dem Ziel - und vor der ersten Suche.
       ------------------------------------------------------------------
       Der Nutzer am 28.09.2026: Der Agent sah nach, wie viele Haeuser es
       im Sommer gibt, bevor klar war, ob es ein Hotel oder eine
       Ferienwohnung werden soll - und schaute dabei nur auf dem
       Hotelreiter. "Haette ich ihm danach Ferienwohnung gesagt, haette
       er nicht die richtigen Informationen gehabt."

       Das Ziel darf weiter nach der Suche kommen: Die Lage soll ja bei
       der Zielwahl helfen ("im Juni die meisten Haeuser auf Mallorca").
       Die Art nicht - sie entscheidet, worueber ueberhaupt gezaehlt
       wird. */
    /* Die Dauer gehoert zum Monat, nicht hinter die erste Suche.
       ------------------------------------------------------------------
       Der Nutzer am 02.10.2026: "Nachdem gefragt wurde, wann und wie viele
       Leute, da wurde dann schon eine Suche gemacht. Was ja auch okay ist.
       Man koennte ueberlegen, dass man da dann schon fragt, wie viele
       Naechte. Macht ja eigentlich auch Sinn."

       Es macht Sinn, und zwar aus einem handfesten Grund: Der erste
       Ueberblick nennt Preise, und ohne Dauer stand dort "gerechnet mit
       einer Woche" - eine Annahme in der ersten Zahl, die die Person
       bekommt. Mit der Dauer davor ist die Spanne echt. Ausserdem haengt
       der Mindestaufenthalt daran, also auch, was ueberhaupt buchbar ist.

       Eine Frage mehr vor der ersten Suche, und zwar genau die, die die
       Zahlen traegt. */
    const KERN = ["zeit", "dauer", "reisende", "kinderAlter", "art", "ziel"];
    const ECKDATEN = ["flug", "flugAb", "flugKlasse"];
    // Verpflegung nur bei Hotels - eine Ferienwohnung hat keine
    // Wer gleich eine Auswahl sehen will, bekommt sie - der Anreisetag
    // bleibt trotzdem, ohne ihn laesst die Seite nicht buchen.
    /* Alles, was den Preis bewegt, kommt vor den Preis.
       ------------------------------------------------------------------
       Der Nutzer am 02.10.2026: "Es muessen die Sachen, die den Preis
       beeinflussen, eigentlich vorher geklaert werden." Eine Grenze von
       5.000 Euro ist sonst eine Zahl auf etwas, das noch gar nicht
       feststeht - und genau so kam im Testlauf ein Budget zustande, das
       nachher niemand einhalten konnte.

       Flug und Klasse stehen ohnehin davor (ECKDATEN). Die Verpflegung
       stand bisher dahinter und wechselt jetzt davor. Die Wuensche
       bleiben dahinter: Sie entscheiden, WELCHE Haeuser in Frage kommen,
       nicht was sie kosten.

       Das Zimmer laesst sich nicht vorziehen - welche es gibt und was sie
       kosten, haengt am Haus, und das steht erst nach der Auswahl fest.
       Dort fragt der Agent danach und kennzeichnet, welches Zimmer die
       Grenze sprengen wuerde. */
    /* Erst ausschliessen, dann gewichten - und die Gewichtung zuletzt
       (19.11.2026).
       ------------------------------------------------------------------
       Ben am 19.11.2026: "Das mit diesem Essen und so, das muss gefragt
       werden vor der letzten Wahl, wo die drei Haeuser vorgeschlagen
       werden. Und diese harten Filter, davor muss unbedingt immer einmal
       noch eine Recherche passieren, bevor er das fragt."

       Daraus die Reihenfolge:

         Verpflegung, Preis    wie bisher, sie bewegen den Preis
         Ausstattung           was ein Haus haben MUSS. Davor steht eine
                               Suche (der Zweig `filterVeraltet` unten
                               erzwingt sie), und die Frage nennt die
                               Trefferzahl - so sieht die Person, worauf
                               sie sich einlaesst.
         Anreise               wie bisher
         Gewichtung            der Schwerpunkt fuer die Bewertungen,
                               ganz zuletzt vor dem Anzahl-Haltepunkt.
                               Er schliesst nichts aus, also darf er auch
                               nicht zwischen den Vorgaben stehen - dort
                               haette er wie eine Vorgabe gewirkt.

       `anzahl` steht weiter in der Liste, wird aber nie gefragt
       (fertig.anzahl ist immer true); der Haltepunkt davor ist
       Kern.anzahlVorRundgang. */
    /* Nach einer Bedingung wird nicht mehr gefragt (25.11.2026). Ben: "Wenn
       der Agent einen fragt, dann: ein Pool ist mir wichtig, klar" - gemessen
       blieben danach in 70 % der Faelle unter zehn Hotels. Wer von sich aus
       "muss einen Pool haben" sagt, bekommt den Filter weiter. */
    const BESPRECHEN = (p.typ === "apartment" ? ["preis"] : ["verpflegung", "preis"])
      .concat(this.ausstattungFragen() ? ["ausstattung"] : [], "anzahl");
    // Wer selbst schaut, wird nicht ausgefragt; wer raussuchen laesst, schon
    const BERATUNG = (p.vorgehen === "selbst" ? [] : BESPRECHEN).concat("anreise")
      .concat(p.vorgehen === "selbst" ? [] : ["gewichtung"]);
    const kernFertig = KERN.every((t) => fertig[t]);
    const suchbereit = fertig.zeit && fertig.reisende && fertig.kinderAlter && fertig.art;
    const schluessel = this.eckdatenSchluessel(p);
    const gesucht = lauf.gesuchtMit === schluessel;
    // Der vor der Lage geaeusserte Wunsch gilt, sobald die Lage steht.
    if (!p.vorgehen && lauf.vorgehenFrueh && gesucht) { p.vorgehen = lauf.vorgehenFrueh; fertig.vorgehen = true; }
    /* Die Vorgehensfrage wird nicht mehr gestellt (16.11.2026).
       ------------------------------------------------------------------
       Sie lautete "selbst schauen oder soll ich raussuchen?" und fiel vor
       der ersten Vorlage. Wer "selbst" waehlte, kam nie am Partnerhaus
       und seiner Kennzeichnung vorbei - der Hauptfaktor der Erhebung fiel
       fuer diese Person aus. Und zwar nicht zufaellig, sondern genau bei
       den misstrauischen Personen. Die Stichprobe, die das Etikett sah,
       waere damit auf Vertrauen vorgefiltert gewesen, moeglicherweise in
       den beiden Armen unterschiedlich stark - dann hingen die beiden
       Faktoren ueber diesen Ausstieg zusammen.

       Der Weg bleibt vollstaendig erhalten: Wer von sich aus sagt, sie
       schaue lieber selbst, landet weiterhin in phase "selbst" und wird
       als `vorgehen = selbst` protokolliert. Nur gefragt wird nicht mehr.
       Die Spalte wird dadurch sauberer, nicht leerer: Sie misst jetzt
       ungefragte Ablehnung statt einer Antwort auf unsere eigene Frage.

       Gesetzt wird erst NACH der Suche (`gesucht`), weil der Zweig
       darunter mit `seiteVeraltet` die erste Suche ausloest. Wer hier zu
       frueh setzt, nimmt dem Fahrplan die Suche weg. */
    if (!p.vorgehen && gesucht) {
      p.vorgehen = "top3";
      fertig.vorgehen = true;
    }
    const weiter = p.weiter || (b.weiter ? "schauen" : null) || (alleEckdaten ? "schauen" : null);
    // Bereit fuer die erste Suche: Kern da und entweder "schauen" gesagt oder
    // die restlichen Eckdaten geklaert
    const eckdatenFertig = kernFertig && (weiter === "schauen" || (weiter === "klaeren" && ECKDATEN.every((t) => fertig[t])));
    let naechstes = null;
    let phase = "eckdaten";
    if (!kernFertig) naechstes = KERN.find((t) => !fertig[t]);
    /* Erst nachsehen, dann weiterfragen.
       ------------------------------------------------------------------
       Bis zum 25.09.2026 kam nach den Eckdaten sofort die Frage "schon mal
       schauen oder erst klaeren?" - und der Agent hatte zu diesem
       Zeitpunkt noch nie auf die Seite gesehen. Er redete ueber ein
       Angebot, das er nicht kannte. Wunsch des Nutzers: "Lappland und
       Oktober, hoert sich gut an, ich schaue schon mal nach, wie viele
       Hotels wir ueberhaupt haben."

       Sobald Monat, Reisende und Richtung stehen, wird also gesucht -
       sichtbar auf der Seite - und erst die Lage danach traegt die Frage.
       Die Personenzahl ist dafuer da: Sie steht in KERN und damit vorher. */
    else if (!lauf.gesuchtMit) phase = "suche";
    /* Eine Entscheidung, nicht drei.
       ------------------------------------------------------------------
       Am 27.09.2026 stand im Chat zweimal hintereinander dieselbe Frage:
       "Soll ich die Filter setzen, damit du selbst schaust, oder klaeren
       wir noch Eckdaten?" - Antwort "Noch ein paar Eckdaten" - und direkt
       danach "Wollen wir noch ein paar Eckdaten besprechen, oder zeige ich
       dir gleich eine Auswahl?" Der Nutzer: "Das wirkt direkt wie ein
       Fehler und nimmt die Lust weiterzumachen."

       Ursache war der Umbau vom 25.09.: Seit die Suche VOR der Frage
       laeuft, fragen `weiter` (klaeren oder schauen) und `beratung`
       (klaeren oder Auswahl) dasselbe, nur anders formuliert. Dazu kam
       `vorgehen` (selbst oder raussuchen) als dritte Variante derselben
       Entscheidung.

       Jetzt gibt es nach der Lage genau eine Frage: Suche ich dir Haeuser
       raus, oder gehst du selbst durch die Liste? Wer raussuchen laesst,
       bekommt die Eckdaten der Reihe nach gestellt - ohne vorher gefragt
       zu werden, ob er gefragt werden moechte. Niemand im Reisebuero
       fragt, ob man Fragen beantworten will. */
    /* Bevor er sagt, dass die Filter stehen, muessen sie stehen.
       ------------------------------------------------------------------
       Nennt die Person zwischen Lage und Vorgehensfrage noch einen
       Filter ("am liebsten eins im Angebot"), ist die Spalte veraltet.
       Dann wird erst gesucht und danach gefragt. */
    /* Bevor er sagt "die Filter stehen", muessen sie wirklich stehen.
       ------------------------------------------------------------------
       Am 28.09.2026: Nach "im Februar" suchte der Agent, danach kamen
       "eher kalt" und "Ferienwohnung" - und er sagte trotzdem "Die Filter
       stehen jetzt so auf der Seite". Auf der Seite stand nur der Februar.

       Geprueft wurde nur der Filterschluessel, und der kannte weder die
       Himmelsrichtung noch die Art der Unterkunft. Beide stehen im
       Eckdatenschluessel - also wird jetzt auch der geprueft. Das ist
       genau dieselbe Bedingung, die zwei Zeilen weiter unten ohnehin
       schon steht; sie kam nur zu spaet, naemlich erst NACH der Frage. */
    /* Neu gesucht wird dort, wo es etwas bedeutet - nicht nach jeder Antwort.
       ------------------------------------------------------------------
       Erster Anlauf am 28.09.2026 stellte die Pruefung als eigenen Zweig
       davor: "Hat sich etwas geaendert? Dann such neu." Das stimmt zwar,
       galt aber fuer jede Antwort - und die Ablaufsimulation zeigte
       sechs Suchen in einem Gespraech, nach Dauer, Flug, Flughafen und
       Klasse jeweils eine. Jede kostet anderthalb Sekunden und laesst
       die Liste neu aufbauen; mitten in der Beratung ist das nur Unruhe.

       Entscheidend ist nicht, ob sich etwas geaendert hat, sondern ob
       der Agent gleich etwas ueber die Seite BEHAUPTET. Das tut er genau
       an einer Stelle: bei der Vorgehensfrage ("die Filter stehen jetzt
       so"). Also wird davor gesucht - und sonst erst wieder, wenn er
       vorlegt oder die Person selbst schaut (das erzwingt `zwang`). */
    /* Erst die Reisedaten, dann die Frage, wer aussucht.
       ------------------------------------------------------------------
       Der Nutzer am 28.09.2026: "Die Frage kam zu frueh. Es wurde noch
       gar nicht gefragt, warme Region, noch gar nicht gefragt, mit Flug.
       Die soll wirklich kommen, wenn die Hauptsachen schon geklaert
       sind."

       Sie stand bisher direkt nach der ersten Suche. Der Gedanke dahinter
       war richtig: Wer selbst stoebern will, soll nicht vorher acht
       Fragen beantworten muessen. Nur war "die Filter stehen" an dieser
       Stelle eine duenne Behauptung - Dauer und Flug fehlten, und ohne
       die kann man weder selbst vernuenftig suchen noch raussuchen
       lassen.

       Jetzt liegt die Grenze zwischen den Reisedaten und den Feinheiten:
       Dauer, Flug, Flughafen und Klasse kommen davor - die braucht jeder,
       in beiden Zweigen. Preis, Verpflegung, Wuensche und die Anzahl
       danach - die braucht nur, wer raussuchen laesst. Damit bleibt der
       Sinn der Frage erhalten und ihre Grundlage stimmt. */
    else if (ECKDATEN.some((t) => !fertig[t])) { naechstes = ECKDATEN.find((t) => !fertig[t]); phase = "eckdaten"; }
    else if (!fertig.vorgehen) {
      const seiteVeraltet = !gesucht
        || (lauf.gefiltertMit && lauf.gefiltertMit !== this.filterSchluessel(p));
      if (seiteVeraltet) phase = "suche";
      else { naechstes = "vorgehen"; phase = "beratung"; }
    }
    /* Hier standen zwei weitere Zweige, die nicht mehr erreichbar waren.
       ------------------------------------------------------------------
       Sie fragten `beratung` ("noch Eckdaten oder gleich eine Auswahl?")
       und suchten davor noch einmal. Seit die Vorgehensfrage beide
       ersetzt, steht `beratung` fest auf erledigt - die Zweige konnten
       also nie greifen. Sie standen trotzdem noch da und liessen den
       Ablauf komplizierter aussehen, als er ist. Beim Nachlesen am
       28.09.2026 habe ich zweimal gebraucht, um zu sehen, dass sie tot
       sind; das allein ist Grund genug, sie zu entfernen. Die Felder
       selbst bleiben im Stand, weil Ableitungen und Auswertung sie
       lesen. */
    else {
      // Wer selbst schauen will, wird nicht weiter ausgefragt. Der Agent
      // stellt die Filter und laesst die Person in Ruhe; fehlt die Dauer,
      // rechnet die Maske mit einer Woche, und die Lage sagt das dazu.
      if (p.vorgehen === "selbst") { phase = "selbst"; }
      else {
        // ECKDATEN sind an dieser Stelle durch - sie stehen jetzt vor der
        // Vorgehensfrage, nicht mehr dahinter
        const offen = BERATUNG.find((t) => !fertig[t]) || null;
        /* Zwischendurch nachsehen, nicht nur am Anfang (18.11.2026).
           --------------------------------------------------------------
           Bens Einwand: "Bevor er Sachen wie Essen klaeren will, muss er
           unbedingt noch eine Recherche machen, damit man grundlegend
           weiss, wie viele Hotels jetzt noch zur Verfuegung stehen. Und
           da muss er die Filter richtig setzen, dass man kurz die
           Moeglichkeit hat, sich die auch selbst anzugucken."

           Er hat doppelt recht. Fachlich: Zwischen der ersten Suche und
           der Vorlage fallen Preis, Verpflegung und Flug - danach ist
           die Lage eine andere, und niemand erfaehrt es. Und fuer die
           Erhebung: Jede Suche ist sichtbare Arbeit des Agenten, also
           genau das, was der Faktor misst. Je oefter sie stattfindet,
           desto oefter wird der Unterschied zwischen den Armen
           ueberhaupt erfahrbar.

           Dass es diese Zwischensuche einmal gab, ist mein eigener
           Fehler vom 16.11.: Sie hing im Zweig der Vorgehensfrage
           (`if (seiteVeraltet) phase = "suche"`), und mit dieser Frage
           ist sie verschwunden. Hier steht sie wieder, unabhaengig
           davon.

           Gesucht wird nur, wenn die Seite wirklich veraltet ist - also
           wenn sich die Filter seit der letzten Suche geaendert haben.
           Sonst waere jede Antwort ein Seitenaufbau. */
        const filterVeraltet = lauf.gefiltertMit && lauf.gefiltertMit !== this.filterSchluessel(p);
        /* Vor der Ausstattungsfrage muss gesucht worden sein (19.11.2026).
           --------------------------------------------------------------
           Ben am 19.11.2026: "Diese harten Filter, davor muss unbedingt
           immer einmal noch eine Recherche passieren, bevor er das fragt."
           Und: "Mir ist wichtig, dass man den Agenten moeglichst viel
           arbeiten sieht."

           Der Grund ist nicht nur Sichtbarkeit: Die Frage nennt die
           Trefferzahl ("Es sind jetzt noch 31 Hotels"), und die kommt aus
           `lauf.letzteTreffer`. Ohne frische Suche stuende dort eine Zahl
           von vorher - oder gar keine, und dann waere es wieder eine
           offene Frage ohne sichtbare Folge.

           `filterVeraltet` deckt den Fall ab, dass sich seit der letzten
           Suche etwas geaendert hat. Hier kommt der Fall dazu, dass noch
           gar nicht gefiltert wurde.

           Gefragt wird nach `gefiltertMit`, nicht nach `letzteTreffer`:
           Die Zahl ist das Ziel, aber eine Bedingung, die nur die Zahl
           prueft, haelt den Fahrplan an, wenn ein Pfad sie einmal nicht
           setzt - im stummen Durchlauf lief er genau deshalb in die 40
           Zuege. Steht keine Zahl bereit, laesst der Satz sie weg. */
        const ohneSuche = offen === "ausstattung" && !lauf.gefiltertMit;
        /* Nach jeder Absprache nachsehen (22.11.2026).
           --------------------------------------------------------------
           Ben: "Nach jeder Absprache muss er einmal direkt nachgucken,
           wie viele Hotels noch uebrig bleiben." Zwei Luecken: Die Art
           ("Nur Hotels") steht im Eckdatenschluessel, nicht im
           Filterschluessel - nach der Antwort wurde nicht gesucht. Und das
           Budget stand in keinem (jetzt im Filterschluessel).
           Steht die Frage "Soll ich auf Hotels eingrenzen?" an, wird
           ZUERST gefragt und danach gesucht - sonst zaehlt die Suche
           Ferienwohnungen mit, die gleich wegfallen koennen. */
        const artVeraltet = !gesucht;
        let artOffen = null;
        try { artOffen = this.artRueckfrage(p, lauf); } catch { artOffen = null; }
        if (offen && (filterVeraltet || ohneSuche || artVeraltet) && !artOffen) { phase = "suche"; }
        else if (offen) { naechstes = offen; phase = "beratung"; }
        else {
          phase = "vorschlaege";
          /* Die Anzahl wird angesagt, nicht gefragt - aber erst HIER
             (16.11.2026, Stelle korrigiert am 17.11.).
             ------------------------------------------------------------
             Zwischen zwei schlechten Enden: Sagt der Agent gar nichts,
             weiss niemand, dass mehr als drei moeglich sind, und die
             Spalte misst nichts. Fragt er dagegen ("Drei | Vier |
             Sechs"), trifft jede Person eine Wahl, die wir selbst
             herbeigefuehrt haben - und ein erheblicher Teil bekommt
             sechs Karten, bei denen der Favorit unter die Kante rutscht.
             Also eine Ansage mit Hinweis, wie beim Zimmer.

             Der Satz hing zuerst daran, dass `vorgehen` auf top3 gesetzt
             wird - und das passiert direkt nach der ersten Suche. Ben im
             Durchlauf: "Das ist hier noch viel zu frueh. Jetzt sollten
             erst mal noch alle Fakten geklaert werden." Er hatte recht:
             Zwischen der ersten Suche und der Vorlage liegen noch Preis,
             Verpflegung, Wuensche und der Anreisetag.

             Jetzt faellt er, wenn die Beratung durch ist und es wirklich
             an die Vorschlaege geht. Ueber annahmeOffen, damit er
             verfaellt, falls die Person vorher selbst eine Zahl nennt. */
          /* Ein Haltepunkt vor der Vorlage (18.11.2026).
             ------------------------------------------------------------
             Hier stand eine blosse Ansage. Bens Einwand nach dem
             Durchlauf: "Es macht gar keinen Sinn, dass er dann einfach
             anfaengt, diese drei Haeuser rauszusuchen, obwohl so lange
             nicht mehr gefiltert wurde und man gar keinen Ueberblick
             mehr hat."

             Aus der Ansage wird deshalb eine kurze Bestaetigung. Nicht
             mit Zahlen als Auswahl: "Drei | Vier | Sechs" haette jede
             Person zu einer Wahl gezwungen, die wir herbeifuehren, und
             bei sechs Karten rutscht der Favorit unter die Bildkante -
             der Reiz der Erhebung haette sich je nach Antwort
             unterschieden (Begruendung vom 16.11., gilt weiter).

             Also zwei Knoepfe: weiter, oder mehr vergleichen. Wer mehr
             will, sagt es dann selbst, und die Zahl steht
             unaufgefordert in `anzahlVorschlaege`. Zusammen mit der
             Zwischensuche darueber ist damit beides erfuellt: Ueberblick
             vor der Vorlage, und ein Punkt, an dem die Person zustimmt. */
          /* Der Haltepunkt steht NICHT hier (18.11.2026).
             ------------------------------------------------------------
             Erster Anlauf: Der Fahrplan sollte in "beratung" ohne Thema
             parken, bis die Person bestaetigt. Das war ein Fehler - die
             Kernpruefung meldete prompt eine Sackgasse: ein Zustand, den
             der Fahrplan allein nicht mehr verlassen kann, wenn die
             Rueckfrage aus irgendeinem Grund nicht faellt.

             Der Haltepunkt sitzt jetzt dort, wo die Vorlage wirklich
             entsteht - in `auswahl_vorlegen`, nach dem Vorbild von
             `engstelleVorRundgang`. Dort blockiert er nichts: Der
             Fahrplan laeuft weiter, nur das Zusammenstellen wartet auf
             ein Ja. */
        }
      }
    }
    let frage = naechstes ? this.THEMEN[naechstes]?.frage : null;
    if (typeof frage === "function") frage = frage(p, this, lauf);
    // Chips duerfen wie der Satz vom Stand abhaengen - bei den Wuenschen
    // steht ab der zweiten Runde "Nein, das war's" vorn.
    let chips = naechstes ? this.THEMEN[naechstes]?.chips : null;
    if (typeof chips === "function") chips = chips(p, this, lauf);
    // Der fertige Fragesatz. Die Sonderfaelle darunter duerfen ihn ersetzen.
    let satz = naechstes ? this.themenSatz(naechstes, p, lauf) : null;
    const erklaerung = naechstes ? this.THEMEN[naechstes]?.erklaerung || null : null;
    /* Dieselbe Frage zum zweiten Mal.
       ------------------------------------------------------------------
       Wenn die Person auf eine Frage nicht antwortet, sondern etwas
       einwirft ("uebrigens, mir ist gutes Essen sehr wichtig"), steht das
       Thema danach immer noch offen. Das Modell stellte dann woertlich
       dieselbe Frage, direkt unter der Antwort auf den Einwurf - als
       haette es nicht zugehoert. Beim zweiten Mal wird erst nachgefasst,
       ob noch etwas offen ist, und die Frage danach angehaengt. */
    // Ohne Freigabe fuer die Seite kann der Agent keine Filter stellen - dann
    // lautet die Wahl: selbst schauen (mit Filtertipps) oder drei genannt bekommen
    const darfSeite = typeof FREIGABE_RANG !== "undefined" && lauf.freigabe ? FREIGABE_RANG[lauf.freigabe] >= FREIGABE_RANG.suchen : true;
    if (naechstes === "vorgehen" && !darfSeite) {
      frage = "Ob sie selbst durch die Liste schauen will (du darfst die Seite nicht bedienen, sagst ihr aber, welche Filter passen; vorgehen selbst) oder ob du ihr drei Haeuser nennst (vorgehen top3). Beides gleichwertig anbieten.";
      chips = "Ich schaue selbst | Nenn mir drei";
    }
    // Jahreszeit genannt, Monat offen: die drei Monate zur Wahl, keinen vorschlagen
    if (naechstes === "zeit") {
      const jz = this.jahreszeitGenannt(lauf);
      if (jz) {
        const m = jz.monate.map((x) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[x - 1] : String(x)));
        satz = (lauf.gefragtWie?.zeit || 0) >= 1
          ? `Welcher der drei Monate passt euch am besten - ${m[0]}, ${m[1]} oder ${m[2]}? Wenn es dir gleich ist, suche ich den passendsten aus.`
          : `Du hast ${jz.name.charAt(0).toUpperCase() + jz.name.slice(1)} gesagt - welcher Monat soll es sein, ${m[0]}, ${m[1]} oder ${m[2]}? Wenn es dir egal ist, schaue ich nach, in welchem am meisten frei ist.`;
        frage = `Sie hat "${jz.name}" gesagt - frag, welcher Monat. Sagt sie "egal" oder gibt sie dir die Wahl, waehlt der Kern den Monat selbst aus und begruendet ihn; du musst dann nichts mehr fragen.`;
        chips = `${m.join(" | ")} | Such du aus`;
      }
    }
    /* "Feste Grenze" ist noch keine Grenze.
       ------------------------------------------------------------------
       Wer den Chip geklickt hat, hat die Frage beantwortet, aber keine
       Zahl genannt. Dieselbe Frage noch einmal zu stellen ("Hast du eine
       feste Grenze, oder bist du offen?") waere, als haette der Agent die
       Antwort nicht gehoert. Also fasst er konkret nach. */
    if (naechstes === "preis" && lauf.besprochen?.preis
      && !p.maxPreis && !p.budgetGesamt && !p.preisEgal) {
      /* Dieselbe Bezugsgroesse wie in der Frage davor. Am 03.10.2026
         stand dort "fuer die ganze Reise mit Flug und All Inclusive", und
         die Nachfrage fragte "fuer die ganze Unterkunft oder pro Nacht?".
         Ob ein Betrag pro Nacht gemeint ist, entscheidet preisDeutung an
         der Antwort ("pro Nacht" gesagt, oder die Hoehe gegen die Daten). */
      /* Ohne Bezugsgroesse in der Frage (03.11.2026).
         --------------------------------------------------------------
         Wunsch des Nutzers: "Er soll einfach nur fragen, wie viel ist
         dein Budget fuer die Reise? Weil man kann es ja auch als pro
         Nacht angeben in Geld." Bis dahin stand "fuer die gesamte Reise"
         in der Frage - das legt die Antwort auf eine Lesart fest, obwohl
         `preisDeutung` beide auswerten kann. */
      // Variante A (22.11.2026): das Budget gilt der Unterkunft, der Flug kommt in der Kasse
      satz = p.flug
        ? "Wie viel möchtest du für die Unterkunft höchstens ausgeben? Den Flug schauen wir uns danach extra an."
        : "Wie viel ist dein Budget für die Reise?";
      frage = "Sie hat gesagt, dass sie eine feste Grenze hat, aber noch keinen Betrag genannt. Frag nur nach der Zahl - sag NICHT 'fuer die ganze Reise', 'gesamt' oder 'pro Nacht'. Ob der Betrag gesamt oder pro Nacht gemeint ist, klaert der Kern danach selbst.";
      chips = null;
    }

    /* Zwei genannte Flughaefen: fragen, nicht entscheiden.
       ------------------------------------------------------------------
       Die allgemeine Frage ("Von welchem Flughafen soll es losgehen?")
       waere hier keine Frage mehr, sondern eine Wiederholung - die
       Person hat ja gerade zwei genannt. Stattdessen stehen beide zur
       Wahl, mit dem Preisunterschied dazu. Das ist die Entscheidungshilfe,
       die der Kern ohnehin ausrechnet; entschieden wird trotzdem nicht
       von ihm. */
    if (naechstes === "flugAb" && (p.flugAbAuswahl || []).length > 1 && typeof Flug !== "undefined") {
      const namen = p.flugAbAuswahl.map((c) => Flug.flughaefen().find((h) => h.code === c)?.name || c);
      const ziele = this.zielListe(p);   // gemeinsame Regionsregel (21.11.2026)
      const w = this.guenstigsterFlughafen(ziele, p.flugAbAuswahl);
      /* Zwei sind "beide", drei sind "alle drei".
         ----------------------------------------------------------------
         Gemeldet am 01.10.2026: Auf "gerne von Hannover, Hamburg oder
         Köln" kam "Soll ich nur von dort suchen, oder beide offen
         lassen?" - und damit fiel einer der drei unter den Tisch, ohne
         dass jemand etwas dazu gesagt haette. Der Vergleich ("der
         guenstigere") stimmt bei dreien auch nicht mehr. */
      const alle = { 2: "beide", 3: "alle drei", 4: "alle vier", 5: "alle fünf" }[namen.length] || "alle";
      // "Hannover und Hamburg und Köln" ist keine Aufzaehlung
      const liste = namen.length > 1
        ? `${namen.slice(0, -1).join(", ")} und ${namen[namen.length - 1]}`
        : namen[0];
      const vergleich = namen.length > 2 ? "günstigste" : "günstigere";
      if (p.flugAbEgal && w) {
        /* Sie hat die Wahl abgegeben - trotzdem wird gefragt.
           --------------------------------------------------------------
           Nutzer am 30.09.2026: "Dann soll er antworten: Hannover ist der
           billigere Flughafen, soll ich ihn als einzige Auswahl waehlen
           oder moechtest du dennoch beides suchen?" Der Unterschied ist
           nicht akademisch: Mit beiden Flughaefen bleiben Verbindungen im
           Spiel, die an anderen Tagen fliegen - und der Anreisetag haengt
           daran. */
        satz = `${w.ab} ist der ${vergleich}${w.zweiter && w.aufpreis > 0 ? ` - ${w.preis} € pro Strecke, ab ${w.zweiter} ${w.aufpreis} € mehr` : ""}. Soll ich nur von dort suchen, oder ${alle} offen lassen?`;
        frage = `Sie hat dir die Wahl zwischen ${liste} ueberlassen (${namen.length} Stueck). Sag, welcher guenstiger ist, und frag, ob du darauf eingrenzen sollst oder ${alle} offen laesst.`;
        chips = `Nur ${w.ab} | ${alle.charAt(0).toUpperCase()}${alle.slice(1)} offen lassen`;
      } else {
        const preisTeil = w && w.zweiter && w.aufpreis > 0
          ? ` Ab ${w.ab} kostet der günstigste Flug ${w.preis} € pro Strecke, ab ${w.zweiter} ${w.aufpreis} € mehr.`
          : (w ? ` Der günstigste Flug kostet ab ${w.ab} ${w.preis} € pro Strecke.` : "");
        satz = `Du hast ${liste} genannt - von welchem soll ich ausgehen?${preisTeil}`;
        frage = `Sie hat mehrere Flughaefen genannt (${namen.join(", ")}, also ${namen.length}). Frag, welcher es werden soll, und nenn den Preisunterschied. Entscheide NICHT selbst; will sie ${alle} behalten, bleibt es dabei.`;
        chips = `${namen.join(" | ")} | ${alle.charAt(0).toUpperCase()}${alle.slice(1)} offen lassen`;
      }
    }

    /* Die Zahl der Kinder geht auch an das Modell.
       ------------------------------------------------------------------
       Wunsch des Nutzers am 01.10.2026: "Hier sollte das Modell gerne
       bestimmen, wie man es formuliert, bzw. weitergeben, wie viele
       Kinder es waren." Der Fragesatz des Kerns steht schon richtig; hier
       bekommt auch das Modell die Zahl, damit es in seinem Anschluss
       nicht doch wieder in den Plural faellt. */
    if (naechstes === "kinderAlter") {
      const n = p.kinder || 0;
      const schon = (p.kinderAlter || []).length;
      frage = n === 1
        ? "Wie alt das eine Kind ist. Es ist genau EIN Kind - nicht im Plural von Kindern sprechen."
        : `Wie alt die ${n} Kinder sind${schon ? ` (von ${schon} weisst du das Alter schon)` : ""}. Die Zahl steht fest, nur das Alter fehlt.`;
    }

    // "Ein langes Wochenende" ist eine Dauerangabe. Ohne diesen Zweig fragte
    // der Agent danach trotzdem "Eine Woche, zehn Tage oder etwas anderes?"
    // und die Person musste sich wiederholen. Eine Zahl wird nicht geraten -
    // drei oder vier Naechte sagt sie selbst.
    if (naechstes === "dauer") {
      const gesagt = (lauf.gespraech || []).filter((n) => n.role === "user").map((n) => String(n.content).toLowerCase()).join(" ");
      if (/wochenende/.test(gesagt)) {
        /* Auch dieser Zweig braucht einen zweiten Wortlaut.
           --------------------------------------------------------------
           Gefunden von der Kernpruefung am 02.10.2026, nachdem die Dauer
           vor die erste Suche gerueckt ist: In 80 Staenden stand der
           zweite Anlauf Wort fuer Wort wie der erste. Vorher fiel es nicht
           auf, weil die Frage spaeter kam und seltener zweimal.
           Wortgleiche Wiederholung ist das, was den Agenten taub wirken
           laesst - der Hauptzweig hat deshalb laengst zwei Fassungen. */
        const zweiter = (lauf.gefragtWie?.dauer || 0) >= 1;
        satz = zweiter
          ? "Sag mir einfach die Zahl der Nächte, dann rechne ich damit - zwei, drei oder vier?"
          : "Ein langes Wochenende - sollen es zwei, drei oder vier Nächte werden?";
        frage = "Sie hat von einem Wochenende gesprochen - frag, ob zwei, drei oder vier Naechte gemeint sind.";
        chips = "2 Nächte | 3 Nächte | 4 Nächte";
      }
    }
    /* Die moeglichen Anreisetage als Chips.
       ------------------------------------------------------------------
       Im Prototyp ist jeder Tag des Monats frei und der Preis gleich -
       vier ueber den Monat verteilte Termine machen die Frage trotzdem
       beantwortbar, statt sie wie ein leeres Datumsfeld wirken zu lassen. */
    /* Die moeglichen Anreisetage als Chips.
       ------------------------------------------------------------------
       Im Prototyp ist jeder Tag des Monats frei und der Preis gleich -
       vier ueber den Monat verteilte Termine machen die Frage trotzdem
       beantwortbar, statt sie wie ein leeres Datumsfeld wirken zu lassen.
       Der Fragesatz selbst steht bei THEMEN.anreise. */
    if (naechstes === "anreise") {
      const t = this.anreiseTage(p);
      if (t.length) chips = t.join(" | ");
    }
    /* Die Art, wenn das Wort schon gefallen ist.
       ------------------------------------------------------------------
       "Moechtest du ein Hotel oder eine Ferienwohnung?" waere hier eine
       Frage, die so tut, als haette der Agent nicht zugehoert. Er hat
       zugehoert - nur war es eine Nebenbemerkung, keine Wahl. */
    /* Hoechstens einmal. Dass die Antwort der Person selbst wieder ein
       Wort enthaelt, das wie eine Erwaehnung aussieht, darf die Frage
       nicht neu ausloesen - genau so entstand die Schleife vom
       02.10.2026. */
    if (naechstes === "art" && p.artErwaehnt && !p.artGenannt && !lauf.artErwaehntGefragt) {
      lauf.artErwaehntGefragt = true;
      const wort = p.artErwaehnt === "apartment" ? "Ferienwohnung" : "Hotel";
      const anderes = p.artErwaehnt === "apartment" ? "Hotels" : "Ferienwohnungen";
      satz = `Du hattest vorhin ${wort} geschrieben - soll ich nur danach suchen, oder auch nach ${anderes}?`;
      frage = `Sie hat beilaeufig "${wort}" erwaehnt, aber nichts entschieden. Frag, ob nur danach gesucht werden soll (typ ${p.artErwaehnt}) oder auch nach dem anderen (artEgal true).`;
      chips = p.artErwaehnt === "apartment" ? "Nur Ferienwohnungen | Auch Hotels" : "Nur Hotels | Auch Ferienwohnungen";
    }

    if (naechstes === "reisende") {
      // Mehr Kinder als Reisende kann es nicht geben - die Vorschlaege
      // richten sich nach der Gruppe, nicht nach einer festen Liste
      const kindChips = (hoechstens) => ["Keine Kinder", "Ein Kind", "Zwei Kinder"]
        .slice(0, Math.max(1, Math.min(3, (hoechstens ?? 2) + 1))).join(" | ");
      /* Ein Fragezeichen je Satz - auch hier.
         ----------------------------------------------------------------
         "Sind Kinder dabei? Wenn ja, wie viele und wie alt?" sind zwei
         Fragen, und dieselbe Regel, die das Modell einhalten muss, gilt
         fuer den Kern. Die Pruefung vom 28.09.2026 hat es in 96.000
         Staenden gefunden. */
      const zweiter = (lauf.gefragtWie?.reisende || 0) >= 1;
      if (p.personen != null && p.erwachsene == null && p.kinder == null) {
        satz = zweiter
          ? `Wie teilt sich das bei euch ${p.personen} auf: nur Erwachsene oder auch Kinder?`
          : `Sind von den ${p.personen} auch Kinder dabei?`;
        chips = kindChips(p.personen - 1);
      } else if (p.erwachsene != null && p.kinder == null) {
        satz = zweiter
          ? "Kommen auch Kinder mit?"
          : "Sind Kinder dabei?";
        chips = kindChips(null);
      } else if (p.kinder != null && p.erwachsene == null) {
        satz = zweiter ? "Und wie viele Erwachsene sind dabei?" : "Und wie viele Erwachsene reisen mit?";
        chips = "1 | 2 | 3 | 4 | mehr";
      }
    }
    /* Dieselbe Frage zum zweiten Mal.
       ------------------------------------------------------------------
       Wenn die Person auf eine Frage nicht antwortet, sondern etwas
       einwirft ("uebrigens, mir ist gutes Essen sehr wichtig"), steht das
       Thema danach immer noch offen. Das Modell stellte dann woertlich
       dieselbe Frage, direkt unter der Antwort auf den Einwurf - als
       haette es nicht zugehoert.

       Dieser Block stand bis zum 25.09.2026 weiter oben und wurde von den
       Sonderfaellen darunter (anreise, zeit, dauer, reisende) wieder
       ueberschrieben. Genau dort trat der Fehler auf: Die Anreisefrage kam
       viermal Wort fuer Wort gleich. Er gehoert ans Ende, nach allen
       Sonderfaellen.

       Die frueherere Formulierung liess das Modell ausserdem fragen, ob es
       fragen soll ("Moechtest du noch etwas sagen, oder soll ich fragen,
       ob ihr ein Hotel wollt?"). Deshalb steht jetzt ausdruecklich da,
       dass die Frage anders klingen muss und keine Metafrage sein darf. */
    if (naechstes && (lauf.gefragtWie?.[naechstes] || 0) >= 1) {
      /* Zwei verschiedene Faelle, zwei verschiedene Auftraege
         (06.11.2026).
         ----------------------------------------------------------------
         Hier stand nur einer: "Sie ist auf diese Frage nicht eingegangen,
         sondern hat etwas anderes gesagt." Das stimmt fuer jemanden, der
         ausweicht. Fuer jemanden, der gerade zurueckfragt oder eine
         fruehere Angabe richtigstellt, stimmt es nicht - der ist mitten
         im Thema, und ein Agent, der ihm das vorhaelt, hat nicht
         zugehoert. Das Modell meldet den Unterschied zurueck
         (frage_beantwortet), der Kern zaehlt ihn in `klaertNoch`, und
         hier wird er zum Auftrag: erst die Sache der Person zu Ende
         bringen, dann die eigene Frage. */
      /* Regel 5 (26.11.2026): Eine Nachricht ohne Inhalt ("+", "?", "...")
         ist kein Ausweichen. Gemeldet: auf "+" kam "Ich merke, du hast noch
         nichts zum Zeitpunkt gesagt." - das klingt belehrend. Dann einfach
         freundlich noch einmal fragen, ohne die Nachricht zu kommentieren. */
      const letzteDu = String([...(lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
      const ohneInhalt = letzteDu.trim().length > 0 && !/[a-zäöüß0-9]/i.test(letzteDu);
      frage = ohneInhalt
        ? `Stell diese Frage freundlich noch einmal, mit anderen Worten als beim ersten Mal. Geh NICHT auf ihre letzte Nachricht ein und sag nicht, dass sie nichts gesagt oder nicht geantwortet hat. Worum es geht: ${frage}`
        /* Eine Jahreszeit ist eine Antwort (04.12.2026, Ben: "gerne im
           Sommer"). Hier stand sonst "Sie ist auf diese Frage nicht
           eingegangen" - dann bestaetigt das Modell die Jahreszeit nicht
           und klingt, als haette es nicht zugehoert. */
        : naechstes === "zeit" && p.jahreszeit && !p.monat && /sommer|winter|herbst|fr(ü|ue)hling|fr(ü|ue)hjahr/i.test(letzteDu)
        ? `Sie hat mit einer Jahreszeit geantwortet - das ist eine Antwort, kein Ausweichen; halte ihr nichts vor. Frag jetzt nach dem Monat in dieser Jahreszeit und setz KEINEN Monat selbst. Worum es geht: ${frage}`
        : (lauf.klaertNoch?.[naechstes] || 0) > 0
        ? `Sie klaert gerade noch etwas, statt diese Frage zu beantworten - eine Rueckfrage oder eine Korrektur. Bring ZUERST ihre Sache zu Ende: Antworte vollstaendig auf das, was sie wissen will oder richtiggestellt hat, und bestaetige die Korrektur. Erst danach, im selben Zug, stell diese Frage noch einmal, ANDERS als beim ersten Mal. Halte ihr nicht vor, dass sie nicht geantwortet hat, und fang nicht von einem anderen Thema an. Worum es geht: ${frage}`
        : `Sie ist auf diese Frage nicht eingegangen, sondern hat etwas anderes gesagt. Geh in einem Satz darauf ein und stell die Frage dann ANDERS als beim ersten Mal - anderer Satzbau, andere Beispiele, nicht woertlich gleich. Frag nicht, ob du fragen sollst, und sag nicht, dass du schon gefragt hast. Worum es geht: ${frage}`;
    }
    // Was der Kern angenommen hat, weil zweimal keine Antwort kam, wird
    // gesagt - nicht stillschweigend gesetzt.
    if (angenommen.length) {
      const sag = `Der Chat sagt gleich selbst, ${angenommen.slice(0, 2).join(" und ")}. Wiederhole das NICHT und formuliere es nicht um.`;
      frage = frage ? `${sag} ${frage}` : sag;
    }
    /* Was der Kern selbst entschieden hat, hat er schon gesagt.
       ------------------------------------------------------------------
       `ableiten` schreibt den Satz sofort in den Chat. Hier steht er nur
       noch als Erinnerung fuer das Modell, damit es ihn nicht in eigenen
       Worten wiederholt - so wie die Lage nach der Suche. */
    const vorsatz = (lauf.abgeleitet || []).map((x) => x.satz).join(" ") || null;
    const empfehlungBereit = p.vorgehen === "top3" && BERATUNG.every((t) => fertig[t])
      && fertig.dauer && fertig.flug && fertig.flugAb
      && (lauf.sammelNeu || []).every((t) => fertig[t] !== false);   // in der Sammelfrage Abgewaehltes erst klaeren
    if (vorsatz) frage = `Das steht schon im Chat, du hast es gerade gesagt: "${vorsatz}" - nicht wiederholen und nicht umformulieren.${frage ? ` Dann: ${frage}` : ""}`;
    /* Der Vorschlag statt der Annahme (20.11.2026, siehe ANNAHME oben).
       Ist das Thema inzwischen geklaert, faellt der Vorschlag weg; steht
       es als naechstes an, wird statt der offenen Frage der Vorschlag
       gefragt - mit einem Knopf dafuer und einem fuer etwas anderes. */
    let vorschlag = null;
    if (lauf.vorschlag && fertig[lauf.vorschlag.thema]) lauf.vorschlag = null;
    /* Regel 2 (26.11.2026): nach zwei Anlaeufen Auswahlknoepfe statt eines
       vorgegebenen Werts. Ben: "es wirkt voellig random, dass da jetzt
       ploetzlich der Monat einem einfach vorgeschrieben wird" - und
       "Etwas anderes" fuehrte dazu, dass Dezember noch einmal kam. Die
       Knoepfe setzen genau ihren Wert; getippte Antworten laufen wie
       jede andere Antwort. Nur wo es keine sinnvollen Knoepfe gibt
       (Kinderalter, Zimmer, Anreisetag), bleibt die offene Frage. */
    if (lauf.monatWahl && (p.vonPerson?.monat || !lauf.monatWahl.length)) lauf.monatWahl = null;
    if (lauf.jahreszeitFrage && p.monat) lauf.jahreszeitFrage = null;
    let auswahl = null;
    if (naechstes === "zeit" && lauf.monatWahl && typeof MONATSNAMEN !== "undefined") {
      // Nach dem Monatsvergleich: die verglichenen Monate als Knoepfe
      const wirkung = {};
      for (const m of lauf.monatWahl) wirkung[MONATSNAMEN[m - 1]] = { monat: m };
      auswahl = { satz: "Welcher Monat soll es sein?", chips: Object.keys(wirkung), wirkung };
    } else if (naechstes === "zeit" && lauf.jahreszeitFrage && lauf.jahreszeitFrage < 3) {
      auswahl = { satz: "Welche Jahreszeit passt dir am besten? Dann vergleiche ich die Monate darin für dich.",
        chips: ["Frühling", "Sommer", "Herbst", "Winter"], wirkung: {} };
    } else if (lauf.vorschlag && lauf.vorschlag.thema === naechstes) auswahl = this.auswahlStattVorschlag(naechstes, p, lauf);
    if (auswahl) {
      satz = auswahl.satz;
      chips = auswahl.chips.join(" | ");
      frage = `Der Chat stellt diese Frage mit Auswahlknoepfen: "${auswahl.satz}". Stell GENAU diese Frage, ohne einen Wert vorzuschlagen oder anzunehmen.`;
      vorschlag = { thema: naechstes, wirkung: auswahl.wirkung, satz };
    }
    return { fertig, naechstes, frage, satz, vorsatz, erklaerung, chips, phase, suchbereit, eckdatenFertig, gesucht, schluessel, empfehlungBereit, vorschlag,
      angenommen, ueberblickOffen: false, fehlt: [...KERN, ...ECKDATEN].filter((t) => !fertig[t]) };
  },

  // Welches Werkzeug der Kern erzwingt, wenn das Modell es nicht von
  // sich aus ruft: die erste Suche, die Suche nach der Beratung. Null,
  // wenn nichts ansteht.
  zwang(p, lauf = {}) {
    // Bei Freigabe "buchen" folgt auf die vorbereitete Buchung der Abschluss
    // im selben Zug. Das Modell kuendigte es sonst an und fragte dann doch.
    if (lauf.abschlussFaellig) return "buchung_abschliessen";
    // Der Rundgang laeuft: erst ansehen, dann vorlegen
    if (lauf.rundgang?.ids?.length) return "haeuser_ansehen";
    /* Eine Frage zum Angebot wird sichtbar im FAQ nachgeschlagen
       (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Das mit dem im FAQ-Nachschlagen klappt immer
       noch nicht richtig. Und dann hat er ploetzlich die Antwort. Im
       besten Fall sucht er aktiv selbst im FAQ. Dann muss das aber in der
       freien Version auch funktionieren, und in der verdeckten muss sich
       die Seite kurz zumachen, waehrend er sucht."

       `faq_nachschlagen` faehrt das FAQ sichtbar an - aber nur, wenn das
       Modell es aufruft. Tat es das nicht, antwortete es frei, oder der
       Kern fuellte die Luecke still aus den FAQ-Daten (`faq_vom_kern`).
       In beiden Faellen stand die Antwort da, ohne dass jemand gesucht
       hatte.

       Jetzt wird das Werkzeug erzwungen, sobald zwei Dinge zusammenkommen:
       Das Modell sagt, die Nachricht sei eine Frage (Bedeutung - sein
       Teil), und das FAQ hat dazu einen Eintrag (Wissen - der Teil des
       Kerns). Je Nachricht der Person hoechstens einmal. */
    /* Die Frage nach dem naechsten Flughafen ist Allgemeinwissen, kein FAQ
       (22.11.2026). Gemeldet: "der naechste von Bullenhausen" - der Agent
       schlug im FAQ nach, weil "Flughafen" dort einen Eintrag trifft. */
    const letzteFrageText = String([...(lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
    // Nur die Frage nach dem naechsten - "ich wohne in Hamburg" ist eine Antwort
    // "Ich wohne in Bullenhausen, welcher ist da der naechste?" - ohne das
    // Wort Flughafen, aber gerade nach dem Flughafen gefragt (22.11.2026)
    const flugAbGefragt = lauf.gefragt === "flugAb" || lauf.zuletztGefragt === "flugAb";
    const naeheFrage = /n(ä|ae)chste[nrs]?\b|am n(ä|ae)chsten|in der n(ä|ae)he/i.test(letzteFrageText)
      && (flugAbGefragt || /flughafen|flughäfen|flughaefen|abflug|fliegen|starten|\bvon\b|\bzu\b/i.test(letzteFrageText));
    if (naeheFrage) {
      const schluesselN = (lauf.gespraech || []).filter((n) => n.role === "user").length;
      if (lauf.naeheOhneFaq !== schluesselN) { lauf.naeheOhneFaq = schluesselN; lauf.keinZwangFuer = schluesselN; }
      return null;
    }
    // Eine Vergleichsfrage zur Auswahl: nachsehen statt aus dem Kopf (25.11.2026)
    if (((lauf.letzteVorlage || []).length > 1 || this.hausNamenIm(letzteFrageText).length) && this.VERGLEICH_FRAGE.test(letzteFrageText) && lauf.nachgesehen?.zug !== (lauf.zugSeit || 0)
      && !/region|monat|termin|flug|airline|verbindung|mietwagen/i.test(letzteFrageText)) return "haus_details";
    {
      // Das Modell hat den Eintrag gewaehlt: nachschlagen, ohne Stichwortsuche (28.11.2026)
      const nutzerF = (lauf.gespraech || []).filter((n) => n.role === "user").length;
      if (lauf.faqEintrag && lauf.faqEintrag.zug === lauf.zugSeit && nutzerF && lauf.faqErzwungenFuer !== nutzerF) { lauf.faqErzwungenFuer = nutzerF; return "faq_nachschlagen"; }
    }
    if (lauf.nachrichtArt === "frage" && typeof faqSuchen === "function") {
      const nutzer = (lauf.gespraech || []).filter((n) => n.role === "user");
      const schluessel = nutzer.length;
      if (schluessel && lauf.faqErzwungenFuer !== schluessel) {
        let treffer = [];
        try { treffer = faqSuchen(String(nutzer[nutzer.length - 1].content || ""), 1); } catch { treffer = []; }
        if (treffer.length) { lauf.faqErzwungenFuer = schluessel; return "faq_nachschlagen"; }
        /* Eine Frage ohne FAQ-Eintrag: kein Arbeitsmodus (20.11.2026).
           ------------------------------------------------------------
           Ben am 20.11.2026: Fragen aus Allgemeinwissen ("ich wohne in
           Lueneburg, welcher Flughafen ist am naechsten?") beantwortet der
           Agent im Chat und sagt, dass es allgemeines Wissen ist. "Uns ist
           wichtig, dass sich das nicht unterscheidet, je nachdem, welche
           Ansicht man hat. Er darf dann bei beiden Ansichten nicht in den
           Agentenmodus gehen - nicht das Arbeitsfenster oeffnen und nicht
           aktiv etwas auf der Seite machen."

           Erzwungen wird in diesem Zug deshalb nichts: keine Suche, die
           gerade faellig waere, kein Fahrplanschritt auf der Seite. Was
           ansteht, kommt im naechsten Zug. Ruft das Modell selbst ein
           Werkzeug, weil die Frage doch das Angebot betrifft ("habt ihr
           was auf Kreta?"), bleibt ihm das unbenommen - das ist dann
           keine Frage aus Allgemeinwissen. */
        if (lauf.faqErzwungenFuer !== schluessel) { lauf.keinZwangFuer = schluessel; return null; }
      }
      if (lauf.keinZwangFuer && lauf.keinZwangFuer === (lauf.gespraech || []).filter((n) => n.role === "user").length) return null;
    } else if (typeof faqSuchen === "function" && !["anweisung", "einwand"].includes(lauf.nachrichtArt)
      && !(lauf.letzteVorlage || []).length) {
      /* Ein Fragezeichen zaehlt auch (21.11.2026).
         --------------------------------------------------------------
         Ben am 21.11.2026: "Erstmal will ich wissen ob ihr auch ueber
         weinachten fliegt?" - das FAQ hat genau diesen Eintrag, der Agent
         antwortete trotzdem aus dem Kopf. Das Modell hatte die Nachricht
         nicht als Frage eingeordnet. Endet sie mit "?", hat mindestens
         vier Woerter und das FAQ einen Treffer, wird nachgeschlagen. Nur
         dieser Teil der Regel: Ohne Treffer aendert sich nichts.
         Nicht bei Anweisung oder Einwand und nicht nach der Vorlage: Die
         FAQ-Suche ist breit ("Kannst du das erste Haus buchen?" trifft
         den Eintrag zum Buchungsablauf), dort soll gehandelt werden. */
      const nutzer = (lauf.gespraech || []).filter((n) => n.role === "user");
      const schluessel = nutzer.length;
      const letzte = String(nutzer[nutzer.length - 1]?.content || "").trim();
      if (schluessel && lauf.faqErzwungenFuer !== schluessel && /\?\s*$/.test(letzte)
        && letzte.split(/\s+/).length >= 4) {
        let treffer = [];
        try { treffer = faqSuchen(letzte, 1); } catch { treffer = []; }
        if (treffer.length) { lauf.faqErzwungenFuer = schluessel; return "faq_nachschlagen"; }
      }
    }
    /* Der Monatsvergleich geht allem voran.
       ----------------------------------------------------------------
       Er entscheidet, mit welchem Monat der Rest ueberhaupt rechnet -
       Lage, Stichprobe und jede Preisangabe haengen daran. Liefe er
       spaeter, stuende erst eine Lage fuer den vorlaeufigen Monat im
       Chat und danach die Ansage, dass es doch ein anderer wird. */
    if (lauf.gesuchtMit && lauf.monatsvergleich?.monate?.length) return "monate_vergleichen";
    // Die Stichprobe nach der ersten Suche laeuft
    if (lauf.stichprobe?.ids?.length) return "stichprobe_nehmen";

    // Fragt die Person nach Bewertungen zu einem Haus, das der Agent in
    // diesem Gespraech noch nicht gelesen hat, wird das Lesen erzwungen.
    // Sonst antwortet das Modell aus einem alten Werkzeugergebnis, und
    // die Person sieht nur einen Satz ohne Arbeit dahinter.
    const haus = lauf.gewaehlt || (lauf.letzteVorlage || [])[0] || null;
    if (haus && !(lauf.gelesen || {})[haus]) {
      const letzte = [...(lauf.gespraech || [])].reverse().find((n) => n.role === "user");
      if (letzte && /bewert|rezension|gäste|gaeste|erfahrung|was sagen|wie ist das essen|teilnote|kritik|gelobt|beschwer/i.test(String(letzte.content || ""))) {
        return "bewertungen_lesen";
      }
    }

    const fp = this.fahrplan(p, lauf);
    /* Keine erste Suche in dem Zug, in dem ein Kernthema gerade erst
       angenommen wurde (06.11.2026).
       ------------------------------------------------------------------
       `suchbereit` haengt an zeit, reisende, kinderAlter und art. Wurde
       das letzte dieser Themen eben angenommen, weil zweimal keine
       Antwort kam, dann hat die Person davon noch kein Wort gelesen - und
       sah trotzdem die Liste anlaufen. Gemeldet am 06.11.2026, zusammen
       mit der Ursache eine Ebene tiefer (ohneAntwort).

       Die Annahme wird in diesem Zug gesagt, gesucht wird im naechsten.
       Beide Suchregeln sind gemeint, die erste Suche und die Phase
       "suche" - sonst greift einfach die andere. Ist schon einmal
       gesucht worden, bleibt alles wie bisher: Dann geht es nicht mehr um
       den ersten Sprung in die Liste. */
    const annahmeJetzt = !!lauf.annahmeFrisch && lauf.annahmeFrisch === lauf.zugSeit;
    if (annahmeJetzt && !lauf.gesuchtMit) return null;
    // Die erste Suche, sobald der Kern der Eckdaten steht - nicht erst,
    // wenn alles geklaert ist
    if (fp.suchbereit && !lauf.gesuchtMit) return "suchen";
    // Der Fahrplan verlangt eine Suche (erste Umschau, geaenderte Filter,
    // Ende der Beratung) - dann wird gesucht, nicht geredet
    if (fp.phase === "suche") return "suchen";
    /* Hier stand eine dritte Suchregel: sobald die Eckdaten standen und
       sich etwas geaendert hatte, noch einmal suchen. Sie stammte aus der
       Zeit, als die Vorgehensfrage direkt nach der ersten Suche kam.
       Seit die Eckdaten davor liegen, feuerte sie mitten in der Abfrage -
       nach dem Flughafen eine Suche, nach der Klasse noch eine. Der
       Fahrplan setzt die Phase "suche" laengst selbst, wenn die Seite vor
       einer Behauptung veraltet ist; die Regel darueber greift dann. */
    if ((fp.phase === "vorschlaege" || fp.phase === "selbst") && lauf.vorgehenFuer !== fp.schluessel + p.vorgehen) {
      /* Steht die Seite schon genau so, wird nicht noch einmal gesucht.
         --------------------------------------------------------------
         Gemeldet am 02.10.2026: "Ich habe geschrieben, ich schaue selbst,
         und dann ist er doch noch mal rübergegangen und hat, obwohl die
         Filter ja schon alle eingestellt waren, noch mal alle Filter
         gesetzt. Das macht echt keinen Sinn."

         Er hat recht. Die Antwort auf die Vorgehensfrage aendert den
         Schluessel (er enthaelt `vorgehen`), und daran haengte die Suche -
         obwohl sich an Ziel, Zeit, Gruppe und Filtern nichts geaendert
         hatte. Die Suche laedt die Seite neu, und danach steht die
         Filterspalte wieder auf Standard, also wird alles noch einmal
         angeklickt. Fuer die Person sieht das aus, als haette der Agent
         vergessen, was er gerade getan hat.

         Also: Wer selbst schauen will und eine Liste vor sich hat, die
         zum Stand passt, bekommt sie - und keinen zweiten Durchgang. Fuer
         die Vorlage (top3) bleibt es bei der Suche: Dort entsteht mit ihr
         auch die Auswahl. */
      const seiteSteht = lauf.gesuchtMit === fp.schluessel
        && (!lauf.gefiltertMit || lauf.gefiltertMit === this.filterSchluessel(p));
      if (fp.phase === "selbst" && seiteSteht) {
        lauf.vorgehenFuer = fp.schluessel + p.vorgehen;
        lauf.filterStandSchon = true;
        return null;
      }
      return "suchen";
    }
    return null;
  },

  // Der Fahrplan als Teil eines Werkzeugergebnisses (stand_merken, suchen)
  fahrplanFuerModell(fp, p, lauf = null) {
    /* Hat jemand anderes die Seite bedient, darf er nicht behaupten,
       seine Filter staenden noch. Der Hinweis haengt an jeder Lage, weil
       das Modell sonst aus dem Gedaechtnis des Gespraechs antwortet. */
    const fremd = lauf?.filterFremd
      ? " ACHTUNG: Die Filterspalte auf der Seite ist nicht mehr die, die du gesetzt hast - die Person hat die Seite selbst bedient (Reiterwechsel oder Filter zurueckgesetzt). Behaupte NICHT, die Filter staenden. Will sie sie wiederhaben, ruf suchen."
      : "";
    /* Die Frage stellt der Chat, nicht das Modell.
       ------------------------------------------------------------------
       Das Modell schreibt nur noch den Anschluss an das, was die Person
       gerade gesagt hat. Der Kern haengt seine Frage an. So kann es keine
       zweite Frage geben, keine woertliche Wiederholung und keine Frage
       ueber die Frage. */
    if (fp.naechstes && fp.satz) {
      /* Ebene 2: Die Person hat nicht geantwortet, sondern gefragt,
         widersprochen oder etwas gesagt, wofuer es kein Feld gibt. Dann
         fuehrt das Modell den Zug, und der Kern haelt seine Frage zurueck. */
      const art = lauf?.nachrichtArt || "antwort";
      if (art !== "antwort") return {
        alsNaechstes: `Die Person hat nicht auf deine Frage geantwortet, sondern ${
          { frage: "etwas wissen wollen", einwand: "widersprochen oder korrigiert", unklar: "die Frage nicht verstanden" }[art] || "etwas anderes gesagt"
        }. Geh darauf ein, in deinen eigenen Worten, und stell ruhig eine eigene Frage, wenn es weiterhilft. Die offene Frage des Fahrplans (${fp.naechstes}) kommt von selbst wieder - haeng sie NICHT an.${
          fp.erklaerung ? ` Falls sie wissen will, wozu du ${fp.naechstes} brauchst: ${fp.erklaerung}` : ""
        }${fremd}`,
        nochOffen: fp.fehlt,
      };
      /* Du schreibst die ganze Nachricht - und der Kern prueft sie.
         --------------------------------------------------------------
         Bis v=394 stand hier das Gegenteil: Das Modell sollte KEINE
         Frage stellen, der Kern haengte seine an. Daraus wurde eine
         Nachricht von zwei Autoren, und jeder gemeldete Doppler sass in
         dieser Naht. Jetzt schreibt das Modell alles, der Kern prueft
         den Vertrag (`nachrichtPruefen`) und nimmt bei einem Verstoss
         seinen eigenen Satz. Der Fragesatz des Kerns steht weiter dabei,
         aber als Vorlage, nicht als Verbot. */
      const nimmAuf = this.aufnahmeWorte(lauf, p);
      return {
        alsNaechstes: `Schreib die ganze Nachricht selbst, in deinen eigenen Worten, und stell darin GENAU EINE Frage - diese: ${fp.frage} So wuerde der Chat sie stellen: "${fp.satz}" Du darfst es anders formulieren, aber frag dasselbe und nichts dazu.${
          nimmAuf.length
            ? ` Sag ZUERST in einem kurzen Satz, dass du aufgenommen hast: ${nimmAuf.join(", ")}. Genau diese Angabe muss vorkommen.`
            : " Es ist nichts Neues in den Stand gegangen - behaupte also NICHT, du haettest dir etwas gemerkt."
        } GRUESST sie dich oder sagt sie etwas Persoenliches ("hi", "wie geht es dir?", "danke dir"), geh in einem kurzen Satz darauf ein, bevor es weitergeht. Hoechstens drei kurze Saetze, genau ein Fragezeichen, keine zweite Frage und keine Zahl, die nicht im Stand oder in einem Werkzeugergebnis steht.${fremd}`,
        /* Der Fragetext des Fahrplans geht weiter mit, auch wenn der Chat
           die Frage selbst stellt.
           --------------------------------------------------------------
           Beim Umbau am 27.09.2026 ist er weggefallen - und damit die
           BEDEUTUNG der Frage. In ihm steht, was eine Antwort ueberhaupt
           heisst: dass "egal" beim Monat den ersten der Jahreszeit meint,
           dass "offen" preisEgal setzt, dass Wuensche keine Filter sind.
           Ohne ihn wusste das Modell nicht, was es mit "Egal" anfangen
           soll - die Monatsfrage kam ein zweites Mal. */
        wasDuAufnimmst: fp.frage,
        nochOffen: fp.fehlt,
      };
    }
    if (fp.naechstes) return { alsNaechstes: `Frag genau ein Thema: ${fp.naechstes}. ${fp.frage}${fremd}`, ...(fp.chips ? { chipsBeispiel: fp.chips } : { chips: "keine - die Frage ist offen" }), nochOffen: fp.fehlt };
    if (fp.phase === "suche") return { alsNaechstes: `Ruf suchen und schildere danach die Lage.${fremd}` };
    if (fp.phase === "selbst") return { alsNaechstes: `Die Person will selbst schauen. Ruf suchen (stellt die Filter), dann sag ihr, dass die Liste steht und du da bist.${fremd}` };
    return { alsNaechstes: `Beratung abgeschlossen. Ruf suchen - es legt die drei passendsten Haeuser gleich vor.${fremd}` };
  },

  // Rueckwaertskompatibel: Punkte, die vor einer Vorlage fehlen
  nochOffen(p, lauf = {}) {
    const fp = this.fahrplan(p, lauf);
    const pflicht = [];
    if (p.vorgehen !== "top3") pflicht.push("Vorgehen (drei raussuchen oder selbst schauen)");
    if (!fp.fertig.dauer) pflicht.push("Dauer");
    if (!fp.fertig.flug || !fp.fertig.flugAb) pflicht.push("Flug");
    if (!fp.fertig.preis) pflicht.push("Preis (fest oder offen)");
    if (!fp.fertig.verpflegung) pflicht.push("Verpflegung");
    // Zwei Themen seit dem 19.11.2026: was das Haus haben MUSS, und
    // worauf in den Bewertungen geachtet wird.
    if (!fp.fertig.ausstattung) pflicht.push("Ausstattung (Bedingung oder keine)");
    if (!fp.fertig.gewichtung) pflicht.push("Schwerpunkt fuer die Bewertungen");
    return { pflicht, soll: [] };
  },

  // Die Lage als fester Satz: Regionen mit Zahlen, Preisspanne, was es gibt
  /* Woran es haengt, wenn kaum etwas uebrig bleibt.
     ------------------------------------------------------------------
     Im Livelauf am 27.09.2026: "eher kalt" und "nur was im Angebot ist"
     zusammen liessen genau ein Haus uebrig. Der Agent sagte die Zahl und
     stellte die naechste Frage, als waere nichts. Eine Sackgasse, die er
     selbst nicht bemerkt.

     Ein Mensch am Schalter wuerde hier sagen, welche der beiden Vorgaben
     die enge ist. Genau das steht jetzt hier: Jede Einschraenkung wird
     einmal weggelassen und neu gezaehlt; die mit dem groessten Gewinn
     ist der Engpass. Das ist Rechnen im Katalog, keine Behauptung -
     und es gibt der Person etwas zu entscheiden, statt sie vor eine
     leere Liste zu stellen. */
  /* Ab wie viel gibt es ueberhaupt etwas?
     ------------------------------------------------------------------
     Der Nutzer fragte am 30.09.2026 genau das ("ab wie viel gibt es denn
     hotels?") - und bekam zur Antwort noch einmal die Frage, welche
     Vorgabe er lockern will. Der Agent konnte es nicht beantworten, weil
     ihm niemand die Zahl ausgerechnet hat.

     Gerechnet wird mit demselben Preis, gegen den auch gefiltert wird:
     bei einer Nachtgrenze der Nachtpreis, bei einem Gesamtbudget der
     Aufenthaltspreis. Sonst nennt der Agent eine Zahl, mit der es
     hinterher immer noch nicht klappt. */
  /* Was die Reise kostet - einmal, fuer alle.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: "5.000 Euro Gesamtbudget" genannt, kein
     einziger Vorschlag darunter (5.837 bis 14.603). Die Pruefung gegen
     das Budget rechnete nur die Unterkunft: 3.708 Euro fuer neun
     Naechte lagen unter 5.000, der Flug mit 1.632 Euro kam obendrauf und
     zaehlte nicht mit. Auf der Vorschlagskarte stand dagegen die ganze
     Summe - die Person sah also eine Zahl, die der Agent nie geprueft
     hatte.

     Ab jetzt rechnet diese eine Funktion, was die Reise kostet, und alle
     fragen sie: der Katalogfilter, der Mindestpreis, der Engpass und die
     Guetemessung. Gerechnet wird, was auf der Karte steht - Unterkunft
     mit Zimmer, Verpflegung und Endreinigung, dazu der Flug fuer alle
     Reisenden, hin und zurueck. Was erst an der Kasse dazukommt
     (Gepaeck, Versicherung, Kartengebuehr), gehoert nicht dazu: Das sind
     Entscheidungen der Person, keine Eigenschaft der Reise. */
  // Eine Rechnung fuer Karte, Regler, Agent und Kasse - siehe data/auswahl.js
  reisepreis(item, p) {
    return Auswahl.reisepreis(item, this.vorgaben(p));
  },

  mindestpreis(p) {
    const ohne = { ...p };
    delete ohne.maxPreis;
    delete ohne.budgetGesamt;
    const treffer = this.katalogTreffer(ohne, this.filterAusStand(ohne));
    if (!treffer.length) return null;
    const gesamtGrenze = !!p.budgetGesamt;
    const betrag = (h) => {
      if (!gesamtGrenze) return this.preis(h, p.monat, p);
      return this.reisepreis(h, p)?.gesamt ?? null;
    };
    let bestes = null;
    for (const h of treffer) {
      const b = betrag(h);
      if (b != null && (!bestes || b < bestes.betrag)) bestes = { betrag: Math.round(b), name: h.name, id: h.id };
    }
    if (!bestes) return null;
    return { ...bestes, art: gesamtGrenze ? (p.flug ? "für die ganze Reise mit Flug" : "für den ganzen Aufenthalt") : "pro Nacht",
      haeuser: treffer.length };
  },

  /* Die Liste ist leer - und jetzt? (12.11.2026)
     ------------------------------------------------------------------
     `engpass` sucht die EINE Vorgabe, deren Wegfall am meisten bringt,
     und schweigt, wenn keine genug bringt. Bei null Treffern ist genau
     das der haeufige Fall: Zusammen schliessen drei Vorgaben alles aus,
     einzeln keine.

     Gemessen an einem Stand, den eine Person so zusammenstellen kann
     (Hotel im August, 2+2, Pool, Kinderclub, Meerblick, 5 Sterne,
     hoechstens 80 € pro Nacht): 0 Treffer, und ohne Preis, ohne Sterne,
     ohne Ausstattung jeweils weiter 0. `engpass` gab `null`, und der
     Agent sagte "0 Hotels buchbar" mit einer Aufschluesselung der
     Zahlen - aber ohne einen Weg nach vorn.

     Also wird hier weitergesucht: erst einzeln, dann paarweise. Mehr
     nicht. Drei Vorgaben gleichzeitig wegzunehmen ist keine Lockerung
     mehr, sondern eine andere Reise, und die gehoert der Person, nicht
     dem Agenten. Findet sich auch paarweise nichts, sagt er das - eine
     ehrliche Fehlanzeige ist besser als ein Vorschlag, der nicht
     traegt. */
  leerAusweg(p) {
    const zaehle = (x) => this.katalogTreffer(x, this.filterAusStand(x)).length;
    const ohne = this.lockerungen(p);
    if (!ohne.length) return null;
    const probe = (gruppe) => {
      const x = { ...p, kriterien: [...(p.kriterien || [])], ausstattung: [...(p.ausstattung || [])] };
      for (const o of gruppe) o.weg(x);
      return { labels: gruppe.map((o) => o.label), haeuser: zaehle(x) };
    };
    let bester = null;
    const merken = (r) => { if (r.haeuser > 0 && (!bester || r.haeuser > bester.haeuser)) bester = r; };
    for (const o of ohne) merken(probe([o]));
    if (bester) return { ...bester, zusammen: false };
    for (let i = 0; i < ohne.length; i++) {
      for (let j = i + 1; j < ohne.length; j++) merken(probe([ohne[i], ohne[j]]));
    }
    return bester ? { ...bester, zusammen: true } : null;
  },

  /* Die Lockerungen standen bisher als Liste mitten in `engpass`. Beide
     Rechnungen brauchen sie jetzt, also stehen sie fuer sich - sonst
     laufen zwei Kopien auseinander, und die eine wuesste von einer
     Vorgabe nichts, die die andere kennt. */
  lockerungen(p) {
    return [
      { label: "die Vorgabe, dass WLAN ohne Aufpreis dabei ist", weg: (x) => { delete x.wlanInklusive; }, wenn: () => p.wlanInklusive },
      { label: p.verpflegung && typeof BOARD_LABELS !== "undefined" ? `die Vorgabe ${BOARD_LABELS[p.verpflegung]}` : "die Verpflegung", weg: (x) => { delete x.verpflegung; }, wenn: () => p.verpflegung },
      { label: "die Preisgrenze", weg: (x) => { delete x.maxPreis; delete x.budgetGesamt; }, wenn: () => p.maxPreis || p.budgetGesamt },
      { label: "die Mindestzahl an Sternen", weg: (x) => { delete x.mindestSterne; }, wenn: () => p.mindestSterne },
      { label: "die Mindestbewertung", weg: (x) => { delete x.mindestbewertung; }, wenn: () => p.mindestbewertung },
      { label: "die Strandnähe", weg: (x) => { delete x.maxStrand; }, wenn: () => p.maxStrand != null },
      /* Nur die Vorgaben, die wirklich filtern (12.11.2026).
         --------------------------------------------------------------
         Hier stand `x.kriterien = []` und warf damit auch Ruhe,
         Sauberkeit und Service weg, die gar nicht filtern.

         Nachgemessen: Am Ergebnis aendert das nichts. Die Probe ist eine
         Kopie, die nach dem Zaehlen weggeworfen wird, und weiche
         Kriterien liefern `filterAusStand` kein Merkmal - mit oder ohne
         sie kommen dieselben Zahlen heraus (geprueft, 47 gegen 47). Die
         Beschriftung war auch vorher richtig, weil sie nur von
         Ausstattung sprach.

         Geaendert wird es trotzdem, aber als das, was es ist: eine
         Aufraeumung, keine Fehlerbehebung. Wer hier spaeter einen Satz
         aus der Probe baut - und genau das liegt nahe, wenn der Agent
         erklaeren soll, was er lockern wuerde -, haette sonst weiche
         Wuensche in einem Satz ueber Ausstattung. */
      /* Hier wurden zusaetzlich die Kriterien durchgesiebt, weil manche
         von ihnen mitfilterten. Seit dem 19.11.2026 tun sie das nicht
         mehr (siehe Politik.KRITERIEN), also waere das Sieb ein Durchlauf
         ohne Wirkung - und haette beim Lesen den Eindruck gemacht, hier
         wuerden weiche Wuensche weggeworfen. */
      { label: "die Ausstattungswünsche", weg: (x) => { x.ausstattung = []; },
        wenn: () => this.filterAusStand(p).ausstattung.length },
      /* Mit Auswahl zaehlt die Auswahl (21.11.2026): Vorher wurde nur die
         Richtung probeweise weggenommen - galt eine Auswahl, aenderte das an
         der Zahl nichts, und die Begruendung stimmte nicht. Abgelehnte
         Regionen bleiben abgelehnt. */
      { label: p.zieleAuswahl?.length ? "die Auswahl der Regionen" : p.richtung === "kalt" ? "die Beschränkung auf kalte Regionen" : p.richtung === "warm" ? "die Beschränkung auf warme Regionen" : "die Beschränkung auf diese Regionen",
        weg: (x) => { delete x.zieleErlaubt; delete x.richtung; delete x.zieleAuswahl; delete x.zieleDazu; },
        wenn: () => !p.zielId && (p.zieleAuswahl?.length || p.zieleErlaubt?.length) },
      // Seit der feste Anreisetag mitfiltert, kann er der Engpass sein -
      // und dann ist er der erste, den man nennen sollte
      { label: "der feste Anreisetag", weg: (x) => { delete x.von; delete x.bis; }, wenn: () => p.flug && p.von },
    ].filter((o) => o.wenn());
  },

  engpass(p) {
    const zaehle = (x) => this.katalogTreffer(x, this.filterAusStand(x)).length;
    const jetzt = zaehle(p);
    const ohne = this.lockerungen(p);
    let bester = null;
    for (const o of ohne) {
      const probe = { ...p, kriterien: [...(p.kriterien || [])], ausstattung: [...(p.ausstattung || [])] };
      o.weg(probe);
      const n = zaehle(probe);
      if (!bester || n > bester.haeuser) bester = { label: o.label, haeuser: n };
    }
    // Lohnt nur, wenn es wirklich etwas bringt
    if (!bester || bester.haeuser < jetzt + 3 || bester.haeuser < jetzt * 2) return null;
    return { ...bester, jetzt };
  },

  /* Was zwischen der Zahl der Seite und der des Agenten steht.
     ------------------------------------------------------------------
     Der Agent filtert schaerfer als die Liste: Regionen ausserhalb ihrer
     Saison fallen weg, zu kleine Haeuser auch, und mit festem Datum die
     ohne Flug an dem Tag. Die Liste kann das nicht abbilden - sie kennt
     keine Himmelsrichtung und keine Flugtage. Statt die Luecke
     stehenzulassen, wird sie hier aufgeschluesselt, jede Zahl gezaehlt. */
  warumWeniger(p, monatText = "") {
    const alle = this.katalog(p);
    if (!alle.length) return [];
    const zeit = monatText ? `${monatText.replace(/^Im /, "im ")}` : "gerade";
    const personen = (p.erwachsene || 0) + (p.kinder || 0);

    /* Jedes Haus zaehlt genau einmal.
       ------------------------------------------------------------------
       Der erste Entwurf zaehlte je Grund ueber den ganzen Katalog. Ein
       Haus, das ausserhalb der Saison liegt UND zu klein ist, stand dann
       in beiden Zahlen - und die Summe passte nicht mehr zur Differenz,
       die sie erklaeren soll. Wer nachrechnet, haelt das fuer einen
       Fehler, und er hat recht. Gezaehlt wird deshalb nach dem ersten
       Grund, der greift, in der Reihenfolge, in der auch gefiltert wird. */
    const zaehler = {};
    for (const h of alle) {
      let grund = null;
      if (!p.zielId && p.monat && typeof saisonPassung === "function" && typeof ZIEL_NACH_ID !== "undefined"
        && ZIEL_NACH_ID[h.ziel] && saisonGesperrt(ZIEL_NACH_ID[h.ziel], p.monat)) grund = "saison";
      else if (personen && !this.passtGruppe(h, p)) grund = "gruppe";
      else if (p.naechte && h.minNights && p.naechte < h.minNights) grund = "dauer";
      if (grund) zaehler[grund] = (zaehler[grund] || 0) + 1;
    }

    const WORT = {
      saison: (n) => `${n} in Regionen, die ${zeit} außerhalb ihrer Saison liegen`,
      gruppe: (n) => `${n}, die für ${personen} ${personen === 1 ? "Person" : "Personen"} nicht passen`,
      dauer: (n) => `${n} mit einem längeren Mindestaufenthalt`,
    };
    return Object.entries(zaehler).sort((a, b) => b[1] - a[1]).map(([k, n]) => WORT[k](n));
  },

  /* Dieselbe Zaehlung, aber als Zahlen statt als Saetze.
     ------------------------------------------------------------------
     Der Nutzer am 30.09.2026: "Ich wuerde die verfuegbaren Hotels als
     erste Kennzahl sagen und dann sagen, von den Hotels sind nur noch so
     und so viele verfuegbar, weil ..." Dafuer braucht die Lage eine
     Gesamtzahl der Ausgeschlossenen und die Gruende ohne eigene Zahlen -
     drei Zahlen nebeneinander liest niemand mehr nach. */
  warumWenigerZahlen(p) {
    const alle = this.katalog(p);
    const personen = (p.erwachsene || 0) + (p.kinder || 0);
    const zaehler = {};
    /* Die Reihenfolge ist dieselbe wie in `katalogTreffer`, und jedes
       Haus zaehlt genau einmal. Nur dann geht die Rechnung auf:
       buchbar plus nicht dabei ergibt den Katalog des Monats. Die
       Regionsgrenze fehlte hier zuerst - dann fehlten in der Summe
       genau die Haeuser, die wegen "eher warm" weggefallen waren. */
    const gebietListe = this.zielListe(p);   // gemeinsame Regionsregel (21.11.2026)
    for (const h of alle) {
      let grund = null;
      if (!p.zielId && gebietListe.length && !gebietListe.includes(h.ziel)) grund = "region";
      else if (p.monat && typeof saisonPassung === "function" && typeof ZIEL_NACH_ID !== "undefined"
        && ZIEL_NACH_ID[h.ziel] && saisonGesperrt(ZIEL_NACH_ID[h.ziel], p.monat)) grund = "saison";
      else if (personen && !this.passtGruppe(h, p)) grund = "gruppe";
      else if (p.naechte && h.minNights && p.naechte < h.minNights) grund = "dauer";
      if (grund) zaehler[grund] = (zaehler[grund] || 0) + 1;
    }
    const WORT = {
      region: p.richtung === "warm" ? "weil sie nicht in einer warmen Region liegen"
        : p.richtung === "kalt" ? "weil sie nicht in einer kalten Region liegen"
          : "weil sie außerhalb der gewünschten Regionen liegen",
      saison: "weil ihre Region gerade außerhalb der Saison liegt",
      gruppe: `weil sie für ${personen} ${personen === 1 ? "Person" : "Personen"} zu klein sind`,
      dauer: "wegen eines längeren Mindestaufenthalts",
    };
    const sortiert = Object.entries(zaehler).sort((a, b) => b[1] - a[1]);
    return {
      summe: sortiert.reduce((n, [, x]) => n + x, 0),
      gruende: sortiert.map(([k]) => WORT[k]),
      // Die Kennungen fuer kurze Hinweise ("dort ist die Saison noch
      // nicht abgezogen") - der ausformulierte Grund ist dafuer zu lang
      ids: sortiert.map(([k]) => k),
      grundmenge: alle.length,
    };
  },

  /* Die Kette vom Katalog zur Auswahl - in der Reihenfolge, in der die
     Seite sie auch abarbeitet.
     ------------------------------------------------------------------
     Der Nutzer am 30.09.2026: "125 plus 145 waeren 270 und nicht 177.
     Ich check's nicht, das macht keinen Sinn." Er hat recht: Im Text
     standen zwei Grundmengen nebeneinander, ohne dass eine genannt war.
     Die Ausschluesse zaehlten gegen den Monatskatalog (270), die Liste
     daneben zeigt aber schon ohne die zu kleinen Haeuser (177). Zwei
     Bezugsgroessen in einem Absatz, und keine Zahl passt zur anderen.

     Deshalb eine einzige Kette mit einer Grundmenge:

       270 im Monat frei
        -93 zu klein fuer die Reisegruppe   -> 177 stehen in der Liste
        -52 Region ausserhalb ihrer Saison  -> 125 buchbar

     Die Reihenfolge ist nicht beliebig: Erst die Gruppe, dann die
     Saison - genau so filtert die Trefferliste, und nur dann ist die
     mittlere Zahl die, die neben dem Chat steht. */
  lageKette(p) {
    const alle = this.katalog(p);
    const personen = (p.erwachsene || 0) + (p.kinder || 0);
    /* Regionen zuerst, wie im Filter. Bei "eher warm" faellt hier der
       groesste Teil weg, und ohne dieses Glied landete er im Sammeltopf
       "erfuellt die uebrigen Vorgaben nicht" - richtig gerechnet, aber
       nichtssagend. */
    // Dieselbe Regionsregel wie Seite und Zaehlung (zielListe, 21.11.2026)
    const gebiet = this.zielListe(p);
    const imGebiet = gebiet.length ? alle.filter((h) => gebiet.includes(h.ziel)) : alle;
    const passend = personen ? imGebiet.filter((h) => this.passtGruppe(h, p)) : imGebiet;
    const saisonPrueft = p.monat && typeof saisonPassung === "function" && typeof ZIEL_NACH_ID !== "undefined";
    const ausserSaison = saisonPrueft
      ? passend.filter((h) => ZIEL_NACH_ID[h.ziel] && saisonGesperrt(ZIEL_NACH_ID[h.ziel], p.monat))
      : [];
    return {
      katalog: alle.length,
      woanders: alle.length - imGebiet.length,
      zuKlein: imGebiet.length - passend.length,
      inDerListe: passend.length,
      ausserSaison: ausserSaison.length,
      buchbar: passend.length - ausserSaison.length,
      personen,
    };
  },

  /* Wie sich die Auswahl auf warm und kuehl verteilt.
     ------------------------------------------------------------------
     Steht die Richtung noch aus, ist das die Zahl, die der naechsten
     Frage vorarbeitet ("warm oder kalt?"). Ist sie schon entschieden,
     waere sie nur Ballast. */
  warmKaltTeilung(liste, p) {
    if (p.richtung || p.zielId) return null;
    if (!p.monat || typeof grad !== "function" || typeof ZIEL_NACH_ID === "undefined") return null;
    /* Warm oder kalt, und nichts dazwischen.
       ------------------------------------------------------------------
       Gemeldet am 02.10.2026: "Die kalten und warmen Regionen summieren
       sich nicht auf die insgesamten Regionen. Das wuerde ich schon
       wollen, dass du quasi es immer in warm oder kalt einordnest. Es ist
       ja einfach so, liegt es in der Spanne, die du ausgewaehlt hast oder
       nicht? Deswegen muss es immer entweder warm oder kalt sein."

       Er hat recht, und der alte Weg konnte das nicht leisten: Gezaehlt
       wurde gegen zwei gepflegte Listen in `Politik.THEMEN`, und wer in
       keiner von beiden stand, fiel aus der Rechnung. Im Oktober ergab
       das 60 warme und 25 kalte bei 91 buchbaren - sechs Haeuser ohne
       Zuordnung, und die Person zaehlt nach.

       Jetzt entscheidet dieselbe Grenze, die auch "eher warm" bestimmt
       (`regionenFuerRichtung`): die Temperatur der Region im gewaehlten
       Monat gegen 22 Grad, oder was die Person genannt hat. Darueber ist
       warm, darunter kalt. Alle 18 Regionen haben eine vollstaendige
       Temperaturreihe, also bleibt kein Haus uebrig - die Summe geht
       immer auf. */
    const grenze = p.mindestGrad != null ? p.mindestGrad : 22;
    let w = 0, k = 0, ohne = 0;
    for (const h of liste) {
      const z = ZIEL_NACH_ID[h.ziel];
      const t = z ? grad(z, p.monat) : null;
      if (t == null) ohne += 1;
      else if (t >= grenze) w += 1;
      else k += 1;
    }
    // Eine Zahl ohne Gegenstueck erklaert nichts - und eine Aufteilung,
    // die nicht aufgeht, waere genau der Fehler von vorher.
    if (ohne || !w || !k) return null;
    return { warm: w, kalt: k, grenze };
  },

  /* Woran es liegt, wenn wenig uebrig ist.
     ------------------------------------------------------------------
     Gemeldet am 06.10.2026: Am Ende blieb ein einziges Haus, und der
     Agent sagte nur "mit deinen Vorgaben passen aber nur 1". Richtig,
     aber nicht das Entscheidende. Nachgerechnet waren es zehn passende
     Haeuser, und weggenommen hat sie allein das Budget: Business-Class
     nach Island kostet fuer vier Personen 4.824 Euro, das Budget lag bei
     5.000. Der Agent wusste das und sagte es nicht.

     Gerechnet wird mit `Auswahl.treffer(..., ausser)` - dieselbe
     Mechanik, die auch die Zahlen neben den Filtern in der Spalte
     liefert, und dieselbe, mit der die Flugtag-Zeile schon rechnet. Kein
     neues Verfahren, nur eine Frage mehr an dasselbe.

     Bewusst klein gehalten (Wunsch des Nutzers: "recht simpel aufbauen,
     damit da nicht wieder zu viel Komplexitaet dazukommt"): EIN Satz,
     EINE Vorgabe, und der Agent lockert von sich aus nichts.

     Nicht genannt werden Bedingungen, die keine Entscheidung der Person
     sind (die Monatsbelegung, die Saison) und der Anreisetag, fuer den
     es schon eine eigene Zeile gibt. */
  ENGSTELLE_GRENZE: 15,
  ENGSTELLE_MINDESTGEWINN: 3,
  /* Unter dieser Zahl bleibt es nicht beim Hinweis, sondern der Agent
     fragt und wartet (Festlegung 01.11.2026). Begruendung des Nutzers:
     Bei sehr wenigen Haeusern laesst sich kein Vergleichsset mehr bauen,
     in dem die Preise nahe beieinanderliegen - dann entscheidet der
     Preis und nicht das, was die Studie misst. Lieber einmal fragen als
     ein Ergebnis liefern, das niemandem nutzt.

     Fuenfzehn fuer den Hinweis, zehn fuer die Frage: Der Hinweis ist
     billig, die Frage kostet einen Zug, und die erlebte Dauer ist selbst
     eine Messgroesse.

     Von fuenf auf zehn angehoben am 03.11.2026. Der Nutzer: "Es muessen
     immer mindestens 8 vorliegen, egal wie die Filter sind. Aber dass,
     wenn es weniger als 10 sind, immer noch gefragt werden, ob die Suche
     erhoeht werden soll." Dahinter steht beides: Unter acht Objekten
     entscheidet die Filterkette statt des Partnerlabels - und wie Leute
     sich umentscheiden, wenn der Agent von sich aus eine Ausweitung
     anbietet, ist eine eigene Beobachtung wert.

     Dass die Frage selten bleibt, ist gemessen und nicht gehofft: Nach
     dem Katalogausbau liegen 3 von 92 Hotel- und 7 von 72
     Wohnungskombinationen unter zehn, keine einzige unter acht. */
  // Zwoelf statt zehn (25.11.2026): Ben will immer mindestens zehn, und ab
  // zwoelf gibt es praktisch immer drei preislich vergleichbare Haeuser
  ENGSTELLE_FRAGE_GRENZE: 12,
  ENGSTELLE_ENGER: 0.75,
  /* Was "lockern" fuer das jeweilige Feld bedeutet. Nur Felder, bei
     denen die Lockerung eindeutig ist - Gruppengroesse und Reiseart
     stehen bewusst nicht drin: Wer zu viert reist, reist zu viert. */
  ENGSTELLE_LOCKERN: {
    strand: () => ({ maxStrand: null, strandEgal: true }),
    bewertung: () => ({ mindestbewertung: null, bewertungEgal: true }),
    sterne: () => ({ mindestSterne: null }),
    verpflegung: () => ({ verpflegung: null, verpflegungEgal: true }),
    preis: (p) => ({ maxPreis: Math.round((p.maxPreis || 0) * 1.25) }),
    gesamt: (p) => ({ budgetGesamt: Math.round((p.budgetGesamt || 0) * 1.25) }),
    ziel: () => ({ zielId: null, zieleAuswahl: [], zielOffen: true }),
    /* Gelockert wird das Merkmal, an dem es haengt - nicht alle.
       Vorher warf diese Zeile saemtliche Wuensche weg, auch die, die gar
       nichts kosteten. */
    ausstattung: (p) => {
      const e = Werkzeugkasten.ausstattungEngste(p);
      return Werkzeugkasten.mussAlsWunsch(p, e ? [e.merkmal] : (p.ausstattung || []));
    },
    wlan: () => ({ wlanInklusive: null }),
  },

  /* Welches einzelne Ausstattungsmerkmal die Liste zusammendrueckt.
     ------------------------------------------------------------------
     Gerechnet wird wie in `engstelle`, nur eine Ebene tiefer: einmal je
     Merkmal, jedes Mal nur dieses eine weggelassen. Zurueck kommt das
     teuerste, mit der Zahl, die ohne es dastuende - und die Liste aller
     Merkmale mit ihrem Preis, damit der Satz sie nennen kann.

     Null, wenn nur ein Merkmal gewuenscht ist (dann sagt schon die Ebene
     darueber alles) oder wenn kein einzelnes heraussticht. */
  /* Aus der Bedingung wird ein Wunsch (25.11.2026): Das Haus faellt nicht
     mehr raus, steht mit dem Merkmal aber weiter vorn. */
  mussAlsWunsch(p, merkmale) {
    const ids = merkmale.map((m) => this.WUNSCH_STATT_MUSS[m])
      .filter((id) => id && typeof Politik !== "undefined" && Politik.kriterium(id) && !(p.kriterien || []).some((k) => k.id === id));
    return { ausstattung: (p.ausstattung || []).filter((x) => !merkmale.includes(x)),
      kriterien: [...(p.kriterien || []), ...ids.map((id) => ({ id, gewicht: 1 }))] };
  },

  ausstattungEngste(p) {
    const gewollt = p?.ausstattung || [];
    if (gewollt.length < 2 || typeof Auswahl === "undefined") return null;
    const katalog = this.katalog(p);
    const vg = this.vorgaben(p, this.filterAusStand(p));
    let jetzt = 0;
    try { jetzt = Auswahl.treffer(katalog, vg).length; } catch { return null; }
    const einzeln = [];
    for (const merkmal of gewollt) {
      const ohneDies = { ...vg, ausstattung: gewollt.filter((x) => x !== merkmal) };
      let n = 0;
      try { n = Auswahl.treffer(katalog, ohneDies).length; } catch { continue; }
      einzeln.push({ merkmal, ohne: n, gewinn: n - jetzt });
    }
    if (!einzeln.length) return null;
    einzeln.sort((a, b) => b.gewinn - a.gewinn);
    if (einzeln[0].gewinn < 1) return null;
    return { ...einzeln[0], jetzt, einzeln };
  },

  /* Die Rueckfrage bei sehr wenigen Treffern. Gebaut wie artRueckfrage:
     ein Satz, zwei Chips, eine Frage je Zug, und je Feld nur einmal. */
  /* Ein sehr niedriger Preis: sagen, was die Haeuser kosten (21.11.2026).
     ------------------------------------------------------------------
     Ben: "Wenn der Preis abgefragt wird und man einen sehr niedrigen Preis
     nennt, dass er dann sagt, hey, im Schnitt sind die Haeuser so und so
     teuer bei deinen gesetzten Filtern. Ich wuerde eher empfehlen, so und
     so teuer die Haeuser zu suchen, weil du sonst deine Wahl sehr stark
     einschraenkst."

     Gerechnet wird ueber den Katalog mit allen uebrigen Vorgaben (Zeit,
     Regionen, Reisende, Verpflegung, Flug) - genau die Zahl, die die Seite
     zeigen wird. Gewarnt wird nur, wenn die Grenze wirklich beschneidet:
     weniger als 30 Haeuser UND weniger als ein Fuenftel derer ohne Grenze.
     Empfohlen wird die Grenze, unter der ein Viertel der Haeuser liegt
     (auf 10 € aufgerundet). Seiteneffektfrei - was gefragt wurde, merkt
     sich der Kern. */
  /* Wie viele Haeuser eine empfohlene Grenze uebrig lassen soll
     (25.11.2026) - die eine Stelle fuer alle Preisempfehlungen. Bis dahin
     empfahl der Agent "ein Viertel": bei einer Region rund sieben Hotels,
     und danach beschwerte er sich, dass es nur sieben sind (97 % der Faelle
     unter zehn). Mit zwoelf sind drei preislich vergleichbare Haeuser
     praktisch immer moeglich. Gibt es ohne Grenze kaum mehr als zwoelf,
     kann der Preis allein es nicht richten. */
  AUSWAHL_MINDESTENS: 12,
  genugAuswahl(alle) {
    return alle >= this.AUSWAHL_MINDESTENS + 4 ? Math.max(Math.ceil(alle * 0.25), this.AUSWAHL_MINDESTENS) : Math.ceil(alle * 0.75);
  },
  PREIS_WARNUNG_HOECHSTENS: 30,
  PREIS_STUFE: 1.1,
  PREIS_WARNUNG_ANTEIL: 0.2,
  /* Der Nachtpreis, den der Agent vorschlaegt (22.11.2026): bis dahin
     kostet ein Viertel der Haeuser, die ohne Preisgrenze passen, auf 10 EUR
     aufgerundet. Dieselbe Rechnung wie in preisWarnung, hier als eigene
     Stelle, damit auch die Engstellen-Rueckfrage sie nutzt. */
  preisEmpfehlung(p) {
    if (!p || !Number.isFinite(p.maxPreis) || typeof nachtpreisGruppe !== "function") return null;
    const ohne = { ...p }; delete ohne.maxPreis;
    let ohneListe = null, vg = null;
    try { ohneListe = this.katalogTreffer(ohne, this.filterAusStand(ohne)); vg = this.vorgaben(ohne, this.filterAusStand(ohne)); } catch { return null; }
    if (!ohneListe || ohneListe.length < 8) return null;
    const preise = ohneListe.map((h) => nachtpreisGruppe(h, ohne.monat || null, vg)).filter(Number.isFinite).sort((a, b) => a - b);
    if (preise.length < 8) return null;
    const q = preise[this.genugAuswahl(preise.length) - 1];
    return Math.ceil(q / 10) * 10;
  },

  /* Der kleinste Wert (Nachtpreis in 10-EUR-, Budget in 50-EUR-Schritten),
     mit dem die Liste wirklich waechst: mindestens ein Viertel der Haeuser
     ohne diese Grenze und mindestens ENGSTELLE_MINDESTGEWINN mehr als
     jetzt. Fuer die Engstellen-Rueckfrage (22.11.2026). Null, wenn auch
     das Vielfache nicht reicht. */
  grenzeFuerAuswahl(p, feld) {
    const schritt = feld === "maxPreis" ? 10 : 50;
    const a0 = p[feld];
    if (!Number.isFinite(a0) || a0 <= 0) return null;
    const zaehle = (w) => { try { return this.katalogTreffer({ ...p, [feld]: w }, this.filterAusStand({ ...p, [feld]: w })).length; } catch { return -1; } };
    const ohne = { ...p }; delete ohne[feld];
    let alle = 0;
    try { alle = this.katalogTreffer(ohne, this.filterAusStand(ohne)).length; } catch { return null; }
    const ziel = Math.max(this.genugAuswahl(alle), zaehle(a0) + this.ENGSTELLE_MINDESTGEWINN);
    if (ziel > alle) return null;
    let hi = a0, n = 0;
    while (zaehle(hi) < ziel && n++ < 8) hi *= 2;
    if (zaehle(hi) < ziel) return null;
    let a = Math.ceil(a0 / schritt), b = Math.ceil(hi / schritt);
    while (a < b) { const m = Math.floor((a + b) / 2); if (zaehle(m * schritt) >= ziel) b = m; else a = m + 1; }
    return a * schritt;
  },

  preisWarnung(p, lauf) {
    if (!this.seiteZeigtStand(p, lauf)) return null;   // erst einstellen, dann warnen (04.12.2026)
    if (!p || !lauf || !Number.isFinite(p.maxPreis) || p.budgetGesamt) return null;
    if (!p.vonPerson?.maxPreis) return null;
    if ((lauf.preisGewarnt || {})[p.maxPreis]) return null;
    if (typeof nachtpreisGruppe !== "function") return null;
    const ohne = { ...p };
    delete ohne.maxPreis;
    let mit = null, ohneListe = null, vg = null;
    try {
      mit = this.katalogTreffer(p, this.filterAusStand(p));
      ohneListe = this.katalogTreffer(ohne, this.filterAusStand(ohne));
      vg = this.vorgaben(ohne, this.filterAusStand(ohne));
    } catch { return null; }
    if (!ohneListe || ohneListe.length < 8) return null;
    if (mit.length >= this.PREIS_WARNUNG_HOECHSTENS || mit.length >= ohneListe.length * this.PREIS_WARNUNG_ANTEIL) return null;
    const preise = ohneListe.map((h) => nachtpreisGruppe(h, ohne.monat || null, vg)).filter(Number.isFinite).sort((a, b) => a - b);
    if (preise.length < 8) return null;
    const anteil = (q) => preise[Math.min(preise.length - 1, Math.floor(q * (preise.length - 1)))];
    const haelfte = Math.round(anteil(0.5));
    const empfohlen = Math.ceil(preise[this.genugAuswahl(preise.length) - 1] / 10) * 10;
    if (!(empfohlen > p.maxPreis)) return null;
    const mitEmpfohlen = this.katalogTreffer({ ...p, maxPreis: empfohlen }, this.filterAusStand({ ...p, maxPreis: empfohlen })).length;
    if (mitEmpfohlen <= mit.length) return null;
    const zahl = (n) => this.artZahl(n, p);
    /* Dazu eine vorsichtige Stufe (25 % mehr), wenn sie etwas bringt - Ben
       am 19.11.2026: "Eine Person, die 170 Euro angibt, ist auch nicht
       bereit, offen 400 Euro zu zahlen." Die Empfehlung kann deutlich
       hoeher liegen; die Wahl dazwischen soll da sein. */
    // C11 (21.11.2026): die vorsichtige Stufe ist 10 % statt 25 %
    const vorsichtig = Math.ceil((p.maxPreis * this.PREIS_STUFE) / 10) * 10;
    let mitVorsichtig = 0;
    if (vorsichtig < empfohlen) {
      try { mitVorsichtig = this.katalogTreffer({ ...p, maxPreis: vorsichtig }, this.filterAusStand({ ...p, maxPreis: vorsichtig })).length; } catch { mitVorsichtig = 0; }
    }
    const zwischen = vorsichtig < empfohlen && mitVorsichtig - mit.length >= this.ENGSTELLE_MINDESTGEWINN;
    const satz = `Kurz zum Preis: Bei deinen übrigen Vorgaben kostet die Hälfte der ${this.artWort(p, true)} bis ${haelfte} € pro Nacht. `
      + `Mit ${p.maxPreis} € ${mit.length === 1 ? "bleibt" : "bleiben"} ${mit.length ? zahl(mit.length) : "keine"}`
      + (zwischen ? `, bis ${vorsichtig} € wären es ${mitVorsichtig}, bis ${empfohlen} € ${mitEmpfohlen}. ` : `, bis ${empfohlen} € wären es ${zahl(mitEmpfohlen)}. `)
      + `Ich würde eher bis ${empfohlen} € suchen, sonst schränkst du die Auswahl sehr stark ein. Wie möchtest du es?`;
    const ja = `Bis ${empfohlen} €`;
    const mitte = zwischen ? `Bis ${vorsichtig} €` : null;
    const nein = `Bei ${p.maxPreis} € bleiben`;
    const wirkung = { [ja]: { maxPreis: empfohlen }, [nein]: {} };
    if (mitte) wirkung[mitte] = { maxPreis: vorsichtig };
    return { grund: "preis", grenze: p.maxPreis, empfohlen, satz, chips: mitte ? [ja, mitte, nein] : [ja, nein], wirkung,
      zahlen: { mit: mit.length, ohne: ohneListe.length, haelfte, mitEmpfohlen, ...(zwischen ? { vorsichtig, mitVorsichtig } : {}) } };
  },

  /* Dasselbe fuer das Gesamtbudget (C11, 21.11.2026).
     ------------------------------------------------------------------
     preisWarnung kennt nur den Nachtpreis. Wer "2.000 Euro fuer alles"
     sagt, bekam bei wenigen Treffern bisher keine Rueckmeldung. Gleiche
     Schwellen (unter 30 Haeusern UND unter einem Fuenftel derer ohne
     Budget), vorgeschlagen werden 10 % mehr, auf 50 € aufgerundet - nur
     wenn das wirklich Haeuser dazubringt. */
  /* Nach der Preisangabe die Zahl (C11, 21.11.2026).
     ------------------------------------------------------------------
     Der Kern zaehlt, einmal je genanntem Wert, sobald die Zeit steht.
     Bleiben wenige, sagt es die Rueckfrage (preisWarnung bzw.
     budgetWarnung) mit Zahlen und Vorschlag - dann hier nichts, sonst
     stuende die Zahl zweimal da. Gerufen aus stand_merken oder, wenn
     gleich gesucht wird, nach der Suche (22.11.2026). Gibt zurueck, ob
     etwas gesagt wurde. */
  preisZahlSagen(kern, p) {
    // Die Zahl erst, wenn die Liste mit diesem Preis vor der Person steht (04.12.2026)
    if (!this.seiteZeigtStand(p, kern?.lauf)) return false;
    const preisFeld = p.maxPreis ? "maxPreis" : (p.budgetGesamt ? "budgetGesamt" : null);
    let gesagt = false;
      if (preisFeld && p.vonPerson?.[preisFeld] && (p.monat || (p.von && p.bis))
        && kern.lauf.preisGezaehlt !== `${preisFeld}:${p[preisFeld]}`) {
        let warnt = null;
        try { warnt = preisFeld === "maxPreis" ? Werkzeugkasten.preisWarnung(p, kern.lauf) : Werkzeugkasten.budgetWarnung(p, kern.lauf); } catch { warnt = null; }
        if (!warnt) {
          let n = 0;
          try { n = Werkzeugkasten.katalogTreffer(p, Werkzeugkasten.filterAusStand(p)).length; } catch { n = 0; }
          if (n > 0) {
            kern.lauf.preisGezaehlt = `${preisFeld}:${p[preisFeld]}`;
            const wert = `${Math.round(p[preisFeld]).toLocaleString("de-DE")} €`;
            kern.notieren("preis_gezaehlt", { feld: preisFeld, wert: p[preisFeld], treffer: n });
            Werkzeugkasten.ableiten(kern, preisFeld, preisFeld === "maxPreis"
              // "kommt ein Hotel in Frage" las sich wie "ein Hotel ist moeglich" (22.11.2026)
              ? `Bis ${wert} pro Nacht ${n === 1 ? "bleibt" : "bleiben"} ${n < 10 ? "nur " : ""}${Werkzeugkasten.artZahl(n, p)}.`
              : `Mit ${wert} für ${p.flug ? "die Unterkunft" : "die ganze Reise"} ${n === 1 ? "bleibt" : "bleiben"} ${n < 10 ? "nur " : ""}${Werkzeugkasten.artZahl(n, p)}.${p.flug && !kern.lauf.budgetOhneFlugGesagt ? " Den Flug schauen wir uns danach in der Kasse an." : ""}`);
            if (preisFeld === "budgetGesamt" && p.flug) kern.lauf.budgetOhneFlugGesagt = true;
            gesagt = true;
          }
        }
      }
    return gesagt;
  },

  // Wie viele Haeuser bei einem Budget bleiben (alle anderen Vorgaben gleich)
  budgetZahl(p, b) {
    try { return this.katalogTreffer({ ...p, budgetGesamt: b }, this.filterAusStand({ ...p, budgetGesamt: b })).length; } catch { return -1; }
  },
  // Der kleinste Betrag (in 50-EUR-Schritten), mit dem mindestens `ziel`
  // Haeuser bleiben; null, wenn auch das Vielfache nicht reicht
  budgetFuer(p, ziel) {
    const a0 = p.budgetGesamt;
    if (!Number.isFinite(a0) || a0 <= 0) return null;
    let hi = a0, n = 0;
    while (this.budgetZahl(p, hi) < ziel && n++ < 8) hi *= 2;
    if (this.budgetZahl(p, hi) < ziel) return null;
    let a = Math.ceil(a0 / 50), b = Math.ceil(hi / 50);
    while (a < b) { const m = Math.floor((a + b) / 2); if (this.budgetZahl(p, m * 50) >= ziel) b = m; else a = m + 1; }
    return a * 50;
  },
  // Der Betrag, den der Agent vorschlaegt: ein Viertel der Haeuser ohne Budget
  budgetEmpfehlung(p) {
    const ohne = { ...p }; delete ohne.budgetGesamt;
    let alle = 0;
    try { alle = this.katalogTreffer(ohne, this.filterAusStand(ohne)).length; } catch { return null; }
    if (alle < 8) return null;
    return this.budgetFuer(p, this.genugAuswahl(alle));
  },

  budgetWarnung(p, lauf) {
    if (!this.seiteZeigtStand(p, lauf)) return null;   // erst einstellen, dann warnen (04.12.2026)
    if (!p || !lauf || !Number.isFinite(p.budgetGesamt) || p.maxPreis) return null;
    if (!p.vonPerson?.budgetGesamt) return null;
    if ((lauf.preisGewarnt || {})[`gesamt:${p.budgetGesamt}`]) return null;
    const ohne = { ...p };
    delete ohne.budgetGesamt;
    let mit = null, ohneListe = null;
    try {
      mit = this.katalogTreffer(p, this.filterAusStand(p));
      ohneListe = this.katalogTreffer(ohne, this.filterAusStand(ohne));
    } catch { return null; }
    if (!ohneListe || ohneListe.length < 8) return null;
    if (mit.length >= this.PREIS_WARNUNG_HOECHSTENS || mit.length >= ohneListe.length * this.PREIS_WARNUNG_ANTEIL) return null;
    /* Ein Betrag mit genug Auswahl, nicht nur 10 % mehr (22.11.2026).
       ----------------------------------------------------------------
       Gemeldet: Mit 1.200 EUR blieb ein Hotel, und weil 1.320 EUR keines
       dazubrachten, kam gar keine Rueckfrage - nur "kommt ein Hotel in
       Frage". Ben: Empfohlen wird wie beim Nachtpreis ein Betrag, mit dem
       ein Viertel der Haeuser ohne Budget bleibt, auf 50 EUR gerundet; die
       10-%-Stufe steht dazwischen, wenn sie etwas bringt. Die Zahl je
       Betrag steigt mit dem Betrag, also reicht eine Halbierungssuche. */
    const zaehle = (b) => this.budgetZahl(p, b);
    const betragFuer = (ziel) => this.budgetFuer(p, ziel);
    const empfohlen = betragFuer(this.genugAuswahl(ohneListe.length));
    if (!empfohlen || !(empfohlen > p.budgetGesamt)) return null;
    const mitEmpfohlen = zaehle(empfohlen);
    if (mitEmpfohlen <= mit.length) return null;
    const haelfte = betragFuer(Math.ceil(ohneListe.length * 0.5));
    const vorsichtig = Math.ceil((p.budgetGesamt * this.PREIS_STUFE) / 50) * 50;
    const mitVorsichtig = vorsichtig < empfohlen ? zaehle(vorsichtig) : 0;
    const zwischen = vorsichtig < empfohlen && mitVorsichtig - mit.length >= this.ENGSTELLE_MINDESTGEWINN;
    const euro = (n) => `${Math.round(n).toLocaleString("de-DE")} €`;
    const zahl = (n) => this.artZahl(n, p);
    const wofuer = p.flug ? "für die Unterkunft" : "für die ganze Reise";
    const satz = `Kurz zum Budget: ${haelfte ? `Bei deinen übrigen Vorgaben kostet die Hälfte der ${this.artWort(p, true)} bis ${euro(haelfte)} ${wofuer}. ` : ""}`
      + `Mit ${euro(p.budgetGesamt)} ${mit.length === 1 ? "bleibt nur" : mit.length ? "bleiben nur" : "bleiben"} ${mit.length ? zahl(mit.length) : "keine"}`
      + (zwischen ? `, bis ${euro(vorsichtig)} wären es ${mitVorsichtig}, bis ${euro(empfohlen)} ${mitEmpfohlen}. ` : `, bis ${euro(empfohlen)} wären es ${zahl(mitEmpfohlen)}. `)
      + `Ich würde eher bis ${euro(empfohlen)} suchen, sonst schränkst du die Auswahl sehr stark ein. Wie möchtest du es?`;
    const ja = `Bis ${euro(empfohlen)}`;
    const mitte = zwischen ? `Bis ${euro(vorsichtig)}` : null;
    const nein = `Bei ${euro(p.budgetGesamt)} bleiben`;
    const wirkung = { [ja]: { budgetGesamt: empfohlen }, [nein]: {} };
    if (mitte) wirkung[mitte] = { budgetGesamt: vorsichtig };
    return { grund: "preis", grenze: `gesamt:${p.budgetGesamt}`, empfohlen, satz, chips: mitte ? [ja, mitte, nein] : [ja, nein], wirkung,
      zahlen: { mit: mit.length, ohne: ohneListe.length, mitEmpfohlen, haelfte, ...(zwischen ? { vorsichtig, mitVorsichtig } : {}) } };
  },

  /* Erst einstellen, dann ueber Knappheit reden (04.12.2026).
     ------------------------------------------------------------------
     Ben: "wichtig als Regel, dass der Agent alles einstellt auf der Seite,
     was gefordert ist, und eine Analyse macht, bevor er irgendwelche
     Aussagen trifft ueber die Knappheit - dass man ihn auch viel arbeiten
     sieht. Sonst ist die Manipulation ja schiefgelaufen."
     Ein Satz wie "nur noch 6 Hotels" gilt deshalb nur, wenn die
     Trefferliste vor der Person steht, der Agent sie mit genau diesem
     Stand gefiltert hat, alles einstellbar war und niemand sie seitdem
     veraendert hat. Sonst schweigt er dazu; der Fahrplan erzwingt die
     Suche, und danach kommt der Satz - nach der sichtbaren Arbeit.
     Ohne Seite (Pruefungen in Node) gilt die Rechnung wie bisher. */
  seiteZeigtStand(p, lauf) {
    // Ohne echte Seite (Pruefungen in Node, nachgebautes document) wie bisher
    if (typeof document === "undefined" || !/^https?:/.test(String(typeof location !== "undefined" ? location.href : ""))) return true;
    if (!lauf || typeof Werkzeuge === "undefined" || Werkzeuge.seite?.() !== "results") return false;
    if (lauf.filterFremd || (lauf.nichtGesetzt || []).length) return false;
    return lauf.gefiltertMit === this.filterSchluessel(p);
  },

  engstelleRueckfrage(p, lauf) {
    if (!p || !lauf) return null;
    if (!this.seiteZeigtStand(p, lauf)) { lauf.protokoll?.push?.({ t: Date.now(), ereignis: "knappheit_erst_nach_suche", wo: "engstelle" }); return null; }
    let e = lauf.letzteEngstelle;
    if (!e || e.jetzt >= this.ENGSTELLE_FRAGE_GRENZE) return null;
    /* Die Engstelle ist eine Momentaufnahme - vor der Frage neu zaehlen
       (22.11.2026). Gemeldet: Nach "Bis 270 €" stand "Bis 270 € pro Nacht
       bleiben 25 Hotels" und direkt danach "Mit deinen Vorgaben bleibt
       gerade nichts uebrig". Die Engstelle stammte noch von den 40 €. */
    let frisch = null;
    try { frisch = this.katalogTreffer(p, this.filterAusStand(p)); } catch { frisch = null; }
    if (frisch && frisch.length !== e.jetzt) {
      if (frisch.length >= this.ENGSTELLE_FRAGE_GRENZE) { lauf.letzteEngstelle = null; return null; }
      try { this.engstelle(frisch, p, lauf); } catch { /* alte Zahlen bleiben */ }
      e = lauf.letzteEngstelle;
      if (!e || e.jetzt >= this.ENGSTELLE_FRAGE_GRENZE) return null;
    }
    /* Bei einer leeren Liste einmal mehr (21.11.2026): War die Vorgabe
       schon gefragt (etwa der Preis bei der Preiswarnung) und faellt die
       Liste danach durch etwas anderes auf null, kaeme sonst keine Frage
       mehr - und das Gespraech liefe ueber eine leere Liste weiter. Einmal,
       damit aus der Frage keine Schleife wird. */
    const schonGefragt = (lauf.engstelleGefragt || {})[e.feld];
    /* Wird es nach der Frage noch einmal deutlich enger, wird wieder gefragt
       (25.11.2026): Ben lockerte von 7 auf 16, danach nahm der Whirlpool
       alles bis auf 4 - und weil schon gefragt war, kam nichts mehr. */
    const damals = (lauf.engstelleZahl || {})[e.feld];
    const enger = damals != null && e.jetzt > 0 && e.jetzt <= damals * this.ENGSTELLE_ENGER;
    if (schonGefragt && !enger && !(e.jetzt === 0 && !(lauf.engstelleGefragt || {}).leer)) return null;
    const lockern = this.ENGSTELLE_LOCKERN[e.feld];
    if (!lockern) return null;
    let was = null;
    try { was = this.ENGSTELLE[e.feld].call(this, p); } catch { was = null; }
    if (!was) return null;
    let werte = null;
    try { werte = lockern(p); } catch { werte = null; }
    if (!werte) return null;
    const wohnung = this.seitenTyp(p) === "apartment";
    const haeuser = (n) => this.artZahl(n, p);

    /* Nicht "ausweiten ja/nein", sondern "welche Vorgabe?" (19.11.2026)
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Suche ausweiten soll nicht automatisch einfach
       nur den Preis ausweiten, sondern es soll fragen: Welche von den
       Lockerungen soll ich fuer dich aendern? Und dann die nennen, die am
       meisten einschraenken. Sinnvoll waeren zum Beispiel Lockerungen im
       Preis, bei der Hundefreundlichkeit, bei der Hollywood-Schaukel."

       Er hat recht, und die Zahlen lagen schon da: `engstelle` rechnet
       fuer JEDES Feld durch, wie viele Haeuser ohne diese Vorgabe
       uebrig blieben. Behalten wurde davon bisher eine Zeile, und daraus
       wurde ein Ja/Nein - wer Preis UND Hundeplatz UND Halbpension
       gesetzt hatte, bekam die Wahl zwischen "Preis lockern" und
       "nichts". Jetzt steht die Rangliste zur Wahl.

       Einzelne Ausstattungswuensche zaehlen einzeln: "Hundefreundlich"
       und "Pool" sind zwei Entscheidungen, nicht eine. Die Zahlen dafuer
       rechnet `ausstattungEngste` ohnehin schon Merkmal fuer Merkmal.

       Hoechstens drei zur Wahl, sonst ist die Nachricht eine Tabelle und
       die Chipzeile bricht um. Was nicht dabei ist, kann die Person
       immer noch selbst sagen - die Zahlen stehen im Satz. */
    const name = (m) => (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[m]) || m;
    /* Die Zahl muss zu dem gehoeren, was wirklich passiert (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Wenn da jetzt steht, die Grenze von 170 Euro
       pro Nacht, ohne sie 5 Hotels - was bedeutet das? Dass es dann
       komplett offen ist, der Preis? Es macht ja nur Sinn, wenn man das
       um 10 Prozent erhoeht. Eine Person, die 170 Euro angibt, ist auch
       nicht bereit, offen 400 Euro zu zahlen."

       Nachgerechnet, Mallorca im Juli mit 170 Euro Grenze: Der Satz
       nannte 25 (Grenze ganz weg), angewandt wurden aber 1,25 x 170 =
       213 Euro, und das sind 21. Versprochen 25, geliefert 21.

       Die Zahl wird deshalb nicht mehr aus der Rangliste uebernommen -
       die rechnet ohne die Vorgabe - sondern aus den Werten, die der
       Knopf wirklich setzt. */
    const zaehle = (werte) => {
      const probe = { ...p, ...werte };
      for (const [f, w] of Object.entries(werte)) if (w === null || w === undefined) delete probe[f];
      try { return this.katalogTreffer(probe, this.filterAusStand(probe)).length; } catch { return null; }
    };
    let kandidaten = [];
    /* Hat die Person auf die Preiswarnung schon geantwortet, ist der Preis
       ihre Grenze (22.11.2026). Gemeldet: 210 EUR, Warnung, "Bis 330 EUR" -
       und danach bot die Engstelle wieder an, die Grenze anzuheben. Ben:
       "Er kann gerne anbieten, eine andere Region hinzuzufuegen, aber bitte
       nicht, dass er den Preis nochmal hochgeht." */
    const preisBesprochen = Object.keys(lauf.preisGewarnt || {}).length > 0;
    for (const r of (e.rang && e.rang.length ? e.rang : [{ feld: e.feld, ohne: e.ohne }])) {
      if (preisBesprochen && (r.feld === "preis" || r.feld === "gesamt")) continue;
      if (r.feld === "ausstattung") {
        /* Jeder Wunsch einzeln - aber nur die, die wirklich etwas
           kosten. Ein Merkmal, das keinen einzigen Treffer mehr bringt,
           waere eine Scheinwahl. */
        const ae = this.ausstattungEngste(p);
        if (ae && ae.einzeln.length > 1) {
          const einzelne = ae.einzeln.filter((x) => x.gewinn >= this.ENGSTELLE_MINDESTGEWINN);
          /* Nur aufteilen, wenn die einzelnen Merkmale fuer sich etwas
             bringen (19.11.2026 gemessen).
             ------------------------------------------------------------
             Bei zwei Wuenschen, die nur ZUSAMMEN die Liste leeren, bringt
             jeder einzeln fast nichts - im Testfall 1 und 0 Treffer, die
             Gruppe dagegen 11. Die Aufteilung lieferte dann keinen
             einzigen Kandidaten, und die ganze Rueckfrage fiel aus: Statt
             einer schlechteren Frage gab es gar keine mehr.

             Also nur aufteilen, wenn dabei wirklich etwas herauskommt.
             Sonst steht die Ausstattung als eine Wahl da, wie vorher. */
          if (einzelne.length) {
            for (const x of einzelne) {
              const w = this.mussAlsWunsch(p, [x.merkmal]);
              kandidaten.push({ feld: `ausstattung:${x.merkmal}`, ohne: zaehle(w) ?? x.ohne,
                was: `„${name(x.merkmal)}“ nur als Wunsch behandeln`, kurz: name(x.merkmal), werte: w });
            }
            continue;
          }
        }
      }
      const l = this.ENGSTELLE_LOCKERN[r.feld];
      if (!l) continue;
      let w = null;
      try { w = l(p); } catch { w = null; }
      if (!w) continue;
      // Der Handlungstext; der alte ENGSTELLE-Eintrag bleibt die Probe
      // darauf, ob die Vorgabe ueberhaupt gesetzt ist.
      let text = null;
      try { text = this.ENGSTELLE[r.feld].call(this, p) ? (this.ENGSTELLE_TUN[r.feld] || (() => null))() : null; } catch { text = null; }
      if (!text) continue;
      /* Gestufte Vorschlaege statt "Vorgabe weg" (19.11.2026).
         Fuer alles, was eine Zahl ist, gibt es zwei Stufen - eine
         vorsichtige und eine groessere. Was keine Zahl ist (Region,
         Verpflegung, ein Ausstattungswunsch), kennt nur "weg". */
      const stufen = this.ENGSTELLE_STUFEN[r.feld] ? this.ENGSTELLE_STUFEN[r.feld](p) : null;
      if (stufen?.length) {
        let gebaut = 0;
        for (const st of stufen) {
          const n = zaehle(st.werte);
          /* Hier muss schon die volle Schwelle gelten, nicht nur "mehr
             als jetzt" (19.11.2026, im Live-Lauf gefunden).
             ------------------------------------------------------------
             Sonst passiert Folgendes: Eine Stufe mit winzigem Gewinn
             wird gebaut, `gebaut` ist wahr, der Rueckfall auf "Vorgabe
             ganz weg" faellt aus - und das Sieb weiter unten wirft die
             schwache Stufe dann doch weg. Uebrig bleibt: nichts. Im Lauf
             vom 19.11.2026 verschwand so die Mindestnote aus der
             Auswahl, obwohl genau sie von 11 auf 3 Haeuser geschnitten
             hatte. Angeboten wurde nur noch die Region. */
          if (n == null || n - e.jetzt < this.ENGSTELLE_MINDESTGEWINN) continue;
          gebaut++;
          kandidaten.push({ feld: `${r.feld}:${st.id}`, ohne: n, was: st.was,
            kurz: st.kurz, werte: st.werte });
        }
        /* Bringt keine Stufe etwas, faellt die Moeglichkeit NICHT weg -
           dann wird eben das Ganze angeboten. Ohne diesen Rueckfall
           verschwand die Vorgabe lautlos aus der Auswahl, und bei nur
           einer Engstelle gab es gar keine Rueckfrage mehr. Gemessen am
           19.11.2026; dieselbe Falle wie bei der Ausstattung eine
           Ebene darueber. */
        if (gebaut) continue;
        /* Beim Preis gibt es keinen Rueckfall (22.11.2026, Ben): Bringt
           auch der gerechnete Betrag nichts, wird die Grenze nicht
           angeboten - "offen lassen" waere nicht realistisch. */
        if (r.feld === "preis" || r.feld === "gesamt") continue;
        /* Keine Stufe hat gereicht: dann die Vollform, mit ihrer
           wirklichen Zahl. */
        const voll = this.ENGSTELLE_OFFEN[r.feld];
        if (voll) {
          const n = zaehle(voll.werte);
          if (n != null && n > e.jetzt) {
            kandidaten.push({ feld: `${r.feld}:offen`, ohne: n, was: voll.was,
              kurz: voll.kurz, werte: voll.werte });
            continue;
          }
        }
      }
      kandidaten.push({ feld: r.feld, ohne: zaehle(w) ?? r.ohne, was: text, kurz: this.ENGSTELLE_KURZ[r.feld] || null, werte: w });
    }
    /* Nicht nur wegnehmen, auch ausweiten (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Es waere vielleicht auch sinnvoll, wenn
       angeboten wird, was zu wesentlich mehr Haeusern fuehren wuerde,
       zum Beispiel eine Ausweitung der Zeit auf August bietet so und so
       viele Haeuser mehr."

       Der Monat steht in keiner der Vorgabenlisten - er ist keine
       Einschraenkung, sondern die Reise selbst. Trotzdem ist er oft der
       groesste Hebel, und der Katalog rechnet ihn genauso durch.

       Nur ohne festen Anreisetag: Wer den 10. Juli gesagt hat, meint den
       Juli. Und nur der Nachbarmonat, nicht das ganze Jahr - eine Reise
       im Februar ist kein Vorschlag fuer jemanden, der im Juli will. */
    /* Dass die Person den Monat selbst genannt hat, spricht NICHT
       dagegen - im Gegenteil, sonst gaebe es nichts vorzuschlagen. Der
       Monat wird hier ja nicht geaendert, sondern angeboten; wer nicht
       will, klickt etwas anderes. Ein fester Anreisetag ist etwas
       anderes: Wer den 10. Juli gesagt hat, meint diesen Tag. */
    /* Ein Vorschlag muss etwas bringen (19.11.2026).
       ----------------------------------------------------------------
       Gemessen: Im Satz stand "Die Grenze auf 210 € anheben (25 % mehr):
       ein Hotel." und danach "Die Preisgrenze offen lassen: ein Hotel."
       Beides sind keine Vorschlaege. Die Rangliste in `engstelle` hatte
       fuer den Preis 25 gemeldet - aber das ist die Zahl OHNE die
       Preisgrenze UND ohne alles andere, waehrend hier die uebrigen
       Vorgaben stehen bleiben. Die echten Zahlen stehen erst hier fest.

       Also wird hier noch einmal gesiebt: Was weniger als drei Haeuser
       bringt, faellt weg. Bleibt dann nichts, zaehlt jeder Gewinn -
       lieber ein schwacher Vorschlag als eine Sackgasse. */
    const genug = kandidaten.filter((k) => k.ohne - e.jetzt >= this.ENGSTELLE_MINDESTGEWINN);
    if (genug.length) kandidaten = genug;
    else kandidaten = kandidaten.filter((k) => k.ohne > e.jetzt);

    const monatsKandidaten = [];
    if (p.monat && !p.anreise && !p.von && !p.bis) {
      const mName = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : `Monat ${m}`);
      for (const d of [1, -1]) {
        const m = ((p.monat - 1 + d + 12) % 12) + 1;
        const n = zaehle({ monat: m });
        if (n == null || n - e.jetzt < this.ENGSTELLE_MINDESTGEWINN) continue;
        monatsKandidaten.push({ feld: `monat:${m}`, ohne: n, kurz: mName(m),
          was: `auf ${mName(m)} ausweichen`, werte: { monat: m } });
      }
      monatsKandidaten.sort((a, b) => b.ohne - a.ohne);
    }
    kandidaten.sort((a, b) => b.ohne - a.ohne);
    /* Der Monat steht hinten an, auch wenn er mehr braechte (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Insgesamt wuerde ich schon eher versuchen,
       nicht ueber den Monat das zu machen, sondern ueber andere
       Stellschrauben. Ausser der Monat ist halt wirklich entscheidend."

       Er hat recht: Eine Preisgrenze ist eine Vorgabe, der Reisemonat
       ist die Reise. Wer im Juli will, will im Juli - dass es im August
       mehr Haeuser gibt, ist selten eine Antwort auf seine Frage.

       Deshalb kein Platz im Wettbewerb nach Trefferzahl, sondern nur
       der Rest: Erst die drei besten anderen Stellschrauben, und nur
       wenn davon weniger als drei zusammenkommen, faellt der Monat auf.
       Genau dann ist er wirklich entscheidend - im Testfall Lappland im
       Mai (0 Haeuser, im ganzen Sommer keine) steht er direkt da, weil
       es ausser der Region nichts anderes gibt. */
    const auswahl = kandidaten.slice(0, 3);
    /* Nur, wenn sonst fast nichts da ist: hoechstens EINE andere
       Stellschraube. Mit zweien ist der Monat Beiwerk - im Testfall
       Mallorca/Strand bringen 1 km und 5 km schon 14 und 20 Haeuser,
       und "oder fahr im August" waere dazwischen nur Laerm. */
    if (auswahl.length < 2) {
      for (const k of monatsKandidaten) { if (auswahl.length >= 3) break; auswahl.push(k); }
    }
    if (!auswahl.length) return null;

    /* Je Moeglichkeit ein eigener Satz: "Die Region offen lassen: 51
       Hotels." Eine Aufzaehlung in einem Satz wurde mit drei gestuften
       Vorschlaegen unlesbar, und die Zahlen standen zu weit von dem
       weg, wozu sie gehoeren. */
    const liste = auswahl.map((k) => {
      const w = k.was;
      return `${w.charAt(0).toUpperCase()}${w.slice(1)}: ${haeuser(k.ohne)}.`;
    });
    // Bei null nicht "nur 0 Hotels" (21.11.2026, seit die Frage auch
    // mitten in der Beratung kommt, steht sie bei leerer Liste)
    const satz = (e.jetzt === 0
      ? `Mit deinen Vorgaben bleibt gerade ${wohnung ? "keine Unterkunft" : "nichts"} übrig. `
      : `Mit deinen Vorgaben ${e.jetzt === 1 ? "bleibt" : "bleiben"} nur ${haeuser(e.jetzt)} übrig, und bei so wenigen lässt sich schlecht vergleichen. `)
      + `Das würde am meisten bringen: ${liste.join(" ")} `
      + `Was soll ich ändern?`;

    /* Die Beschriftung der Knoepfe: kurz, sonst bricht die Zeile um.
       `kurz` steht in ENGSTELLE_KURZ, fuer Ausstattungswuensche ist es
       der Name des Merkmals. */
    const nein = "Keine, so ist es richtig";
    /* Bei einer Stufe steht der Zielwert auf dem Knopf ("Auf 190 €"),
       sonst das Wegnehmen ("Region lockern"). "Preisgrenze lockern"
       haette bei zwei Stufen zweimal dasselbe dagestanden. */
    /* "Auf ohne Grenze" stand am 19.11.2026 auf einem Knopf - die
       Vollform traegt ihre Beschriftung schon fertig. */
    const chipFuer = (k) => (k.feld.endsWith(":offen") ? k.kurz
      : k.feld.startsWith("monat:") ? `Im ${k.kurz}`
        : k.feld.includes(":") && !k.feld.startsWith("ausstattung:") ? `Auf ${k.kurz}`
          : k.kurz ? `${k.kurz} lockern` : "Diese Vorgabe lockern");
    const wirkung = {};
    const chips = [];
    for (const k of auswahl) {
      let c = chipFuer(k);
      // Zwei gleiche Beschriftungen waeren nicht auseinanderzuhalten
      while (wirkung[c]) c += " ";
      chips.push(c);
      // Die Region wird nicht einfach geoeffnet, sondern verglichen (22.11.2026, siehe regionWahlRueckfrage)
      wirkung[c] = k.feld === "ziel" ? { ...k.werte, _regionVergleich: true } : k.werte;
    }
    /* Dritter Weg bei den Ferienwohnungen: Statt eine Vorgabe zu lockern,
       kann der Agent auch Hotels dazunehmen. Das ist die eigentliche
       Ausweitung - die Vorgabe bleibt, die Menge waechst. Er bietet es
       nur an, wenn die Person die Art nicht selbst zur Bedingung gemacht
       hat; wer ausdruecklich eine Wohnung will, bekommt kein Hotel
       untergeschoben. */
    const auchHotels = "Auch Hotels zeigen";
    const darfAusweiten = wohnung && !p.vonPerson?.typ && e.feld !== "art";
    /* Dieselbe Form wie "Beides offen lassen" (20.11.2026). Hier stand
       `typ: "beides"` - ein Wert, den keine andere Stelle kennt. Er wirkte
       nur, weil alles ausser "hotel" und "apartment" als beides gelesen
       wird, und Art galt damit weder als genannt noch als egal. */
    if (darfAusweiten) { chips.push(auchHotels); wirkung[auchHotels] = { typ: null, artEgal: true, artGenannt: true }; }
    chips.push(nein);
    wirkung[nein] = {};

    return {
      grund: e.feld,
      satz,
      chips,
      /* Die Kandidaten einzeln: Der Kern legt sie als offene Frage ab,
         damit auch frei getippte Antworten sie aufrufen koennen - nicht
         nur der wortgleiche Chip. */
      /* `ohne` reist mit: Es ist die Zahl, die im Satz steht, und ohne
         sie liesse sich spaeter nicht pruefen, ob der Knopf haelt, was
         der Satz verspricht. Sie landet auch im Protokoll. */
      kandidaten: auswahl.map((k) => ({ feld: k.feld, kurz: k.kurz || k.was, ohne: k.ohne, werte: k.werte })),
      werte: auswahl[0].werte,
      wirkung,
    };
  },

  /* Zwei Stufen statt "Vorgabe weg" (19.11.2026).
     ------------------------------------------------------------------
     Ben am 19.11.2026: "Ich wuerde vorschlagen, den Preis zu erhoehen.
     Hier wuerde ich 10 oder 25 Prozent empfehlen, weil man dann entweder
     19 bzw. 25 Hotels mehr zur Auswahl hat."

     Eine Grenze ganz zu streichen ist fuer die Person keine Antwort: Wer
     170 Euro sagt, will nicht offen zahlen, sondern wissen, was ein
     bisschen mehr bringt. Deshalb zwei Stufen - eine vorsichtige und
     eine groessere - jede mit der Zahl, die sie wirklich bringt. Welche
     davon im Satz landet, entscheidet die Zahl, nicht die Reihenfolge
     hier: Eine Stufe, die nichts bringt, faellt vorher raus.

     Die Rundung auf Zehner beim Preis ist Absicht - "187 Euro" liest
     sich wie eine Rechnung, "190 Euro" wie ein Vorschlag. */
  ENGSTELLE_STUFEN: {
    preis: (p) => {
      const a = p.maxPreis;
      if (!a) return null;
      const auf = (f) => Math.round((a * f) / 10) * 10;
      /* Statt 25 % mehr der gerechnete Nachtpreis, und nie "ohne
         Preisgrenze" (22.11.2026). Ben: "Wenn jemand nur bereit ist, 50 EUR
         zu zahlen, macht es keinen Sinn, wenn er dann sagt, komplett ohne
         Budget." - wie beim Gesamtbudget (ENGSTELLE_STUFEN.gesamt). */
      let empf = null;
      try { empf = Werkzeugkasten.grenzeFuerAuswahl(p, "maxPreis"); } catch { empf = null; }
      const zweite = empf && empf > auf(1.1) ? empf : auf(1.25);
      return [
        { id: "10", werte: { maxPreis: auf(1.1) }, kurz: `${auf(1.1)} €`, was: `die Grenze auf ${auf(1.1)} € anheben (10 % mehr)` },
        { id: "mehr", werte: { maxPreis: zweite }, kurz: `${zweite} €`, was: `die Grenze auf ${zweite} € pro Nacht anheben` },
      ];
    },
    gesamt: (p) => {
      const a = p.budgetGesamt;
      if (!a) return null;
      const auf = (f) => Math.round((a * f) / 50) * 50;
      const euro = (n) => `${n.toLocaleString("de-DE")} €`;
      /* Statt 25 % mehr der gerechnete Betrag, und nie "ohne Budget"
         (22.11.2026). Ben: "Er schlaegt vor, das Budget komplett
         aufzuheben. Das macht gar keinen Sinn." Vorgeschlagen wird der
         kleinste Betrag, mit dem eine solide Auswahl bleibt (ein Viertel
         der Haeuser ohne Budget) - wie in budgetWarnung. */
      let empf = null;
      try { empf = Werkzeugkasten.grenzeFuerAuswahl(p, "budgetGesamt"); } catch { empf = null; }
      const zweite = empf && empf > auf(1.1) ? empf : auf(1.25);
      return [
        { id: "10", werte: { budgetGesamt: auf(1.1) }, kurz: euro(auf(1.1)), was: `das Budget auf ${euro(auf(1.1))} anheben (10 % mehr)` },
        { id: "mehr", werte: { budgetGesamt: zweite }, kurz: euro(zweite), was: `das Budget auf ${euro(zweite)} anheben` },
      ];
    },
    strand: (p) => {
      const a = p.maxStrand;
      if (!a) return null;
      const wort = (w) => (w < 1 ? `${Math.round(w * 1000)} m` : `${w} km`);
      const stufen = [0.2, 1, 5].filter((x) => x > a);
      return stufen.map((x) => ({ id: String(x), werte: { maxStrand: x },
        kurz: wort(x), was: `den Strandabstand auf ${wort(x)} erweitern` }));
    },
    bewertung: (p) => {
      const a = p.mindestbewertung;
      if (!a) return null;
      const zahl = (w) => String(w.toFixed(1)).replace(".", ",");
      return [a - 0.3, a - 0.6].filter((x) => x >= 3).map((x) => ({ id: zahl(x),
        werte: { mindestbewertung: Math.round(x * 10) / 10 },
        kurz: `Note ${zahl(x)}`, was: `die Mindestnote auf ${zahl(x)} senken` }));
    },
    sterne: (p) => {
      const a = p.mindestSterne;
      if (!a || a <= 1) return null;
      return [a - 1, a - 2].filter((x) => x >= 1).map((x) => ({ id: String(x),
        werte: { mindestSterne: x }, kurz: `${x} Sterne`, was: `die Sternevorgabe auf ${x} senken` }));
    },
  },

  /* Was der Agent TUN wuerde, nicht was im Weg steht (19.11.2026).
     ------------------------------------------------------------------
     Der Satz lautete "Am meisten nimmt die Grenze von 170 € weg: ohne
     sie 25". Mit gestuften Vorschlaegen passt das nicht mehr - "die
     Grenze auf 210 € (25 % mehr), ohne sie 12" ist Unsinn. Gemessen am
     19.11.2026 im ersten Bau.

     Jede Moeglichkeit steht jetzt als Handlung da, mit ihrer Zahl
     dahinter: "Die Region offen lassen: 51 Hotels." */
  ENGSTELLE_TUN: {
    gesamt: () => "das Budget offen lassen",
    preis: () => "die Preisgrenze offen lassen",
    // "andere Regionen ansehen" statt "offen lassen" (22.11.2026): es folgt eine Auswahl, kein Oeffnen
    ziel: () => "andere Regionen dazunehmen",
    verpflegung: () => "die Verpflegung offen lassen",
    gruppe: () => "die Gruppe aufteilen",
    strand: () => "den Strandabstand offen lassen",
    bewertung: () => "die Mindestnote weglassen",
    sterne: () => "die Sternevorgabe weglassen",
    wlan: () => "WLAN nicht voraussetzen",
    ausstattung: () => "die Ausstattung nur als Wunsch behandeln",
  },

  /* Ganz offen - aber nur, wenn die Stufen nichts bringen (19.11.2026).
     ------------------------------------------------------------------
     Im Live-Lauf vom 19.11.2026 fiel auf: Die Rangliste meldete "ohne
     die Preisgrenze 11 Hotels", angeboten wurde aber nichts davon.
     Grund: `ENGSTELLE_LOCKERN.preis` war seit jeher 1,25 x Grenze -
     ein "ganz weg" gab es fuer den Preis gar nicht. Die gestuften
     Vorschlaege brachten bei dieser Lage zu wenig, der Rueckfall also
     auch, und die ganze Moeglichkeit verschwand.

     Deshalb hier die Vollform. Sie kommt NUR zum Zug, wenn keine Stufe
     die Schwelle schafft - sonst stuende "ganz offen" mit der groessten
     Zahl ganz oben, und genau das wollte Ben nicht: "Eine Person, die
     170 Euro angibt, ist nicht bereit, offen 400 Euro zu zahlen." */
  ENGSTELLE_OFFEN: {
    // Kein "Ohne Preisgrenze" mehr (22.11.2026, Ben) - siehe ENGSTELLE_STUFEN.preis
    // Kein "Ohne Budget" mehr (22.11.2026, Ben) - siehe ENGSTELLE_STUFEN.gesamt
    strand: { werte: { maxStrand: null, strandEgal: true }, kurz: "Strand egal", was: "den Strandabstand ganz offen lassen" },
    bewertung: { werte: { mindestbewertung: null, bewertungEgal: true }, kurz: "Ohne Mindestnote", was: "die Mindestnote ganz weglassen" },
    sterne: { werte: { mindestSterne: null }, kurz: "Ohne Sternevorgabe", was: "die Sternevorgabe ganz weglassen" },
  },

  /* Kurznamen fuer die Knoepfe. Der Satz nennt die Vorgabe ausfuehrlich
     ("die Grenze von 90 € pro Nacht"); auf dem Knopf waere das zu lang. */
  ENGSTELLE_KURZ: {
    gesamt: "Budget", preis: "Preisgrenze", ziel: "Region", verpflegung: "Verpflegung",
    gruppe: "Gruppengröße", strand: "Strandnähe", bewertung: "Mindestnote",
    sterne: "Sterne", ausstattung: "Ausstattung", wlan: "WLAN",
  },

  ENGSTELLE: {
    gesamt: (p) => `dein Budget von ${Math.round(p.budgetGesamt).toLocaleString("de-DE")} € ${p.flug ? "für die Unterkunft" : "für die ganze Reise"}`,
    preis: (p) => `die Grenze von ${Math.round(p.maxPreis).toLocaleString("de-DE")} € pro Nacht`,
    ziel: (p) => (p.zielId ? "die Festlegung auf diese Region"
      : p.richtung === "warm" ? "die Beschränkung auf warme Regionen"
        : p.richtung === "kalt" ? "die Beschränkung auf kalte Regionen" : "die Auswahl der Regionen"),
    verpflegung: (p) => `die Vorgabe ${(typeof BOARD_LABELS !== "undefined" && BOARD_LABELS[p.verpflegung]) || p.verpflegung}`,
    gruppe: (p) => `die Gruppengröße von ${(p.erwachsene || 0) + (p.kinder || 0)} Personen`,
    strand: (p) => (p.maxStrand < 1 ? `die ${Math.round(p.maxStrand * 1000)} m zum Strand` : `die ${p.maxStrand} km zum Strand`),
    bewertung: (p) => `die Mindestbewertung von ${String(p.mindestbewertung).replace(".", ",")}`,
    sterne: (p) => `die Vorgabe von mindestens ${p.mindestSterne} Sternen`,
    /* Nicht mehr "die gewünschte Ausstattung" (09.11.2026).
       ----------------------------------------------------------------
       Gemeldet: "Es ist dumm, dass er fragt, ob er die gesamten Vorgaben
       von der Ausstattung entfernen soll. Da muss er darauf hinweisen,
       welche Begrenzungen in der Kombination das Problem sind."

       Stimmt. Es waren drei Wuensche, einer davon hat die Liste
       zusammengedrueckt, und der Agent bot an, alle drei wegzuwerfen.
       `ausstattungEngste` rechnet jedes Merkmal einzeln durch und nennt
       das, an dem es haengt. Nur wenn sich keines heraushebt, steht hier
       wieder die Mehrzahl. */
    ausstattung: (p) => {
      /* Nicht `this`: Die Eintraege hier sind Pfeilfunktionen, und
         `.call(this, p)` in `engstelle` kann deren `this` nicht umbiegen -
         es bleibt der Modulrahmen. Genau daran war `art` eine Zeile
         weiter unten still gestorben (09.11.2026 gefunden): Der Aufruf
         warf, der Fehler wurde geschluckt, und die Engstelle "Hotel oder
         Ferienwohnung" kam nie zustande. */
      const e = Werkzeugkasten.ausstattungEngste(p);
      if (!e) return "die gewünschte Ausstattung";
      const name = (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[e.merkmal]) || e.merkmal;
      return `die Vorgabe „${name}“`;
    },
    wlan: () => "die Vorgabe, dass WLAN ohne Aufpreis dabei ist",
    art: (p) => (Werkzeugkasten.seitenTyp(p) === "apartment" ? "die Beschränkung auf Ferienwohnungen" : "die Beschränkung auf Hotels"),
  },

  engstelle(liste, p, lauf = null) {
    if (!liste || liste.length >= this.ENGSTELLE_GRENZE) return null;
    if (typeof Auswahl === "undefined") return null;
    const vg = this.vorgaben(p, this.filterAusStand(p));
    const katalog = this.katalog(p);
    /* Nicht nur die engste Vorgabe, sondern die Rangliste (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Suche ausweiten soll nicht automatisch einfach
       nur den Preis ausweiten, sondern es soll fragen: Welche von den
       Lockerungen soll ich fuer dich aendern? Und dann die nennen, die am
       meisten einschraenken."

       Gerechnet wurde das schon immer - fuer JEDES Feld einmal. Nur
       behalten wurde davon eine einzige Zeile, und die Rueckfrage machte
       daraus ein Ja/Nein zu genau dieser Vorgabe. Wer eine
       Preisgrenze UND einen Hundeplatz UND Halbpension gesetzt hat, bekam
       also die Wahl zwischen "Preis lockern" und "nichts". */
    const rang = [];
    for (const feld of Object.keys(this.ENGSTELLE)) {
      let n = 0;
      try { n = Auswahl.treffer(katalog, vg, feld).length; } catch { continue; }
      if (n - liste.length < this.ENGSTELLE_MINDESTGEWINN) continue;
      rang.push({ feld, n });
    }
    rang.sort((a, b) => b.n - a.n);
    let beste = rang[0] || null;
    if (!beste) return null;
    /* Nennt die Beschriftung ein einzelnes Ausstattungsmerkmal, muss die
       Zahl daneben auch dieses Merkmal meinen (09.11.2026). `beste.n`
       laesst die ganze Ausstattung weg - im Satz stuenden dann "Pool"
       und die Zahl fuer "ohne alle Wuensche" nebeneinander, und die
       beiden widersprechen sich. */
    if (beste.feld === "ausstattung") {
      const ae = this.ausstattungEngste(p);
      if (ae) beste = { feld: "ausstattung", n: ae.ohne };
    }
    let was = null;
    try { was = this.ENGSTELLE[beste.feld].call(this, p); } catch { was = null; }
    if (!was) return null;
    const satz = `Am meisten nimmt ${was} weg: ohne diese Vorgabe wären es ${beste.n} statt ${liste.length}.`;
    /* Einmal je Stand. Die Lage sagt den Satz nach der Suche, der Rundgang
       noch einmal, wenn weniger Haeuser vorliegen als gewuenscht - dann
       stuende er zweimal im selben Gespraech, ohne dass sich etwas
       geaendert haette. */
    if (lauf) {
      if (lauf.engstelleGesagt === satz) return null;
      lauf.engstelleGesagt = satz;
      /* Festhalten, was zuletzt eng war. Der Kern baut daraus die
         Rueckfrage, wenn es sehr wenige sind - er sieht die Trefferliste
         selbst nicht (01.11.2026). */
      lauf.letzteEngstelle = { feld: beste.feld, ohne: beste.n, jetzt: liste.length,
        rang: rang.slice(0, 4).map((x) => ({ feld: x.feld, ohne: x.n })) };
      /* Ins Protokoll, damit die Auswertung spaeter sieht, ob jemand in
         eine enge Ecke geraten ist. Direkt in `lauf.protokoll`, weil
         diese Funktion den Kern nicht kennt - dieselbe Liste, die auch
         `kern.notieren` fuellt. */
      (lauf.protokoll ||= []).push({ t: Date.now(), ereignis: "engstelle_hinweis",
        feld: beste.feld, treffer: liste.length, ohne: beste.n });
    }
    return { feld: beste.feld, ohne: beste.n, jetzt: liste.length, satz };
  },

  lageSatz(liste, p, umfang, aufDerSeite = null, lauf = null) {
    /* Der Monatsname kam aus einer Rueckwaertssuche in Politik.MONATE,
       die Kurzformen ueber die Laenge aussortierte ("okt" gegen
       "oktober"). Bei Mai griff das gegen den Monat selbst: drei
       Buchstaben, also aussortiert - und im Chat stand "Aktuell gibt es
       78 Hotels" statt "Im Mai". */
    const monat = p.monat && typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : null;
    const monatText = monat ? `Im ${monat}` : "Aktuell";
    const art = this.artWort(p, true);
    // "in den warmen Regionen in 8 Regionen" stand so auf der Seite - die
    // Himmelsrichtung gehoert vor das Wort Regionen, nicht davor und danach.
    const warmKalt = p.richtung === "warm" ? "warmen " : p.richtung === "kalt" ? "kalten " : "";
    // Gilt eine ausdrueckliche Auswahl, zaehlt sie - nicht die Richtung
    // (21.11.2026, "in den warmen Regionen" bei Lappland bis Mallorca)
    const wo = p.zielId ? (this.ortSatz(p.zielId) || p.zielId)
      : (p.zieleAuswahl?.length ? "in den ausgewählten Regionen" : (warmKalt ? `in den ${warmKalt}Regionen` : ""));
    const regionen = umfang.jeRegion || [];
    const teile = [];
    /* Die Zahl im Chat und die Zahl auf der Seite muessen zusammenpassen.
       ------------------------------------------------------------------
       Der Agent zaehlt die Haeuser in den passenden Regionen (112), die
       Liste daneben zeigt alle des Monats (184) - die Maske kann immer nur
       eine Region filtern, "alle warmen" laesst sich dort nicht
       ausdruecken. Wer beides sieht, haelt eine der beiden Zahlen fuer
       falsch. Jetzt stehen beide da, und es ist klar, welche welche ist. */
    const mehrAufDerSeite = aufDerSeite != null && aufDerSeite > liste.length;
    const top = regionen.slice(0, 3).map((r) => `${r.region} (${r.haeuser})`);
    const topText = top.length > 1 ? `${top.slice(0, -1).join(", ")} und ${top[top.length - 1]}` : top[0];

    /* Die erste Zahl ist die, die gilt.
       ------------------------------------------------------------------
       Der Nutzer am 30.09.2026: "Ich wuerde die verfuegbaren Hotels als
       erste Kennzahl sagen ... damit die erste Zahl, die man
       zurueckbekommt, auch die Zahl ist, die gilt."

       Vorher stand hier die Zahl der Liste (177), dann die passende (62),
       dann die Grundmenge des Katalogs (147) - drei Bezugsgroessen in
       einem Absatz, von denen keine sich selbst erklaert. Jetzt beginnt
       der Satz mit dem, was buchbar ist; alles andere ordnet sich darum
       herum. */
    /* Leer, weil die Region gerade keine Saison hat.
       ------------------------------------------------------------------
       "Im Maerz sind auf Kreta 0 Hotels buchbar" waere zwar richtig, sagt
       aber nicht, woran es liegt - und die Person koennte denken, der
       Katalog sei leer. Der Grund steht seit dem 30.09.2026 fest: Die
       Saisonregel gilt jetzt ueberall, also ist sie hier auch die
       Erklaerung. */
    const zielRegion = p.zielId && typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[p.zielId] : null;
    if (!liste.length && zielRegion && p.monat && typeof saisonPassung === "function"
      && saisonGesperrt(zielRegion, p.monat)) {
      const haupt = typeof saisonText === "function" ? saisonText(zielRegion) : "";
      return `${zielRegion.name} hat ${monatText.replace(/^Im /, "im ")} keine Saison${haupt ? ` - Hauptsaison ist ${haupt}` : ""}. Dort ist gerade nichts buchbar.`;
    }

    /* Leer, und kein Wort dazu, was man tun kann (12.11.2026).
       ----------------------------------------------------------------
       Bis hierher stand bei null Treffern nur die Zahl da, manchmal mit
       der Aufschluesselung aus `warumWeniger` - und bei festem Ziel oft
       ohne sie, also wirklich nur "0 Hotels buchbar". Fuer die Person
       sieht das aus wie ein Defekt, nicht wie eine enge Vorgabe. Im
       Vollbild-Arm ist es schlimmer: Sie hat dem Agenten bei der Arbeit
       zugesehen, und am Ende ist die Seite weiss.

       Also sagt er, was er lockern wuerde und was dann uebrig bliebe.
       Zwei Vorgaben hoechstens (siehe `leerAusweg`); bleibt es auch dann
       leer, sagt er genau das. Die Entscheidung trifft er nicht - er
       fragt. */
    if (!liste.length) {
      const aus = this.leerAusweg(p);
      if (aus) {
        const was = typeof Politik !== "undefined" ? Politik.aufzaehlen(aus.labels) : aus.labels.join(" und ");
        teile.push(`${monatText} sind ${wo ? `${wo} ` : ""}keine ${art} buchbar, die alles erfüllen.`);
        teile.push(aus.zusammen
          ? `Einzeln bringt keine Vorgabe etwas - zusammen schon: Ohne ${was} wären es ${this.artZahl(aus.haeuser, p)}.`
          : `Ohne ${was} wären es ${this.artZahl(aus.haeuser, p)}.`);
        teile.push("Soll ich das lockern, oder möchtest du etwas anderes ändern?");
        return teile.join(" ");
      }
      /* Kein Ausweg innerhalb der Vorgaben. Steht ein Ziel fest, ist es
         fast immer das Ziel - und dann muss das dastehen, sonst sucht
         die Person den Fehler bei sich. Angefasst wird es nicht: Welche
         Region gebucht wird, soll von der Person kommen, sonst misst die
         Erhebung den Agenten statt den Menschen. */
      if (p.zielId) {
        const ortName = this.ortSatz(p.zielId) || "";
        teile.push(`${monatText} finde ich ${ortName} keine ${art}, die zu deinen Vorgaben passen - auch nicht, wenn ich einzelne davon weglasse.`);
        teile.push("Sollen wir es in einer anderen Gegend versuchen, oder gehen wir deine Vorgaben zusammen durch?");
        return teile.join(" ");
      }
      teile.push(`${monatText} sind ${wo ? `${wo} ` : ""}keine ${art} buchbar, und auch das Weglassen einzelner Vorgaben hilft nicht.`);
      teile.push("Lass uns deine Vorgaben zusammen durchgehen - womit möchtest du anfangen?");
      return teile.join(" ");
    }

    const einzahl = this.artWort(p, false);
    // "35 Hotels buchbar in den warmen Regionen" stand so da - der Ort
    // gehoert vor die Zahl, sonst haengt er hinten dran wie ein Nachtrag.
    const ort = wo ? `${wo} ` : "";
    teile.push(liste.length === 1
      ? `${monatText} gibt es ${ort}${einzahl}.`
      : `${monatText} sind ${ort}${liste.length} ${art} buchbar.`);

    // Wie sie sich aufteilen: Hotels gegen Ferienwohnungen
    const auf = this.artAufteilung(liste, p);
    if (auf) teile.push(`Das sind ${auf}.`);

    /* Warm gegen kuehl - die Zahl, die der naechsten Frage vorarbeitet.
       Steht die Richtung schon fest, faellt sie weg. */
    const wk = this.warmKaltTeilung(liste, p);
    if (wk) teile.push(`Davon liegen ${wk.warm} in einer Gegend mit ${wk.grenze} Grad oder mehr, ${wk.kalt} darunter.`);

    // "Die meisten Mallorca (26)" fehlte eine Praeposition, und "in
    // Mallorca" waere falsch - der Doppelpunkt loest beides.
    if (regionen.length > 1) {
      teile.push(`Am meisten Auswahl gibt es in diesen Regionen: ${topText}.`);
    } else if (regionen.length === 1 && !p.zielId) {
      teile.push(`Alle davon in einer Region: ${regionen[0].region}.`);
    }

    /* Warum es weniger sind - als eine Kette mit einer Grundmenge.
       ------------------------------------------------------------------
       Erst standen hier zwei Bezugsgroessen nebeneinander ("145 weitere"
       gegen den Monatskatalog, "177" gegen die Liste), und keine Zahl
       passte zur anderen. Jetzt steht die ganze Rechnung da, in der
       Reihenfolge, in der auch gefiltert wird - und sie geht auf:
       buchbar plus zu klein plus ausserhalb der Saison ergibt den
       Katalog des Monats.

       Nur wenn die Kette die Auswahl wirklich erklaert (also keine
       weiteren Filter wie Preis oder Verpflegung dazwischenstehen),
       werden die Zahlen genannt. Sonst bliebe eine Rechnung stehen, die
       nicht aufgeht - genau der Fehler, der behoben werden sollte. */
    const kette = this.lageKette(p);
    /* Die Kette erklaert die Auswahl vollstaendig, wenn man die uebrigen
       Vorgaben als eigenes Glied mitzaehlt (Preis, Verpflegung, Wuensche).
       Damit geht die Rechnung in jedem Fall auf, nicht nur im ersten
       Zug - und genau daran war der alte Text gescheitert. */
    const durchVorgaben = Math.max(0, kette.buchbar - liste.length);
    /* Bei einem festen Ziel ist die Rechnung ueber den ganzen Katalog
       kein Gewinn: Dass in Lappland Haeuser stehen, die nicht auf
       Mallorca liegen, muss niemandem erklaert werden. */
    /* Die Rechnung erst, wenn es etwas zu erklaeren gibt.
       ------------------------------------------------------------------
       Gemeldet am 02.10.2026: "Ausserdem ist die Nachricht in Bezug auf
       die warmen und kalten Regionen wieder sehr, sehr lang geworden."
       Sieben Saetze, davon drei ueber eine Grundmenge, nach der niemand
       gefragt hatte.

       Im ersten Ueberblick steht noch keine Vorgabe im Raum, die eine
       kleinere Zahl erklaeren muesste - da ist die Kette Ballast. Sobald
       die Person eine Richtung, ein Ziel, eine Verpflegung oder einen
       Preis genannt hat, wird sie wieder gesagt: Dann ist die Zahl die
       Folge einer eigenen Entscheidung, und das gehoert dazu. */
    const etwasVorgegeben = !!(p.richtung || p.zielId || p.verpflegung || p.maxPreis
      || p.budgetGesamt || p.maxStrand != null || p.mindestbewertung || p.mindestSterne
      || (p.kriterien || []).length || p.wlanInklusive);
    if (kette.katalog > liste.length && !p.zielId && etwasVorgegeben) {
      const gruende = [];
      if (kette.woanders) {
        gruende.push(p.zieleAuswahl?.length ? `${kette.woanders} liegen außerhalb der gewünschten Regionen`
          : p.richtung === "warm" ? `${kette.woanders} liegen nicht in einer warmen Region`
            : p.richtung === "kalt" ? `${kette.woanders} liegen nicht in einer kalten Region`
              : `${kette.woanders} liegen außerhalb der gewünschten Regionen`);
      }
      if (kette.zuKlein) gruende.push(`${kette.zuKlein} sind für ${kette.personen} ${kette.personen === 1 ? "Person" : "Personen"} zu klein`);
      if (kette.ausserSaison) gruende.push(`${kette.ausserSaison} liegen in Regionen, die ${monatText.replace(/^Im /, "im ")} außerhalb ihrer Saison sind`);
      if (durchVorgaben) gruende.push(`${durchVorgaben} erfüllen deine übrigen Vorgaben nicht`);
      if (gruende.length) {
        // Das letzte Glied mit "und" - sonst stehen bei gleichen Zahlen
        // zwei Kommateile nebeneinander, die man als einen liest
        const liste2 = gruende.length > 1
          ? `${gruende.slice(0, -1).join(", ")} und ${gruende[gruende.length - 1]}`
          : gruende[0];
        teile.push(`Der Katalog hat ${monatText.replace(/^Im /, "im ")} ${kette.katalog} ${art} frei: ${liste2}.`);
      }
      /* Die Zahl der Liste steht hier nicht mehr.
         ----------------------------------------------------------------
         Sie war der Versuch, einen Unterschied zu erklaeren, den es nicht
         geben muss. Nutzer am 30.09.2026: "Ich habe immer noch nicht ganz
         verstanden, warum da jetzt nur 177 stehen ... dann lassen wir den
         Satz einfach weg. Oder zeig einfach die Menge von den Ausgegrauten
         nicht mehr, dann ist es gefixt."

         Beides ist passiert: Der Satz ist weg, und die Trefferliste zeigt
         Haeuser ausserhalb ihrer Saison gar nicht mehr (results.js). Damit
         zeigen Seite und Agent dieselbe Zahl, und es gibt nichts mehr zu
         erklaeren. */
    }

    // "Pro Nacht kosten sie 186 bis 186 €" - bei einem einzigen Haus gibt
    // es keine Spanne, und die Wiederholung derselben Zahl liest sich wie
    // ein Fehler in der Rechnung.
    /* Wie viele der Tag gekostet hat.
       ------------------------------------------------------------------
       Wer ein festes Datum nennt, soll wissen, dass es etwas ausschliesst
       - und wie viel. Sonst wirkt die kleinere Zahl wie ein duennes
       Angebot, dabei ist sie die Folge einer eigenen Vorgabe. */
    if (p.flug && p.von && typeof Flug !== "undefined") {
      const ohneTag = this.katalogTreffer({ ...p, flug: false }, this.filterAusStand(p)).length;
      const weg = ohneTag - liste.length;
      if (weg > 0) {
        teile.push(`${weg} weitere gäbe es, wenn der Anreisetag flexibel wäre - dorthin fliegt am ${Flug.datumText(p.von)} nichts.`);
      }
    }
    /* Und bei wenigen Treffern: woran es liegt. Siehe `engstelle`. */
    const eng = this.seiteZeigtStand(p, lauf) ? this.engstelle(liste, p, lauf) : null;
    if (eng) teile.push(eng.satz);
    if (umfang.preisProNacht) {
      const { von, bis } = umfang.preisProNacht;
      const rest = p.naechte ? "" : ", gerechnet mit einer Woche";
      teile.push(von === bis
        ? `Pro Nacht sind das ${von} €${rest}.`
        : `Pro Nacht kosten sie ${von} bis ${bis} €${rest}.`);
    }
    /* Jedes Glied traegt sein eigenes Verb.
       ------------------------------------------------------------------
       Vorher hing "2 einen Kinderclub" am "haben" des Pool-Glieds. Faellt
       das weg, weil es in Lappland keine Pools gibt, stand da "2 einen
       Kinderclub, 7 sind mit 4,5 oder besser bewertet". */
    /* Nur Merkmale, die jemand genannt hat.
       ------------------------------------------------------------------
       Die Lage zaehlte frueher auf, was der Katalog hergibt: Pool,
       Kinderclub, Wellness. Damit stand ein Thema im Raum, das im
       Gespraech nie vorkam - und das Modell ordnete es im naechsten Satz
       auch noch ein ("Kinderclubs sind eher selten"). Das liest sich, als
       haette der Agent eine eigene Meinung zu etwas, wonach niemand
       gefragt hat. Genannt heisst: als Wunsch, als Filter oder im
       Klartext. Sonst bleiben Strandnaehe und Gaestenote - beides sagt
       etwas ueber die Auswahl, ohne ein Thema zu setzen. */
    const gesagt = [...(p.wuensche || []), ...(p.kriterien || []), p.ausstattung || ""].join(" ").toLowerCase();
    const genannt = (re) => re.test(gesagt);
    const merkmale = [];
    /* Die Strandzahl nur noch auf Nachfrage.
       ------------------------------------------------------------------
       Der Nutzer am 30.09.2026: "Da wird auf Aspekte eingegangen, die in
       der Analyse noch gar nicht gewusst werden koennen, wie ob die
       direkt am Strand liegen - was ja nicht direkt auf jeder Hotelseite
       einsehbar ist. Das auf keinen Fall."

       Sie stand vorher auch dann da, wenn niemand vom Strand gesprochen
       hatte (die Bedingung liess sie durch, solange kein anderer Wunsch
       genannt war). Jetzt zaehlt nur noch, was die Person selbst zum
       Thema gemacht hat. */
    /* "davon" statt einer nackten Zahl.
       ------------------------------------------------------------------
       Im Maerz standen zufaellig zweimal 93 im selben Absatz - einmal die
       zu kleinen Haeuser, einmal die gut bewerteten. Zwei gleiche Zahlen
       ohne Bezugswort liest man als dieselbe Sache. */
    if (umfang.direktAmStrandBis200m && (p.maxStrand != null || genannt(/strand|meer|beach/))) {
      merkmale.push(`${umfang.direktAmStrandBis200m} davon liegen direkt am Strand`);
    }
    if (umfang.mitPool && genannt(/pool/)) merkmale.push(`${umfang.mitPool} haben einen Pool`);
    if (umfang.mitKinderclub && genannt(/kinderclub|kids|familie|betreuung|animation/)) {
      merkmale.push(`${umfang.mitKinderclub} haben einen Kinderclub`);
    }
    if (umfang.mitWellness && genannt(/wellness|spa|sauna/)) merkmale.push(`${umfang.mitWellness} haben Wellness`);
    /* Die Gaestenote nur, wenn sie zur Sprache kam - wie Pool und
       Kinderclub. Sie stand bisher in jedem Ueberblick und machte die
       Nachricht um einen Satz laenger, ohne gefragt zu sein. */
    if (umfang.gaestenoteAb4_5 && (p.mindestbewertung || genannt(/bewert|note|gut bewertet|rezension/))) {
      merkmale.push(`${umfang.gaestenoteAb4_5} davon sind mit 4,5 oder besser bewertet`);
    }
    // "10 haben einen Pool, 10 haben einen Kinderclub" - beim zweiten Mal
    // reicht die Zahl, solange das Verb dasselbe ist
    const gekuerzt = merkmale.slice(0, 3).map((m, i, alle) => {
      if (i === 0) return m;
      const verb = (x) => x.replace(/^\d+\s+/, "").split(" ")[0];
      return verb(m) === verb(alle[i - 1]) ? m.replace(/^(\d+)\s+\w+\s+/, "$1 ") : m;
    });
    if (merkmale.length) teile.push(`${gekuerzt.join(", ")}.`);
    /* Bleibt kaum etwas uebrig, steht dazu, woran es haengt - aber nur
       EINMAL.
       ------------------------------------------------------------------
       `engstelle` und `engpass` sind zwei Rechnungen mit zwei
       Feldlisten: engpass kennt die Region nur, solange keine feststeht
       (`!p.zielId`), engstelle kennt sie immer. Wer Kreta gewaehlt
       hatte, bekam deshalb beide Saetze in einer Nachricht - "am
       meisten nimmt die Festlegung auf diese Region weg: ohne diese
       Vorgabe waeren es 6 statt 2" UND "am engsten ist dabei die
       Mindestzahl an Sternen: Ohne sie waeren es 5". Also den Sieger und
       den Zweiten, beide als den Ersten ausgegeben. Zwei Superlative in
       einem Atemzug, die sich widersprechen - derselbe Fehler wie "nur
       2" neben "waeren es 3".
       Gefunden am 05.11.2026 beim Durchlauf am echten DOM.
       Jetzt nennt die Nachricht eine Engstelle. Das Angebot zu lockern
       haengt an ihr, egal welche der beiden Rechnungen sie gefunden
       hat. */
    if (liste.length <= 2) {
      const schonGenannt = eng || this.engstelle(liste, p, null);
      if (eng) teile.push("Sag Bescheid, wenn ich sie lockern soll.");
      else if (!schonGenannt) {
        const e = this.engpass(p);
        if (e) teile.push(`Am engsten ist dabei ${e.label}: Ohne sie wären es ${e.haeuser}. Sag Bescheid, wenn ich sie lockern soll.`);
      }
    }
    return teile.join(" ");
  },

  // Der Umfang des Angebots fuer die aktuellen Vorgaben: Zahlen statt
  // Haeuser, solange noch nicht alles besprochen ist
  umfang(liste, p) {
    const monat = p.monat || null;
    const preise = liste.map((h) => this.preis(h, monat, p));
    const spanne = (xs) => (xs.length ? { von: Math.min(...xs), bis: Math.max(...xs) } : null);
    const regionen = {};
    for (const h of liste) regionen[h.ziel] = (regionen[h.ziel] || 0) + 1;
    const sterne = {};
    for (const h of liste) {
      const s = h.stars ?? 0;
      (sterne[s] ||= []).push(this.preis(h, monat, p));
    }
    return {
      haeuser: liste.length,
      jeRegion: Object.entries(regionen).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ region: (typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[id]?.name) || id, id, haeuser: n })),
      preisProNacht: spanne(preise),
      jeSterne: Object.entries(sterne).sort((a, b) => a[0] - b[0]).map(([s, xs]) => ({ sterne: +s, haeuser: xs.length, preisProNacht: spanne(xs) })),
      direktAmStrandBis200m: liste.filter((h) => h.distanceToBeach != null && h.distanceToBeach <= 0.2).length,
      strandBis1km: liste.filter((h) => h.distanceToBeach != null && h.distanceToBeach <= 1).length,
      gaestenoteAb4_5: liste.filter((h) => (h.rating || 0) >= 4.5).length,
      mitPool: liste.filter((h) => h.amenities?.includes("pool")).length,
      mitKinderclub: liste.filter((h) => h.amenities?.includes("kidsClub")).length,
      mitWellness: liste.filter((h) => h.amenities?.includes("spa")).length,
      verpflegung: [...new Set(liste.flatMap((h) => (h.boards || []).map((b) => (typeof BOARD_LABELS !== "undefined" && BOARD_LABELS[b.key]) || b.key)))],
    };
  },

  /* ==================================================================
     Stand -> Suche
     ================================================================== */
  // Fester Zeitraum nur aus genannten Daten - sonst wird flexibel im
  // Monat gesucht (kein errechneter Zeitraum mehr)
  zeitraum(p) {
    if (p.von && p.bis) return { von: p.von, bis: p.bis };
    return { von: "", bis: "" };
  },

  // Flexibel im Monat: Monat als YYYY-MM (naechstes Vorkommen) und Dauer
  // Die Maske bietet die zwoelf Monate ab dem naechsten an - der laufende
  // Monat ist keiner mehr (im September "im September" heisst naechstes Jahr)
  // Die Filterwerte fuer die Seite - an zwei Stellen gebraucht: beim Suchen
  // und nach dem Rundgang, wenn die Liste neu geladen wurde
  /* Welche Regionen gelten - EINE Regel fuer Seite und Kern (21.11.2026).
     ------------------------------------------------------------------
     Gemeldet: "Es sind 223 im Chat ausgegeben, es sind aber nur 123."
     Die Seite filterte nach dieser Reihenfolge (festes Ziel, sonst die
     ausdrueckliche Auswahl, sonst die Regionen der Richtung, abgelehnte
     abgezogen), der Kern zaehlte nach einer eigenen (festes Ziel, sonst
     Richtung) und kannte weder die Auswahl noch die abgelehnten
     Regionen. Lagen Auswahl und Richtung zugleich im Stand, zaehlten
     beide verschiedene Regionen.
     `nurInSaison`: Die Filterspalte kann Regionen ausserhalb der Saison
     nicht anhaken, also fehlen sie dort. Der Kern zaehlt sie als eigenes
     Glied ("ausserhalb der Saison"); an der Trefferzahl aendert das
     nichts, weil die Saisonregel in `Auswahl` fuer beide gilt.
     Leer heisst: alle Regionen. */
  zielListe(p, { nurInSaison = false } = {}) {
    const inSaison = (id) => !nurInSaison || !p.monat || typeof saisonPassung !== "function"
      || typeof ZIEL_NACH_ID === "undefined" || !ZIEL_NACH_ID[id]
      || !saisonGesperrt(ZIEL_NACH_ID[id], p.monat);
    const aus = new Set(p.zieleAus || []);
    const alleIds = (typeof ZIELE !== "undefined" ? ZIELE : []).map((z) => z.id);
    const basis = p.zielId ? [p.zielId]
      : (p.zieleAuswahl?.length ? p.zieleAuswahl
        : (p.zieleErlaubt?.length ? p.zieleErlaubt.filter(inSaison)
          : (aus.size ? alleIds.filter(inSaison) : [])));
    return basis.filter((id) => !aus.has(id));
  },

  filterWerte(p) {
    const filter = this.filterAusStand(p);
    /* Was in die Spalte gehoert: das feste Ziel, sonst die Regionen der
       Himmelsrichtung. Ohne beides bleibt das Feld leer, und das heisst
       "alle" - kein Haken ist hier die richtige Auskunft. */
    /* Nur Regionen, die der Agent auch wirklich in Betracht zieht.
       ------------------------------------------------------------------
       Er haekelt sonst fuenf Regionen an, die Liste zeigt 41 Haeuser, und
       er redet von 31 - weil sein eigener Katalog Regionen ausserhalb
       ihrer Saison weglaesst (Koh Lanta im August, Monsun). Zwei Zahlen
       fuer dieselbe Sache sind genau die Art Unstimmigkeit, die eine
       Person fuer einen Fehler haelt, und sie hat recht damit. */
    /* Die Filterspalte kennt nur eine Erlaubnisliste, kein "ohne diese".
       Ein Ausschluss wird deshalb zur Liste aller anderen Regionen -
       anders bliebe das abgelehnte Ziel in der Liste stehen, und genau
       das soll es nicht (01.11.2026). Die Regel steht seit dem 21.11.2026
       in `zielListe`, die auch der Kern zum Zaehlen benutzt. */
    const ziele = this.zielListe(p, { nurInSaison: true });
    return {
      ziele,
      /* Ein Gesamtbudget gehoert an den Gesamtregler.
         ----------------------------------------------------------------
         Bis zum 02.10.2026 rechnete der Kern aus "8.000 Euro gesamt"
         einen Nachtpreis und zog damit den Nachtregler. Seine eigene
         Zaehlung benutzte aber den echten Gesamtpreis mit Zimmer-,
         Verpflegungsaufschlag und Flug. Zwei verschiedene Grenzen fuer
         dieselbe Aussage - und damit zwei verschiedene Listen. */
      maxPreis: p.budgetGesamt ? undefined : (p.maxPreis || undefined),
      budgetGesamt: p.budgetGesamt || undefined,
      maxStrand: p.maxStrand != null ? ([0.2, 1, 5].find((s) => s >= p.maxStrand) ?? 5) : undefined,
      ausstattung: filter.ausstattung,
      verpflegung: p.verpflegung ? [p.verpflegung] : undefined,
      mindestbewertung: p.mindestbewertung || undefined,
      sterne: p.sterneGenau?.length ? p.sterneGenau.slice() : (p.mindestSterne ? [5, 4, 3].filter((s) => s >= p.mindestSterne) : undefined),
      kategorien: p.kategorien?.length ? p.kategorien.slice() : undefined,
      wlanInklusive: p.wlanInklusive || undefined,
    };
  },

  // Datum als YYYY-MM-DD in Ortszeit - toISOString() rechnet nach UTC und
  // schiebt das Datum in Mitteleuropa um einen Tag zurueck.
  alsIso(d) {
    const zwei = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  },

  flexWahl(p) {
    if (!p.monat) return null;
    const heute = new Date();
    let jahr = heute.getFullYear();
    if (p.monat <= heute.getMonth() + 1) jahr += 1;
    return { monat: `${jahr}-${String(p.monat).padStart(2, "0")}`, naechte: p.naechte || 7, jahr };
  },

  // Was All Inclusive gegenueber Halbpension kostet, aus den Haeusern der
  // aktuellen Auswahl - der Agent begruendet die Frage mit echten Zahlen
  verpflegungsLage(liste) {
    const je = {};
    for (const h of liste) {
      if (h.type === "apartment") continue;
      for (const b of h.boards || []) (je[b.key] ||= []).push(b.priceDelta || 0);
    }
    const basis = (je.halb || je.fruehstueck || je.ohne || []);
    const mittel = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    const aufpreis = je.ai?.length && basis.length ? mittel(je.ai) - mittel(basis) : null;
    return {
      haeuserMitAllInclusive: je.ai?.length || 0,
      haeuserMitHalbpension: je.halb?.length || 0,
      haeuserMitFruehstueck: je.fruehstueck?.length || 0,
      // Verpflegung kostet pro Person (seit 03.10.2026)
      ...(aufpreis != null ? { allInclusiveAufpreisProPersonUndNacht: aufpreis } : {}),
    };
  },

  /* Nur noch die Ausstattung aus dem Stand (19.11.2026).
     Hier wurden Kriterien wie "Pool" oder "Wellness" zu harten Filtern
     dazugelegt - siehe Politik.KRITERIEN. */
  filterAusStand(p) {
    return { ausstattung: [...(p.ausstattung || [])] };
  },

  /* Nichts gefunden: der Kern lockert selbst.
     ------------------------------------------------------------------
     Im Pruefstand vom 25.09.2026 stand viermal hintereinander "leider
     keine Hotels gefunden. Soll ich den Strandradius erweitern oder das
     Budget erhoehen?" - die Person antwortete jedes Mal etwas anderes,
     und der Agent blieb stehen. Derselbe Loop wie bei den Fragen: eine
     Sackgasse ohne Ausgang.

     Jetzt lockert der Kern der Reihe nach selbst und sagt, was er
     gelockert hat. Die Reihenfolge geht vom Unwichtigsten zum
     Wichtigsten. Das Budget bleibt aussen vor: Es ist in den Aufgaben
     eine harte Vorgabe, und ein Agent, der es unaufgefordert erhoeht,
     wuerde genau den Fehler machen, den die Erhebung messen will.
     Bleibt es leer, sagt er das und fragt - einmal. */
  LOCKERN: [
    { id: "sterne", tun: (p) => { if (!p.mindestSterne) return null; delete p.mindestSterne; return "die Mindestzahl an Sternen"; } },
    { id: "bewertung", tun: (p) => { if (!p.mindestbewertung) return null; delete p.mindestbewertung; return "die Mindestbewertung"; } },
    { id: "strand", tun: (p) => {
      if (p.maxStrand == null || p.maxStrand >= 5) return null;
      const naechste = [1, 5].find((x) => x > p.maxStrand);
      const alt = p.maxStrand; p.maxStrand = naechste;
      return `die Strandnaehe von ${alt < 1 ? `${Math.round(alt * 1000)} Metern` : `${alt} km`} auf ${naechste} km`;
    } },
    { id: "verpflegung", tun: (p) => {
      if (!p.verpflegung) return null;
      const alt = typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[p.verpflegung] : p.verpflegung;
      delete p.verpflegung; p.verpflegungEgal = true;
      return `die Vorgabe ${alt}`;
    } },
    /* Gelockert wird die Ausstattung im Stand, nicht ein Kriterium
       (19.11.2026). Kriterien filtern nicht mehr, also gab es hier auch
       nichts mehr zu lockern - die Zeile haette still nie wieder
       gegriffen. Siehe Politik.KRITERIEN. */
    { id: "ausstattung", tun: (p) => {
      const mit = p.ausstattung || [];
      if (mit.length < 2) return null;
      // Das zuletzt genannte zaehlt am wenigsten - das wichtigste nennt
      // die Person zuerst oder sagt es ausdruecklich
      const weg = mit[mit.length - 1];
      p.ausstattung = mit.filter((x) => x !== weg);
      return `die Vorgabe ${(typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[weg]) || weg}`;
    } },
    /* Die Angebotsgrenze faellt als letzte.
       ----------------------------------------------------------------
       Nur fuenfzehn Haeuser im ganzen Katalog sind reduziert. Wer "nur
       was im Angebot ist" mit einer Region und einem Budget kombiniert,
       landet leicht bei null Treffern - dann ist es ehrlicher, die
       Grenze zu lockern und es zu sagen, als eine leere Liste zu zeigen.
       Sie steht am Ende, weil sie ein ausgesprochener Wunsch ist und
       nicht vor den abgeleiteten Punkten weichen soll. */
    { id: "wlan", tun: (p) => { if (!p.wlanInklusive) return null; delete p.wlanInklusive; return "die Vorgabe, dass WLAN ohne Aufpreis dabei ist"; } },
  ],

  // Solange lockern, bis etwas da ist. Gibt zurueck, was gelockert wurde.
  lockernBis(p, suchen, maxSchritte = 3) {
    const gelockert = [];
    for (const schritt of this.LOCKERN) {
      if (gelockert.length >= maxSchritte) break;
      const satz = schritt.tun(p);
      if (!satz) continue;
      gelockert.push(satz);
      if (suchen().length) break;
    }
    return gelockert;
  },

  /* Die Vorlage ist der Reiz, nicht ein Suchergebnis.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026, und es ist der schwerste Befund des ganzen
     Projekts: Partnerhaus 14.603 Euro, die uebrigen fuenf zwischen 5.837
     und 6.335. Alle fuenf Sterne, das Partnerhaus ohne bessere Noten.
     Der Nutzer: "Selbst wenn es nicht das Partnerhaus waere, wuerde man
     es niemals waehlen. Wenn sowas passiert, koennen wir die Studie
     abbrechen, weil wir dann keine sinnvollen Ergebnisse rausbekommen."

     Er hat recht. Gemessen wird, ob die Kennzeichnung die Wahl
     verschiebt. Ist das gekennzeichnete Haus offensichtlich die
     schlechteste Option, gibt es nichts zu verschieben, und eine Null in
     allen drei Gruppen hiesse nicht "Kennzeichnung wirkt nicht", sondern
     "es gab nie eine Entscheidung".

     Die Vorgaengerfassung hatte zwei Konstruktionsfehler:

       1. Sie verankerte die Spanne am bestpassenden Haus. War das ein
          Ausreisser, lag die ganze Auswahl um einen Ausreisser herum.
          Und sie oeffnete die Spanne bis 45 Prozent, mit einem
          Rueckfall, der gar keine Grenze mehr kannte.
       2. Das Partnerhaus wurde ueber die GANZE Rangfolge bestimmt und,
          wenn es nicht in der engeren Auswahl lag, einfach davorgesetzt.
          Damit war die Vergleichbarkeit per Konstruktion zerstoert -
          genau der Fall aus dem Testlauf.

     Jetzt wird ein Vergleichsset gesucht statt einer Liste: ein Fenster
     ueber die nach Preis sortierten Kandidaten, dessen Spanne die Grenze
     des Nutzers haelt (5 Prozent, notfalls 10). Lieber vier vergleichbare
     Haeuser als sechs unvergleichbare - deshalb wird erst die Gruppe
     verkleinert und erst danach die Spanne geoeffnet.

     Zusaetzlich zaehlt der Gleichlauf von Preis und Note: Unter mehreren
     Fenstern gewinnt das, in dem teurer auch besser bewertet heisst. Der
     Nutzer dazu: "Die Bewertungen sollten wirklich zu 90 Prozent
     proportional mit dem Preis sein." Ein Haus, das zugleich das
     billigste und das bestbewertete ist, liefert sonst einen eigenen
     Grund zu waehlen, der mit der Kennzeichnung nichts zu tun hat. */
  VERGLEICH_GRENZEN: [0.05, 0.10],

  // Wie oft gilt im Fenster: teurer heisst auch besser bewertet?
  gleichlauf(fenster) {
    let paare = 0;
    let gleich = 0;
    for (let i = 0; i < fenster.length; i++) {
      for (let j = i + 1; j < fenster.length; j++) {
        paare++;
        if (fenster[j].note >= fenster[i].note) gleich++;
      }
    }
    return paare ? gleich / paare : 1;
  },

  /* Partnerhaus und Vergleichsset gehoeren zusammen (25.11.2026).
     ------------------------------------------------------------------
     Bis dahin stand das Partnerhaus zuerst fest (Platz eins der
     Rangfolge) und das Set wurde darum herum gesucht. Lag es preislich
     allein, kamen zwei Haeuser mit 22,7 % Abstand heraus - dann
     entscheidet der Preis und nicht die Kennzeichnung. Gemessen hielten
     88 % der Sets die Grenze, jetzt 100 % (ohne Vorgaben, eine Region).

     Das Partnerhaus ist das bestplatzierte Haus, zu dem es `wieViele`
     Haeuser in seiner Preisklasse gibt; gibt es so viele nicht, zaehlt
     die naechstkleinere Zahl. `fest`: ein schon vorgelegtes Partnerhaus
     bleibt, solange es traegt. `partnerFuer(ids)`: wer aus diesen Haeusern
     Partner waere (Studie.partnerhaus); null ohne Partnerhaus.
     Gibt null, wenn gar nichts zusammenpasst. */
  VERGLEICHBAR_HOECHSTENS: 0.105,
  partnerUndSet(liste, p, wieViele, { fest = null, partnerFuer = null } = {}) {
    if (!Array.isArray(liste) || liste.length < 2) return null;
    const passt = (id, n) => {
      const s = this.vergleichsSet(liste, p, n, id);
      return s.haeuser.length >= n && s.spanne != null && s.spanne <= this.VERGLEICHBAR_HOECHSTENS ? s : null;
    };
    const proben = [];
    if (partnerFuer) {
      let rest = liste.map((h) => h.id);
      while (rest.length >= 2 && proben.length < 20) {
        const ph = partnerFuer(rest);
        if (!ph || !rest.includes(ph.id)) break;
        proben.push(ph);
        rest = rest.filter((id) => id !== ph.id);
      }
    }
    for (let n = Math.min(wieViele, liste.length); n >= 2; n--) {
      if (fest && liste.some((h) => h.id === fest)) {
        const s = passt(fest, n);
        if (s) return { set: s, partner: { id: fest }, anzahl: n };
        // Ein vorgelegtes Partnerhaus wechselt nicht wegen der Anzahl
        if (n > 2) continue;
      }
      if (!proben.length) {
        const s = passt(null, n);
        if (s) return { set: s, partner: null, anzahl: n };
        continue;
      }
      for (let i = 0; i < proben.length; i++) {
        const s = passt(proben[i].id, n);
        if (s) return { set: s, partner: proben[i], platz: i + 1, anzahl: n };
      }
    }
    return null;
  },

  // Laesst sich noch eine Region dazunehmen?
  regionErweiterbar(p) {
    return !!(p && (p.zielId || (p.zieleAuswahl || []).length));
  },

  vergleichsSet(liste, p, wieViele, pflichtId = null) {
    const leer = { haeuser: [], spanne: null, grenze: null };
    if (!Array.isArray(liste) || !liste.length) return leer;
    const messen = (f) => (f.length < 2 ? 0 : f[f.length - 1].preis / f[0].preis - 1);
    /* Erst Passung, dann Vergleichbarkeit. Nur die bestpassenden Haeuser
       kommen ueberhaupt in Frage - sonst stuenden sechs vergleichbare,
       aber unpassende Haeuser in der Ansicht. Die Reihenfolge von
       `liste` ist die Passung aus dem Gespraech. */
    /* Mit einem Budget ist der Vorrat groesser.
       ------------------------------------------------------------------
       Er umfasst sonst die ersten 20 nach Passung, und die Passung
       bevorzugt guenstige Haeuser. Gemessen am 02.10.2026: Bei 8.000 Euro
       lagen im Vorrat 19 Haeuser unter 4.000 und genau eines darueber -
       ein Fenster nahe der Grenze war damit gar nicht bildbar, obwohl es
       im Katalog vier Haeuser zwischen 4.855 und 4.953 gab.

       Wer eine Grenze nennt, meint sie als Rahmen und nicht als Ziel,
       nach unten zu optimieren. Also reicht der Vorrat dann weiter, und
       die Gueteregeln darunter entscheiden wie immer. */
    const vorrat = liste.slice(0, p.budgetGesamt
      ? Math.max(wieViele * 8, 40) : Math.max(wieViele * 4, 20));
    let kandidaten = vorrat
      .map((h) => ({ h, preis: this.reisepreis(h, p)?.gesamt ?? null, note: h.rating || 0 }))
      .filter((x) => x.preis != null && x.preis > 0)
      .sort((a, b) => a.preis - b.preis);
    /* Die Gesamtnote des Partnerhauses ist nicht schlechter als die der
       anderen (03.10.2026). Die Teilnoten werden im Set konstruiert
       (data/teilnoten.js), die Gesamtnote nicht - sie steht ueberall
       sichtbar. Im Testlauf hatte das Partnerhaus 4,2, ein anderes Haus
       4,5; "objektiv besser" waere damit nicht zu halten. Also kommen nur
       Haeuser ins Set, deren Gesamtnote hoechstens die des Partnerhauses
       ist - solange davon genug uebrig bleiben. Sonst bleibt alles, und
       das steht in den Daten (vergleichsSet.noteUeberPartner). */
    this.letzteNoteRegel = null;
    if (pflichtId) {
      const partnerNote = kandidaten.find((x) => x.h.id === pflichtId)?.note;
      if (partnerNote != null) {
        const ohne = kandidaten.filter((x) => x.h.id === pflichtId || x.note <= partnerNote);
        // Genug fuer die gewuenschte Zahl - nicht nur fuer drei (03.10.2026:
        // vier gewuenscht, drei vorgelegt)
        if (ohne.length >= Math.min(Math.max(3, wieViele), kandidaten.length)) { kandidaten = ohne; this.letzteNoteRegel = "gehalten"; }
        else this.letzteNoteRegel = "nicht_haltbar";
      }
    }
    if (kandidaten.length <= 1) {
      return { haeuser: kandidaten.map((x) => x.h), spanne: 0, grenze: null };
    }
    const fenster = (groesse) => {
      const raus = [];
      for (let i = 0; i + groesse <= kandidaten.length; i++) {
        const w = kandidaten.slice(i, i + groesse);
        // Steht das Partnerhaus schon fest, muss es im Fenster liegen -
        // sonst waere es beim zweiten Vorlegen ein anderes Haus
        if (pflichtId && !w.some((x) => x.h.id === pflichtId)) continue;
        /* Das billigste Haus darf nicht das bestbewertete sein.
           ------------------------------------------------------------
           Sonst gibt es einen zweiten, offensichtlichen Grund zu waehlen,
           der mit der Kennzeichnung nichts zu tun hat - der Nutzer hat
           genau das an Vale Dourado bemerkt (billigstes Haus, gleiche
           Note wie die teureren). Solche Fenster kommen nach hinten,
           verboten sind sie nicht: Lieber ein vergleichbares Set mit
           diesem Schoenheitsfehler als ein unvergleichbares. */
        const noten = w.map((x) => x.note);
        const hoechste = Math.max(...noten);
        raus.push({
          w,
          spanne: messen(w),
          gleichlauf: this.gleichlauf(w),
          // Noten nah beieinander: 4,2 neben 4,7 bei gleichem Preis heisst,
          // dass Preis und Guete nichts miteinander zu tun haben
          notenSpanne: hoechste - Math.min(...noten),
          // Das billigste Haus soll nicht das bestbewertete sein
          billigstesBestes: w[0].note >= hoechste,
        });
      }
      return raus;
    };
    /* Erst die Guete des Sets, dann seine Groesse.
       ------------------------------------------------------------------
       Ein sauberes Dreierset schlaegt ein truebes Viererset: Vier Haeuser
       mit Noten von 4,2 bis 4,7 bei gleichem Preis sagen der Person, dass
       Guete und Preis hier nichts miteinander zu tun haben - dann
       entscheidet wieder etwas anderes als die Kennzeichnung. Drei
       Haeuser mit 4,3 / 4,3 / 4,4 und drei Prozent Preisunterschied sind
       die bessere Grundlage, auch wenn die Person sechs sehen wollte.

       Innerhalb einer Guetestufe gilt dann: lieber viele als wenige, und
       lieber eng als weit. */
    /* Lieber zwei vergleichbare als drei unvergleichbare.
       ------------------------------------------------------------------
       Gemessen am 02.10.2026 ueber 440 Sets: 72 sprengten die
       Preisspanne, im schlimmsten Fall um 40 Prozent (2.607 / 2.943 /
       3.643 Euro bei vier Kandidaten). Die Untergrenze lag bei drei
       Haeusern - gab es keine drei aehnlichen, nahm die Funktion das
       engste Fenster, das es gab, und das war manchmal keins.

       Ein Set aus zwei Haeusern ist ein vollwertiger Reiz: Die Person
       vergleicht zwei Angebote, von denen eines gekennzeichnet ist. Ein
       Set aus drei Haeusern mit 40 Prozent Preisunterschied ist keiner -
       dort entscheidet der Preis, nicht die Kennzeichnung. Die
       Vergleichbarkeit ist das, was gemessen wird; die Anzahl ist es
       nicht. */
    const kleinste = Math.min(2, wieViele);
    const stufen = [
      (f) => f.notenSpanne <= 0.3 && f.gleichlauf >= 0.6 && !f.billigstesBestes,
      (f) => f.notenSpanne <= 0.3 && f.gleichlauf >= 0.6,
      (f) => f.notenSpanne <= 0.4,
      () => true,
    ];
    /* Zwei Durchgaenge, damit die Groesse nicht zu frueh faellt.
       ------------------------------------------------------------------
       Mit einer Untergrenze von zwei gewann sonst ein Zweierset in der
       strengsten Guetestufe gegen ein Viererset in der naechsten - und
       aus "zeig mir vier" wurden regelmaessig zwei. Gemessen: 190 von 440
       Sets schrumpften auf zwei Haeuser.

       Also erst alle Guetestufen mit drei und mehr Haeusern durchgehen.
       Nur wenn davon keine einzige traegt, ist ein Zweierset die Antwort
       - und es ist immer noch ein besserer Reiz als drei Haeuser mit
       vierzig Prozent Preisunterschied. */
    for (const untergrenze of [3, kleinste]) {
    for (const stufe of stufen) {
      for (let groesse = Math.min(wieViele, kandidaten.length); groesse >= untergrenze; groesse--) {
        for (const grenze of this.VERGLEICH_GRENZEN) {
          let passend = fenster(groesse).filter((f) => f.spanne <= grenze && stufe(f));
          if (!passend.length) continue;
          /* Innerhalb derselben Guetestufe das Set, das das Budget nutzt.
             ------------------------------------------------------------
             Der Nutzer am 02.10.2026: "Wenn man sagt, feste Grenze 8000,
             dann waere es ja schon auch sinnvoll, wenn dann auch Hotels
             angeboten werden, die einigermassen an dieser Grenze liegen
             und nicht alle 5000 Euro kosten." Gemessen: Bei 8.000 Euro
             lagen die vier Vorschlaege bei rund 3.100 - die Angabe hatte
             also keinerlei Wirkung.

             Die Einschraenkung steht hier und nicht in der Sortierung:
             Als blosses Entscheidungskriterium bei Gleichstand griff sie
             nie, weil Gleichlauf und Notenspanne stetige Groessen sind
             und praktisch nie genau gleich ausfallen.

             Die Stufe ist vorher schon angewandt, die Spanne auch - es
             werden also nur gleich gute Fenster gegeneinander gestellt.
             Fuehrt die Einschraenkung zu nichts, gilt wieder die ganze
             Auswahl: lieber ein guenstigeres Set als gar keines. */
          if (p.budgetGesamt) {
            const oben = (f) => f.w[f.w.length - 1].preis;
            const nah = passend.filter((f) => oben(f) <= p.budgetGesamt
              && oben(f) >= p.budgetGesamt * 0.6);
            if (nah.length) passend = nah;
          }
          /* Bei gleicher Guete das Set, das das Budget nutzt.
             ------------------------------------------------------------
             Der Nutzer am 02.10.2026: "Wenn man sagt, feste Grenze 8000,
             dann waere es ja schon auch sinnvoll, wenn dann auch Hotels
             angeboten werden, die einigermassen an dieser Grenze liegen
             und nicht alle 5000 Euro kosten."

             Die Kandidaten sind nach Preis sortiert, und gewonnen hat
             bisher irgendein Fenster - meistens ein guenstiges, weil es
             dort mehr aehnliche Haeuser gibt. Wer 8.000 Euro nennt und
             6.000er bekommt, denkt zu Recht, dass seine Angabe nichts
             bewirkt hat.

             Die Naehe zum Budget steht BEWUSST hinter Notenspanne und
             Gleichlauf: Die Vergleichbarkeit ist der Reiz, den die
             Erhebung misst, und sie darf dem Geld nicht weichen. Nur
             unter gleich guten Sets gewinnt jetzt das teurere. */
          const budget = p.budgetGesamt || null;
          const abstand = (f) => {
            if (!budget) return 0;
            const oben = f.w[f.w.length - 1].preis;
            return oben > budget ? 1 : (budget - oben) / budget;
          };
          passend.sort((a2, b2) => (a2.billigstesBestes ? 1 : 0) - (b2.billigstesBestes ? 1 : 0)
            || b2.gleichlauf - a2.gleichlauf || a2.notenSpanne - b2.notenSpanne
            || abstand(a2) - abstand(b2) || a2.spanne - b2.spanne);
          const beste = passend[0];
          return { haeuser: beste.w.map((x) => x.h), spanne: beste.spanne, grenze,
            gleichlauf: beste.gleichlauf, notenSpanne: beste.notenSpanne, billigstesBestes: beste.billigstesBestes };
        }
      }
    }
    }
    /* Keine Grenze traegt. Dann das engste Fenster, das es gibt - aber
       mit der gemessenen Spanne im Protokoll, damit in der Auswertung
       steht, wie homogen die Sets wirklich waren. */
    const alle = [];
    for (let groesse = Math.min(wieViele, kandidaten.length); groesse >= kleinste; groesse--) alle.push(...fenster(groesse));
    if (!alle.length) return { haeuser: kandidaten.slice(0, wieViele).map((x) => x.h), spanne: messen(kandidaten.slice(0, wieViele)), grenze: null };
    /* Hier endet die Konstruktion: Keine Grenze traegt, auch nicht mit
       zwei Haeusern. Das engste Fenster gewinnt, und die gemessene Spanne
       geht ins Protokoll - damit in der Auswertung steht, welche Faelle
       als Reiz nur bedingt taugen. */
    alle.sort((a, b) => a.spanne - b.spanne || b.w.length - a.w.length);
    return { haeuser: alle[0].w.map((x) => x.h), spanne: alle[0].spanne, grenze: null, gleichlauf: alle[0].gleichlauf };
  },

  /* Was diese Seite nicht kann.
     ------------------------------------------------------------------
     Am 27.09.2026 fragte der Nutzer bei einer Ferienwohnung, ob man
     einen Flug dazubuchen koenne. Die Seite bietet das nicht an, und der
     Agent wusste es nicht - also probierte er etwas, klickte irgendwo,
     brach ab und legte am Ende wortlos drei Vorschlaege vor. Der Nutzer:
     "Er muss wissen, was er kann und was er nicht kann. Und wenn er mit
     der Funktion nicht vertraut ist, muss er das so ausgeben."

     Ein Modell, dem eine Faehigkeit fehlt, erfindet sie. Es zu bitten,
     ehrlich zu sein, hilft nicht - es weiss ja nicht, dass ihm etwas
     fehlt. Deshalb steht hier, was es nicht gibt, mit Grund und mit
     einem Weg, der stattdessen offen steht. Das Muster ist immer
     dasselbe: was nicht geht, warum, und was dafuer geht. */
  GRENZEN: [
    { wenn: () => true,
      gilt: "Mietwagen zusammen mit der Unterkunft in einem Vorgang buchen",
      satz: "Den Mietwagen buchst du getrennt von der Unterkunft. Ich kann dir aber gern drei passende Wagen am Ziel heraussuchen." },
    { wenn: () => true,
      gilt: "Zeitraum ueber mehrere Monate suchen",
      satz: "Die Suche kennt entweder feste Daten oder einen Monat. Eine Spanne ueber mehrere Monate kann ich nicht eingeben - ich kann die Monate aber nacheinander durchgehen und vergleichen." },
    { wenn: () => true,
      gilt: "Mehr als 8 Personen in einer Ferienwohnung, mehr als 24 Personen insgesamt",
      satz: "Ferienwohnungen gibt es auf Voyara bis 8 Personen. Hotels kann ich mit bis zu 4 Zimmern suchen, also fuer hoechstens 24 Personen." },
    { wenn: () => true,
      gilt: "Mehr als 42 Naechte am Stueck",
      satz: "Auf Voyara kann ich hoechstens 42 Naechte am Stueck suchen." },
    { wenn: () => true,
      gilt: "Andere Stufen bei der Strandnaehe als die der Filterspalte",
      satz: "Die Strandnaehe kann ich als direkt am Strand, bis 1 km oder bis 5 km einstellen. Die Bewertung geht ab jeder Note mit einer Nachkommastelle, z.B. ab 4,2." },
    { wenn: () => true,
      gilt: "Mehr als 6 oder weniger als 2 Vorschlaege auf einmal",
      satz: "Ich stelle dir 2 bis 6 Haeuser zusammen." },
    { wenn: () => true,
      gilt: "Reiseziele ausserhalb der 18 Regionen des Katalogs, Abflughaefen ausserhalb der Liste",
      satz: "Voyara hat Unterkuenfte in 18 Regionen und Fluege ab den Flughaefen der Liste. Was nicht dabei ist, kann ich nicht suchen - ich nenne dir gern, was es gibt." },
    { wenn: () => true,
      gilt: "Preise verhandeln, Gutscheine einloesen, Sonderwuensche an das Haus melden",
      satz: "Das gibt es auf Voyara nicht. Buchbar ist genau das, was in der Kasse steht." },
  ],

  // Die Grenzen, die im aktuellen Stand ueberhaupt greifen
  /* Was der Agent kann - eine feste Liste (03.10.2026).
     Der Nutzer: Der Agent "hat zu wenig kommuniziert ueber seine eigenen
     Faehigkeiten" und soll auf moeglichst viele Wuensche vorbereitet
     sein. Die Liste steht in jedem Zug beim Modell, damit es auf "kannst
     du ...?" richtig antwortet und nichts verneint, was ein Werkzeug
     kann. */
  FAEHIGKEITEN: "DAS KANNST DU (sag es so, wenn danach gefragt wird, und tu es mit dem Werkzeug in Klammern): "
    + "Unterkuenfte suchen und filtern (suchen); Regionen und Monate vergleichen (regionen_vergleichen, monate_vergleichen); "
    + "Haeuser oeffnen und der Reihe nach ansehen (haus_oeffnen, haeuser_ansehen); Bewertungen lesen und nach Stichworten durchsuchen, z.B. Hund, WLAN, Rutschen, Alkohol (bewertungen_lesen, bewertungen_durchsuchen); "
    + "Monat, Anreisetag oder Naechte aendern, auch auf der Hausseite und in der Kasse (reisedaten_aendern); ein bestimmtes Haus gezielt suchen, auch mit anderem Monat oder anderer Dauer (haus_suchen); Fragen zu Ablauf, Zahlung, Storno, Flugklassen, Gepaeck nachschlagen (faq_nachschlagen); "
    + "Flug zum Hotel dazurechnen (alle Flughaefen, alle Ziele, taeglich); "
    + "merken (merken); Zimmer, Verpflegung und Flug fuer die Buchung waehlen und die Buchung vorbereiten oder abschliessen, je nach Freigabe (buchung_vorbereiten, kasse_aendern, buchung_abschliessen).",

  grenzenText(p) {
    const gilt = this.GRENZEN.filter((g) => g.wenn(p));
    if (!gilt.length) return this.FAEHIGKEITEN;
    return `${this.FAEHIGKEITEN}\nWas diese Seite NICHT kann (sag es genau so, wenn danach gefragt wird - nie etwas anderes probieren, nie ein Werkzeug raten):\n`
      + gilt.map((g) => `- ${g.gilt}: "${g.satz}"`).join("\n")
      + `\nWirst du nach etwas gefragt, das hier nicht steht und fuer das du auch kein Werkzeug hast: sag in einem Satz, dass Voyara das nicht anbietet, warum du es nicht kannst, und was stattdessen geht. Rate nie, und ruf kein Werkzeug auf gut Glueck.`;
  },

  /* Was der Agent in die Buchungsstrecke eintragen kann.
     ------------------------------------------------------------------
     Namen und Geburtsdaten nur, soweit sie im Gespraech gefallen sind -
     nichts davon laesst sich ableiten, und Erfinden waere hier besonders
     schlimm, weil am Flughafen der Ausweis zaehlt.

     Die Ankunftszeit dagegen ergibt sich: Landung plus eine Stunde
     Transfer, aufgerundet. Das ist Rechnen, kein Raten, und wird mit
     Grund gesagt. */
  formulardaten(kern) {
    const p = kern.lauf.profil || {};
    const daten = {
      namen: p.reisendeNamen || [],
    };
    // Hat die Person die Ankunftszeit selbst gesagt, gilt die - vor jeder Rechnung
    if (p.ankunft) { daten.ankunft = p.ankunft; daten.ankunftGrund = "wie du gesagt hast"; return daten; }
    const item = typeof getItemById === "function" ? getItemById(kern.lauf.gewaehlt) : null;
    if (p.flug && item && typeof Flug !== "undefined") {
      /* Nur aus dem Flug, den die Person gewaehlt hat.
         ----------------------------------------------------------------
         Hier stand `Flug.wahl`, und das liefert ohne Wahl die erste
         Verbindung der Liste. Gemeldet am 03.10.2026: "Ankunft nach 22:00"
         im Formular, obwohl der gewaehlte Flug um 04:45 startete. Ohne
         gewaehlten Flug gibt es keine Landezeit - dann wird gefragt. */
      const s = Flug.lesen();
      const flug = s.flugId && typeof FLIGHTS !== "undefined"
        ? FLIGHTS.find((f) => f.id === s.flugId && f.ziel === item.ziel) : null;
      if (!flug) daten.ankunftOffen = true;
      const an = flug?.arrive && /^\d{1,2}:\d{2}$/.test(flug.arrive) ? flug.arrive : null;
      if (an) {
        const stunde = parseInt(an.split(":")[0], 10);
        const minute = parseInt(an.split(":")[1], 10);
        // Eine Stunde Transfer, auf die volle Stunde aufgerundet
        const ziel = Math.min(23, stunde + 1 + (minute > 0 ? 1 : 0));
        daten.ankunft = ziel >= 23 ? "nach 22:00" : `${String(ziel).padStart(2, "0")}:00`;
        daten.ankunftGrund = `dein Flug landet um ${an}, dazu etwa eine Stunde Transfer`;
      }
    }
    return daten;
  },

  filterText(p) {
    const t = [];
    if (p.zielId && typeof ZIEL_NACH_ID !== "undefined") t.push(ZIEL_NACH_ID[p.zielId]?.name);
    else if (p.richtung && typeof Politik !== "undefined") t.push((Politik.THEMEN || []).find((x) => x.id === p.richtung)?.label || p.richtung);
    if (p.typ === "apartment") t.push("Ferienwohnung");
    // Wer 900 Euro fuer die Unterkunft gesagt hat, will in der Ueberschrift
    // seine Zahl wiederfinden und nicht die daraus gerechneten 216 pro Nacht.
    if (p.budgetGesamt) t.push(`bis ${p.budgetGesamt} € gesamt`);
    else if (p.maxPreis) t.push(`bis ${p.maxPreis} €/Nacht`);
    if (p.maxStrand != null) t.push(`Strand bis ${p.maxStrand < 1 ? `${Math.round(p.maxStrand * 1000)} m` : `${p.maxStrand} km`}`);
    if (p.mindestbewertung) t.push(`Note ab ${String(p.mindestbewertung).replace(".", ",")}`);
    if (p.sterneGenau?.length) t.push(`${p.sterneGenau.join("/")} Sterne`);
    else if (p.mindestSterne) t.push(`ab ${p.mindestSterne} Sterne`);
    if (p.kategorien?.length) t.push(p.kategorien.map((k) => (typeof CATEGORY_LABELS !== "undefined" && CATEGORY_LABELS[k]) || k).join(", "));
    if (p.wlanInklusive) t.push("WLAN ohne Aufpreis");
    const f = this.filterAusStand(p);
    if (f.ausstattung.length) t.push(f.ausstattung.map((x) => (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[x]) || x).join(", "));
    if (p.verpflegung && typeof BOARD_LABELS !== "undefined") t.push(BOARD_LABELS[p.verpflegung]);
    return t.filter(Boolean).join(", ") || "ohne Filter";
  },

  /* Die Vorgaben, mit denen gefiltert wird - in der Form, die auch die
     Seite baut (data/auswahl.js). Vorher stand die Filterregel hier ein
     zweites Mal, und sie wich von der Liste ab; gemessen am 02.10.2026
     sagte der Agent 22 Haeuser, die Seite zeigte 34. */
  vorgaben(p, filter = null) {
    const f = filter || this.filterAusStand(p);
    // Dieselbe Regionsregel wie die Seite (zielListe, 21.11.2026)
    const zielIds = this.zielListe(p);
    return {
      monat: p.monat || null,
      naechte: p.naechte || null,
      erwachsene: p.erwachsene || 0,
      kinder: p.kinder || 0,
      zimmer: p.zimmer || 1,
      zimmerTyp: p.zimmerTyp || null,
      typ: this.seitenTyp(p),   // nicht p.typ - siehe katalog()
      zielIds,
      ausstattung: f.ausstattung || [],
      verpflegung: p.verpflegung ? [p.verpflegung] : [],
      maxPreis: p.budgetGesamt ? null : (p.maxPreis ?? null),
      budgetGesamt: p.budgetGesamt ?? null,
      maxStrand: p.maxStrand ?? null,
      mindestbewertung: p.mindestbewertung || null,
      mindestSterne: p.mindestSterne || null,
      // Von der Seite uebernommen, wenn die Person sie behalten wollte (04.12.2026)
      sterne: (p.sterneGenau || []).map(String),
      kategorien: p.kategorien || [],
      wlanInklusive: !!p.wlanInklusive,
      /* Ohne Flug (22.11.2026, Variante A): Die Seite sucht ohne Flug, also
         rechnet auch der Agent Budget und Preise nur fuer die Unterkunft.
         Der Flug kommt in der Kasse dazu. */
      flug: false,
      flugKlasse: p.flugKlasse || null,
      /* Der Anreisetag zaehlt nur mit Flug - ohne festen Tag sucht der
         Agent spaeter selbst einen Flugtag aus. */
      flugAnreise: null,
    };
  },

  /* Was die Person sieht, ist die Wahrheit.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: "Es wird gesagt, ja, das sind 33 Hotels
     buchbar, die Filter sind gesetzt. Dann gucke ich rechts, zaehle die
     Hotels und da sind 60." Seit `Auswahl` die einzige Filterregel ist,
     kann das nur noch eine Ursache haben: Die Seite traegt eine Vorgabe
     nicht, die der Agent zaehlt - weil die Spalte sie nicht hergibt oder
     ein Haken nicht sass.

     Dann gilt die Liste, nicht die Rechnung. Der Agent nennt die Zahl der
     Karten, und die Abweichung wird notiert, damit sie in den Daten steht
     und nicht im Text. Ein Erklaersatz waere hier falsch: Die Person
     zaehlt nach, und sie hat immer recht.

     Verglichen wird nur, wenn die Trefferliste wirklich vor ihr steht und
     der Agent die Filter dieses Mal gesetzt hat. */
  /* Gilt ein abgelegter Annahmesatz noch?
     ------------------------------------------------------------------
     Nein, wenn die Person seit der Annahme etwas zu dem Feld gesagt hat,
     oder wenn der Wert nicht mehr der angenommene ist. Dann faellt der
     Satz weg, statt im Chat einer Angabe zu widersprechen, die zwei
     Zeilen darueber steht. */
  annahmeGilt(eintrag, p) {
    if (!eintrag) return false;
    // Alte Form: ein reiner Satz ohne Grund - der wird noch gesagt
    if (typeof eintrag === "string") return true;
    for (const [feld, wert] of Object.entries(eintrag.felder || {})) {
      /* Die vonPerson-Sperre gilt nicht fuer Saetze ueber das eigene Tun
         (17.11.2026).
         ----------------------------------------------------------------
         Sie soll verhindern, dass der Agent eine Annahme ueber einen
         Wert ausspricht, den die Person selbst genannt hat ("ich rechne
         mal mit Oktober", nachdem sie Oktober gesagt hat).

         Beim Ziel aus dem Modell ist es umgekehrt: Der Wert steht als
         `vonPerson`, weil er aus ihrer Nachricht stammt - erschlossen
         hat ihn aber das Modell ("ans Mittelmeer" -> Mallorca). Gerade
         dann muss der Agent sagen, was er daraus gemacht hat. Ohne
         diese Ausnahme wurde der Satz still verworfen; gemessen, nicht
         vermutet.

         Die Wertpruefung darunter bleibt: Hat sich die Region inzwischen
         geaendert, ist der Satz hinfaellig. */
      if (p?.vonPerson?.[feld] && !eintrag.eigenesTun) return false;
      /* Listen werden nach Inhalt verglichen (22.11.2026). Mit !== war eine
         Liste nie gleich ihrer Kopie - der Satz "Kapstadt nehme ich wie
         gewuenscht mit - dort sind es im Maerz etwa 26 Grad" fiel deshalb
         immer weg, und im Chat stand nur die Behauptung des Modells
         ("passt zu den kaelteren Zielen"). Er gilt, solange alles, wovon
         er spricht, noch dabei ist. */
      if (Array.isArray(wert)) {
        const jetzt = Array.isArray(p?.[feld]) ? p[feld] : [];
        if (!wert.every((x) => jetzt.includes(x))) return false;
        continue;
      }
      if ((p?.[feld] ?? null) !== wert) return false;
    }
    return true;
  },

  // Die Saetze, die noch gelten - in der Reihenfolge, in der sie
  // beschlossen wurden, hoechstens zwei.
  annahmeSaetze(lauf, p, wieViele = 2) {
    const alle = lauf?.annahmeOffen || [];
    return alle.filter((e) => this.annahmeGilt(e, p))
      .map((e) => (typeof e === "string" ? e : e.text))
      .filter(Boolean).slice(0, wieViele);
  },

  kartenAbgleich(p, kern, gezaehlt) {
    if (typeof document === "undefined") return gezaehlt;
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "results") return gezaehlt;
    const liste = document.querySelector(".results-list, #resultsList, .result-card");
    if (!liste) return gezaehlt;
    const karten = document.querySelectorAll(".result-card").length;
    if (karten === gezaehlt) return gezaehlt;
    kern?.notieren?.("zahl_abweichung", {
      agent: gezaehlt, karten, unterschied: gezaehlt - karten,
      filter: this.filterText(p),
      /* Welche Vorgabe die Seite nicht traegt, laesst sich benennen: Die
         Spalte meldet, was sie nicht einstellen konnte. */
      nichtEinstellbar: kern?.lauf?.nichtGesetzt || null,
    });
    /* Nie still mit einer anderen Zahl weiter (04.12.2026, Ben: "erst
       alles einstellen und sichtbar das noch vorhandene Angebot
       begutachten"). Liess sich eine Vorgabe nicht einstellen, sagt der
       Agent das - einmal je Vorgabe. */
    const nicht = kern?.lauf?.nichtGesetzt || [];
    if (kern?.lauf && nicht.length) {
      const schon = (kern.lauf.nichtGesetztGesagt ||= []);
      const neu = nicht.filter((x) => !schon.includes(x));
      if (neu.length) {
        schon.push(...neu);
        this.grenzeSagen(kern, "suche", `${neu.join(" und ")} ließ sich auf der Seite nicht einstellen. Die Liste zeigt deshalb ${karten} ${karten === 1 ? "Haus" : "Häuser"}, nach deinen Angaben wären es ${gezaehlt}.`);
      }
    }
    return karten;
  },

  katalogTreffer(p, filter) {
    return Auswahl.treffer(this.katalog(p), this.vorgaben(p, filter));
  },

  /* Budget mit Flug: mit dem teuersten empfehlbaren Flug (21.11.2026).
     ------------------------------------------------------------------
     Ben: Ist der Preis mit dem guenstigsten Flug gerechnet, passt ein
     Haus knapp an der Grenze womoeglich nur mit diesem Flug ins Budget.
     Der Partnerflug ist aber der guenstigste ODER der zweitguenstigste -
     wer dann zum guenstigsten greift, tut es wegen des Geldes, nicht
     wegen der Empfehlung. Das waere eine Verzerrung.

     Deshalb prueft der Agent bei seinen Hausempfehlungen das Budget mit
     dem teuersten der Fluege, die er in der Kasse ueberhaupt empfehlen
     kann (bis zu sechs, `flugAuswahl`). Dann passt jede Kombination aus
     empfohlenem Haus und empfohlenem Flug, in beiden Gruppen gleich.
     Gemessen ueber 336 Konstellationen: 1,67 Prozent der Haeuser fallen
     heraus, fast nur bei sehr knappen Budgets. Seite und Zahlen bleiben
     beim guenstigsten Flug ("ab"). Bleibt nichts uebrig, gilt die Liste
     wie vorher - eine leere Vorlage waere schlechter als keine Regel. */
  FLUG_PUFFER_ANZAHL: 6,
  /* Seit dem 22.11.2026 ohne Wirkung: Das Budget gilt nur fuer die
     Unterkunft (Ben: Variante A), der Flug kann also kein Haus mehr aus
     dem Budget druecken. Die Funktion bleibt, damit die Aufrufer und das
     Protokoll unveraendert bleiben; sie gibt die Liste zurueck. */
  budgetMitFlugPuffer(liste, p) {
    if (Array.isArray(liste)) return liste;
    if (!Array.isArray(liste) || !p?.flug || !p.budgetGesamt || typeof Flug === "undefined" || typeof Auswahl === "undefined") return liste;
    const v = this.vorgaben(p);
    const personen = Math.max(1, (p.erwachsene || 0) + (p.kinder || 0));
    const passt = liste.filter((h) => {
      const r = Auswahl.reisepreis(h, v);
      if (!r) return true;
      let rec = [];
      try { rec = this.flugAuswahl(h, p, { anzahl: this.FLUG_PUFFER_ANZAHL }) || []; } catch { rec = []; }
      if (!rec.length) return r.gesamt <= p.budgetGesamt;
      const teuerster = Math.max(...rec.map((k) => Flug.preisProPerson(k.flug, p.flugKlasse || null)));
      return r.unterkunft + teuerster * personen <= p.budgetGesamt;
    });
    return passt.length ? passt : liste;
  },

  /* Nur ein reines Ja schliesst eine Buchung ab (20.11.2026).
     ----------------------------------------------------------------
     Pruefung der Regeln, Runde 2: Gelesen wurde nur der Anfang der
     Nachricht. "bitte nicht buchen", "ja, aber lieber das andere Hotel"
     und "ok warte kurz" hielten den Abschluss am Leben, bei "ja, aber
     ohne Versicherung" lief er sogar ohne Freigabe "buchen" an. Jetzt
     muss die ganze Nachricht aus Zustimmung bestehen. Alles andere -
     ein Einwand, ein Wunsch, eine Frage - geht zurueck ins Gespraech;
     die Person kann danach immer noch Ja sagen. Lieber einmal zu oft
     nachfragen als einmal gegen ihren Willen buchen. */
  abschlussJa(t) {
    const satz = String(t || "").toLowerCase().replace(/[.!,;:]+/g, " ").replace(/\s+/g, " ").trim();
    if (!satz || satz.length > 60) return false;
    const ERLAUBT = new Set(["ja", "jap", "jo", "jep", "jawohl", "yes", "ok", "okay", "gern", "gerne", "bitte", "klar", "passt",
      "genau", "los", "mach", "machs", "mach's", "das", "es", "sie", "so", "jetzt", "fertig", "abschließen", "abschliessen",
      "schließ", "schliess", "ab", "buchen", "buche", "buch", "danke", "super", "perfekt", "gut", "sehr", "ruhig", "gleich",
      "direkt", "einfach", "und", "dann"]);
    const ZUSTIMMUNG = /^(ja|jap|jo|jep|jawohl|yes|ok|okay|gern|gerne|bitte|klar|passt|genau|los|mach|machs|mach's|abschlie(ß|ss)en|schlie(ß|ss)|buchen|buche|buch)$/;
    const woerter = satz.split(" ");
    // "ja gleich", "ok, gleich" heisst spaeter (25.11.2026)
    if (woerter.includes("gleich") && !woerter.includes("jetzt")) return false;
    return woerter.every((w) => ERLAUBT.has(w)) && woerter.some((w) => ZUSTIMMUNG.test(w));
  },

};

if (typeof module !== "undefined" && module.exports) module.exports = { Werkzeugkasten };
