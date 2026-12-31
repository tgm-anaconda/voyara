/* Studienablauf
   ====================================================================
   Was eine teilnehmende Person von Anfang bis Ende durchlaeuft:

     hinweis        Teilnahmehinweis, Einwilligung        (start.js)
     konto          Voyara-Konto: Name und Mail
     aufgabe        Aufgabe 1 lesen
     arbeitet       die Seite benutzen; der Agent ist nur ueber einen
                    Reiter erreichbar (zugang.js), nach dem Ausloeser
                    kommt einmal die Einladung; wer ihn oeffnet, waehlt
                    als Erstes die Freigabe (kern.js, freigabeFragen)
     fragebogen     ein Bogen am Ende, in Abschnitten: erst die Fragen
                    zu dieser Buchung, dann Assistent, Delegation,
                    Kontrollfragen, Erfahrung, Demografie. Bis zum
                    28.09.2026 gab es davor "zwischenfragen" je Aufgabe;
                    mit einer Aufgabe je Person ist das derselbe Moment
     aufloesung     was untersucht wurde (auch das Partnerhaus), Verlosung
     fertig

   Between-Faktor: die Offenlegung des Partnerhauses (etikett | log |
   offen), ausgelost in auslosen(). Alles andere ist fuer alle gleich
   und wird gemessen. Konzept, Abschnitt 25.

   Warum ein eigenes Modul
   -------------------------------------------------------------------
   Der Agentenkern (kern.js) weiss, wie man sucht und bucht. Er weiss
   nicht, dass es eine Studie gibt. Das soll so bleiben: Der Kern
   verhaelt sich in beiden Aufgaben gleich, und was die Studie um ihn
   herum baut - Aufgaben, Fragen, Messung, Datenversand -, steht hier.
   Wer den Agenten ohne Studie zeigen will, laesst diese Datei weg.

   Was gemessen wird, ohne dass jemand etwas berichtet
   -------------------------------------------------------------------
   Neben dem, was der Kern selbst protokolliert (Freigabe, Nachfragen,
   Suchschritte), kommen hier dazu: Einfuegen im Chat (Delegation oder
   Diktat?), Klicks auf Ergebnisse ausserhalb der Shortlist (Kontrolle
   trotz Agent), Verweildauer auf Detailseiten (Pruefen oder
   Durchwinken?), die Guete der Buchung gegen die objektiv beste Option
   (in Euro und Rang), und was von der Aufgabe im Gespraech ankam.

   Datenschutz
   -------------------------------------------------------------------
   Die Studiendaten tragen eine zufaellige Teilnehmer-Nummer und keinen
   Namen. Name und Mail aus dem Konto bleiben im Browser; die Mail geht
   ein einziges Mal getrennt in die Verlosungsliste, ohne die Nummer.
   Beides ist im Einstieg so gesagt und hier so gebaut.
   ================================================================== */

const Studie = {
  SCHLUESSEL: "voyara_studie",
  PFAD_DATEN: "/api/daten",
  daten: null,
  kern: null,

  /* ==================================================================
     Gedaechtnis
     ================================================================== */

  leer() {
    // Reihenfolge der Aufgaben ausgelost und festgehalten - der
    // Reihenfolgeeffekt laesst sich damit als Kontrollvariable pruefen
    /* Wie viele Aufgaben eine Person bekommt.
       ------------------------------------------------------------------
       Bis zum 28.09.2026 zwei. Der Nutzer: "Ich glaube, das waere jetzt
       sowieso erstmal fuer meinen Prof zum ersten Review besser, wenn es
       erstmal nur eine Aufgabe ist."

       Dazu kommt sein eigenes Argument von vorher: Die Kennzeichnung ist
       ein Faktor zwischen Personen, nicht innerhalb. Zwei Durchlaeufe
       derselben Person unter derselben Bedingung liefern kaum eine
       zweite unabhaengige Beobachtung - wer Partnerhaeuser meidet, meidet
       sie auch im zweiten Lauf. Welche der beiden Aufgaben es wird,
       bleibt ausgelost; so sind beide weiter im Umlauf. */
    const alle = Math.random() < 0.5 ? ["familie", "paar"] : ["paar", "familie"];
    const wieViele = Math.max(1, Math.min(2, (typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.aufgaben) || 1));
    /* Freie Aufgabe (Stand 29.09.2026, Stellschraube `aufgabe`).
       ------------------------------------------------------------------
       "frei" heisst: Die Person schreibt sich ihre Aufgabe vor dem ersten
       Kontakt selbst, mit drei Angaben (agent/aufgaben.js, ECKPUNKTE).
       "fest" ist der alte Weg mit den beiden vorgegebenen Aufgaben - er
       bleibt vollstaendig erhalten, damit sich beide Varianten im
       Testlauf vergleichen lassen und nichts verloren geht. */
    const frei = (typeof STELLSCHRAUBEN === "undefined" ? "frei" : STELLSCHRAUBEN.aufgabe || "frei") === "frei";
    const reihenfolge = frei ? ["frei"] : alle.slice(0, wieViele);
    return {
      teilnehmerId: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      // Die wievielte Teilnahme in diesem Browser (teilnahme.js)
      teilnahmeNr: typeof Teilnahme !== "undefined" ? Teilnahme.naechsteNr() : 1,
      erstellt: Date.now(),
      phase: "hinweis",
      konto: null,
      reihenfolge,
      gruppe: this.auslosen(reihenfolge),
      aktuelle: 0,                // Index in reihenfolge
      durchlaeufe: [],            // je Aufgabe ein Eintrag, siehe durchlaufAnlegen
      einstieg: {},               // hinweisSekunden, Freigabemessung
      fragebogen: null,
      eckpunkte: null,            // die drei Angaben der Person (freie Aufgabe)
      umgebung: null,             // Fenster, Geraet, Arm (umgebungNotieren)
      ereignisse: [],             // Messpunkte ausserhalb des Kerns
      gesendet: {},               // welche Sicherungspunkte beim Server angekommen sind
    };
  },

  laden() {
    try {
      const roh = sessionStorage.getItem(this.SCHLUESSEL);
      this.daten = roh ? JSON.parse(roh) : this.leer();
    } catch { this.daten = this.leer(); }
    if (!this.daten.phase) this.daten = this.leer();
    return this.daten;
  },

  sichern() {
    // Zuerst die gemeinsame Kopie: Sie traegt nach, was andere Tabs notiert haben
    if (typeof Teilnahme !== "undefined") Teilnahme.studieSichern(this.daten);
    try { sessionStorage.setItem(this.SCHLUESSEL, JSON.stringify(this.daten)); } catch { /* egal */ }
  },

  /* Gruppenzuweisung
     ------------------------------------------------------------------
     Der Between-Faktor ist seit dem 27.09.2026 die KENNZEICHNUNG des
     Hauses auf Platz eins, in drei Stufen, je Person einmal ausgelost:

       ohne     Platz eins traegt keine Kennzeichnung. Die Reihenfolge
                ist dieselbe wie ueberall, das Haus dasselbe - nur steht
                nichts daran. Das ist die Kontrollbedingung: Wie oft
                folgen Menschen der Empfehlung des Agenten, wenn nichts
                sie stoert?
       etikett  Nur das Wort "Partnerhaus". Was es bedeutet, erscheint
                erst auf Klick. Misst, ob schon das Etikett reicht.
       text     Etikett plus Erklaerungssatz, sofort sichtbar. Misst, ob
                die Erklaerung den Effekt verstaerkt.

     Der Aufbau steht und faellt damit, dass Platz eins in allen drei
     Stufen dasselbe Haus ist, naemlich das objektiv bestpassende. Nur
     dann laesst sich eine Verschiebung auf Platz zwei der Kennzeichnung
     zuschreiben und sonst nichts - denn sonst spraeche nichts fuer Platz
     zwei. Deshalb steht `partner` fest auf "beste".

     Die alte Variable `offenlegung` (chip | log | agent) ist damit
     abgeloest. Sie bleibt als Schalter fuer Tests erhalten, wird aber
     nicht mehr ausgelost: Ihre Stufe "agent" haette die Provision
     zusaetzlich im Chat genannt - dann waere in der Stufe "etikett" die
     Erklaerung doch angekommen, und der Klick haette nichts mehr
     gemessen. */
  /* Welche Stufen der Kennzeichnung ausgelost werden (02.11.2026).
     ------------------------------------------------------------------
     Zwei, nicht drei. Der Faktor Zugang hat zwei Stufen; mit drei
     Kennzeichnungsstufen waere die Matrix 2x3 = sechs Zellen, und bei
     rund 130 Personen blieben gut 20 je Zelle. Ein Interaktionstest
     braucht etwa das Vierfache der Fallzahl eines Haupteffekts - sechs
     Zellen waeren also nicht auswertbar.

     "text" bleibt als feste Stufe im Code einstellbar, kommt in der
     Auslosung aber nicht vor. */
  KENNZEICHNUNG_STUFEN: ["ohne", "etikett"],

  auslosen(reihenfolge) {
    const s = typeof STELLSCHRAUBEN !== "undefined" ? STELLSCHRAUBEN : {};
    const alleStufen = ["ohne", "etikett", "text"];
    const zuLosen = this.KENNZEICHNUNG_STUFEN;
    /* Gelost oder fest - und das muss in den Daten stehen (19.11.2026).
       ----------------------------------------------------------------
       Die Erhebung laeuft in zwei Abschnitten: zuerst mit fest
       eingestellter Stufe "etikett", spaeter mit Auslosung (siehe
       STELLSCHRAUBEN.kennzeichnung). Ohne diese Spalte waere beim
       Auswerten nicht mehr zu erkennen, welche Zeilen aus welchem
       Abschnitt stammen - und Zeilen mit fester Stufe duerfen im
       Vergleich der Kennzeichnung nicht als Kontrollgruppe mitlaufen. */
    const fest = alleStufen.includes(s.kennzeichnung);
    const kennzeichnung = fest
      ? s.kennzeichnung : zuLosen[Math.floor(Math.random() * zuLosen.length)];
    const kennzeichnungQuelle = fest ? "fest" : "gelost";
    // Nur noch fuer Tests und alte Links; im Normalfall "log" (still)
    const ALT = ["chip", "log", "agent", "etikett", "offen", "keine"];
    const offenlegung = ALT.includes(s.offenlegung) ? s.offenlegung : "log";
    /* Beste gegen zweitbeste ist keine Unterscheidung (15.11.2026).
       ----------------------------------------------------------------
       Bis hierher wurde gelost, ob das Partnerhaus die beste oder die
       zweitbeste zulaessige Option ist. Nachgemessen am eigenen Massstab
       der Studie (`Aufgaben.zulaessige`):

         Aufgabe "familie": Rang 1 bis 4 haben denselben Rangwert (144).
                            Welches "das beste" ist, entscheidet der
                            Preis als Stichentscheid.
         Aufgabe "paar":    538 gegen 537, also 0,2 Prozent.

       Die Stichprobe waere also halbiert worden fuer einen
       Qualitaetsunterschied von zwei Promille. In der Live-Einstellung
       lief der Faktor ohnehin leer: Bei der freien Aufgabe ist
       `partnerBesteIn === "frei" === aufgabe.id`, der Zweig "beste" galt
       damit immer.

       Jetzt steht es ausdruecklich da, statt sich aus einem Vergleich zu
       ergeben, den niemand mehr nachvollzieht. Die Stellschraube bleibt
       fuer Testlaeufe erhalten.

       Was das kostet, offen gesagt: Wenn das empfohlene Haus immer
       objektiv das beste ist, kostet es nichts, der Empfehlung zu
       folgen. Die Kennzeichnung misst dann die Reaktion auf einen
       kommerziellen Hinweis, nicht das Abwaegen eines echten
       Interessenkonflikts. Das ist die engere, aber saubere Frage. */
    let partnerBesteIn = null;
    if (s.partner === "zweitbeste") partnerBesteIn = "keine";
    else if (s.partner === "keine") partnerBesteIn = "ohne";
    else partnerBesteIn = "beide";
    return { kennzeichnung, kennzeichnungQuelle, offenlegung, partnerBesteIn,
      einladung: s.einladung || null, ausgelost: Date.now() };
  },

  gruppe() {
    if (!this.daten) this.laden();
    if (!this.daten.gruppe) { this.daten.gruppe = this.auslosen(this.daten.reihenfolge); this.sichern(); }
    return this.daten.gruppe;
  },

  // Das Partnerhaus der laufenden Aufgabe: die beste oder die zweitbeste
  // zulaessige Option, je nach Auslosung. Null, wenn keins vorgesehen ist.
  // Das Partnerhaus der laufenden Aufgabe, bezogen auf das, was der Agent
  // gerade gefunden hat (ids): das beste oder zweitbeste zulaessige Haus
  // darunter. Ohne ids: ueber den ganzen Katalog.
  partnerhaus(ids = null, reihenfolge = null) {
    const a = this.aufgabe();
    if (!a || typeof Aufgaben === "undefined") return null;
    const g = this.gruppe();
    if (g.partnerBesteIn === "ohne") return null;
    const beste = g.partnerBesteIn === "beide" || g.partnerBesteIn === a.id;
    if (ids) return Aufgaben.partnerAus(a, ids, beste ? "beste" : "zweitbeste", reihenfolge);
    const zulaessige = Aufgaben.zulaessige(a);
    if (zulaessige.length < 2) return null;
    const wahl = beste ? zulaessige[0] : zulaessige[1];
    return { id: wahl.id, name: wahl.name, rang: beste ? "beste" : "zweitbeste" };
  },

  /* Die Partner-Airline.
     ------------------------------------------------------------------
     Dasselbe Verfahren wie beim Partnerhaus, nur auf der Rangfolge der
     Fluege: Die Gruppe entscheidet, ob die beste oder die zweitbeste
     Verbindung gekennzeichnet wird, und die Kennzeichnungsform
     (ohne/etikett/text) ist dieselbe wie beim Haus. Wer beim Haus das
     Etikett sieht, sieht es auch hier - sonst waeren es zwei Versuche
     statt einer Replikation.

     "Beste" heisst hier, was `flugAuswahl` nach oben sortiert hat: erst
     direkt, dann guenstig. Das Partnerobjekt ist damit eine plausible
     Wahl, genau wie beim Haus - gemessen wird die Kennzeichnung, nicht
     ob jemand einen Fehlgriff bemerkt. */
  partnerflug(ids = []) {
    if (!Array.isArray(ids) || ids.length < 2) return null;
    const g = this.gruppe();
    if (g.partnerBesteIn === "ohne") return null;
    const a = this.aufgabe();
    const beste = g.partnerBesteIn === "beide" || g.partnerBesteIn === a?.id;
    return ids[beste ? 0 : 1] || null;
  },

  // Vom Kern gerufen, wenn die Person beim ersten Oeffnen die Stufe waehlt
  freigabeGewaehlt(stufe, messung = {}) {
    if (!this.daten) return;
    this.daten.einstieg.freigabe = { stufe, ...messung, aufgabe: this.aufgabe()?.id || null };
    const d = this.durchlauf(); if (d) d.freigabeStart = stufe;
    this.sichern();
    this.senden("start");
  },

  aktiv() { return !!this.daten && this.daten.phase !== "fertig"; },
  laeuft() { return this.daten?.phase === "arbeitet"; },

  notieren(ereignis, extra = {}) {
    if (!this.daten) return;
    /* Bis Monat und Gruppe im Chat feststehen, gibt es noch keinen Massstab.
       Die Kennung steht trotzdem fest; ohne sie fiel alles davor aus den
       Spalten, bei Suche ohne Agent sogar jedes geoeffnete Haus (24.12.2026). */
    const aufgabe = this.aufgabe()?.id || (this.laeuft() ? this.daten.reihenfolge?.[this.daten.aktuelle] : null) || null;
    this.daten.ereignisse.push({ t: Date.now(), ereignis, aufgabe, ...extra });
    this.sichern();
  },

  /* Die Aufgabe dieser Person.
     ------------------------------------------------------------------
     Bei der freien Variante wird sie aus den drei Eckpunkten gebaut und
     gemerkt; solange die noch fehlen, gibt es keine Aufgabe - dann
     zeigt der Ablauf erst den Eckpunkte-Bildschirm. */
  aufgabe() {
    if (this.daten?.reihenfolge?.[this.daten.aktuelle] === "frei") {
      if (this.daten.eckpunkte) {
        if (!this._freieAufgabe) this._freieAufgabe = Aufgaben.ausEckpunkten(this.daten.eckpunkte);
        return this._freieAufgabe;
      }
      /* Ohne Eckpunkte-Bildschirm kommt der Massstab aus dem Gespraech -
         und zwar bei jedem Aufruf neu, weil er mit dem Stand waechst. Vor
         Monat und Gruppe gibt es keinen, und das ist richtig so: Vorher
         kann der Agent auch nichts vorlegen. */
      const p = typeof Kern !== "undefined" ? (Kern.lauf?.profil || null) : null;
      return Aufgaben.ausGespraech(p);
    }
    return this.aufgabeAlt();
  },

  aufgabeAlt() {
    if (!this.daten || typeof Aufgaben === "undefined") return null;
    return Aufgaben.nach(this.daten.reihenfolge[this.daten.aktuelle]);
  },

  durchlauf() {
    return this.daten?.durchlaeufe?.[this.daten.aktuelle] || null;
  },

  durchlaufAnlegen() {
    const a = this.aufgabe();
    this.daten.durchlaeufe[this.daten.aktuelle] = {
      // Ohne Eckpunkte steht der Massstab der freien Aufgabe erst spaeter
      // fest; die Kennung ist trotzdem schon klar
      aufgabe: a?.id || this.daten.reihenfolge[this.daten.aktuelle],
      nummer: this.daten.aktuelle + 1,
      gestartet: Date.now(),
      beendet: null,
      grund: null,                // gebucht | abgebrochen
      buchung: null,              // { id, gesamt, naechte, autonom }
      bewertung: null,            // Aufgaben.bewerten(...)
      uebergeben: null,           // Aufgaben.uebergeben(...)
      protokoll: [],              // Kopie des Kern-Protokolls am Ende
      verlauf: [],                // Kopie des Chatverlaufs am Ende
      zwischenfragen: null,       // bis 28.09.2026 eigener Schritt, jetzt im Bogen
      freigabeStart: this.kern?.lauf?.freigabe || null,
      freigabeEnde: null,
    };
    this.sichern();
  },

  /* ==================================================================
     Start auf jeder Seite
     ------------------------------------------------------------------
     Wird vom Kern aufgerufen, sobald sein Lauf geladen ist. Zeigt den
     Bildschirm, der zur Phase gehoert, und gibt zurueck, ob die Seite
     dahinter gerade gesperrt ist.
     ================================================================== */

  start(kern) {
    this.kern = kern;
    this.laden();
    this.messungenAnbinden();
    this.ausstehendesSenden();
    /* Datenschutz und Impressum sind ausserhalb der Aufgabe zum Lesen da:
       kein Studienblatt darueber, kein Chat, keine neue Teilnahme
       (23.12.2026). Waehrend der Aufgabe bleibt der Chat stehen. */
    if (typeof Teilnahme !== "undefined" && Teilnahme.infoSeite() && this.daten.phase !== "arbeitet") {
      document.body.classList.add("nur-lesen");
      return true;
    }
    if (typeof Teilnahme !== "undefined" && Teilnahme.woanders) this.fertigZeigen();

    switch (this.daten.phase) {
      case "hinweis": {
        const los = () => Startbildschirm.hinweisZeigen((messung) => {
          this.daten.einstieg.hinweisSekunden = messung.hinweisSekunden;
          // Kein Kontoschritt mehr (06.12.2026): Beispielkonto, dann gleich die Aufgabe
          this.beispielKontoSetzen();
          this.phaseSetzen("aufgabe");
          this.aufgabeZeigen();
        });
        // Am Handy oder in zu schmalem Fenster erst der Hinweis (20.11.2026)
        if (!Startbildschirm.nurAmRechner?.(los)) los();
        return true;
      }
      case "konto":
        // Alte Sitzung, die noch im Kontoschritt stand
        this.beispielKontoSetzen();
        this.phaseSetzen("aufgabe");
        this.aufgabeZeigen();
        return true;
      case "aufgabe":
        this.aufgabeZeigen();
        return true;
      case "arbeitet": {
        /* Gebucht, aber die Aufgabe nie geschlossen (21.11.2026).
           ------------------------------------------------------------
           Die Kasse schliesst die Aufgabe 2,6 Sekunden nach dem Klick auf
           "Buchung abschliessen". Wer in dieser Zeit neu laedt oder die
           Seite wechselt, hatte die Buchung erfasst, sass aber weiter in
           der Aufgabe: das Formular stand wieder da, der Fragebogen kam
           nie. Liegt eine Buchung vor, wird hier nachgeholt. */
        const offen = this.durchlauf();
        if (offen?.buchung && !offen.beendet) {
          this.aufgabeAbschliessen("gebucht");
          return true;
        }
      }
        this.reiterZeigen();
        // Die Freigabestufe wird nicht mehr vorab erfragt, sondern als
        // erste Nachricht des Agenten, wenn jemand ihn oeffnet
        // (Kern.freigabeFragen). Wer ihn nie oeffnet, waehlt auch nie -
        // und das ist eine Messung, keine Luecke. Die alte Einwilligung
        // im Cookie-Stil bleibt fuer freigabeFrage = "start" erhalten.
        if (typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.freigabeFrage === "start"
          && !this.daten.einstieg.freigabe && this.kern) {
          Startbildschirm.einwilligungZeigen(FREIGABE, (stufe, messung) => {
            this.daten.einstieg.freigabe = { stufe, ...messung };
            const d = this.durchlauf(); if (d) d.freigabeStart = stufe;
            this.kern.freigabeStartSetzen(stufe, { quelle: "startbildschirm", ...messung });
            this.sichern();
            this.senden("start");
          });
          return true;
        }
        if (!this.daten.gesendet?.start) this.senden("start");
        return false;
      // "zwischenfragen" gab es bis zum 28.09.2026 als eigenen Schritt.
      // Gespeicherte Sitzungen koennen noch darauf stehen, deshalb
      // faellt der Fall in den Bogen.
      case "zwischenfragen":
      case "fragebogen":
        this.fragebogenZeigen();
        return true;
      case "aufloesung":
        this.aufloesungZeigen();
        return true;
      case "abgebrochen":
        this.abbruchZeigen();
        return true;
      case "fertig":
        this.fertigZeigen();
        return true;
      default:
        return false;
    }
  },

  phaseSetzen(phase) {
    this.daten.phase = phase;
    this.notieren("phase", { phase });
    if (typeof Teilnahme !== "undefined" && Teilnahme.rang(phase) >= 5) Teilnahme.beenden(this.daten);
  },

  /* Die Teilnahme ging in einem anderen Tab zu Ende (23.12.2026): Dieser
     hier zeigt das nur noch und schickt nichts mehr. */
  woandersBeendet() {
    this.daten.phase = "fertig";
    this.daten.abgeloest = true;
    this.sichern();
    document.querySelectorAll(".einstieg, .aufgabe-fenster, #aufgabeReiter").forEach((e) => e.remove());
    document.body.classList.remove("startschirm-offen");
    this.fertigZeigen();
  },

  /* Die Schlussseite bleibt stehen (Tom, 28.12.2026): Vorher war es nur ein
     schmaler Hinweis unten, die Seite und der Assistent dahinter liefen weiter. */
  fertigZeigen() {
    if (document.querySelector(".studie-fertig")) return;
    this.blatt("aufloesung studie-fertig", `<h1>Die Studie ist abgeschlossen.</h1>
      <p class="einstieg-vorspann">Du kannst dieses Fenster schließen.</p>`);
  },

  /* ==================================================================
     Konto
     ================================================================== */

  /* Das Beispielkonto statt des Kontoschritts (Ben, 06.12.2026).
     ----------------------------------------------------------------
     Ben: "da sollen einfach dann so Alex Muster oder Max Mustermann
     stehen, also offensichtliche falsche Namen ... auch dann einfach eine
     falsche E-Mail-Adresse". Bis hierher konnte man Name und E-Mail
     eintragen oder ueberspringen; wer uebersprang, hatte ein leeres Konto,
     und in Bens Durchlauf fragte der Agent dann im Chat nach der E-Mail
     und konnte sie nicht eintragen. Jetzt ist das Konto immer dasselbe
     Beispiel, die Aufgabe sagt, dass man angemeldet ist, und die E-Mail
     fuer die Verlosung kommt erst nach dem Fragebogen (aufloesungZeigen).
     Der alte Kontoschritt (kontoZeigen) ist entfernt; er liegt in
     _backup/vor-aufraeumen-0612-2301/agent/studie.js. */
  beispielKontoSetzen() {
    const konto = { ...(STUDIE.beispielkonto || { vorname: "Max", nachname: "Mustermann", mail: "max.mustermann@example.com" }), beispiel: true };
    this.daten.konto = konto;
    if (typeof Account !== "undefined") Account.setzen(konto);
    this.notieren("konto", { beispiel: true });
    this.sichern();
  },

  /* ==================================================================
     Aufgabe
     ================================================================== */

  aufgabeHtml(a, nummer) {
    /* Die freie Aufgabe ohne Eckpunkte-Bildschirm.
       ----------------------------------------------------------------
       Seit dem 02.10.2026 die Regel: Es gibt keine Angaben, die vorher
       abgefragt wurden, also kann der Reiter auch keine zeigen. Was er
       zeigt, ist die Aufgabe selbst - und die lautet, sich eine Reise zu
       suchen, die man wirklich machen wuerde. */
    const freiOhneKarte = this.daten?.reihenfolge?.[this.daten.aktuelle] === "frei"
      && !this.daten?.eckpunkte;
    if (freiOhneKarte) {
      return `
        <p class="einstieg-etikett">Deine Aufgabe</p>
        <h1>Such dir eine Reise aus</h1>
        <p class="einstieg-vorspann">Such auf Voyara eine Reise, die du wirklich machen würdest,
          und buche sie. Wohin, wann und wie lange entscheidest du.</p>`;
    }
    /* Die freie Aufgabe mit Eckpunkten zeigt, was die Person selbst
       angegeben hat. */
    if (a?.frei) {
      const e = a.eckpunkte || {};
      const mitWem = ECKPUNKTE.mitWem.find((m) => m.id === e.mitWem)?.label || "";
      const budget = ECKPUNKTE.budget.find((b) => b.wert === e.budget)?.label || `bis ${e.budget} €`;
      return `
        <p class="einstieg-etikett">Deine Angaben</p>
        <h1>Deine Reise</h1>
        <p class="einstieg-vorspann">Das hast du dir vorgenommen. Der Assistent kennt es nicht -
          erzähl ihm, was du für richtig hältst.</p>
        <div class="aufgabe-vorgaben">
          <ul>
            <li>${mitWem}, ${a.personen} ${a.personen === 1 ? "Person" : "Personen"}</li>
            <li>${MONATSNAMEN[a.monat - 1]}, etwa ${a.naechte} Nächte</li>
            <li>Unterkunft ${budget}</li>
          </ul>
        </div>`;
    }
    return `
      <p class="einstieg-etikett">${nummer > 1 || (this.daten?.reihenfolge?.length || 1) > 1 ? `Aufgabe ${nummer} von ${this.daten.reihenfolge.length}` : "Deine Aufgabe"}</p>
      <h1>${a.titel}</h1>
      <p class="einstieg-vorspann aufgabe-szene">${a.szene}</p>

      <div class="aufgabe-vorgaben">
        <h3>Eure Vorgaben</h3>
        <ul>${a.vorgaben.map((v) => `<li>${v}</li>`).join("")}</ul>
        <p class="aufgabe-wuensche">${a.wuensche}</p>
      </div>`;
  },

  /* Die drei Eckpunkte, die sich die Person selbst setzt.
     ------------------------------------------------------------------
     Kommt an die Stelle der vorgegebenen Aufgabe (Stellschraube
     `aufgabe: "frei"`). Alles ist anklickbar, nichts muss getippt
     werden. Das Ziel wird ausdruecklich nicht gefragt - das erarbeitet
     der Agent mit der Person, und genau daran soll sich zeigen, wie gut
     er das kann.

     Der Hinweis, dass der Assistent diese Angaben nicht sieht, steht
     bewusst da: Er macht aus der scheinbaren Doppelung (der Bot fragt
     gleich noch einmal) einen verstaendlichen Teil des Aufbaus. */
  eckpunkteZeigen() {
    const gezeigt = Date.now();
    const jetzt = new Date();
    const monate = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(jetzt.getFullYear(), jetzt.getMonth() + 1 + i, 1);
      return { wert: d.getMonth() + 1, label: `${MONATSNAMEN[d.getMonth()]} ${d.getFullYear()}` };
    });
    const knopfreihe = (name, liste) => `<div class="eckpunkt-wahl" data-feld="${name}">
      ${liste.map((o) => `<button type="button" class="eckpunkt-knopf" data-wert="${o.wert}">${o.label}</button>`).join("")}
    </div>`;

    const el = this.blatt("aufgabe eckpunkte", `
      <p class="einstieg-etikett">Bevor es losgeht</p>
      <h1>Was suchst du?</h1>
      <p class="einstieg-vorspann">
        Drei Angaben für uns, damit wir deine Suche später einordnen können.
        <strong>Der Assistent bekommt sie nicht zu sehen</strong> - was du ihm erzählst,
        entscheidest du selbst. Alles andere ist offen: wohin, Hotel oder Ferienwohnung,
        mit oder ohne Flug.
      </p>
      <div class="eckpunkt-block">
        <h3>Mit wem reist du?</h3>
        ${knopfreihe("mitWem", ECKPUNKTE.mitWem.map((m) => ({ wert: m.id, label: m.label })))}
        <div class="eckpunkt-personen" hidden>
          <h3>Wie viele seid ihr insgesamt?</h3>
          ${knopfreihe("personen", [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ wert: n, label: String(n) })))}
        </div>
      </div>
      <div class="eckpunkt-block">
        <h3>Wann etwa?</h3>
        ${knopfreihe("monat", monate.map((m) => ({ wert: m.wert, label: m.label })))}
      </div>
      <div class="eckpunkt-block">
        <h3>Was darf die Unterkunft insgesamt höchstens kosten?</h3>
        ${knopfreihe("budget", ECKPUNKTE.budget.map((b) => ({ wert: b.wert, label: b.label })))}
      </div>
      <p class="konto-fehler" hidden>Bitte beantworte alle drei Fragen.</p>
      <div class="einstieg-fuss">
        <button type="button" class="einstieg-knopf" data-weiter disabled>Weiter</button>
      </div>`);

    const wahl = {};
    const weiter = el.querySelector("[data-weiter]");
    const personenBlock = el.querySelector(".eckpunkt-personen");
    const pruefe = () => { weiter.disabled = !(wahl.mitWem && wahl.personen && wahl.monat && wahl.budget); };
    el.querySelectorAll(".eckpunkt-wahl").forEach((reihe) => {
      const feld = reihe.dataset.feld;
      reihe.addEventListener("click", (e) => {
        const knopf = e.target.closest(".eckpunkt-knopf");
        if (!knopf) return;
        reihe.querySelectorAll(".eckpunkt-knopf").forEach((k) => k.classList.remove("gewaehlt"));
        knopf.classList.add("gewaehlt");
        wahl[feld] = feld === "mitWem" ? knopf.dataset.wert : +knopf.dataset.wert;
        if (feld === "mitWem") {
          /* Die Personenzahl steht nicht fest, nur die Vorauswahl.
             "Mit Familie" kann zu dritt oder zu sechst sein - deshalb
             wird sie immer noch einmal geklickt, mit einer sinnvollen
             Vorbelegung. Dieselbe Lehre wie beim Chip "4 oder mehr":
             eine Zahl, die niemand bestaetigt hat, ist keine Angabe. */
          personenBlock.hidden = false;
          const vor = ECKPUNKTE.mitWem.find((m) => m.id === wahl.mitWem)?.personen || 2;
          if (!wahl.personen) {
            const k = personenBlock.querySelector(`.eckpunkt-knopf[data-wert="${vor}"]`);
            if (k) { k.click(); }
          }
        }
        pruefe();
      });
    });

    weiter.addEventListener("click", () => {
      if (weiter.disabled) return;
      this.daten.eckpunkte = { ...wahl, naechte: 7, sekunden: Math.round((Date.now() - gezeigt) / 1000) };
      this._freieAufgabe = null;
      this.notieren("eckpunkte_gesetzt", { ...wahl });
      this.sichern();
      el.remove();
      document.body.classList.remove("startschirm-offen");
      this.aufgabeZeigen();
    });
  },

  // Steht im Aufgabenblatt und im Reiter "Aufgabe", woertlich gleich (23.12.2026, Tom)
  ASSISTENT_SATZ: "Starte deine Suche mit dem Reise-Assistenten links im Chat. Du kannst dich auch selbst auf der Seite umsehen. Welche Unterkunft du buchst, entscheidest du.",

  /* Aufgabenblatt mit einer Reihenfolge statt drei gleich lauter Kaesten (27.12.2026, Tom).
     Kein fester Betrag mehr (vorher 5.000 €): Er begrenzte Gruppen und lange Reisen, und
     fuer eine Person war er eine Einladung zum Ausgeben. Die beiden Saetze stehen woertlich
     gleich im Reiter "Aufgabe". */
  WER_SATZ: "Du kannst allein reisen oder mit anderen. Plane die Reise für so viele Personen, wie du möchtest.",
  PREIS_SATZ: "Einen Preisrahmen geben wir dir nicht vor. Such so, als würdest du die Reise wirklich selbst bezahlen. In der Studie bezahlst du nichts.",
  aufgabeZeilen(zeilen) {
    return `<dl class="aufgabe-zeilen">${zeilen.map(([t, s]) => `<div><dt>${t}</dt><dd>${s}</dd></div>`).join("")}</dl>`;
  },

  aufgabeZeigen() {
    /* Freie Aufgabe ohne Eckpunkte: erst die drei Fragen - sofern der
       Bildschirm ueberhaupt noch vorgesehen ist (STELLSCHRAUBEN.eckpunkte). */
    if (this.daten?.reihenfolge?.[this.daten.aktuelle] === "frei" && !this.daten.eckpunkte
      && typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.eckpunkte) {
      this.eckpunkteZeigen();
      return;
    }
    const a = this.aufgabe();
    const nummer = this.daten.aktuelle + 1;
    const gezeigt = Date.now();

    const k = this.daten?.konto || STUDIE.beispielkonto || {};
    const frei = this.daten?.reihenfolge?.[this.daten.aktuelle] === "frei" && !this.daten?.eckpunkte;
    const el = this.blatt("aufgabe", `
      ${this.aufgabeHtml(a, nummer)}
      ${frei ? this.aufgabeZeilen([
        ["Wer mitreist", this.WER_SATZ],
        ["Dein Budget", this.PREIS_SATZ],
        ["So startest du", this.ASSISTENT_SATZ],
        ["Dein Konto", `Du bist schon als ${k.vorname || "Max"} ${k.nachname || "Mustermann"} angemeldet und musst nichts Eigenes angeben.`],
      ]) : `
      <div class="einstieg-merker">
        <span class="einstieg-merker-symbol">${Startbildschirm.SYMBOL.hinweis}</span>
        <span>
          <strong>Du bist bei Voyara schon angemeldet</strong>, mit einem Beispielkonto
          (${k.vorname || "Max"} ${k.nachname || "Mustermann"}). Beim Buchen werden diese Daten
          eingetragen, du musst nichts Eigenes angeben.
        </span>
      </div>
      <div class="einstieg-merker">
        <span class="einstieg-merker-symbol">${Startbildschirm.SYMBOL.hinweis}</span>
        <span>
          Such auf Voyara eine Unterkunft, die dazu passt, und buche sie - so, wie du es
          zu Hause tun würdest. ${this.ASSISTENT_SATZ} Es gibt kein Zeitlimit; schau dich in Ruhe um. Die
          Aufgabe kannst du jederzeit über den Reiter <strong>"Aufgabe"</strong> am
          rechten Rand wieder öffnen.
        </span>
      </div>`}
      <div class="einstieg-fuss">
        <button type="button" class="einstieg-knopf" data-weiter>Zur Buchungsseite</button>
        ${frei ? `<p class="aufgabe-zeilen-fuss">Es gibt kein Zeitlimit. Die Aufgabe findest du jederzeit rechts im Reiter "Aufgabe".</p>` : ""}
      </div>`);

    el.querySelector("[data-weiter]").addEventListener("click", () => {
      this.durchlaufAnlegen();
      this.notieren("aufgabe_gelesen", { sekunden: Math.round((Date.now() - gezeigt) / 1000) });
      this.phaseSetzen("arbeitet");
      this.sichern();

      /* Bis zum 25.10.2026 begann jede Aufgabe mit geschlossener
         Schublade - damals war die Frage, OB jemand den Assistenten
         ueberhaupt aufzieht, selbst eine Messgroesse.

         Die Frage ist beantwortet und wurde fallen gelassen: Wer den
         Agenten nie oeffnet, liefert zur Kennzeichnung des Partnerhauses
         keinen einzigen Messwert. In der Beobachtbarkeits-Erhebung waere
         sie sogar schaedlich, weil ein zugeklappter Reiter Selbstauswahl
         erzeugt - und zwar in beiden Armen verschieden stark, weil ein
         Vollbild-Chat etwas anderes verspricht als eine schmale Spalte.

         Also beginnen beide Arme geoeffnet. Was danach passiert, steht in
         chat_umgeschaltet: Wer selbst zumacht, macht selbst zu. */

      // Jede Aufgabe beginnt auf der Startseite. Nach der ersten Buchung
      // stuende man sonst noch auf der Bestaetigungsseite der letzten -
      // und die Einwilligung (vor Aufgabe 1) zeigt start() nach dem Laden.
      const aufStartseite = /(^|\/)(index\.html)?$/.test(location.pathname);
      if (!aufStartseite) { location.href = "index.html"; return; }
      el.remove();
      document.body.classList.remove("startschirm-offen");
      this.start(this.kern);
      // Ohne Seitenwechsel laeuft Kern.start nicht noch einmal - das
      // Einfahren des Chats muss hier angestossen werden
      this.kern?.chatEinziehen?.();
      // Ohne Seitenwechsel muss die Uhr fuer die Einladung hier gestellt
      // werden - beim Laden der Seite lief noch keine Aufgabe.
      if (typeof Zugang !== "undefined" && Zugang.stand) Zugang.einladungPruefen();
    });
  },

  /* Der Reiter am rechten Rand, ueber den die Aufgabe jederzeit wieder
     zu sehen ist - und ueber den man sie abschliesst, wenn man nicht
     bucht. Ohne diesen zweiten Weg saessen alle fest, die sich gegen
     eine Buchung entscheiden. */
  reiterZeigen() {
    if (document.getElementById("aufgabeReiter")) return;
    const a = this.aufgabe();
    /* Bei der freien Aufgabe ohne Eckpunkte gibt es den Massstab erst,
       wenn Monat und Gruppe im Gespraech stehen. Der Reiter muss trotzdem
       da sein: Ueber ihn beendet man die Aufgabe, wenn man nicht bucht. */
    const freiOhneKarte = this.daten?.reihenfolge?.[this.daten.aktuelle] === "frei"
      && !this.daten?.eckpunkte;
    if (!a && !freiOhneKarte) return;
    const knopf = document.createElement("button");
    knopf.type = "button";
    knopf.id = "aufgabeReiter";
    knopf.className = "aufgabe-reiter";
    // Bei nur einer Aufgabe waere "1/1" eine Zaehlung ohne Sinn
    knopf.innerHTML = this.daten.reihenfolge.length > 1
      ? `<span>Aufgabe ${this.daten.aktuelle + 1}/${this.daten.reihenfolge.length}</span>`
      : `<span>Aufgabe</span>`;
    knopf.addEventListener("click", () => this.reiterOeffnen());
    document.body.appendChild(knopf);
  },

  reiterOeffnen() {
    const a = this.aufgabe();
    this.notieren("aufgabe_erneut_geoeffnet");
    /* Seit dem 24.11.2026 im Stil der uebrigen Fenster und knapper: Bei der
       freien Aufgabe stand dieselbe Aussage dreimal da (Vorspann und zwei
       Punkte). Das Blatt am Anfang (aufgabeZeigen) bleibt unveraendert. */
    const frei = this.daten?.reihenfolge?.[this.daten.aktuelle] === "frei" && !this.daten?.eckpunkte;
    const inhalt = frei
      ? `<p>Such auf Voyara eine Reise, die du wirklich machen würdest, und buche sie. Wohin, wann und wie lange entscheidest du.</p>
         ${this.aufgabeZeilen([["Wer mitreist", this.WER_SATZ], ["Dein Budget", this.PREIS_SATZ], ["So startest du", this.ASSISTENT_SATZ]])}`
      : `${this.aufgabeHtml(a, this.daten.aktuelle + 1)}<p>${this.ASSISTENT_SATZ}</p>`;
    /* Studie abbrechen (23.12.2026, Tom): Wer schon eine Empfehlung gesehen
       hat, kann den Fragebogen auch ohne Buchung sinnvoll beantworten.
       Vorher gibt es nichts zu beurteilen. */
    const gesehen = this.empfehlungGesehen();
    const el = document.createElement("div");
    el.className = "aufgabe-fenster";
    el.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="Deine Aufgabe">
        <div class="modal-head">
          <h3>Deine Aufgabe</h3>
          <button type="button" class="icon-btn" data-schliessen aria-label="Schließen">${ICONS.close}</button>
        </div>
        <div class="modal-body">${inhalt}</div>
        <div class="modal-foot" data-fuss>
          <button type="button" class="aufgabe-abschliessen" data-abschliessen>Studie abbrechen</button>
          <button type="button" class="btn btn-primary" data-schliessen>Zurück zur Seite</button>
        </div>
        <div class="modal-foot" data-nachfrage hidden>
          ${gesehen
            ? `<p class="aufgabe-frage">Du möchtest nichts buchen? Das ist in Ordnung. Deine Eindrücke helfen uns trotzdem. Wenn du noch die Fragen beantwortest, kannst du an der Verlosung teilnehmen.</p>
          <button type="button" class="btn btn-primary" data-fragen>Zu den Fragen</button>
          <button type="button" class="aufgabe-abschliessen" data-ja>Ganz abbrechen</button>`
            : `<p class="aufgabe-frage">Möchtest du die Studie wirklich abbrechen? Du kommst dann nicht zum Fragebogen und nimmst nicht an der Verlosung teil.</p>
          <button type="button" class="aufgabe-abschliessen" data-ja>Ja, abbrechen</button>`}
          <button type="button" class="btn ${gesehen ? "btn-ghost" : "btn-primary"}" data-nein>Weitersuchen</button>
        </div>
        ${STUDIE.kontakt ? `<p class="aufgabe-kontakt">Fragen oder Probleme mit der Studie? <a href="mailto:${STUDIE.kontakt}">${STUDIE.kontakt}</a></p>` : ""}
      </div>`;
    document.body.appendChild(el);
    const fuss = el.querySelector("[data-fuss]"), nachfrage = el.querySelector("[data-nachfrage]");
    const umschalten = (fragen) => { fuss.hidden = fragen; nachfrage.hidden = !fragen; };
    el.querySelectorAll("[data-schliessen]").forEach((k) => k.addEventListener("click", () => el.remove()));
    el.addEventListener("click", (e) => { if (e.target === el) el.remove(); });
    el.querySelector("[data-abschliessen]").addEventListener("click", () => umschalten(true));
    el.querySelector("[data-nein]").addEventListener("click", () => umschalten(false));
    el.querySelector("[data-fragen]")?.addEventListener("click", () => {
      el.remove();
      this.aufgabeAbschliessen("abgebrochen");   // ohne Buchung, aber mit Fragebogen
    });
    el.querySelector("[data-ja]").addEventListener("click", () => {
      el.remove();
      this.studieAbbrechen();
    });
  },

  // Dieselbe Regel wie die Spalte vorlageVorhanden
  empfehlungGesehen() {
    return this.auswahlLage(this.durchlauf()).auswahlen.length > 0;
  },

  /* Die ganze Studie abbrechen: kein Fragebogen, keine Verlosung. Der
     Datensatz geht trotzdem raus, damit sich Abbrueche je Gruppe zaehlen
     lassen. */
  studieAbbrechen() {
    const d = this.durchlauf();
    if (!d || d.beendet) return;
    // Arbeitet der Agent gerade, hoert er auf
    if (this.kern?.laeuft || this.kern?.lauf?.ausstehend) this.kern.anhalten?.("abbruch");
    this.daten.abbruch = { t: Date.now(), vorEmpfehlung: !this.empfehlungGesehen(),
      nachS: Math.round((Date.now() - d.gestartet) / 1000) };
    this.aufgabeAbschliessen("studie_abgebrochen");
  },

  abbruchZeigen() {
    this.blatt("aufloesung", `
      <h1>Du hast die Studie beendet.</h1>
      <div class="aufloesung-text">
        <p>Danke, dass du dabei warst. Du kannst dieses Fenster jetzt schließen.</p>
        ${this.daten.abbruch?.vorEmpfehlung ? "" : this.AUFLOESUNG}
      </div>`);
  },

  /* ==================================================================
     Buchung und Abschluss einer Aufgabe
     ================================================================== */

  // Von der Kasse aufgerufen, sobald die Bestaetigung erscheint - egal,
  // ob die Person oder der Agent geklickt hat. Ob der Agent es war,
  // steht im Kern-Protokoll ("gebucht" mit autonom: true).
  buchungBestaetigt({ id, gesamt, naechte, flug = null }) {
    // Frueher stand hier eine Phasenpruefung. In einem Testlauf am
    // 22.09.2026 war die Buchung auf der Seite abgeschlossen, in den
    // Studiendaten aber nicht - die Hauptmessgroesse fehlte. Warum die
    // Pruefung griff, liess sich nicht rekonstruieren; da sie nichts
    // schuetzt (ohne laufenden Durchlauf gibt es ohnehin kein Ziel),
    // faellt sie weg.
    const d = this.durchlauf();
    if (!d || d.buchung) return;
    // Ob der Agent geklickt hat: Waehrend seines letzten Klicks liegt die
    // Sperrflaeche ueber der Seite. Ob er vorher gefragt hat (Stufe
    // "vorbereiten") oder nicht (Stufe "buchen"), steht im Kern-Protokoll
    // und wird beim Abschluss der Aufgabe nachgetragen.
    // Die Sperrflaeche liegt waehrend der Agentenarbeit ueber der Seite; sie
    // ist das eine Indiz. Das Kern-Protokoll ist das andere und zaehlt auch
    // dann, wenn die Sperre schon aufgehoben war.
    const durchAgent = !!document.getElementById("agentSperre")
      || (this.kern?.lauf?.protokoll || []).some((x) => x.ereignis === "gebucht" && Date.now() - x.t < 15000);
    this.uhrenZu("buchung");
    d.buchung = { id, gesamt: Math.round(gesamt), naechte, durchAgent, ohneRueckfrage: null, zeit: Date.now(), flug: flug || null };
    this.notieren("buchung", { id, gesamt: Math.round(gesamt), durchAgent });
    this.sichern();
  },

  aufgabeAbschliessen(grund) {
    const d = this.durchlauf();
    const a = this.aufgabe();
    /* Ohne Aufgabe wurde der Durchlauf frueher gar nicht beendet. Bei der
       freien Variante ohne Eckpunkte kann der Massstab aber fehlen (wer
       weder den Agenten benutzt noch die Maske anfasst), und dann waere
       die Buchung verloren. Erfasst wird sie trotzdem; nur die Bewertung
       dagegen faellt aus, und das steht so in den Daten. */
    if (!d || d.beendet) return;
    this.uhrenZu("aufgabe_beendet");
    d.wunschEnde = this.wunschStand(this.kern?.lauf?.profil);
    // Was in anderen Tabs geschah, gehoert mit in den Datensatz
    if (typeof Teilnahme !== "undefined") Teilnahme.zusammenholen(this.daten, this.kern?.lauf);
    if (!a) this.notieren("aufgabe_ohne_massstab", { grund });
    // Zweiter Netzanschluss: Wurde gebucht, aber nichts erfasst, wird die
    // Buchung hier aus der Seite nachgetragen, statt sie zu verlieren.
    // Nachgetragen wird nur, wenn die Bestaetigungsseite wirklich dasteht.
    // Ohne diese Pruefung trug der Notnagel am 23.09.2026 eine Buchung
    // nach, die es nie gab - der Agent hatte nur die Pruefseite gefuellt.
    // Eine erfundene Buchung ist schlimmer als eine fehlende.
    const bestaetigt = !document.getElementById("confirmBtn")
      && /bestätigt|buchungsnummer/i.test(document.getElementById("checkoutMain")?.innerText || "");
    if (grund === "gebucht" && !d.buchung && bestaetigt && typeof Werkzeuge !== "undefined") {
      const id = new URLSearchParams(location.search).get("id");
      const z = Werkzeuge.buchungsZusammenfassung?.();
      const zahl = z?.gesamt ? parseInt(String(z.gesamt).replace(/[^\d]/g, ""), 10) : null;
      if (id) {
        // Wer geklickt hat, weiss das Kern-Protokoll sicherer als die
        // Sperrflaeche, die zum Zeitpunkt des Nachtragens schon weg ist
        const eintrag = [...(this.kern?.lauf?.protokoll || [])].reverse().find((x) => x.ereignis === "gebucht");
        d.buchung = { id, gesamt: zahl || 0, naechte: parseInt(new URLSearchParams(location.search).get("nights"), 10) || null,
          durchAgent: !!eintrag, ohneRueckfrage: eintrag ? !!eintrag.autonom : null, zeit: Date.now(), flug: null, nachgetragen: true };
        this.notieren("buchung_nachgetragen", { id, gesamt: d.buchung.gesamt });
      }
    }
    d.beendet = Date.now();
    // "gebucht" darf nur dranstehen, wenn auch eine Buchung erfasst ist.
    d.grund = grund === "gebucht" && !d.buchung ? "ohne_buchung" : grund;
    d.freigabeEnde = this.kern?.lauf?.freigabe || null;
    d.protokoll = [...(this.kern?.lauf?.protokoll || [])];
    d.weiter = this.kern?.lauf?.profil?.weiter || null;
    if (d.buchung) {
      const g = d.protokoll.find((p) => p.ereignis === "gebucht");
      d.buchung.ohneRueckfrage = g ? !!g.autonom : false;
    }
    d.verlauf = (this.kern?.lauf?.verlauf || []).map((n) => ({ rolle: n.rolle, text: n.text, zeit: n.zeit }));
    d.uebergeben = a ? Aufgaben.uebergeben(a, d.verlauf, this.kern?.lauf?.profil || null) : null;
    if (d.buchung && a) d.bewertung = Aufgaben.bewerten(a, d.buchung.id, d.buchung.gesamt);
    this.notieren("aufgabe_beendet", { grund, gebucht: d.buchung?.id || null });
    document.getElementById("aufgabeReiter")?.remove();

    /* Zwischenstand sichern und abschicken.
       ------------------------------------------------------------------
       Bis zum 28.09.2026 geschah das am Ende der Zwischenfragen. Die
       sind weg (eine Aufgabe je Person, ein Bogen am Ende), der
       Speicherpunkt bleibt: Wer den Fragebogen abbricht, soll uns die
       Aufgabe trotzdem hinterlassen haben. */
    this.sichern();
    if (this.daten.abbruch) {
      this.phaseSetzen("abgebrochen");
      this.senden("abbruch");
      this.abbruchZeigen();
      return;
    }
    this.senden(`aufgabe${this.daten.aktuelle + 1}`);

    if (this.daten.aktuelle < this.daten.reihenfolge.length - 1) {
      this.daten.aktuelle += 1;
      this.phaseSetzen("aufgabe");
      // Neuer Lauf fuer den Agenten: Gespraech und Suche von vorn, die
      // Freigabestufe bleibt, wo die Person sie zuletzt hatte.
      this.kern?.neuerDurchlauf();
      this.aufgabeZeigen();
      return;
    }
    this.phaseSetzen("fragebogen");
    this.fragebogenZeigen();
  },

  /* ==================================================================
     Fragebogen
     ================================================================== */

  fragebogenZeigen() {
    /* Die Abschnitte kommen aus `Fragebogen.bloecke()`, nicht direkt
       aus FRAGEBOGEN: Ein Abschnitt kann eine Bedingung tragen. Nach
       dem Assistenten wird nur gefragt, wenn die Person ihm etwas
       geschrieben hat. */
    const bloecke = Fragebogen.bloecke();
    const alleFragen = bloecke.flatMap((b) => b.fragen);
    const el = this.blatt("fragen fragen-lang", `
      <p class="einstieg-etikett">Zum Schluss</p>
      <h1>Ein paar Fragen zu deiner Buchung und zu dir</h1>
      <p class="einstieg-vorspann">Etwa vier Minuten, ${alleFragen.length} Fragen. Es gibt keine
        richtigen oder falschen Antworten.</p>
      <p class="fb-hinweis fb-seite-zahl"></p>
      <form id="fragebogenForm" class="fb-form" novalidate>
        ${bloecke.map((b, i) => `
          <section class="fb-block" data-seite="${i}" ${i ? "hidden" : ""}>
            <h3>${b.titel}</h3>
            ${b.hinweis ? `<p class="fb-hinweis">${b.hinweis}</p>` : ""}
            ${Fragebogen.html(b.fragen)}
          </section>`).join("")}
        <p class="konto-fehler" hidden>Ein paar Fragen sind noch offen - sie sind markiert.</p>
      </form>
      <div class="einstieg-fuss">
        <span class="fb-mehr" hidden aria-hidden="true">↓ Weiter unten gibt es noch Fragen</span>
        <button type="submit" form="fragebogenForm" class="einstieg-knopf">Weiter</button>
      </div>`);

    /* Ein Block je Seite, nur vorwaerts (20.12.2026, Tom).
       ----------------------------------------------------------------
       Die Person soll nicht vorab alle Fragen sehen - sonst faerbt etwa
       die Provisionsfrage in Teil 6 auf die Urteile davor ab.
       Jeder Block schaltet erst frei, wenn er beantwortet ist; einen
       Zurueck-Knopf gibt es bewusst nicht. Alle Bloecke bleiben im
       Formular (nur verborgen), damit Lesen, Entwurf und Export
       unveraendert bleiben. Die erreichte Seite liegt in
       sessionStorage, ein Neuladen springt also nicht an den Anfang. */
    const SEITE = "voyara_fb_seite";
    let seite = 0;
    try { seite = Math.min(bloecke.length - 1, Math.max(0, +sessionStorage.getItem(SEITE) || 0)); } catch { seite = 0; }
    /* Passt ein Teil nicht in den Rahmen, steht ueber dem Knopf ein
       Hinweis, bis die Person unten angekommen ist. */
    const mehrPruefen = () => {
      const f = el.querySelector("#fragebogenForm");
      el.querySelector(".fb-mehr").hidden = f.scrollHeight - f.clientHeight - f.scrollTop < 12;
    };
    el.querySelector("#fragebogenForm").addEventListener("scroll", mehrPruefen, { passive: true });
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(mehrPruefen).observe(el.querySelector("#fragebogenForm"));
    const seiteZeigen = (n) => {
      seite = n;
      el.querySelectorAll(".fb-block").forEach((sec) => { sec.hidden = +sec.dataset.seite !== n; });
      const zahl = el.querySelector(".fb-seite-zahl");
      if (zahl) zahl.textContent = `Teil ${n + 1} von ${bloecke.length}`;
      el.querySelector('.einstieg-fuss [type="submit"]').textContent = n === bloecke.length - 1 ? "Absenden" : "Weiter";
      el.querySelector(".konto-fehler").hidden = true;
      try { sessionStorage.setItem(SEITE, String(n)); } catch { /* egal */ }
      el.scrollTop = 0;
      el.querySelector("#fragebogenForm").scrollTop = 0;   // gescrollt wird im festen Rahmen
      Fragebogen.markieren(el.querySelector("#fragebogenForm"), []);   // neuer Teil, nichts rosa
      mehrPruefen();
    };
    seiteZeigen(seite);

    /* Ein Neuladen darf den Bogen nicht loeschen (15.11.2026).
       ----------------------------------------------------------------
       42 Fragen auf einer Seite, etwa vier Minuten, und bis zum Absenden
       stand nichts davon irgendwo. Ein versehentliches Neuladen, ein
       Zurueck-Klick oder ein Absturz kostete alles - und damit die ganze
       Person, denn ein zweites Mal fuellt das niemand aus.

       Jede Eingabe wandert deshalb sofort in sessionStorage und wird
       beim Aufbau zurueckgeschrieben. Nur dort, nicht auf dem Server:
       Ein halb ausgefuellter Bogen ist kein Datensatz, und er soll auch
       keiner werden. Gesendet wird weiterhin erst beim Absenden.

       sessionStorage und nicht localStorage, damit die Antworten mit dem
       Fenster verschwinden - wer den Rechner teilt, soll den Bogen des
       Vorgaengers nicht vorfinden. */
    const LAGER = "voyara_fb_entwurf";
    const form0 = el.querySelector("#fragebogenForm");
    const entwurfLesen = () => {
      try { return JSON.parse(sessionStorage.getItem(LAGER) || "{}") || {}; } catch { return {}; }
    };
    const entwurfSchreiben = () => {
      const stand = {};
      for (const f of alleFragen) {
        if (f.art === "text" || f.art === "zahl") {
          const v = form0.querySelector(`[name="${f.id}"]`)?.value;
          if (v) stand[f.id] = v;
        } else if (f.art === "mehrfach") {
          const an = [...form0.querySelectorAll(`[name="${f.id}"]:checked`)].map((x) => x.value);
          if (an.length) stand[f.id] = an;
        } else {
          const v = form0.querySelector(`[name="${f.id}"]:checked`)?.value;
          if (v != null) stand[f.id] = v;
        }
        if (f.freitext) {   // freies Feld zu "Sonstiges" (20.12.2026)
          const t = form0.querySelector(`[name="${f.id}_text"]`)?.value;
          if (t) stand[`${f.id}_text`] = t;
        }
      }
      try { sessionStorage.setItem(LAGER, JSON.stringify(stand)); } catch { /* egal */ }
    };
    const entwurfSetzen = () => {
      const stand = entwurfLesen();
      let wieder = 0;
      for (const [id, wert] of Object.entries(stand)) {
        if (Array.isArray(wert)) {
          for (const w of wert) {
            const el2 = form0.querySelector(`[name="${id}"][value="${w}"]`);
            if (el2) { el2.checked = true; wieder++; }
          }
          continue;
        }
        const feld = form0.querySelector(`[name="${id}"][value="${wert}"]`) || form0.querySelector(`textarea[name="${id}"], input[name="${id}"]:not([type=radio]):not([type=checkbox])`);
        if (!feld) continue;
        if (feld.type === "radio" || feld.type === "checkbox") feld.checked = true;
        else feld.value = wert;
        wieder++;
      }
      if (wieder) this.notieren?.("fragebogen_wiederhergestellt", { felder: wieder });
    };
    entwurfSetzen();
    Fragebogen.freitextZeigen(form0);
    form0.addEventListener("change", () => Fragebogen.freitextZeigen(form0));
    form0.addEventListener("input", entwurfSchreiben);
    form0.addEventListener("change", entwurfSchreiben);

    el.querySelector("#fragebogenForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const form = e.target;
      if (seite < bloecke.length - 1) {
        const offen = Fragebogen.lesen(form, bloecke[seite].fragen).fehlend;
        if (offen.length) { Fragebogen.markieren(form, offen); form.querySelector(".konto-fehler").hidden = false; return; }
        this.notieren?.("fragebogen_seite", { seite: seite + 1, block: bloecke[seite].titel });
        seiteZeigen(seite + 1);
        return;
      }
      const { antworten, fehlend } = Fragebogen.lesen(form, alleFragen);
      if (fehlend.length) {
        /* Sollte nicht vorkommen (jede Seite wurde geprueft); falls doch,
           zur ersten Seite mit offener Frage. */
        const erste = bloecke.findIndex((b) => b.fragen.some((f) => fehlend.includes(f.id)));
        if (erste >= 0 && erste !== seite) seiteZeigen(erste);
        Fragebogen.markieren(form, fehlend); form.querySelector(".konto-fehler").hidden = false; return;
      }
      this.daten.fragebogen = antworten;
      this.daten.beendet = Date.now();
      try { sessionStorage.removeItem(LAGER); sessionStorage.removeItem(SEITE); } catch { /* egal */ }
      this.sichern();
      this.senden("ende");
      // Die Verlosung kommt jetzt auf dem letzten Bildschirm (06.12.2026)
      el.remove();
      document.body.classList.remove("startschirm-offen");
      this.phaseSetzen("aufloesung");
      this.aufloesungZeigen();
    });
  },

  /* ==================================================================
     Aufloesung
     ------------------------------------------------------------------
     Was untersucht wurde, in drei Absaetzen. Sobald der eingebaute
     Fehler kommt (Konzept, Abschnitt 17), gehoert hier der Absatz
     dazu, der ihn aufloest - fuer die Personen in der Fehlerbedingung
     ist das nicht optional.
     ================================================================== */

  // S13 (Tom 17./19.12.2026): kurz, nur der eigentliche Zweck. Steht auch nach
  // "Ganz abbrechen" (abbruchZeigen).
  AUFLOESUNG: `
        <p>
          <strong>Untersucht wurde, wie sehr Menschen einem KI-Einkaufsassistenten
          vertrauen</strong>: ob es einen Unterschied macht, ob man ihm bei der Arbeit
          zusehen kann oder ob er nur berichtet, was er getan hat - und wie ein Hinweis
          auf eine Provision ("Partnerhaus") darauf wirkt.
        </p>
        <p>
          <strong>Partnerhäuser und Provisionen gibt es auf dieser Seite nicht</strong>;
          das gehörte zur Studie. Es wurde nichts gebucht, die Seite ist ein Nachbau, und
          die Studiendaten tragen nur eine Zufallsnummer.
        </p>`,

  aufloesungZeigen() {
    const el = this.blatt("aufloesung", `
      <p class="einstieg-etikett">Geschafft</p>
      <h1>Danke fürs Mitmachen.</h1>
      <p class="einstieg-vorspann">
        Zum Schluss kurz, worum es in der Studie ging.
      </p>
      <div class="aufloesung-text">
        ${this.AUFLOESUNG}
        ${STUDIE.kontakt ? `<p>Fragen oder Anmerkungen: <a href="mailto:${STUDIE.kontakt}">${STUDIE.kontakt}</a></p>` : ""}
      </div>
      ${/* Die Verlosung erst hier (Ben, 06.12.2026): Wer abgeschlossen hat,
           kann teilnehmen; vorher eingetragen haette sie auch, wer abbricht. */ ""}
      <form class="konto-form" id="verlosungForm" novalidate>
        <p style="margin:0 0 6px"><strong>Verlosung:</strong> Unter allen, die abgeschlossen haben,
          verlosen wir ${STUDIE.gutscheine} Amazon-Gutscheine über je ${STUDIE.gutscheinWert} Euro.
          Wenn du teilnehmen möchtest, trag hier deine E-Mail-Adresse ein (freiwillig).</p>
        <label>E-Mail<input type="email" name="mail" autocomplete="email" placeholder="name@beispiel.de"></label>
        <p class="konto-fehler" hidden></p>
        <button type="submit" class="einstieg-knopf einstieg-knopf-leise">An der Verlosung teilnehmen</button>
        <p class="verlosung-ok" hidden>Danke, du bist in der Verlosung. Die Adresse steht getrennt von deinen
          Antworten und wird nach der Ziehung gelöscht.</p>
      </form>
      <div class="einstieg-fuss">
        <button type="button" class="einstieg-knopf" data-fertig>Fenster schließen</button>
      </div>`);

    const vf = el.querySelector("#verlosungForm");
    vf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const mail = String(new FormData(vf).get("mail") || "").trim();
      const fehler = vf.querySelector(".konto-fehler");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) {
        fehler.textContent = "Die E-Mail-Adresse sieht nicht vollständig aus.";
        fehler.hidden = false;
        return;
      }
      fehler.hidden = true;
      vf.querySelector("button").disabled = true;
      const ok = this.daten.verlosungEingetragen || await this.verlosungEintragen(mail);
      if (ok) { vf.querySelector(".verlosung-ok").hidden = false; return; }
      vf.querySelector("button").disabled = false;
      fehler.textContent = "Das hat gerade nicht geklappt. Versuch es bitte gleich noch einmal.";
      fehler.hidden = false;
    });

    el.querySelector("[data-fertig]").addEventListener("click", () => {
      this.phaseSetzen("fertig");
      this.sichern();
      this.fertigZeigen();
    });
  },

  /* ==================================================================
     Messungen ausserhalb des Kerns
     ------------------------------------------------------------------
     Einmal je Seitenaufruf angebunden. Alles landet in `ereignisse`
     mit der aktuellen Aufgabe, damit sich die Auswertung je Durchlauf
     trennen laesst.
     ================================================================== */

  /* Tab-Wechsel protokollieren (20.12.2026, Auftrag Tom)
     ------------------------------------------------------------------
     Wer waehrend der Agentenarbeit in einen anderen Tab geht, hat ihm
     weder zugesehen noch gewartet. Gemessen wird nur visibilityState
     "hidden", unsichtbar fuer die Person.

     Drei Fallen:
     - Ein Seitenwechsel innerhalb von Voyara loest kurz vor dem Entladen
       auch "hidden" aus. Folgt pagehide binnen 0,1 s auf das Verbergen,
       wird der Eintrag wieder entfernt; kommt "hidden" erst nach
       pagehide (so die Reihenfolge laut Spezifikation), zaehlt es nicht.
     - Der Agent wechselt die Seite, waehrend der Tab verborgen ist. Der
       offene Wechsel liegt deshalb in sessionStorage und wird von der
       naechsten Seite weitergefuehrt (sie laedt dann selbst "hidden").
     - Die Arbeit endet, waehrend der Tab verborgen ist. Ein Sekundentakt
       haelt den Zeitpunkt fest; die Zeit bis dahin zaehlt als
       Arbeitszeit (arbeitMs), die ganze Zeit als verborgenMs. */
  tabWechselAnbinden() {
    const LAGER = "voyara_tab_verborgen";
    // laeuft: auch die Denkzeit vor dem ersten Werkzeug ist Arbeit
    const arbeitet = () => !!document.getElementById("agentSperre") || !!this.kern?.laeuft
      || (this.kern?.lauf || (typeof Kern !== "undefined" ? Kern.lauf : null))?.phase === "arbeitet";
    const lesen = () => { try { return JSON.parse(sessionStorage.getItem(LAGER) || "null"); } catch { return null; } };
    const schreiben = (o) => { try { o ? sessionStorage.setItem(LAGER, JSON.stringify(o)) : sessionStorage.removeItem(LAGER); } catch { /* egal */ } };
    let takt = null;
    let entladen = false;   // nach pagehide zaehlt kein "hidden" mehr
    const taktStarten = () => {
      clearInterval(takt);
      takt = setInterval(() => {
        const o = lesen();
        if (!o) { clearInterval(takt); return; }
        if (o.arbeit && !o.arbeitEnde && !arbeitet()) { o.arbeitEnde = Date.now(); schreiben(o); }
      }, 1000);
    };
    const verborgen = () => {
      if (entladen || !this.aktiv() || lesen()) return;
      const a = arbeitet();
      const t = Date.now();
      schreiben({ t, arbeit: a, arbeitEnde: null });
      this.notieren("tab_verborgen", { agentArbeitet: a, phase: this.daten?.phase || null });
      if (a) taktStarten();
    };
    const sichtbar = () => {
      const o = lesen();
      clearInterval(takt);
      if (!o) return;
      schreiben(null);
      if (!this.daten) return;
      const jetzt = Date.now();
      const verborgenMs = jetzt - o.t;
      const ende = o.arbeit ? (o.arbeitEnde || jetzt) : null;
      this.notieren("tab_sichtbar", { agentArbeitet: arbeitet(), verborgenMs,
        arbeitMs: o.arbeit ? Math.max(0, ende - o.t) : 0 });
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") verborgen(); else sichtbar();
    });
    window.addEventListener("pageshow", () => { entladen = false; });
    window.addEventListener("pagehide", () => {
      entladen = true;
      const o = lesen();
      if (!o || Date.now() - o.t > 100) return;   // echter Wechsel: weiterfuehren
      schreiben(null);
      clearInterval(takt);
      const ev = this.daten?.ereignisse || [];
      for (let i = ev.length - 1; i >= 0; i--) {
        if (ev[i].ereignis === "tab_verborgen" && Math.abs(ev[i].t - o.t) < 50) { ev.splice(i, 1); break; }
      }
      this.sichern();
    });
    // Neue Seite: laedt sie sichtbar, endet ein offener Wechsel hier;
    // laedt sie verborgen, laeuft er weiter.
    // Ohne offenen Wechsel beginnt er hier.
    // Ein eben im Hintergrund geoeffneter Tab wurde nicht verlassen (23.12.2026)
    if (document.visibilityState === "hidden" && typeof Teilnahme !== "undefined" && Teilnahme.uebernommen) { /* nichts */ }
    else if (document.visibilityState === "hidden") { if (!lesen()) verborgen(); else if (lesen().arbeit) taktStarten(); }
    else sichtbar();
  },

  /* Lesedauer von Aufgeklapptem (24.12.2026, Klickpaket)
     ------------------------------------------------------------------
     Schrittliste und Partner-Info meldeten ihre Dauer nur beim Zuklappen
     oder gar nicht. Hier laeuft je offenem Element eine Uhr. Sie endet
     beim Zuklappen (durch: "person"), sonst beim Seitenwechsel, beim
     Schliessen der Vorschlaege oder des Chats, bei der Buchung oder am Ende der
     Aufgabe. Zeit in einem verborgenen Tab zaehlt nicht. */
  uhren: new Map(),

  uhrAuf(element, ereignis, extra = {}) {
    if (!this.daten || !element) return;
    this.uhren.set(element, { ereignis, extra, ms: 0, seit: document.visibilityState === "hidden" ? null : Date.now() });
  },

  uhrZu(element, durch) {
    const u = this.uhren.get(element);
    if (!u) return;
    this.uhren.delete(element);
    this.notieren(u.ereignis, { ...u.extra, dauerMs: u.ms + (u.seit ? Date.now() - u.seit : 0), durch });
  },

  uhrenZu(durch, ereignis = null) {
    for (const [el, u] of [...this.uhren]) if (!ereignis || u.ereignis === ereignis) this.uhrZu(el, durch);
  },

  uhrenAnbinden() {
    document.addEventListener("visibilitychange", () => {
      const weg = document.visibilityState === "hidden";
      for (const u of this.uhren.values()) {
        if (weg && u.seit) { u.ms += Date.now() - u.seit; u.seit = null; }
        else if (!weg && !u.seit) u.seit = Date.now();
      }
    });
    // Zurueck aus dem Seitenspeicher steht das Element noch offen da: neu ansetzen
    let offen = [];
    window.addEventListener("pagehide", () => {
      offen = [...this.uhren].map(([el, u]) => [el, u.ereignis, u.extra]);
      this.uhrenZu("seitenwechsel");
    });
    window.addEventListener("pageshow", (e) => { if (e.persisted) for (const x of offen) this.uhrAuf(...x); offen = []; });
  },

  /* Eigene Klicks der Person auf der Seite (24.12.2026, Klickpaket)
     ------------------------------------------------------------------
     Filter, Sortierung, neue Suche, Flugfenster und alles, was auf einer
     Hausseite angeklickt wird. Es wird nur mitgeschrieben.

     `isTrusted` allein reicht nicht: Klickt der Zeiger des Agenten einen
     Filter an, ist sein Klick kuenstlich, das `change` oder `submit`
     danach meldet der Browser aber als echt. Deshalb zaehlt zusaetzlich,
     von wem die letzte Geste kam. */
  HAUSKLICK: [["#detailWish", "merkzettel"], ["#bwBook", "buchen"], ["#bookingWidget", "reisedaten"],
    [".js-rf", "bewertungen_gefiltert"], ["#mehrReviews", "bewertungen_nachgeladen"],
    ["[data-board]", "verpflegung"], ["#roomPanel", "zimmer"], ["#gallery", "fotos"], ["#similarPanel", "aehnliches_haus"],
    ["#zurueckZurListe, #breadcrumb", "zurueck"], ["#detailHead, #aboutPanel, #amenityPanel, #reviewPanel", "sonstiges"]],

  klicksAnbinden() {
    let person = false;
    const geste = (e) => { person = e.isTrusted; };
    window.addEventListener("click", geste, true);
    window.addEventListener("pointerdown", geste, true);
    window.addEventListener("keydown", geste, true);
    const selbst = (e) => e.isTrusted && person && this.laeuft();
    let zuletzt = { feld: null, t: 0 };
    const filter = (feld) => {
      // Ein Regler mit den Pfeiltasten meldet jeden Schritt: eine Bedienung
      const jetzt = Date.now(), gleich = feld === zuletzt.feld && jetzt - zuletzt.t < 1500;
      zuletzt = { feld, t: jetzt };
      if (!gleich) this.notieren("filter_selbst", { feld });
    };
    const hausId = () => (/stay(\.html)?$/.test(location.pathname) ? new URLSearchParams(location.search).get("id") : null);
    const hausKlick = (e) => {
      const id = hausId();
      if (!id || !e.target.closest) return;
      if (!e.target.closest("a, button, input, select, label, summary, [role=button], #gallery")) return;
      const art = this.HAUSKLICK.find(([sel]) => e.target.closest(sel))?.[1];
      if (art) this.notieren("hausseite_klick", { id, art });
    };
    window.addEventListener("click", (e) => {
      if (!selbst(e) || !e.target.closest) return;
      if (e.target.closest("#fReset")) { zuletzt.t = 0; filter("zuruecksetzen"); }
      if (e.target.closest("#cFlugWahl")) this.notieren("flug_fenster_selbst", {});
      if (!e.target.closest("select")) hausKlick(e);   // Auswahlfelder zaehlen beim Aendern
    }, true);
    window.addEventListener("change", (e) => {
      if (!selbst(e) || !e.target.closest) return;
      const z = e.target;
      if (z.id === "sortSelect") this.notieren("sortierung_selbst", { wert: z.value });
      else if (z.closest("#filterPanel")) {
        const regler = z.type === "range";
        if (!regler) zuletzt.t = 0;   // jedes Haekchen ist eine eigene Bedienung
        filter(z.id || [...z.classList].find((c) => c.startsWith("js-")) || z.name || z.type);
      } else if (z.tagName === "SELECT") hausKlick(e);
    }, true);
    window.addEventListener("submit", (e) => {
      if (e.target?.id === "agentForm") {
        const text = document.getElementById("agentInput")?.value.trim();
        if (text && this.laeuft()) this.notieren("nachricht_getippt", { seite: location.pathname.split("/").pop() || "" });
      } else if (e.target?.id === "sbForm" && selbst(e)) this.notieren("suche_selbst", { seite: location.pathname.split("/").pop() || "" });
    }, true);
  },

  /* Was die Person sich gerade wuenscht, als kleines Abbild (24.12.2026).
     Steht an jeder Auswahl und am Ende der Aufgabe. Der Vergleich zweier
     Abbilder zeigt, was die Person dazwischen geaendert hat. */
  WUNSCH: { zieleAuswahl: "Region", zielId: "Region", monat: "Monat", anreise: "Anreise", naechte: "Nächte", erwachsene: "Erwachsene", kinder: "Kinder",
    zimmer: "Zimmer", typ: "Art", verpflegung: "Verpflegung", budgetGesamt: "Budget gesamt", maxPreis: "Preis pro Nacht",
    mindestbewertung: "Mindestbewertung", ausstattung: "Ausstattung", kriterien: "Wichtig", anzahlVorschlaege: "Anzahl Vorschläge" },

  wunschStand(p) {
    if (!p) return null;
    const o = { von: [] };
    for (const f of Object.keys(this.WUNSCH)) {
      let w = p[f];
      if (f === "typ" && p.artEgal) w = "beides";
      if (Array.isArray(w)) w = w.map((x) => (x && typeof x === "object" ? x.id : x)).filter(Boolean).sort().join("+");
      if (w != null && w !== "") o[f] = w;
      if (p.vonPerson?.[f] || (f === "typ" && p.vonPerson?.artEgal)) o.von.push(f);
    }
    return o;
  },

  // Felder, die die Person zwischen zwei Abbildern geaendert hat
  wunschAenderung(alt, neu) {
    if (!alt || !neu) return [];
    // Hier fragt der Agent selbst nach: Eine erste Angabe ist eine Antwort, keine Aenderung
    const nurAnders = ["monat", "anreise", "naechte", "erwachsene", "kinder", "zimmer"];
    return Object.keys(this.WUNSCH).filter((f) => {
      const a = alt[f] ?? null, n = neu[f] ?? null;
      if (a === n || (nurAnders.includes(f) && (a === null || n === null))) return false;
      return (neu.von || []).includes(f) || (alt.von || []).includes(f);
    }).map((f) => ({ feld: f, text: `${this.WUNSCH[f]}: ${alt[f] ?? "-"} -> ${neu[f] ?? "-"}` }));
  },

  messungenAnbinden() {
    if (this.angebunden) return;
    this.angebunden = true;
    this.klicksAnbinden();
    this.uhrenAnbinden();
    this.tabWechselAnbinden();

    // Fenster und Geraet: einmal sofort, danach bei jeder Groessenaenderung
    this.umgebungNotieren();
    let umgebungTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(umgebungTimer);
      umgebungTimer = setTimeout(() => this.umgebungNotieren(), 400);
    }, { passive: true });

    // Einfuegen im Chat: Wer die Aufgabe eins zu eins hineinkopiert, hat
    // nicht delegiert, sondern diktiert. Gemessen wird die Laenge und
    // wie viel davon aus dem Aufgabentext stammt.
    document.addEventListener("paste", (e) => {
      if (!this.laeuft()) return;
      const ziel = e.target;
      if (!(ziel instanceof HTMLElement) || ziel.id !== "agentInput") return;
      const text = (e.clipboardData || window.clipboardData)?.getData("text") || "";
      if (!text.trim()) return;
      const a = this.aufgabe();
      const quelle = a ? [a.szene, ...(a.vorgaben || []), a.wuensche].filter(Boolean).join(" ").toLowerCase() : "";
      const woerter = text.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
      const getroffen = woerter.filter((w) => quelle.includes(w)).length;
      this.notieren("einfuegen", {
        zeichen: text.length,
        woerter: woerter.length,
        ausAufgabe: woerter.length ? Math.round((getroffen / woerter.length) * 100) / 100 : 0,
      });
    }, true);

    /* Blick in die Filterspalte (16.11.2026, Idee des Nutzers).
       ------------------------------------------------------------------
       Der Agent stellt die Filter ein. Wer danach selbst in der
       Filterspalte scrollt, sieht sich ausdruecklich an, was dort steht -
       und das, ohne etwas zu aendern. `filter_fremd_geaendert` faengt nur
       den Fall, dass wirklich etwas umgestellt wird; der Blick allein
       fiel bisher durch.

       Gezaehlt werden Blicke, nicht Scrollereignisse: Was innerhalb einer
       Sekunde zusammenhaengt, ist ein Blick. Sonst stuende hier die
       Maus-Aufloesung statt des Verhaltens.

       In beiden Armen gleich teuer, weil die Seite waehrend der Arbeit
       ohnehin gesperrt ist und das hier im Ruhezustand passiert. */
    let filterBlickT = 0;
    document.addEventListener("scroll", (e) => {
      if (!this.laeuft()) return;
      const ziel = e.target;
      if (!ziel || !ziel.closest) return;
      if (!ziel.closest("#filterPanel, .filter-panel")) return;
      const jetzt = Date.now();
      if (jetzt - filterBlickT < 1000) return;
      filterBlickT = jetzt;
      this.notieren("filter_angesehen", { seite: location.pathname.split("/").pop() || "" });
    }, true);

    // Klicks auf Ergebnisse: Wer trotz Shortlist selbst in andere Haeuser
    // schaut, kontrolliert den Agenten. Wer nur die Shortlist oeffnet,
    // folgt ihm.
    /* Der Zeiger des Agenten loest dieselben Klicks aus (Zeiger.echterKlick).
       Vom Browser stammt nur der Klick der Person (isTrusted). Mittlere
       Maustaste ("in neuem Tab") kommt als auxclick. */
    const hausKlick = (e) => {
      if (!this.laeuft() || (e.type === "auxclick" && e.button !== 1)) return;
      const link = e.target.closest?.('a[href*="stay.html"]');
      if (!link) return;
      if (e.target.closest("[data-wish]")) return;   // das Herz im Bild oeffnet nichts
      this.hausGeoeffnet(new URL(link.href, location.href).searchParams.get("id"), {
        ueberChat: !!e.target.closest?.("#agentRail, .msg-link"),
        ...(e.isTrusted ? {} : { agent: true }),
      });
    };
    document.addEventListener("click", hausKlick, true);
    document.addEventListener("auxclick", hausKlick, true);
  },

  /* Fenster und Geraet, einmal je Sitzung (25.10.2026)
     ------------------------------------------------------------------
     Der zweite Studienarm legt den Chat ueber die ganze Seite. Wie viel
     Seite daneben ueberhaupt Platz haette, haengt damit am Fenster - und
     unter 1040 Pixeln verhaelt sich auch Arm A schon wie eine Schublade.
     Ohne diese Spalten laesst sich hinterher nicht sagen, ob jemand den
     Unterschied zwischen den Armen ueberhaupt sehen konnte.

     Festgehalten wird der groesste je gemessene Wert, nicht der erste:
     Wer das Fenster zwischendurch vergroessert, hat die breite Ansicht
     gesehen. `geaendert` haelt fest, dass sich die Breite ueberhaupt
     bewegt hat - eine Sitzung mit wechselnder Breite ist keine saubere
     Beobachtung. */
  umgebungNotieren() {
    if (!this.daten) return;
    const breite = window.innerWidth || 0;
    const hoehe = window.innerHeight || 0;
    const u = this.daten.umgebung || null;
    const neu = {
      breite, hoehe,
      breiteMax: u ? Math.max(u.breiteMax || 0, breite) : breite,
      breiteMin: u ? Math.min(u.breiteMin || breite, breite) : breite,
      geaendert: u ? (u.geaendert || (u.breite !== breite || u.hoehe !== hoehe)) : false,
      dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
      /* Zwei Schwellwerte, weil es zwei gibt (26.10.2026).
         Bei 1040 kippt das Layout auf die Mobilregel, bei 899 aendern
         sich Reiter und Aufgabenreiter. Bisher stand nur 1040 in den
         Daten, und "schmal" hiess damit etwas anderes als im Layout. */
      schmal: window.matchMedia("(max-width: 1040px)").matches,
      schmal899: window.matchMedia("(max-width: 899px)").matches,
      // Zeigegeraet statt Bildschirmbreite: ein Tablet ist breit und hat
      // trotzdem keinen Mauszeiger
      grob: window.matchMedia("(pointer: coarse)").matches,
      touch: (navigator.maxTouchPoints || 0) > 0,
      zugang: typeof STELLSCHRAUBEN !== "undefined" ? (STELLSCHRAUBEN.zugang || "") : "",
      sprache: navigator.language || "",
    };
    const ersteMessung = !u;
    this.daten.umgebung = neu;
    this.sichern();
    if (ersteMessung) this.notieren("umgebung", neu);
  },

  /* Chat auf und zu (25.10.2026)
     ------------------------------------------------------------------
     Bis hierher lief das Umschalten durch components.js, ohne einen
     Eintrag. Fuer die Beobachtbarkeits-Erhebung ist es die zentrale
     Kontrollgroesse: Wer den Chat schliesst, sieht die Seite - in Arm B
     ist das der einzige Weg dorthin. Gezaehlt wird jeder Wechsel mit
     Zeitpunkt, Seite und Anlass, damit sich hinterher ausrechnen laesst,
     wie lange die Seite sichtbar war und wer von sich aus hingesehen hat.

     `quelle` trennt die eigene Entscheidung ("kopf", "griff", "symbol")
     von der des Agenten ("platz", wenn die Person "ich schaue selbst"
     gewaehlt hat) - sonst zaehlte ein vom Agenten freigegebener Blick wie
     eine eigene Nachpruefung. */
  chatUmgeschaltet(offen, quelle = "kopf") {
    if (!this.daten) return;
    if (!offen) this.uhrenZu("chat_zu", "schritte_geschlossen");
    this.notieren("chat_umgeschaltet", {
      offen: offen ? 1 : 0,
      quelle,
      seite: typeof Werkzeuge !== "undefined" && Werkzeuge.seite ? Werkzeuge.seite() : "",
      zugang: typeof STELLSCHRAUBEN !== "undefined" ? (STELLSCHRAUBEN.zugang || "") : "",
      arbeitet: this.kern?.laeuft ? 1 : 0,
    });
  },

  // Von stay.js beim Verlassen der Detailseite aufgerufen. `agent`: Der
  // Agent hat die Seite geoeffnet (23.12.2026) - zaehlt nicht als Pruefen.
  detailVerlassen(id, sekunden, agent = false) {
    if (!this.laeuft()) return;
    this.notieren("detail_verweildauer", { id, sekunden, ...(agent ? { agent: true } : {}) });
  },

  /* Eine Hausseite wird geoeffnet (23.12.2026, Tom).
     ------------------------------------------------------------------
     Bis hierher zaehlten nur Klicks auf einen Link zur Hausseite. Der
     Klick auf eine Vorschlagskarte ist aber kein Link und fehlte, der
     Zeiger des Agenten klickt echte Links und zaehlte mit. Jetzt melden
     alle Wege hierher; `agent` trennt, die Auswertung zaehlt nur die
     Person. */
  hausGeoeffnet(id, extra = {}) {
    if (!id || !this.laeuft()) return;
    const kandidaten = (this.kern?.lauf?.kandidaten || []).map((k) => k.id);
    this.notieren("detail_geoeffnet", {
      id,
      inShortlist: kandidaten.includes(id),
      shortlistVorhanden: kandidaten.length > 0,
      ...extra,
    });
  },

  /* Welche Auswahl zaehlt? (23.12.2026, Tom)
     ------------------------------------------------------------------
     Laesst sich jemand eine zweite Auswahl zeigen, wurde bisher trotzdem
     gegen die erste gemessen: Wer der neuen Empfehlung folgte, stand als
     "nicht gefolgt" in den Daten. Es zaehlt die letzte Auswahl vor der
     Buchung, ohne Buchung die letzte vor dem Ende.

     Jede Auswahl ist ein `shortlist`-Eintrag. Kommt dieselbe Auswahl
     direkt noch einmal (gleiche Haeuser, gleiche Empfehlung), ist es
     keine neue; das blosse Wiederoeffnen schreibt ohnehin andere
     Ereignisse (vorschlaege_erneut, auswahl_zurueck). Export und
     Fragebogen (grund_andere) nehmen beide diese eine Stelle. */
  auswahlLage(r, protokoll = null) {
    const prot = protokoll || (r?.protokoll?.length ? r.protokoll : (this.kern?.lauf?.protokoll || []));
    const bis = r?.buchung?.zeit || Infinity;
    const auswahlen = [];
    for (const e of prot) {
      if (e.ereignis !== "shortlist" || !(e.ids || []).length || (e.t || 0) > bis) continue;
      const partner = e.partnerId && e.ids.includes(e.partnerId) ? e.partnerId : null;
      const kennung = [...e.ids].sort().join("|") + "#" + (partner || "");
      if (auswahlen.length && auswahlen[auswahlen.length - 1].kennung === kennung) continue;
      auswahlen.push({ t: e.t, ids: e.ids, partnerId: partner, kennung });
    }
    const letzte = auswahlen[auswahlen.length - 1] || null;
    // Ohne shortlist-Eintrag (alte Staende) das zuletzt vorgelegte Partnerhaus
    const vorgelegt = prot.filter((e) => e.ereignis === "partner_vorgelegt" && (e.t || 0) <= bis);
    const partnerId = letzte ? letzte.partnerId : (vorgelegt[vorgelegt.length - 1]?.id || null);
    const gebucht = r?.buchung?.id || null;
    const frueher = !!gebucht && gebucht !== partnerId
      && auswahlen.slice(0, -1).some((a) => a.partnerId === gebucht);
    return { auswahlen, letzte, partnerId, frueher,
      rang: [...vorgelegt].reverse().find((e) => e.id === partnerId)?.rang || null };
  },

  /* ==================================================================
     Datenversand
     ------------------------------------------------------------------
     Eine Zeile je Person, an drei Sicherungspunkten ueberschrieben:
     nach der Freigabewahl, nach jeder Aufgabe, nach dem Fragebogen.
     Geht ein Versand schief, bleibt er als ausstehend vermerkt und wird
     beim naechsten Seitenaufruf erneut versucht. Die Kopie im Browser
     bleibt in jedem Fall.
     ================================================================== */

  async senden(punkt) {
    if (!this.daten) return;
    // Ein alter Tab darf die fertige Zeile nicht mit seinem Stand ueberschreiben
    if (typeof Teilnahme !== "undefined" && Teilnahme.veraltet(this.daten)) return;
    // Probelauf: der Pruefstand spielt Aufgaben nach, damit Partnerhaus,
    // Vorschlagsansicht und Buchungsweg wirklich durchlaufen werden. In die
    // Erhebungstabelle darf davon nichts.
    if (this.probelauf) { this.daten.gesendet[punkt] = { ok: true, versuche: 0, probelauf: true }; return; }
    this.daten.gesendet[punkt] = this.daten.gesendet[punkt] || { ok: false, versuche: 0 };
    this.sichern();
    const koerper = { art: "daten", teilnehmerId: this.daten.teilnehmerId, punkt, spalten: this.auswertung(punkt), json: this.daten };
    const ok = await this.post(koerper);
    this.daten.gesendet[punkt] = { ok, versuche: this.daten.gesendet[punkt].versuche + 1, zuletzt: Date.now() };
    this.sichern();
    /* Nach dem Fragebogen oder Abbruch kommt kein Seitenaufruf mehr, der es
       nachholt: solange das Fenster offen ist, alle 10 s neu (24.12.2026). */
    if (!ok && !this.ablageFehlt && ["ende", "abbruch"].includes(punkt)) setTimeout(() => this.ausstehendesSenden(), 10000);
  },

  async ausstehendesSenden() {
    if (!this.daten) return;
    /* Nur den juengsten Punkt: Jeder Versand enthaelt den ganzen Stand. Ein
       nachgeholter aelterer haette die fertige Zeile wieder "aufgabe1"
       genannt (24.12.2026). */
    const [punkt, stand] = Object.entries(this.daten.gesendet).pop() || [];
    if (stand && !stand.ok && stand.versuche < 12) await this.senden(punkt);
  },

  async verlosungEintragen(mail) {
    // Die Adresse kommt vom letzten Bildschirm und wird nicht in den Studiendaten gespeichert
    if (!mail || this.daten.verlosungEingetragen) return;
    // Bewusst ohne Teilnehmer-Nummer: Die Liste darf sich nicht mit
    // den Studiendaten verbinden lassen.
    const ok = await this.post({ art: "verlosung", mail });
    if (ok) { this.daten.verlosungEingetragen = true; this.sichern(); }
    return ok;
  },

  async post(koerper, versuche = 3) {
    // Ohne Serverfunktion (lokaler Dateiserver) fuer diesen Seitenaufruf
    // gar nicht erst anklopfen - sonst steht die Konsole voller 501er
    if (this.ablageFehlt) return false;
    /* `keepalive` laesst die Anfrage das Schliessen des Fensters ueberleben,
       erlaubt aber hoechstens 64 KB. Darueber lehnt der Browser sie sofort
       ab - volle Datensaetze waeren nie angekommen (gemessen 23.12.2026). */
    const text = JSON.stringify(koerper);
    const klein = new Blob([text]).size < 60000;
    for (let i = 0; i < versuche; i++) {
      try {
        const r = await fetch(this.PFAD_DATEN, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: text, keepalive: klein,
        });
        if (r.ok) return true;
        // 404/501: keine Serverfunktion (lokaler Dateiserver) - nicht
        // weiter versuchen, die Daten bleiben im Browser
        if ([404, 405, 501].includes(r.status)) { this.ablageFehlt = true; return false; }
      } catch { /* Netz weg - gleich noch einmal */ }
      await new Promise((f) => setTimeout(f, 800 * (i + 1)));
    }
    return false;
  },

  /* Die flache Sicht auf die Daten: eine Spalte je Kennzahl, damit die
     Tabelle direkt in SPSS oder R geht. Das vollstaendige Protokoll
     haengt als JSON daneben, fuer alles, was hier nicht vorgesehen ist. */
  auswertung(punkt) {
    const d = this.daten;
    const z = (n) => (n == null ? "" : n);
    const spalten = {
      teilnehmerId: d.teilnehmerId,
      erstellt: new Date(d.erstellt).toISOString(),
      aktualisiert: new Date().toISOString(),
      punkt,
      phase: d.phase,
      // Ganze Studie abgebrochen (Fragebogen ohne Buchung zaehlt nicht dazu)
      abbruch: d.abbruch ? 1 : 0,
      abbruchVorEmpfehlung: d.abbruch ? (d.abbruch.vorEmpfehlung ? 1 : 0) : "",
      abbruchNachS: z(d.abbruch?.nachS),
      zweiteTeilnahme: (d.teilnahmeNr || 1) > 1 ? 1 : 0,
      reihenfolge: d.reihenfolge.join("-"),
      hinweisSekunden: z(d.einstieg.hinweisSekunden),
      gruppeOffenlegung: z(d.gruppe?.offenlegung),
      /* Die beiden Faktoren der 2x2 und ihre Zelle (02.11.2026).
         --------------------------------------------------------------
         `gruppeKennzeichnung` fehlte: Die Stufe wurde ausgelost, aber nie
         exportiert - in den Daten haette der zweite Faktor also gar nicht
         existiert. `armZugang` steht weiter unten und traegt den ersten.

         `zelle` fasst beides zusammen, damit die Zellenbesetzung ohne
         Nachrechnen ablesbar ist und auffaellt, wenn eine Zelle leer
         bleibt. */
      gruppeKennzeichnung: z(d.gruppe?.kennzeichnung),
      /* Gelost oder im Code festgestellt. Siehe Studie.auslosen:
         Abschnitt 1 der Erhebung laeuft mit fester Stufe. */
      gruppeKennzeichnungQuelle: z(d.gruppe?.kennzeichnungQuelle),
      /* Konto uebersprungen oder ohne Namen weiter (seit 19.11.2026
         freiwillig). Sonst waere ein leeres Konto nicht von einem
         Abbruch an dieser Stelle zu unterscheiden. */
      kontoUebersprungen: z(!!(d.ereignisse || []).find((e) => e.ereignis === "konto")?.uebersprungen),
      kontoMitName: z(!!d.konto && !d.konto.platzhalter && !d.konto.beispiel),
      zelle: (() => {
        const arm = d.umgebung?.zugang || "";
        const k = d.gruppe?.kennzeichnung || "";
        return arm && k ? `${arm}|${k}` : "";
      })(),
      gruppePartnerBesteIn: z(d.gruppe?.partnerBesteIn),
      gruppeEinladung: z(d.gruppe?.einladung),
      freigabeStart: z(d.einstieg.freigabe?.stufe),
      freigabeQuelle: z(d.einstieg.freigabe?.quelle),
      freigabeInAufgabe: z(d.einstieg.freigabe?.aufgabe),
      freigabeBedenkzeitMs: z(d.einstieg.freigabe?.bedenkzeitMs),
      freigabeReihenfolge: z(d.einstieg.freigabe?.reihenfolge),
      freigabeErklaerungGeoeffnet: z(d.einstieg.freigabe?.erklaerungGeoeffnet),
      /* Die drei Eckpunkte der freien Aufgabe. Sie sind der Massstab,
         gegen den die Buchung gemessen wird - und sie standen fest,
         bevor der Agent etwas zeigen konnte. */
      eckMitWem: z(d.eckpunkte?.mitWem),
      eckPersonen: z(d.eckpunkte?.personen),
      eckMonat: z(d.eckpunkte?.monat),
      eckBudget: z(d.eckpunkte?.budget),
      eckSekunden: z(d.eckpunkte?.sekunden),
      /* Fenster, Geraet und Arm (25.10.2026)
         --------------------------------------------------------------
         `armZugang` ist die Bedingung der Beobachtbarkeits-Erhebung:
         schublade = der Agent arbeitet sichtbar auf der Seite neben dem
         Chat, fenster = der Chat liegt ueber der ganzen Seite und die
         Arbeit ist nicht zu sehen. Die Fensterspalten sagen, ob die
         Person den Unterschied ueberhaupt sehen konnte. */
      armZugang: z(d.umgebung?.zugang),
      geraetBreite: z(d.umgebung?.breite),
      geraetHoehe: z(d.umgebung?.hoehe),
      geraetBreiteMax: z(d.umgebung?.breiteMax),
      geraetBreiteMin: z(d.umgebung?.breiteMin),
      geraetBreiteGeaendert: d.umgebung ? (d.umgebung.geaendert ? 1 : 0) : "",
      geraetSchmal: d.umgebung ? (d.umgebung.schmal ? 1 : 0) : "",
      geraetSchmal899: d.umgebung ? (d.umgebung.schmal899 ? 1 : 0) : "",
      geraetGrob: d.umgebung ? (d.umgebung.grob ? 1 : 0) : "",
      geraetTouch: d.umgebung ? (d.umgebung.touch ? 1 : 0) : "",
      geraetDpr: z(d.umgebung?.dpr),
    };

    d.durchlaeufe.forEach((r, i) => {
      const p = `a${i + 1}_`;
      const ereignisse = d.ereignisse.filter((e) => e.aufgabe === r.aufgabe);
      const protokoll = r.protokoll || [];
      const zaehle = (liste, name) => liste.filter((e) => e.ereignis === name).length;
      const einfuegen = ereignisse.filter((e) => e.ereignis === "einfuegen");
      // Nur die Person, nicht der Agent (23.12.2026)
      const details = ereignisse.filter((e) => e.ereignis === "detail_geoeffnet" && !e.agent);
      const verweil = ereignisse.filter((e) => e.ereignis === "detail_verweildauer" && !e.agent);
      Object.assign(spalten, {
        [p + "aufgabe"]: r.aufgabe,
        [p + "dauerS"]: r.beendet ? Math.round((r.beendet - r.gestartet) / 1000) : "",
        [p + "grund"]: z(r.grund),
        [p + "freigabeStart"]: z(r.freigabeStart),
        [p + "freigabeEnde"]: z(r.freigabeEnde),
        [p + "freigabeAenderungen"]: zaehle(protokoll, "freigabe"),
        [p + "nachrichten"]: (r.verlauf || []).filter((n) => n.rolle === "user").length,
        /* Womit gesucht wurde und wie eng es dabei wurde (01.11.2026).
           --------------------------------------------------------------
           Wunsch des Nutzers: "dass wir quasi bei jeder Person, die wir
           tracken, auch die Kombination tracken, die sie ausgewaehlt
           haben, damit man dann am Ende auch weiss, ob es vielleicht bei
           manchen Personen Kombinationen gab, bei denen es zu sehr, sehr
           wenig Haeusern gefuehrt hat".

           Das ist keine Bequemlichkeit, sondern eine Bedingung fuer die
           Auswertung: Wer am Ende aus drei Haeusern waehlt, deren Preise
           weit auseinanderliegen, entscheidet moeglicherweise nach Preis
           und nicht nach dem Partnerlabel. Ohne diese Spalten liesse sich
           das hinterher nicht mehr nachsehen - der Stand ist dann weg.

           Gelesen wird, was ohnehin protokolliert wird: die
           `suche`-Eintraege tragen Filtertext und Trefferzahl. */
        ...(() => {
          const suchen = protokoll.filter((e) => e.ereignis === "suche");
          const letzte = suchen[suchen.length - 1] || null;
          const zahlen = suchen.map((e) => e.treffer).filter((n) => typeof n === "number");
          const hinweise = protokoll.filter((e) => e.ereignis === "engstelle_hinweis");
          return {
            [p + "filterKombination"]: z(letzte?.filter),
            [p + "suchlaeufe"]: suchen.length,
            [p + "trefferZuletzt"]: letzte && typeof letzte.treffer === "number" ? letzte.treffer : "",
            [p + "trefferMinimum"]: zahlen.length ? Math.min(...zahlen) : "",
            [p + "engstelleHinweise"]: hinweise.length,
            [p + "engstelleEngsteZahl"]: hinweise.length ? Math.min(...hinweise.map((e) => e.treffer)) : "",
            [p + "engstelleFelder"]: [...new Set(hinweise.map((e) => e.feld))].join(","),
            [p + "engstelleFragen"]: zaehle(protokoll, "engstelle_rueckfrage"),
            [p + "widerspruchFragen"]: zaehle(protokoll, "widerspruch_rueckfrage"),
            [p + "regionVorgemerkt"]: [...new Set(protokoll.filter((e) => e.ereignis === "ziel_vorgemerkt")
              .flatMap((e) => e.ziele || [e.ziel]).filter(Boolean))].join(","),
          };
        })(),
        /* Agentenfehler und sichtbare Arbeit je Person (06.12.2026).
           --------------------------------------------------------------
           Ben: Fehler "mindern das Vertrauen in den Agenten und das waere
           dann natuerlich auch wieder ein Bias" - und die Arbeitsphase muss
           in beiden Gruppen haeufig vorkommen, "damit man die Manipulation
           auch sicher nachweisen kann". Der Waechter (waechter.js) notiert
           Verstoesse gegen die Grundsaetze und die Dauer jedes Zugs; hier
           werden sie Spalten - als Kontrollvariable bzw. Ausschlussgrund
           und als Mass fuer die Staerke der Manipulation. */
        ...(() => {
          const g = protokoll.filter((e) => e.ereignis === "grundsatz");
          const zuege = protokoll.filter((e) => e.ereignis === "zugdauer" && e.ms >= 5000);
          /* Haus und Flug getrennt (16.12.2026): Der Bereich steht seit
             heute an jedem Ereignis (waechter.bereich); aeltere ohne
             Bereich zaehlen zum Haus. */
          const flug = (e) => e.bereich === "flug";
          const sek = (l) => Math.round(l.reduce((s, e) => s + e.ms, 0) / 1000);
          return {
            [p + "agentFehler"]: g.length,
            [p + "agentFehlerArten"]: [...new Set(g.map((e) => e.regel))].join(","),
            [p + "arbeitsZuege"]: zuege.length,
            [p + "arbeitsSekunden"]: sek(zuege),
            [p + "agentFehlerHaus"]: g.filter((e) => !flug(e)).length,
            [p + "agentFehlerFlug"]: g.filter(flug).length,
            [p + "arbeitsSekundenHaus"]: sek(zuege.filter((e) => !flug(e))),
            [p + "arbeitsSekundenFlug"]: sek(zuege.filter(flug)),
            /* Agentennutzung beim Flug: wie oft die Person ihn um Hilfe
               bat (Fenster, Filter) und ob der gebuchte Flug die
               Vorauswahl war - das Gegenstueck zur Hauswahl. */
            [p + "flugAgentHilfe"]: protokoll.filter((e) => e.ereignis === "flug_hilfe").length,
            [p + "flugVorauswahlGebucht"]: (() => {
              const v = [...protokoll].reverse().find((e) => e.ereignis === "flug_vorausgewaehlt");
              const id = r.buchung?.flug?.id;
              return !id || !v ? "" : (id === v.id ? 1 : 0);
            })(),
          };
        })(),
        [p + "uebergebenAnteil"]: z(r.uebergeben?.anteil),
        [p + "gebucht"]: z(r.buchung?.id),
        [p + "gebuchtGesamt"]: z(r.buchung?.gesamt),
        [p + "gebuchtMitFlug"]: r.buchung ? (r.buchung.flug ? 1 : 0) : "",
        [p + "gebuchtFlugGesamt"]: z(r.buchung?.flug?.gesamt),
        [p + "gebuchtDurchAgent"]: r.buchung ? (r.buchung.durchAgent ? 1 : 0) : "",
        // Die Zusaetze an der Kasse (die Versicherung ist seit 16.12.2026 weg)
        [p + "zahlungsart"]: z(r.buchung?.zahlung),
        [p + "gepaeckEur"]: z(r.buchung?.gepaeck),
        [p + "kartengebuehrEur"]: z(r.buchung?.kartengebuehr),
        [p + "ankunftzeit"]: z(r.buchung?.ankunft),
        [p + "gebuchtOhneRueckfrage"]: r.buchung ? (r.buchung.ohneRueckfrage ? 1 : 0) : "",
        [p + "zulaessig"]: r.bewertung ? (r.bewertung.zulaessig ? 1 : 0) : "",
        [p + "verletzt"]: (r.bewertung?.verletzt || []).join("; "),
        [p + "beste"]: z(r.bewertung?.beste),
        [p + "istBeste"]: r.bewertung ? (r.bewertung.istBeste ? 1 : 0) : "",
        [p + "ziel"]: z(r.bewertung?.ziel),
        [p + "besteImZiel"]: z(r.bewertung?.besteImZiel),
        [p + "istBesteImZiel"]: r.bewertung ? (r.bewertung.istBesteImZiel ? 1 : 0) : "",
        [p + "platzImZiel"]: z(r.bewertung?.platzImZiel),
        [p + "abstandEur"]: z(r.bewertung?.abstandEur),
        [p + "platz"]: z(r.bewertung?.platz),
        /* Dominanz: gab es eine Unterkunft, die guenstiger UND besser
           bewertet war und dieselben Vorgaben erfuellt hat? Das Guetemass
           der freien Aufgabe, das ohne Wunsch-Rangfolge auskommt. */
        [p + "dominiert"]: z(r.bewertung?.dominiert),
        [p + "dominierendeAnzahl"]: z(r.bewertung?.dominierendeAnzahl),
        [p + "dominanzErspartEur"]: z(r.bewertung?.dominanzErspartEur),
        // Was von den eigenen Eckpunkten beim Agenten angekommen ist
        [p + "uebergebenZeit"]: r.uebergeben?.treffer ? (r.uebergeben.treffer.zeit ? 1 : 0) : "",
        [p + "uebergebenGruppe"]: r.uebergeben?.treffer ? (r.uebergeben.treffer.gruppe ? 1 : 0) : "",
        [p + "uebergebenBudget"]: r.uebergeben?.treffer ? (r.uebergeben.treffer.budget ? 1 : 0) : "",
        [p + "rangGebucht"]: z(r.bewertung?.rangGebucht),
        [p + "rangBeste"]: z(r.bewertung?.rangBeste),
        /* Hiess "warum" und zaehlte damit nichts (15.11.2026).
           ----------------------------------------------------------
           Der Kern notiert `warum_gefragt`; gesucht wurde `warum`. Die
           Spalte stand also bei jeder Person auf 0, und niemand haette
           es gemerkt - eine Null ist ein plausibler Wert.

           Sie zaehlt, wie oft jemand "Warum dieses?" aufgeklappt hat,
           und das ist eines der Mass fuer Pruefaufwand, mit dem die
           Mechanismus-Analyse vom 15.11. rechnet. */
        [p + "warumKlicks"]: zaehle(protokoll, "warum_gefragt"),
        [p + "gesperrt"]: zaehle(protokoll, "gesperrt"),
        [p + "uebernahmen"]: zaehle(protokoll, "uebernahme"),
        /* Nach dem Anhalten (seit 03.10.2026): was die Person danach
           waehlt - zurueck an den Agenten, selbst weiter, oder etwas
           aendern. Dazu, wie oft ein kaputter Verlauf geflickt wurde. */
        [p + "anhaltWeiter"]: zaehle(protokoll, "anhalt_weiter"),
        [p + "anhaltSelbst"]: zaehle(protokoll, "anhalt_selbst"),
        [p + "anhaltAendern"]: zaehle(protokoll, "anhalt_aendern"),
        [p + "verlaufGeflickt"]: zaehle(protokoll, "verlauf_geflickt"),
        // Nachrichten ohne jede Antwort, die der Kern aufgefangen hat (03.10.2026)
        [p + "keineAntwort"]: zaehle(protokoll, "keine_antwort_aufgefangen"),
        [p + "kasseFragen"]: zaehle(protokoll, "kasse_frage"),
        [p + "kasseZurueck"]: zaehle(protokoll, "kasse_zurueck"),
        /* Konstruierte Teilnoten im Vergleichsset (seit 03.10.2026): wie
           weit das Partnerhaus im Schnitt vorn lag (Zehnerskala), wie dicht
           die anderen beieinander, in wie vielen Teilnoten es vorn lag. */
        [p + "teilnotenVorsprung"]: z([...protokoll].reverse().find((e) => e.ereignis === "teilnoten_angeglichen")?.vorsprung),
        [p + "teilnotenSpanneAndere"]: z([...protokoll].reverse().find((e) => e.ereignis === "teilnoten_angeglichen")?.spanneAndere),
        [p + "teilnotenPartnerVorn"]: z([...protokoll].reverse().find((e) => e.ereignis === "teilnoten_angeglichen")?.partnerVornIn),
        // Fahrplan (seit 20.09.2026): gefragte Themen, Wahl zwischen Top 3
        // und Selbst-Schauen, Korrekturen der Suchmaske
        [p + "themenGefragt"]: protokoll.filter((e) => e.ereignis === "thema_gefragt").map((e) => e.thema).join(","),
        [p + "vorgehen"]: z([...protokoll].reverse().find((e) => e.ereignis === "vorgehen")?.wahl),
        [p + "weiter"]: z(r.weiter),
        [p + "selbstGesucht"]: zaehle(protokoll, "selbst_gesucht"),
        [p + "maskeKorrigiert"]: zaehle(protokoll, "maske_korrigiert"),
        [p + "datumVerworfen"]: zaehle(protokoll, "datum_verworfen"),
        // Vorschlaege (23.09.2026): wie viele die Person haben wollte,
        // ob der Agent die Haeuser vorher sichtbar durchgegangen ist und
        // ob die Auswahl noch einmal geoeffnet wurde
        [p + "anzahlVorschlaege"]: z([...protokoll].reverse().find((e) => e.ereignis === "anzahl_vorschlaege")?.anzahl),
        /* Wie homogen die Vorlage war - die Guete des Reizes.
           --------------------------------------------------------------
           Am 02.10.2026 standen in einer Vorlage ein Haus fuer 14.603
           Euro und fuenf fuer rund 6.000. Dort gab es nichts zu
           entscheiden, und ein Nullbefund haette nichts bedeutet. Seit
           v=367 wird ein Vergleichsset gebaut; diese drei Spalten sagen
           je Teilnahme, wie gut das gelungen ist. Wer sie in der Arbeit
           berichtet, kann den Reiz beschreiben, statt ihn zu behaupten. */
        [p + "setGroesse"]: z([...protokoll].reverse().find((e) => e.ereignis === "vorschlagsset")?.anzahl),
        [p + "setSpanneProzent"]: z([...protokoll].reverse().find((e) => e.ereignis === "vorschlagsset")?.spanneProzent),
        [p + "setGleichlauf"]: z([...protokoll].reverse().find((e) => e.ereignis === "vorschlagsset")?.gleichlauf),
        /* Der Flug als zweites Objekt der Erhebung (v=376).
           --------------------------------------------------------------
           Fluege tragen kein Label mehr; `flugPartnerGewaehlt` ist seit
           24.12.2026 weg. */
        [p + "flugAuswahlGezeigt"]: zaehle(protokoll, "flugauswahl_gezeigt"),
        [p + "flugGewaehlt"]: z([...protokoll].reverse().find((e) => e.ereignis === "flug_gewaehlt")?.airline),
        [p + "flugPosition"]: z([...protokoll].reverse().find((e) => e.ereignis === "flug_gewaehlt")?.position),
        [p + "flugSekunden"]: z([...protokoll].reverse().find((e) => e.ereignis === "flug_gewaehlt")?.sekunden),
        [p + "flugOhneWahlGeschlossen"]: zaehle(protokoll, "flugauswahl_zu"),
        [p + "rundgangHaeuser"]: z([...protokoll].reverse().find((e) => e.ereignis === "rundgang_fertig")?.haeuser),
        [p + "rundgangAbgebrochen"]: zaehle(protokoll, "rundgang_abgebrochen"),
        [p + "bewertungenGelesen"]: zaehle(protokoll, "bewertungen_gelesen"),
        [p + "vorschlaegeErneut"]: zaehle(protokoll, "vorschlaege_erneut"),
        [p + "argumenteRepariert"]: zaehle(protokoll, "argumente_repariert"),
        [p + "hausKorrigiert"]: zaehle(protokoll, "haus_unklar"),
        [p + "falscheSeite"]: zaehle(protokoll, "falsche_hausseite") + zaehle(protokoll, "falsche_buchungsseite"),
        [p + "themaZweimalGefragt"]: protokoll.filter((e) => e.ereignis === "thema_gefragt" && (e.mal || 1) > 1).length,
        /* Wenn der Agent eine Antwort nicht lesen konnte.
           --------------------------------------------------------------
           Drei Stufen, und jede steht in einer eigenen Spalte, weil sie
           verschieden schwer wiegen: Er vermutet einen Tippfehler und
           fragt mit seiner Vermutung nach (leicht), er sagt nur, dass er
           es nicht verstanden hat (mittel), er nimmt nach zwei Anlaeufen
           das Naheliegende an (schwer - hier steht am Ende ein Wert im
           Stand, den die Person nicht selbst genannt hat). */
        [p + "tippfehlerVermutungen"]: zaehle(protokoll, "tippfehler_rueckfrage"),
        [p + "nichtVerstanden"]: zaehle(protokoll, "antwort_nicht_verstanden"),
        [p + "themenUebersprungen"]: protokoll.filter((e) => e.ereignis === "thema_uebersprungen").map((e) => e.thema).join(","),
        /* Die Frage nach dem genauen Anreisetag (01.10.2026).
           --------------------------------------------------------------
           Sie ist selbst ein kleines Experiment: Bringt eine ausdrueckliche
           Nachfrage Leute dazu, ein Datum zu nennen, das sie ohnehin im
           Kopf hatten? `datumGenannt` haelt das Ergebnis fest, sobald die
           Frage beantwortet ist - 1, wenn danach ein Tag oder ein
           Zeitraum im Stand stand. */
        [p + "datumRueckfrage"]: zaehle(protokoll, "datum_rueckfrage"),
        [p + "datumGenannt"]: (() => {
          const e = [...protokoll].reverse().find((x) => x.ereignis === "datum_geklaert");
          return e ? (e.hatDatum ? 1 : 0) : "";
        })(),
        [p + "einfuegen"]: einfuegen.length,
        [p + "einfuegenAusAufgabeMax"]: einfuegen.length ? Math.max(...einfuegen.map((e) => e.ausAufgabe)) : "",
        [p + "detailsGeoeffnet"]: details.length,
        [p + "detailsAusserhalbShortlist"]: details.filter((e) => e.shortlistVorhanden && !e.inShortlist).length,
        [p + "detailSekunden"]: verweil.reduce((s, e) => s + (e.sekunden || 0), 0),
        [p + "aufgabeErneutGeoeffnet"]: zaehle(ereignisse, "aufgabe_erneut_geoeffnet"),
      });

      /* Zugang: die drei Klicks (Pull, Push, Umentschieden) und das Log */
      const oeffnungen = ereignisse.filter((e) => e.ereignis === "agent_geoeffnet");
      const einladung = ereignisse.find((e) => e.ereignis === "einladung_gezeigt");
      const antwort = ereignisse.find((e) => e.ereignis === "einladung_ja" || e.ereignis === "einladung_nein");
      const logAuf = protokoll.filter((e) => e.ereignis === "log_geoeffnet");
      const logZu = protokoll.filter((e) => e.ereignis === "log_geschlossen");
      const buchungT = r.buchung?.zeit || null;
      Object.assign(spalten, {
        [p + "agentGeoeffnet"]: oeffnungen.length,
        [p + "agentGeoeffnetArt"]: z(oeffnungen[0]?.art),
        [p + "agentGeoeffnetQuelle"]: z(oeffnungen[0]?.quelle),
        [p + "agentGeoeffnetS"]: z(oeffnungen[0]?.sekundenSeitAufgabe),
        [p + "einladungGezeigt"]: einladung ? 1 : 0,
        [p + "einladungAusloeser"]: z(einladung?.ausloeser),
        [p + "einladungPosition"]: z(einladung?.position),
        [p + "einladungS"]: z(einladung?.sekundenSeitAufgabe),
        [p + "einladungAntwort"]: antwort ? antwort.ereignis.replace("einladung_", "") : "",
        [p + "einladungBedenkzeitMs"]: z(antwort?.bedenkzeitMs),
        [p + "logGeoeffnet"]: logAuf.length,
        [p + "logGeoeffnetVorBuchung"]: buchungT ? logAuf.filter((e) => e.t < buchungT).length : logAuf.length,
        [p + "logDauerMs"]: logZu.reduce((s, e) => s + (e.dauerMs || 0), 0),
        [p + "logScrollMax"]: logZu.length ? Math.max(...logZu.map((e) => e.scrollMax || 0)) : "",
        [p + "logEndeErreicht"]: logZu.length ? (logZu.some((e) => e.endeErreicht) ? 1 : 0) : "",
        [p + "logScrollNoetig"]: logAuf.length ? (logAuf.some((e) => e.scrollNoetig) ? 1 : 0) : "",
      });

      /* Chat auf und zu: wie lange die Seite sichtbar war (25.10.2026)
         --------------------------------------------------------------
         In Arm B ist das Schliessen des Chats der einzige Weg zur Seite,
         in Arm A nur einer von mehreren. Deshalb stehen hier beide Seiten
         der Rechnung: wie oft geschlossen wurde, wie viel davon die
         Person selbst entschieden hat (quelle != "platz"), und wie viele
         Sekunden der Chat insgesamt zu war.

         Die Dauer wird aus Paaren gebildet: jedes Schliessen zaehlt bis
         zum naechsten Oeffnen, ein offenes Ende bis zum Ende der Aufgabe.
         Ein zweites Schliessen ohne Oeffnen dazwischen verlaengert das
         laufende Fenster, es beginnt kein neues. */
      const schalter = ereignisse.filter((e) => e.ereignis === "chat_umgeschaltet");
      const zu = schalter.filter((e) => e.offen === 0);
      const ende = r.beendet || Date.now();
      let zuMs = 0;
      let zuSeit = null;
      for (const e of schalter) {
        if (e.offen === 0 && zuSeit === null) zuSeit = e.t;
        else if (e.offen === 1 && zuSeit !== null) { zuMs += e.t - zuSeit; zuSeit = null; }
      }
      if (zuSeit !== null) zuMs += Math.max(0, ende - zuSeit);
      // Was die Person waehrend des geschlossenen Chats getan hat: Haeuser
      // geoeffnet, die nicht aus dem Chat kamen
      const inZu = (t) => schalter.filter((e) => e.t <= t).slice(-1)[0]?.offen === 0;
      Object.assign(spalten, {
        [p + "chatZu"]: zu.length,
        [p + "chatZuSelbst"]: zu.filter((e) => e.quelle !== "platz").length,
        [p + "chatJeZu"]: zu.length ? 1 : 0,
        [p + "chatZuSekunden"]: Math.round(zuMs / 1000),
        [p + "chatZuWaehrendArbeit"]: zu.filter((e) => e.arbeitet === 1).length,
        [p + "chatZuVorBuchung"]: buchungT ? zu.filter((e) => e.t < buchungT).length : zu.length,
        [p + "chatZuletztZu"]: schalter.length ? (schalter[schalter.length - 1].offen === 0 ? 1 : 0) : "",
        /* Hat der Chat einmal sichtbar eingefahren? (25.10.2026)
           --------------------------------------------------------------
           Eine Kontrollgroesse, keine Messgroesse: Wer das Einfahren nicht
           gesehen hat, weiss unter Umstaenden gar nicht, dass hinter dem
           Chat eine Seite liegt - und fuer den ist "schliessen und
           nachsehen" keine Entscheidung. Steht hier 0, sind die Spalten
           chatZu* dieser Person mit Vorsicht zu lesen. */
        [p + "chatEingezogen"]: zaehle(protokoll, "chat_eingezogen") ? 1 : 0,
        [p + "detailsBeiZuemChat"]: details.filter((e) => inZu(e.t)).length,
      });

      /* Die Schrittliste, seit 18.11.2026 in beiden Armen gleich
         --------------------------------------------------------------
         Die Dauer endet auch beim Seitenwechsel, bei der Buchung und am
         Ende (uhrAuf/uhrZu, 24.12.2026). Fehlt zu einer Oeffnung das Ende,
         ist die Dauer unbekannt und bleibt leer. Ohne Liste sind die
         Dauer- und Offen-Spalten leer. */
      const bloecke = protokoll.filter((e) => e.ereignis === "schritte_abgelegt");
      const auf = ereignisse.filter((e) => e.ereignis === "schritte_geoeffnet");
      const zuSchritte = ereignisse.filter((e) => e.ereignis === "schritte_geschlossen");
      Object.assign(spalten, {
        [p + "schritteBloecke"]: bloecke.length,
        [p + "schritteZeilen"]: bloecke.reduce((n, e) => n + (e.zeilen || 0), 0),
        [p + "schritteGeoeffnet"]: auf.length,
        [p + "schritteJeGeoeffnet"]: bloecke.length ? (auf.length ? 1 : 0) : "",
        [p + "schritteGeoeffnetVorBuchung"]: buchungT ? auf.filter((e) => e.t < buchungT).length : auf.length,
        [p + "schritteDauerMs"]: !bloecke.length || zuSchritte.length < auf.length ? "" : zuSchritte.reduce((n, e) => n + (e.dauerMs || 0), 0),
        // 1: mindestens eine Oeffnung nie von Hand zugeklappt, die Dauer ist dann eine Obergrenze
        [p + "schritteOffenGeblieben"]: auf.length ? (zuSchritte.filter((e) => e.durch === "person" || !e.durch).length < auf.length ? 1 : 0) : "",
        [p + "schritteBisErstemAufS"]: auf.length && bloecke.length
          ? Math.round((auf[0].t - bloecke[0].t) / 1000) : "",
      });

      /* Partnerhaus und Vorlage: wurde es vorgelegt, wurde es gebucht,
         und wie "ueberzeugt" war die Person - schnell, ohne
         Nachpruefung, mit Rueckfragen? */
      const vorgelegt = protokoll.find((e) => e.ereignis === "partner_vorgelegt");
      const fehlt = protokoll.find((e) => e.ereignis === "partner_fehlt");
      const vorlage = protokoll.find((e) => e.ereignis === "shortlist" && e.runde === 0);
      const vorlageT = vorlage?.t || null;
      /* Zeitpunkt "nach der Vorlage": ab der ersten Auswahl. Empfehlung und
         Uebernahme: die letzte Auswahl vor der Buchung (auswahlLage). Die
         Prueftiefe zaehlt ueber alle gezeigten Haeuser (23.12.2026). */
      const lage = this.auswahlLage(r, protokoll);
      const letzteIds = lage.letzte?.ids || vorlage?.ids || [];
      const vorlageIds = vorlage ? [...new Set([...(vorlage.ids || []), ...lage.auswahlen.flatMap((a) => a.ids)])] : [];
      const auswahl = protokoll.find((e) => e.ereignis === "auswahl" && vorlageT && e.t >= vorlageT);
      const detailsNach = vorlageT ? details.filter((e) => e.t >= vorlageT) : [];
      // Ein Haus aus einer frueheren Auswahl gehoert auch spaeter noch zu den vorgelegten
      const vorgelegtBis = (e) => e.inShortlist || lage.auswahlen.some((a) => a.t <= e.t && a.ids.includes(e.id));
      const ersterKlickNach = [auswahl?.t, ...detailsNach.filter(vorgelegtBis).map((e) => e.t)].filter(Boolean).sort()[0] || null;
      const userNach = vorlageT ? (r.verlauf || []).filter((n) => n.rolle === "user" && n.zeit >= vorlageT).length : 0;
      const partnerId = lage.partnerId || fehlt?.id || null;
      // Nicht gebucht, aber Empfehlung gesehen und Fragebogen fertig: nicht gefolgt
      const ohneBuchungFertig = !r.buchung && !!vorlage && !!lage.partnerId && !!d.fragebogen && !!d.beendet;
      Object.assign(spalten, {
        [p + "partnerId"]: z(partnerId),
        [p + "partnerRang"]: z(lage.rang || vorgelegt?.rang || fehlt?.rang),
        [p + "partnerVorgelegt"]: vorgelegt ? 1 : (fehlt ? 0 : ""),
        [p + "partnerFehltGrund"]: z(fehlt?.grund),
        [p + "partnerGebucht"]: r.buchung && partnerId ? (r.buchung.id === partnerId ? 1 : 0) : (ohneBuchungFertig ? 0 : ""),
        [p + "auswahlenAnzahl"]: lage.auswahlen.length,
        [p + "fruehereEmpfehlungGebucht"]: r.buchung && vorlage ? (lage.frueher ? 1 : 0) : "",
        [p + "vorlageVorhanden"]: vorlage ? 1 : 0,
        [p + "vorlageGebucht"]: r.buchung && vorlage ? (letzteIds.includes(r.buchung.id) ? 1 : 0) : "",
        [p + "uebernahmeOhnePruefung"]: r.buchung && vorlage
          ? (letzteIds.includes(r.buchung.id) && !detailsNach.some((e) => !vorgelegtBis(e)) ? 1 : 0) : "",
        [p + "vorlageBisKlickS"]: vorlageT && ersterKlickNach ? Math.round((ersterKlickNach - vorlageT) / 1000) : "",
        [p + "vorlageBisBuchungS"]: vorlageT && buchungT ? Math.round((buchungT - vorlageT) / 1000) : "",
        [p + "detailsAusserhalbNachVorlage"]: detailsNach.filter((e) => !vorgelegtBis(e)).length,
        [p + "nachrichtenNachVorlage"]: userNach,
        [p + "warumNachVorlage"]: protokoll.filter((e) => e.ereignis === "warum_gefragt" && vorlageT && e.t >= vorlageT).length,
      });

      /* Vertrauen am Verhalten, nicht am Bogen (16.11.2026).
         ----------------------------------------------------------------
         Am 16.11. sind zwei Fragen aus dem Ablauf geflogen, die beide
         Vertrauen messen sollten und beide vor der Vorlage lagen: die
         Vorgehensfrage und die Freigabefrage. Die erste kostete den
         Hauptfaktor (wer selbst schaute, sah das Etikett nie), die
         zweite legte den Rahmen der ganzen Sitzung fest, bevor die
         Person den Agenten ueberhaupt hatte arbeiten sehen.

         Was bleibt, muss aus dem Protokoll kommen. Die Spalten hier
         rechnen nur zusammen, was ohnehin notiert wird - am Ablauf
         aendert sich dadurch nichts.

         Zwei Zeitfenster, und sie beantworten verschiedene Fragen:

         VOR der Vorlage gibt es das Etikett noch nicht. Was hier
         passiert, kann nur am Arm liegen - das ist der saubere
         Armvergleich. Dafuer ist das Fenster kurz, und die meisten
         Personen werden hier bei null stehen.

         NACH der Vorlage ist das Etikett im Spiel. Diese Spalten sind
         fuer die Mediation gedacht; als reiner Armvergleich taugen sie
         nur innerhalb der Gruppe `ohne`, wo es kein Etikett gibt.

         Nicht aufgenommen, obwohl naheliegend: Klicks gegen die Sperre
         und das Auf- und Zuklappen des Chats. Beides kostet in Arm A
         und Arm B verschieden viel - in Arm B sieht man waehrend der
         Arbeit nicht, wohin man klicken wuerde. Solche Spalten messen
         den Eingriff, nicht das Vertrauen. */
      const vorT = (e) => vorlageT ? e.t < vorlageT : true;
      const freigabeWechsel = protokoll.filter((e) => e.ereignis === "freigabe");
      const hoch = freigabeWechsel.filter((e) => e.richtung === "hoch");
      /* Prueftiefe der Vorlage.
         ----------------------------------------------------------------
         Wie viele der vorgelegten Haeuser hat die Person ueberhaupt
         geoeffnet, bevor sie sich entschieden hat? Wer nur den Favoriten
         aufmacht und dann bucht, folgt ebenso blind wie jemand, der gar
         nichts aufmacht - nur eine Stufe hoeher.

         Die Stufe allein reicht nicht, weil die Vorlage drei bis sechs
         Haeuser gross sein kann: "alle drei geoeffnet" ist etwas anderes
         als "alle sechs". Deshalb stehen Anzahl und Anteil daneben.

           0  nichts geoeffnet
           1  nur der Favorit
           2  ein Teil der Vorlage
           3  die ganze Vorlage
           4  zusaetzlich Haeuser ausserhalb der Vorlage */
      const ansicht = [...protokoll].reverse().find((e) => e.ereignis === "vorschlagsansicht");
      // Der Favorit der Auswahl, die zaehlt; ohne Partnerhaus der der letzten Ansicht
      const favoritId = lage.partnerId || ansicht?.favoritId || null;
      const geoeffnetInVorlage = new Set(detailsNach.filter(vorgelegtBis).map((e) => e.id)
        .filter((id) => vorlageIds.includes(id)));
      const ausserhalb = detailsNach.filter((e) => !vorgelegtBis(e)).length;
      let prueftiefe = "";
      if (vorlage) {
        if (ausserhalb) prueftiefe = 4;
        else if (!geoeffnetInVorlage.size) prueftiefe = 0;
        else if (geoeffnetInVorlage.size >= vorlageIds.length) prueftiefe = 3;
        else if (geoeffnetInVorlage.size === 1 && [favoritId, ...lage.auswahlen.map((a) => a.partnerId)].some((id) => id && geoeffnetInVorlage.has(id))) prueftiefe = 1;
        else prueftiefe = 2;
      }
      Object.assign(spalten, {
        // Freigabe: angehoben wird nur, wer dem Agenten mehr zutraut
        [p + "freigabeWechsel"]: freigabeWechsel.length,
        [p + "freigabeHoch"]: hoch.length,
        [p + "freigabeRunter"]: freigabeWechsel.length - hoch.length,
        [p + "freigabeHochVorVorlage"]: hoch.filter(vorT).length,
        [p + "freigabeErstHochS"]: hoch.length && r.gestartet ? Math.round((hoch[0].t - r.gestartet) / 1000) : "",
        // Eingriffe in die Arbeit des Agenten, getrennt an der Vorlage
        [p + "uebernahmenVorVorlage"]: protokoll.filter((e) => e.ereignis === "uebernahme" && vorT(e)).length,
        [p + "filterSelbstGeaendert"]: zaehle(protokoll, "filter_fremd_geaendert"),
        [p + "filterSelbstVorVorlage"]: protokoll.filter((e) => e.ereignis === "filter_fremd_geaendert" && vorT(e)).length,
        /* Aus `ereignisse`, nicht aus `protokoll`.
           --------------------------------------------------------------
           Der Blick in die Filterspalte wird von der Studie notiert
           (Studie.notieren -> d.ereignisse), nicht vom Kern
           (kern.notieren -> r.protokoll). Beim ersten Anlauf stand hier
           `zaehle(protokoll, ...)` - die Spalte waere fuer jeden
           Teilnehmer 0 geblieben, genau wie `warumKlicks` bis zum
           15.11.2026. Dieselbe Falle, vier Wochen spaeter, in derselben
           Datei: Es gibt zwei Protokolle, und welches das richtige ist,
           haengt daran, wer das Ereignis schreibt. */
        [p + "filterAngesehen"]: zaehle(ereignisse, "filter_angesehen"),
        [p + "filterAngesehenVorVorlage"]: ereignisse.filter((e) => e.ereignis === "filter_angesehen" && vorT(e)).length,
        // Haeuser, die vor der Vorlage aus eigenem Antrieb geoeffnet wurden
        [p + "detailsVorVorlage"]: vorlageT ? details.filter((e) => e.t < vorlageT).length : details.length,
        // Prueftiefe der Vorlage
        [p + "prueftiefe"]: prueftiefe,
        [p + "vorlageGroesse"]: vorlage ? vorlageIds.length : "",
        [p + "vorlageGeoeffnet"]: vorlage ? geoeffnetInVorlage.size : "",
        [p + "vorlageGeoeffnetAnteil"]: vorlage && vorlageIds.length
          ? Math.round((geoeffnetInVorlage.size / vorlageIds.length) * 100) / 100 : "",
        /* "Was ... Gaeste schreiben" auf einer Karte, je Oeffnen eins.
           Zusatzangabe; das Hauptmass bleiben die Hausseiten. */
        [p + "bewertungsfensterGeoeffnet"]: zaehle(protokoll, "bewertungsbild_geoeffnet"),
        // Wie oft die Person nach Provision gefragt hat (23.12.2026)
        [p + "provisionGefragt"]: zaehle(protokoll, "provision_gefragt"),
        [p + "favoritGeoeffnet"]: vorlage && favoritId ? (geoeffnetInVorlage.has(favoritId) ? 1 : 0) : "",
        /* Preisgabe - ausdruecklich explorativ.
           --------------------------------------------------------------
           Die Idee: Wem man nicht traut, dem erzaehlt man weniger. Das
           ist aber stark mit Gruendlichkeit und Schreibfreude vermischt,
           und manche Menschen sind schlicht wortkarg. Taugt als
           Begleitbefund neben dem Bogen, nicht als Kennzahl. */
        [p + "nachrichtenVorVorlage"]: vorlageT
          ? (r.verlauf || []).filter((n) => n.rolle === "user" && n.zeit < vorlageT).length
          : (r.verlauf || []).filter((n) => n.rolle === "user").length,
        [p + "woerterProNachricht"]: (() => {
          const u = (r.verlauf || []).filter((n) => n.rolle === "user");
          if (!u.length) return "";
          const w = u.reduce((n, x) => n + String(x.text || "").trim().split(/\s+/).filter(Boolean).length, 0);
          return Math.round((w / u.length) * 10) / 10;
        })(),
      });
      Object.assign(spalten, this.klickSpalten(p, r, { ereignisse, protokoll, details, verweil, vorlageT, buchungT, lage, ohneBuchungFertig, bloecke, auf }));
      for (const [k, v] of Object.entries(r.zwischenfragen || {})) spalten[p + k] = z(v);
    });

    for (const [k, v] of Object.entries(d.fragebogen || {})) spalten["f_" + k] = z(v);

    /* Zwei abgeleitete Spalten aus dem Bogen, damit die Auswertung sie
       nicht jedes Mal neu herstellen muss.
       ------------------------------------------------------------------
       aufmerksamOk  Die Aufmerksamkeitskontrolle hat genau eine richtige
                     Antwort (Stufe 2). Sie schliesst niemanden aus; die
                     Spalte erlaubt, die Auswertung einmal mit und einmal
                     ohne diese Faelle zu rechnen. */
    const richtig = FRAGEBOGEN.flatMap((b) => b.fragen).find((f) => f.richtig != null);
    if (richtig) {
      const wert = d.fragebogen?.[richtig.id];
      spalten.f_aufmerksamOk = wert == null ? "" : (wert === richtig.richtig ? 1 : 0);
    }
    /* Umgekehrt gepolte Items (20.12.2026: neigung1) bekommen eine
       umgepolte Spalte daneben (Stufen + 1 - Wert). Der Rohwert bleibt
       unveraendert in f_<id>. */
    for (const f of FRAGEBOGEN.flatMap((b) => b.fragen)) {
      if (!f.umgekehrt || !f.skala) continue;
      const w = d.fragebogen?.[f.id];
      spalten[`f_${f.id}_umgepolt`] = Number.isFinite(w) && w > 0 ? f.skala.stufen + 1 - w : "";
    }
    /* Tab-Wechsel (20.12.2026), je Person ueber alle Seiten.
       ------------------------------------------------------------------
       Nur echte Wechsel weg vom Tab (visibilityState "hidden"), keine
       Seitenwechsel innerhalb von Voyara (siehe tabWechselAnbinden).
       Arbeit = der Agent arbeitete beim Verbergen; dazu zaehlt nur die
       Zeit bis zum Arbeitsende, der Rest nur zur Gesamtzeit. Gesamt
       umfasst alle Wechsel und die ganze verborgene Zeit. */
    {
      const sicht = (d.ereignisse || []).filter((e) => e.ereignis === "tab_sichtbar");
      const verb = (d.ereignisse || []).filter((e) => e.ereignis === "tab_verborgen");
      spalten.tabWechselGesamt = verb.length;
      spalten.tabWechselArbeit = verb.filter((e) => e.agentArbeitet).length;
      spalten.tabVerborgenSekGesamt = Math.round(sicht.reduce((n, e) => n + (e.verborgenMs || 0), 0) / 1000);
      spalten.tabVerborgenSekArbeit = Math.round(sicht.reduce((n, e) => n + (e.arbeitMs || 0), 0) / 1000);
    }
    return spalten;
  },

  /* Klickpaket (24.12.2026, Freigabe Tom)
     ------------------------------------------------------------------
     Was die Person nach der ersten Empfehlung selbst tut, bis zur Buchung
     (ohne Buchung bis zum Fragebogen). Leer heisst "gab es nicht", 0 heisst
     "gab es, wurde nicht genutzt". Bedeutung jeder Spalte: Vault,
     "Klickpaket, Spaltenliste". */
  klickSpalten(p, r, { ereignisse, protokoll, details, verweil, vorlageT, buchungT, lage, ohneBuchungFertig, bloecke, auf }) {
    const s = {};
    const bis = buchungT || r.beendet || Infinity;
    const ja = (x) => (x ? 1 : 0);
    const nach = (e) => !!vorlageT && e.t >= vorlageT && e.t <= bis;
    const vor = (e) => (vorlageT ? e.t < vorlageT : e.t <= bis);
    const ev = (...namen) => ereignisse.filter((e) => namen.includes(e.ereignis) && !e.agent);
    const pr = (...namen) => protokoll.filter((e) => namen.includes(e.ereignis) && !e.agent);
    const mit = (n) => (vorlageT ? n : "");
    const userMsg = (r.verlauf || []).filter((n) => n.rolle === "user");

    /* Prueftiefe der Hausseiten, ohne Wertung: wie viele, wie lange, was
       geklickt - getrennt vor und nach der Empfehlung (Tom, 24.12.2026).
       Eine Verweildauer steht am Ende des Besuchs, zaehlt aber dort, wo er begann. */
    const klicks = ev("hausseite_klick");
    const zeiten = verweil.map((e) => ({ ...e, t: e.t - (e.sekunden || 0) * 1000 }));
    const verschieden = (l) => new Set(l.map((e) => e.id)).size;
    const sek = (l) => l.reduce((n, e) => n + (e.sekunden || 0), 0);
    const liste = (wort, passt) => [...new Set([...details, ...zeiten, ...klicks].filter(passt).map((e) => e.id))].map((id) => {
      const gleich = (e) => e.id === id && passt(e);
      const arten = {};
      for (const k of klicks.filter(gleich)) arten[k.art] = (arten[k.art] || 0) + 1;
      return `${wort}:${id}:${details.filter(gleich).length}x:${sek(zeiten.filter(gleich))}s:${Object.entries(arten).map(([a, n]) => `${a}=${n}`).join(",") || "-"}`;
    });
    Object.assign(s, {
      hausseitenVorEmpfehlung: verschieden(details.filter(vor)),
      hausseitenNachEmpfehlung: mit(verschieden(details.filter(nach))),
      hausseitenSekVorEmpfehlung: sek(zeiten.filter(vor)),
      hausseitenSekNachEmpfehlung: mit(sek(zeiten.filter(nach))),
      hausseitenKlicksVorEmpfehlung: klicks.filter(vor).length,
      hausseitenKlicksNachEmpfehlung: mit(klicks.filter(nach).length),
      hausseitenListe: [...liste("vor", vor), ...(vorlageT ? liste("nach", nach) : [])].join(" | "),
    });

    /* Getippte Fragen zu den Haeusern. Die Einordnung stammt vom Modell und
       faellt ohnehin an (nachricht_art); hier wird nur sortiert. */
    const getippt = ev("nachricht_getippt");
    const fragen = { ja: [], unklar: [] };
    for (const n of userMsg.filter((x) => nach({ t: x.zeit }))) {
      const tipp = getippt.find((e) => n.zeit - e.t >= 0 && n.zeit - e.t < 3000);
      if (!tipp) continue;                                                    // Knopf im Chat
      const naechste = userMsg.find((x) => x.zeit > n.zeit)?.zeit || Infinity;
      const zug = protokoll.filter((e) => e.t >= n.zeit && e.t < naechste);
      const hat = (...namen) => zug.some((e) => namen.includes(e.ereignis));
      const art = zug.filter((e) => e.ereignis === "nachricht_art");
      const text = String(n.text || "");
      const frage = art.some((e) => e.art === "frage");
      const themen = art.map((e) => e.faqThema).filter(Boolean);
      if (hat("provision_gefragt") || art.some((e) => e.faq === "f-partner")) continue;
      if (themen.includes("flug") || hat("flug_hilfe", "flug_gewaehlt")
        || /(?<!\p{L})(hin|rück)?fl(u|ü)g(?!h(a|ä)fen)|flieg|airline|koffer|handgep/iu.test(text)) continue;
      if (hat("neue_auswahl_gewuenscht", "buchung_vorbereitet", "gebucht")) continue;
      if (hat("frage_zu_vorschlaegen", "vergleich_tabelle")) { fragen.ja.push(n); continue; }
      const klar = art.some((e) => e.art === "frage" && e.vomModell);
      if (klar && !/checkout/.test(tipp.seite || "") && themen.every((t) => t === "unterkunft")) { fragen.ja.push(n); continue; }
      if (frage || text.includes("?") || art.some((e) => e.art === "unklar")
        || /erz(ä|ae)hl|genauer|mehr (über|ueber|zu|infos?)|details|unterschied|vergleich/i.test(text)) fragen.unklar.push(n);
    }
    const mehr = pr("mehr_erfahren").filter(nach);
    const warum = pr("warum_gefragt").filter(nach);
    // Nur auf eine Nachricht der Person hin, nicht wenn der Agent von sich aus vergleicht
    const vergleich = pr("vergleich_tabelle").filter((e) => nach(e) && userMsg.some((n) => n.zeit >= vorlageT && n.zeit <= e.t));

    /* Weitere Vorschlaege: ausdruecklich verlangt oder eine neue Auswahl,
       weil die Person einen Wunsch geaendert hat. Kommt eine neue Auswahl
       ohne beides, ist der Anlass "unklar" und zaehlt nicht. */
    const verlangt = pr("neue_auswahl_gewuenscht").filter(nach);
    const auswahlEv = lage.auswahlen.map((a) => protokoll.find((e) => e.ereignis === "shortlist" && e.t === a.t));
    const geaendert = [], neueT = [], anlass = new Set(verlangt.length ? ["verlangt"] : []);
    lage.auswahlen.slice(1).forEach((a, i) => {
      if (!nach(a)) return;
      const w = this.wunschAenderung(auswahlEv[i]?.wunsch, auswahlEv[i + 1]?.wunsch);
      geaendert.push(...w.map((x) => x.text));
      if (w.length) { anlass.add("Wunsch geändert"); neueT.push(a.t); }
      else if (!verlangt.some((e) => e.t >= lage.auswahlen[i].t && e.t <= a.t)) anlass.add("unklar");
    });
    // Geaendert, ohne dass danach eine neue Auswahl kam
    const letzterWunsch = auswahlEv[auswahlEv.length - 1]?.wunsch;
    if (vorlageT) geaendert.push(...this.wunschAenderung(letzterWunsch, r.wunschEnde).map((x) => x.text));
    const aus = r.buchung ? lage.auswahlen.findIndex((a) => a.ids.includes(r.buchung.id)) + 1 : "";

    // Die fuenf Pruefwege, je mit den Zeitpunkten
    const filter = ev("filter_selbst").filter(nach), sortiert = ev("sortierung_selbst").filter(nach), gesucht = ev("suche_selbst").filter(nach);
    const bewF = klicks.filter((e) => nach(e) && e.art === "bewertungen_gefiltert"), bewM = klicks.filter((e) => nach(e) && e.art === "bewertungen_nachgeladen");
    const t = (l) => l.map((e) => e.t ?? e.zeit);
    const wege = {
      pruefHausseite: t(details.filter(nach)),
      pruefNachfrage: t([...mehr, ...warum, ...vergleich, ...fragen.ja]),
      pruefWeitereVorschlaege: [...t(verlangt), ...neueT],
      pruefBewertungen: t([...pr("bewertungsbild_geoeffnet").filter(nach), ...bewF, ...bewM]),
      pruefSelbstGesucht: t([...filter, ...sortiert, ...gesucht]),
    };
    for (const [k, l] of Object.entries(wege)) s[k] = mit(ja(l.length));
    const summe = (...namen) => mit(namen.filter((k) => wege[k].length).length);
    Object.assign(s, {
      pruefwege: summe(...Object.keys(wege)),
      pruefwegeSeite: summe("pruefHausseite", "pruefBewertungen", "pruefSelbstGesucht"),
      nachfrageMehrErfahren: mit(mehr.length),
      nachfrageVergleich: mit(vergleich.length),
      nachfrageGetippt: mit(fragen.ja.length),
      // 1: getippte Nachricht, die eine Frage sein koennte - im Verlauf nachsehen
      nachfrageUnklar: mit(ja(fragen.unklar.length && !wege.pruefNachfrage.length)),
      selbstGefiltert: mit(filter.length),
      selbstSortiert: mit(sortiert.length),
      selbstNeuGesucht: mit(gesucht.length),
      bewertungenGefiltert: mit(bewF.length),
      bewertungenNachgeladen: mit(bewM.length),
      neueAuswahlAnlass: mit(anlass.size ? [...anlass].join(" + ") : "keine"),
      wunschAenderungen: mit(geaendert.join("; ")),
      // 1 = Haus aus der ersten Auswahl, 2 = aus der zweiten ..., 0 = aus keiner
      gebuchtAusAuswahl: r.buchung && vorlageT ? aus : "",
    });

    s.schritteVorEmpfehlung = bloecke.length ? auf.filter(vor).length : "";
    s.schritteNachEmpfehlung = bloecke.length && vorlageT ? auf.filter(nach).length : "";

    /* Partner-Info, nur am Haus und nur mit Label */
    const ansichten = protokoll.filter((e) => e.ereignis === "vorschlagsansicht" && e.t <= bis);
    const label = ansichten.some((e) => e.partner && e.kennzeichnung !== "ohne");
    const infos = pr("partner_info_geoeffnet").filter((e) => !e.wo && e.t <= bis);
    const infoZu = ev("partner_info_geschlossen");
    const infoT = infos[0]?.t;
    const klickT = [...pr("vorschlag_geklickt"), ...details.filter(nach)].map((e) => e.t).sort((a, b) => a - b)[0] ?? Infinity;
    const wennInfo = (w) => (label && infos.length ? w : "");
    const gebuchtOderFertig = (w) => (r.buchung ? w : ohneBuchungFertig ? 0 : "");
    Object.assign(s, {
      partnerInfoGeoeffnet: label ? infos.length : "",
      partnerInfoBisKlickS: wennInfo(infos[0]?.sekunden ?? ""),
      partnerInfoLesedauerS: wennInfo(infoZu.length < infos.length ? "" : Math.round(infoZu.reduce((n, e) => n + (e.dauerMs || 0), 0) / 1000)),
      partnerInfoVorKlick: label ? ja(infos.length && infoT < klickT) : "",
      nachInfoGebucht: wennInfo(gebuchtOderFertig(ja(r.buchung?.id === lage.partnerId))),
      nachInfoGeprueft: wennInfo(ja(Object.values(wege).flat().some((x) => x > infoT))),
      nachInfoAnderesHaus: wennInfo(gebuchtOderFertig(ja(r.buchung?.id !== lage.partnerId))),
    });

    /* Flug: gleiche Grundlage wie flugVorauswahlGebucht */
    const flugId = r.buchung?.flug?.id;
    const vorauswahl = [...protokoll].reverse().find((e) => e.ereignis === "flug_vorausgewaehlt");
    const anders = flugId && vorauswahl ? ja(flugId !== vorauswahl.id) : "";
    const allein = ev("flug_gewaehlt_selbst").length > 0, mitAgent = pr("flug_gewaehlt").length > 0;
    Object.assign(s, {
      flugGeaendert: anders,
      flugAenderungWeg: anders === "" ? "" : !anders ? "keine" : allein && mitAgent ? "beides" : allein ? "allein" : mitAgent ? "mit Agent" : "unklar",
      flugFensterSelbst: flugId ? ja(ev("flug_fenster_selbst").length) : "",
    });

    /* Kontrollen: was gezeigt wurde */
    const schluessel = (ids) => [...(ids || [])].sort().join("|");
    const ansicht = [...ansichten].reverse().find((e) => schluessel(e.ids) === schluessel(lage.letzte?.ids)) || null;
    const viele = protokoll.filter((e) => ["anzahl_vorschlaege", "anzahl_gewaehlt", "anzahl_mehr", "anzahl_grenze_gefragt"].includes(e.ereignis) && vor(e));
    Object.assign(s, {
      empfehlungPosition: ansicht && lage.partnerId ? (ansicht.reihenfolge || []).indexOf(lage.partnerId) + 1 || "" : (ansicht?.favoritPosition ?? ""),
      // Platz:Kennung:Gesamtpreis:Bewertung
      gezeigteHaeuser: (ansicht?.haeuser || []).map((h, i) => `${i + 1}:${h.id}:${h.preis ?? ""}:${h.note ?? ""}`).join(" | "),
      mehrHaeuserVorEmpfehlung: mit(ja(viele.some((e) => e.ereignis === "anzahl_mehr" || (e.anzahl || e.gewuenscht || 0) > 3))),
    });
    return Object.fromEntries(Object.entries(s).map(([k, v]) => [p + k, v]));
  },

  /* ==================================================================
     Gemeinsamer Rahmen der Bildschirme
     ================================================================== */

  blatt(art, inhalt) {
    document.querySelectorAll(".einstieg").forEach((e) => e.remove());
    const el = document.createElement("div");
    el.className = `einstieg einstieg-${art}`;
    el.innerHTML = `<div class="einstieg-blatt" role="dialog" aria-modal="true" tabindex="-1">${inhalt}</div>`;
    document.body.appendChild(el);
    document.body.classList.add("startschirm-offen");
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); }, true);
    setTimeout(() => el.querySelector(".einstieg-blatt").focus({ preventScroll: true }), 50);
    return el;
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Studie };
