/* Page des parametres : sauvegarde complete d'un navigateur, controle, restauration, et import sur le serveur (calculs dans transfer.js).
   Le fichier ne contient jamais de mot de passe. Les donnees du navigateur ne sont jamais effacees par un transfert. */
(() => {
  'use strict';
  const { server, api } = window.InventoryStore, transfer = window.InventoryTransfer;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  const PREFIX = 'inventory_data:', DEVICE = 'inventory_device';
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };
  let last = ['', {}];
  const fill = (text, values) => tr(text).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
  function say(message, values = {}) { last = [message, values]; $('fullMessage').textContent = message ? fill(message, values) : ''; }
  const node = (tag, text = '', className = '') => { const item = document.createElement(tag); item.textContent = text; item.className = className; return item; };
  function table(heads, rows) {
    const box = node('div', '', 'users-scroll'), body = node('tbody'), head = node('tr'), top = node('thead'), all = node('table', '', 'users-table');
    head.append(...heads.map(text => node('th', tr(text)))); top.append(head);
    body.append(...rows.map(cells => { const row = node('tr'); row.append(...cells.map(cell => node('td', String(cell)))); return row; }));
    all.append(top, body); box.append(all); return box;
  }
  const FAILED = { 'not-backup': 'Ce fichier n’est pas une sauvegarde complète de l’application.', damaged: 'Ce fichier est abîmé ou incomplet : refaites la sauvegarde.', changed: 'Les données du serveur ont changé pendant la vérification. Choisissez le fichier de nouveau.',
    backup: 'Import annulé : le serveur n’a pas pu faire sa copie de sécurité.', large: 'Ce fichier est trop gros.' };
  const why = error => FAILED[error.message] || 'Le serveur ne répond pas.';
  const LABELS = { inventories: 'Inventaires', rows: 'Lignes comptées', quantity: 'Quantité totale', catalog: 'Articles du catalogue', users: 'Utilisateurs' };
  const when = text => new Date(text).toLocaleString(InventoryI18n.getLanguage());

  /* ---- Mode PC */
  function device() {
    let value = localStorage.getItem(DEVICE);
    if (!/^[0-9a-f]{8}$/.test(value || '')) { value = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0'); localStorage.setItem(DEVICE, value); }
    return value;
  }
  function content() {
    const inventories = {}, old = parse(localStorage.getItem('inventory_data')), list = InventoryList.data();
    for (const key of InventoryStore.keys()) if (key.startsWith(PREFIX)) inventories[key.slice(PREFIX.length)] = parse(localStorage.getItem(key)) || [];
    if (Array.isArray(old) && old.length && !inventories[CONFIG.INVENTORY_ID]) inventories[CONFIG.INVENTORY_ID] = old; // Ancienne cle, pas encore reprise.
    return { list, inventories, catalog: InventoryCatalog.data(), users: InventoryUsers.list(), settings: parse(InventoryStore.getItem('inventory_settings_v1')) || {} };
  }
  function save(name = 'sauvegarde_complete') {
    const file = transfer.pack(content(), device()), now = new Date(), two = value => String(value).padStart(2, '0');
    const title = `${name}_${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}h${two(now.getMinutes())}_PC-${file.device.slice(0, 4)}.json`;
    InventoryFiles.download(JSON.stringify(file), 'application/json;charset=utf-8', title);
    return { file, title };
  }
  // Ce que la restauration ecrirait. Le controle compare exactement cela avec le navigateur.
  const entries = data => new Map([['inventory_list', data.list], ['inventory_catalog', data.catalog], ['inventory_users', data.users], ['inventory_settings_v1', data.settings], ...Object.entries(data.inventories).map(([id, rows]) => [PREFIX + id, rows])]);
  function showCounts(columns) {
    $('fullResult').replaceChildren(table(['Contenu', ...columns.map(([label]) => label)], Object.entries(LABELS).map(([key, label]) => [tr(label), ...columns.map(([, counts]) => counts[key])])));
  }
  let checked = null;
  async function check(text) {
    checked = null; $('restoreFull').hidden = true; $('fullResult').replaceChildren();
    const file = transfer.read(parse(text)), mine = transfer.pack(content(), device());
    const writes = new Map([...entries(file.data)].map(([key, value]) => [key, parse(JSON.stringify(value))])); // Aller-retour, comme dans le stockage.
    const again = transfer.clean({ list: writes.get('inventory_list'), catalog: writes.get('inventory_catalog'), users: writes.get('inventory_users'), settings: writes.get('inventory_settings_v1'),
      inventories: Object.fromEntries([...writes].filter(([key]) => key.startsWith(PREFIX)).map(([key, value]) => [key.slice(PREFIX.length), value])) }, file.device).data;
    if (!transfer.same(again, file.data)) throw new Error('damaged');
    showCounts([['Fichier', transfer.counts(file.data)], ['Ce navigateur', mine.counts]]);
    checked = file; $('restoreFull').hidden = false;
    if (transfer.same(file.data, mine.data)) say('Sauvegarde vérifiée : elle peut être restaurée et son contenu est identique à ce navigateur.');
    else say('Sauvegarde lisible, faite le {date}, mais son contenu est différent de ce navigateur. Si c’est la vôtre, des données ont changé depuis : refaites-la.', { date: when(file.saved) });
  }
  async function restore() {
    const file = checked;
    if (!file || !await InventoryPopup.ask(fill('Restaurer la sauvegarde du {date} ? Elle remplacera les listes, le catalogue, les utilisateurs et les réglages de ce navigateur. Leur état actuel sera d’abord téléchargé dans un fichier.', { date: when(file.saved) }), { yes: tr('Restaurer'), focus: 'no' })) return;
    save('avant_restauration');
    const writes = entries(file.data), keys = new Set([...writes.keys(), ...InventoryStore.keys().filter(key => key.startsWith(PREFIX))]);
    const before = new Map([...keys].map(key => [key, localStorage.getItem(key)]));
    const put = map => { for (const [key, value] of map) if (value === null || value === undefined) localStorage.removeItem(key); else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); };
    try { put([...keys].map(key => [key, writes.get(key)])); }
    catch { put([...keys].map(key => [key, null])); put(before); say('Échec : rien n’a été changé. Le stockage du navigateur est plein ou bloqué.'); return; }
    InventoryList.choose(file.data.list.current);
    location.reload();
  }

  /* ---- Mode serveur */
  let pending = null;
  const STATES = { new: 'Nouveau : sera copié', same: 'Identique : rien à faire', known: 'Déjà importé : le serveur est gardé', different: 'Différent : à vous de choisir' };
  function choice(label, options, value, change) {
    const field = node('label', tr(label), 'field short-field'), select = node('select');
    for (const [key, text] of Object.entries(options)) select.add(new Option(tr(text), key, false, key === value));
    select.addEventListener('change', () => change(select.value));
    field.append(select); return field;
  }
  function showPreview() {
    const { report, choices, name, saved } = pending, box = $('fullResult'), parts = [node('h3', `${name} — ${when(saved)}`)];
    parts.push(table(['Contenu', 'Fichier', 'Serveur maintenant', 'Serveur après'], Object.entries(LABELS).map(([key, label]) => [tr(label), report.file[key], report.before[key], report.expected[key]])));
    parts.push(table(['Inventaire', 'Fichier (lignes / quantité)', 'Serveur (lignes / quantité)', 'Résultat'], report.lists.map(line => [line.id, `${line.rows} / ${line.quantity}`, `${line.serverRows} / ${line.serverQuantity}`, tr(STATES[line.state]) + (line.as ? ` → ${line.as}` : '')])));
    for (const line of report.lists.filter(item => item.differences.length)) {
      const details = node('details', '', 'differences'), summary = node('summary', fill('Différences de {id} : {n}', { id: line.id, n: line.differences.length }));
      details.append(summary, table(['Article', 'Type', 'Fichier', 'Serveur'], line.differences.slice(0, 500).map(item => [item.article, tr(item.type), item.file || '—', item.server || '—'])));
      if (line.differences.length > 500) details.append(node('p', tr('Seules les 500 premières différences sont affichées.'), 'help-text'));
      details.open = line.state === 'different'; parts.push(details);
      if (line.state === 'different') parts.push(choice(`${line.id}`, { server: 'Garder seulement le serveur (rien n’est importé)', add: 'Additionner les quantités', separate: 'Importer dans un inventaire séparé' }, line.choice, value => { choices.inventories[line.id] = value; preview(); }));
    }
    if (report.catalog.length) {
      parts.push(node('h3', tr('Catalogue : différences')), table(['Article', 'Fichier', 'Serveur'], report.catalog.map(item => item.kind === 'item' ? [item.article, item.file.filter(Boolean).join(' · ') || '—', item.server.filter(Boolean).join(' · ') || '—']
        : [item.article, item.barcode, fill('Code-barres déjà utilisé par {article} : non importé', { article: item.owner })])));
      if (report.catalogDifferent) parts.push(choice('Articles différents du catalogue', { server: 'Garder ceux du serveur', file: 'Prendre ceux du fichier' }, choices.catalog || 'server', value => { choices.catalog = value; preview(); }));
    }
    if (report.users.length) parts.push(node('h3', tr('Utilisateurs : différences')), table(['Utilisateur', 'Résultat'], report.users.map(item => item.kind === 'login' ? [item.name, fill('{old} est déjà pris par une autre personne : son nom de connexion sera {login}', item)] : [item.login, tr('Rôle, statut ou droits différents : ceux du serveur sont gardés')])));
    if (report.settings) parts.push(choice('Réglages différents', { server: 'Garder ceux du serveur', file: 'Prendre ceux du fichier' }, choices.settings || 'server', value => { choices.settings = value; preview(); }));
    const actions = node('div', '', 'section-actions'), go = node('button', tr('Importer sur le serveur'), 'save-btn'), cancel = node('button', tr('Annuler'), 'outline-btn');
    go.id = 'importFull'; go.type = cancel.type = 'button';
    go.addEventListener('click', () => { go.disabled = true; bring(); });
    cancel.addEventListener('click', () => { pending = null; box.replaceChildren(); say('Import annulé.'); });
    actions.append(go, cancel); parts.push(actions); box.replaceChildren(...parts);
  }
  async function preview() {
    try { Object.assign(pending, await api('POST', 'transfer/preview', { file: pending.file, choices: pending.choices })); showPreview(); say('Vérifiez les différences. Rien n’est encore enregistré.'); }
    catch (error) { pending = null; $('fullResult').replaceChildren(); say(why(error)); }
  }
  async function bring() {
    const { report } = pending;
    try {
      const reply = await api('POST', 'transfer/import', { file: pending.file, choices: pending.choices, stamp: pending.stamp });
      pending = null;
      $('fullResult').replaceChildren(table(['Contenu', 'Fichier', 'Serveur avant', 'Serveur après', 'Attendu'], Object.entries(LABELS).map(([key, label]) => [tr(label), report.file[key], report.before[key], reply.after[key], reply.report.expected[key]])));
      const done = node('button', tr('Actualiser la page'), 'outline-btn'); done.type = 'button'; done.addEventListener('click', () => location.reload());
      $('fullResult').append(done);
      say(reply.correct ? 'Import terminé et vérifié : les nombres sont ceux attendus. Les données du PC d’origine n’ont pas été touchées.' : 'Attention : les nombres ne correspondent pas à ceux attendus. N’utilisez pas encore le serveur et gardez votre fichier.');
    } catch (error) { pending = null; $('fullResult').replaceChildren(); say(why(error)); }
  }

  $('fullPc').hidden = Boolean(server); $('fullServer').hidden = !server;
  function showDaily() {
    if (!server?.backup) return;
    $('dailyState').textContent = server.backup.failed ? tr('Attention : la dernière sauvegarde automatique du serveur a échoué. Prévenez le service informatique.')
      : fill('Sauvegarde automatique du serveur : dernière copie le {date}, {n} copie(s) gardée(s).', { date: server.backup.last, n: server.backup.count });
  }
  $('makeFull').addEventListener('click', () => {
    try {
      const { file, title } = save(), bad = Object.values(file.skipped).reduce((sum, count) => sum + count, 0);
      showCounts([['Fichier', file.counts]]); $('restoreFull').hidden = true;
      if (bad) say('Sauvegarde enregistrée dans Téléchargements : {title}. Attention, {n} élément(s) illisible(s) n’ont pas pu être copiés.', { title, n: bad });
      else say('Sauvegarde enregistrée dans Téléchargements : {title}. Cliquez maintenant sur « Vérifier une sauvegarde » et choisissez ce fichier.', { title });
    } catch (error) { console.warn('Sauvegarde :', error); say('La sauvegarde n’a pas pu être faite.'); }
  });
  for (const id of ['checkFull', 'chooseFull']) $(id).addEventListener('click', () => $('fullFile').click());
  $('restoreFull').addEventListener('click', restore);
  $('fullFile').addEventListener('change', async () => {
    const file = $('fullFile').files[0];
    if (!file) return;
    const text = await file.text(); $('fullFile').value = '';
    try {
      if (!server) { await check(text); return; }
      const found = parse(text); transfer.read(found);
      pending = { file: found, name: file.name, saved: found.saved, choices: { inventories: {} } };
      await preview();
    } catch (error) { $('fullResult').replaceChildren(); $('restoreFull').hidden = true; say(FAILED[error.message] || FAILED['not-backup']); }
  });
  document.addEventListener('inventory:language', () => { say(...last); showDaily(); if (pending) showPreview(); });
  showDaily();
})();
