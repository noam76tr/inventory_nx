/* Settings page: export the configuration of a PC and import it on another PC or on the server.
   Content: settings, users, catalogue, current inventory. Never the counted items or the password. */
(() => {
  'use strict';
  const KEY = 'inventory_settings_v1', FLASH = 'inventory_flash', FILE = 'configuration_inventaire.json';
  const users = window.InventoryUsers, catalog = window.InventoryCatalog, list = window.InventoryList;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  let lastMessage = '';
  function say(message) { lastMessage = message; $('transferMessage').textContent = tr(message); }
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };

  function content() {
    const { current, items } = list.data(), id = list.tabOf(current);
    return { type: 'inventory-config', saved: new Date().toISOString(), settings: parse(InventoryStore.getItem(KEY)) || {}, users: users.list(), catalog: catalog.data(), inventory: { id, name: items.find(item => item.id === current)?.name || '', lang: list.languageOf(id) } };
  }
  /* Automatic copy in the Excel folder: it stays if the browser is cleared. */
  let queue = Promise.resolve();
  function showState(message, values = '') { $('configState').textContent = tr(message).replace('{time}', values); }
  async function write() {
    const folder = InventoryStore.server ? null : await InventoryFiles.current();
    if (!folder || !(users.isAdmin() || users.rightsOf(users.current()).length)) return;
    try {
      if (!await InventoryFiles.allowed(folder)) throw new Error('refused');
      await InventoryFiles.write(folder, FILE, JSON.stringify(content(), null, 2));
      showState('Copie automatique de la configuration dans le dossier Excel : {time}', new Date().toLocaleTimeString(InventoryI18n.getLanguage(), { hour: '2-digit', minute: '2-digit' }));
    } catch (error) { console.warn('Configuration:', error); showState('La configuration n’a pas pu être copiée dans le dossier Excel.'); }
  }
  document.addEventListener('inventory:changed', () => { queue = queue.then(write); });
  const essence = data => JSON.stringify([InventorySettings.clean(data.settings), users.clean(data.users), data.catalog, data.inventory]);
  // Offer the configuration of the folder if it is different. Returns true if it was taken over.
  async function offer() {
    const folder = InventoryStore.server ? null : await InventoryFiles.current();
    if (!folder || !users.isAdmin() || !await InventoryFiles.allowed(folder)) return false;
    let data;
    try { data = parse(await (await (await folder.getFileHandle(FILE)).getFile()).text()); }
    catch (error) { if (error.name === 'NotFoundError') return false; throw error; }
    if (data?.type !== 'inventory-config' || essence(data) === essence(content())) return false;
    const problem = await bring(data, tr('Une configuration du {date} est dans ce dossier.').replace('{date}', new Date(data.saved).toLocaleString(InventoryI18n.getLanguage())));
    if (problem) say(problem);
    return !problem;
  }
  window.InventoryConfigFile = { offer };
  // Empty browser, but folder already chosen from the entry page.
  async function start() {
    if (parse(InventoryStore.getItem(KEY)) || InventoryStore.server) return;
    const folder = await InventoryFiles.current();
    if (folder && await folder.queryPermission({ mode: 'readwrite' }) === 'granted' && await offer()) location.reload();
  }
  if (users.isAdmin()) start().catch(() => {}); else document.addEventListener('inventory:admin', () => start().catch(() => {}), { once: true });

  $('exportConfig').addEventListener('click', () => {
    InventoryFiles.download(JSON.stringify(content(), null, 2), 'application/json;charset=utf-8', FILE);
    say('Configuration exportée dans Téléchargements : configuration_inventaire.json.');
  });

  // Returns '' if everything was taken over, otherwise the message to show. The caller reloads the page.
  async function bring(data, intro = '') {
    const settings = InventorySettings.clean(data.settings);
    if (InventoryStore.server) settings.useServer = settings.sharedFolder = false;
    const problem = InventorySettings.validate(settings);
    if (problem) return problem;
    const items = (Array.isArray(data.catalog?.items) ? data.catalog.items : []).filter(item => item && typeof item === 'object').map(item => ({ ...catalog.entry(item.article, item.name, item.barcode), ...(item.inactive === true ? { inactive: true } : {}) })).filter(item => item.article);
    const text = tr('Importer cette configuration ? Les réglages de ce PC seront remplacés. {users} utilisateur(s) et {items} article(s) du catalogue seront ajoutés ou mis à jour. Les articles déjà comptés ne changent pas.')
      .replace('{users}', users.clean(data.users).length).replace('{items}', items.length);
    if (!await InventoryPopup.ask([intro, text].filter(Boolean).join('\n\n'))) return 'Import annulé.';
    await InventoryStore.saveSettings(settings);
    if (!await users.save(users.merge(users.clean(data.users), users.list()).users)) throw new Error('users');
    InventorySharedUsers.forget(); // Combine them again with the shared folder.
    if (items.length && !catalog.managed()) await catalog.save({ mode: catalog.MODES.includes(data.catalog.mode) ? data.catalog.mode : 'warn', items: catalog.merge(catalog.data().items, items).items });
    const id = String(data.inventory?.id || '').trim().slice(0, 80);
    if (id) {
      const now = list.data(), empty = item => JSON.parse(InventoryStore.getItem(`inventory_data:${item.id}`) || '[]').length === 0;
      const known = now.items.filter(item => item.id === id || item.id !== CONFIG.INVENTORY_ID || !empty(item)); // Remove the empty starting inventory.
      if (!known.some(item => item.id === id)) known.push({ id, name: String(data.inventory.name || '').slice(0, 120), status: 'open' });
      // The language of the file is used only if nothing is counted here yet.
      const { lang } = data.inventory, free = ['fr', 'en'].includes(lang) && now.items.every(item => list.tabOf(item.id) !== id || empty(item));
      await list.save({ current: id, items: free ? known.map(item => { if ((item.tab || item.id) !== id) return item; const { lang: old, ...rest } = item; return lang === 'fr' ? { ...rest, lang } : rest; }) : known });
      list.choose(id);
    }
    try { sessionStorage.setItem(FLASH, settings.sharedFolder ? 'Configuration importée. Choisissez maintenant le dossier partagé dans la section Inventaires.' : 'Configuration importée.'); } catch {}
    return '';
  }
  $('importConfig').addEventListener('click', () => $('configFile').click());
  $('configFile').addEventListener('change', async () => {
    const file = $('configFile').files[0];
    if (!file) return;
    const data = parse(await file.text());
    $('configFile').value = '';
    if (data?.type !== 'inventory-config') { say('Ce fichier n’est pas une configuration exportée par l’application.'); return; }
    try { const problem = await bring(data); if (problem) say(problem); else location.reload(); } catch (error) { console.warn('Configuration:', error); say('La configuration n’a pas pu être importée entièrement. Recommencez.'); }
  });
  document.addEventListener('inventory:language', () => say(lastMessage));
  try { say(sessionStorage.getItem(FLASH) || ''); sessionStorage.removeItem(FLASH); } catch {}
  if (lastMessage) $('transfer').scrollIntoView();
})();
