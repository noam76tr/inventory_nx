/* Popup de l'application, commun aux deux pages : window.InventoryPopup. Remplace alert, confirm et prompt.
   Un <dialog> par question : il passe devant la fenetre de connexion, et la page derriere est bloquee. */
(() => {
  'use strict';
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const make = (tag, id, text = '') => Object.assign(document.createElement(tag), { id, textContent: text });

  // Reponse : { done, close, say }. done donne true ou false, ou le texte saisi (null si annule) quand field est rempli.
  function open(message, { yes = tr('Confirmer'), no = tr('Annuler'), field, focus } = {}) {
    const overlay = make('dialog', 'modalOverlay'), box = make('form', ''), actions = make('div', '');
    const text = make('p', 'modalText', message), confirm = make('button', 'modalConfirm', yes), cancel = make('button', 'modalCancel', no || '');
    overlay.className = 'modal-overlay'; box.className = 'modal'; actions.className = 'modal-actions';
    overlay.setAttribute('aria-labelledby', 'modalText');
    cancel.type = 'button';
    const input = field === undefined ? null : Object.assign(make('input', 'modalInput'), { type: 'text', value: field, maxLength: 200, autocomplete: 'off', spellcheck: false });
    input?.setAttribute('aria-labelledby', 'modalText');
    actions.append(...(no ? [cancel] : []), confirm);
    box.append(make('h3', 'modalTitle', tr('Confirmation')), text, ...(input ? [input] : []), actions);
    overlay.append(box); document.body.append(overlay);
    let close;
    const done = new Promise(resolve => {
      close = accepted => { if (!overlay.isConnected) return; overlay.close(); overlay.remove(); resolve(input ? (accepted ? input.value : null) : accepted); };
    });
    box.addEventListener('submit', event => { event.preventDefault(); close(true); });
    cancel.addEventListener('click', () => close(false));
    overlay.addEventListener('cancel', event => { event.preventDefault(); close(!no); }); // Echap.
    overlay.showModal();
    if (input) { input.focus(); input.select(); } else (focus === 'no' && no ? cancel : confirm).focus();
    return { done, close, say: value => { text.textContent = value; } };
  }
  window.InventoryPopup = {
    open,
    ask: (message, options) => open(message, options).done,
    input: (message, value) => open(message, { field: value }).done,
    tell: (message, yes = tr('Fermer')) => open(message, { yes, no: '' }).done
  };
})();
