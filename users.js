/* Utilisateurs et administrateur : window.InventoryUsers. En mode serveur, les regles sont verifiees par le serveur.
   En mode PC, ce n'est pas une vraie protection : qui a acces au PC peut lire ou effacer le stockage du navigateur. */
(() => {
  'use strict';
  const USERS = 'inventory_users', ADMIN = 'inventory_admin';
  const SESSION = 'inventory_session', ADMIN_SESSION = 'inventory_admin_session'; // sessionStorage : fin a la fermeture de l'onglet.
  const ROUNDS = 200000;
  const { server, api } = window.InventoryStore;

  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const session = {
    get: key => { try { return sessionStorage.getItem(key); } catch { return null; } },
    set: (key, value) => { try { value === null ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, value); } catch {} }
  };

  const { capital, clean, samePerson } = window.InventorySync;
  function list() {
    const users = server ? server.users : read(USERS);
    return Array.isArray(users) ? users.filter(user => user && user.login).map(user => ({ ...user, first: capital(user.first), last: capital(user.last) })) : [];
  }
  async function save(users) {
    problem = 'Échec de sauvegarde : stockage local indisponible.';
    if (!server) return write(USERS, users);
    try { const reply = await api('PUT', 'users', { users, revision: server.usersRevision }); server.usersRevision = reply.revision; server.passwords = reply.passwords; server.users = users; return true; }
    catch (error) { problem = error.message === 'changed' ? InventoryStore.CHANGED : 'Échec de sauvegarde : le serveur a refusé ou ne répond pas.'; return false; }
  }
  // Droits donnes par l'administrateur a un chef d'equipe ; rien pour les autres.
  const RIGHTS = { users: 'Gérer les utilisateurs', inventories: 'Créer et configurer les inventaires', catalog: 'Gérer le catalogue' };
  const rightsOf = user => user?.role === 'leader' && Array.isArray(user.rights) ? Object.keys(RIGHTS).filter(right => user.rights.includes(right)) : [];
  let problem = '';
  // Reglage « Qui peut saisir » : tous les utilisateurs, ou seulement les chefs d'equipe.
  const mayEnter = user => read('inventory_settings_v1')?.entryAccess !== 'leaders' || user.role === 'leader';

  const cleanLogin = text => String(text || '').split('.').map(clean).join('.');
  const makeLogin = (first, last, users = list()) => InventorySync.makeLogin(first, last, users);

  // Liste venue d'un fichier : ne garder que les utilisateurs valides, sans doublon.
  function cleanList(items) {
    const found = new Map();
    for (const item of Array.isArray(items) ? items : []) {
      if (!item || typeof item !== 'object') continue;
      const login = String(item.login || ''), first = capital(String(item.first || '').trim()).slice(0, 60), last = capital(String(item.last || '').trim()).slice(0, 60);
      if (first && last && login.length <= 130 && login === login.toLowerCase() && /^[\p{L}\p{N}-]+\.[\p{L}\p{N}-]+$/u.test(login) && !found.has(login))
        found.set(login, { first, last, login, role: item.role === 'leader' ? 'leader' : 'user', active: item.active === true, ...(rightsOf(item).length ? { rights: rightsOf(item) } : {}) });
    }
    return [...found.values()];
  }
  // Ajoute a base les personnes absentes. Meme login pour une autre personne : elle recoit un autre login, signale dans renamed.
  function merge(base, added) {
    const users = [...base], renamed = [], same = samePerson;
    for (const user of added) {
      const taken = users.find(item => item.login === user.login);
      if (!taken) users.push(user);
      else if (!same(taken, user) && !users.some(item => same(item, user))) {
        const login = makeLogin(user.first, user.last, users);
        users.push({ ...user, login }); renamed.push(`${user.first} ${user.last} : ${login}`);
      }
    }
    return { users, renamed };
  }
  function current() {
    if (server) return server.me;
    const login = session.get(SESSION);
    return list().find(user => user.active && user.login === login && mayEnter(user)) || null;
  }
  // Reponse : '' si connecte, sinon le message a afficher.
  const REFUSED = { unknown: 'Nom de connexion inconnu.', leaders: 'La saisie est réservée aux chefs d’équipe.', wait: 'Trop d’essais. Attendez 5 minutes.',
    weak: 'Le mot de passe doit avoir au moins 8 caractères.', 'same-password': 'Choisissez un mot de passe différent du code provisoire.' };
  // En mode serveur, deux reponses demandent une suite : NEW (choisir son mot de passe) et ELSEWHERE (deja connecte ailleurs).
  const NEW = 'new-password', ELSEWHERE = 'elsewhere';
  async function signIn(text, password = '', more = {}) {
    const login = cleanLogin(text.trim());
    if (server) {
      try { await api('POST', 'sign-in', { login, password, ...more }); return ''; }
      catch (error) { return [NEW, ELSEWHERE].includes(error.message) ? error.message : error.message === 'unknown' ? 'Nom de connexion ou mot de passe incorrect. Première connexion : demandez un code provisoire à l’administrateur.' : REFUSED[error.message] || 'Le serveur ne répond pas.'; }
    }
    const user = list().find(item => item.active && item.login === login);
    if (!user) return REFUSED.unknown;
    if (!mayEnter(user)) return REFUSED.leaders;
    session.set(SESSION, user.login);
    session.set(ADMIN_SESSION, null); // L'acces administrateur ne passe pas a la personne suivante.
    return '';
  }

  const toHex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  async function hash(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ROUNDS }, key, 256));
  }
  async function setAdminPassword(password) {
    if (server) { try { await api('PUT', 'admin/password', { password }); return true; } catch { return false; } }
    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    if (!write(ADMIN, { salt, hash: await hash(password, salt) })) return false;
    session.set(ADMIN_SESSION, '1');
    return true;
  }
  async function signInAdmin(password, force = false) {
    if (server) {
      try { await api('POST', 'admin/sign-in', { password, force }); return ''; }
      catch (error) { return error.message === ELSEWHERE ? ELSEWHERE : error.message === 'password' ? 'Mot de passe incorrect.' : REFUSED[error.message] || 'Le serveur ne répond pas.'; }
    }
    const admin = read(ADMIN);
    if (!admin || await hash(password, admin.salt) !== admin.hash) return 'Mot de passe incorrect.';
    session.set(ADMIN_SESSION, '1');
    return '';
  }

  // Code provisoire cree par le serveur, montre une seule fois. null si le serveur a refuse.
  async function giveCode(login) {
    try { const reply = await api('POST', 'users/password', { login }); server.passwords = reply.passwords; return reply.code; } catch { return null; }
  }
  const askElsewhere = () => InventoryPopup.ask(InventoryI18n.t('Vous êtes déjà connecté ailleurs. Si vous continuez ici, l’autre session sera fermée.'), { yes: InventoryI18n.t('Continuer ici'), focus: 'no' });

  window.InventoryUsers = {
    NEW, ELSEWHERE, askElsewhere, giveCode, passwordOf: login => server ? server.passwords[login] || 'none' : null,
    RIGHTS, rightsOf, problem: () => problem,
    can: right => window.InventoryUsers.isAdmin() || rightsOf(current()).includes(right),
    list, save, clean: cleanList, merge, capital, makeLogin, cleanLogin, current, signIn, setAdminPassword, signInAdmin,
    signOut: async () => { if (server) await api('POST', 'sign-out', {}); else { session.set(SESSION, null); session.set(ADMIN_SESSION, null); } },
    signInNeeded: () => server ? !server.me : list().some(user => user.active) && !current(),
    canProtect: () => Boolean(server || (window.crypto && crypto.subtle)),
    hasAdmin: () => Boolean(server || read(ADMIN)),
    mayRead: () => current()?.role === 'leader', // Un chef d'equipe voit les parametres ; il change seulement ce que ses droits permettent.
    isAdmin: () => server ? server.admin : session.get(ADMIN_SESSION) === '1',
    signOutAdmin: async () => { if (server) { await api('POST', 'admin/sign-out', {}); server.admin = false; } else session.set(ADMIN_SESSION, null); }
  };
})();
