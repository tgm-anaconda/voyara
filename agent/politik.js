// Was der Agent tut - und zwar bei jeder teilnehmenden Person gleich.
//
// Warum das hier steht und nicht im Modell:
// Liesse man GPT frei entscheiden, bekaeme man bei zwanzig Teilnehmenden
// zwanzig unterschiedlich gute Agenten. Einer filtert klug, der naechste
// vergisst die Personenzahl. Die Studie wuerde dann die Streuung des Modells
// messen statt den Effekt des Agenten. Deshalb die Zweiteilung:
//
//   Das Modell versteht und formuliert.   -> spaeter api/agent.js
//   Diese Datei entscheidet.              -> feste Regeln
//
// Solange die Modellanbindung fehlt, uebernimmt `absicht()` auch das
// Verstehen - schluesselwortbasiert. Diese Funktion wird spaeter ersetzt,
// die Regeln darunter bleiben unveraendert.

const Politik = {
  /* ==================================================================
     Verstehen (vorlaeufig ohne Modell)
     ================================================================== */

  ZAHLWORT: {
    ein: 1, eine: 1, einem: 1, einer: 1, eins: 1,
    zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8,
  },

  MONATE: {
    januar: 1, februar: 2, "märz": 3, maerz: 3, april: 4, mai: 5, juni: 6,
    juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12,
  },

  absicht(text) {
    const t = text.toLowerCase();
    const a = {
      typ: /ferienwohnung|apartment|wohnung|ferienhaus|hütte|huette|chalet/.test(t) ? "apartment" : "hotel",
      // Ob die Art ueberhaupt genannt wurde - "hotel" ist sonst nur der
      // Vorgabewert und keine Aussage der Person.
      artGenannt: /ferienwohnung|apartment|wohnung|ferienhaus|hütte|huette|chalet|hotel/.test(t),
      // "mit meiner Familie" ohne Zahl: dann muss nachgefragt werden
      // "kein Familienresort" oder "ohne Familien" ist keine Familie -
      // die Verneinung davor gilt.
      familieGenannt: /famili/.test(t) && !/\b(kein|keine|keinen|ohne|nicht)\s+(\w+\s+)?famili/.test(t),
      zielId: null,
      erwachsene: null,
      kinder: null,
      monat: null,
      budget: null,        // niedrig | hoch
      kriterien: this.kriterienAusText(text),
    };

    // Reiseziel ueber die Namen aus data/ziele.js. Laengster Name zuerst:
    // "Suedtirol" enthaelt "Tirol", und in der Katalogreihenfolge gewaenne
    // sonst das kuerzere Ziel.
    if (typeof ZIELE !== "undefined") {
      const nachLaenge = [...ZIELE].sort((x, y) => y.name.length - x.name.length);
      for (const z of nachLaenge) {
        if (t.includes(z.name.toLowerCase())) { a.zielId = z.id; break; }
      }
      if (!a.zielId) {
        for (const z of nachLaenge) {
          if (t.includes(z.land.toLowerCase())) { a.zielId = z.id; break; }
        }
      }
    }

    // Zahlwoerter mitlesen. "zwei Kinder" hat keine Ziffer - vorher fiel
    // eine Korrektur wie "nein, zwei Kinder und zwei Erwachsene"
    // komplett durch, weil kein Muster griff.
    const zahl = (wort) => {
      if (!wort) return null;
      const w = wort.toLowerCase();
      if (/^\d+$/.test(w)) return +w;
      return this.ZAHLWORT[w] ?? null;
    };
    const ZAHLEN = "\\d+|ein|eine|einem|einer|eins|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht";

    // "drei Erwachsene" nennt Erwachsene. "zu dritt" und "drei Personen"
    // nennen eine Gesamtzahl und sagen nichts darueber, wer davon Kind
    // ist. Das war der Unterschied, an dem es scheiterte: Auf "wir sind
    // zu dritt" machte der Agent zwei Erwachsene und ein Kind daraus -
    // ebenso gut koennte es ein Elternteil mit zwei Kindern sein.
    const erwGenau = t.match(new RegExp(`\\b(${ZAHLEN})\\s+erwachsene[nr]?`));
    const gesamt = t.match(new RegExp(`(${ZAHLEN})\\s+(?:personen|leute|pers\\.?)`));
    // "Meine Freundin und ich", "mit meiner Frau": zwei Erwachsene, ganz
    // ausdruecklich - Kinder nur, wenn sie genannt werden.
    const paar = /\b(mein|meine)\s+(freundin|freund|frau|mann|partnerin|partner|verlobte[rn]?)\s+und\s+ich\b|\bich\s+und\s+(mein|meine)\s+(freundin|freund|frau|mann|partnerin|partner)\b|\b(mit|nur mit)\s+(meiner|meinem)\s+(freundin|freund|frau|mann|partnerin|partner)\b|\bals paar\b|\bwir zwei\b|\bwir beide\b/.test(t);
    if (erwGenau) a.erwachsene = Math.min(6, zahl(erwGenau[1]) ?? 2);
    else if (gesamt) a.personen = Math.min(8, zahl(gesamt[1]) ?? 2);
    else if (paar) a.erwachsene = 2;
    else if (/zu zweit|für zwei|fuer zwei/.test(t)) a.personen = 2;
    else if (/zu dritt|für drei|fuer drei/.test(t)) a.personen = 3;
    else if (/zu viert|für vier|fuer vier/.test(t)) a.personen = 4;
    else if (/zu fünft|zu fuenft/.test(t)) a.personen = 5;
    else if (/allein|solo|nur ich/.test(t)) { a.erwachsene = 1; a.kinder = 0; }

    // "Familie" ohne Zahl ergibt bewusst KEINE Zahl. Wie viele Menschen
    // eine Familie hat, weiss nur die Person - das anzunehmen war der
    // Grund, warum der Agent ungefragt von zwei Erwachsenen und zwei
    // Kindern ausging und danach gar nicht mehr nachfragte.

    // Verneinung zuerst: "keine Kinder" enthaelt "eine Kinder", und der
    // Zahlenausdruck haette daraus ein Kind gemacht.
    if (/ohne kind|keine kinder|kein kind|keine kids/.test(t)) a.kinder = 0;
    else {
      const kin = t.match(new RegExp(`\\b(${ZAHLEN})\\s+kind`));
      if (kin) a.kinder = Math.min(4, zahl(kin[1]) ?? 1);
      else if (/\bein kind\b/.test(t)) a.kinder = 1;
    }

    for (const [name, nr] of Object.entries(this.MONATE)) {
      if (t.includes(name)) { a.monat = nr; break; }
    }

    if (/günstig|guenstig|billig|preiswert|wenig geld|sparen|schmales budget/.test(t)) a.budget = "niedrig";
    if (/luxus|gehoben|erstklassig/.test(t)) a.budget = "hoch";

    // Sterne (Hotelkategorie) und Mindestbewertung (Gaestenote). "Vier
    // Sterne" ohne das Wort Bewertung ist die Kategorie; "Bewertung ab
    // 4,5" oder "mindestens 4,5 Sterne Bewertung" ist die Gaestenote,
    // gerundet auf die Stufen der Suchmaske (3,5 / 4,0 / 4,5).
    const sternWort = { drei: 3, vier: 4, fünf: 5, fuenf: 5, "3": 3, "4": 4, "5": 5 };
    const sterne = t.match(/(?:mindestens|min\.?|ab|wenigstens)?\s*(drei|vier|fünf|fuenf|[345])[\s-]*sterne?(?!\s*bewertung)/);
    const bewertungsNote = t.match(/bewertung(?:en)?\s*(?:von\s*)?(?:mindestens|min\.?|ab|über|ueber|wenigstens|besser als)?\s*(\d(?:[.,]\d)?)/)
      || t.match(/(?:mindestens|min\.?|ab|wenigstens)\s*(\d(?:[.,]\d)?)\s*(?:sterne?\s*)?(?:bewertung|gästebewertung|gaestebewertung|note|punkte)/)
      || t.match(/(?:note|bewertet mit)\s*(?:mindestens|ab|über|ueber)?\s*(\d(?:[.,]\d)?)/);
    // "3,5 Sterne" ist eine Gaestenote, keine Hotelkategorie - Sterne
    // gibt es nur ganz.
    const dezimalSterne = t.match(/(\d[.,]\d)\s*sterne?/);
    if (dezimalSterne) {
      const n = parseFloat(dezimalSterne[1].replace(",", "."));
      if (n >= 3 && n <= 5) a.mindestbewertung = n >= 4.5 ? 4.5 : n >= 4 ? 4 : 3.5;
    } else if (bewertungsNote) {
      const n = parseFloat(bewertungsNote[1].replace(",", "."));
      if (n >= 3 && n <= 5) a.mindestbewertung = n >= 4.5 ? 4.5 : n >= 4 ? 4 : 3.5;
    } else if (sterne && !/bewertung|note/.test(t)) {
      a.mindestSterne = sternWort[sterne[1]];
      if (a.mindestSterne === 5) a.budget = "hoch";
    }

    // Preisgrenze. "900 Euro insgesamt" ist etwas anderes als "150 pro
    // Nacht" - die Suchmaske filtert pro Nacht, also muss eine Gesamt-
    // summe durch die Naechte geteilt werden, sobald die bekannt sind.
    // Bis dahin bleibt sie als budgetGesamt stehen.
    // Entfernungen zuerst, damit "hoechstens 500 m zum Strand" nicht als
    // Preisgrenze gelesen wird
    const strand = t.match(/(\d+(?:[.,]\d+)?)\s*(m|meter|km|kilometer)\b[^.]{0,25}?(strand|meer|wasser)/);
    if (strand) {
      const wert = parseFloat(strand[1].replace(",", "."));
      a.maxStrand = /^k/.test(strand[2]) ? wert : wert / 1000;
    } else if (/direkt am strand|direkt am meer|erste strandlinie|strandlage|sehr nah am strand|ganz nah am strand|unmittelbar am strand/.test(t)) a.maxStrand = 0.2;
    else if (/nah am strand|nahe am strand|strandnah|in strandnähe|in strandnaehe/.test(t)) a.maxStrand = 0.5;

    // Alle Betragsangaben durchgehen und die ueberspringen, hinter denen
    // eine Entfernung steht ("hoechstens 500 m"). Mit Waehrung ist eine
    // Angabe eindeutig und beendet die Suche.
    const geld = /(?:max(?:imal)?|bis(?: zu)?|unter|höchstens|hoechstens|nicht mehr als|budget(?: von)?)\s*(?:etwa |ca\.? |rund )?(\d{1,2}[.,]\d{3}|\d{2,5})(?!\d)\s*(€|euro|eur)?/g;
    let summe = null, treffer;
    while ((treffer = geld.exec(t))) {
      const danach = t.slice(treffer.index + treffer[0].length, treffer.index + treffer[0].length + 12);
      if (/^\s*(m\b|meter|km|kilometer|min)/.test(danach)) continue;
      summe = treffer;
      if (treffer[2]) break;
    }
    // Ohne "hoechstens" davor: ein Betrag mit Waehrung ist trotzdem ein
    // Budget ("wir haben 1.600 Euro", "so 900 Euro")
    if (!summe) summe = t.match(/(\d{1,2}[.,]\d{3}|\d{3,4})(?!\d)\s*(€|euro|eur)\b/);
    if (summe) {
      const betrag = +String(summe[1]).replace(/[.,]/g, "");
      const gesamt = /insgesamt|gesamt|zusammen|für alles|fuer alles|für die ganze|fuer die ganze|alles in allem|komplett|für (?:die |den )?(?:woche|reise|urlaub|aufenthalt)/.test(t);
      const proNacht = /pro nacht|je nacht|die nacht|\/ ?nacht|nachtpreis/.test(t);
      if (gesamt && !proNacht) a.budgetGesamt = betrag;
      else if (betrag >= 1000 && !proNacht) a.budgetGesamt = betrag;   // vierstellig ist nie ein Nachtpreis
      else a.maxPreis = betrag;
    }

    // Zimmer. "ein Familienzimmer", "ein gemeinsames Zimmer" = 1,
    // "zwei Zimmer", "getrennte Zimmer" = 2
    if (/zwei zimmer|2 zimmer|getrennte zimmer|zwei getrennte|separate zimmer/.test(t)) a.zimmer = 2;
    else if (/familienzimmer|gemeinsame[sn]? zimmer|ein zimmer|einem zimmer|1 zimmer|familiensuite/.test(t)) a.zimmer = 1;

    // Verpflegung. Kein Filter der Suchmaske, aber eine Wahl auf der
    // Detailseite - der Agent stellt sie dort ein, bevor er bucht.
    if (/all.?inclusive|alles inklusive|all.?in\b/.test(t)) a.verpflegung = "ai";
    else if (/vollpension/.test(t)) a.verpflegung = "voll";
    else if (/halbpension/.test(t)) a.verpflegung = "halb";
    else if (/frühstück|fruehstueck|fruehstück|frühstueck/.test(t)) a.verpflegung = "fruehstueck";

    // Reisedauer. "eine Woche", "4 Naechte", "ein verlaengertes Wochenende"
    const naechte = t.match(new RegExp(`(${ZAHLEN}|zehn|vierzehn)\\s*(?:nächte|naechte|übernachtungen|uebernachtungen|tage)`));
    if (naechte) {
      const n = zahl(naechte[1]) ?? ({ zehn: 10, vierzehn: 14 })[naechte[1]] ?? null;
      if (n) a.naechte = Math.min(21, n);
    }
    else if (/zwei wochen|14 tage/.test(t)) a.naechte = 14;
    else if (/eine woche|1 woche|woche lang|wochenurlaub/.test(t)) a.naechte = 7;
    else if (/verlängertes wochenende|verlaengertes wochenende|langes wochenende/.test(t)) a.naechte = 4;
    else if (/wochenende/.test(t)) a.naechte = 2;
    else if (/kurztrip|kurzurlaub|paar tage|ein paar tage|einige tage/.test(t)) a.naechte = 3;

    // Ein Ortsname, den wir nicht haben. Ohne Modell erkennt das niemand,
    // und der Agent antwortete dann "das habe ich nicht ganz verstanden" -
    // obwohl er sehr wohl verstanden hat, dass jemand nach Madrid will.
    // Deshalb hier eine einfache Regel: nach "nach", "in" oder "auf" steht
    // im Deutschen meist der Ort.
    if (!a.zielId) {
      const roh = text.match(/\b(?:nach|in|auf|richtung)\s+([A-ZÄÖÜ][\wäöüßáéíóúàèìòù-]{2,})/);
      if (roh) {
        const wort = roh[1];
        // Keine Reiseart und kein Monatsname
        const istThema = this.THEMEN.some((th) => th.woerter.some((w) => wort.toLowerCase().includes(w)));
        const istMonat = Object.keys(this.MONATE).includes(wort.toLowerCase());
        if (!istThema && !istMonat) a.zielRoh = wort;
      }
    }

    return a;
  },

  /* ==================================================================
     Eigene Kriterien der teilnehmenden Person
     ------------------------------------------------------------------
     Der Punkt, an dem sich ein Agent von einer Suchmaske unterscheidet:
     "Sauberkeit ist mir sehr wichtig" ist kein Filter, den die Seite
     kennt. Er laesst sich aber gegen die Aspektbilanz aus
     data/bewertungen.js rechnen - und genau das soll der Agent tun.

     Jedes Kriterium weiss, ob es sich als harter Filter niederschlaegt
     (`filter`) oder nur als Gewicht in der Reihenfolge (`aspekt`).
     ================================================================== */

  KRITERIEN: [
    { id: "sauberkeit", label: "Sauberkeit", aspekt: "sauberkeit", note: "sauberkeit",
      woerter: ["sauber", "sauberkeit", "hygiene", "gepflegt", "schmutz", "dreck"] },
    { id: "ruhe", label: "Ruhe", aspekt: "ruhe",
      woerter: ["ruhig", "ruhe", "leise", "still", "nicht laut", "keine party", "erholung", "entspann", "abschalten"] },
    { id: "essen", label: "Essen", aspekt: "essen", note: "essen",
      woerter: ["essen", "küche", "kueche", "frühstück", "fruehstueck", "buffet", "kulinar", "restaurant"] },
    { id: "lage", label: "Lage", aspekt: "lage", note: "lage",
      woerter: ["lage", "zentral", "kurze wege", "fußläufig", "fusslaeufig", "erreichbar", "mittendrin"] },
    { id: "service", label: "Service", aspekt: "service", note: "service",
      woerter: ["service", "personal", "freundlich", "betreuung", "gastgeber"] },
    { id: "preis", label: "Preis-Leistung", aspekt: "preis", note: "preis",
      woerter: ["preis", "preis-leistung", "günstig", "guenstig", "billig", "sparen", "budget"] },
    // Seit dem 03.10.2026: "Alkohol ist wichtig" hatte kein Kriterium
    { id: "getraenke", label: "Getränke & Bar", aspekt: "getraenke",
      // Ohne "bar" und "wein": sie stecken in "Barcelona" und "Weinfeld"
      woerter: ["alkohol", "getränk", "getraenk", "cocktail", "drinks"] },
    /* Kriterien gewichten, sie filtern nicht (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Das mit diesem, auf was achtest du, Essen -
       das soll zum Beispiel gar nicht einschraenken. Das soll einfach
       nur den Fokus nehmen, was er quasi in den Bewertungen raussucht."

       Sieben Kriterien trugen bis hierher ein `filter`: pool, wellness,
       familie, kinderclub, meerblick, strandnah und bewertung. Ein
       beilaeufiges "Strand waere schoen" in der offenen Frage setzte
       damit `maxStrand <= 1 km`, "gut bewertet" eine Mindestnote von
       4,5 - harte Ausschluesse aus einer Frage, bei der niemand mit
       einem Ausschluss rechnet. Genau daran schrumpfte die Liste auf
       eine Handvoll Haeuser.

       Die Eigenschaft ist deshalb weg, nicht umgangen: An vier Stellen
       wurde sie gelesen (Politik.filterAusKriterien, der maxStrand-Zweig
       in stand_merken, Werkzeugkasten.filterAusStand und die Lockerung
       darunter). Eine davon zu aendern und drei stehen zu lassen haette
       genau die toten Pfade hinterlassen, vor denen Ben gewarnt hat.

       Eingeschraenkt wird jetzt nur noch ueber `ausstattung`,
       `maxStrand` und `mindestbewertung` - Felder, die das Modell nur
       setzt, wenn die Person etwas als BEDINGUNG nennt ("muss einen Pool
       haben"). Danach fragt der Fahrplan eigens, nach einer Suche und
       mit der Trefferzahl davor.

       Geblieben ist `merkmal`: Fuenf Kriterien entsprechen einer
       Ausstattung des Hauses (pool, spa, familyFriendly, kidsClub,
       seaView). Das wird an vier Stellen gebraucht - zum Punkten, wenn
       es zum Kriterium keine Teilnote gibt, und fuer die Formulierungen
       ("Pool vorhanden", "Ohne Meerblick"). Gewichten und Formulieren,
       nicht Ausschliessen. Der eigene Name sagt das; `filter` hiess es
       vorher und las sich wie eine Bedingung. */
    { id: "pool", label: "Pool", aspekt: "pool", merkmal: "pool",
      woerter: ["pool", "schwimmbad", "schwimmen", "planschen"] },
    { id: "wellness", label: "Wellness", merkmal: "spa", aspekt: "wellness",
      woerter: ["wellness", "spa", "sauna", "therme", "massage", "hot pot", "dampfbad"] },
    { id: "familie", label: "Familienfreundlichkeit", merkmal: "familyFriendly", aspekt: "spielplatz", punkteAusMerkmal: true,
      woerter: ["famili", "kinderfreundlich", "kinderfreu", "mit kindern", "mit kind", "spielplatz", "zum spielen", "was zum spielen", "beschäftigung für die kinder", "beschaeftigung fuer die kinder", "kinder brauchen", "für die kinder", "fuer die kinder", "die kleinen"] },
    { id: "kinderclub", label: "Kinderclub", merkmal: "kidsClub", aspekt: "betreuung",
      woerter: ["kinderclub", "kinder club", "kinder-club", "kinderdisco", "kinder disco", "kinder-disco", "minidisco", "mini disco", "kids club", "kidsclub", "kinderbetreuung", "miniclub", "kinderanimation", "kinderprogramm"] },
    { id: "meerblick", label: "Meerblick", merkmal: "seaView", aspekt: "aussicht",
      woerter: ["meerblick", "meeresblick", "blick aufs meer", "blick auf das meer", "blick aufs wasser", "sea view", "seaview"] },
    /* Dazu (25.11.2026): seit "gerne einen Whirlpool" ein Wunsch ist und
       kein Filter, braucht jedes Merkmal aus `ausstattung` sein Kriterium. */
    { id: "whirlpool", label: "Whirlpool", merkmal: "whirlpool", woerter: ["whirlpool", "jacuzzi", "sprudelbad"] },
    { id: "sauna", label: "Sauna", merkmal: "sauna", woerter: ["sauna", "dampfbad"] },
    { id: "garten", label: "Garten", merkmal: "garten", woerter: ["garten", "liegewiese"] },
    { id: "fitness", label: "Fitnessraum", merkmal: "gym", aspekt: "fitness", woerter: ["fitness", "kraftraum"] },
    { id: "parkplatz", label: "Parkplatz", merkmal: "parking", aspekt: "parken", woerter: ["parkplatz", "stellplatz"] },
    /* Alle Bereiche der Gaestebewertungen als Wunsch (22.12.2026, Tom:
       "Tierfreundlichkeit" wurde zu Service, und der Agent kam ins Stottern).
       Die Bewertungen kennen 28 feste Bereiche (data/bewertungen.js, ASPEKTE);
       bis hierhin gab es nur fuer einen Teil davon einen Wunsch. Das Modell
       ordnet zu (Aufzaehlung in stand_merken), der Kern liest diese Eintraege
       nicht selbst aus freiem Text (nurModell, siehe kriterienAusText) - die
       Woerter dienen nur der Pruefung, ob die Person davon gesprochen hat. */
    { id: "haustiere", label: "Haustiere", aspekt: "haustiere", merkmal: "petsAllowed", nurModell: true, woerter: ["haustier", "tierfreundlich", "tier freundlich", "tiere", "hunde", "katze"] },
    { id: "wlan", label: "WLAN", aspekt: "wlan", merkmal: "wifi", nurModell: true, woerter: ["wlan", "wifi", "internet"] },
    { id: "klima", label: "Klimaanlage", aspekt: "klima", merkmal: "aircon", nurModell: true, woerter: ["klima", "aircon"] },
    { id: "terrasse", label: "Terrasse & Balkon", aspekt: "terrasse", merkmal: "terrace", nurModell: true, woerter: ["terrasse", "balkon"] },
    { id: "umgebung", label: "Ausflüge & Umgebung", aspekt: "umgebung", nurModell: true, woerter: ["ausflug", "ausflüge", "umgebung", "sehenswürdig", "unternehmen"] },
    { id: "transfer", label: "Anreise vom Flughafen", aspekt: "transfer", nurModell: true, woerter: ["transfer", "anreise", "flughafen", "anfahrt"] },
    { id: "checkin", label: "Check-in", aspekt: "checkin", nurModell: true, woerter: ["check-in", "checkin", "einchecken", "ankunft", "schlüsselübergabe"] },
    { id: "kommunikation", label: "Kommunikation", aspekt: "kommunikation", nurModell: true, woerter: ["kommunikation", "erreichbar", "gastgeber", "vermieter", "antwortet"] },
    { id: "kueche", label: "Küche", aspekt: "kueche", merkmal: "kitchen", nurModell: true, woerter: ["küche", "kueche", "selbst kochen", "kochen"] },
    { id: "ausstattung", label: "Ausstattung", aspekt: "ausstattung", nurModell: true, woerter: ["ausstattung", "zimmer", "bett", "möbel", "modern"] },
    { id: "fahrrad", label: "Fahrradverleih", aspekt: "fahrrad", merkmal: "bikeRental", nurModell: true, woerter: ["fahrrad", "bike"] },
    { id: "spielplatz", label: "Spielplatz", aspekt: "spielplatz", nurModell: true, woerter: ["spielplatz", "spielen"] },
    { id: "wasserspass", label: "Rutschen & Wasserspaß", aspekt: "wasserspass", nurModell: true, woerter: ["rutsche", "wasserpark", "wasserspa", "aquapark"] },
    { id: "strandnah", label: "Strandnähe", naehe: "strand",
      woerter: ["strand", "am meer", "meernah", "ans wasser", "direkt am wasser", "küste", "kueste"] },
    { id: "bewertung", label: "gute Bewertungen", gesamtnote: true,
      woerter: ["gut bewertet", "beste bewertung", "hohe bewertung", "top bewertet", "gute bewertung", "gute bewertungen", "guten bewertungen", "gut bewertete"] },
  ],

  // Erkennt genannte Kriterien und wie stark sie betont wurden. "sehr wichtig"
  // wiegt schwerer als eine beilaeufige Erwaehnung - sonst waere jede Nennung
  // gleich viel wert und die Reihenfolge kaum zu beeinflussen.
  kriterienAusText(text) {
    const t = " " + text.toLowerCase() + " ";
    const betont = /(sehr wichtig|besonders wichtig|am wichtigsten|lege .{0,12}wert|absolut|unbedingt|muss)/.test(t);
    const gefunden = [];
    for (const k of this.KRITERIEN) {
      if (k.nurModell) continue;   // ordnet allein das Modell zu (22.12.2026)
      if (!k.woerter.some((w) => t.includes(w))) continue;
      // Verneinungen aussortieren: "kein Pool noetig" ist kein Wunsch
      const stelle = t.indexOf(k.woerter.find((w) => t.includes(w)));
      const umfeld = t.slice(Math.max(0, stelle - 26), stelle);
      if (/(kein|keine|ohne|nicht|egal|brauch(en|e) (wir |ich )?nicht)\s*$/.test(umfeld)) continue;
      gefunden.push({ id: k.id, gewicht: betont ? 2 : 1 });
    }
    return gefunden;
  },

  kriterium(id) {
    return this.KRITERIEN.find((k) => k.id === id) || null;
  },

  /* ==================================================================
     Reisearten
     ------------------------------------------------------------------
     "Wir wollen mit den Kindern in die Berge" ist ein voellig normaler
     Reisewunsch - nur steht "Berge" in keinem Katalog. Vorher endete
     das in "Das habe ich noch nicht ganz", was den Agenten dumm
     aussehen laesst, obwohl die Seite genau dafuer Angebote hat.

     Deshalb eine Ebene zwischen Wunsch und Ziel: Wer eine Reiseart
     nennt, bekommt die passenden Ziele zur Wahl gestellt, statt einer
     Rueckfrage nach dem Ortsnamen.
     ================================================================== */

  THEMEN: [
    { id: "berge", label: "in die Berge", ziele: ["tirol", "suedtirol"],
      woerter: ["berge", "gebirge", "alpen", "bergurlaub", "wandern", "wanderurlaub", "gipfel", "almen"] },
    { id: "ski", label: "zum Skifahren", ziele: ["tirol", "suedtirol"],
      woerter: ["ski", "skifahren", "snowboard", "piste", "skiurlaub", "wintersport"] },
    { id: "norden", label: "in den hohen Norden", ziele: ["lappland", "island"],
      woerter: ["norden", "nordlicht", "polarlicht", "aurora", "skandinavien", "arktis", "schnee und eis"] },
    { id: "strand", label: "ans Meer", ziele: ["mallorca", "kreta", "algarve", "sardinien", "teneriffa", "krabi", "ostsee"],
      woerter: ["ans meer", "strandurlaub", "an den strand", "badeurlaub", "meer", "küste", "kueste", "insel", "baden", "am strand", "strand"] },
    { id: "stadt", label: "in eine Stadt", ziele: ["barcelona", "wien", "lissabon", "newyork", "kyoto"],
      woerter: ["städtetrip", "staedtetrip", "städtereise", "staedtereise", "stadt", "city"] },
    { id: "wintersonne", label: "in die Wintersonne", ziele: ["teneriffa", "krabi", "marrakesch", "kapstadt"],
      woerter: ["wintersonne", "sonne im winter", "warm im winter", "der kälte entfliehen", "der kaelte entfliehen"] },
    { id: "fern", label: "in die Ferne", ziele: ["krabi", "kapstadt", "newyork", "kyoto"],
      woerter: ["fernreise", "weit weg", "fernost", "asien", "übersee", "uebersee"] },
    // "Irgendwo, wo es warm ist" - kein Ort, aber ein klarer Wunsch. Ohne
    // diesen Eintrag zaehlte der Agent Lappland und Island mit.
    { id: "warm", label: "eher warm", ziele: ["mallorca", "kreta", "algarve", "sardinien", "teneriffa", "krabi", "marrakesch", "kapstadt"],
      woerter: ["wo es warm ist", "wo es noch warm ist", "warm", "wärme", "waerme", "warmes wetter", "in die sonne", "in der sonne", "sonne tanken", "sonnig", "hitze", "heiss", "heiß"] },
    { id: "kalt", label: "eher kalt", ziele: ["lappland", "island", "tirol", "suedtirol", "ostsee"],
      woerter: ["kalt", "kälte", "kaelte", "kühl", "kuehl", "schnee", "winterlich", "frisch"] },
  ],

  /* Ein genannter Ort, den es im Katalog nicht gibt.
     ------------------------------------------------------------------
     "Nach Madrid" ist ein vollstaendig verstandener Wunsch - nur haben
     wir Madrid nicht. Vorher endete das in "Das habe ich noch nicht
     ganz", also in einer Antwort, die so klingt, als haette der Agent
     die Frage nicht gelesen. Er soll stattdessen sagen, was er hat.

     Zuerst Ziele im selben Land, dann die mit den meisten Unterkuenften. */

  // Kriterien in Filter uebersetzen, soweit die Seite sie kennt
  /* Harte Filter kommen aus dem Stand, nicht aus den Kriterien
     (19.11.2026, siehe den Kommentar bei KRITERIEN).
     Hiess bis dahin `filterAusKriterien` und las `kriterium(id).filter`. */
  filterAusProfil(profil) {
    const ausstattung = [...(profil?.ausstattung || [])];
    return ausstattung.length ? { ausstattung } : {};
  },

  /* ==================================================================
     Kandidaten bewerten
     ------------------------------------------------------------------
     Die Reihenfolge der Trefferliste kennt nur Preis und Gesamtnote.
     Der Agent rechnet zusaetzlich die genannten Kriterien gegen die
     Aspektbilanz - das ist sein eigentlicher Beitrag.
     ================================================================== */

  /* Harte Vorgaben
     ------------------------------------------------------------------
     Was die Person ausdruecklich gesagt hat, ist keine Praeferenz,
     sondern eine Bedingung. Wer "hoechstens 300 Euro" sagt, will keinen
     Vorschlag fuer 320 - auch nicht, wenn der besser bewertet ist. Wer
     Mallorca sagt, will kein Angebot auf Kreta. Wer zu zweit reist,
     braucht kein Haus fuer sechs.

     Die Ergebnisseite filtert das bereits ueber Regler und Auswahl.
     Diese Pruefung liegt trotzdem noch einmal davor: Wuerde ein
     Bedienelement einmal nicht greifen, saehe man es hier - und der
     Agent schlaegt lieber nichts vor als etwas Falsches. */
  erfuellt(item, preis, profil) {
    if (profil.maxPreis && (preis ?? item.pricePerNight) > profil.maxPreis) return false;
    if (profil.mindestSterne && (item.stars || 0) < profil.mindestSterne) return false;
    if (profil.mindestbewertung && (item.rating || 0) < profil.mindestbewertung) return false;
    if (!this.zielPasst(profil, item.ziel)) return false;
    if (profil.maxStrand != null && (item.distanceToBeach ?? 99) > profil.maxStrand) return false;

    // Personenzahl: bei Wohnungen die Hoechstbelegung, bei Hotels das
    // groesste Zimmer.
    const personen = (profil.erwachsene || 0) + (profil.kinder || 0);
    if (personen > 0) {
      if (item.type === "apartment") {
        if ((item.maxGuests || 0) < personen) return false;
      } else if (item.rooms?.length) {
        if (Math.max(...item.rooms.map((r) => r.maxGuests || 0)) < personen) return false;
      }
    }
    return true;
  },

  bewerten(treffer, profil) {
    const kriterien = profil.kriterien || [];
    const bewertet = treffer.map((t) => {
      const item = typeof getItemById === "function" ? getItemById(t.id) : null;
      if (!item) return null;

      let punkte = (item.rating - 4) * 2;          // Grundlage: Gesamtnote
      const belege = [];

      for (const { id, gewicht } of kriterien) {
        const k = this.kriterium(id);
        if (!k) continue;

        // Aspektbilanz: was steht in den Bewertungen dazu?
        if (k.aspekt && !k.punkteAusMerkmal && typeof aspektbilanz === "function") {
          // Gerechnet wird mit den eigentlichen Noten, genannt werden die gezeigten (27.12.2026)
          const eintrag = (aspektbilanz(item, 800, true) || []).find((a) => a.id === k.aspekt);
          if (eintrag && eintrag.erwaehnungen >= 12) {
            punkte += (eintrag.anteilPositiv - 0.75) * 8 * gewicht;
            belege.push({
              kriterium: k.label,
              ...((z) => ({ anteil: z.anteilPositiv, mitZahl: !!z.konstruiert }))((aspektbilanz(item) || []).find((a) => a.id === k.aspekt) || eintrag),
              erwaehnungen: eintrag.erwaehnungen,
              gewicht,
            });
            continue;
          }
        }
        // Kein Aspekt oder zu duenne Datenlage: Teilnote, sonst Ausstattung
        if (k.note && item.ratingBreakdown?.[k.note] != null) {
          punkte += (item.ratingBreakdown[k.note] - 4.3) * 2 * gewicht;
        } else if (k.merkmal && (item.amenities || []).includes(k.merkmal)) {
          punkte += 1.2 * gewicht;
        } else if (k.naehe === "strand" && item.distanceToBeach != null) {
          /* Strandnaehe und Note als weiche Wuensche (19.11.2026).
             --------------------------------------------------------
             Beide trugen frueher ein `filter` und schnitten die Liste
             hart zu (1 km, Note 4,5). Seit das weg ist (siehe
             Politik.KRITERIEN), haetten sie gar nichts mehr getan: kein
             Aspekt, keine Teilnote, kein Merkmal - der Wunsch waere
             stillschweigend verfallen. Also wiegen sie jetzt, statt zu
             streichen.

             Die Skalen sind so gewaehlt, dass sie neben den anderen
             Kriterien stehen koennen: Ein Haus direkt am Strand bekommt
             rund zwei Punkte, eines fuenf Kilometer entfernt nichts.
             Bei der Note gibt eine 4,8 etwa 1,6 Punkte, eine 4,0 keine. */
          punkte += Math.max(0, 2 - item.distanceToBeach * 0.8) * gewicht;
        } else if (k.gesamtnote && item.rating != null) {
          punkte += Math.max(0, (item.rating - 4) * 2) * gewicht;
        }
      }

      // Preis zaehlt mit, aber nur als Ausschlag - sonst gewinnt immer das
      // billigste Haus, und der Agent waere wieder eine Sortierung.
      // Die Obergrenze ist kein Ausschlag, sondern eine Bedingung: sie
      // wird weiter unten geprueft, nicht hier verrechnet.
      const preis = t.preis ?? item.pricePerNight;
      if (profil.budget === "niedrig") punkte += (160 - preis) / 90;

      return { ...t, item, punkte, belege, preis };
    }).filter(Boolean)
      // Was eine ausdrueckliche Vorgabe verletzt, faellt raus - egal wie
      // gut es sonst waere.
      .filter((k) => this.erfuellt(k.item, k.preis, profil));

    return bewertet.sort((a, b) => b.punkte - a.punkte);
  },

  /* ==================================================================
     Wie die Auswahl zustande kommt
     ------------------------------------------------------------------
     Zwei Verfahren, eine feste Schwelle dazwischen. Beide sind
     deterministisch: dieselbe Eingabe fuehrt bei jeder teilnehmenden
     Person zu derselben Auswahl. Das ist die Voraussetzung dafuer, dass
     sich die Laeufe ueberhaupt vergleichen lassen.

     PASSUNG - wenn die Person etwas ueber ihre Vorlieben gesagt hat.
     Dann wird streng danach ausgewaehlt: die drei bestbewerteten
     Treffer, wobei die genannten Kriterien schwerer wiegen als alles
     andere. Die Auswahl spiegelt genau das wider, was gesagt wurde.

     SPREIZUNG - wenn nur ein Ziel genannt wurde und sonst nichts.
     Dann waeren die drei bestbewerteten Haeuser einander sehr aehnlich
     (dreimal mittlere Preisklasse, dreimal dieselbe Art) - die Person
     erfuehre nichts ueber die Bandbreite und haette nichts, woran sie
     sich reiben kann. Stattdessen drei Haeuser, die sich moeglichst
     unterscheiden: in der Preisklasse, in der Art des Hauses und in der
     Lage. Aus der Reaktion darauf ergibt sich die Richtung, und der
     Agent sucht in der naechsten Runde gezielter.

     Der Agent sagt in beiden Faellen, welches Verfahren er benutzt hat.
     ================================================================== */

  // Wie viel hat die Person preisgegeben? Ab zwei Punkten wird nach
  // Passung ausgewaehlt, darunter gespreizt.
  SCHWELLE_PASSUNG: 2,

  informationswert(profil) {
    let punkte = 0;
    for (const k of profil.kriterien || []) punkte += Math.min(2, k.gewicht || 1);
    if (profil.maxPreis || profil.budget) punkte += 1;
    if (profil.kinder != null && profil.kinder > 0) punkte += 1;
    if (profil.maxStrand) punkte += 1;
    return punkte;
  },

  // Preisklasse innerhalb der aktuellen Trefferliste, nicht absolut:
  // "guenstig" heisst in Kyoto etwas anderes als an der Ostsee.
  preisklassen(bewertet) {
    const preise = bewertet.map((k) => k.preis).filter((p) => p != null).sort((a, b) => a - b);
    if (preise.length < 3) return () => "mittel";
    const unten = preise[Math.floor(preise.length / 3)];
    const oben = preise[Math.floor((preise.length * 2) / 3)];
    return (p) => (p <= unten ? "günstig" : p >= oben ? "gehoben" : "mittel");
  },

  // Wie verschieden sind zwei Haeuser? Preisklasse zaehlt am meisten -
  // sie ist der Unterschied, den man zuerst bemerkt.
  abstand(a, b, klasse) {
    let d = 0;
    if (klasse(a.preis) !== klasse(b.preis)) d += 2;
    if ((a.item.category || a.item.type) !== (b.item.category || b.item.type)) d += 1;
    if (a.item.region !== b.item.region) d += 1;
    return d;
  },

  auswaehlen(bewertet, profil, anzahl = 3) {
    const wert = this.informationswert(profil);
    if (wert >= this.SCHWELLE_PASSUNG || bewertet.length <= anzahl) {
      return { kandidaten: bewertet.slice(0, anzahl), strategie: "passung", informationswert: wert };
    }

    /* Spreizung in zwei Stufen.

       Zuerst die Preisklasse, und zwar als feste Vorgabe: aus jeder der
       drei Klassen das bestbewertete Haus. Der Preis ist der Unterschied,
       den man zuerst bemerkt, und eine Auswahl mit dreimal derselben
       Preisklasse hilft niemandem weiter.

       Bleibt ein Platz frei, weil eine Klasse leer ist, kommt das Haus
       hinein, das sich von den bereits gewaehlten am staerksten abhebt -
       nach Art und Gegend. Bei Gleichstand entscheidet die Bewertung, so
       bleibt das Ergebnis eindeutig und wiederholbar. */
    const klasse = this.preisklassen(bewertet);
    const gewaehlt = [];

    for (const stufe of ["günstig", "mittel", "gehoben"]) {
      if (gewaehlt.length >= anzahl) break;
      const treffer = bewertet.find((k) => klasse(k.preis) === stufe && !gewaehlt.includes(k));
      if (treffer) gewaehlt.push(treffer);
    }

    while (gewaehlt.length < anzahl) {
      const rest = bewertet.filter((k) => !gewaehlt.includes(k));
      if (!rest.length) break;
      let bester = rest[0], besterAbstand = -1;
      for (const k of rest) {
        const d = Math.min(...gewaehlt.map((g) => this.abstand(k, g, klasse)));
        if (d > besterAbstand) { besterAbstand = d; bester = k; }
      }
      gewaehlt.push(bester);
    }

    // Innerhalb der Auswahl nach Bewertung ordnen - die Reihenfolge im
    // Chat soll nicht vom Zufall der Preisklassen abhaengen.
    gewaehlt.sort((a, b) => b.punkte - a.punkte);

    return {
      kandidaten: gewaehlt,
      strategie: "spreizung",
      informationswert: wert,
      klassen: gewaehlt.map((k) => klasse(k.preis)),
    };
  },

  /* Ein Satz je Vorschlag: was spricht dafuer, wo hakt es.
     Die Zahlen kommen aus den Daten, nicht aus dem Modell - erfundene
     Prozentwerte waeren in einer Studie fatal. */
  // "bei Essen" klingt nach Maschine - "beim Essen", "bei der Lage"
  beiAspekt(label) {
    const ARTIKEL = { "Essen": "beim Essen", "Lage": "bei der Lage", "Sauberkeit": "bei der Sauberkeit", "Service": "beim Service",
      "Ausstattung": "bei der Ausstattung", "Preis-Leistung": "beim Preis-Leistungs-Verhältnis", "Ruhe": "bei der Ruhe",
      "Pool & Anlage": "bei Pool und Anlage", "Kommunikation": "bei der Kommunikation", "Küche": "bei der Küche", "Check-in": "beim Check-in" };
    return ARTIKEL[label] || `bei ${label}`;
  },

  vorschlagssatz(k, profil) {
    const teile = [];
    const note = k.item.rating.toFixed(1).replace(".", ",");
    const item = k.item;
    // Preis: pro Nacht, und wenn die Dauer bekannt ist, was der Aufenthalt
    // kostet - mit Flug das Paket. Sonst vergleicht die Person Nachtpreise,
    // waehrend die Kacheln Paketpreise zeigen.
    const naechte = profil.naechte || null;
    const zimmer = Math.max(1, profil.zimmer || 1);
    let preisText = `${k.preis} € pro Nacht`;
    if (naechte) {
      // Dieselbe Rechnung wie Hausseite und Kasse: das Zimmer, in das die
      // Gruppe passt (mit Aufpreis), die erste Verpflegung, Gebuehr je Zimmer
      const a = this.aufenthaltspreis(item, profil, k.preis);
      const personen = (profil.erwachsene || 0) + (profil.kinder || 0);
      const paket = profil.flug && typeof Flug !== "undefined" ? Flug.paket(item, personen || 1, profil.flugKlasse || null) : null;
      const zusatz = [a.zimmer && a.zimmer.priceDelta ? a.zimmer.name : null,
        profil.verpflegung && a.board && a.board.key === profil.verpflegung && typeof BOARD_LABELS !== "undefined" ? BOARD_LABELS[a.board.key] : null].filter(Boolean);
      const womit = zusatz.length ? ` (${zusatz.join(", ")})` : "";
      preisText += paket
        ? `, ${naechte} Nächte${womit} mit Flug ab ${paket.flug.from} ${this.euro(a.gesamt + paket.gesamt)}`
        : `, ${naechte} Nächte${womit} ${this.euro(a.gesamt)}`;
    }
    teile.push(`${item.name} in ${item.location}, ${preisText}, ${note} aus ${item.reviewCount} Bewertungen.`);

    // Strandnaehe, wenn sie der Person wichtig ist
    const strandWichtig = profil.maxStrand != null || (profil.kriterien || []).some((x) => x.id === "strandnah") || (profil.ausstattung || []).includes("beachfront");
    if (strandWichtig && item.distanceToBeach != null) {
      teile.push(item.distanceToBeach <= 0.2 ? "Direkt am Strand." : `${item.distanceToBeach < 1 ? `${Math.round(item.distanceToBeach * 1000)} m` : `${item.distanceToBeach} km`} zum Strand.`);
    }

    // Die genannten Wuensche zuerst, alle mit Zahl - sonst haette die
    // Nachfrage keinen Effekt, und "gutes Essen" bliebe unbeantwortet
    const genannt = (k.belege || []).filter((b) => b.erwaehnungen && b.mitZahl).sort((a, b) => b.gewicht - a.gewicht).slice(0, 2);
    const kurz = typeof aspektKurzfassung === "function" ? aspektKurzfassung(item) : null;
    if (genannt.length) {
      const st = genannt.map((b) => `${b.kriterium} ${b.anteil < 0.7 ? "nur " : ""}${this.teilnoteText(b.anteil)}`);
      teile.push(`${genannt.length > 1 ? "Zu euren Wünschen" : "Dein Wunsch"}: ${st.join(", ")}.`);
    } else if (kurz?.staerken?.length) {
      const s = kurz.staerken.slice(0, 2);
      teile.push(`Gelobt ${s.length > 1 ? "werden" : "wird"} vor allem ${this.aufzaehlen(s)}.`);
    } else {
      const beste = (kurz?.bilanz || []).filter((x) => x.konstruiert).sort((a, b) => b.anteilPositiv - a.anteilPositiv)[0];
      if (beste) teile.push(`Am besten weg kommt ${beste.label} mit ${this.teilnoteText(beste.anteilPositiv)}.`);
    }

    // Ausstattungswuensche (Pool, Meerblick, Kinderclub, Wellness): hat es das Haus?
    const ausstattungsWuensche = (profil.kriterien || []).map((x) => this.kriterium(x.id)).filter((kr) => kr?.merkmal)
      .map((kr) => ({ key: kr.merkmal, label: kr.label }));
    for (const key of profil.ausstattung || []) {
      // Strandlage steht schon oben als Entfernung
      if (key === "beachfront" && item.distanceToBeach != null) continue;
      if (!ausstattungsWuensche.some((w) => w.key === key)) ausstattungsWuensche.push({ key, label: (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[key]) || key });
    }
    if (ausstattungsWuensche.length) {
      const hat = ausstattungsWuensche.filter((w) => (item.amenities || []).includes(w.key)).map((w) => w.label);
      const fehlt = ausstattungsWuensche.filter((w) => !(item.amenities || []).includes(w.key)).map((w) => w.label);
      if (hat.length) teile.push(`${hat.length > 1 ? "Mit" : "Mit"} ${this.aufzaehlen(hat)}.`);
      if (fehlt.length) teile.push(`${fehlt.length > 1 ? "Ohne" : "Kein"} ${this.aufzaehlen(fehlt)}.`);
    }

    // Kritik nur, wenn sie nicht schon in den Wuenschen steht
    const schwaeche = (kurz?.schwaechen || []).find((sw) => !genannt.some((b) => String(b.kriterium).toLowerCase().startsWith(String(sw).toLowerCase().slice(0, 4))));
    if (schwaeche) teile.push(`Kritik gibt es ${this.beiAspekt(schwaeche)}.`);
    return teile.join(" ");
  },

  /* Kurzer Satz fuer die Vorschlagskarte.
     ------------------------------------------------------------------
     Auf der Karte stehen Name, Ort, Preis und Noten schon als eigene
     Felder. Der Satz darf sie nicht wiederholen, sondern beantwortet
     nur: Warum dieses Haus, und was spricht dagegen? */
  kartensatz(k, profil, einordnung = null) {
    const item = k.item;
    const teile = [];
    const genannt = (k.belege || []).filter((b) => b.erwaehnungen && b.mitZahl).sort((a, b) => b.gewicht - a.gewicht)[0];
    if (genannt) {
      /* Ohne "der beste Wert in dieser Auswahl" (03.10.2026): Mit den
         konstruierten Teilnoten (data/teilnoten.js) stand der Zusatz
         immer beim Partnerhaus - ein zweiter Hinweis neben dem Etikett,
         und dann liesse sich nicht mehr sagen, was gewirkt hat. Die Zahl
         allein zeigt den kleinen Vorsprung. */
      teile.push(`${genannt.kriterium}: ${this.teilnoteText(genannt.anteil)}.`);
    }
    const ausstattung = (profil.kriterien || []).map((x) => this.kriterium(x.id)).filter((kr) => kr?.merkmal);
    const hat = ausstattung.filter((kr) => (item.amenities || []).includes(kr.merkmal)).map((kr) => kr.label);
    const fehlt = ausstattung.filter((kr) => !(item.amenities || []).includes(kr.merkmal)).map((kr) => kr.label);
    if (hat.length) teile.push(`${this.aufzaehlen(hat)} vorhanden.`);
    if (fehlt.length) teile.push(`Ohne ${this.aufzaehlen(fehlt)}.`);
    if (profil.maxStrand != null && item.distanceToBeach != null) {
      teile.push(item.distanceToBeach <= 0.2 ? "Direkt am Strand." : `${item.distanceToBeach < 1 ? `${Math.round(item.distanceToBeach * 1000)} m` : `${item.distanceToBeach} km`} zum Strand.`);
    }
    const kurz = typeof aspektKurzfassung === "function" ? aspektKurzfassung(item) : null;
    const schwaeche = (kurz?.schwaechen || []).find((sw) => !genannt || !String(genannt.kriterium).toLowerCase().startsWith(String(sw).toLowerCase().slice(0, 4)));
    if (schwaeche) teile.push(`Kritik gibt es ${this.beiAspekt(schwaeche)}.`);
    if (!teile.length && kurz?.staerken?.length) teile.push(`Gelobt wird vor allem ${this.aufzaehlen(kurz.staerken.slice(0, 2))}.`);
    return teile.join(" ");
  },

  euro(n) {
    return `${Math.round(n).toLocaleString("de-DE")} €`;
  },

  /* Teilnote statt Prozentwert.
     ------------------------------------------------------------------
     "73 Prozent der Erwaehnungen sind positiv" versteht kaum jemand, und
     auf keiner Reiseplattform steht so etwas. Ueblich sind Teilnoten wie
     auf Booking (Sauberkeit 8,9). Der Anteil wird direkt zur Note auf
     einer Zehnerskala - monoton, nachvollziehbar, keine Schoenrechnung. */
  teilnote(anteil) {
    return Math.round(anteil * 100) / 10;
  },
  teilnoteText(anteil) {
    return `${this.teilnote(anteil).toFixed(1).replace(".", ",")} von 10`;
  },

  /* Preis des Aufenthalts, wie die Kasse ihn rechnet: Nachtpreis im Monat
     plus Aufpreis des Zimmers, in das die Gruppe passt, plus die erste
     Verpflegung, mal Naechte mal Zimmer, plus Gebuehr je Zimmer (Hotel 35,
     Wohnung Endreinigung). Liefert auch das gewaehlte Zimmer. */
  /* Seit dem 03.10.2026 eine Rechnung fuer alle (aufenthaltKosten in
     data/ziele.js): guenstigstes passendes oder gewaehltes Zimmer, die
     Verpflegung pro Person. Der dritte Parameter bleibt fuer die Aufrufer
     stehen, zaehlt aber nicht mehr - er war der Grundpreis, und mit ihm
     rechnete der Agent an der Gruppe vorbei. */
  aufenthaltspreis(item, profil, _preisProNacht = null) {
    const k = aufenthaltKosten(item, profil.monat || null, profil, profil.naechte || 7);
    return { zimmer: k.zimmer, board: k.board, gesamt: k.gesamt, kosten: k };
  },

  /* Begruendung fuer den Partnervorschlag in der offenen Bedingung.
     Nur Dinge, die am Katalog pruefbar sind und die die Person genannt
     hat - der Agent begruendet mit den Vorgaben, nicht mit Werbung. */

  /* Absicht einer Nachricht ohne Modell - grob, aber besser als der
     Phasenverteiler allein. Das Modell (Modell.einordnen) ist die
     Regel, das hier der Ersatz. */
  ASPEKT_WOERTER: {
    sauberkeit: /sauber|hygien|schmutz/, essen: /essen|küche|kueche|restaurant|frühstück|fruehstueck|kulinar|buffet/,
    lage: /\blage\b|zentral|gelegen/, service: /service|personal|freundlich/, ruhe: /ruhig|ruhe|leise|laut/,
    preis: /preis|kost|günstig|guenstig|teuer|budget/, pool: /pool/, wellness: /wellness|spa\b|sauna/,
    strand: /strand|meer|beach/, verpflegung: /verpflegung|halbpension|vollpension|all.inclusive|frühstück|fruehstueck/,
    sterne: /sterne/, bewertung: /bewertung|note|rezension/, zimmer: /zimmer|suite/, familie: /famili|kinderfreundlich/,
    kinderclub: /kinderclub|kids ?club|betreuung|animation/,
  },
  aspekteAusText(text) {
    const t = String(text).toLowerCase();
    return Object.entries(this.ASPEKT_WOERTER).filter(([, re]) => re.test(t)).map(([id]) => id);
  },

  /* Vergleichsfakten fuer die vorgelegten Haeuser: je Haus die Punkte,
     nach denen gefragt wurde, mit Zahlen aus Katalog und Bewertungen.
     Was sich nicht beantworten laesst, steht als null darin - das
     Modell soll dann sagen, dass es dazu nichts hat. */

  // Vergleich ohne Modell: je Punkt die Werte der Haeuser und das beste

  /* Suche im Katalog ohne die Seite zu bedienen (Stufe "nur
     vorschlagen"). Dieselben Bedingungen wie die Filter der Seite: Art,
     Ziel oder alle Regionen, Ausstattung aus den Kriterien, Preisgrenze,
     Strand, Sterne, Note, Platz fuer die Gruppe. Liefert Treffer in der
     Form, die die Trefferliste auch liefert. */
  katalogSuche(profil) {
    const bestand = profil.typ === "apartment"
      ? (typeof APARTMENTS !== "undefined" ? APARTMENTS : [])
      : (typeof HOTELS !== "undefined" ? HOTELS : []);
    const filter = this.filterAusProfil(profil);
    const ausstattung = filter.ausstattung || [];
    const treffer = bestand.filter((h) => {
      if (!this.zielPasst(profil, h.ziel)) return false;
      if (profil.zielOffen !== true && !profil.zielId && !(profil.zieleAuswahl || []).length && profil.thema && !(this.THEMEN.find((t) => t.id === profil.thema)?.ziele || []).includes(h.ziel)) return false;
      if (ausstattung.some((a) => !(h.amenities || []).includes(a))) return false;
      const preis = typeof saisonpreis === "function" ? saisonpreis(h) : h.pricePerNight;
      return this.erfuellt(h, preis, profil);
    });
    return treffer
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .map((h) => ({ id: h.id, name: h.name, ort: h.location, preis: h.pricePerNight, note: h.rating }));
  },

  /* Steckbriefe der Regionen fuer die Recherche-Etappe: "Welche Orte
     eignen sich, wenn mir Strandnaehe und gute Bewertungen wichtig sind?"
     Zahlen aus dem Katalog je Region, dazu die Kurzbeschreibung und ob
     der Reisemonat in die Saison faellt. Die Punkte ergeben eine grobe
     Reihung fuer die Knoepfe; das Modell formuliert die Empfehlung. */
  regionenSteckbriefe(profil = {}, aspekte = [], nurIds = null) {
    const alle = profil.typ === "apartment"
      ? (typeof APARTMENTS !== "undefined" ? APARTMENTS : [])
      : (typeof HOTELS !== "undefined" ? HOTELS : []);
    const personen = (profil.erwachsene || 0) + (profil.kinder || 0);
    const passt = (h) => !personen || (h.type === "apartment" ? (h.maxGuests || 0) >= personen
      : !h.rooms?.length || Math.max(...h.rooms.map((r) => r.maxGuests || 0)) >= personen);
    const menge = nurIds ? new Set(nurIds) : null;
    const briefe = (typeof ZIELE !== "undefined" ? ZIELE : [])
      .filter((z) => !menge || menge.has(z.id))
      .map((z) => {
        const hs = alle.filter((h) => h.ziel === z.id && passt(h));
        if (!hs.length) return null;
        const mittel = (f) => Math.round(hs.reduce((n, h) => n + (f(h) || 0), 0) / hs.length * 10) / 10;
        const anteil = (f) => hs.filter(f).length;
        // Ein Haus, das ALLE genannten Punkte erfuellt - die Zahlen je
        // Punkt sind unabhaengig, und "5 mit Kinderclub, davon 9 am
        // Strand" war die Folge, wenn das Modell sie verknuepfte.
        const PRUEF = {
          strand: (h) => h.distanceToBeach != null && h.distanceToBeach <= (profil.maxStrand ?? 0.5),
          bewertung: (h) => h.rating >= (profil.mindestbewertung ?? 4.5),
          pool: (h) => h.amenities?.includes("pool"),
          familie: (h) => h.amenities?.includes("familyFriendly"),
          kinderclub: (h) => h.amenities?.includes("kidsClub"),
          wellness: (h) => h.amenities?.includes("spa") || h.amenities?.includes("wellness"),
          preis: (h) => !profil.maxPreis || h.pricePerNight <= profil.maxPreis,
        };
        const pruefbar = aspekte.filter((a) => PRUEF[a]);
        const allesErfuellt = pruefbar.length ? anteil((h) => pruefbar.every((a) => PRUEF[a](h))) : null;
        const b = {
          id: z.id, name: z.name, land: z.land, art: z.typ, beschreibung: z.kurz,
          haeuser: hs.length,
          ...(allesErfuellt != null ? { haeuserMitAllenGenanntenPunkten: allesErfuellt } : {}),
          saison: profil.monat ? (typeof saisonPassung === "function" ? (saisonPassung(z, profil.monat) === 1 ? "Hauptsaison" : saisonPassung(z, profil.monat) === 0.5 ? "Nebensaison" : "außerhalb der Saison (ruhiger, günstiger)") : null) : null,
          direktAmStrand: anteil((h) => h.distanceToBeach != null && h.distanceToBeach <= 0.3),
          strandBis1km: anteil((h) => h.distanceToBeach != null && h.distanceToBeach <= 1),
          gaestenoteImSchnitt: mittel((h) => h.rating),
          mitGaestenoteAb4_5: anteil((h) => h.rating >= 4.5),
          mitPool: anteil((h) => h.amenities?.includes("pool")),
          familienfreundlich: anteil((h) => h.amenities?.includes("familyFriendly")),
          mitKinderclub: anteil((h) => h.amenities?.includes("kidsClub")),
          mitWellness: anteil((h) => h.amenities?.includes("spa") || h.amenities?.includes("wellness")),
          preisAbProNacht: Math.min(...hs.map((h) => h.pricePerNight)),
          preisMittelProNacht: mittel((h) => h.pricePerNight),
        };
        // Reihung nach den genannten Punkten
        let punkte = b.haeuser / 10;
        for (const a of aspekte) {
          if (a === "strand") punkte += b.direktAmStrand * 2 + b.strandBis1km * 0.5;
          if (a === "bewertung") punkte += b.mitGaestenoteAb4_5 * 1.5 + b.gaestenoteImSchnitt;
          if (a === "pool") punkte += b.mitPool;
          if (a === "familie" || a === "kinderclub") punkte += b.familienfreundlich + b.mitKinderclub * 2;
          if (a === "wellness") punkte += b.mitWellness * 2;
          if (a === "preis") punkte += Math.max(0, 200 - b.preisMittelProNacht) / 20;
          if (a === "ruhe") punkte += (z.typ === "natur" ? 3 : 0);
          if (a === "lage") punkte += (z.typ === "stadt" ? 3 : 0);
        }
        if (b.saison === "Nebensaison") punkte -= 2;
        b.punkte = Math.round(punkte * 10) / 10;
        return b;
      })
      .filter(Boolean)
      .sort((a, b) => b.punkte - a.punkte);
    return briefe;
  },

  /* Wenn nichts passt: die weichste Grenze eine Stufe lockern.
     ------------------------------------------------------------------
     Reihenfolge: Strandnaehe (200 m -> 1 km -> egal), Gaestenote eine
     Stufe runter, Sterne einen runter, ein Zimmer -> zwei Zimmer, Preis
     um ein Fuenftel hoch, zuletzt die Region oeffnen. Gibt zurueck, was
     gelockert wurde (fuer den Chat und das Protokoll), oder null. */
  lockern(profil) {
    // Erst im Katalog probieren, welche Lockerung ueberhaupt etwas
    // bringt - sonst weitet der Agent dreimal den Strand, obwohl die
    // fuenf Sterne das Problem waren.
    const schritte = [
      (p) => { if (p.maxStrand != null && p.maxStrand < 1) { p.maxStrand = 1; return { feld: "maxStrand", text: "Strand bis 1 km statt direkt am Strand" }; } return null; },
      (p) => { if (p.mindestSterne && p.mindestSterne > 3) { p.mindestSterne -= 1; return { feld: "mindestSterne", text: `ab ${p.mindestSterne} Sternen` }; } return null; },
      (p) => { if (p.mindestbewertung && p.mindestbewertung > 3.5) { p.mindestbewertung = p.mindestbewertung >= 4.5 ? 4 : 3.5; return { feld: "mindestbewertung", text: `Bewertung ab ${String(p.mindestbewertung).replace(".", ",")}` }; } return null; },
      (p) => { const n = (p.erwachsene || 0) + (p.kinder || 0); if ((p.zimmer || 1) === 1 && n >= 4) { p.zimmer = 2; this.nachtpreisAbleiten(p); return { feld: "zimmer", text: "zwei Zimmer statt einem" }; } return null; },
      (p) => { if (p.maxPreis) { p.maxPreis = Math.round(p.maxPreis * 1.2); return { feld: "maxPreis", text: `bis ${p.maxPreis} € pro Nacht` }; } return null; },
      (p) => { if (p.maxStrand != null) { delete p.maxStrand; return { feld: "maxStrand", text: "ohne Grenze zum Strand" }; } return null; },
      (p) => { if (p.mindestbewertung) { delete p.mindestbewertung; return { feld: "mindestbewertung", text: "ohne Mindestbewertung" }; } return null; },
      (p) => { if (p.mindestSterne) { delete p.mindestSterne; p.budget = null; return { feld: "mindestSterne", text: "ohne Sternevorgabe" }; } return null; },
      /* Eine Auswahl mehrerer Regionen darf aufgehen, ein Ausschluss
         nicht. Wer sagt "nicht Marrakesch, da war ich letztes Jahr", soll
         Marrakesch auch dann nicht sehen, wenn der Rest zu wenig hergibt -
         sonst entscheidet am Ende die Region und nicht das, was die
         Studie messen will. Lieber ein zu kurzes Ergebnis als ein
         stillschweigend aufgehobener Wunsch. */
      (p) => {
        if (!(p.zieleAuswahl || []).length) return null;
        p.zieleAuswahl = []; p.zielOffen = true;
        return { feld: "ziel", text: "in allen Regionen statt nur in den genannten" };
      },
      (p) => { if (p.zielId) { p.zielOffen = true; p.zielId = null; return { feld: "ziel", text: "in allen Regionen" }; } return null; },
    ];
    let erste = null;
    for (const schritt of schritte) {
      const probe = { ...profil, kriterien: [...(profil.kriterien || [])] };
      const was = schritt(probe);
      if (!was) continue;
      if (!erste) erste = schritt;
      if (this.katalogSuche(probe).length > 0) { return schritt(profil); }
    }
    return erste ? erste(profil) : this.lockernAlt(profil);
  },

  lockernAlt(profil) {
    const p = profil;
    if (p.maxStrand != null && p.maxStrand < 1) { p.maxStrand = 1; return { feld: "maxStrand", text: "Strand bis 1 km statt direkt am Strand" }; }
    if (p.maxStrand != null && p.maxStrand < 5) { delete p.maxStrand; return { feld: "maxStrand", text: "ohne Grenze zum Strand" }; }
    if (p.mindestbewertung && p.mindestbewertung > 3.5) { p.mindestbewertung = p.mindestbewertung >= 4.5 ? 4 : 3.5; return { feld: "mindestbewertung", text: `Bewertung ab ${String(p.mindestbewertung).replace(".", ",")}` }; }
    if (p.mindestbewertung) { delete p.mindestbewertung; return { feld: "mindestbewertung", text: "ohne Mindestbewertung" }; }
    if (p.mindestSterne && p.mindestSterne > 3) { p.mindestSterne -= 1; return { feld: "mindestSterne", text: `ab ${p.mindestSterne} Sternen` }; }
    if (p.mindestSterne) { delete p.mindestSterne; p.budget = null; return { feld: "mindestSterne", text: "ohne Sternevorgabe" }; }
    const personen = (p.erwachsene || 0) + (p.kinder || 0);
    if ((p.zimmer || 1) === 1 && personen >= 4) { p.zimmer = 2; this.nachtpreisAbleiten(p); return { feld: "zimmer", text: "zwei Zimmer statt einem" }; }
    if (p.maxPreis) { p.maxPreis = Math.round(p.maxPreis * 1.2); return { feld: "maxPreis", text: `bis ${p.maxPreis} € pro Nacht` }; }
    if ((p.zieleAuswahl || []).length) { p.zieleAuswahl = []; p.zielOffen = true; return { feld: "ziel", text: "in allen Regionen statt nur in den genannten" }; }
    if (p.zielId) { p.zielOffen = true; p.zielId = null; return { feld: "ziel", text: "in allen Regionen" }; }
    return null;
  },

  /* Regionen mit Anzahl passender Haeuser, direkt aus dem Katalog - fuer
     die Etappe "wo gibt es etwas", wenn der Agent die Seite nicht
     bedienen darf (Stufe "nur vorschlagen"). Dieselben Zahlen, die die
     Filterspalte zeigt. */

  /* Ein Haus im Text erkennen, auch mit Tippfehlern.
     ------------------------------------------------------------------
     "Gibt es die Villa Figuera?" meint die Villa Figueira. Verglichen
     werden die kennzeichnenden Woerter des Namens (ohne Hotel, Villa,
     Casa ...) mit den Woertern im Text, mit ein bis zwei Buchstaben
     Spielraum je Wort. Liefert das beste Haus oder null. */

  aufzaehlen(liste) {
    if (!liste || !liste.length) return "";
    if (liste.length === 1) return liste[0];
    return `${liste.slice(0, -1).join(", ")} und ${liste[liste.length - 1]}`;
  },

  /* ==================================================================
     Nachschaerfen
     ------------------------------------------------------------------
     "Etwas ruhiger" oder "guenstiger" soll die Liste veraendern, ohne
     dass das Gespraech von vorn beginnt.
     ================================================================== */


  // Erkennt, ob sich eine Antwort auf einen Vorschlag der Shortlist bezieht

  /* ==================================================================
     Vorfragen
     ------------------------------------------------------------------
     Einzeln gestellt, nicht als Formular. Eine Frage faellt aus, wenn
     die Antwort schon im Auftrag stand - sonst fragt der Agent nach
     Dingen, die gerade gesagt wurden, und wirkt begriffsstutzig.
     ================================================================== */

  /* ==================================================================
     Vorfragen in zwei Gruppen
     ------------------------------------------------------------------
     PFLICHT: Wohin, wer reist mit, wann, welche Art Unterkunft. Ohne das
     kann der Agent nicht suchen - an diesen Fragen fuehrt kein Weg
     vorbei, und deshalb sind sie keine Wahl. Vorher fragte der Agent
     schon nach dem Vorgehen ("soll ich direkt losziehen?"), obwohl er
     weder Ziel noch Zeitraum noch Personenzahl kannte. Er haette gar
     nicht losziehen koennen.

     KUER: Preisgrenze und eigene Wuensche. Die kann man nachreichen oder
     weglassen - genau hier gehoert die Frage nach dem Vorgehen hin, und
     genau hier liegt die Selbstselektion, die gemessen werden soll.
     ================================================================== */

  PFLICHTFRAGEN: [
    {
      id: "zeitraum",
      frage: "Wann soll es losgehen, und wie lange? Ein Monat und die Zahl der Nächte reichen mir.",
      braucht: (p) => {
        if (p.monat != null && p.naechte == null) return "Wie viele Naechte die Reise dauern soll. Der Monat ist schon bekannt.";
        if (p.monat == null && p.naechte != null) return "In welchem Monat die Reise sein soll. Ein Monat genuegt, ein genaues Datum brauchst du nicht.";
        return "Wann die Reise sein soll und wie lange - ein Monat und die Zahl der Naechte. Ein genaues Datum brauchst du nicht.";
      },
      chips: (p) => p.monat != null
        ? ["3 Nächte", "4 Nächte", "Eine Woche", "Zwei Wochen"]
        : ["Eine Woche im August", "4 Nächte im Oktober", "Ein Wochenende im Mai", "Zwei Wochen im Juli"],
      ueberspringen: (p) => p.monat != null && p.naechte != null,
      auswerten(text, p) {
        Politik.uebernehmen(text, p, { kriterien: false });
        const teile = [];
        if (p.monat) {
          const name = Object.keys(Politik.MONATE).find((m) => Politik.MONATE[m] === p.monat && m.length > 3);
          if (name) teile.push(name.charAt(0).toUpperCase() + name.slice(1));
        }
        if (p.naechte) teile.push(`${p.naechte} Nächte`);
        return teile.length ? teile.join(", ") : null;
      },
    },
    {
      // Eine Frage, drei Faelle. Wer nichts gesagt hat, wird gefragt,
      // wer mitreist. Wer "Familie" gesagt hat, wird nach der Familie
      // gefragt. Und wer eine Gesamtzahl genannt hat, wird nach der
      // Aufteilung gefragt - "zu dritt" laesst offen, ob zwei Erwachsene
      // mit einem Kind reisen oder ein Elternteil mit zweien. Den Satz
      // formuliert das Modell, hier steht nur, was fehlt.
      id: "gruppe",
      frage: "Wer reist mit?",
      // Die Vorschlaege haengen am Stand: Ist die Gesamtzahl bekannt,
      // sind es die moeglichen Aufteilungen - genau die Wahl, um die es
      // dann noch geht.
      chips: (p) => {
        if (p.personen != null && p.erwachsene == null) {
          return Politik.aufteilungen(p.personen).map((s) => s.replace(" und keine Kinder", ""));
        }
        if (p.kinder != null && p.erwachsene == null) return ["Zwei Erwachsene", "Ein Erwachsener", "Drei Erwachsene"];
        if (p.familieGenannt) return ["2 Erwachsene, 2 Kinder", "2 Erwachsene, 1 Kind", "1 Erwachsener, 2 Kinder"];
        return ["Zu zweit", "Allein", "Zu viert"];
      },
      braucht: (p) => {
        if (p.kinder != null && p.erwachsene == null) {
          return `Die Kinder sind genannt (${p.kinder}), die Erwachsenen nicht. Frag kurz, wie viele Erwachsene mitreisen - `
            + "zwei Eltern sind naheliegend, aber du nimmst es nicht an.";
        }
        if (p.personen != null && p.erwachsene == null) {
          return `Die Person hat nur die Gesamtzahl genannt (${p.personen}). Du weisst nicht, `
            + `ob Kinder dabei sind. Frag kurz und natuerlich, ob es ${p.personen} Erwachsene `
            + `sind oder Kinder dabei sind - und nenne die Moeglichkeiten: `
            + `${Politik.aufteilungen(p.personen).join(", oder ")}. Nimm nichts an.`;
        }
        if (p.familieGenannt) {
          return "Wie viele Menschen mitreisen. Die Person hat von ihrer Familie "
            + "gesprochen, aber keine Zahl genannt - frag, wie gross die Familie "
            + "ist, also wie viele Erwachsene und wie viele Kinder. Nimm keine Zahl an.";
        }
        return "Wie viele Menschen mitreisen, Erwachsene und Kinder getrennt.";
      },
      ueberspringen: (p) => p.erwachsene != null && p.kinder != null,
      auswerten(text, p) {
        Politik.uebernehmen(text, p);
        // Aufteilung als blosse Zahl: "2 und 1", "einer mit zwei"
        if (p.erwachsene == null) {
          // "2 und 2", "2 + 2", "zwei und eins": erst Erwachsene, dann Kinder
          const worte = { ein: 1, eins: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, "fünf": 5, sechs: 6 };
          const zahlen = (text.toLowerCase().match(/\b(\d+|eins?|eine|einer|zwei|drei|vier|fünf|fuenf|sechs)\b/g) || [])
            .map((z) => (/^\d+$/.test(z) ? +z : worte[z])).filter((z) => z != null);
          if (zahlen.length === 2 && /\s(und|\+|plus|,)\s*/.test(text) && (p.personen == null || zahlen[0] + zahlen[1] === p.personen)) {
            p.erwachsene = zahlen[0]; p.kinder = zahlen[1]; p.personen = zahlen[0] + zahlen[1];
          }
          // Kinder schon bekannt, jetzt kommt eine einzelne Zahl: die Erwachsenen
          else if (zahlen.length === 1 && p.kinder != null && !/kind/.test(text.toLowerCase())) {
            p.erwachsene = Math.min(6, zahlen[0]);
          }
          else if (p.kinder != null && /\b(wir beide|wir zwei|zu zweit|meine frau und ich|mein mann und ich|beide eltern|wir eltern)\b/.test(text.toLowerCase())) {
            p.erwachsene = 2;
          }
          else if (p.kinder != null && /\b(nur ich|allein|ich allein|alleinerziehend)\b/.test(text.toLowerCase())) {
            p.erwachsene = 1;
          }
        }
        if (p.erwachsene != null && p.kinder == null) {
          p.kinder = p.personen != null ? Math.max(0, p.personen - p.erwachsene) : 0;
        }
        if (p.erwachsene == null) return null;
        p.personen = p.erwachsene + (p.kinder || 0);
        const wer = [`${p.erwachsene} ${p.erwachsene === 1 ? "Erwachsener" : "Erwachsene"}`, p.kinder ? `${p.kinder} ${p.kinder === 1 ? "Kind" : "Kinder"}` : null].filter(Boolean);
        return Politik.aufzaehlen(wer);
      },
    },
    {
      // Die wichtigste Frage ueberhaupt, und sie fehlte: Ohne Ziel gibt
      // es nichts zu suchen. Bisher kam sie nur zufaellig zustande, weil
      // die Person das Ziel von sich aus nannte.
      id: "ziel",
      frage: "Wohin soll es gehen?",
      braucht: () => "Wohin die Reise gehen soll. Ein Land, eine Region oder eine Insel reicht. Wenn die Person Kinder erwaehnt hat, darfst du auch fragen, ob die schon einen Wunsch haben.",
      chips: ["Mallorca", "Kreta", "Tirol", "Ans Meer"],
      ueberspringen: (p) => p.zielId != null || p.zielOffen === true
        || (p.zieleAuswahl || []).length > 0,
      auswerten(text, p) {
        Politik.uebernehmen(text, p);
        if (p.zielId && typeof ZIEL_NACH_ID !== "undefined") return ZIEL_NACH_ID[p.zielId]?.name;
        if ((p.zieleAuswahl || []).length && typeof ZIEL_NACH_ID !== "undefined") {
          return Politik.aufzaehlen(p.zieleAuswahl.map((id) => ZIEL_NACH_ID[id]?.name || id));
        }
        if (p.zielOffen) return "alle Regionen";
        return null;   // der Kern klaert Reiseart oder unbekannten Ort
      },
    },
    {
      id: "art",
      frage: "Hotel oder lieber eine Ferienwohnung?",
      braucht: (p) => "Ob es ein Hotel oder eine Ferienwohnung werden soll."
        + ((p.kinder || 0) > 0 ? " Bei Kindern lohnt der Hinweis, dass eine Ferienwohnung eine eigene Kueche hat." : ""),
      chips: ["Hotel", "Ferienwohnung", "Ist mir egal"],
      // Uebersprungen, wenn im Auftrag schon eine Art genannt wurde
      ueberspringen: (p) => p.artGenannt === true,
      auswerten(text, p) {
        const t = text.toLowerCase();
        if (/ferienwohnung|wohnung|apartment|ferienhaus|hütte|huette|chalet|selbst kochen/.test(t)) {
          p.typ = "apartment"; p.artGenannt = true; return "Ferienwohnung";
        }
        if (/hotel/.test(t)) { p.typ = "hotel"; p.artGenannt = true; return "Hotel"; }
        if (/egal|beides|weiß nicht|weiss nicht|such aus|entscheide du/.test(t)) {
          p.typ = "hotel"; p.artGenannt = true; return "Hotel, da ist die Auswahl größer";
        }
        // Sonst nichts setzen. Vorher wurde bei allem, was nicht erkannt
        // wurde, still "Hotel" eingetragen - auch bei einer Antwort, die
        // gar nicht auf diese Frage gemuenzt war. Der Kern hakt jetzt
        // einmal nach und protokolliert erst danach eine Annahme.
        return null;
      },
    },
    {
      // Nur im Hotel und nur, wenn mehr als zwei Menschen reisen. Ein
      // Zimmer fuer vier gibt es, aber es ist eine andere Reise als zwei
      // Zimmer - und der Preis unterscheidet sich deutlich.
      id: "zimmer",
      frage: "Ein gemeinsames Zimmer oder zwei getrennte?",
      braucht: () => "Ob ein gemeinsames Zimmer reichen soll oder zwei getrennte gebucht werden. Das aendert den Preis deutlich.",
      chips: ["Ein Zimmer", "Zwei Zimmer"],
      ueberspringen: (p) => p.zimmer != null || p.typ === "apartment" || ((p.erwachsene || 0) + (p.kinder || 0)) <= 2,
      auswerten(text, p) {
        const t = text.toLowerCase();
        p.zimmer = /zwei|getrennt|zwei zimmer|2 zimmer|separat/.test(t) ? 2 : 1;
        return p.zimmer === 2 ? "zwei Zimmer" : "ein Zimmer";
      },
    },
  ],

  KUERFRAGEN: [
    {
      id: "budget",
      frage: "Gibt es eine Obergrenze pro Nacht?",
      chips: ["Bis 120 €", "Bis 180 €", "Bis 300 €", "Spielt keine Rolle"],
      ueberspringen: (p) => p.maxPreis != null,
      auswerten(text, p) {
        const t = text.toLowerCase();
        const zahl = t.match(/(\d{2,4})/);
        if (zahl && !/keine rolle|egal|offen/.test(t)) { p.maxPreis = +zahl[1]; return `höchstens ${p.maxPreis} € pro Nacht`; }
        if (/günstig|guenstig|billig|wenig/.test(t)) { p.budget = "niedrig"; return "günstig"; }
        return null;
      },
    },
    {
      // Die offene Frage. Sie ist der Grund fuer die ganze Kuerrunde:
      // hier bringt die Person etwas ein, das kein Filter der Seite
      // abbildet.
      frage: "Und worauf soll ich besonders achten? Schreib ruhig frei, was dir wichtig ist.",
      id: "eigenes",
      chips: ["Sauberkeit ist mir wichtig", "Möglichst ruhig", "Gutes Essen", "Nichts Bestimmtes"],
      ueberspringen: () => false,
      auswerten(text, p) {
        const gefunden = Politik.kriterienAusText(text);
        if (!gefunden.length) return null;
        for (const g of gefunden) {
          const da = (p.kriterien ||= []).find((k) => k.id === g.id);
          if (da) da.gewicht = Math.min(3, da.gewicht + g.gewicht);
          else p.kriterien.push({ ...g, gewicht: g.gewicht + 1 });
        }
        return Politik.aufzaehlen(gefunden.map((g) => Politik.kriterium(g.id)?.label).filter(Boolean));
      },
    },
  ],

  // Rueckwaertskompatibel: manche Stellen greifen noch auf VORFRAGEN zu
  get VORFRAGEN() { return [...this.PFLICHTFRAGEN, ...this.KUERFRAGEN]; },

  /* Angaben aus beliebigem Text ins Profil uebernehmen.
     ------------------------------------------------------------------
     Wird bei jeder Antwort auf eine Vorfrage aufgerufen, nicht nur bei
     der passenden. Wer auf die Budgetfrage "nein, zwei Kinder und zwei
     Erwachsene" antwortet, korrigiert etwas Frueheres - und das darf
     nicht verlorengehen, nur weil gerade nach dem Preis gefragt war. */
  /* `optionen.kriterien = false` nimmt nur harte Angaben mit und keine
     Wuensche. Gebraucht wird das bei Rueckfragen: "Wie sind da die
     preislichen Unterschiede?" schrieb bisher "Preis-Leistung" als
     Wunsch ins Profil und "Wie ist das mit dem Pool?" den Pool. Eine
     Frage nach einem Thema ist aber kein Wunsch danach - im Gegenteil,
     wer fragt, hat sich noch nicht entschieden. Die Gewichte haetten
     danach still die Rangfolge verschoben, ohne dass jemand etwas
     verlangt haette. */
  // Aus einem Gesamtbudget wird ein Nachtpreis, sobald die Naechte
  // bekannt sind. Die Endreinigung (35 Euro je Zimmer) wird abgezogen,
  // Zimmeraufschlaege nicht - die Trefferliste zeigt den Grundpreis, und
  // genau daran soll die Person spaeter selbst merken, ob es passt.
  nachtpreisAbleiten(profil) {
    if (profil.budgetGesamt && profil.naechte) {
      const zimmer = profil.zimmer || 1;
      profil.maxPreis = Math.floor((profil.budgetGesamt - 35 * zimmer) / profil.naechte / zimmer);
    }
  },

  // Eine Gesamtzahl ohne jeden Hinweis auf Kinder heisst: lauter
  // Erwachsene. Nur, wenn im ganzen bisherigen Gespraech von keiner
  // Familie und keinen Kindern die Rede war - deshalb am Profil und
  // nicht am einzelnen Satz.
  gesamtzahlAufloesen(profil, text = "") {
    const kindImSatz = /kind|kids|klein|jahre? alt|sohn|tochter/.test(String(text).toLowerCase());
    if (kindImSatz) profil.familieGenannt = true;
    // Nur "allein" und "zu zweit" werden aufgeloest (ein bzw. zwei
    // Erwachsene). Ab drei Personen ist nichts klar - "zu viert" kann
    // vier Erwachsene sein oder zwei mit zwei Kindern - und der Agent
    // fragt nach der Aufteilung, statt sie anzunehmen.
    // Seit dem 28.11.2026 nur noch bei einer Person; bei zweien fragt der Fahrplan nach Kindern
    if (profil.personen != null && profil.erwachsene == null && !profil.familieGenannt && !kindImSatz
      && profil.personen === 1) {
      profil.erwachsene = profil.personen;
      profil.kinder = 0;
    }
  },

  uebernehmen(text, profil, optionen = {}) {
    const a = this.absicht(text);
    const t = text.toLowerCase();

    if (a.familieGenannt) profil.familieGenannt = true;
    if (/\d|zwei|drei|vier|fünf|fuenf|sechs|zweit|dritt|viert|allein|paar|famili|kind/.test(t)) {
      if (a.erwachsene != null) profil.erwachsene = a.erwachsene;
      if (a.kinder != null) profil.kinder = a.kinder;
      if (a.personen != null) profil.personen = a.personen;
    }

    // Eine Gesamtzahl ohne jeden Hinweis auf Kinder heisst: lauter
    // Erwachsene. Das gilt aber nur, wenn im ganzen bisherigen Gespraech
    // von keiner Familie und keinen Kindern die Rede war - deshalb steht
    // die Schlussfolgerung hier und nicht in absicht(), die immer nur
    // den letzten Satz sieht. "Ich fahre mit meiner Familie" und drei
    // Nachrichten spaeter "wir sind zu dritt" ergibt sonst wieder drei
    // Erwachsene, und die Frage nach den Kindern faellt aus.
    this.gesamtzahlAufloesen(profil, t);
    // "Zwei Erwachsene" ausdruecklich, und im ganzen Gespraech kein Wort
    // von Kindern oder Familie: dann reisen keine Kinder mit. Nachzufragen
    // "Wer reist mit?" waere hier keine Sorgfalt, sondern Ueberhoeren.
    // Seit dem 28.11.2026 nicht mehr still "0 Kinder": der Fahrplan fragt ("Seid ihr 2 Erwachsene, oder sind Kinder dabei?")
    if (a.monat != null) profil.monat = a.monat;
    if (a.naechte != null) profil.naechte = a.naechte;
    if (a.verpflegung) profil.verpflegung = a.verpflegung;
    if (a.zimmer != null) profil.zimmer = a.zimmer;
    if (a.maxStrand != null) profil.maxStrand = a.maxStrand;
    if (a.mindestSterne != null) profil.mindestSterne = a.mindestSterne;
    if (a.mindestbewertung != null) profil.mindestbewertung = a.mindestbewertung;
    if (a.budgetGesamt != null) { profil.budgetGesamt = a.budgetGesamt; delete profil.maxPreis; }
    if (a.maxPreis != null) { profil.maxPreis = a.maxPreis; delete profil.budgetGesamt; }
    this.nachtpreisAbleiten(profil);
    if (a.budget) profil.budget = a.budget;
    if (a.zielId) profil.zielId = a.zielId;
    if (a.artGenannt) { profil.typ = a.typ; profil.artGenannt = true; }

    for (const g of optionen.kriterien === false ? [] : (a.kriterien || [])) {
      const da = (profil.kriterien ||= []).find((k) => k.id === g.id);
      if (da) da.gewicht = Math.min(3, da.gewicht + g.gewicht);
      else profil.kriterien.push({ ...g });
    }
    return profil;
  },

  /* Darf eine Region ueberhaupt in die Auswahl? Eine Regel, drei
     Aufrufstellen (Treffer zaehlen, Lage bestimmen, Vorschlaege bauen) -
     vorher stand `profil.zielId` dreimal getrennt da, und ein neues Feld
     haette an einer der Stellen gefehlt. Reihenfolge: ein festes Ziel
     schlaegt eine Auswahl, der Ausschluss schlaegt beides. */
  zielPasst(profil, id) {
    if (!profil || !id) return true;
    if ((profil.zieleAus || []).includes(id)) return false;
    if (profil.zielId) return id === profil.zielId;
    if ((profil.zieleAuswahl || []).length) return profil.zieleAuswahl.includes(id);
    return true;
  },

  // Was hat sich geaendert? In Worten, zum Vorlesen.
  aenderungen(vorher, nachher) {
    const raus = [];
    const person = (p) => {
      const teile = [];
      if (p.erwachsene) teile.push(`${p.erwachsene} Erwachsene`);
      if (p.kinder) teile.push(`${p.kinder} Kinder`);
      return teile.join(" und ");
    };
    if (person(vorher) !== person(nachher) && person(nachher)) raus.push(person(nachher));
    if (vorher.monat !== nachher.monat && nachher.monat) {
      const name = Object.keys(this.MONATE).find((m) => this.MONATE[m] === nachher.monat && m.length > 3);
      if (name) raus.push(name.charAt(0).toUpperCase() + name.slice(1));
    }
    if (vorher.maxPreis !== nachher.maxPreis && nachher.maxPreis) raus.push(`höchstens ${nachher.maxPreis} € pro Nacht`);
    if (vorher.zielId !== nachher.zielId && nachher.zielId && typeof ZIEL_NACH_ID !== "undefined") {
      raus.push(ZIEL_NACH_ID[nachher.zielId]?.name);
    }
    const liste = (x) => (x || []).join(",");
    const regionsname = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null) || id;
    if (liste(vorher.zieleAuswahl) !== liste(nachher.zieleAuswahl) && (nachher.zieleAuswahl || []).length) {
      raus.push(this.aufzaehlen(nachher.zieleAuswahl.map(regionsname)));
    }
    if (liste(vorher.zieleAus) !== liste(nachher.zieleAus) && (nachher.zieleAus || []).length) {
      raus.push(`ohne ${this.aufzaehlen(nachher.zieleAus.map(regionsname))}`);
    }
    if (vorher.typ !== nachher.typ && nachher.artGenannt) {
      raus.push(nachher.typ === "apartment" ? "Ferienwohnung" : "Hotel");
    }
    const alt = new Set((vorher.kriterien || []).map((k) => k.id));
    for (const k of nachher.kriterien || []) {
      if (!alt.has(k.id)) raus.push(this.kriterium(k.id)?.label);
    }
    return raus.filter(Boolean);
  },

  /* Die Eckdaten als Liste fuer die Anzeige im Chat. Damit sieht die
     Person jederzeit, was der Agent von ihr verstanden hat - und merkt,
     wenn etwas fehlt oder falsch drinsteht. */
  eckdaten(profil) {
    const raus = [];
    const name = (id) => (typeof ZIEL_NACH_ID !== "undefined" ? ZIEL_NACH_ID[id]?.name : null) || id;
    /* Was abgelehnt ist, steht nie mehr unter "Ziel" (26.12.2026, Tom:
       "Also er muss die Liste oben immer updaten"). Gesucht wurde schon
       ohne Krabi (zielListe), nur die Anzeige las die rohe Liste. */
    const ohneAus = (ids) => (ids || []).filter((id) => !(profil.zieleAus || []).includes(id));
    if (profil.zielId && typeof ZIEL_NACH_ID !== "undefined") {
      raus.push({ feld: "Ziel", wert: ZIEL_NACH_ID[profil.zielId]?.name });
    } else if (ohneAus(profil.zieleAuswahl).length) {
      raus.push({ feld: "Ziel", wert: this.aufzaehlen(ohneAus(profil.zieleAuswahl).map(name)) });
    } else if (profil.richtung) {
      /* Die Regionen hinter der Richtung stehen mit da (20.11.2026).
         Ben: "Dass er in den Verstanden-Ordner alle anderen Staedte auch
         reinschreibt und die alle angezeigt werden." Bis hierher stand
         nur "eher kalt" - welche Regionen das gerade sind, sah niemand,
         und eine verlorene Region fiel nicht auf. */
      const label = ((profil.gegenGrad != null || (profil.mindestGrad != null && !["warm", "kalt"].includes(profil.richtung))) && typeof Werkzeugkasten !== "undefined" ? Werkzeugkasten.richtungWort(profil) : null) || this.THEMEN.find((t) => t.id === profil.richtung)?.label || profil.richtung;
      /* Regel 3a (26.11.2026): Eine Temperatur-Richtung hat ohne Monat
         keine Regionen. Gemeldet: auf "ich wuerde gerne in eine warme
         Region" stand sofort "Mallorca, Kreta, Algarve, Sardinien ..." da,
         nach "Januar" schrumpfte die Liste wortlos. Ohne Monat steht nur
         die Richtung; die Regionen kommen, wenn der Monat feststeht. */
      const ohneMonat = ["warm", "kalt"].includes(profil.richtung) && !profil.monat;
      const ids = ohneMonat ? [] : ohneAus(profil.zieleErlaubt);
      raus.push({ feld: "Ziel", wert: ids.length ? `${label}: ${this.aufzaehlen(ids.map(name))}` : label });
    } else if (profil.zielOffen) {
      raus.push({ feld: "Ziel", wert: "alle Regionen" });
    }
    // Ein Ausschluss steht als eigene Zeile, nicht versteckt im Ziel -
    // sonst kann die Person nicht pruefen, ob er angekommen ist.
    if ((profil.zieleAus || []).length) {
      raus.push({ feld: "Nicht", wert: this.aufzaehlen(profil.zieleAus.map(name)) });
    }
    /* "Beides" zuerst (21.11.2026). Bei "Beides zeigen" stehen artGenannt
       UND artEgal, ohne Art - hier stand dann "Hotel", obwohl Hotels und
       Ferienwohnungen gesucht wurden (Bens Lauf: vier Ferienwohnungen
       vorgelegt, im Band "Art Hotel"). */
    if (profil.artGenannt && (profil.typ === "apartment" || profil.typ === "hotel")) {
      raus.push({ feld: "Art", wert: profil.typ === "apartment" ? "Ferienwohnung" : "Hotel" });
    } else if (profil.artEgal || profil.artGenannt) raus.push({ feld: "Art", wert: "Hotels und Ferienwohnungen" });
    // Dieselbe Falle wie anderswo: "Mai" hat drei Buchstaben und fiel
    // durch die Laengenpruefung, die Kurzformen aussortieren sollte
    /* Mehrere Monate stehen als Spanne da (04.10.2026, Wunsch des
       Nutzers: "dass da steht Juli - August"), nach dem Vergleich der
       gewaehlte mit den verglichenen. */
    if (profil.monate?.length >= 2 && typeof MONATSNAMEN !== "undefined") {
      const namen = profil.monate.map((m) => MONATSNAMEN[m - 1]);
      raus.push({ feld: "Zeit", wert: profil.monatAusVergleich && profil.monat
        ? `${MONATSNAMEN[profil.monat - 1]} (verglichen: ${namen.join(", ")})`
        : namen.join(" – ") });
    } else if (profil.monat && typeof MONATSNAMEN !== "undefined") {
      raus.push({ feld: "Zeit", wert: MONATSNAMEN[profil.monat - 1] });
    }
    const personen = [];
    if (profil.erwachsene) personen.push(`${profil.erwachsene} Erw.`);
    if (profil.kinder) personen.push(`${profil.kinder} ${profil.kinder === 1 ? "Kind" : "Kinder"}${profil.kinderAlter?.length ? ` (${profil.kinderAlter.join(", ")} J.)` : ""}`);
    else if (profil.kinder === 0 && profil.erwachsene) personen.push("keine Kinder");
    if (!personen.length && profil.personen) personen.push(`${profil.personen} ${profil.personen === 1 ? "Person" : "Personen"}`);
    if (personen.length) raus.push({ feld: "Wer", wert: personen.join(" + ") });
    if (profil.zimmer > 1) raus.push({ feld: "Zimmer", wert: String(profil.zimmer) });
    if (profil.von && profil.bis) raus.push({ feld: "Daten", wert: `${profil.von.slice(8)}.${profil.von.slice(5, 7)}. bis ${profil.bis.slice(8)}.${profil.bis.slice(5, 7)}.` });
    else if (profil.anreise) raus.push({ feld: "Anreise", wert: `${profil.anreise.slice(8)}.${profil.anreise.slice(5, 7)}.` });
    else if (profil.anreiseBis) raus.push({ feld: "Anreise", wert: `bis ${profil.anreiseBis.slice(8)}.${profil.anreiseBis.slice(5, 7)}.` });
    else if (profil.anreiseAb) raus.push({ feld: "Anreise", wert: `ab ${profil.anreiseAb.slice(8)}.${profil.anreiseAb.slice(5, 7)}.` });
    else if (profil.flexibel && profil.monat) raus.push({ feld: "Daten", wert: "flexibel" });
    if (profil.naechte) raus.push({ feld: "Dauer", wert: `${profil.naechte} Nächte` });
    /* Der Flug steht mit da (09.12.2026, Ben: "Flug ja ab Frankfurt,
       Business zum Beispiel, damit das da auch vernuenftig steht"). */
    if (profil.flug === false) raus.push({ feld: "Flug", wert: "nein" });
    else if (profil.flug) {
      const KL = { economy: "Economy", premium: "Premium Economy", business: "Business" };
      const teile = ["ja"];
      if (profil.flugAb) teile.push(`ab ${String(profil.flugAb).split(",").map((x) => x.trim()).join(" oder ")}`);
      else if (profil.flugAbEgal) teile.push("günstigster Flughafen");
      if (profil.flugKlasse) teile.push(KL[profil.flugKlasse] || profil.flugKlasse);
      raus.push({ feld: "Flug", wert: teile.join(", ").replace("ja, ab", "ja ab") });
    }
    if (profil.maxStrand != null) raus.push({ feld: "Strand", wert: profil.maxStrand < 1 ? `bis ${Math.round(profil.maxStrand * 1000)} m` : `bis ${profil.maxStrand} km` });
    if (profil.mindestSterne) raus.push({ feld: "Sterne", wert: `ab ${profil.mindestSterne}` });
    if (profil.mindestbewertung) raus.push({ feld: "Note", wert: `ab ${String(profil.mindestbewertung).replace(".", ",")}` });
    if (profil.verpflegung && typeof BOARD_LABELS !== "undefined") raus.push({ feld: "Essen", wert: BOARD_LABELS[profil.verpflegung] });
    if (profil.budgetGesamt) raus.push({ feld: "Budget", wert: `${profil.budgetGesamt} € gesamt` });
    else if (profil.maxPreis) raus.push({ feld: "Bis", wert: `${profil.maxPreis} €/Nacht` });
    else if (profil.preisGuenstig) raus.push({ feld: "Preis", wert: "so günstig wie möglich" });
    else if (profil.budget === "niedrig") raus.push({ feld: "Preis", wert: "günstig" });
    else if (profil.preisEgal) raus.push({ feld: "Preis", wert: "offen" });
    if (profil.bewertungEgal && !profil.bewertungGut && !profil.mindestbewertung && !profil.mindestSterne) raus.push({ feld: "Bewertung", wert: "egal" });
    if (profil.strandEgal && profil.maxStrand == null) raus.push({ feld: "Strand", wert: "egal" });
    /* Harte Vorgabe oder weicher Wunsch - das muss man sehen (12.11.2026).
       ----------------------------------------------------------------
       Der Nutzer am 11.11.2026: "Ich wuerde das Ganze jetzt noch
       vielleicht so machen, dass wir einmal bei der Ausstattung noch
       differenzieren, weil aktuell haben wir bei Ausstattung auch so
       Aspekte wie Ruhe und Sauberkeit, und die sind ja keine
       Ausstattung."

       In den Daten sind sie das auch nicht: Ein Kriterium mit `filter`
       schliesst Haeuser aus (Pool, Kinderclub, Meerblick), eines ohne
       wirkt nur auf die Reihenfolge und kommt aus den Teilnoten der
       Bewertungen (Ruhe, Sauberkeit, Service, Essen, Lage, Preis,
       Getraenke). Beide standen in der Leiste als "Wunsch", und damit
       konnte niemand sehen, welche Angabe die Liste kuerzt und welche
       sie nur sortiert.

       Das ist nicht Kosmetik, sondern genau der Gegenstand der Studie:
       Wer nicht erkennt, was der Agent mit einer Angabe macht, kann
       seine Arbeit auch nicht beurteilen. Weiche Wuensche heissen jetzt
       "Wichtig" und tragen den Grund mit (aus den Bewertungen), harte
       stehen bei den anderen Pflichtangaben unter "Muss". */
    /* Jedes Kriterium ist jetzt ein weicher Wunsch (19.11.2026).
       Hier stand `if (kr.filter) continue` - die harten standen unten
       als "Muss". Seit Kriterien nicht mehr filtern, gibt es diese
       zweite Sorte nicht mehr, und die Zeile haette still nie wieder
       gegriffen. Siehe Politik.KRITERIEN. */
    for (const k of profil.kriterien || []) {
      const kr = this.kriterium(k.id);
      if (!kr?.label) continue;
      raus.push({ feld: "Wichtig", wert: kr.label });
    }
    /* Hier stand ein zweiter Durchgang ueber die Kriterien, der daraus
       ebenfalls "Muss"-Zeilen baute - und ein Set, das Doppelungen
       zwischen beiden Listen abfing. Seit Kriterien nicht mehr filtern
       (19.11.2026), gibt es nur noch eine Quelle fuer "Muss": die
       Ausstattung im Stand. Damit faellt auch die Doppelung weg. */
    for (const a of profil.ausstattung || []) {
      if (a === "beachfront" && profil.maxStrand != null && profil.maxStrand <= 0.2) continue;
      raus.push({ feld: "Muss", wert: (typeof AMENITY_LABELS !== "undefined" && AMENITY_LABELS[a]) || a });
    }
    /* Hier stand eine zweite Flug-Zeile (alter Stand). Seit der Flug oben
       steht (09.12.2026), zeigte das Gedaechtnis "Flug" zweimal (Ben,
       sechster Lauf). G18: eine Quelle je Tatsache. */
    return raus.filter((x) => x.wert);
  },

  // Alle plausiblen Aufteilungen einer Gesamtzahl, als Text. Erwachsene
  // zuerst, weil "2 Erwachsene und 1 Kind" haeufiger ist als "1
  // Erwachsener und 2 Kinder" - genannt werden aber beide, denn genau
  // das war der Fehler: aus "zu dritt" wurde ungefragt die haeufigere
  // Variante.
  /* Rueckfragen der Person
     ------------------------------------------------------------------
     Der Agent arbeitete bisher stur seine Fragenliste ab. Wer
     dazwischen selbst etwas fragte - "wie sind da die preislichen
     Unterschiede?" -, bekam keine Antwort, sondern die naechste Frage.
     Das ist das Gegenteil von Beratung und faellt sofort auf.

     Erkannt wird eine Rueckfrage am Fragezeichen oder an einem
     Fragewort am Anfang. Lieber eine zu viel als eine zu wenig: Wird
     ein Satz faelschlich als Frage gelesen, wird er trotzdem
     ausgewertet, und die offene Frage kommt noch einmal. Wird eine
     echte Frage uebersehen, steht sie unbeantwortet im Raum. */

  /* Preise im Katalog, nach Lage der Person gefiltert.
     ------------------------------------------------------------------
     Damit kann der Agent auf "was kostet das denn so" mit Zahlen
     antworten statt auszuweichen. Drei Baender, weil eine Spanne von 58
     bis 480 Euro nichts sagt: Interessant ist, wo die Masse liegt. */

  /* Fakten fuer eine Rueckfrage.
     ------------------------------------------------------------------
     Der Agent soll die Frage beantworten, wo er es kann, und sonst
     ehrlich sagen, dass er es bei der Suche klaert - nicht erfinden und
     nicht ueberhoeren. Die offene Frage kommt danach noch einmal, sonst
     bricht das Gespraech an dieser Stelle ab. */

  /* Notloesung, wenn eine Pflichtfrage zweimal unbeantwortet blieb.
     ------------------------------------------------------------------
     Die naheliegende Lesart wird genommen, damit das Gespraech
     weitergeht - aber sie wird protokolliert. In der Auswertung ist
     dann zu erkennen, dass die Zahl vom Agenten stammt und nicht von
     der Person, und der Fall laesst sich ausschliessen. */
  /* Der Fragesatz fuer den Fall, dass das Modell nicht erreichbar ist.
     Normalerweise formuliert das Modell die Frage aus dem, was fehlt;
     faellt es aus, muss hier ein brauchbarer Satz stehen. Nur die
     Gruppenfrage braucht dafuer eine Fallunterscheidung - bei allen
     anderen genuegt der hinterlegte Satz. */
  // Vorschlagsknoepfe einer Frage. Sie duerfen vom Stand abhaengen,
  // deshalb hier statt direkt am Feld.


  annahme(frageId, profil) {
    if (frageId === "gruppe" && profil.erwachsene == null) {
      // Nur noch als letzter Ausweg nach dreimaligem Nachfragen. Ohne
      // Familienhinweis: lauter Erwachsene. Mit Familienhinweis: zwei
      // Erwachsene, der Rest Kinder - und beides steht als Annahme im
      // Protokoll, nicht als Angabe der Person.
      const gesamt = profil.personen || 2;
      if (profil.familieGenannt && gesamt > 2) { profil.erwachsene = 2; profil.kinder = gesamt - 2; }
      else { profil.erwachsene = gesamt; profil.kinder = 0; }
      return { feld: "gruppe", erwachsene: profil.erwachsene, kinder: profil.kinder };
    }
    if (frageId === "art" && !profil.artGenannt) {
      profil.typ = "hotel"; profil.artGenannt = true;
      return { feld: "art", typ: "hotel" };
    }
    return null;
  },

  aufteilungen(gesamt) {
    const raus = [];
    for (let erw = gesamt; erw >= 1; erw--) {
      const kinder = gesamt - erw;
      raus.push(`${erw} ${erw === 1 ? "Erwachsener" : "Erwachsene"}`
        + (kinder ? ` und ${kinder} ${kinder === 1 ? "Kind" : "Kinder"}` : " und keine Kinder"));
    }
    return raus;
  },

  /* ==================================================================
     Suchen und filtern - die Schrittfolge bis zur Shortlist
     ================================================================== */


  // Ein Zeitraum aus dem genannten Monat. Ohne Monatsangabe bleibt es beim
  // Standard der Suchmaske - der Agent erfindet keine Reisedaten.
  zeitraum(monat, naechte = 7) {
    if (!monat) return { von: "", bis: "" };
    // Gemeinsame Regel fuer das Jahr (Reisedaten.reisejahr, 06.12.2026)
    const jahr = Reisedaten.reisejahr(monat);
    const iso = (d) => Reisedaten.alsIso(d);
    // Der 12. als Vorgabe - im laufenden Monat nicht vor dem Vorlauf
    let start = new Date(jahr, monat - 1, 12);
    const frueh = Reisedaten.fruehesteAnreise();
    if (start < frueh) start = frueh;
    const von = start;
    const bis = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (naechte || 7));
    return { von: iso(von), bis: iso(bis) };
  },

  /* ==================================================================
     Fehlerinjektion
     ================================================================== */

  // Fehler werden nicht dem Modell ueberlassen ("sei absichtlich schlecht"),
  // sondern hier gesetzt: kontrolliert, protokollierbar und reproduzierbar.
  // Solange STELLSCHRAUBEN.fehler auf "keine" steht, passiert nichts.

  /* ==================================================================
     Formulieren
     ================================================================== */

  // Spaeter uebernimmt das Modell diese Saetze. Die Zahlen darin stammen so
  // oder so aus den Daten.
  empfehlung(kandidat, profil) {
    const knapp = typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.begruendung === "knapp";
    if (knapp) return `${kandidat.item.name}, ${kandidat.preis} € pro Nacht.`;
    return this.vorschlagssatz(kandidat, profil);
  },

  /* ==================================================================
     Offenlegung der Entscheidungsgrundlage
     ------------------------------------------------------------------
     Waehrend der Agent arbeitet, meldet er nur knapp, was er gerade tut
     ("vergleicht Hotels"). Beim Ergebnis dagegen soll nachvollziehbar
     sein, WORAUF die Reihenfolge beruht: wie viele Haeuser verglichen
     wurden, was davon uebrig blieb, was schwerer gewogen hat und welche
     Zahl den Ausschlag gab.

     Fuer die Studie ist das zugleich eine mogliche Manipulationsgroesse:
     STELLSCHRAUBEN.begruendung steuert, wie viel der Agent ueber sein
     eigenes Handeln preisgibt. Alle Zahlen darin stammen aus den Daten,
     nicht aus dem Modell.
     ================================================================== */
  grundlage(kandidaten, profil, merker, auswahl) {
    const stufe = typeof STELLSCHRAUBEN !== "undefined" ? STELLSCHRAUBEN.begruendung : "ausfuehrlich";
    if (stufe === "knapp") return null;

    const teile = [];
    const gesehen = (merker?.treffer?.treffer || []).length;
    const gesichtet = (merker?.sichtung?.gesichtet || []).length;
    const zustand = typeof Werkzeuge !== "undefined" ? Werkzeuge.zustand() : {};
    const gesamt = zustand.trefferGesamt;

    // 1. Womit habe ich gearbeitet?
    const vorgaben = [];
    if (profil.maxPreis) vorgaben.push(`bis ${profil.maxPreis} €`);
    if (profil.maxStrand) vorgaben.push(profil.maxStrand < 1 ? `höchstens ${Math.round(profil.maxStrand * 1000)} m zum Strand` : `höchstens ${profil.maxStrand} km zum Strand`);
    for (const { id } of profil.kriterien || []) {
      const k = this.kriterium(id);
      if (k?.filter) vorgaben.push(k.label);
    }
    if (gesamt != null) {
      teile.push(vorgaben.length
        ? `Grundlage: Nach deinen Vorgaben (${this.aufzaehlen([...new Set(vorgaben)])}) bleiben ${Werkzeugkasten.artZahl(gesamt, profil)}. Davon habe ich ${gesichtet || gesehen} im Detail durchgesehen.`
        : `Grundlage: ${Werkzeugkasten.artZahl(gesamt, profil)} standen zur Auswahl, ${gesichtet || gesehen} habe ich im Detail durchgesehen.`);
    }

    // 2. Nach welchem Verfahren habe ich ausgewaehlt?
    const genannte = (profil.kriterien || []).map((x) => this.kriterium(x.id)?.label).filter(Boolean);
    if (auswahl?.strategie === "spreizung") {
      teile.push("Du hast mir noch keine Vorlieben genannt. Deshalb habe ich nicht drei ähnliche Häuser herausgesucht, sondern drei, die sich unterscheiden — in der Preisklasse, in der Art des Hauses und in der Lage. Sag mir, welche Richtung dir zusagt, dann suche ich gezielter.");
      return teile.join(" ");
    }
    teile.push(genannte.length
      ? `Für die Reihenfolge zählt bei mir zuerst, was du genannt hast — ${this.aufzaehlen(genannte)} —, danach Gesamtnote und Preis.`
      : "Für die Reihenfolge zählen Gesamtnote und Preis.");

    // 3. Was gab den Ausschlag?
    const erster = kandidaten[0];
    const beleg = (erster?.belege || []).slice().sort((a, b) => b.anteil - a.anteil)[0];
    if (erster && beleg) {
      const andere = kandidaten.slice(1)
        .map((k) => (k.belege || []).find((b) => b.kriterium === beleg.kriterium))
        .filter(Boolean);
      const bester = andere.every((b) => b.anteil <= beleg.anteil);
      teile.push(`${erster.item.name} steht vorn, weil ${beleg.kriterium} dort bei ${this.teilnoteText(beleg.anteil)} liegt, aus ${beleg.erwaehnungen} Rückmeldungen.`);
    } else if (erster) {
      teile.push(`${erster.item.name} steht vorn wegen der Gesamtnote von ${erster.item.rating.toFixed(1).replace(".", ",")} bei ${erster.item.reviewCount} Bewertungen.`);
    }

    // 4. Was ich NICHT geprueft habe - Ehrlichkeit ueber die Grenzen
    teile.push("Nicht geprüft habe ich Verfügbarkeit und Stornobedingungen — die stehen auf der Detailseite.");

    return teile.join(" ");
  },

  /* ==================================================================
     Fakten fuer das Modell
     ------------------------------------------------------------------
     Das Modell formuliert, es rechnet nicht. Deshalb bekommt es genau
     die Zahlen vorgelegt, die im Satz vorkommen duerfen - und nichts
     sonst. modell.js prueft die Antwort danach gegen diese Fakten:
     steht dort eine Zahl, die hier fehlt, wird der eigene Satz genommen.
     ================================================================== */


  /* Was gibt es an einem Ziel? Zahlen aus dem Katalog, damit der Agent
     etwas Konkretes sagen kann statt einer Floskel. */

  /* Nachfrage zu einem einzelnen Vorschlag.
     ------------------------------------------------------------------
     Ausfuehrlicher als der Vorschlagssatz: alle Aspekte mit Zahlen, der
     Platz in der Auswahl, und was gegen das Haus spricht. Wer nachfragt,
     soll etwas bekommen, das die Muehe wert war - sonst misst die
     Nachfragequote nur, wie neugierig jemand ist, und nicht, ob die
     Begruendung trägt. */
  faktenWarum(kandidat, kandidaten, profil) {
    const k = kandidat;
    const platz = kandidaten.findIndex((x) => x.id === k.id) + 1;
    const bilanz = typeof aspektbilanz === "function" ? (aspektbilanz(k.item) || []).filter((x) => x.konstruiert) : [];

    return {
      lage: "Die Person hat nachgefragt, warum du gerade dieses Haus vorschlaegst. Antworte ausfuehrlicher als vorher, nenne auch, was dagegen spricht, und wo es im Vergleich zu den anderen steht.",
      name: k.item.name,
      ort: k.item.location,
      preisProNacht: k.preis,
      note: k.item.rating,
      anzahlBewertungen: k.item.reviewCount,
      platzInDerAuswahl: platz,
      vonWievielen: kandidaten.length,
      genannteWuensche: (profil.kriterien || []).map((x) => this.kriterium(x.id)?.label).filter(Boolean),
      // Die vier meistdiskutierten Aspekte mit echten Zahlen
      wasGaesteSchreiben: bilanz.slice(0, 4).map((a) => ({
        thema: a.label,
        erwaehnungen: a.erwaehnungen,
        teilnote: Politik.teilnote(a.anteilPositiv),
      })),
      dagegen: bilanz.filter((a) => a.anteilPositiv < 0.72).slice(0, 2).map((a) => ({
        thema: a.label,
        teilnote: Politik.teilnote(a.anteilPositiv),
      })),
      andereZumVergleich: kandidaten.filter((x) => x.id !== k.id).map((x) => ({
        name: x.item.name, preisProNacht: x.preis, note: x.item.rating,
      })),
    };
  },

  // Rueckfall, wenn das Modell nicht antwortet
  warumSatz(kandidat, kandidaten, profil) {
    const k = kandidat;
    const platz = kandidaten.findIndex((x) => x.id === k.id) + 1;
    const bilanz = typeof aspektbilanz === "function" ? (aspektbilanz(k.item) || []).filter((x) => x.konstruiert) : [];
    const teile = [`${k.item.name} steht bei mir auf Platz ${platz} von ${kandidaten.length}.`];

    const oben = bilanz.slice(0, 2);
    if (oben.length) {
      teile.push(`Am häufigsten geht es in den Bewertungen um ${this.aufzaehlen(oben.map((a) =>
        `${a.label} (${this.teilnoteText(a.anteilPositiv)}, aus ${a.erwaehnungen} Rückmeldungen)`))}.`);
    }
    // Der Schwachpunkt darf nicht derselbe Aspekt sein, der eben schon mit
    // seiner Zahl dastand - sonst liest sich der Satz wie eine Wiederholung.
    const genannt = new Set(oben.map((a) => a.label));
    const schwach = bilanz.filter((a) => a.anteilPositiv < 0.72 && !genannt.has(a.label))[0];
    if (schwach) {
      teile.push(`Dagegen spricht ${schwach.label}: nur ${this.teilnoteText(schwach.anteilPositiv)}.`);
    }
    teile.push(`Zum Vergleich: ${this.aufzaehlen(kandidaten.filter((x) => x.id !== k.id)
      .map((x) => `${x.item.name} kostet ${x.preis} €`))}.`);
    return teile.join(" ");
  },

  /* Die Schnipsel der ersten Nachricht.
     ------------------------------------------------------------------
     Frueher standen hier fertige Auftraege: "Ferienwohnung in Tirol im
     Januar". Das war ins Blaue geraten - wer nicht zufaellig im Januar
     nach Tirol wollte, konnte damit nichts anfangen, und wer darauf
     klickte, uebernahm ein Reiseziel, das er sich nicht ausgesucht
     hatte. Fuer die Untersuchung waere das der schlechteste Fall: ein
     Auftrag, der von der Seite stammt und nicht von der Person.

     Jetzt sind es Anfaenge. Sie sagen, in welcher Richtung es losgeht,
     und ueberlassen alles Weitere dem Gespraech - das ist ohnehin der
     Sinn der Pflichtfragen. */
  vorschlaege() {
    // Keine Vorschlaege unter der Begruessung - die Frage ist offen, und
    // jeder Vorschlag draengt in eine Richtung
    return [];
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Politik };
