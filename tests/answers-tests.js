(() => {
  const mode = new URLSearchParams(location.search).get('retry');
  const retryKey = 'mathgao-zujuan-answer-retry';
  const reloadRun = sessionStorage.getItem('mgq-answer-fixture-reloaded') === mode && !!mode;
  const stem = id => document.querySelector(`#quesdiv${id} > .exam-item__cnt`);
  const panel = id => document.querySelector(`#quesdiv${id} > .exam-item__opt`);
  const toggle = id => document.querySelector(`#quesdiv${id} .mgq-answer-toggle`);
  const tools = id => document.querySelector(`#quesdiv${id} .mgq-answer-tools`);
  const overlay = () => document.querySelector('[data-mgq-preview]')?.shadowRoot;
  const calls = { 111: 0, 222: 0, 333: 0 };

  for (const id of Object.keys(calls)) {
    stem(id).addEventListener('click', () => {
      calls[id]++;
      panel(id).hidden = !panel(id).hidden;
      if (panel(id).hidden) return;
      const body = panel(id).firstElementChild;
      if (id === '111' && !body.children.length) {
        setTimeout(() => {
          const image = document.createElement('img');
          image.src = 'diagram.svg';
          body.append(image);
        }, 250);
      }
      if (id === '222') {
        body.textContent = reloadRun && mode === 'success' ? '恢复后的解析' : '对不起，您每日最多可查看30道试题的答案解析。升级会员';
      }
    });
  }
  if (mode === 'missing' && reloadRun) document.getElementById('quesdiv222').remove();

  addEventListener('load', async () => {
    const lines = [];
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const assert = (condition, description) => {
      if (!condition) throw new Error(description);
      lines.push(`PASS ${description}`);
    };
    const result = document.getElementById('result');
    try {
      await wait(120);
      if (mode) {
        if (!reloadRun) {
          toggle(222).click();
          await wait(120);
          sessionStorage.setItem('mgq-answer-fixture-reloaded', mode);
          tools(222).querySelector('button:last-child').click();
          return;
        }
        assert(!sessionStorage.getItem(retryKey), '重试意图已消费');
        if (mode === 'missing') {
          await wait(12100);
          assert(Object.values(calls).every(count => count === 0), '原题缺失时没有打开其他题');
          assert(document.querySelector('.mgq-retry-notice').innerText.includes('未找到原题'), '原题缺失时给出反馈');
        } else if (mode === 'success') {
          assert(calls[222] === 1 && calls[111] === 0 && calls[333] === 0, '刷新后只重新打开原题');
          assert(!tools(222).querySelector('button').hidden && panel(222).innerText.includes('恢复后的解析'), '重试成功后可单独展示');
        } else {
          assert(calls[222] === 1 && calls[111] === 0 && calls[333] === 0, '刷新后只重新打开原题');
          assert(tools(222).innerText.includes('刷新后仍显示原站限制提示'), '重试仍受限时给出反馈');
          assert(!tools(222).querySelector('button:last-child').hidden && tools(222).querySelector('button').hidden, '保留原站提示，未自动再次刷新');
        }
      } else {
        const actions = stem(111).nextElementSibling;
        assert(actions.firstElementChild.textContent === '单题展示' && actions.lastElementChild === toggle(111), '单题展示与解析入口按顺序排列');
        assert(actions.getBoundingClientRect().top - stem(111).getBoundingClientRect().bottom >= 20, '题面和操作按钮之间留出截图空隙');
        assert(panel(111).hidden && panel(222).hidden && calls[111] === 0, '默认不加载答案');
        toggle(111).click();
        toggle(111).click();
        assert(calls[111] === 1 && toggle(111).disabled && tools(111).innerText.includes('正在加载解析'), '连续点击只一次加载');
        await wait(500);
        const image = panel(111).querySelector('img');
        assert(image.naturalWidth && image.parentElement.classList.contains('mgq-answer-image'), '整图解析加载并应用布局');
        assert(Math.abs(image.clientWidth / image.clientHeight - image.naturalWidth / image.naturalHeight) < .05, '整图解析保持比例');
        actions.firstElementChild.click();
        assert(!overlay().querySelector('.mgq-answer-preview') && !overlay().querySelector('.paper img'), '单题展示只显示题干');
        overlay().querySelector('[data-action="close"]').click();
        tools(111).querySelector('button').click();
        assert(overlay().querySelector('.mgq-answer-preview img') && !overlay().querySelector('.paper').innerText.includes('题干'), '独立解析只显示答案');
        overlay().querySelector('[data-action="hide"]').click();
        assert(overlay().querySelector('.footer').hidden, '解析也可隐藏工具栏');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        assert(!overlay() && document.activeElement === tools(111).querySelector('button'), 'Esc 返回原来的解析入口');
        stem(111).click();
        await wait(30);
        assert(toggle(111).textContent === '展示解析' && tools(111).hidden, '直接点题干也同步收起状态');

        toggle(222).click();
        assert(!panel(222).hidden && panel(222).innerText.includes('升级会员'), '保留原站限制提示');
        assert(!tools(222).querySelector('button:last-child').hidden && tools(222).querySelector('button').hidden, '仅限制状态显示刷新按钮');
        toggle(333).click();
        await wait(12100);
        assert(tools(333).innerText.includes('解析未加载完成') && !toggle(333).disabled, '加载超时能收起并重试');

        const detail = document.querySelector('main');
        detail.querySelector('.mgq-answer-toggle').click();
        const detailTool = detail.querySelector('.mgq-answer-tools button');
        assert(!detailTool.hidden && getComputedStyle(detail.querySelector('.answer-txt')).fontSize === '22px', '详情页定位并美化文字解析');
        detailTool.click();
        const answer = overlay().querySelector('.mgq-answer-preview');
        assert(answer.innerText.includes('答案：D') && answer.querySelector('img[data-mgq-formula]'), '保留文字解析和公式');
        assert(!answer.innerText.includes('知识点') && !answer.innerText.includes('题干'), '独立解析排除详情页旁栏');
        overlay().querySelector('[data-action="close"]').click();

        const currentDetail = document.querySelector('.ques-detail-wrapper');
        currentDetail.querySelector('.mgq-question-actions button').click();
        assert(overlay().querySelector('.paper').textContent.startsWith('12. 新详情页题干'), '新版详情页保留题干开头的数字');
        overlay().querySelector('[data-action="close"]').click();
        currentDetail.querySelector('.mgq-answer-toggle').click();
        const currentTool = currentDetail.querySelector('.mgq-answer-tools button');
        assert(!currentTool.hidden, '新版详情页定位独立的整图解析');
        currentTool.click();
        const currentAnswer = overlay().querySelector('.mgq-answer-preview');
        assert(currentAnswer.querySelector('.mgq-answer-image img[alt="新版解析图"]'), '新版详情页可单独展示解析图');
        assert(!currentAnswer.textContent.includes('原站解析说明'), '解析视图只展示主解析区');
      }
      document.documentElement.dataset.testStatus = 'passed';
    } catch (error) {
      lines.push(`FAIL ${error.message}`);
      document.documentElement.dataset.testStatus = 'failed';
    }
    result.textContent = lines.join('\n');
  });
})();
