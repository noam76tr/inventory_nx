/* Differences between two lists of rows. Used by the browser (store.js) and by server/server.js.
   A quantity travels as a difference (+1): two people can count the same item at the same time. */
(root => {
  'use strict';
  const TYPES = ['Stock', 'Défectueux'];
  const same = (a, b) => a.article === b.article && a.type === b.type;
  const byId = rows => new Map(rows.map(row => [row.clientRowId, row]));

  function diff(before, after) {
    const old = byId(before), next = byId(after), ops = [];
    for (const id of old.keys()) if (!next.has(id)) ops.push({ op: 'remove', id });
    for (const [id, row] of next) {
      const was = old.get(id);
      if (!was) ops.push({ op: 'add', row });
      else if (!same(was, row) || was.quantity !== row.quantity)
        ops.push({ op: 'change', id, delta: row.quantity - was.quantity, ...(same(was, row) ? {} : { article: row.article, type: row.type }), modified: row.modified, modifiedBy: row.modifiedBy });
    }
    return ops;
  }
  function apply(rows, ops) {
    let result = rows.map(row => ({ ...row }));
    const quantity = value => Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, value));
    const stamp = (row, source) => {
      row.modified = source.modified || source.created || new Date().toISOString();
      const by = source.modifiedBy || source.createdBy;
      if (by) row.modifiedBy = by;
    };
    for (const op of ops) {
      if (op.op === 'remove') result = result.filter(row => row.clientRowId !== op.id);
      if (op.op === 'change') {
        const row = result.find(item => item.clientRowId === op.id);
        if (!row) continue; // Deleted in the meantime by someone else.
        row.quantity = quantity(row.quantity + op.delta);
        if (op.article) { row.article = op.article; row.type = op.type; }
        stamp(row, op);
      }
      if (op.op === 'add') {
        const twin = result.find(row => same(row, op.row));
        if (twin) { twin.quantity = quantity(twin.quantity + op.row.quantity); stamp(twin, op.row); }
        else if (!result.some(row => row.clientRowId === op.row.clientRowId)) result.push({ ...op.row });
      }
    }
    return result;
  }
  // Capital at the start of each part of the name ("jean-pierre" -> "Jean-Pierre"); the rest is unchanged.
  const capital = text => String(text || '').replace(/(^|[\s'’-])(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());
  // "Marie Martin" -> marie.m; accents, spaces and apostrophes removed.
  const clean = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}-]/gu, '');
  // If the login is taken, add a letter of the last name (marie.mo), then a number.
  function makeLogin(first, last, users) {
    const [start, end] = [clean(first), [...clean(last)]];
    if (!start || !end.length) return '';
    const used = new Set(users.map(user => user.login));
    for (let length = 1; length <= end.length; length++) {
      const login = `${start}.${end.slice(0, length).join('')}`;
      if (!used.has(login)) return login;
    }
    let number = 2;
    while (used.has(`${start}.${end.join('')}${number}`)) number++;
    return `${start}.${end.join('')}${number}`;
  }
  const samePerson = (a, b) => clean(a.first) === clean(b.first) && clean(a.last) === clean(b.last);
  // Year written in the id, otherwise first entry date, otherwise this year.
  function yearOf({ id, rows }) {
    const inId = /(?:^|\D)(20\d{2})(?!\d)/.exec(id);
    if (inId) return inId[1];
    const first = rows.map(row => String(row.created || '')).filter(date => /^20\d{2}-/.test(date)).sort()[0];
    return first ? first.slice(0, 4) : String(new Date().getFullYear());
  }
  const api = { yearOf, TYPES, diff, apply, capital, clean, makeLogin, samePerson };
  if (typeof module !== 'undefined') module.exports = api; else root.InventorySync = api;
})(typeof window === 'undefined' ? globalThis : window);
