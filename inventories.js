/* Liste des inventaires : window.InventoryList. { current, items: [{ id, name, status, tab }] }
   tab (facultatif) : cet inventaire est la suite d'un autre et va dans le meme onglet Excel.
   current = inventaire en cours, choisi par l'administrateur. Chacun peut en afficher un autre dans son onglet. */
(() => {
  'use strict';
  const KEY = 'inventory_list', CHOICE = 'inventory_choice', PREFIX = 'inventory_data:';
  const server = window.CONFIG && CONFIG.SERVER;
  const parse = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

  // Premiere utilisation : reprendre les inventaires deja saisis et l'ancien reglage identifiant / statut.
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
  // INV-2026-12-26, puis INV-2026-12-26-2 si l'identifiant existe.
  function nextId() {
    const now = new Date(), two = value => String(value).padStart(2, '0');
    const base = `INV-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, used = new Set(data().items.map(item => item.id));
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    return id;
  }
  const tabOf = id => data().items.find(item => item.id === id)?.tab || id;
  // Remise a zero : l'inventaire est archive avec ses articles, et sa suite, vide, ira dans le meme onglet.
  function continued(id) {
    const { current, items } = data(), item = items.find(other => other.id === id), tab = tabOf(id), used = new Set(items.map(other => other.id));
    let n = 2;
    while (used.has(`${tab.slice(0, 70)} (${n})`)) n++;
    const next = `${tab.slice(0, 70)} (${n})`;
    return { id: next, list: { current: current === id ? next : current, items: [...items.map(other => other === item ? { ...item, status: 'archived' } : other), { id: next, name: item.name, status: 'open', tab }] } };
  }
  window.InventoryList = { STATES: { open: 'Ouvert', closed: 'Fermé', archived: 'Archivé' }, data, save, chosen, choose, nextId, tabOf, continued };
})();
