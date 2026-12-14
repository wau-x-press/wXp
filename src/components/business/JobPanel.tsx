/**
 * One job, start to finish: client, stage, rough estimate and quote numbers, signing, payment stages
 * (each raises a numbered invoice), numbered variations, costs logged against BOQ trades, and the money.
 */
import { lazy, Suspense, useMemo, useState } from 'react';
import { FileSignature, Plus, Receipt, Hash, Calculator, Trash2, ExternalLink, Box } from 'lucide-react';
import JobFolderPicker from '@/components/JobFolderPicker';
import { upgradeTakeoff } from '@/takeoff/engine';
import { AppState } from '@/types';
import { getCategorySubtotal, getGrandTotal } from '@/engine';
import {
  BusinessData, Cost, Invoice, Job, STAGES, Variation, addDays, advanceStage, costsByTrade, invoiceStatus, jobMoney, newClient,
  nowIso, projectKey, stagesFrom, takeDocNo, today, uid, upsert, remove,
} from '@/business/model';
import { Btn, Card, Chip, DeleteBtn, Field, K, Num, Stat, Text, inputCls } from './ui';

const SketchupImport = lazy(() => import('@/components/SketchupImport'));

interface Props {
  job: Job;
  b: BusinessData;
  update: (next: BusinessData | ((b: BusinessData) => BusinessData)) => void;
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
  onOpenInvoice: (id: string) => void;
  onDeleted: () => void;
}

export default function JobPanel({ job, b, update, state, onChange, onOpenInvoice, onDeleted }: Props) {
  const [suOpen, setSuOpen] = useState(false);
  const setJob = (p: Partial<Job>) => update(cur => upsert(cur, 'jobs', { ...(cur.jobs.find(j => j.id === job.id) || job), ...p }));
  const isOpenProject = !!job.projectName && projectKey(job.projectName) === projectKey(state.project?.name || '');
  const boqTotal = isOpenProject ? getGrandTotal(state) : 0;
  const allowances = useMemo(() => {
    if (!isOpenProject) return {};
    const m: Record<string, number> = {};
    for (const c of state.categories) { const v = getCategorySubtotal(c); if (v) m[c.label] = v; }
    return m;
  }, [isOpenProject, state.categories]);
  const money = jobMoney(b, job);
  const trades = costsByTrade(job, allowances);
  const tradeNames = [...new Set([...state.categories.map(c => c.label), ...job.costs.map(c => c.trade).filter(Boolean)])];

  const takeNo = (kind: 'estimate' | 'quote', title: string) => {
    update(cur => {
      const r = takeDocNo(cur, kind, job.id, title);
      const j = cur.jobs.find(x => x.id === job.id) || job;
      const p = kind === 'estimate' ? { estimateNo: r.no, stage: advanceStage(j, 'concept').stage } : { quoteNo: r.no, quoteDate: j.quoteDate || today(), stage: advanceStage(j, 'quoted').stage };
      return upsert(r.data, 'jobs', { ...j, ...p });
    });
  };

  const raiseInvoice = (stageId: string) => {
    update(cur => {
      const j = cur.jobs.find(x => x.id === job.id) || job;
      const st = j.stages.find(s => s.id === stageId); if (!st) return cur;
      const contract = jobMoney(cur, j).contract;
      const r = takeDocNo(cur, 'invoice', j.id, `${j.projectName} · ${st.label}`);
      const inv: Invoice = {
        id: uid('inv'), no: r.no, jobId: j.id, clientId: j.clientId, date: today(), dueDate: addDays(today(), cur.settings.paymentDays || 14),
        lines: [{ id: uid('ln'), description: `${st.label} (${st.percent}% of contract ${K(contract)})`, amount: Math.round(contract * st.percent) / 100 }],
        gst: cur.settings.gstOn, void: false, notes: '', createdAt: nowIso(), updatedAt: nowIso(),
      };
      const stages = j.stages.map(s => (s.id === stageId ? { ...s, invoiceId: inv.id } : s));
      const allDone = stages.length > 0 && stages.every(s => s.invoiceId);
      const next = upsert(upsert(r.data, 'invoices', inv), 'jobs', { ...j, stages, stage: advanceStage(j, allDone ? 'invoiced' : 'inprogress').stage });
      setTimeout(() => onOpenInvoice(inv.id), 0);
      return next;
    });
  };

  const addVariation = () => update(cur => {
    const j = cur.jobs.find(x => x.id === job.id) || job;
    const r = takeDocNo(cur, 'variation', j.id, j.projectName);
    const v: Variation = { id: uid('var'), no: r.no, date: today(), title: '', amount: 0, status: 'draft' };
    return upsert(r.data, 'jobs', { ...j, variations: [...j.variations, v] });
  });
  const setVar = (id: string, p: Partial<Variation>) => setJob({ variations: job.variations.map(v => (v.id === id ? { ...v, ...p } : v)) });

  const addCost = () => setJob({ costs: [...job.costs, { id: uid('cost'), date: today(), trade: tradeNames[0] || '', supplier: '', description: '', amount: 0, kind: 'material', paid: true }] });
  const setCost = (id: string, p: Partial<Cost>) => setJob({ costs: job.costs.map(c => (c.id === id ? { ...c, ...p } : c)) });

  const client = b.clients.find(c => c.id === job.clientId);
  const pctTotal = job.stages.reduce((t, s) => t + (Number(s.percent) || 0), 0);

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {/* who + where in the lifecycle */}
      <Card tour="biz-job-head">
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          <Field label="Project (matches the wXp project name)"><Text value={job.projectName} onChange={v => setJob({ projectName: v })} aria-label="Project name" /></Field>
          <Field label="Client">
            <div className="flex gap-1">
              <select value={job.clientId} onChange={e => setJob({ clientId: e.target.value })} className={inputCls} aria-label="Client">
                <option value="">— pick a client —</option>
                {b.clients.map(c => <option key={c.id} value={c.id}>{c.name || '(no name)'}</option>)}
              </select>
              <Btn title="New client" onClick={() => { const c = newClient(state.project?.client || ''); update(cur => upsert(upsert(cur, 'clients', c), 'jobs', { ...(cur.jobs.find(j => j.id === job.id) || job), clientId: c.id })); }}><Plus /></Btn>
            </div>
          </Field>
        </div>
        <div className="grid gap-2 mt-2 items-end grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
          {job.projectName.trim() ? <JobFolderPicker projectName={job.projectName} />
            : <div className="text-[11px] text-muted-foreground" data-tour="job-folder">Job folder: give the job a project name first.</div>}
          <Btn tour="biz-sketchup" title={isOpenProject ? 'Bring the SketchUp model into this job’s take-off' : 'Open this job’s project first'} disabled={!isOpenProject} onClick={() => setSuOpen(true)}><Box /> Update from SketchUp</Btn>
        </div>
        {suOpen && <Suspense fallback={null}><SketchupImport open={suOpen} onOpenChange={setSuOpen} state={state} t={upgradeTakeoff(state.takeoff)} onChange={onChange} /></Suspense>}
        {client && (client.phone || client.email) && <div className="text-[11px] text-muted-foreground mt-1">{[client.phone, client.email].filter(Boolean).join(' · ')}</div>}
        <div data-tour="biz-stages" className="flex flex-wrap gap-1 mt-2">
          {STAGES.map(s => (
            <button key={s.id} type="button" onClick={() => setJob({ stage: s.id })} aria-pressed={job.stage === s.id}
              className={`h-7 px-2 rounded-md text-[11px] font-semibold border ${job.stage === s.id ? 'bg-primary text-primary-foreground border-primary' : 'border-border/60 text-muted-foreground hover:text-foreground'}`}>{s.label}</button>
          ))}
        </div>
      </Card>

      <div data-tour="biz-job-money" className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(130px,1fr))]">
        <Stat label="Contract (quote + signed variations)" value={K(money.contract)} />
        <Stat label="Invoiced" value={K(money.invoiced)} sub={money.toInvoice > 0 ? `${K(money.toInvoice)} still to invoice` : undefined} />
        <Stat label="Paid" value={K(money.paid)} tone="good" />
        <Stat label="Owed to you" value={K(money.owed)} tone={money.owed > 0 ? 'warn' : undefined} />
        <Stat label="Costs so far" value={K(money.costs)} />
        <Stat label="Profit (contract − costs)" value={K(money.profit)} tone={money.profit < 0 ? 'warn' : 'good'} />
      </div>

      {/* estimate + quote */}
      <Card title="Rough estimate & quote" tour="biz-quote">
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] items-end">
          <Field label="Rough estimate no.">
            <div className="flex gap-1"><input readOnly value={job.estimateNo} placeholder="not numbered" className={inputCls} aria-label="Estimate number" />
              {!job.estimateNo && <Btn title="Give it the next number" onClick={() => takeNo('estimate', job.projectName)}><Hash /></Btn>}</div>
          </Field>
          <Field label="Rough estimate (K)"><Num value={job.estimateAmount} onChange={v => setJob({ estimateAmount: v })} aria-label="Estimate amount" /></Field>
          <Field label="Quote no.">
            <div className="flex gap-1"><input readOnly value={job.quoteNo} placeholder="not numbered" className={inputCls} aria-label="Quote number" />
              {!job.quoteNo && <Btn tour="biz-quote-no" title="Give it the next number" onClick={() => takeNo('quote', job.projectName)}><Hash /></Btn>}</div>
          </Field>
          <Field label="Quote amount (K)">
            <div className="flex gap-1"><Num value={job.quoteAmount} onChange={v => setJob({ quoteAmount: v })} aria-label="Quote amount" />
              {isOpenProject && boqTotal > 0 && <Btn title={`Use the BOQ total (${K(boqTotal)})`} onClick={() => setJob({ quoteAmount: Math.round(boqTotal * 100) / 100 })}><Calculator /></Btn>}</div>
          </Field>
          <Field label="Quote date"><Text type="date" value={job.quoteDate} onChange={v => setJob({ quoteDate: v })} aria-label="Quote date" /></Field>
          <Field label="Valid for (days)"><Num value={job.validDays} onChange={v => setJob({ validDays: v })} aria-label="Valid days" /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          {job.signedAt
            ? <><Chip kind="signed">Signed {job.signedAt}</Chip><Btn onClick={() => setJob({ signedAt: '' })}>Undo signed</Btn></>
            : <Btn tone="primary" tour="biz-sign" onClick={() => setJob({ signedAt: today(), stage: advanceStage(job, 'signed').stage, stages: job.stages.length ? job.stages : stagesFrom(b.settings) })}><FileSignature /> Mark quote signed</Btn>}
          {job.quoteDate && !job.signedAt && <span className="text-[11px] text-muted-foreground">Valid until {addDays(job.quoteDate, job.validDays || 0)}</span>}
        </div>
      </Card>

      {/* payment stages */}
      <Card title="Payment stages" tour="biz-pay-stages" right={<>
        {pctTotal !== 100 && job.stages.length > 0 && <Chip kind="overdue">{pctTotal}% (should be 100%)</Chip>}
        {!job.stages.length && <Btn onClick={() => setJob({ stages: stagesFrom(b.settings) })}>Use my usual stages</Btn>}
        <Btn onClick={() => setJob({ stages: [...job.stages, { id: uid('ps'), label: 'Stage', percent: 0 }] })}><Plus /> Stage</Btn>
      </>}>
        {!job.stages.length ? <p className="text-xs text-muted-foreground">No stages yet. Deposit, milestones and completion, as % of the contract.</p> : (
          <div className="flex flex-col gap-1.5">
            {job.stages.map(s => {
              const inv = s.invoiceId ? b.invoices.find(i => i.id === s.invoiceId) : undefined;
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-1.5">
                  <Text value={s.label} onChange={v => setJob({ stages: job.stages.map(x => (x.id === s.id ? { ...x, label: v } : x)) })} className="flex-1 min-w-[120px]" aria-label="Stage name" />
                  <div className="w-16"><Num value={s.percent} onChange={v => setJob({ stages: job.stages.map(x => (x.id === s.id ? { ...x, percent: v } : x)) })} aria-label="Percent" /></div>
                  <span className="text-xs tabular-nums w-28 text-right">{K(money.contract * (s.percent || 0) / 100)}</span>
                  {inv ? <button type="button" onClick={() => onOpenInvoice(inv.id)} className="flex items-center gap-1 text-xs text-primary hover:underline">{inv.no} <Chip kind={invoiceStatus(b, inv)} /></button>
                    : <Btn tour="biz-raise" disabled={!money.contract} title={money.contract ? 'Make the invoice for this stage' : 'Set the quote amount first'} onClick={() => raiseInvoice(s.id)}><Receipt /> Invoice</Btn>}
                  {!inv && <button type="button" aria-label="Remove stage" onClick={() => setJob({ stages: job.stages.filter(x => x.id !== s.id) })} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* variations */}
      <Card title="Variations" tour="biz-variations" right={<Btn onClick={addVariation}><Plus /> Variation</Btn>}>
        {!job.variations.length ? <p className="text-xs text-muted-foreground">Extra or changed work during the job. Each gets a number; only signed ones count in the contract. Get it signed before the work is done.</p> : (
          <div className="flex flex-col gap-1.5">
            {job.variations.map(v => (
              <div key={v.id} className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-mono w-[110px] shrink-0">{v.no}</span>
                <Text value={v.title} onChange={t => setVar(v.id, { title: t })} placeholder="What changed" className="flex-1 min-w-[140px]" aria-label="Variation" />
                <div className="w-28"><Num value={v.amount} onChange={n => setVar(v.id, { amount: n })} aria-label="Variation amount" /></div>
                <select value={v.status} onChange={e => setVar(v.id, { status: e.target.value as Variation['status'] })} className={`${inputCls} w-[100px]`} aria-label="Variation status">
                  <option value="draft">Draft</option><option value="sent">Sent</option><option value="signed">Signed</option><option value="declined">Declined</option>
                </select>
                <button type="button" aria-label="Remove variation" onClick={() => setJob({ variations: job.variations.filter(x => x.id !== v.id) })} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* costs */}
      <Card title="Costs (what you spend)" tour="biz-costs" right={<Btn onClick={addCost}><Plus /> Cost</Btn>}>
        <datalist id="biz-trades">{tradeNames.map(t => <option key={t} value={t} />)}<option value="Labour" /><option value="Other" /></datalist>
        <datalist id="biz-suppliers">{b.suppliers.map(s => <option key={s.id} value={s.name} />)}</datalist>
        {!job.costs.length ? <p className="text-xs text-muted-foreground">Log purchases and labour as you go. Untick Paid for bills you still owe; they show as "Due out" on the dashboard.</p> : (
          <div className="flex flex-col gap-2">
            {job.costs.map(c => (
              <div key={c.id} className="flex flex-wrap items-center gap-1.5 border-b border-border/30 pb-1.5">
                <div className="w-[130px]"><Text type="date" value={c.date} onChange={v => setCost(c.id, { date: v })} aria-label="Cost date" /></div>
                <div className="w-[150px]"><Text value={c.trade} list="biz-trades" onChange={v => setCost(c.id, { trade: v })} placeholder="Trade" aria-label="Trade" /></div>
                <select value={c.kind} onChange={e => setCost(c.id, { kind: e.target.value as Cost['kind'] })} className={`${inputCls} w-[100px]`} aria-label="Cost type">
                  <option value="material">Material</option><option value="labour">Labour</option><option value="other">Other</option>
                </select>
                <div className="w-[140px]"><Text value={c.supplier} list="biz-suppliers" onChange={v => setCost(c.id, { supplier: v })} placeholder="Supplier / who" aria-label="Supplier" /></div>
                <Text value={c.description} onChange={v => setCost(c.id, { description: v })} placeholder="What for" className="flex-1 min-w-[140px]" aria-label="Description" />
                <div className="w-28"><Num value={c.amount} onChange={v => setCost(c.id, { amount: v })} aria-label="Cost amount" /></div>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={c.paid} onChange={e => setCost(c.id, { paid: e.target.checked })} /> Paid</label>
                <button type="button" aria-label="Remove cost" onClick={() => setJob({ costs: job.costs.filter(x => x.id !== c.id) })} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        )}
        {trades.length > 0 && (
          <div data-tour="biz-cost-vs" className="mt-3">
            <div className="text-[11px] font-semibold text-muted-foreground mb-1">Spent vs BOQ allowance, by trade{!isOpenProject && ' (open this project to see its BOQ allowances)'}</div>
            <div className="flex flex-col gap-1">
              {trades.map(t => {
                const pct = t.allowed ? Math.min(100, (t.spent / t.allowed) * 100) : 100;
                const over = t.allowed > 0 && t.spent > t.allowed;
                return (
                  <div key={t.trade} className="text-xs">
                    <div className="flex justify-between gap-2"><span className="truncate">{t.trade}</span><span className={`tabular-nums ${over ? 'text-red-400 font-semibold' : ''}`}>{K(t.spent)}{t.allowed ? ` / ${K(t.allowed)}` : ''}</span></div>
                    <div className="h-1.5 rounded bg-muted overflow-hidden"><div className={`h-full ${over ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <Card title="Notes">
        <Text multiline value={job.notes} onChange={v => setJob({ notes: v })} placeholder="Anything to remember about this job" aria-label="Job notes" />
      </Card>

      <div className="flex flex-wrap gap-2 justify-between">
        {b.invoices.some(i => i.jobId === job.id) && <span className="text-[11px] text-muted-foreground flex items-center gap-1"><ExternalLink className="w-3 h-3" /> Invoices of this job are under the Invoices tab too.</span>}
        <DeleteBtn label="Delete job" onConfirm={() => { update(cur => remove(cur, 'jobs', job.id)); onDeleted(); }} />
      </div>
    </div>
  );
}
