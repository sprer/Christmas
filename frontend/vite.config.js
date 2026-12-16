import { defineConfig } from 'vite';
import uni from '@dcloudio/vite-plugin-uni';
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [uni(), {
    name: 'winter-local-review-page',
    closeBundle() {
      if (process.env.UNI_PLATFORM !== 'h5') return;
      const destination = resolve(__dirname, 'dist/build/h5');
      mkdirSync(destination, { recursive: true });
      for (const name of ['demo.html', 'features.html']) copyFileSync(resolve(__dirname, 'public', name), resolve(destination, name));
    }
  }],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8080' } },
  build: { sourcemap: false }
});
