import { useState, useMemo } from 'react';
import { Download, Loader2, FileText, Printer, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { AppState, CURRENCY_FORMAT, SavedProject } from '../types';
import { getCategorySubtotal, getMaterialsTotal, getGrandTotal, computeDDT } from '../engine';
import { getSavedProjects } from '../store';
import { CHART_COLORS } from './ProjectDashboard';
import { generateGenericPdf } from '@/platform/api';

interface Props {
  state: AppState;
}

export default function ReportsView({ state }: Props) {
  const [isGenerating, setIsGenerating] = useState(false);
  const savedProjects = useMemo(() => getSavedProjects(), []);

  const stats = useMemo(() => {
    const materialsTotal = getMaterialsTotal(state);
    const grandTotal = getGrandTotal(state);
    const labourAmount = state.costToggles.labour ? materialsTotal * (state.costToggles.labourRate / 100) : 0;
    const freightAmount = state.costToggles.freight ? materialsTotal * (state.costToggles.freightRate / 100) : 0;
    const ddt = computeDDT(state);
    const catData = state.categories.map((cat, i) => {
      const subtotal = getCategorySubtotal(cat);
      const itemCount = cat.items.filter(it => it.enabled).length;
      const pct = materialsTotal > 0 ? (subtotal / materialsTotal) * 100 : 0;
      return { label: cat.label, subtotal, itemCount, pct, color: CHART_COLORS[i % CHART_COLORS.length] };
    });
    return { materialsTotal, grandTotal, labourAmount, freightAmount, ddt, catData };
  }, [state]);

  // Cross-project comparison data
  const projectComparison = useMemo(() => {
    return savedProjects.map(p => {
      const s = p.state;
      const mat = getMaterialsTotal(s);
      const grand = getGrandTotal(s);
      const cats = s.categories?.length || 0;
      const items = s.categories?.reduce((sum: number, c: any) => sum + (c.items?.length || 0), 0) || 0;
      return { name: p.projectName, savedAt: p.savedAt, materialsTotal: mat, grandTotal: grand, categories: cats, items };
    });
  }, [savedProjects]);

  const generateReport = async () => {
    setIsGenerating(true);
    try {
      const html = buildReportHtml(state, stats, projectComparison);
      const result = await generateGenericPdf({ html, fileName: `Report_${(state.project.name || 'Project').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}` });
      window.open(result.url, '_blank');
      toast.success('Summary report PDF generated');
    } catch {
      toast.error('Failed to generate report');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-4 space-y-4 max-w-5xl mx-auto">
      {/* Current project report preview */}
      <div className="bg-card rounded-lg border border-border/60 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            <p className="text-sm font-semibold text-foreground">Project Summary Report</p>
          </div>
          <Button onClick={generateReport} disabled={isGenerating} size="sm" className="gap-1.5 text-xs">
            {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {isGenerating ? 'Generating...' : 'Export PDF'}
          </Button>
        </div>
        <Separator className="mb-3" />

        {/* Report preview cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <PreviewCard label="Project" value={state.project.name || 'Untitled'} />
          <PreviewCard label="Client" value={state.project.client || '—'} />
          <PreviewCard label="Materials" value={CURRENCY_FORMAT(stats.materialsTotal)} />
          <PreviewCard label="Grand Total" value={CURRENCY_FORMAT(stats.grandTotal)} accent />
        </div>

        {/* Category breakdown preview */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Category Breakdown</p>
          {stats.catData.filter(c => c.subtotal > 0).map((cat, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
              <span className="flex-1 text-foreground/80 truncate">{cat.label}</span>
              <span className="font-mono text-muted-foreground">{cat.itemCount} items</span>
              <span className="font-mono text-foreground font-medium w-24 text-right">{CURRENCY_FORMAT(cat.subtotal)}</span>
              <span className="font-mono text-muted-foreground w-14 text-right">{cat.pct.toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Cross-project comparison */}
      {projectComparison.length > 1 && (
        <div className="bg-card rounded-lg border border-border/60 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/40 flex items-center gap-2">
            <BarChart3 className="w-3.5 h-3.5 text-primary" />
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Cross-Project Comparison</p>
            <Badge variant="secondary" className="text-[9px] ml-auto">{projectComparison.length} projects</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/40 bg-muted/30">
                  <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Project</th>
                  <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Categories</th>
                  <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Items</th>
                  <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Materials</th>
                  <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Grand Total</th>
                </tr>
              </thead>
              <tbody>
                {projectComparison.map((p, i) => (
                  <tr key={i} className="border-b border-border/20 hover:bg-muted/20 transition-colors">
                    <td className="px-3 py-2.5 font-medium text-foreground max-w-[200px] truncate">{p.name}</td>
                    <td className="text-right px-3 py-2.5 font-mono text-muted-foreground">{p.categories}</td>
                    <td className="text-right px-3 py-2.5 font-mono text-muted-foreground">{p.items}</td>
                    <td className="text-right px-3 py-2.5 font-mono text-foreground">{CURRENCY_FORMAT(p.materialsTotal)}</td>
                    <td className="text-right px-3 py-2.5 font-mono text-primary font-medium">{CURRENCY_FORMAT(p.grandTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PreviewCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border p-2.5 ${accent ? 'border-primary/30 bg-primary/5' : 'border-border/60 bg-muted/20'}`}>
      <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">{label}</p>
      <p className={`text-xs font-bold truncate ${accent ? 'text-primary' : 'text-foreground'}`}>{value}</p>
    </div>
  );
}

/* ═══════ Report HTML for PDF ═══════ */
function buildReportHtml(
  state: AppState,
  stats: { materialsTotal: number; grandTotal: number; labourAmount: number; freightAmount: number; ddt: ReturnType<typeof computeDDT>; catData: { label: string; subtotal: number; itemCount: number; pct: number }[] },
  crossProject: { name: string; materialsTotal: number; grandTotal: number; categories: number; items: number }[],
): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmt = (n: number) => `K ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const catRows = stats.catData.filter(c => c.subtotal > 0).map(c => `
    <tr>
      <td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;font-size:11px;">${esc(c.label)}</td>
      <td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:11px;">${c.itemCount}</td>
      <td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:11px;font-weight:600;">${fmt(c.subtotal)}</td>
      <td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:11px;">${c.pct.toFixed(1)}%</td>
    </tr>
  `).join('');

  const crossRows = crossProject.length > 1 ? crossProject.map(p => `
    <tr>
      <td style="padding:5px 10px;border-bottom:1px solid #e5e7eb;font-size:10px;">${esc(p.name)}</td>
      <td style="padding:5px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;">${p.categories}</td>
      <td style="padding:5px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;">${p.items}</td>
      <td style="padding:5px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;">${fmt(p.materialsTotal)}</td>
      <td style="padding:5px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;font-weight:600;">${fmt(p.grandTotal)}</td>
    </tr>
  `).join('') : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  @page { size: A4; margin: 18mm 15mm; }
  body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1a1a2e; margin: 0; padding: 0; font-size: 11px; }
  .header { border-bottom: 3px solid #1a1a2e; padding-bottom: 14px; margin-bottom: 20px; }
  .title { font-size: 20px; font-weight: 800; color: #1a1a2e; }
  .subtitle { font-size: 13px; color: #c9a84c; font-weight: 700; margin-top: 2px; }
  .meta { font-size: 10px; color: #4b5563; margin-top: 6px; }
  .section { margin-bottom: 20px; }
  .section-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #4b5563; margin-bottom: 8px; border-bottom: 1px solid #eee; padding-bottom: 4px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 10px; margin-bottom: 16px; }
  .stat { background: #f8f9fa; border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px; }
  .stat-label { font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #4b5563; }
  .stat-value { font-size: 14px; font-weight: 800; color: #1a1a2e; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #1a1a2e; color: #fff; font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; padding: 7px 10px; text-align: left; }
  .footer { margin-top: 30px; border-top: 1px solid #e5e7eb; padding-top: 10px; font-size: 9px; color: #4b5563; text-align: center; }
</style></head><body>
  <div class="header">
    <div class="title">${esc(state.project.name || 'Project Summary Report')}</div>
    <div class="subtitle">Cost Estimate Summary</div>
    <div class="meta">
      Client: ${esc(state.project.client || '—')} · Location: ${esc(state.project.location || '—')} · Ref: ${esc(state.project.referenceNo || '—')} · Date: ${dateStr}
    </div>
  </div>

  <div class="grid">
    <div class="stat"><div class="stat-label">Materials Total</div><div class="stat-value">${fmt(stats.materialsTotal)}</div></div>
    ${state.costToggles.labour ? `<div class="stat"><div class="stat-label">Labour (${state.costToggles.labourRate}%)</div><div class="stat-value">${fmt(stats.labourAmount)}</div></div>` : ''}
    ${state.costToggles.freight ? `<div class="stat"><div class="stat-label">Freight (${state.costToggles.freightRate}%)</div><div class="stat-value">${fmt(stats.freightAmount)}</div></div>` : ''}
    <div class="stat"><div class="stat-label">Grand Total</div><div class="stat-value" style="color:#c9a84c;">${fmt(stats.grandTotal)}</div></div>
  </div>

  <div class="section">
    <div class="section-title">Category Breakdown</div>
    <table>
      <thead><tr><th>Category</th><th style="text-align:right;">Items</th><th style="text-align:right;">Subtotal</th><th style="text-align:right;">% of Total</th></tr></thead>
      <tbody>${catRows}</tbody>
      <tfoot><tr style="background:#f0f0f0;font-weight:700;">
        <td style="padding:7px 10px;">Total</td>
        <td style="padding:7px 10px;text-align:right;">${stats.catData.reduce((s, c) => s + c.itemCount, 0)}</td>
        <td style="padding:7px 10px;text-align:right;color:#c9a84c;">${fmt(stats.materialsTotal)}</td>
        <td style="padding:7px 10px;text-align:right;">100%</td>
      </tr></tfoot>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Key Metrics</div>
    <div class="grid">
      <div class="stat"><div class="stat-label">Floor Area</div><div class="stat-value">${(state.dimensions.length * state.dimensions.width).toFixed(1)} m²</div></div>
      <div class="stat"><div class="stat-label">Net Wall Area</div><div class="stat-value">${stats.ddt.netWallArea.toFixed(1)} m²</div></div>
      <div class="stat"><div class="stat-label">Dimensions</div><div class="stat-value">${state.dimensions.length}×${state.dimensions.width}×${state.dimensions.height}m</div></div>
      <div class="stat"><div class="stat-label">Cost/m²</div><div class="stat-value">${fmt(state.dimensions.length * state.dimensions.width > 0 ? stats.grandTotal / (state.dimensions.length * state.dimensions.width) : 0)}</div></div>
    </div>
  </div>

  ${crossRows ? `
  <div class="section">
    <div class="section-title">Cross-Project Comparison</div>
    <table>
      <thead><tr><th>Project</th><th style="text-align:right;">Categories</th><th style="text-align:right;">Items</th><th style="text-align:right;">Materials</th><th style="text-align:right;">Grand Total</th></tr></thead>
      <tbody>${crossRows}</tbody>
    </table>
  </div>
  ` : ''}

  <div class="footer">
    Generated by wXp · ${dateStr}
  </div>
</body></html>`;
}
