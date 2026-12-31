/* Fragebogen
   ====================================================================
   Ein Bogen am Ende, in Abschnitten. Bis zum 28.09.2026 waren es zwei
   Teile (Zwischenfragen nach jeder Aufgabe, dann der allgemeine
   Bogen). Mit nur einer Aufgabe je Person gibt es keinen Grund mehr
   dafuer: Die Fragen zur Buchung stehen jetzt als erster Abschnitt im
   Bogen, solange die Erinnerung frisch ist.

   Leitlinien der Fassung vom 28.09.2026 (Nutzerwunsch: der Entwurf war
   zu lang, teils doppelt, und offene Fragen kosten Abbrueche):

     1. Geschlossen vor offen. Genau ein freies Feld, optional, am Ende.
     2. Validierte Vorlagen, wo es welche gibt. Der Vertrauensblock ist
        an den TiA-Fragebogen von Koerber (2018) angelehnt, die Fragen
        zur bezahlten Platzierung an die PKS-SC (Boerman u.a. 2018).
     3. Keine Frage, die schon in den Daten steht. "Hast du die
        Freigabe geaendert?" ist rausgeflogen, weil das Protokoll es
        exakt weiss und die Frage nur Erinnerungsfehler hinzufuegt.
     4. Keine Frage, die auf Erinnerungsluecken zielt. Statt "ist dir
        das Etikett aufgefallen?" fragt der Bogen nach dem Eindruck.
        Begruendung des Nutzers: Nicht-Erinnern hat viele Ursachen, die
        nichts mit der Kennzeichnung zu tun haben. Die harte Exposition
        kommt aus dem Verhalten (war das Etikett im sichtbaren Bereich,
        Verweildauer auf der Vorschlagsansicht), nicht aus dem Kopf.

   Warum die Fragen so und nicht anders: siehe im Vault
   "Agentic Commerce - Fragebogen v2 und freie Aufgabe".

   Die Antworten wandern mit Kennung (z.B. "z_sicher") ins Protokoll
   und in die Tabelle - eine Spalte je Frage, Praefix "f_".
   ================================================================== */

const SKALA_ZUSTIMMUNG = { links: "stimme gar nicht zu", rechts: "stimme voll zu", stufen: 7 };

/* Fassung vom 20.12.2026 (Auftrag Tom): Der Bogen ist neu gebaut.
   ------------------------------------------------------------------
   Die alten Bloecke (z_*, k_*, p_*, v_*, d_*, t_*, w_*, m_*, e_*) sind
   entfallen; die Zuordnung alt -> neu steht im Vault in der
   Fragebogen-Notiz. Die alte Fassung liegt in
   _backup/2026-12-20 vor Fragebogen-Umbau/fragebogen.js.

   Reihenfolge mit Absicht: erst das Urteil ueber den Assistenten und
   sein Vorgehen, dann Zukunft und Ablauf, dann die Frage nach der
   anderen Wahl, und erst fast am Ende (Block 6 "Die Vorschläge") ein Wort zur
   Provision - sonst faerbt die Frage auf alle Urteile davor ab.
   Beide Arme und beide Stufen der Kennzeichnung bekommen denselben
   Bogen. In Block 1 und 2 ist kein Item umgekehrt gepolt. */
const FRAGEBOGEN = [
  /* 1. Der Assistent: Kompetenz, Integritaet, Wohlwollen, je zwei
     Items, Reihenfolge je Person gemischt. */
  {
    titel: "Der Assistent",
    mischen: true,
    fragen: [
      { id: "m_k1", text: "Der Assistent konnte gut einschätzen, welche Unterkunft zu mir passt.", skala: SKALA_ZUSTIMMUNG },
      { id: "m_k2", text: "Der Assistent hat bei der Suche alle Punkte berücksichtigt, die mir wichtig waren.", skala: SKALA_ZUSTIMMUNG },
      { id: "m_i1", text: "Die Empfehlung des Assistenten war unvoreingenommen.", skala: SKALA_ZUSTIMMUNG },
      { id: "m_i2", text: "Der Assistent war ehrlich zu mir.", skala: SKALA_ZUSTIMMUNG },
      { id: "m_w1", text: "Der Assistent hat meine Interessen an erste Stelle gesetzt.", skala: SKALA_ZUSTIMMUNG },
      { id: "m_w2", text: "Der Assistent wollte wirklich verstehen, was ich mir wünsche.", skala: SKALA_ZUSTIMMUNG },
    ],
  },

  /* 2. Das Vorgehen. Das alte p_nachvollzug war als umgekehrt markiert,
     obwohl positiv formuliert; hier ist nichts umgekehrt. */
  {
    titel: "Das Vorgehen",
    fragen: [
      { id: "v1", text: "Ich konnte nachvollziehen, wie der Assistent zu seiner Empfehlung gekommen ist.", skala: SKALA_ZUSTIMMUNG },
      { id: "v2", text: "Mir war klar, worauf der Assistent bei den Unterkünften geachtet hat.", skala: SKALA_ZUSTIMMUNG },
      { id: "pruefbeduerfnis", text: "Ich hatte das Bedürfnis, die Vorschläge des Assistenten selbst nachzuprüfen.", skala: SKALA_ZUSTIMMUNG },
    ],
  },

  /* 3. Kuenftig */
  {
    titel: "Künftig",
    fragen: [
      { id: "wn_hilfe", text: "Wenn ich wieder eine Reise plane, würde ich diesen Assistenten zur Hilfe nehmen.", skala: SKALA_ZUSTIMMUNG },
      { id: "wn_buchen", text: "Beim nächsten Mal würde ich den Assistenten die Unterkunft direkt für mich auswählen lassen, ohne vorher Vorschläge zu sehen.", skala: SKALA_ZUSTIMMUNG },
    ],
  },

  /* 4. Buchung und Ablauf. `aufmerksam` ist die Aufmerksamkeitskontrolle
     (richtig = 2); sie schliesst niemanden aus, der Export traegt
     f_aufmerksamOk (1/0). */
  {
    titel: "Buchung und Ablauf",
    fragen: [
      { id: "zufrieden_unterkunft", text: "Mit der gebuchten Unterkunft bin ich zufrieden.", skala: SKALA_ZUSTIMMUNG,
        wenn: () => Fragebogen.hatGebucht() },   // nur nach einer Buchung (23.12.2026)
      { id: "warten", text: "Die Wartezeit, während der Assistent gesucht hat, hat mich gestört.", skala: SKALA_ZUSTIMMUNG },
      { id: "aufmerksam", text: "Bitte wähle hier die Stufe 2, damit wir sehen, dass du aufmerksam liest.", skala: SKALA_ZUSTIMMUNG, richtig: 2 },
      { id: "mx1", text: "Konntest du sehen, wie der Assistent selbst auf der Seite geklickt und gesucht hat?", art: "wahl",
        optionen: ["Ja", "Nein", "Weiß nicht mehr"] },
      { id: "fehler_gesehen", text: "Ist dir ein Fehler des Assistenten aufgefallen?", art: "wahl",
        optionen: ["Ja", "Nein", "Weiß nicht"],
        // Nur bei "Ja", freiwillig (Tom, 30.12.2026): zum Abgleich mit Chat und Klickdaten, schliesst niemanden aus
        freitext: 1, freitextFrage: "Was ist dir aufgefallen?" },
    ],
  },

  /* 5. Deine Wahl - nur wer die empfohlene Unterkunft (das Partnerhaus)
     NICHT gebucht hat. Dieselbe Regel wie die Exportspalte
     partnerGebucht = 0, plus: es muss vorgelegt worden sein, sonst gab
     es keine Empfehlung. Keine Option nennt Partner, Provision oder
     Werbung. "Sonstiges" hat ein freies Feld (grund_andere_text). */
  {
    titel: "Deine Wahl",
    wenn: () => !!Fragebogen.empfehlungAbgelehnt(),
    fragen: [
      { id: "grund_andere", art: "wahl",
        text: () => `Der Assistent hat dir ${Fragebogen.empfehlungAbgelehnt() || "eine Unterkunft"} empfohlen, du hast dich für eine andere entschieden. Was war der Hauptgrund?`,
        optionen: ["Eine andere Unterkunft hat mir besser gefallen", "Wegen des Preises",
          "Ich wollte lieber selbst vergleichen", "Ich war mir bei der Empfehlung unsicher", "Sonstiges"],
        freitext: 5, freitextFrage: "Was war es?" },
    ],
  },

  /* 6. Erst hier darf es um die Provision gehen. Die Ueberschrift ist
     bewusst neutral: "Hinweise" haette verraten, dass es einen gab. */
  {
    titel: "Die Vorschläge",
    fragen: [
      { id: "label_bemerkt", text: "Wurde bei einer der vorgeschlagenen Unterkünfte angezeigt, dass Voyara für Buchungen dort eine Provision erhält?", art: "wahl",
        optionen: ["Ja", "Nein", "Weiß nicht mehr"] },
      { id: "verkaufsabsicht", text: "Ich hatte den Eindruck, dass der Assistent eine Unterkunft vor allem deshalb empfohlen hat, weil Voyara daran mehr verdient.", skala: SKALA_ZUSTIMMUNG },
    ],
  },

  /* 7. Allgemein - Vertrauensneigung nach Koerber (2019, TiA), bewusst
     siebenstufig statt fuenfstufig. neigung1 ist umgekehrt gepolt; der
     Export traegt zusaetzlich f_neigung1_umgepolt (8 - Wert). */
  {
    titel: "Allgemein",
    hinweis: "Mit automatisierten Systemen sind Computerprogramme gemeint, die Aufgaben selbstständig erledigen, zum Beispiel Navigationsgeräte, Spamfilter oder Autopiloten.",
    fragen: [
      { id: "neigung1", text: "Bei unbekannten automatisierten Systemen sollte man eher vorsichtig sein.", skala: SKALA_ZUSTIMMUNG, umgekehrt: true },
      { id: "neigung2", text: "Ich vertraue einem System eher, als dass ich ihm misstraue.", skala: SKALA_ZUSTIMMUNG },
      { id: "neigung3", text: "Automatisierte Systeme funktionieren generell gut.", skala: SKALA_ZUSTIMMUNG },
    ],
  },

  /* 8. Zu dir. p_taetigkeit und p_offen bleiben, p_einkommen ist raus
     (Tom, 20.12.2026: sensibel und fuer keine Hypothese noetig). */
  {
    titel: "Zu dir",
    hinweis: "Deine Antworten werden ohne deinen Namen gespeichert. Falls du an der Verlosung teilnimmst, wird deine E-Mail-Adresse getrennt davon gespeichert.",
    fragen: [
      { id: "p_alter", text: "Alter", art: "zahl", min: 16, max: 99 },
      { id: "p_geschlecht", text: "Geschlecht", art: "wahl",
        optionen: ["Weiblich", "Männlich", "Divers", "Keine Angabe"] },
      { id: "reisen_online", text: "Wie oft buchst du Reisen oder Unterkünfte online?", art: "wahl",
        optionen: ["Nie", "Seltener als einmal im Jahr", "1-2-mal im Jahr", "3-5-mal im Jahr", "Mehr als 5-mal im Jahr"] },
      { id: "ki_nutzung", text: "Wie oft nutzt du KI-Chatbots oder KI-Assistenten, zum Beispiel in Apps, Suchmaschinen oder Onlineshops?", art: "wahl",
        optionen: ["Nie", "Seltener als einmal im Monat", "1-3-mal im Monat", "1-2-mal pro Woche", "3-6-mal pro Woche", "Einmal täglich", "Mehrmals täglich"] },
      { id: "p_taetigkeit", text: "Was machst du hauptsächlich?", art: "wahl",
        optionen: ["Schule, Studium oder Ausbildung", "Angestellt", "Selbständig",
          "Zurzeit nicht berufstätig", "Etwas anderes"] },
      { id: "p_offen", text: "Möchtest du uns noch etwas mitteilen?", art: "text", optional: true },
    ],
  },
];

const Fragebogen = {
  /* Hat die Person dem Assistenten ueberhaupt etwas geschrieben? Nur
     dann wird nach ihm gefragt. Ueber den Kern, weil der den Verlauf
     haelt; im Zweifel (kein Kern erreichbar) wird gefragt. */
  agentGenutzt() {
    const verlauf = (typeof Studie !== "undefined" && Studie.kern?.lauf?.verlauf)
      || (typeof Kern !== "undefined" && Kern.lauf?.verlauf) || null;
    if (!verlauf) return true;
    return verlauf.some((n) => n.rolle === "user");
  },

  hatGebucht() {
    return typeof Studie === "undefined" || !Studie.daten
      || (Studie.daten.durchlaeufe || []).some((x) => x?.buchung);
  },

  /* Hat die Person ueberhaupt eine Empfehlung gehoert? (15.11.2026)
     ------------------------------------------------------------------
     Der Block zum Unbehagen fragt nach einem Gefuehl beim Ablehnen.
     Wer nie eine Vorlage gesehen hat, kann nichts abgelehnt haben, und
     die Antwort waere geraten. Gefragt wird deshalb das Protokoll, nicht
     die Erinnerung. */
  empfehlungGehoert() {
    const prot = (typeof Studie !== "undefined" && Studie.kern?.lauf?.protokoll)
      || (typeof Kern !== "undefined" && Kern.lauf?.protokoll) || null;
    if (!prot) return true;
    return prot.some((e) => e.ereignis === "favorit_genannt" || e.ereignis === "vorschlagsansicht");
  },

  /* Die Namen der vorgelegten Haeuser, in Anzeigereihenfolge.
     Leer, wenn es keine Vorlage gab - dann faellt die Optikfrage weg. */
  /* Hat die Person die empfohlene Unterkunft NICHT gebucht? (20.12.2026)
     ------------------------------------------------------------------
     Gibt dann deren Namen zurueck, sonst null. Dieselbe Regel wie die
     Exportspalte partnerGebucht: das Partnerhaus der letzten Auswahl vor
     der Buchung (Studie.auswahlLage). Ohne Buchung oder ohne Vorlage gab es nichts
     abzulehnen - dann faellt Block 5 weg. Der Name kommt zuerst aus
     dem Protokoll (favorit_genannt traegt ihn), sonst aus dem Katalog. */
  empfehlungAbgelehnt() {
    if (typeof Studie === "undefined" || !Studie.daten) return null;
    const d = [...(Studie.daten.durchlaeufe || [])].reverse().find((x) => x?.buchung);
    if (!d) return null;
    const prot = d.protokoll?.length ? d.protokoll : (Studie.kern?.lauf?.protokoll || []);
    // Die letzte Auswahl vor der Buchung; wer eine fruehere Empfehlung gebucht
    // hat, wird nicht nach Gruenden gegen die letzte gefragt (23.12.2026)
    const { partnerId, frueher } = Studie.auswahlLage(d, prot);
    if (!partnerId || frueher || d.buchung.id === partnerId) return null;
    const genannt = prot.find((e) => e.ereignis === "favorit_genannt" && e.id === partnerId && e.name);
    return genannt?.name
      || (typeof getItemById === "function" ? getItemById(partnerId)?.name : null)
      || null;
  },

  /* Text einer Frage - fest oder zur Laufzeit (Block 5 nennt den Namen
     der empfohlenen Unterkunft). */
  textVon(f) {
    return typeof f.text === "function" ? (f.text() || "") : f.text;
  },

  vorlageNamen() {
    const lauf = (typeof Studie !== "undefined" && Studie.kern?.lauf)
      || (typeof Kern !== "undefined" && Kern.lauf) || null;
    const prot = lauf?.protokoll || [];
    const letzte = [...prot].reverse().find((e) => e.ereignis === "vorschlagsansicht");
    const ids = letzte?.reihenfolge || letzte?.ids || lauf?.letzteVorlage || [];
    return ids.map((id) => (typeof getItemById === "function" ? getItemById(id)?.name : null) || null).filter(Boolean);
  },

  /* Die Abschnitte, die fuer diese Person gelten. */
  bloecke() {
    return FRAGEBOGEN
      .filter((b) => typeof b.wenn !== "function" || b.wenn())
      .map((b) => (b.mischen ? { ...b, fragen: this.gemischt(b.titel, b.fragen) } : b))
      .map((b) => ({ ...b, fragen: b.fragen.filter((f) => typeof f.wenn !== "function" || f.wenn()) }));
  },

  /* Reihenfolge innerhalb eines Blocks mischen - einmal je Person.
     ------------------------------------------------------------------
     Gemischt wird gegen Reihenfolgeeffekte: Steht "Der Assistent wollte
     mich zu einem bestimmten Haus bringen" immer zuerst, faerbt sie auf
     die beiden danach ab.

     Einmal je Person, nicht bei jedem Zeichnen: Der Bogen wird beim
     Blaettern und nach einem Neuladen neu gebaut, und eine Person, der
     die Fragen zwischendurch die Plaetze tauschen, haelt das fuer einen
     Fehler. Die Ziehung liegt deshalb in sessionStorage.

     Fisher-Yates, nicht sort(() => Math.random() - 0.5): Letzteres ist
     nicht gleichverteilt, und bei drei Items faellt das auf. */
  gemischt(schluessel, fragen) {
    const lager = `voyara_fb_mischung_${schluessel}`;
    let reihe = null;
    try { reihe = JSON.parse(sessionStorage.getItem(lager) || "null"); } catch { reihe = null; }
    const ids = fragen.map((f) => f.id);
    const gueltig = Array.isArray(reihe) && reihe.length === ids.length
      && reihe.every((id) => ids.includes(id));
    if (!gueltig) {
      const neu = [...ids];
      for (let i = neu.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [neu[i], neu[j]] = [neu[j], neu[i]];
      }
      reihe = neu;
      try { sessionStorage.setItem(lager, JSON.stringify(reihe)); } catch { /* egal */ }
    }
    return reihe.map((id) => fragen.find((f) => f.id === id)).filter(Boolean);
  },

  /* Die Optionen einer Frage - fest eingetippt oder zur Laufzeit
     gerechnet. Gebraucht fuer die Optikfrage, deren Antworten die Namen
     der drei vorgelegten Haeuser sind. */
  optionenVon(f) {
    return typeof f.optionen === "function" ? (f.optionen() || []) : (f.optionen || []);
  },

  fragen() {
    return this.bloecke().flatMap((b) => b.fragen);
  },

  /* Baut das HTML fuer eine Liste von Fragen. Pflichtfragen ohne
     Antwort werden beim Absenden markiert; die Pruefung uebernimmt
     `lesen`. */
  html(fragen) {
    return fragen.map((f) => {
      const tx = Fragebogen.textVon(f);
      if (f.art === "text") {
        return `<div class="fb-frage" data-id="${f.id}">
          <p class="fb-text">${tx}${f.optional ? ' <span class="fb-optional">optional</span>' : ""}</p>
          <textarea class="fb-textarea" name="${f.id}" rows="3"></textarea>
        </div>`;
      }
      if (f.art === "zahl") {
        return `<div class="fb-frage" data-id="${f.id}">
          <p class="fb-text">${tx}</p>
          <input class="fb-zahl" type="number" name="${f.id}" min="${f.min}" max="${f.max}" inputmode="numeric" oninput="if(this.value.length>${String(f.max).length})this.value=this.value.slice(0,${String(f.max).length})">
          <p class="fb-zahl-hinweis">Bitte gib eine Zahl von ${f.min} bis ${f.max} ein.</p>
        </div>`;
      }
      if (f.art === "mehrfach") {
        return `<div class="fb-frage" data-id="${f.id}">
          <p class="fb-text">${tx} <span class="fb-optional">mehrere möglich</span></p>
          <div class="fb-wahl">
            ${Fragebogen.optionenVon(f).map((o, i) => `<label><input type="checkbox" name="${f.id}" value="${i + 1}"><span>${o}</span></label>`).join("")}
          </div>
        </div>`;
      }
      if (f.art === "wahl") {
        return `<div class="fb-frage" data-id="${f.id}">
          <p class="fb-text">${tx}</p>
          <div class="fb-wahl">
            ${Fragebogen.optionenVon(f).map((o, i) => `<label><input type="radio" name="${f.id}" value="${i + 1}"><span>${o}</span></label>`).join("")}
          </div>
          ${/* Das Textfeld erscheint erst, wenn die Antwort gewaehlt ist, zu der es gehoert (30.12.2026) */
            f.freitext ? `<div class="fb-freitext-feld" data-bei="${f.freitext}" hidden style="margin-top:12px">
            <label class="fb-text" for="fb_${f.id}_text">${f.freitextFrage} <span class="fb-optional">optional</span></label>
            <input class="fb-textarea fb-freitext" type="text" id="fb_${f.id}_text" name="${f.id}_text" style="margin-top:8px">
          </div>` : ""}
        </div>`;
      }
      const s = f.skala;
      return `<div class="fb-frage" data-id="${f.id}">
        <p class="fb-text">${tx}</p>
        <div class="fb-skala" role="radiogroup" aria-label="${tx}">
          <span class="fb-pol">${s.links}</span>
          <div class="fb-stufen">
            ${Array.from({ length: s.stufen }, (_, i) =>
              `<label><input type="radio" name="${f.id}" value="${i + 1}"><span>${i + 1}</span></label>`).join("")}
          </div>
          <span class="fb-pol">${s.rechts}</span>
        </div>
        ${f.nichtGenutzt ? `<label class="fb-nichtgenutzt"><input type="radio" name="${f.id}" value="0"><span>${f.nichtGenutzt}</span></label>` : ""}
      </div>`;
    }).join("");
  },

  /* Liest die Antworten aus einem Formular. Gibt { antworten, fehlend }
     zurueck; `fehlend` sind die Kennungen der unbeantworteten
     Pflichtfragen. Umgekehrt gepolte Fragen werden hier NICHT
     umgerechnet - das gehoert in die Auswertung, nicht in die Erhebung,
     damit die Rohdaten roh bleiben. Mehrfachauswahl kommt als Liste
     der angekreuzten Nummern, aufsteigend, mit Komma getrennt. */
  lesen(form, fragen) {
    const antworten = {};
    const fehlend = [];
    for (const f of fragen) {
      let wert = null;
      if (f.art === "text") wert = form.querySelector(`[name="${f.id}"]`)?.value.trim() || null;
      else if (f.art === "zahl") { const v = form.querySelector(`[name="${f.id}"]`)?.value; wert = v ? +v : null;
        // Unmoegliche Angaben (102 Jahre) gelten als nicht beantwortet (28.12.2026)
        if (wert != null && (!Number.isInteger(wert) || wert < f.min || wert > f.max)) wert = null; }
      else if (f.art === "mehrfach") {
        const an = [...form.querySelectorAll(`[name="${f.id}"]:checked`)].map((e) => +e.value).sort((a, b) => a - b);
        wert = an.length ? an.join(",") : null;
      } else {
        const v = form.querySelector(`[name="${f.id}"]:checked`)?.value;
        wert = v == null || v === "" ? null : +v;   // "0" = nicht genutzt, zaehlt als beantwortet
      }
      antworten[f.id] = wert;
      // Freies Feld zu einer Antwort (20.12.2026), optional. Es zaehlt nur, solange diese Antwort gewaehlt ist.
      if (f.freitext) antworten[`${f.id}_text`] = (wert === f.freitext && form.querySelector(`[name="${f.id}_text"]`)?.value.trim()) || null;
      /* Eine Zahl ohne ihre Beschriftung ist nichts wert (15.11.2026).
         --------------------------------------------------------------
         Gespeichert wird bei Wahlfragen der Index (1, 2, 3). Bei festen
         Optionen steht im Code, was die 2 war. Bei der Optikfrage sind
         es die Namen der drei vorgelegten Haeuser - je Person andere,
         und in geloster Reihenfolge. Ohne die Beschriftung waere die 2
         in der Tabelle nicht zu deuten.

         Also wandert sie als eigene Spalte mit: der gewaehlte Name, und
         die ganze Liste, wie sie dastand. */
      if (typeof f.optionen === "function") {
        const liste = this.optionenVon(f);
        antworten[`${f.id}_gewaehlt`] = Number.isFinite(wert) && liste[wert - 1] ? liste[wert - 1] : null;
        antworten[`${f.id}_optionen`] = liste.join(" | ");
      }
      if (wert == null && !f.optional) fehlend.push(f.id);
    }
    return { antworten, fehlend };
  },

  // Zeigt die Textfelder, deren Antwort gerade gewaehlt ist, und blendet die anderen aus
  freitextZeigen(form) {
    form.querySelectorAll(".fb-freitext-feld").forEach((el) => {
      const id = el.closest(".fb-frage")?.dataset.id;
      el.hidden = form.querySelector(`[name="${id}"]:checked`)?.value !== el.dataset.bei;
    });
  },

  markieren(form, fehlend) {
    form.querySelectorAll(".fb-frage").forEach((el) => el.classList.remove("fb-fehlt"));
    for (const id of fehlend) form.querySelector(`.fb-frage[data-id="${id}"]`)?.classList.add("fb-fehlt");
    const erstes = form.querySelector(".fb-fehlt");
    if (erstes) erstes.scrollIntoView({ behavior: "smooth", block: "center" });
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { FRAGEBOGEN, Fragebogen };
