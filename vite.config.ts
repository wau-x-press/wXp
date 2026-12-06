import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { wxpServiceWorker } from './scripts/vite-sw-plugin';
import pkg from './package.json' with { type: 'json' };

// Relative base so the same build runs from a sub-path (GitHub Pages), the root of a
// static host, Electron (file/app protocol) and Capacitor (https://localhost).
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __WXP_CHANNEL__: JSON.stringify(process.env.WXP_CHANNEL === 'beta' ? 'beta' : 'stable') },
  build: { target: 'es2022', sourcemap: false, reportCompressedSize: false, chunkSizeWarningLimit: 2500 },
  server: { host: true, port: 8080 },
  plugins: [react(), wxpServiceWorker()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: { '@': path.resolve(__dirname, './src') },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'], setupFiles: ['./src/test-setup.ts'] },
} as any);
