/**
 * Business page (v6.2): the app side of running the company.
 *   Dashboard · Jobs · Invoices · Clients · Suppliers · Settings
 * Data: src/business/ (kv wxp_business_v1, carried in save files as `business`, rollover merge on restore).
 * Works in a narrow window and on the phone: lists on top, the open record below (wide: side by side).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutDashboard, Briefcase, Receipt, Users, Truck, Settings2, Plus, Download, ChevronRight, ArrowLeft } from 'lucide-react';
import { AppState } from '@/types';
import { getGrandTotal } from '@/engine';
import { useTourReveal } from '@/lib/tour';
import { useBusiness } from '@/business/store';
import {
  BusinessData, Client, Invoice, JobStage, STAGES, Supplier, addDays, balanceOf, dashboard, exportCsv, invoiceStatus, invoiceTotals, jobForProject,
  jobMoney, newClient, newJob, newSupplier, nowIso, peekDocNo, remove, stageLabel, takeDocNo, today, uid, upsert,
} from '@/business/model';
import JobPanel from './JobPanel';
import InvoicePanel from './InvoicePanel';
import { Btn, Card, Chip, DeleteBtn, Field, K, Num, Stat, Text, downloadText, inputCls } from './ui';

type Tab = 'dash' | 'jobs' | 'invoices' | 'clients' | 'suppliers' | 'settings';
const TABS: { id: Tab; label: string; icon: typeof Briefcase }[] = [
  { id: 'dash', label: 'Dashboard', icon: LayoutDashboard }, { id: 'jobs', label: 'Jobs', icon: Briefcase }, { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'clients', label: 'Clients', icon: Users }, { id: 'suppliers', label: 'Suppliers', icon: Truck }, { id: 'settings', label: 'Settings', icon: Settings2 },
];

export default function BusinessPage({ state, onChange = () => {} }: { state: AppState; onChange?: (p: Partial<AppState>) => void }) {
  const [b, update] = useBusiness();
  const [tab, setTab] = useState<Tab>('dash');
  const [openId, setOpenId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<JobStage | 'live' | 'all'>('live');
  // tour: 'biz:tab:<tab>' opens a tab, 'biz:job' / 'biz:invoice' / 'biz:client' open the newest record of that kind
  useTourReveal(a => {
    if (a.startsWith('biz:tab:')) { setTab(a.slice(8) as Tab); setOpenId(null); }
    const newest = <T extends { id: string; updatedAt: string }>(l: T[]) => [...l].sort((x, y) => (y.updatedAt || '').localeCompare(x.updatedAt || ''))[0]?.id ?? null;
    if (a === 'biz:job') { setTab('jobs'); setOpenId(newest(b.jobs)); }
    if (a === 'biz:invoice') { setTab('invoices'); setOpenId(newest(b.invoices)); }
  });

  const go = (t: Tab, id: string | null = null) => { setTab(t); setOpenId(id); };
  const projectName = (state.project?.name || '').trim();
  const projectJob = jobForProject(b, projectName);

  const newJobForProject = () => {
    const name = projectJob ? '' : projectName;
    let clientId = '';
    let next = b;
    const cname = (state.project?.client || '').trim();
    if (name && cname) {
      const hit = b.clients.find(c => c.name.trim().toLowerCase() === cname.toLowerCase());
      if (hit) clientId = hit.id; else { const c = newClient(cname); next = upsert(next, 'clients', c); clientId = c.id; }
    }
    const j = { ...newJob(name, clientId), estimateAmount: 0, quoteAmount: name ? Math.round(getGrandTotal(state) * 100) / 100 : 0 };
    update(upsert(next, 'jobs', j));
    go('jobs', j.id);
  };
  const newInvoice = (jobId = '') => {
    const job = b.jobs.find(j => j.id === jobId);
    const r = takeDocNo(b, 'invoice', jobId, job?.projectName || '');
    const inv: Invoice = { id: uid('inv'), no: r.no, jobId, clientId: job?.clientId || '', date: today(), dueDate: addDays(today(), b.settings.paymentDays || 14), lines: [{ id: uid('ln'), description: '', amount: 0 }], gst: b.settings.gstOn, void: false, notes: '', createdAt: nowIso(), updatedAt: nowIso() };
    update(upsert(r.data, 'invoices', inv));
    go('invoices', inv.id);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden" data-tour="biz-page">
      <div data-tour="biz-tabs" className="px-2 py-1.5 border-b border-border/60 flex flex-wrap items-center gap-1 shrink-0">
        {TABS.map(t => (
          <button key={t.id} type="button" data-tour={`biz-tab-${t.id}`} onClick={() => go(t.id)} aria-pressed={tab === t.id}
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5 ${tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <t.icon /> {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <Btn tour="biz-csv" title="Invoices, payments and costs as a spreadsheet file (CSV) for your accountant" onClick={() => downloadText(exportCsv(b), `wXp business ${today()}.csv`)}><Download /> CSV</Btn>
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-3">
        {tab === 'dash' && <Dashboard b={b} projectName={projectName} hasProjectJob={!!projectJob} onNewJob={newJobForProject} go={go} />}
        {tab === 'jobs' && (
          <Split open={!!openId && !!b.jobs.find(j => j.id === openId)} onBack={() => setOpenId(null)}
            list={<>
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                <select value={stageFilter} onChange={e => setStageFilter(e.target.value as typeof stageFilter)} className={`${inputCls} w-auto`} aria-label="Filter jobs">
                  <option value="live">Live jobs</option><option value="all">All jobs</option>{STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                <div className="flex-1" />
                <Btn tone="primary" tour="biz-new-job" onClick={newJobForProject} title={projectName && !projectJob ? `New job for "${projectName}"` : 'New job'}><Plus /> New job</Btn>
              </div>
              <JobList b={b} filter={stageFilter} openId={openId} onOpen={id => setOpenId(id)} />
            </>}
            detail={(() => { const j = b.jobs.find(x => x.id === openId); return j ? <JobPanel key={j.id} job={j} b={b} update={update} state={state} onChange={onChange} onOpenInvoice={id => go('invoices', id)} onDeleted={() => setOpenId(null)} /> : null; })()}
          />
        )}
        {tab === 'invoices' && (
          <Split open={!!openId && !!b.invoices.find(i => i.id === openId)} onBack={() => setOpenId(null)}
            list={<>
              <div className="flex items-center gap-1.5 mb-2">
                <span className="text-xs text-muted-foreground flex-1">Next number: <span className="font-mono">{peekDocNo(b, 'invoice')}</span></span>
                <Btn tone="primary" tour="biz-new-invoice" onClick={() => newInvoice(projectJob?.id || '')}><Plus /> New invoice</Btn>
              </div>
              <InvoiceList b={b} openId={openId} onOpen={id => setOpenId(id)} />
            </>}
            detail={(() => { const i = b.invoices.find(x => x.id === openId); return i ? <InvoicePanel key={i.id} inv={i} b={b} update={update} onDeleted={() => setOpenId(null)} onOpenJob={id => go('jobs', id)} /> : null; })()}
          />
        )}
        {tab === 'clients' && <Contacts kind="clients" b={b} update={update} openId={openId} setOpenId={setOpenId} go={go} />}
        {tab === 'suppliers' && <Contacts kind="suppliers" b={b} update={update} openId={openId} setOpenId={setOpenId} go={go} />}
        {tab === 'settings' && <SettingsTab b={b} update={update} />}
      </div>
    </div>
  );
}

/** List + open record: side by side when there is room (the window, not the screen), one at a time when narrow. */
function Split({ list, detail, open, onBack }: { list: React.ReactNode; detail: React.ReactNode; open: boolean; onBack: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setWide(el.clientWidth >= 900));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={`grid gap-3 ${open && wide ? 'grid-cols-[minmax(260px,340px)_1fr]' : ''}`}>
      {(!open || wide) && <div className="min-w-0">{list}</div>}
      {open && <div className="min-w-0">{!wide && <button type="button" onClick={onBack} className="mb-2 flex items-center gap-1 text-xs text-primary"><ArrowLeft className="w-3.5 h-3.5" /> Back to the list</button>}{detail}</div>}
    </div>
  );
}

function Row({ on, onClick, title, sub, right, tour }: { on?: boolean; onClick: () => void; title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; tour?: string }) {
  return (
    <button type="button" data-tour={tour} onClick={onClick} className={`w-full text-left flex items-center gap-2 rounded-lg border px-2.5 py-2 mb-1.5 ${on ? 'border-primary bg-primary/10' : 'border-border/50 bg-card/50 hover:border-primary/40'}`}>
      <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{title}</div>{sub && <div className="text-[11px] text-muted-foreground truncate">{sub}</div>}</div>
      {right}<ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
    </button>
  );
}

function JobList({ b, filter, openId, onOpen }: { b: BusinessData; filter: JobStage | 'live' | 'all'; openId: string | null; onOpen: (id: string) => void }) {
  const jobs = b.jobs.filter(j => filter === 'all' || (filter === 'live' ? j.stage !== 'closed' && j.stage !== 'lost' : j.stage === filter))
    .sort((a, c) => (c.updatedAt || '').localeCompare(a.updatedAt || ''));
  if (!jobs.length) return <p className="text-xs text-muted-foreground" data-tour="biz-jobs">No jobs here yet. Press New job: it picks up the open project's name, client and BOQ total.</p>;
  return (
    <div data-tour="biz-jobs">
      {jobs.map((j, i) => {
        const m = jobMoney(b, j);
        return <Row key={j.id} tour={i === 0 ? 'biz-job-row' : undefined} on={j.id === openId} onClick={() => onOpen(j.id)} title={j.projectName || '(no project name)'}
          sub={[b.clients.find(c => c.id === j.clientId)?.name, m.contract ? K(m.contract) : j.estimateAmount ? `est. ${K(j.estimateAmount)}` : ''].filter(Boolean).join(' · ')}
          right={<Chip kind="stage">{stageLabel(j.stage)}</Chip>} />;
      })}
    </div>
  );
}

function InvoiceList({ b, openId, onOpen }: { b: BusinessData; openId: string | null; onOpen: (id: string) => void }) {
  const list = [...b.invoices].sort((a, c) => (c.date || '').localeCompare(a.date || '') || c.no.localeCompare(a.no));
  if (!list.length) return <p className="text-xs text-muted-foreground" data-tour="biz-invoices">No invoices yet. Raise them from a job's payment stages, or press New invoice.</p>;
  return (
    <div data-tour="biz-invoices">
      {list.map(i => {
        const st = invoiceStatus(b, i);
        return <Row key={i.id} on={i.id === openId} onClick={() => onOpen(i.id)} title={<span className="font-mono">{i.no}</span>}
          sub={[b.clients.find(c => c.id === i.clientId)?.name, b.jobs.find(j => j.id === i.jobId)?.projectName, i.date].filter(Boolean).join(' · ')}
          right={<div className="text-right"><div className="text-xs tabular-nums">{K(invoiceTotals(i, b.settings).total)}</div>{st !== 'paid' && st !== 'void' && <div className="text-[10px] tabular-nums text-amber-400">owing {K(balanceOf(b, i))}</div>}<Chip kind={st} /></div>} />;
      })}
    </div>
  );
}

function Dashboard({ b, projectName, hasProjectJob, onNewJob, go }: { b: BusinessData; projectName: string; hasProjectJob: boolean; onNewJob: () => void; go: (t: Tab, id?: string | null) => void }) {
  const d = useMemo(() => dashboard(b), [b]);
  const maxCount = Math.max(1, ...d.byStage.map(s => s.count));
  return (
    <div className="flex flex-col gap-3">
      {projectName && !hasProjectJob && (
        <div className="rounded-xl border border-primary/40 bg-primary/10 p-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="flex-1 min-w-[200px]">The open project <b>{projectName}</b> has no job yet.</span>
          <Btn tone="primary" onClick={onNewJob}><Plus /> Make it a job</Btn>
        </div>
      )}
      <div data-tour="biz-kpis" className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        <Stat label="Live jobs" value={String(d.live)} onClick={() => go('jobs')} />
        <Stat label="Quotes awaiting reply" value={String(d.awaiting.length)} sub={d.awaitingValue ? K(d.awaitingValue) : undefined} onClick={() => go('jobs')} />
        <Stat label="Owed to you" value={K(d.owed)} sub={d.overdue.length ? `${d.overdue.length} overdue · ${K(d.overdueValue)}` : 'nothing overdue'} tone={d.overdue.length ? 'warn' : undefined} onClick={() => go('invoices')} />
        <Stat label="Due out (unpaid bills)" value={K(d.dueOut)} tone={d.dueOut ? 'warn' : undefined} />
        <Stat label="Paid to you this month" value={K(d.paidThisMonth)} tone="good" />
      </div>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
        <Card title="Jobs by stage" tour="biz-by-stage">
          <div className="flex flex-col gap-1">
            {d.byStage.map(s => (
              <div key={s.id} className="flex items-center gap-2 text-xs">
                <span className="w-20 shrink-0 text-muted-foreground">{s.label}</span>
                <div className="flex-1 h-4 rounded bg-muted/50 overflow-hidden"><div className="h-full bg-primary/70" style={{ width: `${(s.count / maxCount) * 100}%` }} /></div>
                <span className="w-6 text-right tabular-nums">{s.count}</span>
                <span className="w-28 text-right tabular-nums text-muted-foreground hidden min-[420px]:inline">{s.value ? K(s.value) : ''}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Needs a follow-up" tour="biz-follow">
          {!d.awaiting.length && !d.overdue.length ? <p className="text-xs text-muted-foreground">Nothing waiting. Quotes waiting for a reply and overdue invoices show here.</p> : <>
            {d.awaiting.map(j => <Row key={j.id} onClick={() => go('jobs', j.id)} title={j.projectName || '(no name)'} sub={`Quote ${j.quoteNo || ''} ${j.quoteDate ? `sent ${j.quoteDate}` : ''} · ${K(j.quoteAmount)}`} right={<Chip kind="sent">awaiting</Chip>} />)}
            {d.overdue.map(i => <Row key={i.id} onClick={() => go('invoices', i.id)} title={<span className="font-mono">{i.no}</span>} sub={`due ${i.dueDate} · owing ${K(balanceOf(b, i))}`} right={<Chip kind="overdue" />} />)}
          </>}
        </Card>
      </div>
    </div>
  );
}

function Contacts({ kind, b, update, openId, setOpenId, go }: { kind: 'clients' | 'suppliers'; b: BusinessData; update: (n: BusinessData | ((b: BusinessData) => BusinessData)) => void; openId: string | null; setOpenId: (id: string | null) => void; go: (t: Tab, id?: string | null) => void }) {
  const [q, setQ] = useState('');
  const list = (b[kind] as (Client | Supplier)[]).filter(c => !q || JSON.stringify(c).toLowerCase().includes(q.toLowerCase())).sort((a, c) => a.name.localeCompare(c.name));
  const open = (b[kind] as (Client | Supplier)[]).find(c => c.id === openId);
  const set = (p: Partial<Client & Supplier>) => open && update(cur => upsert(cur, kind, { ...((cur[kind] as (Client | Supplier)[]).find(c => c.id === open.id) || open), ...p } as never));
  const add = () => { const c = kind === 'clients' ? newClient('') : newSupplier(''); update(cur => upsert(cur, kind, c as never)); setOpenId(c.id); };
  const noun = kind === 'clients' ? 'client' : 'supplier';
  return (
    <Split open={!!open} onBack={() => setOpenId(null)}
      list={<>
        <div className="flex items-center gap-1.5 mb-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${kind}`} className={inputCls} aria-label={`Search ${kind}`} />
          <Btn tone="primary" tour={`biz-new-${noun}`} onClick={add}><Plus /> New</Btn>
        </div>
        <div data-tour={`biz-${kind}`}>
          {!list.length ? <p className="text-xs text-muted-foreground">No {kind} yet. Kept on this device and in your save file only.</p>
            : list.map(c => <Row key={c.id} on={c.id === openId} onClick={() => setOpenId(c.id)} title={c.name || '(no name)'} sub={[('company' in c && c.company) || '', c.phone, c.email].filter(Boolean).join(' · ')} />)}
        </div>
      </>}
      detail={open ? (
        <Card key={open.id} title={`${noun[0].toUpperCase()}${noun.slice(1)}`} tour="biz-contact">
          <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
            <Field label="Name"><Text value={open.name} onChange={v => set({ name: v })} aria-label="Name" /></Field>
            {kind === 'clients' && <Field label="Company"><Text value={(open as Client).company} onChange={v => set({ company: v })} aria-label="Company" /></Field>}
            <Field label="Phone"><Text value={open.phone} onChange={v => set({ phone: v })} aria-label="Phone" /></Field>
            <Field label="Email"><Text value={open.email} onChange={v => set({ email: v })} aria-label="Email" /></Field>
            {kind === 'clients' && <Field label="Address" className="col-span-full"><Text multiline value={(open as Client).address} onChange={v => set({ address: v })} aria-label="Address" /></Field>}
            <Field label="Notes" className="col-span-full"><Text multiline value={open.notes} onChange={v => set({ notes: v })} aria-label="Notes" /></Field>
          </div>
          {kind === 'clients' && (() => {
            const jobs = b.jobs.filter(j => j.clientId === open.id);
            return jobs.length ? <div className="mt-3"><div className="text-[11px] text-muted-foreground mb-1">Jobs</div>{jobs.map(j => <Row key={j.id} onClick={() => go('jobs', j.id)} title={j.projectName || '(no name)'} right={<Chip kind="stage">{stageLabel(j.stage)}</Chip>} />)}</div> : null;
          })()}
          <div className="flex justify-end mt-3"><DeleteBtn label={`Delete ${noun}`} onConfirm={() => { update(cur => remove(cur, kind, open.id)); setOpenId(null); }} /></div>
        </Card>
      ) : null}
    />
  );
}

function SettingsTab({ b, update }: { b: BusinessData; update: (n: BusinessData | ((b: BusinessData) => BusinessData)) => void }) {
  const s = b.settings;
  const set = (p: Partial<BusinessData['settings']>) => update(cur => ({ ...cur, settings: { ...cur.settings, ...p } }));
  const stagePct = s.defaultStages.reduce((t, x) => t + (Number(x.percent) || 0), 0);
  return (
    <div className="flex flex-col gap-3 max-w-[900px]">
      <Card title="Company details (on invoices and receipts; kept on this device and in your save file)" tour="biz-company">
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
          <Field label="Company name"><Text value={s.companyName} onChange={v => set({ companyName: v })} aria-label="Company name" /></Field>
          <Field label="Phone"><Text value={s.companyPhone} onChange={v => set({ companyPhone: v })} aria-label="Company phone" /></Field>
          <Field label="Email"><Text value={s.companyEmail} onChange={v => set({ companyEmail: v })} aria-label="Company email" /></Field>
          <Field label="Address" className="col-span-full"><Text multiline value={s.companyAddress} onChange={v => set({ companyAddress: v })} aria-label="Company address" /></Field>
          <Field label="Payment details (bank lines on every invoice)" className="col-span-full"><Text multiline value={s.bankLines} onChange={v => set({ bankLines: v })} aria-label="Bank lines" /></Field>
          <Field label="Footer line" className="col-span-full"><Text value={s.invoiceFooter} onChange={v => set({ invoiceFooter: v })} aria-label="Footer" /></Field>
        </div>
      </Card>
      <Card title="Document numbers" tour="biz-numbering">
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] items-end">
          <Field label="Company prefix (short, optional)"><Text value={s.prefix} onChange={v => set({ prefix: v.replace(/[^A-Za-z0-9]/g, '').slice(0, 6) })} aria-label="Prefix" /></Field>
          <div className="col-span-full text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
            Next: {(['estimate', 'quote', 'variation', 'invoice', 'receipt'] as const).map(k => <span key={k} className="font-mono text-foreground/90">{peekDocNo(b, k)}</span>)}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-1">Numbers start again at 001 each year and are never reused, even if a document is deleted.</p>
      </Card>
      <Card title="Tax and payment" tour="biz-tax">
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] items-end">
          <label className="flex items-center gap-2 text-sm h-8"><input type="checkbox" checked={s.gstOn} onChange={e => set({ gstOn: e.target.checked })} /> Charge GST on new invoices</label>
          <Field label="GST rate %"><Num value={s.gstRate} onChange={v => set({ gstRate: v })} aria-label="GST rate" /></Field>
          <Field label="Invoices due after (days)"><Num value={s.paymentDays} onChange={v => set({ paymentDays: v })} aria-label="Payment days" /></Field>
        </div>
      </Card>
      <Card title="My usual payment stages" tour="biz-default-stages" right={<>
        {stagePct !== 100 && <Chip kind="overdue">{stagePct}%</Chip>}
        <Btn onClick={() => set({ defaultStages: [...s.defaultStages, { label: 'Stage', percent: 0 }] })}><Plus /> Stage</Btn>
      </>}>
        <div className="flex flex-col gap-1.5">
          {s.defaultStages.map((x, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <Text value={x.label} onChange={v => set({ defaultStages: s.defaultStages.map((y, k) => (k === i ? { ...y, label: v } : y)) })} className="flex-1" aria-label="Stage name" />
              <div className="w-20"><Num value={x.percent} onChange={v => set({ defaultStages: s.defaultStages.map((y, k) => (k === i ? { ...y, percent: v } : y)) })} aria-label="Stage percent" /></div>
              <Btn tone="danger" onClick={() => set({ defaultStages: s.defaultStages.filter((_, k) => k !== i) })}>Remove</Btn>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
