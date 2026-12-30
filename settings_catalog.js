/* Settings page: list of known items (rules in catalog.js). */
(() => {
  'use strict';
  const catalog = window.InventoryCatalog;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  const SHOWN = 100;
  let last = ['', 0, 0];
  function say(message, count = 0, conflicts = 0) {
    last = [message, count, conflicts];
    $('catalogMessage').textContent = tr(message).replace('{n}', count) + (conflicts ? ' ' + tr('{n} code(s)-barres déjà utilisé(s) ont été ignorés.').replace('{n}', conflicts) : '');
  }
  async function store(change, ...message) {
    try { await catalog.save({ ...catalog.data(), ...change }); say(...message); InventoryBackup.schedule(); return true; }
    catch (error) { say(error.message === 'changed' ? InventoryStore.CHANGED : 'Échec de sauvegarde : la liste n’a pas été modifiée.'); return false; }
    finally { render(); }
  }
  function add(list, message) {
    const known = new Set(catalog.data().items.map(item => item.article));
    const { items, conflicts } = catalog.merge(catalog.data().items, list);
    return store({ items }, message, items.length - known.size, conflicts);
  }
  function button(label, action) {
    const node = document.createElement('button');
    node.type = 'button'; node.className = 'outline-btn'; node.textContent = tr(label);
    node.addEventListener('click', action);
    return node;
  }
  function render() {
    $('itemForm').hidden = $('catalogFormat').hidden = catalog.managed(); $('catalogManaged').hidden = !catalog.managed();
    const { mode, items } = catalog.data(), wanted = $('catalogSearch').value.trim().toUpperCase();
    $('catalogMode').value = mode;
    const found = items.filter(item => !wanted || [item.article, item.name.toUpperCase(), item.barcode].some(text => text.includes(wanted)));
    $('catalogCount').textContent = tr('{n} article(s)').replace('{n}', found.length) + (found.length > SHOWN ? ' ' + tr('(les 100 premiers sont affichés)') : '');
    $('catalogList').hidden = !items.length;
    $('catalogBody').replaceChildren(...found.slice(0, SHOWN).map(item => {
      const row = document.createElement('tr');
      for (const text of [item.article, item.name, item.barcode]) { const cell = document.createElement('td'); cell.textContent = text; row.append(cell); }
      if (item.inactive) { const badge = document.createElement('em'); badge.className = 'badge-inactive'; badge.textContent = tr('Inactif'); row.firstChild.append(' ', badge); }
      const actions = document.createElement('td');
      if (!catalog.managed()) actions.append(
        button('Modifier', () => { $('itemArticle').value = item.article; $('itemName').value = item.name; $('itemBarcode').value = item.barcode; $('itemName').focus(); }),
        button('Supprimer', async () => { if (await InventoryPopup.ask(`${tr('Supprimer')} ${item.article} ?`)) store({ items: catalog.data().items.filter(other => other.article !== item.article) }, 'Article retiré de la liste.'); }));
      row.append(actions);
      return row;
    }));
  }

  $('catalogMode').addEventListener('change', () => store({ mode: $('catalogMode').value }, 'Réglage enregistré.'));
  $('catalogSearch').addEventListener('input', render);
  $('itemForm').addEventListener('submit', async event => {
    event.preventDefault();
    const item = catalog.entry($('itemArticle').value, $('itemName').value, $('itemBarcode').value);
    if (!item.article) { say('Saisissez un numéro d’article.'); return; }
    const others = catalog.data().items.filter(other => other.article !== item.article);
    if (item.barcode && others.some(other => other.barcode === item.barcode)) { say('Ce code-barres est déjà utilisé par un autre article.'); return; }
    if (await store({ items: catalog.merge(others, [item]).items }, 'Article enregistré.')) { event.target.reset(); $('itemArticle').focus(); }
  });
  $('fromInventories').addEventListener('click', () => {
    const found = new Set();
    for (const key of InventoryStore.keys()) {
      if (!key.startsWith('inventory_data:')) continue;
      try { for (const row of JSON.parse(InventoryStore.getItem(key))) if (typeof row.article === 'string') found.add(row.article); } catch {}
    }
    add([...found].map(article => catalog.entry(article)).filter(item => item.article), '{n} article(s) ajouté(s) depuis les inventaires.');
  });
  $('catalogImport').addEventListener('click', () => $('catalogFile').click());
  $('catalogFile').addEventListener('change', async () => {
    const file = $('catalogFile').files[0];
    if (!file) return;
    const bytes = await file.arrayBuffer();
    $('catalogFile').value = '';
    const items = catalog.parseCSV(InventoryCatalogCsv.decode(bytes));
    if (items.length) add(items, 'Import terminé : {n} nouvel(s) article(s).');
    else say('Aucun article trouvé. Choisissez un fichier CSV : Article ; Désignation ; Code-barres.');
  });
  document.addEventListener('inventory:language', () => { render(); say(...last); });
  render();
})();
