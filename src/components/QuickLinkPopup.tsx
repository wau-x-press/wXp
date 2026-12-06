import { useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertTriangle, Search, Package, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import { Material, PriceEntry, CURRENCY_FORMAT, RateSource, normalizeSize, getAllMaterialGroups, type EstimateItem } from '../types';
import { useLinkConfirm } from './useLinkConfirm';

interface Props {
  materials: Material[];
  priceDatabase: PriceEntry[];
  itemDescription: string;
  itemSize: string;
  onLink: (updates: { materialId: string; rate: number; unlinked: boolean; rateSource: RateSource }) => void;
  onCreateAndLink?: (name: string) => void;
  customMaterialGroups?: string[];
}

/** Generate a stable hue-based color for any group name */
function groupColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const hue = ((hash % 360) + 360) % 360;
  return `hsl(${hue} 45% 48%)`;
}

export default function QuickLinkPopup({ materials, priceDatabase, itemDescription, itemSize, onLink, onCreateAndLink, customMaterialGroups }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const isSearching = search.trim().length > 0;

  // Score-ranked flat list when searching
  const searchResults = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q && !itemDescription) return materials.slice(0, 20);
    const query = q || itemDescription.toLowerCase();
    return materials
      .map(m => {
        let score = 0;
        const nameLower = m.name.toLowerCase();
        if (nameLower === query) score += 10;
        else if (nameLower.includes(query) || query.includes(nameLower)) score += 5;
        for (const a of m.descriptionAliases) {
          const al = a.label.toLowerCase();
          if (al === query) { score += 8; break; }
          if (al.includes(query) || query.includes(al)) { score += 4; break; }
        }
        const words = query.split(/[\s,./()×x\-@#&]+/).filter(t => t.length >= 2);
        for (const w of words) {
          if (nameLower.includes(w)) score += 2;
          if (m.group.toLowerCase().includes(w)) score += 3;
          for (const a of m.descriptionAliases) {
            if (a.label.toLowerCase().includes(w)) { score += 1; break; }
          }
        }
        return { material: m, score };
      })
      .filter(r => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 15)
      .map(r => r.material);
  }, [materials, search, itemDescription]);

  // Grouped view (no search)
  const allGroups = getAllMaterialGroups(customMaterialGroups);
  const grouped = useMemo(() => {
    const map = new Map<string, Material[]>();
    for (const g of allGroups) map.set(g, []);
    for (const m of materials) {
      const arr = map.get(m.group);
      if (arr) arr.push(m);
      else {
        const other = map.get('Other');
        if (other) other.push(m);
      }
    }
    return allGroups.map(g => ({ group: g, items: map.get(g)! })).filter(g => g.items.length > 0);
  }, [materials, allGroups]);

  const toggleGroup = (g: string) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  };

  const handleSelect = (mat: Material) => {
    const entries = mat.priceEntryIds
      .map(id => priceDatabase.find(p => p.id === id))
      .filter(Boolean) as PriceEntry[];
    const sizeNorm = normalizeSize(itemSize);
    let bestEntry = sizeNorm.length > 0
      ? entries.find(e => normalizeSize(e.size) === sizeNorm)
      : undefined;
    if (!bestEntry && entries.length > 0) bestEntry = entries[entries.length - 1];

    if (bestEntry) {
      onLink({
        materialId: mat.id,
        rate: bestEntry.rate,
        unlinked: false,
        rateSource: {
          priceEntryId: bestEntry.id,
          supplierName: bestEntry.supplierName,
          quoteRef: bestEntry.quoteRef,
        },
      });
    } else {
      onLink({
        materialId: mat.id,
        rate: mat.defaultRate,
        unlinked: false,
        rateSource: { priceEntryId: '', supplierName: '', quoteRef: '' },
      });
    }
    setOpen(false);
    setSearch('');
  };

  const handleCreate = () => {
    if (onCreateAndLink) {
      onCreateAndLink(itemDescription || 'New Material');
    }
    setOpen(false);
    setSearch('');
  };

  const renderMaterialRow = (mat: Material) => {
    const entries = mat.priceEntryIds
      .map(id => priceDatabase.find(p => p.id === id))
      .filter(Boolean) as PriceEntry[];
    const rates = entries.map(e => e.rate);
    const rateDisplay = rates.length === 0 ? '—'
      : rates.length === 1 ? CURRENCY_FORMAT(rates[0])
      : `${CURRENCY_FORMAT(Math.min(...rates))} – ${CURRENCY_FORMAT(Math.max(...rates))}`;

    return (
      <button key={mat.id} onClick={() => handleSelect(mat)}
        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted/50 transition-colors flex items-start gap-2">
        <Package className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-foreground truncate">{mat.name}</div>
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <span>{mat.unit}</span>
            <span>·</span>
            <span className="text-primary font-mono">{rateDisplay}</span>
            <span>·</span>
            <span>{entries.length} price{entries.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="shrink-0 text-warning hover:text-warning/80 transition-colors" aria-label="Not linked — click to link to a material" title="Not linked — click to link to a material">
          <AlertTriangle className="w-3.5 h-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="start" side="bottom">
        <div className="px-2.5 pt-2.5 pb-1.5">
          <div className="text-[10px] font-semibold text-foreground mb-1.5">Link to Material</div>
          <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-7">
            <Search className="w-3 h-3 text-muted-foreground shrink-0" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search materials or groups..."
              className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
        </div>
        <div className="max-h-[280px] overflow-auto px-1 pb-1">
          {isSearching ? (
            /* Flat search results with group badge */
            searchResults.length === 0 ? (
              <div className="text-center text-[10px] text-muted-foreground py-4">
                No matching materials
              </div>
            ) : (
              searchResults.map(mat => (
                <button key={mat.id} onClick={() => handleSelect(mat)}
                  className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted/50 transition-colors flex items-start gap-2">
                  <span className="w-1.5 h-full shrink-0 rounded-full self-stretch mt-0.5" style={{ backgroundColor: groupColor(mat.group), minHeight: 20 }} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-foreground truncate">{mat.name}</div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1 flex-wrap">
                      <span className="font-medium" style={{ color: groupColor(mat.group) }}>{mat.group}</span>
                      <span>·</span>
                      <span>{mat.unit}</span>
                    </div>
                  </div>
                </button>
              ))
            )
          ) : (
            /* Grouped browse view */
            grouped.length === 0 ? (
              <div className="text-center text-[10px] text-muted-foreground py-4">
                No materials yet
              </div>
            ) : (
              grouped.map(({ group, items }) => {
                const isCollapsed = collapsed.has(group);
                return (
                  <div key={group}>
                    <button onClick={() => toggleGroup(group)}
                      className="w-full flex items-center gap-1.5 px-1.5 py-1 text-[10px] font-bold uppercase tracking-wider hover:bg-muted/30 rounded-md transition-colors"
                      style={{ color: groupColor(group) }}>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: groupColor(group) }} />
                      {isCollapsed ? <ChevronRight className="w-3 h-3 shrink-0" /> : <ChevronDown className="w-3 h-3 shrink-0" />}
                      <span className="flex-1 text-left truncate">{group}</span>
                      <span className="text-muted-foreground font-normal normal-case tracking-normal">{items.length}</span>
                    </button>
                    {!isCollapsed && (
                      <div className="ml-2 border-l-2 pl-0.5 mb-1" style={{ borderColor: groupColor(group) + '40' }}>
                        {items.map(renderMaterialRow)}
                      </div>
                    )}
                  </div>
                );
              })
            )
          )}
        </div>
        {onCreateAndLink && (
          <div className="border-t border-border/30 px-2 py-1.5">
            <button onClick={handleCreate}
              className="w-full flex items-center gap-1.5 text-[10px] text-primary hover:text-primary/80 transition-colors px-1 py-1 rounded-md hover:bg-primary/5">
              <Plus className="w-3 h-3" />
              Create "{itemDescription || 'New Material'}" as new material
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Quick-link that routes through the shared compact link card (auto-applies known links) */
export function UnlinkedQuickLink({ item, materials, priceDatabase, onLink, onCreateAndLink, customMaterialGroups }: {
  item: EstimateItem;
  materials: Material[];
  priceDatabase: PriceEntry[];
  onLink: (updates: Partial<EstimateItem>) => void;
  onCreateAndLink?: (name: string) => void;
  customMaterialGroups?: string[];
}) {
  const { requestLink, dialog } = useLinkConfirm(item, priceDatabase, (u) => onLink(u));
  return (
    <span className="inline-flex">
      <QuickLinkPopup
        materials={materials}
        priceDatabase={priceDatabase}
        itemDescription={item.overrides?.description || item.description}
        itemSize={item.overrides?.size || item.size}
        onLink={(updates) => requestLink(updates, materials.find(m => m.id === updates.materialId))}
        onCreateAndLink={onCreateAndLink}
        customMaterialGroups={customMaterialGroups}
      />
      {dialog}
    </span>
  );
}
