/* Toms Lauf mit v607 (30.12.2026), ohne Modell und ohne Kosten.
 *
 *   node agent/lauf607-test.cjs
 *
 * 1 Gebucht wird das offene oder das genannte Haus, nie still ein anderes.
 * 2 Die Anzahlfrage gilt nur mit Knopf, Zahl oder Ja als beantwortet - gegen
 *   viele Nachrichten, die etwas anderes sagen.
 * 3 Karten und Rundgang stehen in derselben gelosten Reihenfolge.
 * 4 Der gewaehlte Flug wird als Satz des Agenten bestaetigt. */
const vm = require("vm");
const { WK, KN, ctx } = require("./satzbank-daten.cjs").laden();
vm.runInContext("var Werkzeuge = new Proxy({ seite: () => 'stay' }, { get: (o, k) => (k in o ? o[k] : () => null) }); var Zeiger = { abbruch: false, warte: async () => {} }; var AgentPanel = new Proxy({}, { get: () => () => {} });", ctx);
const it = (id) => vm.runInContext(`getItemById(${JSON.stringify(id)})`, ctx);
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll = true) => { if (JSON.stringify(ist) === JSON.stringify(soll)) gut++; else { schlecht++; console.log(`FALSCH ${n}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); } };
(async () => {
  // 1 Welches Haus wird gebucht
  const V = ["h179", "h161", "h173"], N = V.map((id) => it(id).name);
  const offen = (du, hier, id, bot = "Hier der Vergleich.") => WK.hausOffen(id, { hausAufSeite: () => hier, lauf: { letzteVorlage: V, kartenReihenfolge: V, gespraech: [{ role: "user", content: du }], verlauf: [{ rolle: "bot", text: bot }] } });
  for (const hier of V) for (const id of V) {
    for (const du of ["buch mir das hotel", "buch das", "ja das nehm ich", "ok buchen bitte", "das hier bitte buchen", "buch es für unsere Familie", "ich möchte das hotel buchen"]) pruefe(`"${du}" auf ${hier}, Modell ${id}`, offen(du, hier, id), hier === id ? null : { nimm: hier });
    pruefe(`Name genannt, ${hier}/${id}`, offen(`buch mir ${it(id).name}`, hier, id), null);
    pruefe(`Platz genannt, ${hier}/${id}`, offen(`buch das ${["erste", "zweite", "dritte"][V.indexOf(id)]}`, hier, id), null);
    pruefe(`Agent hat danach gefragt, ${hier}/${id}`, offen("ja gerne", hier, id, `Soll ich ${it(id).name} für dich buchen?`), null);
    for (const du of ["buch lieber das günstigere", "nimm das andere", "buch deinen favoriten", "nicht das, buch das beste"]) pruefe(`"${du}", ${hier}/${id}`, offen(du, hier, id), hier === id ? null : { frag: hier });
  }
  pruefe("Ohne offene Hausseite gilt das Modell", offen("buch mir das hotel", null, V[0]), null);

  // 2 Anzahlfrage
  const kern = (l = {}) => { const k = Object.create(KN); k.lauf = { profil: { typ: "hotel", vonPerson: {} }, protokoll: [], verlauf: [], gespraech: [], chips: [], vergleichbarMax: 6, ...l }; k.zug = async () => {}; k.sichern = () => {}; k.gesagt = [];
    k.sagen = (s, r = "bot") => { if (r === "bot") k.gesagt.push(s); k.lauf.verlauf.push({ rolle: r, text: s }); }; k.standAnzeigen = () => {}; return k; };
  const frage = (k, n = 3) => !!KN.anzahlVorRundgang.call(k, k.lauf.profil, n);
  const antwort = async (du, zusage) => { const k = kern(); frage(k); await KN.eingabeInnen.call(k, du);
    if (k.lauf.anzahlBestPruefen) { const alt = WK.zusageLesen; WK.zusageLesen = async () => zusage; try { await WK.werkzeuge.stand_merken.call(WK, {}, k); } catch (e) { k.fehler = e.message; } WK.zusageLesen = alt; }
    return k; };
  for (const du of ["meine mutter kommt noch mit", "wir sind doch zu fünft", "ach und bitte mit pool", "habt ihr auch was mit sauna", "lieber im juni", "10 tage statt 7", "hund kommt mit", "ab berlin bitte", "wie ist das wetter da?", "hm", "unter 2000 euro", "danke dir"]) {
    const k = await antwort(du, "anders"); pruefe(`"${du}" ist keine Zusage`, [!!k.lauf.anzahlBestaetigt, frage(k), k.gesagt.at(-1)], [false, true, "Bleibt es bei 3 Hotels?"]);
  }
  for (const du of ["ja", "passt", "ja mach mal", "gerne"]) { const k = await antwort(du, "ja"); pruefe(`"${du}" ist eine Zusage`, [!!k.lauf.anzahlBestaetigt, frage(k)], [true, false]); }
  { const k = await antwort("Ja, such sie raus"); pruefe("Knopf gilt sofort", [!!k.lauf.anzahlBestaetigt, !!k.lauf.anzahlBestPruefen, frage(k)], [true, false, false]); }
  { const k = await antwort("nein", "nein"); frage(k); pruefe("Nein: fragt nach der Zahl", /Wie viele/.test(k.gesagt.at(-1)) || k.gesagt.at(-1)); }
  { const k = await antwort("Lieber mehr vergleichen"); frage(k); pruefe("Mehr: fragt nach der Zahl", /Wie viele/.test(k.gesagt.at(-1)) || k.gesagt.at(-1)); }
  { const k = await antwort("wir sind doch zu fünft", "anders"); frage(k, 2); pruefe("Andere Zahl passt: sagt es", k.gesagt.at(-1), "Jetzt passen 2 Hotels gut zusammen. Soll ich dir die zusammenstellen?"); }

  // 3 Reihenfolge
  const stelle = {}, G = ["a", "b", "c", "d"].map((id) => ({ id }));
  for (let i = 0; i < 300; i++) { const k = kern(), r = KN.anzeigeReihenfolge.call(k, G).slice(), c = KN.anzeigeReihenfolge.call(k, [G[2], G[0], G[3], G[1]]);
    if (r.join() !== c.join()) { pruefe("gleiche Reihenfolge", c, r); break; } stelle[r.indexOf("a")] = (stelle[r.indexOf("a")] || 0) + 1; }
  pruefe("Favorit ausgelost auf die ersten drei", Object.keys(stelle).sort().join() === "0,1,2" && Object.values(stelle).every((x) => x > 60) || stelle);

  // 3b Ab dem vierten Wunsch liegt bei jedem weiteren ein anderes Haus vorn, bei den ersten drei der Favorit
  for (const datei of ["bewertungen.js", "teilnoten.js"]) try { vm.runInContext(require("fs").readFileSync(`${__dirname}/../data/${datei}`, "utf8"), ctx, { filename: datei }); } catch { /* schon geladen */ }
  const TN = vm.runInContext("Teilnoten", ctx), W5 = ["sauberkeit", "wellness", "getraenke", "ruhe", "service"];
  for (const fav of V) for (let n = 1; n <= 5; n++) {
    TN.aktiv = null; TN.angleichen(V, fav, W5.slice(0, n)); const z = TN.laden().ziel, andere = V.filter((x) => x !== fav);
    if (!W5.every((w) => V.every((id) => z[id][w] != null))) { pruefe(`Teilnoten da ${fav}`, false); continue; }
    W5.slice(0, n).forEach((w, i) => { const hoch = Math.max(...andere.map((x) => z[x][w])), d = Math.round((z[fav][w] - hoch) * 10) / 10;
      pruefe(`${n} Wuensche, ${w}, Favorit ${fav}`, i < 3 ? d >= 0.1 : d <= -0.1); });
  }
  TN.aktiv = null;

  /* 3c Jede offene Frage des Agenten und eine Nachricht, die etwas anderes sagt: Es darf nie
     einfach weitergehen. Geprueft mit Lesung "keine" und ganz ohne Lesung (Modell weg). */
  const AB = vm.runInContext("Absicherung", ctx), altLesen = AB.auswahlLesen;
  const FREMD = ["meine mutter kommt noch mit", "wie ist das wetter da?", "ach und bitte mit pool", "wir sind doch zu fünft", "hund kommt mit", "ab berlin bitte", "hm", "lieber im juni", "was kostet das frühstück?", "ich weiß nicht"];
  const HAUS = V[0], FRAGEN = {
    abschlussFrage: ["abschlussAntwort", { abschlussFrage: HAUS }], kasseZusageOffen: ["kasseZusageAntwort", { kasseZusageOffen: HAUS }],
    umstellen: ["buchungAmHaus", { umstellFrage: { id: HAUS, art: "umstellen" } }], neu: ["buchungAmHaus", { umstellFrage: { id: HAUS, art: "neu" } }],
    preisFrage: ["budgetPruefen", { preisFrage: { betrag: 300, art: "bezug" } }] };
  for (const lesung of ["keine", null]) { AB.auswahlLesen = async () => lesung;
    for (const [name, [fn, l]] of Object.entries(FRAGEN)) for (const du of FREMD) {
      const k = kern(JSON.parse(JSON.stringify(l))); k.hausAufSeite = () => HAUS; k.notieren = (art) => (k.arten ||= []).push(art); k.sagenUndMerken = (s) => k.gesagt.push(s); k.gespraechPush = () => {}; k.gebucht = 0; k.amHausBuchen = () => { k.gebucht++; };
      try { await KN[fn].call(k, du, {}); } catch (e) { k.fehler = e.message; }
      pruefe(`${name} + "${du}" (${lesung})`, [k.fehler || null, k.lauf.fortsetzenMit || null, k.gebucht, !!k.lauf.kasseZugesagt, !!k.lauf.neuSuchen, k.lauf.preisDirekt || null], [null, null, 0, false, false, null]);
    } }
  AB.auswahlLesen = altLesen;
  if (AB.nachrichtLesen) for (const du of FREMD) { const k = kern({ jaNeinOffen: { werte: { flugStopps: "direkt" }, satz: "Nur direkt?", thema: "flug" } }); k.notieren = () => {}; AB.nachrichtLesen(k, du); pruefe(`Ja/Nein + "${du}"`, k.lauf.profil.flugStopps ?? null, null); }

  // 3d Nie "undefined" in einem Satzbaustein, auch bei leeren Angaben
  let bausteine = 0; const leer = [{}, { vonPerson: {} }, { erwachsene: 2, kinder: 0, vonPerson: {} }];
  const geh = (o, pfad, tief) => { for (const [k, v] of Object.entries(o || {})) { if (k === "wort" && typeof v === "function") { for (const p of leer) { let s = ""; try { s = v(p); } catch { s = ""; } bausteine++; if (/undefined|NaN|\bnull\b/.test(String(s || ""))) pruefe(`Baustein ${pfad}`, s, "ohne Rohwert"); } } else if (v && typeof v === "object" && tief < 3) geh(v, `${pfad}.${k}`, tief + 1); } };
  for (const [k, v] of Object.entries(WK)) if (v && typeof v === "object") geh(v, k, 0);
  pruefe("Bausteine gefunden", bausteine > 20 || bausteine);

  // 4 Flug
  pruefe("Satz guenstigster", WK.flugGenommenSatz({ airline: "Cantabo", depart: "19:20", from: "Hannover" }, "guenstigste"), "Ich habe den günstigsten genommen: Cantabo, 19:20 Uhr ab Hannover.");
  pruefe("Satz genannter", WK.flugGenommenSatz({ airline: "Cantabo", depart: "19:20", from: "Hannover" }), "Ich habe den Flug genommen: Cantabo, 19:20 Uhr ab Hannover.");
  console.log(`${gut} richtig, ${schlecht} falsch`); process.exit(schlecht ? 1 : 0);
})();
