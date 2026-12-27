/* Sind beide Gruppen bis auf das Zusehen gleich? (24.12.2026)
 * Uhr nur doppelt so schnell (26.12.2026): Bei sechsfacher zaehlte jede
 * Ladezeit sechsfach und die Arbeitszeit streute bis 33 s, jetzt bis 5 s.
 *
 *   node agent/arme-lauf.cjs [ab] [anzahl]
 *
 * Dieselbe erfundene Person macht die Studie einmal in der Beobachtung und
 * einmal im Bericht (daten-lauf.cjs). Danach muessen Auswahl, Empfehlung,
 * Suchwege, Nachrichten des Agenten und Arbeitszeit gleich sein. Gelost und
 * deshalb ausgenommen: die Reihenfolge der Haeuser beim Durchgehen und der
 * Vertrauensfragen; ein Haus, das die Testperson nach Kartenplatz waehlt. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const AB = +(process.argv[2] || 21), N = +(process.argv[3] || 6), O = fs.mkdtempSync(path.join(os.tmpdir(), "arme-"));
const lauf = (arm) => new Promise((f) => { const z = path.join(O, arm); fs.mkdirSync(z); let t = "";
  const k = spawn("node", [path.join(__dirname, "daten-lauf.cjs"), String(AB), String(N), "--p", "2"], { env: { ...process.env, ARM: arm, TAKT: 2, ZEIGEN: z } });
  k.stdout.on("data", (b) => { t += b; }); k.on("close", () => f(t)); });
const FELDER = ["filterKombination", "suchlaeufe", "trefferZuletzt", "trefferMinimum", "engstelleFragen", "anzahlVorschlaege", "setGroesse", "setSpanneProzent", "partnerId", "partnerRang", "vorlageGroesse", "nachrichten", "agentFehler", "themenGefragt", "beste"];
const lesen = (arm, n) => { const z = JSON.parse(fs.readFileSync(path.join(O, arm, `zeile-${n}.json`), "utf8"));
  const roh = JSON.parse([z.json, ...Object.keys(z).filter((k) => /^json_\d+$/.test(k)).sort((a, b) => a.slice(5) - b.slice(5)).map((k) => z[k] || "")].join(""));
  const r = roh.durchlaeufe[0], satz = r.protokoll.filter((e) => e.ereignis === "shortlist").pop();
  const bis = r.verlauf.findIndex((x) => /^1 von \d/.test(x.text || ""));
  const ms = r.protokoll.filter((e) => e.ereignis === "zugdauer").map((e) => e.ms), ab = (s) => ms.filter((x) => x >= s).length;
  return { z, alle: ms.length, zuege: [ab(5500), ab(4500)], haeuser: [...(satz?.ids || [])].sort().join(), texte: r.verlauf.slice(0, bis < 0 ? undefined : bis).filter((x) => x.rolle === "bot").map((x) => x.text) }; };
(async () => {
  const t = await Promise.all(["schublade", "fenster"].map(lauf)); let gut = 0;
  for (let n = AB; n < AB + N; n++) {
    const f = [];
    try {
      const a = lesen("schublade", n), b = lesen("fenster", n);
      for (const k of FELDER) if (JSON.stringify(a.z["a1_" + k]) !== JSON.stringify(b.z["a1_" + k])) f.push(`${k}: Beobachtung ${a.z["a1_" + k]}, Bericht ${b.z["a1_" + k]}`);
      /* arbeitsZuege zaehlt Zuege ab 5 s. Bei Nr. 22 dauern zwei davon 4,9 bis
         5,0 s und kippen je nach Auslastung (27.12.2026). Verlangt sind gleich
         viele Zuege; auseinander duerfen nur die an der Grenze liegen. */
      if (a.alle !== b.alle || a.zuege[0] > b.zuege[1] || b.zuege[0] > a.zuege[1]) f.push(`Zuege: Beobachtung ${a.alle} (${a.zuege}), Bericht ${b.alle} (${b.zuege})`);
      if (a.haeuser !== b.haeuser) f.push(`Haeuser: ${a.haeuser} / ${b.haeuser}`);
      if (Math.abs(a.z.a1_arbeitsSekunden - b.z.a1_arbeitsSekunden) > 20) f.push(`Arbeitszeit: ${a.z.a1_arbeitsSekunden} s / ${b.z.a1_arbeitsSekunden} s`);
      const i = a.texte.findIndex((x, j) => x !== b.texte[j]); if (i >= 0 || a.texte.length !== b.texte.length) f.push(`Text ${i}: "${a.texte[i]}" / "${b.texte[i]}"`);
    } catch (e) { f.push("nicht vergleichbar: " + e.message.slice(0, 120)); }
    if (!f.length) gut++;
    console.log(`${f.length ? "FALSCH" : "ok    "} Nr. ${n}${f.map((x) => "\n         " + x).join("")}`);
  }
  for (const x of t) for (const l of x.split("\n")) if (/^FALSCH|^ {9}/.test(l)) console.log("  daten-lauf: " + l);
  console.log(`${gut} von ${N} Personen in beiden Gruppen gleich`); fs.rmSync(O, { recursive: true }); process.exit(gut === N ? 0 : 1);
})();
