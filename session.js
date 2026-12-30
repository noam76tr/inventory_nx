/* Session en mode serveur : signes de vie, avertissement avant la deconnexion automatique, message quand la session est fermee.
   Le serveur decide : cette page ne fait que lui dire depuis combien de temps la personne n'a rien fait. */
(() => {
  'use strict';
  const { server, api } = window.InventoryStore;
  if (!server) return;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const SEEN = 'inventory_ended_seen', MINUTE = server.minute, BEAT = MINUTE / 3;
  const REASONS = {
    replaced: 'Votre session a été fermée : ce compte vient d’être ouvert ailleurs.',
    idle: 'Vous avez été déconnecté automatiquement, après un moment sans activité.',
    kicked: 'L’administrateur a fermé votre session.',
    reset: 'Votre session a été fermée : votre mot de passe a été réinitialisé. Demandez le code provisoire à l’administrateur.',
    off: 'Votre session a été fermée : votre compte a été désactivé ou supprimé.',
    expired: 'Votre session a duré 12 heures. Reconnectez-vous.',
    lost: 'Votre session est terminée. Reconnectez-vous.'
  };
  // Fermee ailleurs ou par inactivite : le nom est deja rempli, jamais le mot de passe. Apres un depart voulu, server.ended est vide.
  function prepare() {
    const login = document.getElementById('loginInput'), password = document.getElementById('loginPassword');
    if (!login || !server.ended?.login) return;
    login.value = server.ended.login; password.value = ''; password.focus();
  }
  function explain() {
    prepare();
    let left = null, seen = null;
    try { left = sessionStorage.getItem(InventoryStore.LEFT); seen = sessionStorage.getItem(SEEN); sessionStorage.removeItem(InventoryStore.LEFT); } catch {}
    const reason = server.ended && String(server.ended.at) !== seen ? server.ended.reason : left && !server.ended && !server.me && !server.admin ? 'lost' : '';
    if (!reason) return;
    try { if (server.ended) sessionStorage.setItem(SEEN, String(server.ended.at)); } catch {}
    InventoryPopup.tell(tr(REASONS[reason] || REASONS.lost), tr('Se reconnecter')).then(() => { if (server.ended?.login) document.getElementById('loginPassword')?.focus(); });
  }

  // Ouvrir la page est un geste ; un rechargement automatique n'en est pas un.
  let last = performance.getEntriesByType('navigation')[0]?.type === 'navigate' ? Date.now() : 0;
  let timer = 0, warning = null, end = 0, busy = false;
  const text = () => tr('Sans activité de votre part, vous serez déconnecté dans {n} secondes.').replace('{n}', Math.max(0, Math.ceil((end - Date.now()) / MINUTE * 60)));
  function warn() {
    if (warning) { warning.say(text()); return; }
    warning = InventoryPopup.open(text(), { yes: tr('Rester connecté'), no: '' });
    const clock = setInterval(() => warning?.say(text()), MINUTE / 60);
    warning.done.then(stay => { clearInterval(clock); warning = null; if (stay !== 'other') { last = Date.now(); beat(); } });
  }
  async function beat() {
    if (busy) return;
    busy = true; clearTimeout(timer);
    let wait = BEAT;
    try {
      const { left } = await api('POST', 'alive', { idle: last ? Date.now() - last : null });
      end = Date.now() + left;
      if (left <= MINUTE) { warn(); wait = Math.min(MINUTE / 12, Math.max(50, left + 20)); }
      else { warning?.close('other'); wait = Math.min(BEAT, left - MINUTE + 20); }
    } catch {} // Reseau coupe : reessayer. Session fermee : store.js recharge la page.
    busy = false; timer = setTimeout(beat, wait);
  }
  function start() {
    explain();
    if (!server.me && !server.admin) return;
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input']) addEventListener(type, () => { last = Date.now(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) beat(); });
    beat();
  }
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
})();
