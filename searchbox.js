// Suchmaske mit drei Reitern: Hotels, Ferienwohnungen, Flüge.
// Der Mietwagen-Reiter ist am 02.11.2026 entfallen.
// Jeder Reiter zeigt eigene Felder. Bei Unterkünften lässt sich der Flug
// optional dazubuchen. Der Zustand wandert als URL-Parameter weiter.

const SearchBox = (() => {
  const MAX_ROOMS = 4;
  const MAX_PER_ROOM = 6;
  /* Ohne Zimmer (Unterkunft, Ferienwohnung, Flug) zaehlt die ganze Gruppe
     (28.11.2026): Bei 6 Erwachsenen war "Kinder +" gesperrt, obwohl der
     Katalog Ferienwohnungen fuer 7 und 8 Personen hat. */
  const MAX_OHNE_ZIMMER = 8;
  const grenze = () => (activeType === "hotel" ? MAX_PER_ROOM : MAX_OHNE_ZIMMER);
  /* Ohne Zimmer hoechstens 8 Reisende (die groessten Ferienwohnungen); Hotels
     so viele, wie in die Zimmer passen (29.11.2026, Ben: Hotels hochskalieren). */
  const voll = () => rooms.reduce((n, r) => n + r.adults + r.children, 0) >= (activeType === "hotel" ? MAX_ROOMS * MAX_PER_ROOM : MAX_OHNE_ZIMMER);

  let rooms = [{ adults: 2, children: 0, childAges: [] }];
  let mountEl = null;
  let onSubmit = null;
  let activeType = "hotel";
  let withFlight = false;
  let flightAb = "";
  let flightKlasse = "economy";
  // Zeitraum: feste Daten oder flexibel im Monat (Monat + Naechte)
  let flexibel = false;
  let flexMonat = "";
  let flexNaechte = 7;

  const AIRPORTS = ["Berlin (BER)", "Bremen (BRE)", "Düsseldorf (DUS)", "Frankfurt (FRA)", "Hamburg (HAM)", "Hannover (HAJ)", "Köln (CGN)", "Leipzig (LEJ)", "München (MUC)", "Nürnberg (NUE)", "Stuttgart (STR)"];

  function totals() {
    return {
      adults: rooms.reduce((s, r) => s + r.adults, 0),
      children: rooms.reduce((s, r) => s + r.children, 0),
      rooms: rooms.length,
    };
  }

  function summaryText() {
    const t = totals();
    const parts = [`${t.adults} Erwachsene${t.adults === 1 ? "r" : ""}`];
    if (t.children > 0) parts.push(`${t.children} Kind${t.children === 1 ? "" : "er"}`);
    if (activeType === "hotel") parts.push(`${t.rooms} Zimmer`);
    return parts.join(", ");
  }

  // Ortszeit, nicht UTC - sonst rutscht das Datum abends um einen Tag zurueck
  const isoDate = (d) => Reisedaten.alsIso(d);

  // Der Standardzeitraum kommt aus Reisedaten, damit Suchmaske und
  // Saisonrechnung nicht auseinanderlaufen.
  function defaultDates() {
    const { von, bis } = Reisedaten.standard();
    return { start: von, end: bis };
  }

  /* Vorschlaege unter dem Suchfeld statt Browser-Ausklappliste (06.12.2026).
     Ben: Die dunkle Liste mit allen Unterkuenften sah verbuggt aus und
     lud dazu ein, gleich ein bestimmtes Hotel zu suchen. Jetzt erscheinen
     erst ab zwei Buchstaben passende Ziele, Laender und Orte - keine Haeuser. */
  function zielVorschlaege() {
    const ziele = ZIELE.map((z) => z.name);
    const laender = [...new Set(ZIELE.map((z) => z.land))].sort();
    const orte = [...new Set([...HOTELS, ...APARTMENTS].map((h) => h.region))].sort();
    return [...new Set([...ziele, ...laender, ...orte])];
  }
  function vorschlaegeAnbinden(input) {
    if (!input || input.dataset.vorschlaege) return;
    input.dataset.vorschlaege = "1";
    const feld = input.closest(".field");
    const box = document.createElement("div");
    box.className = "sb-vorschlaege"; box.setAttribute("role", "listbox"); box.hidden = true;
    feld.appendChild(box);
    const alle = zielVorschlaege();
    const glatt = (x) => String(x).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    let aktiv = -1, treffer = [];
    const schliessen = () => { box.hidden = true; aktiv = -1; };
    const zeigen = () => {
      const q = glatt(input.value.trim());
      if (q.length < 2) { schliessen(); return; }
      const vorn = alle.filter((x) => glatt(x).startsWith(q));
      const drin = alle.filter((x) => !glatt(x).startsWith(q) && glatt(x).includes(q));
      treffer = [...vorn, ...drin].slice(0, 6);
      if (!treffer.length || (treffer.length === 1 && glatt(treffer[0]) === q)) { schliessen(); return; }
      box.innerHTML = treffer.map((x, i) => `<div class="sb-vorschlag${i === aktiv ? " aktiv" : ""}" role="option" data-i="${i}">${x}</div>`).join("");
      box.hidden = false;
    };
    const waehlen = (i) => { if (treffer[i]) { input.value = treffer[i]; input.dispatchEvent(new Event("change", { bubbles: true })); } schliessen(); };
    input.addEventListener("input", () => { aktiv = -1; zeigen(); });
    input.addEventListener("keydown", (e) => {
      if (box.hidden) return;
      if (e.key === "ArrowDown") { aktiv = Math.min(treffer.length - 1, aktiv + 1); zeigen(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { aktiv = Math.max(0, aktiv - 1); zeigen(); e.preventDefault(); }
      else if (e.key === "Enter" && aktiv > -1) { waehlen(aktiv); e.preventDefault(); }
      else if (e.key === "Escape") schliessen();
    });
    box.addEventListener("mousedown", (e) => { const el = e.target.closest("[data-i]"); if (el) { e.preventDefault(); waehlen(+el.dataset.i); } });
    input.addEventListener("blur", () => setTimeout(schliessen, 120));
  }

  function fieldsFor(type, initial) {
    const guestField = `
      <div class="field">
        <label for="sbGuests">${type === "flight" ? "Passagiere" : "Reisende" + (type === "hotel" ? " & Zimmer" : "")}</label>
        <button type="button" class="guest-trigger" id="sbGuests">${summaryText()}</button>
        <div class="guest-pop" id="sbGuestPop" hidden>
          <div id="sbRooms"></div>
          ${type === "hotel" ? '<button type="button" class="link-btn" id="sbAddRoom">+ Weiteres Zimmer</button>' : ""}
          <button type="button" class="btn btn-primary btn-block btn-sm" id="sbApply">Übernehmen</button>
        </div>
      </div>`;

    if (type === "car") {
      // Abholstationen aus dem Bestand statt einer festen Mallorca-Liste:
      // die Maske schlug "Flughafen Palma" auch dann vor, wenn daneben
      // Wagen fuer Lappland standen.
      const stationen = typeof CARS !== "undefined"
        ? [...new Set(CARS.map((c) => c.pickup))].sort()
        : ["Flughafen Palma (PMI)"];
      return `
      <div class="field">
        <label for="sbDest">Abholstation oder Reiseziel</label>
        <input class="input" type="text" id="sbDest" list="sbDestList" placeholder="z. B. Flughafen Palma" value="${initial.q || ""}" />
        <datalist id="sbDestList">
          ${stationen.map((s) => `<option value="${s}"></option>`).join("")}
        </datalist>
      </div>
      <div class="field"><label for="sbFrom">Abholung</label><input class="input" type="date" id="sbFrom" value="${initial.from}" /></div>
      <div class="field"><label for="sbTo">Rückgabe</label><input class="input" type="date" id="sbTo" value="${initial.to}" /></div>
      <div class="field">
        <label for="sbAge">Alter der Fahrer:in</label>
        <select class="select" id="sbAge">
          <option value="25+" selected>25 Jahre oder älter</option>
          <option value="21-24">21 bis 24 Jahre</option>
          <option value="18-20">18 bis 20 Jahre</option>
        </select>
      </div>`;
    }

    if (type === "flight") {
      return `
      <div class="field">
        <label for="sbOrigin">Abflughafen</label>
        <select class="select" id="sbOrigin">
          <option value="">Alle Flughäfen</option>
          ${AIRPORTS.map((a) => `<option value="${a}" ${initial.q === a ? "selected" : ""}>${a}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="sbDest2">Ziel</label>
        <select class="select" id="sbDest2">
          <option value="">Alle Ziele</option>
          ${ZIELE.map((z) => `<option value="${z.id}" ${initial.ziel === z.id ? "selected" : ""}>${z.name} (${z.flughafen})</option>`).join("")}
        </select>
      </div>
      <div class="field"><label for="sbFrom">Hinflug</label><input class="input" type="date" id="sbFrom" value="${initial.from}" /></div>
      <div class="field"><label for="sbTo">Rückflug</label><input class="input" type="date" id="sbTo" value="${initial.to}" /></div>
      ${guestField}`;
    }

    // unterkunft + hotel + apartment - dieselbe Maske
    const monate = typeof Reisedaten !== "undefined" && Reisedaten.monateZurWahl ? Reisedaten.monateZurWahl() : [];
    if (!flexMonat && monate.length) flexMonat = monate[0].schluessel;
    const zeitraumFelder = flexibel
      ? `
      <div class="field">
        <label for="sbMonat">Reisemonat</label>
        <select class="select" id="sbMonat">
          ${monate.map((m) => `<option value="${m.schluessel}" ${m.schluessel === flexMonat ? "selected" : ""}>${m.label}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="sbNaechte">Dauer</label>
        <select class="select" id="sbNaechte">
          ${Array.from({ length: 42 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${n === flexNaechte ? "selected" : ""}>${n} Nächte</option>`).join("")}
        </select>
      </div>`
      : `
      <div class="field"><label for="sbFrom">Anreise</label><input class="input" type="date" id="sbFrom" value="${initial.from}" /></div>
      <div class="field"><label for="sbTo">Abreise</label><input class="input" type="date" id="sbTo" value="${initial.to}" /></div>`;
    return `
      <div class="field">
        <label for="sbDest">Reiseziel</label>
        <input class="input" type="text" id="sbDest" placeholder="Wohin soll es gehen?" autocomplete="off" value="${initial.q || ""}" />
      </div>
      ${zeitraumFelder}
      ${guestField}`;
  }

  function template(initial) {
    const tabs = [
      // Vorn der gemeinsame Reiter: Wer sich bei der Art nicht festlegen
      // will, soll nicht zweimal suchen muessen
      { key: "unterkunft", label: "Unterkünfte" },
      { key: "hotel", label: "Hotels" },
      { key: "apartment", label: "Ferienwohnungen" },
      /* Kein Mietwagen-Reiter mehr (02.11.2026).
         ----------------------------------------------------------------
         Vorgabe aus der Besprechung mit Kai: Der Mietwagen faellt aus der
         Erhebung. Die Frage des Agenten davor ist abgeschaltet
         (STELLSCHRAUBEN.mietwagenFrage), und ohne diesen Reiter gibt es
         auch keinen zweiten Weg hinein. Der Bestand bleibt im Katalog
         liegen, `results.html?type=car` funktioniert weiter - nur verlinkt
         ihn nichts mehr. */
      /* Kein Flug-Reiter.
         ----------------------------------------------------------------
         Der Nutzer am 02.10.2026: "Zusaetzlich koennen wir diesen
         Fluege-Reiter loeschen." Fluege werden in dieser Studie nur zu
         einer Unterkunft gewaehlt, und zwar in der Uebersicht, in der die
         Partner-Airline gekennzeichnet ist. Ein zweiter Weg zum selben
         Produkt ohne diese Kennzeichnung waere ein Leck in der Messung.
         Die Kachelansicht von dort lebt in der Flugauswahl weiter. */
    ];
    /* Flug dazu bei allen Unterkuenften (21.11.2026).
       Bis dahin nur bei Hotels ("bei Wohnungen passt es selten"). Seit
       Block F2 gibt es den Flug auch zur Ferienwohnung, also auch im
       gemeinsamen Reiter - sonst stuende er im Stand des Agenten und
       auf der Seite nirgends. */
    const showFlightAddon = ["unterkunft", "hotel", "apartment"].includes(activeType);
    const flughaefen = typeof Flug !== "undefined" ? Flug.flughaefen() : [];
    const klassen = typeof Flug !== "undefined" ? Flug.KLASSEN : { economy: { label: "Economy" } };

    return `
<div class="searchbox-tabs">
  ${tabs.map((t) => `<button type="button" class="searchbox-tab ${t.key === activeType ? "active" : ""}" data-type="${t.key}">${t.label}</button>`).join("")}
</div>
${["unterkunft", "hotel", "apartment"].includes(activeType) ? `
<div class="date-mode" role="radiogroup" aria-label="Zeitraum">
  <label><input type="radio" name="sbDateMode" value="fest" ${flexibel ? "" : "checked"} /> Feste Daten</label>
  <label><input type="radio" name="sbDateMode" value="flex" ${flexibel ? "checked" : ""} /> Flexibel im Monat</label>
</div>` : ""}
<form class="searchbox-grid type-${activeType}" id="sbForm">
  ${fieldsFor(activeType, initial)}
  <button type="submit" class="btn btn-accent" style="height:41px">Suchen</button>
</form>
${showFlightAddon ? `
<label class="flight-addon">
  <input type="checkbox" id="sbWithFlight" ${withFlight ? "checked" : ""} />
  <span>Flug dazubuchen</span>
</label>
<div class="flight-bar" id="sbFlightBar" ${withFlight ? "" : "hidden"}>
  ${/* Mehrere Abflughaefen statt einer.
       ----------------------------------------------------------------
       Wunsch des Nutzers am 30.09.2026. Ein Auswahlmenue laesst nur
       einen zu; wer im Norden wohnt, schaut aber auf Hamburg und
       Hannover zugleich. Aufbau wie beim Reisenden-Feld: ein Knopf mit
       der Zusammenfassung, dahinter die Haken. */ ""}
  <div class="field">
    <label for="sbFlightFrom">Abflughafen</label>
    <button type="button" class="guest-trigger" id="sbFlightFrom">${Flug.abText(flightAb, "Flughafen wählen")}</button>
    <div class="guest-pop flughafen-pop" id="sbFlightPop" hidden>
      <div class="flughafen-liste">
        ${flughaefen.map((h) => `<label class="check-row"><input type="checkbox" class="js-sb-ab" value="${h.code}" ${Flug.abListe(flightAb).includes(h.code) ? "checked" : ""}/><span>${h.name} (${h.code})</span></label>`).join("")}
      </div>
      <p class="flughafen-hinweis">Ohne Haken rechnet Voyara mit dem günstigsten Flughafen.</p>
      <button type="button" class="btn btn-primary btn-block btn-sm" id="sbFlightApply">Übernehmen</button>
    </div>
  </div>
  <div class="field">
    <label for="sbFlightClass">Klasse</label>
    <select class="select" id="sbFlightClass">
      ${flightKlasse ? "" : `<option value="" selected disabled>Klasse wählen</option>`}
      ${Object.entries(klassen).map(([k, v]) => `<option value="${k}" ${flightKlasse === k ? "selected" : ""}>${v.label}</option>`).join("")}
    </select>
  </div>
  <div class="flight-bar-note">Hin- und Rückflug für alle Reisenden, Preis steht bei jedem Hotel dabei.</div>
</div>` : ""}`;
  }

  function renderRooms() {
    const list = mountEl.querySelector("#sbRooms");
    if (!list) return;
    const singleRoom = activeType !== "hotel";

    list.innerHTML = rooms
      .map((room, i) => {
        const people = room.adults + room.children;
        const ages = room.childAges
          .map((age, ci) => `
        <div class="child-age-row">
          <span>Alter Kind ${ci + 1}</span>
          <select data-room="${i}" data-child="${ci}" class="js-age">
            ${Array.from({ length: 18 }, (_, a) => `<option value="${a}" ${age === a ? "selected" : ""}>${a} J.</option>`).join("")}
          </select>
        </div>`).join("");

        return `
      <div class="room-block">
        ${singleRoom ? "" : `<div class="room-block-head">
          <strong>Zimmer ${i + 1}</strong>
          ${rooms.length > 1 ? `<button type="button" class="link-btn js-rm" data-room="${i}">entfernen</button>` : ""}
        </div>`}
        <div class="stepper-row">
          <span>Erwachsene</span>
          <div class="stepper">
            <button type="button" class="stepper-btn js-step" data-act="a-" data-room="${i}" ${room.adults <= 1 ? "disabled" : ""}>−</button>
            <span class="stepper-value">${room.adults}</span>
            <button type="button" class="stepper-btn js-step" data-act="a+" data-room="${i}" ${people >= grenze() || voll() ? "disabled" : ""}>+</button>
          </div>
        </div>
        <div class="stepper-row">
          <span>Kinder</span>
          <div class="stepper">
            <button type="button" class="stepper-btn js-step" data-act="c-" data-room="${i}" ${room.children <= 0 ? "disabled" : ""}>−</button>
            <span class="stepper-value">${room.children}</span>
            <button type="button" class="stepper-btn js-step" data-act="c+" data-room="${i}" ${people >= grenze() || voll() ? "disabled" : ""}>+</button>
          </div>
        </div>
        ${ages}
      </div>`;
      })
      .join("");

    const addBtn = mountEl.querySelector("#sbAddRoom");
    if (addBtn) addBtn.style.display = rooms.length >= MAX_ROOMS || voll() ? "none" : "block";

    list.querySelectorAll(".js-step").forEach((btn) =>
      btn.addEventListener("click", () => {
        const r = rooms[+btn.dataset.room];
        const act = btn.dataset.act;
        if (act === "a+") r.adults++;
        if (act === "a-" && r.adults > 1) r.adults--;
        if (act === "c+") { r.children++; r.childAges.push(6); }
        if (act === "c-" && r.children > 0) { r.children--; r.childAges.pop(); }
        renderRooms();
      })
    );
    list.querySelectorAll(".js-age").forEach((sel) =>
      sel.addEventListener("change", () => { rooms[+sel.dataset.room].childAges[+sel.dataset.child] = +sel.value; })
    );
    list.querySelectorAll(".js-rm").forEach((btn) =>
      btn.addEventListener("click", () => { rooms.splice(+btn.dataset.room, 1); renderRooms(); })
    );
  }

  function currentQuery() {
    const t = totals();
    const get = (id) => mountEl.querySelector(id)?.value || "";
    const q = activeType === "flight" ? get("#sbOrigin") : get("#sbDest");
    const unterkunft = ["unterkunft", "hotel", "apartment"].includes(activeType);
    const query = {
      type: activeType,
      q: q.trim(),
      adults: t.adults,
      children: t.children,
    };
    if (unterkunft && flexibel) {
      query.flex = "1";
      query.monat = get("#sbMonat") || flexMonat;
      query.nights = get("#sbNaechte") || String(flexNaechte);
    } else {
      query.from = get("#sbFrom");
      query.to = get("#sbTo");
    }
    if (t.children) query.ages = rooms.flatMap((r) => r.childAges).slice(0, t.children).join(",");
    if (activeType === "hotel") query.rooms = t.rooms;
    if (activeType === "flight") {
      const ziel = mountEl.querySelector("#sbDest2")?.value;
      if (ziel) query.ziel = ziel;
    }
    if (activeType === "car") query.age = get("#sbAge");
    if (unterkunft) {
      query.flight = withFlight ? "1" : "0";
      if (withFlight) { query.ab = flightAb; query.klasse = flightKlasse; }
    }
    return query;
  }

  function wire(initial) {
    // Reiter wechseln
    mountEl.querySelectorAll(".searchbox-tab").forEach((tab) =>
      tab.addEventListener("click", () => {
        activeType = tab.dataset.type;
        // Nur Hotels kennen mehrere Zimmer. Ohne dieses Zusammenlegen zaehlte
        // ein Flug die Reisenden aller Zimmer, zeigte aber nur eines an.
        if (activeType !== "hotel" && rooms.length > 1) {
          const t = totals();
          const erwachsene = Math.max(1, Math.min(t.adults, grenze()));
          const kinder = Math.max(0, Math.min(t.children, grenze() - erwachsene));
          rooms = [{ adults: erwachsene, children: kinder, childAges: Array.from({ length: kinder }, () => 6) }];
        }
        render(initial);
      })
    );

    mountEl.querySelectorAll('input[name="sbDateMode"]').forEach((r) =>
      r.addEventListener("change", () => { flexibel = r.value === "flex"; render(initial); })
    );
    mountEl.querySelector("#sbMonat")?.addEventListener("change", (e) => { flexMonat = e.target.value; });
    mountEl.querySelector("#sbNaechte")?.addEventListener("change", (e) => { flexNaechte = +e.target.value; });

    const trigger = mountEl.querySelector("#sbGuests");
    const pop = mountEl.querySelector("#sbGuestPop");
    if (trigger && pop) {
      renderRooms();
      trigger.textContent = summaryText();
      trigger.addEventListener("click", (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; });
      mountEl.querySelector("#sbApply").addEventListener("click", () => { trigger.textContent = summaryText(); pop.hidden = true; });
      const addBtn = mountEl.querySelector("#sbAddRoom");
      if (addBtn) addBtn.addEventListener("click", () => {
        if (rooms.length < MAX_ROOMS && !voll()) { rooms.push({ adults: 1, children: 0, childAges: [] }); renderRooms(); }
      });
      document.addEventListener("click", (e) => {
        // composedPath statt contains: Die Plus- und Minus-Knoepfe werden
        // beim Klick neu gezeichnet, das geklickte Element ist danach
        // nicht mehr im Fenster - und das Fenster klappte bei jedem
        // Klick zu.
        const pfad = typeof e.composedPath === "function" ? e.composedPath() : [];
        const drinnen = pfad.includes(pop) || pop.contains(e.target);
        if (!pop.hidden && !drinnen && e.target !== trigger) {
          trigger.textContent = summaryText();
          pop.hidden = true;
        }
      });
    }

    const from = mountEl.querySelector("#sbFrom");
    const to = mountEl.querySelector("#sbTo");
    if (from && to) {
      from.min = isoDate(new Date());
      to.min = from.value;   // sonst laesst sich vor dem ersten Wechsel ein Rueckreisedatum vor der Anreise waehlen
      from.addEventListener("change", () => {
        to.min = from.value;
        if (to.value <= from.value) {
          const next = new Date(from.value);
          next.setDate(next.getDate() + (activeType === "car" ? 3 : 7));
          to.value = isoDate(next);
        }
      });
    }

    const flightBox = mountEl.querySelector("#sbWithFlight");
    const flightBar = mountEl.querySelector("#sbFlightBar");
    const merken = () => { if (typeof Flug !== "undefined") Flug.set({ mit: withFlight, ab: flightAb, klasse: flightKlasse }); };
    if (flightBox) flightBox.addEventListener("change", () => { withFlight = flightBox.checked; if (flightBar) flightBar.hidden = !withFlight; merken(); });
    const abTrigger = mountEl.querySelector("#sbFlightFrom");
    const abPop = mountEl.querySelector("#sbFlightPop");
    if (abTrigger && abPop) {
      const sammeln = () => [...abPop.querySelectorAll(".js-sb-ab:checked")].map((el) => el.value).join(",");
      const zeigen = () => { abTrigger.textContent = Flug.abText(flightAb, "Flughafen wählen"); };
      abTrigger.addEventListener("click", (e) => { e.stopPropagation(); abPop.hidden = !abPop.hidden; });
      abPop.addEventListener("change", () => { flightAb = sammeln(); zeigen(); merken(); });
      mountEl.querySelector("#sbFlightApply")?.addEventListener("click", () => { abPop.hidden = true; });
      document.addEventListener("click", (e) => {
        const pfad = e.composedPath ? e.composedPath() : [];
        const drinnen = pfad.includes(abPop) || abPop.contains(e.target);
        if (!abPop.hidden && !drinnen && e.target !== abTrigger) abPop.hidden = true;
      });
    }
    mountEl.querySelector("#sbFlightClass")?.addEventListener("change", (e) => { flightKlasse = e.target.value; merken(); });

    if (activeType !== "car" && activeType !== "flight") vorschlaegeAnbinden(mountEl.querySelector("#sbDest"));
    mountEl.querySelector("#sbForm").addEventListener("submit", (e) => {
      e.preventDefault();
      mountEl.querySelectorAll(".sb-vorschlaege").forEach((b) => { b.hidden = true; });
      const query = currentQuery();
      if (onSubmit) onSubmit(query);
      else window.location.href = `results.html?${new URLSearchParams(query).toString()}`;
    });
  }

  function render(initial) {
    mountEl.innerHTML = template(initial);
    wire(initial);
  }

  function mount(selector, options = {}) {
    mountEl = document.querySelector(selector);
    if (!mountEl) return;
    onSubmit = options.onSubmit || null;

    const params = new URLSearchParams(window.location.search);
    const d = defaultDates();
    activeType = params.get("type") || options.type || "hotel";
    const flug = typeof Flug !== "undefined" ? Flug.get() : { mit: params.get("flight") === "1", ab: "", klasse: "economy" };
    withFlight = flug.mit;
    /* Ohne Flug steht in der Flugleiste nichts vorausgewaehlt (10.12.2026,
       Ben, siebter Lauf): "Es waere besser, wenn standardmaessig nichts
       ausgewaehlt ist und man dann auch wirklich sieht, wie der Agent das
       richtig einstellt." Vorher kamen Flughafen und Klasse aus dem
       gemerkten Flugstand und standen schon da, sobald der Haken kam. */
    flightAb = withFlight ? (flug.ab || "") : "";
    flightKlasse = withFlight ? (flug.klasse || "economy") : "";

    /* Auf der Startseite ohne vorbelegte Daten (21.11.2026).
       ------------------------------------------------------------------
       Ben: "Wenn man normal in der Suche ist, dann sind ja immer schon zwei
       Daten ausgewaehlt, quasi beispielhaft. Wenn man dann zum Beispiel
       Mallorca eingibt, also einen Ort, der nicht in der Hauptsaison ist
       waehrend der Zeit, die dort standardmaessig ausgewaehlt ist, dann ist
       man halt verwirrt, weil man keine Ergebnisse bekommt."
       Ohne Daten zeigt die Liste alle Haeuser ohne Saisongrenze (siehe
       Reisedaten.monat). */
    /* Seit dem 21.11.2026 auch auf der Trefferliste: Ohne gewaehlte Daten
       rechnet sie nicht mehr mit einem Standardzeitraum (Reisedaten.monat),
       ein vorbelegtes Feld wuerde also etwas zeigen, das nicht gilt. */
    const ohneVorbelegung = !params.get("from") && !params.get("to");
    const initial = {
      ziel: params.get("ziel") || "",
      q: params.get("q") || options.q || "",
      from: params.get("from") || (ohneVorbelegung ? "" : d.start),
      to: params.get("to") || (ohneVorbelegung ? "" : d.end),
    };
    const flex = typeof Reisedaten !== "undefined" && Reisedaten.flex ? Reisedaten.flex() : null;
    if (flex) { flexibel = true; flexMonat = flex.schluessel; flexNaechte = flex.naechte; }

    if (params.get("adults")) {
      const a = Math.max(1, +params.get("adults"));
      const c = Math.max(0, +(params.get("children") || 0));
      const r = Math.max(1, +(params.get("rooms") || 1));
      const alter = (params.get("ages") || "").split(",").map((x) => parseInt(x, 10)).filter((x) => !Number.isNaN(x));
      rooms = Array.from({ length: r }, (_, i) => ({
        adults: i === 0 ? Math.max(1, a - (r - 1)) : 1,
        children: i === 0 ? c : 0,
        childAges: i === 0 ? Array.from({ length: c }, (_, k) => alter[k] ?? 6) : [],
      }));
    }

    render(initial);
  }

  return { mount, currentQuery, get type() { return activeType; } };
})();
