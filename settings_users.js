/* Page des parametres : acces administrateur et gestion des utilisateurs (regles dans users.js). */
(() => {
  'use strict';
  const users = window.InventoryUsers;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  const MIN = 8;
  let lastMessage = '';

  function say(message) { lastMessage = message; $('usersMessage').textContent = tr(message); }
  function showParts() {
    $('adminCreate').hidden = users.hasAdmin();
    $('usersPanel').hidden = !users.hasAdmin();
  }
  // Tant qu'un mot de passe existe et n'a pas ete donne, la page reste cachee.
  function lock() {
    const dialog = $('adminDialog');
    if (!users.hasAdmin() || users.isAdmin()) return;
    dialog.addEventListener('close', () => { if (!users.isAdmin()) dialog.showModal(); });
    dialog.addEventListener('cancel', event => event.preventDefault());
    dialog.showModal();
  }

  function button(label, className, action) {
    const node = document.createElement('button');
    node.type = 'button'; node.className = className; node.textContent = tr(label);
    node.addEventListener('click', action);
    return node;
  }
  async function change(login, update, message) {
    const next = users.list().map(user => user.login === login ? update({ ...user }) : user).filter(Boolean);
    say(await users.save(next) ? message : 'Échec de sauvegarde : stockage local indisponible.');
    render();
  }
  function rename(user) {
    const answer = prompt(tr('Nouveau nom de connexion :'), user.login);
    if (answer === null) return;
    const login = users.cleanLogin(answer.trim());
    if (!/^[^.]+\.[^.]+$/.test(login)) { say('Le nom de connexion doit avoir la forme prenom.nom.'); return; }
    if (login !== user.login && users.list().some(item => item.login === login)) { say('Ce nom de connexion existe déjà.'); return; }
    change(user.login, item => ({ ...item, login }), 'Utilisateur modifié.');
  }
  function render() {
    showParts();
    const body = $('usersBody');
    body.replaceChildren(...users.list().map(user => {
      const row = document.createElement('tr');
      row.className = user.active ? '' : 'is-off';
      for (const text of [`${user.first} ${user.last}`, user.login, tr(user.role === 'leader' ? 'Chef d’équipe' : 'Utilisateur'), tr(user.active ? 'Actif' : 'Désactivé')]) {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.append(cell);
      }
      const actions = document.createElement('td');
      actions.append(
        button('Modifier', 'outline-btn', () => rename(user)),
        button('Changer le rôle', 'outline-btn', () => change(user.login, item => ({ ...item, role: item.role === 'leader' ? 'user' : 'leader' }), 'Utilisateur modifié.')),
        button(user.active ? 'Désactiver' : 'Réactiver', 'outline-btn', () => change(user.login, item => ({ ...item, active: !item.active }), 'Utilisateur modifié.')),
        button('Supprimer', 'outline-btn', () => {
          if (confirm(`${tr('Supprimer')} ${user.login} ?`)) change(user.login, () => null, 'Utilisateur supprimé.');
        }));
      row.append(actions);
      return row;
    }));
    $('usersTable').hidden = !users.list().length;
    preview();
  }
  function preview() { $('userLogin').textContent = users.makeLogin($('userFirst').value, $('userLast').value) || '—'; }

  $('adminDialog').querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const refused = await users.signInAdmin($('adminPassword').value);
    $('adminPassword').value = '';
    $('adminError').textContent = tr(refused);
    if (refused) return;
    if (InventoryStore.server) location.reload(); // La liste des utilisateurs n'est envoyee qu'a l'administrateur.
    else $('adminDialog').close();
  });
  $('adminCreate').addEventListener('submit', async event => {
    event.preventDefault();
    const [first, second] = [$('newPassword').value, $('newPassword2').value];
    if (!users.canProtect()) say('Ce navigateur ne permet pas de protéger un mot de passe à cette adresse.');
    else if (first.length < MIN) say('Le mot de passe doit avoir au moins 8 caractères.');
    else if (first !== second) say('Les deux mots de passe sont différents.');
    else {
      say(await users.setAdminPassword(first) ? 'Espace administrateur activé.' : 'Échec de sauvegarde : stockage local indisponible.');
      event.target.reset(); render();
    }
  });
  $('changePassword').addEventListener('click', () => { $('adminCreate').hidden = false; $('newPassword').focus(); });
  $('adminSignOut').addEventListener('click', async () => { await users.signOutAdmin(); location.href = 'index_multilingue.html'; });
  $('userForm').addEventListener('submit', async event => {
    event.preventDefault();
    const [first, last] = [$('userFirst').value.trim(), $('userLast').value.trim()];
    const login = users.makeLogin(first, last);
    if (!login) { say('Saisissez un prénom et un nom.'); return; }
    if (!await users.save([...users.list(), { first, last, login, role: $('userRole').value, active: true }])) { say('Échec de sauvegarde : stockage local indisponible.'); return; }
    event.target.reset(); say('Utilisateur ajouté.'); render(); $('userFirst').focus();
  });
  for (const id of ['userFirst', 'userLast']) $(id).addEventListener('input', preview);
  document.addEventListener('inventory:language', () => { render(); say(lastMessage); });

  render(); lock();
})();
