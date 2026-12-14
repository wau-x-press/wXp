/**
 * ┌─────────────────────────────────────────────────────────────────────┐
 * │  ⚠️  MANDATORY: UPDATE THIS FILE WITH EVERY APP CHANGE  ⚠️        │
 * │                                                                     │
 * │  This Help Guide is the user's only reference for navigating the   │
 * │  app. Any time a feature is added, removed, or changed anywhere    │
 * │  in wXp, this file MUST be updated to reflect the change.          │
 * │                                                                     │
 * │  Last updated: 2026-12-11                                          │
 * └─────────────────────────────────────────────────────────────────────┘
 */

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Rocket, ClipboardList, Package, TreePine, Receipt,
  Printer, Keyboard, StickyNote, BarChart3,
  Settings, FileImage, Newspaper, Unlink, Lightbulb,
  ArrowRightLeft, Smartphone, CloudUpload, 
  Download, Upload, HardDrive, Shield, ChevronRight, Search, X,
  Wand2, Trophy, Ruler, HelpCircle } from 'lucide-react';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SHORTCUT_GROUPS } from '../shortcuts';
import { KeyCombo } from './ShortcutsGuide';

interface HelpGuideProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onOpenShortcuts?: () => void;
  /** Pre-fill the search box (used by Global Search → Help results) */
  initialQuery?: string;
}

/** Section titles — also indexed by Global Search (Ctrl+K). Keep in sync with the <Section> list below. */
export const HELP_TOPICS: { title: string; keywords: string }[] = [
  { title: 'Getting Started', keywords: 'new project open switch dashboard auto-save' },
  { title: 'Take-Off (measure the build)', keywords: 'take off takeoff quantity measure dimension paper rough estimate client approved elements walls studs roof slab stumps stairs waste mix concrete budget standard jack studs lintels link boq summary manual consumables nails screws sealant stump groups sloping site landing flights security door grille bars mesh joinery kitchen cabinets wardrobe vanity benchtop electrical downlight flood sensor plumbing fixture hot cold waste vent septic tank trench soakaway check review pack review notes re-link valley gutter downpipe edge beam blockwork sketchup import update price missing project folder client pack indicative estimate quote variation payment stages labour ceilings raked flat sill trimmer cripple' },
  { title: 'BOQ (Estimate)', keywords: 'add item edit delete reorder categories markup unlinked pricesuggest' },
  { title: 'Estimates ↔ Prices Workflow', keywords: 'import quote rebuild cross reference quick link' },
  { title: 'Materials', keywords: 'sizes aliases price entries' },
  { title: 'Prices Panel', keywords: 'quotes attention import update rates history comparison' },
  { title: 'Estimated Materials (Auto-calculated)', keywords: 'estimate missing size supplier auto calculated wand scale carton piece margin stale recalculate accept dismiss real quote flash' },
  { title: 'Prices → Attention Tab', keywords: 'unlinked incomplete unmatched similar recycle bin' },
  { title: 'Timber Tab', keywords: 'timber lengths cubic lineal' },
  { title: 'Business (jobs, clients, invoices)', keywords: 'business job client quote signed variation payment stage deposit invoice receipt payment owed overdue cost profit supplier gst numbering prefix csv accountant dashboard' },
  { title: 'Invoices', keywords: 'tax rent gst signature pdf' },
  { title: 'Drawings', keywords: 'register upload preview title block pdf' },
  { title: 'Print & PDF', keywords: 'print paper size sheets cover transmittal' },
  { title: 'Poster', keywords: 'poster images marketing' },
  { title: 'Notepad & Voice Notes', keywords: 'notes record voice transcript ctrl+shift+space shortcut fixed' },
  { title: 'Build Versions & Comparison', keywords: 'build version compare build 2 alternative quantities base hardware price' },
  { title: 'Final List (Best Price)', keywords: 'final list best price cheapest hardware supplier compare override overview showing estimate locked' },
  { title: 'Undo & Change History', keywords: 'undo redo history jump back steps restore point' },
  { title: 'Global Search', keywords: 'search ctrl+k find filter amounts files functions recent history' },
  { title: 'Backup & Restore', keywords: 'save file json export import archives rollover database restore merge newest deleted' },
  { title: "What's Included in Backups", keywords: 'backup contents save file' },
  { title: 'Project Settings', keywords: 'gst margins versions' },
  { title: 'Keyboard Shortcuts & Fast Entry', keywords: 'shortcuts tab enter keyboard' },
  { title: 'Qty formulas', keywords: 'formula link row excel' },
  { title: 'Mobile Navigation', keywords: 'mobile phone app view edit cards section page dropdown bottom bar menu overview prices package layout' },
  { title: 'Team Data Transfer', keywords: 'team handover share save file' },
];

const HelpCtx = createContext<{ query: string; expand: { v: boolean; n: number } }>({ query: '', expand: { v: false, n: 0 } });

/* ── tiny helpers ── */
function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  const { query, expand } = useContext(HelpCtx);
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState<boolean | null>(null);
  const [match, setMatch] = useState(true);
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setManual(null);
    if (!query) { setMatch(true); return; }
    const text = `${title} ${bodyRef.current?.textContent || ''}`.toLowerCase();
    setMatch(query.toLowerCase().split(/\s+/).filter(Boolean).every(w => text.includes(w)));
  }, [query, title]);
  useEffect(() => { if (expand.n) setOpen(expand.v); }, [expand]);
  const isOpen = manual ?? (query ? match : open);
  const toggle = () => (query ? setManual(!isOpen) : setOpen(!open));
  return (
    <div data-help-section className={`bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm ${query && !match ? 'hidden' : ''}`}>
      <button onClick={toggle} aria-expanded={isOpen}
        className="w-full flex items-center gap-2.5 px-4 md:px-5 py-3 text-left hover:bg-muted/40 transition-colors">
        <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center text-primary shrink-0">{icon}</div>
        <h4 className="flex-1 text-[13px] font-bold text-foreground tracking-wide uppercase">{title}</h4>
        <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-90' : ''}`} />
      </button>
      <div ref={bodyRef} className={`px-4 md:px-5 pb-5 md:pb-6 ${isOpen ? '' : 'hidden'}`}>{children}</div>
    </div>
  );
}

/** Paint matches using the CSS Custom Highlight API (no DOM changes). */
function useHighlight(root: React.RefObject<HTMLElement>, query: string, deps: unknown[]) {
  useEffect(() => {
    const css = (window as any).CSS;
    const HL = (window as any).Highlight;
    if (!css?.highlights || !HL) return;
    const t = setTimeout(() => {
      css.highlights.delete('help-search');
      const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 1);
      if (!words.length || !root.current) return;
      const ranges: Range[] = [];
      const walker = document.createTreeWalker(root.current, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = (n.textContent || '').toLowerCase();
        for (const w of words) {
          let i = text.indexOf(w);
          while (i !== -1) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + w.length); ranges.push(r); i = text.indexOf(w, i + w.length); }
        }
      }
      css.highlights.set('help-search', new HL(...ranges));
    }, 60);
    return () => { clearTimeout(t); css.highlights.delete('help-search'); };
  }, [query, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}

const R = ({ l, d }: { l: string; d: string }) => (
  <div className="grid grid-cols-[80px_1fr] min-[360px]:grid-cols-[100px_1fr] gap-1.5 text-xs leading-relaxed py-[3px]">
    <span className="text-muted-foreground font-medium truncate">{l}</span>
    <span>{d}</span>
  </div>
);
const Tip = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[11px] text-warning flex items-start gap-1.5 mt-1.5 mb-1">
    <Lightbulb size={12} className="shrink-0 mt-px" /> <span>{children}</span>
  </p>
);
const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <div className="flex items-start gap-2.5 py-1">
    <span className="shrink-0 w-5 h-5 rounded-full bg-primary/15 text-primary text-[10px] font-bold flex items-center justify-center mt-0.5">{n}</span>
    <span className="text-xs leading-relaxed">{children}</span>
  </div>
);
const Sub = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs text-muted-foreground mb-1.5 leading-relaxed">{children}</p>
);

/* What's New — newest first. One short line each. Add a line with every update. */
const WHATS_NEW: { v: string; items: string[] }[] = [
  { v: '6.4.0', items: [
    'Update from SketchUp keeps your typed quantity when a part changes size, and lets you take the model\'s figure instead. Typed rows that leave the model are kept and marked Not in model. You see Added, Updated, Not in model and Removed first; a file from another model must be confirmed.',
    'A new size gets its own BOQ row. Tick the box to carry the old rate across; it is never copied by itself.',
    'Summary & BOQ: group By ASMM trade or By element. Imported ceiling rows show thickness, sheet count and batten grid.',
    'Business jobs: choose the job folder (when its name differs from the project) and Update from SketchUp from the job. New SketchUp pictures go into the client pack on update. Imports show a spinner.',
  ] },
  { v: '6.3.0', items: [
    'New Business page (More ▾ ▸ Business; phone: Publish ▸ Business): clients and suppliers, a job for each project from enquiry to closed, numbered rough estimates, quotes, variations, invoices and receipts (prefix + year + 001), payment stages that raise their own invoices, payments with receipts, costs against the BOQ trades with profit, GST (off by default), and a dashboard of jobs by stage, quotes awaiting reply, money owed and bills due out. CSV export for your accountant. Kept on this device and in your save file only.',
    'Take-Off ▸ Client & quote: Next no. gives the quote the next Business number and moves the job to Quoted; ticking Signed marks the job signed with the quoted price and adds your payment stages.',
  ] },
  { v: '6.2.0', items: [
    'Take-Off ▸ Update from SketchUp: brings in everything measured in your SketchUp model (wXp Building Library ▸ Take-off ▸ Export to wXp) as one "From SketchUp" element. Updating again changes only what came from SketchUp: rows you added are never removed and a quantity you changed keeps your figure. An amber dot on the button means the project folder has a newer file.',
    'Price missing: new BOQ rows with no price get an entry under Prices ▸ Price missing. Type the rate once and every row that uses it follows.',
    'Project folders: each project gets its own folder in your wXp folder ▸ Projects (sketchup, views, cad, packages). If the wXp folder was moved or renamed, wXp tells you and asks you to pick it again; nothing in the app is lost.',
    'Rough estimate: Price from Quick answers or the Measured model (SketchUp), and an Include labour switch.',
    'New step 5 Client & quote: the indicative estimate for the client (trade totals with plan, 4 elevations and 2 perspectives, marked "not a quote"), the formal quote (scope, included / not included, validity, payment stages, signatures) and numbered variations. Make PDF saves into the project folder ▸ packages.',
    'New Take-Off items: Ceilings (per room), flat or raked to follow the roof, with battens, lining and cornice; and opening framing on Walls (sill trimmers and cripple studs).',
  ] },
  { v: '6.1.2', items: [
    'Hover help now shows once (the plain browser tip no longer appears on top of it), and every Take-Off field, table column and heading has its own help sentence. Rest the pointer on any of them for half a second.',
  ] },
  { v: '6.1.1', items: [
    'Windows app: File ▸ Switch to wXp Beta restarts the same wXp with the newest test version (downloaded once, about 5 MB, then works offline). Beta keeps its own projects, database and wXp folder, so testing never touches your real data. File ▸ Back to normal wXp returns; Check for updates in Beta fetches newer betas. Nothing extra to install.',
  ] },
  { v: '6.1.0', items: [
    'Take-Off is ready for a real house. Stumps come in groups (main floor, verandah, balcony, roof posts), each with its own layout, length, size, material and pad; a grid or a typed count for stumps that are not on a grid; and a sloping site gives every row its own stump length.',
    'Stairs: Flights splits the rise between landings (with posts, bearers, joists and decking, or a concrete landing), and "Stairs in: Auto" picks concrete on a slab job and timber on stumps. Concrete stairs get steel balusters and tiled treads with nosing.',
    'Doors and windows: every row picks its wall from a list and has its own frame, lock, security (security door, steel grille, bars, security mesh), flyscreen, glazing, closer and viewer. Blockwork walls deduct the doors and windows in them and get a lintel over each.',
    'The edge beam can follow a slab\'s perimeter (type the perimeter for L-shaped slabs). Roof valleys are worked out from the span and pitch. Gutters get stop ends, corners, joiners and outlets; downpipes get bends and clips; floors get edge joists and framing anchors; decks get a steel or timber balustrade.',
    'Walls: each wall run can have its own height, lining and cladding.',
    'Consumables (nails, screws, adhesive, sealant, tape, tie wire, blades…) are worked out from every element and show as "consumable" lines. Switch them off per element or per trade, and change the pack rates, in Settings.',
    'New elements: Joinery (kitchen units, benchtops with sink and tap cut-outs, wardrobes, vanities, linen and shelving, with board sheets, edging, hinges, runners, handles and rails) and Septic (plastic, precast, cast-on-site or blockwork tank, with an absorption trench or soakaway).',
    'Electrical: every fitting by room and type (downlights, pendants, battens, tubes, wall, spot and flood lights with or without sensors, fans, switches, power points, stove, hot water and air-con circuits, TV/data), with measured cable runs.',
    'Plumbing: every fixture its own row with bowls, taps, mounting, trap and waste size, and measured cold, hot and waste runs down to the main drain, plus vents, valves, fittings and clips. Hot and cold water are shown apart.',
    'Take-Off headings follow the standard trade order (ASMM), with Joinery and Drainage as their own trades. Tables have one shared row editor: More options per row, copy a row, Add row copies the last one, and cards on the phone.',
    'New step 4 Check: a Project Check of the take-off, its BOQ links and the BOQ (with Open and Re-link buttons), a review pack to copy for any AI or reviewer (names hidden), and review notes you paste back and tick off. Adding a second Painting now warns you.',
  ] },
  { v: '6.0.2', items: [
    'Notepad: fixed notes being copied again every time a saved database was read (it could pile up to hundreds of repeats). A "Merge duplicates" line appears at the bottom of the Notepad when repeats exist; it asks first, keeps the oldest of each and never touches different notes. The list now shows 50 at a time, so a long list stays fast.',
    'Signature: a signature drawn on a computer or a wide pad is no longer saved sideways. An already-saved sideways one can be turned with "Turn signature a quarter turn".',
    'Light theme: locked BOQ rows are readable. Backup reminder is one slim line (Later / Export / Back up). 3D Draft Preview and Replace buttons no longer overlap on a phone. Cover page View/Edit switch fits. Drawing Register subtitle is readable in the dark theme.',
    'All pop-ups follow your Look: toasts (short messages) and dialogs use the theme colours, rounded corners, a coloured edge by kind and matching icons, in Light too.',
    'Preferences (the palette button, formerly Look settings): now also holds Help (hover help delay: Off / Quick / Normal / Slow) and Windows (edge snapping on or off), with Reset. Every new setting goes here from now on.',
    'Hover help: rest the pointer on a button or heading for about half a second and a small card explains it. Computer only.',
    'Wallpaper: your own picture is kept as it is (full quality); only a file over 12 MB is reduced, to 4K.',
  ] },
  { v: '6.0.1', items: [
    'Smoother windows: while you drag a window it slides as one piece, and while you resize, an outline shows the new size. The pages inside (3D, drawings, BOQ) redraw once when you let go, so snapping no longer freezes the app.',
    'The old "Save Zite images into wXp" item is gone from the File menu. If a project still has pictures from the old Zite app, the Overview\'s What\'s left list shows a Fix button for them.',
    'Take-Off in a half-width window: the step row wraps, so Add element and Calc / Split / Print are never hidden off the edge. Measured counts show whole numbers (107 no, not 107.143 no).',
    'More kit-home finishes in the Take-Off: Plywood 19 mm flooring, Plywood 7 mm wall and ceiling linings, Shiplap (TGVJ) cladding, and Laminate (clip-lock) room floors with underlay.',
    'Released as the Windows app (.exe) and the main web app: the installed wXp updates itself to 6.0.1.',
  ] },
  { v: '6.0.0', items: [
    'New look: dark teal with rounded cards and big, clear numbers. Look settings (palette button top right, or View ▸ Look settings) change the theme (Dark teal, Light for bright sun, High contrast, Classic), accent colour, text size, table spacing and the desk wallpaper — your own picture too, with dim and blur. Kept on this device only.',
    'Free floating windows (computer): drag a title bar to move a window, drag any edge or corner to resize it. Drop it on the left or right edge to snap it to that half (corner = quarter, top = fill). Windows side by side share their border — drag it and both resize.',
    'Side by side in one click: dock ▸ Side by side ▸ Take-Off + BOQ, 3D Draft + Drawings, Drawings + Take-Off or BOQ + Prices. Or use a window\'s snap button ▸ Open beside this one. Up to three page windows at once; the one you clicked last follows the tabs and search.',
    'Reset view (top bar, dock bar, View menu or Ctrl+Alt+0): every window back in place, extra windows / Prices / Notes / Calc closed, panels folded back, zoom 100 %, pages scrolled to the top.',
    'Fewer things at once: the five daily pages sit up front (BOQ ▾, Take-Off, Drawings, 3D Draft, Prices); cover, timber, compare, dashboard, invoices, poster and photo ID are under More ▾. BOQ tools you need now and then are under ⋯ Tools.',
    'Project Overview: every total says which estimate it is — BOQ total (Final List, Base or a build), Rough estimate and Take-off materials — plus What\'s left (rows with no rate, take-off rows not in the BOQ, take-off items with no price…) with a button that takes you there, a priced-rows ring and cost per category.',
    'Take-Off: stumps, verandah posts, rafters, stair stringers, handrails and lintels are now ordered one stock length per piece (they are never joined), not total metres ÷ stock length. Wall studs keep the v26f sheet method.',
    'Faster start-up: the Version History text now loads only when you open it.',
  ] },
  { v: '5.8.0', items: [
    'Windows like FL Studio (computer): Project Overview, Work (the page you are on — BOQ, Take-Off, Drawings…) and Price Database each have a title bar with − minimise, ▢ maximise / restore and ✕ close. Double-click a title bar to maximise or restore.',
    'New dock bar along the bottom: Overview, BOQ, Take-Off, Drawings, Prices, Notes and Calc. Lit = open, a glowing dot = minimised, grey = closed. Click to open, restore or minimise.',
    'Notes and Calc have a minimise button too. wXp remembers your windows on this computer (desktop and laptop sizes separately); they never go in a save file. Reset layout (top bar) puts everything back.',
    'The phone layout is unchanged. The App basics tour now shows the windows, minimise, maximise and the dock bar.',
  ] },
  { v: '5.7.0', items: [
    'Page tours rebuilt: Page help ▸ Start tour of this page dims the screen, rings the part being explained with a pulsing light and points an arrow at it. Next / Back (or the ← → keys) step through.',
    'Every page now has a tour, including the Take-Off (its 3 steps, Settings, the fold buttons and the Workings). The tour opens whatever it needs by itself: the right Take-Off step, a folded panel, the phone\'s Overview tab.',
    'Tours work on the phone too, and skip parts you do not have yet (for example row tips when a category is empty). Panels a tour opened fold back when it ends.',
    'Every tour is checked automatically on a computer, a laptop and a phone before each update, so a step can no longer point at nothing.',
  ] },
  { v: '5.6.0', items: [
    'Take-Off is clearer: the steps are numbered 1 Rough estimate › 2 Measure › 3 Summary & BOQ, with Settings as its own button. Calc, Split and Print sit on the same row, so there is one row of buttons fewer.',
    'Panels fold away like FL Studio: fold the element list to a thin strip for more room, and fold the Workings or any Settings group. wXp remembers what you folded on this device.',
    'Workings now read like real dimension paper, with Times, Dimensions, Quantity and Description headings. Settings constants are in groups (Concrete, Timber, Roofing, Blockwork, Linings, Services), and a dot marks any value you changed.',
  ] },
  { v: '5.5.2', items: [
    'BOQ rows that come from the take-off show a small ruler mark next to the item number.',
    'Take-off rows go into the right BOQ part: roof framing into Roofing, floor framing, stairs and decks into Foundation.',
    'Save files no longer change the computer/phone layout. Some pages (Take-Off, Dashboard, Invoices, Poster…) now load the first time you open them, so wXp starts a little faster.',
  ] },
  { v: '5.5.1', items: [
    'The web address now opens a start page with two buttons: Open wXp, or Test version (beta). It opens wXp by itself after 5 seconds.',
  ] },
  { v: '5.5.0', items: [
    'New Take-Off page (Estimate ▸ Take-Off): Rough estimate for the client, then the full take-off from ground to handover, measured like dimension paper.',
    'Summary & BOQ: waste % per trade, rounded up to stock lengths, sheets and bags. Add rows to the BOQ and they follow the take-off; type over a quantity to override it.',
    'Settings: budget or standard (up to code) concrete mixes, trimmer/jack studs, lintels and every constant. The old automatic quantity guesser is gone.',
  ] },
  { v: '5.4.0', items: [
    'Phone works like an app: View | Edit switch on every page, big BOQ cards with − / + quantity in Edit, Section ▾ and Page ▾ drop-downs, and a bottom bar (Overview · Work · Prices · Package · Menu).',
  ] },
  { v: '5.3.1', items: [
    'Phone laid out like the computer: same menu bar, same section tabs, Overview on the left edge, Prices on the right edge.',
  ] },
  { v: '5.3.0', items: [
    'Tidy-up: removed the 💡 Smart Assistant (Ideas + Efficiency), Export Workspace, Print Package (All), Import projects only, Snapshots and the Change History panel. They will be rebuilt properly later.',
    'Ctrl+Shift+E now exports the JSON save file. Final Package replaces Print Package.',
  ] },
  { v: '5.2.2', items: [
    'Phone toolbar buttons no longer overlap; backup messages say wXp folder instead of Drive.',
  ] },
  { v: '5.2.1', items: [
    'Phone, laptop or desktop layout is picked automatically for each screen; change it under View.',
    'Free web version on GitHub Pages: /app/ is the released version, /beta/ is a test version with its own separate data.',
  ] },
  { v: '5.2', items: [
    'Rollover database: restoring a file only adds; newer prices win; things you delete stay deleted.',
    'Backups are now small save files: your projects and database, without the app\'s own history.',
  ] },
  { v: '5.1', items: [
    'Windows app (.exe) with automatic updates, a start-up password, and an empty app for new users.',
  ] },
  { v: '3.47', items: [
    'Estimated tab in Prices: tap the wand on any price to work out a missing size or supplier.',
    'Pick single piece or full carton, an optional safety margin, and see the maths step by step.',
    'Estimates show an AUTO badge and flash when a real quote matches — tap Accept or Dismiss.',
  ] },
  { v: '3.29', items: [
    'New shortcuts that don\'t clash with Chrome or extensions: voice note Ctrl+Shift+Space, Notepad Ctrl+Shift+O, backup Ctrl+Shift+U, export Ctrl+Shift+E, BOQ tabs Ctrl+Alt+←/→.',
  ] },
  { v: '3.28', items: [
    'Undo ▾ list and Change History panel — jump back several steps at once.',
    'Voice notes are now text only and auto-corrected (free).',
    '"+ Build version" button above the BOQ table, and in Ctrl+K.',
  ] },
  { v: '3.27', items: [
    'Voice notes: tap Record (or Ctrl+Shift+Space) to log a fix, tap again to save.',
    'Help Guide: search box, folding sections, Expand / Collapse all.',
    'Ctrl+K searches everything, with filter chips and amount search.',
  ] },
  { v: '3.26', items: [
    'Qty formulas: type =2*3 or =[3.1]*4+7 in Qty.',
    'Press @ in Qty to link another row.',
    'Linked quantities update by themselves.',
    'ƒ shows a formula. Hover it to see the maths.',
  ] },
  { v: '3.25', items: ['Keyboard Shortcuts guide (press ?).'] },
  { v: '3.24', items: ['Fast entry: Ctrl+Enter adds a row, Tab moves across cells.'] },
  { v: '3.23', items: ['New Cover Page designs.'] },
  { v: '3.22', items: ['Materials List review copy for printing.'] },
  { v: '3.21', items: ['My Links: save other names for a material.'] },
  { v: '3.20', items: ['Faster rate linking with Keep / Change.'] },
  { v: '3.19', items: ['💡 Ideas button and Efficiency checks.'] },
  { v: '3.18', items: ['Each size has its own rate.'] },
  { v: '3.17', items: ['Saved descriptions remember their rate.'] },
  { v: '3.15', items: ['Zoom to area in drawings. Ctrl+K quick search.'] },
  { v: '3.14', items: ['New Drawing Register.'] },
];

function WhatsNew() {
  return (
    <div className="p-3 md:p-4 space-y-3">
      {WHATS_NEW.map(g => (
        <div key={g.v} className="bg-card border border-border/50 rounded-xl px-4 py-3">
          <div className="text-[11px] font-bold text-primary mb-1.5">v{g.v}</div>
          <ul className="space-y-1">
            {g.items.map((t, i) => <li key={i} className="text-xs flex gap-2"><span className="text-primary">•</span>{t}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function HelpGuide({ open, onOpenChange, onOpenShortcuts, initialQuery }: HelpGuideProps) {
  const [tab, setTab] = useState<'guide' | 'new'>('guide');
  const [query, setQuery] = useState('');
  const [expand, setExpand] = useState({ v: false, n: 0 });
  const [noResults, setNoResults] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { setQuery(initialQuery || ''); if (initialQuery) setTab('guide'); } }, [open, initialQuery]);
  useHighlight(listRef, query, [tab, open, expand]);
  useEffect(() => {
    const t = setTimeout(() => {
      const el = listRef.current;
      setNoResults(!!query && !!el && !el.querySelector('[data-help-section]:not(.hidden)'));
    }, 30);
    return () => clearTimeout(t);
  }, [query, tab]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-hidden flex flex-col p-0">
        <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            📖 wXp Help Guide
          </DialogTitle>
          <div className="relative mt-2">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} autoFocus
              onChange={e => { setQuery(e.target.value); if (e.target.value) setTab('guide'); }}
              placeholder="Search help — e.g. voice note, backup, formula…"
              className="w-full h-8 rounded-md border border-input bg-background pl-8 pr-8 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring" />
            {query && (
              <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 mt-2">
            {([['guide', 'Guide'], ['new', "What's New"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)}
                className={`px-3 h-7 rounded-md text-xs font-medium transition-colors ${tab === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{l}</button>
            ))}
            {tab === 'guide' && !query && (
              <div className="ml-auto flex gap-1">
                <button onClick={() => setExpand(e => ({ v: true, n: e.n + 1 }))} className="px-2 h-7 rounded-md text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground">Expand all</button>
                <button onClick={() => setExpand(e => ({ v: false, n: e.n + 1 }))} className="px-2 h-7 rounded-md text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground">Collapse all</button>
              </div>
            )}
          </div>
        </DialogHeader>

        <div ref={listRef} className="flex-1 overflow-y-auto min-h-0">
          {tab === 'new' ? <WhatsNew /> : (
          <HelpCtx.Provider value={{ query: query.trim(), expand }}>
          <div className="p-3 md:p-4 space-y-2.5">
            {noResults && (
              <div className="text-center py-10 text-xs text-muted-foreground">
                No help topics match “{query}”. Try a shorter word.
              </div>
            )}

            {/* ── Windows ── */}
            <Section icon={<HelpCircle className="w-4 h-4" />} title="Windows, side by side & Reset view">
              <Sub>v6.0.0: on a computer every part of the app is a free floating window.</Sub>
              <Step n={1}><strong>Move</strong>: drag a window by its title bar. <strong>Resize</strong>: drag any edge or corner.</Step>
              <Step n={2}><strong>Snap</strong>: drop a window on the left or right edge of the screen and it fills that half; a corner gives a quarter, the top fills the app. The window that was there moves to the other half, so two pages end up side by side.</Step>
              <Step n={3}><strong>Side by side</strong> (dock bar): Take-Off + BOQ, 3D Draft + Drawings, Drawings + Take-Off, BOQ + Prices. Or a window's snap button ▸ <strong>Open beside this one</strong>.</Step>
              <Step n={4}><strong>Reset view</strong> (top bar, dock bar or Ctrl+Alt+0) puts every window back, closes the extras, folds panels back and sets zoom to 100 %.</Step>
              <R l="Shared border" d="Two windows that touch share their border: drag it and both resize together." />
              <R l="Which window follows the tabs" d="The page window you clicked last (it has a teal edge). Tabs, search and the dock change its page; the other windows keep theirs." />
              <R l="Title bar buttons" d="Snap ◫ · − minimise to the dock bar · ▢ maximise / restore · ✕ close. Double-click a title bar to maximise or restore." />
              <R l="Dock bar" d="Overview · BOQ · Take-Off · Drawings · 3D Draft · Prices · Notes · Calc. Lit = open, glowing dot = minimised, grey = closed. Shift-click a page to open it beside the one you are in." />
              <R l="Remembered" d="Your window layout is kept on this computer, separately for desktop and laptop sizes. It never goes in a save file." />
              <Tip>The phone keeps its Section / Page drop-downs and bottom bar. Reset view and Look settings are under Menu ▸ View.</Tip>
            </Section>

            {/* ── Look settings ── */}
            <Section icon={<HelpCircle className="w-4 h-4" />} title="Look settings">
              <Sub>v6.0.0: make wXp look the way you like, on this device.</Sub>
              <Step n={1}>Click the <strong>palette</strong> button (top right) or <strong>View ▸ Look settings</strong>. On a phone: <strong>Menu ▸ View ▸ Look settings</strong>.</Step>
              <Step n={2}>Pick a <strong>theme</strong>: Dark teal (the new look), Light (best in bright sun on site), High contrast or Classic (the look before v6.0).</Step>
              <Step n={3}>Pick an <strong>accent colour</strong>, a <strong>text size</strong> (S–XL) and <strong>table spacing</strong> (compact, normal, roomy).</Step>
              <Step n={4}><strong>Desk wallpaper</strong>: Glow, Aurora, Blueprint, Plain or your own picture. <strong>Dim</strong> and <strong>Blur</strong> keep it calm behind the windows.</Step>
              <R l="Kept on this device" d="Look settings never go in a save file. Default look puts everything back." />
            </Section>

            {/* ── Project Overview ── */}
            <Section icon={<HelpCircle className="w-4 h-4" />} title="Project Overview — the three totals">
              <Sub>v6.0.0: every total says which estimate it is.</Sub>
              <R l="BOQ total" d="The BOQ, with labour, freight and contingency from your Cost Toggles. The box under it picks Final List (best price), Base estimate or a build." />
              <R l="Rough estimate" d="Take-Off step 1: a budget price from a few answers, before the client approves." />
              <R l="Take-off materials" d="The measured take-off elements priced from the database — materials only, before labour." />
              <R l="What's left" d="Open jobs with a button that takes you there: project details, rough estimate, client approval, take-off rows not in the BOQ yet, items with no price, rows with no rate or no supplier quote." />
            </Section>

            {/* ── Page help & tours ── */}
            <Section icon={<HelpCircle className="w-4 h-4" />} title="Page help & tours">
              <Sub>v5.7.0: every page has its own help and a guided tour.</Sub>
              <Step n={1}>Press <strong>F1</strong> or <strong>Page help</strong> (top right). On a phone: <strong>Menu ▸ Help for this page</strong>.</Step>
              <Step n={2}><strong>Start tour of this page</strong> walks you round the page. The screen goes dark except the part being explained, which has a pulsing ring and an arrow pointing at it.</Step>
              <Step n={3}>Press <strong>Next</strong> / <strong>Back</strong> (or the → ← keys). <strong>Esc</strong> or ✕ closes the tour.</Step>
              <R l="App basics tour" d="The parts that are the same on every page: sections, search, notes, undo, Final Package, Overview and Prices." />
              <R l="Quick show" d="In the help panel, tap any part under Quick show to jump straight to that step of the tour." />
              <R l="Opens things for you" d="If a part is inside a folded panel, another Take-Off step or the phone's Overview tab, the tour opens it first. Panels it opened fold back when the tour ends." />
              <R l="Skipped parts" d="Parts that need something you have not made yet (a BOQ row, a build, a take-off element, a drawing) are skipped, and the help says what they need." />
              <Tip>The tours are tested on a computer, a laptop and a phone before every update.</Tip>
            </Section>

            {/* ── Getting Started ── */}
            <Section icon={<Rocket className="w-4 h-4" />} title="Getting Started">
              <R l="New project" d="Tap + New in the Projects dialog. Enter a name, client, and location." />
              <R l="Open project" d="Open the Projects dialog and tap a project card, or use the search bar to find one." />
              <R l="Switch project" d="Tap the project name in the header to open your projects list." />
              <R l="Dashboard" d="Tap the Dashboard icon in the header to see a summary of all your project numbers." />
              <Tip>Your work is auto-saved to your browser as you go — no need to manually save every time.</Tip>
            </Section>

            {/* ── BOQ ── */}
            <Section icon={<Ruler className="w-4 h-4" />} title="Take-Off (measure the build)">
              <Sub>v5.6.0: Estimate ▸ Take-Off measures the whole job in build order, from site clearing and excavation to clean-up before handover, and drives the BOQ quantities.</Sub>
              <Step n={1}><strong>Rough estimate</strong>: answer a few questions (size, floor, roof, doors and windows, services, verandah, fence). The rough price comes from your price database plus your Cost Toggles.</Step>
              <Step n={2}>When the client agrees, tap <strong>Client approved — start the take-off</strong>. The same answers become a full set of elements.</Step>
              <Step n={3}><strong>2 Measure</strong>: pick an element on the left (slab, stumps, walls, doors and windows, each roof section, stairs, plumbing, electrical…) and change its measurements. Use <strong>Add element</strong> for more: every foundation type, floor, stair and roof shape, as many as the building has. <strong>Manual take-off lines</strong> covers anything else.</Step>
              <Step n={4}>Under each element, <strong>Workings</strong> shows the maths like dimension paper, under the headings Times, Dimensions, Quantity and Description. Deductions (ddt) are in red, and each item's total is in blue on its top line.</Step>
              <Step n={5}><strong>3 Summary &amp; BOQ</strong>: every material added up, waste % added, then rounded up to what you buy (lengths, sheets, bags, rolls). Tap <strong>Add to BOQ</strong> (one row or all).</Step>
              <R l="Ruler mark" d="A small ruler next to a BOQ item number means its quantity comes from the take-off. Roof framing lands in Roofing; floor framing, stairs and decks in Foundation; wall framing in Walling." />
              <R l="Linked rows" d="BOQ rows added from the take-off follow it: change a wall and the studs, plates, sheets and paint change by themselves. Type a quantity in the BOQ to override it; the take-off figure is shown in the hint." />
              <R l="Settings" d="Budget mix (your own lowest-cost ratios) or Standard mix (normal 1:2:4 structural, engineer to confirm), each use can be changed. Mixed on site (cement bags, sand, aggregate) or ready-mixed (m³). Trimmer/jack studs and lintels on or off. Waste % per trade. Every constant (stud spacing, sheet size, bag size…) can be changed: the constants are in groups that start folded, and a dot marks any value that is not the default." />
              <R l="Fold panels" d="The ⇤ button at the top of the element list folds it into a thin strip on the left; click the strip to open it again. The − on Workings and on each Settings group folds it away, and + opens it. wXp remembers this on each device." />
              <R l="On / off" d="The switch beside each element leaves it out without deleting it, e.g. to price an option." />
              <R l="Prices" d="New rows are priced from your price database: timber by size and stock length (75×50 × 3 m finds the 75 × 50 / 3.0 m price, cheapest first), other items by name and size. Box prices are not used for single pieces, and clips or sealant are never taken for the main item. Rows with no price show it; link them in the BOQ like any other row or add a quote." />
              <R l="Info lines" d="Roof areas, concrete volumes and truss counts are shown for checking but are not added to the BOQ." />
              <Step n={6}><strong>4 Check</strong> (v6.1.0): Project Check lists what to fix (red), check (amber) and notes (grey), with <strong>Open</strong> to jump to the element and <strong>Re-link</strong> for BOQ rows whose take-off item has gone (their quantity is 0 until re-linked). <strong>Copy review pack</strong> copies the whole job as plain text; paste the suggestions you get back into <strong>Review notes</strong>.</Step>
              <R l="Rows (v6.1.0)" d="Tables have one row per item, each with its own choices. More (on the row) opens the rest. The copy button repeats a row; Add row copies the last one. On the phone each row is a card." />
              <R l="Stump groups" d="One row per group: Grid works the stumps out from the floor size and spacings, Count takes a number you type (off-grid). Length is the whole stump including the part in the pad; a High side length makes a sloping site, each row getting its own length. Stock length 0 picks the shortest stock length that fits the tallest stump; every stump is cut whole." />
              <R l="Stairs" d="Risers = rise per flight ÷ max riser, rounded up; treads = risers − 1; stringer = √(rise² + run²) + 0.3 m. Flights = 2 or more adds landings (rise shared evenly). Auto follows the foundation (slab, no stumps = concrete)." />
              <R l="Doors & windows" d="Each row picks its wall (blank = the schedule's wall, else the first Walls or Blockwork element). Default security = bars on windows when 'Security bars' is on; doors none. Lock Auto = deadlock outside, passage set inside." />
              <R l="Consumables" d="Worked out from the element's own lines, e.g. lining nails 1 pack per 25 m² of sheets, tie wire 1 roll per 100 m of bar, roof sealant 1 per 40 m² of roof. Settings ▸ Consumables changes the rates or turns a trade off; the element's Consumables switch turns them off for that element." />
              <R l="Plumbing runs" d="Cold, hot and waste runs are per fixture; 0 uses the allowance in Settings (water 6 m, hot 5 m, waste 4 m). Fittings come from the runs: 2 elbows + 1 tee per connection, a joiner per stock length, a clip every 1 m." />
              <R l="Electrical" d="Cable per point = the run you type, else the allowance (8 m). Switches are added automatically (1 per 2 switched lights) when no switch rows are listed. Circuits: 1 per 10 lighting points, 1 per 8 power points, 1 per stove / hot water / air-con." />
              <Step n={7}><strong>Update from SketchUp</strong> (v6.2.0, button on the step row): reads the take-off file the wXp SketchUp extension writes into the project folder (Projects ▸ project ▸ sketchup), or a file you pick. It shows what is added, updated, not in model and removed before anything changes. Everything goes into one element, "From SketchUp".</Step>
              <R l="Size changes" d="Rows are matched by the SketchUp part, not the size, so a changed size updates the same row. Where you had typed a quantity you choose: keep yours or use the model. When two sizes could be either, wXp does not guess: your row stays, marked Not in model." />
              <R l="Rates on a new size" d="A new size is a new BOQ row. The old rate is offered beside it and used only if you tick it." />
              <R l="By element / By trade" d="The switch at the top of Summary & BOQ only regroups the view. In By element, a line shared by two parts shows each part's measured share; the order quantity is for the whole line." />
              <R l="Never removed" d="Rows you add in the From SketchUp element, all your other elements and all BOQ rows are never removed by an update. Change a SketchUp quantity and your figure is kept next time (the new SketchUp figure is shown). A part deleted in SketchUp drops from the element (unless you had typed its quantity: then it stays, marked Not in model, until you delete it); its BOQ row stays." />
              <R l="Price missing" d="Items that find no price are added to Prices ▸ Price missing. Type the rate there once; every BOQ row using it follows." />
              <R l="Project folder" d="Create project folder (in the SketchUp window) makes Projects ▸ project with sketchup, views, cad and packages. In SketchUp, set the same folder once (wXp panel ▸ Take-off ▸ Set project folder). If the folder is named differently, pick it under Job folder (in this window or on the Business job)." />
              <R l="Price from / labour" d="Step 1 can price the Quick answers or the Measured model. Include labour adds the Cost Toggles labour % for this rough price." />
              <Step n={8}><strong>5 Client &amp; quote</strong>: 1 Indicative estimate (client pack: trade totals and pictures, not a quote) → 2 Quote (from the BOQ, signed before work starts) → 3 Variations (each signed before the work is done). <strong>Make PDF</strong> saves to the project folder ▸ packages with the next revision letter.</Step>
              <R l="Ceilings (per room)" d="Flat, or Raked to follow the roof slope (measured on the slope). Lining sheets, battens at your spacing, and cornice round each room. Use it when the roof section's ceiling is None." />
              <Tip>Your own rows in the BOQ are never touched. Rows you added before v5.5 keep their quantity until you link them to the take-off.</Tip>
            </Section>

            <Section icon={<ClipboardList className="w-4 h-4" />} title="BOQ (Estimate)">
              <R l="Add item" d="Tap the + button at the bottom of the list, or press Ctrl+Enter." />
              <R l="Edit cell" d="Tap any cell to edit it — descriptions, quantities, units, and rates are all editable." />
              <R l="Delete item" d="Tap the ⋮ menu on any row, then choose Delete." />
              <R l="Reorder" d="Drag the grip handle on the left side of each row to rearrange items." />
              <R l="Categories" d="Items are grouped into category tabs. Tap a tab to switch between them." />
              <R l="Mark-up %" d="You can set a mark-up percentage per item — it's reflected in the totals automatically." />
              <R l="Unlinked ⚠️" d="An orange warning badge means no matching material was found. Use Quick Link to fix it." />
              <R l="PriceSuggest" d="Start typing a description and matching materials will appear as suggestions." />
              <Tip>Selecting a suggestion auto-links the item and fills in the rate for you.</Tip>
            </Section>

            {/* ── BOQ ↔ Prices Workflow ── */}
            <Section icon={<ArrowRightLeft className="w-4 h-4" />} title="Estimates ↔ Prices Workflow">
              <Sub>How supplier prices flow through to your BOQ rates, step by step:</Sub>
              <Step n={1}>
                <strong>Import a supplier quote</strong> — go to the Prices panel → Import tab. Paste or upload a supplier price list. Each line becomes a price entry with supplier name, description, size, unit, and rate.
              </Step>
              <Step n={2}>
                <strong>Rebuild materials</strong> — tap the <strong>Rebuild</strong> button. wXp groups price entries by description and creates or updates your materials. Each material collects all matching price entries and sizes.
              </Step>
              <Step n={3}>
                <strong>Auto cross-reference</strong> — after every import, wXp automatically scans all BOQ items and links them to matching materials. A toast shows how many items were linked. This also runs when you open a project, import a backup, or restore from the wXp folder.
              </Step>
              <Step n={4}>
                <strong>Quick Link (manual)</strong> — for items with the ⚠️ unlinked badge, tap the warning icon to open the Quick Link popup. Search or browse your materials, pick one, and the item gets linked with the best matching rate.
              </Step>
              <Step n={5}>
                <strong>PriceSuggest (manual)</strong> — when editing a BOQ item description, matching materials appear as you type. Select one to auto-fill the rate and link the item.
              </Step>
              <Step n={6}>
                <strong>Create &amp; link</strong> — if no matching material exists, use Quick Link → "Create new material" to make one on the spot and link the item to it.
              </Step>
              <Tip>The Unlinked tab in the Prices panel shows all unlinked items at a glance — work through them one by one.</Tip>
              <Tip>Accurate quotation descriptions improve auto-matching. The system preserves exact descriptions from your supplier quotations.</Tip>
              <Tip>Use ⚡ Update All Rates to re-scan all BOQ items at any time — great after importing new quotes.</Tip>
            </Section>

            {/* ── Materials ── */}
            <Section icon={<Package className="w-4 h-4" />} title="Materials">
              <R l="View" d="Go to the Prices panel → Materials tab to see all your materials with sizes and rates." />
              <R l="Add material" d="Tap + Material, then enter a name, unit, and default rate." />
              <R l="Sizes" d="Each material can have multiple size aliases (e.g. 100×50, 150×50)." />
              <R l="Desc. aliases" d="Multiple descriptions can map to one material, which improves auto-matching." />
              <R l="Price entries" d="Each material links to one or more price entries from your supplier quotes." />
              <Tip>Materials are shared across all your projects — build them once and reuse everywhere.</Tip>
            </Section>

            {/* ── Prices Panel ── */}
            <Section icon={<BarChart3 className="w-4 h-4" />} title="Prices Panel">
              <R l="Materials tab" d="Browse all materials and see linked price entries, sizes, and aliases." />
              <R l="Quotes tab" d="View your imported supplier quotes with date, reference, and line count." />
              <R l="Attention tab" d="One place for everything that needs fixing — unlinked items, incomplete materials, similar duplicates, and the recycle bin." />
              <R l="Import" d="Paste or upload a supplier price list to add new price entries." />
              <R l="Update Rates" d="⚡ One-click button to re-scan all BOQ items against the latest prices." />
              <R l="Price history" d="Entries that have been updated show a history icon — tap to see past rates." />
              <R l="Comparison" d="When multiple suppliers quote the same material, a comparison table highlights the cheapest rate per size." />
              <R l="Estimated tab" d="Materials you've auto-calculated because you don't have a quote yet. See the Estimated Materials section." />
              <R l="📘 Guide" d="Tap the book icon next to the tabs for the full Price Database Guide." />
              <Tip>Typical workflow: Import a quote → check the Attention tab → fix any issues. Rates update automatically.</Tip>
            </Section>

            {/* ── Estimated Materials ── */}
            <Section icon={<Wand2 className="w-4 h-4" />} title="Estimated Materials (Auto-calculated)">
              <Sub>Work out a material you don't have a quote for yet, e.g. 610mm louvre glass for a supplier from their 760mm carton price.</Sub>
              <Step n={1}><strong>Start</strong>: tap the 🪄 wand on any price (Materials or Quotes), or Prices → Estimated → New estimate.</Step>
              <Step n={2}><strong>Fill in</strong> the target size, supplier and pack: Single piece (carton price ÷ pieces) or Full carton (enter pcs per carton). Turn on Safety margin to add a %.</Step>
              <Step n={3}><strong>Check the warning</strong>: it shows what the estimate is based on (and the per-piece price), or warns that it will be rough if there's no source.</Step>
              <Step n={4}><strong>Pick a price</strong>: Scaled by size, or another supplier's price × how the two suppliers usually compare. Each shows its maths step by step. You can also type your own price.</Step>
              <Step n={5}><strong>Save</strong>: the name is suggested for you (new size, pack text fixed). Edit it if needed.</Step>
              <R l="AUTO badge" d="Estimates show AUTO / EST wherever prices appear. You can use them in estimates and builds straight away." />
              <R l="Real quote" d="When an imported quote matches an estimate (same supplier, similar name and size), it flashes green with both prices. Accept swaps in the real size and price; Dismiss ignores that match." />
              <R l="Stale" d="Estimates older than 90 days are marked Stale. Tap ↻ to recalculate." />
              <Tip>Importing a quote never overwrites an estimate on its own — you always choose Accept or Dismiss.</Tip>
            </Section>

            {/* ── Attention tab ── */}
            <Section icon={<Unlink className="w-4 h-4" />} title="Prices → Attention Tab">
              <Sub>Everything that needs your attention in one place. When this tab shows zero issues, your price database is complete.</Sub>
              <R l="Unlinked" d="BOQ items not linked to any material, grouped by category. Tap the link icon to fix each one." />
              <R l="Incomplete" d="Materials with no valid price entries — link prices to them or remove them." />
              <R l="Unmatched" d="Price entries that aren't assigned to any material." />
              <R l="Similar" d="Materials with similar names that could be merged to keep your list clean." />
              <R l="Recycle Bin" d="Deleted materials and price entries. Restore or permanently delete them." />
              <R l="Re-scan" d="Tap Re-scan to cross-reference all items against your materials again." />
              <Tip>Work through each section from top to bottom — once everything is resolved, you'll see an 'All clear' message.</Tip>
            </Section>

            {/* ── Timber ── */}
            <Section icon={<TreePine className="w-4 h-4" />} title="Timber Tab">
              <R l="Timber list" d="Tracks timber and lumber items with their lengths and volumes." />
              <R l="Running total" d="Cubic-metre and lineal-metre totals are calculated automatically." />
            </Section>

            {/* ── Business (v6.2) ── */}
            <Section icon={<Receipt className="w-4 h-4" />} title="Business (jobs, clients, invoices)">
              <R l="Where" d="More ▾ ▸ Business (phone: Publish ▸ Business). Six tabs: Dashboard, Jobs, Invoices, Clients, Suppliers, Settings. It covers the whole company, not just the open project." />
              <R l="Jobs" d="New job takes the open project's name, client and BOQ total. A job moves Enquiry → Concept → Quoted → Signed → In progress → Invoiced → Closed (or Lost); numbering a quote, signing it and raising invoices move it forward for you." />
              <R l="Numbers" d="Rough estimates, quotes, variations, invoices and receipts each get the next number: optional company prefix, type, year, 001 (e.g. Q-2026-001). Numbers start at 001 each year and are never reused." />
              <R l="Quote and signing" d="Press # to number the quote, the calculator button to copy the BOQ total, and Mark quote signed when the client signs. Your usual payment stages are added then." />
              <R l="Payment stages" d="Deposit, milestones and completion as % of the contract (signed quote + signed variations). Invoice makes that stage's numbered invoice." />
              <R l="Variations" d="Extra or changed work during the job, each numbered. Only signed variations count in the contract." />
              <R l="Invoices and payments" d="Edit lines, tick GST, set the due date. Record payment fills in the balance and gives a receipt number. Print / PDF and Receipt open a paper sheet; choose Save as PDF in the print window." />
              <R l="Costs" d="Log each purchase or labour payment against a BOQ trade. The bars show spending against what the BOQ allowed per trade. Untick Paid for bills you still owe (Due out on the dashboard)." />
              <R l="Dashboard" d="Live jobs, quotes awaiting reply, money owed to you (and overdue), bills due out, money in this month, jobs by stage and a follow-up list." />
              <R l="Settings" d="Company details and bank lines for invoices, number prefix, GST (off by default) and rate, payment days, and your usual payment stages." />
              <R l="CSV" d="Every invoice, payment and cost in one spreadsheet file for your accountant. No payroll or full accounts in the app." />
              <Tip>Clients, company details and invoices are kept on this device and in your save file only. Restoring a save file adds its business records to yours; nothing is removed unless you deleted it.</Tip>
            </Section>

            {/* ── Invoices ── */}
            <Section icon={<Receipt className="w-4 h-4" />} title="Invoices">
              <R l="Invoice" d="Open the Invoice tab, fill in client details and line items, then generate a PDF." />
              <R l="Rent invoice" d="Use the Rent Invoice tab for weekly or fortnightly rental calculations." />
              <R l="Line items" d="Add, edit, or remove line items. Amounts are calculated automatically. No GST is charged because you are not GST-registered." />
              <R l="Signatures" d="Draw or type a digital signature — it's saved with your project." />
              <R l="PDF download" d="Tap Generate PDF to create and download a ready-to-send invoice." />
            </Section>

            {/* ── Drawings ── */}
            <Section icon={<FileImage className="w-4 h-4" />} title="Drawings">
              <R l="Drawing register" d="Track your drawings with revision numbers, status, and dates." />
              <R l="Upload" d="Attach an image or PDF to each drawing entry. Files are uploaded to the wXp folder." />
              <R l="Preview" d="Tap a thumbnail to see a full-screen preview with drag, zoom, and rotate controls." />
              <R l="Title block" d="A title block overlay is added to each drawing with project and drawing details." />
              <R l="PDF export" d="Generate a combined drawing register as a downloadable PDF." />
              <Tip>Drawing files live in the wXp folder. The register metadata (numbers, titles, revisions) is included in your backups. Re-uploading is not needed after a restore — your files stay in the wXp folder.</Tip>
            </Section>

            {/* ── Print / PDF ── */}
            <Section icon={<Printer className="w-4 h-4" />} title="Print & PDF">
              <R l="Print view" d="Tap the Print icon in the header to open a formatted A4 print preview." />
              <R l="Paper size" d="Toggle between A4 and A3 for cover pages and drawing sheets." />
              <R l="Sheets" d="Choose from BOQ Summary, Detailed BOQ, Materials, Cover Page, Transmittal, and more." />
              <R l="Cover page" d="An editable project cover page with your logo, project details, and signature." />
              <R l="Transmittal" d="A document transmittal form you can fill in and print." />
            </Section>

            {/* ── Poster ── */}
            <Section icon={<Newspaper className="w-4 h-4" />} title="Poster">
              <R l="Poster editor" d="Create a branded A3 or A4 poster with your company details and project imagery." />
              <R l="Customise" d="Edit the headline, images, services list, colours, and layout to suit your project." />
              <R l="Images" d="Upload a 3D render, floor plan, or photos. Uploaded images are stored permanently." />
            </Section>

            {/* ── Notepad ── */}
            <Section icon={<StickyNote className="w-4 h-4" />} title="Notepad & Voice Notes">
              <R l="Open" d="Tap the Notepad icon in the header, or press Ctrl+Shift+O." />
              <R l="Text notes" d="Type a quick note and press Enter. Notes save automatically." />
              <Sub>Voice notes — talk, and it's typed for you:</Sub>
              <Step n={1}>Press <strong>Ctrl+Shift+Space</strong> anywhere (or tap <strong>Record voice note</strong> in the Notepad). A red pill shows what it hears.</Step>
              <Step n={2}>Say the fix you need. Say "full stop", "comma" or "new line" if you want.</Step>
              <Step n={3}>Press Ctrl+Shift+Space again (or tap the pill). The text is auto-corrected and saved straight into the Notepad with the time, project and tab.</Step>
              <Step n={4}>Edit it any time. Tick it when fixed.</Step>
              <R l="Auto-correct" d="Free. Removes um/uh and repeats, adds capitals and full stops, and fixes trade words: four by two → 4×2, millimetre → mm, 250 kina → K250. On Chrome computers with built-in AI it also fixes grammar and spelling (tag: AI cleaned). Otherwise the tag says Tidied." />
              <R l="Show original" d="Tap Show original under a voice note to see exactly what was heard." />
              <Tip>No audio is kept — only text — so notes stay small and backups stay fast. Voice typing works best in Chrome or Edge.</Tip>
            </Section>

            {/* ── Build Versions ── */}
            <Section icon={<ClipboardList className="w-4 h-4" />} title="Build Versions & Comparison">
              <Sub>Compare different builds of the same project (e.g. Build 1 vs Build 2) without making a new project.</Sub>
              <Step n={1}>Open any BOQ category. Above the table, find the <strong>Builds</strong> bar and tap <strong>+ Build version</strong> (or Ctrl+K → "Add build version").</Step>
              <Step n={2}>Desktop: each build gets its own Qty and Total columns next to the base. Phone: switch builds with the tabs at the top.</Step>
              <Step n={3}>Type the different quantities for that build. Use the build's heading menu to rename it, add a note, copy the base quantities in, or delete it.</Step>
              <Step n={4}>To price a build from another hardware, click <strong>Price &lt;build&gt;</strong> and pick that hardware's quote. Rows not in the quote keep the base rate.</Step>
              <Tip>Each build can have its own quantities and its own hardware prices. Comparisons also print in the BOQ print sheets.</Tip>
            </Section>

            {/* ── Final List ── */}
            <Section icon={<Trophy className="w-4 h-4" />} title="Final List (Best Price)">
              <Sub>Pick the cheapest hardware for every finished row, then show that total in the Overview.</Sub>
              <Step n={1}>Make one build per hardware (e.g. "Hardware A", "Hardware B") and price each with <strong>Price &lt;build&gt;</strong>.</Step>
              <Step n={2}>Lock the rows that are final. Only rows that are On and locked go into the Final List.</Step>
              <Step n={3}>Click <strong>Final List</strong> in the Builds bar (or Ctrl+K → "Open Final List"). On a phone it's the button under the build tabs.</Step>
              <Step n={4}>Choose <strong>Quantities from</strong>: Base or any build.</Step>
              <R l="★ Cheapest" d="Picked automatically for each row and highlighted." />
              <R l="Override" d="Click another hardware's price on a row to use it instead. ↺ resets that row; 'Reset all to cheapest' clears every override." />
              <R l="no price" d="That hardware has no rate for the row. It is never picked as cheapest. If no hardware has a price, the base rate is used." />
              <R l="Footer" d="Total if you bought everything from each hardware, the Final List total (with labour/freight) and the saving." />
              <R l="Overview" d="The Overview's 'Showing estimate' picker shows the Final List by default — switch to Base or any build. Only the Overview follows this choice." />
              <R l="Dashboard" d="'Builds & Final' shows separate totals for base, each build, each hardware and the Final List." />
              <Tip>Your picks are saved with the project and travel in JSON exports and Backups.</Tip>
            </Section>

            {/* ── Undo history ── */}
            <Section icon={<ArrowRightLeft className="w-4 h-4" />} title="Undo & Change History">
              <R l="Undo / Redo" d="Ctrl+Z and Ctrl+Shift+Z, or the arrows in the header." />
              <R l="▾ list" d="Tap the small ▾ next to Undo/Redo to see recent changes (e.g. 'Edited qty on 3.2'). Tap one to jump straight there." />
              <Tip>Undo covers this session. For a lasting restore point use Backup to wXp folder (keeps the last 10 in Backups/History) or File → Export JSON. (v5.3: Snapshots and the Change History panel were removed.)</Tip>
            </Section>

            {/* ── Global Search ── */}
            <Section icon={<Search className="w-4 h-4" />} title="Global Search">
              <R l="Open" d="Press Numpad + (when not typing) or Ctrl+K (⌘K on Mac) from anywhere." />
              <R l="Recent searches" d="Your last search is already typed in and highlighted — press Enter to run it again, or just type to replace it. Pick a recent search to put it in the box and edit it; ✕ removes one, Clear all removes them all. History is saved in backups." />
              <R l="Searches" d="Tabs, saved projects, BOQ items, materials, price database, suppliers, drawings, 3D sketches, invoices, My Links, notes, help topics and app actions." />
              <R l="Numbers" d="Type an amount like 1250 or 45.50 to find rates, totals, quantities and invoice amounts that match." />
              <R l="Filters" d="Use the chips (All, Functions, Items, BQ, Amounts, Files, Help) to narrow the results." />
              <R l="Keyboard" d="↑/↓ to move, Enter to open, Tab to switch filter chips, Esc to close." />
              <Tip>Picking a result jumps straight to it — a BOQ row is scrolled to and highlighted, a help topic opens here with your search filled in.</Tip>
            </Section>

            {/* ── Backup & Restore ── */}
            <Section icon={<HardDrive className="w-4 h-4" />} title="Backup & Restore">
              <Sub>Since v5.2 a backup is a <strong>save file</strong>: the app stays the app, and the file holds only your work — projects and your database.</Sub>
              <div className="mt-2 mb-1">
                <p className="text-[11px] font-bold text-foreground flex items-center gap-1.5 mb-1">
                  <CloudUpload size={12} /> wXp folder backup
                </p>
              </div>
              <R l="Backup" d="File ▸ Backup to wXp folder. Your save file is written to Backups in your wXp folder." />
              <R l="Archives" d="A dated copy also goes to Backups/History. The last 10 are kept." />
              <R l="Database file" d="The Database file in your wXp folder only ever grows. When the app opens it adds anything new from that file to the app, and when it saves it adds the app's database to the file — it never shrinks it." />
              <R l="Restore" d="File ▸ Restore from wXp folder, or pick an archive. See 'Restoring never removes anything' below." />
              <div className="mt-3 mb-1">
                <p className="text-[11px] font-bold text-foreground flex items-center gap-1.5 mb-1">
                  <Download size={12} /> JSON save file
                </p>
              </div>
              <R l="Export" d="File ▸ Export JSON. One .json save file with everything that is yours. Keep it safe — it is the only place your data lives outside the app." />
              <R l="Import" d="File ▸ Import JSON, pick the file, press Restore. Old files from any earlier version (including the Zite era) are converted automatically when opened." />
              <Sub>Restoring never removes anything (v5.2 rollover database):</Sub>
              <R l="Adds on" d="Prices, supplier quotes, materials, notes, the description library and confirmed links are ADDED to what is already in the app. Nothing already in the app is removed by a restore." />
              <R l="Newest wins" d="If the file and the app both have the same price, the one with the newer quote date is kept. An older file can never overwrite a newer quote; the older rate is kept in that price's history." />
              <R l="Your deletions stick" d="When you delete a price, quote, material or note yourself, wXp remembers it, so loading an old file will not bring it back. Tick 'Also bring back things I deleted on purpose' in the Restore box if you do want them back." />
              <R l="Project" d="The project you were working on is saved to Projects first, then the project from the file opens. Saved projects are matched by name; nothing is thrown away." />
              <R l="App history" d="The Version History, Help Guide and undo log belong to the app and are never taken from a file, so an old file cannot confuse them." />
              <Tip>Only you remove things: the database can only shrink when you delete something yourself. Loading the same file twice changes nothing.</Tip>
              <Sub>Testing a new version safely (v6.1.1, Windows app):</Sub>
              <R l="Switch to Beta" d="File ▸ Switch to wXp Beta (test copy). wXp restarts with the newest test version and an orange BETA badge. The first switch downloads it (about 5 MB); after that it works offline. Check for updates fetches a newer beta." />
              <R l="Separate data" d="Beta has its own projects, database and wXp folder. Nothing you do in Beta touches your real wXp data, and your real wXp never touches the beta's. The two cannot use the same wXp folder." />
              <R l="Back to normal" d="File ▸ Back to normal wXp restarts with your real projects. The beta's test data stays in Beta for next time." />
              <R l="Try real data" d="To test with a copy of your real work: in normal wXp, File ▸ Export JSON; switch to Beta; File ▸ Import JSON. Your real wXp is unchanged." />
            </Section>

            {/* ── What's backed up ── */}
            <Section icon={<Shield className="w-4 h-4" />} title="What's Included in Backups">
              <Sub>The save file (wXp folder backup and Export JSON are the same) holds:</Sub>
              <R l="✅ Projects" d="All saved projects with their BOQ, categories, quantities, builds, Final List and settings." />
              <R l="✅ Price DB" d="Your whole price database, stored once (not copied into every project)." />
              <R l="✅ Quotes" d="Imported supplier quotations with their line items." />
              <R l="✅ Materials" d="All materials with size aliases, description aliases and linked prices. Materials that shared one id are joined into one." />
              <R l="✅ Notes" d="Notepad notes." />
              <R l="✅ Library & links" d="Description library and confirmed links." />
              <R l="✅ Deletion memory" d="Which things you deleted, so an old file cannot bring them back." />
              <R l="✅ Current project" d="Invoice, rent invoice, cover page, poster, title block and drawing register of the project you have open." />
              <R l="❌ Not included" d="The app's Version History, Help Guide, undo log, error log, search history and calculator. These belong to the app, not to your data." />
              <Tip>Drawing files (PDFs and images) stay in your wXp folder (Projects/&lt;name&gt;/Drawings). Only the register travels in the save file.</Tip>
            </Section>

            {/* ── Project Settings ── */}
            <Section icon={<Settings className="w-4 h-4" />} title="Project Settings">
              <R l="Open" d="Tap the gear icon in the header, or use the project card menu." />
              <R l="Fields" d="Set your project name, client, location, margins, and GST rate." />
              <R l="Versions" d="Save named versions and compare base vs alternative quantities." />
            </Section>

            {/* ── Keyboard ── */}
            <Section icon={<Keyboard className="w-4 h-4" />} title="Keyboard Shortcuts & Fast Entry">
              <Sub>Excel-style fast entry (v3.24): build a BOQ without touching the mouse.</Sub>
              <Step n={1}>Press <strong>Ctrl + Enter</strong> — a new row appears with the cursor in Description. On a phone, tapping Add Item opens the edit card ready to type.</Step>
              <Step n={2}>Type a description, use ↑/↓ and Enter to pick a suggestion. If a rate card pops up, Enter = Keep.</Step>
              <Step n={3}><strong>Tab</strong> through Size → Qty → Unit → Rate (Shift + Tab goes back). Tab on Size skips it, or pick "— No size".</Step>
              <Step n={4}>On Rate, <strong>Enter</strong> starts the next row. Space or F2 opens rate search.</Step>
              <Tip>Esc closes any popup without losing what you typed in Size. The cell you're in is outlined.</Tip>
              <Sub>Most-used shortcuts:</Sub>
              <div className="space-y-1.5 mb-3">
                {SHORTCUT_GROUPS[0].items.slice(0, 8).map((sc, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 text-xs"><span>{sc.desc}</span><KeyCombo keys={sc.keys} /></div>
                ))}
              </div>
              {onOpenShortcuts && (
                <button onClick={onOpenShortcuts} className="w-full flex items-center justify-center gap-2 h-8 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                  <Keyboard className="w-3.5 h-3.5" /> See all shortcuts
                </button>
              )}
            </Section>

            {/* ── Qty formulas ── */}
            <Section icon={<Keyboard className="w-4 h-4" />} title="Qty formulas">
              <Step n={1}>In Qty, type <strong>=2*3</strong> — it works like Excel.</Step>
              <Step n={2}>Press <strong>@</strong> to link another row. Example: blades = <strong>=[3.1]*4+7</strong></Step>
              <Step n={3}>Change the linked row — this one updates by itself.</Step>
              <Tip>Red dot = formula has a mistake. Type a plain number to remove a formula.</Tip>
            </Section>

            {/* ── Mobile ── */}
            <Section icon={<Smartphone className="w-4 h-4" />} title="Mobile Navigation">
              <Sub>v5.4.0: on a phone wXp works like an app (think Facebook or WhatsApp on a phone): the same screens as the computer, made easy to reach with a thumb.</Sub>
              <R l="Top row" d="Section ▾ (Estimate · Drawings · Publish · Marketing) and Page ▾ (the BOQ categories, Timber, Compare, Dashboard, or that section's pages). Page ▾ also renames, moves, duplicates, deletes and adds categories." />
              <R l="View | Edit" d="Top right on every page. View = the computer-style table, or the finished document (cover, invoice, poster, photo ID, 3D draft, timber). Edit = big cards you can tap." />
              <R l="Edit cards" d="Each BOQ item is a card: tap it to change anything, then Save. Use − and + to change the quantity straight away (locked or formula rows can't be stepped)." />
              <R l="⋯ Tools" d="Print / PDF, Summary, Materials list, Refresh Links, Templates, grouping and Calc for the page you are on." />
              <R l="Bottom bar" d="Overview (project overview + Project Settings) · Work (the pages) · Prices (price database) · Package (Final Package) · Menu (File, Edit, View, Backup, Print, Help — the same menus as the computer)." />
              <R l="Layout" d="Automatic by default: Phone on a phone, Laptop/Desktop on bigger screens. Change it in Menu ▸ View. Turning the phone sideways keeps the phone layout and slims the bottom bar." />
              <Tip>View or Edit is remembered on this phone. Anything new on the computer screens shows up on the phone too, because both use the same screens.</Tip>
            </Section>

            {/* ── Team Workflow ── */}
            <Section icon={<Upload className="w-4 h-4" />} title="Team Data Transfer">
              <Sub>Pass your work to another computer, phone or team member with a save file:</Sub>
              <Step n={1}><strong>Export</strong> — File ▸ Export JSON (or Backup to wXp folder).</Step>
              <Step n={2}><strong>Send</strong> the .json file (email, USB, shared folder).</Step>
              <Step n={3}><strong>Import</strong> — on the other device: File ▸ Import JSON ▸ Restore.</Step>
              <Tip>Both databases add together: newer prices win, nothing is removed, and things deleted on the receiving device stay deleted.</Tip>
              <Tip>wXp warns you when a backup was made on a different device before overwriting the wXp folder backup.</Tip>
            </Section>

            {/* ── footer ── */}
            <div className="border-t border-border mt-5 pt-3 text-[10px] text-muted-foreground text-center pb-2">
              wXp Help Guide · v{__APP_VERSION__} · Last updated 7 Dec 2026
            </div>
          </div>
          </HelpCtx.Provider>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
