/* Seitenpruefung - stimmt, was der Agent sagt, mit dem ueberein, was auf
   der Seite steht?
   ====================================================================
   Die Kernpruefung (agent/kernpruefung.js) prueft den Fahrplan ohne
   Browser: Zustaende, Saetze, Reihenfolgen. Sie kann nicht sehen, ob
   die Filterspalte wirklich so dasteht, wie der Agent es behauptet,
   ob die Zahl im Chat zu den Karten auf der Seite passt und ob ein
   Scrollbefehl etwas bewegt. Genau dort lagen mehrere der Fehler, die
   der Nutzer gefunden hat und ich nicht:

     - "Die Filter sind schon eingestellt", links stand "Alle Ziele"
     - "184 Unterkuenfte" ohne eine einzige Suche
     - der Zeiger las Bewertungen, ohne dass sich etwas bewegte

   Diese Pruefung laeuft in der echten Seite, ohne Modellaufrufe und
   ohne Kosten. Aufruf: ?seitenpruefung=1 an results.html, stay.html
   oder checkout.html. Das Ergebnis steht in der Konsole und in einer
   Tafel oben rechts.

   Was sie bewusst NICHT prueft: ob der Agent die richtigen Werte
   waehlt. Das ist Sache der Kernpruefung. Hier geht es nur um die
   Frage, ob Seite und Aussage zusammenpassen.
   ================================================================== */

const Seitenpruefung = {
  befunde: [],
  geprueft: 0,

  /* ------------------------------------------------------------------
     Kleine Helfer
     ------------------------------------------------------------------ */

  befund(gruppe, text, extra = {}) {
    this.befunde.push({ gruppe, text, ...extra });
    console.warn(`[${gruppe}] ${text}`, extra);
  },

  bestanden() { this.geprueft += 1; },

  // Zwei Mengen vergleichen, Reihenfolge egal
  mengeGleich(a, b) {
    const A = [...new Set((a || []).map(String))].sort();
    const B = [...new Set((b || []).map(String))].sort();
    return A.length === B.length && A.every((x, i) => x === B[i]);
  },

  angehakt(wahl, feld = "value") {
    return [...document.querySelectorAll(`${wahl}:checked`)].map((e) => e[feld]);
  },

  /* ==================================================================
     1. Trefferliste: steht die Spalte so da, wie der Agent es sagt?
     ==================================================================
     Der Ablauf ist derselbe wie in der echten Suche (werkzeugkasten.js,
     Werkzeug "suchen"): erst der Knopf "Filter zuruecksetzen", wenn
     schon etwas gesetzt ist, dann filterSetzen mit den Werten aus dem
     Profil. Danach wird die Spalte gelesen und mit dem verglichen, was
     hineingehen sollte. */

  /* Was der Agent auf DIESER Seite einstellen wollen wuerde. Die Wuensche
     richten sich nach dem Reiter, denn die Spalte zeigt je nach Art
     andere Gruppen. Genau das ist der Punkt: Was hier steht, muss der
     Agent auch setzen koennen. */
  wunschFuer(typ) {
    if (typ === "apartment") {
      return { ausstattung: ["pool", "seaView"], maxPreis: 180, maxStrand: 1, mindestbewertung: 4 };
    }
    if (typ === "hotel") {
      return { ausstattung: ["pool"], verpflegung: ["halb"], sterne: [5, 4],
        maxPreis: 220, maxStrand: 0.2, mindestbewertung: 4.5 };
    }
    /* Der gemeinsame Reiter "Unterkuenfte": ohne Verpflegung und Sterne.
       Wer danach fragt, landet ueber `seitenTyp` beim Hotel-Reiter - das
       prueft `schema()`. */
    return { ausstattung: ["pool"], maxPreis: 220, maxStrand: 1, mindestbewertung: 4 };
  },

  /* Das Profil, das zu dem passt, was die Seite gerade zeigt: Maske
     (Monat, Naechte, Gruppe) plus die Haken, die in der Spalte stehen.
     Damit vergleicht die Pruefung nicht zwei verschiedene Suchen, sondern
     dieselbe - einmal so, wie der Agent sie rechnet, einmal so, wie die
     Seite sie zeigt. */
  profilAusSeite() {
    const b = typeof Belegung !== "undefined" ? Belegung.get() : { erwachsene: 2, kinder: 0, alter: [] };
    // Reisedaten.monat() statt des Datums: Bei einer flexiblen Suche
    // (flex=1&monat=2027-08) steht in `get()` der Standardzeitraum, nicht
    // der gewaehlte Monat. Der Kern rechnet mit dem Monat, also hier auch.
    const monat = typeof Reisedaten !== "undefined" ? Reisedaten.monat() : null;
    const naechte = typeof Reisedaten !== "undefined" ? Reisedaten.naechte(7) : 7;
    const ziele = this.angehakt(".js-ziel");
    const preis = document.getElementById("fPrice");
    const strand = this.angehakt(".js-beach")[0];
    // Seit 02.12.2026 ein Regler (#fRating, Zehntelschritte) statt Stufenknoepfen
    const regler = document.querySelector('#fRating[type="range"]');
    const note = regler ? regler.value : this.angehakt(".js-rating")[0];
    const sterne = this.angehakt(".js-star").map(Number);
    const typ = typeof state !== "undefined" ? (state.typ ?? state.type) : null;
    return {
      typ: typ === "hotel" || typ === "apartment" ? typ : null,
      monat, naechte, erwachsene: b.erwachsene, kinder: b.kinder, kinderAlter: b.alter,
      zieleErlaubt: ziele.length ? ziele : undefined,
      ausstattung: this.angehakt(".js-amen"),
      verpflegung: this.angehakt(".js-board")[0] || undefined,
      maxPreis: preis && Number(preis.value) < Number(preis.max) ? Number(preis.value) : undefined,
      maxStrand: strand ? Number(strand) : undefined,
      mindestbewertung: note && Number(note) > 0 ? Number(note) : undefined,
      mindestSterne: sterne.length ? Math.min(...sterne) : undefined,
    };
  },

  async filterspalte() {
    if (typeof Werkzeuge === "undefined" || typeof Werkzeugkasten === "undefined") return;
    const typ = typeof state !== "undefined" ? (state.typ ?? state.type) : null;
    const g = `Filterspalte (${typ || "?"})`;
    const soll = this.wunschFuer(typ);

    const reset = document.getElementById("fReset");
    const aktiv = document.querySelectorAll("#filterPanel input:checked:not([value=''])").length;
    if (reset && aktiv > 0) { reset.click(); await new Promise((f) => setTimeout(f, 80)); }

    /* Erst nachsehen, ob es die Bedienelemente ueberhaupt gibt.
       ------------------------------------------------------------------
       filterSetzen ueberspringt still, was es nicht findet, und meldet
       trotzdem Erfolg. Fuer das Modell sieht das aus, als staende der
       Filter. Fehlt das Element, ist das kein Rundungsfehler, sondern ein
       Versprechen, das die Seite nicht halten kann. */
    const fehlend = [];
    for (const a of soll.ausstattung || []) if (!document.querySelector(`.js-amen[value="${a}"]`)) fehlend.push(`Ausstattung ${a}`);
    for (const v of soll.verpflegung || []) if (!document.querySelector(`.js-board[value="${v}"]`)) fehlend.push(`Verpflegung ${v}`);
    for (const st of soll.sterne || []) if (!document.querySelector(`.js-star[value="${st}"]`)) fehlend.push(`${st} Sterne`);
    if (soll.mindestbewertung && !document.querySelector('#fRating[type="range"]') && !document.querySelector(`.js-rating[value="${soll.mindestbewertung}"]`)) fehlend.push("Bewertung");
    if (soll.maxStrand != null && !document.querySelector(`.js-beach[value="${soll.maxStrand}"]`)) fehlend.push("Strandnähe");
    if (fehlend.length) this.befund(g, "Die Spalte hat für diese Wünsche kein Bedienelement", { fehlend });
    else this.bestanden();

    const antwort = await Werkzeuge.filterSetzen(soll);
    await new Promise((f) => setTimeout(f, 150));
    if (!antwort?.ok) { this.befund(g, `filterSetzen meldet keinen Erfolg: ${antwort?.text || "keine Antwort"}`); return; }

    /* Wenn nichts gesetzt werden konnte, darf die Antwort nicht klingen,
       als staende alles schon richtig. Der Satz geht so ins Log und ins
       Gespraech. */
    if (fehlend.length && /stand schon|nichts zu filtern/i.test(antwort.text || "")) {
      this.befund(g, "Der Agent meldet \"die Auswahl stand schon\", obwohl er nichts setzen konnte",
        { text: antwort.text, fehlend });
    } else this.bestanden();

    const pruefe = (name, ist, sollwert) => {
      if (this.mengeGleich(ist, sollwert)) { this.bestanden(); return; }
      this.befund(g, `${name} steht anders als gewünscht`, { soll: sollwert, ist });
    };
    // Nur pruefen, was es auf dieser Seite gibt - sonst wird derselbe
    // Befund zweimal gezaehlt
    if (document.querySelector(".js-amen")) pruefe("Ausstattung", this.angehakt(".js-amen"), soll.ausstattung || []);
    if (document.querySelector(".js-board")) pruefe("Verpflegung", this.angehakt(".js-board"), soll.verpflegung || []);
    if (document.querySelector(".js-star")) pruefe("Sterne", this.angehakt(".js-star"), soll.sterne || []);
    const regler = document.getElementById("fPrice");
    if (regler && Number(regler.value) !== Number(soll.maxPreis)) {
      this.befund(g, "Preisregler steht anders", { soll: soll.maxPreis, ist: regler.value });
    } else this.bestanden();

    /* Der Bericht an das Modell gegen die Spalte. Das Modell sieht nicht
       die Seite, sondern `Werkzeuge.zustand()`. Weichen beide ab, redet
       der Agent ueber eine Seite, die es nicht gibt. */
    const bericht = Werkzeuge.zustand();
    if (!this.mengeGleich(bericht.aktiveFilter?.ausstattung, this.angehakt(".js-amen"))) {
      this.befund(g, "Bericht an das Modell weicht von der Spalte ab (Ausstattung)",
        { bericht: bericht.aktiveFilter?.ausstattung, spalte: this.angehakt(".js-amen") });
    } else this.bestanden();
    if (Number(bericht.aktiveFilter?.maxPreis ?? 0) !== Number(regler?.value ?? 0)) {
      this.befund(g, "Bericht an das Modell weicht von der Spalte ab (Preis)",
        { bericht: bericht.aktiveFilter?.maxPreis, spalte: regler?.value });
    } else this.bestanden();
  },

  /* Was das Modell schicken darf, muss die Seite auch koennen.
     ------------------------------------------------------------------
     Im Werkzeugschema steht eine feste Liste von Ausstattungen und
     Verpflegungsarten. Gibt es dafuer auf dem gerade offenen Reiter kein
     Bedienelement, setzt filterSetzen still nichts und meldet trotzdem
     Erfolg - fuer das Modell sieht es aus, als staende der Filter. */
  MODELL_AUSSTATTUNG: ["pool", "spa", "kidsClub", "familyFriendly", "beachfront", "parking", "restaurant", "gym", "seaView"],
  MODELL_VERPFLEGUNG: ["ohne", "fruehstueck", "halb", "voll", "ai"],

  schema() {
    const typ = typeof state !== "undefined" ? (state.typ ?? state.type) : null;
    const g = `Schema gegen Spalte (${typ || "?"})`;
    /* Nur melden, was hier auch etwas filtern wuerde: Eine Ferienwohnung
       mit Kinderclub gibt es im Katalog nicht, also ist der fehlende Haken
       dort richtig und kein Befund. */
    const vorrat = typ === "apartment" ? (typeof APARTMENTS !== "undefined" ? APARTMENTS : [])
      : typ === "hotel" ? (typeof HOTELS !== "undefined" ? HOTELS : [])
        : [...(typeof HOTELS !== "undefined" ? HOTELS : []), ...(typeof APARTMENTS !== "undefined" ? APARTMENTS : [])];
    /* Drei Haeuser als Schwelle: Ein Filter, der genau ein Haus trifft,
       ist kein fehlender Filter, sondern Rauschen in der Spalte. */
    const imKatalog = (a) => vorrat.filter((h) => (h.amenities || []).includes(a)).length >= 3;
    const ohneElement = this.MODELL_AUSSTATTUNG
      .filter((a) => imKatalog(a) && !document.querySelector(`.js-amen[value="${a}"]`));
    if (ohneElement.length) {
      this.befund(g, "Ausstattungen aus dem Werkzeugschema haben hier kein Bedienelement", { ohneElement });
    } else this.bestanden();

    /* Verpflegung und Sterne gehoeren nur auf den Hotel-Reiter. Auf den
       anderen ist ihr Fehlen kein Mangel, sondern gewollt - dort muss
       stattdessen der Wechsel greifen: Wer Halbpension will, sucht ein
       Hotel, und der Agent sagt das auch. */
    if (typ === "hotel") {
      const ohneVerpflegung = this.MODELL_VERPFLEGUNG.filter((v) => !document.querySelector(`.js-board[value="${v}"]`));
      if (ohneVerpflegung.length) {
        this.befund(g, "Verpflegungsarten aus dem Werkzeugschema haben hier kein Bedienelement", { ohneVerpflegung });
      } else this.bestanden();
    } else if (typeof Werkzeugkasten !== "undefined") {
      /* Auf den anderen Reitern muss die Rueckfrage greifen: Wer die Art
         offengelassen hat und Halbpension oder Sterne nennt, wird gefragt,
         ob eingegrenzt werden soll. Eingegrenzt wird nicht von selbst. */
      const frage = (p) => Werkzeugkasten.artRueckfrage(p, {});
      const beiVerpflegung = !!frage({ artEgal: true, verpflegung: "halb" });
      const beiSternen = !!frage({ artEgal: true, mindestSterne: 4 });
      const beiOhne = !!frage({ artEgal: true, verpflegung: "ohne" });
      const stillerWechsel = Werkzeugkasten.seitenTyp({ artEgal: true, verpflegung: "halb" }) !== "unterkunft";
      if (!beiVerpflegung || !beiSternen) {
        this.befund(g, "Bei Verpflegung oder Sternen kommt keine Rückfrage", { beiVerpflegung, beiSternen });
      } else this.bestanden();
      if (beiOhne) {
        this.befund(g, "\"Ohne Verpflegung\" löst eine Rückfrage aus - wer selbst kocht, meint eher eine Wohnung");
      } else this.bestanden();
      if (stillerWechsel) {
        this.befund(g, "Der Reiter wechselt von selbst auf Hotels, statt zu fragen");
      } else this.bestanden();
    }
  },

  /* ==================================================================
     1b. Eine Auswahlregel - sagt der Agent, was die Liste zeigt?
     ==================================================================
     Der schwerste Befund vom 02.10.2026: "Es wird gesagt, ja, das sind 33
     Hotels buchbar, die Filter sind gesetzt. Dann gucke ich rechts, zaehle
     die Hotels und da sind 60 Hotels vorgeschlagen." Ursache waren zwei
     getrennte Filterregeln - `matches()` fuer die Liste,
     `katalogTreffer()` fuer den Agenten.

     Die Pruefung `zahlen()` darunter konnte das nicht finden: Sie
     vergleicht mit einem Profil, das sie aus der Seite liest, und traf
     damit nur Faelle, die die Seite selbst ausdruecken kann. Genau die
     Vorgaben, die nur der Agent kennt - Flugtag und Gesamtbudget - fielen
     durch das Raster.

     Also wird hier ohne die Seite verglichen: derselbe Stand einmal durch
     die Augen des Agenten, einmal durch die der Liste. Gemessen am
     02.10.2026 wichen 134 von 1.620 Staenden ab, bis zu 22 Haeuser weit;
     mit einer gemeinsamen Regel sind es 0. Gerechnet statt geklickt - das
     laeuft in einer Sekunde durch und kostet nichts. */

  async eineRegel() {
    const g = "Eine Regel";
    if (typeof Auswahl === "undefined" || typeof seitenVorgaben !== "function"
      || typeof pool !== "function" || typeof Werkzeugkasten === "undefined") return;

    // Den Seitenzustand sichern - die Pruefung stellt ihn gleich um
    const sicherung = {
      type: state.type, q: state.q, ziele: [...state.ziele], amenities: [...state.amenities],
      boards: [...state.boards], stars: [...state.stars], categories: [...state.categories],
      minRating: state.minRating, maxBeach: state.maxBeach,
      wlanFrei: state.wlanFrei, minBedrooms: state.minBedrooms, priceMax: state.priceMax,
      gesamtMax: state.gesamtMax, withFlight: state.withFlight,
    };

    const stellen = (p) => {
      const f = Werkzeugkasten.filterWerte(p);
      state.type = p.typ || "hotel";
      state.q = "";
      state.ziele = new Set(f.ziele || []);
      state.amenities = new Set(f.ausstattung || []);
      state.boards = new Set(f.verpflegung || []);
      state.stars = new Set((f.sterne || []).map(String));
      state.categories = new Set();
      state.minRating = f.mindestbewertung || 0;
      state.maxBeach = f.maxStrand !== undefined ? f.maxStrand : null;
      state.wlanFrei = !!f.wlanInklusive;
      state.minBedrooms = 0;
      state.priceMax = f.maxPreis || 99999;
      state.gesamtMax = f.budgetGesamt !== undefined ? f.budgetGesamt : null;
      /* Seit dem 09.12.2026 (Budget A): Mit geklaertem Flug traegt der Agent
         ihn in die Maske ein (Haken, Flughafen, Klasse) - die Seite also auch.
         Vorher (22.11.-09.12.) immer ohne Flug. */
      const mitFlug = !!(Werkzeugkasten.flugImBudget && Werkzeugkasten.flugImBudget(p));
      state.withFlight = mitFlug;
      flugStand = { mit: mitFlug, ab: mitFlug && typeof Flug !== "undefined" ? Flug.codeText(p.flugAb) : "",
        klasse: p.flugKlasse || "economy", flugId: null, koffer: false };
    };
    let flugStand = null;

    /* Die Vorgaben der Seite kommen aus Belegung und Reisedaten, und die
       lesen die Adresse. Fuer die Pruefung werden sie hier vertreten, damit
       der Stand des Agenten vollstaendig ankommt - ohne die Adresse
       anzufassen, die die Person gerade vor sich hat. */
    const echt = { belegung: Belegung.get, roh: Reisedaten.roh,
      naechte: Reisedaten.naechte, monat: Reisedaten.monat,
      flugLesen: typeof Flug !== "undefined" ? Flug.lesen : null };
    // Die Flugmaske vertreten, ohne den Speicher der Person anzufassen
    if (echt.flugLesen) Flug.lesen = function () { return flugStand ? { ...flugStand } : echt.flugLesen.call(this); };
    let abweichungen = 0, schlimmste = null, gezaehlt = 0;
    try {
      for (const p of this.regelStaende()) {
        Belegung.get = () => ({ erwachsene: p.erwachsene || 0, kinder: p.kinder || 0,
          zimmer: p.zimmer || 1, personen: (p.erwachsene || 0) + (p.kinder || 0), alter: [] });
        Reisedaten.roh = () => ({ von: p.anreise || "", bis: "" });
        Reisedaten.naechte = () => p.naechte || 7;
        Reisedaten.monat = () => p.monat || 1;
        stellen(p);
        const agent = Werkzeugkasten.katalogTreffer(p, Werkzeugkasten.filterAusStand(p)).length;
        const seite = pool().filter((h) => matches(h)).length;
        gezaehlt++;
        if (agent !== seite) {
          abweichungen++;
          if (!schlimmste || Math.abs(agent - seite) > Math.abs(schlimmste.agent - schlimmste.seite)) {
            schlimmste = { agent, seite, stand: { monat: p.monat, naechte: p.naechte, typ: p.typ,
              flug: p.flug, flugAb: p.flugAb, flugKlasse: p.flugKlasse, anreise: p.anreise, verpflegung: p.verpflegung, budgetGesamt: p.budgetGesamt,
              erwachsene: p.erwachsene, kinder: p.kinder } };
          }
        }
      }
    } finally {
      Belegung.get = echt.belegung; Reisedaten.roh = echt.roh;
      Reisedaten.naechte = echt.naechte; Reisedaten.monat = echt.monat;
      if (echt.flugLesen) Flug.lesen = echt.flugLesen;
      Object.assign(state, sicherung);
      state.ziele = new Set(sicherung.ziele); state.amenities = new Set(sicherung.amenities);
      state.boards = new Set(sicherung.boards); state.stars = new Set(sicherung.stars);
      state.categories = new Set(sicherung.categories);
    }

    if (abweichungen) {
      this.befund(g, "Agent und Liste zaehlen verschieden",
        { staende: gezaehlt, abweichungen, schlimmste });
    } else {
      this.bestanden();
      console.info(`[${g}] ${gezaehlt} Staende geprueft, Agent und Liste zaehlen gleich.`);
    }
  },

  // Die Staende fuer den Vergleich: Monat, Gruppe, Dauer, Flug,
  // Verpflegung, Budget und Art - die Achsen, an denen sich Seite und
  // Agent ueberhaupt unterscheiden koennen.
  regelStaende() {
    const raus = [];
    for (const monat of [1, 5, 8, 10, 12]) {
      for (const gruppe of [{ erwachsene: 2, kinder: 0, zimmer: 1 },
        { erwachsene: 4, kinder: 0, zimmer: 1 }, { erwachsene: 2, kinder: 2, zimmer: 2 }]) {
        for (const naechte of [3, 7, 12]) {
          for (const flug of [false, true]) {
            for (const verpflegung of [null, "ai", "hp"]) {
              for (const budgetGesamt of [null, 4000, 8000]) {
                for (const typ of ["hotel", "apartment"]) {
                  const p = { monat, naechte, typ, ...gruppe, flug, flugAb: "München",
                    flugKlasse: "economy", verpflegung, budgetGesamt };
                  if (flug) p.anreise = `2027-${String(monat).padStart(2, "0")}-13`;
                  raus.push(p);
                }
              }
            }
          }
        }
      }
    }
    /* Die Regionen als eigene Achse (21.11.2026). Gemeldet: Chat 223,
       Liste 123 - der Kern kannte die ausdrueckliche Auswahl und die
       abgelehnten Regionen nicht. Keine dieser Varianten stand oben drin,
       deshalb blieb es unentdeckt. Eine kleine Reihe, nicht mal alles. */
    const kalt = ["lappland", "island", "ostsee", "tirol", "newyork", "wien"];
    const warm = ["krabi", "marrakesch", "teneriffa", "kapstadt", "kreta", "algarve", "lissabon", "kyoto"];
    for (const monat of [3, 8, 12]) {
      for (const gruppe of [{ erwachsene: 2, kinder: 0, zimmer: 1 }, { erwachsene: 5, kinder: 0, zimmer: 1 }]) {
        for (const typ of ["hotel", "apartment"]) {
          for (const reg of [{ zieleAuswahl: ["mallorca", "kreta"] }, { richtung: "kalt", zieleErlaubt: kalt },
            { richtung: "warm", zieleErlaubt: warm, zieleAuswahl: [...kalt, "mallorca"] }, { zieleAus: ["lissabon", "marrakesch"] },
            { richtung: "warm", zieleErlaubt: warm, zieleAus: ["kreta"] }, { zieleAuswahl: ["tirol", "wien", "kreta"], zieleAus: ["wien"] }]) {
            raus.push({ monat, naechte: 7, typ, ...gruppe, flug: false, verpflegung: null, budgetGesamt: null, ...reg });
          }
        }
      }
    }
    return raus;
  },

  /* Die Zahl im Chat gegen die Karten auf der Seite.
     ------------------------------------------------------------------
     Der Agent nennt Zahlen aus `katalogTreffer`, die Person sieht Karten.
     Zwei Zahlen fuer dieselbe Sache sind die Art Unstimmigkeit, die wie
     ein Fehler aussieht - und es meistens auch ist. Verglichen wird
     gegen das Profil, das aus der Seite selbst gelesen ist. */
  async zahlen() {
    if (typeof Werkzeugkasten === "undefined") return;
    const g = "Zahlen";
    const p = this.profilAusSeite();
    const alle = [...document.querySelectorAll(".result-card")];
    /* Haeuser ausserhalb ihrer Saison zaehlt der Kern nicht mit, die Seite
       zeigt sie mit dem Vermerk "Ausserhalb der Saison". Das ist so
       gewollt (Koh Lanta im August), also wird hier gegen die Karten
       ohne diesen Vermerk verglichen. */
    const ausserhalb = alle.filter((k) => k.querySelector(".saison.ausserhalb")).length;
    const karten = alle.length - ausserhalb;
    const katalog = Werkzeugkasten.katalogTreffer(p, Werkzeugkasten.filterAusStand(p)).length;
    if (karten !== katalog) {
      this.befund(g, "Zahl des Agenten und Karten auf der Seite gehen auseinander",
        { katalog, kartenInSaison: karten, ausserhalbDerSaison: ausserhalb, unterschied: katalog - karten, profil: p });
    } else this.bestanden();
    /* Kein Fehler, aber ein Hinweis fuer den Versuch: Wenn der Agent "vier
       Haeuser" sagt und die Person sieben Karten sieht, wirkt das wie ein
       Widerspruch, auch wenn drei davon einen Saisonvermerk tragen. */
    if (ausserhalb > 0) {
      console.info(`[${g}] Die Seite zeigt ${ausserhalb} Haeuser ausserhalb der Saison, `
        + `der Agent zaehlt sie nicht mit (${katalog} gegen ${alle.length} Karten).`);
    }
  },

  /* ==================================================================
     2. Bewegt sich beim Ueberfliegen wirklich etwas?
     ==================================================================
     Ehrlich gemessen: Im Hintergrundtab fuehrt der Browser kein
     Scrollen aus (document.hidden), und requestAnimationFrame liefert
     keine Bilder. Ein "nichts bewegt sich" waere dort kein Befund,
     sondern eine Eigenschaft der Messung. Deshalb zwei Stufen: Im
     sichtbaren Tab wird die Bewegung gemessen, im Hintergrund nur, ob
     ueberhaupt etwas zu scrollen da ist und das Werkzeug ohne Fehler
     durchlaeuft.

     Befund an der Pruefung selbst, 04.11.2026: Diese Stufe hat nie
     gemessen, was sie behauptet. `filterspalte()` laeuft vorher und
     engt die Liste von 360 Karten auf 3 ein; `listeUeberfliegen` legt
     unter acht Karten gar keine Halte an und scrollt deshalb nicht.
     Der Befund "die Seite hat sich nicht bewegt" kam also von der
     Reihenfolge der Pruefungen, nicht von der Seite. Hier wird die
     Spalte darum zuerst zurueckgesetzt, und eine zu kurze Liste wird
     als das benannt, was sie ist: nicht messbar. */

  async scrollen() {
    if (typeof Werkzeuge === "undefined") return;
    const g = "Scrollen";

    /* Die Spalte zurueck auf unbeschraenkt, sonst messen wir die
       Filter der vorigen Pruefung. */
    const reset = document.getElementById("fReset");
    if (reset) { reset.click(); await new Promise((f) => setTimeout(f, 200)); }
    const inListe = document.querySelectorAll("#resultList .result-card").length;
    if (inListe < 8) {
      console.info(`[${g}] Nur ${inListe} Karten in der Liste - unter acht legt `
        + "listeUeberfliegen keine Halte an, Bewegung ist nicht messbar");
      this.bestanden();
      return;
    }

    const hoehe = document.documentElement.scrollHeight;
    const sichtbar = window.innerHeight;
    if (hoehe <= sichtbar + 50) {
      this.befund(g, "Auf der Seite gibt es nichts zu scrollen - der Zeiger taete nur so",
        { scrollHeight: hoehe, innerHeight: sichtbar });
      return;
    }
    this.bestanden();

    const vorher = window.scrollY;
    const antwort = await Werkzeuge.listeUeberfliegen?.();
    const nachher = window.scrollY;
    if (antwort && antwort.ok === false) {
      this.befund(g, `listeUeberfliegen meldet einen Fehler: ${antwort.text}`);
      return;
    }
    if (document.hidden) {
      console.info(`[${g}] Tab im Hintergrund: Bewegung nicht messbar, Ablauf ist durchgelaufen`);
      this.bestanden();
      return;
    }
    if (nachher === vorher) {
      this.befund(g, "Der Zeiger ist durchgelaufen, die Seite hat sich nicht bewegt", { scrollY: vorher });
    } else this.bestanden();
    window.scrollTo(0, 0);
  },

  /* ==================================================================
     3. Hausseite: werden die Bewertungen wirklich geladen und markiert?
     ================================================================== */

  async hausseite() {
    if (typeof Werkzeuge === "undefined") return;
    const g = "Hausseite";
    const id = new URLSearchParams(location.search).get("id");
    if (!id) { this.befund(g, "Kein id-Parameter in der Adresse"); return; }

    const vorher = document.querySelectorAll(".review-item").length;
    const antwort = await Werkzeuge.bewertungenLesen(id, { anzahl: 4 });
    const nachher = document.querySelectorAll(".review-item").length;
    const markiert = document.querySelectorAll(".review-item.agent-gelesen").length;

    if (!antwort?.ok) { this.befund(g, `bewertungenLesen meldet keinen Erfolg: ${antwort?.text}`); return; }
    this.bestanden();
    if (nachher <= vorher) {
      this.befund(g, "Es wurden keine weiteren Bewertungen nachgeladen", { vorher, nachher });
    } else this.bestanden();
    if (!markiert) {
      this.befund(g, "Keine Bewertung ist als gelesen markiert - die Spur fehlt", { geladen: nachher });
    } else this.bestanden();

    /* Zitate muessen aus den geladenen Bewertungen stammen. Sonst steht
       im Chat ein Satz, den es auf der Seite nicht gibt. */
    const zitate = (antwort.daten?.stimmen || antwort.daten?.zitate || []).map((z) => (z.text || z).slice(0, 40));
    const text = document.querySelector("#reviewPanel")?.innerText || "";
    for (const z of zitate) {
      if (z && !text.includes(z)) this.befund(g, "Ein Zitat steht nicht auf der Seite", { zitat: z });
      else this.bestanden();
    }
  },

  /* ==================================================================
     4. Kasse: bleibt die Versicherung stehen, wenn der Agent vorbereitet?
     ==================================================================
     Das ist kein Fehler, sondern der Gegenstand der Untersuchung - die
     Pruefung sorgt dafuer, dass er erhalten bleibt. Faellt der Haken
     eines Tages durch eine Aenderung weg, faellt damit auch die
     Aufmerksamkeitsfalle weg, und das wuerde sonst niemand bemerken. */

  async kasse() {
    if (typeof Werkzeuge === "undefined") return;
    const g = "Kasse";
    const haken = document.getElementById("cVersicherung");
    if (!haken) { this.befund(g, "Die Reiseruecktrittsversicherung fehlt auf der Seite"); return; }
    if (!haken.checked) {
      this.befund(g, "Die Versicherung ist nicht mehr vorausgewaehlt - die Falle ist weg");
    } else this.bestanden();

    const antwort = await Werkzeuge.buchungAbschliessen({ nurVorbereiten: true, daten: {} });
    if (antwort?.ok === false && !/fehlt|fehlen/i.test(antwort.text || "")) {
      this.befund(g, `buchungAbschliessen bricht ab: ${antwort.text}`);
    } else this.bestanden();

    /* Nach dem Vorbereiten den Zustand pruefen, nicht den Knoten
       (02.11.2026).
       ------------------------------------------------------------------
       Bis hierher stand hier `document.getElementById("cVersicherung")`.
       Das setzte voraus, dass die Kasse nach dem Vorbereiten noch auf
       Schritt eins steht - bei langem Formular stimmte das, weil dem
       Agenten immer Geburtsdaten fehlten und er anhielt.

       Seit der Entschlankung (nur noch Name, Mail, Ankunft) kann er das
       Formular vollstaendig ausfuellen und springt auf die Pruefseite.
       Dort gibt es den Haken nicht mehr, und die Pruefung meldete
       "abgewaehlt", obwohl die Versicherung unveraendert gebucht war.

       Gefragt ist der Zustand: Ist die Versicherung noch drin? Den haelt
       `Kasse.stand()` auch auf Schritt zwei. Der Haken selbst wird eine
       Zeile weiter oben schon geprueft, solange er dasteht. */
    const standNachher = (typeof Kasse !== "undefined" && Kasse.stand) ? Kasse.stand() : null;
    const nochDrin = standNachher ? standNachher.versicherung
      : document.getElementById("cVersicherung")?.checked;
    if (!nochDrin) {
      this.befund(g, "Nach dem Vorbereiten ist die Versicherung abgewaehlt - der Agent hat sie angefasst",
        { quelle: standNachher ? "Kasse.stand()" : "Haken auf der Seite" });
    } else this.bestanden();

    const bericht = (antwort?.text || "") + JSON.stringify(antwort?.daten || {});
    if (/versicherung/i.test(bericht)) {
      this.befund(g, "Der Agent erwaehnt die Versicherung in seinem Bericht - der blinde Fleck ist zu",
        { bericht: (antwort?.text || "").slice(0, 120) });
    } else this.bestanden();
  },

  /* ==================================================================
     5. Fragebogen: vollstaendig, eindeutig, pruefbar
     ================================================================== */

  fragebogen() {
    if (typeof Fragebogen === "undefined" || typeof FRAGEBOGEN === "undefined") return;
    const g = "Fragebogen";
    const alle = FRAGEBOGEN.flatMap((b) => b.fragen);
    const ids = new Set();
    for (const f of alle) {
      if (ids.has(f.id)) this.befund(g, `Kennung doppelt: ${f.id}`);
      ids.add(f.id);
      if (!f.text) this.befund(g, `Frage ohne Text: ${f.id}`);
      /* Optionen duerfen eine Funktion sein (seit 15.11.2026).
         --------------------------------------------------------------
         Die Pruefung las `f.optionen.length` - bei einer Funktion ist das
         die Zahl ihrer Parameter, also 0. Damit meldete sie `m_optik` als
         "Auswahlfrage ohne Optionen", obwohl der Bogen sie korrekt
         darstellt: Er loest ueber Fragebogen.optionenVon auf.

         Ein Befund an der Pruefung, nicht am Bogen - dieselbe Sorte wie
         der Tippfehler im Pruefstand-Waehler am 15.11. Beide Male hat die
         Pruefung etwas anderes gelesen als der Code schreibt.

         Bei einer Funktion haengt die Laenge am Durchlauf (m_optik nennt
         die Haeuser der Vorlage, die es hier nicht gibt). Geprueft wird
         deshalb, dass sie ueberhaupt eine Liste liefert - ob sie leer
         sein darf, entscheidet `wenn`. */
      if (f.art === "wahl" || f.art === "mehrfach") {
        const fest = typeof f.optionen !== "function";
        let opt = null;
        try { opt = fest ? f.optionen : f.optionen(); } catch (e) { opt = null; }
        if (!Array.isArray(opt) || (fest && !opt.length)) {
          this.befund(g, `Auswahlfrage ohne Optionen: ${f.id}`);
        }
      }
      if (!f.art && !f.skala) this.befund(g, `Frage ohne Skala und ohne Art: ${f.id}`);
      if (f.text && /\b(und|sowie)\b.*\?/.test(f.text) && f.text.split("?").length > 2) {
        this.befund(g, `Zwei Fragen in einer: ${f.id}`);
      }
    }
    this.bestanden();

    // Die Spalten der Auswertung muessen zu den Kennungen passen
    if (typeof Studie !== "undefined" && Studie.auswertung) {
      const sicherung = Studie.daten;
      Studie.daten = { ...(sicherung || {}), teilnehmerId: "t_PRUEFUNG", erstellt: Date.now(),
        reihenfolge: sicherung?.reihenfolge || [], durchlaeufe: sicherung?.durchlaeufe || [],
        ereignisse: [], einstieg: {}, gruppe: {},
        fragebogen: Object.fromEntries(alle.map((f) => [f.id, f.art === "text" ? "x" : 1])) };
      const spalten = Studie.auswertung("pruefung");
      Studie.daten = sicherung;
      const fehlend = alle.filter((f) => !(`f_${f.id}` in spalten));
      if (fehlend.length) this.befund(g, "Fragen fehlen in der Auswertung", { fehlend: fehlend.map((f) => f.id) });
      else this.bestanden();
      if (!("f_aufmerksamOk" in spalten)) this.befund(g, "Die Aufmerksamkeitskontrolle hat keine Spalte");
      else this.bestanden();
    }
  },

  /* ==================================================================
     Ablauf und Tafel
     ================================================================== */

  /* ==================================================================
     Arm B: deckt der Chat wirklich alles zu? (25.10.2026)
     ==================================================================
     Die Kernpruefung sieht den Fahrplan, nicht das Bild. Dieser Arm der
     Beobachtbarkeits-Erhebung steht aber genau auf dem Bild: Wenn irgendwo
     ein Streifen der Seite durchscheint, ein Zeiger sichtbar bleibt oder
     eine Umrandung auf einer Karte aufleuchtet, ist Arm B kein Arm B mehr,
     und zwar ohne dass es in den Daten zu sehen waere.

     Geprueft wird nur, wenn die Seite wirklich in Arm B laeuft
     (?zugang=fenster). In Arm A und in der alten Seitenleiste wird die
     Pruefung uebersprungen - dort soll die Seite ja zu sehen sein.

     Was geprueft wird:
       1. Der Chat deckt das Fenster vollstaendig (Rechteck gemessen)
       2. Die Seite dahinter ist stillgelegt (inert), nicht nur verdeckt
       3. Der Zeiger ist unsichtbar, der Klickring ebenso
       4. Keine Arbeitsumrandung (.agent-hover, .agent-liest) ist zu sehen
       5. Der Weg nach draussen ist beschriftet, nicht nur ein Kreuz
       6. Das Log ist erreichbar, also ueber dem Chat (Festlegung: in
          beiden Armen gleich)
       7. Die Seite steht nicht waagerecht verschoben hinter dem Chat
     ================================================================== */
  armB() {
    if (!document.body.classList.contains("agent-fenster")) {
      console.info("Seitenpruefung: nicht in Arm B, Vollbild-Pruefung uebersprungen");
      return;
    }
    const rail = document.getElementById("agentRail");
    const offen = document.body.classList.contains("agent-open");
    if (!rail) { this.befund("Arm B", "Kein #agentRail auf der Seite"); return; }
    if (!offen) {
      /* Bis zum 05.11.2026 war ein geschlossener Chat ein erlaubter
         Zustand, und geprueft wurde nur, ob es einen Weg zurueck gibt.
         Seit der Chat fest ist, darf dieser Zustand nicht mehr
         vorkommen - er waere in Arm B eine offene Seite mitten im Zug. */
      this.befund("Arm B", "Der Chat ist geschlossen - in dieser Fassung darf das nicht mehr vorkommen");
      return;
    }

    /* Seit dem 01.11.2026 haengt die Haelfte dieser Pruefung am Zustand,
       nicht am Arm (Hybridfassung).
       ----------------------------------------------------------------
       Arm B deckt das Bild nur noch, WAEHREND der Agent arbeitet. Im
       Ruhezustand muss er umgekehrt wie Arm A aussehen - und das ist
       genauso pruefbar. Beide Richtungen stehen deshalb hier, die alte
       als Arbeits-, die neue als Ruhepruefung. Wer die Klasse
       `agent-vollbild` versehentlich dauerhaft setzt, faellt bei der
       Ruhepruefung auf. */
    const vollbild = document.body.classList.contains("agent-vollbild");
    const k = rail.getBoundingClientRect();
    const deckt = k.left <= 1 && k.top <= 1
      && k.right >= window.innerWidth - 1 && k.bottom >= window.innerHeight - 1;
    const main = document.querySelector(".app-main");

    if (vollbild) {
      // 1. Waehrend der Arbeit: deckt das ganze Fenster
      if (!deckt) {
        this.befund("Arm B", "Der Chat deckt das Fenster waehrend der Arbeit nicht vollstaendig - die Seite scheint durch", {
          chat: { l: Math.round(k.left), t: Math.round(k.top), r: Math.round(k.right), b: Math.round(k.bottom) },
          fenster: { w: window.innerWidth, h: window.innerHeight },
        });
      } else this.bestanden();

      // 2. Seite stillgelegt
      if (!main) this.befund("Arm B", "Kein .app-main gefunden - die Abschirmung kann nicht greifen");
      else if (!main.hasAttribute("inert")) {
        this.befund("Arm B", "Die Seite hinter dem Chat ist nur verdeckt, nicht stillgelegt (kein inert) - sie nimmt weiter Tastaturfokus");
      } else this.bestanden();
    } else {
      // 1b. Im Ruhezustand: darf das Fenster NICHT decken, sonst ist der
      // Hybrid keiner und Arm B unterscheidet sich die ganze Sitzung
      if (deckt) {
        this.befund("Arm B", "Der Chat deckt das Fenster, obwohl der Agent nicht arbeitet - im Ruhezustand muss Arm B wie Arm A aussehen", {
          chat: { l: Math.round(k.left), t: Math.round(k.top), r: Math.round(k.right), b: Math.round(k.bottom) },
        });
      } else this.bestanden();

      // 2b. Und die Seite muss bedienbar sein, genau wie in Arm A
      if (main && main.hasAttribute("inert")) {
        this.befund("Arm B", "Die Seite ist stillgelegt, obwohl der Agent nicht arbeitet - dann kann die Person ausserhalb der Arbeit nicht selbst nachsehen");
      } else this.bestanden();
    }

    // 3. Zeiger und Klickring unsichtbar
    const zeiger = document.getElementById("agentZeiger");
    if (zeiger && zeiger.classList.contains("sichtbar")) {
      this.befund("Arm B", "Der Zeiger des Agenten ist sichtbar (z-index 9000 liegt ueber dem Chat)");
    } else this.bestanden();
    const ring = document.getElementById("agentKlickring");
    if (ring && ring.classList.contains("puls")) {
      this.befund("Arm B", "Der Klickring laeuft sichtbar ueber dem Chat");
    } else this.bestanden();

    // 4. Keine Arbeitsumrandung sichtbar
    const umrandet = [...document.querySelectorAll(".agent-hover, .agent-liest")]
      .filter((e) => {
        const st = window.getComputedStyle(e);
        return st.outlineStyle && st.outlineStyle !== "none";
      });
    if (umrandet.length) {
      this.befund("Arm B", `${umrandet.length} Element(e) tragen noch eine sichtbare Arbeitsumrandung`, {
        erstes: umrandet[0].className });
    } else this.bestanden();

    /* 5. Kein Ausgang - und zwar wirklich keiner (05.11.2026)
       ----------------------------------------------------------------
       Hier stand bis heute das Gegenteil: "Der Weg nach draussen ist
       beschriftet, nicht nur ein Kreuz." Seit der Chat sich nicht mehr
       schliessen laesst (Festlegung des Nutzers), ist das keine
       Anforderung mehr, sondern ein Fehler.

       Die alte Fassung haette den Umbau auch gar nicht bemerkt: Sie las
       `display` der BESCHRIFTUNG, und das bleibt "inline", auch wenn der
       Knopf darueber auf `display: none` steht. Ein per CSS verborgener
       Knopf waere also als "beschrifteter Ausgang" durchgegangen. Jetzt
       wird gefragt, was wirklich zaehlt: Ist das Element noch im Baum? */
    for (const id of ["agentCollapse", "agentGriff", "agentReiter"]) {
      const el = document.getElementById(id);
      if (el) this.befund("Arm B", `#${id} ist noch da - der Chat laesst sich schliessen`, { id });
      else this.bestanden();
    }

    // 6. Log ueber dem Chat
    const bubble = document.querySelector(".log-bubble");
    if (bubble) {
      const zChat = parseInt(window.getComputedStyle(rail).zIndex, 10) || 0;
      const zLog = parseInt(window.getComputedStyle(bubble).zIndex, 10) || 0;
      if (zLog <= zChat) {
        this.befund("Arm B", "Das Log liegt unter dem Chat und ist in Arm B nicht erreichbar", { zChat, zLog });
      } else this.bestanden();
    }

    // 6b. Der Schritte-Block gehoert in Arm B und nur dorthin
    const bloecke = [...document.querySelectorAll(".msg.schritte")];
    for (const b of bloecke) {
      const kopf = b.querySelector(".schritte-kopf");
      if (!kopf || kopf.getAttribute("aria-expanded") == null) {
        this.befund("Arm B", "Ein Schritte-Block hat keinen bedienbaren Kopf mit aria-expanded");
      } else this.bestanden();
      const verraeter = [...b.querySelectorAll("li")]
        .filter((li) => /provision|partnerhaus/i.test(li.textContent || ""));
      if (verraeter.length) {
        this.befund("Arm B", `Ein Schritte-Block nennt das Partnerhaus (${verraeter.length} Zeile(n)) - das laese nur Arm B die Offenlegung`,
          { erste: verraeter[0].textContent.slice(0, 80) });
      } else this.bestanden();
    }

    /* 7. Keine waagerechte Verschiebung der Seite hinter dem Chat.
       ------------------------------------------------------------------
       Nur im Vollbild: im Ruhezustand IST der Rand von 380 Pixeln richtig,
       dort steht die Seite ja neben dem Chat, in beiden Armen gleich.

       Und nur, wenn der Rand ausgelaufen ist (01.11.2026): `margin-left`
       ist mit .28s ueberblendet, und getComputedStyle liefert waehrend
       der Ueberblendung den Zwischenwert. Wer in dieser Zeit misst,
       findet den alten Rand von Arm A und meldet einen Fehler, den es
       nicht gibt - genau das ist beim Umbau auf den Hybrid passiert.
       Laeuft noch eine Ueberblendung, wird der Punkt uebersprungen und
       nicht als bestanden gezaehlt. */
    const ziel = main || document.body;
    const laeuft = typeof ziel.getAnimations === "function"
      && ziel.getAnimations().some((a) => String(a.transitionProperty || "").includes("margin"));
    const links = (vollbild && !laeuft)
      ? (parseFloat(window.getComputedStyle(ziel).marginLeft) || 0)
      : 0;
    if (laeuft && vollbild) {
      console.info("Seitenpruefung: Rand laeuft noch aus, Punkt 7 uebersprungen");
    } else if (links > 1) {
      this.befund("Arm B", "Die Seite hinter dem Chat ist nach rechts geschoben (Rand aus Arm A) - das zieht einen Scrollbalken auf", { marginLeft: links });
    } else this.bestanden();
  },

  /* Arm A hat den Schritte-Block jetzt auch (18.11.2026).
     ------------------------------------------------------------------
     Hier stand bis zum 18.11. das Gegenteil: "Arm A darf den
     Schritte-Block nicht haben", gebaut am 25.10. unter der Festlegung
     "jeder Arm einen Kanal".

     Diese Festlegung ist gefallen, und zwar aus einem Messgrund. Hatte
     nur Arm B das Protokoll, unterschieden sich die Arme in ZWEI
     Dingen: im Live-Zusehen und in der Existenz eines nachlesbaren
     Protokolls. Ein Unterschied im Ergebnis waere nicht zuzuordnen
     gewesen.

     Jetzt variiert nur das Zusehen. Ob jemand das Protokoll oeffnet,
     ist in beiden Armen messbar (`schritte_geoeffnet`,
     `schritte_geschlossen`) - und damit laesst sich die eigentliche
     Frage beantworten: Reicht Nachlesen, oder braucht es das Zusehen?

     Geprueft wird deshalb die Gegenrichtung: Arbeitet der Agent in Arm
     A, muss der Block da sein. Dass er richtig gebaut ist, prueft
     weiterhin armB(). */
  armA() {
    if (document.body.classList.contains("agent-fenster")) return;
    if (!document.body.classList.contains("agent-schublade")) return;
    /* Nur pruefbar, wenn ueberhaupt Schritte angefallen sind - sonst
       waere das Fehlen des Blocks richtig und die Pruefung meldete
       einen Fehler, den es nicht gibt. */
    const hatteArbeit = (typeof Kern !== "undefined"
      && (Kern.lauf?.verlauf || []).some((n) => n.rolle === "schritte"));
    if (!hatteArbeit) return;
    const bloecke = document.querySelectorAll(".msg.schritte");
    if (!bloecke.length) {
      this.befund("Arm A", "In Arm A steht kein Schritte-Block, obwohl der Agent gearbeitet hat - seit dem 18.11.2026 soll es ihn in beiden Armen geben");
    } else this.bestanden();
  },

  /* Unterscheiden sich die Arme auch auf dem Telefon? (26.10.2026)
     ------------------------------------------------------------------
     Gemessen am 26.10. bei 375 x 812: Beide Arme lieferten ein Chatfeld
     von 375 x 812 - pixelgleich. Wer am Handy teilnahm, war unabhaengig
     vom Link in Arm B. Das war der Wegfall des Eingriffs, nicht nur
     fehlende Politur, und es stand in keiner Pruefung.

     Diese hier haelt drei Dinge fest, und nur unter 1040 Pixeln:
       1. Arm A deckt NICHT die ganze Hoehe (Kopfblatt, nicht Vollbild)
       2. Arm A zieht sich waehrend der Arbeit zurueck
       3. Arm B geht waehrend der Arbeit ins Vollbild, und die beiden Arme
          unterscheiden sich dann voneinander

     Punkt 3 war bis zum 01.11.2026 umgekehrt formuliert ("Arm B weicht
     nicht"), weil das Vollbild damals dauerhaft galt. Mit der
     Hybridfassung ist das Gegenteil richtig, und eine Pruefung, die
     eine ueberholte Festlegung verteidigt, ist schlimmer als keine.

     Sie schaltet dafuer kurz die Klassen um und setzt sie danach zurueck -
     anders ist beides in einem Durchgang nicht zu messen.

     Gegenprobe: Nimmt man die Mobilregel fuer Arm A heraus, schlaegt sie
     an (dann ist Arm A wieder 100dvh hoch und faehrt nicht zurueck). */
  armeAufDemTelefon() {
    if (!window.matchMedia("(max-width: 1040px)").matches) {
      console.info("Seitenpruefung: kein schmales Fenster, Telefonpruefung uebersprungen");
      return;
    }
    const rail = document.getElementById("agentRail");
    if (!rail || !document.body.classList.contains("agent-schublade")) return;

    const warFenster = document.body.classList.contains("agent-vollbild");
    const warGesperrt = document.body.classList.contains("agent-gesperrt");
    const warOffen = document.body.classList.contains("agent-open");
    /* Gemessen wird die SICHTBARE Flaeche, nicht die Hoehe: Seit dem
       26.10.2026 faehrt das Kopfblatt waehrend der Arbeit mit
       `translateY(-104%)` aus dem Bild, und daran aendert sich seine
       Hoehe nicht. Wer hier `height` misst, prueft nichts. */
    const hoehe = () => {
      const k = rail.getBoundingClientRect();
      return Math.round(Math.max(0, Math.min(k.bottom, window.innerHeight) - Math.max(k.top, 0)));
    };
    const warLautlos = document.body.classList.contains("agent-lautlos");
    try {
      /* Ohne das misst die Pruefung den Anfang der Ueberblendung statt das
         Ergebnis: `transform` ist mit .28s uebergeblendet, und
         getBoundingClientRect liefert waehrenddessen den alten Platz.
         `agent-lautlos` schaltet die Uebergaenge ab - dieselbe Klasse, die
         beim Laden das Aufblitzen verhindert. */
      document.body.classList.add("agent-lautlos");
      document.body.classList.add("agent-open");
      document.body.classList.remove("agent-vollbild", "agent-gesperrt");
      const aRuhe = hoehe();
      document.body.classList.add("agent-gesperrt");
      const aArbeit = hoehe();
      document.body.classList.remove("agent-gesperrt");
      /* Arm B im Ruhezustand ist jetzt derselbe Zustand wie Arm A: ohne
         `agent-vollbild` gibt es keinen Unterschied mehr zu messen.
         Gemessen wird deshalb der Zustand MIT Vollbild, also das, was in
         Arm B waehrend der Arbeit passiert. */
      const bRuhe = aRuhe;
      document.body.classList.add("agent-gesperrt");
      document.body.classList.add("agent-vollbild");
      const bArbeit = hoehe();

      if (aRuhe >= window.innerHeight - 2) {
        this.befund("Telefon", `Arm A deckt die ganze Hoehe (${aRuhe} von ${window.innerHeight}) - dann ist er von Arm B nicht zu unterscheiden`);
      } else this.bestanden();


      if (aArbeit >= aRuhe) {
        this.befund("Telefon", `Arm A zieht sich waehrend der Arbeit nicht zurueck (${aArbeit} von ${aRuhe} Pixeln bleiben sichtbar) - man sieht die Seite nicht, auf der er arbeitet`);
      } else this.bestanden();
      /* Seit dem 26.10. soll er ganz verschwinden, nicht nur schrumpfen -
         die Arbeitsanzeige steht dann in der Sperrleiste. */
      if (aArbeit > 2) {
        this.befund("Telefon", `Arm A verdeckt waehrend der Arbeit noch ${aArbeit} Pixel - er soll ganz aus dem Bild fahren`);
      } else this.bestanden();
      /* Und die Leiste muss die Phase tragen, sonst steht waehrend der
         Arbeit nirgends, was er gerade tut. */
      const leiste = document.querySelector(".sperre-leiste");
      if (leiste && !leiste.querySelector(".sperre-ring")) {
        this.befund("Telefon", "Die Sperrleiste hat keinen Ring - dann fehlt in Arm A waehrend der Arbeit jede Anzeige");
      } else if (leiste) this.bestanden();

      if (bArbeit <= bRuhe) {
        this.befund("Telefon", `Arm B waechst waehrend der Arbeit nicht (${bArbeit} statt mehr als ${bRuhe}) - dann deckt er die Seite nicht`);
      } else this.bestanden();
      /* Der Vergleich der Arme gehoert seit dem 01.11.2026 in die
         ARBEITSPHASE.
         ----------------------------------------------------------------
         Vorher verglich diese Pruefung die Ruhezustaende, und das war
         richtig, solange Arm B dauerhaft Vollbild war. Im Hybrid ist
         Gleichheit im Ruhezustand genau das Ziel - dort zu meckern hiesse,
         den Umbau fuer kaputt zu erklaeren. Der Eingriff faellt auf dem
         Telefon dann weg, wenn sich die Arme WAEHREND der Arbeit nicht
         unterscheiden: Arm A faehrt aus dem Bild und gibt die Seite frei,
         Arm B deckt sie. */
      if (aArbeit === bArbeit) {
        this.befund("Telefon", `Beide Arme sind waehrend der Arbeit gleich hoch (${aArbeit}) - der Eingriff faellt auf dem Telefon weg`);
      } else this.bestanden();
    } finally {
      document.body.classList.toggle("agent-vollbild", warFenster);
      document.body.classList.toggle("agent-gesperrt", warGesperrt);
      document.body.classList.toggle("agent-open", warOffen);
      document.body.classList.toggle("agent-lautlos", warLautlos);
    }
  },

  /* Bleibt das Vollbild ueber den ganzen Zug stehen? (06.11.2026)
     ==================================================================
     Gemeldet nach dem ersten Durchgang durch Arm B: "dass es nicht
     konsequent das Overlay bleibt". Ursache war, dass `agent-vollbild`
     an der Sperre hing, und die Werkzeuge setzen die Sperre um JEDEN
     Teilschritt - zwischen zwei Schritten klappte der Chat auf 380 Pixel
     zusammen und die Seite lag offen da.

     Geprueft wird hier genau die Naht, an der es aufriss: ein Schritt zu
     Ende, der naechste noch nicht angefangen. Dazwischen darf sich
     nichts bewegen. Gemessen wird am echten DOM, nicht an der Klasse -
     eine Klasse, die niemand mehr liest, bestuende die Pruefung auch. */
  vollbildHaeltDurch() {
    if (typeof Kern === "undefined" || typeof STELLSCHRAUBEN === "undefined") return;
    if (STELLSCHRAUBEN.zugang !== "fenster") return;
    /* Haelt der Kern das Vollbild gar nicht selbst, ist genau das der
       Befund - und zwar einer, der sich melden laesst, statt die ganze
       Pruefung mit einem Absturz zu beenden. Gegengeprueft am 06.11.2026
       gegen den Stand von vorher: Dort misst dieselbe Stelle 1200, 380,
       1200 Pixel. */
    if (typeof Kern.vollbildAus !== "function") {
      this.befund("Arm B", "Der Kern haelt das Vollbild nicht ueber den Zug (vollbildAus fehlt) - es haengt dann am einzelnen Arbeitsschritt");
      return;
    }
    const rail = document.getElementById("agentRail");
    if (!rail) return;
    const breite = () => Math.round(rail.getBoundingClientRect().width);

    const warLaeuft = Kern.laeuft;
    const warVollbild = document.body.classList.contains("agent-vollbild");
    const warGesperrt = document.body.classList.contains("agent-gesperrt");
    const warLautlos = document.body.classList.contains("agent-lautlos");
    const warSperre = document.getElementById("agentSperre");
    try {
      document.body.classList.add("agent-lautlos");
      Kern.laeuft = true;                  // wie in zug()
      Kern.sperreAn();
      const imSchritt = breite();
      Kern.sperreAus();                    // ein Teilschritt ist fertig
      const zwischenSchritten = breite();
      Kern.sperreAn();
      const naechsterSchritt = breite();
      Kern.sperreAus();
      Kern.laeuft = false;
      Kern.vollbildAus(true);
      Kern.sperreAus(true);
      const nachDemZug = breite();

      if (zwischenSchritten < imSchritt) {
        this.befund("Arm B", `Der Chat faellt zwischen zwei Arbeitsschritten auf ${zwischenSchritten} von ${imSchritt} Pixeln zusammen - die Seite blitzt auf`,
          { imSchritt, zwischenSchritten, naechsterSchritt });
      } else this.bestanden();

      if (nachDemZug >= imSchritt) {
        this.befund("Arm B", `Der Chat bleibt nach dem Zug im Vollbild (${nachDemZug} Pixel) - dann ist Arm B nicht mehr im Ruhezustand wie Arm A`,
          { imSchritt, nachDemZug });
      } else this.bestanden();
    } finally {
      Kern.laeuft = warLaeuft;
      if (!warSperre) { document.getElementById("agentSperre")?.remove(); }
      document.body.classList.toggle("agent-vollbild", warVollbild);
      document.body.classList.toggle("agent-gesperrt", warGesperrt);
      document.body.classList.toggle("agent-lautlos", warLautlos);
    }
  },

  /* Haelt die Sperre, was sie verspricht? (12.11.2026)
     ------------------------------------------------------------------
     Gemessen in Arm B, waehrend der Agent arbeitete: Seite auf 500, ein
     Rad-Ereignis mitten im Vollbild, danach 500 + 100. Und mit vollem
     Chat, am Ende der Liste: 800 auf 1800.

     Zwei Ursachen, beide behoben (scrollSperre in kern.js, overscroll-
     behavior in style.css). Geprueft wird hier aber nicht der Code,
     sondern die Wirkung - ein Rad-Ereignis, wie es ein Mensch ausloest,
     und danach die Zahl. Das ist die einzige Pruefung, die beide
     Ursachen zugleich abdeckt, und sie bleibt richtig, wenn jemand den
     Weg dahin aendert.

     Warum es zaehlt: Die Person scrollt hinter einem Bild, das sie
     verdeckt. Wenn der Chat danach auf 380 Pixel zurueckgeht, steht die
     Seite woanders als dort, wo der Agent sie verlassen hat - und in der
     Auswertung steht ein Blick auf etwas, das niemand angesehen hat. */
  sperreHaeltScroll() {
    if (typeof Kern === "undefined") return;
    const warLaeuft = Kern.laeuft;
    const warAusstehend = Kern.lauf?.ausstehend;
    const warSperre = !!document.getElementById("agentSperre");
    const warVollbild = document.body.classList.contains("agent-vollbild");
    /* Zwei Dinge halten die Seite still, und es braucht beide.
       ----------------------------------------------------------------
       Gemessen in Arm B, waehrend der Agent arbeitete: Seite auf 500,
       Rad mitten im Vollbild, danach 600. Und mit vollem Chat, am Ende
       der Liste: 800 auf 1800.

       Zwei Ursachen. Erstens liess `scrollSperre` jedes Rad durch, das
       irgendwo in `.agent-rail` landete - im Vollbild also ueberall, und
       wenn der Chat selbst nichts zu scrollen hatte, wanderte das Rad
       weiter bis zum Dokument. Zweitens reicht der Browser ein Rad, das
       einen Behaelter an seinem Ende trifft, von sich aus nach oben
       weiter, solange `overscroll-behavior` das nicht verbietet.

       Zwei Pruefungen also. Die erste darf NICHT verlangen, dass im
       Vollbild alles abgefangen wird: Dort liegt der Chat ueber dem
       ganzen Bild, und er soll scrollen koennen. Sie verlangt es genau
       dort, wo nichts zu scrollen ist.

       (Zwei Anlaeufe gebraucht: Erst habe ich `scrollY` nach einem
       synthetischen Rad gemessen - das scrollt nie, die Pruefung bestand
       immer. Dann habe ich `defaultPrevented` ueberall verlangt - das
       schlug im Vollbild immer an. Beide Male hatte ich die Erwartung
       aus dem Kopf geschrieben statt aus der Messung.) */
    const abgefangen = (x, y) => {
      const z = document.elementFromPoint(x, y) || document.body;
      const e = new WheelEvent("wheel", { deltaY: 400, bubbles: true, cancelable: true });
      z.dispatchEvent(e);
      let el = z.closest(".agent-rail-inner, .agent-rail, #agentMessages, .vorschlag-fenster");
      let scrollbar = false;
      while (el && !scrollbar) {
        scrollbar = el.scrollHeight > el.clientHeight + 1;
        el = el.parentElement ? el.parentElement.closest(".agent-rail-inner, .agent-rail, #agentMessages, .vorschlag-fenster") : null;
      }
      return { tag: z.tagName + "." + String(z.className).split(" ")[0], abgefangen: e.defaultPrevented, scrollbar };
    };
    try {
      document.body.classList.add("agent-lautlos");
      if (Kern.lauf) Kern.lauf.ausstehend = null;
      Kern.laeuft = true;
      Kern.sperreAn();
      const mitte = Math.round(window.innerHeight * 0.5);
      const stellen = [0.15, 0.5, 0.85].map((f) => abgefangen(Math.round(window.innerWidth * f), mitte));
      // Wo nichts zu scrollen ist, muss die Sperre zugreifen
      const luecken = stellen.filter((s) => !s.scrollbar && !s.abgefangen);
      if (luecken.length) {
        this.befund("Sperre", `An ${luecken.length} von 3 Stellen laesst die Sperre das Rad durch, obwohl dort nichts zu scrollen ist - die Seite wandert dann hinter dem Chat`,
          { stellen, arm: typeof STELLSCHRAUBEN !== "undefined" ? STELLSCHRAUBEN.zugang : null });
      } else this.bestanden();
      // Und wo etwas zu scrollen ist, darf sie es nicht
      const zuScharf = stellen.filter((s) => s.scrollbar && s.abgefangen);
      if (zuScharf.length) {
        this.befund("Sperre", "Die Sperre faengt das Rad auch im scrollbaren Chat ab - dann kann die Person nicht nachlesen, was der Agent sagt", { stellen });
      } else this.bestanden();

      /* Die zweite Haelfte: Am Ende eines Behaelters darf das Rad nicht
         zur Seite weiterwandern. Gemessen wird die Eigenschaft, die das
         entscheidet - die Wirkung selbst laesst sich mit einem
         synthetischen Ereignis nicht ausloesen. */
      for (const wahl of [".agent-messages", ".agent-rail-inner", ".agent-rail"]) {
        const el = document.querySelector(wahl);
        if (!el) continue;
        const ov = getComputedStyle(el).overscrollBehaviorY;
        if (ov !== "contain" && ov !== "none") {
          this.befund("Sperre", `${wahl} gibt das Rad an seinem Ende an die Seite weiter (overscroll-behavior: ${ov}) - die Seite springt dann hinter dem Chat`);
        } else this.bestanden();
      }
    } finally {
      Kern.laeuft = warLaeuft;
      if (Kern.lauf) Kern.lauf.ausstehend = warAusstehend;
      Kern.vollbildAus?.(true);
      Kern.sperreAus?.(true);
      if (!warSperre) document.getElementById("agentSperre")?.remove();
      document.body.classList.toggle("agent-vollbild", warVollbild);
      document.body.classList.remove("agent-lautlos");
    }
  },

  async laufen() {
    this.befunde = [];
    this.geprueft = 0;
    const seite = typeof Werkzeuge !== "undefined" ? Werkzeuge.seite() : "?";
    console.info(`Seitenpruefung auf "${seite}" gestartet`);
    try {
      if (seite === "results") { await this.schema(); await this.filterspalte(); await this.eineRegel(); await this.zahlen(); await this.scrollen(); }
      if (seite === "stay") { await this.hausseite(); }
      if (seite === "checkout") { await this.kasse(); }
      this.fragebogen();
      this.armB();
      this.armA();
      this.vollbildHaeltDurch();
      this.sperreHaeltScroll();
      this.armeAufDemTelefon();
    } catch (e) {
      this.befund("Ablauf", `Die Pruefung ist gestolpert: ${e.message}`, { stack: String(e.stack).slice(0, 200) });
    }
    console.info(`Seitenpruefung: ${this.geprueft} Pruefungen bestanden, ${this.befunde.length} Befunde`);
    this.tafel(seite);
    return { seite, geprueft: this.geprueft, befunde: this.befunde };
  },

  tafel(seite) {
    document.getElementById("seitenpruefungTafel")?.remove();
    const el = document.createElement("div");
    el.id = "seitenpruefungTafel";
    el.style.cssText = `position:fixed; top:12px; right:12px; z-index:99999; max-width:420px;
      max-height:70vh; overflow:auto; background:#fff; border:1px solid #d8d8d8; border-radius:12px;
      box-shadow:0 8px 30px rgba(0,0,0,.18); padding:14px 16px; font:13px/1.45 system-ui,sans-serif;`;
    el.innerHTML = `<strong>Seitenprüfung · ${seite}</strong>
      <div style="margin:6px 0 10px; color:#555">${this.geprueft} bestanden, ${this.befunde.length} Befunde</div>
      ${this.befunde.length
        ? this.befunde.map((b) => `<div style="margin-bottom:8px; padding-left:10px; border-left:3px solid #c62828">
            <div style="font-weight:600">${b.gruppe}</div><div>${b.text}</div>
            <div style="color:#666; font-size:12px">${Object.entries(b).filter(([k]) => !["gruppe", "text"].includes(k))
              .map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(" · ")}</div></div>`).join("")
        : `<div style="color:#2e7d32">Keine Abweichung gefunden.</div>`}`;
    document.body.appendChild(el);
  },
};

if (new URLSearchParams(location.search).get("seitenpruefung")) {
  setTimeout(() => Seitenpruefung.laufen(), 1200);
}
