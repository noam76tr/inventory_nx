/* Settings page: administrator access and user management (rules in users.js). */
(() => {
  'use strict';
  const users = window.InventoryUsers;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  const MIN = 8;
  const FIRST = 'Première ouverture : choisissez le mot de passe administrateur. Il sera demandé pour ouvrir les paramètres.';
  let lastMessage = '';

  function say(message) { lastMessage = message; $('usersMessage').textContent = tr(message); }
  // Error message if the two chosen passwords are not suitable, otherwise ''.
  function weak(first, second) {
    if (!users.canProtect()) return 'Ce navigateur ne permet pas de protéger un mot de passe à cette adresse.';
    if (first.length < MIN) return 'Le mot de passe doit avoir au moins 8 caractères.';
    return first === second ? '' : 'Les deux mots de passe sont différents.';
  }
  // The settings are for the administrator, who chooses a password the first time they are opened.
  let unlocking = false;
  // Team leader: everything is visible, but only the sections of their rights can be changed. A <fieldset disabled> also blocks buttons added later.
  const ONLY = 'Lecture seule : seul l\'administrateur peut changer les paramètres.';
  function readOnly(on) {
    $('readOnly').hidden = !on;
    const rights = on ? users.rightsOf(users.current()) : [];
    $('readOnlyText').textContent = rights.length ? `${tr('Vos droits :')} ${rights.map(right => tr(users.RIGHTS[right])).join(', ')}. ${tr('Le reste est réservé à l’administrateur.')}` : tr(ONLY);
    document.querySelector('.form-footer').hidden = on;
    for (const card of document.querySelectorAll('.settings-card')) {
      if (on && !card.querySelector(':scope > fieldset.whole')) {
        const field = document.createElement('fieldset');
        field.className = 'read-only whole'; field.append(...card.childNodes); card.append(field);
      }
      card.querySelector(':scope > fieldset.whole')?.toggleAttribute('disabled', on && !rights.includes({ catalog: 'catalog', inventories: 'inventories', users: 'users' }[card.id]));
    }
    // In these sections, what stays with the administrator.
    $('folderPart').disabled = $('userRole').disabled = document.querySelector('[name=entryAccess]').disabled = on;
    $('changePassword').hidden = $('adminSignOut').hidden = on;
    if (on) $('userRole').value = 'user';
  }
  $('unlock').addEventListener('click', () => { unlocking = true; lock(); });
  function lock() {
    const dialog = $('adminDialog');
    if (users.hasAdmin() && users.isAdmin()) return;
    if (users.hasAdmin() && users.mayRead() && !unlocking) { readOnly(true); return; }
    if (!users.hasAdmin()) {
      $('adminRepeat').hidden = false;
      $('adminPassword').autocomplete = 'new-password';
      $('adminHelp').textContent = tr(FIRST);
    }
    dialog.addEventListener('close', () => { if (!users.isAdmin()) dialog.showModal(); });
    dialog.addEventListener('cancel', event => event.preventDefault());
    dialog.showModal();
  }

  // Rights of a team leader: one box per right, saved as soon as it is ticked.
  function rightsCell(user) {
    const cell = document.createElement('td');
    if (user.role !== 'leader') { cell.textContent = '—'; return cell; }
    for (const [right, label] of Object.entries(users.RIGHTS)) {
      const line = document.createElement('label'), box = document.createElement('input');
      line.className = 'right'; box.type = 'checkbox'; box.checked = users.rightsOf(user).includes(right); box.disabled = !users.isAdmin();
      box.addEventListener('change', () => change(user.login, item => {
        const rights = Object.keys(users.RIGHTS).filter(name => name === right ? box.checked : users.rightsOf(item).includes(name));
        return { ...item, rights: rights.length ? rights : undefined };
      }, 'Droits modifiés.'));
      line.append(box, tr(label)); cell.append(line);
    }
    return cell;
  }
  function button(label, className, action) {
    const node = document.createElement('button');
    node.type = 'button'; node.className = className; node.textContent = tr(label);
    node.addEventListener('click', action);
    return node;
  }
  async function change(login, update, message) {
    const next = users.list().map(user => user.login === login ? update({ ...user }) : user).filter(Boolean);
    say(await InventorySharedUsers.save(next) || message);
    InventoryBackup.schedule();
    render();
  }
  async function rename(user) {
    const answer = await InventoryPopup.input(tr('Nouveau nom de connexion :'), user.login);
    if (answer === null) return;
    const login = users.cleanLogin(answer.trim());
    if (!/^[^.]+\.[^.]+$/.test(login)) { say('Le nom de connexion doit avoir la forme prenom.nom.'); return; }
    if (login !== user.login && users.list().some(item => item.login === login)) { say('Ce nom de connexion existe déjà.'); return; }
    change(user.login, item => ({ ...item, login }), 'Utilisateur modifié.');
  }
  // Server mode: temporary code, to be changed at first sign-in. The chosen password is never visible.
  const PASSWORDS = { none: 'Pas encore de mot de passe', temporary: 'Code provisoire donné', chosen: 'Mot de passe choisi' };
  async function giveCode(login) {
    const code = await users.giveCode(login);
    render();
    if (!code) { say('Le code provisoire n’a pas pu être créé. Réessayez avec le bouton de la liste.'); return; }
    await InventoryPopup.tell(tr('Code provisoire de {login} :\n{code}\nNotez-le maintenant : il ne sera plus affiché. Cette personne choisira son mot de passe à la première connexion.').replace('{login}', () => login).replace('{code}', () => code), tr('C’est noté'));
  }
  function render() {
    const body = $('usersBody');
    body.replaceChildren(...users.list().map(user => {
      const row = document.createElement('tr');
      row.className = user.active ? '' : 'is-off';
      for (const text of [`${user.first} ${user.last}`, user.login, tr(user.role === 'leader' ? 'Chef d’équipe' : 'Utilisateur'), tr(user.active ? 'Actif' : 'Désactivé')]) {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.append(cell);
      }
      const state = users.passwordOf(user.login);
      if (state) { const note = document.createElement('small'); note.className = 'password-state'; note.textContent = tr(PASSWORDS[state]); row.lastChild.append(note); }
      const actions = document.createElement('td');
      row.append(rightsCell(user), actions);
      if (!users.isAdmin() && user.role === 'leader') return row; // A team leader does not change another leader.
      actions.append(
        button('Modifier', 'outline-btn', () => rename(user)),
        ...(users.isAdmin() ? [button('Changer le rôle', 'outline-btn', () => change(user.login, item => ({ ...item, role: item.role === 'leader' ? 'user' : 'leader', rights: undefined }), 'Utilisateur modifié.'))] : []),
        ...(state ? [button(state === 'none' ? 'Donner un code provisoire' : 'Réinitialiser le mot de passe', 'outline-btn', async () => {
          if (state === 'none' || await InventoryPopup.ask(tr('Réinitialiser le mot de passe de {login} ? L’ancien ne marchera plus et sa session sera fermée.').replace('{login}', () => user.login), { yes: tr('Réinitialiser') })) giveCode(user.login);
        })] : []),
        button(user.active ? 'Désactiver' : 'Réactiver', 'outline-btn', () => change(user.login, item => ({ ...item, active: !item.active }), 'Utilisateur modifié.')),
        button('Supprimer', 'outline-btn', async () => {
          if (await InventoryPopup.ask(`${tr('Supprimer')} ${user.login} ?`)) change(user.login, () => null, 'Utilisateur supprimé.');
        }));
      return row;
    }));
    $('usersTable').hidden = !users.list().length;
    preview();
  }
  function preview() { $('userLogin').textContent = users.makeLogin($('userFirst').value, $('userLast').value) || '—'; }

  $('adminDialog').querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const [first, second] = [$('adminPassword').value, $('adminPassword2').value];
    let refused = users.hasAdmin() ? await users.signInAdmin(first)
      : weak(first, second) || (await users.setAdminPassword(first) ? '' : 'Échec de sauvegarde : stockage local indisponible.');
    if (refused === users.ELSEWHERE) { if (!await users.askElsewhere()) return; refused = await users.signInAdmin(first, true); }
    $('adminPassword').value = $('adminPassword2').value = '';
    $('adminError').textContent = tr(refused);
    if (refused) return;
    if (InventoryStore.server) location.reload(); // The list of users is sent only to the administrator.
    else { $('adminDialog').close(); readOnly(false); render(); document.dispatchEvent(new CustomEvent('inventory:admin')); }
  });
  $('adminCreate').addEventListener('submit', async event => {
    event.preventDefault();
    const first = $('newPassword').value;
    const problem = weak(first, $('newPassword2').value);
    if (problem) { say(problem); return; }
    if (!await users.setAdminPassword(first)) { say('Échec de sauvegarde : stockage local indisponible.'); return; }
    event.target.reset(); event.target.hidden = true;
    say('Mot de passe administrateur changé.');
  });
  $('changePassword').addEventListener('click', () => { $('adminCreate').hidden = false; $('newPassword').focus(); });
  // Leave for the sign-in page: nobody is signed in any more. A team leader goes back to their inventory instead.
  const leader = users.current()?.role === 'leader';
  $('backToSignIn').hidden = leader; $('backToEntry').hidden = !leader;
  for (const id of ['adminSignOut', 'backToSignIn']) $(id).addEventListener('click', async event => {
    event.preventDefault();
    if (document.querySelector('.form-footer.is-dirty')) {
      if (!await InventoryPopup.ask(tr('Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?'))) return;
      $('cancelSettings').click();
    }
    try { await InventoryStore.depart(id === 'adminSignOut' ? users.signOutAdmin : users.signOut); } catch { say('Le serveur ne répond pas.'); return; }
    location.href = 'index.html';
  });
  $('userForm').addEventListener('submit', async event => {
    event.preventDefault();
    const [first, last] = [users.capital($('userFirst').value.trim()), users.capital($('userLast').value.trim())];
    const login = users.makeLogin(first, last);
    if (!login) { say('Saisissez un prénom et un nom.'); return; }
    const role = users.isAdmin() ? $('userRole').value : 'user';
    const refused = await InventorySharedUsers.save([...users.list(), { first, last, login, role, active: true }]);
    if (refused) { say(refused); render(); return; }
    InventoryBackup.schedule();
    event.target.reset(); say(role === 'leader' ? 'Chef d’équipe ajouté. Cochez ses droits dans la liste.' : 'Utilisateur ajouté.'); render();
    if (InventoryStore.server) await giveCode(login);
    $('userFirst').focus();
  });
  for (const id of ['userFirst', 'userLast']) $(id).addEventListener('input', event => {
    const input = event.target, text = users.capital(input.value);
    if (!event.isComposing && text !== input.value) { const at = input.selectionStart; input.value = text; input.setSelectionRange(at, at); } // Keep the cursor.
    preview();
  });
  // Rights changed by the administrator, or another language.
  const refresh = () => { render(); if (!$('readOnly').hidden) { if (users.mayRead()) readOnly(true); else location.reload(); } };
  document.addEventListener('inventory:language', () => { refresh(); say(lastMessage); if (!users.hasAdmin()) $('adminHelp').textContent = tr(FIRST); });

  document.addEventListener('inventory:users', refresh);
  render(); lock();
  InventorySharedUsers.pull();
})();
