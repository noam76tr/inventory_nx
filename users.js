/* Utilisateurs et administrateur, dans ce navigateur seulement : window.InventoryUsers.
   Ce n'est pas une vraie protection : qui a acces au PC peut lire ou effacer le stockage du navigateur. */
(() => {
  'use strict';
  const USERS = 'inventory_users', ADMIN = 'inventory_admin';
  const SESSION = 'inventory_session', ADMIN_SESSION = 'inventory_admin_session'; // sessionStorage : fin a la fermeture de l'onglet.
  const ROUNDS = 200000;

  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const session = {
    get: key => { try { return sessionStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { value === null ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, value); } catch {} }
  };

  function list() { const users = read(USERS); return Array.isArray(users) ? users.filter(user => user && user.login) : []; }
  const save = users => write(USERS, users);

  // « Yarden Bitton » -> yarden.b ; accents, espaces et apostrophes retires.
  const clean = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}-]/gu, '');
  const cleanLogin = text => String(text || '').split('.').map(clean).join('.');
  // Si le login est pris, ajouter une lettre du nom (yarden.be), puis un numero.
  function makeLogin(first, last, users = list()) {
    const [start, end] = [clean(first), [...clean(last)]];
    if (!start || !end.length) return '';
    const used = new Set(users.map(user => user.login));
    for (let length = 1; length <= end.length; length++) {
      const login = `${start}.${end.slice(0, length).join('')}`;
      if (!used.has(login)) return login;
    }
    let number = 2;
    while (used.has(`${start}.${end.join('')}${number}`)) number++;
    return `${start}.${end.join('')}${number}`;
  }

  function current() {
    const login = session.get(SESSION);
    return list().find(user => user.active && user.login === login) || null;
  }
  function signIn(login) {
    const user = list().find(item => item.active && item.login === cleanLogin(login.trim()));
    if (user) session.set(SESSION, user.login);
    return user || null;
  }

  const toHex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  async function hash(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ROUNDS }, key, 256));
  }
  async function setAdminPassword(password) {
    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    if (!write(ADMIN, { salt, hash: await hash(password, salt) })) return false;
    session.set(ADMIN_SESSION, '1');
    return true;
  }
  async function signInAdmin(password) {
    const admin = read(ADMIN);
    if (!admin || await hash(password, admin.salt) !== admin.hash) return false;
    session.set(ADMIN_SESSION, '1');
    return true;
  }

  window.InventoryUsers = {
    list, save, makeLogin, cleanLogin, current, signIn, setAdminPassword, signInAdmin,
    signOut: () => session.set(SESSION, null),
    signInNeeded: () => list().some(user => user.active) && !current(),
    canProtect: () => Boolean(window.crypto && crypto.subtle),
    hasAdmin: () => Boolean(read(ADMIN)),
    isAdmin: () => session.get(ADMIN_SESSION) === '1',
    signOutAdmin: () => session.set(ADMIN_SESSION, null)
  };
})();
