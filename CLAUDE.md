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
- Add a Version History entry (getDefaultVersionHistory() in src/versionHistory.ts — loaded lazily, never stored in state) with a full continuation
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
- Update flow (owner's latest decision, 8 Dec 2026): NO preview PRs. Finish the build, run every check
  above, then push straight to main (= the beta, …/wXp/beta/) and tell him; he tests in beta.
  "Release it" → version tag → .exe + main web app (…/wXp/app/).
- Commit messages end with the Co-Authored-By / Claude-Session lines given in the session.

## Take-off (v5.5, deepened v6.1)
src/takeoff/: model.ts (elements, settings, trades in ASMM order), lib.ts (shared helpers, Field/Kind types:
'ref' fields, `more` row columns, `when`, Kind.single/upgrade), kinds.ts (core kinds), services.ts (electrical,
plumbing, septic), joinery.ts (cabinets), consumables.ts, check.ts (Project Check + review pack),
engine.ts (upgradeTakeoff: old inputs upgrade when read; summary: waste % per trade, stock rounding),
boq.ts (linked BOQ rows via takeoffKey — keep keys stable when changing a kind), match.ts, rough.ts.
UI: src/components/TakeoffPage.tsx (one shared RowsEditor for every table) + TakeoffCheck.tsx (step 4).
v6.2 SketchUp import: src/takeoff/sketchup.ts (file format 'wxp-takeoff' v1, one 'sketchup' element, summary keys
su.<line>.<size>[.<material>] — keep stable; never remove hand-added rows), SketchupImport.tsx, flagMissingPrices
(boq.ts, PriceEntry.unpriced, Prices ▸ Price missing), project folders in workspace.ts (createProjectFolder,
workspaceInfo().missing), quote stages in src/takeoff/quote.ts + QuotePanel.tsx (Take-Off step 5, AppState.quoteDocs).

## UI redesign (v6.0 — new look done)
- Done: Take-Off (v5.6), page help tours (v5.7: src/components/TourOverlay.tsx + src/lib/tour.ts), windows (v5.8),
  new look (v6.0). Next: whatever he reports from testing a real project (a house).
- Free floating windows (v6.0, computer only): src/lib/windows.ts (useWindows, kv wxp_windows_v2 per desktop/laptop
  size, rects as fractions of the desk + z-order + page per page window; never in a save file), FloatingDesk +
  WindowFrame in src/components/ui/window-frame.tsx (drag, 8 resize handles, edge snapping, snap menu), dock in
  App.tsx DesktopLayout (Pairs, Reset view). Page windows work/work2/work3; only the active one answers app-wide
  events (src/lib/windowRole.ts). Marks: win-bar-<id>, win-min, win-max, win-close, win-snap, dock, dock-<id>,
  dock-pairs, dock-reset, beside-*.
- Reset view: src/lib/resetView.ts (windows, extras, dialogs, folds, zoom 100 %, scroll). Data and Look untouched.
- Look settings: src/lib/look.ts + src/components/LookSettings.tsx, per device (kv wxp_look_v1), CSS variables under
  html[data-theme][data-accent][data-text][data-spacing] in src/index.css.
- Navigation: BOQ ▾, Take-Off, Drawings, 3D Draft, Prices up front, the rest under More ▾; spare BOQ tools under ⋯.
- FL Studio-style panels: `FoldPanel` (src/components/ui/fold-panel.tsx) and `usePanelFold(id)`
  (src/lib/panelFold.ts, kv wxp_panel_fold_v1). Fold state is per device and never goes in a save file.
- Fewer button rows: a page may take the Calc / Split / Print tools onto its own row (see TakeoffPage `toolbar`).

## Business admin (v6.2)
src/business/model.ts (pure: clients, suppliers, jobs + stages/variations/costs, invoices, payments, numbering
PREFIX-TYPE-YEAR-001 with counters that never go down, dashboard, mergeBusiness rollover, CSV) + src/business/store.ts
(kv wxp_business_v1, useBusiness, nextDocNumber/getJob/ensureJob/setJobStage for other features). App-wide, not in AppState;
travels in save files as top-level `business`, merged in restoreFromBackup. UI: src/components/business/ (page id 'business',
tour marks biz-*, reveals biz:tab:<tab>, biz:job, biz:invoice). No payroll / full accounts (CSV for the accountant).
