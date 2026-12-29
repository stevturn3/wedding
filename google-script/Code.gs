/** @OnlyCurrentDoc */

// Paste this whole file into Extensions > Apps Script in your Google Sheet.
//
// Tab "guestlist", one row per invitation:
//   Key | Invited Guests            e.g.  jane_doe_48213 | Jane Doe, John Doe, Ann Lee
//   The first name listed is treated as the person the key belongs to.
// Tab "rsvp", one row per guest:
//   Date | Name | Email | Additional Guests | Reception | Wedding | Dietary Restrictions
//   Each Name cell gets a note saying which invitation it came from. The script uses the note to
//   update that guest's row if they reply again, so please leave the notes in place.

const SITE_URL = 'https://stevturn3.github.io/wedding/';
const COUPLE = 'Lorem & Ipsum';
const MAX_EMAILS_PER_GUEST = 3; // forwarded invites per guest, per 6 hours

// Run this once from the editor. It checks your tabs and asks for the permissions the script needs.
function checkSetup() {
  const invites = readInvites_();
  const seen = {};
  invites.forEach(inv => {
    if (seen[canon_(inv.key)]) console.warn('Duplicate key: ' + inv.key);
    seen[canon_(inv.key)] = true;
    if (!inv.guests.length) console.warn('No guests listed for: ' + inv.key);
  });
  tab_('rsvp');
  console.log(invites.length + ' invitations, ' + invites.reduce((n, inv) => n + inv.guests.length, 0) + ' guests.');
  console.log('Emails you can still send today: ' + MailApp.getRemainingDailyQuota());
}

function doPost(e) {
  let out;
  try {
    out = handle_(e.parameter);
  } catch (err) {
    console.error(err);
    out = fail_('Something went wrong. Please try again.');
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(p) {
  const key = canon_(p.key);
  const invite = key && readInvites_().find(inv => canon_(inv.key) === key);
  if (!invite || !invite.guests.length) {
    return fail_("We couldn't find that invite. Please check the spelling and number.");
  }

  if (p.action === 'lookup') {
    const answered = {};
    readRsvps_().forEach(r => { if (r.answered) answered[r.tag] = true; });
    return {
      result: 'success',
      guests: invite.guests.map(name => ({name: name, replied: !!answered[tag_(invite, name)]}))
    };
  }

  // A key can only be used for guests on the same invitation
  const name = invite.guests.find(n => n === p.guest);
  if (!name) return fail_("That guest isn't on this invitation.");
  if (p.action === 'rsvp') return saveRsvp_(invite, name, p);
  if (p.action === 'forward') return forward_(invite, name, p);
  return fail_('Unknown request.');
}

function saveRsvp_(invite, name, p) {
  const yesNo = v => v === 'Yes' || v === 'No';
  if (!yesNo(p.wedding) || !yesNo(p.reception)) return fail_('Please answer for both the wedding and the reception.');
  const email = String(p.email || '').trim();
  if (email && !isEmail_(email)) return fail_('Please enter a valid email address.');
  const extras = Math.min(4, Math.max(0, parseInt(p.extras, 10) || 0));
  writeRsvp_(invite, name, [email, extras, p.reception, p.wedding, String(p.dietary || '').slice(0, 500)], true);
  return {result: 'success'};
}

function forward_(invite, name, p) {
  const email = String(p.email || '').trim();
  if (!isEmail_(email)) return fail_('Please enter a valid email address.');
  const cache = CacheService.getScriptCache();
  const cacheKey = 'fwd_' + canon_(invite.key + name).slice(0, 200);
  const sent = Number(cache.get(cacheKey)) || 0;
  if (sent >= MAX_EMAILS_PER_GUEST || MailApp.getRemainingDailyQuota() < 1) {
    return fail_("We can't send more emails right now. Please try again later.");
  }
  cache.put(cacheKey, String(sent + 1), 21600);

  MailApp.sendEmail({
    to: email,
    name: COUPLE,
    subject: "You're invited: " + COUPLE + "'s wedding",
    body: 'Hi ' + name + ',\n\n' +
      invite.guests[0] + ' passed along your invitation to ' + COUPLE + "'s wedding on August 20, 2027.\n\n" +
      'Please RSVP here:\n' + SITE_URL + '?invite=' + encodeURIComponent(invite.key) +
      '&guest=' + encodeURIComponent(name) + '#rsvp\n'
  });
  writeRsvp_(invite, name, [email, '', 'Invite emailed', 'Invite emailed', ''], false);
  return {result: 'success'};
}

// Each guest has one row. A new answer replaces the old one, but "Invite emailed" never replaces an answer.
function writeRsvp_(invite, name, fields, isAnswer) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = tab_('rsvp');
    const tag = tag_(invite, name);
    const old = readRsvps_().find(r => r.tag === tag);
    if (old && old.answered && !isAnswer) return;
    const row = old ? old.row : sheet.getLastRow() + 1;
    if (row > sheet.getMaxRows()) sheet.insertRowAfter(sheet.getMaxRows());
    sheet.getRange(row, 1, 1, 7).setValues([[new Date(), clean_(name)].concat(fields.map(clean_))]);
    sheet.getRange(row, 2).setNote(tag);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function readRsvps_() {
  const range = tab_('rsvp').getDataRange();
  const notes = range.getNotes();
  return range.getDisplayValues()
    .map((r, i) => ({row: i + 1, tag: notes[i][1] || '', answered: r[5] === 'Yes' || r[5] === 'No'}))
    .filter(r => r.tag);
}

function readInvites_() {
  const rows = tab_('guestlist').getDataRange().getDisplayValues();
  return rows.slice(1).filter(r => r[0].trim()).map(r => {
    const count = {};
    const guests = String(r[1] || '').split(/[,\n]/).map(n => n.trim().replace(/\s+/g, ' ')).filter(Boolean)
      // Two guests with the same name become "Guest" and "Guest (2)"
      .map(n => (count[n] = (count[n] || 0) + 1) > 1 ? n + ' (' + count[n] + ')' : n);
    return {key: r[0].trim(), guests: guests};
  });
}

function tab_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets().find(s => canon_(s.getName()) === name);
  if (!sheet) throw new Error('There is no tab named "' + name + '".');
  return sheet;
}

function tag_(invite, name) { return 'Invite: ' + invite.key + ' / ' + name; }

// Ignores capitals, accents, spaces and punctuation, so "Jane Doe 48213" matches "jane_doe_48213"
function canon_(v) {
  return String(v || '').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}

function isEmail_(v) { return v.length <= 254 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(v); }

// Keeps guest text from being run as a spreadsheet formula
function clean_(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }

function fail_(message) { return {result: 'error', message: message}; }
