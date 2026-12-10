// ===== Move ♥ Me · talk back (:30 audio notes) =====
// Add this whole file to the same Apps Script project that already collects the quiz answers
// (Extensions > Apps Script from the responses Sheet, then + > Script, name it audio-notes).
// Then make the two small edits to doPost and doGet described at the bottom, and redeploy
// (Deploy > Manage deployments > edit > Version: New version > Deploy). The web app URL stays the same.

const AUDIO_FOLDER_NAME = "Move Me audio notes";   // Drive folder the files go into (created on first note)
const AUDIO_SHEET = "Audio notes";                 // tab in the responses Sheet (created on first note)
const AUDIO_MAX_BYTES = 400000;                    // a :30 note is ~100 KB at 24 kbps; Safari's files run bigger
const AUDIO_NOTIFY = "heatherlee.ux@gmail.com";    // gets an email with a listen link for each new note

function audioFolder_() {
  const it = DriveApp.getFoldersByName(AUDIO_FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(AUDIO_FOLDER_NAME);
}

function audioSheet_() {
  const ss = SpreadsheetApp.getActive();   // the script lives in the responses Sheet; a standalone script would use SpreadsheetApp.openById("…")
  let sh = ss.getSheetByName(AUDIO_SHEET);
  if (!sh) {
    sh = ss.insertSheet(AUDIO_SHEET);
    sh.appendRow(["Received", "Place", "State", "Kind", "Map", "Seconds", "Type", "Listen", "File ID", "Status", "Source"]);
    sh.setFrozenRows(1);
    // Status: every note arrives as "pending". Change it to "approved" to let the site play it, or "rejected".
    sh.getRange("J2:J").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["pending", "approved", "rejected"], true).build());
  }
  return sh;
}

// POST {type:"audio", place, state, kind, map, seconds, mime, audio:<base64>, source}
function handleAudio_(d) {
  const bytes = Utilities.base64Decode(String(d.audio || ""));
  if (!bytes.length || bytes.length > AUDIO_MAX_BYTES) return ContentService.createTextOutput("skipped");
  const mime = String(d.mime || "audio/webm").split(";")[0];
  const ext = mime.indexOf("mp4") > -1 ? "m4a" : mime.indexOf("ogg") > -1 ? "ogg" : "webm";
  const place = String(d.place || "").slice(0, 80);
  const name = Utilities.formatDate(new Date(), "UTC", "yyyyMMdd-HHmmss") + "-" + place.replace(/[^\w]+/g, "-").slice(0, 40) + "." + ext;
  const file = audioFolder_().createFile(Utilities.newBlob(bytes, mime, name));
  audioSheet_().appendRow([new Date(), place, String(d.state || "").slice(0, 4), String(d.kind || ""), String(d.map || ""),
    Math.min(30, Number(d.seconds) || 0), mime, file.getUrl(), file.getId(), "pending", String(d.source || "")]);
  try {
    MailApp.sendEmail(AUDIO_NOTIFY, "New Move ♥ Me audio note: " + place,
      "Listen: " + file.getUrl() + "\n\nTo let the site play it, set its Status to approved in the \"" + AUDIO_SHEET + "\" tab.");
  } catch (e) {}
  return ContentService.createTextOutput("ok");
}

// GET ?audio=1&place=Seattle&state=WA → one approved note for that place, picked at random, as base64
function audioNotes_(place, state) {
  const rows = audioSheet_().getDataRange().getValues().slice(1)
    .filter(r => String(r[9]).toLowerCase() === "approved" && (!place || r[1] === place) && (!state || r[2] === state));
  if (!rows.length) return { count: 0 };
  const pick = rows[Math.floor(Math.random() * rows.length)];
  const blob = DriveApp.getFileById(String(pick[8])).getBlob();
  return { count: rows.length, place: pick[1], seconds: pick[5], mime: pick[6], audio: Utilities.base64Encode(blob.getBytes()) };
}

/* ---- The two edits to the existing script ----

1) At the very top of doPost(e), right after the line that parses the JSON (e.g. const d = JSON.parse(e.postData.contents);):

     if (d.type === "audio") return handleAudio_(d);

2) At the very top of doGet(e):

     if (e && e.parameter && e.parameter.audio)
       return ContentService.createTextOutput(JSON.stringify(audioNotes_(e.parameter.place, e.parameter.state)))
         .setMimeType(ContentService.MimeType.JSON);

   …and add the word "audio" to the text doGet returns at the end (the site looks for it, the same way it looks
   for "contacts" and "chats version"). That word is the switch: until it's there, the site records but never sends.
*/
