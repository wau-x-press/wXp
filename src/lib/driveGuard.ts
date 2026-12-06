import { toast } from 'sonner';
import { driveStatus } from '@/platform/api';
import { pushNotification } from '../notificationStore';

/**
 * Frontend safety layer for Google Drive actions.
 * - Network drops ("Failed to fetch") are treated as temporary: retried quietly at 1s, 2s, 4s, 8s.
 * - warmUpDrive(): connects in the background as soon as the app opens (and when you come back to it).
 * - ensureDriveReady(): quick pre-check. Blocks only on a definite "not linked / expired" or a timeout.
 * - withDriveRetry(): runs a Drive call with retries on network drops and one retry on auth errors.
 * - a tiny status store powers the header status dot
 */

export type DriveState = 'checking' | 'connecting' | 'connected' | 'disconnected';
export class DriveUnavailableError extends Error {
  constructor(public reason: string) {
    super('the wXp folder is not available right now');
    this.name = 'DriveUnavailableError';
  }
}
/** Drive couldn't be reached after every network retry. */
export class DriveTimeoutError extends DriveUnavailableError {
  constructor(reason: string) {
    super(reason);
    this.name = 'DriveTimeoutError';
  }
}

const listeners = new Set<(s: DriveState, email?: string) => void>();
let current: DriveState = 'checking';
let currentEmail: string | undefined;
let lastError: string | undefined;

function setState(s: DriveState, email?: string) {
  current = s;
  if (email) currentEmail = email;
  listeners.forEach(l => l(current, currentEmail));
}
export function getDriveState() { return { state: current, email: currentEmail, error: lastError }; }
export function subscribeDriveState(fn: (s: DriveState, email?: string) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

const errMsg = (e: unknown) => (e as any)?.message || String(e);

/** True for a dropped / unreachable connection — temporary, worth retrying. */
export function isNetworkError(err: unknown): boolean {
  return /failed to fetch|networkerror|network error|load failed|network request failed/i.test(errMsg(err));
}

export function isDriveTimeout(err: unknown): boolean {
  return err instanceof DriveTimeoutError;
}

/** True if Drive is unusable (missing/expired connection, or timed out after retries). */
export function isDriveAuthError(err: unknown): boolean {
  if (err instanceof DriveUnavailableError) return true;
  return /DRIVE_NOT_LINKED|DRIVE_AUTH_EXPIRED|isn't linked to wXp|no access token|invalid credentials|invalid_grant/i.test(errMsg(err));
}

export const NOT_PUBLISHED_MESSAGE = 'The app needs to be published in this workspace. Click Publish in the editor, then try again.';

/** True only when the app's endpoint really isn't there (404 / missing endpoint / HTML instead of JSON). A dropped connection never counts. */
export function isNotPublishedError(err: unknown): boolean {
  if (isDriveAuthError(err) || isNetworkError(err)) return false;
  const msg = errMsg(err);
  const status = (err as any)?.status ?? (err as any)?.code;
  if (status === 404) return true;
  return /not found|no such endpoint|unknown endpoint|endpoint .*(missing|not)|\b404\b|unexpected token '?<|is not valid json|<!doctype/i.test(msg);
}

/** If the error means "app not published here", shows the publish message, logs it and returns true. */
export const STALE_APP_MESSAGE = 'This page is an old copy of wXp! that is no longer available. Export JSON from here, then open the current app link and import it.';

/** True when the platform refuses the call because this tab is an old/removed copy of the app. */
export function isStaleAppError(err: unknown): boolean {
  return /this app is not available/i.test(errMsg(err));
}

export function handleNotPublished(action: string, err: unknown, category: 'backup' | 'restore'): boolean {
  if (isStaleAppError(err)) {
    pushNotification('error', `${action}: ${STALE_APP_MESSAGE}`, { details: `Reason: ${errMsg(err)}`, category });
    toast.error('Old app link', { description: STALE_APP_MESSAGE, duration: 20000 });
    return true;
  }
  if (!isNotPublishedError(err)) return false;
  pushNotification('error', `${action}: ${NOT_PUBLISHED_MESSAGE}`, { details: `Reason: ${errMsg(err)}`, category });
  toast.error('App not published in this workspace', { description: NOT_PUBLISHED_MESSAGE, duration: 20000 });
  return true;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const NETWORK_WAITS = [1000, 2000, 4000, 8000];

type CheckResult = { connected: boolean; email?: string; error?: string; code?: string; checkFailed?: boolean; notPublished?: boolean; timedOut?: boolean; latestBackup?: { name: string; modifiedTime: string } };

/** Status check with quiet retries on network drops; updates the header dot. */
export async function checkDriveOnce(): Promise<CheckResult> {
  setState(current === 'connected' ? 'checking' : 'connecting');
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await driveStatus({});
      lastError = r.connected ? undefined : r.error;
      setState(r.connected ? 'connected' : 'disconnected', r.email);
      return r;
    } catch (e) {
      lastError = errMsg(e);
      if (isNetworkError(e) && attempt < NETWORK_WAITS.length) {
        setState('connecting');
        await sleep(NETWORK_WAITS[attempt]);
        continue;
      }
      setState('disconnected');
      const timedOut = isNetworkError(e);
      return { connected: false, error: lastError, checkFailed: true, timedOut, notPublished: !timedOut && isNotPublishedError(e) };
    }
  }
}

let warming: Promise<void> | null = null;
/** Connects to Drive in the background right away, retrying with backoff for ~30s until it connects. */
export function warmUpDrive(): Promise<void> {
  if (warming) return warming;
  warming = (async () => {
    const start = Date.now();
    while (true) {
      const r = await checkDriveOnce();
      if (r.connected || !r.checkFailed || r.notPublished) return; // connected, or a definite answer
      if (Date.now() - start > 30000) return;
      setState('connecting');
      await sleep(3000);
    }
  })().finally(() => { warming = null; });
  return warming;
}

/** Quick pre-check before a Drive action. */
export async function ensureDriveReady(): Promise<void> {
  if (warming) await warming;
  if (current === 'connected') return;
  const r = await checkDriveOnce();
  if (r.connected) return;
  if (r.timedOut) throw new DriveTimeoutError(r.error || 'Failed to fetch');
  if (r.notPublished) throw new Error(`Endpoint not found: ${r.error}`);
  if (r.checkFailed) return;
  if (r.code === 'DRIVE_NOT_LINKED' || r.code === 'DRIVE_AUTH_EXPIRED') throw new DriveUnavailableError(r.error || r.code);
}

/** Runs a Drive endpoint call; retries network drops (1s/2s/4s/8s) and auth-type errors once. */
export async function withDriveRetry<T>(fn: () => Promise<T>): Promise<T> {
  let netAttempt = 0;
  let authAttempt = 0;
  while (true) {
    try {
      const out = await fn();
      if (current !== 'connected') setState('connected');
      return out;
    } catch (e) {
      if (isNetworkError(e)) {
        if (netAttempt >= NETWORK_WAITS.length) {
          lastError = errMsg(e);
          setState('disconnected');
          throw new DriveTimeoutError(errMsg(e));
        }
        setState('connecting');
        await sleep(NETWORK_WAITS[netAttempt++]);
        continue;
      }
      if (!isDriveAuthError(e)) throw e;
      if (authAttempt >= 1) {
        lastError = errMsg(e);
        setState('disconnected');
        throw new DriveUnavailableError(errMsg(e));
      }
      authAttempt++;
      await sleep(1500);
    }
  }
}

type Fallback = { label: string; onClick: () => void };

/** Friendly message + Retry / fallback buttons when Drive stays unavailable. Logs details to the Activity Log. */
export function reportDriveUnavailable(
  action: string,
  err: unknown,
  category: 'backup' | 'restore',
  fallback?: Fallback,
  retry?: () => void,
) {
  if (handleNotPublished(action, err, category)) return;
  const reason = err instanceof DriveUnavailableError ? err.reason : errMsg(err);
  const timedOut = isDriveTimeout(err) || isNetworkError(err);
  const retryAction = retry ? { label: 'Retry', onClick: () => retry() } : undefined;
  const primary = retryAction || fallback;
  const secondary = retryAction && fallback ? fallback : undefined;

  if (timedOut) {
    pushNotification('warning', `${action}: Drive connection timed out. Your data is safe.${fallback ? ` Use "${fallback.label}" or try again.` : ' Try again in a moment.'}`, {
      details: `Reason: ${reason} (retried 4 times)`,
      category,
    });
    toast.warning('Drive connection timed out', {
      description: `${action} couldn't reach the wXp folder after several tries. Check your connection and retry.`,
      duration: 20000,
      ...(primary ? { action: primary } : {}),
      ...(secondary ? { cancel: secondary } : {}),
    });
    return;
  }
  pushNotification('warning', `${action}: the wXp folder isn't available right now. Your data is safe.${fallback ? ` Use "${fallback.label}".` : ''}`, {
    details: `Reason: ${reason}`,
    category,
  });
  toast.warning(`the wXp folder isn't available right now`, {
    description: `${action} didn't run. Reason: ${reason.slice(0, 160)}`,
    duration: 15000,
    ...(primary ? { action: primary } : {}),
    ...(secondary ? { cancel: secondary } : {}),
  });
}
