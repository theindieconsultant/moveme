// Move ♥ Me: saves quiz answers, questions and comments from the map site into this Google Sheet.
// Quiz answers   → "Responses" tab (unchanged behaviour)
// Questions      → "Questions" tab
// Comments       → "Comments" tab
// Feedback       → emailed to Heatherlee + logged in the "Feedback" tab
// Monie chats    → "Chats" tab, one row per conversation, updated after every reply
//                  (finished chats also save their answers to "Responses", with Via = Chat)
// Monie extras   → questions a visitor agreed to send are emailed to Heatherlee (+ the Questions tab);
//                  "data didn't load" reports are emailed and logged in "Monie errors"; thumbs go to "Ratings";
//                  a visitor who opts out has their chat row deleted. Chats are kept 12 months (run setupMonieRetention once).
// LinkedIn links → "Contacts" tab, kept apart from the anonymous answers and chats, + an email to Heatherlee
// Feed the Map   → its own Sheet (FEED_SHEET_ID), one row per comment, + an email to Heatherlee for each one
// Copy requests  → emails the visitor a copy of their comment; their address is only saved ("Opt-ins" tab of the
//                  Feed the Map Sheet) if they ticked "Heatherlee may email me"
// Audio notes   → .webm/.m4a files in the Drive folder "Move Me audio notes" + a row in the "Audio notes" tab (Status: pending),
//                  + an email to Heatherlee. The site only plays notes whose Status is set to approved.
// Columns are matched by their heading text, so you can reorder or add columns safely.
// Every tab gets a "Source" column (added automatically if missing) saying which copy of the site
// sent the row: "GitHub", "Lovable", "Claude preview", or the site's web address.

const SHEET_ID = '1x_eM6R9c-K9YXT7WC27A8SLqiw34gbNMQqDP4ulLTGw';   // your Move ♥ Me Sheet
const NOTE_TABS = { question: 'Questions', comment: 'Comments' };
const FEEDBACK_TO = 'heatherlee.ux@gmail.com';
const FEEDBACK_SUBJECT = 'Feedback from Move <3 Me Site';
const LINKEDIN_SUBJECT = 'Someone added their Linkedin to Move <3 Me';
const FEED_SHEET_ID = '13a8uqI89pNczOfBYcEevS3q3O5M-ewbiOMW8IP5rrkA';   // Moveme-FeedMap-UserGeneratedComments
const FEED_SUBJECT = 'New Feed the Map comment on Move <3 Me';
const FEED_HEADS = ['Timestamp', 'City / State', 'State', 'Time there', 'Industry', 'Comment', 'Comment type', 'Map', 'Prefilled', 'Source', 'Show on map?'];

// Visiting the web app address shows which version is live (handy after a new deployment).
// Add ?test=linkedin-email to the address to send yourself a sample LinkedIn email (at most once every 2 minutes).
function doGet(e) {
  if (e && e.parameter && e.parameter.test === 'linkedin-email') {
    const cache = CacheService.getScriptCache();
    if (cache.get('li-test')) return ContentService.createTextOutput('test email already sent, try again in 2 minutes');
    cache.put('li-test', '1', 120);
    emailContact('https://www.linkedin.com/in/heatherleenguyen/', { from: 'Card', map: 'love', reason: 'love', home: 'Chicago, IL', source: 'GitHub' }, true);
    return ContentService.createTextOutput('test email sent to ' + FEEDBACK_TO);
  }
  if (e && e.parameter && e.parameter.test === 'feed-email') {
    const cache = CacheService.getScriptCache();
    if (cache.get('feed-test')) return ContentService.createTextOutput('test email already sent, try again in 2 minutes');
    cache.put('feed-test', '1', 120);
    emailFeed({ place: 'Chicago, IL', duration: '3–5 years', industry: 'Tech & software', map: 'career', source: 'GitHub' }, 'This is a test comment. There are so many tech jobs here!', true);
    return ContentService.createTextOutput('test email sent to ' + FEEDBACK_TO);
  }
  // ?newUser=1 → the next visitor number, counted in this script's properties. The owner is 001, so visitors start at 002.
  if (e && e.parameter && e.parameter.newUser) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const props = PropertiesService.getScriptProperties();
      const n = Math.max(1, Number(props.getProperty('userCount')) || 1) + 1;
      props.setProperty('userCount', String(n));
      return ContentService.createTextOutput(JSON.stringify({ user: n })).setMimeType(ContentService.MimeType.JSON);
    } finally { lock.releaseLock(); }
  }
  if (e && e.parameter && e.parameter.audio)
    return ContentService.createTextOutput(JSON.stringify(audioNotes_(e.parameter.place, e.parameter.state))).setMimeType(ContentService.MimeType.JSON);
  // the site looks for the word "audio" here before it sends any audio notes
  // the site looks for "chats version" before it saves chats, and "monie v3" before it sends owner questions, ratings and error reports
  return ContentService.createTextOutput('Move ♥ Me script: chats version 3 + monie v3 + contacts + feed the map + comment type + copies + audio notes + visitor numbers (Dec 23 2026)');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);   // two visitors posting at the same moment never overwrite each other
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.openById(SHEET_ID);   // always this exact Sheet
    if (d.type === 'audio') return saveAudio_(ss, d);
    if (d.type === 'feedback' || d.placeType === 'feedback') return saveFeedback(ss, d);
    if (d.type === 'feed-copy') return sendFeedCopy(d);
    if (d.type === 'feed' || d.placeType === 'feed') return saveFeed(d);   // before saveNote: the site sends these as comments
    if (d.type === 'question' || d.type === 'comment') return saveNote(ss, d);
    if (d.type === 'chat' && d.remove) return removeChat_(ss, d);
    if (d.type === 'chat') return saveChat(ss, d);
    if (d.type === 'owner-question') return ownerQuestion_(ss, d);
    if (d.type === 'monie-error') return monieError_(ss, d);
    if (d.type === 'rating') return saveRating_(ss, d);
    if (d.type === 'contact') return d.remove ? removeContact(ss, d) : saveContact(ss, d);
    return saveQuiz(ss, d);
  } finally {
    lock.releaseLock();
  }
}

// Adds a "Source" heading at the end of row 1 if the tab doesn't have one yet.
function ensureSource(sheet) {
  const last = Math.max(sheet.getLastColumn(), 1);
  const heads = sheet.getRange(1, 1, 1, last).getValues()[0].map(h => String(h).toLowerCase());
  if (!heads.some(h => h.includes('source'))) sheet.getRange(1, last + 1).setValue('Source').setFontWeight('bold');
}
// Adds a heading at the end of row 1 if no heading contains `match` yet.
function ensureHeading(sheet, match, label) {
  const last = Math.max(sheet.getLastColumn(), 1);
  const heads = sheet.getRange(1, 1, 1, last).getValues()[0].map(h => String(h).toLowerCase());
  if (!heads.some(h => h.includes(match))) sheet.getRange(1, last + 1).setValue(label).setFontWeight('bold');
}
const sourceOf = d => clean(d.source || 'GitHub');   // rows from before tagging existed came from the GitHub site

// Trim, cap at 1,000 characters, and stop text that starts with = + - @ from running as a formula.
function clean(v) {
  v = String(v == null ? '' : v).slice(0, 1000).trim();
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

// ---------- questions & comments ----------
function saveNote(ss, d) {
  const text = clean(d.text);
  if (text.length < 3) return ContentService.createTextOutput('empty');
  const name = NOTE_TABS[d.type];
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);

  // A brand-new (empty) tab gets headings automatically.
  if (sheet.getLastRow() === 0) {
    const heads = ['Timestamp', 'Map', 'Topic', 'About', 'Place type', 'State', d.type === 'question' ? 'Question' : 'Comment', 'Source'];
    sheet.appendRow(heads);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, heads.length).setFontWeight('bold');
  }
  ensureSource(sheet);

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const valueFor = (heading) => {
    const h = String(heading).toLowerCase().trim();
    if (h.startsWith('time') || h === 'date') return new Date();
    if (h.includes('source')) return sourceOf(d);
    if (h.includes('map')) return d.map === 'career' ? 'Career' : 'Love';
    if (h.includes('topic')) return clean(d.topic);
    if (h.includes('type')) return clean(d.placeType);
    if (h === 'state' || h.startsWith('state')) return clean(d.state);
    if (h.includes('about') || h.includes('place') || h.includes('city') || h.includes('location')) return clean(d.place);
    if (h.includes('question') || h.includes('comment') || h.includes('text') || h.includes('message')) return text;
    return '';
  };
  sheet.appendRow(headers.map(valueFor));
  return ContentService.createTextOutput('ok');
}

// ---------- feedback (About page): email + backup row ----------
function saveFeedback(ss, d) {
  const rating = Math.max(0, Math.min(5, parseInt(d.rating, 10) || 0));
  const text = String(d.text == null ? '' : d.text).replace(/^\[\d\/5 stars\]\s*/, '').replace(/^\(no comment\)$/, '').slice(0, 2000).trim();
  if (!rating && text.length < 3) return ContentService.createTextOutput('empty');
  const stars = rating ? '★'.repeat(rating) + '☆'.repeat(5 - rating) + ' (' + rating + '/5)' : 'No rating';
  const when = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a');
  // save first, so feedback is never lost even if the email can't be sent
  const sheet = ss.getSheetByName('Feedback') || ss.insertSheet('Feedback');
  if (sheet.getLastRow() === 0) { sheet.appendRow(['Timestamp', 'Rating', 'Feedback', 'Page', 'Source']); sheet.setFrozenRows(1); sheet.getRange(1, 1, 1, 5).setFontWeight('bold'); }
  ensureSource(sheet);
  const fh = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase());
  sheet.appendRow(fh.map(h => h.startsWith('time') ? new Date() : h.includes('rating') ? (rating || '') : h.includes('feedback') ? clean(text)
    : h.includes('page') ? clean(d.page) : h.includes('source') ? sourceOf(d) : ''));
  try {
    MailApp.sendEmail({
      to: FEEDBACK_TO,
      subject: FEEDBACK_SUBJECT,
      body: 'Rating: ' + stars + '\n\n' + (text || '(no comment)') + '\n\n—\nSent ' + when + ' from the Move ♥ Me site: ' + sourceOf(d) + ' (' + (d.page || '') + ', ' + (d.map === 'career' ? 'Career' : 'Love') + ' map).'
    });
  } catch (err) {
    console.error('Feedback email failed: ' + err);
    return ContentService.createTextOutput('saved, email failed');
  }
  return ContentService.createTextOutput('ok');
}

// ---------- quiz answers (same as before) ----------
function saveQuiz(ss, d) {
  const sheet = ss.getSheetByName('Responses');
  ensureSource(sheet);
  ensureHeading(sheet, 'via', 'Via');
  ensureHeading(sheet, 'matters', 'What matters');
  ensureHeading(sheet, 'bucket', 'Bucket list');
  ensureHeading(sheet, 'been there', 'Been there');
  ensureHeading(sheet, 'past cities', 'Past cities');
  ensureHeading(sheet, 'visitor #', 'Visitor #');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const valueFor = (heading) => {
    const h = String(heading).toLowerCase();
    if (h.startsWith('time')) return new Date();
    if (h.includes('matters')) return (d.matters || []).join('; ');
    if (h.includes('bucket')) return (d.bucket || []).join('; ');
    if (h.includes('been there')) return (d.been || []).join('; ');
    if (h.includes('past cities')) return (d.lived || []).join('; ');
    if (h.includes('source')) return sourceOf(d);
    if (h.startsWith('visitor')) return d.user ? "'" + d.user : '';   // the ' keeps 002 from turning into 2
    if (h === 'via' || h.startsWith('via ')) return d.via === 'Chat' ? 'Chat' : 'Quiz';
    if (h.includes('love')) return d.reason || '';
    if (h.includes('mountain') || h.includes('beach') || h.includes('skyline')) return d.scene || '';
    if (h.startsWith('age')) return d.age || '';
    if (h.includes('sign') || h.includes('zodiac')) return d.sign || '';
    if (h.includes('industr')) return (d.industries || []).join('; ');
    if (h.includes('lives')) return d.home || '';
    if (h.includes('open')) return (d.places || []).join('; ');
    if (h.includes('comment')) return d.comment || '';
    return '';
  };
  sheet.appendRow(headers.map(valueFor));
  return ContentService.createTextOutput('ok');
}

// Run this once from the editor (pick "authorizeEmail" in the function menu, then Run).
// Google will ask permission to send email as you; after you allow it, a test email arrives.
function authorizeEmail() {
  MailApp.sendEmail(FEEDBACK_TO, FEEDBACK_SUBJECT, 'Test: Move ♥ Me site feedback emails are working. You can delete this email.');
}

// ---------- Monie chats: one row per conversation, found again by its Chat ID ----------
const CHAT_HEADS = ['Started', 'Last updated', 'Chat ID', 'Source', 'Map', 'Journey', 'Status', 'Messages', 'Misses', 'Transcript'];
function saveChat(ss, d) {
  const id = String(d.chatId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
  const transcript = scrub_(String(d.transcript == null ? '' : d.transcript)).slice(0, 45000).trim();
  if (!id || !transcript) return ContentService.createTextOutput('empty');
  const sheet = ss.getSheetByName('Chats') || ss.insertSheet('Chats');
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(CHAT_HEADS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, CHAT_HEADS.length).setFontWeight('bold');
    sheet.setColumnWidth(10, 520);
  }
  const heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase().trim());
  const col = name => heads.indexOf(name.toLowerCase()) + 1;
  const status = ({ finished: 'finished', left: 'left before finishing' })[d.status] || 'in progress';
  const values = {
    'last updated': new Date(), 'chat id': id, 'source': sourceOf(d), 'map': d.map === 'career' ? 'Career' : 'Love',
    'journey': d.reason === 'jobs' ? 'Work' : d.reason === 'love' ? 'Love' : '', 'status': status,
    'messages': Math.max(0, parseInt(d.messages, 10) || 0), 'misses': Math.max(0, parseInt(d.misses, 10) || 0),
    'transcript': /^[=+\-@]/.test(transcript) ? "'" + transcript : transcript
  };
  // same chat again? overwrite its row (keeping "Started"); otherwise add a new row
  const idCol = col('Chat ID');
  const hit = idCol && sheet.getLastRow() > 1
    ? sheet.getRange(2, idCol, sheet.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext() : null;
  if (hit) {
    const row = hit.getRow();
    Object.keys(values).forEach(k => { const c = col(k); if (c) sheet.getRange(row, c).setValue(values[k]); });
  } else {
    values['started'] = new Date();
    sheet.appendRow(heads.map(h => values[h] === undefined ? '' : values[h]));
  }
  return ContentService.createTextOutput('ok');
}


// ---------- LinkedIn "stay in touch" links → Contacts tab ----------
// Only profile links (linkedin.com/in/…) are saved. Nothing here links back to a chat or quiz row.
function saveContact(ss, d) {
  const m = String(d.linkedin || '').match(/linkedin\.com\/in\/([A-Za-z0-9\-_%]{2,100})/i);
  if (!m) return ContentService.createTextOutput('not a profile link');
  const url = 'https://www.linkedin.com/in/' + m[1] + '/';
  const sheet = ss.getSheetByName('Contacts') || ss.insertSheet('Contacts');
  if (sheet.getLastRow() === 0) {
    const heads = ['Timestamp', 'LinkedIn', 'From', 'Map', 'Journey', 'Industry', 'Lives in', 'Source'];
    sheet.appendRow(heads); sheet.setFrozenRows(1); sheet.getRange(1, 1, 1, heads.length).setFontWeight('bold');
  }
  const heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase());
  sheet.appendRow(heads.map(h => h.startsWith('time') ? new Date() : h.includes('linkedin') ? url : h === 'from' ? clean(d.from)
    : h.includes('map') ? (d.map === 'career' ? 'Career' : 'Love') : h.includes('journey') ? (d.reason === 'jobs' ? 'Jobs' : d.reason === 'love' ? 'Love' : '')
    : h.includes('industr') ? clean(d.industries) : h.includes('live') ? clean(d.home) : h.includes('source') ? sourceOf(d) : ''));
  emailContact(url, d, false);   // the row is saved first, so a failed email never loses the link
  return ContentService.createTextOutput('ok');
}

const WHERE = { Card: 'the "your move ♥ me" card on the map', Map: 'the pop-up after exploring the map', Quiz: 'the end of the quick quiz', Chat: 'the end of the Monie chat' };
function emailContact(url, d, isTest) {
  const when = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "EEE, MMM d, yyyy 'at' h:mm:ss a z");
  const lines = [
    (isTest ? '(This is a test email.)\n\n' : '') + 'Someone added their LinkedIn to Move ♥ Me.',
    '',
    'LinkedIn: ' + url,
    'Added from: ' + (WHERE[d.from] || clean(d.from) || 'the site') + ' (' + (d.map === 'career' ? 'Career' : 'Love') + ' map)',
    'Site: ' + sourceOf(d),
    'When: ' + when
  ];
  if (d.reason) lines.push('Journey: ' + (d.reason === 'jobs' ? 'Jobs' : 'Love'));
  if (d.industries) lines.push('Industry: ' + clean(d.industries));
  if (d.home) lines.push('Lives in: ' + clean(d.home));
  lines.push('', 'It\'s also saved in the Contacts tab of your Move ♥ Me Sheet.');
  try { MailApp.sendEmail({ to: FEEDBACK_TO, subject: (isTest ? '[Test] ' : '') + LINKEDIN_SUBJECT, body: lines.join('\n') }); }
  catch (err) { console.error('LinkedIn email failed: ' + err); }
}

// "remove link" on the site: delete that person's LinkedIn row(s) from Contacts
function removeContact(ss, d) {
  const m = String(d.linkedin || '').match(/linkedin\.com\/in\/([A-Za-z0-9\-_%]{2,100})/i);
  const sheet = ss.getSheetByName('Contacts');
  if (!m || !sheet || sheet.getLastRow() < 2) return ContentService.createTextOutput('nothing to remove');
  const want = m[1].toLowerCase();
  const heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase());
  const col = heads.findIndex(h => h.includes('linkedin')) + 1;
  if (!col) return ContentService.createTextOutput('no LinkedIn column');
  const vals = sheet.getRange(2, col, sheet.getLastRow() - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) {   // bottom up, so row numbers stay right
    const v = String(vals[i][0]).match(/linkedin\.com\/in\/([A-Za-z0-9\-_%]{2,100})/i);
    if (v && v[1].toLowerCase() === want) sheet.deleteRow(i + 2);
  }
  return ContentService.createTextOutput('removed');
}


// ---------- Feed the Map: comments about a city or state → their own Sheet + an email ----------
// The site sends: place, state, duration, industry, comment, commentType, map, prefilled, source.
// "Show on map?" is left blank for you: comments aren't shown on the site yet, so this is where you can approve them.
function saveFeed(d) {
  const comment = clean(d.comment || String(d.text || '').replace(/^\[[^\]]*\]\s*/, ''));
  if (comment.length < 3) return ContentService.createTextOutput('empty');
  const fs = SpreadsheetApp.openById(FEED_SHEET_ID);
  const sheet = fs.getSheetByName('Comments') || fs.getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(FEED_HEADS); sheet.setFrozenRows(1); sheet.getRange(1, 1, 1, FEED_HEADS.length).setFontWeight('bold');
  }
  ensureSource(sheet);
  const heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase().trim());
  sheet.appendRow(heads.map(h => {
    if (h.startsWith('timestamp') || h === 'date') return new Date();
    if (h === 'state') return clean(d.state);
    if (h.includes('city') || h.includes('place') || h.includes('about')) return clean(d.place);
    if (h.includes('long') || h.includes('there') || h.includes('duration')) return clean(d.duration);
    if (h.includes('industr')) return clean(d.industry);
    if (h.includes('type')) return clean(d.commentType);   // "Comment type": checked before "comment"
    if (h.includes('comment')) return comment;
    if (h.includes('map') && !h.includes('show')) return d.map === 'career' ? 'Career' : 'Love';
    if (h.includes('prefill')) return clean(d.prefilled);
    if (h.includes('source')) return sourceOf(d);
    return '';
  }));
  emailFeed(d, comment, false);   // saved first, so a failed email never loses the comment
  return ContentService.createTextOutput('ok');
}

function emailFeed(d, comment, isTest) {
  const when = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "EEE, MMM d, yyyy 'at' h:mm a z");
  const body = [
    (isTest ? '(This is a test email.)\n\n' : '') + 'Someone fed the map on Move ♥ Me.',
    '',
    'About: ' + (clean(d.place) || '(not given)'),
    'Time there: ' + (clean(d.duration) || '(not given)'),
    'Industry: ' + (clean(d.industry) || '(not given)'),
    'Comment type: ' + (clean(d.commentType) || '(not chosen)'),
    '',
    'Comment:',
    comment,
    '',
    '—',
    'Sent ' + when + ' from ' + sourceOf(d) + ' (' + (d.map === 'career' ? 'Career' : 'Love') + ' map).',
    'All comments: https://docs.google.com/spreadsheets/d/' + FEED_SHEET_ID + '/edit'
  ].join('\n');
  try { MailApp.sendEmail({ to: FEEDBACK_TO, subject: (isTest ? '[Test] ' : '') + FEED_SUBJECT + ': ' + (clean(d.place) || 'somewhere'), body: body }); }
  catch (err) { console.error('Feed the Map email failed: ' + err); }
}

// ---------- Feed the Map: "Email me a copy" on the thank-you screen ----------
// Sends the visitor their own comment. The address is NOT written anywhere unless d.optIn is true.
// Limits stop the form being used to send lots of mail: 3 copies per address per day, 60 in total per day.
function sendFeedCopy(d) {
  const email = String(d.email || '').trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return ContentService.createTextOutput('bad email');
  const comment = String(d.comment || '').slice(0, 1000).trim();
  if (comment.length < 3) return ContentService.createTextOutput('empty');
  const cache = CacheService.getScriptCache();
  const day = Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd');
  const keyAll = 'copies-' + day, keyOne = 'copy-' + day + '-' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email.toLowerCase()));
  const nAll = +(cache.get(keyAll) || 0), nOne = +(cache.get(keyOne) || 0);
  if (nAll >= 60 || nOne >= 3) return ContentService.createTextOutput('limit');
  cache.put(keyAll, String(nAll + 1), 21600); cache.put(keyOne, String(nOne + 1), 21600);

  const plain = v => String(v == null ? '' : v).slice(0, 200).trim();
  const body = [
    'Thanks for the tea!',
    '',
    'Here is the comment you added to the Move ♥ Me map:',
    '',
    'About: ' + (plain(d.place) || '(not given)'),
    'Time there: ' + (plain(d.duration) || '(not given)'),
    'Industry: ' + (plain(d.industry) || '(not given)'),
    'Comment type: ' + (plain(d.commentType) || '(not chosen)'),
    '',
    comment,
    '',
    '—',
    d.optIn
      ? 'You said Heatherlee may email you in the future to say thanks, ask for more feedback or invite you to paid research. Reply to this email any time to change your mind.'
      : 'Your email was used only to send you this copy. It has not been saved or signed up for anything.',
    '',
    'Move ♥ Me: https://theindieconsultant.github.io/moveme/'
  ].join('\n');
  try { MailApp.sendEmail({ to: email, subject: 'Your Move ♥ Me comment' + (plain(d.place) ? ' about ' + plain(d.place) : ''), name: 'Move ♥ Me', body: body }); }
  catch (err) { console.error('Copy email failed'); return ContentService.createTextOutput('email failed'); }

  if (d.optIn === true) {   // only now is the address kept
    const sheet = SpreadsheetApp.openById(FEED_SHEET_ID).getSheetByName('Opt-ins') || SpreadsheetApp.openById(FEED_SHEET_ID).insertSheet('Opt-ins');
    if (sheet.getLastRow() === 0) { sheet.appendRow(['Timestamp', 'Email', 'Commented about', 'Industry', 'Source']); sheet.setFrozenRows(1); sheet.getRange(1, 1, 1, 5).setFontWeight('bold'); }
    sheet.appendRow([new Date(), clean(email), clean(d.place), clean(d.industry), sourceOf(d)]);
  }
  return ContentService.createTextOutput('ok');
}


// ===== Talk back: :30 audio notes =====
const AUDIO_FOLDER_NAME = 'Move Me audio notes';
const AUDIO_TAB = 'Audio notes';
const AUDIO_HEADS = ['Received', 'Place', 'State', 'Kind', 'Map', 'Seconds', 'Type', 'Listen', 'File ID', 'Status', 'Source', 'Feed the Map details'];
const AUDIO_MAX_BYTES = 400000;   // a :30 note is ~100 KB at 24 kbps; Safari's files run bigger

function audioFolder_() {
  const it = DriveApp.getFoldersByName(AUDIO_FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(AUDIO_FOLDER_NAME);
}
function audioSheet_(ss) {
  ss = ss || SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(AUDIO_TAB);
  if (!sh) {
    sh = ss.insertSheet(AUDIO_TAB);
    sh.appendRow(AUDIO_HEADS); sh.getRange(1, 1, 1, AUDIO_HEADS.length).setFontWeight('bold'); sh.setFrozenRows(1);
    // every note arrives as "pending"; set it to "approved" to let the site play it, or "rejected"
    sh.getRange('J2:J').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['pending', 'approved', 'rejected'], true).build());
  }
  // sheets made before the details column existed get its heading the first time a note arrives
  if (sh.getLastRow() > 0 && sh.getRange(1, AUDIO_HEADS.length).getValue() === '') sh.getRange(1, AUDIO_HEADS.length).setValue(AUDIO_HEADS[AUDIO_HEADS.length - 1]).setFontWeight('bold');
  return sh;
}
// POST {type:"audio", place, state, kind, map, seconds, mime, audio:<base64>, source}
function saveAudio_(ss, d) {
  const bytes = Utilities.base64Decode(String(d.audio || ''));
  if (!bytes.length || bytes.length > AUDIO_MAX_BYTES) return ContentService.createTextOutput('skipped');
  const mime = String(d.mime || 'audio/webm').split(';')[0];
  const ext = mime.indexOf('mp4') > -1 ? 'm4a' : mime.indexOf('ogg') > -1 ? 'ogg' : 'webm';
  const place = clean(d.place).slice(0, 80);
  const name = Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd-HHmmss') + '-' + place.replace(/[^\w]+/g, '-').slice(0, 40) + '.' + ext;
  const file = audioFolder_().createFile(Utilities.newBlob(bytes, mime, name));
  // a note recorded inside Feed the Map also says how long they were there, their industry and the comment type
  const fromFeed = d.topic === 'feed the map';
  const details = fromFeed ? ['Lived/worked there: ' + clean(d.duration), 'Industry: ' + clean(d.industry), 'Comment type: ' + (clean(d.commentType) || 'none chosen'), d.text ? 'Also typed: ' + clean(d.text).slice(0, 600) : ''].filter(Boolean).join(' | ') : '';
  audioSheet_(ss).appendRow([new Date(), place, clean(d.state).slice(0, 4), clean(d.kind), clean(d.map),
    Math.min(30, Number(d.seconds) || 0), mime, file.getUrl(), file.getId(), 'pending', sourceOf(d), details]);
  try {
    MailApp.sendEmail({ to: FEEDBACK_TO, subject: 'New Move <3 Me audio note: ' + (place || 'somewhere'),
      body: 'Someone left a ' + (Number(d.seconds) || 0) + '-second audio note about ' + (place || 'a place') + ' (' + (clean(d.map) || 'Love') + ' map)' + (fromFeed ? ', recorded in Feed the Map instead of typing a comment' : '') + '.\n\n' + (details ? details.split(' | ').join('\n') + '\n\n' : '') +
        'Listen: ' + file.getUrl() + '\n\nTo let the site play it for other visitors, set its Status to approved in the "' + AUDIO_TAB + '" tab:\n' +
        'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit' });
  } catch (err) { console.error('Audio note email failed: ' + err); }
  return ContentService.createTextOutput('ok');
}
// GET ?audio=1&place=Seattle&state=WA → one approved note for that place, picked at random, as base64
function audioNotes_(place, state) {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(AUDIO_TAB);
  if (!sh || sh.getLastRow() < 2) return { count: 0 };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, AUDIO_HEADS.length).getValues()
    .filter(r => String(r[9]).toLowerCase() === 'approved' && (!place || r[1] === place) && (!state || r[2] === state));
  if (!rows.length) return { count: 0 };
  const pick = rows[Math.floor(Math.random() * rows.length)];
  const blob = DriveApp.getFileById(String(pick[8])).getBlob();
  return { count: rows.length, place: pick[1], seconds: pick[5], mime: pick[6], audio: Utilities.base64Encode(blob.getBytes()) };
}
// Run this once from the editor (select it, click Run) to approve Drive access and create the folder and tab.
function setupAudioNotes() { audioFolder_(); audioSheet_(); }


// ---------- Monie: privacy, owner questions, error reports, ratings, retention ----------
// A second pass on the server, matching the site's: no emails, phones, links or street addresses are stored.
function scrub_(t) {
  return String(t || '')
    .replace(/(https?:\/\/)?([a-z0-9-]+\.)?linkedin\.com\/\S*/gi, '[LinkedIn link removed]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]')
    .replace(/(https?:\/\/|www\.)\S+/gi, '[link removed]')
    .replace(/(\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone removed]')
    .replace(/\b\d{1,6}\s+(?:[A-Za-z0-9.'-]+\s+){0,4}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|way|place|pl|terrace|ter|circle|cir|parkway|pkwy|highway|hwy)\b\.?(?:\s*(?:apt|unit|suite|ste|#)\s*[\w-]+)?/gi, '[address removed]');
}

function tab_(ss, name, heads) {
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(heads); sheet.setFrozenRows(1); sheet.getRange(1, 1, 1, heads.length).setFontWeight('bold');
  }
  return sheet;
}
const safe_ = v => { const t = String(v == null ? '' : v); return /^[=+\-@]/.test(t) ? "'" + t : t; };

// The visitor tapped "yes, send it": email Heatherlee, and keep a row in Questions.
function ownerQuestion_(ss, d) {
  const q = scrub_(d.question).slice(0, 1000).trim();
  if (!q) return ContentService.createTextOutput('empty');
  const why = ({ 'no data': 'Monie had no data for it', 'asked for a person': 'they asked for a person', 'stuck': 'Monie couldn’t understand them 3 times' })[d.why] || 'sent from the chat';
  saveNote(ss, { type: 'question', map: d.map, topic: 'Monie chat: sent to owner', place: 'Monie chat', placeType: 'chat', state: '', text: q, source: d.source });
  try {
    MailApp.sendEmail({ to: FEEDBACK_TO, subject: 'Monie question for you: ' + q.slice(0, 60),
      body: ['A visitor asked Monie a question and agreed to send it to you.', '', 'Question: ' + q, 'Why it came to you: ' + why,
             'Map: ' + (d.map === 'career' ? 'Career' : 'Love'), 'Source: ' + sourceOf(d), 'When: ' + new Date(), '',
             'It is also in the Questions tab, topic "Monie chat: sent to owner". There is no way to reply to the visitor.'].join('\n') });
  } catch (err) {}
  return ContentService.createTextOutput('ok');
}

// Monie's data file didn't load: log it, and email at most once an hour per kind of failure.
function monieError_(ss, d) {
  const what = String(d.what || 'unknown').slice(0, 60), detail = String(d.detail || '').slice(0, 500);
  tab_(ss, 'Monie errors', ['Timestamp', 'What failed', 'Detail', 'Page', 'Visitor online', 'Browser', 'Source', 'Status'])
    .appendRow([new Date(), safe_(what), safe_(detail), safe_(d.page), d.online ? 'yes' : 'no', safe_(String(d.browser || '').slice(0, 160)), sourceOf(d), 'Flagged for enhancement']);
  const cache = CacheService.getScriptCache(), key = 'monie-err-' + what.replace(/\W/g, '');
  if (!cache.get(key)) {
    cache.put(key, '1', 3600);
    const hint = ({ 'server error': 'The site answered with an error code. Check that data/monie-feed.json exists on GitHub and that the last "Refresh Monie data feed" run passed.',
                    'broken data file': 'data/monie-feed.json downloaded but is not valid. Look at the latest commit to that file.',
                    'timeout': 'The file took over 9 seconds. Usually GitHub Pages being slow, or a very slow connection.',
                    'no connection': 'The visitor was offline. Usually nothing to fix.',
                    'network error': 'The request failed before any answer. Often a blocker, a captive Wi-Fi page or a brief GitHub outage.' })[what] || '';
    try {
      MailApp.sendEmail({ to: FEEDBACK_TO, subject: "Flagged for enhancement: Monie data didn't load",
        body: ['Monie could not load her data for a visitor.', '', 'What failed: ' + what, 'Detail: ' + (detail || 'none'), 'Likely cause: ' + (hint || 'unknown'),
               'Page: ' + (d.page || ''), 'Visitor online: ' + (d.online ? 'yes' : 'no'), 'Browser: ' + (d.browser || ''), 'Source: ' + sourceOf(d), '',
               'Logged in the "Monie errors" tab. Repeats of the same failure within an hour are logged but not emailed.'].join('\n') });
    } catch (err) {}
  }
  return ContentService.createTextOutput('ok');
}

function saveRating_(ss, d) {
  tab_(ss, 'Ratings', ['Timestamp', 'Chat ID', 'Map', 'Answer', 'Rating', 'Comment', 'Source'])
    .appendRow([new Date(), safe_(String(d.chatId || '').slice(0, 40)), d.map === 'career' ? 'Career' : 'Love', safe_(String(d.topic || '').slice(0, 80)),
                ({ up: '👍 helpful', down: '👎 not helpful', comment: 'what was off' })[d.rating] || '', safe_(scrub_(d.comment).slice(0, 1000)), sourceOf(d)]);
  return ContentService.createTextOutput('ok');
}

// The visitor opted out of saving this chat: delete its row.
function removeChat_(ss, d) {
  const id = String(d.chatId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
  const sheet = ss.getSheetByName('Chats');
  if (!id || !sheet || sheet.getLastRow() < 2) return ContentService.createTextOutput('none');
  const heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase().trim());
  const idCol = heads.indexOf('chat id') + 1; if (!idCol) return ContentService.createTextOutput('none');
  const hit = sheet.getRange(2, idCol, sheet.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  if (hit) sheet.deleteRow(hit.getRow());
  return ContentService.createTextOutput(hit ? 'removed' : 'none');
}

// ---------- 12-month retention for the Chats tab ----------
// Run setupMonieRetention once from the editor. Every Monday morning monieRetention:
//   1. marks chats that turn 12 months old within 3 weeks with a "Delete after" date (at least 14 days away) and emails Heatherlee;
//   2. deletes chats whose "Delete after" date has passed. Nothing is deleted without that warning email first.
function setupMonieRetention() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'monieRetention').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('monieRetention').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  monieRetention();
}
function monieRetention() {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Chats');
  if (!sheet || sheet.getLastRow() < 2) return;
  let heads = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).toLowerCase().trim());
  if (heads.indexOf('delete after') < 0) { sheet.getRange(1, heads.length + 1).setValue('Delete after').setFontWeight('bold'); heads.push('delete after'); }
  const upd = heads.indexOf('last updated'), del = heads.indexOf('delete after');
  const DAY = 864e5, now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, heads.length).getValues();
  const marked = [], gone = [];
  rows.forEach((row, i) => {
    const last = row[upd] instanceof Date ? row[upd] : new Date(row[upd]);
    if (isNaN(last)) return;
    const turns = new Date(last.getTime() + 365 * DAY);
    if (!row[del] && turns.getTime() - today.getTime() <= 21 * DAY) {
      const when = new Date(Math.max(turns.getTime(), today.getTime() + 14 * DAY));
      sheet.getRange(i + 2, del + 1).setValue(when); marked.push(when);
    } else if (row[del] instanceof Date && row[del].getTime() <= today.getTime()) gone.push(i + 2);
  });
  gone.reverse().forEach(r => sheet.deleteRow(r));   // bottom-up, so row numbers stay right
  if (marked.length) {
    const first = new Date(Math.min.apply(null, marked)), tz = Session.getScriptTimeZone();
    try {
      MailApp.sendEmail({ to: FEEDBACK_TO, subject: 'Heads-up: ' + marked.length + ' Monie chats will be deleted from ' + Utilities.formatDate(first, tz, 'MMM d'),
        body: [marked.length + ' chats in the Chats tab reach 12 months old soon and will be deleted on or after ' + Utilities.formatDate(first, tz, 'EEEE, MMM d, yyyy') + '.',
               'Each row shows its date in the "Delete after" column.', '', 'To keep a chat, copy it elsewhere before then, or clear its "Delete after" cell.',
               'Open the Sheet: https://docs.google.com/spreadsheets/d/' + SHEET_ID].join('\n') });
    } catch (err) {}
  }
}
