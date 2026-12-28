/* Page des parametres : reglages du formulaire (sans connexion SharePoint). */
(() => {
  'use strict';
  const KEY = 'inventory_settings_v1';
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const form = document.getElementById('settingsForm');
  const status = document.getElementById('saveStatus');
  const notice = document.getElementById('settingsNotice');
  if (!form) return;

  const fields = [...form.elements].filter(field => field.name); // Relies par form="settingsForm", dans toutes les rubriques.
  // Un <select> n'a pas de defaultValue : prendre l'option marquee par defaut, sinon la premiere.
  function defaultOf(field) {
    if (field.type === 'checkbox') return field.defaultChecked;
    if (field.tagName === 'SELECT') return ([...field.options].find(option => option.defaultSelected) || field.options[0])?.value ?? '';
    return field.defaultValue;
  }
  const defaults = Object.fromEntries(fields.map(field => [field.name, defaultOf(field)]));

  // SharePoint desactive : ses options sont cachees.
  function showOptions() { document.getElementById('sharepointOptions').hidden = !form.elements.useSharepoint.checked; }

  function apply(values) {
    for (const field of fields) {
      const value = Object.prototype.hasOwnProperty.call(values, field.name) ? values[field.name] : defaults[field.name];
      if (field.type === 'checkbox') field.checked = value === true;
      else field.value = String(value ?? '');
      // Valeur enregistree vide ou inconnue : ne pas laisser la liste sans selection.
      if (field.tagName === 'SELECT' && field.selectedIndex < 0) field.value = defaults[field.name];
    }
    showOptions();
  }

  function collect() {
    return Object.fromEntries(fields.map(field => [field.name, field.type === 'checkbox' ? field.checked : field.value.trim()]));
  }

  function announce(message) { status.textContent = tr(message); }
  // La barre d'enregistrement apparait seulement apres un changement, et le navigateur previent avant de quitter.
  let dirty = false, closing = 0;
  function changed(on) {
    dirty = on;
    clearTimeout(closing);
    const bar = document.querySelector('.form-footer');
    bar.classList.toggle('is-dirty', on);
    bar.classList.toggle('is-done', !on); // Montrer le resultat un instant.
    if (!on) closing = setTimeout(() => bar.classList.remove('is-done'), 2500);
  }
  addEventListener('beforeunload', event => { if (dirty && !InventoryStore.leaving()) event.preventDefault(); });

  function validate(values) {
    const qty = Number(values.defaultQuantity);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 999999) return 'La quantité par défaut doit être un entier entre 1 et 999999.';
    const idle = Number(values.idleMinutes);
    if (!Number.isSafeInteger(idle) || idle < 2 || idle > 720) return 'La déconnexion automatique doit être entre 2 et 720 minutes.';
    if (values.useServer && !/^https?:\/\/[^\s/]+/.test(values.serverUrl)) return 'L’adresse du serveur doit commencer par http:// ou https://.';
    if (values.sharedFolder) {
      if (values.useServer) return 'Choisissez soit le serveur, soit le dossier partagé.';
      if (!InventoryFiles.supported()) return 'Le dossier partagé demande Chrome ou Edge.';
    }
    if (values.sharepointSite) {
      try {
        const url = new URL(values.sharepointSite);
        if (url.protocol !== 'https:') return 'Le site SharePoint doit utiliser HTTPS.';
      } catch { return 'L’URL SharePoint n’est pas valide.'; }
    }
    return '';
  }

  // Reglages venus d'un fichier : garder seulement les champs connus et du bon type.
  function clean(values) {
    const known = values && typeof values === 'object' ? values : {};
    return Object.fromEntries(fields.map(field => {
      const value = Object.hasOwn(known, field.name) ? known[field.name] : defaults[field.name];
      const valid = field.type === 'checkbox' ? typeof value === 'boolean'
        : field.tagName === 'SELECT' ? [...field.options].some(option => option.value === value)
        : field.type === 'color' ? /^#[0-9a-f]{6}$/i.test(value)
        : ['string', 'number'].includes(typeof value) && String(value).length <= (field.maxLength > 0 ? field.maxLength : 500);
      return [field.name, valid ? value : defaults[field.name]];
    }));
  }
  window.InventorySettings = { clean, validate };

  let savedTheme = '';
  function load() {
    let values = {};
    try {
      const raw = InventoryStore.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) values = parsed;
      }
    } catch { announce('Impossible de lire les paramètres enregistrés.'); }
    apply(values);
    savedTheme = form.elements.theme.value;
    languageBefore = '';
    announce('Paramètres chargés');
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = collect();
    const error = validate(values);
    if (error) { announce(error); notice.textContent = tr(error); return; }
    try {
      await InventoryStore.saveSettings(values);
      changed(false);
      if (values.theme !== savedTheme) InventoryTheme.choose(values.theme); // Sinon, garder le choix fait avec le bouton.
      savedTheme = values.theme;
      languageBefore = '';
      InventoryBackup.schedule(); // La copie dit aux autres PC si cette liste est partagee.
      announce(InventoryStore.server ? 'Paramètres enregistrés sur le serveur.' : 'Paramètres enregistrés sur cet appareil.');
      notice.textContent = tr('Paramètres enregistrés. Ils s’appliquent à la prochaine ouverture de l’inventaire.');
      InventorySharedUsers.join().catch(() => {});
    } catch {
      announce(InventoryStore.server ? 'Échec de sauvegarde : le serveur a refusé ou ne répond pas.' : 'Échec de sauvegarde : stockage local indisponible.');
    }
  });

  for (const type of ['input', 'change']) document.addEventListener(type, event => { if (event.target.form === form) { changed(true); announce('Modifications non enregistrées'); } });

  form.elements.useSharepoint.addEventListener('change', showOptions);

  // La langue par defaut s'applique des qu'elle est choisie : retenir celle d'avant, pour « Ne pas enregistrer ».
  const languageField = form.elements.defaultLanguage;
  let languageBefore = '';
  document.addEventListener('change', event => { if (event.target === languageField && !languageBefore) languageBefore = InventoryI18n.getLanguage(); }, true); // Avant i18n.js.
  document.getElementById('cancelSettings').addEventListener('click', () => {
    if (languageBefore) InventoryI18n.setLanguage(languageBefore);
    load(); changed(false);
    notice.textContent = tr('Modifications abandonnées : les réglages enregistrés sont gardés.');
    announce('Modifications abandonnées : les réglages enregistrés sont gardés.');
  });

  document.getElementById('resetSettings').addEventListener('click', async () => {
    if (!await InventoryPopup.ask(tr('Rétablir les valeurs par défaut ? Les modifications seront enregistrées uniquement après avoir cliqué sur Enregistrer.'))) return;
    apply(defaults); changed(true);
    announce('Valeurs par défaut chargées. Cliquez sur Enregistrer.');
  });

  // Menu : la rubrique affichee est marquee pendant le defilement.
  const links = [...document.querySelectorAll('.nav-link')], sidebar = document.querySelector('.settings-sidebar');
  let clicked = false, waiting = false;
  function activate(link) {
    if (link.classList.contains('active') && link.hasAttribute('aria-current')) return;
    for (const item of links) { item.classList.toggle('active', item === link); item.removeAttribute('aria-current'); }
    link.setAttribute('aria-current', 'true');
    // Garder le bouton visible si le menu depasse, sans faire bouger la page.
    for (const box of [sidebar, link.parentElement]) {
      const outer = box.getBoundingClientRect(), inner = link.getBoundingClientRect();
      if (inner.top < outer.top || inner.bottom > outer.bottom) box.scrollTop += inner.top - outer.top - (outer.height - inner.height) / 2;
      if (inner.left < outer.left || inner.right > outer.right) box.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
    }
  }
  function follow() {
    waiting = false;
    if (clicked) return;
    // Le repere descend de haut en bas de l'ecran avec la page : les dernieres rubriques, courtes, ont aussi leur tour.
    const room = document.documentElement.scrollHeight - innerHeight, line = room > 0 ? Math.min(1, scrollY / room) * innerHeight : 0;
    const shown = links.filter(link => !link.hidden);
    activate(shown.filter(link => document.querySelector(link.hash).getBoundingClientRect().top <= line).pop() || shown[0]);
  }
  const later = () => { if (!waiting) { waiting = true; requestAnimationFrame(follow); } };
  // Apres un clic, la rubrique choisie reste marquee jusqu'au prochain defilement fait par la personne.
  for (const link of links) link.addEventListener('click', () => { clicked = true; activate(link); });
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, event => { if (!event.target.closest?.('.nav-link')) clicked = false; }, { passive: true });
  addEventListener('scroll', later, { passive: true });
  addEventListener('resize', later);

  // Emplacement des donnees : ce navigateur, ou le serveur de l'entreprise.
  document.getElementById('serverChoice').hidden = Boolean(InventoryStore.server);
  document.getElementById('sharedPart').hidden = Boolean(InventoryStore.server);
  document.getElementById('serverActive').hidden = !InventoryStore.server;
  document.getElementById('testServer').addEventListener('click', async () => {
    const result = document.getElementById('serverResult');
    result.textContent = tr('Test en cours…');
    try {
      const reply = await fetch(`${form.elements.serverUrl.value.trim().replace(/\/+$/, '')}/api/ping`, { signal: AbortSignal.timeout(5000) });
      if ((await reply.json()).app !== 'inventory') throw new Error();
      result.textContent = tr('Serveur trouvé.');
    } catch { result.textContent = tr('Aucun serveur d’inventaire à cette adresse.'); }
  });

  load();
  follow();
})();
