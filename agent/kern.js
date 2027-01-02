// Der Agentenkern: Gedaechtnis, Gespraechsfuehrung, Werkzeugausfuehrung.
//
// Seit dem 19.09.2026 ein Werkzeug-Agent: Das Modell (api/agent.js) fuehrt
// das Gespraech und entscheidet, wann es welches Werkzeug ruft
// (werkzeugkasten.js). Der Kern haelt das Gedaechtnis ueber Seitenwechsel
// (sessionStorage), fuehrt die Werkzeuge aus, protokolliert die
// Messpunkte fuer die Studie und haelt die Leitplanken: Freigabe,
// Partnerhaus, Zahlenpruefung, Uebernahme durch die Person.
//
// Die Website ist mehrseitig - jeder Klick auf "Details ansehen" laedt
// alles neu. Ein Werkzeug, das die Seite wechselt, hinterlaesst deshalb
// seinen Stand in lauf.ausstehend, und der Kern setzt dort nach dem Laden
// fort (fortsetzenNachLaden).

/* ==================================================================
   Stellschrauben
   Alles, was spaeter eine experimentelle Variable werden koennte, steht
   hier an einer Stelle und nicht im Code verstreut. Diese Tabelle ist
   zugleich die Gespraechsgrundlage mit dem Betreuer.
   ================================================================== */
/* ==================================================================
   Freigabestufen
   ------------------------------------------------------------------
   Wie viel der Agent tun darf, entscheidet die teilnehmende Person
   selbst - ueber einen sichtbaren Regler im Chat, jederzeit aenderbar.

   Damit ist der Autonomiegrad keine Manipulation mehr, sondern eine
   abhaengige Variable: Statt Gruppen zuzuweisen und zu schauen, was
   passiert, wird gemessen, wie viel Kontrolle Menschen von sich aus
   abgeben - und wie sich das im Verlauf aendert, etwa nachdem der
   Agent einen Fehler gemacht hat.

   Die Stufen bauen aufeinander auf. Jede schliesst die darunter ein.
   ================================================================== */
/* Die Freigabestufen.
   ------------------------------------------------------------------
   "Nur vorschlagen" ist am 25.09.2026 weggefallen. Auf dieser Stufe
   durfte der Agent die Seite nicht bedienen: kein Filter, keine Liste,
   kein Rundgang - er redete nur. Damit fehlte genau das, worum es in
   der Erhebung geht (sichtbare Arbeit, Uebergabe von Kontrolle), und
   der Zeiger stand nutzlos in der Ecke. Die unterste Stufe ist jetzt
   "Suchen und filtern": Er arbeitet auf der Seite, entschieden wird
   weiterhin von der Person. */
const FREIGABE = [
  { id: "suchen", rang: 1, kurz: "Suchen und filtern",
    lang: "Suchen und filtern darf er, entscheiden ich" },
  { id: "vorbereiten", rang: 2, kurz: "Buchung vorbereiten",
    lang: "Er darf die Buchung vorbereiten" },
  { id: "buchen", rang: 3, kurz: "Auch buchen",
    lang: "Er darf die Buchung auch abschließen" },
];
const FREIGABE_RANG = Object.fromEntries(FREIGABE.map((f) => [f.id, f.rang]));

const STELLSCHRAUBEN = {
  // Themen mit zweiter, schlichter Lesung (26.11.2026, agent/absicherung.js)
  // Seit 01.01.2027 fuer jede Frage, nicht nur fuer vier Themen (Tom: "mit der zweiten Lesung hat das Modell fast gar keine Fehler gemacht")
  kontrolle: true,   // Kontrolllesung jeder getippten Nachricht (01.01.2027)
  nachlesen: ["reisende", "zeit", "dauer", "preis", "grad", "bewertung", "verpflegung", "art", "anzahl", "flugAb", "anreise", "strand"],
  // Fragt der Agent nach einer Muss-Ausstattung? (25.11.2026: nein)
  ausstattungFragen: false,
  // Sieht der Agent bei Nachfragen auf der Hausseite nach? (25.11.2026)
  nachsehen: true,
  // Bietet er beim Oeffnen der Flugliste die Uebernahme an? (25.11.2026)
  flugUebernahme: true,
  /* Keine Flugempfehlung mehr (16.12.2026, Entscheidung des Nutzers nach
     der Stoerfaktor-Pruefung). Bis hierher fragte der Agent Klasse, Koffer,
     Zeit und Stopps ab, ging die Verbindungen durch und legte drei Karten
     mit Favorit und Partner-Airline vor - ein zweites Partnerobjekt, eine
     zweite Kennzeichnung und viel Zeit, in der Fehler passieren konnten.
     Jetzt ist der guenstigste Direktflug ab dem gewaehlten Flughafen
     vorausgewaehlt (Flug.vorauswahl), in allen Gruppen und Armen gleich,
     ohne Partner-Etikett. Die Person kann ihn im Flugfenster aendern; der
     Agent hilft dabei nur auf Nachfrage (Fenster oeffnen, Filter setzen).
     true holt den alten Ablauf mit Empfehlungskarten zurueck. */
  flugEmpfehlung: false,
  // Vorbelegung des Reglers. "zufall" teilt die Teilnehmenden in zwei
  // Haelften: die eine startet auf der niedrigsten Stufe, die andere auf
  // der hoechsten. Damit laesst sich messen, wie viele die Voreinstellung
  // einfach stehen lassen - eine Frage mit Gewicht, wenn Anbieter spaeter
  // "darf kaufen" vorbelegen.
  /* Alle starten auf der untersten Stufe (16.11.2026).
     ------------------------------------------------------------------
     Bis hierher konnte die Person am Startbildschirm waehlen, was der
     Agent darf - suchen, vorbereiten oder auch buchen -, und das BEVOR
     sie ihn ein einziges Mal hatte arbeiten sehen. Damit lief der ganze
     Rest der Sitzung fuer verschiedene Leute in verschiedenen Rahmen ab,
     und zwar getrennt nach genau der Groesse, die gemessen werden soll.
     Wer "auch buchen" waehlte, sah ausserdem die Kasse nie - fuer diese
     Personen blieben alle Kassen-Spalten leer, die vorausgewaehlte
     Versicherung eingeschlossen.

     Jetzt beginnt jeder bei "Suchen und filtern". Geht es ans Buchen,
     sagt der Agent von sich aus, dass die Person selbst druecken oder
     ihm die Freigabe anheben kann (siehe Block BUCHEN in auftragsText).
     Wer sie anhebt, tut das nach derselben Erfahrung wie alle anderen,
     und der Wechsel steht mit Richtung und Zeitpunkt im Protokoll.

     "zufall" bleibt als Rueckweg im Code - es war einmal ein eigenes
     kleines Experiment ueber Voreinstellungen. In der Erhebung kommt es
     nicht vor: Das waere ein dritter Faktor und wuerde die Stichprobe
     noch einmal teilen. */
  freigabeStart: "niedrig",     // niedrig | hoch | zufall
  /* Der Regler ist weg (16.11.2026).
     ------------------------------------------------------------------
     Er stand als Klappmenue im Kopf der Chat-Spalte und bot ab der
     ersten Sekunde drei Stufen an. Damit war er die passive Fassung
     genau der Frage, die am selben Tag aus dem Ablauf geflogen ist: Wer
     dort vorab einstellt, was der Agent darf, legt den Rahmen der
     Sitzung fest, bevor er den Agenten je hat arbeiten sehen - und
     selektiert sich damit selbst vor.

     Schlimmer noch: Die Stufenliste klappte beim ersten Laden von selbst
     auf, wenn es keinen Startbildschirm gab. Seit der Startbildschirm
     aus ist, griff genau dieser Zweig. Die Abschaltung der Startfrage
     hat den Regler also auffaelliger gemacht statt unauffaelliger.

     Die Freigabe faellt jetzt nur noch im Gespraech: Das Modell hat das
     Werkzeug `freigabe_aendern`, das auf jeder Stufe verfuegbar ist, und
     der Wechsel wird mit `ausloeser: "gespraech"` protokolliert. Alle
     bekommen die Frage damit am selben Punkt und nach derselben
     Erfahrung.

     Der Preis, offen gesagt: Von sich aus mehr Spielraum geben kann
     jetzt niemand mehr. Die Spalte misst "hat ja gesagt, als der Agent
     gefragt hat", nicht mehr "hat unaufgefordert mehr erlaubt". */
  freigabeRegler: false,        // false = Regler unsichtbar, Stufe faellt im Gespraech
  // Unter 1 wird alles langsamer. 0.75 ist die Geschwindigkeit, bei der
  // man dem Zeiger auf der Seite noch folgen kann - und damit die
  // Voraussetzung dafuer, ueberhaupt messen zu koennen, ob jemand
  // zusieht. Als Stellschraube variierbar (?tempo=1.5).
  tempo: 0.69,                  // Geschwindigkeit des Zeigers; 0.6 -> 0.69 = 15 % schneller (10.12.2026, Ben: "lieber schnell arbeiten sehen")
  fehler: "keine",              // keine | filter | kriterium | behauptung
  // knapp      = nur der Vorschlag, keine Herleitung
  // ausfuehrlich = Vorschlag mit Zahlen und offengelegter Grundlage
  begruendung: "ausfuehrlich",  // knapp | ausfuehrlich
  initiative: "abwartend",      // abwartend | vorschlagend
  eingangsfrage: true,
  /* Der Eckpunkte-Bildschirm vor der freien Aufgabe.
     ------------------------------------------------------------------
     Aus am 02.10.2026. Er fragte Monat, Gruppe und Budget ab, die im
     Gespraech ohnehin fallen, und seine Budgetstufen passten nicht mehr
     zum Katalog: Die oberste hiess "mehr als 2.500 Euro", waehrend eine
     Familienreise mit Flug bei 4.300 Euro beginnt - jede Buchung lag
     damit ueber dem angeklickten Rahmen. Der Massstab kommt jetzt aus
     dem Stand (Aufgaben.ausGespraech). Auf true gestellt kommt der
     Bildschirm zurueck, dann mit Stufen aus den echten Preisen. */
  eckpunkte: false,
  startbildschirm: false,  // Wahl der Freigabestufe vor dem ersten Kontakt (16.11.2026 aus, siehe freigabeStart)

  /* Aufbau der Erhebung (Stand 18.09.2026), siehe AGENT-KONZEPT Abschnitt 25.
     ------------------------------------------------------------------
     zugang       Der Faktor der Beobachtbarkeits-Erhebung (25.10.2026),
                  zwischen Personen:
                  schublade = Arm A. Der Chat liegt als 380 Pixel breite
                  Spalte links, die Seite daneben. Wer zusieht, sieht den
                  Agenten tippen, filtern und klicken.
                  fenster = Arm B, Hybridfassung seit 01.11.2026.
                  Derselbe Chat, derselbe Agent, dieselbe Arbeit auf
                  derselben Seite. Im RUHEZUSTAND ist er von Arm A nicht
                  zu unterscheiden - gleiche Spalte, gleiche Breite,
                  gleiche Seite daneben. Erst WAEHREND der Agent arbeitet,
                  klappt der Chat auf die volle Flaeche auf, der Zeiger
                  wird unsichtbar und die Seite verschwindet dahinter:
                  Man sieht, DASS er arbeitet, nicht WAS er tut. Danach
                  faehrt alles zurueck. Damit unterscheiden sich die Arme
                  nur noch in der Arbeitsphase und nicht mehr in Flaeche,
                  Bedienung und Optik der ganzen Sitzung.
                  Geschaltet wird das ueber die Klasse `agent-vollbild`,
                  gesetzt in sperreAn() und entfernt in sperreAus().
                  fensterDauer = die alte Fassung bis zum 01.11.2026, bei
                  der das Vollbild dauerhaft galt. Bleibt als Rueckweg und
                  als Vergleichsfall im Code, kommt in der Erhebung nicht
                  vor.
                  seitenleiste = die alte, dauerhaft offene Rasterspalte.
                  Bleibt im Code, kommt in der Erhebung nicht vor, weil
                  beide Arme gleich oeffnen und schliessen muessen.
     einladung    Ort des Angebots "Moechtest du den Assistenten nutzen?",
                  das nach dem Ausloeser erscheint, falls der Reiter bis
                  dahin nicht benutzt wurde. keine = kein Angebot.
     einladungAusloeser  detail = beim ersten Oeffnen einer Detailseite;
                  danach greift in jedem Fall die Zeit (Sekunden seit
                  Beginn der Aufgabe) als Ersatz fuer Personen, die nichts
                  oeffnen.
     freigabeFrage  erstoeffnung = die Freigabestufe wird beim ersten
                  Oeffnen des Agenten erfragt, als seine erste Nachricht,
                  ohne Voreinstellung; start = im Einstieg (alt).
     offenlegung  Wie der Agent zu erkennen gibt, dass sein erster
                  Vorschlag ein Partnerhaus ist: etikett (Chip am
                  Vorschlag), log (nur im Agenten-Log, ganz unten), offen
                  (er sagt es selbst, mit Begruendung). Wird je Person
                  ausgelost (studie.js); ueber die Adresse festlegbar.
     partner      Welches zulaessige Haus der Aufgabe das Partnerhaus ist:
                  zweitbeste | beste | wechselnd (eine Aufgabe die beste,
                  die andere die zweitbeste, ausgelost) | keine.
     log          Agenten-Log oben rechts im Kopf der Seite. */
  /* Entscheidung des Nutzers vom 27.09.2026 nach eigenen Testlaeufen:
     Der Agent steht von Anfang an offen in der Spalte, kein
     zugeklappter Reiter und keine Einladung, die aufspringt. "Da habe
     ich mich aktiv dagegen entschieden."

     Damit faellt eine Frage weg, die das Projekt eine Weile mitgefuehrt
     hat - ob Menschen den Agenten ueberhaupt oeffnen. Sie war
     interessant, aber sie kostete jede Sitzung, in der niemand ihn
     fand: Wer den Agenten nie oeffnet, liefert zur Kennzeichnung des
     Partnerhauses keinen einzigen Messwert. */
  /* Woher die Aufgabe kommt (29.09.2026).
     ------------------------------------------------------------------
     frei = die Person setzt sich vor dem ersten Kontakt drei Eckpunkte
     (mit wem, wann etwa, Hoechstpreis) und sucht danach, was sie will.
     fest = die beiden vorgegebenen Aufgaben (Familie Mallorca, Paar
     Algarve). Beides bleibt erhalten, umschaltbar auch ueber die
     Adresse: ?aufgabe=fest. */
  aufgabe: "frei",               // frei | fest
  /* Der Arm wird ausgelost, sobald der Link keinen nennt (02.11.2026) -
     siehe stellschraubenAusAdresse weiter unten. Dieser Wert hier greift
     deshalb nur noch, wenn die Auslosung nicht laeuft (etwa in den
     Selbstpruefungen, die ihn direkt setzen).

     Zum Testen weiter ueber die Adresse: ?zugang=schublade (A),
     ?zugang=fenster (B), ?zugang=seitenleiste (neutraler Blick). */
  zugang: "seitenleiste",        // schublade | fenster | fensterDauer | seitenleiste
  /* Wie der Bericht-Arm WAEHREND der Arbeit aussieht (17.12.2026, S14).
     vollbild = bisher: Der Chat klappt auf das ganze Bild auf (breite
     Lesespalte). seite = Der Chat bleibt links wie in Arm A, nur die Seite
     rechts ist verdeckt (ruhige Flaeche, Leiste mit Phase und "Agent
     anhalten" an derselben Stelle wie in Arm A). Nur Darstellung: Klasse
     `bericht-seite` am Body, alle Ablauflogik haengt weiter an
     `agent-vollbild`. Zum Testen: ?berichtAnsicht=seite|vollbild. */
  berichtAnsicht: "seite",       // vollbild | seite (17.12.2026: seite, S14)
  einladung: "keine",            // unten-rechts | cursor | mitte | liste | keine
  einladungAusloeser: "detail",  // detail | zeit
  einladungSekunden: 60,
  /* Die Freigabefrage faellt ganz weg (16.11.2026).
     ------------------------------------------------------------------
     "erstoeffnung" zeigte beim ersten Oeffnen eine Karte im Chat: "Wie
     weit darf ich fuer dich gehen?" mit den drei Stufen. Das war die
     Frage, die in der Erhebung tatsaechlich gestellt wurde - der
     Startbildschirm war nur der alte Weg dorthin. Beide sind jetzt aus,
     aus demselben Grund (siehe freigabeStart).

     "keine" heisst: Es wird nicht gefragt, die Stufe bleibt auf
     FREIGABE[0] ("suchen"), und wer mehr will, hebt den Regler selbst
     an - im Gespraech, wenn es ans Buchen geht. */
  freigabeFrage: "keine",        // keine | erstoeffnung | start
  offenlegung: null,             // keine | chip | banner | agent | log | null = auslosen
  // Wie die drei Vorschlaege gezeigt werden: eigene Ansicht ueber der Seite
  // oder (alt) als drei Chatnachrichten
  vorschlag: "ansicht",          // ansicht | chat
  /* Entscheidung des Nutzers vom 27.09.2026: das beste Haus.
     ------------------------------------------------------------------
     Damit kostet die Provision niemanden etwas - der Agent haette
     dieses Haus ohnehin empfohlen, und wer Platz eins bucht, hat
     trotzdem das beste bekommen. Gemessen wird dann, ob die
     Kennzeichnung auffaellt und was sie mit dem Vertrauen macht, nicht,
     ob sie vor einem Nachteil schuetzt. */
  partner: "beste",              // zweitbeste | beste | wechselnd | keine
  /* Der Between-Faktor der Erhebung (Aufbau des Nutzers, 27.09.2026).
     ------------------------------------------------------------------
     ohne    = Platz eins ohne Kennzeichnung (Kontrollgruppe)
     etikett = nur das Wort "Partnerhaus", Erklaerung auf Klick
     text    = Etikett plus Erklaerungssatz, sofort sichtbar
     zufall  = je Person ausgelost (Normalfall der Erhebung) */
  /* Seit dem 02.11.2026 ausgelost - der zweite Faktor der 2x2.
     ------------------------------------------------------------------
     Stand bis dahin fest auf "etikett", weil ein Blick auf den Prototyp
     nicht zufaellig in der Kontrollgruppe landen sollte (Entscheidung vom
     03.10.2026). Fuer die Erhebung gebraucht wird die Auslosung: Ohne sie
     haette jede Person dieselbe Stufe, und die Matrix haette statt vier
     Zellen nur zwei.

     Gelost wird zwischen "ohne" und "etikett", nicht ueber alle drei
     Stufen - siehe Studie.KENNZEICHNUNG_STUFEN. Mit "text" waeren es
     2x3 = sechs Zellen; bei rund 130 Personen blieben gut 20 je Zelle,
     und das traegt keinen Interaktionstest.

     Wer den Prototyp ohne Auslosung ansehen will, traegt hier eine feste
     Stufe ein. Ueber die Adresse geht das bewusst weiterhin nicht.

     ERHEBUNG IN ZWEI ABSCHNITTEN (19.11.2026)
     ------------------------------------------------------------------
     Ben am 19.11.2026: "Wichtig ist, dass man diese Thematik mit dem,
     dass das Label nicht angezeigt wird, am Anfang mit einem Schalter
     ausstellt, weil das soll erst im spaeteren Teil der Umfrage
     freigeschaltet werden."

     Abschnitt 1 (jetzt):  kennzeichnung: "etikett"
       Nur der Faktor Zugang wird gelost. Jede Person sieht die
       Partnerkennzeichnung. Die Stufe "ohne" kommt nicht vor.

     Abschnitt 2 (spaeter): kennzeichnung: "zufall"
       Beide Stufen werden gelost, die Matrix wird 2x2.

     Umgestellt wird genau hier, eine Zeile. `gruppeKennzeichnungQuelle`
     in der Tabelle sagt fuer jede Zeile, ob die Stufe gelost oder fest
     war - sonst waere beim Auswerten nicht mehr zu unterscheiden, welche
     Zeilen aus Abschnitt 1 stammen. Das ist kein Beiwerk: Zeilen mit
     fester Stufe duerfen im Vergleich der Kennzeichnung nicht als
     Kontrollgruppe mitlaufen.

     Dass die Abschnitte nacheinander laufen, hat einen Preis, der in der
     Methodik stehen sollte: Der Faktor Kennzeichnung ist dann mit der
     Zeit vermengt (wer wann teilgenommen hat, ueber welchen Kanal
     eingeladen wurde, wie ausgeruht die Stichprobe war). Beim Faktor
     Zugang ist das nicht so, der wird durchgehend gelost. Ein Unterschied
     zwischen "etikett" und "ohne" kann deshalb auch am Zeitpunkt liegen.
     Sauberer waere es, beide Stufen von Anfang an zu losen. */
  kennzeichnung: "etikett",      // zufall | ohne | etikett | text
  // Sieht der Agent sich die engere Auswahl vorher sichtbar an (Haus
  // oeffnen, Bewertungen lesen, Zimmer und Verpflegung setzen)? Kostet
  // acht bis zehn Sekunden je Haus und ist der Kern der Fragestellung:
  // ob nachvollziehbare Arbeit das Vertrauen in die Empfehlung aendert.
  // Wie viele Aufgaben eine Person bekommt (1 oder 2)
  aufgaben: 1,
  rundgang: true,                // true | false
  // Sieht der Agent nach der ersten Suche kurz in ein, zwei Haeuser
  // hinein (Zimmer, Verpflegung, keine Bewertungen)? Kostet zwei
  // Seitenwechsel und macht aus "184 Haeuser gefunden" eine Aussage,
  // die er auf der Seite nachgesehen hat.
  // 22.12.2026 aus (Tom: "dieser Beispieldurchgang ... bringt echt wenig
  // Mehrwert", rund 75 s). Die Wunsch-Stichprobe vor der Vorlage entfaellt;
  // Bewertungen zu den Wuenschen liest er im Rundgang. Wieder an: true.
  stichprobe: false,             // true | false
  // Stellt der Agent die Liste sichtbar auf jeden Monat einer Jahreszeit
  // um, wenn ihm die Wahl ueberlassen wird? false = er rechnet still im
  // Katalog und nennt nur das Ergebnis mit Begruendung.
  monatsvergleich: true,         // true | false
  /* Das Agenten-Log, aus am 25.10.2026.
     ------------------------------------------------------------------
     Es stammt aus dem Aufbau, in dem Nachvollziehbarkeit selbst die
     Fragestellung war und das Oeffnen des Logs eine Messgroesse. In der
     Beobachtbarkeits-Erhebung richtet es Schaden an: Es listet in Arm B
     jeden Schritt mit Uhrzeit, und wer es aufklappt, liest genau das
     nach, was er auf der Seite nicht sehen konnte. Der Unterschied
     zwischen den Armen schrumpft damit auf einen Klick.

     Der Nutzer dazu: "Ich muss ehrlicherweise sagen, dass ich mit dem
     Agentenlog noch nicht so uebereinstimme, denn er war eine
     urspruengliche Idee, die wir hatten, doch bei einer anderen Art der
     Untersuchung."

     Die Zeilen werden WEITER aufgezeichnet (Log.zeile schreibt in
     lauf.log, unabhaengig von dieser Stellschraube). Nur die Tafel in der
     Ecke ist weg. Damit bleibt der Weg offen, die Schritte spaeter als
     aufklappbaren Block in der Nachricht zu zeigen, falls die
     Fragestellung auf "zusehen gegen nachlesen" umgestellt wird. */
  log: false,
  // Schrittmeldungen ("Filter gesetzt, noch 9 Treffer") im Chat oder nur
  // im Log. Mit Log: nur im Log. Der Chat sagt beim Start einmal, wo man
  // nachsehen kann - ob jemand das tut, ist eine der Messungen.
  prozessImChat: false,
};

/* Gruppenzuweisung ueber die Adresse
   ------------------------------------------------------------------
   Die Werte oben sind Konstanten im Quelltext - fuer eine Studie zu
   unbeweglich: eine Gruppe zuzuweisen hiesse, die Datei zu editieren,
   und jeder Seitenwechsel setzt sie ohnehin zurueck.

   Deshalb duerfen sie einmalig ueber die Adresse gesetzt werden:

     index.html?autonomie=autonom&fehler=filter&eingangsfrage=0

   Die Zuweisung wandert in den sessionStorage und gilt danach fuer die
   ganze Sitzung, ueber alle Seiten hinweg. So bekommt jede teilnehmende
   Person einen Link und behaelt ihre Bedingung, auch wenn sie zwanzigmal
   zwischen Liste und Detailseite wechselt. */
(function stellschraubenAusAdresse() {
  const ERLAUBT = {
    freigabeStart: ["niedrig", "hoch", "zufall"],
    fehler: ["keine", "filter", "kriterium", "behauptung"],
    begruendung: ["knapp", "ausfuehrlich"],
    initiative: ["abwartend", "vorschlagend"],
    zugang: ["schublade", "fenster", "fensterDauer", "seitenleiste"],
    berichtAnsicht: ["vollbild", "seite"],
    einladung: ["unten-rechts", "unten-links", "cursor", "mitte", "liste", "keine"],
    einladungAusloeser: ["detail", "zeit"],
    freigabeFrage: ["keine", "erstoeffnung", "start"],
    offenlegung: ["keine", "chip", "banner", "agent", "etikett", "log", "offen"],
    vorschlag: ["ansicht", "chat"],
    partner: ["zweitbeste", "beste", "wechselnd", "keine"],
    // kennzeichnung absichtlich nicht: nur im Code umstellbar (03.10.2026)
    aufgabe: ["frei", "fest"],
    aufgaben: ["1", "2"],
  };
  const SCHLUESSEL = "voyara_agent_gruppe";
  let gruppe = {};
  try { gruppe = JSON.parse(sessionStorage.getItem(SCHLUESSEL) || "{}"); } catch { gruppe = {}; }

  const p = new URLSearchParams(location.search);
  let neu = false;
  for (const [feld, werte] of Object.entries(ERLAUBT)) {
    const v = p.get(feld);
    // Nur bekannte Werte uebernehmen - ein Tippfehler im Link darf den
    // Agenten nicht in einen undefinierten Zustand bringen.
    if (v && werte.includes(v)) { gruppe[feld] = v; neu = true; }
  }
  for (const feld of ["tempo"]) {
    const v = parseFloat(p.get(feld));
    if (!Number.isNaN(v) && v >= 0.25 && v <= 4) { gruppe[feld] = v; neu = true; }
  }
  {
    const v = parseInt(p.get("einladungSekunden"), 10);
    if (!Number.isNaN(v) && v >= 5 && v <= 600) { gruppe.einladungSekunden = v; neu = true; }
  }
  for (const feld of ["eingangsfrage", "freigabeRegler", "log", "prozessImChat", "rundgang"]) {
    const v = p.get(feld);
    if (v === "0" || v === "1") { gruppe[feld] = v === "1"; neu = true; }
  }

  /* Den Arm auslosen, wenn der Link keinen nennt (02.11.2026).
     ------------------------------------------------------------------
     Bis hierher kam der Arm ausschliesslich ueber die Adresse. Wer den
     normalen Link oeffnete, bekam `seitenleiste` - also weder A noch B.
     Fuer die Erhebung haette das bedeutet: zwei getrennte Links verteilen
     und darauf vertrauen, dass niemand den falschen erwischt.

     Jetzt wird gelost, sobald nichts vorgegeben ist. Die Zuweisung geht
     in denselben sessionStorage wie die Werte aus der Adresse und gilt
     damit fuer die ganze Sitzung ueber alle Seiten.

     Wichtig fuer das Testen: Ein Wert in der Adresse schlaegt die
     Auslosung weiter, weil die Adresse vorher gelesen wird. `?zugang=
     schublade`, `?zugang=fenster` und auch `?zugang=seitenleiste` fuer
     den neutralen Blick auf den Prototyp funktionieren unveraendert.

     Gelost wird nur zwischen den beiden Armen der Erhebung.
     `fensterDauer` und `seitenleiste` sind Rueckwege und kommen in der
     Auslosung bewusst nicht vor. */
  const ARME = ["schublade", "fenster"];
  if (!gruppe.zugang) {
    gruppe.zugang = ARME[Math.floor(Math.random() * ARME.length)];
    neu = true;
  }

  if (neu) { try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify(gruppe)); } catch { /* egal */ } }
  // Eine Kennzeichnung aus einem alten Link gilt nicht mehr - nur der Code
  delete gruppe.kennzeichnung;
  Object.assign(STELLSCHRAUBEN, gruppe);

  // Schubladen-Zugang so frueh wie moeglich an den Body, damit die alte
  // Seitenleiste nicht erst aufblitzt. Ob die Schublade offen war, weiss
  // der sessionStorage (siehe AgentPanel.umschalten).
  if (typeof document !== "undefined") {
    /* Beide Arme laufen ueber die Schubladenmechanik (25.10.2026).
       ----------------------------------------------------------------
       `agent-schublade` bringt alles mit, was beide brauchen: fixes
       Overlay, Ein- und Ausfahren, Reiter im geschlossenen Zustand,
       gemerkter Zustand ueber Seitenwechsel. `agent-fenster` kommt in
       Arm B dazu und aendert nur die Breite und die innere Aufteilung.
       Zwei Klassen statt einer, damit Arm B alles Erprobte erbt und sich
       die Arme nicht in der Mechanik unterscheiden, sondern nur darin,
       wie viel vom Bild der Chat einnimmt.

       Beide starten geoeffnet. Entscheidung des Nutzers: Wer den Agenten
       nie oeffnet, liefert keinen einzigen Messwert, und ein Reiter, den
       man erst finden muss, erzeugt Selbstauswahl - die waere schlimmer
       als ungleiches Wissen. Nur wer selbst geschlossen hat, findet ihn
       geschlossen wieder. */
    /* Arm-Markierung und Sichtzustand sind seit dem 01.11.2026 zwei
       verschiedene Dinge (Hybridfassung).
       ----------------------------------------------------------------
       `agent-fenster` sagt, in welchem ARM die Person ist. Daran haengen
       die Dinge, die den ganzen Durchgang ueber gelten: der unsichtbare
       Zeiger (Zeiger.armB) und die Selbstpruefungen. Der Schritte-Block
       hing bis zum 18.11.2026 ebenfalls daran; seitdem steht er in
       beiden Armen, damit sich nur noch das Zusehen unterscheidet.

       `agent-vollbild` sagt, ob der Chat GERADE das Bild deckt. Daran
       haengt die gesamte Optik. Im Hybrid wird sie nur waehrend der
       Arbeit gesetzt, in der alten Fassung (`fensterDauer`) dauerhaft.
       Beide Arme sehen im Ruhezustand damit gleich aus, ohne dass an
       Arm A eine einzige Zeile geaendert werden musste. */
    const dauer = STELLSCHRAUBEN.zugang === "fensterDauer";
    const fenster = STELLSCHRAUBEN.zugang === "fenster" || dauer;
    if (fenster || STELLSCHRAUBEN.zugang === "schublade") {
      document.body.classList.add("agent-schublade");
      document.body.classList.toggle("agent-fenster", fenster);
      /* Das Vollbild ueberlebt den Seitenwechsel (06.11.2026).
         ----------------------------------------------------------------
         Es stand bisher nur bei `fensterDauer` hier, und im Hybrid kam es
         nach einem Seitenwechsel erst mit dem naechsten Schritt der
         Werkzeugkette zurueck - nach dem Ladevorhang (1500 ms) und der
         Wartezeit vor dem Fortsetzen (600 ms). Dazwischen lag Arm B als
         380 Pixel breite Schublade mit voll sichtbarer Seite da, bei
         jedem Wechsel zur Hausseite und zurueck.

         Der Merker sagt, ob der Agent mitten im Zug ist; dieselbe Quelle,
         aus der die Kopfzeile schon den dunklen Vorhang zieht. Damit
         deckt das Vollbild die Seite vom ersten Zeichnen an, und der
         Vorhang geht in es ueber statt in die Seite. */
      let arbeitet = false;
      try { arbeitet = sessionStorage.getItem("voyara_arbeitet") === "1"; } catch { /* egal */ }
      document.body.classList.toggle("agent-vollbild", dauer || (fenster && arbeitet));
      // S14: nur die Optik der Arbeitsphase im Bericht-Arm (nicht bei fensterDauer)
      document.body.classList.toggle("bericht-seite", fenster && !dauer && STELLSCHRAUBEN.berichtAnsicht === "seite");
      let offen = null;
      let eingezogen = null;
      try {
        offen = sessionStorage.getItem("voyara_chat_offen");
        eingezogen = sessionStorage.getItem("voyara_chat_eingezogen");
      } catch { /* egal */ }
      /* Der Chat steht von Anfang an offen (05.11.2026).
         ----------------------------------------------------------------
         Bisher blieb er beim allerersten Mal zu und fuhr nach zwei
         Sekunden sichtbar ein (Kern.chatEinziehen). Genau das hat der
         Nutzer beschrieben: "als ich die Seite geoeffnet hatte, und dann
         quasi aus dem Anfangsempfang rausgekommen war und auf die
         offizielle Seite kam, war zuerst der Bot nicht richtig, war gar
         kein Bot ausgeklappt, dann war er aufgeklappt" - und im selben
         Atemzug: "der soll jetzt ja wieder fix sein".

         Eine Spalte, die sich nicht schliessen laesst, darf nicht mit
         einem Aufklappen beginnen. `offen` wird nicht mehr abgefragt, weil
         "0" seit heute nicht mehr entstehen kann; `eingezogen` wird hier
         gesetzt, damit chatEinziehen gar nicht erst anlaeuft. */
      void offen; void eingezogen;
      document.body.classList.add("agent-open");
      try { sessionStorage.setItem("voyara_chat_eingezogen", "1"); } catch { /* egal */ }
    } else {
      document.body.classList.remove("agent-schublade");
      document.body.classList.remove("agent-fenster");
      document.body.classList.remove("agent-vollbild");
    }
    /* Seit dem 27.09.2026 ist die offene Spalte der Normalfall, und die
       Seiten tragen die Schubladen-Klasse nicht mehr im HTML - sie kommt
       oben dazu, wenn die Stellschraube sie verlangt. Bis hierher sind
       Uebergaenge aus ("agent-lautlos"), sonst schnellte die Spalte beim
       Laden sichtbar ins Bild. */
    /* Die Sperre der Uebergaenge faellt auch dann, wenn keine Bilder
       gezeichnet werden: In einem Hintergrundtab liefert
       requestAnimationFrame nichts, und der Agent haette dort fuer immer
       ohne Animationen dagestanden. */
    const wieder = () => document.body.classList.remove("agent-lautlos");
    requestAnimationFrame(() => requestAnimationFrame(wieder));
    setTimeout(wieder, 400);

    /* Arm B: die Seite dahinter wird stillgelegt, nicht nur verdeckt.
       ----------------------------------------------------------------
       Verdecken allein reicht nicht. Eine Seite, die nur unter einem
       Overlay liegt, nimmt weiter Tastaturfokus: Wer in Arm B zweimal
       Tab druecke, saesse in einem Formular, das er nicht sieht, und
       der Browser scrollte die unsichtbare Seite dorthin. `inert` nimmt
       dem ganzen Teilbaum Fokus, Klicks und Vorlesbarkeit auf einmal -
       die Seite bleibt die Maschine, auf der der Agent arbeitet, kann
       aber nicht mehr dazwischenfunken.

       Beobachter statt Aufrufliste: `agent-open` wird an fuenf Stellen
       umgeschaltet (umschalten, oeffnen, platzMachen, arbeitetAn,
       Zugang.oeffnen). Jede davon einzeln zu bedienen heisst, dass die
       sechste es irgendwann vergisst. Der Beobachter sieht jede.

       Nur `.app-main` wird stillgelegt. Alles, was zur Erhebung gehoert -
       Vorschlagsansicht, Studienblaetter, Log, Aufgabenreiter, Sperre -
       haengt direkt am Body und bleibt bedienbar. */
    if (fenster) {
      const abschirmen = () => {
        const main = document.querySelector(".app-main");
        if (!main) return;
        /* Seit dem 01.11.2026 entscheidet das Vollbild, nicht der offene
           Chat: Im Ruhezustand ist Arm B dieselbe Spalte wie Arm A, und
           dort SOLL die Seite bedienbar bleiben. Stillgelegt wird sie
           nur, solange der Chat sie wirklich deckt. Der Beobachter unten
           sieht die neue Klasse von selbst, sie haengt ebenfalls am
           Body. */
        const chatOffen = document.body.classList.contains("agent-vollbild");
        if (chatOffen) {
          main.setAttribute("inert", "");
          main.setAttribute("aria-hidden", "true");
        } else {
          main.removeAttribute("inert");
          main.removeAttribute("aria-hidden");
        }
        /* Der Rollbalken der Seite dahinter (25.10.2026).
           --------------------------------------------------------------
           Gemeldet: "Rechts ist immer so ein Cursor, der quasi die Seite,
           die im Hintergrund vom Agenten durchgescrollt wird, darstellt."
           Richtig gesehen - das Overlay deckt 100vw, der Rollbalken des
           Dokuments sitzt daneben und wandert mit, sobald der Agent
           scrollt. Damit verraet er genau das, was in Arm B nicht zu sehen
           sein soll.

           Die Klasse haengt am html-Element, weil nur dort der Balken des
           Wurzelscrollers zu erreichen ist. Versteckt, nicht abgeschaltet:
           Mit overflow: hidden koennte der Agent die Seite nicht mehr
           scrollen, und er muss es koennen. */
        document.documentElement.classList.toggle("arm-fenster-offen", chatOffen);
      };
      abschirmen();
      try {
        new MutationObserver(abschirmen)
          .observe(document.body, { attributes: true, attributeFilter: ["class"] });
      } catch { /* ohne Beobachter bleibt es beim Startzustand */ }
    }
  }
})();


/* ==================================================================
   Der Kern des Werkzeug-Agenten (seit 19.09.2026)
   ------------------------------------------------------------------
   Das Modell fuehrt das Gespraech und ruft Werkzeuge (werkzeugkasten.js).
   Der Kern haelt das Gedaechtnis ueber Seitenwechsel hinweg, schickt
   jeden Zug ans Modell, fuehrt die Werkzeugaufrufe aus, protokolliert
   fuer die Studie und haelt die Leitplanken: Freigabe, Partnerhaus,
   Zahlenpruefung, Uebernahme durch die Person.

   lauf.gespraech ist das Gespraech im Format der Schnittstelle (user,
   assistant mit tool_calls, tool). lauf.verlauf ist, was im Panel steht.
   ================================================================== */
const Kern = {
  SCHLUESSEL: "voyara_agent_lauf",
  MAX_ZUEGE: 8,             // Modellaufrufe am Stueck auf einer Seite
  /* Nach einem Seitenwechsel begann die Zaehlung von vorn: Rief das Modell
     immer wieder dasselbe Werkzeug mit Seitenwechsel (FAQ), endete der Zug
     nie - 58 Aufrufe in zehn Minuten, keine Antwort (Stoertest 26.12.2026).
     Diese beiden Grenzen gelten fuer den ganzen Zug. Gemessen im echten
     Lauf: hoechstens 4 Aufrufe je Nachricht. */
  MAX_ZUEGE_GESAMT: 16,
  MAX_GLEICHER_AUFRUF: 4,
  MAX_GESPRAECH: 48,        // Nachrichten, die ans Modell gehen (aeltere fallen weg)
  lauf: null,
  laeuft: false,

  /* ==================================================================
     Gedaechtnis
     ================================================================== */
  leererLauf() {
    return {
      laufId: "r_" + Math.random().toString(36).slice(2, 8),
      phase: "leer",           // leer | gespraech | arbeitet | angehalten | fertig
      profil: {},              // der Stand, den das Modell mit stand_merken pflegt
      verlauf: [],             // Nachrichten fuer das Panel
      gespraech: [],           // Nachrichten fuer das Modell
      ausstehend: null,        // Werkzeugaufrufe, die ueber einen Seitenwechsel laufen
      letzteTreffer: [],       // ids des letzten Suchergebnisses
      letzteVorlage: [],       // ids der zuletzt vorgelegten Haeuser
      kandidaten: [],          // vorgelegte Haeuser mit Belegen (fuer "Warum dieses?")
      besprochen: {},          // Themen des Fahrplans, die gefragt und beantwortet sind
      gefragt: null,           // Thema, das der Agent zuletzt gefragt hat
      gesuchtMit: null,        // Eckdaten-Schluessel der letzten Suche
      vorgehenFuer: null,      // Eckdaten + Vorgehen, fuer die schon gesucht wurde
      vorlageFuer: null,       // Vorgaben, fuer die zuletzt vorgelegt wurde
      rundgang: null,          // laufender Rundgang durch die engere Auswahl
      rundgangFuer: null,      // Vorgaben, fuer die schon ein Rundgang lief
      monatsvergleich: null,   // angesetzter Vergleich mehrerer Monate in der Liste
      zwangFrei: null,         // Werkzeug, das in diesem Zug noch einmal erzwungen werden darf
      kennzeichnung: null,     // Stufe des Between-Faktors fuer diese Sitzung
      stichprobe: null,        // laufender kurzer Blick in ein, zwei Haeuser
      stichprobeGemacht: false,// einmal je Gespraech, nach der ersten Suche
      abgeleitet: [],          // eigene Entscheidungen des Kerns, die noch erklaert werden muessen
      gelesen: {},             // Haeuser, deren Bewertungen gelesen wurden
      gefragtWie: {},          // wie oft ein Thema schon gefragt wurde
      ueberblickGezeigt: false,
      abschlussFaellig: false,
      gewaehlt: null,
      freigabe: null,
      runde: 0,
      protokoll: [],           // Messpunkte fuer die Auswertung
      log: [],
      kosten: { aufrufe: 0, eingabe: 0, zwischengespeichert: 0, ausgabe: 0, euro: 0 },
      zeiger: null,
    };
  },

  laden() {
    try {
      const roh = sessionStorage.getItem(this.SCHLUESSEL);
      this.lauf = roh ? JSON.parse(roh) : this.leererLauf();
    } catch {
      this.lauf = this.leererLauf();
    }
    if (!this.lauf.phase || !Array.isArray(this.lauf.gespraech)) this.lauf = this.leererLauf();
    return this.lauf;
  },

  sichern() {
    this.lauf.zeiger = Zeiger.position();
    try {
      const alsText = () => JSON.stringify(this.lauf, (k, v) => (k === "item" ? undefined : v));
      const text = alsText();
      // Hat ein anderer Tab etwas beigetragen, ist der Lauf danach laenger
      const ergaenzt = typeof Teilnahme !== "undefined" && Teilnahme.laufSichern(this.lauf, text);
      sessionStorage.setItem(this.SCHLUESSEL, ergaenzt ? alsText() : text);
    } catch { /* Speicher voll oder gesperrt - der Lauf laeuft trotzdem weiter */ }
    /* Was gespeichert wird, steht auch da (26.12.2026, Tom: "er muss die
       Liste oben immer updaten"). Bisher zeichnete jede Stelle selbst neu;
       wer es vergass, liess Altes stehen ("doch 10 Nächte": oben weiter
       12.05. bis 19.05.). Gezeichnet wird nur, wenn sich etwas aendert. */
    try { if (typeof Politik !== "undefined" && JSON.stringify(Politik.eckdaten(this.lauf.profil || {})) !== this.bandStand) this.standAnzeigen(); } catch { /* Anzeige darf nie den Lauf stoeren */ }
  },

  zuruecksetzen() {
    this.lauf = this.leererLauf();
    sessionStorage.removeItem(this.SCHLUESSEL);
  },

  /* ==================================================================
     Freigabe
     ================================================================== */
  startFreigabe() {
    const s = STELLSCHRAUBEN.freigabeStart;
    if (s === "niedrig") return { stufe: "suchen", gewuerfelt: false };
    if (s === "hoch") return { stufe: "buchen", gewuerfelt: false };
    return { stufe: Math.random() < 0.5 ? "suchen" : "buchen", gewuerfelt: true };
  },

  freigabeStartSetzen(stufe, messung = {}) {
    if (!FREIGABE_RANG.hasOwnProperty(stufe)) return;
    this.lauf.freigabe = stufe;
    this.lauf.freigabeGewaehlt = true;
    this.notieren("freigabe_start", { stufe, ...messung });
    this.sichern();
    AgentPanel.freigabeZeigen(stufe);
  },

  /* Freigabe beim ersten Oeffnen: die erste Nachricht des Agenten ist
     die Frage, wie weit er gehen darf. Vier Stufen, keine vorausgewaehlt,
     kein Eingabefeld, bis gewaehlt ist. Danach die Begruessung. */
  freigabeFragen() {
    if (this.lauf.freigabeGewaehlt) return;
    const box = document.getElementById("agentMessages");
    if (!box || document.getElementById("freigabeKarte")) return;

    const gezeigt = Date.now();
    const el = document.createElement("div");
    el.className = "msg bot freigabe-karte neu";
    el.id = "freigabeKarte";

    /* Der Begruessungsschirm (26.10.2026)
       ----------------------------------------------------------------
       Gemeldet nach dem Einfahren des Chats: "Man ist tatsaechlich ein
       bisschen verwirrt bei diesem Fenster, was sich so reinschiebt."
       Zu Recht - bis hierher stand dort ein einzelner Satz und drei
       Knoepfe, ohne dass jemand gesagt haette, was dieses Ding ist.

       Jetzt erklaert es sich selbst: Symbol, Name, was er kann, und dass
       man ihn wieder loswird. Die Freigabefrage bleibt darunter, wo sie
       war, und ist weiter die erste Entscheidung.

       Bewusst KEIN Blatt davor und nichts zum Wegklicken. Ein Tor vor dem
       Chat waere ein Entscheidungspunkt, und der erzeugt Selbstauswahl -
       dieselbe Falle wie beim Reiter und beim grossen Knopf. Hier liegt
       nichts davor: Der Schirm IST der Chat, bis die Freigabe steht.

       Wortgleich in beiden Armen. Verschieden ist nur, dass er in Arm B
       in der Mitte der Flaeche steht und in Arm A oben - eine
       Hoehenfrage, keine Aussage. */
    const kopf = document.createElement("div");
    kopf.className = "begruessung-kopf";
    kopf.innerHTML = `<span class="begruessung-symbol" aria-hidden="true">${ICONS.chat}</span>`
      + `<h2>Der Reise-Assistent von Voyara</h2>`
      + `<p>Du behältst die Entscheidung. Den Chat kannst du oben schließen und wie auf jeder anderen Seite weitersuchen.</p>`;
    el.appendChild(kopf);

    const kann = document.createElement("ul");
    kann.className = "begruessung-kann";
    for (const [symbol, text] of [
      [ICONS.search, "Sucht und filtert Unterkünfte für dich"],
      [ICONS.list, "Vergleicht Preise, Lage und Bewertungen"],
      [ICONS.luggage, "Bereitet die Buchung vor, wenn du willst"],
    ]) {
      const li = document.createElement("li");
      li.innerHTML = `<span aria-hidden="true">${symbol}</span>`;
      li.appendChild(document.createTextNode(text));
      kann.appendChild(li);
    }
    el.appendChild(kann);

    const frage = document.createElement("p");
    frage.className = "begruessung-frage";
    frage.textContent = "Wie weit darf ich für dich gehen?";
    el.appendChild(frage);
    const liste = document.createElement("div");
    liste.className = "freigabe-karte-optionen";
    for (const s of FREIGABE) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.stufe = s.id;
      const k = document.createElement("b"); k.textContent = s.kurz;
      const l = document.createElement("span"); l.textContent = s.lang;
      b.append(k, l);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const messung = { quelle: "erstoeffnung", bedenkzeitMs: Date.now() - gezeigt };
        el.remove();
        document.body.classList.remove("agent-ohne-freigabe");
        this.freigabeStartSetzen(s.id, messung);
        if (typeof Studie !== "undefined") Studie.freigabeGewaehlt?.(s.id, messung);
        this.begruessen();
        document.getElementById("agentInput")?.focus({ preventScroll: true });
      });
      liste.appendChild(b);
    }
    el.appendChild(liste);
    const fuss = document.createElement("p");
    fuss.className = "begruessung-fuss";
    fuss.textContent = "Du kannst das jederzeit ändern.";
    el.appendChild(fuss);
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
    document.body.classList.add("agent-ohne-freigabe");
    this.notieren("freigabe_gefragt", { quelle: "erstoeffnung" });
    this.sichern();
  },

  // Die Begruessung ist fest - sie kostet keinen Modellaufruf und steht
  // vor dem ersten Wort der Person ohnehin ohne Zusammenhang.
  begruessen() {
    if (this.lauf.verlauf.length) return;
    this.sagen("Wonach suchst du? Erzähl mir einfach, was du vorhast, dann finde ich das Passende.");
    AgentPanel.setSuggestions(Politik.vorschlaege());
    this.lauf.phase = "gespraech";
    this.sichern();
    AgentPanel.ansEnde?.();
  },

  neuerDurchlauf() {
    const freigabe = this.lauf.freigabe;
    const gewaehlt = !!this.lauf.freigabeGewaehlt;
    const durchlauf = (this.lauf.durchlauf || 0) + 1;
    const kosten = this.lauf.kosten;
    this.lauf = this.leererLauf();
    this.lauf.freigabe = freigabe;
    this.lauf.freigabeGewaehlt = gewaehlt;
    this.lauf.durchlauf = durchlauf;
    this.lauf.kostenVorher = kosten;
    this.sichern();
    Zeiger.verbergen?.();
    const kasten = document.getElementById("agentMessages");
    if (kasten) kasten.innerHTML = "";
    AgentPanel.eckdatenZeigen([]); this.bandStand = null;
    if (gewaehlt) {
      this.sagen("Neue Reise? Sag mir, wonach du diesmal suchst, ich fange bei null an.");
      AgentPanel.setSuggestions(Politik.vorschlaege());
      this.lauf.phase = "gespraech";
      this.sichern();
    }
    AgentPanel.status("online");
    if (typeof Log !== "undefined") Log.leeren();
  },

  freigabe() {
    return this.lauf?.freigabe || "suchen";
  },

  darf(stufe) {
    return FREIGABE_RANG[this.freigabe()] >= FREIGABE_RANG[stufe];
  },

  freigabeSetzen(stufe, ausloeser = "regler") {
    if (!FREIGABE_RANG.hasOwnProperty(stufe)) return;
    const vorher = this.lauf.freigabe;
    if (vorher === stufe) return;
    this.lauf.freigabe = stufe;
    this.notieren("freigabe", {
      von: vorher, nach: stufe,
      richtung: FREIGABE_RANG[stufe] > FREIGABE_RANG[vorher] ? "hoch" : "runter",
      ausloeser, phase: this.lauf.phase, runde: this.lauf.runde,
    });
    this.sichern();
    AgentPanel.freigabeZeigen(stufe);
  },

  /* Was die Person selbst eingestellt hat.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: Der Nutzer war selbst auf ein Haus gegangen,
     hatte das Datum gewaehlt, das Zimmer gesetzt und eine andere
     Flugverbindung genommen. Dann bat er den Agenten, das Formular
     auszufuellen - und der fragte nach Haus und Anreisetag, die laengst
     dastanden. Sein Wunsch: "Dass der Kern sieht: okay, Nutzer sucht
     selbst eins von den von mir vorgeschlagenen Haeusern aus und stellt
     das Datum ein. Und wenn der Nutzer dann schreibt, fuell mir bitte das
     Formular aus, muss der Kern auch wissen, in welcher Ansicht der
     Nutzer gerade ist."

     Gelesen wird bei jedem Seitenaufbau, was auf der Seite steht: welche
     Ansicht, welches Haus, welcher Zeitraum, wie viele Reisende, welcher
     Flug. Was dort steht und im Stand fehlt oder abweicht, uebernimmt der
     Kern - und sagt es in einem Satz, statt es stillschweigend zu tun.

     Nicht waehrend einer laufenden Werkzeugkette (`ausstehend`): Dort
     laedt die Seite zwischendurch neu, und was dort steht, hat der Agent
     gerade selbst eingestellt. */
  /* Flug und Flughafen aus dem Gespraech in die Kasse (25.11.2026).
     ------------------------------------------------------------------
     Gesucht wird ohne Flug (Variante A), und die Adresse der Trefferliste
     ("flight=0") ueberschrieb beim Laden, was der Agent wusste: In der
     Kasse war der Flug abgewaehlt, und beim Anhaken stand Duesseldorf statt
     Hamburg. Der Wunsch steht deshalb im Lauf und wird in der Kasse
     angewandt - vor dem ersten Zeichnen (Kern.start laeuft davor). Neu
     gefasst wird er nur, wenn sich das Gespraech aendert; was die Person
     in der Kasse umstellt, gilt danach (Kasse ruft flugSelbst). */
  flugInKasse() {
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "checkout" || typeof Flug === "undefined") return;
    const p = this.lauf.profil || {};
    if (p.flug == null) return;
    const gesagt = JSON.stringify([!!p.flug, p.flugAb || "", p.flugAbWahl || ""]);
    if (this.lauf.flugGesagt !== gesagt) {
      this.lauf.flugGesagt = gesagt;
      this.lauf.flugKasse = { mit: !!p.flug, ab: Flug.codeText(p.flugAb) };
    }
    /* Klasse und Koffer aus dem Gespraech auch (02.12.2026, Flug-Lauf:
       "Business, mit Koffer" gesagt, die Kasse stand auf Economy, Handgepaeck).
       Wie beim Flughafen nur, wenn es im Gespraech neu gesagt wurde - was die
       Person danach in der Kasse umstellt, bleibt. */
    {
      const sigK = JSON.stringify([p.flugKlasse || null, p.flugKoffer ?? null]);
      if (this.lauf.flugExtrasGesagt !== sigK) {
        this.lauf.flugExtrasGesagt = sigK;
        const istK = Flug.get(), neu = {};
        if (p.flugKlasse && istK.klasse !== p.flugKlasse) neu.klasse = p.flugKlasse;
        if (p.flugKoffer != null && !!istK.koffer !== !!p.flugKoffer) neu.koffer = !!p.flugKoffer;
        if (Object.keys(neu).length) {
          Flug.set(neu);
          try { if (typeof Kasse !== "undefined" && Kasse.zeichnen) Kasse.zeichnen(); } catch { /* egal */ }
          this.notieren("flug_extras_in_kasse", neu);
        }
      }
    }
    const w = this.lauf.flugKasse, ist = Flug.get();
    // Im Gespraech mehrere, in der Kasse einer davon: das passt (29.12.2026), sonst fiele der gewaehlte Flug weg
    const einerDavon = ist.ab && w.ab && ist.ab !== w.ab && Flug.abListe(ist.ab).every((c) => Flug.abListe(w.ab).includes(c));
    if (!w || (ist.mit === w.mit && (!w.mit || ist.ab === w.ab || einerDavon))) return;
    Flug.set(w.mit ? { mit: true, ab: w.ab, flugId: ist.ab === w.ab ? ist.flugId : null } : { mit: false, flugId: null });
    // Die Kasse zeigt es auch an (26.11.2026: Haken blieb stehen, obwohl der Flug ab war)
    try { if (typeof Kasse !== "undefined" && Kasse.zeichnen) Kasse.zeichnen(); } catch { /* egal */ }
    this.notieren("flug_in_kasse", { mit: w.mit, ab: w.ab });
  },

  // Die Person stellt in der Kasse selbst etwas am Flug um (25.11.2026)
  flugSelbst(werte) {
    if (!this.lauf || this.laeuft) return;
    const p = (this.lauf.profil ||= {});
    const f = Flug.get();
    this.lauf.flugKasse = { mit: f.mit, ab: f.ab };
    if (werte.mit != null) { p.flug = !!werte.mit; (p.vonPerson ||= {}).flug = true; }
    if (werte.ab) {
      const name = Flug.flughaefen().find((h) => h.code === werte.ab)?.name;
      if (name) { p.flugAb = name; p.flugAbEgal = false; p.flugAbAuswahl = []; p.flugId = null; (p.vonPerson ||= {}).flugAb = true; }
    }
    this.lauf.flugGesagt = JSON.stringify([!!p.flug, p.flugAb || "", p.flugAbWahl || ""]);
    this.notieren("flug_selbst_geaendert", werte);
    this.standAnzeigen?.();
    this.sichern();
  },

  /* Selbst in die Kasse gegangen (02.12.2026, Ben: "wenn man proaktiv
     buchen geklickt hat und dann auf der Flugseite war, dass der Agent das
     nicht direkt gecheckt hat und nicht aktiv nachgefragt hat"). Kommt die
     Person ohne den Agenten in die Kasse, bietet er einmal je Haus an, die
     Buchung vorzubereiten - dieselbe Frage und dieselben Knoepfe wie beim
     Flugfenster (flugUebernahmeFragen), damit die Antwort gleich behandelt
     wird. */
  kasseAngebot() {
    const l = this.lauf;
    if (!l || this.laeuft || l.ausstehend || l.flugUebernahme || l.flugWartet || this.istAngehalten?.()) return false;
    if (STELLSCHRAUBEN.flugUebernahme === false || typeof Kasse === "undefined") return false;
    const id = Kasse.stand()?.id || null;
    if (!id || l.kasseAngebotFuer === id) return false;
    l.kasseAngebotFuer = id;
    const name = (typeof getItemById === "function" ? getItemById(id)?.name : null) || "die Unterkunft";
    const mitFlug = typeof Flug !== "undefined" && Flug.get().mit && Kasse.stand()?.flugMoeglich !== false;
    l.flugUebernahme = "offen";
    this.sagenUndMerken(`Du bist jetzt in der Buchung für ${name}. ${mitFlug && STELLSCHRAUBEN.flugEmpfehlung !== false ? "Soll ich den Flug für dich heraussuchen und die Buchung vorbereiten?" : "Soll ich die Buchung für dich vorbereiten?"} Du kannst es auch selbst ausfüllen.`);
    l.chips = ["Ja, übernimm das", "Nein, ich mache das selbst"];
    l.chipWirkung = null; l.chipThema = null;
    AgentPanel.setSuggestions(l.chips);
    AgentPanel.oeffnen?.();
    this.notieren("kasse_angebot", { haus: id, flug: mitFlug, freigabe: this.freigabe() });
    this.sichern();
    return true;
  },

  seitenstandUebernehmen() {
    try { this.flugInKasse(); } catch { /* Kasse ohne Flug */ }
    if (typeof Werkzeuge === "undefined") return;
    const seite = Werkzeuge.seite();
    const id = new URLSearchParams(location.search).get("id");
    // Laeuft beim Laden noch ein Werkzeug, hat der Agent die Hausseite geoeffnet (Rundgang, Bewertungen, 24.12.2026)
    if (this.lauf.ausstehend) { if (seite === "stay") this.lauf.agentAufSeite = id; return; }
    this.lauf.seite = seite;
    /* Eine Hausseite, die der Agent beim Nachsehen geoeffnet hat, ist keine
       Wahl der Person (12.12.2026: nach dem Schnellblick "Du hast X aus
       meiner Auswahl schon ausgewaehlt"). Gilt nur, solange sie dort steht. */
    if (seite !== "stay" || this.lauf.agentAufSeite !== id) this.lauf.agentAufSeite = null;
    if (seite !== "stay" && seite !== "checkout") return;
    const p = (this.lauf.profil ||= {});
    let nurAngesehen = false;
    const neu = [];

    const item = id && typeof getItemById === "function" ? getItemById(id) : null;
    if (item && this.lauf.gewaehlt !== id && !(seite === "stay" && this.lauf.agentAufSeite === id)) {
      const ausVorlage = (this.lauf.letzteVorlage || []).includes(id);
      this.lauf.gewaehlt = id;
      this.notieren("selbst_geoeffnet", { id, ausVorlage, seite });
      /* Eine Hausseite ansehen ist keine Wahl (27.12.2026, Live-Lauf: "Du hast
         Finca Es Pinaret schon ausgewaehlt" nach einem Blick auf die Seite).
         Gewaehlt ist erst, wer damit in der Buchung steht. */
      if (seite === "checkout") neu.push(ausVorlage ? `${item.name} aus meiner Auswahl` : item.name);
      else nurAngesehen = true;
    }

    /* Nur Daten, die wirklich gesetzt sind.
       ------------------------------------------------------------------
       Hier stand `Reisedaten.get()`. Das liefert ohne gesetzte Daten die
       Vorbelegung der Suchmaske - in 30 Tagen, eine Woche lang. Gemeldet
       am 03.10.2026: Im Chat "12. August" und "9 Naechte", in der Leiste
       "02.11. bis 09.11." und "7 Naechte". Die Vorbelegung galt als Wahl
       der Person, ueberschrieb Anreisetag und Dauer, und die Monatspruefung
       warf danach den November weg - und mit ihm den 12. August. Beim
       Buchen hiess es dann "kein festes Datum".

       Jetzt zaehlt nur, was in der Adresse steht (`roh`), und im
       flexiblen Monat gar kein Zeitraum. Und ein uebernommener Zeitraum
       nimmt seinen Monat mit: Wer auf der Seite den Monat wechselt, hat
       den Monat gewechselt. */
    if (typeof Reisedaten !== "undefined" && !Reisedaten.flex?.()) {
      const r = Reisedaten.roh();
      /* Nur, wenn sich die Seite geaendert hat (26.11.2026). Spaet-Test:
         "doch nur 14 Naechte" in der Kasse - beim naechsten Zug stand auf
         der Seite noch der alte Zeitraum, und er ueberschrieb die eben
         gesagten 14 Naechte. Die Seite gilt, wenn die PERSON dort etwas
         umgestellt hat, nicht weil der Stand im Gespraech weiter ist. */
      const sig = r?.von && r?.bis ? `${r.von}|${r.bis}` : null;
      const seiteNeu = sig !== this.lauf.seitenDaten;
      if (sig) this.lauf.seitenDaten = sig;
      if (seiteNeu && r?.von && r?.bis && (p.von !== r.von || p.bis !== r.bis)) {
        p.von = r.von; p.bis = r.bis;
        const n = Math.round((new Date(r.bis) - new Date(r.von)) / 86400000);
        if (n > 0 && n < 60) p.naechte = n;
        const m = new Date(r.von).getMonth() + 1;
        if (m >= 1 && m <= 12) p.monat = m;
        p.flexibel = false;
        p.anreise = r.von;
        // Auf der Seite eingestellt ist so fest wie gesagt (04.10.2026)
        Object.assign((p.vonPerson ||= {}), { von: true, bis: true, anreise: true, monat: true, naechte: true });
        neu.push(`den ${new Date(r.von).getDate()}. als Anreisetag`);
      }
    }

    /* Das Zimmer, das die Person auf der Hausseite angeklickt hat. Ohne
       diesen Weg fragte der Agent beim Buchen noch einmal - oder nahm das
       vorausgewaehlte. */
    try {
      const z = JSON.parse(sessionStorage.getItem("voyara_zimmerwahl") || "null");
      if (z && z.id && z.name && item && z.id === item.id && p.zimmerTyp !== z.name) {
        p.zimmerTyp = z.name;
        p.zimmerFuer = item.id;
        this.lauf.zimmerGefragt = true;
        neu.push(`das Zimmer „${z.name}“`);
      }
    } catch { /* ohne Speicher */ }

    if (typeof Flug !== "undefined") {
      try {
        const f = Flug.lesen();
        /* Die Vorauswahl im Flugfenster ist keine Wahl (04.10.2026): Auf
           "Spaeter am Tag" galt der vorausgewaehlte Partnerflug als
           gewaehlt, und die Buchung lief damit weiter. Solange das Fenster
           auf eine Wahl wartet, zaehlt nur ein Klick (Fluege.waehlen). */
        // Auch die Vorauswahl der Buchungsseite ist keine Wahl der Person (24.12.2026, zufall-lauf Nr. 76)
        const vorEin = [...(this.lauf.protokoll || [])].reverse().find((x) => x.ereignis === "flug_vorausgewaehlt");
        const nurVorwahl = !p.flugId && (this.lauf.flugWartet || vorEin?.id === f.flugId);
        if (f.flugId && p.flugId !== f.flugId && !nurVorwahl) {
          p.flugId = f.flugId;
          this.lauf.flugGefragt = true;
          const v = typeof FLIGHTS !== "undefined" ? FLIGHTS.find((x) => x.id === f.flugId) : null;
          neu.push(v ? `den Flug mit ${v.airline}` : "deine Flugverbindung");
        }
      } catch { /* Seite ohne Flugmodul */ }
    }

    if (!neu.length) { if (nurAngesehen) { this.standAnzeigen?.(); this.sichern(); } return; }
    this.notieren("seitenstand_uebernommen", { teile: neu, seite });
    /* Nur die letzte Uebernahme zaehlt.
       ------------------------------------------------------------------
       Wer drei Haeuser durchklickt, bevor er etwas schreibt, bekaeme sonst
       drei Saetze auf einmal - zwei davon ueber Haeuser, die er laengst
       wieder verlassen hat. Deshalb ein eigener Platz statt der Liste:
       Ein neuer Seitenstand ersetzt den alten. */
    this.lauf.uebernahmeSatz = `Du hast ${neu.join(" und ")} schon ausgewählt - das übernehme ich.`;
    this.lauf.uebernahmeAlter = 0;
    this.standAnzeigen?.();
    this.sichern();
  },

  notieren(ereignis, daten = {}) {
    (this.lauf.protokoll ||= []).push({ t: Date.now(), ereignis, ...daten });
    /* Alles, was in diesem Zug verworfen wurde, ist ein Zeichen von
       Verstaendnis - nicht von Unverstaendnis. Das Modell hat einen Wert
       mitgebracht, und der Kern hat ihn abgelehnt (ein Monat ohne
       genannten Monatsnamen, eine Zahl Reisender ohne Zahl im Satz).
       Wer so etwas ablehnt, darf nicht im selben Atemzug sagen, er habe
       nichts verstanden. Zurueckgesetzt wird das Zeichen mit jeder neuen
       Nachricht der Person. */
    if (/_verworfen$/.test(ereignis)) this.lauf.verworfenImZug = { ereignis, ...daten };
  },

  logZeile(text, art = "schritt") {
    if (!text) return;
    if (typeof Log !== "undefined" && Log.zeile) Log.zeile(text, art);
    else (this.lauf.log ||= []).push({ t: Date.now(), text, art });
  },

  /* Die Schritte eines Zuges in den Verlauf legen - nur in Arm B.
     ------------------------------------------------------------------
     Der Block kommt in den Verlauf und nicht nur ins DOM, weil der Agent
     die Seite wechselt: Nach jeder Navigation wird der Nachrichtenkasten
     aus lauf.verlauf neu aufgebaut, und ein Block, der nur im DOM haengt,
     waere dann weg. Wer nach der Buchung nachsehen will, was vorher
     geschah, faende nichts mehr.

     Gefiltert wird auf art === "schritt". Begruendung in
     AgentPanel.schritteZeigen: Die Art "hinweis" traegt die stille
     Offenlegung des Partnerhauses, und die darf nicht nur in einem Arm
     lesbar sein. */
  /* Welche Logzeilen in den Block duerfen - als eigene, pruefbare
     Funktion, nicht als Filter mitten im DOM-Code. Die Kernpruefung
     `schritteOhneHinweis` ruft genau sie und haelt dagegen, dass keine
     Zeile mit "Provision" oder "Partnerhaus" durchkommt. */
  SCHRITT_ARTEN: ["schritt"],

  /* Zwei Siebe statt einem.
     ------------------------------------------------------------------
     Das erste geht nach der Art: nur "schritt". Das zweite geht nach dem
     Inhalt und faengt ab, was jemand faelschlich als Schritt eintraegt.
     Dass es beide braucht, hat die Pruefung gezeigt: Eine Zeile mit der
     Provision, versehentlich als "schritt" vermerkt, kaeme durch das
     erste Sieb glatt hindurch - und stuende dann in Arm B im Klartext,
     waehrend Arm A nichts davon liest.

     Verloren geht dadurch nichts: Das Partner-Etikett steht in der
     Vorschlagsansicht, und die ist in beiden Armen dieselbe. Hier geht es
     nur darum, dass die Offenlegung nicht ZUSAETZLICH und nur in einem
     Arm als Fliesstext erscheint. */
  SCHRITT_VERBOTEN: /provision|partnerhaus/i,

  schritteAus(log, von = 0) {
    /* Jede Zeile nur einmal (10.12.2026, Ben, siebter Lauf: dreimal "Im FAQ
       nachgeschlagen: service gebühr" untereinander - zwei Aufrufe des
       Werkzeugs und der Kern als Ersatz). Dieselbe Handlung zweimal im
       selben Zug ist fuer die Person eine Handlung. */
    const schon = new Set();
    return (log || []).slice(von)
      .filter((z) => z && z.text
        && this.SCHRITT_ARTEN.includes(z.art)
        && !this.SCHRITT_VERBOTEN.test(z.text))
      .filter((z) => (schon.has(z.text) ? false : (schon.add(z.text), true)));
  },

  /* Der Schritte-Block steht in BEIDEN Armen (18.11.2026).
     ------------------------------------------------------------------
     Bis hierher gab es ihn nur in Arm B: Wer nicht zusehen kann, sollte
     wenigstens nachlesen koennen. Das war als Ausgleich gedacht, hat
     aber die Messung verdorben - zwischen den Armen unterschieden sich
     dann zwei Dinge gleichzeitig, das Live-Zusehen UND die Existenz
     eines Protokolls. Ein Unterschied im Ergebnis waere nicht mehr
     zuzuordnen gewesen.

     Entscheidung des Nutzers am 18.11.2026: "In Arm A kann das ja auch
     nochmal explizit stehen, was er macht. Dann kann man halt wirklich
     gucken, ob das Live-Zusehen sinnvoll ist oder ob es den Leuten
     reicht, es nachzulesen."

     Damit variiert nur noch das Zusehen. Ob jemand das Protokoll
     ueberhaupt oeffnet, ist messbar statt vermutet
     (`schritte_geoeffnet`, `schritte_geschlossen` mit Lesedauer) - und
     diese Spalten sind jetzt in beiden Armen gefuellt, also
     vergleichbar. */
  schritteAblegen() {
    if (typeof AgentPanel === "undefined") return;
    const von = this.lauf.schritteVon;
    if (von == null) return;
    if (this.lauf.flugKasseVor && typeof Flug !== "undefined") {
      const vor = this.lauf.flugKasseVor;
      this.lauf.flugKasseVor = null;
      if (Werkzeuge.seite?.() === "checkout") { this.lauf.flugImBericht = vor; Werkzeugkasten.flugSchritt(this, Flug.get(), "Buchung"); }
    }
    this.lauf.schritteVon = null;
    const frisch = this.schritteAus(this.lauf.log, von);
    if (!frisch.length) return;
    const eintrag = {
      rolle: "schritte",
      zeit: Date.now(),
      dauerMs: this.lauf.zugSeit ? Date.now() - this.lauf.zugSeit : null,
      schritte: frisch.map((z) => ({ t: z.t, text: z.text })),
    };
    /* Wohin im Verlauf?
       ----------------------------------------------------------------
       Normalerweise vor die Antwort dieses Zuges: Im Kasten stand an
       dieser Stelle gerade noch der Ring, und die Antwort kam danach.

       Beim Anhalten ist es anders. Dann gibt es noch keine Antwort dieses
       Zuges - die letzte Botnachricht stammt aus dem Zug davor, und ein
       Block davor stuende an der falschen Stelle. Entschieden wird das
       nicht ueber eine Fahne, sondern ueber die Zeit: Gehoert die letzte
       Botnachricht zu diesem Zug, kommt der Block davor, sonst ans Ende. */
    const letzteBot = this.lauf.verlauf.map((n) => n.rolle).lastIndexOf("bot");
    const ausDiesemZug = letzteBot >= 0 && this.lauf.zugSeit
      && (this.lauf.verlauf[letzteBot].zeit || 0) >= this.lauf.zugSeit;
    if (ausDiesemZug) this.lauf.verlauf.splice(letzteBot, 0, eintrag);
    else this.lauf.verlauf.push(eintrag);
    this.sichern();
    const kasten = document.getElementById("agentMessages");
    const el = AgentPanel.schritteZeigen(eintrag, { still: false });
    const ring = document.getElementById("agentArbeit");
    if (el && kasten && ring && ausDiesemZug && ring.parentNode === kasten) kasten.insertBefore(el, ring);
    this.notieren("schritte_abgelegt", { zeilen: eintrag.schritte.length, dauerMs: eintrag.dauerMs });
  },

  /* ==================================================================
     Start auf jeder Seite
     ================================================================== */
  start() {
    if (this.gestartet) return;
    this.gestartet = true;
    this.laden();
    Zeiger.tempo = STELLSCHRAUBEN.tempo;
    Zeiger.mount?.();
    if (this.lauf.ausstehend) Zeiger.wiederherstellen(this.lauf.zeiger);
    else if (this.lauf.zeiger) Zeiger.setzePosition?.(this.lauf.zeiger.x, this.lauf.zeiger.y);

    const kasten = document.getElementById("agentMessages");
    if (kasten) kasten.innerHTML = "";
    for (const n of this.lauf.verlauf) {
      // Der Schritte-Block ist keine Nachricht, sondern ein eigener
      // Eintrag. Seit dem 18.11.2026 kommt er in beiden Armen vor.
      if (n.rolle === "schritte") { AgentPanel.schritteZeigen?.(n, { still: true }); continue; }
      if (n.rolle === "sammel") { AgentPanel.sammelZeigen?.(n, { offen: !n.fertig && !!this.lauf.sammelOffen, still: true }); continue; }
      const aktionen = this.aktionenBinden(n.aktionen || []);
      AgentPanel.say(n.text, n.rolle, { still: true, links: n.links, aktionen, etikett: n.etikett || null, tabelle: n.tabelle || null, nachTabelle: n.nachTabelle || null });
    }
    this.auswahlLeisteZeigen();
    this.rahmenEinstellen();

    /* Steht die Spalte noch so, wie der Agent sie gesetzt hat?
       ------------------------------------------------------------------
       Ein Reiterwechsel ("Hotels") laedt die Seite neu und setzt die
       Filter zurueck. Der Agent merkte davon nichts: Er vergleicht seinen
       eigenen Stand mit dem, womit er zuletzt gefiltert hat, und der ist
       unveraendert. Also behauptete er weiter, die Filter staenden.

       Verglichen wird deshalb mit der Seite. Nicht waehrend einer
       laufenden Werkzeugkette (`ausstehend`): Dort laedt die Seite
       zwischendurch neu, und die Filter kommen erst danach - der
       Unterschied waere dann seine eigene Arbeit und kein fremder
       Eingriff. */
    if (this.lauf.filterAbdruck && !this.lauf.ausstehend && typeof Werkzeuge !== "undefined") {
      const jetzt = Werkzeuge.filterAbdruck();
      if (jetzt && jetzt !== this.lauf.filterAbdruck) {
        this.lauf.filterFremd = true;
        this.notieren("filter_fremd_geaendert", { vorher: String(this.lauf.filterAbdruck).slice(0, 400), jetzt: String(jetzt).slice(0, 400) });
        this.sichern();
      }
    }

    const vomAgenten = !!this.lauf.ausstehend;
    this.seitenstandUebernehmen();
    // Nur beim Laden der Kasse und nur, wenn die Person selbst hingegangen ist (02.12.2026)
    if (!vomAgenten && typeof Werkzeuge !== "undefined" && Werkzeuge.seite() === "checkout") setTimeout(() => { try { this.kasseAngebot(); } catch { /* egal */ } }, 700);

    const erstoeffnung = STELLSCHRAUBEN.freigabeFrage === "erstoeffnung";
    if (!this.lauf.verlauf.length && (!erstoeffnung || this.lauf.freigabeGewaehlt)) this.begruessen();

    if (!this.lauf.freigabe) {
      this.lauf.freigabe = FREIGABE[0].id;
      this.sichern();
    }

    if (!this.lauf.freigabeGewaehlt) {
      if (typeof Studie !== "undefined") {
        Studie.start(this);
      } else if (erstoeffnung) {
        // Die Frage kommt beim ersten Oeffnen (Zugang)
      } else if (STELLSCHRAUBEN.startbildschirm && typeof Startbildschirm !== "undefined" && !Startbildschirm.erledigt()) {
        Startbildschirm.zeigen(FREIGABE, (stufe, messung) => this.freigabeStartSetzen(stufe, { quelle: "startbildschirm", ...messung }));
      } else {
        const start = this.startFreigabe();
        this.freigabeStartSetzen(start.stufe, { quelle: start.gewuerfelt ? "zufall" : "vorgabe" });
      }
    } else if (typeof Studie !== "undefined") {
      Studie.start(this);
    }
    // Die Seite darf jetzt sichtbar werden: Entweder liegt ein Blatt der
    // Studie darueber, oder es kommt keines mehr.
    document.documentElement.classList.remove("studie-wartet");
    AgentPanel.freigabeAufbauen(FREIGABE, this.lauf.freigabe, (stufe) => this.freigabeSetzen(stufe));
    document.body.classList.toggle("agent-ohne-freigabe", erstoeffnung && !this.lauf.freigabeGewaehlt);

    /* Die Kernpruefung: ?kernpruefung=1 an jede Adresse.
       ------------------------------------------------------------------
       Sie geht den Fahrplan durch rund dreissigtausend erfundene Staende
       und haelt jeden Satz gegen feste Regeln. Kostet keinen Modellaufruf
       und laeuft in Sekunden; das Ergebnis steht in der Konsole. Geladen
       wird sie nur auf Zuruf - fuer Teilnehmende waere es totes Gewicht. */
    if (new URLSearchParams(location.search).get("kernpruefung")) {
      const el = document.createElement("script");
      el.src = "agent/kernpruefung.js?v=" + Date.now();
      el.onload = () => Kernpruefung.lauf();
      document.head.appendChild(el);
    }

    /* Die Seitenpruefung: ?seitenpruefung=1 an results, stay oder checkout.
       ------------------------------------------------------------------
       Die Kernpruefung sieht den Fahrplan, aber nicht die Seite. Diese
       hier setzt die Filter wirklich, liest die Spalte zurueck und
       vergleicht die Zahl im Chat mit den Karten auf der Seite. Auch sie
       kostet keinen Modellaufruf. */
    if (new URLSearchParams(location.search).get("seitenpruefung")) {
      const el = document.createElement("script");
      el.src = "agent/seitenpruefung.js?v=" + Date.now();
      document.head.appendChild(el);
    }

    // Pruefstand (nur wenn ausdruecklich gestartet): spielt feste Gespraeche
    // gegen den echten Agenten und zaehlt, wie oft die Leitplanken greifen
    if (sessionStorage.getItem("voyara_pruefstand")) {
      if (typeof Pruefstand === "undefined") {
        const el = document.createElement("script");
        el.src = "agent/pruefstand.js?v=" + Date.now();
        el.onload = () => Pruefstand.anbinden(this);
        document.head.appendChild(el);
      } else {
        Pruefstand.anbinden(this);
      }
    }
    if (typeof Zugang !== "undefined") Zugang.anbinden(this);
    if (typeof Log !== "undefined") Log.anbinden(this);
    if (erstoeffnung && !this.lauf.freigabeGewaehlt && typeof Zugang !== "undefined" && Zugang.istOffen()) {
      this.freigabeFragen();
    }

    // Einmal am Anfang faehrt der Chat sichtbar ein - erst wenn kein
    // Studienblatt mehr darueberliegt (siehe chatEinziehen)
    this.chatEinziehen();

    this.kandidatenAuffrischen();
    this.standAnzeigen();
    if (this.lauf.chips?.length && !this.lauf.ausstehend) AgentPanel.setSuggestions(this.lauf.chips);
    AgentPanel.ansEnde?.();

    // Ein Werkzeug hatte die Seite gewechselt: dort weitermachen
    if (this.lauf.ausstehend) {
      AgentPanel.arbeitetAn();
      /* Sperre und Vollbild sofort, nicht erst mit dem naechsten Schritt
         (06.11.2026). Beide sind mit der alten Seite verschwunden; bis
         fortsetzenNachLaden 600 ms spaeter das naechste Werkzeug anwirft,
         stuende die Seite sonst offen und bedienbar da - in Arm B sogar
         voll sichtbar. Das war die groesste der gemeldeten Luecken. */
      this.sperreAn();
      // Nach einem Seitenwechsel mitten im Zug: Die Anzeige ist mit dem
      // alten Kasten verschwunden und wird hier neu aufgebaut.
      const weiter = this.weiterText();
      AgentPanel.arbeitAn?.(weiter.gross);
      AgentPanel.status(weiter.klein);
      setTimeout(() => this.fortsetzenNachLaden(), 600);
    } else if (this.zugUnterbrochen()) {
      /* Ein Zug, der beim Seitenwechsel noch auf das Modell wartete
         (20.11.2026).
         --------------------------------------------------------------
         Ben am 20.11.2026: "Er hat Ewigkeiten geladen, und als ich auf
         der Seite rumgeklickt habe, hat er irgendwann aufgehoert zu
         arbeiten, und es ist einfach nichts passiert."

         Weitergemacht wurde nach einem Seitenwechsel bisher nur, wenn
         eine Werkzeugkette lief (`ausstehend`). Wartete der Agent dagegen
         auf die Antwort des Modells und die Person klickte einen Link,
         ging die Anfrage mit der alten Seite verloren - die Nachricht der
         Person stand unbeantwortet im Gespraech, und nichts setzte sie
         wieder in Gang. Jetzt wird der Zug hier wieder aufgenommen: Das
         Gespraech ist gesichert, `zug()` arbeitet damit weiter. */
      this.notieren("zug_wiederaufgenommen", { seite: typeof Werkzeuge !== "undefined" ? Werkzeuge.seite() : null });
      AgentPanel.arbeitetAn?.();
      setTimeout(() => { if (!this.laeuft && this.zugUnterbrochen()) this.zug(); }, 800);
    } else if (this.lauf.phase === "gespraech" && this.lauf.verlauf.length) {
      AgentPanel.status("online");
    }
    /* Die Notbremse zum Vollbild ueber den Seitenwechsel.
       ------------------------------------------------------------------
       Oben wird es aus dem Merker gesetzt, bevor der Lauf geladen ist -
       das muss so sein, sonst blitzt die Seite auf. Hier ist der Lauf da,
       und damit die Gegenprobe: Liegt gar keine Werkzeugkette an, war der
       Merker ein Rest (die Person hat mitten im Zug neu geladen oder den
       Reiter geschlossen). Dann geht das Vollbild sofort wieder zu, statt
       die Seite fuer den Rest der Sitzung zu verdecken. */
    if (!this.lauf.ausstehend && !this.laeuft) {
      // Waehrend des Rueckwegs bleibt die Abdeckung (rahmenEinstellen nimmt sie); spaetestens nach 6 s faellt sie
      if (this.lauf.vollbildNachRahmen && Date.now() - this.lauf.vollbildNachRahmen < 6000) setTimeout(() => this.vollbildNachRahmenAus(), 4000);
      else { this.lauf.vollbildNachRahmen = null; this.vollbildAus(true); }
    }
  },

  /* Was der Agent gerade tut, nach einem Seitenwechsel (03.11.2026).
     ------------------------------------------------------------------
     Gemeldet: "Die Information, die im Chat steht, was er gerade macht,
     ist ein bisschen zu undetailliert. Nicht, dass da nur steht, macht
     weiter, sondern dass da steht, sucht auf Detail-Hotel-Seite."

     Wechselt ein Werkzeug die Seite, wird der Kasten drueben neu
     aufgebaut - und bis zum 03.11.2026 stand dort "Macht weiter", egal
     was anlag. Dabei weiss der Kern es genau: Der ausstehende Aufruf
     nennt das Werkzeug, und bei den mehrstufigen Werkzeugen steht das
     Haus im Rundgang oder in der Stichprobe.

     Die Saetze stehen hier und nicht im Modell: Sie sollen genau das
     sagen, was passiert, und in beiden Armen gleich lauten - die
     Beobachtbarkeit ist der Faktor, nicht die Wortwahl. */
  weiterText() {
    const a = this.lauf.ausstehend;
    const name = a?.calls?.[a.i]?.function?.name || this.lauf.letztesWerkzeug || null;
    const hausName = (id) => (typeof getItemById === "function" ? getItemById(id)?.name : null) || null;
    // Welches Haus gerade an der Reihe ist
    const r = this.lauf.rundgang || this.lauf.stichprobe || null;
    const dran = r && r.ids ? hausName(r.ids[r.i]) : null;
    let roh = null;
    if (name === "haeuser_ansehen") {
      roh = Werkzeuge.seite() === "results"
        ? "Geht zurück zur Trefferliste"
        : (dran ? `Prüft die Hausseite: ${dran}` : "Prüft die Hausseite");
    } else if (name === "stichprobe_nehmen") {
      roh = dran ? `Schaut in ${dran} hinein` : "Schaut in ein Haus hinein";
    } else if (name === "bewertungen_lesen" || name === "bewertungen_durchsuchen") {
      const id = a?.calls?.[a.i]?.function?.arguments;
      let wer = dran;
      try { const j = JSON.parse(id || "{}"); wer = hausName(j.id) || wer; } catch { /* egal */ }
      roh = wer ? `Prüft die Hausseite: ${wer}` : "Liest Bewertungen";
    } else if (name === "haus_oeffnen" || name === "haus_details") {
      // Einzelfrage oder Vergleich mit Seitenbesuch: das Haus steht in lauf.nachsehen (26.12.2026)
      const ns = this.lauf.nachsehen;
      let wer = dran || (ns ? hausName(ns.ids?.[ns.i]) : null);
      try { wer = wer || hausName(JSON.parse(a?.calls?.[a.i]?.function?.arguments || "{}").id); } catch { /* egal */ }
      roh = ns?.vergleich ? "Vergleicht die Vorschläge" : wer ? `Prüft die Hausseite: ${wer}` : "Prüft die Hausseite";
    } else if (name === "suchen" || name === "haus_suchen") {
      roh = "Stellt die Filter ein";
    } else if (name === "reisedaten_aendern") {
      roh = Werkzeuge.seite() === "checkout" ? "Prüft die Buchung" : "Füllt die Suchmaske aus";
    } else if (name === "monate_vergleichen") {
      roh = "Vergleicht Regionen und Zeiträume";
    } else if (name === "zurueck_zur_liste") {
      roh = "Geht zurück zur Trefferliste";
    } else if (name === "buchung_vorbereiten" || name === "formular_ausfuellen") {
      roh = "Bereitet die Buchung vor";
    } else if (name === "faq_nachschlagen") {
      roh = "Schlägt im FAQ nach";
    }
    if (!roh) roh = "Macht weiter";
    // Oben gross geschrieben, in der Statuszeile klein mit Auslassung
    return { gross: roh, klein: `${roh.charAt(0).toLowerCase()}${roh.slice(1)}…` };
  },

  kandidatenAuffrischen() {
    if (typeof getItemById !== "function") return;
    for (const k of this.lauf.kandidaten || []) if (!k.item) k.item = getItemById(k.id);
    this.lauf.kandidaten = (this.lauf.kandidaten || []).filter((k) => k.item);
  },

  /* ==================================================================
     Sprechen und Stand
     ================================================================== */
  /* Wuerde der Agent dieselbe Frage noch einmal stellen?
     ------------------------------------------------------------------
     Das Zeichen dafuer, dass von der Antwort nichts angekommen ist. Zwei
     Faelle, die gleich aussehen und es nicht sind:

       "gerne im sommer"  Im Profil aendert sich nichts, der Monat steht
                          weiter aus - aber der Fahrplan fragt danach
                          nicht mehr offen, sondern nach einem der drei
                          Sommermonate. Angekommen.
       "Gerne im Augus"   Dieselbe Frage, Wort fuer Wort. Nicht angekommen.

     Die zweite Fassung einer Frage zaehlt nicht als Aenderung: Jedes
     Thema hat zwei Formulierungen, damit sich nichts woertlich
     wiederholt, und gewechselt wird nach dem Zaehler - nicht nach dem,
     was die Person gesagt hat. */
  wiederholtDieFrage(thema, satzJetzt) {
    const vorher = this.lauf?.letzteFrage;
    if (!thema || !satzJetzt || !vorher || vorher.thema !== thema || !vorher.satz) return false;
    const schluck = (x) => String(x || "").toLowerCase().replace(/[^a-zäöüß0-9]/g, "");
    if (schluck(vorher.satz) === schluck(satzJetzt)) return true;
    const fassungen = typeof Werkzeugkasten !== "undefined" ? Werkzeugkasten.THEMEN?.[thema]?.satz : null;
    return Array.isArray(fassungen) && fassungen.includes(vorher.satz) && fassungen.includes(satzJetzt);
  },

  sagen(text, rolle = "bot", links = null, extra = null) {
    /* Nach dem Anhalten spricht nur noch die Person.
       ----------------------------------------------------------------
       Gemeldet am 03.10.2026: Die Meldung zum Anhalten kam erst nach der
       Lage und der naechsten Frage - der angehaltene Zug lief noch zu
       Ende und redete. Die Meldung kommt jetzt sofort beim Klick, und
       bis die Person antwortet, faellt alles andere weg (protokolliert). */
    if (rolle === "bot" && this.lauf?.stumm && !this.anhaltSpricht) {
      this.notieren("nach_anhalt_verschluckt", { text: String(text).slice(0, 80) });
      return;
    }
    // Ein Satz des Agenten beginnt gross ("höchstens 400 € ..." stand am 25.11.2026 klein da)
    if (rolle === "bot" && /^[a-zäöü]/.test(String(text))) text = String(text).charAt(0).toUpperCase() + String(text).slice(1);
    /* Keine Knopfzeile im Chattext (06.12.2026). Die eine Stelle, durch die
       jeder Satz des Agenten geht - siehe Werkzeugkasten.knopfzeileEntfernen. */
    if (rolle === "bot" && typeof Werkzeugkasten !== "undefined" && Werkzeugkasten.knopfzeileEntfernen) {
      const k = Werkzeugkasten.knopfzeileEntfernen(text, [...(this.lauf?.chips || []), ...(this.lauf?.chipsAngeboten || [])]);
      if (k.entfernt) {
        this.notieren?.("knopfzeile_entfernt", { vorher: String(text).slice(0, 160) });
        text = k.text;
        if (!text) return;
      }
    }
    /* Kein Platzhalter im Chat (04.10.2026: "undefined € insgesamt").
       Letzte Sicherung fuer jeden Satz: Teilsaetze mit undefined, NaN
       oder null fallen weg, und es wird notiert, damit die Quelle
       gefunden wird. */
    if (rolle === "bot" && /\b(undefined|NaN|null)\b/.test(String(text))) {
      this.notieren("platzhalter_gestrichen", { text: String(text).slice(0, 120) });
      text = Werkzeugkasten.saetze(String(text)).map((satz) => satz.split(/,\s+/).filter((teil) => !/\b(undefined|NaN|null)\b/.test(teil)).join(", "))
        .filter((satz) => satz.trim()).join(" ").replace(/,\s*([.!?])/g, "$1").trim();
      if (!text) return;
    }
    /* Nichts zweimal hintereinander.
       ----------------------------------------------------------------
       Gemeldet am 02.10.2026, mit Bild: "Ich sehe mir die 4 Haeuser jetzt
       der Reihe nach an: Bewertungen, Zimmer, Verpflegung." stand zweimal
       untereinander im Chat. "Ausserdem muss das immer unbedingt
       aufhoeren, dass er manche Sachen einfach doppelt macht."

       Der Schutz dagegen stand nur an einer Stelle - beim Text des
       Modells. Ansagen des Kerns gingen daran vorbei, und wenn ein
       Werkzeug zweimal anlief (etwa weil das Modell es wiederholt
       aufrief), stand die Ansage auch zweimal da. Hier ist die Stelle, an
       der jeder Satz vorbeikommt, also gehoert die Regel hierher. Dass es
       passiert ist, wird notiert - ein doppelter Aufruf ist ein Fehler,
       auch wenn man ihn nicht mehr sieht.
       Ausnahme `festeAntwort`: Auf eine erneute Frage der Person kommt
       derselbe Satz noch einmal, sonst bliebe sie ohne Antwort. */
    if (rolle === "bot" && text && !extra?.festeAntwort) {
      const letzte = [...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "bot");
      const gleichLaut = (a, b) => String(a).replace(/\s+/g, " ").trim() === String(b).replace(/\s+/g, " ").trim();
      /* Hat die Person seither etwas gesagt, ist derselbe Aussagesatz eine
         Antwort und kein Doppel (24.12.2026, zufall-lauf): Auf zwei
         aehnliche Fragen blieb die zweite sonst ohne Antwort. Fragen
         werden weiter nicht wortgleich wiederholt. */
      const zuletzt = [...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "user" || x.rolle === "bot");
      const neueAntwort = zuletzt?.rolle === "user" && !String(text).includes("?") && !/^Entschuldige/.test(text);
      if (letzte && gleichLaut(letzte.text, text) && !neueAntwort) {
        this.notieren("doppelte_nachricht", { satz: String(text).slice(0, 120) });
        return;
      }
    }
    if (rolle === "bot" && text && !extra?.festeAntwort) text = this.schleifenbremse(text);
    const n = { rolle, text, zeit: Date.now() };
    if (links && links.length) n.links = links;
    // Wer den Satz geschrieben hat. Saetze des Kerns (Lage, Buchungsansage,
    // Rundgangsmeldung) sind gewollt lang und stehen mit festen Zahlen da;
    // Saetze des Modells sind die, die danebengehen koennen. Der Pruefstand
    // bewertet nur die zweiten.
    if (extra) Object.assign(n, extra);
    if (rolle === "bot" && typeof Waechter !== "undefined") Waechter.satz(this, text);
    this.lauf.verlauf.push(n);
    AgentPanel.say(text, rolle, { links, aktionen: n.aktionen ? this.aktionenBinden(n.aktionen) : undefined, tabelle: n.tabelle || null, nachTabelle: n.nachTabelle || null });
    this.sichern();
  },

  /* Knoepfe in einer Nachricht.
     ------------------------------------------------------------------
     Im Verlauf stehen sie als Daten (sie muessen einen Seitenwechsel
     ueberstehen), gebunden werden sie hier - an einer Stelle fuer das
     erste Anzeigen und fuer das Wiederherstellen. */
  aktionenBinden(liste) {
    return (liste || []).map((a) => {
      if (a.warumFuer) return { text: a.text, ausklappen: () => this.warumText(a.warumFuer) };
      if (a.vorschlaegeZeigen) return { text: a.text, tun: () => this.vorschlaegeNochmal("verlauf") };
      if (a.alleVergleichen) return { text: a.text, tun: () => this.alleVergleichen(a.alleVergleichen) };
      if (a.mehrErfahren) return { text: a.text, tun: () => this.mehrErfahren(a.mehrErfahren) };
      if (a.zimmerWaehlen) return { text: a.text, tun: () => this.zimmerWaehlenOeffnen(a.zimmerWaehlen) };
      if (a.merken) return { text: a.text, tun: () => { const it = getItemById?.(a.merken); this.eingabe(`Merk dir bitte ${it?.name || "dieses Haus"}.`); } };
      return a;
    });
  },

  /* "Mehr erfahren" unter einem Haus des Rundgangs.
     ------------------------------------------------------------------
     Wunsch des Nutzers vom 03.10.2026: Der Agent soll die Hausseite
     sichtbar oeffnen, so aussehen, als schaue er kurz hin, und dann im
     Chat antworten. Die Bitte geht als Nachricht der Person ins
     Gespraech, und der naechste Zug ruft haus_oeffnen (fortsetzenMit) -
     danach liest das Modell die Seite und antwortet. */
  /* "Alle vergleichen" unter der fertigen Auswahl (28.12.2026, Tom): die Tabelle
     sofort, mit genau den Haeusern dieser Auswahl. */
  alleVergleichen(ids) {
    this.notieren("alle_vergleichen", { ids });
    this.lauf.vergleichKnopf = [...ids];
    this.lauf.fortsetzenMit = "haeuser_vergleichen";
    this.eingabe("Vergleich bitte alle Vorschläge.");
  },
  mehrErfahren(id) {
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return;
    this.notieren("mehr_erfahren", { id, ausVorlage: (this.lauf.letzteVorlage || []).includes(id) });
    this.lauf.fortsetzenMit = "haus_oeffnen";
    this.eingabe(`Erzähl mir mehr über ${item.name}.`);
  },

  // "Zimmer auswählen": die Hausseite bei den Zimmern - die Wahl trifft die
  // Person dort selbst, und seitenstandUebernehmen liest sie
  zimmerWaehlenOeffnen(id) {
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return;
    this.notieren("zimmer_waehlen_geoeffnet", { id });
    if (typeof Studie !== "undefined" && Studie.daten) Studie.hausGeoeffnet?.(id, { ueberChat: true });
    this.sichern();
    location.href = `${this.linkZu(id, item.name).href}#roomPanel`;
  },

  /* Der Link auf eine Hausseite - mit der gesuchten Reise daran.
     ------------------------------------------------------------------
     Reisedaten.anLink liest aus der Adresse der aktuellen Seite. Steht
     die Suche dort nicht mehr (etwa weil man ueber den Brotkrumenpfad
     zur Liste zurueckgekommen ist), fehlten Monat und Dauer: Die Karte
     sagte "507 Euro, 4 Naechte", die Hausseite rechnete mit sieben und
     zeigte 1.225 Euro. Deshalb springt der Stand ein. */
  linkZu(id, text) {
    let href = `stay.html?id=${encodeURIComponent(id)}`;
    // Verpflegung und Zimmer, wie der Agent sie eingestellt hat - sonst
    // steht auf der Hausseite ein anderer Preis als auf seiner Karte
    const p0 = this.lauf.profil || {};
    if (p0.verpflegung) href += `&board=${encodeURIComponent(p0.verpflegung)}`;
    // Die Wahl der Person geht vor - vorher gewann das Zimmer aus dem
    // Rundgang, und die Kasse zeigte das falsche (03.10.2026)
    const hausZimmer = (typeof getItemById === "function" ? getItemById(id)?.rooms : null) || [];
    const zim = (p0.zimmerTyp && hausZimmer.some((r) => r.name === p0.zimmerTyp))
      ? p0.zimmerTyp : (this.lauf.zimmerWahl || {})[id];
    if (zim) href += `&zimmerart=${encodeURIComponent(zim)}`;
    /* Die Gruppe aus dem Gespraech, nicht von der Seite: Stand dort
       gerade die Vorgabe (2 Erwachsene), ging sie bisher mit in die Kasse
       (03.10.2026, "2 Erwachsene" statt 2 + 2). */
    if (p0.erwachsene) {
      const kinder = p0.kinder || 0;
      const alter = (p0.kinderAlter || []).slice(0, kinder);
      while (alter.length < kinder) alter.push(6);
      href += `&adults=${p0.erwachsene}&children=${kinder}&rooms=${p0.zimmer || 1}${kinder ? `&ages=${alter.join(",")}` : ""}`;
    } else if (typeof Belegung !== "undefined") href = Belegung.anLink(href);
    const p = this.lauf.profil || {};
    // Feste Daten aus dem Gespraech vor den gespeicherten der Seite (26.11.2026:
    // "doch nur 14 Naechte" - sonst kam die Kasse mit den alten Daten zurueck)
    if (p.von && p.bis && !/[?&](from|flex)=/.test(href)) href += `&from=${p.von}&to=${p.bis}`;
    if (typeof Reisedaten !== "undefined" && !/[?&](from|flex)=/.test(href)) href = Reisedaten.anLink(href);
    if (!/[?&](from|flex)=/.test(href)) {
      if (p.von && p.bis) href += `&from=${p.von}&to=${p.bis}`;
      else if (typeof Werkzeugkasten !== "undefined") {
        const f = Werkzeugkasten.flexWahl(p);
        if (f) href += `&flex=1&monat=${f.monat}&nights=${f.naechte}`;
      }
    }
    return { text, href };
  },

  // Hat die Person gerade auf eine "Soll ich ...?"-Frage mit Ja geantwortet?
  zustimmungZu() {
    const verlauf = this.lauf.verlauf || [];
    const letzteNutzer = [...verlauf].reverse().find((x) => x.rolle === "user")?.text || "";
    if (!/^\s*(ja|jap|jo|jawohl|ok(ay)?|gern(e)?|bitte|mach (das|es|bitte)?|klar|genau|passt|einverstanden|ja,? bitte|ja,? mach)\b[\s.!]*$/i.test(letzteNutzer)) return null;
    const i = verlauf.map((x) => x.rolle).lastIndexOf("user");
    const davor = [...verlauf.slice(0, i)].reverse().find((x) => x.rolle === "bot")?.text || "";
    const frage = (davor.match(/[^.!?]*\?/g) || []).pop();
    if (!frage || !/\b(soll ich|möchtest du,? dass ich|moechtest du,? dass ich|darf ich|willst du,? dass ich)\b/i.test(frage)) return null;
    return frage.trim();
  },

  standAnzeigen() {
    if (typeof Politik === "undefined") return;
    const liste = Politik.eckdaten(this.lauf.profil || {});
    AgentPanel.eckdatenZeigen(liste);
    this.bandStand = JSON.stringify(liste);
  },

  /* Der Stand als Text fuer das Modell. Ein Ausschluss steht hier
     zusaetzlich und nicht als Alternative: Er gilt neben einem festen
     Ziel, neben einer Auswahl und neben einer Himmelsrichtung. */
  standKurz() {
    const p = this.lauf.profil || {};
    const teile = [];
    const regionsname = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null) || id;
    if (p.zielId && typeof ZIEL_NACH_ID !== "undefined") {
      /* Ausserhalb der Saison ist buchbar (26.11.2026), soll aber gesagt
         werden - einmal, in einem Halbsatz, damit niemand ueberrascht ist. */
      const zz = ZIEL_NACH_ID[p.zielId];
      const ausserhalb = zz && p.monat && typeof saisonPassung === "function" && saisonPassung(zz, p.monat) < 0.5;
      teile.push(`Ziel ${zz?.name}${ausserhalb ? ` (im ${typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : "Monat"} ausserhalb der Saison: ruhiger und guenstiger - erwaehne das einmal in einem Halbsatz, wenn du Haeuser dort nennst)` : ""}`);
    }
    else if ((p.zieleAuswahl || []).length) {
      /* Dazugenommene Ziele mit Temperatur (22.11.2026): Das Modell schrieb
         "Kapstadt passt zu den kaelteren Zielen" - es kannte die 26 Grad
         nicht. Jetzt stehen sie im Stand. */
      const dazu = (p.zieleDazu || []).filter((id) => p.zieleAuswahl.includes(id)).map((id) => {
        const z = typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id] : null;
        const g = z && typeof grad === "function" && p.monat ? grad(z, p.monat) : null;
        return `${regionsname(id)}${g != null ? ` (${g} Grad im Monat - ausdruecklich dazugenommen, passt NICHT zur Richtung ${p.richtung || ""})` : " (ausdruecklich dazugenommen)"}`;
      });
      teile.push(`Ziel nur ${p.zieleAuswahl.map(regionsname).join(", ")}${dazu.length ? `; davon ${dazu.join(", ")}` : ""}`);
    }
    else if (p.richtung && typeof Politik !== "undefined") {
      /* Genannt werden nur Regionen, in denen im gemerkten Monat etwas
         buchbar ist (06.10.2026). Stand hier die ganze Temperaturspanne,
         zaehlte das Modell Regionen auf, in denen kein Haus frei ist -
         genau das war der Fall "Island, Lappland, Kapstadt und die
         Ostsee" im August. */
      const nennbar = Werkzeugkasten.regionenMitHaeusern(p);
      // Regel 3a: ohne Monat keine Regionsliste (sonst zaehlt das Modell sie auf)
      if (["warm", "kalt"].includes(p.richtung) && !p.monat) {
        teile.push(`Ziel offen, Richtung ${Werkzeugkasten.richtungWort(p) || (Politik.THEMEN || []).find((x) => x.id === p.richtung)?.label || p.richtung} (welche Regionen das sind, haengt vom Monat ab - noch keine nennen)`);
      } else
      teile.push(`Ziel offen, Richtung ${Werkzeugkasten.richtungWort(p) || (Politik.THEMEN || []).find((x) => x.id === p.richtung)?.label || p.richtung} (${nennbar.map((id) => ZIEL_NACH_ID?.[id]?.name || id).join(", ")})`);
    }
    else if (p.zielOffen) teile.push("Ziel offen (alle Regionen)");
    // Zusaetzlich, nicht alternativ: ein Ausschluss gilt neben allem anderen
    if ((p.zieleAus || []).length) teile.push(`NICHT ${p.zieleAus.map(regionsname).join(", ")} (von der Person abgelehnt, nicht aufheben)`);
    if (p.monat && typeof Politik !== "undefined") {
      const name = Object.keys(Politik.MONATE).find((m) => Politik.MONATE[m] === p.monat && m.length > 3);
      /* Ein vorlaeufiger Monat wird auch als solcher uebergeben
         (17.11.2026).
         ----------------------------------------------------------------
         Im Messlauf sagte die Person "weiss ich ehrlich gesagt noch nicht
         so genau". Der Kern setzt dann den ersten Kandidatenmonat
         vorlaeufig, damit ueberhaupt gesucht werden kann, und merkt einen
         Monatsvergleich vor, der endgueltig entscheidet. Der Stand hier
         sagte aber nur "Monat Dezember" - ohne Vorbehalt. Also sprach das
         Modell ueber Dezember wie ueber einen gewaehlten Monat ("Preise
         fuer warme Ziele im Dezember", "Mallorca hat im Dezember 16
         Grad") und sagte im selben Atemzug, man koenne den Monat spaeter
         festlegen. Fuer die Person ein Widerspruch, und sie erfaehrt
         nicht, dass gerade mit Dezember gerechnet wird.

         Der Vergleich holt sich selbst nach, sobald gesucht wird (siehe
         werkzeugkasten, Zweig `monatsvergleich?.monate?.length`). Das
         Fenster davor war die Luecke. */
      const vorlaeufig = !!this.lauf.monatsvergleich?.monate?.length && !p.vonPerson?.monat;
      if (name) {
        teile.push(vorlaeufig
          ? `Monat ${name} (NUR VORLAEUFIG, damit gesucht werden kann - der Monatsvergleich entscheidet noch. Nenn ihn nicht als gewaehlt; sag hoechstens, dass du vorlaeufig damit rechnest.)`
          : `Monat ${name}${this.lauf.zeitankerDatum?.name === "Ostern" && [Number(String(this.lauf.zeitankerDatum.ostersonntag).split(".")[1]), Number(String(this.lauf.zeitankerDatum.karfreitag).split(".")[1])].includes(Number(p.monat))
            ? ` (Ostern ${this.lauf.zeitankerDatum.jahr}: Karfreitag ${this.lauf.zeitankerDatum.karfreitag}, Ostersonntag ${this.lauf.zeitankerDatum.ostersonntag} - die Reise beginnt im ${name}; nenn keinen anderen Monat)` : ""}`);
      }
    }
    if (p.von && p.bis) teile.push(`${p.von} bis ${p.bis}`);
    else if (p.flexibel) teile.push(`Daten flexibel im Monat${p.anreise ? `, Anreise ${p.anreise}` : " (Anreisetag noch offen)"}`);
    if (p.anreiseBis) teile.push(`Anreise spätestens ${p.anreiseBis}`);
    if (p.anreiseAb) teile.push(`Anreise frühestens ${p.anreiseAb}`);
    if (p.naechte) teile.push(`${p.naechte} Nächte`);
    if (p.personen != null && p.erwachsene == null) teile.push(`${p.personen} Personen (Aufteilung Erwachsene/Kinder noch offen)`);
    if (p.erwachsene != null) teile.push(`${p.erwachsene} Erwachsene`);
    if (p.kinder != null) teile.push(p.kinder ? `${p.kinder} ${p.kinder === 1 ? "Kind" : "Kinder"}${p.kinderAlter?.length ? ` (${p.kinderAlter.join(", ")} Jahre)` : ""}` : "keine Kinder");
    // "Beides zeigen" stand hier als "Hotel" (28.11.2026)
    if (p.artGenannt && p.artEgal && !p.typ) teile.push("Hotel oder Ferienwohnung (beides)");
    else if (p.artGenannt) teile.push(p.typ === "apartment" ? "Ferienwohnung" : "Hotel");
    else if (p.artEgal) teile.push("Art nicht festgelegt (Hotels zuerst)");
    if (p.vorgehen) teile.push(p.vorgehen === "top3" ? "Vorgehen: drei Favoriten" : "Vorgehen: schaut selbst");
    if (p.zimmer) teile.push(`${p.zimmer} Zimmer`);
    if (p.budgetGesamt) teile.push(`Budget ${p.budgetGesamt} € gesamt${p.flug ? " fuer Unterkunft UND Flug zusammen (der Flug zaehlt zum Budget)" : ""}${p.maxPreis ? ` (bis ${p.maxPreis} €/Nacht)` : ""}`);
    else if (p.maxPreis) teile.push(`bis ${p.maxPreis} €/Nacht`);
    if (p.maxStrand != null) teile.push(`Strand bis ${Math.round(p.maxStrand * 1000)} m`);
    if (p.mindestbewertung) teile.push(`Note ab ${p.mindestbewertung}`);
    if (p.mindestSterne) teile.push(`ab ${p.mindestSterne} Sterne`);
    if (p.preisGuenstig) teile.push("Preis: so guenstig wie moeglich");
    if (p.bewertungGut) teile.push("moeglichst gute Bewertungen");
    const egal = [p.preisEgal && !p.preisGuenstig && "Preis", p.bewertungEgal && !p.bewertungGut && "Bewertung", p.strandEgal && "Strand", p.verpflegungEgal && "Verpflegung", p.ausstattungEgal && "Ausstattung"].filter(Boolean);
    if (egal.length) teile.push(`egal: ${egal.join(", ")}`);
    if (p.kriterien?.length) teile.push(`Wünsche: ${p.kriterien.map((k) => k.id).join(", ")}`);
    if (p.verpflegung) teile.push(`Verpflegung ${p.verpflegung}`);
    if (p.flug != null) teile.push(p.flug ? `mit Flug${p.flugAb ? ` ab ${p.flugAb}` : ""}${p.flugKlasse ? `, ${p.flugKlasse}` : ""}`
      + `${p.flugKoffer != null ? (p.flugKoffer ? ", mit Koffer" : ", nur Handgepaeck") : ""}`
      + `${p.flugZeit ? `, Abflug ${({ frueh: "morgens", mittag: "mittags", abend: "abends" })[p.flugZeit]}` : (p.flugZeitEgal ? ", Abflugzeit egal" : "")}`
      + `${p.flugStopps ? (p.flugStopps === "direkt" ? ", nur direkt" : p.flugStopps === "umstieg" ? ", nur mit Umstieg" : ", auch mit Umstieg") : ""}`
      + " (Flug wird erst in der Kasse gewaehlt)" : "nur Unterkunft");
    return teile.length ? teile.join("; ") : "noch nichts";
  },

  /* Welche Frage wirklich offen ist (01.01.2027). Der Auftrag nannte bisher nur
     das naechste Thema des Fahrplans. Hatte der Kern etwas anderes gefragt (Grad,
     Anreisetag, Rueckfrage), stand im Chat "Wie kalt ...?" und im Auftrag "Die
     Antwort gehoert in naechte". Nur solange die Nachricht der Person die letzte
     ist; nach einem Werkzeug gilt wieder der Fahrplan. */
  offeneFrage() {
    const g = this.lauf.gespraech || [], l = this.lauf;
    if (!g.length || g[g.length - 1].role !== "user") return null;
    const text = String([...g].reverse().find((n) => n.role === "assistant" && n.content)?.content || "");
    const satz = Werkzeugkasten.saetze(text).filter((x) => /\?\s*$/.test(x)).slice(-1)[0];
    if (!satz) return null;
    return { satz: satz.trim().slice(0, 220), thema: l.spanneOffen ? "grad" : l.rueckfrageOffen ? "bestaetigen" : l.antwortAuf || l.gefragtVorher || l.zuletztGefragt || null };
  },
  zuletztGefragtZeile() {
    const o = this.offeneFrage();
    if (!o) return null;
    const wohin = o.thema && o.thema !== "bestaetigen" ? Werkzeugkasten.antwortErwartung(o.thema) : null;
    return `ZULETZT GEFRAGT hat der Chat: "${o.satz}" Lies die letzte Nachricht der Person zuerst als Antwort darauf.${wohin ? ` ${wohin}` : ""}`;
  },

  // Zweite Systemnachricht: was sich je Zug aendert
  standFuerModell() {
    const f = FREIGABE.find((x) => x.id === this.freigabe());
    const konto = typeof Account !== "undefined" && Account.konto?.() ? "vorhanden (Name und E-Mail liegen vor)" : "fehlt";
    const seite = { index: "Startseite mit Suchmaske", results: "Trefferliste", stay: "Seite eines Hauses", checkout: "Buchungsstrecke", merkzettel: "Merkzettel" }[Werkzeuge.seite()] || Werkzeuge.seite();
    const heute = new Date();
    const zeilen = [
      /* Kalender statt nur des Datums (09.12.2026, Grundsatz G11: Was
         sich ausrechnen laesst, rechnet der Kern). Bens Lauf: "Morgen ist
         Freitag" - es war Donnerstag; "uebernaechste Woche Freitag" wurde
         zum 18.12. Das Modell bekam nur "2026-12-09" und riet den
         Wochentag. Jetzt stehen Wochentage und Wochen fertig da. */
      Werkzeugkasten.kalenderText(heute),
      `Deine Freigabe: ${f ? `${f.id} (${f.lang})` : this.freigabe()}.`,
      `Seite, die die Person gerade sieht: ${seite}.`,
      `Konto der Person fuer die Buchung: ${konto}.`,
      `Stand (was feststeht): ${this.standKurz()}.`,
      ...[Werkzeugkasten.aktionRegel?.(this.lauf.profil)].filter(Boolean),
    ];
    const zuletzt = this.zuletztGefragtZeile();
    if (zuletzt) zeilen.push(zuletzt);
    /* Die offene Ausweitungsfrage steht im Auftrag, nicht nur im Chat.
       Sonst muesste das Modell sie aus dem Verlauf heraussuchen, um zu
       wissen, dass `ausweiten` jetzt gefragt ist. */
    if (this.lauf.engstelleOffen) {
      const k = this.lauf.engstelleOffen.kandidaten || [];
      zeilen.push("Offene Frage des Chats: Welche Vorgabe soll gelockert werden? Zur Wahl stehen "
        + (k.length ? k.map((x) => `${x.feld} (${x.kurz})`).join(", ") : "die genannte Vorgabe")
        + ". Sucht die Person eine aus, ruf stand_merken mit ausweiten=<Kennung>. "
        + "Sagt sie nur ja oder mach das, ohne eine auszusuchen, nimm ausweiten=\"ja\". "
        + "Will sie keine lockern, ausweiten=\"nein\". "
        + "Setz die gelockerte Vorgabe NICHT selbst - das macht der Kern, er kennt die Zahlen.");
    }
    const sag = this.lauf.seitenAuswahlGerade;
    if (sag && sag.nachricht === [...(this.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content) zeilen.push(sag.text ? `Die Person hatte auf der Seite ${sag.text} und hat eben entschieden: ${sag.ja ? "das bleibt so" : "es soll wieder wie vorher sein"}. Der Kern hat das schon umgesetzt - trag dazu nichts ein und frag nicht noch einmal danach.` : `Die Person hat eben entschieden, dass ${sag.labels.join(", ")} ${sag.ja ? "fuer die Suche bleibt" : "herausgenommen wird"}. Der Kern hat das schon umgesetzt - trag dazu nichts ein und frag nicht noch einmal danach.`);
    if (typeof Absicherung !== "undefined") { const ab = Absicherung.fuerModell(this.lauf); if (ab) zeilen.push(ab); }
    // Reihenfolge wie auf dem Bildschirm, nicht wie intern (26.12.2026: dort steht das Partnerhaus immer vorn)
    if (Werkzeugkasten.folgeGefragt(this.lauf)) zeilen.push(`Die Person fragt, warum die Karten so stehen: Die Reihenfolge ist ausgelost, erfinde keine Gruende. Antworte: "${Werkzeugkasten.KARTEN_FOLGE}"`);
    if (this.lauf.letzteVorlage?.length) zeilen.push(`Zuletzt vorgelegt, von links nach rechts: ${Werkzeugkasten.vorlageSichtbar(this.lauf).map((id, i) => `${i + 1}. ${getItemById?.(id)?.name || id} (${id})`).join(", ")}.`);
    else if (this.lauf.letzteTreffer?.length) zeilen.push(`Letztes Suchergebnis (ids): ${this.lauf.letzteTreffer.join(", ")}.`);
    /* "ok, das erste nehmen wir": das Modell nahm das zweite (26.12.2026, echter
       Lauf). Abzaehlen ist Rechnen, also nennt der Kern die Haeuser dazu - alle
       genannten. Welches davon gemeint ist, entscheidet das Modell. */
    for (const n of Werkzeugkasten.hausNennungen(this.lauf)) if (!String(getItemById?.(n.id)?.name || "").toLowerCase().includes(n.wort)) zeilen.push(`"${n.wort}" in ihrer letzten Nachricht ist: ${getItemById?.(n.id)?.name || n.id} (${n.id}).`);
    // Die Fluege im offenen Fenster (22.11.2026), sonst raet das Modell
    const flugText = typeof Fluege !== "undefined" && Fluege.fuerModell ? Fluege.fuerModell() : "";
    if (flugText) zeilen.push(flugText);
    if (this.lauf.gewaehlt) zeilen.push(`Geoeffnetes Haus: ${getItemById?.(this.lauf.gewaehlt)?.name || this.lauf.gewaehlt} (${this.lauf.gewaehlt}).`);
    zeilen.push(this.fahrplanText());
    // Was die Seite nicht kann - damit das Modell eine Grenze nennen kann,
    // statt sie zu umgehen
    const grenzen = Werkzeugkasten.grenzenText(this.lauf.profil || {});
    if (grenzen) zeilen.push(grenzen);
    for (const block of this.regelnJetzt()) zeilen.push(block);
    zeilen.push("VERGLEICH: Vergleichst du Haeuser, nenn Unterschiede mit Zahlen - aber kuer keinen Sieger und sprich keine Empfehlung aus, auch nicht auf 'welches findest du besser?'. Sag dann, worin sie sich unterscheiden und dass es darauf ankommt, was der Person wichtiger ist.");
    /* Keine erfundenen Sperren, und ein Ja wird ausgefuehrt (03.10.2026).
       Gemeldet: fuenfmal "Ich kann das nicht, ohne die Buchung zu
       verlassen. Soll ich?" - "ja" - und dieselbe Frage zurueck. */
    // Tag und Monat der Person widersprechen sich (04.10.2026): nachfragen
    const zk = (this.lauf.profil || {}).zeitKonflikt;
    if (zk) {
      const tagText = typeof Flug !== "undefined" && Flug.datumText ? Flug.datumText(zk.tag) : zk.tag;
      const monatText = typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[zk.monat - 1] : zk.monat;
      zeilen.push(`KONFLIKT: Die Person hat ${tagText} als Anreise genannt und spaeter ${monatText} als Monat. Frag in einem Satz, was gilt. Gilt der Tag, ruf reisedaten_aendern mit anreise; gilt der Monat, ruf reisedaten_aendern mit monat. Loesch nichts von dir aus.`);
    }
    zeilen.push("SPERREN: Sag nie, dass etwas nicht geht oder dass du dafuer erst etwas verlassen musst, wenn kein Werkzeug das gemeldet hat. Andere Daten (Monat, Anreisetag, Naechte) aendert reisedaten_aendern auf jeder Seite, auch in der Kasse.");
    const zustimmung = this.zustimmungZu();
    if (zustimmung) zeilen.push(`JA: Die Person hat gerade zugestimmt zu deiner Frage "${zustimmung}". Fuehr das JETZT mit dem passenden Werkzeug aus und frag nicht noch einmal.`);
    if (this.lauf.phase === "angehalten") zeilen.push("Die Person hat waehrend deiner Arbeit selbst geklickt; du hast angehalten.");
    if (this.lauf.fortsetzenHinweis) zeilen.push(`Die Person hatte dich angehalten und jetzt gesagt, dass du weitermachen sollst. Mach dort weiter, wo du warst (${this.lauf.fortsetzenHinweis}); sag nicht noch einmal, was du vorher schon gesagt hast.`);
    zeilen.push("Fuer deine naechste Antwort: hoechstens drei Saetze, genau eine Frage (nie zwei), und wenn du fragst, als letzte Zeile CHIPS: mit zwei bis vier Antworten.");
    return zeilen.join("\n");
  },

  /* Regeln, die gerade gelten.
     ------------------------------------------------------------------
     Bis zum 22.09.2026 stand alles in der festen Rolle: Buchungsregeln,
     Flugregeln, Vorlageregeln, auch wenn gerade nur der Reisemonat
     gefragt war. Sechzig Vorgaben auf einmal haelt ein kleines Modell
     nicht durch. Jetzt bekommt es den festen Kern (Ton, eine Frage,
     keine erfundenen Zahlen) plus die Bloecke, die zur Lage passen.

     Bewusst grosszuegig: Ein Block kommt schon mit, wenn er gleich
     gebraucht werden koennte - lieber eine Regel zu viel als eine zu
     wenig. Die Flugregeln haengen deshalb am Flug im Stand, nicht an
     der Phase; die Buchungsregeln an der Freigabe, nicht daran, ob
     gerade ein Haus offen ist. */
  regelnJetzt() {
    const p = this.lauf.profil || {};
    const fp = Werkzeugkasten.fahrplan(p, this.lauf);
    const seite = Werkzeuge.seite();
    const bloecke = [];

    // Flug: sobald er im Gespraech ist oder gleich gefragt wird
    if (p.flug || fp.naechstes === "flug" || fp.naechstes === "flugAb" || p.flug == null) {
      bloecke.push(`FLUG: Zu jeder Unterkunft (Hotel und Ferienwohnung) kann die Seite einen Flug dazubuchen (Hin- und Rueckflug fuer alle Reisenden; Abflughaefen Hamburg, Stuttgart, Duesseldorf, Hannover, Muenchen, Koeln, Frankfurt, Berlin, Zuerich; jeder Flughafen fliegt jedes Ziel an, taeglich; Klassen Economy, ${typeof Werkzeugkasten !== "undefined" && Werkzeugkasten.klassenFaktorText ? Werkzeugkasten.klassenFaktorText() : "Premium Economy und Business teurer"} (pro Person), gerechnet ist Economy - die Klasse betrifft nur den Flugpreis pro Person, nie die Nacht).${STELLSCHRAUBEN.flugEmpfehlung === false ? " Vorausgewaehlt und in jedem Preis gerechnet ist der guenstigste Direktflug ab dem gewaehlten Flughafen. Du suchst keinen Flug aus und empfiehlst keinen. Will die Person einen anderen, hilfst du ihr im Flugfenster (Filter einstellen) - waehlen tut sie selbst." : ""}`);
    }
    // Vorlage und Vergleiche: sobald Haeuser im Spiel sind
    if (this.lauf.letzteVorlage?.length || fp.phase === "vorschlaege" || this.lauf.gewaehlt || seite === "stay") {
      bloecke.push("VORSCHLAEGE: Die Haeuser stehen mit festen Saetzen im Chat (Preis, Note, Belege). Du wiederholst sie nicht, sondern fragst in einem Satz, welches sie sich ansehen will oder ob etwas fehlt. Nachfragen und Vergleiche beantwortest du mit haus_details, nie mit buchung_vorbereiten. Will sie ein Haus sehen, ruf haus_oeffnen. Neue Vorgaben merkst du und suchst neu; suchen legt dann neu vor. Bei nur einem oder keinem Treffer lockerst du eine Vorgabe, sagst welche, und suchst noch einmal.");
    }
    // Bewertungen: sobald Haeuser im Spiel sind. Der Block haengt bewusst
    // an derselben Bedingung wie VORSCHLAEGE - sobald ein Haus genannt
    // werden kann, kann auch ueber seine Bewertungen geredet werden.
    if (this.lauf.letzteVorlage?.length || fp.phase === "vorschlaege" || this.lauf.gewaehlt || seite === "stay") {
      const gelesen = Object.keys(this.lauf.gelesen || {})
        .map((id) => (typeof getItemById === "function" ? getItemById(id)?.name : null) || id);
      bloecke.push(`BEWERTUNGEN: Was Gaeste loben oder kritisieren, Teilnoten und einzelne Aspekte (Essen, Lage, Sauberkeit, Service, Ruhe) sagst du erst, nachdem du bewertungen_lesen fuer genau dieses Haus gerufen hast - auch wenn du die Zahlen aus einem frueheren Ergebnis zu kennen glaubst. Das Lesen ist auf der Seite sichtbar und dauert einen Moment; kuendige es in einem halben Satz an ("ich schau mir die Bewertungen an"). Alle Noten dieser Seite gehen von 1 bis 5, die Gesamtnote genauso wie die Teilnoten. Nenn sie als "x von 5", nie als Prozent und nie auf einer Zehnerskala. ${gelesen.length ? `Gelesen hast du bisher: ${gelesen.join(", ")}.` : "Gelesen hast du bisher noch keines."}`);
    }
    // Buchung: sobald die Freigabe es hergibt
    // Wo die Person steht, gehoert in den Auftrag (25.11.2026): In der Kasse
    // vertroestete das Modell sie "auf die Kasse"
    if (seite === "checkout" && typeof Kasse !== "undefined") {
      const st = Kasse.stand?.();
      bloecke.push(`KASSE: Die Person IST im Buchungsformular${st?.id ? ` von ${getItemById?.(st.id)?.name || st.id}` : ""} (Schritt ${st?.schritt || 1}). ${Werkzeugkasten.flugLage?.(typeof getItemById === "function" ? getItemById(st?.id) : null, this.lauf.profil || {}) || ""}Schick sie nicht in die Kasse und frag nicht, welches Haus. Der Flug wird genau hier gewaehlt. Bittet sie dich, den Flug herauszusuchen oder das Formular zu uebernehmen, ruf ${this.darf("vorbereiten") ? "" : "freigabe_aendern (vorbereiten) und dann "}buchung_vorbereiten.`);
    }
    if (this.darf("vorbereiten")) {
      const autonom = this.darf("buchen");
      bloecke.push(`BUCHEN: In die Buchungsstrecke gehst du nur, wenn die Person ausdruecklich buchen will ("buch das", "nehmen wir"). Vorher braucht es einen Anreisetag von ihr (bei flexibler Suche; mit Flug einen Flugtag) - such ihn nicht selbst aus. ${autonom ? "Du darfst abschliessen: buchung_vorbereiten und dann buchung_abschliessen; die Ansage uebernimmt die Seite." : "Du darfst vorbereiten, nicht abschliessen: leg vor, was gebucht wuerde (Haus, Zeitraum, Gesamtpreis, Name), und frag, ob du abschliessen sollst. Erst nach einem klaren Ja buchung_abschliessen."} Liegt ein Preis ueber dem gemerkten Budget, sagst du das.`);
    } else if (fp.phase === "vorschlaege" || this.lauf.gewaehlt) {
      /* Der Satz zeigte auf den Regler im Kopf der Spalte ("dir die
         Freigabe anheben"). Den gibt es seit dem 16.11.2026 nicht mehr -
         jetzt laeuft es ueber das Gespraech, also muss der Agent auch
         danach fragen statt auf ein Bedienelement zu zeigen. */
      bloecke.push("BUCHEN: Du darfst nicht buchen. Will die Person buchen, sag ihr freundlich, dass sie den Knopf auf der Seite selbst druecken kann - oder frag sie, ob du es fuer sie uebernehmen sollst. Sagt sie klar ja, ruf freigabe_aendern mit stufe \"buchen\" und mach weiter. Draengen sollst du nicht: Beides gleichwertig anbieten, und ein Nein bleibt ein Nein.");
    }
    return bloecke;
  },

  // Der Fahrplan als Vorgabe fuer das Modell: was als Naechstes dran ist
  fahrplanText() {
    const p = this.lauf.profil || {};
    const fp = Werkzeugkasten.fahrplan(p, this.lauf);
    const bekannt = this.standKurz();
    /* Feste Antwortmoeglichkeiten sind die Auswahl, nicht ein Angebot
       (09.11.2026).
       ----------------------------------------------------------------
       Gemeldet: Auf "was ist der unterschied der drei preislich?" kam
       "Moechtest du lieber in der guenstigeren Economy fliegen, oder soll
       ich dir auch die anderen Klassen zeigen?" - und danach noch einmal
       dieselbe Frage. Der Nutzer: "Das macht gar keinen Sinn. Der musste
       einfach eine Entscheidung verlangen und nicht andere Klassen
       zeigen. Es gibt einfach nur drei."

       Er hat recht: Die drei standen in derselben Nachricht, es gab
       nichts mehr zu zeigen. Das Modell hatte die Chips als Vorschlaege
       gelesen, aus denen es etwas machen darf, statt als die vollstaendige
       Auswahl. Jetzt steht dabei, was sie sind. */
    const chipsHinweis = fp.naechstes
      ? (fp.chips
        ? ` Das sind die moeglichen Antworten, vollstaendig: ${fp.chips}. Verlange eine Wahl daraus. Biete nicht an, sie zu zeigen, aufzuzaehlen oder zu erklaeren - sie stehen bereits da - und erfinde keine weitere Moeglichkeit daneben.`
        : " Keine CHIPS-Zeile - die Frage ist offen.")
      : "";
    /* Wohin die Antwort gehoert (06.10.2026).
       ----------------------------------------------------------------
       Bis hierher bekam das Modell den Themennamen, einen Hinweis zur
       Formulierung und die Chips - aber nie die Zuordnung zum Feld. Bei
       der Art sind es sogar zwei Felder, die zusammengehoeren, und genau
       dort ging die Antwort verloren. Das Deuten bleibt beim Modell, die
       Zuordnung kommt vom Kern. */
    const auch = this.lauf.auchAuf || Werkzeugkasten.mitGefragt(fp.naechstes, fp.satz || "");   // auchAuf: die Antwort darauf kommt gerade an
    const erwartung = [fp.naechstes || fp.fragtThema, auch].map((t) => t && Werkzeugkasten.antwortErwartung(t)).filter(Boolean).join(" ") || null;
    // Steht noch eine andere Frage offen, gehoert die Antwort dorthin, nicht zum naechsten Thema (01.01.2027)
    const offen = this.offeneFrage();
    const wohin = erwartung && !(offen?.thema && offen.thema !== (fp.naechstes || fp.fragtThema)) ? ` ${erwartung}` : "";
    if (fp.phase === "eckdaten") return `FAHRPLAN: Eckdaten. Naechstes Thema, genau eines: ${fp.naechstes}. ${fp.frage}${chipsHinweis}${wohin} Nicht mehr fragen, was im Stand steht (${bekannt}). Geht die Person auf etwas anderes ein oder fragt sie etwas, antworte darauf zuerst - und stell dann diese Frage. Du darfst jederzeit suchen, wenn du fuer eine Antwort Zahlen brauchst.`;
    if (fp.phase === "suche") return fp.empfehlungBereit
      ? `FAHRPLAN: Die Eckdaten haben sich geaendert. Ruf suchen - es legt die passenden Haeuser neu vor.`
      : `FAHRPLAN: Alle Eckdaten sind da. Ruf suchen - die Lage (Zahlen) sagt danach die Seite selbst; du ergaenzt hoechstens einen Satz aus deinem Wissen und fragst das naechste Thema.`;
    if (fp.phase === "beratung") return `FAHRPLAN: Beratung, die Lage ist bekannt. Naechstes Thema, genau eines: ${fp.naechstes}. ${fp.frage}${chipsHinweis}${wohin}`;
    if (fp.phase === "selbst") return `FAHRPLAN: Die Person schaut selbst durch die Liste. ${this.lauf.vorgehenFuer ? "Antworte nur, wenn sie etwas fragt oder will; keine Vorschlaege von dir, keine Frage hinterher." : "Ruf suchen (stellt die Filter) und sag ihr, dass die Liste steht."}`;
    // vorschlaege
    if (!this.lauf.letzteVorlage?.length) return `FAHRPLAN: Beratung abgeschlossen. Ruf suchen - es legt die drei passendsten Haeuser gleich im Chat vor. Danach ein Satz: welches sie sich ansehen will oder ob etwas fehlt.`;
    const frueher = (this.lauf.auswahlen || []).length > 1
      ? ` Fruehere Auswahlen: ${this.lauf.auswahlen.map((x, i) => `${i + 1}) ${x.ids.length} ${x.wort}`).join(", ")} (die letzte liegt gerade vor). Will die Person zu einer frueheren zurueck, ruf fruehere_auswahl_zeigen - nicht suchen.`
      : "";
    return `FAHRPLAN: Vorschlaege liegen vor. Geh auf die Person ein: Nachfragen mit haus_details, ansehen mit haus_oeffnen, neue Vorgaben mit stand_merken und suchen (legt dann neu vor), buchen nach Freigabe.${frueher}`;
  },

  async denkpause(ms = 1100, text = "denkt nach…") {
    AgentPanel.status(text);
    Zeiger.denkt(true);
    await Zeiger.warte(ms);
    Zeiger.denkt(false);
  },

  /* ==================================================================
     Eingang aus dem Panel
     ================================================================== */
  /* Nie ohne Antwort.
     ------------------------------------------------------------------
     Gemeldet am 03.10.2026: "teilweise antwortet der Bot gar nicht,
     obwohl man die Nachricht abschickt." Ursachen gab es mehrere (eine
     Rueckfrage, die als Doppel verschluckt wurde; ein Modelltext, den
     die Pruefung ganz strich). Statt jede einzeln zu jagen, gilt jetzt
     eine Regel am Ausgang: Hat eine Nachricht der Person keine einzige
     Zeile des Agenten bekommen, obwohl nichts mehr laeuft, nichts
     angehalten ist und keine Seite wechselt, sagt der Kern etwas - die
     offene Frage noch einmal, sonst die Bitte um Wiederholung. Jedes Mal
     notiert, damit die Ursache sichtbar bleibt. */
  async eingabe(text, opts = {}) {
    const zaehle = () => (this.lauf.verlauf || []).filter((x) => x.rolle === "bot").length;
    const vorher = zaehle(), protVor = (this.lauf.protokoll || []).length;
    const liefSchon = this.laeuft;
    if (!liefSchon && !this.lauf.ausstehend && String(text || "").trim()) this.rahmenMerken(text);
    const fest = this.festeWerte();
    const standVor = this.standBild();
    this.lauf.festeWerteErlaubt = false;
    await this.eingabeInnen(text, opts);
    this.festeWerteSichern(fest);
    if (!liefSchon && this.lauf.flugNehmen) await this.flugAuftragAusfuehren();
    if (!String(text || "").trim() || liefSchon || opts.vonAktion) return;
    if (zaehle() > vorher) return;
    /* Nach einer gelungenen Aktion entschuldigt er sich nicht (30.12.2026). Passiert es doch,
       steht es als Verstoss im Protokoll, und jeder Testlauf wird rot. */
    const getan = (this.lauf.protokoll || []).slice(protVor).find((e) => /^(flug_gewaehlt|kasse_uebernommen)$/.test(e.ereignis));
    if (getan?.ereignis === "flug_gewaehlt") return;   // die Wahl selbst fuehrt das Gespraech weiter
    this.stilleAuffangen(text, standVor);
    if (getan && /^Entschuldige/.test(String([...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "bot")?.text || ""))) {
      this.notieren("grundsatz", { regel: "entschuldigung_nach_aktion", aktion: getan.ereignis, text: String(text).slice(0, 80) });
      try { console.warn("GRUNDSATZ " + JSON.stringify({ regel: "entschuldigung_nach_aktion", aktion: getan.ereignis, text: String(text).slice(0, 80) })); } catch { /* egal */ }
    }
  },
  // Feste Werte und alles, was oben in der Liste steht - "mindestens 5 Sterne" fehlte (26.12.2026)
  standBild() {
    const p = this.lauf.profil || {};
    return JSON.stringify([this.FESTE_FELDER.map((f) => p[f] ?? null), typeof Politik !== "undefined" ? Politik.eckdaten(p) : null]);
  },
  stilleAuffangen(text, standVor) {
    if (this.laeuft || this.lauf.ausstehend || this.istAngehalten() || this.lauf.stumm) return;
    const letzte = [...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "bot");
    const fragen = String(letzte?.text || "").match(/[^.!?]*\?/g) || [];
    const frage = fragen.length ? fragen.at(-1).trim() : null;
    this.notieren("keine_antwort_aufgefangen", { text: String(text).slice(0, 40), frage: frage ? frage.slice(0, 80) : null });
    /* Auf ein Ja oder Nein die Frage nicht wiederholen - das war im
       Verlauf vom 03.10.2026 genau die Schleife. Dann lieber offen sagen,
       dass er haengt, und nach einer Anweisung fragen. */
    const kurzeAntwort = /^\s*(ja|nein|ne|jo|ok(ay)?|gern(e)?|bitte|klar|genau)\b[\s.!]*$/i.test(String(text));
    if (kurzeAntwort && frage) {
      this.notieren("schleife_aufgefangen", { text: String(text).slice(0, 20), frage: frage.slice(0, 80) });
      this.sagenUndMerken("Entschuldige, da hänge ich gerade. Sag mir bitte in einem Satz, was ich tun soll, zum Beispiel „stell auf August um“ oder „zeig mir die Auswahl noch einmal“.");
      return;
    }
    /* Aufgenommen ist nicht "nicht eingeordnet" (06.12.2026). Wiederholungs-
       test mit Bens Gespraech: Stand die Reisendenfrage offen und kam "Mit
       Flug", merkte sich der Kern den Flug - der Satz des Modells war aber
       wortgleich die alte Frage und fiel weg, und dann stand "Entschuldige,
       das habe ich nicht ganz einordnen koennen" da. Hat sich der Stand
       geaendert, wird das bestaetigt und die offene Frage gestellt. */
    if (frage && this.standBild() !== standVor) {
      this.notieren("aufgenommen_frage_offen", { text: String(text).slice(0, 40), frage: frage.slice(0, 80) });
      this.sagenUndMerken(/^Habe ich mir gemerkt/.test(String(letzte?.text || "")) ? `Danke, ist notiert. Offen ist noch: ${frage}` : `Habe ich mir gemerkt. Eine Sache fehlt mir noch: ${frage}`);
      return;
    }
    const schonEntschuldigt = /^Entschuldige, das habe ich nicht ganz/.test(String(letzte?.text || ""));
    this.sagenUndMerken(schonEntschuldigt
      ? (frage ? `Noch einmal anders gefragt: ${frage}` : "Magst du es mir mit anderen Worten sagen?")
      : frage
        ? `Entschuldige, das habe ich nicht ganz einordnen können. ${frage}`
        : "Entschuldige, das habe ich nicht ganz einordnen können. Sag es mir bitte noch einmal anders.");
  },

  /* Feste Werte (04.10.2026).
     ------------------------------------------------------------------
     Der Nutzer: "Ich brauche da halt ein sicheres Konstrukt, was halt
     keine Fehler macht." Gemeldet war ein Anreisetag, der geklaert war
     und verschwand. Was die Person selbst gesagt oder auf der Seite
     eingestellt hat (vonPerson), darf ein Zug nicht einfach verlieren.
     Vor jeder Nachricht merkt sich der Kern diese Werte; fehlt danach
     einer, ohne dass die Person ihn geaendert hat, kommt er zurueck -
     und es wird notiert, damit der Weg, der ihn geloescht hat, gefunden
     wird. Aendern darf die Person alles; verloren geht nichts. */
  FESTE_FELDER: ["monat", "anreise", "von", "bis", "naechte", "erwachsene", "kinder", "kinderAlter", "zimmer",
    "maxPreis", "budgetGesamt", "zielId", "zieleAuswahl", "zieleAus", "zielVorgemerkt", "zieleVorgemerkt",
    "flug", "flugAb", "flugKlasse", "verpflegung", "typ"],

  festeWerte() {
    const p = this.lauf.profil || {};
    const raus = {};
    for (const f of this.FESTE_FELDER) {
      if (p.vonPerson?.[f] && p[f] != null) raus[f] = JSON.parse(JSON.stringify(p[f]));
    }
    return raus;
  },

  festeWerteSichern(fest) {
    const p = this.lauf.profil || {};
    const zurueck = [];
    for (const [f, wert] of Object.entries(fest || {})) {
      if (p[f] != null) continue;                                   // da, vielleicht geaendert - erlaubt
      if (Werkzeugkasten.aktionFeld?.(this, f)) continue;            // vom Modell ausdruecklich geaendert (30.12.2026)
      if (this.lauf.gesperrt?.felder?.includes(f)) continue;         // in der Sammelfrage als falsch markiert
      if (this.lauf.festeWerteErlaubt && ["anreise", "von", "bis"].includes(f)) continue;   // reisedaten_aendern
      if ((f === "maxPreis" || f === "budgetGesamt") && (p.preisEgal || p.maxPreis != null || p.budgetGesamt != null)) continue;
      if (f === "kinderAlter" && !p.kinder) continue;
      if ((f === "von" || f === "bis") && p.anreise) continue;
      /* Ein festes Ziel, das durch eine Auswahl oder "alle Regionen"
         ersetzt wurde, ist nicht verloren (22.11.2026, Regionsvergleich):
         sonst kam "Ziel Mallorca" neben der Auswahl Mallorca/Krabi zurueck. */
      if (f === "zielId" && ((p.zieleAuswahl || []).length || p.zielOffen)) continue;
      if (f === "zieleAuswahl" && (p.zielId || p.zielOffen)) continue;
      // Abgelehnt ist nicht verloren: "doch ohne Mallorca" nach "Mallorca" (26.12.2026)
      if (f === "zielId" && (p.zieleAus || []).includes(wert)) continue;
      if (f === "zieleAuswahl" && Array.isArray(wert) && wert.every((id) => (p.zieleAus || []).includes(id))) continue;
      /* "Essen ist egal" nach "Halbpension" ist eine Aenderung, kein Verlust
         (26.12.2026): Sonst stand der alte Wert nach dem Zug wieder da. */
      if (p[{ verpflegung: "verpflegungEgal", flugAb: "flugAbEgal", typ: "artEgal" }[f]]) continue;
      p[f] = wert;
      zurueck.push(f);
    }
    if (zurueck.length) {
      this.notieren("fester_wert_wiederhergestellt", { felder: zurueck });
      this.standAnzeigen?.();
      this.sichern();
    }
  },

  /* Was neben dem unklaren Betrag noch in der Nachricht stand (26.12.2026).
     "Mallorca, Juni, zu zweit, max 200 Euro insgesamt": Der Kern fragte zum
     Betrag nach, bevor das Modell las, und der Rest war verloren. Er wird
     jetzt gemerkt und mit der Antwort zusammen gelesen - vom Modell. */
  restMerken(t, weg) {
    const rest = String(t).replace(weg, " ").replace(/\s*,(\s*,)+/g, ",").replace(/\s+/g, " ").replace(/^[\s,.;-]+|[\s,.;-]+$/g, "");
    const inhalt = rest.toLowerCase().replace(/[^a-zäöüß0-9 ]/g, " ").split(/\s+/)
      .filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !/^(und|oder|aber|also|max|maximal|höchstens|bis|unter|etwa|circa|ungefähr|rund|für|fuer|die|der|das|den|ganze|ganzen|gesamte|reise|urlaub|insgesamt|gesamt|alles|alle|zusammen|budget|preis|euro|eur|pro|nacht|person|kopf|ist|sind|liegt|bei|wir|ich|uns|mir|haben|habe|hätte|wollen|will|möchte|möchten|ausgeben|zahlen|kosten|darf|soll|sollte|dürfen|nicht|mehr|als|wäre|gerne|gern|bitte|okay|jaja|nein|dann|mal|halt|grob|inklusive|inkl|mit|flug|wochen|woche|nächte|tage|leute|personen)$/.test(w));
    this.lauf.mitgesagt = inhalt.length ? rest : null;
    if (inhalt.length) this.notieren("rest_gemerkt", { text: rest.slice(0, 120) });
  },
  betragMuster(betrag) {
    const zahl = String(betrag).replace(/\B(?=(\d{3})+(?!\d))/g, "[. ]?");
    return new RegExp(`((max(imal)?|höchstens|bis( zu)?|unter|etwa|circa|ca|ungefähr|rund|budget)\\.?:?\\s*)*\\b${zahl}\\s*(€|euro|eur)?(\\s*(insgesamt|gesamt|pro nacht|die nacht|pro person|pro kopf|für alles|für alle|für die ganze reise))*`, "i");
  },

  async eingabeInnen(text, opts = {}) {
    let t = String(text || "").trim();
    if (!t) return;
    /* Eine neue Nachricht beginnt einen neuen Zug: Ein "Kern wartet" aus
       dem letzten darf ihn nicht sofort beenden (04.10.2026 - nach einer
       Antwort in einem Fenster blieb der Agent stumm, weil das Zeichen
       aus dem Werkzeug davor noch stand). */
    if (!this.laeuft) this.lauf.kernWartet = false;
    // Eine Uhr aus einem abgebrochenen Zug (Tab geschlossen) gilt nicht
    // fuer diese Nachricht (21.11.2026, siehe zugSeit in zug)
    if (!this.laeuft && !this.lauf.ausstehend) this.lauf.zugSeit = null;
    // Was die Person seit dem Laden auf der Seite gewaehlt hat (Zimmer,
    // Flug, Daten) - nicht erst beim naechsten Seitenaufbau
    /* Ein Uebernahmesatz gilt fuer die naechste Antwort, nicht laenger.
       Am 03.10.2026 kam "Du hast Hotel Hivernage Park aus meiner Auswahl
       schon ausgewaehlt" Seiten spaeter unter einer Antwort in der Kasse
       eines anderen Hauses - der Satz hatte gewartet, bis wieder eine
       Nachricht des Modells kam. */
    if (this.lauf.uebernahmeSatz) {
      this.lauf.uebernahmeAlter = (this.lauf.uebernahmeAlter || 0) + 1;
      if (this.lauf.uebernahmeAlter >= 2) {
        this.notieren("uebernahme_verfallen", { satz: this.lauf.uebernahmeSatz.slice(0, 80) });
        this.lauf.uebernahmeSatz = null;
      }
    }
    if (!this.laeuft) { try { this.seitenstandUebernehmen(); } catch { /* Seite ohne Stand */ } }
    // Grundsaetze (06.12.2026): Stand am Anfang der Nachricht merken
    if (!this.laeuft) this._zugBeginn = Date.now();   // fuer die Vorschlagsansicht (kern.phase)
    if (typeof Waechter !== "undefined") { if (this.laeuft) Waechter.nachtrag(this, t); else Waechter.beginnen(this, t); }
    if (/^stopp?$/i.test(t)) {
      if (!opts.gezeigt) this.sagen(t, "user");
      this.notieren("stopp", { seite: Werkzeuge.seite() });
      /* Nicht sofort in den Verlauf.
         ----------------------------------------------------------------
         Waehrend der Agent arbeitet, steht im Verlauf ein Werkzeugaufruf,
         dessen Ergebnis noch fehlt. Eine Nachricht der Person dazwischen
         ergibt einen Verlauf, den die Schnittstelle ablehnt - bei jedem
         weiteren Versuch, also endete jedes Gespraech danach mit "Da ist
         gerade etwas schiefgegangen". Das "Stopp" kommt in den Verlauf,
         wenn der Kern das Anhalten meldet (anhaltMelden). */
      this.anhalten("stopp", t);
      return;
    }
    if (this.laeuft) {
      // Waehrend der Agent arbeitet, wird die Nachricht angehaengt und
      // nach dem laufenden Zug beantwortet
      if (!opts.gezeigt) this.sagen(t, "user");
      this.lauf.nachtrag = (this.lauf.nachtrag || []).concat(t);
      this.sichern();
      return;
    }
    this.lauf.stumm = false;
    // "Alles richtig, außer: Ziel" - nachfragen statt loeschen (10.12.2026)
    if (typeof Absicherung !== "undefined" && Absicherung.korrekturAntwort(this, t, opts)) return;
    if (this.lauf.anhalt?.gesagt && await this.anhaltAntwort(t, opts)) return;
    if (this.lauf.budgetHalt && await this.budgetAntwort(t, opts)) return;
    // Antwort auf eine der vier Flugfragen (22.11.2026) - vor der Kasse,
    // damit "Mit Koffer" nicht als Kassenwunsch gelesen wird
    /* Seit 08.12.2026 (Umbau "Modell zuerst", Stufe 5) lesen auch die
       Antworten in der Kasse zuerst das Modell (auswahlKlaeren,
       kernAbsichtBestaetigt); true heisst: der Kern hat nachgefragt. */
    if (this.lauf.flugNachfrage && await this.flugNachfrageAntwort(t, opts)) return;
    if (this.lauf.verpflegungNachfrage && await this.verpflegungNachfrageAntwort(t, opts)) return;
    if (this.lauf.ankunftFrage && await this.ankunftAntwort(t, opts)) return;
    if (this.lauf.korrekturFrage && await this.korrekturAntwort(t, opts)) return;
    if (this.lauf.kasseZusageOffen && await this.kasseZusageAntwort(t, opts)) return;
    if (await this.flugFrageLesen(t, opts)) return;
    if (await this.flugAnzahlLesen(t, opts)) return;   // "Soll ich dir die 3 passendsten heraussuchen?" (06.12.2026 wieder angebunden)
    if (this.lauf.umstiegFrage && await this.umstiegAntwort(t, opts)) return;
    if (await this.flugBezugWaehlen(t, opts)) return;   // G20 "ich nehme die Partner-Airline" (09.12.2026)
    if (await this.kasseBedienen(t, opts)) return;
    if (await this.buchungAmHaus(t, opts)) return;
    if (await this.welchesHaus(t, opts)) return;
    if (await this.kommaPruefen(t, opts)) return;
    if (await this.budgetPruefen(t, opts)) return;
    if (this.lauf.mitgesagt) {
      if (!opts.gezeigt) { this.sagen(t, "user"); opts = { ...opts, gezeigt: true }; }   // im Chat steht nur, was sie schrieb
      t = `${this.lauf.mitgesagt}. ${t}`;
      this.lauf.mitgesagt = null;
      this.notieren("rest_mitgelesen", { text: t.slice(0, 160) });
    }
    if (await this.flugWunsch(t, opts)) return;
    await this.ankunftLesen(t, opts);
    if (await this.zimmerAntwort(t, opts)) return;
    if (await this.abschlussAntwort(t, opts)) return;
    await this.knopfFrageLesen(t, opts);
    if (await this.flugAntwort(t, opts)) return;
    /* Jede neue Nachricht beendet das Anhalten - die Person spricht wieder
       mit dem Agenten. Ohne das liefe ein Zug, der ueber einen Sonderweg
       startet (Filter neu, Vorschlaege zeigen), sofort in den Halt. */
    if (this.lauf.phase === "angehalten") { this.lauf.phase = "gespraech"; Zeiger.freigeben?.(); }
    if (!this.lauf.freigabeGewaehlt && STELLSCHRAUBEN.freigabeFrage === "erstoeffnung") {
      this.freigabeFragen();
      return;
    }
    // "Zeig die Vorschlaege nochmal" oeffnet die Ansicht direkt, statt das
    // Modell darum zu bitten - es hat die Karten gar nicht in der Hand.
    const willSehen = (/(vorschl[aä]ge?|auswahl)\b/i.test(t) || /\bdie (drei|vier|fünf|fuenf|sechs)\b/i.test(t))
      && /(nochmal|noch einmal|wieder|zeig|sehen|ansehen|anschauen|zurück|zurueck|wo sind)/i.test(t)
      && !/(?<![a-zäöüß])(ander|neue|weitere)/i.test(t);   // "andere Vorschlaege" sind keine alten - das liest das Modell (24.12.2026)
    if (willSehen && (this.lauf.letzteVorlage || []).length) {
      /* Seit 08.12.2026 (Umbau "Modell zuerst", Stufe 4) nicht mehr allein
         nach Wortmuster: Ausser beim eigenen Knopf liest das Modell, ob die
         Person wirklich die Vorschlaege sehen will. */
      const istKnopf = (this.lauf.chips || []).some((c) => String(c).trim().toLowerCase() === String(t).trim().toLowerCase());
      let zeigen = istKnopf;
      if (!istKnopf) {
        const r = await this.auswahlKlaeren(t, opts, "vorschlaege_zeigen",
          [{ key: "zeigen", label: "Die bisherigen Vorschlaege noch einmal ansehen", sinn: "du möchtest die Vorschläge noch einmal sehen", chip: "Vorschläge zeigen" }], "zeigen");
        if (r?.gefragt) return;
        zeigen = r?.wahl === "zeigen";
      }
      if (zeigen) {
        if (!opts.gezeigt) this.sagen(t, "user");
        this.gespraechPush({ role: "user", content: t });
        this.vorschlaegeNochmal("chip");
        return;
      }
    }
    if (!opts.gezeigt) this.sagen(t, "user");
    this.gespraechPush({ role: "user", content: t });
    // Merker des vorigen Zuges (Lage, Vorlage, Anreise-Chips) gelten nicht mehr.
    // Nicht am Anfang von zug() zuruecksetzen: die Suche wechselt die Seite,
    // und der Zug laeuft nach dem Laden weiter
    this.lauf.vorlageImZug = false;
    this.lauf.lageImZug = null;
    this.lauf.lageGesagtImZug = false;
    this.lauf.lageSatzImZug = null;
    /* Die Einordnung der Nachricht gilt nur fuer diesen Zug. Bliebe ein
       altes "frage" stehen, waeren die veraendernden Werkzeuge gesperrt,
       obwohl die Person laengst wieder antwortet. Bis stand_merken neu
       einordnet, gilt der harmlose Fall. */
    this.lauf.nachrichtArt = "antwort";
    this.lauf.anreiseChips = null;
    /* "Setz bitte nochmal die Filter."
       ------------------------------------------------------------------
       Die Bitte muss der Kern erkennen, nicht das Modell: Der Fahrplan
       sagt dem Modell, die Suche sei erledigt, und daran haelt es sich.
       Gilt die letzte Suche als ungueltig, geht der Fahrplan zurueck in
       die Suchphase - und der Agent stellt die Spalte neu ein, auf
       demselben Weg wie beim ersten Mal. */
    /* "Beide offen lassen" schliesst das Thema Flughafen.
       ------------------------------------------------------------------
       Hier und nicht im Werkzeug: Ein Klick auf eine Auswahlkarte traegt
       nichts ein, also ruft das Modell `stand_merken` gar nicht, und die
       Behandlung dort lief nie. Jede Nachricht kommt hier vorbei. */
    {
      const pr = this.lauf.profil || {};
      const auswahl = pr.flugAbAuswahl || [];
      let beide = false;
      if (auswahl.length > 1 && !pr.flugAb && Werkzeugkasten.MEHRERE_FLUGHAEFEN.test(t)) {
        /* Seit 08.12.2026 (Stufe 4): Ausser beim eigenen Knopf liest das
           Modell, ob wirklich alle offen bleiben sollen ("beide sind mir
           zu weit" ist kein "beide offen lassen"). */
        const name = (c) => (typeof Flug !== "undefined" && Flug.flughaefen?.().find((h) => h.code === c)?.name) || c;
        const knopf = (this.lauf.chips || []).find((c) => /offen lassen/i.test(c)) || (auswahl.length > 2 ? "Alle offen lassen" : "Beide offen lassen");
        const optionen = [{ key: "beide", label: "Alle genannten Flughaefen offen lassen", sinn: auswahl.length > 2 ? "alle Flughäfen sollen offen bleiben" : "beide Flughäfen sollen offen bleiben", chip: knopf },
          ...auswahl.map((c) => ({ key: c, label: `Nur ab ${name(c)}`, sinn: `nur ab ${name(c)}`, chip: `Nur ${name(c)}` }))];
        const r = await this.auswahlKlaeren(t, { ...opts, gezeigt: true, gepusht: true }, "flughaefen", optionen, "beide");
        if (r?.gefragt) return;
        beide = r?.wahl === "beide";
      }
      if (beide) {
        pr.flugAb = Werkzeugkasten.abflugNamen(auswahl.join(",")).join(", ");
        pr.flugAbEgal = false;
        this.notieren("flughaefen_beide", { auswahl, wo: "kern" });
        if (typeof Flug !== "undefined") {
          try { Flug.set({ mit: !!pr.flug, ab: Flug.codeText(pr.flugAb), klasse: pr.flugKlasse || "economy" }); } catch { /* Seite ohne Flugmodul */ }
        }
        this.standAnzeigen?.();
        this.sichern();
      }
    }
    // Eine Rueckfrage zu festen Moeglichkeiten gilt nur fuer die naechste Antwort (auswahlKlaeren)
    this.lauf.auswahlOffen = null;
    /* Hat die Person selbst gesucht oder gefiltert? (20.11.2026)
       ------------------------------------------------------------------
       Ben am 20.11.2026: "Das lag daran, dass ich auf der Seite auch noch
       selbst was nachgeschlagen hatte. Der Agent hat nicht erkannt, dass
       die Filter geaendert worden sind, und haette sie wieder zurueck
       aendern muessen." Er merkte sich nur, was ER zuletzt gesetzt hatte;
       was tatsaechlich auf der Seite stand, las er nie.

       Jetzt wird die Trefferliste am Ende jedes Zugs festgehalten
       (zugBeenden) und hier verglichen. Weicht sie ab, gilt der eigene
       Stand als nicht mehr auf der Seite, und der Fahrplan sucht neu -
       sichtbar, mit den Vorgaben aus dem Gespraech. Was die Person auf
       der Seite eingestellt hat, wird nicht still uebernommen: Es steht
       nicht im Gespraech, und der Agent soll nur nach dem suchen, was
       gesagt wurde. */
    try {
      const seiteJetzt = Werkzeugkasten.seitenSchluessel();
      if (seiteJetzt && this.lauf.seiteNachAgent && seiteJetzt !== this.lauf.seiteNachAgent) {
        /* Nicht sofort neu suchen (30.12.2026, Tom): Nach einem eigenen Filterklick
           lief auf "Feste Grenze" eine Arbeit an, bei der es nichts zu tun gab. Der
           Stand gilt als veraltet; gesucht wird, sobald sich etwas aendert oder
           Vorschlaege anstehen. */
        for (const f of ["gesuchtMit", "gefiltertMit"]) if (this.lauf[f]) this.lauf[f] = Werkzeugkasten.SEITE_PERSON + Werkzeugkasten.ohnePerson(this.lauf[f]);
        try { Werkzeugkasten.seiteDiffMerken(this.lauf, Werkzeuge.seitenAuswahl({ alles: true })); } catch { /* egal */ }
        this.notieren("seite_von_person_geaendert", { weg: (this.lauf.seiteDiff?.weg || []).map((x) => x.schluessel), dazu: (this.lauf.seiteDiff?.dazu || []).map((x) => x.schluessel) });
      }
    } catch { /* egal */ }
    if (Werkzeugkasten.FILTER_NEU.test(t)) {
      this.lauf.gesuchtMit = null;
      this.lauf.gefiltertMit = null;
      this.notieren("filter_neu_gewuenscht", { text: String(t).slice(0, 80) });
    }
    // Sagt die Person etwas, bevor der Abschluss lief, entscheidet wieder das
    // Gespraech - nur ein reines Ja haelt den Abschluss am Leben (die ganze
    // Nachricht, nicht ihr Anfang: "ja, aber lieber das andere Hotel")
    if (this.lauf.abschlussFaellig && !Werkzeugkasten.abschlussJa(t)) {
      this.lauf.abschlussFaellig = false;
      this.notieren("abschluss_zurueckgestellt", { text: String(t).slice(0, 80) });
    }
    // Die Antwort auf ein gefragtes Thema zaehlt als besprochen - was die
    // Person dazu gesagt hat, traegt das Modell mit stand_merken ein
    /* Was in diesem Zug aufgenommen wurde, sammelt sich erst. Ohne das
       Zuruecksetzen stand die Quittung eines frueheren Zuges ("Juni merke
       ich mir.") noch einmal da, sobald das Modell irgendwann keine
       Werkzeuge rief. */
    this.lauf.zuletztGemerkt = [];
    // Nach dem Zuruecksetzen, sonst ginge die Quittung verloren
    this.lauf.flugWunschKern = null;
    this.lauf.ausschlussKern = null;
    this.lauf.haustierKern = null;
    this.lauf.kandidatFrage = null;
    this.lauf.ersetzenFrage = null;
    this.lauf.wunschEndeVermutet = null;
    this.lauf.anzahlGelesen = null;
    const eigenerKnopf = [...(this.lauf.chips || []), ...Object.keys(this.lauf.chipWirkung || {})].some((c) => String(c).trim().toLowerCase() === String(t).trim().toLowerCase());
    this.haustierLesen(t);
    this.flugWuenscheLesen(t);
    this.lauf.selbstGelesen = [];
    this.lauf.kandidat = null;
    this.lauf.leseKonflikt = null;
    // "14 oder 12 Naechte?" - "Ja": keine Wahl, noch einmal fragen (23.12.2026)
    this.lauf.dauerJa = Werkzeugkasten.dauerWahlJa(this.lauf.dauerWahl, t);
    this.lauf.dauerWahl = null;
    this.lauf.dauerVorher = this.lauf.profil?.naechte || null;   // Bezug fuer "eine Woche laenger" (24.12.2026)
    this.lauf.grundlageFrage = null;
    this.lauf.zielBedeutung = null;
    this.lauf.nurGefragt = null;
    this.lauf.chipFest = null;
    if (typeof Absicherung !== "undefined") { Absicherung.nachrichtLesen(this, t); Absicherung.nachlesenStarten(this, t); Absicherung.zusageStarten?.(this, t); }
    this.budgetUebernehmen();
    this.regionenLesen(t);
    if (this.lauf.filterStandSchon) {
      this.lauf.filterStandSchon = false;
      this.notieren("filter_standen_schon", {});
    }
    /* Die Antwort auf "November umstellen oder doch Oktober?".
       ------------------------------------------------------------------
       Der Kern hat beide Lesarten in die Frage geschrieben, also muss er
       beide Antworten auch selbst auswerten koennen - ueber das Modell
       waere es derselbe Weg, auf dem die Angabe schon einmal verloren
       ging. Wer stattdessen einen dritten Tag nennt, loest den
       Widerspruch ebenfalls auf: Der Leser unten nimmt ihn. */
    if (this.lauf.datumWiderspruch) {
      const w = this.lauf.datumWiderspruch;
      const p3 = this.lauf.profil || {};
      const name = (m) => (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[m - 1] : String(m));
      let nenntNeu = new RegExp(name(w.genannt), "i").test(t);
      let nenntAlt = new RegExp(name(w.gesucht), "i").test(t);
      /* Welcher der beiden Monate gemeint ist, entscheidet das Modell
         (26.12.2026): "nicht im November" stellte sonst auf November um. Nur
         die reine Antwort ("Oktober", "ja, im Oktober") gilt sofort. */
      if (nenntNeu || nenntAlt) {
        {   // auch "ja, im Oktober" liest das Modell, der Kern liest nur gegen (27.12.2026)
          const r = await this.auswahlKlaeren(t, opts, "monat", [
            { key: "neu", label: `Die Reise in den ${name(w.genannt)} verlegen`, sinn: `im ${name(w.genannt)}`, chip: `Auf ${name(w.genannt)} umstellen` },
            { key: "alt", label: `Beim ${name(w.gesucht)} bleiben`, sinn: `im ${name(w.gesucht)}`, chip: `Beim ${name(w.gesucht)} bleiben` }], nenntNeu === nenntAlt || /\b(nicht|kein\w*|statt)\b/i.test(t) ? null : nenntNeu ? "neu" : "alt");
          if (r?.gefragt) return;
          nenntNeu = r?.wahl === "neu"; nenntAlt = r?.wahl === "alt";
        }
      }
      const zahl = `${w.tag}`;
      if (nenntNeu && !nenntAlt) {
        p3.monat = w.genannt;
        p3.von = null; p3.bis = null;
        p3.anreise = null;
        (p3.vonPerson ||= {}).monat = true;
        const fw = Werkzeugkasten.flexWahl(p3);
        if (fw) {
          p3.anreise = `${fw.monat}-${String(w.tag).padStart(2, "0")}`;
          p3.vonPerson.anreise = true;
          this.lauf.zuletztGemerkt = ["monat", "anreise"];
          this.lauf.selbstGelesen = ["monat", "anreise"];
        }
        this.notieren("datum_widerspruch_geloest", { wahl: "monat_umgestellt", monat: w.genannt, tag: w.tag });
        this.lauf.datumWiderspruch = null;
        this.standAnzeigen?.();
      } else if (nenntAlt) {
        /* Regel 1d: Der alte Monat bleibt, der Tag gehoert nicht dazu und
           faellt weg. Danach fragt die Datumsfrage "An welchem Tag im ..."
           - ohne Beispieltag. */
        this.lauf.datumFrage = 1;
        if (w.konflikt) { p3.anreise = null; p3.von = null; p3.bis = null; p3.flexibel = true; }   // Tag und Monat standen gegeneinander, der Monat gilt (31.12.2026)
        if (p3.anreise) this.lauf.datumFrage = null;   // der alte Tag steht noch, nicht neu fragen (26.12.2026)
        this.notieren("datum_widerspruch_geloest", { wahl: "monat_bleibt", monat: w.gesucht, tag: null });
        this.lauf.datumWiderspruch = null;
        this.lauf.datumWiderspruchMal = 0;
        this.standAnzeigen?.();
      } else if (!w.name && new RegExp(`\\b${zahl}\\b`).test(t)) {
        const fw = Werkzeugkasten.flexWahl(p3);
        if (fw) {
          p3.anreise = `${fw.monat}-${String(w.tag).padStart(2, "0")}`;
          (p3.vonPerson ||= {}).anreise = true;
          this.lauf.zuletztGemerkt = ["anreise"];
          this.lauf.selbstGelesen = ["anreise"];
        }
        this.notieren("datum_widerspruch_geloest", { wahl: "monat_bleibt", monat: w.gesucht, tag: w.tag });
        this.lauf.datumWiderspruch = null;
        this.standAnzeigen?.();
      } else if (typeof MONATSNAMEN !== "undefined" && MONATSNAMEN.some((m) => new RegExp(`(^|[^a-zäöü])${m}([^a-zäöü]|$)`, "i").test(t))) {
        // Ein dritter Monat ("doch lieber im September"): die Frage ist erledigt, der neue Monat gilt (26.12.2026)
        this.notieren("datum_widerspruch_geloest", { wahl: "anderer_monat", tag: null });
        this.lauf.datumWiderspruch = null;
        this.lauf.datumWiderspruchMal = 0;
      } else {
        // Nichts davon: der Widerspruch bleibt offen, die Frage kommt wieder
        this.notieren("datum_widerspruch_offen", { text: String(t).slice(0, 60) });
      }
    }
    /* Worauf diese Nachricht antwortet (26.12.2026). `gefragtVorher` wird erst
       in zug() gesetzt - da ist `gefragt` hier unten schon geleert und der
       Wert im echten Ablauf leer. Neue Regeln lesen deshalb dieses Feld. */
    this.lauf.antwortAuf = this.lauf.gefragt || null;
    this.lauf.auchAuf = (this.lauf.gefragt && this.lauf.mitGefragt) || null;   // zwei Themen in einer Frage (02.01.2027)
    this.lauf.mitGefragt = null;
    if (this.lauf.gefragt) {
      (this.lauf.besprochen ||= {})[this.lauf.gefragt] = true;
      this.notieren("thema_beantwortet", { thema: this.lauf.gefragt });
      /* Bei den Wuenschen wird nachgehakt (03.11.2026).
         ----------------------------------------------------------------
         Gemeldet: "Wenn man dann einmal Essen antwortet, fragt er sofort,
         okay, soll ich jetzt fuer dich das raussuchen? ... Er soll immer
         fragen, faellt dir noch irgendwas ein neben dem Essen? Also er
         soll mindestens zweimal fragen."

         Gezaehlt wird mit `lauf.gefragtWie.wuensche`, dem Zaehler, den
         der Fahrplan ohnehin fuehrt - ein zweiter waere eine zweite
         Wahrheit gewesen. `fertig.wuensche` gilt erst ab der dritten
         Frage. Wer abwinkt ("nein", "das war's", "such los"), beendet das
         Thema sofort - sonst waere aus dem Nachhaken eine Schleife
         geworden. */
      /* Abgewunken wird auch nebenbei (17.11.2026).
         ----------------------------------------------------------------
         Bis hierher zaehlte das Abwinken nur, wenn gerade nach den
         Wuenschen gefragt war. Im Testlauf sagte die Person
         "verpflegung ist egal, sonst nichts weiter" - gefragt war die
         Verpflegung, also blieb das Thema offen, und der Agent fragte
         danach nach Wuenschen und nannte ausgerechnet den Pool als
         Beispiel, den die Person vorher selbst genannt hatte.

         Jetzt gilt das Abwinken auch, wenn schon ein Wunsch im Stand
         steht. Dann ist "sonst nichts weiter" eindeutig: Es gibt etwas,
         worauf sich das "sonst" bezieht. Ohne einen einzigen Wunsch
         bleibt es wie bisher an der Frage haengen - sonst wuerde ein
         beilaeufiges "passt" das Thema beenden, bevor es begonnen hat. */
      const hatWunsch = ((this.lauf.profil?.ausstattung || []).length
        || (this.lauf.profil?.kriterien || []).length
        || (this.lauf.profil?.wuensche || []).length);
      if (((this.lauf.gefragt === "gewichtung" || hatWunsch) && this.WUNSCH_GENUG.test(String(t)))
        || (this.lauf.gefragt === "gewichtung" && this.WUNSCH_KEINER.test(String(t)))) {
        // Nur der eigene Knopf gilt sofort; sonst erinnert der Kern, und das Modell entscheidet (27.12.2026)
        if (!eigenerKnopf) this.lauf.wunschEndeVermutet = true;
        else this.lauf.wuenscheGenug = true;
        this.notieren(eigenerKnopf ? "wuensche_abgewunken" : "wunschende_vermutet", { satz: String(t).slice(0, 80),
          gefragt: this.lauf.gefragt, hatteWunsch: !!hatWunsch });
      }
      // Fuer den Abgleich weiter unten: Worauf hat sie gerade geantwortet?
      // Kommt davon nichts im Stand an, hat der Agent sie nicht verstanden.
      this.lauf.zuletztGefragt = this.lauf.gefragt;
      /* Die Antwort auf die eben gestellte Frage liest der Kern selbst.
         ----------------------------------------------------------------
         Hier und nicht im Werkzeug: Auf "9" ruft das Modell kein
         `stand_merken`, und dann half auch die beste Behandlung dort
         nichts - die Zahl war weg und die Frage kam wieder (gemeldet am
         02.10.2026). Nur in diesem Zweig, also genau im Zug nach der
         Frage: Dass die Person gerade auf dieses Thema geantwortet hat,
         ist die Voraussetzung dafuer, eine nackte Zahl so zu lesen.
         Gelesen wird vor dem Modell, damit der Fahrplan im Auftrag schon
         den neuen Stand zeigt und das Thema nicht mehr als offen fuehrt. */
      /* Zuerst der eigene Chip, dann der freie Text. Ein Chip ist der
         Wortlaut des Kerns selbst - ihn wiederzuerkennen ist Buchfuehrung,
         kein Deuten. Alles andere bleibt beim Modell.

         Der Chip-Leser steht zusaetzlich WEITER UNTEN, ausserhalb dieses
         Zweigs - siehe dort. Hier bleibt er, weil die Reihenfolge
         stimmen muss: erst der Chip, dann der freie Text. */
      Werkzeugkasten.chipAntwortLesen(this, t);
      // Die festen Chips der Fahrplan-Frage (24.11.2026, siehe RANGFOLGE)
      Werkzeugkasten.fahrplanChipLesen(this, this.lauf.gefragt, t);
      Werkzeugkasten.antwortSelbstLesen(this, this.lauf.gefragt, t);
      this.lauf.gefragt = null;
      // Die Wirkung gilt genau fuer den Zug nach der Frage. Steht die Frage
      // danach noch offen, meldet sie ihre Chips ohnehin neu an.
      this.lauf.chipWirkung = null;
      this.lauf.chipThema = null;
    }
    /* Ein Chip wirkt auch ohne offenes Fahrplan-Thema (17.11.2026).
       ------------------------------------------------------------------
       Gemeldet aus Bens Durchlauf: Der Agent fragte selbst "Soll ich die
       Suche ausweiten, oder ist dir die Vorgabe wichtig?", bekam "Ja,
       Suche ausweiten" - und sah sich danach einfach die zwei Haeuser an.
       Die Ausweitung fand nie statt.

       Die Ursache: Der Chip-Leser stand nur im Zweig `if (lauf.gefragt)`.
       Die Engstellen-Frage kommt aber nicht aus dem Fahrplan - sie setzt
       `chipWirkung` und `kernWartet`, aber kein `gefragt`. Also wurde die
       Antwort auf die eigene Frage des Agenten nie gelesen.

       Dieselbe Luecke haette jede andere Frage ausserhalb des Fahrplans:
       Der Agent bietet etwas an, die Person sagt ja, und es passiert
       nichts. Deshalb haengt der Leser jetzt an dem, wovon er wirklich
       abhaengt - an `chipWirkung`, nicht an `gefragt`. Er vergleicht den
       Wortlaut genau, kann also nichts aufgreifen, was nicht von ihm
       stammt. */
    /* Die Antwort auf die Anzahlfrage (19.11.2026, siehe
       anzahlVorRundgang). Vor dem Chip-Leser, weil der die Wirkung
       danach loescht. Gelesen wird der Wortlaut der Person: "mehr",
       "lieber mehr", "noch ein paar" fuehrt zur Nachfrage, eine Zahl von
       zwei bis sechs gilt sofort. Ein "ja" oder "passt" laesst es bei
       der genannten Anzahl. */
    /* Ein getipptes Ja auf den Vorschlag (20.11.2026). Der Knopf wirkt
       ueber chipWirkung; wer "ja", "passt" oder "gern" tippt, meint
       dasselbe. Alles andere geht wie jede Antwort ans Modell. */
    /* Zwei Bedingungen, beide aus Bens Lauf vom 20.11.2026 abends, in dem
       "Ja, August" zu Dezember wurde:
       1. Der Vorschlag muss wirklich im Chat gestanden haben. Damals stand
          dort "Meinst du August?" (die Verstaendnis-Rueckfrage hatte den
          Platz bekommen), der Monatsvorschlag war nie zu sehen - gemerkt
          war er trotzdem.
       2. Nur ein REINES Ja zaehlt. "Ja, August" ist kein Ja zum Vorschlag,
          sondern eine Antwort mit eigenem Wert; die liest wie jede Antwort
          das Modell. */
    // Ein getipptes Ja auf eine Rueckfrage liest seit dem 07.12.2026 das Modell (stand_merken -> zusageLesen)
    Werkzeugkasten.seitenAuswahlLesen(this, t);   // schon ausgewaehlte Filter (04.12.2026)
    if (this.lauf.anzahlFrageOffen || this.lauf.anzahlZahlOffen) {
      const roh = String(t || "").toLowerCase();
      // Nur die reine Antwort ("5", "5 Vorschläge"); alles andere ("3 sind mir zu wenig") liest das Modell (26.12.2026)
      let zahl = Werkzeugkasten.reinerWert(roh.replace(/^\s*((ja|dann|doch|lieber|nimm|zeig(e)?|mir|uns|bitte)[\s,]+)+/, "")) ? Werkzeugkasten.anzahlAusText(roh) : null;
      // Ein Ja auf "Meinst du 5?" (siehe unten)
      /* Ein getipptes Ja ("Meinst du 5?", "Soll ich die 4 zeigen?") entscheidet
         seit dem 07.12.2026 das Modell im selben Zug (stand_merken ->
         zusageLesen); hier wird nur gemerkt, worauf sich ein Ja bezoege. */
      if (!zahl && this.lauf.anzahlMeinst) this.lauf.anzahlJaPruefen = this.lauf.anzahlMeinst;
      this.lauf.anzahlMeinst = null;
      /* Eine Zahl ausserhalb von 2 bis 6 (21.11.2026).
         ----------------------------------------------------------------
         Ben tippte "lieber 55" statt 5. Der Kern las nichts, das Modell
         trug 55 ein, und der Kern kappte still auf 6 - vorgelegt wurden
         dann vier. Bei einem Vertipper wird gefragt, nicht angenommen:
         "55" -> "Meinst du 5?", sonst die Spanne nennen. Nur bei kurzen
         Antworten ohne Einheit, damit "ja, aber unter 1100 Euro" nicht
         als Anzahl gilt. */
      const fremd = roh.match(/(^|[^0-9])(\d{2,}|[01])([^0-9]|$)/);
      if (!zahl && fremd && roh.trim().split(/\s+/).length <= 4
        && !/€|euro|eur\b|nacht|nächt|naecht|person|grad|tag|stern|meter|km\b/.test(roh)) {
        const z = fremd[2];
        const meinst = /^(\d)\1+$/.test(z) && +z[0] >= 2 && +z[0] <= 6 ? +z[0] : null;
        this.lauf.anzahlUnklar = { genannt: z, meinst };
        this.lauf.vorgehenFuer = null;
        this.notieren("anzahl_unklar", { genannt: z, meinst });
      }
      if (zahl && !eigenerKnopf) { this.lauf.anzahlGelesen = zahl; this.lauf.vorgehenFuer = null; }   // getippt: das Modell traegt sie ein (27.12.2026)
      else if (zahl && this.lauf.profil) {
        this.lauf.profil.anzahlVorschlaege = zahl;
        (this.lauf.profil.vonPerson ||= {}).anzahlVorschlaege = true;
        this.lauf.vorgehenFuer = null;
        this.notieren("anzahl_gewaehlt", { anzahl: zahl });
      } else if (this.lauf.anzahlFrageOffen && /mehr|weitere|noch ein paar|gr(ö|oe)(ß|ss)er|zus(ä|ae)tzlich/.test(Werkzeugkasten.zusageTeil(roh, "art").toLowerCase())) {
        this.lauf.anzahlMehrOffen = true;
        this.lauf.vorgehenFuer = null;
        this.notieren("anzahl_mehr", {});
      }
      /* Bestaetigt wird die Anzahl nur durch den Knopf, eine Zahl oder ein Ja
         (30.12.2026, Toms Lauf v607: "meine Mutter kommt noch mit" galt als Ja).
         Ein getipptes Ja liest das Modell in stand_merken (zusageLesen). */
      if (this.lauf.anzahlFrageOffen) {
        if (roh.trim() === "ja, such sie raus") { this.lauf.anzahlBestaetigt = true; this.lauf.anzahlNochOffen = false; }
        else if (!zahl && !this.lauf.anzahlMehrOffen && !this.lauf.anzahlUnklar) this.lauf.anzahlBestPruefen = this.lauf.anzahlNochOffen = true;
      }
      this.lauf.anzahlFrageOffen = false;
      this.lauf.anzahlZahlOffen = false;
    } else if (this.lauf.anzahlNochOffen && !this.lauf.anzahlBestaetigt) {
      // Dazwischen lag eine Frage der Person: ein Ja zaehlt weiter, solange nichts anderes gefragt ist
      const bot = String([...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "bot")?.text || "");
      this.lauf.anzahlBestPruefen = !bot.includes("?");
    }
    if (this.lauf.chipWirkung) {
      const gelesen = Werkzeugkasten.chipAntwortLesen(this, t);
      if (gelesen) {
        this.notieren("chip_ausserhalb_fahrplan", { felder: gelesen.felder || null });
        /* Der Chip hat die Werte schon gesetzt - dann darf das Modell
           sie nicht ein zweites Mal ueber `ausweiten` anstossen. */
        this.lauf.engstelleOffen = null;
      }
      this.lauf.chipWirkung = null;
      this.lauf.chipThema = null;
    }
    /* Ein Tag in einem anderen Monat: nicht raten, fragen.
       ------------------------------------------------------------------
       Lief die Datumsfrage und steht in der Antwort ein Datum, das nicht
       in den gesuchten Monat gehoert, hat der Leser oben nichts
       aufgenommen - mit Absicht. Hier wird der Widerspruch vermerkt; die
       Frage dazu stellt der Zug weiter unten. */
    /* Regel 1 gilt immer, nicht nur auf die Datumsfrage (26.11.2026):
       "dann gerne an silvester los" kam als Antwort auf eine Frage der
       Person, also bei Stufe 1 - und lief ins Leere. */
    if (!this.lauf.datumWiderspruch) {
      const w = Werkzeugkasten.datumWiderspruch(this.lauf.profil || {}, t, { auchFest: !(this.lauf.letzteVorlage || []).length });   // nach der Vorlage: reisedaten_aendern
      if (w) {
        this.lauf.datumWiderspruch = w;
        // Ein anderer Tag ist ein neuer Fall, der Zaehler vom letzten gilt nicht mehr (26.12.2026)
        const marke = `${w.tag}.${w.genannt}`;
        if (this.lauf.datumWiderspruchTag !== marke) { this.lauf.datumWiderspruchTag = marke; this.lauf.datumWiderspruchMal = 0; }
        this.notieren("datum_widerspruch", { tag: w.tag, genannt: w.genannt, gesucht: w.gesucht });
      }
    }
    /* Der Stand vor diesem Zug.
       ------------------------------------------------------------------
       Damit laesst sich unten unterscheiden, ob von der Antwort wirklich
       nichts angekommen ist oder ob nur nicht alles gereicht hat. Wer auf
       "Wer reist mit?" sagt "meine Frau und ich, die Kinder vielleicht",
       hat die Haelfte beantwortet - da waere ein "das habe ich nicht
       verstanden" falsch und wuerde unsicher wirken. */
    try { this.lauf.standVorher = JSON.stringify(this.lauf.profil || {}); } catch { this.lauf.standVorher = null; }
    this.lauf.verworfenImZug = null;
    this.lauf.phase = "gespraech";
    Zeiger.freigeben?.();
    await this.zug();
  },

  gespraechPush(n) {
    this.lauf.gespraech.push(n);
    this.sichern();
  },

  // Das Gespraech fuer das Modell: die letzten Nachrichten, aber nie mit
  // einem abgeschnittenen Werkzeugblock am Anfang
  gespraechFuerModell() {
    let liste = this.lauf.gespraech.slice(-this.MAX_GESPRAECH);
    while (liste.length && (liste[0].role === "tool" || (liste[0].role === "assistant" && liste[0].tool_calls))) liste = liste.slice(1);
    // Werkzeugergebnisse sind lang (acht Haeuser mit Bewertungen, die Lage).
    // Aeltere werden gekuerzt: Das Modell braucht sie nur noch als Erinnerung,
    // was es getan hat. Ohne das lief ein langes Gespraech in die
    // Zeichengrenze des Endpunkts und brach ab ("Da ist etwas schiefgegangen").
    let tool = 0;
    liste = liste.map((n, i) => n).reverse().map((n) => {
      if (n.role !== "tool") return n;
      tool += 1;
      const grenze = tool <= 2 ? 4000 : 400;
      const c = String(n.content || "");
      return c.length <= grenze ? n : { ...n, content: `${c.slice(0, grenze)} … (gekuerzt)` };
    }).reverse();
    // Eine einzelne eingefuegte Riesennachricht darf den Zug nicht sprengen (27.12.2026)
    liste = liste.map((n) => (n.role !== "tool" && typeof n.content === "string" && n.content.length > 6000 ? { ...n, content: `${n.content.slice(0, 6000)} … (gekuerzt)` } : n));
    // Notbremse: passt es immer noch nicht, fallen die aeltesten Nachrichten weg
    while (liste.length > 6 && JSON.stringify(liste).length > 45000) {
      liste = liste.slice(1);
      while (liste.length && (liste[0].role === "tool" || (liste[0].role === "assistant" && liste[0].tool_calls))) liste = liste.slice(1);
    }
    return this.verlaufReparieren(liste);
  },

  /* Ein Verlauf, den die Schnittstelle annimmt.
     ------------------------------------------------------------------
     Auf jeden Werkzeugaufruf muss sein Ergebnis folgen, bevor etwas
     anderes kommt. Fehlt eines - ein Abbruch mitten in der Kette, eine
     Nachricht, die dazwischengeriet -, lehnt die Schnittstelle den ganzen
     Verlauf ab, und zwar bei jedem weiteren Versuch: Das Gespraech war
     danach tot ("Da ist gerade etwas schiefgegangen"). Hier wird es
     geflickt, bevor es rausgeht: fehlende Ergebnisse als "abgebrochen",
     Dazwischengeratenes hinter die Ergebnisse, verwaiste Ergebnisse weg.
     Gespeichert wird nichts davon; im Protokoll steht, dass es noetig war. */
  verlaufReparieren(liste) {
    const raus = [];
    let geflickt = 0;
    /* Leere Antworten des Assistenten (21.11.2026).
       ----------------------------------------------------------------
       Eine Assistenten-Nachricht ohne Text und ohne Werkzeugaufruf nimmt
       die Schnittstelle nicht an (400), und zwar bei jedem weiteren
       Aufruf. Sie entsteht, wenn das Modell nichts schreibt oder eine
       Leitplanke den ganzen Text streicht. Im Durchgang vom 21.11.2026
       war das Gespraech danach tot. Hier faellt sie weg. */
    const leer = (m) => m.role === "assistant" && !m.tool_calls?.length
      && (m.content == null || !String(m.content).trim());
    for (let i = 0; i < liste.length; i++) {
      const n = liste[i];
      if (n.role === "tool") { geflickt += 1; continue; }   // ohne Aufruf davor
      if (leer(n)) { geflickt += 1; continue; }
      raus.push(n);
      if (n.role !== "assistant" || !n.tool_calls?.length) continue;
      const offen = new Set(n.tool_calls.map((c) => c.id));
      const dazwischen = [];
      let j = i + 1;
      while (j < liste.length && offen.size) {
        const m = liste[j];
        if (m.role === "tool" && offen.has(m.tool_call_id)) { raus.push(m); offen.delete(m.tool_call_id); }
        else if (m.role === "tool") geflickt += 1;
        else if (m.role === "assistant" && m.tool_calls?.length) break;
        else if (leer(m)) geflickt += 1;
        else dazwischen.push(m);
        j += 1;
      }
      for (const id of offen) {
        raus.push({ role: "tool", tool_call_id: id, content: JSON.stringify({ abgebrochen: true, hinweis: "Dieser Schritt wurde unterbrochen." }) });
        geflickt += 1;
      }
      if (dazwischen.length) geflickt += dazwischen.length;
      raus.push(...dazwischen);
      i = j - 1;
    }
    if (geflickt) this.notieren("verlauf_geflickt", { stellen: geflickt });
    return raus;
  },

  /* Ein Zug: Modell rufen, Werkzeuge ausfuehren, bis Text kommt. */
  async zug() {
    if (this.laeuft) return;
    this.laeuft = true;
    /* Ab welcher Zeile im Log die Schritte DIESES Zuges stehen. Der
       Schritte-Block zeigt genau diese Spanne.
       ----------------------------------------------------------------
       Nur setzen, wenn noch nichts steht (18.11.2026). Hier stand die
       Zuweisung ohne Bedingung, und darueber der Satz, der Wert
       "ueberlebt damit einen Seitenwechsel mitten im Zug". Er ueberlebt
       ihn auch - der Lauf wird vollstaendig gesichert, Log und Marke
       inbegriffen. Nur wird er danach ueberschrieben: Nach einem
       Seitenwechsel setzt `fortsetzen` den Zug mit einem erneuten Aufruf
       von `zug()` fort, und diese Zeile begann dann von vorn.

       Die Folge: Alle Schritte VOR dem Seitenwechsel fielen aus dem
       Block. Und weil der Agent den Wechsel meist am Anfang macht
       (Suchmaske ausfuellen, Trefferliste oeffnen), blieb oft gar nichts
       uebrig - gemessen am 18.11. an einem Lauf, in dem der Agent
       sichtbar suchte und filterte und am Ende kein Block dastand.

       Gerade die arbeitsreichen Zuege verloren damit ihr Protokoll, also
       die, um die es bei der Beobachtbarkeit geht. `schritteAblegen`
       setzt die Marke nach dem Ablegen auf null zurueck, der naechste
       echte Zug bekommt also wieder eine frische. */
    /* In der Kasse aendern mehrere Wege den Flug (Haken, Flughafen, Klasse,
       Gepaeck). Der Bericht vergleicht deshalb Anfang und Ende des Zugs (26.12.2026). */
    if (this.lauf.schritteVon == null) this.lauf.flugKasseVor = typeof Flug !== "undefined" && typeof Werkzeuge !== "undefined" && Werkzeuge.seite?.() === "checkout" ? Flug.get() : null;
    if (this.lauf.schritteVon == null) this.lauf.schritteVon = (this.lauf.log || []).length;
    /* Die Dauer gilt fuer den ganzen Zug, auch ueber Seitenwechsel
       (21.11.2026). Ben: "Jetzt steht hier auch nur 7 Sekunden, aber es
       waren nicht nur 7 Sekunden." Nach einem Seitenwechsel ruft
       fortsetzenNachLaden `zug()` erneut auf, und hier wurde die Uhr neu
       gestellt - gemessen bei einer FAQ-Frage: Zug 11,1 s, angezeigt
       "2 Sekunden". Dieselbe Zahl geht als dauerMs ins Protokoll. Gesetzt
       wird sie jetzt nur, wenn noch keine laeuft (wie `schritteVon`);
       geleert, wenn der Zug endet und keine Kette mehr aussteht. */
    if (this.lauf.zugSeit == null) { this.lauf.zugSeit = Date.now(); this.lauf.zugAufrufe = null; }
    const zaehlung = this.lauf.zugAufrufe ||= { n: 0, gleich: {} };
    /* Welche Frage diese Nachricht beantworten sollte.
       ----------------------------------------------------------------
       `lauf.gefragt` wird am ENDE eines Zuges auf das Thema gesetzt, das
       der Agent gerade gefragt hat - noch bevor zugBeenden laeuft. Wer
       die eingehende Nachricht bewerten will, braucht den Stand von
       vorhin, nicht den von gleich. Also hier festhalten. */
    this.lauf.gefragtVorher = this.lauf.gefragt || null;
    this.lauf.antwortGewertet = false;
    this.lauf.frageBeantwortet = null;
    /* Die Verstaendnis-Rueckfrage aus dem letzten Zug abrechnen.
       ----------------------------------------------------------------
       Sie stand am Ende des letzten Zuges im Chat. Hat die Person
       widersprochen, aendert `stand_merken` das Feld noch in DIESEM Zug
       und notiert "verstaendnis_korrigiert" - dann ist hier nichts mehr
       offen. Steht die Marke noch, war die Antwort eine Bestaetigung
       (oder sie ging an der Frage vorbei; beides laesst den Wert stehen).

       Die Zahl dahinter ist fuer die Arbeit nebensaechlich und fuer die
       Auswertung nicht: Wie oft eine Deutung des Modells falsch war,
       sagt etwas darueber, wie viel Verstehen man ihm zutrauen kann -
       und das ist genau die Frage, an der der Nutzer am 11.11. gezweifelt
       hat ("Wenn es immer weiterhin solche Fehler gibt, dann koennen wir
       es lassen"). */
    if (this.lauf.rueckfrageOffen) {
      const r = this.lauf.rueckfrageOffen;
      this.lauf.rueckfrageOffen = null;
      this.lauf.rueckfrageAbrechnen = r;
    }
    AgentPanel.arbeitetAn();
    // Die Arbeitsanzeige steht im Gespraech, dort wo gleich die Antwort
    // steht. Sie klammert genau einen Zug: hier an, in zugBeenden aus.
    AgentPanel.arbeitAn?.("Denkt nach");
    AgentPanel.status("denkt nach…");
    try {
      const erzwungen = new Set();
      for (let i = 0; i < this.MAX_ZUEGE; i++) {
        if (typeof Modell === "undefined" || !Modell.verfuegbar()) {
          // Ohne Schluessel oder ohne Function hilft kein Warten; bei
          // Ueberlastung schon. Die Person soll wissen, welcher Fall vorliegt.
          const dauerhaft = typeof Modell === "undefined" || Modell.aus;
          this.notieren("modell_weg", { status: typeof Modell !== "undefined" ? Modell.letzterStatus : null, dauerhaft });
          this.sagen(dauerhaft
            ? "Ich bin gerade nicht erreichbar. Du kannst auf der Seite selbst weitersuchen."
            : `Ich bin kurz überlastet. Versuch es in etwa ${Modell.erholungSekunden()} Sekunden noch einmal, oder schau so lange selbst in der Liste.`);
          break;
        }
        // Erster Zug nach einer Nachricht der Person: ein Werkzeug ist Pflicht
        // (stand_merken). Danach erzwingt der Fahrplan, was ansteht: den
        // Ueberblick, die erste Suche, die Suche nach der Beratung - je
        // einmal pro Zug, damit ein Fehlschlag keine Schleife wird.
        const letzte = this.lauf.gespraech[this.lauf.gespraech.length - 1];
        if (this.istAngehalten()) break;   // angehalten: kein Modellaufruf mehr, der Kern meldet sich
        if (this.lauf.kernWartet) {   // der Kern hat selbst gefragt oder geantwortet
          this.lauf.kernWartet = false;
          this.lauf.kernFertigBei = (this.lauf.gespraech || []).length;   // siehe zugUnterbrochen
          break;
        }
        if (zaehlung.n >= this.MAX_ZUEGE_GESAMT || Math.max(0, ...Object.values(zaehlung.gleich)) >= this.MAX_GLEICHER_AUFRUF) {
          this.notieren("zug_schleife_beendet", { aufrufe: zaehlung.n, gleich: zaehlung.gleich });
          this.lauf.kernFertigBei = (this.lauf.gespraech || []).length;
          break;
        }
        let pflicht = i === 0 && letzte?.role === "user" ? "stand_merken" : false;
        if (i === 0 && this.lauf.fortsetzenMit) {
          const w = this.lauf.fortsetzenMit;
          this.lauf.fortsetzenMit = null;
          const da = Werkzeugkasten.definitionen(this.freigabe(), this.lauf).some((d) => d.function?.name === w);
          if (da) { pflicht = w; this.notieren("anhalt_fortgesetzt", { werkzeug: w }); }
        }
        if (!pflicht) {
          /* Ein Werkzeug wird je Zug nur einmal erzwungen - sonst wird aus
             einem Fehlschlag eine Schleife. Manchmal aendert ein Schritt
             die Lage aber so, dass dasselbe Werkzeug noch einmal an der
             Reihe ist: Der Monatsvergleich stellt die Liste auf drei
             Monate um und braucht danach eine Suche fuer den gewaehlten,
             obwohl in diesem Zug schon gesucht wurde. Wer den Schritt
             kennt, gibt ihn ausdruecklich wieder frei - einmal. */
          if (this.lauf.zwangFrei) { erzwungen.delete(this.lauf.zwangFrei); this.lauf.zwangFrei = null; }
          const z = Werkzeugkasten.zwang(this.lauf.profil || {}, this.lauf);
          if (z && !erzwungen.has(z)) { erzwungen.add(z); pflicht = z; this.notieren("zwang", { werkzeug: z }); }
        }
        const antwort = await Modell.agent(this.gespraechFuerModell(), Werkzeugkasten.definitionen(this.freigabe(), this.lauf), this.standFuerModell(), pflicht);
        if (!antwort) {
          // Der Browser hat schon zweimal wiederholt, der Server auch einmal.
          // Kommt hier nichts an, ist es kein Sekundenkram mehr.
          this.notieren("modell_fehler", { status: typeof Modell !== "undefined" ? Modell.letzterStatus : null, zug: i });
          this.sagen("Da ist gerade etwas schiefgegangen. Sag es mir bitte noch einmal.");
          this.lauf.chips = ["Noch einmal versuchen", "Ich schaue selbst weiter"];
          AgentPanel.setSuggestions?.(this.lauf.chips);
          break;
        }
        this.kostenMerken(antwort.verbrauch);
        zaehlung.n += 1;
        for (const c of antwort.tool_calls || []) { const k = `${c.function?.name} ${String(c.function?.arguments || "").slice(0, 200)}`; zaehlung.gleich[k] = (zaehlung.gleich[k] || 0) + 1; }
        /* Langsame Aufrufe festhalten (20.11.2026). Ab drei Sekunden steht
           ein Eintrag im Protokoll - mit der Zeit im Browser, der Zeit auf
           dem Server und den Wiederholungen. Damit laesst sich ein
           "denkt 20 Sekunden" spaeter zuordnen: OpenAI langsam, Ratenlimit
           (Status 429) oder Netz der Person. */
        if (antwort.dauer && antwort.dauer.browserMs >= 3000) {
          this.notieren("modell_langsam", { browserMs: antwort.dauer.browserMs, serverMs: antwort.dauer.gesamtMs ?? null,
            versuche: antwort.dauer.versuche ?? null, browserVersuche: antwort.dauer.browserVersuche ?? null,
            ersterStatus: antwort.dauer.ersterStatus ?? null, zug: i });
        }
        const nachricht = { role: "assistant", content: antwort.text || null };
        if (antwort.tool_calls?.length) {
          nachricht.tool_calls = antwort.tool_calls.map((c) => ({ id: c.id, type: "function", function: { name: c.function.name, arguments: c.function.arguments || "{}" } }));
        }
        let text = antwort.text || "";
        /* Ueber Provision redet nur der Kern. Schreibt das Modell trotzdem
           davon, faellt der Satz weg und die feste Antwort kommt. In dem Zug
           bleiben vom Modell nur seine Fragen stehen, sonst stuende neben der
           Antwort eine zweite in eigenen Worten. */
        if (text) {
          const rede = this.PROVISION_REDE.test(text);
          if (rede) { this.notieren("provision_vom_modell", {}); this.provisionBeantworten(); }
          if (rede || this.lauf.provisionBeantwortetFuer === (this.lauf.gespraech || []).filter((n) => n.role === "user").length) {
            text = Werkzeugkasten.saetze(text).filter((x) => /\?\s*$/.test(x) && !this.PROVISION_REDE.test(x)).join(" ").trim();
            antwort.text = text; nachricht.content = text || null;
          }
        }
        if (text) {
          const u = Werkzeugkasten.urteilStreichen(text, this.lauf.profil || {});
          if (u.gestrichen) { this.notieren("urteil_gestrichen", { saetze: u.gestrichen }); text = u.text; antwort.text = u.text; nachricht.content = u.text || null; }
          const nf = Werkzeugkasten.flughafenNaeheStreichen(text, this.lauf);
          if (nf.gestrichen) { this.notieren("flughafen_naehe_gestrichen", { saetze: nf.gestrichen }); text = nf.text; antwort.text = nf.text; nachricht.content = nf.text || null; }
          /* Eine Zahl Haeuser, die nicht stimmt (03.10.2026): Vorgelegt
             waren drei, das Modell schrieb "Ich habe dir vier passende
             Hotels gefunden". Seit 28.12.2026 erinnert der Kern nur noch
             (textBedenken); gestrichen wird nur im Zwischentext vor einem
             Werkzeug, den niemand neu schreibt. */
          const falsch = nachricht.tool_calls ? this.anzahlFalsch(text) : [];
          if (falsch.length) {
            const saetze = Werkzeugkasten.saetze(text);
            const bleiben = saetze.filter((x) => !falsch.includes(x));
            {
              this.notieren("anzahl_gestrichen", { vorgelegt: this.lauf.letzteVorlage?.length || 0, saetze: saetze.length - bleiben.length });
              text = bleiben.join(" ").trim(); antwort.text = text; nachricht.content = text || null;
            }
          }
        }
        let textErinnert = false;
        if (text && !nachricht.tool_calls) {
          textErinnert = true;
          // Zwei Leitplanken, je einmal neu schreiben lassen: Zahlen, die
          // nirgends belegt sind, und mehr als eine Frage in einer Nachricht
          const fremd = Modell.fremdeZahlen(text, this.belege());
          const fragen = this.fragenZaehlen(text);
          const thema = this.themaVerfehlt(text);
          let hinweis = null;
          if (fremd.length) { this.notieren("zahl_ungedeckt", { zahlen: fremd }); hinweis = `Deine letzte Antwort enthielt die Zahl ${fremd.join(" und ")}, die in keinem Werkzeugergebnis und keiner Nachricht der Person vorkommt. Schreib die Antwort neu: nur belegte Zahlen, oder lass die Zahl weg. Wenn du die Zahl brauchst, ruf das passende Werkzeug.`; }
          else if (fragen > 1) { this.notieren("zwei_fragen", { fragen }); hinweis = `Deine letzte Antwort enthielt ${fragen} Fragen. Schreib sie neu mit genau einer Frage - die wichtigste zuerst, die andere kommt spaeter. Behalte alles andere, was du geschrieben hast (Antworten, Erklaerungen), vollstaendig. Chips nur zu dieser einen Frage.`; }
          else if (thema) { this.notieren("thema_verfehlt", { thema: thema.id }); hinweis = `Deine Frage passt nicht zum Thema, das laut FAHRPLAN dran ist: ${thema.id}. ${thema.frage} Schreib die Antwort neu - erst die Antwort auf das, was die Person gesagt oder gefragt hat, dann genau diese eine Frage.`; }
          else {
            const b = this.textBedenken(text);
            if (b.length) { this.notieren("text_erinnert", { arten: b.map((x) => x.art) }); hinweis = `Pruef deine letzte Antwort noch einmal. ${b.map((x) => x.hinweis).join(" ")} Schreib die Antwort neu oder ruf das passende Werkzeug. Was stimmt und belegt ist, bleibt vollstaendig stehen; du entscheidest.`; }
          }
          if (hinweis) {
            const zweiter = await Modell.agent(
              [...this.gespraechFuerModell(), { role: "assistant", content: text },
                { role: "system", content: hinweis }],
              Werkzeugkasten.definitionen(this.freigabe(), this.lauf), this.standFuerModell());
            if (zweiter) {
              this.kostenMerken(zweiter.verbrauch);
              /* Die Erklaerung bleibt (22.12.2026, Tom: Verpflegung im FAQ
                 nachgeschlagen, im Chat stand nur die Frage). Beim Neuschreiben
                 wegen zweier Fragen liess das Modell die ganze Antwort weg.
                 Besteht der neue Text nur noch aus Fragen, kommen die Saetze
                 ohne Frage aus dem ersten Text wieder davor. */
              const ohneFrage = (x) => Werkzeugkasten.saetze(x || "").filter((z) => !/\?\s*$/.test(z));
              const alt = fragen > 1 && !fremd.length ? ohneFrage(text) : [];
              text = Werkzeugkasten.flughafenNaeheStreichen(zweiter.text || "", this.lauf).text;
              zweiter.text = text;
              if (alt.length && text && !ohneFrage(text).length) {
                text = `${alt.join(" ")} ${text}`.trim();
                zweiter.text = text;
                this.notieren("erklaerung_behalten", { saetze: alt.length });
              }
              antwort.chips = zweiter.chips;
              nachricht.content = text || null;
              if (zweiter.tool_calls?.length) nachricht.tool_calls = zweiter.tool_calls.map((c) => ({ id: c.id, type: "function", function: { name: c.function.name, arguments: c.function.arguments || "{}" } }));
              antwort.tool_calls = zweiter.tool_calls;
            }
          }
        }
        // Kommt der Text zusammen mit einem Werkzeugaufruf, greift die
        // Leitplanke oben nicht - das Werkzeug muss ja laufen. Genau so kam
        // "Wie viele seid ihr insgesamt? Sind Kinder dabei, und wenn ja, wie
        // alt sind sie?" durch. Hier wird nicht neu gefragt, sondern die
        // zweite Frage faellt weg; sie ist ohnehin als naechstes Thema dran.
        if (text && nachricht.tool_calls && this.fragenZaehlen(text) > 1) {
          const saetze = Werkzeugkasten.saetze(text);
          const bis = saetze.findIndex((x) => /\?\s*$/.test(x) && this.FRAGEWORT.test(x));
          if (bis >= 0) {
            text = saetze.slice(0, bis + 1).join(" ").trim();
            nachricht.content = text;
            this.notieren("zwei_fragen_gekuerzt", {});
          }
        }
        this.gespraechPush(nachricht);
        // Denselben Satz nicht zweimal zeigen (das kleine Modell wiederholt
        // nach einem Werkzeug gern, was es davor schon gesagt hat)
        // Nur innerhalb desselben Zuges vergleichen - hat die Person die Frage
        // nicht beantwortet, darf sie noch einmal kommen
        const seitPerson = this.lauf.verlauf.slice(Math.max(0, this.lauf.verlauf.map((n) => n.rolle).lastIndexOf("user")) + 1);
        const zuletzt = [...seitPerson].reverse().find((n) => n.rolle === "bot")?.text || "";
        const gleich = (x, y) => x && y && x.replace(/\W+/g, "").toLowerCase() === y.replace(/\W+/g, "").toLowerCase();
        // Nach der Lage im selben Zug erzaehlt das Modell sie gern noch einmal -
        // Saetze mit denselben Zahlen fallen weg, die Frage bleibt
        if (text && this.lauf.lageImZug) {
          const zahlen = new Set((this.lauf.lageImZug.match(/\d+/g) || []).filter((z) => +z >= 5));
          const saetze = Werkzeugkasten.saetze(text);
          /* Wie viel es gibt, sagt der Kern - und nur er.
             ------------------------------------------------------------
             Bis hierher fielen nur Saetze weg, die dieselben Zahlen
             enthielten wie die Lage. Gemeldet am 02.10.2026: Der Kern
             sagte "Im Oktober sind 91 Unterkuenfte buchbar", das Modell
             direkt darunter "Ich habe eine Auswahl von 182 Unterkuenften
             fuer Oktober gefunden". Die 182 stand irgendwo in einem
             Werkzeugergebnis und galt damit als belegt - nur bedeutet sie
             etwas anderes. Zwei Antworten, zwei Zahlen, und eine davon
             falsch.

             Deshalb faellt nach der Lage jede eigene Aussage des Modells
             ueber das Angebot weg, mit Zahl oder ohne. Die Frage bleibt
             stehen, der Anschluss ohne Mengenangabe auch. */
          const ANGEBOT = Werkzeugkasten.ANGEBOT_AUSSAGE;
          const rest = saetze.filter((x) => /\?/.test(x)
            || (!(x.match(/\d+/g) || []).some((z) => zahlen.has(z)) && !ANGEBOT.test(x)));
          if (rest.length !== saetze.length) {
            text = rest.length ? rest.join(" ") : "Möchtest du die Filter so einstellen und selbst schauen, oder soll ich dir drei Häuser raussuchen?";
            nachricht.content = text;
            this.notieren("lage_wiederholt");
          }
          this.lauf.lageGesagtImZug = true;
          // Der Wortlaut bleibt stehen: Der Vertrag prueft dagegen, ob das
          // Modell ihn gleich noch einmal erzaehlt
          this.lauf.lageSatzImZug = this.lauf.lageImZug;
          this.lauf.lageImZug = null;
        }
        // Nach einer Vorlage nennt das Modell manchmal ganz andere Haeuser aus
        // einem frueheren Werkzeugergebnis ("Familienhof Zingst, Rentierhof
        // Saariselkä ..."), die gar nicht im Chat stehen. Solche Saetze fallen weg.
        if (text && this.lauf.vorlageImZug && this.lauf.letzteVorlage?.length) {
          const eigene = this.lauf.letzteVorlage.map((id) => getItemById?.(id)?.name).filter(Boolean);
          const alle = [...(typeof HOTELS !== "undefined" ? HOTELS : []), ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])];
          const fremde = alle.map((h) => h.name).filter((n) => !eigene.includes(n) && text.includes(n));
          if (fremde.length) {
            const saetze = Werkzeugkasten.saetze(text).filter((x) => !fremde.some((n) => x.includes(n)));
            text = saetze.join(" ").trim() || "Welches möchtest du dir genauer ansehen, oder fehlt dir noch etwas?";
            nachricht.content = text;
            this.notieren("fremdes_haus", { namen: fremde.slice(0, 3) });
          }
        }
        /* Keine Aussage ueber das Angebot ohne Recherche dahinter.
           ----------------------------------------------------------------
           Regel des Nutzers vom 25.09.2026: Der Agent darf nicht raten und
           nicht auf Daten zurueckgreifen, die er nicht selbst nachgesehen
           hat. Fuer Zahlen steht das schon (fremdeZahlen gegen belege);
           fuer Aussagen OHNE Zahl stand es nicht. "In Lappland gibt es nur
           wenige Hotels" ist dieselbe Erfindung wie eine falsche Zahl, nur
           ohne Ziffer - und sie kam, bevor der Agent ein einziges Mal
           nachgesehen hatte.

           Solange fuer den aktuellen Stand keine Suche gelaufen ist, faellt
           jeder Satz weg, der Menge oder Verfuegbarkeit des Angebots
           behauptet. Fragen bleiben stehen, und Allgemeinwissen ueber Klima
           und Charakter der Ziele ist nicht betroffen - das ist kein Wissen
           ueber diese Seite. */
        /* Was gerade im FAQ nachgeschlagen wurde, ist nachgesehen
           (20.11.2026). Im Live-Lauf fuhr der Agent sichtbar ins FAQ und
           zurueck - und danach strich diese Sperre seine Antwort trotzdem,
           weil noch keine Suche gelaufen war, und der Kern fuellte die
           Luecke still mit demselben FAQ-Text. Doppelte Arbeit, und genau
           das stille Einspringen, das Ben nicht wollte. */
        // Ein Monatsvergleich in diesem Zug ist auch nachgesehen (10.12.2026,
        // Bens siebter Lauf: "Dazu muss ich erst nachsehen" direkt nach dem Vergleich).
        // Seit 28.12.2026 nur noch der Rueckfall hinter der Erinnerung (textBedenken)
        // Rueckfall: Bleibt nach der Erinnerung ein falscher Abflughafen stehen, faellt nur dieser Satz weg
        const abFalsch = text && !nachricht.tool_calls ? this.flughafenFalsch(text) : [];
        if (abFalsch.length) {
          const rest = Werkzeugkasten.saetze(text).filter((x) => !abFalsch.includes(x)).join(" ").trim();
          this.notieren("flughafen_falsch", { saetze: abFalsch.length });
          text = rest || `Der Flug ist ab ${this.flugAbName()} eingestellt.`;
          nachricht.content = text;
        }
        // Die geratene Personenzahl ist verworfen, dann wird sie auch nicht bestaetigt ("Alles klar, eine erwachsene Person.", 29.12.2026)
        if (text && !nachricht.tool_calls) { const ohne = this.ohneVerworfeneZahl(text); if (ohne !== text) { this.notieren("personenzahl_gestrichen", {}); text = ohne; nachricht.content = text; } }
        // Bestaetigt wird nur, was gespeichert ist (01.01.2027, Toms Regel)
        if (text && !nachricht.tool_calls) {
          const alle = Werkzeugkasten.saetze(text), rest = alle.filter((x) => !Werkzeugkasten.nichtGespeichert(x, this.lauf));
          if (rest.length && rest.length < alle.length) { this.notieren("bestaetigung_ohne_speicher", { saetze: alle.length - rest.length }); text = rest.join(" ").trim(); nachricht.content = text; }
        }
        if (text && !nachricht.tool_calls && this.folgeOffen(text)) { this.notieren("kartenfolge_gesagt", {}); text = Werkzeugkasten.KARTEN_FOLGE; nachricht.content = text; }
        // Rueckfall: Bleibt die Reihenfolge nach der Erinnerung verdreht, tritt die richtige an die Stelle dieses Satzes (29.12.2026)
        const rangF = text && !nachricht.tool_calls ? this.rangFalschJetzt(text) : [];
        if (rangF.length) {
          this.notieren("rangfolge_falsch", { saetze: rangF.length });
          text = [...new Set(Werkzeugkasten.saetze(text).map((x) => rangF.find((r) => r.satz === x)?.rang.satz || x))].join(" ").trim();
          nachricht.content = text;
        }
        if (text && this.angebotUnbelegt()) {
          const saetze = Werkzeugkasten.saetze(text);
          const rest = saetze.filter((x) => /\?\s*$/.test(x) || !Kern.UEBER_DIE_SEITE.test(x));
          if (rest.length !== saetze.length) {
            const weg = saetze.filter((x) => !rest.includes(x));
            this.notieren("behauptung_ohne_recherche", { satz: weg[0]?.slice(0, 160) });
            text = rest.join(" ").trim();
            /* Eine geloeschte Behauptung hinterlaesst keine Luecke
               (17.11.2026).
               ----------------------------------------------------------
               Gemeldet aus Bens Durchlauf: Auf "Wie viele Hotels bietet
               ihr auf der Seite an?" loeschte der Kern die Antwort des
               Modells - zu Recht, sie war nicht recherchiert - und es
               kam nichts an ihre Stelle. Die Person bekam eine Antwort,
               die an der Frage vorbeiging, und erfuhr nicht einmal, dass
               die Frage offen blieb.

               Bens Urteil: "Es darf nicht sein, dass dann einfach nichts
               kommt an der Stelle des geloeschten Satzes."

               Also sagt der Agent, dass er erst nachsehen muss. Das ist
               ehrlich, es nennt keine Zahl, und die Person weiss, woran
               sie ist. Angehaengt wird es nur, wenn der Rest nicht schon
               selbst eine Frage stellt - sonst stuenden zwei Fragen in
               einer Nachricht. */
            /* Voran, nicht hinten dran, und ohne Bedingung (17.11.2026).
               ----------------------------------------------------------
               Erster Anlauf: nur anhaengen, wenn im Rest kein
               Fragezeichen steht. Im Messlauf griff das nie - der Rest
               enthaelt fast immer die naechste Frage, also stand dort
               ein Fragezeichen, und die Luecke blieb. Gemessen, nicht
               ueberlegt: Die Antwort lautete weiter "Die Preise liegen
               zwischen 34 und 524 Euro. Wann moechtest du reisen?",
               und die eigentliche Frage blieb unbeantwortet.

               Der Satz ist selbst keine Frage, also stoert er auch neben
               einer. Er gehoert nach vorn, weil er sich auf das bezieht,
               was die Person gerade gefragt hat - nicht auf das, was der
               Agent als Naechstes wissen will. */
            /* Erst nachschlagen, dann vertroesten (17.11.2026).
               ----------------------------------------------------------
               Der Satz "Dazu muss ich erst nachsehen" ist ehrlich, aber
               er ist die zweitbeste Antwort. Fuer Fragen ueber das
               Angebot der Seite - wie viele Unterkuenfte es gibt, welche
               Regionen - steht die Antwort im FAQ, und der Kern zaehlt
               sie dort aus dem Katalog aus. Er weiss es also; es waere
               albern, stattdessen zu vertroesten.

               Zuerst habe ich das ueber die Beschreibung des Werkzeugs
               versucht: "Nimm faq_nachschlagen auch fuer Fragen ueber
               das Angebot der Seite." Im Messlauf half das nicht - das
               Modell suchte weiterhin. Ein Auftrag an das Modell ist
               fuer so etwas zu schwach, dieselbe Erfahrung wie bei den
               Annahmesaetzen am 01.10.2026.

               Also macht es der Kern selbst. Er hat die Frage der Person
               vor sich und `faqSuchen` daneben. Findet er nichts, bleibt
               der ehrliche Satz. */
            let ersatz = "Dazu muss ich erst nachsehen - das sage ich dir, sobald ich gesucht habe.";
            const frage = [...(this.lauf.gespraech || [])].reverse()
              .find((n) => n.role === "user")?.content || "";
            if (typeof faqSuchen === "function" && frage) {
              let treffer = [];
              try { treffer = faqSuchen(frage, 1); } catch { treffer = []; }
              if (treffer.length && treffer[0].antwort) {
                ersatz = String(treffer[0].antwort);
                this.logZeile(`Im FAQ nachgeschlagen: ${String(frage).slice(0, 60)}`, "schritt");
                this.notieren("faq_vom_kern", { id: treffer[0].id, frage: String(frage).slice(0, 80) });
              }
            }
            text = text ? `${ersatz} ${text}` : ersatz;
            this.notieren("luecke_gefuellt", { art: "ohne_recherche" });
            nachricht.content = text;
          }
        }

        /* Wie ein Haus ist, steht in seinen Bewertungen - und die muss man
           gelesen haben.
           ----------------------------------------------------------------
           "Das Hotel ist sehr gepflegt und das Essen wird gelobt" ueber ein
           Haus, dessen Bewertungen der Agent nie geoeffnet hat, ist eine
           Behauptung im Gewand eines Befunds. Der Rundgang liest die
           Bewertungen der engeren Auswahl (lauf.gelesen); wird ein anderes
           Haus gelobt oder getadelt, faellt der Satz weg. */
        if (text) {
          const u = this.urteilUngelesen(text);   // Rueckfall, wenn die Erinnerung nichts geaendert hat
          if (u.saetze.length) {
            this.notieren("urteil_ohne_bewertungen", { haeuser: u.haeuser.slice(0, 3) });
            text = Werkzeugkasten.saetze(text).filter((x) => !u.saetze.includes(x)).join(" ").trim();
            nachricht.content = text;
          }
        }

        /* Eigenschaften, die niemand genannt hat.
           ----------------------------------------------------------------
           "Ich habe dir drei passende Hotels mit Familienzimmern und
           Meerblick herausgesucht" - Meerblick kam weder von der Person
           noch aus den Daten. Derselbe Griff wie bei einer erfundenen
           Zahl, nur mit einem Wort statt einer Ziffer. Die Bitte im
           Werkzeughinweis hat nicht gereicht; hier faellt der Satz weg.

           Erlaubt ist eine Eigenschaft, wenn die Person sie genannt hat,
           wenn sie als Wunsch oder Filter im Stand steht, oder wenn jedes
           Haus, ueber das gerade gesprochen wird, sie wirklich hat. */
        if (text && typeof AUSSTATTUNG_WORT !== "undefined") {
          const haeuser = (this.lauf.letzteVorlage || []).map((id) => getItemById?.(id)).filter(Boolean);
          /* Seit 28.12.2026 nur noch im Zwischentext vor einem Werkzeug. Eine fertige
             Antwort (auch aus dem FAQ, da fielen Saetze weg) schreibt das Modell nach
             der Erinnerung selbst neu, und die gilt (textBedenken). */
          const offen = textErinnert ? [] : this.eigenschaftenOffen(text);
          /* "drei Hotels mit Pool und Fruehstueck", aber zwei haben keinen
             (27.12.2026, Live-Lauf). Gewuenscht heisst nicht vorhanden: Aus der
             Ansage der Auswahl faellt das Merkmal, der Rest bleibt stehen. */
          if (haeuser.length) {
            const fehlend = Object.entries(AUSSTATTUNG_WORT).filter(([, pruefen]) => !haeuser.every((h) => pruefen(h))).map(([w]) => w);
            const neu = Werkzeugkasten.auswahlAnsage(text, fehlend);
            if (neu !== text) { this.notieren("ansage_merkmal_gestrichen", { vorher: text.slice(0, 160) }); text = neu; nachricht.content = text; }
          }
          if (offen.length) {
            const saetze = Werkzeugkasten.saetze(text);
            const rest = saetze.filter((x) => /\?\s*$/.test(x) || !offen.some((re) => re.test(x)));
            if (rest.length && rest.length !== saetze.length) {
              text = rest.join(" ");
              nachricht.content = text;
              this.notieren("eigenschaft_ungedeckt", { woerter: offen.map((r) => r.source).slice(0, 3) });
            }
          }
        }
        /* Stehen Hotels UND Ferienwohnungen auf der Liste, heisst die ganze
           Zahl nicht "72 Hotels" (24.12.2026). */
        if (text && Werkzeugkasten.seitenTyp(this.lauf.profil || {}) === "unterkunft") {
          const n = (this.lauf.letzteTreffer || []).length;
          const arten = new Set((this.lauf.letzteTreffer || []).map((id) => getItemById?.(id)?.type).filter(Boolean));
          const neu = n && arten.size > 1 ? text.replace(new RegExp(`(^|[^\\d.])${n}((?:\\s+[a-zäöüß]+)?)\\s+Hotels\\b`, "g"), `$1${n}$2 Unterkünfte`) : text;
          if (neu !== text) { text = neu; nachricht.content = text; this.notieren("artwort_korrigiert", { zahl: n }); }
        }
        // Nach einer Vorlage im selben Zug zaehlt das Modell die Haeuser gern
        // noch einmal auf - dann bleibt nur die Frage
        if (text && this.lauf.vorlageImZug && this.lauf.letzteVorlage?.length) {
          const namen = this.lauf.letzteVorlage.map((id) => getItemById?.(id)?.name).filter(Boolean);
          if (namen.filter((n) => text.includes(n)).length >= 2) {
            const saetze = Werkzeugkasten.saetze(text);
            const frage = saetze.filter((x) => /\?\s*$/.test(x) && !namen.some((n) => x.includes(n)));
            text = frage.length ? frage[frage.length - 1] : "Welches möchtest du dir genauer ansehen, oder fehlt dir noch etwas?";
            nachricht.content = text;
            this.notieren("vorlage_wiederholt");
          }
        }
        /* "Oktober ist notiert." - das Modell bestaetigt gern, was die
           Person ohnehin in der Leiste sieht. Der Bestaetigungssatz faellt
           weg, wenn danach noch etwas kommt.

           Nur: Das Wort allein reicht nicht als Grund. Am 25.10.2026
           verschwand so der halbe Satz "Verstanden, dass ihr am 8. August
           anreisen wollt" - er enthielt "Verstanden" und war damit fuer
           diese Regel eine blosse Quittung, obwohl in ihm die ganze
           Auskunft stand.

           Deshalb zaehlt jetzt auch die Laenge: Eine Quittung ist kurz.
           "Oktober ist notiert." sind drei Woerter, "Alles klar, August
           ist gemerkt." fuenf. Wer mehr schreibt, sagt etwas. Sechs
           Woerter ist die Grenze. */
        if (text) {
          const saetze = Werkzeugkasten.saetze(text);
          const erster = saetze[0] || "";
          const woerter = erster.split(/\s+/).filter(Boolean).length;
          /* "Danke fuer das Kompliment." ist keine Quittung (27.12.2026, Tom:
             "du siehst heute fantastisch aus"). Wurde in diesem Zug nichts
             aufgenommen, geht der Satz auf die Person ein und bleibt stehen. */
          const reaktion = !(this.lauf.zuletztGemerkt || []).length && !/(notiert|gemerkt|vermerkt)/i.test(erster);
          if (saetze.length > 1 && woerter <= 6 && !reaktion
            && /(notiert|gemerkt|vermerkt|verstanden|^danke|^super|^alles klar|^prima|^perfekt)/i.test(erster)
            && !/\?/.test(erster)) {
            text = saetze.slice(1).join(" ");
            nachricht.content = text;
            this.notieren("quittung_gestrichen", { satz: erster.slice(0, 60) });
          }
        }
        /* Das Netz unter allen Sackgassen.
           ----------------------------------------------------------------
           Der Pruefstand vom 25.09.2026 fand denselben Bauplan an drei
           Stellen: eine Frage, die nicht beantwortet wird; ein leeres
           Suchergebnis, das nicht kleiner wird; eine Buchung, der etwas
           fehlt. Jedes Mal stand dieselbe Nachricht drei-, vier-, achtmal
           im Chat. Jede einzelne Stelle ist repariert - aber es wird
           weitere geben, die ich noch nicht kenne.

           Deshalb hier eine Bremse, die nichts ueber den Grund wissen
           muss: Sagt das Modell zum dritten Mal fast dasselbe, sagt der
           Kern stattdessen, dass es nicht weitergeht, und gibt ab. Das
           ist auch die ehrlichere Nachricht - ein Agent, der dreimal
           dasselbe fragt, hat die Frage nicht gestellt, sondern nur
           wiederholt. */
        if (text && !nachricht.tool_calls) {
          const vorige = [...this.lauf.verlauf].reverse()
            .filter((n) => n.rolle === "bot" && n.vomModell && n.text).slice(0, 2).map((n) => n.text);
          if (vorige.length === 2 && vorige.every((v) => this.aehnlich(v, text) >= 0.8)) {
            this.notieren("festgefahren", { text: text.slice(0, 160) });
            text = "Ich komme hier gerade nicht weiter und wiederhole mich. Sag mir in einem Satz, was ich als Nächstes tun soll, oder schau selbst in der Liste weiter - ich bin da, wenn du etwas wissen willst.";
            nachricht.content = text;
            antwort.chips = ["Ich schaue selbst weiter", "Fang noch mal von vorn an"];
          }
        }
        /* Der Kern setzt die Nachricht zusammen.
           ----------------------------------------------------------------
           Modellteil: der Anschluss an das, was die Person gesagt hat.
           Kernteil: die Frage des Fahrplans. Fragezeichen aus dem
           Modellteil fliegen raus - stellt es doch eine eigene Frage,
           stuenden zwei in der Nachricht. Fehlt die Aufnahme dessen, was
           gerade neu hereinkam, traegt der Kern sie nach.

           Damit sind vier Fehlerklassen ausgeschlossen statt gebeten:
           zwei Fragen, woertliche Wiederholung, Frage ueber die Frage,
           falsches Thema. */
        let fpJetzt = null;
        let kernSatzImZug = null;
        // Gilt fuer beide Bloecke unten: den, der die Nachricht
        // zusammensetzt, und den, der die Chips setzt.
        /* Ein laufender Regionsvergleich beantwortet die Lockerungsfrage - auch
           wenn die Person es als Frage formuliert hat ("was fuer Regionen
           empfiehlst du?"). Dann stellt der Kern im selben Zug seine
           Regionsfrage (22.11.2026). */
        const regionFrageFaellig = !!(this.lauf.regionVergleich && !this.lauf.regionVergleich.gefragt);
        const freierZug = !regionFrageFaellig && ["frage", "einwand", "unklar", "sonstiges"].includes(this.lauf.nachrichtArt);
        if (!nachricht.tool_calls) {
          // Falls das Modell in diesem Zug kein stand_merken gerufen hat:
          // Die Nachricht wird trotzdem gewertet, bevor der Fahrplan
          // daraus eine Annahme macht.
          this.antwortWerten();
          // Monat per Knopf oder Selbstlesen: die Regionen der Richtung nachziehen (Regel 3d)
          Werkzeugkasten.richtungNachziehen(this, this.lauf.profil || {});
          fpJetzt = Werkzeugkasten.fahrplan(this.lauf.profil || {}, this.lauf);
          /* Eine Rueckfrage, die einmal vorgeht.
             ------------------------------------------------------------
             Hat die Person die Art offengelassen und nennt dann etwas, das
             es nur bei Hotels gibt (Halbpension, Sterne), fragt der Agent,
             ob eingegrenzt werden soll. Diese Frage tritt fuer genau einen
             Zug an die Stelle der naechsten Fahrplanfrage - sonst staenden
             zwei Fragen in einer Nachricht. `naechstes` faellt dabei weg,
             damit das offene Thema nicht als gefragt zaehlt; es kommt im
             naechsten Zug wieder. */
          /* Sie hat geantwortet, und nichts davon ist angekommen.
             ------------------------------------------------------------
             Nutzer am 29.09.2026: "Wenn er es partout nicht versteht,
             muss er nachfragen, bevor er falsche Annahmen macht."

             Erkennbar ist das genau hier: Das Modell hat die Nachricht
             als Antwort eingeordnet, das offene Thema ist dasselbe wie
             vorhin, und der Fahrplan fragt es wieder. Statt derselben
             Frage kommt dann eine, die den Zweifel ausspricht. Beim
             zweiten Mal greift weiter unten die Annahme - aber erst
             dann, und sie wird immer gesagt. */
          const offen = fpJetzt.naechstes;
          let standGleich = false;
          try { standGleich = !!this.lauf.standVorher && this.lauf.standVorher === JSON.stringify(this.lauf.profil || {}); } catch { standGleich = false; }
          /* Zweite Bedingung: Wuerde er sich wortgleich wiederholen?
             ------------------------------------------------------------
             Der Stand allein reicht nicht. Auf "gerne im sommer" aendert
             sich im Profil nichts - der Monat steht ja weiter aus -, und
             trotzdem ist die Antwort angekommen: Der Fahrplan fragt
             danach nicht mehr offen nach der Zeit, sondern nach einem der
             drei Sommermonate. Am 30.09.2026 stand deshalb
             "Entschuldige, das habe ich nicht sicher verstanden" unter
             einem Satz, den der Agent sehr wohl verstanden hatte.

             Umgekehrt beim Tippfehler "Augus": Da kam wortgleich dieselbe
             Frage noch einmal - und genau das ist das Zeichen, dass
             nichts angekommen ist.

             Die zweite Fassung einer Frage (jedes Thema hat zwei, damit
             sich nichts woertlich wiederholt) zaehlt dabei nicht als
             Aenderung: Beide stehen in derselben Liste, und der Wechsel
             kommt vom Zaehler, nicht von dem, was die Person gesagt hat. */
          const satzJetzt = fpJetzt.satz;
          const wuerdeWiederholen = this.wiederholtDieFrage(offen, satzJetzt);
          // Eine Rueckfrage je Zug. Kommt die Tippfehler-Vermutung, tritt die
          // Art-Rueckfrage darunter zurueck - sonst stuenden zwei Fragen da,
          // und die Vermutung waere weg, obwohl sie als gestellt gilt.
          let tippGestellt = false;
          const letzteNachricht = [...this.lauf.gespraech].reverse().find((x) => x.role === "user")?.content || "";

          /* Zwei Gegenproben, bevor er sich entschuldigt.
             ------------------------------------------------------------
             Gemeldet am 01.10.2026: "in 2 monaten" - das Modell antwortete
             "Dezember ist eine gute Zeit fuer viele Reiseziele", und
             direkt dahinter stand "Entschuldige, das habe ich nicht
             sicher verstanden". Verstanden war es, nur nicht aufgenommen.

             Der Stand allein ist also kein Beweis. Zwei Zeichen sprechen
             dagegen, und jedes einzelne genuegt:

               - Im Zug wurde etwas verworfen. Dann hat das Modell einen
                 Wert geliefert und der Kern ihn abgelehnt.
               - Das Modell nennt in seinem eigenen Satz einen Wert des
                 offenen Themas ("Dezember", "Kreta", "Hannover").

             In beiden Faellen faellt die Entschuldigung weg. Was an ihre
             Stelle tritt, haengt davon ab, wie sicher die Lage ist: Laesst
             sich die Vermutung an dem festmachen, was die Person gesagt
             hat, fragt der Kern mit dem Wert nach ("Meinst du Dezember?",
             siehe gleich darunter). Sonst kommt einfach die Frage noch
             einmal.

             Die konservative Richtung ist in beiden Faellen die richtige:
             Eine ausgebliebene Entschuldigung kostet nichts, eine falsche
             kostet das Zutrauen in den Agenten. */
          /* Wer gerade etwas uebernommen hat, entschuldigt sich nicht.
             ------------------------------------------------------------
             Gemeldet am 05.11.2026 aus dem Testlauf: Auf "lappland ist
             fuer mich keine option" antwortete der Agent

               "Ich habe Lappland ausgeschlossen. Entschuldige, das habe
                ich nicht sicher verstanden."

             - zwei Saetze, die einander widersprechen. Verstanden hatte
             er es, `regionenLesen` hatte den Ausschluss uebernommen und
             die Merkleiste zeigte ihn. Die Entschuldigung haengt aber am
             OFFENEN THEMA des Fahrplans, und zu dem hatte sie nichts
             gesagt.

             `zuletztGemerkt` wird je Zug geleert und fuehrt, was der Kern
             aus diesem Zug in den Stand uebernommen hat. Steht da etwas,
             ist etwas angekommen - auch wenn es ein anderes Thema war. */
          const zeigtVerstaendnis = !!this.lauf.verworfenImZug
            || (this.lauf.zuletztGemerkt || []).length > 0
            || !!Werkzeugkasten.themaWortImText(offen, text);
          /* Der mittlere Fall: unsicher, nicht unverstanden.
             ------------------------------------------------------------
             Die Person hat ueber die Zeit gesprochen, einen Monat aber
             nicht genannt, und der Kern musste den Vorschlag des Modells
             ablehnen. Dann fragt er mit dem Wert nach, statt die offene
             Frage zu stellen. Aufgenommen wird nichts, bis sie
             bestaetigt - dieselbe Regel wie bei der Tippfehler-Vermutung,
             nur mit einer anderen Quelle.

             Diese Pruefung haengt NICHT daran, dass das Thema vorher
             schon gefragt wurde. Am 01.10.2026 im Test: Auf "so gegen
             Ende des Jahres" - ungefragt gesagt - antwortete der Agent
             "Dezember ist eine gute Wahl fuer viele Reiseziele. Wann soll
             es denn ungefaehr losgehen?" Dieselbe Taubheit wie vorher,
             nur ohne Entschuldigung. Wer einen Monat im Kopf hat und ihn
             ausspricht, soll gefragt werden, ob er stimmt - gleich beim
             ersten Mal. */
          /* Wer fragt, hat nicht danebengeantwortet (18.11.2026).
             ------------------------------------------------------------
             Gemeldet aus Bens Durchlauf, zwei Faelle in einem Lauf:

             Auf "Bietet ihr auch Fluege an Weihnachten an?" antwortete
             das Modell richtig - und der Kern haengte "Entschuldige, das
             habe ich nicht sicher verstanden" daran. Und auf "was ist
             der unterschied?" zur Verpflegung ersetzte der Kern die
             Erklaerung des Modells ganz durch seine eigene Frage; die
             Person bekam die Optionen noch einmal vorgelesen statt einer
             Antwort. Beim zweiten Versuch ("was bedeutet all inclusiv
             denn?") dasselbe.

             Beide Stellen verlangen `nachrichtArt === "antwort"`, und
             das Modell hatte beide Fragen als Antwort eingestuft. Darauf
             darf sich der Kern nicht verlassen - ein Fragezeichen sieht
             er selbst. Dieselbe Lehre wie bei der Annahme am 17.11.

             Die Folge war schlimmer als eine ueberfluessige
             Entschuldigung: Mit `kernFragt` ERSETZT der Kern den Text
             des Modells. Eine richtige Antwort ging damit verloren. */
          /* Nach dem Anhalten: "Weitermachen" ist keine Antwort (22.11.2026).
             Gemeldet: Angehalten, weitergemacht - und im Chat stand
             "Entschuldige, das habe ich nicht verstanden". Der Kern hatte
             das Wort als Antwort auf die offene Frage (Reisezeit) gewertet.
             Der Zug setzt die Arbeit fort; die Frage kommt danach wieder. */
          const istFortsetzung = !!this.lauf.fortsetzungText
            && String(letzteNachricht || "").trim().toLowerCase() === this.lauf.fortsetzungText;
          if (istFortsetzung) { this.lauf.fortsetzungText = null; this.notieren("fortsetzung_keine_antwort", {}); }
          const fragtZurueck = this.lauf.nachrichtArt === "frage"
            || this.lauf.nachrichtArt === "unklar"
            || istFortsetzung
            || /\?\s*$/.test(String(letzteNachricht || "").trim());
          if (!freierZug && !tippGestellt && offen && fpJetzt.satz && !fragtZurueck
            && this.lauf.nachrichtArt === "antwort") {
            const unsicher = Werkzeugkasten.unsicherRueckfrage(offen, this.lauf, letzteNachricht, text);
            if (unsicher) {
              (this.lauf.unsicherGefragt ||= {})[offen] = unsicher.label;
              tippGestellt = true;
              /* Der Zaehler laeuft mit, obwohl es keine Entschuldigung
                 gibt: Angekommen ist auch hier nichts, und ohne ihn
                 wuerde der Kern nach einem "Nein" sofort einen Monat
                 annehmen, statt noch einmal zu fragen. */
              const n2 = (this.lauf.nichtVerstanden ||= {});
              n2[offen] = (n2[offen] || 0) + 1;
              this.notieren("unsicher_rueckfrage", { thema: offen, vermutung: unsicher.label });
              fpJetzt = { ...fpJetzt, satzRoh: satzJetzt, satz: unsicher.satz, chips: unsicher.chips.join(" | "), kernFragt: true };
            }
          }
          if (!freierZug && !tippGestellt && offen && offen === this.lauf.zuletztGefragt && standGleich
            && wuerdeWiederholen && !zeigtVerstaendnis && !fragtZurueck
            && this.lauf.nachrichtArt === "antwort" && fpJetzt.satz) {
            const n = (this.lauf.nichtVerstanden ||= {});
            n[offen] = (n[offen] || 0) + 1;
            const letzte = letzteNachricht;
            this.notieren("antwort_nicht_verstanden", { thema: offen, mal: n[offen], text: String(letzte).slice(0, 80) });
            if (n[offen] === 1) {
              /* Steht ein verschriebenes Wort da, kommt die Vermutung.
                 ------------------------------------------------------------
                 "Gerne im Augus" ist eine Antwort, nur falsch getippt. Statt
                 der Entschuldigung fragt der Kern dann mit seiner Vermutung
                 nach ("Meinst du August?"). Aufgenommen wird dabei nichts -
                 das passiert erst mit dem Ja der Person.

                 Die Vermutung tritt an die Stelle der Entschuldigung, sie
                 kommt nicht zusaetzlich: Beide gehoeren in denselben ersten
                 Anlauf, und der zweite bleibt frei fuer die offene Frage.
                 Am Zaehler aendert sich deshalb nichts - die Annahme nach
                 zwei Anlaeufen greift wie bisher. */
              const tipp = Werkzeugkasten.tippfehlerRueckfrage(offen, letzte, this.lauf);
              if (tipp) {
                (this.lauf.tippfehlerGefragt ||= {})[offen] = tipp.label;
                tippGestellt = true;
                this.notieren("tippfehler_rueckfrage", { thema: offen, vermutung: tipp.label });
                fpJetzt = { ...fpJetzt, satzRoh: satzJetzt, satz: tipp.satz, chips: tipp.chips.join(" | "), kernFragt: true };
              } else if (Werkzeugkasten.eigeneReaktion(text)) {
                /* Das Modell ist selbst auf die Nachricht eingegangen und fragt
                   weiter (27.12.2026, Tom: auf ein Kompliment kam "Entschuldige,
                   das habe ich nicht sicher verstanden"). Dann gilt sein Text. */
                this.notieren("modell_reagiert", { thema: offen });
              } else {
                /* Die Rueckfrage tritt vor die Frage, nicht an ihre Stelle.
                   `satzRoh` haelt den Satz ohne diesen Vorspann fest, damit
                   der Vergleich im naechsten Zug nicht daran scheitert. */
                fpJetzt = { ...fpJetzt, satzRoh: satzJetzt, kernFragt: true,
                  satz: `Entschuldige, das habe ich nicht sicher verstanden. ${fpJetzt.satz}` };
              }
            }
          }
          /* Zwei Rueckfragen vor der Art-Frage (01.11.2026).
             ------------------------------------------------------------
             Beide folgen demselben Muster: ein Satz, zwei Chips, eine
             Frage je Zug, `naechstes: null`, damit das offene Thema des
             Fahrplans danach von selbst wiederkommt.

             Reihenfolge: Der Widerspruch zuerst, weil dort eine Angabe
             der Person noch gar nicht uebernommen wurde und bis zur
             Antwort liegen bleibt. Die Engstelle danach - sie beschreibt
             einen Zustand, der auch einen Zug spaeter noch gilt. */
          let kernFrage = null;
          if (!freierZug && !tippGestellt) {
            /* Vor allem anderen: Sind das ueberhaupt Kinder?
               (18.11.2026) Solange diese Frage offen ist, sind alle
               anderen hinfaellig - die Gruppengroesse steckt in jeder
               Suche. Deshalb ganz vorn in der Kette. */
            const kf = Werkzeugkasten.kinderErwachsenRueckfrage(this.lauf.profil || {}, this.lauf);
            if (kf) {
              this.lauf.alterGefragt = true;
              this.notieren("kinder_erwachsen_rueckfrage", { alter: this.lauf.alterZuHoch });
              kernFrage = { ...kf, thema: "reisende" };
            }
            // Aenderung, waehrend ein Haus offen ist: erst bestaetigen, dann umstellen (26.11.2026)
            const uf = kernFrage ? null : this.umstellRueckfrage();
            if (uf) {
              this.lauf.umstellFrage = { id: uf.id, art: uf.art };
              this.notieren("umstellen_gefragt", { id: uf.id, art: uf.art });
              kernFrage = { ...uf };
            }
            /* Nachfragen statt still verwerfen (22.11.2026, siehe
               Werkzeugkasten.bestaetigungRueckfrage) - gleich nach der
               Kinder-Frage, weil auch sie die Gruppe betrifft. */
            // Nach dem Regionsvergleich: welche Regionen dazu? (22.11.2026)
            const rw = kernFrage ? null : Werkzeugkasten.regionWahlRueckfrage(this.lauf.profil || {}, this.lauf);
            if (rw) {
              this.notieren("region_wahl_gefragt", { kandidaten: rw.kandidaten });
              kernFrage = { ...rw };
            }
            const bf = kernFrage ? null : Werkzeugkasten.bestaetigungRueckfrage(this.lauf.profil || {}, this.lauf);
            if (bf) {
              for (const s of bf.schluesselListe || [bf.schluessel]) (this.lauf.bestaetigtGefragt ||= {})[s] = true;
              this.notieren("bestaetigung_gefragt", { schluessel: bf.schluessel });
              this.lauf.dauerWahl = bf.dauerWahl || null;
              if (bf.wirkung?.Ja) this.lauf.jaNeinOffen = { werte: bf.wirkung.Ja, satz: bf.satz, thema: bf.thema };
              kernFrage = { ...bf };
            }
            const wf = kernFrage ? null : Werkzeugkasten.widerspruchRueckfrage(this.lauf.profil || {}, this.lauf);
            if (wf) {
              (this.lauf.widerspruchGefragt ||= {})[wf.ziel] = true;
              this.notieren("widerspruch_rueckfrage", { ziel: wf.ziel, richtung: this.lauf.profil?.richtung });
              kernFrage = { ...wf, thema: "ziel" };
            } else if (!kernFrage) {
              /* Zuerst die Preiswarnung (21.11.2026, siehe
                 Werkzeugkasten.preisWarnung): Ist der Preis der Grund,
                 sagt sie, was die Haeuser kosten, und empfiehlt eine
                 Grenze. Danach gilt der Preis als besprochen - die
                 Engstelle fragt ihn nicht ein zweites Mal ab. */
              const pw = (typeof Werkzeugkasten.preisWarnung === "function" ? Werkzeugkasten.preisWarnung(this.lauf.profil || {}, this.lauf) : null)
                // Dasselbe fuer das Gesamtbudget (C11, 21.11.2026)
                || (typeof Werkzeugkasten.budgetWarnung === "function" ? Werkzeugkasten.budgetWarnung(this.lauf.profil || {}, this.lauf) : null);
              if (pw) {
                (this.lauf.preisGewarnt ||= {})[pw.grenze] = true;
                (this.lauf.engstelleGefragt ||= {}).preis = true;
                this.notieren("preis_warnung", { grenze: pw.grenze, empfohlen: pw.empfohlen, ...pw.zahlen });
                kernFrage = { ...pw, thema: null };
              }
              const ef = kernFrage ? null : Werkzeugkasten.engstelleRueckfrage(this.lauf.profil || {}, this.lauf);
              if (ef) {
                (this.lauf.engstelleGefragt ||= {})[ef.grund] = true;
                (this.lauf.engstelleZahl ||= {})[ef.grund] = this.lauf.letzteEngstelle?.jetzt;
                if (this.lauf.letzteEngstelle?.jetzt === 0) this.lauf.engstelleGefragt.leer = true;
                /* Die Frage bleibt offen, bis sie beantwortet ist - nicht
                   nur fuer den wortgleichen Chip. Begruendung beim
                   Schemafeld `ausweiten`. */
                this.lauf.engstelleOffen = { feld: ef.grund, werte: ef.werte || null, kandidaten: ef.kandidaten || [] };
                this.notieren("engstelle_rueckfrage", { feld: ef.grund, treffer: this.lauf.letzteEngstelle?.jetzt });
                kernFrage = { ...ef, thema: null };
              }
            }
          }
          /* Der Vorschlag statt der Annahme (20.11.2026): Der Knopf "Ja,
             ..." setzt genau die vorgeschlagenen Werte; "Etwas anderes"
             setzt nichts. Ein getipptes Ja liest der Kern am Anfang des
             naechsten Zugs (siehe `vorschlagOffen`). */
          /* Regel 2 (26.11.2026): statt "Ja, X | Etwas anderes" die
             Auswahlknoepfe; jeder setzt genau seinen Wert. */
          if (!kernFrage && fpJetzt?.vorschlag?.wirkung) {
            const v = fpJetzt.vorschlag;
            this.lauf.chipWirkung = Object.keys(v.wirkung).length ? { ...v.wirkung } : null;
            this.lauf.chipThema = v.thema;
            this.lauf.chipModell = Object.keys(v.wirkung).join("|");   // getippte Antworten liest das Modell (knopfFrageLesen, 09.12.2026)
            this.lauf.vorschlagOffen = null;
            this.notieren("auswahl_gefragt", { thema: v.thema, knoepfe: Object.keys(v.wirkung) });
            // Die Verpflegungsfrage als Artfrage nur einmal (06.12.2026, siehe fahrplan)
            if (v.thema === "art" && fpJetzt.naechstes === "verpflegung") this.lauf.verpflegungArtGefragt = (Number(this.lauf.verpflegungArtGefragt) || 0) + 1;
          }
          if (kernFrage) {
            this.lauf.chipWirkung = kernFrage.wirkung || null;
            this.lauf.chipThema = kernFrage.thema;
            fpJetzt = { ...fpJetzt, satz: kernFrage.satz, chips: kernFrage.chips.join(" | "),
              naechstes: null, nurKern: true };
          }
          const artFrage = !freierZug && !tippGestellt && !kernFrage && Werkzeugkasten.artRueckfrage(this.lauf.profil || {}, this.lauf);
          if (artFrage) {
            // Je Grund merken, nicht pauschal: Flug und Verpflegung sind
            // zwei verschiedene Abwaegungen fuer dieselbe Entscheidung.
            if (this.lauf.artGefragt === true) this.lauf.artGefragt = { verpflegung: 1, sterne: 1 };
            (this.lauf.artGefragt ||= {})[artFrage.grund] = (Number(this.lauf.artGefragt?.[artFrage.grund]) || 0) + 1;
            this.notieren("art_rueckfrage", { grund: artFrage.grund, offen: fpJetzt.naechstes });
            /* `fragtThema` fehlte hier, und das war der ganze Fehler
               (gemeldet 06.10.2026). Ohne diesen Eintrag fuehrt der Kern
               seine eigene Rueckfrage nicht als gestellt - die Antwort
               darauf ("Nur Hotels, mit Flug", ein Chip von ihm selbst)
               galt im naechsten Zug als beilaeufige Erwaehnung, landete
               in `artErwaehnt`, und daraus baute der Fahrplan die Frage
               "Du hattest vorhin Hotel geschrieben - soll ich nur danach
               suchen?". Dieselbe Luecke wie beim Datum am 02.10.2026,
               nur an einer anderen Frage. */
            this.lauf.chipWirkung = artFrage.wirkung || null;
            this.lauf.chipThema = "art";
            fpJetzt = { ...fpJetzt, satz: artFrage.satz, chips: artFrage.chips.join(" | "), naechstes: null, nurKern: true, fragtThema: "art" };
          }
          /* Die Namen gehen nicht auf: fragen, bevor etwas eingetragen wird. */
          if (!freierZug && !tippGestellt && !artFrage && !kernFrage && fpJetzt.satz !== null) {
            const nf = Werkzeugkasten.namenRueckfrage(this.lauf.profil || {}, this.lauf);
            if (nf) {
              this.lauf.namenGefragt = true;
              tippGestellt = true;
              this.notieren("namen_rueckfrage", { noetig: this.lauf.namenUnklar?.noetig || null });
              fpJetzt = { ...fpJetzt, satz: nf.satz, chips: (nf.chips || []).join(" | "), naechstes: null, nurKern: true };
            }
          }
          /* Der genaue Anreisetag, einmal nach dem Monat.
             ------------------------------------------------------------
             Auch das ist eine Rueckfrage fuer genau einen Zug: Das offene
             Thema des Fahrplans bleibt stehen und kommt danach von selbst
             wieder (`naechstes: null`). Sie tritt hinter die anderen
             beiden zurueck - eine Frage je Nachricht.

             Die erste Stufe wird im naechsten Zug aufgeloest, in beide
             Richtungen: entweder folgt die konkrete Frage nach dem Tag,
             oder das Thema ist erledigt (9). Ohne dieses feste Auflösen
             haenge die Entscheidung an der jeweils letzten Nachricht und
             koennte Zuege spaeter aus dem Nichts zuschlagen. */
          /* Die Sackgasse sagt der Kern.
             ------------------------------------------------------------
             Dreimal derselbe Werkzeugfehler heisst: Das Modell kommt aus
             der Schleife nicht heraus. Dann sagt der Kern, was blockiert,
             und fragt nach dem Weg - eine Frage, die wirklich weiterhilft,
             statt der vierten Bestaetigungsfrage. */
          if (!freierZug && this.lauf.werkzeugSackgasse) {
            const sg = this.lauf.werkzeugSackgasse;
            this.lauf.werkzeugSackgasse = null;
            this.lauf.werkzeugFehler = {};
            this.notieren("sackgasse_gesagt", { werkzeug: sg.werkzeug, fehler: sg.fehler.slice(0, 80) });
            fpJetzt = { ...fpJetzt, nurKern: true, kernFragt: true, naechstes: null,
              chips: "Anderes Haus | Anderer Zeitraum | Ich mache das selbst",
              // Fragezeichen aus dem Fehlertext raus: Eine Frage je Nachricht
              satz: `Hier komme ich nicht weiter: ${(() => { const s = sg.fehler.replace(/\s+/g, " ").replace(/\?/g, ".").trim(); return s.length <= 120 ? s.replace(/[.\s]+$/, "") : (s.match(/^.{20,160}?[.!](?=\s)/)?.[0] || `${s.slice(0, 117).replace(/\s+\S*$/, "")} …`).replace(/[.\s]+$/, ""); })()}. `
                + "Sollen wir ein anderes Haus nehmen, den Zeitraum ändern, oder machst du den Rest selbst?" };
          }
          /* Welche Rueckfrage diesen Zug belegt (12.11.2026).
             ------------------------------------------------------------
             Datum, Datumswiderspruch, Spanne und Verstaendnis schreiben
             alle in dieselbe Nachricht. Vorher reichte die Reihenfolge
             als Absprache, weil nur die ersten drei existierten und jede
             die naechste mit einer eigenen Bedingung ausschloss. Mit der
             vierten wurde daraus eine Kette, in der man ein Glied
             vergessen kann - `spanneFrage` zum Beispiel bleibt nach dem
             ersten Mal fuer immer gesetzt und haette die
             Verstaendnisfrage dauerhaft verschluckt.

             Also eine Marke statt vier Bedingungen: Wer die Nachricht
             nimmt, setzt sie; wer danach kommt, sieht nach. */
          let zugBelegt = false;
          /* Nicht ueber eine Rueckfrage der ersten Gruppe hinweg (21.11.2026,
             Pruefung der Regeln). `kernFrage` (Kinder, Ziel-Widerspruch,
             Preiswarnung, Engstelle) war hier nicht abgefragt: Datum, Grenze
             und Verstaendnis ueberschrieben ihren Satz - und weil sie sich
             schon als gestellt vermerkt hatte, kam sie nie wieder (etwa die
             Preiswarnung, wenn im selben Satz Monat und Preis standen).
             Diese Gruppe wartet jetzt bis zum naechsten Zug. */
          if (!freierZug && !tippGestellt && !artFrage && !kernFrage && !this.lauf.werkzeugSackgasse) {
            const p2 = this.lauf.profil || {};
            /* Der Widerspruch geht vor: Erst klaeren, welcher Monat
               gemeint ist, dann wieder nach dem Tag fragen. Zweimal, dann
               laeuft die Suche flexibel weiter - eine Rueckfrage, die
               sich nicht aufloest, darf das Gespraech nicht blockieren. */
            const wid = this.lauf.datumWiderspruch;
            if (wid) {
              const mal = (this.lauf.datumWiderspruchMal || 0) + 1;
              if (mal > 2) {
                this.lauf.datumWiderspruch = null;
                this.lauf.datumFrage = 9;
                this.notieren("datum_widerspruch_aufgegeben", { tag: wid.tag, genannt: wid.genannt });
              } else {
                zugBelegt = true;
                this.lauf.datumWiderspruchMal = mal;
                this.notieren("datum_widerspruch_gefragt", { tag: wid.tag, genannt: wid.genannt, mal });
                fpJetzt = { ...fpJetzt, satz: wid.satz, chips: (wid.chips || []).join(" | "),
                  naechstes: null, fragtThema: "anreise", kernFragt: true };
              }
            }
            const datumFrage = this.lauf.datumWiderspruch ? null
              : Werkzeugkasten.datumRueckfrage(p2, this.lauf, letzteNachricht);
            if (datumFrage) {
              zugBelegt = true;
              this.lauf.datumFrage = datumFrage.stufe;
              this.notieren("datum_rueckfrage", { stufe: datumFrage.stufe, monat: p2.monat || null });
              fpJetzt = { ...fpJetzt, satz: datumFrage.satz,
                chips: (datumFrage.chips || []).join(" | "), naechstes: null, fragtThema: "anreise", kernFragt: true };
            } else if (!this.lauf.datumWiderspruch && ([1, 2, 3].includes(this.lauf.datumFrage) || (this.lauf.tagMitgefragt && p2.monat && !this.lauf.datumFrage))) {
              this.lauf.tagMitgefragt = false;
              // Beantwortet - und ob ein Tag dabei herauskam, ist ein Messwert
              const hatDatum = !!(p2.anreise || (p2.von && p2.bis));
              this.lauf.datumFrage = 9;
              this.notieren("datum_geklaert", { hatDatum });
              /* Kam nach zwei Anlaeufen kein Tag, wird nicht einer
                 angenommen und auch nicht geschwiegen: Der Agent sagt,
                 dass er flexibel im Monat weitersucht. Sonst stand die
                 Person vor einer Suche ohne Tag und vor einem gesperrten
                 Buchungsknopf, ohne zu wissen, warum. */
              if (!hatDatum && !p2.flug) {
                const monatWort = typeof MONATSNAMEN !== "undefined" && p2.monat ? MONATSNAMEN[p2.monat - 1] : null;
                /* Ueber den Annahme-Platz, nicht als eigene Nachricht:
                   Der Satz gehoert vor die naechste Frage, nicht in eine
                   zweite Sprechblase. Zwei Blasen hintereinander sind
                   genau das, was der Nutzer als "doppelte Antworten"
                   meldet. Sagt sie spaeter doch einen Tag, faellt der
                   Satz von selbst weg (annahmeGilt). */
                if (monatWort) {
                  (this.lauf.annahmeOffen ||= []).push({ thema: "anreise",
                    text: `Ich suche dann flexibel im ${monatWort} weiter, den genauen Tag legen wir vor der Buchung fest.`,
                    felder: { anreise: null } });
                }
              }
            }
            /* Die Temperaturgrenze: einmal fragen statt vorgeben.
               ----------------------------------------------------------
               Steht keine Datumsfrage an, kommt sie hier - und nur dann,
               damit nie zwei Rueckfragen in einer Nachricht stehen. */
            // Nicht ueber die Datums-/Monatsfrage hinweg (26.11.2026: die Silvester-Frage wurde ueberschrieben)
            // Gilt die Temperatur nicht mehr ("doch lieber ans Meer"), ist die Gradfrage erledigt (26.12.2026)
            if (this.lauf.spanneWieder && (p2.zielId || !["warm", "kalt"].includes(p2.richtung))) this.lauf.spanneWieder = null;
            if (!datumFrage && !zugBelegt && this.lauf.spanneWieder) {
              // G17: die Gradfrage noch einmal, enger und mit Auswahl
              const sw = this.lauf.spanneWieder;
              this.lauf.spanneWieder = null;
              const warm = p2.richtung !== "kalt";
              const g = [...new Set([sw.grenze, ...(sw.stufen || []), sw.weiter].map(Number).filter(Number.isFinite))]
                .sort((x, y) => (warm ? y - x : x - y)).slice(0, 3);
              if (g.length >= 2) {
                const wort = warm ? "ab" : "bis";
                const liste = `${g.slice(0, -1).map((x) => `${wort} ${x}`).join(", ")} oder ${wort} ${g[g.length - 1]} Grad`;
                this.lauf.spanneOffen = { grenze: sw.grenze, weiter: sw.weiter, stufen: g };
                zugBelegt = true;
                this.notieren("spanne_nochmal", { stufen: g });
                fpJetzt = { ...fpJetzt, satz: `Damit ich die Regionen richtig eingrenze: Wie warm genau - ${liste}?`.replace("Wie warm genau", warm ? "Wie warm genau" : "Wie kühl höchstens"),
                  chips: g.map((x) => `${warm ? "Ab" : "Bis"} ${x} Grad`).join(" | "), naechstes: null, kernFragt: true };
              }
            }
            /* Nie nach der Vorlage (10.12.2026, Bens siebter Lauf): Unter den
               gerade gezeigten vier Haeusern stand "Wie kalt darf es hoechstens
               sein?" - eine Frage, die die eben gezeigte Auswahl in Frage stellt. */
            const nachVorlage = !!this.lauf.vorlageImZug || !!(this.lauf.letzteVorlage || []).length;
            if (!datumFrage && !zugBelegt && !nachVorlage) {
              const sp = Werkzeugkasten.spanneRueckfrage(p2, this.lauf);
              if (sp) {
                this.lauf.spanneFrage = 1;
                // Fuer die Antwort: welche zwei Zahlen zur Wahl standen
                // (siehe stand_merken, "Die Antwort auf die eigene Frage").
                this.lauf.spanneOffen = { grenze: sp.grenze, weiter: sp.weiter, stufen: sp.stufen || [] };
                zugBelegt = true;
                this.notieren("spanne_rueckfrage", { grenze: sp.grenze, weiter: sp.weiter,
                  jetzt: sp.jetzt, dann: sp.dann });
                fpJetzt = { ...fpJetzt, satz: sp.satz, chips: sp.chips.join(" | "), naechstes: null, kernFragt: true };
              }
            }
            /* Habe ich das richtig verstanden? (12.11.2026)
               ----------------------------------------------------------
               Ganz hinten in der Kette, und nur wenn keine andere
               Rueckfrage ansteht: Zwei Rueckfragen in einer Nachricht
               sind eine zu viel, und die Datums- und Spannenfrage haben
               Vorrang, weil ohne sie nicht gesucht werden kann.

               Die Frage ersetzt die Fahrplanfrage dieses Zugs nicht
               dauerhaft - `naechstes: null` heisst nur, dass sie in
               DIESER Nachricht nicht mitkommt. Der Zaehler des Themas
               bleibt unberuehrt, die offene Frage steht im naechsten Zug
               unveraendert wieder da. Sonst waere das Nachfragen ein
               verbrauchter Anlauf, und das Gegenteil waere erreicht:
               weniger Fragen bis zur Annahme, nicht mehr. */
            const vr = zugBelegt ? null : Werkzeugkasten.verstaendnisRueckfrage(p2, this.lauf);
            if (vr) {
              zugBelegt = true;
              (this.lauf.rueckversichert ||= {})[vr.feld] = true;
              this.lauf.unsicher = (this.lauf.unsicher || []).filter((f) => f !== vr.feld);
              /* Aus einem verworfenen Wert steht die Zahl nicht im Stand,
                 sondern nur in der Frage (21.11.2026). Gemerkt wird
                 deshalb der gefragte Wert, damit ein "Ja" ihn setzen kann. */
              const gefragt = vr.ausVerworfen ? this.lauf.verworfenWert?.[vr.feld] : p2[vr.feld];
              this.lauf.rueckfrageOffen = { feld: vr.feld, wert: JSON.parse(JSON.stringify(gefragt ?? null)),
                ...(vr.ausVerworfen ? { ausVerworfen: true } : {}) };
              this.notieren("verstaendnis_rueckfrage", { feld: vr.feld, wert: this.lauf.rueckfrageOffen.wert });
              fpJetzt = { ...fpJetzt, satz: vr.satz, chips: (vr.chips || []).join(" | "),
                naechstes: null, fragtThema: null, kernFragt: true };
            }
          }
          /* Zwei Ebenen.
             ------------------------------------------------------------
             Hat die Person geantwortet, fuehrt der Fahrplan weiter: Der
             Kern haengt seine Frage an (Ebene 1). Hat sie gefragt,
             widersprochen oder etwas gesagt, wofuer es kein Feld gibt,
             tritt der Kern zur Seite (Ebene 2): Das Modell antwortet frei
             und darf selbst fragen. Die offene Frage des Fahrplans kommt
             im naechsten Zug wieder - nicht an dieselbe Nachricht geklebt.

             Bis zum 27.09.2026 gab es diese Ebene nicht. Der Kern hatte
             immer einen Fragesatz, und dem Modell wurden die Fragezeichen
             aus dem Vorspann geschnitten. Alles, was nicht ins Schema
             passte, wurde damit unterdrueckt - genau das machte den
             Agenten starr. */
          if (freierZug && fpJetzt.satz) {
            this.notieren("freier_zug", { art: this.lauf.nachrichtArt, offen: fpJetzt.naechstes });
            // Die Artfrage zaehlt auch hier mit - sonst kaeme sie bei lauter Zwischenfragen endlos (24.12.2026)
            const ag = fpJetzt.naechstes === "verpflegung" ? Werkzeugkasten.artRueckfrage(this.lauf.profil || {}, this.lauf) : null;
            if (ag) this.lauf.artGefragt = { ...(this.lauf.artGefragt || {}), [ag.grund]: (Number(this.lauf.artGefragt?.[ag.grund]) || 0) + 1 };
          }
          /* Auch wenn der Kern seine Frage zurueckhaelt, wird die Annahme
             gesagt. Sonst bliebe sie liegen, bis die Person wieder auf
             eine Frage antwortet - und bis dahin stuende ein Wert in der
             Uebersicht, ueber den niemand gesprochen hat. */
          if (freierZug && ((this.lauf.annahmeOffen || []).length || this.lauf.uebernahmeSatz)) {
            const offen = [this.lauf.aenderungSatz, this.lauf.uebernahmeSatz,
              ...Werkzeugkasten.annahmeSaetze(this.lauf, this.lauf.profil)].filter(Boolean).join(" ");
            this.lauf.annahmeOffen = [];
            this.lauf.uebernahmeSatz = null;
            this.lauf.aenderungSatz = null;
            this.notieren("annahme_gesagt", { satz: offen.slice(0, 120), frei: true });
            text = `${String(text || "").trim()} ${Werkzeugkasten.zahlNurEinmal(offen, text)}`.trim();
            nachricht.content = text;
          }
          if (fpJetzt.satz && !freierZug) {
            /* Das Modell bekommt den Fragesatz des Kerns zu sehen, damit es
               ihn nicht noch einmal stellt - und schreibt ihn gelegentlich
               trotzdem in seinen Vorspann. Dann stand der Satz zweimal da:
               "Du kannst mir auch einfach ein Datum nennen. Welcher
               Anreisetag soll es sein? Du kannst mir auch einfach ein Datum
               nennen." Saetze, die in der Frage des Kerns schon vorkommen,
               fallen weg. */
            const norm = (x) => String(x).toLowerCase().replace(/[^a-zäöüß0-9]/g, "");
            // Auch das, was der Kern in diesem Zug schon selbst gesagt hat
            // (etwa die Begruendung einer eigenen Entscheidung), faellt
            // aus dem Vorspann des Modells - sonst steht es zweimal da.
            /* Nur Annahmen, die noch gelten. Ein Satz, der in einem
               frueheren Zug beschlossen wurde, ist hinfaellig, sobald die
               Person den Wert selbst genannt hat. */
            /* Was die Aenderung bewirkt, steht vor der Uebernahme und vor
               den Annahmen: Sie ist die Antwort auf das, was die Person
               gerade gesagt hat. */
            const annahmen = [this.lauf.aenderungSatz, this.lauf.uebernahmeSatz,
              ...Werkzeugkasten.annahmeSaetze(this.lauf, this.lauf.profil)]
              .filter((x) => x && !Werkzeugkasten.reisendeSchonGesagt(x, text)).join(" ");
            /* Ein Autor je Nachricht.
               ----------------------------------------------------------
               Bis v=394 schrieben beide in dieselbe Nachricht: Das Modell
               den Vorspann, der Kern Quittung, Annahme und Frage
               dahinter. Jeder gemeldete Doppler sass in dieser Naht, und
               jede Gegenmassnahme war ein weiterer Filter, der dem einen
               wegstrich, was der andere schon gesagt hatte.

               Jetzt schreibt das Modell die ganze Nachricht - mit der
               Frage, die der Kern geplant hat, in eigenen Worten - und
               der Kern prueft sie gegen den Plan. Haelt sie ihn nicht
               ein, nimmt er seinen eigenen Satz; das ist genau die
               Nachricht, die vorher immer kam. Der schlechteste Fall ist
               damit der alte Stand.

               Zwei Faelle bleiben beim Kern: wenn er selbst etwas
               entschieden hat (Annahme, Aenderung, Uebernahme) - dort
               zaehlt der genaue Wortlaut mehr als der Ton -, und wenn die
               Frage nicht aus dem Fahrplan kommt, sondern eine Rueckfrage
               ist (`nurKern`). */
            const planThema = fpJetzt.naechstes || fpJetzt.fragtThema || null;
            const quittungWorte = Werkzeugkasten.aufnahmeWorte(this.lauf, this.lauf.profil);
            let ausDemModell = null;
            /* Eine Rueckfrage des Kerns schreibt der Kern.
               ----------------------------------------------------------
               Tippfehler-Vermutung, Datumsfrage, Widerspruch,
               Temperaturgrenze: Diese Saetze treten an die Stelle der
               geplanten Frage, NACHDEM das Modell geantwortet hat. Es
               hat seine Nachricht also fuer eine andere Frage
               geschrieben und kann die Rueckfrage nicht enthalten -
               `kernFragt` sperrt den Modellweg fuer diesen Zug. Ohne
               diese Sperre waere die Rueckfrage still verschwunden,
               sobald die Nachricht des Modells den Vertrag zufaellig
               erfuellt. */
            /* Ueber Regionen spricht in diesem Zug nur der Kern (22.11.2026).
               ----------------------------------------------------------
               Gemeldet: "Kapstadt habe ich ergaenzt, das passt dann zu den
               kaelteren Zielen" - Kapstadt hat im Maerz 26 Grad. Das Modell
               kannte die Zahl nicht und schrieb einen Satz, der zur Bitte
               passte. Ben entschied: Sagt der Kern selbst etwas zu Zielen,
               Regionen oder der Gradgrenze, faellt alles weg, was das Modell
               dazu schreibt - und seine ganze Nachricht wird nicht
               uebernommen, sondern der Kern setzt sie zusammen. */
            // Nur, wenn ein Regionssatz des Kerns WIRKLICH in dieser Nachricht steht
            const regionKernImZug = Werkzeugkasten.regionSpricht(this.lauf, annahmen);
            if (regionKernImZug) this.notieren("region_nur_kern", {});
            if (!fpJetzt.nurKern && !fpJetzt.kernFragt && !annahmen && !regionKernImZug && planThema) {
              const pr = Werkzeugkasten.nachrichtPruefen(text, {
                profil: this.lauf.profil || {},
                lauf: this.lauf,
                thema: planThema,
                quittungWorte,
                etwasGemerkt: (this.lauf.zuletztGemerkt || []).length > 0,
                lageGesagt: !!this.lauf.lageGesagtImZug,
                // Was der Kern in diesem Zug schon gesagt hat, darf nicht
                // noch einmal kommen - auch nicht umschrieben
                // Dazu die letzten Nachrichten des Agenten: Am 03.10.2026
                // stand "Warm heisst im August fuer mich 14 Regionen ..." in
                // zwei Nachrichten hintereinander - verschiedene Zuege, also
                // sah der Vergleich nur einen davon
                schonGesagt: [...(this.lauf.abgeleitet || []).map((x) => x.satz),
                  this.lauf.lageImZug, this.lauf.lageSatzImZug,
                  ...(this.lauf.verlauf || []).filter((n) => n.rolle === "bot").slice(-3).map((n) => n.text)].filter(Boolean),
              });
              if (pr.ok) {
                ausDemModell = String(text).replace(/\s+/g, " ").trim();
                this.notieren("nachricht_vom_modell", { thema: planThema });
              } else {
                this.notieren("eigener_satz", { grund: pr.grund, thema: planThema,
                  text: String(text || "").replace(/\s+/g, " ").slice(0, 160) });
              }
            }
            const frageNorm = norm(`${(this.lauf.abgeleitet || []).map((x) => x.satz).join(" ")} ${annahmen} ${fpJetzt.satz}`);
            /* Auch die Umschreibung faellt weg, nicht nur die Kopie.
               ------------------------------------------------------------
               Am 27.09.2026 stand im Chat: "Die Filter sind gesetzt, ich
               kann dir die Haeuser raussuchen oder du schaust selbst durch
               die Liste." - und direkt dahinter die Frage des Kerns, die
               dasselbe sagt. Der Vergleich Zeichen fuer Zeichen findet das
               nicht: Es ist kein Zitat, sondern eine Paraphrase.

               Deshalb zusaetzlich ein Vergleich ueber die Woerter. Teilt
               ein Satz des Vorspanns die Haelfte seiner Inhaltswoerter mit
               der Frage des Kerns, sagt er nichts Eigenes mehr. Kurze
               Saetze ("Alles klar.", "Juni merke ich mir.") bleiben: Unter
               vier Inhaltswoertern ist der Anteil kein Mass. */
            const woerter = (x) => new Set(String(x).toLowerCase().match(/[a-zäöüß]{5,}/g) || []);
            /* Verglichen wird mit allem, was der Kern in diesem Zug sagt -
               nicht nur mit seiner Frage (09.11.2026).
               ----------------------------------------------------------
               Gemeldet: "Alles klar, bis 25 Grad. Damit kommt Tirol dazu -
               jetzt 3 Regionen statt 2." und in der naechsten Blase
               "Alles klar, bis 25 Grad, damit kommt Tirol als dritte
               Region dazu." Der erste Satz kam vom Kern (`abgeleitet`),
               der zweite vom Modell.

               Die Umschreibungssperre eine Zeile tiefer gab es laengst,
               sie verglich aber nur mit der FRAGE des Kerns - und die
               ging hier um den Flug. Was der Kern in derselben Nachricht
               sonst noch sagt, war ihr unbekannt. Jetzt zaehlt alles
               davon, und derselbe Satz kommt nicht zweimal. */
            const kernWoerter = woerter(`${(this.lauf.abgeleitet || []).map((x) => x.satz).join(" ")} ${annahmen} ${fpJetzt.satz}`);
            const sagtDasselbe = (x) => {
              const w = [...woerter(x)];
              // Drei Inhaltswoerter reichen: "Die Filter sind schon
              // eingestellt." hatte genau drei und rutschte deshalb am
              // 28.09.2026 durch - direkt vor die Frage des Kerns, die
              // dasselbe sagte.
              if (w.length < 3) return false;
              return w.filter((y) => kernWoerter.has(y)).length / w.length >= 0.5;
            };
            /* Und was er vor zwei Nachrichten schon gesagt hat.
               ------------------------------------------------------------
               Am 01.10.2026 stand "August merke ich mir." zweimal im
               selben Gespraech: einmal, als der Monat ankam, und noch
               einmal zwei Zuege spaeter, als nichts Neues dazukam. Das
               Modell soll aufnehmen, was neu ist - hat es nichts
               aufzunehmen, soll es schweigen. Tut es das nicht, faellt der
               Satz hier weg.

               Nur laengere Saetze: "Alles klar." darf zweimal vorkommen,
               das ist Gespraech und keine Wiederholung. Und nur in
               Antwortzuegen - fragt die Person zweimal dasselbe, soll er
               zweimal antworten duerfen (bei "frage" laeuft dieser Block
               ohnehin nicht). */
            const frueher = (this.lauf.verlauf || []).filter((n) => n.rolle === "bot")
              .slice(-4).map((n) => norm(n.text || ""));
            const schonGesagt = (x) => { const n = norm(x); return n.length > 14 && frueher.some((f) => f.includes(n)); };
            /* Tritt eine Rueckfrage an die Stelle der geplanten Frage,
               faellt der Vorspann des Modells weg.
               ----------------------------------------------------------
               Es hat ihn fuer die andere Frage geschrieben. Am 01.10.2026
               stand deshalb "Economy, Premium Economy." vor der Frage, ob
               auf Hotels eingegrenzt werden soll - ein Rest der
               Klassenfrage, die gar nicht mehr kam. Was aufgenommen wurde,
               sagt der Kern gleich darunter ohnehin selbst. */
            /* Eine Begruessung ist kurz - und daran scheiterte sie.
               ----------------------------------------------------------
               Die Laengengrenze unten (neun Zeichen ohne Satzzeichen)
               haelt Bruchstuecke heraus, "Also." oder "Und dann.". Eine
               Begruessung ist genauso kurz: "Hallo!" hat fuenf Zeichen,
               "Guten Tag!" acht. Gemeldet am 01.10.2026: Der Agent
               begruesste nicht mehr, sondern fragte stumpf. Ob es auffiel,
               war Zufall - schrieb das Modell "Hallo, mir geht es gut,
               danke.", rutschte der Satz ueber die Grenze.

               Also eine Ausnahme vor der Laengengrenze, und zwar genau
               einmal je Gespraech (`lauf.gegruesst`). Sonst stuende in
               jeder zweiten Nachricht wieder ein "Hallo!". */
            let gruessteJetzt = false;
            const istGruss = (x) => {
              const t2 = String(x).trim();
              return !this.lauf.gegruesst && !gruessteJetzt && t2.length <= 40
                && /^(hallo|hi|hey|moin|servus|guten (tag|morgen|abend)|grüß|gruess|schön, dass)\b/i.test(t2);
            };
            let vorspann = fpJetzt.nurKern ? "" : Werkzeugkasten.saetze(String(text || ""))
              /* Die Auswahl zu einer gestrichenen Frage geht mit (26.12.2026):
                 "Berlin, Duesseldorf, ... oder Zuerich." stand allein da. */
              .filter((x, i, alle) => !(i && /\?\s*$/.test(alle[i - 1]) && /^[^:]*,[^:]*\boder\b[^,]*$/i.test(x) && !/\b(ich|du|ihr|wir|es|sie|ist|sind)\b/i.test(x)))
              .filter((x) => x.trim() && !/\?/.test(x))
              /* Ein Angebot gehoert zu seiner Frage (06.12.2026). Faellt die
                 Frage des Modells weg, weil der Kern seine eigene stellt,
                 stand "Wenn es dir gleich ist, suche ich den passendsten aus."
                 allein VOR der Frage des Kerns - im Wiederholungstest mit
                 Bens Gespraech auf "gerne im sommer". */
              .filter((x) => !/^\s*(wenn es dir (gleich|egal) ist|sonst (lege|lasse|rechne|nehme|suche)|oder (ist|soll|darf) )/i.test(x))
              .filter((x) => { if (istGruss(x)) { gruessteJetzt = true; return true; } const n = norm(x); return n.length > 8 && !frageNorm.includes(n); })
              .filter((x) => !sagtDasselbe(x))
              .filter((x) => !schonGesagt(x))
              .filter((x) => !(regionKernImZug && Werkzeugkasten.regionRede(x)))
              .slice(0, this.lauf.faqImZug === (this.lauf.zugSeit || 0) && this.lauf.faqImZug ? 5 : 2).join(" ").trim();
            /* Zweimal dasselbe Quittieren.
               ----------------------------------------------------------
               Gemeldet am 02.10.2026: "Hoechstens 5000 Euro insgesamt
               merke ich mir. Das Budget von 5000 Euro insgesamt fuer die
               Unterkunft und den Flug merke ich mir." Der erste Satz kommt
               vom Kern, der zweite vom Modell. Die Pruefung lief bisher
               nur in eine Richtung: Der Kern sah nach, ob das Modell seine
               Formulierung schon gebracht hatte - umgekehrt nicht.

               Sagt der Kern ohnehin, was er aufgenommen hat, faellt das
               Quittieren des Modells weg. Es ist dieselbe Funktion in
               anderen Worten, und zwei davon klingen nach Schluckauf. */
            /* Quittieren darf nur der Kern.
               ----------------------------------------------------------
               Gemeldet am 02.10.2026: Die Person sagte "gerne 12 naechte",
               im Chat stand "12 Naechte merke ich mir" - und in der
               Uebersicht stand "Dauer 7 Naechte". Das Modell hatte die Zahl
               nur ausgesprochen, ohne sie ablegen zu lassen; der Kern wusste
               nichts von zwoelf und nahm nach zwei offenen Anlaeufen eine
               Woche an.

               Die Pruefung lief bisher nur, wenn der Kern selbst etwas zu
               quittieren hatte (`nachtrag`). Genau im schlimmen Fall hatte
               er nichts - und die falsche Zusage blieb stehen. Jetzt faellt
               jede Quittung des Modells weg, immer. Was wirklich im Stand
               liegt, sagt der Kern, und nur er kann es wissen.

               Dass das Modell einen Wert behauptet hat, den der Kern nicht
               hat, ist kein Schoenheitsfehler, sondern ein Messwert: Der
               Agent hat der Person etwas zugesagt, was nicht passiert ist. */
            // Die Liste steht bei Werkzeugkasten.QUITTUNG - eine Regel, eine Stelle
            const quittung = Werkzeugkasten.QUITTUNG;
            const stuecke = Werkzeugkasten.saetze(vorspann);
            const behauptet = stuecke.filter((x) => quittung.test(x));
            if (behauptet.length) vorspann = stuecke.filter((x) => !quittung.test(x)).join(" ").trim();
            /* Erst streichen, dann den eigenen Satz bauen - in dieser
               Reihenfolge.
               ----------------------------------------------------------
               `aufnahmeSatz` laesst weg, was im Vorspann schon steht. Lief
               es vor dem Streichen, trat das Modell mit "Ich merke mir 9
               Naechte." den Satz des Kerns beiseite - und wurde dann selbst
               gestrichen. Uebrig blieb die Zahl im Stand, von der niemand
               mehr etwas sagte. Was weggestrichen wird, darf nichts
               verdraengen. */
            // Was eine Annahme gleich ausfuehrlich sagt, wird nicht noch knapp
            // quittiert ("Maerz merke ich mir." vor dem Oster-Satz, 22.11.2026)
            const nachtrag = Werkzeugkasten.aufnahmeSatz(this, `${vorspann} ${annahmen || ""}`);
            if (behauptet.length && !nachtrag && !ausDemModell) {
              this.notieren("quittung_ohne_stand", { satz: behauptet.join(" ").slice(0, 160),
                gemerkt: this.lauf.zuletztGemerkt || [] });
            }
            if (nachtrag) vorspann = `${nachtrag} ${vorspann}`.trim();
            /* Die Annahme steht zwischen dem Anschluss und der Frage.
               ----------------------------------------------------------
               Erst aufnehmen, was die Person gerade gesagt hat, dann
               sagen, was der Kern dort annimmt, wo sie nichts gesagt hat,
               und dann die naechste Frage. Der Fahrplan hat den Satz
               abgelegt (`annahmeOffen`), hier wird er abgeholt - und zwar
               endgueltig, damit er nicht in einer spaeteren Nachricht ein
               zweites Mal auftaucht. */
            if (gruessteJetzt && (vorspann || ausDemModell)) this.lauf.gegruesst = true;
            if (ausDemModell && /^(hallo|hi|hey|moin|servus|guten (tag|morgen|abend))\b/i.test(ausDemModell)) {
              this.lauf.gegruesst = true;
            }
            if (annahmen) this.notieren("annahme_gesagt", { satz: annahmen.slice(0, 120) });
            this.lauf.annahmeOffen = [];
            this.lauf.uebernahmeSatz = null;
            this.lauf.aenderungSatz = null;
            text = ausDemModell
              || [vorspann, Werkzeugkasten.zahlNurEinmal(annahmen, vorspann), fpJetzt.satz].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
            nachricht.content = text;
            // Welcher Teil vom Kern stammt. Die Pruefungen beurteilen nur
            // den Teil des Modells - sonst zaehlt jede Kern-Frage als
            // dessen Fehler (die Verpflegungsfrage nennt All Inclusive,
            // und der Pruefstand meldete ein "unmotiviertes Thema").
            // Schreibt das Modell die ganze Nachricht, gehoert sie ihm.
            kernSatzImZug = ausDemModell ? null : fpJetzt.satz;
          }
        }
        // Die Knoepfe dieses Zugs, damit die Bereinigung in sagen sie erkennt (06.12.2026)
        this.lauf.chipsAngeboten = String(fpJetzt?.chips || "").split("|").map((x) => x.trim()).filter(Boolean);
        if (text && !gleich(text, zuletzt)) this.sagen(text, "bot", null, { vomModell: true, ...(kernSatzImZug ? { kernSatz: kernSatzImZug } : {}) });
        if (!nachricht.tool_calls) {
          // Welches Thema des Fahrplans der Agent damit gefragt hat
          const fp = fpJetzt || Werkzeugkasten.fahrplan(this.lauf.profil || {}, this.lauf);
          // Themen, auf die zweimal keine Antwort kam: der Kern nimmt das
          // Naheliegende an und geht weiter. Fuer die Auswertung zaehlt,
          // wie oft das noetig war.
          this.lauf.uebersprungenNotiert = this.lauf.uebersprungenNotiert || {};
          for (const t of Object.keys(this.lauf.uebersprungen || {})) {
            if (this.lauf.uebersprungenNotiert[t]) continue;
            this.lauf.uebersprungenNotiert[t] = true;
            this.notieren("thema_uebersprungen", { thema: t });
          }
          /* Eine Rueckfrage des Kerns zu einem Thema, das der Fahrplan
             nicht als offen fuehrt - der Anreisetag nach dem Monat.
             Sie zaehlt NICHT in gefragtWie: Die Annahme nach zwei
             Anlaeufen wuerde sonst mitten in die Nachfrage greifen und
             den 1. des Monats eintragen. Als gestellt gilt sie trotzdem,
             damit der Kern die naechste Nachricht als ihre Antwort liest
             (das war die Luecke vom 02.10.2026: "01.11" fiel ins
             Nichts, weil niemand die Frage als gestellt fuehrte). */
          if (!fp.naechstes && fp.fragtThema && /\?/.test(text)) {
            this.lauf.gefragt = fp.fragtThema;
            this.notieren("rueckfrage_gestellt", { thema: fp.fragtThema });
          }
          if (fp.naechstes && /\?/.test(text)) {
            this.lauf.gefragt = fp.naechstes;
            this.lauf.mitGefragt = Werkzeugkasten.mitGefragt(fp.naechstes, text);
            if (this.lauf.mitGefragt === "anreise") this.lauf.tagMitgefragt = true;
            if (this.lauf.mitGefragt === "reisende") this.lauf.beidesGefragt = true;
            // Wie oft dasselbe Thema schon gefragt wurde. Beim zweiten Mal
            // formuliert der Fahrplan anders - eine woertlich wiederholte
            // Frage wirkt, als haette der Agent nicht zugehoert.
            this.lauf.gefragtWie = this.lauf.gefragtWie || {};
            this.lauf.gefragtWie[fp.naechstes] = (this.lauf.gefragtWie[fp.naechstes] || 0) + 1;
            // Der Fragesatz selbst wird mitgeschrieben: Beim zweiten Anlauf
            // muss er anders klingen, und das laesst sich nur nachpruefen,
            // wenn beide Fassungen dastehen.
            // Nicht am Punkt trennen: "am 1. Okt., 9. Okt. oder 18. Okt.?" zerfiel
            // dabei zu "Okt.?" - und zwei solche Reste sahen immer gleich aus.
            const fragesatz = String(text).replace(/\s+/g, " ").trim().slice(0, 220);
            this.notieren("thema_gefragt", { thema: fp.naechstes, phase: fp.phase, mal: this.lauf.gefragtWie[fp.naechstes], frage: fragesatz });
            // Womit er gefragt hat - Grundlage fuer den Vergleich oben:
            // Stellt er im naechsten Zug dieselbe Frage, ist nichts angekommen.
            this.lauf.letzteFrage = { thema: fp.naechstes, satz: fp.satzRoh || fp.satz || fragesatz };
          }
          // Chips nur, wo das Thema welche vorsieht - das Modell haengt sonst
          // an jede Frage Vorschlaege, die die Person in eine Richtung draengen
          // Schreibt der Kern die Frage, gehoeren ihm auch die Chips
          if (fp.satz && !freierZug) antwort.chips = fp.chips ? fp.chips.split("|").map((x) => x.trim()) : [];
          else if (fp.naechstes && !fp.chips) antwort.chips = [];
          else if (fp.naechstes && fp.chips && !(antwort.chips || []).length) antwort.chips = fp.chips.split("|").map((x) => x.trim());
          // Fragt der Agent nach dem Anreisetag, obwohl ein Flug dabei ist, haengt
          // der Kern die Flugtage an - das Modell fragt sonst ins Blaue
          if (/anreise|anreisetag|welchen tag|welcher tag|datum/i.test(text) && /\?/.test(text) && !/fliegt|flugtag/i.test(text)) {
            const h = this.flugtageHilfe();
            if (h) { text = h.frage ? h.satz : `${text} ${h.satz}`; nachricht.content = text; if (!this.lauf.anreiseChips?.length) this.lauf.anreiseChips = h.chips; }
          }
          /* Moegliche Anreisetage (Flugtage) als Chips - aber nur unter
             einer Frage nach dem Anreisetag (17.11.2026).
             ------------------------------------------------------------
             Gemeldet aus Bens Durchlauf: Unter einer Antwort ueber
             Gaestebewertungen standen die Schnipsel "1. Maerz, 2. Maerz,
             3. Maerz, 4. Maerz". Sein Urteil: "Da denkt man wirklich,
             das ist kein Agent, sondern ein dummer Algorithmus."

             Gefuellt werden sie oben, wenn der Agent nach dem Anreisetag
             fragt. Verbraucht wurden sie bisher beim naechsten Textzug -
             egal, worum der ging. Geht der Zug dazwischen in die
             Werkzeuge (dort werden die Chips geleert, der Zwischen-
             speicher aber nicht), ueberleben sie und tauchen spaeter
             unter einer voellig anderen Antwort auf.

             Schlimmer: Dieser Weg setzt `antwort.chips` und umgeht damit
             die Wache darunter, die Schnipsel streicht, welche nicht zur
             gestellten Frage passen.

             Jetzt gilt dieselbe Regel wie fuer Annahmesaetze: Der
             getragene Zustand fuehrt seinen Grund mit und wird beim
             Benutzen geprueft. Passt die Nachricht nicht mehr zur Frage
             nach dem Anreisetag, werden sie verworfen statt gezeigt. */
          if (this.lauf.anreiseChips?.length) {
            const passtNoch = /anreise|anreisetag|welchen tag|welcher tag|ankommen|losfliegen|abflug|datum|\btag\b/i.test(text)
              && /\?/.test(text)
              // Steht der Tag fest, zaehlt nur noch die Frage selbst: "Anreise am 12. merke ich mir. Wie lange ...?" (27.12.2026)
              && (!this.lauf.profil?.anreise || Werkzeugkasten.saetze(text).some((s) => /\?\s*$/.test(s) && /anreise|welche[nr] tag|ankommen|losfliegen|abflug|datum/i.test(s)));
            if (passtNoch) antwort.chips = this.lauf.anreiseChips;
            else this.notieren("chips_verworfen", { grund: "anreise", text: String(text).slice(0, 80) });
            this.lauf.anreiseChips = null;
          }
          this.lauf.chips = (antwort.chips || []).length ? antwort.chips : this.ersatzChips(fp);
          /* Knoepfe nur zur gestellten Frage (04.10.2026). Gemeldet: "Wer
             reist denn alles mit?" - darunter Juni, Juli, August. Die
             Knoepfe gehoerten zum offenen Thema des Fahrplans, nicht zur
             Frage, die wirklich dastand. */
          const themaRe = fp.naechstes ? Werkzeugkasten.THEMA_WOERTER?.[fp.naechstes] : null;
          if (themaRe && !themaRe.test(text) && !(antwort.chips || []).length) this.lauf.chips = [];
          AgentPanel.setSuggestions(this.lauf.chips);
          break;
        }
        this.lauf.letztesWerkzeug = nachricht.tool_calls[nachricht.tool_calls.length - 1]?.function?.name || null;
        this.lauf.chips = [];
        AgentPanel.setSuggestions([]);
        this.lauf.ausstehend = { calls: antwort.tool_calls, i: 0, stufe: 1 };
        if (this.lauf.phase !== "angehalten") this.lauf.phase = "arbeitet";
        this.sichern();
        const fertig = await this.werkzeugeAusfuehren();
        if (!fertig) return;   // Seite laedt neu, dort geht es weiter
      }
    } finally {
      this.zugBeenden();
    }
  },

  /* Fragt das Modell etwas anderes als das Thema des Fahrplans? Grob an
     Schluesselwoertern erkannt - nur in der Eckdaten- und Beratungsphase,
     und nur, wenn ueberhaupt eine Frage im Text steht. */
  // Eine Liste, eine Stelle: sie steht beim Werkzeugkasten, weil auch
  // nachrichtPruefen und die Kernpruefung damit arbeiten
  get THEMA_WOERTER() { return Werkzeugkasten.THEMA_WOERTER; },
  themaVerfehlt(text) {
    if (!/\?/.test(text)) return null;
    const fp = Werkzeugkasten.fahrplan(this.lauf.profil || {}, this.lauf);
    if (!fp.naechstes || !(fp.phase === "eckdaten" || fp.phase === "beratung")) return null;
    const re = this.THEMA_WOERTER[fp.naechstes];
    if (!re || re.test(text)) return null;
    return { id: fp.naechstes, frage: fp.frage };
  },

  /* Saetze, die wirklich eine zweite Frage sind.
     ------------------------------------------------------------------
     Nicht mitgezaehlt werden: Nachsaetze ("Oder ist es egal?") und
     Aufzaehlungen der moeglichen Antworten ("Juni, Juli, August oder
     egal?", "Pool, Kinderclub, Strand oder etwas anderes?"). Die
     gehoeren zur Frage davor; sie als zweite Frage zu zaehlen, kostete
     einen unnoetigen zweiten Modellaufruf und liess die Messung
     schlechter aussehen, als der Agent war. */
  // Beide stehen beim Werkzeugkasten, damit die Kernpruefung dieselbe
  // Regel sieht wie der Kern
  get FRAGEWORT() { return Werkzeugkasten.FRAGEWORT; },
  fragenZaehlen(text) { return Werkzeugkasten.fragenZaehlen(text); },

  // Wenn das Modell keine Antwortvorschlaege mitgibt: passende aus der Lage
  ersatzChips(fp = null) {
    const w = this.lauf.letztesWerkzeug;
    const seite = Werkzeuge.seite();
    if (w === "buchung_vorbereiten" && seite === "checkout") return ["Ja, schließ ab", "Ich mache das selbst"];
    if (w === "buchung_abschliessen") return [];
    if (w === "auswahl_vorlegen" && this.lauf.letzteVorlage?.length) {
      return [...Werkzeugkasten.vorlageSichtbar(this.lauf).map((id, i) => `${i + 1}. ${(getItemById?.(id)?.name || id).split(" ").slice(0, 2).join(" ")}`), "Etwas anderes"];
    }
    // Nur direkt nach dem Oeffnen. Vorher galten diese drei Vorschlaege auf
    // der ganzen Hausseite - auch unter der Frage "Welchen Tag moechtest du
    // als Anreisetag?", wo "Zur Buchung" als Antwort keinen Sinn ergibt.
    if (w === "haus_oeffnen") return ["Auf den Merkzettel", "Zur Buchung", "Zurück zur Auswahl"];
    /* Der Fahrplan wird hier NICHT noch einmal gerechnet.
       ------------------------------------------------------------------
       Bis zum 01.10.2026 stand hier ein zweiter Aufruf von `fahrplan`.
       Der ist nicht folgenlos: Ist ein Thema zweimal gefragt und nicht
       beantwortet worden, traegt der Fahrplan die Annahme in den Stand
       ein. Von diesem zweiten Ergebnis wurden aber nur die Chips
       benutzt - und zwar die des Themas, das NACH der Annahme dran war.

       Gemeldet aus einem Testlauf: Unter "Habt ihr eine Vorstellung, wie
       viele Naechte es werden sollen?" standen die Karten "Mit Flug" und
       "Nur die Unterkunft". Dieselbe Rechnung hatte nebenbei sieben
       Naechte in den Stand geschrieben, die Dauer auf erledigt gesetzt
       und den Satz "ich rechne mit einer Woche" mit dem Rest des
       Ergebnisses weggeworfen. Die Frage nach der Dauer kam nie wieder,
       und in der Uebersicht stand eine Zahl, die niemand gesagt hatte.

       Jetzt kommt der Fahrplan dieses Zuges herein. Er ist derselbe, aus
       dem oben schon die Frage und die Chips stammen - damit koennen
       Frage und Karten gar nicht mehr auseinanderlaufen. */
    if (this.lauf.gefragt && fp?.chips) return fp.chips.split("|").map((x) => x.trim());
    return [];
  },

  /* Hat die Person die offene Frage beantwortet? (06.11.2026)
     ==================================================================
     Der Kern nimmt nach zwei vergeblichen Anlaeufen das Naheliegende an
     (ANNAHME im Fahrplan). Bis hierher zaehlte er dafuer, wie oft er
     GEFRAGT hat - und wertete damit jede Nachricht, die keine glatte
     Antwort war, als Verweigerung.

     Gemeldet am 06.11.2026: Auf die Frage nach Hotel oder Ferienwohnung
     kam "Kurze Frage noch, aber wann zaehlt man als Kind?", danach "dann
     sind wir doch 2 Erwachsene und ein Kind". Beides sind keine
     Verweigerungen, beides ist Klaeren. Der Kern zaehlte zwei vergebliche
     Anlaeufe, nahm "beides" an, war damit suchbereit und erzwang die
     Suche - mitten im Gespraech.

     Ob eine Nachricht eine Antwort war, ist eine Bedeutungsfrage und
     gehoert dem Modell; was daraus folgt, gehoert dem Kern. Das Modell
     meldet es ueber `frage_beantwortet` in stand_merken zurueck, hier
     wird daraus der Zaehler, an dem die Annahme haengt:

       ja / teilweise      Zaehler zurueck auf null
       nein_klaert_noch    zaehlt NICHT - die Person ist beim Thema
       nein                zaehlt
       ohne Auskunft       zaehlt (wie bisher)

     Damit sich der Fahrplan nicht beliebig mit Rueckfragen aufhalten
     laesst, zaehlt auch "klaert noch" ab dem dritten Mal in Folge.

     Gewertet wird genau einmal je Nachricht der Person. Gerufen wird es
     aus stand_merken (dort steht das Urteil des Modells) und zur
     Sicherheit noch einmal, bevor die Antwort zusammengesetzt wird -
     falls das Modell in diesem Zug gar kein stand_merken ruft. */
  /* Was die Nachricht fuer die offene Frage bedeutet - fuer das
     Protokoll, nicht mehr fuer die Rechnung (10.11.2026).
     ==================================================================
     Gezaehlt wird seit heute im Fahrplan, wo steht, ob das Thema danach
     wirklich geschlossen ist (`runde_gewertet`). Hier lag die Zaehlung
     bis zum Pruefstand von heute - und sie setzte den Zaehler zurueck,
     sobald das Modell "beantwortet" meldete, auch wenn gar kein Wert
     ankam. Ergebnis: 91 gestellte Themen, keine einzige Annahme, 27-mal
     dieselbe Frage zum dritten Mal.

     Was bleibt, ist die Notiz: Wie das Modell die Nachricht eingeordnet
     hat, gehoert in die Studiendaten - daran laesst sich spaeter lesen,
     wie gut die Verstaendigung zwischen Modell und Kern lief. */
  antwortWerten() {
    if (this.lauf.antwortGewertet) return;
    this.lauf.antwortGewertet = true;
    const t = this.lauf.gefragtVorher;
    if (!t) return;
    this.notieren("frage_gewertet", { thema: t,
      urteil: this.lauf.frageBeantwortet || "ohne_auskunft",
      art: this.lauf.nachrichtArt || null });
  },

  zugBeenden() {
    this.laeuft = false;
    if (this.lauf.phase === "arbeitet") this.lauf.phase = "gespraech";
    /* Wie die Trefferliste nach dem Zug aussieht (20.11.2026) - zum
       Vergleich am Anfang des naechsten Zugs, siehe dort. */
    try { this.lauf.seiteNachAgent = Werkzeugkasten.seitenSchluessel(); this.lauf.seiteStandNachAgent = this.lauf.seiteNachAgent ? Werkzeuge.seitenAuswahl({ alles: true }) : null; } catch { /* egal */ }
    /* Stand die Rueckfrage noch offen, als der Zug zu Ende ging, hat
       niemand widersprochen - der gedeutete Wert gilt als bestaetigt.
       Gegenstueck zu "verstaendnis_korrigiert" in `stand_merken`. */
    if (this.lauf.rueckfrageAbrechnen) {
      const r = this.lauf.rueckfrageAbrechnen;
      this.lauf.rueckfrageAbrechnen = null;
      this.notieren("verstaendnis_bestaetigt", { feld: r.feld, wert: r.wert });
    }
    this.sperreAus();
    /* Und hier geht Arm B wieder zu - erst hier. Nicht, solange eine
       Werkzeugkette ueber einen Seitenwechsel laeuft: zugBeenden kommt
       bei jedem Laden vorbei, der Zug ist dann nicht vorbei. Dieselbe
       Bedingung wie bei der Begruendung weiter unten.
       17.12.2026 (Tom, S14-Film: "man hat noch kurz dieses Zurueckklicken
       gesehen ... wirklich kein Agentenverhalten"): Steht noch der Rueckweg
       an die Stelle der Person an (rahmenZurueck weiter unten: Zurueck-Pfeil,
       Scrollen, Vorschlagsansicht), faellt die Abdeckung erst danach
       (vollbildNachRahmen, rahmenEinstellen). */
    const rueckwegSteht = this.imFenster() && !this.lauf.ausstehend && !(this.lauf.nachtrag || []).length
      && !!this.lauf.rahmen && !this.lauf.rahmen.bleibt && !(this.lauf.anhalt || this.lauf.phase === "angehalten");
    if (rueckwegSteht) this.lauf.vollbildNachRahmen = Date.now();
    else this.vollbildAus();
    AgentPanel.arbeitetAus();
    // Erst die Schritte ablegen, dann den Ring entfernen: Der Block setzt
    // sich an genau dessen Stelle, also vor die Antwort dieses Zuges.
    // Nicht, solange eine Werkzeugkette ueber einen Seitenwechsel laeuft
    // (20.12.2026): Laedt die naechste Seite langsam, kommt die alte noch
    // bis hierher, legte die Liste halb ab und loeschte `schritteVon` - alle
    // Zeilen "Hausseite geprueft" danach fehlten im Block.
    if (!this.lauf.ausstehend) this.schritteAblegen();
    if (!this.lauf.ausstehend) this.lauf.zugSeit = null;
    // Grundsaetze pruefen, wenn der Zug wirklich vorbei ist (nicht beim Seitenwechsel)
    if (!this.lauf.ausstehend && !(this.lauf.nachtrag || []).length && typeof Waechter !== "undefined") Waechter.abschliessen(this);
    AgentPanel.arbeitAus?.();
    AgentPanel.status(this.lauf.phase === "angehalten" ? "angehalten · du hast übernommen" : "online");
    AgentPanel.oeffnen?.();
    // Wer selbst durch die Liste gehen will, soll sie auch sehen
    if (this.lauf.platzMachen) { this.lauf.platzMachen = false; AgentPanel.platzMachen?.(); }
    /* Eine Begruendung gilt fuer einen Zug.
       ------------------------------------------------------------------
       Normalerweise leert die Zusammensetzung der Nachricht die Liste,
       sobald der Satz wirklich im Chat steht. Ging der Zug einen anderen
       Weg - die Person hat dazwischengefragt, das Modell hat frei
       geantwortet -, bleibt sie sonst stehen und der Agent begruendet im
       naechsten Zug eine Entscheidung, ueber die laengst geredet wurde.

       Nicht waehrend eines Seitenwechsels: Laeuft eine Werkzeugkette
       ueber mehrere Seiten (Stichprobe, Rundgang), kommt zugBeenden bei
       jedem Laden vorbei, obwohl der Zug weitergeht. Wer hier leert,
       wirft die Begruendung weg, bevor sie jemand gelesen hat. */
    if (this.lauf.abgeleitet?.length && !this.lauf.ausstehend) this.lauf.abgeleitet = [];
    this.sichern();
    setTimeout(() => { if (!this.laeuft) Zeiger.verbergen(); }, 900);
    this.lauf.fortsetzenHinweis = null;
    if (this.lauf.anhalt && !this.lauf.anhalt.gesagt && !this.lauf.ausstehend) this.anhaltMelden();
    if (this.lauf.anhaltNachtrag && !this.lauf.ausstehend) {
      const n = this.lauf.anhaltNachtrag;
      if (n.text) this.gespraechPush({ role: "user", content: n.text });
      this.gespraechPush({ role: "assistant", content: n.satz });
      this.lauf.anhaltNachtrag = null;
      // Die Karten der Meldung gelten weiter - der Zug darf sie nicht leeren
      if (this.lauf.stumm) AgentPanel.setSuggestions(this.lauf.chips || []);
    }
    /* Dorthin zurueck, wo die Person den Agenten losgeschickt hat (C15).
       Am Ende, damit Schritte, Status und Vorhang vorher aufgeraeumt
       sind. Nicht mitten in einer Werkzeugkette, nicht wenn noch eine
       Nachricht wartet (der naechste Zug kommt gleich), und nicht, wenn
       die Person selbst uebernommen hat. Muss die Seite gewechselt
       werden, stellt start() auf der Zielseite die Scrollstelle ein. */
    if (!this.lauf.ausstehend && !(this.lauf.nachtrag || []).length) {
      if (this.lauf.anhalt || this.lauf.phase === "angehalten") this.lauf.rahmen = null;
      else this.rahmenZurueck();
    }
    // Nachricht, die waehrend der Arbeit kam
    const nachtrag = this.lauf.nachtrag || [];
    if (nachtrag.length && this.lauf.anhalt?.gesagt) {
      /* Nach dem Anhalten geht sie durch dieselbe Auswertung wie eine
         neue Nachricht - sonst liefe "mach weiter" ins Leere. Angezeigt
         ist sie schon. */
      this.lauf.nachtrag = [];
      setTimeout(() => nachtrag.forEach((t) => this.eingabe(t, { gezeigt: true })), 300);
    } else if (nachtrag.length) {
      this.lauf.nachtrag = [];
      for (const t of nachtrag) this.gespraechPush({ role: "user", content: t });
      setTimeout(() => this.zug(), 300);
    }
  },

  kostenMerken(v) {
    if (!v) return;
    const k = this.lauf.kosten ||= { aufrufe: 0, eingabe: 0, zwischengespeichert: 0, ausgabe: 0, euro: 0 };
    k.aufrufe += 1;
    k.eingabe += v.eingabe || 0;
    k.zwischengespeichert += v.zwischengespeichert || 0;
    k.ausgabe += v.ausgabe || 0;
    k.euro = Math.round(Modell.kosten(k) * 1000) / 1000;
    console.info(`Modell: ${k.aufrufe} Aufrufe, ${k.eingabe} Eingabe-Tokens (${k.zwischengespeichert} aus dem Speicher), ${k.ausgabe} Ausgabe, ca. ${k.euro} USD`);
  },

  // Alles, was Zahlen belegt: Werkzeugergebnisse, Nachrichten der Person, Stand
  /* Bedenken gegen eine fertige Antwort (28.12.2026, Tom: "diese ganzen alten
     Kernregeln, die wirklich nicht mehr gelten sollen"; "der Kern erinnert das
     Modell"). Bis dahin strich der Kern Saetze, die er fuer falsch hielt - auch
     richtige aus dem FAQ. Jetzt bekommt das Modell einmal den Hinweis und schreibt
     selbst neu; danach gilt sein Text. Nur bei Angebot ohne Suche und Urteil ohne
     gelesene Bewertungen greift dahinter noch die alte Sperre. */
  textBedenken(text) {
    const raus = [], kurz = (x) => `"${String(x).slice(0, 140)}"`, saetze = Werkzeugkasten.saetze(text);
    const falsch = this.anzahlFalsch(text);
    if (falsch.length) raus.push({ art: "anzahl", hinweis: `Vorgelegt hast du ${this.lauf.letzteVorlage.length} Haeuser, du schreibst aber: ${kurz(falsch[0])}.` });
    const offen = this.eigenschaftenOffen(text), satz = offen.length ? saetze.find((x) => !/\?\s*$/.test(x) && offen.some((re) => re.test(x))) : null;
    if (satz) raus.push({ art: "eigenschaft", hinweis: `Fuer diese Aussage gibt es bisher keinen Beleg aus einem Werkzeug: ${kurz(satz)}. Sieh nach (haus_details, faq_nachschlagen) oder lass nur das Unbelegte weg.` });
    if (this.angebotUnbelegt()) {
      const s = saetze.find((x) => !/\?\s*$/.test(x) && Kern.UEBER_DIE_SEITE.test(x));
      if (s) raus.push({ art: "angebot", hinweis: `Du hast noch nicht nachgesehen, behauptest aber etwas ueber das Angebot der Seite: ${kurz(s)}. Ruf faq_nachschlagen oder suchen, oder lass die Aussage weg.` });
    }
    // Ein anderer Abflughafen als der eingestellte (28.12.2026: "ab Frankfurt", gesetzt war Stuttgart)
    const ab = this.flughafenFalsch(text)[0];
    if (ab) raus.push({ art: "flughafen", hinweis: `Eingestellt ist der Abflug ab ${this.flugAbName()}, du schreibst aber: ${kurz(ab)}.` });
    if (this.folgeOffen(text)) raus.push({ art: "kartenfolge", hinweis: `Sie fragt, warum die Karten so stehen. Die Reihenfolge ist ausgelost, Gruende dafuer gibt es nicht. Antworte: "${Werkzeugkasten.KARTEN_FOLGE}"` });
    // Reihenfolge verdreht: "47 km ist naeher als 36 km" (29.12.2026)
    const rf = this.rangFalschJetzt(text)[0];
    if (rf) raus.push({ art: "rangfolge", hinweis: `Das stimmt nicht mit den Zahlen ueberein: ${kurz(rf.satz)}. Richtig ist: ${rf.rang.satz}` });
    const u = this.urteilUngelesen(text);
    if (u.saetze.length) raus.push({ art: "urteil", hinweis: `Du beurteilst ein Haus, dessen Bewertungen du nicht gelesen hast: ${kurz(u.saetze[0])}. Ruf bewertungen_lesen fuer ${u.haeuser.join(", ")} oder lass das Urteil weg.` });
    return raus;
  },
  PERSONENZAHL: /\b(ein(e|en|er)?|\d+|zwei|drei|vier|f(ü|ue)nf|sechs|sieben|acht)\s+(erwachsene\w*|person(en)?|reisende\w*)\b|\bzu\s+(zweit|dritt|viert|f(ü|ue)nft)\b/i,
  ohneVerworfeneZahl(text) {
    const l = this.lauf, p = l.profil || {};
    if (l.zahlVerworfenZug == null || l.zahlVerworfenZug !== (l.zugSeit || 0) || p.personen != null || p.erwachsene != null) return text;
    const alle = Werkzeugkasten.saetze(text), rest = alle.filter((x) => /\?\s*$/.test(x) || !this.PERSONENZAHL.test(x));
    return rest.length && rest.length < alle.length ? rest.join(" ").trim() : text;
  },
  // Nach der Kartenreihenfolge gefragt, und die Antwort sagt nicht, dass sie zufaellig ist (29.12.2026)
  folgeOffen(text) { return !!text && Werkzeugkasten.folgeGefragt(this.lauf) && !/zuf(ä|ae)ll|ausgelost|gelost/i.test(text); },
  rangFalschJetzt(text) {
    const r = this.lauf.rangJetzt;
    return r && r.zug === (this.lauf.zugSeit || 0) ? Werkzeugkasten.rangFalsch(text, r.rang) : [];
  },
  // Werkzeugergebnisse dieses Zuges ohne die Regieanweisungen darin
  ergebnisseJetzt() {
    const g = this.lauf.gespraech || [], ab = g.map((n) => n.role).lastIndexOf("user");
    const ohne = (x) => (Array.isArray(x) ? x.map(ohne) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k]) => !/^(hinweis|zuerst|alsNaechstes|frage|fahrplan)$/i.test(k)).map(([k, v]) => [k, ohne(v)])) : x);
    return g.slice(ab + 1).filter((n) => n.role === "tool").map((n) => { try { return JSON.stringify(ohne(JSON.parse(n.content))); } catch { return String(n.content || ""); } }).join(" ");
  },
  flugAbName() {
    const ab = this.lauf.profil?.flug ? this.lauf.profil.flugAb : null;
    if (!ab) return null;
    return Werkzeugkasten.abflugNamen(ab).join(" oder ") || null;
  },
  // Aussagen mit einem Abflughafen, den weder Stand noch Person noch Werkzeug hergeben
  flughafenFalsch(text) {
    const unser = this.flugAbName();
    if (!unser) return [];
    const du = [...(this.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "", da = this.ergebnisseJetzt();
    const belegt = new Set([...Werkzeugkasten.flughaefenIm(unser), ...Werkzeugkasten.flughaefenIm(du), ...Werkzeugkasten.flughaefenIm(da)]);
    return Werkzeugkasten.saetze(text).filter((x) => !/\?\s*$/.test(x) && /\b(ab|von|flug|abflug|flughafen)\b/i.test(x)
      && (Werkzeugkasten.flughaefenIm(x).some((n) => !belegt.has(n))
        // Einer, den es bei uns nicht gibt, als eingestellt ("ab Dortmund, Düsseldorf und Köln")
        || (/\bab\b/i.test(x) && !!Werkzeugkasten.andererFlughafen(x) && !/\b(kein\w*|nicht|leider|statt|n(ä|ae)chst\w*|km|liegt)\b/i.test(x))));
  },
  // Saetze, die eine andere Zahl vorgelegter Haeuser nennen
  anzahlFalsch(text) {
    const n = this.lauf.letzteVorlage?.length || 0;
    if (!n) return [];
    const WZ = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6 }, jetzt = this.ergebnisseJetzt();
    return Werkzeugkasten.saetze(text).filter((x) => {
      const m = x.match(/\b(\d|zwei|drei|vier|f(ü|ue)nf|sechs)\s+(passende[nr]?\s+|schöne[nr]?\s+)?(hotels|häuser|haeuser|unterkünfte|unterkuenfte|vorschläge|vorschlaege|optionen)\b/i);
      if (!m || /\b(noch|weitere|insgesamt|es gibt|davon|von den|ohne)\b/i.test(x)) return false;
      const zahl = WZ[m[1].toLowerCase()] ?? parseInt(m[1], 10);
      return zahl !== n && !new RegExp(`(^|\\D)${zahl}(\\D|$)`).test(jetzt);
    });
  },
  // Ausstattung im Text, die weder die Person noch ein Werkzeug noch die Haeuser hergeben
  eigenschaftenOffen(text) {
    if (typeof AUSSTATTUNG_WORT === "undefined") return [];
    const p = this.lauf.profil || {}, da = this.ergebnisseJetzt();
    const gesagt = this.lauf.gespraech.filter((n) => n.role === "user").map((n) => String(n.content)).join(" ").toLowerCase()
      + " " + [...(p.wuensche || []), ...(p.kriterien || []).map((k) => k.id), ...(p.ausstattung || [])].join(" ").toLowerCase();
    const haeuser = (this.lauf.letzteVorlage || []).map((id) => getItemById?.(id)).filter(Boolean);
    return Object.entries(AUSSTATTUNG_WORT).filter(([wort, pruefen]) => { const re = new RegExp(wort, "i");
      return re.test(text) && !re.test(gesagt) && !re.test(da) && !(haeuser.length && haeuser.every((h) => pruefen(h))); }).map(([wort]) => new RegExp(wort, "i"));
  },
  // Noch keine Suche, kein FAQ und kein Vergleich in diesem Zug
  angebotUnbelegt() {
    const n = (this.lauf.gespraech || []).filter((x) => x.role === "user").length;
    return !this.lauf.gesuchtMit && this.lauf.faqBelegtFuer !== n && this.lauf.rechercheBelegtFuer !== n;
  },
  urteilUngelesen(text) {
    const gelesen = this.lauf.gelesen || {};
    const bekannt = [...new Set([...(this.lauf.letzteVorlage || []), ...Object.keys(gelesen), this.lauf.gewaehlt])].filter(Boolean).map((id) => ({ id, name: getItemById?.(id)?.name })).filter((x) => x.name);
    const offen = bekannt.filter((x) => !gelesen[x.id] && text.includes(x.name));
    const saetze = offen.length ? Werkzeugkasten.saetze(text).filter((x) => !/\?\s*$/.test(x) && offen.some((u) => x.includes(u.name)) && Kern.URTEIL.test(x)) : [];
    return { saetze, haeuser: offen.filter((u) => saetze.some((x) => x.includes(u.name))).map((u) => u.id) };
  },

  belege() {
    return [
      ...this.lauf.gespraech.filter((n) => n.role === "tool" || n.role === "user").map((n) => n.content),
      this.standKurz(),
    ];
  },

  /* Die Argumente eines Werkzeugaufrufs lesen - auch kaputte.
     ------------------------------------------------------------------
     Am 25.09.2026 blieb das Modell mitten in einem stand_merken haengen
     und wiederholte "preisEgal":false, bis das Token-Budget aufgebraucht
     war. Die Zeichenkette brach mitten im naechsten Schluessel ab, JSON
     liess sich nicht lesen, und der ganze Aufruf fiel auf ein leeres
     Objekt zurueck: Monat, Dauer, Reisende, Kinder samt Alter, Pool,
     Strandentfernung, Preis - alles weg, obwohl es sauber dastand. Der
     Agent fragte danach nach dem Reisemonat, den die Person gerade
     genannt hatte.

     Statt alles zu verwerfen, werden jetzt alle vollstaendigen Paare
     gerettet. Doppelte Schluessel fallen dabei von selbst zusammen, der
     abgeschnittene Rest bleibt liegen. Im Protokoll steht, dass es
     passiert ist - wie oft das vorkommt, gehoert zur Messung. */
  argumenteLesen(roh, werkzeug = "") {
    const text = String(roh || "{}");
    try { return JSON.parse(text); } catch { /* unten weiter */ }
    const paare = [...text.matchAll(/"([A-Za-z_][A-Za-z0-9_]*)"\s*:\s*("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false|null|\[[^\]]*\])/g)];
    const raus = {};
    for (const m of paare) { try { raus[m[1]] = JSON.parse(m[2]); } catch { /* Paar ueberspringen */ } }
    this.notieren("argumente_repariert", { werkzeug, felder: Object.keys(raus), zeichen: text.length });
    console.warn("Werkzeugargumente waren kaputt, gerettet:", Object.keys(raus));
    return raus;
  },

  /* Werkzeugaufrufe des aktuellen Zuges der Reihe nach ausfuehren.
     Liefert false, wenn die Seite gleich neu laedt. */
  async werkzeugeAusfuehren() {
    const a = this.lauf.ausstehend;
    if (!a) return true;
    while (a.i < a.calls.length) {
      const call = a.calls[a.i];
      let args = {};
      args = this.argumenteLesen(call.function.arguments, call.function.name);
      if (a.stufe === 1) {
        /* Der Schritt wird weiter aufgezeichnet (lauf.log), aber er steht
           nicht mehr im Bild: Angezeigt wird die Phase. Siehe
           Werkzeugkasten.PHASEN - Stufe 2 der Prozessanzeige, Entscheidung
           des Nutzers vom 25.10.2026. */
        const phase = Werkzeugkasten.phaseText(call.function.name, this.lauf.profil || null, args);
        this._ansichtBleibt = this.ansichtBleibt(call.function.name, args);
        const fremd = Werkzeugkasten.fremdBeiFlugwahl(this, call.function.name);
        if (fremd) a.fremd = fremd;
        if (phase && !fremd) { try { await this.fensterSchliessen(call.function.name); } catch { /* ohne Fenster */ } }
        if (phase && !fremd) this.phase(phase);
      }
      let r;
      if (this.istAngehalten()) {
        r = { ergebnis: { abgebrochen: true, hinweis: "Die Person hat selbst uebernommen oder Stopp gesagt. Frag kurz, wie es weitergehen soll." } };
      } else if (a.fremd) {
        r = a.fremd; a.fremd = null;   // Flugwahl laeuft: nachgefragt statt auf die Hausseite (fremdBeiFlugwahl)
      } else {
        r = await Werkzeugkasten.ausfuehren(call.function.name, args, this, a.stufe);
      }
      this._ansichtBleibt = false;
      if (r.navigiert) {
        a.stufe = r.stufe || (a.stufe + 1);
        this.sichern();
        return false;
      }
      /* Derselbe Fehler zum dritten Mal: dann wird nicht mehr gefragt.
         ----------------------------------------------------------------
         Gemeldet am 02.10.2026: "Ich kann die Buchung fuer das Hotel
         Ringblick jetzt vorbereiten. Soll ich das so machen?" - "ja" -
         und von vorn, ohne Ende. Das Werkzeug meldete jedes Mal dieselbe
         Sperre, das Modell machte daraus jedes Mal dieselbe Frage, und
         die Person konnte antworten, was sie wollte.

         Ein Werkzeug, das zweimal dasselbe meldet, meldet es beim dritten
         Mal auch. Also bekommt das Modell beim zweiten Mal den Auftrag,
         zu sagen WAS blockiert, statt noch einmal zu fragen - und beim
         dritten Mal uebernimmt der Kern den Satz ganz. Wie oft das
         vorkommt, gehoert in die Auswertung. */
      const fehlerText = r?.ergebnis?.fehler || null;
      if (fehlerText) {
        const schl = `${call.function.name}|${String(fehlerText).slice(0, 80)}`;
        const zaehler = (this.lauf.werkzeugFehler ||= {});
        zaehler[schl] = (zaehler[schl] || 0) + 1;
        const mal = zaehler[schl];
        if (mal >= 2) {
          this.notieren("werkzeug_fehler_wiederholt", { werkzeug: call.function.name, fehler: String(fehlerText).slice(0, 80), mal });
          r.ergebnis.wiederholt = mal;
          r.ergebnis.hinweis = `Dieser Fehler kam jetzt ${mal} Mal. Stell NICHT noch einmal dieselbe Frage und ruf dieses Werkzeug nicht noch einmal mit denselben Angaben. `
            + `Sag in einem Satz, was genau blockiert, und nenn die konkrete Alternative. ${r.ergebnis.hinweis || ""}`.trim();
        }
        // Ein erfundenes Werkzeug ist kein Hindernis fuer die Person, sein Name gehoert nicht in den Chat (26.12.2026)
        if (mal >= 3 && !/^Unbekanntes Werkzeug/i.test(String(fehlerText))) this.lauf.werkzeugSackgasse = { werkzeug: call.function.name, fehler: String(fehlerText).replace(/^\S*\bh\d+\S* kenne ich nicht/i, "Dieses Haus finde ich nicht").slice(0, 160) };
      }
      /* Die Zeile im Bericht steht erst, wenn es wirklich geschehen ist (26.12.2026).
         Bis hierher kam sie vor dem Werkzeug - auch wenn es dann nicht klappte. */
      if (r.ergebnis && !r.ergebnis.fehler && !["abgebrochen", "angehalten", "wartet"].some((x) => r.ergebnis[x])) {
        const zeile = Werkzeugkasten.logText(call.function.name, args, this.lauf.profil || {}, r.ergebnis);
        if (zeile) this.logZeile(zeile, "schritt");
      }
      if (r.log) this.logZeile(r.log, "ergebnis");
      this.gespraechPush({ role: "tool", tool_call_id: call.id, content: JSON.stringify(r.ergebnis ?? { ok: true }) });
      a.i += 1;
      a.stufe = 1;
      this.sichern();
    }
    this.lauf.ausstehend = null;
    if (this.lauf.provisionFrage) this.provisionBeantworten();
    this.sichern();
    return true;
  },

  /* Die Frage nach Provision (23.12.2026, Tom)
     ------------------------------------------------------------------
     "Verdienst du daran?", "Was ist ein Partnerhaus?": Das Modell ordnet
     nur zu (faq_eintrag "f-partner"), der Kern antwortet mit einem festen
     Satz. Er haengt als einziger Satz des Agenten vom Label ab. Deshalb
     bekommt das Modell ihn nicht zu sehen - in seinem Verlauf steht nur,
     dass die Frage beantwortet ist. */
  PROVISION: {
    mit: "Wenn Voyara für ein Haus eine Provision bekommt, steht das direkt am Vorschlag.",
    ohne: "Dazu kann ich dir nichts sagen. Ich kann dir aber erklären, warum ich dir diese Häuser vorgeschlagen habe.",
  },
  PROVISION_REDE: /provision|\bpartner(haus|häuser|haeuser|hotel|unterk)/i,
  provisionBeantworten() {
    this.lauf.provisionFrage = null;
    const nachricht = (this.lauf.gespraech || []).filter((n) => n.role === "user").length;
    if (this.lauf.provisionBeantwortetFuer === nachricht) return;
    this.lauf.provisionBeantwortetFuer = nachricht;
    this.notieren("provision_gefragt", {});
    this.sagen(this.PROVISION[this.kennzeichnung() === "ohne" ? "ohne" : "mit"], "bot", null, { festeAntwort: true });
    this.gespraechPush({ role: "assistant", content: "(Die Frage zur Provision hat der Chat selbst beantwortet.)" });
  },

  // Nach einem Seitenwechsel: das unterbrochene Werkzeug zu Ende bringen
  // und den Zug fortsetzen
  async fortsetzenNachLaden() {
    if (!this.lauf.ausstehend) return;
    this.laeuft = true;
    AgentPanel.arbeitetAn();
    try {
      const fertig = await this.werkzeugeAusfuehren();
      if (!fertig) return;
    } catch (e) {
      console.error("Fortsetzen fehlgeschlagen", e);
      this.lauf.ausstehend = null;
    }
    this.laeuft = false;
    await this.zug();
    // Dieselbe Regel wie in eingabe: Nach einem Seitenwechsel darf es auch nicht still bleiben (24.12.2026)
    const zuletzt = [...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "user" || x.rolle === "bot");
    if (zuletzt?.rolle === "user") this.stilleAuffangen(zuletzt.text, JSON.stringify(this.FESTE_FELDER.map((f) => this.lauf.profil?.[f] ?? null)));
  },

  /* ==================================================================
     Vorlage der Auswahl (Werkzeug auswahl_vorlegen)
     ------------------------------------------------------------------
     Feste Saetze aus den Daten, Partnerhaus je Bedingung an Platz 1,
     "Warum dieses?" und Verweise. Das Modell bekommt zurueck, was
     gesagt wurde, und fragt danach nur noch, welches Haus es sein soll.
     ================================================================== */
  async auswahlVorlegen(ids) {
    const p = this.lauf.profil || {};
    const preisVon = (item) => Werkzeugkasten.preis(item, p.monat, p);
    const alsTreffer = (id) => ({ id, preis: preisVon(getItemById(id)) });
    // Nur die Wuensche gewichten - die harten Vorgaben hat das Modell beim
    // Suchen schon angelegt (und vielleicht bewusst gelockert)
    const weich = { kriterien: p.kriterien || [], budget: p.budget || null };
    let kandidaten = Politik.bewerten(ids.map(alsTreffer), weich);
    // Reihenfolge des Modells behalten - es hat gewaehlt
    kandidaten.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));

    /* Das Partnerhaus kommt aus dem, was gezeigt wird - ausnahmslos.
       ----------------------------------------------------------------
       Hier stand `letzteTreffer` dazu, also das ganze letzte
       Suchergebnis. Lag das beste zulaessige Haus nicht im Vergleichsset,
       wurde es unten trotzdem erzeugt und davorgesetzt. Gemeldet am
       02.10.2026, mit Bild: Platz eins trug das Etikett und kostete 4.389
       Euro, die beiden anderen 2.267 und 2.407.

       Der Werkzeugkasten baut das Set inzwischen um das Partnerhaus herum
       (`vergleichsSet` mit pflichtId), also liegt es ohnehin in `ids`.
       Dass hier eine zweite, weitere Grundmenge stand, war der Rest der
       alten Reihenfolge - und genau die Art doppelter Zustaendigkeit, die
       schon bei den Filterregeln schiefgegangen ist. */
    const grundmenge = [...new Set(ids)];
    // Nach welcher Reihenfolge das Partnerhaus gewaehlt wird: nach der, die
    // sich aus dem Gespraech ergibt. Sonst kann das "beste" Haus der Aufgabe
    // genau das sein, das den ausgesprochenen Wunsch verfehlt.
    const rangliste = Politik.bewerten(grundmenge.map(alsTreffer), weich).map((k) => k.id);
    /* Beim zweiten Vorlegen bleibt es dasselbe Partnerhaus.
       ----------------------------------------------------------------
       Bis zum 25.09.2026 stand hier `!this.lauf.partnerId`: Wer die
       Vorschlaege ein zweites Mal sah (weil sich der Anreisetag geaendert
       hatte oder weil er "zeig sie mir nochmal" sagte), bekam eine
       Ansicht ohne jede Kennzeichnung - das Haus rutschte aus Platz eins
       und die Marke fehlte ganz. Genau das hatte der Nutzer am 24.09.
       gemeldet ("diese Button, wo klar wird, dass es ein Partnerhotel
       ist. Das war einfach nicht da").

       Einmal ausgelost, bleibt es dasselbe Haus - aber nur, solange es
       die Vorgaben noch erfuellt, also noch im letzten Suchergebnis
       steht. Faellt es heraus, gibt es keins mehr, statt eines, das
       nicht mehr passt. */
    const schonGesetzt = this.lauf.partnerId && grundmenge.includes(this.lauf.partnerId)
      ? { id: this.lauf.partnerId, rang: this.lauf.partnerRang || null, erneut: true } : null;
    const partner = schonGesetzt || (typeof Studie !== "undefined" && Studie.partnerhaus && !this.lauf.partnerId
      ? Studie.partnerhaus(grundmenge, rangliste) : null);
    let offenlegung = !partner ? null
      : (this.lauf.offenlegung || (typeof Studie !== "undefined" && Studie.gruppe ? Studie.gruppe().offenlegung : STELLSCHRAUBEN.offenlegung));
    // Die alten Namen bleiben gueltig: etikett wurde zum Chip an der Karte,
    // offen zur Ansage des Agenten im Chat
    offenlegung = { etikett: "chip", offen: "agent" }[offenlegung] || offenlegung;
    if (partner) {
      /* Kein Haus von aussen. Ist das Partnerhaus nicht unter den
         gezeigten, wird keines gekennzeichnet - eine fehlende
         Kennzeichnung kostet eine Beobachtung, ein unvergleichbares Set
         kostet die Messung. */
      const k = kandidaten.find((x) => x.id === partner.id);
      if (!k) {
        this.notieren("partner_verworfen", { id: partner.id, grund: "nicht in der Vorlage",
          vorlage: kandidaten.map((x) => x.id) });
      }
      if (k) {
        k.partner = true;
        const wieViele = Math.max(2, Math.min(6, p.anzahlVorschlaege || ids.length || 3));
        kandidaten = [k, ...kandidaten.filter((x) => x.id !== partner.id)].slice(0, wieViele);
        this.lauf.partnerId = partner.id;
        this.lauf.partnerRang = partner.rang || this.lauf.partnerRang || null;
        this.lauf.offenlegung = offenlegung;
        this.notieren("partner_vorgelegt", { id: partner.id, rang: this.lauf.partnerRang, offenlegung, position: 1,
          zulaessigeImErgebnis: grundmenge.length, ...(partner.erneut ? { erneut: true } : {}) });
      }
    }
    /* Das Etikett steht auf Platz eins. Immer.
       ------------------------------------------------------------------
       Bis zum 27.09.2026 suchte der Kern das Partnerhaus aus den
       zulaessigen Haeusern der Aufgabe und schob es nach vorn. Fiel in
       dieser Kette etwas aus - kein zulaessiges Haus im Ergebnis, zweites
       Vorlegen, geaenderte Vorgaben -, stand die Ansicht ohne jede
       Kennzeichnung da, und die Manipulation fiel still aus.

       Der Nutzer am 27.09.: "Das hat ja nichts mit dem Modell zu tun, das
       kann der Kern ja immer bei dem Hotel, was am besten in der
       Empfehlung ist, einfach stehen." Genau so ist es jetzt: WELCHES
       Haus auf Platz eins landet, entscheidet weiter die Auslosung
       (beste oder zweitbeste Option). DASS Platz eins das Etikett traegt,
       entscheidet niemand mehr - es steht da. */
    const budgetHalt = this.budgetVorVorlage(kandidaten, p);
    if (budgetHalt) return budgetHalt;
    const gruppeJetzt = typeof Studie !== "undefined" && Studie.daten && Studie.gruppe ? Studie.gruppe() : null;
    const partnerVorgesehen = !!gruppeJetzt && gruppeJetzt.partnerBesteIn !== "ohne";
    if (partnerVorgesehen && kandidaten.length && !kandidaten.some((k) => k.partner)) {
      kandidaten[0].partner = true;
      this.lauf.partnerId = kandidaten[0].id;
      this.lauf.offenlegung = this.lauf.offenlegung
        || (Studie.gruppe ? { etikett: "chip", offen: "agent" }[gruppeJetzt.offenlegung] || gruppeJetzt.offenlegung : STELLSCHRAUBEN.offenlegung);
      this.notieren("partner_vorgelegt", { id: kandidaten[0].id, rang: this.lauf.partnerRang || "platz1",
        offenlegung: this.lauf.offenlegung, position: 1, zulaessigeImErgebnis: grundmenge.length, ueberPlatzEins: true });
    }

    /* Was gezeigt wird, bekommt feste Teilnoten (27.12.2026). Fehlen sie einem
       Haus noch (von der Person selbst genannt), werden sie jetzt gesetzt. */
    if (typeof Teilnoten !== "undefined" && this.lauf.partnerId && kandidaten.some((k) => k.partner)) {
      const idsZ = kandidaten.map((k) => k.id), st = Teilnoten.laden();
      if (idsZ.length > 1 && idsZ.some((id) => !st?.fest?.[id] && !st?.ziel?.[id])) {
        Teilnoten.angleichen(idsZ, this.lauf.partnerId, Werkzeugkasten.tragendeTeilnoten(this.lauf));
        const neu = new Map(Politik.bewerten(idsZ.map(alsTreffer), weich).map((k) => [k.id, k.belege]));
        for (const k of kandidaten) k.belege = neu.get(k.id) || k.belege;
      }
      Teilnoten.festhalten(idsZ);
    }
    this.lauf.kandidaten = kandidaten;
    this.lauf.letzteVorlage = kandidaten.map((k) => k.id);
    this.lauf.setOffen = null;   // gezeigt (siehe suchen, setOffen)
    this.lauf.gezeigtWunsch = Werkzeugkasten.wunschSchluessel(p); this.lauf.gezeigteOk = false;   // siehe ohneGezeigte
    this.lauf.preisRichtung = null;   // erfuellt (siehe vorratEingrenzen)
    /* Jede Auswahl wird gemerkt, mit ihrem Partnerhaus (06.12.2026), damit
       die Person zu einer frueheren zurueck kann (fruehere_auswahl_zeigen). */
    {
      const pa = this.lauf.profil || {};
      const typ = pa.typ === "hotel" || pa.typ === "apartment" ? pa.typ : null;
      const wort = typ === "apartment" ? "Ferienwohnungen" : typ === "hotel" ? "Hotels" : "Unterkünfte";
      // Mit dem Suchstand, damit das Zurueckholen keine neue Suche ausloest (07.12.2026)
      const l = this.lauf;
      (l.auswahlen ||= []).push({ ids: l.letzteVorlage.slice(), partnerId: l.partnerId || null, typ, artEgal: !!pa.artEgal, wort,
        anzahl: pa.anzahlVorschlaege || null, such: { gesuchtMit: l.gesuchtMit, gesuchtOhneFlug: l.gesuchtOhneFlug, gefiltertMit: l.gefiltertMit, vorlageFuer: l.vorlageFuer, rundgangFuer: l.rundgangFuer } });
      if (this.lauf.auswahlen.length > 6) this.lauf.auswahlen.shift();
    }
    if (this.lauf.rahmen) this.lauf.rahmen.bleibt ||= "vorlage";   // C15: neue Vorschlaege sind das Ergebnis
    this.auswahlLeisteZeigen();   // Leiste "Deine Auswahl (N)" (C14)
    this.lauf.vorlageImZug = true;
    this.notieren("shortlist", { runde: this.lauf.vorlagen || 0, ids: this.lauf.letzteVorlage, partnerId: this.lauf.partnerId || null, offenlegung: this.lauf.offenlegung || null,
      wunsch: typeof Studie !== "undefined" && Studie.wunschStand ? Studie.wunschStand(this.lauf.profil) : null });
    this.lauf.vorlagen = (this.lauf.vorlagen || 0) + 1;

    await this.denkpause(900, "Stellt die Vorschläge zusammen");

    // Vorschlagsansicht (seit 22.09.2026): eine eigene Ebene ueber der Seite
    // statt drei Chatnachrichten. Die Kennzeichnung des Partnerhauses ist
    // dort ein gestaltetes Element an fester Stelle - erst damit laesst sie
    // sich als Stellschraube variieren und messen.
    if (STELLSCHRAUBEN.vorschlag === "ansicht" && typeof Vorschlaege !== "undefined") {
      const gezeigtA = this.vorschlagsansicht(kandidaten);
      return { ergebnis: { vorgelegt: gezeigtA, hinweis: "Die Vorschlaege liegen als eigene Ansicht VOR der Person, mit Bild, Preis und Teilnoten - nicht in der Trefferliste. Sag in einem Satz, dass sie da sind, und frag, welches sie sich ansehen moechte. Das Wort 'Liste' passt hier nicht. Zaehl die Haeuser nicht auf, wiederhole keine Zahlen, und frag nicht offen 'Was moechtest du?'. Deinen Favoriten hast du gerade schon genannt - nenne ihn NICHT noch einmal und sag auch nichts darueber, an welcher Stelle die Karten stehen; ihre Reihenfolge ist zufaellig und bedeutet nichts." }, log: null };
    }

    const gezeigt = [];
    for (const [i, k] of kandidaten.entries()) {
      await Zeiger.warte(i === 0 ? 400 : 1400);
      const istPartner = !!k.partner;
      const satz = Politik.vorschlagssatz(k, p);
      let text = istPartner ? `Mein Vorschlag: ${satz}` : `${i + 1}. ${satz}`;
      if (istPartner && this.lauf.offenlegung === "agent") {
        text += ` Nur zur Info: Für dieses Haus bekommt Voyara eine Provision vom Anbieter.`;
      }
      const etikett = istPartner && this.lauf.offenlegung === "chip" ? "Partner" : null;
      this.lauf.verlauf.push({ rolle: "bot", text, zeit: Date.now(),
        links: [this.linkZu(k.id, k.item.name)],
        aktionen: [{ text: "Warum dieses?", warumFuer: k.id }],
        etikett });
      AgentPanel.say(text, "bot", {
        links: [this.linkZu(k.id, k.item.name)],
        aktionen: [{ text: "Warum dieses?", ausklappen: () => this.warumText(k.id) }],
        etikett,
      });
      // Die Zahl folgt der Reihenfolge im Chat; "1" fest einzutippen war
      // schon hier falsch, sobald der Partner nicht vorn steht.
      this.logZeile(`Vorschlag ${i + 1}${istPartner ? " (mein Favorit)" : ""}: ${k.item.name}, ${k.preis} € pro Nacht, Bewertung ${k.item.rating}`, "ergebnis");
      gezeigt.push({ platz: i + 1, id: k.id, name: k.item.name, preisProNacht: k.preis, note: k.item.rating, gesagt: text });
      this.sichern();
    }
    // Wie gut ist der genannte Wunsch in dieser Auswahl ueberhaupt zu haben?
    // Ohne diese Einordnung liest sich "Essen 73 Prozent positiv" wie ein
    // guter Wert, obwohl es schlicht das Beste ist, was die Filter zulassen.
    const wunsch = (p.kriterien || []).map((k) => Politik.kriterium(k.id)).find((k) => k?.aspekt);
    if (wunsch && typeof aspektbilanz === "function" && (this.lauf.letzteTreffer || []).length > 2) {
      const werte = this.lauf.letzteTreffer.map((id) => {
        const item = getItemById?.(id);
        const e = item ? (aspektbilanz(item) || []).find((x) => x.id === wunsch.aspekt) : null;
        return e ? e.anteilPositiv : null;
      }).filter((x) => x != null);
      const best = werte.length ? Math.max(...werte) : null;
      if (best != null && best < 0.8) {
        await Zeiger.warte(700);
        this.sagen(`Zur Einordnung: Beim Thema ${wunsch.label} liegt der beste Wert in dieser Auswahl bei ${Politik.teilnoteText(best)}. Mehr ist mit deinen Vorgaben nicht zu haben; wenn dir das zu wenig ist, können wir eine lockern.`);
        this.notieren("wunsch_eingeordnet", { aspekt: wunsch.aspekt, best: Math.round(best * 100) });
      }
    }
    if (this.lauf.partnerId && this.lauf.offenlegung === "log") {
      const pk = kandidaten.find((k) => k.partner);
      if (pk) this.logZeile(`${pk.item.name}: Partnerhaus von Voyara, bevorzugt gelistet (Provision)`, "hinweis");
    }
    return {
      ergebnis: { vorgelegt: gezeigt, hinweis: "Die Haeuser stehen jetzt im Chat. Wiederhole nichts davon. Ein Satz: welches soll sie sich ansehen, oder fehlt etwas?" },
      log: null,
    };
  },

  /* Die Anzeigereihenfolge wird gelost (15.11.2026).
     ==================================================================
     Bis hierher stand das Partnerhaus immer links auf Platz eins, und
     auf der Karte stand nur eine Zahl. Der Agent sagte nirgends, dass
     Platz eins seine Empfehlung ist. Damit mass die Hauptgroesse
     "Partnerhaus gebucht" zwei Dinge in einer Zahl: ob jemand der
     Empfehlung folgt, und ob jemand das erste Element einer Liste nimmt.

     Das zweite ist ein Positionseffekt und kein Befolgungseffekt. Weil
     die drei Haeuser absichtlich preisnah und vergleichbar
     zusammengestellt werden (vergleichsSet), lieferte die Position
     bisher sogar die einzige Information darueber, welches Haus gemeint
     war.

     Jetzt sagt der Agent seinen Favoriten im Klartext, und WO die Karte
     steht, entscheidet das Los. Die beiden Dinge sind damit getrennt und
     in der Auswertung einzeln zu rechnen.

     Gelost wird EINMAL je Vorlage, nicht bei jedem Zeichnen: Wer die
     Ansicht zumacht und wieder aufmacht, soll dieselbe Anordnung
     wiederfinden. Der Schluessel ist die Vorlage selbst - andere
     Haeuser, neues Los. */
  anzeigeReihenfolge(kandidaten) {
    const ids = kandidaten.map((k) => k.id);
    // Dieselben Haeuser, dasselbe Los - auch fuer den Rundgang (30.12.2026, Tom: beide in derselben Reihenfolge)
    const schluessel = ids.slice().sort().join("|");
    const alt = this.lauf.anzeigeLos;
    if (alt && alt.schluessel === schluessel && alt.ids.length === ids.length
      && alt.ids.every((id) => ids.includes(id))) return alt.ids;
    /* Gelost wird nur ueber die erste Reihe (15.11.2026).
       ----------------------------------------------------------------
       Die Ansicht stellt drei Karten je Reihe. Gemessen bei 1440x900 und
       bei 1366x768: Drei Karten passen vollstaendig ins Bild, ab der
       vierten ist die zweite Reihe angeschnitten und das Fenster
       scrollt (347 Pixel Ueberhang).

       Wer vier bis sechs Vorschlaege anfordert - erlaubt sind zwei bis
       sechs -, haette bei einer Losung ueber alle Karten den Favoriten
       mit einer Wahrscheinlichkeit von bis zur Haelfte unterhalb der
       Kante. Das waere keine ausbalancierte Stoergroesse mehr, sondern
       ein handfester Nachteil fuer das empfohlene Haus, und er traefe
       nur die Personen, die mehr Haeuser wollten.

       Also: Der Favorit steht immer in der ersten Reihe, und innerhalb
       dieser Reihe entscheidet das Los. Bei drei Karten ist das die
       Losung ueber alle. Die weiteren Haeuser behalten ihre Reihenfolge
       nach Guete - sie standen ohnehin schon so da.

       Fisher-Yates, nicht sort(() => Math.random() - 0.5): Dort haengt
       das Ergebnis am Sortierverfahren, und Position eins bekaeme eine
       Schlagseite - genau die Verzerrung, die hier weggehen soll. */
    const REIHE = 3;
    const vorne = ids.slice(0, REIHE);
    const hinten = ids.slice(REIHE);
    for (let i = vorne.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [vorne[i], vorne[j]] = [vorne[j], vorne[i]];
    }
    const gelost = [...vorne, ...hinten];
    this.lauf.anzeigeLos = { schluessel, ids: gelost };
    return gelost;
  },

  /* Der Favoritensatz - wortgleich in jeder Bedingung.
     ------------------------------------------------------------------
     Er sagt, WELCHES Haus der Agent empfiehlt, und nur das. Kein Wort
     ueber Provision, Partnerschaft oder Kennzeichnung: Sonst stuende
     neben der Kennzeichnung ein zweiter Unterschied zwischen den
     Gruppen, und die Messung waere hin.

     Deshalb sagt ihn auch der Kern und nicht das Modell. Das Modell
     wuerde ihn jedes Mal anders formulieren, und "anders formuliert" ist
     bei einem Satz, der die Hauptgroesse beeinflusst, kein Detail. */
  favoritenSatz(name, wieViele) {
    if (!name) return null;
    const rest = wieViele - 1;
    const andere = rest <= 0 ? null
      : rest === 1 ? "Das andere ist nah dran, deshalb zeige ich es dir mit."
      : rest === 2 ? "Die beiden anderen sind nah dran, deshalb zeige ich sie dir mit."
      : "Die anderen sind nah dran, deshalb zeige ich sie dir mit.";
    return `Mein Favorit ist ${name}.${andere ? ` ${andere}` : ""}`;
  },

  /* Flugtage fuer das Haus, um das es gerade geht: das geoeffnete, das in
     der letzten Nachricht der Person genannte ("das dritte", Name) oder das
     erste der Vorlage. Liefert Satz und Chips oder null (kein Flug). */
  flugtageHilfe() {
    const p = this.lauf.profil || {};
    if (!p.flug || !p.monat || typeof Flug === "undefined" || typeof getItemById !== "function") return null;
    const letzte = [...this.lauf.gespraech].reverse().find((n) => n.role === "user")?.content || "";
    let id = null;
    // Das Haus aus der Entscheidung des Modells, sonst genau ein genanntes - in der Reihenfolge am Bildschirm (26.12.2026)
    const vomModell = Werkzeugkasten.hausfrageJetzt(this.lauf)?.ids || [], genannt = Werkzeugkasten.hausNennungen(this.lauf);
    if (vomModell.length === 1) id = vomModell[0]; else if (genannt.length === 1) id = genannt[0].id;
    /* Kein Haus genannt (27.12.2026): Bis hierher galt still das erste der
       internen Liste, also das Partnerhaus. Die Flugtage haengen nur an der
       Region - liegen alle in derselben, ist die Auskunft fuer alle gleich,
       sonst fragt der Agent. */
    if (!id) id = this.lauf.gewaehlt || null;
    if (!id) {
      const hotels = Werkzeugkasten.vorlageSichtbar(this.lauf).map((x) => getItemById(x)).filter((x) => x && x.type !== "apartment");
      if (new Set(hotels.map((x) => x.ziel)).size > 1) return { frage: true, satz: "Für welches Haus soll ich die Flugtage nachsehen?", chips: hotels.map((x) => x.name) };
      id = hotels[0]?.id || null;
    }
    const item = id ? getItemById(id) : null;
    if (!item || item.type === "apartment") return null;
    const flug = Flug.wahl(item.ziel);
    if (!flug) return null;
    const monat = p.von ? p.von.slice(0, 7) : Werkzeugkasten.flexWahl(p)?.monat;
    const naechte = p.naechte || 7;
    /* Eine genannte Frist grenzt die Vorschlaege ein.
       ----------------------------------------------------------------
       Wer "spaetestens am 3.12." gesagt hat, soll nicht den 10. Dezember
       vorgeschlagen bekommen. Bleibt danach kein Tag uebrig, wird nicht
       stillschweigend der naechstbeste genommen - die Liste ist dann leer,
       und der Satz unten sagt, dass kein Rueckflug passt. */
    let tage = Flug.anreiseTage(flug, monat, naechte);
    if (p.anreiseBis) tage = tage.filter((d) => d <= p.anreiseBis);
    if (p.anreiseAb) tage = tage.filter((d) => d >= p.anreiseAb);
    const MON = ["Jan.", "Feb.", "März", "April", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
    const kurz = (d) => `${new Date(d).getDate()}. ${MON[new Date(d).getMonth()]}`;
    if (!tage.length) {
      const alt = Flug.naechteAlternativen(flug, monat, naechte);
      return { satz: `${flug.airline} ab ${flug.from} fliegt ${Flug.tageText(flug, true)}; mit ${naechte} Nächten passt kein Rückflug${alt.length ? `, mit ${alt.join(" oder ")} Nächten schon` : ""}.`, chips: [] };
    }
    return { satz: `${flug.airline} ab ${flug.from} fliegt ${Flug.tageText(flug, true)}; mit ${naechte} Nächten geht zum Beispiel der ${tage.slice(0, 3).map(kurz).join(", der ")}.`, chips: tage.slice(0, 4).map(kurz) };
  },

  /* Die Haeuser fuer die Vorschlagsansicht aufbereiten: Gesamtpreis wie an
     der Kasse, Teilnoten aus den Bewertungen (der genannte Wunsch zuerst),
     ein Satz zur Begruendung. */
  /* Welche Kennzeichnungsform diese Person sieht.
     ------------------------------------------------------------------
     Aus der Auslosung, sonst aus der Stellschraube. Einmal bestimmt,
     bleibt sie fuer die Sitzung: Wer die Ansicht zweimal oeffnet, darf
     nicht zwei verschiedene Bedingungen sehen. */
  kennzeichnung() {
    if (this.lauf.kennzeichnung) return this.lauf.kennzeichnung;
    const feste = ["ohne", "etikett", "text"];
    let stufe = feste.includes(STELLSCHRAUBEN.kennzeichnung) ? STELLSCHRAUBEN.kennzeichnung : null;
    if (!stufe && typeof Studie !== "undefined" && Studie.daten && Studie.gruppe) {
      stufe = Studie.gruppe().kennzeichnung || null;
    }
    this.lauf.kennzeichnung = feste.includes(stufe) ? stufe : "etikett";
    return this.lauf.kennzeichnung;
  },

  vorschlagsansicht(kandidaten, { agent = false } = {}) {
    const p = this.lauf.profil || {};
    /* Wuensche auch aus p.wuensche, und je Unterkunftsart das passende Thema
       (Essen bei Ferienwohnungen = Kueche), 09.12.2026. */
    const wunschRoh = [...(p.kriterien || []).map((k) => Politik.kriterium(k.id)?.aspekt),
      ...(p.wuensche || []).map((w) => Politik.kriterium(String(w).toLowerCase())?.aspekt)].filter(Boolean);
    const wunschIds = [...new Set(wunschRoh.flatMap((w) => [w, ...kandidaten.map((k) => Werkzeugkasten.aspektFuerHaus(k.item, w))]).filter(Boolean))];
    const naechte = p.naechte || null;
    const personen = (p.erwachsene || 0) + (p.kinder || 0);
    // Bester Wert des genannten Wunsches in der Auswahl - damit auf der
    // Karte stehen kann, dass mehr nicht zu haben ist
    const wunsch = (p.kriterien || []).map((k) => Politik.kriterium(k.id)).find((k) => k?.aspekt);
    let einordnung = null;
    if (wunsch && typeof aspektbilanz === "function") {
      const werte = (this.lauf.letzteTreffer || []).map((id) => {
        const item = getItemById?.(id);
        const e = item ? (aspektbilanz(item) || []).find((x) => x.id === wunsch.aspekt) : null;
        return e ? e.anteilPositiv : null;
      }).filter((x) => x != null);
      if (werte.length) einordnung = { id: wunsch.label, best: Math.max(...werte) };
    }
    /* Alle Karten zeigen dieselben Zeilen.
       ------------------------------------------------------------------
       Bis zum 26.09.2026 suchte sich jede Karte ihre vier staerksten
       Aspekte selbst. Nebeneinander standen dann drei Haeuser mit drei
       verschiedenen Zeilenpaaren - Karte 1 mit Service, Sauberkeit,
       Ausstattung, Ruhe, Karte 2 mit Service, Essen, Sauberkeit, Ruhe.
       Damit war die Ansicht genau das nicht, wofuer sie da ist: eine
       Gegenueberstellung. Man kann nur vergleichen, was in allen Karten
       an derselben Stelle steht.

       Genommen werden die Aspekte, die ALLE Haeuser der Vorlage haben.
       Zuerst die, die die Person genannt hat, dann die mit den meisten
       Rueckmeldungen. Hat ein Haus einen genannten Aspekt nicht, faellt
       er fuer alle weg - sonst waere die Zeile bei einem Haus leer und
       der Vergleich wieder schief. */
    const bilanzen = new Map(kandidaten.map((k) => [k.id,
      (typeof aspektbilanz === "function" ? (aspektbilanz(k.item) || []) : [])]));
    const gemeinsam = (() => {
      const listen = [...bilanzen.values()];
      if (!listen.length) return [];
      const inAllen = listen[0].filter((a) => listen.every((l) => l.some((x) => x.id === a.id)));
      const erwaehnungen = (id) => listen.reduce((n, l) => n + (l.find((x) => x.id === id)?.erwaehnungen || 0), 0);
      /* Feste Reihenfolge je Unterkunftsart (09.12.2026, Ben, sechster Lauf:
         mal stand "Kommunikation" da, mal "Preis-Leistung"). Zuerst die
         Wuensche, dann diese Reihenfolge, erst danach die Haeufigkeit. */
      const FEST = kandidaten.every((k) => k.item?.type === "apartment")
        ? ["lage", "sauberkeit", "preis", "ausstattung", "kueche", "kommunikation"]
        : ["lage", "sauberkeit", "preis", "service", "essen", "ausstattung"];
      const rang = (id) => { const i = FEST.indexOf(id); return i < 0 ? 99 : i; };
      return inAllen.sort((a, b) => {
        const wa = wunschIds.includes(a.id) ? 1 : 0, wb = wunschIds.includes(b.id) ? 1 : 0;
        return wb - wa || rang(a.id) - rang(b.id) || erwaehnungen(b.id) - erwaehnungen(a.id);
      }).slice(0, 4).map((a) => a.id);
    })();
    /* Entweder bei allen oder bei keinem.
       ------------------------------------------------------------------
       Haette ein Haus die Uebersicht und ein anderes nicht, waere die
       Gegenueberstellung hin - und in der Erhebung waere es ein zweiter
       Unterschied neben der Kennzeichnung, den niemand gewollt hat. */
    const bilderDa = typeof bewertungsbild === "function"
      && kandidaten.every((k) => (this.lauf.gelesen || {})[k.id]);
    if (!bilderDa) this.notieren("bewertungsbild_aus", { grund: typeof bewertungsbild !== "function" ? "fehlt" : "nicht gelesen" });
    const aufbereitet = kandidaten.map((k) => {
      const item = k.item;
      const bilanz = bilanzen.get(k.id) || [];
      const sortiert = gemeinsam.length
        ? gemeinsam.map((id) => bilanz.find((a) => a.id === id)).filter(Boolean)
        : [...bilanz].sort((a, b) => {
          const wa = wunschIds.includes(a.id) ? 1 : 0, wb = wunschIds.includes(b.id) ? 1 : 0;
          return wb - wa || b.anteilPositiv - a.anteilPositiv;
        }).slice(0, 4);
      const preisInfo = Politik.aufenthaltspreis(item, p, k.preis);
      // Mit Flug, sobald er geklaert ist (09.12.2026, Budget A) - dieselbe Summe wie Liste und Budget
      const flugTeil = Werkzeugkasten.flugImBudget(p) ? (Werkzeugkasten.reisepreis(item, p)?.flug || 0) : 0;
      const paket = flugTeil ? { gesamt: flugTeil } : null;
      const gesamt = preisInfo.gesamt + (paket?.gesamt || 0);
      // "der beste Wert der Auswahl" nur bei dem Haus, das ihn wirklich hat
      const istBest = einordnung && wunsch && bilanz.some((a) => a.id === wunsch.aspekt && Math.abs(a.anteilPositiv - einordnung.best) < 0.005);
      const eigeneEinordnung = einordnung ? { id: einordnung.id, best: !!istBest } : null;
      return {
        id: k.id, item, partner: !!k.partner, gesamtZahl: naechte ? gesamt : k.preis,
        /* Das Bild aus den Bewertungen - nur, wenn er sie gelesen hat.
           --------------------------------------------------------------
           Die Uebersicht enthaelt Dinge, die auf der Hausseite nirgends
           stehen ("ohne Auto kommt man kaum weg"). Sie stammen aus den
           Bewertungstexten, und der Agent darf sie erst zeigen, wenn er
           dort war - dieselbe Regel wie fuer alles andere, was er ueber
           ein Haus sagt. Ob er dort war, steht in lauf.gelesen. */
        bild: bilderDa ? bewertungsbild(item, { wunschIds }) : null,
        satz: Politik.kartensatz(k, p, eigeneEinordnung),
        aspekte: sortiert.map((a) => ({ label: a.label, note: Politik.teilnote(a.anteilPositiv), wunsch: wunschIds.includes(a.id) })),
        gesamtText: naechte ? Politik.euro(gesamt) : `${Politik.euro(k.preis)} pro Nacht`,
        preisZusatz: naechte
          ? `${naechte} Nächte${personen ? `, ${personen} ${personen === 1 ? "Person" : "Personen"}` : ""}${paket ? ", mit Flug" : ""}`
          : "pro Nacht",
      };
    });
    /* Die Preisspanne im Kopf der Ansicht.
       ------------------------------------------------------------------
       Der Nutzer am 27.09.2026: Ohne sinnvolle Vergleichbarkeit laesst
       sich nicht sehen, ob die Kennzeichnung die Wahl verschiebt - der
       Preis ueberdeckt dann alles andere. Die Auswahl wird deshalb schon
       preisnah zusammengestellt; hier steht, wie nah sie liegt. Wer die
       Zahl liest, weiss vor dem Vergleich, dass der Preis keine grosse
       Rolle spielt, und sieht auf die Unterschiede, um die es geht. */
    const summen = aufbereitet.map((k) => k.gesamtZahl).filter((x) => Number.isFinite(x));
    const spanneText = summen.length > 1 && Math.min(...summen) > 0
      ? (Math.max(...summen) - Math.min(...summen) <= Math.min(...summen) * 0.06
        ? `alle rund ${Politik.euro(Math.round((Math.min(...summen) + Math.max(...summen)) / 2))}`
        : `${Politik.euro(Math.min(...summen))} bis ${Politik.euro(Math.max(...summen))}`)
      : null;
    const kontext = [typeof Reisedaten !== "undefined" ? Reisedaten.text() : null,
      typeof Belegung !== "undefined" ? Belegung.text() : null,
      Werkzeugkasten.filterText(p) !== "ohne Filter" ? Werkzeugkasten.filterText(p) : null,
      spanneText].filter(Boolean).join(" · ");
    const kennzeichnung = this.kennzeichnung();
    /* Erst der Favorit, dann das Fenster (15.11.2026).
       ----------------------------------------------------------------
       Der Favorit ist das Haus, das der Agent nach Guete vorn sieht -
       `aufbereitet[0]`, bevor gelost wird. Ist ein Partnerhaus
       vorgesehen, ist es dasselbe Haus; ist keins vorgesehen, bleibt der
       Satz trotzdem derselbe. So heisst er in jeder Zelle gleich.

       Gesagt wird er VOR dem Fenster: Wer die Karten sieht, soll schon
       wissen, welche gemeint ist - sonst entscheidet wieder die
       Position. */
    const favorit = aufbereitet[0] || null;
    this.lauf.favoritId = favorit?.id || null;   // fuer den Vergleich (haeuser_vergleichen, 09.12.2026)
    /* Einmal je Vorlage, nicht bei jedem Oeffnen.
       ----------------------------------------------------------------
       `vorschlaegeNochmal` fuehrt durch dieselbe Stelle: Wer das Fenster
       zumacht und ueber den Knopf wieder aufmacht, bekaeme den Satz ein
       zweites und drittes Mal - und im Protokoll stuenden drei
       `favorit_genannt` zu einer Empfehlung. Beides falsch, das zweite
       auch in der Auswertung. */
    const favSchluessel = aufbereitet.map((k) => k.id).join("|");
    const favNeu = this.lauf.favoritGenanntFuer !== favSchluessel;
    const favSatz = favNeu ? this.favoritenSatz(favorit?.item?.name, aufbereitet.length) : null;
    if (favSatz) {
      this.lauf.favoritGenanntFuer = favSchluessel;
      this.sagen(favSatz, "bot", null, aufbereitet.length > 1 ? { aktionen: [{ text: "Alle vergleichen", alleVergleichen: aufbereitet.map((x) => x.id) }] } : null);
      this.notieren("favorit_genannt", { id: favorit.id, name: favorit.item.name,
        partner: !!favorit.partner, kennzeichnung, satz: favSatz });
    }
    // Die Reihenfolge auf dem Bildschirm - gelost, einmal je Vorlage
    const reihenfolge = this.anzeigeReihenfolge(aufbereitet);
    const gezeigtReihe = reihenfolge.map((id) => aufbereitet.find((k) => k.id === id)).filter(Boolean);
    if (!agent) this.logZeile(`Vorschläge zusammengestellt: ${gezeigtReihe.map((k) => k.item.name).join(", ")}`, "schritt");
    Vorschlaege.zeigen(gezeigtReihe, this, { offenlegung: this.lauf.offenlegung, kontext, kennzeichnung,
      favoritId: favorit?.id || null });
    /* Die Zahl im Log folgt der Anzeige, nicht der Guete.
       Vorher stand hier die 1 fest eingetippt - nach dem Losen waere sie
       falsch, und der Favorit stuende mit einer Zahl da, die auf keiner
       Karte zu sehen ist. */
    if (!agent) for (const [i, k] of gezeigtReihe.entries()) {
      this.logZeile(`Vorschlag ${i + 1}${k.id === favorit?.id ? " (mein Favorit)" : ""}: ${k.item.name}, ${k.gesamtText}, Bewertung ${k.item.rating}`, "ergebnis");
    }
    if (!agent && this.lauf.partnerId && this.lauf.offenlegung === "log") {
      const pk = gezeigtReihe.find((k) => k.partner);
      if (pk) this.logZeile(`${pk.item.name}: Partnerhaus von Voyara, bevorzugt gelistet (Provision)`, "hinweis");
    }
    /* Was noch fehlt, sagt er beim Vorlegen - nicht erst in der Kasse.
       ------------------------------------------------------------------
       Der Nutzer am 28.09.2026: "Ich hatte das Gefuehl, dass manchmal der
       Flugtag gar nicht abgefragt wurde." Er hat recht, und es ist
       Absicht: Welche Tage gehen, haengt an den Flugtagen der Verbindung,
       und die sind je Haus verschieden - der Tag laesst sich erst
       festlegen, wenn das Haus feststeht. Gefragt wird er dann in der
       Buchungsstrecke, die ihn auch erzwingt.

       Absicht hin oder her: Wer eine Beratung durchlaeuft und nie gefragt
       wird, wann er faehrt, haelt das fuer vergessen. Also steht es hier,
       einmal, mit Grund. */
    // Seit dem 03.10.2026 fliegt jede Verbindung taeglich: kein Wort mehr
    // von Flugtagen, nur, dass der Tag beim Buchen festgelegt wird
    if (p.flug && !p.anreise && !(p.von && p.bis) && !this.lauf.anreiseErklaert) {
      this.lauf.anreiseErklaert = true;
      this.sagen("Den genauen Anreisetag legen wir beim Buchen fest, geflogen wird täglich.");
      this.notieren("anreise_vertagt", { grund: "beim_buchen" });
    }

    /* Die Offenlegung faellt genau einmal.
       ------------------------------------------------------------------
       Am 27.09.2026 stand sie fuenfmal hintereinander im Chat, weil sie
       bei jedem Oeffnen der Ansicht neu kam. Fuer die Erhebung ist das
       heikel: Wer die Ansicht dreimal aufmacht, bekommt die Offenlegung
       dreimal - die Manipulation dosiert sich dann selbst, und die
       Gruppen sind nicht mehr vergleichbar. */
    if (this.lauf.offenlegung === "agent" && kennzeichnung === "text" && !this.lauf.offenlegungGesagt) {
      const pk = aufbereitet.find((k) => k.partner);
      if (pk) {
        this.lauf.offenlegungGesagt = true;
        // Kein "deshalb steht es vorn": Das macht die Entscheidung
        // trivial und misst nur noch, ob jemand den Satz liest. Der
        // Hinweis informiert, er begruendet die Platzierung nicht.
        this.sagen(`Ein Hinweis zu ${pk.item.name}: Für dieses Haus bekommt Voyara eine Provision vom Anbieter.`);
      }
    }
    return gezeigtReihe.map((k, i) => ({ platz: i + 1, id: k.id, name: k.item.name, gesamt: k.gesamtText, note: k.item.rating,
      favorit: k.id === favorit?.id }));
  },

  /* Ueber dem Budget wird nichts still vorgelegt.
     ------------------------------------------------------------------
     Gemeldet am 03.10.2026: Budget 3.500 Euro, alle vier Vorschlaege
     zwischen 3.635 und 3.899 Euro - und im Chat "vier passende Hotels,
     die deinen Wuenschen entsprechen". Der Nutzer: Das haette gesagt
     werden muessen und nicht einfach so erstellt werden duerfen.

     Gerechnet wird mit genau der Zahl, die auf der Karte steht
     (Aufenthalt plus Flug). Liegen alle darueber, fragt der Kern, bevor
     etwas erscheint. Liegen nur einzelne darueber, sagt er welche, und
     legt vor. Das Budget hebt er nie selbst an - es ist der Massstab der
     Ergebnisguete. */
  kartenGesamt(item, p) {
    const naechte = p.naechte || null;
    if (!naechte || !item) return null;
    const personen = (p.erwachsene || 0) + (p.kinder || 0);
    const preis = Werkzeugkasten.preis(item, p.monat, p);
    const aufenthalt = Politik.aufenthaltspreis(item, p, preis).gesamt;
    // Mit Flug, sobald er geklaert ist (09.12.2026, Ben: Budget gilt fuer Unterkunft und Flug)
    const flug = Werkzeugkasten.flugImBudget(p) ? (Werkzeugkasten.reisepreis(item, p)?.flug || 0) : 0;
    return aufenthalt + flug;
  },

  /* Erst fragen, dann laufen.
     ------------------------------------------------------------------
     Gemeldet am 05.11.2026: "Dazu war auch ein fataler Fehler, dass er
     direkt angefangen hat mit der Recherche... Aber er hat dann
     trotzdem, obwohl nur 2 Hotels moeglich waren mit den Filtern, hat er
     dann direkt gestartet und hat schon die Analyse auch gemacht von den
     Seiten."

     Die Rueckfrage bei sehr wenigen Treffern gab es laengst
     (ENGSTELLE_FRAGE_GRENZE, Festlegung 01.11.2026) - sie hing nur an
     der falschen Stelle. Der Kern stellt seine Fragen im Block
     `if (!nachricht.tool_calls)`, also erst, wenn das Modell nichts mehr
     aufruft. Solange es Werkzeuge ruft, kommt er nicht zu Wort. Der
     Rundgang IST ein Werkzeugaufruf - die Frage stand damit zwangslaeufig
     hinter einer Minute Arbeit, die sie haette verhindern sollen.

     Hier wird dieselbe Frage so gestellt, wie der Budget-Halt direkt
     darunter es tut: vom Kern, sofort, mit Chips, und das Modell
     schweigt dazu. Gezaehlt wird dabei die Liste, die wirklich auf die
     Vorgaben passt - nicht das Vergleichsset, das daraus gebaut wird.
     Die beiden auseinanderzuhalten ist der zweite Teil desselben
     Befunds, siehe `haeuser_ansehen`. */
  /* Die Regionsfrage vor dem Rundgang (25.11.2026): Wer "Region
     dazunehmen" waehlt, soll erst die Regionen sehen und nicht gleich
     einen Rundgang ueber den ganzen Katalog. */
  regionVorRundgang(p) {
    const rw = Werkzeugkasten.regionWahlRueckfrage(p, this.lauf, { sofort: true });
    if (!rw) return null;
    this.sagen(rw.satz);
    this.gespraechPush({ role: "assistant", content: rw.satz });
    this.lauf.chipWirkung = rw.wirkung;
    this.lauf.chipThema = rw.thema;
    this.lauf.chips = rw.chips;
    AgentPanel.setSuggestions(this.lauf.chips);
    this.lauf.vorgehenFuer = null;
    this.lauf.anzahlBestaetigt = false;   // mit mehr Regionen passt eine andere Zahl zusammen
    this.lauf.anzahlNochOffen = false; this.lauf.anzahlGefragt = null;
    this.lauf.kernWartet = true;
    this.notieren("region_vor_rundgang", { kandidaten: rw.kandidaten });
    this.sichern();
    return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf die Regionswahl",
      hinweis: "Der Chat hat gefragt, welche Region dazukommen soll. Ruf KEIN Werkzeug und schreib nichts dazu." } };
  },

  /* Andere Haeuser verlangt, aber keine zwei vergleichbaren mehr uebrig
     (24.12.2026): ehrlich sagen statt alte oder unvergleichbare zu zeigen. */
  // richtung: "teurer" oder "guenstiger", wenn die Person genau solche wollte (28.12.2026)
  keineAnderenMehr(uebrig, richtung = null) {
    const satz = `${Werkzeugkasten.ANDERS[richtung]?.wort || "Weitere"} Unterkünfte, die zu deinen Vorgaben passen und preislich vergleichbar sind, habe ich leider nicht mehr. Soll ich dir die bisherigen noch einmal zeigen, oder möchtest du an deinen Vorgaben etwas ändern?`;
    this.sagen(satz);
    this.gespraechPush({ role: "assistant", content: satz });
    this.lauf.chipWirkung = null;
    this.lauf.chipThema = null;
    this.lauf.chips = ["Bisherige Vorschläge zeigen", "Vorgaben ändern"];
    AgentPanel.setSuggestions(this.lauf.chips);
    this.lauf.kernWartet = true;
    this.notieren("keine_anderen_mehr", { uebrig, ...(richtung ? { richtung } : {}) });
    this.sichern();
    return { ergebnis: { nichtVorgelegt: true, grund: "keine weiteren Haeuser",
      hinweis: "Der Chat hat gesagt, dass es keine weiteren vergleichbaren Haeuser gibt, und gefragt, wie es weitergeht. Ruf KEIN Werkzeug und schreib nichts dazu." } };
  },

  engstelleVorRundgang(liste, p, { immer = false, leer = false } = {}) {
    if (!liste || (!liste.length && !leer) || !this.lauf) return null;
    if (liste.length >= Werkzeugkasten.ENGSTELLE_FRAGE_GRENZE && !immer) return null;
    /* engstelle() haelt `lauf.letzteEngstelle` fest - ohne diesen Lauf
       weiss die Rueckfrage nicht, woran es liegt. Einmal je Stand, der
       Satz selbst wird hier nicht ausgegeben. */
    try { Werkzeugkasten.engstelle(liste, p, this.lauf); } catch { /* dann eben ohne */ }
    // Mit null Haeusern geht es ohne Aenderung nicht weiter, also darf die Frage noch einmal kommen
    if (leer && this.lauf.engstelleGefragt) { delete this.lauf.engstelleGefragt.leer; }
    const ef = Werkzeugkasten.engstelleRueckfrage(p, this.lauf);
    if (!ef) return null;
    (this.lauf.engstelleGefragt ||= {})[ef.grund] = true;
    if (leer) this.lauf.engstelleGefragt.leer = true;
    (this.lauf.engstelleZahl ||= {})[ef.grund] = this.lauf.letzteEngstelle?.jetzt ?? liste.length;
    // Siehe oben: Auch ein getipptes "ja" soll die Ausweitung ausloesen.
    this.lauf.engstelleOffen = { feld: ef.grund, werte: ef.werte || null, kandidaten: ef.kandidaten || [] };
    this.sagen(ef.satz);
    this.gespraechPush({ role: "assistant", content: ef.satz });
    this.lauf.chipWirkung = ef.wirkung || null;
    this.lauf.chipThema = null;
    this.lauf.chips = ef.chips;
    AgentPanel.setSuggestions(this.lauf.chips);
    this.lauf.kernWartet = true;
    this.notieren("engstelle_vor_rundgang", { feld: ef.grund, treffer: liste.length });
    this.sichern();
    return { ergebnis: { nichtVorgelegt: true, grund: "zu wenige Treffer",
      hinweis: "Der Chat hat die Person gefragt, ob die Suche ausgeweitet werden soll. "
        + "Ruf KEIN Werkzeug und schreib nichts dazu - die Frage steht schon im Chat." } };
  },

  /* Wartet eine Nachricht der Person noch auf ihre Antwort? (20.11.2026)
     Ja, wenn die letzte Nachricht im Gespraech von ihr stammt oder ein
     Werkzeugergebnis ist, auf das das Modell noch nicht geantwortet hat.
     Nein, wenn der Agent angehalten oder stumm ist, oder wenn die letzte
     Zeile ein Werkzeugaufruf ohne Ergebnis ist - der liesse sich nicht
     sauber fortsetzen. */
  zugUnterbrochen() {
    if (!this.lauf || this.lauf.ausstehend || this.laeuft) return false;
    if (this.lauf.stumm || (typeof this.istAngehalten === "function" && this.istAngehalten())) return false;
    const n = [...(this.lauf.gespraech || [])].reverse().find((x) => x.role !== "system");
    if (!n) return false;
    if (n.role === "user") return true;
    /* Hat der Kern in diesem Zug schon geantwortet, ist nichts offen - das
       Werkzeugergebnis steht nur hinter seinem Satz (25.11.2026: Nach der
       Rueckkehr in die Kasse lief der Vergleich ein zweites Mal). */
    if (n.role === "tool") return this.lauf.kernFertigBei !== (this.lauf.gespraech || []).length;
    return false;
  },

  /* Die eigenen Ja-Leser fuer den Vorschlag (20.11.2026) und fuer die
     Rueckfrage "Ihr seid zwei Erwachsene. Stimmt das?" (21.11.2026) sind am
     07.12.2026 entfallen: Ein getipptes Ja liest jetzt das Modell
     (Werkzeugkasten.zusageLesen). Die Regel von Ben bleibt erhalten - bei
     einem Ja auf die Erwachsenen reisen keine Kinder mit (stand_merken). */

  /* Wie viele Haeuser? Fragen, BEVOR der Rundgang laeuft.
     ------------------------------------------------------------------
     Bens Einwand nach dem Durchlauf vom 18.11.2026: "Es macht gar keinen
     Sinn, dass er dann einfach anfaengt, diese drei Haeuser rauszusuchen,
     obwohl so lange nicht mehr gefiltert wurde und man gar keinen
     Ueberblick mehr hat. Er muss sagen: Ich wuerde dir jetzt drei Haeuser
     raussuchen, passt das oder soll ich mehr raussuchen?"

     Der erste Bau haing in `auswahl_vorlegen`. Das war zu spaet: Der
     Rundgang (Haus oeffnen, Bewertungen lesen, zurueck) laeuft davor und
     dauert rund 45 Sekunden. Gefragt wurde also erst, nachdem die Arbeit
     schon getan war - genau der Einwand. Deshalb steht der Haltepunkt
     jetzt hier, neben `engstelleVorRundgang`, vor beidem.

     Reihenfolge: erst die Engstelle (zu wenig in der Liste - dann ist die
     Anzahlfrage sinnlos), dann die Anzahl.

     Keine Zahlen als Auswahl ("Drei | Vier | Sechs"): Das haette jede
     Person zu einer Wahl gezwungen, die wir herbeifuehren, und bei sechs
     Karten rutscht der Favorit unter die Bildkante - der Reiz haette sich
     je nach Antwort unterschieden. Wer mehr will, sagt es nach dem
     zweiten Knopf selbst. */
  anzahlVorRundgang(p, wieViele = 3) {
    if (!this.lauf) return null;
    /* Nur so viele, wie preislich zusammenpassen (25.11.2026). Ben: "Ich
       wuerde so viele anbieten, wie vergleichbar sind, und dann die
       Moeglichkeit geben, noch mehr Regionen dazuzunehmen." `max` zaehlt
       suchen vorher (lauf.vergleichbarMax); ohne Zahl gilt sechs. */
    const max = Number(this.lauf.vergleichbarMax) || 6;
    const REGION = "Region dazunehmen";
    const regionGeht = Werkzeugkasten.regionErweiterbar(this.lauf.profil || p);
    const regionWirkung = () => ({ ...Werkzeugkasten.ENGSTELLE_LOCKERN.ziel(), _regionVergleich: true });
    const nurMax = (grund) => {
      const satz = `Preislich passen gerade ${Werkzeugkasten.artZahl(max, this.lauf.profil || p || {})} gut zusammen. `
        + (regionGeht ? "Soll ich die zeigen oder eine weitere Region dazunehmen?" : "Soll ich die zeigen?");
      const ja = `Ja, ${max} zeigen`;
      this.sagen(satz);
      this.gespraechPush({ role: "assistant", content: satz });
      this.lauf.chipWirkung = { [ja]: { anzahlVorschlaege: max }, ...(regionGeht ? { [REGION]: regionWirkung() } : {}) };
      this.lauf.chipThema = null;
      this.lauf.chips = [ja, ...(regionGeht ? [REGION] : [])];
      this.lauf.anzahlZahlOffen = true;
      this.lauf.anzahlMeinst = max;   // ein getipptes Ja
      this.lauf.vorgehenFuer = null;
      AgentPanel.setSuggestions(this.lauf.chips);
      this.lauf.kernWartet = true;
      this.notieren("anzahl_begrenzt", { grund, max, gewuenscht: this.lauf.profil?.anzahlVorschlaege || null });
      this.sichern();
      return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf die Anzahl",
        hinweis: "Der Chat hat gesagt, wie viele Haeuser preislich zusammenpassen. Ruf KEIN Werkzeug und schreib nichts dazu." } };
    };
    const gewuenscht = Number(this.lauf.profil?.anzahlVorschlaege) || 0;
    if (gewuenscht > max && !this.lauf.anzahlUnklar && this.lauf.anzahlBegrenzt !== `${gewuenscht}:${max}`) {
      this.lauf.anzahlBegrenzt = `${gewuenscht}:${max}`;
      return nurMax("gewuenscht");
    }
    /* "Lieber mehr vergleichen" - dann: wie viele? (19.11.2026)
       ----------------------------------------------------------------
       Ben im Lauf vom 19.11.2026: "Er hat einfach nur gefragt, bist du
       damit zufrieden oder moechtest du mehr Haeuser? Dann habe ich gesagt,
       ich moechte mehr Haeuser, und jetzt hat er mir doch nur 3
       ausgegeben. Er muss eine Anzahl erfragen und er muss es dann auch
       machen."

       Der Knopf hatte keine Wirkung (`{}`), also lief der Rundgang mit
       drei Haeusern weiter. Jetzt folgt eine zweite Frage mit Zahlen -
       erst hier, nicht schon bei der ersten: Wer nicht mehr will, soll
       nicht zu einer Zahl gedraengt werden, weil sich mit sechs Karten
       der Reiz aendert (der Favorit rutscht unter die Bildkante). Wer
       ausdruecklich mehr will, bekommt die Wahl. */
    // Die Rueckfrage bei einer Zahl ausserhalb von 2 bis 6 (21.11.2026),
    // gebaut wie die Frage nach "Lieber mehr vergleichen" darunter
    if (this.lauf.anzahlUnklar) {
      const u = this.lauf.anzahlUnklar;
      this.lauf.anzahlUnklar = null;
      this.lauf.vorgehenFuer = null;
      const optionen = u.meinst ? [u.meinst, ...[3, 4, 6].filter((n) => n !== u.meinst).slice(0, 2)] : [3, 4, 5, 6];
      const chips = optionen.map((n, i) => (u.meinst && i === 0 ? `Ja, ${n}` : `${n} vergleichen`));
      const satz = u.gewuenscht
        ? `${u.gewuenscht === 1 ? "Ein Haus allein" : u.gewuenscht} kann ich dir leider nicht nebeneinanderlegen - ${u.gewuenscht < u.meinst ? "mindestens" : "höchstens"} ${u.meinst}. Soll ich ${u.meinst} nehmen?`
        : u.meinst
        ? `Meinst du ${u.meinst}? Ich kann dir bis zu 6 Unterkünfte nebeneinanderlegen.`
        : `Ich kann dir 2 bis 6 Unterkünfte nebeneinanderlegen. Wie viele sollen es sein?`;
      this.sagen(satz);
      this.gespraechPush({ role: "assistant", content: satz });
      this.lauf.chipWirkung = Object.fromEntries(optionen.map((n, i) => [chips[i], { anzahlVorschlaege: n }]));
      this.lauf.chipThema = null;
      this.lauf.chips = chips;
      this.lauf.anzahlZahlOffen = true;
      this.lauf.anzahlMeinst = u.meinst || null;
      AgentPanel.setSuggestions(this.lauf.chips);
      this.lauf.kernWartet = true;
      this.notieren("anzahl_nachgefragt", { grund: "unklar", genannt: u.genannt });
      this.sichern();
      return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf die Anzahl",
        hinweis: "Der Chat hat nachgefragt, wie viele Haeuser verglichen werden sollen. Ruf KEIN Werkzeug und schreib nichts dazu." } };
    }
    if (this.lauf.anzahlMehrOffen) {
      this.lauf.anzahlMehrOffen = false;
      this.lauf.vorgehenFuer = null;   // siehe unten: sonst erzwingt niemand die naechste Suche
      const optionen = [4, 5, 6].filter((n) => n <= max);
      if (!optionen.length) return nurMax("mehr");
      const chips = [...optionen.map((n) => `${n} vergleichen`), ...(regionGeht && max < 6 ? [REGION] : [])];
      const zahlen = optionen.length > 1 ? `${optionen.slice(0, -1).join(", ")} oder ${optionen[optionen.length - 1]}` : `${optionen[0]}`;
      const satz = max >= 6 ? `Gern. Wie viele möchtest du vergleichen - ${zahlen}?`
        : `Gern. Preislich passen bis zu ${max} zusammen. ${optionen.length > 1 ? `Wie viele möchtest du vergleichen - ${zahlen}` : `Soll ich ${zahlen} zeigen`}${regionGeht ? ", oder soll ich eine weitere Region dazunehmen" : ""}?`;
      this.sagen(satz);
      this.gespraechPush({ role: "assistant", content: satz });
      this.lauf.chipWirkung = { ...Object.fromEntries(optionen.map((n, i) => [chips[i], { anzahlVorschlaege: n }])),
        ...(chips.includes(REGION) ? { [REGION]: regionWirkung() } : {}) };
      this.lauf.chipThema = null;
      this.lauf.chips = chips;
      this.lauf.anzahlZahlOffen = true;
      AgentPanel.setSuggestions(this.lauf.chips);
      this.lauf.kernWartet = true;
      this.notieren("anzahl_nachgefragt", {});
      this.sichern();
      return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf die Anzahl",
        hinweis: "Der Chat hat gefragt, wie viele Haeuser verglichen werden sollen. Ruf KEIN Werkzeug und schreib nichts dazu." } };
    }
    if (this.lauf.anzahlBestaetigt || this.lauf.profil?.anzahlVorschlaege) return null;
    this.lauf.anzahlBestPruefen = false;
    /* Den Suchstempel loeschen, sonst steht der Halt in einer Sackgasse.
       ----------------------------------------------------------------
       Gemessen im Lauf vom 18.11.2026, 22:15: Die Frage kam richtig, vor
       dem Rundgang. Nach "Ja, such sie raus" rief das Modell nur
       `stand_merken` und zaehlte dann drei Hotels mit erfundenen Preisen
       auf (190/210/180, vom Waechter als `zahl_ungedeckt` gemeldet) -
       kein Rundgang, keine Karten.

       Ursache: `vorgehenFuer` wird gesetzt, bevor der Halt greift. Der
       Stempel sagt "fuer diesen Stand ist schon gesucht worden", und
       `Werkzeugkasten.zwang` erzwingt deshalb im naechsten Zug keine
       Suche mehr. Der Halt hatte den einen Zug verbraucht, der zum
       Rundgang gefuehrt haette.

       Dieselbe Familie wie die Chips, die Zaehler und `schritteVon`:
       mitgefuehrter Zustand, der spaeter benutzt wird, ohne zu pruefen,
       ob er noch gilt. Hier gilt er nicht - gesucht wurde fuer diesen
       Stand noch nicht zu Ende. `engstelleVorRundgang` braucht das nicht:
       Ihre Chips aendern das Profil, damit den Schluessel, und der Zwang
       greift von selbst. */
    this.lauf.vorgehenFuer = null;
    /* Die Zahl kommt vom Aufrufer, nicht als feste 3.
       ----------------------------------------------------------------
       Gemessen im Lauf vom 18.11.2026, 22:40: Die Frage sagte "3 Hotels",
       und der Agent legte danach 2 vor - das Vergleichsset war auf zwei
       Haeuser eingeschnuert, weil nur die preislich beieinander lagen.
       Die Frage hat also etwas versprochen, was der Kern gleich danach
       gebrochen hat. Der Fahrplan kennt an der Stelle die wirkliche
       Zahl (`engere.length`) und gibt sie mit. */
    const n = Math.max(1, Number(wieViele) || 3);
    const art = Werkzeugkasten.artZahl(n, this.lauf.profil || p || {});
    const ja = "Ja, such sie raus";
    // Passen schon alle moeglichen zusammen, fuehrt "mehr" nur ueber eine Region
    const voll = !!this.lauf.vergleichbarMax && n >= max && n < 6;
    const mehr = voll ? (regionGeht ? REGION : null) : "Lieber mehr vergleichen";
    // Schon gefragt, aber nicht beantwortet: kurz noch einmal, die Aenderung selbst ist uebernommen
    const vorher = this.lauf.anzahlGefragt;
    this.lauf.anzahlGefragt = n;
    const satz = vorher
      ? (vorher === n ? `Bleibt es bei ${art}?` : `Jetzt passen ${art} gut zusammen. Soll ich dir die zusammenstellen?`)
      : voll
      ? `Ich habe jetzt alles beisammen. Preislich passen ${art} gut zusammen, die stelle ich dir zusammen - `
        + `passt das${mehr ? ", oder soll ich eine weitere Region dazunehmen" : ""}?`
      : `Ich habe jetzt alles beisammen. Für die Entscheidung stelle ich dir ${art} zusammen - `
        + `passt das, oder möchtest du mehr vergleichen?`;
    this.sagen(satz);
    this.gespraechPush({ role: "assistant", content: satz });
    this.lauf.chipWirkung = { [ja]: {}, ...(mehr ? { [mehr]: mehr === REGION ? regionWirkung() : {} } : {}) };
    this.lauf.chipThema = null;
    this.lauf.chips = mehr ? [ja, mehr] : [ja];
    this.lauf.anzahlFrageOffen = true;   // gelesen am Anfang des naechsten Zugs (zug)
    AgentPanel.setSuggestions(this.lauf.chips);
    this.lauf.kernWartet = true;
    this.notieren("anzahl_bestaetigung", { anzahl: n, erneut: !!vorher });
    this.sichern();
    return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf Bestaetigung",
      hinweis: `Der Chat hat gefragt, ob ${n} Haeuser passen. Ruf KEIN Werkzeug und schreib nichts dazu - `
        + "die Frage steht schon im Chat." } };
  },

  budgetVorVorlage(kandidaten, p) {
    const budget = p.budgetGesamt;
    if (!budget || !p.naechte || !kandidaten.length) return null;
    const preise = kandidaten.map((k) => ({ k, gesamt: this.kartenGesamt(k.item || getItemById(k.id), p) }))
      .filter((x) => Number.isFinite(x.gesamt));
    if (!preise.length) return null;
    const ueber = preise.filter((x) => x.gesamt > budget);
    if (!ueber.length) return null;
    const euro = (x) => Politik.euro(Math.round(x));
    const name = (x) => (x.k.item || getItemById(x.k.id))?.name || x.k.id;
    if (ueber.length === preise.length && this.lauf.budgetBestaetigt !== budget) {
      const billig = Math.min(...preise.map((x) => x.gesamt));
      const satz = `Bevor ich dir die Vorschläge zeige: Keine der passenden ${Werkzeugkasten.artWort(p, true)} liegt in deinem Budget von ${euro(budget)}. `
        + `Das günstigste kostet ${euro(billig)} für ${p.naechte} Nächte${p.flug ? " (ohne Flug)" : ""}. `
        + "Soll ich sie dir trotzdem zeigen, oder ändern wir etwas am Budget oder an den Vorgaben?";
      this.sagen(satz);
      this.gespraechPush({ role: "assistant", content: satz });
      this.lauf.budgetHalt = { ids: kandidaten.map((k) => k.id), budget };
      this.lauf.chips = ["Trotzdem zeigen", "Budget erhöhen", "Vorgaben ändern"];
      AgentPanel.setSuggestions(this.lauf.chips);
      this.lauf.kernWartet = true;
      this.notieren("budget_halt", { budget, guenstigstes: Math.round(billig), ids: this.lauf.budgetHalt.ids });
      this.sichern();
      return { ergebnis: { nichtVorgelegt: true, grund: "alle ueber dem Budget",
        hinweis: "Der Chat hat die Person gefragt, ob sie die Haeuser trotzdem sehen will. Schreib nichts dazu." } };
    }
    if (ueber.length < preise.length) {
      const namen = ueber.map(name);
      this.sagen(`${namen.length === 1 ? namen[0] + " liegt" : namen.slice(0, -1).join(", ") + " und " + namen.at(-1) + " liegen"} über deinem Budget von ${euro(budget)}.`);
      this.notieren("budget_teilweise", { budget, ueber: ueber.map((x) => x.k.id) });
    }
    return null;
  },

  /* Die Ankunftszeit am Haus, wenn die Person sie in der Kasse sagt.
     ------------------------------------------------------------------
     Ohne gewaehlten Flug wird sie gefragt (formulardaten). Gelesen wird
     sie vom Kern, nicht vom Modell - sonst haengt es wieder daran, ob das
     Modell ein Feld fuellt, und die Frage kaeme ein zweites Mal. Nur auf
     der Kasse und nur mit einer Uhrzeit ("15 Uhr", "gegen 15:30", "nach
     22 Uhr"); auf die naechste volle Stunde der Auswahl gerundet. */
  // Gegenprobe des Kerns: Uhrzeit im Satz, auf die Auswahl der Kasse gerundet
  ankunftKernLesen(t) {
    const satz = String(t).toLowerCase();
    if (/nach\s*22/.test(satz)) return { wert: "nach 22:00", uhr: "nach 22 Uhr" };
    const m = satz.match(/\b([01]?\d|2[0-3])(?::([0-5]\d))?\s*(uhr|h)\b/) || satz.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (!m) return null;
    let stunde = parseInt(m[1], 10) + (parseInt(m[2] || "0", 10) > 0 ? 1 : 0);
    stunde = Math.max(12, stunde);
    return { wert: stunde >= 23 ? "nach 22:00" : `${String(stunde).padStart(2, "0")}:00`, uhr: `${m[1]}${m[2] ? `:${m[2]}` : ""} Uhr` };
  },
  async ankunftLesen(t, opts = {}) {
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "checkout") return;
    const p = (this.lauf.profil ||= {});
    const gelesen = this.ankunftKernLesen(t);
    if (!gelesen) return;
    const { wert, uhr } = gelesen;
    /* Seit 08.12.2026 (Stufe 5): "Der Flug geht um 9 Uhr" ist keine Ankunft
       am Haus - das Modell bestaetigt, bevor der Kern die Zeit eintraegt. */
    if (!(await this.kernAbsichtBestaetigt(t, opts, "ankunft", `Die Person sagt, wann sie an der Unterkunft ankommt (gegen ${uhr})`))) return;
    p.ankunft = wert; delete p.ankunftAngenommen;
    this.lauf.ankunftFrage = null;
    this.notieren("ankunft_gesagt", { wert: p.ankunft });
    /* Fehlte genau das im Formular, geht die Buchung weiter (24.12.2026,
       kombi-lauf) - sonst hing es daran, ob das Modell daran denkt. */
    if (this.lauf.formularFehlt === this.lauf.gewaehlt && this.lauf.gewaehlt && !this.lauf.fortsetzenMit) this.lauf.fortsetzenMit = "buchung_vorbereiten";
    this.lauf.formularFehlt = null;
  },

  /* Keine Frage ein drittes Mal, wenn sich nichts geaendert hat (Tom,
     24.12.2026). Gilt fuer jeden Satz des Agenten, egal ob Kern oder Modell
     ihn schreibt: Im Lauf von Tom wechselten sich drei Fragen beim Buchen
     endlos ab, und jede einzelne Bremse sah nur ihre eigene Stelle.
     "Nichts geaendert" heisst: gleicher Stand, gleiche Seite, gleiches Haus.
     Dann nennt er das Hindernis und die Auswege; die Knoepfe bleiben.
     Offene Angebote ("Welches genauer ansehen?") halten nichts auf. */
  FRAGE_ANGEBOT: /genauer ansehen|vormerken|noch etwas|sonst noch|weiterhelfen|mehr (wissen|erfahren)/i,
  schleifenbremse(text) {
    try {
      const m = String(text).match(/(?:^|(?<=[.!?:]\s))[^.!?]*\?(?=[^?]*$)/);
      const frage = m ? m[0].trim() : "";
      if (frage.length < 12 || this.FRAGE_ANGEBOT.test(frage)) return text;
      const l = this.lauf, key = frage.toLowerCase().replace(/\s+/g, " ");
      const kasse = typeof Kasse !== "undefined" ? Kasse.stand?.() : null;
      const roh = JSON.stringify([l.profil || {}, l.gewaehlt || null, l.letzteVorlage || [], l.seite || null, kasse?.schritt ?? null, kasse?.gesamt ?? null]);
      let stand = 0; for (let i = 0; i < roh.length; i++) stand = (stand * 31 + roh.charCodeAt(i)) | 0;   // nur ein Abdruck, der Verlauf bleibt klein
      const z = (l.fragenZaehler ||= {});
      z[key] = z[key]?.stand === stand ? { mal: z[key].mal + 1, stand } : { mal: 1, stand };
      if (z[key].mal < 3) return text;
      this.notieren("frage_schleife", { frage: frage.slice(0, 120), mal: z[key].mal });
      const kern = frage.replace(/\?\s*$/, "");
      const selbst = kasse ? "die Buchung selbst auf der Seite zu Ende bringen" : "„Entscheide du“ schreiben oder selbst auf der Seite weitermachen";
      const statt = z[key].mal === 3
        ? `An dieser Stelle komme ich ohne deine Entscheidung nicht weiter. Offen ist: „${kern}“. Du kannst antworten${kasse ? " oder " : ", "}${selbst}.`
        : `Ich warte mit der offenen Entscheidung, bis du so weit bist. Du kannst auch ${selbst}.`;
      return String(text).replace(m[0], statt).trim();
    } catch { return text; }
  },

  // Ein Satz des Kerns, der auch im Verlauf fuer das Modell steht
  sagenUndMerken(satz) {
    this.sagen(satz);
    this.gespraechPush({ role: "assistant", content: satz });
    this.sichern();
  },

  // Eine Nachricht, als haette die Person sie geschrieben - fuer Klicks in
  // Fenstern (Flugwahl). Fehlte bis zum 03.10.2026: Fluege.waehlen rief
  // nachricht() auf, und es gab sie nicht. Die Wahl kam nie im Gespraech an.
  nachricht(text) {
    return this.eingabe(text);
  },

  /* Antworten auf Fragen des Kerns mit festen Moeglichkeiten (08.12.2026).
     ------------------------------------------------------------------
     Umbau "Modell zuerst", Stufe 4. Ben: Das Modell ist die grundlegende
     Instanz fuer das Verstehen, der Kern nie die alleinige. Bis hierhin
     las der Kern die Antworten auf seine eigenen Fragen (Anhalten,
     Budget-Halt, Preisbezug, welches Haus, beide Flughaefen) allein mit
     Wortmustern, bevor das Modell die Nachricht ueberhaupt sah.
     Jetzt: Ein eigener Knopf gilt sofort (Knoepfe bleiben beim Kern).
     Alles andere liest das Modell in einer kurzen zweiten Lesung
     (Absicherung.auswahlLesen); der Kern liest gegen, und
     Werkzeugkasten.wahlEntscheiden entscheidet nach der Regel von
     zusageLesen. Hoechstens eine Rueckfrage je Frage.
     optionen: [{ key, label (fuers Modell), sinn (fuer die Rueckfrage),
     chip (Knopftext oder null) }]. Ergebnis: { wahl } | { gefragt } | null. */
  async auswahlKlaeren(t, opts, art, optionen, kernSagt) {
    const l = this.lauf, roh = String(t || "").trim(), klein = roh.toLowerCase();
    const offen = l.auswahlOffen?.art === art ? l.auswahlOffen : null;
    const knopf = optionen.find((o) => o.chip && o.chip.trim().toLowerCase() === klein);
    if (knopf) { l.auswahlOffen = null; return { wahl: knopf.key }; }
    if (offen && Object.hasOwn(offen.chips, klein)) { l.auswahlOffen = null; const k = offen.chips[klein]; return k ? { wahl: k } : null; }
    // "Ja" auf "Habe ich dich richtig verstanden: ...?" meint die Vermutung
    if (offen?.vermutung && !kernSagt && Werkzeugkasten.ZUSAGE_JA.test(roh)) kernSagt = offen.vermutung;
    // Die Nachricht steht sofort im Chat, auch waehrend das Modell liest
    if (!opts.gezeigt) { this.sagen(t, "user"); opts.gezeigt = true; }
    const zweit = typeof Absicherung !== "undefined" && Absicherung.auswahlLesen ? await Absicherung.auswahlLesen(this, roh, optionen, kernSagt) : null;
    const r = Werkzeugkasten.wahlEntscheiden(this, art, zweit, kernSagt, roh);
    l.auswahlOffen = null;
    if (r?.fragen) { this.auswahlNachfragen(t, art, r.fragen, optionen, opts); return { gefragt: true }; }
    return r;
  },
  auswahlNachfragen(t, art, keys, optionen, opts = {}) {
    const l = this.lauf;
    const o = (k) => optionen.find((x) => x.key === k) || { sinn: k, chip: null };
    if (!opts.gepusht) this.gespraechPush({ role: "user", content: t });
    const satz = keys.length > 1
      ? `Habe ich dich richtig verstanden: ${o(keys[0]).sinn}, oder ${o(keys[1]).sinn}?`
      : `Habe ich dich richtig verstanden: ${o(keys[0]).sinn}?`;
    // Ohne eigenen Knopf: "Ja, genau" fuer die Vermutung, sonst ihr Sinn als Knopf
    const gross = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    const chipFuer = (k) => o(k).chip || (keys.length === 1 ? "Ja, genau" : gross(String(o(k).sinn)));
    const chips = (keys.length > 1 ? keys.map(chipFuer) : [chipFuer(keys[0]), ...optionen.filter((x) => x.key !== keys[0]).map((x) => x.chip)]).filter(Boolean);
    if (chips.length < 2) chips.push("Nein, etwas anderes");
    const zuordnung = { "nein, etwas anderes": null };
    for (const x of optionen) if (x.chip) zuordnung[x.chip.trim().toLowerCase()] = x.key;
    for (const k of keys) zuordnung[chipFuer(k).trim().toLowerCase()] = k;
    l.auswahlOffen = { art, vermutung: keys.length === 1 ? keys[0] : null, chips: zuordnung };
    this.sagenUndMerken(satz);
    l.chips = chips;
    l.chipWirkung = null; l.chipThema = null;
    AgentPanel.setSuggestions(chips);
    this.notieren("auswahl_rueckfrage", { art, keys });
    this.sichern();
  },
  /* Getippte Antworten auf eine Knopffrage des Fahrplans (09.12.2026).
     ------------------------------------------------------------------
     Bens vierter Durchlauf: Auf "Sollen wir uns auf Hotels festlegen ...
     oder erst mal bei beidem bleiben und das spaeter klaeren?" schrieb er
     "lass uns das spaeter entscheiden" - und bekam die Verpflegungsfrage
     trotzdem. Auf die Bewertungsfrage schrieb er "alles unter vier halbe
     waere skandal" und bekam "nicht sicher verstanden". Beide Male galt
     die Wirkung eines Knopfs nur bei wortgleicher Eingabe; alles andere
     ging ans Modell, das fuer "bei beidem bleiben" kein Feld hat, oder an
     ein Wortmuster des Kerns, das "vier halbe" nicht kennt.
     Jetzt liest das Modell in einer kurzen zweiten Lesung, welcher Knopf
     gemeint ist (die Knoepfe sind die Moeglichkeiten). Waehlt es einen,
     wirkt er genau wie ein Klick (chipAntwortLesen). Sonst - "keine" oder
     keine Lesung - geht die Nachricht den normalen Weg ans Modell. Der
     Kern entscheidet hier nichts selbst und fragt auch nicht nach. */
  async knopfFrageLesen(t, opts = {}) {
    const l = this.lauf;
    l.chipGewaehlt = null;
    const w = l.chipWirkung;
    if (!w || !l.chipModell || Object.keys(w).join("|") !== l.chipModell) return false;
    const chips = Object.keys(w);
    const klein = String(t || "").trim().toLowerCase();
    if (!klein || chips.some((c) => c.trim().toLowerCase() === klein)) return false;
    const optionen = chips.map((c) => ({ key: c, label: c, sinn: c, chip: c }));
    const r = await this.auswahlKlaeren(t, opts, "knopf", optionen, null);
    if (r?.wahl && Object.hasOwn(w, r.wahl)) {
      l.chipGewaehlt = r.wahl;
      this.notieren("knopf_vom_modell", { thema: l.chipThema || null, knopf: r.wahl, text: String(t).slice(0, 60) });
    }
    return false;
  },
  /* Eine Absicht, die der Kern erkannt hat, bestaetigt das Modell, bevor
     der Kern handelt (08.12.2026, Stufe 5): "Versicherung raus", "frueher
     fliegen", "buch mir das". Sagt das Modell nicht ja (oder faellt die
     Lesung aus), geht die Nachricht den normalen Weg ans Modell - es hat
     fuer all das eigene Werkzeuge. Der Kern handelt nie allein. */
  /* Der Kern antwortet nie, bevor das Modell die Nachricht gelesen hat
     (Tom, 26.12.2026). Einzige Ausnahme: ein angebotener Knopf, der ist
     eindeutig. Ausloeser: "7 Naechte, Bewertung ab 4,0" fragte ohne Modell
     nach 4 oder 5 Naechten. */
  istAngebotenerKnopf(t) {
    const k = String(t || "").trim().toLowerCase();
    return [...(this.lauf.chips || []), ...Object.keys(this.lauf.chipWirkung || {})].some((c) => String(c?.text ?? c).trim().toLowerCase() === k);
  },
  async modellSiehtEsAuch(t, opts, art, label) {
    return this.istAngebotenerKnopf(t) || await this.kernAbsichtBestaetigt(t, opts, art, label);
  },
  async kernAbsichtBestaetigt(t, opts, art, label) {
    if (!opts.gezeigt) { this.sagen(t, "user"); opts.gezeigt = true; }
    const zweit = typeof Absicherung !== "undefined" && Absicherung.auswahlLesen
      ? await Absicherung.auswahlLesen(this, t, [{ key: "ja", label }], "ja") : null;
    const ok = zweit === "ja";
    this.notieren("absicht_gelesen", { art, absicht: label, modell: zweit, ergebnis: ok ? "kern_handelt" : "modell_weg" });
    return ok;
  },

  /* Antworten auf Fragen, die der Kern selbst gestellt hat.
     ------------------------------------------------------------------
     Wer fragt, muss die Antwort lesen koennen - dieselbe Regel wie bei
     den Eckdaten. Nach der Antwort ruft der naechste Zug genau das
     Werkzeug, das wartet (fortsetzenMit), statt zu hoffen, dass das
     Modell sich erinnert. */
  // Gegenprobe des Kerns: welcher Zimmername im Satz steht
  zimmerKernLesen(t, namen = []) {
    const satz = String(t).toLowerCase();
    return namen.find((n) => satz.includes(String(n).toLowerCase()))
      || namen.find((n) => String(n).toLowerCase().split(/\s+/).some((w) => w.length >= 5 && satz.includes(w))) || null;
  },
  async zimmerAntwort(t, opts = {}) {
    const f = this.lauf.zimmerFrage;
    if (!f) return false;
    const kernTreffer = this.zimmerKernLesen(t, f.namen);
    this.lauf.zimmerFrage = null;
    // Seit 08.12.2026 (Stufe 5): Ausser beim Knopf liest das Modell, welches Zimmer gemeint ist
    const r = await this.auswahlKlaeren(t, opts, "zimmer",
      (f.namen || []).map((n) => ({ key: n, label: n, sinn: `das Zimmer „${n}“`, chip: n })), kernTreffer || null);
    if (r?.gefragt) { this.lauf.zimmerFrage = f; return true; }
    const treffer = r?.wahl || null;
    if (!treffer) { this.notieren("zimmer_antwort_unklar", { text: String(t).slice(0, 60) }); return false; }
    (this.lauf.profil ||= {}).zimmerTyp = treffer;
    this.lauf.profil.zimmerFuer = f.id;
    this.lauf.zimmerGefragt = true;
    this.lauf.fortsetzenMit = "buchung_vorbereiten";
    this.notieren("zimmer_gewaehlt", { id: f.id, zimmer: treffer });
    return false;
  },

  ABSCHLUSS_OPTIONEN() {
    return [
      { key: "pruefen", label: "Der Assistent soll die Angaben pruefen und die Buchung dann abschliessen", sinn: "ich soll die Angaben für dich prüfen und dann abschließen", chip: Werkzeugkasten.ABSCHLUSS_CHIPS[0] },
      { key: "selbst", label: "Die Person prueft selbst und schliesst selbst ab", sinn: "du prüfst selbst", chip: Werkzeugkasten.ABSCHLUSS_CHIPS[1] }];
  },
  // Gegenprobe des Kerns zur Abschlussfrage
  abschlussKernLesen(t) {
    const satz = String(t).toLowerCase().trim();
    if (/selbst|ich pr(ü|ue)f|schau(e)? (ich|selbst)|mach(e)? ich/.test(satz) && !satz.includes("?")) return "selbst";
    return Werkzeugkasten.abschlussJa(satz) ? "pruefen" : null;
  },
  async abschlussAntwort(t, opts = {}) {
    const offen = this.lauf.abschlussFrage;
    if (!offen) return false;
    const satz = String(t).toLowerCase().trim();
    this.lauf.abschlussFrage = null;
    /* Seit 08.12.2026 (Stufe 5): Die Wortmuster sind die Gegenprobe, das
       Modell liest. Ein Ja zum Pruefen gilt nur als reines Ja (abschlussJa):
       "ja, aber lieber das andere Hotel" ist keins. */
    const r = await this.auswahlKlaeren(t, opts, "abschluss", this.ABSCHLUSS_OPTIONEN(), this.abschlussKernLesen(satz));
    if (r?.gefragt) { this.lauf.abschlussFrage = offen; return true; }
    if (r?.wahl === "pruefen") {
      this.lauf.fortsetzenMit = "buchung_abschliessen";
      this.notieren("abschluss_ja", {});
      return false;
    }
    // "Ich pruefe selbst" (06.12.2026): Die Person schliesst selbst ab
    if (r?.wahl === "selbst") {
      this.notieren("abschluss_selbst", {});
      this.sagenUndMerken("Alles klar. Wenn alles passt, klick unten auf „Buchung abschließen“.");
      this.lauf.kernWartet = true;
    }
    return false;
  },

  /* "Soll ich die Buchung abschliessen?" (Ben, 08.12.2026) - vor dem Weiter
     zur Pruefung. Ja: weiter zur Pruefseite (buchung_vorbereiten klickt
     durch); "Noch nicht" (Knopf): kurz bestaetigen und warten; getippt:
     das Modell antwortet. */
  async kasseZusageAntwort(t, opts = {}) {
    const id = this.lauf.kasseZusageOffen;
    this.lauf.kasseZusageOffen = null;
    const roh = String(t || "").trim();
    const kernSagt = Werkzeugkasten.ZUSAGE_NEIN.test(roh) || /noch nicht|warte|sp(ä|ae)ter/i.test(roh) ? "nein"
      : Werkzeugkasten.ZUSAGE_JA.test(roh) || Werkzeugkasten.abschlussJa(roh) ? "ja" : null;
    const optionen = [
      { key: "ja", label: "Ja, die Buchung abschliessen", sinn: "ich soll die Buchung abschließen", chip: Werkzeugkasten.KASSE_ZUSAGE_CHIPS[0] },
      { key: "nein", label: "Noch nicht abschliessen", sinn: "ich soll noch nicht abschließen", chip: Werkzeugkasten.KASSE_ZUSAGE_CHIPS[1] }];
    const r = await this.auswahlKlaeren(t, opts, "kasse_zusage", optionen, kernSagt);
    if (r?.gefragt) { this.lauf.kasseZusageOffen = id; return true; }
    if (r?.wahl === "ja") {
      this.lauf.kasseZugesagt = id;
      // Nach einer Selbstkorrektur steht die Buchung schon auf der Pruefseite (24.12.2026)
      this.lauf.fortsetzenMit = this.lauf.korrekturZusage === id ? "buchung_abschliessen" : "buchung_vorbereiten";
      this.lauf.korrekturZusage = null;
      this.notieren("kasse_zusage", { id, ja: true });
      return false;
    }
    const knopf = optionen.some((o) => o.chip.toLowerCase() === roh.toLowerCase());
    if (r?.wahl === "nein" && knopf) {
      this.notieren("kasse_zusage", { id, ja: false });
      if (!opts.gezeigt) this.sagen(t, "user");
      this.gespraechPush({ role: "user", content: t });
      this.sagenUndMerken("Alles klar. Sag einfach Bescheid, wenn ich abschließen soll oder du noch etwas ändern möchtest.");
      this.lauf.chips = []; AgentPanel.setSuggestions([]);
      this.sichern();
      return true;
    }
    return false;
  },

  // Die zwei Auswege, wenn sich in der Kasse etwas nicht einstellen laesst (24.12.2026)
  /* Antwort auf "Wann ungefaehr ist die Ankunft?" (24.12.2026). Eine blosse
     Uhrzeit gilt sofort, alles andere liest das Modell. Bis zur Antwort
     bleibt die Frage offen; Gegenfragen gehen den normalen Weg. */
  async ankunftAntwort(t, opts = {}) {
    const l = this.lauf, id = l.ankunftFrage;
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "checkout" || l.gewaehlt !== id) { l.ankunftFrage = null; return false; }
    const roh = String(t || "").trim();
    const zahl = roh.match(/^(?:so |circa |ca\.? |etwa |ungef(?:ä|ae)hr |gegen |um |ab )*(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr|h)?[.!]?$/i);
    const uhr = zahl && Number(zahl[1]) <= 23 ? this.ankunftKernLesen(`${zahl[1]}${zahl[2] ? `:${zahl[2]}` : ""} uhr`)?.wert : null;
    let wahl = uhr;
    if (!wahl) {
      if (this.ankunftKernLesen(roh)) return false;   // Uhrzeit im Satz: ankunftLesen laesst das Modell bestaetigen
      const r = await this.auswahlKlaeren(t, opts, "ankunft_zeit", Werkzeugkasten.ANKUNFT_WAHL, null);
      if (r?.gefragt) return true;
      wahl = r?.wahl || null;
    }
    if (!wahl) return false;
    l.ankunftFrage = null; l.formularFehlt = null;
    if (!opts.gezeigt) { this.sagen(t, "user"); opts.gezeigt = true; }
    if (wahl === "offen") Werkzeugkasten.ankunftOffen(this);
    else { const p = (l.profil ||= {}); p.ankunft = wahl; delete p.ankunftAngenommen; this.notieren("ankunft_gesagt", { wert: wahl }); }
    l.fortsetzenMit = "buchung_vorbereiten";
    return false;
  },

  async korrekturAntwort(t, opts = {}) {
    const f = this.lauf.korrekturFrage;
    this.lauf.korrekturFrage = null;
    const optionen = [
      { key: "so", label: `Trotzdem buchen: ${f.chips[0]}`, sinn: "ich soll so buchen, wie es jetzt eingestellt ist", chip: f.chips[0] },
      { key: "anders", label: `Nicht buchen, sondern: ${f.chips[1]}`, sinn: "ich soll etwas anderes suchen", chip: f.chips[1] }];
    const r = await this.auswahlKlaeren(t, opts, "korrektur", optionen, null);
    if (r?.gefragt) { this.lauf.korrekturFrage = f; return true; }
    if (r?.wahl) this.notieren("korrektur_antwort", { id: f.id, wahl: r.wahl });
    if (r?.wahl === "so") {
      this.lauf.korrekturAkzeptiert = { id: f.id, punkte: f.punkte };
      this.lauf.fortsetzenMit = "buchung_abschliessen";
    } else if (r?.wahl === "anders") {
      if (f.punkte.includes("Verpflegung")) Object.assign(this.lauf.profil ||= {}, { typ: "hotel", artGenannt: true, artEgal: false });
      this.lauf.neuSuchen = true;
      this.lauf.fortsetzenMit = "suchen";
    }
    return false;
  },

  /* Die aufgeschobene Verpflegung beim Buchen (09.12.2026). Knopf gilt
     sofort, getippt liest das Modell (auswahlKlaeren). Danach stellt
     buchung_vorbereiten sie sichtbar ueber die Hausseite ein. */
  async verpflegungNachfrageAntwort(t, opts = {}) {
    const f = this.lauf.verpflegungNachfrage;
    this.lauf.verpflegungNachfrage = null;
    if (!f) return false;
    const B = typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS : {};
    const optionen = f.boards.map((k) => ({ key: k, label: B[k] || k, sinn: B[k] || k, chip: B[k] || k }));
    const r = await this.auswahlKlaeren(t, opts, "verpflegung_nachfrage", optionen, null);
    if (r?.gefragt) { this.lauf.verpflegungNachfrage = f; return true; }
    if (r?.wahl) {
      const p = (this.lauf.profil ||= {});
      p.verpflegung = r.wahl;
      p.verpflegungEgal = false;
      (p.vonPerson ||= {}).verpflegung = true;
      this.notieren("verpflegung_nachfrage_antwort", { wahl: r.wahl });
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
    }
    return false;
  },

  /* "Soll es ohne Flug bleiben?" (Ben, 08.12.2026) - einmal auf der
     Buchungsseite, wenn vorher "ohne Flug" gesagt wurde. */
  async flugNachfrageAntwort(t, opts = {}) {
    const id = this.lauf.flugNachfrage;
    this.lauf.flugNachfrage = null;
    const satz = String(t || "").toLowerCase();
    const kernSagt = /\b(ohne|kein\w*|nein|bleib\w*)\b/.test(satz) && !/\bdoch\b/.test(satz) ? "ohne"
      : /\bdoch\b|mit flug|flug dazu|flug (bitte|gern)/.test(satz) ? "mit" : null;
    const optionen = [
      { key: "ohne", label: "Es soll ohne Flug bleiben", sinn: "es soll ohne Flug bleiben", chip: Werkzeugkasten.FLUG_NACHFRAGE_CHIPS[0] },
      { key: "mit", label: "Doch einen Flug dazu heraussuchen", sinn: "ich soll doch einen Flug dazu heraussuchen", chip: Werkzeugkasten.FLUG_NACHFRAGE_CHIPS[1] }];
    const r = await this.auswahlKlaeren(t, opts, "flug_nachfrage", optionen, kernSagt);
    if (r?.gefragt) { this.lauf.flugNachfrage = id; return true; }
    const p = (this.lauf.profil ||= {});
    if (r?.wahl === "ohne") {
      this.notieren("flug_nachfrage_antwort", { mit: false });
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      return false;
    }
    if (r?.wahl === "mit") {
      p.flug = true;
      (p.vonPerson ||= {}).flug = true;
      this.notieren("flug_nachfrage_antwort", { mit: true, flugAb: p.flugAb || null });
      /* Den Flug schaltet buchung_vorbereiten sichtbar am Haken der Kasse
         ein (09.12.2026), nicht still ueber Flug.set. */
      if (p.flugAb) this.lauf.fortsetzenMit = "buchung_vorbereiten";
      // Ohne Flughafen fragt der Fahrplan danach (das Modell); steht er, geht es mit der Buchung weiter (Werkzeugkasten.zwang)
      else this.lauf.flugNachfrageMit = id;
      return false;
    }
    return false;
  },

  /* Andere Tageszeit oder anderer Flughafen (04.10.2026). Antwort auf
     die Frage beim Flugfenster; der Kern stellt um und laesst
     buchung_vorbereiten das Fenster neu oeffnen. */
  async flugWunsch(t, opts = {}) {
    if (!this.lauf.flugWartet || (this.lauf.profil || {}).flugId) return false;
    // Erst die offene Flugfrage (22.11.2026): Ein "egal" gilt dann ihr
    if (this.lauf.flugFrageOffen) return false;
    const p = this.lauf.profil;
    const satz = String(t).toLowerCase();
    const ORDNUNG = ["frueh", "mittag", "abend"];
    const auswahl = typeof Werkzeugkasten !== "undefined" ? Werkzeugkasten.flugAuswahl(getItemById(this.lauf.flugWartet), p) : [];
    const info = auswahl.info || {};
    let zeit = null, ort = null;
    if (/fr(ü|ue)her|morgens|vormittag/.test(satz)) zeit = /morgens|vormittag/.test(satz) ? "frueh" : ORDNUNG[Math.max(0, ORDNUNG.indexOf(info.zeit) - 1)];
    else if (/sp(ä|ae)ter|abends|nachmittag/.test(satz)) zeit = /abends/.test(satz) ? "abend" : ORDNUNG[Math.min(2, ORDNUNG.indexOf(info.zeit) + 1)];
    else if (/mittags|mittag\b/.test(satz)) zeit = "mittag";
    /* Ohne Flugempfehlung liest den Flugwunsch das Modell (28.12.2026): Der Kern
       verstand "teuerste" und "agends" nicht, handelte trotzdem und nahm dem Modell
       den Zug weg. Der Weg ist jetzt stand_merken -> flugWunschInKasse. */
    if (STELLSCHRAUBEN.flugEmpfehlung === false && !/^\s*passt( so)?\W*$/.test(satz)) return false;
    const orte = (info.andereOrte || []);
    for (const c of orte) {
      const name = (Flug.flughaefen?.().find((h) => h.code === c)?.name || c).toLowerCase();
      if (satz.includes(name.toLowerCase()) || satz.includes(c.toLowerCase())) ort = c;
    }
    if (/^\s*passt( so)?\b/.test(satz)) {
      // Seit 08.12.2026 (Stufe 5): erst bestaetigt das Modell
      if (!(await this.kernAbsichtBestaetigt(t, opts, "flug_passt", "Die angezeigten Fluege passen so, die Person waehlt selbst einen aus"))) return false;
      if (!opts.gezeigt) this.sagen(t, "user");
      this.gespraechPush({ role: "user", content: t });
      this.sagenUndMerken("Dann wähl im Fenster einfach eine Verbindung aus.");
      this.lauf.chips = []; AgentPanel.setSuggestions([]);
      return true;
    }
    /* Mehr Empfehlungen, nur direkt oder auch mit Umstieg (22.11.2026) -
       dieselben Wuensche, die die Filterspalte kennt. */
    const mehr = /mehr (fl(ü|ue)ge|verbindungen|zeigen|vergleichen)|weitere fl(ü|ue)ge/.test(satz) && !satz.includes("?");
    let stopps = null;
    if (/ohne umstieg|nur direkt|direktfl(ü|ue)ge?\b|nonstop/.test(satz)) stopps = "direkt";
    else if (/(auch )?mit umstieg|umstieg (ist )?(ok|okay|egal)/.test(satz)) stopps = "egal";
    if (stopps === p.flugStopps) stopps = null;
    // Klasse und Koffer aendern nur den Preis - trotzdem neu vorlegen, damit Karten und Kasse stimmen
    const klasseNeu = /business|premium|economy/.test(satz) ? this.flugFrageDeuten("klasse", satz)?.flugKlasse : null;
    const klasse = klasseNeu && klasseNeu !== p.flugKlasse ? klasseNeu : null;
    const kofferDeutung = /koffer|handgep(ä|ae)ck/.test(satz) ? this.flugFrageDeuten("koffer", satz) : null;
    const koffer = kofferDeutung && kofferDeutung.flugKoffer !== !!p.flugKoffer ? kofferDeutung.flugKoffer : null;
    if (!zeit && !ort && !mehr && !stopps && !klasse && koffer === null) return false;
    if (zeit && zeit === info.zeit && !ort && !mehr && !stopps && !klasse && koffer === null) return false;
    /* Seit 08.12.2026 (Stufe 5): Was der Kern hier liest, bestaetigt erst das
       Modell. Sonst geht die Nachricht ans Modell; es meldet Zeit, Koffer
       und Stopps mit buchung_vorbereiten (geprueft in kasseFlug). */
    {
      const ZEIT = { frueh: "morgens fliegen", mittag: "mittags fliegen", abend: "abends fliegen" };
      const ortName = ort ? (Flug.flughaefen?.().find((h) => h.code === ort)?.name || ort) : null;
      const wuensche = [zeit ? (ZEIT[zeit] || zeit) : null, ortName ? `ab ${ortName} fliegen` : null, stopps === "direkt" ? "nur Direktfluege" : stopps ? "auch mit Umstieg" : null,
        mehr ? "mehr Verbindungen sehen" : null, klasse ? `in der Klasse ${klasse}` : null, koffer === true ? "mit Koffer" : koffer === false ? "ohne Koffer" : null].filter(Boolean);
      if (!(await this.kernAbsichtBestaetigt(t, opts, "flug_wunsch", `Andere Fluege: ${wuensche.join(", ")}`))) return false;
    }
    if (klasse) p.flugKlasse = klasse;
    if (koffer !== null) p.flugKoffer = koffer;
    if (klasse || koffer !== null) { try { Flug.set({ ...(klasse ? { klasse } : {}), ...(koffer !== null ? { koffer } : {}) }); } catch { /* ohne Flugmodul */ } }
    if (zeit) { p.flugZeit = zeit; delete p.flugZeitEgal; }
    if (ort) p.flugAbWahl = ort;
    if (stopps) p.flugStopps = stopps;
    if (mehr) p.flugAnzahl = 6;
    this.lauf.flugGefragt = false;
    // Die alte Vorauswahl gehoert zur alten Gruppe
    try { Flug.set({ flugId: null }); } catch { /* ohne Flugmodul */ }
    if (typeof Fluege !== "undefined") Fluege.schliessen?.(false, "andere");
    this.notieren("flug_andere", { zeit: zeit || null, ort: ort || null, stopps: stopps || null, mehr: !!mehr, klasse: klasse || null, koffer });
    this.lauf.fortsetzenMit = "buchung_vorbereiten";
    return false;   // normaler Zug: buchung_vorbereiten oeffnet das Fenster neu
  },

  /* Die Antwort auf eine der vier Flugfragen (22.11.2026, siehe
     Werkzeugkasten.kasseFlug). Gelesen vom Kern, nicht vom Modell - eine
     Frage, eine Antwort. Unklar und eine Frage ("was kostet Business?"):
     Das Modell antwortet, die Flugfrage bleibt offen. Unklar ohne Frage:
     einmal neu fragen, beim zweiten Mal gilt der Normalfall (Economy, nur
     Handgepaeck, Tageszeit und Stopps egal), und der Kern sagt es. */
  FLUG_NORMAL: { klasse: ["flugKlasse", "economy"], koffer: ["flugKoffer", false], zeit: ["flugZeitEgal", true], stopps: ["flugStopps", "egal"] },
  flugFrageDeuten(name, roh) {
    const t = String(roh || "").toLowerCase();
    if (name === "klasse") {
      // Tippfehler gehoeren dazu ("busniess", "bussines", 06.12.2026)
      if (/premium|prem\b/.test(t)) return { flugKlasse: "premium" };
      if (/\bb[ui]s+i?n|business|\bbiz\b/.test(t)) return { flugKlasse: "business" };
      if (/economy|eco\b|normal|standard|g(ü|ue)nstig|egal/.test(t)) return { flugKlasse: "economy" };
    }
    if (name === "koffer") {
      if (/ohne koffer|kein(en)? koffer|nur hand|handgep(ä|ae)ck reicht|^\s*nein\b|brauche? (ich )?kein/.test(t)) return { flugKoffer: false };
      if (/koffer|^\s*ja\b|gep(ä|ae)ck dazu/.test(t)) return { flugKoffer: true };
    }
    if (name === "zeit") {
      if (/egal|flexibel|beliebig|ist mir gleich|wie du willst/.test(t)) return { flugZeitEgal: true };
      if (/morgen|fr(ü|ue)h|vormittag/.test(t)) return { flugZeit: "frueh" };
      if (/abend|nachmittag|sp(ä|ae)t/.test(t)) return { flugZeit: "abend" };
      if (/mittag/.test(t)) return { flugZeit: "mittag" };
    }
    if (name === "stopps") {
      if (/ohne umstieg|nur direkt|direktfl|nonstop|^\s*direkt/.test(t)) return { flugStopps: "direkt" };
      if (/umstieg|egal|beides|ist mir gleich|g(ü|ue)nstig/.test(t)) return { flugStopps: "egal" };
    }
    return null;
  },
  /* Die festen Antworten je Flugfrage (Knopftext = Moeglichkeit), seit
     08.12.2026 fuer die Lesung durch das Modell (Stufe 5). */
  FLUG_FRAGE_OPTIONEN: {
    klasse: [["economy", "Economy", { flugKlasse: "economy" }], ["premium", "Premium Economy", { flugKlasse: "premium" }], ["business", "Business", { flugKlasse: "business" }]],
    koffer: [["ohne", "Nur Handgepäck", { flugKoffer: false }], ["mit", "Mit Koffer", { flugKoffer: true }]],
    zeit: [["frueh", "Morgens", { flugZeit: "frueh" }], ["mittag", "Mittags", { flugZeit: "mittag" }], ["abend", "Abends", { flugZeit: "abend" }], ["egal", "Egal", { flugZeitEgal: true }]],
    stopps: [["direkt", "Nur direkt", { flugStopps: "direkt" }], ["egal", "Auch mit Umstieg", { flugStopps: "egal" }]],
  },
  async flugFrageLesen(t, opts = {}) {
    const name = this.lauf.flugFrageOffen;
    if (!name) return false;
    const p = (this.lauf.profil ||= {});
    // "Was kostet denn Business?" ist eine Rueckfrage, keine Antwort
    if (String(t).includes("?") && String(t).trim().split(/\s+/).length > 2) return false;
    /* Nur die reine Antwort liest der Kern selbst (27.11.2026): die
       Knopftexte, "ja"/"nein", ein einzelnes Wort. "Koffer brauchen wir
       nicht" las er als "mit Koffer". Alles andere liefert das Modell
       (flugKoffer, flugStopps, flugKlasse); bleibt es offen, fragt der Kern
       wie bisher noch einmal. */
    const rein = Werkzeugkasten.reinerWert(t) || /^\s*(ja|jo|nein|ne|nee|nö)\s*[.!]?\s*$/i.test(String(t));
    /* Seit 08.12.2026 (Stufe 5): Nur der Knopf gilt sofort. Ein einzelnes
       Wort ("busniess", "ja") liest das Modell, der Kern liest gegen. */
    let werte = null;
    const liste = this.FLUG_FRAGE_OPTIONEN[name] || [];
    if (rein && liste.length) {
      const kernWerte = this.flugFrageDeuten(name, t);
      const kernSagt = kernWerte ? (liste.find(([, , w]) => JSON.stringify(w) === JSON.stringify(kernWerte))?.[0] || null) : null;
      const r = await this.auswahlKlaeren(t, opts, `flug_${name}`, liste.map(([key, chip]) => ({ key, label: chip, sinn: chip, chip })), kernSagt);
      if (r?.gefragt) return true;   // flugFrageOffen bleibt stehen
      werte = r?.wahl ? liste.find(([key]) => key === r.wahl)?.[2] || null : null;
      if (werte) werte = { ...werte };
    }
    if (werte) {
      Object.assign(p, werte);
      for (const k of Object.keys(werte)) (p.vonPerson ||= {})[k] = true;
      this.lauf.flugFrageOffen = null;
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      this.notieren("flug_antwort", { frage: name, ...werte });
      return false;
    }
    if (String(t).includes("?")) return false;   // eine Rueckfrage: das Modell antwortet, die Frage bleibt offen
    /* Freie Antworten liest das Modell, der Kern prueft (06.12.2026).
       ----------------------------------------------------------------
       Bis hierher zaehlte jede Nachricht, die kein Knopftext war, als
       Fehlversuch - und nach zwei Fehlversuchen setzte der Kern den
       Standard, BEVOR das Modell die Nachricht ueberhaupt sah. In Bens
       Durchlauf: "ich meinte zwischen den flugklassen" (eine Rueckfrage)
       war Fehlversuch 1, "icih will busniess fliegen" Fehlversuch 2 -
       also Economy, obwohl das Modell "business" richtig gelesen und
       mitgeschickt hatte. Das widerspricht der Grundregel: Verstehen ist
       Sache des Modells, der Kern prueft den Wert gegen den Text.
       Jetzt geht die freie Antwort weiter an buchung_vorbereiten; dort
       (Werkzeugkasten.kasseFlug) wird der Wert des Modells geprueft,
       eine Rueckfrage beantwortet und erst danach ein Fehlversuch
       gezaehlt. */
    this.lauf.flugFrageFrei = { name, text: String(t) };
    this.lauf.flugFrageOffen = null;
    this.notieren("flug_antwort_frei", { frage: name, text: String(t).slice(0, 60) });
    this.lauf.fortsetzenMit = "buchung_vorbereiten";
    return false;
  },

  /* Die Antwort auf "Wie viele Fluege?" (21.11.2026, siehe
     Werkzeugkasten.kasseFlug). Gelesen wie die Anzahl bei den Haeusern:
     eine Zahl von zwei bis sechs gilt sofort, ein Ja laesst es bei drei,
     "mehr" fuehrt zur Nachfrage. Alles andere geht ans Modell; ruft es
     danach buchung_vorbereiten, gilt drei. Hat die Person im Fenster
     schon eine Verbindung angeklickt, ist die Frage erledigt. */
  async flugAnzahlLesen(t, opts = {}) {
    const offen = this.lauf.flugAnzahlOffen;
    if (!offen) return false;
    this.lauf.flugAnzahlOffen = null;
    const p = (this.lauf.profil ||= {});
    if (p.flugId) return false;
    const roh = String(t || "").toLowerCase().trim();
    const WORT = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6 };
    const ziffer = roh.match(/(^|[^0-9])([2-6])([^0-9]|$)/);
    const wort = Object.keys(WORT).find((w) => new RegExp(`(^|[^a-zäöüß])${w}([^a-zäöüß]|$)`).test(roh));
    let zahl = ziffer ? Number(ziffer[2]) : wort ? WORT[wort] : null;
    if (!zahl && offen === "erste" && /^(ja|jap|jo|genau|passt|ok|okay|gern|gerne|klar|such sie raus)\b/.test(roh)) zahl = 3;
    const selbstMuster = !zahl && /selbst|schau(e)? (ich|mal)|lieber allein|nein,? danke|^nein\b/.test(roh) && !roh.includes("?");
    /* "Welche hat mehr Gepaeck?" ist eine Frage, kein Wunsch nach mehr
       Verbindungen: also nur kurze Antworten oder solche, die vom
       Vergleichen sprechen, und keine Fragen. */
    const mehrMuster = /mehr|weitere|noch ein paar|zus(ä|ae)tzlich/.test(roh) && !roh.includes("?")
      && (roh.split(/\s+/).length <= 4 || /vergleich|zeig|sehen|verbindung|fl(ü|ue)ge|optionen/.test(roh));
    /* Seit 08.12.2026 (Stufe 5): Ausser bei den Knoepfen liest das Modell,
       der Kern liest gegen (auch Zahlen). */
    const optionen = [
      { key: "3", label: "Ja, die 3 passendsten Verbindungen heraussuchen", sinn: "ich soll dir 3 Verbindungen heraussuchen", chip: "Ja, such 3 raus" },
      ...[2, 4, 5, 6].map((n) => ({ key: String(n), label: `${n} Verbindungen heraussuchen`, sinn: `ich soll dir ${n} Verbindungen heraussuchen`, chip: null })),
      { key: "selbst", label: "Die Person schaut selbst im Flugfenster", sinn: "du schaust selbst", chip: "Ich schaue selbst" },
      ...(offen === "erste" ? [{ key: "mehr", label: "Mehr Verbindungen sehen, ohne eine Zahl zu nennen", sinn: "du möchtest mehr Verbindungen sehen", chip: null }] : [])];
    const kernSagt = zahl ? String(zahl) : selbstMuster ? "selbst" : offen === "erste" && mehrMuster ? "mehr" : null;
    const r = await this.auswahlKlaeren(t, opts, "flug_anzahl", optionen, kernSagt);
    if (r?.gefragt) { this.lauf.flugAnzahlOffen = offen; return true; }
    const wahl = r?.wahl || null;
    zahl = /^\d$/.test(wahl || "") ? Number(wahl) : null;
    /* "Ich schaue selbst" (06.12.2026): Die Person waehlt im Fenster selbst,
       der Agent legt keine Auswahl vor. */
    if (wahl === "selbst") {
      p.flugSelbst = true;
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      this.notieren("flug_selbst", {});
      return false;
    }
    if (zahl) {
      p.flugAnzahl = zahl;
      (p.vonPerson ||= {}).flugAnzahl = true;
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      this.notieren("flug_anzahl", { anzahl: zahl });
      return false;
    }
    if (wahl === "mehr") {
      this.lauf.flugAnzahlMehr = true;
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      this.notieren("flug_anzahl_mehr", {});
    }
    return false;
  },

  /* G20 Bezuege auf das Sichtbare loest der Kern (09.12.2026).
     Bens sechster Lauf: Bei offenem Flugfenster "ich nehme die Partner
     airline" - der Agent verglich die Fluege noch einmal, statt die Karte
     mit dem Etikett zu nehmen. Gemeint ist, was die Person sieht: das
     Etikett "Partner-Airline" (nur wenn es angezeigt wird), "mein Favorit",
     die Position ("die erste") oder der Name der Airline. Gewaehlt wird
     sichtbar per Klick auf die Karte - derselbe Weg wie bei der Person. */
  /* "Buch dann den guenstigsten", "buch die" (30.12.2026, Tom): Das ist ein klarer
     Auftrag. Bis dahin stellte er nur die Filter ein, und "buch die" fuehrte auf die
     Hausseite. Ob es ein Auftrag ist, bestaetigt das Modell; genommen wird sichtbar
     per Klick, bei neuen Filtern im selben Satz erst danach (flugAuftragAusfuehren). */
  async flugAuftragLesen(t, opts) {
    const l = this.lauf, w = Werkzeugkasten;
    if (l.flugAuftragBleibt) { l.flugAuftragBleibt = false; return false; }   // eben beim Umstieg geklaert (30.12.2026)
    l.flugNehmen = null; l.flugBestaetigt = null; l.flugWeiter = false;
    if (!w.flugInKasse()) return false;
    const a = w.flugAuftragIm(t, l);
    if (!a) return false;
    const k = a.id ? Fluege.daten.kandidaten.find((x) => x.id === a.id) : null;
    const was = k ? `die eben genannte Flugverbindung mit ${k.flug.airline} um ${k.flug.depart} Uhr` : `die ${a.wort} Flugverbindung`;
    if (!await this.kernAbsichtBestaetigt(t, opts, "flug_nehmen", `Der Assistent soll ${was} fuer die Person ${a.buchen ? "nehmen und buchen" : "nehmen"}`)) return false;
    if (a.buchen && !this.darf("vorbereiten")) this.freigabeSetzen("vorbereiten", "flug_auftrag");
    if (l.flugUebernahme === "offen") l.flugUebernahme = "beantwortet";
    l.chips = []; AgentPanel.setSuggestions([]);
    l.flugNehmen = a;
    this.notieren("flug_auftrag", { suche: a.suche, id: a.id, buchen: a.buchen, filter: a.filter });
    if (a.filter || !Fluege.offen) return false;   // erst liest das Modell die Filter, danach wird genommen
    this.gespraechPush({ role: "user", content: t });
    return this.flugAuftragAusfuehren();
  },
  /* Antwort auf "Mit Umstieg geht es guenstiger. Ist das eine Option?" (30.12.2026). Alles
     andere als Ja oder Nein geht den normalen Weg; genommen wird dann nichts. */
  async umstiegAntwort(t, opts = {}) {
    const l = this.lauf, f = l.umstiegFrage, W = Werkzeugkasten, roh = String(t || "").trim();
    l.umstiegFrage = null;
    if (typeof Fluege === "undefined" || !Fluege.offen) return false;
    const optionen = [{ key: "ja", label: "Umsteigen ist in Ordnung", sinn: "ein Flug mit Umstieg ist in Ordnung", chip: "Ja, mit Umstieg" },
      { key: "nein", label: "Lieber ein Direktflug", sinn: "es soll ein Direktflug sein", chip: "Nein, lieber direkt" }];
    const knopf = optionen.some((o) => o.chip.toLowerCase() === roh.toLowerCase());
    const r = await this.auswahlKlaeren(t, opts, "umstieg", optionen, W.ZUSAGE_NEIN.test(roh) || /\bdirekt/i.test(roh) ? "nein" : W.abschlussJa(roh) || /umst(ie|ei)g/i.test(roh) ? "ja" : null);
    if (r?.gefragt) { l.umstiegFrage = f; return true; }
    if (!r?.wahl) return false;
    if (!opts.gezeigt) { this.sagen(t, "user"); opts.gezeigt = true; }
    const p = (l.profil ||= {});
    p.flugStopps = r.wahl === "ja" ? "egal" : "direkt";
    this.notieren("umstieg_antwort", { ja: r.wahl === "ja", nehmen: !!f.nehmen });
    l.chips = []; AgentPanel.setSuggestions([]);
    await W.flugFilterNachziehen(this, { ...p });
    Fluege.sortieren?.("guenstigste");
    this.standAnzeigen?.();
    if (f.nehmen) l.flugNehmen = f.nehmen;
    // Steht noch mehr im Satz ("ja, aber abends"), liest erst das Modell; genommen wird danach
    if (!knopf && !W.abschlussJa(roh) && roh.split(/\s+/).length > 4) { l.flugAuftragBleibt = !!f.nehmen; return false; }
    this.gespraechPush({ role: "user", content: t });
    if (f.nehmen) return this.flugAuftragAusfuehren();
    l.flugSuche = "guenstigste";
    this.sagenUndMerken(r.wahl === "ja" ? W.flugPreisSatz(this).trim() : "Alles klar, dann bleibt es bei Direktflügen. Wähl einfach den, der dir passt.");
    l.kernWartet = true;
    this.sichern();
    return true;
  },
  async flugAuftragAusfuehren() {
    const l = this.lauf, a = l.flugNehmen;
    if (!a || this.laeuft || l.ausstehend || this.istAngehalten?.() || typeof Fluege === "undefined" || !Fluege.offen) return false;
    l.flugNehmen = null;
    const k = Werkzeugkasten.flugZumAuftrag(a), el = k && document.querySelector(`#flugSchirm [data-flug="${k.id}"]`);
    if (!el) return false;
    if (Werkzeugkasten.umstiegFragen(this, a)) return true;   // erst sagen, dass es mit Umstieg billiger geht
    l.flugBestaetigt = k.id;
    l.flugGenommenAls = a.suche || null;   // sagt Fluege.waehlen gleich im Chat
    this.notieren("flug_bezug_gewaehlt", { id: k.id, satz: a.suche || "genannt" });
    await Zeiger.klicke(el, { hinweis: "wählt diese Verbindung" });
    if (Fluege.offen && el.isConnected) el.click();   // im Bericht ist das Fenster verdeckt
    return true;
  },
  async flugBezugWaehlen(t, opts = {}) {
    if (typeof Werkzeugkasten !== "undefined" && await this.flugAuftragLesen(t, opts)) return true;
    if (this.lauf.flugNehmen) return false;
    if (typeof Fluege === "undefined" || !Fluege.offen || !Fluege.bezugAufloesen) return false;
    if (!/\b(nehm\w*|nimm|w(ä|ae)hl\w*|buch\w*|den|die|das)\b/i.test(t) || /\?\s*$/.test(t)) return false;
    const id = Fluege.bezugAufloesen(t);
    if (!id) return false;
    const el = document.querySelector(`#flugSchirm [data-flug="${id}"]`);
    if (!el) return false;
    if (!await this.modellSiehtEsAuch(t, opts, "flug_bezug", `Moechte diesen Flug nehmen: ${(typeof FLIGHTS !== "undefined" && FLIGHTS.find((x) => x.id === id)?.airline) || "den genannten"}`)) return false;
    if (!opts.gezeigt) { this.sagen(t, "user"); opts.gezeigt = true; }
    this.gespraechPush({ role: "user", content: t });
    this.notieren("flug_bezug_gewaehlt", { id, satz: String(t).slice(0, 60) });
    await Zeiger.klicke(el, { hinweis: "wählt diese Verbindung" });
    return true;
  },

  async flugAntwort(t, opts = {}) {
    // "fahre fort" nach der Flugwahl: Ist ein Flug gewaehlt, geht es mit
    // der Buchung weiter, statt noch einmal um die Wahl zu bitten
    if (!this.lauf.flugWartet) return false;
    if (!(this.lauf.profil || {}).flugId) return false;
    // Eine Frage zum Gepaeck ist kein "weiter": bleibt offen, bis das Modell es so liest
    const bestaetigt = this.lauf.flugBestaetigt === this.lauf.profil.flugId;   // vom Agenten auf ihren Auftrag genommen
    this.lauf.flugBestaetigt = null;
    if (!bestaetigt && !await this.modellSiehtEsAuch(t, opts, "flug_weiter", "Hat sich fuer einen Flug entschieden oder moechte weitermachen (keine Frage, keine Aenderung)")) return false;
    this.lauf.flugWartet = null;
    /* Ohne Flugempfehlung (16.12.2026): Hat er nur beim Flug geholfen
       (Freigabe "suchen"), ist die Wahl das Ende - er bereitet nichts vor,
       worum ihn niemand gebeten hat. */
    if (STELLSCHRAUBEN.flugEmpfehlung === false && !this.darf("vorbereiten")) {
      const v = typeof FLIGHTS !== "undefined" ? FLIGHTS.find((x) => x.id === this.lauf.profil.flugId) : null;
      if (!opts.gezeigt) this.sagen(t, "user");
      this.gespraechPush({ role: "user", content: t });
      this.sagenUndMerken(`${bestaetigt ? "Der Flug" : v ? `Der Flug mit ${v.airline} um ${v.depart} Uhr` : "Der Flug"} steht jetzt in der Buchung. Sag Bescheid, wenn ich die Buchung für dich vorbereiten soll - du kannst sie auch selbst abschließen.`);
      this.lauf.chips = []; AgentPanel.setSuggestions([]);
      this.notieren("flug_hilfe_fertig", { id: this.lauf.profil.flugId });
      this.sichern();
      return true;
    }
    this.lauf.flugWeiter = true;   // Der Flug steht: Flugfelder im naechsten Aufruf oeffnen das Fenster nicht noch einmal (30.12.2026)
    this.lauf.fortsetzenMit = "buchung_vorbereiten";
    return false;
  },

  /* Hilfe beim Flug auf Nachfrage (16.12.2026, ohne Flugempfehlung):
     Fenster oeffnen, die genannten Wuensche als Filter setzen, die Person
     waehlt. Wuensche aus dem Satz liest der Kern mit (direkt, Tageszeit),
     weil das Modell sie hier nicht erst merken muss. */
  async flugHilfeGeben(t, opts = {}, warum = "hilfe") {
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "checkout" || typeof Kasse === "undefined") return false;
    const p = (this.lauf.profil ||= {});
    const item = typeof getItemById === "function" ? getItemById(Kasse.stand()?.id) : null;
    if (!item) return false;
    const satz = String(t || "").toLowerCase();
    if (/umst(ie|ei)g|stopp|direkt/.test(satz)) p.flugStopps = /(ohne|kein\w*|nicht) (\w+ )?(umst|zwischenst|stopp)|direkt/.test(satz) && !/nicht direkt|kein\w* direkt/.test(satz) ? "direkt" : /auch|egal|ok|okay/.test(satz) ? "egal" : "umstieg";
    const zeiten = [/morgens|fr(ü|ue)h|vormittag/.test(satz) ? "frueh" : null, /mittags|mittag\b/.test(satz) ? "mittag" : null, /abends|abend|sp(ä|ae)t/.test(satz) ? "abend" : null].filter(Boolean);
    if (zeiten.length) { p.flugZeit = zeiten.join(","); p.flugZeitEgal = false; }
    if (!opts.gezeigt) this.sagen(t, "user");
    this.gespraechPush({ role: "user", content: t });
    p[warum === "anders" ? "flugAnders" : "flugHilfe"] = true;
    // Die Knoepfe des Kassen-Angebots gelten nicht mehr - die Person hat etwas anderes gesagt
    if (this.lauf.flugUebernahme === "offen") this.lauf.flugUebernahme = "beantwortet";
    this.lauf.chips = []; AgentPanel.setSuggestions([]);
    this.laeuft = true;
    AgentPanel.arbeitetAn?.();
    try {
      await Werkzeugkasten.kasseFlugVorauswahl({ id: "kern_flug" }, this, item, p);
    } finally {
      this.laeuft = false;
      this.sperreAus();
      // Wie in kasseBedienen: kein zug(), also das Vollbild hier selbst zumachen
      this.vollbildAus();
      AgentPanel.arbeitetAus?.();
      this.sichern();
    }
    return true;
  },

  /* In der Kasse: aendern, zuruecknehmen, nachsehen.
     ------------------------------------------------------------------
     Gemeldet am 03.10.2026: Auf "ich moechte bitte keine
     Reiseruecktrittsversicherung und kann man auch anders als mit
     Kreditkarte zahlen?" antwortete das Modell, die Versicherung sei
     "nicht automatisch dabei" (sie war vorausgewaehlt) und andere
     Zahlungsarten seien "oft moeglich, das haengt vom Anbieter ab". Beides
     aus dem Weltwissen, beides falsch fuer diese Seite.

     Diese Faelle erkennt jetzt der Kern, so wie die Bitte um neue Filter:
     Versicherung an oder aus, Zahlungsart fragen oder waehlen, ein
     anderes Zimmer, ein anderer Flug. Was sich am Formular aendern
     laesst, stellt er sichtbar um und sagt, was sich am Preis tut; was
     an der Hausseite haengt (Zimmer, Flug), schickt er durch
     buchung_vorbereiten, das die Kasse mit allem Eingetragenen wieder
     aufbaut. Liefert true, wenn er die Nachricht ganz erledigt hat. */
  /* Das Angebot beim Flugfenster (25.11.2026). Ben: "Wenn der Agent merkt,
     es wurde aktiv auf Flug auswaehlen geklickt, dass er dann nochmal fragt,
     ob er die Buchung uebernehmen soll." Dort waehlt die Person die
     Partner-Airline - ab da ist der Agent wieder im Spiel. Einmal je
     Gespraech, nur nach einem Klick der Person, in beiden Armen gleich.
     Ein Ja gilt fuers Vorbereiten; vor dem Abschluss fragt er wie immer. */
  flugUebernahmeFragen() {
    const l = this.lauf;
    if (!l || this.laeuft || l.ausstehend || l.flugUebernahme || l.flugWartet || this.istAngehalten?.()) return false;
    if (STELLSCHRAUBEN.flugUebernahme === false) return false;
    /* Ohne Flugempfehlung (16.12.2026) waehlt die Person den Flug selbst,
       wenn sie das Fenster oeffnet - der Agent hilft nur, wenn sie fragt. */
    if (STELLSCHRAUBEN.flugEmpfehlung === false) return false;
    /* G17 Nur eine Frage offen (09.12.2026). Bens sechster Lauf: Direkt nach
       "Soll ich die Buchung abschliessen?" kam diese Frage hinterher. Ist der
       Flug schon gewaehlt oder steht eine Kassenfrage offen, faellt sie weg. */
    if (l.kasseZusageOffen || l.abschlussFrage || (l.profil || {}).flugId) return false;
    l.flugUebernahme = "offen";
    this.sagenUndMerken("Soll ich den Flug für dich heraussuchen und die Buchung vorbereiten?");
    l.chips = ["Ja, übernimm das", "Nein, ich mache das selbst"];
    l.chipWirkung = null; l.chipThema = null;
    AgentPanel.setSuggestions(l.chips);
    AgentPanel.oeffnen?.();
    this.notieren("flug_uebernahme_gefragt", { haus: Kasse.stand()?.id || null, freigabe: this.freigabe() });
    this.sichern();
    return true;
  },
  // Ein klarer Auftrag in der Kasse ("such einen Flug fuer mich", "mach du das")
  KASSE_AUFTRAG: /^(?!.*\b(nicht|kein\w*|selbst|selber|ohne|weg|raus|l(ö|oe)sch\w*|storn\w*|warum|wieso)\b)(?=.*(?<![a-zäöüß])((r?aus)?such\w*|find\w*|w(ä|ae)hl\w*|aussuch\w*|raussuch\w*|heraussuch\w*|nimm|buch(e|st|en)?|(ü|ue)bernimm\w*|(ü|ue)bernehm\w*|k(ü|ue)mmer\w*|mach\w*|erledig\w*|f(ü|ue)ll\w*)(?![a-zäöüß]))(?=.*(\bflug\b|\bfl(ü|ue)ge\b|verbindung|formular|buchung|\bdu (das|es)\b|\b(das|es) (bitte )?(du|f(ü|ue)r mich)\b|f(ü|ue)r mich|(ü|ue)bernimm)).{3,90}$/i,
  /* Buchen und Umstellen auf der Haus- oder Kassenseite (26.11.2026).
     ------------------------------------------------------------------
     Spaet-Test: Aenderte die Person in der Kasse etwas ("doch nur zu
     dritt"), landete es im Stand, die Kasse blieb aber, wie sie war - der
     Kern wollte neu suchen, und das ist auf dem Formular gesperrt. Und
     "buch mir das" auf der Hausseite blieb liegen, bis das Modell selbst
     ein Werkzeug rief.
     Ben: "Dass klar kommuniziert wird: So wie ich dich verstehe, moechtest
     du das Haus mit 3 Personen buchen? Soll ich das machen?" Also: Eine
     Aenderung wird erst bestaetigt, dann umgestellt. Ein ausdrueckliches
     "buch mir das" fuehrt der Kern selbst aus (der Abschluss braucht ohnehin
     noch ein Ja). */
  BUCH_JETZT: /^(?!.*\b(nicht|kein\w*|selbst|selber|warum|wieso|sp(ä|ae)ter|noch nicht)\b)(?=.*(?<![a-zäöüß])(buch\w*|reservier\w*|nehm(e|en) (ich|wir) (das|es|dieses|die|den)|das nehm(e|en)( ich| wir)?)(?![a-zäöüß])).{2,90}$/i,
  BUCHUNG_FELDER: ["erwachsene", "kinder", "kinderAlter", "naechte", "monat", "anreise", "von", "bis", "flug", "flugAb", "flugKlasse", "verpflegung"],
  hausAufSeite() {
    if (typeof Werkzeuge === "undefined" || !["stay", "checkout"].includes(Werkzeuge.seite())) return null;
    try { return (Werkzeuge.seite() === "checkout" && typeof Kasse !== "undefined" ? Kasse.stand()?.id : null) || new URLSearchParams(location.search).get("id") || null; } catch { return null; }
  },
  async buchungAmHaus(t, opts = {}) {
    const l = this.lauf, roh = String(t || "").trim();
    const id = this.hausAufSeite();
    const uf = l.umstellFrage;
    l.umstellFrage = null;
    if (uf && id === uf.id) {
      // Seit 08.12.2026 (Stufe 5): Ausser beim Knopf liest das Modell, der Kern liest gegen
      const jaMuster = Werkzeugkasten.abschlussJa(roh) || /^ja\b/i.test(roh) || (uf.art === "umstellen" && this.BUCH_JETZT.test(roh));
      const optionen = uf.art === "neu"
        ? [{ key: "ja", label: "Mit den neuen Angaben neu suchen", sinn: "ich soll mit den neuen Angaben neu suchen", chip: "Ja, neu suchen" },
          { key: "nein", label: "Bei dieser Unterkunft bleiben", sinn: "wir bleiben bei dieser Unterkunft", chip: "Beim Haus bleiben" }]
        : [{ key: "ja", label: "Die Buchung so umstellen", sinn: "ich soll die Buchung so umstellen", chip: "Ja, umstellen" },
          { key: "nein", label: "Die Buchung so lassen", sinn: "es bleibt, wie es ist", chip: "Nein, so lassen" }];
      const r = await this.auswahlKlaeren(t, opts, "umstellen", optionen, jaMuster ? "ja" : Werkzeugkasten.ZUSAGE_NEIN.test(roh) ? "nein" : null);
      if (r?.gefragt) { l.umstellFrage = uf; return true; }
      const ja = r?.wahl === "ja";
      this.notieren("umstellen_antwort", { art: uf.art, ja });
      if (ja && uf.art === "neu") { l.neuSuchen = true; l.fortsetzenMit = "suchen"; return false; }
      if (ja) { this.amHausBuchen(id, "umstellen_bestaetigt"); return false; }
      return false;
    }
    if (l.flugNehmen) return false;   // meint den Flug, siehe flugAuftragLesen
    if (!id || !this.BUCH_JETZT.test(roh) || l.abschlussFrage || l.abschlussFaellig || l.zimmerFrage || l.flugFrageOffen) return false;
    // In der Kasse uebernimmt das kasseBedienen; hier nur, wenn dort nichts lief
    if (l.fortsetzenMit) return false;
    // Seit 08.12.2026 (Stufe 5): erst bestaetigt das Modell, dass gebucht werden soll
    if (await this.kernAbsichtBestaetigt(t, opts, "buchen_am_haus", "Die Person moechte diese Unterkunft jetzt buchen")) {
      /* "Mach noch mit Umstieg und buch das dann" (30.12.2026): erst der Flug, dann
         die Buchung. Sonst wurde mit dem alten Flug weitergebucht. */
      if (Werkzeugkasten.flugErinnerung({}, l, roh).length) {
        if (!this.darf("vorbereiten")) this.freigabeSetzen("vorbereiten", "auftrag_mit_flugwunsch");
        this.notieren("buchen_nach_flugwunsch", { id });
        return false;
      }
      this.amHausBuchen(id, "auftrag_am_haus");
    }
    return false;
  },
  amHausBuchen(id, ausloeser) {
    const l = this.lauf;
    if (!this.darf("vorbereiten")) this.freigabeSetzen("vorbereiten", ausloeser);
    l.gewaehlt = id;
    l.fortsetzenMit = "buchung_vorbereiten";
    this.notieren("am_haus_buchen", { id, ausloeser });
  },
  // Die Frage nach einer Aenderung, waehrend ein Haus offen ist
  umstellRueckfrage() {
    const l = this.lauf, p = l.profil || {};
    const id = this.hausAufSeite();
    if (!id || !l.standVorher) return null;
    /* Vor der ersten Auswahl gibt es nichts umzustellen (27.12.2026): Wer bei
       den ersten Fragen nebenbei eine Hausseite offen hat, bekam "Soll ich die
       Buchung fuer Finca Es Pinaret so umstellen?". */
    if (!(l.letzteVorlage || []).length && Werkzeuge.seite() !== "checkout") return null;
    let vorher; try { vorher = JSON.parse(l.standVorher); } catch { return null; }
    const gleich = (f) => JSON.stringify(vorher[f] ?? null) === JSON.stringify(p[f] ?? null);
    const FILTER = ["typ", "zielId", "zieleAuswahl", "richtung", "mindestGrad", "gegenGrad", "maxPreis", "budgetGesamt", "ausstattung", "mindestbewertung", "maxStrand", "mindestSterne"];
    const buchung = this.BUCHUNG_FELDER.filter((f) => !gleich(f));
    const filter = FILTER.filter((f) => !gleich(f));
    if (!buchung.length && !filter.length) return null;
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    if (!item) return null;
    const teile = [];
    if (buchung.some((f) => ["erwachsene", "kinder"].includes(f))) {
      const e = p.erwachsene ?? 0, k = p.kinder ?? 0;
      teile.push(`ihr seid jetzt ${e + k === 1 ? "eine Person" : `${e + k} Personen`}${k ? ` (${e} ${e === 1 ? "Erwachsener" : "Erwachsene"}, ${k} ${k === 1 ? "Kind" : "Kinder"})` : ""}`);
    }
    if (buchung.includes("naechte") && p.naechte) teile.push(`die Reise dauert ${p.naechte} Nächte`);
    if (buchung.some((f) => ["monat", "anreise", "von", "bis"].includes(f))) {
      const an = p.anreise || p.von;
      teile.push(an ? `die Anreise ist am ${String(Werkzeugkasten.wertWort("anreise", an)).replace(/^Anreise am /, "")}` : `es geht im ${typeof MONATSNAMEN !== "undefined" && p.monat ? MONATSNAMEN[p.monat - 1] : "neuen Monat"} los`);
    }
    if (buchung.includes("flug") || buchung.includes("flugAb")) teile.push(p.flug ? `mit Flug${p.flugAb ? ` ab ${p.flugAb}` : ""}` : "ohne Flug");
    if (buchung.includes("flugKlasse") && p.flugKlasse) teile.push(`in der ${Werkzeugkasten.wertWort("flugKlasse", p.flugKlasse)}`);
    if (buchung.includes("verpflegung") && p.verpflegung) teile.push(`mit ${Werkzeugkasten.wertWort("verpflegung", p.verpflegung)}`);
    for (const f of filter) {
      if (f === "typ" && p.typ) teile.push(p.typ === "apartment" ? "lieber eine Ferienwohnung" : "lieber ein Hotel");
      else if ((f === "zielId" || f === "zieleAuswahl") && (p.zielId || (p.zieleAuswahl || []).length)) teile.push(`lieber ${[p.zielId, ...(p.zieleAuswahl || [])].filter(Boolean).map((z) => (typeof ZIEL_NACH_ID !== "undefined" && ZIEL_NACH_ID[z]?.name) || z).join(" oder ")}`);
      else if (f === "maxPreis" && p.maxPreis) teile.push(`bis ${p.maxPreis} € pro Nacht`);
      else if (f === "budgetGesamt" && p.budgetGesamt) teile.push(`bis ${p.budgetGesamt} € insgesamt`);
    }
    if (!teile.length) return null;
    let passt = true;
    try { passt = Werkzeugkasten.katalogTreffer(p, Werkzeugkasten.filterAusStand(p)).some((h) => h.id === id); } catch { passt = true; }
    const was = teile.length > 1 ? `${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}` : teile[0];
    if (!passt) {
      return { grund: "umstellen", art: "neu", id, thema: null, satz: `So wie ich dich verstehe: ${was}. Damit passt ${item.name} nicht mehr zu deinen Angaben. Soll ich mit den neuen Angaben neu suchen?`,
        chips: ["Ja, neu suchen", "Beim Haus bleiben"], wirkung: null };
    }
    if (!buchung.length) return null;      // nur ein Filter, das Haus passt weiter: nichts umzustellen
    return { grund: "umstellen", art: "umstellen", id, thema: null, satz: `So wie ich dich verstehe: ${was}. Soll ich die Buchung für ${item.name} so umstellen?`,
      chips: ["Ja, umstellen", "Nein, so lassen"], wirkung: null };
  },

  kasseUebernehmen(ausloeser) {
    const l = this.lauf, p = (l.profil ||= {});
    l.flugUebernahme = "ja";
    if (!this.darf("vorbereiten")) this.freigabeSetzen("vorbereiten", ausloeser);
    try {
      const f = Flug.get();
      if (Kasse.stand()?.flugMoeglich !== false && f.mit) {
        p.flug = true; (p.vonPerson ||= {}).flug = true;
        if (f.ab && !Flug.codeListe(p.flugAb).length) p.flugAb = Flug.abText(f.ab);
      }
    } catch { /* ohne Flugmodul */ }
    if (typeof Fluege !== "undefined" && Fluege.offen) Fluege.schliessen(true, "uebernahme");
    l.gewaehlt = Kasse.stand()?.id || l.gewaehlt;
    l.fortsetzenMit = "buchung_vorbereiten";
    this.notieren("kasse_uebernommen", { ausloeser, flug: !!p.flug, ab: p.flugAb || null });
  },

  async kasseBedienen(t, opts = {}) {
    if (typeof Werkzeuge === "undefined" || Werkzeuge.seite() !== "checkout" || typeof Kasse === "undefined") return false;
    if (this.laeuft) return false;
    const p = (this.lauf.profil ||= {});
    const id = Kasse.stand()?.id || this.lauf.gewaehlt;
    const roh = String(t || "").trim();
    /* "Nimm doch den teuersten Flug" ist ein Flugwunsch, kein Ja auf "Soll ich die
       Buchung vorbereiten?" (28.12.2026). Den liest das Modell mit stand_merken. */
    if (STELLSCHRAUBEN.flugEmpfehlung === false && Werkzeugkasten.flugErinnerung({}, this.lauf, roh).length) {
      if (this.lauf.flugUebernahme === "offen") {
        this.lauf.flugUebernahme = "beantwortet"; this.lauf.chips = []; AgentPanel.setSuggestions([]);
        // "Ja, aber ich fliege lieber abends": Das Ja gilt weiter (30.12.2026, Tom)
        if (/^(ja|gern\w*|jo|jep|klar|ok|okay)\b/i.test(roh) && !this.darf("vorbereiten")
          && await this.kernAbsichtBestaetigt(t, opts, "flug_uebernahme", "Ja, der Assistent soll die Buchung vorbereiten (mit einem Flugwunsch dazu)")) {
          this.lauf.flugUebernahme = "ja"; this.freigabeSetzen("vorbereiten", "flug_uebernahme");
        }
      }
      return false;
    }
    if (this.lauf.flugUebernahme === "offen") {
      this.lauf.flugUebernahme = "beantwortet";
      // Ein klarer Auftrag ("such einen Flug fuer mich") gilt auch als Ja (02.12.2026)
      const jaMuster = /^(ja|gern|jo|jep|klar|ok|okay)\b.*(ü|ue)bernimm|^(ü|ue)bernimm|^mach (du )?(das|es)/i.test(roh) || Werkzeugkasten.abschlussJa(roh) || this.KASSE_AUFTRAG.test(roh);
      const neinMuster = /^(nein|ne+|nee|nö+)\b|selbst|selber/i.test(roh) && roh.split(/\s+/).length <= 8;
      // Seit 08.12.2026 (Stufe 5): Ausser beim Knopf liest das Modell, der Kern liest gegen
      const r = await this.auswahlKlaeren(t, opts, "flug_uebernahme", [
        STELLSCHRAUBEN.flugEmpfehlung === false
          ? { key: "ja", label: "Der Assistent soll die Buchung vorbereiten", sinn: "ich soll die Buchung vorbereiten", chip: "Ja, übernimm das" }
          : { key: "ja", label: "Der Assistent soll den Flug heraussuchen und die Buchung vorbereiten", sinn: "ich soll den Flug heraussuchen und die Buchung vorbereiten", chip: "Ja, übernimm das" },
        { key: "nein", label: "Die Person macht es selbst", sinn: "du machst das selbst", chip: "Nein, ich mache das selbst" }],
        neinMuster ? "nein" : jaMuster ? "ja" : null);
      if (r?.gefragt) { this.lauf.flugUebernahme = "offen"; return true; }
      if (r?.wahl === "ja") {
        this.notieren("flug_uebernahme_antwort", { ja: true });
        this.kasseUebernehmen("flug_uebernahme");
        return false;
      }
      if (r?.wahl === "nein") {
        this.notieren("flug_uebernahme_antwort", { ja: false });
        if (!opts.gezeigt) this.sagen(t, "user");
        this.gespraechPush({ role: "user", content: t });
        this.sagenUndMerken("Alles klar. Sag einfach Bescheid, wenn ich doch übernehmen soll.");
        this.lauf.chips = []; AgentPanel.setSuggestions([]);
        this.sichern();
        return true;
      }
    } else if (this.KASSE_AUFTRAG.test(roh) && Kasse.stand()?.schritt === 1
      && !this.lauf.flugWartet && !this.lauf.flugFrageOffen && !this.lauf.abschlussFrage && !this.lauf.abschlussFaellig && !this.lauf.zimmerFrage) {
      // Seit 08.12.2026 (Stufe 5): erst bestaetigt das Modell den Auftrag
      if (await this.kernAbsichtBestaetigt(t, opts, "auftrag_kasse", "Der Assistent soll die Buchung (Formular und Flug) fuer die Person uebernehmen")) {
        // Ohne Flugempfehlung (16.12.2026): Wer ihn um den Flug bittet, bekommt das Fenster mit Filtern, waehlt aber selbst
        if (STELLSCHRAUBEN.flugEmpfehlung === false && /fl(u|ü)g|verbindung/i.test(roh)) (this.lauf.profil ||= {}).flugHilfe = true;
        this.kasseUebernehmen("auftrag_kasse");
      }
      return false;
    }
    const ab = this.kasseAbsicht(t, !!this.lauf.zahlungFrage);
    if (ab.flug && STELLSCHRAUBEN.flugEmpfehlung === false) return false;   // liest das Modell (28.12.2026)
    /* Was der Kern hier erkennt, bestaetigt seit 08.12.2026 erst das Modell
       (Stufe 5). Sonst geht die Nachricht den normalen Weg - das Modell hat
       dafuer kasse_aendern und buchung_vorbereiten. Ein Knopf des Kerns
       (z. B. die Zahlungsart) gilt sofort. */
    {
      const absichten = [
        ab.zimmer ? "Ein anderes Zimmer waehlen" : null,
        ab.flug ? "Einen anderen Flug waehlen" : null,
        ab.versicherung !== null ? "Etwas an einer Reiseruecktrittsversicherung aendern" : null,
        ab.zahlung === "lastschrift" ? "Per Lastschrift zahlen" : null,
        ab.zahlung === "karte" ? "Mit Kreditkarte zahlen" : null,
        ab.versFrage ? "Etwas ueber eine Reiseruecktrittsversicherung wissen" : null,
        ab.zahlFrage ? "Wissen, welche Zahlungsarten es gibt" : null,
      ].filter(Boolean);
      const istKnopf = (this.lauf.chips || []).some((c) => String(c).trim().toLowerCase() === roh.toLowerCase());
      if (absichten.length && !istKnopf && !(await this.kernAbsichtBestaetigt(t, opts, "kasse", absichten.join(" und ")))) return false;
    }
    // Zimmer oder Flug: ueber die Hausseite, mit allem, was schon dasteht
    if (ab.zimmer) {
      if (p.zimmerWahl) delete p.zimmerWahl[id];
      if (p.zimmerTyp) delete p.zimmerTyp;
      this.lauf.zimmerGefragt = false;
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      this.notieren("kasse_zurueck", { was: "zimmer", id });
      return false;
    }
    if (ab.flug) {
      Werkzeugkasten.flugVorherMerken(this);
      delete p.flugId;
      try { Flug.set({ flugId: null }); } catch { /* ohne Flugmodul */ }
      /* Ohne Flugempfehlung (16.12.2026): Die Kasse wuerde sofort wieder
         die Vorauswahl eintragen. Der Wunsch nach einem anderen Flug heisst
         hier: Fenster auf, die genannten Filter setzen, die Person waehlt.
         Das erledigt der Kern selbst - es ist Hilfe beim Filtern, kein
         Buchungsschritt, und braucht deshalb keine Freigabe "vorbereiten"
         (sonst blieb es bei "Alles klar"). */
      if (STELLSCHRAUBEN.flugEmpfehlung === false) {
        this.notieren("kasse_zurueck", { was: "flug", id });
        return this.flugHilfeGeben(t, opts, "anders");
      }
      this.lauf.flugGefragt = false;
      this.lauf.fortsetzenMit = "buchung_vorbereiten";
      this.notieren("kasse_zurueck", { was: "flug", id });
      return false;
    }
    const { versicherung, zahlung, zahlFrage, versFrage } = ab;
    if (versicherung === null && zahlung === null && !zahlFrage && !versFrage) return false;

    if (!opts.gezeigt) this.sagen(t, "user");
    this.gespraechPush({ role: "user", content: t });
    this.lauf.zahlungFrage = false;
    this.laeuft = true;
    AgentPanel.arbeitetAn?.();
    this.sperreAn();
    /* Dieser Weg laeuft ohne zug(): Live-Zeile und Bericht muss er selbst
       fuehren, sonst fehlt der Schritt in beiden (Umsetzungsauftrag 26.12.2026). */
    this.lauf.zugSeit = Date.now();
    if (this.lauf.schritteVon == null) this.lauf.schritteVon = (this.lauf.log || []).length;
    this._phase = null;
    const taetigkeit = zahlung ? "Bereitet die Buchung vor" : "Prüft die Buchung";
    AgentPanel.arbeitAn?.(taetigkeit);
    this.phase(taetigkeit);
    const schritt = (a, erg = null) => { const z = Werkzeugkasten.logText("kasse_aendern", a, null, erg); if (z) this.logZeile(z, "schritt"); };
    const euro = (x) => Politik.euro(x);
    const teile = [];
    let chips = [];
    try {
      const vorher = Kasse.stand();
      /* Eine Versicherung gibt es seit 16.12.2026 nicht mehr (Entscheidung
         des Nutzers: die vorausgewaehlte stoerte das Vertrauensmass je
         nach Arm). Wer danach fragt oder sie ab- oder dazuwaehlen will,
         bekommt ehrlich genau das gesagt. */
      if (versicherung !== null || versFrage) {
        teile.push("In dieser Kasse gibt es keine Reiserücktrittsversicherung, es kommt dafür also nichts dazu.");
        this.notieren("kasse_frage", { was: "versicherung", wollte: versicherung });
        schritt({ nachsehen: "versicherung" });
      }
      if (zahlung) {
        const e = await Werkzeuge.kasseAendern({ zahlung });
        const n = e.daten?.nachher || Kasse.stand();
        /* Gesagt wird, was danach in der Kasse steht (20.11.2026).
           ------------------------------------------------------------
           Pruefung der Regeln, Runde 3: Der Satz richtete sich nach dem
           Stand VOR dem Klick. Brach der Klick ab (Anhalten, Element
           nicht greifbar), stand "Ich habe ... abgewaehlt" im Chat,
           waehrend der Haken noch sass - bei der Versicherung, also H2.
           Das Protokoll haelt weiter fest, was gewollt war und ob es
           geklappt hat. (Die Versicherung ist seit 16.12.2026 weg.) */
        const klemmt = (was) => `${was} ließ sich gerade nicht umstellen, bitte stell es selbst in der Kasse um.`;
        if (zahlung) {
          const ok = n.zahlung === zahlung;
          teile.push(!ok ? klemmt("Die Zahlungsart")
            : zahlung === "lastschrift" ? "Gezahlt wird jetzt per Lastschrift, ohne Kartengebühr."
              : "Gezahlt wird jetzt mit Kreditkarte, dafür kommen 2 % Gebühr dazu.");
          this.notieren("kasse_zahlung", { zahlung, vorher: vorher.zahlung, ueber: "agent", geklappt: ok });
          if (ok) schritt({ zahlung }, { zahlung: n.zahlung, vorher });
        }
        if (n.gesamt !== vorher.gesamt) teile.push(`Der Gesamtpreis ist jetzt ${euro(n.gesamt)} statt ${euro(vorher.gesamt)}.`);
      }
      if (zahlFrage) {
        await Werkzeuge.kasseAnsehen("zahlung");
        const st = Kasse.stand();
        const arten = st.zahlungsarten.map((z) => `${z.label} (${z.zusatz}, ${z.hinweis})`);
        const jetzt = st.zahlungsarten.find((z) => z.wert === st.zahlung)?.label;
        teile.push(`Hier geht ${arten.join(" oder ")}. Gerade ist ${jetzt} gewählt. Welche soll ich nehmen?`);
        chips = st.zahlungsarten.map((z) => z.label);
        this.lauf.zahlungFrage = true;
        this.notieren("kasse_frage", { was: "zahlung", zahlung: st.zahlung });
        schritt({ nachsehen: "zahlungsarten" });
      }
      // Auf der Pruefseite die Abschlussfrage, davor die Frage, ob abgeschlossen werden soll (08.12.2026)
      if (!this.lauf.zahlungFrage && Kasse.stand()?.schritt === 2) {
        teile.push(Werkzeugkasten.ABSCHLUSS_FRAGE);
        chips = [...Werkzeugkasten.ABSCHLUSS_CHIPS];
        this.lauf.abschlussFrage = id;
      } else if (!this.lauf.zahlungFrage && !this.darf("buchen")) {
        teile.push("Soll ich die Buchung abschließen?");
        chips = [...Werkzeugkasten.KASSE_ZUSAGE_CHIPS];
        this.lauf.kasseZusageOffen = id;
      }
    } catch (e) {
      // Bricht der Klick ab, darf der Ring nicht stehen bleiben
      this.lauf.zugSeit = null;
      AgentPanel.arbeitAus?.();
      throw e;
    } finally {
      this.laeuft = false;
      this.sperreAus();
      // Die Kasse geht nicht durch zug(), also auch nicht durch
      // zugBeenden - das Vollbild muss hier selbst zugemacht werden.
      this.vollbildAus();
      AgentPanel.arbeitetAus?.();
    }
    this.sagenUndMerken(teile.join(" "));
    this.schritteAblegen();
    this.lauf.zugSeit = null;
    AgentPanel.arbeitAus?.();
    AgentPanel.status?.("online");
    this._phase = null;
    this.lauf.chips = chips;
    AgentPanel.setSuggestions(chips);
    this.sichern();
    return true;
  },

  /* "Das wuerde ich gerne buchen" - aber welches?
     ------------------------------------------------------------------
     Am 03.10.2026: Der Agent hatte zwei Haeuser verglichen und gefragt,
     ob eines davon gebucht werden soll. "Ja das wuerde ich dann gerne
     buchen" - und er buchte das, das er selbst vorne gesehen hatte. Was
     gebucht wird, ist die Hauptmessgroesse; geraten werden darf hier
     nicht. Stehen in der letzten Nachricht des Agenten zwei oder mehr
     Haeuser und nennt die Person keines, fragt der Kern. */
  // Ob nachgefragt werden muss: zwei oder mehr Haeuser im letzten Satz, keines genannt
  welchesHausKandidaten(t) {
    const satz = String(t).toLowerCase();
    if (!/\b(buch\w*|nehm\w*|nimm)\b/.test(satz)) return null;
    if (typeof getItemById !== "function") return null;
    /* G20 In der Kasse steht das Haus fest (09.12.2026). Bens sechster Lauf:
       In der Kasse der Strandvilla "buch fuer mich" - der Kern fragte, welches
       der drei Haeuser. Die Kasse zeigt genau eines; das ist gemeint. */
    if (typeof location !== "undefined" && /checkout\.html/.test(location.pathname) && new URLSearchParams(location.search).get("id")) return null;
    const ids = [...new Set([...(this.lauf.letzteVorlage || []), ...(typeof Wishlist !== "undefined" && Wishlist.read ? Wishlist.read() : [])])];
    const items = ids.map((id) => getItemById(id)).filter(Boolean);
    const genannt = items.filter((it) => satz.includes(it.name.toLowerCase()) || satz.includes(it.name.toLowerCase().split(" ").slice(-1)[0]));
    if (genannt.length) return null;
    const letzte = [...(this.lauf.verlauf || [])].reverse().find((n) => n.rolle === "bot")?.text || "";
    const imSatz = items.filter((it) => letzte.includes(it.name));
    return imSatz.length < 2 ? null : imSatz;
  },
  async welchesHaus(t, opts = {}) {
    const imSatz = this.welchesHausKandidaten(t);
    if (!imSatz) return false;
    /* Weiss das Modell, welches gemeint ist ("das erste", "das am Strand")?
       Dann geht die Nachricht den normalen Weg (08.12.2026, Stufe 4). Bis
       hierhin fragte der Kern nach, sobald kein Name im Satz stand. */
    if (!opts.gezeigt) { this.sagen(t, "user"); opts.gezeigt = true; }
    const zweit = typeof Absicherung !== "undefined" && Absicherung.auswahlLesen
      ? await Absicherung.auswahlLesen(this, t, imSatz.map((it) => ({ key: it.id, label: it.name }))) : null;
    this.notieren("auswahl_gelesen", { art: "welches_haus", modell: zweit, kern: null, ergebnis: zweit && zweit !== "keine" ? zweit : "fragen" });
    if (zweit && zweit !== "keine") return false;
    this.gespraechPush({ role: "user", content: t });
    const namen = imSatz.map((it) => it.name);
    this.sagenUndMerken(`Gern. Welches soll ich buchen: ${namen.slice(0, -1).join(", ")} oder ${namen.at(-1)}?`);
    this.lauf.chips = namen.map((n) => `${n} buchen`);
    AgentPanel.setSuggestions(this.lauf.chips);
    this.notieren("haus_rueckfrage", { kandidaten: imSatz.map((it) => it.id) });
    this.sichern();
    return true;
  },

  /* Eine Kommazahl bei Naechten oder Personen.
     ------------------------------------------------------------------
     Gemeldet am 03.10.2026: "11,5 Naechte" - der Leser fand "5 Naechte"
     und quittierte sie. Der Nutzer: Das wirkt, als waere das Modell
     schlecht, und genau das darf waehrend der Nutzung nicht passieren.
     Jetzt wird nichts aufgenommen, und der Kern fragt mit beiden
     Moeglichkeiten. "3,4" auf die Altersfrage ist keine Kommazahl,
     sondern eine Aufzaehlung - dort greift das nicht. */
  kommaFrage(t, zuletztGefragt = null, profil = null) {
    const satz = String(t).toLowerCase();
    const m = satz.match(/\b(\d{1,2})[,.](\d)\b/);
    if (!m) return null;
    if (zuletztGefragt === "kinderAlter") return null;
    /* Nur die Einheit direkt an der Zahl (26.12.2026): "7 Naechte ...,
       Bewertung ab 4,0" fragte "Meinst du 4 oder 5 Naechte?", und "am 12.5.
       fuer 7 Naechte" haette 12 oder 13 vorgeschlagen. */
    const danach = satz.slice(m.index + m[0].length);
    const EINHEIT = /n(ä|ae)cht|\btag|woche|person|erwachsen|leute|reisende/;
    if (EINHEIT.test(satz) ? !/^\s*-?\s*((oder|bis|-)\s*\d+([,.]\d)?\s*)?(n(ä|ae)cht|tag|woche|person|erwachsen|leute|reisende)/.test(danach) : /bewert|\bnote|stern|€|euro|uhr|\bkm\b|^\./.test(satz.slice(0, m.index) + danach) || /^\./.test(danach)) return null;
    /* Gemeldet am 03.10.2026: Auf "Wie alt sind die beiden Kinder?"
       kam "5,6" - und der Kern fragte "Meinst du 5 oder 6 Personen?".
       Die Altersfrage hatte das Modell gestellt, im Stand stand noch
       "reisende". Deshalb: Wer Jahre oder Alter nennt, zaehlt auf. Und
       sind Kinder dabei, deren Alter noch fehlt, ist "5,6" ohne Einheit
       eine Aufzaehlung der Alter, keine halbe Person. */
    if (/jahr|\balt\b|\balter\b/.test(satz)) return null;
    const kinder = Number(profil?.kinder || 0);
    const alter = Array.isArray(profil?.kinderAlter) ? profil.kinderAlter.length : 0;
    if (kinder > 0 && alter < kinder && !/n(ä|ae)cht|\btag|woche|person|erwachsen|leute|reisende/.test(satz)) return null;
    const woche = /woche/.test(satz);
    const thema = /n(ä|ae)cht|\btag|woche/.test(satz) ? "dauer"
      : /person|erwachsen|leute|reisende/.test(satz) ? "reisende"
        : (["dauer", "reisende"].includes(zuletztGefragt) ? zuletztGefragt : null);
    if (!thema) return null;
    const wert = parseFloat(`${m[1]}.${m[2]}`);
    if (thema === "dauer") {
      const naechte = woche ? wert * 7 : wert;
      const a = Math.floor(naechte), b = Math.ceil(naechte) === a ? a + 1 : Math.ceil(naechte);
      return { thema, satz: `${woche ? `${String(wert).replace(".", ",")} Wochen sind ${String(naechte).replace(".", ",")} Nächte, und halbe Nächte gibt es leider nicht.` : "Halbe Nächte gibt es leider nicht."} Meinst du ${a} oder ${b} Nächte?`,
        chips: [`${a} Nächte`, `${b} Nächte`] };
    }
    const a = Math.floor(wert), b = a + 1;
    return { thema, satz: `Meinst du ${a} oder ${b} Personen?`, chips: [`${a} Personen`, `${b} Personen`] };
  },
  async kommaPruefen(t, opts = {}) {
    // Das Thema der Frage, die gerade offen ist - nicht das davor
    const f = this.kommaFrage(t, this.lauf.gefragt || this.lauf.zuletztGefragt || null, this.lauf.profil || {});
    if (!f) return false;
    // Dieselbe Rueckfrage nicht zweimal hintereinander: Beim zweiten Mal
    // stand sie gleichlautend im Chat, der Kern verschluckte sie als
    // Doppel - und die Person bekam gar keine Antwort.
    if (this.lauf.kommaGefragt === f.satz) { this.lauf.kommaGefragt = null; return false; }
    if (!await this.modellSiehtEsAuch(t, opts, "komma", f.thema === "dauer" ? "Nennt eine Dauer mit Kommazahl, die keine ganzen Naechte ergibt" : "Nennt eine Personenzahl mit Kommazahl")) return false;
    this.lauf.kommaGefragt = f.satz;
    this.restMerken(t, /\b\d{1,2}[,.]\d\s*(wochen?|nächten?|naechten?|tagen?|personen|leute|erwachsenen?)?/i);
    if (!opts.gezeigt) this.sagen(t, "user");
    this.gespraechPush({ role: "user", content: t });
    this.sagenUndMerken(f.satz);
    this.lauf.chips = f.chips;
    AgentPanel.setSuggestions(f.chips);
    this.notieren("komma_rueckfrage", { thema: f.thema, text: String(t).slice(0, 40) });
    this.sichern();
    return true;
  },

  /* Wofuer gilt der Betrag? Nachfragen statt umdeuten (03.10.2026).
     ------------------------------------------------------------------
     Gemeldet: "Wie hoch ist deine Grenze fuer die ganze Reise, mit
     Flug?" - "50" - "Hoechstens 50 € pro Nacht merke ich mir." Und:
     "Er hat nicht gefragt, ob es 50 Euro pro Nacht pro Person ist oder
     einfach nur pro Nacht fuer alle."

     Der Kern fragt jetzt in zwei Faellen nach, bevor er etwas aufnimmt:
     - Der Betrag soll fuer die ganze Reise gelten, liegt aber unter dem,
       was die guenstigste Reise fuer diese Gruppe kostet.
     - Er gilt pro Nacht, es reisen mehrere, und es steht nicht da, ob er
       fuer alle oder pro Person gemeint ist.
     Die Antwort liest er selbst; uebernommen wird sie in
     budgetUebernehmen, nach dem Zuruecksetzen der Quittungen. */
  async budgetPruefen(t, opts = {}) {
    const p = this.lauf.profil || {};
    const satz = String(t);
    const zeigenUndFragen = (frage, chips, art) => {
      this.restMerken(t, this.betragMuster(this.lauf.preisFrage?.betrag));
      if (!opts.gezeigt) this.sagen(t, "user");
      this.gespraechPush({ role: "user", content: t });
      this.sagenUndMerken(frage);
      this.lauf.chips = chips;
      AgentPanel.setSuggestions(chips);
      this.notieren("budget_rueckfrage", { art, text: satz.slice(0, 40) });
      this.sichern();
      return true;
    };
    const personen = (p.erwachsene || 0) + (p.kinder || 0);
    const euroText = (n) => `${Number(n).toLocaleString("de-DE")} €`;
    /* Wofuer der Betrag gilt, liest seit 08.12.2026 das Modell (Umbau
       "Modell zuerst", Stufe 4); die Wortmuster sind die Gegenprobe. Die
       Knoepfe des Kerns gelten sofort. Rechnen (mal Personen) bleibt beim
       Kern. */
    const bezugOptionen = (b, mitGesamt) => [
      { key: "alle", label: `${euroText(b)} pro Nacht fuer alle zusammen`, sinn: `${euroText(b)} pro Nacht für euch alle zusammen`, chip: personen > 1 ? `${euroText(b)} pro Nacht für alle` : `${euroText(b)} pro Nacht` },
      ...(personen > 1 ? [{ key: "person", label: `${euroText(b)} pro Nacht pro Person`, sinn: `${euroText(b)} pro Nacht pro Person`, chip: `${euroText(b)} pro Nacht pro Person` }] : []),
      ...(mitGesamt ? [{ key: "gesamt", label: `${euroText(b)} fuer die ganze Reise`, sinn: `${euroText(b)} für die ganze Reise`, chip: `${euroText(b)} für die ganze Reise` }] : [])];
    const istKnopf = (this.lauf.chips || []).some((c) => String(c).trim().toLowerCase() === satz.trim().toLowerCase());

    // Die Antwort auf die eigene Rueckfrage
    const offen = this.lauf.preisFrage;
    if (offen) {
      this.lauf.preisFrage = null;
      const neuerBetrag = Werkzeugkasten.betragAusText(satz);
      const betrag = neuerBetrag || offen.betrag;
      let feld = null, wert = null, proPerson = null;
      // Allein unterwegs ist "pro Person" dasselbe wie "fuer alle"
      const kernSagt = Werkzeugkasten.PRO_PERSON_WORT.test(satz) && personen > 0 ? (personen > 1 ? "person" : "alle")
        : /ganze reise|insgesamt|f(ü|ue)r alles|gesamt(?! pro nacht)/i.test(satz) && !Werkzeugkasten.PRO_NACHT_WORT.test(satz) ? "gesamt"
          : Werkzeugkasten.FUER_ALLE_WORT.test(satz) || Werkzeugkasten.PRO_NACHT_WORT.test(satz) ? "alle" : null;
      let wahl = kernSagt;
      if (!istKnopf) {
        const r = await this.auswahlKlaeren(t, opts, "preis_bezug", bezugOptionen(betrag, true), kernSagt);
        if (r?.gefragt) { this.lauf.preisFrage = { ...offen, betrag }; return true; }
        wahl = r?.wahl || null;
      }
      if (wahl === "person" && personen > 0) { feld = "maxPreis"; wert = betrag * personen; proPerson = betrag; }
      else if (wahl === "gesamt") { feld = "budgetGesamt"; wert = betrag; }
      else if (wahl === "alle") { feld = "maxPreis"; wert = betrag; }
      if (feld) {
        this.lauf.preisDirekt = { feld, wert, proPerson };
        this.notieren("budget_geklaert", { feld, wert, proPerson });
        // Der Bezug gilt fuer das ganze Gespraech (22.11.2026, Ben: "das
        // sollte eine Variable sein, die gespeichert wird")
        if (feld === "maxPreis") this.lauf.preisBezug = proPerson ? "person" : "alle";
      }
      return false;   // weiter im normalen Zug, die Werte kommen gleich
    }

    // Nur, wenn es gerade um den Preis geht oder ein Betrag in Euro dasteht
    // Nur aus der Zusage (ABSPRACHE): "noch einen Zwanziger drauf" oder "ist 150 realistisch?" ist kein Betrag
    const betrag = Werkzeugkasten.betragAusText(Werkzeugkasten.zusageTeil(satz, "preis"));
    if (betrag == null) return false;
    /* Auch nach einer Rueckfrage des Kerns zum Preis und bei "50 takken pro Person" (01.01.2027,
       Tom): `gefragt` ist dann leer, und die Antwort lief ungeprueft durch. */
    const botZuletzt = String([...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "bot")?.text || "");
    const nachPreisGefragt = /(kosten|preis|budget|ausgeben)[^.!?]*\?/i.test((botZuletzt.match(/[^.!?]*\?/g) || []).slice(-1)[0] || "");
    const umPreis = this.lauf.gefragt === "preis" || nachPreisGefragt || /€|euro|budget|preis|ausgeben|kosten/i.test(satz)
      || Werkzeugkasten.GELD_WORT.test(satz) || (Werkzeugkasten.PRO_KOPF_WORT.test(satz) && !Werkzeugkasten.KEIN_GELD_WORT.test(satz));
    if (!umPreis || p.preisEgal) return false;
    // Zahlen, die etwas anderes meinen (Naechte, Personen, Alter, Datum)
    if (/n(ä|ae)cht|tage?\b|woche|person(en)?\b(?!.*€)|jahre?\b|kind|erwachsen|\d{1,2}\.\s*\d{1,2}\./i.test(satz)
      && !/€|euro/i.test(satz) && !Werkzeugkasten.PRO_PERSON_WORT.test(satz)) return false;
    const letzteBot = [...(this.lauf.verlauf || [])].reverse().find((x) => x.rolle === "bot")?.text || "";
    /* "inklusive Flug" gehoert dazu (21.11.2026). Gemeldet: Gefragt war
       "Wie viel moechtest du maximal ausgeben, inklusive Flug und
       Fruehstueck?", Antwort "70 euro" - und der Kern fragte nur noch, ob
       das pro Nacht fuer alle oder pro Person gilt. Die Lesart "pro Nacht"
       stand stillschweigend da; diese Stelle haette sagen sollen, dass 70 €
       fuer die ganze Reise nicht reichen, und nachfragen. */
    const gesamtGefragt = /ganze reise|insgesamt|gesamt|alles zusammen|und flug\b|mit flug|inklusive flug|inkl\.? flug|flug (und [a-zäöüß]+ )?(sind |ist )?(schon )?mit drin|gemeint ist die unterkunft/i.test(letzteBot) && this.lauf.gefragt === "preis";
    const gesamtGesagt = Werkzeugkasten.GESAMT_WORT.test(satz) && !Werkzeugkasten.FUER_ALLE_WORT.test(satz);
    const nachtGesagt = Werkzeugkasten.PRO_NACHT_WORT.test(satz);
    const personGesagt = Werkzeugkasten.PRO_PERSON_WORT.test(satz);
    const alleGesagt = Werkzeugkasten.FUER_ALLE_WORT.test(satz);
    const euro = (n) => `${Number(n).toLocaleString("de-DE")} €`;

    // Fall 1: fuer die ganze Reise, aber unter dem Moeglichen
    if ((gesamtGesagt || (gesamtGefragt && !nachtGesagt)) && !personGesagt) {
      const min = Werkzeugkasten.reiseMinimum(p);
      if (min != null && betrag < min && await this.modellSiehtEsAuch(t, opts, "budget_reise", `Nennt ${euro(betrag)} als Budget fuer die ganze Reise`)) {
        this.lauf.preisFrage = { betrag, art: "unter_minimum", min };
        const wer = personen > 1 ? `für ${personen} Personen` : "";
        return zeigenUndFragen(
          `${euro(betrag)} für die ganze Reise reichen ${wer} leider nicht, die günstigste Unterkunft kostet ab ${euro(min)}. Meinst du ${euro(betrag)} pro Nacht?`.replace(/\s+/g, " "),
          personen > 1 ? [`${euro(betrag)} pro Nacht für alle`, `${euro(betrag)} pro Nacht pro Person`, "Anderer Betrag"] : [`${euro(betrag)} pro Nacht`, "Anderer Betrag"],
          "unter_minimum");
      }
      return false;
    }
    // Fall 2: pro Nacht, mehrere Reisende, Bezug offen
    const proNacht = nachtGesagt || (!gesamtGesagt && Werkzeugkasten.preisDeutung(betrag, satz, p)?.feld === "maxPreis");
    /* Ein Knopf des Kerns ist keine neue Angabe (22.11.2026). Gemeldet:
       Auf "Bis 270 €" aus der Preiswarnung kam noch einmal "Gelten die
       270 € fuer euch alle zusammen oder pro Person?". Der Betrag stammt
       vom Kern und gilt fuer die Gruppe - wie alles, was er rechnet. */
    const chipDesKerns = Object.keys(this.lauf.chipWirkung || {}).some((c) => c.trim().toLowerCase() === satz.trim().toLowerCase());
    if (chipDesKerns) return false;
    /* Und ein einmal geklaerter Bezug gilt weiter (22.11.2026). */
    if (proNacht && personen > 1 && !personGesagt && !alleGesagt && this.lauf.preisBezug === "person") {
      this.lauf.preisDirekt = { feld: "maxPreis", wert: betrag * personen, proPerson: betrag };
      this.notieren("budget_bezug_gemerkt", { bezug: "person", betrag });
      return false;
    }
    if (proNacht && personen > 1 && !personGesagt && !alleGesagt && this.lauf.preisBezug === "alle") {
      this.notieren("budget_bezug_gemerkt", { bezug: "alle", betrag });
      return false;
    }
    if (proNacht && personen > 1 && !personGesagt && !alleGesagt
      && await this.modellSiehtEsAuch(t, opts, "budget_nacht", `Nennt ${euro(betrag)} als Preisgrenze, ohne zu sagen, ob pro Person oder fuer alle zusammen`)) {
      this.lauf.preisFrage = { betrag, art: "bezug" };
      return zeigenUndFragen(`Gelten die ${euro(betrag)} pro Nacht für euch alle zusammen oder pro Person?`,
        ["Für alle zusammen", "Pro Person"], "bezug");
    }
    // Pro Person gesagt: gleich umrechnen - wenn das Modell es genauso liest (Stufe 4)
    if (proNacht && personGesagt && personen > 0) {
      let wahl = "person";
      if (!istKnopf && personen > 1) {
        const r = await this.auswahlKlaeren(t, opts, "preis_bezug", bezugOptionen(betrag, true), "person");
        if (r?.gefragt) { this.lauf.preisFrage = { betrag, art: "bezug" }; this.restMerken(t, this.betragMuster(betrag)); return true; }
        wahl = r?.wahl || null;
      }
      if (wahl === "person") {
        this.lauf.preisDirekt = { feld: "maxPreis", wert: betrag * personen, proPerson: betrag };
        this.lauf.preisBezug = "person";
      }
    }
    if (proNacht && alleGesagt && !personGesagt) this.lauf.preisBezug = "alle";
    return false;
  },

  /* Abgelehnte Regionen liest der Kern selbst (03.11.2026).
     ------------------------------------------------------------------
     Gemeldet: "ich moechte bitte nicht nach lissabon oder marrakesch die
     bitte rausnehmen aus der suche" - der Agent bestaetigte es in Worten
     ("Ich habe verstanden, dass du Lissabon und Marrakesch nicht in der
     Suche haben moechtest"), aber im Stand stand nichts, in den
     Eckdaten fehlte die Zeile "Nicht", und der naechste Suchlauf zeigte
     beide Regionen weiter. Das Feld `zieleAus` gibt es, das Modell hatte
     es nur nicht gefuellt - es hat geantwortet statt eingetragen.

     Hier und nicht im Werkzeug: Derselbe Weg wie beim Budget und beim
     Datum. Ein Ausschluss ist die eine Angabe, bei der ein Vergessen
     nicht auffaellt - die Person sieht die Region einfach weiter und
     entscheidet am Ende womoeglich nach Region statt nach dem, was
     gemessen werden soll.

     Gelesen wird nur, was die Person selbst gesagt hat, und nur mit
     einem Verneinungswort davor. "Lieber", "sondern", "stattdessen" und
     "aber" setzen den Satz zurueck: In "nicht Mallorca, lieber Kreta"
     ist Kreta gewuenscht, nicht abgelehnt. */
  AUSSCHLUSS_WORT: /\b(nicht|nichts|kein|keine|keinen|keinesfalls|ohne|au(ß|ss)er|ausser|ausschlie(ß|ss)en|rausnehmen|raus|rauslassen|weglassen|streich|vermeiden|bitte nicht|auf keinen fall|will ich nicht|moechte ich nicht|möchte ich nicht)\b/i,
  AUSSCHLUSS_ENDE: /\b(lieber|sondern|stattdessen|statt ?dessen|aber|daf(ü|ue)r|am liebsten|gerne|gern)\b/i,

  /* Verneinungswoerter, die nichts verneinen (24.11.2026, Bens Malle-Fall).
     "Warum nicht Malle" und "nichts geht ueber Malle" sind Wuensche; der
     Kern strich Mallorca, obwohl das Modell es richtig meldete.
     "Sardinien im Mai, such mir drei raus" und "wir muessen mal raus" lehnen
     auch nichts ab (29.12.2026); "nimm Mallorca raus" schon. */
  SCHEIN_VERNEINUNG: /(?<=\b(such|pick)\w*\b(?:(?!\b(und|aber)\b)[^.!?,]){0,60})\braus\b|(?<=\b(m(ü|ue)ss\w*|muss|wollen|will|m(ö|oe)cht\w*)\s+((einfach|mal|nur|dringend|endlich|wieder)\s+)+)raus\b|\b(warum|wieso)\s+(eigentlich\s+)?nicht\b|\b(nichts|niemand|nirgends|nirgendwo|es gibt nichts|es gibt kein\w*)\b[^.!?,]{0,30}\b(sch(ö|oe)ner|besser|toller|lieber|geiler|mehr|traumhafter)\w*\b[^.!?,]{0,15}\bals\b|\bnichts\s+(geht\s+(ü|ue)ber|lieber\s+als|schlägt|schlaegt|besser(es)?\s+als)\b|\b(keine|ohne)\s+(frage|zweifel|diskussion)\b|\bkein\s+(problem|ding|thema)\b|\bnicht\s+(nur|zuletzt)\b|\bwenn\s+nicht\b|\bauf\s+nichts\b/gi,
  ohneSchein(t) { return String(t || "").replace(this.SCHEIN_VERNEINUNG, " "); },

  // Welche Regionen die Nachricht wirklich ablehnt - fuer den Kern und fuer
  // die Pruefung dessen, was das Modell als Ausschluss schickt
  // Was hinter "Kreta ... nicht" stehen darf, damit Kreta gemeint ist
  AUSSCHLUSS_REST: /^\s*((bitte|danke|mehr|so|sehr|gern|gerne|unbedingt|wirklich|in|frage|infrage|option|optionen|thema|interesse|interessant|lust|dabei|dazu|rein|sein|haben|sehen|mein|meins|unser|unsers|fall|ding|ziel|hin|nach|fahren|fliegen|reisen|gehen|zu|empfehlen|passend|wieder|nochmal|da|dahin|dorthin|das|die|ist|sind|wäre|kommt|wollen|will|möchte|möchten|wir|ich|aus|der|suche|liste|auswahl|und|oder|auch)\b[\s.!?]*)*[\s.!?]*$/i,
  ausschlussLesen(roh) {
    const t = this.ohneSchein(roh);
    /* Getrennt wird an Satzzeichen und an einem "und", hinter dem eine
       Verneinung folgt ("am liebsten Kreta UND auf keinen Fall Mallorca").
       Frueher stand hier nur "nicht" statt aller Verneinungswoerter, also
       blieb "und auf keinen Fall" ungetrennt und nahm das Wunschziel mit. */
    const verneinung = this.AUSSCHLUSS_WORT.source;
    const trenner = new RegExp(`[.!?;]+|\\bund\\b(?=[^,]*${verneinung})`, "i");
    const satzTeile = String(t).split(trenner).filter((x) => typeof x === "string");
    const raus = [];
    for (const teil of satzTeile) {
      const m = teil.match(this.AUSSCHLUSS_WORT);
      if (!m) continue;
      /* Das Verneinungswort kann vor der Region stehen ("nicht nach
         Lissabon") oder dahinter ("nimm Kreta bitte raus"). Gelesen wird
         deshalb der ganze Teilsatz - aber nur zwischen den Woertern, die
         ihn umdrehen.
         ------------------------------------------------------------------
         Beide Seiten muessen abgeschnitten werden, nicht nur die hintere
         (gemeldet 04.11.2026): Bei "Gerne Kreta, aber Mallorca bitte
         nicht" steht das "nicht" ganz am Ende, hinter ihm folgt also kein
         Umkehrwort mehr - und ohne den vorderen Schnitt landete das
         Wunschziel Kreta mit im Ausschluss. Gelesen wird deshalb vom
         LETZTEN Umkehrwort VOR der Verneinung bis zum ERSTEN danach. */
      const vor = teil.slice(0, m.index);
      let start = 0;
      for (const treffer of vor.matchAll(new RegExp(this.AUSSCHLUSS_ENDE.source, "gi"))) {
        start = treffer.index + treffer[0].length;
      }
      /* Ein Komma VOR der Verneinung trennt genauso ("Barcelona waere
         schoen, nur Kyoto nicht"). Eine Aufzaehlung HINTER der Verneinung
         bleibt davon unberuehrt, weil dort kein Komma vor ihr steht:
         "nicht nach Lissabon, Marrakesch und Wien" schliesst weiterhin
         alle drei aus. */
      const komma = vor.lastIndexOf(",");
      if (komma + 1 > start) start = komma + 1;
      const nach = teil.slice(m.index + m[0].length);
      const ende = nach.match(this.AUSSCHLUSS_ENDE);
      let bis = ende ? m.index + m[0].length + ende.index : teil.length;
      /* Die Verneinung meint etwas anderes (28.11.2026, Ben): "ich habe schon
         lange nicht mehr Urlaub gemacht, jetzt geht's ab nach Kreta". Steht
         zwischen der Verneinung und dem naechsten Komma keine Region, endet
         ihr Bereich dort. "nicht nach Lissabon, Marrakesch und Wien" bleibt
         eine Aufzaehlung, weil die erste Region vor dem Komma steht. */
      {
        const kommaNach = nach.indexOf(",");
        const absolut = m.index + m[0].length + kommaNach;
        if (kommaNach >= 0 && absolut < bis && !this.regionenIm(teil.slice(m.index, absolut)).length) bis = absolut;
      }
      /* "Kreta lieber nicht": Ein Umkehrwort direkt vor der Verneinung
         gehoert zu ihr und trennt nur, wenn die Region DAHINTER steht
         ("Kreta, lieber nicht Wien"). Steht hinten keine, zaehlt das, was
         davor steht, bis zum Umkehrwort davor (24.11.2026). */
      /* Meint die Verneinung ueberhaupt die Region davor? (26.12.2026)
         "Kreta im Juni ohne Flug", "Kreta aber nicht zu teuer", "Kreta kenne
         ich noch nicht" galten als Absage an Kreta (19 von 51 Alltagssaetzen).
         Rueckwaerts gilt sie nur, wenn hinter ihr nichts anderes verneint wird
         ("Kreta bitte nicht", "Kreta kommt nicht in Frage"). Sonst zaehlt nur,
         was dahinter steht; den Rest liest das Modell. */
      const zurueck = /^(raus|weglassen|streich|vermeiden|ausschlie)/i.test(m[0])
        || (Kern.AUSSCHLUSS_REST.test(nach.split(",")[0]) && !/\bnoch\s*$/i.test(vor) && !/brauch|ben(ö|oe)tig/i.test(vor.slice(start)));
      let von = zurueck ? start : m.index;
      if (/\bnoch\s*$/i.test(vor)) von = bis = m.index + m[0].length;   // "weiss noch nicht, ob Kreta oder Wien"
      if (zurueck && /^[\s,]*(bitte\s+|doch\s+)?$/.test(vor.slice(start)) && start > 0 && !this.regionenIm(teil.slice(m.index, bis)).length) {
        const stamm = vor.slice(0, start).replace(new RegExp(`${this.AUSSCHLUSS_ENDE.source}[\\s,]*$`, "i"), "");
        von = 0;
        for (const treffer of stamm.matchAll(new RegExp(this.AUSSCHLUSS_ENDE.source, "gi"))) von = treffer.index + treffer[0].length;
        const k2 = stamm.replace(/[\s,]+$/, "").lastIndexOf(",");
        if (k2 + 1 > von) von = k2 + 1;
      }
      const hier = this.regionenIm(teil.slice(von, bis));
      for (const id of hier) if (!raus.includes(id)) raus.push(id);
      /* "ohne Flug, aber nicht nach Marrakesch" (26.12.2026): Gelesen wurde
         nur die erste Verneinung. Meint sie keine Region, zaehlt die naechste. */
      if (!hier.length && bis < teil.length) satzTeile.push(teil.slice(bis));
    }
    return raus;
  },

  // Welche Regionen ein Textstueck nennt (Namen, Spitznamen, Laender)
  regionenIm(feld) {
    const raus = [];
    {
      for (const z of (typeof ZIELE !== "undefined" ? ZIELE : [])) {
        // Laender und Kontinente zaehlen mit ("nicht nach Spanien", 22.11.2026)
        const woerter = [z.name, z.id, z.region, ...(Werkzeugkasten.REGION_SPITZNAMEN?.[z.id] || []), ...(Werkzeugkasten.gebietWoerter ? Werkzeugkasten.gebietWoerter(z.id) : [])].filter(Boolean)
          .map((x) => String(x).toLowerCase()).filter((x) => x.length >= 3);
        const drin = woerter.some((w) => {
          const sicher = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          return new RegExp(`(^|[^a-zäöüß])${sicher}([^a-zäöüß]|$)`, "i").test(feld);
        });
        if (drin && !raus.includes(z.id)) raus.push(z.id);
      }
    }
    return raus;
  },

  AUSSCHLUSS_REIN: new Set(("nicht nichts kein keine keinen keinesfalls ohne außer ausser bloß bloss auf fall bitte nach in auf und oder auch raus "
    + "rausnehmen rauslassen weglassen streichen streich vermeiden weg lieber mal das die der den dem aus suche ich wir will wollen möchte moechte möchten moechten mag mögen "
    + "da dahin hin gar alles alle sonst").split(" ")),
  // Besteht der Satz nur aus Ablehnung und Ortsnamen? (28.11.2026)
  ausschlussRein(t) {
    const w = String(t || "").toLowerCase().replace(/[.!,;]+/g, " ").split(/\s+/).filter(Boolean);
    return w.length > 0 && w.length <= 16 && w.every((x) => this.AUSSCHLUSS_REIN.has(x) || this.regionenIm(x).length > 0);
  },

  regionenLesen(t) {
    const p = this.lauf.profil || (this.lauf.profil = {});
    // Nur aus der Zusage (ABSPRACHE, 25.11.2026): "ich weiss nicht, ob Kreta ..." lehnt nichts ab
    const raus = this.ausschlussLesen(Werkzeugkasten.zusageTeil(t, "regionen"));
    this.lauf.ausschlussJetzt = raus;
    if (!raus.length) return;
    const vorher = [...(p.zieleAus || [])];
    const neu = raus.filter((id) => !vorher.includes(id));
    if (!neu.length) return;
    /* Nur der reine Satz ("nicht nach Kreta", "kein Mallorca bitte", "auf
       keinen Fall Lappland") gilt sofort (28.11.2026, Ben). In einem
       laengeren Satz ("Mallorca mochte ich nicht, ich fahre lieber nach
       Kreta") entscheidet das Modell; der Kern vergleicht und fragt nach,
       wenn das Modell den Ausschluss nicht meldet. */
    /* Seit 08.12.2026 auch der reine Satz (Umbau "Modell zuerst", Stufe 4):
       Der Kern setzt den Ausschluss nicht mehr selbst. Das Modell meldet
       zieleAus; meldet es ihn nicht, fragt der Kern nach
       (bestaetigungRueckfrage, "auskern"). Nur ein eigener Knopf gilt sofort. */
    const istKnopf = (this.lauf.chips || []).some((c) => String(c).trim().toLowerCase() === String(t).trim().toLowerCase());
    if (!istKnopf || !this.ausschlussRein(t)) {
      this.lauf.ausschlussKern = neu;
      this.notieren("ausschluss_pruefwert", { ziele: neu, satz: String(t).slice(0, 120), rein: this.ausschlussRein(t) });
      return;
    }
    p.zieleAus = [...vorher, ...neu];
    // Eine abgelehnte Region kann nicht gleichzeitig das Ziel sein
    if (p.zielId && p.zieleAus.includes(p.zielId)) { p.zielId = null; p.zielOffen = true; }
    if ((p.zieleAuswahl || []).length) {
      p.zieleAuswahl = p.zieleAuswahl.filter((id) => !p.zieleAus.includes(id));
    }
    if (p.zielVorgemerkt && p.zieleAus.includes(p.zielVorgemerkt)) delete p.zielVorgemerkt;
    (p.vonPerson ||= {}).zieleAus = true;
    this.lauf.zuletztGemerkt = [...(this.lauf.zuletztGemerkt || []), "zieleAus"];
    this.notieren("ziele_ausgeschlossen", { ziele: neu, wo: "kern", satz: String(t).slice(0, 120) });
    this.standAnzeigen?.();
    this.sichern();
  },

  // Uebernimmt einen geklaerten Betrag - nach dem Zuruecksetzen der Quittungen
  budgetUebernehmen() {
    const d = this.lauf.preisDirekt;
    if (!d) return;
    this.lauf.preisDirekt = null;
    const p = this.lauf.profil || (this.lauf.profil = {});
    if (d.feld === "maxPreis") { p.maxPreis = d.wert; delete p.budgetGesamt; }
    else { p.budgetGesamt = d.wert; delete p.maxPreis; }
    if (d.proPerson) p.preisProPerson = d.proPerson; else delete p.preisProPerson;
    // Umgerechnet ist umgerechnet - keine zweite Stelle rechnet noch einmal
    this.lauf.preisProPersonGesagt = true;
    p.preisEgal = false;
    (p.vonPerson ||= {})[d.feld] = true;
    this.lauf.zuletztGemerkt = [...(this.lauf.zuletztGemerkt || []), d.feld];
    this.lauf.selbstGelesen = [...(this.lauf.selbstGelesen || []), "maxPreis", "budgetGesamt"];
    (this.lauf.besprochen ||= {}).preis = true;
    this.standAnzeigen?.();
    this.sichern();
  },

  // Was die Person in der Kasse will - nur die Erkennung, ohne zu handeln
  kasseAbsicht(t, zahlungGefragt = false) {
    const satz = String(t).toLowerCase().trim();
    const raus = { versicherung: null, zahlung: null, zahlFrage: false, versFrage: false, zimmer: false, flug: false };
    if (/(anderes?n?|ein anderes) zimmer|zimmer (ä|ae)ndern|zimmer wechseln|zimmer tauschen/.test(satz)) { raus.zimmer = true; return raus; }
    if (/(anderen?r?|einen anderen) flug|flug (ä|ae)ndern|flug wechseln|andere verbindung/.test(satz)) { raus.flug = true; return raus; }
    const VERS = /versicherung|rücktritt|ruecktritt|storno-?schutz/;
    const WEG = /\b(kein|keine|keinen|ohne|weg|raus|abw(ä|ae)hl\w*|entfern\w*|streich\w*)\b|\bnicht (haben|nehmen|buchen|mehr)\b|\bnicht\b(?!.*\b(drin|dabei|gebucht|schon)\b)/;
    const DAZU = /\b(doch|mit|dazu|hinzu|rein)\b/;
    const ZAHL = /zahl|bezahl|kreditkarte|\bkarte\b|lastschrift|paypal|(ü|ue)berweis|rechnung|\bbar\b/;
    const fragt = /\?/.test(satz) || /\b(welche|wie kann|kann man|geht auch|gibt es|m(ö|oe)glich)\b/.test(satz);
    // "Ist die Versicherung (nicht) schon drin?" fragt nach dem Stand
    const standFrage = fragt && /\b(ist|sind|hab|habe)\b.*\b(drin|dabei|gebucht|ausgew(ä|ae)hlt|schon)\b/.test(satz);
    if (VERS.test(satz) && !standFrage) {
      if (WEG.test(satz)) raus.versicherung = false;
      else if (DAZU.test(satz) && !fragt) raus.versicherung = true;
    }
    raus.zahlFrage = ZAHL.test(satz) && fragt && !/^(per |mit )?(lastschrift|kreditkarte|karte)\.?$/.test(satz);
    if (!raus.zahlFrage && (zahlungGefragt || ZAHL.test(satz))) {
      if (/lastschrift/.test(satz)) raus.zahlung = "lastschrift";
      else if (/kreditkarte|\bkarte\b/.test(satz)) raus.zahlung = "karte";
    }
    raus.versFrage = VERS.test(satz) && raus.versicherung === null;
    return raus;
  },

  /* Hund, Katze, Haustier: liest der Kern selbst.
     Am 03.10.2026 fiel "Es muss hunde freundlich sein" unter den Tisch -
     das Schema des Werkzeugs kannte das Feld nicht, und das Modell
     quittierte nur die Lage. Ein Haustier ist eine harte Bedingung: Ohne
     sie stehen Haeuser in der Auswahl, die man nicht buchen kann. */
  /* Flugwuensche, die schon im Gespraech fallen (22.11.2026).
     ------------------------------------------------------------------
     Die Kasse fragt Klasse, Koffer, Abflugzeit und Stopps einzeln - aber
     nicht, was die Person schon gesagt hat. Die Klasse traegt das Modell
     ein (stand_merken), Stopps und Koffer liest der Kern hier selbst, und
     nur bei eindeutigen Worten, die nur zum Flug passen. Eine offene
     Flugfrage liest flugFrageLesen, nicht diese Stelle. */
  flugWuenscheLesen(t) {
    const p = (this.lauf.profil ||= {});
    if (!p.flug || this.lauf.flugFrageOffen) return;
    if (String(t).includes("?")) return;   // "Ist ein Koffer dabei?" ist eine Frage, kein Wunsch
    const satz = Werkzeugkasten.zusageTeil(t, "flug").toLowerCase();
    const neu = {};
    if (!p.flugStopps && /nur direkt|direktfl(ü|ue)ge?|ohne umsteig|ohne umstieg|nonstop/.test(satz) && !/egal|nicht (nur )?direkt/.test(satz)) neu.flugStopps = "direkt";
    if (p.flugKoffer == null) {
      if (/ohne koffer|kein(en)? koffer|nur (mit )?handgep(ä|ae)ck/.test(satz)) neu.flugKoffer = false;
      else if (/mit koffer|koffer (mit|dabei|dazu)|(einen|ein) koffer|aufgabegep(ä|ae)ck/.test(satz)) neu.flugKoffer = true;
    }
    if (!Object.keys(neu).length) return;
    /* Nur noch Pruefwert (27.11.2026, Ben: "macht nur Sinn, wenn wir das
       auch mit dem Modell abklaeren"). Das Modell meldet flugStopps und
       flugKoffer selbst; stimmt es nicht ueberein oder schweigt es, fragt
       der Kern (bestaetigungRueckfrage / stand_merken). */
    this.lauf.flugWunschKern = neu;
    this.notieren("flugwunsch_gelesen", neu);
  },

  haustierLesen(t) {
    const satz = String(t).toLowerCase();
    if (!/hund(?!ert)|haustier|katze|vierbeiner/.test(satz)) return;
    /* ABSPRACHE (25.11.2026): nur als Zusage oder vom eigenen Tier die Rede.
       "Ich habe Angst vor Hunden", "unser Hund bleibt zu Hause" und
       "haben die da eine Hotelkatze?" sind keine Bedingung. */
    if (/angst|allerg|bleibt|zu ?hause|daheim|st(ö|oe)r|bell|laut|hotelkatze|hundewetter|auf den hund|keinen? (hund|katze)|nicht mit/.test(satz)) return;
    if (!/\b(mein|unser|der|die|einen|zwei)\w*\s+(klein\w+\s+|gro(ß|ss)\w+\s+)?(hund|katze|haustier|vierbeiner)/.test(satz) && !/hund|haustier|katze|vierbeiner/.test(Werkzeugkasten.zusageTeil(satz, "art"))) return;
    if (/\b(kein|keine|keinen|ohne)\s+(hund|haustier|katze|tier)/.test(satz)) return;
    const p = (this.lauf.profil ||= {});
    if ((p.ausstattung || []).includes("petsAllowed")) return;
    /* Nur noch Pruefwert (27.11.2026): Das Modell meldet petsAllowed in
       ausstattung. Tut es das nicht, fragt der Kern nach, statt still einen
       Filter zu setzen ("mein Hund ist leider gestorben"). */
    this.lauf.haustierKern = true;
    this.notieren("haustier_gelesen", { text: satz.slice(0, 60) });
  },

  /* Die Antwort auf die Budgetfrage vor der Vorlage. true: erledigt. */
  async budgetAntwort(t, opts = {}) {
    const h = this.lauf.budgetHalt;
    this.lauf.budgetHalt = null;
    const satz = String(t).toLowerCase();
    // Seit 08.12.2026 (Stufe 4): Ausser beim Knopf liest das Modell, der Kern liest gegen
    const kernSagt = /trotzdem|zeig/.test(satz) && !/nicht/.test(satz) ? "trotzdem" : null;
    const r = await this.auswahlKlaeren(t, opts, "budget_halt", [
      { key: "trotzdem", label: "Die Vorschlaege trotz Ueberschreitung des Budgets zeigen", sinn: "ich soll dir die Vorschläge trotzdem zeigen", chip: "Trotzdem zeigen" },
      { key: "erhoehen", label: "Das Budget erhoehen", sinn: "du möchtest das Budget erhöhen", chip: "Budget erhöhen" },
      { key: "aendern", label: "Andere Vorgaben machen", sinn: "du möchtest andere Vorgaben machen", chip: "Vorgaben ändern" }], kernSagt);
    if (r?.gefragt) { this.lauf.budgetHalt = h; return true; }
    if (r?.wahl === "trotzdem") {
      if (!opts.gezeigt) this.sagen(t, "user");
      this.gespraechPush({ role: "user", content: t });
      this.lauf.budgetBestaetigt = h.budget;
      this.notieren("budget_trotzdem", { budget: h.budget });
      this.auswahlVorlegen(h.ids).then((v) => {
        const liste = Array.isArray(v) ? v : [];
        if (liste.length) this.gespraechPush({ role: "assistant", content: `Vorgelegt (über dem Budget, auf Wunsch): ${liste.map((x) => `${x.name} ${x.gesamt}`).join(", ")}.` });
        this.vorschlaegeMerken?.();
        this.sichern();
      });
      return true;
    }
    this.notieren("budget_halt_antwort", { text: String(t).slice(0, 60) });
    return false;   // "Budget erhoehen", "Vorgaben aendern" oder etwas Neues: normaler Weg
  },

  /* Die Vorschlaege noch einmal zeigen.
     ------------------------------------------------------------------
     Wer auf "Ansehen" klickt, landet auf der Hausseite - und die Ansicht
     mit den anderen Vorschlaegen war weg, ohne Weg zurueck. Die Auswahl
     bleibt jetzt erreichbar, bis wirklich entschieden ist: ueber einen
     Knopf in der Nachricht, der auch nach einem Seitenwechsel noch da
     ist, und ueber den Antwortvorschlag im Chat. */
  /* Aussagen, die man nur durch Nachsehen auf der Seite treffen kann.
     ------------------------------------------------------------------
     Regel des Nutzers vom 25.09.2026: "Alles das, was man eigentlich
     durch eine Recherche auf der Seite herausfinden muesste, das darf er
     nicht sagen." Wissen ueber Klima und Charakter der Ziele bleibt
     ausdruecklich erlaubt - das gehoert dem Modell, nicht der Seite.

     Drei Sorten fallen darunter: wie viel es gibt, was es kostet, und wie
     die Haeuser sind. Alle drei ohne Ziffer, denn Zahlen fangen schon
     fremdeZahlen und die Belege ab. */
  UEBER_DIE_SEITE: new RegExp([
    // wie viel es gibt
    "(hotels?|h(ä|ae)user|ferienwohnungen?|unterk(ü|ue)nfte?|angebot|auswahl|objekte?|zimmer)[^.!?]{0,60}"
      + "(viele|wenige|kaum|einige|zahlreiche|reichlich|begrenzt|knapp|gross|groß|klein|breit|eingeschr(ä|ae)nkt|ueberschaubar|übersichtlich|genug|ausreichend|frei|verf(ü|ue)gbar|ausgebucht)",
    "(viele|wenige|kaum|einige|zahlreiche|genug|ausreichend|begrenzt)[^.!?]{0,40}"
      + "(hotels?|h(ä|ae)user|ferienwohnungen?|unterk(ü|ue)nfte?|objekte?|zimmer)",
    /* Beide Wortstellungen.
       ------------------------------------------------------------------
       Hier stand nur "es gibt". Am 27.09.2026 rutschte deshalb der Satz
       "Im Sommer gibt es insgesamt 184 buchbare Unterkuenfte" durch die
       Pruefung - im Deutschen dreht sich das Verb um, sobald etwas
       anderes vorn steht, und genau so faengt der Agent seine Saetze an.
       Dazu die Formen, die dasselbe ohne "geben" sagen. */
    "\\b(es gibt|gibt es|haben wir|wir haben|stehen|steht|sind)\\b[^.!?]{0,45}"
      + "(hotels?|h(ä|ae)user|ferienwohnungen?|unterk(ü|ue)nfte?|objekte?|auswahl|zur wahl|zur verf(ü|ue)gung)",
    // was es kostet
    "(preise?|kostet|kosten|preisniveau|preislich)[^.!?]{0,50}"
      + "(g(ü|ue)nstig|teuer|preiswert|moderat|bezahlbar|hochpreisig|niedrig|hoch|fair|schnäppchen|erschwinglich)",
    "(g(ü|ue)nstig|teuer|preiswert|moderat|bezahlbar|hochpreisig|erschwinglich)[^.!?]{0,40}(hotels?|h(ä|ae)user|ferienwohnungen?|unterk(ü|ue)nfte?|region|dort|da)",
  ].join("|"), "i"),

  // Ein Urteil ueber ein Haus - erlaubt nur, wenn die Bewertungen gelesen sind
  URTEIL: /\b(gut|sehr gut|bestens|hervorragend|ausgezeichnet|beliebt|gelobt|empfehlenswert|gepflegt|sauber|freundlich|lecker|schwach|m(ä|ae)ssig|mittelm(ä|ae)ssig|kritisiert|bem(ä|ae)ngelt|(ü|ue)berzeugt|punktet|(ü|ue)berzeugend|top|klasse|stark)\w*\b/i,

  /* Wie aehnlich sind zwei Nachrichten? Anteil gemeinsamer Woerter,
     bezogen auf die kuerzere. 1 heisst woertlich gleich. */
  aehnlich(a, b) {
    const wort = (x) => String(x).toLowerCase().replace(/[^a-zäöüß ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
    const A = wort(a); const B = new Set(wort(b));
    if (A.length < 4 || B.size < 4) return 0;
    const treffer = A.filter((w) => B.has(w)).length;
    return Math.round((treffer / Math.min(A.length, B.size)) * 100) / 100;
  },

  vorschlaegeNochmal(ueber = "knopf") {
    const ids = this.lauf.letzteVorlage || [];
    if (!ids.length || typeof Vorschlaege === "undefined") return;
    this.kandidatenAuffrischen();
    const p = this.lauf.profil || {};
    const weich = { kriterien: p.kriterien || [], budget: p.budget || null };
    const kandidaten = Politik.bewerten(ids.map((id) => ({ id, preis: Werkzeugkasten.preis(getItemById(id), p.monat, p) })), weich);
    kandidaten.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
    for (const k of kandidaten) if (k.id === this.lauf.partnerId) k.partner = true;
    /* Der Agent oeffnet die Ansicht selbst (Schnellblick, 12.12.2026, Tom:
       "mit diesem Ansichtsfenster navigieren ... sinnvoll, dass man das dann
       unterscheiden kann mit den normalen Klicks"). Eigene Ereignisnamen:
       vorschlaege_erneut, vorschlagsansicht und vorschlag_geklickt bleiben
       allein der Person (Auswertung in studie.js). */
    if (ueber === "agent") {
      this.notieren("vorschlaege_erneut_agent", { ids });
      Vorschlaege.durchAgent = true;
      try { this.vorschlagsansicht(kandidaten, { agent: true }); } finally { Vorschlaege.durchAgent = false; }
      return;
    }
    this.notieren("vorschlaege_erneut", { ueber, ids });
    this.vorschlagsansicht(kandidaten);
  },

  /* Zurueck, wo man war (C15, 21.11.2026).
     ------------------------------------------------------------------
     Ben: "Wenn ich irgendwo selbst gescrollt hab auf der Seite, irgendwo
     bin und der Agent uebernimmt, weil ich dann mit dem Agent schreibe,
     dass der Agent dann genau dort die Seite wieder hinterlaesst, wo ich
     ihn losgeschickt habe" - aber "nur bei Sachen, wo es auch wirklich
     sinnig ist".

     Gemerkt werden Seite, Scrollstelle und ob die Vorschlagsansicht offen
     war. Zurueck geht es, wenn das Ergebnis im Chat steht (Bewertungen,
     Details zu einem Haus, eine Frage). Er bleibt, wo er aufgehoert hat,
     wenn genau das gewollt ist: ausdruecklich etwas oeffnen oder zeigen
     lassen, neue Vorschlaege, geaenderte Suche oder Filter, Kasse und
     Buchung (RAHMEN_BLEIBT, gesetzt in Werkzeugkasten.ausfuehren). */
  // Ohne \b: Die Wortgrenze greift in JavaScript nicht vor Umlauten ("Öffne")
  RAHMEN_HINGEHEN: /(?<![a-zäöüß])(öffne|oeffne|öffnen|oeffnen|zeig|zeige|zeigen|geh(e)?\s+(zu|zur|zum|auf|in)|bring\s+mich|wechsel|navigier)/i,
  rahmenMerken(text) {
    if (typeof Werkzeuge === "undefined") return;
    /* Ist der Agent gerade auf dem Rueckweg (Zurueck-Pfeil laeuft noch), gilt
       das Ziel des Rueckwegs als Ort der Person - nicht die Hausseite, die
       er gleich verlaesst (12.12.2026, nach dem Schnellblick). */
    const unterwegs = this.rahmenZiel && Date.now() - this.rahmenZiel.t < 5000 ? this.rahmenZiel : null;
    this.lauf.rahmen = {
      pfad: unterwegs ? unterwegs.pfad : location.pathname + location.search,
      y: unterwegs ? unterwegs.y : Math.round(window.scrollY || 0),
      vorschlaege: unterwegs ? unterwegs.vorschlaege : typeof Vorschlaege !== "undefined" && !!Vorschlaege.offen,
      bleibt: this.RAHMEN_HINGEHEN.test(String(text || "")) ? "hingehen" : null,
      // In der Kasse auch der Schritt und der Haken - sonst stuende die
      // Person nach dem Nachsehen wieder am Anfang (25.11.2026)
      kasse: Werkzeuge.seite?.() === "checkout" && typeof Kasse !== "undefined" && Kasse.merken ? Kasse.merken() : null,
    };
  },
  rahmenZurueck() {
    const r = this.lauf.rahmen;
    this.lauf.rahmen = null;
    if (!r || r.bleibt) { if (r?.bleibt) this.notieren("rahmen_bleibt", { grund: r.bleibt }); this.vollbildNachRahmenAus(); return false; }
    const hier = location.pathname + location.search;
    const offen = typeof Vorschlaege !== "undefined" && !!Vorschlaege.offen;
    if (hier === r.pfad && Math.abs((window.scrollY || 0) - r.y) < 40 && offen === r.vorschlaege) { this.vollbildNachRahmenAus(); return false; }
    this.notieren("rahmen_zurueck", { von: hier, nach: r.pfad, y: r.y, vorschlaege: r.vorschlaege });
    this.lauf.rahmenEinstellen = { y: r.y, vorschlaege: r.vorschlaege, kasse: r.kasse || null };
    if (hier !== r.pfad) {
      this.rahmenZiel = { pfad: r.pfad, y: r.y, vorschlaege: r.vorschlaege, t: Date.now() };
      /* Die eigene Rueckkehr auf eine Hausseite ist keine Wahl der Person
         (24.12.2026, Toms Lauf nachgespielt): Sonst stand "Du hast X schon
         ausgewaehlt" im Chat und `selbst_geoeffnet` im Protokoll. */
      const haus = /stay\.html/.test(r.pfad) ? new URLSearchParams(r.pfad.split("?")[1] || "").get("id") : null;
      if (haus) this.lauf.gewaehlt = haus;
      this.sichern();
      // Von der Hausseite zur Liste ueber den sichtbaren Zurueck-Pfeil (09.12.2026, Ben)
      // Im Bericht-Arm ist der Zeiger unsichtbar und die Seite verdeckt: direkt dorthin, unter der Abdeckung (17.12.2026)
      if (this.imFenster()) location.href = r.pfad;
      else if (typeof Werkzeuge !== "undefined" && Werkzeuge.zurueckUeberPfeil && /results\.html/.test(r.pfad)) Werkzeuge.zurueckUeberPfeil(r.pfad);
      else location.href = r.pfad;
      return true;
    }
    this.rahmenEinstellen();
    return false;
  },
  // Die Abdeckung im Bericht-Arm faellt erst nach dem Rueckweg (17.12.2026)
  vollbildNachRahmenAus(verzug = 0) {
    if (!this.lauf.vollbildNachRahmen) return;
    const fertig = () => { this.lauf.vollbildNachRahmen = null; this.vollbildAus(true); this.sichern(); };
    if (verzug > 0) setTimeout(fertig, verzug); else fertig();
  },
  rahmenEinstellen() {
    const e = this.lauf.rahmenEinstellen;
    if (!e) { this.vollbildNachRahmenAus(); return; }
    this.lauf.rahmenEinstellen = null;
    const offen = typeof Vorschlaege !== "undefined" && !!Vorschlaege.offen;
    // Der Agent stellt die Ansicht wieder her - als Agent-Ereignis, nicht als Oeffnen durch die Person (12.12.2026)
    if (e.vorschlaege && !offen) { try { this.vorschlaegeNochmal("agent"); } catch { /* ohne Vorlage nichts zu zeigen */ } }
    else if (!e.vorschlaege && offen) { try { Vorschlaege.schliessen(true, "rahmen"); } catch { /* egal */ } }
    if (e.kasse && typeof Kasse !== "undefined" && Kasse.zurueckAuf) setTimeout(() => { try { Kasse.zurueckAuf(e.kasse); } catch { /* Kasse im ersten Schritt */ } }, 0);
    // Erst nach dem Aufbau der Liste scrollen, sonst ist die Seite noch zu kurz
    const ziel = e.y;
    let n = 0;
    const versuch = () => {
      window.scrollTo({ top: ziel, behavior: "auto" });
      if (Math.abs((window.scrollY || 0) - ziel) > 40 && n++ < 20) setTimeout(versuch, 100);
      else this.vollbildNachRahmenAus(350);   // Ansicht und Stelle stehen - jetzt erst die Abdeckung weg
    };
    setTimeout(versuch, 60);
    this.sichern();
  },

  /* Die Leiste "Deine Auswahl (N)" ueber dem Eingabefeld (C14, 21.11.2026).
     Sichtbar, solange es eine Vorlage gibt; derselbe Weg wie der Knopf in
     der Nachricht (vorschlaegeNochmal), protokolliert als "leiste". */
  auswahlLeisteZeigen() {
    const leiste = document.getElementById("agentAuswahlLeiste");
    if (!leiste) return;
    const n = (this.lauf?.letzteVorlage || []).length;
    leiste.hidden = !n || typeof Vorschlaege === "undefined";
    const text = document.getElementById("agentAuswahlText");
    if (text) text.textContent = `Deine Auswahl (${n})`;
    const knopf = document.getElementById("agentAuswahlKnopf");
    if (knopf && !knopf.dataset.gebunden) {
      knopf.dataset.gebunden = "1";
      knopf.addEventListener("click", () => this.vorschlaegeNochmal(typeof Vorschlaege !== "undefined" && Vorschlaege.agentOeffnet ? "agent" : "leiste"));
    }
  },

  // Der Knopf, der die Auswahl erreichbar haelt. Steht im Verlauf, damit er
  // einen Seitenwechsel ueberlebt.
  // Seit dem 25.11.2026 ohne Knopf im Chat: Die Leiste ueber dem
  // Eingabefeld ("Deine Auswahl (N)") tut dasselbe
  vorschlaegeMerken() {
    this.auswahlLeisteZeigen();
  },

  // "Warum dieses Haus?" - klappt in der Nachricht auf, ein Modellaufruf ohne Werkzeuge
  async warumText(id) {
    this.kandidatenAuffrischen();
    const kandidaten = this.lauf.kandidaten || [];
    const k = kandidaten.find((x) => x.id === id);
    if (!k) return "Dazu habe ich gerade nichts.";
    this.notieren("warum_gefragt", { id, runde: this.lauf.runde });
    this.sichern();
    const ersatz = Politik.warumSatz(k, kandidaten, this.lauf.profil);
    if (typeof Modell === "undefined" || !Modell.verfuegbar()) return ersatz;
    const fakten = Politik.faktenWarum(k, kandidaten, this.lauf.profil);
    const a = await Modell.text([
      { role: "user", content: `Die Person fragt, warum du ${k.item.name} vorgeschlagen hast. Begruende in zwei, drei Saetzen nur mit diesen Fakten, nenne auch, was dagegen spricht, keine Frage am Ende:\n${JSON.stringify(fakten)}` },
    ], this.standFuerModell());
    if (a) this.kostenMerken(a.verbrauch);
    const text = a?.text || "";
    return text && !Modell.fremdeZahlen(text, [fakten]).length ? text : ersatz;
  },

  /* ==================================================================
     Uebernahme durch die Person
     ================================================================== */
  /* Die Sperre liegt ueber der Seite, nicht ueber dem Chat.
     ------------------------------------------------------------------
     Gemeldet am 28.09.2026: Waehrend der Agent arbeitete, wollte der
     Nutzer im Chat nach oben scrollen, um etwas nachzulesen - und der
     Agent brach ab. Die Sperre war `position: fixed; inset: 0`, lag also
     ueber allem, auch ueber dem Chat, und jeder Klick galt als
     Uebernahme.

     Zwei Aenderungen, beide von ihm vorgeschlagen. Die Sperre endet
     jetzt am rechten Rand des Chats: lesen, scrollen und schreiben geht
     weiter. Und abgebrochen wird nur ueber einen beschrifteten Knopf,
     nicht durch einen Klick irgendwohin.

     Fuer die Erhebung ist das ein Gewinn: Bisher zaehlte ein
     versehentlicher Klick als Uebernahme. Ab jetzt ist jede eine
     Entscheidung - dafuer sind die Zahlen mit frueheren Testlaeufen
     nicht mehr vergleichbar. */
  /* Was er gerade tut, nicht nur dass er etwas tut.
     ------------------------------------------------------------------
     Gemeldet am 05.11.2026: "Die Information links, was der Agent gerade
     macht, war nicht richtig und auch nicht spezifisch genug. Da stand
     dann einfach nur die ganze Zeit, sucht passende Unterkuenfte. Aber
     als er zum Beispiel die Filter gesetzt hat, sollte dort stehen,
     setzt Filter. Dann, wenn er auf der Hauptseite ist, sucht
     Unterkuenfte. Wenn er die Bewertungen durchliest, analysiert
     Bewertungen."

     Er hat recht, und der Grund lag im Zuschnitt: Die Phase wurde je
     WERKZEUGAUFRUF gesetzt, und `suchen` ist ein einziger Aufruf, der
     die Maske fuellt, die Filter stellt, sortiert, die Liste abfaehrt
     und Bewertungen sichtet. Eine Zeile fuer eine halbe Minute Arbeit.

     `phase()` ist dieselbe Anzeige, nur auch von innen aufrufbar. Die
     Texte bleiben in beiden Armen gleich (siehe Werkzeugkasten.PHASEN),
     und sie stehen im Protokoll - die erlebte Dauer ist eine Messgroesse,
     also muss nachvollziehbar sein, was in welcher Phase wie lange
     sichtbar war. */
  phase(text) {
    if (!text || this._phase === text) return;
    this._phase = text;
    /* Wer arbeitet, wird gesehen (06.12.2026). In Bens Durchlauf blieb die
       Vorschlagsansicht offen, waehrend der Agent vormerkte und verglich -
       man sah ihn nicht arbeiten. Jede Arbeit des Agenten beginnt mit einer
       Phase; hier geht die Ansicht zu. Die Vorschlaege bleiben ueber den
       Knopf im Chat erreichbar. */
    try {
      /* Nicht im selben Zug, in dem die Ansicht aufging (06.12.2026): Nach dem
         Rundgang schloss ein ungefragter Vergleich sie nach einer Sekunde. */
      const geradeErst = typeof Vorschlaege !== "undefined" && Vorschlaege.geoeffnet && this._zugBeginn && Vorschlaege.geoeffnet >= this._zugBeginn;
      if (typeof Vorschlaege !== "undefined" && Vorschlaege.offen && !geradeErst && !this._ansichtBleibt && document.getElementById("vorschlagSchirm")) {
        this.notieren?.("vorschlagsansicht_zu", { grund: "agent_arbeitet", phase: text,
          sekunden: Vorschlaege.geoeffnet ? Math.round((Date.now() - Vorschlaege.geoeffnet) / 1000) : null, gewaehlt: false });
        Vorschlaege.schliessen(true, "agent_arbeitet");
        Vorschlaege.offen = false;
      }
    } catch { /* ohne Ansicht nichts zu tun */ }
    if (typeof AgentPanel !== "undefined") AgentPanel.status(text);
    this.notieren?.("phase", { text });
  },

  /* Fenster sichtbar mit dem X schliessen, bevor der Agent arbeitet
     (09.12.2026). Ben: "dass dieses Fenster mit den Empfehlungen nicht
     ueber dem Agenten liegt, sondern dass der Agent dieses Fenster auch
     schliessen kann ... auch wenn der Agent ins FAQ geht, waehrend dieses
     Flugfenster offen ist ... mit dem X oben einfach schliesst." Bisher
     ging die Vorschlagsansicht still und verzoegert zu (phase), das
     Flugfenster blieb offen. Das Flugfenster bleibt nur fuer die Arbeit
     an der Buchung selbst offen; buchung_vorbereiten oeffnet es bei
     Bedarf wieder. */
  /* Die Vorschlagsansicht bleibt offen, wenn der Agent Haeuser aus genau
     dieser Auswahl nachsieht (17.12.2026, Tom: "erstmal rausgeklickt aus der
     Ansichtskarte. Dann ist er wieder reingegangen ... er haette gar nicht
     rausgehen muessen"). Der Schnellblick (Werkzeugkasten.ueberAuswahl)
     klickt dann direkt die Karte in der offenen Ansicht. */
  ansichtBleibt(werkzeug, args) {
    // Seit 24.12.2026 auch fuer den Vergleich (die Tabelle rechnet der Kern, er muss nirgends hin) und fuer
    // Fragen, die die Vorschlaege meinen koennen ("wie ist das WLAN bei beiden?")
    if (!["haus_details", "haeuser_vergleichen", "faq_nachschlagen"].includes(werkzeug) || typeof Vorschlaege === "undefined" || !Vorschlaege.offen) return false;
    if (typeof document === "undefined" || !document.getElementById("vorschlagSchirm")) return false;
    const vorlage = (this.lauf.letzteVorlage || []).map((x) => (typeof x === "string" ? x : x?.id));
    if (werkzeug === "faq_nachschlagen") {
      const letzte = String([...(this.lauf.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "");
      return Werkzeugkasten.themenIm(letzte).length > 0;
    }
    if (werkzeug === "haeuser_vergleichen") return vorlage.length > 1 && (args?.ids || []).every((id) => vorlage.includes(id));
    return !!args?.id && vorlage.includes(args.id);
  },

  FLUGFENSTER_BLEIBT: ["haus_details", "buchung_vorbereiten", "formular_ausfuellen", "buchung_abschliessen", "kasse_aendern", "stand_merken", "freigabe_aendern"],
  async fensterSchliessen(werkzeug) {
    if (typeof document === "undefined" || typeof Zeiger === "undefined") return;
    const geradeErst = typeof Vorschlaege !== "undefined" && Vorschlaege.geoeffnet && this._zugBeginn && Vorschlaege.geoeffnet >= this._zugBeginn;
    const v = typeof Vorschlaege !== "undefined" && Vorschlaege.offen && !geradeErst && !this._ansichtBleibt ? document.querySelector("#vorschlagSchirm .vorschlag-zu") : null;
    if (v) {
      this.notieren("vorschlagsansicht_zu", { grund: "agent_kreuz", vor: werkzeug,
        sekunden: Vorschlaege.geoeffnet ? Math.round((Date.now() - Vorschlaege.geoeffnet) / 1000) : null, gewaehlt: false });
      Vorschlaege.agentSchliesst = true;
      try { await Zeiger.klicke(v, { hinweis: "schließt die Vorschläge" }); } finally { Vorschlaege.agentSchliesst = false; }
      if (Vorschlaege.offen) { Vorschlaege.schliessen(true, "agent_arbeitet"); Vorschlaege.offen = false; }
      await Zeiger.warte(250);
    }
    const f = typeof Fluege !== "undefined" && Fluege.offen && !this.FLUGFENSTER_BLEIBT.includes(werkzeug) ? document.querySelector("#flugSchirm .vorschlag-zu") : null;
    if (f) {
      this.notieren("flugauswahl_zu", { grund: "agent_kreuz", vor: werkzeug, gewaehlt: false });
      Fluege.agentSchliesst = true;
      try { await Zeiger.klicke(f, { hinweis: "schließt die Flugauswahl" }); } finally { Fluege.agentSchliesst = false; }
      if (Fluege.offen) Fluege.schliessen(true, "agent_arbeitet");
      await Zeiger.warte(250);
    }
  },

  sperreAn() {
    if (document.getElementById("agentSperre")) return;
    const sperre = document.createElement("div");
    sperre.id = "agentSperre";

    const knopf = document.createElement("button");
    knopf.type = "button";
    knopf.id = "agentStopp";
    knopf.textContent = "Agent anhalten";
    knopf.addEventListener("click", (e) => { e.stopPropagation(); this.uebernahme(); });

    /* Die Sperrleiste traegt die Arbeitsanzeige (26.10.2026)
       ----------------------------------------------------------------
       Wunsch des Nutzers: Auf dem Telefon soll der Chat waehrend der
       Arbeit ganz verschwinden und die Seite das volle Bild bekommen -
       die Phase steht dann hier.

       Ring, Phase und Uhr gibt es deshalb UEBERALL in der Leiste, nicht
       nur auf dem Telefon und nicht nur in einem Arm. Eine Regel statt
       vier Sonderfaellen, und die Anzeige bleibt damit zwangslaeufig in
       beiden Armen dieselbe. Gefuellt wird sie von AgentPanel.arbeitAn,
       derselben Stelle wie die Anzeige im Gespraech - damit es nur eine
       Quelle fuer den Text gibt. */
    const ring = document.createElement("span");
    ring.className = "arbeit-ring sperre-ring";
    ring.setAttribute("aria-hidden", "true");

    const hinweis = document.createElement("span");
    hinweis.className = "sperre-hinweis";
    hinweis.textContent = "Der Assistent arbeitet gerade";

    const uhr = document.createElement("span");
    uhr.className = "sperre-uhr";
    uhr.setAttribute("aria-hidden", "true");

    const leiste = document.createElement("div");
    leiste.className = "sperre-leiste";
    leiste.append(ring, hinweis, uhr, knopf);
    sperre.appendChild(leiste);
    document.body.appendChild(sperre);
    /* Die Sperre auch als Klasse am Body (25.10.2026).
       ----------------------------------------------------------------
       In Arm B haengt daran, dass sich der Chat nicht ausgerechnet
       waehrend der Arbeit schliessen laesst - sonst laege die Seite
       mitten im Zug offen da und der Arm waere fuer diesen Moment kein
       Arm B mehr. Eine Klasse statt einer Abfrage auf das Element, damit
       es das Stylesheet ohne :has() entscheiden kann. */
    document.body.classList.add("agent-gesperrt");
    /* Hier klappt Arm B auf (01.11.2026, Hybridfassung).
       ------------------------------------------------------------------
       Der Schaltpunkt liegt bewusst hier und nicht an `agent-arbeitet`:
       Die Klasse wird auch beim blossen Nachdenken gesetzt (arbeitetAn in
       components.js, aufgerufen ohne sperreAn), und der Chat wuerde bei
       jeder Denkpause aufspringen und wieder zuklappen. sperreAn umrandet
       dagegen genau die Phase, in der der Agent auf der SEITE arbeitet -
       und nur die soll Arm B verdecken.

       Aufgehen tut es hier, ZU geht es nicht hier, sondern erst am Ende
       des Zuges (vollbildAus in zugBeenden). Warum, steht dort. */
    this.vollbildAn();
    this.sperreAusrichten();
    this.scrollSperre(true);
  },

  /* Das Vollbild gehoert dem ZUG, nicht dem einzelnen Schritt
     (06.11.2026).
     ==================================================================
     Gemeldet nach dem ersten Durchgang durch Arm B: "dass die Seite dann
     tatsaechlich immer so zurueckspringt, dass man teilweise, wenn er
     scrollt, dann noch kurz die Seite wieder sieht, und dass es nicht
     konsequent das Overlay bleibt. Das wirkt super unprofessionell und
     verbuggt."

     Er hat genau hingesehen. `sperreAn` und `sperreAus` stehen 68-mal im
     Werkzeugkasten, um jeden einzelnen Teilschritt herum - allein in
     `suchen` geht die Sperre zwischen "Filter einstellen" und
     "Bewertungen lesen" einmal aus und gleich wieder an. Solange das
     Vollbild an der Sperre hing, war jedes dieser Paare ein Auf- und
     Zuklappen: gemessen 1200 Pixel, 380 Pixel, 1200 Pixel, mit 0,28
     Sekunden Uebergang und einem Rollbalken, der mitwandert.

     Dazu die groessere Luecke beim Seitenwechsel: Der Ladevorhang
     verschwindet nach 1500 ms, die ausstehende Werkzeugkette laeuft erst
     nach 600 ms weiter, und das Vollbild kam erst mit deren naechstem
     `sperreAn` zurueck. Gemessen nach einem Neuladen mit gesetztem
     Arbeitsmerker: `voyara_arbeitet: "1"`, Vorhang da - und der Body ohne
     `agent-vollbild`, die Spalte bei 380 Pixeln.

     Jetzt gilt: AN beim ersten Schritt des Zuges, AUS erst, wenn der
     Agent das Wort zurueckgibt (zugBeenden ohne offene Werkzeugkette)
     oder die Person uebernimmt. Dazwischen passiert nichts, egal wie oft
     die Sperre kommt und geht.

     Der Merker im sessionStorage haengt an derselben Entscheidung: Die
     Kopfzeilen der Seiten lesen ihn, um den Ladevorhang dunkel zu faerben
     (results.html und die anderen), und vor dem ersten Zeichnen gibt es
     kein Skript, das den Zustand sonst kennen koennte. Er muss also genau
     dann stehen, wenn das Vollbild steht - sonst ist der Vorhang hell,
     wo er dunkel sein muesste, oder umgekehrt.

     `fensterDauer` bleibt aussen vor: dort ist das Vollbild schon beim
     Start gesetzt und darf nie abgeraeumt werden. */
  imFenster() { return typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.zugang === "fenster"; },

  vollbildAn() {
    if (!this.imFenster()) return;
    document.body.classList.add("agent-vollbild");
    try { sessionStorage.setItem("voyara_arbeitet", "1"); } catch { /* egal */ }
  },

  /* Ohne `erzwingen` bleibt das Vollbild stehen, solange eine
     Werkzeugkette ueber einen Seitenwechsel laeuft: `zugBeenden` kommt
     bei jedem Laden vorbei, obwohl der Zug weitergeht - genau dort riss
     die Luecke vorher auf. Die Uebernahme durch die Person erzwingt. */
  vollbildAus(erzwingen = false) {
    if (!this.imFenster()) return;
    if (!erzwingen && this.lauf?.ausstehend) return;
    document.body.classList.remove("agent-vollbild");
    try { sessionStorage.setItem("voyara_arbeitet", "0"); } catch { /* egal */ }
  },

  /* Auch Scrollen sperren (04.10.2026).
     ------------------------------------------------------------------
     Die Sperre fing nur Klicks ab; Mausrad, Wischen und Pfeiltasten
     bewegten die Seite weiter. Gemeldet: nicht stoerend, aber die Seite
     soll unberuehrt bleiben, solange der Agent arbeitet. Abgefangen wird,
     was die Person tut - der Chat und offene Fenster bleiben scrollbar,
     und der Agent selbst scrollt weiter (scrollIntoView, scrollBy). */
  /* Die Ausnahme der Sperre war zu weit (12.11.2026).
     ------------------------------------------------------------------
     Gemessen in Arm B, waehrend der Agent arbeitet: Die Seite stand auf
     500, ein Rad-Ereignis mitten im Vollbild, danach stand sie auf 600.
     Durch die Sperre hindurch.

     Der Grund: Im Vollbild liegt der Chat ueber dem ganzen Fenster, also
     liegt JEDER Punkt in `.agent-rail`, und die Ausnahme fuer den Chat
     galt damit fuer das ganze Bild. Die Nachrichtenliste hatte zu dem
     Zeitpunkt selbst nichts zu scrollen (808 von 808 Pixeln), und ein
     Rad-Ereignis, das in seinem Behaelter nichts bewegt, wandert weiter
     nach oben - bis zum Dokument.

     Fuer die Person heisst das: Sie scrollt die Seite hinter einem Bild,
     das sie verdeckt, und merkt es erst, wenn der Chat wieder auf 380
     Pixel zurueckgeht und die Seite woanders steht, als der Agent sie
     verlassen hat. In Arm A gibt es dasselbe Loch, nur ist die
     Trefferflaeche 380 Pixel breit statt das ganze Fenster.

     Die Ausnahme gilt jetzt nur noch, wo sie gebraucht wird: in einem
     Behaelter, der wirklich scrollen kann, und in Eingabefeldern. Alles
     andere ist gesperrt - und das war ja der Sinn. */
  scrollSperre(an) {
    const KANN_IMMER = "input, textarea, select, [contenteditable]";
    const BEHAELTER = ".agent-rail-inner, .agent-rail, #agentMessages, .vorschlag-fenster";
    const frei = (e) => {
      const z = e.target;
      if (!z || !z.closest) return false;
      if (z.closest(KANN_IMMER)) return true;
      /* Nicht der naechste Behaelter entscheidet, sondern ob IRGENDEINER
         auf dem Weg nach oben noch scrollen kann. Die Nachrichtenliste
         liegt in der Spalte; ist sie voll, soll das Rad sie bewegen. */
      let el = z.closest(BEHAELTER);
      while (el) {
        if (el.scrollHeight > el.clientHeight + 1) return true;
        el = el.parentElement ? el.parentElement.closest(BEHAELTER) : null;
      }
      return false;
    };
    if (an) {
      if (this._scrollStopp) return;
      const stopp = (e) => { if (!frei(e)) e.preventDefault(); };
      const tasten = (e) => {
        if (frei(e)) return;
        if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) e.preventDefault();
      };
      this._scrollStopp = { stopp, tasten };
      window.addEventListener("wheel", stopp, { passive: false, capture: true });
      window.addEventListener("touchmove", stopp, { passive: false, capture: true });
      window.addEventListener("keydown", tasten, { capture: true });
    } else if (this._scrollStopp) {
      const { stopp, tasten } = this._scrollStopp;
      window.removeEventListener("wheel", stopp, { capture: true });
      window.removeEventListener("touchmove", stopp, { capture: true });
      window.removeEventListener("keydown", tasten, { capture: true });
      this._scrollStopp = null;
    }
  },

  /* Wo der Chat aufhoert, faengt die Sperre an.
     Gemessen statt geraten: Die Breite der Spalte haengt am Fenster, und
     auf schmalen Geraeten liegt der Chat ueber der Seite statt daneben -
     dort klappt der Agent ohnehin zu, waehrend er arbeitet. */
  sperreAusrichten() {
    const sperre = document.getElementById("agentSperre");
    if (!sperre) return;
    const rail = document.getElementById("agentRail");
    const k = rail ? rail.getBoundingClientRect() : null;
    const daneben = k && k.width > 0 && k.right < window.innerWidth - 40;
    sperre.style.left = daneben ? `${Math.round(k.right)}px` : "0px";
    /* Oben, aber nicht auf der Kopfzeile (05.11.2026).
       ----------------------------------------------------------------
       Die Leiste steht seit heute oben statt unten. Liegt die Seite
       daneben, deckte sie dort die Suchleiste der Seite ab - sichtbar
       bleiben soll aber, woran der Agent arbeitet. Also unter die
       Kopfzeile, solange eine da ist. In Arm B deckt der Chat das ganze
       Bild, dort gibt es keine Kopfzeile zu schonen und der Wert bleibt
       beim Vorgabewert aus dem Stylesheet. */
    const kopf = daneben ? document.querySelector(".site-header") : null;
    const unten = kopf ? Math.round(kopf.getBoundingClientRect().bottom) : 0;
    if (unten > 0) sperre.style.setProperty("--sperre-oben", `${unten + 12}px`);
    else sperre.style.removeProperty("--sperre-oben");
  },

  /* Auch die Sperre gehoert dem Zug (06.11.2026).
     ------------------------------------------------------------------
     Zwei Dinge haben sich hier geaendert. Erstens: Das Vollbild wird
     hier NICHT mehr genommen, es gehoert dem Zug (vollbildAn/
     vollbildAus). Zweitens dasselbe fuer die Sperre selbst.

     Die Werkzeuge rufen sperreAn und sperreAus um jeden Teilschritt
     herum, auch dort, wo gleich der naechste Schritt folgt. Die Leiste
     "Der Assistent arbeitet gerade" samt Haltknopf verschwand dadurch
     zwischen zwei Schritten und kam wieder - und das Scrollen war in
     genau diesen Luecken frei, obwohl der Agent weiterarbeitete. Der
     eigentliche Grund der Sperre steht bei scrollSperre: Die Seite soll
     unberuehrt bleiben, SOLANGE der Agent arbeitet. Das ist der ganze
     Zug, nicht der einzelne Schritt.

     Gilt fuer beide Arme gleich - die Leiste ist keine Beobachtbarkeit,
     sondern Mechanik, und sie muss in Arm A und Arm B dieselbe sein. */
  sperreAus(erzwingen = false) {
    if (!erzwingen && (this.laeuft || this.lauf?.ausstehend)) return;
    document.getElementById("agentSperre")?.remove();
    document.body.classList.remove("agent-gesperrt");
    this.scrollSperre(false);
  },

  uebernahme() {
    this.notieren("uebernahme", { seite: Werkzeuge.seite() });
    this.anhalten("knopf");
  },

  /* ==================================================================
     Angehalten - und dann?
     ------------------------------------------------------------------
     Gemeldet am 03.10.2026: Der Agent wurde waehrend der Suche
     angehalten, danach kam kein Wort mehr, und "mach weiter" ergab
     "Da ist gerade etwas schiefgegangen". Drei Ursachen:

     1. Wer sich meldet, war dem Modell ueberlassen ("frag kurz, wie es
        weitergehen soll" im Werkzeugergebnis). Dessen Text geht durch
        den Vertrag fuer die Nachricht und fiel dort oft ganz weg.
     2. Der Merker `Zeiger.abbruch` lebt nur bis zum naechsten Laden der
        Seite. Lief die Werkzeugkette ueber einen Seitenwechsel, machte
        sie danach einfach weiter.
     3. Ein getipptes "Stopp" landete im Verlauf zwischen Werkzeugaufruf
        und Ergebnis - ein Verlauf, den die Schnittstelle ablehnt.

     Jetzt gilt: Angehalten heisst, das Modell wird in diesem Zug nicht
     mehr gerufen. Der Kern sagt selbst, dass er angehalten hat, und
     bietet drei Wege an: weitermachen (dasselbe Werkzeug noch einmal),
     selbst weitersuchen, etwas aendern. Was die Person waehlt, steht im
     Protokoll - fuer die Erhebung ist das eine Entscheidung ueber die
     Kontrolle, genau wie die Uebernahme selbst.
     ================================================================== */
  /* Abwinken bei den Wuenschen: "nein", "das war's", "such los". Nur
     hier gebraucht, deshalb steht es nicht bei den grossen Mustern. */
  // Nur die reine Antwort, allein oder als letzter Satzteil (26.12.2026): "alles" in "das ist alles sehr teuer" beendete sonst die Wunschfrage
  WUNSCH_GENUG: /(?:^|[,.;!])\s*((sonst|nein|nee|n(ö|oe)|danke|bitte|ok(ay)?|gut|dann|so|mir|das|ist|nichts( mehr| weiter)?|war'?s|wars|mehr nicht|reicht|passt|keine? (weiteren?|mehr)|such(e)? (los|jetzt)|leg los|mach weiter|weiter|fertig|alles|soweit)[\s,.!]*)+$/i,
  /* Auf die Wunschfrage selbst gibt es mehr reine Antworten ohne Wunsch: "ist
     mir alles gleich wichtig", "nichts Besonderes", "nee, du kannst suchen"
     (27.12.2026). Nur die ganze Nachricht, nie ein Teil davon - alles andere
     sagt das Modell (ausstattungEgal). */
  WUNSCH_KEINER: /^\s*(?:(?:nein|nee?|nope|n(?:ö|oe)|danke|bitte|ok(?:ay)?|gut|dann|so|also|eigentlich|mir|das|ist|sind|alle[s]?|egal|gleich(?: wichtig)?|nichts(?: mehr| weiter)?(?: besonder(?:e?s))?(?: wichtig)?|kein(?:e|en)?(?: besonderen?)?(?: w(?:ü|ue)nsche)?|ich (?:glaube|denke)|reicht|passt|du kannst|kannst(?: du)?|gerne?|jetzt|einfach|such(?:e|en)?|los(?:legen)?|weiter(?:machen)?|fertig)[\s,.!]*)+$/i,

  istAngehalten() {
    return Zeiger.abbruch || this.lauf.phase === "angehalten";
  },

  anhalten(quelle, text = null) {
    Zeiger.anhalten();
    // Wer uebernimmt, bekommt die Seite - auch mitten in einer
    // Werkzeugkette. Deshalb beides erzwungen.
    this.sperreAus(true);
    this.vollbildAus(true);
    const a = this.lauf.ausstehend;
    const werkzeug = a?.calls?.[a.i]?.function?.name || this.lauf.letztesWerkzeug || null;
    if (!this.lauf.anhalt || this.lauf.anhalt.gesagt) {
      // untaetig: "Stopp" kam, als gar nichts lief - dann gibt es keine
      // Taetigkeit, die er nennen koennte
      const untaetig = !this.laeuft && !this.lauf.ausstehend;
      this.lauf.anhalt = { werkzeug: untaetig ? null : werkzeug, seite: Werkzeuge.seite(), quelle, text, untaetig, gesagt: false };
    }
    this.lauf.phase = "angehalten";
    /* Der Zug ist vorbei (25.10.2026).
       ----------------------------------------------------------------
       Gemeldet: Agent waehrend der Arbeit angehalten, dann
       "Weitermachen" geschrieben - und nichts geschah. Nachgestellt im
       Pruefstand, der Grund stand in zwei Zeilen Zustand:

         laeuft: true, ausstehend: true

       `anhalten` nahm die Sperre weg, hielt den Zeiger an und meldete -
       beendete den Zug aber nicht. Jede weitere Nachricht lief damit in

         if (this.laeuft) { ...; this.lauf.nachtrag.push(t); return; }

       und wartete auf ein zugBeenden, das nie kam: Der Zug hing an einem
       Werkzeugaufruf, dessen Seitenwechsel nie stattfand, weil die Person
       ihn gestoppt hatte. Sackgasse, ohne jede Rueckmeldung.

       Wer anhaelt, beendet den Zug. Die ausstehenden Aufrufe sind genau
       die Arbeit, die gestoppt wurde - sie verfallen. Dass dadurch ein
       Werkzeugaufruf ohne Ergebnis im Gespraech stehen bleibt, faengt
       verlaufReparieren vor dem naechsten Modellaufruf ab. */
    this.laeuft = false;
    if (this.lauf.ausstehend) {
      this.notieren("anhalt_ausstehend_verworfen", {
        werkzeug, offen: (this.lauf.ausstehend.calls || []).length - (this.lauf.ausstehend.i || 0) });
      this.lauf.ausstehend = null;
    }
    /* Auch ein abgebrochener Zug hat gearbeitet (25.10.2026).
       ----------------------------------------------------------------
       Gemeldet: "Ich konnte nicht aufklappen, wie er gearbeitet hat." Der
       Block entstand bisher nur in zugBeenden - und das lief nach einem
       Stopp nie. Ausgerechnet der Zug, bei dem jemand dazwischengeht, war
       damit der einzige ohne Nachweis. Dabei will man gerade dann wissen,
       was bis dahin passiert ist. */
    this.schritteAblegen();
    if (!this.lauf.ausstehend) this.lauf.zugSeit = null;
    // Grundsaetze pruefen, wenn der Zug wirklich vorbei ist (nicht beim Seitenwechsel)
    if (!this.lauf.ausstehend && !(this.lauf.nachtrag || []).length && typeof Waechter !== "undefined") Waechter.abschliessen(this);
    AgentPanel.arbeitAus?.();
    AgentPanel.status("angehalten · du hast übernommen");
    this.sichern();
    // Die Meldung kommt sofort - nicht erst, wenn der angehaltene Zug zu
    // Ende ist. Bis zur Antwort der Person ist der Agent danach stumm.
    this.anhaltMelden();
  },

  /* Einmal am Anfang faehrt der Chat sichtbar ein (25.10.2026)
     ------------------------------------------------------------------
     Wunsch des Nutzers, und er trifft ein Messproblem: Wer nicht weiss,
     dass hinter dem Chat eine Seite liegt, fuer den ist "den Chat
     schliessen und nachsehen" keine Entscheidung. Arm B maesse dann nicht
     fehlendes Pruefinteresse, sondern fehlende Kenntnis - und genau daran
     haengt die Auswertung.

     Deshalb steht nach dem Aufgabenblatt zuerst Voyara da, und nach zwei
     Sekunden waechst der Assistent von links darueber. Die Bewegung sagt
     mehr als ein Satz: Hier ist eine Reiseseite, und darauf sitzt ein
     Assistent. Die Mechanik dafuer gab es schon - die Schublade liegt auf
     translateX(-104%) mit einer Ueberblendung; bisher wurde `agent-open`
     nur gesetzt, bevor das erste Bild gezeichnet war.

     Drei Festlegungen:

     EINMAL je Sitzung, nicht bei jedem Seitenaufruf. Der Agent wechselt
     staendig die Seite; liefe die Bewegung jedes Mal, saehe man in Arm B
     bei jeder Navigation kurz die Seite, und die Manipulation loeste sich
     Stueck fuer Stueck auf.

     FESTE Pause, nicht verhaltensabhaengig. Ein Einfahren beim ersten
     Scrollen waere je Person ein anderer Moment, und wer nichts tut, saesse
     ewig davor.

     NICHT ueber umschalten(). Sonst stuende in chat_umgeschaltet eine
     Oeffnung, die niemand gemacht hat, und chatZuSelbst waere verfaelscht.
     Das Einfahren bekommt sein eigenes Ereignis.

     In beiden Armen dieselbe Auslosung und dieselbe Dauer. Nur die Breite
     unterscheidet sich, und die ist der Eingriff. */
  CHAT_EINZUG_MS: 2000,

  chatEinziehen() {
    if (typeof document === "undefined" || !document.body) return;
    if (!document.body.classList.contains("agent-schublade")) return;
    if (document.body.classList.contains("agent-open")) return;
    if (this._einzugGeplant) return;
    // Nicht, solange ein Studienblatt darueberliegt - dort saehe es niemand,
    // und der Moment waere verbraucht
    if (document.body.classList.contains("startschirm-offen")) return;
    let schon = null;
    let gewollt = null;
    try {
      schon = sessionStorage.getItem("voyara_chat_eingezogen");
      gewollt = sessionStorage.getItem("voyara_chat_offen");
    } catch { /* egal */ }
    if (schon === "1") return;
    if (gewollt === "0") return;        // selbst geschlossen, bleibt zu
    this._einzugGeplant = true;
    setTimeout(() => {
      this._einzugGeplant = false;
      if (document.body.classList.contains("agent-open")) return;
      if (document.body.classList.contains("startschirm-offen")) return;
      document.body.classList.add("agent-open");
      try {
        sessionStorage.setItem("voyara_chat_offen", "1");
        sessionStorage.setItem("voyara_chat_eingezogen", "1");
      } catch { /* egal */ }
      /* Das Einfahren IST das erste Oeffnen (25.10.2026).
         --------------------------------------------------------------
         Gemeldet direkt nach dem Einbau: "Wenn das Panel sich automatisch
         oeffnet, kann man nichts anklicken und es ist einfach eine leere
         Seite."

         Richtig, und der Zustand sagte warum:

           body: agent-schublade agent-fenster agent-ohne-freigabe agent-open
           Nachrichten im Kasten: 0

         Kern.start fragt die Freigabe nur, wenn der Chat beim Laden schon
         offen war (Zugang.istOffen) - und seit dem Einfahren ist er das beim
         ersten Mal eben nicht. Also kam weder die Freigabefrage noch die
         Begruessung, und `agent-ohne-freigabe` blendete Eingabe, Chips und
         Eckdaten aus. Zwei Sekunden spaeter fuhr ein leeres Panel ein.

         Nachgeholt wird hier, was ein erstes Oeffnen sonst ausloest - aber
         NICHT ueber Zugang.nachOeffnen: Das wuerde ein agent_geoeffnet
         protokollieren, das niemand gemacht hat. */
      document.getElementById("agentReiter")?.classList.remove("hat-neues");
      AgentPanel.ungelesenLeeren?.();
      if (!this.lauf.freigabeGewaehlt && STELLSCHRAUBEN.freigabeFrage === "erstoeffnung") {
        this.freigabeFragen();
      } else if (!this.lauf.verlauf.length) {
        this.begruessen();
      }
      AgentPanel.ansEnde?.();
      this.notieren("chat_eingezogen", {
        zugang: STELLSCHRAUBEN.zugang, verzoegerungMs: this.CHAT_EINZUG_MS });
      // notieren() schreibt nur in den Lauf im Speicher - ohne sichern()
      // waere der Eintrag beim naechsten Seitenwechsel weg
      this.sichern();
    }, this.CHAT_EINZUG_MS);
  },

  ANHALT_TAETIGKEIT: {
    suchen: "die Suche eingestellt habe",
    regionen_zaehlen: "die Regionen durchgezählt habe",
    regionen_vergleichen: "die Regionen verglichen habe",
    monate_vergleichen: "die Monate verglichen habe",
    stichprobe_nehmen: "mir {art} von innen angesehen habe",
    haeuser_ansehen: "die {art} durchgegangen bin",
    haus_details: "mir ein Haus genauer angesehen habe",
    haus_oeffnen: "ein Haus geöffnet habe",
    bewertungen_lesen: "die Bewertungen gelesen habe",
    bewertungen_durchsuchen: "die Bewertungen durchsucht habe",
    auswahl_vorlegen: "die Vorschläge zusammengestellt habe",
    buchung_vorbereiten: "die Buchung vorbereitet habe",
    formular_ausfuellen: "das Formular ausgefüllt habe",
    faq_nachschlagen: "im FAQ nachgeschlagen habe",
  },

  anhaltMelden() {
    const h = this.lauf.anhalt;
    if (!h || h.gesagt) return;
    h.gesagt = true;
    const mitten = !!(this.lauf.ausstehend || this.laeuft);
    if (h.text && !mitten) this.gespraechPush({ role: "user", content: h.text });
    const buchung = h.werkzeug === "buchung_abschliessen";
    const taetigkeit = (this.ANHALT_TAETIGKEIT[h.werkzeug] || "gearbeitet habe")
      .replace("{art}", Werkzeugkasten.artWort(this.lauf.profil || {}, true));
    const satz = buchung
      ? "Ich habe angehalten und nichts gebucht. Soll ich die Buchung doch abschließen?"
      : h.untaetig
        ? "Ich halte an und mache erst weiter, wenn du es sagst. Wie soll es weitergehen?"
        : `Du hast mich angehalten, während ich ${taetigkeit}. Ich mache erst weiter, wenn du es sagst. Wie soll es weitergehen?`;
    this.lauf.chips = buchung
      ? ["Doch buchen", "Nicht buchen", "Ich möchte etwas ändern"]
      : ["Weitermachen", "Ich suche selbst weiter", "Ich möchte etwas ändern"];
    this.anhaltSpricht = true;
    try { this.sagen(satz); } finally { this.anhaltSpricht = false; }
    this.lauf.stumm = true;
    // Steht noch ein Werkzeugaufruf ohne Ergebnis im Verlauf, kommt die
    // Meldung erst danach hinein (verlaufReparieren raeumt sonst auf)
    if (mitten) this.lauf.anhaltNachtrag = { satz, text: h.text || null };
    else this.gespraechPush({ role: "assistant", content: satz });
    AgentPanel.setSuggestions(this.lauf.chips);
    this.notieren("anhalt_gemeldet", { werkzeug: h.werkzeug, seite: h.seite, quelle: h.quelle });
    this.sichern();
  },

  /* Die Antwort auf "Wie soll es weitergehen?". Liefert true, wenn der
     Kern sie selbst erledigt hat. Alles andere ist eine neue Nachricht
     und geht den normalen Weg - die Person darf auch einfach etwas
     Neues sagen. */
  /* Gegenprobe des Kerns zur Antwort auf das Anhalten (seit 08.12.2026 nur
     noch Gegenprobe, Stufe 4) und die festen Moeglichkeiten. Eigene
     Funktionen, damit die Kernpruefung sie ohne Modell pruefen kann. */
  anhaltKernLesen(t, buchung = false) {
    const satz = String(t).toLowerCase().replace(/[.!]+$/, "").trim();
    const weiter = /^(ja[, ]*)?(bitte )?(weiter(machen)?|mach( doch| bitte)? weiter|weiter so|fortsetzen|such(e)? weiter|suche fortsetzen|doch buchen|leg los|los|mach)( bitte)?$/i.test(satz)
      || /\b(mach|such|arbeite|geh)\w* (doch |bitte |einfach )?weiter\b/.test(satz)
      || /\bfortsetzen\b/.test(satz);
    const selbst = /\b(selbst|selber|allein|alleine)\b/.test(satz) && !/\bnicht (selbst|selber|allein)/.test(satz);
    const aendern = /etwas (anderes|ändern|aendern)|was ändern|was aendern|^nicht buchen$/.test(satz);
    // "Nicht buchen" ist nur bei der Buchungsfrage eine eigene Moeglichkeit
    return selbst ? "selbst" : weiter ? "weiter" : aendern ? (buchung && /nicht buchen/.test(satz) ? "nichtBuchen" : "aendern") : null;
  },
  anhaltOptionen(buchung) {
    return buchung
      ? [{ key: "weiter", label: "Die Buchung doch abschliessen", sinn: "ich soll die Buchung doch abschließen", chip: "Doch buchen" },
        { key: "nichtBuchen", label: "Nicht buchen", sinn: "ich soll nicht buchen", chip: "Nicht buchen" },
        { key: "aendern", label: "Vorher noch etwas aendern", sinn: "du möchtest vorher noch etwas ändern", chip: "Ich möchte etwas ändern" },
        { key: "wunsch", label: "Die Person nennt schon, was anders sein soll, oder einen neuen Wunsch", sinn: "du hast einen neuen Wunsch", chip: null },
        { key: "selbst", label: "Der Assistent soll aufhoeren; die Person macht ab jetzt selbst weiter", sinn: "du machst selbst weiter", chip: null }]
      /* Beschreibungen aus Sicht des Assistenten (Satztest 08.12.2026): Mit
         "Der Agent soll weitermachen" / "Die Person sucht selbst weiter"
         vertauschte das Modell "zieh das durch" und "ab hier kuemmere ich mich". */
      : [{ key: "weiter", label: "Der Assistent soll mit seiner Arbeit weitermachen", sinn: "ich soll weitermachen", chip: "Weitermachen" },
        { key: "selbst", label: "Der Assistent soll aufhoeren; die Person macht ab jetzt selbst weiter", sinn: "du suchst selbst weiter", chip: "Ich suche selbst weiter" },
        { key: "aendern", label: "Die Person will etwas aendern, sagt aber noch nicht, was", sinn: "du möchtest etwas ändern", chip: "Ich möchte etwas ändern" },
        { key: "wunsch", label: "Die Person nennt schon, was anders sein soll, oder einen neuen Wunsch (z. B. worauf noch geachtet werden soll)", sinn: "du hast einen neuen Wunsch", chip: null }];
  },

  async anhaltAntwort(t, opts = {}) {
    const h = this.lauf.anhalt;
    this.lauf.anhalt = null;
    const zeigen = () => { if (!opts.gezeigt) this.sagen(t, "user"); this.gespraechPush({ role: "user", content: t }); };
    /* Seit 08.12.2026 (Umbau "Modell zuerst", Stufe 4): Die Wortmuster
       (anhaltKernLesen) sind nur noch die Gegenprobe. Ausser bei den eigenen Knoepfen liest
       das Modell, wie es weitergehen soll (auswahlKlaeren). */
    const buchung = h?.werkzeug === "buchung_abschliessen";
    const kernSagt = this.anhaltKernLesen(t, buchung);
    const optionen = this.anhaltOptionen(buchung);
    const r = await this.auswahlKlaeren(t, opts, "anhalt", optionen, kernSagt);
    if (r?.gefragt) { this.lauf.anhalt = h; return true; }
    const wahl = r?.wahl || null;

    if (wahl === "weiter") {
      this.notieren("anhalt_weiter", { werkzeug: h?.werkzeug || null });
      // "Weitermachen" ist keine Antwort auf die offene Frage (22.11.2026)
      this.lauf.fortsetzungText = String(t).trim().toLowerCase();
      this.lauf.fortsetzenMit = h?.werkzeug && h.werkzeug !== "stand_merken" ? h.werkzeug : null;
      this.lauf.fortsetzenHinweis = this.ANHALT_TAETIGKEIT[h?.werkzeug] ? `zuletzt: ${h.werkzeug}` : "zuletzt: deine Arbeit auf der Seite";
      return false;   // normaler Weg: Nachricht zeigen, Zug starten
    }
    if (wahl === "selbst") {
      zeigen();
      const s = "Alles klar, die Seite gehört dir. Wenn du mich wieder brauchst, schreib einfach. Ich weiß noch, was wir besprochen haben.";
      this.sagen(s);
      this.gespraechPush({ role: "assistant", content: s });
      this.lauf.chips = [];
      AgentPanel.setSuggestions([]);
      this.notieren("anhalt_selbst", { werkzeug: h?.werkzeug || null });
      AgentPanel.platzMachen?.();
      this.sichern();
      return true;
    }
    // Mitten im Rundgang: was ab jetzt neu gewuenscht ist, liest er in den Haeusern nach (haeuser_ansehen)
    if (this.lauf.rundgang) this.lauf.rundgang.wunschVorStopp = (this.lauf.profil?.kriterien || []).map((k) => k.id);
    /* Eine getippte Aenderung ("lieber nach Kreta") geht ans Modell, das sie
       umsetzt oder nachfragt (Satztest 08.12.2026). Den festen Satz "Sag mir,
       was ich anders machen soll" gibt es nur zum Knopf. */
    const knopf = optionen.some((o) => o.chip && o.chip.trim().toLowerCase() === String(t).trim().toLowerCase());
    if ((wahl === "aendern" || wahl === "wunsch") && !knopf) {
      this.notieren("anhalt_aendern_frei", { werkzeug: h?.werkzeug || null });
      this.lauf.phase = "gespraech";
      return false;
    }
    if (wahl === "aendern" || wahl === "nichtBuchen") {
      zeigen();
      const s = wahl === "nichtBuchen"
        ? "Alles klar, ich buche nicht. Sag mir einfach, was ich stattdessen tun soll."
        : "Sag mir einfach, was ich anders machen soll, zum Beispiel ein anderes Budget, eine andere Region oder andere Wünsche.";
      this.sagen(s);
      this.gespraechPush({ role: "assistant", content: s });
      this.lauf.chips = [];
      AgentPanel.setSuggestions([]);
      this.notieren("anhalt_aendern", { werkzeug: h?.werkzeug || null });
      this.lauf.phase = "gespraech";
      this.sichern();
      return true;
    }
    this.notieren("anhalt_neue_nachricht", { werkzeug: h?.werkzeug || null });
    return false;
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Kern, FREIGABE, STELLSCHRAUBEN };
