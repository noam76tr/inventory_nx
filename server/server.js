/* Inventory server, without dependencies (Node.js 18 or later). See server/README.en.md. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { TYPES, apply, capital, samePerson } = require('../sync.js'), transfer = require('../transfer.js');
const { ask, protect, matches, code, MIN } = require('./passwords.js'), problem = require('./sources/problem.js');

const env = process.env, ROOT = path.join(__dirname, '..');
const PORT = Number(env.PORT || 3000), HOST = env.HOST || '127.0.0.1', DATA = env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'inventory.json'), DEFAULT_ID = 'INV-2026-12-08';
const MAX_BODY = 5e6, MAX_IMPORT = 60e6, SESSION_MS = 12 * 3600e3;
const MINUTE = Number(env.MINUTE_MS) || 60e3; // Shortened only by the tests.
const source = require('./catalog_source.js')({ folder: env.CATALOG_DIR || path.join(DATA, 'catalogue'), secrets: path.join(DATA, 'identifiants.json') });
const BACKUPS = env.BACKUP_DIR || path.join(DATA, 'sauvegardes'), KEPT = 30;
// Only these files are public.
const PAGES = Object.fromEntries(['index.html', 'settings_multilingue.html', 'style_statut_titre.css', 'settings.css', 'users.css', 'i18n.js', 'popup.js', 'session.js', 'settings_sessions.js', 'transfer.js', 'settings_backup.js',
  'sync.js', 'store.js', 'excel.js', 'excel_files.js', 'backup.js', 'shared_users.js', 'settings_transfer.js', 'theme.js', 'inventories.js', 'settings_inventories.js', 'catalog_csv.js', 'catalog.js', 'article_picker.js', 'settings_source.js', 'camera.js', 'zxing.min.js', 'settings_catalog.js', 'users.js', 'appV1_2_corrige.js', 'settings_multilingue.js', 'settings_users.js'].map(name => ['/' + name, name]));
PAGES['/'] = 'index.html';
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

/* ---- Data */
let db;
function save(next) { // Write next to it, then rename: never a half-written file.
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(FILE + '.tmp', FILE);
  db = next;
}
async function prepare() {
  fs.mkdirSync(DATA, { recursive: true });
  if (fs.existsSync(FILE)) { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); return; }
  const password = env.ADMIN_PASSWORD || await ask('Premier demarrage. Choisissez le mot de passe administrateur / First start. Choose the administrator password');
  if (password.length < MIN) { console.error(`Premier demarrage : definir ADMIN_PASSWORD (${MIN} caracteres minimum). / First start: set ADMIN_PASSWORD (at least ${MIN} characters).`); process.exit(1); }
  save({ admin: protect(password), settings: {}, users: [], inventories: {} });
}

/* ---- Automatic backup: one copy per day, read again after writing. The last 30 are kept. */
let backup = { last: '', failed: false };
const DAILY = /^inventory_\d{4}-\d{2}-\d{2}\.json$/;
const day = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
function copyTo(name) {
  fs.mkdirSync(BACKUPS, { recursive: true });
  const file = path.join(BACKUPS, name), content = JSON.stringify(db);
  fs.writeFileSync(file + '.tmp', content, { mode: 0o600 });
  if (fs.readFileSync(file + '.tmp', 'utf8') !== content) throw new Error('copy differs');
  fs.renameSync(file + '.tmp', file);
}
function daily() {
  try {
    const name = `inventory_${day()}.json`;
    if (!fs.existsSync(path.join(BACKUPS, name))) copyTo(name);
    const files = fs.readdirSync(BACKUPS).filter(file => DAILY.test(file)).sort();
    for (const file of files.slice(0, -KEPT)) fs.unlinkSync(path.join(BACKUPS, file));
    backup = { last: day(), count: Math.min(files.length, KEPT), failed: false };
  } catch (error) { console.error('Sauvegarde automatique impossible / Automatic backup failed:', error.message); backup = { ...backup, failed: true }; }
}

/* ---- Rules */
class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }
const list = () => db.list || { current: DEFAULT_ID, items: [{ id: DEFAULT_ID, name: '', status: 'open' }] };
const mayEnter = user => user.active && (db.settings.entryAccess !== 'leaders' || user.role === 'leader');
const RIGHTS = ['users', 'inventories', 'catalog']; // Rights given by the administrator to a team leader.
const rightsOf = user => user.role === 'leader' && Array.isArray(user.rights) ? RIGHTS.filter(right => user.rights.includes(right)) : [];
const withRights = user => rightsOf(user).length ? { rights: rightsOf(user) } : {};
const publicUser = user => ({ first: user.first, last: user.last, login: user.login, role: user.role, active: user.active, ...withRights(user) });
// Two people can manage the same list: refuse a request made from an old version.
const revision = name => db.revisions?.[name] || 0;
const fresh = (value, now) => { if (value !== undefined && value !== now) throw new Refused(409, 'changed'); };
const next = name => ({ revisions: { ...db.revisions, [name]: revision(name) + 1 } });
const text = (value, max) => { if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Refused(400, 'invalid'); return value.trim(); };
const article = value => text(value, 200).toUpperCase();
const type = value => { if (!TYPES.includes(value)) throw new Refused(400, 'invalid'); return value; };
const plain = value => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Refused(400, 'invalid'); return value; };
const catalog = () => db.catalog || { mode: 'warn', items: [], revision: 0 };
const managed = () => Boolean(db.source && db.source.kind !== 'local');
function checkCatalog(value) {
  if (!['warn', 'block', 'off'].includes(value.mode) || !Array.isArray(value.items) || value.items.length > 50000) throw new Refused(400, 'invalid');
  const optional = (field, max) => { if (typeof field !== 'string' || field.length > max) throw new Refused(400, 'invalid'); return field.trim(); };
  const items = value.items.map(item => ({ article: article(plain(item).article), name: optional(item.name, 200), barcode: optional(item.barcode, 100).toUpperCase(), ...(item.inactive === true ? { inactive: true } : {}) }));
  if (new Set(items.map(item => item.article)).size !== items.length) throw new Refused(400, 'duplicate');
  // Filled from another source: only the mode can be changed by hand.
  if (managed() && !transfer.same(items, catalog().items)) throw new Refused(409, 'managed');
  return { mode: value.mode, items, revision: catalog().revision + 1 };
}
function checkOps(ops, login, rows) {
  if (!Array.isArray(ops) || ops.length > 50000) throw new Refused(400, 'invalid');
  const { mode, items } = catalog(), known = mode === 'block' && items.length ? new Set(items.map(item => item.article)) : null;
  const listed = value => { const name = article(value); if (known && !known.has(name)) throw new Refused(409, 'catalog'); return name; };
  const now = new Date().toISOString(); // The author and the time come from the server, never from the browser.
  return ops.map(item => {
    const op = plain(item);
    if (op.op === 'remove') return { op: 'remove', id: text(op.id, 80) };
    if (op.op === 'add') {
      const row = plain(op.row);
      if (!Number.isSafeInteger(row.quantity) || row.quantity < 1) throw new Refused(400, 'invalid');
      return { op: 'add', row: { article: listed(row.article), quantity: row.quantity, type: type(row.type), clientRowId: text(row.clientRowId, 80), created: now, createdBy: login } };
    }
    if (op.op !== 'change' || !Number.isSafeInteger(op.delta)) throw new Refused(400, 'invalid');
    return { op: 'change', id: text(op.id, 80), delta: op.delta, ...(op.article === undefined ? {} : { article: rows.some(row => row.clientRowId === op.id && row.article === op.article) ? op.article : listed(op.article), type: type(op.type) }), modified: now, modifiedBy: login };
  });
}
// A team leader manages plain users: the leaders, their roles and their rights stay exactly the same.
function onlyPlainUsers(users) {
  const leaders = list => JSON.stringify(list.filter(user => user.role === 'leader').map(publicUser).sort((a, b) => a.login < b.login ? -1 : 1));
  const wasLeader = new Set(db.users.filter(user => user.role === 'leader').map(user => user.login));
  if (leaders(users) !== leaders(checkUsers(db.users)) || users.some(user => user.role !== 'leader' && wasLeader.has(user.login))) throw new Refused(403, 'rights');
  return users;
}
// They create and configure inventories, without deleting any.
function onlyAdded(value) {
  for (const old of list().items) if (!value.items.some(item => item.id === old.id && item.tab === old.tab)) throw new Refused(403, 'rights');
  const known = new Set(list().items.map(item => item.id));
  if (value.items.some(item => item.tab !== undefined && !known.has(item.id))) throw new Refused(403, 'rights');
  return value;
}
function checkUsers(list) {
  if (!Array.isArray(list) || list.length > 2000) throw new Refused(400, 'invalid');
  const users = list.map(item => {
    const user = plain(item), login = text(user.login, 130);
    if (!/^[\p{L}\p{N}-]+\.[\p{L}\p{N}-]+$/u.test(login) || login !== login.toLowerCase()) throw new Refused(400, 'invalid');
    return { first: capital(text(user.first, 60)), last: capital(text(user.last, 60)), login, role: user.role === 'leader' ? 'leader' : 'user', active: user.active === true, ...withRights(user) };
  });
  if (new Set(users.map(user => user.login)).size !== users.length) throw new Refused(400, 'duplicate');
  return users;
}
function checkSettings(values) {
  const entries = Object.entries(plain(values));
  if (entries.length > 100 || entries.some(([, value]) => !(typeof value === 'boolean' || (typeof value === 'string' && value.length <= 2000)))) throw new Refused(400, 'invalid');
  const { idleMinutes } = values;
  if (idleMinutes !== undefined && !(/^\d+$/.test(idleMinutes) && Number(idleMinutes) >= 2 && Number(idleMinutes) <= 720)) throw new Refused(400, 'invalid');
  return Object.fromEntries(entries);
}

function checkList(value) {
  if (!Array.isArray(value.items) || !value.items.length || value.items.length > 2000) throw new Refused(400, 'invalid');
  const items = value.items.map(item => {
    const { id, name = '', status, tab, lang } = plain(item);
    if (typeof name !== 'string' || name.length > 120 || !['open', 'closed', 'archived'].includes(status)) throw new Refused(400, 'invalid');
    return { id: text(id, 80), name, status, ...(tab === undefined ? {} : { tab: text(tab, 80) }), ...(lang === 'fr' ? { lang } : {}) };
  });
  const ids = new Set(items.map(item => item.id));
  // A tab has one language, locked once it holds items. A continuation always takes that of its tab.
  const tabs = new Map(items.filter(item => !item.tab).map(item => [item.id, item])), tongue = item => (tabs.get(item.tab) || item).lang;
  for (const item of items) if (tongue(item)) item.lang = tongue(item); else delete item.lang;
  for (const old of list().items) {
    if (!db.inventories[old.id]?.length) continue;
    const now = items.find(item => item.id === old.id), root = list().items.find(item => item.id === old.tab) || old;
    if (now && now.lang !== root.lang) throw new Refused(409, 'language');
  }
  if (ids.size !== items.length || ids.has('__proto__') || !ids.has(value.current)) throw new Refused(400, 'invalid');
  // An inventory that holds items cannot disappear.
  if (Object.entries(db.inventories).some(([id, rows]) => rows.length && !ids.has(id))) throw new Refused(409, 'not-empty');
  return { current: value.current, items };
}

/* ---- Passwords: only hashed, apart from the list of users. temporary: temporary code, to be changed. */
const secretOf = login => db.passwords && Object.hasOwn(db.passwords, login) ? db.passwords[login] : null;
const passwordStates = () => Object.fromEntries(db.users.map(({ login }) => [login, !secretOf(login) ? 'none' : secretOf(login).temporary ? 'temporary' : 'chosen']));
const NOBODY = protect(code()); // Same response time for an unknown login.
const strong = value => { if (typeof value !== 'string' || value.length < MIN || value.length > 200) throw new Refused(400, 'weak'); return value; };
// Language chosen by each person; ADMIN: administrator without a user login (a login always contains a dot).
const ADMIN = 'admin', languageOf = login => db.languages && Object.hasOwn(db.languages, login) ? db.languages[login] : '';
// The password and the language follow the person whose login changes; they disappear with them.
function follow(users) {
  const passwords = {}, languages = {}, logins = new Set(users.map(user => user.login)), before = new Set(db.users.map(user => user.login));
  for (const user of users) {
    const old = before.has(user.login) ? user : db.users.find(item => !logins.has(item.login) && samePerson(item, user));
    if (old && secretOf(old.login)) passwords[user.login] = secretOf(old.login);
    if (old && languageOf(old.login)) languages[user.login] = languageOf(old.login);
    if (old && old.login !== user.login) for (const session of sessions.values()) if (session.login === old.login) session.login = user.login;
  }
  if (languageOf(ADMIN)) languages[ADMIN] = languageOf(ADMIN);
  return { passwords, languages };
}

/* ---- Sessions: in memory, lost on restart. One cookie per browser, so one session for all its tabs.
   seen: last sign of life. active: last action of the person. ended: why a session was closed. */
const sessions = new Map(), ended = new Map(), failures = new Map();
const SILENT = 2 * MINUTE;
const idleLimit = () => (Number(db.settings.idleMinutes) || 30) * MINUTE;
const alive = session => Date.now() - session.seen < SILENT;
function end(session, reason) {
  sessions.delete(session.token);
  ended.set(session.token, { reason, login: session.login || '', at: Date.now(), until: Date.now() + SESSION_MS });
}
function sweep() {
  const now = Date.now();
  for (const session of [...sessions.values()]) {
    if (session.until < now) end(session, 'expired');
    else if (now - session.active >= idleLimit()) end(session, 'idle');
  }
  for (const map of [failures, ended]) for (const [key, value] of map) if (value.until < now) map.delete(key);
}
const tokenOf = request => /(?:^|;\s*)inventory=([a-f0-9]{64})/.exec(request.headers.cookie || '')?.[1];
function sessionOf(request) { sweep(); return sessions.get(tokenOf(request)) || null; }
function openSession(request, response, change) {
  const old = sessionOf(request), left = { login: old?.login, admin: old?.admin, ...change }, token = crypto.randomBytes(32).toString('hex'), now = Date.now();
  if (old) sessions.delete(old.token);
  if (!left.login && !left.admin) { response.setHeader('Set-Cookie', 'inventory=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return; }
  sessions.set(token, { ...left, token, id: crypto.randomBytes(8).toString('hex'), since: now, seen: now, active: now, until: now + SESSION_MS, device: deviceOf(request) });
  response.setHeader('Set-Cookie', `inventory=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${env.SECURE_COOKIE === 'true' ? '; Secure' : ''}`);
}
function deviceOf(request) {
  const agent = String(request.headers['user-agent'] || '');
  const find = pairs => pairs.find(([pattern]) => pattern.test(agent))?.[1] || '';
  return [find([[/Edg/, 'Edge'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]), find([[/Android/, 'Android'], [/iPhone|iPad/, 'iPhone / iPad'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']])].filter(Boolean).join(' · ');
}
// One session per account. Another active one is closed only if the person agrees (force).
function only(request, mine, force) {
  const own = sessionOf(request)?.token, others = [...sessions.values()].filter(session => session.token !== own && mine(session));
  if (!force && others.some(alive)) throw new Refused(409, 'elsewhere');
  for (const session of others) end(session, 'replaced');
}
function limited(request) { // 10 failures per address and per 5 minutes.
  const key = request.socket.remoteAddress, entry = failures.get(key);
  if (entry && entry.until > Date.now() && entry.count >= 10) throw new Refused(429, 'wait');
  return () => failures.set(key, { count: (entry && entry.until > Date.now() ? entry.count : 0) + 1, until: Date.now() + 300e3 });
}

/* ---- Transfer from a browser */
const stamp = () => crypto.createHash('sha256').update(JSON.stringify([list(), db.inventories, catalog(), db.users, db.settings])).digest('hex');
function transferPlan(body) {
  let file;
  try { file = transfer.read(body.file); } catch (error) { throw new Refused(400, error.message === 'damaged' ? 'damaged' : 'not-backup'); }
  if (managed()) file.data.catalog = { mode: catalog().mode, items: [] }; // The other source stays the reference.
  const state = { list: list(), untouched: !db.list, inventories: db.inventories, imported: db.imported, catalog: catalog(), users: db.users, settings: db.settings };
  return { ...transfer.plan(state, file, plain(body.choices || {})), file };
}

/* ---- Catalogue from another source: read-only, quantities and inventories are never touched. */
let reading = false, waiting = null; // waiting: changes shown to a person, to be confirmed.
const HOUR = 60 * MINUTE, PREVIEW_MS = 30 * 60e3;
const sourceNow = () => db.source || { kind: 'local', every: 0 };
function publicSource(all) {
  const { kind, every, ...rest } = sourceNow(), state = { kind, every, last: db.sourceState?.last || null, good: db.sourceState?.good || '', stopped: Boolean(db.sourceState?.stopped), approved: Boolean(db.sourceState?.approved) };
  if (!all) return state;
  let stored = null, broken = false;
  try { stored = kind !== 'local' && source.secretFor(kind, rest[kind]); } catch { broken = true; }
  return { ...state, ...rest, stored: Boolean(stored), user: stored?.user || '', broken, folder: source.folder };
}
const countedItems = () => new Set(Object.values(db.inventories).flat().map(row => row.article));
function saveState(change) { save({ ...db, sourceState: { ...db.sourceState, ...change } }); }
// mode: 'preview' shows, 'apply' saves unless a person must look first, 'approve' saves what was shown (id).
async function synchronise(mode, by, id) {
  const config = sourceNow(), identity = source.identity(config);
  if (config.kind === 'local') throw new Refused(409, 'local');
  if (reading) throw new Refused(409, 'busy');
  reading = true;
  try {
    let incoming;
    if (mode === 'approve') {
      if (!waiting || waiting.id !== id || waiting.identity !== identity || waiting.until < Date.now() || waiting.revision !== catalog().revision) throw new Refused(409, 'changed');
      incoming = waiting.incoming;
    } else incoming = await source.read(config);
    if (source.identity(sourceNow()) !== identity) throw new Refused(409, 'changed'); // Settings changed while reading.
    const found = source.compare(catalog().items, incoming.items, countedItems()), report = { ...found.report, skipped: incoming.skipped };
    const review = found.many || !db.sourceState?.approved;
    if (mode === 'preview' || (mode === 'apply' && review && !(found.same && db.sourceState?.approved))) {
      waiting = { id: crypto.randomBytes(8).toString('hex'), identity, incoming, until: Date.now() + PREVIEW_MS, revision: catalog().revision };
      if (mode === 'apply') saveState({ last: { at: new Date().toISOString(), by, ok: false, error: 'review' } });
      return { review: true, many: found.many, id: waiting.id, report };
    }
    waiting = null;
    const at = new Date().toISOString(), { samples, ...numbers } = report;
    save({ ...db, ...(found.same ? {} : { catalog: { mode: catalog().mode, items: found.items, revision: catalog().revision + 1 } }),
      sourceState: { approved: true, stopped: false, good: at, last: { at, by, ok: true, ...numbers } } });
    return { report: numbers };
  } catch (error) {
    if (!problem.is(error)) throw error;
    // The last catalogue is kept. Refused credentials stop the automatic mode: Priority locks an account after 3 attempts.
    saveState({ last: { at: new Date().toISOString(), by, ok: false, error: error.message }, ...(['credentials', 'forbidden', 'no-credentials'].includes(error.message) ? { stopped: true } : {}) });
    throw new Refused(502, error.message);
  } finally { reading = false; }
}
function automatic() {
  const { every, kind } = sourceNow(), state = db.sourceState || {};
  if (kind === 'local' || !every || !state.approved || state.stopped || reading) return;
  if (state.last && Date.now() - Date.parse(state.last.at) < every * HOUR) return;
  synchronise('apply', 'auto').then(() => {}, error => console.error('Catalogue :', error instanceof Refused ? error.message : error)); // The code only: no address, no credentials.
}
const sourceProblem = error => { throw problem.is(error) ? new Refused(400, error.message) : error; };

/* ---- API */
const routes = {
  'POST sign-in'({ body, request, response }) {
    const fail = limited(request), given = String(body.password || '').slice(0, 200);
    const user = db.users.find(item => item.active && item.login === String(body.login || '')), secret = user && secretOf(user.login);
    if (!matches(given, secret || NOBODY) || !secret) { fail(); throw new Refused(401, 'unknown'); } // Does not say whether the login exists.
    if (!mayEnter(user)) throw new Refused(403, 'leaders');
    if (secret.temporary) {
      if (body.newPassword === undefined) throw new Refused(403, 'new-password');
      if (strong(body.newPassword) === given) throw new Refused(400, 'same-password');
    }
    only(request, session => session.login === user.login, body.force === true);
    if (secret.temporary) save({ ...db, passwords: { ...db.passwords, [user.login]: protect(body.newPassword) } });
    openSession(request, response, { login: user.login, admin: false });
    return { login: user.login };
  },
  'POST sign-out'({ request, response }) { openSession(request, response, { login: null, admin: false }); return {}; },
  'POST admin/sign-in'({ body, request, response }) {
    const fail = limited(request);
    if (!matches(String(body.password || '').slice(0, 200), db.admin)) { fail(); throw new Refused(401, 'password'); }
    only(request, session => session.admin, body.force === true);
    openSession(request, response, { admin: true });
    return {};
  },
  'POST admin/sign-out'({ request, response }) { openSession(request, response, { admin: false }); return {}; },
  // Sign of life of a page. idle: time since the last action in this page.
  'POST alive'({ body, session, known }) {
    known();
    if (Number.isFinite(body.idle) && body.idle !== null) session.active = Math.max(session.active, Date.now() - Math.max(0, body.idle));
    return { left: session.active + idleLimit() - Date.now() };
  },
  'PUT language'({ body, session, known }) {
    known();
    if (!['fr', 'en'].includes(body.language)) throw new Refused(400, 'invalid');
    save({ ...db, languages: { ...db.languages, [session.login || ADMIN]: body.language } });
    return {};
  },
  'GET sessions'({ session, admin }) {
    admin();
    const now = Date.now();
    return { sessions: [...sessions.values()].filter(item => alive(item) && (item.admin || db.users.some(user => user.login === item.login && mayEnter(user))))
      .map(item => ({ id: item.id, login: item.login || '', admin: Boolean(item.admin), device: item.device, since: item.since, idle: now - item.active, mine: item === session })) };
  },
  'POST sessions/end'({ body, admin, session }) {
    admin();
    const target = [...sessions.values()].find(item => item.id === body.id);
    if (target && target !== session) end(target, 'kicked');
    return {};
  },
  // Temporary code: shown once to the person who asks for it, stored hashed.
  'POST users/password'({ body, may }) {
    const all = may('users'), user = db.users.find(item => item.login === body.login);
    if (!user) throw new Refused(404, 'unknown');
    if (!all && user.role === 'leader') throw new Refused(403, 'rights');
    const value = code();
    save({ ...db, passwords: { ...db.passwords, [user.login]: { ...protect(value), temporary: true } } });
    for (const session of [...sessions.values()]) if (session.login === user.login) end(session, 'reset');
    return { code: value, passwords: passwordStates() };
  },
  // Full backup of a PC: preview of the differences, then import if nothing changed in the meantime.
  'POST transfer/preview'({ body, admin }) { admin(); const { report } = transferPlan(body); return { report, stamp: stamp() }; },
  'POST transfer/import'({ body, admin }) {
    admin();
    if (body.stamp !== stamp()) throw new Refused(409, 'changed');
    const { next: value, report, file } = transferPlan(body);
    const checked = checkList(value.list); // No filled inventory may disappear.
    const now = new Date();
    try { copyTo(`avant_import_${day(now)}_${String(now.getTime())}.json`); } catch (error) { console.error(error); throw new Refused(500, 'backup'); }
    save({ ...db, list: checked, inventories: value.inventories, imported: value.imported, users: checkUsers(value.users), settings: checkSettings(value.settings),
      catalog: { mode: value.catalog.mode, items: value.catalog.items, revision: catalog().revision + 1 }, revisions: { ...db.revisions, users: revision('users') + 1, list: revision('list') + 1 },
      transfers: [...(db.transfers || []), { device: file.device, saved: file.saved, at: now.toISOString(), counts: report.file }].slice(-200) });
    // Check: read the server file again, not the memory.
    const disk = JSON.parse(fs.readFileSync(FILE, 'utf8')), after = transfer.counts(disk);
    const exact = report.lists.filter(line => line.state === 'new').every(line => transfer.same(disk.inventories[line.id] || [], value.inventories[line.id] || []));
    return { report, after, correct: exact && transfer.same(after, report.expected) };
  },
  'PUT admin/password'({ body, admin }) {
    admin();
    save({ ...db, admin: protect(strong(body.password)) });
    return {};
  },
  'PUT settings'({ body, admin }) { admin(); save({ ...db, settings: checkSettings(body) }); return {}; },
  'PUT users'({ body, may }) {
    const all = may('users'); fresh(body.revision, revision('users'));
    const users = checkUsers(body.users);
    if (!all) onlyPlainUsers(users);
    save({ ...db, users, ...follow(users), ...next('users') });
    for (const session of [...sessions.values()]) if (session.login && !users.some(user => user.login === session.login && user.active)) end(session, 'off');
    return { revision: revision('users'), passwords: passwordStates() };
  },
  'PUT catalog'({ body, may }) {
    may('catalog'); fresh(body.revision, catalog().revision);
    save({ ...db, catalog: checkCatalog(body) });
    return { revision: catalog().revision };
  },
  'PUT catalog/source'({ body, admin }) {
    admin();
    try {
      const next = source.clean(body), given = source.typed(next.kind, next[next.kind], body.secret), same = source.identity(next) === source.identity(sourceNow());
      if (given) source.writeSecret(next.kind, given);
      if (body.forget === true) source.writeSecret(next.kind, null);
      if (!same) waiting = null;
      save({ ...db, source: next, sourceState: { ...(same ? db.sourceState : { last: null }), ...(given || !same ? { stopped: false } : {}) }, ...(same ? {} : { catalog: { ...catalog(), revision: catalog().revision + 1 } }) });
    } catch (error) { sourceProblem(error); }
    return { source: publicSource(true), managed: managed(), revision: catalog().revision };
  },
  async 'POST catalog/test'({ body, admin }) {
    admin();
    try {
      const next = source.clean(body);
      if (next.kind === 'local') throw new Refused(400, 'invalid');
      const { items } = await source.read(next, source.typed(next.kind, next[next.kind], body.secret), 3);
      return { items: items.slice(0, 3) };
    } catch (error) { return sourceProblem(error); }
  },
  async 'POST catalog/sync'({ body, may }) {
    const all = may('catalog');
    const mode = body.id ? 'approve' : body.preview === true ? 'preview' : 'apply';
    try { return { ...await synchronise(mode, 'manual', body.id), source: publicSource(all), revision: catalog().revision }; }
    catch (error) { if (error instanceof Refused) error.more = { source: publicSource(all) }; throw error; }
  },
  'PUT inventories'({ body, may }) {
    const all = may('inventories'); fresh(body.revision, revision('list'));
    const value = checkList(body);
    save({ ...db, list: all ? value : onlyAdded(value), ...next('list') });
    return { revision: revision('list') };
  },
  'GET rows'({ query, me }) {
    me();
    const id = String(query.get('id'));
    return { list: list(), catalog: catalog().revision, rows: Object.hasOwn(db.inventories, id) ? db.inventories[id] : [] };
  },
  'POST rows'({ body, me }) {
    const user = me(), id = text(body.id, 80), batch = text(body.batch, 80);
    const inventory = list().items.find(item => item.id === id);
    if (!inventory) throw new Refused(409, 'unknown');
    const batches = db.batches || [];
    if (batches.includes(batch)) return { rows: db.inventories[id] || [] }; // Already received: the answer had been lost.
    if (inventory.status !== 'open') throw new Refused(409, 'closed');
    const rows = apply(db.inventories[id] || [], checkOps(body.ops, user.login, db.inventories[id] || []));
    save({ ...db, inventories: { ...db.inventories, [id]: rows }, batches: [...batches, batch].slice(-500) });
    return { rows };
  }
};
function boot(request) { // Replaces config.js: starting state of the page.
  const session = sessionOf(request), closed = !session && ended.get(tokenOf(request)), user = session && db.users.find(item => item.login === session.login && mayEnter(item));
  if (session) session.seen = Date.now();
  const catalogs = session?.admin || (user && rightsOf(user).includes('catalog'));
  const manages = session?.admin || (user && rightsOf(user).includes('users'));
  const server = { language: user ? languageOf(user.login) : session?.admin ? languageOf(ADMIN) : '', minute: MINUTE, ended: closed ? { reason: closed.reason, at: closed.at, login: ['replaced', 'idle'].includes(closed.reason) ? closed.login : '' } : null, passwords: manages ? passwordStates() : {}, backup: session?.admin ? backup : null, me: user ? publicUser(user) : null, admin: Boolean(session?.admin), list: list(), settings: db.settings,
    users: session?.admin || user?.role === 'leader' ? db.users.map(publicUser) : [], inventories: user || session?.admin ? db.inventories : {},
    catalog: user || session?.admin ? { mode: catalog().mode, items: catalog().items } : null, source: catalogs ? publicSource(Boolean(session?.admin)) : null, catalogManaged: managed(), catalogRevision: catalog().revision, usersRevision: revision('users'), listRevision: revision('list') };
  return `window.CONFIG = ${JSON.stringify({ INVENTORY_ID: DEFAULT_ID, SERVER: server }).replaceAll('<', '\\u003c')};`;
}
function readBody(request, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/.test(request.headers['content-type'] || '')) { reject(new Refused(415, 'json')); return; }
    const parts = []; let size = 0;
    request.on('data', part => { size += part.length; if (size > max) { reject(new Refused(413, 'large')); request.destroy(); } else parts.push(part); });
    request.on('end', () => { try { resolve(plain(JSON.parse(Buffer.concat(parts).toString('utf8')))); } catch { reject(new Refused(400, 'invalid')); } });
    request.on('error', reject);
  });
}
async function handle(request, response) {
  const url = new URL(request.url, 'http://local');
  const send = (code, type, content) => { response.writeHead(code, { 'Content-Type': `${type}; charset=utf-8` }); response.end(content); };
  for (const [name, value] of [['X-Content-Type-Options', 'nosniff'], ['X-Frame-Options', 'DENY'], ['Referrer-Policy', 'no-referrer'], ['Cache-Control', 'no-store'],
    ['Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"]]) response.setHeader(name, value);
  if (request.method === 'GET' && url.pathname === '/api/ping') { // Read by the "this PC" version to test the address.
    response.setHeader('Access-Control-Allow-Origin', '*');
    return send(200, 'application/json', '{"app":"inventory"}');
  }
  if (url.pathname.startsWith('/api/')) {
    try {
      const route = `${request.method} ${url.pathname.slice(5)}`;
      if (!Object.hasOwn(routes, route)) throw new Refused(404, 'unknown');
      const body = request.method === 'GET' ? {} : await readBody(request, sessionOf(request)?.admin && route.startsWith('POST transfer/') ? MAX_IMPORT : MAX_BODY);
      const session = sessionOf(request), closed = ended.get(tokenOf(request)); // After reading: the state may have changed.
      if (!session && closed && !/sign-(in|out)$/.test(route)) throw new Refused(401, 'ended');
      if (session) { session.seen = Date.now(); if (request.method !== 'GET' && route !== 'POST alive') session.active = Date.now(); }
      // Other tab: someone else signed in with this browser. Save nothing under their name.
      const page = request.headers['x-user'];
      const samePage = () => { if (page !== undefined && page !== encodeURIComponent(session?.login || '')) throw new Refused(401, 'other'); };
      const result = await routes[route]({ body, request, response, session, query: url.searchParams,
        known() { samePage(); if (!session || !(session.admin || db.users.some(item => item.login === session.login && mayEnter(item)))) throw new Refused(401, 'sign-in'); },
        admin() { if (!session?.admin) throw new Refused(401, 'admin'); },
        // true for the administrator, false for a team leader who has this right.
        may(right) {
          if (session?.admin) return true;
          const user = db.users.find(item => item.login === session?.login && mayEnter(item));
          if (!user || !rightsOf(user).includes(right)) throw new Refused(401, 'admin');
          return false;
        },
        me() { samePage(); const user = db.users.find(item => item.login === session?.login && mayEnter(item)); if (!user) throw new Refused(401, 'sign-in'); return user; } });
      return send(200, 'application/json', JSON.stringify(result));
    } catch (error) {
      if (!(error instanceof Refused)) console.error(error);
      return send(error.status || 500, 'application/json', JSON.stringify({ error: error instanceof Refused ? error.message : 'server', ...error.more }));
    }
  }
  if (request.method !== 'GET') return send(405, 'text/plain', '');
  if (url.pathname === '/config.js') return send(200, 'text/javascript', boot(request));
  const name = Object.hasOwn(PAGES, url.pathname) && PAGES[url.pathname];
  if (!name) return send(404, 'text/plain', '404');
  send(200, MIME[path.extname(name)], fs.readFileSync(path.join(ROOT, name)));
}
prepare().then(() => {
  daily(); setInterval(daily, 600e3).unref(); setInterval(sweep, 60e3).unref(); setInterval(automatic, MINUTE).unref();
  http.createServer((request, response) => handle(request, response).catch(error => { console.error(error); response.destroy(); }))
    .listen(PORT, HOST, function () { console.log(`Inventaire / Inventory : http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${this.address().port}`); })
    .on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Le port ${PORT} est deja utilise : le serveur est peut-etre deja demarre. / Port ${PORT} is already in use: the server may already be running.` : error.message); process.exit(1); });
}).catch(error => { console.error('Demarrage impossible / Cannot start:', error.message); process.exit(1); });
