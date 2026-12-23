(() => {
  const wrapper = document.querySelector('.ife-wrapper.tk-dialog-iframe');
  const modal = wrapper?.querySelector('.ife-modal');
  const close = modal?.querySelector('.ife-modal__title .close-btn');
  if (!close || !modal.querySelector('.pop-similar-ques')) return;

  const classroom = globalThis.MathGaoClassroomModel;
  const embedded = window.parent !== window && classroom?.isClassroomSimilarity(location);
  document.documentElement.classList.add('mgq-similarity');
  if (embedded) document.documentElement.classList.add('mgq-classroom-similarity');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', '相似题');
  close.setAttribute('aria-label', '关闭相似题');
  close.textContent = '关闭';

  // The native mask and its close handler live inside the same iframe as the results.
  function keepPanelOpen(event) {
    if (!wrapper.contains(event.target) || modal.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  for (const name of ['pointerdown', 'mousedown', 'click']) {
    window.addEventListener(name, keepPanelOpen, true);
  }

  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('[data-mgq-preview]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (embedded) window.parent.postMessage({ type: 'mathgao:similarityClose' }, classroom.origin);
    else close.click();
  }, true);

  if (!embedded) close.focus({ preventScroll: true });
})();
