/**
 * ┌─────────────────────────────────────────────────────────────────────┐
 * │  ⚠️  MANDATORY: UPDATE THIS FILE WITH EVERY PRICE DB CHANGE  ⚠️   │
 * │                                                                     │
 * │  This Price Database Guide is the user's in-app reference for the  │
 * │  entire pricing workflow. Any time the price database, materials,   │
 * │  import process, cross-referencing, or matching logic changes,      │
 * │  this file MUST be updated to reflect the change.                   │
 * │                                                                     │
 * │  Last updated: 2026-09-08                                          │
 * └─────────────────────────────────────────────────────────────────────┘
 */

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Layers, ArrowDown, Package, Tag, Ruler, FileText,
  AlertCircle, RefreshCw, Lightbulb, TreePine, BarChart3,
  ArrowRightLeft, Unlink, History, Zap, Search,
} from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/* ── tiny helpers (same pattern as HelpGuide) ── */
function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm">
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center text-primary">{icon}</div>
        <h4 className="text-[13px] font-bold text-foreground tracking-wide uppercase">{title}</h4>
      </div>
      <div className="px-4 pb-5">{children}</div>
    </div>
  );
}

const R = ({ l, d }: { l: string; d: string }) => (
  <div className="grid grid-cols-[90px_1fr] gap-1.5 text-xs leading-relaxed py-[3px]">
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

export default function PriceGuide({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-hidden flex flex-col p-0">
        <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            📘 Price Database Guide
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete reference for how pricing works in wXp — from import to BOQ.
          </p>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="p-3 space-y-4">

            {/* ── The 3-Layer Model ── */}
            <Section icon={<Layers className="w-4 h-4" />} title="The 3-Layer Model">
              <Sub>Your pricing system has three interconnected layers:</Sub>
              <div className="space-y-2 mb-2">
                <div className="flex items-start gap-2 bg-primary/5 rounded-lg px-3 py-2 border border-primary/10">
                  <span className="text-primary font-bold text-xs mt-0.5">1</span>
                  <div>
                    <div className="text-xs font-semibold text-foreground">Price Entries</div>
                    <div className="text-[11px] text-muted-foreground">Raw prices from supplier quotes. Each has a description, size, unit, rate, and supplier name.</div>
                  </div>
                </div>
                <div className="flex justify-center"><ArrowDown className="w-3 h-3 text-muted-foreground" /></div>
                <div className="flex items-start gap-2 bg-primary/5 rounded-lg px-3 py-2 border border-primary/10">
                  <span className="text-primary font-bold text-xs mt-0.5">2</span>
                  <div>
                    <div className="text-xs font-semibold text-foreground">Materials</div>
                    <div className="text-[11px] text-muted-foreground">Group multiple price entries under one name (e.g. "Dressed Timber"). Materials have description aliases, size aliases, and a category.</div>
                  </div>
                </div>
                <div className="flex justify-center"><ArrowDown className="w-3 h-3 text-muted-foreground" /></div>
                <div className="flex items-start gap-2 bg-primary/5 rounded-lg px-3 py-2 border border-primary/10">
                  <span className="text-primary font-bold text-xs mt-0.5">3</span>
                  <div>
                    <div className="text-xs font-semibold text-foreground">BOQ Items</div>
                    <div className="text-[11px] text-muted-foreground">Your estimate line items. Each links to a Material, which determines its rate from the best matching price entry.</div>
                  </div>
                </div>
              </div>
              <Tip>Price entries feed into materials. Materials feed rates into BOQ items. This chain keeps your estimates always up to date with the latest supplier prices.</Tip>
            </Section>

            {/* ── Step-by-Step Workflow ── */}
            <Section icon={<ArrowRightLeft className="w-4 h-4" />} title="Step-by-Step Workflow">
              <Sub>How to get supplier prices into your estimates:</Sub>
              <Step n={1}>
                <strong>Import a supplier quote</strong> — Go to the Prices panel → tap Import. Paste or upload a supplier price list. Each line item becomes a Price Entry with supplier name, description, size, unit, and rate.
              </Step>
              <Step n={2}>
                <strong>Materials auto-build</strong> — wXp automatically groups price entries by description and creates or updates Materials. Each material collects all matching entries and their sizes.
              </Step>
              <Step n={3}>
                <strong>Auto cross-reference</strong> — After every import, wXp scans all your BOQ items and matches them to materials by description. Matched items get linked automatically and their rates are updated. You&apos;ll see a toast showing how many items were linked.
              </Step>
              <Step n={4}>
                <strong>Fix unlinked items</strong> — Items with the ⚠️ badge weren&apos;t matched. Use Quick Link (tap the warning icon), PriceSuggest (type a description), or Create &amp; Link to fix them.
              </Step>
              <Step n={5}>
                <strong>Update All Rates</strong> — At any time, tap the &quot;Update All Rates&quot; button (⚡ icon) in the Materials header to re-scan all BOQ items against the latest prices. This is useful after importing new quotes.
              </Step>
              <Tip>Typical workflow: Import quote → check Attention tab → fix unlinked items → done.</Tip>
            </Section>

            {/* ── How Materials Work ── */}
            <Section icon={<Package className="w-4 h-4" />} title="How Materials Work">
              <R l="Name" d="The primary name (e.g. 'Dressed Timber 75×50'). Used for matching." />
              <R l="Desc. aliases" d="Alternative names suppliers use (e.g. 'Wall Stud', 'Nogging'). More aliases = better auto-matching." />
              <R l="Size aliases" d="Available sizes/dimensions for this material (e.g. '75×50mm', '100×50mm')." />
              <R l="Price entries" d="Linked supplier price entries grouped by cross-section and length." />
              <R l="Groups" d="Materials are organized into categories: Timbers, PVC Pipes, Paints, Roofing, etc. Custom groups can be added." />
              <R l="Unit & weight" d="Default measurement unit and weight per unit (for freight calculations)." />
              <R l="Merge" d="Similar materials can be merged under a parent material to keep the list clean." />
              <Tip>Add description aliases generously — the more aliases a material has, the better the auto-matching works across different supplier naming conventions.</Tip>
            </Section>

            {/* ── Timber Pricing ── */}
            <Section icon={<TreePine className="w-4 h-4" />} title="Timber Pricing">
              <Sub>Timber items need three dimensions to determine the correct price:</Sub>
              <R l="Description" d="What the timber is used for: Stud, Purlin, Top Plate, Rafter, etc." />
              <R l="Cross-section" d="The profile: 75×50mm (3×2), 100×50mm (4×2), etc." />
              <R l="Length" d="How long: 3.0m, 3.3m, 3.9m, etc." />
              <div className="bg-muted/30 rounded-lg px-3 py-2 my-2 text-xs">
                <div className="font-semibold text-foreground mb-1">Example:</div>
                <div className="text-muted-foreground">
                  A &quot;Stud&quot; in 75×50mm at 3.3m will cost differently than 75×50mm at 3.9m.<br />
                  And a 100×50mm stud at 3.3m has a different price again.
                </div>
              </div>
              <R l="Size dropdown" d="Shows cross-sections as headers with imperial equivalents. Under each, individual lengths with their prices." />
              <R l="Smart match" d="When linking prices, wXp matches cross-section first, then finds the best length match. A 75×50mm stud won't get a 100×50mm price." />
              <R l="Interpolation" d="If a specific length isn't quoted, wXp can estimate the price from two bracketing lengths (marked with EST badge)." />
              <Tip>The price is determined by both cross-section AND length together — not just one dimension.</Tip>
            </Section>

            {/* ── The Three Tabs ── */}
            <Section icon={<BarChart3 className="w-4 h-4" />} title="The Three Tabs">
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-1">
                    <Package className="w-3 h-3 text-primary" /> Materials Tab
                  </div>
                  <R l="Browse" d="All materials grouped by category (Timbers, PVC Pipes, etc.)." />
                  <R l="Search" d="Filter by name, group, alias, or supplier." />
                  <R l="Expand" d="Tap a material to see its aliases, sizes, and linked price entries." />
                  <R l="Compare" d="When multiple suppliers quote the same material, a comparison table highlights the cheapest option per size." />
                  <R l="History" d="Price entries that have been updated show a history icon — tap it to see past rates." />
                </div>
                <div>
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-1">
                    <FileText className="w-3 h-3 text-primary" /> Quotes Tab
                  </div>
                  <R l="View" d="All imported supplier quotations with metadata (supplier, date, contact info)." />
                  <R l="Expand" d="Tap a quote to see its line items and whether they're matched to materials." />
                  <R l="Delete" d="Remove a quote and all its price entries (moved to recycle bin)." />
                </div>
                <div>
                  <div className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-1">
                    <AlertCircle className="w-3 h-3 text-warning" /> Attention Tab
                  </div>
                  <R l="Unlinked" d="BOQ items not matched to any material. Tap the link icon to fix." />
                  <R l="Incomplete" d="Materials with no valid price entries." />
                  <R l="Unmatched" d="Price entries not assigned to any material." />
                  <R l="Similar" d="Potential duplicate materials that can be merged." />
                  <R l="Recycle bin" d="Deleted items — restore or permanently remove." />
                  <R l="Re-scan" d="Cross-reference all items against materials again." />
                </div>
              </div>
              <Tip>When the Attention tab shows zero issues, your price database is complete and all BOQ items are priced.</Tip>
            </Section>

            {/* ── Quick Actions ── */}
            <Section icon={<Zap className="w-4 h-4" />} title="Quick Actions">
              <R l="Import" d="Add new supplier price entries from a quotation document." />
              <R l="Create" d="Manually create a new material with custom sizes and prices." />
              <R l="Update Rates" d="One-click re-scan all BOQ items against the latest prices (⚡ button)." />
              <R l="Merge" d="Select similar materials and combine them under one parent." />
              <R l="Quick Link" d="Tap the ⚠️ icon on an unlinked BOQ item to search and link a material." />
              <R l="PriceSuggest" d="Type a description in the BOQ and matching materials appear as you type." />
            </Section>

            {/* ── Tips & Best Practices ── */}
            <Section icon={<Lightbulb className="w-4 h-4" />} title="Tips & Best Practices">
              <Tip>Import quotes as soon as you receive them — the more data in your price database, the better auto-matching works.</Tip>
              <Tip>Use the Attention tab regularly — it&apos;s your quality control dashboard for pricing.</Tip>
              <Tip>Add description aliases generously. Suppliers use different names for the same product.</Tip>
              <Tip>For timber, always ensure both cross-section and length are set before relying on the rate.</Tip>
              <Tip>Use &quot;Update All Rates&quot; after importing a new quote to instantly refresh all BOQ prices.</Tip>
              <Tip>Check the price comparison table when multiple suppliers quote the same material — pick the best deal per size.</Tip>
              <Tip>Price history shows how rates have changed over time — useful for spotting inflation trends.</Tip>
              <Tip>Materials and prices are shared across all projects. Build your database once, use it everywhere.</Tip>
            </Section>

            {/* ── footer ── */}
            <div className="border-t border-border mt-5 pt-3 text-[10px] text-muted-foreground text-center pb-2">
              Price Database Guide · Last updated 8 Sep 2026
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
