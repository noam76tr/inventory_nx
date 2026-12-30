/* List of inventories: window.InventoryList. { current, items: [{ id, name, status, tab, lang }] }
   tab (optional): this inventory continues another one and goes in the same Excel tab.
   lang (optional): 'fr' = Excel tab and CSV in French, otherwise English. Locked once the tab holds items.
   current = inventory in progress, chosen by the administrator. Each person can show another one in their tab. */
(() => {
  'use strict';
  const KEY = 'inventory_list', CHOICE = 'inventory_choice', PREFIX = 'inventory_data:';
  const server = window.CONFIG && CONFIG.SERVER;
  const parse = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

  // First use: take over the inventories already entered and the old id / status setting.
  function rebuild() {
    const old = parse('inventory_settings_v1') || {};
    const current = String(old.inventoryId || CONFIG.INVENTORY_ID), ids = new Set([current]);
    try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(PREFIX)) ids.add(localStorage.key(i).slice(PREFIX.length)); } catch {}
    return { current, items: [...ids].map(id => ({ id, name: id === current ? String(old.inventoryName || '') : '', status: id === current && old.inventoryStatus || 'open' })) };
  }
  function data() {
    if (server) return server.list;
    const list = parse(KEY);
    return list && Array.isArray(list.items) && list.items.length ? list : rebuild();
  }
  async function save(list) {
    if (server) { server.listRevision = (await InventoryStore.api('PUT', 'inventories', { ...list, revision: server.listRevision })).revision; server.list = list; }
    else localStorage.setItem(KEY, JSON.stringify(list));
  }
  function chosen() {
    const { current, items } = data();
    let choice = null;
    try { choice = sessionStorage.getItem(CHOICE); } catch {}
    return items.find(item => item.id === choice) || items.find(item => item.id === current) || items[0];
  }
  function choose(id) {
    try { id === data().current ? sessionStorage.removeItem(CHOICE) : sessionStorage.setItem(CHOICE, id); } catch {}
  }
  // INV-2026-12-26, then INV-2026-12-26-2 if the id exists.
  function nextId() {
    const now = new Date(), two = value => String(value).padStart(2, '0');
    const base = `INV-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, used = new Set(data().items.map(item => item.id));
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    return id;
  }
  const tabOf = id => data().items.find(item => item.id === id)?.tab || id;
  // A tab has one language: that of its first inventory.
  const languageOf = id => { const { items } = data(), tab = tabOf(id); return (items.find(item => item.id === tab) || items.find(item => item.tab === tab))?.lang === 'fr' ? 'fr' : 'en'; };
  // Reset to zero: the inventory is archived with its items, and its empty continuation goes in the same tab.
  function continued(id) {
    const { current, items } = data(), item = items.find(other => other.id === id), tab = tabOf(id), used = new Set(items.map(other => other.id));
    let n = 2;
    while (used.has(`${tab.slice(0, 70)} (${n})`)) n++;
    const next = `${tab.slice(0, 70)} (${n})`;
    return { id: next, list: { current: current === id ? next : current, items: [...items.map(other => other === item ? { ...item, status: 'archived' } : other), { id: next, name: item.name, status: 'open', tab, ...(languageOf(id) === 'fr' ? { lang: 'fr' } : {}) }] } };
  }
  window.InventoryList = { STATES: { open: 'Ouvert', closed: 'Fermé', archived: 'Archivé' }, data, save, chosen, choose, nextId, tabOf, languageOf, continued };
})();
