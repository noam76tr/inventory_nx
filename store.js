/* Storage of settings and lists: window.InventoryStore.
   PC mode: localStorage. Server mode (CONFIG.SERVER filled): memory + differences sent to the server. */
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
    if (!response.ok) throw Object.assign(new Error(data.error || 'server'), { status: response.status, data });
    return data;
  }

  // Session closed or taken over by someone else: keep what has not been sent, then go back to the sign-in page.
  let leaving = false, keep = () => {};
  function leave() {
    if (leaving) return;
    leaving = true;
    try { keep(); sessionStorage.setItem(LEFT, '1'); } catch (error) { console.warn(error); }
    location.reload();
  }

  // Deliberate sign-out: same care, no message. The page must be reloaded or left afterwards.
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
  let base = copy(lists.get(id) || []), wanted = copy(base); // base: last state of the server; wanted: state on screen.
  let pending = null, busy = false, offline = false, onRows = () => {}, onError = () => {};

  // Entries not yet received by the server: kept in this browser, sent the next time the same person signs in.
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
      catch (error) { if (error.status !== 401) onError(error); return; } // Refused or network down: keep for next time.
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
      // Entered while sending. A row added here may have been merged with a colleague's: find its id.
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
      else { offline = true; onError(error); } // Network down: the same request will be sent again, without duplicates.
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
    } catch {} // Session closed: see leave().
  }
  window.InventoryStore = {
    server, api, CHANGED, LEFT, depart, leaving: () => leaving,
    getItem: key => key === SETTINGS ? JSON.stringify(server.settings) : key.startsWith(PREFIX) && lists.has(key.slice(PREFIX.length)) ? JSON.stringify(lists.get(key.slice(PREFIX.length))) : null,
    setItem(key, value) { if (key === PREFIX + id) { wanted = JSON.parse(value); lists.set(id, wanted); pump(); } },
    keys: () => [...lists.keys()].map(name => PREFIX + name),
    // true when the server has everything; false after waiting 5 seconds.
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
