import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { loadEnv } from 'vite';

const directory = fileURLToPath(new URL('../', import.meta.url));
const config = { ...loadEnv('production', directory, 'VITE_'), ...process.env };
const missing = ['VITE_CLOUD_ENV', 'VITE_CLOUD_SERVICE'].filter(key => !String(config[key] || '').trim());
if (missing.length) {
  console.error('云托管配置缺失：' + missing.join('、') + '。请在 frontend/.env.local 中填写后再构建云端小程序。');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(new URL('../src/manifest.json', import.meta.url), 'utf8'));
const project = JSON.parse(readFileSync(new URL('../../project.config.json', import.meta.url), 'utf8'));
if (!/^wx[a-f0-9]{16}$/i.test(manifest['mp-weixin']?.appid || '') || manifest['mp-weixin'].appid !== project.appid) {
  console.error('manifest.json 与 project.config.json 必须配置同一个真实小程序 AppID。');
  process.exit(1);
}
const cli = fileURLToPath(new URL('../node_modules/@dcloudio/vite-plugin-uni/bin/uni.js', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'build', '-p', 'mp-weixin'], { cwd: directory, stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
