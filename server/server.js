/* Serveur d'inventaire, sans dependance (Node.js 18 ou plus). Voir server/README.md. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { TYPES, apply } = require('../sync.js');

const env = process.env, ROOT = path.join(__dirname, '..');
const PORT = Number(env.PORT || 3000), HOST = env.HOST || '127.0.0.1', DATA = env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'inventory.json'), DEFAULT_ID = 'INV-2026-12-08';
const MAX_BODY = 5e6, SESSION_MS = 12 * 3600e3;
// Seuls ces fichiers sont publics.
const PAGES = Object.fromEntries(['index.html', 'settings_multilingue.html', 'style_statut_titre.css', 'settings.css', 'users.css', 'i18n.js',
  'sync.js', 'store.js', 'excel.js', 'excel_files.js', 'backup.js', 'shared_users.js', 'settings_transfer.js', 'theme.js', 'inventories.js', 'settings_inventories.js', 'catalog.js', 'camera.js', 'zxing.min.js', 'settings_catalog.js', 'users.js', 'appV1_2_corrige.js', 'settings_multilingue.js', 'settings_users.js'].map(name => ['/' + name, name]));
PAGES['/'] = 'index.html';
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

/* ---- Donnees */
const hash = (password, salt) => crypto.scryptSync(String(password), salt, 32).toString('hex');
const protect = password => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hash(password, salt) }; };
let db;
function save(next) { // Ecrire a cote puis renommer : jamais de fichier a moitie ecrit.
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(FILE + '.tmp', FILE);
  db = next;
}
fs.mkdirSync(DATA, { recursive: true });
if (fs.existsSync(FILE)) db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
else {
  if ((env.ADMIN_PASSWORD || '').length < 8) { console.error('Premier demarrage : definir ADMIN_PASSWORD (8 caracteres minimum).'); process.exit(1); }
  save({ admin: protect(env.ADMIN_PASSWORD), settings: {}, users: [], inventories: {} });
}

/* ---- Regles */
class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }
const list = () => db.list || { current: DEFAULT_ID, items: [{ id: DEFAULT_ID, name: '', status: 'open' }] };
const mayEnter = user => user.active && (db.settings.entryAccess !== 'leaders' || user.role === 'leader');
const RIGHTS = ['users', 'inventories', 'catalog']; // Droits donnes par l'administrateur a un chef d'equipe.
const rightsOf = user => user.role === 'leader' && Array.isArray(user.rights) ? RIGHTS.filter(right => user.rights.includes(right)) : [];
const withRights = user => rightsOf(user).length ? { rights: rightsOf(user) } : {};
const publicUser = user => ({ first: user.first, last: user.last, login: user.login, role: user.role, active: user.active, ...withRights(user) });
// Deux personnes peuvent gerer la meme liste : refuser un envoi fait a partir d'une ancienne version.
const revision = name => db.revisions?.[name] || 0;
const fresh = (value, now) => { if (value !== undefined && value !== now) throw new Refused(409, 'changed'); };
const next = name => ({ revisions: { ...db.revisions, [name]: revision(name) + 1 } });
const text = (value, max) => { if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Refused(400, 'invalid'); return value.trim(); };
const article = value => text(value, 200).toUpperCase();
const type = value => { if (!TYPES.includes(value)) throw new Refused(400, 'invalid'); return value; };
const plain = value => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Refused(400, 'invalid'); return value; };
const catalog = () => db.catalog || { mode: 'warn', items: [], revision: 0 };
function checkCatalog(value) {
  if (!['warn', 'block', 'off'].includes(value.mode) || !Array.isArray(value.items) || value.items.length > 50000) throw new Refused(400, 'invalid');
  const optional = (field, max) => { if (typeof field !== 'string' || field.length > max) throw new Refused(400, 'invalid'); return field.trim(); };
  const items = value.items.map(item => ({ article: article(plain(item).article), name: optional(item.name, 200), barcode: optional(item.barcode, 100).toUpperCase() }));
  if (new Set(items.map(item => item.article)).size !== items.length) throw new Refused(400, 'duplicate');
  return { mode: value.mode, items, revision: catalog().revision + 1 };
}
function checkOps(ops, login, rows) {
  if (!Array.isArray(ops) || ops.length > 50000) throw new Refused(400, 'invalid');
  const { mode, items } = catalog(), known = mode === 'block' && items.length ? new Set(items.map(item => item.article)) : null;
  const listed = value => { const name = article(value); if (known && !known.has(name)) throw new Refused(409, 'catalog'); return name; };
  const now = new Date().toISOString(); // L'auteur et l'heure viennent du serveur, jamais du navigateur.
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
const capital = value => value.replace(/(^|[\s'’-])(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());
// Un chef d'equipe gere les simples utilisateurs : les chefs, leurs roles et leurs droits restent exactement les memes.
function onlyPlainUsers(users) {
  const leaders = list => JSON.stringify(list.filter(user => user.role === 'leader').map(publicUser).sort((a, b) => a.login < b.login ? -1 : 1));
  const wasLeader = new Set(db.users.filter(user => user.role === 'leader').map(user => user.login));
  if (leaders(users) !== leaders(checkUsers(db.users)) || users.some(user => user.role !== 'leader' && wasLeader.has(user.login))) throw new Refused(403, 'rights');
  return users;
}
// Il cree et configure des inventaires, sans en supprimer.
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
  return Object.fromEntries(entries);
}

function checkList(value) {
  if (!Array.isArray(value.items) || !value.items.length || value.items.length > 2000) throw new Refused(400, 'invalid');
  const items = value.items.map(item => {
    const { id, name = '', status, tab } = plain(item);
    if (typeof name !== 'string' || name.length > 120 || !['open', 'closed', 'archived'].includes(status)) throw new Refused(400, 'invalid');
    return { id: text(id, 80), name, status, ...(tab === undefined ? {} : { tab: text(tab, 80) }) };
  });
  const ids = new Set(items.map(item => item.id));
  if (ids.size !== items.length || ids.has('__proto__') || !ids.has(value.current)) throw new Refused(400, 'invalid');
  // Un inventaire qui contient des articles ne peut pas disparaitre.
  if (Object.entries(db.inventories).some(([id, rows]) => rows.length && !ids.has(id))) throw new Refused(409, 'not-empty');
  return { current: value.current, items };
}

/* ---- Sessions : en memoire, perdues au redemarrage */
const sessions = new Map(), failures = new Map();
setInterval(() => {
  for (const [key, value] of sessions) if (value.until < Date.now()) sessions.delete(key);
  for (const [key, value] of failures) if (value.until < Date.now()) failures.delete(key);
}, 60e3).unref();
function sessionOf(request) {
  const token = /(?:^|;\s*)inventory=([a-f0-9]{64})/.exec(request.headers.cookie || '')?.[1];
  const session = token && sessions.get(token);
  return session && session.until > Date.now() ? session : null;
}
function openSession(request, response, change) {
  const old = sessionOf(request), token = crypto.randomBytes(32).toString('hex');
  if (old) sessions.delete(old.token);
  sessions.set(token, { login: old?.login, admin: old?.admin, ...change, token, until: Date.now() + SESSION_MS });
  response.setHeader('Set-Cookie', `inventory=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${env.SECURE_COOKIE === 'true' ? '; Secure' : ''}`);
}
function limited(request) { // 10 echecs par adresse et par 5 minutes.
  const key = request.socket.remoteAddress, entry = failures.get(key);
  if (entry && entry.until > Date.now() && entry.count >= 10) throw new Refused(429, 'wait');
  return () => failures.set(key, { count: (entry && entry.until > Date.now() ? entry.count : 0) + 1, until: Date.now() + 300e3 });
}

/* ---- API */
const routes = {
  'POST sign-in'({ body, request, response }) {
    const fail = limited(request), user = db.users.find(item => item.active && item.login === String(body.login || ''));
    if (!user) { fail(); throw new Refused(401, 'unknown'); }
    if (!mayEnter(user)) throw new Refused(403, 'leaders');
    openSession(request, response, { login: user.login, admin: false });
    return { login: user.login };
  },
  'POST sign-out'({ request, response }) { openSession(request, response, { login: null, admin: false }); return {}; },
  'POST admin/sign-in'({ body, request, response }) {
    const fail = limited(request), given = Buffer.from(hash(String(body.password || '').slice(0, 200), db.admin.salt));
    if (!crypto.timingSafeEqual(given, Buffer.from(db.admin.hash))) { fail(); throw new Refused(401, 'password'); }
    openSession(request, response, { admin: true });
    return {};
  },
  'POST admin/sign-out'({ request, response }) { openSession(request, response, { admin: false }); return {}; },
  'PUT admin/password'({ body, admin }) {
    admin();
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200) throw new Refused(400, 'invalid');
    save({ ...db, admin: protect(body.password) });
    return {};
  },
  'PUT settings'({ body, admin }) { admin(); save({ ...db, settings: checkSettings(body) }); return {}; },
  'PUT users'({ body, may }) {
    const all = may('users'); fresh(body.revision, revision('users'));
    const users = checkUsers(body.users);
    save({ ...db, users: all ? users : onlyPlainUsers(users), ...next('users') });
    return { revision: revision('users') };
  },
  'PUT catalog'({ body, may }) {
    may('catalog'); fresh(body.revision, catalog().revision);
    save({ ...db, catalog: checkCatalog(body) });
    return { revision: catalog().revision };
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
    if (batches.includes(batch)) return { rows: db.inventories[id] || [] }; // Deja recu : la reponse s'etait perdue.
    if (inventory.status !== 'open') throw new Refused(409, 'closed');
    const rows = apply(db.inventories[id] || [], checkOps(body.ops, user.login, db.inventories[id] || []));
    save({ ...db, inventories: { ...db.inventories, [id]: rows }, batches: [...batches, batch].slice(-500) });
    return { rows };
  }
};
function boot(request) { // Remplace config.js : etat de depart de la page.
  const session = sessionOf(request), user = session && db.users.find(item => item.login === session.login && mayEnter(item));
  const server = { me: user ? publicUser(user) : null, admin: Boolean(session?.admin), list: list(), settings: db.settings,
    users: session?.admin || user?.role === 'leader' ? db.users.map(publicUser) : [], inventories: user || session?.admin ? db.inventories : {},
    catalog: user || session?.admin ? { mode: catalog().mode, items: catalog().items } : null, catalogRevision: catalog().revision, usersRevision: revision('users'), listRevision: revision('list') };
  return `window.CONFIG = ${JSON.stringify({ INVENTORY_ID: DEFAULT_ID, SERVER: server }).replaceAll('<', '\\u003c')};`;
}
function readBody(request) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/.test(request.headers['content-type'] || '')) { reject(new Refused(415, 'json')); return; }
    const parts = []; let size = 0;
    request.on('data', part => { size += part.length; if (size > MAX_BODY) { reject(new Refused(413, 'large')); request.destroy(); } else parts.push(part); });
    request.on('end', () => { try { resolve(plain(JSON.parse(Buffer.concat(parts).toString('utf8')))); } catch { reject(new Refused(400, 'invalid')); } });
    request.on('error', reject);
  });
}
async function handle(request, response) {
  const url = new URL(request.url, 'http://local');
  const send = (code, type, content) => { response.writeHead(code, { 'Content-Type': `${type}; charset=utf-8` }); response.end(content); };
  for (const [name, value] of [['X-Content-Type-Options', 'nosniff'], ['X-Frame-Options', 'DENY'], ['Referrer-Policy', 'no-referrer'], ['Cache-Control', 'no-store'],
    ['Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"]]) response.setHeader(name, value);
  if (request.method === 'GET' && url.pathname === '/api/ping') { // Lu par la version « ce PC » pour tester l'adresse.
    response.setHeader('Access-Control-Allow-Origin', '*');
    return send(200, 'application/json', '{"app":"inventory"}');
  }
  if (url.pathname.startsWith('/api/')) {
    try {
      const route = `${request.method} ${url.pathname.slice(5)}`;
      if (!Object.hasOwn(routes, route)) throw new Refused(404, 'unknown');
      const body = request.method === 'GET' ? {} : await readBody(request);
      const session = sessionOf(request); // Apres la lecture : l'etat a pu changer.
      const result = routes[route]({ body, request, response, query: url.searchParams,
        admin() { if (!session?.admin) throw new Refused(401, 'admin'); },
        // true pour l'administrateur, false pour un chef d'equipe qui a ce droit.
        may(right) {
          if (session?.admin) return true;
          const user = db.users.find(item => item.login === session?.login && mayEnter(item));
          if (!user || !rightsOf(user).includes(right)) throw new Refused(401, 'admin');
          return false;
        },
        me() { const user = db.users.find(item => item.login === session?.login && mayEnter(item)); if (!user) throw new Refused(401, 'sign-in'); return user; } });
      return send(200, 'application/json', JSON.stringify(result));
    } catch (error) {
      if (!(error instanceof Refused)) console.error(error);
      return send(error.status || 500, 'application/json', JSON.stringify({ error: error instanceof Refused ? error.message : 'server' }));
    }
  }
  if (request.method !== 'GET') return send(405, 'text/plain', '');
  if (url.pathname === '/config.js') return send(200, 'text/javascript', boot(request));
  const name = Object.hasOwn(PAGES, url.pathname) && PAGES[url.pathname];
  if (!name) return send(404, 'text/plain', '404');
  send(200, MIME[path.extname(name)], fs.readFileSync(path.join(ROOT, name)));
}
http.createServer((request, response) => handle(request, response).catch(error => { console.error(error); response.destroy(); }))
  .listen(PORT, HOST, function () { console.log(`Inventaire : http://${HOST}:${this.address().port}`); });
