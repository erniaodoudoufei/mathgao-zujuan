(() => {
  const api = MathGaoSettings;
  const status = document.getElementById('status');
  const queue = document.getElementById('openClassroomQueue');

  async function askPage(type) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.id !== undefined && await chrome.tabs.sendMessage(tab.id, { type }, { frameId: 0 }) === true;
  }

  askPage('classroom:queueAvailable').then(available => { queue.hidden = !available; }).catch(() => {});
  queue.addEventListener('click', async () => {
    queue.disabled = true;
    try {
      if (!await askPage('classroom:openQueue')) throw new Error();
      window.close();
    } catch {
      status.textContent = '题单暂时无法打开，请刷新组卷网页面后重试。';
      queue.disabled = false;
    }
  });

  for (const [key, choices] of Object.entries({font:api.fonts, background:api.backgrounds, ink:api.inks})) {
    const select = document.getElementById(key);
    for (const [value, preset] of Object.entries(choices)) select.add(new Option(preset.label, value));
    select.addEventListener('change', () => save({[key]:select.value}));
  }
  function render(settings) {
    document.getElementById('enabled').checked = settings.enabled;
    for (const key of ['font','background','ink']) document.getElementById(key).value = settings[key];
    for (const key of ['fontSize', 'lineHeight', 'width']) {
      document.getElementById(key).value = settings[key];
      document.getElementById(key + 'Value').value = settings[key] + (key === 'lineHeight' ? ' 倍' : ' px');
    }
  }
  async function save(patch) {
    try { render(await api.update(patch)); status.textContent = '设置已保存'; }
    catch { status.textContent = '保存失败，请重新打开扩展后重试。'; }
  }
  document.getElementById('enabled').addEventListener('change', event => save({ enabled: event.target.checked }));
  for (const key of ['fontSize', 'lineHeight', 'width']) {
    document.getElementById(key).addEventListener('input', event => {
      document.getElementById(key + 'Value').value = event.target.value + (key === 'lineHeight' ? ' 倍' : ' px');
      save({ [key]: Number(event.target.value) });
    });
  }
  document.getElementById('reset').addEventListener('click', () => save(api.defaults));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.mathgaoSettings) render(api.normalize(changes.mathgaoSettings.newValue));
  });
  api.read().then(settings => { render(settings); status.textContent = '设置自动保存'; }).catch(() => {status.textContent = '读取失败，请重新打开扩展。';});
})();
