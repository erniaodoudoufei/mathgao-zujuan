const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const origin = 'https://zujuan.xkw.com';
const sourceUrl = `${origin}/czsx/zj259744/o2p2`;
const teachingUrl = id => `${origin}/2q${id}.html#mathgao-classroom`;

function storage() {
  const data = {};
  return {
    async get(key) { return { [key]: structuredClone(data[key]) }; },
    async set(values) { Object.assign(data, structuredClone(values)); },
    async remove(key) { delete data[key]; }
  };
}

function worker() {
  const local = storage();
  const session = storage();
  const browserTabs = new Map([[1, { id: 1, windowId: 1, url: sourceUrl }]]);
  const viewChanges = [];
  let activeTabId = 1;
  let tabNumber = 1;
  let handler;
  const chrome = {
    storage: { local, session },
    runtime: { onMessage: { addListener(callback) { handler = callback; } } },
    tabs: {
      async get(id) {
        if (!browserTabs.has(id)) throw Error('Tab closed');
        return browserTabs.get(id);
      },
      async create({ windowId, url }) {
        const tab = { id: ++tabNumber, windowId, url };
        browserTabs.set(tab.id, tab);
        return tab;
      },
      async update(id, change) {
        const tab = await this.get(id);
        if (change.active) activeTabId = id;
        if (change.url) tab.url = change.url;
      },
      async sendMessage(id, message) {
        const tab = await this.get(id);
        const match = /\/2q(\d+)\.html#mathgao-classroom$/.exec(tab.url);
        if (!match) throw Error('Classroom receiver absent');
        if (message.type === 'classroom:probe') return match[1];
        viewChanges.push([id, message.view]);
        return true;
      }
    },
    windows: { async update() {} }
  };
  const context = vm.createContext({ chrome, URL, importScripts: run });
  function run(name) {
    const script = fs.readFileSync(path.join(__dirname, '..', 'extension', name), 'utf8');
    vm.runInContext(script, context, { filename: name });
  }
  run('classroom-worker.js');
  return {
    tabs: browserTabs, viewChanges,
    active: () => activeTabId,
    async state() { return (await local.get('mathgaoClassroom')).mathgaoClassroom; },
    async send(command, payload = {}, tabId = 1) {
      const tab = browserTabs.get(tabId);
      return new Promise(resolve => {
        const waiting = handler({ type: `classroom:${command}`, ...payload }, { tab, url: tab.url }, resolve);
        if (!waiting) resolve(undefined);
      });
    }
  };
}

test('serialized adds, dedupe, removal and clear preserve the queue order', async () => {
  const app = worker();
  await Promise.all(['100', '203', '100'].map(id => app.send('add', { id, title: `题干 ${id}` })));
  assert.deepEqual((await app.state()).items.map(item => item.id), ['100', '203']);
  await app.send('open', { id: '203', view: 'question' });
  assert.equal((await app.state()).currentId, '203');
  await app.send('remove', { id: '203' });
  assert.equal((await app.state()).currentId, null);
  assert.equal((await app.send('open', { id: '203', view: 'answer' })).ok, false);
  await app.send('clear');
  assert.deepEqual((await app.state()).items, []);
});

test('reuse the teaching tab, reveal only once, and return to the same source', async () => {
  const app = worker();
  await app.send('add', { id: '100' });
  await app.send('add', { id: '203' });
  await app.send('open', { id: '100', view: 'answer' });
  assert.equal(app.tabs.get(2).url, teachingUrl('100'));
  assert.equal((await app.send('ready', {}, 2)).value, 'answer');
  assert.equal((await app.send('ready', {}, 2)).value, null);
  await app.send('open', { id: '100', view: 'teaching' });
  assert.deepEqual(app.viewChanges, [[2, 'teaching']]);
  await app.send('open', { id: '203', view: 'teaching' }, 2);
  assert.equal(app.tabs.get(2).url, teachingUrl('203'));
  assert.equal(app.tabs.size, 2);
  assert.equal((await app.send('ready', {}, 2)).value, 'teaching');
  assert.equal((await app.send('ready', {}, 2)).value, null);
  await app.send('return', {}, 2);
  assert.equal(app.active(), 1);
  assert.equal(app.tabs.get(1).url, sourceUrl);
});

test('leave a tab alone after it has navigated away from teaching mode', async () => {
  const app = worker();
  await app.send('add', { id: '100' });
  await app.send('open', { id: '100' });
  app.tabs.get(2).url = `${origin}/2q203.html`;
  await app.send('open', { id: '100' });
  assert.equal(app.tabs.get(2).url, `${origin}/2q203.html`);
  assert.equal(app.tabs.get(3).url, teachingUrl('100'));
});

test('backfill legacy preview markup in place and ignore completion after removal', async () => {
  const app = worker();
  await app.send('add', { id: '100', title: '计算：' });
  await app.send('add', { id: '203', title: '有表格的题', preview: '<table></table>' });
  await app.send('open', { id: '100' });
  assert.equal((await app.state()).items[0].preview, undefined);
  await app.send('preview', { id: '100', preview: '计算：<img src="https://staticzujuan.xkw.com/Upload/formula/test.svg">' });
  const upgraded = await app.state();
  assert.deepEqual(upgraded.items.map(item => item.id), ['100', '203']);
  assert.equal(upgraded.currentId, '100');
  assert.equal(upgraded.items[0].title, '计算：');
  assert.match(upgraded.items[0].preview, /formula\/test\.svg/);
  assert.equal(upgraded.items[1].preview, '<table></table>');

  await app.send('remove', { id: '100' });
  await app.send('preview', { id: '100', preview: '<p>迟到的预览</p>' });
  assert.deepEqual((await app.state()).items.map(item => item.id), ['203']);
});
