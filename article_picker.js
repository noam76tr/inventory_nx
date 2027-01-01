/* List of the catalogue under the Item field: window.InventoryPicker.bind(input, list, onChoose, onPause).
   onPause: called when the typing stops; it returns true if it has chosen the item itself, and the list stays closed.
   Only the visible lines exist in the page, so that 50,000 items stay fluid. Nothing is chosen without a click or an arrow:
   Enter without a chosen line keeps its usual role, and a barcode scanner works as before. */
(() => {
  'use strict';
  const HEIGHT = 58, MARGIN = 6, DELAY = 130; // HEIGHT: same value in style_statut_titre.css.
  const plain = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  let source = null, index = [];
  // Search text of each active item, prepared once for each version of the catalogue.
  function entries() {
    const { items } = InventoryCatalog.data();
    if (items !== source) { source = items; index = items.filter(item => !item.inactive).map(item => ({ item, article: plain(item.article), all: `${plain(item.article)}\n${plain(item.name)}\n${plain(item.barcode)}` })); }
    return index;
  }
  // Numbers that start with the text come first, then the other matches, in the order of the catalogue.
  function search(text) {
    const wanted = plain(text).trim(), all = entries();
    if (!wanted) return all;
    const first = [], others = [];
    for (const entry of all) if (entry.article.startsWith(wanted)) first.push(entry); else if (entry.all.includes(wanted)) others.push(entry);
    return first.concat(others);
  }
  function bind(input, list, onChoose, onPause = () => false) {
    const space = document.createElement('div'); space.className = 'picker-space'; space.setAttribute('role', 'presentation'); list.append(space);
    let found = [], active = -1, timer = 0;
    const isOpen = () => !list.hidden;
    function draw() {
      const from = Math.max(0, Math.floor(list.scrollTop / HEIGHT) - MARGIN), to = Math.min(found.length, Math.ceil((list.scrollTop + list.clientHeight) / HEIGHT) + MARGIN);
      space.replaceChildren(...found.slice(from, to).map(({ item }, n) => {
        const line = document.createElement('div'), number = document.createElement('strong'), name = document.createElement('span'), at = from + n;
        line.id = `picker${at}`; line.className = at === active ? 'picker-line is-active' : 'picker-line'; line.style.top = `${at * HEIGHT}px`; line.dataset.at = at;
        line.setAttribute('role', 'option'); line.setAttribute('aria-selected', String(at === active)); line.setAttribute('aria-posinset', at + 1); line.setAttribute('aria-setsize', found.length);
        number.textContent = item.article; name.textContent = item.name; line.append(number, name);
        return line;
      }));
      if (active >= 0) input.setAttribute('aria-activedescendant', `picker${active}`); else input.removeAttribute('aria-activedescendant');
    }
    function close() {
      clearTimeout(timer);
      list.hidden = true; active = -1; space.replaceChildren();
      input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
    }
    function open() {
      clearTimeout(timer);
      found = input.disabled ? [] : search(input.value); active = -1;
      if (!found.length) { close(); return; }
      space.style.height = `${found.length * HEIGHT}px`;
      list.hidden = false; list.scrollTop = 0; input.setAttribute('aria-expanded', 'true');
      draw();
    }
    function move(step) {
      active = active < 0 ? (step > 0 ? 0 : found.length - 1) : Math.min(found.length - 1, Math.max(0, active + step));
      const top = active * HEIGHT;
      if (top < list.scrollTop) list.scrollTop = top; else if (top + HEIGHT > list.scrollTop + list.clientHeight) list.scrollTop = top + HEIGHT - list.clientHeight;
      draw();
    }
    function choose(at) { const entry = found[at]; if (!entry) return; close(); onChoose(entry.item); }
    input.addEventListener('click', () => { if (!isOpen()) open(); });
    input.addEventListener('input', () => { active = -1; clearTimeout(timer); timer = setTimeout(() => { if (onPause()) close(); else open(); }, DELAY); }); // After the last key: a scanner is never slowed down.
    input.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(event.key)) {
        if (!isOpen()) { if (/^Page/.test(event.key)) return; open(); if (!isOpen()) return; }
        event.preventDefault();
        move({ ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[event.key]);
      } else if (event.key === 'Enter') {
        if (isOpen() && active >= 0) { event.preventDefault(); event.stopImmediatePropagation(); choose(active); } else close();
      } else if (event.key === 'Escape' && isOpen()) { event.preventDefault(); event.stopImmediatePropagation(); close(); }
      else if (['Tab', 'Escape'].includes(event.key)) close(); // Also cancels a list about to open.
    });
    input.addEventListener('blur', close);
    list.addEventListener('mousedown', event => event.preventDefault()); // Keep the cursor in the field.
    list.addEventListener('click', event => { const line = event.target.closest('.picker-line'); if (line) choose(Number(line.dataset.at)); });
    list.addEventListener('scroll', draw, { passive: true });
    return { close };
  }
  window.InventoryPicker = { bind, search };
})();
