/* Excel files by year: window.InventoryFiles. Each tab has the language of its inventory.
   With Chrome or Edge, a folder chosen once receives the files; otherwise they go to Downloads. */
(() => {
  'use strict';
  const PREFIX = 'inventory_data:', WRITTEN = 'inventory_files', XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };
  const valid = row => row && typeof row.article === 'string' && Number(row.quantity) > 0 && InventorySync.TYPES.includes(row.type);
  const order = (a, b) => a.localeCompare(b, undefined, { numeric: true });

  // One list per tab: an inventory and its continuations. Same item and same type: quantities are added.
  // live = { id, rows }: list on screen, newer than the storage. The current inventory has its tab even when empty.
  // team = lists of the other PCs in the shared folder (backup.js).
  // rows: added up; every: the rows as entered, to know who added them and when.
  function inventories(live, team = []) {
    const ids = new Set(InventoryStore.keys().filter(key => key.startsWith(PREFIX)).map(key => key.slice(PREFIX.length)));
    const { current } = InventoryList.data();
    ids.add(current);
    if (live) ids.add(live.id);
    const tabs = new Map(), every = new Map();
    const add = (tab, rows) => {
      if (!tabs.has(tab)) { tabs.set(tab, new Map()); every.set(tab, []); }
      const lines = tabs.get(tab);
      for (const row of Array.isArray(rows) ? rows.filter(valid) : []) {
        every.get(tab).push(row);
        const key = JSON.stringify([row.article, row.type]), same = lines.get(key);
        lines.set(key, same ? { ...same, quantity: same.quantity + Number(row.quantity) } : { ...row, quantity: Number(row.quantity) });
      }
    };
    for (const id of [...ids].sort(order)) add(InventoryList.tabOf(id), live && live.id === id ? live.rows : parse(InventoryStore.getItem(PREFIX + id)));
    for (const pc of team) for (const id of Object.keys(pc.inventories).sort(order)) add(pc.tabOf(id), pc.inventories[id]);
    return [...tabs].map(([id, lines]) => ({ id, rows: [...lines.values()], every: every.get(id) })).sort((a, b) => order(a.id, b.id))
      .filter(({ id, rows }) => rows.length || id === InventoryList.tabOf(current));
  }
  const { yearOf } = window.InventorySync;
  const yearShown = (live, team) => yearOf(inventories(live, team).find(item => item.id === InventoryList.tabOf(live.id)) || live);
  const years = live => [...new Set(inventories(live).filter(item => item.rows.length).map(yearOf))].sort().reverse();
  // Language of each tab. In a shared folder, if two PCs chose differently for the same tab, the one with the first entry wins: same result everywhere.
  function languageIn(tab, live, team = []) {
    const first = rows => rows.map(row => String(row?.created || '')).filter(Boolean).sort()[0] || '~';
    const rowsOf = id => { const rows = live && live.id === id ? live.rows : parse(InventoryStore.getItem(PREFIX + id)); return Array.isArray(rows) ? rows : []; };
    const mine = InventoryList.data().items.filter(item => InventoryList.tabOf(item.id) === tab), choices = team.filter(pc => pc.languages[tab]).map(pc => pc.languages[tab]);
    if (mine.length) choices.push({ lang: InventoryList.languageOf(tab), first: first(mine.flatMap(item => rowsOf(item.id))) });
    return choices.sort((a, b) => a.first < b.first ? -1 : a.first > b.first ? 1 : a.lang < b.lang ? -1 : 1)[0]?.lang || 'en';
  }
  // One line per item number: its quantities, who counted it and the last date.
  function byArticle(rows) {
    const found = new Map(), people = new Map((window.InventoryUsers?.list() || []).map(user => [user.login, `${user.first} ${user.last}`]));
    for (const row of rows) {
      if (!found.has(row.article)) found.set(row.article, { article: row.article, 'Stock': 0, 'Défectueux': 0, names: new Set(), date: '' });
      const line = found.get(row.article);
      line[row.type] += Number(row.quantity);
      for (const login of [row.createdBy, row.modifiedBy]) if (login) line.names.add(people.get(login) || login);
      for (const date of [row.created, row.modified]) if (!Number.isNaN(Date.parse(date)) && (!line.date || Date.parse(date) > Date.parse(line.date))) line.date = date;
    }
    return [...found.values()].sort((a, b) => order(a.article, b.article) || (a.article < b.article ? -1 : 1));
  }
  // Name of a tab: the date written in the id (excel.js adds (2), (3) on the same day), otherwise the id.
  function dateOf(id) {
    const [, year, month, day] = /(?:^|\D)(20\d{2})-(\d{2})-(\d{2})(?!\d)/.exec(id) || [], date = `${year}-${month}-${day}`;
    return year && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date) ? date : '';
  }
  // Tabs by date; those without a date come last.
  const byDate = (a, b) => (dateOf(a.id) || '~') < (dateOf(b.id) || '~') ? -1 : (dateOf(a.id) || '~') > (dateOf(b.id) || '~') ? 1 : order(a.id, b.id);
  // Two tables side by side: the items of the catalogue, and the others. Without a catalogue, everything is in the first one.
  function sheet(id, rows, language) {
    const word = text => InventoryI18n.t(text, language), { items } = InventoryCatalog.data(), known = new Map(items.map(item => [item.article, item]));
    const inside = line => !items.length || known.has(line.article), lines = byArticle(rows);
    const table = (title, color, list, more, values) => ({
      title: word(title), color, empty: word('Aucun article'),
      columns: [['Article', 'text'], ['Désignation', 'names'], ['Stock', 'number'], ['Défectueux', 'red'], ['Total', 'number'], ...more].map(([name, kind]) => ({ title: word(name), kind })),
      rows: list.map(line => [line.article, known.get(line.article)?.name, line['Stock'], line['Défectueux'], line['Stock'] + line['Défectueux'], ...values(line)]),
      total: [word('Total'), '', ...[['Stock'], ['Défectueux'], ['Stock', 'Défectueux']].map(types => list.reduce((sum, line) => types.reduce((all, type) => all + line[type], sum), 0))]
    });
    return {
      name: dateOf(id) || id,
      top: [[word('Inventaire'), InventoryList.data().items.find(item => item.id === id)?.name || '–'], [word('Identifiant'), id],
        [word('Date d’export'), new Date().toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' })]],
      tables: [table('Catalogue', 'blue', lines.filter(inside), [], () => []),
        table('Hors catalogue', 'yellow', lines.filter(line => !inside(line)), [['Ajouté par', 'names'], ['Date', 'date']], line => [[...line.names].sort(order).join(', '), line.date ? new Date(line.date) : ''])]
    };
  }
  function workbook(year, live, team) {
    const settings = parse(InventoryStore.getItem('inventory_settings_v1')) || {};
    const list = inventories(live, team).filter(item => yearOf(item) === year).sort(byDate);
    const sheets = list.map(({ id, every }) => sheet(id, every, languageIn(id, live, team)));
    const shown = InventoryList.tabOf(live ? live.id : InventoryList.data().current);
    const pattern = String(settings.excelName || 'inventaire_{annee}').replace(/\.xlsx$/i, '');
    const name = (pattern.includes('{annee}') ? pattern : `${pattern}_{annee}`).replaceAll('{annee}', year).replace(/[\\/:*?"<>|\x00-\x1F]/g, '_');
    return { name: `${name}.xlsx`, count: sheets.length, filled: list.some(item => item.rows.length), build: () => InventoryExcel.build(sheets, Math.max(0, list.findIndex(item => item.id === shown))) };
  }

  /* Chosen folder, kept in IndexedDB (localStorage only takes text). */
  const supported = () => window.isSecureContext && typeof window.showDirectoryPicker === 'function';
  const database = () => new Promise((resolve, reject) => {
    const request = indexedDB.open('inventory_files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('handles');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function handles(mode, action) {
    const db = await database();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction('handles', mode), request = action(transaction.objectStore('handles'));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    } finally { db.close(); }
  }
  let folder; // undefined: not read yet.
  async function current() {
    if (!supported()) return null;
    if (folder === undefined) folder = await handles('readonly', store => store.get('folder')).catch(() => null) || null;
    return folder;
  }
  async function choose() { // null if the person cancels.
    try { folder = await window.showDirectoryPicker({ id: 'inventaire', mode: 'readwrite' }); }
    catch (error) { if (error.name === 'AbortError') return null; throw error; }
    await handles('readwrite', store => store.put(folder, 'folder')).catch(() => {}); // Otherwise kept until the page changes.
    return folder;
  }
  // The browser cannot open the Explorer: open the Windows "Open" window in this folder.
  async function view() {
    try { await window.showOpenFilePicker({ startIn: await current() }); }
    catch (error) { if (error.name !== 'AbortError') throw error; }
  }
  async function allowed(directory) {
    const mode = { mode: 'readwrite' };
    return await directory.queryPermission(mode) === 'granted' || await directory.requestPermission(mode) === 'granted';
  }
  async function write(directory, name, content) {
    const stream = await (await directory.getFileHandle(name, { create: true })).createWritable();
    try { await stream.write(content); await stream.close(); }
    catch (error) { await stream.abort().catch(() => {}); throw error; }
  }
  // A file changed by hand, or by a PC outside the shared folder, is copied before it is replaced.
  async function keepOther(directory, name, team) {
    let file;
    try { file = await (await directory.getFileHandle(name)).getFile(); } catch (error) { if (error.name === 'NotFoundError') return ''; throw error; }
    const known = [parse(localStorage.getItem(WRITTEN)), ...team.map(pc => pc.written)].map(files => files?.[name]);
    if (!file.size || known.some(mark => mark && mark.size === file.size && mark.time === file.lastModified)) return '';
    const now = new Date(), two = value => String(value).padStart(2, '0');
    const copy = name.replace(/\.xlsx$/, `_copie_${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.xlsx`);
    await write(directory, copy, await file.arrayBuffer());
    return copy;
  }
  function download(content, type, name) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url; link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  // Returns a message ready to translate, its values, and true if the file is written.
  async function toFolder(book, team) {
    const directory = await current();
    try {
      if (!await allowed(directory)) return ['Fichier Excel non enregistré : l’accès au dossier « {folder} » a été refusé.', { folder: directory.name }];
      const copy = await keepOther(directory, book.name, team);
      await write(directory, book.name, book.build());
      const file = await (await directory.getFileHandle(book.name)).getFile();
      try { localStorage.setItem(WRITTEN, JSON.stringify({ ...parse(localStorage.getItem(WRITTEN)), [book.name]: { size: file.size, time: file.lastModified } })); } catch {}
      return [copy ? '{file} enregistré dans le dossier « {folder} ». L’ancien fichier avait été modifié : il est gardé sous le nom {copy}.' : '{file} enregistré dans le dossier « {folder} ».', { file: book.name, folder: directory.name, copy }, true];
    } catch (error) {
      console.warn('Excel:', error);
      return ['{file} n’a pas pu être enregistré. Fermez-le dans Excel et vérifiez que le dossier « {folder} » existe encore, puis recommencez.', { file: book.name, folder: directory.name }];
    }
  }
  const text = ([message, values]) => Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, () => value), InventoryI18n.t(message));
  // Saves the file of the year (by default, that of the list on screen). Returns { text, ok, name, year }, or null without items.
  async function save(year, live, evenEmpty = false) {
    let team;
    try { team = await InventoryBackup.team(); }
    catch (error) { console.warn('Shared folder:', error); return { text: InventoryI18n.t('Excel non enregistré : les listes des autres PC n’ont pas pu être lues. Vérifiez l’accès au dossier partagé, puis recommencez.'), ok: false }; }
    const wanted = year || yearShown(live, team), book = workbook(wanted, live, team);
    if (!book.filled && !evenEmpty) return null;
    const reply = await toFolder(book, team), ok = reply[2] === true;
    if (ok && InventoryBackup.shared()) await InventoryBackup.now(); // The other PCs will know that this file comes from the application.
    return { text: [text(reply), ok ? InventoryBackup.describe(team) : ''].filter(Boolean).join(' '), ok, name: book.name, year: wanted };
  }
  window.InventoryFiles = { years, yearOf, yearShown, workbook, supported, current, choose, view, allowed, write, save, download, XLSX };
})();
