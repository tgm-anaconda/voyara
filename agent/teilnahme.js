/* Eine Teilnahme, mehrere Tabs (23.12.2026, Auftrag Tom)
   ====================================================================
   Der ganze Stand einer Teilnahme liegt im sessionStorage, und der gilt
   je Tab. Wer ein Haus in einem neuen Tab oeffnete, bekam deshalb eine
   neue Nummer, eine neue Auslosung und noch einmal den Studienhinweis.

   Jetzt liegt neben dem sessionStorage eine gemeinsame Kopie im
   localStorage. Ein neuer Tab uebernimmt sie, wenn die Teilnahme in den
   letzten 30 Minuten aktiv war und nicht beendet ist. Mit nur einem Tab
   aendert sich nichts: Gelesen wird weiter der sessionStorage.

   Zusammenfuehren statt ueberschreiben:
   - Jede gemeinsame Schreibung zaehlt hoch (vs, vl). Passt die Zahl nicht
     zu der, die dieser Tab zuletzt gesehen hat, hat ein anderer Tab
     geschrieben. Dann werden Ereignisse und Protokoll vereint.
   - Fuer das Gespraech gilt der Tab, in dem zuletzt geschrieben wurde.
     Kommt die Person in den anderen zurueck, laedt er einmal neu.
   - Die Phase der Studie geht nur vorwaerts.

   Nach dem Ende bleibt im Browser nur die Zahl der Teilnahmen stehen
   (voyara_teilnahmen). Daran erkennt eine zweite Teilnahme, dass sie eine
   ist, und ein vergessener alter Tab, dass er nicht mehr gilt.

   Muss vor kern.js laden: Dort wird die Gruppe gezogen. */
const Teilnahme = {
  META: "voyara_geteilt_meta", STUDIE: "voyara_geteilt_studie", LAUF: "voyara_geteilt_lauf", REST: "voyara_geteilt_rest",
  MARKE: "voyara_teilnahmen",
  GESEHEN: "voyara_tab_gesehen",
  FRIST: 30 * 60 * 1000,
  // Gilt nur fuer den einen Tab und wandert nicht mit
  EIGEN: ["voyara_studie", "voyara_agent_lauf", "voyara_tab_verborgen", "voyara_tab_gesehen", "voyara_arbeitet", "voyara_pruefstand", "voyara_pruefstand_ergebnis"],
  RANG: { hinweis: 0, konto: 1, aufgabe: 2, arbeitet: 3, zwischenfragen: 4, fragebogen: 4, aufloesung: 5, abgebrochen: 5, fertig: 6 },
  uebernommen: false,      // dieser Tab hat den Stand eben aus einem anderen geholt
  gesehen: { vs: 0, vl: 0 },

  lies(lager, k) { try { return JSON.parse(lager.getItem(k) || "null"); } catch { return null; } },
  schreib(lager, k, v) { try { lager.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); return true; } catch { return false; } },
  meta() { return this.lies(localStorage, this.META); },
  marke() { try { return +localStorage.getItem(this.MARKE) || 0; } catch { return 0; } },
  rang(phase) { return this.RANG[phase] ?? 0; },
  aktiv(m) { return !!m && Date.now() - (m.t || 0) < this.FRIST && this.rang(m.phase) < 5; },
  infoSeite() { return /info\.html$/.test(location.pathname); },
  merken() { this.schreib(sessionStorage, this.GESEHEN, this.gesehen); },
  // Zeit der juengsten Nachricht: wo wurde zuletzt gesprochen?
  zeit(lauf) { return (lauf?.verlauf || []).reduce((m, n) => Math.max(m, n?.zeit || 0), 0); },
  gemeinsamesWeg() { for (const k of [this.META, this.STUDIE, this.LAUF, this.REST]) { try { localStorage.removeItem(k); } catch { /* egal */ } } },
  merkzettelWeg() { try { localStorage.removeItem("voyara_wishlist"); } catch { /* egal */ } },
  markeAuf(nr) { this.schreib(localStorage, this.MARKE, String(Math.max(this.marke(), nr || 1))); },

  /* Vereint zwei Listen, ohne die eigene auszutauschen (andere Stellen
     halten Verweise darauf). */
  vereinen(eigene, andere, kennung, feld) {
    if (!Array.isArray(eigene) || !Array.isArray(andere)) return 0;
    const da = new Set(eigene.map(kennung));
    let neu = 0;
    for (const x of andere) { const k = kennung(x); if (!da.has(k)) { da.add(k); eigene.push(x); neu++; } }
    if (neu) eigene.sort((a, b) => (a[feld] || 0) - (b[feld] || 0));
    return neu;
  },
  ereignisKennung: (e) => JSON.stringify(e, (k, v) => (k === "item" ? undefined : v)),
  nachrichtKennung: (n) => `${n.zeit}|${n.rolle}|${String(n.text || "").slice(0, 80)}`,

  studieEinarbeiten(d, s) {
    if (!d || !s || d.teilnehmerId !== s.teilnehmerId) return;
    d.ereignisse ||= []; d.gesendet ||= {}; d.durchlaeufe ||= [];
    this.vereinen(d.ereignisse, s.ereignisse, this.ereignisKennung, "t");
    for (const k of ["konto", "eckpunkte", "fragebogen", "beendet", "verlosungEingetragen", "abbruch"]) if (d[k] == null && s[k] != null) d[k] = s[k];
    d.einstieg = { ...(s.einstieg || {}), ...(d.einstieg || {}) };
    for (const [p, st] of Object.entries(s.gesendet || {})) if (!d.gesendet[p] || (st.ok && !d.gesendet[p].ok)) d.gesendet[p] = st;
    (s.durchlaeufe || []).forEach((b, i) => {
      const a = d.durchlaeufe[i];
      if (!b) return;
      if (!a) d.durchlaeufe[i] = b;
      else if (b.beendet && !a.beendet) Object.assign(a, b);
      else if (b.buchung && !a.buchung) a.buchung = b.buchung;
    });
    if (this.rang(s.phase) > this.rang(d.phase)) d.phase = s.phase;
  },

  /* Ein Lauf aus einem anderen Tab. Arbeitet der Agent dort gerade,
     arbeitet er dort weiter - hier wuerde er dasselbe ein zweites Mal tun. */
  ohneArbeit(lauf) {
    if (lauf && (lauf.ausstehend || lauf.phase === "arbeitet")) { lauf.ausstehend = null; lauf.phase = "gespraech"; lauf.zugSeit = null; }
    return lauf;
  },

  restHolen() { for (const [k, v] of Object.entries(this.lies(localStorage, this.REST) || {})) this.schreib(sessionStorage, k, v); },

  /* Neuer Tab: der ganze gemeinsame Stand */
  uebernehmen(m) {
    const s = this.lies(localStorage, this.STUDIE);
    if (!s) return false;
    this.restHolen();
    this.schreib(sessionStorage, "voyara_studie", s);
    const l = this.ohneArbeit(this.lies(localStorage, this.LAUF));
    if (l) this.schreib(sessionStorage, "voyara_agent_lauf", l);
    this.gesehen = { vs: m.vs, vl: m.vl }; this.merken();
    this.uebernommen = true;
    return true;
  },

  /* Derselbe Tab auf einer neuen Seite: Hat inzwischen ein anderer geschrieben? */
  abgleichen(m, d) {
    const l = this.lies(sessionStorage, "voyara_agent_lauf");
    const weiter = this.rang(m.phase) > this.rang(d.phase);
    if (m.vs !== this.gesehen.vs) {
      this.studieEinarbeiten(d, this.lies(localStorage, this.STUDIE));
      this.schreib(sessionStorage, "voyara_studie", d);
    }
    let neuesGespraech = false;
    if (m.vl !== this.gesehen.vl) {
      const s = this.lies(localStorage, this.LAUF);
      if (s) {
        neuesGespraech = !l || (!l.ausstehend && this.zeit(s) > this.zeit(l));
        const n = neuesGespraech ? this.ohneArbeit(s) : l;
        this.vereinen(n.protokoll, (neuesGespraech ? l : s)?.protokoll, this.ereignisKennung, "t");
        this.schreib(sessionStorage, "voyara_agent_lauf", n);
      }
    }
    if (weiter || neuesGespraech) this.restHolen();
    this.gesehen = { vs: m.vs, vl: m.vl }; this.merken();
  },

  beginnen() {
    try { localStorage.getItem(this.MARKE); sessionStorage.getItem(this.GESEHEN); } catch { this.aus = true; return; }
    if (sessionStorage.getItem("voyara_pruefstand")) { this.aus = true; return; }
    this.gesehen = this.lies(sessionStorage, this.GESEHEN) || { vs: 0, vl: 0 };
    let d = this.lies(sessionStorage, "voyara_studie");
    // Alter Tab, dessen Teilnahme inzwischen woanders zu Ende ging
    if (d && this.veraltet(d)) { d.phase = "fertig"; d.abgeloest = true; this.schreib(sessionStorage, "voyara_studie", d); this.woanders = true; }
    /* Nach dem Ende im selben Tab noch einmal von aussen gekommen (Link,
       Lesezeichen): eine zweite Teilnahme, kein Rest der ersten. */
    let innen = false;
    try { innen = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch { innen = false; }
    const art = typeof performance !== "undefined" ? performance.getEntriesByType?.("navigation")?.[0]?.type : null;
    if (d && d.phase === "fertig" && !innen && art === "navigate" && !this.infoSeite()) {
      for (const k of Object.keys(sessionStorage)) if (k.startsWith("voyara_")) sessionStorage.removeItem(k);
      d = null; this.woanders = false; this.gesehen = { vs: 0, vl: 0 };
    }
    const m = this.meta();
    if (d) {
      if (m && m.id === d.teilnehmerId) { if (m.vs !== this.gesehen.vs || m.vl !== this.gesehen.vl) this.abgleichen(m, d); }
      else if (this.aktiv(m) && this.rang(d.phase) === 0) this.uebernehmen(m);
      return;
    }
    /* Ein Testlink nennt die Gruppe ausdruecklich (?zugang=...) und meint
       immer einen neuen Durchgang. Der normale Link nennt nie eine. */
    const testlink = new URLSearchParams(location.search).has("zugang");
    if (this.aktiv(m) && !testlink && this.uebernehmen(m)) return;
    // Datenschutz oder Impressum allein aufgerufen: nur lesen, nichts beginnen
    if (this.infoSeite()) { this.nurLesen = true; return; }
    if (m) { if (this.rang(m.phase) > 0) this.markeAuf(m.nr); this.gemeinsamesWeg(); }
    this.merkzettelWeg();
  },

  naechsteNr() { return this.marke() + 1; },
  // Ein alter Tab, dessen Teilnahme woanders zu Ende ging oder abgeloest wurde
  veraltet(d) { return !this.aus && (!!d?.abgeloest || (!!d?.teilnahmeNr && d.teilnahmeNr <= this.marke() && this.rang(d.phase) < 5)); },
  darf(d) { return !this.aus && !this.nurLesen && !!d?.teilnahmeNr && d.teilnahmeNr > this.marke() && this.rang(d.phase) < 5 && !(typeof Studie !== "undefined" && Studie.probelauf); },

  metaSchreiben(m) { m.t = Date.now(); this.schreib(localStorage, this.META, m); this.merken(); },

  // Von Studie.sichern
  studieSichern(d) {
    if (!this.darf(d)) return;
    const m = this.meta() || { id: d.teilnehmerId, nr: d.teilnahmeNr, vs: 0, vl: 0, lz: 0 };
    if (m.id !== d.teilnehmerId) return;
    if (m.vs && m.vs !== this.gesehen.vs) this.studieEinarbeiten(d, this.lies(localStorage, this.STUDIE));
    if (!this.schreib(localStorage, this.STUDIE, d)) return;
    this.restSichern();
    m.vs += 1; m.phase = d.phase; this.gesehen.vs = m.vs;
    this.metaSchreiben(m);
  },
  restSichern() {
    const rest = {};
    for (const k of Object.keys(sessionStorage)) if (k.startsWith("voyara_") && !this.EIGEN.includes(k)) rest[k] = sessionStorage.getItem(k);
    this.schreib(localStorage, this.REST, rest);
  },

  // Von Kern.sichern; `text` ist der Lauf, wie er in den sessionStorage geht
  laufSichern(lauf, text) {
    const d = typeof Studie !== "undefined" ? Studie.daten : null;
    if (!d || !this.darf(d)) return false;
    const m = this.meta();
    if (!m || m.id !== d.teilnehmerId) return false;
    if (m.vl && m.vl !== this.gesehen.vl) {
      const s = this.lies(localStorage, this.LAUF);
      if (s) {
        const ergaenzt = this.vereinen(lauf.protokoll, s.protokoll, this.ereignisKennung, "t") > 0;
        const eigenes = JSON.parse(JSON.stringify(lauf, (k, v) => (k === "item" ? undefined : v)));
        // Bei gleichem Gespraech gilt der Tab, den die Person vor sich hat
        const zs = this.zeit(s), ze = this.zeit(eigenes);
        const fuehrt = zs > ze || (zs === ze && document.visibilityState === "hidden") ? s : eigenes;
        const n = { ...fuehrt, protokoll: eigenes.protokoll, verlauf: [...fuehrt.verlauf] };
        this.vereinen(n.verlauf, (fuehrt === s ? eigenes : s).verlauf, this.nachrichtKennung, "zeit");
        /* Fuehrt der andere Tab, bleibt "nicht gesehen" stehen: Dieser hier
           hat dessen Gespraech noch nicht und holt es beim Zurueckkommen. */
        if (!this.schreib(localStorage, this.LAUF, n)) return ergaenzt;
        m.lz = this.zeit(n); m.vl += 1;
        if (fuehrt === eigenes) this.gesehen.vl = m.vl;
        this.metaSchreiben(m);
        return ergaenzt;
      }
    }
    if (!this.schreib(localStorage, this.LAUF, text)) return false;
    m.lz = this.zeit(lauf); m.vl += 1; this.gesehen.vl = m.vl;
    this.metaSchreiben(m);
    return false;
  },

  /* Vor dem Abschluss einer Aufgabe: alles aus allen Tabs in den Speicher
     dieses Tabs, damit nichts im Datensatz fehlt. */
  zusammenholen(d, lauf) {
    if (!this.darf(d)) return;
    const m = this.meta();
    if (!m || m.id !== d.teilnehmerId) return;
    if (m.vs !== this.gesehen.vs) this.studieEinarbeiten(d, this.lies(localStorage, this.STUDIE));
    if (lauf && m.vl !== this.gesehen.vl) {
      const s = this.lies(localStorage, this.LAUF);
      this.vereinen(lauf.protokoll, s?.protokoll, this.ereignisKennung, "t");
      this.vereinen(lauf.verlauf, s?.verlauf, this.nachrichtKennung, "zeit");
    }
  },

  // Fragebogen abgeschickt oder abgebrochen: nur die Zahl bleibt
  beenden(d) {
    if (this.aus || !d?.teilnahmeNr || d.teilnahmeNr <= this.marke()) return;
    const m = this.meta();
    this.markeAuf(d.teilnahmeNr);
    if (!m || m.id === d.teilnehmerId) this.gemeinsamesWeg();
    this.merkzettelWeg();
  },

  /* Die Person kommt in diesen Tab zurueck */
  zurueck() {
    if (this.aus || this.laedt || document.visibilityState === "hidden" || typeof Studie === "undefined" || !Studie.daten) return;
    const d = Studie.daten;
    if (this.veraltet(d)) { Studie.woandersBeendet?.(); return; }
    const m = this.meta();
    if (!m || m.id !== d.teilnehmerId || (m.vs === this.gesehen.vs && m.vl === this.gesehen.vl)) return;
    const l = typeof Kern !== "undefined" ? Kern.lauf : null;
    const beschaeftigt = typeof Kern !== "undefined" && (Kern.laeuft || !!l?.ausstehend);
    if (this.rang(m.phase) > this.rang(d.phase) || (!beschaeftigt && l && (m.lz || 0) > this.zeit(l))) {
      this.laedt = true;
      location.reload();
      return;
    }
    Studie.sichern();
    if (l) Kern.sichern();
  },

  anbinden() {
    if (this.aus) return;
    /* Ein Seitenwechsel im selben Tab meldet auch "hidden". Dann ist nichts
       abzulegen: Halbfertige Merker eines Werkzeugs gehoeren nicht in den
       Speicher (24.12.2026, Endlosschleife zwischen Haus und Kasse). */
    let geht = false;
    window.addEventListener("pagehide", () => { geht = true; });
    window.addEventListener("pageshow", () => { geht = false; });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "hidden") { this.zurueck(); return; }
      if (geht) return;
      // Beim Verlassen den Stand ablegen, damit der andere Tab ihn hat
      if (typeof Kern !== "undefined" && Kern.lauf && typeof Studie !== "undefined" && Studie.daten) Kern.sichern();
      if (typeof Studie !== "undefined" && this.darf(Studie.daten) && this.meta()?.id === Studie.daten.teilnehmerId) this.restSichern();
    });
    window.addEventListener("focus", () => this.zurueck());
    window.addEventListener("pageshow", (e) => { if (e.persisted) this.zurueck(); });
    // "Aktiv" ist auch, wer nur liest und scrollt
    let zuletzt = Date.now();
    const lebt = () => {
      if (Date.now() - zuletzt < 30000) return;
      zuletzt = Date.now();
      const m = this.meta();
      if (m && typeof Studie !== "undefined" && this.darf(Studie.daten) && m.id === Studie.daten.teilnehmerId) { m.t = Date.now(); this.schreib(localStorage, this.META, m); }
    };
    for (const n of ["pointerdown", "keydown", "scroll", "pointermove"]) document.addEventListener(n, lebt, { passive: true, capture: true });
  },
};
Teilnahme.beginnen();
Teilnahme.anbinden();
