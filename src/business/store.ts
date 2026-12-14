/**
 * Storage for the business record (kv 'wxp_business_v1', never localStorage) + a React hook.
 * Other parts of the app (quote / variation documents) use the small helpers at the bottom:
 *   nextDocNumber(kind, projectName, title?)  → takes the next number, logs it, links it to the project's job
 *   getJob(projectName) / setJobStage(projectName, stage)
 */
import { useCallback, useEffect, useState } from 'react';
import { kv } from '@/platform/kv';
import { BusinessData, DocKind, Job, JobStage, advanceStage, jobForProject, newJob, normalizeBusiness, stagesFrom, takeDocNo, upsert } from './model';

export const BUSINESS_KEY = 'wxp_business_v1';
export const BUSINESS_CHANGED_EVENT = 'wxp:business-changed';

let cache: BusinessData | null = null;
export function getBusiness(): BusinessData {
  if (cache) return cache;
  try { cache = normalizeBusiness(JSON.parse(kv.getItem(BUSINESS_KEY) || 'null')); }
  catch { cache = normalizeBusiness(null); }
  return cache;
}
export function saveBusiness(b: BusinessData) {
  cache = b;
  try { kv.setItem(BUSINESS_KEY, JSON.stringify(b)); }
  catch (e) { console.error('Business save failed', e); }
  window.dispatchEvent(new Event(BUSINESS_CHANGED_EVENT));
}
/** For tests: forget the in-memory copy. */
export const resetBusinessCache = () => { cache = null; };

export function useBusiness(): [BusinessData, (next: BusinessData | ((b: BusinessData) => BusinessData)) => void] {
  const [b, setB] = useState<BusinessData>(getBusiness);
  useEffect(() => {
    const h = () => setB(getBusiness());
    window.addEventListener(BUSINESS_CHANGED_EVENT, h);
    return () => window.removeEventListener(BUSINESS_CHANGED_EVENT, h);
  }, []);
  const update = useCallback((next: BusinessData | ((b: BusinessData) => BusinessData)) => {
    saveBusiness(typeof next === 'function' ? next(getBusiness()) : next);
  }, []);
  return [b, update];
}

/* ── helpers for other parts of the app ── */

export const getJob = (projectName: string): Job | undefined => jobForProject(getBusiness(), projectName);

/** v6.4: bind the project's job to a folder in wXp ▸ Projects ('' = named like the project). */
export function setJobFolder(projectName: string, folder: string) {
  if (!projectName.trim()) return;
  const j = ensureJob(projectName);
  saveBusiness(upsert(getBusiness(), 'jobs', { ...j, folder }));
}

/** The project's job, made if it does not exist yet. */
export function ensureJob(projectName: string): Job {
  const b = getBusiness();
  const j = jobForProject(b, projectName);
  if (j) return j;
  const n = newJob(projectName.trim());
  saveBusiness(upsert(b, 'jobs', n));
  return n;
}

/** Moves the project's job forward to this stage (never backwards). */
export function setJobStage(projectName: string, stage: JobStage) {
  const j = ensureJob(projectName);
  const next = advanceStage(j, stage);
  if (next !== j) saveBusiness(upsert(getBusiness(), 'jobs', next));
}

/** Takes the next document number (company prefix + type + year + 3 digits) and logs it against the project's job. */
export function nextDocNumber(kind: DocKind, projectName = '', title = ''): string {
  const jobId = projectName.trim() ? ensureJob(projectName).id : '';
  const r = takeDocNo(getBusiness(), kind, jobId, title);
  saveBusiness(r.data);
  return r.no;
}

/** Copies a quote's number / amount / signing from the Take-Off quote into the project's job (fills only what is given). */
export function syncJobQuote(projectName: string, p: { quoteNo?: string; quoteAmount?: number; signedAt?: string }) {
  if (!projectName.trim()) return;
  const j = ensureJob(projectName);
  let next: Job = { ...j };
  if (p.quoteNo) { next.quoteNo = p.quoteNo; next.quoteDate = next.quoteDate || p.signedAt || new Date(Date.now() + 36e6).toISOString().slice(0, 10); next = advanceStage(next, 'quoted'); }
  if (p.quoteAmount != null && p.quoteAmount > 0) next.quoteAmount = Math.round(p.quoteAmount * 100) / 100;
  if (p.signedAt) {
    next.signedAt = p.signedAt; next = advanceStage(next, 'signed');
    if (!next.stages.length) next.stages = stagesFrom(getBusiness().settings);
  }
  saveBusiness(upsert(getBusiness(), 'jobs', next));
}
