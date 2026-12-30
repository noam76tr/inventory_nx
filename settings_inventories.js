/* Settings page: create inventories, choose the current one, change their name and status. */
(() => {
  'use strict';
  const list = window.InventoryList;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  let lastMessage = '';
  function say(message) { lastMessage = message; $('inventoriesMessage').textContent = tr(message); }
  const files = window.InventoryFiles;
  async function showFolder() {
    const folder = await files.current();
    $('folderPart').hidden = !files.supported();
    $('folderAbsent').hidden = files.supported();
    $('folderName').textContent = folder ? folder.name : tr('Téléchargements (aucun dossier choisi)');
    $('viewFolder').hidden = !folder;
    $('chooseFolder').textContent = tr(folder ? 'Changer de dossier' : 'Choisir le dossier');
  }

  const countOf = id => { try { return JSON.parse(InventoryStore.getItem(`inventory_data:${id}`) || '[]').length; } catch { return 0; } };
  async function change(next, message) {
    try { await list.save(next); say(message); InventoryBackup.schedule(); return true; }
    catch (error) {
      say(error.message === 'changed' ? InventoryStore.CHANGED : error.message === 'not-empty' ? 'Refusé : cet inventaire contient des articles.' : 'Échec de sauvegarde : la liste n’a pas été modifiée.');
      return false;
    } finally { render(); }
  }
  const update = (id, values, message) => {
    const { current, items } = list.data();
    return change({ current, items: items.map(item => item.id === id ? { ...item, ...values } : item) }, message);
  };
  // One language per yearly file. If other inventories of that year hold items, the person confirms the change of the whole file.
  async function mayChange(id, year, language) {
    if (files.languageOf(year) === language || !list.data().items.some(item => item.id !== id && files.yearOfItem(item.id) === year && countOf(item.id))) return true;
    return InventoryPopup.ask(tr(language === 'fr' ? 'Le fichier Excel de {year} contient d’autres inventaires. Tous ses onglets passeront en français. Continuer ?' : 'Le fichier Excel de {year} contient d’autres inventaires. Tous ses onglets passeront en anglais. Continuer ?').replace('{year}', year));
  }
  const newYear = () => files.yearOf({ id: $('newId').value.trim(), rows: [] });
  let picked = false; // Language chosen by hand for the new inventory; otherwise that of the file of the year.
  function showLanguage() { if (!picked) $('newLanguage').value = files.languageOf(newYear()); }
  function button(label, action) {
    const node = document.createElement('button');
    node.type = 'button'; node.className = 'outline-btn'; node.textContent = tr(label);
    node.addEventListener('click', action);
    return node;
  }
  function cell(row, ...content) { const td = document.createElement('td'); td.append(...content); row.append(td); return td; }
  function render() {
    const { current, items } = list.data();
    const order = [...items].sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
    $('inventoriesBody').replaceChildren(...order.map(item => {
      const row = document.createElement('tr');
      const id = document.createElement('strong');
      id.textContent = item.id;
      cell(row, id, ...(item.name ? [document.createElement('br'), item.name] : []));
      const status = document.createElement('select');
      status.setAttribute('aria-label', `${tr('Statut')} ${item.id}`);
      for (const [value, label] of Object.entries(list.STATES)) status.add(new Option(tr(label), value, false, value === item.status));
      status.addEventListener('change', () => update(item.id, { status: status.value }, 'Statut changé.'));
      cell(row, status);
      const year = files.yearOfItem(item.id), language = document.createElement('select');
      language.setAttribute('aria-label', `${tr('Langue du fichier Excel')} ${item.id}`);
      for (const [value, label] of [['en', 'English'], ['fr', 'Français']]) language.add(new Option(label, value, false, value === files.languageOf(year)));
      language.addEventListener('change', async () => {
        if (!await mayChange(item.id, year, language.value)) { render(); return; }
        const now = list.data();
        if (!await change({ current: now.current, items: files.withLanguage(now.items, year, language.value) }, 'Langue du fichier changée.')) return;
        const saved = await files.current() && await files.save(year);
        if (saved) say(`${tr('Langue du fichier changée.')} ${saved.text}`);
      });
      cell(row, language);
      const actions = cell(row);
      if (item.id === current) { const badge = document.createElement('em'); badge.className = 'badge-current'; badge.textContent = tr('En cours'); actions.append(badge); }
      else actions.append(button('Mettre en cours', () => change({ current: item.id, items }, 'Inventaire en cours changé.')));
      actions.append(button('Renommer', async () => {
        const name = await InventoryPopup.input(tr('Nom de l\'inventaire'), item.name);
        if (name !== null) update(item.id, { name: name.trim().slice(0, 120) }, 'Nom changé.');
      }));
      // An inventory that holds items is never deleted. When not signed in to the server, the number is unknown: the server checks.
      if (InventoryUsers.isAdmin() && item.id !== current && !countOf(item.id)) actions.append(button('Supprimer', async () => {
        if (await InventoryPopup.ask(`${tr('Supprimer')} ${item.id} ?`)) change({ current, items: items.filter(other => other.id !== item.id) }, 'Inventaire supprimé.');
      }));
      return row;
    }));
    showLanguage();
  }

  $('newInventory').addEventListener('submit', async event => {
    event.preventDefault();
    const { items } = list.data(), id = $('newId').value.trim();
    if (!id) { say('L’identifiant de l’inventaire est obligatoire.'); return; }
    if (items.some(item => item.id.toLowerCase() === id.toLowerCase())) { say('Cet identifiant existe déjà.'); return; }
    const language = $('newLanguage').value, year = newYear();
    if (!await mayChange(id, year, language)) return;
    const others = files.withLanguage(list.data().items, year, language), added = { id, name: $('newName').value.trim(), status: 'open', ...(language === 'fr' ? { lang: 'fr' } : {}) };
    if (await change({ current: id, items: [...others, added] }, 'Inventaire créé. Il est maintenant en cours.')) {
      list.choose(id);
      $('newName').value = ''; $('newId').value = list.nextId(); picked = false; showLanguage();
      if (await files.current()) say(`${tr('Inventaire créé. Il est maintenant en cours.')} ${(await files.save(files.yearOf({ id, rows: [] }), undefined, true)).text}`);
    }
  });
  $('newLanguage').addEventListener('change', () => { picked = true; });
  $('newId').addEventListener('input', showLanguage);
  const FAILED = 'Impossible d’ouvrir ce dossier. Choisissez-en un autre.';
  $('chooseFolder').addEventListener('click', async () => { 
    try {
      if (await files.choose()) {
        say('Dossier choisi.'); InventoryBackup.allow();
        const config = await InventoryConfigFile.offer(); // First the configuration, then the lists.
        if (await InventoryBackup.offer(message => InventoryPopup.ask(message)) || config) { location.reload(); return; }
        InventoryBackup.schedule();
        if (InventoryBackup.shared()) {
          InventorySharedUsers.forget(); // Possibly another folder: combine the users again.
          const renamed = await InventorySharedUsers.join();
          say([tr('Dossier choisi.'), InventoryBackup.describe(await InventoryBackup.team()), renamed?.length ? tr('Nouveau nom de connexion, car l’ancien était déjà pris : {list}.').replace('{list}', () => renamed.join(', ')) : ''].filter(Boolean).join(' '));
        }
      }
    } catch { say(FAILED); }
    showFolder();
  });
  $('viewFolder').addEventListener('click', async () => { say('Dossier ouvert : clic droit sur un fichier, puis Ouvrir.'); try { await files.view(); } catch { say(FAILED); } });
  document.addEventListener('inventory:language', () => { render(); say(lastMessage); showFolder(); });

  document.addEventListener('inventory:admin', render);
  // Keep the rebuilt list before the old setting is replaced.
  if (!InventoryStore.server) list.save(list.data()).catch(() => {});
  $('newId').value = list.nextId();
  render(); showFolder();
})();
