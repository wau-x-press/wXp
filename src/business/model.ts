/**
 * Business admin (v6.2): clients, numbered documents, the job lifecycle, payment stages, invoices,
 * payments, costs against the quote and suppliers. One record for the whole app (not per project),
 * kept in kv 'wxp_business_v1' and carried in every save file as `business`.
 *
 * Rollover rules, same as the database: restoring a file ADDS records (union by id, the newer
 * `updatedAt` wins), counters only go up, and a record is removed only when you delete it
 * (the deletion mark travels in `deleted`). Pure functions here; React lives in useBusiness.ts.
 */

export type DocKind = 'estimate' | 'quote' | 'variation' | 'invoice' | 'receipt';
export const DOC_CODES: Record<DocKind, string> = { estimate: 'EST', quote: 'Q', variation: 'V', invoice: 'INV', receipt: 'REC' };
export const DOC_LABELS: Record<DocKind, string> = { estimate: 'Rough estimate', quote: 'Quote', variation: 'Variation', invoice: 'Invoice', receipt: 'Receipt' };

export type JobStage = 'enquiry' | 'concept' | 'quoted' | 'signed' | 'inprogress' | 'invoiced' | 'closed' | 'lost';
export const STAGES: { id: JobStage; label: string }[] = [
  { id: 'enquiry', label: 'Enquiry' }, { id: 'concept', label: 'Concept' }, { id: 'quoted', label: 'Quoted' },
  { id: 'signed', label: 'Signed' }, { id: 'inprogress', label: 'In progress' }, { id: 'invoiced', label: 'Invoiced' },
  { id: 'closed', label: 'Closed' }, { id: 'lost', label: 'Lost' },
];
export const stageLabel = (s: JobStage) => STAGES.find(x => x.id === s)?.label || s;
const stageIndex = (s: JobStage) => STAGES.findIndex(x => x.id === s);

interface Rec { id: string; createdAt: string; updatedAt: string }

export interface Client extends Rec { name: string; company: string; phone: string; email: string; address: string; notes: string }
export interface Supplier extends Rec { name: string; phone: string; email: string; notes: string }

export interface PaymentStage { id: string; label: string; percent: number; invoiceId?: string }
export interface Variation { id: string; no: string; date: string; title: string; amount: number; status: 'draft' | 'sent' | 'signed' | 'declined' }
export interface Cost { id: string; date: string; trade: string; supplier: string; description: string; amount: number; kind: 'material' | 'labour' | 'other'; paid: boolean }

export interface Job extends Rec {
  /** Name of the wXp project this job belongs to (matched case-insensitively). */
  projectName: string;
  /** v6.4: folder in wXp ▸ Projects, when it is not named like the project. */
  folder?: string;
  clientId: string;
  stage: JobStage;
  estimateNo: string;
  estimateAmount: number;
  quoteNo: string;
  quoteAmount: number;
  quoteDate: string;
  validDays: number;
  signedAt: string;
  stages: PaymentStage[];
  variations: Variation[];
  costs: Cost[];
  notes: string;
}

export interface InvoiceLine { id: string; description: string; amount: number }
export interface Invoice extends Rec {
  no: string; jobId: string; clientId: string; date: string; dueDate: string;
  lines: InvoiceLine[]; gst: boolean; void: boolean; notes: string;
}
export interface Payment extends Rec { invoiceId: string; date: string; amount: number; method: string; receiptNo: string }
export interface DocRecord { id: string; no: string; kind: DocKind; date: string; jobId: string; title: string }

export interface BusinessSettings {
  /** Short company prefix put in front of every number, e.g. "AB" → AB-Q-2026-001. Empty = no prefix. */
  prefix: string;
  gstOn: boolean;
  gstRate: number;
  paymentDays: number;
  companyName: string; companyAddress: string; companyPhone: string; companyEmail: string;
  bankLines: string;
  invoiceFooter: string;
  defaultStages: { label: string; percent: number }[];
}

export interface BusinessData {
  version: 1;
  settings: BusinessSettings;
  /** `${kind}:${year}` → last number used */
  counters: Record<string, number>;
  clients: Client[];
  suppliers: Supplier[];
  jobs: Job[];
  invoices: Invoice[];
  payments: Payment[];
  docs: DocRecord[];
  /** id → when you deleted it */
  deleted: Record<string, string>;
}

export const defaultSettings = (): BusinessSettings => ({
  prefix: '', gstOn: false, gstRate: 10, paymentDays: 14,
  companyName: '', companyAddress: '', companyPhone: '', companyEmail: '', bankLines: '',
  invoiceFooter: 'Thank you for your business.',
  defaultStages: [{ label: 'Deposit', percent: 30 }, { label: 'Frame up', percent: 30 }, { label: 'Lock up', percent: 30 }, { label: 'Completion', percent: 10 }],
});

export const emptyBusiness = (): BusinessData => ({
  version: 1, settings: defaultSettings(), counters: {}, clients: [], suppliers: [], jobs: [], invoices: [], payments: [], docs: [], deleted: {},
});

export const uid = (p = 'b') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const nowIso = () => new Date().toISOString();
/** Today in PNG time (UTC+10) as yyyy-mm-dd. */
export const today = (d = new Date()) => new Date(d.getTime() + 10 * 3600_000).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Fills defaults for anything missing (older or partial data). */
export function normalizeBusiness(raw: any): BusinessData {
  const b = emptyBusiness();
  if (!raw || typeof raw !== 'object') return b;
  const arr = (x: any) => (Array.isArray(x) ? x.filter((r: any) => r && typeof r.id === 'string') : []);
  b.settings = { ...b.settings, ...(raw.settings || {}) };
  if (!Array.isArray(b.settings.defaultStages)) b.settings.defaultStages = defaultSettings().defaultStages;
  b.counters = raw.counters && typeof raw.counters === 'object' ? { ...raw.counters } : {};
  b.clients = arr(raw.clients); b.suppliers = arr(raw.suppliers); b.invoices = arr(raw.invoices).map((i: any) => ({ lines: [], gst: false, void: false, notes: '', ...i }));
  b.payments = arr(raw.payments); b.docs = arr(raw.docs);
  b.jobs = arr(raw.jobs).map((j: any) => ({ ...newJob(''), ...j, stages: arr(j.stages), variations: arr(j.variations), costs: arr(j.costs) }));
  b.deleted = raw.deleted && typeof raw.deleted === 'object' ? { ...raw.deleted } : {};
  return b;
}

/* ── numbering ── */

export function formatDocNo(prefix: string, kind: DocKind, year: number, n: number) {
  return `${prefix.trim() ? `${prefix.trim().toUpperCase()}-` : ''}${DOC_CODES[kind]}-${year}-${String(n).padStart(3, '0')}`;
}
/** The number the next document of this kind will get (does not use it up). */
export function peekDocNo(b: BusinessData, kind: DocKind, date = today()) {
  const year = Number(date.slice(0, 4));
  return formatDocNo(b.settings.prefix, kind, year, (b.counters[`${kind}:${year}`] || 0) + 1);
}
/** Uses up the next number and logs the document. Returns the new data and the number. */
export function takeDocNo(b: BusinessData, kind: DocKind, jobId = '', title = '', date = today()): { data: BusinessData; no: string } {
  const year = Number(date.slice(0, 4));
  const key = `${kind}:${year}`;
  const n = (b.counters[key] || 0) + 1;
  const no = formatDocNo(b.settings.prefix, kind, year, n);
  return { no, data: { ...b, counters: { ...b.counters, [key]: n }, docs: [...b.docs, { id: uid('doc'), no, kind, date, jobId, title }] } };
}

/* ── records ── */

export const newClient = (name = ''): Client => ({ id: uid('cl'), name, company: '', phone: '', email: '', address: '', notes: '', createdAt: nowIso(), updatedAt: nowIso() });
export const newSupplier = (name = ''): Supplier => ({ id: uid('sup'), name, phone: '', email: '', notes: '', createdAt: nowIso(), updatedAt: nowIso() });
export function newJob(projectName: string, clientId = ''): Job {
  return {
    id: uid('job'), projectName, clientId, stage: 'enquiry', estimateNo: '', estimateAmount: 0, quoteNo: '', quoteAmount: 0, quoteDate: '',
    validDays: 30, signedAt: '', stages: [], variations: [], costs: [], notes: '', createdAt: nowIso(), updatedAt: nowIso(),
  };
}
export const stagesFrom = (s: BusinessSettings): PaymentStage[] => s.defaultStages.map(x => ({ id: uid('ps'), label: x.label, percent: x.percent }));

const touch = <T extends Rec>(r: T): T => ({ ...r, updatedAt: nowIso() });
type ListKey = 'clients' | 'suppliers' | 'jobs' | 'invoices' | 'payments';
export function upsert<K extends ListKey>(b: BusinessData, key: K, rec: BusinessData[K][number]): BusinessData {
  const list = b[key] as Rec[];
  const t = touch(rec as Rec);
  const i = list.findIndex(r => r.id === t.id);
  return { ...b, [key]: i < 0 ? [...list, t] : list.map(r => (r.id === t.id ? t : r)) };
}
/** Deletes for good (and remembers it so a restore does not bring it back). Payments of a deleted invoice go too. */
export function remove(b: BusinessData, key: ListKey, id: string): BusinessData {
  const at = nowIso();
  const deleted = { ...b.deleted, [id]: at };
  let next: BusinessData = { ...b, [key]: (b[key] as Rec[]).filter(r => r.id !== id), deleted };
  if (key === 'invoices') {
    for (const p of next.payments.filter(p => p.invoiceId === id)) deleted[p.id] = at;
    next = { ...next, payments: next.payments.filter(p => p.invoiceId !== id), jobs: next.jobs.map(j => j.stages.some(s => s.invoiceId === id) ? { ...j, stages: j.stages.map(s => s.invoiceId === id ? { ...s, invoiceId: undefined } : s) } : j) };
  }
  return next;
}

export const projectKey = (name: string) => (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
export const jobForProject = (b: BusinessData, projectName: string) => (projectKey(projectName) ? b.jobs.find(j => projectKey(j.projectName) === projectKey(projectName)) : undefined);

/** Moves a job forward to `stage` (never backwards, except by hand). */
export function advanceStage(j: Job, stage: JobStage): Job {
  if (j.stage === 'lost' || j.stage === 'closed') return j;
  return stageIndex(stage) > stageIndex(j.stage) ? { ...j, stage } : j;
}

/* ── money ── */

export function invoiceTotals(inv: Invoice, s: BusinessSettings) {
  const subtotal = r2(inv.lines.reduce((t, l) => t + (Number(l.amount) || 0), 0));
  const gst = inv.gst ? r2(subtotal * (s.gstRate || 0) / 100) : 0;
  return { subtotal, gst, total: r2(subtotal + gst) };
}
export const paidOn = (b: BusinessData, invoiceId: string) => r2(b.payments.filter(p => p.invoiceId === invoiceId).reduce((t, p) => t + (Number(p.amount) || 0), 0));

export type InvoiceStatus = 'void' | 'paid' | 'part' | 'overdue' | 'due';
export function invoiceStatus(b: BusinessData, inv: Invoice, on = today()): InvoiceStatus {
  if (inv.void) return 'void';
  const { total } = invoiceTotals(inv, b.settings);
  const paid = paidOn(b, inv.id);
  if (total > 0 && paid >= total - 0.005) return 'paid';
  if (inv.dueDate && inv.dueDate < on) return 'overdue';
  return paid > 0 ? 'part' : 'due';
}
export const balanceOf = (b: BusinessData, inv: Invoice) => (inv.void ? 0 : r2(invoiceTotals(inv, b.settings).total - paidOn(b, inv.id)));

/** Contract value = signed quote + signed variations. */
export function contractValue(j: Job) {
  return r2((j.quoteAmount || 0) + j.variations.filter(v => v.status === 'signed').reduce((t, v) => t + (Number(v.amount) || 0), 0));
}
export function jobMoney(b: BusinessData, j: Job) {
  const invs = b.invoices.filter(i => i.jobId === j.id && !i.void);
  const invoiced = r2(invs.reduce((t, i) => t + invoiceTotals(i, b.settings).total, 0));
  const paid = r2(invs.reduce((t, i) => t + paidOn(b, i.id), 0));
  const costs = r2(j.costs.reduce((t, c) => t + (Number(c.amount) || 0), 0));
  const contract = contractValue(j);
  return { contract, invoiced, paid, owed: r2(invoiced - paid), costs, profit: r2(contract - costs), toInvoice: r2(Math.max(0, contract - invs.reduce((t, i) => t + invoiceTotals(i, b.settings).subtotal, 0))) };
}

/** Costs grouped by trade next to what the quote allowed for that trade (allowances come from the BOQ). */
export function costsByTrade(j: Job, allowances: Record<string, number> = {}) {
  const m = new Map<string, { trade: string; allowed: number; spent: number }>();
  for (const [t, a] of Object.entries(allowances)) m.set(t, { trade: t, allowed: r2(a), spent: 0 });
  for (const c of j.costs) {
    const t = c.trade || 'Other';
    const row = m.get(t) || { trade: t, allowed: 0, spent: 0 };
    row.spent = r2(row.spent + (Number(c.amount) || 0)); m.set(t, row);
  }
  return [...m.values()].filter(r => r.allowed || r.spent);
}

/** The numbers on the Business dashboard. */
export function dashboard(b: BusinessData, on = today()) {
  const live = b.jobs.filter(j => j.stage !== 'lost' && j.stage !== 'closed');
  const byStage = STAGES.map(s => ({ ...s, count: b.jobs.filter(j => j.stage === s.id).length, value: r2(b.jobs.filter(j => j.stage === s.id).reduce((t, j) => t + (contractValue(j) || j.estimateAmount || 0), 0)) }));
  const awaiting = b.jobs.filter(j => j.stage === 'quoted');
  const invs = b.invoices.filter(i => !i.void);
  const owed = r2(invs.reduce((t, i) => t + Math.max(0, balanceOf(b, i)), 0));
  const overdue = invs.filter(i => invoiceStatus(b, i, on) === 'overdue');
  const dueOut = r2(b.jobs.flatMap(j => j.costs).filter(c => !c.paid).reduce((t, c) => t + (Number(c.amount) || 0), 0));
  const month = on.slice(0, 7);
  const paidThisMonth = r2(b.payments.filter(p => (p.date || '').startsWith(month)).reduce((t, p) => t + (Number(p.amount) || 0), 0));
  return { live: live.length, byStage, awaiting, awaitingValue: r2(awaiting.reduce((t, j) => t + j.quoteAmount, 0)), owed, overdue, overdueValue: r2(overdue.reduce((t, i) => t + balanceOf(b, i), 0)), dueOut, paidThisMonth };
}

/* ── rollover merge (restore / import) ── */

function mergeRecs<T extends Rec>(a: T[], b: T[], block: Record<string, string>): T[] {
  const m = new Map<string, T>();
  for (const r of a) m.set(r.id, r);
  for (const r of b) {
    if (block[r.id]) continue;
    const cur = m.get(r.id);
    if (!cur || (r.updatedAt || '') > (cur.updatedAt || '')) m.set(r.id, r);
  }
  return [...m.values()];
}
/**
 * Adds the file's business records to ours (union by id, newer wins). Nothing of ours is removed:
 * the file's deletion marks only stop its own copies coming back (never for things still on this device),
 * unless honourDeletions is off ("bring back things I deleted").
 */
export function mergeBusiness(local: BusinessData, incoming: any, honourDeletions = true): BusinessData {
  const inc = normalizeBusiness(incoming);
  const localIds = new Set([...local.clients, ...local.suppliers, ...local.jobs, ...local.invoices, ...local.payments].map(r => r.id));
  const fileMarks: Record<string, string> = {};
  if (honourDeletions) for (const [id, at] of Object.entries(inc.deleted)) if (!localIds.has(id)) fileMarks[id] = at;
  const block = honourDeletions ? { ...fileMarks, ...local.deleted } : {};
  const counters = { ...local.counters };
  for (const [k, n] of Object.entries(inc.counters)) counters[k] = Math.max(counters[k] || 0, Number(n) || 0);
  const settingsEmpty = !local.settings.companyName && !local.settings.prefix;
  const docSeen = new Set(local.docs.map(d => d.id));
  const deleted = { ...fileMarks, ...local.deleted };
  if (!honourDeletions) for (const id of [...inc.clients, ...inc.suppliers, ...inc.jobs, ...inc.invoices, ...inc.payments].map(r => r.id)) delete deleted[id];
  return {
    version: 1,
    settings: settingsEmpty ? inc.settings : local.settings,
    counters,
    clients: mergeRecs(local.clients, inc.clients, block),
    suppliers: mergeRecs(local.suppliers, inc.suppliers, block),
    jobs: mergeRecs(local.jobs, inc.jobs, block),
    invoices: mergeRecs(local.invoices, inc.invoices, block),
    payments: mergeRecs(local.payments, inc.payments, block),
    docs: [...local.docs, ...inc.docs.filter(d => !docSeen.has(d.id))],
    deleted,
  };
}

/* ── CSV for the accountant ── */

const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows: unknown[][]) => rows.map(r => r.map(csvCell).join(',')).join('\r\n');
export function exportCsv(b: BusinessData): string {
  const client = (id: string) => b.clients.find(c => c.id === id)?.name || '';
  const job = (id: string) => b.jobs.find(j => j.id === id);
  const inv: unknown[][] = [['Invoice', 'Date', 'Due', 'Client', 'Project', 'Subtotal', 'GST', 'Total', 'Paid', 'Balance', 'Status']];
  for (const i of b.invoices) {
    const t = invoiceTotals(i, b.settings);
    inv.push([i.no, i.date, i.dueDate, client(i.clientId), job(i.jobId)?.projectName || '', t.subtotal, t.gst, t.total, paidOn(b, i.id), balanceOf(b, i), invoiceStatus(b, i)]);
  }
  const pay: unknown[][] = [['Receipt', 'Date', 'Invoice', 'Amount', 'Method']];
  for (const p of b.payments) pay.push([p.receiptNo, p.date, b.invoices.find(i => i.id === p.invoiceId)?.no || '', p.amount, p.method]);
  const cost: unknown[][] = [['Date', 'Project', 'Trade', 'Type', 'Supplier', 'Description', 'Amount', 'Paid']];
  for (const j of b.jobs) for (const c of j.costs) cost.push([c.date, j.projectName, c.trade, c.kind, c.supplier, c.description, c.amount, c.paid ? 'yes' : 'no']);
  return ['INVOICES', csv(inv), '', 'PAYMENTS', csv(pay), '', 'COSTS', csv(cost)].join('\r\n');
}
