importScripts('classroom-model.js');

const { origin, key, validId, validPreview, readId, questionUrl, readState } = MathGaoClassroomModel;
const sessionKey = 'mathgaoTeachingTab';
let pending = Promise.resolve();

function serial(action) {
  const result = pending.then(action);
  pending = result.catch(() => {});
  return result;
}

async function session() {
  return (await chrome.storage.session.get(sessionKey))[sessionKey];
}

async function focus(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

async function teachingTab(tracked) {
  if (!tracked) return null;
  const tab = await chrome.tabs.get(tracked.tabId).catch(() => null);
  if (!tab) return null;
  const id = await chrome.tabs.sendMessage(tab.id, { type: 'classroom:probe' }, { frameId: 0 }).catch(() => null);
  if (validId(id)) return { tab, id };
  if (tab.status === 'loading' && Date.now() - tracked.startedAt < 15000) {
    throw new Error('讲题页正在加载，请稍后重试。');
  }
  return null;
}

async function openQuestion(id, view, sender, state) {
  if (!state.items.some(item => item.id === id)) throw new Error('这道题已移出课堂题单。');
  const tracked = await session();
  const sourceIsClassroom = Boolean(readId(sender.url, true));
  const existing = await teachingTab(tracked);
  const created = !existing && !sourceIsClassroom;
  const tab = existing?.tab || (created ? await chrome.tabs.create({
    windowId: sender.tab.windowId, openerTabId: sender.tab.id, active: false, url: 'about:blank'
  }) : sender.tab);
  const previousId = existing?.id || (sourceIsClassroom && tab.id === sender.tab.id ? readId(sender.url, true) : null);
  const sameQuestion = previousId === id;
  const viewChanged = sameQuestion && await chrome.tabs.sendMessage(tab.id, {
    type: 'classroom:view', id, view
  }, { frameId: 0 }).catch(() => false);
  const next = {
    tabId: tab.id, questionId: id, initialView: viewChanged ? null : view, startedAt: Date.now(),
    sourceTabId: sourceIsClassroom ? tracked?.sourceTabId : sender.tab.id,
    sourceUrl: sourceIsClassroom ? tracked?.sourceUrl : sender.url
  };
  await chrome.storage.session.set({ [sessionKey]: next });
  try {
    if (!sameQuestion) await chrome.tabs.update(tab.id, { url: questionUrl(id, true) });
    else if (!viewChanged) await chrome.tabs.reload(tab.id);
  } catch (error) {
    if (tracked) await chrome.storage.session.set({ [sessionKey]: tracked });
    else await chrome.storage.session.remove(sessionKey);
    if (created) await chrome.tabs.remove(tab.id).catch(() => {});
    throw error;
  }
  state.currentId = id;
  await chrome.storage.local.set({ [key]: state });
  await focus(tab);
}

async function handle(message, sender) {
  if (message.type === 'classroom:ready' || message.type === 'classroom:return') {
    const id = readId(sender.url, true);
    if (!id) return null;
    const tracked = await session();
    const matches = tracked?.tabId === sender.tab.id && tracked.questionId === id;
    if (message.type === 'classroom:ready') {
      if (!tracked) {
        await chrome.storage.session.set({ [sessionKey]: { tabId: sender.tab.id, questionId: id } });
        return null;
      }
      if (!matches || !tracked.initialView) return null;
      await chrome.storage.session.set({ [sessionKey]: { ...tracked, initialView: null } });
      return tracked.initialView;
    }
    const source = matches && tracked.sourceTabId !== undefined
      ? await chrome.tabs.get(tracked.sourceTabId).catch(() => null) : null;
    if (source) await focus(source);
    else {
      const sourceUrl = (matches && tracked.sourceUrl) || origin;
      const tab = await chrome.tabs.create({ windowId: sender.tab.windowId, url: sourceUrl });
      await chrome.storage.session.set({ [sessionKey]: {
        tabId: sender.tab.id, questionId: id, sourceTabId: tab.id, sourceUrl
      } });
    }
    return null;
  }

  const state = readState((await chrome.storage.local.get(key))[key]);
  if (message.type === 'classroom:open') return openQuestion(message.id, message.view, sender, state);

  if (message.type === 'classroom:add') {
    if (!validId(message.id)) throw new Error('未找到这道题的题号。');
    const existing = state.items.find(item => item.id === message.id);
    if (existing) {
      if (!existing.preview && validPreview(message.preview)) {
        existing.preview = message.preview;
        await chrome.storage.local.set({ [key]: state });
      }
      return null;
    }
    const title = typeof message.title === 'string' ? message.title.trim().slice(0, 100) : '';
    const item = { id: message.id, title, url: questionUrl(message.id) };
    if (validPreview(message.preview)) item.preview = message.preview;
    state.items.push(item);
  } else if (message.type === 'classroom:preview') {
    const item = state.items.find(item => item.id === message.id);
    if (!item || item.preview || !validPreview(message.preview)) return null;
    item.preview = message.preview;
  } else if (message.type === 'classroom:remove') {
    state.items = state.items.filter(item => item.id !== message.id);
    if (state.currentId === message.id) state.currentId = null;
  } else if (message.type === 'classroom:clear') {
    state.items = [];
    state.currentId = null;
  } else {
    return null;
  }
  await chrome.storage.local.set({ [key]: state });
  return null;
}

const commands = new Set(['add', 'preview', 'remove', 'clear', 'open', 'ready', 'return'].map(name => `classroom:${name}`));
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!commands.has(message?.type) || !sender.tab || !sender.url || new URL(sender.url).origin !== origin) return;
  serial(() => handle(message, sender)).then(
    value => respond({ ok: true, value }),
    error => respond({ ok: false, error: error.message })
  );
  return true;
});
