/* Reading of a catalogue file. Used by the browser (catalog.js) and by server/sources/file.js. */
(root => {
  'use strict';
  const code = text => String(text || '').trim().toUpperCase();
  const entry = (article, name, barcode) => ({ article: code(article).slice(0, 200), name: String(name || '').trim().slice(0, 200), barcode: code(barcode).slice(0, 100) });

  // CSV: Item ; Name ; Barcode (semicolon, comma or tab, optional title row).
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
  // Old Excel files are not in UTF-8. An .xlsx file is not text: '' is returned.
  function decode(bytes) {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
    return text.includes('\0') ? '' : text;
  }
  const api = { entry, parseCSV, decode };
  if (typeof module !== 'undefined') module.exports = api; else root.InventoryCatalogCsv = api;
})(typeof window === 'undefined' ? globalThis : window);
