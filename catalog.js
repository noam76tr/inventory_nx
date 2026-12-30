/* List of known items: window.InventoryCatalog. { mode, items: [{ article, name, barcode, inactive? }] }
   inactive: no longer in the source; kept, not suggested, can still be counted.
   mode: an unknown number is accepted silently (off), flagged (warn) or refused (block). Without items, nothing is checked. */
(() => {
  'use strict';
  const KEY = 'inventory_catalog', MODES = ['warn', 'block', 'off'];
  const server = window.CONFIG && CONFIG.SERVER;
  const code = text => String(text || '').trim().toUpperCase();
  let data = server ? server.catalog : null;
  if (!data) try { data = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!data || !Array.isArray(data.items)) data = { mode: 'warn', items: [] };
  let articles, barcodes;
  function index() {
    articles = new Map(data.items.map(item => [item.article, item]));
    barcodes = new Map(data.items.filter(item => item.barcode).map(item => [item.barcode, item]));
  }
  index();

  async function save(next) {
    if (server) server.catalogRevision = (await InventoryStore.api('PUT', 'catalog', { ...next, revision: server.catalogRevision })).revision; else localStorage.setItem(KEY, JSON.stringify(next));
    data = next; index();
  }
  // An item number wins over an identical barcode.
  const find = text => articles.get(code(text)) || barcodes.get(code(text)) || null;
  function suggest(text, max = 20) {
    const wanted = code(text), found = [];
    if (!wanted) return found;
    for (const item of data.items) {
      if (item.inactive) continue;
      if (item.article.includes(wanted) || item.name.toUpperCase().includes(wanted)) found.push(item);
      if (found.length === max) break;
    }
    return found;
  }
  // Adds or updates; a barcode already used by another item is ignored.
  function merge(items, added) {
    const next = new Map(items.map(item => [item.article, { ...item }]));
    const owner = new Map(items.filter(item => item.barcode).map(item => [item.barcode, item.article]));
    let conflicts = 0;
    for (const { article, name, barcode, inactive } of added) {
      const item = next.get(article) || { article, name: '', barcode: '' };
      if (inactive) item.inactive = true; else delete item.inactive; // Saved or imported again by hand: in use again.
      if (name) item.name = name;
      if (barcode && barcode !== item.barcode) {
        if (owner.has(barcode)) conflicts++;
        else { owner.delete(item.barcode); owner.set(barcode, article); item.barcode = barcode; }
      }
      next.set(article, item);
    }
    return { items: [...next.values()].sort((a, b) => a.article.localeCompare(b.article, undefined, { numeric: true })), conflicts };
  }
  const { entry, parseCSV } = window.InventoryCatalogCsv;
  window.InventoryCatalog = {
    MODES, save, find, suggest, merge, entry, parseCSV,
    data: () => data,
    inactive: article => articles.get(article)?.inactive === true,
    managed: () => Boolean(server && server.catalogManaged), // Filled by the server from another source.
    unknown: article => data.items.length > 0 && data.mode !== 'off' && !articles.has(article),
    blocks: () => data.items.length > 0 && data.mode === 'block'
  };
})();
