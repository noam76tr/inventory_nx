/* Page des parametres : personnes connectees au serveur, avec un bouton pour les deconnecter (administrateur seulement). */
(() => {
  'use strict';
  const { server, api } = window.InventoryStore;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  const mine = Boolean(server && InventoryUsers.isAdmin());
  $('sessionsServer').hidden = !server; $('sessionsPc').hidden = Boolean(server);
  $('sessionsList').hidden = !mine;
  if (!mine) return;
  let shown = [], message = '';
  function say(text) { message = text; $('sessionsMessage').textContent = tr(text); }
  function render() {
    $('sessionsBody').replaceChildren(...shown.map(item => {
      const row = document.createElement('tr'), actions = document.createElement('td');
      const user = InventoryUsers.list().find(other => other.login === item.login);
      const name = [user ? `${user.first} ${user.last} (${user.login})` : item.login, item.admin ? tr('Administrateur') : ''].filter(Boolean).join(' + ');
      const minutes = Math.floor(item.idle / server.minute);
      const time = new Date(item.since).toLocaleTimeString(InventoryI18n.getLanguage(), { hour: '2-digit', minute: '2-digit' });
      for (const text of [name, item.device, time, minutes < 1 ? tr('À l’instant') : tr('Il y a {n} min').replace('{n}', minutes)]) { const cell = document.createElement('td'); cell.textContent = text; row.append(cell); }
      if (item.mine) { const badge = document.createElement('em'); badge.className = 'badge-current'; badge.textContent = tr('Votre session'); actions.append(badge); }
      else {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'outline-btn'; button.textContent = tr('Déconnecter');
        button.addEventListener('click', async () => {
          if (!await InventoryPopup.ask(tr('Déconnecter {name} ?').replace('{name}', () => name), { yes: tr('Déconnecter') })) return;
          try { await api('POST', 'sessions/end', { id: item.id }); say('Session fermée.'); } catch { say('Le serveur ne répond pas.'); }
          refresh();
        });
        actions.append(button);
      }
      row.append(actions); return row;
    }));
  }
  async function refresh() {
    try {
      const next = (await api('GET', 'sessions')).sessions, focus = $('sessionsBody').contains(document.activeElement);
      if (focus && JSON.stringify(next.map(item => item.id)) === JSON.stringify(shown.map(item => item.id))) return; // Garder le bouton choisi au clavier.
      shown = next; render();
    } catch {}
  }
  setInterval(() => { if (!document.hidden) refresh(); }, server.minute / 6);
  document.addEventListener('inventory:language', () => { render(); say(message); });
  document.addEventListener('inventory:users', render);
  refresh();
})();
