import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Run the platform adapter against an audio device stub; no browser uploads are needed.
function adapter(platform, stubs) {
  const source = readFileSync(new URL('../src/lib/party-audio.js', import.meta.url), 'utf8');
  let enabled = true;
  const code = source.split('\n').filter(line => {
    const start = line.match(/\/\/ #ifdef (\S+)/);
    if (start) { enabled = start[1] === platform; return false; }
    if (line.includes('// #endif')) { enabled = true; return false; }
    return enabled && !line.startsWith('import ');
  }).join('\n').replaceAll('export ', '');
  return new Function('document', 'uni', 'wx', 'cloudEnabled', 'cloudAudio', code + '\nreturn createPartyAudio;')(
    stubs.document, stubs.uni, stubs.wx, stubs.cloudEnabled || false, stubs.cloudAudio
  );
}

test('blocked automatic playback keeps a manual retry available without an error toast', async () => {
  let blocked = true;
  const states = [], errors = [], events = {};
  const player = {
    setAttribute() {}, addEventListener(event, callback) { events[event] = callback; },
    async play() { if (blocked) throw new Error('NotAllowedError'); events.playing(); },
    pause() {}, removeAttribute() {}, load() {}, remove() {}
  };
  const create = adapter('H5', { document: { createElement: () => player, body: { appendChild() {} } } });
  const audio = create(state => states.push(state), () => errors.push('error'));
  const track = { id: 'custom-1', src: 'blob:sample' };
  await audio.play(track, { automatic: true });
  assert.equal(states.at(-1), 'ready');
  assert.equal(errors.length, 0);
  blocked = false;
  await audio.play(track);
  assert.equal(states.at(-1), 'playing');
  audio.pause();
  assert.equal(states.at(-1), 'paused');
});

test('pausing during packaged audio loading cancels playback and allows a complete retry', async () => {
  let finishRead;
  let plays = 0;
  const states = [];
  const player = { onPlay() {}, onPause() {}, onStop() {}, onError() {}, stop() {}, pause() {}, play() { plays++; }, destroy() {} };
  const fs = {
    readFile(options) { finishRead = () => options.success({ data: new ArrayBuffer(16) }); },
    writeFile(options) { options.success(); }
  };
  const create = adapter('MP-WEIXIN', { uni: { createInnerAudioContext: () => player }, wx: { env: { USER_DATA_PATH: 'wxfile://usr' }, getFileSystemManager: () => fs } });
  const audio = create(state => states.push(state), () => assert.fail('unexpected playback error'));
  const pending = audio.play('bells');
  assert.equal(states.at(-1), 'loading');
  audio.pause(); finishRead(); await pending;
  assert.equal(plays, 0);
  const retry = audio.play('bells'); finishRead(); await retry;
  assert.equal(plays, 1);
  assert.equal(player.src, 'wxfile://usr/winter-party-bells.wav');
});

test('cloud music downloads only when playback is requested and its failure does not affect the tree', async () => {
  let downloads = 0;
  const states = [];
  const player = { onPlay() {}, onPause() {}, onStop() {}, onError() {}, stop() {}, pause() {}, play() {}, destroy() {} };
  const create = adapter('MP-WEIXIN', { uni: { createInnerAudioContext: () => player }, wx: { env: { USER_DATA_PATH: 'wxfile://usr' } }, cloudEnabled: true, cloudAudio: async () => { downloads++; throw new Error('offline'); } });
  const audio = create(state => states.push(state), () => assert.fail('automatic playback must fail quietly'));
  assert.equal(downloads, 0);
  await audio.play({ id: '01234567890123456789012345678901', remote: true, name: '歌曲.mp3' }, { automatic: true });
  assert.equal(downloads, 1);
  assert.equal(states.at(-1), 'ready');
});

test('pause and play resume the same song without resetting its source', async () => {
  let assignments = 0, source = '';
  const events = {};
  const player = {
    set src(value) { source = value; assignments++; }, get src() { return source; },
    setAttribute() {}, addEventListener(event, callback) { events[event] = callback; },
    async play() { events.playing(); }, pause() {}, removeAttribute() {}, load() {}, remove() {}
  };
  const create = adapter('H5', { document: { createElement: () => player, body: { appendChild() {} } } });
  const audio = create(() => {}, () => assert.fail('unexpected error'));
  await audio.play('bells'); audio.pause(); await audio.play('bells');
  assert.equal(assignments, 1);
});
