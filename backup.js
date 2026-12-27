/* Copie de secours (mode PC) : window.InventoryBackup. Un fichier par navigateur dans le dossier Excel, refait
   apres chaque changement. Il contient les listes et le catalogue, jamais les utilisateurs ni le mot de passe. */
(() => {
  'use strict';
  const PREFIX = 'inventory_data:', LIST = 'inventory_list', CATALOG = 'inventory_catalog', DEVICE = 'inventory_device', DELAY = 500;
  const FILE = /^sauvegarde_inventaire_[0-9a-f]{8}\.json$/;
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };
  const rowsOf = id => { const rows = parse(localStorage.getItem(PREFIX + id)); return Array.isArray(rows) ? rows : []; };
  const local = () => !InventoryStore.server;
  let timer = null, queue = Promise.resolve(), refused = false, onState = () => {}, state = { kind: 'none' };

  // Le numero evite que deux PC qui partagent un dossier ecrasent leurs copies.
  function fileName() {
    let device = localStorage.getItem(DEVICE);
    if (!/^[0-9a-f]{8}$/.test(device || '')) {
      device = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
      localStorage.setItem(DEVICE, device);
    }
    return `sauvegarde_inventaire_${device}.json`;
  }
  function content() {
    const inventories = {};
    for (const key of InventoryStore.keys()) if (key.startsWith(PREFIX)) { const id = key.slice(PREFIX.length); if (rowsOf(id).length) inventories[id] = rowsOf(id); }
    return JSON.stringify({ type: 'inventory-backup', saved: new Date().toISOString(), list: InventoryList.data(), inventories, catalog: parse(localStorage.getItem(CATALOG)) });
  }
  function tell(next) { state = next; onState(state); }
  async function write() {
    const folder = await InventoryFiles.current();
    if (!folder) { tell({ kind: 'none' }); return; }
    try {
      if (refused || !await InventoryFiles.allowed(folder)) { refused = true; tell({ kind: 'refused' }); return; }
      await InventoryFiles.write(folder, fileName(), content());
      tell({ kind: 'done', time: new Date() });
    } catch (error) { console.warn('Copie de secours :', error); tell({ kind: 'failed' }); }
  }
  const now = () => { clearTimeout(timer); timer = null; return local() ? queue = queue.then(write) : Promise.resolve(); };
  function schedule() {
    if (!local()) return;
    clearTimeout(timer); timer = setTimeout(now, DELAY);
  }
  function watch(action) {
    onState = action;
    if (!local()) return;
    InventoryFiles.current().then(folder => tell({ kind: folder ? 'ready' : 'none' }));
  }

  // La copie la plus recente qui contient un inventaire absent ou vide ici. Rien de deja saisi n'est remplace.
  async function find() {
    if (!local()) return null;
    const folder = await InventoryFiles.current(), found = [];
    if (!folder || !await InventoryFiles.allowed(folder)) return null;
    for await (const [name, handle] of folder.entries()) {
      if (!FILE.test(name)) continue;
      const data = parse(await (await handle.getFile()).text());
      if (!data || data.type !== 'inventory-backup' || !data.inventories || !Array.isArray(data.list?.items)) continue;
      const ids = Object.keys(data.inventories).filter(id => id && id.length <= 80 && Array.isArray(data.inventories[id]) && data.inventories[id].length && !rowsOf(id).length);
      if (ids.length) found.push({ data, ids, saved: String(data.saved), count: ids.reduce((sum, id) => sum + data.inventories[id].length, 0) });
    }
    return found.sort((a, b) => b.saved.localeCompare(a.saved))[0] || null;
  }
  function restore({ data, ids }) {
    const mine = InventoryList.data(), empty = mine.items.every(item => !rowsOf(item.id).length), known = new Set(mine.items.map(item => item.id));
    const saved = id => data.list.items.find(item => item && item.id === id);
    const clean = id => ({ id, name: String(saved(id)?.name || '').slice(0, 120), status: Object.hasOwn(InventoryList.STATES, saved(id)?.status) ? saved(id).status : 'open', ...(typeof saved(id)?.tab === 'string' ? { tab: saved(id).tab.slice(0, 80) } : {}) });
    for (const id of ids) localStorage.setItem(PREFIX + id, JSON.stringify(data.inventories[id]));
    const items = [...mine.items.map(item => ids.includes(item.id) ? clean(item.id) : item), ...ids.filter(id => !known.has(id)).map(clean)];
    if (empty && saved(data.list.current) && !items.some(item => item.id === data.list.current)) items.push(clean(data.list.current));
    const current = empty && items.some(item => item.id === data.list.current) ? data.list.current : mine.current;
    localStorage.setItem(LIST, JSON.stringify({ current, items }));
    if (Array.isArray(data.catalog?.items) && !InventoryCatalog.data().items.length) localStorage.setItem(CATALOG, JSON.stringify(data.catalog));
    InventoryList.choose(current);
  }
  // ask(message) repond true ou false. Reponse : true si la page doit etre rechargee.
  async function offer(ask) {
    const copy = await find();
    if (!copy) return false;
    const values = { date: new Date(copy.saved).toLocaleString(InventoryI18n.getLanguage()), n: copy.ids.length, count: copy.count };
    const message = InventoryI18n.t('Copie de secours du {date} trouvée : {n} inventaire(s), {count} ligne(s) absents de ce navigateur. Les reprendre ?').replace(/\{(date|n|count)\}/g, (_, key) => values[key]);
    if (!await ask(message)) return false;
    restore(copy);
    return true;
  }
  window.InventoryBackup = { schedule, now, watch, offer, allow: () => { refused = false; } };
})();
