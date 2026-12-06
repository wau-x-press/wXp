// RESERVED — never bind these (browser / user's extensions own them):
//   Alt+R, Alt+K (user's browser extensions), Alt+←/→ (browser Back/Forward),
//   Ctrl+Shift+N (Incognito), Ctrl+Shift+B (bookmarks bar),
//   Ctrl+T / W / N / L / D / H / J / F / E / Tab (browser tabs, address bar, find, etc.).
// Every combo below must be unique.
// Single source of truth for every keyboard shortcut in wXp.
// Used by ShortcutsGuide.tsx and HelpGuide.tsx. Add new shortcuts here when you register them (App.tsx keydown handler).

export interface Shortcut { keys: string[][]; desc: string; }
export interface ShortcutGroup { title: string; items: Shortcut[]; }

// keys: list of alternatives; each alternative is a list of keys pressed together. "Mod" = Ctrl (⌘ on Mac).
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'App-wide',
    items: [
      { keys: [['Mod', 'S']], desc: 'Save now (auto-save is always on).' },
      { keys: [['Mod', 'P']], desc: 'Print / PDF the sheet you are on (not while typing).' },
      { keys: [['Numpad 0']], desc: 'Quick Calculator (when not typing): own memory (MC/MR/MS/M+/M−) and history; Esc closes.' },
      { keys: [['Numpad +'], ['Mod', 'K']], desc: 'Global Search (Numpad + only when not typing): tabs, projects, BOQ, materials, prices, amounts, files, notes, help and actions. Opens with your last search highlighted (Enter re-runs it) plus recent searches.' },
      { keys: [['Mod', 'Shift', 'Space']], desc: 'Start / stop a voice note — text only, auto-corrected, saved straight into the Notepad.' },
      { keys: [['Mod', 'Z']], desc: 'Undo.' },
      { keys: [['Mod', 'Shift', 'Z']], desc: 'Redo.' },
      { keys: [['▾ next to Undo']], desc: 'Undo history list — jump back several steps at once.' },
      { keys: [['F1']], desc: 'Help Desk for the page you are on (how-to, meanings, tour).' },
      { keys: [['?']], desc: 'Open this Shortcuts guide.' },
      { keys: [['Mod', '/']], desc: 'Open / close the Help Guide.' },
      { keys: [['Mod', 'Shift', 'U']], desc: 'Back up to the wXp folder now.' },
      { keys: [['Mod', 'Shift', 'E']], desc: 'Export Workspace (save + Backup + JSON).' },
      { keys: [['Mod', 'Shift', 'O']], desc: 'Open / close the Notepad.' },
      { keys: [['Mod', 'Shift', 'L']], desc: 'Open / close the Activity Log.' },
      { keys: [['Alt', '1…9']], desc: 'Jump to BOQ category tab 1–9.' },
      { keys: [['Mod', 'Alt', '←'], ['Mod', 'Alt', '→']], desc: 'Previous / next BOQ category tab.' },
      { keys: [['Esc']], desc: 'Close the open dialog, drawer or popup.' },
      { keys: [['Mod', 'Scroll']], desc: 'Split view & Final Package preview: zoom around the cursor (only while hovering the preview — the page itself never zooms). Scroll or drag to pan, pinch on touch.' },
      { keys: [['Mod', 'F']], desc: 'Final Package preview: Find text (Acrobat style). Enter = next match, Shift+Enter = previous, Esc clears.' },
    ],
  },
  {
    title: 'BOQ entry',
    items: [
      { keys: [['Mod', 'Enter']], desc: 'Add a new item with Description ready to type.' },
      { keys: [['Tab']], desc: 'Next cell: Description → Size → Qty → Unit → Rate.' },
      { keys: [['Shift', 'Tab']], desc: 'Previous cell.' },
      { keys: [['Enter'], ['Tab']], desc: 'On the Rate cell: start the next row.' },
      { keys: [['Space'], ['F2']], desc: 'On the Rate cell: open rate search.' },
      { keys: [['Tab']], desc: 'On Size: skip it, no size set. Or pick "— No size" in the list.' },
      { keys: [['Mod', 'Z']], desc: 'Inside a Description: undo typing a word at a time.' },
    ],
  },
  {
    title: 'Number cells',
    items: [
      { keys: [['0–9']], desc: 'Start typing a number straight away. Maths like 2*3.6 works.' },
      { keys: [['F2'], ['Enter']], desc: 'Edit the cell.' },
      { keys: [['Enter'], ['↓']], desc: 'Save and go down a row.' },
      { keys: [['Shift', 'Enter'], ['↑']], desc: 'Save and go up a row.' },
      { keys: [['Tab']], desc: 'Save and move to the next cell.' },
      { keys: [['Esc']], desc: 'Cancel the edit.' },
    ],
  },
  {
    title: 'Qty formulas',
    items: [
      { keys: [['=']], desc: 'Start a formula in a Qty cell, e.g. =[3.1]*4+7. Plain maths like 2*3 also keeps its working.' },
      { keys: [['@']], desc: 'Link a row: opens the "Link qty" search across all categories. ↑/↓ then Enter inserts [itemNo].' },
      { keys: [['Click']], desc: 'While a formula is open, click another row\'s Qty to insert its link (Excel point-and-click).' },
      { keys: [['Esc']], desc: 'Link picker: closes and keeps what you typed. In the Qty cell: cancels the edit.' },
      { keys: [['x'], ['×'], ['*']], desc: 'Multiply. Also + − / ^ % and brackets.' },
      { keys: [['SUM'], ['MIN'], ['MAX'], ['ABS']], desc: 'Functions, e.g. SUM([3.1],[3.2]).' },
      { keys: [['ROUND'], ['ROUNDUP'], ['ROUNDDOWN']], desc: 'ROUND(n, decimals) — ROUNDUP([2.4]/6) gives whole sheets.' },
      { keys: [['CEILING'], ['FLOOR']], desc: 'Round to a step: CEILING(n, 6) for 6 m lengths.' },
    ],
  },
  {
    title: 'Popups & lists',
    items: [
      { keys: [['↑'], ['↓']], desc: 'Move the highlight (description suggestions, rate search, Unit list).' },
      { keys: [['Enter']], desc: 'Pick the highlighted item. In the Size list, picks the first match or your typed size.' },
      { keys: [['Esc']], desc: 'Size: closes and keeps the size you typed. Unit / description suggestions: closes.' },
      { keys: [['Esc']], desc: 'Rate search: closes. In manual rate entry, goes back to the search list.' },
    ],
  },
  {
    title: 'Rate link card',
    items: [
      { keys: [['Enter']], desc: 'Keep the rate, then move on to Size.' },
      { keys: [['Tab'], ['Enter']], desc: 'Tab to Change, then Enter to pick a different rate.' },
      { keys: [['Esc']], desc: 'Close the card.' },
    ],
  },
  {
    title: 'Drawing Adjust editor',
    items: [
      { keys: [['←'], ['→']], desc: 'Previous / next drawing.' },
      { keys: [['Z']], desc: 'Zoom to area: drag a box to fill the sheet.' },
      { keys: [['Mod', 'Z']], desc: 'Undo the last zoom / move.' },
      { keys: [['Shift', 'Arrows']], desc: 'Nudge 1mm (Alt + arrows: 10mm).' },
      { keys: [['+'], ['−'], ['R'], ['0']], desc: 'Zoom in / out, rotate 90°, reset.' },
    ],
  },
  {
    title: 'Mobile tips',
    items: [
      { keys: [['Tap +']], desc: 'Add Item opens the new item\'s edit card with Description ready.' },
      { keys: [['Tap row']], desc: 'Open the item edit card.' },
      { keys: [['⌨ icon']], desc: 'Open this guide from the header.' },
    ],
  },
];

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const keyLabel = (k: string) => (k === 'Mod' ? (isMac ? '⌘' : 'Ctrl') : k === 'Alt' && isMac ? '⌥' : k);
