(() => {
  const retryKey = 'mathgao-zujuan-answer-retry';
  const loadTimeout = 12000;
  const retryLifetime = 120000;
  const restrictedText = /每日最多可查看|(?:查看|解析)(?:次数|额度)(?:已|用)|(?:升级|开通)会员|开通e卷通服务|请(?:先)?登录|登录后查看/;
  const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  const currentDetailStem = '.ques-detail-wrapper > .quest-content > .quesroot > .quesdiv > .exam-item__cnt';
  const detailStemSelector = `.test-detail-page .quest-content .quest-cnt, ${currentDetailStem}`;

  function locate(stem) {
    if (stem.matches(detailStemSelector)) {
      const current = stem.matches(currentDetailStem);
      const panel = stem.closest(current ? '.ques-detail-wrapper' : '.left-box')?.querySelector(':scope > .answer-box');
      const partsSelector = current ? ':scope > .exam-item__opt' : ':scope > .answer-txt';
      return panel ? { key: 'detail', panel, list: false, partsSelector } : null;
    }
    if (stem.matches('.quesdiv > .exam-item__cnt')) {
      const wrapper = stem.parentElement;
      const panel = wrapper.querySelector(':scope > .exam-item__opt');
      if (panel && /^quesdiv\d+$/.test(wrapper.id)) {
        return { key: wrapper.id, panel, list: true, partsSelector: ':scope > .item:not(.knowlegde, .knowledge)' };
      }
    }
    return null;
  }

  function inspect({ panel, partsSelector }) {
    if (!visible(panel)) return { phase: 'closed', parts: [] };
    if (restrictedText.test(panel.innerText)) return { phase: 'restricted', parts: [] };

    const parts = Array.from(panel.querySelectorAll(partsSelector)).filter(part => visible(part) && (
      part.innerText.trim() || Array.from(part.querySelectorAll('img')).some(image => visible(image) && image.naturalWidth) ||
      Array.from(part.querySelectorAll('svg,math')).some(visible)
    ));
    return { phase: parts.length ? 'ready' : 'waiting', parts };
  }

  function isImageSection(part) {
    return part.children.length === 1 && part.firstElementChild.matches('img') && !part.innerText.trim();
  }

  function button(text, className, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = className;
    control.textContent = text;
    control.addEventListener('click', event => {
      event.stopPropagation();
      action();
    });
    return control;
  }

  function takeRetry() {
    try {
      const raw = sessionStorage.getItem(retryKey);
      if (!raw) return null;
      // Consume the intent before any action. A second restriction cannot reload the page.
      sessionStorage.removeItem(retryKey);
      const request = JSON.parse(raw);
      if (request.url === location.href && Date.now() < request.expires) return request.key;
    } catch { /* Storage can be unavailable in a restricted browser context. */ }
    return null;
  }

  let retryTarget = document.documentElement.hasAttribute('data-mgq-classroom') ? null : takeRetry();
  let retryTimer;
  if (retryTarget) {
    retryTimer = setTimeout(() => {
      retryTarget = null;
      const notice = document.createElement('div');
      notice.className = 'mgq-retry-notice';
      notice.setAttribute('role', 'status');
      notice.textContent = '已刷新页面，未找到原题。请在当前列表重新选题。';
      document.body.append(notice);
      setTimeout(() => notice.remove(), 8000);
    }, loadTimeout);
  }

  function create(stem, source, { stylePart, openPreview }) {
    const { key, panel, list } = source;
    const tools = document.createElement('div');
    tools.className = 'mgq-answer-tools';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    const toggle = button('展示解析', 'mgq-launch mgq-answer-toggle', () => activate());
    const standalone = button('单独展示', 'mgq-launch', () => {
      const { phase, parts } = readPanel();
      if (phase === 'ready') openPreview(parts, standalone);
    });
    const retry = button('刷新并重试', 'mgq-launch', () => {
      if (readPanel().phase !== 'restricted') return;
      try {
        sessionStorage.setItem(retryKey, JSON.stringify({ url: location.href, key, expires: Date.now() + retryLifetime }));
      } catch {
        status.textContent = '无法保存当前题目。请按 F5，再打开这道题的解析。';
        return;
      }
      location.reload();
    });
    tools.append(status, standalone, retry);
    panel.before(tools);

    const styled = new Set();
    let timer = null;
    let expired = false;
    let requested = false;
    let afterReload = false;
    let wasOpen = false;

    function readPanel() {
      return inspect(source);
    }

    function stopTimer() {
      clearTimeout(timer);
      timer = null;
    }

    function refresh() {
      const { phase, parts } = readPanel();
      for (const part of styled) {
        if (parts.includes(part)) continue;
        part.classList.remove('mgq-body', 'mgq-answer-body', 'mgq-answer-image');
        styled.delete(part);
      }
      for (const part of parts) {
        part.classList.toggle('mgq-answer-image', isImageSection(part));
        if (styled.has(part)) continue;
        styled.add(part);
        part.classList.add('mgq-answer-body');
        stylePart(part);
      }

      if (list && phase === 'closed' && wasOpen) requested = false;
      wasOpen = phase !== 'closed';
      const waiting = phase === 'waiting' || (phase === 'closed' && requested);
      // Detail pages may begin loading their own answer before the first click.
      if (waiting && (list || requested) && !timer && !expired) {
        timer = setTimeout(() => { timer = null; expired = true; refresh(); }, loadTimeout);
      } else if (!waiting) {
        stopTimer();
        requested = false;
        expired = false;
      }

      const open = phase !== 'closed';
      if (list) toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = list && open ? '收起解析' : '展示解析';
      toggle.disabled = waiting && !expired && (list || requested);
      standalone.hidden = phase !== 'ready';
      retry.hidden = phase !== 'restricted';
      const message = phase === 'restricted' && afterReload
        ? '刷新后仍显示原站限制提示，请检查当前登录和会员状态。'
        : waiting && expired
          ? '解析未加载完成。可收起后再展开，或刷新页面。'
          : waiting && (list || requested) ? '正在加载解析…' : '';
      if (status.textContent !== message) status.textContent = message;
      tools.hidden = !message && standalone.hidden && retry.hidden;
    }

    function activate(resume = false) {
      afterReload = resume;
      if (!list) {
        requested = true;
        refresh();
        (tools.hidden ? panel : tools).scrollIntoView({ block: 'start' });
        return;
      }
      if (!visible(panel)) {
        if (requested && !expired) return;
        expired = false;
        requested = true;
        stem.click();
      } else if (!resume) {
        requested = false;
        stem.click();
      }
      refresh();
      if (resume) stem.scrollIntoView({ block: 'start' });
    }

    const observer = new MutationObserver(records => {
      if (records.some(record => record.type !== 'attributes' || record.target === panel)) refresh();
    });
    observer.observe(panel, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    panel.addEventListener('load', refresh, true);
    panel.addEventListener('error', refresh, true);
    refresh();

    return {
      panel, toggle,
      updateStyle() { for (const part of styled) stylePart(part); },
      resume() {
        if (retryTarget !== key) return;
        retryTarget = null;
        clearTimeout(retryTimer);
        activate(true);
      },
      dispose() {
        observer.disconnect();
        stopTimer();
        panel.removeEventListener('load', refresh, true);
        panel.removeEventListener('error', refresh, true);
        for (const part of styled) part.classList.remove('mgq-body', 'mgq-answer-body', 'mgq-answer-image');
        toggle.remove();
        tools.remove();
      }
    };
  }

  globalThis.MathGaoAnswers = { detailStemSelector, locate, create, inspect, isImageSection };
})();
