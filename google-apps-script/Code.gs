/**
 * Mayonix internships: the server side, for the screening and the interviews.
 * It lives inside your Google Sheet. Questions, answers and marking stay here;
 * the candidate's browser never receives the correct answers.
 *
 * First time: choose "setup" in the toolbar and press Run.
 */
const HEAD = ['Status', 'Name', 'Email', 'Phone', 'College', 'Role', 'Basics', 'Bonus', 'Suggestion',
  'Started', 'Submitted', 'Minutes', 'Late', 'Left page', 'Answers', 'Attempt ID'];
const COL = {}; HEAD.forEach((h, i) => { COL[h] = i; });
const IHEAD = ['ID', 'Version', 'Updated', 'Interviewer', 'Name', 'Contact', 'College', 'Role', 'First role', 'Time',
  'Missing must-haves', 'To confirm', 'Role basics', 'Problem solving', 'Willing to learn', 'Communication',
  'Preferred length', 'Told', 'Decision', 'Finished', 'Notes', 'Device', 'Data'];
const ICOL = {}; IHEAD.forEach((h, i) => { ICOL[h] = i; });
const SETTINGS = [
  ['Opens', '2026-12-25 09:00', 'Candidates can start the screening from this time (India time)'],
  ['Closes', '2026-12-26 08:00', 'Nobody can start after this time. Anyone already started gets their full time'],
  ['Minutes', 20, 'Time allowed for the screening'],
  ['Invite at', 13, 'Basics score, out of 21, that suggests an interview'],
  ['Maybe at', 11, 'Basics score that suggests an interview if time allows'],
  ['Interview date', '2026-12-26', 'Results are due 2 days after this'],
  ['Interviewers', '', 'Google emails that can use the interviewer side, separated by commas'],
  ['Google client ID', '493632464775-dromfb7lrd7nrqqub473iqii60skie3o.apps.googleusercontent.com', 'Must match src/config.js'],
];

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  // Safe to run again: it adds what is missing and never changes what is there.
  const have = ss.getSheetByName('Settings');
  const set = have || ss.insertSheet('Settings');
  if (!have) { set.getRange(1, 1, 1, 3).setValues([['Setting', 'Value', 'What it does']]); set.setFrozenRows(1); }
  const names = set.getDataRange().getValues().map((r) => r[0]);
  SETTINGS.filter((r) => names.indexOf(r[0]) < 0)
    .forEach((r) => set.appendRow(r[0] === 'Interviewers' ? [r[0], Session.getEffectiveUser().getEmail(), r[2]] : r));
  if (!ss.getSheetByName('Questions')) {
    const s = ss.insertSheet('Questions');
    const rows = [['Role', 'No', 'Section', 'Question', 'A', 'B', 'C', 'D', 'Answer']].concat(QUESTIONS);
    // Plain text first, so that answers such as "1 or 2" are not turned into dates.
    s.getRange(1, 1, rows.length, 9).setNumberFormat('@').setValues(rows);
    s.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Results')) {
    const s = ss.insertSheet('Results');
    s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
    s.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Interviews')) {
    const s = ss.insertSheet('Interviews');
    s.getRange(1, 1, 1, IHEAD.length).setValues([IHEAD]);
    s.setFrozenRows(1);
  }
  if (!ss.getSheetByName('Interview questions')) {
    const s = ss.insertSheet('Interview questions');
    const rows = [['Role', 'No', 'Question', 'Listen for']].concat(INTERVIEW_QUESTIONS);
    s.getRange(1, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
    s.setFrozenRows(1);
  }
}

function doGet() {
  return json({ ok: true, message: 'The screening server is running.' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const handler = { config: getConfig, start: start, submit: submit, login: login, logout: logout, load: loadAll, save: saveAll, questions: saveQuestions }[body.action];
    return json(handler ? handler(body) : { error: 'Unknown request.' });
  } catch (err) {
    if (err.refused) return json({ error: err.message, code: err.code });
    console.error(err);
    return json({ busy: true }); // the app waits a moment and tries again
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function refuse(message, code) {
  const err = new Error(message);
  err.refused = true;
  err.code = code;
  throw err;
}
function tab(name) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

function settings() {
  const s = {};
  tab('Settings').getDataRange().getValues().forEach((r) => { s[r[0]] = r[1]; });
  const time = (v) => (v instanceof Date ? v : new Date(String(v).trim().replace(' ', 'T') + ':00+05:30')).getTime();
  return { from: time(s.Opens), until: time(s.Closes), minutes: Number(s.Minutes), invite: Number(s['Invite at']), maybe: Number(s['Maybe at']),
    date: s['Interview date'] instanceof Date ? Utilities.formatDate(s['Interview date'], 'Asia/Kolkata', 'yyyy-MM-dd') : String(s['Interview date']),
    interviewers: String(s.Interviewers || '').toLowerCase().split(/[,;\s]+/).filter(String), client: String(s['Google client ID']).trim() };
}

function questions() {
  const out = [];
  tab('Questions').getDataRange().getDisplayValues().slice(1).forEach((r) => {
    if (r[0] && r[3]) out.push({ role: r[0], id: r[1], bonus: r[2] === 'Bonus', text: r[3], options: r.slice(4, 8), answer: 'ABCD'.indexOf(r[8].trim().toUpperCase()) });
  });
  return out;
}

function getConfig() {
  const s = settings(), now = Date.now();
  return { state: now < s.from ? 'before' : now < s.until ? 'open' : 'after', from: s.from, minutes: s.minutes, roles: [...new Set(questions().map((q) => q.role))] };
}

/** Asks Google who the token belongs to. The email is never taken from the browser. */
function whoIs(token, client) {
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(token || '')), { muteHttpExceptions: true });
  if (res.getResponseCode() >= 500) throw new Error('Google sign-in check is unavailable');
  const t = res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : {};
  if (t.aud !== client || !/^(https:\/\/)?accounts\.google\.com$/.test(t.iss) || Number(t.exp) * 1000 < Date.now() || String(t.email_verified) !== 'true') {
    refuse('Your sign-in has expired. Reload the page and sign in again.');
  }
  return { email: t.email.toLowerCase(), name: t.name || t.email };
}

// Stored with a leading apostrophe so the sheet keeps it as text and never runs it as a formula.
const text = (v, max) => "'" + String(v || '').trim().slice(0, max);

function locked(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const out = work();
    SpreadsheetApp.flush();
    return out;
  } finally {
    lock.releaseLock();
  }
}
function findRow(column, value) {
  const rows = tab('Results').getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) if (String(rows[i][COL[column]]) === value) return { no: i + 1, values: rows[i] };
  return null;
}

function start(body) {
  const s = settings(), who = whoIs(body.token, s.client), all = questions();
  return locked(() => {
    const now = Date.now();
    let row = findRow('Email', who.email), id, role, started;
    if (row) {
      if (row.values[COL.Status] === 'Submitted') refuse('You have already taken the screening. Please contact Mayonix if you think this is a mistake.');
      id = String(row.values[COL['Attempt ID']]);
      role = row.values[COL.Role];
      started = new Date(row.values[COL.Started]).getTime();
      if (now > started + s.minutes * 60000) refuse('Your time has run out. If your answers are still open in another tab or browser, send them from there.');
    } else {
      if (now < s.from || now >= s.until) refuse('The screening is not open now.');
      role = body.role;
      if (!all.some((q) => q.role === role)) refuse('Please choose a role.');
      if (!String(body.phone || '').trim() || !String(body.college || '').trim()) refuse('Please fill in your college and phone.');
      id = Utilities.getUuid();
      started = now;
      const r = HEAD.map(() => '');
      r[COL.Status] = 'Started';
      r[COL.Name] = text(who.name, 100);
      r[COL.Email] = text(who.email, 200);
      r[COL.Phone] = text(body.phone, 20);
      r[COL.College] = text(body.college, 120);
      r[COL.Role] = role;
      r[COL.Started] = new Date(now);
      r[COL['Attempt ID']] = id;
      tab('Results').appendRow(r);
    }
    return { attemptId: id, name: who.name, role: role, now: now, deadline: started + s.minutes * 60000, questions: paper(all.filter((q) => q.role === role), id) };
  });
}

/** The questions without the answers, in an order that is different for each candidate. */
function paper(list, id) {
  let seed = 0;
  for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const show = (q) => {
    const o = q.options.map((t, key) => ({ key: key, text: t })).filter((x) => x.text !== '');
    return { id: q.id, bonus: q.bonus, text: q.text, options: o.some((x) => /\d/.test(x.text)) || o.length < 4 ? o : shuffle(o) };
  };
  return shuffle(list.filter((q) => !q.bonus)).concat(shuffle(list.filter((q) => q.bonus))).map(show);
}

function submit(body) {
  const s = settings(), all = questions(), given = body.answers || {};
  return locked(() => {
    const row = findRow('Attempt ID', String(body.attemptId || ''));
    if (!row || !body.attemptId) refuse('We could not find your attempt. Please contact Mayonix.');
    if (row.values[COL.Status] === 'Submitted') return { ok: true }; // a repeat after a lost reply
    const now = Date.now(), started = new Date(row.values[COL.Started]).getTime();
    let basics = 0, bonus = 0;
    const detail = all.filter((q) => q.role === row.values[COL.Role]).map((q) => {
      const a = given[q.id], picked = Number.isInteger(a) && a >= 0 && a < 4 ? a : -1, right = picked === q.answer && picked >= 0;
      if (right) q.bonus ? bonus++ : basics++;
      return q.id + ':' + (picked < 0 ? '-' : 'ABCD'[picked]) + (right ? ' ok' : ' x');
    });
    const late = Math.ceil((now - started) / 60000 - s.minutes - 0.5); // half a minute is allowed for sending
    const r = row.values.slice();
    r[COL.Status] = 'Submitted';
    r[COL.Basics] = basics;
    r[COL.Bonus] = bonus;
    r[COL.Suggestion] = basics >= s.invite ? 'Invite' : basics >= s.maybe ? 'Invite if time allows' : 'Consider another role';
    r[COL.Submitted] = new Date(now);
    r[COL.Minutes] = Math.round((now - started) / 6000) / 10;
    r[COL.Late] = late > 0 ? late + ' min late' : '';
    r[COL['Left page']] = Math.max(0, Math.min(999, Math.floor(Number(body.left) || 0)));
    r[COL.Answers] = detail.join(', ');
    // Write only the result columns, so the details typed by the candidate are left as they are.
    const sheet = tab('Results');
    sheet.getRange(row.no, 1).setValue(r[COL.Status]);
    sheet.getRange(row.no, COL.Basics + 1, 1, 3).setValues([[r[COL.Basics], r[COL.Bonus], r[COL.Suggestion]]]);
    sheet.getRange(row.no, COL.Submitted + 1, 1, 5).setValues([[r[COL.Submitted], r[COL.Minutes], r[COL.Late], r[COL['Left page']], r[COL.Answers]]]);
    return { ok: true };
  });
}

/* ---------- Interviewers ---------- */

/** Signs in an interviewer for 12 hours. Only emails in the Settings tab are let in. */
function login(body) {
  const s = settings(), who = whoIs(body.token, s.client);
  if (s.interviewers.indexOf(who.email) < 0) refuse(who.email + ' is not on the interviewer list. Add it to Interviewers in the Settings tab.');
  const store = PropertiesService.getScriptProperties(), all = store.getProperties(), now = Date.now();
  Object.keys(all).forEach((k) => { if (k.indexOf('session:') === 0 && JSON.parse(all[k]).until < now) store.deleteProperty(k); });
  const session = Utilities.getUuid() + Utilities.getUuid();
  store.setProperty('session:' + session, JSON.stringify({ email: who.email, name: who.name, until: now + 12 * 3600000 }));
  return { session: session, email: who.email, name: who.name };
}
function logout(body) {
  PropertiesService.getScriptProperties().deleteProperty('session:' + String(body.session));
  return { ok: true };
}
/** Every interviewer request passes through here first. */
function interviewer(body, s) {
  const saved = body.session && PropertiesService.getScriptProperties().getProperty('session:' + String(body.session));
  const who = saved ? JSON.parse(saved) : null;
  if (!who || who.until < Date.now() || s.interviewers.indexOf(who.email) < 0) refuse('Please sign in again.', 'signin');
  return who;
}

function loadAll(body) {
  const s = settings();
  interviewer(body, s);
  const bank = {};
  questions().forEach((q) => { bank[q.role + '|' + q.id] = q; });
  const people = tab('Results').getDataRange().getValues().slice(1).filter((r) => r[COL.Status] === 'Submitted').map((r) => ({
    id: String(r[COL['Attempt ID']]), name: String(r[COL.Name]), contact: [r[COL.Phone], r[COL.Email]].join(', '), college: String(r[COL.College]), role: r[COL.Role],
    screening: {
      basics: r[COL.Basics], bonus: r[COL.Bonus], suggestion: r[COL.Suggestion], late: r[COL.Late], left: r[COL['Left page']],
      // "7:C x" means question 7, answered C, wrong. "7:- x" means left blank.
      missed: String(r[COL.Answers]).split(', ').filter((a) => / x$/.test(a)).map((a) => {
        const m = /^(\d+):(.) x$/.exec(a), q = m && bank[r[COL.Role] + '|' + m[1]];
        return q && { text: q.text, picked: m[2] === '-' ? '' : q.options['ABCD'.indexOf(m[2])], right: q.options[q.answer] };
      }).filter(Boolean),
    },
  }));
  const records = tab('Interviews').getDataRange().getValues().slice(1).filter((r) => r[0]).map(record);
  const ask = {};
  tab('Interview questions').getDataRange().getDisplayValues().slice(1).forEach((r) => { if (r[0]) (ask[r[0]] = ask[r[0]] || []).push([r[2], r[3]]); });
  return { people: people, records: records, questions: ask, date: s.date };
}
function record(r) {
  return { id: String(r[ICOL.ID]), rev: Number(r[ICOL.Version]), by: String(r[ICOL.Interviewer]), data: JSON.parse(r[ICOL.Data]) };
}

/**
 * Saves interviews. If someone else saved the same candidate since this browser last
 * read it, nothing is overwritten: their version is sent back and the app asks which to keep.
 */
function saveAll(body) {
  const who = interviewer(body, settings());
  const device = String(body.device || '').slice(0, 60);
  const list = (Array.isArray(body.records) ? body.records : []).slice(0, 300).filter((x) => x && /^[\w-]{1,80}$/.test(x.id) && x.data);
  return locked(() => {
    const sheet = tab('Interviews'), rows = sheet.getDataRange().getValues(), at = {}, fresh = [];
    rows.forEach((r, i) => { if (i) at[r[0]] = i; });
    const saved = list.map((x) => {
      const i = at[x.id], old = i === undefined ? null : rows[i];
      if (old && Number(old[ICOL.Version]) !== Number(x.rev) && old[ICOL.Device] !== device) return Object.assign({ conflict: true }, record(old));
      const rev = (old ? Number(old[ICOL.Version]) : 0) + 1, d = x.data, t = d.ratings || {}, sum = x.summary || [];
      const row = [x.id, rev, new Date(), text(who.name, 100), text(d.name, 80), text(d.contact, 240), text(d.college, 120), text(d.role, 30), text(d.from, 30), text(d.time, 5),
        text(sum[0], 400), text(sum[1], 400), t.basics || '', t.solving || '', t.learning || '', t.comms || '',
        d.months ? d.months + ' months' : '', text(sum[2], 200), text(d.decision, 10), d.removed ? 'Removed' : d.done ? 'Yes' : 'No', text(d.notes, 10000), device, JSON.stringify(d)];
      if (old) sheet.getRange(i + 1, 1, 1, row.length).setValues([row]); else fresh.push(row);
      return { id: x.id, rev: rev };
    });
    if (fresh.length) sheet.getRange(rows.length + 1, 1, fresh.length, IHEAD.length).setValues(fresh);
    return { saved: saved };
  });
}

function saveQuestions(body) {
  interviewer(body, settings());
  return locked(() => {
    const sheet = tab('Interview questions'), rows = sheet.getDataRange().getDisplayValues();
    let n = 0;
    rows.forEach((r, i) => {
      const q = i && r[0] === body.role && body.list[n++];
      if (q) sheet.getRange(i + 1, 3, 1, 2).setValues([[text(q[0], 500), text(q[1], 500)]]);
    });
    return { ok: true };
  });
}
