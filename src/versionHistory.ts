// Built-in Version History (the app's build log with continuation prompts). v6.0: loaded only
// when Version History opens (dynamic import), so this ~300 KB of text no longer slows start-up and
// is no longer stored in the saved state. Ids are 'vh_<digits>'.
import type { VersionEntry } from './types';


export function getDefaultVersionHistory(): VersionEntry[] {
  return [
    {
      "id": "vh_601",
      "version": "6.0.1",
      "timestamp": "2026-12-08T16:30:00+10:00",
      "title": "Smooth window snapping (no more freeze), Zite picture tool moved out of the File menu — released as the .exe and main web app",
      "description": "Dragging or resizing a window no longer makes the pages inside redraw on every mouse movement: a window slides as one piece while you drag it, an outline shows the new size while you resize, and the pages redraw once when you let go. This stops the freeze and 'not responding' message when snapping with 3D or Drawings open. The old 'Save Zite images into wXp' item is gone from the File menu; the Overview's What's left list offers it only while a project still has old Zite pictures. In a half-width Take-Off window the step row now wraps, so Add element and Calc / Split / Print stay visible, and measured counts show whole numbers. Checked that drawings, 3D sketches (and their Insert into Drawings link) and take-off elements survive a reload. New Take-Off options: Plywood 19 mm flooring, Plywood 7 mm wall and ceiling linings, Shiplap (TGVJ) cladding and Laminate (clip-lock) room floors with underlay. Released as v6.0.1: the Windows app (.exe) and the main web app (/app/) move from v5.2.0 to this version.",
      "conversationLog": "Owner: 'it froze a little and windows said its unresponsive' when snapping; 'the zite image, if its redundant then remove it'; 'release an exe' (then: 'an actual exe, not beta, release it'). Measured long tasks with his backup in Playwright (perf script: pairs, drag+snap, border resize, reset). Cause: setLive per pointermove re-laid out the window contents (3D canvas, drawing viewer, BOQ table). Fix in window-frame.tsx (transform on slot refs, ghost outlines, rAF throttle, commit on pointerup). Header File menu item removed; ProjectDashboard What's left 'zite' to-do; e2e/step2.cjs opens the dialog by event. Released v6.0.1 as a normal GitHub release (tag v6.0.1).",
      "continuationPrompt": "# Prompt for the next chat (paste this; work on github.com/wau-x-press/wXp; attach my dark-teal reference dashboard screenshot and, for the golden tests, my backup .json — it stays private, never in the repo)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v6.0.1**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/versionHistory.ts, getDefaultVersionHistory — loaded only when Version History opens).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx, What's New + sections) with the version number AND its page's tour (src/pageHelp.ts, stable data-tour marks). The tour check must pass.\n- Before shipping: npx tsc -b, npm run build, npm test (with WXP_DATA=<my backup json>), node e2e/tours.cjs (add WXP_DATA=<my backup json> for the real-data pass; it must print TOUR CHECK PASSED), the other Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v6.0.1 (8 Dec 2026, after my first look at v6.0.0): (1) snapping/resizing froze a slower PC (\"not responding\"): FloatingDesk no longer re-renders the pages during a drag. Moving slides the window with a CSS transform, resizing shows outline ghosts (data-win-ghost), pointer moves are handled once per animation frame, and the layout is saved once on release (3D + Drawings resize went from ~6.7 s of lag to none in the test). (2) 'Save Zite images into wXp…' removed from the File menu; the rescue dialog (RescueImagesDialog, OPEN_RESCUE_IMAGES_EVENT) is offered from the Overview's What's left list only while saved data still has Zite links (scanRemoteImages; RESCUE_DONE_EVENT rescans). (2b) TakeoffPage step row: flex-wrap on computer (was a hidden-scrollbar row that hid the Add element button and toolbar at half width); fmtM shows counts as whole numbers. Persistence check (drawings, 3D sketch + Insert into Drawings, take-off) passes after reload. (2c) kinds.ts options: floorFrame 'Plywood 19 mm', walls lining 'Plywood 7 mm' + cladding 'Shiplap (TGVJ)' (linear like weatherboard, key clad.shiplap), roof ceilSheet and rooms ceiling 'Plywood 7 mm', rooms floor 'Laminate (clip-lock)' (fin.laminate packs ≈2.2 m², fin.underlay rolls ≈15 m²); house.test.ts adds a made-up high-set house using them (hip roof, verandah roof, two stairs, wet areas). (3) RELEASED (Owner: 'release it', a normal release, not a beta app): GitHub release v6.0.1 builds the .exe (installed apps auto-update) and moves the main web app /app/ from v5.2.0 to v6.0.1. Dock 'Side by side' items have marks pair-3d-drawings, pair-drawings-takeoff, pair-boq-prices.\n\nEarlier status (v6.0.0) = THE NEW LOOK + FREE WINDOWS, TAKE-OFF READY (8 Dec 2026, my answers: free floating windows; Reset view = full reset incl. zoom; dark teal default + Look settings; Overview = labelled KPIs + charts + What's left; BOQ/Take-Off/Drawings/3D/Prices up front, rest behind More; first real project = a house; faster start-up). Computer layout (App.tsx DesktopLayout + src/components/ui/window-frame.tsx FloatingDesk): every window floats freely (drag by the title bar, resize from any edge or corner, edge snapping like Windows: drag to the left/right edge = half, top = maximise, corners = quarter; the ⧉ snap menu (win-snap) does the same). Windows: overview, work, work2, work3 (up to three page windows, each its own page), prices, notes, calc. src/lib/windows.ts keeps rectangles as fractions of the desk, a z-order and the page of each page window, per size in kv wxp_windows_v2 (v1 is migrated; never in a save file); snapping a window onto a half moves the window that was there to the other half; closing a window lets its neighbour grow back. Dock (tour dock): dock-overview, dock-boq/takeoff/drawings/3dDraft, dock-prices/notes/calc, Pairs ▾ (dock-pairs: Take-Off + BOQ, 3D + Drawings, BOQ + Prices…, pair-takeoff-boq), Reset view (dock-reset). Shift-click a page tab/dock chip or 'Open beside' opens it in a second window side by side. Only the active window answers app-wide events (src/lib/windowRole.ts). RESET VIEW (src/lib/resetView.ts; header button reset-view, View menu, dock, Ctrl+Alt+0): windows back to default, extra windows/notes/calc closed, dialogs closed, fold panels reset, zoom 100 %, pages scrolled to top; data and Look untouched. LOOK SETTINGS (src/lib/look.ts + src/components/LookSettings.tsx, palette button look-open, View ▸ Look settings…): theme Dark teal (default) / Classic dark / Light / High contrast, accent colour, text size, spacing, wallpaper (built-in or own picture, downscaled) with dim and blur; per device (kv wxp_look_v1, wxp_look_wallpaper_v1), applied by applyLook() in main.tsx through html[data-theme|data-accent|data-text|data-spacing] CSS variables in src/index.css. NAVIGATION (CenterPanel desktop, tour top-tabs): one row — BOQ ▾ (category menu) ⋮, Take-Off, Drawings, 3D Draft, Prices, then More ▾ (all other pages, grouped); BOQ spare tools behind ⋯ (page-more); phone unchanged. OVERVIEW (ProjectDashboard): three labelled KPIs 'BOQ total' (with its source picker), 'Rough estimate', 'Take-off materials', a priced ring (overview-chart), BOQ part bars (overview-progress) and a What's left list (overview-todo: project name, rough estimate, client approval, take-off elements and errors, take-off rows not in the BOQ, unpriced rows, BOQ rows with no rate or no supplier quote). TAKE-OFF: stumps, stair stringers, handrails, verandah posts, rafters and lintels are ordered as whole stock lengths per piece (TOLine.whole, SumRow.pieceLengths, engine order = max(stock qty, pieces)); studs keep the v26f method. New made-up public test src/takeoff/house.test.ts (12 x 8 house with verandah). FASTER START: Version History text moved to src/versionHistory.ts (lazy chunk) and no longer stored in state (migrateState strips built-in vh_<digits> entries); Price Database window is lazy; main chunk 2.34 MB -> 1.8 MB. No saved-data schema change. Tour check: 956 steps pass (empty + demo) on desktop, laptop, laptop 85 % and phone, plus my backup pass. UPDATE FLOW (latest, 8 Dec 2026): NO preview PRs — Claude finishes the build, runs every check, and pushes straight to main (= beta, https://wau-x-press.github.io/wXp/beta/); I test in beta. 'Release it' still tags a version for the main app and the .exe.\n\nEarlier status (v5.8.0): first FL Studio-style windows (Overview, Work, Prices, minimise/maximise/close, dock bar), now replaced by the free windows above.\n\nEarlier status (v5.7.0): v5.7.0 REBUILDS THE PAGE HELP TOURS (step 2a done). Engine: src/components/TourOverlay.tsx (rendered through a portal on <body>; dims the page with a spotlight hole, pulsing ring .wxp-tour-pulse, animated arrow .wxp-tour-nudge-x/y between card and part, 'Step n of N' + progress bar, Back/Next, ← → Esc; handles the View ▸ zoom (CSS zoom on <html>) by converting screen px to page px) and src/lib/tour.ts (findTourTarget: first shown element for a list of marks, state ok/missing/hidden/offscreen using the part cut by the window and every scrolling parent; runReveal: 'fold:<panel id>' opens a FoldPanel and folds it back when the tour ends, 'page:<id>', 'mode:edit' (phone only), anything else = 'wxp:tour-reveal' event heard with useTourReveal; GOTO_PAGE_EVENT 'wxp:goto-page' handled in App (boq = first category; phone switches to Work)). Steps (src/pageHelp.ts): TourStep { target: mark | marks[], title, body, reveal?, only?: 'desktop'|'phone', needs? }. target names data-tour marks only (no text: selectors any more); `needs` = optional step, skipped when the part is not there (pre-skipped at start when it needs no reveal, so the counter is right); stepsFor(steps, phone) filters by layout. Tours for every page: boq, takeoff (NEW page help entry with tasks/terms/tips; tour covers 1-2-3 steps, rough inputs/price/approve, Add element, element list + fold strip, measurements, Workings, Summary + Add to BOQ, Settings concrete/waste, fold buttons, constants, Calc/Split/Print), timber, compare, dashboard, cover, drawings, 3dDraft, invoice, rentInvoice, poster, photoId, and the App basics tour (sections, page tabs, menus, project, search, undo, saved, notepad, activity log, page help/Menu, Final Package, Overview, Prices, phone Work + View|Edit). ~120 data-tour marks now exist (CenterPanel table headers col-*, row-* marks, page-tools/preview/templates/refresh-links/split-view/print-pdf/calc, builds/final-list, Header search/undo/notepad/activity-log/page-help/menus/project/save-status, App overview-panel/prices-panel/project-settings/nav-<tab>, FoldPanel `tour` prop + fold-button, cover-<area>, invoice-*, rent-*, poster-*, photo-*, drawings-*, draft-*, takeoff-*, rough-*, settings-*). TakeoffPage listens for takeoff:tab:<rough|takeoff|summary|settings>, takeoff:list, takeoff:element; App/MobileLayout for show:overview / show:prices / show:work. TOUR CHECK: e2e/tours.cjs starts its own vite preview (port 4181, needs a fresh `npm run build`), skips the start-up password by setting the session 'unlocked' flag in the test browser (or types WXP_TEST_PASSWORD if set), and on desktop 1600x950, laptop 1366x768, laptop at 85 % zoom and phone 360x740 runs every page tour + the basics tour in 3 passes: empty app (every step without `needs` must be on screen), demo (adds a made-up BOQ row, a build, a take-off slab, a 1x1 PNG drawing and sketch through the UI; optional steps must show too except ALLOW_SKIP), and backup (only with WXP_DATA). It FAILS on any part missing/hidden/off-screen, a step card covering a small part, a missing arrow, a card off the screen, Next not moving on, or a page error. Options TOUR_ONLY=boq,takeoff, TOUR_LAYOUTS=phone, TOUR_PASSES=demo, TOUR_SHOTS=<dir> (screenshots of failures). v5.7.0 result: 680 steps empty+demo and 352 steps with my backup, all passing. Small UI changes that came with it: desktop page sub-tabs are a real flex group (was display:contents), compare's empty message sits at the top on a phone, the old sticky-note data-tour mark moved to the row-number cell. No saved-data change (CURRENT_SCHEMA unchanged). Earlier in the redesign — v5.6.0: Take-Off steps numbered 1 Rough estimate › 2 Measure › 3 Summary & BOQ with Settings as a gear; CenterPanel passes Calc / Split / Print-PDF into TakeoffPage's `toolbar` prop; FL Studio-style fold panels src/lib/panelFold.ts (usePanelFold(id, foldedByDefault), kv wxp_panel_fold_v1, per device, never in save files) + src/components/ui/fold-panel.tsx (FoldPanel); Workings is one dimension-paper table. v5.5.2: save files no longer carry viewMode; take-off roof framing → Roofing, floor framing/stairs/decks → Foundation (boqTradeFor); BOQ rows with a takeoffKey show a ruler mark; pages load on demand (React.lazy). v5.5.1 web start page with Open wXp / Test version (beta). v5.5.0 the full TAKE-OFF (src/takeoff/: model, kinds, engine, boq, match, rough; UI src/components/TakeoffPage.tsx); public tests src/takeoff/takeoff.test.ts use made-up numbers only.\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n0. HAND-OVER RULE (mine, also in CLAUDE.md): as soon as a chat lags, nears its limit, or is about to start a big new build, tell me straight away and hand over to a new chat with a full continuation prompt before we lose track. Search my past chats for earlier decisions instead of guessing.\n1. APK IS ON HOLD. Desktop (.exe) and web first; phones use the web version (Add to Home screen) for now.\n2. UI REDESIGN — THE NEXT BUILD (my words, 7 Dec 2026: \"fix the help guide tour, test it yourself and make sure it passes, every update must update it too; use arrows, highlights and animations so I understand what I'm looking at; do the FL Studio-style tabs where I open, minimise, full screen inside the app; make the UI look like the screenshot I gave\"). Look, flow and navigation come FIRST; only after I'm happy do I test the Take-Off on a real project and we fix it as we go.\n a) DONE in v5.7.0 — page help tours rebuilt (see Status). STANDING RULE (in CLAUDE.md): every update must update its page's tour and the Help Guide, and `node e2e/tours.cjs` must print TOUR CHECK PASSED before every push. When a new screen or button is added, give it a data-tour mark and a tour step.\n b) DONE in v5.8.0 — FL STUDIO-STYLE WINDOWS (see Status). Original ask: FL STUDIO-STYLE WINDOWS inside the app (v5.6.0 only added fold panels inside the Take-Off). BOQ, Take-Off, Drawings, Prices, Overview, Notes and Calc each sit in a panel with a title bar and buttons: minimise (shrinks to a tab in a dock bar), maximise / full screen inside the app, restore, close/reopen; layout remembered per device (build on src/lib/panelFold.ts + FoldPanel, kv, never in the save file). The phone keeps its Section/Page drop-downs and bottom bar. Give every new window part a data-tour mark and add tour steps (minimise, maximise, dock bar) so the tour check covers them.\n c) DONE in v6.0.0 — NEW LOOK like my reference screenshot (dark teal dashboard: big KPI numbers on top, rounded cards, ring gauges, sparklines, monthly bars with quarter totals; it is a third-party template, so ideas only, never its branding). Start with the shell (header, tab rows, left Project Overview sidebar, which also shows a different total from the Rough estimate without saying which estimate it is) and the Overview/Dashboard. Then Look settings: themes (dark, light, high contrast), accent colour, text size and spacing, card style, wallpapers (built-in or my own picture, with dim + blur), remembered per device.\n Work screen by screen, push each step to beta for me to test (no mock-ups first), and hand over to a new chat before the context runs low.\n3. Faster start-up, part 2 (partly DONE in v6.0.0, main chunk now 1.8 MB; next: lazy PrintView). Was: the main JS chunk is 2.27 MB. Biggest wins: getDefaultVersionHistory() text (~300 KB of strings in src/store.ts) is merged into saved state at start-up (migrateState) — load it only when Version History opens and stop storing it in state; lazy-load PrintView/PricingDatabaseTab where possible.\n4. NOW: I test v6.0.0 in beta with my first real project (a house). Fix whatever I report, small fixes = last version number.\n5. On \"release it\": tag the version so the main web app and the .exe update (v6.0.1 is released: the main web app and .exe are on v6.0.1).\n6. Later: official BOQ print with a District / Tender switch; templates from standard building designs; measuring from PDF/DXF drawings; then the APK; then the company roadmap stages (project management, offline site diary, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow (latest, 8 Dec 2026): Claude Code builds + runs every check, then pushes straight to main (= beta); no preview PRs; I test in beta -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_600",
      "version": "6.0.0",
      "timestamp": "2026-12-08T15:30:00+10:00",
      "title": "New look: free floating windows side by side, one-click Reset view, Look settings, a clearer Overview, five daily pages up front",
      "description": "On a computer every page is a window you can drag, resize and snap to a half or quarter of the screen like Windows, so Take-Off and BOQ, or 3D and Drawings, sit side by side (Pairs in the dock does it in one click; Shift-click a tab opens it beside). Reset view puts every window back, closes the extras, folds panels back and sets zoom to 100 %. New Look settings: Dark teal (default), Light, High contrast, accent colour, text size, spacing and wallpapers. The Overview shows three labelled totals (BOQ total, Rough estimate, Take-off materials), a priced ring, part bars and a What's left list. BOQ, Take-Off, Drawings, 3D Draft and Prices are up front; the rest is under More. Stumps, posts, stringers, rafters and lintels are ordered as whole lengths. The app starts faster.",
      "conversationLog": "The owner answered 7 planning questions one at a time (plan kept privately). Built: windows.ts rewrite (wxp_windows_v2, rect/z/pages, snapLayout, makeRoom, giveBack, pair, openBeside), FloatingDesk + WindowFrame, windowRole.ts, resetView.ts, panelFold resetFolds, look.ts + LookSettings.tsx + theme CSS, CenterPanel one-row nav + More + BOQ ⋯ tools, ProjectDashboard KPIs/ring/bars/What's left, versionHistory.ts lazy, takeoff whole-piece ordering + house.test.ts, Help Guide (What's New 6.0.0, Windows/Look/Overview sections), pageHelp basics tour steps (win-snap, dock-pairs, reset, look-open, top tabs, More). Checked as designer, tester and estimator: snapping, pairs, reset, themes, phone Overview, a made-up house take-off into the BOQ, and a private pass with the owner's backup.",
      "continuationPrompt": "# Prompt for the next chat (paste this; work on github.com/wau-x-press/wXp; attach my dark-teal reference dashboard screenshot and, for the golden tests, my backup .json — it stays private, never in the repo)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v6.0.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/versionHistory.ts, getDefaultVersionHistory — loaded only when Version History opens).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx, What's New + sections) with the version number AND its page's tour (src/pageHelp.ts, stable data-tour marks). The tour check must pass.\n- Before shipping: npx tsc -b, npm run build, npm test (with WXP_DATA=<my backup json>), node e2e/tours.cjs (add WXP_DATA=<my backup json> for the real-data pass; it must print TOUR CHECK PASSED), the other Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v6.0.0 = THE NEW LOOK + FREE WINDOWS, TAKE-OFF READY (8 Dec 2026, my answers: free floating windows; Reset view = full reset incl. zoom; dark teal default + Look settings; Overview = labelled KPIs + charts + What's left; BOQ/Take-Off/Drawings/3D/Prices up front, rest behind More; first real project = a house; faster start-up). Computer layout (App.tsx DesktopLayout + src/components/ui/window-frame.tsx FloatingDesk): every window floats freely (drag by the title bar, resize from any edge or corner, edge snapping like Windows: drag to the left/right edge = half, top = maximise, corners = quarter; the ⧉ snap menu (win-snap) does the same). Windows: overview, work, work2, work3 (up to three page windows, each its own page), prices, notes, calc. src/lib/windows.ts keeps rectangles as fractions of the desk, a z-order and the page of each page window, per size in kv wxp_windows_v2 (v1 is migrated; never in a save file); snapping a window onto a half moves the window that was there to the other half; closing a window lets its neighbour grow back. Dock (tour dock): dock-overview, dock-boq/takeoff/drawings/3dDraft, dock-prices/notes/calc, Pairs ▾ (dock-pairs: Take-Off + BOQ, 3D + Drawings, BOQ + Prices…, pair-takeoff-boq), Reset view (dock-reset). Shift-click a page tab/dock chip or 'Open beside' opens it in a second window side by side. Only the active window answers app-wide events (src/lib/windowRole.ts). RESET VIEW (src/lib/resetView.ts; header button reset-view, View menu, dock, Ctrl+Alt+0): windows back to default, extra windows/notes/calc closed, dialogs closed, fold panels reset, zoom 100 %, pages scrolled to top; data and Look untouched. LOOK SETTINGS (src/lib/look.ts + src/components/LookSettings.tsx, palette button look-open, View ▸ Look settings…): theme Dark teal (default) / Classic dark / Light / High contrast, accent colour, text size, spacing, wallpaper (built-in or own picture, downscaled) with dim and blur; per device (kv wxp_look_v1, wxp_look_wallpaper_v1), applied by applyLook() in main.tsx through html[data-theme|data-accent|data-text|data-spacing] CSS variables in src/index.css. NAVIGATION (CenterPanel desktop, tour top-tabs): one row — BOQ ▾ (category menu) ⋮, Take-Off, Drawings, 3D Draft, Prices, then More ▾ (all other pages, grouped); BOQ spare tools behind ⋯ (page-more); phone unchanged. OVERVIEW (ProjectDashboard): three labelled KPIs 'BOQ total' (with its source picker), 'Rough estimate', 'Take-off materials', a priced ring (overview-chart), BOQ part bars (overview-progress) and a What's left list (overview-todo: project name, rough estimate, client approval, take-off elements and errors, take-off rows not in the BOQ, unpriced rows, BOQ rows with no rate or no supplier quote). TAKE-OFF: stumps, stair stringers, handrails, verandah posts, rafters and lintels are ordered as whole stock lengths per piece (TOLine.whole, SumRow.pieceLengths, engine order = max(stock qty, pieces)); studs keep the v26f method. New made-up public test src/takeoff/house.test.ts (12 x 8 house with verandah). FASTER START: Version History text moved to src/versionHistory.ts (lazy chunk) and no longer stored in state (migrateState strips built-in vh_<digits> entries); Price Database window is lazy; main chunk 2.34 MB -> 1.8 MB. No saved-data schema change. Tour check: 956 steps pass (empty + demo) on desktop, laptop, laptop 85 % and phone, plus my backup pass. UPDATE FLOW (latest, 8 Dec 2026): NO preview PRs — Claude finishes the build, runs every check, and pushes straight to main (= beta, https://wau-x-press.github.io/wXp/beta/); I test in beta. 'Release it' still tags a version for the main app and the .exe.\n\nEarlier status (v5.8.0): first FL Studio-style windows (Overview, Work, Prices, minimise/maximise/close, dock bar), now replaced by the free windows above.\n\nEarlier status (v5.7.0): v5.7.0 REBUILDS THE PAGE HELP TOURS (step 2a done). Engine: src/components/TourOverlay.tsx (rendered through a portal on <body>; dims the page with a spotlight hole, pulsing ring .wxp-tour-pulse, animated arrow .wxp-tour-nudge-x/y between card and part, 'Step n of N' + progress bar, Back/Next, ← → Esc; handles the View ▸ zoom (CSS zoom on <html>) by converting screen px to page px) and src/lib/tour.ts (findTourTarget: first shown element for a list of marks, state ok/missing/hidden/offscreen using the part cut by the window and every scrolling parent; runReveal: 'fold:<panel id>' opens a FoldPanel and folds it back when the tour ends, 'page:<id>', 'mode:edit' (phone only), anything else = 'wxp:tour-reveal' event heard with useTourReveal; GOTO_PAGE_EVENT 'wxp:goto-page' handled in App (boq = first category; phone switches to Work)). Steps (src/pageHelp.ts): TourStep { target: mark | marks[], title, body, reveal?, only?: 'desktop'|'phone', needs? }. target names data-tour marks only (no text: selectors any more); `needs` = optional step, skipped when the part is not there (pre-skipped at start when it needs no reveal, so the counter is right); stepsFor(steps, phone) filters by layout. Tours for every page: boq, takeoff (NEW page help entry with tasks/terms/tips; tour covers 1-2-3 steps, rough inputs/price/approve, Add element, element list + fold strip, measurements, Workings, Summary + Add to BOQ, Settings concrete/waste, fold buttons, constants, Calc/Split/Print), timber, compare, dashboard, cover, drawings, 3dDraft, invoice, rentInvoice, poster, photoId, and the App basics tour (sections, page tabs, menus, project, search, undo, saved, notepad, activity log, page help/Menu, Final Package, Overview, Prices, phone Work + View|Edit). ~120 data-tour marks now exist (CenterPanel table headers col-*, row-* marks, page-tools/preview/templates/refresh-links/split-view/print-pdf/calc, builds/final-list, Header search/undo/notepad/activity-log/page-help/menus/project/save-status, App overview-panel/prices-panel/project-settings/nav-<tab>, FoldPanel `tour` prop + fold-button, cover-<area>, invoice-*, rent-*, poster-*, photo-*, drawings-*, draft-*, takeoff-*, rough-*, settings-*). TakeoffPage listens for takeoff:tab:<rough|takeoff|summary|settings>, takeoff:list, takeoff:element; App/MobileLayout for show:overview / show:prices / show:work. TOUR CHECK: e2e/tours.cjs starts its own vite preview (port 4181, needs a fresh `npm run build`), skips the start-up password by setting the session 'unlocked' flag in the test browser (or types WXP_TEST_PASSWORD if set), and on desktop 1600x950, laptop 1366x768, laptop at 85 % zoom and phone 360x740 runs every page tour + the basics tour in 3 passes: empty app (every step without `needs` must be on screen), demo (adds a made-up BOQ row, a build, a take-off slab, a 1x1 PNG drawing and sketch through the UI; optional steps must show too except ALLOW_SKIP), and backup (only with WXP_DATA). It FAILS on any part missing/hidden/off-screen, a step card covering a small part, a missing arrow, a card off the screen, Next not moving on, or a page error. Options TOUR_ONLY=boq,takeoff, TOUR_LAYOUTS=phone, TOUR_PASSES=demo, TOUR_SHOTS=<dir> (screenshots of failures). v5.7.0 result: 680 steps empty+demo and 352 steps with my backup, all passing. Small UI changes that came with it: desktop page sub-tabs are a real flex group (was display:contents), compare's empty message sits at the top on a phone, the old sticky-note data-tour mark moved to the row-number cell. No saved-data change (CURRENT_SCHEMA unchanged). Earlier in the redesign — v5.6.0: Take-Off steps numbered 1 Rough estimate › 2 Measure › 3 Summary & BOQ with Settings as a gear; CenterPanel passes Calc / Split / Print-PDF into TakeoffPage's `toolbar` prop; FL Studio-style fold panels src/lib/panelFold.ts (usePanelFold(id, foldedByDefault), kv wxp_panel_fold_v1, per device, never in save files) + src/components/ui/fold-panel.tsx (FoldPanel); Workings is one dimension-paper table. v5.5.2: save files no longer carry viewMode; take-off roof framing → Roofing, floor framing/stairs/decks → Foundation (boqTradeFor); BOQ rows with a takeoffKey show a ruler mark; pages load on demand (React.lazy). v5.5.1 web start page with Open wXp / Test version (beta). v5.5.0 the full TAKE-OFF (src/takeoff/: model, kinds, engine, boq, match, rough; UI src/components/TakeoffPage.tsx); public tests src/takeoff/takeoff.test.ts use made-up numbers only.\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n0. HAND-OVER RULE (mine, also in CLAUDE.md): as soon as a chat lags, nears its limit, or is about to start a big new build, tell me straight away and hand over to a new chat with a full continuation prompt before we lose track. Search my past chats for earlier decisions instead of guessing.\n1. APK IS ON HOLD. Desktop (.exe) and web first; phones use the web version (Add to Home screen) for now.\n2. UI REDESIGN — THE NEXT BUILD (my words, 7 Dec 2026: \"fix the help guide tour, test it yourself and make sure it passes, every update must update it too; use arrows, highlights and animations so I understand what I'm looking at; do the FL Studio-style tabs where I open, minimise, full screen inside the app; make the UI look like the screenshot I gave\"). Look, flow and navigation come FIRST; only after I'm happy do I test the Take-Off on a real project and we fix it as we go.\n a) DONE in v5.7.0 — page help tours rebuilt (see Status). STANDING RULE (in CLAUDE.md): every update must update its page's tour and the Help Guide, and `node e2e/tours.cjs` must print TOUR CHECK PASSED before every push. When a new screen or button is added, give it a data-tour mark and a tour step.\n b) DONE in v5.8.0 — FL STUDIO-STYLE WINDOWS (see Status). Original ask: FL STUDIO-STYLE WINDOWS inside the app (v5.6.0 only added fold panels inside the Take-Off). BOQ, Take-Off, Drawings, Prices, Overview, Notes and Calc each sit in a panel with a title bar and buttons: minimise (shrinks to a tab in a dock bar), maximise / full screen inside the app, restore, close/reopen; layout remembered per device (build on src/lib/panelFold.ts + FoldPanel, kv, never in the save file). The phone keeps its Section/Page drop-downs and bottom bar. Give every new window part a data-tour mark and add tour steps (minimise, maximise, dock bar) so the tour check covers them.\n c) DONE in v6.0.0 — NEW LOOK like my reference screenshot (dark teal dashboard: big KPI numbers on top, rounded cards, ring gauges, sparklines, monthly bars with quarter totals; it is a third-party template, so ideas only, never its branding). Start with the shell (header, tab rows, left Project Overview sidebar, which also shows a different total from the Rough estimate without saying which estimate it is) and the Overview/Dashboard. Then Look settings: themes (dark, light, high contrast), accent colour, text size and spacing, card style, wallpapers (built-in or my own picture, with dim + blur), remembered per device.\n Work screen by screen, push each step to beta for me to test (no mock-ups first), and hand over to a new chat before the context runs low.\n3. Faster start-up, part 2 (partly DONE in v6.0.0, main chunk now 1.8 MB; next: lazy PrintView). Was: the main JS chunk is 2.27 MB. Biggest wins: getDefaultVersionHistory() text (~300 KB of strings in src/store.ts) is merged into saved state at start-up (migrateState) — load it only when Version History opens and stop storing it in state; lazy-load PrintView/PricingDatabaseTab where possible.\n4. NOW: I test v6.0.0 in beta with my first real project (a house). Fix whatever I report, small fixes = last version number.\n5. On \"release it\": tag the version so the main web app and the .exe update (the main web app and .exe are still on v5.2.0).\n6. Later: official BOQ print with a District / Tender switch; templates from standard building designs; measuring from PDF/DXF drawings; then the APK; then the company roadmap stages (project management, offline site diary, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow (latest, 8 Dec 2026): Claude Code builds + runs every check, then pushes straight to main (= beta); no preview PRs; I test in beta -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_580",
      "version": "5.8.0",
      "timestamp": "2026-12-08T12:30:00+10:00",
      "title": "FL Studio-style windows: Overview, Work (BOQ / Take-Off / Drawings) and Prices with minimise, maximise, restore and close, plus a dock bar",
      "description": "On a computer, Project Overview, the Work window (the page you are on: BOQ, Take-Off, Drawings and the rest) and Price Database are now windows with a title bar. − minimises a window into the new dock bar at the bottom, the square maximises it to fill the app (double-click the title bar does the same), ✕ closes it. The dock bar lists Overview, BOQ, Take-Off, Drawings, Prices, Notes and Calc: lit = open, glowing dot = minimised, grey = closed; click to open, restore or minimise. Notes and Calc have a minimise button too. The layout is remembered on this computer (desktop and laptop sizes separately) and never goes in a save file; Reset layout puts it back. The phone layout is unchanged. The App basics tour shows the windows, minimise, maximise and the dock bar.",
      "conversationLog": "New src/lib/windows.ts (useWindows, kv wxp_windows_v1 per size, FLOAT_WINDOW_EVENT) and src/components/ui/window-frame.tsx (WindowFrame). App.tsx DesktopLayout rewritten around windows + DockChip dock bar; old collapsed Overview/Prices strips and readPanelPref/writePanelPref use in App removed (prefs still read once for carry-over). NotepadFab/QuickCalculator onMinimise; notepad's outside-click ignores the dock chip. pageHelp.ts BASICS_TOUR: dock fallbacks + 4 desktop window steps; GLOBAL_TIPS updated. Header Reset layout title mentions windows. Web previews: pages.yml builds every open same-repo PR into site/preview/pr-N/ (WXP_CHANNEL=beta, WXP_PREVIEW=pr-N gives the service worker its own cache prefix and manifest), preview.yml re-dispatches pages.yml on PR open/sync/reopen/close. Tour check 944 steps passed (empty + demo, 4 layouts). No saved-data change (CURRENT_SCHEMA unchanged).",
      "continuationPrompt": "# Prompt for the next chat (paste this; work on github.com/wau-x-press/wXp; attach my dark-teal reference dashboard screenshot and, for the golden tests, my backup .json — it stays private, never in the repo)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.8.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx, What's New + sections) with the version number AND its page's tour (src/pageHelp.ts, stable data-tour marks). The tour check must pass.\n- Before shipping: npx tsc -b, npm run build, npm test (with WXP_DATA=<my backup json>), node e2e/tours.cjs (add WXP_DATA=<my backup json> for the real-data pass; it must print TOUR CHECK PASSED), the other Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.8.0 adds FL STUDIO-STYLE WINDOWS on the computer layout (step 2b done). src/lib/windows.ts: WinId overview|work|prices|notes|calc, WinMode open|min|closed, one maximised window; useWindows(size) with open/minimise/close/toggleMax/dockClick/reset; layout kept per device and per size (desktop vs laptop) in kv wxp_windows_v1, never in the save file (first run carries over the old wxp_panel_left/prices prefs). src/components/ui/window-frame.tsx WindowFrame: slim title bar (data-tour win-bar-<id>), − minimise (win-min), maximise/restore (win-max), ✕ close (win-close), double-click the bar = maximise/restore. App.tsx DesktopLayout: Project Overview window (tour overview-panel, gear = project-settings), Work window (tour win-work, title = page: 'BOQ · <category>', Take-Off, Drawing Register…; holds CenterPanel + split preview; no close), Price Database window (tour prices-panel); old collapsed side strips removed. Dock bar at the bottom (tour dock, chips dock-overview/boq/takeoff/drawings/work/prices/notes/calc; lit = open, glowing dot = minimised, grey = closed; Restore button when something is maximised; Project Settings gear when the Overview is hidden). BOQ/Take-Off/Drawings chips switch the Work window's page (GOTO_PAGE_EVENT) and restore it. Notes (NotepadFab) and Calc (QuickCalculator) still float; they got an onMinimise prop (− button, desktop only) that fires FLOAT_WINDOW_EVENT; App keeps showNotepad/showCalc and DesktopLayout keeps the dock in step. Opening Prices minimises the Overview and closing it brings it back (desktop). wxp:show-prices / show-overview / show-settings and the tour reveals show:overview|prices|work open windows. Header Reset layout resets windows too. Basics tour: Overview/Prices steps fall back to the dock chips, new desktop steps Windows (win-bar-work), Minimise, Maximise/restore, Dock bar. Phone layout unchanged. No saved-data change. Tour check: 944 steps pass on desktop, laptop, laptop 85 % and phone. UPDATE FLOW (8 Dec 2026): every feature goes on its own branch with a pull request; pages.yml builds each open PR as a preview at https://wau-x-press.github.io/wXp/preview/pr-N/ (list at /preview/; beta test data, own cache via WXP_PREVIEW); preview.yml re-runs Pages when a PR changes; the owner tries the preview and merges into main (= beta) himself. Pushing straight to main is not allowed from Claude sessions.\n\nEarlier status (v5.7.0): v5.7.0 REBUILDS THE PAGE HELP TOURS (step 2a done). Engine: src/components/TourOverlay.tsx (rendered through a portal on <body>; dims the page with a spotlight hole, pulsing ring .wxp-tour-pulse, animated arrow .wxp-tour-nudge-x/y between card and part, 'Step n of N' + progress bar, Back/Next, ← → Esc; handles the View ▸ zoom (CSS zoom on <html>) by converting screen px to page px) and src/lib/tour.ts (findTourTarget: first shown element for a list of marks, state ok/missing/hidden/offscreen using the part cut by the window and every scrolling parent; runReveal: 'fold:<panel id>' opens a FoldPanel and folds it back when the tour ends, 'page:<id>', 'mode:edit' (phone only), anything else = 'wxp:tour-reveal' event heard with useTourReveal; GOTO_PAGE_EVENT 'wxp:goto-page' handled in App (boq = first category; phone switches to Work)). Steps (src/pageHelp.ts): TourStep { target: mark | marks[], title, body, reveal?, only?: 'desktop'|'phone', needs? }. target names data-tour marks only (no text: selectors any more); `needs` = optional step, skipped when the part is not there (pre-skipped at start when it needs no reveal, so the counter is right); stepsFor(steps, phone) filters by layout. Tours for every page: boq, takeoff (NEW page help entry with tasks/terms/tips; tour covers 1-2-3 steps, rough inputs/price/approve, Add element, element list + fold strip, measurements, Workings, Summary + Add to BOQ, Settings concrete/waste, fold buttons, constants, Calc/Split/Print), timber, compare, dashboard, cover, drawings, 3dDraft, invoice, rentInvoice, poster, photoId, and the App basics tour (sections, page tabs, menus, project, search, undo, saved, notepad, activity log, page help/Menu, Final Package, Overview, Prices, phone Work + View|Edit). ~120 data-tour marks now exist (CenterPanel table headers col-*, row-* marks, page-tools/preview/templates/refresh-links/split-view/print-pdf/calc, builds/final-list, Header search/undo/notepad/activity-log/page-help/menus/project/save-status, App overview-panel/prices-panel/project-settings/nav-<tab>, FoldPanel `tour` prop + fold-button, cover-<area>, invoice-*, rent-*, poster-*, photo-*, drawings-*, draft-*, takeoff-*, rough-*, settings-*). TakeoffPage listens for takeoff:tab:<rough|takeoff|summary|settings>, takeoff:list, takeoff:element; App/MobileLayout for show:overview / show:prices / show:work. TOUR CHECK: e2e/tours.cjs starts its own vite preview (port 4181, needs a fresh `npm run build`), skips the start-up password by setting the session 'unlocked' flag in the test browser (or types WXP_TEST_PASSWORD if set), and on desktop 1600x950, laptop 1366x768, laptop at 85 % zoom and phone 360x740 runs every page tour + the basics tour in 3 passes: empty app (every step without `needs` must be on screen), demo (adds a made-up BOQ row, a build, a take-off slab, a 1x1 PNG drawing and sketch through the UI; optional steps must show too except ALLOW_SKIP), and backup (only with WXP_DATA). It FAILS on any part missing/hidden/off-screen, a step card covering a small part, a missing arrow, a card off the screen, Next not moving on, or a page error. Options TOUR_ONLY=boq,takeoff, TOUR_LAYOUTS=phone, TOUR_PASSES=demo, TOUR_SHOTS=<dir> (screenshots of failures). v5.7.0 result: 680 steps empty+demo and 352 steps with my backup, all passing. Small UI changes that came with it: desktop page sub-tabs are a real flex group (was display:contents), compare's empty message sits at the top on a phone, the old sticky-note data-tour mark moved to the row-number cell. No saved-data change (CURRENT_SCHEMA unchanged). Earlier in the redesign — v5.6.0: Take-Off steps numbered 1 Rough estimate › 2 Measure › 3 Summary & BOQ with Settings as a gear; CenterPanel passes Calc / Split / Print-PDF into TakeoffPage's `toolbar` prop; FL Studio-style fold panels src/lib/panelFold.ts (usePanelFold(id, foldedByDefault), kv wxp_panel_fold_v1, per device, never in save files) + src/components/ui/fold-panel.tsx (FoldPanel); Workings is one dimension-paper table. v5.5.2: save files no longer carry viewMode; take-off roof framing → Roofing, floor framing/stairs/decks → Foundation (boqTradeFor); BOQ rows with a takeoffKey show a ruler mark; pages load on demand (React.lazy). v5.5.1 web start page with Open wXp / Test version (beta). v5.5.0 the full TAKE-OFF (src/takeoff/: model, kinds, engine, boq, match, rough; UI src/components/TakeoffPage.tsx); public tests src/takeoff/takeoff.test.ts use made-up numbers only.\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n0. HAND-OVER RULE (mine, also in CLAUDE.md): as soon as a chat lags, nears its limit, or is about to start a big new build, tell me straight away and hand over to a new chat with a full continuation prompt before we lose track. Search my past chats for earlier decisions instead of guessing.\n1. APK IS ON HOLD. Desktop (.exe) and web first; phones use the web version (Add to Home screen) for now.\n2. UI REDESIGN — THE NEXT BUILD (my words, 7 Dec 2026: \"fix the help guide tour, test it yourself and make sure it passes, every update must update it too; use arrows, highlights and animations so I understand what I'm looking at; do the FL Studio-style tabs where I open, minimise, full screen inside the app; make the UI look like the screenshot I gave\"). Look, flow and navigation come FIRST; only after I'm happy do I test the Take-Off on a real project and we fix it as we go.\n a) DONE in v5.7.0 — page help tours rebuilt (see Status). STANDING RULE (in CLAUDE.md): every update must update its page's tour and the Help Guide, and `node e2e/tours.cjs` must print TOUR CHECK PASSED before every push. When a new screen or button is added, give it a data-tour mark and a tour step.\n b) DONE in v5.8.0 — FL STUDIO-STYLE WINDOWS (see Status). Original ask: FL STUDIO-STYLE WINDOWS inside the app (v5.6.0 only added fold panels inside the Take-Off). BOQ, Take-Off, Drawings, Prices, Overview, Notes and Calc each sit in a panel with a title bar and buttons: minimise (shrinks to a tab in a dock bar), maximise / full screen inside the app, restore, close/reopen; layout remembered per device (build on src/lib/panelFold.ts + FoldPanel, kv, never in the save file). The phone keeps its Section/Page drop-downs and bottom bar. Give every new window part a data-tour mark and add tour steps (minimise, maximise, dock bar) so the tour check covers them.\n c) THE NEXT BUILD — NEW LOOK like my reference screenshot (dark teal dashboard: big KPI numbers on top, rounded cards, ring gauges, sparklines, monthly bars with quarter totals; it is a third-party template, so ideas only, never its branding). Start with the shell (header, tab rows, left Project Overview sidebar, which also shows a different total from the Rough estimate without saying which estimate it is) and the Overview/Dashboard. Then Look settings: themes (dark, light, high contrast), accent colour, text size and spacing, card style, wallpapers (built-in or my own picture, with dim + blur), remembered per device.\n Work screen by screen, push each step to beta for me to test (no mock-ups first), and hand over to a new chat before the context runs low.\n3. Faster start-up, part 2: the main JS chunk is still 2.27 MB. Biggest wins: getDefaultVersionHistory() text (~300 KB of strings in src/store.ts) is merged into saved state at start-up (migrateState) — load it only when Version History opens and stop storing it in state; lazy-load PrintView/PricingDatabaseTab where possible.\n4. Fix whatever I report from testing the Take-Off on a real project.\n5. On \"release it\": tag the version so the main web app and the .exe update (they are still on v5.2.0).\n6. Later: official BOQ print with a District / Tender switch; templates from standard building designs; measuring from PDF/DXF drawings; then the APK; then the company roadmap stages (project management, offline site diary, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow (8 Dec 2026): Claude Code builds + tests on its own branch -> opens a PR with a preview link (/wXp/preview/pr-N/) -> I test -> I merge the PR into main (= beta) -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_570",
      "version": "5.7.0",
      "timestamp": "2026-12-08T01:30:00+10:00",
      "title": "Page help tours rebuilt: spotlight, pulsing ring and arrow, a tour for every page (Take-Off too), checked automatically",
      "description": "Start tour of this page now dims the screen, rings the part being explained with a pulsing light and points an animated arrow at it, with Step n of N, Back and Next. Every page has a tour, including the Take-Off, and the App basics tour covers the parts that are the same everywhere. Tours open what they need by themselves (the right Take-Off step, a folded panel, the phone's Overview tab) and fold it back afterwards, skip parts you do not have yet, and work on the phone. Every step points at a fixed mark in the app instead of button text, and a new automatic check runs every tour on a computer, a laptop and a phone before each update.",
      "conversationLog": "New src/lib/tour.ts (findTourTarget, runReveal, useTourReveal, GOTO_PAGE_EVENT) and src/components/TourOverlay.tsx (portal, spotlight, .wxp-tour-pulse ring, arrow, zoom-aware placement, data-* attributes for tests). pageHelp.ts: new TourStep shape (target marks, reveal, only, needs), stepsFor(), new takeoff entry, every tour rewritten on data-tour marks, new BASICS_TOUR. PageHelpDesk: Quick show lists every part for the layout, start buttons have test ids, phone prop from App. ~100 new data-tour marks across CenterPanel, Header, App, ProjectDashboard, TakeoffPage, FoldPanel (tour prop, fold-button), TimberTab, SupplierCompare, DashboardView, Cover, Drawings, 3D Draft, Invoice, Rent Invoice, Poster, Photo ID. App handles wxp:goto-page; MobileLayout/DesktopLayout handle show:overview/show:prices/show:work. e2e/tours.cjs: 3 passes (empty, demo, backup with WXP_DATA) on desktop/laptop/laptop 85% zoom/phone — 680 steps + 352 with the owner's backup, all passing. Found and fixed by the check: the card slid across the screen (Tailwind duration-200 animated every property), cards covering parts with no room above/below (now scrolls the part near the top), compare's empty message on a phone. CLAUDE.md: tour rule now points at e2e/tours.cjs. No saved-data change.",
      "continuationPrompt": "# Prompt for the next chat (paste this; work on github.com/wau-x-press/wXp; attach my dark-teal reference dashboard screenshot and, for the golden tests, my backup .json — it stays private, never in the repo)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.7.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx, What's New + sections) with the version number AND its page's tour (src/pageHelp.ts, stable data-tour marks). The tour check must pass.\n- Before shipping: npx tsc -b, npm run build, npm test (with WXP_DATA=<my backup json>), node e2e/tours.cjs (add WXP_DATA=<my backup json> for the real-data pass; it must print TOUR CHECK PASSED), the other Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.7.0 REBUILDS THE PAGE HELP TOURS (step 2a done). Engine: src/components/TourOverlay.tsx (rendered through a portal on <body>; dims the page with a spotlight hole, pulsing ring .wxp-tour-pulse, animated arrow .wxp-tour-nudge-x/y between card and part, 'Step n of N' + progress bar, Back/Next, ← → Esc; handles the View ▸ zoom (CSS zoom on <html>) by converting screen px to page px) and src/lib/tour.ts (findTourTarget: first shown element for a list of marks, state ok/missing/hidden/offscreen using the part cut by the window and every scrolling parent; runReveal: 'fold:<panel id>' opens a FoldPanel and folds it back when the tour ends, 'page:<id>', 'mode:edit' (phone only), anything else = 'wxp:tour-reveal' event heard with useTourReveal; GOTO_PAGE_EVENT 'wxp:goto-page' handled in App (boq = first category; phone switches to Work)). Steps (src/pageHelp.ts): TourStep { target: mark | marks[], title, body, reveal?, only?: 'desktop'|'phone', needs? }. target names data-tour marks only (no text: selectors any more); `needs` = optional step, skipped when the part is not there (pre-skipped at start when it needs no reveal, so the counter is right); stepsFor(steps, phone) filters by layout. Tours for every page: boq, takeoff (NEW page help entry with tasks/terms/tips; tour covers 1-2-3 steps, rough inputs/price/approve, Add element, element list + fold strip, measurements, Workings, Summary + Add to BOQ, Settings concrete/waste, fold buttons, constants, Calc/Split/Print), timber, compare, dashboard, cover, drawings, 3dDraft, invoice, rentInvoice, poster, photoId, and the App basics tour (sections, page tabs, menus, project, search, undo, saved, notepad, activity log, page help/Menu, Final Package, Overview, Prices, phone Work + View|Edit). ~120 data-tour marks now exist (CenterPanel table headers col-*, row-* marks, page-tools/preview/templates/refresh-links/split-view/print-pdf/calc, builds/final-list, Header search/undo/notepad/activity-log/page-help/menus/project/save-status, App overview-panel/prices-panel/project-settings/nav-<tab>, FoldPanel `tour` prop + fold-button, cover-<area>, invoice-*, rent-*, poster-*, photo-*, drawings-*, draft-*, takeoff-*, rough-*, settings-*). TakeoffPage listens for takeoff:tab:<rough|takeoff|summary|settings>, takeoff:list, takeoff:element; App/MobileLayout for show:overview / show:prices / show:work. TOUR CHECK: e2e/tours.cjs starts its own vite preview (port 4181, needs a fresh `npm run build`), skips the start-up password by setting the session 'unlocked' flag in the test browser (or types WXP_TEST_PASSWORD if set), and on desktop 1600x950, laptop 1366x768, laptop at 85 % zoom and phone 360x740 runs every page tour + the basics tour in 3 passes: empty app (every step without `needs` must be on screen), demo (adds a made-up BOQ row, a build, a take-off slab, a 1x1 PNG drawing and sketch through the UI; optional steps must show too except ALLOW_SKIP), and backup (only with WXP_DATA). It FAILS on any part missing/hidden/off-screen, a step card covering a small part, a missing arrow, a card off the screen, Next not moving on, or a page error. Options TOUR_ONLY=boq,takeoff, TOUR_LAYOUTS=phone, TOUR_PASSES=demo, TOUR_SHOTS=<dir> (screenshots of failures). v5.7.0 result: 680 steps empty+demo and 352 steps with my backup, all passing. Small UI changes that came with it: desktop page sub-tabs are a real flex group (was display:contents), compare's empty message sits at the top on a phone, the old sticky-note data-tour mark moved to the row-number cell. No saved-data change (CURRENT_SCHEMA unchanged). Earlier in the redesign — v5.6.0: Take-Off steps numbered 1 Rough estimate › 2 Measure › 3 Summary & BOQ with Settings as a gear; CenterPanel passes Calc / Split / Print-PDF into TakeoffPage's `toolbar` prop; FL Studio-style fold panels src/lib/panelFold.ts (usePanelFold(id, foldedByDefault), kv wxp_panel_fold_v1, per device, never in save files) + src/components/ui/fold-panel.tsx (FoldPanel); Workings is one dimension-paper table. v5.5.2: save files no longer carry viewMode; take-off roof framing → Roofing, floor framing/stairs/decks → Foundation (boqTradeFor); BOQ rows with a takeoffKey show a ruler mark; pages load on demand (React.lazy). v5.5.1 web start page with Open wXp / Test version (beta). v5.5.0 the full TAKE-OFF (src/takeoff/: model, kinds, engine, boq, match, rough; UI src/components/TakeoffPage.tsx); public tests src/takeoff/takeoff.test.ts use made-up numbers only.\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n0. HAND-OVER RULE (mine, also in CLAUDE.md): as soon as a chat lags, nears its limit, or is about to start a big new build, tell me straight away and hand over to a new chat with a full continuation prompt before we lose track. Search my past chats for earlier decisions instead of guessing.\n1. APK IS ON HOLD. Desktop (.exe) and web first; phones use the web version (Add to Home screen) for now.\n2. UI REDESIGN — THE NEXT BUILD (my words, 7 Dec 2026: \"fix the help guide tour, test it yourself and make sure it passes, every update must update it too; use arrows, highlights and animations so I understand what I'm looking at; do the FL Studio-style tabs where I open, minimise, full screen inside the app; make the UI look like the screenshot I gave\"). Look, flow and navigation come FIRST; only after I'm happy do I test the Take-Off on a real project and we fix it as we go.\n a) DONE in v5.7.0 — page help tours rebuilt (see Status). STANDING RULE (in CLAUDE.md): every update must update its page's tour and the Help Guide, and `node e2e/tours.cjs` must print TOUR CHECK PASSED before every push. When a new screen or button is added, give it a data-tour mark and a tour step.\n b) FL STUDIO-STYLE WINDOWS inside the app — THE NEXT BUILD (v5.6.0 only added fold panels inside the Take-Off). BOQ, Take-Off, Drawings, Prices, Overview, Notes and Calc each sit in a panel with a title bar and buttons: minimise (shrinks to a tab in a dock bar), maximise / full screen inside the app, restore, close/reopen; layout remembered per device (build on src/lib/panelFold.ts + FoldPanel, kv, never in the save file). The phone keeps its Section/Page drop-downs and bottom bar. Give every new window part a data-tour mark and add tour steps (minimise, maximise, dock bar) so the tour check covers them.\n c) NEW LOOK like my reference screenshot (dark teal dashboard: big KPI numbers on top, rounded cards, ring gauges, sparklines, monthly bars with quarter totals; it is a third-party template, so ideas only, never its branding). Start with the shell (header, tab rows, left Project Overview sidebar, which also shows a different total from the Rough estimate without saying which estimate it is) and the Overview/Dashboard. Then Look settings: themes (dark, light, high contrast), accent colour, text size and spacing, card style, wallpapers (built-in or my own picture, with dim + blur), remembered per device.\n Work screen by screen, push each step to beta for me to test (no mock-ups first), and hand over to a new chat before the context runs low.\n3. Faster start-up, part 2: the main JS chunk is still 2.27 MB. Biggest wins: getDefaultVersionHistory() text (~300 KB of strings in src/store.ts) is merged into saved state at start-up (migrateState) — load it only when Version History opens and stop storing it in state; lazy-load PrintView/PricingDatabaseTab where possible.\n4. Fix whatever I report from testing the Take-Off on a real project.\n5. On \"release it\": tag the version so the main web app and the .exe update (they are still on v5.4.0).\n6. Later: official BOQ print with a District / Tender switch; templates from standard building designs; measuring from PDF/DXF drawings; then the APK; then the company roadmap stages (project management, offline site diary, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_560",
      "version": "5.6.0",
      "timestamp": "2026-12-07T23:45:00+10:00",
      "title": "Redesign starts with the Take-Off: numbered steps, one row fewer, panels that fold away, clearer workings",
      "description": "The Take-Off steps are now numbered 1 Rough estimate › 2 Measure › 3 Summary & BOQ, with Settings as its own button, and Calc, Split and Print sit on the same row, so there is one row of buttons fewer. The element list folds away to a thin strip for more room, and the Workings and every Settings group fold away too (remembered on this device). Workings read like dimension paper, with Times, Dimensions, Quantity and Description headings. Settings constants are grouped, and a dot marks values you changed. The waste boxes now line up.",
      "conversationLog": "New src/lib/panelFold.ts (kv wxp_panel_fold_v1, per device) and src/components/ui/fold-panel.tsx. TakeoffPage: numbered step tabs, Settings gear, AddMenu only on Measure, toolbar prop; TakeoffPanel element list fold (takeoff.elements) + auto-select first element on desktop; Workings rebuilt as one headed table inside FoldPanel; SettingsPanel in FoldPanels with constant groups folded by default and changed-value dots, labels flex-col justify-end. CenterPanel hides the Preview/Print bar when isTakeoff on desktop and passes Calc/Split/Print into TakeoffPage. Help Guide What's New 5.6.0 + Take-Off section updated. No schema change.",
      "continuationPrompt": "# Prompt for the next chat (paste this; work on github.com/wau-x-press/wXp; attach my dark-teal reference dashboard screenshot and, for the golden tests, my backup .json)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.6.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.6.0 starts the UI REDESIGN with the Take-Off screens (the owner picked them as most confusing: too many tab rows, crowded panels/settings, workings hard to read). TakeoffPage steps are numbered 1 Rough estimate › 2 Measure (was 'Take-off') › 3 Summary & BOQ, with Settings as a separate gear button; 'Add element' shows only on Measure. On the computer, CenterPanel hides its Preview/Print bar on the Take-Off and passes Calc / Split / Print-PDF into TakeoffPage's new `toolbar` prop, so the page has one button row fewer. FL Studio-style panels: src/lib/panelFold.ts (usePanelFold(id, foldedByDefault), kv wxp_panel_fold_v1, per device, never in save files) + src/components/ui/fold-panel.tsx (FoldPanel: title bar, chevron, − / +). Used for the Measure element list (folds to a 36 px vertical strip, id takeoff.elements), Workings (takeoff.workings) and Settings: Concrete, Framing, Waste open; constants split into groups (Concrete/steel/earthworks, Timber & framing, Roofing & ceilings, Blockwork, Linings/tiles/paint, Plumbing & electrical, + 'Other' for any new key) folded by default, an amber dot marks values changed from DEFAULT_CONSTANTS. Settings labels use flex-col justify-end so wrapped labels no longer push inputs out of line. Workings is one table with Times / Dimensions (m) / Quantity / Description headings, line total in blue, 'n ×' instead of 'n/'. On the computer the first element is selected automatically. No saved-data change (CURRENT_SCHEMA unchanged). Next redesign screens still to choose with the owner (BOQ page, Project Overview sidebar with its 3 different totals, header menus), then Look settings (themes, wallpapers, dark-teal dashboard style) and the new Page Help with arrows/diagrams. v5.5.2: save files no longer carry viewMode (APP_OWNED in src/platform/saveFile.ts; the device's own choice always wins); take-off rows route roof framing (roof.*) to Roofing and floor framing/stairs/decks (frm.bearer, frm.joist, flr.*, stair.*, deck.*) to Foundation (boqTradeFor in src/takeoff/boq.ts); BOQ rows with a takeoffKey show a ruler mark; CenterPanel pages (Invoice, Rent Invoice, Cover, Poster, Photo ID, Dashboard, Take-Off, Timber, Compare) and App's Final Package + Version History load on demand (React.lazy, PageSuspense) — main chunk 2.51 MB → 2.27 MB. v5.5.1 makes the web start page (https://wau-x-press.github.io/wXp/) show two buttons, Open wXp and Test version (beta), opening wXp by itself after 5 s (landing page written by .github/workflows/pages.yml); before, it jumped straight to /app/ and the beta link could not be seen. v5.5.0 adds the full TAKE-OFF (Estimate ▸ Take-Off, src/takeoff/ + src/components/TakeoffPage.tsx). Model: a project's take-off (state.takeoff, normalizeTakeoff fills missing settings) is a list of ELEMENTS (kind + params, table fields hold row arrays). Each KIND (src/takeoff/kinds.ts: prelims, site, excavation, slab, edgeBeam, padFootings, member, stumps, blockwork, floorFrame, walls, openings, roof, stairs, deck, rooms, plumbing, electrical, painting (late pass, reads wall/ceiling areas), fence, path, cleanup, manual) turns params into dimension-paper LINES (times × dims = qty, ddt subtracts). engine.ts adds lines with the same key into the SUMMARY, adds waste % per trade (settings.waste), then rounds up to stock (per / orderUnit / bulk). BOQ rows link by item.takeoffKey; recalculate() uses takeoffQtyMap: a linked row's qty = the summary order qty unless overrides.qty is typed; unlinked rows keep their stored qty (the old calcQty guesser is removed, nothing migrates). boq.ts addRowsToBoq puts each trade into its BOQ category (TRADES[].cat) or makes one, then priceTakeoffItems (src/takeoff/match.ts) prices ONLY the new rows: exact material name/alias, then timber by cross-section + stock length, then a word match (accessories and box prices excluded), then whole-word material names. rough.ts: Rough Estimate inputs → buildRoughModel → priceTakeoff (price database + withLabourFreight); \"Client approved\" copies the model into the take-off. Settings: budget mixes (my v26f take-off sheet ratios: slab/footing 1:4:8, pads 1:10:12, members 1:3:6) or standard 1:2:4, per-use overrides, site-mixed (dry ×1.54, cement 1440 kg/m³, 40 kg bags) or delivered m³, trimmer/jack studs and lintels (both on by default; off + waste 0 reproduces my v26f sheet exactly — private golden test), and every constant. Public tests: src/takeoff/takeoff.test.ts (made-up numbers only).\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n0. HAND-OVER RULE (mine, also in CLAUDE.md): as soon as a chat lags, nears its limit, or is about to start a big new build, tell me straight away and hand over to a new chat with a full continuation prompt before we lose track. Search my past chats for earlier decisions instead of guessing.\n1. APK IS ON HOLD. Desktop (.exe) and web first; phones use the web version (Add to Home screen) for now.\n2. UI REDESIGN — THE NEXT BUILD (my words, 7 Dec 2026: \"fix the help guide tour, test it yourself and make sure it passes, every update must update it too; use arrows, highlights and animations so I understand what I'm looking at; do the FL Studio-style tabs where I open, minimise, full screen inside the app; make the UI look like the screenshot I gave\"). Look, flow and navigation come FIRST; only after I'm happy do I test the Take-Off on a real project and we fix it as we go.\n a) FIX THE PAGE HELP TOURS (Page help ▸ Start tour of this page / App basics tour). Code: src/components/PageHelpDesk.tsx (spotlight Tour), steps in src/pageHelp.ts. Found in v5.6.0: 48 steps, most aim at fragile text: selectors ('text:Qty', 'text:ON', 'text:#'…) that break when wording changes; only 23 data-tour marks exist in the app; the Take-Off page has NO page help or tour. Rebuild: every step targets a stable data-tour mark; dimmed spotlight + pulsing highlight ring + an animated arrow pointing at the part + step counter + Next/Back; the tour scrolls to and opens whatever panel/tab/fold the step needs; works on the phone layout (360x740). Add tours for every page incl. Take-Off (steps 1-2-3, Settings, fold buttons, Workings). Add a Playwright check (e2e/tours.cjs) that opens every page on desktop and phone, runs every tour step and FAILS if any target is missing, hidden or off-screen; Claude runs it itself before every push. NEW STANDING RULE (also add to CLAUDE.md): every update must update its page's tour and the Help Guide, and the tour check must pass.\n b) FL STUDIO-STYLE WINDOWS inside the app (NOT done yet: v5.6.0 only added fold panels inside the Take-Off). BOQ, Take-Off, Drawings, Prices, Overview, Notes and Calc each sit in a panel with a title bar and buttons: minimise (shrinks to a tab in a dock bar), maximise / full screen inside the app, restore, close/reopen; layout remembered per device (build on src/lib/panelFold.ts + FoldPanel, kv, never in the save file). The phone keeps its Section/Page drop-downs and bottom bar.\n c) NEW LOOK like my reference screenshot (dark teal dashboard: big KPI numbers on top, rounded cards, ring gauges, sparklines, monthly bars with quarter totals; it is a third-party template, so ideas only, never its branding). Start with the shell (header, tab rows, left Project Overview sidebar, which also shows a different total from the Rough estimate without saying which estimate it is) and the Overview/Dashboard. Then Look settings: themes (dark, light, high contrast), accent colour, text size and spacing, card style, wallpapers (built-in or my own picture, with dim + blur), remembered per device.\n Work screen by screen, push each step to beta for me to test (no mock-ups first), and hand over to a new chat before the context runs low.\n3. Faster start-up, part 2: the main JS chunk is still 2.27 MB. Biggest wins: getDefaultVersionHistory() text (~300 KB of strings in src/store.ts) is merged into saved state at start-up (migrateState) — load it only when Version History opens and stop storing it in state; lazy-load PrintView/PricingDatabaseTab where possible.\n4. Fix whatever I report from testing the Take-Off on a real project.\n5. On \"release it\": tag the version so the main web app and the .exe update (they are still on v5.4.0).\n6. Later: official BOQ print with a District / Tender switch; templates from standard building designs; measuring from PDF/DXF drawings; then the APK; then the company roadmap stages (project management, offline site diary, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_552",
      "version": "5.5.2",
      "timestamp": "2026-12-07T22:30:00+10:00",
      "title": "Take-off rows in the right BOQ part, ruler mark, layout stays per device, faster start",
      "description": "BOQ rows that come from the take-off show a small ruler mark next to the item number. When take-off rows are added to the BOQ, roof framing (trusses, rafters, purlins, fascia) goes into Roofing, and floor framing, stairs and decks go into Foundation; wall framing stays in Walling. Save files no longer carry the computer/phone layout, so opening a computer save file on a phone keeps the phone layout. Pages you don't need at start-up (Take-Off, Dashboard, Invoices, Cover, Poster, Photo ID, Timber, Compare, Final Package, Version History) now load the first time you open them, so wXp starts a little faster.",
      "conversationLog": "saveFile.ts APP_OWNED += viewMode (test in rollover.test.ts). boq.ts boqTradeFor(key, trade) → {cat,label}; categoryFor uses it; fallback category id to_<label>. CenterPanel: Ruler mark on desktop row, phone card, compact row and laptop row when item.takeoffKey; qty hint says 'take-off qty'. React.lazy for 9 CenterPanel pages (PageSuspense wrapper) + FinalPackageView and VersionHistoryDrawer in App (rendered only when open). Main chunk 2.51 → 2.27 MB; deeper split (version history out of state) left for the next chat. Tests 58 + golden pass; take-off desktop/phone scripts, phone m3, menus and 55-screen audit pass with no errors. Owner decisions recorded: APK on hold (web + .exe first), hand-over rule, UI redesign next in a new chat.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.5.2.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.5.2**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.5.2: save files no longer carry viewMode (APP_OWNED in src/platform/saveFile.ts; the device's own choice always wins); take-off rows route roof framing (roof.*) to Roofing and floor framing/stairs/decks (frm.bearer, frm.joist, flr.*, stair.*, deck.*) to Foundation (boqTradeFor in src/takeoff/boq.ts); BOQ rows with a takeoffKey show a ruler mark; CenterPanel pages (Invoice, Rent Invoice, Cover, Poster, Photo ID, Dashboard, Take-Off, Timber, Compare) and App's Final Package + Version History load on demand (React.lazy, PageSuspense) — main chunk 2.51 MB → 2.27 MB. v5.5.1 makes the web start page (https://wau-x-press.github.io/wXp/) show two buttons, Open wXp and Test version (beta), opening wXp by itself after 5 s (landing page written by .github/workflows/pages.yml); before, it jumped straight to /app/ and the beta link could not be seen. v5.5.0 adds the full TAKE-OFF (Estimate ▸ Take-Off, src/takeoff/ + src/components/TakeoffPage.tsx). Model: a project's take-off (state.takeoff, normalizeTakeoff fills missing settings) is a list of ELEMENTS (kind + params, table fields hold row arrays). Each KIND (src/takeoff/kinds.ts: prelims, site, excavation, slab, edgeBeam, padFootings, member, stumps, blockwork, floorFrame, walls, openings, roof, stairs, deck, rooms, plumbing, electrical, painting (late pass, reads wall/ceiling areas), fence, path, cleanup, manual) turns params into dimension-paper LINES (times × dims = qty, ddt subtracts). engine.ts adds lines with the same key into the SUMMARY, adds waste % per trade (settings.waste), then rounds up to stock (per / orderUnit / bulk). BOQ rows link by item.takeoffKey; recalculate() uses takeoffQtyMap: a linked row's qty = the summary order qty unless overrides.qty is typed; unlinked rows keep their stored qty (the old calcQty guesser is removed, nothing migrates). boq.ts addRowsToBoq puts each trade into its BOQ category (TRADES[].cat) or makes one, then priceTakeoffItems (src/takeoff/match.ts) prices ONLY the new rows: exact material name/alias, then timber by cross-section + stock length, then a word match (accessories and box prices excluded), then whole-word material names. rough.ts: Rough Estimate inputs → buildRoughModel → priceTakeoff (price database + withLabourFreight); \"Client approved\" copies the model into the take-off. Settings: budget mixes (my v26f take-off sheet ratios: slab/footing 1:4:8, pads 1:10:12, members 1:3:6) or standard 1:2:4, per-use overrides, site-mixed (dry ×1.54, cement 1440 kg/m³, 40 kg bags) or delivered m³, trimmer/jack studs and lintels (both on by default; off + waste 0 reproduces my v26f sheet exactly — private golden test), and every constant. Public tests: src/takeoff/takeoff.test.ts (made-up numbers only).\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n0. HAND-OVER RULE (mine, also in CLAUDE.md): as soon as a chat lags, nears its limit, or is about to start a big new build, tell me straight away and hand over to a new chat with a full continuation prompt before we lose track. Search my past chats for earlier decisions instead of guessing.\n1. APK IS ON HOLD. Desktop (.exe) and web first; phones use the web version (Add to Home screen) for now.\n2. UI REDESIGN (the big next job): the app is very confusing to me. Make screens clearer, add FL Studio-style tabs/panels that minimise and maximise (and the saved ideas: Look settings with themes and wallpapers, the dark-teal dashboard style), and rebuild Page Help with arrows, diagrams and step-by-step pictures so it can actually be followed. Ask me which screens confuse me most first (I can send screenshots), then design it.\n3. Faster start-up, part 2: the main JS chunk is still 2.27 MB. Biggest wins: getDefaultVersionHistory() text (~300 KB of strings in src/store.ts) is merged into saved state at start-up (migrateState) — load it only when Version History opens and stop storing it in state; lazy-load PrintView/PricingDatabaseTab where possible.\n4. Fix whatever I report from testing the Take-Off on a real project.\n5. On \"release it\": tag the version so the main web app and the .exe update (they are still on v5.4.0).\n6. Later: official BOQ print with a District / Tender switch; templates from standard building designs; measuring from PDF/DXF drawings; then the APK; then the company roadmap stages (project management, offline site diary, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_551",
      "version": "5.5.1",
      "timestamp": "2026-12-07T21:50:00+10:00",
      "title": "Web start page shows the beta link",
      "description": "The web address (wau-x-press.github.io/wXp/) now opens a small start page with two big buttons: Open wXp (your real projects) and Test version (beta) (newest changes, its own separate data). If you do nothing it opens wXp after 5 seconds; 'stay here' stops the countdown. Before, it jumped straight into the app so the beta link was never seen.",
      "conversationLog": "User could not find the beta link: the landing page in .github/workflows/pages.yml used <meta http-equiv=refresh content=0> to ./app/. Replaced with a styled two-button page (Open wXp / Test version (beta)), 5 s countdown to ./app/ with a 'stay here' link. Checked at 1280x720 and 360x740. No app code changes.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.5.1.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.5.1**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.5.1 makes the web start page (https://wau-x-press.github.io/wXp/) show two buttons, Open wXp and Test version (beta), opening wXp by itself after 5 s (landing page written by .github/workflows/pages.yml); before, it jumped straight to /app/ and the beta link could not be seen. v5.5.0 adds the full TAKE-OFF (Estimate ▸ Take-Off, src/takeoff/ + src/components/TakeoffPage.tsx). Model: a project's take-off (state.takeoff, normalizeTakeoff fills missing settings) is a list of ELEMENTS (kind + params, table fields hold row arrays). Each KIND (src/takeoff/kinds.ts: prelims, site, excavation, slab, edgeBeam, padFootings, member, stumps, blockwork, floorFrame, walls, openings, roof, stairs, deck, rooms, plumbing, electrical, painting (late pass, reads wall/ceiling areas), fence, path, cleanup, manual) turns params into dimension-paper LINES (times × dims = qty, ddt subtracts). engine.ts adds lines with the same key into the SUMMARY, adds waste % per trade (settings.waste), then rounds up to stock (per / orderUnit / bulk). BOQ rows link by item.takeoffKey; recalculate() uses takeoffQtyMap: a linked row's qty = the summary order qty unless overrides.qty is typed; unlinked rows keep their stored qty (the old calcQty guesser is removed, nothing migrates). boq.ts addRowsToBoq puts each trade into its BOQ category (TRADES[].cat) or makes one, then priceTakeoffItems (src/takeoff/match.ts) prices ONLY the new rows: exact material name/alias, then timber by cross-section + stock length, then a word match (accessories and box prices excluded), then whole-word material names. rough.ts: Rough Estimate inputs → buildRoughModel → priceTakeoff (price database + withLabourFreight); \"Client approved\" copies the model into the take-off. Settings: budget mixes (my v26f take-off sheet ratios: slab/footing 1:4:8, pads 1:10:12, members 1:3:6) or standard 1:2:4, per-use overrides, site-mixed (dry ×1.54, cement 1440 kg/m³, 40 kg bags) or delivered m³, trimmer/jack studs and lintels (both on by default; off + waste 0 reproduces my v26f sheet exactly — private golden test), and every constant. Public tests: src/takeoff/takeoff.test.ts (made-up numbers only).\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n1. Fix anything I report from testing the Take-Off on the beta link (numbers, missing items, wording).\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. Take-off follow-ups: official BOQ print with a District / Tender switch in its own settings; templates from standard building designs; measuring from PDF/DXF drawings (DXF with set layer names).\n4. Saved for later: Look settings (themes, wallpapers, FL Studio-style panels that minimise/maximise), then the company roadmap stages (project management, site diary offline, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_550",
      "version": "5.5.0",
      "timestamp": "2026-12-07T21:00:00+10:00",
      "title": "Take-Off: rough estimate → full take-off → BOQ",
      "description": "New Take-Off page (Estimate ▸ Take-Off) with four tabs. Rough estimate: a few client questions (size, floor, roof, doors and windows, services, verandah, fence) give a budget price from the price database and Cost Toggles; 'Client approved' turns the same answers into the full take-off. Take-off: elements in build order from site works and excavation to clean-up and handover (slab, edge beam, pad footings, columns/beams, stumps, blockwork, raised floor, walls with linings and cladding, doors and windows, any number of roof sections of any shape each with its own ceiling, every stair type, decks, rooms and finishes, plumbing, electrical, painting, fence, paths, manual lines), each with on/off, rename, duplicate, reorder and dimension-paper workings. Summary & BOQ: quantities added up, waste % per trade, rounded up to stock lengths, sheets, bags and rolls, and added to the BOQ as linked rows that follow the take-off (typing a quantity overrides it). Settings: budget or standard concrete mixes with per-use overrides, site-mixed or ready-mixed, trimmer/jack studs and lintels, waste per trade, all constants. New rows are priced from the price database: timber by cross-section and stock length (cheapest first), other items by name and size, never from accessories (clips, sealant) or box prices for single pieces. The old automatic quantity guesser is removed; existing BOQ rows keep their quantities.",
      "conversationLog": "New src/takeoff/{model,kinds,engine,boq,rough}.ts and src/components/TakeoffPage.tsx (tabs rough/takeoff/summary/settings; phone: element list → editor with ← Elements, summary as cards). CenterPanel: activeCategoryId 'takeoff' (desktop Take-Off button before Timber, phone Page ▾ entry, excluded from isBoqView, preview sheet = materials). App MOBILE_TABS, store mobileTab list, types mobileTab, QuickSearch 'Take-Off', RightPanel hides formulas, historyLabel 'Changed take-off' and 'take-off link'. src/takeoff/match.ts: matchPriceEntry (timberDims cross-section + length with timber words; word score with stems, size-number bonus, length-mismatch, ACCESSORY and PACK penalties) and looseMaterial (whole words outside brackets — the BOQ's own partial matcher found 'gate' inside 'corrugated'); priceTakeoffItems = exact name/alias → matchPriceEntry → looseMaterial, applied ONLY to newly added rows (existing BOQ rows are never re-priced) and to the rough estimate. Checked privately against the real price database: 9 → 58 of 125 rough-estimate items priced, the rest are labour/lump sums or sizes with no quote. engine.ts: calcQty guesser, DRY_VOL_MULT and BAG_VOL removed; qty = overrides.qty ?? (linked ? summary order : (takeoffKey ? 0 : stored qty)). types: EstimateItem.takeoffKey, AppState.takeoff. No schema bump (new optional fields only). Tests: src/takeoff/takeoff.test.ts (15 tests, made-up numbers) + private golden test reproducing my v26f take-off sheet (studs, plates, noggins, stump pads, cement bags, sand). Checked in the browser at 1440×900, 360×740 and 800×360: rough → approve → edit walls → summary → add all → BOQ rows follow a wall height change; no page errors, no sideways scroll.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.5.0.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.5.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.5.0 adds the full TAKE-OFF (Estimate ▸ Take-Off, src/takeoff/ + src/components/TakeoffPage.tsx). Model: a project's take-off (state.takeoff, normalizeTakeoff fills missing settings) is a list of ELEMENTS (kind + params, table fields hold row arrays). Each KIND (src/takeoff/kinds.ts: prelims, site, excavation, slab, edgeBeam, padFootings, member, stumps, blockwork, floorFrame, walls, openings, roof, stairs, deck, rooms, plumbing, electrical, painting (late pass, reads wall/ceiling areas), fence, path, cleanup, manual) turns params into dimension-paper LINES (times × dims = qty, ddt subtracts). engine.ts adds lines with the same key into the SUMMARY, adds waste % per trade (settings.waste), then rounds up to stock (per / orderUnit / bulk). BOQ rows link by item.takeoffKey; recalculate() uses takeoffQtyMap: a linked row's qty = the summary order qty unless overrides.qty is typed; unlinked rows keep their stored qty (the old calcQty guesser is removed, nothing migrates). boq.ts addRowsToBoq puts each trade into its BOQ category (TRADES[].cat) or makes one, then priceTakeoffItems (src/takeoff/match.ts) prices ONLY the new rows: exact material name/alias, then timber by cross-section + stock length, then a word match (accessories and box prices excluded), then whole-word material names. rough.ts: Rough Estimate inputs → buildRoughModel → priceTakeoff (price database + withLabourFreight); \"Client approved\" copies the model into the take-off. Settings: budget mixes (my v26f take-off sheet ratios: slab/footing 1:4:8, pads 1:10:12, members 1:3:6) or standard 1:2:4, per-use overrides, site-mixed (dry ×1.54, cement 1440 kg/m³, 40 kg bags) or delivered m³, trimmer/jack studs and lintels (both on by default; off + waste 0 reproduces my v26f sheet exactly — private golden test), and every constant. Public tests: src/takeoff/takeoff.test.ts (made-up numbers only).\n\nEarlier: v5.4.0 phone app layout; v5.2 rollover database and slim save file (src/platform/rollover.ts, saveFile.ts); v5.1.2 ships an EMPTY app (real golden tests live in a private folder, run them with WXP_DATA=<my backup>); v5.1.1 start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs. v5.1 added the Windows app (electron/) and GitHub Actions (.github/workflows).\n\nWhat I want next, in this order:\n1. Fix anything I report from testing the Take-Off on the beta link (numbers, missing items, wording).\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. Take-off follow-ups: official BOQ print with a District / Tender switch in its own settings; templates from standard building designs; measuring from PDF/DXF drawings (DXF with set layer names).\n4. Saved for later: Look settings (themes, wallpapers, FL Studio-style panels that minimise/maximise), then the company roadmap stages (project management, site diary offline, stores, payroll by day/week/fortnight/hour/job, accounts).\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_540",
      "version": "5.4.0",
      "timestamp": "2026-12-07T09:00:00+10:00",
      "title": "Phone works like an app (View | Edit, cards, drop-downs, bottom bar)",
      "description": "The phone now works like a phone app (like Facebook or WhatsApp on a phone) while keeping the same screens as the computer. At the top of every page: Section ▾ (Estimate, Drawings, Publish, Marketing), Page ▾ (BOQ categories, Timber, Compare, Dashboard or that section's pages; it also renames, moves, duplicates, deletes and adds categories), ⋯ Tools (Print/PDF, Summary, Materials list, Refresh Links, Templates, grouping, Calc) and a View | Edit switch. Edit shows each BOQ item as a big card: tap it to change anything and Save, or use − / + to change the quantity. View shows the computer-style table, or the finished document for the cover, invoice, rent invoice, poster, photo ID, 3D draft and timber pages. A bottom bar gives Overview (with Project Settings), Work, Prices, Package (Final Package) and Menu (the computer's File, Edit, View, Backup, Print and Help menus; it closes after you choose). View or Edit is remembered on the phone. Turning the phone sideways keeps the phone layout with a slimmer bottom bar. Desktop and laptop are unchanged.",
      "conversationLog": "New src/lib/phoneMode.ts (kv wxp_phone_mode_v1, event wxp:phone-mode). CenterPanel: CategoryTabs phone branch = Section ▾ / Page ▾ dropdowns + inline rename + phoneRight slot (⋯ Tools dropdown, View|Edit segmented toggle hidden on Compare/Dashboard); preview toolbar desktop-only; phone View mode renders SplitPackagePreview for cover/invoice/rentInvoice/poster/photoId/3dDraft/timber; MobileSpreadsheetView mode prop: edit = cards with stepper (setQty clears qtyFormula; disabled when locked/formula/disabled). App.tsx MobileLayout: tabs work/overview/prices + bottom thumb bar (nav 'App sections', .wxp-thumbbar slims under 480px height). Header: phone row-2 menu strip replaced by a full-width right Sheet 'Menu' (opened by wxp:open-phone-menu) holding menusA/menusB, closing on menuitem/Final Package/data-close-menu clicks. CoverPageEditor phone inner tabs renamed 'Tap the page' / 'List' (default List) so they don't clash with View|Edit. Tested at 360x740 (Galaxy A07) and 800x360: import via Menu ▸ File ▸ Import JSON, cards, stepper (0→1 on an unlocked row; locked rows disabled), card tap → edit dialog, add item, View/Edit on every section, Section/Page dropdowns, Tools, Overview/Prices/Package/Menu, Menu ▸ View ▸ Laptop and back to Automatic, search, Project Settings — no page errors, no sideways scroll.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.4.0.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.4.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.4.0 adds the rollover database and the slim save file (my 7.6 MB Zite-era backup became a 1.1 MB save file with nothing lost; tests in src/platform/rollover.test.ts and e2e/electron-import.cjs with WXP_SECOND=<older file>). v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.4.0, app-style): the phone uses the SAME screens as desktop/laptop, tuned for my Samsung Galaxy A07 (360x800 CSS px), wrapped like a phone app. Top: the header (project, search, notes, alerts, undo) then one row in CenterPanel: Section ▾ (Estimate/Drawings/Publish/Marketing), Page ▾ (BOQ categories + Timber/Compare/Dashboard, or the section's pages; also rename/move/duplicate/delete/add category), ⋯ Tools, and a View | Edit switch (src/lib/phoneMode.ts, kv wxp_phone_mode_v1, default edit). View = the desktop-style compact table or the finished document preview (SplitPackagePreview for cover, invoice, rent invoice, poster, photo ID, 3D draft, timber). Edit = BOQ cards (tap = edit dialog, − / + quantity stepper) and the editors. Bottom thumb bar (App.tsx MobileLayout): Overview (ProjectDashboard + Project Settings) · Work · Prices (PricingDatabaseTab) · Package (Final Package) · Menu (a full-width sheet in Header.tsx holding the same File/Edit/View/Backup/Final Package/Print/Help menus as the computer; it closes after a choice). Auto layout: phone if width < 768 or the short side < 500; under 480 px tall the page scrolls and the bottom bar is one slim row. Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.4.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_531",
      "version": "5.3.1",
      "timestamp": "2026-12-07T04:30:00+10:00",
      "title": "Phone laid out like the computer",
      "description": "The phone now works like the desktop and laptop, so the same moves work everywhere. Under the project name is the same menu bar as the computer (File, Edit, View, Backup, Final Package, Print, Help — slide sideways for more). Below it are the same Estimate · Drawings · Publish · Marketing tabs and sub-tabs as the computer. Project Overview is on the left edge (⚙ above it opens Project Settings) and Prices on the right edge, just where they sit on the computer. The old bottom bar, the separate phone tabs and the ☰ menu are gone. Tuned for a Samsung Galaxy A07 (and similar phones); turning the phone sideways keeps the phone layout and lets the page scroll. Anything new on the computer screens now shows up on the phone too.",
      "conversationLog": "App.tsx MobileLayout rewritten: left rail (⚙ + OVERVIEW) opening a left Sheet with ProjectDashboard, centre = CenterPanel (same as DesktopLayout), right rail (PRICES) opening a right Sheet with PricingDatabaseTab; listens to wxp:show-prices / wxp:show-overview / wxp:show-settings; goTab maps prices/overview/setup to those events; printCurrent uses activeCategoryId only. Header: File/Edit/View/Backup and Final Package/Print/Help menus defined once (menusA/menusB) and rendered in the desktop bar and in the phone's second row; MobileMenuSheet removed; phone/desktop header chosen by state.viewMode (header height auto on phone). CenterPanel CategoryTabs: phone group tabs share the width, sub-row scrolls sideways. viewMode auto: phone if width < 768 or min(width,height) < 500. index.css: .wxp-phone-center scrolls under 480px height. ProjectSettingsDrawer width fits phones. Help Guide Mobile Navigation rewritten. Tested at 360x740 (Galaxy A07) portrait and 800x360 landscape: every section, sub-tab, menu, Overview/Prices/Settings panels, row edit, Add, search, Final Package — no page errors, no sideways page scroll; desktop/laptop crawl, Electron and import e2e unchanged.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.3.1.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.3.1**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.3.1 adds the rollover database and the slim save file (my 7.6 MB Zite-era backup became a 1.1 MB save file with nothing lost; tests in src/platform/rollover.test.ts and e2e/electron-import.cjs with WXP_SECOND=<older file>). v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPhone layout (v5.3.1): the phone mirrors desktop/laptop for muscle memory and is tuned for my Samsung Galaxy A07 (360x800 CSS px): the header shares the desktop menus (File, Edit, View, Backup, Final Package, Print, Help) in a sideways-scrolling second row; the centre is the SAME CenterPanel as desktop (Estimate/Drawings/Publish/Marketing, then sub-tabs); Project Overview is a left-edge strip (⚙ = Project Settings) and Prices a right-edge strip, like the desktop side panels. There is no bottom bar and no separate mobile tab system any more (state.mobileTab is unused for layout). Auto layout: phone if width < 768 or the short side < 500 (phone turned sideways keeps the phone layout; the page scrolls when shorter than 480 px). Any new desktop screen must also be checked on the phone layout.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.3.1 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_530",
      "version": "5.3.0",
      "timestamp": "2026-12-07T03:30:00+10:00",
      "title": "Tidy-up: duplicate and old features removed",
      "description": "Removed features that were left over from the Zite days or did the same job as something else, so the app is simpler and lighter. Gone: the 💡 Smart Assistant (Ideas scanner and Efficiency tab), Export Workspace (use Backup to wXp folder or File → Export JSON; Ctrl+Shift+E now exports the JSON save file), Print Package (All) (Final Package replaces it), Import projects only (every import already keeps your quotes and prices), Snapshots including the automatic 10-minute restore points (use Backup to wXp folder, which keeps the last 10, or Export JSON), and the Change History panel (the Undo ▾ list stays). Version History moved into the Help menu. About 450 lines of unused code were deleted. Nothing in your projects, prices, quotes, materials or notes is changed. These features can be rebuilt properly later.",
      "conversationLog": "Deleted: src/ideasScanner.ts, src/efficiencyInsights.ts, components/IdeasButton.tsx, components/SnapshotDialog.tsx, lib/pdfInk.ts, UndoHistoryPanel, PackageSheet ('package' PrintSheet), App handleExportWorkspace/runExportWorkspace + unsynced-drawings dialog, handleImportProjectsOnly + wxp:import-projects-only, auto-snapshot timer, store snapshot functions (navigator.storage.persist kept). Header: Workspace menu removed (Version History now in Help), Edit menu Undo/Redo only. Unused imports/locals removed with TypeScript's own codefixes (unusedIdentifier_deleteImports, unusedIdentifier_delete); tsconfig.app.json noUnusedLocals: true. JS bundle 3.95 MB -> 3.90 MB. Verified: tsc, vitest 41/41, golden 11/11, Electron e2e + import e2e ALL PASSED, 60-screen crawl at desktop/laptop/phone with 0 errors, menus and Ctrl+Shift+E checked.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.3.0.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.3.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.3.0 adds the rollover database and the slim save file (my 7.6 MB Zite-era backup became a 1.1 MB save file with nothing lost; tests in src/platform/rollover.test.ts and e2e/electron-import.cjs with WXP_SECOND=<older file>). v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nRemoved in v5.3.0 (to be rebuilt properly later, only if I ask): the 💡 Smart Assistant (Ideas scanner + Efficiency insights), Export Workspace, Print Package (All) (Final Package replaces it), Import projects only, Snapshots (incl. the automatic 10-minute restore points; old stored ones are left untouched in IndexedDB 'snapshots'), and the Change History panel (the Undo ▾ list stays; state.changeLog is still recorded). tsconfig now has noUnusedLocals on, so dead code fails the build.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.3.0 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_522",
      "version": "5.2.2",
      "timestamp": "2026-12-07T02:30:00+10:00",
      "title": "Final audit fixes",
      "description": "Full check of every screen on desktop, laptop and phone (60 screens, no errors). Fixed: the phone toolbar under the BOQ (Preview, Summary, Materials, Refresh Links…) no longer squashes its buttons on top of each other; it scrolls sideways instead. Old 'Drive' wording in backup messages now says wXp folder. The Help Guide's What's New list is up to date (5.1 to 5.2.2).",
      "conversationLog": "Audit: Playwright crawl of all tabs/sub-tabs/dialogs at 1920x1080, 1366x768 and Pixel 7 with demo data: 0 page errors, 0 console errors, no page-level horizontal scroll. CenterPanel preview bar: [&>*]:shrink-0 [&_button]:whitespace-nowrap. App.tsx backup toasts and Ctrl+K 'Browse backup archives'. FinalPackageView 'Open' link. HelpGuide WHATS_NEW 5.1/5.2/5.2.1. Verified: vitest 41/41, private golden 11/11 on the real save file, Electron e2e ALL PASSED, Electron import of the save file then the old Zite backup ALL PASSED, app+beta side by side keep separate databases, caches and service workers.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.2.2.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.2.2**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.2.2 adds the rollover database and the slim save file (my 7.6 MB Zite-era backup became a 1.1 MB save file with nothing lost; tests in src/platform/rollover.test.ts and e2e/electron-import.cjs with WXP_SECOND=<older file>). v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.2.2 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_521",
      "version": "5.2.1",
      "timestamp": "2026-12-07T01:30:00+10:00",
      "title": "Phone layout fixed + free test website",
      "description": "wXp now picks the Phone, Laptop or Desktop layout by itself to fit the screen, and the layout belongs to each device: opening a project or a save file made on a computer no longer forces the cramped desktop layout onto a phone. The phone menu (☰) has a new Screen layout section to choose a layout or go back to Automatic; the phone header no longer runs off the screen. The web version is now also hosted free on GitHub Pages: /app/ is the released version and /beta/ is the test version with its own separate data.",
      "conversationLog": "src/platform/viewMode.ts (kv wxp_view_choice_v1: auto|desktop|laptop|mobile; auto = <768 phone, <1280 laptop). App.tsx enforces the device layout after every state change and follows resizes in auto; old wxp_viewMode key retired. Header: View menu adds Automatic; mobile sheet adds Screen layout group; phone icon row scrolls, menu pinned, keyboard-shortcut button hidden under 640px. Beta channel: WXP_CHANNEL=beta build -> IndexedDB 'wxp-beta', SW cache prefix 'wxp-beta-app-', BETA badge, separate manifest. .github/workflows/pages.yml deploys site/app (newest release tag) + site/beta (main) + landing redirect.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.2.1.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.2.1**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.2.1 adds the rollover database and the slim save file (my 7.6 MB Zite-era backup became a 1.1 MB save file with nothing lost; tests in src/platform/rollover.test.ts and e2e/electron-import.cjs with WXP_SECOND=<older file>). v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nDecisions made (Dec 2026):\n- My repo is PUBLIC: github.com/wau-x-press/wXp. v5.2.1 is released; the Windows .exe built by GitHub Actions installed fine and my save file imports.\n- From now on we work in Claude Code (claude.ai/code) on that repo. First task: save these rules as CLAUDE.md in the repo and keep CLAUDE.md updated after big changes.\n- Web hosting moves from Netlify (free plan, 15 credits per deploy, site pauses when credits run out) to GitHub Pages, deployed by GitHub Actions (free). Add a separate BETA web link for testing (e.g. /wXp/beta/) whose data is kept separate (own IndexedDB name and service-worker scope) so testing never touches my real projects. Before I delete the Netlify site (wau-x-press-app.netlify.app) I export a save file from it.\n- Update flow: Claude Code builds + tests -> push to beta web -> I test -> I approve the PR -> on \"release it\" a version tag vX.Y.Z triggers GitHub Actions to build the .exe (auto-updates), the APK (app shows \"New version available\", I tap Install) and the main web version.\n- Every release also attaches a clearly named source backup zip (wXp-source-vX.Y.Z.zip). I keep a save file + major-release zips on USB/Google Drive. Never put my save file in the repo.\n- Android signing key: create it once, give it to me to keep safe (USB + email), and walk me through adding it to GitHub as secrets.\n- Known bug to fix in Step 8b: a save file brings back the desktop/mobile view setting (viewMode) from the device it came from, so a desktop save file opens on a phone in the cramped desktop layout. viewMode must stay per device.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_520",
      "version": "5.2.0",
      "timestamp": "2026-12-06T20:00:00+10:00",
      "title": "Rollover database and slim save file",
      "description": "Your database now only ever grows. Restoring a backup or importing a file ADDS prices, quotes, materials, notes, library entries and links to what is already in the app; the same price keeps the newer quote (the older rate goes into its price history), and nothing is removed unless you delete it yourself. Things you delete stay deleted even when an older file is loaded (a tick box in the Restore window brings them back if you need to). Backups are now save files: just your projects and your database, stored once, about 7x smaller. The app's own Version History, Help Guide and undo log are never taken from a file, so old (Zite-era) backups can't confuse them. The Database file in your wXp folder is merged at start-up and never shrinks. Help Guide: Backup & Restore, What's Included and Team Data Transfer rewritten.",
      "conversationLog": "v5.2.0: new src/platform/rollover.ts (mergeDatabase union-by-id + newest quoteDate wins + priceHistory union, materials alias/link union, tombstones in kv wxp_tombstones_v1 recorded by diffing ids on every session write, bulk guard >10, notes by normalised text, mergeDatabaseFiles for the folder Database file) and src/platform/saveFile.ts (toSaveFile: DB once at top level after folding session/project copies, app-owned versionHistory/changeLog dropped, duplicate ids folded). CURRENT_SCHEMA 2 with migration. store.ts restoreFromBackup used by all three restore paths in App.tsx; exportAllData writes the save file + tombstones. folderBackup.ts readDatabaseFile + merge-on-write. Tests: src/platform/rollover.test.ts (16), e2e/electron-import.cjs (WXP_SECOND re-imports an older file and checks nothing changes).",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.2.0.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.2.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- ROLLOVER DATABASE (v5.2, src/platform/rollover.ts): quotes, price database, materials, notes, description library and confirmed links only ever grow. Restores/imports ADD (union by id), the same price keeps the newer quote date (older rate goes into priceHistory), and nothing is removed unless I delete it myself (deletion marks = tombstones, kv wxp_tombstones_v1, they travel in the save file; 'bring back things I deleted' tick box overrides; a mass disappearance >10 at once is never recorded). The wXp folder Database file is merged on every write and read at start-up. All restores go through restoreFromBackup in src/store.ts.\n- SAVE FILE (v5.2, src/platform/saveFile.ts, schema 2): a backup holds only my projects + database, stored once. The app's Version History, Help Guide and undo log are never taken from a file. Old files (any age, Zite era too) are converted by the schema 1->2 migration.\n- Every change also updates the Help Guide (src/components/HelpGuide.tsx) with the version number.\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.2.0 adds the rollover database and the slim save file (my 7.6 MB Zite-era backup became a 1.1 MB save file with nothing lost; tests in src/platform/rollover.test.ts and e2e/electron-import.cjs with WXP_SECOND=<older file>). v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nPending polish: merge-duplicate-materials tool for materials with different ids but the same name (same-id duplicates, 19 of them, are already folded by the save file); bundle splitting (single large JS file); leftover Zite wording inside old Version History text. (Record-level newest-wins merge is DONE in v5.2.)\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
    },
    {
      "id": "vh_512",
      "version": "5.1.2",
      "timestamp": "2026-12-06T18:00:00+10:00",
      "title": "Empty app for public release; safe save on close",
      "description": "A new wXp starts completely empty: only the section headings (Formwork, Foundation...) are built in, with no items, rates, materials, suppliers or example client details. Your own data comes back by importing your backup file. Closing the Windows app, or an update restarting it, now saves your last edit first.",
      "conversationLog": "v5.1.2: defaults.ts reduced to headings; labour/freight/contingency start at 0; supplier and client names removed from help text and history; real-number golden tests moved out of the repository (*.golden.test.ts is git-ignored); Windows shell asks the screens to flush IndexedDB before closing (app:flush). e2e/electron-import.cjs imports a real backup into an empty Windows app and checks every list survives a restart.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.1.2.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.1.2**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- Quotes, price database, materials, notes and app version history must never be rolled back by importing an old project (see handleImportProjectsOnly / mergeTeamData).\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.1.2 ships an EMPTY app (no items, rates, materials, suppliers or client names anywhere in source or tests; real golden tests live in a private folder, run them with WXP_DATA=<my backup>) and flushes the last edit before closing/updating. v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nPending polish: merge-duplicate-materials tool (3 duplicated ids: Poly Equal Elbow, Solvent Cement For DWV Pipes 500mL, Teflon Tape WHITE); bundle splitting (single large JS file); leftover Zite wording inside old Version History text; record-level \"newest wins\" merge for the same price edited in two places.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
},
    {
      "id": "vh_511",
      "version": "5.1.1",
      "timestamp": "2026-12-06T17:00:00+10:00",
      "title": "Start-up password and public-repository clean-up",
      "description": "wXp now asks for a password before it opens, on the website, the Windows app and (when built) the Android app. The password is stored only as a salted fingerprint, not as text. Before the code goes public, all personal details were removed from it: the sample rent invoice is now blank, and old history notes no longer mention names, emails or accounts. Your own saved data is untouched.",
      "conversationLog": "v5.1.1: src/platform/gate.ts (PBKDF2-SHA256 salted fingerprint, constant-time compare), components/PasswordGate.tsx (3 wrong tries then growing wait), main.tsx shows the gate first and loads App only after unlock; unlocked state kept in sessionStorage so reloads do not re-ask, closing the window locks again; scripts/make-gate.mjs to change the password; defaultRentInvoice blanked; personal text removed from history entries; e2e/unlock.cjs (needs WXP_TEST_PASSWORD). CURRENT_SCHEMA unchanged.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.1.1.zip)\n\nI use wXp in Papua New Guinea (timezone UTC+10, currency PNG Kina \"K\"). Attached is the source of **wXp v5.1.1**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- Quotes, price database, materials, notes and app version history must never be rolled back by importing an old project (see handleImportProjectsOnly / mergeTeamData).\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.1.1 added a start-up password screen (src/platform/gate.ts, hashed; WXP_TEST_PASSWORD is needed to run e2e) and removed all personal data from the code (the repo is PUBLIC: never put names, addresses, phone numbers, bank details, emails or real prices in source, tests or docs). v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nPending polish: merge-duplicate-materials tool (3 duplicated ids: Poly Equal Elbow, Solvent Cement For DWV Pipes 500mL, Teflon Tape WHITE); bundle splitting (single large JS file); leftover Zite wording inside old Version History text; record-level \"newest wins\" merge for the same price edited in two places.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
},
    {
      "id": "vh_510",
      "version": "5.1",
      "timestamp": "2026-12-06T16:00:00+10:00",
      "title": "wXp 5.1 - Windows app (.exe) and GitHub builds",
      "description": "wXp now runs as a Windows program built from the very same code as the website. It keeps your data under a fixed address so updates never lose it, uses the normal Windows \"choose folder\" window for the wXp folder and saves backups, drawings and Final PDFs straight into it, prints PDFs with real Chromium (selectable text, smaller files, automatic fallback to the old method), and updates itself from GitHub Releases (installer) or tells you a new version exists (portable zip). The microphone buttons are hidden in the .exe: press Windows key + H to dictate. A GitHub robot builds the installer and portable zip whenever you publish a release. Nothing changed in the website behaviour or your saved data.",
      "conversationLog": "v5.1 (step 8a + GitHub Actions): electron/main.cjs (wxp://app privileged scheme with service workers, IPC for folder and PDF, electron-updater), preload.cjs, fsops.cjs (folder-restricted file ops); src/platform/electron.ts + nodeFs.ts (Windows folders behind the same handle API, so workspace.ts/folderBackup.ts are unchanged); workspace.pickFilesFromFolder; renderHtml.renderViaChromium (strips the app @media print CSS, checks page count == data-sheet count, else falls back); updates.ts/UpdateBanner desktop update bar; voice hidden when window.wxpDesktop; package.json: only electron-updater in dependencies, version 5.1.0; electron-builder.config.cjs (NSIS + zip); .github/workflows ci.yml + release.yml; docs/WINDOWS_AND_GITHUB_GUIDE.md; tests src/platform/desktopFs.test.ts, e2e/electron.cjs, e2e/electron-final.cjs. CURRENT_SCHEMA unchanged (1): no saved-data change.",
      "continuationPrompt": "# Prompt for the next chat (paste this, then attach wxp-source-v5.1.zip)\n\nI use wXp in Papua New Guinea (currency PNG Kina \"K\"). Attached is the source of **wXp v5.1**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). Read README.md first, then docs/WINDOWS_AND_GITHUB_GUIDE.md, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ (electron.ts, nodeFs.ts are the desktop bridge) so the screens stay identical.\n- The wXp folder (src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database. On desktop it is a real Windows folder via nodeFs.ts handles.\n- PDFs: src/platform/pdf/ (pdf-lib + html2canvas picture method; the .exe uses Electron printToPDF first and falls back automatically when the page count is off).\n- Every change adds a Version History entry with a continuation prompt. Big features bump the middle number, small tweaks the last. If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration.\n- Quotes, price database, materials, notes and app version history must never be rolled back by importing an old project (see handleImportProjectsOnly / mergeTeamData).\n- Before shipping: npm run build, npm test (with WXP_DATA=<my backup json>), the Playwright scripts in e2e/ (and xvfb-run -a node e2e/electron.cjs for the .exe).\n\nStatus: v5.1 added the Windows app (electron/, electron-builder.config.cjs) and GitHub Actions (.github/workflows). Voice notes in the .exe: mic hidden, use Win+H (decided). I still have to create my GitHub repo and test the .exe on Windows (guide in docs/). Tell me anything that failed there first.\n\nWhat I want next, in this order:\n1. Fix anything I report from the real Windows .exe / first GitHub build.\n2. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks, and add the apk job to .github/workflows/release.yml.\n3. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list.\n\nPending polish: merge-duplicate-materials tool (3 duplicated ids: Poly Equal Elbow, Solvent Cement For DWV Pipes 500mL, Teflon Tape WHITE); bundle splitting (single large JS file); leftover Zite wording inside old Version History text; record-level \"newest wins\" merge for the same price edited in two places.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n"
},
    {
      id: 'vh_500',
      version: '5.0',
      timestamp: '2026-12-06T15:00:00+10:00',
      title: 'wXp 5.0 - standalone web app complete',
      description: 'Milestone release. The 1-for-1 rebuild is finished: price database, BOQ estimating, builds and Final List, documents and Final Package PDF, drawings, backups to the wXp folder, notepad, voice notes, Ctrl+K and help all run with no server. Version numbers from here: big features raise the middle number (5.1, 5.2), small tweaks raise the last (5.1.1).',
      conversationLog: 'v5.0: version bump and release notes only (no behaviour change from 4.6). NEXT_CHAT_PROMPT.md added to the source: the prompt for the next chat (Windows .exe, GitHub builds, Android .apk, then quantity take-off).',
      continuationPrompt: '# Prompt for the next chat (paste this, then attach wxp-source-v5.0.zip)\n\nI use wXp in Papua New Guinea (currency PNG Kina "K"). Attached is the source of **wXp v5.0**, my standalone estimating app (React + Vite + TypeScript + Tailwind + Radix/shadcn). It is a 1-for-1 rebuild of my old Zite app and is now COMPLETE and running as an installable web app. Read README.md first, then the newest entries in Version History (src/store.ts, getDefaultVersionHistory).\n\nRules that must always hold:\n- One codebase for web, Windows .exe (Electron) and Android .apk (Capacitor). Features are built and tested on the web app first (desktop/laptop views for the .exe, phone view for the .apk), then the same code ships to all three.\n- Data: IndexedDB through src/platform/kv.ts (never localStorage). Files (drawings, pictures) stored once in IndexedDB (src/platform/files.ts). All platform-specific code lives in src/platform/ so the screens stay identical.\n- The wXp folder (File System Access API, src/platform/workspace.ts): Projects/<name>/Drawings and Final, Backups (+History, last 10), Exports, Database.\n- PDFs: src/platform/pdf/ (pdf-lib; HTML pages are photographed with html2canvas in renderHtml.ts). The .exe should swap in Electron printToPDF behind the same function.\n- Every change adds a Version History entry with a continuation prompt. Versions: 5.0 now; big features bump the middle number (5.1, 5.2...), small tweaks bump the last (5.1.1). If saved data changes, bump CURRENT_SCHEMA in src/platform/schema.ts and add a migration so old backups still open.\n- Quotes, price database, materials, notes and app version history must never be rolled back by importing an old project (see handleImportProjectsOnly / mergeTeamData).\n- Before shipping: npm run build, run tests with WXP_DATA=<my backup json>, and run the Playwright scripts in e2e/.\n\nWhat I want next, in this order:\n1. **Step 8a, Windows .exe**: Electron wrapper from the same build, fixed custom protocol origin (so IndexedDB data and wxp-files URLs persist), native folder dialog for the wXp folder, printToPDF, auto-update from GitHub Releases, installer + portable zip. Voice notes: decide with me.\n2. **GitHub Actions** workflow that builds the .exe and .apk on every release and publishes them.\n3. **Step 8b, Android .apk**: Capacitor, https://localhost origin, share/save-sheet for backups and PDFs, fixed signing key (explain how I keep it safe), phone layout checks.\n4. **Then new features: quantity take-off** (measure from the drawings, drive BOQ quantities automatically, complex buildings), plus the pending polish list below.\n\nPending polish: merge-duplicate-materials tool (3 duplicated ids: Poly Equal Elbow, Solvent Cement For DWV Pipes 500mL, Teflon Tape WHITE); bundle splitting (single large JS file); leftover Zite wording inside old Version History text; record-level "newest wins" merge for the same price edited in two places.\n\nWork in this order and ask me before anything expensive or irreversible. I am new to GitHub, Electron and Android, so explain each thing I must do in plain steps.\n',
    },
    {
      id: 'vh_460',
      version: '4.6',
      timestamp: '2026-12-06T07:30:00+10:00',
      title: 'Full audit: folder access, backups, split view, wording',
      description: 'Final fix pass before the Windows and Android apps. Backup, Restore, Archives and the status dot now ask Chrome for access to the wXp folder from your click (or open the folder chooser if none is linked). Split view has PDF and Print for every document. Every mention of Google Drive and Zite in the app now says wXp folder or Claude. The archive list is Backup history (last 10). The "backup is large" warning is gone. Restore points in the change log are kept on the newest 6 entries to keep backups small. A headless run clicked about 200 controls across every tab with no errors.',
      conversationLog: 'v4.6: workspace.ensureAccess(); App.folderAccess() before backup/restore/archives; testDriveConnection rewritten; SplitPackagePreview makePdf (PDF and Print for package documents via generateGenericPdf / generateDrawingPdf); DriveDrawingsDialog removed; wording sweep; MAX_SNAPSHOTS 6. e2e/crawl.cjs (click every control), e2e/step6c.cjs (backup, skip, archives, restore), e2e/final.cjs (drawings linked and copied into Projects/<name>/Drawings, backup stores files once, split PDF).',
      continuationPrompt: 'Continue wXp standalone build at step 8: Electron .exe (swap renderHtmlToPdf for webContents.printToPDF, serve the app from a custom protocol so the wxp-files service worker URLs work, native folder dialogs instead of File System Access prompts, voice notes need a speech service since Chrome SpeechRecognition is not in Electron) then Capacitor .apk (https://localhost origin; folder access via the Android file picker or share sheet).',
    },
    {
      id: 'vh_450',
      version: '4.5',
      timestamp: '2026-12-06T05:30:00+10:00',
      title: 'One wXp folder, backups, split-view print',
      description: 'Step 6. File > wXp folder: pick ONE folder and wXp creates Projects (a folder per project with Drawings and Final), Backups (compressed, skipped when nothing changed, last 10 kept or overwrite), Exports (JSON copies) and Database (quotes, prices, materials, notes, kept current automatically). Fixes: Final Package now saves into the project folder. Split view has Download PDF and Print. New File > Import projects only (keep my quotes): adds old projects without touching your current quotes, prices, materials or notes. Full Import still merges the database by id and never removes anything.',
      conversationLog: 'v4.5: workspace.ts layout (Projects/Backups/Exports/Database) + dir/readIn/writeIn; folderBackup.ts (gzip, fingerprint skip, History rotation KEEP_COUNT=10 or overwrite, Backups/Files stores each picture/drawing once, restoreFiles, scheduleDatabaseSave); api.ts Drive endpoints mapped onto the folder; savePackageToDrive bug fixed (check created no folder). App.tsx: handleImportProjectsOnly, database autosave effect, export copy to Exports. PrintView embedded toolbar. Tests: mergeTeamData rule, headless OPFS runs for Final save, backup, export and export-import round trip.',
      continuationPrompt: 'Continue wXp standalone build at step 7: extras (notepad, voice notes, Ctrl+K, help) check, then step 8 Electron .exe (swap renderHtmlToPdf for printToPDF, serve from a custom protocol so wxp-files works) and Capacitor .apk. Also pending: merge-duplicate-materials tool, remaining Zite wording, bundle splitting, and a database record-level newest-wins merge if needed.',
    },
    {
      id: 'vh_440',
      version: '4.4',
      timestamp: '2026-12-06T00:40:00+10:00',
      title: 'Documents, drawings and the Final Package PDF',
      description: 'Build step 5. The Final Package, Cost Summary, BOQ, Materials List, Timber, Invoice (tax and rent), Transmittal, Purchase Orders, Reports, 3D Draft and the Drawing Set now all make their PDFs inside the app, with no server. New: File > Projects folder (one folder on your PC with a sub-folder per project: Drawings and Final), and Drawing Register > Link from folder, which matches your drawing PDFs to the register by sheet number or title. Finished Final Packages save into that project folder (older copies kept in Final/Previous, last 3).',
      conversationLog: 'v4.4 (build step 5): src/platform/pdf/* lifts the original pdf-lib code (drawingPdf, merge, count) and the HTML builders (taxInvoice, rentInvoice, draft3d); renderHtml.ts is the new HTML-to-PDF engine (hidden iframe, html2canvas-pro per page, pdf-lib) and replaces the Zite server renderer. pdfRaster.ts renders PDF drawings with pdf.js for previews and thumbnails. drawingFiles.ts stores a drawing once in IndexedDB (fileUrl wxp-files/<id>, driveFileId local:<id>) and matches files to register rows. workspace.ts keeps the projects folder handle (File System Access API). LinkDrawingsDialog + ProjectsFolderDialog added; DrawingRegister/FinalPackageView wording changed from Drive to saved/project folder. Tests: pdf.test.ts (matching of the 11 real project file names, @page parsing, page cutting). Headless run: 11 files matched correctly, drawing set 11 A3 pages, Final Package 28 pages in 10 s.',
      continuationPrompt: 'Continue wXp standalone build at step 6: backups and updates. Replace the remaining stubs in src/platform/api.ts (backupToDrive, archiveToDrive, checkDriveBackup, restoreFromDrive, listDriveArchives, restoreArchive) and driveStatus with a local-folder backup using src/platform/workspace.ts (projects folder, sub-folder Backups): gzip-compressed, skipped if unchanged, option to overwrite one file or keep the last 10 rotating, images stored once and referenced (drawing and sketch files live in IndexedDB store files; stripDrawings in store.ts currently drops fileUrl when driveFileId is set, so backups must carry the local files). Re-point the Backup overdue banner and Drive menu/dot to the folder. Keep the rules in README.md: kv not localStorage, version-history entry after every change, bump CURRENT_SCHEMA with a migration when saved data changes.',
    },
    {
      id: 'vh_430',
      version: '4.3',
      timestamp: '2026-12-05T22:50:00+10:00',
      title: 'Builds and Final List verified',
      description: 'Build step 4. Builds (Base, supplier estimates, new Build versions) and the Final List (best price) run fully on this device and reproduce your real project numbers: Final List K[figure] materials, K[figure] with labour and freight, supplier build K[figure]. Tests cover cheapest-price selection, hand-picked overrides, and switching the quantity source.',
      conversationLog: 'v4.3 (build step 4): src/finalList.golden.test.ts (5 tests on real data). Headless UI check: Final List dialog opens with correct totals and per-hardware footers; Build version creates Build 2 with its own price column. No code changes were needed in finalList.ts or the build components; they lifted unchanged.',
      continuationPrompt: 'Continue wXp standalone build at step 5: documents + Final Package PDF (browser print-to-PDF for the whole package, then pdf-lib stamping and merging). Replace the stubs in src/platform/api.ts (generateGenericPdf, generateTaxInvoicePdf, generateRentInvoicePdf, generateDrawingPdf, generate3dDraftPdf, mergeFinalPackage, countPdfPages, getDrawingImage, generateThumbnail, uploadDrawingToDrive, upload3dDraft, listDriveDrawings).',
    },
    {
      id: 'vh_420',
      version: '4.2',
      timestamp: '2026-12-05T22:30:00+10:00',
      title: 'BOQ estimating verified + reliable updates',
      description: 'Build step 3. The BOQ estimating engine reproduces your real project numbers exactly (materials K[figure], grand total K[figure], Final List K[figure]) and passes checks for quantity edits, switching items off and on, and category totals. Updates are more reliable: a build that finished downloading before the page was ready is now picked up, and File > Check for updates shows your version and looks for a new one.',
      conversationLog: 'v4.2 (build step 3): engine tests on real data (src/engine.golden.test.ts, run with WXP_DATA): category subtotals sum to materials total; qty override moves total by qty x rate; enabled toggle; labour/freight/contingency. platform/updates.ts: watch reg.installing and reg.waiting, poll every 30 min and on online, checkForUpdate(); File menu item Check for updates (vX).',
      continuationPrompt: 'Continue wXp standalone build at step 4: builds + Final List (price comparison builds, Final List best price, overrides).',
    },
    {
      id: 'vh_411',
      version: '4.1.1',
      timestamp: '2026-12-05T21:10:00+10:00',
      title: 'Save Zite images: add pictures by hand when a download is blocked',
      description: 'Zite refused to hand 7 pictures (the cover page render and 6 3D draft sketches) to the new site. The Save Zite images dialog now lists each blocked link; open it, right-click Save image as, then press Add the saved pictures and wXp matches them by file name and rewires every reference.',
      conversationLog: 'v4.1.1: rescueFromFiles() in platform/rescueImages.ts (matches by saved name incl. " (1)" suffix, or original name after the Zite id prefix), dialog UI with links + file picker, unit test.',
      continuationPrompt: 'Continue wXp standalone build at step 3: BOQ estimating.',
    },
    {
      id: 'vh_410',
      version: '4.1',
      timestamp: '2026-12-05T20:30:00+10:00',
      title: 'Price database check + Save Zite images into wXp',
      description: 'Build step 2. The price database (materials, quotes, My Links, estimated, attention) runs fully on this device with your 413 prices and 5 supplier quotes. New File menu item "Save Zite images into wXp" copies signatures, cover photos, sketches and thumbnails still hosted on Zite onto this device and rewrites every reference; links that no longer answer are left untouched and listed.',
      conversationLog: 'v4.1 (build step 2): platform/rescueImages.ts (scan + rescue, unit-tested with a mocked fetch), components/RescueImagesDialog.tsx (opened from File menu via wxp:open-rescue-images, mounted in main.tsx). Price database code unchanged from wxp-8 (no Zite dependency). Known data note: 3 material ids (Poly Equal Elbow, Solvent Cement For DWV Pipes 500mL, Teflon Tape WHITE) appear 10/7/5 times in the imported data with differing fields; left as-is.',
      continuationPrompt: 'Continue wXp standalone build at step 3: BOQ estimating. Golden check: sample project materials total K[figure], base grand total K[figure] (src/engine.golden.test.ts, run with WXP_DATA).',
    },
    {
      id: 'vh_400',
      version: '4.0',
      timestamp: '2026-12-05T15:30:00+10:00',
      title: 'Standalone wXp: no Zite, runs on your own device',
      description: 'wXp is now a standalone app. Everything is stored on this device in IndexedDB (no 5 MB limit), uploaded images are kept once and referenced, sign-in is gone, and the same code is being packaged as an installable web app, then a Windows .exe and an Android .apk. Your existing JSON backups open unchanged; backups now carry a data schema version so old files keep opening after future changes. The change log is capped at about 100 steps.',
      conversationLog: 'v4.0 (build step 1): new Vite/React/TS/Tailwind project lifted from apps/wxp-8. platform/kv.ts (sync API over IndexedDB, replaces localStorage), platform/idb.ts, platform/files.ts + upload.ts (uploads to IndexedDB, served by the service worker at wxp-files/<id>), platform/schema.ts (CURRENT_SCHEMA + migrations, upgradeBackup on import), platform/api.ts (stubs for PDF/Drive endpoints rebuilt in steps 5-6), platform/updates.ts + UpdateBanner (service worker update banner). useAuth removed. Fonts self-hosted.',
      continuationPrompt: 'You are continuing development on wXp (standalone, no Zite). Stack: React, Vite, TypeScript, Tailwind, Radix/shadcn, dnd-kit, recharts, pdf-lib. All data is stored in IndexedDB through src/platform/kv.ts (never localStorage). Currency is PNG Kina (K), branding is "wXp" only. Add a version history entry after every change and bump CURRENT_SCHEMA with a migration in src/platform/schema.ts when the saved shape changes. Ask what to build next.',
    },
    {
      id: 'vh_384',
      version: '3.84',
      timestamp: '2026-11-27T17:20:00+10:00',
      title: 'Cost Summary chart: all categories, matching colours',
      description: 'The Top Categories chart now shows every work section with roomier rows and full labels, still on one page. Each bar uses the same colour as its dot in the Cost by Category table, and Landing & Stairs no longer shares Formwork\'s orange.',
      conversationLog: 'v3.84: PackagePages summaryBlocks — PIE[i % PIE.length] (was clamped at 7), BarChart shows all cats, row 17/22px, YAxis 200, per-bar Cell colours.',
      continuationPrompt: 'Continue wXp! v3.84. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_383',
      version: '3.83',
      timestamp: '2026-11-27T16:50:00+10:00',
      title: 'Final Package pages fit cleanly',
      description: 'The last sheet of a multi-page invoice is no longer cut off: the "Thank you" footer sits fully at the bottom of the sheet. The Cost Summary is more compact when the supplier comparison is shown, so the comparison fits on the first page instead of leaving a near-empty second page. The standalone Tax Invoice PDF now shows the basis column, extra charges, provisional items and the fee wording, like the package invoice.',
      conversationLog: 'v3.83: PackagePages Sliced last sheet uses full height and --bleed-h = from + ph - band - top so the doc footer lands at the sheet bottom. summaryBlocks compact chart/notes when compareBuilds. generateTaxInvoicePdf handles extraCharges/showFeeBasis.',
      continuationPrompt: 'Continue wXp! v3.83. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_382',
      version: '3.82',
      timestamp: '2026-11-26T12:45:00+10:00',
      title: 'Smarter pre-flight proof-reading',
      description: 'Pre-flight now proof-reads the package: common construction misspellings (surgury, conccrete, ammendments, wih…), mixed spellings (louvre/louver), near-duplicate rows with different prices, internal and external doors with the same size, ALL CAPS descriptions, sizes repeated in descriptions, rows with no size on the Materials List, inconsistent units, cover brand vs contractor name, and a reminder to check the title blocks inside drawing files. The cover page labels are also easier to read.',
      conversationLog: 'v3.82: proofChecks() in finalPackage.ts (MISSPELT dictionary, VARIANTS, near-dup grouping by base name + first number, door-size, caps, size-repeat, no-size, unit FAM, brand-vs-contractor, dwg-embedded). CoverSheet fullbleed fg/muted brighter.',
      continuationPrompt: 'Continue wXp! v3.82. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_381',
      version: '3.81',
      timestamp: '2026-11-26T02:00:00+10:00',
      title: 'Final Package: one-page invoice + glass look',
      description: 'The invoice (and cover) now always fits one clean page when it runs up to 75% over — shrunk evenly with room left for the footer stamp, so nothing is cut or overlapped, in the preview and the PDF alike. The Final Package screen has a new glassy, layered look: frosted panels, raised document cards, a glowing main button and deeper paper shadows.',
      conversationLog: 'v3.81: PackagePages Sliced FIT_LIMIT 1.75, scale = (ph - STAMP_BAND)/h. index.css fp-stage/fp-glass/fp-card/fp-cta/fp-sheet-wrap (screen only) used in FinalPackageView.',
      continuationPrompt: 'Continue wXp! v3.81. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_380',
      version: '3.80',
      timestamp: '2026-11-26T01:45:00+10:00',
      title: 'Final Package: print-accurate pages + smarter pre-flight',
      description: 'Invoice and cover pages no longer get chopped mid-line between sheets: a page that is only slightly too tall is shrunk to fit one sheet, and longer ones break cleanly between rows and boxes. The preview and the PDF use the same layout, so what you see is what prints. New look: grand total and a Ready / To fix badge in the header, options grouped in a card, and the build buttons pinned at the bottom. Pre-flight now also catches rates far above the usual for the same unit (likely typos), one row carrying most of the cost, fractional counts, an empty estimate, invoice lines over 100% or at 0%, and invoice dates in the future or very old.',
      conversationLog: 'v3.80: PackagePages.tsx Sliced uses smartCuts() (never cuts through elements < half a page) and scales to one page when height <= 1.18x page; continuation sheets start CONT_TOP down. finalPackage.ts deepChecks() (rate-outlier, dominant, frac-qty, empty-estimate, inv-pct, inv-zero, inv-future, inv-old). FinalPackageView: header badge/total, Options card, sticky action footer.',
      continuationPrompt: 'Continue wXp! v3.80. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_379',
      version: '3.79',
      timestamp: '2026-11-25T08:40:00+10:00',
      title: 'Smart Pre-flight check',
      description: 'The Final Package pre-flight now scans the whole package: BOQ units, duplicates, zero quantities, broken formulas, mismatched emails/phones/company names, drawing numbers, titles and revisions. Tap any item for a hint and a "Go to" button that jumps to the exact row or page and highlights it. "Skip — keep as is" moves an item to a dimmed Skipped list so it never blocks Final. "Copy" copies the fix list as a prompt. Transmittal Rev now matches the drawing stamp issue, and the Cost Summary chart shows 2.5k / 7.5k ticks correctly.',
      conversationLog: 'v3.79: finalPackage.ts Check {level block|warn|info, hint, go {doc|kind+id}, prompt}; smartChecks() + fixPrompt(). FinalPackageSettings.skippedChecks. Preflight panel in FinalPackageView (Go → onClose + focusRecord / editPackageDoc). New checks belong in smartChecks().',
      continuationPrompt: 'Continue wXp! v3.79. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_378',
      version: '3.78',
      timestamp: '2026-11-25T06:15:00+10:00',
      title: 'Final Package download fixed',
      description: 'Final and Proof downloads no longer crash on big packages: documents are uploaded first and combined from links. Special characters in project names no longer break page stamping, a document that fails now says which one, and a page-count hiccup no longer stops the whole package.',
      conversationLog: 'v3.78: FinalPackageView uploads base64 parts before mergeFinalPackage; decode via data: URL fetch. mergeFinalPackage checks res.ok, names bad parts, sanitises text to WinAnsi. countPdfPages returns 0 on failure (frontend falls back to estimate).',
      continuationPrompt: 'Continue wXp! v3.78. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_377',
      version: '3.77',
      timestamp: '2026-11-24T22:55:00+10:00',
      title: '3D views share one drawing sheet',
      description: 'Sketches switched to "Insert into Drawings" now go together on ONE drawing sheet with one title block, in a grid with numbered captions that fits A4 or A3. With more views than fit (auto: 6 on A4, 9 on A3, or a set max) they are split evenly over extra sheets numbered -1, -2. Set number, title, status, paper and views per sheet from the "Drawing sheet" button in 3D Draft. The 3D review pages are unchanged.',
      conversationLog: 'v3.77: DraftSettings.drawingSheet (SketchSheetSettings) holds the shared title block; asDrawing.enabled is the include switch. sketchSetDrawings() makes rows "sk:set:<i>" with DrawingEntry.sketchImages; grid = sketchGridCells mirrored in generateDrawingPdf.ts.',
      continuationPrompt: 'Continue wXp! v3.77. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_376',
      version: '3.76',
      timestamp: '2026-11-24T22:40:00+10:00',
      title: '3D sketches can also be drawing sheets',
      description: 'Each 3D Draft sketch has an "Insert into Drawings" switch (on the card, in the editor and in Edit All). Turn it on after the client approves, set the drawing number, title, revision, status, scale, paper and orientation, and the same image also prints as a title-block sheet in the Drawing Register, Print Preview, the drawings PDF and the Final Package. The 3D review page is unchanged, and the sheet has its own position and zoom (Drawings → Adjust). Sheets from 3D show a 3D badge; "Remove from drawings" turns the switch off without deleting the sketch.',
      conversationLog: 'DraftSketch.asDrawing (SketchAsDrawing in types.ts). src/lib/sketchDrawings.ts: mergedDrawings(state) derives rows (id "sk:<sketchId>", sourceSketchId) and inserts them by number; applyDrawingsChange writes register edits back into the sketch and switches off removed rows. Never stored as DrawingEntry. All drawing readers (PrintView, PackagePages, finalPackage, FinalPackageView, QuickSearch, CoverSheet, CoverPageEditor, buildDrawingPdfInput) use mergedDrawings. PDF uses the CDN image for sketch sheets. UI: InsertIntoDrawings.tsx. Insight kind sketch-drawing.',
      continuationPrompt: 'Continue wXp! v3.76. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_375',
      version: '3.75',
      timestamp: '2026-11-24T17:55:00+10:00',
      title: 'Find in Final Package (Acrobat style)',
      description: 'Final Package preview has a Find box (Ctrl+F). Type a word, press Enter or the ↓ arrow for the next match (Shift+Enter or ↑ for previous). It jumps to that page, highlights every match in yellow and the current one in orange, and shows "3 of 12".',
      conversationLog: 'PackageFindBar.tsx (TreeWalker over PanViewer content, skips [data-measure]; CSS Custom Highlight pkg-find / pkg-find-current in index.css; scrollIntoView on current match). Mounted in FinalPackageView PanViewer toolbarStart.',
      continuationPrompt: 'Continue wXp! v3.75. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_374',
      version: '3.74',
      timestamp: '2026-11-24T17:35:00+10:00',
      title: 'Timber list headings stay with their tables',
      description: 'In the Final Package, the "1 · Timber Schedule" and "2 · Timber Cut List" headings now always start on the same page as their table, so a heading is never left alone at the bottom of a page.',
      conversationLog: 'PackagePages Block gains keep?: n (following blocks kept on the same page); Paged adds their heights to the fit check. b-sched and b-cut use keep: 2 (banner + group head + first row).',
      continuationPrompt: 'Continue wXp! v3.74. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_373',
      version: '3.73',
      timestamp: '2026-11-24T07:10:00+10:00',
      title: 'Timber lists split + BOQ quote references',
      description: 'Timber page shows two clearly separate lists: 1 · Timber Schedule (navy) then 2 · Timber Cut List for sawmill or hardware (gold). The Final Package BOQ ends with Quote References: every quote used is listed by default; untick any or all, or edit how each prints (Quote refs button in Final Package settings and the BOQ split view). Manual rates are no longer listed and revision-named quotes merge into the real quote.',
      conversationLog: 'lib/quoteRefs.ts (usedQuoteRefs/printedQuoteRefs, follows package source), QuoteRefsPicker.tsx, finalPackage.excludedQuoteRefs + quoteRefEdits. PackagePages boqBlocks adds QuoteRefsBlock; timberBlocks uses ListBanner.',
      continuationPrompt: 'Continue wXp! v3.73. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_372',
      version: '3.72',
      timestamp: '2026-11-24T02:45:00+10:00',
      title: 'Lock / unlock split views + pure black PDF text',
      description: 'Every split view has a Lock button. A locked Estimate split view stays on its sheet (e.g. Timber Schedule) while you switch tabs and edit, updating live so you can see edits flow through; Reset layout and opening Prices no longer close it. Unlock snaps back to the current tab. In Cover Page, Edit All Drawings and Edit All 3D Draft, lock stops the preview jumping when you edit a section. PDF text is now forced to pure black.',
      conversationLog: 'SplitDivider.tsx: useSplitLock(name) (wxp_split_lock_<name>) + SplitLockButton. App main split respects splitLockedRef. lib/pdfInk.ts inkBlack() applied in all HTML PDF generators.',
      continuationPrompt: 'Continue wXp! v3.72. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_371',
      version: '3.71',
      timestamp: '2026-11-24T00:30:00+10:00',
      title: 'Split views: Ctrl+scroll zoom, resizable, edit-from-package',
      description: 'Every split view (Estimate split view, Cover Page, Edit All Drawings, Edit All 3D Draft pages) and the Final Package preview now share one viewer: Ctrl/⌘ + scroll zooms around the cursor only while hovering it (the browser page never zooms), scroll or drag pans inside it, pinch zooms on touch, with Fit page, Fit width, zoom % and Previous/Next sheet. The divider between editor and preview can be dragged (remembered per device; double-click or Reset layout restores it). The Estimate split view shows package documents exactly as they print, with In package, estimate source and paper/orientation controls. In the Final Package, the pencil on each document or "Edit this page" on a clicked sheet opens that page with split view on it, and "Back to Package" returns. Timber list now separates the information schedule from the Timber Cut List (sawmill / hardware order).',
      conversationLog: 'New SheetViewer.tsx (native scroll + scale, non-passive Ctrl+wheel, drag/pinch, [data-no-pan]), SplitDivider.tsx (useSplitWidth per viewport, wxp:reset-layout). SplitPackagePreview uses PackageDocSheets + DocControls. finalPackage.ts EDIT_PACKAGE_DOC_EVENT / editPackageDoc / DOC_EDIT_TARGET, handled in App + DesktopLayout. PanViewer now wraps SheetViewer. lib/timberCut.ts shared by TimberTab, PrintView and PackagePages.',
      continuationPrompt: 'Continue wXp! v3.71. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_370',
      version: '3.70',
      timestamp: '2026-11-23T19:40:00+10:00',
      title: 'Final Package: real sheets, smarter Fit page, client Summary charts',
      description: 'Every document now previews as separate real sheets (A4 portrait, A3 landscape for drawings/sketches) with the navy/gold header, footer, "Sheet n of m" and overall "Page X of Y". BOQ, Materials and Timber split across pages with table headers repeated; the PDF breaks on the same pages. Fit page fits the hovered / clicked / centred sheet (double-click any sheet too). Transmittal lists each document with paper size, sheets, page range and rev. The Summary is dashboard-style with a pie chart, top-categories bar chart and Materials/Labour/Freight/Contingency split, using only the chosen estimate; an "Include build comparison" switch adds a Base vs builds table.',
      conversationLog: 'New src/components/PackagePages.tsx (PackageDocSheets, Paged measurer/paginator with continuation heads, Sliced for cover/invoice, Native for drawings/3D drafts, Stamp mirrors mergeFinalPackage). FinalPackageView counts pages per doc, builds PackageDocRow for the transmittal, new PanViewer with active sheet. finalPackage.compareBuilds. mergeFinalPackage stamps "Label - Sheet n of m".',
      continuationPrompt: 'Continue wXp! v3.70. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_369',
      version: '3.69',
      timestamp: '2026-11-23T19:10:00+10:00',
      title: 'Final Package: Proof vs Final, storage saver, real-size preview',
      description: 'Two buttons: Proof (light) downloads a small PDF with a faint DRAFT stamp (drawings at preview quality, sketch thumbnails) and never touches Drive. Final: Print & Save confirms, builds full quality, downloads "FINAL – Rev N" and saves to Drive; older finals move to the Drive bin (keep 1, or 2 with the toggle). If nothing changed since the last Final, no new upload. The preview is now a pannable viewer (drag, Ctrl+wheel/pinch zoom, Fit page/width) showing every document at its real paper size with page labels.',
      conversationLog: 'mergeFinalPackage mode proof|final (watermark, useObjectStreams, stamp scales with page width, returns bytes). savePackageToDrive keep + trash older FINAL PDFs. finalPackage.rev/keepTwo/lastSaved.hash via packageHash; docPaper in finalPackage.ts; PanViewer in FinalPackageView.tsx.',
      continuationPrompt: 'Continue wXp! v3.69. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_368',
      version: '3.68',
      timestamp: '2026-11-23T17:40:00+10:00',
      title: 'Final Package — every client document as one PDF',
      description: 'New Final Package screen (header button, Ctrl+K, or the wxp:open-final-package event). Cover, Transmittal, Summary, BOQ, Timber, Materials, Tax Invoice, Drawings and 3D Draft sketches, each with a tick, drag-to-reorder, a Ready / Missing info / Empty badge and a live preview. "Which estimate?" (Final List, Base or a build) drives the Summary, BOQ and Invoice so totals agree. A pre-flight check blocks unpriced rows and a missing invoice number, and warns about unlocked rows, missing signatures, drawings not on Drive and an empty transmittal. One combined PDF with a navy/gold header, footer and Page X of Y is downloaded and saved as a dated copy in wXp Files/Final Packages/<project> on Drive. The transmittal lists the included documents.',
      conversationLog: 'src/lib/finalPackage.ts (settings, applyEstimateSource, docStatus, preflight), FinalPackageView.tsx, PrintView PackageDocBody + TransmittalSheet docs prop, endpoints mergeFinalPackage (pdf-lib merge + stamp) and savePackageToDrive (withDrive). AppState.finalPackage. Insight kind final-package.',
      continuationPrompt: 'Continue wXp! v3.68. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_367',
      version: '3.67',
      timestamp: '2026-11-23T16:30:00+10:00',
      title: 'Search inside quotes + smarter search with See more',
      description: 'The Quotes page has a search box covering supplier, ref, date and every quote line (description, size, code, unit, amount). Matching quotes open by themselves, only matching lines show with highlights, and "Show all N lines" / "See more" reveal the rest. Picking a quote line in Ctrl+K now jumps to that exact line and flashes it. Search is smarter everywhere: any word order, light typos, plurals, sizes written any way, amounts with or without K/commas, best matches and recent quotes first. Ctrl+K shows 5 per group with "See more".',
      conversationLog: 'New src/lib/smartSearch.ts (normalize, scoreMatch, prepare, hasAmountHit, highlightParts). focusRecord kind quoteLine with parentId. QuotesView search/limit/showAllIds, QuoteLineCards query + data-record-id. QuickSearch scored filterIndex, PER_GROUP=5 with See more.',
      continuationPrompt: 'Continue wXp! v3.67. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_366',
      version: '3.66',
      timestamp: '2026-11-23T03:45:00+10:00',
      title: 'Clear estimate labels and no duplicate prices in rate search',
      description: 'Estimated (EST) rows in the rate search, build rate picker and description suggestions now always show the timber section with the length (e.g. "150×38 · 3.3m"), looked up from the estimate, its source quote line, the material\'s sizes or sibling quote lines. If it really can\'t be found, a red "section unknown" chip shows. Every estimate has a line saying where it came from, how it was scaled, the margin and the date, and hovering shows the full trace. Each price now appears once: a price already shown as Saved or in My Links isn\'t repeated, and identical prices from several quotes collapse into one row (the newest) with "also in N other quotes". The 💡 Efficiency tab lists estimates missing their section or source with a Repair button.',
      conversationLog: 'New src/lib/estimateLabel.ts (looseKey, estimateInfo with material/sibling lookup, dupKey, dedupeByPrice). RateSearchDropdown: EntryRow materials/others props + trace tooltip, deduped groups (Saved > My Links > Materials > Quotes). BuildRateCell: dupKey de-dup with othersById. PriceSuggest rows use estimateInfo. efficiencyInsights 4b estimate-incomplete insights with fix.entryId; IdeasButton Repair → openEstimateFor.',
      continuationPrompt: 'Continue wXp! v3.66. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_365',
      version: '3.65',
      timestamp: '2026-11-23T03:30:00+10:00',
      title: 'Rate search finds everything; estimates are labelled clearly',
      description: 'Typing in the Rate search now searches the whole price database, not just prices that look like the row — so "c/s" on a Timber Cover Strip row finds C/S 38×12. Search ignores case, slashes, ×/x, dashes and spaces (c/s = cs, 38x12 = 38×12) and shows up to 50 results, row matches first. Estimated (EST) prices now show their timber section with the length (e.g. "150×38 · 3.3m") and a line saying which real quote line they were worked out from and how they were scaled.',
      conversationLog: 'RateSearchDropdown: looseKey/entryMatchesSearch (also used by showSaved), estimateInfo + EntryRow priceDatabase prop (passed from RateSearchDropdown and BuildRateCell). pageHelp boq task updated.',
      continuationPrompt: 'Continue wXp! v3.65. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_364',
      version: '3.64',
      timestamp: '2026-11-23T02:10:00+10:00',
      title: 'Google Drive reconnected after project import',
      description: 'Rebuilt the app so Drive backup, restore, drawing uploads and the Drive status dot can reach the Google Drive connection again. Since the import, the status check had been failing every 5 minutes with "Integration googleDrive not found".',
      conversationLog: 'Logs: driveStatus failed with "Connections.get failed: Integration googleDrive not found" (build predated the connection). Verified connection via one-off script (200). No code change needed beyond a rebuild.',
      continuationPrompt: 'Continue wXp! v3.64. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_363',
      version: '3.63',
      timestamp: '2026-11-22T23:30:00+10:00',
      title: 'Size list finds the same timber used elsewhere',
      description: 'The Size list now has a "Same timber used elsewhere" section at the top. It finds rated rows anywhere in the BOQ, My Links and saved descriptions with the same section size (150x38 matches "HWD 150×38mm X 3M" and "150 X 38/3.0 Mtr"). Picking one sets the size, links the same rate and saves the size to this material. It searches as soon as the list opens when the row\'s size has no rate, and rated sizes from other materials are no longer hidden by an unrated copy.',
      conversationLog: 'src/lib/usedElsewhere.ts (setBoqCategories from App render, sectionKey, findUsedElsewhere). MaterialSizeDropdown: elsewhere section + pickElsewhere; crossMaterialSizes only hides sizes this material has RATED.',
      continuationPrompt: 'Continue wXp! v3.63. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_362',
      version: '3.62',
      timestamp: '2026-11-20T16:45:00+10:00',
      title: 'Final List compares Base vs your builds',
      description: 'The Final List now always includes your Base estimate as a price column, and any build with its own rates (quote, linked rows or typed rates) counts as a hardware — no extra build needed.',
      conversationLog: 'finalList.getHardwares: base pseudo-hardware id "base" + builds with any itemRates. DashboardView skips base in hardware cards. FinalListDialog empty state when only base. pageHelp text updated.',
      continuationPrompt: 'Continue wXp! v3.62. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_361',
      version: '3.61',
      timestamp: '2026-11-20T16:00:00+10:00',
      title: 'Final List — best price across hardwares',
      description: 'New "Final List" button in the Builds bar. It lists your locked & complete rows with each hardware\'s price side by side (from builds priced from a quote), picks the cheapest automatically, and lets you override any row. Choose whose quantities to use (Base or a build). The footer shows each hardware\'s total, the Final List total and the saving. The Overview has a "Showing estimate" picker (Final List by default, or Base / any build), and the Dashboard has a Builds & Final section.',
      conversationLog: 'src/lib/finalList.ts (computeFinalList, getOverviewSource, categorySubtotalFor, OPEN_FINAL_LIST_EVENT). AppState.finalList {qtySource, overrides} + overviewSource. FinalListDialog.tsx mounted in App (event) and CenterPanel (button). ProjectDashboard SourcePicker; DashboardView BuildsFinalSection. Efficiency kind final-list.',
      continuationPrompt: 'Continue wXp! v3.61. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_360',
      version: '3.60',
      timestamp: '2026-11-19T13:40:00+10:00',
      title: 'Moved materials stay highlighted until confirmed',
      description: 'When a material moves to another group (editing, Sync All, Move to group or the wizard), it now sits at the top of its new group with an amber edge and a "Moved" tag until you press Confirm. Group headers show "N to confirm" with a Confirm all button, and a "Moved (N)" filter at the top shows only the materials still waiting. The mark is saved with your data and backups.',
      conversationLog: 'Material.movedAt (types.ts). MaterialsView wraps onChange to stamp movedAt whenever a material group changes; confirmMoved clears it via the raw onChange. Moved sort first in sortMats; movedOnly filter chip; MaterialRow onConfirmMoved prop.',
      continuationPrompt: 'Continue wXp! v3.60. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_359',
      version: '3.59',
      timestamp: '2026-11-18T14:40:00+10:00',
      title: 'Drive files stay private + archive retry',
      description: 'The app can now only open its own files on Google Drive (inside "wXp Files"), never anything else in the connected Drive account — this covers archive restore, drawing previews, thumbnails and drawing PDFs. The Drive Archives window has a Try again button when loading fails.',
      conversationLog: 'lib/drive.ts assertAppDriveFile walks parents up to "wXp Files"/"wXp-Archives"; used in restoreArchive and getDrawingImage. ArchiveBrowserDialog: Try again bumps reloadKey.',
      continuationPrompt: 'Continue wXp! v3.59. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_358',
      version: '3.58',
      timestamp: '2026-10-28T03:30:00+10:00',
      title: 'App zoom control + layered dark tiers',
      description: 'New − / % / + zoom control in the header scales the whole interface from 70% to 130% (click the % to reset). Ctrl/Cmd +, − and 0 zoom the app instead of the browser. Zoom is remembered separately for Laptop (starts at 75%) and Desktop (100%). The dark theme now steps lighter from the header down: header darkest, main tabs, category tabs, toolbars, then the workspace, each separated by a thin border.',
      conversationLog: 'Zoom store in lib/useViewport.ts (wxp_zoom_<mode> in localStorage, --wxp-zoom + inline html zoom, .h-screen height calc). ZoomControl.tsx in Header. Tier vars --tier-1..5 with .tier-N classes in index.css; applied to Header, CategoryTabs, toolbars/builds bar, and <main> workspace.',
      continuationPrompt: 'Continue wXp! v3.58. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_357',
      version: '3.57',
      timestamp: '2026-10-28T03:20:00+10:00',
      title: 'Compact estimate screen + smaller Laptop view',
      description: 'Main tabs and category tabs now share one row; the lock progress sits inline in the toolbar with a slim line underneath; the Builds bar uses an info icon instead of the long helper sentence and shows "missing quantities" as a compact chip with Fill from base; the estimate table header is a short single band with build name, menu and Price on one line and "grey = same as base" in a tooltip. Laptop view is now scaled to 75%.',
      conversationLog: 'CategoryTabs merged prop (desktop/laptop) uses display:contents sub-rows inside one flex row. CategoryProgressInline in the toolbar (absolute 2px line); CategoryProgressBar now mobile only. Builds bar: Info tooltip + missing chips (banner mobile only). Laptop zoom 0.75 via html.wxp-laptop CSS plus inline documentElement.style.zoom set in App render.',
      continuationPrompt: 'Continue wXp! v3.57. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_356',
      version: '3.56',
      timestamp: '2026-10-28T03:05:00+10:00',
      title: 'Laptop view = Desktop view, scaled down',
      description: 'Laptop view now shows exactly the same layout as Desktop (Overview panel, prices + Split View together, full estimate table and build columns), with everything scaled to 82% so it fits smaller screens.',
      conversationLog: 'html.wxp-laptop class (set in App.tsx render) applies zoom: 0.82 in index.css (.h-screen compensated). getViewport() returns desktop when the class is present, so dense/laptop layout rules no longer apply; DesktopLayout forceCollapseLeft is always false.',
      continuationPrompt: 'Continue wXp! v3.56. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_355',
      version: '3.55',
      timestamp: '2026-10-27T22:55:00+10:00',
      title: 'No sign-in — anyone with the link',
      description: 'The app no longer uses sign-in at all, so anyone with the link can open it straight away without an invite.',
      conversationLog: 'Removed zitejs/auth useAuth from App.tsx (authorRef stays undefined).',
      continuationPrompt: 'Continue wXp! v3.55. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_357',
      version: '3.57',
      timestamp: '2026-11-19T01:20:00+10:00',
      title: 'Sticky notes on BOQ rows',
      description: 'Each BOQ row can carry a sticky note. Click the note icon beside the lock to write one; hover the yellow icon to read it; click "Done — clear note" once handled. Notes are saved with the project and included in backups.',
      conversationLog: 'EstimateItem.stickyNote {text, at}; src/components/StickyNote.tsx (HoverCard read + Popover edit); used in SortableItemRow and mobile rows.',
      continuationPrompt: 'Continue wXp! v3.57. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_356',
      version: '3.56',
      timestamp: '2026-11-19T01:10:00+10:00',
      title: 'Finished rows stand out + Group button',
      description: 'Rows that are switched on and locked are now dark charcoal raised cards with bold white text, a green edge and a green lock. Open rows sit on a darker surface, Off rows are dimmed, rows needing attention keep an amber edge, and row dividers are stronger. A new Group button sorts rows into Locked & complete, In progress, Needs attention and Off, each foldable with a count. Number order stays the default.',
      conversationLog: 'src/lib/boqGrouping.ts (rowStatus, groupItems, useBoqGrouping). CenterPanel: BoqGroupHeader, dragDisabled while grouped. index.css: --row-complete / --row-open, screen-only .row-* rules.',
      continuationPrompt: 'Continue wXp! v3.56. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_355',
      version: '3.55',
      timestamp: '2026-11-19T00:05:00+10:00',
      title: 'Easier-to-read 3D CAD look, resizable build columns, Reset layout',
      description: 'Brighter text and lifted backgrounds for low-brightness screens, stronger raised 3D look with a faint blueprint grid, a wide draggable grab bar between the base estimate and build columns (double-click to reset), a wider Overview divider, and a Reset layout button in the header.',
      conversationLog: 'index.css: --shadow-raised/--shadow-pressed, .wxp-splitter, screen-only 3D rules. BuildSplitter.tsx (useBuildColWidth, localStorage wxp_panel_buildw_<vp>); wxp:reset-layout event from Header resets DesktopLayout panels and build width.',
      continuationPrompt: 'Continue wXp! v3.55. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_354',
      version: '3.54',
      timestamp: '2026-10-27T21:55:00+10:00',
      title: 'Clear message when using an old app link',
      description: 'If Drive backup or restore is used from an old, removed copy of wXp!, the app now says so plainly and tells you to export JSON and open the current link, instead of showing a raw 403 error.',
      conversationLog: 'driveGuard: isStaleAppError ("This app is not available") handled first in handleNotPublished with STALE_APP_MESSAGE. Review pass: no dead buttons, raw fetches or user-dependent code found after the switch to open access.',
      continuationPrompt: 'Continue wXp! v3.54. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_353',
      version: '3.53',
      timestamp: '2026-10-27T21:46:00+10:00',
      title: 'Open link access — no login needed',
      description: 'Anyone with the app link can now open and use wXp! straight away, with no sign-in. Drive backup, restore and PDF downloads work for everyone.',
      conversationLog: 'zite.config.json accessMode external; removed authenticated: true from all src/api endpoints. useAuth author name falls back to undefined when signed out.',
      continuationPrompt: 'Continue wXp! v3.53. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_352',
      version: '3.52',
      timestamp: '2026-10-27T16:40:00+10:00',
      title: 'Set a rate with your own description from the Size list',
      description: 'Type a size in the Size list and click "+ Set rate for …" (or "Set rate…" on any unpriced size). Enter the size, your own description and the rate, and it is saved to the price list, added to this material and linked to the row. On any other material, typing part of that description or size shows it under "Saved rates" — one click links it. The Confirm price box also has a Description field now.',
      conversationLog: 'MaterialSizeDropdown: rateForm inline form (Input/Button), showSetRateRow when typed size has no linked rate, Set rate… action on plain sizes, savedRateMatches (other materials, custom descriptions, matched by description or size). onAddPriceEntry(size, rate, description) across CenterPanel x3 + ConfirmPricePanel; sets row size, respects rateOverridden.',
      continuationPrompt: 'Continue wXp! v3.52. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_351',
      version: '3.51',
      timestamp: '2026-10-27T16:20:00+10:00',
      title: 'Shared sizes across materials + tidier build rate picker',
      description: 'Every size in the materials library can now be picked on any material. If that size already has a rate on another material, it is added to this material and linked to the same price automatically. If different materials have different rates for the same size, a small chooser shows each rate with its material, supplier and date so you choose — it never picks one for you. The Efficiency tab flags sizes with conflicting rates. The build rate picker now uses the same colour-coded rows as the main rate search, shows this build\'s supplier first, then Materials, Quotes and Estimated, with Show more and See all.',
      conversationLog: 'MaterialSizeDropdown: cross-material pool includes other materials\' price-entry sizes (deduped by normalizeSize); sharedRatesFor/tryShared → linkEntry (onLinkEntry attaches entry) + onSaveSize, rateChoice chooser on conflicts. BuildRateCell reuses exported EntryRow/GroupHeader/ShowMore from RateSearchDropdown, groups supplier/mat/quote/est, See all. Insight kind size-rate-conflict.',
      continuationPrompt: 'Continue wXp! v3.51. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_350',
      version: '3.50',
      timestamp: '2026-10-27T11:10:00+10:00',
      title: 'Discounted / special price quotes',
      description: 'When adding a supplier quote you can tick "Discounted / special price". Every price from that quote gets a small "Discounted" badge in the Price Database, the BOQ rate search and the build rate picker. A new "Hide discounted" filter in the Price Database hides them. Existing prices are unchanged.',
      conversationLog: 'PriceEntry.isDiscounted (types.ts). AddQuoteView tick-box sets isDiscounted on new and price-updated entries from that import (same-price matches untouched). PriceDatabase: DiscountBadge on PriceRow, "Hide discounted" toggle filter. RateSearchDropdown EntryRow and BuildRateCell results show the badge.',
      continuationPrompt: 'Continue wXp! v3.50. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_349',
      version: '3.49',
      timestamp: '2026-10-27T01:40:00+10:00',
      title: 'Full search in Confirm price, materials in build rates',
      description: 'After typing a size by hand, the Confirm price box now has a search (pre-filled with the material name) grouped into Exact size, this material\'s quotes, Other quotes, Manual prices, My Links and Estimated — no more unrelated items. Linking a different-size quote asks whether to keep your size or use the quote size, links the full quote and attaches it to the material. Build-column rate pickers also list new materials and tag estimates, and match initials ("ws" → Window Sill).',
      conversationLog: 'New ConfirmPricePanel.tsx (uses exported buildBroadMatches from RateSearchDropdown + useConfirmedLinks). MaterialSizeDropdown gets onLinkEntry/description props; CenterPanel passes onLinkEntry (savePriceEntry attach + single onUpdate of size/rate/rateSource). BuildRateCell lists materials without entries, Estimated badge, initials matching; LinkedToCard kind "material" + label.',
      continuationPrompt: 'Continue wXp! v3.49. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_348',
      version: '3.48',
      timestamp: '2026-10-24T22:40:00+10:00',
      title: 'Lighter backups, traceable estimates, smart scaling',
      description: 'JSON export is now saved compact (about half the size, nothing removed; old files still restore) and the export shows a size breakdown by section (also in the Activity Log). Rates that come from an auto-estimate have a thin dotted underline in the BOQ and build columns — hover to see how it was worked out, with Open estimate. Search "estimated" in Ctrl+K or check the Efficiency tab to find them. Tapping a linked rate now shows a "Linked to" card at the top (supplier, description, size, unit, price, quote date, link type) with Go to quote; the change options stay underneath. Auto-estimate can now scale by length, area, cross-section, volume, weight or same-per-piece, reads sizes like 100x50mm, 2.4m x 1.2m, 20L, 25kg, lets you edit the source/target numbers, or use base rate × your own factor.',
      conversationLog: 'App.tsx handleExport compact JSON + breakdown notify; analyzeBackupSize adds "Other settings". RateTrace.tsx (EstimatedRate, LinkedToCard, goToPriceEntry → focusRecord kind "price" resolved in PricingDatabaseTab; wxp:go-price-entry opens mobile prices). autoEstimate.ts parseSize/detectScaleMode/measureFor/smartScaleOption, AutoCalcInfo method "smart-scale" + scaleMode/scaleFactor; ScaleModePanel.tsx. Insight kind estimated-rate.',
      continuationPrompt: 'Continue wXp! v3.48. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_347',
      version: '3.47',
      timestamp: '2026-10-24T07:10:00+10:00',
      title: 'Estimated (auto-calculated) materials',
      description: 'New "Estimated" tab in the Price Database. Tap the wand on any price to work out a missing size or supplier (e.g. 610mm louvre glass for a supplier from the 760mm carton). Choose single piece or full carton, an optional safety margin, confirm the warning, then pick between "scaled by size" and "another supplier\'s price × supplier ratio" (or type your own). Estimates show an AUTO badge everywhere and can be used straight away. When a real quote matches, the estimate flashes with the quoted size/price and Accept / Dismiss. Estimates older than 90 days show as stale with Recalculate.',
      conversationLog: 'PriceEntry.autoCalc (AutoCalcInfo) + isEstimate=true so existing EST badges show everywhere. lib/autoEstimate.ts (sizeScaleOption, supplierRatioOption, findQuoteMatch, isStale, OPEN_ESTIMATE_EVENT). AutoEstimateDialog.tsx (form → warn → pick). EstimatedView.tsx tab in PricingDatabaseTab with flash badge. Imports skip autoCalc entries in existingByKey; deduplicatePriceDatabase never merges autoCalc entries.',
      continuationPrompt: 'Continue wXp! v3.47. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_346',
      version: '3.46',
      timestamp: '2026-10-24T06:30:00+10:00',
      title: 'Continuous change history',
      description: 'Change history now travels with the project — it is saved inside JSON exports, Google Drive backups and saved projects, so opening the project on another device or account shows one continuous timeline. Restoring a backup of the same project merges both histories. Each step says exactly what changed (e.g. "Changed qty on 1.2 Formply: 60 → 65"), who made it, and when; tab switches and automatic recalculations no longer clutter the list, and quick repeated edits to the same cell merge into one step. The newest steps keep a restore point you can tap to go back. Search history now merges on restore instead of being replaced.',
      conversationLog: 'New lib/changeLog.ts (appendChange with 45s merge, mergeChangeLogs union-by-id, snapshotOf excludes priceDatabase/drawings/sketches/versionHistory, 12 snapshots, 400 entries). AppState.changeLog + ChangeLogEntry in types.ts. historyLabel.describeChange rewritten: content-based item diff (ignores recalculated qty/rate/total), returns null for no-op/tab changes. App.update appends to changeLog with useAuth name; undo/redo keep changeLog; restoreChange(entryId); withMergedLog on 3 restore paths (same project name). UndoHistoryPanel now renders the persistent log grouped by day. importSearchHistory merges.',
      continuationPrompt: 'Continue wXp! v3.46. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_345',
      version: '3.45',
      timestamp: '2026-10-21T04:15:00+10:00',
      title: 'wXp branding everywhere',
      description: 'The last the old name leftovers are gone. Drawing Package title blocks, cover pages, posters, invoices, purchase orders, reports and PDFs now fall back to "wXp" when no company name is set, and saved projects that still had the old default name are updated automatically. Any company name you typed yourself is left alone.',
      conversationLog: 'Replaced wauXpress fallbacks with wXp in components + api PDFs (DrawingSheet, PrintView, ReportsView, PurchaseOrderView, InvoiceEditor, CoverSheet, DrawingPackageSettings placeholder, generateTaxInvoicePdf, generateDrawingPdf). store.ts defaults updated; migrate() rewrites exact the old name companyName on invoice/coverPage/poster/titleBlock.',
      continuationPrompt: 'Continue wXp! v3.45. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_344',
      version: '3.44',
      timestamp: '2026-10-21T04:00:00+10:00',
      title: 'Item wizard finishes the job',
      description: 'The step-by-step item wizard (wand button) can now open by itself when you add a new row on laptop/desktop — tick "Open on new rows" in the wizard to turn it on. When a picked rate needs confirming, the Keep / Change card now shows right inside the wizard\'s Confirm step instead of a separate popup. The build pricing window\'s Items and Compare tabs use the compact laptop layout too.',
      conversationLog: 'ItemStepWizard: controlled open (row state wizardOpen), autoOpen/onAutoOpened, linkPanel shown on step 4 (jumps there when pending), getWizardAutoOpen() localStorage wxp_wizard_autoopen. CenterPanel addItem sets autoWizardId when !isMobile && pref on. LinkConfirmDialog split into LinkConfirmCard (inline prop); useLinkConfirm returns inline + hasPending; row renders popover dialog only when wizard closed. BuildItemsTab/BuildCompareTab: useViewport laptop → dense (no Base rate column, rate in tooltip, source dots, truncated desc, smaller stats).',
      continuationPrompt: 'Continue wXp! v3.44. Read OVERVIEW.md first and ask what to build next.',
    },
    {
      id: 'vh_343',
      version: '3.43',
      timestamp: '2026-10-21T03:30:00+10:00',
      title: 'Laptop view + friendlier estimating',
      description: 'Laptop screens (1024–1535px) get their own layout: Overview and Prices panels start folded (your open/closed choice is remembered per screen size), a denser estimate table with short headers, money that never wraps and descriptions that show in full on hover, and compact build columns (Qty + Total, rate and supplier in a hover card). A new wand button on each description opens a step-by-step popover: 1 Description · 2 Size · 3 Rate · 4 Confirm, with Back and Skip. An empty rate search lists entries that match the item first, then the rest. The Materials group headers are now solid. Calmer colours and clearer row striping. Build cells that follow the base are all grey (legend in the column header); only rows that differ are coloured.',
      conversationLog: 'src/lib/useViewport.ts (mobile<1024≤laptop<1536≤desktop, readPanelPref/writePanelPref keys wxp_panel_{left|prices}_{vp}). App DesktopLayout uses isLaptop = forceCollapseLeft || viewport==="laptop". CenterPanel `dense` (viewport laptop) → .boq-dense CSS, colSpan 2 for builds, BuildRateCell compactTotal prop (HoverCard). ItemStepWizard.tsx wraps the row\'s own PriceSuggest / MaterialSizeDropdown / RateSearchDropdown + summary (linkFlow unchanged). RateSearchDropdown empty search appends ranked remaining entries. PricingDatabaseTab group header z-[15], solid bg-card. index.css tokens softened.',
      continuationPrompt: 'Continue v3.43: (1) optionally auto-open ItemStepWizard when a new blank row is added via ADD_ITEM_EVENT on laptop/desktop; (2) move LinkConfirmDialog content inline into wizard step 4 instead of its own card; (3) apply the dense/compact build mode to BuildItemsTab and BuildCompareTab.',
    },
    {
      id: 'vh_342',
      version: '3.42',
      timestamp: '2026-10-21T01:45:00+10:00',
      title: 'Manually changed quantities now stand out',
      description: 'Quantities you typed over the calculated value show bold amber with a small dot (hover shows the calculated qty). In build columns, any qty you entered by hand or that differs from base is flagged the same way, on desktop and mobile.',
      conversationLog: 'engine.recalculate sets EstimateItem.autoQty; base manual = overrides.qty set && autoQty>0 && qty≠autoQty. BuildVersion.itemQtyManual set in updateVersionQty. QtyFormulaCell `manual` prop (text-warning bold + dot).',
      continuationPrompt: '',
    },
    {
      id: 'vh_341',
      version: '3.41',
      timestamp: '2026-10-21T00:30:00+10:00',
      title: 'Quick Calculator, new groups from the material editor, recent searches',
      description: 'Numpad 0 opens a draggable Quick Calculator with memory and history (remembers its position; backed up). The material editor Group list has "+ New group…". Global Search keeps your recent searches: the last one is pre-filled and highlighted (Numpad + then Enter), recents can be picked, edited, removed one by one or cleared, and they are included in JSON/Drive backups.',
      conversationLog: 'QuickCalculator.tsx + src/lib/calcStore.ts (export key calculator). PricingDatabaseTab updateMat adds unknown groups to customMaterialGroups. src/lib/searchHistory.ts (wxp_search_history, export key searchHistory, importSearchHistory on every restore path); QuickSearch prefill + Recent searches group (values prefixed recent:).',
      continuationPrompt: '',
    },
    {
      id: 'vh_100',
      version: '1.0',
      timestamp: '2026-09-10T00:00:00Z',
      title: 'Initial Build',
      description: 'Full BOQ estimating app with formulas, timber schedule, tax & rent invoices with PDF, cover page, poster, drawing register (Google Drive), notepad, project save/load, Drive backup/restore, and print-ready output.',
      conversationLog: 'User requested a full construction estimating app for PNG builders. Built iteratively across multiple sessions — BOQ engine, price database, supplier quote import, timber schedule, invoices (tax + rent), cover page, poster, drawing register, notepad, Google Drive backup/restore, print-ready output.',
      continuationPrompt: '',
    },
    {
      id: 'vh_110',
      version: '1.1',
      timestamp: '2026-09-14T00:00:00Z',
      title: 'Phase 1 — Materials Panel Redesign',
      description: 'Bulk select materials across groups, floating action bar (move/merge/delete/unit/rates), 37 auto-sort rules, and Sync All to update BOQ rates in one click.',
      conversationLog: 'User wanted to move materials out of "Other" category efficiently. Designed a multi-select + bulk action system. Added category mapping rules so materials auto-sort on import. Sync All combines re-categorisation with rate updates.',
      continuationPrompt: '',
    },
    {
      id: 'vh_120',
      version: '1.2',
      timestamp: '2026-09-14T12:00:00Z',
      title: 'Notepad Bug Fix',
      description: 'Fixed: when editing a note, selecting all text and cutting (Ctrl+X) no longer silently reverts — the note is deleted instead. Empty note after edit = deleted note.',
      conversationLog: 'User reported that Ctrl+X in notepad clears text but it comes back. Root cause: commitEdit() rejected empty edits silently. Fix: if trimmed is empty, call onDelete().',
      continuationPrompt: '',
    },
    {
      id: 'vh_130',
      version: '1.3',
      timestamp: '2026-09-15T00:00:00Z',
      title: 'Phase 2 — Smart BOQ Quick-Add + Rate Linking',
      description: 'Auto-finds cheapest price for materials, protects manual rate edits from being overwritten, shows rate change warnings on BOQ rows, and auto-fills from material suggestions.',
      conversationLog: 'User wanted faster BOQ entry — type description, auto-suggest material + best price. Also wanted manual rates protected from Sync All overwriting them. Built override protection + rate change indicators.',
      continuationPrompt: '',
    },
    {
      id: 'vh_140',
      version: '1.4',
      timestamp: '2026-09-16T00:00:00Z',
      title: 'Phase 3 — Supplier Comparison View',
      description: 'Side-by-side supplier price comparison, one-click "Apply All Cheapest", per-item override, respects locked items and manual rates.',
      conversationLog: 'User wanted to compare supplier quotes side-by-side and pick the cheapest per item or overall. Built the Compare tab with one-click "Apply All Cheapest" and per-cell selection.',
      continuationPrompt: '',
    },
    {
      id: 'vh_150',
      version: '1.5',
      timestamp: '2026-09-17T00:00:00+10:00',
      title: 'Version History System',
      description: 'Version History panel in header — shows all updates with copy-paste continuation prompts for seamless account transfers. Travels with all exports.',
      conversationLog: 'User needs continuity across accounts — when credits run out and the app moves to a new account, the new session needs full context. Built a version history that stores conversation summaries + continuation prompts. The next person copies the latest prompt into chat and picks up exactly where the previous session left off.',
      continuationPrompt: '',
    },
    {
      id: 'vh_160',
      version: '1.6',
      timestamp: '2026-09-18T18:00:00+10:00',
      title: 'Accessibility + Version History Finalization',
      description: 'Accessibility audit (contrast, semantics, roles). Version History finalised — confirmed it travels with localStorage, JSON export, Drive backup, and workspace export.',
      conversationLog: 'User requested accessibility improvements (contrast, semantics, role audit). Then asked to confirm version history is properly transported across all export paths. Verified exportAllData() includes versionHistory via AppState spread, migrateState() seeds it for old data, and addVersionEntry() exists for runtime use. Added v1.6 entry to hardcoded seed so the log is current before next account transfer.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 1.6.

WHAT'S BUILT (do NOT rebuild):
- Core BOQ estimating with formula engine, lock/unlock, manual overrides
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF
- Cover page, marketing poster, photo ID
- Drawing register with Google Drive storage + preview + PDF download
- Notepad with voice input
- Google Drive backup/restore + JSON export/import
- Phase 1: Materials panel redesign — unified select mode, floating action bar (move/merge/delete/unit/rates), category mapping rules (37 defaults), Sync All, smart inferMaterialGroup
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden flag, crossReferenceItems skip overridden, rate change indicators, auto-fill from material suggestion
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Version History system — stored in AppState, travels with backups/exports, migrateState seeds for old data
- v1.6: Accessibility audit (role, contrast, semantics) + version history finalization

WHAT'S NEXT TO BUILD (in priority order):
1. **Notepad improvements** — expandable/collapsible notes with "see more" for long text
2. **Phase 4: BOQ Flexibility + Templates** — add/remove/reorder categories, drag items between categories, duplicate items, save/load BOQ templates (residential, commercial, renovation)
3. **Phase 5: Dashboard + PO Generation** — charts + table for cost breakdown by category, cross-project comparison, purchase order generation per supplier
4. **Phase 6: Auto-Save + Version History improvements** — background auto-save, restorable version archive (Google Docs-style), price change alerts dashboard

IMPORTANT:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app for full context
- After each build, add a new entry to getDefaultVersionHistory() in store.ts so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_170',
      version: '1.7',
      timestamp: '2026-09-18T18:25:00+10:00',
      title: 'Phase 6 — Auto-Save + Snapshots + Notepad Improvements',
      description: 'Auto-save every 30 seconds with Saved/Unsaved indicator. Named snapshots (restore points, max 10). Long notes now collapse with See more/less.',
      conversationLog: 'User prioritised Phase 6 (Auto-Save + Version History improvements) as the foundation for safe development and cross-account continuity. Also included Notepad improvements (expandable/collapsible notes). Auto-save writes to localStorage every 30 seconds silently; the header shows a small "Saved"/"Unsaved changes" chip. Snapshots are explicit named save points — user presses a camera icon to create one, max 10 kept (oldest auto-deleted). Restore Snapshot dialog shows all snapshots with timestamp + project name and a restore/delete button.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 1.7.

WHAT'S BUILT (do NOT rebuild):
- Core BOQ estimating with formula engine, lock/unlock, manual overrides
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF
- Cover page, marketing poster, photo ID
- Drawing register with Google Drive storage + preview + PDF download
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import
- Phase 1: Materials panel redesign — unified select mode, floating action bar, category mapping rules (37 defaults), Sync All, smart inferMaterialGroup
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden flag, crossReferenceItems skip overridden, rate change indicators, auto-fill from material suggestion
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Version History system — stored in AppState, travels with backups/exports
- v1.6: Accessibility audit (role, contrast, semantics) + version history finalization
- v1.7: Auto-save (30s background save + saved/unsaved indicator), Save/Restore Snapshots (capped at 10, localStorage), Notepad expandable notes

WHAT'S NEXT TO BUILD (in priority order):
1. **Phase 4: BOQ Flexibility + Templates** — add/remove/reorder categories, drag items between categories, duplicate items, save/load BOQ templates (residential, commercial, renovation)
2. **Phase 5: Dashboard + PO Generation** — charts + table for cost breakdown by category, cross-project comparison, purchase order generation per supplier
3. **Phase 6 continued: Price change alerts dashboard** — visual alerts when supplier prices change

IMPORTANT:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app for full context
- After each build, add a new entry to getDefaultVersionHistory() in store.ts so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_180',
      version: '1.8',
      timestamp: '2026-09-18T18:35:00+10:00',
      title: 'Phase 4 — BOQ Flexibility + Templates',
      description: 'Duplicate categories and items, move items between categories. Save/load BOQ templates — 3 built-in presets (Residential, Commercial, Renovation) plus user-saved (max 20).',
      conversationLog: 'User asked to build Phase 4 (BOQ Flexibility + Templates). CenterPanel.tsx already had rename/delete/move/add category from earlier builds. Added: duplicate category, duplicate item, move item to category, and a full Templates system with built-in presets and user-saved templates. Commercial template adds Fire Protection, HVAC, Lift/Elevator, Facade, Landscaping. Renovation template is a focused subset: Demolition, Structural Repairs, Flooring, Painting, Electrical, Plumbing.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 1.8.

WHAT'S BUILT (do NOT rebuild):
- Core BOQ estimating with formula engine, lock/unlock, manual overrides
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF
- Cover page, marketing poster, photo ID
- Drawing register with Google Drive storage + preview + PDF download
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import
- Phase 1: Materials panel redesign — unified select mode, floating action bar, category mapping rules, Sync All, smart inferMaterialGroup
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden flag, crossReferenceItems, rate change indicators, auto-fill
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Version History system — stored in AppState, travels with backups/exports
- v1.6: Accessibility audit + version history finalization
- v1.7: Auto-save (30s), snapshots (save/restore, capped at 10), notepad expandable notes
- v1.8: Phase 4 — BOQ Flexibility + Templates: duplicate category, duplicate item, move item to category, save/load BOQ templates (3 built-in: Residential/Commercial/Renovation + user-saved, capped at 20)

WHAT'S NEXT TO BUILD (in priority order):
1. **Phase 5: Dashboard + PO Generation** — charts + table for cost breakdown by category, cross-project comparison, purchase order generation per supplier
2. **Phase 6 continued: Price change alerts dashboard** — visual alerts when supplier prices change
3. **Phase 7: Multi-project workspace** — switch between multiple active projects without save/load

IMPORTANT:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app for full context
- After each build, add a new entry to getDefaultVersionHistory() in store.ts so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_190',
      version: '1.9',
      timestamp: '2026-09-18T19:54:00+10:00',
      title: 'Phase 5 — Dashboard + Purchase Order Generation',
      description: 'Dashboard with pie/bar charts for cost breakdown by category and summary table. Purchase order generator — select supplier, auto-fills BOQ items, generates A4 PDF.',
      conversationLog: 'User requested Phase 5 (Dashboard + PO Generation) as the next priority build. Built a two-tab Dashboard view: "Cost Overview" with recharts pie + bar charts and a summary table, and "Purchase Orders" with supplier selection, auto-populated line items from BOQ rate sources, and PDF generation. The PO PDF uses the navy/gold design language matching existing invoices. Dashboard is accessible from both desktop (tab in category bar) and mobile (sub-tab under Estimate group). All data sourced from localStorage AppState — no database tables needed.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 1.9.

WHAT'S BUILT (do NOT rebuild):
- Core BOQ estimating with formula engine, lock/unlock, manual overrides
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF
- Cover page, marketing poster, photo ID
- Drawing register with Google Drive storage + preview + PDF download
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import
- Phase 1: Materials panel redesign — unified select mode, floating action bar, category mapping rules, Sync All, smart inferMaterialGroup
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden flag, crossReferenceItems, rate change indicators, auto-fill
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Version History system — stored in AppState, travels with backups/exports
- v1.6: Accessibility audit + version history finalization
- v1.7: Auto-save (30s), snapshots (save/restore, capped at 10), notepad expandable notes
- v1.8: Phase 4 — BOQ Flexibility + Templates: duplicate category, duplicate item, move item to category, save/load BOQ templates (3 built-in: Residential/Commercial/Renovation + user-saved, capped at 20)
- v1.9: Phase 5 — Dashboard + PO Generation: pie chart + bar chart cost breakdown, category summary table, purchase order generator per supplier with PDF download

WHAT'S NEXT TO BUILD (in priority order):
1. **Phase 6 continued: Price change alerts dashboard** — visual alerts when supplier prices change
2. **Phase 7: Multi-project workspace** — switch between multiple active projects without save/load
3. **Phase 8: Enhanced reporting** — export summary reports, cross-project cost comparison

IMPORTANT:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app for full context
- After each build, add a new entry to getDefaultVersionHistory() in store.ts so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_200',
      version: '2.0',
      timestamp: '2026-09-18T20:09:00+10:00',
      title: 'Phases 6, 7, 8 — Price Alerts, Multi-Project, Reports',
      description: 'Price change alerts dashboard (rate history tracking). Project switcher in header for instant multi-project switching. Reports tab with summary PDF export and cross-project comparison.',
      conversationLog: 'User requested all three remaining phases built in one session. Phase 6 adds a PriceAlerts component scanning priceHistory on PriceEntry for rate changes, showing direction, percentage, and BOQ impact. Phase 7 adds ProjectSwitcher as a Popover in the Header with search, instant load, save, and new project. The savedProjects state refreshes on save/load. Phase 8 adds ReportsView with a full HTML→PDF summary report including category breakdown table, key area metrics, cost/m², and cross-project comparison when multiple projects exist. All three tabs added to the existing Dashboard view alongside Cost Overview and Purchase Orders.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.0.

THE APP: wXp is a full construction estimating and quantity surveying tool. All data lives in localStorage (no database tables). Currency is Papua New Guinean Kina (K). Google Drive is the backup/transfer mechanism between team members.

CORE ARCHITECTURE (do NOT rebuild any of this):
- Multi-category BOQ estimating with formula-driven quantities, manual overrides, lock/unlock workflow
- Price Database with supplier quote tracking, material grouping (inferMaterialGroup + user-defined category mapping rules), and automatic rate linking (getBestPrice, crossReferenceItems)
- Rate override protection: rateOverridden flag on EstimateItem prevents Sync All from overwriting manual edits
- Rate change indicators (⚠️) on BOQ rows when linked material price has drifted
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF download
- Cover page, marketing poster, photo ID, drawing register (Google Drive storage + preview + PDF)
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import (all state travels, including versionHistory)
- Version History system — stored in AppState, seeded by getDefaultVersionHistory(), travels with backups/exports

PHASES ALREADY DELIVERED (v1.0–v2.0):
- Phase 1: Materials panel redesign — unified select mode, floating action bar (move/merge/delete/unit/rates), 37 default category mapping rules, Sync All
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden, crossReferenceItems skip overridden, rate change indicators, auto-fill from material suggestion
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override, respects locks + manual overrides
- Phase 4: BOQ Flexibility + Templates — duplicate category/item, move item to category, save/load BOQ templates (3 built-in: Residential/Commercial/Renovation + user-saved, capped at 20)
- Phase 5: Dashboard + PO Generation — pie chart + bar chart cost breakdown, category summary table, purchase order generator per supplier with PDF download
- Phase 6: Price Change Alerts — dashboard tab showing items with changed rates (from priceHistory), direction/percentage/affected BOQ items/cost impact
- Phase 7: Multi-Project Workspace — project switcher in header with search, instant switch, save/new inline
- Phase 8: Enhanced Reporting — project summary + cross-project comparison with one-click PDF export
- v1.6: Accessibility audit + version history finalization
- v1.7: Auto-save (30s), snapshots (save/restore, capped at 10)

PRICE DATABASE & BOQ ESTIMATING — KEY DETAILS FOR FUTURE WORK:
The Price Database (priceDatabase: PriceEntry[]) is central to v2+ development. Each PriceEntry has:
  - id, materialId, supplier, rate, unit, dateQuoted, notes
  - priceHistory: { rate, dateQuoted }[] — tracks previous prices for alerts
  - Material links: materialId → Material.id in state.materials[]
  - Material has: id, name, group, unit, weight, descriptionAliases, sizeAliases, priceEntryIds, defaultSize, defaultRate

BOQ items (EstimateItem in each Category) link to prices via:
  - rateSource: PriceEntry.id | null — which supplier quote the rate came from
  - overrides.rateSource — override-level rate source
  - rateOverridden: boolean — protects manual rate edits from Sync All

Key functions in types.ts / engine.ts:
  - getBestPrice(materialId, priceDatabase) — finds cheapest PriceEntry
  - crossReferenceItems(categories, priceDatabase) — updates all non-overridden rates from linked prices
  - getCategorySubtotal, getMaterialsTotal, getGrandTotal — cost aggregation
  - computeDDT — derived dimension totals (wall area, floor area, etc.)
  - recalculate(state) — master recalc, called after every state change

BUILD STATUS:
✅ ALL REQUESTED FEATURES COMPLETE — v2.0 is fully built with all user-requested phases (1–8) delivered. No outstanding work. Ready for new improvements — discuss what you'd like next and a new version entry will be added when building begins.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app (getDefaultVersionHistory in store.ts) for full context
- After each build, add a new entry to getDefaultVersionHistory() so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions
- Price Database and BOQ rate linking are the foundation — any new features should integrate with them, not duplicate them

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_210',
      version: '2.1',
      timestamp: '2026-09-19T01:30:00+10:00',
      title: 'Phase 9 — Mobile UX Polish + Workspace Transfer Safety',
      description: 'One-button Export Workspace (Save + Drive + JSON). Safety warnings before all restore operations. Offline indicator. Mobile touch target and spacing improvements.',
      conversationLog: 'User wanted a safe workspace transfer workflow — one button that saves, backs up to Drive, and exports JSON in sequence. Also wanted safety warnings on every restore action to prevent accidental data loss. Phase 9 mobile polish: touch targets, tab navigation, BOQ table improvements, offline indicator. Sign Out removed from header (user signs in once).',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.1.

THE APP: wXp is a full construction estimating and quantity surveying tool. All data lives in localStorage (no database tables). Currency is Papua New Guinean Kina (K). Google Drive is the backup/transfer mechanism between team members.

CORE ARCHITECTURE (do NOT rebuild any of this):
- Multi-category BOQ estimating with formula-driven quantities, manual overrides, lock/unlock workflow
- Price Database with supplier quote tracking, material grouping (inferMaterialGroup + user-defined category mapping rules), and automatic rate linking (getBestPrice, crossReferenceItems)
- Rate override protection: rateOverridden flag on EstimateItem prevents Sync All from overwriting manual edits
- Rate change indicators on BOQ rows when linked material price has drifted
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF download
- Cover page, marketing poster, photo ID, drawing register (Google Drive storage + preview + PDF)
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import (all state travels, including versionHistory)
- Version History system — stored in AppState, seeded by getDefaultVersionHistory(), travels with backups/exports
- "Export Workspace" one-button (Save + Drive backup + JSON export) with progress toast
- Restore safety warnings on all restore operations (Drive, JSON import, archive, snapshot)
- Offline indicator banner

PHASES ALREADY DELIVERED (v1.0–v2.1):
- Phase 1: Materials panel redesign — unified select mode, floating action bar, 37 default category mapping rules, Sync All
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden, crossReferenceItems, rate change indicators, auto-fill
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Phase 4: BOQ Flexibility + Templates — duplicate category/item, move item to category, save/load BOQ templates (3 built-in + user-saved, capped at 20)
- Phase 5: Dashboard + PO Generation — pie chart + bar chart cost breakdown, category summary table, purchase order generator per supplier with PDF
- Phase 6: Price Change Alerts — dashboard tab showing items with changed rates, direction/percentage/affected BOQ items/cost impact
- Phase 7: Multi-Project Workspace — project switcher in header with search, instant switch, save/new inline
- Phase 8: Enhanced Reporting — project summary + cross-project comparison with one-click PDF export
- Phase 9: Mobile UX Polish + Workspace Transfer Safety — touch targets, tab navigation, BOQ table mobile improvements, offline indicator, Export Workspace button, restore safety warnings
- v1.6: Accessibility audit + version history finalization
- v1.7: Auto-save (30s), snapshots (save/restore, capped at 10)

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app (getDefaultVersionHistory in store.ts) for full context
- After each build, add a new entry to getDefaultVersionHistory() so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions
- Price Database and BOQ rate linking are the foundation — any new features should integrate with them, not duplicate them

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_220',
      version: '2.2',
      timestamp: '2026-09-19T02:25:00+10:00',
      title: 'Phase 10 — Responsive UI Cleanup + Version History Times',
      description: 'Header decluttered — utility tools moved to More dropdown. File/Drive labels visible on laptops. Left panel auto-collapses on narrower screens. Version history now shows timestamps.',
      conversationLog: 'User couldn\'t see the Export Workspace button on laptop — led to full responsive audit across phone, laptop (~1024–1400px), and desktop monitor (1400px+). Made Export Workspace label visible at md breakpoint with ring styling. Collapsed 4 utility icon buttons (Notepad, Version History, Snapshots, Help) into a "More" dropdown to free header space. Auto-collapsed left overview panel on narrow desktops (<1280px). Reduced panel default widths. Added laptop density CSS layer. Then added time display to version history entries.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.2.

THE APP: wXp is a full construction estimating and quantity surveying tool. All data lives in localStorage (no database tables). Currency is Papua New Guinean Kina (K). Google Drive is the backup/transfer mechanism between team members.

CORE ARCHITECTURE (do NOT rebuild any of this):
- Multi-category BOQ estimating with formula-driven quantities, manual overrides, lock/unlock workflow
- Price Database with supplier quote tracking, material grouping (inferMaterialGroup + user-defined category mapping rules), and automatic rate linking (getBestPrice, crossReferenceItems)
- Rate override protection: rateOverridden flag on EstimateItem prevents Sync All from overwriting manual edits
- Rate change indicators on BOQ rows when linked material price has drifted
- Timber schedule with cut-piece optimisation
- Tax invoice + rental invoice with GST, digital signature, PDF download
- Cover page, marketing poster, photo ID, drawing register (Google Drive storage + preview + PDF)
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import (all state travels, including versionHistory)
- Version History system — stored in AppState, seeded by getDefaultVersionHistory(), travels with backups/exports
- "Export Workspace" one-button (Save + Drive backup + JSON export) with progress toast
- Restore safety warnings on all restore operations (Drive, JSON import, archive, snapshot)
- Offline indicator banner
- Header: utility tools (Notepad, Version History, Snapshots, Help) in "More" dropdown; Activity Log bell always visible
- Responsive layout: auto-collapse left panel on laptops (<1280px), laptop density CSS layer (768–1400px)

PHASES ALREADY DELIVERED (v1.0–v2.2):
- Phase 1: Materials panel redesign — unified select mode, floating action bar, 37 default category mapping rules, Sync All
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden, crossReferenceItems, rate change indicators, auto-fill
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Phase 4: BOQ Flexibility + Templates — duplicate category/item, move item to category, save/load BOQ templates (3 built-in + user-saved, capped at 20)
- Phase 5: Dashboard + PO Generation — pie chart + bar chart cost breakdown, category summary table, purchase order generator per supplier with PDF
- Phase 6: Price Change Alerts — dashboard tab showing items with changed rates, direction/percentage/affected BOQ items/cost impact
- Phase 7: Multi-Project Workspace — project switcher in header with search, instant switch, save/new inline
- Phase 8: Enhanced Reporting — project summary + cross-project comparison with one-click PDF export
- Phase 9: Mobile UX Polish + Workspace Transfer Safety — touch targets, tab navigation, BOQ table mobile improvements, offline indicator, Export Workspace button, restore safety warnings
- Phase 10: Responsive UI Cleanup + Version History Times — header "More" dropdown, File/Drive labels at md, laptop auto-collapse left panel, panel width reductions, laptop density CSS, version history shows time
- v1.6: Accessibility audit + version history finalization
- v1.7: Auto-save (30s), snapshots (save/restore, capped at 10)

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- Read the version history entries in the app (getDefaultVersionHistory in store.ts) for full context
- After each build, add a new entry to getDefaultVersionHistory() so the log stays current
- Do NOT break existing functionality — all builds are improvements/additions
- Price Database and BOQ rate linking are the foundation — any new features should integrate with them, not duplicate them

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_230',
      version: '2.3',
      timestamp: '2026-09-21T14:46:00+10:00',
      title: 'Phase 11 — Laptop View + Export Version Auto-Bump',
      description: 'New Laptop view mode — desktop layout with overview panel hidden and compact panel headers. Export Workspace now auto-detects version changes and bumps the version number (major/minor/patch) on each export.',
      conversationLog: 'User wanted a laptop layout option (middle ground between desktop and phone) plus automatic version tracking tied to the Export Workspace button instead of versioning on every change.',
      continuationPrompt: '',
    },
    {
      id: 'vh_240',
      version: '2.4',
      timestamp: '2026-09-24T23:56:00+10:00',
      title: 'Rental Invoice Standalone App + Workspace Migration',
      description: 'Rental Invoice separated into its own standalone app (Rental Invoice - DF) with full database-backed storage (Invoices, Invoice Items, Notes tables). Invoice history, save/update, delete, search, and auto-incrementing invoice numbers now persist in the Zite database instead of localStorage only. Project migrated to new Zite workspace. Version history gap identified and corrected — rule established that every code change session must include a version history update.',
      conversationLog: 'User noticed version history had not been updated since v2.3 (Phase 11, Sept 21). Exported workspace files confirmed both exports carried identical history ending at v2.3.1. Investigation revealed the Rental Invoice had been extracted into a separate app with database tables (Invoices, Invoice Items, Notes) for persistent storage — a significant architectural change that was never logged. Root cause: version history entries are hardcoded in getDefaultVersionHistory() and must be manually added each session. Established rule: AI must always add a new entry after every code change session, no exceptions.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.4.

THE APP: wXp is a full construction estimating and quantity surveying tool. All data lives in localStorage (no database tables). Currency is Papua New Guinean Kina (K). Google Drive is the backup/transfer mechanism between team members. A separate standalone app "Rental Invoice - DF" now handles rental invoices with database-backed storage.

CORE ARCHITECTURE (do NOT rebuild any of this):
- Multi-category BOQ estimating with formula-driven quantities, manual overrides, lock/unlock workflow
- Price Database with supplier quote tracking, material grouping (inferMaterialGroup + user-defined category mapping rules), and automatic rate linking (getBestPrice, crossReferenceItems)
- Rate override protection: rateOverridden flag on EstimateItem prevents Sync All from overwriting manual edits
- Rate change indicators on BOQ rows when linked material price has drifted
- Timber schedule with cut-piece optimisation
- Tax invoice with GST, digital signature, PDF download
- Cover page, marketing poster, photo ID, drawing register (Google Drive storage + preview + PDF)
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import (all state travels, including versionHistory)
- Version History system — stored in AppState, seeded by getDefaultVersionHistory(), travels with backups/exports
- "Export Workspace" one-button (Save + Drive backup + JSON export) with progress toast
- Restore safety warnings on all restore operations (Drive, JSON import, archive, snapshot)
- Offline indicator banner
- Header: utility tools (Notepad, Version History, Snapshots, Help) in "More" dropdown; Activity Log bell always visible
- Responsive layout: auto-collapse left panel on laptops (<1280px), laptop density CSS layer (768–1400px)

PHASES ALREADY DELIVERED (v1.0–v2.4):
- Phase 1: Materials panel redesign — unified select mode, floating action bar, 37 default category mapping rules, Sync All
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden, crossReferenceItems, rate change indicators, auto-fill
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Phase 4: BOQ Flexibility + Templates — duplicate category/item, move item to category, save/load BOQ templates (3 built-in + user-saved, capped at 20)
- Phase 5: Dashboard + PO Generation — pie chart + bar chart cost breakdown, category summary table, purchase order generator per supplier with PDF
- Phase 6: Price Change Alerts — dashboard tab showing items with changed rates, direction/percentage/affected BOQ items/cost impact
- Phase 7: Multi-Project Workspace — project switcher in header with search, instant switch, save/new inline
- Phase 8: Enhanced Reporting — project summary + cross-project comparison with one-click PDF export
- Phase 9: Mobile UX Polish + Workspace Transfer Safety — touch targets, tab navigation, BOQ table mobile improvements, offline indicator, Export Workspace button, restore safety warnings
- Phase 10: Responsive UI Cleanup + Version History Times — header "More" dropdown, File/Drive labels at md, laptop auto-collapse left panel, panel width reductions, laptop density CSS, version history shows time
- Phase 11: Laptop View + Export Version Auto-Bump
- v2.4: Rental Invoice separated to standalone app with database storage, workspace migration, version history gap fix

RULES:
- All data is localStorage-based, no Zite database tables (rental invoices are in the separate app now)
- Currency is PNG Kina (K)
- Read the version history entries in the app (getDefaultVersionHistory in store.ts) for full context
- After each build, add a new entry to getDefaultVersionHistory() so the log stays current — THIS IS MANDATORY
- Do NOT break existing functionality — all builds are improvements/additions
- Price Database and BOQ rate linking are the foundation — any new features should integrate with them, not duplicate them

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_250',
      version: '2.5',
      timestamp: '2026-09-25T00:30:00+10:00',
      title: 'WS61 — Theme Polish + WCAG 2.1 AA + Export Fix',
      description: 'Theme token alignment (hardcoded Tailwind colors → semantic tokens across Header and DashboardView). WCAG 2.1 AA accessibility pass — restructured interactive-inside-interactive nesting in PricingDatabaseTab material rows. Fixed workspace export ordering bug where version history entry was added to state AFTER the JSON was downloaded — entry now writes before export, and stateRef.current is updated synchronously inside update().',
      conversationLog: 'User requested designer pass, accessibility audit, and version history export fix on workspace 61 (WS61). Theme: replaced 12x text-blue-500 → text-primary in Header, 1x hardcoded warning badge → bg-warning/20 text-warning in DashboardView. WCAG: PricingDatabaseTab had span role=checkbox nested inside a button (interactive-in-interactive) with no tabIndex/onKeyDown — restructured to div role=button wrapper with adjacent button role=checkbox. Export fix: handleExportWorkspace was calling handleExport() before adding the version entry — reordered so entry is created first, update() writes stateRef synchronously, then handleExport reads from stateRef.current. Also changed all exportAllData(state) calls to exportAllData(stateRef.current) so exports always read the latest data.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.5 (built on WS61).

THE APP: wXp is a full construction estimating and quantity surveying tool. All data lives in localStorage (no database tables). Currency is Papua New Guinean Kina (K). Google Drive is the backup/transfer mechanism between team members. A separate standalone app "Rental Invoice - DF" handles rental invoices with database-backed storage.

CORE ARCHITECTURE (do NOT rebuild any of this):
- Multi-category BOQ estimating with formula-driven quantities, manual overrides, lock/unlock workflow
- Price Database with supplier quote tracking, material grouping (inferMaterialGroup + user-defined category mapping rules), and automatic rate linking (getBestPrice, crossReferenceItems)
- Rate override protection: rateOverridden flag on EstimateItem prevents Sync All from overwriting manual edits
- Rate change indicators on BOQ rows when linked material price has drifted
- Timber schedule with cut-piece optimisation
- Tax invoice with GST, digital signature, PDF download
- Cover page, marketing poster, photo ID, drawing register (Google Drive storage + preview + PDF)
- Notepad with voice input + expandable/collapsible long notes
- Google Drive backup/restore + JSON export/import (all state travels, including versionHistory)
- Version History system — stored in AppState, seeded by getDefaultVersionHistory(), travels with backups/exports
- "Export Workspace" one-button (Save + Drive backup + JSON export) with progress toast — version entry is written BEFORE export so it's included in the JSON
- Restore safety warnings on all restore operations (Drive, JSON import, archive, snapshot)
- Offline indicator banner
- Header: menu bar (File, Edit, View, Drive, Print, Help, Workspace) + project switcher + auto-save indicator
- Responsive layout: auto-collapse left panel on laptops (<1280px), laptop density CSS layer (768–1400px)

PHASES ALREADY DELIVERED (v1.0–v2.5):
- Phase 1: Materials panel redesign — unified select mode, floating action bar, 37 default category mapping rules, Sync All
- Phase 2: Smart BOQ Quick-Add + Rate Linking — getBestPrice, rateOverridden, crossReferenceItems, rate change indicators, auto-fill
- Phase 3: Supplier Comparison View — side-by-side pricing, apply all cheapest, per-cell override
- Phase 4: BOQ Flexibility + Templates — duplicate category/item, move item to category, save/load BOQ templates (3 built-in + user-saved, capped at 20)
- Phase 5: Dashboard + PO Generation — pie chart + bar chart cost breakdown, category summary table, purchase order generator per supplier with PDF
- Phase 6: Price Change Alerts — dashboard tab showing items with changed rates, direction/percentage/affected BOQ items/cost impact
- Phase 7: Multi-Project Workspace — project switcher in header with search, instant switch, save/new inline
- Phase 8: Enhanced Reporting — project summary + cross-project comparison with one-click PDF export
- Phase 9: Mobile UX Polish + Workspace Transfer Safety — touch targets, tab navigation, BOQ table mobile improvements, offline indicator, Export Workspace button, restore safety warnings
- Phase 10: Responsive UI Cleanup — header "More" dropdown, File/Drive labels at md, laptop auto-collapse left panel, laptop density CSS, version history shows time
- Phase 11: Laptop View + Export Version Auto-Bump
- v2.4: Rental Invoice separated to standalone app with database storage, workspace migration, version history gap fix
- v2.5 (WS61): Theme token polish (text-blue-500 → text-primary), WCAG 2.1 AA accessibility pass (interactive nesting fix in PricingDatabaseTab), export ordering fix (version entry now written before JSON download), stateRef sync in update()

WORKSPACE TRACKING:
- This build was done on Workspace 61 (WS61). Export entries are titled "WXP v... — WS61 Export" for traceability.
- Version history entries include the workspace number when work spans multiple accounts.

RULES:
- All data is localStorage-based, no Zite database tables (rental invoices are in the separate app now)
- Currency is PNG Kina (K)
- Read the version history entries in the app (getDefaultVersionHistory in store.ts) for full context
- After each build, add a new entry to getDefaultVersionHistory() so the log stays current — THIS IS MANDATORY
- Do NOT break existing functionality — all builds are improvements/additions
- Price Database and BOQ rate linking are the foundation — any new features should integrate with them, not duplicate them

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_260',
      version: '2.6',
      timestamp: '2026-09-28T01:55:00+10:00',
      title: 'Material Wizard — Step-by-Step Creation Workflow',
      description: 'New Material Wizard: step-by-step material creation workflow (Description → Size → Unit → Rate/Price → Save Under). Global shared size pool — sizes entered on any material appear as suggestions everywhere, no retyping. Sub-category support within material groups (e.g. Timbers > Studs, Timbers > Plates). Incomplete material tracking — materials saved mid-workflow are flagged with an "Incomplete" badge and can be resumed anytime. Wizard is the primary Create entry point in the Pricing Database tab. BOQ QuickLink "Create as new material" now marks materials as incomplete for later wizard completion. Data model: added subCategory, incomplete, and completedSteps fields to Material interface.',
      conversationLog: 'User requested a better workflow for creating materials in the estimating/price database. Specified: step-by-step flow (description → size → unit → rate link → save under group+sub-category), global shared size pool so the same size (e.g. 75×50mm) is reusable across studs/logins/plates without retyping, incomplete flagging for materials saved mid-workflow, and sub-categories within material groups. Built MaterialWizard.tsx as a Sheet-based wizard with 5 steps, integrated into PricingDatabaseTab as the primary create path, updated CenterPanel createAndLinkMaterial to mark new materials as incomplete, added SubCategorySection and GroupMaterialsList components for nested group display.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.6.

THE APP: wXp is a full construction estimating and quantity surveying tool. All data lives in localStorage (no database tables). Currency is Papua New Guinean Kina (K). Google Drive is the backup/transfer mechanism between team members.

LATEST FEATURE (v2.6): Material Wizard — step-by-step material creation with Description → Size → Unit → Rate/Price → Save Under workflow. Global shared size pool, sub-categories within material groups, incomplete material flagging. MaterialWizard.tsx is the new component. PricingDatabaseTab has GroupMaterialsList and SubCategorySection for nested display. Material interface now has subCategory, incomplete, completedSteps fields.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_270',
      version: '2.7',
      timestamp: '2026-09-28T21:40:00+10:00',
      title: 'Workflow Improvements — Description Library, Smart Rate Re-linking, Split Screen Preview',
      description: 'Three BOQ workflow improvements: (1) Description Library — auto-saves edited descriptions to a persistent library in localStorage, provides autocomplete suggestions when editing descriptions across all projects. Integrated into PriceSuggest and EditableCell. (2) Smart Rate Re-linking on Size Change — when a BOQ item\'s size is changed, auto-searches the price database for matching rates by cross-section, exact length, or interpolation. Shows rate source info. (3) Split Screen Preview — toggle button in the BOQ toolbar splits the screen with the editor on the left and a live print preview on the right.',
      conversationLog: 'User described their workflow: description → size → unit → quantities → rates. Descriptions need to be locked and reusable across projects. Size changes (e.g. 3m → 6m studs) should auto-suggest new rates from the price database. Split screen for BOQ editor + print preview side by side. Built descriptionLibrary.ts (localStorage CRUD), enhanced EditableCell with enableLibrary prop for autocomplete, enhanced PriceSuggest to auto-save descriptions and show library suggestions, enhanced MaterialSizeDropdown with cross-section matching + price interpolation for smart rate resolution, added split-screen toggle to CenterPanel toolbar that renders inline PrintView.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.7.

LATEST FEATURE (v2.7): Three workflow improvements:
1. Description Library — auto-saves edited BOQ descriptions to localStorage, provides autocomplete suggestions across projects. Integrated into PriceSuggest (auto-save on blur + suggestions in dropdown) and EditableCell (enableLibrary prop).
2. Smart Rate Re-linking — MaterialSizeDropdown now auto-searches by cross-section match + price interpolation when size changes.
3. Split Screen Preview — Columns toggle in CenterPanel toolbar renders BOQ editor + PrintView side by side.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_280',
      version: '2.8',
      timestamp: '2026-09-29T01:30:00+10:00',
      title: 'Bug Fixes — Split Preview Close + Global Size Pool',
      description: 'Two fixes: (1) Split screen preview now has a persistent close button (X) on the preview panel so it can always be closed, even on narrow laptop screens. Toolbar is also horizontally scrollable. (2) MaterialSizeDropdown now shows sizes from ALL materials when searching — "From other materials" section appears below the current material\'s sizes, implementing a true global shared size pool.',
      conversationLog: 'User reported two bugs: split preview Close Split button was getting pushed off-screen on laptops when toolbar overflows, and size suggestions only searched the current material rather than all registered sizes. Fix 1: added persistent X close button overlay on PrintView embedded mode + made toolbar overflow-x-auto with shrink-0/whitespace-nowrap on Close Split button. Fix 2: added allMaterials prop to MaterialSizeDropdown, collects sizeAliases from all materials, deduplicates against current material, shows matches in "From other materials" section when searching.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.8.

LATEST FEATURE (v2.8): Two bug fixes:
1. Split preview close — persistent X button on preview panel + scrollable toolbar so Close Split is always accessible on laptops.
2. Global size pool — MaterialSizeDropdown now searches ALL materials' sizeAliases when typing, showing cross-material matches in a "From other materials" section.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_290',
      version: '2.9',
      timestamp: '2026-09-29T01:59:00+10:00',
      title: 'Cross-Material Auto Rate Linking',
      description: 'Selecting a size from "From other materials" now automatically resolves and links the correct rate from that source material\'s price database. The "From other materials" section also now appears by default when the dropdown opens (no search required). Additionally, plain size selections that don\'t match the current material will search all materials\' prices as a fallback — so items like Studs, Bottom & Top Plates, and Noggings sharing the same size all get the correct rate automatically.',
      conversationLog: 'User reported that Studs, Bottom & Top Plates, and Noggings all showed the same material size (HWD 75x50mm X 3M) but had different/wrong rates. Root cause: handleSelectPlain only searched the current material\'s price entries. Fix: (1) extracted resolveRateFromEntries helper, (2) added resolveRateFromAllMaterials fallback, (3) created handleSelectCrossMaterial that resolves from the source material\'s entries first, (4) cross-material pool items now carry materialId and wire to the new handler, (5) "From other materials" section shows without searching.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 2.9.

LATEST FEATURE (v2.9): Cross-material auto rate linking:
1. Selecting a size from "From other materials" resolves the correct rate from the source material's price entries automatically.
2. "From other materials" section appears by default (no search needed).
3. Plain size selections also fall back to searching all materials' prices when the current material has no match.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_300',
      version: '3.0',
      timestamp: '2026-09-29T02:46:00+10:00',
      title: '3D Draft Tab + Export Workspace Fix',
      description: 'New "3D Draft" tab alongside Cover Page and Drawing Register for importing SketchUp screenshots. Upload images to Google Drive (wXp Files/3D Drafts subfolder), drag-to-reorder pages, per-page notes, A4 landscape print preview with wXp logo + project name + date + page numbers, and multi-page PDF download. Export Workspace now merges any new hardcoded version history entries before generating the JSON export, ensuring the version log is always current.',
      conversationLog: 'User requested a 3D Draft section for SketchUp screenshots alongside the existing drawing register. Specified: A4 landscape layout, wXp logo top-left, project name + date + page number header, optional notes below image as caption, drag-to-reorder pages, Drive backup under wXp Files/3D Drafts subfolder, multi-page PDF export. Also reported Export Workspace not properly checking/updating version history — fixed by merging getDefaultVersionHistory() entries into state before the export entry is created. Data model: added DraftSketch interface and draftSketches[] to AppState. New endpoints: upload3dDraft.ts (Drive upload) and generate3dDraftPdf.ts (A4 landscape PDF). New component: DraftSketchEditor.tsx. CenterPanel updated with 3D Draft tab in drawings sub-nav.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.0.

LATEST FEATURE (v3.0): 3D Draft tab + Export Workspace fix:

1. New "3D Draft" tab in the Drawings section (alongside Cover Page and Drawing Register) for importing SketchUp screenshots.
2. Upload images → stored in Google Drive under wXp Files / 3D Drafts / {Project Name}.
3. Per-page notes, drag-to-reorder, A4 landscape preview with wXp logo + project info + page numbers.
4. Multi-page PDF download via generate3dDraftPdf endpoint.
5. Export Workspace now merges hardcoded version history entries before exporting JSON.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_310',
      version: '3.1',
      timestamp: '2026-09-29T04:05:00+10:00',
      title: '3D Draft Preview Overhaul + Image Controls',
      description: 'Complete redesign of the 3D Draft sketch viewer. Fullscreen preview with 80/20 layout — image on the left with wXp watermark, white sidebar on the right with editable title, notes, project name (per-sheet, doesn\'t change real project), page navigation, replace image, and Download PDF. Added pan (drag), zoom (slider + scroll wheel, 10–300%), and rotate (±15° slider) controls on both sketch cards and the fullscreen preview. Fixed bulk upload so all images upload to CDN immediately (previously created placeholders without uploading). Main Preview button and Print/PDF button now open the fullscreen sketch viewer when on the 3D Draft tab (previously showed blank PrintView). Removed redundant Print PDF button from the tab. Removed the old name branding — just "wXp" everywhere. Added rotation field to DraftSketch type with state migration. PDF endpoint updated to apply rotation and use "wXp" footer.',
      conversationLog: 'User reported: (1) Preview was blank when triggered from main Preview button — caused by PrintView having no 3dDraft case. Fix: CenterPanel now triggers DraftSketchEditor\'s internal preview via a previewTrigger counter prop instead of routing to PrintView. (2) Missing 4th picture after bulk upload — caused by handleBulkAdd creating entries without uploading files (just toasted "upload on each card"). Fix: refactored to accept the upload function from useUpload and upload all files in parallel via Promise.allSettled. (3) No drag/adjust/rotate controls — added pan (mousedown+mousemove), zoom (range slider + wheel), rotate (±15° range slider) to both SketchCard and PreviewOverlay. (4) Preview redesign — fullscreen 80/20 layout with editable fields (title, notes, per-sheet project name), image replace, and Download PDF button in sidebar. (5) Branding — removed the old name subtitle, just "wXp". (6) PDF endpoint — added rotation param and updated footer.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.1.

LATEST FEATURE (v3.1): 3D Draft Preview Overhaul + Image Controls:

1. Fullscreen preview redesigned: 80% image area (dark, with wXp watermark top-left) + 20% white sidebar (editable title, notes, per-sheet project name, page nav, replace image, Download PDF).
2. Image adjustment controls: pan (drag), zoom (10–300% slider + scroll wheel), rotate (±15° slider) — on both sketch cards and fullscreen preview.
3. Bulk upload fixed: all files now upload to CDN immediately in parallel (previously just created placeholders).
4. Main Preview + Print/PDF buttons on the toolbar now open the fullscreen sketch viewer when on 3D Draft tab (previously showed blank PrintView).
5. Removed redundant Print PDF button from tab. Download PDF is in the fullscreen preview sidebar.
6. Branding simplified to "wXp" everywhere (removed the old name).
7. DraftSketch type now has a rotation field (number, default 0). State migration backfills it.
8. PDF endpoint applies rotation and uses "wXp" footer.

KEY ARCHITECTURE NOTES:
- CenterPanel uses a previewTrigger counter state passed as prop to DraftSketchEditor. When incremented, DraftSketchEditor opens its PreviewOverlay via useEffect.
- getPreviewSheet() returns null for 3D Draft — it bypasses PrintView entirely.
- Preview project name is local state in PreviewOverlay, not saved back to real project settings.
- Bulk upload uses Promise.allSettled for parallel CDN uploads, then patches each sketch entry.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_320',
      version: '3.2',
      timestamp: '2026-09-29T04:55:00+10:00',
      title: '3D Draft Print Preview System',
      description: '3D Draft now uses the same print preview system as the Drawing Register. Preview and Print/PDF open a print-ready package: every sketch with an image becomes its own A4 or A3 landscape page, with pan/zoom/rotation applied, a wXp title block (project, client, date, sketch title, notes, Page X of Y), zoom, Print and Download PDF. Split view shows the full 3D Draft package. The fullscreen image editor sidebar now has a "Print Preview" button in place of Download PDF, and the 3D Draft tab header has a Print Preview button.',
      conversationLog: 'User wanted 3D Draft previews to work like the Cover Page and Drawing Register: all pages rendered ready to print, with A4/A3, zoom, print and PDF, including in the split-screen preview. Added a DraftSketchPreviewPages component in PrintView for the \'3dDraft\' sheet (embedded, zoomable and print-only renders), an A4/A3 toggle and @page sizes, and PDF download through generate3dDraftPdf. CenterPanel getPreviewSheet now returns \'3dDraft\', and the previewTrigger counter workaround was removed. App.tsx sets the split sheet to 3dDraft when split view opens on that tab. DraftSketchEditor takes an onOpenPrintPreview prop. The image editing overlay is unchanged apart from Download PDF becoming Print Preview.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.2.

LATEST FEATURE (v3.2): 3D Draft Print Preview System:
1. PrintView supports the '3dDraft' sheet through DraftSketchPreviewPages. Each sketch with an image gets its own landscape page (A4 297x210mm / A3 420x297mm) with position/zoom/rotation applied, a wXp watermark, and a title block with project, client, date, title, notes and Page X of Y.
2. It renders in the embedded split view, the zoomable preview and the print-only output. The A4/A3 toggle and @page sizes include '3dDraft'.
3. Download PDF for '3dDraft' calls the generate3dDraftPdf endpoint.
4. CenterPanel getPreviewSheet returns '3dDraft', and the Preview and Print/PDF buttons use onPrintSheet like the other tabs. The previewTrigger workaround is gone.
5. DraftSketchEditor has an onOpenPrintPreview prop, which opens the PrintView '3dDraft' sheet. The fullscreen image editor (pan/zoom/rotate, title, notes, replace) is kept, and its sidebar button is now "Print Preview".
6. App.tsx sets the split sheet to '3dDraft' when split view opens on the 3D Draft tab.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation
- Branding is "wXp" only

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_303',
      version: '3.3',
      timestamp: '2026-09-29T05:15:00+10:00',
      title: '3D Draft Print Layout — Side Panel',
      description: '3D Draft print pages now use the side-panel layout from the fullscreen preview. The dark image area takes 80% of the page, with a faint white wXp logo in the top-left. A white side panel takes the other 20% and shows the wXp brand, project and date, client, page X of Y, sketch title, notes, and a footer with the paper size. The bottom title block is gone. The downloaded PDF (generate3dDraftPdf) uses the same layout and now includes the client.',
      conversationLog: 'User was happy with the v3.2 print preview but wanted the pages to go back to the side-panel style with the logo overlay, as in the fullscreen preview. Rewrote DraftSketchPreviewPages in PrintView as an 80/20 split: dark #111827 image area with pan/zoom/rotate applied and a wXp watermark, plus a white side panel. A4/A3 sizing, page breaks, print-only rendering and the empty state are unchanged. Rebuilt the generate3dDraftPdf HTML with the same layout and added an optional projectClient input, which PrintView passes in.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.3.

LATEST FEATURE (v3.3): 3D Draft print pages use the side-panel layout.
1. DraftSketchPreviewPages (PrintView.tsx, '3dDraft' sheet): each sketch is an A4 or A3 landscape page. The left 80% is a dark image area with position/zoom/rotation applied and a faint white wXp logo top-left. The right 20% is a white panel showing brand, project and date, client, page X of Y, title, notes (fills the remaining space), and a footer with wXp and the paper size.
2. generate3dDraftPdf builds the same layout on A4 landscape. It takes an optional projectClient.
3. Everything from v3.2 still applies: the '3dDraft' PrintSheet with A4/A3, zoom, print and PDF; split view; the CenterPanel Preview and Print buttons; DraftSketchEditor onOpenPrintPreview; and the fullscreen image editor, whose sidebar has a Print Preview button.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation
- Branding is "wXp" only

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_304',
      version: '3.4',
      timestamp: '2026-09-29T05:40:00+10:00',
      title: '3D Draft Package Settings — Uniform Project, Per-Page Layout, Notes Page',
      description: '3D Draft pages now have a SketchUp-style light grey background with a dark, faint wXp logo overlay, in the print preview, the fullscreen editor and the PDF. A new Print Package Settings card (also in the fullscreen editor sidebar) has three switches: "Same project name on all pages" (one name for every page, or a name per page), "Same layout for all pages" (A4/A3 and Landscape/Portrait for everything, or per page), and "Include reviewer notes page", which adds a final page with ruled lines and Reviewed by / Signature / Date. Portrait pages stack the image above an info band. Print and PDF keep each page at its own size.',
      conversationLog: 'User wanted a SketchUp-grey background instead of black, a toggle to apply one project name to all pictures (titles stay per page), per-page or global A4/A3 and portrait/landscape, and an optional reviewer notes page at the end. Added DraftSketch.projectName/paperSize/orientation, AppState.draftSettings (migrated with defaults), and the resolveDraftPage and draftPageDims helpers in types.ts. New DraftPackageSettings.tsx holds PackageSettingsPanel, LayoutToggles and Segmented. These controls live in the tab card, on each sketch card when the uniform toggles are off, and in the overlay sidebar, which replaced the old local-only project name. PrintView DraftSketchPreviewPages renders each page at its resolved size using CSS named pages (a4l/a4p/a3l/a3p) plus the optional notes page. PrintView stays read-only: the A4/A3 top-bar toggle is hidden for 3dDraft because the settings live in the tab. generate3dDraftPdf takes per-sketch projectName/paperSize/orientation and includeNotesPage/notesPaperSize/notesOrientation.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.4.

LATEST FEATURE (v3.4): 3D Draft package settings.
1. SketchUp-grey image background (gradient #e4e6e9 to #d9dadc to #cfd0d2) with a dark faint wXp logo, used in DraftSketchPreviewPages, the PreviewOverlay and the PDF.
2. Data: DraftSketch has optional projectName, paperSize and orientation. AppState.draftSettings = { uniformProjectName, projectName, uniformLayout, paperSize, orientation, includeNotesPage }, backfilled in migrateState. resolveDraftPage(sketch, settings, fallbackName) and draftPageDims(paper, orient) are in types.ts.
3. UI: DraftPackageSettings.tsx (PackageSettingsPanel, LayoutToggles) is shown in the 3D Draft tab card and the overlay sidebar. Per-page name and layout inputs appear on each sketch card when the uniform toggles are off.
4. PrintView '3dDraft': each page uses its resolved size and orientation. Landscape is an 80/20 image plus side panel; portrait is image on top (78%) with an info band below. Printing uses CSS named pages a4l/a4p/a3l/a3p. The optional final Reviewer Notes page counts in the page totals. The top-bar A4/A3 toggle is hidden for 3dDraft because settings live in the tab.
5. generate3dDraftPdf accepts per-sketch projectName/paperSize/orientation plus includeNotesPage/notesPaperSize/notesOrientation, and uses named @page rules.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation
- Branding is "wXp" only

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_305',
      version: '3.5',
      timestamp: '2026-09-29T05:45:00+10:00',
      title: '3D Draft Print — Readable, Size-Adaptive Text',
      description: 'Text on 3D Draft print pages and PDFs is larger and easier to read, and now scales automatically with paper size and orientation (A4 landscape 1.0x, A4 portrait 0.95x, A3 landscape 1.35x, A3 portrait 1.3x). Labels, values, notes, date, footer, the wXp brand and watermark, padding, and the reviewer notes page all scale together. PDF output matches the preview. Sketches with only a thumbnail are now included in the PDF too, so page counts match the preview.',
      conversationLog: 'Final review and handover. DraftSketchPreviewPages (PrintView.tsx) uses scaleFor(paper, orient) and px(base, k): labels 9px, values 13px, notes 11.5px, date 10px, footer 9px, side brand 24px, watermark 44px, notes page header 30/13/14/11px, with scaled padding, rule spacing and signature lines. generate3dDraftPdf.ts sets a --s CSS variable per page and uses calc(Npt * var(--s)): labels 8pt, values 11pt, notes 10pt, sub 8.5pt, footer 8pt, brand 18pt, watermark 33pt, notes page brand 22pt and title 10.5pt. Wiring verified: the toolbar Preview, the 3D Draft tab Print Preview and the overlay Print Preview all open PrintView sheet=3dDraft. handleDownloadPdf passes per-page projectName/paperSize/orientation plus includeNotesPage, and now includes thumbnail-only sketches with a default position. No old brand name on 3D Draft pages. OVERVIEW.md has a Handover section.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.5.

LATEST (v3.5): the 3D Draft print text is larger and scales with paper size (A4/A3, portrait/landscape) in both the preview (PrintView DraftSketchPreviewPages, scaleFor + px helpers) and the PDF (generate3dDraftPdf.ts, --s CSS var). See v3.2–v3.4 for the print system, package settings and the notes page. Read apps/wxp-8/OVERVIEW.md → "Handover / Next Steps".

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation
- Branding is "wXp" only

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_360',
      version: '3.6',
      timestamp: '2026-09-29T17:55:00+10:00',
      title: 'Activity Log — Copyable Errors, Persistent Error Log, Clearer Drive Messages',
      description: 'The Activity Log panel is wider and long error text now wraps instead of running off the edge. Each error has a clearly visible "Copy Full Error" button at the top, and the header has a "Copy All Errors" button. Both show a "Copied" toast and still work where the clipboard is blocked. Raw error text can be selected and copied by hand. Errors are saved in the browser and are now included in JSON export and Drive backup, then merged back in on restore, so the error history carries over to new workspaces. If the Drive backup fails with "Failed to fetch", the app now explains it is a network or backup-size problem and that JSON export is the safe alternative.',
      conversationLog: 'Root cause of the blocked copy: the Radix ScrollArea viewport (display:table) stopped text from wrapping, which pushed the copy buttons off-screen. It was replaced with a plain overflow-y-auto div, and the sheet widened to sm:560px. copyText() in notificationStore uses navigator.clipboard with a textarea + execCommand fallback. getErrorLogForExport() is added to buildExportData as errorLog. importErrorLog() runs in both the JSON import and Drive restore paths (dedupes on timestamp + message). DRIVE ERRORS SEEN: (1) 500 "Google Drive token has expired or is invalid" with a Google 401 UNAUTHENTICATED "Invalid Credentials" error. Cause: Drive OAuth lapsed. Fix: reconnect Google Drive in Integrations. (2) 500 "Google Drive is not connected", seen mid-reconnect, same fix. (3) TypeError "Failed to fetch" in the browser: the request never reached the server. Likely a slow or unstable network (PNG connection) or a large backup payload with images. JSON export is unaffected and is the safe transfer method.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.6.

LATEST (v3.6): the Activity Log errors can be copied (top "Copy Full Error" button and header "Copy All Errors"), the error log is included in JSON export and Drive backup and merged back on restore, and there are clearer Drive failure messages. Known Drive issues are in the v3.6 conversationLog. Suggested next step: if "Failed to fetch" keeps happening, shrink the Drive backup payload (strip image data URLs) or split it into chunks. See OVERVIEW.md → Handover.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation
- Branding is "wXp" only

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_370',
      version: '3.7',
      timestamp: '2026-09-29T22:30:00+10:00',
      title: 'Lean & Reliable Backups — No Embedded Images, Size Check, Unsynced Drawing Warning',
      description: 'Backups are much smaller. Drawing previews are no longer saved inside projects (they load from Drive when opened), and a one-time cleanup removed old embedded previews from the session and all saved projects. New signatures are uploaded as small files and only a link is stored; existing signatures keep working. Before Export Workspace and Drive backup, the app shows the backup size and warns if it is over 5 MB, listing the largest parts. If any drawing has a file that has not reached Google Drive yet, you are warned before exporting and can upload those drawings to Drive first.',
      conversationLog: 'Root cause of oversized backups: DrawingRegister.handleRefresh saved getDrawingPreview base64 into drawing.thumbnailUrl, and stripDrawings did not strip it, so every previewed drawing (often multi-MB PDFs) was embedded in session + every saved project. Fixes: stripDrawings drops data: thumbnailUrl and keeps fileUrl only for drawings without driveFileId; migrateStripDataUrls() (key wxp_migr_strip_dataurls_v1) runs in getInitialState; previews held in component memory (previewCache); SignaturePad uploads PNG via useUpload and returns URL (falls back to data URL if upload fails); analyzeBackupSize()/formatBytes() in store.ts used by performBackupDrive + workspace export; unsynced drawings (fileUrl && !driveFileId) trigger an AlertDialog in App.tsx with "Upload to Drive first" via uploadDrawingToDrive. 3D Draft images were already stored as upload URLs and were not the cause.',
      continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: 3.7.

LATEST (v3.7): backups are lean — no embedded drawing previews, signatures stored as upload URLs, size check + >5 MB warning before export, and an unsynced-drawings warning with "Upload to Drive first". See OVERVIEW.md → Handover.

RULES:
- All data is localStorage-based, no Zite database tables
- Currency is PNG Kina (K)
- After each build, add a new entry to getDefaultVersionHistory() — THIS IS MANDATORY
- Do NOT break existing functionality
- Price Database and BOQ rate linking are the foundation
- Branding is "wXp" only

Start by reading the version history panel, then ask the user what they'd like to build next.`,
    },
    {
      id: 'vh_371',
      version: '3.7.1',
      timestamp: '2026-09-30T01:15:00+10:00',
      title: 'Clear Google Drive Link Error',
      description: 'All Google Drive features (backup, restore, archives, drawing uploads, previews, 3D draft uploads) now share one Drive connection check. If Drive is not linked to the app, you now see a clear message: "Google Drive isn\'t linked to wXp — reconnect Drive in Integrations." This replaces the confusing "No access, refresh token…" error.',
      conversationLog: 'Drive restore failed with "No access, refresh token, API key or refresh handler callback is set" because ZITE_GOOGLEDRIVE_ACCESS_TOKEN was empty inside endpoint runs, even though a one-off script with the same connection worked (the connected Google account). The zite:config skill says googleDrive needs no per-app integrationSettings, so no config change was made. Added src/lib/drive.ts getDriveClient(), which throws DRIVE_NOT_LINKED_MESSAGE when the token is empty, and switched all Drive endpoints to it.',
      continuationPrompt: '',
    },
    {
      id: 'vh_372',
      version: '3.7.2',
      timestamp: '2026-09-30T01:30:00+10:00',
      title: 'Drive Backup Retries on Weak Connections',
      description: 'Drive backups (including Export Workspace) now retry the upload automatically up to 3 times (after 2s, 5s and 10s), and the progress message shows "Upload interrupted — retrying…". The copy to Drive also retries once if the connection drops. If every attempt fails, a one-click "Export JSON instead" button appears. When you are offline the app skips Drive and offers Export JSON straight away.',
      conversationLog: 'User saw "TypeError: Failed to fetch" during the browser-side upload of wXp-Backup.json (no backupToDrive run was logged). performBackupDrive in App.tsx now wraps uploadFile in a network-error retry loop, retries backupToDrive once on a network error, shows a sonner action toast calling handleExport on final failure, and short-circuits when navigator.onLine is false.',
      continuationPrompt: '',
    },
    {
      id: 'vh_373',
      version: '3.7.3',
      timestamp: '2026-09-30T02:32:00+10:00',
      title: 'Drive Restore Connection Fix',
      description: 'Fixed Drive restore connection.',
      conversationLog: 'Drive restore failed because the Drive access token was empty. Updated DRIVE_NOT_LINKED_MESSAGE in src/lib/drive.ts to trigger a new build.',
      continuationPrompt: '',
    },
    {
      id: 'vh_374',
      version: '3.7.4',
      timestamp: '2026-09-30T02:55:00+10:00',
      title: 'Drive Connection Refresh & Status Check',
      description: 'Rebuild to refresh the Google Drive connection; Drive status check. A new "Test Drive connection" option next to Restore from Drive shows whether Drive is connected and which Google account it uses.',
      conversationLog: 'Preview runs of restoreFromDrive kept receiving an empty ZITE_GOOGLEDRIVE_ACCESS_TOKEN although the workspace connection worked. Added src/api/driveStatus.ts (drive.about.get) and a Test Drive connection menu item in Header.tsx.',
      continuationPrompt: '',
    },
    {
      id: 'vh_375',
      version: '3.7.5',
      timestamp: '2026-09-30T03:10:00+10:00',
      title: 'Drive Safety Net',
      description: 'Every Google Drive action (backup, restore, archives, drawing and 3D draft uploads, previews) now checks the connection first and retries automatically (after 2s, 4s and 8s) with a "Connecting to Drive…" message. If Drive stays unavailable you get a friendly message instead of a raw error, plus a one-click "Export JSON instead" or "Import JSON instead" button. A status dot in the header shows green (connected), amber (checking) or red (not connected). Click it to test.',
      conversationLog: 'src/lib/drive.ts: coded errors DRIVE_NOT_LINKED / DRIVE_AUTH_EXPIRED plus withDrive() wrapping every Drive endpoint. src/lib/driveGuard.ts: ensureDriveReady, withDriveRetry, isDriveAuthError, reportDriveUnavailable, and a status store. DriveStatusDot.tsx in the header. Callers in App.tsx, DrawingRegister.tsx and DraftSketchEditor.tsx use the guard.',
      continuationPrompt: '',
    },
    {
      id: 'vh_376',
      version: '3.7.6',
      timestamp: '2026-09-30T10:20:00+10:00',
      title: 'Timber Size Saves + Create New Material',
      description: 'Changing a size on any BOQ row (studs, plates, rafters, purlins and every other category) now keeps the new size when a matching price is linked. Before, the price was applied but the size quietly reverted. "Create new material" now appears whenever your text is not an exact match for an existing material, so names like "Timber Rafters (Top Chord)" can be created even though "Rafters" exists. Similar materials still show as suggestions.',
      conversationLog: 'CenterPanel.tsx: updateItem and the material/price helpers read and write a latestRef (commit()) so back-to-back updates in one handler build on each other instead of on a stale render snapshot. The mobile edit dialog merges with setEditingItem(prev => ...). types.ts: added findExactMaterialByDescription. PriceSuggest.tsx uses it to decide when to hide the Create new options.',
      continuationPrompt: '',
    },
    {
      id: 'vh_377',
      version: '3.7.7',
      timestamp: '2026-09-30T10:40:00+10:00',
      title: 'Edit Sizes In Place + Confirm Price',
      description: 'The size dropdown now opens with the current size already typed in, so you can change one letter and press Enter instead of retyping. After a hand-edited size, a "Confirm price" box appears: link the exact price if one exists, pick from the 3 closest priced sizes, keep the current rate (stays unlinked), or add the new size + rate to the price list. Until confirmed, the row counts as unlinked.',
      conversationLog: 'MaterialSizeDropdown.tsx: input pre-filled with value (cursor at end); filtering only kicks in once edited. Enter on an edited size → handleEditedSize → onChange + onRateUnconfirmed + confirm popover (exact / closest 3 / keep / add). New props onRateUnconfirmed, currentRate, onAddPriceEntry. CenterPanel.tsx: desktop + mobile rows wire these; savePriceEntry(entry, materialId?) also links the entry to the material. All via latestRef/commit.',
      continuationPrompt: '',
    },
    {
      id: 'vh_378',
      version: '3.7.8',
      timestamp: '2026-09-30T13:05:00+10:00',
      title: 'Drive Connection Fixed',
      description: 'Fixed the false "Drive isn\'t connected" message. wXp now talks to Google Drive directly, so the check and every backup, restore, archive and drawing upload actually reach Drive. The connection check no longer shows stacked "Connecting to Drive…" pop-ups or blocks your work. If Drive really does fail, the message now shows the actual reason.',
      conversationLog: 'src/lib/drive.ts: replaced googleapis (does not run in the Worker runtime) with a fetch-based client exposing the same files/permissions/about surface (multipart uploads for media). Removed googleapis/stream imports from backupToDrive, uploadDrawingToDrive, upload3dDraft. driveStatus logs the real error. driveGuard.ts: ensureDriveReady is one silent check that only blocks on DRIVE_NOT_LINKED/DRIVE_AUTH_EXPIRED; withDriveRetry does one quiet retry; toasts show the reason.',
      continuationPrompt: '',
    },
    {
      id: 'vh_380',
      version: '3.8.0',
      timestamp: '2026-09-30T13:45:00+10:00',
      title: '3D Draft: Fit Multiple Sketches Per Page',
      description: 'New "Fit multiple sketches per page" switch in the 3D Draft package settings. Sketches are arranged in a grid on A4/A3, portrait or landscape. Images per page is automatic (up to 8) or set by hand from 1 to 8, and extra sketches carry on to further pages. Each image keeps its pan, zoom and rotation, with a small number + title caption. The project, client, page and notes panel sits on the right when the images have room, otherwise along the bottom. Print Preview and Download PDF match.',
      conversationLog: 'types.ts: DraftSettings.fitToPage / imagesPerPage, draftPerPage(), draftCombinedLayout() (tries right 20% panel vs bottom 20% strip, best 4:3 fit, right panel kept while cells >= 60mm wide). DraftPackageSettings.tsx: toggle + Auto/1–8 segmented control (turning it on forces uniform layout). PrintView.tsx DraftSketchPreviewPages: renderCombined. generate3dDraftPdf.ts: combinedLayout() copy + fitToPage/imagesPerPage input + grid CSS. Pan offsets scale by cell width / single-page image width.',
      continuationPrompt: '',
    },
    {
      id: 'vh_390',
      version: '3.9.0',
      timestamp: '2026-09-30T14:10:00+10:00',
      title: '3D Draft: Edit All Pages view',
      description: 'New "Edit All Pages" button in the single-sketch preview. Opens a split view: the full document (all pages, same as print) on the left updating live, and collapsible editors for every sketch plus package settings on the right. Clicking a page opens its section; editing a section scrolls to its page. On mobile it shows Preview / Edit tabs. Fix: the Edit All Pages button is now always visible (top of the preview sidebar, next to the close X, and in the 3D Draft header), and the preview sidebar scrolls so Notes no longer covers Replace Image / Print Preview.',
      conversationLog: 'DraftEditAllView.tsx (new). PrintView: DraftSketchPreviewPages exported; page wrappers carry data-sketch-ids for scroll sync. DraftSketchEditor: SketchCard exported, editAll state, onEditAll on PreviewOverlay.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3100',
      version: '3.10.0',
      timestamp: '2026-09-30T14:45:00+10:00',
      title: '3D Draft: Move arrows, logo & notes options, general notes',
      description: 'Arrow buttons (10px, Shift = 50px) and a centre button to move each image, plus touch dragging. Logo setting: each image / top only / off. "Show notes panel" switch (image fills the page when off). Notes print as "N. Title" with their notes underneath. New General / Summary notes section with an editable title, printed under the numbered notes on the last page (or on the reviewer notes page). Edit All view can hide the Pages or Editor panel.',
      conversationLog: 'types.ts: DraftSettings.logoMode/showInfoPanel/generalNotes, draftExtras() fills defaults for old projects, draftGeneralNotesBlock(). DraftPackageSettings: logo toggle, notes panel switch, general notes section. PrintView DraftSketchPreviewPages: renderNotes(), logoOn(), panel toggle; PDF mirrors it (generate3dDraftPdf logoMode/showInfoPanel/generalNotesTitle/Body). DraftSketchEditor: NudgeArrows, pointer-event dragging. DraftEditAllView: panel toggles saved in localStorage (wxp_editall_panels).',
      continuationPrompt: '',
    },
    {
      id: 'vh_3140',
      version: '3.14.0',
      timestamp: '2026-09-30T18:30:00+10:00',
      title: 'Drawing Register rebuilt on the 3D Draft workflow',
      description: 'Drawings now show as cards with a live sheet preview (title block included), or as a register list. Upload drawings, then Adjust opens a fullscreen sheet editor: drag, scroll or pinch to zoom, rotate by 1° or 90°, move arrows, and a details panel for number, title, revision, scale, status and layout. Edit All shows every sheet on the left with collapsible editors on the right (Preview/Edit tabs on mobile). Package settings group paper size, landscape/portrait, same layout for all, the register sheet and shared title block details. Print Preview and the PDF now use the same sheet layout, so what you see is what prints, including rotation and portrait pages. Fixed: image drawings stored on Drive now embed in the PDF instead of showing "could not be embedded", and sheet numbers are correct when some drawings have no file.',
      conversationLog: 'New: lib/drawingSheet.ts (geometry, resolveDrawingLayout, buildDrawingPdfInput), DrawingSheet.tsx (printed sheet, mirrors generateDrawingPdf), DrawingDetailsForm.tsx, DrawingPackageSettings.tsx, DrawingEditAllView.tsx. Rewritten: DrawingRegister.tsx, DrawingPreviewDialog.tsx. generateDrawingPdf: orientation, rotation, rotation-aware contain fit (no 1x cap), %PDF magic-byte detection. types: DrawingEntry.orientation, DrawingSettings, AppState.drawingSettings (migrated). PrintView DrawingsPreviewPages uses DrawingSheet.',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3204',
      version: '3.20.4',
      timestamp: '2026-10-01T12:30:00+10:00',
      title: 'No separate sign-in — internal team app',
      description: 'wXp! is now an internal team app. Anyone signed in to the Zite workspace opens it straight away — no magic-link login or invites. Sign Out removed from the menu. Google Drive stays connected as before.',
      conversationLog: 'zite.config.json accessMode internal, authentication block removed. App.tsx auth gate removed. Header Sign Out items + zitejs/auth import removed. Endpoints keep authenticated: true (Zite workspace identity).',
      continuationPrompt: '',
    },
    {
      id: 'vh_3203',
      version: '3.20.3',
      timestamp: '2026-10-01T12:15:00+10:00',
      title: 'Rate dropdown: ⭐ My Links first, grouped, keyboard',
      description: 'The Rate dropdown now shows ⭐ My Links first, then Materials and Quotes in separate sections (top 3 each with Show more). Use ↑ ↓ to move, Enter to pick. Efficiency Insights flags rows whose rate differs from My Links.',
      conversationLog: 'RateSearchDropdown: myMatches from useConfirmedLinks, GroupHeader/ShowMore, activeIdx keyboard nav. efficiencyInsights: my-link-mismatch.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3202',
      version: '3.20.2',
      timestamp: '2026-10-01T12:05:00+10:00',
      title: 'My Links — your confirmed rates',
      description: 'Every link you confirm with Done is saved to ⭐ My Links (new tab in the Price Database) with search, edit and delete. A ⭐ appears in the Rate cell when a row\'s rate differs from your confirmed link — click to review and apply. Optional "Use My Links as source of truth" offers the confirmed rate automatically (with an auto-apply option). My Links travel with export, Drive backup, archives and restore (merged, never shrinks).',
      conversationLog: 'New: myLinks.ts (localStorage wxp_confirmed_links_v1, upsert by description+size, union-by-id import, settings), MyLinksView.tsx. CenterPanel confirmLink upserts; ⭐ button + source-of-truth effect. store exportWorkspace adds confirmedLinks; App restore paths call importConfirmedLinks.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3201',
      version: '3.20.1',
      timestamp: '2026-10-01T11:45:00+10:00',
      title: 'Confirm rate links before they apply',
      description: 'Picking a rate in the BOQ now opens a confirmation card showing the full stored quote (description + size, unit, K rate, supplier, quote ref/date) and the BOQ row it links to. Done applies the link with a green row glow and a toast with the full quote; Change (or Esc / click outside) cancels and reopens the rate suggestions.',
      conversationLog: 'New: components/LinkConfirmDialog.tsx. CenterPanel SortableItemRow: PriceSuggest onSelect, QuickLinkPopup onLink and RateSearchDropdown onSelectRate route through requestLink → pending state → confirmLink/changeLink (changeLink bumps linkRateSignal). Row glow via ratePulse 3s.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3190',
      version: '3.19.0',
      timestamp: '2026-09-30T23:30:00+10:00',
      title: 'Smart Assistant: Ideas Scanner + Efficiency Insights',
      description: 'Header 💡 button scans Notepad for development ideas, turns each into a proposal with questions and Yes / Copy for Zite / Skip / Never. Efficiency tab flags rows without rates, sizes with no price, duplicate materials, stale rates and unsaved descriptions. Idea states travel with export/backup.',
      conversationLog: 'New: ideasScanner.ts (keyword detection, hashText, wxp_idea_states_v1, importIdeaStates), efficiencyInsights.ts (computeInsights), components/IdeasButton.tsx (Sheet with Ideas/Efficiency tabs). Header renders IdeasButton next to DriveStatusDot. store exportWorkspace adds ideaStates; App restore paths call importIdeaStates. Review of size→rate, overrides, PriceSuggest/MaterialSizeDropdown signatures and export/restore wiring: consistent.',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3180',
      version: '3.18.0',
      timestamp: '2026-09-30T23:10:00+10:00',
      title: 'Size → Rate is now the main link',
      description: `Description works as a smart search: a few words like "form 17" find the full material through its name, aliases, quote descriptions and sizes, and "Create new material" still appears when nothing matches exactly. Picking a material goes to its sizes, each showing the quote rate, supplier and unit. Picking a size locks the row to that exact quote line and shows the Link to Rate confirmation. A size with no rate goes straight to linking one: pick a quote, or type a rate, which is saved to that material and size for every project. In the Size column, each size shows its K rate or a yellow "no rate" tag. Changing a size switches to that size's own rate, or clears the rate and asks you to link one. It never keeps the old size's rate. Rates you typed in by hand are left alone.`,
      conversationLog: 'PriceSuggest: smart word search across quote text + sizes; size with no rate -> goDirectToRate; handleSelectRate saves the entry (or a size-specific copy) to material.priceEntryIds via onSavePriceEntry(entry, materialId). MaterialSizeDropdown: linkedEntryForSize(), rate/no-rate tags, own-size-only resolution, manual Save rate. CenterPanel: onRateUnconfirmed zeroes rate unless rateOverridden; onRateResolved keeps overridden rates.',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3171',
      version: '3.17.1',
      timestamp: '2026-09-30T22:40:00+10:00',
      title: 'Link to Rate after every description pick + Rate column link button',
      description: 'Every pick from the description suggestions (materials, From Quotes, saved descriptions, or a size chosen afterwards) now shows the Link to Rate panel with the rate that was just applied, plus Keep or Change. Each BOQ row also has a small link button in the Rate column that opens the same panel for that row\'s description.',
      conversationLog: 'PriceSuggest: pickAndLink() replaces onSelect+closeDropdown on picks; openLinkRateSignal prop opens the link-rate step. CenterPanel row: linkRateSignal state + Link2 button in the Rate cell.',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3170',
      version: '3.17.0',
      timestamp: '2026-09-30T22:30:00+10:00',
      title: 'Link to Rate after picking a description',
      description: 'Picking a Saved Description now opens a "Link to Rate" step. If the description already has a rate, it is applied straight away and shown (material, size, unit, K price) with Keep or Change. If not, search the Price Database to link one, create a new material/rate, or Skip. Every rate you pick for a description is remembered, and the links travel with Drive backups and JSON exports.',
      conversationLog: 'descriptionLibrary.ts: LibraryEntry.linkedRate, findLibraryEntry, linkDescriptionRate, importDescriptionLibrary. PriceSuggest: onSelect wrapper saves the link, new link-rate step. store export adds descriptionLibrary; App.tsx import/restore merges it.',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3161',
      version: '3.16.1',
      timestamp: '2026-09-30T20:05:00+10:00',
      title: 'Linked rates always follow the Price Database',
      description: 'BOQ items linked to a Price Database entry now always use that entry\'s current rate, on screen and in every print, so a price edit shows up straight away without pressing Refresh Links. Rates you typed in by hand are never replaced. On mobile, typing a rate is now kept as a manual rate, the same as on desktop.',
      conversationLog: '',
      continuationPrompt: 'Next: faster keyboard entry for BOQ qty/rate.',
    },
    {
      id: 'vh_3160',
      version: '3.16.0',
      timestamp: '2026-09-30T20:00:00+10:00',
      title: 'BOQ totals: grand total now matches Materials + Labour + Freight',
      description: 'The grand total was adding freight on top of labour (compounding), so it came out higher than the Materials, Labour and Freight lines added together. Labour and freight are now each a percentage of materials, so on screen, in the Cost Summary and in the Full Estimate print the grand total always equals the lines shown. Build-version columns use the same rule. Enabled items with no rate print as UNPRICED in red on the Full Estimate.',
      conversationLog: '',
      continuationPrompt: 'Next: faster keyboard entry for BOQ qty/rate and a rate-link audit.',
    },
    {
      id: 'vh_3152',
      version: '3.15.2',
      timestamp: '2026-09-30T19:50:00+10:00',
      title: 'Accessibility: readable placeholders and visible keyboard focus',
      description: 'Placeholder text in search boxes is easier to read, and every button, link and search box now shows a blue outline when reached with the Tab key. Nothing changes for mouse or touch use.',
      conversationLog: '',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3151',
      version: '3.15.1',
      timestamp: '2026-09-30T19:35:00+10:00',
      title: 'Mobile: 3D Draft and Photo ID tabs, Compare print fix',
      description: 'On mobile, 3D Draft is now under Drawings and Photo ID under Marketing, and quick search opens sketches on mobile too. The Compare tab print button now prints the Cost Summary instead of the BOQ. Desktop is unchanged.',
      conversationLog: '',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3150',
      version: '3.15.0',
      timestamp: '2026-09-30T19:10:00+10:00',
      title: 'Zoom to area, page settings drop-down, split view follows tab, shortcuts & quick search',
      description: 'Adjust editor: "Zoom to area" (Z) — drag a box and that part fills the sheet above the title block (matches the PDF), plus Undo (Ctrl+Z) and "Fit whole drawing". ←/→ switch drawings; Shift/Alt+arrows nudge 1mm/10mm. Page settings for the Drawing Register, Adjust editor and 3D Draft are now one small drop-down. Split View shows the print view of the tab you are on and follows tab changes. Drawing Register and 3D Draft toolbars stay pinned at the top while scrolling. Shortcuts: Ctrl+S save, Ctrl+P print current tab, Ctrl+K quick search (drawings, 3D sketches, BOQ items, tabs) — also a Search button in the header.',
      conversationLog: '',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3142',
      version: '3.14.2',
      timestamp: '2026-09-30T18:25:00+10:00',
      title: 'Drawing previews: fix broken images on PDF drawings',
      description: 'PDF drawings showed a broken image because Google Drive preview links expire after a few hours, and Refresh tried to show the PDF itself as a picture. Refresh now fetches a fresh high-resolution preview image from Drive (or the image file itself), and a card or Edit All sheet whose picture fails to load refreshes itself once, quietly. Previews stay in memory only and are not saved into projects or backups.',
      conversationLog: '',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3141',
      version: '3.14.1',
      timestamp: '2026-09-30T18:20:00+10:00',
      title: 'Rebuilt to reconnect Google Drive',
      description: 'Drawings and backups showed "Google Drive isn\'t linked" even though the workspace Drive connection (the connected Google account) was working. The app was rebuilt so it picks up the Drive connection again. No features changed.',
      conversationLog: '',
      continuationPrompt: 'Next: Cover Page redesign using the same live-preview workflow.',
    },
    {
      id: 'vh_3130',
      version: '3.13.0',
      timestamp: '2026-09-30T17:25:00+10:00',
      title: 'Drive: clear "publish this app" message after workspace moves',
      description: 'If a Drive backup, restore or archive action can\'t reach the app (for example after the workspace is moved and the app hasn\'t been published yet), you now see "The app needs to be published in this workspace. Click Publish in the editor, then try again." and it\'s logged in the Activity Log. Test Drive connection now also shows the connected Google account and the name and time of the latest wXp-Backup.json.',
      conversationLog: 'driveGuard.ts: isNotPublishedError, handleNotPublished, NOT_PUBLISHED_MESSAGE; ensureDriveReady/reportDriveUnavailable route to it. driveStatus.ts returns latestBackup. DriveStatusDot testDriveConnection shows it. App.tsx catch branches call handleNotPublished.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3122',
      version: '3.12.2',
      timestamp: '2026-09-30T16:36:00+10:00',
      title: '3D Draft: PDF text now matches the preview',
      description: 'The downloaded PDF printed side-panel text about a third larger than the on-screen preview. PDF text sizes now use the same values as the preview, so what you see is what you get.',
      conversationLog: 'generate3dDraftPdf: font sizes pt → px matching PrintView (lbl 9, val 12, sub 10, notes 10.5, contact 11.5, brand 22, cap 9, foot 9, watermarks 32/16).',
      continuationPrompt: '',
    },
    {
      id: 'vh_3121',
      version: '3.12.1',
      timestamp: '2026-09-30T16:00:00+10:00',
      title: '3D Draft: Polished contact block and notes',
      description: 'Contact lines use matching grey outline icons in a neat column, with slightly larger medium-weight text and more space above. Typed labels like "WhatsApp:" are removed and 8-digit PNG numbers show as "8396 3036" (WhatsApp links add 675 automatically). Notes lines starting with "- " or "• " become proper bullets with hanging indents.',
      conversationLog: 'types.ts: stripLabel/fmtPhone in draftContactLines, draftNoteLines. PrintView: SVG CONTACT_ICON + NoteBody. generate3dDraftPdf: same icons, .ct styles, noteLinesHtml.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3120',
      version: '3.12.0',
      timestamp: '2026-09-30T15:50:00+10:00',
      title: '3D Draft: Contact details on every page',
      description: 'New Contact section in Package settings with Email, Phone and WhatsApp. Each line can be switched on or off, as can the whole block. Details print in the side panel of every page with small icons, WhatsApp links to wa.me, and your details are remembered for new packages.',
      conversationLog: 'types.ts: DraftContact, savedDraftContact/saveDraftContact (localStorage wxp-draft-contact), draftContactLines. DraftPackageSettings: Contact group. PrintView + generate3dDraftPdf: contact block after notes.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3110',
      version: '3.11.0',
      timestamp: '2026-09-30T15:10:00+10:00',
      title: '3D Draft: Reviewer page layout, general notes on every page, clearer settings',
      description: 'The reviewer notes page has its own A4/A3 and Landscape/Portrait setting. General / Summary notes can show on every page or on the last page only. Package settings are grouped under Page layout, Look, Notes and Reviewer page, with a short hint under each option.',
      conversationLog: 'types.ts: notesPagePaperSize/notesPageOrientation, generalNotes.placement (draftExtras fills defaults). PrintView + generate3dDraftPdf: notes page uses its own layout; general notes per placement. DraftPackageSettings: grouped headings + hints.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3200',
      version: '3.20.0',
      timestamp: '2026-10-01T13:00:00+10:00',
      title: 'Streamlined rate linking',
      description: 'One pick, one small card. Rates you have already linked apply instantly (the row glows), and your typed text is saved as an alias automatically. New rates show a small card next to the row with the rate, supplier and quote ref, Keep / Change, and a tick-box to save your typed text as an alias. The big confirm box, the duplicate Link to Rate panel, the corner message and the separate alias pop-up are gone. The Rate column link button, the mobile editor and the Price Database quick-link all use the same card.',
      conversationLog: 'LinkConfirmDialog.tsx is now a compact Popover + isKnownLink(). useLinkConfirm is the single flow (requestLink / reviewLink / alias checkbox), used by the desktop row, the mobile row and UnlinkedQuickLink (QuickLinkPopup.tsx). PriceSuggest: pickAndLink just applies and closes; link-rate step is only the rate search (Change / unlinked description); alias prompt + toasts removed. aliasCandidate() shared by auto-apply and card; mobile Change opens rate search; quick-link/rate picks pass the material.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3210',
      version: '3.21.0',
      timestamp: '2026-10-01T15:10:00+10:00',
      title: 'My Links aliases',
      description: 'In My Links, tap a description to type another name for it (e.g. "16mm - Threaded Rod") and Save. It is stored as an alias, so typing either name finds the same confirmed rate. Aliases show as chips you can remove, are searchable, and travel with Export Workspace / Drive backup.',
      conversationLog: 'myLinks.ts: ConfirmedLink.aliases + linkMatches(); upsert/find/isKnownLink/CenterPanel myLink/efficiencyInsights all alias-aware. MyLinksView: AliasEditor (tap description → input → Save alias, chips). Export check: confirmedLinks, descriptionLibrary, ideaStates, notes, errorLog exported and imported on all 3 restore paths.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3220',
      version: '3.22.0',
      timestamp: '2026-10-01T17:25:00+10:00',
      title: 'Materials List Review Mode',
      description: 'Print → Materials List has a Review Mode switch. It prints a read-only review copy of the list to send to other professionals: slim header, wide Comments / Changes column with writing lines, clear lines between items, an Additional items box, reviewer name / signature / date, page numbers, and a Prices Shown/Hidden switch.',
      conversationLog: 'MaterialsReviewSheet.tsx (inline styles so print and PDF match, colgroup widths, @page bottom-center page counter). PrintView: reviewMode/showPrices state, isReview hides PrintHeader and uses 8mm margins in preview, print and PDF.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3221',
      version: '3.22.1',
      timestamp: '2026-10-11T22:40:00+10:00',
      title: 'Google Drive connection refresh',
      description: 'Every Drive action now gets a fresh Google Drive login each time, avoiding false "sign-in expired" errors after Google refreshes access.',
      conversationLog: 'lib/drive.ts getDriveClient() is now async and reads integrations.get("googleDrive") instead of process.env; all endpoints await it. getDrawingImage uses drive.token.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3222',
      version: '3.22.2',
      timestamp: '2026-10-11T23:20:00+10:00',
      title: 'Instant Google Drive connection',
      description: 'Drive now connects as soon as the app opens and again when you come back to it. A dropped connection is retried quietly (1s, 2s, 4s, 8s) instead of showing "needs to be published". The header dot pulses amber with "Connecting to Google Drive…" while it retries. If Drive still can\'t be reached, you get "Drive connection timed out" with Retry and Import/Export JSON buttons.',
      conversationLog: 'driveGuard.ts: isNetworkError, DriveTimeoutError (extends DriveUnavailableError), "connecting" state, network retries in checkDriveOnce and withDriveRetry, warmUpDrive() (~30s backoff, called from App.tsx on load, online and visibilitychange), isNotPublishedError ignores network errors, reportDriveUnavailable(…, retry). Retry wired for backup, restore, archives and Test Drive connection.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3230',
      version: '3.23.0',
      timestamp: '2026-10-11T23:55:00+10:00',
      title: 'Cover Page redesign — live preview',
      description: 'The Cover Page tab is now a split view: the live cover on the left and folding sections on the right. Clicking a section highlights it on the page, and clicking the page opens its section. Drag, scroll or pinch the 3D render to place it, with move arrows, a zoom slider and Reset. Page settings cover A4/A3 and portrait/landscape. Each part (logo, description, render, contact, signature, drawings) can be shown or hidden. There are three layouts: Classic, Full-bleed render and Minimal. On mobile you get Preview and Edit tabs. Print Preview, Split View and the PDF use the same cover. Efficiency checks flag an empty description, a missing signature and a render that is turned on with no image.',
      conversationLog: 'New components/CoverSheet.tsx (shared, inline styles, RenderBox drag/wheel/pinch). CoverPageEditor.tsx rewritten (desktop split, mobile tabs). types.ts: CoverSettings, defaultCoverSettings, resolveCoverSettings, coverPageDims; CoverPageData.coverSettings. store.ts migrateState fills defaults. PrintView uses CoverSheet and an orientation-aware @page size. efficiencyInsights: cover-incomplete checks.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3231',
      version: '3.23.1',
      timestamp: '2026-10-15T12:50:00+10:00',
      title: 'Cover Page polish',
      description: 'Zooming the 3D render with the mouse wheel is now smooth on fast scrolls. The show/hide switches in the mobile cover edit dialogs no longer flicker. The Tax Invoice "Project Cost / Materials Only" toggles now use the standard app buttons, and the Rental Invoice mobile line items use the standard input fields. Laptop view: the split preview and Price Database panel no longer squeeze the BOQ together (opening one closes the other, the BOQ gets the larger share, the price panel has a fixed width), the header is more compact so nothing is cut off on the right, the BOQ footer total is always visible, and the Materials header wraps instead of clipping the Import button.',
      conversationLog: 'Quality review pass. CoverSheet RenderBox wheel handler now updates latest.current before calling onChange so wheel bursts compound. CoverPageEditor mobile ShowRow moved out of render into a stable CvShowRow component.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3232',
      version: '3.23.2',
      timestamp: '2026-10-17T23:35:00+10:00',
      title: 'Gemini prompt works for any supplier',
      description: 'The Gemini quote prompt now handles PNG suppliers, including scanned hard-copy quotes. Supplier units (PCE, MTR, BG, PR, ROL, CTN…) are converted to the app units, inch marks become IN (36IN) instead of a feet mark, cut-off descriptions are kept as printed, product codes are cleaned, rates are checked against qty × amount to fix scan misreads, every page is read, duplicates are removed, and Gemini reports the item count and whether prices include GST. Units are also converted again on import as a safety net.',
      conversationLog: 'GEMINI_PROMPT in PriceDatabase.tsx extended with unit map, IN/FT rule, truncation, stock code, OCR check, multi-page, selling price column, dedupe, empty section, item_count and prices_include_gst. parseGeminiJson applies normaliseQuoteUnit().',
      continuationPrompt: '',
    },
    {
      id: 'vh_3233',
      version: '3.23.3',
      timestamp: '2026-10-18T00:10:00+10:00',
      title: 'Quotes stored exactly as printed',
      description: 'Imported quotes now match the paper one-to-one: product codes, units (PCE, EA, MTR, BG…), inch marks and duplicate rows come in exactly as printed. Only obviously cut-off descriptions may be completed. Opening a quote under Quotes shows No. · Code · Description · Qty · UOM · Rate · Amount like the printed copy, with repeated rows marked "duplicate" and a line total to check against the quote. The BOQ and price comparisons still use one shared price entry per item, and PCE/EA etc. are treated as the same unit only when matching. Deleting a quote no longer removes prices that another quote still uses.',
      conversationLog: 'SupplierQuote.rawLines (QuoteRawLine) stores each imported row with priceEntryId. normaliseQuoteUnit + quoteOnlyEntryIds moved/added in types.ts; normaliser used only in the save dedup key. Prompt returns line_no, qty, amount; no unit conversion, no dedupe, escaped inch marks. PricingDatabaseTab renders rawLines with index keys and falls back to items for older quotes.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3234',
      version: '3.23.4',
      timestamp: '2026-10-18T01:20:00+10:00',
      title: 'Supplier details look the same for every quote',
      description: 'Every quote card and supplier reference popover now lists Quote #, Salesperson, TIN, Address, Phone, Email and Date in the same order, with "Not on quote" where a detail is missing. Click any detail on a quote card to type it in. When you import a new quote, blank address, phone, email and TIN are filled from the latest earlier quote from the same supplier. Line items, prices and rate links are unchanged.',
      conversationLog: 'types.ts: fillSupplierDetails(quote, existing) — case-insensitive supplierName match, newest by date, never overwrites. PriceDatabase.tsx applies it on save. PricingDatabaseTab: QuoteDetailRows (QUOTE_DETAIL_FIELDS) used by QuotesView (editable via onSave) and SupplierRefPopup (compact, read-only).',
      continuationPrompt: '',
    },
    {
      id: 'vh_3235',
      version: '3.23.5',
      timestamp: '2026-10-18T02:10:00+10:00',
      title: 'Quote lines: one easy-to-scan card layout',
      description: 'Every quote, old or new, now shows its lines the same way: bold description with the price large on the right, and a small grey line with line no. · code · size · qty × unit (only the details the quote has). Warning tags for removed, not linked and duplicate lines stay. Display only; stored quotes, prices and rate links are unchanged.',
      conversationLog: 'PricingDatabaseTab: QuoteLineCards replaces the rawLines table and the items list in QuotesView; unified rows from rawLines or items; total shown only when qty/amount exist.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3236',
      version: '3.23.6',
      timestamp: '2026-10-18T02:45:00+10:00',
      title: 'Quote lines: just description, size, unit and price',
      description: 'Quote cards now show only what matters at a glance: the description on one line with the price on the right, and size · unit underneath. Line numbers, stock codes and quantities are hidden but still saved. Warning tags stay.',
      conversationLog: 'QuoteLineCards: meta = size · unit; description truncate with title tooltip, font-medium.',
      continuationPrompt: '',
    },
    {
      id: 'vh_3240',
      version: '3.24',
      timestamp: '2026-10-18T22:45:00+10:00',
      title: 'Excel-style fast entry',
      description: 'Add Item now gives an empty row with the cursor already in Description (faint "Custom Item" hint) — on phones the edit card opens ready to type. Shortcuts: Numpad + (when not typing) or Ctrl+Enter adds an item. Tab / Shift+Tab move Description → Size → Qty → Unit → Rate; Enter or Tab on Rate starts the next row (Space/F2 opens rate search). Size list has a "No size" option and Tab skips Size. Popups share keys (↑/↓ highlight, Enter picks, Esc closes and keeps what you typed) and have title strips; the active cell is outlined. Keep/Change rate card: Enter = Keep, then on to Size.',
      conversationLog: 'New src/lib/cellNav.ts (CELL_ORDER, focusCell, moveCell, ADD_ITEM_EVENT). SortableItemRow tds tagged data-cell, row onKeyDownCapture handleRowKeys. CenterPanel pendingFocusId + ADD_ITEM_EVENT listener; mobile autoEditId. App.tsx keydown handles NumpadAdd/Ctrl+Enter. SearchableDropdown: title, arrow keys, Esc keeps. MaterialSizeDropdown: Size title, No size, Esc keeps. LinkConfirmDialog focuses Keep, then focusCell(size). New items start with description "".',
      continuationPrompt: '',
    },
    {
      id: 'vh_3250',
      version: '3.25',
      timestamp: '2026-10-18T23:00:00+10:00',
      title: 'Keyboard Shortcuts guide',
      description: 'New ⌨ Shortcuts button next to the Notepad and Activity Log bell (also Help → Keyboard Shortcuts, and on phones as a header icon that opens full screen). Searchable guide grouped into App-wide, BOQ entry, Number cells, Popups & lists, Rate link card, Drawing Adjust editor and Mobile tips; shows ⌘ on Mac. New shortcuts: ? opens the guide, Ctrl+/ Help Guide, Ctrl+Shift+B Drive backup, Ctrl+E Export Workspace, Ctrl+Shift+N Notepad, Ctrl+Shift+L Activity Log, Alt+1…9 and Alt+←/→ switch BOQ category tabs. Help Guide has a refreshed "Keyboard Shortcuts & Fast Entry" section with a See all shortcuts button.',
      conversationLog: 'src/shortcuts.ts (SHORTCUT_GROUPS, keyLabel) is the single list; ShortcutsGuide.tsx renders it (KeyCombo reused in HelpGuide). App.tsx keydown handler uses shortcutActionsRef (assigned each render) for new shortcuts. Header onOpenShortcuts prop. Activity Log uses Ctrl+Shift+L because Ctrl+Shift+A is a Chrome tab-search shortcut.',
      continuationPrompt: '',
    },
    {
      id: 'vh_326',
      version: '3.26',
      timestamp: '2026-10-18T23:30:00+10:00',
      title: 'Excel-style qty formulas & row links',
      description: 'Qty cells (desktop, mobile and build versions) accept formulas: + − × / ^ %, brackets, x/× for multiply, and SUM, ROUND, ROUNDUP, ROUNDDOWN, CEILING, FLOOR, MIN, MAX, ABS. Link rows with [itemNo] — press @ for the "Link qty" search across all categories, or click another row\'s Qty while editing. Linked quantities recalculate live through chains; loops are blocked. ƒ and link markers open a card with the formula, the working (3 × 7 + 3 = 24) and the linked rows (click to jump). "used by N" shows on rows others depend on. Deleting a linked row freezes the formula to its last value with a warning and an Activity Log note. Mobile edit card has "@ Link row" and shows the working. Printed sheets show only the final qty. New Efficiency check for broken formulas and links.',
      conversationLog: 'Engine: src/lib/qtyFormula.ts (safe recursive-descent parser, refs stored as {id:itemId}, recalcDependents, freezeLinksTo, hasCycle). UI: src/components/QtyFormulaCell.tsx (cell, hover card, RowPicker, point-and-click via module-level activeEditor) fed by QtyFormulaContext from CenterPanel. EstimateItem.qtyFormula / qtyFormulaError / qtyFormulaBroken; BuildVersion.itemQtyFormulas. Recalc runs inside CenterPanel.updateItem (latestRef). EditableNumber now uses the same engine instead of Function(). Follow-up: engine.recalculate runs applyQtyFormulas on every state change (load, restore, bulk/category delete, templates) — freezes links to missing rows with an Activity Log note, re-evaluates all formulas, and recalculates build-version formulas from base quantities. Jumping to a linked row on mobile closes the edit card (wxp:close-item-edit event).',
      continuationPrompt: '',
    },
    {
      id: 'vh_3261',
      version: '3.26.1',
      timestamp: '2026-10-18T23:45:00+10:00',
      title: 'Qty formula polish — alignment & safer row links',
      description: 'Desktop Qty column is wider; ƒ / link markers sit in a fixed slot left of the number so quantities line up in a straight right-aligned column whether or not a row has a formula. "used by N" now floats above the cell on hover and never shifts the number. Mobile list qty column aligned the same way. Typed [itemNo] links now match the live row numbers of turned-on rows first, so a turned-off row can never take another row\'s link.',
      conversationLog: 'QtyFormulaCell display: marker slot w-7, number flex-1 text-right, used-by hint absolute. CenterPanel Qty th/td w-24. qtyFormula.ts RowRef gains displayNo/itemNo; toStored matches displayNo → (disabled) itemNo → id.',
      continuationPrompt: '',
    },
    {
      id: 'vh_327',
      version: '3.27',
      timestamp: '2026-10-19T04:30:00+10:00',
      title: 'Voice notes, searchable Help Guide & global search',
      description: 'Notepad voice notes: one tap (or Alt+R anywhere) starts recording, the next stops it. Each recording becomes its own note with live transcript, audio playback, time and the tab/project it was made on. Help Guide sections are collapsible with search, auto-open and highlighting, plus Expand/Collapse all. Ctrl+K is now a global search across tabs, projects, BOQ items, materials, prices, suppliers, drawings, sketches, invoices, links, notes, help topics and actions, with category filter chips and number/amount matching.',
      conversationLog: 'NoteItem gains audioUrl/durationSec/context; saveNotes fires NOTES_CHANGED_EVENT. NotepadFab: useVoiceNote (MediaRecorder + Web Speech), listens to wxp:toggle-voice-note, floating recording pill. HelpGuide: Section accordion driven by HelpSearchContext (textContent match), CSS Custom Highlight "help-search". QuickSearch: own index (buildIndex) with shouldFilter=false, chips, amount matching.',
      continuationPrompt: '',
    },
    {
      id: 'vh_329',
      version: '3.29',
      timestamp: '2026-10-19T05:55:00+10:00',
      title: 'Keyboard shortcut conflicts fixed',
      description: 'Voice note is now Ctrl+Shift+Space (Alt+R removed). Notepad Ctrl+Shift+O, Drive backup Ctrl+Shift+U, Export Workspace Ctrl+Shift+E, BOQ tab step Ctrl+Alt+←/→. Alt+R, Alt+K and plain Alt+arrows are left to the browser and extensions.',
      conversationLog: 'App.tsx keydown handler remapped; shortcuts.ts reserved-combo comment; HelpGuide, NotepadFab and Ctrl+K action hints updated.',
      continuationPrompt: '',
    },
    {
      id: 'vh_330',
      version: '3.30',
      timestamp: '2026-10-19T18:35:00+10:00',
      title: 'Friendlier build versions',
      description: 'New builds start as a copy of the base quantities. The Builds bar shows each build\'s grand total and the difference from base. Build columns use one header row, quantities changed from base are highlighted with the per-row cost difference, and turned-off rows are dimmed.',
      conversationLog: 'CenterPanel: addVersion seeds itemQuantities from base; builds bar shows getVersionGrandTotal vs getGrandTotal; merged version header rows; version cells highlight changed qty + diff.',
      continuationPrompt: '',
    },
    {
      id: 'vh_332',
      version: '3.32',
      timestamp: '2026-10-20T14:50:00+10:00',
      title: 'Price a build from a different hardware',
      description: 'Each build version can now have its own prices and items. Select a build and click "Price <build>": choose a supplier quote to auto-apply its rates (rows not in the quote keep the base price), type any rate by hand, untick items to remove them, or add items only to that build. The Compare tab shows base vs build per category with savings or extra cost. The base build is never changed. The BOQ tour has a new "Price this build" step, the Efficiency tab flags build rows still on the base price and incomplete added items (with a button that opens the build\'s pricing), and Ctrl+K has a "Price active build" action.',
      conversationLog: 'BuildVersion gains itemRates, itemRateSources, supplierQuoteId/Name, removedItemIds, extraItems (BuildExtraItem). engine: getVersionItemRate/getVersionItemTotal/isRemovedInVersion; version subtotals include extras. lib/buildPricing.ts matches quote entries by material link then description+size. UI: BuildPricingDialog + BuildItemsTab + BuildCompareTab, opened from the Builds bar (CenterPanel, data-tour="build-pricing") or the wxp:open-build-pricing event (detail.buildId selects the build and switches to a BOQ tab). pageHelp: Builds bar body + "Price this build" tour step. efficiencyInsights: kind build-pricing (build-base-priced, build-bad-extras) with fix.buildId handled in IdeasButton. App.tsx QuickSearch action priceBuild.',
      continuationPrompt: '',
    },
    {
      id: 'vh_333',
      version: '3.33',
      timestamp: '2026-10-20T15:10:00+10:00',
      title: 'Clearer build version columns',
      description: 'Builds always start from the base: any item without its own build qty (including items added to the base later) now uses the base qty instead of 0. A warning under the Builds bar shows when a build is missing quantities, with "Fill from base" to copy only the missing ones (your changes are kept). Unchanged rows show "Same" instead of a cost difference, removed rows show a "Removed" badge, and each build column now has a Rate column, the supplier it is priced from, and its own Price button. Every build card in the Builds bar has its own "Price" button.',
      conversationLog: 'engine.getVersionItemQty(version, item) falls back to item.qty for missing keys; isQtyMissingInVersion added. CenterPanel: missingByBuild banner (data-tour="build-missing") + fillMissingFromBase; build cards with per-build Price (openPricingFor dispatches wxp:open-build-pricing); version header colSpan 3 with supplier badge + Price (data-tour="build-col-price"); Rate sub-column with Quote (success) / Manual (warning) dot; Total cell shows diff only when changed, else "Same"/"Removed". pageHelp BOQ tour updated.',
      continuationPrompt: '',
    },    {
      id: 'vh_334',
      version: '3.34',
      timestamp: '2026-10-20T16:20:00+10:00',
      title: 'Search jumps to the exact row + Priority search',
      description: 'Picking a Ctrl+K result now opens the right page, scrolls to that exact row and highlights it for about 3 seconds — BOQ items, materials (group opens automatically), price entries (shown on their material or quote), quotes, My Links, drawings and tax invoice lines. A new General / Priority switch in the search box lets you rank sections (BOQ, Price database, Materials, Quotes, My Links, Drawings, Invoices, Notes, Help): your #1 shows first in the brightest text, and each next section has its own colour and is a little dimmer. Your mode and order are remembered.',
      conversationLog: 'lib/focusRecord.ts: focusRecord(kind,id) dispatches wxp:focus-record, keeps a short-lived pending request for pages that mount late (useFocusRecord), and flashWhenReady polls [data-record-id]/[data-item-id] then adds .wxp-focus-flash (index.css). data-record-id added to material rows, quote cards, My Links rows, drawing cards/rows and invoice lines. PricingDatabaseTab switches page, MaterialsView expands the group + selects, QuotesView expands. App onGoPrices also opens the desktop prices panel. QuickSearch: SECTIONS/RANK_COLORS priority mode saved in localStorage (wxp_search_mode, wxp_search_priority).',
      continuationPrompt: '',
    },
    {
      id: 'vh_340',
      version: '3.40',
      timestamp: '2026-10-20T22:20:00+10:00',
      title: 'Stability fix in the Price Database',
      description: 'Fixed a crash risk in the Price Database: the Supplier Comparison table and the supplier reference popup could break the page when a material gained its first price or a second supplier. Both now update smoothly.',
      conversationLog: 'PricingDatabaseTab: SupplierComparison + SupplierRefPopup had early `return null` before useMemo (Rules of Hooks violation → "Rendered more hooks" crash). Moved the early returns below the hooks. Review pass: endpoints all wired with typed inputs, no dead buttons/placeholder text, internal auth has no fake gates; hard-coded gray/white colours are intentional print-paper previews.',
      continuationPrompt: '',
    },
    {
      id: 'vh_339',
      version: '3.39',
      timestamp: '2026-10-20T22:05:00+10:00',
      title: 'Clear build colours, fixed headings, Tab to build rates',
      description: 'Build columns: rows that differ from base get a clear blue tint and a solid blue left edge, changed numbers are bold, and totals show a green "−K x saved" or red "+K x" badge; base rows stay grey with a "Base" label. The estimate headings, builds bar and table column headers now stay put — only the item rows scroll, and the Category/Total bar stays at the bottom. Tab / Shift+Tab move Qty → Rate → next row in a build column; Enter on a Rate opens its link box. Supplier names show in full on hover.',
      conversationLog: 'CenterPanel: removed nested overflow-x wrapper (single flex-1 min-h-0 overflow-auto scroller so sticky thead works both axes), td.wxp-build-changed + border-l-primary (index.css, !important to beat row stripes/override-amber), solid thead th bg. cellNav.moveBuildCell via data-bcell/data-ver; used by QtyFormulaCell.move and BuildRateCell button onKeyDown.',
      continuationPrompt: '',
    },
    {
      id: 'vh_338',
      version: '3.38',
      timestamp: '2026-10-20T21:50:00+10:00',
      title: 'Changed build quantities are clearly marked',
      description: 'In build columns, a qty that differs from the base now shows in the accent colour with a small "• was 14" note underneath; unchanged quantities show a grey "Base" label — matching the Rate column. The heavy shaded cell background is gone.',
      conversationLog: 'CenterPanel version Qty td: qtyChanged flag, accent text via [&_[role=button]] selector, "was N" / "Base" sub-label; removed bg-primary/10 changed shading.',
      continuationPrompt: '',
    },
    {
      id: 'vh_337',
      version: '3.37',
      timestamp: '2026-10-20T21:45:00+10:00',
      title: 'Link single build rows to another supplier',
      description: 'Each row\'s Rate in a build column now has its own 🔗 link: pick any price from the database (any supplier), type a rate, or "Use base rate". Rows that follow the base show a grey "Base" label; linked rows show the supplier name with a green (quote) or amber (typed) dot, and the base rate in the tooltip. Editing Qty is now a compact in-cell box with a thin outline instead of the big blue glow. The Efficiency tab flags build rows linked to a price that was deleted.',
      conversationLog: 'BuildVersion.itemRateRefs; CenterPanel updateVersionRate + BuildRateCell.tsx (Popover search of priceDatabase, manual, reset). QtyFormulaCell table input uses .wxp-cell-input (index.css kills global outline + wrapper glow). BuildPricingDialog/buildPricing reset itemRateRefs; BuildItemsTab manual clears ref. efficiencyInsights build-stale-link.',
      continuationPrompt: '',
    },
    {
      id: 'vh_336',
      version: '3.36',
      timestamp: '2026-10-20T21:30:00+10:00',
      title: 'Search priority travels with backups + auto-arrange',
      description: 'Your Ctrl+K General/Priority mode and section order are now saved inside Export Workspace, JSON exports and Drive backups, and come back automatically on restore. In Priority mode every section shows its number — tap it and pick a new position; the chosen section moves there and all the others shift to fill in.',
      conversationLog: 'lib/searchPriority.ts (get/save/importSearchPriority + wxp:search-priority-changed). exportWorkspace adds searchPriority; all 3 App restore paths call importSearchPriority. QuickSearch: full ranked order chips with DropdownMenu moveTo(id,pos).',
      continuationPrompt: '',
    },
    {
      id: 'vh_335',
      version: '3.35',
      timestamp: '2026-10-20T21:20:00+10:00',
      title: 'Version History split into Builds and Exports',
      description: 'The Version History panel now has Builds / Exports / All tabs. Workspace exports show as "Workspace export" instead of looking like duplicate builds, entries that share a version are ordered by time, and "Latest build" always marks the newest real update.',
      conversationLog: 'VersionHistoryDrawer: isExport() (id vh_export_ or "WS61 Export" title), sortEntries by version then timestamp, Tabs builds/exports/all.',
      continuationPrompt: '',
    },

    {
      id: 'vh_331',
      version: '3.31',
      timestamp: '2026-10-19T18:50:00+10:00',
      title: 'Page Help Desk + guided tours',
      description: 'A Help button in the header (or F1) opens a Help Desk for the page you are on: step-by-step how-tos, what each button and column means, shortcuts and tips, a search box, and a Start tour button that spotlights the real parts of the page.',
      conversationLog: 'src/pageHelp.ts holds PAGE_HELP keyed by activeCategoryId (BOQ categories fall back to boq). PageHelpDesk.tsx: Sheet + spotlight Tour using [data-tour] selectors (top-tabs, builds, boq-table in CenterPanel). F1 in App.tsx keydown; Header onOpenPageHelp.',
      continuationPrompt: '',
    },
    {
      id: 'vh_328',
      version: '3.28',
      timestamp: '2026-10-19T05:30:00+10:00',
      title: 'Undo history list, text-only voice notes, visible build versions',
      description: 'Undo/Redo now has a ▾ list of recent changes with plain labels and times — click one to jump several steps at once — plus a Change History side panel (Edit menu, Ctrl+K). Voice notes no longer record audio: Alt+R turns speech into text, auto-corrects it for free (built-in tidy, plus Chrome on-device AI when available) and saves it straight into the Notepad, with Show original. A Builds bar with "+ Build version" now sits above every BOQ table, and build versions are in Ctrl+K and the Help Guide.',
      conversationLog: 'HistoryEntry gains label/at, set in pushHistory via describeChange (src/lib/historyLabel.ts); jumpToHistory in App.tsx. UndoHistory.tsx: UndoHistoryButtons (Header desktop + mobile) and UndoHistoryPanel. useVoiceNote is Web Speech only; src/lib/transcriptCleanup.ts tidyTranscript + window.LanguageModel. NoteItem gains rawText/cleanedBy. CenterPanel Builds bar + wxp:add-build-version event; QuickSearch onSelectVersion.',
      continuationPrompt: '',
    },
  ];
}
