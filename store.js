/* Stockage des parametres et des listes : window.InventoryStore.
   Mode PC : localStorage. Mode serveur (CONFIG.SERVER rempli) : memoire + envoi des differences au serveur. */
(() => {
  'use strict';
  const PREFIX = 'inventory_data:', SETTINGS = 'inventory_settings_v1', POLL = 4000;
  const LEFT = 'inventory_left', UNSENT = 'inventory_unsent';
  const server = window.CONFIG && CONFIG.SERVER;

  async function api(method, path, body) {
    const response = await fetch(`api/${path}`, {
      method, cache: 'no-store', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(server ? { 'X-User': encodeURIComponent(server.me?.login || '') } : {}) }, body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && server && (server.me || server.admin) && (['ended', 'other', 'sign-in'].includes(data.error) || (server.admin && data.error === 'admin'))) leave();
    if (!response.ok) throw Object.assign(new Error(data.error || 'server'), { status: response.status });
    return data;
  }

  // Session fermee ou reprise par quelqu'un d'autre : garder ce qui n'est pas parti, puis revenir a la connexion.
  let leaving = false, keep = () => {};
  function leave() {
    if (leaving) return;
    leaving = true;
    try { keep(); sessionStorage.setItem(LEFT, '1'); } catch (error) { console.warn(error); }
    location.reload();
  }

  // Depart voulu par la personne : meme precaution, sans message. La page doit etre rechargee ou quittee ensuite.
  async function depart(action) {
    leaving = true;
    try { await action(); } catch (error) { leaving = false; throw error; }
    if (server) try { keep(); } catch (error) { console.warn(error); }
  }

  const CHANGED = 'Non enregistré : la liste a été changée sur un autre PC. Rechargez la page, puis recommencez.';
  if (!server) {
    window.InventoryStore = {
      CHANGED, LEFT, depart: action => action(), leaving: () => false,
      server: null, api,
      getItem: key => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      keys: () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)),
      saveSettings: async values => { localStorage.setItem(SETTINGS, JSON.stringify(values)); },
      connect() {}, sent: async () => true
    };
    return;
  }

  const { diff, apply } = window.InventorySync;
  const copy = value => JSON.parse(JSON.stringify(value));
  const lists = new Map(Object.entries(server.inventories || {}));
  const id = InventoryList.chosen().id;
  let base = copy(lists.get(id) || []), wanted = copy(base); // base : dernier etat du serveur ; wanted : etat affiche.
  let pending = null, busy = false, offline = false, onRows = () => {}, onError = () => {};

  // Saisies pas encore recues par le serveur : gardees dans ce navigateur, envoyees a la prochaine connexion de la meme personne.
  const newBatch = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
  const unsent = () => { try { const list = JSON.parse(localStorage.getItem(UNSENT)); return Array.isArray(list) ? list : []; } catch { return []; } };
  keep = () => {
    const batches = pending ? [{ batch: pending.batch, ops: pending.ops }] : [], later = diff(pending ? pending.sent : base, wanted);
    if (later.length) batches.push({ batch: newBatch(), ops: later });
    if (batches.length && server.me) localStorage.setItem(UNSENT, JSON.stringify([...unsent(), ...batches.map(item => ({ ...item, id, login: server.me.login }))]));
  };
  async function resend() {
    for (const item of unsent().filter(other => other.login === server.me.login)) {
      try { await api('POST', 'rows', { id: item.id, batch: item.batch, ops: item.ops }); }
      catch (error) { if (error.status !== 401) onError(error); return; } // Refuse ou reseau coupe : garder pour la prochaine fois.
      localStorage.setItem(UNSENT, JSON.stringify(unsent().filter(other => other.batch !== item.batch)));
    }
  }

  function show(rows) { wanted = copy(rows); lists.set(id, wanted); onRows(copy(rows)); }
  async function pump() {
    if (busy) return;
    if (!pending) {
      const ops = diff(base, wanted);
      if (!ops.length) return;
      pending = { batch: newBatch(), ops, sent: copy(wanted) };
    }
    busy = true;
    try {
      const { rows } = await api('POST', 'rows', { id, batch: pending.batch, ops: pending.ops });
      // Saisi pendant l'envoi. Une ligne ajoutee ici a pu etre reunie avec celle d'un collegue : retrouver son identifiant.
      const real = key => {
        const mine = !rows.some(row => row.clientRowId === key) && pending.sent.find(row => row.clientRowId === key);
        return (mine && rows.find(row => row.article === mine.article && row.type === mine.type)?.clientRowId) || key;
      };
      const later = diff(pending.sent, wanted).map(op => op.id ? { ...op, id: real(op.id) } : op);
      pending = null; base = rows; offline = false;
      show(apply(base, later));
      busy = false;
      pump();
    } catch (error) {
      busy = false;
      if (leaving) return;
      if (error.status) { pending = null; wanted = copy(base); show(base); onError(error); }
      else { offline = true; onError(error); } // Reseau coupe : le meme envoi sera refait, sans doublon.
    }
  }
  async function poll() {
    if (busy || pending) { pump(); return; }
    try {
      const state = await api('GET', `rows?id=${encodeURIComponent(id)}`);
      if (busy || pending || diff(base, wanted).length) return;
      if (state.catalog !== server.catalogRevision || JSON.stringify(state.list) !== JSON.stringify(server.list)) { location.reload(); return; }
      const changed = JSON.stringify(state.rows) !== JSON.stringify(base);
      base = state.rows;
      if (changed || offline) { offline = false; show(base); }
    } catch {} // Session fermee : voir leave().
  }
  window.InventoryStore = {
    server, api, CHANGED, LEFT, depart, leaving: () => leaving,
    getItem: key => key === SETTINGS ? JSON.stringify(server.settings) : key.startsWith(PREFIX) && lists.has(key.slice(PREFIX.length)) ? JSON.stringify(lists.get(key.slice(PREFIX.length))) : null,
    setItem(key, value) { if (key === PREFIX + id) { wanted = JSON.parse(value); lists.set(id, wanted); pump(); } },
    keys: () => [...lists.keys()].map(name => PREFIX + name),
    // true quand tout est arrive au serveur ; false apres 5 secondes d'attente.
    async sent() {
      for (let i = 0; i < 50 && (busy || pending); i++) await new Promise(done => setTimeout(done, 100));
      return !busy && !pending && !diff(base, wanted).length;
    },
    saveSettings: async values => { await api('PUT', 'settings', values); server.settings = values; },
    connect(rowsChanged, failed) {
      onRows = rowsChanged; onError = failed;
      if (!server.me) return;
      resend().then(poll);
      setInterval(poll, POLL);
      addEventListener('beforeunload', event => { if (!leaving && (busy || pending)) event.preventDefault(); });
    }
  };
})();
