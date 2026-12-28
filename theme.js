/* Mode clair / sombre des deux pages. Chacun choisit pour son appareil ; sinon, theme par defaut des parametres. */
(() => {
  'use strict';
  const KEY = 'inventory_theme';
  const read = (from, key) => { try { return from.getItem(key); } catch { return null; } };
  function current() {
    const chosen = read(localStorage, KEY);
    if (chosen) return chosen;
    try { return JSON.parse(read(InventoryStore, 'inventory_settings_v1'))?.theme || 'light'; } catch { return 'light'; }
  }
  function show(theme) {
    document.body.classList.toggle('dark', theme === 'dark');
    for (const button of document.querySelectorAll('[data-theme-toggle]')) button.textContent = theme === 'dark' ? '☀' : '☾';
  }
  function choose(theme) { try { localStorage.setItem(KEY, theme); } catch {} show(theme); }
  for (const button of document.querySelectorAll('[data-theme-toggle]'))
    button.addEventListener('click', () => choose(document.body.classList.contains('dark') ? 'light' : 'dark'));
  document.addEventListener('touchstart', () => {}, { passive: true }); // iPhone : sans cela, l'effet d'appui des boutons ne s'affiche pas.
  show(current());
  window.InventoryTheme = { choose };
})();
