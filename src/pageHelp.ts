// Page Help Desk content — one entry per page/tab. Keyed by activeCategoryId
// (any BOQ category id falls back to 'boq'). RULE: when you add or change a page
// or feature, update its entry here so the help stays wired to the system, and run
// the tour check (node e2e/tours.cjs) — it fails if any step's part cannot be seen.
//
// Tour steps (v5.7) point at STABLE marks: data-tour="<mark>" attributes in the components,
// never at button text. `target` may list several marks; the first one on screen is used
// (e.g. ['overview-panel', 'nav-overview'] = the computer's sidebar or the phone's bottom-bar button).
//   reveal  what to open first (fold panels, Take-Off steps, phone tabs) — see src/lib/tour.ts
//   only    'desktop' or 'phone' when the part exists on one layout only
//   needs   makes the step optional: it is skipped when that thing does not exist yet
//           (e.g. 'a BOQ row'). Steps without `needs` must always be on screen.

export interface HelpTask { title: string; steps: string[]; }
export interface HelpTerm { name: string; meaning: string; }
export interface TourStep {
  target?: string | string[];
  title: string;
  body: string;
  reveal?: string[];
  only?: 'desktop' | 'phone';
  needs?: string;
}
export interface PageHelp {
  title: string;
  summary: string;
  tasks: HelpTask[];
  terms: HelpTerm[];
  tips: string[];
  tour: TourStep[];
}

/** The steps of a tour that exist on this layout. */
export const stepsFor = (steps: TourStep[], phone: boolean) => steps.filter(s => !s.only || s.only === (phone ? 'phone' : 'desktop'));

const end = (body: string): TourStep => ({ title: 'You are ready', body: `${body} Press F1 (or Menu ▸ Help for this page on a phone) anytime to come back to this help.` });
/** Phone document pages show a preview in View mode; the editor parts need Edit mode. */
const EDIT = ['mode:edit'];
const PRINT: TourStep = { target: ['print-pdf', 'tools'], title: 'Print or save as PDF', body: 'Opens the print preview of this page, where you can print it or save a PDF. On a phone it is inside the ⋯ Tools button.' };

export const PAGE_HELP: Record<string, PageHelp> = {
  boq: {
    title: 'Bill of Quantities (BOQ)',
    summary: 'List every material for this category with its size, quantity, unit and rate. Totals add up automatically into the project estimate, reports and invoices.',
    tasks: [
      { title: 'Add an item fast', steps: ['Press Ctrl+Enter. A new row opens with Description ready.', 'Type the description, e.g. "Formply". Suggestions pop up — ↑/↓ then Enter to pick.', 'Tab → Size: pick a size from the list, or Tab again for no size.', 'Tab → Qty: type a number or maths like 2*3.6.', 'Tab → Unit, Tab → Rate. Press Enter on Rate to start the next row.'] },
      { title: 'Link a rate from the price database', steps: ['Click the link icon in the Rate column (or press Space on Rate).', 'Search the material; pick the price you want. Typing searches the whole price database (best matches for the row first) — short forms like c/s, cs, 38x12 or 38×12 all work.', 'Estimated (EST) prices show their timber section and length, e.g. \"150×38 · 3.3m\" (found from the estimate, its source quote line or the material\'s sizes), plus a line saying which quote line they came from, how they were scaled, the margin and the date. Hover a row for the full trace. A red \"section unknown\" chip means the app could not work out the section — open the estimate (tap the row) to fix it.', 'Each price is listed only once. Identical prices from several quotes are shown as one row (the newest) with \"also in N other quotes\" — hover to see which.', 'A small card asks Keep or Change. Keep = done; the description is remembered so next time it links instantly.', 'Green link icon = linked. Pencil = typed by hand.'] },
      { title: 'Use a qty formula', steps: ['In Qty type = then the maths, e.g. =[3.1]*4.', '[3.1] means "the qty of row 3.1". When that row changes, this one updates.', 'Type @ to pick a row from a list instead of typing its number.', 'A red dot means the formula has an error — hover to read it.'] },
      { title: 'Compare build versions', steps: ['Click "+ Build version". It starts as a copy of the base quantities.', 'Change only what is different in the build\'s Qty column.', 'Changed cells are shaded and show +K / −K against the base.', 'The Builds bar shows each build\'s grand total and the difference.', 'Build ⋮ menu: rename, describe, copy base quantities again, delete.', 'Link one row to a different supplier: click the 🔗 rate in the build column, pick a price (or type one). Rows marked "Base" follow the base rate; linked rows show the supplier name with a green (quote) or amber (typed) dot. "Use base rate" undoes it.'] },
      { title: 'Price a build from another hardware', steps: ['Select the build in the Builds bar, then click "Price <build>".', 'Choose the hardware\'s supplier quote and click "Apply quote prices". Rows not in the quote keep the base price.', 'Type any rate by hand in Build rate. It is marked Manual and kept when you re-apply a quote.', 'Untick a row to remove it from this build only, or use "Add item" to add items only to this build.', 'Open "Compare with base" to see each category, the grand totals and the saving or extra cost. The base build is never changed.'] },
      { title: 'Pick the best price (Final List)', steps: ['Price a build from each hardware (e.g. Hardware A, Hardware B) with "Price <build>".', 'Lock the rows that are final — only locked & complete rows go into the Final List.', 'Click "Final List" in the Builds bar (or Ctrl+K → Open Final List).', 'Choose whose quantities to use: Base or any build.', 'The cheapest hardware is picked for each row (★). Click another price to override; the ↺ button resets it to cheapest.', '"no price" means that hardware has no rate for the row — it is never picked as cheapest.', 'The footer shows each hardware\'s total, the Final List total and the saving. The Overview shows the Final List by default — change it with "Showing estimate".'] },
      { title: 'Deliver the Final Package', steps: ['Click "Final Package" in the header (or Ctrl+K → Open Final Package).', 'Pick "Which estimate?" — Final List, Base or a build. Summary, BOQ and Invoice all use it so totals agree.', 'Tick documents and drag them into order. Each shows its paper (A4/A3, portrait/landscape) and a Ready / Missing info / Empty badge. Click one to jump to it in the preview.', 'The preview shows every page at its real size: drag to move, Ctrl+wheel or pinch to zoom, or use Fit page / Fit width.', 'Press "Proof (light)" as often as you like — a small PDF with a DRAFT stamp, downloaded only, never saved to the wXp folder.', 'When everything is right press "Final: Print & Save". It confirms, then downloads the full-quality PDF (FINAL – Rev N) and saves it to wXp Files/Final Packages/<project>. Older finals go to the Drive bin (keep 1, or 2 with the toggle).', 'If nothing changed since the last Final, it does not upload again — it opens the saved one.'] },
      { title: 'Edit with split view (live print preview)', steps: ['Click Split view. The right side shows the document exactly as it prints in the Final Package.', 'Hover the preview and hold Ctrl (⌘ on Mac) while scrolling to zoom; scroll or drag to move around. Fit page resets, Fit width fills the panel; ‹ › step through sheets.', 'Drag the grab bar between the two sides to resize the preview (double-click it, or Reset layout, to restore).', 'The bar above the preview sets: In package on/off, which estimate (Final List / Base / build), and paper size / orientation where the document allows it.', 'In the Final Package, press the pencil on any document (or click a sheet → "Edit this page") to jump straight to it with split view open. Press "Back to Package" when done to cross-check and print.'] },
      { title: 'Search inside quotes', steps: ['Prices → Quotes: type in the search box to search suppliers, quote refs, dates and every line (description, size, code, unit, amount).', 'Words match in any order; small typos, plurals, sizes written any way (100x50, 100 x 50) and amounts with or without K or commas still match.', 'Matching quotes open by themselves and only matching lines show, highlighted. Press "Show all N lines" for the rest, or "See more" for more quotes.', 'In Ctrl+K, picking a quote line jumps straight to that line and flashes it. Each group shows 5 results — press "See more" for the rest.'] },
      { title: 'See where a rate comes from', steps: ['Click a linked rate. The "Linked to" card at the top shows the supplier, description, size, unit, price, quote date and link type.', 'Press "Go to quote" to jump to that price in the Price Database.', 'The search, Type rate and Use base rate options are underneath to change it.', 'A thin dotted underline on a rate means it was auto-estimated — hover it to see how it was worked out. Search "estimated" in Ctrl+K to find all of them.'] },
      { title: 'Use the same timber from another row', steps: ['Open the Size list on the row (e.g. Window Board Surround). If its size has no rate, matches show straight away under "Same timber used elsewhere" — or type the section, e.g. 150x38.', 'Matches come from every BOQ row, My Links and saved descriptions, ignoring HWD/DAR, mm, spacing and length (150x38 finds "HWD 150×38mm X 3M").', 'Click one: the size and the same rate are linked, and the size is saved to this material for next time.'] },
      { title: 'Use a size from another material', steps: ['Open the Size list on any row. Sizes from other materials are listed under "From other materials".', 'Pick one. If that size already has a rate, it is added to this material and linked to the same price.', 'If different materials have different rates for that size, a small box lists each rate with its material, supplier and date — pick the one to use.', ''] },
      { title: 'Set a rate for a size with your own description', steps: ['Open the Size list and type the size (e.g. HWD 100mm x 50mm X 6M).', 'Click "+ Set rate for …" at the top, or "Set rate…" next to any size that has no rate yet.', 'The Confirm price box opens: search quotes, manual prices, My Links and estimates like the normal rate search and click one to link it — or write your own description (e.g. "HWD 100×50 6m – Rafter grade"), enter the rate and click Save rate.', 'On any other material (e.g. Chord), type part of that description or size — it appears under "Saved rates". Click it once to link.'] },
      { title: 'Pick a build rate', steps: ['Click a rate in a build column.', 'This build\'s supplier is listed first, then Materials, Quotes and Estimated (same colours as the main rate search).', 'Use "Show more" in a group, or "See all" for every price.'] },
      { title: 'Turn a row off without deleting', steps: ['Click the ON switch at the start of the row.', 'The row stays in the list but is left out of all totals.'] },
      { title: 'Lock rows when final', steps: ['Click the lock icon next to the row number.', 'Locked rows cannot be edited by accident.', 'The progress text and thin line in the toolbar show how many rows are locked.'] },
      { title: 'Move, duplicate or delete a row', steps: ['Drag the ⋮⋮ handle on the left to reorder.', 'Use the ⋮ menu at the end of the row to duplicate, move to another category, or delete.'] },
    ],
    terms: [
      { name: 'ON', meaning: 'Include this row in totals. Off = kept but not counted.' },
      { name: '#', meaning: 'Item number (category.row). Use it in formulas like [3.1]. A.1 = added row.' },
      { name: '🔒', meaning: 'Lock. Orange = locked, cannot be edited.' },
      { name: 'Description', meaning: 'What the material is. Linked to the price database by name or alias.' },
      { name: 'Size', meaning: 'Material size. Each size has its own price — changing size changes the rate.' },
      { name: 'Qty', meaning: 'Quantity. Accepts numbers, maths and formulas starting with =.' },
      { name: 'Unit', meaning: 'Selling unit: lengths, sheet, pkt, m², m³ …' },
      { name: 'Rate (K)', meaning: 'Price per unit in Kina. Green link = from price database. Pencil = typed by hand. Dotted underline = auto-estimated rate.' },
      { name: 'Total (K)', meaning: 'Qty × Rate. Shows — when the row is off or zero.' },
      { name: 'Build columns', meaning: 'Alternative quantities and rates. Blue tint + blue left edge = this row differs from base; grey "Base" = follows base. Green "−K x saved" / red "+K x" show the difference. Tab moves Qty → Rate → next row; Enter on a Rate opens its link box.' },
    ],
    tips: ['Ctrl+Z undoes; the ▾ next to Undo jumps back several steps.', 'Alt+1…9 jumps between category tabs.', 'Tab / Shift+Tab move between cells like Excel.', 'Ctrl+P prints this sheet.', 'Drag the grab bar left of the build columns to resize them (double-click resets). The ↺ Reset layout button in the header restores all default widths.'],
    tour: [

      { target: ['category-menu', 'page-tabs'], title: 'Category', body: 'Each BOQ category (Formwork, Concrete, Roofing…) is its own page. Click here to switch category or add a new one.' },
      { target: 'category-options', only: 'desktop', title: 'Category options (⋮)', body: 'Rename, move, duplicate or delete this category, or add a new one.' },
      { target: 'page-tools', only: 'desktop', title: 'Page tools', body: 'Preview the printout on the left; Calc, Split View and Print / PDF on the right.' },
      { target: 'page-more', only: 'desktop', title: '⋯ Tools', body: 'The tools you need now and then: cost Summary and Materials list previews, Refresh Links (checks every linked row against the price database again), Templates (start a category from a saved BOQ) and Group rows (Locked & complete, In progress, Needs attention, Off — only changes what you see).' },
      { target: 'split-view', only: 'desktop', title: 'Split View', body: 'Shows the printout next to the table while you edit, so you see exactly what will print.' },
      { target: 'tools', only: 'phone', title: '⋯ Tools', body: 'On the phone the computer\'s tool bar lives here: Print / PDF, Summary, Materials list, Refresh Links, Templates, Group rows and Calc.' },
      { target: 'builds', title: 'Builds bar', body: 'Base is your main estimate. "+ Build version" makes a copy you can change to try another option or another hardware\'s prices. Each build shows its total and how much more (amber) or less (green) it costs than base.' },
      { target: 'final-list', title: 'Final List — best price', body: 'Compares your locked rows across every priced build and picks the cheapest price for each (★). Click another price to override it.' },
      { target: 'build-col-price', only: 'desktop', needs: 'a build version', title: 'Build column', body: 'Each build has its own Qty, Rate and Total columns. Coloured rates differ from base (green dot = from a quote, amber = typed by you). Price opens the build\'s pricing window.' },
      { target: 'build-pricing', needs: 'a build version', title: 'Price this build', body: 'Pick a hardware\'s quote and press "Apply quote prices". Rows not in the quote keep the base price; typed rates are kept when you re-apply.' },
      { target: 'build-missing', needs: 'a build with missing quantities', title: 'Missing build quantities', body: 'Some items have no quantity saved in this build, so it shows the base qty. "Fill from base" saves the base qty for just those items.' },
      { target: 'col-on', only: 'desktop', title: 'ON', body: 'Switch a row off to leave it out of every total without deleting it. Handy for optional items.' },
      { target: 'col-num', only: 'desktop', title: '# Item number', body: 'The number (e.g. 1.2) is used in qty formulas like =[1.2]*2. The lock beside it freezes the row; the note icon beside that leaves yourself a reminder.' },
      { target: 'col-desc', only: 'desktop', title: 'Description', body: 'What the material is. Suggestions from your price database pop up as you type — pick one to fill size and rate.' },
      { target: 'col-size', only: 'desktop', title: 'Size', body: 'Each size has its own price, so changing the size changes the rate (or shows "no rate" if that size has none yet).' },
      { target: 'col-qty', only: 'desktop', title: 'Qty', body: 'A number, maths like 2*3.6, or a formula like =[3.1]*4 that follows another row. A ruler mark means the quantity comes from the Take-Off.' },
      { target: 'col-rate', only: 'desktop', title: 'Rate (K)', body: 'Price per unit in Kina. Green link = from the price database (updates when the price changes). Pencil = typed by hand.' },
      { target: 'col-total', only: 'desktop', title: 'Total (K)', body: 'Qty × Rate, worked out for you. Row totals add up to the category subtotal and the project grand total.' },
      { target: 'add-build-col', only: 'desktop', title: 'Add build column (+)', body: 'Same as "+ Build version" — adds a column to try different quantities side by side.' },
      { target: 'row-switch', only: 'desktop', needs: 'a BOQ row', title: 'Row ON switch', body: 'This row\'s switch. Off = kept in the list but not counted.' },
      { target: 'row-number', only: 'desktop', needs: 'a BOQ row', title: 'Lock & sticky note', body: 'Click the lock when the row is final so it cannot be changed by accident. Hover the row and click the little note icon to leave a reminder like "check size on site".' },
      { target: 'link-rate', only: 'desktop', needs: 'a BOQ row with a description', title: 'Link to a rate', body: 'Search the price database and link a price to the row. Next time the same description links by itself.' },
      { target: 'row-menu', only: 'desktop', needs: 'an unlocked BOQ row', title: 'Row menu (⋮)', body: 'Duplicate the row, move it to another category, or delete it.' },
      { target: 'row-drag', only: 'desktop', needs: 'a BOQ row', title: 'Drag to reorder', body: 'Grab the ⋮⋮ handle and drag the row up or down.' },
      { target: 'mobile-search', only: 'phone', title: 'Search items', body: 'Type to filter the rows of this category.' },
      { target: 'boq-card', only: 'phone', needs: 'a BOQ row', title: 'Row card', body: 'Tap a card to edit its size, qty and rate. The − / + buttons change the quantity quickly.' },
      { target: 'phone-mode', only: 'phone', title: 'View | Edit', body: 'View shows the compact table like the computer; Edit shows big cards that are easy to tap.' },
      { target: 'add-item', title: 'Add item', body: 'Adds a new row to this category (Ctrl+Enter on a computer).' },
      { target: ['totals', 'bottom-bar'], title: 'Totals', body: 'Category subtotal and project grand total. When a build is selected it shows that build\'s total.' },
      end('Press Ctrl+Enter (or Add) to add your first item.'),
    ],
  },
  takeoff: {
    title: 'Take-Off',
    summary: 'Measure the building part by part (slab, walls, roof…) like dimension paper. wXp adds waste, rounds up to stock lengths and sends the quantities to your BOQ.',
    tasks: [
      { title: 'Price a job quickly (Rough estimate)', steps: ['Click step 1 Rough estimate.', 'Answer the questions: size, floor, walls, roof, rooms.', 'Read the rough price on the right. It uses your price database; items with no price yet are listed in amber.', 'When the client approves, press "Client approved — start the take-off". The same answers become the full take-off.'] },
      { title: 'Measure an element', steps: ['Click step 2 Measure.', 'Press "Add element" and pick what to measure, e.g. Slab, Walls, Roof section.', 'Fill in its measurements. Tables (rooms, openings…) have "Add row".', 'Read the Workings underneath: times × dimensions = quantity, deductions in red marked ddt.', 'Switch an element off to leave it out without deleting it.'] },
      { title: 'Send quantities to the BOQ', steps: ['Click step 3 Summary & BOQ.', 'Each item shows what was measured, the waste % and the order quantity rounded up to stock.', 'Press "Add N to BOQ" (or Add on one row). Rows go into the right BOQ category and are priced from your database.', 'Linked BOQ rows follow the take-off. Type over a BOQ quantity to override it; Unlink to cut the link.'] },
      { title: 'Check the job before it goes out (step 4)', steps: ['Click step 4 Check.', 'Red = fix, amber = check, grey = a note. "Open" jumps to the element; "Re-link" points a BOQ row at a take-off item again.', 'Copy review pack puts the whole job (take-off, summary, BOQ and the check) on the clipboard as plain text for any AI or reviewer. Keep "Hide project name" on to leave names out.', 'Paste the suggestions you get back into Review notes; each becomes a line to tick off.'] },
      { title: 'One row per item (doors, fixtures, stumps…)', steps: ['Tables have one row per item, each with its own choices.', 'More (on the row) opens the rest: frame, lock, security, glazing; taps, trap, pipe runs; stump height and pad…', 'The copy button repeats a row; Add row copies the last one.', 'Doors and windows pick their wall from a list.'] },
      { title: 'Consumables', steps: ['Nails, screws, adhesive, sealant, tape, tie wire and blades are worked out from each element and show as "consumable" lines in the Summary.', 'Switch them off for one element (its Consumables switch) or a whole trade (Settings → Consumables), or hide them in the Summary.', 'Settings → Consumables also sets how much one pack covers.'] },
      { title: 'Change mixes, waste and constants', steps: ['Click Settings (the gear).', 'Concrete: Budget mix (your own ratios) or Standard 1:2:4, site-mixed or delivered.', 'Waste: the % added per trade before rounding up.', 'Constants: stock lengths, spacings and coverage. Open a group to change one; an amber dot marks values you changed. "Reset all to defaults" puts them back.'] },
      { title: 'Fold panels away', steps: ['Click a panel\'s title bar or its − button to fold it down to a single line; + opens it again.', 'On a computer the element list folds to a thin strip on the left to give the measurements more room.', 'What you fold is remembered on this device only.'] },
    ],
    terms: [
      { name: 'Element', meaning: 'One part of the building you measure: a slab, a set of walls, a roof section, the plumbing…' },
      { name: 'Workings', meaning: 'The dimension paper: times × dimensions = quantity for every line.' },
      { name: 'ddt', meaning: 'Deduct — a line taken off (e.g. a door opening out of a wall), shown in red.' },
      { name: 'Waste %', meaning: 'Extra added per trade for offcuts and breakage, before rounding up to stock.' },
      { name: 'Order', meaning: 'The quantity to buy: measured + waste, rounded up to whole stock lengths, sheets, bags…' },
      { name: 'Info line', meaning: 'A figure shown for reference only (roof area, concrete volume, truss count); it is not ordered.' },
      { name: 'Consumable', meaning: 'Nails, screws, sealant, tape and the like, worked out from an element\'s own quantities (rates in Settings).' },
      { name: 'Stump group', meaning: 'A set of stumps with one layout, size and pad (main floor grid, verandah, roof posts). A sloping site steps the length row by row.' },
      { name: 'Flight / landing', meaning: 'A stair is split into flights by landings; the rise is shared evenly between the flights.' },
    ],
    tips: ['Calc, Split and Print / PDF sit on the right of the steps row on a computer.', 'BOQ rows with a ruler mark get their quantity from the Take-Off.', 'Settings off + waste 0 gives the plain measured quantities.'],
    tour: [
      { target: 'takeoff-steps', title: 'Five steps, in order', body: '1 Rough estimate → 2 Measure → 3 Summary & BOQ → 4 Check → 5 Client & quote. Settings (the gear) is separate. Click a step to open it.' },
      { target: 'takeoff-sketchup', title: 'Update from SketchUp', body: 'Brings in everything measured in your SketchUp model (wXp panel ▸ Take-off ▸ Export to wXp). An amber dot means the project folder has a newer file. Rows you added yourself are never removed.' },
      { target: 'takeoff-step-rough', reveal: ['takeoff:tab:rough'], title: '1 Rough estimate', body: 'A quick budget price from a few answers, before you measure anything.' },
      { target: 'rough-source', reveal: ['takeoff:tab:rough'], title: 'Price from', body: 'Quick answers for a budget price, or Measured model to price everything measured in step 2 (the SketchUp model once it is brought in).' },
      { target: 'rough-inputs', reveal: ['takeoff:tab:rough'], title: 'Answer a few questions', body: 'Size of the building, floor, walls, roof and rooms. The price updates as you type.' },
      { target: 'rough-price', reveal: ['takeoff:tab:rough'], title: 'Rough price', body: 'The budget price from your price database, and the price per m² of floor. Amber text means some items have no price yet.' },
      { target: 'rough-labour', reveal: ['takeoff:tab:rough'], title: 'Include labour', body: 'Switch labour on or off for this rough price. Labour is the Cost Toggles labour % of materials.' },
      { target: 'rough-approve', reveal: ['takeoff:tab:rough'], title: 'Client approved', body: 'Turns the same answers into the full take-off in step 2, ready for you to refine.' },
      { target: 'takeoff-step-takeoff', reveal: ['takeoff:tab:takeoff'], title: '2 Measure', body: 'Measure each part of the building. Every element shows its working like dimension paper.' },
      { target: 'takeoff-add', reveal: ['takeoff:tab:takeoff'], title: 'Add element', body: 'Pick what to measure: site works, slab or stumps, walls, doors and windows, roof, stairs, plumbing, electrical, painting and more.' },
      { target: 'takeoff-elements', reveal: ['takeoff:list', 'fold:takeoff.elements'], needs: 'an element', title: 'Element list', body: 'Every element, grouped by trade. Click one to open its measurements; the switch leaves it out of the totals without deleting it.' },
      { target: 'takeoff-list-fold', only: 'desktop', reveal: ['takeoff:tab:takeoff'], needs: 'an element', title: 'Fold the list away', body: 'Folds the element list to a thin strip so the measurements get the whole width. Click the strip to open it again.' },
      { target: 'takeoff-fields', reveal: ['takeoff:element'], needs: 'an element', title: 'Measurements', body: 'Type the sizes for this element. Tables (rooms, openings, sections…) have "Add row". Rest the pointer on any field, column or heading for a one-line explanation.' },
      { target: 'takeoff-consumables', reveal: ['takeoff:element'], needs: 'an element with consumables', title: 'Consumables', body: 'Nails, screws, sealant, tie wire… worked out from this element. Switch them off here for this element only.' },
      { target: 'takeoff-rows', reveal: ['takeoff:element'], needs: 'an element with a table', title: 'One row per item', body: 'Every row has its own choices. More opens the rest (frame, lock, security, pipe runs…), the copy button repeats a row, and Add row copies the last one.' },
      { target: 'takeoff-workings', reveal: ['takeoff:element', 'fold:takeoff.workings'], needs: 'an element', title: 'Workings (dimension paper)', body: 'Times × dimensions = quantity for every line, with the line total in blue. Red lines marked ddt are taken off.' },
      { target: 'takeoff-step-summary', reveal: ['takeoff:tab:summary'], title: '3 Summary & BOQ', body: 'All elements added together, with waste and rounded up to stock lengths.' },
      { target: 'takeoff-summary', reveal: ['takeoff:tab:summary'], title: 'Summary', body: 'Measured, Waste and Order for every item. The BOQ column shows which BOQ category a row is linked to.' },
      { target: 'takeoff-view', reveal: ['takeoff:tab:summary'], needs: 'measured items', title: 'By trade or by element', body: 'Group the summary by ASMM trade, or by part of the building. It only changes the view.' },
      { target: 'takeoff-add-boq', reveal: ['takeoff:tab:summary'], needs: 'measured items', title: 'Add to BOQ', body: 'Sends the items that are not in the BOQ yet into the right categories and prices them from your database. Linked rows then follow the take-off.' },
      { target: 'takeoff-show-cons', reveal: ['takeoff:tab:summary'], needs: 'consumables', title: 'Show or hide consumables', body: 'Consumable lines are marked "consumable". Switch this off to hide them and leave them out of "Add to BOQ".' },
      { target: 'takeoff-step-check', reveal: ['takeoff:tab:check'], title: '4 Check', body: 'Project Check looks over the take-off, its BOQ links and the BOQ for things to fix before the estimate goes out.' },
      { target: 'takeoff-check', reveal: ['takeoff:tab:check'], title: 'Project Check', body: 'Red to fix, amber to check, grey notes. Open jumps to the element; Re-link points a BOQ row at a take-off item again.' },
      { target: 'check-pack', reveal: ['takeoff:tab:check', 'fold:takeoff.check.pack'], title: 'Review pack', body: 'Copies the whole job as plain text for any AI chat or a reviewer. "Hide project name" leaves the names out.' },
      { target: 'check-notes', reveal: ['takeoff:tab:check', 'fold:takeoff.check.notes'], title: 'Review notes', body: 'Paste the suggestions you got back; each becomes a line you tick off. They are kept with the project.' },
      { target: 'takeoff-step-quote', reveal: ['takeoff:tab:quote'], title: '5 Client & quote', body: 'The three quote stages: an indicative estimate for the client, the formal quote, then variations. Each one makes a PDF.' },
      { target: 'quote-stages', reveal: ['quote:estimate'], title: 'Three stages', body: '1 Indicative estimate (concept, not a quote) → 2 Quote (signed before work starts) → 3 Variations (each signed before the work is done).' },
      { target: 'quote-views', reveal: ['quote:estimate'], title: 'Pictures', body: 'Floor plan, 4 elevations and 2 perspectives. From project folder loads the views SketchUp exported; or click a box to pick a picture.' },
      { target: 'quote-trades', reveal: ['quote:estimate'], title: 'Trade totals', body: 'The client sees a total per trade (from step 1, with labour if it is switched on), not every rate.' },
      { target: 'quote-pdf', reveal: ['quote:estimate'], title: 'Make PDF', body: 'Makes the document and saves it in the project folder ▸ packages (or downloads it). Each issue gets the next revision letter.' },
      { target: 'quote-preview', reveal: ['quote:estimate'], title: 'Preview', body: 'Exactly what goes into the PDF.' },
      { target: 'quote-form', reveal: ['quote:quote'], title: 'Formal quote', body: 'Priced from the final BOQ. Add the scope, what is and is not included, and how long the price holds.' },
      { target: 'quote-next-no', reveal: ['quote:quote'], needs: 'no quote number yet', title: 'Next quote number', body: 'Gives the quote the next number from Business (your prefix, Q, the year, 001) and moves the job to Quoted. Ticking Signed below also marks the job signed and adds your payment stages.' },
      { target: 'quote-paystages', reveal: ['quote:quote'], title: 'Payment stages', body: 'Deposit and progress payments as % of the quoted price. They should add up to 100 %.' },
      { target: 'quote-signed', reveal: ['quote:quote'], title: 'Signed', body: 'Tick when the client signs. Work can start, and variations count on top of the quoted price.' },
      { target: 'quote-variations', reveal: ['quote:variations'], title: 'Variations', body: 'Numbered changes to the work. Each one shows the new contract price and is signed before the work is done.' },
      { target: 'takeoff-settings', reveal: ['takeoff:tab:settings'], title: 'Settings', body: 'Concrete mixes, framing extras, waste % per trade and every constant.' },
      { target: 'settings-concrete', reveal: ['takeoff:tab:settings', 'fold:takeoff.settings.concrete'], title: 'Concrete', body: 'Budget mix (your own ratios) or Standard 1:2:4, a different mix per use if you need one, and site-mixed or delivered concrete.' },
      { target: 'settings-waste', reveal: ['takeoff:tab:settings', 'fold:takeoff.settings.waste'], title: 'Waste per trade', body: 'The % added on top of the measured quantity before it is rounded up to stock.' },
      { target: 'fold-button', reveal: ['takeoff:tab:settings'], title: 'Fold buttons (− / +)', body: 'Every panel has one: − folds it down to its title, + opens it again. Clicking the title bar does the same. Folds are remembered on this device.' },
      { target: 'settings-cons', reveal: ['takeoff:tab:settings'], title: 'Consumables', body: 'Switch consumables off for a whole trade, or change how much one pack covers (an amber dot marks a changed rate).' },
      { target: 'settings-constants', reveal: ['takeoff:tab:settings'], title: 'Constants', body: 'Stock lengths, spacings and coverage rates in groups. Open a group to change a value; an amber dot marks values you changed.' },
      { target: 'split-view', only: 'desktop', title: 'Calc, Split and Print', body: 'The page tools sit on the steps row: the material calculator, the split print preview and Print / PDF.' },
      end('Start with a Rough estimate, or go straight to Measure.'),
    ],
  },
  timber: {
    title: 'Timber Schedule',
    summary: 'Work out how many stock lengths to buy so all your timber pieces can be cut with the least waste.',
    tasks: [
      { title: 'Plan cuts', steps: ['Add each piece: timber size, length needed and how many.', 'Choose the stock lengths you can buy (e.g. 3.0, 4.8, 6.0 m).', 'Read the cut plan: which pieces come out of each stock length.', 'Use the "lengths to order" total in your BOQ.'] },
    ],
    terms: [{ name: 'Stock length', meaning: 'The length timber is sold in (e.g. 3m, 4.8m, 6m).' }, { name: 'Cut piece', meaning: 'A length you need for the job.' }, { name: 'Waste', meaning: 'Offcuts left over after cutting.' }],
    tips: ['Group the same size together to reduce waste.', 'Ctrl+P prints the cut list for the yard.'],
    tour: [

      { target: 'timber-schedule', reveal: EDIT, title: 'Timber Schedule', body: 'Every timber row from your BOQ (studs, plates, rafters, battens…) is listed here by size and length.' },
      { target: 'timber-rows', reveal: EDIT, title: 'Timber rows', body: 'Change a piece\'s size, length or count here — it changes the BOQ row too. With no timber in the BOQ yet, this tells you where to add it.' },
      { target: 'timber-cut-list', reveal: EDIT, needs: 'timber rows in the BOQ', title: 'Cut list', body: 'How many stock lengths to buy and how each one is cut, so there is the least waste. Type over a count to change it.' },
      PRINT,
      end('Add timber rows on the Estimate pages and they appear here.'),
    ],
  },
  compare: {
    title: 'Supplier Compare',
    summary: 'Compare prices from different suppliers for the same materials and see who is cheapest.',
    tasks: [{ title: 'Compare quotes', steps: ['Add quotes from at least 2 suppliers in the Prices panel.', 'Open this page — materials quoted by both appear side by side.', 'The cheapest price is highlighted.', 'Link the cheaper price to your BOQ rows.'] }],
    terms: [{ name: 'Quote', meaning: 'A supplier price for a material, with its date.' }, { name: 'Shared item', meaning: 'A material quoted by more than one supplier.' }],
    tips: ['Check the quote date on each price: an old quote may no longer be the current price.'],
    tour: [

      { target: ['compare-table', 'compare-empty'], title: 'Supplier comparison', body: 'Each row is a material quoted by more than one supplier, with every supplier\'s price side by side and the cheapest marked. You need quotes from at least 2 suppliers (add them in Prices).' },
      { target: 'compare-actions', needs: 'two supplier quotes for the same items', title: 'Apply the cheapest', body: 'Tick rows and press "Apply Cheapest", or "Apply All Cheapest", to link those BOQ rows to the lowest price.' },
      end('Add supplier quotes in Prices to start comparing.'),
    ],
  },
  dashboard: {
    title: 'Dashboard',
    summary: 'The whole project at a glance: cost breakdown charts, price alerts, purchase orders and reports.',
    tasks: [
      { title: 'Check where the money goes', steps: ['Look at the cost breakdown chart — each slice is a BOQ category.', 'Hover a slice to see its amount and share.'] },
      { title: 'Make a purchase order', steps: ['Open the Purchase Order section.', 'Choose the supplier and items.', 'Download the PDF and send it.'] },
      { title: 'Export a summary report', steps: ['Open Reports.', 'Download the summary PDF for the client.'] },
      { title: 'Compare builds and the Final List', steps: ['Look at the Builds & Final section near the top.', 'Each card is a total: Base, every build, "All from" each hardware, and the Final List.', 'Click "Open Final List" to change which hardware is used per row.', 'Pick what the Overview shows with its "Showing estimate" box.'] },
    ],
    terms: [{ name: 'Final List', meaning: 'Your locked rows priced at the cheapest hardware (or the one you chose).' }, { name: 'Price alert', meaning: 'A material whose price changed since you linked it.' }, { name: 'Purchase order', meaning: 'An order document for one supplier.' }],
    tips: ['Charts update live as you edit the BOQ.'],
    tour: [

      { target: 'dash-cards', title: 'Totals at a glance', body: 'Materials, labour, freight and the grand total of the project.' },
      { target: 'builds-final', title: 'Builds & Final', body: 'Separate totals for the base, each build, "All from" each hardware (locked rows) and the Final List (best price). "Open Final List" opens the picker.' },
      { target: 'dash-charts', title: 'Where the money goes', body: 'Cost by category as a ring chart and as bars. They update live as you edit the BOQ.' },
      { target: 'dash-table', title: 'Category summary', body: 'Every category with its item count, total and share of the project.' },
      { target: 'overview-source', reveal: ['show:overview'], title: 'Which estimate the Overview shows', body: 'The Project Overview shows one estimate. It starts on the Final List; change it here to Base or any build.' },
      end('Review your totals.'),
    ],
  },
  cover: {
    title: 'Cover Page',
    summary: 'The first page of your drawing package: company branding, project details, a 3D render and signature.',
    tasks: [{ title: 'Set up the cover', steps: ['Fill company and project details on the right.', 'Upload a render; drag it or use the arrows and zoom slider to frame it.', 'Pick a layout (Classic, Full-bleed, Minimal), A4/A3 and orientation.', 'Click Draw Signature to sign.', 'Ctrl+P to print or save as PDF.'] }],
    terms: [{ name: 'Layout', meaning: 'Overall look of the cover page.' }, { name: 'Orientation', meaning: 'Portrait or landscape.' }, { name: 'Render', meaning: 'The 3D image of the building.' }],
    tips: ['The preview on the left is exactly what prints.', 'Scroll the settings — the preview follows the section you are in.'],
    tour: [

      { target: 'cover-toolbar', only: 'desktop', title: 'Cover tools', body: 'Layout, paper size and orientation, and print. Changes show on the page straight away.' },
      { target: 'cover-layout', reveal: EDIT, title: 'Layout', body: 'Classic, Full-bleed (the render fills the page) or Minimal.' },
      { target: 'cover-preview', reveal: EDIT, title: 'The page', body: 'Exactly what prints. Click (tap) a part of the page to jump to its settings; drag the render to move it, Ctrl + scroll to zoom.' },
      { target: 'cover-sections', reveal: EDIT, title: 'Cover settings', body: 'Company branding, project description, render, contact details, signature and the attached drawings list. The Show switch hides a part without deleting it.' },
      { target: 'cover-render', reveal: EDIT, title: '3D render', body: 'Upload the render, then zoom and nudge it so it sits right on the page.' },
      { target: 'cover-signature', reveal: EDIT, title: 'Signature', body: 'Sign with your finger or mouse. It prints on the cover.' },
      PRINT,
      end('Fill in your details and print.'),
    ],
  },
  drawings: {
    title: 'Drawing Register',
    summary: 'Upload drawings (images or PDFs), add title-block details and print a full drawing package.',
    tasks: [
      { title: 'Add a drawing', steps: ['Click Upload drawings and pick images or PDFs.', 'Each file is saved on this device automatically.', 'Click Details to fill drawing number, title and revision.'] },
      { title: 'Adjust a sheet', steps: ['Click Adjust on a card.', 'Drag or pinch to move/zoom; rotate 1° or 90°.', 'Use zoom-to-area for detail; Undo if needed.'] },
      { title: 'Add a 3D view as a sheet', steps: ['Open 3D Draft and turn on "Insert into Drawings" on each sketch you want.', 'Click "Drawing sheet" in the 3D Draft toolbar to set the number, title, status, paper and views per sheet.', 'All the views appear together on one sheet with a 3D badge (extra sheets -1, -2 if there are many). Adjust moves or zooms the whole group.', '"Remove from drawings" takes it out without deleting the sketch.'] },
      { title: 'Print the package', steps: ['Set paper, orientation and "register first" in package settings.', 'Click Print Preview, then print or download the PDF.', 'Use Transmittal to send a list of drawings issued.'] },
    ],
    terms: [{ name: 'Title block', meaning: 'Info box on each sheet (project, number, revision).' }, { name: 'Edit All', meaning: 'Split view to edit every sheet at once.' }, { name: 'Transmittal', meaning: 'A cover note listing which drawings were sent.' }],
    tips: ['PDFs always use the original file, so quality stays full.', 'Sheets with a 3D badge come from 3D Draft. Their image is shared with the sketch, so replace it in 3D Draft.'],
    tour: [

      { target: 'drawings-upload', title: 'Upload drawings', body: 'Add images or PDFs (or drop them on the page). Each file becomes a sheet with a title block and is saved to the wXp folder, so PDFs print at full quality.' },
      { target: 'drawings-link', title: 'Link from folder', body: 'Use drawings that are already in your wXp folder instead of uploading them again.' },
      { target: 'drawings-edit-all', title: 'Edit All', body: 'Edit every sheet in one split view: the document on the left, the editors on the right.' },
      { target: 'drawings-page-settings', title: 'Page settings', body: 'Paper size, orientation, title block details and whether the register sheet prints first.' },
      { target: 'drawings-view', title: 'Cards or list', body: 'Show the drawings as preview cards or as a compact list.' },
      { target: 'drawing-adjust', needs: 'a drawing with a file', title: 'Adjust', body: 'Opens the sheet editor: drag, zoom, rotate and zoom-to-area so the drawing sits right on the page.' },
      { target: 'drawing-details', needs: 'a drawing', title: 'Details', body: 'Drawing number, title, revision, status and notes for the title block.' },
      { target: 'drawings-transmittal', title: 'Transmittal', body: 'Make a transmittal: a cover note listing the drawings you are issuing.' },
      { target: 'drawings-print', title: 'Print Preview', body: 'See the whole package and print it or download the PDF.' },
      end('Upload your first drawing.'),
    ],
  },
  '3dDraft': {
    title: '3D Draft',
    summary: 'Upload 3D sketches/renders and lay them out as a presentation package with titles and notes.',
    tasks: [
      { title: 'Build a draft package', steps: ['Upload sketches.', 'Open each to pan, zoom, rotate and add a title and notes.', 'Page settings: paper, orientation, logo, several sketches per page.', 'Print or download the PDF.'] },
      { title: 'Use an approved sketch as a drawing', steps: ['Once the client approves, turn on "Insert into Drawings" on the sketch card or in the editor.', 'Set the shared number, title, status and paper with the \"Drawing sheet\" button.', 'All inserted views print together on one title-block sheet in Drawings. The 3D review pages are unchanged.'] },
    ],
    terms: [{ name: 'Insert into Drawings', meaning: 'Put this view on the combined 3D drawing sheet (one title block for all views).' }, { name: 'Reviewer page', meaning: 'An optional page for review notes.' }, { name: 'General notes', meaning: 'Notes printed on every page or only the last.' }],
    tips: ['Edit All Pages gives a live document on the left and editors on the right.'],
    tour: [

      { target: 'draft-tools', reveal: EDIT, title: '3D Draft tools', body: 'Page settings, the drawing-sheet button for approved views, preview, Edit All Pages and Print Preview.' },
      { target: 'draft-page-settings', reveal: EDIT, title: 'Page settings', body: 'Paper size, orientation, logo, notes panel, and fitting several sketches on one page.' },
      { target: 'draft-sketches', reveal: EDIT, title: 'Sketches', body: 'Each card is one sketch page: pan, zoom, rotate, add a title and notes, and turn on "Insert into Drawings" once the client approves it. With no sketches yet, click or drop images here.' },
      { target: 'draft-delete', reveal: EDIT, needs: 'a sketch', title: 'Delete a sketch', body: 'Removes the sketch from the package.' },
      { target: 'draft-print', reveal: EDIT, needs: 'a sketch', title: 'Print Preview', body: 'See every sketch page and print or save the PDF.' },
      end('Upload your first sketch.'),
    ],
  },
  business: {
    title: 'Business',
    summary: 'Run the company side of every job: clients, numbered documents, the job from enquiry to closed, payment stages, invoices, payments, costs against the quote, and a dashboard of what is owed.',
    tasks: [
      { title: 'Start a job for the open project', steps: ['Open the project in wXp.', 'Business ▸ Jobs ▸ New job (it takes the project name, client and BOQ total).', 'Pick or add the client.'] },
      { title: 'Quote, sign and bill', steps: ['In the job, press # next to Quote no. to give it the next number.', 'Set the quote amount (the calculator button copies the BOQ total).', 'When the client signs, press Mark quote signed: your usual payment stages are added.', 'Press Invoice on a stage to make its invoice, then Print / PDF.'] },
      { title: 'Record a payment', steps: ['Open the invoice.', 'Press Record payment (it fills in the balance).', 'Press Receipt to print the receipt.'] },
      { title: 'Variations and costs', steps: ['Variation gives the next V- number; set the amount and mark it Signed when the client signs.', 'Add a Cost for each purchase or labour payment, against a BOQ trade. Untick Paid for bills you still owe.'] },
    ],
    terms: [
      { name: 'Job', meaning: 'One project as a piece of business: client, stage, quote, money in and out.' },
      { name: 'Stage', meaning: 'Enquiry → Concept → Quoted → Signed → In progress → Invoiced → Closed (or Lost).' },
      { name: 'Contract', meaning: 'The signed quote plus signed variations.' },
      { name: 'Payment stage', meaning: 'A share of the contract you bill at a milestone, e.g. Deposit 30 %.' },
      { name: 'Due out', meaning: 'Costs you logged but have not paid yet.' },
      { name: 'Document number', meaning: 'Prefix-TYPE-YEAR-001, e.g. Q-2026-001. Never reused.' },
    ],
    tips: [
      'Clients, invoices and company details stay on this device and in your save file only.',
      'Restoring a save file adds its business records to yours; nothing is removed unless you deleted it.',
      'CSV gives your accountant every invoice, payment and cost in one spreadsheet file.',
      'Print / PDF: choose "Save as PDF" in the print window to make a PDF.',
    ],
    tour: [
      { target: 'biz-tabs', title: 'Business tabs', body: 'Dashboard, Jobs, Invoices, Clients, Suppliers and Settings. Everything here is for the whole company, not just the open project.' },
      { target: 'biz-kpis', reveal: ['biz:tab:dash'], title: 'Dashboard numbers', body: 'Live jobs, quotes waiting for a reply, money owed to you (and how much is overdue), bills you still have to pay, and what came in this month. Tap one to jump to it.' },
      { target: 'biz-by-stage', reveal: ['biz:tab:dash'], title: 'Jobs by stage', body: 'How many jobs sit at each stage, and what they are worth.' },
      { target: 'biz-follow', reveal: ['biz:tab:dash'], title: 'Needs a follow-up', body: 'Quotes waiting for an answer and overdue invoices. Tap one to open it.' },
      { target: 'biz-new-job', reveal: ['biz:tab:jobs'], title: 'New job', body: 'Makes a job for the open project: it takes the project name, the client and the BOQ total.' },
      { target: 'biz-jobs', reveal: ['biz:tab:jobs'], title: 'Your jobs', body: 'Live jobs first. Use the filter to see closed, lost or one stage only.' },
      { target: 'biz-stages', reveal: ['biz:job'], needs: 'a job', title: 'Client and stage', body: 'Pick the client and where the job is. Stages also move forward by themselves when you number a quote, sign it or raise invoices.' },
      { target: 'job-folder', reveal: ['biz:job'], needs: 'a job', title: 'Job folder', body: 'The folder in wXp ▸ Projects that holds this job’s SketchUp files, pictures and quotes. Change it if it is not named like the project.' },
      { target: 'biz-sketchup', reveal: ['biz:job'], needs: 'a job', title: 'Update from SketchUp', body: 'Brings the model into this job’s take-off. Open the job’s project first.' },
      { target: 'biz-job-money', reveal: ['biz:job'], needs: 'a job', title: 'The money on this job', body: 'Contract (quote + signed variations), invoiced, paid, owed, costs and profit.' },
      { target: 'biz-quote', reveal: ['biz:job'], needs: 'a job', title: 'Rough estimate and quote', body: 'Press # to give the estimate or quote its number. The calculator button copies the BOQ total. Mark quote signed when the client signs: work starts then.' },
      { target: 'biz-pay-stages', reveal: ['biz:job'], needs: 'a job', title: 'Payment stages', body: 'Deposit, milestones and completion as % of the contract. Invoice makes the numbered invoice for that stage.' },
      { target: 'biz-variations', reveal: ['biz:job'], needs: 'a job', title: 'Variations', body: 'Extra or changed work, each with its own number. Only signed variations count in the contract.' },
      { target: 'biz-costs', reveal: ['biz:job'], needs: 'a job', title: 'Costs', body: 'What you spend, against a BOQ trade. The bars compare spending with what the BOQ allowed for each trade.' },
      { target: 'biz-new-invoice', reveal: ['biz:tab:invoices'], title: 'Invoices', body: 'Every invoice with what is still owing. New invoice makes a blank numbered invoice for anything not in a payment stage.' },
      { target: 'biz-inv-lines', reveal: ['biz:invoice'], needs: 'an invoice', title: 'Invoice lines and GST', body: 'Edit the lines; tick GST to add it at your rate.' },
      { target: 'biz-payments', reveal: ['biz:invoice'], needs: 'an invoice', title: 'Payments received', body: 'Record payment fills in the balance and gives the payment a receipt number. Receipt prints it.' },
      { target: 'biz-inv-print', reveal: ['biz:invoice'], needs: 'an invoice', title: 'Print the invoice', body: 'Shows the invoice on paper with your company details and payment lines. Choose "Save as PDF" in the print window for a PDF.' },
      { target: 'biz-new-client', reveal: ['biz:tab:clients'], title: 'Clients', body: 'Your contact book. Kept on this device and in your save file only, never online.' },
      { target: 'biz-company', reveal: ['biz:tab:settings'], title: 'Company details', body: 'Name, address, phone, email and bank lines printed on every invoice and receipt.' },
      { target: 'biz-numbering', reveal: ['biz:tab:settings'], title: 'Document numbers', body: 'An optional short company prefix, and the next number for each kind of document.' },
      { target: 'biz-tax', reveal: ['biz:tab:settings'], title: 'GST and payment terms', body: 'GST is off until you switch it on. Set how many days an invoice is due after.' },
      { target: 'biz-default-stages', reveal: ['biz:tab:settings'], title: 'Your usual payment stages', body: 'Added to a job when its quote is signed. You can change them per job.' },
      { target: 'biz-csv', title: 'CSV for your accountant', body: 'Every invoice, payment and cost in one spreadsheet file.' },
      end('Press New job to start with the open project.'),
    ],
  },
  invoice: {
    title: 'Invoice',
    summary: 'Make a progress-claim invoice from the project value, payments received and signature.',
    tasks: [{ title: 'Create an invoice', steps: ['Check company and bank details.', 'Choose % base: full project or materials only.', 'Click Add Line for each claim, e.g. "Slab — 30%".', 'Add payments already received.', 'Sign, then download the PDF.'] }],
    terms: [{ name: '% base', meaning: 'Whether percentages apply to the full project or materials only.' }, { name: 'Payments received', meaning: 'Money already paid; subtracted from the balance due.' }],
    tips: ['Invoice number and date print at the top right.'],
    tour: [

      { target: 'invoice-branding', reveal: EDIT, title: 'Company branding', body: 'Your company name, address, phone, email and logo on the invoice — or the wXp default.' },
      { target: 'invoice-base', reveal: EDIT, title: 'Invoice info & % base', body: 'Choose whether claim percentages are of the full project cost or of materials only.' },
      { target: 'invoice-lines', reveal: EDIT, title: 'Line items', body: 'Each line is a claim as a % of the project (or materials), e.g. "Slab — 30%". The amount is worked out for you.' },
      { target: 'invoice-add-line', only: 'desktop', title: 'Add Line', body: 'Adds a claim line.' },
      { target: 'invoice-payments', only: 'desktop', title: 'Payments received', body: 'Money already paid is taken off the balance owing. Switch it on to show it on the invoice.' },
      { target: 'invoice-bank', reveal: EDIT, title: 'Payment details', body: 'The bank details the client pays into.' },
      { target: 'invoice-signature', reveal: EDIT, title: 'Signature', body: 'Sign digitally, or leave it off to sign by hand after printing.' },
      PRINT,
      end('Add your first claim line.'),
    ],
  },
  rentInvoice: {
    title: 'Rental Invoice',
    summary: 'Bill rent with bill-from/bill-to details, line items, payment advice and a signature.',
    tasks: [{ title: 'Create a rental invoice', steps: ['Fill Bill From and Bill To.', 'Click Add Line for each rental charge.', 'Click Sync from line items to set the amount due.', 'Add payment advice (bank details).', 'Sign and download the PDF.'] }],
    terms: [{ name: 'Payment advice', meaning: 'Bank details the tenant pays into.' }, { name: 'Amount due', meaning: 'Total to pay — sync it from the line items.' }],
    tips: ['Your signature is saved as a link and reused.'],
    tour: [

      { target: 'rent-bill-from', reveal: EDIT, title: 'Bill From', body: 'Who the rent is paid to.' },
      { target: 'rent-bill-to', reveal: EDIT, title: 'Bill To', body: 'The tenant and their address.' },
      { target: 'rent-lines', reveal: EDIT, title: 'Line items', body: 'One line per rental charge (month, bond, utilities…).' },
      { target: 'rent-add-line', only: 'desktop', title: 'Add Line Item', body: 'Adds a rental charge.' },
      { target: 'rent-sync', only: 'desktop', title: 'Sync amount due', body: 'Sets the amount due to the total of your line items.' },
      { target: 'rent-payment', reveal: EDIT, title: 'Payment advice', body: 'The bank details the tenant pays into, and the amount due.' },
      { target: 'rent-signature', reveal: EDIT, title: 'Signature', body: 'Your signature is saved and reused on the next invoice.' },
      PRINT,
      end('Fill in Bill From / Bill To.'),
    ],
  },
  poster: {
    title: 'Marketing Poster',
    summary: 'A branded poster with your services, render gallery and contact details.',
    tasks: [{ title: 'Make a poster', steps: ['Edit company name, tagline and services.', 'Add renders to the gallery.', 'Check contact info, then print or save PDF.'] }],
    terms: [{ name: 'Gallery', meaning: 'Images of past or proposed work.' }, { name: 'Badges', meaning: 'Short highlights like "Licensed builder".' }],
    tips: ['Ctrl+P prints the poster.'],
    tour: [

      { target: 'poster-headline', reveal: EDIT, title: 'Headline', body: 'The big headline and subtitle at the top of the poster.' },
      { target: 'poster-branding', reveal: EDIT, title: 'Company branding', body: 'Company name, tagline and logo.' },
      { target: 'poster-images', reveal: EDIT, title: 'Images', body: 'Your render gallery and floor plan. Remove or replace any image.' },
      { target: 'poster-badges', reveal: EDIT, title: 'Feature badges', body: 'Short highlights in the bottom banner, like "Licensed builder".' },
      { target: 'poster-features', reveal: EDIT, title: 'Features', body: 'Your services or selling points, with an icon each.' },
      { target: 'poster-contact', reveal: EDIT, title: 'Contact', body: 'Phone, email, WhatsApp and address printed on the poster.' },
      PRINT,
      end('Edit your company details.'),
    ],
  },
  photoId: {
    title: 'Passport Photo Sheet',
    summary: 'Print passport/ID photos for staff or workers on one sheet.',
    tasks: [{ title: 'Make a photo sheet', steps: ['Upload a photo.', 'Set the size and how many copies.', 'Print the sheet.'] }],
    terms: [],
    tips: ['Use a clear face photo with a plain background.'],
    tour: [

      { target: 'photo-header', reveal: EDIT, title: 'Passport photo sheet', body: 'Upload photos, place them on a 3×3 A4 grid (35×45 mm each), then preview and print.' },
      { target: 'photo-upload', reveal: EDIT, title: 'Photos', body: 'Upload or drop photos here, then tap one to select it.' },
      { target: 'photo-grid', reveal: EDIT, title: 'A4 layout', body: 'Tap a square to put the selected photo there, or fill all 9 with it.' },
      end('Upload a photo.'),
    ],
  },
};

export const BASICS_TOUR: TourStep[] = [
  { target: 'page-tabs', title: 'Your daily pages', body: 'On a computer the five pages you use every day sit up front: BOQ ▾ (pick a category), Take-Off, Drawings, 3D Draft and Prices. On a phone tap this button to pick a page.' },
  { target: 'sections', title: 'More pages', body: 'Everything you need less often: cover page, timber, supplier compare, dashboard, invoice, rent invoice, poster and photo ID. On a phone the Section button picks Estimate, Drawings, Publish or Marketing.' },
  { target: 'menus', only: 'desktop', title: 'Menus', body: 'File (projects, import, export, and in the Windows app Switch to wXp Beta: the test version with its own separate data), Edit (undo, redo), View (computer or phone layout) and Backup (save to or restore from your wXp folder).' },
  { target: 'project', title: 'Project', body: 'The project you are working on. Click to switch project, start a new one or save.' },
  { target: 'search', title: 'Search everything (Ctrl+K)', body: 'Find any page, BOQ item, material, price, supplier, drawing, invoice or note by typing a word or an amount like 599. Pick a result to jump straight to it.' },
  { target: 'undo', title: 'Undo', body: 'Undo your last change (Ctrl+Z). The small arrow next to it jumps back several steps at once.' },
  { target: 'save-status', only: 'desktop', title: 'Saved / Unsaved', body: 'Your work saves itself on this device. This shows whether the last change is saved yet.' },
  { target: 'notepad', title: 'Notepad', body: 'Quick notes for the project. Press Ctrl+Shift+Space anywhere to record a voice note — it is turned into text and saved here.' },
  { target: 'activity-log', title: 'Activity log', body: 'Every backup, restore and error is listed here. A red dot means something failed — open it to read the error, copy it, or retry.' },
  { target: 'page-help', only: 'desktop', title: 'Page help (F1)', body: 'Opens this help for whatever page you are on: how-tos, what things mean and this tour.' },
  { target: 'nav-menu', only: 'phone', title: 'Menu', body: 'The computer\'s menu bar: File, Edit, View, Backup, Final Package, Print, Help — and "Help for this page".' },
  { target: ['final-package', 'nav-package'], title: 'Final Package', body: 'All your documents (summary, BOQ, invoice, cover, drawings…) as one PDF, ready to hand to the client.' },
  { target: ['overview-panel', 'dock-overview', 'nav-overview'], title: 'Project Overview', body: 'The project at a glance. Every total says which estimate it is: BOQ total (pick Final List, Base or a build), Rough estimate (Take-Off step 1) and Take-off materials. Below: What\'s left to do, how many rows are priced, and cost per category. The gear opens Project Settings.' },
  { target: ['prices-panel', 'dock-prices', 'nav-prices'], title: 'Prices', body: 'The shared price database for every project: materials, sizes, supplier quotes and your saved links. Linked BOQ rows update when a price changes.' },
  { target: 'win-bar-work', only: 'desktop', title: 'Free floating windows', body: 'Every part of the app is a window you can move: drag its title bar anywhere, drag any edge or corner to resize it. Drop a window on the left or right edge of the screen to snap it to that half (a corner = a quarter, the top = fill the app). Two windows side by side share their border: drag it and both resize. Double-click a title bar to fill the app; double-click again to put it back.' },
  { target: 'win-snap', only: 'desktop', title: 'Snap and open beside', body: 'This button snaps the window to a half or a quarter, and "Open beside this one" puts another page (BOQ, Take-Off, Drawings, 3D Draft or Prices) next to it in its own window — so you can see the 3D and the drawings, or the Take-Off and the BOQ, at the same time.' },
  { target: 'win-min', only: 'desktop', title: 'Minimise', body: 'The − button tucks a window away into the dock bar at the bottom. Click it there to bring it back exactly as it was.' },
  { target: 'win-max', only: 'desktop', title: 'Maximise / restore', body: 'Fills the app with this window and hides the others (they wait in the dock bar). Click it again, or Restore in the dock bar, to put the other windows back.' },
  { target: 'dock-pairs', only: 'desktop', title: 'Side by side', body: 'Ready-made pairs in one click: Take-Off + BOQ, 3D Draft + Drawings, Drawings + Take-Off, BOQ + Prices. The rest of the windows wait in the dock.' },
  { target: ['dock-reset', 'reset-view'], only: 'desktop', title: 'Reset view (Ctrl+Alt+0)', body: 'One button puts everything back: every window to its starting place and size, extra windows, Prices, Notes and Calc closed, panels folded back, zoom 100 %, pages scrolled to the top. Your data and Look settings are not touched.' },
  { target: 'look-open', only: 'desktop', title: 'Preferences', body: 'Theme (dark teal, light, high contrast, classic), accent colour, text size, table spacing and the desk wallpaper (your own picture is kept at full quality). Also hover help (how long to rest the pointer before a small card explains a button or heading, or off) and whether windows snap to screen edges. Kept on this device only.' },
  { target: 'backup-banner', needs: 'the backup reminder', title: 'Backup reminder', body: 'One slim line when a backup is over 7 days old. Back up now, export a save file, or Later hides it for 7 days.' },
  { target: 'dock', only: 'desktop', title: 'Dock bar', body: 'Every window lives here: Overview, BOQ, Take-Off, Drawings, 3D Draft, Prices, Notes and Calc. Shift-click a page to open it beside the one you are in. Lit = open, a glowing dot = minimised, grey = closed. Click to open, restore or minimise. The layout is remembered on this computer (separately for desktop and laptop size) and never goes in a save file; the Reset layout button at the top puts it back.' },
  { target: 'nav-work', only: 'phone', title: 'Work', body: 'Back to the page you are working on.' },
  { target: 'phone-mode', only: 'phone', needs: 'a page you can edit', title: 'View | Edit', body: 'View shows the page like the computer (or the finished document); Edit shows big, easy-to-tap cards and forms.' },
  end('That is the whole app.'),
];

export const GLOBAL_TIPS: string[] = [
  'F1 opens this help for whatever page you are on.',
  'Numpad + or Ctrl+K searches everything — tabs, items, prices, drawings, notes. Picking a result jumps to the row and keeps it highlighted until you hover over it; Priority mode puts your chosen section (e.g. BOQ) first. Your last search is pre-filled and highlighted — press Enter to re-run it or type to replace it; recent searches can be picked, edited, removed (✕) or cleared.',
  'Prices window (dock bar ▸ Prices) is the shared price database.',
  'Windows: drag a title bar to move, drag an edge to resize, drop on a screen edge to snap side by side. − minimises to the dock bar, the square maximises, ✕ closes. Reset view (Ctrl+Alt+0) puts everything back.',
  'Export JSON (Ctrl+Shift+E) before handing the project to someone else.',
];

export function pageHelpFor(activeCategoryId: string): PageHelp {
  return PAGE_HELP[activeCategoryId] || PAGE_HELP.boq;
}
