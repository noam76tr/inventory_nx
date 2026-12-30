/* Backup copy (PC mode): window.InventoryBackup. One file per browser in the Excel folder, rewritten
   after each change. It holds the lists and the catalogue, never the accounts or the password
   (only the logins of the people who entered items). */
(() => {
  'use strict';
  const PREFIX = 'inventory_data:', LIST = 'inventory_list', CATALOG = 'inventory_catalog', DEVICE = 'inventory_device', DELAY = 500;
  const FILE = /^sauvegarde_inventaire_[0-9a-f]{8}\.json$/;
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };
  const rowsOf = id => { const rows = parse(localStorage.getItem(PREFIX + id)); return Array.isArray(rows) ? rows : []; };
  const local = () => !InventoryStore.server;
  let timer = null, queue = Promise.resolve(), refused = false, onState = () => {}, state = { kind: 'none' };

  // The number stops two PCs that share a folder from overwriting each other's copy.
  function fileName() {
    let device = localStorage.getItem(DEVICE);
    if (!/^[0-9a-f]{8}$/.test(device || '')) {
      device = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
      localStorage.setItem(DEVICE, device);
    }
    return `sauvegarde_inventaire_${device}.json`;
  }
  /* Shared folder without a server: each PC writes its copy there, and the Excel file combines them all. */
  const settings = () => parse(InventoryStore.getItem('inventory_settings_v1')) || {};
  const shared = () => local() && settings().sharedFolder === true && settings().useServer !== true;
  const when = text => new Date(text).toLocaleString(InventoryI18n.getLanguage(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  async function read(handle, tries = 3) { // Another PC may be replacing the file.
    try { return JSON.parse(await (await handle.getFile()).text()); }
    catch (error) { if (tries < 2) throw error; await new Promise(done => setTimeout(done, 300)); return read(handle, tries - 1); }
  }
  // For each tab of a copy: its language, and its first entry date (see excel_files.js).
  function languagesOf({ list, inventories }, tabOf) {
    const found = {};
    for (const item of list.items) {
      if (!item?.id) continue;
      const tab = tabOf(item.id), rows = Array.isArray(inventories[item.id]) ? inventories[item.id] : [], root = list.items.find(other => other?.id === tab) || item;
      const dates = [found[tab]?.first, ...rows.map(row => String(row?.created || ''))].filter(date => date && date !== '~').sort();
      found[tab] = { lang: root.lang === 'fr' ? 'fr' : 'en', first: dates[0] || '~' };
    }
    return found;
  }
  // Error if a copy cannot be read: an incomplete Excel file must not look complete.
  async function team() {
    const folder = shared() && await InventoryFiles.current(), found = [];
    if (!folder) return found;
    if (!await InventoryFiles.allowed(folder)) throw new Error('refused');
    for await (const [name, handle] of folder.entries()) {
      if (!FILE.test(name) || name === fileName()) continue;
      const data = await read(handle);
      if (data?.type !== 'inventory-backup' || !data.inventories || !Array.isArray(data.list?.items)) throw new Error(name);
      if (data.shared !== true) continue; // Copy of a PC that does not share.
      const tabOf = id => String(data.list.items.find(item => item?.id === id)?.tab || id);
      found.push({ pc: (Array.isArray(data.users) ? data.users.map(String).join(' + ').slice(0, 200) : '') || InventoryI18n.t('sans nom'), saved: String(data.saved), inventories: data.inventories, written: data.written, tabOf, languages: languagesOf(data, tabOf), tab: tabOf(data.list.current) });
    }
    return found.sort((a, b) => a.pc.localeCompare(b.pc, undefined, { numeric: true }));
  }
  function describe(list) {
    if (!shared()) return '';
    const t = InventoryI18n.t, mine = InventoryList.tabOf(InventoryList.data().current);
    if (!list.length) return t('Aucune liste d’un autre PC dans ce dossier.');
    const different = list.filter(pc => pc.tab !== mine).map(pc => `${pc.pc} (${pc.tab})`);
    return [t('Listes réunies avec celles de : {list}.').replace('{list}', () => list.map(pc => `${pc.pc} (${when(pc.saved)})`).join(', ')),
      different.length ? t('Attention, autre inventaire en cours, donc autre onglet : {list}.').replace('{list}', () => different.join(', ')) : ''].filter(Boolean).join(' ');
  }
  // Logins of the people who filled the current list on this PC, or the signed-in person.
  function people() {
    const { current, items } = InventoryList.data(), tab = InventoryList.tabOf(current), names = new Set();
    for (const { id } of items) if (InventoryList.tabOf(id) === tab) for (const row of rowsOf(id)) for (const login of [row.createdBy, row.modifiedBy]) if (login) names.add(String(login));
    if (!names.size && InventoryUsers.current()) names.add(InventoryUsers.current().login);
    return [...names].sort();
  }
  function content() {
    const inventories = {};
    for (const key of InventoryStore.keys()) if (key.startsWith(PREFIX)) { const id = key.slice(PREFIX.length); if (rowsOf(id).length) inventories[id] = rowsOf(id); }
    return JSON.stringify({ type: 'inventory-backup', shared: shared(), users: people(), written: parse(localStorage.getItem('inventory_files')) || {}, saved: new Date().toISOString(), list: InventoryList.data(), inventories, catalog: parse(localStorage.getItem(CATALOG)) });
  }
  function tell(next) { state = next; onState(state); }
  async function write() {
    const folder = await InventoryFiles.current();
    if (!folder) { tell({ kind: 'none' }); return; }
    try {
      if (refused || !await InventoryFiles.allowed(folder)) { refused = true; tell({ kind: 'refused' }); return; }
      await InventoryFiles.write(folder, fileName(), content());
      tell({ kind: 'done', time: new Date() });
      InventorySharedUsers.pull();
    } catch (error) { console.warn('Backup copy:', error); tell({ kind: 'failed' }); }
  }
  const now = () => { clearTimeout(timer); timer = null; return local() ? queue = queue.then(write) : Promise.resolve(); };
  function schedule() {
    if (!local()) return;
    document.dispatchEvent(new CustomEvent('inventory:changed')); // Copy of the configuration (settings_transfer.js).
    clearTimeout(timer); timer = setTimeout(now, DELAY);
  }
  function watch(action) {
    onState = action;
    if (!local()) return;
    InventoryFiles.current().then(folder => tell({ kind: folder ? 'ready' : 'none' }));
  }

  // The latest copy holding an inventory that is missing or empty here. Nothing already entered is replaced.
  async function find() {
    if (!local() || shared()) return null;
    const folder = await InventoryFiles.current(), found = [];
    if (!folder || !await InventoryFiles.allowed(folder)) return null;
    for await (const [name, handle] of folder.entries()) {
      if (!FILE.test(name)) continue;
      const data = parse(await (await handle.getFile()).text());
      if (!data || data.type !== 'inventory-backup' || data.shared === true || // Shared: already counted in the Excel file, restoring it would count it twice.
         !data.inventories || !Array.isArray(data.list?.items)) continue;
      const ids = Object.keys(data.inventories).filter(id => id && id.length <= 80 && Array.isArray(data.inventories[id]) && data.inventories[id].length && !rowsOf(id).length);
      if (ids.length) found.push({ data, ids, saved: String(data.saved), count: ids.reduce((sum, id) => sum + data.inventories[id].length, 0) });
    }
    return found.sort((a, b) => b.saved.localeCompare(a.saved))[0] || null;
  }
  function restore({ data, ids }) {
    const mine = InventoryList.data(), empty = mine.items.every(item => !rowsOf(item.id).length), known = new Set(mine.items.map(item => item.id));
    const saved = id => data.list.items.find(item => item && item.id === id);
    const clean = id => ({ id, name: String(saved(id)?.name || '').slice(0, 120), status: Object.hasOwn(InventoryList.STATES, saved(id)?.status) ? saved(id).status : 'open', ...(saved(id)?.lang === 'fr' ? { lang: 'fr' } : {}), ...(typeof saved(id)?.tab === 'string' ? { tab: saved(id).tab.slice(0, 80) } : {}) });
    for (const id of ids) localStorage.setItem(PREFIX + id, JSON.stringify(data.inventories[id]));
    const items = [...mine.items.map(item => ids.includes(item.id) ? clean(item.id) : item), ...ids.filter(id => !known.has(id)).map(clean)];
    if (empty && saved(data.list.current) && !items.some(item => item.id === data.list.current)) items.push(clean(data.list.current));
    const current = empty && items.some(item => item.id === data.list.current) ? data.list.current : mine.current;
    localStorage.setItem(LIST, JSON.stringify({ current, items }));
    if (Array.isArray(data.catalog?.items) && !InventoryCatalog.data().items.length) localStorage.setItem(CATALOG, JSON.stringify(data.catalog));
    InventoryList.choose(current);
  }
  // ask(message) answers true or false. Returns true if the page must be reloaded.
  async function offer(ask) {
    const copy = await find();
    if (!copy) return false;
    const values = { date: new Date(copy.saved).toLocaleString(InventoryI18n.getLanguage()), n: copy.ids.length, count: copy.count };
    const message = InventoryI18n.t('Copie de secours du {date} trouvée : {n} inventaire(s), {count} ligne(s) absents de ce navigateur. Les reprendre ?').replace(/\{(date|n|count)\}/g, (_, key) => values[key]);
    if (!await ask(message)) return false;
    restore(copy);
    return true;
  }
  window.InventoryBackup = { shared, team, describe, schedule, now, watch, offer, allow: () => { refused = false; } };
})();
