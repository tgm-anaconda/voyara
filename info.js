// Datenschutz und Impressum (Links in der Fusszeile und im Einstieg).
// Alles andere gibt es seit dem 23.12.2026 nicht mehr (Tom): Die Seiten
// "Hintergrund der Studie", "Studienablauf" usw. verrieten mitten im
// Durchgang, worum es geht. Jeder andere Aufruf fuehrt zur Startseite.

const INFO_PAGES = {
  datenschutz: {
    title: "Datenschutz",
    body: `
      <p>Diese Seite gehört zu einer Studie im Rahmen einer Bachelorarbeit. Die Teilnahme ist freiwillig. Du kannst jederzeit ohne Angabe von Gründen abbrechen.</p>
      <h3>Welche Daten werden gespeichert?</h3>
      <p>Gespeichert werden deine Nachrichten im Chat, welche Seiten, Filter und Häuser du öffnest, was du buchst, wie lange einzelne Schritte dauern, technische Angaben wie die Fenstergröße und deine Antworten im Fragebogen. Diese Angaben stehen unter einer Zufallsnummer, nicht unter deinem Namen.</p>
      <h3>Was wird nicht gespeichert?</h3>
      <p>In den Studiendaten stehen kein Name, keine IP-Adresse und keine Zahlungsdaten. Bitte schreib keine persönlichen Angaben in den Chat.</p>
      <h3>Wer verarbeitet die Daten?</h3>
      <p>Die Antworten des Reise-Assistenten entstehen mit einem Sprachmodell von OpenAI. Dafür werden deine Nachrichten im Chat an OpenAI übertragen. Die Seite läuft bei Vercel, die Studiendaten liegen in einer Google-Tabelle. Beim Aufruf der Seite verarbeiten diese Dienste technisch notwendige Verbindungsdaten.</p>
      <h3>Verlosung</h3>
      <p>Wenn du an der Verlosung teilnimmst, wird deine E-Mail-Adresse gespeichert. Sie steht getrennt von deinen Antworten und wird nach der Ziehung gelöscht.</p>
      <h3>Wie lange werden die Daten gespeichert?</h3>
      <p>Die Daten werden nur für die wissenschaftliche Auswertung verwendet und nach Abschluss der Arbeit gelöscht.</p>
      <h3>Kontakt</h3>
      <p><a href="mailto:tomg.m@icloud.com">tomg.m@icloud.com</a></p>`,
  },
  impressum: {
    title: "Impressum",
    body: `
      <p><strong>Angaben gemäß § 5 TMG</strong></p>
      <p>Voyara ist ein nicht-kommerzieller Studienprototyp im Rahmen einer Bachelorarbeit.<br>
      Verantwortlich für den Inhalt: die studierende Person der zugehörigen Hochschule.</p>
      <h3>Kontakt</h3>
      <p>E-Mail: <a href="mailto:tomg.m@icloud.com">tomg.m@icloud.com</a></p>
      <h3>Haftungshinweis</h3>
      <p>Sämtliche Angebote, Preise, Bewertungen und Unternehmen auf dieser Seite sind frei erfunden. Es besteht keine Verbindung zu real existierenden Reiseanbietern. Über diese Seite können keine Verträge geschlossen werden.</p>`,
  },
};

const infoSchluessel = new URLSearchParams(window.location.search).get("p");
if (!Object.hasOwn(INFO_PAGES, infoSchluessel || "")) window.location.replace("index.html");

document.addEventListener("DOMContentLoaded", () => {
  const page = Object.hasOwn(INFO_PAGES, infoSchluessel || "") ? INFO_PAGES[infoSchluessel] : null;
  if (!page) return;   // unterwegs zur Startseite
  mountChrome(null);

  document.title = `${page.title} - Voyara`;
  document.getElementById("breadcrumb").innerHTML =
    `<a href="index.html">Startseite</a> › <span>${page.title}</span>`;

  document.getElementById("infoNav").innerHTML = `
    <div class="info-nav-group">
      <h4>Rechtliches</h4>
      ${Object.keys(INFO_PAGES).map((k) => `<a href="info.html?p=${k}" class="${k === infoSchluessel ? "active" : ""}">${INFO_PAGES[k].title}</a>`).join("")}
    </div>`;

  document.getElementById("infoContent").innerHTML = `<h1 style="font-size:1.4rem;color:var(--brand-900);margin-bottom:14px">${page.title}</h1>${page.body}`;
});
