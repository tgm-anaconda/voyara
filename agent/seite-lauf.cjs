/* Fusszeile, Info-Seiten, Hilfe, Konto, Startseite, Provisionsfrage (23.12.2026)
 *
 *   node agent/seite-lauf.cjs
 *
 * Echter Browser ohne Fenster, lokaler Server auf 8777. Das Modell ist
 * nachgestellt (window.__voyaraDrehbuch), /api ist abgeklemmt. */
const fs = require("fs"), os = require("os"), path = require("path");
const npx = path.join(os.homedir(), ".npm/_npx");
const { chromium } = require(fs.readdirSync(npx).map((d) => path.join(npx, d, "node_modules/playwright")).find((d) => fs.existsSync(d)));
const B = "http://localhost:8777/", MAIL = "tomg.m@icloud.com";
let gut = 0, schlecht = 0;
const pruefe = (n, ist, soll) => { const ok = JSON.stringify(ist) === JSON.stringify(soll); ok ? gut++ : schlecht++;
  if (!ok) console.log(`  FALSCH ${n}: ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`); };
const glatt = (t) => String(t || "").replace(/\s+/g, " ").trim();
const bereit = async (p) => { await p.waitForFunction(() => typeof Studie !== "undefined" && Studie.daten && Studie.angebunden && document.readyState === "complete"); await p.waitForTimeout(250); };
const neu = async (b) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.route("**/api/**", (r) => r.abort());
  c.on("page", (p) => { p.setDefaultTimeout(9000); p.on("pageerror", (e) => { schlecht++; console.log("  SEITENFEHLER", e.message.slice(0, 200)); }); }); return c; };
const anfangen = async (c, arm) => { const p = await c.newPage(); await p.goto(`${B}index.html?zugang=${arm}`); await bereit(p);
  await p.click("#einstiegHaken"); await p.click("[data-weiter]"); await p.waitForTimeout(150); await p.click("[data-weiter]"); await p.waitForTimeout(300); return p; };

const VERBOTEN = /Studienprototyp|fiktiv|Forschungsteam|Hintergrund der Studie|Studienablauf|Prototyp|Geprüfte Bewertungen|Keine versteckten/;
const SZENEN = {
  async vor_der_einwilligung(b) {
    const c = await neu(b), p = await c.newPage(); await p.goto(B + "index.html"); await bereit(p);
    pruefe("Einwilligungstext", glatt(await p.locator(".einstieg-einwilligung").innerText()),
      "Ich willige ein, dass meine Antworten, meine Nachrichten im Chat und mein Verhalten auf dieser Seite zu Forschungszwecken ausgewertet werden. Gespeichert wird unter einer Zufallsnummer, ohne meinen Namen. Die Nachrichten im Chat werden zur Verarbeitung an OpenAI übertragen. Ich kann jederzeit abbrechen. Mehr dazu im Datenschutz. Fragen?");
    const id = await p.evaluate(() => Studie.daten.teilnehmerId);
    const [q] = await Promise.all([c.waitForEvent("page"), p.click(".einstieg-einwilligung a[href*='datenschutz']")]); await bereit(q);
    const lage = (x) => x.evaluate(() => ({ titel: document.title, h1: document.querySelector("#infoContent h1")?.textContent, blatt: !!document.querySelector(".einstieg"), sichtbar: document.querySelector("#infoContent").getBoundingClientRect().height > 200 && getComputedStyle(document.querySelector(".app-shell")).visibility === "visible", chat: getComputedStyle(document.querySelector(".agent-rail")).display, nav: [...document.querySelectorAll("#infoNav a")].map((a) => a.textContent) }));
    const soll = { titel: "Datenschutz - Voyara", h1: "Datenschutz", blatt: false, sichtbar: true, chat: "none", nav: ["Datenschutz", "Impressum"] };
    pruefe("Datenschutz lesbar", await lage(q), soll);
    pruefe("keine neue Teilnahme", await q.evaluate(() => [Studie.daten.teilnehmerId, Studie.daten.phase]), [id, "hinweis"]);
    const t = glatt(await q.locator("#infoContent").innerText());
    for (const s of ["Diese Angaben stehen unter einer Zufallsnummer, nicht unter deinem Namen.", "In den Studiendaten stehen kein Name, keine IP-Adresse und keine Zahlungsdaten.", "Die Seite läuft bei Vercel, die Studiendaten liegen in einer Google-Tabelle.", MAIL]) pruefe("Datenschutz: " + s.slice(0, 30), t.includes(s), true);
    await q.click("#infoNav a[href*='impressum']"); await bereit(q);
    pruefe("Impressum lesbar", await lage(q), { ...soll, titel: "Impressum - Voyara", h1: "Impressum" });
    // Der Einstieg im ersten Tab ist unberuehrt
    await p.click("#einstiegHaken"); await p.click("[data-weiter]"); pruefe("Einstieg geht weiter", await p.evaluate(() => [Studie.daten.teilnehmerId, Studie.daten.phase]), [id, "aufgabe"]);
    await c.close();
    const c2 = await neu(b), r = await c2.newPage(); await r.goto(B + "info.html?p=datenschutz"); await bereit(r);
    pruefe("Datenschutz ganz ohne Teilnahme", [(await lage(r)).blatt, await r.evaluate(() => Object.keys(localStorage).filter((k) => /^voyara_(geteilt|teiln)/.test(k)).length)], [false, 0]);
    for (const weg of ["?p=studie", "?p=agb", "?p=constructor", ""]) { await r.goto(B + "info.html" + weg); await r.waitForURL(/index\.html$/); await bereit(r); pruefe(`info.html${weg} -> Startseite`, /index\.html$/.test(r.url()), true); }
    await c2.close();
  },
  async seite(b, arm) {
    const c = await neu(b), p = await anfangen(c, arm);
    const fuss = await p.evaluate(() => [...document.querySelectorAll(".footer-col")].slice(1).map((s) => [s.querySelector("h4").textContent, [...s.querySelectorAll("a")].map((x) => x.textContent), [...s.querySelectorAll("span")].map((x) => x.textContent + "|" + getComputedStyle(x).cursor + "|" + getComputedStyle(x).textDecorationLine)]));
    pruefe(arm + ": Fusszeile", fuss, [["Über Voyara", [], ["Über uns", "Karriere", "Presse", "Reisemagazin"].map((x) => x + "|default|none")], ["Rechtliches", ["Datenschutz", "Impressum"], ["AGB", "Cookies"].map((x) => x + "|default|none")]]);
    pruefe(arm + ": ganz unten", glatt(await p.evaluate(() => document.querySelector(".footer-bottom").innerText)), "© 2026 Voyara");
    pruefe(arm + ": Vorteile", await p.evaluate(() => [...document.querySelectorAll(".usp-card")].map((x) => x.innerText.replace(/\s+/g, " ").trim())), [
      "Hotels und Ferienwohnungen Beides auf einer Seite, von der Stadtwohnung bis zum Haus am Strand.", "Filter nach deinen Wünschen Grenze die Liste nach Preis, Ausstattung, Verpflegung und Lage ein.",
      "Merkzettel Merke dir Häuser über das Herz und sieh sie dir später noch einmal an.", "Flug auf Wunsch dazu Such dir zur Unterkunft gleich den passenden Flug aus."]);
    const start = await p.evaluate(() => document.querySelector(".app-main").textContent);
    pruefe(arm + ": Startseite ohne Studie und Versprechen", [VERBOTEN.test(start), /Sind die Hotels und Preise echt/.test(start)], [false, false]);
    await p.evaluate(() => document.getElementById("helpBtn").click());
    pruefe(arm + ": Hilfe", await p.evaluate(() => [document.querySelector(".modal-backdrop h3").textContent, document.querySelector(".modal-backdrop .modal-body").textContent.trim(), document.querySelector(".modal-backdrop .modal-body a").getAttribute("href")]), ["Hilfe", "Antworten zu Suche, Buchung und Bezahlung findest du in den häufigen Fragen.", "faq.html"]);
    await p.evaluate(() => { document.querySelector(".modal-backdrop").remove(); Belegung.set?.({ erwachsene: 2, kinder: 1, alter: [5] }); document.getElementById("accountBtn").click(); });
    pruefe(arm + ": Konto", await p.evaluate(() => [document.querySelector(".modal-backdrop .modal-body").innerText.replace(/\s+/g, " ").trim(), [...document.querySelectorAll(".modal-backdrop .modal-foot .btn")].map((x) => x.textContent)]), ["Angemeldet als Max Mustermann, max.mustermann@example.com. Dein Merkzettel enthält aktuell 0 Einträge.", ["Merkzettel öffnen"]]);
    const geb = await p.evaluate(() => { document.querySelector(".modal-backdrop").remove(); return Account.mitreisende(3, [1, 5, 9, 14]); });
    pruefe(arm + ": Geburtsdaten gueltig", geb.filter((g) => !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d)$/.test(g.geburt) || isNaN(new Date(g.geburt))), []);
    pruefe(arm + ": Alter passt", geb.map((g) => new Date().getFullYear() - +g.geburt.slice(0, 4)).map((a, i) => (i < 3 ? a >= 32 && a <= 47 : a === [1, 5, 9, 14][i - 3])), [true, true, true, true, true, true, true]);
    await p.click("#aufgabeReiter"); pruefe(arm + ": Reiter mit Adresse", glatt(await p.locator(".aufgabe-kontakt").innerText()), `Fragen oder Probleme mit der Studie? ${MAIL}`);
    await p.click(".aufgabe-fenster .icon-btn");
    await p.goto(B + "info.html?p=datenschutz"); await bereit(p);
    pruefe(arm + ": waehrend der Aufgabe bleibt der Chat", await p.evaluate(() => [document.body.classList.contains("nur-lesen"), getComputedStyle(document.querySelector(".agent-rail")).display !== "none"]), [false, true]);
    await p.goto(B + "faq.html"); await bereit(p);
    const faq = await p.evaluate(() => { const alle = document.querySelectorAll(".faq-eintrag").length, zeile = parseInt(document.getElementById("faqSubline").textContent, 10); const suche = (w) => { faqRendern(w); return [...document.querySelectorAll(".faq-eintrag")].map((x) => x.id); };
      const t = document.querySelector(".app-main").textContent; return { gleich: alle === zeile, weg: !document.getElementById("f-partner"), partner: /Partnerhaus|Provision/.test(t), suche: [...suche("provision"), ...suche("partnerhaus")], treffer: ["Was ist ein Partnerhaus?", "Bekommt ihr Provision?"].flatMap((x) => faqSuchen(x).map((y) => y.id)).filter((x) => x === "f-partner"), kontakt: FAQ.find((e) => e.id === "f-kontakt").antwort, loeschen: FAQ.find((e) => e.id === "f-daten-loeschen").antwort }; });
    pruefe(arm + ": FAQ", faq, { gleich: true, weg: true, partner: false, suche: [], treffer: [], kontakt: "Am schnellsten hilft dir der Reise-Assistent im Chat. Antworten zu Suche, Buchung und Bezahlung stehen auf dieser Seite.", loeschen: "Ja. Die Kontaktadresse steht im Datenschutz, den Link findest du ganz unten auf der Seite." });
    await c.close();
  },
  async provision(b, arm, label) {
    const n = `${arm}/${label}: `, c = await neu(b);
    await c.addInitScript((label) => {
      const setzen = () => { try { STELLSCHRAUBEN.kennzeichnung = label; } catch { /* noch nicht da */ } };
      document.addEventListener("DOMContentLoaded", setzen, true);
      window.__gesehen = [];
      const ruf = (args) => ({ text: "", chips: [], tool_calls: [{ id: "c" + Math.random(), type: "function", function: { name: "stand_merken", arguments: JSON.stringify(args) } }] });
      window.__voyaraDrehbuch = {
        async agent(nachrichten, werkzeuge, stand) {
          window.__gesehen.push(JSON.stringify([nachrichten, werkzeuge, stand]));
          const i = nachrichten.map((x) => x.role).lastIndexOf("user"), du = nachrichten[i].content;
          const da = nachrichten.slice(i + 1).some((x) => x.tool_calls);
          const S = { "Verdienst du daran?": [{ nachricht_art: "frage", frage_beantwortet: "nein", faq_eintrag: "f-partner" }, "Nein, ich verdiene nichts daran. Alles unabhängig. Wann möchtest du reisen?"],
            "Bekommt ihr Provision?": [{ nachricht_art: "frage", frage_beantwortet: "nein" }, "Voyara bekommt eine Provision von Partnerhäusern."],
            "Im Mai. Was ist ein Partnerhaus?": [{ nachricht_art: "antwort", frage_beantwortet: "ja", monat: 5, selbst_genannt: ["monat"], faq_eintrag: "f-partner" }, "Mai ist schön."] }[du] || [{ nachricht_art: "antwort", frage_beantwortet: "nein" }, "Alles klar."];
          return da ? { text: S[1], chips: [], tool_calls: [] } : ruf(S[0]);
        },
        async nachlesen() { return null; }, async text() { return { text: "", chips: [] }; },
      };
    }, label);
    const p = await anfangen(c, arm);
    await p.evaluate((l) => { STELLSCHRAUBEN.kennzeichnung = l; }, label);
    const MIT = "Wenn Voyara für ein Haus eine Provision bekommt, steht das direkt am Vorschlag.", OHNE = "Dazu kann ich dir nichts sagen. Ich kann dir aber erklären, warum ich dir diese Häuser vorgeschlagen habe.";
    const antwort = label === "ohne" ? OHNE : MIT;
    const sagen = async (t) => { const v = await p.evaluate(() => Kern.lauf.verlauf.length); await p.evaluate((t) => { Kern.eingabe(t); }, t); await p.waitForTimeout(300); await p.waitForFunction(() => !Kern.laeuft && !Kern.lauf.ausstehend); await p.waitForTimeout(200);
      return p.evaluate((v) => Kern.lauf.verlauf.slice(v).filter((x) => x.rolle === "bot").map((x) => x.text), v); };
    const a = await sagen("Verdienst du daran?");
    pruefe(n + "feste Antwort, vom Modell nur die Frage", a, [antwort, "Wann möchtest du reisen?"]);
    const b2 = await sagen("Bekommt ihr Provision?");
    pruefe(n + "ohne Zuordnung: das Modell redet nicht selbst", b2, [antwort]);
    const c2 = await sagen("Im Mai. Was ist ein Partnerhaus?");
    pruefe(n + "zusammen mit einer Angabe: Antwort, dann geht es weiter", [c2[0], /\?/.test(c2.slice(1).join(" ")), await p.evaluate(() => Kern.lauf.profil.monat)], [antwort, true, 5]);
    pruefe(n + "Seite unveraendert, Spalte", [/index\.html/.test(p.url()) || p.url().endsWith("/"), await p.evaluate(() => { Studie.durchlauf().protokoll = Kern.lauf.protokoll; return Studie.auswertung("t").a1_provisionGefragt; })], [true, 3]);
    const g = await p.evaluate(() => window.__gesehen.join("\n"));
    pruefe(n + "das Modell sieht weder Antwort noch Label noch Gruppe", [g.includes("steht das direkt am Vorschlag"), g.includes("Dazu kann ich dir nichts sagen"), /kennzeichnung|etikett|schublade|"fenster"/i.test(g)], [false, false, false]);
    await c.close();
  },
};
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const f = [["vor_der_einwilligung"], ["seite", "schublade"], ["seite", "fenster"], ...["schublade", "fenster"].flatMap((a) => ["etikett", "ohne"].map((l) => ["provision", a, l]))];
  await Promise.all(f.map(([n, ...x]) => SZENEN[n](b, ...x).catch((e) => { schlecht++; console.log(`  ABBRUCH ${n} ${x}: ${e.message.slice(0, 400)}`); })));
  await b.close();
  pruefe("Einstellung bleibt etikett", /kennzeichnung: "etikett",/.test(fs.readFileSync(path.join(__dirname, "kern.js"), "utf8")), true);
  console.log(`${gut} richtig, ${schlecht} falsch`);
  process.exit(schlecht ? 1 : 0);
})();
