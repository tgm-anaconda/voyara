/* Unsaubere Modellantworten (28.12.2026, Toms Lauf mit v601)
 *   node agent/livelauf-test.cjs
 * Feiertage, Gradgrenzen, genannte Zahlen, Vergleich, Abflughafen,
 * Bestaetigung der Wuensche, Gaestestimmen, Verpflegungsfilter. Jeweils mit
 * Varianten, nicht nur mit dem gemeldeten Fall. Offline, keine Kosten. */
const vm = require("vm"), fs = require("fs"), path = require("path"), { laden } = require("./satzbank-daten.cjs"), { WK, KN, ctx } = laden();
vm.runInContext(fs.readFileSync(path.join(__dirname, "../data/bewertungen.js"), "utf8"), ctx);
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'index', zustand: () => ({}) }, { get: (o, k) => (k in o ? o[k] : () => null) }); this.D = { HOTELS, ZIELE, Politik, bewertungenSuchen, bewertungenFuer, Auswahl, grad };", ctx);
const { D } = ctx; let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
const kern = (l) => ({ lauf: l, protokoll: [], notieren() {}, standAnzeigen() {} });

// 1 Feiertage: Osterfrage auch nach einer Zwischennachricht, nur einmal, nur im passenden Monat
const so = WK.osterDatum(0), fr = WK.osterDatum(-2), M = so.getMonth() + 1, gleicherMonat = fr.getMonth() === so.getMonth();
if (gleicherMonat) {
  const p = { monat: M, naechte: 10, erwachsene: 2, zielOffen: true };
  for (const letzte of ["zehn Nächte", "wir sind zu zweit", "ja", "an ostern"]) {
    const l = { profil: p, zeitankerDatum: { name: "Ostern" }, gespraech: [{ role: "user", content: letzte }], tagAnlauf: 0 };
    const f = WK.datumRueckfrage(p, l, letzte);
    pruefe(`Osterfrage nach "${letzte}"`, /Karfreitag/.test(f?.satz || "") && /Ostersonntag/.test(f?.satz || ""));
  }
  const l = { profil: p, zeitankerDatum: { name: "Ostern" }, osternGefragt: true, gespraech: [{ role: "user", content: "ok" }] };
  pruefe("Osterfrage nur einmal", /Karfreitag/.test(WK.datumRueckfrage(p, l, "ok")?.satz || ""), false);
  const l2 = { profil: { ...p, monat: 8 }, zeitankerDatum: { name: "Ostern" }, gespraech: [{ role: "user", content: "doch August" }] };
  pruefe("Keine Osterfrage im August", /Karfreitag/.test(WK.datumRueckfrage({ ...p, monat: 8 }, l2, "doch August")?.satz || ""), false);
}

// 2 Gradgrenzen: der erste Satz vergleicht nicht mit einer nie genannten Zahl
const themen = Object.fromEntries((D.Politik.THEMEN || []).map((t) => [t.id, t]));
for (const richtung of ["kalt", "warm"]) for (const monat of [1, 3, 5, 7, 10, 12]) for (const g of [10, 15, 20, 25]) {
  const p = { richtung, monat, mindestGrad: g, erwachsene: 2, typ: "hotel" };
  p.zieleErlaubt = WK.regionenFuerRichtung(themen[richtung], p, { genau: true });
  const s = WK.gradSatz(p); if (!s) continue;
  const n = WK.regionenMitHaeusern(p, p.zieleErlaubt).length;
  pruefe(`${richtung} ${monat} ${g}: kein "statt"`, /statt/.test(s), false);
  pruefe(`${richtung} ${monat} ${g}: Zahl stimmt`, n === 1 ? /eine Region/.test(s) : s.includes(`${n} Regionen`));
  pruefe(`${richtung} ${monat} ${g}: Grenze genannt`, s.startsWith(`${richtung === "warm" ? "Ab" : "Bis"} ${g} Grad`));
  pruefe(`Label ${richtung} ${g}`, WK.richtungWort(p), `${richtung === "warm" ? "ab" : "bis"} ${g} Grad`);
}
{
  const p = { richtung: "kalt", monat: 3, mindestGrad: 20, erwachsene: 2, typ: "hotel" }; p.zieleErlaubt = WK.regionenFuerRichtung(themen.kalt, p, { genau: true });
  const alt = WK.ableiten; let gesagt = ""; WK.ableiten = (k, f, s) => { gesagt = s; };
  for (const [still, soll] of [[true, false], [false, true]]) { gesagt = ""; WK.richtungAnsagen(kern({ profil: p, richtungRegionen: ["lappland", "island"], richtungStill: still }), p); pruefe(`"statt" nur nach genannter Liste (still ${still})`, /statt/.test(gesagt), soll); }
  WK.ableiten = alt;
}
pruefe("Ohne Grad bleibt es beim Wort", WK.richtungWort({ richtung: "kalt" }), null);

// 10 "statt N" nur mit der Zahl, die im Chat stand
const bot = (...t) => ({ verlauf: t.map((text) => ({ rolle: "bot", text })) });
for (const [t, n] of [["Im März gibt es 358 Hotels in 14 Regionen.", 358], ["Mit Pool bleiben 144 Hotels.", 144], ["Es bleiben 1.204 Unterkünfte.", 1204], ["Ich habe dir 4 Hotels zusammengestellt. Es waren 72 Hotels.", 72], ["Wann möchtet ihr reisen?", null]]) pruefe(`gesagte Zahl: ${t}`, WK.zuletztGesagteZahl(bot(t)), n);
{
  const vor = { typ: "hotel", erwachsene: 2, monat: 3, artGenannt: true }, nach = { ...vor, mindestSterne: 4 };
  const ohne = WK.folgenSatz(nach, vor, ["mindestSterne"]);
  const alt = Number((ohne || "").match(/statt (\d+)/)?.[1]);
  if (alt) {
    pruefe("andere Zahl gesagt: die gilt", (WK.folgenSatz(nach, vor, ["mindestSterne"], bot(`Es gibt ${alt + 16} Hotels.`)) || "").includes(`statt ${alt + 16}`));
    pruefe("gleiche Zahl gesagt", (WK.folgenSatz(nach, vor, ["mindestSterne"], bot(`Es gibt ${alt} Hotels.`)) || "").includes(`statt ${alt}`));
    pruefe("nichts gesagt: kein statt", /statt/.test(WK.folgenSatz(nach, vor, ["mindestSterne"], bot("Hallo.")) || "statt"), false);
  } else pruefe("folgenSatz liefert einen Satz", ohne, "Satz");
}

// 10b Vermutete Zahlen und Angebote sind keine gesagte Zahl (29.12.2026, "5 statt 98")
for (const [t, n] of [["Auf Kreta gibt es 10 Ferienwohnungen. Am meisten nimmt die Region weg: ohne diese Vorgabe wären es 98 statt 10. Zum Preis:", 10], ["Es bleiben 10 Ferienwohnungen. Ohne die Region wären es 98 Ferienwohnungen.", 10],
  ["Mit deinen Vorgaben bleiben nur 10 Ferienwohnungen übrig. Andere Regionen dazunehmen: 76 Ferienwohnungen. Was soll ich ändern?", 10], ["Mit Pool bleiben 144 Hotels statt 342.", 144], ["Alles klar, jetzt sind es 5 statt 10.", 5]]) pruefe(`gesagte Zahl: ${t}`, WK.zuletztGesagteZahl(bot(t)), n);

// 13 Region dazunehmen: zum festen Ziel, nicht zu allen Regionen der Richtung (29.12.2026, Kreta + Kyoto)
{
  const lf = (du, ersetzen) => ({ gespraech: [{ role: "user", content: du }], zieleErsetzenGesagt: ersetzen, zugSeit: 1 });
  for (const richtung of ["warm", "kalt"]) for (const monat of [1, 3, 7, 10]) {
    const erlaubt = WK.regionenFuerRichtung(themen[richtung], { richtung, monat }), quer = D.ZIELE.map((z) => z.id).filter((id) => !erlaubt.includes(id)).slice(0, 2);
    if (!quer.length) continue;
    const basis = { richtung, monat, zieleErlaubt: erlaubt, erwachsene: 2 }, [x, y] = erlaubt;
    for (const [n, fest, soll] of [["ein Ziel", { zielId: x }, [x]], ["eigene Auswahl", { zieleAuswahl: [x, y] }, [x, y]], ["nur Richtung", {}, erlaubt], ["Richtung plus Dazugenommenes", { zieleAuswahl: [...erlaubt, "xx"], zieleDazu: ["xx"] }, erlaubt]]) {
      const p = { ...basis, ...fest }, k = kern({ ...lf("nimm das noch dazu", false), profil: p });
      pruefe(`${richtung} ${monat} ${n}: genommen`, WK.zielDazunehmen(k, p, quer, []));
      pruefe(`${richtung} ${monat} ${n}: Regionen`, [...p.zieleAuswahl].sort(), [...new Set([...soll, ...quer])].sort());
      pruefe(`${richtung} ${monat} ${n}: gesagt`, /nehme ich wie gewünscht mit/.test(k.lauf.annahmeOffen?.[0]?.text || ""));
      if (n === "ein Ziel" || n === "eigene Auswahl") pruefe(`${richtung} ${monat} ${n}: keine Gradfrage`, WK.spanneRueckfrage(p, k.lauf), null);
    }
    const w = WK.widerspruchRueckfrage({ ...basis, zielId: x, zielVorgemerkt: quer[0] }, lf("und die andere", undefined));
    if (w) pruefe(`${richtung} ${monat} Knopf trotzdem`, w.wirkung[w.chips[0]].zieleAuswahl, [x, quer[0]]);
  }
}

// 14 Gewaehlte Region ohne Treffer beim Namen nennen (29.12.2026)
for (const [n, p, soll] of [["Kreta und Kyoto", { zieleAuswahl: ["kreta", "kyoto"] }, ["kyoto"]], ["dazugenommen", { zieleAuswahl: ["kreta", "algarve", "kyoto"], zieleDazu: ["kyoto"] }, ["kyoto"]], ["nur Kreta", { zielId: "kreta" }, []], ["nur Richtung", { richtung: "warm", zieleErlaubt: ["kreta", "krabi"] }, []], ["abgelehnt", { zieleAuswahl: ["kreta", "kyoto"], zieleAus: ["kyoto"] }, []]])
  pruefe(`leere Region: ${n}`, WK.leereRegionen([{ ziel: "kreta" }], p), soll);

// 3 Vergleich: alle Eintraege zaehlen zusammen
const H = D.HOTELS.slice(0, 4).map((h) => h.id), [a, b, c, d] = H;
const lauf = (x) => ({ profil: {}, zugSeit: 3, letzteVorlage: H, kartenReihenfolge: H, gespraech: [{ role: "user", content: "x" }], ...x });
const hf = (ids, vergleich = "unterschiede", y = {}) => ({ hausfrage: { zug: 3, ids, vergleich, angaben: [], bewertungen: [], ...y } });
for (const [n, l, args, soll] of [
  ["zwei im Stand", lauf(hf([a, b])), null, [a, b]], ["Stand eins, Werkzeug das andere", lauf(hf([a])), { id: b, vergleich: "unterschiede" }, [a, b]],
  ["Stand nein, Werkzeug ja", lauf(hf([a], "nein")), { id: b, vergleich: "tabelle" }, [a, b]], ["drei", lauf(hf([a, b, c])), { id: a }, [a, b, c]],
  ["Stand zwei, Werkzeug alle vier", lauf(hf([a, b])), { id: c, ids: H, vergleich: "tabelle" }, [a, b]],
  ["nur gesagt: das erste und zweite", lauf({ ...hf([]), gespraech: [{ role: "user", content: "vergleiche das erste und das zweite" }] }), null, [a, b]],
  ["keins genannt: alle", lauf(hf([], "tabelle")), null, H], ["kein Vergleich", lauf(hf([a, b], "nein")), { id: a }, null],
  ["nur Unbekanntes gefragt", lauf(hf([a, b], "unterschiede", { angaben: ["nicht_dabei"] })), null, null], ["alter Zug zaehlt nicht", lauf({ hausfrage: { zug: 2, ids: [a, b], vergleich: "tabelle", angaben: [], bewertungen: [] } }), null, null]]) pruefe(`Vergleich: ${n}`, WK.vergleichsHaeuser(l, args), soll);
void d;
{ const alt = KN.lauf, L = (p, z) => ({ profil: p, zugSeit: 3, zahlVerworfenZug: z, gespraech: [] }), T = "Alles klar, eine erwachsene Person. Wie lange wollt ihr bleiben?", F = "Reist ihr zu zweit?";
  KN.lauf = L({}, 3); pruefe("verworfene Zahl nicht bestaetigt", [KN.ohneVerworfeneZahl(T), KN.ohneVerworfeneZahl(F), KN.ohneVerworfeneZahl("Alles klar, eine erwachsene Person.")], ["Wie lange wollt ihr bleiben?", F, "Alles klar, eine erwachsene Person."]);
  KN.lauf = L({ erwachsene: 1 }, 3); pruefe("Zahl steht: bleibt", KN.ohneVerworfeneZahl(T), T); KN.lauf = L({}, 2); pruefe("anderer Zug: bleibt", KN.ohneVerworfeneZahl(T), T); KN.lauf = L({}, undefined); pruefe("nichts verworfen: bleibt", KN.ohneVerworfeneZahl(T), T); KN.lauf = alt;
  for (const [t, ids] of [["Sardinien im Mai, such mir bitte drei raus", ["sardinien"]], ["such mir auf Sardinien drei raus", ["sardinien"]], ["wir müssen mal raus, nach Kreta", ["kreta"]], ["nimm Mallorca raus", []], ["such weiter und Mallorca raus", []], ["such mir was ohne Mallorca raus", []]]) pruefe(`raus: ${t}`, WK.zielImText(t, L({})).ids, ids);
  for (const [t, ids] of [["Sardinien im Mai, such mir bitte drei raus", []], ["nimm Mallorca raus", ["mallorca"]], ["such weiter und Mallorca raus", ["mallorca"]]]) pruefe(`Ausschluss: ${t}`, JSON.stringify([...(KN.ausschlussLesen(t).ids || KN.ausschlussLesen(t) || [])]), JSON.stringify(ids)); }
{ const L = (t, v = ["h19", "h12", "h22"]) => ({ profil: {}, letzteVorlage: v, gespraech: [{ role: "user", content: t }] });
  for (const [t, s] of [["warum steht das erste ganz oben?", true], ["Wieso ist Refugi de Muntanya an erster Stelle?", true], ["warum ist das ganz vorne?", true], ["nach was sind die sortiert?", true], ["wie kommt die Reihenfolge zustande?", true],
    ["warum ist das dein Favorit?", false], ["warum empfiehlst du mir das links?", false], ["wie weit ist das links vom Strand?", false], ["warum ist das erste so teuer?", false], ["warum steht das nicht in der Liste oben?", false], ["wie ist das Essen im ersten?", false], ["zeig mir das oben", false]]) pruefe(`Folge: ${t}`, WK.folgeGefragt(L(t)), s);
  pruefe("Folge ohne Karten", WK.folgeGefragt(L("warum steht das erste ganz oben?", [])), false);
  const alt = KN.lauf; KN.lauf = L("warum steht das erste ganz oben?"); pruefe("erfundener Grund", [KN.folgeOffen("Weil es gut zu deinen Vorgaben passt."), KN.folgeOffen("Die Reihenfolge ist zufällig.")], [true, false]); KN.lauf = alt;
  for (const [t, kl, n] of [["dann ab Köln, und First Class wäre schön", "business", 1], ["erste Klasse bitte", "business", 1], ["Business bitte", "business", 0], ["keine First Class, lieber Business", "business", 0], ["First Class", undefined, 0]]) { const g = []; WK.ersteKlasseSagen({ lauf: {}, notieren() {}, sagen: (x) => g.push(x) }, { flugKlasse: kl }, t); pruefe(`First Class: ${t}`, g.length, n); } }
{ const g = (i) => ctx.getItemById(i), R = WK.rangfolge(["h19", "h12"], ["flughafen"]), N = g("h19").name, V = g("h12").name, R4 = WK.rangfolge(["h19", "h12", "h22", "h13"], ["flughafen"]);
  pruefe("Rangfolge", [R[0].vorn, R[0].hinten, /36 km.*danach.*47 km/.test(R[0].satz)], [["h12"], ["h19"], true]); pruefe("Rangfolge ohne Zahl", WK.rangfolge(["h19", "h12"], ["pool"]), []);
  for (const [t, n] of [[`${N} ist 47 Kilometer vom Flughafen entfernt, das ist näher als das andere Hotel, das 36 Kilometer entfernt ist.`, 1], [`Am nächsten am Flughafen liegt ${N}.`, 1], [`${V} liegt am weitesten vom Flughafen entfernt.`, 1],
    [`${V} ist mit 36 km am nächsten am Flughafen, ${N} liegt 47 km entfernt.`, 0], [`${N} ist 47 km entfernt, ${V} liegt mit 36 km näher.`, 0], [`${N} liegt nicht am nächsten am Flughafen.`, 0], [`${N} liegt am nächsten am Strand.`, 0], [`${N} liegt weiter entfernt als ${V}.`, 0], [`Das zweite liegt am nächsten.`, 0], [`Soll ich ${N} nehmen, das näher liegt?`, 0], [`${V} liegt näher am Flughafen als ${N}.`, 0], [`Von ${N} und ${V} liegt ${V} näher.`, 0]])
    pruefe(`verdreht? ${t}`, WK.rangFalsch(t, R).length, n);
  pruefe("vier Haeuser richtig", WK.rangFalsch(`Am nächsten am Flughafen liegt ${g(R4[0].vorn[0]).name}.`, R4).length, 0); pruefe("vier Haeuser falsch", WK.rangFalsch(`Am nächsten am Flughafen liegt ${g(R4[0].hinten[0]).name}.`, R4).length, 1); }
for (const [n, t, h, soll] of [["Lage der Haeuser", "welches ist am nächsten am Flughafen?", { vergleich: "unterschiede", angaben: ["flughafen"] }, false], ["Haus zum Flughafen", "wie nah ist das zweite am Flughafen?", { ids: [a], angaben: ["flughafen"] }, false],
  ["Abflughafen", "welcher Flughafen ist am nächsten?", null, true], ["Abflughafen mit Ort", "welcher Flughafen ist am nächsten von Dortmund?", { angaben: ["flughafen"] }, true]]) pruefe(`Naehe: ${n}`, WK.naheFrage({ lauf: { profil: {}, zugSeit: 1 } }, { hausfrage: h }, t), soll);
for (const [n, l, args, soll] of [["zwei Haeuser, Vergleich nein", lauf(hf([a, b], "nein", { angaben: ["flughafen"] })), null, [[a, b], ["flughafen"]]], ["zwei Haeuser ohne Punkt, Vergleich nein", lauf(hf([a, b], "nein")), null, null], ["ein Haus", lauf(hf([a], "nein", { angaben: ["pool"] })), null, null], ["Flughafen", lauf(hf([a, b], "unterschiede", { angaben: ["flughafen"] })), null, [[a, b], ["flughafen"]]], ["Punkt nur im Werkzeug", lauf(hf([a, b])), { id: a, vergleich: "unterschiede", angaben: ["strand"] }, [[a, b], ["strand"]]],
  ["ohne Punkt: Tabelle", lauf(hf([a, b])), null, null], ["Tabelle verlangt", lauf(hf([a, b], "tabelle", { angaben: ["strand"] })), null, null], ["vier Punkte: Tabelle", lauf(hf([a, b], "unterschiede", { angaben: ["strand", "zentrum", "flughafen", "pool"] })), null, null],
  ["Knopf: Tabelle", lauf({ ...hf([a, b], "unterschiede", { angaben: ["strand"] }), vergleichKnopf: H }), null, null]]) { const g = WK.gezielterVergleich(l, args); pruefe(`gezielt: ${n}`, g && [g.ids, g.angaben], soll); }

// 7 Abflughafen: nur ein falscher, unbelegter wird beanstandet
const mitAb = (ab, du = "ok") => { KN.lauf = { profil: { flug: true, flugAb: ab }, gespraech: [{ role: "user", content: du }] }; };
for (const [ab, text, soll, du] of [["Stuttgart", "Der Flug ab Frankfurt ist eingestellt.", 1], ["Stuttgart", "Der Flug ab Stuttgart ist eingestellt.", 0], ["Hamburg", "Ihr fliegt von München.", 1], ["Köln", "Der Flug ab Köln passt.", 0],
  ["Stuttgart", "Ab Frankfurt gibt es auch Flüge.", 0, "und ab Frankfurt?"], ["Stuttgart", "Soll ich ab Frankfurt suchen?", 0]]) { mitAb(ab, du); pruefe(`Flughafen ${ab}: ${text}`, KN.flughafenFalsch(text).length, soll); }
KN.lauf = { profil: { flug: false }, gespraech: [] }; pruefe("ohne Flug nichts", KN.flughafenFalsch("Der Flug ab Frankfurt."), []);

// 9 Bestaetigung nennt alle neuen Wuensche, spaeter nur die neuen
{
  const ids = ["essen", "service", "strandnah", "sauberkeit"].filter((x) => D.Politik.kriterium(x)), L = (x) => D.Politik.kriterium(x).label;
  const l = { profil: { kriterien: ids.slice(0, 3).map((id) => ({ id })) }, zuletztGemerkt: ["wuensche"], zugSeit: 1 };
  const s1 = WK.aufnahmeSatz(kern(l), "") || ""; for (const x of ids.slice(0, 3)) pruefe(`Wunsch ${x} genannt`, s1.toLowerCase().includes(L(x).toLowerCase()));
  l.zugSeit = 2; l.profil.kriterien.push({ id: ids[3] }); const s2 = WK.aufnahmeSatz(kern(l), "") || ""; pruefe("neuer Wunsch genannt", s2.toLowerCase().includes(L(ids[3]).toLowerCase())); pruefe("alter nicht noch einmal", s2.toLowerCase().includes(L(ids[0]).toLowerCase()), false);
}

// 11 Stimmen: lobend/kritisch folgt der Aussage zum Thema
for (const h of D.HOTELS.slice(0, 40)) for (const th of ["Frühstück", "Service", "Sauberkeit"]) {
  const e = D.bewertungenSuchen(h, th); if (!e?.stimmen) continue;
  /* Seit dem 31.12.2026 zaehlt der zitierte Satz, nicht die ganze Bewertung. Bei diesen
     neun Zitaten weicht das von der Bewertung ab, von Hand am Wortlaut geprueft. */
  const AM_SATZ = { "h02 Ines B.": "lobend", "h03 Elena V.": "lobend", "h07 Robert Z.": "kritisch", "h10 Uwe P.": "kritisch", "h11 Beate S.": "lobend", "h16 Dennis O.": "kritisch", "h19 Doris N.": "kritisch", "h20 Norbert Z.": "lobend", "h29 Hendrik P.": "lobend" };
  for (const s of e.stimmen) { const r = D.bewertungenFuer(h, 0, 400).find((x) => x.author === s.autor && x.text === s.ganz), w = e.aspekt ? r?.aspekte?.[e.aspekt] : null; if (w) pruefe(`${h.id} ${th} ${s.autor}`, s.tendenz, AM_SATZ[`${h.id} ${s.autor}`] || (w > 0 ? "lobend" : "kritisch")); }
}

// 12 Verpflegung: wirkt ein bisschen, Fruehstueck ueberall, nie unter 15 je Region
const hotels = D.HOTELS.filter((h) => h.type !== "apartment"), hat = (k) => hotels.filter((h) => h.boards.some((x) => x.key === k));
pruefe("Frühstück überall", hat("fruehstueck").length, hotels.length);
pruefe("Halbpension: 18 weniger", hotels.length - hat("halb").length, 18); pruefe("Vollpension: 36 weniger", hotels.length - hat("voll").length, 36); pruefe("All Inclusive: 36 weniger", hotels.length - hat("ai").length, 36);
for (const z of new Set(hotels.map((h) => h.ziel))) { pruefe(`${z}: genug mit allem`, hat("ai").filter((h) => h.ziel === z).length >= 15); pruefe(`${z}: Filter wirkt`, hat("halb").filter((h) => h.ziel === z).length < hotels.filter((h) => h.ziel === z).length); }

// 1b Feiertage: eine abweichende zweite Lesung wirft den gerechneten Monat nicht um, ein genannter Monat wird weiter geprueft
(async () => {
  const A = vm.runInContext("Absicherung", ctx);
  const lies = async (roh, monat, zweite) => {
    const l = { profil: {}, gespraech: [{ role: "user", content: roh }], protokoll: [], zugSeit: 1, gefragt: "zeit" }, k = { ...kern(l), sichern() {}, sagen() {}, gespraechPush() {} }, args = { monat };
    A.lesung = { roh, gefragt: "zeit", je: { zeit: Promise.resolve({ monat: zweite }) } };
    await A.nachlesenAbwarten(args, k); return [args.monat ?? null, !!l.grundlageFrage];
  };
  for (const du of ["über Ostern", "an Pfingsten bitte", "über Weihnachten", "an Halloween", "über Silvester", "gerne über die Ostertage, 10 Nächte"]) {
    const ank = WK.zeitanker(du); if (!ank?.sicher) continue;
    pruefe(`Feiertag "${du}" bleibt`, await lies(du, ank.monat, (ank.monat % 12) + 1), [ank.monat, false]);
  }
  pruefe("genannter Monat wird weiter geprueft", (await lies("im März", 3, 4))[1], true);
  pruefe("Ostern mit genanntem Monat wird weiter geprueft", (await lies("Ostern, also im April", 3, 4))[1], true);
console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
