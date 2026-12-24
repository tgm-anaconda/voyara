/* Google Apps Script fuer die Datenablage der Voyara-Studie
   (liegt bewusst nicht unter api/ - dort wuerde Vercel versuchen, es
   als Serverfunktion zu bauen)
   ====================================================================
   Einrichtung (einmalig):

     1. Ein leeres Google Sheet anlegen.
     2. Erweiterungen -> Apps Script, diesen Code einfuegen, speichern.
     3. Bereitstellen -> Neue Bereitstellung -> Typ "Web-App":
          Ausfuehren als: ich
          Zugriff: jeder
        Bereitstellen, Zugriff bestaetigen, die Web-App-URL kopieren.
     4. Die URL bei Vercel als Umgebungsvariable SHEETS_URL hinterlegen
        (Projekt -> Settings -> Environment Variables), dann neu deployen.

   Was das Script macht
   -------------------------------------------------------------------
   Zwei Blaetter, die es selbst anlegt:

     Daten       eine Zeile je Person, Spalte "teilnehmerId" als
                 Schluessel. Kommt ein Datensatz mit bekannter Nummer,
                 wird die Zeile UEBERSCHRIEBEN - so bleibt je Person
                 der letzte Stand, nicht drei Versionen.
     Verlosung   Zeitpunkt und Mail. Ohne Nummer, absichtlich.

   Neue Spalten legt es selbst an, wenn ein Datensatz Kennzahlen
   mitbringt, die es noch nicht kennt. Die Reihenfolge der Spalten ist
   die Reihenfolge ihres ersten Auftretens.

   Gleichzeitige Zugriffe
   -------------------------------------------------------------------
   Jeder Schreibzugriff holt sich zuerst die Script-Sperre. Zwei
   Personen, die in derselben Sekunde abschliessen, werden nacheinander
   geschrieben statt uebereinander. Das ist die Vorkehrung, die bei
   VERDEA fehlte. Ohne Sperre kann appendRow bei gleichzeitigen
   Aufrufen Zeilen verlieren oder vermischen.

   Haertung (24.12.2026)
   -------------------------------------------------------------------
   - Reichen Spalten oder Zeilen nicht, wird das Blatt vergroessert.
   - Texte werden als Text abgelegt: "=1+1" wird keine Formel, "12.5"
     kein Datum.
   - Kommt ein aelterer Stand nach einem neueren an, bleibt der neuere.
   - Die Verlosung bekommt nur den Tag und wird nach Mail sortiert:
     Uhrzeit oder Reihenfolge haetten Mail und Studienzeile verbunden.
   ================================================================== */

function doPost(e) {
  var lock = LockService.getScriptLock();
  var hatSperre = lock.tryLock(20000);        // bis zu 20 s warten
  if (!hatSperre) return antwort({ ok: false, fehler: "Sperre nicht bekommen." });

  try {
    var daten = JSON.parse(e.postData.contents);
    if (daten.art === "verlosung") return antwort(verlosungEintragen(daten));
    if (daten.art === "daten") return antwort(datenSchreiben(daten));
    return antwort({ ok: false, fehler: "Unbekannte Art." });
  } catch (fehler) {
    return antwort({ ok: false, fehler: String(fehler) });
  } finally {
    lock.releaseLock();
  }
}

// Damit die Web-App auch im Browser eine Antwort zeigt, statt einer
// Fehlerseite - hilfreich beim Einrichten
function doGet() {
  return antwort({ ok: true, hinweis: "Voyara-Datenablage laeuft. Daten kommen per POST." });
}

function antwort(objekt) {
  return ContentService.createTextOutput(JSON.stringify(objekt))
    .setMimeType(ContentService.MimeType.JSON);
}

function blatt(name, kopf) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(kopf);
    sh.setFrozenRows(1);
  }
  return sh;
}

function verlosungEintragen(daten) {
  var sh = blatt("Verlosung", ["tag", "mail"]);
  sh.appendRow([alsText(new Date().toISOString().slice(0, 10)), alsText(daten.mail)]);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, 2).sort(2);
  return { ok: true };
}

// Mit Hochkomma nimmt Sheets den Text woertlich; es ist nicht Teil des Werts
function alsText(v) {
  return typeof v === "string" && v !== "" ? "'" + v : v;
}

// Das Blatt gross genug machen, bevor darueber hinaus geschrieben wird
function platzSchaffen(sh, zeilen, spalten) {
  if (sh.getMaxColumns() < spalten) sh.insertColumnsAfter(sh.getMaxColumns(), spalten - sh.getMaxColumns());
  if (sh.getMaxRows() < zeilen) sh.insertRowsAfter(sh.getMaxRows(), zeilen - sh.getMaxRows() + 50);
}

function datenSchreiben(daten) {
  var sh = blatt("Daten", ["teilnehmerId", "aktualisiert", "punkt"]);
  var spalten = daten.spalten || {};
  spalten.json = daten.json || "";

  // Kopfzeile lesen, fehlende Spalten anhaengen
  var breite = Math.max(sh.getLastColumn(), 1);
  var kopf = sh.getRange(1, 1, 1, breite).getValues()[0].map(String);
  var neu = [];
  Object.keys(spalten).forEach(function (k) {
    if (kopf.indexOf(k) === -1) { kopf.push(k); neu.push(k); }
  });
  platzSchaffen(sh, sh.getLastRow() + 1, kopf.length);
  if (neu.length) sh.getRange(1, kopf.length - neu.length + 1, 1, neu.length).setValues([neu]);

  // Zeile der Person finden - oder anhaengen
  var zeile = 0;
  var letzte = sh.getLastRow();
  if (letzte > 1) {
    var ids = sh.getRange(2, 1, letzte - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(daten.teilnehmerId)) { zeile = i + 2; break; }
    }
  }
  if (!zeile) zeile = letzte + 1;
  else {
    // Eine verspaetete Uebertragung darf den neueren Stand nicht ersetzen
    var alt = sh.getRange(zeile, kopf.indexOf("aktualisiert") + 1, 1, 1).getValues()[0][0];
    var tAlt = new Date(alt).getTime(), tNeu = new Date(spalten.aktualisiert).getTime();
    if (tAlt && tNeu && tAlt > tNeu) return { ok: true, veraltet: true };
  }

  var werte = kopf.map(function (k) {
    if (k === "teilnehmerId") return alsText(String(daten.teilnehmerId));
    var v = spalten[k];
    return v === undefined || v === null ? "" : alsText(v);
  });
  sh.getRange(zeile, 1, 1, kopf.length).setValues([werte]);
  return { ok: true, zeile: zeile };
}
