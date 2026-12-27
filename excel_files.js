/* Fichiers Excel par annee : window.InventoryFiles. Contenu toujours en anglais.
   Avec Chrome ou Edge, un dossier choisi une fois recoit les fichiers ; sinon, ils vont dans Telechargements. */
(() => {
  'use strict';
  const PREFIX = 'inventory_data:', WRITTEN = 'inventory_files', XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const english = text => InventoryI18n.t(text, 'en');
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };
  const valid = row => row && typeof row.article === 'string' && Number(row.quantity) > 0 && InventorySync.TYPES.includes(row.type);
  const order = (a, b) => a.localeCompare(b, undefined, { numeric: true });

  // Une liste par onglet : un inventaire et ses suites. Meme article et meme type : quantites ajoutees.
  // live = { id, rows } : liste affichee, plus recente que le stockage. L'inventaire en cours a son onglet meme vide.
  // team = listes des autres PC du dossier partage (backup.js).
  function inventories(live, team = []) {
    const ids = new Set(InventoryStore.keys().filter(key => key.startsWith(PREFIX)).map(key => key.slice(PREFIX.length)));
    const { current } = InventoryList.data();
    ids.add(current);
    if (live) ids.add(live.id);
    const tabs = new Map();
    const add = (tab, rows) => {
      if (!tabs.has(tab)) tabs.set(tab, new Map());
      const lines = tabs.get(tab);
      for (const row of Array.isArray(rows) ? rows.filter(valid) : []) {
        const key = JSON.stringify([row.article, row.type]), same = lines.get(key);
        lines.set(key, same ? { ...same, quantity: same.quantity + Number(row.quantity) } : { ...row, quantity: Number(row.quantity) });
      }
    };
    for (const id of [...ids].sort(order)) add(InventoryList.tabOf(id), live && live.id === id ? live.rows : parse(InventoryStore.getItem(PREFIX + id)));
    for (const pc of team) for (const id of Object.keys(pc.inventories).sort(order)) add(pc.tabOf(id), pc.inventories[id]);
    return [...tabs].map(([id, lines]) => ({ id, rows: [...lines.values()] })).sort((a, b) => order(a.id, b.id))
      .filter(({ id, rows }) => rows.length || id === InventoryList.tabOf(current));
  }
  // Annee ecrite dans l'identifiant, sinon premiere date de saisie, sinon annee en cours.
  function yearOf({ id, rows }) {
    const inId = /(?:^|\D)(20\d{2})(?!\d)/.exec(id);
    if (inId) return inId[1];
    const first = rows.map(row => String(row.created || '')).filter(date => /^20\d{2}-/.test(date)).sort()[0];
    return first ? first.slice(0, 4) : String(new Date().getFullYear());
  }
  const yearShown = (live, team) => yearOf(inventories(live, team).find(item => item.id === InventoryList.tabOf(live.id)) || live);
  const years = live => [...new Set(inventories(live).filter(item => item.rows.length).map(yearOf))].sort().reverse();
  function workbook(year, live, team) {
    const list = inventories(live, team).filter(item => yearOf(item) === year);
    const header = ['Article', 'Quantité', 'Type'].map(english);
    const sheets = list.map(({ id, rows }) => ({ name: id, rows: [header, ...rows.map(row => [row.article, Number(row.quantity), english(row.type)])] }));
    const shown = InventoryList.tabOf(live ? live.id : InventoryList.data().current);
    const pattern = String(parse(InventoryStore.getItem('inventory_settings_v1'))?.excelName || 'inventaire_{annee}').replace(/\.xlsx$/i, '');
    const name = (pattern.includes('{annee}') ? pattern : `${pattern}_{annee}`).replaceAll('{annee}', year).replace(/[\\/:*?"<>|\x00-\x1F]/g, '_');
    return { name: `${name}.xlsx`, count: sheets.length, filled: list.some(item => item.rows.length), build: () => InventoryExcel.build(sheets, Math.max(0, list.findIndex(item => item.id === shown))) };
  }

  /* Dossier choisi, garde dans IndexedDB (localStorage n'accepte que du texte). */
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
  let folder; // undefined : pas encore lu.
  async function current() {
    if (!supported()) return null;
    if (folder === undefined) folder = await handles('readonly', store => store.get('folder')).catch(() => null) || null;
    return folder;
  }
  async function choose() { // null si la personne annule.
    try { folder = await window.showDirectoryPicker({ id: 'inventaire', mode: 'readwrite' }); }
    catch (error) { if (error.name === 'AbortError') return null; throw error; }
    await handles('readwrite', store => store.put(folder, 'folder')).catch(() => {}); // Sinon, garde jusqu'au changement de page.
    return folder;
  }
  // Le navigateur ne peut pas ouvrir l'Explorateur : on ouvre la fenetre « Ouvrir » de Windows dans ce dossier.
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
  // Un fichier modifie a la main, ou par un PC hors du dossier partage, est copie avant d'etre remplace.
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
  // Reponse : message pret a traduire, ses valeurs, et true si le fichier est ecrit.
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
      console.warn('Excel :', error);
      return ['{file} n’a pas pu être enregistré. Fermez-le dans Excel et vérifiez que le dossier « {folder} » existe encore, puis recommencez.', { file: book.name, folder: directory.name }];
    }
  }
  const text = ([message, values]) => Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, () => value), InventoryI18n.t(message));
  // Enregistre le fichier de l'annee (par defaut, celle de la liste affichee). Reponse : { text, ok, name, year }, ou null sans article.
  async function save(year, live, evenEmpty = false) {
    let team;
    try { team = await InventoryBackup.team(); }
    catch (error) { console.warn('Dossier partage :', error); return { text: InventoryI18n.t('Excel non enregistré : les listes des autres PC n’ont pas pu être lues. Vérifiez l’accès au dossier partagé, puis recommencez.'), ok: false }; }
    const wanted = year || yearShown(live, team), book = workbook(wanted, live, team);
    if (!book.filled && !evenEmpty) return null;
    const reply = await toFolder(book, team), ok = reply[2] === true;
    if (ok && InventoryBackup.shared()) await InventoryBackup.now(); // Les autres PC sauront que ce fichier vient de l'application.
    return { text: [text(reply), ok ? InventoryBackup.describe(team) : ''].filter(Boolean).join(' '), ok, name: book.name, year: wanted };
  }
  window.InventoryFiles = { english, years, yearOf, yearShown, workbook, supported, current, choose, view, allowed, write, save, download, XLSX };
})();
