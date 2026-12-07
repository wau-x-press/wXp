import { AppState, CURRENCY_FORMAT, PrintSheet } from '../types';
import { getCategorySubtotal, getMaterialsTotal, getGrandTotal } from '../engine';
import DrawingRegister from './DrawingRegister';
import { mergedDrawings, applyDrawingsChange } from '../lib/sketchDrawings';

interface RightPanelProps {
  state: AppState;
  onChange: (s: Partial<AppState>) => void;
  onPrintSheet: (s: PrintSheet) => void;
}

export default function RightPanel({ state, onChange, onPrintSheet }: RightPanelProps) {
  const activeCategory = state.categories.find(c => c.id === state.activeCategoryId) || state.categories[0];
  const matTotal = getMaterialsTotal(state);
  const labourAmt = state.costToggles.labour ? matTotal * (state.costToggles.labourRate / 100) : 0;
  const freightAmt = state.costToggles.freight ? matTotal * (state.costToggles.freightRate / 100) : 0;
  const grand = getGrandTotal(state);

  // If viewing invoice/timber special tabs, show project summary only
  const showFormulas = !!activeCategory && state.activeCategoryId !== 'invoice' && state.activeCategoryId !== 'timber' && state.activeCategoryId !== 'takeoff';

  return (
    <div className="h-full overflow-y-auto p-3 md:p-4 space-y-4">
      <h3 className="text-sm font-semibold text-foreground">Material Calculation</h3>

      {/* Formula cards for active category */}
      {showFormulas && (
        <div className="space-y-2">
          {activeCategory.items.filter(i => i.enabled).map(item => (
            <div key={item.id} className="bg-muted rounded-lg p-3 border border-border/50">
              <div className="flex items-start justify-between gap-2 mb-1">
                <span className="text-xs font-medium text-foreground">{item.displayNo} {item.description}</span>
                <span className="text-xs font-mono text-primary font-semibold whitespace-nowrap">= {item.qty}</span>
              </div>
              {item.formula && (
                <code className="text-[10px] text-muted-foreground font-mono block leading-relaxed">{item.formula}</code>
              )}
              <div className="text-[10px] text-muted-foreground mt-1">
                {item.qty} {item.unit} × K {item.rate.toFixed(2)} = <span className="text-foreground font-medium">{CURRENCY_FORMAT(item.total)}</span>
              </div>
              {Object.keys(item.overrides).length > 0 && (
                <span className="text-[9px] text-chart-2 font-medium mt-1 block">⚠ Manual Override</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Category Summary */}
      {showFormulas && (
        <div className="bg-card rounded-lg border border-border p-3 space-y-2">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{activeCategory.label} Summary</h4>
          <SummaryRow label="Materials" value={getCategorySubtotal(activeCategory)} />
        </div>
      )}

      {/* Grand Summary */}
      <div className="bg-card rounded-lg border border-primary/30 p-3 space-y-2">
        <h4 className="text-xs font-semibold text-primary uppercase tracking-wide">Project Summary</h4>
        {state.categories.map(cat => (
          <SummaryRow key={cat.id} label={cat.label} value={getCategorySubtotal(cat)} dim={showFormulas && cat.id !== activeCategory.id} />
        ))}
        <div className="border-t border-border pt-2 mt-2">
          <SummaryRow label="Materials Subtotal" value={matTotal} bold />
          {state.costToggles.labour && <SummaryRow label={`Labour (${state.costToggles.labourRate}%)`} value={labourAmt} />}
          {state.costToggles.freight && <SummaryRow label={`Freight (${state.costToggles.freightRate}%)`} value={freightAmt} />}
          {state.costToggles.contingency && <SummaryRow label={`Contingency (${state.costToggles.contingencyRate ?? 7}%)`} value={matTotal * ((state.costToggles.contingencyRate ?? 7) / 100)} />}
        </div>
        <div className="border-t border-border pt-2">
          <SummaryRow label="GRAND TOTAL" value={grand} bold primary />
        </div>
      </div>

      {/* Drawing Register */}
      <div className="border-t border-border pt-4">
        <DrawingRegister
          drawings={mergedDrawings(state)}
          projectName={state.project.name}
          onChange={drawings => onChange(applyDrawingsChange(state, drawings))}
          onPrintSheet={onPrintSheet}
          titleBlock={state.titleBlock}
          paperSize={state.paperSize}
          project={state.project}
          state={state}
          onStateChange={onChange}
        />
      </div>
    </div>
  );
}

function SummaryRow({ label, value, bold, dim, primary }: { label: string; value: number; bold?: boolean; dim?: boolean; primary?: boolean }) {
  return (
    <div className={`flex justify-between text-xs ${dim ? 'opacity-50' : ''}`}>
      <span className={`${bold ? 'font-semibold' : ''} ${primary ? 'text-primary' : 'text-muted-foreground'}`}>{label}</span>
      <span className={`font-mono ${bold ? 'font-bold' : ''} ${primary ? 'text-primary text-sm' : 'text-foreground'}`}>
        {CURRENCY_FORMAT(value)}
      </span>
    </div>
  );
}
