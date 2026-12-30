// Check of the server mode: node tests/server.js (needs Playwright). Prints only failures and a total.
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { diff, apply } = require('../sync.js'), confirmAll = require('./popup.js'), { tool } = confirmAll;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-srv-')), SERVER = path.join(__dirname, '../server/server.js');
let total = 0, failed = 0, child;
function same(name, actual, expected) {
  total++;
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) { failed++; console.log(`ECHEC ${name}\n  obtenu  ${a}\n  attendu ${e}`); }
}
const start = (port, extra = {}) => new Promise((resolve, reject) => {
  child = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(port), DATA_DIR: tmp, ...extra } });
  child.stdout.on('data', data => { const found = /:(\d+)\s*$/.exec(String(data)); if (found) resolve(Number(found[1])); });
  child.stderr.on('data', data => { console.log('SERVEUR', String(data)); reject(new Error('serveur')); });
});
const stop = () => new Promise(resolve => { child.once('exit', resolve); child.kill(); });
const row = (id, article, quantity) => ({ clientRowId: id, article, quantity, type: 'Stock' });

(async () => {
  setTimeout(() => { console.log('ECHEC delai depasse'); child?.kill(); process.exit(1); }, 60000).unref();
  // Calculation of the differences
  same('ecarts cumules', apply(apply([row('1', 'A', 5)], diff([row('1', 'A', 5)], [row('1', 'A', 6)])), diff([row('1', 'A', 5)], [row('1', 'A', 7)]))[0].quantity, 8);
  same('meme article ajoute deux fois', apply([row('1', 'A', 5)], [{ op: 'add', row: row('2', 'A', 2) }]).map(r => [r.clientRowId, r.quantity]), [['1', 7]]);

  same('sans mot de passe, pas de demarrage', spawnSync(process.execPath, [SERVER], { env: { ...process.env, PORT: '0', DATA_DIR: path.join(tmp, 'vide'), ADMIN_PASSWORD: 'court' } }).status, 1);
  const port = await start(0, { ADMIN_PASSWORD: 'motdepasse1' }), URL_ = `http://127.0.0.1:${port}`;

  // Refused access
  const call = async (method, route, body, headers = { 'Content-Type': 'application/json' }) => (await fetch(`${URL_}/api/${route}`, { method, headers, body: body && JSON.stringify(body) })).status;
  same('sans connexion', [await call('GET', 'rows?id=INV-2026-12-08'), await call('POST', 'rows', { id: 'INV-2026-12-08', batch: 'x', ops: [] }), await call('PUT', 'settings', { inventoryId: 'X' }), await call('PUT', 'users', { users: [] }), await call('PUT', 'admin/password', { password: 'motdepasse2' })], [401, 401, 401, 401, 401]);
  same('formulaire externe refuse', await call('POST', 'admin/sign-in', { password: 'motdepasse1' }, { 'Content-Type': 'text/plain' }), 415);
  same('fichiers prives', await Promise.all(['/server/data/inventory.json', '/server/server.js', '/..%2fserver/server.js', '/.git/config', '/CLAUDE.md', '/constructor'].map(async p => (await fetch(URL_ + p)).status)), [404, 404, 404, 404, 404, 404]);
  same('route piegee', await call('GET', '__proto__'), 404);

  const browser = await chromium.launch(), errors = [], codes = {};
  const seen = text => { const found = /^Code provisoire de (\S+) :\n(\w+)/.exec(text); if (found) codes[found[1]] = found[2]; };
  const open = async url => {
    const p = await (await browser.newContext({ locale: 'fr-FR', reducedMotion: 'reduce' })).newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text())) errors.push(m.text()); });
    await p.goto(url); await confirmAll(p, seen); return p;
  };
  // The administrator creates the users
  const admin = await open(`${URL_}/settings_multilingue.html`);
  await admin.fill('#adminPassword', 'mauvais'); await admin.click('#adminDialog button[type=submit]'); await admin.waitForFunction(() => adminError.textContent);
  same('mauvais mot de passe', await admin.textContent('#adminError'), 'Mot de passe incorrect.');
  await admin.fill('#adminPassword', 'motdepasse1'); await admin.click('#adminDialog button[type=submit]'); await admin.waitForSelector('#adminDialog', { state: 'hidden' });
  for (const [first, last, role] of [['Marie', 'Martin', 'leader'], ['Marie', 'Moreau', 'user']]) {
    await admin.fill('#userFirst', first); await admin.fill('#userLast', last); await admin.selectOption('#userRole', role);
    await admin.click('#userForm button'); await admin.waitForFunction(l => usersBody.textContent.includes(l) && usersMessage.textContent.includes('ajouté') && !document.querySelector('.modal-overlay'), last); await admin.waitForTimeout(150);
  }
  same('roles', await admin.locator('#usersBody td:nth-child(3)').allInnerTexts(), ['Chef d’équipe', 'Utilisateur']);
  const settings = async change => { await admin.reload(); await change(); await admin.click('#saveSettings'); await admin.waitForFunction(() => saveStatus.textContent.includes('serveur')); };

  // Two PCs at the same time
  const chosen = {};
  const signIn = async (p, login) => { // First time: with the temporary code, then choice of the password.
    await p.waitForTimeout(150); if (await p.isVisible('#modalConfirm')) await p.click('#modalConfirm'); // Message of a closed session.
    await p.fill('#loginInput', login); await p.fill('#loginPassword', chosen[login] || codes[login]); await p.click('#signIn button[type=submit]');
    if (chosen[login]) return;
    await p.waitForSelector('#loginNew'); chosen[login] = 'secret-' + login;
    await p.fill('#loginNew', chosen[login]); await p.fill('#loginNew2', chosen[login]); await p.click('#signIn button[type=submit]');
  };
  const add = async (p, article, quantity = 1) => { await p.fill('#articleInput', article); await p.fill('#quantityInput', String(quantity)); await p.click('#addBtn'); };
  const list = p => p.locator('#tableBody tr').evaluateAll(rows => rows.map(r => r.children[1].textContent + '=' + r.children[2].textContent).sort());
  const stored = () => JSON.parse(fs.readFileSync(path.join(tmp, 'inventory.json'), 'utf8')).inventories['INV-2026-12-08'].map(r => `${r.article}=${r.quantity}`).sort();
  const wait = (p, expected) => p.waitForFunction(e => JSON.stringify([...tableBody.rows].map(r => r.children[1].textContent + '=' + r.children[2].textContent).sort()) === e, JSON.stringify(expected)).catch(() => {});
  const [one, two] = [await open(URL_), await open(URL_)];
  same('listes cachees avant connexion', await one.evaluate(() => [CONFIG.SERVER.inventories, CONFIG.SERVER.users, CONFIG.SERVER.me]), [{}, [], null]);
  await signIn(one, 'marie.m'); await signIn(two, 'marie.mo');
  await one.waitForSelector('#signIn', { state: 'hidden' }); await two.waitForSelector('#signIn', { state: 'hidden' });
  await Promise.all([one, two].map(async p => { for (let i = 0; i < 5; i++) await add(p, 'A1'); }));
  await add(one, 'B1', 3); await add(two, 'C1', 4);
  await Promise.all([wait(one, ['A1=10', 'B1=3', 'C1=4']), wait(two, ['A1=10', 'B1=3', 'C1=4'])]);
  same('deux PC, rien de perdu', [await list(one), await list(two), stored()], Array(3).fill(['A1=10', 'B1=3', 'C1=4']));
  const row0 = JSON.parse(fs.readFileSync(path.join(tmp, 'inventory.json'), 'utf8')).inventories['INV-2026-12-08'].find(r => r.article === 'C1');
  same('auteur', row0.createdBy, 'marie.mo');

  // Network cut: entry resumes without duplicates; the session must be opened again after a restart
  await one.route('**/api/rows', async route => { await route.fetch(); await route.abort(); }, { times: 1 });
  await add(one, 'D1', 2); await one.waitForFunction(() => statusMessage.textContent.includes('ne répond pas'));
  await wait(two, ['A1=10', 'B1=3', 'C1=4', 'D1=2']); await one.waitForTimeout(4500);
  same('reponse perdue, pas de doublon', [stored(), await list(one)], Array(2).fill(['A1=10', 'B1=3', 'C1=4', 'D1=2']));

  // Rules decided by the administrator
  await settings(() => admin.selectOption('[name=entryAccess]', 'leaders'));
  await two.waitForSelector('#signIn[open]'); await signIn(two, 'marie.mo'); await two.waitForFunction(() => loginError.textContent);
  same('chefs seulement', [await two.textContent('#loginError'), await one.isVisible('#signIn')], ['La saisie est réservée aux chefs d’équipe.', false]);
  const statusOf = async value => { await admin.reload(); await admin.locator('#inventoriesBody tr').last().locator('select').first().selectOption(value); await admin.waitForFunction(() => inventoriesMessage.textContent === 'Statut changé.'); };
  await statusOf('closed');
  await one.waitForSelector('#lockNotice:not([hidden])');
  same('ferme pour tous', await one.isDisabled('#addBtn'), true);
  same('ferme aussi cote serveur', await one.evaluate(() => InventoryStore.api('POST', 'rows', { id: 'INV-2026-12-08', batch: 'z', ops: [] }).catch(e => e.message)), 'closed');
  await statusOf('open'); await one.waitForSelector('#lockNotice', { state: 'hidden' });
  same('donnees non valides', await one.evaluate(async () => Promise.all([{ op: 'add', row: { article: 'X', quantity: -1, type: 'Stock', clientRowId: 'q' } }, { op: 'add', row: { article: 'X', quantity: 1, type: 'Autre', clientRowId: 'q' } }, { op: 'x' }].map((op, i) =>
    InventoryStore.api('POST', 'rows', { id: 'INV-2026-12-08', batch: 'bad' + i, ops: [op] }).catch(e => e.status)))), [400, 400, 400]);

  // New inventory: everyone moves to it, the old one stays accessible
  await admin.fill('#newId', 'INV-2027'); await admin.click('#newInventory button'); await admin.waitForFunction(() => inventoriesMessage.textContent.includes('créé'));
  await one.waitForFunction(() => window.inventorySelect && inventorySelect.value === 'INV-2027');
  await add(one, 'N1'); await one.waitForTimeout(300);
  same('range dans le nouveau', JSON.parse(fs.readFileSync(path.join(tmp, 'inventory.json'), 'utf8')).inventories['INV-2027'].map(r => r.article), ['N1']);
  await one.selectOption('#inventorySelect', 'INV-2026-12-08'); await wait(one, ['A1=10', 'B1=3', 'C1=4', 'D1=2']);
  await add(one, 'E1'); await one.waitForTimeout(300);
  same('ancien toujours utilisable', stored(), ['A1=10', 'B1=3', 'C1=4', 'D1=2', 'E1=1']);
  same('inventaire rempli non supprimable', await admin.evaluate(() => InventoryStore.api('PUT', 'inventories', { current: 'INV-2027', items: [{ id: 'INV-2027', name: '', status: 'open' }] }).catch(e => e.message)), 'not-empty');
  same('liste reservee a l administrateur', await one.evaluate(() => InventoryStore.api('PUT', 'inventories', InventoryList.data()).catch(e => e.status)), 401);

  // Shared catalogue, also checked by the server
  await admin.reload(); await admin.fill('#itemArticle', 'E1'); await admin.fill('#itemName', 'Ecrou'); await admin.click('#itemForm button[type=submit]'); await admin.waitForFunction(() => catalogMessage.textContent === 'Article enregistré.');
  await admin.selectOption('#catalogMode', 'block'); await admin.waitForFunction(() => catalogMessage.textContent === 'Réglage enregistré.');
  await one.waitForFunction(() => window.InventoryCatalog?.blocks());
  same('catalogue partage', await one.locator('.item-name').allInnerTexts(), ['Ecrou']);
  same('refus par le serveur', await one.evaluate(() => InventoryStore.api('POST', 'rows', { id: 'INV-2026-12-08', batch: 'cat', ops: [{ op: 'add', row: { article: 'ZZ', quantity: 1, type: 'Stock', clientRowId: 'zz' } }] }).catch(e => e.message)), 'catalog');
  await one.locator('.edit-btn').first().click(); await one.selectOption('#typeInput', 'Défectueux'); await one.click('#addBtn'); await one.waitForTimeout(300);
  same('ancienne ligne corrigeable', JSON.parse(fs.readFileSync(path.join(tmp, 'inventory.json'), 'utf8')).inventories['INV-2026-12-08'].filter(r => r.type !== 'Stock').length, 1);
  same('catalogue reserve a l administrateur', await one.evaluate(() => InventoryStore.api('PUT', 'catalog', { mode: 'off', items: [] }).catch(e => e.status)), 401);

  // Excel folder, simulated by the private folder of the browser
  const useFolder = p => p.evaluate(() => { window.showDirectoryPicker = () => navigator.storage.getDirectory().then(d => d.getDirectoryHandle('Excel', { create: true })); });
  const files = p => p.evaluate(async () => { const d = await InventoryFiles.current(), names = []; for await (const name of d.keys()) names.push(name.replace(/copie_.*/, 'copie')); return names.sort(); });
  await admin.reload(); await useFolder(admin); await admin.click('#chooseFolder'); await admin.waitForFunction(() => inventoriesMessage.textContent === 'Dossier choisi.');
  await admin.reload(); await admin.fill('#newId', 'INV-2027-B'); await admin.click('#newInventory button'); await admin.waitForFunction(() => inventoriesMessage.textContent.includes('.xlsx'));
  same('Excel a la creation', [await admin.textContent('#inventoriesMessage'), await files(admin)], ['Inventaire créé. Il est maintenant en cours. inventaire_2027.xlsx enregistré dans le dossier « Excel ».', ['inventaire_2027.xlsx']]);
  const sheets = () => admin.evaluate(async () => [...(await (await (await (await InventoryFiles.current()).getFileHandle('inventaire_2027.xlsx')).getFile()).text()).matchAll(/<sheet name="([^"]*)"/g)].map(m => m[1]));
  same('un onglet par inventaire', await sheets(), ['INV-2027', 'INV-2027-B']);
  const again = () => admin.evaluate(() => InventoryFiles.save('2027').then(reply => reply.text));
  await again(); same('remplace sans copie', await files(admin), ['inventaire_2027.xlsx']);
  await admin.evaluate(async () => { const w = await (await (await InventoryFiles.current()).getFileHandle('inventaire_2027.xlsx')).createWritable(); await w.write('modifie a la main'); await w.close(); });
  const answer = await again(); same('fichier modifie garde', [answer.includes('il est gardé sous le nom'), await files(admin)], [true, ['inventaire_2027.xlsx', 'inventaire_2027_copie']]);

  // List back to zero: offered only to the administrator, because the list is shared
  const press = async p => { const [d] = await Promise.all([p.waitForEvent('download'), tool(p, '#exportExcelBtn')]); await d.delete(); await p.waitForTimeout(150); return p.isVisible('#modalConfirm'); };
  await one.waitForFunction(() => InventoryList.data().current === 'INV-2027-B'); await one.selectOption('#inventorySelect', 'INV-2027'); await wait(one, ['N1⚠ Inconnu=1']);
  same('pas pour un chef sans mot de passe administrateur', await press(one), false);
  const chief = await admin.context().newPage(); chief.setDefaultTimeout(6000); await chief.goto(URL_); await signIn(chief, 'marie.m'); await chief.click('#modalConfirm'); await chief.waitForSelector('#signIn', { state: 'hidden' });
  await chief.goto(`${URL_}/settings_multilingue.html`); await confirmAll(chief, seen);
  same('chef d equipe : lecture seule', [await chief.isVisible('#readOnly'), await chief.isDisabled('#newInventory button'), await chief.locator('#usersBody tr').count() > 1, await chief.evaluate(() => InventoryStore.api('PUT', 'catalog', { mode: 'off', items: [] }).catch(e => e.status))], [true, true, true, 401]);
  // Rights of a team leader: checked by the server, whatever the browser sends
  const put = async (route, change = () => {}) => {
    const value = await chief.evaluate(r => { const s = CONFIG.SERVER; return { users: { users: s.users, revision: s.usersRevision }, inventories: { ...s.list, revision: s.listRevision }, catalog: { ...s.catalog, revision: s.catalogRevision } }[r]; }, route);
    change(value); return chief.evaluate(([r, v]) => InventoryStore.api('PUT', r, v).then(() => 200, e => `${e.status} ${e.message}`), [route, value]);
  };
  same('sans droit', [await put('users'), await put('inventories'), await put('catalog')], ['401 admin', '401 admin', '401 admin']);
  const boss = await open(`${URL_}/settings_multilingue.html`); await boss.fill('#adminPassword', 'motdepasse1'); await Promise.all([boss.waitForEvent('load'), boss.click('#adminDialog button[type=submit]')]);
  const boxes = boss.locator('#usersBody tr').filter({ hasText: 'marie.m' }).first().locator('.right input');
  for (const n of [0, 1, 2]) { await boxes.nth(n).check(); await boss.waitForTimeout(150); }
  same('ancienne version refusee', await put('users'), '409 changed'); await chief.reload();
  same('chef : interdits', [await put('users', v => { v.users.find(u => u.role === "user").role = "leader"; }), await put('users', v => { v.users.find(u => u.login === "marie.m").rights = ["users"]; }), await put('users', v => { v.users = v.users.filter(u => u.role !== "leader"); }),
    await put('users', v => { v.users.find(u => u.role === "leader").active = false; }), await put('inventories', v => { v.items = v.items.filter(i => i.id === v.current); }), await put('inventories', v => { v.items.push({ id: "T", name: "", status: "open", tab: "INV-2027" }); })],
    ['403 rights', '403 rights', '403 rights', '403 rights', '409 not-empty', '403 rights']);
  same('chef : ni mot de passe ni reglages', await chief.evaluate(() => Promise.all([['admin/password', { password: 'motdepasse9' }], ['settings', {}]].map(([r, b]) => InventoryStore.api('PUT', r, b).then(() => 200, e => e.status)))), [401, 401]);
  await chief.fill('#userFirst', 'Zoé'); await chief.fill('#userLast', 'Petit'); await chief.click('#userForm button');
  for (let n = 0; n < 60 && !codes['zoe.p']; n++) await chief.waitForTimeout(50); // Its temporary code is shown in a popup: write in the page only once it is closed.
  await chief.waitForFunction(() => usersBody.textContent.includes('zoe.p') && !document.querySelector('dialog[open]'));
  await chief.fill('#itemArticle', 'ZZ1'); await chief.click('#itemForm button'); await chief.waitForFunction(() => catalogBody.textContent.includes('ZZ1'));
  const onDisk = () => JSON.parse(fs.readFileSync(path.join(tmp, 'inventory.json'), 'utf8'));
  same('chef : ajouts gardes', [onDisk().users.find(x => x.login === 'zoe.p').role, onDisk().catalog.items.some(x => x.article === 'ZZ1')], ['user', true]);
  await chief.locator('#catalogBody tr').filter({ hasText: 'ZZ1' }).locator('button').nth(1).click(); await chief.waitForFunction(() => !catalogBody.textContent.includes('ZZ1'));
  same('bon statut dans la page', [await chief.isDisabled('#userRole'), await chief.isDisabled('#newId'), await chief.isVisible('#backToEntry')], [true, false, true]);
  await boss.context().close();
  await chief.click('#unlock'); await chief.fill('#adminPassword', 'motdepasse1'); await Promise.all([chief.waitForEvent('load'), chief.click('#adminDialog button[type=submit]')]); same('chef puis administrateur', [await chief.isVisible('#readOnly'), await chief.isDisabled('#newInventory button')], [false, false]);
  await chief.goto(URL_); await chief.selectOption('#inventorySelect', 'INV-2027'); await wait(chief, ['N1⚠ Inconnu=1']); await add(chief, 'E1');
  await tool(chief, '#exportExcelBtn'); await chief.waitForSelector('#modalConfirm'); await Promise.all([chief.waitForEvent('load'), chief.click('#modalConfirm')]);
  const kept = JSON.parse(fs.readFileSync(path.join(tmp, 'inventory.json'), 'utf8'));
  same('archive, rien de perdu', [kept.inventories['INV-2027'].map(r => r.article), kept.list.items.find(i => i.id === 'INV-2027').status, kept.list.current, await chief.locator('#tableBody .edit-btn').count()], [['N1', 'E1'], 'archived', 'INV-2027-B', 0]);
  await chief.close();

  // A PC that opens the old page is sent to the server, or locked if it does not answer
  const file = name => 'file://' + path.join(__dirname, '..', name).replaceAll('\\', '/');
  const local = await open(file('settings_multilingue.html'));
  await local.fill('#adminPassword', 'motdepasse1'); await local.fill('#adminPassword2', 'motdepasse1'); await local.click('#adminDialog button[type=submit]'); await local.waitForSelector('#adminDialog', { state: 'hidden' });
  await local.fill('[name=serverUrl]', URL_); await local.click('#testServer'); await local.waitForFunction(() => /trouvé|Aucun/.test(serverResult.textContent));
  same('test du serveur', await local.textContent('#serverResult'), 'Serveur trouvé.');
  await local.check('[name=useServer]', { force: true }); await local.click('#saveSettings');
  await local.goto(file('index.html')); await local.waitForURL(`${URL_}/`);
  await stop();
  await local.goto(file('index.html')); await local.waitForSelector('#serverNotice:not([hidden])');
  same('serveur absent : bloque', await local.isDisabled('#addBtn'), true);
  same('nouveau mot de passe admin', spawnSync(process.execPath, [path.join(__dirname, '../server/reset-admin.js')], { env: { ...process.env, DATA_DIR: tmp, ADMIN_PASSWORD: 'motdepasse3' } }).status, 0);
  await start(port);
  same('admin apres remplacement', [await call('POST', 'admin/sign-in', { password: 'motdepasse3' }), await call('POST', 'admin/sign-in', { password: 'motdepasse1' })], [200, 401]);
  same('donnees gardees au redemarrage', stored(), ['A1=10', 'B1=3', 'C1=4', 'D1=2', 'E1=1']);
  for (let i = 0; i < 10; i++) await call('POST', 'admin/sign-in', { password: 'x' });
  same('trop d essais', await call('POST', 'admin/sign-in', { password: 'motdepasse3' }), 429);

  same('erreurs JavaScript', errors, []);
  await browser.close(); await stop();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failed ? `${failed} echec(s) sur ${total}` : `OK ${total}/${total}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e.message); child?.kill(); process.exit(1); });
