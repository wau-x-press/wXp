# wXp — standalone

Construction estimating / quantity surveying for PNG builders. A 1-for-1 rebuild of the Zite app `wxp-8` with
no Zite dependency. One codebase → static web app (installable PWA) → Windows `.exe` (Electron) → Android `.apk` (Capacitor).

Stack: React 18, Vite, TypeScript, Tailwind 3, Radix/shadcn, dnd-kit, recharts, pdf-lib. Currency: PNG Kina (K). Single user, no login.

```
npm install
npm run dev        # http://localhost:8080
npm run build      # tsc -b && vite build  → dist/ (static, deploy anywhere; also emits sw.js + manifest)
npm test           # unit tests (schema, kv/IndexedDB, file store, change-log cap)
WXP_DATA=/path/to/backup.json npm test   # also runs the golden check on your real data
node e2e/step1.cjs <backup.json> <outdir>   # headless import test against `npm run preview` (needs :4173)
node e2e/tours.cjs                          # Page Help tour check (after npm run build); WXP_DATA=<backup.json> adds a real-data pass
```

## Where things live
| Path | What |
|---|---|
| `src/` | The lifted wXp app (App, store, engine, types, lib/*, components/*). Untouched logic; giant files get cleaned up after the port. |
| `src/platform/kv.ts` | `localStorage` replacement: synchronous API over an in-memory mirror, persisted to **IndexedDB** (`wxp` DB, store `kv`). `main.tsx` awaits `kvReady` before first render. |
| `src/platform/idb.ts` | The single IndexedDB database: `kv`, `files`, `snapshots`. |
| `src/platform/files.ts`, `upload.ts` | Uploads → IndexedDB `files`, stored once (SHA-1 id). State holds the relative URL `wxp-files/<id>`; the service worker serves it. `useUpload()` keeps the old Zite shape. |
| `src/platform/schema.ts` | `CURRENT_SCHEMA` + `MIGRATIONS` + `upgradeBackup()`. Every export carries `schemaVersion`; files without it (all Zite-era backups) are schema 1. |
| `src/platform/api.ts` | The 20 old server endpoints, same names. Stubs that reject with `[NOT_YET_AVAILABLE]` until their build step (PDF → 5, folder backups → 6). |
| `src/platform/updates.ts`, `components/UpdateBanner.tsx` | Service-worker registration and the "new version ready" banner. |
| `scripts/sw-template.js`, `scripts/vite-sw-plugin.ts` | Service worker (offline app shell, serves `wxp-files/*`), build-hash versioned. |

## Rules carried over
* Never use `localStorage` — use `kv` (same API).
* Add a version-history entry after every change (`getDefaultVersionHistory()` in `store.ts`); bump `CURRENT_SCHEMA` + add a migration when the saved shape changes.
* Currency is Kina (K); branding is "wXp" only.


## Step 5 additions (v4.4)
- `src/platform/pdf/` — all PDF makers. `renderHtml.ts` turns HTML into a PDF in the browser (page = `[data-sheet]` or `.page`, else the flow is cut to the `@page` size). Electron will later swap in Chromium's real `printToPDF` behind the same function (selectable text, smaller files).
- `src/platform/drawingFiles.ts` — drawing files are stored once in IndexedDB; the register keeps `fileUrl` (`wxp-files/<id>`) and `driveFileId` = `local:<id>` (old field name kept so lifted screens work). Zite-era ids (no `local:` prefix) mean "file missing - link it".
- `src/platform/workspace.ts` — the projects folder: `<folder>/<Project>/Drawings` and `<folder>/<Project>/Final`.


## Versions and releases
`package.json` "version" is the single source of truth (web, .exe and .apk all show it). Big feature = middle number (5.1, 5.2), small tweak = last number (5.1.1), a new era = first number. Every release adds a Version History entry in `src/store.ts` and, if saved data changed, bumps `CURRENT_SCHEMA`.

## Windows app (v5.1)
`electron/` is the .exe shell (same `dist/` build, served at the fixed address `wxp://app/`). `src/platform/electron.ts` is the bridge the screens use (`window.wxpDesktop`), `src/platform/nodeFs.ts` makes real Windows folders look like the browser's folder handles. Try it: `npm run desktop`. Installer + portable zip: GitHub Actions (`.github/workflows/release.yml`) on every published release. Step-by-step: `docs/WINDOWS_AND_GITHUB_GUIDE.md`. Tests: `xvfb-run -a node e2e/electron.cjs <outdir>` (add `WXP_EXE=<packaged exe>` to test a packaged build).
