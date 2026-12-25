// Verification complete dans un navigateur : node tests/check.js (necessite Playwright).
// N'affiche que les echecs et un total.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const page = name => 'file://' + path.join(__dirname, '..', name).replaceAll('\\', '/');
const APP = page('index_multilingue.html'), SETTINGS = page('settings_multilingue.html');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-'));
let total = 0, failed = 0;
function same(name, actual, expected) {
  total++;
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) { failed++; console.log(`ECHEC ${name}\n  obtenu  ${a}\n  attendu ${e}`); }
}
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, locale = 'fr-FR') => {
    const p = await (await browser.newContext({ locale })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    return p;
  };
  const text = (p, id) => p.textContent(id), count = p => p.locator('#tableBody tr').count();
  const add = async (p, article, quantity = 1) => {
    await p.fill('#articleInput', article); await p.fill('#quantityInput', String(quantity)); await p.click('#addBtn');
  };
  const download = async (p, id, file) => {
    const [d] = await Promise.all([p.waitForEvent('download'), p.click(id)]);
    await d.saveAs(path.join(tmp, file));
    return fs.readFileSync(path.join(tmp, file), 'utf8');
  };
  const choose = async (p, content, answer) => {
    const file = path.join(tmp, 'import.json');
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
    await p.setInputFiles('#importFile', file);
    if (answer) { await p.waitForSelector('#modalOverlay:not(.hidden)'); await p.click(answer); }
    await p.waitForTimeout(100);
  };
  const breakStorage = p => p.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('plein'); }; });
  const FAILED = 'Impossible de sauvegarder localement. Vérifiez le stockage du navigateur.';

  // Parametres
  const s = await open(SETTINGS);
  const selects = () => s.evaluate(() => ['inventoryStatus', 'defaultLanguage', 'theme'].map(n => document.querySelector(`[name=${n}]`).value));
  same('parametres par defaut', await selects(), ['open', 'fr', 'light']);
  await s.selectOption('[name=theme]', 'dark'); await s.uncheck('[name=exportCsv]', { force: true });
  await s.click('#saveSettings'); await s.reload();
  same('parametres gardes', await selects(), ['open', 'fr', 'dark']);
  await s.goto(APP);
  same('bouton CSV masque', await s.isVisible('#exportCsvBtn'), false);

  same('options sans effet', await s.goto(SETTINGS).then(() => s.evaluate(() => {
    const soon = [...document.querySelectorAll('.soon')].map(e => e.closest('label,button'));
    return [soon.length, soon.every(e => e.disabled || e.querySelector(':disabled')), document.querySelectorAll('[name]:disabled').length];
  })), [13, true, 11]);

  // Inventaire ferme ou archive : lecture seule, export possible
  const l = await open(APP); await add(l, 'L1');
  for (const [status, label] of [['closed', 'Fermé'], ['archived', 'Archivé'], ['open', 'Ouvert']]) {
    await l.goto(SETTINGS); await l.selectOption('[name=inventoryStatus]', status); await l.click('#saveSettings'); await l.goto(APP);
    const locked = status !== 'open';
    same(`statut ${status}`, [await text(l, '#inventoryStatus'), await l.isVisible('#lockNotice'), await l.isDisabled('#addBtn'),
      await l.isDisabled('#articleInput'), await l.isDisabled('#resetBtn'), await l.isDisabled('#importBtn'), await count(l), await l.locator('.delete-btn').count()],
      [label, locked, locked, locked, locked, locked, 1, locked ? 0 : 1]);
    same(`export ${status}`, (await download(l, '#exportCsvBtn', 'l.csv')).includes('L1;1;Stock'), true);
  }

  // Lecteur de codes-barres simule : frappe rapide, fin par rien, Entree, Tab ou Entree tardive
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

  // Excel : un onglet par inventaire (zip non compresse, donc lisible comme du texte)
  const x = await open(APP);
  for (const id of ['INV-10', 'INV-2/A', 'INV-10 vide']) {
    await x.goto(SETTINGS); await x.fill('[name=inventoryId]', id); await x.click('#saveSettings'); await x.goto(APP);
    if (!id.includes('vide')) { await add(x, '00123', 4); await add(x, '=1+1 <&"é'); }
  }
  const book = await download(x, '#exportExcelBtn', 'x.xlsx');
  same('onglets', [...book.matchAll(/<sheet name="([^"]*)"/g)].map(m => m[1]), ['INV-2-A', 'INV-10']);
  same('cellules', [book.split('<t xml:space="preserve">00123</t>').length, book.includes('=1+1 &lt;&amp;&quot;É'), book.includes('<v>4</v>')], [3, true, true]);

  // Saisie et langue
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

  // Export et import
  const json = await download(p, '#exportBtn', 'x.json');
  same('CSV francais', await download(p, '#exportCsvBtn', 'x.csv'),
    '\uFEFFArticle;Quantité;Type\r\nA1;9;Stock\r\n"=""00123""";1;Stock\r\nB2;1;Stock\r\n');
  const other = await open(APP, 'en-US');
  await choose(other, json, '#modalConfirm'); await other.reload();
  same('import autre navigateur', await count(other), 3);
  same('CSV anglais', (await download(other, '#exportCsvBtn', 'y.csv')).split('\r\n')[1], 'A1,9,Stock');
  for (const bad of ['pas du json', 'null', { articles: [{ article: ' ', quantity: 1, type: 'Stock' }] }]) {
    await choose(p, bad); same('import refuse', await count(p), 3);
  }
  const mix = [{ article: 'z1', quantity: 1, type: 'Stock', clientRowId: 'd' }, { article: 'z2', quantity: 2, type: 'Stock', clientRowId: 'd' }, null];
  await choose(p, mix, '#modalCancel'); same('import annule', await count(p), 3);
  await choose(p, mix, '#modalConfirm'); same('import valide', await count(p), 2);
  await p.locator('.delete-btn').first().click(); await p.click('#modalConfirm');
  same('suppression', [await count(p), await text(p, '#statusMessage')], [1, 'Ligne supprimée.']);

  // Stockage en echec : jamais de message de succes
  await breakStorage(p);
  await choose(p, mix, '#modalConfirm'); same('import en echec', [await count(p), await text(p, '#statusMessage')], [1, FAILED]);
  await p.click('.delete-btn'); await p.click('#modalConfirm'); same('suppression en echec', await text(p, '#statusMessage'), FAILED);
  await p.click('#resetBtn'); await p.click('#modalConfirm'); same('reinitialisation en echec', await text(p, '#statusMessage'), FAILED);

  same('erreurs JavaScript', errors, []);
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failed ? `${failed} echec(s) sur ${total}` : `OK ${total}/${total}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
