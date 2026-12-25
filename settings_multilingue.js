/* Parametres V1.0 : preferences locales, sans connexion SharePoint. */
(() => {
  'use strict';
  const KEY = 'inventory_settings_v1';
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const form = document.getElementById('settingsForm');
  const status = document.getElementById('saveStatus');
  const notice = document.getElementById('settingsNotice');
  if (!form) return;

  const fields = [...form.querySelectorAll('[name]')];
  // Un <select> n'a pas de defaultValue : prendre l'option marquee par defaut, sinon la premiere.
  function defaultOf(field) {
    if (field.type === 'checkbox') return field.defaultChecked;
    if (field.tagName === 'SELECT') return ([...field.options].find(option => option.defaultSelected) || field.options[0])?.value ?? '';
    return field.defaultValue;
  }
  const defaults = Object.fromEntries(fields.map(field => [field.name, defaultOf(field)]));

  function apply(values) {
    for (const field of fields) {
      const value = Object.prototype.hasOwnProperty.call(values, field.name) ? values[field.name] : defaults[field.name];
      if (field.type === 'checkbox') field.checked = value === true;
      else field.value = String(value ?? '');
      // Valeur enregistree vide ou inconnue : ne pas laisser la liste sans selection.
      if (field.tagName === 'SELECT' && field.selectedIndex < 0) field.value = defaults[field.name];
    }
  }

  function collect() {
    return Object.fromEntries(fields.map(field => [field.name, field.type === 'checkbox' ? field.checked : field.value.trim()]));
  }

  function announce(message) { status.textContent = tr(message); }

  function validate(values) {
    if (!values.inventoryId) return 'L’identifiant de l’inventaire est obligatoire.';
    const qty = Number(values.defaultQuantity);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 999999) return 'La quantité par défaut doit être un entier entre 1 et 999999.';
    if (values.catalogRequired && values.freeEntry) return 'Choisissez soit la saisie libre, soit le catalogue obligatoire.';
    if (values.sharepointSite) {
      try {
        const url = new URL(values.sharepointSite);
        if (url.protocol !== 'https:') return 'Le site SharePoint doit utiliser HTTPS.';
      } catch { return 'L’URL SharePoint n’est pas valide.'; }
    }
    return '';
  }

  function load() {
    let values = {};
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) values = parsed;
      }
    } catch { announce('Impossible de lire les paramètres enregistrés.'); }
    apply(values);
    announce('Paramètres chargés');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = collect();
    const error = validate(values);
    if (error) { announce(error); notice.textContent = tr(error); return; }
    try {
      localStorage.setItem(KEY, JSON.stringify(values));
      // Compatibility with the current app.js V1.0 storage keys.
      localStorage.setItem('inventory_language', values.defaultLanguage);
      if (window.InventoryI18n) InventoryI18n.setLanguage(values.defaultLanguage, false);
      localStorage.setItem('inventory_theme', values.theme);
      announce('Paramètres enregistrés sur cet appareil.');
      notice.textContent = tr('Enregistrement local réussi. Les autres options seront reliées à app.js et SharePoint dans une prochaine étape.');
    } catch {
      announce('Échec de sauvegarde : stockage local indisponible.');
    }
  });

  form.addEventListener('input', () => announce('Modifications non enregistrées'));
  form.addEventListener('change', () => announce('Modifications non enregistrées'));

  document.getElementById('resetSettings').addEventListener('click', () => {
    if (!confirm(tr('Rétablir les valeurs par défaut ? Les modifications seront enregistrées uniquement après avoir cliqué sur Enregistrer.'))) return;
    apply(defaults);
    announce('Valeurs par défaut chargées. Cliquez sur Enregistrer.');
  });

  document.querySelectorAll('[data-future]').forEach(button => {
    button.addEventListener('click', () => {
      const feature = button.dataset.future;
      notice.textContent = `${tr(feature)} : ${tr('fonctionnalité prévue après intégration SharePoint. Aucune donnée distante n’a été modifiée.')}`;
      notice.scrollIntoView({behavior:'smooth', block:'nearest'});
    });
  });

  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-link').forEach(item => item.classList.remove('active'));
      link.classList.add('active');
    });
  });

  load();
})();
