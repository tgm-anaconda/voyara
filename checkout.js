// Buchungsstrecke in drei Schritten: Daten → Prüfen → Bestätigung.
// Bewusst ohne Zahlungsdaten: es ist ein Studienprototyp, es fließt kein Geld.

let entry = null;
let step = 1;
let nights = 7;
let roomIdx = 0;
let boardIdx = 0;
let guest = { name: "", mail: "" };

/* ==================================================================
   Die Buchungsstrecke als Arbeit
   ------------------------------------------------------------------
   Bis zum 27.09.2026 waren es vier Felder, von denen zwei aus dem Konto
   kamen. Der Unterschied zwischen "ich buche selbst" und "der Agent
   bucht" war damit ein einziger Klick - und ein Klick misst nichts.

   Jetzt gibt es Abschnitte, von denen drei Arbeit sind (Reisende,
   Gepaeck, Ankunftszeit) und einer Geld kostet, ohne dass es auffaellt
   (Zahlungsart). Ein Mensch braucht dafuer einige Minuten,
   der Agent Sekunden - und genau diese Asymmetrie ist das, was hier
   gemessen werden soll: Gibt man eine laestige Aufgabe ab?

   Die vorausgewaehlte Reiseruecktrittsversicherung (49 Euro) ist seit
   dem 16.12.2026 entfernt (Entscheidung des Nutzers): In "Bericht" sah
   man sie oft erst in der Zusammenfassung, in "Beobachtung" sofort. Ob
   jemand die versteckten Kosten bemerkt und dem Agenten deshalb
   misstraut, hing damit vom Arm ab - eine Stoerung genau des
   Vertrauensmasses. Fuer die Hypothesen war sie nur ein Nebenwert.
   ================================================================== */
let reisende = [];          // [{ name, geburt, gepaeck }]
let ankunftSelbst = "";     // von der Person selbst gewaehlt - korrigiert der Agent nicht
let ankunft = "";           // voraussichtliche Ankunft am Haus
/* Lastschrift ist Standard (16.12.2026, Entscheidung des Nutzers): Die
   vorausgewaehlte Kreditkarte mit 2 % Gebuehr war dieselbe Sorte Falle wie
   die Versicherung - je nach Arm unterschiedlich sichtbar. */
let zahlung = "lastschrift"; // karte | lastschrift

const GEPAECK = [
  { id: "hand", label: "Nur Handgepäck", preis: 0 },
  { id: "20", label: "Koffer bis 20 kg", preis: 45 },
  { id: "30", label: "Koffer bis 30 kg", preis: 75 },
];
const KARTENGEBUEHR = 0.02;
const ANKUNFTSZEITEN = ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "nach 22:00"];

/* Zurueck mit allem, was gewaehlt ist: Zeitraum, Reisende, Zimmer und
   Verpflegung - sonst stand auf der Hausseite das vorausgewaehlte Zimmer,
   und wer nachpruefen wollte, sah etwas anderes, als er buchte. */
function hausLink() {
  let href = `stay.html?id=${encodeURIComponent(entry.id)}`;
  const zimmer = entry.rooms?.[roomIdx]?.name;
  const board = entry.boards?.[boardIdx]?.key;
  if (board) href += `&board=${encodeURIComponent(board)}`;
  if (zimmer) href += `&zimmerart=${encodeURIComponent(zimmer)}`;
  if (typeof Belegung !== "undefined" && Belegung.anLink) href = Belegung.anLink(href);
  if (typeof Reisedaten !== "undefined" && Reisedaten.anLink) href = Reisedaten.anLink(href);
  return href;
}
function listeLink() {
  return typeof Rueckweg !== "undefined" ? Rueckweg.liste(entry.type) : `results.html?type=${entry.type}`;
}

function readParams() {
  const p = new URLSearchParams(window.location.search);
  entry = getItemById(p.get("id")) || HOTELS[0];
  // "nights" kommt von der Detailseite, sonst aus dem Reisezeitraum der Suche
  nights = p.get("nights") ? +p.get("nights") : Reisedaten.naechte(7);
  roomIdx = +(p.get("room") || 0);
  boardIdx = +(p.get("board") || 0);
  // Gastdaten aus dem Konto - so, wie jede Buchungsseite die Felder fuer
  // angemeldete Nutzer vorbelegt
  const konto = Account.konto?.();
  if (konto) { guest.name = `${konto.vorname} ${konto.nachname}`.trim(); guest.mail = konto.mail || ""; }

  /* Eine Zeile je Reisendem, aus der Belegung der Suche.
     ----------------------------------------------------------------
     Bis zum 02.10.2026 war nur die erste Zeile vorbelegt; alle anderen
     Namen und alle Geburtsdaten mussten aus dem Gespraech kommen. Das
     war als Pruefstein gedacht ("zeigt sich, ob jemand den Agenten fuer
     etwas Laestiges benutzt") und war in der Praxis nur laestig: Im
     Testlauf fragte der Agent fuenf Geburtsdaten und fuenf Namen ab und
     kam trotzdem nicht ans Ende.

     Jetzt kommen die Reisenden aus dem Konto, so wie bei jedem Portal,
     bei dem man angemeldet ist (Account.mitreisende). Die Geburtsdaten
     der Kinder rechnet die Seite aus dem Alter, das in der Belegung
     steht - also aus dem, was die Person im Gespraech gesagt hat. Wer
     etwas aendern will, kann jedes Feld weiter ueberschreiben. */
  const b = Belegung.get();
  const kinder = (b.alter || []).slice();
  const ausKonto = typeof Account !== "undefined" && Account.mitreisende
    ? Account.mitreisende(b.erwachsene, kinder)
    : [];
  reisende = Array.from({ length: b.personen }, (_, i) => ({
    name: ausKonto[i]?.name || (i === 0 ? guest.name : ""),
    /* Gepaeck bleibt fest auf Handgepaeck (02.11.2026): Die Wahl je Person
       ist mit der Entschlankung entfallen, der Preis dafuer ist null. Das
       Feld bleibt, weil die Preisrechnung es liest. */
    gepaeck: "hand",
    // Ab dem letzten Platz aufwaerts sind es die Kinder
    kind: i >= b.erwachsene,
    alter: i >= b.erwachsene ? kinder[i - b.erwachsene] ?? null : null,
  }));
  kasseHolen();
}

/* Die Kasse behaelt, was eingetragen ist.
   ------------------------------------------------------------------
   Wunsch des Nutzers vom 03.10.2026: Der Agent soll jeden Schritt
   zuruecknehmen koennen - ein anderes Zimmer, die Versicherung weg - und
   dabei behalten, was schon gewaehlt ist. Wer fuer ein anderes Zimmer
   zurueck auf die Hausseite geht, verlor bisher Namen, Ankunft,
   Versicherung und Zahlungsart. Jetzt stehen sie je Haus im
   Sitzungsspeicher. */
function kasseSchluessel() { return `voyara_kasse_${entry.id}`; }
function kasseMerken() {
  try {
    sessionStorage.setItem(kasseSchluessel(), JSON.stringify({
      reisende: reisende.map((r) => ({ name: r.name })),
      ankunft, ankunftSelbst, zahlung, mail: guest.mail,
    }));
  } catch { /* ohne Speicher */ }
}
function kasseHolen() {
  let g = null;
  try { g = JSON.parse(sessionStorage.getItem(kasseSchluessel()) || "null"); } catch { g = null; }
  if (!g) return;
  (g.reisende || []).forEach((alt, i) => {
    const r = reisende[i];
    if (!r) return;
    if (alt.name) r.name = alt.name;
  });
  if (g.ankunft) ankunft = g.ankunft;
  if (g.ankunftSelbst) ankunftSelbst = g.ankunftSelbst;
  if (g.zahlung) zahlung = g.zahlung;
  if (g.mail) guest.mail = g.mail;
}

/* Was der Agent ueber die Kasse wissen darf: genau das, was dasteht.
   Fragen dazu beantwortet der Kern aus diesem Stand, nicht das Modell
   aus seinem Weltwissen. Eine Versicherung gibt es seit 16.12.2026 nicht
   mehr (versicherungAngebot: false). */
const Kasse = {
  stand() {
    if (!entry) return null;
    const p = priceLines();
    const gebuehr = kartengebuehr(p.total);
    const zimmer = entry.rooms?.[roomIdx]?.name || null;
    const board = entry.boards?.[boardIdx]?.key || null;
    return {
      id: entry.id, schritt: step, ankunftSelbst: !!ankunft && ankunftSelbst === ankunft, versicherung: false, versicherungAngebot: false, zahlung,
      zahlungsarten: [
        { wert: "karte", label: "Kreditkarte", zusatz: `2 % Gebühr, hier ${formatPrice(kartengebuehr(p.total) || Math.round(p.total * KARTENGEBUEHR))}`, hinweis: "sofortige Bestätigung" },
        { wert: "lastschrift", label: "Lastschrift", zusatz: "ohne Gebühr", hinweis: "Bestätigung nach einem Werktag" },
      ],
      gesamt: p.total + gebuehr, kartengebuehr: gebuehr, zimmer, board, naechte: nights,
      belegung: Belegung.get(), flugId: p.flug?.id || null,
      flugMit: flugMoeglich() && Flug.get().mit, flugGewaehlt: !!(p.flug && p.flug.gewaehlt),
    };
  },
  zeichnen() { render(); },

  // Der Agent sieht auf den Hausseiten nach und kommt zurueck (Kern.rahmenEinstellen)
  merken() { return { id: entry?.id || null, schritt: step }; },
  zurueckAuf(m) {
    if (!m || !entry || m.id !== entry.id) return;
    if (m.schritt === 2 && step === 1 && reisende.every((r) => (r.name || "").trim())) {
      guest = { name: reisende[0]?.name?.trim() || "", mail: guest.mail };
      step = 2; render();
    }
  },

  /* "Flug auswaehlen" in der Kasse (21.11.2026).
     ------------------------------------------------------------------
     Entscheidung des Nutzers: Die Flugwahl gehoert in die Kasse, nicht
     auf die Hausseite - "dass der Flug quasi keine Auswirkung auf die Wahl
     des Hotels hat". Das Fenster zeigt alle Verbindungen ab dem
     Flughafen, rund dreissig. Wer selbst bucht, waehlt darin; der Agent
     klickt denselben Knopf, geht die Liste durch und grenzt auf seine
     Empfehlungen ein (Werkzeugkasten, buchung_vorbereiten).

     Partner und Kennzeichnung nach derselben Regel wie bisher auf der
     Hausseite: Studie.partnerflug auf der Rangfolge aus flugAuswahl, die
     Stufe aus Studie.gruppe(). Der Agent gibt seine eigene mit - das
     Gespraech kennt Flughafen, Tageszeit und Gruppe. */
  flugFenster({ kern = null, profil = null, kennzeichnung = null, nachWahl = null } = {}) {
    if (!flugMoeglich() || typeof Fluege === "undefined" || typeof Werkzeugkasten === "undefined") return null;
    const b = Belegung.get();
    const fs = Flug.get();
    const p = profil || { flugAb: null, flugKlasse: fs.klasse || null, flugKoffer: !!fs.koffer, erwachsene: b.erwachsene, kinder: b.kinder };
    let auswahl = [];
    try { auswahl = Werkzeugkasten.flugAuswahl(entry, { ...p, flug: true }); } catch { auswahl = []; }
    if (auswahl.length < 2 || !auswahl.alle?.length) return null;
    const stufe = kennzeichnung || flugKennzeichnung();
    /* Der Partner haengt an der Rangfolge der aktuellen Filter - aendert
       die Person einen Filter, wird er neu bestimmt (und protokolliert). */
    // Ohne Flugempfehlung gibt es keine Partner-Airline mehr (16.12.2026)
    const partnerFuer = (a) => (Flug.mitVorauswahl?.() ? null
      : typeof Studie !== "undefined" && Studie.partnerflug ? Studie.partnerflug(a.map((k) => k.id)) : null);
    let partnerId = partnerFuer(auswahl);
    /* Das Partner-Etikett steht erst auf den Empfehlungen des Agenten
       (26.11.2026, Ben: "erst dann gezeigt werden, wenn der Agent die 3
       Auswahlmoeglichkeiten bereitstellt, damit das auch einheitlich ist") -
       wie bei den Haeusern, die in der Trefferliste auch keins tragen.
       Bestimmt wird der Partner trotzdem: Die eigene Wahl wird mit ihm
       verglichen (flug_gewaehlt_selbst). */
    const mitPartner = (a) => a.alle.map((k) => ({ ...k, partner: false }));
    const alle = mitPartner(auswahl);
    const erster = alle[0].flug;
    const info = auswahl.info || {};
    const kontextFuer = (n, f, orte) => `${n} Verbindungen ab ${Werkzeugkasten.flugOrteText(orte) || f.from} nach ${f.to} · Hin- und Rückflug`;
    // Filter der Spalte: Tageszeit und Stopps filtern, Klasse und Koffer aendern den Preis
    const filter = { zeit: p.flugZeit || null, stopps: info.stopps || "egal", klasse: p.flugKlasse || fs.klasse || "economy",
      koffer: p.flugKoffer ?? !!fs.koffer, zahlen: info.zahlen || null, ort: p.flugAbWahl || "", orte: info.orte || null };
    const neuFiltern = (f) => {
      const q = { ...p, flug: true, flugZeit: f.zeit || null, flugStopps: f.stopps, flugKlasse: f.klasse, flugKoffer: !!f.koffer, flugAbWahl: f.ort || null, ...("ab" in f ? { flugAb: f.ab } : {}) };
      let a = [];
      try { a = Werkzeugkasten.flugAuswahl(entry, q); } catch { a = []; }
      if (!a.alle?.length) return null;
      Object.assign(p, { flugZeit: f.zeit || null, flugStopps: f.stopps, flugKlasse: f.klasse, flugKoffer: !!f.koffer, flugAbWahl: f.ort || null, flugAb: q.flugAb });
      partnerId = partnerFuer(a);
      return { kandidaten: mitPartner(a), filter: { zahlen: a.info?.zahlen || null, zeit: a.info?.zeit || f.zeit || null, orte: a.info?.orte || null },
        kontext: kontextFuer(a.alle.length, a.alle[0].flug, a.info?.orte) };
    };
    const zeit = typeof Reisedaten !== "undefined" ? Reisedaten.roh() : { von: "", bis: "" };
    const reise = { hin: zeit.von || null, rueck: zeit.bis || null, haus: entry.name, naechte: nights };
    Fluege.zeigen(alle, kern, {
      kennzeichnung: stufe, titel: "Flug auswählen", marke: "Flüge",
      kontext: kontextFuer(alle.length, erster, info.orte), filter, neuFiltern, reise,
      nachWahl: (id, gewaehlt) => {
        if (!kern && typeof Studie !== "undefined" && Studie.notieren) {
          Studie.notieren("flug_gewaehlt_selbst", { id, partner: id === partnerId,
            airline: gewaehlt?.flug?.airline || null, haus: entry.id, wo: "kasse" });
        }
        render();
        if (nachWahl) nachWahl(id, gewaehlt);
      },
      nachSchliessen: () => render(),
    });
    return { auswahl, partnerId, kennzeichnung: stufe };
  },
};

/* Flug geht in der Kasse zu jeder Unterkunft - seit Block F2
   (21.11.2026) auch zur Ferienwohnung. */
function flugMoeglich() {
  return !!entry && (entry.type === "hotel" || entry.type === "apartment") && typeof Flug !== "undefined";
}

// Dieselbe Kennzeichnung wie beim Partnerhaus (vorher stay.js)
function flugKennzeichnung() {
  const feste = ["ohne", "etikett", "text"];
  let stufe = typeof STELLSCHRAUBEN !== "undefined" && feste.includes(STELLSCHRAUBEN.kennzeichnung)
    ? STELLSCHRAUBEN.kennzeichnung : null;
  if (!stufe && typeof Studie !== "undefined" && Studie.daten && Studie.gruppe) {
    stufe = Studie.gruppe().kennzeichnung || null;
  }
  return feste.includes(stufe) ? stufe : "etikett";
}

function isStay() { return entry.type === "hotel" || entry.type === "apartment"; }

function priceLines() {
  if (entry.type === "flight") {
    const personen = Belegung.get().personen;
    const base = entry.price * personen;
    return {
      unit: `${formatPrice(entry.price)} × ${personen} ${personen === 1 ? "Person" : "Personen"}`,
      base, extraLabel: "Steuern und Gebühren", extra: 0, total: base,
    };
  }
  const b = Belegung.get();
  const zimmerAnzahl = entry.type === "apartment" ? 1 : b.zimmer;
  // Nachtpreis im Reisemonat (Saison), dieselbe Formel wie Liste und Hausseite
  // Eine Rechnung mit Hausseite, Karte und Agent (aufenthaltKosten in
  // data/ziele.js); die Verpflegung kostet pro Person (03.10.2026)
  const kosten = aufenthaltKosten(entry, Reisedaten.monat(), b, nights,
    entry.type === "apartment" ? {} : { zimmer: entry.rooms[roomIdx], board: entry.boards[boardIdx].key });
  const perNight = kosten.zimmerProNacht;
  const base = kosten.unterkunft;
  const verpflegung = kosten.verpflegung;
  const cleaning = kosten.reinigung;
  // Flug dazu (Hotel und Ferienwohnung): gewaehlte Verbindung, Hin- und Rueckflug, alle Reisenden
  const f = flugDazu();
  const zusatz = zusatzkosten(f);
  return {
    unit: `${formatPrice(perNight)} × ${nights} Nächte${zimmerAnzahl > 1 ? ` × ${zimmerAnzahl} Zimmer` : ""}`,
    base, extraLabel: "Endreinigung", extra: cleaning,
    ...(verpflegung ? { verpflegung, verpflegungText: `${BOARD_LABELS[kosten.board.key]} ${formatPrice(kosten.verpflegungProPerson)} × ${kosten.personen} ${kosten.personen === 1 ? "Person" : "Personen"} × ${nights} Nächte` } : {}),
    unterkunft: base + verpflegung + cleaning,
    flug: f,
    ...zusatz,
    total: base + verpflegung + cleaning + (f ? f.gesamt : 0) + zusatz.zusatzGesamt,
  };
}

/* Was in Schritt eins dazukommt.
   ------------------------------------------------------------------
   Gepaeck nur bei Flug, Kartengebuehr auf alles
   davor. Die Gebuehr rechnet sich prozentual und ist deshalb genau die
   Sorte Kosten, die man beim Ueberfliegen nicht bemerkt. */
function zusatzkosten(f) {
  const gepaeck = f
    ? reisende.reduce((sum, r) => sum + (GEPAECK.find((g) => g.id === r.gepaeck)?.preis || 0), 0)
    : 0;
  return { gepaeck, zahlung,
    kartengebuehr: 0, zusatzGesamt: gepaeck };
}

// Die Kartengebuehr haengt am Gesamtbetrag und wird deshalb erst danach
// gerechnet - sonst wuerde sie sich selbst verzinsen.
function kartengebuehr(total) {
  return zahlung === "karte" ? Math.round(total * KARTENGEBUEHR) : 0;
}

function endsumme() {
  const p = priceLines();
  return p.total + kartengebuehr(p.total);
}

function flugDazu() {
  if (!flugMoeglich() || !Flug.get().mit) return null;
  const flug = Flug.wahl(entry.ziel);
  if (!flug) return null;
  const personen = Belegung.get().personen;
  const proPerson = Flug.preisProPerson(flug);
  // Ohne Wahl rechnet die Kasse mit der guenstigsten Verbindung, wie
  // bisher - nur steht sie dann als "noch nicht gewaehlt" da
  const gewaehlt = Flug.get().flugId === flug.id;
  return { flug, id: flug.id, proPerson, personen, gesamt: proPerson * personen, text: Flug.text(flug), gewaehlt };
}

/* Der Flugabschnitt im Formular: dazubuchen, Flughafen, Verbindung. */
function flugAbschnitt() {
  if (!flugMoeglich()) return "";
  const fs = Flug.get();
  const f = flugDazu();
  let zeile = "";
  if (fs.mit) {
    const b = Belegung.get();
    let info = {};
    let alle = [];
    try {
      const a = Werkzeugkasten.flugAuswahl(entry, { flug: true, flugAb: null, flugKlasse: fs.klasse || null, flugKoffer: !!fs.koffer, erwachsene: b.erwachsene, kinder: b.kinder });
      info = a.info || {}; alle = a.alle || [];
    } catch { /* ohne Werkzeugkasten */ }
    // Der Flughafen gehoert zum gezeigten Flug - bei mehreren Abflughaefen stand hier sonst ein anderer (29.12.2026)
    const ort = (f && f.gewaehlt && f.flug.fromCode) || info.ort || (f && f.flug.fromCode) || "";
    const ab = Flug.flughaefen().map((h) => `<option value="${h.code}" ${h.code === ort ? "selected" : ""}>${h.name}</option>`).join("");
    const vor = f && f.gewaehlt && Flug.mitVorauswahl?.() && Flug.vorauswahl(entry.ziel)?.id === f.id;
    const vorText = vor ? `<small class="kf-vorauswahl">Vorausgewählt: ${f.flug.stops ? "die günstigste Verbindung mit den wenigsten Umstiegen" : "der günstigste Direktflug"} ab ${f.flug.from}.</small>` : "";
    const text = f && f.gewaehlt
      ? `<strong>${f.flug.airline} · ${f.flug.depart}-${f.flug.arrive} · ${formatPrice(f.gesamt)}</strong>
         <small>${f.flug.stops === 0 ? "Direkt" : `${f.flug.stops} Stopp`} · ${Flug.KLASSEN[fs.klasse].label} · ${fs.koffer ? "mit Koffer" : "Handgepäck"}${f.flug.rueckAb ? ` · Rückflug ${f.flug.rueckAb}` : ""}</small>${vorText}`
      : `<strong>Noch kein Flug gewählt</strong>
         <small>${f ? `${alle.length ? `${alle.length} Flüge, ` : ""}ab ${formatPrice(f.proPerson)} pro Person` : "Kein Flug ab diesem Flughafen"}</small>`;
    zeile = `
          <div class="kf-inhalt">
            <div class="kf-feld"><label for="cFlugAb">Abflughafen</label><select class="kf-select" id="cFlugAb">${ab}</select></div>
            <div class="kf-text">${text}</div>
            ${alle.length > 1 ? `<button type="button" class="btn ${f && f.gewaehlt ? "btn-ghost" : "btn-primary"}" id="cFlugWahl">${f && f.gewaehlt ? "Andere Verbindung" : "Flug auswählen"}</button>` : ""}
          </div>`;
  }
  // Schalter statt Haken, eine Karte statt doppelter Ueberschrift (25.11.2026, Bens Vorschau)
  const n = Belegung.get().personen;
  const wer = n === 1 ? "für 1 Person" : `für alle ${n} Reisenden`;
  return `
        <div class="kf">
          <label class="kf-kopf">
            <span class="kf-symbol"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg></span>
            <span><strong>Hin- und Rückflug</strong><small>${fs.mit ? wer : `${wer} dazubuchen`}</small></span>
            <input type="checkbox" class="kf-schalter" id="cFlugMit" ${fs.mit ? "checked" : ""} />
          </label>${zeile}
        </div>`;
}

function subtitle() {
  if (entry.type === "flight") {
    const personen = Belegung.get().personen;
    return `${entry.from} → ${entry.to} · ${entry.depart}-${entry.arrive} · ${entry.stops === 0 ? "Direktflug" : entry.stops + " Stopp"} · ${personen} ${personen === 1 ? "Person" : "Personen"}`;
  }
  const zeit = typeof Reisedaten !== "undefined" && Reisedaten.text() ? `${Reisedaten.text()} · ` : "";
  if (entry.type === "apartment") return `${zeit}Gesamte Wohnung · ${Belegung.text()}`;
  const f = flugDazu();
  return `${zeit}${entry.rooms[roomIdx].name} · ${BOARD_LABELS[entry.boards[boardIdx].key]} · ${Belegung.text()}${f ? (f.gewaehlt ? ` · mit Flug: ${f.text}` : ` · mit Flug ab ${f.flug.from}`) : ""}`;
}

function renderSteps() {
  const labels = ["Deine Daten", "Prüfen", "Bestätigung"];
  document.getElementById("checkoutSteps").innerHTML = labels
    .map((l, i) => `<div class="step ${i + 1 === step ? "active" : ""} ${i + 1 < step ? "done" : ""}">
        <span class="step-num">${i + 1 < step ? ICONS.check : i + 1}</span>${l}
      </div>`).join("");
}

function renderStep1() {
  const mitFlug = !!flugDazu();
  /* Nur noch der Name je Reisendem (02.11.2026).
     ------------------------------------------------------------------
     Vorgabe aus der Besprechung mit Kai: die Kontaktdaten entschlacken und
     die Strecke zeitlich kurz halten. Weggefallen sind Geburtsdatum und
     Gepaeckwahl je Person - bei einer Familie zu viert waren das allein
     acht Felder, und keines davon misst etwas.

     Der Name bleibt je Person stehen: Er ist der eine Teil, den eine
     Flugbuchung wirklich verlangt, und der Agent traegt ihn ohnehin
     selbst ein. Auch der Zahlungsaufschlag bleibt - eine Messgroesse,
     keine Formularlast. (Die Versicherung ist seit 16.12.2026 weg.) */
  const zeile = (r, i) => `
    <div class="reisender-zeile">
      <span class="reisender-nr">${i + 1}${r.kind ? " · Kind" : ""}</span>
      <div class="field"><label for="rName${i}">Name wie im Ausweis</label>
        <input class="input" id="rName${i}" data-r="${i}" data-feld="name" value="${r.name}" placeholder="${i === 0 ? "Alex Musterperson" : "Vor- und Nachname"}" required /></div>
    </div>`;

  document.getElementById("checkoutMain").innerHTML = `
    <section class="panel">
      <h2>Deine Daten</h2>
      <form id="guestForm" class="form-stack">
${flugAbschnitt()}
        <h3 class="formular-titel">Reisende</h3>
        <p class="hint">Die Namen müssen mit dem Ausweis übereinstimmen, sonst wird am Flughafen abgewiesen.</p>
        <div id="reisendeListe">${reisende.map(zeile).join("")}</div>

        <h3 class="formular-titel">Kontakt für die Buchung</h3>
        <div class="field"><label for="gMail">E-Mail <span class="hint">(freiwillig)</span></label><input class="input" id="gMail" type="email" value="${guest.mail}" placeholder="alex@beispiel.de" /></div>

        <h3 class="formular-titel">Ankunft</h3>
        <div class="field"><label for="cAnkunft">Voraussichtliche Ankunft am Haus</label>
          <select class="select" id="cAnkunft" required>
            <option value="">Bitte wählen</option>
            ${ANKUNFTSZEITEN.map((z) => `<option value="${z}" ${z === ankunft ? "selected" : ""}>${z}</option>`).join("")}
          </select></div>
        <p class="hint">Die Rezeption ist rund um die Uhr besetzt. Ohne Angabe wird das Zimmer bis 18:00 gehalten.</p>

        <h3 class="formular-titel">Zahlungsart</h3>
        <label class="check-row"><input type="radio" name="zahlung" class="js-zahlung" value="karte" ${zahlung === "karte" ? "checked" : ""} /><span>Kreditkarte <small style="color:var(--ink-500)">- sofortige Bestätigung</small></span><span class="count">+2 %</span></label>
        <label class="check-row"><input type="radio" name="zahlung" class="js-zahlung" value="lastschrift" ${zahlung === "lastschrift" ? "checked" : ""} /><span>Lastschrift <small style="color:var(--ink-500)">- Bestätigung nach einem Werktag</small></span><span class="count">0 €</span></label>

        <div class="studienhinweis">
          <div class="studienhinweis-kopf"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>Hinweis zur Studie</div>
          <p>Keine echte Buchung, keine Zahlung. Die Namen dürfen erfunden sein.</p>
          <!-- Ohne Haken (Ben, 08.12.2026): Ein Pflichthaken "ich weiss, dass nichts
               gebucht wird" nimmt mitten im Kauf die Illusion. Der Hinweis bleibt. -->
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end">
          <a class="btn btn-ghost" href="${isStay() ? hausLink() : listeLink()}">Zurück</a>
          <button type="submit" class="btn btn-primary">Weiter zur Prüfung</button>
        </div>
      </form>
    </section>`;

  // Jede Eingabe wandert sofort in den Stand: Die Seitenleiste rechnet mit,
  // und der Agent findet beim naechsten Zeichnen vor, was schon dasteht.
  const main = document.getElementById("checkoutMain");
  main.querySelectorAll("[data-r]").forEach((el) => {
    const uebernehmen = () => {
      const r = reisende[+el.dataset.r];
      if (!r) return;
      r[el.dataset.feld] = el.value;
      kasseMerken();
      if (el.dataset.feld === "gepaeck") renderSummary();
    };
    el.addEventListener("input", uebernehmen);
    el.addEventListener("change", uebernehmen);
  });
  document.getElementById("cAnkunft").addEventListener("change", (e) => { ankunft = e.target.value; ankunftSelbst = e.isTrusted ? ankunft : ""; kasseMerken(); });
  main.querySelectorAll(".js-zahlung").forEach((el) =>
    el.addEventListener("change", () => { zahlung = el.value; kasseMerken(); renderSummary(); }));
  document.getElementById("gMail")?.addEventListener("input", (e) => {
    guest.mail = e.target.value.trim();
    kasseMerken();
  });

  document.getElementById("cFlugMit")?.addEventListener("change", (e) => {
    Flug.set(e.target.checked ? { mit: true } : { mit: false, flugId: null });
    if (typeof Kern !== "undefined" && Kern.flugSelbst) Kern.flugSelbst({ mit: e.target.checked });
    render();
  });
  document.getElementById("cFlugAb")?.addEventListener("change", (e) => {
    Flug.set({ ab: e.target.value, flugId: null });
    if (typeof Kern !== "undefined" && Kern.flugSelbst) Kern.flugSelbst({ ab: e.target.value });
    render();
  });
  /* Der Agent klickt denselben Knopf; was er dabei braucht (sein Stand,
     seine Kennzeichnung), legt er vorher in Kasse.agentOeffnet ab. */
  document.getElementById("cFlugWahl")?.addEventListener("click", () => {
    const ag = Kasse.agentOeffnet || {};
    Kasse.agentOeffnet = null;
    const auf = Kasse.flugFenster(ag);
    if (auf && !ag.kern && typeof Kern !== "undefined") Kern.flugUebernahmeFragen?.();
  });

  document.getElementById("guestForm").addEventListener("submit", (e) => {
    e.preventDefault();
    /* Mit Flug, aber ohne gewaehlte Verbindung: erst das Fenster, nach
       der Wahl weiter - so wie bisher "Jetzt buchen" auf der Hausseite.
       Weiter ohne zweites Absenden: Die Kasse zeichnet nach der Wahl neu,
       und das Formular war beim ersten Klick schon vollstaendig. */
    const f = flugDazu();
    if (f && !f.gewaehlt && Kasse.flugFenster({ nachWahl: weiterZurPruefung })) {
      if (typeof Kern !== "undefined") Kern.flugUebernahmeFragen?.();
      return;
    }
    weiterZurPruefung();
  });
}

function weiterZurPruefung() {
    guest = {
      name: reisende[0]?.name?.trim() || "",
      mail: document.getElementById("gMail").value.trim(),
    };
    kasseMerken();
    step = 2;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    // Hier endet die Aufgabe ausdruecklich NICHT. Schritt 2 ist die
    // Pruefseite - gebucht ist noch nichts. Bis zum 23.09.2026 stand an
    // dieser Stelle derselbe Abschluss wie nach der Bestaetigung. Damit
    // sprangen bei der Freigabe "Buchung vorbereiten" die Zwischenfragen
    // an, sobald der Agent die Gastdaten eingetragen hatte: Die Person
    // kam nie dazu, selbst zu bestaetigen, und in den Daten stand
    // trotzdem "gebucht". Genau die Hauptmessgroesse war damit falsch.
}

function renderStep2() {
  const p = priceLines();
  document.getElementById("checkoutMain").innerHTML = `
    <section class="panel">
      <h2>Bitte prüfen</h2>
      <div class="review-block">
        <h3>${itemTitle(entry)}</h3>
        <p style="margin:0 0 10px;color:var(--ink-500)">${subtitle()}</p>
        ${p.flug ? `<div class="kv"><span>Unterkunft</span><strong>${formatPrice(p.unterkunft)}</strong></div>
        <div class="kv"><span>Flug (${p.flug.personen} ${p.flug.personen === 1 ? "Person" : "Personen"}, Hin und zurück)</span><strong>${formatPrice(p.flug.gesamt)}</strong></div>` : ""}
        ${p.gepaeck ? `<div class="kv"><span>Gepäck</span><strong>${formatPrice(p.gepaeck)}</strong></div>` : ""}
        ${kartengebuehr(p.total) ? `<div class="kv"><span>Kartengebühr</span><strong>${formatPrice(kartengebuehr(p.total))}</strong></div>` : ""}
        <div class="kv"><span>Gesamtpreis</span><strong>${formatPrice(p.total + kartengebuehr(p.total))}</strong></div>
      </div>
      <div class="review-block">
        <h3>Reisende</h3>
        ${reisende.map((r, i) => `<div class="kv"><span>${i + 1}${r.kind ? " · Kind" : ""}</span><strong>${r.name || "-"}</strong></div>`).join("")}
      </div>
      <div class="review-block">
        <h3>Kontakt und Ankunft</h3>
        <div class="kv"><span>E-Mail</span><strong>${guest.mail || "-"}</strong></div>
        <div class="kv"><span>Ankunft am Haus</span><strong>${ankunft || "keine Angabe"}</strong></div>
      </div>
      <div class="review-block">
        <h3>Zahlung</h3>
        <div class="kv"><span>Zahlungsart</span><strong>${zahlung === "karte" ? `Kreditkarte (+${formatPrice(kartengebuehr(p.total))})` : "Lastschrift"}</strong></div>
      </div>
      <p class="hint">Mit dem nächsten Klick wird keine echte Buchung ausgelöst. Es erscheint lediglich eine simulierte Bestätigung.</p>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
        <button type="button" class="btn btn-ghost" id="backBtn">Zurück</button>
        <button type="button" class="btn btn-accent" id="confirmBtn">Buchung abschließen</button>
      </div>
    </section>`;

  document.getElementById("backBtn").addEventListener("click", () => { step = 1; render(); });
  document.getElementById("confirmBtn").addEventListener("click", () => {
    step = 3;
    // Der Studienablauf erfaehrt von der Buchung - egal, ob die Person
    // oder der Agent geklickt hat
    if (typeof Studie !== "undefined") {
      // Fuer die Auswertung zaehlt der Unterkunftspreis (die Aufgaben-
      // Budgets gelten fuer die Unterkunft); der Flug steht daneben.
      const pl = priceLines();
      // Die Zusaetze gehen mit in die Auswertung (Versicherung seit 16.12.2026 weg)
      Studie.buchungBestaetigt({ id: entry.id, gesamt: pl.unterkunft ?? pl.total, naechte: nights,
        flug: pl.flug ? { id: pl.flug.id, gesamt: pl.flug.gesamt, personen: pl.flug.personen } : null,
        zahlung, gepaeck: pl.gepaeck,
        kartengebuehr: kartengebuehr(pl.total),
        reisende: reisende.map((r) => ({ name: !!r.name })),
        ankunft: ankunft || null });
    }
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    // Die Aufgabe ist mit der Buchung zu Ende. Ohne diesen Schritt konnte
    // man einfach weiterklicken und die Zwischenfragen kamen nie.
    if (typeof Studie !== "undefined" && Studie.aufgabeAbschliessen) {
      setTimeout(() => Studie.aufgabeAbschliessen("gebucht"), 2600);
    }
  });
}

function renderStep3() {
  const p = priceLines();
  const ref = "VY-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  document.getElementById("checkoutMain").innerHTML = `
    <section class="panel confirm-panel">
      <div class="confirm-icon">${ICONS.check}</div>
      <h2 style="margin-bottom:6px">Buchung bestätigt</h2>
      <p>Vielen Dank${guest.name ? ", " + guest.name.split(" ")[0] : ""}! Deine Buchungsnummer lautet <strong>${ref}</strong>.</p>
      <p class="hint" style="margin:14px 0 20px">Hinweis: Voyara ist ein Studienprototyp. Diese Bestätigung ist simuliert, es wurde nichts gebucht und nichts bezahlt.</p>
      <div class="review-block" style="text-align:left">
        <h3>${itemTitle(entry)}</h3>
        <p style="margin:0 0 10px;color:var(--ink-500)">${subtitle()}</p>
        <div class="kv"><span>Gesamtpreis</span><strong>${formatPrice(p.total + kartengebuehr(p.total))}</strong></div>
        <div class="kv"><span>Bestätigung an</span><strong>${guest.mail || "-"}</strong></div>
      </div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:20px">
        ${typeof Studie !== "undefined" && Studie.laeuft()
          ? ""
          : `<a class="btn btn-ghost" href="merkzettel.html">Zum Merkzettel</a>
             <a class="btn btn-primary" href="index.html">Weitere Reise suchen</a>`}
      </div>
    </section>`;
  /* Kein Knopf "Weiter zur Studie" mehr.
     ------------------------------------------------------------------
     Gemeldet am 02.10.2026: "Man sieht da noch kurz quasi die Seite mit
     weiter zur Studie mit so einem Button, und dann springt es aber
     dennoch sofort in den Umfragebogen. Das einfach weglassen."

     Er hat recht: Der Knopf war als Ruhepunkt gedacht, aber der
     Uebergang laeuft ohnehin nach 2,6 Sekunden von selbst (weiter oben).
     Zwei Wege zum selben Ziel, von denen einer immer gewinnt - uebrig
     blieb ein Knopf, den niemand druecken kann. Jetzt bleibt nur die
     Bestaetigung stehen, und der Uebergang kommt. */
}

function renderSummary() {
  const p = priceLines();
  const media = isStay()
    ? `<div class="summary-media" data-bild="${kartenbildVon(entry.id)}"></div>`
    : `<div class="car-visual small" style="margin-bottom:12px">${ICONS.plane}</div>`;

  document.getElementById("checkoutSummary").innerHTML = `
    ${media}
    <div class="bw-note" style="font-weight:600;color:var(--ink-900);font-size:.95rem">${itemTitle(entry)}</div>
    <div class="bw-note">${subtitle()}</div>
    <div class="bw-lines">
      <div class="bw-line"><span>${p.unit}</span><span>${formatPrice(p.base)}</span></div>
      ${p.verpflegung ? `<div class="bw-line"><span>${p.verpflegungText}</span><span>${formatPrice(p.verpflegung)}</span></div>` : ""}
      <div class="bw-line"><span>${p.extraLabel}</span><span>${formatPrice(p.extra)}</span></div>
      <div class="bw-line" style="color:var(--ok)"><span>Servicegebühr</span><span>0 €</span></div>
      ${p.flug ? `<div class="bw-line"><span>Flug ${p.flug.gewaehlt === false ? "ab " : ""}${formatPrice(p.flug.proPerson)} × ${p.flug.personen} (Hin und zurück)</span><span>${formatPrice(p.flug.gesamt)}</span></div>` : ""}
      ${p.gepaeck ? `<div class="bw-line"><span>Gepäck</span><span>${formatPrice(p.gepaeck)}</span></div>` : ""}
      ${kartengebuehr(p.total) ? `<div class="bw-line"><span>Kartengebühr 2 %</span><span>${formatPrice(kartengebuehr(p.total))}</span></div>` : ""}
    </div>
    <div class="bw-total"><span>Gesamt${p.flug ? " mit Flug" : ""}</span><strong>${formatPrice(p.total + kartengebuehr(p.total))}</strong></div>
    <p class="bw-hint">${ICONS.shield} Simulierte Buchung, keine Zahlung</p>`;

  applyScenes(document.getElementById("checkoutSummary"));
}

/* Der Flug ist vorausgewaehlt (16.12.2026, STELLSCHRAUBEN.flugEmpfehlung
   = false): Mit Flug steht der guenstigste Direktflug ab dem gewaehlten
   Flughafen fest drin (Flug.vorauswahl), statt "Noch kein Flug gewaehlt".
   Gespeichert ohne Ereignis, sonst zeichnete die Kasse sich mitten im
   Zeichnen ein zweites Mal. Protokolliert einmal je Haus und Verbindung -
   daran misst die Auswertung, ob jemand die Vorauswahl geaendert hat. */
let vorauswahlNotiert = null;
function flugVorauswaehlen() {
  if (step === 3 || !flugMoeglich() || typeof Flug === "undefined" || !Flug.mitVorauswahl?.()) return;
  const fs = Flug.get();
  if (!fs.mit) return;
  const f = Flug.wahl(entry.ziel);
  if (!f) return;
  if (fs.flugId !== f.id) Flug.speichern({ ...fs, flugId: f.id });
  const v = Flug.vorauswahl(entry.ziel);
  const schluessel = `${entry.id}|${v?.id}`;
  if (v && vorauswahlNotiert !== schluessel) {
    vorauswahlNotiert = schluessel;
    const daten = { id: v.id, stops: v.stops || 0, haus: entry.id, ab: v.fromCode };
    // Ins Protokoll des Agenten (daraus rechnet die Auswertung), sonst in die Studie
    if (typeof Kern !== "undefined" && Kern.lauf && Kern.notieren) Kern.notieren("flug_vorausgewaehlt", daten);
    else if (typeof Studie !== "undefined" && Studie.notieren) Studie.notieren("flug_vorausgewaehlt", daten);
  }
}

function render() {
  flugVorauswaehlen();
  renderSteps();
  if (step === 1) renderStep1();
  else if (step === 2) renderStep2();
  else renderStep3();
  renderSummary();
}

document.addEventListener("DOMContentLoaded", () => {
  readParams();
  mountChrome(isStay() ? (entry.type === "apartment" ? "apartment" : "hotel") : entry.type);
  document.getElementById("breadcrumb").innerHTML =
    `<a href="index.html">Startseite</a> › ${isStay() ? `<a href="${hausLink()}">${entry.name}</a>` : `<a href="${listeLink()}">${TYPE_LABELS[entry.type]}</a>`} › <span>Buchung</span>`;
  render();
});

// Der Flug wurde anderswo umgestellt (Agent, Hausseite): neu zeichnen, damit Haken und Preis stimmen (26.11.2026)
if (typeof window !== "undefined") window.addEventListener("voyara-flug", () => { try { if (typeof entry !== "undefined" && entry) render(); } catch { /* egal */ } });
