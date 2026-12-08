import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Plugin } from 'vite';

/**
 * Emits /sw.js from scripts/sw-template.js:
 *  - precaches every built file (offline-first, installable)
 *  - serves /wxp-files/<id> from IndexedDB (uploads)
 *  - `__BUILD__` changes with the content, so the browser sees a new worker => "Update available" banner.
 */
const channel = () => (process.env.WXP_CHANNEL === 'beta' ? 'beta' : 'stable');
/** PR previews (pages.yml builds each open PR into …/preview/pr-N/): WXP_PREVIEW=pr-N gives it its own cache. */
const preview = () => (/^pr-\d+$/.test(process.env.WXP_PREVIEW || '') ? process.env.WXP_PREVIEW! : '');
export function wxpServiceWorker(): Plugin {
  const tpl = () => fs.readFileSync(path.resolve(__dirname, 'sw-template.js'), 'utf8');
  return {
    name: 'wxp-service-worker',
    apply: undefined,
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/sw.js') return next();
        res.setHeader('Content-Type', 'text/javascript'); res.setHeader('Service-Worker-Allowed', '/');
        res.end(tpl().replace('__PRECACHE__', '[]').replace('__BUILD__', '"dev"').replace('__CHANNEL__', JSON.stringify(channel())).replace('__PREVIEW__', JSON.stringify(preview())));
      });
    },
    generateBundle(_o, bundle) {
      const files = Object.keys(bundle);
      const hash = crypto.createHash('sha1');
      for (const f of files) { const b: any = bundle[f]; hash.update(f); hash.update(b.code ?? b.source ?? ''); }
      const build = hash.digest('hex').slice(0, 10);
      const extra = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/favicon.svg'];
      const list = [...new Set([...files, ...extra])];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: tpl().replace('__PRECACHE__', JSON.stringify(list)).replace('__BUILD__', JSON.stringify(build)).replace('__CHANNEL__', JSON.stringify(channel())).replace('__PREVIEW__', JSON.stringify(preview())) });
      if (channel() === 'beta') {
        // separate installable app for the test version
        const man = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/manifest.webmanifest'), 'utf8'));
        man.name = 'wXp BETA — test version'; man.short_name = 'wXp BETA'; man.id = './?beta';
        if (preview()) { man.name = `wXp preview ${preview()}`; man.short_name = `wXp ${preview()}`; man.id = `./?${preview()}`; }
        this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(man, null, 2) });
      }
    },
  };
}
