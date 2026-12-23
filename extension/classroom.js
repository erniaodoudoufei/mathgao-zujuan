(() => {
  const { origin, key, validId, readId, readState, questionUrl, similarityUrl, isClassroomSimilarity } = MathGaoClassroomModel;
  const { detailStemSelector } = MathGaoAnswers;
  const previews = MathGaoClassroomPreview;
  const settingsApi = MathGaoSettings;
  const teachingId = readId(location.href, true);
  const inClassroomSimilarity = window.parent !== window && isClassroomSimilarity(location);
  const retryKey = 'mathgaoClassroomAnswerRetry';
  const launcherSideKey = 'mathgaoClassroomLauncherSide';
  const controlStyles = `
    button{font:inherit;cursor:pointer;border:1px solid #c9d8e6;border-radius:6px;color:#315c78;background:#f6faff;padding:5px 10px}
    button:hover{background:#e9f3ff} button:focus-visible{outline:2px solid #508fc5;outline-offset:2px} button:disabled{opacity:.55;cursor:default}
  `;
  let state = readState();
  let placeLauncher;
  let placeSidebar;
  let renderQueue;
  let renderQueueTheme;
  let renderNavigation;
  let theme = settingsApi.defaults;

  function button(text, action, className = '') {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = className;
    control.textContent = text;
    control.addEventListener('click', event => {
      event.stopPropagation();
      action(control);
    });
    return control;
  }

  async function send(action, payload = {}) {
    const result = await chrome.runtime.sendMessage({ type: `classroom:${action}`, ...payload });
    if (!result?.ok) throw new Error(result?.error || '课堂题单暂时无法使用，请刷新页面。');
    return result.value;
  }

  function updateAdd(control) {
    const added = state.items.some(item => item.id === control.dataset.mgqAdd);
    const enter = control.hasAttribute('data-mgq-enter');
    const label = enter ? (added ? '进入讲题' : '加入并进入讲题') : (added ? '已加入' : '加入课堂题单');
    if (control.textContent !== label) control.textContent = label;
    control.disabled = control.hasAttribute('data-mgq-adding') || (added && !enter);
    control.title = added && !enter ? '已在课堂题单中' : '';
  }

  function addButton(question, className, enter = false) {
    if (enter && !inClassroomSimilarity) return null;
    const detail = question.matches(detailStemSelector);
    const id = detail ? readId(location.href) : /^quesdiv(\d+)$/.exec(question.parentElement.id)?.[1];
    if (!id) return null;

    const control = button('', async () => {
      control.dataset.mgqAdding = '';
      control.disabled = true;
      try {
        const text = question.innerText.trim();
        const title = (detail ? text : text.replace(/^\d+\s*[.．、]\s*/, '')).replace(/\s+/g, ' ').slice(0, 100);
        await send('add', { id, title, preview: previews.snapshot(question) });
        if (enter) window.parent.postMessage({ type: 'mathgao:similarityTeach', id }, origin);
        delete control.dataset.mgqAdding;
        updateAdd(control);
      } catch (error) {
        delete control.dataset.mgqAdding;
        control.disabled = false;
        control.textContent = '加入失败，重试';
        control.title = error.message;
      }
    }, className);
    control.dataset.mgqAdd = id;
    if (enter) control.dataset.mgqEnter = '';
    updateAdd(control);
    return control;
  }

  function receive(value) {
    state = readState(value);
    for (const control of document.querySelectorAll('[data-mgq-add]')) updateAdd(control);
    const preview = document.querySelector('[data-mgq-preview]')?.shadowRoot;
    for (const control of preview?.querySelectorAll('[data-mgq-add]') || []) updateAdd(control);
    renderQueue?.();
    renderNavigation?.();
  }

  let changed = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[key]) return;
    changed = true;
    receive(changes[key].newValue);
  });
  chrome.storage.local.get(key).then(result => {
    if (!changed) receive(result[key]);
  }).catch(() => {});

  function updateTheme(value) {
    theme = value;
    renderQueueTheme?.();
  }

  function createLauncher(open) {
    const host = document.createElement('div');
    host.dataset.mgqClassroomLauncher = '';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{all:initial!important;display:block!important;font:13px/1.5 "Noto Sans SC","Microsoft YaHei",sans-serif!important}
      ${controlStyles}
      .row{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;padding:6px 0;min-width:0}
      .row[data-side="left"]{justify-content:flex-start}
      .move{min-width:32px;font-weight:700;padding-inline:6px}
    </style><div class="row"></div>`;
    const row = root.querySelector('.row');
    const launch = button('', open);
    launch.setAttribute('aria-haspopup', 'dialog');
    let side = 'right';
    let saving = false;
    let changed = false;
    const move = button('↔', async () => {
      if (saving) return;
      saving = true;
      try {
        await readSide;
        const next = side === 'right' ? 'left' : 'right';
        await chrome.storage.local.set({ [launcherSideKey]: next });
      } catch {
        move.title = '位置保存失败，请重试';
      } finally {
        saving = false;
      }
    }, 'move');
    row.append(launch, move);

    function updateSide(value) {
      side = value === 'left' ? 'left' : 'right';
      row.dataset.side = side;
      move.title = side === 'right' ? '将题单移到筛选区左侧' : '将题单移到筛选区右侧';
      move.setAttribute('aria-label', move.title);
    }

    updateSide(side);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[launcherSideKey]) return;
      changed = true;
      updateSide(changes[launcherSideKey].newValue);
    });
    const readSide = chrome.storage.local.get(launcherSideKey).then(data => {
      if (!changed) updateSide(data[launcherSideKey]);
    }).catch(() => {});

    placeLauncher = () => {
      const anchors = document.querySelectorAll('section.selects-box, section.topic-ctrl-bar');
      const anchor = Array.from(anchors).find(candidate => candidate.getClientRects().length > 0);
      if (!anchor) host.remove();
      else if (anchor.nextElementSibling !== host) anchor.after(host);
    };
    return launch;
  }

  function createSidebar(open) {
    function sidebarButton(label, symbol, action) {
      const control = button(label, action, 'mgq-side-action');
      const icon = document.createElement('span');
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = symbol;
      control.prepend(icon);
      return control;
    }

    const queue = sidebarButton('题单', '≡', open);
    queue.setAttribute('aria-haspopup', 'dialog');
    const teach = sidebarButton('讲题', '▶', async control => {
      const id = state.currentId;
      if (!state.items.some(item => item.id === id)) return open(control);
      control.disabled = true;
      try {
        await send('open', { id, view: 'teaching' });
      } catch (error) {
        open(control, error.message);
      } finally {
        control.disabled = false;
      }
    });
    const bottom = sidebarButton('底部', '↓', () => {
      const scroll = document.scrollingElement;
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      if (scroll) scroll.scrollTo({ top: scroll.scrollHeight, behavior });
    });

    placeSidebar = () => {
      const top = document.querySelector('.fixed-nav .help-nav > .gotop-btn');
      if (!top) {
        queue.remove();
        teach.remove();
        bottom.remove();
      } else if (top.nextElementSibling !== queue || queue.nextElementSibling !== teach || teach.nextElementSibling !== bottom) {
        top.after(queue, teach, bottom);
      }
    };
    return { queue, teach };
  }

  function mountSimilarity(root, onTeach) {
    const dialog = document.createElement('dialog');
    dialog.className = 'similarity';
    dialog.setAttribute('aria-labelledby', 'similarity-title');
    dialog.innerHTML = `<header><h2 id="similarity-title">相似题</h2><button type="button" aria-label="关闭相似题">关闭</button></header>
      <p class="status" role="status"></p><div class="similarity-results"></div>`;
    const close = dialog.querySelector('button');
    const status = dialog.querySelector('.status');
    const results = dialog.querySelector('.similarity-results');
    let frame;
    let opener;
    let entering = false;

    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      dialog.remove();
      results.replaceChildren();
      frame = null;
      opener?.focus({ preventScroll: true });
    });

    window.addEventListener('message', async event => {
      if (!dialog.open || event.origin !== origin || event.source !== frame?.contentWindow) return;
      if (event.data?.type === 'mathgao:similarityClose') {
        dialog.close();
        return;
      }
      const id = event.data?.id;
      if (entering || event.data?.type !== 'mathgao:similarityTeach' || !validId(id)) return;
      entering = true;
      status.textContent = '';
      try {
        await onTeach(id);
      } catch (error) {
        if (dialog.open) status.textContent = error.message;
      } finally {
        entering = false;
      }
    });

    return {
      open(id, control) {
        if (dialog.open || !validId(id)) return;
        opener = control;
        status.textContent = '';
        frame = document.createElement('iframe');
        frame.title = '组卷网相似题结果';
        frame.src = similarityUrl(id);
        results.replaceChildren(frame);
        root.append(dialog);
        dialog.showModal();
      },
      close() { dialog.close(); }
    };
  }

  function mountQueue(questionStyles) {
    const host = document.createElement('div');
    host.dataset.mgqClassroomList = '';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{all:initial!important;font:14px/1.5 "Noto Sans SC","Microsoft YaHei",sans-serif!important;color:#203645!important}
      *{box-sizing:border-box}
      ${controlStyles}
      dialog{width:min(1040px,calc(100% - 24px));max-height:88vh;padding:0;border:1px solid #c9d8e6;border-radius:10px;color:inherit;background:#fff;overflow:hidden}
      dialog[open]{display:flex;flex-direction:column}
      dialog::backdrop{background:#162b3b65} header,.footer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 20px;flex:none;background:#fff}
      header{border-bottom:1px solid #dbe2e8}.footer{border-top:1px solid #dbe2e8}
      h2{font-size:18px;margin:0}.body{min-height:0;overflow:auto;overscroll-behavior:contain;padding:16px;background:var(--page-background)}
      ol{list-style:none;padding:0;margin:0;display:grid;gap:12px}li{min-width:0;padding:12px 16px;border:1px solid #c9d8e6;border-radius:8px;background:var(--paper-background)}
      li[aria-current]{border-color:#508fc5;box-shadow:inset 3px 0 #508fc5}
      .ordinal{font-weight:700;margin:0 0 6px;color:#315c78}.title{overflow-wrap:anywhere}
      .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
      .status:empty,.load-note:empty{display:none}.status{margin:0;padding:0 20px 10px;color:#8a3e26}.load-note{margin:6px 0 0;color:#526575}.empty{color:#526575;margin:8px}
      .similarity{width:min(1120px,calc(100% - 24px));height:min(900px,88vh)}
      .similarity .status{padding-block:8px}.similarity-results{flex:1;min-height:0}
      .similarity iframe{display:block;width:100%;height:100%;border:0}
      ${questionStyles}
      .question{display:flow-root;overflow-x:auto}.question bk:empty{display:inline-block;width:3em;border-bottom:1px solid currentColor}
      .question :where(p,blockquote){margin-block:.35em}
      @media(max-width:600px){.body{padding:10px}li{padding:10px}.question :where(td,th){padding:4px}}
      [hidden]{display:none!important}
    </style><dialog aria-labelledby="title"><header><h2 id="title">课堂题单</h2><button type="button" class="close">关闭</button></header>
    <div class="body"><ol></ol><p class="empty">还没有选题。在题目旁点击「加入课堂题单」。</p></div>
    <div class="footer"><span class="count"></span><button type="button" class="clear">清空题单</button></div><p class="status" role="status"></p></dialog>`;
    const dialog = root.querySelector('dialog');
    const list = root.querySelector('ol');
    const status = root.querySelector('.status');
    const clear = root.querySelector('.clear');
    const rows = new Map();
    const launch = teachingId ? null : createLauncher(open);
    const sidebar = teachingId ? null : createSidebar(open);
    const similar = mountSimilarity(root, async id => {
      await send('open', { id, view: 'teaching' });
      similar.close();
      dialog.close();
    });
    let busy = false;
    let confirmClear = false;
    let opener;
    let batch;
    function open(control, message = '') {
      if (dialog.open) return;
      const active = document.activeElement;
      opener = control || active?.shadowRoot?.activeElement || active;
      status.textContent = message;
      batch?.controller.abort();
      batch = { controller: new AbortController(), active: 0 };
      for (const row of rows.values()) row.phase = '';
      dialog.showModal();
      render();
    }

    chrome.runtime.onMessage.addListener((message, sender, respond) => {
      if (sender.id !== chrome.runtime.id) return;
      if (message.type === 'classroom:openQueue') open();
      else if (message.type !== 'classroom:queueAvailable') return;
      respond(true);
    });

    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      similar.close();
      batch?.controller.abort();
      batch = null;
      confirmClear = false;
      opener?.focus({ preventScroll: true });
    });
    root.querySelector('.close').addEventListener('click', () => dialog.close());
    clear.addEventListener('click', () => {
      if (!confirmClear) {
        confirmClear = true;
        render();
        return;
      }
      confirmClear = false;
      operate('clear');
    });

    async function operate(action, payload) {
      if (busy) return;
      busy = true;
      status.textContent = '';
      try {
        await send(action, payload);
        if (action === 'open') dialog.close();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        busy = false;
        render();
      }
    }

    function createRow(id) {
      const element = document.createElement('li');
      const ordinal = document.createElement('div');
      ordinal.className = 'ordinal';
      const content = document.createElement('div');
      content.className = 'title';
      const note = document.createElement('p');
      note.className = 'load-note';
      const actions = document.createElement('div');
      actions.className = 'actions';
      const retry = button('重试题面', () => {
        const item = state.items.find(candidate => candidate.id === id);
        if (!item) return;
        if (row.imageFailed) {
          row.markup = null;
          renderRow(row, item);
        }
        row.phase = '';
        pump();
      });
      retry.hidden = true;
      actions.append(
        button('进入讲题', () => operate('open', { id, view: 'teaching' })),
        button('看解析', () => operate('open', { id, view: 'answer' })),
        button('相似题', control => similar.open(id, control)),
        button('移除', () => operate('remove', { id })),
        retry
      );
      element.append(ordinal, content, note, actions);
      const row = { id, element, ordinal, content, note, retry, phase: '', imageFailed: false };
      return row;
    }

    function renderRow(row, item) {
      const markup = item.preview || row.localPreview;
      if (markup && markup !== row.markup) {
        row.markup = markup;
        row.imageFailed = false;
        const question = previews.restore(markup);
        row.content.replaceChildren(question);
        for (const image of question.querySelectorAll('img')) {
          image.addEventListener('error', () => {
            if (!row.content.contains(image)) return;
            row.imageFailed = true;
            renderRowStatus(row);
          }, { once: true });
        }
      } else if (!markup) {
        const title = item.title || `题号 ${item.id}`;
        if (row.content.textContent !== title) row.content.textContent = title;
      }
      renderRowStatus(row);
    }

    function renderRowStatus(row) {
      const messages = { failed: '题面暂时无法加载。', unsaved: '题面已显示，暂时无法保存。' };
      const pending = row.markup ? '' : '正在补齐题面…';
      row.note.textContent = messages[row.phase] || (row.imageFailed ? '部分原图暂时无法加载。' : pending);
      row.retry.hidden = !row.imageFailed && !messages[row.phase];
    }

    async function hydrate(job, row, item, source) {
      const { signal } = job.controller;
      row.phase = 'loading';
      job.active += 1;
      renderRowStatus(row);
      try {
        const markup = row.localPreview || previews.snapshot(source) || await previews.load(item.id, signal);
        if (signal.aborted || rows.get(item.id) !== row) return;
        if (!markup) {
          row.phase = 'failed';
          return;
        }
        row.localPreview = markup;
        renderRow(row, item);
        await send('preview', { id: item.id, preview: markup });
        if (!signal.aborted) row.phase = 'done';
      } catch {
        if (!signal.aborted) row.phase = row.localPreview ? 'unsaved' : 'failed';
      } finally {
        job.active -= 1;
        if (batch === job) {
          renderRowStatus(row);
          pump();
        }
      }
    }

    function pump() {
      if (!dialog.open || !batch || batch.active >= 2) return;
      const waiting = state.items.filter(item => !item.preview && rows.get(item.id)?.phase === '');
      const available = waiting.map(item => ({ item, source: previews.currentQuestion(item.id) }));
      available.sort((a, b) => Number(Boolean(b.source)) - Number(Boolean(a.source)));
      for (const { item, source } of available.slice(0, 2 - batch.active)) hydrate(batch, rows.get(item.id), item, source);
    }

    function render() {
      if (launch) {
        launch.textContent = `题单（${state.items.length}）`;
        launch.setAttribute('aria-label', `课堂题单（${state.items.length}）`);
      }
      if (sidebar) {
        sidebar.queue.title = `课堂题单（${state.items.length}）`;
        sidebar.queue.setAttribute('aria-label', sidebar.queue.title);
        const index = state.items.findIndex(item => item.id === state.currentId);
        sidebar.teach.title = index < 0 ? '从课堂题单选一道题开始讲' : `继续讲第 ${index + 1} 题`;
      }
      if (!dialog.open) return;
      const active = root.activeElement;
      const ids = new Set(state.items.map(item => item.id));
      for (const [id, row] of rows) {
        if (ids.has(id)) continue;
        if (row.element.contains(active)) root.querySelector('.close').focus({ preventScroll: true });
        row.element.remove();
        rows.delete(id);
      }
      for (const [index, item] of state.items.entries()) {
        const row = rows.get(item.id) || createRow(item.id);
        if (!rows.has(item.id)) rows.set(item.id, row);
        if (list.children[index] !== row.element) list.insertBefore(row.element, list.children[index] || null);
        const ordinal = `第 ${index + 1} 题`;
        if (row.ordinal.textContent !== ordinal) row.ordinal.textContent = ordinal;
        if (item.id === state.currentId) row.element.setAttribute('aria-current', 'true');
        else row.element.removeAttribute('aria-current');
        renderRow(row, item);
      }
      root.querySelector('.empty').hidden = Boolean(state.items.length);
      root.querySelector('.count').textContent = `共 ${state.items.length} 题`;
      clear.disabled = !state.items.length;
      clear.textContent = confirmClear ? '确认清空' : '清空题单';
      pump();
    }

    renderQueue = render;
    renderQueueTheme = () => {
      const background = settingsApi.backgrounds[theme.background];
      host.style.setProperty('--page-background', background.page);
      host.style.setProperty('--paper-background', background.paper);
      host.style.setProperty('--font-family', settingsApi.fonts[theme.font].family);
      host.style.setProperty('--font-size', `${theme.fontSize}px`);
      host.style.setProperty('--line-height', theme.lineHeight);
      host.style.setProperty('--ink', settingsApi.inks[theme.ink].color);
    };
    document.body.append(host);
    renderQueueTheme();
    render();
    return open;
  }

  function waitFor(read, signal) {
    return new Promise(resolve => {
      if (signal?.aborted) return resolve(null);
      const ready = read();
      if (ready) return resolve(ready);
      const interval = setInterval(() => {
        const result = read();
        if (result) finish(result);
      }, 150);
      const timer = setTimeout(() => finish(null), 12000);
      const abort = () => finish(null);
      signal?.addEventListener('abort', abort, { once: true });
      function finish(result) {
        clearInterval(interval);
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        resolve(result);
      }
    });
  }

  async function mountTeaching({ getQuestion, questionContent, questionStyles, answerContent, showPreview, answers }) {
    const openQueue = mountQueue(questionStyles);
    const navigation = document.createElement('div');
    navigation.className = 'classroom-controls';
    const progress = document.createElement('span');
    progress.setAttribute('role', 'status');
    const previous = button('上一题', () => move(-1));
    const next = button('下一题', () => move(1));
    const analysis = button('展示解析', toggleAnswer);
    const queue = button('课堂题单', openQueue);
    const back = button('返回选题', leave);
    navigation.append(progress, previous, next, analysis, queue, back);
    let moving = false;
    let leaving = false;
    let question;
    let renderedPreview;
    let request;
    let answerOpen = false;
    let useInitialView = true;

    const paper = document.createElement('div');
    const stem = document.createElement('div');
    const response = document.createElement('section');
    response.className = 'classroom-answer';
    response.hidden = true;
    const feedback = document.createElement('p');
    feedback.className = 'classroom-status';
    feedback.setAttribute('role', 'status');
    stem.setAttribute('aria-busy', 'true');
    stem.textContent = '正在打开原题…';
    paper.append(stem, response, feedback);
    showPreview(() => paper, null, '课堂讲题', { controls: navigation, exitLabel: '返回选题页 Esc', onExit: leave });

    // Keep the native page out of the focus order while retaining its layout for measurements.
    const muteSource = () => {
      for (const element of document.body.children) {
        if (!element.matches('[data-mgq-preview], [data-mgq-classroom-list]')) element.inert = true;
      }
    };
    muteSource();
    new MutationObserver(muteSource).observe(document.body, { childList: true });

    function renderControls() {
      const index = state.items.findIndex(item => item.id === teachingId);
      const markup = state.items[index]?.preview;
      if (!question && markup && markup !== renderedPreview) {
        const savedQuestion = previews.restore(markup);
        if (savedQuestion.hasChildNodes()) {
          stem.replaceChildren(savedQuestion);
          stem.removeAttribute('aria-busy');
          renderedPreview = markup;
        }
      }
      progress.textContent = index < 0 ? `题号 ${teachingId}` : `第 ${index + 1} / ${state.items.length} 题`;
      previous.disabled = moving || index <= 0;
      next.disabled = moving || index < 0 || index === state.items.length - 1;
      analysis.disabled = !question;
      analysis.textContent = answerOpen ? '收起解析' : '展示解析';
      analysis.setAttribute('aria-expanded', String(answerOpen));
    }

    async function move(offset) {
      const index = state.items.findIndex(item => item.id === teachingId);
      const target = index >= 0 && state.items[index + offset];
      if (moving || !target) return;
      moving = true;
      hideAnswer();
      try {
        await send('open', { id: target.id, view: 'teaching' });
      } catch (error) {
        feedback.textContent = error.message;
        moving = false;
        renderControls();
      }
    }

    function leave() {
      if (leaving) return;
      leaving = true;
      hideAnswer();
      send('return').catch(error => { feedback.textContent = error.message; }).finally(() => { leaving = false; });
    }

    function originalLink() {
      const link = document.createElement('a');
      link.href = questionUrl(teachingId);
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = '打开原站详情';
      return link;
    }

    function hideAnswer() {
      useInitialView = false;
      request?.abort();
      answerOpen = false;
      response.hidden = true;
      response.replaceChildren();
      renderControls();
    }

    function toggleAnswer() {
      if (answerOpen) {
        hideAnswer();
        stem.scrollIntoView({ block: 'start' });
      } else showAnswer();
    }

    function showView(view) {
      if (view === 'teaching') {
        paper.closest('.workspace').scrollTop = 0;
        showAnswer({ scroll: false });
      } else if (view === 'answer') {
        showAnswer();
      } else {
        hideAnswer();
        stem.scrollIntoView({ block: 'start' });
      }
    }

    chrome.runtime.onMessage.addListener((message, sender, respond) => {
      if (message.type !== 'classroom:view' || sender.id !== chrome.runtime.id || message.id !== teachingId || !question) return;
      showView(message.view);
      respond(true);
    });

    function useRetry() {
      try {
        const saved = JSON.parse(sessionStorage.getItem(retryKey));
        sessionStorage.removeItem(retryKey);
        return saved?.id === teachingId && saved.expires > Date.now() ? saved : null;
      } catch { return null; }
    }

    async function showAnswer({ afterRetry = false, scroll = true } = {}) {
      if (answerOpen) {
        if (scroll) response.scrollIntoView({ block: 'start' });
        return;
      }
      useInitialView = false;
      answerOpen = true;
      request = new AbortController();
      const { signal } = request;
      const message = document.createElement('p');
      message.className = 'classroom-status';
      message.setAttribute('role', 'status');
      message.textContent = '正在加载解析…';
      response.replaceChildren(message);
      response.hidden = false;
      renderControls();
      if (scroll) response.scrollIntoView({ block: 'start' });
      const result = await waitFor(() => {
        const source = answers.locate(question);
        if (!source) return null;
        for (const image of source.panel.querySelectorAll('img[loading="lazy"]')) image.loading = 'eager';
        const result = answers.inspect(source);
        return ['ready', 'restricted'].includes(result.phase) ? result : null;
      }, signal);
      if (signal.aborted) return;
      if (result?.phase === 'ready') {
        response.replaceChildren(answerContent(result.parts));
        return;
      }
      message.textContent = result?.phase === 'restricted'
        ? (afterRetry ? '刷新后原站仍提示访问受限，请检查登录和会员状态。' : '原站提示当前登录或会员状态无法查看解析。')
        : '原站解析未加载完成。';
      response.append(button('刷新并重试', () => {
        try {
          sessionStorage.setItem(retryKey, JSON.stringify({ id: teachingId, expires: Date.now() + 120000, scroll }));
          location.reload();
        } catch { message.textContent = '请按 F5 刷新，再点击「展示解析」。'; }
      }), originalLink());
    }

    // A restored page should never show an answer from the prior visit automatically.
    window.addEventListener('pagehide', hideAnswer);
    renderNavigation = renderControls;
    renderControls();
    const initialView = send('ready').catch(() => null);
    const retry = useRetry();
    question = await waitFor(getQuestion);
    stem.removeAttribute('aria-busy');
    if (question) {
      stem.replaceChildren(questionContent(question));
      if (!state.items.find(item => item.id === teachingId)?.preview) {
        const markup = previews.snapshot(question);
        if (markup) send('preview', { id: teachingId, preview: markup }).catch(() => {});
      }
      renderControls();
      const view = await initialView;
      if (useInitialView) {
        if (retry) showAnswer({ afterRetry: true, scroll: retry.scroll });
        else if (view === 'teaching' || view === 'answer') showView(view);
      }
    } else {
      if (!renderedPreview) stem.textContent = '暂时无法加载原站题面。';
      feedback.textContent = '原站解析暂不可用。';
      feedback.append(button('重新加载', () => location.reload()), originalLink());
    }
  }

  globalThis.MathGaoClassroom = {
    teachingId, addButton, mountQueue, mountTeaching, updateTheme,
    updateLaunchers() {
      placeLauncher?.();
      placeSidebar?.();
    }
  };
})();
