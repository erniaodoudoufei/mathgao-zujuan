addEventListener('load', async () => {
  const lines = [];
  const assert = (condition, description) => {
    if (!condition) throw new Error(description);
    lines.push(`PASS ${description}`);
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 120));
  const countButtons = () => document.querySelectorAll('.mgq-launch').length;
  const page = document.getElementById('pageArea');
  const question = page.querySelector('.pt1');
  const formula = question.querySelector('.MathJye');
  const preview = () => document.querySelector('[data-mgq-preview]');

  try {
    await settle();
    assert(countButtons() === 2, '每道可见题目只有一个按钮');
    assert(!document.querySelector('.mgq-answer-toggle'), '菁优网只提供单题展示');
    assert(getComputedStyle(question).fontSize === '22px', '原题按共享字号显示');
    assert(getComputedStyle(formula).fontSize === '14px', '公式保留排版字号');
    const initialWidth = formula.getBoundingClientRect().width;
    await MathGaoSettings.update({ fontSize: 28, background: 'grass' });
    assert(Math.abs(formula.getBoundingClientRect().width / initialWidth - 28 / 22) < .02, '原题公式随着设置等比缩放');
    assert(getComputedStyle(question).backgroundColor === 'rgb(232, 240, 224)', '原题主题色生效');
    assert(!page.querySelector('.fieldtip').classList.contains('mgq-body'), '原页的解析和试题篮区域保留');

    document.querySelector('.mgq-launch').click();
    const host = preview();
    const root = host.shadowRoot;
    const content = root.querySelector('.mgq-jye-question');
    const choices = content.querySelector('.mgq-jye-choices');
    assert(content.querySelector('img').complete && content.querySelector('img').naturalWidth > 0, '题图可用');
    assert(content.querySelectorAll('table').length === 1 && content.querySelector('sup').textContent === '2', '保留题干表格和上下标');
    assert(content.querySelector('msqrt'), '保留原生 MathML 根号');
    assert(choices.children.length === 4 && choices.lastElementChild.textContent.trim() === 'D．4', '按顺序展示选项');
    assert(!content.querySelector('.qseq,.ques-source,.pt6,.ques-report,.fieldtip,label.s'), '排除来源、序号、答案标记和解析入口');
    assert(!content.textContent.includes('第二道试题'), '每次只展示所选题目');
    assert(content.querySelector('slot').assignedElements()[0] === host.querySelector('.MathJye'), '预览沿用网站公式样式');
    const clonedFormula = host.querySelector('.MathJye');
    assert(Math.abs(clonedFormula.getBoundingClientRect().width - formula.getBoundingClientRect().width) < 1, '原题和预览的公式缩放一致');
    assert(getComputedStyle(clonedFormula.querySelector('.fracLine')).borderTopStyle === 'solid', '预览保留分数线');
    const columnCount = getComputedStyle(choices).gridTemplateColumns.split(/\s+/).length;
    assert(columnCount === (content.clientWidth < 600 ? 1 : 2), '选项列数随题面宽度变化');
    assert(getComputedStyle(root.querySelector('.paper')).backgroundColor === 'rgb(232, 240, 224)', '单题展示和原页共享主题');
    root.querySelector('[data-action="hide"]').click();
    assert(root.querySelector('.toolbar').hidden && root.querySelector('.footer').hidden, '隐藏工具栏时一并隐藏关闭按钮');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert(!preview(), '隐藏工具栏时仍可按 Esc 关闭');

    const card = page.querySelector('fieldset');
    const replacement = document.createElement('div');
    replacement.className = 'pt1';
    replacement.textContent = '筛选后更新的题目';
    question.replaceWith(replacement);
    await settle();
    assert(countButtons() === 2, '筛选替换题干后入口不重复');
    card.nextElementSibling.click();
    assert(preview().shadowRoot.querySelector('.mgq-jye-stem').textContent === replacement.textContent, '入口展示当前题干');
    preview().shadowRoot.querySelector('[data-action="close"]').click();

    page.innerHTML = '<ul><li class="QUES_LI"><fieldset class="quesborder"><div class="pt1">下一页的新题</div></fieldset></li></ul>';
    await settle();
    assert(countButtons() === 1 && page.querySelector('.pt1').classList.contains('mgq-body'), '换页后新题自动美化');
    await MathGaoSettings.update({ enabled: false });
    assert(!page.querySelector('.pt1').classList.contains('mgq-body') && countButtons() === 1, '原页关闭美化后仍可单题展示');
    document.documentElement.dataset.testStatus = 'passed';
  } catch (error) {
    lines.push(`FAIL ${error.message}`);
    document.documentElement.dataset.testStatus = 'failed';
  }
  document.getElementById('result').textContent = lines.join('\n');
});
