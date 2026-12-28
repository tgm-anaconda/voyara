/* Echte Gespraeche als Wiederholungstests (06.12.2026) - im Browser, ohne Modell.
   node agent/unsichtbar.cjs agent/protokoll-lauf.js [arm] http://localhost:8777/

   Ben am 04.12.2026: "wie koennen wir verhindern, dass wir Sachen, die
   klappen, wieder durch andere Regeln zerstoeren". Seine Durchgaenge
   werden hier nachgestellt: dieselben Nachrichten, dieselben Werte, die
   das echte Modell damals geschickt hat (stand_merken, roh). Den Text
   schreibt ein folgsames Modell (der Satz, den der Kern vorschlaegt) -
   der Kern und die Seite laufen echt.

   Varianten je Gespraech (die Wege, die die Tests vorher nie befahren haben):
   - leer:          frischer Start
   - filter:        auf der Seite steht schon ein Strandhotel-Filter (gespeichert)
   - zweitlesung:   die zweite Lesung liefert plausible, aber falsche Werte
                    (Sommer -> Juli, Reisende anders)
   Geprueft wird jede Variante auf die Grundsaetze (waechter.js, sammelt
   unsichtbar.cjs) und auf das, was Ben gemeldet hat. Dazu die Dauer jedes
   Zugs (Ben: hoechstens 30 Sekunden). */
async (page) => {
  const BASIS = "http://localhost:8777/";
  const ARM = "schublade";
  // Ben, 04.12.2026 (Protokoll im Chat eingefuegt). roh = Argumente wie damals geschickt.
  const BEN_0412 = [
    { du: "hi wie gehts?", roh: true, stand: { nachricht_art: "frage", frage_beantwortet: "keine_frage_offen" }, text: "Mir geht es gut, danke. Wann möchtest du denn ungefähr verreisen?" },
    // Tom 17.12.2026 (Bericht-Arm): indirekte Frage ohne "?", das Modell stufte sie als Antwort ein
    { du: "mich interessiert ob man über feiertage fliegen kann", roh: true, stand: { nachricht_art: "antwort" }, art: { art: "frage" }, merke: "feiertage_indirekt" },
    { du: "ich habe einen zu großen Sehnerv", roh: true, stand: {} },
    { du: "was ist eigentlich wenn mein flug ausfällt?", roh: true, stand: { faq_eintrag: "f-flug-verspaetung", nachricht_art: "frage" },
      werkzeuge: { faq_nachschlagen: { frage: "was ist eigentlich wenn mein flug ausfällt?", eintrag: "f-flug-verspaetung" } },
      text: "Wenn dein Flug ausfällt, meldest du dich bei der Airline und bei uns. Bei Flug und Unterkunft zusammen kümmern wir uns um die Umbuchung. Wann möchtest du denn verreisen?" },
    { du: "gerne im sommer", roh: true, stand: { jahreszeit: "sommer", nachricht_art: "antwort", frage_beantwortet: "teilweise", selbst_genannt: ["jahreszeit"] }, zweit: { monat: 7 }, merke: "sommer" },
    { du: "ne ich will lieber am 08.08 verreisen", roh: true, stand: { anreise: "2026-08-08", monat: 8, nachricht_art: "antwort", frage_beantwortet: "ja", selbst_genannt: ["anreise", "monat"] } },
    { du: "gerne 2,5 wochen", stand: { frage_beantwortet: "teilweise" } },
    { du: "17 Nächte", stand: { naechte: 17 } },
    { du: "ich und meine zwei kleinen", stand: { personenGesamt: 3, erwachsene: 1, kinder: 2, selbst_genannt: ["personenGesamt", "erwachsene", "kinder"] }, zweit: { erwachsene: 2, kinder: 1 } },
    { du: "1 Erwachsener und 2 Kinder", nurWenn: "nicht sicher: Seid ihr", stand: { erwachsene: 1, kinder: 2 } },   // die Person waehlt, wenn eine Rueckfrage kommt
    { du: "7,19", stand: { kinderAlter: [7, 19] } },
    { du: "gerne beides", stand: { artEgal: true }, merke: "beides" },
    { du: "eher kalt denke ich. So maximal 10 grad würde ich sagen", stand: { richtung: "kalt", mindestGrad: 10 }, merke: "kalt" },
    { du: "Mit Flug", stand: { flug: true } },
    { du: "das nächste von Haßloch", stand: { flugAb: "Frankfurt" } },
    { du: "ich wohne in haßloch", stand: { flugAb: "Frankfurt" } },
    { du: "gerne nur morgens essen", stand: { verpflegung: "fruehstueck", verpflegungEgal: false } },
    { du: "Nur Hotels", stand: { typ: "hotel" }, merke: "hotels" },
    { du: "maximal 3500 euro", stand: { budgetGesamt: 3500, preisEgal: false }, merke: "budget" },
    { chip: 0, stand: { budgetGesamt: 4550 }, merke: "anheben" },
  ];
  // Ben, 06.12.2026 (zweiter Durchlauf, Protokoll im Chat). Auf der Seite stand schon "900 € gesamt".
  /* Seit 09.12.2026 gilt das Budget fuer Unterkunft UND Flug (Budget A).
     Bens Betraege galten damals nur der Unterkunft; mit Business-Flug
     waeren sie unerreichbar (0612: guenstigste Reise 1.393 €; 0612c: Flug
     fuer fuenf allein 5.905 €), und die Wiederholung testete nur noch die
     leere Liste statt seines Verlaufs. Deshalb hier 3.000 € und 9.000 € -
     beide Grenzen schneiden weiter spuerbar (etwa die Haelfte faellt raus). */
  const BEN_0612 = [
    { du: "hi wie gehts?", roh: true, stand: {} },
    { du: "fliegt ihr auch über feiertage?", roh: true, stand: { nachricht_art: "frage" }, werkzeuge: { faq_nachschlagen: { frage: "fliegt ihr auch über feiertage?" } },
      text: "Ja, es wird täglich geflogen, auch an Feiertagen wie Weihnachten. Wann möchtest du denn ungefähr losreisen?" },
    { du: "gerne im winter", roh: true, stand: { jahreszeit: "winter" }, zweit: { monat: 12 }, merke: "winter" },
    { du: "Dezember", roh: true, stand: { monat: 12 } },
    { du: "einen tag nach weihnachten würde ich gerne losfliegen", roh: true, stand: { anreise: "2026-12-26" }, merke: "weihnachten" },
    { du: "27", roh: true, nurWenn: "Tag", stand: { anreise: "2026-12-27" }, merke: "tag_nochmal" },
    { du: "gerne 12 tage", roh: true, stand: { naechte: 12 } },
    { du: "ich alleine und noch meine mutti", roh: true, stand: { personenGesamt: 2, erwachsene: 2 } },
    { du: "Beides zeigen", roh: true, stand: { artEgal: true } },
    { du: "Ja, beibehalten", roh: true, nurWenn: "Bevor ich suche", stand: { preisEgal: false } },
    { du: "also maximal 17 grad", roh: true, stand: { richtung: "kalt", mindestGrad: 17 }, merke: "grad" },
    { du: "Eher kalt", roh: true, nurWenn: "warm oder|eher kalt", stand: { richtung: "kalt" }, merke: "kalt_nochmal" },
    { du: "mach doch mal lieber bis 15 grad", roh: true, stand: { mindestGrad: 15 } },
    { du: "Mit Flug", roh: true, stand: { flug: true } },
    { du: "Gerne der nächste von meinem zuhause", roh: true, stand: { flugAbEgal: true } },
    { du: "ich wohne in Saarbrücken", roh: true, stand: { flugAb: "Frankfurt" }, merke: "saarbruecken" },
    { du: "icih will busniess fliegen", roh: true, nurWenn: "Klasse", stand: { flugKlasse: "business" } },
    { du: "Auf Hotels festlegen", nurWenn: "nur bei Hotels gibt", stand: { typ: "hotel" }, merke: "verpflegung_art" },
    { du: "Halbpension", roh: true, stand: { verpflegung: "halb" }, merke: "halbpension" },
    { du: "Nur Hotels", roh: true, nurWenn: "auf Hotels eingrenzen", stand: { typ: "hotel" } },
    { du: "such bis 1400", roh: true, nurWenn: "Budget|€", stand: { maxPreis: 1400 }, merke: "budget" },
    { du: "Egal", nurWenn: "mindestens sein", stand: { bewertungEgal: true } },
    { du: "mir ist essen wichtig und vor allem der alkoohol", roh: true, nurWenn: "Bewertungen|achten", stand: { wuensche: ["essen", "getraenke"] }, merke: "wuensche" },
    { du: "Lage", roh: true, nurWenn: "noch etwas|neben", stand: { wuensche: ["essen", "getraenke", "lage"] } },
    { du: "Nein, das war's", roh: true, nurWenn: "noch etwas|weitermachen|achten", stand: { beratung: "auswahl" } },
    { du: "Alles richtig", roh: true, nurWenn: "markiere", stand: { beratung: "auswahl" } },
    { du: "Ja, such sie raus", roh: true, nurWenn: "zusammen|passt das", stand: { vorgehen: "top3" }, merke: "rundgang" },
    { du: "Worin unterscheiden sie sich?", roh: true, stand: { beratung: "auswahl" }, werkzeuge: { haus_details: { id: "__vorlage0", vergleich: "unterschiede" } }, merke: "vergleich1" },
    { du: "was ist der unterschied zwischen den dreien?", roh: true, stand: { nachricht_art: "frage" }, werkzeuge: { haus_details: { id: "__vorlage0", vergleich: "unterschiede" } }, merke: "vergleich2" },
    // Die Kasse (zweiter Teil von Bens Durchlauf)
    { du: "ok ich will das erste buchen", roh: true, freigabe: "vorbereiten", stand: {}, werkzeuge: { buchung_vorbereiten: { id: "__vorlage0", verpflegung: "halb" } }, merke: "buchen" },
    { du: "Doppelzimmer", nurWenn: "Zimmer", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0", verpflegung: "halb", zimmerTyp: "Doppelzimmer" } } },
    { du: "wie unterscheiden sich die klassen?", roh: true, nurWenn: "Klasse", stand: { nachricht_art: "frage" }, merke: "klassen" },
    { du: "icih will busniess fliegen", roh: true, nurWenn: "Klasse", stand: {}, werkzeuge: { buchung_vorbereiten: { id: "__vorlage0", flugKlasse: "business" } }, merke: "business" },
    { du: "Mit Koffer", nurWenn: "Koffer", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0" } } },
    { du: "Abends", nurWenn: "hinfliegen", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0" } } },
    { du: "Auch mit Umstieg", nurWenn: "Direktfl", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0" } } },
    { du: "Ja, such 3 raus", nurWenn: "passendsten", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0" } }, merke: "flug3" },
    { klick: "#flugSchirm [data-flug]", du: "(Flug angeklickt)", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0" } } },
    // Seit 08.12.2026 kein Haken mehr: "Soll ich die Buchung abschliessen?", dann die Pruefung
    { du: "jo mach", roh: true, nurWenn: "Soll ich die Buchung abschließen", werkzeuge: { buchung_vorbereiten: { id: "__vorlage0" } }, merke: "zusage" },
    { du: "Prüf du für mich", nurWenn: "für dich prüfen", werkzeuge: { buchung_abschliessen: {} }, merke: "abschluss" },
  ];
  // Ben, 06.12.2026, dritter Durchlauf (Kapstadt/Krabi, Familie, Flug, dann Ferienwohnungen)
  const BEN_0612C = [
    { du: "hi wie gehts?", roh: true, stand: {} },
    { du: "Ich würde gerne in eine warme Region verreisen", roh: true, stand: { richtung: "warm", nachricht_art: "antwort" } },
    { du: "gerne im winter", roh: true, stand: { jahreszeit: "winter", nachricht_art: "antwort" } },
    { du: "Februar", roh: true, nurWenn: "Monat", stand: { monat: 2, nachricht_art: "antwort" } },
    { du: "5. Februar", roh: true, nurWenn: "Tag", stand: { anreise: "2027-02-05", nachricht_art: "antwort" } },
    { du: "gerne alles ab 25 grad", roh: true, nurWenn: "Grad", stand: { mindestGrad: 25, nachricht_art: "antwort" } },
    { du: "gerne 6 nächte", roh: true, nurWenn: "lange", stand: { naechte: 6, nachricht_art: "antwort" } },
    { du: "ich, mein bruder seine Frau und deren kinder", roh: true, nurWenn: "mit|Wer", stand: { personenGesamt: 6, erwachsene: 3, kinder: 2, kinderAlter: [], nachricht_art: "antwort", unsicher: ["kinder"] } },
    { du: "3 erwachsene und 2 kinder", roh: true, nurWenn: "Wie viele Erwachsene", stand: { erwachsene: 3, kinder: 2, nachricht_art: "antwort" } },
    { du: "5", roh: true, nurWenn: "insgesamt|Wie viele", stand: { personenGesamt: 5, nachricht_art: "antwort" } },
    { du: "2 kinder", roh: true, nurWenn: "Kinder dabei", stand: { erwachsene: 3, kinder: 2, nachricht_art: "antwort" } },
    { du: "56", roh: true, nurWenn: "alt", stand: { kinderAlter: [5, 6], nachricht_art: "antwort" }, merke: "alter" },
    { du: "Ja, genau", roh: true, nurWenn: "Stimmt das|Sicherheit", stand: { kinderAlter: [5, 6], nachricht_art: "antwort", bestaetigt: true }, merke: "alter_ja" },
    { du: "Beides zeigen", roh: true, nurWenn: "Hotel", stand: { artEgal: true, nachricht_art: "antwort" } },
    { du: "Mit Flug", roh: true, nurWenn: "Flug", stand: { flug: true, nachricht_art: "antwort" } },
    { du: "Frankfurt", roh: true, nurWenn: "Flughafen", stand: { flugAb: "Frankfurt", nachricht_art: "antwort" }, merke: "fra" },
    { du: "Business", roh: true, nurWenn: "Klasse", stand: { flugKlasse: "business", nachricht_art: "antwort" }, merke: "klasse" },
    { du: "Bei beidem bleiben", nurWenn: "nur bei Hotels gibt", stand: { verpflegungEgal: true } },
    // 16.12.2026: 9000 -> 10000. Mit dem vorausgewaehlten Direktflug (Business, 5 Personen) blieben bei 9000 nur 8 Haeuser,
    // der Agent fragte zu Recht nach dem Lockern - der Rest des Nachspiels lief dann anders als Bens Aufzeichnung.
    { du: "so 10000 euro denke ich mal", roh: true, nurWenn: "Grenze|Preis", stand: { budgetGesamt: 10000, nachricht_art: "antwort" } },
    { du: "Ab 4,5", nurWenn: "Bewertungen|Mindestnote", stand: { mindestbewertung: 4.5 }, merke: "bewertung" },
    { du: "Sauberkeit", roh: true, nurWenn: "achten|Aspekte", stand: { wuensche: ["sauberkeit"], nachricht_art: "antwort" }, merke: "sauberkeit" },
    { du: "Nein, das war's", roh: true, nurWenn: "noch etwas|neben|weitermachen", stand: { nachricht_art: "antwort", beratung: "auswahl" } },
    { du: "Alles richtig", roh: true, nurWenn: "markiere", stand: { nachricht_art: "antwort", beratung: "auswahl" } },
    { du: "Lieber mehr vergleichen", roh: true, nurWenn: "passt das|zusammen", stand: { vorgehen: "selbst", nachricht_art: "antwort" } },
    { du: "5 vergleichen", roh: true, nurWenn: "Wie viele", stand: { anzahlVorschlaege: 5, nachricht_art: "antwort" }, merke: "fuenf" },
    { du: "ich sehe gerade du hast mir nur hotels rausgesucht. such mir nochmal 3 ferienwohnungen raus", roh: true, stand: { typ: "apartment", anzahlVorschlaege: 3, nachricht_art: "antwort", will_neue_auswahl: true }, werkzeuge: { suchen: { typ: "apartment" } }, merke: "fewo" },
    { du: "Ja, neu suchen", roh: true, nurWenn: "neu suchen|Soll ich", stand: { nachricht_art: "antwort", will_neue_auswahl: true }, werkzeuge: { suchen: {} } },
    { du: "Alles richtig", roh: true, nurWenn: "markiere|Stimmt es so", stand: { nachricht_art: "antwort" } },
    { du: "Ja, such sie raus", roh: true, nurWenn: "passt das|zusammen|zeigen", stand: { nachricht_art: "antwort" } },
    { du: "zeig mir wieder die hotels von vorhin", roh: true, stand: { nachricht_art: "antwort" }, werkzeuge: { fruehere_auswahl_zeigen: { welche: "die Hotels" } }, merke: "zurueck" },
  ];
  /* Tom 17.12.2026: "4,7" getippt auf die Bewertungsfrage. Die erste
     Lesung hatte 4,7, die Knopf-Lesung waehlte "Ab 4,5" (hier als Stub
     nachgespielt, auswahl: Nummer 2) - der Knopf durfte den genaueren Wert
     nicht mehr ueberschreiben. */
  const BEN_0612C_47 = [...BEN_0612C.slice(0, BEN_0612C.findIndex((x) => x.merke === "bewertung")),
    { du: "mindestens 4,7 bitte", roh: true, nurWenn: "Bewertungen|Mindestnote", stand: { mindestbewertung: 4.7, nachricht_art: "antwort" }, auswahl: { wahl: 2 }, merke: "bewertung" }];
  const nachMerke = (e, m) => e.schritte.find((s) => s.merke === m) || {};
  const agentNach = (e, m) => nachMerke(e, m).neu || "";
  const BEN_PRUEF = (e) => [
    /faq_treffer/.test(String(nachMerke(e, "feiertage_indirekt").ereig || "")) || "indirekte Feiertagsfrage nicht im FAQ nachgeschlagen: " + String(nachMerke(e, "feiertage_indirekt").ereig || "").slice(0, 160),
    !/nicht sicher verstanden/.test(agentNach(e, "feiertage_indirekt")) || "entschuldigt sich bei einer indirekten Frage",
    /art_nachgelesen/.test(String(nachMerke(e, "feiertage_indirekt").ereig || "")) || "keine zweite Lesung bei Verdacht auf eine Frage",
    nachMerke(e, "sommer").monat == null || "Sommer wurde Monat " + nachMerke(e, "sommer").monat,
    /monat|juni|juli|august/i.test(agentNach(e, "sommer")) || "fragt nach Sommer nicht nach dem Monat",
    !/Juli merke/i.test(e.chat) || "Juli gemerkt",
    (!/keine Region|kühlsten|ausgeschlossen|fallen weg/.test(agentNach(e, "kalt")) || /\d+ Grad/.test(agentNach(e, "kalt"))) || "Regionen ohne Gradzahl",
    e.profil.typ === "hotel" || "Typ " + e.profil.typ,
    (e.profil.erwachsene === 2 && e.profil.kinder === 1) || `Reisende ${e.profil.erwachsene}/${e.profil.kinder}`,
  ];
  const jahr = (() => { const h = new Date(); return h.getMonth() === 11 && h.getDate() <= 21 ? h.getFullYear() : null; })();
  const BEN0612_PRUEF = (e) => [
    // Jahr: am 06.12. ist "Dezember, am 27." der 27.12. DIESES Jahres
    // Seit 09.12.2026 (G16, Ben: "nach Weihnachten ... den 26."): ab dem 25. gezaehlt, Ansage mit Wochentag und Jahr
    jahr == null || String(e.profil.von || "").startsWith(`${jahr}-12-26`) || "Reisedatum " + e.profil.von,
    /erste Weihnachtstag ist der 25\. Dezember/.test(e.chat) && /26\. Dezember 20\d\d/.test(e.chat) || "Weihnachten nicht gerechnet angesagt",
    !nachMerke(e, "tag_nochmal").du || "Tag nach Weihnachten noch einmal gefragt",
    !nachMerke(e, "kalt_nochmal").du || "nach 'maximal 17 grad' noch einmal warm/kalt gefragt",
    /Von Saarbrücken aus ist Frankfurt/.test(e.chat) || "Flughafen nicht wiedergegeben",
    /Verpflegung nur bei Hotels gibt/.test(e.chat) || "Verpflegungsfrage nicht als Hotelfrage gestellt",
    !/AGENT:.*\S \| \S/.test(e.chat) || "Knopfzeile im Chat",
    !/Budget [\d.]+ € gesamt statt/.test(e.chat) || "roher Aenderungssatz",
    e.phasen.some((x) => /Sieht die (Liste mit deinen Wünschen|geänderte Liste) durch/.test(x)) || "keine Durchsicht nach Aenderung",
    e.ereignisse.includes("wiederholung_gefragt") || "derselbe Vergleich ohne Rueckfrage wiederholt",
    // Kasse
    /* Ohne Flugempfehlung (16.12.2026): keine Flugfragen, keine drei Vorschlaege,
       die Vorauswahl wird uebernommen. Mit STELLSCHRAUBEN.flugEmpfehlung = true galten:
       /Jetzt suchen wir den passenden Flug/ (Einleitung), "flugfenster_vor_fragen",
       /Soll ich dir die 3 passendsten/. */
    !/Jetzt suchen wir den passenden Flug|Soll ich dir die 3 passendsten/.test(e.chat) || "alter Flugablauf",
    e.ereignisse.some((x) => /^flug_uebernommen/.test(x)) || "Vorauswahl nicht uebernommen",
    !/Gästenote|Das sind die Unterschiede|So unterscheiden sie sich/.test(agentNach(e, "klassen")) || "Klassenfrage mit Hotelvergleich beantwortet",
    e.profil.flugKlasse === "business" || "Flugklasse " + e.profil.flugKlasse,
    !/Hinweis zur Studie an/.test(e.chat) || "Agent bittet noch um den Haken",
    /Deine Kontaktdaten sind aus deinem Profil schon eingetragen\. Soll ich die Buchung abschließen\?/.test(e.chat) || "nicht gefragt, ob abgeschlossen werden soll",
    /Alles ist eingetragen\. Möchtest du selbst noch einmal alles prüfen, oder soll ich die Angaben für dich prüfen\?/.test(e.chat) || "Abschlussfrage ohne Pruefangebot",
    /Ich gehe die Angaben Punkt für Punkt durch[\s\S]*Unterkunft[\s\S]*Gesamtpreis[\s\S]*Alles passt/.test(e.chat) || "vor dem Abschluss nicht sichtbar geprueft",
    e.ereignisse.includes("gebucht") || "nicht gebucht",
    // 17.12.2026 (Tom): alle Haeuser haben Halbpension - gleiche Zahl, kein Satz dazu
    !/Das ändert nichts an der Liste/.test(agentNach(e, "halbpension")) || "Zahl-Satz nach Halbpension",
  ];
  const BEN0612C_PRUEF = (e) => [
    JSON.stringify(e.profil.kinderAlter) === "[5,6]" || "Kinderalter " + JSON.stringify(e.profil.kinderAlter),
    !/alt sind/i.test(agentNach(e, "alter_ja")) || "Kinderalter nach Bestaetigung noch einmal gefragt",
    !/AGENT:.*\S \| \S|CHIPS/.test(e.chat) || "Knopfzeile im Chat",
    e.ereignisse.includes("flug_in_maske") || "Flug nicht in der Suchmaske eingestellt",
    /Klasse/.test(agentNach(e, "fra")) || "Klasse nicht in der Beratung gefragt",
    e.profil.flugKlasse === "business" || "Klasse " + e.profil.flugKlasse,
    Number(e.profil.mindestbewertung) === 4.5 || "Mindestbewertung " + e.profil.mindestbewertung,
    // 22.12.2026 (Tom): keine Wunsch-Stichprobe mehr vor der Vorlage
    !e.ereignisse.includes("stichprobe_start") || "Stichprobe laeuft noch",
    !/So unterscheiden sie sich|Das sind die Unterschiede/.test(agentNach(e, "fuenf")) || "Vergleich auf '5 vergleichen'",
    !e.ereignisse.includes("schleife_aufgefangen") || "Schleife",
    e.ereignisse.includes("auswahl_zurueck") || "nicht zur frueheren Auswahl zurueck",
    // 17.12.2026: Ein Bewertungs-Wunsch stellt keine Filter neu ein und sagt nichts zur Zahl
    !/(^|,)suche(,|$)/.test(String(nachMerke(e, "sauberkeit").ereig || "")) || "Suche nach 'Sauberkeit': " + String(nachMerke(e, "sauberkeit").ereig || "").slice(0, 200),
    !/Das ändert nichts an der Liste/.test(agentNach(e, "sauberkeit")) || "Zahl-Satz nach Sauberkeit",
    // 17.12.2026: Der Budgetsatz kommt nicht einen Zug zu spaet (nach der Note) mit deren Rueckgang
    !/Mit [\d.]+ € für/.test(agentNach(e, "bewertung")) || "Budgetsatz erst nach der Note: " + agentNach(e, "bewertung").slice(0, 120),
    /Jetzt noch \d+ (Unterkünfte |Häuser |Hotels |Ferienwohnungen )?statt \d+/.test(agentNach(e, "bewertung")) || "keine neue Zahl nach der Note: " + agentNach(e, "bewertung").slice(0, 160),
  ];
  const SZENEN = {
    ben0612c: { s: BEN_0612C, ok: BEN0612C_PRUEF },
    ben0612c_47: { s: BEN_0612C_47, ok: (e) => [
      JSON.stringify(e.profil.kinderAlter) === "[5,6]" || "Kinderalter " + JSON.stringify(e.profil.kinderAlter),
      /knopf_vom_modell/.test(String(nachMerke(e, "bewertung").ereig || "")) || "Knopf-Lesung nicht nachgespielt: " + String(nachMerke(e, "bewertung").ereig || "").slice(0, 200),
      Number(e.profil.mindestbewertung) === 4.7 || "Mindestbewertung " + e.profil.mindestbewertung + " statt 4,7",
      !/chip_vor_modell/.test(String(nachMerke(e, "bewertung").ereig || "")) || "Knopf ueberschreibt das Modell",
    ] },
    ben0612: { s: BEN_0612, filter: { gesamtMax: 3000 }, ok: BEN0612_PRUEF },
    ben0612_zweitlesung: { s: BEN_0612, filter: { gesamtMax: 3000 }, mitZweit: true, ok: BEN0612_PRUEF },
    ben0412_leer: { s: BEN_0412, ok: (e) => [...BEN_PRUEF(e), !/Strandhotel/.test(e.chat) || "Strandhotel ohne Grund"] },
    ben0412_filter: { s: BEN_0412, filter: { categories: ["strand"] },
      ok: (e) => [...BEN_PRUEF(e), (!/Strandhotel/.test(agentNach(e, "hotels")) || /Bevor ich suche/.test(e.chat)) || "Strandhotel ohne Rueckfrage", !(e.seiteFilter.kat || []).includes("strand") || /Ja, beibehalten/.test(e.chat) || "Strandhotel still auf der Seite"] },
    ben0412_zweitlesung: { s: BEN_0412, mitZweit: true, ok: (e) => BEN_PRUEF(e) },
  };
  const initDrehbuch = () => {
    let S = null;
    try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null"); } catch { S = null; }
    if (!S) return;
    const id = () => "call_" + Math.random().toString(36).slice(2, 10);
    const ruf = (name, args) => ({ text: "", chips: [], tool_calls: [{ id: id(), type: "function", function: { name, arguments: JSON.stringify(args || {}) } }], verbrauch: null, dauer: null });
    window.__voyaraDrehbuch = {
      async agent(nachrichten, werkzeuge, st, pflicht) {
        await new Promise((f) => setTimeout(f, 60));
        try { S = JSON.parse(localStorage.getItem("__drehbuchSkript") || "null") || S; } catch { /* alt */ }
        let iu = -1;
        for (let i = nachrichten.length - 1; i >= 0; i--) if (nachrichten[i].role === "user") { iu = i; break; }
        const du = iu >= 0 ? String(nachrichten[iu].content || "") : "";
        const schritt = S.find((x) => x.du === du) || {};
        const gerufen = nachrichten.slice(iu + 1).filter((m) => m.role === "assistant" && m.tool_calls).flatMap((m) => m.tool_calls.map((t) => t.function.name));
        const ersetzeV = (args) => { const K = typeof Kern !== "undefined" ? Kern : null; const v = K?.lauf && typeof Werkzeugkasten !== "undefined" && Werkzeugkasten.vorlageSichtbar ? Werkzeugkasten.vorlageSichtbar(K.lauf) : (K?.lauf?.letzteVorlage || []); return JSON.parse(JSON.stringify(args || {}).replace(/"__vorlage0"/g, JSON.stringify(v[0] || ""))); };
        const standArgs = schritt.roh ? { ...(schritt.stand || {}) } : { nachricht_art: "antwort", frage_beantwortet: "ja", ...(schritt.stand || {}) };
        if (typeof pflicht === "string" && pflicht) return ruf(pflicht, pflicht === "stand_merken" ? standArgs : ersetzeV((schritt.werkzeuge || {})[pflicht] || {}));
        if (!gerufen.includes("stand_merken")) return ruf("stand_merken", standArgs);
        // "__vorlage0": das erste vorgelegte Haus (die echte id kennt das Skript vorher nicht)
        for (const [name, args] of Object.entries(schritt.werkzeuge || {})) if (!gerufen.includes(name)) return ruf(name, ersetzeV(args));
        let text = schritt.text || null;
        if (!text) {
          const lt = [...nachrichten].reverse().find((m) => m.role === "tool");
          let als = "";
          try { als = JSON.parse(lt?.content || "{}").alsNaechstes || ""; } catch { als = ""; }
          const m = String(als).match(/So wuerde der Chat sie stellen: "(.*?)" Du darfst/);
          text = m ? m[1] : "Alles klar.";
        }
        return { text, chips: [], tool_calls: [], verbrauch: null, dauer: null };
      },
      // Auswahl-Lesung (08.12.2026): das Modell liest wie der Kern; die echte Lesung misst auswahl-satztest.cjs
      async nachlesen(k) { const s = S.find((x) => x.du === k.antwort); if (k?.thema === "art") return s?.art || null; if (k?.thema === "auswahl") return s?.auswahl !== undefined ? s.auswahl : (k.gegenprobe ? { wahl: k.gegenprobe } : null); return (localStorage.getItem("__drehbuchZweit") && s?.zweit) || null; },
      async text() { return { text: "", chips: [], verbrauch: null }; },
    };
  };
  const namen = Object.keys(SZENEN);
  const browser = page.context().browser();
  const aus = {};
  const einer = async (name) => {
    const sz = SZENEN[name];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage(); const fehler = [];
    pg.on("pageerror", (e) => fehler.push(e.message.slice(0, 120)));
    await ctx.addInitScript(initDrehbuch);
    const weg = () => pg.evaluate(() => { document.querySelector(".einstieg")?.remove(); document.body.classList.remove("startschirm-offen"); }).catch(() => {});
    const ruhe = async () => { let r = 0; for (let i = 0; i < 720; i++) { await pg.waitForTimeout(250); let s = false; try { s = await pg.evaluate(() => typeof Kern !== "undefined" && !Kern.laeuft && !Kern.lauf?.ausstehend && document.readyState === "complete" && !(Kern.rahmenZiel && Date.now() - Kern.rahmenZiel.t < 5000)); } catch { s = false; } r = s ? r + 1 : 0; if (r >= 6) return true; } return false; };
    const skript = sz.s.map((x) => ({ ...x }));
    const speichern = () => pg.evaluate((s) => { localStorage.setItem("__drehbuchSkript", JSON.stringify(s.list)); localStorage.setItem("__drehbuchZweit", s.zweit ? "1" : ""); }, { list: skript, zweit: !!sz.mitZweit });
    let haengt = false;
    const schritte = [];
    try {
      await pg.goto(BASIS + "index.html?zugang=" + ARM);
      await pg.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
      await speichern();
      if (sz.filter) await pg.evaluate((f) => sessionStorage.setItem("voyara_filter", JSON.stringify(f)), sz.filter);
      await pg.goto(BASIS + "index.html?zugang=" + ARM + "&t=2"); await pg.waitForTimeout(1300); await weg(); await ruhe();
      for (const schritt of skript) {
        if (schritt.nurWenn) {
          const letzte = await pg.evaluate(() => { const v = (Kern.lauf.verlauf || []).filter((n) => n.rolle === "bot"); return v.length ? String(v[v.length - 1].text || "") : ""; }).catch(() => "");
          if (!new RegExp(schritt.nurWenn, "i").test(letzte)) continue;
        }
        if (schritt.chip != null) {
          const c = await pg.evaluate(() => Kern.lauf.chips || []);
          schritt.du = c[schritt.chip] || "Ja"; await speichern();
        }
        // Freigabe wie im echten Durchlauf (dort stieg sie auf der Hausseite durch "buchen")
        if (schritt.freigabe) await pg.evaluate((f) => { Kern.lauf.freigabe = f; Kern.sichern(); }, schritt.freigabe).catch(() => {});
        const vorher = await pg.evaluate(() => (Kern.lauf.verlauf || []).length).catch(() => 0);
        const protVorher = await pg.evaluate(() => (Kern.lauf.protokoll || []).length).catch(() => 0);
        const t0 = Date.now();
        if (schritt.klick) {
          // Ein Klick der Person statt einer Nachricht (z. B. eine Flugkarte)
          try { await pg.locator(schritt.klick).first().click({ timeout: 5000 }); } catch { /* nicht da */ }
        } else {
          try { await pg.evaluate((t) => { Kern.eingabe(t); return true; }, schritt.du); } catch { /* Seitenwechsel */ }
        }
        await pg.waitForTimeout(400); if (!(await ruhe())) haengt = "bei: " + schritt.du; await weg();
        const z = await pg.evaluate((v) => ({ monat: Kern.lauf.profil?.monat ?? null, neu: (Kern.lauf.verlauf || []).slice(v).filter((n) => n.rolle === "bot").map((n) => n.text).join(" | ") }), vorher).catch(() => ({}));
        const ereig = await pg.evaluate((v) => (Kern.lauf.protokoll || []).slice(v).map((x) => x.ereignis).filter((x) => !["phase", "verlauf_geflickt", "schritte_abgelegt"].includes(x)).join(","), protVorher).catch(() => "");
        schritte.push({ du: schritt.du, merke: schritt.merke, ms: Date.now() - t0, ereig, ...z });
      }
      const e = await pg.evaluate(() => ({ profil: Kern.lauf.profil, url: location.pathname,
        seiteFilter: typeof state !== "undefined" ? { kat: [...(state.categories || [])], typ: state.type, sterne: [...(state.stars || [])], boards: [...(state.boards || [])], amen: [...(state.amenities || [])], minRating: state.minRating, maxBeach: state.maxBeach, gesamtMax: state.gesamtMax, priceMax: state.priceMax,
          regler: (() => { const r = document.getElementById("fGesamt"); return r ? { min: r.min, max: r.max, wert: r.value } : null; })(), karten: document.querySelectorAll(".result-card").length } : {},
        nichtGesetzt: Kern.lauf.nichtGesetzt || null,
        ereignisse: (Kern.lauf.protokoll || []).map((x) => x.ereignis),
        phasen: (Kern.lauf.protokoll || []).filter((x) => x.ereignis === "phase").map((x) => x.text),
        werkzeugEnde: (Kern.lauf.gespraech || []).slice(-14).map((n) => `${n.role}: ${n.tool_calls ? n.tool_calls.map((t) => t.function.name + " " + t.function.arguments).join(";") : String(n.content || "").slice(0, 220)}`),
        vorlage: Kern.lauf.letzteVorlage || null,
        auswahlen: (Kern.lauf.auswahlen || []).map((a) => `${a.typ}:${(a.ids || []).length}`),
        umAnzahl: (() => { const pr = Kern.lauf.protokoll || []; const i = pr.map((x) => x.ereignis).lastIndexOf("anzahl_gewaehlt"); return i < 0 ? [] : pr.slice(i, i + 14).map((x) => JSON.stringify(x).slice(0, 260)); })(),
        // Zeitstempel ab der letzten Suche vor dem Rundgang - zum Messen der Zugdauer
        zeiten: (() => { const pr = Kern.lauf.protokoll || []; const i = pr.map((x) => x.ereignis).lastIndexOf("rundgang_start"); if (i < 0) return []; let j = i; while (j > 0 && pr[j].ereignis !== "zugdauer") j--; const t0 = pr[j]?.t || pr[i].t; return pr.slice(j + 1).filter((x) => ["phase", "rundgang_start", "rundgang_ueber_liste", "rundgang_fertig", "suche", "bewertungen_gelesen", "zugdauer", "haus_ueberflogen"].includes(x.ereignis)).slice(0, 40).map((x) => `${((x.t - t0) / 1000).toFixed(1)}s ${x.ereignis} ${x.text || x.naechstes || x.ms || ""}`); })(),
        dauer: (Kern.lauf.protokoll || []).filter((x) => x.ereignis === "zugdauer").map((x) => [x.ms, x.text]),
        bloecke: (Kern.lauf.verlauf || []).filter((n) => n.rolle === "schritte").map((n) => (n.schritte || []).map((z) => z.text)),
        chat: (Kern.lauf.verlauf || []).filter((n) => n.rolle !== "schritte").map((n) => `${n.rolle === "user" ? "DU" : "AGENT"}: ${String(n.text || "")}`).join("\n") }));
      e.schritte = schritte;
      const verstoss = sz.ok(e).filter((x) => x !== true);
      if (/undefined|\bNaN\b|\[object/.test(e.chat)) verstoss.push("undefined im Chat");
      if (haengt) verstoss.push("haengt " + haengt); if (fehler.length) verstoss.push("Skriptfehler: " + fehler[0]);
      aus[name] = { verstoss, werkzeugEnde: e.werkzeugEnde, vorlage: e.vorlage, zeiten: e.zeiten, seite: e.seiteFilter, nichtGesetzt: e.nichtGesetzt, chat: e.chat, auswahlen: e.auswahlen, umAnzahl: e.umAnzahl, schritte: schritte.map((s) => `${(s.ms / 1000).toFixed(1)}s ${s.du} -> ${String(s.neu || "").slice(0, 160)}  [${String(s.ereig || "").slice(0, 300)}]`), dauer: e.dauer, bloecke: e.bloecke };
    } catch (e) { aus[name] = { verstoss: ["Abbruch " + e.message.slice(0, 160)] }; }
    await ctx.close();
  };
  await Promise.all(namen.map(einer));
  const schlecht = namen.filter((n) => aus[n].verstoss.length);
  return JSON.stringify({ arm: ARM, gesamt: namen.length, gut: namen.length - schlecht.length, schlecht: schlecht.map((n) => ({ n, ...aus[n] })), alle: Object.fromEntries(namen.map((n) => [n, aus[n].schritte])), diag: Object.fromEntries(namen.map((n) => [n, { seite: aus[n].seite, nichtGesetzt: aus[n].nichtGesetzt, zeiten: aus[n].zeiten, bloecke: aus[n].bloecke }])) }, null, 1);
}
