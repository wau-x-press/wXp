import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Search, Wand2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PriceEntry, Material, CURRENCY_FORMAT } from '../types';
import { EstimateInput, EstimateOption, ScaleMode, buildEstimatedEntry, detectPackQty, detectScaleMode, measureFor, parseSize, sizeScaleOption, smartScaleOption, supplierRatioOption, suggestDescription } from '../lib/autoEstimate';
import ScaleModePanel from './ScaleModePanel';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  db: PriceEntry[];
  source?: PriceEntry;
  /** When set, recalculates this estimate in place */
  existing?: PriceEntry;
  /** All material categories the user can pick from */
  groups: string[];
  materials: Material[];
  onSave: (entry: PriceEntry, material: { group: string; name: string }) => void;
}

export interface EstimateMaterialMeta { group: string; name: string }

type Step = 'form' | 'warn' | 'pick' | 'details';

export default function AutoEstimateDialog({ open, onOpenChange, db, source: initialSource, existing, groups, materials, onSave }: Props) {
  const [step, setStep] = useState<Step>('form');
  const [source, setSource] = useState<PriceEntry | undefined>();
  const [srcSearch, setSrcSearch] = useState('');
  const [targetSize, setTargetSize] = useState('');
  const [supplier, setSupplier] = useState('');
  const [packType, setPackType] = useState<'piece' | 'carton'>('piece');
  const [packQty, setPackQty] = useState(1);
  const [marginOn, setMarginOn] = useState(false);
  const [marginPct, setMarginPct] = useState(5);
  const [description, setDescription] = useState('');
  const [manualRate, setManualRate] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [descTouched, setDescTouched] = useState(false);
  const [group, setGroup] = useState('');
  const [name, setName] = useState('');
  const [finalRate, setFinalRate] = useState('');
  const [tried, setTried] = useState(false);
  const [scaleMode, setScaleMode] = useState<ScaleMode>('length');
  const [modeTouched, setModeTouched] = useState(false);
  const [srcMeasure, setSrcMeasure] = useState('');
  const [tgtMeasure, setTgtMeasure] = useState('');
  const [factor, setFactor] = useState('');

  const detectedMode: ScaleMode = source ? detectScaleMode(source.description, source.unit, source.size || source.description) : 'length';
  useEffect(() => {
    if (!open) return;
    const a = existing?.autoCalc;
    setModeTouched(!!a?.scaleMode);
    if (a?.scaleMode) setScaleMode(a.scaleMode as ScaleMode);
    setFactor('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing]);
  useEffect(() => { if (open && !modeTouched) setScaleMode(detectedMode); }, [open, modeTouched, detectedMode]);
  // Refill measures from the sizes whenever the source, target or mode changes (user can then edit them)
  useEffect(() => {
    if (!open) return;
    const sm = source ? measureFor(scaleMode, parseSize(source.size || source.description)) : null;
    const tm = measureFor(scaleMode, parseSize(targetSize));
    setSrcMeasure(sm !== null ? String(+sm.toFixed(6)) : '');
    setTgtMeasure(tm !== null ? String(+tm.toFixed(6)) : '');
  }, [open, source, targetSize, scaleMode]);
  useEffect(() => {
    if (!open) return;
    const a = existing?.autoCalc;
    const src = existing ? db.find(p => p.id === a?.sourceEntryId) : initialSource;
    setStep('form'); setSource(src); setSrcSearch(''); setPicked(null); setManualRate('');
    setTargetSize(a?.targetSize ?? ''); setSupplier(a?.targetSupplier ?? '');
    setPackType(a?.packType ?? 'piece'); setPackQty(a?.packQty ?? (src ? detectPackQty(src) : 1));
    setMarginOn(!!a?.marginPct); setMarginPct(a?.marginPct || 5);
    setDescription(existing?.description ?? src?.description ?? '');
    // Keep a user-typed name; re-suggest when the estimate still carries the source's name
    setDescTouched(!!existing && existing.description !== src?.description);
    const own = existing ? materials.find(m => m.isEstimate && m.priceEntryIds.includes(existing.id)) : undefined;
    setGroup(own?.group ?? ''); setName(own?.name ?? ''); setFinalRate(''); setTried(false);
    // Only reset when the dialog opens — background price-database updates must not wipe the user's inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing, initialSource]);

  // Suggest a corrected description (target size + pack) until the user types their own
  useEffect(() => {
    if (!open || descTouched || !source) return;
    setDescription(targetSize.trim() ? suggestDescription(source.description, source.size, targetSize, packType, packQty) : source.description);
  }, [open, descTouched, source, targetSize, packType, packQty]);

  const suppliers = useMemo(() => [...new Set(db.filter(p => !p.autoCalc).map(p => p.supplierName).filter(Boolean))].sort(), [db]);
  const srcMatches = useMemo(() => {
    const s = srcSearch.trim().toLowerCase();
    if (!s) return [];
    return db.filter(p => !p.autoCalc && `${p.description} ${p.size} ${p.supplierName}`.toLowerCase().includes(s)).slice(0, 8);
  }, [db, srcSearch]);

  const input: EstimateInput = { source, targetSize, targetSupplier: supplier, packType, packQty, marginOn, marginPct,
    scaleMode, srcMeasure: parseFloat(srcMeasure) || 0, tgtMeasure: parseFloat(tgtMeasure) || 0, manualFactor: parseFloat(factor) || 0 };
  const options = useMemo(() => [smartScaleOption(input), sizeScaleOption(input), supplierRatioOption(db, input)].filter(Boolean) as EstimateOption[],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, db]);

  const goDetails = () => {
    const manual = parseFloat(manualRate);
    const r0 = picked !== null && options[picked] ? options[picked].rate : manual;
    setFinalRate(String(Math.round((picked !== null ? r0 : (marginOn ? r0 * (1 + marginPct / 100) : r0)) * 100) / 100));
    if (!name.trim()) setName(description);
    setTried(false); setStep('details');
  };
  const rateNum = parseFloat(finalRate);
  const errors = {
    group: !group ? 'Pick a category' : '',
    name: !name.trim() ? 'Enter a name' : '',
    description: !description.trim() ? 'Enter a description' : '',
    rate: !(rateNum > 0) ? 'Enter a rate above 0' : '',
  };
  const detailsValid = !Object.values(errors).some(Boolean);

  const canContinue = targetSize.trim() && supplier.trim() && description.trim() && packQty >= 1;
  const unit = packType === 'carton' ? 'ctn' : 'ea';

  const save = () => {
    const manual = parseFloat(manualRate);
    const opt = picked !== null && options[picked]
      ? options[picked]
      : { method: 'manual' as const, baseRate: manual, rate: Math.round((marginOn ? manual * (1 + marginPct / 100) : manual) * 100) / 100 };
    if (!detailsValid) { setTried(true); return; }
    onSave(buildEstimatedEntry(input, { ...opt, rate: Math.round(rateNum * 100) / 100 }, description.trim(), unit, existing), { group, name: name.trim() });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm"><Wand2 className="w-4 h-4 text-warning" />{existing ? 'Recalculate estimate' : 'Estimate missing size / supplier'}</DialogTitle>
          <DialogDescription className="text-xs">Works out a material you don't have a quote for yet. It stays marked as auto-calculated until a real quote replaces it.</DialogDescription>
        </DialogHeader>

        {step === 'form' && (
          <div className="space-y-3 text-xs">
            <div>
              <Label className="text-[11px]">Based on (source material)</Label>
              {source ? (
                <div className="mt-1 flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5">
                  <div className="flex-1 min-w-0">
                    <div className="truncate font-medium">{source.description}</div>
                    <div className="text-[10px] text-muted-foreground">{source.size} · {source.unit} · {source.supplierName} · {CURRENCY_FORMAT(source.rate)}</div>
                  </div>
                  <Button size="sm" variant="ghost" className="h-6 text-[10px]" onClick={() => setSource(undefined)}>Change</Button>
                </div>
              ) : (
                <div className="mt-1">
                  <div className="flex items-center gap-1.5 rounded-md bg-muted/50 px-2 h-8">
                    <Search className="w-3 h-3 text-muted-foreground" />
                    <Input value={srcSearch} onChange={e => setSrcSearch(e.target.value)} placeholder="Search a price to base it on (optional)"
                      className="flex-1 h-7 border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 text-xs" />
                  </div>
                  {srcMatches.map(p => (
                    <button key={p.id} onClick={() => { setSource(p); setPackQty(detectPackQty(p)); }}
                      className="w-full text-left px-2 py-1 hover:bg-muted/40 rounded text-[11px] truncate">
                      {p.description} <span className="text-muted-foreground">· {p.size} · {p.supplierName} · {CURRENCY_FORMAT(p.rate)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div><Label className="text-[11px]">Description</Label><Input className="h-8 text-xs mt-1" value={description} onChange={e => { setDescription(e.target.value); setDescTouched(true); }} />
              {!descTouched && source && targetSize.trim() && <p className="text-[10px] text-muted-foreground mt-0.5">Suggested name — edit if needed.</p>}</div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-[11px]">Target size</Label><Input className="h-8 text-xs mt-1" placeholder="e.g. 610mm" value={targetSize} onChange={e => setTargetSize(e.target.value)} /></div>
              <div>
                <Label className="text-[11px]">Target supplier</Label>
                <Input className="h-8 text-xs mt-1" list="auto-est-suppliers" placeholder="e.g. Hardware A" value={supplier} onChange={e => setSupplier(e.target.value)} />
                <datalist id="auto-est-suppliers">{suppliers.map(s => <option key={s} value={s} />)}</datalist>
              </div>
            </div>
            {source && (
              <ScaleModePanel mode={scaleMode} detected={detectedMode} onMode={m => { setScaleMode(m); setModeTouched(true); }}
                srcSize={source.size || source.description} tgtSize={targetSize}
                srcMeasure={srcMeasure} tgtMeasure={tgtMeasure} onSrcMeasure={setSrcMeasure} onTgtMeasure={setTgtMeasure}
                factor={factor} onFactor={setFactor} />
            )}
            <div>
              <Label className="text-[11px]">Pack</Label>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex gap-0.5 bg-muted/50 rounded-md p-0.5">
                  {(['piece', 'carton'] as const).map(t => (
                    <button key={t} onClick={() => setPackType(t)} aria-pressed={packType === t}
                      className={`px-3 py-1 rounded-sm text-[11px] font-medium ${packType === t ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
                      {t === 'piece' ? 'Single piece' : 'Full carton'}
                    </button>
                  ))}
                </div>
                <Input type="number" min={1} className="h-8 w-16 text-xs" value={packQty} onChange={e => setPackQty(Math.max(1, parseInt(e.target.value) || 1))} />
                <span className="text-[10px] text-muted-foreground">pcs per carton</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={marginOn} onCheckedChange={setMarginOn} id="auto-margin" />
              <Label htmlFor="auto-margin" className="text-[11px]">Safety margin</Label>
              {marginOn && <><Input type="number" className="h-7 w-16 text-xs" value={marginPct} onChange={e => setMarginPct(parseFloat(e.target.value) || 0)} /><span className="text-[10px]">%</span></>}
            </div>
          </div>
        )}

        {step === 'warn' && (
          <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-warning"><AlertTriangle className="w-4 h-4" />{source ? 'This price will be estimated' : 'No source material found'}</div>
            {source ? (
              <p>Based on <b>{source.description}</b> · {source.size} · {source.supplierName} · {detectPackQty(source) > 1 ? <>carton of {detectPackQty(source)} pcs at {CURRENCY_FORMAT(source.rate)} = <b>{CURRENCY_FORMAT(source.rate / detectPackQty(source))} per piece</b></> : <>{CURRENCY_FORMAT(source.rate)} per piece</>}. The result is not a real quote and will be marked <b>Auto-calculated</b> everywhere.</p>
            ) : (
              <p>There's no source material to base this on, so the estimate will be rough. It will be marked <b>Auto-calculated</b> everywhere until a real quote replaces it.</p>
            )}
          </div>
        )}

        {step === 'pick' && (
          <div className="space-y-2 text-xs">
            {options.length === 0 && <p className="text-muted-foreground">No price could be worked out from your database. Enter a rough price instead.</p>}
            {options.map((o, i) => (
              <button key={o.method} onClick={() => setPicked(i)}
                className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${picked === i ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/30'}`}>
                <div className="flex items-center justify-between"><span className="font-semibold">{o.label}</span><span className="font-mono text-primary font-semibold">{CURRENCY_FORMAT(o.rate)}</span></div>
                <ol className="mt-1 space-y-0.5 text-[10px] text-muted-foreground list-decimal pl-4">
                  {o.steps.map((st, si) => <li key={si}>{st}</li>)}
                </ol>
                <div className="text-[10px] text-foreground mt-1">Result: <b>{CURRENCY_FORMAT(o.rate)}</b> {packType === 'carton' ? `per carton (${packQty} pcs)` : 'per piece'}</div>
              </button>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <Label className="text-[11px] shrink-0">Or my own price</Label>
              <Input type="number" className="h-8 text-xs" value={manualRate} onChange={e => { setManualRate(e.target.value); setPicked(null); }} placeholder="K" />
            </div>
          </div>
        )}

        {step === 'details' && (
          <div className="space-y-3 text-xs">
            <p className="text-[11px] text-muted-foreground">This creates a new material, flagged <b className="text-warning">AUTO</b>. It only links back to its source material.</p>
            <div>
              <Label className="text-[11px]">Category</Label>
              <Select value={group || undefined} onValueChange={setGroup}>
                <SelectTrigger className="h-8 text-xs mt-1"><SelectValue placeholder="Choose a category" /></SelectTrigger>
                <SelectContent>{groups.map(g => <SelectItem key={g} value={g} className="text-xs">{g}</SelectItem>)}</SelectContent>
              </Select>
              {tried && errors.group && <p className="text-[10px] text-destructive mt-0.5">{errors.group}</p>}
            </div>
            <div>
              <Label className="text-[11px]">Name</Label>
              <Input className="h-8 text-xs mt-1" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. 610MM LOUVRE OBSCURE GLASS" />
              {tried && errors.name && <p className="text-[10px] text-destructive mt-0.5">{errors.name}</p>}
            </div>
            <div>
              <Label className="text-[11px]">Description</Label>
              <Input className="h-8 text-xs mt-1" value={description} onChange={e => { setDescription(e.target.value); setDescTouched(true); }} />
              {tried && errors.description && <p className="text-[10px] text-destructive mt-0.5">{errors.description}</p>}
            </div>
            <div>
              <Label className="text-[11px]">Rate (K, {packType === 'carton' ? `per carton of ${packQty}` : 'per piece'})</Label>
              <Input type="number" step="0.01" className="h-8 text-xs mt-1" value={finalRate} onChange={e => setFinalRate(e.target.value)} />
              {tried && errors.rate && <p className="text-[10px] text-destructive mt-0.5">{errors.rate}</p>}
            </div>
            <div className="text-[10px] text-muted-foreground">Size {targetSize} · {supplier} · {unit}</div>
          </div>
        )}

        <DialogFooter className="gap-2">
          {step !== 'form' && <Button variant="ghost" size="sm" onClick={() => setStep(step === 'details' ? 'pick' : step === 'pick' ? 'warn' : 'form')}>Back</Button>}
          {step === 'form' && <Button size="sm" disabled={!canContinue} onClick={() => setStep('warn')}>Continue</Button>}
          {step === 'warn' && <Button size="sm" onClick={() => setStep('pick')}><Calculator className="w-3.5 h-3.5 mr-1" />I understand, calculate</Button>}
          {step === 'pick' && <Button size="sm" disabled={picked === null && !(parseFloat(manualRate) > 0)} onClick={goDetails}>Next: name & category</Button>}
          {step === 'details' && <Button size="sm" onClick={save}>{existing ? 'Update estimate' : 'Create material'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
