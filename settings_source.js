/* Settings page, server mode: where the catalogue comes from (administrator), and its synchronisation (also a team leader with the catalogue right).
   The credentials are only sent to the server: they never come back to the page. */
(() => {
  'use strict';
  const { server, api } = window.InventoryStore;
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const $ = id => document.getElementById(id);
  $('sourceServer').hidden = !server?.source; $('sourcePc').hidden = Boolean(server);
  if (!server?.source) return;
  const admin = server.admin, box = $('sourceServer');
  $('sourceSettings').hidden = !admin;
  const PRIORITY = { priorityUrl: 'url', priorityCompany: 'company', priorityScreen: 'screen', priorityArticle: 'article', priorityName: 'name', priorityBarcode: 'barcode' };
  const ERRORS = {
    'file-name': 'Écrivez seulement le nom d’un fichier .csv ou .txt, sans dossier.', 'file-missing': 'Le fichier n’est pas dans le dossier du serveur.', 'file-locked': 'Le fichier est en cours d’écriture ou illisible. Réessayez dans un moment.', 'file-empty': 'Aucun article trouvé dans le fichier. Il doit être en CSV : Article ; Désignation ; Code-barres.',
    address: 'L’adresse n’est pas valide.', https: 'L’adresse doit commencer par https://.', company: 'Le nom de la société n’est pas valide.', 'screen-name': 'Le nom de l’écran n’est pas valide.', 'field-name': 'Le nom d’un champ n’est pas valide.',
    'credentials-format': 'Les identifiants contiennent un caractère non accepté.', 'no-credentials': 'Saisissez les identifiants, puis réessayez.', credentials: 'Priority a refusé les identifiants. Vérifiez-les avant de réessayer : après 3 essais, Priority peut bloquer le compte 30 minutes.',
    forbidden: 'Ce compte n’a pas le droit de lire cet écran dans Priority.', 'not-found': 'Adresse, société ou écran introuvable dans Priority.', refused: 'Priority a refusé la demande : vérifiez le nom des champs.', 'field-missing': 'Un des champs choisis n’existe pas dans la réponse de Priority.',
    limit: 'Priority refuse pour l’instant : trop de demandes, ou compte bloqué. Attendez 30 minutes.', down: 'Priority est en panne ou en maintenance.', timeout: 'Priority met trop de temps à répondre.', unreachable: 'Priority ne répond pas : vérifiez l’adresse et le réseau.', certificate: 'Le certificat HTTPS de Priority n’est pas reconnu par le serveur.',
    answer: 'La réponse reçue ne vient pas de l’API de Priority. Vérifiez l’adresse.', moving: 'La liste a changé pendant la lecture. Réessayez.', large: 'La liste est trop grande : 50 000 articles au maximum.', secrets: 'Le fichier des identifiants est illisible sur le serveur.',
    busy: 'Une synchronisation est déjà en cours.', changed: 'Les réglages ou le catalogue ont changé entre-temps. Recommencez.', local: 'Enregistrez d’abord la source.', review: 'En attente de votre accord : regardez les changements avant de les appliquer.'
  };
  const problemOf = error => ERRORS[error.message] || 'Le serveur ne répond pas.';
  const fill = (text, values) => tr(text).replace(/\{(\w+)\}/g, (all, key) => key in values ? values[key] : all);
  const when = text => new Date(text).toLocaleString(InventoryI18n.getLanguage());
  let state = server.source, message = ['', {}], preview = null;
  const say = (text, values = {}) => { message = [text, values]; $('sourceMessage').textContent = fill(text, values); };
  const node = (tag, text, name) => { const item = document.createElement(tag); if (text) item.textContent = text; if (name) item.className = name; return item; };

  function load() {
    if (!admin) return;
    $('sourceKind').value = state.kind; $('sourceEvery').value = String(state.every || 0);
    $('sourceFile').value = state.file?.name || 'catalogue.csv';
    for (const [id, key] of Object.entries(PRIORITY)) if (state.priority) $(id).value = state.priority[key] || '';
    $('sourceAuth').value = state.user ? 'user' : 'token'; $('priorityUser').value = state.user || ''; $('prioritySecret').value = '';
  }
  function show() {
    const kind = admin ? $('sourceKind').value : state.kind, active = state.kind !== 'local';
    if (admin) {
      $('sourceFilePart').hidden = kind !== 'file'; $('sourcePriorityPart').hidden = kind !== 'priority'; $('sourceEveryPart').hidden = kind === 'local'; $('sourceTest').hidden = kind === 'local';
      $('sourceFolder').textContent = fill('Dossier du serveur : {folder}', { folder: state.folder });
      const user = $('sourceAuth').value === 'user';
      $('priorityUserPart').hidden = !user; $('prioritySecretLabel').textContent = tr(user ? 'Mot de passe' : 'Jeton d’accès');
      $('priorityStored').textContent = tr(state.broken ? ERRORS.secrets : state.stored ? 'Des identifiants sont enregistrés sur le serveur. Laissez le champ vide pour les garder.' : 'Aucun identifiant enregistré.');
      $('priorityForget').hidden = !state.stored;
    }
    $('sourceSync').hidden = !active;
    const { last, good } = state, lines = [];
    if (active) {
      if (!last) lines.push(tr('Pas encore synchronisé.'));
      else lines.push(fill(last.by === 'auto' ? 'Dernière synchronisation (automatique) : {date}.' : 'Dernière synchronisation (manuelle) : {date}.', { date: when(last.at) }) + ' ' + (last.ok ? fill('Réussie : {added} ajouté(s), {changed} modifié(s), {gone} devenu(s) inactif(s), {total} article(s) lu(s).', last) : `${tr('Non faite.')} ${tr(ERRORS[last.error] || 'Le serveur ne répond pas.')}`));
      if (last && !last.ok) lines.push(good ? fill('Le catalogue du {date} est gardé.', { date: when(good) }) : tr('Le catalogue actuel est gardé.'));
      if (state.stopped) lines.push(tr('La synchronisation automatique est arrêtée jusqu’à la correction des identifiants.'));
    }
    $('sourceLast').replaceChildren(...lines.map(line => node('p', line)));
    $('sourceLast').classList.toggle('is-problem', Boolean(active && last && !last.ok));
    showPreview();
  }
  function table(titles, rows) {
    const wrap = node('div', '', 'users-scroll'), grid = node('table', '', 'users-table'), head = node('tr'), body = node('tbody'), top = node('thead');
    head.append(...titles.map(title => node('th', tr(title)))); top.append(head);
    body.append(...rows.map(cells => { const row = node('tr'); row.append(...cells.map(cell => node('td', cell))); return row; }));
    grid.append(top, body); wrap.append(grid); return wrap;
  }
  function showPreview() {
    $('sourcePreview').hidden = !preview;
    if (!preview) { $('sourcePreview').replaceChildren(); return; }
    const { report, many, id } = preview, { samples } = report, parts = [node('h3', tr('Changements proposés'))];
    parts.push(node('p', fill('{total} article(s) lu(s) : {added} à ajouter, {changed} à modifier, {gone} à marquer inactif(s).', report)));
    if (report.gone) parts.push(node('p', fill('{counted} article(s) disparu(s) sont déjà comptés dans un inventaire. Aucun article n’est supprimé et aucune quantité ne change.', report)));
    if (report.skipped) parts.push(node('p', fill('{skipped} article(s) ou code(s)-barres en double ou vides ignorés.', report)));
    if (many) parts.push(node('p', tr('Attention : beaucoup d’articles ont disparu. Vérifiez la source avant d’accepter.'), 'source-warning'));
    const both = (before, after) => before === after ? after : `${before || '—'} → ${after || '—'}`;
    const list = (title, items, titles, cells) => { if (items.length) parts.push(node('h4', tr(title)), table(titles, items.map(cells))); };
    list('À ajouter', samples.added, ['Article', 'Désignation', 'Code-barres'], item => [item.article, item.name, item.barcode]);
    list('À modifier', samples.changed, ['Article', 'Désignation', 'Code-barres', 'Statut'], item => [item.article, both(item.before.name, item.name), both(item.before.barcode, item.barcode), item.before.inactive ? tr('De nouveau actif') : '']);
    list('Disparus : à marquer inactifs', samples.gone, ['Article', 'Désignation', 'Déjà compté'], item => [item.article, item.name, tr(item.counted ? 'Oui' : 'Non')]);
    if (Object.keys(samples).some(key => report[key] > samples[key].length)) parts.push(node('p', tr('Seuls les 100 premiers de chaque liste sont affichés.'), 'help-text'));
    const actions = node('div', '', 'section-actions'), yes = node('button', tr('Appliquer ces changements'), 'save-btn'), no = node('button', tr('Ne rien changer'), 'outline-btn');
    yes.type = no.type = 'button'; yes.id = 'sourceApply'; no.id = 'sourceDrop';
    yes.addEventListener('click', () => sync({ id })); no.addEventListener('click', () => { preview = null; show(); say('Rien n’a été changé.'); });
    actions.append(yes, no); parts.push(actions);
    $('sourcePreview').replaceChildren(...parts);
  }

  let busy = false;
  async function run(action) {
    if (busy) return;
    busy = true; say('Lecture en cours…');
    const buttons = [...box.querySelectorAll('button')].filter(button => !button.disabled);
    for (const button of buttons) button.disabled = true;
    try { await action(); } catch (error) { if (error.data?.source) state = error.data.source; say(problemOf(error)); show(); }
    finally { busy = false; for (const button of buttons) button.disabled = false; }
  }
  const sync = body => run(async () => {
    const reply = await api('POST', 'catalog/sync', body);
    state = reply.source; preview = reply.review ? reply : null;
    if (reply.review) { say(body.preview ? 'Voici les changements. Rien n’est encore enregistré.' : ERRORS.review); show(); return; }
    // The page shows the new list after a reload; the result is kept by the server.
    if (reply.revision !== server.catalogRevision) { reload(); return; }
    say('Synchronisation terminée : aucun changement.'); show();
  });
  function reload() { try { sessionStorage.setItem('inventory_source_done', '1'); } catch {} location.hash = 'catalog'; location.reload(); }
  function collect() {
    const secret = $('prioritySecret').value, user = $('sourceAuth').value === 'user' ? $('priorityUser').value.trim() : '';
    return { kind: $('sourceKind').value, every: Number($('sourceEvery').value), file: { name: $('sourceFile').value.trim() },
      priority: Object.fromEntries(Object.entries(PRIORITY).map(([id, key]) => [key, $(id).value.trim()])), ...(secret ? { secret: { user, value: secret } } : {}) };
  }
  function ready() {
    if ($('sourceKind').value !== 'priority') return true;
    const user = $('sourceAuth').value === 'user', { value } = $('prioritySecret');
    if (value && user && !$('priorityUser').value.trim()) { say('Saisissez le nom de l’utilisateur API.'); return false; }
    if (!value && state.stored && (user ? $('priorityUser').value.trim() !== state.user : Boolean(state.user))) { say('Saisissez aussi le nouveau mot de passe ou jeton.'); return false; }
    return true;
  }
  const save = more => run(async () => {
    const reply = await api('PUT', 'catalog/source', { ...collect(), ...more });
    const moved = reply.revision !== server.catalogRevision;
    state = reply.source; preview = null; $('prioritySecret').value = '';
    if (moved) { reload(); return; }
    load(); show(); say('Source enregistrée.');
  });
  $('sourceSave').addEventListener('click', () => { if (ready()) save(); });
  $('priorityForget').addEventListener('click', async () => { if (await InventoryPopup.ask(tr('Effacer les identifiants enregistrés sur le serveur ?'), { yes: tr('Effacer') })) { $('prioritySecret').value = ''; save({ forget: true }); } });
  $('sourceTest').addEventListener('click', () => { if (ready()) run(async () => {
    const { items } = await api('POST', 'catalog/test', collect());
    if (!items.length) { say('Connexion réussie, mais la liste est vide.'); return; }
    say('Connexion réussie. Premiers articles : {list}', { list: items.map(item => [item.article, item.name, item.barcode].filter(Boolean).join(' · ')).join(' | ') });
  }); });
  $('sourceLook').addEventListener('click', () => sync({ preview: true }));
  $('sourceNow').addEventListener('click', () => sync({}));
  for (const id of ['sourceKind', 'sourceAuth']) $(id).addEventListener('change', show);
  document.addEventListener('inventory:language', () => { show(); say(...message); });
  load(); show();
  try { if (sessionStorage.getItem('inventory_source_done')) { sessionStorage.removeItem('inventory_source_done'); say('Terminé.'); } } catch {}
})();
