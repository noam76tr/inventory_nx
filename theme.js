/* Light / dark mode of both pages. Each person chooses for their device; otherwise the default theme of the settings. */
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
  document.addEventListener('touchstart', () => {}, { passive: true }); // iPhone: without this, the pressed effect of the buttons does not show.
  show(current());
  window.InventoryTheme = { choose };
})();
