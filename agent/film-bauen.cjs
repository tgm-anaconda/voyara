/* Abspielseite aus den Bildern eines Abnahme-Laufs (10.12.2026).
 *   node agent/film-bauen.cjs <bilderordner> <abnahme.json> <ziel.html>
 * Ben: "dass ich dann einmal sehen kann in irgendeiner Visualisierung, wie das
 * final aussieht". Ohne ffmpeg: die Bilder bleiben JPEGs, die Seite spielt sie
 * ab, mit Kapiteln (Nachrichten, Phasen, Bewegungen) und der Abnahmeliste. */
const fs = require("fs"), path = require("path");
const [dir, jsonDatei, ziel] = process.argv.slice(2);
const bilder = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort().map((f) => ({ f, t: +f.split("-")[0] }));
const roh = fs.readFileSync(jsonDatei, "utf8");
const d = JSON.parse(roh.slice(roh.indexOf("{")));
const name = Object.keys(d.film)[0], film = d.film[name], abnahme = d.abnahme[name] || {};
const t0 = bilder[0]?.t || 0;
const WORT = { suche: "Suche", regler_gezogen: "Regler gezogen", flug_in_maske: "Flug in der Maske", stichprobe_start: "Stichprobe startet",
  bewertungen_gelesen: "Bewertungen gelesen", kommentare_durchgescrollt: "Kommentare durchgescrollt", rundgang_start: "Rundgang startet",
  korrektur_gefragt: "Korrektur: fragt nach", vorschlagsansicht: "Vorschläge vorgelegt", sammel_gezeigt: "Abgleich gezeigt",
  scan_von_oben: "Scan beginnt oben", stichprobe_ueber_liste: "Über die Liste zum nächsten Haus", rundgang_ueber_liste: "Über die Liste zum nächsten Haus", pause_oben: "Ganz oben: kurze Pause", bewertungen_unten_gehalten: "Unten bei der letzten Bewertung kurz gehalten", kennzahlen_gelesen: "Alle Kennzahlen unter dem Profil gelesen", stichprobe_im_durchgang: "Stichprobe im Scrollen", wuensche_abgewunken: "Wunschrunde abgeschlossen" };
const kapitel = [
  ...film.nachrichten.filter((n) => n.zeit).map((n) => ({ t: n.zeit, art: n.rolle === "user" ? "du" : "agent", text: (n.rolle === "user" ? "DU: " : "AGENT: ") + n.text })),
  ...film.prot.map((x) => ({ t: x.t, art: x.ereignis === "phase" ? "phase" : "aktion", text: x.ereignis === "phase" ? x.text : `${WORT[x.ereignis] || x.ereignis}${x.regler ? ` (${x.regler}: ${x.von} → ${x.nach})` : ""}${x.aspekt ? ` (${x.aspekt}, ${x.einzelne ?? ""})` : ""}${x.themen ? ` (${x.themen.join(", ")}, ${x.karten} Kommentare)` : ""}${x.gesetzt ? `: ${x.gesetzt.join(", ")}` : ""}${x.bis ? ` (bis ${x.bis}, Stelle ${x.scrollY})` : ""}${x.haltStellen ? ` - Halte bei ${x.haltStellen.map((h) => h + 1).join(", ")}` : ""}${x.art === "klick" ? " (Knopf, dann Zielstelle geklickt)" : ""}` })),
].filter((k) => k.t >= t0).sort((a, b) => a.t - b.t);
const rel = path.relative(path.dirname(ziel), dir);
// Direkt zu den neu umgebauten Stellen (11.12.2026)
const HIGHLIGHTS = (process.env.STELLEN || "").split(";;").filter(Boolean).map((s) => { const [titel, muster] = s.split("=>"); const k = kapitel.find((x) => new RegExp(muster, "i").test(x.text)); return k ? { titel, t: k.t } : null; }).filter(Boolean);
const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Abnahme Agent - Film</title>
<style>body{margin:0;font:14px system-ui;background:#111;color:#eee;display:flex;height:100vh}#l{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center}
img{max-width:100%;max-height:82vh;background:#222}#bar{width:96%;display:flex;gap:10px;align-items:center;margin-top:8px}#bar input[type=range]{flex:1}
#r{width:420px;overflow:auto;background:#1b1b1b;border-left:1px solid #333}h3{margin:12px}.k{padding:4px 12px;cursor:pointer;border-bottom:1px solid #262626}.k:hover{background:#2a2a2a}.k.an{background:#33415c}
.du{color:#8fd3ff}.agent{color:#ddd}.phase{color:#aaa;font-style:italic}.aktion{color:#ffd479}.ok{color:#7ddc7d}.rot{color:#ff7b7b}button{font:inherit}</style></head><body>
<div id="l"><img id="b"><div id="bar"><button id="p">▶</button><select id="s"><option>0.5</option><option selected>1</option><option>2</option><option>4</option></select><input id="z" type="range" min="0" max="${bilder.length - 1}" value="0"><span id="u"></span></div></div>
<div id="r">${process.env.STAND ? `<h3 style="color:#7ddc7d">${process.env.STAND}</h3>` : ""}<h3>Abnahmeliste</h3>${Object.entries(abnahme).map(([k, v]) => `<div class="k ${v.every((x) => x === true) ? "ok" : "rot"}">${v.every((x) => x === true) ? "✓" : "✗"} ${k}${v.filter((x) => x !== true).map((x) => `<br><small>${x}</small>`).join("")}</div>`).join("")}
${HIGHLIGHTS.length ? `<h3>Neu umgebaut - direkt hinspringen</h3>${HIGHLIGHTS.map((h) => `<div class="k aktion" onclick="zeige(B.findIndex(b=>b[1]>=${h.t - t0}));lauf=false;document.getElementById('p').click()">▶ ${h.titel}</div>`).join("")}` : ""}<h3>Kapitel (anklicken zum Springen)</h3><div id="ks"></div></div>
<script>const B=${JSON.stringify(bilder.map((b) => [b.f, b.t - t0]))},K=${JSON.stringify(kapitel.map((k) => [k.t - t0, k.art, k.text]))},D=${JSON.stringify(rel)};
const img=document.getElementById("b"),z=document.getElementById("z"),u=document.getElementById("u");let i=0,lauf=false,tm=null;
const ks=document.getElementById("ks");K.forEach((k,j)=>{const e=document.createElement("div");e.className="k "+k[1];e.textContent=(k[0]/1000).toFixed(1)+" s  "+k[2];e.onclick=()=>{zeige(B.findIndex(b=>b[1]>=k[0]));};ks.appendChild(e)});
function zeige(n){i=Math.max(0,Math.min(B.length-1,n));img.src=D+"/"+B[i][0];z.value=i;const t=B[i][1];u.textContent=(t/1000).toFixed(1)+" s";
let a=-1;K.forEach((k,j)=>{if(k[0]<=t)a=j});[...ks.children].forEach((e,j)=>e.classList.toggle("an",j===a));}
function schritt(){if(!lauf)return;if(i>=B.length-1){lauf=false;p.textContent="▶";return;}const d=(B[i+1][1]-B[i][1])/(+s.value);zeige(i+1);tm=setTimeout(schritt,Math.min(d,1500));}
const p=document.getElementById("p"),s=document.getElementById("s");p.onclick=()=>{lauf=!lauf;p.textContent=lauf?"❚❚":"▶";if(lauf)schritt();else clearTimeout(tm)};
z.oninput=()=>zeige(+z.value);document.onkeydown=(e)=>{if(e.key===" "){e.preventDefault();p.click()}if(e.key==="ArrowRight")zeige(i+5);if(e.key==="ArrowLeft")zeige(i-5)};zeige(0);
</script></body></html>`;
fs.writeFileSync(ziel, html);
console.log(`${bilder.length} Bilder, ${kapitel.length} Kapitel, ${((bilder.at(-1)?.t - t0) / 1000).toFixed(0)} s -> ${ziel}`);
