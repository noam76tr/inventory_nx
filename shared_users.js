/* List of users in the shared folder (PC mode): window.InventorySharedUsers.
   The file in the folder is the reference. The administrator, or a team leader with that right, writes it; the other PCs read it. Never a password in it. */
(() => {
  'use strict';
  const FILE = 'utilisateurs_inventaire.json', SYNC = 'inventory_users_sync';
  const users = window.InventoryUsers;
  const synced = () => localStorage.getItem(SYNC);
  const folderOf = async () => InventoryBackup.shared() ? InventoryFiles.current() : null;
  async function read(folder) {
    let text;
    try { text = await (await (await folder.getFileHandle(FILE)).getFile()).text(); }
    catch (error) { if (error.name === 'NotFoundError') return null; throw error; }
    const data = JSON.parse(text);
    if (data?.type !== 'inventory-users' || !Array.isArray(data.users)) throw new Error(FILE);
    return { version: String(data.version), users: users.clean(data.users) };
  }
  async function write(folder, list) {
    const version = `${new Date().toISOString()}-${crypto.getRandomValues(new Uint32Array(1))[0]}`;
    await InventoryFiles.write(folder, FILE, JSON.stringify({ type: 'inventory-users', version, users: list }));
    return version;
  }
  async function keep(list, version) {
    const changed = JSON.stringify(list) !== JSON.stringify(users.list());
    if (changed) await users.save(list);
    if (version) localStorage.setItem(SYNC, version);
    if (changed) document.dispatchEvent(new CustomEvent('inventory:users'));
    return changed;
  }
  // Receive the list. ask: may request permission for the folder (only after a click).
  async function pull(ask = false) {
    try {
      const folder = await folderOf();
      if (!folder || !(ask ? await InventoryFiles.allowed(folder) : await folder.queryPermission({ mode: 'readwrite' }) === 'granted')) return false;
      const data = await read(folder);
      if (!data || data.version === synced()) return false;
      // First time: also keep the users already created on this PC, until the administrator sends them.
      return synced() ? await keep(data.users, data.version) : await keep(users.merge(data.users, users.list()).users);
    } catch (error) { console.warn('Utilisateurs partages :', error); return false; }
  }
  // Administrator, after choosing the folder: combine both lists and send them. Returns the changed logins, or null if nothing is shared.
  async function join() {
    const folder = await folderOf();
    if (!folder) return null;
    if (!await InventoryFiles.allowed(folder)) throw new Error('refused');
    const data = await read(folder);
    if (data && synced()) { await keep(data.users, data.version); return []; }
    const { users: list, renamed } = users.merge(data ? data.users : [], users.list());
    const same = data && JSON.stringify(list) === JSON.stringify(data.users);
    await keep(list, same ? data.version : await write(folder, list));
    return renamed;
  }
  // Change made by the administrator. Returns '' or the error message; nothing changes on error.
  async function save(list) {
    try {
      const folder = await folderOf();
      if (!folder) return await users.save(list) ? '' : users.problem();
      if (!await InventoryFiles.allowed(folder)) throw new Error('refused');
      const data = await read(folder);
      if (data ? data.version !== synced() : synced()) {
        if (!data) localStorage.removeItem(SYNC); // File deleted from the folder: it will be created again.
        await join();
        return 'La liste des utilisateurs avait changé dans le dossier partagé. Elle est maintenant à jour : recommencez.';
      }
      localStorage.setItem(SYNC, await write(folder, list));
      return await users.save(list) ? '' : users.problem();
    } catch (error) {
      console.warn('Utilisateurs partages :', error);
      return 'Non enregistré : le dossier partagé n’est pas accessible.';
    }
  }
  window.InventorySharedUsers = { pull, join, save, forget: () => localStorage.removeItem(SYNC) };
})();
