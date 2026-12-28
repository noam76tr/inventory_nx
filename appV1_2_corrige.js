/* Inventaire - app.js V1.1
   Compatible avec index.html / style.css existants.
   Donnees locales uniquement : aucune connexion SharePoint dans cette version.
*/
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
    message: $('statusMessage'), backup: $('backupState'), language: $('languageSelect'), settingsLink: $('settingsBtn'),
    inventoryId: $('inventoryId'), inventorySelect: $('inventorySelect'), lockNotice: $('lockNotice'), serverNotice: $('serverNotice'), editNote: $('editNote'), hint: $('entryHint'), articleList: $('articleList'), camera: $('cameraBtn'), year: $('exportYear'), folder: $('folderBtn'),
    signIn: $('signIn'), login: $('loginInput'), loginError: $('loginError'),
    userBox: $('userBox'), userName: $('userName'), signOut: $('signOut')
  };
  const required = ['article', 'quantity', 'type', 'table', 'add'];
  if (required.some(key => !el[key])) {
    console.error('Inventaire : elements HTML requis manquants.');
    return;
  }

  const KEYS = {
    settings: 'inventory_settings_v1',
    inventory: 'inventory_data',
    language: 'inventory_language'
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
      console.warn('Lecture locale impossible :', key, error);
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      InventoryStore.setItem(key, JSON.stringify(value));
      if (key === currentStorageKey()) { InventoryBackup.schedule(); showBackup(); }
      return true;
    } catch (error) {
      console.warn('Sauvegarde locale impossible :', error);
      showStatus('Impossible de sauvegarder localement. Vérifiez le stockage du navigateur.');
      return false;
    }
  }
  /* Mode PC : dire si la liste est deja dans Excel et si la copie de secours est faite. */
  const EXPORTED = 'inventory_exported';
  let backup = null;
  const mark = () => JSON.stringify(rows.map(row => [row.article, row.quantity, row.type]));
  function markExported() { try { localStorage.setItem(EXPORTED, JSON.stringify({ id: activeInventoryId, mark: mark() })); } catch {} showBackup(); }
  function showBackup() {
    if (!el.backup || !backup || InventoryStore.server) return;
    const saved = readJSON(EXPORTED, null), parts = [];
    if (rows.length) parts.push(tr(saved?.id === activeInventoryId && saved.mark === mark() ? 'Tout est dans Excel.' : 'Pas encore dans Excel.'));
    if (backup.kind === 'done') parts.push(tr('Copie de secours : {time}').replace('{time}', backup.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })));
    else if (backup.kind === 'refused') parts.push(tr('Pas de copie de secours : accès au dossier refusé. Rechargez la page pour l’autoriser.'));
    else if (backup.kind === 'failed') parts.push(tr('La copie de secours a échoué : vérifiez que le dossier existe encore.'));
    else if (backup.kind === 'none' && rows.length) parts.push(tr(InventoryFiles.supported() ? 'Pas de copie de secours : cliquez sur Dossier Excel pour choisir un dossier.' : 'Pas de copie de secours avec ce navigateur : utilisez Chrome ou Edge.'));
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
    // Inventaires separes localement. L'ancienne cle est conservee pour migration.
    return `${KEYS.inventory}:${activeInventoryId}`;
  }
  function persist() {
    if (settings.autoSave === false && !InventoryStore.server) return true;
    return writeJSON(currentStorageKey(), rows);
  }
  async function manualSave() {
    if (!writeJSON(currentStorageKey(), rows)) return;
    const saved = InventoryStore.server ? 'Liste enregistrée sur le serveur.' : 'Liste enregistrée dans ce navigateur.';
    showStatus(saved);
    const file = await InventoryFiles.current() && await InventoryFiles.save('', live());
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
    const article = InventoryCatalog.find(typed)?.article || typed; // Un code-barres devient son numero d'article.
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
  function clearForm() {
    el.article.value = '';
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
        td.textContent = text; // Ne jamais injecter un article dans innerHTML.
        rowElement.appendChild(td);
      });
      const known = InventoryCatalog.find(item.article), articleCell = rowElement.children[1];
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
      if (isLocked()) return; // Inventaire ferme : lecture seule.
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
    if (InventoryCatalog.unknown(data.article)) showStatus(tr('Enregistré, mais {article} n’est pas dans le catalogue : vérifiez le numéro.').replace('{article}', () => data.article));
    clearForm();

	// Réinitialiser la recherche après l'ajout
	if (el.search) {
		el.search.value = "";
	}
	
	// Actualiser le tableau
	render();
	
	// Sauvegarder les données
	persist();
  }
  function startEdit(id) {
    const item = rows.find(row => row.clientRowId === id);
    if (!item || settings.allowEdit === false) return;
    editId = id;
    el.article.value = item.article;
    el.quantity.value = String(item.quantity);
    el.type.value = item.type;
    el.add.textContent = tr('Enregistrer modification');
    clearErrors(); el.article.focus();
    showStatus('Modification en cours.');
  }
  
  /* =========================================
   POPUP DE CONFIRMATION
========================================= */

function showConfirm(message, confirmText = "Confirmer", cancelText = "") {

    return new Promise(resolve => {

        const overlay =
            document.getElementById("modalOverlay");

        const modalText =
            document.getElementById("modalText");

        const confirmBtn =
            document.getElementById("modalConfirm");

        const cancelBtn =
            document.getElementById("modalCancel");

        // Texte de confirmation
        modalText.textContent = message;

        confirmBtn.textContent = confirmText;

        cancelBtn.textContent = cancelText || tr("Annuler");

        // Afficher le popup
        overlay.classList.remove("hidden");

        (cancelText ? cancelBtn : confirmBtn).focus(); // Un scan pendant la question ne doit pas la valider.

        function close(result) {

            overlay.classList.add("hidden");

            confirmBtn.removeEventListener("click", onConfirm);

            cancelBtn.removeEventListener("click", onCancel);

            document.removeEventListener("keydown", onKeyDown);

            resolve(result);
        }

        function onConfirm() {
            close(true);
        }

        function onCancel() {
            close(false);
        }

        function onKeyDown(event) {

            if (event.key === "Escape") {
                close(false);
            }

        }

        confirmBtn.addEventListener("click", onConfirm);

        cancelBtn.addEventListener("click", onCancel);

        document.addEventListener("keydown", onKeyDown);

    });

}

/* =========================================
   SUPPRIMER UN ARTICLE
========================================= */

async function deleteRow(id) {

    const item = rows.find(
        row => row.clientRowId === id
    );

    if (!item) return;

    // Vérifier si confirmation activée
    if (settings.confirmDelete !== false) {

        const confirmed = await showConfirm(
            `${tr("Supprimer")} ${item.article} (${tr(item.type)}) ?`,
            tr("Supprimer")
        );

        if (!confirmed) return;
    }

    // Supprimer la ligne
    rows = rows.filter(
        row => row.clientRowId !== id
    );

    // Annuler le mode modification si nécessaire
    if (editId === id) {
        clearForm();
    }

    // Actualiser la liste
    render();

    // Sauvegarder (en cas d'echec, writeJSON affiche deja l'erreur)
    if (persist()) showStatus("Ligne supprimée.");
}
/* =========================================
   RÉINITIALISER L'INVENTAIRE
========================================= */

async function reset() {

    if (settings.confirmReset !== false) {

        const confirmed = await showConfirm(
            tr("Vider toute la liste de cet inventaire ? Ses articles disparaîtront aussi du fichier Excel au prochain export."),
            tr("Réinitialiser")
        );

        if (!confirmed) return;
    }

    // Vider la liste
    rows = [];

    // Réinitialiser le formulaire
    clearForm();

    // Actualiser le tableau
    render();

    // Sauvegarder immédiatement (en cas d'echec, writeJSON affiche deja l'erreur)
    if (writeJSON(currentStorageKey(), rows)) showStatus("Liste réinitialisée.");
}
  function exportJSON() {
    if (!rows.length) { showStatus('Aucune ligne à exporter.'); return; }
    InventoryFiles.download(JSON.stringify({ inventaireId: activeInventoryId, articles: rows }, null, 2), 'application/json;charset=utf-8', `${safeId()}.json`);
    showStatus('Export JSON terminé.');
  }
  function safeId() { return activeInventoryId.replace(/[^a-zA-Z0-9_-]/g, '_'); }
  function csvArticle(article) {
    // Excel transforme certains numeros (00123, 3760123456789, 1E5, MAR12) et execute les formules.
    // La forme ="..." les garde en texte ; les numeros sans risque restent tels quels.
    const safe = /^[1-9]\d{0,10}$/.test(article) || /^(?![A-ZÀ-Ý]{3,9}[-. ]?\d{1,4}$)[A-ZÀ-Ý]/.test(article);
    return safe ? article : `="${article.replaceAll('"', '""')}"`;
  }
  function exportCSV() {
    if (!rows.length) { showStatus('Aucune ligne à exporter.'); return; }
    // Excel attend ; dans les regions a virgule decimale (France), et , ailleurs.
    const separator = (1.5).toLocaleString().includes(',') ? ';' : ',';
    const cell = value => {
      const text = String(value);
      return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const lines = [['Article', 'Quantité', 'Type'].map(InventoryFiles.english),
      ...rows.map(row => [csvArticle(row.article), row.quantity, InventoryFiles.english(row.type)])]; // Contenu toujours en anglais, comme le fichier Excel.
    // Le caractere BOM initial permet a Excel de lire correctement les accents.
    InventoryFiles.download('\uFEFF' + lines.map(line => line.map(cell).join(separator)).join('\r\n') + '\r\n', 'text/csv;charset=utf-8', `${safeId()}.csv`);
    showStatus('Export CSV terminé.');
  }
  const live = () => ({ id: activeInventoryId, rows });
  // Annee choisie, sinon celle de l'inventaire affiche. Le choix n'apparait que s'il y a plusieurs annees.
  function showYears() {
    if (!el.year) return;
    const years = InventoryFiles.years(live());
    const wanted = years.includes(chosenYear) ? chosenYear : InventoryFiles.yearShown(live());
    el.year.replaceChildren(...years.map(year => new Option(year, year, false, year === wanted)));
    el.year.hidden = years.length < 2 || settings.exportExcel === false;
  }
  async function exportExcel() {
    showYears();
    if (await InventoryFiles.current()) {
      const file = await InventoryFiles.save(chosenYear && el.year.value, live());
      showStatus(file ? file.text : 'Aucune ligne à exporter.');
      if (file?.ok && file.year === InventoryFiles.yearShown(live())) { markExported(); await offerNewList(file.name); } // L'inventaire affiche est dans ce fichier.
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
  // Apres l'export : liste a zero. Le fichier Excel est refait en entier chaque fois : vider les lignes viderait
  // aussi leur onglet. L'inventaire est donc archive avec ses articles, et sa suite commence vide.
  async function offerNewList(file) {
    if (!rows.length || isLocked() || (InventoryStore.server && !InventoryUsers.isAdmin())) return; // Liste commune : administrateur seulement.
    const message = tr('{file} est enregistré. Mettre la liste à zéro ? Les articles déjà exportés restent dans Excel. La suite ira dans le même onglet, {id} : si un numéro y est déjà, les quantités sont ajoutées.')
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
  // Premier clic : choisir le dossier. Ensuite : le montrer.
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

    // Enregistrer d'abord : en cas d'echec, la liste actuelle reste intacte.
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
  // Un lecteur tape bien plus vite qu'une personne : au moins 4 caracteres, espaces de moins de 50 ms.
  // Il peut finir par Entree, Tab ou rien : le code est ajoute une seule fois dans tous les cas.
  function bindScanner() {
    if (settings.autoAddScan !== true) return;
    let count = 0, last = 0, timer = 0, addedAt = -Infinity;
    el.article.addEventListener('input', event => {
      clearTimeout(timer);
      count = event.inputType === 'insertText' && event.timeStamp - last < 50 ? count + 1 : 1;
      last = event.timeStamp;
      if (count < 4 || count !== el.article.value.length || editId !== null) return;
      timer = setTimeout(() => { addedAt = performance.now(); addOrUpdate(); }, 120);
    });
    el.article.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      clearTimeout(timer);
      // Entree arrivee apres l'ajout automatique : ne pas signaler un champ vide.
      if (!el.article.value && performance.now() - addedAt < 500) { event.preventDefault(); event.stopImmediatePropagation(); }
    });
  }
  // Camera : avec l'ajout automatique, chaque code est ajoute et la camera reste ouverte ; sinon, le champ Article est rempli.
  function scanWithCamera() {
    InventoryCamera.open(code => {
      const automatic = settings.autoAddScan === true && editId === null;
      if (el.quantity.value.trim() === '') el.quantity.value = String(settings.defaultQuantity || 1);
      el.article.value = code;
      if (!automatic) { clearErrors(); showStatus('Code scanné : vérifiez la quantité, puis ajoutez.'); setTimeout(() => el.quantity.focus()); return { more: false }; }
      const before = JSON.stringify(rows);
      addOrUpdate();
      if (JSON.stringify(rows) === before) return { more: false }; // Refuse : l'erreur est affichee dans la page.
      return { message: tr(lastStatus), more: true };
    });
  }
  let unreachable = false; // Serveur choisi dans les parametres, mais sans reponse.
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
  // Le choix apparait s'il y a plusieurs inventaires ; les archives n'y sont pas.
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
    if (!isLocked() && !writeJSON(currentStorageKey(), rows)) { el.inventorySelect.value = activeInventoryId; return; } // Ne rien perdre.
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
    if (el.exportExcel) el.exportExcel.hidden = settings.exportExcel === false;
    if (el.folder) el.folder.hidden = settings.exportExcel === false || !InventoryFiles.supported();
    if (el.exportCsv) el.exportCsv.hidden = settings.exportCsv === false;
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
    if (el.language) el.language.value = localStorage.getItem(KEYS.language) || settings.defaultLanguage || 'fr';
    el.quantity.value = String(Number.isSafeInteger(Number(settings.defaultQuantity)) && Number(settings.defaultQuantity) > 0 ? settings.defaultQuantity : 1);
  }
  function loadInventory() {
    let saved = readJSON(currentStorageKey(), null);
    if (saved === null) {
      // Migration douce des donnees historiques pour l'inventaire par defaut.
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
        // Deux lignes avec le meme identifiant seraient supprimees ensemble.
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
    bindHeader();
    bindScanner(); // Avant l'ecouteur Entree ci-dessous.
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
    el.article.addEventListener('input', () => el.articleList?.replaceChildren(...InventoryCatalog.suggest(el.article.value).map(item => new Option(item.name, item.article))));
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
      el.importFile.value = ''; // Permet de rechoisir le meme fichier.
    });
    document.addEventListener('inventory:language', () => {
      showInventories(); showBackup();
      el.add.textContent = tr(editId !== null ? 'Enregistrer modification' : '＋ Ajouter');
      showHint();
      showStatus('Langue mémorisée. La traduction complète sera ajoutée ultérieurement.');
      render();
    });
    // Chaque changement est deja enregistre. Ne pas reecrire la liste en quittant : un autre onglet a pu la completer.
    window.addEventListener('storage', event => {
      if (InventoryStore.server || settings.autoSave === false || event.key !== currentStorageKey()) return;
      const saved = readJSON(currentStorageKey(), []);
      rows = Array.isArray(saved) ? cleanRows(saved) : [];
      if (editId !== null && !rows.some(row => row.clientRowId === editId)) clearForm();
      render();
    });
  }
  // En-tete fixe : un champ atteint au clavier ou par un lien s'arrete dessous, pas derriere.
  function bindHeader() {
    const header = document.querySelector('.top-header');
    if (header && window.ResizeObserver) new ResizeObserver(() => { document.documentElement.style.scrollPaddingTop = `${header.offsetHeight + parseFloat(getComputedStyle(header).top) + 12}px`; }).observe(header);
  }
  // Connexion : demandee seulement si l'administrateur a cree des utilisateurs.
  function bindSignIn() {
    if (!el.signIn || !window.InventoryUsers) return;
    const showUser = () => {
      const user = InventoryUsers.current();
      el.userBox.hidden = !user;
      if (user) el.userName.textContent = user.login;
      // Un simple utilisateur n'a pas les parametres, meme si l'administrateur vient de les ouvrir dans cet onglet.
      if (user && user.role !== 'leader' && InventoryUsers.isAdmin()) InventoryUsers.signOutAdmin().catch(() => {});
      if (el.settingsLink) el.settingsLink.hidden = Boolean(user) && user.role !== 'leader';
      if (InventoryUsers.signInNeeded() && !el.signIn.open) { el.login.value = ''; el.loginError.textContent = ''; el.signIn.showModal(); }
    };
    el.signIn.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      await InventorySharedUsers.pull(true); // Un utilisateur cree sur un autre PC doit pouvoir se connecter.
      const refused = await InventoryUsers.signIn(el.login.value);
      if (refused) { el.loginError.textContent = tr(refused); el.login.select(); return; }
      if (InventoryStore.server) { location.reload(); return; } // Les listes ne sont envoyees qu'apres connexion.
      el.signIn.close(); showUser(); el.article.focus();
    });
    el.signIn.addEventListener('cancel', event => event.preventDefault());
    el.signIn.addEventListener('close', showUser);
    el.signOut.addEventListener('click', async () => {
      clearForm(); await InventoryUsers.signOut();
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
    // Mode PC avec un serveur choisi : ouvrir le serveur, sinon bloquer pour ne pas saisir au mauvais endroit.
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
