/* Page des parametres : exporter la configuration d'un PC et l'importer sur un autre PC ou sur le serveur.
   Contenu : reglages, utilisateurs, catalogue, inventaire en cours. Jamais les articles comptes ni le mot de passe. */
(() => {
  'use strict';
  const KEY = 'inventory_settings_v1', FLASH = 'inventory_flash';
  const users = window.InventoryUsers, catalog = window.InventoryCatalog, list = window.InventoryList;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  let lastMessage = '';
  function say(message) { lastMessage = message; $('transferMessage').textContent = tr(message); }
  const parse = text => { try { return JSON.parse(text); } catch { return null; } };

  $('exportConfig').addEventListener('click', () => {
    const { current, items } = list.data(), id = list.tabOf(current);
    const content = { type: 'inventory-config', saved: new Date().toISOString(), settings: parse(InventoryStore.getItem(KEY)) || {}, users: users.list(), catalog: catalog.data(), inventory: { id, name: items.find(item => item.id === current)?.name || '' } };
    InventoryFiles.download(JSON.stringify(content, null, 2), 'application/json;charset=utf-8', 'configuration_inventaire.json');
    say('Configuration exportée dans Téléchargements : configuration_inventaire.json.');
  });

  async function bring(data) {
    const settings = InventorySettings.clean(data.settings);
    if (InventoryStore.server) settings.useServer = settings.sharedFolder = false;
    const problem = InventorySettings.validate(settings);
    if (problem) return problem;
    const items = (Array.isArray(data.catalog?.items) ? data.catalog.items : []).filter(item => item && typeof item === 'object').map(item => catalog.entry(item.article, item.name, item.barcode)).filter(item => item.article);
    const text = tr('Importer cette configuration ? Les réglages de ce PC seront remplacés. {users} utilisateur(s) et {items} article(s) du catalogue seront ajoutés ou mis à jour. Les articles déjà comptés ne changent pas.')
      .replace('{users}', users.clean(data.users).length).replace('{items}', items.length);
    if (!confirm(text)) return 'Import annulé.';
    await InventoryStore.saveSettings(settings);
    if (!await users.save(users.merge(users.clean(data.users), users.list()).users)) throw new Error('users');
    InventorySharedUsers.forget(); // Les reunir de nouveau avec le dossier partage.
    if (items.length) await catalog.save({ mode: catalog.MODES.includes(data.catalog.mode) ? data.catalog.mode : 'warn', items: catalog.merge(catalog.data().items, items).items });
    const id = String(data.inventory?.id || '').trim().slice(0, 80);
    if (id) {
      const now = list.data(), empty = item => JSON.parse(InventoryStore.getItem(`inventory_data:${item.id}`) || '[]').length === 0;
      const known = now.items.filter(item => item.id === id || item.id !== CONFIG.INVENTORY_ID || !empty(item)); // Retirer l'inventaire vide de depart.
      if (!known.some(item => item.id === id)) known.push({ id, name: String(data.inventory.name || '').slice(0, 120), status: 'open' });
      await list.save({ current: id, items: known });
      list.choose(id);
    }
    try { sessionStorage.setItem(FLASH, settings.sharedFolder ? 'Configuration importée. Choisissez maintenant le dossier partagé dans la section Inventaires.' : 'Configuration importée.'); } catch {}
    location.reload();
    return '';
  }
  $('importConfig').addEventListener('click', () => $('configFile').click());
  $('configFile').addEventListener('change', async () => {
    const file = $('configFile').files[0];
    if (!file) return;
    const data = parse(await file.text());
    $('configFile').value = '';
    if (data?.type !== 'inventory-config') { say('Ce fichier n’est pas une configuration exportée par l’application.'); return; }
    try { say(await bring(data)); } catch (error) { console.warn('Configuration :', error); say('La configuration n’a pas pu être importée entièrement. Recommencez.'); }
  });
  document.addEventListener('inventory:language', () => say(lastMessage));
  try { say(sessionStorage.getItem(FLASH) || ''); sessionStorage.removeItem(FLASH); } catch {}
  if (lastMessage) $('transfer').scrollIntoView();
})();
