/* Absicherung (25.11.2026): Rueckfrage mit Ja/Nein und Sammelfrage
   ==================================================================
   Ben: "Das Modell versteht, der Kern fragt zurueck." Zwei Stufen:
     1. Zweifelt der Kern an einem wichtigen Wert, speichert er ihn nicht,
        sondern fragt mit "Ja" / "Nein: ..." (Werkzeugkasten.
        bestaetigungRueckfrage). Ein reines Ja liest der Kern, alles andere
        das Modell - mit dem Wissen, welcher Wert gerade verneint wurde.
     2. Vor den Vorschlaegen einmal gesammelt: Bitte markiere, was ich
        richtig verstanden habe. Nicht Markiertes nimmt der Kern heraus,
        danach fragt der Fahrplan das Thema ganz normal neu.
   Die Person ist die einzige Instanz, die weiss, ob etwas WAHR ist. Die
   Liste kommt aus derselben Quelle wie die Leiste "Verstanden"
   (Politik.eckdaten) - was dort steht, steht auch hier. */
const Absicherung = {
  // Zeile in der Leiste -> Aufschrift, Thema im Fahrplan, Felder im Stand
  ZEILEN: {
    Ziel: { label: "Ziel", thema: "ziel", felder: ["zielId", "zieleAuswahl", "richtung", "zielOffen", "zieleErlaubt", "zieleDazu", "mindestGrad", "zielVorgemerkt"], frage: true },
    Nicht: { label: "Nicht", thema: null, felder: ["zieleAus"] },
    Art: { label: "Unterkunft", thema: "art", felder: ["typ", "artEgal", "artGenannt", "artErwaehnt"], frage: true },
    Zeit: { label: "Zeit", thema: "zeit", felder: ["monat", "monate", "von", "bis", "anreise", "monatAusVergleich", "jahreszeit", "flexibel", "anreiseBis", "anreiseAb"], frage: true },
    Wer: { label: "Reisende", thema: "reisende", felder: ["erwachsene", "kinder", "personen", "kinderAlter"], auch: ["kinderAlter"], frage: true },
    Zimmer: { label: "Zimmer", thema: "zimmer", felder: ["zimmer"], frage: true },
    Daten: { label: "Reisetage", thema: "anreise", felder: ["von", "bis", "anreise"] },
    Anreise: { label: "Anreise", thema: "anreise", felder: ["anreise", "von", "bis", "anreiseBis", "anreiseAb"] },
    Dauer: { label: "Dauer", thema: "dauer", felder: ["naechte", "von", "bis"], frage: true },
    Strand: { label: "Strand", thema: null, felder: ["maxStrand", "strandEgal"] },
    Sterne: { label: "Sterne", thema: null, felder: ["mindestSterne"] },
    Note: { label: "Note", thema: null, felder: ["mindestbewertung"] },
    Bewertung: { label: "Bewertung", thema: null, felder: ["bewertungEgal"] },
    Essen: { label: "Verpflegung", thema: "verpflegung", felder: ["verpflegung", "verpflegungEgal"], frage: true },
    Budget: { label: "Preis", thema: "preis", felder: ["budgetGesamt", "maxPreis", "preisEgal", "preisProPerson"], frage: true },
    Bis: { label: "Preis", thema: "preis", felder: ["maxPreis", "budgetGesamt", "preisEgal", "preisProPerson"], frage: true },
    Preis: { label: "Preis", thema: "preis", felder: ["preisEgal", "budget", "maxPreis", "budgetGesamt"], frage: true },
    Muss: { label: "Muss", thema: null, felder: ["ausstattung"], liste: true },
    Wichtig: { label: "Wichtig", thema: null, felder: ["kriterien", "wuensche"], liste: true },
    Flug: { label: "Flug", thema: "flug", felder: ["flug", "flugAb", "flugAbAuswahl", "flugAbEgal"], auch: ["flugAb"], frage: true },
  },
  REIHE: ["Ziel", "Nicht", "Wer", "Zeit", "Anreise", "Daten", "Dauer", "Art", "Zimmer", "Flug", "Essen", "Budget", "Bis", "Preis", "Strand", "Sterne", "Note", "Bewertung", "Muss", "Wichtig"],

  // Die Zeilen der Sammelfrage; gleiche Zeilen (Muss, Wichtig) werden eine
  punkte(p, lauf = {}) {
    const roh = typeof Politik !== "undefined" ? Politik.eckdaten(p || {}) : [];
    const je = {};
    for (const e of roh) {
      const z = this.ZEILEN[e.feld];
      if (!z || /^(flexibel|alle Regionen|egal|offen)$/.test(e.wert)) continue;      // nichts Festes, nichts zu bestaetigen
      (je[e.feld] ||= { feld: e.feld, label: z.label, werte: [] }).werte.push(e.wert);
    }
    const h = lauf.herkunft || {};
    const LANG = { Wer: () => this.reisendeText(p), Bis: () => `bis ${p.maxPreis} € pro Nacht`, Budget: () => `${p.budgetGesamt} € ${p.flug ? "für Unterkunft und Flug" : "gesamt"}`,
      /* Flug: dieselbe Zeile wie im Gedaechtnis (G18, 09.12.2026) - vorher
         ein eigener Text ohne Klasse ("ab Frankfurt"). */
      Flug: () => (p.flug ? (roh.find((e) => e.feld === "Flug")?.wert || "ja") : "ohne Flug"), Anreise: () => this.tagText(p) };
    return Object.values(je)
      .map((x) => ({ ...x, wert: (LANG[x.feld] && LANG[x.feld]()) || x.werte.join(", "), sicher: h[x.feld] !== "modell" }))
      .sort((a, b) => (a.sicher === b.sicher ? this.REIHE.indexOf(a.feld) - this.REIHE.indexOf(b.feld) : a.sicher ? 1 : -1))
      .map(({ feld, label, wert, sicher }) => ({ feld, label, wert, sicher }));
  },
  reisendeText(p) {
    const t = [];
    if (p.erwachsene) t.push(`${p.erwachsene} ${p.erwachsene === 1 ? "Erwachsener" : "Erwachsene"}`);
    if (p.kinder) t.push(`${p.kinder} ${p.kinder === 1 ? "Kind" : "Kinder"}${(p.kinderAlter || []).length ? ` (${p.kinderAlter.join(", ")})` : ""}`);
    return t.join(", ") || (p.personen ? `${p.personen} Personen` : "");
  },
  tagText(p) {
    const d = String(p.anreise || "").match(/-(\d{2})-(\d{2})$/);
    return d ? `${+d[2]}. ${typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[+d[1] - 1] : d[1]}` : "";
  },

  /* Woher eine Angabe stammt: "modell" = aus freiem Text gedeutet (steht in
     der Liste oben), sonst Chip, woertlich oder vom Kern gerechnet. Gerufen
     am Ende von stand_merken. */
  herkunftVermerken(kern, vorher) {
    if (typeof Politik === "undefined") return;
    const als = (p) => { const o = {}; for (const e of Politik.eckdaten(p || {})) (o[e.feld] ||= []).push(e.wert); return o; };
    const a = als(vorher), b = als(kern.lauf.profil), h = (kern.lauf.herkunft ||= {});
    // Vom Kern gelesen oder von Kern und Modell gleich gelesen
    const gelesen = [...(kern.lauf.selbstGelesen || []), ...(kern.lauf.gleichGelesen || [])];
    kern.lauf.gleichGelesen = null;
    for (const f of Object.keys(b)) {
      if (JSON.stringify(a[f]) === JSON.stringify(b[f])) continue;
      const z = this.ZEILEN[f];
      // Die Reisetage rechnet der Kern aus Anreise und Dauer - die stehen einzeln da
      h[f] = f === "Daten" || kern.lauf.chipFest || (z && z.felder.some((x) => gelesen.includes(x))) ? "sicher" : "modell";
    }
  },

  /* Der Halt vor den Vorschlaegen. Vor der Suche, damit die Seite nicht
     zweimal durchlaufen wird. Beim zweiten Mal nur, was sich geaendert hat
     und nicht eindeutig war. */
  sammelHalt(kern, p) {
    if (!kern?.lauf || typeof AgentPanel === "undefined" || !AgentPanel.sammelZeigen) return null;
    if (typeof STELLSCHRAUBEN !== "undefined" && STELLSCHRAUBEN.sammelfrage === false) return null;
    const l = kern.lauf, best = (l.sammelBestaetigt ||= {});
    const erste = !l.sammelGefragt;
    const offen = this.punkte(p, l).filter((x) => best[x.feld] !== x.wert && (erste || !x.sicher));
    if (!offen.length || (l.sammelGefragt || 0) >= 3) return null;
    l.sammelGefragt = (l.sammelGefragt || 0) + 1;
    l.sammelOffen = { punkte: offen, zug: l.zugSeit || null };
    const satz = erste ? "Bevor ich die Häuser heraussuche, kurz zur Sicherheit: Bitte markiere, was ich richtig verstanden habe."
      : `Das hat sich geändert. ${offen.length === 1 ? "Stimmt es" : "Bitte markiere, was"} ${offen.length === 1 ? "so?" : "ich jetzt richtig verstanden habe."}`;
    kern.sagen(satz);
    kern.gespraechPush({ role: "assistant", content: `${satz} ${offen.map((x) => `${x.label}: ${x.wert}`).join("; ")}` });
    const eintrag = { rolle: "sammel", punkte: offen, zeit: Date.now() };
    l.verlauf.push(eintrag);
    AgentPanel.sammelZeigen(eintrag, { offen: true });
    l.chips = []; l.chipWirkung = null; l.chipThema = null;
    AgentPanel.setSuggestions([]);
    l.vorgehenFuer = null;      // sonst erzwingt nach der Antwort niemand die Suche
    l.kernWartet = true;
    kern.notieren("sammel_gezeigt", { punkte: offen.map((x) => x.feld), unsicher: offen.filter((x) => !x.sicher).map((x) => x.feld) });
    kern.sichern();
    return { ergebnis: { nichtVorgelegt: true, grund: "wartet auf die Bestaetigung der Angaben",
      hinweis: "Der Chat hat die Person gebeten zu markieren, was richtig verstanden ist. Ruf KEIN Werkzeug und schreib nichts dazu." } };
  },

  /* Der Klick auf "Weiter". markiert = Liste der richtigen Zeilen. */
  sammelAntwort(markiert) {
    const kern = typeof Kern !== "undefined" ? Kern : null, o = kern?.lauf?.sammelOffen;
    if (!o || kern.laeuft || kern.lauf.ausstehend) return;
    const falsch = o.punkte.filter((x) => !markiert.includes(x.feld));
    if (falsch.length === o.punkte.length && o.punkte.length > 1 && !o.nachgefragt) {
      o.nachgefragt = true;
      const satz = "Du hast nichts markiert. Stimmt wirklich nichts davon?";
      kern.sagen(satz);
      kern.gespraechPush({ role: "assistant", content: satz });
      kern.lauf.chips = ["Doch, alles richtig", "Nein, nichts stimmt"];
      AgentPanel.setSuggestions(kern.lauf.chips);
      kern.notieren("sammel_nichts_markiert", {});
      kern.sichern();
      return;
    }
    kern.eingabe(falsch.length ? `${falsch.length === o.punkte.length ? "Das stimmt nicht" : "Alles richtig, außer"}: ${falsch.map((x) => x.label).join(", ")}` : "Alles richtig");
  },

  /* Am Anfang jeder Nachricht. Liest nur die eigenen Wortlaute und ein
     reines Ja - alles andere gehoert dem Modell. */
  nachrichtLesen(kern, t) {
    const l = kern.lauf;
    l.neinWert = null; l.gesperrt = null; l.reisendeFrage = null;
    const roh = String(t || "").trim();
    // 1. Rueckfrage mit Ja / Nein
    const r = l.jaNeinOffen;
    l.jaNeinOffen = null;
    if (r) {
      if (Werkzeugkasten.abschlussJa(roh)) {
        kern.notieren("rueckfrage_ja", { felder: Object.keys(r.werte) });
        Werkzeugkasten.chipMerken(kern, r.thema, r.werte, null, roh);      // gilt wie ein Chip: das Modell ueberstimmt es nicht
        Werkzeugkasten.werteUebernehmen(kern, r.thema, r.werte, roh, "rueckfrage_bestaetigt");
      } else {
        if (/^\s*(nein|ne+|nee|nö+|falsch|stimmt nicht)\b/i.test(roh)) {
          l.neinWert = { werte: r.werte, satz: r.satz };
          (l.neinZahl ||= {})[r.thema] = (l.neinZahl[r.thema] || 0) + 1;
        }
        kern.notieren("rueckfrage_kein_ja", { felder: Object.keys(r.werte), nein: !!l.neinWert });
      }
    }
    // 2. Sammelfrage
    const o = l.sammelOffen;
    if (!o) return;
    const schliessen = (falsch) => {
      const best = (l.sammelBestaetigt ||= {});
      for (const x of o.punkte) if (!falsch.includes(x)) { best[x.feld] = x.wert; (l.herkunft ||= {})[x.feld] = "bestaetigt"; }
      const e = [...(l.verlauf || [])].reverse().find((n) => n.rolle === "sammel" && !n.fertig);
      if (e) { e.fertig = true; e.markiert = o.punkte.filter((x) => !falsch.includes(x)).map((x) => x.feld); }
      l.sammelOffen = null;
      if (typeof AgentPanel !== "undefined") AgentPanel.sammelFertig?.(e);
      kern.notieren("sammel_antwort", { richtig: o.punkte.length - falsch.length, falsch: falsch.map((x) => x.feld), unsicherFalsch: falsch.filter((x) => !x.sicher).map((x) => x.feld) });
    };
    const alles = /^(alles richtig|doch, alles richtig)$/i.test(roh) || Werkzeugkasten.abschlussJa(roh);
    const m = roh.match(/^(alles richtig, außer|das stimmt nicht): (.+)$/i);
    if (alles) { schliessen([]); l.vorgehenFuer = null; }
    else if (m || /^nein, nichts stimmt$/i.test(roh)) {
      const namen = m ? m[2].split(",").map((x) => x.trim().toLowerCase()) : null;
      const falsch = o.punkte.filter((x) => !namen || namen.includes(x.label.toLowerCase()));
      schliessen(falsch);
      this.herausnehmen(kern, falsch);
    } else {
      /* Getippt statt geklickt ("der Preis stimmt nicht, eher 200"): liest
         das Modell. Die Liste ist damit erledigt; was sich aendert, wird
         vor den Vorschlaegen noch einmal gezeigt. */
      schliessen([]);
      l.vorgehenFuer = null;
    }
  },

  /* Nachfragen statt loeschen (10.12.2026, Ben, siebter Lauf).
     ------------------------------------------------------------------
     "Wenn man das Ziel zuruecksetzt, vergisst er wirklich alles dazu.
     Besser waere, wenn er fragt: Du hast die und die Region ausgewaehlt,
     was soll ich aendern? ... Aktuell sagt er, wenn man eher warm
     ausgesucht hatte: okay, du moechtest also eher kalt. Er legt den
     Leuten was in den Mund."
     Bis hierher nahm `herausnehmen` die nicht markierten Angaben aus dem
     Stand und liess den Fahrplan das Thema neu fragen. Jetzt bleibt der
     Stand, wie er ist, und der Kern fragt selbst - ohne Modell, ohne
     Vermutung -, was sich aendern soll. Die Antwort liest das Modell wie
     jede andere; vor den Vorschlaegen zeigt die Sammelfrage das Geaenderte
     noch einmal. */
  // Ein blankes Nein auf die Sammelfrage (01.01.2027, Tom: es galt als Ja)
  NUR_NEIN: /^\W*(nein|nee?|nö+|noe|falsch|(das |es )?(stimmt|passt)( so| leider| gar)* nicht( so| ganz)?|nicht (ganz |so )?richtig)(\W+(danke|leider|nicht|falsch|(das |es )?(stimmt|passt)( so| leider)* nicht))*\W*$/i,
  korrekturAntwort(kern, t, opts = {}) {
    const l = kern.lauf, o = l.sammelOffen;
    if (!o) return false;
    const roh = String(t || "").trim();
    const m = roh.match(/^(alles richtig, außer|das stimmt nicht): (.+)$/i);
    const nichts = /^nein, nichts stimmt$/i.test(roh) || this.NUR_NEIN.test(roh);
    if (!m && !nichts) return false;
    const namen = m ? m[2].split(",").map((x) => x.trim().toLowerCase()) : null;
    const falsch = o.punkte.filter((x) => !namen || namen.includes(x.label.toLowerCase()));
    if (!falsch.length) return false;
    if (!opts.gezeigt) kern.sagen(roh, "user");
    kern.gespraechPush({ role: "user", content: roh });
    // Die richtigen Zeilen gelten als bestaetigt, die Liste ist erledigt
    const best = (l.sammelBestaetigt ||= {});
    for (const x of o.punkte) if (!falsch.includes(x)) { best[x.feld] = x.wert; (l.herkunft ||= {})[x.feld] = "bestaetigt"; }
    const e = [...(l.verlauf || [])].reverse().find((n) => n.rolle === "sammel" && !n.fertig);
    if (e) { e.fertig = true; e.markiert = o.punkte.filter((x) => !falsch.includes(x)).map((x) => x.feld); }
    l.sammelOffen = null;
    if (typeof AgentPanel !== "undefined") AgentPanel.sammelFertig?.(e);
    kern.notieren("sammel_antwort", { richtig: o.punkte.length - falsch.length, falsch: falsch.map((x) => x.feld), unsicherFalsch: falsch.filter((x) => !x.sicher).map((x) => x.feld) });
    l.korrekturOffen = { felder: falsch.map((x) => x.feld), zug: l.zugSeit || null };
    l.vorgehenFuer = null; l.gefragt = null; l.zuletztGefragt = null;
    const teile = falsch.map((x) => `${x.label}: ${x.wert}`);
    const satz = falsch.length === 1
      ? `Was soll ich bei „${falsch[0].label}“ ändern? Im Moment habe ich: ${falsch[0].wert}.`
      : `Was soll ich ändern? Im Moment habe ich: ${teile.join("; ")}.`;
    kern.sagenUndMerken(satz);
    l.chips = []; AgentPanel?.setSuggestions?.([]);
    kern.notieren("korrektur_gefragt", { felder: falsch.map((x) => x.feld) });
    kern.sichern();
    return true;
  },

  /* "Flug: ab Düsseldorf" abgewaehlt heisst meist: falscher Flughafen
     (25.11.2026). Der Agent nahm den ganzen Flug raus und fragte alles neu.
     Jetzt bleibt der Flug, offen ist nur der Flughafen - die Frage bietet
     "Ohne Flug" mit an. */
  zeileFuer(x, p) {
    const z = this.ZEILEN[x.feld];
    /* Steht die Klasse mit in der Zeile (09.12.2026), kann sie gemeint
       sein: Bens sechster Lauf - "Flug" abgewaehlt, gemeint war Business.
       Dann sind Flughafen und Klasse offen; die Frage danach laesst die
       Person sagen, was nicht stimmt. */
    if (x.feld === "Flug" && x.mitFlug) return { ...z, thema: "flugAb", auch: p.flugKlasse ? ["flugKlasse"] : [], felder: ["flugAb", "flugAbAuswahl", "flugAbEgal", ...(p.flugKlasse ? ["flugKlasse"] : [])] };
    return z;
  },

  // Angaben loeschen und ihr Thema wieder oeffnen
  herausnehmen(kern, zeilen) {
    const l = kern.lauf, p = l.profil || (l.profil = {}), gesperrt = new Set();
    zeilen = zeilen.map((x) => (x.feld === "Flug" ? { ...x, mitFlug: !!(p.flug && p.flugAb) } : x));
    for (const x of zeilen) {
      const z = this.zeileFuer(x, p);
      if (!z) continue;
      if (x.feld === "Flug") l.flugKorrektur = z.thema === "flugAb";
      for (const f of z.felder) { delete p[f]; if (p.vonPerson) delete p.vonPerson[f]; gesperrt.add(f); }
      for (const t of [z.thema, ...(z.auch || [])].filter(Boolean)) {
        for (const merker of ["besprochen", "gefragtWie", "uebersprungen", "nichtVerstanden", "ohneAntwort", "tippfehlerGefragt", "unsicherGefragt"]) if (l[merker] && typeof l[merker] === "object") delete l[merker][t];
      }
      if (x.feld === "Anreise" || x.feld === "Daten" || x.feld === "Zeit") { l.datumFrage = null; if (x.feld === "Zeit") p.flexibel = undefined; }
      if (z.thema === "preis") { l.preisGewarnt = {}; l.preisGesagt = null; }
      if (z.thema === "flug" || z.thema === "flugAb") l.flughafenGewaehlt = null;
      delete (l.herkunft || {})[x.feld]; delete (l.sammelBestaetigt || {})[x.feld];
    }
    l.gesperrt = { felder: [...gesperrt] };
    // Erst fragen, dann suchen: Steht eine Frage aus, gilt der Stand als gesucht
    const neu = zeilen.flatMap((x) => { const z = this.zeileFuer(x, p); return z?.frage ? [z.thema, ...(z.auch || [])] : []; });
    l.sammelNeu = [...new Set([...(l.sammelNeu || []), ...neu])];
    l.gesuchtMit = neu.length && typeof Werkzeugkasten !== "undefined" ? Werkzeugkasten.eckdatenSchluessel(p) : null;
    l.gefiltertMit = null; l.vorgehenFuer = null; l.gefragt = null; l.zuletztGefragt = null;
    // Beim Flug sagt die Frage danach schon alles
    const nenn = zeilen.filter((x) => x.feld !== "Flug").map((x) => (x.feld === "Nicht" ? `den Ausschluss von ${x.wert}` : x.feld === "Wer" ? "die Reisenden" : x.feld === "Zeit" ? x.wert : x.feld === "Anreise" || x.feld === "Daten" ? "den Anreisetag" : x.wert));
    if (nenn.length) (l.annahmeOffen ||= []).push({ thema: null, eigenesTun: true, felder: {}, text: `Dann nehme ich ${nenn.length > 1 ? `${nenn.slice(0, -1).join(", ")} und ${nenn[nenn.length - 1]}` : nenn[0]} wieder raus.` });
    kern.notieren("sammel_herausgenommen", { felder: [...gesperrt] });
    kern.standAnzeigen?.();
  },

  /* Was das Modell in DIESEM Zug nicht wieder eintragen darf: eben
     Herausgenommenes und eben Verneintes. Gerufen am Anfang von stand_merken. */
  ARGUMENT: { zielId: ["ziel"], personen: ["personenGesamt"], maxStrand: ["maxStrandMeter"], kriterien: ["wuensche"], artGenannt: ["typ"] },
  sperreAnwenden(a, kern) {
    const l = kern.lauf;
    for (const f of l.gesperrt?.felder || []) for (const k of [f, ...(this.ARGUMENT[f] || [])]) if (k in a) { kern.notieren("gesperrt_abgewiesen", { feld: k }); delete a[k]; }
    if (l.neinWert) {
      const du = String([...(l.gespraech || [])].reverse().find((n) => n.role === "user")?.content || "").toLowerCase();
      for (const [f, w] of Object.entries(l.neinWert.werte)) for (const k of [f, ...(this.ARGUMENT[f] || [])]) {
        if (a[k] == null || JSON.stringify(a[k]) !== JSON.stringify(w)) continue;
        // Nennt die Person genau diesen Wert doch ("nein, warte, ja Köln"), gilt er
        if (typeof w === "string" && du.includes(w.toLowerCase())) continue;
        kern.notieren("verneint_abgewiesen", { feld: k, wert: w }); delete a[k];
      }
    }
  },

  /* Zweimal lesen (26.11.2026): Reisende, Zeit, Dauer, Preis
     ------------------------------------------------------------------
     Das Modell bekommt dieselbe Nachricht ein zweites Mal, mit einer
     schlichten Frage zu genau einem Thema (api/agent.js, NACHLESEN). Auf 30
     unabhaengigen Saetzen lag es damit 29-mal richtig. Der Kern vergleicht:
       gleich      -> gilt (und gilt als sicher)
       verschieden -> "Ja / Nein: ..."
       unklar      -> nichts merken, der Fahrplan fragt - je Thema einmal
       nur die zweite hat einen Wert, und danach war gefragt -> sie gilt
     Laeuft gleichzeitig mit der ersten Lesung los und haelt hoechstens
     WARTEN_MS auf. Ziel ist nicht dabei: dort sind Fragezeichen-Regel,
     Rueckfrage und Sammelfrage besser (gemessen). */
  WARTEN_MS: 2500,
  ANLASS: {
    reisende: /(?<![a-zäöüß])(mein\w*|unser\w*|frau|mann|freund\w*|partner\w*|sohn|s(ö|oe)hne|tochter|t(ö|oe)chter|kind\w*|kids|baby|eltern|mutter|vater|mama|papa|oma|opa|bruder|schwester|geschwister|familie|zwilling\w*|drilling\w*|enkel\w*|cousin\w*|kumpel\w*|clique|gruppe|m(ä|ae)dels?|jungs|paar|personen|leute|erwachsene\w*|zu (zweit|dritt|viert|f(ü|ue)nft|sechst)|allein\w*|wir sind)(?![a-zäöüß])/i,
    zeit: /januar|februar|m(ä|ae)rz|april|(?<![a-zäöüß])mai(?![a-zäöüß])|juni|juli|august|september|oktober|november|dezember|monat/i,
    dauer: /n(ä|ae)chte?|woche|(?<![a-zäöüß])tage?n?(?![a-zäöüß])|l(ä|ae)nger|k(ü|ue)rzer/i,
    preis: /€|euro|budget|teurer|billiger|(?<![a-zäöüß])pro (nacht|person|nase|kopf)/i,
  },
  GRUPPE: { reisende: ["erwachsene", "kinder", "personenGesamt"], zeit: ["monat", "monate", "von", "anreise"], dauer: ["naechte", "von"], preis: ["maxPreis", "budgetGesamt", "preisEgal"] },
  standText(thema, p) {
    switch (thema) {
      case "reisende": return this.reisendeText(p);
      case "zeit": return p.monat ? (typeof MONATSNAMEN !== "undefined" ? MONATSNAMEN[p.monat - 1] : `Monat ${p.monat}`) : "";
      case "dauer": return p.naechte ? `${p.naechte} Nächte` : "";
      case "preis": return p.maxPreis ? `bis ${p.maxPreis} € pro Nacht` : p.budgetGesamt ? `bis ${p.budgetGesamt} € gesamt` : "";
      default: return "";
    }
  },
  nachlesenStarten(kern, t) {
    this.lesung = null;
    const l = kern.lauf, p = l.profil || {};
    if (typeof Modell === "undefined" || !Modell.nachlesen || typeof STELLSCHRAUBEN === "undefined") return;
    const an = STELLSCHRAUBEN.nachlesen || [];
    const roh = String(t || "").trim();
    if (!an.length || !roh || l.chipFest || Werkzeugkasten.inhaltsleer(roh)) return;
    const themen = an.filter((th) => {
      if (l.gefragt !== th && !this.ANLASS[th]?.test(roh)) return false;
      if (Werkzeugkasten.chipBedeutung?.(th, roh, p)) return false;                 // Chip: der Kern weiss, was er tut
      // Seit 07.12.2026 auch bei eindeutigen Antworten ("9"): Der Kern liest nur noch gegen (Stufe 3)
      return true;
    }).sort((a, b) => (a === l.gefragt ? -1 : b === l.gefragt ? 1 : 0)).slice(0, 2);
    if (!themen.length) return;
    const g = (l.gespraech || []).filter((n) => typeof n.content === "string" && n.content && ["user", "assistant"].includes(n.role));
    const ohneLetzte = g.length && g[g.length - 1].role === "user" && g[g.length - 1].content === roh ? g.slice(0, -1) : g;
    const frage = [...ohneLetzte].reverse().find((n) => n.role === "assistant")?.content || "";
    const davor = ohneLetzte.filter((n) => n.content !== frage).slice(-3).map((n) => n.content);
    this.lesung = { roh, frage, gefragt: l.gefragt || null,
      je: Object.fromEntries(themen.map((th) => [th, Modell.nachlesen({ thema: th, frage, antwort: roh, davor, stand: this.standText(th, p) }).catch(() => null)])) };
  },
  async nachlesenAbwarten(a, kern) {
    const x = this.lesung;
    this.lesung = null;
    if (!x || kern.lauf.chipFest) return;
    const uhr = new Promise((f) => setTimeout(() => f(null), this.WARTEN_MS));
    for (const [th, prom] of Object.entries(x.je)) {
      if (Werkzeugkasten.aktionFuer?.(kern, { reisende: "reisende", zeit: "monat" }[th])) continue;   // das Modell hat die Aenderung schon benannt
      const geliefert = this.GRUPPE[th].some((f) => a[f] != null && a[f] !== "" && !(Array.isArray(a[f]) && !a[f].length));
      // Das Modell nannte eine Dauer, der Kern konnte sie nicht deuten: dann zaehlt die zweite Lesung (27.12.2026)
      const gestrichen = th === "dauer" && !!kern.lauf.zugSeit && kern.lauf.dauerGestrichen === kern.lauf.zugSeit;
      const kernHat = this.GRUPPE[th].some((f) => (kern.lauf.selbstGelesen || []).includes(f === "personenGesamt" ? "personen" : f));
      /* Was der Kern aus freiem Text mitlas, ist keine zweite Stimme: Aus "zwei
         Wochen, minus zwei Tage" lasen Kern und Modell beide 14. */
      if (kernHat || (!geliefert && !gestrichen && x.gefragt !== th)) continue;
      /* Steht fuer dieses Thema schon eine Rueckfrage (22.12.2026, Tom: "1,
         5wochen" - Kern 35, Modell 10, gefragt "10 oder 35?", und die zweite
         Lesung trug trotzdem 11 ein: "11 Naechte merke ich mir"), entscheidet
         die Person. Die zweite Lesung setzt dann nichts mehr ein. */
      const lk = kern.lauf.leseKonflikt;
      /* Bei der Dauer ist sie der Schiedsrichter (23.12.2026, Tom): Bestaetigt
         sie einen der beiden Werte, gilt der, und die Frage entfaellt. Sagt sie
         etwas Drittes, fragt der Agent offen. "10 oder 11?" bei halben
         Naechten entscheidet dagegen nur die Person. */
      if (th === "dauer" && lk && lk.zug === kern.lauf.zugSeit && lk.feld === "naechte" && !lk.halb) {
        const z = await Promise.race([prom, uhr]);
        const r = z && typeof z === "object" && z.unklar !== true && a.nachricht_art !== "frage" ? this.dauerZwei(z, x, kern) : null;
        if (!r || r.streit || r.fehlt) continue;
        /* Fehlte der ersten Lesung die Ausgangsdauer, zaehlt die zweite nur,
           wenn sie diese in der Nachricht gefunden hat (24.12.2026). */
        if (lk.fehlt) {
          if (r.naechte && r.ausText) { kern.lauf.zweitGelesen = kern.lauf.zugSeit; a.naechte = r.naechte; kern.lauf.leseKonflikt = null; kern.notieren("nachgelesen_ersatz", { thema: th, werte: { naechte: r.naechte } }); }
          continue;
        }
        kern.lauf.zweitGelesen = kern.lauf.zugSeit;   // sie hat gearbeitet: der Kern fragt nicht noch einmal
        const gilt = r.naechte != null && [lk.kern, lk.modell].map(Number).includes(r.naechte);
        kern.notieren("nachgelesen_schiedsrichter", { thema: th, zur_wahl: [lk.modell, lk.kern], zweite: r, gilt });
        if (gilt) { a.naechte = r.naechte; kern.lauf.leseKonflikt = null; } else if (r.halb) Werkzeugkasten.dauerFragen(kern, r); else lk.offen = true;
        continue;
      }
      if (lk && lk.zug === kern.lauf.zugSeit && (lk.thema === th || this.GRUPPE[th].includes(lk.feld) || (th === "reisende" && lk.feld === "personen"))) {
        kern.notieren("nachgelesen_wartet", { thema: th, feld: lk.feld });
        continue;
      }
      const z = await Promise.race([prom, uhr]);
      if (!z || typeof z !== "object") continue;
      if (th === "dauer" && z.unklar !== true && (z.naechte != null || z.wochen != null || z.dauer_aenderung != null)) kern.lauf.zweitGelesen = kern.lauf.zugSeit;
      this.vergleichen(th, a, z, kern, x, geliefert);
    }
  },
  /* Zweite Lesung fuer ein Ja oder Nein (07.12.2026, Umbau "Modell zuerst").
     Steht eine Ja/Nein-Frage des Kerns offen (Rueckfrage, Anzahl, Filter
     auf der Seite), laeuft gleichzeitig mit der ersten Lesung eine kurze
     zweite: "Stimmt die Person zu?". Sie wird nur gebraucht, wenn das
     Modell im Feld `bestaetigt` nichts sagt (Werkzeugkasten.zusageLesen).
     Ein eigener Knopf des Kerns braucht keine Lesung. */
  zusageStarten(kern, t) {
    this.zusage = null;
    const l = kern.lauf;
    const roh = String(t || "").trim();
    if (typeof Modell === "undefined" || !Modell.nachlesen || !roh || l.chipFest) return;
    if (!(l.rueckfrageOffen || l.anzahlMeinst || l.anzahlFrageOffen || l.anzahlNochOffen || l.seitenAuswahlOffen)) return;
    const chips = [...(l.chips || []), ...Object.keys(l.chipWirkung || {})].map((c) => String(c).trim().toLowerCase());
    if (chips.includes(roh.toLowerCase())) return;
    const g = (l.gespraech || []).filter((n) => typeof n.content === "string" && n.content && ["user", "assistant"].includes(n.role));
    const frage = [...g].reverse().find((n) => n.role === "assistant")?.content || "";
    this.zusage = { roh, prom: Modell.nachlesen({ thema: "zusage", frage, antwort: roh, davor: [], stand: "" }).catch(() => null) };
  },
  async zusageAbwarten() {
    const x = this.zusage;
    this.zusage = null;
    if (!x) return null;
    const z = await Promise.race([x.prom, new Promise((f) => setTimeout(() => f(null), this.WARTEN_MS))]);
    const w = z && typeof z === "object" ? String(z.zusage || "").toLowerCase() : "";
    return ["ja", "nein", "anders", "unklar"].includes(w) ? w : null;
  },
  /* Welche Moeglichkeit meint die Antwort? (08.12.2026, Umbau "Modell
     zuerst", Stufe 4). Fuer Fragen des Kerns mit festen Antworten
     (Anhalten, Budget-Halt, Preisbezug, welches Haus ...). Bis hierhin
     las der Kern solche Antworten allein mit Wortmustern. Jetzt liest das
     Modell zuerst; der Kern liest nur gegen (Werkzeugkasten.wahlEntscheiden).
     optionen: [{ key, label }]. Ergebnis: key, "keine" (das Modell sieht
     keine der Moeglichkeiten) oder null (keine Lesung, z. B. Ausfall). */
  async auswahlLesen(kern, t, optionen, gegenprobe = null) {
    const roh = String(t || "").trim();
    if (typeof Modell === "undefined" || !Modell.nachlesen || !roh || !(optionen || []).length) return null;
    const g = (kern.lauf.gespraech || []).filter((n) => typeof n.content === "string" && n.content && ["user", "assistant"].includes(n.role));
    const frage = [...g].reverse().find((n) => n.role === "assistant")?.content || "";
    /* gegenprobe: was der Kern liest (Nummer, 0 = nichts). Die Schnittstelle
       ignoriert es; die Drehbuch-Szenen spielen damit ein Modell nach, das
       wie der Kern liest - die echte Lesung misst auswahl-satztest.cjs. */
    const gp = gegenprobe ? optionen.findIndex((o) => o.key === gegenprobe) + 1 : 0;
    const prom = Modell.nachlesen({ thema: "auswahl", frage, antwort: roh, davor: [], stand: "", optionen: optionen.map((o) => o.label), gegenprobe: gp }).catch(() => null);
    const z = await Promise.race([prom, new Promise((f) => setTimeout(() => f(null), this.WARTEN_MS))]);
    const n = Number(z && typeof z === "object" ? z.wahl : NaN);
    if (!Number.isInteger(n)) return null;
    return n === 0 ? "keine" : (optionen[n - 1]?.key ?? "keine");
  },
  // Die Dauer der zweiten Lesung: dieselbe Rechnung wie bei der ersten (23.12.2026)
  dauerZwei(z, x, kern) {
    return Werkzeugkasten.dauerAusAngabe(z, { text: x.roh, frage: x.frage || "", stand: Werkzeugkasten.dauerStand(kern) });
  },
  vergleichen(th, a, z, kern, x, geliefert) {
    const l = kern.lauf, p = l.profil || {};
    const frage = /\?\s*$/.test(x.roh) || a.nachricht_art === "frage";
    const ganz = (v, min, max) => (Number.isFinite(v) && v >= min && v <= max ? v : null);
    const raeumen = (felder) => { for (const f of felder) delete a[f]; };
    const einig = (felder) => { l.gleichGelesen = [...(l.gleichGelesen || []), ...felder]; };
    /* Die zweite Lesung liefert nur den Wert (06.12.2026, Code-Pruefung).
       Bis hierhin setzte sie zusaetzlich frage_beantwortet "ja" und meldete
       das Feld als "selbst genannt" - genau die beiden Zeichen, mit denen
       die Pruefungen des Kerns (klarBeantwortet) einen Wert durchlassen.
       So kam am 04.12. Juli aus "gerne im Sommer" in den Stand, an der
       Monatsregel vorbei; dasselbe galt fuer Dauer, Reisende und Budget.
       Jetzt durchlaeuft der Wert dieselben Pruefungen wie jeder andere
       Modellwert; steht er woertlich in der Nachricht und faellt trotzdem
       durch, fragt das Netz nach. */
    const ersatz = (werte) => {
      if (frage) return;                                                              // eine Frage legt nichts fest
      Object.assign(a, werte);
      kern.notieren("nachgelesen_ersatz", { thema: th, werte });
    };
    /* Kinder genannt, Anzahl offen (27.12.2026, Tom: "ich meine frau und meine
       kleinen"). Das Modell las 2 Erwachsene und Kinder, die zweite Lesung fand
       die Anzahl unklar - und der Kern warf ALLES weg und fragte "Wie viele seid
       ihr?" und "Sind Kinder dabei?". Jetzt faellt nur die geratene Kinderzahl
       weg. Dass Kinder mitkommen, bleibt gemerkt, und die Erwachsenen auch, wenn
       beide Lesungen sie gleich sehen. */
    if (th === "reisende" && (Number(a.kinder) > 0 || (l.kinderOffenZug && l.kinderOffenZug === l.zugSeit)) && p.kinder == null && !frage && (z.unklar === true || z.kinder == null)) {
      if (Werkzeugkasten.zahlSteht(Number(a.kinder), x.roh)) { kern.notieren("nachgelesen_unklar_uebergangen", { thema: th, grund: "kinderzahl_steht_da" }); return; }
      const e = ganz(z.erwachsene, 1, 12), bleibt = e != null && e === Number(a.erwachsene);
      l.kinderErwaehnt = true;
      kern.notieren("kinder_ohne_zahl", { erwachsene: bleibt ? e : null });
      raeumen(["kinder", "personenGesamt", "kinderAlter", ...(bleibt ? [] : ["erwachsene"])]);
      if (bleibt) einig(["erwachsene"]);
      return;
    }
    if (z.unklar === true) {
      if (!geliefert || (l.unklarGefragt || {})[th]) return;                          // einmal je Thema, danach gilt die erste Lesung
      /* Kern und Modell haben denselben Wert gelesen (22.12.2026, Tom: "5" auf
         "Wie viele seid ihr insgesamt?" -> "Habe ich dich richtig verstanden:
         5 Personen?"). Die zweite Lesung fragt fest nach Erwachsenen UND
         Kindern; nach "ich und meine Jungs" ist die Aufteilung offen, also
         "unklar" - die Gesamtzahl war es nicht. Lesen zwei Leser dasselbe,
         gilt der Wert; die Aufteilung fragt der Fahrplan ohnehin. */
      const kl = l.kernLesung;
      const mw = (f) => {
        if (f !== "personen") return a[f];
        return a.personenGesamt != null ? a.personenGesamt : a.erwachsene != null ? Number(a.erwachsene) + Number(a.kinder || 0) : null;
      };
      const zweiGleich = (kl && kl.zug === l.zugSeit && kl.thema === th
          && Object.entries(kl.werte || {}).some(([f, w]) => w != null && mw(f) != null && Number(mw(f)) === Number(w)))
        || (l.gleichGelesen || []).some((f) => this.GRUPPE[th].includes(f) || (th === "reisende" && f === "personen"));
      if (zweiGleich) { kern.notieren("nachgelesen_unklar_uebergangen", { thema: th }); return; }
      /* "wir sind 4" (27.12.2026): Die eine Zahl, die dasteht, ist die Gesamtzahl.
         Unklar ist nur die Aufteilung - also nur die offen lassen. */
      if (th === "reisende" && a.personenGesamt != null && Werkzeugkasten.einzigeZahl(x.roh) === Number(a.personenGesamt)) {
        kern.notieren("nachgelesen_unklar_uebergangen", { thema: th, grund: "gesamtzahl_steht_da" });
        raeumen(["erwachsene", "kinder", "kinderAlter"]);
        return;
      }
      const neu = this.GRUPPE[th].some((f) => a[f] != null && JSON.stringify(a[f]) !== JSON.stringify(p[f === "personenGesamt" ? "personen" : f] ?? null));
      if (!neu || Array.isArray(a.monate)) return;
      (l.unklarGefragt ||= {})[th] = true;
      kern.notieren("nachgelesen_unklar", { thema: th });
      raeumen(th === "reisende" ? ["erwachsene", "kinder", "personenGesamt", "kinderAlter"] : th === "zeit" ? ["monat"] : th === "dauer" ? ["naechte"] : []);
      return;
    }
    if (th === "reisende") {
      const e2 = ganz(z.erwachsene, 1, 12), k2 = z.kinder == null ? 0 : ganz(z.kinder, 0, 12);
      if (e2 == null || k2 == null) return;
      if (!geliefert) { ersatz({ erwachsene: e2, kinder: k2 }); return; }
      const e1 = a.erwachsene ?? null, k1 = a.kinder ?? null, g1 = a.personenGesamt ?? null;
      const gleich = (e1 == null || e1 === e2) && (k1 == null || k1 === k2) && (g1 == null || e1 != null || g1 === e2 + k2);
      kern.notieren("nachgelesen", { thema: th, gleich, erste: { e: e1, k: k1, g: g1 }, zweite: { e: e2, k: k2 } });
      if (gleich) { einig(["erwachsene", "kinder"]); return; }
      raeumen(["erwachsene", "kinder", "personenGesamt", "kinderAlter"]);
      /* Beide Lesungen zur Wahl (06.12.2026). Welche stimmt, kann der Kern
         nicht wissen: In Bens Gespraech ("ich und meine zwei kleinen") lag
         die erste richtig (1 + 2), in der Szene "23 und 25" die zweite
         (2 + 0). Gefragt wurde bis dahin immer mit der zweiten. Jetzt
         stehen beide als Knopf da, und die Person entscheidet. */
      const k1v = k1 ?? (e1 != null && g1 != null ? g1 - e1 : null);
      const ersteDa = e1 != null && k1v != null && k1v >= 0 && !(e1 === e2 && k1v === k2);
      l.reisendeFrage = { e: e2, k: k2, ...(ersteDa ? { e1, k1: k1v } : {}), zug: l.zugSeit };
      return;
    }
    const FELD = { zeit: "monat", dauer: "naechte" }[th];
    if (FELD) {
      const dz = th === "dauer" ? this.dauerZwei(z, x, kern) : null;
      if (dz?.fehlt) {
        // Eine Aenderung ohne Bezug: Die Gesamtzahl der ersten Lesung waere geraten
        if (frage || (geliefert && a.naechte == null)) return;
        kern.notieren("nachgelesen", { thema: th, gleich: false, erste: a.naechte ?? null, zweite: dz });
        if (Werkzeugkasten.dauerFragen(kern, dz)) raeumen([FELD]);
        return;
      }
      if (dz?.halb) {
        // Nur wenn die Nachricht eine Dauer festlegt; "also zehn" in derselben Nachricht zaehlt
        if (frage || (geliefert && a.naechte == null)) return;
        if (a.naechte != null && dz.halb.includes(Number(a.naechte)) && Werkzeugkasten.zahlSteht(Number(a.naechte), x.roh)) { einig([FELD]); return; }
        kern.notieren("nachgelesen", { thema: th, gleich: false, erste: a.naechte ?? null, zweite: dz });
        if (Werkzeugkasten.dauerFragen(kern, dz)) raeumen([FELD]);
        return;
      }
      const v2 = th === "zeit" ? ganz(z.monat, 1, 12) : ganz(dz?.naechte, 1, 42);
      if (v2 == null) return;
      /* Kein Monat aus einer Jahreszeit (04.12.2026, Ben: "gerne im Sommer"
         wurde still zu Juli). Die zweite Lesung darf einen Monat nur
         einsetzen, wenn die Nachricht selbst einen Monat oder ein Datum
         nennt. Eine Jahreszeit klaert der Kern mit seiner Monatsfrage. */
      if (th === "zeit" && !geliefert && (a.jahreszeit
        || !/januar|februar|m(ä|ae)rz|april|mai|juni|juli|august|september|oktober|november|dezember|\b(jan|feb|apr|jun|jul|aug|sep|sept|okt|nov|dez)\b|\d{1,2}\.\s*\d{1,2}\.?|\bmonat\b/i.test(x.roh))) {
        kern.notieren("nachgelesen_kein_monat", { wert: v2 });
        return;
      }
      if (!geliefert) { ersatz({ [FELD]: v2 }); return; }
      if (a[FELD] == null) return;                                                    // das Modell hat es anders gefasst (Zeitraum, mehrere Monate)
      /* Ein Feiertag liegt fest (28.12.2026, Tom: "ueber Ostern" - gerechnet war
         Maerz, die zweite Lesung sagte April, und der Agent fragte nach dem Monat).
         Nennt die Person selbst keinen Monat, gilt der gerechnete, fuer alle Feiertage. */
      const anker = th === "zeit" ? Werkzeugkasten.zeitanker(x.roh) : null;
      if (anker?.sicher && Number(a[FELD]) === anker.monat
        && !/\b(januar|februar|m(ä|ae)rz|april|mai|juni|juli|august|september|oktober|november|dezember)\b/i.test(x.roh)) {
        kern.notieren("nachgelesen", { thema: th, gleich: true, erste: a[FELD], zweite: v2, anker: anker.name });
        einig([FELD]); return;
      }
      const erste = Number(a[FELD]), gleich = erste === v2;
      if (!gleich) l.gleichGelesen = (l.gleichGelesen || []).filter((f) => f !== FELD);
      kern.notieren("nachgelesen", { thema: th, gleich, erste: a[FELD], zweite: v2 });
      if (gleich) { einig([FELD]); return; }
      raeumen([FELD]);
      // Dauer: beide Lesungen zur Wahl statt nur der zweiten (23.12.2026: 11 war richtig, gefragt wurde nach 12)
      if (th === "dauer" && Werkzeugkasten.dauerFragen(kern, { streit: [erste, v2] })) return;
      l.grundlageFrage = { feld: FELD, wert: v2, thema: th, zug: l.zugSeit };
      return;
    }
    if (th === "preis") {
      const v2 = ganz(Number(z.betrag), 10, 50000);
      if (v2 == null) return;
      const feld2 = z.fuer === "gesamt" ? "budgetGesamt" : "maxPreis";
      if (!geliefert) { if (z.fuer !== "person") ersatz({ [feld2]: v2 }); return; }
      const v1 = Number(a.maxPreis ?? a.budgetGesamt);
      if (!Number.isFinite(v1)) return;
      // Was pro Person, pro Nacht oder gesamt gilt, klaert der Kern selbst - verglichen wird der Betrag
      const n = (p.erwachsene || 0) + (p.kinder || 0);
      const gleich = v1 === v2 || (n > 1 && v1 === v2 * n);
      kern.notieren("nachgelesen", { thema: th, gleich, erste: v1, zweite: v2 });
      if (gleich) { if (v1 === v2) einig(["maxPreis", "budgetGesamt"]); return; }
      raeumen(["maxPreis", "budgetGesamt"]);
      l.grundlageFrage = { feld: feld2, wert: v2, thema: th, zug: l.zugSeit };
    }
  },

  // Zeile fuer den Auftrag ans Modell
  fuerModell(l) {
    if (l.neinWert) return `Die Person hat eben verneint: "${l.neinWert.satz}" - dieser Wert ist FALSCH, trag ihn nicht wieder ein. Lies aus ihrer Nachricht, was stattdessen gilt; nennt sie nichts, frag nach.`;
    if (l.gesperrt) return "Die Person hat eben markiert, was falsch verstanden war. Der Kern hat diese Angaben herausgenommen und fragt sie neu. Trag dazu nichts ein.";
    return "";
  },
};
if (typeof module !== "undefined" && module.exports) module.exports = { Absicherung };
