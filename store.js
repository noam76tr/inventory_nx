/* Stockage des parametres et des listes : window.InventoryStore.
   Mode PC : localStorage. Mode serveur (CONFIG.SERVER rempli) : memoire + envoi des differences au serveur. */
(() => {
  'use strict';
  const PREFIX = 'inventory_data:', SETTINGS = 'inventory_settings_v1', POLL = 4000;
  const server = window.CONFIG && CONFIG.SERVER;

  async function api(method, path, body) {
    const response = await fetch(`api/${path}`, {
      method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'server'), { status: response.status });
    return data;
  }

  const CHANGED = 'Non enregistré : la liste a été changée sur un autre PC. Rechargez la page, puis recommencez.';
  if (!server) {
    window.InventoryStore = {
      CHANGED,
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

  function show(rows) { wanted = copy(rows); lists.set(id, wanted); onRows(copy(rows)); }
  async function pump() {
    if (busy) return;
    if (!pending) {
      const ops = diff(base, wanted);
      if (!ops.length) return;
      pending = { batch: crypto.getRandomValues(new Uint32Array(4)).join('-'), ops, sent: copy(wanted) };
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
    } catch (error) {
      if (error.status === 401) location.reload();
    }
  }
  window.InventoryStore = {
    server, api, CHANGED,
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
      setInterval(poll, POLL);
      addEventListener('beforeunload', event => { if (busy || pending) event.preventDefault(); });
    }
  };
})();
