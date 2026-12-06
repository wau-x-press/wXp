// Page Help Desk content — one entry per page/tab. Keyed by activeCategoryId
// (any BOQ category id falls back to 'boq'). RULE: when you add or change a page
// or feature, update its entry here so the help stays wired to the system.
//
// Tour targets: a CSS selector list (e.g. '[data-tour="builds"]', '[aria-label="Notepad"]')
// or 'text:Label' to point at a visible button/heading/column header by its text.
// Steps whose target isn't on screen are skipped automatically (phone vs desktop).

export interface HelpTask { title: string; steps: string[]; }
export interface HelpTerm { name: string; meaning: string; }
export interface TourStep { target?: string; title: string; body: string; }
export interface PageHelp {
  title: string;
  summary: string;
  tasks: HelpTask[];
  terms: HelpTerm[];
  tips: string[];
  tour: TourStep[];
}

/* Shared steps — the parts of the screen that are always there */
const TABS: TourStep = { target: '[data-tour="top-tabs"]', title: 'Main sections', body: 'The app is split into 4 sections. ESTIMATE = BOQ, timber, supplier compare, dashboard. DRAWINGS = cover, drawing register, 3D draft. PUBLISH = tax and rental invoices. MARKETING = poster and photo ID. Click a section to jump to its first page.' };
const HEADER: TourStep[] = [
  { target: '[aria-label="Quick search"]', title: 'Search everything (Ctrl+K)', body: 'Find any tab, BOQ item, material, price, supplier, drawing, invoice or note by typing a word or an amount like 599. Pick a result to jump straight to it — the page opens, scrolls to that row and highlights it for a few seconds. Switch to Priority (top right) and click sections in the order you want: your #1 section shows first in the brightest text, and each next section is a different colour and a little dimmer.' },
  { target: '[aria-label="Notepad"]', title: 'Notepad', body: 'Quick notes for the project. Press Ctrl+Shift+Space anywhere to record a voice note — it is turned into text and saved here automatically, tagged with the page you were on.' },
  { target: '[aria-label="Activity log"]', title: 'Activity log', body: 'Every backup, restore and error is listed here. A red dot means something failed — open it to read the error, copy it, or retry.' },
  { target: 'text:Help, [aria-label="Help for this page"]', title: 'This Help Desk (F1)', body: 'Press it on any page to get how-tos, meanings and this tour for that page.' },
];
const PRICES: TourStep = { target: 'text:Prices', title: 'Prices panel', body: 'The shared price database for every project: materials, sizes, supplier quotes and your saved links. Open it to add or update prices — linked BOQ rows update with them.' };
const end = (body: string): TourStep => ({ title: 'You are ready', body: `${body} Press F1 anytime to come back to this help.` });

export const PAGE_HELP: Record<string, PageHelp> = {
  boq: {
    title: 'Bill of Quantities (BOQ)',
    summary: 'List every material for this category with its size, quantity, unit and rate. Totals add up automatically into the project estimate, reports and invoices.',
    tasks: [
      { title: 'Add an item fast', steps: ['Press Ctrl+Enter. A new row opens with Description ready.', 'Type the description, e.g. "Formply". Suggestions pop up — ↑/↓ then Enter to pick.', 'Tab → Size: pick a size from the list, or Tab again for no size.', 'Tab → Qty: type a number or maths like 2*3.6.', 'Tab → Unit, Tab → Rate. Press Enter on Rate to start the next row.'] },
      { title: 'Link a rate from the price database', steps: ['Click the link icon in the Rate column (or press Space on Rate).', 'Search the material; pick the price you want. Typing searches the whole price database (best matches for the row first) — short forms like c/s, cs, 38x12 or 38×12 all work.', 'Estimated (EST) prices show their timber section and length, e.g. \"150×38 · 3.3m\" (found from the estimate, its source quote line or the material\'s sizes), plus a line saying which quote line they came from, how they were scaled, the margin and the date. Hover a row for the full trace. A red \"section unknown\" chip means the app could not work out the section — repair it from the 💡 Efficiency tab.', 'Each price is listed only once. Identical prices from several quotes are shown as one row (the newest) with \"also in N other quotes\" — hover to see which.', 'A small card asks Keep or Change. Keep = done; the description is remembered so next time it links instantly.', 'Green link icon = linked. Pencil = typed by hand.'] },
      { title: 'Use a qty formula', steps: ['In Qty type = then the maths, e.g. =[3.1]*4.', '[3.1] means "the qty of row 3.1". When that row changes, this one updates.', 'Type @ to pick a row from a list instead of typing its number.', 'A red dot means the formula has an error — hover to read it.'] },
      { title: 'Compare build versions', steps: ['Click "+ Build version". It starts as a copy of the base quantities.', 'Change only what is different in the build\'s Qty column.', 'Changed cells are shaded and show +K / −K against the base.', 'The Builds bar shows each build\'s grand total and the difference.', 'Build ⋮ menu: rename, describe, copy base quantities again, delete.', 'Link one row to a different supplier: click the 🔗 rate in the build column, pick a price (or type one). Rows marked "Base" follow the base rate; linked rows show the supplier name with a green (quote) or amber (typed) dot. "Use base rate" undoes it.'] },
      { title: 'Price a build from another hardware', steps: ['Select the build in the Builds bar, then click "Price <build>".', 'Choose the hardware\'s supplier quote and click "Apply quote prices". Rows not in the quote keep the base price.', 'Type any rate by hand in Build rate. It is marked Manual and kept when you re-apply a quote.', 'Untick a row to remove it from this build only, or use "Add item" to add items only to this build.', 'Open "Compare with base" to see each category, the grand totals and the saving or extra cost. The base build is never changed.'] },
      { title: 'Pick the best price (Final List)', steps: ['Price a build from each hardware (e.g. Hardware A, Hardware B) with "Price <build>".', 'Lock the rows that are final — only locked & complete rows go into the Final List.', 'Click "Final List" in the Builds bar (or Ctrl+K → Open Final List).', 'Choose whose quantities to use: Base or any build.', 'The cheapest hardware is picked for each row (★). Click another price to override; the ↺ button resets it to cheapest.', '"no price" means that hardware has no rate for the row — it is never picked as cheapest.', 'The footer shows each hardware\'s total, the Final List total and the saving. The Overview shows the Final List by default — change it with "Showing estimate".'] },
      { title: 'Deliver the Final Package', steps: ['Click "Final Package" in the header (or Ctrl+K → Open Final Package).', 'Pick "Which estimate?" — Final List, Base or a build. Summary, BOQ and Invoice all use it so totals agree.', 'Tick documents and drag them into order. Each shows its paper (A4/A3, portrait/landscape) and a Ready / Missing info / Empty badge. Click one to jump to it in the preview.', 'The preview shows every page at its real size: drag to move, Ctrl+wheel or pinch to zoom, or use Fit page / Fit width.', 'Press "Proof (light)" as often as you like — a small PDF with a DRAFT stamp, downloaded only, never saved to the wXp folder.', 'When everything is right press "Final: Print & Save". It confirms, then downloads the full-quality PDF (FINAL – Rev N) and saves it to wXp Files/Final Packages/<project>. Older finals go to the Drive bin (keep 1, or 2 with the toggle).', 'If nothing changed since the last Final, it does not upload again — it opens the saved one.'] },
      { title: 'Edit with split view (live print preview)', steps: ['Click Split view. The right side shows the document exactly as it prints in the Final Package.', 'Hover the preview and hold Ctrl (⌘ on Mac) while scrolling to zoom; scroll or drag to move around. Fit page resets, Fit width fills the panel; ‹ › step through sheets.', 'Drag the grab bar between the two sides to resize the preview (double-click it, or Reset layout, to restore).', 'The bar above the preview sets: In package on/off, which estimate (Final List / Base / build), and paper size / orientation where the document allows it.', 'In the Final Package, press the pencil on any document (or click a sheet → "Edit this page") to jump straight to it with split view open. Press "Back to Package" when done to cross-check and print.'] },
      { title: 'Search inside quotes', steps: ['Prices → Quotes: type in the search box to search suppliers, quote refs, dates and every line (description, size, code, unit, amount).', 'Words match in any order; small typos, plurals, sizes written any way (100x50, 100 x 50) and amounts with or without K or commas still match.', 'Matching quotes open by themselves and only matching lines show, highlighted. Press "Show all N lines" for the rest, or "See more" for more quotes.', 'In Ctrl+K, picking a quote line jumps straight to that line and flashes it. Each group shows 5 results — press "See more" for the rest.'] },
      { title: 'See where a rate comes from', steps: ['Click a linked rate. The "Linked to" card at the top shows the supplier, description, size, unit, price, quote date and link type.', 'Press "Go to quote" to jump to that price in the Price Database.', 'The search, Type rate and Use base rate options are underneath to change it.', 'A thin dotted underline on a rate means it was auto-estimated — hover it to see how it was worked out. Search "estimated" in Ctrl+K to find all of them.'] },
      { title: 'Use the same timber from another row', steps: ['Open the Size list on the row (e.g. Window Board Surround). If its size has no rate, matches show straight away under "Same timber used elsewhere" — or type the section, e.g. 150x38.', 'Matches come from every BOQ row, My Links and saved descriptions, ignoring HWD/DAR, mm, spacing and length (150x38 finds "HWD 150×38mm X 3M").', 'Click one: the size and the same rate are linked, and the size is saved to this material for next time.'] },
      { title: 'Use a size from another material', steps: ['Open the Size list on any row. Sizes from other materials are listed under "From other materials".', 'Pick one. If that size already has a rate, it is added to this material and linked to the same price.', 'If different materials have different rates for that size, a small box lists each rate with its material, supplier and date — pick the one to use.', 'The Efficiency tab lists sizes whose rates disagree between materials.'] },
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
      { target: '[data-tour="sticky-note"]', title: 'Sticky notes', body: 'Hover a row and click the little note icon beside the lock to leave yourself a reminder (e.g. "check size on site"). Rows with a note show a yellow note icon — hover it to read the note. When you have dealt with it, click it and press "Done — clear note".' },
      { target: '[data-tour="boq-group"]', title: 'Group rows', body: 'Rows show in number order (2.3, 2.4 … 2.10) by default. Press Group to sort them into Locked & complete (top), In progress, Needs attention (no rate, no qty, unlinked or a formula problem) and Off (bottom). Click a group header to fold it. Grouping only changes what you see; numbers and saved order never change. Drag-to-reorder is off while grouped. Finished rows (switched on and locked) are dark charcoal cards with a green edge and green lock.' },
      { target: '[aria-label="Category options"]', title: 'Category tabs', body: 'Each BOQ category (Formwork, Concrete, Roofing…) is its own tab. Use the ⋮ next to a tab to rename or delete it, and + to add a new category.' },
      { target: '[data-tour="builds"]', title: 'Builds bar', body: 'Base is your main estimate. "+ Build version" makes a copy you can change to try another option. Each button shows that build\'s total and how much more (amber) or less (green) it costs than base. Every build card has its own "Price <build>" button to price it from another hardware\'s quote, change rates by hand, and remove or add items for that build only — the base is never touched.' },
      { target: '[data-tour="final-list"]', title: 'Final List — best price', body: 'Click Final List to compare your Base estimate against every build that has its own rates (e.g. a Hardware A or Hardware B build). It shows your locked rows with each price side by side, picks the cheapest (★) automatically and lets you click another price to override. Choose whose quantities to use (Base or a build). The button shows the Final List grand total.' },
      { target: '[data-tour="build-missing"]', title: 'Missing build quantities', body: 'If a build has no quantity saved for some items it shows the base qty and this amber banner appears. Click \"Fill from base\" to save the base qty for just those items — anything you already changed is kept. Items you add to the base later automatically follow the base in every build.' },
      { target: '[data-tour="build-col-price"]', title: 'Build column header', body: 'Each build column shows its name, the supplier it is priced from, and a Price button. Underneath are Qty, Rate and Total. A coloured rate means it differs from base (green dot = from quote, amber dot = typed by you). Total shows the + / − difference only when the row really changed; otherwise it shows a grey \"Base\" label, and removed rows show \"Removed\".' },
      { target: '[data-tour="build-pricing"]', title: 'Price this build', body: 'Pick the hardware\'s supplier quote and click "Apply quote prices". Badges show where each rate came from: Quote (from that hardware), Manual (typed by you, kept when you re-apply), Base price (not in the quote, so the base rate is used). Untick a row to remove it from this build, use "Add item" for build-only items, and open "Compare with base" to see the saving or extra cost per category.' },
      { target: 'text:ON', title: 'ON switch', body: 'Turn a row off to leave it out of every total without deleting it. Handy for optional items.' },
      { target: 'text:#', title: 'Item number & lock', body: 'The number (e.g. 1.2) is used in qty formulas like =[1.2]*2. The lock next to it freezes the row so it cannot be changed by mistake.' },
      { target: 'text:Description', title: 'Description', body: 'Type what the material is. Suggestions from your price database and saved descriptions pop up — pick one to fill size and rate for you.' },
      { target: 'text:Size', title: 'Size', body: 'Pick the size. Each size has its own price, so changing size resets the rate to that size\'s price (or "no rate" if it has none yet).' },
      { target: 'text:Qty', title: 'Qty', body: 'Type a number, maths like 2*3.6, or a formula like =[3.1]*4 that follows another row. Type @ to pick a row to link.' },
      { target: 'text:Rate (K)', title: 'Rate', body: 'Price per unit in Kina. Green link = coming from the price database and updates when the price changes. Pencil = typed by hand.' },
      { target: '[aria-label="Link to rate"], [aria-label="Lookup price from database"]', title: 'Link to a rate', body: 'Click this to search the price database and link a price to the row. Next time the same description links instantly.' },
      { target: 'text:Total (K)', title: 'Total', body: 'Qty × Rate, calculated for you. All row totals add up into the category subtotal at the bottom and the project grand total.' },
      { target: '[aria-label="Add Build Version"]', title: 'Add build column', body: 'Same as "+ Build version" — adds a column to try different quantities side by side.' },
      { target: '[aria-label="Item actions"]', title: 'Row menu', body: 'Duplicate the row, move it to another category, or delete it.' },
      { target: '[data-tour="mobile-search"]', title: 'Search items', body: 'Type to filter the list. Tap any row to open its edit card — change size, qty and rate there. Use the arrows to move rows up or down.' },
      { target: '[data-tour="bottom-bar"]', title: 'Totals bar', body: 'Category subtotal and project grand total, plus Add Item. When a build is selected it shows that build\'s total.' },
      end('Press Ctrl+Enter to add your first item.'),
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
    tour: [{ title: 'Timber Schedule', body: 'Top: enter the pieces you need. Below: the optimised cut plan showing how each stock length is cut, total lengths to buy and waste.' }, end('Enter your first piece.')],
  },
  compare: {
    title: 'Supplier Compare',
    summary: 'Compare prices from different suppliers for the same materials and see who is cheapest.',
    tasks: [{ title: 'Compare quotes', steps: ['Add quotes from at least 2 suppliers in the Prices panel.', 'Open this page — materials quoted by both appear side by side.', 'The cheapest price is highlighted.', 'Link the cheaper price to your BOQ rows.'] }],
    terms: [{ name: 'Quote', meaning: 'A supplier price for a material, with its date.' }, { name: 'Shared item', meaning: 'A material quoted by more than one supplier.' }],
    tips: ['Rates older than 90 days are flagged as stale in the 💡 Efficiency tab.'],
    tour: [{ target: 'text:Compare supplier quotes, text:No Shared Items Found', title: 'Nothing to compare yet', body: 'You need quotes from 2 or more suppliers for the same materials. Add them in the Prices panel.' }, { title: 'How to read it', body: 'Each row is a material, each column a supplier. Lowest price is highlighted so you can pick it.' }, end('Add supplier quotes to start comparing.')],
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
    tour: [{ title: 'Dashboard', body: 'Scroll down: summary totals at the top, then cost breakdown charts, price alerts (prices that changed), purchase orders and reports you can download as PDF.' }, { target: '[data-tour="builds-final"]', title: 'Builds & Final', body: 'Separate totals for the base, each build, "All from" each hardware (locked rows) and the Final List (best price). "Open Final List" opens the picker.' }, { target: '[data-tour="overview-source"]', title: 'Overview estimate', body: 'The Overview panel shows one estimate. It defaults to the Final List; change it here to Base or any build.' }, end('Review your totals.')],
  },
  cover: {
    title: 'Cover Page',
    summary: 'The first page of your drawing package: company branding, project details, a 3D render and signature.',
    tasks: [{ title: 'Set up the cover', steps: ['Fill company and project details on the right.', 'Upload a render; drag it or use the arrows and zoom slider to frame it.', 'Pick a layout (Classic, Full-bleed, Minimal), A4/A3 and orientation.', 'Click Draw Signature to sign.', 'Ctrl+P to print or save as PDF.'] }],
    terms: [{ name: 'Layout', meaning: 'Overall look of the cover page.' }, { name: 'Orientation', meaning: 'Portrait or landscape.' }, { name: 'Render', meaning: 'The 3D image of the building.' }],
    tips: ['The preview on the left is exactly what prints.', 'Scroll the settings — the preview follows the section you are in.'],
    tour: [
      { target: '[aria-label="Cover layout"]', title: 'Layout', body: 'Classic, Full-bleed (image fills the page) or Minimal. Changes the preview instantly.' },
      { target: '[aria-label="Render zoom"]', title: 'Frame the render', body: 'Zoom the 3D render in or out. Use the arrow buttons beside it to move the image into place.' },
      { target: 'text:Draw Signature, text:Edit', title: 'Signature', body: 'Sign with your finger or mouse. It prints on the cover.' },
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
      { target: 'text:Drawing Register', title: 'Drawing Register', body: 'All your drawings for this project. Cards show a live preview of each printed sheet.' },
      { target: 'text:Upload drawings', title: 'Upload', body: 'Add images or PDFs. They save to the wXp folder so the PDF prints at full quality.' },
      { target: 'text:Adjust', title: 'Adjust', body: 'Opens the sheet editor: drag, zoom, rotate and zoom-to-area so the drawing sits right on the page.' },
      { target: 'text:Details', title: 'Details', body: 'Drawing number, title, revision and notes for the title block.' },
      { target: 'text:Edit All', title: 'Edit All', body: 'Edit every sheet in one split view: document on the left, editors on the right.' },
      { target: 'text:Transmittal', title: 'Transmittal', body: 'Make a transmittal listing the drawings you are issuing.' },
      { target: 'text:Print Preview', title: 'Print Preview', body: 'See the whole package and download the PDF.' },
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
      { target: 'text:3D Draft Sketches', title: '3D Draft Sketches', body: 'Each card is one sketch page. Use the arrows or drag to reorder.' },
      { target: 'text:Page settings', title: 'Page settings', body: 'Paper size, orientation, same layout for all pages, logo, notes panel, and fitting several sketches per page.' },
      { target: '[aria-label="Delete sketch"]', title: 'Delete', body: 'Remove a sketch from the package.' },
      end('Upload your first sketch.'),
    ],
  },
  invoice: {
    title: 'Invoice',
    summary: 'Make a progress-claim invoice from the project value, payments received and signature.',
    tasks: [{ title: 'Create an invoice', steps: ['Check company and bank details.', 'Choose % base: full project or materials only.', 'Click Add Line for each claim, e.g. "Slab — 30%".', 'Add payments already received.', 'Sign, then download the PDF.'] }],
    terms: [{ name: '% base', meaning: 'Whether percentages apply to the full project or materials only.' }, { name: 'Payments received', meaning: 'Money already paid; subtracted from the balance due.' }],
    tips: ['Invoice number and date print at the top right.'],
    tour: [
      { target: 'text:Add Line', title: 'Line items', body: 'Each line is a claim as a % of the project (or materials). The amount is calculated for you.' },
      { target: '[aria-label="Delete line item"]', title: 'Remove a line', body: 'Delete a claim line you don\'t need.' },
      { target: '[aria-label="Delete payment"]', title: 'Payments', body: 'Payments already received reduce the balance due.' },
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
      { target: 'text:Add Line', title: 'Line items', body: 'One line per rental charge (month, bond, utilities…).' },
      { target: 'text:Sync from line items, [aria-label="Sync amount due with grand total"]', title: 'Sync amount due', body: 'Sets the amount due to the total of your line items.' },
      end('Fill in Bill From / Bill To.'),
    ],
  },
  poster: {
    title: 'Marketing Poster',
    summary: 'A branded poster with your services, render gallery and contact details.',
    tasks: [{ title: 'Make a poster', steps: ['Edit company name, tagline and services.', 'Add renders to the gallery.', 'Check contact info, then print or save PDF.'] }],
    terms: [{ name: 'Gallery', meaning: 'Images of past or proposed work.' }, { name: 'Badges', meaning: 'Short highlights like "Licensed builder".' }],
    tips: ['Ctrl+P prints the poster.'],
    tour: [{ target: '[aria-label="Add"]', title: 'Add items', body: 'Add services or badges to the poster.' }, { target: '[aria-label="Remove image"]', title: 'Gallery', body: 'Your render images. Remove or replace any.' }, end('Edit your company details.')],
  },
  photoId: {
    title: 'Passport Photo Sheet',
    summary: 'Print passport/ID photos for staff or workers on one sheet.',
    tasks: [{ title: 'Make a photo sheet', steps: ['Upload a photo.', 'Set the size and how many copies.', 'Print the sheet.'] }],
    terms: [],
    tips: ['Use a clear face photo with a plain background.'],
    tour: [{ target: 'text:Passport Photo Sheet', title: 'Photo sheet', body: 'Preview of the printed sheet.' }, { target: 'text:Photos', title: 'Photos', body: 'Upload and manage the photos to print.' }, end('Upload a photo.')],
  },
};

export const BASICS_TOUR: TourStep[] = [TABS, PRICES, ...HEADER];

export const GLOBAL_TIPS: string[] = [
  'F1 opens this help for whatever page you are on.',
  'Numpad + or Ctrl+K searches everything — tabs, items, prices, drawings, notes. Picking a result jumps to the row and keeps it highlighted until you hover over it; Priority mode puts your chosen section (e.g. BOQ) first. Your last search is pre-filled and highlighted — press Enter to re-run it or type to replace it; recent searches can be picked, edited, removed (✕) or cleared.',
  'Prices panel (right edge) is the shared price database.',
  'Export Workspace (Ctrl+Shift+E) before handing the project to someone else.',
];

export function pageHelpFor(activeCategoryId: string): PageHelp {
  return PAGE_HELP[activeCategoryId] || PAGE_HELP.boq;
}
