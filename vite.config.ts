import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Not the Vite default: another app that was once served there can leave a service worker that answers instead. */
const WEB_PORT = 5180;
/** The API server's port, from the same places the server reads it. Some tools set PORT to the web port; that is not the API. */
const shellPort = process.env.PORT === String(WEB_PORT) ? undefined : process.env.PORT;
const filePort = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')).PORT : undefined;
const apiTarget = `http://localhost:${shellPort || filePort || 8787}`;

/** Writes sw.js with the files of this build. Fonts for other scripts are cached when first used. */
function serviceWorker(): Plugin {
  return {
    name: 'chronova-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const assets = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f) || /-latin-(wght|400)-normal.*\.woff2$/.test(f)).sort();
      const files = ['/', '/icon.svg', ...assets.map((f) => `/${f}`)];
      const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: { port: WEB_PORT, strictPort: true, proxy: { '/api': apiTarget } },
  preview: { port: 4173, proxy: { '/api': apiTarget } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
    css: false,
  },
});
