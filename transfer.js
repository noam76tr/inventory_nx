/* Full backup of a browser, and its import to the server. Used by the browser and by server/server.js.
   data = { list, inventories, catalog, users, settings }. Nothing is read or written here: only calculations. */
(root => {
  'use strict';
  const { TYPES, capital, makeLogin, samePerson, yearOf } = typeof module !== 'undefined' ? require('./sync.js') : root.InventorySync;
  const TYPE = 'inventory-full', STATES = ['open', 'closed', 'archived'], RIGHTS = ['users', 'inventories', 'catalog'], MODES = ['warn', 'block', 'off'];
  const text = (value, max) => String(value ?? '').trim().slice(0, max);
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const array = value => Array.isArray(value) ? value : [];
  const pair = row => JSON.stringify([row.article, row.type]);
  const total = rows => rows.reduce((sum, row) => sum + row.quantity, 0);
  const own = (map, id) => Object.hasOwn(map, id) ? map[id] : [];
  const date = value => typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value)) ? value : undefined;
  const sorted = value => JSON.stringify(value, (key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item);

  // Valid rows, like cleanRows() of the entry page. An old row without an id always receives the same one.
  function cleanRows(rows, seed) {
    const ids = new Set();
    return array(rows).filter(row => row && typeof row.article === 'string' && row.article.trim() && row.article.length <= 200 && Number.isSafeInteger(Number(row.quantity)) && Number(row.quantity) > 0 && TYPES.includes(row.type)).map((row, index) => {
      const article = row.article.trim().toUpperCase();
      let clientRowId = text(row.clientRowId, 80);
      if (!clientRowId || ids.has(clientRowId)) clientRowId = `${seed}:${index}`.slice(-80);
      ids.add(clientRowId);
      const kept = { article, quantity: Number(row.quantity), type: row.type, clientRowId };
      for (const key of ['created', 'modified']) if (date(row[key])) kept[key] = row[key];
      for (const key of ['createdBy', 'modifiedBy']) if (text(row[key], 130)) kept[key] = text(row[key], 130);
      return kept;
    });
  }
  function cleanUsers(users) {
    const found = new Map();
    for (const item of array(users)) {
      const { first, last, login, role, active, rights } = object(item), name = text(login, 200);
      if (!text(first, 60) || !text(last, 60) || name.length > 130 || name !== name.toLowerCase() || !/^[\p{L}\p{N}-]+\.[\p{L}\p{N}-]+$/u.test(name) || found.has(name)) continue;
      const given = role === 'leader' ? RIGHTS.filter(right => array(rights).includes(right)) : [];
      found.set(name, { first: capital(text(first, 60)), last: capital(text(last, 60)), login: name, role: role === 'leader' ? 'leader' : 'user', active: active === true, ...(given.length ? { rights: given } : {}) });
    }
    return [...found.values()];
  }
  function cleanCatalog(catalog) {
    const found = new Map();
    for (const item of array(object(catalog).items)) {
      const article = text(object(item).article, 200).toUpperCase();
      if (article && !found.has(article)) found.set(article, { article, name: text(item.name, 200), barcode: text(item.barcode, 100).toUpperCase(), ...(item.inactive === true ? { inactive: true } : {}) });
    }
    return { mode: MODES.includes(object(catalog).mode) ? catalog.mode : 'warn', items: [...found.values()] };
  }
  // From a file or the storage to safe data. skipped: unreadable elements, to be reported, never ignored silently.
  function clean(raw, seed = '') {
    const inventories = {}, items = [], ids = new Set();
    let rows = 0;
    for (const item of array(object(raw.list).items)) {
      const id = text(object(item).id, 80);
      if (!id || id === '__proto__' || ids.has(id)) continue;
      ids.add(id);
      items.push({ id, name: text(item.name, 120), status: STATES.includes(item.status) ? item.status : 'open', ...(text(item.tab, 80) ? { tab: text(item.tab, 80) } : {}), ...(item.lang === 'fr' ? { lang: 'fr' } : {}) });
    }
    for (const [key, list] of Object.entries(object(raw.inventories))) {
      const id = text(key, 80);
      if (!id || id === '__proto__') continue;
      rows += array(list).length;
      inventories[id] = cleanRows(list, `${seed}:${id}`);
      if (!ids.has(id)) { ids.add(id); items.push({ id, name: '', status: 'open' }); }
    }
    if (!items.length) items.push({ id: 'INV-1', name: '', status: 'open' });
    const current = ids.has(object(raw.list).current) ? raw.list.current : items[0].id;
    const settings = Object.fromEntries(Object.entries(object(raw.settings)).filter(([key, value]) => key.length <= 60 && (typeof value === 'boolean' || (typeof value === 'string' && value.length <= 2000))).slice(0, 100));
    const data = { list: { current, items }, inventories, catalog: cleanCatalog(raw.catalog), users: cleanUsers(raw.users), settings };
    const now = counts(data);
    return { data, skipped: { rows: rows - now.rows, items: array(object(raw.catalog).items).length - now.catalog, users: array(raw.users).length - now.users } };
  }
  function counts(data) {
    const lists = Object.values(data.inventories);
    return { inventories: data.list.items.length, rows: lists.reduce((sum, rows) => sum + rows.length, 0), quantity: lists.reduce((sum, rows) => sum + total(rows), 0), catalog: data.catalog.items.length, users: data.users.length };
  }
  function pack(raw, device, saved = new Date().toISOString()) {
    const { data, skipped } = clean(raw, device);
    return { type: TYPE, version: 1, device, saved, counts: counts(data), skipped, data };
  }
  // Reads a file: its numbers must match its content, otherwise it is damaged.
  function read(file) {
    if (object(file).type !== TYPE || file.version !== 1 || !/^[0-9a-f]{8}$/.test(file.device)) throw new Error('not-backup');
    const { data, skipped } = clean(object(file.data), file.device);
    if (sorted(counts(data)) !== sorted(file.counts) || Object.values(skipped).some(Boolean)) throw new Error('damaged');
    return { device: file.device, saved: date(file.saved) || '', data };
  }
  const same = (a, b) => sorted(a) === sorted(b);

  /* Import into the server. db is not changed. choices = { inventories: { id: 'server'|'add'|'separate' }, catalog, settings: 'server'|'file' }.
     A row already imported (db.imported) is never counted twice. */
  function plan(db, file, choices = {}) {
    const { data, device } = file, before = counts(db), expected = { ...before };
    const inventories = { ...db.inventories }, imported = { ...(db.imported || {}) };
    const empty = !before.rows;
    // People
    const users = db.users.map(user => ({ ...user })), renamed = new Map(), userNotes = [];
    for (const user of data.users) {
      const taken = users.find(item => item.login === user.login);
      if (!taken) { users.push(user); expected.users++; }
      else if (!samePerson(taken, user)) {
        // Same login for two people: the second one receives another, unless they are already on the server.
        const known = users.find(item => samePerson(item, user)), login = known ? known.login : makeLogin(user.first, user.last, users);
        if (!known) { users.push({ ...user, login }); expected.users++; }
        renamed.set(user.login, login);
        userNotes.push({ kind: 'login', name: `${user.first} ${user.last}`, old: user.login, login });
      } else if (taken.role !== user.role || taken.active !== user.active || !same(taken.rights || [], user.rights || [])) userNotes.push({ kind: 'user', login: user.login });
    }
    const signed = row => { const next = { ...row }; for (const key of ['createdBy', 'modifiedBy']) if (renamed.has(row[key])) next[key] = renamed.get(row[key]); return next; };
    // Inventories
    // The empty starting inventory of the server makes room for those of the file.
    const items = db.list.items.filter(item => !(db.untouched && !own(db.inventories, item.id).length && !data.list.items.some(other => other.id === item.id))).map(item => ({ ...item }));
    expected.inventories = items.length;
    const lists = [], yearIn = (source, item) => yearOf({ id: item.tab || item.id, rows: own(source.inventories, item.id) });
    // A yearly file has one language: if the server already has rows for that year, its choice stays.
    const settled = new Set(db.list.items.filter(item => own(db.inventories, item.id).length).map(item => yearIn(db, item)));
    for (const read of data.list.items) {
      const { lang, ...rest } = read, item = lang && !settled.has(yearIn(data, read)) ? read : rest;
      const rows = own(data.inventories, item.id).map(signed), there = own(db.inventories, item.id), known = items.find(other => other.id === item.id);
      const seen = new Set([...there.map(row => row.clientRowId), ...array(own(imported, item.id))]);
      const added = rows.filter(row => !seen.has(row.clientRowId));
      const line = { id: item.id, rows: rows.length, quantity: total(rows), serverRows: there.length, serverQuantity: total(there), differences: [] };
      lists.push(line);
      if (!there.length) { // Nothing to combine: exact copy.
        line.state = known && !rows.length ? 'same' : 'new';
        if (!known) { items.push(item); expected.inventories++; } else if (!known.name && item.name) known.name = item.name;
        if (known && rows.length) { known.status = item.status; if (item.lang) known.lang = item.lang; }
        if (rows.length) { inventories[item.id] = rows; imported[item.id] = [...new Set([...array(own(imported, item.id)), ...rows.map(row => row.clientRowId)])]; expected.rows += rows.length; expected.quantity += total(rows); }
        continue;
      }
      const mine = new Map(), theirs = new Map();
      for (const [map, list] of [[mine, there], [theirs, rows]]) for (const row of list) map.set(pair(row), (map.get(pair(row)) || 0) + row.quantity);
      for (const key of new Set([...mine.keys(), ...theirs.keys()])) if (mine.get(key) !== theirs.get(key)) {
        const [article, type] = JSON.parse(key);
        line.differences.push({ article, type, server: mine.get(key) || 0, file: theirs.get(key) || 0 });
      }
      line.newRows = added.length;
      if (!line.differences.length) { line.state = 'same'; continue; }
      if (!added.length) { line.state = 'known'; continue; } // Everything was already imported; the server has gone on since, or the row changed on the PC.
      line.state = 'different';
      line.choice = ['add', 'separate'].includes(object(choices.inventories)[item.id]) ? choices.inventories[item.id] : 'server';
      if (line.choice === 'add') {
        const next = there.map(row => ({ ...row }));
        for (const row of added) {
          const twin = next.find(other => pair(other) === pair(row));
          if (twin) { twin.quantity += row.quantity; if (row.modified || row.created) twin.modified = [twin.modified || twin.created || '', row.modified || row.created].sort().pop(); if (row.modifiedBy || row.createdBy) twin.modifiedBy = row.modifiedBy || row.createdBy; }
          else { next.push(row); expected.rows++; }
        }
        expected.quantity += total(added);
        inventories[item.id] = next; imported[item.id] = [...new Set([...array(own(imported, item.id)), ...added.map(row => row.clientRowId)])];
      }
      if (line.choice === 'separate') {
        let id = `${item.id.slice(0, 60)} (PC ${device.slice(0, 4)})`;
        for (let n = 2; items.some(other => other.id === id) || own(db.inventories, id).length; n++) id = `${item.id.slice(0, 60)} (PC ${device.slice(0, 4)}-${n})`;
        const { tab, ...rest } = item;
        line.as = id; items.push({ ...rest, id }); inventories[id] = rows; expected.inventories++; expected.rows += rows.length; expected.quantity += total(rows);
        imported[item.id] = [...new Set([...array(own(imported, item.id)), ...added.map(row => row.clientRowId)])];
      }
    }
    // Catalogue: a barcode can only belong to one item.
    const articles = new Map(db.catalog.items.map(item => [item.article, item])), catalogNotes = [];
    const owner = new Map(db.catalog.items.filter(item => item.barcode).map(item => [item.barcode, item.article]));
    const useFile = choices.catalog === 'file';
    for (const item of data.catalog.items) {
      const there = articles.get(item.article), taken = item.barcode && owner.has(item.barcode) && owner.get(item.barcode) !== item.article;
      if (taken) catalogNotes.push({ kind: 'barcode', article: item.article, barcode: item.barcode, owner: owner.get(item.barcode) });
      if (there && !same(there, item)) { catalogNotes.push({ kind: 'item', article: item.article, server: [there.name, there.barcode], file: [item.name, item.barcode] }); if (!useFile) continue; }
      if (there && same(there, item)) continue;
      if (!there) expected.catalog++;
      const next = { ...item, barcode: taken ? there?.barcode || '' : item.barcode };
      if (there?.barcode && there.barcode !== next.barcode) owner.delete(there.barcode);
      if (next.barcode) owner.set(next.barcode, item.article);
      articles.set(item.article, next);
    }
    const catalogItems = [...articles.values()].sort((a, b) => a.article.localeCompare(b.article, undefined, { numeric: true }));
    const mode = useFile || !db.catalog.items.length ? data.catalog.mode : db.catalog.mode;
    // Settings: those of the file if the server has none yet, otherwise a choice.
    const local = { useServer: false, sharedFolder: false }, theirs = { ...data.settings, ...local };
    const hasSettings = Object.keys(db.settings).length > 0, differ = Object.keys(theirs).filter(key => !(key in local) && theirs[key] !== db.settings[key]);
    const settings = Object.keys(data.settings).length && (!hasSettings || choices.settings === 'file') ? { ...db.settings, ...theirs } : db.settings;
    if (!items.length) items.push(...db.list.items);
    const current = !empty && items.some(item => item.id === db.list.current) ? db.list.current : data.list.current;
    return {
      next: { ...db, list: { current: items.some(item => item.id === current) ? current : items[0].id, items }, inventories, imported, users, catalog: { ...db.catalog, mode, items: catalogItems }, settings },
      report: { file: counts(data), before, expected, lists, users: userNotes, catalog: catalogNotes.slice(0, 500), catalogDifferent: catalogNotes.some(note => note.kind === 'item'), settings: hasSettings ? differ.length : 0 }
    };
  }
  const api = { TYPE, clean, counts, pack, read, plan, same };
  if (typeof module !== 'undefined') module.exports = api; else root.InventoryTransfer = api;
})(typeof window === 'undefined' ? globalThis : window);
