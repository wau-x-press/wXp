# wXp — rules for Claude

wXp is a construction estimating app for Papua New Guinea (currency Kina "K", timezone UTC+10).
React 18 + Vite + TypeScript + Tailwind + Radix/shadcn. One codebase for web (GitHub Pages),
Windows .exe (Electron) and, later, Android .apk (Capacitor — on hold; phones use the web app).

## Working with the owner
- Explain things in plain steps. He is new to GitHub, Electron and Android.
- Ask before anything expensive or hard to undo.
- **Hand-over rule:** as soon as the chat starts to lag, gets close to its context limit, or is about
  to start a big new build, say so straight away and hand over to a new chat *before* track is lost:
  update the continuation prompt (newest Version History entry) and give him the text to paste.
- Use past-chat search when earlier decisions or details are needed instead of guessing.

## Privacy (this repo is PUBLIC)
- Never put names, addresses, phone numbers, bank details, emails, client/project names or real
  prices in source, tests or docs. Only the app itself goes here.
- The start-up password is stored hashed (src/platform/gate.ts). Tests read it from WXP_TEST_PASSWORD.
- His save file and real-data ("golden") tests never go in the repo.

## Every change
- Add a Version History entry (getDefaultVersionHistory() in src/store.ts) with a full continuation
  prompt, and update the Help Guide (src/components/HelpGuide.tsx, What's New + sections).
- Update the page's help tour (src/pageHelp.ts) with every change. Steps point only at stable
  `data-tour="<mark>"` attributes (never button text); a new screen or button gets a mark and a step.
  `needs: '…'` makes a step optional (skipped when that thing doesn't exist yet), `only` limits it to
  desktop or phone, `reveal` opens what it needs first (src/lib/tour.ts: fold:<id>, page:<id>,
  mode:edit, takeoff:tab:<tab>, show:overview…).
- Run the tour check yourself before every push: `npm run build && node e2e/tours.cjs`
  (plus `WXP_DATA=<his backup>` for the real-data pass). It must print TOUR CHECK PASSED.
- Big features bump the middle version number, small fixes the last (package.json too).
- Saved-data structure change → bump CURRENT_SCHEMA (src/platform/schema.ts) + migration; field
  defaults go in migrateState (src/store.ts).
- Rollover database: quotes, prices, materials, notes and links only ever grow; nothing is removed
  unless he deletes it. All restores go through restoreFromBackup.
- Data lives in IndexedDB via src/platform/kv.ts (never localStorage). Platform code stays in src/platform/.
- Any new screen must also work on the phone layout (360 × 740).

## Before pushing
- `npx tsc -b`, `npm run build`, `WXP_TEST_PASSWORD=... npx vitest run`
- `node e2e/tours.cjs` (tour check: desktop, laptop, laptop 85 % zoom, phone; empty app, demo data,
  and his backup when WXP_DATA is set) — must pass.
- The other Playwright scripts in e2e/ (Electron: `xvfb-run -a node e2e/electron.cjs`).
- Update flow (owner's decision, 8 Dec 2026): each feature goes on its own branch with a pull
  request. GitHub Actions builds every open PR as a preview at …/wXp/preview/pr-N/ (beta test data,
  own cache). The owner tries the preview and merges into main himself. Main → the beta
  (…/wXp/beta/). "Release it" → version tag → .exe + main web app (…/wXp/app/). Don't push to main.
- Commit messages end with the Co-Authored-By / Claude-Session lines given in the session.

## Take-off (v5.5)
src/takeoff/: model.ts (elements, settings, trades), kinds.ts (element types → dimension-paper lines),
engine.ts (summary: waste % per trade, stock rounding), boq.ts (linked BOQ rows via takeoffKey),
match.ts (pricing new rows), rough.ts (rough estimate). UI: src/components/TakeoffPage.tsx.

## UI redesign (v5.6, in progress)
- Screen by screen, the owner picks which screen next (he tests the PR preview, no mock-ups first). Done: Take-Off,
  Page help tours (v5.7: src/components/TourOverlay.tsx + src/lib/tour.ts), FL Studio-style windows (v5.8).
  Next: the new look (shell, Overview/Dashboard, Look settings).
- Windows (v5.8, computer only): src/lib/windows.ts (useWindows, kv wxp_windows_v1 per desktop/laptop size,
  never in a save file) + src/components/ui/window-frame.tsx (WindowFrame) + the dock bar in App.tsx
  DesktopLayout. Marks: win-bar-<id>, win-min, win-max, win-close, dock, dock-<id>.
- FL Studio-style panels: `FoldPanel` (src/components/ui/fold-panel.tsx) and `usePanelFold(id)`
  (src/lib/panelFold.ts, kv wxp_panel_fold_v1). Fold state is per device and never goes in a save file.
- Fewer button rows: a page may take the Calc / Split / Print tools onto its own row (see TakeoffPage `toolbar`).
