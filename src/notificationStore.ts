import { kv } from '@/platform/kv';
// Persistent notification log — saved to localStorage so entries survive refresh/logout.
import { toast } from 'sonner';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';
export type NotificationCategory = 'backup' | 'restore' | 'project' | 'notes' | 'system' | 'sync' | 'drawing' | 'invoice';

export interface NotificationEntry {
  id: string;
  type: NotificationType;
  message: string;
  /** Optional raw error details — full stack trace, JSON body, HTTP status etc. */
  details?: string;
  category: NotificationCategory;
  timestamp: Date;
  read: boolean;
}

type Listener = () => void;

const STORAGE_KEY = 'wxp-notifications';

function loadFromStorage(): { entries: NotificationEntry[]; nextId: number } {
  try {
    const raw = kv.getItem(STORAGE_KEY);
    if (!raw) return { entries: [], nextId: 1 };
    const parsed = JSON.parse(raw) as any[];
    const entries: NotificationEntry[] = parsed.map((e: any) => ({
      ...e,
      timestamp: new Date(e.timestamp),
    }));
    const maxId = entries.reduce((m, e) => Math.max(m, parseInt(e.id, 10) || 0), 0);
    return { entries, nextId: maxId + 1 };
  } catch {
    return { entries: [], nextId: 1 };
  }
}

function saveToStorage(data: NotificationEntry[]) {
  try {
    kv.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* quota exceeded — silently drop */ }
}

const initial = loadFromStorage();
let entries: NotificationEntry[] = initial.entries;
let nextId = initial.nextId;
const listeners = new Set<Listener>();

function emit() {
  saveToStorage(entries);
  listeners.forEach((fn) => fn());
}

export function pushNotification(
  type: NotificationType,
  message: string,
  opts?: { details?: string; category?: NotificationCategory },
) {
  entries = [
    {
      id: String(nextId++),
      type,
      message,
      details: opts?.details,
      category: opts?.category || 'system',
      timestamp: new Date(),
      read: false,
    },
    ...entries,
  ].slice(0, 200); // cap at 200 to avoid unbounded growth
  emit();
}

export function getNotifications(): NotificationEntry[] {
  return entries;
}

export function getUnreadErrorCount(): number {
  return entries.filter((e) => !e.read && e.type === 'error').length;
}

export function getUnreadCount(): number {
  return entries.filter((e) => !e.read).length;
}

export function markAllRead() {
  entries = entries.map((e) => ({ ...e, read: true }));
  emit();
}

export function clearAll() {
  entries = [];
  emit();
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Error entries serialised for JSON export (persist across workspaces) */
export function getErrorLogForExport() {
  return entries.filter(e => e.type === 'error').map(e => ({ ...e, timestamp: e.timestamp.toISOString() }));
}

/** Merge imported error entries (dedupe by timestamp+message) */
export function importErrorLog(list: unknown) {
  if (!Array.isArray(list) || list.length === 0) return;
  const seen = new Set(entries.map(e => `${new Date(e.timestamp).getTime()}|${e.message}`));
  const incoming: NotificationEntry[] = [];
  for (const raw of list as any[]) {
    if (!raw || typeof raw.message !== 'string') continue;
    const ts = new Date(raw.timestamp);
    const key = `${ts.getTime()}|${raw.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    incoming.push({ id: String(nextId++), type: 'error', message: raw.message, details: raw.details, category: raw.category || 'system', timestamp: ts, read: true });
  }
  if (!incoming.length) return;
  entries = [...entries, ...incoming].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 200);
  emit();
}

/** Copy text with clipboard API + textarea fallback */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

/** Build a copyable error block from a caught error */
export function formatErrorDetails(err: unknown): string {
  if (!err) return 'Unknown error (no error object)';
  const parts: string[] = [];

  if (err instanceof Error) {
    parts.push(`Name: ${err.name}`);
    parts.push(`Message: ${err.message}`);
    if (err.stack) parts.push(`Stack:\n${err.stack}`);
    try {
      const extra: Record<string, unknown> = {};
      for (const key of Object.getOwnPropertyNames(err)) {
        if (!['name', 'message', 'stack'].includes(key)) {
          extra[key] = (err as any)[key];
        }
      }
      if (Object.keys(extra).length > 0) {
        parts.push(`Extra: ${JSON.stringify(extra, null, 2)}`);
      }
    } catch { /* */ }
  } else if (typeof err === 'string') {
    parts.push(err);
  } else {
    try {
      parts.push(JSON.stringify(err, null, 2));
    } catch {
      parts.push(String(err));
    }
  }

  return parts.join('\n');
}

export function notify(
  type: NotificationType,
  message: string,
  opts?: { toastId?: string | number; details?: string; category?: NotificationCategory },
) {
  pushNotification(type, message, { details: opts?.details, category: opts?.category });
  if (opts?.toastId !== undefined) toast.dismiss(opts.toastId);
  switch (type) {
    case 'success': toast.success(message); break;
    case 'error': toast.error(message); break;
    case 'warning': toast.warning(message); break;
    case 'info': toast.info(message); break;
  }
}
