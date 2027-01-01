/* Inventory - entry page V2.6. Works with index.html and style_statut_titre.css. No SharePoint connection yet. */
(() => {
  'use strict';

  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  const el = {
    article: $('articleInput'), quantity: $('quantityInput'), type: $('typeInput'),
    search: $('searchInput'), table: $('tableBody'), add: $('addBtn'),
    save: $('saveBtn'), reset: $('resetBtn'), export: $('exportBtn'),
    exportCsv: $('exportCsvBtn'), exportExcel: $('exportExcelBtn'), import: $('importBtn'), importFile: $('importFile'),
    count: $('articleCount'), total: $('totalQuantity'), status: $('inventoryStatus'),
    message: $('statusMessage'), backup: $('backupState'), settingsLink: $('settingsBtn'),
    inventoryId: $('inventoryId'), inventorySelect: $('inventorySelect'), lockNotice: $('lockNotice'), serverNotice: $('serverNotice'), editNote: $('editNote'), hint: $('entryHint'), articleList: $('articleList'), articleName: $('articleName'), filesMenu: $('filesMenu'), filesBtn: $('filesBtn'), camera: $('cameraBtn'), year: $('exportYear'), folder: $('folderBtn'),
    signIn: $('signIn'), login: $('loginInput'), loginError: $('loginError'),
    userBox: $('userBox'), userName: $('userName'), signOut: $('signOut')
  };
  const required = ['article', 'quantity', 'type', 'table', 'add'];
  if (required.some(key => !el[key])) {
    console.error('Inventory: required HTML elements are missing.');
    return;
  }

  const KEYS = {
    settings: 'inventory_settings_v1',
    inventory: 'inventory_data'
  };
  const defaults = {
    inventoryId: (typeof CONFIG !== 'undefined' && CONFIG.INVENTORY_ID) || 'INV-LOCAL',
    defaultQuantity: '1', autoSave: true, quickSearch: true, allowEdit: true,
    confirmDelete: true, confirmReset: true, freeEntry: true,
    defaultLanguage: 'fr', focusArticle: true, autoAddScan: false, 
    primaryColor: '#2563eb', stockColor: '#ecfdf3',
    defectColor: '#fff1f2', selectedColor: '#dbeafe'
  };
  let settings = { ...defaults };
  let rows = [];
  let editId = null;
  const inventory = InventoryList.chosen(); // { id, name, status }
  const activeInventoryId = inventory.id;
  let lastStatus = '';
  let chosenYear = '';

  function readJSON(key, fallback) {
    try {
      const value = InventoryStore.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (error) {
      console.warn('Cannot read the storage:', key, error);
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      InventoryStore.setItem(key, JSON.stringify(value));
      if (key === currentStorageKey()) { InventoryBackup.schedule(); showBackup(); }
      return true;
    } catch (error) {
      console.warn('Cannot write the storage:', error);
      showStatus('Impossible de sauvegarder localement. Vérifiez le stockage du navigateur.');
      return false;
    }
  }
  /* PC mode: say whether the list is already in Excel and whether the backup copy is done. */
  const EXPORTED = 'inventory_exported';
  let backup = null;
  const mark = () => JSON.stringify(rows.map(row => [row.article, row.quantity, row.type]));
  function markExported() { try { localStorage.setItem(EXPORTED, JSON.stringify({ id: activeInventoryId, mark: mark() })); } catch {} showBackup(); }
  function showBackup() {
    if (!el.backup || !backup || InventoryStore.server) return;
    const saved = readJSON(EXPORTED, null), parts = [];
    if (rows.length && mayExport()) parts.push(tr(saved?.id === activeInventoryId && saved.mark === mark() ? 'Tout est dans Excel.' : 'Pas encore dans Excel.'));
    if (backup.kind === 'done') parts.push(tr('Copie de secours : {time}').replace('{time}', backup.time.toLocaleTimeString(InventoryI18n.getLanguage(), { hour: '2-digit', minute: '2-digit' })));
    else if (backup.kind === 'refused') parts.push(tr('Pas de copie de secours : accès au dossier refusé. Rechargez la page pour l’autoriser.'));
    else if (backup.kind === 'failed') parts.push(tr('La copie de secours a échoué : vérifiez que le dossier existe encore.'));
    else if (backup.kind === 'none' && rows.length) parts.push(tr(!mayExport() ? 'Pas de copie de secours sur ce PC : prévenez votre chef d’équipe.' : InventoryFiles.supported() ? 'Pas de copie de secours : cliquez sur Dossier Excel pour choisir un dossier.' : 'Pas de copie de secours avec ce navigateur : utilisez Chrome ou Edge.'));
    el.backup.textContent = parts.join(' · ');
    el.backup.hidden = !parts.length;
    el.backup.classList.toggle('is-warning', ['none', 'refused', 'failed'].includes(backup.kind));
  }
  function showStatus(message) {
    lastStatus = message;
    if (el.message) el.message.textContent = tr(message);
  }
  function normalizeArticle(value) { return String(value || '').trim().toUpperCase(); }
  function newId() {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `row-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
  function currentStorageKey() {
    // One storage key per inventory. The old key is kept for migration.
    return `${KEYS.inventory}:${activeInventoryId}`;
  }
  function persist() {
    if (settings.autoSave === false && !InventoryStore.server) return true;
    return writeJSON(currentStorageKey(), rows);
  }
  /* Who sees what. Without any user (PC mode), everything. Otherwise: administrator = everything, team leader = Excel and CSV, user = nothing. */
  function role() {
    const users = window.InventoryUsers;
    if (!users || users.isAdmin() || (!InventoryStore.server && !users.list().some(user => user.active))) return 'admin';
    return users.current()?.role === 'leader' ? 'leader' : 'user';
  }
  const mayExport = () => role() !== 'user';
  function showTools() {
    const leads = mayExport(), admin = role() === 'admin', excel = leads && settings.exportExcel !== false;
    if (el.exportExcel) el.exportExcel.hidden = !excel;
    if (el.folder) el.folder.hidden = !excel || !InventoryFiles.supported();
    if (el.exportCsv) el.exportCsv.hidden = !leads || settings.exportCsv === false;
    if (el.export) el.export.hidden = !admin;
    if (el.import) el.import.hidden = !admin;
    showYears();
    if (!el.filesBtn) return;
    el.filesBtn.textContent = `${tr(admin ? 'Exporter et importer' : 'Exporter')} ▾`;
    el.filesBtn.hidden = [el.exportExcel, el.folder, el.exportCsv, el.export, el.import].every(button => button.hidden);
    if (el.filesBtn.hidden) openFiles(false);
  }
  function openFiles(open) {
    if (open) showYears();
    el.filesMenu.hidden = !open;
    el.filesBtn.setAttribute('aria-expanded', String(open));
  }
  function bindFiles() {
    if (!el.filesBtn) return;
    const box = el.filesBtn.parentElement, choices = () => [...el.filesMenu.querySelectorAll('button, select')].filter(item => !item.hidden && !item.disabled);
    el.filesBtn.addEventListener('click', () => openFiles(el.filesMenu.hidden));
    el.filesMenu.addEventListener('click', event => { if (event.target.closest('button')) openFiles(false); });
    document.addEventListener('pointerdown', event => { if (!box.contains(event.target)) openFiles(false); });
    box.addEventListener('focusout', event => { if (event.relatedTarget && !box.contains(event.relatedTarget)) openFiles(false); });
    box.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !el.filesMenu.hidden) { openFiles(false); el.filesBtn.focus(); return; }
      if (!['ArrowDown', 'ArrowUp'].includes(event.key) || event.target.tagName === 'SELECT') return;
      event.preventDefault();
      if (el.filesMenu.hidden) openFiles(true);
      const list = choices(), at = list.indexOf(document.activeElement);
      list[at < 0 ? (event.key === 'ArrowDown' ? 0 : list.length - 1) : (at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
    });
  }
  async function manualSave() {
    if (!writeJSON(currentStorageKey(), rows)) return;
    const saved = InventoryStore.server ? 'Liste enregistrée sur le serveur.' : 'Liste enregistrée dans ce navigateur.';
    showStatus(saved);
    const file = mayExport() && await InventoryFiles.current() && await InventoryFiles.save('', live());
    if (!file) return;
    showStatus(`${tr(saved)} ${file.text}`);
    if (file.ok) { markExported(); await offerNewList(file.name); }
  }
  function setError(input, message) {
    const field = input.closest('.field');
    if (field) {
      field.classList.toggle('is-invalid', Boolean(message));
      field.classList.toggle('is-valid', !message && Boolean(input.value.trim()));
      const help = field.querySelector('.field-error');
      if (help) help.textContent = tr(message);
    }
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }
  function clearErrors() { [el.article, el.quantity, el.type].forEach(input => setError(input, '')); }
  function validateForm() {
    const typed = normalizeArticle(el.article.value);
    const article = InventoryCatalog.find(typed)?.article || typed; // A barcode becomes its item number.
    const quantity = Number(el.quantity.value);
    const type = el.type.value;
    const kept = editId !== null && rows.find(row => row.clientRowId === editId)?.article === article;
    const articleError = !article ? 'Saisissez un numéro d’article.'
      : InventoryCatalog.blocks() && InventoryCatalog.unknown(article) && !kept ? 'Ce numéro n’est pas dans le catalogue.' : '';
    const quantityError = !el.quantity.value.trim() || !Number.isSafeInteger(quantity) || quantity < 1
      ? 'Saisissez un entier supérieur à 0.' : '';
    const typeError = ['Stock', 'Défectueux'].includes(type) ? '' : 'Choisissez un type valide.';
    setError(el.article, articleError);
    setError(el.quantity, quantityError);
    setError(el.type, typeError);
    const firstInvalid = articleError ? el.article : quantityError ? el.quantity : typeError ? el.type : null;
    if (firstInvalid) {
      firstInvalid.focus();
      showStatus('Corrigez les champs signalés en rouge.');
      return null;
    }
    return { article, quantity, type };
  }
  let closePicker = () => {};
  function clearForm() {
    closePicker();
    el.article.value = ''; showChosen(null);
    el.quantity.value = String(settings.defaultQuantity || '1');
    el.type.value = 'Stock';
    editId = null;
    el.add.textContent = tr('＋ Ajouter');
    clearErrors();
    if (settings.focusArticle !== false) el.article.focus();
  }
  function render() {
    const query = (el.search?.value || '').trim().toLowerCase();
    el.table.replaceChildren();
    rows.forEach((item, index) => {
      if (query && !`${item.article} ${InventoryCatalog.find(item.article)?.name || ''}`.toLowerCase().includes(query)) return;
      const rowElement = document.createElement('tr');
      rowElement.className = item.type === 'Stock' ? 'stock-row' : 'defect-row';
      const cells = [String(index + 1), item.article, String(item.quantity), tr(item.type)];
      cells.forEach(text => {
        const td = document.createElement('td');
        td.textContent = text; // Never put an item number in innerHTML.
        rowElement.appendChild(td);
      });
      const known = InventoryCatalog.find(item.article), articleCell = rowElement.children[1];
      if (InventoryCatalog.inactive(item.article)) {
        const mark = document.createElement('span');
        mark.className = 'unknown-item'; mark.textContent = tr('⚠ Inactif');
        mark.title = tr('Cet article n’est plus actif dans la source du catalogue.');
        articleCell.appendChild(mark);
      }
      if (known?.article === item.article && known.name) {
        const name = document.createElement('small');
        name.className = 'item-name'; name.textContent = known.name;
        articleCell.appendChild(name);
      } else if (InventoryCatalog.unknown(item.article)) {
        const mark = document.createElement('span');
        mark.className = 'unknown-item'; mark.textContent = tr('⚠ Inconnu');
        mark.title = tr('Ce numéro n’est pas dans le catalogue.');
        articleCell.appendChild(mark);
      }
      const actions = document.createElement('td');
      rowElement.appendChild(actions);
      el.table.appendChild(rowElement);
      if (isLocked()) return; // Closed inventory: read-only.
      if (settings.allowEdit !== false) {
        const edit = document.createElement('button');
        edit.type = 'button'; edit.className = 'edit-btn'; edit.textContent = '✏️';
        edit.title = tr('Modifier'); edit.setAttribute('aria-label', `${tr('Modifier')} ${item.article}`);
        edit.addEventListener('click', () => startEdit(item.clientRowId));
        actions.appendChild(edit);
      }
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'delete-btn'; del.textContent = '🗑';
      del.title = tr('Supprimer'); del.setAttribute('aria-label', `${tr('Supprimer')} ${item.article}`);
      del.addEventListener('click', () => deleteRow(item.clientRowId));
      actions.appendChild(del);
    });
    if (el.count) el.count.textContent = String(rows.length);
    if (el.total) el.total.textContent = String(rows.reduce((sum, row) => sum + row.quantity, 0));
    showYears();
  }
  function signature(field) {
    const user = window.InventoryUsers?.current();
    return user ? { [field]: user.login } : {};
  }
  function addOrUpdate() {
    const data = validateForm();
    if (!data) return;
    if (editId !== null) {
      const index = rows.findIndex(row => row.clientRowId === editId);
      if (index < 0) {
        clearForm(); showStatus('Cette ligne n’existe plus.'); return;
      }
      rows[index] = { ...rows[index], ...data, modified: new Date().toISOString(), ...signature('modifiedBy') };
      showStatus('Ligne modifiée.');
    } else {
      const same = rows.find(row => row.article === data.article && row.type === data.type);
      if (same) {
        const combined = same.quantity + data.quantity;
        if (!Number.isSafeInteger(combined)) {
          setError(el.quantity, 'Quantité totale trop grande.'); return;
        }
        same.quantity = combined;
        Object.assign(same, { modified: new Date().toISOString(), ...signature('modifiedBy') });
        showStatus('Quantité ajoutée à l’article existant.');
      } else {
        rows.push({ ...data, clientRowId: newId(), created: new Date().toISOString(), ...signature('createdBy') });
        showStatus('Article ajouté.');
      }
    }
    if (InventoryCatalog.inactive(data.article)) showStatus(tr('Enregistré, mais {article} est inactif dans le catalogue.').replace('{article}', () => data.article));
    if (InventoryCatalog.unknown(data.article)) showStatus(tr('Enregistré, mais {article} n’est pas dans le catalogue : vérifiez le numéro.').replace('{article}', () => data.article));
    clearForm();

	// Clear the search after adding
	if (el.search) {
		el.search.value = "";
	}
	
	// Refresh the table
	render();
	
	// Save the data
	persist();
  }
  function startEdit(id) {
    const item = rows.find(row => row.clientRowId === id);
    if (!item || settings.allowEdit === false) return;
    editId = id;
    el.article.value = item.article; showChosen(InventoryCatalog.find(item.article), item.article);
    el.quantity.value = String(item.quantity);
    el.type.value = item.type;
    el.add.textContent = tr('Enregistrer modification');
    clearErrors(); el.article.focus();
    showStatus('Modification en cours.');
  }
  
  /* =========================================
   CONFIRMATION POPUP
========================================= */

// With two named answers, the harmless one gets the focus: a scan during the question must not confirm it.
const showConfirm = (message, yes = "Confirmer", no = "") => InventoryPopup.ask(message, { yes, no: no || tr("Annuler"), focus: no ? "no" : "yes" });

/* =========================================
   DELETE AN ITEM
========================================= */

async function deleteRow(id) {

    const item = rows.find(
        row => row.clientRowId === id
    );

    if (!item) return;

    // Ask only if the setting is on
    if (settings.confirmDelete !== false) {

        const confirmed = await showConfirm(
            `${tr("Supprimer")} ${item.article} (${tr(item.type)}) ?`,
            tr("Supprimer")
        );

        if (!confirmed) return;
    }

    // Delete the row
    rows = rows.filter(
        row => row.clientRowId !== id
    );

    // Leave edit mode if needed
    if (editId === id) {
        clearForm();
    }

    // Refresh the list
    render();

    // Save (on failure, writeJSON already shows the error)
    if (persist()) showStatus("Ligne supprimée.");
}
/* =========================================
   RESET THE INVENTORY
========================================= */

async function reset() {

    if (settings.confirmReset !== false) {

        const confirmed = await showConfirm(
            tr("Vider toute la liste de cet inventaire ? Ses articles disparaîtront aussi du fichier Excel au prochain export."),
            tr("Réinitialiser")
        );

        if (!confirmed) return;
    }

    // Empty the list
    rows = [];

    // Reset the form
    clearForm();

    // Refresh the table
    render();

    // Save at once (on failure, writeJSON already shows the error)
    if (writeJSON(currentStorageKey(), rows)) showStatus("Liste réinitialisée.");
}
  function exportJSON() {
    if (!rows.length) { showStatus('Aucune ligne à exporter.'); return; }
    InventoryFiles.download(JSON.stringify({ inventaireId: activeInventoryId, articles: rows }, null, 2), 'application/json;charset=utf-8', `${safeId()}.json`);
    showStatus('Export JSON terminé.');
  }
  function safeId() { return activeInventoryId.replace(/[^a-zA-Z0-9_-]/g, '_'); }
  function csvArticle(article) {
    // Excel changes some numbers (00123, 3760123456789, 1E5, MAR12) and runs formulas.
    // The ="..." form keeps them as text; safe numbers stay as they are.
    const safe = /^[1-9]\d{0,10}$/.test(article) || /^(?![A-ZÀ-Ý]{3,9}[-. ]?\d{1,4}$)[A-ZÀ-Ý]/.test(article);
    return safe ? article : `="${article.replaceAll('"', '""')}"`;
  }
  function exportCSV() {
    if (!rows.length) { showStatus('Aucune ligne à exporter.'); return; }
    // Excel expects ; in regions with a decimal comma (France), and , elsewhere.
    const separator = (1.5).toLocaleString().includes(',') ? ';' : ',';
    const cell = value => {
      const text = String(value);
      return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const language = InventoryList.languageOf(activeInventoryId), word = text => InventoryI18n.t(text, language);
    const lines = [['Article', 'Quantité', 'Type'].map(word),
      ...rows.map(row => [csvArticle(row.article), row.quantity, word(row.type)])]; // Language of this inventory, as in its Excel tab.
    // The leading BOM lets Excel read accents correctly.
    InventoryFiles.download('\uFEFF' + lines.map(line => line.map(cell).join(separator)).join('\r\n') + '\r\n', 'text/csv;charset=utf-8', `${safeId()}.csv`);
    showStatus('Export CSV terminé.');
  }
  const live = () => ({ id: activeInventoryId, rows });
  // Chosen year, or the year of the inventory shown. The choice appears only when there are several years.
  function showYears() {
    if (!el.year) return;
    const years = InventoryFiles.years(live());
    const wanted = years.includes(chosenYear) ? chosenYear : InventoryFiles.yearShown(live());
    el.year.replaceChildren(...years.map(year => new Option(year, year, false, year === wanted)));
    el.year.hidden = years.length < 2 || settings.exportExcel === false || !mayExport();
  }
  async function exportExcel() {
    showYears();
    if (await InventoryFiles.current()) {
      const file = await InventoryFiles.save(chosenYear && el.year.value, live());
      showStatus(file ? file.text : 'Aucune ligne à exporter.');
      if (file?.ok && file.year === InventoryFiles.yearShown(live())) { markExported(); await offerNewList(file.name); } // The inventory shown is in this file.
      return;
    }
    if (InventoryBackup.shared()) { showStatus('Dossier partagé activé : choisissez d’abord ce dossier avec le bouton Dossier Excel.'); return; }
    const year = el.year.value, book = year && InventoryFiles.workbook(year, live());
    if (!book || !book.filled) { showStatus('Aucune ligne à exporter.'); return; }
    const exported = year === InventoryFiles.yearShown(live());
    InventoryFiles.download(book.build(), InventoryFiles.XLSX, book.name);
    showStatus(tr('{file} enregistré dans le dossier Téléchargements du navigateur ({n} onglet(s)).').replace('{file}', () => book.name).replace('{n}', book.count));
    if (exported) { markExported(); await offerNewList(book.name); }
  }
  // After the export: list back to zero. The Excel file is rebuilt in full each time: emptying the rows would empty
  // their tab too. So the inventory is archived with its items, and its continuation starts empty.
  async function offerNewList(file) {
    if (!rows.length || isLocked() || (InventoryStore.server && !InventoryUsers.isAdmin())) return; // Shared list: administrator only.
    const message = tr('{file} est enregistré. Mettre la liste à zéro ? Les articles déjà exportés restent dans Excel. La suite ira dans l’onglet du même inventaire, {id} : si un numéro y est déjà, les quantités sont ajoutées.')
      .replace('{file}', () => file).replace('{id}', () => InventoryList.tabOf(activeInventoryId));
    if (!await showConfirm(message, tr('Mettre à zéro'), tr('Garder la liste'))) { el.article.focus(); return; }
    try {
      if (!writeJSON(currentStorageKey(), rows)) return;
      if (!await InventoryStore.sent()) throw new Error('pending');
      const { id, list } = InventoryList.continued(activeInventoryId);
      await InventoryList.save(list);
      InventoryList.choose(id);
      await InventoryBackup.now();
      location.reload();
    } catch { showStatus('La liste n’a pas été mise à zéro. Rien n’est perdu : recommencez.'); }
  }
  // First click: choose the folder. Next clicks: show it.
  async function openFolder() {
    try {
      if (await InventoryFiles.current()) { showStatus('Dossier ouvert : clic droit sur un fichier, puis Ouvrir.'); await InventoryFiles.view(); return; }
      const folder = await InventoryFiles.choose();
      if (!folder) return;
      showStatus(tr('Les fichiers Excel iront dans le dossier « {folder} ».').replace('{folder}', () => folder.name));
      InventoryBackup.allow();
      if (await InventoryBackup.offer(message => showConfirm(message, tr('Reprendre'), tr('Non')))) { location.reload(); return; }
      InventoryBackup.schedule();
      if (InventoryBackup.shared()) showStatus(InventoryBackup.describe(await InventoryBackup.team()));
    } catch { showStatus('Impossible d’ouvrir ce dossier. Choisissez-en un autre dans les paramètres.'); }
  }
  async function importJSON(file) {
    let data;
    try { data = JSON.parse((await file.text()).replace(/^\uFEFF/, '')); } catch { data = null; }
    const source = Array.isArray(data) ? data : data?.articles;
    if (!Array.isArray(source)) { showStatus('Fichier non reconnu. Choisissez un export JSON de cette application.'); return; }
    const imported = cleanRows(source);
    if (!imported.length) { showStatus('Aucun article valide dans ce fichier. La liste n’a pas été modifiée.'); return; }

    if (InventoryCatalog.blocks() && imported.some(row => InventoryCatalog.unknown(row.article))) { showStatus('Import refusé : le fichier contient des numéros absents du catalogue.'); return; }
    const ignored = source.length - imported.length;
    const otherId = data.inventaireId && String(data.inventaireId) !== activeInventoryId ? String(data.inventaireId) : '';
    const message = [
      tr(rows.length ? 'Remplacer les {actuel} ligne(s) actuelles par les {nouveau} ligne(s) du fichier ?' : 'Importer les {nouveau} ligne(s) du fichier ?')
        .replace('{actuel}', rows.length).replace('{nouveau}', imported.length),
      otherId && tr('Ce fichier vient d’un autre inventaire : {id}.').replace('{id}', () => otherId),
      ignored && tr('{n} ligne(s) non valides seront ignorées.').replace('{n}', ignored)
    ].filter(Boolean).join(' ');
    if (!await showConfirm(message, tr(rows.length ? 'Remplacer' : 'Importer'))) return;

    // Save first: on failure, the current list stays intact.
    if (!writeJSON(currentStorageKey(), imported)) return;
    rows = imported;
    clearForm();
    if (el.search) el.search.value = '';
    render();
    showStatus(tr('Import terminé : {n} ligne(s).').replace('{n}', rows.length));
  }
  function showHint() {
    if (el.hint) el.hint.textContent = tr(settings.autoAddScan === true ? '▥ Scan activé' : '↵ Entrée pour ajouter');
  }
  /* Item chosen in the catalogue: its number in the field, its name below, then the quantity. */
  let chosen = '', chosenAt = -Infinity; // chosen: number already confirmed. Enter then adds it.
  const adds = () => settings.autoAddScan === true && editId === null; // "Auto-add after scan": nothing changes for a scan or Enter.
  function showChosen(item, article = item?.article || '') {
    chosen = article;
    if (el.articleName) el.articleName.textContent = item ? [item.name, item.inactive && tr('Inactif')].filter(Boolean).join(' · ') : '';
  }
  function chooseItem(item) {
    closePicker();
    el.article.value = item.article; showChosen(item); setError(el.article, '');
    if (!el.quantity.value.trim()) el.quantity.value = String(settings.defaultQuantity || 1);
    el.quantity.focus(); el.quantity.select();
  }
  // Counts the characters typed in a row less than 50 ms apart.
  function meter() { let count = 0, last = -Infinity; return (event, typed) => { count = typed && event.timeStamp - last < 50 ? count + 1 : 1; last = event.timeStamp; return count; }; }
  // An exact number or barcode is chosen without the list. By hand, not while a longer number is possible; a scan is always complete.
  function bindExact() {
    const speed = meter(); let scanned = false;
    el.article.addEventListener('input', event => { const count = speed(event, event.inputType === 'insertText'); scanned = count >= 4 && count === el.article.value.length; chosenAt = -Infinity; showChosen(null); });
    const pause = () => {
      const item = InventoryCatalog.find(el.article.value);
      if (!item || document.activeElement !== el.article || (scanned && adds()) || (!scanned && InventoryCatalog.longer(el.article.value))) return false;
      chooseItem(item); chosenAt = performance.now();
      return true;
    };
    const picker = el.articleList && InventoryPicker.bind(el.article, el.articleList, chooseItem, pause);
    closePicker = () => picker?.close();
    el.article.addEventListener('keydown', event => {
      if (event.isComposing || adds() || !(event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey))) return;
      const item = InventoryCatalog.find(el.article.value);
      if (!item || chosen === normalizeArticle(el.article.value)) return;
      event.preventDefault(); event.stopImmediatePropagation(); chooseItem(item);
    });
  }
  // A code scanned while the cursor is on the quantity must never become a quantity.
  function bindQuantity() {
    const speed = meter(); let before = '', blocked = -Infinity;
    el.quantity.addEventListener('keydown', event => {
      const end = ['Enter', 'Tab'].includes(event.key), now = performance.now();
      // End key of the scanner, received after the item was chosen: nothing is added yet.
      if (end && (now - blocked < 200 || (now - chosenAt < 400 && !adds()))) { chosenAt = -Infinity; event.preventDefault(); event.stopImmediatePropagation(); return; }
      if (event.key.length !== 1 || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const count = speed(event, true);
      if (count === 1) before = el.quantity.value;
      if (count < 4) return;
      event.preventDefault(); blocked = now;
      el.quantity.value = before; el.quantity.select();
      setError(el.quantity, 'Code scanné dans la quantité : il est ignoré. Ajoutez d’abord l’article en cours.');
    });
  }
  // A scanner types much faster than a person: at least 4 characters, less than 50 ms apart.
  // It may end with Enter, Tab or nothing: the code is added only once in every case.
  function bindScanner() {
    if (settings.autoAddScan !== true) return;
    const speed = meter(); let timer = 0, addedAt = -Infinity;
    el.article.addEventListener('input', event => {
      clearTimeout(timer);
      const count = speed(event, event.inputType === 'insertText');
      if (count < 4 || count !== el.article.value.length || editId !== null) return;
      timer = setTimeout(() => { addedAt = performance.now(); addOrUpdate(); }, 120);
    });
    el.article.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      clearTimeout(timer);
      // Enter received after the automatic add: do not report an empty field.
      if (!el.article.value && performance.now() - addedAt < 500) { event.preventDefault(); event.stopImmediatePropagation(); }
    });
  }
  // Camera: with automatic add, each code is added and the camera stays open; otherwise the Item field is filled in.
  function scanWithCamera() {
    InventoryCamera.open(code => {
      const automatic = settings.autoAddScan === true && editId === null;
      if (el.quantity.value.trim() === '') el.quantity.value = String(settings.defaultQuantity || 1);
      el.article.value = code; showChosen(null);
      const item = InventoryCatalog.find(code);
      if (!automatic) { clearErrors(); showStatus('Code scanné : vérifiez la quantité, puis ajoutez.'); if (item) chooseItem(item); setTimeout(() => { el.quantity.focus(); el.quantity.select(); }); return { more: false }; }
      const before = JSON.stringify(rows);
      addOrUpdate();
      if (JSON.stringify(rows) === before) return { more: false }; // Refused: the error is shown in the page.
      return { message: tr(lastStatus), more: true };
    });
  }
  let unreachable = false; // Server chosen in the settings, but no answer.
  function isLocked() { return unreachable || ['closed', 'archived'].includes(inventory.status); }
  function applyLock() {
    const locked = isLocked();
    for (const control of [el.article, el.quantity, el.type, el.add, el.camera, el.reset, el.import]) if (control) control.disabled = locked;
    if (el.lockNotice) el.lockNotice.hidden = !locked || unreachable;
    if (el.serverNotice) el.serverNotice.hidden = !unreachable;
    if (el.editNote) el.editNote.hidden = locked;
    el.status?.classList.toggle('is-locked', locked);
  }
  const label = item => [item.id, item.name].filter(Boolean).join(' · ');
  // The choice appears when there are several inventories; archived ones are not in it.
  function showInventories() {
    if (el.status) el.status.textContent = tr(InventoryList.STATES[inventory.status] || 'Ouvert');
    const items = InventoryList.data().items.filter(item => item.status !== 'archived' || item.id === activeInventoryId)
      .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
    if (el.inventoryId) { el.inventoryId.textContent = label(inventory); el.inventoryId.hidden = items.length > 1; }
    if (!el.inventorySelect) return;
    el.inventorySelect.hidden = items.length < 2;
    el.inventorySelect.replaceChildren(...items.map(item => new Option(item.status === 'open' ? label(item) : `${label(item)} (${tr(InventoryList.STATES[item.status])})`, item.id, false, item.id === activeInventoryId)));
  }
  function switchInventory() {
    if (!isLocked() && !writeJSON(currentStorageKey(), rows)) { el.inventorySelect.value = activeInventoryId; return; } // Lose nothing.
    InventoryList.choose(el.inventorySelect.value);
    location.reload();
  }
  function applySettings() {
    const stored = readJSON(KEYS.settings, {});
    settings = { ...defaults, ...(stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}) };
    showInventories();
    if (el.search) {
      const panel = el.search.closest('.panel-tools');
      if (panel) panel.hidden = settings.quickSearch === false;
    }
    showTools();
    const colors = {
      '--primary': settings.primaryColor,
      '--stock-bg': settings.stockColor,
      '--defect-bg': settings.defectColor,
      '--selected-bg': settings.selectedColor
    };
    for (const [name, color] of Object.entries(colors)) {
      if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color))
        document.documentElement.style.setProperty(name, color);
    }
    el.quantity.value = String(Number.isSafeInteger(Number(settings.defaultQuantity)) && Number(settings.defaultQuantity) > 0 ? settings.defaultQuantity : 1);
  }
  function loadInventory() {
    let saved = readJSON(currentStorageKey(), null);
    if (saved === null) {
      // Soft migration of old data for the default inventory.
      if (activeInventoryId === defaults.inventoryId) {
        saved = readJSON(KEYS.inventory, []);
        if (Array.isArray(saved) && saved.length) writeJSON(currentStorageKey(), saved);
      } else saved = [];
    }
    rows = Array.isArray(saved) ? cleanRows(saved) : [];
  }
  function cleanRows(list) {
    const ids = new Set();
    return list.filter(item => item && typeof item.article === 'string' && item.article.trim() &&
      Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) > 0 &&
      ['Stock', 'Défectueux'].includes(item.type)).map(item => {
        // Two rows with the same id would be deleted together.
        const clientRowId = item.clientRowId && !ids.has(item.clientRowId) ? item.clientRowId : newId();
        ids.add(clientRowId);
        return { ...item, article: normalizeArticle(item.article), quantity: Number(item.quantity), clientRowId };
      });
  }
  function bind() {
    if (el.camera) {
      el.camera.hidden = settings.phoneCamera !== true || !InventoryCamera.isPhone();
      el.camera.addEventListener('click', scanWithCamera);
    }
    bindHeader(); bindFiles();
    bindExact(); bindQuantity();
    bindScanner(); // Before the Enter listener below.
    el.add.addEventListener('click', addOrUpdate);
    for (const input of [el.article, el.quantity, el.type]) {
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); addOrUpdate(); }
        if (event.key === 'Escape' && editId !== null) clearForm();
      });
      const clear = () => { if (input.getAttribute('aria-invalid') === 'true') setError(input, ''); };
      input.addEventListener('input', clear); input.addEventListener('change', clear);
    }
    el.search?.addEventListener('input', render);
    el.save?.addEventListener('click', manualSave);
    el.reset?.addEventListener('click', reset);
    el.export?.addEventListener('click', exportJSON);
    el.exportExcel?.addEventListener('click', exportExcel);
    el.inventorySelect?.addEventListener('change', switchInventory);
    el.year?.addEventListener('change', () => { chosenYear = el.year.value; });
    el.folder?.addEventListener('click', openFolder);
    el.exportCsv?.addEventListener('click', exportCSV);
    el.import?.addEventListener('click', () => el.importFile?.click());
    el.importFile?.addEventListener('change', async () => {
      const file = el.importFile.files[0];
      if (file) await importJSON(file);
      el.importFile.value = ''; // Lets the same file be chosen again.
    });
    document.addEventListener('inventory:language', () => {
      showInventories(); showBackup(); showTools();
      if (chosen) showChosen(InventoryCatalog.find(chosen), chosen);
      el.add.textContent = tr(editId !== null ? 'Enregistrer modification' : '＋ Ajouter');
      showHint();
      showStatus('Langue mémorisée. La traduction complète sera ajoutée ultérieurement.');
      render();
    });
    // Every change is already saved. Do not rewrite the list on exit: another tab may have added to it.
    window.addEventListener('storage', event => {
      if (InventoryStore.server || settings.autoSave === false || event.key !== currentStorageKey()) return;
      const saved = readJSON(currentStorageKey(), []);
      rows = Array.isArray(saved) ? cleanRows(saved) : [];
      if (editId !== null && !rows.some(row => row.clientRowId === editId)) clearForm();
      render();
    });
  }
  // Fixed header: a field reached with the keyboard or a link stops below it, not behind.
  function bindHeader() {
    const header = document.querySelector('.top-header');
    if (header && window.ResizeObserver) new ResizeObserver(() => { document.documentElement.style.scrollPaddingTop = `${header.offsetHeight + parseFloat(getComputedStyle(header).top) + 12}px`; }).observe(header);
  }
  // Sign-in: asked only if the administrator created users.
  function bindSignIn() {
    if (!el.signIn || !window.InventoryUsers) return;
    const showUser = () => {
      const user = InventoryUsers.current();
      el.userBox.hidden = !user;
      if (user) el.userName.textContent = user.login;
      // A plain user has no settings, even if the administrator has just opened them in this tab.
      if (user && user.role !== 'leader' && InventoryUsers.isAdmin()) InventoryUsers.signOutAdmin().catch(() => {}).then(() => { showTools(); showBackup(); });
      showTools(); showBackup();
      if (el.settingsLink) el.settingsLink.hidden = Boolean(user) && user.role !== 'leader';
      if (InventoryUsers.signInNeeded() && !el.signIn.open) { el.login.value = ''; el.loginError.textContent = ''; el.signIn.showModal(); }
    };
    el.signIn.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      await InventorySharedUsers.pull(true); // A user created on another PC must be able to sign in.
      const password = $('loginPassword').value, choosing = !$('newPasswordPart').hidden, more = {};
      if (choosing) {
        more.newPassword = $('loginNew').value;
        const weak = more.newPassword.length < 8 ? 'Le mot de passe doit avoir au moins 8 caractères.' : more.newPassword !== $('loginNew2').value ? 'Les deux mots de passe sont différents.' : '';
        if (weak) { el.loginError.textContent = tr(weak); $('loginNew').focus(); return; }
      }
      let refused = await InventoryUsers.signIn(el.login.value, password, more);
      if (refused === InventoryUsers.ELSEWHERE) {
        if (!await InventoryUsers.askElsewhere()) { el.loginError.textContent = ''; return; }
        refused = await InventoryUsers.signIn(el.login.value, password, { ...more, force: true });
      }
      if (refused === InventoryUsers.NEW) { $('newPasswordPart').hidden = false; el.loginError.textContent = ''; $('loginNew').focus(); return; }
      if (refused) { el.loginError.textContent = tr(refused); el.login.select(); return; }
      if (InventoryStore.server) { location.reload(); return; } // Lists are sent only after sign-in.
      el.signIn.close(); showUser(); el.article.focus();
    });
    $('passwordPart').hidden = !InventoryStore.server; $('loginPassword').required = Boolean(InventoryStore.server);
    el.login.addEventListener('input', () => { $('newPasswordPart').hidden = true; });
    el.signIn.addEventListener('cancel', event => event.preventDefault());
    el.signIn.addEventListener('close', showUser);
    el.signOut.addEventListener('click', async () => {
      clearForm();
      try { await InventoryStore.depart(InventoryUsers.signOut); } catch { showStatus('Le serveur ne répond pas.'); return; }
      if (InventoryStore.server) location.reload(); else showUser();
    });
    document.addEventListener('inventory:users', showUser);
    showUser();
    InventorySharedUsers.pull();
  }
  const REFUSALS = { catalog: 'Refusé : ce numéro n’est pas dans le catalogue.', closed: 'Refusé : cet inventaire est fermé.', unknown: 'Refusé : cet inventaire n’existe plus. Rechargez la page.', 'sign-in': 'Refusé : reconnectez-vous.' };
  function bindServer() {
    InventoryStore.connect(next => { rows = cleanRows(next); render(); }, error => showStatus(error.status
      ? REFUSALS[error.message] || 'Le serveur a refusé cette modification.'
      : 'Le serveur ne répond pas. Gardez cette page ouverte : l’envoi reprendra tout seul.'));
    if (InventoryStore.server || settings.useServer !== true || !settings.serverUrl) return;
    // PC mode with a server chosen: open the server, or lock the page so that nothing is entered in the wrong place.
    const address = String(settings.serverUrl).replace(/\/+$/, '');
    unreachable = true; applyLock(); render();
    if (el.serverNotice) el.serverNotice.hidden = true;
    fetch(`${address}/api/ping`, { signal: AbortSignal.timeout(5000) }).then(reply => reply.json())
      .then(reply => { if (reply.app !== 'inventory') throw new Error(); location.replace(`${address}/`); })
      .catch(() => { if (el.serverNotice) el.serverNotice.hidden = false; });
  }
  function init() {
    applySettings(); applyLock(); showHint(); loadInventory(); bind(); render();
    showStatus('Application prête');
    el.article.focus();
    bindSignIn(); bindServer();
    InventoryBackup.watch(state => { backup = state; showBackup(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
