// Sessions, passwords, backup and transfer: node tests/sessions.js (needs Playwright). Prints only failures and a total.
// The parts are independent, each with its own server. MINUTE_MS shortens the minutes of the sessions.
const { chromium } = require('playwright'), { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const transfer = require('../transfer.js'), confirmAll = require('./popup.js');
const ROOT = path.join(__dirname, '..'), children = [], dirs = [];
let total = 0, failed = 0;
function same(name, actual, expected) {
  total++;
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) { failed++; console.log(`ECHEC ${name}\n  obtenu  ${a}\n  attendu ${e}`); }
}
const temp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-ses-')); dirs.push(dir); return dir; };
const serve = (dir, extra = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [path.join(ROOT, 'server/server.js')], { env: { ...process.env, PORT: '0', DATA_DIR: dir, ADMIN_PASSWORD: 'motdepasse1', ...extra } });
  children.push(child);
  child.stdout.on('data', data => { const port = /:(\d+)\s*$/.exec(String(data)); if (port) resolve({ child, url: `http://127.0.0.1:${port[1]}` }); });
  child.stderr.on('data', data => { console.log('SERVEUR', String(data)); reject(new Error('serveur')); });
});
const stop = child => new Promise(resolve => { child.once('exit', resolve); child.kill(); });
const disk = dir => JSON.parse(fs.readFileSync(path.join(dir, 'inventory.json'), 'utf8'));
const pause = ms => new Promise(done => setTimeout(done, ms));
// Client without a browser, with its cookie.
function client(url) {
  let cookie = '';
  const call = async (method, route, body) => {
    const reply = await fetch(`${url}/api/${route}`, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    cookie = reply.headers.get('set-cookie')?.split(';')[0] || cookie;
    const data = await reply.json(); return { status: reply.status, ...data };
  };
  call.short = async (...args) => { const { status, error } = await call(...args); return error ? `${status} ${error}` : status; };
  call.boot = async () => JSON.parse((await (await fetch(`${url}/config.js`, { headers: { cookie } })).text()).replace(/^window\.CONFIG = |;$/g, '')).SERVER;
  return call;
}
const person = (first, last, login, more = {}) => ({ first, last, login, role: 'user', active: true, ...more });
const LEA = person('Lea', 'Roy', 'lea.r'), MARC = person('Marc', 'Petit', 'marc.p'), CHEF = person('Eli', 'Dahan', 'eli.d', { role: 'leader', rights: ['users'] });
const row = (id, article, quantity, more = {}) => ({ clientRowId: id, article, quantity, type: 'Stock', created: '2026-12-01T08:00:00.000Z', createdBy: 'lea.r', ...more });

async function passwords() {
  const dir = temp(), { child, url } = await serve(dir), admin = client(url), lea = client(url), other = client(url), chef = client(url);
  await admin('POST', 'admin/sign-in', { password: 'motdepasse1' });
  await admin('PUT', 'users', { users: [LEA, MARC, CHEF] });
  same('utilisateur existant sans mot de passe', [await lea.short('POST', 'sign-in', { login: 'lea.r' }), await lea.short('POST', 'sign-in', { login: 'lea.r', password: '' }), (await admin.boot()).passwords['lea.r']], ['401 unknown', '401 unknown', 'none']);
  const { code } = await admin('POST', 'users/password', { login: 'lea.r' });
  same('code provisoire', [/^[A-Z2-9]{10}$/.test(code), (await admin.boot()).passwords['lea.r']], [true, 'temporary']);
  same('code a changer', [await lea.short('POST', 'sign-in', { login: 'lea.r', password: code }), await lea.short('POST', 'sign-in', { login: 'lea.r', password: code, newPassword: 'court' }), await lea.short('POST', 'sign-in', { login: 'lea.r', password: code, newPassword: code }), await lea.short('GET', 'rows?id=X')], ['403 new-password', '400 weak', '400 same-password', '401 sign-in']);
  same('mot de passe choisi', [await lea.short('POST', 'sign-in', { login: 'lea.r', password: code, newPassword: 'le mien 1' }), await lea.short('GET', 'rows?id=X')], [200, 200]);
  same('ancien code refuse', await other.short('POST', 'sign-in', { login: 'lea.r', password: code }), '401 unknown');
  const raw = fs.readFileSync(path.join(dir, 'inventory.json'), 'utf8');
  same('jamais en clair', [raw.includes('le mien 1'), raw.includes(code), raw.includes('motdepasse1'), JSON.stringify(await admin.boot()).match(/hash|salt/)], [false, false, false, null]);
  // Language: one per person, on every PC
  same('langue enregistree', [await lea.short('PUT', 'language', { language: 'en' }), await lea.short('PUT', 'language', { language: 'de' }), await other.short('PUT', 'language', { language: 'en' }), await admin.short('PUT', 'language', { language: 'fr' }), (await lea.boot()).language, (await admin.boot()).language, (await other.boot()).language], [200, '400 invalid', '401 sign-in', 200, 'en', 'fr', '']);
  // Login change, team leader, deletion
  await admin('PUT', 'users', { users: [{ ...LEA, login: 'lea.roy' }, MARC, CHEF] });
  same('le mot de passe et la langue suivent le nouveau nom', [(await lea.boot()).language, await lea.short('GET', 'rows?id=X'), (await admin.boot()).passwords['lea.roy']], ['en', 200, 'chosen']);
  const chefCode = (await admin('POST', 'users/password', { login: 'eli.d' })).code; await chef('POST', 'sign-in', { login: 'eli.d', password: chefCode, newPassword: 'chef chef' });
  same('chef : seulement les simples utilisateurs', [await chef.short('POST', 'users/password', { login: 'marc.p' }), await chef.short('POST', 'users/password', { login: 'eli.d' }), await lea.short('POST', 'users/password', { login: 'marc.p' }), await chef.short('GET', 'sessions')], [200, '403 rights', '401 admin', '401 admin']);
  await admin('POST', 'users/password', { login: 'lea.roy' });
  same('reinitialiser ferme la session', [await lea.short('GET', 'rows?id=X'), (await lea.boot()).ended.reason, await lea.short('POST', 'sign-in', { login: 'lea.roy', password: 'le mien 1' })], ['401 ended', 'reset', '401 unknown']);
  await admin('PUT', 'users', { users: [MARC, CHEF] }); await admin('PUT', 'users', { users: [LEA, MARC, CHEF] });
  same('supprime : mot de passe efface', (await admin.boot()).passwords['lea.r'], 'none');
  same('duree d inactivite verifiee', await Promise.all(['1', '721', 'x', '45'].map(idleMinutes => admin.short('PUT', 'settings', { idleMinutes }))), ['400 invalid', '400 invalid', '400 invalid', 200]);
  // Forgotten administrator password, daily copies
  await stop(child);
  const copies = path.join(dir, 'sauvegardes'), today = fs.readdirSync(copies);
  same('copie du jour', [today.length, /^inventory_\d{4}-\d\d-\d\d\.json$/.test(today[0]), JSON.parse(fs.readFileSync(path.join(copies, today[0]), 'utf8')).admin.hash.length], [1, true, 64]);
  for (let n = 10; n < 45; n++) fs.writeFileSync(path.join(copies, `inventory_20${n}-01-01.json`), '{}'); fs.writeFileSync(path.join(copies, 'note.txt'), 'a garder'); fs.unlinkSync(path.join(copies, today[0]));
  const env = { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: 'motdepasse2' };
  same('mot de passe administrateur remplace', spawnSync(process.execPath, [path.join(ROOT, 'server/reset-admin.js')], { env }).status, 0);
  const again = await serve(dir), boss = client(again.url);
  same('administrateur de retour, donnees gardees', [await boss.short('POST', 'admin/sign-in', { password: 'motdepasse1' }), await boss.short('POST', 'admin/sign-in', { password: 'motdepasse2' }), (await boss.boot()).users.length], ['401 password', 200, 3]);
  const kept = fs.readdirSync(copies); same('30 copies gardees', [kept.filter(f => f.startsWith('inventory_')).length, kept.includes('note.txt')], [30, true]);
}

async function sessions(browser, errors) {
  const M = 1500, dir = temp(), { url } = await serve(dir, { MINUTE_MS: String(M) }), admin = client(url);
  await admin('POST', 'admin/sign-in', { password: 'motdepasse1' }); await admin('PUT', 'users', { users: [LEA, MARC] }); await admin('PUT', 'settings', { idleMinutes: '720' });
  const { code } = await admin('POST', 'users/password', { login: 'lea.r' }), marcCode = (await admin('POST', 'users/password', { login: 'marc.p' })).code;
  const open = async context => { const p = await (context || await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); await p.goto(url); return p; };
  const enter = async (p, login, password) => { await p.fill('#loginInput', login); await p.fill('#loginPassword', password); await p.click('#signIn button[type=submit]'); };
  const inside = p => p.waitForSelector('#signIn', { state: 'hidden' }), message = async p => { await p.waitForSelector('#modalText'); return p.textContent('#modalText'); };
  const form = p => p.evaluate(() => [loginInput.value, loginPassword.value, document.activeElement.id]);
  const keepAdmin = setInterval(() => admin('POST', 'alive', { idle: 0 }), M / 2);
  const one = await open(), two = await open();
  await enter(one, 'lea.r', 'faux'); await one.waitForFunction(() => loginError.textContent);
  same('mauvais mot de passe', (await one.textContent('#loginError')).startsWith('Nom de connexion ou mot de passe incorrect.'), true);
  await enter(one, 'lea.r', code); await one.waitForSelector('#loginNew'); await one.fill('#loginNew', 'secret-lea'); await one.fill('#loginNew2', 'autre-chose'); await one.click('#signIn button[type=submit]');
  same('deux saisies differentes', await one.textContent('#loginError'), 'Les deux mots de passe sont différents.');
  await one.fill('#loginNew2', 'secret-lea'); await one.click('#signIn button[type=submit]'); await inside(one);
  // Same browser: one session
  const tab = await open(one.context()); same('deuxieme onglet deja connecte', await tab.isVisible('#signIn'), false);
  same('une session pour deux onglets', (await admin('GET', 'sessions')).sessions.filter(s => s.login === 'lea.r').length, 1);
  // Other browser
  await enter(two, 'lea.r', 'faux'); await two.waitForFunction(() => loginError.textContent); same('rien n est dit avant le bon mot de passe', await two.isVisible('#modalText'), false);
  await enter(two, 'lea.r', 'secret-lea'); same('deja connecte ailleurs', [(await message(two)).startsWith('Vous êtes déjà connecté ailleurs.'), await two.locator('.modal-actions button').allInnerTexts()], [true, ['Annuler', 'Continuer ici']]);
  await two.click('#modalCancel'); await pause(200); same('annuler : rien ne change', [await two.isVisible('#signIn'), (await admin('GET', 'sessions')).sessions.filter(s => s.login === 'lea.r').length, await one.isVisible('#signIn')], [true, 1, false]);
  // An entry not sent yet when the session is closed is not lost
  await tab.close(); await one.route('**/api/rows', route => route.abort()); await one.fill('#articleInput', 'GARDE1'); await one.fill('#quantityInput', '4'); await one.click('#addBtn');
  await enter(two, 'lea.r', 'secret-lea'); await two.click('#modalConfirm'); await inside(two);
  same('session fermee : message', await message(one), 'Votre session a été fermée : ce compte vient d’être ouvert ailleurs.');
  same('page fermee', [await one.isVisible('#signIn'), await one.evaluate(() => [CONFIG.SERVER.me, CONFIG.SERVER.inventories])], [true, [null, {}]]);
  await one.unroute('**/api/rows'); await one.click('#modalConfirm');
  same('ferme ailleurs : nom rempli, curseur au mot de passe', await form(one), ['lea.r', '', 'loginPassword']);
  await one.keyboard.press('Enter'); await pause(200); same('jamais de reconnexion sans mot de passe', [await one.isVisible('#signIn'), await one.evaluate(() => CONFIG.SERVER.me)], [true, null]);
  await enter(one, 'marc.p', marcCode); await one.waitForSelector('#loginNew'); await one.fill('#loginNew', 'secret-marc'); await one.fill('#loginNew2', 'secret-marc'); await one.click('#signIn button[type=submit]'); await inside(one); await pause(400);
  same('saisie d une autre personne pas envoyee', Object.keys(disk(dir).inventories), []);
  await one.click('#signOut'); await one.waitForSelector('#signIn[open]'); same('depart normal : pas de message', await one.isVisible('#modalText'), false);
  same('depart voulu : page vide', await form(one), ['', '', 'loginInput']); await one.reload(); same('toujours vide apres actualisation', await form(one), ['', '', 'loginInput']);
  await enter(one, 'lea.r', 'secret-lea'); await one.click('#modalConfirm'); await inside(one); await one.waitForFunction(() => tableBody.textContent.includes('GARDE1'));
  same('saisie gardee puis envoyee une fois', [disk(dir).inventories['INV-2026-12-08'].map(r => [r.article, r.quantity, r.createdBy]), await one.evaluate(() => localStorage.inventory_unsent)], [[['GARDE1', 4, 'lea.r']], '[]']);
  // No sign of life for 2 minutes: no longer considered active
  await one.context().close(); await two.waitForSelector('#modalText'); await two.click('#modalConfirm');
  const quick = client(url); same('encore active juste apres', await quick.short('POST', 'sign-in', { login: 'lea.r', password: 'secret-lea' }), '409 elsewhere');
  await pause(2 * M + 200); same('silencieuse depuis 2 minutes', [(await admin('GET', 'sessions')).sessions.map(s => s.login), await quick.short('POST', 'sign-in', { login: 'lea.r', password: 'secret-lea' })], [[''], 200]);
  await quick('POST', 'sign-out', {});
  // List of signed-in people and sign-out by the administrator
  await enter(two, 'lea.r', 'secret-lea'); await inside(two);
  const panel = await open(); await panel.goto(`${url}/settings_multilingue.html`); await panel.fill('#adminPassword', 'motdepasse1'); await panel.click('#adminDialog button[type=submit]');
  same('administrateur aussi : deja connecte ailleurs', (await message(panel)).startsWith('Vous êtes déjà connecté ailleurs.'), true);
  clearInterval(keepAdmin); await panel.click('#modalConfirm'); await panel.waitForSelector('#adminDialog', { state: 'hidden' });
  const line = panel.locator('#sessionsBody tr').filter({ hasText: 'lea.r' }); await line.waitFor();
  same('personnes connectees', [await panel.locator('#sessionsBody tr').count(), await line.locator('td').first().textContent(), await panel.locator('.badge-current', { hasText: 'Votre session' }).count()], [2, 'Lea Roy (lea.r)', 1]);
  await line.locator('button').click(); await panel.click('#modalConfirm');
  same('deconnecte par l administrateur', [await message(two), await two.isVisible('#signIn')], ['L’administrateur a fermé votre session.', true]); await two.click('#modalConfirm');
  same('la liste se met a jour', await line.waitFor({ state: 'detached' }).then(() => true, () => false), true);
  // Inactivity: 3 "minutes". The warning comes one minute before, and the server decides.
  await panel.evaluate(() => InventoryStore.saveSettings({ ...CONFIG.SERVER.settings, idleMinutes: '3' }));
  await enter(two, 'lea.r', 'secret-lea'); await inside(two); const began = Date.now();
  same('avertissement', [/vous serez déconnecté dans \d+ secondes/.test(await message(two)), Date.now() - began > 1.5 * M, await two.textContent('#modalConfirm')], [true, true, 'Rester connecté']);
  await two.click('#modalConfirm'); await pause(1.6 * M); same('rester connecte', [await two.isVisible('#signIn'), Date.now() - began > 3 * M], [false, true]);
  const second = await open(two.context()); await message(two); await second.mouse.click(5, 5);
  same('un geste dans un autre onglet suffit', await two.waitForSelector('#modalText', { state: 'detached', timeout: M }).then(() => true, () => false), true); await second.close();
  await two.waitForFunction(() => document.querySelector('#modalText')?.textContent.startsWith('Vous avez été déconnecté automatiquement'));
  same('deconnexion automatique', [await two.isVisible('#signIn'), await two.evaluate(() => CONFIG.SERVER.me)], [true, null]);
  await two.click('#modalConfirm'); same('inactivite : nom rempli, curseur au mot de passe', await form(two), ['lea.r', '', 'loginPassword']);
  await panel.waitForFunction(() => document.querySelector('#modalText')?.textContent.startsWith('Vous avez été déconnecté automatiquement'));
  same('administrateur aussi', await panel.isVisible('#adminDialog'), true);
  // Checked by the server: signs of life without any action are not enough
  const quiet = client(url); await quiet('POST', 'sign-in', { login: 'lea.r', password: 'secret-lea', force: true });
  for (let n = 0; n < 7; n++) { await pause(M / 2); await quiet('POST', 'alive', { idle: null }); }
  same('controle fait par le serveur', [await quiet.short('POST', 'alive', { idle: 0 }), (await quiet.boot()).ended.reason], ['401 ended', 'idle']);
}

async function moving(browser, errors) {
  const dir = temp(), { url } = await serve(dir), files = temp();
  const settings = 'file://' + path.join(ROOT, 'settings_multilingue.html');
  const pc = async stored => {
    const p = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce', acceptDownloads: true })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); await p.goto(settings);
    await p.evaluate(data => { localStorage.setItem('inventory_admin', '{"salt":"SELSECRET","hash":"HACHAGE"}'); sessionStorage.setItem('inventory_admin_session', '1'); for (const [key, value] of Object.entries(data)) localStorage.setItem(key, JSON.stringify(value)); }, stored); await p.reload(); return p;
  };
  const list = (...ids) => ({ current: ids[0], items: ids.map(id => ({ id, name: `Nom ${id}`, status: 'open' })) });
  const A = { inventory_list: list('INV-A', 'INV-B'), 'inventory_data:INV-A': [row('a1', 'X1', 5), row('a2', 'X2', 2, { type: 'Défectueux' })], 'inventory_data:INV-B': [{ article: 'y1', quantity: 3, type: 'Stock' }],
    inventory_catalog: { mode: 'block', items: [{ article: 'X1', name: 'Vis', barcode: '111' }, { article: 'X2', name: 'Ecrou', barcode: '' }] }, inventory_users: [LEA, CHEF], inventory_settings_v1: { theme: 'dark', useServer: true, idleMinutes: '30' } };
  const B = { inventory_list: list('INV-A'), 'inventory_data:INV-A': [row('b1', 'X1', 7, { createdBy: 'lea.r' }), row('b2', 'Z9', 1)], inventory_catalog: { mode: 'warn', items: [{ article: 'X1', name: 'Vis longue', barcode: '' }, { article: 'Z9', name: 'Clou', barcode: '111' }] }, inventory_users: [person('Lea', 'Rossi', 'lea.r')], inventory_settings_v1: { theme: 'light' } };
  const [one, two] = await Promise.all([pc(A), pc(B)]);
  const shot = p => p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'inventory_device').sort()));
  const save = async (p, name) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#makeFull')]); const file = path.join(files, name); await d.saveAs(file); return file; };
  const say = p => p.textContent('#fullMessage'), give = async (p, file, wanted) => { await p.setInputFiles('#fullFile', file); await p.waitForFunction(w => fullMessage.textContent.includes(w), wanted).catch(() => {}); };
  const before = await shot(one), fileA = await save(one, 'a.json'), fileB = await save(two, 'b.json'), text = fs.readFileSync(fileA, 'utf8');
  same('sauvegarde complete', [JSON.parse(text).counts, /SELSECRET|HACHAGE/.test(text), await shot(one) === before], [{ inventories: 2, rows: 3, quantity: 10, catalog: 2, users: 2 }, false, true]);
  await give(one, fileA, 'vérifiée'); same('sauvegarde verifiee', (await say(one)).startsWith('Sauvegarde vérifiée : elle peut être restaurée'), true);
  await give(one, fileB, 'différent'); same('autre contenu signale', (await say(one)).includes('son contenu est différent'), true);
  const broken = JSON.parse(text); broken.data.inventories['INV-A'].pop(); fs.writeFileSync(path.join(files, 'c.json'), JSON.stringify(broken)); fs.writeFileSync(path.join(files, 'd.json'), text.slice(0, 300));
  await give(one, path.join(files, 'c.json'), 'abîmé'); same('fichier abime', await say(one), 'Ce fichier est abîmé ou incomplet : refaites la sauvegarde.');
  await give(one, path.join(files, 'd.json'), 'n’est pas'); same('fichier coupe', await say(one), 'Ce fichier n’est pas une sauvegarde complète de l’application.');
  // Real restore in an empty browser
  const empty = await pc({}); await give(empty, fileA, 'différent'); await empty.click('#restoreFull'); const [saved] = await Promise.all([empty.waitForEvent('download'), Promise.all([empty.waitForEvent('load'), empty.click('#modalConfirm')])]);
  await saved.delete().catch(() => {}); await empty.waitForLoadState(); await give(empty, fileA, 'vérifiée'); same('restauration identique', [(await say(empty)).startsWith('Sauvegarde vérifiée'), await empty.evaluate(() => localStorage.inventory_admin.includes('HACHAGE'))], [true, true]);

  // Import to the server
  const admin = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage(); admin.setDefaultTimeout(8000); admin.on('pageerror', e => errors.push(e.message)); await admin.goto(`${url}/settings_multilingue.html`);
  await admin.fill('#adminPassword', 'motdepasse1'); await Promise.all([admin.waitForEvent('load'), admin.click('#adminDialog button[type=submit]')]);
  const bring = async () => { await admin.click('#importFull'); await admin.waitForFunction(() => /Import terminé|Attention/.test(fullMessage.textContent)); return say(admin); };
  const cells = () => admin.locator('#fullResult table').first().locator('tbody tr').evaluateAll(rows => rows.map(r => [...r.cells].slice(1).map(c => Number(c.textContent))));
  await give(admin, fileA, 'Vérifiez'); same('apercu : rien d enregistre', [disk(dir).inventories, await cells()], [{}, [[2, 1, 2], [3, 0, 3], [10, 0, 10], [2, 0, 2], [2, 0, 2]]]);
  same('import verifie', [(await bring()).startsWith('Import terminé et vérifié'), await cells()], [true, [[2, 1, 2, 2], [3, 0, 3, 3], [10, 0, 10, 10], [2, 0, 2, 2], [2, 0, 2, 2]]]);
  const first = disk(dir);
  same('copie exacte', [transfer.same(first.inventories['INV-A'], A['inventory_data:INV-A']), first.inventories['INV-B'][0].article, first.list, first.users, first.catalog.mode, first.settings.theme, first.settings.useServer], [true, 'Y1', A.inventory_list, [LEA, CHEF], 'block', 'dark', false]);
  same('copie de securite avant import', fs.readdirSync(path.join(dir, 'sauvegardes')).filter(f => f.startsWith('avant_import_')).length, 1);
  same('navigateur d origine intact', await shot(one) === before, true);
  await admin.reload(); await give(admin, fileA, 'Vérifiez'); await bring(); same('meme fichier deux fois', disk(dir).inventories, first.inventories);
  // Second PC: differences shown, nothing combined without a choice
  await admin.reload(); await give(admin, fileB, 'Vérifiez');
  same('differences montrees', await admin.locator('.differences tbody tr').evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.textContent)).sort()), [['X1', 'Stock', '7', '5'], ['X2', 'Défectueux', '—', '2'], ['Z9', 'Stock', '1', '—']]);
  same('meme nom, autre personne', (await admin.textContent('#fullResult')).includes('lea.r est déjà pris par une autre personne : son nom de connexion sera lea.ro'), true);
  await admin.locator('#fullResult select').first().selectOption('add'); await admin.waitForFunction(() => [...document.querySelectorAll('#fullResult tr')].some(r => r.cells[0].textContent === 'Quantité totale' && r.cells[3].textContent === '18'));
  same('deuxieme PC additionne', (await bring()).startsWith('Import terminé et vérifié'), true);
  const both = disk(dir);
  same('quantites et auteurs', [both.inventories['INV-A'].map(r => [r.article, r.quantity, r.modifiedBy || r.createdBy]), both.users.map(u => u.login), both.catalog.items.map(i => [i.article, i.name, i.barcode]), both.settings.theme], [[['X1', 12, 'lea.ro'], ['X2', 2, 'lea.r'], ['Z9', 1, 'lea.ro']], ['lea.r', 'eli.d', 'lea.ro'], [['X1', 'Vis', '111'], ['X2', 'Ecrou', ''], ['Z9', 'Clou', '']], 'dark']);
  await admin.reload(); await give(admin, fileB, 'Vérifiez'); await bring(); same('deuxieme fichier pas compte deux fois', disk(dir).inventories, both.inventories);
  // Calculations: separate inventory, keep the server, and data changed in the meantime
  const state = { list: list('INV-A'), inventories: { 'INV-A': [row('s1', 'X1', 1)] }, catalog: { mode: 'warn', items: [] }, users: [], settings: {} }, file = transfer.read(JSON.parse(fs.readFileSync(fileB, 'utf8')));
  const apart = transfer.plan(state, file, { inventories: { 'INV-A': 'separate' } }), kept = transfer.plan(state, file);
  same('inventaire separe', [Object.values(apart.next.inventories).map(rows => rows.length), transfer.same(transfer.counts(apart.next), apart.report.expected), apart.next.list.items.length], [[1, 2], true, 2]);
  same('garder le serveur', [kept.next.inventories, transfer.same(transfer.counts(kept.next), kept.report.expected)], [state.inventories, true]);
  const tool = client(url), outside = client(url);
  same('import reserve a l administrateur', [await outside.short('POST', 'transfer/preview', { file: {} }), await outside.short('POST', 'transfer/import', { file: {} })], ['401 admin', '401 admin']);
  await tool('POST', 'admin/sign-in', { password: 'motdepasse1', force: true });
  same('serveur change pendant la verification', [await tool.short('POST', 'transfer/import', { file: JSON.parse(text), stamp: 'vieux' }), await tool.short('POST', 'transfer/preview', { file: { type: 'x' } })], ['409 changed', '400 not-backup']);
}

(async () => {
  setTimeout(() => { console.log('ECHEC delai depasse'); children.forEach(c => c.kill()); process.exit(1); }, 58000).unref();
  const browser = await chromium.launch(), errors = [];
  await Promise.all([passwords(), sessions(browser, errors), moving(browser, errors)].map((part, n) => part.catch(error => { failed++; console.log(`ECHEC partie ${n + 1} : ${error.stack.split('\n').filter(l => /Error|sessions\.js|waiting|exceeded/.test(l)).slice(0, 4).join('\n').slice(0, 500)}`); })));
  same('erreurs JavaScript', errors, []);
  await browser.close(); children.forEach(child => child.kill());
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  console.log(failed ? `${failed} echec(s) sur ${total}` : `OK ${total}/${total}`); process.exit(failed ? 1 : 0);
})();
