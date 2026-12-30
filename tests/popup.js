// Opens the export and import menu if needed, then clicks one of its buttons.
const tool = async (p, id) => { if (!await p.isVisible(id)) await p.click('#filesBtn'); await p.click(id); };
// In the settings: confirms the popups of the application by itself and gives their text to seen(). No browser popup is expected.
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
module.exports.tool = tool;
