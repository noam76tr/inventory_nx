// Full check in a browser: node tests/check.js (needs Playwright).
// Prints only failures and a total.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const page = name => 'file://' + path.join(__dirname, '..', name).replaceAll('\\', '/');
const APP = page('index.html'), SETTINGS = page('settings_multilingue.html');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-'));
let total = 0, failed = 0, files = 0;
function same(name, actual, expected) {
  total++;
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) { failed++; console.log(`ECHEC ${name}\n  obtenu  ${a}\n  attendu ${e}`); }
}
const confirmAll = require('./popup.js'), { tool } = confirmAll, sheetsOf = require('./xlsx.js');
(async () => {
  same('aucun popup du navigateur', fs.readdirSync(path.join(__dirname, '..')).filter(f => f.endsWith('.js') && /(?<![.\w])(alert|confirm|prompt)\(/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')) && f !== 'zxing.min.js' && f !== 'popup.js'), []);
  const browser = await chromium.launch();
  const limit = setTimeout(() => { console.log('ECHEC delai depasse'); process.exit(1); }, 60000); limit.unref();
  const errors = [];
  // By default the administrator is already signed in (the settings are reserved for them).
  const open = async (url, locale = 'fr-FR', admin = true) => {
    const p = await (await browser.newContext({ locale })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(4000);
    await p.goto(url);
    if (admin) { await p.evaluate(() => { localStorage.setItem('inventory_admin', '{}'); sessionStorage.setItem('inventory_admin_session', '1'); }); await p.reload(); }
    return p;
  };
  // French words left on an English page (language names excepted).
  const french = p => p.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), found = [];
    while (walker.nextNode()) { const { nodeValue, parentElement } = walker.currentNode; if (!['SCRIPT', 'STYLE'].includes(parentElement.tagName) && /[éèàçêœ«»]|\b(le|la|les|des|une|dans|avec|pour|sur)\b/i.test(nodeValue) && nodeValue.trim() !== 'Français') found.push(nodeValue.trim()); }
    return found;
  });
  const text = (p, id) => p.textContent(id), count = p => p.locator('#tableBody tr').count();
  const add = async (p, article, quantity = 1) => {
    await p.fill('#articleInput', article); await p.fill('#quantityInput', String(quantity)); await p.click('#addBtn');
  };
  const download = async (p, id, file) => {
    const [d] = await Promise.all([p.waitForEvent('download'), tool(p, id)]);
    await d.saveAs(path.join(tmp, file));
    return fs.readFileSync(path.join(tmp, file), 'utf8');
  };
  const choose = async (p, content, answer) => {
    const file = path.join(tmp, `import${++files}.json`);
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
    await p.setInputFiles('#importFile', file);
    if (answer) { await p.waitForSelector('#modalOverlay:not(.hidden)'); await p.click(answer); }
    await p.waitForTimeout(100);
  };
  const breakStorage = p => p.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('plein'); }; });
  const FAILED = 'Impossible de sauvegarder localement. Vérifiez le stockage du navigateur.';

  const create = async (p, id, name = '') => { await p.fill('#newId', id); await p.fill('#newName', name); await p.click('#newInventory button'); await p.waitForTimeout(30); };
  const line = (p, id) => p.locator('#inventoriesBody tr').filter({ has: p.locator('strong', { hasText: new RegExp(`^${id}$`) }) });

  // Independent parts, run together: each has its own pages. A new check goes in the part of its page.
  await Promise.all([(async () => {
  // Settings
  const s = await open(SETTINGS);
  const selects = () => s.evaluate(() => ['entryAccess', 'defaultLanguage', 'theme'].map(n => document.querySelector(`[name=${n}]`).value));
  same('parametres par defaut', await selects(), ['all', 'fr', 'light']);
  await s.selectOption('[name=theme]', 'dark'); await s.uncheck('[name=exportCsv]', { force: true });
  await s.click('#saveSettings'); await s.reload();
  same('parametres gardes', await selects(), ['all', 'fr', 'dark']);
  // Do not save, and default values in their section
  same('rien a enregistrer : pas de barre', await s.isVisible('.form-footer'), false);
  await s.selectOption('[name=theme]', 'light'); await s.selectOption('[name=defaultLanguage]', 'en'); await s.click('#cancelSettings');
  same('modifications abandonnees', [await selects(), await text(s, 'h1'), await s.isVisible('#cancelSettings'), await s.evaluate(() => JSON.parse(localStorage.inventory_settings_v1).theme)], [['all', 'fr', 'dark'], 'Paramètres', false, 'dark']);
  await s.click('#defaults #resetSettings'); await s.click('#modalConfirm'); same('valeurs par defaut a confirmer', [await selects(), await s.isVisible('#cancelSettings')], [['all', 'fr', 'light'], true]);
  await s.click('#cancelSettings'); same('valeurs par defaut abandonnees', await selects(), ['all', 'fr', 'dark']);
  // SharePoint: options hidden until it is turned on
  const sharepoint = () => s.isVisible('#sharepointOptions'), choice = '[name=useSharepoint]';
  const states = [await sharepoint()];
  await s.check(choice, { force: true }); states.push(await sharepoint()); await s.click('#cancelSettings'); states.push(await sharepoint());
  await s.check(choice, { force: true }); await s.click('#saveSettings'); await s.reload(); states.push(await sharepoint());
  await s.uncheck(choice, { force: true }); await s.click('#saveSettings'); await s.reload(); states.push(await sharepoint());
  same('options SharePoint', states, [false, true, false, true, false]);
  // Menu that follows the scrolling, in order and without skipping a section
  const active = () => s.locator('.nav-link.active').evaluateAll(l => l.map(x => x.hash).join());
  const seen = await s.evaluate(async () => {
    document.documentElement.style.scrollBehavior = 'auto'; const out = [], end = document.documentElement.scrollHeight - innerHeight;
    for (let y = 0; y <= end + 60; y += 60) { scrollTo(0, y); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const now = document.querySelector('.nav-link.active').hash; if (out.at(-1) !== now) out.push(now); }
    return out;
  });
  same('menu suit le defilement', seen, await s.locator('.nav-link').evaluateAll(l => l.map(x => x.hash)));
  await s.click('.nav-link[href="#appearance"]'); await s.waitForTimeout(150); same('rubrique cliquee', await active(), '#appearance');
  await s.mouse.move(700, 300); await s.mouse.wheel(0, -20000); await s.waitForTimeout(200); same('retour en haut', await active(), '#general');
  await s.goto(APP);
  same('bouton CSV masque', await s.isVisible('#exportCsvBtn'), false);

  same('options sans effet', await s.goto(SETTINGS).then(() => s.evaluate(() => {
    const soon = [...document.querySelectorAll('.soon')].map(e => e.closest('label,button'));
    return [soon.length, soon.every(e => e.disabled || e.querySelector(':disabled')), document.querySelectorAll('[name]:disabled').length];
  })), [5, true, 4]);

  // Closed or archived inventory: read-only, export possible
  const l = await open(APP); await add(l, 'L1');
  for (const [status, label] of [['closed', 'Fermé'], ['archived', 'Archivé'], ['open', 'Ouvert']]) {
    await l.goto(SETTINGS); await line(l, 'INV-2026-12-08').locator('select >> nth=0').selectOption(status); await l.goto(APP);
    const locked = status !== 'open';
    same(`statut ${status}`, [await text(l, '#inventoryStatus'), await l.isVisible('#lockNotice'), await l.isDisabled('#addBtn'),
      await l.isDisabled('#articleInput'), await l.isDisabled('#resetBtn'), await l.isDisabled('#importBtn'), await count(l), await l.locator('.delete-btn').count()],
      [label, locked, locked, locked, locked, locked, 1, locked ? 0 : 1]);
    same(`export ${status}`, (await download(l, '#exportCsvBtn', 'l.csv')).includes('L1;1;Stock'), true);
  }

  // Simulated barcode scanner: fast typing, ending with nothing, Enter, Tab or a late Enter
  const c = await open(APP);
  const scan = async (code, end, delay = 0, gap = 5) => {
    await c.focus('#articleInput'); await c.keyboard.type(code, { delay: gap });
    if (delay) await c.waitForTimeout(delay);
    if (end) await c.keyboard.press(end);
    await c.waitForTimeout(300);
  };
  const quantities = () => c.locator('#tableBody tr td:nth-child(3)').allInnerTexts();
  await scan('3760123456789');
  same('scan desactive', [await count(c), await c.inputValue('#articleInput')], [0, '3760123456789']);
  await c.goto(SETTINGS); await c.check('[name=autoAddScan]', { force: true }); await c.click('#saveSettings'); await c.goto(APP);
  same('scan indique', await text(c, '#entryHint'), '▥ Scan activé');
  await scan('3760123456789'); await scan('3760123456789', 'Enter'); await scan('3760123456789', 'Tab'); await scan('3760123456789', 'Enter', 200);
  same('scan ajoute une fois', [await quantities(), await c.locator('.is-invalid').count()], [['4'], 0]);
  await scan('ABCDE', '', 0, 90);
  same('frappe normale non ajoutee', [await count(c), await c.inputValue('#articleInput')], [1, 'ABCDE']);
  await c.keyboard.press('Enter');
  same('frappe normale puis Entree', await count(c), 2);

  })(), (async () => {
  // Excel: one tab per inventory (uncompressed zip, so readable as text)
  const x = await open(APP);
  for (const id of ['INV-10', 'INV-2/A', 'INV-10 vide']) {
    await x.goto(SETTINGS); await create(x, id); await x.goto(APP);
    if (!id.includes('vide')) { await add(x, '00123', 4); await add(x, '=1+1 <&"é'); }
  }
  same('une seule annee : pas de choix', await x.isVisible('#exportYear'), false);
  const book = await download(x, '#exportExcelBtn', 'x.xlsx');
  same('onglets', [...book.matchAll(/<sheet name="([^"]*)"/g)].map(m => m[1]), ['INV-2-A', 'INV-10', 'INV-10 vide']);
  same('cellules', [book.split('<t xml:space="preserve">00123</t>').length, book.includes('=1+1 &lt;&amp;&quot;É'), sheetsOf(book)[1].left.find(row => row[0] === '00123'), sheetsOf(book)[1].left[1]], [3, true, ['00123', '–', 4, '–', 4], ['Item', 'Description', 'Stock', 'Defective', 'Total']]);

  // Language for the administrator
  await x.goto(SETTINGS); await x.selectOption('.page-tools [data-language]', 'en'); same('parametres en anglais', [await text(x, 'h1'), await x.title()], ['Settings', 'Settings | Inventory']);
  same('rien en francais dans les parametres anglais', await french(x), []);
  await x.evaluate(() => settingsForm.requestSubmit()); await x.waitForTimeout(50); await x.reload(); same('langue gardee apres enregistrement', await text(x, 'h1'), 'Settings');

  // Language of the Excel tab and CSV: one per inventory, chosen when it is created, locked once it holds items
  const tongue = id => line(x, id).locator('select >> nth=1');
  same('anglais par defaut', [await x.inputValue('#newLanguage'), await tongue('INV-10').inputValue(), await tongue('INV-10').isDisabled()], ['en', 'en', true]);
  await create(x, 'INV-2031-A'); await x.goto(APP); await add(x, 'E1'); await x.goto(SETTINGS);
  await x.selectOption('#newLanguage', 'fr'); await create(x, 'INV-2031-B');
  same('creer ne change pas les autres', [await tongue('INV-2031-A').inputValue(), await tongue('INV-2031-B').inputValue(), await tongue('INV-2031-B').isDisabled(), await x.inputValue('#newLanguage')], ['en', 'fr', false, 'en']);
  await tongue('INV-2031-B').selectOption('en'); await x.waitForFunction(() => InventoryList.languageOf('INV-2031-B') === 'en'); await tongue('INV-2031-B').selectOption('fr'); await x.waitForFunction(() => InventoryList.languageOf('INV-2031-B') === 'fr');
  await x.goto(APP); await add(x, 'F1'); await x.selectOption('#typeInput', 'Défectueux'); await add(x, 'F2'); await x.click('#filesBtn'); await x.selectOption('#exportYear', '2031');
  const mixed = await download(x, '#exportExcelBtn', 'fr.xlsx'); await x.waitForSelector('#modalCancel'); await x.click('#modalCancel');
  same('une langue par onglet', [...sheetsOf(mixed).map(tab => [tab.top[0][0], tab.left[1][3], tab.right[0][0], tab.right[2][0]]), await text(x, 'h1')], [['Inventory', 'Defective', 'Not in the catalog', 'No item'], ['Inventaire', 'Défectueux', 'Hors catalogue', 'Aucun article'], 'Item inventory']);
  same('police 12 et colonnes larges', [[...mixed.matchAll(/<sz val="(\d+)"/g)].map(m => m[1]), [...mixed.matchAll(/ width="(\d+)"/g)].filter(m => +m[1] < 11).length], [['12', '12', '12'], 2]);
  same('CSV dans la langue de l inventaire', (await download(x, '#exportCsvBtn', 'fr.csv')).split('\r\n')[0], '\uFEFFArticle;Quantité;Type');
  await x.goto(SETTINGS); same('langue bloquee avec des articles', await tongue('INV-2031-B').isDisabled(), true);
  await x.goto(APP); await x.click('#filesBtn'); await x.selectOption('#exportYear', '2031'); await tool(x, '#exportExcelBtn'); await x.waitForSelector('#modalConfirm'); await Promise.all([x.waitForEvent('load'), x.click('#modalConfirm')]);
  same('la suite garde la langue de l onglet', await x.evaluate(() => InventoryList.data().items.filter(item => item.lang).map(item => item.id)), ['INV-2031-B', 'INV-2031-B (2)']);
  await x.goto(SETTINGS); same('suite vide : langue bloquee aussi', await tongue('INV-2031-B \\(2\\)').isDisabled(), true);

  // One file per year
  const y = await open(APP);
  const yearFile = async () => {
    const [d] = await Promise.all([y.waitForEvent('download'), tool(y, '#exportExcelBtn')]);
    await d.saveAs(path.join(tmp, 'y.xlsx'));
    await y.waitForTimeout(50); if (await y.isVisible('#modalCancel')) await y.click('#modalCancel');
    return [d.suggestedFilename(), [...fs.readFileSync(path.join(tmp, 'y.xlsx'), 'utf8').matchAll(/<sheet name="([^"]*)"/g)].map(m => m[1])];
  };
  for (const id of ['INV-2025-06-01', 'INV-2026-03-01', 'INV-2026-12-08']) {
    await y.goto(SETTINGS); if (id !== 'INV-2026-12-08') await create(y, id); else await line(y, id).locator('button', { hasText: 'Mettre en cours' }).click(); await y.fill('[name=excelName]', 'Usine {annee}'); await y.click('#saveSettings');
    await y.goto(APP); await add(y, 'A');
    if (id === 'INV-2026-03-01') same('annee de l inventaire affiche', (await yearFile())[0], 'Usine 2026.xlsx');
  }
  same('fichier 2026', await yearFile(), ['Usine 2026.xlsx', ['2026-03-01', '2026-12-08']]);
  await y.click('#filesBtn'); await y.selectOption('#exportYear', '2025');
  same('fichier 2025', await yearFile(), ['Usine 2025.xlsx', ['2025-06-01']]);

  // List back to zero after the export: nothing leaves the Excel file
  const zero = await open(APP), rowsOf = () => zero.evaluate(() => JSON.parse(localStorage.getItem('inventory_data:INV-2026-12-08')).length);
  await add(zero, 'Z1', 5); await download(zero, '#exportExcelBtn', 'z.xlsx'); await zero.waitForSelector('#modalCancel');
  same('un scan ne valide pas', await zero.evaluate(() => document.activeElement.id), 'modalCancel');
  await zero.click('#modalCancel'); same('garder la liste', [await count(zero), await zero.evaluate(() => InventoryList.data().current)], [1, 'INV-2026-12-08']);
  await download(zero, '#exportExcelBtn', 'z.xlsx'); await zero.waitForSelector('#modalConfirm');
  await Promise.all([zero.waitForEvent('load'), zero.click('#modalConfirm')]);
  const now = await zero.evaluate(() => InventoryList.chosen().id);
  same('liste a zero', [await count(zero), await zero.isDisabled('#addBtn'), await rowsOf(), await zero.evaluate(() => InventoryList.data().items.map(i => i.status))], [0, false, 1, ['archived', 'open']]);
  await add(zero, 'Z2'); await add(zero, 'Z1', 4); const both = await download(zero, '#exportExcelBtn', 'z.xlsx');
  same('suite dans le meme onglet', [now, [...both.matchAll(/<sheet name="([^"]*)"/g)].map(m => m[1]), sheetsOf(both)[0].left.slice(2).map(row => [row[0], row[4]])], ['INV-2026-12-08 (2)', ['2026-12-08'], [['Z1', 9], ['Z2', 1], ['Total', 10]]]);
  await zero.waitForSelector('#modalConfirm'); await Promise.all([zero.waitForEvent('load'), zero.click('#modalConfirm')]); await add(zero, 'Z1', 1);
  const third = await download(zero, '#exportExcelBtn', 'z.xlsx'); same('troisieme jour', [await zero.evaluate(() => InventoryList.chosen().id), third.split('<sheet name=').length, third.includes('<v>10</v>')], ['INV-2026-12-08 (3)', 2, true]);

  // Several inventories: old setting taken over, choice in the entry page, own status for each
  const m = await open(APP);
  await m.evaluate(() => { localStorage.setItem('inventory_settings_v1', JSON.stringify({ inventoryId: 'VIEUX', inventoryStatus: 'closed' })); localStorage.setItem('inventory_data:AUTRE', JSON.stringify([{ article: 'Z', quantity: 1, type: 'Stock' }])); });
  await m.goto(SETTINGS); await m.evaluate(() => settingsForm.requestSubmit()); await m.waitForTimeout(50); await m.reload();
  same('ancien reglage repris', await m.evaluate(() => InventoryList.data()).then(d => [d.current, d.items.map(i => i.id + i.status).sort()]), ['VIEUX', ['AUTREopen', 'VIEUXclosed']]);
  await create(m, 'autre'); same('doublon refuse', await text(m, '#inventoriesMessage'), 'Cet identifiant existe déjà.');
  await create(m, 'NEUF', 'Dépôt <b>'); same('nouveau en cours', await m.evaluate(() => InventoryList.data().current), 'NEUF');
  same('supprimer si vide seulement', [await line(m, 'AUTRE').locator('button', { hasText: 'Supprimer' }).count(), await line(m, 'VIEUX').locator('button', { hasText: 'Supprimer' }).count()], [0, 1]);
  await m.goto(APP); same('liste de choix', await m.locator('#inventorySelect option').allInnerTexts(), ['VIEUX (Fermé)', 'NEUF · Dépôt <b>', 'AUTRE']);
  await add(m, 'N1'); await m.selectOption('#inventorySelect', 'AUTRE'); await m.waitForLoadState(); await m.waitForSelector('#tableBody tr');
  same('autre inventaire', await m.locator('#tableBody td:nth-child(2)').allInnerTexts(), ['Z']);
  await m.selectOption('#inventorySelect', 'VIEUX'); await m.waitForSelector('#lockNotice:not([hidden])'); same('ferme seulement celui-ci', await m.isDisabled('#addBtn'), true);
  await m.selectOption('#inventorySelect', 'NEUF'); await m.waitForSelector('#lockNotice', { state: 'hidden' });
  same('retour, rien de perdu', [await m.isDisabled('#addBtn'), await m.locator('#tableBody td:nth-child(2)').allInnerTexts()], [false, ['N1']]);
  await m.goto(SETTINGS); await line(m, 'AUTRE').locator('select >> nth=0').selectOption('archived'); await m.goto(APP);
  same('archive non propose', await m.locator('#inventorySelect option').count(), 2);

  // Catalogue
  const k = await open(APP);
  await add(k, 'A1'); await add(k, 'A1O01'); same('sans catalogue, rien de signale', await k.locator('.unknown-item').count(), 0);
  await k.goto(SETTINGS); await k.click('#fromInventories'); await k.waitForTimeout(30);
  const catalog = () => k.evaluate(() => InventoryCatalog.data().items.map(i => [i.article, i.name, i.barcode].join('|')));
  same('repris des inventaires', await catalog(), ['A1||', 'A1O01||']);
  await confirmAll(k);
  await k.locator('#catalogBody tr').nth(1).locator('button', { hasText: 'Supprimer' }).click(); await k.waitForTimeout(30);
  const csv = async content => { fs.writeFileSync(path.join(tmp, 'c.csv'), content); await k.setInputFiles('#catalogFile', path.join(tmp, 'c.csv')); await k.waitForTimeout(80); };
  await csv('Article;Désignation;Code-barres\r\nA1;"Vis; ""6"" mm";376001\r\n="00123";Écrou;376002\r\nB2;Doublon;376001\r\n');
  same('import CSV', [await catalog(), await text(k, '#catalogMessage')], [['00123|Écrou|376002', 'A1|Vis; "6" mm|376001', 'B2|Doublon|'], 'Import terminé : 2 nouvel(s) article(s). 1 code(s)-barres déjà utilisé(s) ont été ignorés.']);
  await csv(Buffer.from('C3,Pi\xe8ce', 'latin1')); same('CSV ancien Excel', (await catalog())[3], 'C3|Pièce|');
  await csv(Buffer.from([80, 75, 3, 4, 0, 0, 1])); same('fichier xlsx refuse', (await text(k, '#catalogMessage')).startsWith('Aucun article'), true);
  await k.fill('#itemArticle', 'd4'); await k.fill('#itemBarcode', '376002'); await k.click('#itemForm button[type=submit]'); same('code-barres unique', (await catalog()).length, 4);
  await k.goto(APP);
  same('inconnu signale', await k.locator('#tableBody tr').evaluateAll(r => r.map(x => x.children[1].textContent)), ['A1Vis; "6" mm', 'A1O01⚠ Inconnu']);
await k.fill('#articleInput', 'ecr'); await k.waitForSelector('.picker-line'); same('proposition par designation, sans accent', await k.locator('.picker-line strong').allInnerTexts(), ['00123']); await k.fill('#articleInput', '');
  await add(k, '376001', 2); same('code-barres vers article', await k.locator('#tableBody tr').first().locator('td').nth(2).innerText(), '3');
  await add(k, 'X9'); same('avertissement sans bloquer', [await count(k), await text(k, '#statusMessage')], [3, 'Enregistré, mais X9 n’est pas dans le catalogue : vérifiez le numéro.']);
  await k.goto(SETTINGS); await k.selectOption('#catalogMode', 'block'); await k.goto(APP);
  await add(k, 'X10'); same('refus', [await count(k), await text(k, '#articleError')], [3, 'Ce numéro n’est pas dans le catalogue.']);
  await k.locator('.edit-btn').nth(1).click(); await k.fill('#quantityInput', '8'); await k.click('#addBtn'); same('ancienne ligne corrigeable', await k.locator('#tableBody tr').nth(1).locator('td').nth(2).innerText(), '8');

  // Two tabs on the same inventory: nothing is lost
  const t1 = await open(APP), t2 = await t1.context().newPage(); await t2.goto(APP);
  await add(t2, 'P1'); await t1.waitForTimeout(100); await add(t1, 'P2'); await t2.waitForTimeout(100);
  same('onglets a jour', [await count(t1), await count(t2)], [2, 2]);
  await t1.close(); await t2.reload(); same('fermer un onglet ne perd rien', await count(t2), 2);

  })(), (async () => {
  // Backup copy and count over two days (simulated folder: it needs an http address)
  const web = require('http').createServer((q, a) => fs.readFile(path.join(__dirname, '..', path.basename(q.url)), (e, data) => { a.writeHead(e ? 404 : 200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css' }[path.extname(q.url)] || 'text/html; charset=utf-8' }); a.end(data); }));
  await new Promise(done => web.listen(0, '127.0.0.1', done));
  const site = `http://127.0.0.1:${web.address().port}/index.html`;
  const j = await open(site); await j.addInitScript(() => { window.showDirectoryPicker = () => navigator.storage.getDirectory().then(d => d.getDirectoryHandle('Excel', { create: true })); }); await j.reload();
  const said = t => j.waitForFunction(e => backupState.textContent.includes(e), t), sheet = () => j.evaluate(async () => (await (await (await InventoryFiles.current()).getFileHandle('inventaire_2026.xlsx')).getFile()).text());
  const list = () => j.locator('#tableBody tr').evaluateAll(r => r.map(x => x.children[1].textContent + '=' + x.children[2].textContent).sort());
  await add(j, 'A1', 10); await said('Pas de copie de secours'); await tool(j, '#folderBtn'); await said('Copie de secours :');
  await add(j, 'B1', 3); await said('Pas encore dans Excel'); await tool(j, '#exportExcelBtn'); await j.click('#modalCancel'); await said('Tout est dans Excel');
  await j.reload(); await add(j, 'A1', 5); await add(j, 'C1', 1); await said('Pas encore dans Excel'); await tool(j, '#exportExcelBtn'); await j.click('#modalCancel');
  const day2 = await sheet(); same('deux jours, meme onglet, quantites reunies', [await list(), [...day2.matchAll(/<sheet name=/g)].length, sheetsOf(day2)[0].left.slice(2, -1).map(row => [row[0], row[4]])], [['A1=15', 'B1=3', 'C1=1'], 1, [['A1', 15], ['B1', 3], ['C1', 1]]]);
  await tool(j, '#exportExcelBtn'); await j.waitForSelector('#modalConfirm'); await Promise.all([j.waitForEvent('load'), j.click('#modalConfirm')]);
  await add(j, 'D1', 2); await j.waitForTimeout(700);
  await j.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('inventory_files'); }); await j.reload();
  same('navigateur vide', await count(j), 0);
  await tool(j, '#folderBtn'); await j.waitForSelector('#modalConfirm'); await Promise.all([j.waitForEvent('load'), j.click('#modalConfirm')]);
  same('copie reprise', [await list(), await j.evaluate(() => InventoryFiles.workbook('2026')).then(w => w.count), await j.evaluate(() => InventoryList.data().items.map(i => i.id + i.status + (i.tab || '')).sort())], [['D1=2'], 1, ['INV-2026-12-08 (2)openINV-2026-12-08', 'INV-2026-12-08archived']]);
  same('sans utilisateurs ni mot de passe', await j.evaluate(async () => { const d = await InventoryFiles.current(); for await (const [n, h] of d.entries()) if (n.endsWith('.json')) return Object.keys(JSON.parse(await (await h.getFile()).text())); }), ['type', 'shared', 'users', 'written', 'saved', 'list', 'inventories', 'catalog']);

  // Shared folder: two PCs simulated by two lists and two device numbers on the same folder
  const pc = async name => { await j.evaluate(n => { const all = JSON.parse(sessionStorage.pcs || '{}'), old = sessionStorage.pc; if (old) all[old] = { ...localStorage }; localStorage.clear(); for (const [k, v] of Object.entries(all[n] || {})) localStorage.setItem(k, v); sessionStorage.pcs = JSON.stringify(all); sessionStorage.pc = n; sessionStorage.removeItem('inventory_choice'); }, name); await j.reload(); };
  const enter = async login => { await j.fill('#loginInput', login); await j.click('#signIn button[type=submit]'); await j.waitForSelector('#signIn', { state: 'hidden' }); };
  const share = async login => { await j.evaluate(l => { sessionStorage.removeItem('inventory_session'); localStorage.setItem('inventory_settings_v1', JSON.stringify({ sharedFolder: true })); localStorage.setItem('inventory_users', JSON.stringify([{ login: l, first: 'A', last: 'B', role: 'leader', active: true }])); }, login); await j.reload(); await enter(login); };
  const send = async () => { await tool(j, '#exportExcelBtn'); await j.waitForSelector('#modalCancel'); await j.click('#modalCancel'); return sheetsOf(await sheet())[0].left.slice(2, -1).map(row => row[4]); };
  const names = () => j.evaluate(async () => { const out = []; for await (const n of (await InventoryFiles.current()).keys()) if (n.includes('copie_')) out.push(n); return out.length; });
  await j.evaluate(async () => { const d = await InventoryFiles.current(); for await (const n of d.keys()) await d.removeEntry(n); });
  await pc('un'); await share('marie.m'); await add(j, 'A1', 10); await add(j, 'B1', 3); await j.waitForTimeout(700);
  await pc('deux'); await share('dan.l'); await add(j, 'A1', 5); await add(j, 'C1', 1);
  same('listes de deux PC reunies', [await send(), await list(), (await text(j, '#statusMessage')).includes('Listes réunies avec celles de : marie.m (')], [[15, 3, 1], ['A1=5', 'C1=1'], true]);
  await pc('un'); await enter('marie.m'); await add(j, 'A1', 1); same('export depuis l autre PC', [await send(), await names()], [[16, 3, 1], 0]);
  await tool(j, '#exportExcelBtn'); await j.waitForSelector('#modalConfirm'); await Promise.all([j.waitForEvent('load'), j.click('#modalConfirm')]); await add(j, 'A1', 2); await j.waitForTimeout(700);
  await pc('deux'); await enter('dan.l'); same('un PC remis a zero reste compte', [await send(), await names()], [[18, 3, 1], 0]);
  same('copie partagee jamais reprise', await j.evaluate(() => { localStorage.clear(); return InventoryBackup.offer(async () => true); }), false);
  await pc('un'); await enter('marie.m'); await j.evaluate(async () => { await InventoryBackup.now(); const d = await InventoryFiles.current(), w = await (await d.getFileHandle('sauvegarde_inventaire_00000000.json', { create: true })).createWritable(); await w.write('{abime'); await w.close(); });
  const before = await sheet(); await tool(j, '#exportExcelBtn'); await j.waitForFunction(() => statusMessage.textContent.includes('n’ont pas pu être lues')); same('copie illisible : Excel non touche', await sheet() === before, true);

  // Users in the shared folder, and configuration copied to a new PC
  const conf = site.replace('index.html', 'settings_multilingue.html'), logins = () => j.evaluate(() => InventoryUsers.list().map(x => x.login + (x.active ? '' : '-')).join());
  const asAdmin = () => j.evaluate(() => { localStorage.setItem('inventory_admin', '{}'); sessionStorage.setItem('inventory_admin_session', '1'); });
  const user = async (first, last) => { await j.fill('#userFirst', first); await j.fill('#userLast', last); await j.click('#userForm button'); await j.waitForTimeout(120); };
  const pick = async () => { await j.click('#chooseFolder'); await j.waitForFunction(() => inventoriesMessage.textContent.startsWith('Dossier choisi. ')); };
  await confirmAll(j);
  await j.evaluate(async () => { const d = await InventoryFiles.current(); for await (const n of d.keys()) await d.removeEntry(n); });
  await pc('chef'); await asAdmin(); await j.evaluate(() => localStorage.setItem('inventory_settings_v1', JSON.stringify({ sharedFolder: true, excelName: 'Usine_{annee}', evil: 1 }))); await j.goto(conf);
  await user('Marie', 'Martin'); await create(j, 'INV-2026-X', 'Dépôt'); await j.fill('#itemArticle', 'K1'); await j.click('#itemForm button[type=submit]'); await pick();
  const [out] = await Promise.all([j.waitForEvent('download'), j.click('#exportConfig')]); await out.saveAs(path.join(tmp, 'conf.json'));
  const text0 = fs.readFileSync(path.join(tmp, 'conf.json'), 'utf8'); same('configuration sans mot de passe', [/hash|salt|inventory_admin/.test(text0), Object.keys(JSON.parse(text0))], [false, ['type', 'saved', 'settings', 'users', 'catalog', 'inventory']]);
  await j.goto(site); await j.evaluate(async () => { await (await InventoryFiles.current()).removeEntry('configuration_inventaire.json'); }); // Here, only the import by hand.
  await j.goto(site); await pc('neuf'); await asAdmin(); await j.goto(conf);
  await Promise.all([j.waitForEvent('load'), j.setInputFiles('#configFile', path.join(tmp, 'conf.json'))]);
  same('configuration reprise', await j.evaluate(() => { const v = JSON.parse(localStorage.inventory_settings_v1); return [v.sharedFolder, v.excelName, 'evil' in v, InventoryList.data(), InventoryCatalog.data().items.map(i => i.article), InventoryUsers.list().map(x => x.login), transferMessage.textContent.startsWith('Configuration importée. Choisissez')]; }),
    [true, 'Usine_{annee}', false, { current: 'INV-2026-X', items: [{ id: 'INV-2026-X', name: 'Dépôt', status: 'open' }] }, ['K1'], ['marie.m'], true]);
  await pick(); await user('Dan', 'Levi'); same('ajout partage', await logins(), 'marie.m,dan.l');
  await j.goto(site); await pc('chef'); await j.waitForTimeout(150); same('recu sur l autre PC', await logins(), 'marie.m,dan.l');
  await asAdmin(); await j.goto(conf); await j.waitForTimeout(100);
  await j.evaluate(async () => { const d = await InventoryFiles.current(), h = await d.getFileHandle('utilisateurs_inventaire.json'), v = JSON.parse(await (await h.getFile()).text()), w = await h.createWritable(); v.version = 'autre'; v.users[1].active = false; await w.write(JSON.stringify(v)); await w.close(); });
  await user('Zoé', 'Zola'); same('liste changee ailleurs : pas ecrasee', [await logins(), (await text(j, '#usersMessage')).includes('recommencez')], ['marie.m,dan.l-', true]);
  await j.click('#userForm button'); await j.waitForTimeout(120); same('deuxieme essai', await logins(), 'marie.m,dan.l-,zoe.z');
  same('meme login, autre personne', await j.evaluate(() => InventoryUsers.merge([{ first: 'Marie', last: 'Martin', login: 'marie.m' }], [{ first: 'Marie', last: 'Moreau', login: 'marie.m' }, { first: 'Marie', last: 'Martin', login: 'marie.m' }]).users.map(x => x.login)), ['marie.m', 'marie.mo']);
  // Fully empty browser: configuration and lists taken from the folder (not shared)
  await j.evaluate(async () => { const d = await InventoryFiles.current(); for await (const n of d.keys()) await d.removeEntry(n); localStorage.clear(); sessionStorage.clear(); }); await asAdmin(); await j.reload();
  await j.fill('[name=excelName]', 'Depot_{annee}'); await j.click('#saveSettings'); await user('Lea', 'Roy'); await create(j, 'INV-2026-W'); await j.waitForTimeout(200);
  await j.goto(site); await j.fill('#loginInput', 'lea.r'); await j.click('#signIn button[type=submit]'); await j.waitForSelector('#signIn', { state: 'hidden' }); await add(j, 'W1', 7); await j.waitForTimeout(700);
  await j.evaluate(() => { localStorage.clear(); sessionStorage.clear(); indexedDB.deleteDatabase('inventory_files'); }); await asAdmin(); await j.goto(conf);
  same('navigateur vide : rien', await j.evaluate(() => [localStorage.inventory_settings_v1, InventoryUsers.list().length]), [null, 0]);
  await Promise.all([j.waitForEvent('load'), j.click('#chooseFolder')]);
  same('tout est repris', await j.evaluate(() => [JSON.parse(localStorage.inventory_settings_v1).excelName, InventoryUsers.list().map(x => x.login), InventoryList.data().current, JSON.parse(localStorage['inventory_data:INV-2026-W']).map(r => r.article + r.quantity)]), ['Depot_{annee}', ['lea.r'], 'INV-2026-W', ['W17']]);
  fs.writeFileSync(path.join(tmp, 'autre.csv'), 'A;B'); await j.setInputFiles('#configFile', path.join(tmp, 'autre.csv')); await j.waitForTimeout(80); same('mauvais fichier refuse', (await text(j, '#transferMessage')).startsWith('Ce fichier'), true);
  web.close();

  })(), (async () => {
  // Phone: Camera button depending on the setting, and reading of a real EAN-13 filmed by a fake camera
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const flip = b => b.replace(/./g, c => 1 - c), ean = '3760123456784', half = [...ean].map(Number);
  const bars = '101' + half.slice(1, 7).map((d, i) => PARITY[half[0]][i] === 'L' ? L[d] : [...flip(L[d])].reverse().join('')).join('') + '01010' + half.slice(7).map(d => flip(L[d])).join('') + '101';
  const W = 640, H = 480, luma = Buffer.alloc(W * H, 235);
  for (let y = 160; y < 320; y++) for (let i = 0; i < bars.length * 4; i++) if (bars[i >> 2] === '1') luma[y * W + 130 + i] = 16;
  fs.writeFileSync(path.join(tmp, 'camera.y4m'), Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), luma, Buffer.alloc(W * H / 2, 128)]));
  const filming = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(tmp, 'camera.y4m')}`] });
  const mobile = await (await filming.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR' })).newPage(); mobile.setDefaultTimeout(6000);
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.goto(APP); same('camera non activee', await mobile.isVisible('#cameraBtn'), false);
  const tune = values => mobile.evaluate(v => localStorage.setItem('inventory_settings_v1', JSON.stringify(v)), values).then(() => mobile.reload());
  await tune({ phoneCamera: true }); await mobile.click('#cameraBtn'); await mobile.waitForSelector('#cameraDialog', { state: 'hidden' });
  same('code dans le champ', [await mobile.inputValue('#articleInput'), await count(mobile), await mobile.evaluate(() => cameraVideo.srcObject)], [ean, 0, null]);
  await tune({ phoneCamera: true, autoAddScan: true }); await mobile.click('#cameraBtn'); await mobile.waitForFunction(c => cameraMessage.textContent.startsWith(c), ean); await mobile.waitForTimeout(2200);
  same('code ajoute une seule fois', await mobile.evaluate(() => JSON.parse(localStorage['inventory_data:INV-2026-12-08']).map(r => [r.article, r.quantity])), [[ean, 1]]);
  await mobile.click('#cameraClose'); same('camera eteinte', await mobile.evaluate(() => cameraVideo.srcObject), null);
  for (const url of [APP, SETTINGS]) { await mobile.goto(url); same('pas de debordement sur telephone', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); }
  await filming.close();
  const desk = await open(APP); await desk.evaluate(() => localStorage.setItem('inventory_settings_v1', JSON.stringify({ phoneCamera: true }))); await desk.reload(); same('pas de camera sur PC', await desk.isVisible('#cameraBtn'), false);

  // Administrator and users
  const u = await open(APP, 'fr-FR', false);
  same('sans utilisateur, pas de connexion', await u.isVisible('#signIn'), false);
  await u.goto(SETTINGS);
  const password = async (one, two) => { await u.fill('#adminPassword', one); await u.fill('#adminPassword2', two); await u.click('#adminDialog button[type=submit]'); await u.waitForTimeout(400); };
  same('parametres fermes sans mot de passe', await u.isVisible('#adminDialog'), true);
  await password('court', 'court'); same('mot de passe court', await text(u, '#adminError'), 'Le mot de passe doit avoir au moins 8 caractères.');
  await password('motdepasse1', 'motdepasse2'); same('mots de passe differents', await text(u, '#adminError'), 'Les deux mots de passe sont différents.');
  await password('motdepasse1', 'motdepasse1'); same('admin cree', await u.isVisible('#adminDialog'), false);
  for (const [first, last] of [['Marie', 'Martin'], ['Marie', 'Moreau'], ['Marie', 'Mo'], ['élie', "d'or"], ['Marie', 'M']]) {
    await u.fill('#userFirst', first); await u.fill('#userLast', last); await u.click('#userForm button'); await u.waitForTimeout(30);
  }
  same('noms en majuscule', (await u.locator('#usersBody td:first-child').allInnerTexts())[3], "Élie D'Or");
  same('logins', await u.locator('#usersBody td:nth-child(2)').allInnerTexts(), ['marie.m', 'marie.mo', 'marie.mo2', 'elie.d', 'marie.m2']);
  await u.locator('#usersBody tr').nth(1).locator('button').nth(2).click(); await u.waitForTimeout(30);
  same('desactive', await u.locator('#usersBody tr').nth(1).locator('td').nth(3).innerText(), 'Désactivé');
  same('mot de passe non lisible', await u.evaluate(() => JSON.stringify(localStorage).includes('motdepasse1')), false);
  await u.click('#adminSignOut'); await u.waitForSelector('#signIn[open]');
  await u.keyboard.press('Escape'); await u.keyboard.press('Escape'); await u.waitForTimeout(400);
  same('Echap ne contourne pas', await u.isVisible('#signIn'), true);
  const signIn = async login => { await u.fill('#loginInput', login); await u.click('#signIn button[type=submit]'); };
  await signIn('inconnu.x'); await u.waitForTimeout(50); same('login inconnu', await text(u, '#loginError'), 'Nom de connexion inconnu.');
  await signIn('marie.mo'); await u.waitForTimeout(50); same('login desactive refuse', await u.isVisible('#signIn'), true);
  await signIn(' Marie.M '); await u.waitForTimeout(50); same('connecte', [await u.isVisible('#signIn'), await text(u, '#userName'), await u.isVisible('#settingsBtn')], [false, 'marie.m', false]);
  await add(u, 'A1'); await u.reload();
  same('session gardee et auteur', [await u.isVisible('#signIn'), JSON.parse(await u.evaluate(() => localStorage['inventory_data:INV-2026-12-08']))[0].createdBy], [false, 'marie.m']);
  // Header: always visible without touching the edge, nothing visible above it or hidden behind it
  same('nom a cote de Deconnexion', await u.evaluate(() => { const n = userName.getBoundingClientRect(), o = signOut.getBoundingClientRect(); return [n.right <= o.left, n.top < o.bottom && n.bottom > o.top]; }), [true, true]);
  for (const height of [720, 420]) {
    await u.setViewportSize({ width: 1280, height });
    same('en-tete fixe', await u.evaluate(async () => {
      const filler = document.createElement('div'); filler.style.cssText = 'flex:none;height:3000px'; document.body.append(filler);
      const head = document.querySelector('.top-header'), wait = () => new Promise(r => setTimeout(r, 250)), out = [];
      await wait(); const start = head.getBoundingClientRect().top; scrollTo({ top: 1500, behavior: 'instant' }); await wait();
      const r = head.getBoundingClientRect(); out.push(start >= 8 && r.top === start && document.elementFromPoint(r.left + r.width / 2, 3) === document.body, head.contains(document.elementFromPoint(r.left + r.width / 2, r.height / 2)));
      document.documentElement.style.scrollBehavior = 'auto'; articleInput.blur(); articleInput.scrollIntoView(); await wait();
      out.push(articleInput.getBoundingClientRect().top >= head.getBoundingClientRect().bottom);
      filler.remove(); scrollTo({ top: 0, behavior: 'instant' }); document.documentElement.style.scrollBehavior = ''; return out;
    }), [true, true, true]);
  }
  await u.setViewportSize({ width: 1280, height: 720 });
  await u.click('#signOut'); await u.waitForTimeout(50); same('deconnexion', await u.isVisible('#signIn'), true);
  await u.click('#signIn a'); await u.waitForSelector('#adminDialog[open]');
  const admin = async value => { await u.fill('#adminPassword', value); await u.click('#adminDialog button[type=submit]'); await u.waitForTimeout(400); };
  await admin('faux'); same('mauvais mot de passe', [await text(u, '#adminError'), await u.isVisible('#adminDialog')], ['Mot de passe incorrect.', true]);
  await admin('motdepasse1'); same('admin connecte', [await u.isVisible('#adminDialog'), await u.locator('#usersBody tr').count()], [false, 5]);

  // Rights: user without settings, team leader read-only
  await u.locator('#usersBody tr').nth(3).locator('button').nth(1).click(); await u.waitForTimeout(30);
  await u.selectOption('[name=entryAccess]', 'leaders'); await u.waitForTimeout(30);
  same('non enregistre : bouton visible', await u.evaluate(() => { const r = saveSettings.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), true);
  await u.click('#saveSettings'); await u.reload(); same('qui peut saisir garde', await u.inputValue('[name=entryAccess]'), 'leaders');
  await u.goto(APP); await signIn('marie.m'); await u.waitForTimeout(50); same('utilisateur refuse', await text(u, '#loginError'), 'La saisie est réservée aux chefs d’équipe.');
  await signIn('elie.d'); await u.waitForTimeout(50); same('chef : parametres visibles', await u.isVisible('#settingsBtn'), true);
  await u.click('#settingsBtn'); await u.waitForSelector('#readOnly:not([hidden])');
  same('chef : lecture seule', [await u.isVisible('#adminDialog'), await u.locator('.settings-main button:enabled, .settings-card input:enabled, .settings-card select:enabled').evaluateAll(l => l.filter(x => x.offsetParent).map(x => x.id || x.className)), await u.isVisible('#saveSettings')], [false, ['theme-btn', 'unlock'], false]);
  // Back link: inventory for a leader, sign-in for the administrator
  same('chef : retour a l inventaire', [await u.isVisible('#backToEntry'), await u.isVisible('#backToSignIn')], [true, false]);
  // Rights given by the administrator: only those sections open
  await u.click('#unlock'); await admin('motdepasse1');
  const elie = u.locator('#usersBody tr').filter({ hasText: 'elie.d' }), right = n => elie.locator('.right input').nth(n);
  same('cases pour les chefs seulement', [await u.locator('.right input').count(), await right(0).isChecked()], [3, false]);
  for (const n of [0, 1, 2]) { await right(n).check(); await u.waitForTimeout(40); }
  await u.goto(APP); await u.click('#signOut'); await signIn('elie.d'); await u.waitForTimeout(50); await u.goto(SETTINGS);
  same('droits du chef', [await text(u, '#readOnlyText'), await u.isDisabled('#userFirst'), await u.isDisabled('#userRole'), await u.isDisabled('[name=entryAccess]'), await u.isVisible('#changePassword'), await u.isDisabled('#newId'), await u.isDisabled('#chooseFolder'), await u.isDisabled('#itemArticle'), await u.isDisabled('[name=theme]'), await u.isDisabled('#exportConfig')],
    ['Vos droits : Gérer les utilisateurs, Créer et configurer les inventaires, Gérer le catalogue. Le reste est réservé à l’administrateur.', false, true, true, false, false, true, false, true, true]);
  same('ni role, ni autre chef', [await elie.locator('button').count(), await right(0).isDisabled(), await u.locator('#usersBody tr').first().locator('button').allInnerTexts()], [0, true, ['Modifier', 'Désactiver', 'Supprimer']]);
  await u.fill('#userFirst', 'zoe'); await u.fill('#userLast', 'petit'); await u.click('#userForm button'); await u.waitForTimeout(40);
  await create(u, 'INV-CHEF'); await u.fill('#itemArticle', 'chef1'); await u.click('#itemForm button');  await u.waitForTimeout(40);
  same('le chef gere', await u.evaluate(() => [InventoryUsers.list().find(x => x.login === 'zoe.p').role, InventoryUsers.list().find(x => x.login === 'elie.d').rights, InventoryList.data().current, InventoryCatalog.data().items.map(i => i.article)]), ['user', ['users', 'inventories', 'catalog'], 'INV-CHEF', ['CHEF1']]);
  await u.click('#unlock'); await admin('motdepasse1'); await right(0).uncheck(); await u.waitForTimeout(40);
  same('droit retire', await u.evaluate(() => InventoryUsers.list().find(x => x.login === 'elie.d').rights), ['inventories', 'catalog']);
  await line(u, 'INV-2026-12-08').locator('button', { hasText: 'Mettre en cours' }).click(); await u.waitForTimeout(40);
  // Button pressed while held down
  const shadow = () => u.evaluate(() => getComputedStyle(exportConfig).boxShadow); await u.locator('#exportConfig').scrollIntoViewIfNeeded(); await u.waitForTimeout(600);
  const up = await shadow(), box = await u.locator('#exportConfig').boundingBox(); await u.mouse.move(box.x + 20, box.y + 10); await u.mouse.down(); await u.waitForTimeout(60); const down = await shadow();
  await u.mouse.move(5, 5); await u.mouse.up(); await u.waitForTimeout(400); same('bouton enfonce puis releve', [up === 'none', up === down, await shadow() === up], [false, false, true]);
  same('chef puis administrateur', [await u.isVisible('#readOnly'), await u.isDisabled('#exportConfig')], [false, false]);
  await u.selectOption('[name=entryAccess]', 'all'); await u.click('#saveSettings'); await u.goto(APP); await u.click('#signOut'); await signIn('marie.m'); await u.waitForTimeout(50);
  same('utilisateur : pas de parametres', await u.isVisible('#settingsBtn'), false);
  await u.goto(SETTINGS); same('utilisateur : mot de passe demande', await u.isVisible('#adminDialog'), true);
  await admin('motdepasse1'); await u.goto(APP); await u.waitForTimeout(50); same('acces administrateur ferme pour un utilisateur', [await u.isVisible('#settingsBtn'), await u.evaluate(() => InventoryUsers.isAdmin())], [false, false]);
  await u.click('#signOut'); await u.goto(SETTINGS); await admin('motdepasse1');
  await u.click('#backToSignIn'); await u.waitForSelector('#signIn[open]'); same('retour a la connexion', await u.evaluate(() => InventoryUsers.isAdmin()), false);
  await u.goto(SETTINGS); await admin('motdepasse1');

  // Light / dark mode: for everyone, sign-in included, and kept from page to page
  await u.click('#adminSignOut'); await u.waitForSelector('#signIn[open]');
  same('curseur sur le nom', await u.evaluate(() => document.activeElement.tagName), 'INPUT');
  await u.selectOption('#signIn [data-language]', 'en'); same('langue a la connexion', await text(u, '#signIn h2'), 'Sign in'); await u.selectOption('#signIn [data-language]', 'fr');
  const dark = () => u.evaluate(() => document.body.classList.contains('dark'));
  await u.click('#signIn .theme-btn'); same('sombre a la connexion', await dark(), true);
  await signIn('marie.m'); await u.waitForTimeout(50); await u.reload(); same('sombre garde', await dark(), true);
  await u.goto(SETTINGS); same('sombre dans les parametres', await dark(), true);
  await u.click('#adminDialog .theme-btn'); same('retour clair', await dark(), false);

  })(), (async () => {
  // Entry and language
  const p = await open(APP);
  same('message de depart', await text(p, '#statusMessage'), 'Application prête');
  await add(p, 'a1', 2); await add(p, 'A1', 3); await add(p, '00123');
  same('lignes et cumul', [await count(p), await p.locator('#tableBody tr').first().locator('td').nth(2).innerText()], [2, '5']);
  await add(p, 'X', 0);
  same('quantite 0 refusee', await count(p), 2);
  await p.selectOption('#languageSelect', 'en');
  same('anglais', [await text(p, '#addBtn'), await text(p, 'h1')], ['＋ Add', 'Item inventory']);
  await add(p, 'B2'); await p.selectOption('#languageSelect', 'fr');
  same('retour francais', await text(p, '#addBtn'), '＋ Ajouter');
  await p.locator('.edit-btn').first().click(); await p.fill('#quantityInput', '9'); await p.click('#addBtn');
  await p.reload();
  same('modifie et recharge', await p.locator('#tableBody tr').first().locator('td').nth(2).innerText(), '9');

  // Export and import
  const json = await download(p, '#exportBtn', 'x.json');
  same('CSV francais', await download(p, '#exportCsvBtn', 'x.csv'),
    '\uFEFFItem;Quantity;Type\r\nA1;9;Stock\r\n"=""00123""";1;Stock\r\nB2;1;Stock\r\n');
  const other = await open(APP, 'en-US');
  await choose(other, json, '#modalConfirm'); await other.reload();
  same('import autre navigateur', await count(other), 3);
  await other.selectOption('#languageSelect', 'en'); await add(other, 'D1'); await other.selectOption('#typeInput', 'Défectueux'); await add(other, 'D2');
  same('rien en francais dans la page anglaise', await french(other), []);
  same('CSV anglais', (await download(other, '#exportCsvBtn', 'y.csv')).replace('\uFEFF', '').split('\r\n').filter(l => /^(Item|A1|D2)/.test(l)), ['Item,Quantity,Type', 'A1,9,Stock', 'D2,1,Defective']);
  for (const bad of ['pas du json', 'null', { articles: [{ article: ' ', quantity: 1, type: 'Stock' }] }]) {
    await choose(p, bad); same('import refuse', await count(p), 3);
  }
  const mix = [{ article: 'z1', quantity: 1, type: 'Stock', clientRowId: 'd' }, { article: 'z2', quantity: 2, type: 'Stock', clientRowId: 'd' }, null];
  await choose(p, mix, '#modalCancel'); same('import annule', await count(p), 3);
  await choose(p, mix, '#modalConfirm'); same('import valide', await count(p), 2);
  await p.locator('.delete-btn').first().click(); await p.click('#modalConfirm');
  same('suppression', [await count(p), await text(p, '#statusMessage')], [1, 'Ligne supprimée.']);

  // Shared folder: each tab has its language; if two PCs disagree, the first entry decides
  const w0 = await open(APP); same('langues avec un dossier partage', await w0.evaluate(() => {
    const pc = (languages, inventories) => ({ languages, inventories, tabOf: id => id }), row = created => [{ article: 'Q', quantity: 1, type: 'Stock', created }];
    const team = [pc({ 'INV-2044-A': { lang: 'en', first: '2044-02-01' }, 'INV-2044-B': { lang: 'fr', first: '2044-01-01' } }, { 'INV-2044-A': row('2044-02-01'), 'INV-2044-B': row('2044-01-01') }), pc({ 'INV-2044-A': { lang: 'fr', first: '2044-01-01' } }, { 'INV-2044-A': row('2044-01-01') })];
    return ['ab', 'ba'].map(order => new TextDecoder().decode(InventoryFiles.workbook('2044', undefined, order === 'ab' ? team : [...team].reverse()).build()).split('>Défectueux<').length - 1);
  }), [4, 4]);

  // Item field: list of the catalogue, with 50,000 items
  const g = await open(APP);
  await g.evaluate(() => localStorage.setItem('inventory_catalog', JSON.stringify({ mode: 'warn', items: [...Array.from({ length: 50000 }, (_, i) => ({ article: `N${String(i).padStart(5, '0')}`, name: `Pièce ${i}`, barcode: String(3760000000000 + i) })), { article: 'VIEUX', name: 'Retiré', barcode: '', inactive: true }] })));
  await g.reload(); const lines = () => g.locator('.picker-line strong').allInnerTexts(), shown = () => g.isVisible('#articleList'), value = () => g.inputValue('#articleInput');
  same('liste fermee au depart', await shown(), false);
  await g.click('#articleInput'); same('un clic ouvre toute la liste, sans rien ecrire', [await value(), (await lines())[0], await g.locator('.picker-line').first().getAttribute('aria-setsize'), (await lines()).length < 40, await g.locator('.picker-line').first().innerText()], ['', 'N00000', '50000', true, 'N00000\nPièce 0']);
  await g.evaluate(() => { articleList.scrollTop = articleList.scrollHeight; }); await g.waitForFunction(() => document.querySelector('.picker-line:last-child').innerText.includes('N49999'));
  await g.keyboard.press('Escape'); same('Echap ferme', [await shown(), await value()], [false, '']);
  const find = async words => { await g.fill('#articleInput', words); await g.waitForTimeout(220); return await shown() ? lines() : []; };
  same('filtre : numero, designation, code-barres, inactif', [await find('n4999'), (await find('piece 123'))[0], await find('376000000004'), await find('vieux')].map(r => Array.isArray(r) ? r.slice(0, 2) : r), [['N49990', 'N49991'], 'N00123', ['N00040', 'N00041'], []]);
  const speed = await g.evaluate(() => { let worst = 0; for (const words of ['', '7', 'piece', 'n4', '49999', 'zzz']) { const from = performance.now(); InventoryPicker.search(words); worst = Math.max(worst, performance.now() - from); } return worst; });
  same('recherche rapide dans 50 000 articles', speed < 150 || speed, true);
  await g.fill('#articleInput', ''); await g.keyboard.press('Escape'); await g.keyboard.press('ArrowDown'); await g.keyboard.press('ArrowDown'); await g.keyboard.press('ArrowDown'); await g.keyboard.press('Enter');
  same('fleches et Entree : choisi, pas encore ajoute', [await value(), await shown(), await count(g)], ['N00002', false, 0]);
  await g.keyboard.press('Enter'); same('Entree ajoute', [await count(g), await value(), await shown()], [1, '', false]);
  await g.click('#articleInput'); await g.locator('.picker-line').nth(4).click(); same('choix a la souris', [await value(), await g.evaluate(() => document.activeElement.id)], ['N00004', 'quantityInput']);
  await g.fill('#articleInput', 'N0000'); await g.keyboard.press('Enter'); same('Entree sans choix : le texte saisi', [await count(g), (await text(g, '#tableBody tr:first-child td:nth-child(2)')).includes('N0000')], [2, true]);
  await g.waitForTimeout(200); same('la liste ne se rouvre pas apres l ajout', await shown(), false);
  await g.keyboard.type('3760000000042', { delay: 3 }); await g.keyboard.press('Enter'); await g.keyboard.press('Enter'); await g.waitForTimeout(200);
  same('lecteur de codes-barres', [await count(g), await shown(), (await g.locator('#tableBody').innerText()).includes('N00042')], [3, false, true]);

  // Exact number or barcode: chosen at once, without the list
  const e1 = await open(APP), put = extra => e1.evaluate(more => { localStorage.setItem('inventory_settings_v1', JSON.stringify(more)); localStorage.removeItem(`inventory_data:${InventoryList.chosen().id}`); localStorage.setItem('inventory_catalog', JSON.stringify({ mode: 'warn', items: [{ article: 'P-10', name: 'Vis courte', barcode: '3760000000011' }, { article: 'P-100', name: 'Vis longue', barcode: '3760000000028' }, { article: 'P-20', name: 'Joint', barcode: '40123' }, { article: 'P-30', name: 'Ancien', barcode: '', inactive: true }] })); }, extra).then(() => e1.reload());
  const state = () => e1.evaluate(() => [articleInput.value, articleName.textContent, document.activeElement.id, articleList.hidden, document.querySelectorAll('#tableBody .edit-btn').length]);
  const keys = async (words, delay, end) => { await e1.focus('#articleInput'); await e1.keyboard.type(words, { delay }); if (end) await e1.keyboard.press(end); await e1.waitForTimeout(260); return state(); };
  const empty = async () => { await e1.fill('#articleInput', ''); await e1.keyboard.press('Escape'); await e1.fill('#quantityInput', '1'); await e1.waitForTimeout(420); };
  await put({});
  same('numero exact au clavier', await keys('p-20', 70), ['P-20', 'Joint', 'quantityInput', true, 0]);
  await e1.keyboard.type('7', { delay: 70 }); await e1.waitForTimeout(450); await e1.keyboard.press('Enter');
  same('la quantite remplace le 1, puis Entree ajoute', [(await e1.textContent('#tableBody tr td:nth-child(3)')).trim(), (await state())[1], (await state())[4]], ['7', '', 1]);
  await put({}); same('code-barres exact au clavier', await keys('40123', 70), ['P-20', 'Joint', 'quantityInput', true, 0]);
  await empty(); same('P-10 au clavier : attendre, car P-100 existe', [await keys('P-10', 70), await e1.locator('.picker-line strong').allInnerTexts()], [['P-10', '', 'articleInput', false, 0], ['P-10', 'P-100']]);
  await e1.keyboard.press('Enter'); same('P-10 puis Entree', await state(), ['P-10', 'Vis courte', 'quantityInput', true, 0]);
  await empty(); await keys('P-10', 70); await e1.locator('.picker-line').nth(1).click(); same('P-10 puis choix dans la liste', await state(), ['P-100', 'Vis longue', 'quantityInput', true, 0]);
  await empty(); same('P-100 au clavier', await keys('P-100', 70), ['P-100', 'Vis longue', 'quantityInput', true, 0]);
  for (const end of ['', 'Enter', 'Tab']) { await empty(); same(`lecteur, code-barres, fin ${end}`, await keys('3760000000011', 3, end), ['P-10', 'Vis courte', 'quantityInput', true, 0]); }
  await empty(); same('lecteur, numero plus court qu un autre', await keys('P-10', 3), ['P-10', 'Vis courte', 'quantityInput', true, 0]);
  await empty(); await e1.focus('#articleInput'); await e1.keyboard.type('3760000000011', { delay: 3 }); await e1.waitForTimeout(200); await e1.keyboard.press('Enter'); same('Entree tardive du lecteur : rien d ajoute', await state(), ['P-10', 'Vis courte', 'quantityInput', true, 0]);
  await e1.waitForTimeout(100); await Promise.all([...'3760000000028'].map(key => e1.keyboard.press(key)).concat(e1.keyboard.press('Enter')));
  same('code scanne dans la quantite : refuse', [await e1.inputValue('#quantityInput'), (await e1.textContent('#quantityError')).startsWith('Code scanné dans la quantité'), (await state())[4]], ['1', true, 0]);
  await e1.waitForTimeout(250); await e1.keyboard.press('Enter'); same('puis Entree ajoute l article en cours', (await state())[4], 1);
  await empty(); same('numero inconnu : comme avant', await keys('ZZ9', 70), ['ZZ9', '', 'articleInput', true, 1]);
  await empty(); same('article inactif signale', (await keys('P-30', 70)).slice(0, 3), ['P-30', 'Ancien · Inactif', 'quantityInput']);
  await put({ autoAddScan: true }); same('ajout automatique : inchange', [await keys('3760000000011', 3), await keys('3760000000028', 3, 'Enter'), await keys('P-10', 3)], [['', '', 'articleInput', true, 1], ['', '', 'articleInput', true, 2], ['', '', 'articleInput', true, 2]]);
  const film = code => e1.evaluate(value => { InventoryCamera.open = found => { window.answer = found(value); }; cameraBtn.hidden = false; cameraBtn.click(); return new Promise(done => setTimeout(() => done(window.answer.more), 50)); }, code);
  same('camera avec ajout automatique : inchange', [await film('3760000000011'), await state()], [true, ['', '', 'articleInput', true, 2]]);
  await put({}); same('camera : code-barres, puis numero plus court qu un autre', [await film('3760000000028'), await state(), await film('P-10'), await state()], [false, ['P-100', 'Vis longue', 'quantityInput', true, 0], false, ['P-10', 'Vis courte', 'quantityInput', true, 0]]);

  const touch = await (await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage(); touch.on('pageerror', e => errors.push(e.message)); touch.setDefaultTimeout(4000);
  await touch.goto(APP); await touch.evaluate(() => localStorage.setItem('inventory_catalog', JSON.stringify({ mode: 'warn', items: [{ article: 'T1', name: 'Un', barcode: '' }, { article: 'T2', name: 'Deux', barcode: '' }] }))); await touch.reload();
  await touch.tap('#articleInput'); await touch.locator('.picker-line').nth(1).tap(); same('choix au doigt', await touch.inputValue('#articleInput'), 'T2');

  // Buttons by role (PC mode)
  const w = await open(APP), IDS = ['#exportExcelBtn', '#folderBtn', '#exportCsvBtn', '#exportBtn', '#importBtn'];
  const tools = async () => { if (!await w.isVisible('#filesBtn')) return []; await w.click('#filesBtn'); const list = []; for (const id of IDS) if (await w.isVisible(id)) list.push(id); await w.keyboard.press('Escape'); return list; };
  same('sans utilisateur : tout', [await tools(), await w.isVisible('#sendBtn'), await w.isVisible('#filesMenu')], [IDS, false, false]);
  const enter = async login => { await w.fill('#loginInput', login); await w.click('#signIn button[type=submit]'); await w.waitForSelector('#signIn', { state: 'hidden' }); };
  await w.evaluate(() => { sessionStorage.removeItem('inventory_admin_session'); localStorage.setItem('inventory_users', JSON.stringify([{ first: 'Zoe', last: 'Petit', login: 'zoe.p', role: 'user', active: true }, { first: 'Eli', last: 'Dahan', login: 'eli.d', role: 'leader', active: true }])); }); await w.reload();
  await enter('zoe.p'); same('utilisateur : aucun', await tools(), []); await w.click('#signOut');
  await enter('eli.d'); same('chef : Excel, dossier et CSV', await tools(), IDS.slice(0, 3));
  await w.evaluate(() => sessionStorage.setItem('inventory_admin_session', '1')); await w.reload(); same('administrateur : tout', await tools(), IDS);

  // Excel: two tables side by side
  const v = await open(APP); let nth = 0;
  const entry = (article, quantity, type, createdBy, created, more) => ({ article, quantity, type, clientRowId: `v${nth++}`, created, createdBy, ...more });
  const excel = async (items, rows, lang) => {
    await v.evaluate(([list, all, language]) => {
      localStorage.setItem('inventory_catalog', JSON.stringify({ mode: 'warn', items: list }));
      localStorage.setItem('inventory_users', JSON.stringify([{ first: 'Léa', last: 'Roy', login: 'lea.r', role: 'leader', active: false }]));
      localStorage.setItem('inventory_list', JSON.stringify({ current: 'INV-V', items: [{ id: 'INV-V', name: 'Dépôt <1>', status: 'open', ...(language ? { lang: language } : {}) }] }));
      localStorage.setItem('inventory_data:INV-V', JSON.stringify(all));
    }, [items, rows, lang]);
    await v.reload(); const stored = await v.evaluate(() => JSON.stringify(localStorage));
    const book = await v.evaluate(() => new TextDecoder().decode(InventoryFiles.workbook('2026', { id: 'INV-V', rows: JSON.parse(localStorage.getItem('inventory_data:INV-V')) }).build()));
    same('export : donnees inchangees', await v.evaluate(() => JSON.stringify(localStorage)) === stored, true);
    return book;
  };
  const day = date => Math.round(Date.parse(date) / 864e5) + 25569, D1 = '2026-12-05T10:00:00.000Z', D2 = '2026-12-09T10:00:00.000Z';
  const stock = [{ article: '00123', name: 'Vis', barcode: '' }, { article: 'P-10', name: 'Écrou', barcode: '' }, { article: 'P-9', name: '', barcode: '', inactive: true }];
  const counted = [entry('P-10', 3, 'Défectueux', 'lea.r', D1), entry('P-9', 1, 'Stock', 'lea.r', D1), entry('00123', 4, 'Stock', 'lea.r', D1), entry('00123', 2, 'Stock', 'dan.l', D2), entry('00123', 1, 'Défectueux', 'dan.l', D2),
    entry('0077', 5, 'Stock', 'lea.r', D2), entry('0077', 2, 'Défectueux', 'dan.l', D1, { modified: D1, modifiedBy: 'zoe.p' }), entry('77', 1, 'Stock')];
  const two = await excel(stock, counted, 'fr'), [tab] = sheetsOf(two);
  same('en haut : nom, identifiant, date', [tab.top.slice(0, 2), tab.top[2][0], new RegExp(`${new Date().getFullYear()}`).test(tab.top[2][1])], [[['Inventaire', 'Dépôt <1>'], ['Identifiant', 'INV-V']], 'Date d’export', true]);
  same('tableau Catalogue', tab.left, [['Catalogue', '', '', '', ''], ['Article', 'Désignation', 'Stock', 'Défectueux', 'Total'], ['00123', 'Vis', 6, 1, 7], ['P-9', '–', 1, '–', 1], ['P-10', 'Écrou', '–', 3, 3], ['Total', '', 7, 4, 11]]);
  same('tableau Hors catalogue', tab.right, [['Hors catalogue', '', '', '', '', '', ''], ['Article', 'Désignation', 'Stock', 'Défectueux', 'Total', 'Ajouté par', 'Date'],
    ['0077', '–', 5, 2, 7, 'dan.l, Léa Roy, zoe.p', day('2026-12-09')], ['77', '–', 1, '–', 1, '–', '–'], ['Total', '', 6, 2, 8, '', '']]);
  const xml = two.slice(two.indexOf('<worksheet'), two.indexOf('</worksheet>') + 12), css = two.slice(two.indexOf('<styleSheet'), two.indexOf('</styleSheet>') + 13);
  const formats = [...css.split('<cellXfs')[1].matchAll(/<xf (.*?)(?:\/>|<\/xf>)/g)].map(found => found[1]), fills = [...css.split('<fills')[1].split('</fills>')[0].matchAll(/<fill>(.*?)<\/fill>/g)].map(found => /fgColor rgb="FF(\w+)"/.exec(found[1])?.[1] || '');
  const at = ref => { const text = formats[Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(xml)[1])]; return { fill: fills[/fillId="(\d+)"/.exec(text)[1]], bold: !text.includes('fontId="0"'), align: /horizontal="(\w+)"/.exec(text)[1], border: text.includes('borderId="1"') }; };
  same('couleurs des titres', ['A5', 'B6', 'D6', 'G5', 'H6', 'J6'].map(ref => [at(ref).fill, at(ref).bold, at(ref).border]), [['2F75B5', true, true], ['BDD7EE', true, true], ['F4B9B9', true, true], ['FFC000', true, true], ['FFE699', true, true], ['F4B9B9', true, true]]);
  same('une ligne sur deux, Defectueux en rouge', ['A7', 'A8', 'A9', 'D7', 'D8', 'J7'].map(ref => at(ref).fill), ['', 'F2F2F2', '', 'FCE4E4', 'F5D5D5', 'FCE4E4']);
  same('quantites a droite, total en gras', [at('C7').align, at('D8').align, at('E7').align, at('A7').align, at('A10').bold, at('E10').bold, at('G9').bold, at('C7').bold], ['right', 'right', 'right', 'left', true, true, true, false]);
  same('numeros en texte, sans filtre', [xml.includes('t="inlineStr"><is><t xml:space="preserve">0077</t>'), xml.includes('autoFilter')], [true, false]);
  same('titres figes et impression', [/<pane ySplit="6" topLeftCell="A7"[^>]*state="frozen"/.test(xml), /<pageSetup [^>]*orientation="landscape" fitToWidth="1" fitToHeight="0"/.test(xml), xml.includes('fitToPage="1"'), two.includes(`<definedName name="_xlnm.Print_Titles" localSheetId="0">'INV-V'!$5:$6</definedName>`)], [true, true, true, true]);
  same('XML valide', await v.evaluate(parts => parts.map(part => new DOMParser().parseFromString(part, 'application/xml').querySelector('parsererror')?.textContent || ''), [xml, css, two.slice(two.indexOf('<workbook'), two.indexOf('</workbook>') + 11)]), ['', '', '']);
  const [none] = sheetsOf(await excel([], counted.slice(0, 2), 'fr'));
  same('sans catalogue : tout a gauche', [none.left.slice(2).map(row => row[0]), none.right.slice(2)], [['P-9', 'P-10', 'Total'], [['Aucun article', '', '', '', '', '', ''], ['Total', '', 0, 0, 0, '', '']]]);
  const [outside] = sheetsOf(await excel(stock, [entry('X1', 1, 'Stock', 'lea.r', D1)]));
  // Tabs: one per inventory, named by its date and sorted by date
  await v.evaluate(() => {
    const ids = ['INV-2027-02-03', 'INV-2027-01-01-2', 'Dépôt 2027', 'INV-2027-01-01', 'INV-2027-01-01-10', 'INV-2027-13-45', 'INV-2026-12-31'];
    localStorage.setItem('inventory_list', JSON.stringify({ current: ids[0], items: [...ids.map(id => ({ id, name: '', status: 'open' })), { id: 'INV-2027-01-01 (2)', name: '', status: 'open', tab: 'INV-2027-01-01' }] }));
    for (const id of [...ids, 'INV-2027-01-01 (2)']) localStorage.setItem(`inventory_data:${id}`, JSON.stringify([{ article: 'T', quantity: 1, type: 'Stock', clientRowId: id }]));
  });
  const dated = sheetsOf(await v.evaluate(() => new TextDecoder().decode(InventoryFiles.workbook('2027').build())));
  same('onglets nommes et tries par date', dated.map(item => [item.name, item.top[1][1], item.left.at(-1)[4] + item.right.at(-1)[4]]), [['2027-01-01', 'INV-2027-01-01', 2], ['2027-01-01 (2)', 'INV-2027-01-01-2', 1], ['2027-01-01 (3)', 'INV-2027-01-01-10', 1], ['2027-02-03', 'INV-2027-02-03', 1], ['Dépôt 2027', 'Dépôt 2027', 1], ['INV-2027-13-45', 'INV-2027-13-45', 1]]);
  same('tableau Catalogue vide, en anglais', [outside.left, outside.right[1]], [[['Catalog', '', '', '', ''], ['Item', 'Description', 'Stock', 'Defective', 'Total'], ['No item', '', '', '', ''], ['Total', '', 0, 0, 0]], ['Item', 'Description', 'Stock', 'Defective', 'Total', 'Added by', 'Date']]);

  // Storage failure: never a success message
  await breakStorage(p);
  await choose(p, mix, '#modalConfirm'); same('import en echec', [await count(p), await text(p, '#statusMessage')], [1, FAILED]);
  await p.click('.delete-btn'); await p.click('#modalConfirm'); same('suppression en echec', await text(p, '#statusMessage'), FAILED);
  await p.click('#resetBtn'); await p.click('#modalConfirm'); same('reinitialisation en echec', await text(p, '#statusMessage'), FAILED);
  })()]);

  same('erreurs JavaScript', errors, []);
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failed ? `${failed} echec(s) sur ${total}` : `OK ${total}/${total}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
