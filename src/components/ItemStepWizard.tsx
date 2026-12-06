import { kv } from '@/platform/kv';
import { useEffect, useState, type ReactNode } from 'react';
import { Wand2, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

const STEPS = ['Description', 'Size', 'Rate', 'Confirm'] as const;
const AUTO_KEY = 'wxp_wizard_autoopen';

/** Per-device preference: open the wizard on rows created by Add Item (laptop/desktop) */
export function getWizardAutoOpen() {
  try { return kv.getItem(AUTO_KEY) === '1'; } catch { return false; }
}
function setWizardAutoOpen(v: boolean) {
  try { kv.setItem(AUTO_KEY, v ? '1' : '0'); } catch { /* ignore */ }
}

interface Props {
  itemName: string;
  description: ReactNode;
  size: ReactNode;
  rate: ReactNode;
  summary: ReactNode;
  disabled?: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Open once on mount (new row from Add Item) */
  autoOpen?: boolean;
  onAutoOpened?: () => void;
  /** Pending link-confirm card, shown inline on the Confirm step */
  linkPanel?: ReactNode;
}

/**
 * v3.43 — one popover shell around the existing Description → Size → Rate → Confirm controls.
 * Each step reuses the row's own components, so all linking / keyboard logic stays the same.
 * When a rate link needs confirming, the wizard jumps to Confirm and shows the card inline.
 */
export default function ItemStepWizard({ itemName, description, size, rate, summary, disabled, open, onOpenChange, autoOpen, onAutoOpened, linkPanel }: Props) {
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(getWizardAutoOpen);
  const next = () => setStep(s => Math.min(3, s + 1));
  const back = () => setStep(s => Math.max(0, s - 1));

  useEffect(() => {
    if (!autoOpen || disabled) return;
    const t = setTimeout(() => { setStep(0); onOpenChange(true); onAutoOpened?.(); }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  // A link waiting for Keep/Change → go to Confirm
  useEffect(() => { if (open && linkPanel) setStep(3); }, [open, !!linkPanel]);

  const body = step === 3
    ? <div className="space-y-3">{linkPanel}{summary}</div>
    : [description, size, rate][step];

  if (disabled) return null;
  return (
    <Popover open={open} onOpenChange={o => { onOpenChange(o); if (o) setStep(0); }}>
      <PopoverTrigger asChild>
        <button type="button" tabIndex={-1} title="Step-by-step: description, size, rate, confirm"
          className="shrink-0 p-0.5 rounded opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors" aria-label="Open step-by-step item wizard">
          <Wand2 className="w-3 h-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[380px] p-0 text-xs"
        onKeyDown={e => {
          // Enter on the Confirm step = Keep (the inline link card handles its own Keep button)
          if (e.key === 'Enter' && step === 3 && !linkPanel && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); onOpenChange(false); }
        }}>
        <div className="px-3 pt-2.5 pb-2 border-b border-border">
          <div className="flex items-center gap-1 mb-2" role="list" aria-label="Steps">
            {STEPS.map((s, i) => (
              <button key={s} type="button" role="listitem" onClick={() => setStep(i)}
                className={cn('flex-1 flex items-center gap-1 text-[10px] rounded px-1.5 py-1 transition-colors',
                  i === step ? 'bg-primary/15 text-primary font-semibold' : i < step ? 'text-foreground' : 'text-muted-foreground')}>
                <span className={cn('w-4 h-4 rounded-full flex items-center justify-center text-[9px] shrink-0',
                  i === step ? 'bg-primary text-primary-foreground' : i < step ? 'bg-success/25 text-success' : 'bg-muted')}>
                  {i < step ? <Check className="w-2.5 h-2.5" /> : i + 1}
                </span>
                <span className="truncate">{s}</span>
                {i === 3 && linkPanel && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" aria-label="Link waiting" />}
              </button>
            ))}
          </div>
          <div className="truncate font-semibold text-sm" title={itemName}>{itemName || 'New item'}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Step {step + 1} · {STEPS[step]}</div>
        </div>
        <div className="px-3 py-3 min-h-[64px] [&_input]:w-full">{body}</div>
        <div className="flex items-center gap-2 px-3 py-2 border-t border-border">
          <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={back} disabled={step === 0}>
            <ChevronLeft className="w-3 h-3" /> Back
          </Button>
          <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground cursor-pointer select-none" title="Open this wizard automatically when you add a new row (this device)">
            <Checkbox className="h-3.5 w-3.5" checked={auto} onCheckedChange={v => { const b = v === true; setAuto(b); setWizardAutoOpen(b); }} />
            Open on new rows
          </label>
          <div className="ml-auto flex items-center gap-2">
            {(step === 1 || step === 2) && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={next}>Skip</Button>}
            {step < 3
              ? <Button size="sm" className="h-7 text-xs gap-1" onClick={next}>Next <ChevronRight className="w-3 h-3" /></Button>
              : !linkPanel && <Button size="sm" className="h-7 text-xs gap-1" onClick={() => onOpenChange(false)}><Check className="w-3 h-3" /> Done</Button>}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
