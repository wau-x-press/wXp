import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useViewport } from '../lib/useViewport';
import { AppState, BuildVersion, CURRENCY_FORMAT } from '../types';
import { getCategorySubtotal, getGrandTotal, getVersionCategorySubtotal, getVersionGrandTotal, getMaterialsTotal, getVersionMaterialsTotal } from '../engine';

function Diff({ v }: { v: number }) {
  if (Math.abs(v) < 0.005) return <span className="text-muted-foreground">—</span>;
  return <span className={v > 0 ? 'text-warning' : 'text-success'}>{v > 0 ? '+' : '−'}{CURRENCY_FORMAT(Math.abs(v))}</span>;
}

export default function BuildCompareTab({ state, version }: { state: AppState; version: BuildVersion }) {
  const rows = state.categories
    .map(c => ({ id: c.id, label: c.label, base: getCategorySubtotal(c), build: getVersionCategorySubtotal(c, version) }))
    .filter(r => r.base > 0 || r.build > 0);
  const baseMat = getMaterialsTotal(state), buildMat = getVersionMaterialsTotal(state, version);
  const baseGrand = getGrandTotal(state), buildGrand = getVersionGrandTotal(state, version);
  const saving = baseGrand - buildGrand;
  const dense = useViewport() === 'laptop';

  return (
    <div className={dense ? 'space-y-2' : 'space-y-3'}>
      <div className={`grid grid-cols-1 sm:grid-cols-3 ${dense ? 'gap-1.5' : 'gap-2'}`}>
        <Stat dense={dense} label="Base build" value={CURRENCY_FORMAT(baseGrand)} />
        <Stat dense={dense} label={version.name + (version.supplierName ? ` · ${version.supplierName}` : '')} value={CURRENCY_FORMAT(buildGrand)} />
        <Stat dense={dense} label={saving >= 0 ? 'Saving' : 'Extra cost'} value={CURRENCY_FORMAT(Math.abs(saving))} tone={saving >= 0 ? 'text-success' : 'text-warning'} />
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-10">No priced items yet in either build.</p>
      ) : (
        <Table className={dense ? 'boq-dense [&_th]:h-8 [&_td]:whitespace-nowrap' : undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Base</TableHead>
              <TableHead className="text-right">{version.name}</TableHead>
              <TableHead className="text-right">{dense ? 'Diff' : 'Difference'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(r => (
              <TableRow key={r.id}>
                <TableCell className="text-xs">{r.label}</TableCell>
                <TableCell className="text-right font-mono text-xs">{CURRENCY_FORMAT(r.base)}</TableCell>
                <TableCell className="text-right font-mono text-xs">{CURRENCY_FORMAT(r.build)}</TableCell>
                <TableCell className="text-right font-mono text-xs"><Diff v={r.build - r.base} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="text-xs font-semibold">Materials</TableCell>
              <TableCell className="text-right font-mono text-xs">{CURRENCY_FORMAT(baseMat)}</TableCell>
              <TableCell className="text-right font-mono text-xs">{CURRENCY_FORMAT(buildMat)}</TableCell>
              <TableCell className="text-right font-mono text-xs"><Diff v={buildMat - baseMat} /></TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-xs font-semibold">{dense ? <span title="Includes labour and freight">Grand total</span> : 'Grand total (incl. labour/freight)'}</TableCell>
              <TableCell className="text-right font-mono text-xs font-semibold">{CURRENCY_FORMAT(baseGrand)}</TableCell>
              <TableCell className="text-right font-mono text-xs font-semibold">{CURRENCY_FORMAT(buildGrand)}</TableCell>
              <TableCell className="text-right font-mono text-xs font-semibold"><Diff v={buildGrand - baseGrand} /></TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      )}
    </div>
  );
}

function Stat({ label, value, tone, dense }: { label: string; value: string; tone?: string; dense?: boolean }) {
  return (
    <div className={`rounded-md border border-border bg-card ${dense ? 'px-2.5 py-1.5' : 'p-3'}`}>
      <div className="text-[11px] text-muted-foreground truncate" title={label}>{label}</div>
      <div className={`font-mono font-semibold whitespace-nowrap ${dense ? 'text-sm' : 'text-lg'} ${tone || ''}`}>{value}</div>
    </div>
  );
}
