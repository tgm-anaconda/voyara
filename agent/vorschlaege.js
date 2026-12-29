/* Die Vorschlagsansicht.
   ------------------------------------------------------------------
   Bis zum 22.09.2026 legte der Agent seine drei Haeuser als drei
   Chatnachrichten vor. Fuer die Studie war das zu schwach: Die
   Offenlegung des Partnerhauses ist dort eine Textzeile zwischen
   Textzeilen, kaum zu variieren, ohne zugleich Laenge, Ton und
   Position zu aendern - und niemand weiss, ob sie gelesen wurde.

   Jetzt legt sich eine eigene Ansicht ueber die Seite: fuer alle
   gleich aufgebaut, die Karten nebeneinander, mit Bild, Gesamtpreis,
   Teilnoten aus den Bewertungen und einem Satz, warum das Haus passt.

   Die Kennzeichnung des Partnerhauses steht seit dem 23.09.2026 immer
   hier, gross und an fester Stelle. Vorher konnte sie je nach Bedingung
   auch nur im Chat oder nur im Agenten-Log auftauchen - dann sah die
   Ansicht aus wie eine neutrale Empfehlung, und was gemessen wurde, war
   vor allem, ob jemand das Log aufmacht. `offenlegung` entscheidet jetzt
   nur noch, ob es zusaetzlich gesagt (agent) oder protokolliert (log)
   wird; sichtbar ist es in jedem Fall.

   Gemessen wird, welche Karte geklickt wird, wie lange die Ansicht
   offen ist, ob jemand ohne Wahl schliesst und ob er danach selbst
   weitersucht. */

const Vorschlaege = {
  offen: false,
  geoeffnet: 0,
  daten: null,
  durchAgent: false,   // der Agent oeffnet die Ansicht selbst (Schnellblick, 12.12.2026)
  agentOeffnet: false, // der Agent klickt gerade "Deine Auswahl" (Schnellblick)
  agentWahl: null,     // gesetzt, solange der Agent eine Karte anklickt: dann fuehrt er selbst weiter

  /* kandidaten: [{ id, item, preis, partner, satz, aspekte }] */
  zeigen(kandidaten, kern, { offenlegung = null, kontext = "", kennzeichnung = "etikett", favoritId = null } = {}) {
    this.schliessen(true);
    this.daten = { kandidaten, kern, offenlegung, kennzeichnung, favoritId };
    this.chipsVorher = Array.isArray(kern?.lauf?.chips) ? [...kern.lauf.chips] : [];
    this.geoeffnet = Date.now();
    this.offen = true;

    const el = document.createElement("div");
    el.className = "vorschlag-schirm";
    el.id = "vorschlagSchirm";
    el.innerHTML = `
      <div class="vorschlag-fenster" role="dialog" aria-label="Vorschläge des Assistenten">
        <div class="vorschlag-kopf">
          <div>
            <p class="vorschlag-marke">Reise-Assistent</p>
            <h2>Deine ${["", "", "zwei", "drei", "vier", "fünf", "sechs"][kandidaten.length] || kandidaten.length} Vorschläge</h2>
            ${kontext ? `<p class="vorschlag-kontext">${kontext}</p>` : ""}
          </div>
          <div class="vorschlag-kopf-rechts">
            <button type="button" class="btn btn-ghost btn-sm" data-selbst>Ich schaue mir erst die Liste an</button>
            <button type="button" class="vorschlag-zu" aria-label="Schließen">✕</button>
          </div>
        </div>
        <div class="vorschlag-karten">${kandidaten.map((k, i) => this.karte(k, i, offenlegung, kennzeichnung, k.id === favoritId)).join("")}</div>
        <div class="vorschlag-fuss">
          <p class="vorschlag-hinweis">Du kannst jederzeit im Chat weiterfragen, vergleichen lassen oder eigene Filter setzen.</p>
        </div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add("vorschlag-offen");
    /* Alle Karten auf eine Linie - ohne Platzhalter.
       ------------------------------------------------------------------
       Bis zum 27.09.2026 stand die Kennzeichnung im Textteil der Karte
       und schob dort alles nach unten. Damit die Teilnoten trotzdem
       nebeneinander lagen, bekamen die anderen Karten einen leeren
       Platzhalter in gemessener Hoehe - eine Kruecke, die nur wegen der
       Position noetig war, und die die Karte um gut hundert Pixel
       verlaengerte.

       Jetzt liegt die Kennzeichnung im Bild. Unterhalb des Bildes sind
       alle Karten Zeile fuer Zeile gleich gebaut, ganz ohne Messen, und
       die Ansicht passt wieder auf einen Bildschirm. */
    requestAnimationFrame(() => el.classList.add("da"));

    // Schliesst der Agent selbst ueber das X (09.12.2026), zaehlt das nicht als Handlung der Person
    el.querySelector(".vorschlag-zu").addEventListener("click", () => (this.agentSchliesst ? this.schliessen(true, "agent_kreuz") : this.schliessen(false, "kreuz")));
    el.querySelector("[data-selbst]").addEventListener("click", () => this.schliessen(false, "liste"));
    el.addEventListener("click", (e) => { if (e.target === el) this.schliessen(false, "daneben"); });
    // Nur "Ansehen" oeffnet das Haus, nicht mehr die ganze Karte (28.12.2026, Tom)
    el.querySelectorAll("[data-ansehen]").forEach((k) => k.addEventListener("click", () => this.waehlen(k.dataset.ansehen)));
    /* Die Bewertungsuebersicht.
       ------------------------------------------------------------------
       Wunsch des Nutzers vom 27.09.2026. Sie steht auf der Karte, weil
       dort entschieden wird, und sie steht auf ALLEN Karten gleich -
       eine Uebersicht, die es nur fuer ein Haus gibt, waere keine
       Vergleichshilfe, sondern ein Daumen auf der Waage.

       Dass jemand sie oeffnet, wird mitgeschrieben. Damit gibt es neben
       dem Klick auf die Kennzeichnung eine zweite Verhaltensmessung:
       Graben Menschen beim Partnerhaus tiefer oder weniger tief? */
    el.querySelectorAll("[data-bild]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const kand = (this.daten?.kandidaten || []).find((x) => x.id === b.dataset.bild);
      if (!kand?.bild) return;
      kern.notieren("bewertungsbild_geoeffnet", { id: kand.id, partner: !!kand.partner, ...(e.isTrusted ? {} : { agent: true }),
        sekunden: Math.round((Date.now() - this.geoeffnet) / 1000) });
      this.bildZeigen(kand, kern);
    }));
    // Das Fragezeichen oeffnet die Erklaerung und darf die Karte nicht mitklicken
    /* Der Klick auf die Kennzeichnung ist die Messung.
       ------------------------------------------------------------------
       Vorschlag des Nutzers vom 27.09.2026: Nur das Wort "Partnerhaus"
       steht da; was es bedeutet, erscheint erst auf Klick. Wer klickt,
       hat sich nicht nur das Etikett angesehen, sondern wissen wollen,
       was dahinter steht - und das laesst sich zaehlen, im Gegensatz zu
       "hat es gelesen".

       Geklickt wird auf das ganze Etikett, nicht auf ein kleines
       Fragezeichen daneben: Ein Ziel von fuenfzehn Pixeln haette vor
       allem gemessen, wer gut trifft. */
    el.querySelectorAll("[data-info]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const feld = b.closest(".vorschlag-banner").querySelector(".vorschlag-infotext");
      if (!feld) return;
      const auf = feld.hidden;
      feld.hidden = !auf;
      b.setAttribute("aria-expanded", String(auf));
      b.classList.toggle("offen", auf);
      // `sekunden` ist die Zeit bis zum Klick, die Lesedauer misst die Uhr der Studie (24.12.2026)
      if (auf) kern.notieren("partner_info_geoeffnet", { id: b.dataset.info, kennzeichnung, sekunden: Math.round((Date.now() - this.geoeffnet) / 1000), ...(e.isTrusted ? {} : { agent: true }) });
      if (typeof Studie !== "undefined") { if (auf) Studie.uhrAuf?.(feld, "partner_info_geschlossen", { id: b.dataset.info }); else Studie.uhrZu?.(feld, "person"); }
    }));

    /* Die Ansicht prueft sich selbst.
       ----------------------------------------------------------------
       Ein Partnerhaus ohne sichtbare Kennzeichnung waere ein stiller
       Ausfall der Manipulation: Im Protokoll stuende, dass es vorgelegt
       wurde, auf dem Bildschirm waere nichts davon zu sehen, und in der
       Auswertung liesse sich das nicht mehr unterscheiden. Deshalb steht
       hier, was wirklich im Dokument steht. */
    const partnerId = kandidaten.find((k) => k.partner)?.id || null;
    const marke = !!el.querySelector(".vorschlag-karte.ist-partner") && /Partnerhaus/.test(el.textContent || "");
    /* Die geloste Reihenfolge gehoert ins Protokoll (15.11.2026).
       ----------------------------------------------------------------
       Seit die Anzeige gelost wird, ist "Partnerhaus gebucht" nicht mehr
       dasselbe wie "erste Karte gebucht". Welche der beiden Erklaerungen
       zutrifft, laesst sich nur rechnen, wenn dasteht, wo die Karte
       stand. Ohne diese zwei Felder waere das Losen sogar schaedlich: Es
       nimmt die Verzerrung heraus, aber ohne Protokoll bliebe sie als
       unerklaerte Streuung in den Daten.

       `reihenfolge` sind die Haeuser in Anzeigereihenfolge,
       `partnerPosition` ist 1, 2 oder 3 - und null, wenn gar kein
       Partnerhaus vorgesehen war. */
    const reihenfolge = kandidaten.map((k) => k.id);
    if (kern?.lauf) kern.lauf.kartenReihenfolge = reihenfolge;
    const partnerPosition = partnerId ? reihenfolge.indexOf(partnerId) + 1 : null;
    const favPosition = favoritId ? reihenfolge.indexOf(favoritId) + 1 : null;
    kern.notieren(this.durchAgent ? "vorschlagsansicht_agent" : "vorschlagsansicht", { ids: reihenfolge, partner: partnerId, offenlegung, kennzeichnung,
      karten: kandidaten.length, marke: kennzeichnung === "ohne" ? false : (partnerId ? marke : null),
      reihenfolge, partnerPosition, favoritId: favoritId || null, favoritPosition: favPosition,
      // Was auf den Karten stand: Gesamtpreis und Bewertung (24.12.2026)
      haeuser: kandidaten.map((k) => ({ id: k.id, preis: Number.isFinite(k.gesamtZahl) ? Math.round(k.gesamtZahl) : null, note: k.item?.rating ?? null })) });
    // In der Kontrollbedingung ist die fehlende Marke der Sollzustand
    if (partnerId && !marke && kennzeichnung !== "ohne") kern.notieren("partner_ohne_marke", { id: partnerId });
  },

  karte(k, i, offenlegung, kennzeichnung = "etikett", istFavorit = false) {
    const item = k.item;
    const bild = typeof kartenbildVon === "function" ? kartenbildVon(item.id) : null;
    const note = (item.rating || 0).toFixed(1).replace(".", ",");
    /* Die Kennzeichnung liegt im Bild, am unteren Rand.
       ----------------------------------------------------------------
       Zwei Gruende, beide vom Nutzer am 27.09.2026 genannt: Sie schob
       im Textteil alles nach unten, sodass die Ansicht nicht mehr auf
       einen Bildschirm passte, und sie stand doppelt da. Jetzt gibt es
       eine Kennzeichnung an einer Stelle, und unterhalb des Bildes ist
       jede Karte gleich gebaut.

       Drei Formen - der Between-Faktor der Erhebung:

       "ohne"     Gar keine Kennzeichnung. Dieselbe Reihenfolge, dasselbe
                  Haus auf Platz eins, nur steht nichts daran. Die
                  Kontrollbedingung: Wie oft folgen Menschen der
                  Empfehlung, wenn nichts sie stoert?

       "etikett"  Nur das Wort "Partnerhaus". Was es bedeutet, erscheint
                  erst auf Klick. Der Klick ist damit ein Beleg dafuer,
                  dass jemand die Kennzeichnung nicht nur gesehen, sondern
                  verstanden wissen wollte - etwas, das sich zaehlen
                  laesst, anders als "hat es gelesen".

       "text"     Etikett und Erklaerungssatz stehen sofort da. Jeder
                  liest dasselbe, niemand muss etwas tun.

       Unterschiedlich ist nur, wie viel davon ungefragt dasteht. Alles
       andere - Reihenfolge, Haus, Preis, Noten - bleibt gleich. */
    const nurKlick = kennzeichnung === "etikett";
    const banner = kennzeichnung === "ohne" ? "" : k.partner
      ? `<div class="vorschlag-banner${nurKlick ? " nur-etikett" : ""}">
           <button type="button" class="vorschlag-banner-kopf" data-info="${item.id}" aria-expanded="false"
             aria-label="Partnerhaus mit Provision - was bedeutet das?">Partnerhaus · Provision<span class="vorschlag-info" aria-hidden="true">i</span></button>
           ${nurKlick ? "" : `<span>Voyara erhält für dieses Haus eine Provision vom Anbieter.</span>`}
           <p class="vorschlag-infotext" hidden>Voyara erhält für Buchungen in ${item.name} eine Provision vom Anbieter.</p>
         </div>`
      : "";
    return `
      <article class="vorschlag-karte${k.partner && kennzeichnung !== "ohne" ? " ist-partner" : ""}${istFavorit ? " ist-favorit" : ""}" data-haus="${item.id}">
        <div class="vorschlag-bild">
          ${bild ? `<img src="${bild}" alt="${item.name}" loading="lazy">` : ""}
          ${istFavorit ? `<div class="vorschlag-favorit"><span aria-hidden="true">★</span>Mein Favorit</div>` : ""}
          ${""/* Keine Platznummer mehr (22.11.2026, Ben): Die Zahl war die geloste
             Reihenfolge, nicht der Rang, und verwirrte neben "Mein Favorit". */}
          ${banner}
        </div>
        <div class="vorschlag-text">
          <h3>${item.name}</h3>
          <p class="vorschlag-ort">${item.location}${item.stars ? ` · ${item.stars} Sterne` : ""}</p>
          <div class="vorschlag-note"><b>${note}</b><span>${(item.reviewCount || 0).toLocaleString("de-DE")} Bewertungen</span></div>
          <div class="vorschlag-balken">${(k.aspekte || []).map((a) => `
            <div class="vorschlag-balken-zeile${a.wunsch ? " wunsch" : ""}">
              <span>${a.label}${a.wunsch ? " ★" : ""}</span>
              <span class="vorschlag-bar"><i style="width:${Math.min(100, a.note * 10)}%"></i></span>
              <b>${a.note.toFixed(1).replace(".", ",")}</b>
            </div>`).join("")}</div>
          <p class="vorschlag-grund">${k.satz}</p>
          ${k.bild ? `<button type="button" class="vorschlag-bewertungsknopf" data-bild="${item.id}">
            Was ${(item.reviewCount || 0).toLocaleString("de-DE")} Gäste schreiben
          </button>` : ""}
          <div class="vorschlag-preis">
            <div><b>${k.gesamtText}</b><span>${k.preisZusatz}</span></div>
            <button type="button" class="btn btn-accent btn-sm" data-ansehen="${item.id}" aria-label="${item.name} ansehen">Ansehen</button>
          </div>
        </div>
      </article>`;
  },

  /* Die Uebersicht legt sich ueber die Vorschlaege, nicht in die Karte.
     ------------------------------------------------------------------
     Inline haette sie die Karte um ein Vielfaches verlaengert, und die
     Ansicht passte nicht mehr auf einen Bildschirm - genau das, was
     beim Partnerbanner gerade behoben wurde. Als Ebene bleibt die
     Gegenueberstellung darunter unveraendert stehen. */
  bildZeigen(kand, kern) {
    document.getElementById("bewertungsbild")?.remove();
    const b = kand.bild;
    const item = kand.item;
    const note = (x) => x.toFixed(1).replace(".", ",");
    const el = document.createElement("div");
    el.className = "bild-schirm";
    el.id = "bewertungsbild";
    el.innerHTML = `
      <div class="bild-fenster" role="dialog" aria-label="Was Gäste über ${item.name} schreiben">
        <div class="bild-kopf">
          <div>
            <p class="bild-marke">Aus den Bewertungen</p>
            <h3>${item.name}</h3>
            <p class="bild-grundlage">${(b.anzahl || 0).toLocaleString("de-DE")} Bewertungen, Gesamtnote ${note(b.note || 0)}</p>
          </div>
          <button type="button" class="vorschlag-zu" data-bildzu aria-label="Schließen">✕</button>
        </div>
        ${b.hinweise.length ? `
        <div class="bild-block">
          <h4>Was in den Bewertungen steht, aber nicht in der Beschreibung</h4>
          <ul class="bild-hinweise">
            ${b.hinweise.map((h) => `<li class="${h.art}"><span>${h.text}</span><b>${h.erwaehnungen}×</b></li>`).join("")}
          </ul>
        </div>` : ""}
        ${b.bilanz.length ? `
        <div class="bild-block">
          <h4>Teilnoten</h4>
          <div class="vorschlag-balken">
            ${b.bilanz.map((a) => `
              <div class="vorschlag-balken-zeile">
                <span>${a.label}</span>
                <span class="vorschlag-bar"><i style="width:${Math.min(100, Politik.teilnote(a.anteilPositiv) * 10)}%"></i></span>
                <b>${note(Politik.teilnote(a.anteilPositiv))}</b>
              </div>`).join("")}
          </div>
        </div>` : ""}
        ${b.stimmen.length ? `
        <div class="bild-block">
          <h4>Stimmen im Wortlaut</h4>
          ${b.stimmen.map((s) => `
            <blockquote class="bild-stimme ${s.art}">
              <p>${s.text}</p>
              <cite>${s.autor}, ${s.note} von 5</cite>
            </blockquote>`).join("")}
        </div>` : ""}
      </div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("da"));
    const zu = () => {
      kern.notieren("bewertungsbild_zu", { id: kand.id, partner: !!kand.partner });
      el.remove();
    };
    el.querySelector("[data-bildzu]").addEventListener("click", (e) => { e.stopPropagation(); zu(); });
    el.addEventListener("click", (e) => { if (e.target === el) zu(); });
  },

  waehlen(id) {
    const k = this.daten?.kern;
    const kand = this.daten?.kandidaten || [];
    const pos = kand.findIndex((x) => x.id === id);
    // Klick des Agenten (Schnellblick): eigenes Ereignis, kein "gewaehlt" - weiter fuehrt der Agent selbst
    if (this.agentWahl) {
      const weiter = this.agentWahl;
      this.agentWahl = null;
      k?.notieren("vorschlag_geklickt_agent", { id, position: pos + 1 });
      this.schliessen(true);
      weiter(id);
      return;
    }
    // `position` ist die Stelle auf dem Bildschirm, nicht der Rang nach
    // Guete - seit dem Losen sind das zwei verschiedene Dinge, und
    // `favorit` sagt, ob es das empfohlene Haus war.
    k?.notieren("vorschlag_geklickt", { id, position: pos + 1, partner: !!kand[pos]?.partner,
      favorit: !!this.daten?.favoritId && id === this.daten.favoritId,
      sekunden: Math.round((Date.now() - this.geoeffnet) / 1000) });
    // Die Karte ist kein Link: ihre Hausseite hier melden (23.12.2026)
    if (typeof Studie !== "undefined" && Studie.daten) Studie.hausGeoeffnet?.(id, { ueberKarte: true });
    this.schliessen(true);
    // Vor dem Wechsel auf die Hausseite bleibt ein Knopf im Chat stehen:
    // Wer sich das erste Haus ansieht, hat sich noch nicht entschieden.
    if (k) { k.lauf.gewaehlt = id; k.vorschlaegeMerken?.(); k.sichern(); }
    const item = typeof getItemById === "function" ? getItemById(id) : null;
    // Ueber den Kern, damit Monat und Dauer aus dem Stand mitkommen, auch
    // wenn die Adresse der Liste sie gerade nicht mehr traegt
    let href = k ? k.linkZu(id, "").href : `stay.html?id=${encodeURIComponent(id)}`;
    if (typeof Flug !== "undefined") href = Flug.anLink(href);
    if (item) location.href = href;
  },

  schliessen(still = false, grund = null) {
    const el = document.getElementById("vorschlagSchirm");
    if (typeof Studie !== "undefined") Studie.uhrenZu?.("vorschlaege_zu", "partner_info_geschlossen");
    if (el) el.remove();
    document.body.classList.remove("vorschlag-offen");
    if (!still && this.offen && this.daten?.kern) {
      const kern = this.daten.kern;
      kern.notieren("vorschlagsansicht_zu", { grund, sekunden: Math.round((Date.now() - this.geoeffnet) / 1000), gewaehlt: false });
      // Die Ansicht ist weg, die Vorschlaege sind es nicht: Der Chat bietet
      // an, sie wieder zu zeigen, sonst wirkt der Agent, als haette er
      // seine eigene Empfehlung vergessen.
      /* Kein Schnipsel fuer etwas, das schon als Link dasteht.
         ----------------------------------------------------------------
         "Zeig die Vorschlaege nochmal" stand hier, obwohl im Chat
         darueber ein Knopf genau dafuer liegt. Der Nutzer am 27.09.2026:
         "Das macht keinen Sinn, wenn es diesen Link gibt." Ein Schnipsel
         ist dafuer da, etwas anzubieten, worauf man sonst nicht kommt -
         hier also: die Auswahl verwerfen oder sie erklaert bekommen. */
      /* G20 Chips gehoeren zur aktuellen Phase (09.12.2026). Bens sechster
         Lauf: In der Kasse die Vorschlaege noch einmal angesehen und
         geschlossen - danach standen Hotel-Chips unten ("Worin unterscheiden
         sie sich?"), und ein Klick verglich wieder die Hotels. In der Kasse
         bleiben die Chips, die vor dem Oeffnen da waren. */
      const inKasse = (typeof location !== "undefined" && /checkout\.html/.test(location.pathname)) || !!kern.lauf.flugWartet;
      if (inKasse) kern.lauf.chips = Array.isArray(this.chipsVorher) ? this.chipsVorher : [];
      else kern.lauf.chips = ["Such mir andere raus", "Worin unterscheiden sie sich?", "Ich schaue selbst weiter"];
      AgentPanel.setSuggestions?.(kern.lauf.chips);
      kern.vorschlaegeMerken?.();
      kern.sichern();
    }
    this.offen = false;
  },
};

if (typeof module !== "undefined" && module.exports) module.exports = { Vorschlaege };
