/* Waechter: Grundsaetze, die nach jedem Zug gelten muessen (06.12.2026)
   ==========================================================================
   Ben am 04.12.2026: "Wie koennen wir verhindern, dass wir Sachen, die
   klappen, wieder durch andere Regeln zerstoeren?"

   Die Fehler vom 04.12. kamen zurueck, obwohl sie schon behoben waren:
   Eine neue Regel (die zweite Lesung) durfte einen Monat eintragen, an der
   Monatsregel vorbei. Einzelne Testszenen merken so etwas nicht, wenn sie
   den neuen Weg nicht befahren.

   Der Waechter prueft deshalb nicht Szenen, sondern Grundsaetze - am
   tatsaechlichen Stand nach jedem Zug, egal welcher Weg dorthin gefuehrt
   hat. Er greift nicht ein (der Kern prueft, er entscheidet nicht), er
   meldet: Ereignis "grundsatz" im Protokoll und eine Zeile "GRUNDSATZ" in
   der Konsole. Die Browserlaeufe werten jede solche Zeile als Fehler, in
   jeder Szene. In echten Gespraechen steht der Verstoss im Protokoll.

   Die Grundsaetze (Regelregister im Vault: "Agentic Commerce - Regelregister"):
   G1 beleg_monat      Kein Monat ohne Monat oder Datum in der Nachricht
                       (oder Ja auf einen Vorschlag mit diesem Monat).
   G2 beleg_reisende   Keine Zahl Reisender ohne Zahl oder Personenwort.
   G3 beleg_dauer      Keine Dauer ohne Zahl, Woche, Tag oder Datum.
   G4 beleg_budget     Kein Budget ohne Betrag (oder Ja auf einen Betrag).
   G5 knappheit_ohne_stand
                       Keine Aussage ueber Knappheit, bevor die Liste mit
                       allen Vorgaben eingestellt ist.
   G6 zahl_ungleich_karten
                       Die Zahl des Agenten und die Karten stimmen ueberein,
                       oder er sagt, was sich nicht einstellen liess.
   G7 fremder_filter   Nach der Suche wirkt kein Filter, der weder im Stand
                       steht noch erfragt wurde.
   G8 schleife         Dieselbe Frage nicht dreimal hintereinander.
   G12 angabe_verloren Was die Person nennt und das Modell meldet, steht am Ende
                       des Zugs im Stand oder kommt in der Antwort vor (30.12.2026).
   Dazu als Hinweis (kein Verstoss): zug_lang - ein Arbeitszug ueber 30 s,
   mit Rundgang ueber die Haeuser ueber 45 s. */
const Waechter = {
  ZUG_HOECHSTENS_MS: 30000,
  RUNDGANG_HOECHSTENS_MS: 60000,   // Ben 09.12. (sechster Lauf): 60 s sind das Maximum fuer einen Rundgang, auch mit 6 Haeusern
  FELDER: ["monat", "naechte", "erwachsene", "kinder", "personen", "maxPreis", "budgetGesamt", "von", "bis", "anreise"],

  ZAHLWORT: /\b(\d+|eins?|eine[mnrs]?|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf|dreizehn|vierzehn|fünfzehn|zwanzig|dreißig|dreissig|hundert|tausend|halbe?|paar)\b/i,
  MONATWORT: /januar|februar|m(ä|ae)rz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember|\b(jan|feb|apr|jun|jul|aug|sep|sept|okt|nov|dez)\b|\d{1,2}\.\s*\d{1,2}\.?|\d{4}-\d{2}-\d{2}|\bmonat|ostern|pfingsten|weihnacht|silvester|neujahr|\bin\s+(\S+\s+)?(\d+|einem|einer|zwei|drei|vier|f(ü|ue)nf|sechs|acht|zehn)\s+(tag|woche|monat)|n(ä|ae)chste[nm]?\s+(woche|monat)|(ü|ue)bermorgen|\bmorgen\b/i,
  PERSONWORT: /\ballein|\bsolo\b|zu (zweit|dritt|viert|fünft|fuenft|sechst)|\bpaar\b|\bfrau\b|\bmann\b|partner|freund|\behe(frau|mann|paar|partner)|famili|kind|sohn|söhne|soehne|tochter|töchter|baby|eltern|mutter|vater|mama|papa|\boma\b|\bopa\b|schwester|bruder|brüder|kolleg|erwachsen|jungs|mädels|maedels|enkel|\bich\b.*\bmein/i,
  DAUERWORT: /woche|wochenende|\btag|nacht|nächte|naechte|monat|\d{1,2}\.\s*\d{1,2}\.?|\d{4}-\d{2}-\d{2}|bis\s+(zum|ende)/i,
  BETRAGWORT: /€|euro|\beur\b|\bk\b|tausend|hundert|\d|fuff|\bzwanni|\bhunni/i,
  JA: /^\s*(ja|jo|jep|gern|gerne|ok|okay|passt|genau|klar|einverstanden|mach das|so machen|klingt gut|nimm|bis\s+\d)/i,
  KNAPP: /\b(nur( noch)?\s+(\d+|ein|eine[mn]?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|wenige)|keine|kaum|zu wenige?)\s+(passende[n]?\s+|weitere[n]?\s+|freie[n]?\s+)?(Häuser|Haus|Hotels?|Unterkünfte|Unterkunft|Ferienwohnung(en)?|Wohnung(en)?|Treffer|Angebote)\b/i,

  bild(p) {
    const b = {};
    for (const f of this.FELDER) b[f] = p?.[f] ?? null;
    return b;
  },
  // Beginn einer Nachricht der Person - nach seitenstandUebernehmen, damit
  // Werte, die sie auf der Seite selbst gewaehlt hat, nicht als neu gelten.
  beginnen(kern, text) {
    const l = kern?.lauf;
    if (!l) return;
    if (l.waechter) this.abschliessen(kern);
    l.waechter = { texte: [String(text || "")], profil: this.bild(l.profil), verlauf: (l.verlauf || []).length,
      protokoll: (l.protokoll || []).length, start: Date.now(), knapp: [], botDavor: this.letzterBot(l) };
  },
  // Was das Modell meldet, bevor der Kern es prueft (30.12.2026, G12)
  gemeldet(kern, name, a) {
    const w = kern?.lauf?.waechter;
    if (!w || !["stand_merken", "reisedaten_aendern"].includes(name) || !a || a.nurPruefen || a.nachricht_art === "frage") return;
    for (const f of ["monat", "anreise", "von", "naechte", "maxPreis", "budgetGesamt", "verpflegung", "typ", "ziel"]) if (a[f] != null) (w.gemeldet ||= {})[f] = a[f];
  },
  MONATE: ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"],
  VERPFLEGUNG: { ai: /all[\s-]?in/i, voll: /vollpension/i, halb: /halbpension/i, fruehstueck: /fr(ü|ue)hst(ü|ue)ck/i },
  /* Der Fehler aus Toms Lauf mit v605: "Lieber im April, so am 8." - das Modell
     meldete den 8. April, der Kern strich ihn, niemand sagte etwas. Einzelne
     Szenen merken das nur, wenn sie genau diesen Satz nachstellen. Hier gilt es
     fuer jede Nachricht jeder Szene. Bei Fragen und Verneinungen nicht. */
  verloren(kern) {
    const l = kern.lauf, w = l.waechter, g = w.gemeldet, p = l.profil || {}, text = w.texte.join(" ").toLowerCase();
    if (!g || /\?\s*$/.test(text) || /\b(nicht|nichts|kein\w*|statt|ohne|au(ß|ss)er|oder|egal|sondern|letzte\w*)\b/.test(text)) return [];
    const bot = (l.verlauf || []).slice(w.verlauf || 0).filter((n) => n.rolle === "bot").map((n) => String(n.text || "")).join(" ").toLowerCase(), v = [];
    const zahl = (n) => new RegExp(`(^|[^\\d.,])${n}(?![\\d]|[.,]\\d)`);
    const pruefe = (feld, wert, gesagt, da, angesprochen) => { if (wert != null && gesagt && !da && !angesprochen) v.push({ regel: "angabe_verloren", feld, wert }); };
    const m = Number(g.monat), tag = String(g.anreise || g.von || "").match(/^\d{4}-(\d{2})-(\d{2})$/);
    // "im Juni, nein, diesmal im September": Gilt der spaeter genannte Wert, ist nichts verloren
    const spaeter = (alt, neu) => neu >= 0 && neu > alt;
    const monatDa = Number(p.monat) === m || (p.monate || []).includes(m) || spaeter(text.lastIndexOf(this.MONATE[m - 1] || "-"), text.lastIndexOf(this.MONATE[p.monat - 1] || "-"));
    pruefe("monat", g.monat, text.includes(this.MONATE[m - 1] || "-"), monatDa, /monat|wann|ausgebucht/.test(bot) || bot.includes(this.MONATE[m - 1] || "-") || (bot.match(/[^.!?]*\?/g) || []).some((f) => this.MONATE.some((n) => f.includes(n))));
    if (tag) { const t = Number(tag[2]), mo = Number(tag[1]);
      pruefe("anreise", tag[0], new RegExp(`(^|\\D)0?${t}\\.?\\s*(0?${mo}(\\D|$)|${this.MONATE[mo - 1].slice(0, 3)})`).test(text), [p.anreise, p.von, p.anreiseAb, p.anreiseBis].some((x) => String(x || "").endsWith(tag[0].slice(4))), new RegExp(`(^|\\D)0?${t}\\.`).test(bot) || /anreis|datum|welche[nr]? tag|wann|ausgebucht/.test(bot)); }
    pruefe("naechte", g.naechte, zahl(g.naechte).test(text) && /n(ä|ae)cht|tage/.test(text), Number(p.naechte) === Number(g.naechte) || spaeter(text.search(zahl(g.naechte)), text.search(zahl(p.naechte || "-"))), /n(ä|ae)chte|wie lange|dauer/.test(bot));
    for (const f of ["maxPreis", "budgetGesamt"]) pruefe(f, g[f], zahl(g[f]).test(text) && /€|euro/.test(text), [p.maxPreis, p.budgetGesamt].some((x) => Number(x) === Number(g[f])), /€|preis|budget/.test(bot));
    const vp = this.VERPFLEGUNG[g.verpflegung];
    if (vp) pruefe("verpflegung", g.verpflegung, vp.test(text), p.verpflegung === g.verpflegung, /verpfleg|pension|inclusive|fr(ü|ue)hst/.test(bot));
    pruefe("typ", g.typ, g.typ === "hotel" ? /\bhotel\b/.test(text) : /ferienwohnung|apartment/.test(text), p.typ === g.typ || p.artEgal === true, /ferienwohnung|hotel/.test(bot));
    pruefe("ziel", g.ziel, typeof g.ziel === "string" && text.includes(g.ziel.toLowerCase()), p.zielId === g.ziel || (p.zieleAuswahl || []).includes(g.ziel), /region|wohin|ziel/.test(bot) || bot.includes(String(g.ziel).toLowerCase()));
    return v;
  },
  nachtrag(kern, text) {
    const w = kern?.lauf?.waechter;
    if (w) w.texte.push(String(text || ""));
  },
  letzterBot(l) {
    const v = (l.verlauf || []).filter((n) => n.rolle === "bot");
    return v.length ? String(v[v.length - 1].text || "") : "";
  },
  // Jeder Satz des Agenten geht hier vorbei (aus sagen). Knappheit wird im
  // Moment des Sagens geprueft, nicht erst am Ende des Zugs.
  satz(kern, text) {
    const l = kern?.lauf;
    if (!l || typeof Werkzeugkasten === "undefined") return;
    const t = String(text || "");
    if (!this.KNAPP.test(t)) return;
    // "Das schliesst keine Haeuser aus" ist keine Aussage ueber Knappheit (10.12.2026)
    if (!this.KNAPP.test(t.replace(/schlie(ß|ss)t\s+kein\w*\s+(\S+\s+){0,2}aus\b/gi, ""))) return;
    let stand = true;
    try { stand = Werkzeugkasten.seiteZeigtStand(l.profil || {}, l); } catch { stand = true; }
    if (stand) return;
    if (l.waechter) { l.waechter.knapp.push(t.slice(0, 140)); return; }
    // Ein Zug, den der Agent selbst begonnen hat (keine Nachricht davor): sofort melden
    const x = { regel: "knappheit_ohne_stand", satz: t.slice(0, 140), text: "(ohne Nachricht)", bereich: this.bereich([]) };
    kern.notieren("grundsatz", x);
    try { console.warn("GRUNDSATZ " + JSON.stringify(x)); } catch { /* egal */ }
  },

  /* Haus oder Flug (16.12.2026): Fehler und Arbeitszeit werden getrennt
     ausgezaehlt (Pilot-Auswertung). Flug ist ein Zug, in dem etwas mit dem
     Flug geschah (Ereignisse "flug...") oder das Flugfenster offen ist. */
  bereich(ereig) {
    // Die blosse Vorauswahl in der Kasse ist keine Arbeit am Flug
    const flug = (ereig || []).some((e) => /^flug/.test(String(e.ereignis || "")) && !/^flug_(vorausgewaehlt|uebernommen)$/.test(e.ereignis))
      || (typeof Fluege !== "undefined" && !!Fluege.offen);
    return flug ? "flug" : "haus";
  },

  pruefen(kern) {
    const l = kern.lauf, w = l.waechter, p = l.profil || {}, vor = w.profil, jetzt = this.bild(p);
    const text = w.texte.join(" \n ");
    const neu = (f) => jetzt[f] != null && jetzt[f] !== "" && JSON.stringify(jetzt[f]) !== JSON.stringify(vor[f]);
    const datumNeu = neu("von") || neu("bis") || neu("anreise");
    const jaAuf = (re) => this.JA.test(text) && re.test(w.botDavor);
    const v = [];
    // "egal / such du aus" ueberlaesst die Wahl dem Kern (Monatsvergleich) - wie die Regel im Kern selbst
    const ueberlassen = /egal|gleich|such du|du entscheid|dein vorschlag|nimm|w(ä|ae)hl du|such(e)? (den|einen) aus/i.test(text);
    // Fuer den sichtbaren Monatsvergleich steht der erste Monat nur vorlaeufig da, die Person waehlt danach
    const vergleich = (l.protokoll || []).slice(w.protokoll).some((e) => e.ereignis === "monatsvergleich_angesetzt");
    if (neu("monat") && !this.MONATWORT.test(text) && !datumNeu && !ueberlassen && !vergleich) {
      const name = ["januar", "februar", "m(ä|ae)rz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"][jetzt.monat - 1];
      if (!(name && jaAuf(new RegExp(name, "i")))) v.push({ regel: "beleg_monat", wert: jetzt.monat });
    }
    if ((neu("erwachsene") || neu("kinder")) && !this.ZAHLWORT.test(text) && !this.PERSONWORT.test(text) && !jaAuf(/\d|reisende|person|erwachsen|kind/i))
      v.push({ regel: "beleg_reisende", wert: { e: jetzt.erwachsene, k: jetzt.kinder } });
    if (neu("naechte") && !datumNeu && !this.ZAHLWORT.test(text) && !this.DAUERWORT.test(text) && !jaAuf(/nächte|naechte|nacht|woche|tage/i))
      v.push({ regel: "beleg_dauer", wert: jetzt.naechte });
    // Auch die Antwort auf "pro Person oder fuer alle zusammen?" zu einem genannten Betrag
    const zuBetrag = /€/.test(w.botDavor) && /zusammen|insgesamt|gesamt|pro (person|nacht|kopf|tag)|f(ü|ue)r alle|je person/i.test(text);
    if ((neu("maxPreis") || neu("budgetGesamt")) && !this.BETRAGWORT.test(text) && !jaAuf(/€/) && !zuBetrag)
      v.push({ regel: "beleg_budget", wert: jetzt.maxPreis ?? jetzt.budgetGesamt });
    for (const s of w.knapp) v.push({ regel: "knappheit_ohne_stand", satz: s });
    const ereig = (l.protokoll || []).slice(w.protokoll);
    for (const e of ereig) {
      if (/^(lage_)?zahl_abweichung$/.test(e.ereignis) && !(e.nichtEinstellbar || []).length)
        v.push({ regel: "zahl_ungleich_karten", agent: e.agent ?? e.kern, karten: e.karten ?? e.seite });
    }
    try {
      const gesucht = ereig.some((e) => e.ereignis === "suche" || e.ereignis === "filter_gesetzt");
      if (gesucht && typeof Werkzeuge !== "undefined" && Werkzeuge.seite?.() === "results" && typeof Werkzeuge.seitenAuswahl === "function") {
        const wunsch = Werkzeugkasten.seitenAuswahlWunsch(p), hotel = Werkzeugkasten.seitenTyp(p) === "hotel";
        const fremd = Werkzeuge.seitenAuswahl().filter((x) => !(["kategorie", "sterne", "verpflegung"].includes(x.art) && !hotel)
          && !(x.art === "gesamt" && p.budgetGesamt) && !wunsch.has(x.schluessel));
        if (fremd.length) v.push({ regel: "fremder_filter", was: fremd.map((x) => x.label) });
      }
    } catch { /* Seite ohne Filter */ }
    // G8: die letzte Frage des Agenten dreimal hintereinander gleich
    const frage = (s) => { const m = String(s || "").match(/[^.!?]*\?(?=[^?]*$)/); return m ? m[0].trim().toLowerCase().replace(/\d+/g, "#") : null; };
    const bots = (l.verlauf || []).filter((n) => n.rolle === "bot").slice(-3).map((n) => frage(n.text));
    if (bots.length === 3 && bots[0] && bots.every((f) => f === bots[0]) && (l.verlauf || []).length > w.verlauf)
      v.push({ regel: "schleife", frage: bots[0].slice(0, 100) });
    /* G9 (06.12.2026): kein Bruchstueck im Chat. In Bens Durchlauf stand
       "Sauberkeit | Essen | Lage Budget 1400 € gesamt statt Budget 900 €
       gesamt - ..." in einer Nachricht: eine Knopfzeile und ein roher Satz
       des Kerns. Geprueft werden die Nachrichten dieses Zugs. */
    for (const n of (l.verlauf || []).slice(w.verlauf || 0)) {
      if (n.rolle !== "bot") continue;
      const t = String(n.text || "");
      if (/[^\s|]\s*\|\s*[^\s|]/.test(t) || /\bundefined\b|\bNaN\b|\[object/.test(t) || /\b(Budget|Preis) [\d.]+ € \w+ statt (Budget|Preis)\b/.test(t))
        v.push({ regel: "text_bruchstueck", satz: t.slice(0, 120) });
    }
    /* G10 (06.12.2026): Reisedaten liegen nicht vor dem fruehesten Tag und
       nicht mehr als ein Jahr voraus. Aus "Dezember, am 27." wurde am
       06.12. der 27.12.2027 - ohne dass es jemand gesagt hat. */
    if (neu("von") && /^\d{4}-\d{2}-\d{2}$/.test(String(jetzt.von || ""))) {
      const von = new Date(jetzt.von), heute = new Date();
      const tage = (von - new Date(heute.getFullYear(), heute.getMonth(), heute.getDate())) / 86400000;
      if (tage < 0 || tage > 366) v.push({ regel: "datum_unplausibel", von: jetzt.von });
    }
    v.push(...this.verloren(kern));
    /* G11 (26.12.2026): kein Rohwert im Bericht - jede Zeile aller Laeufe */
    for (const z of (l.log || []).slice(-40)) if (z?.art === "schritt" && /undefined|\bnull\b|NaN|\[object|\b\d{4}-\d\d\b|: ?(\n|$)|: ,|, ,/.test(String(z.text)))
      v.push({ regel: "schritt_rohwert", satz: String(z.text).slice(0, 160) });
    return v;
  },

  abschliessen(kern) {
    const l = kern?.lauf;
    if (!l?.waechter) return [];
    let v = [];
    try { v = this.pruefen(kern); } catch (e) { v = []; try { console.warn("WAECHTER-FEHLER", e.message); } catch { /* egal */ } }
    const dauer = Date.now() - l.waechter.start;
    const text = l.waechter.texte.join(" | ").slice(0, 80);
    const zugEreig = (l.protokoll || []).slice(l.waechter.protokoll);
    const rundgang = zugEreig.some((e) => e.ereignis === "rundgang_start");
    const bereich = this.bereich(zugEreig);
    l.waechter = null;
    for (const x of v) {
      kern.notieren("grundsatz", { ...x, text, bereich });
      try { console.warn("GRUNDSATZ " + JSON.stringify({ ...x, text, bereich })); } catch { /* egal */ }
    }
    if (dauer > 1500) kern.notieren("zugdauer", { ms: dauer, text, rundgang, bereich });
    if (dauer > (rundgang ? this.RUNDGANG_HOECHSTENS_MS : this.ZUG_HOECHSTENS_MS)) { try { console.warn("HINWEIS zug_lang " + JSON.stringify({ ms: dauer, text, rundgang })); } catch { /* egal */ } }
    return v;
  },
};
if (typeof module !== "undefined" && module.exports) module.exports = { Waechter };
