import { kv } from '@/platform/kv';
import { getNotes } from './store';

/** Scans Notepad notes for development ideas and turns them into actionable proposals. */

const STATE_KEY = 'wxp_idea_states_v1';

export type IdeaStatus = 'new' | 'develop' | 'skipped' | 'never';

export interface IdeaState {
  status: IdeaStatus;
  /** Hash of the sentence text when status was set — a change re-surfaces skipped ideas */
  hash: string;
  answers?: Record<string, string>;
  updatedAt: string;
}

export interface IdeaQuestion { id: string; q: string; options: string[] }

export interface DetectedIdea {
  id: string;
  noteId: string;
  text: string;
  hash: string;
  area: string;
  proposal: string;
  questions: IdeaQuestion[];
}

const TRIGGERS = /\b(add|should|fix|improve|todo|idea:|it'?d be nice|feature|bug|maybe we could|need to|want to|make it|allow|broken|doesn'?t work)\b/i;

const AREAS: { area: string; re: RegExp }[] = [
  { area: 'BOQ / Rates', re: /\b(boq|rate|price|size|material|quote|supplier)\b/i },
  { area: 'Invoices', re: /\b(invoice|gst|receipt|payment|rent)\b/i },
  { area: 'Drawings / 3D Draft', re: /\b(drawing|sketch|3d|draft|sheet|register)\b/i },
  { area: 'Backup / Drive', re: /\b(drive|backup|restore|export|import|json)\b/i },
  { area: 'Timber', re: /\b(timber|cut|length)\b/i },
  { area: 'Printing / PDF', re: /\b(print|pdf|a4|a3)\b/i },
  { area: 'Mobile', re: /\b(mobile|phone|tablet)\b/i },
];

export function hashText(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => s.length > 8);
}

function buildProposal(text: string, area: string): { proposal: string; questions: IdeaQuestion[] } {
  const isBug = /\b(fix|bug|broken|doesn'?t work|error|wrong)\b/i.test(text);
  const clean = text.replace(/^(todo|idea)\s*:\s*/i, '').replace(/[.!]+$/, '');
  const proposal = isBug
    ? `Investigate and fix in ${area}: "${clean}". Reproduce the issue, fix the cause, and add a safeguard so it can't silently happen again.`
    : `Build in ${area}: "${clean}". Add it to the existing workflow with minimal extra clicks, keep it in the app's saved data and backups, and log it in Version History.`;
  const questions: IdeaQuestion[] = [
    { id: 'priority', q: 'How urgent is this?', options: ['Now', 'Next build', 'Someday'] },
  ];
  if (isBug) {
    questions.push({ id: 'where', q: 'Where does it happen?', options: ['Desktop', 'Mobile', 'Both'] });
  } else {
    questions.push({ id: 'scope', q: 'How big should it be?', options: ['Quick tweak', 'Full feature', 'Suggest the best'] });
    questions.push({ id: 'placement', q: 'Where should it live?', options: ['Existing tab', 'New button/panel', 'Automatic (no UI)'] });
  }
  return { proposal, questions };
}

export function scanNotesForIdeas(): DetectedIdea[] {
  const out: DetectedIdea[] = [];
  for (const note of getNotes()) {
    if (!note?.text || note.completed) continue;
    splitSentences(note.text).forEach((s, i) => {
      if (!TRIGGERS.test(s)) return;
      const area = AREAS.find(a => a.re.test(s))?.area ?? 'General';
      const { proposal, questions } = buildProposal(s, area);
      out.push({ id: `${note.id}:${i}`, noteId: note.id, text: s, hash: hashText(s), area, proposal, questions });
    });
  }
  return out;
}

export function getIdeaStates(): Record<string, IdeaState> {
  try { return JSON.parse(kv.getItem(STATE_KEY) || '{}') || {}; } catch { return {}; }
}

export function setIdeaState(id: string, patch: Partial<IdeaState> & { hash: string }) {
  const all = getIdeaStates();
  all[id] = { ...all[id], status: patch.status ?? all[id]?.status ?? 'new', ...patch, updatedAt: new Date().toISOString() };
  kv.setItem(STATE_KEY, JSON.stringify(all));
  window.dispatchEvent(new Event('wxp:ideas-changed'));
}

/** Effective status: skipped/develop ideas re-surface as 'new' when their text changes; 'never' sticks. */
export function effectiveStatus(idea: DetectedIdea, states = getIdeaStates()): IdeaStatus {
  const s = states[idea.id];
  if (!s) return 'new';
  if (s.status === 'never') return 'never';
  return s.hash === idea.hash ? s.status : 'new';
}

export function pendingIdeaCount(): number {
  const states = getIdeaStates();
  return scanNotesForIdeas().filter(i => effectiveStatus(i, states) === 'new').length;
}

export function importIdeaStates(data: unknown) {
  if (!data || typeof data !== 'object') return;
  const all = getIdeaStates();
  for (const [id, s] of Object.entries(data as Record<string, IdeaState>)) {
    if (!s?.updatedAt) continue;
    if (!all[id] || all[id].updatedAt < s.updatedAt) all[id] = s;
  }
  kv.setItem(STATE_KEY, JSON.stringify(all));
}

export function formatForZite(idea: DetectedIdea, answers: Record<string, string>): string {
  const qa = idea.questions.map(q => `- ${q.q} ${answers[q.id] ?? '(no answer)'}`).join('\n');
  return `Yes, please develop this for wXp! (apps/wxp-8)\n\nMy note: "${idea.text}"\nArea: ${idea.area}\n\nProposal: ${idea.proposal}\n\nAnswers:\n${qa}`;
}
