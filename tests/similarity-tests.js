(() => {
  const wrapper = document.querySelector('.ife-wrapper');
  const modal = wrapper.querySelector('.ife-modal');
  const close = wrapper.querySelector('.close-btn');
  const tabs = [...wrapper.querySelectorAll('.tabs > .tab')];
  const lists = [...wrapper.querySelectorAll('.tab-box')];
  let dismissed = 0;
  let added = 0;

  function dismiss(event) {
    event.preventDefault();
    dismissed++;
    wrapper.hidden = true;
  }

  wrapper.addEventListener('click', event => { if (event.target === wrapper) dismiss(event); });
  close.addEventListener('click', dismiss);
  tabs.forEach((tab, index) => tab.addEventListener('click', event => {
    event.preventDefault();
    for (const [group, list] of lists.entries()) {
      list.style.display = group === index ? '' : 'none';
      tabs[group].classList.toggle('selected', group === index);
    }
  }));
  for (const [group, list] of lists.entries()) {
    for (let index = 0; index < 8; index++) {
      const card = document.createElement('article');
      card.className = 'quesroot';
      card.innerHTML = `<div class="quesdiv" id="quesdiv${(group + 1) * 100 + index}">
        <div class="exam-item__cnt">题目 ${index + 1}：已知 x 与 y 的关系，求值。</div>
        <div class="exam-item__opt" hidden><div class="item knowlegde">知识点</div><div class="item answer">答案：1</div></div>
      </div><button type="button" class="basket">加入试题篮</button>`;
      const panel = card.querySelector('.exam-item__opt');
      card.querySelector('.exam-item__cnt').addEventListener('click', () => { panel.hidden = !panel.hidden; });
      card.querySelector('.basket').addEventListener('click', () => { added++; });
      list.append(card);
    }
  }

  addEventListener('load', async () => {
    const lines = [];
    const assert = (condition, description) => {
      if (!condition) throw new Error(description);
      lines.push(`PASS ${description}`);
    };
    const wait = () => new Promise(resolve => setTimeout(resolve, 160));
    const overlay = () => document.querySelector('[data-mgq-preview]')?.shadowRoot;
    const escape = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));

    try {
      await wait();
      const panelRect = modal.getBoundingClientRect();
      const title = modal.querySelector('.ife-modal__title');
      const titleTop = title.getBoundingClientRect().top;
      assert(panelRect.top >= 0 && panelRect.bottom <= innerHeight && panelRect.right <= innerWidth, '面板容纳在可视区内');
      assert(close.getBoundingClientRect().bottom <= title.getBoundingClientRect().bottom && close.getBoundingClientRect().top >= 0, '关闭按钮完整可见');
      assert(document.activeElement === close, '打开时键盘焦点进入面板');
      wrapper.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      assert(dismissed === 0, '点遮罩不会触发原站关闭');
      assert(lists[0].querySelectorAll('.mgq-answer-toggle').length === 8, '题目相似接入解析按钮');
      tabs[1].click();
      await wait();
      assert(lists[1].querySelectorAll('.mgq-answer-toggle').length === 8, '仅切换可见性也会增强新标签');
      lists[1].scrollTop = 230;
      const scrollPosition = lists[1].scrollTop;
      assert(scrollPosition > 0 && title.getBoundingClientRect().top === titleTop, '列表独立滚动且标题保持可见');
      const card = lists[1].querySelectorAll('.quesroot')[2];
      card.querySelector('.basket').click();
      assert(added === 1 && dismissed === 0, '原站试题篮按钮仍可触发');
      const stem = card.querySelector('.exam-item__cnt');
      const actions = stem.nextElementSibling;
      assert(actions.firstElementChild.textContent === '单题展示' && actions.lastElementChild.matches('.mgq-answer-toggle'), '相似题提供单题展示和解析入口');
      assert(actions.getBoundingClientRect().top - stem.getBoundingClientRect().bottom >= 20, '相似题也留有截图空隙');
      actions.firstElementChild.click();
      assert(overlay().querySelector('.paper').innerText.includes('题目 3'), '单题展示打开所选相似题');
      escape();
      assert(!overlay() && dismissed === 0 && lists[1].scrollTop === scrollPosition, '退出单题展示回到相似题原位置');
      card.querySelector('.mgq-answer-toggle').click();
      card.querySelector('.mgq-answer-tools button').click();
      assert(overlay().querySelector('.paper').innerText.trim() === '答案：1', '独立解析只包含答案');
      escape();
      assert(!overlay() && dismissed === 0 && tabs[1].classList.contains('selected') && lists[1].scrollTop === scrollPosition, '第一次 Esc 只关解析展示并保留相似题位置');
      escape();
      assert(dismissed === 1, '再按 Esc 触发原站关闭');
      document.documentElement.dataset.testStatus = 'passed';
    } catch (error) {
      lines.push(`FAIL ${error.message}`);
      document.documentElement.dataset.testStatus = 'failed';
    }
    wrapper.remove();
    document.getElementById('result').textContent = lines.join('\n');
  });
})();
