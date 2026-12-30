/* Catalogue filled from another source: settings, credentials, reading and comparison. The catalogue itself is saved by server.js.
   To add a platform: a file in sources/ with clean(values), read(config, secret, sample) and, with credentials, secret and target(config). */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const problem = require('./sources/problem.js'), { entry } = require('../catalog_csv.js');
const MAX_ITEMS = 50000, EVERY = [0, 1, 4, 12, 24], SHOWN = 100;

module.exports = ({ folder, secrets }) => {
  const sources = { file: require('./sources/file.js')(folder), priority: require('./sources/priority.js') };
  const kinds = ['local', ...Object.keys(sources)];

  /* Credentials: in their own file, out of inventory.json and therefore out of every backup and export. */
  const readSecrets = () => { try { return JSON.parse(fs.readFileSync(secrets, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return {}; throw problem('secrets'); } };
  function writeSecret(kind, value) {
    const all = readSecrets();
    if (value) all[kind] = value; else delete all[kind];
    fs.mkdirSync(path.dirname(secrets), { recursive: true });
    fs.writeFileSync(secrets + '.tmp', JSON.stringify(all), { mode: 0o600 });
    fs.renameSync(secrets + '.tmp', secrets);
  }
  function secretFor(kind, config) {
    const saved = sources[kind]?.secret && readSecrets()[kind];
    return saved && saved.target === sources[kind].target(config) ? saved : null;
  }
  // Credentials typed in the page: { user, value }. Without a user, value is an access token.
  function typed(kind, config, given) {
    if (!sources[kind]?.secret || !given || !given.value) return null;
    const user = String(given.user || '').trim(), value = String(given.value);
    if (user.length > 200 || value.length > 1000 || user.includes(':') || /[\x00-\x1F]/.test(user + value)) throw problem('credentials-format');
    return { user, value: user ? value : value.trim(), target: sources[kind].target(config) };
  }

  function clean(values) {
    const kind = kinds.includes(values.kind) ? values.kind : 'local', every = EVERY.includes(Number(values.every)) ? Number(values.every) : 0;
    return { kind, every, ...(kind === 'local' ? {} : { [kind]: sources[kind].clean(values[kind] || {}) }) };
  }
  const identity = source => JSON.stringify([source.kind, source[source.kind]]);

  async function read(source, secret, sample) {
    const { items } = await sources[source.kind].read(source[source.kind], secret || secretFor(source.kind, source[source.kind]), sample);
    if (items.length > MAX_ITEMS) throw problem('large');
    const found = new Map(), barcodes = new Set();
    let skipped = 0;
    for (const raw of items) {
      const item = entry(raw.article, raw.name, raw.barcode);
      if (!item.article || String(raw.article).trim().length > 200 || found.has(item.article)) { skipped++; continue; }
      if (item.barcode && barcodes.has(item.barcode)) { item.barcode = ''; skipped++; }
      if (item.barcode) barcodes.add(item.barcode);
      found.set(item.article, item);
    }
    return { items: [...found.values()], skipped };
  }

  // What the source changes in the catalogue. Nothing is ever removed: an item that disappeared becomes inactive.
  function compare(current, incoming, counted) {
    const before = new Map(current.map(item => [item.article, item])), now = new Set(incoming.map(item => item.article)), taken = new Set(incoming.map(item => item.barcode).filter(Boolean));
    const added = [], changed = [], gone = [], items = [];
    for (const item of incoming) {
      const old = before.get(item.article);
      if (!old) added.push(item);
      else if (old.inactive || old.name !== item.name || old.barcode !== item.barcode) changed.push({ ...item, before: { name: old.name, barcode: old.barcode, inactive: old.inactive === true } });
      items.push(item);
    }
    for (const item of current) if (!now.has(item.article)) {
      if (!item.inactive) gone.push({ ...item, counted: counted.has(item.article) });
      items.push({ ...item, barcode: taken.has(item.barcode) ? '' : item.barcode, inactive: true });
    }
    if (items.length > MAX_ITEMS) throw problem('large');
    items.sort((a, b) => a.article.localeCompare(b.article, undefined, { numeric: true }));
    const active = current.filter(item => !item.inactive).length;
    return { items, same: !added.length && !changed.length && !gone.length, many: gone.length * 5 > active,
      report: { total: incoming.length, added: added.length, changed: changed.length, gone: gone.length, counted: gone.filter(item => item.counted).length, samples: { added: added.slice(0, SHOWN), changed: changed.slice(0, SHOWN), gone: gone.slice(0, SHOWN) } } };
  }
  return { clean, identity, read, compare, typed, writeSecret, secretFor, folder };
};
