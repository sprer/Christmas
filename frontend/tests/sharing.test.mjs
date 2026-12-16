import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPlatform } from './helpers/load-platform.mjs';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function api(overrides = {}, platform = 'H5') {
  return loadPlatform('../../src/lib/api.js', platform, {
    buildEnv: {}, cloudEnabled: false, callCloud() {}, cloudPhoto() {},
    wx: { getDeviceInfo: () => ({ platform: 'devtools' }) },
    invoke() {}, ...overrides
  }, ['publishTree', 'request', 'snapshotTree', 'treeSignature']);
}

function page(overrides = {}) {
  const { snapshotTree, treeSignature } = api();
  const { controller } = loadPlatform('../../src/pages/index/controller.js', 'H5', {
    partyMethods: {}, partyComputed: {}, snapshotTree, treeSignature, ...overrides,
    uni: { showToast() {}, ...overrides.uni }
  }, ['controller']);
  const instance = { _alive: true, publishing: false, viewOnly: false, publishedID: '',
    recipient: '你', message: '祝福', palette: 'gold', photos: [{ id: 'demo-1', demo: true }],
    musicTrack: 'bells', availableMusicTracks: [{ id: 'bells' }], shareOpen: false,
    toast() {}, ...overrides.instance };
  for (const [name, method] of Object.entries(controller.methods)) instance[name] = method.bind(instance);
  return instance;
}

test('share payload stays fixed when the editor changes during a photo upload', async () => {
  const upload = deferred();
  let posted;
  const { publishTree } = api({ invoke: async (method, options) => {
    if (method === 'uploadFile') { await upload.promise; return { statusCode: 201, data: JSON.stringify({ id: 'a'.repeat(32) }) }; }
    posted = options.data; return { statusCode: 201, data: { id: 'b'.repeat(32) } };
  } }, 'MP-WEIXIN');
  const draft = { recipient: '原收件人', message: '原祝福', palette: 'gold',
    photos: [{ id: 'local-photo', path: 'wxfile://usr/local.jpg' }], musicTrack: 'bells', availableMusicTracks: [{ id: 'bells' }] };
  const pending = publishTree(draft);
  draft.message = '后来写的祝福'; draft.recipient = '另一位'; draft.musicTrack = 'snow';
  draft.photos.push({ id: 'demo-2', demo: true });
  upload.resolve(); await pending;
  assert.equal(posted.recipient, '原收件人'); assert.equal(posted.message, '原祝福');
  assert.equal(posted.music, 'bells'); assert.equal(posted.photos.length, 1);
});

test('double tapping Share opens one confirmation and uploads once', async () => {
  const confirmation = deferred(); let prompts = 0, uploads = 0;
  const instance = page({ invoke: async () => { prompts++; return confirmation.promise; },
    publishTree: async () => { uploads++; return { id: 'a'.repeat(32) }; } });
  const first = instance.sendTree(); const second = instance.sendTree();
  confirmation.resolve({ confirm: true }); await Promise.all([first, second]);
  assert.equal(prompts, 1); assert.equal(uploads, 1);
});

test('editing while sharing cannot attach an old share ID to the new draft', async () => {
  const upload = deferred();
  const instance = page({ invoke: async () => ({ confirm: true }), publishTree: async () => upload.promise,
    STORAGE_KEY: 'test', uni: { setStorageSync() {} } });
  const pending = instance.sendTree(); await Promise.resolve();
  instance.message = '修改后的祝福'; instance.persist();
  upload.resolve({ id: 'a'.repeat(32) }); await pending;
  assert.equal(instance.publishedID, ''); assert.equal(instance.shareOpen, false);
});

test('real WeChat devices reject an unconfigured localhost backend before sending media', async () => {
  let requests = 0;
  const { request } = api({ uni: { getSystemInfoSync: () => ({ platform: 'ios' }) },
    wx: { getDeviceInfo: () => ({ platform: 'ios' }) },
    invoke: async () => { requests++; return { statusCode: 200, data: {} }; } }, 'MP-WEIXIN');
  await assert.rejects(request('/trees'), /cloud_not_configured/);
  assert.equal(requests, 0);
});

test('cancelling a share does not upload anything and releases the submission lock', async () => {
  let uploads = 0;
  const instance = page({ invoke: async () => ({ confirm: false }), publishTree: async () => { uploads++; } });
  await instance.sendTree();
  assert.equal(uploads, 0); assert.equal(instance.publishing, false);
});

test('leaving the page during a share does not reopen its panel', async () => {
  const upload = deferred();
  const instance = page({ invoke: async () => ({ confirm: true }), publishTree: async () => upload.promise });
  const pending = instance.sendTree(); await Promise.resolve();
  instance._alive = false; upload.resolve({ id: 'a'.repeat(32) }); await pending;
  assert.equal(instance.shareOpen, false); assert.equal(instance.publishedID, '');
});

test('WeChat simulator still permits the local backend for demo testing', async () => {
  let requests = 0;
  const { request } = api({ invoke: async () => { requests++; return { statusCode: 200, data: { status: 'ok' } }; } }, 'MP-WEIXIN');
  assert.deepEqual(await request('/trees'), { status: 'ok' }); assert.equal(requests, 1);
});
