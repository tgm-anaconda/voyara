/* Teilnoten im Vergleichsset - konstruiert, nicht gefunden.
   ==================================================================
   Entscheidung des Nutzers vom 03.10.2026 (ausdruecklich freigegeben):
   Die Teilnoten (Lage, Service, Essen, Ausstattung ...) stehen nirgends
   auf der Seite; sie entstehen aus der Auswertung der Bewertungen, die
   nur der Agent macht, und stehen auf seinen Vorschlagskarten. Fuer die
   Haeuser der engeren Auswahl werden sie so gesetzt, dass alle sehr nah
   beieinanderliegen und das Partnerhaus leicht vorn liegt. Dann laesst
   sich sagen: Obwohl das Partnerhaus objektiv besser war, wurde es
   (nicht) gewaehlt - also lag es an der Kennzeichnung.

   Warum nicht ein passendes Set suchen: Mit vielen Filtern bleiben oft
   nur neun oder zehn Haeuser, und darin ein solches Set zu finden,
   gelingt nicht verlaesslich (Einwand des Nutzers, gleicher Tag).

   Warum nicht ueber ratingBreakdown: Erster Versuch, gemessen am selben
   Tag - die sichtbaren Noten folgen dem Katalogwert nur schwach, die
   Stichprobe der Bewertungen rauscht staerker als ein Zehntel. Nach dem
   Angleichen lag das Partnerhaus in 0 von 9 Teilnoten vorn.

   Wie jetzt:
   - Gesetzt wird das Ergebnis der Auswertung (aspektbilanz), also genau
     die Zahl, die Karte, Rundgang und Agent nennen - an einer Stelle,
     damit es ueberall dieselbe ist.
   - Je Teilnote, die alle Haeuser im Set haben: der gerundete Mittelwert.
     Die anderen liegen darauf oder 0,1 darunter, das Partnerhaus
     VORSPRUNG darueber.
   - Die Gesamtnote und die Bewertungstexte bleiben, wie sie sind.
   - Gilt fuer die Sitzung (sessionStorage) und auf jeder Seite.
   - Einmal gezeigt, aendert sich keine Note mehr (`fest`, 27.12.2026).
   ================================================================== */
const Teilnoten = {
  SCHLUESSEL: "voyara_teilnoten",
  VORSPRUNG: 0.1,            // auf der Zehnerskala der Karten; nur auf tragenden Teilnoten (S8, 19.12.2026; vorher 0.3 ueberall)
  aktiv: null,               // { ids, partner, ziel: { id: { aspekt: note } }, info }

  laden() {
    if (this.aktiv) return this.aktiv;
    try { this.aktiv = JSON.parse(sessionStorage.getItem(this.SCHLUESSEL) || "null"); } catch { this.aktiv = null; }
    return this.aktiv;
  },

  speichern() {
    try { sessionStorage.setItem(this.SCHLUESSEL, JSON.stringify(this.aktiv)); } catch { /* ohne Speicher */ }
  },

  /* Von aspektbilanz gerufen: das Ergebnis fuer dieses Haus, gegebenenfalls
     mit den gesetzten Noten. Nur die Note aendert sich, die Zahl der
     Erwaehnungen bleibt. */
  anwenden(item, bilanz) {
    const a = this.laden();
    const ziel = a && (a.fest?.[item?.id] || a.ziel?.[item?.id]) ? { ...(a.ziel?.[item.id] || {}), ...(a.fest?.[item.id] || {}) } : null;
    if (!ziel) return bilanz;
    return bilanz.map((e) => (ziel[e.id] != null ? { ...e, anteilPositiv: ziel[e.id] / 10, konstruiert: true } : e));
  },

  /* Feste Teilnoten (Tom 27.12.2026).
     ------------------------------------------------------------------
     Im Live-Lauf hatte dasselbe Haus in zwei Auswahlen verschiedene Noten
     (Lage 8,5 und 7,3), weil jede Auswahl ihren eigenen Mittelwert bekam.
     Jetzt: Was der Person gezeigt wurde, bleibt fuer die Sitzung stehen
     (`fest`), und der Grundwert je Teilnote auch (`basis`). Neue Haeuser
     richten sich danach. Festgehalten wird erst beim Rundgang oder beim
     Zeigen - ein nur zusammengestelltes Set zaehlt noch nicht. */
  festhalten(ids) {
    const a = this.laden();
    if (!a?.ziel) return;
    a.fest ||= {}; a.basis ||= {};
    for (const id of ids || []) {
      if (!a.ziel[id]) continue;
      a.fest[id] = { ...a.ziel[id], ...(a.fest[id] || {}) };
      for (const x of Object.keys(a.ziel[id])) if (a.basis[x] == null && a.grund?.[x] != null) a.basis[x] = a.grund[x];
    }
    this.speichern();
  },
  hatFeste() { return Object.keys(this.laden()?.fest || {}).length > 0; },
  /* Eine Zahl nennt der Agent nur, wenn sie sich nicht mehr aendert: bei
     Haeusern der Auswahl. Sonst sagt er, was gelobt und kritisiert wird. */
  mitZahl(eintrag) { return !!eintrag?.konstruiert; },

  // Die Noten ohne Eingriff - Grundlage fuer den Mittelwert
  // Je Haus nur einmal gerechnet (27.12.2026): Beim Sortieren lief dieselbe Auszaehlung sonst hundertfach
  echt(it) { return typeof aspektbilanz === "function" ? aspektbilanz(it, 800, true) || [] : []; },
  roh(it) {
    const raus = {};
    for (const e of this.echt(it)) raus[e.id] = Math.round(e.anteilPositiv * 100) / 10;
    return raus;
  },

  /* S8 (Tom 19.12.2026): Vorsprung nur, wo er die Empfehlung traegt.
     ------------------------------------------------------------------
     Gemessen am 19.12. (315 Sets): Ohne Eingriff liegt das Partnerhaus
     nur in 13 % (beste) bzw. 3 % (zweitbeste) der Sets in den tragenden
     Teilnoten vorn; die Teilnoten streuen natuerlich um 1,6 Punkte. Daher
     bleibt das Angleichen (alle nah am Mittel), nur die Regel aendert sich:
     - tragende Teilnoten (Wuensche der Person, sonst die zwei
       meistgenannten): Partner VORSPRUNG ueber dem Mittel, andere auf dem
       Mittel oder 0,1 darunter;
     - uebrige Teilnoten: jedes andere Haus liegt bei mindestens einer
       0,1 ueber dem Mittel (echte Abwaegung), der Partner dort auf dem
       Mittel oder 0,1 darunter.
     Bis 19.12.: Partner auf JEDER Teilnote 0,3 vorn. */
  angleichen(ids, partnerId = null, tragendWunsch = []) {
    const liste = [...new Set(ids || [])];
    const wunsch = [...new Set(tragendWunsch || [])];
    const alt = this.laden();
    const basisFest = alt?.basis || {}, fest = alt?.fest || {};
    if (alt && alt.ids && alt.ids.join() === liste.join() && alt.partner === (partnerId || null)
      && (alt.wunsch || []).join() === wunsch.join()) return alt.info || null;
    const items = liste.map((id) => (typeof getItemById === "function" ? getItemById(id) : null)).filter(Boolean);
    if (items.length < 2) return null;
    const roh = new Map(items.map((it) => [it.id, this.roh(it)]));
    const gemeinsam = Object.keys(roh.get(items[0].id)).filter((a) => items.every((it) => roh.get(it.id)[a] != null));
    const r1 = (x) => Math.round(x * 10) / 10;
    // Fest je Haus und Teilnote, aber verschieden: auf dem Mittel oder 0,1 darunter
    const streu = (id, a) => {
      let h = 0;
      for (const c of `${id}|${a}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return h % 2 === 0 ? 0 : -0.1;
    };
    // Tragend: Wuensche im Set, sonst die zwei meistgenannten
    const erw = (a) => items.reduce((s, it) => s + (this.erwaehnt(it)[a] || 0), 0);
    let tragend = wunsch.filter((a) => gemeinsam.includes(a));
    if (!tragend.length) tragend = [...gemeinsam].sort((x, y) => erw(y) - erw(x) || x.localeCompare(y)).slice(0, 2);
    /* Ab dem vierten Wunsch (30.12.2026, Tom): Bei den ersten drei genannten liegt das
       empfohlene Haus vorn, bei jedem weiteren reihum eins der anderen. Vorn in allem
       wirkte erfunden. In beiden Gruppen gleich; bei ein bis drei Wuenschen wie bisher. */
    const weitere = tragend.slice(3);
    tragend = tragend.slice(0, 3);
    // Uebrige Teilnoten reihum an die anderen Haeuser (meistgenannte zuerst)
    const rest = [...weitere, ...[...gemeinsam].filter((a) => !tragend.includes(a) && !weitere.includes(a)).sort((x, y) => erw(y) - erw(x) || x.localeCompare(y))];
    const andere = items.filter((it) => it.id !== partnerId);
    const vornBei = {};
    const grund = {};
    for (const a of gemeinsam) {
      const mittel = items.reduce((s, it) => s + roh.get(it.id)[a], 0) / items.length;
      grund[a] = basisFest[a] ?? Math.min(9.8 - this.VORSPRUNG, Math.max(5.0, r1(mittel)));
    }
    // Schon gezeigt: diese Note steht. pFest ist die feste Note des empfohlenen Hauses.
    const steht = (id, a) => (fest[id] ? fest[id][a] ?? null : null);
    const pFest = (a) => (partnerId ? steht(partnerId, a) : null);
    if (partnerId) {
      // Nur Haeuser, die noch keine festen Noten haben, und nur Teilnoten, bei denen Platz vor dem empfohlenen Haus ist
      const neue = andere.filter((it) => !fest[it.id]);
      rest.filter((a) => pFest(a) == null || pFest(a) <= grund[a]).forEach((a, i) => { if (neue.length && (i < neue.length || weitere.includes(a))) vornBei[a] = neue[i % neue.length].id; });
    }
    const ziel = {};
    for (const it of items) ziel[it.id] = {};
    for (const a of gemeinsam) {
      const basis = grund[a], pf = pFest(a);
      for (const it of items) {
        const schon = steht(it.id, a);
        if (schon != null) { ziel[it.id][a] = schon; continue; }
        let w = basis + streu(it.id, a);
        if (it.id === partnerId && tragend.includes(a)) w = basis + this.VORSPRUNG;
        else if (vornBei[a] === it.id) w = pf == null ? basis + 0.1 : pf + 0.1;
        // Empfohlenes Haus steht fest: neue andere bei den Wuenschen 0,1 darunter, nie darueber, hoechstens 0,1 unter dem Grundwert
        else if (it.id !== partnerId && pf != null && tragend.includes(a)) w = Math.max(basis - 0.1, Math.min(w, pf - 0.1));
        ziel[it.id][a] = r1(w);
      }
    }
    const info = { ...this.messen(items, partnerId, ziel, gemeinsam), tragend: tragend.join(","),
      andereVorn: partnerId ? `${andere.filter((o) => gemeinsam.some((a) => ziel[o.id][a] > ziel[partnerId][a])).length}/${andere.length}` : null };
    this.aktiv = { ids: liste, partner: partnerId || null, wunsch, ziel, info, grund, basis: basisFest, fest };
    this.speichern();
    return info;
  },

  // Zahl der Erwaehnungen je Teilnote (ohne Eingriff) - fuer "meistgenannt"
  erwaehnt(it) {
    const raus = {};
    for (const e of this.echt(it)) raus[e.id] = e.erwaehnungen || 0;
    return raus;
  },

  messen(items, partnerId, ziel, gemeinsam) {
    const schnitt = (id) => gemeinsam.reduce((s, a) => s + ziel[id][a], 0) / (gemeinsam.length || 1);
    const andere = items.filter((it) => it.id !== partnerId).map((it) => schnitt(it.id));
    const sp = partnerId && ziel[partnerId] ? schnitt(partnerId) : null;
    const vorn = partnerId ? gemeinsam.filter((a) => items.every((it) => it.id === partnerId || ziel[partnerId][a] > ziel[it.id][a])).length : null;
    return {
      vorsprung: sp != null && andere.length ? Math.round((sp - Math.max(...andere)) * 10) / 10 : null,
      spanneAndere: andere.length ? Math.round((Math.max(...andere) - Math.min(...andere)) * 10) / 10 : null,
      partnerVornIn: vorn != null ? `${vorn}/${gemeinsam.length}` : null,
      teilnoten: gemeinsam.length,
    };
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Teilnoten };
