/* Page des parametres : creer les inventaires, choisir celui en cours, changer leur nom et leur statut. */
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
      const actions = cell(row);
      if (item.id === current) { const badge = document.createElement('em'); badge.className = 'badge-current'; badge.textContent = tr('En cours'); actions.append(badge); }
      else actions.append(button('Mettre en cours', () => change({ current: item.id, items }, 'Inventaire en cours changé.')));
      actions.append(button('Renommer', async () => {
        const name = await InventoryPopup.input(tr('Nom de l\'inventaire'), item.name);
        if (name !== null) update(item.id, { name: name.trim().slice(0, 120) }, 'Nom changé.');
      }));
      // Jamais de suppression d'un inventaire qui contient des articles. Sans connexion au serveur, le nombre est inconnu : le serveur verifie.
      if (InventoryUsers.isAdmin() && item.id !== current && !countOf(item.id)) actions.append(button('Supprimer', async () => {
        if (await InventoryPopup.ask(`${tr('Supprimer')} ${item.id} ?`)) change({ current, items: items.filter(other => other.id !== item.id) }, 'Inventaire supprimé.');
      }));
      return row;
    }));
  }

  $('newInventory').addEventListener('submit', async event => {
    event.preventDefault();
    const { items } = list.data(), id = $('newId').value.trim();
    if (!id) { say('L’identifiant de l’inventaire est obligatoire.'); return; }
    if (items.some(item => item.id.toLowerCase() === id.toLowerCase())) { say('Cet identifiant existe déjà.'); return; }
    if (await change({ current: id, items: [...items, { id, name: $('newName').value.trim(), status: 'open' }] }, 'Inventaire créé. Il est maintenant en cours.')) {
      list.choose(id);
      $('newName').value = ''; $('newId').value = list.nextId();
      if (await files.current()) say(`${tr('Inventaire créé. Il est maintenant en cours.')} ${(await files.save(files.yearOf({ id, rows: [] }), undefined, true)).text}`);
    }
  });
  const FAILED = 'Impossible d’ouvrir ce dossier. Choisissez-en un autre.';
  $('chooseFolder').addEventListener('click', async () => { 
    try {
      if (await files.choose()) {
        say('Dossier choisi.'); InventoryBackup.allow();
        const config = await InventoryConfigFile.offer(); // D'abord la configuration, puis les listes.
        if (await InventoryBackup.offer(message => InventoryPopup.ask(message)) || config) { location.reload(); return; }
        InventoryBackup.schedule();
        if (InventoryBackup.shared()) {
          InventorySharedUsers.forget(); // Autre dossier possible : reunir de nouveau les utilisateurs.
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
  // Garder la liste reconstruite avant que l'ancien reglage soit remplace.
  if (!InventoryStore.server) list.save(list.data()).catch(() => {});
  $('newId').value = list.nextId();
  render(); showFolder();
})();
