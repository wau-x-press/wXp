import { useState, useMemo, useEffect } from 'react';
import { Check, ChevronRight, AlertCircle, Search, X, Plus, Package, Tag, Ruler, DollarSign, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { toast } from 'sonner';
import {
  AppState, Material, MaterialAlias, PriceEntry,
  UNIT_OPTIONS, CURRENCY_FORMAT, getAllMaterialGroups, inferMaterialGroup, normalizeSize,
} from '../types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
  /** Pre-fill description when creating from BOQ QuickLink */
  initialDescription?: string;
  /** Called after material is created (with the new material id) */
  onCreated?: (materialId: string) => void;
  /** Edit an existing incomplete material instead of creating new */
  editMaterialId?: string;
}

type WizardStep = 'description' | 'size' | 'unit' | 'rate' | 'saveUnder';

const STEPS: { key: WizardStep; label: string; icon: React.ReactNode }[] = [
  { key: 'description', label: 'Description', icon: <Tag className="w-3.5 h-3.5" /> },
  { key: 'size', label: 'Size', icon: <Ruler className="w-3.5 h-3.5" /> },
  { key: 'unit', label: 'Unit', icon: <Package className="w-3.5 h-3.5" /> },
  { key: 'rate', label: 'Rate / Price', icon: <DollarSign className="w-3.5 h-3.5" /> },
  { key: 'saveUnder', label: 'Save Under', icon: <FolderOpen className="w-3.5 h-3.5" /> },
];

export default function MaterialWizard({ open, onOpenChange, state, onChange, initialDescription, onCreated, editMaterialId }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[360px] sm:w-[420px] p-0 flex flex-col">
        {open && (
          <WizardInner
            state={state}
            onChange={onChange}
            initialDescription={initialDescription}
            onCreated={onCreated}
            editMaterialId={editMaterialId}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function WizardInner({ state, onChange, initialDescription, onCreated, editMaterialId, onClose }: Omit<Props, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const mats = state.materials || [];
  const existingMat = editMaterialId ? mats.find(m => m.id === editMaterialId) : undefined;

  // Wizard state
  const [step, setStep] = useState<WizardStep>(() => {
    if (existingMat) {
      if (!existingMat.completedSteps?.size) return 'size';
      if (!existingMat.completedSteps?.unit) return 'unit';
      if (!existingMat.completedSteps?.rate) return 'rate';
      return 'saveUnder';
    }
    return 'description';
  });
  const [description, setDescription] = useState(existingMat?.name || initialDescription || '');
  const [selectedSizes, setSelectedSizes] = useState<string[]>(() =>
    existingMat?.sizeAliases.map(s => s.label) || []
  );
  const [newSize, setNewSize] = useState('');
  const [sizeSearch, setSizeSearch] = useState('');
  const [unit, setUnit] = useState(existingMat?.unit || 'ea');
  const [unitSearch, setUnitSearch] = useState('');
  const [rateSearch, setRateSearch] = useState('');
  const [linkedPriceIds, setLinkedPriceIds] = useState<string[]>(existingMat?.priceEntryIds || []);
  const [manualRate, setManualRate] = useState<string>(existingMat?.manualRate?.toString() || '');
  const [group, setGroup] = useState(existingMat?.group || '');
  const [subCategory, setSubCategory] = useState(existingMat?.subCategory || '');
  const [subCatSearch, setSubCatSearch] = useState('');
  const [materialId] = useState(() => existingMat?.id || `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);

  // Global size pool — all unique sizes from all materials
  const globalSizes = useMemo(() => {
    const sizes = new Map<string, number>(); // label → use count
    for (const m of mats) {
      for (const sa of m.sizeAliases || []) {
        const existing = sizes.get(sa.label) || 0;
        sizes.set(sa.label, existing + sa.useCount);
      }
    }
    // Also add from TIMBER_SIZES if not present
    return Array.from(sizes.entries())
      .map(([label, useCount]) => ({ label, useCount }))
      .sort((a, b) => b.useCount - a.useCount || a.label.localeCompare(b.label));
  }, [mats]);

  // Filtered sizes for search
  const filteredSizes = useMemo(() => {
    const q = sizeSearch.toLowerCase().trim();
    if (!q) return globalSizes.slice(0, 30);
    return globalSizes.filter(s => s.label.toLowerCase().includes(q) || normalizeSize(s.label).includes(normalizeSize(q)));
  }, [globalSizes, sizeSearch]);

  // Filtered units
  const filteredUnits = useMemo(() => {
    const q = unitSearch.toLowerCase().trim();
    if (!q) return UNIT_OPTIONS;
    return UNIT_OPTIONS.filter(u => u.toLowerCase().includes(q));
  }, [unitSearch]);

  // Filtered price entries for rate step
  const filteredPrices = useMemo(() => {
    const q = rateSearch.toLowerCase().trim();
    const db = state.priceDatabase || [];
    if (!q) {
      // Show entries matching description keywords
      const descWords = description.toLowerCase().split(/\s+/).filter(w => w.length >= 2);
      if (descWords.length === 0) return db.slice(0, 20);
      return db
        .map(p => {
          let score = 0;
          const pd = (p.description || '').toLowerCase();
          for (const w of descWords) { if (pd.includes(w)) score++; }
          return { entry: p, score };
        })
        .filter(r => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 20)
        .map(r => r.entry);
    }
    return db.filter(p =>
      (p.description || '').toLowerCase().includes(q) ||
      (p.size || '').toLowerCase().includes(q) ||
      (p.supplierName || '').toLowerCase().includes(q) ||
      (p.quoteRef || '').toLowerCase().includes(q)
    ).slice(0, 20);
  }, [state.priceDatabase, rateSearch, description]);

  // Sub-categories already used within the selected group
  const existingSubCategories = useMemo(() => {
    if (!group) return [];
    const subs = new Set<string>();
    for (const m of mats) {
      if (m.group === group && m.subCategory) subs.add(m.subCategory);
    }
    return Array.from(subs).sort();
  }, [mats, group]);

  const filteredSubCats = useMemo(() => {
    const q = subCatSearch.toLowerCase().trim();
    if (!q) return existingSubCategories;
    return existingSubCategories.filter(s => s.toLowerCase().includes(q));
  }, [existingSubCategories, subCatSearch]);

  const stepIndex = STEPS.findIndex(s => s.key === step);

  const isStepComplete = (s: WizardStep): boolean => {
    switch (s) {
      case 'description': return description.trim().length > 0;
      case 'size': return selectedSizes.length > 0;
      case 'unit': return unit.trim().length > 0;
      case 'rate': return linkedPriceIds.length > 0 || (!!manualRate && parseFloat(manualRate) > 0);
      case 'saveUnder': return group.trim().length > 0;
    }
  };

  // Build or update material from current wizard state
  const buildMaterial = (markComplete: boolean): Material => {
    const completedSteps = {
      description: description.trim().length > 0,
      size: selectedSizes.length > 0,
      unit: unit.trim().length > 0,
      rate: linkedPriceIds.length > 0 || (manualRate ? parseFloat(manualRate) > 0 : false),
    };
    const allDone = markComplete && completedSteps.description && completedSteps.size && completedSteps.unit && completedSteps.rate && group.trim().length > 0;

    const base: Material = existingMat ? { ...existingMat } : {
      id: materialId,
      name: description.trim(),
      group: group || inferMaterialGroup(description),
      unit: unit || 'ea',
      weight: 0,
      descriptionAliases: [],
      sizeAliases: [],
      priceEntryIds: [],
      defaultSize: '',
      defaultRate: 0,
    };

    base.name = description.trim();
    base.unit = unit || 'ea';
    base.group = group || inferMaterialGroup(description);
    base.subCategory = subCategory || undefined;
    base.incomplete = !allDone;
    base.completedSteps = completedSteps;
    base.priceEntryIds = [...linkedPriceIds];

    if (manualRate && parseFloat(manualRate) > 0) {
      base.manualRate = parseFloat(manualRate);
      if (linkedPriceIds.length === 0) base.defaultRate = parseFloat(manualRate);
    }

    // Update default rate from linked prices
    if (linkedPriceIds.length > 0) {
      const entries = linkedPriceIds
        .map(id => state.priceDatabase.find(p => p.id === id))
        .filter(Boolean) as PriceEntry[];
      if (entries.length > 0) {
        base.defaultRate = entries[entries.length - 1].rate;
      }
    }

    // Description aliases
    const existingAliases = new Set((base.descriptionAliases || []).map(a => a.label.toLowerCase()));
    if (!existingAliases.has(description.trim().toLowerCase())) {
      base.descriptionAliases = [
        ...(base.descriptionAliases || []),
        { id: `da_${Date.now()}`, label: description.trim(), useCount: 1 },
      ];
    }

    // Size aliases — merge from selected sizes
    const existingSizeLabels = new Set((base.sizeAliases || []).map(s => s.label.toLowerCase()));
    const newSizeAliases = [...(base.sizeAliases || [])];
    for (const sz of selectedSizes) {
      if (!existingSizeLabels.has(sz.toLowerCase())) {
        newSizeAliases.push({
          id: `sa_${Date.now()}_${Math.random().toString(36).slice(2, 4)}`,
          label: sz,
          useCount: 0,
        });
      }
    }
    base.sizeAliases = newSizeAliases;
    if (selectedSizes.length > 0 && !base.defaultSize) {
      base.defaultSize = selectedSizes[0];
    }

    return base;
  };

  const saveMaterial = (markComplete: boolean) => {
    const mat = buildMaterial(markComplete);
    const updatedMats = existingMat
      ? mats.map(m => m.id === mat.id ? mat : m)
      : [...mats, mat];
    onChange({ materials: updatedMats });
    return mat;
  };

  const handleSaveAndContinue = () => {
    if (step === 'description' && !description.trim()) {
      toast.error('Enter a description first');
      return;
    }
    saveMaterial(false);
    const nextIdx = stepIndex + 1;
    if (nextIdx < STEPS.length) {
      setStep(STEPS[nextIdx].key);
    }
  };

  const handleSaveIncomplete = () => {
    if (step === 'description' && !description.trim()) {
      toast.error('Enter a description first');
      return;
    }
    const mat = saveMaterial(false);
    onCreated?.(mat.id);
    toast.success(`"${mat.name}" saved as incomplete — finish it anytime`);
    onClose();
  };

  const handleFinish = () => {
    if (!group.trim()) {
      toast.error('Pick a material group first');
      return;
    }
    const mat = saveMaterial(true);
    onCreated?.(mat.id);
    toast.success(`"${mat.name}" saved under ${group}${subCategory ? ' > ' + subCategory : ''}`);
    onClose();
  };

  const toggleSize = (label: string) => {
    setSelectedSizes(prev => prev.includes(label) ? prev.filter(s => s !== label) : [...prev, label]);
  };

  const addCustomSize = () => {
    const s = newSize.trim();
    if (!s) return;
    if (!selectedSizes.includes(s)) setSelectedSizes(prev => [...prev, s]);
    setNewSize('');
  };

  const togglePriceEntry = (id: string) => {
    setLinkedPriceIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  // Auto-infer group when description changes
  useEffect(() => {
    if (!group && description.trim()) {
      setGroup(inferMaterialGroup(description.trim()));
    }
  }, [description]);

  return (
    <>
      <SheetHeader className="px-4 py-3 border-b border-border shrink-0">
        <SheetTitle className="flex items-center gap-2 text-sm">
          <Plus className="w-4 h-4 text-primary" />
          {existingMat ? 'Complete Material' : 'New Material Wizard'}
        </SheetTitle>
      </SheetHeader>

      {/* Step indicators */}
      <StepProgress steps={STEPS} current={step} isComplete={isStepComplete} onStepClick={s => {
        // Allow jumping to completed steps or current
        if (step === 'description' && !description.trim()) return;
        saveMaterial(false);
        setStep(s);
      }} />

      {/* Step content */}
      <div className="flex-1 overflow-auto p-4">
        {step === 'description' && (
          <DescriptionStep
            value={description}
            onChange={setDescription}
          />
        )}

        {step === 'size' && (
          <SizeStep
            search={sizeSearch}
            onSearchChange={setSizeSearch}
            filteredSizes={filteredSizes}
            selectedSizes={selectedSizes}
            onToggle={toggleSize}
            newSize={newSize}
            onNewSizeChange={setNewSize}
            onAddSize={addCustomSize}
          />
        )}

        {step === 'unit' && (
          <UnitStep
            search={unitSearch}
            onSearchChange={setUnitSearch}
            filteredUnits={filteredUnits}
            selected={unit}
            onSelect={setUnit}
          />
        )}

        {step === 'rate' && (
          <RateStep
            search={rateSearch}
            onSearchChange={setRateSearch}
            filteredPrices={filteredPrices}
            linkedIds={linkedPriceIds}
            onToggle={togglePriceEntry}
            manualRate={manualRate}
            onManualRateChange={setManualRate}
          />
        )}

        {step === 'saveUnder' && (
          <SaveUnderStep
            group={group}
            onGroupChange={setGroup}
            subCategory={subCategory}
            onSubCategoryChange={setSubCategory}
            subCatSearch={subCatSearch}
            onSubCatSearchChange={setSubCatSearch}
            filteredSubCats={filteredSubCats}
            allGroups={getAllMaterialGroups(state.customMaterialGroups)}
          />
        )}
      </div>

      {/* Bottom actions */}
      <div className="px-4 py-3 border-t border-border shrink-0 flex items-center gap-2">
        {step !== 'saveUnder' ? (
          <>
            <Button size="sm" variant="outline" className="text-xs" onClick={handleSaveIncomplete}>
              <AlertCircle className="w-3 h-3 mr-1" /> Save Incomplete
            </Button>
            <div className="flex-1" />
            <Button size="sm" className="text-xs gap-1" onClick={handleSaveAndContinue} disabled={!isStepComplete(step)}>
              Next <ChevronRight className="w-3 h-3" />
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" className="text-xs" onClick={handleSaveIncomplete}>
              Save Incomplete
            </Button>
            <div className="flex-1" />
            <Button size="sm" className="text-xs gap-1" onClick={handleFinish} disabled={!group.trim()}>
              <Check className="w-3 h-3" /> Finish
            </Button>
          </>
        )}
      </div>
    </>
  );
}

/* ─────── Step Progress Bar ─────── */
function StepProgress({ steps, current, isComplete, onStepClick }: {
  steps: typeof STEPS;
  current: WizardStep;
  isComplete: (s: WizardStep) => boolean;
  onStepClick: (s: WizardStep) => void;
}) {
  const currentIdx = steps.findIndex(s => s.key === current);
  return (
    <div className="px-4 py-2 border-b border-border/50 bg-muted/20">
      <div className="flex items-center gap-1">
        {steps.map((s, i) => {
          const done = isComplete(s.key);
          const active = s.key === current;
          const past = i < currentIdx;
          return (
            <button
              key={s.key}
              onClick={() => onStepClick(s.key)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : done || past
                    ? 'text-primary hover:bg-primary/10'
                    : 'text-muted-foreground hover:bg-muted/50'
              }`}
            >
              {done && !active ? (
                <Check className="w-3 h-3" />
              ) : (
                s.icon
              )}
              <span className="hidden sm:inline">{s.label}</span>
              <span className="sm:hidden">{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ─────── Step 1: Description ─────── */
function DescriptionStep({ value, onChange }: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-semibold text-foreground mb-1 block">Material Description</label>
        <p className="text-[10px] text-muted-foreground mb-2">
          What is this material called? e.g. "Stud", "Bottom Plate", "Nogging"
        </p>
      </div>
      <Input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="Type material description..."
        className="text-sm"
        autoFocus
      />
      {value.trim() && (
        <div className="flex items-center gap-1.5 text-[10px] text-primary mt-2">
          <Check className="w-3 h-3" />
          <span>Ready — press Next to add sizes</span>
        </div>
      )}
    </div>
  );
}

/* ─────── Step 2: Size (Global Pool) ─────── */
function SizeStep({ search, onSearchChange, filteredSizes, selectedSizes, onToggle, newSize, onNewSizeChange, onAddSize }: {
  search: string;
  onSearchChange: (v: string) => void;
  filteredSizes: { label: string; useCount: number }[];
  selectedSizes: string[];
  onToggle: (label: string) => void;
  newSize: string;
  onNewSizeChange: (v: string) => void;
  onAddSize: () => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-semibold text-foreground mb-1 block">Material Size(s)</label>
        <p className="text-[10px] text-muted-foreground mb-2">
          Pick from sizes already in the system or add a new one. Sizes are shared across all materials.
        </p>
      </div>

      {/* Selected sizes */}
      {selectedSizes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-2">
          {selectedSizes.map(s => (
            <Badge key={s} variant="secondary" className="text-[10px] gap-1 bg-primary/10 text-primary cursor-pointer hover:bg-primary/20"
              onClick={() => onToggle(s)}>
              {s} <X className="w-2.5 h-2.5" />
            </Badge>
          ))}
        </div>
      )}

      {/* Search */}
      <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-8 border border-border/50">
        <Search className="w-3 h-3 text-muted-foreground shrink-0" />
        <input value={search} onChange={e => onSearchChange(e.target.value)}
          placeholder="Search sizes..."
          className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
        {search && <button onClick={() => onSearchChange('')} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
      </div>

      {/* Size list */}
      <div className="max-h-[200px] overflow-auto space-y-0.5">
        {filteredSizes.map(s => {
          const selected = selectedSizes.includes(s.label);
          return (
            <button
              key={s.label}
              onClick={() => onToggle(s.label)}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors ${
                selected ? 'bg-primary/10 text-primary' : 'hover:bg-muted/50 text-foreground'
              }`}
            >
              <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                selected ? 'bg-primary border-primary text-primary-foreground' : 'border-border'
              }`}>
                {selected && <Check className="w-2.5 h-2.5" />}
              </div>
              <span className="font-mono">{s.label}</span>
              {s.useCount > 0 && (
                <span className="text-[9px] text-muted-foreground ml-auto">used {s.useCount}×</span>
              )}
            </button>
          );
        })}
        {filteredSizes.length === 0 && search && (
          <div className="text-[10px] text-muted-foreground text-center py-3">No matching sizes</div>
        )}
      </div>

      {/* Add custom size */}
      <div className="flex items-center gap-1.5 pt-1 border-t border-border/30">
        <input
          value={newSize}
          onChange={e => onNewSizeChange(e.target.value)}
          placeholder="Add new size (e.g. 75×50mm)"
          className="flex-1 text-xs bg-muted/50 border border-border/50 rounded px-2 py-1.5 outline-none focus-visible:ring-1 focus-visible:ring-ring"
          onKeyDown={e => { if (e.key === 'Enter') onAddSize(); }}
        />
        <Button aria-label="Add size" size="sm" variant="outline" className="text-xs h-7" onClick={onAddSize} disabled={!newSize.trim()}>
          <Plus className="w-3 h-3" />
        </Button>
      </div>
    </div>
  );
}

/* ─────── Step 3: Unit ─────── */
function UnitStep({ search, onSearchChange, filteredUnits, selected, onSelect }: {
  search: string;
  onSearchChange: (v: string) => void;
  filteredUnits: string[];
  selected: string;
  onSelect: (u: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-semibold text-foreground mb-1 block">Unit of Measure</label>
        <p className="text-[10px] text-muted-foreground mb-2">
          How is this material measured? e.g. "lengths", "sheets", "ea"
        </p>
      </div>

      <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-8 border border-border/50">
        <Search className="w-3 h-3 text-muted-foreground shrink-0" />
        <input value={search} onChange={e => onSearchChange(e.target.value)}
          placeholder="Search units..."
          className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {filteredUnits.map(u => (
          <button
            key={u}
            onClick={() => onSelect(u)}
            className={`px-2 py-2 rounded text-xs font-medium text-center transition-colors border ${
              selected === u
                ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                : 'border-border/50 hover:bg-muted/50 text-foreground'
            }`}
          >
            {u}
          </button>
        ))}
      </div>

      {/* Custom unit input */}
      <div className="pt-1 border-t border-border/30">
        <input
          value={!UNIT_OPTIONS.includes(selected) ? selected : ''}
          onChange={e => onSelect(e.target.value)}
          placeholder="Or type a custom unit..."
          className="w-full text-xs bg-muted/50 border border-border/50 rounded px-2 py-1.5 outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>
    </div>
  );
}

/* ─────── Step 4: Rate / Price ─────── */
function RateStep({ search, onSearchChange, filteredPrices, linkedIds, onToggle, manualRate, onManualRateChange }: {
  search: string;
  onSearchChange: (v: string) => void;
  filteredPrices: PriceEntry[];
  linkedIds: string[];
  onToggle: (id: string) => void;
  manualRate: string;
  onManualRateChange: (v: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-semibold text-foreground mb-1 block">Link to Price / Rate</label>
        <p className="text-[10px] text-muted-foreground mb-2">
          Search and link existing price entries, or enter a manual rate.
        </p>
      </div>

      {/* Linked badges */}
      {linkedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-1">
          {linkedIds.map(id => {
            const entry = filteredPrices.find(p => p.id === id);
            return (
              <Badge key={id} variant="secondary" className="text-[10px] gap-1 bg-primary/10 text-primary cursor-pointer hover:bg-primary/20"
                onClick={() => onToggle(id)}>
                {entry ? `${entry.description} ${entry.size} — ${CURRENCY_FORMAT(entry.rate)}` : id}
                <X className="w-2.5 h-2.5" />
              </Badge>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-8 border border-border/50">
        <Search className="w-3 h-3 text-muted-foreground shrink-0" />
        <input value={search} onChange={e => onSearchChange(e.target.value)}
          placeholder="Search price database..."
          className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
        {search && <button onClick={() => onSearchChange('')} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
      </div>

      <div className="max-h-[180px] overflow-auto space-y-0.5">
        {filteredPrices.map(p => {
          const linked = linkedIds.includes(p.id);
          return (
            <button
              key={p.id}
              onClick={() => onToggle(p.id)}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors text-left ${
                linked ? 'bg-primary/10' : 'hover:bg-muted/50'
              }`}
            >
              <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                linked ? 'bg-primary border-primary text-primary-foreground' : 'border-border'
              }`}>
                {linked && <Check className="w-2.5 h-2.5" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-foreground truncate">{p.description}</div>
                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                  <span>{p.size || '—'}</span>
                  <span>·</span>
                  <span>{p.supplierName || 'Manual'}</span>
                </div>
              </div>
              <span className="font-mono text-primary font-semibold shrink-0">{CURRENCY_FORMAT(p.rate)}</span>
            </button>
          );
        })}
        {filteredPrices.length === 0 && (
          <div className="text-[10px] text-muted-foreground text-center py-3">No matching price entries</div>
        )}
      </div>

      {/* Manual rate fallback */}
      <div className="pt-2 border-t border-border/30">
        <label className="text-[10px] text-muted-foreground mb-1 block">Or enter a manual rate (K)</label>
        <Input
          type="number"
          value={manualRate}
          onChange={e => onManualRateChange(e.target.value)}
          placeholder="0.00"
          className="text-sm h-8"
        />
      </div>
    </div>
  );
}

/* ─────── Step 5: Save Under (Group + Sub-category) ─────── */
function SaveUnderStep({ group, onGroupChange, subCategory, onSubCategoryChange, subCatSearch, onSubCatSearchChange, filteredSubCats, allGroups }: {
  group: string;
  onGroupChange: (g: string) => void;
  subCategory: string;
  onSubCategoryChange: (s: string) => void;
  subCatSearch: string;
  onSubCatSearchChange: (s: string) => void;
  filteredSubCats: string[];
  allGroups: string[];
}) {
  return (
    <div className="space-y-4">
      {/* Group */}
      <div>
        <label className="text-xs font-semibold text-foreground mb-1 block">Material Group</label>
        <p className="text-[10px] text-muted-foreground mb-2">
          Which category does this belong to?
        </p>
        <div className="grid grid-cols-2 gap-1.5 max-h-[180px] overflow-auto">
          {allGroups.map(g => (
            <button
              key={g}
              onClick={() => onGroupChange(g)}
              className={`px-2 py-2 rounded text-xs font-medium text-left transition-colors border ${
                group === g
                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                  : 'border-border/50 hover:bg-muted/50 text-foreground'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-category */}
      {group && (
        <div>
          <label className="text-xs font-semibold text-foreground mb-1 block">
            Sub-category <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <p className="text-[10px] text-muted-foreground mb-2">
            e.g. "Studs", "Plates", "Rafters" within {group}
          </p>

          {/* Search / create */}
          <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-8 border border-border/50 mb-2">
            <Search className="w-3 h-3 text-muted-foreground shrink-0" />
            <input value={subCatSearch} onChange={e => onSubCatSearchChange(e.target.value)}
              placeholder="Search or type new..."
              className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              onKeyDown={e => {
                if (e.key === 'Enter' && subCatSearch.trim()) {
                  onSubCategoryChange(subCatSearch.trim());
                  onSubCatSearchChange('');
                }
              }}
            />
          </div>

          {/* Existing sub-cats */}
          {filteredSubCats.length > 0 && (
            <div className="space-y-0.5 max-h-[120px] overflow-auto mb-2">
              {filteredSubCats.map(s => (
                <button
                  key={s}
                  onClick={() => { onSubCategoryChange(s); onSubCatSearchChange(''); }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors ${
                    subCategory === s ? 'bg-primary/10 text-primary' : 'hover:bg-muted/50 text-foreground'
                  }`}
                >
                  {subCategory === s && <Check className="w-3 h-3" />}
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Create new from search */}
          {subCatSearch.trim() && !filteredSubCats.includes(subCatSearch.trim()) && (
            <button
              onClick={() => { onSubCategoryChange(subCatSearch.trim()); onSubCatSearchChange(''); }}
              className="w-full flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 px-2 py-1.5 rounded hover:bg-primary/5"
            >
              <Plus className="w-3 h-3" /> Create "{subCatSearch.trim()}"
            </button>
          )}

          {subCategory && (
            <div className="flex items-center gap-1.5 mt-2">
              <Badge variant="secondary" className="text-[10px] gap-1 bg-primary/10 text-primary">
                {group} &gt; {subCategory}
              </Badge>
              <button onClick={() => onSubCategoryChange('')} className="text-muted-foreground hover:text-foreground">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
