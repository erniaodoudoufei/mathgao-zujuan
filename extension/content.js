(() => {
  if (document.documentElement.hasAttribute('data-mgq-installed')) return;
  document.documentElement.setAttribute('data-mgq-installed', '');
  const api = MathGaoSettings;
  const answers = globalThis.MathGaoAnswers;
  const classroom = globalThis.MathGaoClassroom;
  const jyeooCard = '#pageArea .QUES_LI > fieldset.quesborder';
  const selector = `.quest-cnt, .quesdiv > .exam-item__cnt, ${jyeooCard}`;
  const omittedContent = 'script,style,link,iframe,object,embed,button,input,textarea,select,.mgq-launch';
  const omittedAnswers = '.exam-item__opt,.answer,.analysis';
  const questionStyles = `
    .question{font-family:var(--font-family)!important;font-size:var(--font-size)!important;line-height:var(--line-height)!important;color:var(--ink)!important;overflow-wrap:anywhere}
    .question :where(span,p,div,td,th,a,li,b,strong,em,i,u,font,label){font-size:inherit!important;line-height:inherit!important;color:inherit!important}
    .question :where(span,p,div,td,th,a,li,b,strong,u,font,label){font-family:inherit!important}
    .question :where(span,p,div,td,th){background-color:transparent!important}
    .question :where(i,em){font-family:"Times New Roman",serif!important}
    .question :where(sup,sub){font-size:.72em!important;line-height:0!important}
    .question img{max-width:100%;height:auto!important;object-fit:contain}
    .question img[data-mgq-formula]{width:var(--mgq-image-width)!important;vertical-align:middle!important}
    .question table{border-collapse:collapse;max-width:100%;font-size:inherit!important;line-height:inherit!important}
    .question td,.question th{padding:6px 10px}.question [hidden]{display:none!important}
  `;
  const questions = new Map();
  const measurements = new WeakMap();
  let settings = { ...api.defaults };
  let preview = null;
  let scheduled = false;
  const formula = image => /\/Upload\/formula\//i.test(image.getAttribute('src') || image.getAttribute('data-src') || '');
  const visible = element => !element.closest('[hidden]') && getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden';
  const visiblePart = element => element.getClientRects().length > 0 && visible(element);

  function questionParts(question) {
    if (!visiblePart(question) || question.closest('.exam-item__opt, .answer, .analysis')) return [];
    if (!question.matches(jyeooCard)) return [question];

    const stem = question.querySelector(':scope > .pt1');
    if (!stem || !visiblePart(stem)) return [];
    const options = question.querySelector(':scope > .pt2');
    return options && visiblePart(options) ? [stem, options] : [stem];
  }

  function measure(body) {
    // Temporarily remove our class to measure the site's original font and image sizes.
    const applied = body.classList.contains('mgq-body');
    body.classList.remove('mgq-body');
    for (const image of body.querySelectorAll('img')) {
      if (!formula(image) || measurements.has(image)) continue;
      const size = parseFloat(getComputedStyle(image.parentElement).fontSize) || 14;
      const width = image.getBoundingClientRect().width || image.naturalWidth;
      if (width > 0 && image.complete) {
        measurements.set(image, { emWidth: width / size });
        image.dataset.mgqFormula = '';
        image.style.setProperty('--mgq-image-width', `${width / size}em`);
      } else if (!image.dataset.mgqWaiting) {
        image.dataset.mgqWaiting = '';
        image.addEventListener('load', () => { delete image.dataset.mgqWaiting; measure(body); apply(body); }, { once: true });
      }
    }
    if (applied) body.classList.add('mgq-body');
  }

  function apply(body) {
    body.style.setProperty('--mgq-font-size', `${settings.fontSize}px`);
    body.style.setProperty('--mgq-line-height', settings.lineHeight);
    body.style.setProperty('--mgq-font-family', api.fonts[settings.font].family);
    body.style.setProperty('--mgq-ink', api.inks[settings.ink].color);
    body.style.setProperty('--mgq-paper', api.backgrounds[settings.background].paper);
    body.style.setProperty('--mgq-math-zoom', settings.fontSize / 14);
    body.classList.toggle('mgq-body', settings.enabled);
  }

  function applyPageTheme() {
    const root = document.documentElement;
    root.classList.toggle('mgq-page', settings.enabled && questions.size > 0);
    root.style.setProperty('--mgq-page', api.backgrounds[settings.background].page);
    root.style.setProperty('--mgq-paper', api.backgrounds[settings.background].paper);
  }

  function questionPreviewButton(question) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'mgq-launch';
    control.textContent = '单题展示';
    control.addEventListener('click', event => {
      event.stopPropagation();
      openQuestionPreview(question, control);
    });
    return control;
  }

  function isListQuestion(question) {
    return question.matches('.quesdiv > .exam-item__cnt') &&
      !(answers && question.matches(answers.detailStemSelector));
  }

  function scan() {
    scheduled = false;
    classroom?.updateLaunchers();
    const current = new Set();
    for (const question of document.querySelectorAll(selector)) {
      const parts = questionParts(question);
      if (!parts.length) continue;
      current.add(question);
      for (const part of parts) {
        measure(part);
        apply(part);
      }
      const surface = question.closest('.quesroot, fieldset.quesborder');
      surface?.classList.add('mgq-surface');

      const previous = questions.get(question);
      const listQuestion = isListQuestion(question);
      const button = previous?.button || questionPreviewButton(question);
      const source = answers?.locate(question);
      let analysis = previous?.analysis;
      let actions = button;
      const add = previous ? previous.add : classroom?.addButton(question, 'mgq-launch');
      const enter = previous ? previous.enter : classroom?.addButton(question, 'mgq-launch', true);
      if (analysis && analysis.panel !== source?.panel) {
        analysis.dispose();
        analysis = null;
      }
      if (source && !analysis) {
        analysis = answers.create(question, source, {
          stylePart(part) { measure(part); apply(part); },
          openPreview: openAnswerPreview
        });
      }
      if (listQuestion || analysis || add || enter) {
        actions = previous?.actions?.classList.contains('mgq-question-actions')
          ? previous.actions : document.createElement('div');
        actions.className = listQuestion ? 'mgq-question-actions mgq-list-actions' : 'mgq-question-actions';
        const controls = [button, analysis?.toggle, add, enter].filter(Boolean);
        if (actions.children.length !== controls.length || controls.some((control, index) => actions.children[index] !== control)) {
          actions.replaceChildren(...controls);
        }
      }
      if (previous?.actions !== actions) previous?.actions?.remove();
      if (actions && question.nextElementSibling !== actions) question.after(actions);
      for (const part of previous?.parts || []) {
        if (!parts.includes(part)) part.classList.remove('mgq-body');
      }
      questions.set(question, { button, parts, actions, analysis, add, enter });
      analysis?.resume();
    }

    for (const [question, { actions, parts, analysis }] of questions) {
      if (current.has(question)) continue;
      analysis?.dispose();
      actions?.remove();
      for (const part of parts) part.classList.remove('mgq-body');
      questions.delete(question);
    }
    applyPageTheme();
  }

  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(scan, 50);
  }

  function copyContent(body, excluded = omittedAnswers) {
    const clone = body.cloneNode(true);
    const originals = [body, ...body.querySelectorAll('*')];
    const copies = [clone, ...clone.querySelectorAll('*')];
    for (let i = copies.length - 1; i >= 0; i--) {
      const el = copies[i];
      const source = originals[i];
      if (i > 0 && (!visible(source) || source.matches(omittedContent) || (excluded && source.matches(excluded)))) {
        el.remove(); continue;
      }
      for (const attr of Array.from(el.attributes)) {
        if (/^on/i.test(attr.name) || ['id','contenteditable','autofocus'].includes(attr.name)) el.removeAttribute(attr.name);
      }
      if (el.tagName === 'A') { el.removeAttribute('href'); el.removeAttribute('target'); }
      if (el.tagName === 'IMG') {
        el.src = source.currentSrc || source.src;
        el.loading = 'eager';
        el.removeAttribute('srcset');
        const baseline = measurements.get(source);
        if (baseline) {
          el.dataset.mgqFormula = '';
          el.style.setProperty('--mgq-image-width', `${baseline.emWidth}em`);
        }
      }
    }
    clone.removeAttribute('style');
    return clone;
  }

  function copyQuestion(body) {
    const clone = copyContent(body);
    if (isListQuestion(body)) {
      // The list number precedes the stem as a text node.
      for (const node of clone.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
          node.textContent = node.textContent.replace(/^\s*\d+\s*[.．、]\s*/, '');
          break;
        }
        if (node.nodeType === Node.ELEMENT_NODE) break;
      }
    }
    clone.className = 'question';
    return clone;
  }

  function copyJyeooQuestion(parts, host) {
    const [stem, options] = parts;
    const content = document.createElement('div');
    content.className = 'question mgq-jye-question';
    const omit = `.qseq,.ques-source,.ques-report,.pt6,${omittedAnswers}`;
    const copiedStem = copyContent(stem, omit);
    copiedStem.className = 'mgq-jye-stem';
    content.append(copiedStem);

    if (options) {
      const copiedOptions = copyContent(options, omit);
      copiedOptions.className = 'mgq-jye-options';
      for (const label of copiedOptions.querySelectorAll('.selectoption label')) {
        label.classList.remove('s', 'sh');
      }

      const optionTable = copiedOptions.querySelector(':scope > table.ques');
      const cells = optionTable ? Array.from(optionTable.rows).flatMap(row => Array.from(row.cells)) : [];
      if (cells.length && cells.every(cell => cell.classList.contains('selectoption'))) {
        const grid = document.createElement('div');
        grid.className = 'mgq-jye-choices';
        for (const cell of cells) {
          const choice = document.createElement('div');
          choice.append(...cell.childNodes);
          grid.append(choice);
        }
        optionTable.replaceWith(grid);
      }
      content.append(copiedOptions);
    }

    // Keep MathJye in the light DOM so the site's glyph fonts and layout rules still apply.
    const formulas = content.querySelectorAll('.MathJye:not(.MathJye .MathJye)');
    for (const [index, formula] of formulas.entries()) {
      const slot = document.createElement('slot');
      slot.name = `mgq-formula-${index}`;
      formula.slot = slot.name;
      formula.replaceWith(slot);
      host.append(formula);
    }
    return content;
  }

  function openQuestionPreview(question, trigger) {
    const parts = questionParts(question);
    if (!parts.length) return;
    for (const part of parts) measure(part);
    showPreview(host => question.matches(jyeooCard) ? copyJyeooQuestion(parts, host) : copyQuestion(question), trigger, '单题展示', {
      controls: classroom?.addButton(question)
    });
  }

  function answerContent(parts) {
    const content = document.createElement('div');
    content.className = 'question mgq-answer-preview';
    for (const part of parts) {
      measure(part);
      const copy = copyContent(part, '.copyright-msg,.knowledges,.mgq-answer-tools');
      copy.className = answers.isImageSection(part) ? 'mgq-answer-section mgq-answer-image' : 'mgq-answer-section';
      content.append(copy);
    }
    return content;
  }

  function openAnswerPreview(parts, trigger) {
    showPreview(() => answerContent(parts), trigger, '解析展示');
  }

  function showPreview(makeContent, trigger, title, { controls, exitLabel = '关闭 Esc', onExit } = {}) {
    if (preview) preview.close();
    const host = document.createElement('div');
    host.dataset.mgqPreview = '';
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;color:#151515;font-size:14px;line-height:1.5}
      *{box-sizing:border-box}button,input{font:inherit}button{cursor:pointer}button:focus-visible,input:focus-visible{outline:3px solid #508fc5;outline-offset:3px}
      .backdrop{position:absolute;inset:0;background:var(--page-background);display:flex;flex-direction:column}
      .toolbar{flex:none;display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;padding:12px 20px;background:white;border-bottom:1px solid #dbe2e8}
      .toolbar label{display:flex;align-items:center;gap:6px;font-size:13px}.toolbar input{width:100px;accent-color:#315c78}.toolbar output{min-width:40px;font-variant-numeric:tabular-nums}
      button{padding:7px 12px;background:#f6faff;color:#315c78;border:1px solid #c9d8e6;border-radius:6px}
      .workspace{overflow:auto;flex:1;padding:28px 24px;overscroll-behavior:contain}
      .paper-frame{width:var(--paper-width);max-width:100%;margin:0 auto}
      .paper{background:var(--paper-background);padding:32px;min-height:120px}
      .footer{display:flex;justify-content:center;width:60%;margin:20px 0 0 auto}
      ${questionStyles}
      .mgq-answer-preview{display:flow-root}
      .mgq-answer-section + .mgq-answer-section{margin-top:16px}
      .mgq-answer-image > img{display:block;width:auto!important;margin-inline:auto}
      .classroom-controls{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;width:100%;color:#315c78}
      .classroom-controls button:disabled,button[data-mgq-add]:disabled{opacity:.55;cursor:default}
      .classroom-answer{margin-top:24px;padding-top:20px;border-top:1px solid #92a5b17a;scroll-margin:16px}
      .classroom-status{color:#526575}.classroom-status:empty{display:none}
      .classroom-answer a,.classroom-status a{margin-inline-start:12px;color:#315c78}
      .mgq-jye-question{container-type:inline-size;overflow-x:auto}
      .mgq-jye-stem{display:flow-root}
      .mgq-jye-options{margin-top:12px}
      .mgq-jye-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 24px}
      .mgq-jye-choices > div{min-width:0;overflow-x:auto}
      @container (width < 600px){.mgq-jye-choices{grid-template-columns:minmax(0,1fr)}}
      .restore{position:absolute;top:10px;right:10px;font-size:12px}.hint{color:#607585;font-size:12px}
      .toolbar select{max-width:155px;padding:5px;border:1px solid #c9d8e6;border-radius:5px;background:#fff;color:#234a64;font:inherit}
      [hidden]{display:none!important}@media(max-width:650px){.workspace{padding:16px 12px}.paper{padding:24px}.toolbar{gap:8px}.toolbar input{width:65px}}
    </style><section class="backdrop" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="toolbar"><label>字体<select data-preset="font"></select></label><label>背景<select data-preset="background"></select></label><label>文字<select data-preset="ink"></select></label>
    <label>字号<input data-key="fontSize" type="range" min="16" max="32" step="1"><output></output></label>
    <label>行距<input data-key="lineHeight" type="range" min="1.4" max="2.2" step="0.1"><output></output></label>
    <label>宽度<input data-key="width" type="range" min="640" max="1200" step="20"><output></output></label>
    <button data-action="reset">恢复默认</button><button data-action="hide">隐藏工具栏</button><span class="hint" role="status">隐藏工具栏后，可手动框选题面截图</span></div>
    <div class="workspace"><div class="paper-frame">
      <article class="paper"></article>
      <div class="footer"><button type="button" data-action="close">${exitLabel}</button></div>
    </div></div>
    <button class="restore" hidden>显示工具栏</button></section>`;
    root.querySelector('.paper').append(makeContent(host));
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    const onKey = event => {
      if (document.querySelector('[data-mgq-classroom-list]')?.shadowRoot.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) exit(); }
      if (event.key === 'Tab') {
        const controls = Array.from(root.querySelectorAll('button,input,select,a[href]')).filter(el => !el.disabled && !el.closest('[hidden]'));
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && root.activeElement === first) {event.preventDefault();last.focus();}
        else if (!event.shiftKey && root.activeElement === last) {event.preventDefault();first.focus();}
      }
    };
    function close() {
      host.remove();
      document.documentElement.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey, true);
      preview = null;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }
    function render() {
      host.style.setProperty('--font-size', `${settings.fontSize}px`);
      host.style.setProperty('--line-height', settings.lineHeight);
      host.style.setProperty('--paper-width', `${settings.width}px`);
      host.style.setProperty('--font-family', api.fonts[settings.font].family);
      host.style.setProperty('--paper-background', api.backgrounds[settings.background].paper);
      host.style.setProperty('--page-background', api.backgrounds[settings.background].page);
      host.style.setProperty('--ink', api.inks[settings.ink].color);
      host.style.setProperty('--mgq-math-zoom', settings.fontSize / 14);
      for (const select of root.querySelectorAll('select[data-preset]')) select.value = settings[select.dataset.preset];
      for (const input of root.querySelectorAll('input[data-key]')) {
        input.value = settings[input.dataset.key];
        input.nextElementSibling.value = input.value + (input.dataset.key === 'lineHeight' ? ' 倍' : 'px');
      }
    }
    async function save(patch) {
      settings = api.normalize({ ...settings, ...patch }); render();
      try { await api.update(patch); }
      catch { root.querySelector('.hint').textContent = '设置保存失败，可继续截图；请刷新页面后重试。'; }
    }
    for (const [key, choices] of Object.entries({font:api.fonts, background:api.backgrounds, ink:api.inks})) {
      const select = root.querySelector(`[data-preset="${key}"]`);
      for (const [value, preset] of Object.entries(choices)) select.add(new Option(preset.label, value));
      select.addEventListener('change', () => save({[key]:select.value}));
    }
    root.querySelectorAll('input[data-key]').forEach(input => input.addEventListener('input', () => save({ [input.dataset.key]: Number(input.value) })));
    root.querySelector('[data-action="reset"]').addEventListener('click', () => save(api.defaults));
    const toolbar = root.querySelector('.toolbar');
    if (controls) toolbar.append(controls);
    const footer = root.querySelector('.footer');
    const hideToolbar = root.querySelector('[data-action="hide"]');
    const showToolbar = root.querySelector('.restore');
    const closeButton = footer.querySelector('[data-action="close"]');

    function setToolbarVisible(visible) {
      toolbar.hidden = !visible;
      footer.hidden = !visible;
      showToolbar.hidden = visible;
      (visible ? hideToolbar : showToolbar).focus();
    }

    const exit = onExit || close;
    closeButton.addEventListener('click', exit);
    hideToolbar.addEventListener('click', () => setToolbarVisible(false));
    showToolbar.addEventListener('click', () => setToolbarVisible(true));
    preview = { close, render, host };
    document.addEventListener('keydown', onKey, true);
    document.body.append(host);
    render();
    closeButton.focus({ preventScroll: true });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.mathgaoSettings) return;
    settings = api.normalize(changes.mathgaoSettings.newValue);
    classroom?.updateTheme(settings);
    for (const { parts, analysis } of questions.values()) {
      for (const part of parts) apply(part);
      analysis?.updateStyle();
    }
    applyPageTheme();
    if (preview) preview.render();
  });
  api.read().then(value => { settings = value; }).catch(() => {}).finally(() => {
    classroom?.updateTheme(settings);
    if (classroom?.teachingId) {
      classroom.mountTeaching({
        getQuestion() {
          return Array.from(document.querySelectorAll(answers.detailStemSelector)).find(question =>
            questionParts(question).length && (question.textContent.trim() || question.querySelector('img,math,svg'))
          );
        },
        questionContent(question) { measure(question); return copyQuestion(question); },
        questionStyles,
        answerContent,
        showPreview,
        answers
      });
      return;
    }
    if (classroom && window.top === window) classroom.mountQueue(questionStyles);
    scan();
    const observer = new MutationObserver(records => {
      const ignored = '.mgq-launch,.mgq-side-action,.mgq-question-actions,.mgq-answer-tools,.mgq-retry-notice,[data-mgq-preview],[data-mgq-classroom-launcher]';
      if (!records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE && !node.matches(ignored)))) return;
      scheduleScan();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const similarity = document.querySelector('.mgq-similarity .pop-similar-ques');
    if (similarity) {
      // Group switches can just change visibility, leaving all result nodes in place.
      const tabObserver = new MutationObserver(records => {
        if (records.some(record => record.target.matches('.tab-box,.tabs > .tab'))) scheduleScan();
      });
      tabObserver.observe(similarity, { attributes: true, subtree: true, attributeFilter: ['class','style','hidden'] });
    }
  });
})();
