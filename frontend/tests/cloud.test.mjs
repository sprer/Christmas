import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPlatform } from './helpers/load-platform.mjs';

test('cloud audio uses its content type when the provided filename has a different extension', async () => {
  let savedPath;
  class Cloud {
    async init() {}
    async callContainer() {
      return { statusCode: 200, header: { 'Content-Type': 'audio/wav' }, data: new ArrayBuffer(32) };
    }
  }
  const { cloudAudio } = loadPlatform('../../src/lib/cloud.js', 'MP-WEIXIN', {
    buildEnv: { VITE_CLOUD_ENV: 'test-environment', VITE_CLOUD_SERVICE: 'test-service' },
    wx: { cloud: { Cloud }, env: { USER_DATA_PATH: 'wxfile://usr' }, getFileSystemManager: () => ({
      accessSync() { throw new Error('not cached'); },
      writeFile(options) { savedPath = options.filePath; options.success(); }
    }) }
  }, ['cloudAudio']);
  const path = await cloudAudio('a'.repeat(32), 'renamed-song.mp3');
  assert.ok(path.endsWith('.wav')); assert.equal(path, savedPath);
});
