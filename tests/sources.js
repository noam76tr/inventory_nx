// Catalogue sources (file on the server, Priority): node tests/sources.js (needs Playwright). Prints only failures and a total.
const { chromium } = require('playwright'), { spawn } = require('child_process'), http = require('http');
const fs = require('fs'), os = require('os'), path = require('path');
const fakePriority = require('./fake_priority.js'), confirmAll = require('./popup.js'), transfer = require('../transfer.js');
const ROOT = path.join(__dirname, '..'), children = [], dirs = [], output = [];
let total = 0, failed = 0;
function same(name, actual, expected) {
  total++;
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) { failed++; console.log(`ECHEC ${name}\n  obtenu  ${a}\n  attendu ${e}`); }
}
const temp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-src-')); dirs.push(dir); return dir; };
const serve = (dir, extra = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [path.join(ROOT, 'server/server.js')], { env: { ...process.env, PORT: '0', DATA_DIR: dir, ADMIN_PASSWORD: 'motdepasse1', ...extra } });
  children.push(child);
  child.stdout.on('data', data => { output.push(String(data)); const port = /:(\d+)\s*$/.exec(String(data)); if (port) resolve({ child, url: `http://127.0.0.1:${port[1]}` }); });
  child.stderr.on('data', data => output.push(String(data)));
  child.once('exit', () => reject(new Error('serveur')));
});
const disk = dir => JSON.parse(fs.readFileSync(path.join(dir, 'inventory.json'), 'utf8'));
const pause = ms => new Promise(done => setTimeout(done, ms));
async function until(test) { for (let i = 0; i < 100; i++) { if (await test()) return true; await pause(50); } return false; }
function client(url) {
  let cookie = '';
  const call = async (method, route, body) => {
    const reply = await fetch(`${url}/api/${route}`, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    cookie = reply.headers.get('set-cookie')?.split(';')[0] || cookie;
    return { status: reply.status, ...await reply.json() };
  };
  call.short = async (...args) => { const { status, error } = await call(...args); return error ? `${status} ${error}` : status; };
  call.boot = async () => JSON.parse((await (await fetch(`${url}/config.js`, { headers: { cookie } })).text()).replace(/^window\.CONFIG = |;$/g, '')).SERVER;
  return call;
}
const LEADER = { first: 'Eli', last: 'Dahan', login: 'eli.d', role: 'leader', active: true, rights: ['catalog'] };
const priority = (port, more = {}) => ({ url: `http://127.0.0.1:${port}/odata/Priority/tabula.ini`, company: 'demo', screen: 'LOGPART', article: 'PARTNAME', name: 'PARTDES', barcode: 'BARCODE', ...more });
const row = (id, article, quantity) => ({ clientRowId: id, article, quantity, type: 'Stock' });

async function reading() {
  const dir = temp(), fake = fakePriority(), port = await fake.listen(0), { url } = await serve(dir, { SOURCE_TIMEOUT_MS: '400' });
  const admin = client(url), leader = client(url), token = { value: fake.TOKEN };
  const source = (more = {}, rest = {}) => ({ kind: 'priority', every: 0, priority: priority(port, more), ...rest });
  await admin('POST', 'admin/sign-in', { password: 'motdepasse1' });
  await admin('PUT', 'users', { users: [LEADER] });
  const { code } = await admin('POST', 'users/password', { login: 'eli.d' }); await leader('POST', 'sign-in', { login: 'eli.d', password: code, newPassword: 'chef chef' });
  // Starting catalogue and counted rows: one item will disappear with stock, another without
  await admin('PUT', 'catalog', { mode: 'warn', items: [{ article: 'P-100', name: 'Ancien nom', barcode: '' }, { article: 'OLD-1', name: 'Vieux compte', barcode: '3760000000024' }, { article: 'OLD-2', name: 'Vieux', barcode: '' }] });
  await leader('POST', 'rows', { id: 'INV-2026-12-08', batch: 'b1', ops: [{ op: 'add', row: row('r1', 'OLD-1', 7) }, { op: 'add', row: row('r2', 'P-100', 2) }] });
  const counted = JSON.stringify(disk(dir).inventories), first = JSON.stringify(disk(dir).catalog);

  // Settings: rules, rights, connection test
  same('reglages refuses', await Promise.all([source({ url: 'http://exemple.com/odata' }), source({ url: 'https://a:b@exemple.com/odata' }), source({ company: '../x' }), source({ article: 'A B' }), source({ screen: 'LOGPART?$x' }), { kind: 'file', file: { name: '../inventory.json' } }, { kind: 'file', file: { name: 'C:\\x.csv' } }].map(body => admin.short('PUT', 'catalog/source', body))),
    ['400 https', '400 address', '400 company', '400 field-name', '400 screen-name', '400 file-name', '400 file-name']);
  same('source reservee a l administrateur', [await leader.short('PUT', 'catalog/source', source()), await leader.short('POST', 'catalog/test', source()), await client(url).short('POST', 'catalog/sync', {})], ['401 admin', '401 admin', '401 admin']);
  same('essai sans identifiants', [await admin.short('POST', 'catalog/test', source()), fake.calls.length], ['400 no-credentials', 0]);
  same('essai reussi', (await admin('POST', 'catalog/test', source({}, { secret: token }))).items.map(item => item.article), ['P-100', 'P-200', 'P-300']);
  same('utilisateur et mot de passe', (await admin('POST', 'catalog/test', source({}, { secret: { user: fake.USER, value: fake.PASSWORD } }))).items.length, 3);
  same('erreurs claires', [await admin.short('POST', 'catalog/test', source({}, { secret: { value: 'faux' } })), await admin.short('POST', 'catalog/test', source({ company: 'autre' }, { secret: token })), await admin.short('POST', 'catalog/test', source({ barcode: 'XXX' }, { secret: token }))], ['400 credentials', '400 not-found', '400 refused']);
  same('un essai n enregistre rien', [disk(dir).source, fs.existsSync(path.join(dir, 'identifiants.json'))], [undefined, false]);

  // First synchronisation: always shown first
  const saved = await admin('PUT', 'catalog/source', source({}, { secret: token }));
  same('source enregistree', [saved.status, saved.source.stored, saved.managed, JSON.stringify(saved).includes(fake.TOKEN)], [200, true, true, false]);
  const look = await admin('POST', 'catalog/sync', {});
  same('apercu obligatoire', [look.review, look.report.added, look.report.changed, look.report.gone, look.report.counted, look.report.samples.gone.map(item => [item.article, item.counted])], [true, 9, 1, 2, 1, [['OLD-1', true], ['OLD-2', false]]]);
  same('apercu : rien de change', JSON.stringify(disk(dir).catalog.items), JSON.stringify(JSON.parse(first).items));
  same('mauvais numero d apercu', await admin.short('POST', 'catalog/sync', { id: 'x' }), '409 changed');
  same('apercu accepte', [(await admin('POST', 'catalog/sync', { id: look.id })).report], [{ total: 10, added: 9, changed: 1, gone: 2, counted: 1, skipped: 0 }]);
  const items = Object.fromEntries(disk(dir).catalog.items.map(item => [item.article, item]));
  same('disparus gardes inactifs', [items['OLD-1'], items['OLD-2'], items['P-100'], items['P-200'].barcode], [{ article: 'OLD-1', name: 'Vieux compte', barcode: '', inactive: true }, { article: 'OLD-2', name: 'Vieux', barcode: '', inactive: true }, { article: 'P-100', name: 'Ecran 24 pouces', barcode: '3760000000017' }, '3760000000024']);
  same('quantites jamais touchees', JSON.stringify(disk(dir).inventories), counted);
  same('un inactif peut etre compte', await leader.short('POST', 'rows', { id: 'INV-2026-12-08', batch: 'b2', ops: [{ op: 'add', row: row('r3', 'OLD-2', 1) }] }), 200);
  same('catalogue pas modifiable a la main', [await admin.short('PUT', 'catalog', { mode: 'warn', items: [] }), await admin.short('PUT', 'catalog', { mode: 'block', items: disk(dir).catalog.items })], ['409 managed', 200]);

  // Next ones: direct, by a team leader too; small changes only
  fake.set('change');
  const second = await leader('POST', 'catalog/sync', {});
  same('chef : synchronise sans voir les reglages', [second.report, second.source.priority, second.source.user], [{ total: 10, added: 1, changed: 1, gone: 1, counted: 0, skipped: 0 }, undefined, undefined]);
  const revision = disk(dir).catalog.revision; await admin('POST', 'catalog/sync', {});
  same('aucun changement', disk(dir).catalog.revision, revision);
  fake.set('reset'); await admin('POST', 'catalog/sync', {});
  same('de nouveau actif', disk(dir).catalog.items.filter(item => item.inactive).map(item => item.article), ['OLD-1', 'OLD-2', 'P-990']);

  // Failures: the last catalogue stays
  const kept = JSON.stringify(disk(dir).catalog), broken = [];
  for (const state of ['down', 'html', 'slow']) { fake.state = state; broken.push(await admin.short('POST', 'catalog/sync', {})); }
  fake.state = 'redirect'; let stolen = 0;
  const thief = http.createServer((request, response) => { stolen++; response.end('{"value":[]}'); }); await new Promise(done => thief.listen(0, '127.0.0.1', done));
  fake.elsewhere = `http://127.0.0.1:${thief.address().port}/`; broken.push(await admin.short('POST', 'catalog/sync', {})); fake.set('ok');
  same('pannes', [broken, stolen], [['502 down', '502 answer', '502 timeout', '502 answer'], 0]);
  fake.set('empty'); const empty = await admin('POST', 'catalog/sync', {});
  same('liste vide : pas appliquee seule', [empty.review, empty.many, empty.report.gone], [true, true, 10]);
  same('dernier catalogue garde', [JSON.stringify(disk(dir).catalog), (await admin.boot()).source.last.error, Boolean((await admin.boot()).source.good)], [kept, 'review', true]);
  fake.set('reset');

  // Pages: fewer rows than asked, and a list that changes while it is read
  fake.limit = 3; fake.calls.length = 0;
  same('lecture par pages', [(await admin('POST', 'catalog/sync', {})).report.total, fake.calls.map(call => call.skip)], [10, [0, 2, 4, 6, 8, 9]]);
  fake.onCall = () => { if (fake.calls.length === 8) fake.rows = fake.rows.filter(item => item.PARTNAME !== 'P-100'); };
  same('liste changee pendant la lecture', await admin.short('POST', 'catalog/sync', {}), '502 moving');
  fake.onCall = null; fake.limit = 2000; fake.set('reset');

  // Credentials: forgotten if the address changes, never shown nor saved elsewhere
  const moved = await admin('PUT', 'catalog/source', source({ url: `http://localhost:${port}/odata/Priority/tabula.ini` }));
  same('autre adresse : identifiants a refaire', [moved.source.stored, moved.source.approved, await admin.short('POST', 'catalog/sync', {})], [false, false, '502 no-credentials']);
  await admin('PUT', 'catalog/source', source({}, { secret: token }));
  const files = fs.readdirSync(dir, { recursive: true }).filter(name => fs.statSync(path.join(dir, name)).isFile()), holding = files.filter(name => fs.readFileSync(path.join(dir, name), 'utf8').includes(fake.TOKEN));
  same('identifiants dans un seul fichier du serveur', holding, ['identifiants.json']);
  same('identifiants jamais envoyes', [JSON.stringify(await admin.boot()).includes(fake.TOKEN), JSON.stringify(await leader.boot()).includes('tabula'), (await fetch(`${url}/server/data/identifiants.json`)).status], [false, false, 404]);
  same('identifiants effaces', [(await admin('PUT', 'catalog/source', source({}, { forget: true }))).source.stored, fs.readFileSync(path.join(dir, 'identifiants.json'), 'utf8')], [false, '{}']);
  // Import of a PC backup: the source stays the reference
  const pc = transfer.pack({ list: { current: 'INV-PC', items: [{ id: 'INV-PC', name: '', status: 'open' }] }, inventories: { 'INV-PC': [row('pc1', 'Z1', 3)] }, catalog: { mode: 'off', items: [{ article: 'Z1', name: 'Du PC', barcode: '' }] }, users: [], settings: {} }, 'abcdef12');
  const held = JSON.stringify(disk(dir).catalog.items), seen = await admin('POST', 'transfer/preview', { file: pc });
  same('import d un PC : catalogue de la source garde', [(await admin('POST', 'transfer/import', { file: pc, stamp: seen.stamp })).correct, disk(dir).inventories['INV-PC'].length, JSON.stringify(disk(dir).catalog.items) === held], [true, 1, true]);
  const list = disk(dir).list, tongue = { ...list, items: [...list.items, { id: 'INV-2040', name: '', status: 'open', lang: 'fr' }] };
  await admin('PUT', 'inventories', { ...tongue, revision: (await admin.boot()).listRevision }); same('langue du fichier gardee par le serveur', disk(dir).list.items.map(item => item.lang || 'en'), ['en', 'en', 'fr']);
  // Language of a tab: locked by the server once it holds items; a continuation follows its tab; an import keeps each language
  const now = disk(dir).list, change = async items => admin.short('PUT', 'inventories', { current: now.current, items, revision: (await admin.boot()).listRevision });
  same('langue verrouillee par le serveur', [await change(now.items.map(item => item.id === 'INV-PC' ? { ...item, lang: 'fr' } : item)), await change([...now.items, { id: 'INV-2040 (2)', name: '', status: 'open', tab: 'INV-2040' }]), disk(dir).list.items.slice(-1)[0].lang, await change(now.items.map(({ lang, ...item }) => item))], ['409 language', 200, 'fr', 200]);
  const other = transfer.pack({ list: { current: 'INV-2026-X', items: [{ id: 'INV-2026-X', name: '', status: 'open', lang: 'fr' }, { id: 'INV-2050', name: '', status: 'open' }] }, inventories: { 'INV-2026-X': [row('q1', 'Z1', 1)], 'INV-2050': [row('q2', 'Z1', 1)] }, catalog: {}, users: [], settings: {} }, 'abcdef13');
  const plan = await admin('POST', 'transfer/preview', { file: other }); await admin('POST', 'transfer/import', { file: other, stamp: plan.stamp });
  same('import : chaque inventaire garde sa langue', disk(dir).list.items.map(item => [item.id, item.lang || 'en']).slice(-2), [['INV-2026-X', 'fr'], ['INV-2050', 'en']]);
  same('lecture seule : que des GET', [...new Set(fake.calls.map(call => call.method))], ['GET']);
  // Back to the local list: everything stays
  const before = disk(dir).catalog.items; await admin('PUT', 'catalog/source', { kind: 'local' });
  same('retour au local', [disk(dir).catalog.items, await admin.short('PUT', 'catalog', { mode: 'warn', items: before.slice(1) })], [before, 200]);
  thief.close(); fake.server.closeAllConnections(); fake.server.close();
}

async function automatic() {
  // Minutes of 20 ms: one hour lasts 1.2 s
  const dir = temp(), fake = fakePriority(), port = await fake.listen(0), { url } = await serve(dir, { MINUTE_MS: '20' }), admin = client(url);
  const again = () => admin('POST', 'admin/sign-in', { password: 'motdepasse1', force: true });
  await again(); await admin('PUT', 'settings', { idleMinutes: '720' });
  await admin('PUT', 'catalog/source', { kind: 'priority', every: 1, priority: priority(port), secret: { value: fake.TOKEN } });
  await pause(1500); same('jamais automatique avant le premier accord', fake.calls.length, 0);
  const look = await admin('POST', 'catalog/sync', { preview: true }); await admin('POST', 'catalog/sync', { id: look.id });
  fake.set('change');
  same('automatique', [await until(() => disk(dir).sourceState.last.by === 'auto'), disk(dir).sourceState.last.added, disk(dir).sourceState.last.gone], [true, 1, 1]);
  fake.set('down'); same('panne en automatique', [await until(() => disk(dir).sourceState.last.error === 'down'), disk(dir).catalog.items.length, disk(dir).sourceState.stopped], [true, 11, false]);
  fake.set('ok'); fake.failures = 3; await until(() => disk(dir).sourceState.last.error === 'limit'); fake.failures = 0;
  same('reprise', await until(() => disk(dir).sourceState.last.ok), true);
  await again(); await admin('PUT', 'catalog/source', { kind: 'priority', every: 1, priority: priority(port), secret: { value: 'mauvais' } }); fake.calls.length = 0;
  await until(() => disk(dir).sourceState.stopped); await pause(2600);
  same('identifiants refuses : un seul essai', [disk(dir).sourceState.last.error, fake.calls.length], ['credentials', 1]);
  fake.server.closeAllConnections(); fake.server.close();
}

async function file(browser, errors) {
  const dir = temp(), folder = path.join(dir, 'catalogue'); fs.mkdirSync(folder);
  const { url } = await serve(dir), admin = client(url);
  await admin('POST', 'admin/sign-in', { password: 'motdepasse1' });
  same('fichier absent', await admin.short('POST', 'catalog/test', { kind: 'file', file: { name: 'catalogue.csv' } }), '400 file-missing');
  fs.writeFileSync(path.join(folder, 'catalogue.csv'), Buffer.from('Article;D\u00e9signation;Code-barres\r\nA1;C\u00e2ble;111\r\nA2;Souris;111\r\na1;Double;\r\n', 'latin1'));
  await admin('PUT', 'catalog/source', { kind: 'file', file: { name: 'catalogue.csv' } });
  const look = await admin('POST', 'catalog/sync', { preview: true });
  same('fichier du serveur', [look.report.total, look.report.skipped, look.report.samples.added], [2, 2, [{ article: 'A1', name: 'Câble', barcode: '111' }, { article: 'A2', name: 'Souris', barcode: '' }]]);
  fs.writeFileSync(path.join(folder, 'catalogue.csv'), 'PK\0\0'); same('pas un CSV', await admin.short('POST', 'catalog/sync', {}), '502 file-empty');
}

async function pages(browser, errors) {
  const dir = temp(), fake = fakePriority(), port = await fake.listen(0), { url } = await serve(dir);
  const p = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage(), sent = [];
  p.setDefaultTimeout(6000); p.on('pageerror', error => errors.push(error.message));
  p.on('response', async reply => { try { sent.push(await reply.text()); } catch {} });
  await p.goto(`${url}/settings_multilingue.html`); await confirmAll(p, () => {});
  await p.fill('#adminPassword', 'motdepasse1'); await p.click('#adminDialog button[type=submit]'); await p.waitForSelector('#adminDialog', { state: 'hidden' });
  same('source locale au depart', [await p.inputValue('#sourceKind'), await p.isVisible('#itemForm'), await p.isVisible('#sourceSync'), await p.isVisible('#priorityUrl')], ['local', true, false, false]);
  await p.selectOption('#sourceKind', 'priority');
  await p.fill('#priorityUrl', `http://127.0.0.1:${port}/odata/Priority/tabula.ini`); await p.fill('#priorityCompany', 'demo'); await p.fill('#prioritySecret', fake.TOKEN);
  await p.click('#sourceTest'); await p.waitForFunction(() => sourceMessage.textContent.startsWith('Connexion'));
  same('bouton Tester', await p.textContent('#sourceMessage'), 'Connexion réussie. Premiers articles : P-100 · Ecran 24 pouces · 3760000000017 | P-200 · Clavier USB · 3760000000024 | P-300 · Souris sans fil · 3760000000031');
  await Promise.all([p.waitForNavigation(), p.click('#sourceSave')]); await p.waitForSelector('#sourceNow'); await p.waitForSelector('#sourceMessage:has-text("Terminé")');
  same('identifiants pas renvoyes a la page', [await p.inputValue('#prioritySecret'), await p.isVisible('#priorityForget'), await p.isVisible('#itemForm'), await p.isVisible('.form-footer'), sent.some(text => text.includes(fake.TOKEN))], ['', true, false, false, false]);
  await p.click('#sourceNow'); await p.waitForSelector('#sourceApply');
  same('apercu a l ecran', [await p.locator('#sourcePreview tbody tr').count(), (await p.textContent('#sourceLast')).includes('Non faite')], [10, true]);
  if (process.env.SHOT) await p.locator('#catalog').screenshot({ path: process.env.SHOT });
  await Promise.all([p.waitForNavigation(), p.click('#sourceApply')]); await p.waitForSelector('#catalogBody tr');
  same('catalogue rempli', [await p.locator('#catalogBody tr').count(), await p.locator('#catalogBody button').count(), (await p.textContent('#sourceLast')).includes('Réussie : 10 ajouté(s)')], [10, 0, true]);
  fake.set('down'); await p.click('#sourceNow'); await p.waitForFunction(() => sourceLast.classList.contains('is-problem'));
  same('panne : message clair', [await p.textContent('#sourceMessage'), /Le catalogue du .* est gardé/.test(await p.textContent('#sourceLast'))], ['Priority est en panne ou en maintenance.', true]);
  await p.selectOption('.page-tools [data-language]', 'en'); await p.waitForTimeout(100);
  same('meme message en anglais', [await p.textContent('#sourceMessage'), /The catalog of .* is kept/.test(await p.textContent('#sourceLast'))], ['Priority is down or under maintenance.', true]);
  // The language follows the person: another browser, French at first
  const q = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage(); q.on('pageerror', error => errors.push(error.message));
  await q.goto(`${url}/settings_multilingue.html`); same('langue avant la connexion', await q.textContent('h1'), 'Paramètres');
  await q.fill('#adminPassword', 'motdepasse1'); await q.click('#adminDialog button[type=submit]'); await q.waitForSelector('#modalConfirm'); await q.click('#modalConfirm');
  same('langue de la personne sur un autre PC', await until(async () => (await q.textContent('h1').catch(() => '')) === 'Settings'), true);
  same('la liste de langue suit l interface', await q.evaluate(() => [...document.querySelectorAll('[data-language]')].map(item => item.value)), ['en', 'en']);
  // Entry page: an inactive item is not suggested, but can be counted, with a warning
  const tool = client(url); await tool('POST', 'admin/sign-in', { password: 'motdepasse1', force: true });
  fake.set('ok'); fake.set('change'); await tool('POST', 'catalog/sync', {});
  await tool('PUT', 'users', { users: [LEADER] }); const { code } = await tool('POST', 'users/password', { login: 'eli.d' });
  const e = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage(); e.setDefaultTimeout(6000); e.on('pageerror', error => errors.push(error.message));
  await e.goto(url); await e.fill('#loginInput', 'eli.d'); await e.fill('#loginPassword', code); await e.click('#signIn button[type=submit]');
  await e.fill('#loginNew', 'chef chef'); await e.fill('#loginNew2', 'chef chef'); await e.click('#signIn button[type=submit]'); await e.waitForSelector('#signIn', { state: 'hidden' });
  await e.fill('#articleInput', 'P-8'); await e.waitForTimeout(250); const offered = await e.locator('.picker-line').count();
  await e.fill('#articleInput', 'P-800'); await e.click('#addBtn'); await e.waitForSelector('#tableBody .unknown-item');
  same('article inactif a la saisie', [offered, await e.textContent('#statusMessage'), await e.textContent('#tableBody .unknown-item')], [0, 'Enregistré, mais P-800 est inactif dans le catalogue.', '⚠ Inactif']);
  // Another browser (Edge after Chrome): the page and its language list agree, even after a reload that restores old fields
  const lea = client(url); await lea('POST', 'sign-in', { login: 'eli.d', password: 'chef chef', force: true }); await lea('PUT', 'language', { language: 'en' });
  const m = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage(); m.setDefaultTimeout(6000); m.on('pageerror', error => errors.push(error.message));
  const tongue = () => m.evaluate(() => [document.documentElement.lang, ...[...document.querySelectorAll('[data-language]')].map(item => item.value)]);
  await m.goto(url); const before = await tongue(); await m.fill('#loginInput', 'eli.d'); await m.fill('#loginPassword', 'chef chef'); await m.click('#signIn button[type=submit]'); await m.waitForSelector('#modalConfirm'); await m.click('#modalConfirm');
  await m.waitForFunction(() => document.documentElement.lang === 'en' && !document.querySelector('#signIn').open); const signed = await tongue();
  await m.evaluate(() => { languageSelect.value = 'fr'; }); await m.reload(); const again = await tongue();
  await m.goto(`${url}/settings_multilingue.html`); await m.goBack(); await m.evaluate(() => { languageSelect.value = 'fr'; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }); await m.waitForTimeout(50);
  same('interface et liste de langue identiques', [before, signed, again, await tongue()], [['fr', 'fr', 'fr'], ['en', 'en', 'en'], ['en', 'en', 'en'], ['en', 'en', 'en']]);
  fake.server.closeAllConnections(); fake.server.close();
}

(async () => {
  setTimeout(() => { console.log('ECHEC delai depasse'); children.forEach(child => child.kill()); process.exit(1); }, 58000).unref();
  const browser = await chromium.launch(), errors = [];
  await Promise.all([reading(), automatic(), file(), pages(browser, errors)].map((part, n) => part.catch(error => { failed++; console.log(`ECHEC partie ${n + 1} : ${error.stack.split('\n').filter(line => /Error|sources\.js|waiting|exceeded/.test(line)).slice(0, 5).join('\n  ')}`); })));
  same('erreurs JavaScript', errors, []);
  same('rien de secret dans la fenetre du serveur', output.some(text => /FAUX-JETON|mauvais|tabula/.test(text)), false);
  await browser.close(); children.forEach(child => child.kill());
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  console.log(failed ? `${failed} echec(s) sur ${total}` : `OK ${total}/${total}`); process.exit(failed ? 1 : 0);
})();
