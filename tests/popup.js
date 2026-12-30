// Dans les parametres : confirme tout seul les popups de l'application et donne leur texte a seen(). Aucun popup du navigateur n'est attendu.
module.exports = async (page, seen = () => {}) => {
  await page.exposeFunction('popupSeen', seen);
  const watch = () => {
    if (!location.pathname.includes('settings') || window.watched) return;
    window.watched = true;
    new MutationObserver(() => { for (const box of document.querySelectorAll('.modal-overlay[open]:not([data-seen])')) { box.dataset.seen = '1'; popupSeen(box.querySelector('#modalText').textContent).then(() => box.querySelector('#modalConfirm').click()); } })
      .observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  };
  await page.addInitScript(watch); await page.evaluate(watch);
};
