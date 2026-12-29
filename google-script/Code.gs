/** @OnlyCurrentDoc */

// Paste this whole file into Extensions > Apps Script in your Google Sheet.
//
// Tab "guestlist", one row per invitation:
//   Key | Invited Guests            e.g.  jane_doe_48213 | Jane Doe, John Doe, Ann Lee
//   The first name listed is treated as the person the key belongs to.
// Tab "rsvp", one row per guest:
//   Date | Name | Email | Additional Guests | Reception | Wedding | Dietary Restrictions
//   (Additional Guests is no longer asked for. Keep the column; it stays blank.)
//   Each Name cell gets a note saying which invitation it came from. The script uses the note to
//   update that guest's row if they reply again, so please leave the notes in place.

const SITE_URL = 'https://stevturn3.github.io/wedding/';
const COUPLE = 'Lorem & Ipsum';
const MAX_EMAILS = 5; // per 6 hours: invites to each guest, and confirmations to each key owner
const TEST_EMAIL = ''; // put your own address here to use sendTestEmail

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

// Run this from the editor to check that emails work. Any problem shows up in the log.
function sendTestEmail() {
  if (!TEST_EMAIL) throw new Error('Put your address in TEST_EMAIL near the top of this file first.');
  MailApp.sendEmail({to: TEST_EMAIL, name: COUPLE, subject: 'Wedding site test', body: 'Emails from the wedding site work.'});
  console.log('Sent to ' + TEST_EMAIL + '. Emails left today: ' + MailApp.getRemainingDailyQuota());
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

  if (p.action === 'submit') return submit_(invite, p);
  return fail_('Unknown request.');
}

// p.answers is a JSON list with one entry per guest who was filled in:
//   {name, reception, wedding, dietary, contact}  to save an answer (contact is their own email), or
//   {name, email}  to email them the invite
function submit_(invite, p) {
  const answers = JSON.parse(p.answers);
  if (!Array.isArray(answers) || !answers.length) return fail_('Please fill in at least one guest.');
  const yesNo = v => v === 'Yes' || v === 'No';
  const seen = {}, saves = [], emails = [];
  let ownerEmail = '';

  // Check everything first, so a mistake never leaves the RSVP half saved
  for (const a of answers) {
    // A key can only be used for guests on the same invitation
    if (!invite.guests.includes(a.name) || seen[a.name]) return fail_("That guest isn't on this invitation.");
    seen[a.name] = true;
    const email = String(a.email || '').trim();
    if (email) {
      if (!isEmail_(email)) return fail_('Please enter a valid email address for ' + a.name + '.');
      emails.push({name: a.name, email: email});
    } else {
      if (!yesNo(a.wedding) || !yesNo(a.reception)) {
        return fail_('Please answer both the reception and the wedding for ' + a.name + '.');
      }
      const contact = String(a.contact || '').trim();
      if (contact ? !isEmail_(contact) : a.name === invite.guests[0]) {
        return fail_('Please enter a valid email address for ' + a.name + '.');
      }
      if (a.name === invite.guests[0]) ownerEmail = contact;
      saves.push({name: a.name, isAnswer: true,
        fields: [contact, '', a.reception, a.wedding, String(a.dietary || '').slice(0, 500)]});
    }
  }

  writeRsvps_(invite, saves);
  const notSent = [];
  writeRsvps_(invite, emails.map(m => {
    const problem = emailInvite_(invite, m);
    if (problem) notSent.push(m);
    const status = problem ? 'Email failed' : 'Invite emailed';
    return {name: m.name, isAnswer: false, emailNote: problem, fields: [m.email, '', status, status, '']};
  }));

  // When the key owner replies, list everyone else who has no row yet as "No Response"
  if (seen[invite.guests[0]]) {
    writeRsvps_(invite, invite.guests.map(name => ({name: name, isAnswer: false, onlyIfNew: true,
      fields: ['', '', 'No Response', 'No Response', '']})));
  }
  // The RSVP is already saved, so a failed confirmation only leaves a note on the Email cell
  const problem = ownerEmail && emailConfirmation_(invite, ownerEmail);
  if (problem) {
    const owner = readRsvps_().find(r => r.tag === tag_(invite, invite.guests[0]));
    if (owner) tab_('rsvp').getRange(owner.row, 3).setNote('Confirmation not sent. ' + problem);
  }
  return {result: 'success', notSent: notSent.map(m => m.name), confirmed: !!ownerEmail && !problem};
}

function emailInvite_(invite, m) {
  return sendEmail_('invite_' + invite.key + m.name, m.email, m.name + ', your invitation to ' + COUPLE + "'s wedding", [
    'Hi ' + m.name + ',',
    invite.guests[0] + ' passed along your invitation to ' + COUPLE + "'s wedding on Friday, August 20, 2027.",
    'The ceremony is at 2 PM at Saint Gregory the Great Catholic Church in San Diego, followed by a 4 PM reception at Enchanted Hills Estate in Pala.',
    'Please let us know if you can come:\n' + inviteLink_(invite, m.name),
    'We hope to see you there!\n' + COUPLE
  ]);
}

// Sends the key owner a summary of everyone on their invitation, as it now stands in the rsvp tab
function emailConfirmation_(invite, email) {
  const byTag = {};
  readRsvps_().forEach(r => { byTag[r.tag] = r; });
  const summary = invite.guests.map(name => {
    const r = byTag[tag_(invite, name)];
    if (!r || !r.answered) return name + ': ' + (r ? r.wedding : 'No Response');
    return name + ': Wedding ' + r.wedding + ', Reception ' + r.reception + (r.dietary ? ', Dietary: ' + r.dietary : '');
  });
  return sendEmail_('confirm_' + invite.key, email, 'Your RSVP for ' + COUPLE + "'s wedding", [
    'Hi ' + invite.guests[0] + ',',
    'Thank you! We received your RSVP for Friday, August 20, 2027. Here is what we have:',
    summary.join('\n'),
    'If anything changes, you can update it here:\n' + inviteLink_(invite),
    'Thank you,\n' + COUPLE
  ]);
}

function inviteLink_(invite, name) {
  return SITE_URL + '?invite=' + encodeURIComponent(invite.key) +
    (name ? '&guest=' + encodeURIComponent(name) : '') + '#rsvp';
}

// Sends plain text plus a simple HTML version, which spam filters prefer.
// Returns '' if the email was sent, or the reason it wasn't.
function sendEmail_(limitKey, to, subject, paragraphs) {
  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = canon_(limitKey).slice(0, 200);
    const count = Number(cache.get(cacheKey)) || 0;
    if (count >= MAX_EMAILS) throw new Error('Too many emails for this guest. Try again in 6 hours.');
    MailApp.sendEmail({
      to: to,
      name: COUPLE,
      subject: subject,
      body: paragraphs.join('\n\n'),
      htmlBody: paragraphs.map(t => '<p>' + escapeHtml_(t)
        .replace(/https:\/\/\S+/g, url => url.startsWith(escapeHtml_(SITE_URL)) ? '<a href="' + url + '">' + url + '</a>' : url)
        .replace(/\n/g, '<br>') + '</p>').join('')
    });
    cache.put(cacheKey, String(count + 1), 21600);
    return '';
  } catch (err) {
    console.error('Email failed: ' + err);
    return String(err);
  }
}

function escapeHtml_(v) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Each guest has one row. A new answer replaces the old one, but "Invite emailed" never replaces
// an answer, and "No Response" never replaces anything. If an email failed, the reason is a note on the Email cell.
function writeRsvps_(invite, items) {
  if (!items.length) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = tab_('rsvp');
    const old = {};
    readRsvps_().forEach(r => { old[r.tag] = r; });
    const newRows = [], newNotes = [];
    items.forEach(item => {
      const tag = tag_(invite, item.name);
      const prev = old[tag];
      if (prev && (item.onlyIfNew || (prev.answered && !item.isAnswer))) return;
      const fields = item.fields.slice();
      if (!fields[0] && prev) fields[0] = prev.email; // keep the address the invite was sent to
      const row = [new Date(), clean_(item.name)].concat(fields.map(clean_));
      if (prev) {
        sheet.getRange(prev.row, 1, 1, 7).setValues([row]);
        sheet.getRange(prev.row, 3).setNote(item.emailNote || '');
      } else {
        newRows.push(row);
        newNotes.push([tag, item.emailNote || '']);
      }
    });
    if (newRows.length) {
      const start = sheet.getLastRow() + 1;
      const missing = start + newRows.length - 1 - sheet.getMaxRows();
      if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
      sheet.getRange(start, 1, newRows.length, 7).setValues(newRows);
      sheet.getRange(start, 2, newRows.length, 2).setNotes(newNotes);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function readRsvps_() {
  const range = tab_('rsvp').getDataRange();
  const notes = range.getNotes();
  return range.getDisplayValues()
    .map((r, i) => ({row: i + 1, tag: notes[i][1] || '', email: r[2], reception: r[4], wedding: r[5], dietary: r[6],
      answered: r[5] === 'Yes' || r[5] === 'No'}))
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
