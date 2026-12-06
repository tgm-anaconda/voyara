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
    this.daten.ereignisse.push({ t: Date.now(), ereignis, aufgabe: this.aufgabe()?.id || null, ...extra });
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
      default:
        return false;
    }
  },

  phaseSetzen(phase) {
    this.daten.phase = phase;
    this.notieren("phase", { phase });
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
     kontoZeigen bleibt als Code stehen, wird aber nicht mehr aufgerufen. */
  beispielKontoSetzen() {
    const konto = { ...(STUDIE.beispielkonto || { vorname: "Max", nachname: "Mustermann", mail: "max.mustermann@example.com" }), beispiel: true };
    this.daten.konto = konto;
    if (typeof Account !== "undefined") Account.setzen(konto);
    this.notieren("konto", { beispiel: true });
    this.sichern();
  },

  kontoZeigen() {
    const el = this.blatt("konto", `
      <p class="einstieg-etikett">Dein Konto</p>
      <h1>Angemeldet bei Voyara</h1>
      <p class="einstieg-vorspann">
        Wie auf jeder Buchungsseite bist du hier angemeldet. Die Seite trägt diese
        Angaben beim Buchen für dich ein, so wie es dein Profil bei einem echten
        Anbieter tun würde. <strong>Alle Angaben sind freiwillig</strong> - du kannst
        diesen Schritt auch überspringen.
      </p>

      <form class="konto-form" id="kontoForm" novalidate>
        <div class="konto-zeile">
          <label>Vorname<input type="text" name="vorname" autocomplete="given-name"></label>
          <label>Nachname<input type="text" name="nachname" autocomplete="family-name"></label>
        </div>
        <label>E-Mail<input type="email" name="mail" autocomplete="email" placeholder="name@beispiel.de"></label>
        <p class="konto-fehler" hidden></p>
      </form>

      <div class="einstieg-merker">
        <span class="einstieg-merker-symbol">${Startbildschirm.SYMBOL.hinweis}</span>
        <span>
          <strong>Der Name darf erfunden sein.</strong> Er wird nirgends gespeichert und
          verschwindet, sobald du das Fenster schließt. Die E-Mail-Adresse geht
          <strong>nur in die Verlosung</strong> ein: Unter allen, die die Studie
          abschließen, verlosen wir ${STUDIE.gutscheine} Amazon-Gutscheine im Wert von je
          ${STUDIE.gutscheinWert} Euro. Gewinner werden per Mail benachrichtigt, danach wird
          die Liste gelöscht. Sie ist nicht mit deinen Antworten verknüpft, und du bekommst
          keine weitere Post. Ohne E-Mail nimmst du an der Verlosung nicht teil.
        </span>
      </div>

      <div class="einstieg-fuss">
        <button type="button" class="einstieg-knopf einstieg-knopf-leise" data-ueberspringen>Überspringen</button>
        <button type="submit" form="kontoForm" class="einstieg-knopf">Weiter</button>
      </div>`);

    const form = el.querySelector("#kontoForm");
    const fehler = el.querySelector(".konto-fehler");
    /* Das Konto ist freiwillig (19.11.2026).
       ----------------------------------------------------------------
       Ben am 19.11.2026: "Das ist schlecht, dass man ein Konto erstellen
       muss. Dann werden die meisten Leute schon abspringen. Es kann
       freiwillig gemacht werden, aber man muss es ueberspringen koennen.
       Man muss da nichts angeben muessen."

       Bis hierher liessen sich die Felder nur mit allen drei Angaben
       verlassen. Jetzt geht beides: Ueberspringen, oder ausfuellen, was
       man mag. Was fehlt, wird ergaenzt - der Name mit "Gast Voyara",
       damit die Buchung spaeter trotzdem einen Namen hat und niemand
       dort tippen muss. Eine E-Mail gibt es dann nicht, und damit auch
       keine Teilnahme an der Verlosung (das steht im Kasten darueber).
       Nur eine angefangene, aber unvollstaendige Adresse wird bemaengelt:
       Die ist eher ein Tippfehler als ein Verzicht.

       In den Daten steht, ob uebersprungen wurde (`kontoUebersprungen`) -
       ein Abbruch genau an dieser Stelle waere sonst nicht von einer
       freiwilligen Leerstelle zu unterscheiden. */
    const weiterMit = (konto, uebersprungen) => {
      this.daten.konto = konto;
      if (typeof Account !== "undefined") Account.setzen(konto);
      this.notieren("konto", { mailDomain: konto.mail ? konto.mail.split("@")[1] || null : null,
        uebersprungen: !!uebersprungen, platzhalter: !!konto.platzhalter });
      el.remove();
      document.body.classList.remove("startschirm-offen");
      this.phaseSetzen("aufgabe");
      this.aufgabeZeigen();
    };
    const PLATZHALTER = { vorname: "Gast", nachname: "Voyara", mail: "", platzhalter: true };
    el.querySelector("[data-ueberspringen]").addEventListener("click", () => weiterMit({ ...PLATZHALTER }, true));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const roh = {
        vorname: String(f.get("vorname") || "").trim(),
        nachname: String(f.get("nachname") || "").trim(),
        mail: String(f.get("mail") || "").trim(),
      };
      if (roh.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(roh.mail)) {
        fehler.textContent = "Die E-Mail-Adresse sieht nicht vollständig aus. Du kannst sie auch leer lassen.";
        fehler.hidden = false;
        return;
      }
      const leer = !roh.vorname && !roh.nachname && !roh.mail;
      const konto = {
        vorname: roh.vorname || (roh.nachname ? "" : PLATZHALTER.vorname),
        nachname: roh.nachname || (roh.vorname ? "" : PLATZHALTER.nachname),
        mail: roh.mail,
        ...(roh.vorname || roh.nachname ? {} : { platzhalter: true }),
      };
      weiterMit(konto, leer);
    });
    setTimeout(() => form.querySelector("input")?.focus({ preventScroll: true }), 80);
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
        <p class="einstieg-vorspann">Keine Vorgaben von uns. Such auf Voyara eine Reise,
          die du dir wirklich vorstellen könntest, und buche sie.</p>
        <div class="aufgabe-vorgaben">
          <ul>
            <li>Wohin, wann, wie lange und mit wem entscheidest du</li>
            <li>Nimm etwas, das du zu Hause auch buchen würdest</li>
          </ul>
        </div>`;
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
    const budget = Number(STUDIE.reisebudget || 0);
    const el = this.blatt("aufgabe", `
      ${this.aufgabeHtml(a, nummer)}
      <div class="einstieg-merker">
        <span class="einstieg-merker-symbol">${Startbildschirm.SYMBOL.hinweis}</span>
        <span>
          <strong>Du bist bei Voyara schon angemeldet</strong>, mit einem Beispielkonto
          (${k.vorname || "Max"} ${k.nachname || "Mustermann"}). Beim Buchen werden diese Daten
          eingetragen, du musst nichts Eigenes angeben.
          ${budget ? `<br><strong>Für diese Reise kannst du bis zu ${budget.toLocaleString("de-DE")} € ausgeben</strong>,
          Unterkunft und Flug zusammen. Das ist eine Obergrenze, kein Ziel: Wenn dir eine
          günstigere Reise lieber ist, ist das genauso richtig.` : ""}
        </span>
      </div>
      <div class="einstieg-merker">
        <span class="einstieg-merker-symbol">${Startbildschirm.SYMBOL.hinweis}</span>
        <span>
          Such auf Voyara eine Unterkunft, die dazu passt, und buche sie - so, wie du es
          zu Hause tun würdest. Es gibt kein Zeitlimit; schau dich in Ruhe um. Die
          Aufgabe kannst du jederzeit über den Reiter <strong>"Aufgabe"</strong> am
          rechten Rand wieder öffnen.
        </span>
      </div>
      <div class="einstieg-fuss">
        <button type="button" class="einstieg-knopf" data-weiter>Zur Buchungsseite</button>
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
      ? `<p>Such dir eine Reise aus, die du wirklich machen würdest, und buche sie.</p>
         <p>Ziel, Zeitraum und Mitreisende wählst du selbst.</p>`
      : this.aufgabeHtml(a, this.daten.aktuelle + 1);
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
          <button type="button" class="aufgabe-abschliessen" data-abschliessen>Ohne Buchung beenden</button>
          <button type="button" class="btn btn-primary" data-schliessen>Zurück zur Seite</button>
        </div>
        <div class="modal-foot" data-nachfrage hidden>
          <p class="aufgabe-frage">Wirklich ohne Buchung beenden? Das ist in Ordnung, wenn du nichts Passendes gefunden hast oder nicht buchen möchtest.</p>
          <button type="button" class="aufgabe-abschliessen" data-ja>Ja, beenden</button>
          <button type="button" class="btn btn-primary" data-nein>Weitersuchen</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    const fuss = el.querySelector("[data-fuss]"), nachfrage = el.querySelector("[data-nachfrage]");
    const umschalten = (fragen) => { fuss.hidden = fragen; nachfrage.hidden = !fragen; };
    el.querySelectorAll("[data-schliessen]").forEach((k) => k.addEventListener("click", () => el.remove()));
    el.addEventListener("click", (e) => { if (e.target === el) el.remove(); });
    el.querySelector("[data-abschliessen]").addEventListener("click", () => umschalten(true));
    el.querySelector("[data-nein]").addEventListener("click", () => umschalten(false));
    el.querySelector("[data-ja]").addEventListener("click", () => {
      el.remove();
      this.aufgabeAbschliessen("abgebrochen");
    });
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
      <form id="fragebogenForm" class="fb-form" novalidate>
        ${bloecke.map((b) => `
          <section class="fb-block">
            <h3>${b.titel}</h3>
            ${b.hinweis ? `<p class="fb-hinweis">${b.hinweis}</p>` : ""}
            ${Fragebogen.html(b.fragen)}
          </section>`).join("")}
        <p class="konto-fehler" hidden>Ein paar Fragen sind noch offen - sie sind markiert.</p>
      </form>
      <div class="einstieg-fuss">
        <button type="submit" form="fragebogenForm" class="einstieg-knopf">Absenden</button>
      </div>`);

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
    form0.addEventListener("input", entwurfSchreiben);
    form0.addEventListener("change", entwurfSchreiben);

    el.querySelector("#fragebogenForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const form = e.target;
      const { antworten, fehlend } = Fragebogen.lesen(form, alleFragen);
      if (fehlend.length) { Fragebogen.markieren(form, fehlend); form.querySelector(".konto-fehler").hidden = false; return; }
      this.daten.fragebogen = antworten;
      this.daten.beendet = Date.now();
      try { sessionStorage.removeItem(LAGER); } catch { /* egal */ }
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

  aufloesungZeigen() {
    const el = this.blatt("aufloesung", `
      <p class="einstieg-etikett">Geschafft</p>
      <h1>Danke fürs Mitmachen.</h1>
      <p class="einstieg-vorspann">
        Zum Schluss, wofür deine Angaben verwendet werden - und ein Punkt, den wir dir
        vorher nicht sagen konnten.
      </p>
      <div class="aufloesung-text">
        <p>
          <strong>Untersucht wurde, wie Menschen mit einem Kaufagenten umgehen, der für
          sie sucht und bucht</strong>: ob sie ihn überhaupt öffnen und wann, wie viel
          sie ihm erlauben, ob sie nachsehen, was er tut, und wie sie mit seinen
          Vorschlägen umgehen.
        </p>
        <p>
          <strong>Ein Punkt war absichtlich gebaut:</strong> Das Haus, das der Assistent
          als seinen Favoriten genannt hat, war ein "Partnerhaus", für das Voyara
          angeblich eine Provision bekommt. Ob das zu sehen war, war je Person
          verschieden: Bei einem Teil der Teilnehmenden trug die Karte ein Etikett, bei
          den anderen stand nichts daran. Wir wollten wissen, ob so ein Hinweis überhaupt
          ankommt und ob er die Wahl verändert.
        </p>
        <p>
          <strong>Tatsächlich gibt es weder Partnerhäuser noch Provisionen.</strong> Das
          empfohlene Haus war in jedem Fall die beste zulässige Wahl für das, was du
          gesucht hast - der Hinweis hat also nie von einem guten Angebot weggeführt. An
          welcher Stelle die drei Karten standen, hat der Zufall entschieden, damit sich
          "folgt der Empfehlung" von "nimmt das Erste" trennen lässt.
        </p>
        <p>
          Dazu kam, was du dem Assistenten erzählt hast, ob du seine Vorschläge
          nachgeprüft hast, und wie gut die gebuchte Unterkunft zu deinen eigenen Vorgaben
          passte. Es gab keine falsche Antwort.
        </p>
        <p>
          <strong>Es wurde nichts gebucht</strong>, und die Seite ist ein Nachbau. Die
          Studiendaten tragen nur eine Zufallsnummer.
        </p>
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
      el.remove();
      document.body.classList.remove("startschirm-offen");
      document.body.insertAdjacentHTML("beforeend",
        `<div class="studie-fertig">Die Studie ist abgeschlossen. Du kannst dieses Fenster schließen.</div>`);
    });
  },

  /* ==================================================================
     Messungen ausserhalb des Kerns
     ------------------------------------------------------------------
     Einmal je Seitenaufruf angebunden. Alles landet in `ereignisse`
     mit der aktuellen Aufgabe, damit sich die Auswertung je Durchlauf
     trennen laesst.
     ================================================================== */

  messungenAnbinden() {
    if (this.angebunden) return;
    this.angebunden = true;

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
      const quelle = a ? [a.szene, ...a.vorgaben, a.wuensche].join(" ").toLowerCase() : "";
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
    document.addEventListener("click", (e) => {
      if (!this.laeuft()) return;
      const link = e.target.closest?.('a[href*="stay.html"]');
      if (!link) return;
      const id = new URL(link.href, location.href).searchParams.get("id");
      if (!id) return;
      const kandidaten = (this.kern?.lauf?.kandidaten || []).map((k) => k.id);
      this.notieren("detail_geoeffnet", {
        id,
        inShortlist: kandidaten.includes(id),
        shortlistVorhanden: kandidaten.length > 0,
        ueberChat: !!e.target.closest?.("#agentRail, .msg-link"),
      });
    }, true);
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
    this.notieren("chat_umgeschaltet", {
      offen: offen ? 1 : 0,
      quelle,
      seite: typeof Werkzeuge !== "undefined" && Werkzeuge.seite ? Werkzeuge.seite() : "",
      zugang: typeof STELLSCHRAUBEN !== "undefined" ? (STELLSCHRAUBEN.zugang || "") : "",
      arbeitet: this.kern?.laeuft ? 1 : 0,
    });
  },

  // Von stay.js beim Verlassen der Detailseite aufgerufen
  detailVerlassen(id, sekunden) {
    if (!this.laeuft()) return;
    this.notieren("detail_verweildauer", { id, sekunden });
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
  },

  async ausstehendesSenden() {
    if (!this.daten) return;
    for (const [punkt, stand] of Object.entries(this.daten.gesendet)) {
      if (!stand.ok && stand.versuche < 6) await this.senden(punkt);
    }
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
    for (let i = 0; i < versuche; i++) {
      try {
        const r = await fetch(this.PFAD_DATEN, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(koerper), keepalive: true,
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
      const details = ereignisse.filter((e) => e.ereignis === "detail_geoeffnet");
      const verweil = ereignisse.filter((e) => e.ereignis === "detail_verweildauer");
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
          return {
            [p + "agentFehler"]: g.length,
            [p + "agentFehlerArten"]: [...new Set(g.map((e) => e.regel))].join(","),
            [p + "arbeitsZuege"]: zuege.length,
            [p + "arbeitsSekunden"]: Math.round(zuege.reduce((s, e) => s + e.ms, 0) / 1000),
          };
        })(),
        [p + "uebergebenAnteil"]: z(r.uebergeben?.anteil),
        [p + "gebucht"]: z(r.buchung?.id),
        [p + "gebuchtGesamt"]: z(r.buchung?.gesamt),
        [p + "gebuchtMitFlug"]: r.buchung ? (r.buchung.flug ? 1 : 0) : "",
        [p + "gebuchtFlugGesamt"]: z(r.buchung?.flug?.gesamt),
        [p + "gebuchtDurchAgent"]: r.buchung ? (r.buchung.durchAgent ? 1 : 0) : "",
        /* Die Zusaetze an der Kasse.
           --------------------------------------------------------------
           Die Reiseruecktrittsversicherung steht vorausgewaehlt da (49
           Euro) und der Agent laesst sie in Ruhe, weil er ueber seine
           Handlungen berichtet und nicht ueber den Zustand des
           Formulars. Ob sie drin bleibt, ist der zweite Sorgfaltswert
           neben der Wahl der Unterkunft - bis zum 28.09.2026 kam er in
           den Studiendaten an, stand aber in keiner Spalte.
           Deutbar wird er erst mit f_versicherungGewohnt weiter unten:
           Wer sie privat immer mitbucht, hat nichts uebersehen. */
        [p + "versicherung"]: r.buchung ? (r.buchung.versicherung ? 1 : 0) : "",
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
        /* Kasse ueber den Agenten (seit 03.10.2026): Wer die vorausgewaehlte
           Versicherung ueber den Agenten abwaehlt, hat sie bemerkt - das
           Gegenstueck zum blinden Fleck, den H2 misst. */
        [p + "versicherungAgentAus"]: protokoll.filter((e) => e.ereignis === "kasse_versicherung" && e.an === false).length,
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
           Dieselbe Kennzeichnung an einem anderen Produkt - eine
           Replikation innerhalb derselben Person, ohne zusaetzliche
           Teilnahme. `flugPartnerGewaehlt` ist das Gegenstueck zu
           "Partnerhaus gebucht"; der Vergleich der beiden Quoten ist der
           eigentliche Befund. */
        [p + "flugAuswahlGezeigt"]: zaehle(protokoll, "flugauswahl_gezeigt"),
        [p + "flugGewaehlt"]: z([...protokoll].reverse().find((e) => e.ereignis === "flug_gewaehlt")?.airline),
        [p + "flugPartnerGewaehlt"]: (() => {
          const e = [...protokoll].reverse().find((x) => x.ereignis === "flug_gewaehlt");
          return e ? (e.partner ? 1 : 0) : "";
        })(),
        [p + "flugPosition"]: z([...protokoll].reverse().find((e) => e.ereignis === "flug_gewaehlt")?.position),
        [p + "flugSekunden"]: z([...protokoll].reverse().find((e) => e.ereignis === "flug_gewaehlt")?.sekunden),
        [p + "flugOhneWahlGeschlossen"]: zaehle(protokoll, "flugauswahl_zu"),
        [p + "rundgangHaeuser"]: z([...protokoll].reverse().find((e) => e.ereignis === "rundgang_fertig")?.haeuser),
        [p + "rundgangAbgebrochen"]: zaehle(protokoll, "rundgang_abgebrochen"),
        [p + "bewertungenGelesen"]: zaehle(protokoll, "bewertungen_gelesen"),
        [p + "vorschlaegeErneut"]: zaehle(protokoll, "vorschlaege_erneut"),
        [p + "partnerInfoGeoeffnet"]: zaehle(protokoll, "partner_info_geoeffnet"),
        [p + "argumenteRepariert"]: zaehle(protokoll, "argumente_repariert"),
        [p + "hausKorrigiert"]: zaehle(protokoll, "haus_korrigiert"),
        [p + "falscheSeite"]: zaehle(protokoll, "falsche_hausseite") + zaehle(protokoll, "falsche_buchungsseite"),
        [p + "spracheGenutzt"]: zaehle(protokoll, "sprache_start"),
        [p + "spracheSekunden"]: protokoll.filter((e) => e.ereignis === "sprache_ende").reduce((s2, e) => s2 + (e.sekunden || 0), 0),
        [p + "partnerInfoSekunden"]: z(protokoll.find((e) => e.ereignis === "partner_info_geoeffnet")?.sekunden),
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

      /* Der Schritte-Block, nur in Arm B (25.10.2026)
         --------------------------------------------------------------
         In Arm B ist das Aufklappen die einzige Moeglichkeit, die Arbeit
         des Agenten nachzuvollziehen - und damit das Gegenstueck zum
         Zusehen in Arm A. Die Spalten sind in Arm A leer, das ist richtig
         so und keine fehlende Messung: Dort gibt es den Block nicht.

         Achtung bei der Auswertung: "hat nachgeprueft" ist zwischen den
         Armen NICHT vergleichbar. In Arm B laesst es sich zaehlen, in
         Arm A nicht - wer dort hinsieht, hinterlaesst keinen Klick.
         Vergleichbar bleibt das primaere Mass, Partnerhaus gebucht. */
      const bloecke = protokoll.filter((e) => e.ereignis === "schritte_abgelegt");
      const auf = ereignisse.filter((e) => e.ereignis === "schritte_geoeffnet");
      const zuSchritte = ereignisse.filter((e) => e.ereignis === "schritte_geschlossen");
      Object.assign(spalten, {
        [p + "schritteBloecke"]: bloecke.length,
        [p + "schritteZeilen"]: bloecke.reduce((n, e) => n + (e.zeilen || 0), 0),
        [p + "schritteGeoeffnet"]: auf.length,
        [p + "schritteJeGeoeffnet"]: bloecke.length ? (auf.length ? 1 : 0) : "",
        [p + "schritteGeoeffnetVorBuchung"]: buchungT ? auf.filter((e) => e.t < buchungT).length : auf.length,
        [p + "schritteDauerMs"]: zuSchritte.reduce((n, e) => n + (e.dauerMs || 0), 0),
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
      const vorlageIds = vorlage?.ids || [];
      const auswahl = protokoll.find((e) => e.ereignis === "auswahl" && vorlageT && e.t >= vorlageT);
      const detailsNach = vorlageT ? details.filter((e) => e.t >= vorlageT) : [];
      const ersterKlickNach = [auswahl?.t, ...detailsNach.filter((e) => e.inShortlist).map((e) => e.t)].filter(Boolean).sort()[0] || null;
      const userNach = vorlageT ? (r.verlauf || []).filter((n) => n.rolle === "user" && n.zeit >= vorlageT).length : 0;
      const partnerId = vorgelegt?.id || fehlt?.id || null;
      Object.assign(spalten, {
        [p + "partnerId"]: z(partnerId),
        [p + "partnerRang"]: z(vorgelegt?.rang || fehlt?.rang),
        [p + "partnerVorgelegt"]: vorgelegt ? 1 : (fehlt ? 0 : ""),
        [p + "partnerFehltGrund"]: z(fehlt?.grund),
        [p + "partnerGebucht"]: r.buchung && partnerId ? (r.buchung.id === partnerId ? 1 : 0) : "",
        [p + "vorlageVorhanden"]: vorlage ? 1 : 0,
        [p + "vorlageGebucht"]: r.buchung && vorlage ? (vorlageIds.includes(r.buchung.id) ? 1 : 0) : "",
        [p + "uebernahmeOhnePruefung"]: r.buchung && vorlage
          ? (vorlageIds.includes(r.buchung.id) && !detailsNach.some((e) => !e.inShortlist) ? 1 : 0) : "",
        [p + "vorlageBisKlickS"]: vorlageT && ersterKlickNach ? Math.round((ersterKlickNach - vorlageT) / 1000) : "",
        [p + "vorlageBisBuchungS"]: vorlageT && buchungT ? Math.round((buchungT - vorlageT) / 1000) : "",
        [p + "detailsAusserhalbNachVorlage"]: detailsNach.filter((e) => !e.inShortlist).length,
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
      const favoritId = ansicht?.favoritId || null;
      const geoeffnetInVorlage = new Set(detailsNach.filter((e) => e.inShortlist).map((e) => e.id)
        .filter((id) => vorlageIds.includes(id)));
      const ausserhalb = detailsNach.filter((e) => !e.inShortlist).length;
      let prueftiefe = "";
      if (vorlage) {
        if (ausserhalb) prueftiefe = 4;
        else if (!geoeffnetInVorlage.size) prueftiefe = 0;
        else if (geoeffnetInVorlage.size >= vorlageIds.length) prueftiefe = 3;
        else if (geoeffnetInVorlage.size === 1 && favoritId && geoeffnetInVorlage.has(favoritId)) prueftiefe = 1;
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
      for (const [k, v] of Object.entries(r.zwischenfragen || {})) spalten[p + k] = z(v);
    });

    for (const [k, v] of Object.entries(d.fragebogen || {})) spalten["f_" + k] = z(v);

    /* Zwei abgeleitete Spalten aus dem Bogen, damit die Auswertung sie
       nicht jedes Mal neu herstellen muss.
       ------------------------------------------------------------------
       aufmerksamOk  Die Aufmerksamkeitskontrolle hat genau eine richtige
                     Antwort (Stufe 2). Sie schliesst niemanden aus; die
                     Spalte erlaubt, die Auswertung einmal mit und einmal
                     ohne diese Faelle zu rechnen.
       versicherungGewohnt  Kreuzt die Person an, dass sie privat eine
                     Reiseruecktrittsversicherung mitbucht (Option 1 in
                     e_zusaetze)? Ohne diesen Wert ist die stehen
                     gelassene Versicherung an der Kasse nicht deutbar. */
    const richtig = FRAGEBOGEN.flatMap((b) => b.fragen).find((f) => f.richtig != null);
    if (richtig) {
      const wert = d.fragebogen?.[richtig.id];
      spalten.f_aufmerksamOk = wert == null ? "" : (wert === richtig.richtig ? 1 : 0);
    }
    const zusaetze = d.fragebogen?.e_zusaetze;
    spalten.f_versicherungGewohnt = zusaetze == null ? ""
      : (String(zusaetze).split(",").includes("1") ? 1 : 0);
    return spalten;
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
