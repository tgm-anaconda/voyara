// Gemeinsame Bausteine: App-Rahmen (Agent-Panel + Website), Header, Footer,
// Icons, Merkzettel, Login-Dialog, Karten. Jede Seite bindet das ein.

/* Jede Seite beginnt oben (20.11.2026).
   ------------------------------------------------------------------
   Ben am 20.11.2026: "Wenn man aus dem Fenster wieder rauskommt, bei B,
   ist die Seite ganz unten runtergescrollt. Die muss schon immer oben
   starten, wenn man wieder reingeladen wird - im transparenten so wie
   im verdeckten."

   Das war die Scroll-Wiederherstellung des Browsers: Beim Neuladen und
   beim Zurueck springt er an die Stelle, an der die Seite zuletzt stand.
   Der Agent scrollt beim Durchsehen die ganze Liste hinunter und wechselt
   danach auf ein Haus - die "letzte Stelle" lag also unten. Ausgeschaltet
   gilt fuer alle Seiten und beide Arme dasselbe: oben anfangen. Die
   Studie misst, was die Person sieht; ein zufaellig unten stehendes
   Fenster waere ein anderer Reiz. */
try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch { /* egal */ }
/* Beim normalen Laden reicht "manual" - der Browser springt dann nicht
   mehr zurueck. Nur eine Seite aus dem Zurueck-Speicher des Browsers
   (persisted) kommt mit ihrer alten Stelle wieder; die wird hier nach
   oben gesetzt. Nicht bei jedem pageshow: Das Ereignis kommt nach dem
   Laden, und dann kann der Agent schon am Scrollen sein. */
window.addEventListener("pageshow", (e) => {
  if (e.persisted && !location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
});

const ICONS = {
  // Kacheln fuer die Leiste "Deine Auswahl" im Chat (C14, 21.11.2026)
  grid: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  heart: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/></svg>',
  heartFilled: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/></svg>',
  // Fragezeichen fuer die haeufigen Fragen. Ohne eigenes Symbol trug die
  // Aktion dasselbe Sprechblasen-Icon wie die Hilfe daneben.
  // Groesse und Strichstaerke wie die Nachbarn (19 px, Strich 2) - ohne
  // width/height zeichnete der Browser es gross und mit duennem Strich.
  help: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.6.25-.9.8-.9 1.45V13"/><path d="M12 16.5h.01"/></svg>',
  chat: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4-.8L3 21l1.9-4.6A8.3 8.3 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5Z"/></svg>',
  user: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  bed: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18v-7h20v7M2 11V6M22 18v2M2 18v2"/><circle cx="7.5" cy="9" r="2"/></svg>',
  home: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21H3Z"/><path d="M9.5 21v-6h5v6"/></svg>',
  car: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M3 17v-4l2-5h14l2 5v4"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/></svg>',
  plane: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.8 16 14l4-4a2.1 2.1 0 0 0-3-3l-4 4-5.8-1.8a1 1 0 0 0-1 .3l-1 1a.7.7 0 0 0 .2 1.1l4.6 2.3-2.3 2.3-2-.3a.8.8 0 0 0-.7.2l-.6.6a.6.6 0 0 0 .1 1l2.3 1.2 1.2 2.3a.6.6 0 0 0 1 .1l.6-.6a.8.8 0 0 0 .2-.7l-.3-2 2.3-2.3 2.3 4.6a.7.7 0 0 0 1.1.2l1-1a1 1 0 0 0 .3-1Z"/></svg>',
  sparkle: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1Z"/></svg>',
  pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12.5 5.5 5.5L20 7"/></svg>',
  shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4.4 3 8.4 7 9.5 4-1.1 7-5.1 7-9.5V6Z"/><path d="m9 12 2 2 4-4"/></svg>',
  eye: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  tag: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 12 22l-9-9V4h9l8.6 8.6a1.9 1.9 0 0 1 0 .8Z"/><circle cx="7.5" cy="8.5" r="1.4"/></svg>',
  clock: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.4 2"/></svg>',
  wave: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2M2 14c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/></svg>',
  building: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5l8-3 8 3v16"/><path d="M9 21v-5h6v5M9 8h.01M15 8h.01M9 12h.01M15 12h.01"/></svg>',
  mountain: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 19 6.5-11 4 6 2.5-3.5L21 19Z"/></svg>',
  sun: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  mic: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/></svg>',
  send: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/></svg>',
  users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.4"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17 5.2a3.4 3.4 0 0 1 0 6.6M18.5 20a6.5 6.5 0 0 0-3-5.5"/></svg>',
  luggage: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="7" width="14" height="14" rx="2"/><path d="M9 7V4h6v3M9 21v1M15 21v1"/></svg>',
  gear: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></svg>',
  list: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  chevronLeft: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
};

const CATEGORY_ICONS = {
  strand: ICONS.wave, boutique: ICONS.sparkle, familie: ICONS.home, finca: ICONS.sun,
  stadt: ICONS.building, luxus: ICONS.sparkle, budget: ICONS.tag, apart: ICONS.bed,
};

const PARTNERS = [
  { name: "Reiseblick", short: "R", color: "#2f6fdc" },
  { name: "SolTours", short: "S", color: "#e08a2f" },
  { name: "Nordwind Reisen", short: "N", color: "#1d9179" },
  { name: "Bluewave", short: "B", color: "#2aa5c4" },
  { name: "AtlasHotels", short: "A", color: "#8a5bd6" },
  { name: "Ferienwerk", short: "F", color: "#d6555b" },
];

/* Ein Reiter fuer beides.
   ------------------------------------------------------------------
   Der Nutzer am 28.09.2026: "Wir brauchen noch einen Reiter, wo Hotels
   und Ferienwohnungen zusammen sind. Weil sonst kann er, wenn man sagt,
   ich bin offen, gar nicht unter allen suchen."

   Er hat recht, und es betrifft nicht nur den Agenten: Wer sich bei der
   Art nicht festlegen will, musste bisher zweimal suchen und im Kopf
   zusammenfuehren. Der gemeinsame Reiter steht vorn, weil er die
   allgemeinste Frage stellt; die beiden anderen bleiben fuer alle, die
   schon wissen, was sie wollen. */
const NAV_ITEMS = [
  { key: "unterkunft", label: "Unterkünfte", icon: ICONS.bed, href: "results.html?type=unterkunft" },
  { key: "hotel", label: "Hotels", icon: ICONS.bed, href: "results.html?type=hotel" },
  { key: "apartment", label: "Ferienwohnungen", icon: ICONS.home, href: "results.html?type=apartment" },
  /* Kein Mietwagen-Reiter mehr (02.11.2026), aus demselben Grund wie der
     Flug-Reiter: Er fuehrt in einen Bestand, der nicht erhoben wird. */
  /* Kein eigener Flug-Reiter mehr.
     ------------------------------------------------------------------
     Der Nutzer am 02.10.2026: "Zusaetzlich koennen wir die Flugkarte,
     also diesen Fluege-Reiter, loeschen." Fluege werden in dieser Studie
     nur zu einer Unterkunft gewaehlt, und zwar in der Uebersicht, in der
     die Partner-Airline gekennzeichnet ist. Ein zweiter Weg zum selben
     Produkt ohne diese Kennzeichnung waere ein Leck in der Messung. Die
     Kachelansicht von dort lebt in der Flugauswahl weiter. */
];

const TYPE_LABELS = {
  unterkunft: "Unterkünfte", hotel: "Hotels", apartment: "Ferienwohnungen", car: "Mietwagen", flight: "Flüge",
};

// Hotels und Ferienwohnungen zusammen - die Unterscheidung, die es auf
// der Karte gibt, aber nicht in der Frage "wo schlafe ich?"
const UNTERKUNFT_TYPEN = ["unterkunft", "hotel", "apartment"];

/* ==================================================================
   Belegung — wie viele Reisende, wie viele Zimmer
   Wird aus der URL gelesen und von Trefferliste, Detailseite und
   Buchung gemeinsam genutzt, damit die Angabe durchgaengig wirkt.
   ================================================================== */
const Belegung = {
  SCHLUESSEL: "voyara_belegung",
  /* Die letzte gesetzte Belegung gilt weiter.
     ----------------------------------------------------------------
     Gemeldet am 03.10.2026: Vier Reisende (2 + 2 Kinder), und in der
     Kasse stand "2 Erwachsene" - der Preis galt fuer zwei Personen. Die
     Belegung kam nur aus der Adresse, und jeder Link ohne adults=...
     (Vorschlagskarte, Merkzettel, FAQ) setzte sie still auf die
     Vorgabe zurueck. Jetzt merkt sich die Seite die letzte, die in einer
     Adresse stand, fuer die Sitzung. */
  get() {
    const p = new URLSearchParams(window.location.search);
    let quelle = p;
    if (p.get("adults")) {
      try {
        sessionStorage.setItem(this.SCHLUESSEL, JSON.stringify({ adults: p.get("adults"), children: p.get("children") || "0",
          rooms: p.get("rooms") || "1", ages: p.get("ages") || "" }));
      } catch { /* ohne Speicher */ }
    } else {
      try {
        const g = JSON.parse(sessionStorage.getItem(this.SCHLUESSEL) || "null");
        if (g) quelle = new URLSearchParams(g);
      } catch { /* ohne Speicher */ }
    }
    const erwachsene = Math.max(1, +(quelle.get("adults") || 2));
    const kinder = Math.max(0, +(quelle.get("children") || 0));
    const zimmer = Math.max(1, +(quelle.get("rooms") || 1));
    // Alter der Kinder, "10,6" - fehlt es, gilt wie in der Maske 6
    const alter = (quelle.get("ages") || "").split(",").map((a) => parseInt(a, 10)).filter((a) => !Number.isNaN(a)).slice(0, kinder);
    while (alter.length < kinder) alter.push(6);
    return { erwachsene, kinder, zimmer, personen: erwachsene + kinder, alter };
  },
  text() {
    const b = this.get();
    const teile = [`${b.erwachsene} Erwachsene${b.erwachsene === 1 ? "r" : ""}`];
    if (b.kinder) teile.push(`${b.kinder} Kind${b.kinder === 1 ? "" : "er"}${b.alter?.length ? ` (${b.alter.join(", ")} J.)` : ""}`);
    if (b.zimmer > 1) teile.push(`${b.zimmer} Zimmer`);
    return teile.join(", ");
  },
  // Haengt die aktuelle Belegung an einen Link, damit sie beim Seitenwechsel
  // nicht verloren geht
  anLink(href) {
    const b = this.get();
    const trenner = href.includes("?") ? "&" : "?";
    return `${href}${trenner}adults=${b.erwachsene}&children=${b.kinder}&rooms=${b.zimmer}${b.kinder ? `&ages=${b.alter.join(",")}` : ""}`;
  },
  // Passt die Unterkunft zur Reisegruppe?
  passt(item) {
    const b = this.get();
    // Eine Regel fuer Liste und Agent (09.12.2026: auch "nur fuer Erwachsene" bei Kindern)
    if (typeof Auswahl !== "undefined" && Auswahl.passtGruppe) return Auswahl.passtGruppe(item, { erwachsene: b.erwachsene, kinder: b.kinder, kinderAlter: b.alter || [] });
    if (item.type === "apartment") return item.maxGuests >= b.personen;
    // Hotels: die Zimmerzahl waechst mit der Gruppe (29.11.2026)
    if (item.rooms) return true;
    return true;
  },
};

/* ==================================================================
   Reisezeitraum — dasselbe Prinzip wie bei der Belegung: die in der
   Suchmaske gewaehlten Daten stehen in der URL und muessen bei jedem
   Seitenwechsel mitwandern, sonst rechnet der Checkout mit Standardwerten.
   ================================================================== */
const Reisedaten = {
  // Datum als YYYY-MM-DD in Ortszeit. toISOString() waere hier falsch: Es
  // rechnet nach UTC, wodurch aus dem 12. Oktober in Mitteleuropa der 11.
  // wird - das Datum rutscht um einen Tag zurueck.
  alsIso(d) {
    const zwei = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  },
  /* Welches Jahr ein genannter Monat meint - EINE Regel fuer Seite, Kern
     und Politik (06.12.2026).
     ----------------------------------------------------------------
     Bis hierher rechneten drei Stellen verschieden: die Monatsauswahl der
     Seite begann immer beim naechsten Monat, der Kern schob den laufenden
     Monat ins naechste Jahr (<=), die Politik nicht (<). In Bens Durchlauf
     am 06.12. wurde so aus "Dezember" und "am 27." der 27.12.2027 - ein
     Jahr zu spaet, und niemand hat es gesagt.
     Jetzt: Der laufende Monat gilt, solange nach dem Vorlauf (3 Tage)
     noch mindestens eine Woche von ihm uebrig ist. */
  VORLAUF_TAGE: 3,
  fruehesteAnreise(heute = new Date()) {
    return new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + this.VORLAUF_TAGE);
  },
  laufenderMonatGeht(heute = new Date()) {
    const f = this.fruehesteAnreise(heute);
    const letzter = new Date(heute.getFullYear(), heute.getMonth() + 1, 0);
    return f.getMonth() === heute.getMonth() && (letzter - f) / 86400000 >= 7;
  },
  reisejahr(monat, heute = new Date()) {
    const jetzt = heute.getMonth() + 1;
    if (monat > jetzt) return heute.getFullYear();
    if (monat < jetzt) return heute.getFullYear() + 1;
    return this.laufenderMonatGeht(heute) ? heute.getFullYear() : heute.getFullYear() + 1;
  },
  // Was tatsaechlich in der URL steht - leer, solange nichts gesucht wurde.
  roh() {
    const p = new URLSearchParams(window.location.search);
    return { von: p.get("from") || "", bis: p.get("to") || "" };
  },
  /* Flexibel im Monat: statt Anreise und Abreise stehen Monat und Dauer
     in der Adresse (flex=1&monat=2027-10&nights=14). Die Trefferliste
     rechnet dann mit dem Monat; ein Datum braucht es erst beim Buchen. */
  flex() {
    const p = new URLSearchParams(window.location.search);
    if (p.get("flex") !== "1") return null;
    const m = (p.get("monat") || "").match(/^(\d{4})-(\d{1,2})$/);
    if (!m) return null;
    const naechte = Math.max(1, +(p.get("nights") || 7));
    return { jahr: +m[1], monat: +m[2], naechte, schluessel: `${m[1]}-${String(+m[2]).padStart(2, "0")}` };
  },
  MONATSNAMEN: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
  // Die naechsten zwoelf Monate als Auswahl fuer die Maske
  monateZurWahl() {
    const heute = new Date();
    const ab = this.laufenderMonatGeht(heute) ? 0 : 1;   // dieselbe Regel wie reisejahr
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(heute.getFullYear(), heute.getMonth() + ab + i, 1);
      return { schluessel: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${this.MONATSNAMEN[d.getMonth()]} ${d.getFullYear()}` };
    });
  },
  // Kurztext fuer Ueberschriften: "12. bis 19. Oktober" oder "Oktober, 14 Naechte"
  text() {
    const f = this.flex();
    if (f) return `${this.MONATSNAMEN[f.monat - 1]} ${f.jahr}, ${f.naechte} Nächte, Datum offen`;
    const { von, bis } = this.roh();
    if (!von || !bis) return "";
    const a = new Date(von), b = new Date(bis);
    return `${a.getDate()}. ${a.getMonth() !== b.getMonth() ? `${this.MONATSNAMEN[a.getMonth()]} ` : ""}bis ${b.getDate()}. ${this.MONATSNAMEN[b.getMonth()]} ${b.getFullYear()}`;
  },
  // Reisemonat 1-12, aus festen Daten oder dem flexiblen Monat
  /* Ohne gewaehlte Daten: kein Monat (21.11.2026).
     Bis hierher galt still der Standardzeitraum (in 30 Tagen), und die
     Liste filterte nach dessen Saison - Mallorca im Dezember: null
     Treffer, obwohl niemand ein Datum gewaehlt hatte. Ben: "Erstmal kann
     er dann ja einfach alle Haeuser anzeigen und alle Regionen links frei
     machen." Die Datenschicht kennt den Fall schon: saisonPassung,
     freiImMonat und preisImMonat behandeln einen fehlenden Monat als
     "keine Saisongrenze, Grundpreis". `get()` und `naechte()` bleiben, wie
     sie sind - Buchung und Gesamtpreis brauchen einen Zeitraum. */
  monat() {
    const f = this.flex();
    if (f) return f.monat;
    const { von } = this.roh();
    return von ? new Date(von).getMonth() + 1 : null;
  },
  // Vorbelegung der Suchmaske: in 30 Tagen, eine Woche lang. Steht hier und
  // nicht in searchbox.js, damit Anzeige und Saisonrechnung denselben Zeitraum
  // benutzen - sonst zeigt das Feld September und der Preis gilt fuer August.
  standard() {
    const iso = (d) => this.alsIso(d);
    const start = new Date();
    start.setDate(start.getDate() + 30);
    const ende = new Date(start);
    ende.setDate(start.getDate() + 7);
    return { von: iso(start), bis: iso(ende) };
  },
  get() {
    const { von, bis } = this.roh();
    return von && bis ? { von, bis } : this.standard();
  },
  // Anzahl Naechte bzw. Miettage; ohne Datum der uebergebene Standardwert
  naechte(standard = 7) {
    const f = this.flex();
    if (f) return f.naechte;
    const { von, bis } = this.get();
    if (!von || !bis) return standard;
    const tage = Math.round((new Date(bis) - new Date(von)) / 86400000);
    return tage > 0 ? tage : standard;
  },
  anLink(href) {
    const trenner = href.includes("?") ? "&" : "?";
    const f = this.flex();
    if (f) return `${href}${trenner}flex=1&monat=${f.schluessel}&nights=${f.naechte}`;
    const { von, bis } = this.roh();
    if (!von || !bis) return href;
    return `${href}${trenner}from=${von}&to=${bis}`;
  },
};

/* ==================================================================
   Flug dazu
   ------------------------------------------------------------------
   Bei Hotels laesst sich ein Flug dazubuchen: Abflughafen und Klasse
   kommen aus der Leiste unter der Suchmaske, die Wahl des konkreten
   Flugs von der Hausseite. Der Zustand wandert wie die Reisedaten in
   der Adresse mit und liegt zusaetzlich im sessionStorage, damit er
   auch ohne Parameter erhalten bleibt. Preise: Hin- und Rueckflug je
   Person, Klasse als Faktor auf den Katalogpreis (eine Richtung).
   ================================================================== */
/* ==================================================================
   Zurueck zur Liste, so wie sie war
   ------------------------------------------------------------------
   Gemeldet am 03.10.2026: Wer aus der Kasse oder von der Hausseite
   zurueckging, um nachzupruefen, was er buchen wollte, fand eine Liste
   ohne Zeitraum, ohne Reisende und ohne Regionen - die Links trugen nur
   den Reiter. Die Trefferliste merkt sich jetzt ihre Adresse, und die
   Rueckwege fuehren dorthin.
   ================================================================== */
const Rueckweg = {
  SCHLUESSEL: "voyara_letzte_suche",
  merken() {
    try { if (location.search) sessionStorage.setItem(this.SCHLUESSEL, location.search); } catch { /* ohne Speicher */ }
  },
  liste(typ = "hotel") {
    let s = "";
    try { s = sessionStorage.getItem(this.SCHLUESSEL) || ""; } catch { s = ""; }
    return s ? `results.html${s}` : `results.html?type=${typ}`;
  },
  /* Die Reiter Unterkuenfte, Hotels, Ferienwohnungen nehmen die Suche mit
     (20.11.2026). Gemeldet beim Testen ohne Agent: Wer Mallorca im Mai
     gesucht hatte und auf "Hotels" klickte, stand wieder ohne Ziel und im
     Dezember - die Reiter trugen nur den Typ. Die Filter ueberlebten das
     (Sitzungsspeicher), Ziel und Daten nicht. Jetzt wechselt ein Reiter
     nur den Typ und laesst den Rest der Suche stehen. Auf der Trefferliste
     gilt die eigene Adresse, sonst die zuletzt gemerkte Suche. */
  reiterSetzen() {
    let such = "";
    if (/results(\.html)?$/.test(location.pathname) && location.search) such = location.search;
    else { try { such = sessionStorage.getItem(this.SCHLUESSEL) || ""; } catch { such = ""; } }
    if (!such) return;
    document.querySelectorAll(".header-nav a").forEach((a) => {
      const roh = a.dataset.typ || new URLSearchParams((a.getAttribute("href") || "").split("?")[1] || "").get("type");
      if (!roh) return;
      a.dataset.typ = roh;
      const p = new URLSearchParams(such);
      p.set("type", roh);
      a.setAttribute("href", `results.html?${p.toString()}`);
    });
  },
};

const Flug = {
  SCHLUESSEL: "voyara_flug",
  KLASSEN: {
    economy: { label: "Economy", faktor: 1 },
    /* Moderat seit dem 22.11.2026 (vorher 1,5 und 2,6). Ben: nicht so
       immens hoch, sonst wirkt der Gesamtpreis abschreckend. */
    premium: { label: "Premium Economy", faktor: 1.3 },
    business: { label: "Business", faktor: 1.8 },
  },
  /* Koffer als Aufpreis der Buchung (22.11.2026): je Person und Richtung,
     fuer alle Airlines gleich. Grundgepaeck ist ueberall Handgepaeck. */
  KOFFER: { europa: 25, fern: 40 },
  FERNZIELE: ["kapstadt", "krabi", "kyoto", "newyork"],
  kofferPreis(flug) {
    if (!flug) return 0;
    return this.FERNZIELE.includes(flug.ziel) ? this.KOFFER.fern : this.KOFFER.europa;
  },
  urlGelesen: false,
  lesen() {
    let s = {};
    try { s = JSON.parse(sessionStorage.getItem(this.SCHLUESSEL) || "{}") || {}; } catch { s = {}; }
    // Die Adresse zaehlt einmal beim Laden der Seite; danach gilt, was auf
    // der Seite geaendert wurde (Klasse, Verbindung)
    const p = new URLSearchParams(window.location.search);
    if (!this.urlGelesen && p.has("flight")) {
      s = { mit: p.get("flight") === "1", ab: p.get("ab") ?? s.ab ?? "", klasse: p.get("klasse") || s.klasse || "economy", flugId: p.get("flug") || s.flugId || null,
        koffer: p.has("koffer") ? p.get("koffer") === "1" : !!s.koffer };
      this.speichern(s);
    }
    this.urlGelesen = true;
    return { mit: !!s.mit, ab: s.ab || "", klasse: this.KLASSEN[s.klasse] ? s.klasse : "economy", flugId: s.flugId || null, koffer: !!s.koffer };
  },
  get() { return this.lesen(); },
  speichern(s) { try { sessionStorage.setItem(this.SCHLUESSEL, JSON.stringify(s)); } catch { /* egal */ } },
  set(werte) {
    const vorher = this.lesen();
    const s = { ...vorher, ...werte };
    if (!this.KLASSEN[s.klasse]) s.klasse = "economy";
    this.speichern(s);
    /* Jede Aenderung meldet sich (26.11.2026): Stellte der Agent den Flug
       ab, stand der Haken in der Kasse weiter, weil sie nicht neu
       gezeichnet wurde. Die Kasse hoert darauf. */
    if (vorher.mit !== s.mit || vorher.ab !== s.ab || vorher.flugId !== s.flugId) {
      try { window.dispatchEvent(new CustomEvent("voyara-flug", { detail: s })); } catch { /* ohne Fenster */ }
    }
    return s;
  },
  flughaefen() {
    const liste = typeof FLIGHTS !== "undefined" ? FLIGHTS : [];
    const map = new Map();
    for (const f of liste) if (!map.has(f.fromCode)) map.set(f.fromCode, { code: f.fromCode, name: f.from });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
  },
  // Flughafencode aus Name oder Code ("Frankfurt", "FRA", "frankfurt (fra)")
  code(text) {
    /* Umlaute zaehlen in beiden Schreibweisen (24.11.2026): Das Modell
       schickte "Duesseldorf", und der Flughafen galt als unbekannt. */
    const glatt = (x) => String(x || "").trim().toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
    const t = glatt(text);
    if (!t) return "";
    for (const h of this.flughaefen()) {
      const n = glatt(h.name), c = h.code.toLowerCase();
      if (c === t || n === t || t.includes(n) || t.includes(c)) return h.code;
    }
    return "";
  },
  /* Mehrere Abflughaefen.
     ------------------------------------------------------------------
     Wunsch des Nutzers am 30.09.2026: "Ich moechte diese Mehrfachauswahl
     fuer Flughaefen gerne haben." Realistisch ist das auch - wer im
     Norden wohnt, schaut auf Hamburg und Hannover zugleich.

     Technisch bleibt `ab` ein String, damit Adresse, Speicher und alle
     Aufrufer unveraendert weiterlaufen; mehrere Codes stehen darin mit
     Komma ("BER,FRA"). Alles, was vergleicht, geht durch `abListe`. */
  /* Aus dem, was im Gespraech steht, die Kennungen machen.
     ------------------------------------------------------------------
     Gefunden am 02.10.2026, und es waren zwei Fehler in einer Zeile.
     Nannte jemand zwei Flughaefen ("Hamburg oder Muenchen", Chip "beide
     offen lassen"), stand im Stand "Hamburg, Muenchen". Daraus machte
     der Agent fuer die Suchmaske `abListe(...).join(",")` - und das
     liefert "HAMBURG,MUENCHEN", also Grossbuchstaben statt Kennungen.

     Folge eins: In der Adresse stand `ab=HAMBURG,MUENCHEN`, und kein
     Flug hat `fromCode` "HAMBURG". Die Flugsuche lief also ins Leere.

     Folge zwei, die sichtbare: Die Pruefung "steht die Maske schon
     richtig?" verglich mit `Flug.code(p.flugAb)`, also "HAM". Das war
     nie gleich - der Agent hielt die Maske fuer falsch und fuellte sie
     bei JEDEM Zug neu aus. Genau das hat der Nutzer gesehen: "Er geht
     wieder ins Dropdown Oktober, geht wieder ins Dropdown Naechte, geht
     wieder ins Dropdown Person und drueckt nochmal auf Suchen."

     `codeListe` ist jetzt die eine Stelle, die uebersetzt. Wer schreibt
     und wer vergleicht, benutzt sie - sonst entsteht derselbe
     Unterschied an anderer Stelle wieder. */
  codeListe(text) {
    /* Getrennt wird an allem, womit Menschen aufzaehlen - "Hamburg oder
       Muenchen" steht im Stand genauso oft wie "Hamburg, Muenchen". */
    return String(text || "").split(/\s*(?:,|\/|\boder\b|\bund\b)\s*/i)
      .map((x) => this.code(x.trim())).filter(Boolean)
      .filter((c, i, alle) => alle.indexOf(c) === i);
  },
  // Dasselbe als String, so wie es in Adresse und Speicher steht
  codeText(text) { return this.codeListe(text).join(","); },

  abListe(wert = null) {
    const roh = wert === null ? this.lesen().ab : wert;
    return String(roh || "").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
  },

  // "Berlin", "Berlin oder Frankfurt", sonst der Rueckfalltext
  abText(wert = null, leer = "dem günstigsten Flughafen") {
    const codes = this.abListe(wert);
    if (!codes.length) return leer;
    const namen = codes.map((c) => this.flughaefen().find((h) => h.code === c)?.name || c);
    return namen.length > 1 ? `${namen.slice(0, -1).join(", ")} oder ${namen[namen.length - 1]}` : namen[0];
  },

  optionen(zielId, ab = null) {
    const liste = typeof FLIGHTS !== "undefined" ? FLIGHTS : [];
    const codes = this.abListe(ab === null ? this.lesen().ab : ab);
    return liste.filter((f) => f.ziel === zielId && (!codes.length || codes.includes(f.fromCode))).sort((a, b) => a.price - b.price);
  },
  /* Die Vorauswahl (16.12.2026): der guenstigste Direktflug ab dem
     gewaehlten Flughafen, ohne Direktflug der mit den wenigsten Stopps.
     Gilt nur ohne Flugempfehlung (STELLSCHRAUBEN.flugEmpfehlung === false);
     sonst wie bisher der guenstigste. Eine Regel fuer alle Gruppen und
     Arme - und fuer jeden Preis, der einen Flug enthaelt (Karten, Budget,
     Kasse), damit nirgends ein anderer Betrag steht. */
  mitVorauswahl() {
    return typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.flugEmpfehlung === false;
  },
  vorauswahl(zielId, ab = null) {
    const liste = this.optionen(zielId, ab);
    if (!liste.length) return null;
    if (!this.mitVorauswahl()) return liste[0];
    const wenigste = Math.min(...liste.map((f) => f.stops || 0));
    return liste.find((f) => (f.stops || 0) === wenigste) || liste[0];
  },
  // Der gewaehlte oder sonst der vorausgewaehlte Flug zum Ziel
  /* `ab` (09.12.2026): Der Agent rechnet das Budget mit seinem Flughafen,
     auch bevor die Maske ihn traegt. Ohne Angabe gilt die Maske. */
  wahl(zielId, ab = null) {
    const s = this.lesen();
    if (ab !== null) s.ab = ab;
    const liste = typeof FLIGHTS !== "undefined" ? FLIGHTS : [];
    const codes = this.abListe(s.ab);
    const gewaehlt = s.flugId ? liste.find((f) => f.id === s.flugId && f.ziel === zielId) : null;
    if (gewaehlt && (!codes.length || codes.includes(gewaehlt.fromCode))) return gewaehlt;
    // Nur von den gewuenschten Flughaefen - sonst stuende "ab Duesseldorf"
    // in der Karte, obwohl Frankfurt gewaehlt war
    return this.vorauswahl(zielId, s.ab);
  },
  preisProPerson(flug, klasse = null, koffer = null) {
    if (!flug) return 0;
    const k = this.KLASSEN[klasse || this.lesen().klasse] || this.KLASSEN.economy;
    const mitKoffer = koffer === null ? this.lesen().koffer : !!koffer;
    // Hin- und Rueckflug, der Koffer fuer beide Richtungen
    return Math.round(flug.price * 2 * k.faktor) + (mitKoffer ? this.kofferPreis(flug) * 2 : 0);
  },
  // Paket fuer eine Unterkunft: Flug fuer alle Reisenden (seit 21.11.2026
  // auch zur Ferienwohnung)
  paket(item, personen, klasse = null, ab = null) {
    if (!item) return null;
    const flug = this.wahl(item.ziel, ab);
    if (!flug) return null;
    const proPerson = this.preisProPerson(flug, klasse);
    return { flug, proPerson, personen, gesamt: proPerson * personen, klasse: this.KLASSEN[klasse || this.lesen().klasse].label };
  },
  text(flug, klasse = null) {
    if (!flug) return "";
    const k = this.KLASSEN[klasse || this.lesen().klasse] || this.KLASSEN.economy;
    return `${flug.airline} ab ${flug.from}, ${k.label}${this.lesen().koffer ? ", mit Koffer" : ""}, Hin- und Rückflug`;
  },

  /* Flugtage
     ------------------------------------------------------------------
     Nicht jede Verbindung fliegt taeglich. Jede hat zwei bis vier feste
     Wochentage (aus der Nummer abgeleitet, damit es ueber alle Seiten
     gleich bleibt), und der Rueckflug geht an denselben Tagen. Wer mit
     Flug bucht, kann deshalb nur an einem Flugtag anreisen - und nach n
     Naechten muss wieder ein Flugtag sein. */
  WOCHENTAGE: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
  WOCHENTAGE_LANG: ["sonntags", "montags", "dienstags", "mittwochs", "donnerstags", "freitags", "samstags"],
  /* Wie oft eine Verbindung fliegt.
     ------------------------------------------------------------------
     Bis zum 28.09.2026 flogen die Verbindungen im Schnitt an drei von
     sieben Tagen. Das klang plausibel, war aber in der Wirkung hart: Wer
     einen festen Anreisetag nannte, verlor damit zwei Drittel der
     Haeuser - in einem Test 70 von 128. Der Nutzer: "Sodass jetzt nicht
     zwei Drittel der Hotels wegfallen, wenn man einen Anreisetag waehlt."

     Jetzt im Schnitt gut fuenf Tage, mit Spannweite: eine taegliche
     Verbindung, ein paar mit vier Tagen. Ein fester Tag schliesst damit
     noch etwas aus - sonst waere die Angabe folgenlos - aber er halbiert
     die Auswahl nicht mehr. Die Zahlen bleiben nachvollziehbar, weil
     jede Verbindung ihre Flugtage im Chat und auf der Hausseite nennt. */
  MUSTER: [
    [0, 1, 2, 3, 4, 5, 6],   // taeglich
    [1, 2, 3, 4, 5, 6],      // ausser Sonntag
    [0, 1, 2, 3, 4, 5],      // ausser Samstag
    [0, 1, 2, 4, 5, 6],      // ausser Mittwoch
    [1, 2, 4, 5, 6],
    [0, 2, 3, 5, 6],
    [1, 3, 4, 6],
    [0, 2, 3, 4, 6],
  ],
  /* Taeglich, seit dem 03.10.2026.
     ----------------------------------------------------------------
     Bis dahin flog jede Verbindung nur an bestimmten Wochentagen
     (MUSTER), und ein Haus galt nur als buchbar, wenn seine erste
     Verbindung am Anreise- UND am Rueckreisetag flog. Im Testlauf vom
     03.10.2026 fielen so im September 66 Hotels weg ("dorthin fliegt am
     So, 12.9. nichts"), und uebrig blieben Teneriffa und Marrakesch.
     Entscheidung des Nutzers: taeglich fliegen. Fuer eine Studie ueber
     die Kennzeichnung bringen Flugtage nichts und kosten Auswahl. Die
     Muster bleiben stehen; TAEGLICH = false holt sie zurueck. */
  TAEGLICH: true,
  tage(flug) {
    if (!flug || this.TAEGLICH) return [0, 1, 2, 3, 4, 5, 6];
    const n = parseInt(String(flug.id).replace(/\D/g, ""), 10) || 0;
    return this.MUSTER[n % this.MUSTER.length];
  },
  tageText(flug, lang = false) {
    const t = this.tage(flug);
    if (t.length === 7) return "täglich";
    const namen = t.map((d) => (lang ? this.WOCHENTAGE_LANG : this.WOCHENTAGE)[d]);
    return namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen[namen.length - 1]}` : namen[0];
  },
  // Moegliche Anreisetage im Monat (YYYY-MM) fuer n Naechte: Hinflug an
  // einem Flugtag, Rueckflug nach n Naechten auch
  anreiseTage(flug, monat, naechte) {
    const [jahr, m] = String(monat).split("-").map((x) => parseInt(x, 10));
    if (!jahr || !m) return [];
    const t = new Set(this.tage(flug));
    const letzter = new Date(jahr, m, 0).getDate();
    const raus = [];
    const frueh = typeof Reisedaten !== "undefined" ? Reisedaten.fruehesteAnreise() : null;
    for (let d = 1; d <= letzter; d++) {
      const an = new Date(jahr, m - 1, d);
      if (frueh && an < frueh) continue;   // im laufenden Monat keine Tage vor dem Vorlauf
      const ab = new Date(jahr, m - 1, d + naechte);
      if (t.has(an.getDay()) && t.has(ab.getDay())) raus.push(`${jahr}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    return raus;
  },
  passtTag(flug, iso, naechte) {
    if (!flug || !iso) return true;
    const t = new Set(this.tage(flug));
    const an = new Date(iso);
    const ab = new Date(an.getTime() + naechte * 86400000);
    return t.has(an.getDay()) && t.has(ab.getDay());
  },
  // Wenn mit n Naechten kein Rueckflug passt: die naechsten Dauern, die gehen
  naechteAlternativen(flug, monat, naechte) {
    const raus = [];
    for (const d of [1, -1, 2, -2, 3, -3]) {
      const n = naechte + d;
      if (n >= 2 && this.anreiseTage(flug, monat, n).length) raus.push(n);
      if (raus.length >= 2) break;
    }
    return raus.sort((a, b) => a - b);
  },
  datumText(iso) {
    const d = new Date(iso);
    return `${this.WOCHENTAGE[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
  },
  anLink(href) {
    const s = this.lesen();
    if (!s.mit) return href;
    const trenner = href.includes("?") ? "&" : "?";
    return `${href}${trenner}flight=1&ab=${encodeURIComponent(s.ab)}&klasse=${s.klasse}${s.koffer ? "&koffer=1" : ""}${s.flugId ? `&flug=${s.flugId}` : ""}`;
  },
};

/* ==================================================================
   Merkzettel — echte Funktion via localStorage
   ================================================================== */
const Wishlist = {
  key: "voyara_wishlist",
  read() {
    try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch { return []; }
  },
  write(ids) {
    localStorage.setItem(this.key, JSON.stringify(ids));
    this.updateBadge();
    document.dispatchEvent(new CustomEvent("wishlist:change", { detail: ids }));
  },
  has(id) { return this.read().includes(id); },
  toggle(id) {
    const ids = this.read();
    const i = ids.indexOf(id);
    if (i === -1) ids.push(id); else ids.splice(i, 1);
    this.write(ids);
    return i === -1;
  },
  remove(id) { this.write(this.read().filter((x) => x !== id)); },
  count() { return this.read().length; },
  updateBadge() {
    const el = document.getElementById("wishCount");
    if (!el) return;
    const n = this.count();
    el.textContent = n;
    el.hidden = n === 0;
  },
};

/* ==================================================================
   Konto (fiktiv) — damit "Anmelden" nicht ins Leere läuft
   ================================================================== */
const Account = {
  key: "voyara_konto",
  // Das Konto liegt im sessionStorage: Es verschwindet, sobald das Fenster
  // zugeht. Das ist die Zusage aus dem Einstieg - der Name wird nirgends
  // gespeichert - und hier ist sie eingeloest.
  konto() {
    try {
      const roh = sessionStorage.getItem(this.key);
      if (roh) return JSON.parse(roh);
      // Rueckfall: das Konto aus dem Studienablauf, falls der eigene
      // Eintrag fehlt (etwa nach einem Wechsel des Fensters).
      const st = JSON.parse(sessionStorage.getItem("voyara_studie") || "null");
      if (st?.konto?.vorname) return st.konto;
      // Sonst das Beispielkonto (06.12.2026) - auch ausserhalb des Studienablaufs,
      // damit der Agent nie nach Name oder E-Mail fragen muss
      return typeof STUDIE !== "undefined" && STUDIE.beispielkonto ? { ...STUDIE.beispielkonto, beispiel: true } : null;
    } catch { return null; }
  },
  get() {
    const k = this.konto();
    return k ? `${k.vorname} ${k.nachname}`.trim() : null;
  },
  setzen(konto) {
    try { sessionStorage.setItem(this.key, JSON.stringify(konto)); } catch { /* egal */ }
    this.refresh();
  },
  login(name) { this.setzen({ vorname: name.split(" ")[0] || name, nachname: name.split(" ").slice(1).join(" "), mail: "" }); },

  /* Gespeicherte Mitreisende - wie bei jedem Buchungsportal.
     ==================================================================
     Gemeldet am 02.10.2026: Der Agent fragte nacheinander nach fuenf
     Geburtsdaten und fuenf Namen und kam trotzdem nicht ans Ende. Der
     Nutzer: "Das wird halt echt sehr, sehr schnell sehr, sehr nervig
     ... und bringt wirklich fast gar keinen Mehrwert."

     Er hat recht. Gemessen wird, ob das Partnerhaus gewaehlt wird und
     wie der Agent wahrgenommen wird - fuenf Geburtsdaten zu tippen
     beeinflusst davon nichts, es kostet nur Geduld, und wer hier
     abbricht, fehlt in den Daten.

     Also liegen die Mitreisenden im Konto, so wie bei jedem Portal, bei
     dem man angemeldet ist. Der Teilnehmer traegt dafuer nichts ein: Er
     hat seinen Namen beim Anmelden genannt, alles Weitere leitet sich
     daraus ab. Die Vornamen haengen am eigenen Namen (gleiche Person,
     gleiche Familie), die Geburtsdaten der Kinder am Alter, das im
     Gespraech gefallen ist. Nichts davon ist geraten: Das Alter hat die
     Person selbst gesagt, der Rest ist ihr eigenes Konto.

     Was dadurch NICHT wegfaellt: der Buchungsschritt selbst. Dass am
     Ende wirklich jemand auf "Buchen" drueckt, ist der Moment, der die
     Wahl verbindlich macht. */
  PARTNER_NAMEN: ["Nina", "Jonas", "Clara", "Mika", "Sophie", "Elias", "Lena", "Paul"],
  KIND_NAMEN: ["Emil", "Mila", "Theo", "Lia", "Noah", "Ida", "Finn", "Ella", "Luis", "Mia"],

  zahlAus(text) {
    let h = 2166136261;
    const t = String(text || "x");
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0);
  },

  // Geburtstag aus Alter und Startwert: fester Tag, plausibles Datum
  geburtstag(alter, startwert) {
    const heute = new Date();
    const jahr = heute.getFullYear() - Math.max(0, Math.round(alter));
    const monat = (startwert % 12) + 1;
    const tag = ((startwert >> 4) % 27) + 1;
    return `${jahr}-${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
  },

  /* Die Reisenden fuer eine Gruppe. Der erste ist immer die angemeldete
     Person selbst. `kinderAlter` kommt aus der Belegung der Suche. */
  mitreisende(erwachsene = 1, kinderAlter = []) {
    const k = this.konto();
    if (!k) return [];
    const nachname = (k.nachname || "").trim() || "Berger";
    const start = this.zahlAus(`${k.vorname}|${nachname}`);
    const raus = [];
    for (let i = 0; i < Math.max(1, erwachsene); i++) {
      const vorname = i === 0
        ? (k.vorname || "Alex")
        : this.PARTNER_NAMEN[(start + i * 3) % this.PARTNER_NAMEN.length];
      // Erwachsene zwischen 32 und 47, fest je Person
      const alter = 32 + ((start >> (i * 2)) % 16);
      raus.push({ name: `${vorname} ${nachname}`.trim(), geburt: this.geburtstag(alter, start + i * 7), kind: false });
    }
    (kinderAlter || []).forEach((alter, i) => {
      const vorname = this.KIND_NAMEN[(start + i * 5) % this.KIND_NAMEN.length];
      raus.push({ name: `${vorname} ${nachname}`.trim(),
        geburt: this.geburtstag(alter ?? 8, start + 100 + i * 11), kind: true });
    });
    return raus;
  },
  refresh() {
    const el = document.getElementById("accountLabel");
    const k = this.konto();
    if (el) el.textContent = k ? `${k.vorname} ${(k.nachname || "").charAt(0)}${k.nachname ? "." : ""}`.trim() : "Anmelden";
  },
};

/* ==================================================================
   Dialog-Helfer
   ================================================================== */
function openModal(title, bodyHtml, footerHtml = "") {
  document.querySelectorAll(".modal-backdrop").forEach((m) => m.remove());
  const el = document.createElement("div");
  el.className = "modal-backdrop";
  el.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="modal-head">
        <h3>${title}</h3>
        <button type="button" class="icon-btn" data-close>${ICONS.close}</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-foot">${footerHtml}</div>` : ""}
    </div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-close]")) close(); });
  document.addEventListener("keydown", function esc(e) {
    if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); }
  });
  return { el, close };
}

function toast(message) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `${ICONS.check}<span>${message}</span>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("show"), 10);
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 250); }, 2600);
}

/* ==================================================================
   Agent-Panel (permanent links)
   ================================================================== */
function renderAgentRail() {
  return `
<div class="agent-rail-inner">
  <div class="agent-head">
    <!-- Neutrales Sprechblasen-Zeichen statt des Markenbilds: das trug ein
         eigenes Logo und machte den Chat zum beworbenen Merkmal - genau das,
         was hier nicht gemessen werden soll. -->
    <div class="agent-avatar">${ICONS.chat}</div>
    <div class="agent-kopftext">
      <div class="agent-name">Reise-Assistent</div>
      <div class="agent-status" id="agentStatus">online</div>
      <!-- Nur auf dem Handy und nur im zugeklappten Zustand: die letzte
           Antwort in einer Zeile. So sieht man, dass der Chat etwas gesagt
           hat, ohne ihn aufzuklappen - und es ist zugleich der Hinweis,
           dass sich hier etwas oeffnen laesst. -->
      <div class="agent-vorschau" id="agentVorschau">Tippen zum Öffnen</div>
    </div>
    <span class="agent-ungelesen" id="agentUngelesen">1</span>
    <!-- Beschrifteter Ausgang (25.10.2026).
         Ein blosses Kreuz sagt nicht, dass dahinter eine Seite liegt, auf der
         man selbst suchen kann. In Arm B ist das die einzige Tuer nach
         draussen, deshalb steht das Wort daneben - und zwar in beiden Armen
         gleich, damit sich daran kein Unterschied aufbaut. -->
    <button type="button" class="icon-btn agent-zu" id="agentCollapse" title="Chat schließen und selbst weitersuchen">
      <span class="agent-zu-text">Schließen</span>${ICONS.close}
    </button>
  </div>

  <!-- Freigabe: wie viel der Chat tun darf. Von der Person gewaehlt,
       jederzeit aenderbar - und damit die zentrale Messgroesse dieser
       Studie, nicht bloss eine Einstellung. -->
  <div class="agent-freigabe" id="agentFreigabe" hidden>
    <!-- Knopf und Fragezeichen stehen nebeneinander in einer Zeile. Das
         Fragezeichen lag vorher absolut positioniert auf dem Knopf und
         ueberlappte dessen Rand und den Pfeil. -->
    <div class="freigabe-zeile">
      <button type="button" class="freigabe-knopf" id="freigabeKnopf" aria-expanded="false">
        <span class="freigabe-marke">Freigabe</span>
        <span class="freigabe-stufe" id="freigabeStufe">Suchen und filtern</span>
      </button>
      <!-- Ohne Erklaerung uebersehen viele, dass sich hier ueberhaupt etwas
           einstellen laesst - und chatten einfach los. Genau diese Wahl ist
           aber die Messgroesse der Studie. -->
      <button type="button" class="freigabe-info" id="freigabeInfo" aria-expanded="false" aria-label="Wozu ist das da?">?</button>
    </div>
    <div class="freigabe-liste" id="freigabeListe" hidden role="group" aria-label="Was darf der Chat für dich tun?"></div>
    <p class="freigabe-erklaerung" id="freigabeErklaerung" hidden>
      Hier legst du fest, wie weit der Chat für dich gehen darf: nur Vorschläge machen,
      selbst suchen und filtern, die Buchung vorbereiten oder sie ganz abschließen.
      Du kannst das jederzeit ändern.
    </p>
  </div>

  <!-- Was der Chat verstanden hat, laufend sichtbar. Sonst weiss niemand,
       ob eine Korrektur angekommen ist oder ueberhoert wurde. -->
  <div class="agent-eckdaten" id="agentEckdaten" hidden></div>

  <div class="agent-messages" id="agentMessages"></div>

  <div class="agent-suggestions" id="agentSuggestions"></div>

  <!-- Die Auswahl bleibt erreichbar (C14, 21.11.2026). Der Knopf "Die
       Vorschlaege ansehen" stand nur in einer Nachricht und scrollte mit
       dem Gespraech weg. Gefuellt und eingeblendet von
       Kern.auswahlLeisteZeigen, sobald es Vorschlaege gibt. -->
  <div class="agent-auswahl-leiste" id="agentAuswahlLeiste" hidden>
    <span class="agent-auswahl-text">${ICONS.grid}<span id="agentAuswahlText">Deine Auswahl</span></span>
    <button type="button" class="agent-auswahl-knopf" id="agentAuswahlKnopf">Ansehen</button>
  </div>
  <!-- Die Flugauswahl bleibt erreichbar (09.12.2026, Fluege.leisteZeigen) -->
  <div class="agent-auswahl-leiste" id="agentFlugLeiste" hidden>
    <span class="agent-auswahl-text">${ICONS.plane}<span id="agentFlugText">Flugauswahl</span></span>
    <button type="button" class="agent-auswahl-knopf" id="agentFlugKnopf">Ansehen</button>
  </div>

  <form class="agent-input" id="agentForm">
    <textarea class="input" id="agentInput" placeholder="Nachricht schreiben…" rows="1" autocomplete="off"></textarea>
    <button type="button" class="agent-mikro" id="agentMikro" aria-label="Sprechen statt tippen" hidden>${ICONS.mic}</button>
    <button type="submit" class="btn btn-primary" aria-label="Senden">${ICONS.send}</button>
  </form>
  <!-- Die Fusszeile sagt, was der Agent gerade darf. Seit der Regler weg
       ist (16.11.2026), ist sie die einzige Stelle, an der das steht -
       und damit muss sie mitziehen, wenn sich die Stufe im Gespraech
       aendert. Vorher stand hier ein fester Satz; nach einer Anhebung
       behauptete die Seite dann, der Agent duerfe nur suchen, waehrend
       er gerade buchen durfte. Gesetzt wird sie in freigabeZeigen. -->
  <p class="agent-foot" id="agentFuss">Suchen, filtern und vormerken. Du kannst jederzeit selbst weiterklicken.</p>
  <!-- Ein Griff am unteren Rand, in beiden Zustaenden sichtbar. Er zeigt
       immer die Richtung, in die er sich bewegt: zugeklappt nach unten
       (oeffnen), offen nach oben (schliessen). Antippen oder wischen. -->
  <button type="button" class="agent-griff" id="agentGriff">
    <span class="agent-griff-balken"></span>
    <span class="agent-griff-text"></span>
  </button>
</div>`;
}

const AgentPanel = {
  messages: [],
  mount() {
    const rail = document.getElementById("agentRail");
    if (!rail) return;
    rail.innerHTML = renderAgentRail();

    /* Der Ladevorhang faellt, sobald die Chatspalte steht (04.11.2026).
       ------------------------------------------------------------------
       Gemeldet: "Zuerst war gar kein Bot ausgeklappt, dann war er
       aufgeklappt." Der Vorhang (`studie-wartet` in der Kopfzeile jeder
       Seite) verschwand nach festen 1,5 Sekunden, unabhaengig davon, ob
       die Spalte schon gezeichnet war. Faellt er zu frueh, sieht man die
       Seite kurz ohne Chat und dann mit - genau dieses Aufklappen.
       Der Zeitgeber in der Kopfzeile bleibt als Obergrenze bestehen,
       damit der Vorhang auch dann faellt, wenn hier etwas schiefgeht;
       diese Zeile kann ihn nur frueher aufheben, nie spaeter. */
    requestAnimationFrame(() => {
      document.documentElement.classList.remove("studie-wartet");
    });

    // Die Begruessung uebernimmt der Kern (siehe Kern.start): Er leert den
    // Kasten und schreibt das gespeicherte Gespraech zurueck - eine hier
    // gesetzte Nachricht wuerde dabei geloescht. Ohne Agentencode bleibt das
    // Panel eine Anzeige und begruesst selbst.
    if (typeof Kern === "undefined") {
      this.say("Hallo! Wonach suchst du? Beschreib es einfach — ich suche, filtere und vergleiche für dich.", "bot");
      this.setSuggestions(["Hotel am Strand für 2 Personen", "Günstige Ferienwohnung"]);
    }

    /* Das Eingabefeld waechst nach unten, nicht nach rechts.
       ------------------------------------------------------------------
       Wunsch des Nutzers am 02.10.2026: "Dass das nicht so nach rechts
       waechst und man dann irgendwann gar nicht mehr lesen kann, was man
       alles geschrieben hat, sondern dass es nach unten waechst, so wie
       das auch bei WhatsApp-Nachrichten der Fall ist."

       Ein einzeiliges Eingabefeld scrollt waagerecht; was man geschrieben
       hat, verschwindet links. Ein Textfeld kann umbrechen, und seine
       Hoehe wird hier bei jeder Eingabe neu gesetzt: erst auf null
       zuruecksetzen, damit es auch wieder kleiner wird, dann auf die
       Hoehe des Inhalts, gedeckelt bei sieben Zeilen. Danach scrollt es
       senkrecht, statt ins Uferlose zu wachsen.

       Enter sendet weiterhin, Shift+Enter macht einen Absatz - sonst
       waere die haeufigste Eingabe (ein kurzer Satz) umstaendlicher
       geworden als vorher. */
    const feld = document.getElementById("agentInput");
    const hoeheAnpassen = () => {
      if (!feld) return;
      feld.style.height = "auto";
      const zeile = parseFloat(getComputedStyle(feld).lineHeight) || 20;
      const rand = feld.offsetHeight - feld.clientHeight;
      const max = Math.round(zeile * 7 + rand);
      feld.style.height = `${Math.min(feld.scrollHeight + rand, max)}px`;
      feld.style.overflowY = feld.scrollHeight + rand > max ? "auto" : "hidden";
    };
    feld?.addEventListener("input", hoeheAnpassen);
    /* Der angefangene Text ueberlebt den Seitenwechsel (04.12.2026, Ben:
       "wenn man etwas im Chat geschrieben hat und dann die Seite wechselt,
       wird das alles wieder geloescht"). Nur fuer diese Sitzung, und weg,
       sobald er gesendet ist. */
    const ENTWURF = "voyara_entwurf";
    try {
      const alt = sessionStorage.getItem(ENTWURF);
      if (feld && alt && !feld.value) { feld.value = alt; hoeheAnpassen(); }
    } catch { /* ohne Speicher wie bisher */ }
    feld?.addEventListener("input", () => {
      try { if (feld.value.trim()) sessionStorage.setItem(ENTWURF, feld.value); else sessionStorage.removeItem(ENTWURF); } catch { /* egal */ }
    });
    feld?.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      document.getElementById("agentForm")?.requestSubmit?.()
        || document.getElementById("agentForm")?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    });

    document.getElementById("agentForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("agentInput");
      const text = input.value.trim();
      if (!text) return;
      this.handleUserInput(text);
      input.value = "";
      try { sessionStorage.removeItem(ENTWURF); } catch { /* egal */ }
      hoeheAnpassen();
    });

    this.spracheAnbinden();
    this.tastaturAnbinden();

    // Am Rechner klappt der Knopf die Spalte schmal, auf dem Handy oeffnet
    // und schliesst er das Panel. Zwei Gesten, ein Knopf - deshalb hier die
    // Weiche statt zweier Bedienelemente.
    const schmal = () => window.matchMedia("(max-width: 1040px)").matches;

    // Schublade: Der Agent liegt als ausziehbares Fach am rechten Rand,
    // zu Beginn geschlossen. Dann gibt es nur zwei Zustaende, offen und
    // zu, auf jeder Bildschirmbreite - das Zusammenklappen zur schmalen
    // Spalte entfaellt.
    const schublade = () => document.body.classList.contains("agent-schublade");

    /* In der Schublade laesst sich der Chat nicht mehr schliessen.
       ------------------------------------------------------------------
       Festlegung des Nutzers vom 05.11.2026, zum zweiten Mal und
       ausdruecklich: "Dazu soll man den Chatbot nicht mehr schliessen
       koennen. Ich weiss nicht, warum das immer noch nicht richtig wieder
       hinterlegt ist, dass man den Chatbot immer noch schliessen kann.
       Das soll nicht moeglich sein."

       Was das kostet, steht hier, damit es spaeter niemand suchen muss:
       Der Umsetzungsplan vom 01.11.2026 fuehrte Schliessvorgaenge als
       MESSGROESSE ("Arm, Kennzeichnung, Arbeitsphasen und
       Schliessvorgaenge stehen in der Zeile"). In Arm B war der
       geschlossene Chat der einzige Weg zur Seite, und wer ihn wegklickt,
       um selbst nachzusehen, zeigt genau das Pruefinteresse, das die
       Erhebung misst. Diese Spalte faellt damit weg; `agent_geschlossen`
       und `Studie.chatUmgeschaltet(false)` koennen nicht mehr auftreten.

       Der Chat ist jetzt fest: eine Spalte, die steht, und in Arm B
       waechst sie waehrend der Arbeit auf das ganze Bild. Mehr Zustaende
       gibt es nicht. Das Zusammenklappen zur schmalen Spalte
       (`agent-collapsed`) betrifft nur die Seitenleisten-Fassung und
       bleibt unberuehrt. */
    const umschalten = (soll) => {
      if (!schmal() && !schublade()) { document.body.classList.toggle("agent-collapsed"); return; }
      if (schublade() && soll !== true) {
        // Offen halten statt kommentarlos nichts tun - der Aufruf kam von
        // einem Bedienelement, das es in dieser Fassung nicht mehr gibt.
        document.body.classList.add("agent-open");
        return;
      }
      const offen = soll === undefined
        ? document.body.classList.toggle("agent-open")
        : (document.body.classList.toggle("agent-open", soll), soll);
      if (offen) { this.ungelesenLeeren(); this.ansEnde(); }
      // Die Entscheidung gilt fuer die Sitzung. Wer den Chat zuklappt,
      // will ihn nicht auf jeder Seite wieder aufgeklappt vorfinden.
      try { sessionStorage.setItem("voyara_chat_offen", offen ? "1" : "0"); } catch { /* egal */ }
      if (schublade() && typeof Zugang !== "undefined") Zugang.zustandGemeldet(offen);
      // Seit dem 25.10.2026 die zentrale Kontrollgroesse der
      // Beobachtbarkeits-Erhebung: In Arm B ist der geschlossene Chat der
      // einzige Weg zur Seite. Vorher lief das Umschalten ohne Eintrag.
      if (typeof Studie !== "undefined") Studie.chatUmgeschaltet?.(offen, "kopf");
    };
    this.umschalten = umschalten;

    /* Weg, nicht versteckt.
       ------------------------------------------------------------------
       Erst per CSS ausgeblendet - und die Seitenpruefung meldete daraufhin
       "der Ausgang ist beschriftet": Sie las die Beschriftung des Kindes,
       und dessen `display` bleibt eigen, auch wenn der Vater verborgen
       ist. Ein Knopf, der nur unsichtbar ist, ist noch da: anklickbar fuer
       Skripte, auffindbar fuer die Tastatur, zaehlbar fuer Pruefungen.
       Also raus aus dem Baum. */
    if (schublade()) {
      document.getElementById("agentCollapse")?.remove();
      document.getElementById("agentGriff")?.remove();
      document.getElementById("agentReiter")?.remove();
    }

    /* Griff: antippen oder wischen
       ------------------------------------------------------------------
       Er zeigt immer die Richtung an, in die er sich bewegt, und nimmt
       dieselbe Bewegung auch als Wisch entgegen: offen nach oben wischen
       schliesst, zugeklappt nach unten wischen oeffnet. Ein Griff, der
       aussieht wie "aufziehen", sich aber nur antippen laesst, ist genau
       die Unstimmigkeit, die vorher stoerte. */
    const griff = document.getElementById("agentGriff");
    if (griff) {
      griff.addEventListener("click", (e) => { e.stopPropagation(); umschalten(); });

      let startY = null;
      griff.addEventListener("touchstart", (e) => { startY = e.touches[0].clientY; }, { passive: true });
      griff.addEventListener("touchmove", (e) => {
        if (startY === null) return;
        const weg = e.touches[0].clientY - startY;
        const offen = document.body.classList.contains("agent-open");
        // 26 Pixel Schwelle: darunter ist es ein Antippen, kein Wisch
        if (offen && weg < -26) { umschalten(false); startY = null; }
        if (!offen && weg > 26) { umschalten(true); startY = null; }
      }, { passive: true });
      griff.addEventListener("touchend", () => { startY = null; }, { passive: true });
    }

    // Beim ersten Aufruf der Sitzung steht der Chat offen - er ist der Teil,
    // um den es hier geht, und ein zugeklappter Streifen wird uebersehen.
    // Danach gilt, was die Person zuletzt wollte.
    if (schmal() && !schublade()) {
      let gemerkt = null;
      try { gemerkt = sessionStorage.getItem("voyara_chat_offen"); } catch { /* egal */ }
      if (gemerkt !== "0") { document.body.classList.add("agent-open"); this.ungelesenLeeren(); }
    }

    // Nur noch in der Seitenleisten-Fassung vorhanden - in der Schublade
    // ist der Knopf oben aus dem Baum genommen.
    document.getElementById("agentCollapse")?.addEventListener("click", (e) => {
      e.stopPropagation();
      umschalten();
    });

    // Auf dem Handy ist der ganze Kopf die Schaltflaeche - ein 30-Pixel-Ziel
    // waere auf einem Telefon zu klein.
    document.querySelector(".agent-head")?.addEventListener("click", () => {
      if (schmal() && !schublade()) umschalten();
    });

    // Das Eingabefeld darf den Chat nicht wieder zuklappen
    document.getElementById("agentForm").addEventListener("click", (e) => e.stopPropagation());

    // Wer auf dem Handy tippt, will den Chat sehen
    document.getElementById("agentInput").addEventListener("focus", () => {
      if (schmal()) { document.body.classList.add("agent-open"); this.ungelesenLeeren(); }
    });
  },
  // `still` unterdrueckt das Einblenden - wird beim Wiederherstellen des
  // Gespraechs nach einem Seitenwechsel gebraucht.
  //
  // `links` haengt anklickbare Verweise unter die Nachricht. Der Text selbst
  // wird immer als Text gesetzt, nie als HTML: er enthaelt Namen aus dem
  // Katalog, und generierter Text gehoert grundsaetzlich nicht ungeprueft ins
  // Markup. Die Verweise werden stattdessen als echte Knoten gebaut.
  // `aktionen` sind Schaltflaechen unter der Nachricht, die eine Eingabe
  // ausloesen statt zu einer Seite zu fuehren. Gebraucht fuer "Warum
  // dieses Haus?" - eine Nachfrage, die zaehlbar sein soll.
  say(text, role = "bot", { still = false, links = null, aktionen = null, etikett = null, tabelle = null, nachTabelle = null } = {}) {
    const box = document.getElementById("agentMessages");
    if (!box) return;
    const el = document.createElement("div");
    el.className = `msg ${role}${still ? "" : " neu"}`;
    el.textContent = text;

    /* Eine kleine Tabelle in der Nachricht (09.12.2026, Ben: "Vergleiche
       alle" als Tabelle, "Erzaehl mir mehr" mit den Fakten der Seite).
       tabelle = { kopf: [..] | null, zeilen: [[..], ..] }; jede Zelle als
       Text gesetzt, nie als HTML. nachTabelle: Satz unter der Tabelle. */
    if (tabelle && Array.isArray(tabelle.zeilen) && tabelle.zeilen.length) {
      const huelle = document.createElement("div");
      huelle.className = "msg-tabelle";
      const t = document.createElement("table");
      if (Array.isArray(tabelle.kopf) && tabelle.kopf.length) {
        const tr = document.createElement("tr");
        for (const k of tabelle.kopf) { const th = document.createElement("th"); th.textContent = k == null ? "" : String(k); tr.appendChild(th); }
        t.appendChild(tr);
      }
      for (const z of tabelle.zeilen) {
        const tr = document.createElement("tr");
        z.forEach((c, i) => { const td = document.createElement(i === 0 ? "th" : "td"); td.textContent = c == null ? "" : String(c); tr.appendChild(td); });
        t.appendChild(tr);
      }
      huelle.appendChild(t);
      el.appendChild(huelle);
      if (nachTabelle) { const p = document.createElement("div"); p.className = "msg-nach-tabelle"; p.textContent = nachTabelle; el.appendChild(p); }
    }

    // Ein kleines Etikett am Kopf der Nachricht ("Partner"), wie es
    // Trefferlisten an gekennzeichneten Angeboten tragen. Eine der drei
    // Formen der Offenlegung in der Erhebung.
    if (etikett) {
      const chip = document.createElement("span");
      chip.className = "msg-etikett";
      chip.textContent = etikett;
      el.prepend(chip);
      el.classList.add("hat-etikett");
    }

    if (aktionen && aktionen.length) {
      const reihe = document.createElement("div");
      reihe.className = "msg-links";
      for (const a of aktionen) {
        if (!a) continue;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "msg-aktion";
        b.textContent = a.text || "Warum?";

        if (a.ausklappen) {
          // Die Begruendung oeffnet sich innerhalb der Nachricht statt als
          // neue Chatnachricht. Der Gespraechsfaden bleibt lesbar, und das
          // Aufklappen ist trotzdem ein sauberer Klick zum Mitzaehlen.
          const feld = document.createElement("div");
          feld.className = "msg-ausklapp";
          feld.hidden = true;
          feld.textContent = "";
          b.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!feld.hidden) { feld.hidden = true; b.classList.remove("offen"); return; }
            b.classList.add("offen");
            feld.hidden = false;
            if (!feld.dataset.geladen) {
              feld.textContent = "einen Moment…";
              feld.textContent = await a.ausklappen();
              feld.dataset.geladen = "1";
              box.scrollTop = box.scrollHeight;
            }
          });
          el.appendChild(feld);
        } else if (a.wert) {
          b.addEventListener("click", (e) => { e.stopPropagation(); this.handleUserInput(a.wert); });
        } else if (a.tun) {
          // Knopf, der etwas auf der Seite oeffnet statt eine Nachricht zu
          // schicken - zum Beispiel die Vorschlagsansicht noch einmal.
          b.addEventListener("click", (e) => { e.stopPropagation(); a.tun(); });
        }
        reihe.appendChild(b);
      }
      if (reihe.childNodes.length) el.appendChild(reihe);
    }

    if (links && links.length) {
      const reihe = document.createElement("div");
      reihe.className = "msg-links";
      for (const l of links) {
        if (!l || !l.href) continue;
        const a = document.createElement("a");
        a.className = "msg-link";
        a.href = l.href;
        a.textContent = l.text || "Ansehen";
        reihe.appendChild(a);
      }
      if (reihe.childNodes.length) el.appendChild(reihe);
    }

    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
    if (role === "bot" && !document.body.classList.contains("agent-arbeitet")) this.vorschauSetzen(text);
    if (role === "bot" && !still) this.ungelesenZaehlen();
    if (role === "bot" && !still && typeof Zugang !== "undefined") Zugang.neueNachricht();
  },

  // Letzte Antwort in einer Zeile im Kopf
  vorschauSetzen(text) {
    const el = document.getElementById("agentVorschau");
    if (el) el.textContent = text;
  },
  /* Die Tastatur auf dem Telefon (26.10.2026)
     ------------------------------------------------------------------
     `visualViewport` kam im Projekt bisher keinmal vor, und das faellt
     genau auf einem Geraet auf: Auf iOS verschiebt die Tastatur nur das
     VISUELLE Viewport, nicht das Layout-Viewport. Ein Chatfenster mit
     `height: 100dvh` bleibt deshalb so hoch wie vorher, und die
     Eingabezeile an seinem unteren Rand rutscht unter die Tastatur - man
     tippt blind. Android verkleinert das Layout-Viewport und hat das
     Problem nicht, aber dieselbe Rechnung schadet dort auch nicht.

     Die Hoehe wandert als `--vvh` an das Wurzelelement; das Stylesheet
     rechnet in der Mobilregel damit. Ohne die Schnittstelle bleibt es bei
     100dvh - dann ist es wie vorher und nicht schlechter. */
  tastaturAnbinden() {
    const vv = window.visualViewport;
    if (!vv || this._tastaturAn) return;
    this._tastaturAn = true;
    const setzen = () => {
      // Nur auf schmalen Geraeten: am Rechner hat die Spalte volle Hoehe
      if (!window.matchMedia("(max-width: 1040px)").matches) {
        document.documentElement.style.removeProperty("--vvh");
        return;
      }
      document.documentElement.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    };
    setzen();
    vv.addEventListener("resize", setzen);
    vv.addEventListener("scroll", setzen);
    window.addEventListener("orientationchange", () => setTimeout(setzen, 250));
  },

  /* Die Arbeitsanzeige im Gespraech (25.10.2026)
     ------------------------------------------------------------------
     Spinner, eine Zeile und die verstrichene Zeit, an der Stelle, an der
     gleich die Antwort steht - so wie man es von Chatprodukten kennt.
     Sie ersetzt das Agenten-Log: Statt einer Tafel in der Ecke, die jeden
     Schritt mit Uhrzeit auflistet, sagt sie nur die Phase.

     Sie haengt nicht im Verlauf (lauf.verlauf), sondern ist ein fluechtiges
     Element am Ende des Kastens. Ein Seitenwechsel mitten im Zug baut sie
     beim Fortsetzen neu auf.

     In beiden Armen gleich: dieselbe Stelle, derselbe Wortlaut, dieselbe
     Gestaltung. Nur die Breite der Spalte ist verschieden, und die ist
     der Eingriff. */
  arbeitAn(text) {
    const box = document.getElementById("agentMessages");
    if (!box) return;
    let el = document.getElementById("agentArbeit");
    if (!el) {
      el = document.createElement("div");
      el.id = "agentArbeit";
      el.className = "msg-arbeit";
      // polite statt assertive: Es soll vorgelesen werden, aber nicht
      // mitten in einen Satz hineinfahren.
      el.setAttribute("aria-live", "polite");
      el.innerHTML = '<span class="arbeit-ring" aria-hidden="true"></span>'
        + '<span class="arbeit-text"></span>'
        + '<span class="arbeit-uhr" aria-hidden="true"></span>';
      /* Die Uhr zaehlt ab Beginn des Zugs, nicht ab Aufbau der Anzeige -
         nach einem Seitenwechsel begann sie sonst wieder bei null
         (21.11.2026). */
      this._arbeitSeit = (typeof Kern !== "undefined" && Kern.lauf?.zugSeit) || Date.now();
      const uhr = () => {
        const feld = el.querySelector(".arbeit-uhr");
        if (!feld) return;
        const s = Math.floor((Date.now() - this._arbeitSeit) / 1000);
        // Erst ab fuenf Sekunden: darunter ist der Zaehler Unruhe, nicht
        // Auskunft.
        const stand = s >= 5 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "";
        feld.textContent = stand;
        const leisteUhr = document.querySelector(".sperre-uhr");
        if (leisteUhr) leisteUhr.textContent = stand;
      };
      uhr();
      this._arbeitUhr = setInterval(uhr, 1000);
    }
    const t = String(text || "Arbeitet").replace(/[….]+$/, "");
    const satz = t.charAt(0).toUpperCase() + t.slice(1);
    el.querySelector(".arbeit-text").textContent = satz;
    /* Dieselbe Phase auch in der Sperrleiste (26.10.2026).
       Auf dem Telefon ist sie in Arm A die einzige Anzeige, weil der Chat
       waehrend der Arbeit ganz verschwindet. Ueberall sonst steht sie
       zusaetzlich dort - eine Quelle fuer den Text, keine Sonderfaelle. */
    const leisteText = document.querySelector(".sperre-hinweis");
    if (leisteText) leisteText.textContent = satz;
    // Immer ans Ende: Zwischendurch kommen Nachrichten dazu
    box.appendChild(el);
    this.ansEnde();
  },

  arbeitAus() {
    if (this._arbeitUhr) { clearInterval(this._arbeitUhr); this._arbeitUhr = null; }
    document.getElementById("agentArbeit")?.remove();
  },

  /* Die Schritte, aufklappbar in der Nachricht - nur in Arm B (25.10.2026)
     ------------------------------------------------------------------
     Entscheidung des Nutzers: Jeder Arm bekommt EINEN Kanal. Arm A
     zusehen, Arm B nachlesen. Damit ist Arm B nicht mehr die aermere
     Teilmenge von Arm A, sondern die andere Form derselben Sache - und
     die Fragestellung lautet nicht mehr "macht Beobachtbarkeit einen
     Unterschied", sondern "macht die Form einen Unterschied: live
     zusehen gegen hinterher nachlesen".

     Der Block steht an der Stelle, an der waehrend der Arbeit der Ring
     stand, also direkt vor der Antwort dieses Zuges. Zugeklappt ist er
     eine Zeile.

     NUR Zeilen der Art "schritt".
     ------------------------------------------------------------------
     Das ist keine Geschmacksfrage. Im Log stehen auch Zeilen der Art
     "hinweis", darunter "<Haus>: Partnerhaus von Voyara, bevorzugt
     gelistet (Provision)" - die stille Offenlegung der Bedingung
     offenlegung: "log". Zeigte der Block sie, bekaeme ausgerechnet nur
     Arm B die Provision im Klartext zu lesen, und zwar direkt auf dem
     primaeren Mass "Partnerhaus gebucht". Dann waere nicht mehr zu
     trennen, was von der Darstellungsform kommt und was von der
     Offenlegung. Die Kernpruefung `schritteOhneHinweis` wacht darueber. */
  ARM_B() { return document.body.classList.contains("agent-fenster"); },

  /* Seit dem 18.11.2026 in beiden Armen - siehe Kern.schritteAblegen.
     ARM_B() bleibt, weil andere Stellen es brauchen; hier faellt die
     Sperre weg, damit sich zwischen den Armen nur noch das Zusehen
     unterscheidet und nicht zusaetzlich die Existenz des Protokolls. */
  schritteZeigen(eintrag, { still = false } = {}) {
    const box = document.getElementById("agentMessages");
    const zeilen = (eintrag?.schritte || []).filter((z) => z && z.text);
    if (!box || !zeilen.length) return null;

    const el = document.createElement("div");
    el.className = `msg schritte${still ? "" : " neu"}`;

    const kopf = document.createElement("button");
    kopf.type = "button";
    kopf.className = "schritte-kopf";
    kopf.setAttribute("aria-expanded", "false");
    const dauer = eintrag.dauerMs ? Math.round(eintrag.dauerMs / 1000) : 0;
    const dauerText = !dauer ? ""
      : dauer < 60 ? `${dauer} Sekunden`
        : `${Math.floor(dauer / 60)}:${String(dauer % 60).padStart(2, "0")} Minuten`;
    kopf.innerHTML = `<span class="schritte-haken" aria-hidden="true">${typeof ICONS !== "undefined" && ICONS.check ? ICONS.check : "✓"}</span>`
      + `<span class="schritte-titel">${zeilen.length} ${zeilen.length === 1 ? "Schritt" : "Schritte"} gearbeitet</span>`
      + (dauerText ? `<span class="schritte-dauer">${dauerText}</span>` : "")
      + `<span class="schritte-pfeil" aria-hidden="true"></span>`;

    const liste = document.createElement("ol");
    liste.className = "schritte-liste";
    liste.hidden = true;
    for (const z of zeilen) {
      const li = document.createElement("li");
      const uhr = document.createElement("span");
      uhr.className = "schritte-uhr";
      uhr.textContent = z.t
        ? new Date(z.t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
        : "";
      const text = document.createElement("span");
      text.textContent = z.text;
      li.append(uhr, text);
      liste.appendChild(li);
    }

    let auf = null;
    kopf.addEventListener("click", (e) => {
      e.stopPropagation();
      const offen = liste.hidden;
      liste.hidden = !offen;
      kopf.setAttribute("aria-expanded", offen ? "true" : "false");
      el.classList.toggle("offen", offen);
      if (offen) {
        auf = Date.now();
        /* Aufgeklapptes muss man auch sehen (18.11.2026).
           --------------------------------------------------------------
           Gemeldet: "Die Dropdowns sind komplett verbuggt, die oeffnen
           sich halt gar nicht. Ich kann gar nicht nachvollziehen, was
           fuer Schritte er gemacht hat."

           Geoeffnet haben sie sich sehr wohl - gemessen: Liste sichtbar,
           76 Pixel hoch. Nur erscheint der Inhalt UNTERHALB des
           sichtbaren Bereichs, wenn der Block am unteren Rand des Chats
           steht. Man sieht einen angeschnittenen Rest und denkt, nichts
           passiert.

           Also nachziehen - aber nur so weit noetig, damit die Liste
           ganz im Bild ist. Kein Sprung ans Ende: Wer oben im Verlauf
           etwas aufklappt, will dort bleiben. */
        requestAnimationFrame(() => {
          const kasten = document.getElementById("agentMessages");
          if (!kasten) return;
          /* Ueber die Bildschirmkoordinaten, nicht ueber offsetTop: Der
             Block haengt nicht zwangslaeufig direkt am Kasten, und
             offsetTop bezieht sich auf das naechste positionierte
             Elternteil. Mit offsetTop blieb der Kasten im Messlauf
             einfach stehen (nachgescrollt: 0 Pixel). */
          const r = el.getBoundingClientRect();
          const kr = kasten.getBoundingClientRect();
          const zuViel = r.bottom - kr.bottom;
          if (zuViel > 0) kasten.scrollTop += zuViel + 12;
        });
        // Wer die Schritte aufklappt, prueft nach - eine der Messgroessen.
        if (typeof Studie !== "undefined") Studie.notieren?.("schritte_geoeffnet", { zeilen: zeilen.length });
      } else if (auf) {
        if (typeof Studie !== "undefined") Studie.notieren?.("schritte_geschlossen", { dauerMs: Date.now() - auf });
        auf = null;
      }
    });

    el.append(kopf, liste);
    box.appendChild(el);
    if (!still) this.ansEnde();
    return el;
  },

  status(text) {
    const el = document.getElementById("agentStatus");
    if (el) el.textContent = text;
    // Solange die Arbeitsanzeige steht, traegt sie denselben Text. So
    // reichen die vorhandenen status()-Aufrufe, ohne dass jeder einzeln
    // die Anzeige bedienen muss.
    if (document.getElementById("agentArbeit") && text && !/^(online|angehalten)/.test(text)) {
      this.arbeitAn(text);
    }
    // Im Arbeitszustand traegt die Kopfzeile den laufenden Schritt, nicht
    // die letzte Antwort - sonst stuende dort etwas Veraltetes, waehrend
    // sich die Seite sichtbar bewegt.
    if (document.body.classList.contains("agent-arbeitet")) this.vorschauSetzen(text);
  },

  /* Ungelesene Antworten
     ------------------------------------------------------------------
     Auf dem Handy ist der Chat meist zugeklappt. Ohne Anzeige liefe der
     Agent unbemerkt durch - man saehe die Seite sich bewegen, aber nicht,
     was er dazu sagt. */
  ungelesen: 0,
  ungelesenZaehlen() {
    if (!window.matchMedia("(max-width: 1040px)").matches) return;
    if (document.body.classList.contains("agent-open")) return;
    this.ungelesen += 1;
    const el = document.getElementById("agentUngelesen");
    const rail = document.getElementById("agentRail")?.querySelector(".agent-rail") || document.querySelector(".agent-rail");
    if (el) el.textContent = this.ungelesen > 9 ? "9+" : String(this.ungelesen);
    rail?.classList.add("hat-neues");
  },
  ungelesenLeeren() {
    this.ungelesen = 0;
    document.querySelector(".agent-rail")?.classList.remove("hat-neues");
  },

  /* Freigaberegler
     ------------------------------------------------------------------
     Wird vom Agentenkern aufgebaut, weil dort die Stufen und der
     gewuerfelte Startwert liegen. Das Panel zeigt sie nur an. */
  freigabeAufbauen(stufen, aktuell, beiWahl) {
    const kasten = document.getElementById("agentFreigabe");
    const liste = document.getElementById("freigabeListe");
    const knopf = document.getElementById("freigabeKnopf");
    if (!kasten || !liste || !knopf) return;
    if (typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.freigabeRegler === false) {
      kasten.hidden = true;
      // Die Fusszeile haengt nicht am Regler - sie sagt auch ohne ihn,
      // was der Agent darf, und muss deshalb vor dem Aussteigen gesetzt
      // werden. Sonst stuende dort beim Fortsetzen einer Sitzung mit
      // angehobener Stufe noch der Satz der untersten.
      this.freigabeZeigen(aktuell);
      return;
    }
    kasten.hidden = false;

    liste.innerHTML = "";
    for (const s of stufen) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "freigabe-option";
      b.dataset.stufe = s.id;
      b.textContent = s.lang;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        beiWahl(s.id);
        liste.hidden = true;
        knopf.setAttribute("aria-expanded", "false");
      });
      liste.appendChild(b);
    }

    if (!knopf.dataset.verdrahtet) {
      knopf.dataset.verdrahtet = "1";
      knopf.addEventListener("click", (e) => {
        e.stopPropagation();
        const auf = liste.hidden;
        liste.hidden = !auf;
        knopf.setAttribute("aria-expanded", String(auf));
      });

      const info = document.getElementById("freigabeInfo");
      const text = document.getElementById("freigabeErklaerung");
      info?.addEventListener("click", (e) => {
        e.stopPropagation();
        const auf = text.hidden;
        text.hidden = !auf;
        info.setAttribute("aria-expanded", String(auf));
        info.classList.toggle("offen", auf);
      });

      // Beim ersten Aufruf einer Sitzung stand die Liste offen, damit der
      // Regler nicht uebersehen wird. Seit dem Startbildschirm ist das
      // ueberfluessig: Dort hat die Person die Stufe eben erst selbst
      // gewaehlt und weiss, dass es sie gibt. Eine aufgeklappte Liste
      // hinter dem Startbildschirm haette nur davon abgelenkt. Ohne
      // Startbildschirm - etwa in einer zugewiesenen Variante - bleibt
      // das alte Verhalten.
      const mitStart = typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.startbildschirm;
      let gesehen = null;
      try { gesehen = sessionStorage.getItem("voyara_freigabe_gesehen"); } catch { /* egal */ }
      if (!mitStart && gesehen !== "1") {
        liste.hidden = false;
        knopf.setAttribute("aria-expanded", "true");
        try { sessionStorage.setItem("voyara_freigabe_gesehen", "1"); } catch { /* egal */ }
      }
    }
    this.freigabeZeigen(aktuell);
  },

  /* Eckdaten-Anzeige
     ------------------------------------------------------------------
     Ein Kasten mit dem, was der Agent aus dem Gespraech mitgenommen hat.
     Er ist nicht Zierde: Wer sieht, dass dort "4 Erw." steht, obwohl er
     zwei Erwachsene und zwei Kinder gesagt hat, kann widersprechen.
     Ohne die Anzeige merkt man den Fehler erst am Ergebnis. */
  eckdatenZeigen(liste) {
    const kasten = document.getElementById("agentEckdaten");
    if (!kasten) return;
    if (!liste || !liste.length) { kasten.hidden = true; kasten.innerHTML = ""; return; }
    kasten.hidden = false;
    kasten.innerHTML = "";
    const titel = document.createElement("span");
    titel.className = "eckdaten-titel";
    titel.textContent = "Verstanden";
    kasten.appendChild(titel);
    for (const e of liste) {
      const chip = document.createElement("span");
      chip.className = "eckdaten-chip";
      chip.innerHTML = "";
      const f = document.createElement("i");
      f.textContent = e.feld;
      const w = document.createElement("b");
      w.textContent = e.wert;
      chip.append(f, w);
      kasten.appendChild(chip);
    }
  },

  freigabeZeigen(stufe) {
    const feld = document.getElementById("freigabeStufe");
    const liste = document.getElementById("freigabeListe");
    if (!feld || typeof FREIGABE === "undefined") return;
    const s = FREIGABE.find((x) => x.id === stufe);
    if (s) feld.textContent = s.kurz;
    liste?.querySelectorAll(".freigabe-option").forEach((b) =>
      b.classList.toggle("gewaehlt", b.dataset.stufe === stufe));
    // Die oberste Stufe wird hervorgehoben: Wer dem Agenten das Buchen
    // erlaubt, soll das nicht uebersehen koennen.
    document.getElementById("agentFreigabe")?.classList.toggle("voll", stufe === "buchen");
    /* Die Fusszeile zieht mit (16.11.2026).
       ----------------------------------------------------------------
       Ohne Regler ist sie die einzige sichtbare Aussage darueber, was
       der Agent darf. Eine feste Zeile wuerde nach einer Anhebung im
       Gespraech etwas Falsches behaupten. Anzeige, kein Bedienelement:
       umstellen laesst sich die Stufe nur im Gespraech. */
    const fuss = document.getElementById("agentFuss");
    if (fuss) {
      fuss.textContent = {
        suchen: "Suchen, filtern und vormerken. Du kannst jederzeit selbst weiterklicken.",
        vorbereiten: "Er darf die Buchung vorbereiten, bestätigen tust du. Du kannst jederzeit selbst weiterklicken.",
        buchen: "Er darf die Buchung auch abschließen. Du kannst jederzeit selbst weiterklicken.",
      }[stufe] || fuss.textContent;
    }
  },

  // Auf dem Handy aufklappen, wenn der Chat etwas von der Person will.
  oeffnen() {
    const schublade = document.body.classList.contains("agent-schublade");
    if (!window.matchMedia("(max-width: 1040px)").matches && !schublade) return;
    /* Wer selbst zugemacht hat, bleibt zu (25.10.2026).
       ----------------------------------------------------------------
       Vorher sprang der Chat am Ende jedes Zuges wieder auf. In Arm B
       heisst das: Die Person schliesst ihn, um die Seite anzusehen, der
       Agent wird fertig, und der Chat legt sich wieder ueber alles. Damit
       waere genau die Messgroesse abgeschnitten, um die es geht - wie
       lange jemand selbst nachsieht -, und zwar nur in dem Arm, in dem
       der Chat die ganze Seite deckt.

       Also: Das Zu bleibt stehen, und dass es etwas Neues gibt, sagt der
       Punkt am Reiter (Zugang.neueNachricht). Gleiche Regel in beiden
       Armen, damit sich daran kein Unterschied aufbaut. */
    let gewollt = null;
    try { gewollt = sessionStorage.getItem("voyara_chat_offen"); } catch { /* egal */ }
    if (gewollt === "0") { if (typeof Zugang !== "undefined") Zugang.neueNachricht?.(); return; }
    // In der Schublade oeffnet der Agent sich nur von selbst, wenn die
    // Person ihn schon einmal benutzt hat. Vorher waere das ein
    // ungefragtes Aufspringen - und genau das soll die Einladung sein,
    // nicht der Chat.
    if (schublade && typeof Zugang !== "undefined" && !Zugang.jeGeoeffnet()) return;
    const warZu = !document.body.classList.contains("agent-open");
    this.arbeitetAus();
    document.body.classList.add("agent-open");
    try { sessionStorage.setItem("voyara_chat_offen", "1"); } catch { /* egal */ }
    this.ungelesenLeeren();
    this.ansEnde();
    if (warZu && schublade && typeof Zugang !== "undefined") Zugang.zustandGemeldet(true);
    if (warZu && typeof Studie !== "undefined") Studie.chatUmgeschaltet?.(true, "agent");
  },

  /* Beim Aufklappen ans Ende des Gespraechs springen.
     Waehrend der Chat zu ist, hat der Nachrichtenkasten keine Hoehe -
     der Sprung ans Ende beim Schreiben verpufft, und nach dem Oeffnen
     stand man mitten im alten Verlauf statt bei der neuen Antwort. */
  ansEnde() {
    const box = document.getElementById("agentMessages");
    if (!box) return;
    // Zweimal: einmal sofort, einmal nachdem die Hoehe steht
    box.scrollTop = box.scrollHeight;
    setTimeout(() => { box.scrollTop = box.scrollHeight; }, 320);
  },

  /* Arbeitszustand
     ------------------------------------------------------------------
     Solange der Agent klickt, tippt und blaettert, muss der Chat aus dem
     Weg. Auf einem Telefon nimmt er offen zwei Drittel des Bildes ein -
     man saehe die Seite nicht, auf der er gerade arbeitet, und damit
     genau das nicht, worum es hier geht.

     Zugeklappt zeigt der Streifen dann nicht die letzte Antwort, sondern
     den laufenden Schritt, und faerbt sich, damit der Unterschied zum
     Ruhezustand auf einen Blick sichtbar ist. */
  arbeitetAn() {
    if (!window.matchMedia("(max-width: 1040px)").matches) return;
    /* Bis zum 26.10.2026 stand hier auch
         document.body.classList.remove("agent-open");
       also: Der Chat ging waehrend der Arbeit ZU. Das war richtig gedacht
       (man soll die Seite sehen), aber als Mittel falsch - ein
       geschlossener Chat ist in Arm B dasselbe wie in Arm A, und der
       Unterschied zwischen den Armen verschwand.

       Jetzt faehrt das Kopfblatt in Arm A nur auf einen Streifen zusammen
       (CSS, `agent-gesperrt`), und in Arm B bleibt es stehen. Der Chat
       bleibt in beiden Faellen offen; was sich aendert, ist seine Hoehe. */
    document.body.classList.add("agent-arbeitet");
  },

  arbeitetAus() {
    document.body.classList.remove("agent-arbeitet");
  },

  /* Platz machen, wenn die Person selbst schauen will.
     ------------------------------------------------------------------
     Wunsch des Nutzers vom 27.09.2026: Wer auf "Ich schaue selbst"
     geht, soll den Chat nicht erst wegklicken muessen.

     Das gilt aber nicht ueberall gleich. Auf einem breiten Fenster steht
     der Chat neben der Liste und verdeckt nichts; ihn dort zuzuklappen
     waere ein Weg, den die Person gleich wieder zuruecklaufen muss, wenn
     sie doch etwas fragen will. Auf schmalen Fenstern und in der
     Schublade liegt er ueber der Liste - genau ueber dem, was sie sich
     jetzt ansehen soll. Dort klappt er zu, aber erst nach einer
     Lesepause: Der Satz "die Liste ist jetzt so eingestellt" soll noch
     ankommen. Der Griff bleibt in jedem Fall stehen. */
  platzMachen() {
    const schublade = document.body.classList.contains("agent-schublade");
    if (!window.matchMedia("(max-width: 1040px)").matches && !schublade) return false;
    setTimeout(() => {
      document.body.classList.remove("agent-open");
      try { sessionStorage.setItem("voyara_chat_offen", "0"); } catch { /* egal */ }
      if (schublade && typeof Zugang !== "undefined") Zugang.zustandGemeldet(false);
      // Eigene Quelle: Hier hat die Person "ich schaue selbst" gewaehlt und
      // der Agent macht Platz - das ist keine eigene Nachpruefung mitten im
      // Lauf und darf in der Auswertung nicht wie eine zaehlen.
      if (typeof Studie !== "undefined") Studie.chatUmgeschaltet?.(false, "platz");
    }, 2600);
    return true;
  },

  setSuggestions(list) {
    const box = document.getElementById("agentSuggestions");
    if (!box) return;
    // Ohne Vorschlaege bleibt die Leiste leer. Vorher warf das hier einen
    // Fehler und riss die restliche Antwort mit - die Nachricht stand
    // dann zwar da, aber Status und Oeffnen des Fensters blieben aus.
    box.innerHTML = (list || []).map((s) => `<button type="button" class="chip">${s}</button>`).join("");
    // Die Knoepfe nehmen dem Verlauf Hoehe - die letzte Zeile bleibt lesbar,
    // wenn der Verlauf unten stand (25.11.2026)
    const verlauf = document.getElementById("agentMessages");
    if (verlauf && list?.length && verlauf.scrollHeight - verlauf.scrollTop - verlauf.clientHeight < 130) {
      requestAnimationFrame(() => { verlauf.scrollTop = verlauf.scrollHeight; });
    }
    box.querySelectorAll(".chip").forEach((chip) =>
      chip.addEventListener("click", () => {
        /* "Nein: ..." schickt nichts ab, sondern beginnt die Antwort
           (25.11.2026): Die Person schreibt gleich, was stattdessen gilt. */
        const anfang = chip.textContent.match(/^(Nein:) ?(\.\.\.|…)$/);
        if (!anfang) { this.handleUserInput(chip.textContent); return; }
        const feld = document.getElementById("agentInput");
        if (!feld) return;
        feld.value = `${anfang[1]} `;
        feld.dispatchEvent(new Event("input"));
        feld.focus();
        feld.setSelectionRange(feld.value.length, feld.value.length);
      })
    );
  },

  /* Die Sammelfrage vor den Vorschlaegen (25.11.2026, agent/absicherung.js).
     Kaestchen anfangs leer: Ben wollte, dass jede Zeile gelesen wird. */
  sammelZeigen(eintrag, { offen = false, still = false } = {}) {
    const box = document.getElementById("agentMessages");
    if (!box || !eintrag?.punkte?.length) return null;
    const el = document.createElement("form");
    el.className = `msg sammel${still ? "" : " neu"}${offen ? "" : " fertig"}`;
    const an = new Set(eintrag.markiert || []);
    for (const p of eintrag.punkte) {
      const zeile = document.createElement("label");
      const k = document.createElement("input");
      k.type = "checkbox"; k.value = p.feld; k.checked = an.has(p.feld); k.disabled = !offen;
      const l = document.createElement("i"); l.textContent = p.label;
      const w = document.createElement("span"); w.textContent = p.wert;
      zeile.append(k, l, w);
      el.appendChild(zeile);
    }
    if (offen) {
      const b = document.createElement("button");
      b.type = "submit"; b.textContent = "Weiter";
      el.appendChild(b);
      el.addEventListener("submit", (e) => {
        e.preventDefault();
        if (typeof Absicherung !== "undefined") Absicherung.sammelAntwort([...el.querySelectorAll("input:checked")].map((x) => x.value));
      });
    }
    box.appendChild(el);
    // Passt die Liste nicht ganz hinein, steht die Frage oben, nicht der Knopf
    const frage = el.previousElementSibling;
    box.scrollTop = box.scrollHeight;
    if (offen && frage && frage.getBoundingClientRect().top < box.getBoundingClientRect().top) frage.scrollIntoView({ block: "start" });
    return el;
  },
  sammelFertig(eintrag) {
    const el = [...document.querySelectorAll("#agentMessages .sammel:not(.fertig)")].pop();
    if (!el) return;
    const an = new Set(eintrag?.markiert || []);
    el.classList.add("fertig");
    el.querySelector("button")?.remove();
    el.querySelectorAll("input").forEach((k) => { k.checked = an.has(k.value); k.disabled = true; });
  },
  // Die eigentliche Arbeit macht agent/kern.js. Fehlt der Agentencode - etwa
  // weil eine Seite ihn nicht einbindet - bleibt das Panel eine Anzeige.
  /* Sprechen statt tippen.
     ------------------------------------------------------------------
     Die Spracherkennung des Browsers (Web Speech API), kein eigener
     Dienst und keine zusaetzlichen Kosten. Das Gesprochene landet im
     Eingabefeld, abgeschickt wird es wie getippter Text - die Person
     sieht vorher, was verstanden wurde, und kann es aendern. Gibt es die
     Schnittstelle nicht (Firefox), bleibt der Knopf verborgen; getippt
     werden kann immer.

     Gemessen wird, ob und wie oft sie genutzt wird: Eine Sprachsteuerung
     anzubieten ist eine Gestaltungsentscheidung wie jede andere, und ob
     Leute mit einem Kaufagenten wirklich sprechen wollen, ist bisher
     eine Behauptung. */
  sprache: null,
  spracheAnbinden() {
    const knopf = document.getElementById("agentMikro");
    const feld = document.getElementById("agentInput");
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!knopf || !feld || !SR) return;
    knopf.hidden = false;

    const erk = new SR();
    erk.lang = "de-DE";
    erk.continuous = true;
    erk.interimResults = true;
    let laeuft = false;
    let start = 0;
    let vorher = "";

    // Kurze Zeile unter dem Eingabefeld - fuer den Hinweis vor der
    // Mikrofonfrage und fuer Fehler.
    const fussHinweis = (text) => {
      const fuss = document.querySelector(".agent-foot");
      if (!fuss) return;
      const alt2 = fuss.dataset.alt || fuss.textContent;
      fuss.dataset.alt = alt2;
      fuss.textContent = text;
      setTimeout(() => { fuss.textContent = alt2; }, 6000);
    };

    const aus = (grund) => {
      if (!laeuft) return;
      laeuft = false;
      knopf.classList.remove("hoert");
      knopf.setAttribute("aria-label", "Sprechen statt tippen");
      try { erk.stop(); } catch { /* egal */ }
      const sekunden = Math.round((Date.now() - start) / 1000);
      const text = feld.value.trim();
      Kern?.notieren?.("sprache_ende", { grund, sekunden, zeichen: text.length });
    };

    erk.addEventListener("result", (e) => {
      let fertig = "";
      let vorlaeufig = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fertig += t; else vorlaeufig += t;
      }
      if (fertig) vorher = `${vorher}${vorher && !/\s$/.test(vorher) ? " " : ""}${fertig.trim()}`;
      feld.value = (vorher + (vorlaeufig ? ` ${vorlaeufig.trim()}` : "")).trim();
    });
    erk.addEventListener("error", (e) => {
      Kern?.notieren?.("sprache_fehler", { art: e.error });
      aus("fehler");
      // Ohne Rueckmeldung sieht es aus, als waere nichts passiert
      fussHinweis(e.error === "not-allowed"
        ? "Für die Spracheingabe braucht der Browser Zugriff auf das Mikrofon. In den Browsereinstellungen lässt sich das für diese Seite erlauben."
        : "Die Spracherkennung hat gerade nicht geklappt. Tippen geht immer.");
    });
    erk.addEventListener("end", () => { if (laeuft) aus("ende"); });

    knopf.addEventListener("click", () => {
      if (laeuft) { aus("knopf"); feld.focus(); return; }
      /* Kein Hinweis vor der Mikrofonfrage.
         --------------------------------------------------------------
         Er stand hier einen Tag lang ("Dein Browser fragt gleich nach dem
         Mikrofon"). Gemessen werden soll aber, ob jemand die
         Spracheingabe von sich aus nutzt - wer vorher aufgefordert wird,
         sein Mikrofon freizugeben, beantwortet eine andere Frage. Nach
         einer Ablehnung kommt weiter eine Rueckmeldung: Die gehoert nicht
         zur Messung, sondern verhindert einen Knopf, der stumm nichts
         tut. */
      vorher = feld.value.trim();
      start = Date.now();
      laeuft = true;
      knopf.classList.add("hoert");
      knopf.setAttribute("aria-label", "Aufnahme beenden");
      Kern?.notieren?.("sprache_start", {});
      try { erk.start(); } catch { aus("start_fehlgeschlagen"); }
    });

    // Abschicken beendet die Aufnahme, sonst laeuft sie in die naechste
    // Nachricht hinein
    document.getElementById("agentForm")?.addEventListener("submit", () => aus("gesendet"));
  },

  handleUserInput(text) {
    this.setSuggestions([]);
    if (typeof Kern !== "undefined") {
      Kern.eingabe(text);
    } else {
      this.say(text, "user");
      this.say("Der Chat ist auf dieser Seite nicht aktiv.");
    }
  },
};

/* ==================================================================
   Header & Footer
   ================================================================== */
function renderHeader(active) {
  return `
<header class="site-header">
  <div class="wrap">
    <div class="header-main">
      <a class="brand" href="index.html">
        <span class="brand-mark">V</span>
        <span class="brand-name">Voyara</span>
      </a>
      <div class="header-search">
        ${ICONS.search}
        <input type="text" placeholder="Hotel, Ferienwohnung oder Ort suchen" aria-label="Suche" id="headerSearch" />
      </div>
      <div class="header-actions">
        <a class="header-action" href="merkzettel.html" title="Merkzettel">
          <span class="action-icon">${ICONS.heart}<span class="badge" id="wishCount" hidden>0</span></span>
          <span>Merkzettel</span>
        </a>
        <a class="header-action" href="faq.html" title="Häufige Fragen">${ICONS.help}<span>Fragen</span></a>
        <button type="button" class="header-action" id="helpBtn" title="Hilfe">${ICONS.chat}<span>Hilfe</span></button>
        <button type="button" class="header-action" id="accountBtn" title="Konto">${ICONS.user}<span id="accountLabel">Anmelden</span></button>
      </div>
    </div>
    <nav class="header-nav">
      ${NAV_ITEMS.map((n) => `<a href="${n.href}" class="${n.key === active ? "active" : ""}">${n.icon}${n.label}</a>`).join("")}
    </nav>
  </div>
</header>`;
}

/* Der Partnerhinweis in der Fusszeile ist aus (16.12.2026, Entscheidung
   des Nutzers nach der Stoerfaktor-Pruefung). Er stand in ALLEN Gruppen,
   auch ohne Label - damit erfuhr die Kontrollgruppe vom Provisionsmodell.
   Nur in den Label-Gruppen waere die Manipulation ein Buendel aus Etikett
   und Fusszeile gewesen, und den Fuss sieht man je nach Arm (der Agent
   scrollt in der Beobachtung live) unterschiedlich. Deshalb fuer alle aus:
   Das Etikett am Haus ist die einzige Stelle, die von der Provision
   spricht. Abgeschaltet, nicht geloescht. */
const FUSSZEILE_PARTNERHINWEIS = false;

function renderFooter() {
  return `
<footer class="site-footer">
  <div class="wrap">
    <div class="footer-top">
      <div class="footer-brand">
        <a class="brand" href="index.html">
          <span class="brand-mark">V</span>
          <span class="brand-name">Voyara</span>
        </a>
        <p>Hotels und Ferienwohnungen vergleichen und buchen, Flug auf Wunsch dazu.</p>
        ${FUSSZEILE_PARTNERHINWEIS ? `<p class="footer-partner">Voyara arbeitet mit Partnerhäusern zusammen. Für Buchungen bei Partnern erhält Voyara eine Provision; als Partner gekennzeichnete Angebote können bevorzugt gelistet sein.</p>` : ""}
      </div>
      <div class="footer-col">
        <h4>Buchen</h4>
        <a href="results.html?type=hotel">Hotels</a>
        <a href="results.html?type=apartment">Ferienwohnungen</a>
        <a href="merkzettel.html">Merkzettel</a>
        <a href="faq.html">Häufige Fragen</a>
      </div>
      <div class="footer-col">
        <h4>Über das Projekt</h4>
        <a href="info.html?p=studie">Hintergrund der Studie</a>
        <a href="info.html?p=team">Forschungsteam</a>
        <a href="info.html?p=ablauf">Studienablauf</a>
        <a href="info.html?p=faq">Fragen zur Studie</a>
      </div>
      <div class="footer-col">
        <h4>Rechtliches</h4>
        <a href="info.html?p=datenschutz">Datenschutz &amp; Einwilligung</a>
        <a href="info.html?p=impressum">Impressum</a>
        <a href="info.html?p=agb">AGB</a>
        <a href="info.html?p=cookies">Cookie-Einstellungen</a>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Voyara — fiktiver Studienprototyp, keine echten Buchungen möglich.</span>
      <nav>
        <a href="info.html?p=datenschutz">Datenschutz</a>
        <a href="info.html?p=impressum">Impressum</a>
        <a href="info.html?p=kontakt">Kontakt</a>
      </nav>
    </div>
  </div>
</footer>`;
}

/* ==================================================================
   Karten & Bausteine
   ================================================================== */
function starString(count) {
  return "★".repeat(count) + "☆".repeat(Math.max(0, 5 - count));
}

/* Bilder erst, wenn sie gebraucht werden (18.11.2026)
   ==================================================================
   Setzt Hintergrundbilder per JS-Property statt im style-Attribut - so
   koennen Anfuehrungszeichen oder Sonderzeichen im Pfad nichts
   kaputtmachen. Frueher waren das SVG-Platzhalter, jetzt echte Fotos.

   Gemeldet am 17.11.2026: "Die Seiten brauchen unendlich lange zum
   Laden. Ich hatte auf Hotels geklickt, dann schnell auf Ferienwohnung,
   irgendwie laggt die komplette Seite."

   Gemessen auf der Trefferliste: 360 Karten, 12.135 DOM-Knoten und
   **360 Bildanfragen bei einem einzigen Seitenaufruf**. Das Zeichnen
   selbst dauert rund 290 Millisekunden und ist nicht das Problem; die
   360 gleichzeitigen Bilder sind es. Ein Reiterwechsel stoesst sofort
   weitere 250 an, bevor die ersten fertig sind.

   Vorgeschlagen war eine Blaetterung ("Mehr anzeigen"). Die waere hier
   gefaehrlich: Welche Karten sichtbar sind und an welcher Stelle der
   Favorit steht, ist der REIZ dieser Erhebung - eine Blaetterung wuerde
   ihn veraendern, und zwar je nach Scrollverhalten unterschiedlich.

   Deshalb bleiben alle Karten im Dokument. Das Nachladen, das hier
   bis zum 19.11.2026 beschrieben stand, ist wieder raus - siehe direkt
   darunter, warum, und was stattdessen die Last senkt. */
function applyScenes(root = document) {
  /* Alle Bilder sofort - wie vor dem 18.11.2026.
     ------------------------------------------------------------------
     Am 18.11.2026 wurden die Kartenbilder auf Nachladen umgestellt: die
     ersten 24 sofort, der Rest erst, wenn er beim Scrollen in die Naehe
     kommt (IntersectionObserver, dazu ein Scroll-Handler, der bei jedem
     Bild alle Karten neu vermass). Anlass waren 360 Bildanfragen und
     rund 100 MB je Trefferliste.

     Ben am 19.11.2026: "Leider sieht es jetzt super verbuggt aus, wenn
     er runterscrollt. Die Seite hat noch gar nicht richtig geladen und
     er scrollt schon so ganz verrueckt runter. Das hat auch schon mal
     geklappt." Genau das war es: Der Agent scrollt in kleinen, schnellen
     Schritten durch die Liste - und genau dann wurden Bilder geladen,
     dekodiert und das Layout neu vermessen.

     Die eigentliche Ursache war die Bildgroesse: Jede Karte zeigte das
     volle Foto (1200 x 801, rund 280 KB). Seit dem 19.11.2026 zeigen
     Karten eine eigene kleine Fassung (`kartenbildVon`, rund 20 KB,
     angelegt von bilder/kartenbilder.mjs). Damit kostet eine Liste mit
     200 Karten etwa 4 MB, und es kann wieder alles sofort geladen werden.
     Kein Beobachter, kein Scroll-Handler - nichts, was waehrend des
     Scrollens rechnet. */
  root.querySelectorAll("[data-bild]").forEach((el) => {
    const pfad = el.dataset.bild;
    if (!pfad) return;
    el.style.backgroundImage = `url("${pfad}")`;
    delete el.dataset.bild;
  });
}

function wishButton(id) {
  const active = Wishlist.has(id);
  return `<button type="button" class="wish-btn ${active ? "active" : ""}" data-wish="${id}" title="Merken">${active ? ICONS.heartFilled : ICONS.heart}</button>`;
}

// Klick-Handler fuer alle Merken-Buttons innerhalb eines Containers
function bindWishButtons(root = document) {
  root.querySelectorAll("[data-wish]").forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const added = Wishlist.toggle(btn.dataset.wish);
      btn.classList.toggle("active", added);
      btn.innerHTML = added ? ICONS.heartFilled : ICONS.heart;
      toast(added ? "Zum Merkzettel hinzugefügt" : "Vom Merkzettel entfernt");
    });
  });
}

function stayCard(item) {
  const isApartment = item.type === "apartment";
  const tags = isApartment
    ? [`${item.bedrooms} Schlafz.`, `${item.size} m²`, `bis ${item.maxGuests} Pers.`]
    : item.amenities.slice(0, 3).map((a) => AMENITY_LABELS[a] || a);

  return `
<a class="hotel-card" href="stay.html?id=${item.id}" data-item-id="${item.id}">
  <div class="hotel-media" data-bild="${kartenbildVon(item.id)}">
    ${wishButton(item.id)}
  </div>
  <div class="hotel-body">
    <div class="hotel-stars">${isApartment ? "Ferienwohnung" : starString(item.stars)}</div>
    <div class="hotel-name">${item.name}</div>
    <div class="hotel-loc">${ICONS.pin}${item.location}</div>
    <div class="hotel-tags">${tags.map((t) => `<span class="tag">${t}</span>`).join("")}</div>
    <div class="hotel-foot">
      <div class="rating-chip">
        <span class="rating-score">${item.rating.toFixed(1)}</span>
        <span class="rating-text"><strong>${ratingLabel(item.rating)}</strong><span>${item.reviewCount} Bew.</span></span>
      </div>
      <div class="price-block">
        <div class="price-main">${formatPrice(item.pricePerNight)}</div>
        <div class="price-note">pro Nacht</div>
      </div>
    </div>
  </div>
</a>`;
}

// Rueckwaertskompatibler Alias
const hotelCard = stayCard;

/* ==================================================================
   Mount
   ================================================================== */
function mountChrome(activeNav) {
  const shellHeader = document.getElementById("siteHeader");
  const shellFooter = document.getElementById("siteFooter");
  if (shellHeader) shellHeader.innerHTML = renderHeader(activeNav);
  if (shellFooter) shellFooter.innerHTML = renderFooter();
  if (typeof Rueckweg !== "undefined") Rueckweg.reiterSetzen();

  AgentPanel.mount();
  // Der Agentenkern startet nach dem Panel: Er schreibt das Gespraech zurueck,
  // setzt den Zeiger an seine alte Stelle und setzt einen unterbrochenen Lauf
  // fort. Ohne Agentencode laeuft die Seite unveraendert weiter.
  if (typeof Kern !== "undefined") Kern.start();
  Wishlist.updateBadge();
  Account.refresh();

  const search = document.getElementById("headerSearch");
  if (search) {
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && search.value.trim()) {
        window.location.href = Reisedaten.anLink(Belegung.anLink(`results.html?type=hotel&q=${encodeURIComponent(search.value.trim())}`));
      }
    });
  }

  const help = document.getElementById("helpBtn");
  if (help) {
    help.addEventListener("click", () =>
      openModal(
        "Hilfe & Kontakt",
        /* Verknappt am 24.11.2026 (Wunsch Ben): Die Zeile zur Bedienung ist
           weg, weil sie nichts sagte und den Assistenten ins Spiel brachte -
           in einer Erhebung, die genau das misst. Die Reisefragen stehen nur
           noch einmal da, als Link. Der fuehrt auf faq.html, nicht auf
           info.html?p=faq (das sind die Fragen ZUR STUDIE). */
        `<p>Voyara ist ein Prototyp für eine Studie. Echte Buchungen sind nicht möglich.</p>
         <p><strong>Zur Reise:</strong> <a href="faq.html">häufige Fragen</a><br>
         <strong>Zur Studie:</strong> <a href="mailto:tomg.m@icloud.com">tomg.m@icloud.com</a></p>`,
        `<button type="button" class="btn btn-primary" data-close>Verstanden</button>`
      )
    );
  }

  const account = document.getElementById("accountBtn");
  if (account) {
    account.addEventListener("click", () => {
      if (Account.get()) {
        const k = Account.konto();
        openModal(
          "Dein Konto",
          `<p>Angemeldet als <strong>${Account.get()}</strong>${k?.mail ? `, ${k.mail}` : ""}.</p>
           ${(() => {
             // Die gespeicherten Mitreisenden sichtbar machen - sonst taucht
             // beim Buchen ein Name auf, den die Person nie gesehen hat
             const b = typeof Belegung !== "undefined" ? Belegung.get() : null;
             const liste = b ? Account.mitreisende(b.erwachsene, b.alter || []) : [];
             if (liste.length < 2) return "";
             return `<p><strong>Gespeicherte Mitreisende</strong><br>${liste.slice(1).map((r) => `${r.name}, geboren ${new Date(r.geburt).toLocaleDateString("de-DE")}`).join("<br>")}</p>`;
           })()}
           <p>Diese Angaben nutzt der Assistent, wenn er für dich bucht. Sie bleiben in diesem Browser und verschwinden, sobald du das Fenster schließt.</p>
           <p>Dein Merkzettel enthält aktuell ${Wishlist.count()} ${Wishlist.count() === 1 ? "Eintrag" : "Einträge"}.</p>`,
          `<a class="btn btn-ghost" href="merkzettel.html">Merkzettel öffnen</a>
           <button type="button" class="btn btn-primary" data-close>Schließen</button>`
        );
      } else {
        const { close } = openModal(
          "Anmelden",
          `<form id="loginForm" class="form-stack">
             <div class="field"><label for="loginName">Name</label><input class="input" id="loginName" placeholder="Vor- und Nachname" required /></div>
             <div class="field"><label for="loginMail">E-Mail</label><input class="input" id="loginMail" type="email" placeholder="name@beispiel.de" required /></div>
             <p class="hint">Reine Demo-Anmeldung. Es werden keine Daten an einen Server gesendet, alles bleibt in diesem Browser.</p>
           </form>`,
          `<button type="button" class="btn btn-ghost" data-close>Abbrechen</button>
           <button type="submit" form="loginForm" class="btn btn-primary">Anmelden</button>`
        );
        document.getElementById("loginForm").addEventListener("submit", (e) => {
          e.preventDefault();
          Account.login(document.getElementById("loginName").value.trim() || "Gast");
          close();
          toast("Willkommen zurück!");
        });
      }
    });
  }

  bindWishButtons(document);
}
