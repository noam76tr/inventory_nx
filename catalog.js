/* Liste des articles connus : window.InventoryCatalog. { mode, items: [{ article, name, barcode }] }
   mode : numero inconnu accepte sans rien dire (off), signale (warn) ou refuse (block). Sans article, rien n'est verifie. */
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
  // Un numero d'article passe avant un code-barres identique.
  const find = text => articles.get(code(text)) || barcodes.get(code(text)) || null;
  function suggest(text, max = 20) {
    const wanted = code(text), found = [];
    if (!wanted) return found;
    for (const item of data.items) {
      if (item.article.includes(wanted) || item.name.toUpperCase().includes(wanted)) found.push(item);
      if (found.length === max) break;
    }
    return found;
  }
  // Ajoute ou met a jour ; un code-barres deja pris par un autre article est ignore.
  function merge(items, added) {
    const next = new Map(items.map(item => [item.article, { ...item }]));
    const owner = new Map(items.filter(item => item.barcode).map(item => [item.barcode, item.article]));
    let conflicts = 0;
    for (const { article, name, barcode } of added) {
      const item = next.get(article) || { article, name: '', barcode: '' };
      if (name) item.name = name;
      if (barcode && barcode !== item.barcode) {
        if (owner.has(barcode)) conflicts++;
        else { owner.delete(item.barcode); owner.set(barcode, article); item.barcode = barcode; }
      }
      next.set(article, item);
    }
    return { items: [...next.values()].sort((a, b) => a.article.localeCompare(b.article, undefined, { numeric: true })), conflicts };
  }
  const entry = (article, name, barcode) => ({ article: code(article).slice(0, 200), name: String(name || '').trim().slice(0, 200), barcode: code(barcode).slice(0, 100) });

  // CSV : Article ; Designation ; Code-barres (point-virgule, virgule ou tabulation, ligne de titres facultative).
  function parseCSV(text) {
    const clean = text.replace(/^\uFEFF/, ''), first = clean.split(/\r?\n/, 1)[0];
    const separator = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const lines = [[]];
    let value = '', quoted = false;
    const end = () => { lines[lines.length - 1].push(value.replace(/^="?|"$/g, '')); value = ''; };
    for (let i = 0; i < clean.length; i++) {
      const char = clean[i];
      if (quoted) { if (char !== '"') value += char; else if (clean[i + 1] === '"') { value += '"'; i++; } else quoted = false; }
      else if (char === '"' && !value) quoted = true;
      else if (char === separator) end();
      else if (char === '\n') { end(); lines.push([]); }
      else if (char !== '\r') value += char;
    }
    end();
    if (/^(article|item|r[ée]f[ée]rence|num[ée]ro|code)/i.test((lines[0][0] || '').trim()) && !/\d/.test(lines[0][0])) lines.shift();
    return lines.map(([article, name, barcode]) => entry(article, name, barcode)).filter(item => item.article);
  }
  window.InventoryCatalog = {
    MODES, save, find, suggest, merge, entry, parseCSV,
    data: () => data,
    unknown: article => data.items.length > 0 && data.mode !== 'off' && !articles.has(article),
    blocks: () => data.items.length > 0 && data.mode === 'block'
  };
})();
