/**
 * Service-worker registration + "update available" signal.
 * A new build installs in the background and WAITS; the banner offers "Update now" which tells it to
 * take over and reloads. Nothing changes under the user mid-estimate.
 */
import { useEffect, useState } from 'react';
import { getDesktop, type DesktopUpdateStatus } from './electron';

type Listener = (waiting: ServiceWorker | null) => void;
let waiting: ServiceWorker | null = null;
const listeners = new Set<Listener>();
const publish = (w: ServiceWorker | null) => { waiting = w; listeners.forEach(l => l(w)); };

/** The Windows app ships its own copy of the app, so a newer service worker means the app itself was just updated: take over at once. */
const autoTakeOver = () => !!getDesktop();

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const url = new URL('sw.js', document.baseURI).href;
  const start = () => {
    navigator.serviceWorker.register(url).then(reg => {
      // A new worker may already be waiting, or still installing, by the time we get here
      // (the browser checks for updates on every page load, before our listeners exist).
      const watch = (w: ServiceWorker | null) => {
        if (!w) return;
        const check = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { if (autoTakeOver()) w.postMessage('SKIP_WAITING'); else publish(w); } };
        check(); w.addEventListener('statechange', check);
      };
      watch(reg.waiting); watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // look for a new build now and whenever the app comes back to the foreground
      const poll = () => { reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
      window.addEventListener('online', poll);
      setInterval(poll, 30 * 60 * 1000);
    }).catch(e => console.warn('Service worker registration failed', e));
    // First visit: the new worker simply takes over this page (no reload, so a half-typed password is not lost).
    // Later: a controller change means an update was applied, so reload into it.
    let reloading = false, hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) { hadController = true; return; }
      if (reloading) return; reloading = true; location.reload();
    });
  };
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
}

/** File ▸ Check for updates. Resolves with what happened so the caller can tell the user. */
export async function checkForUpdate(): Promise<'update-ready' | 'up-to-date' | 'unsupported'> {
  const desk = getDesktop();
  if (desk) { // Windows app: GitHub Releases
    const s = await desk.updater.check().catch(() => null);
    if (s && ['downloading', 'ready', 'manual'].includes(s.state)) return 'update-ready';
    if (s?.state === 'uptodate') return 'up-to-date';
    return 'unsupported';
  }
  if (!('serviceWorker' in navigator)) return 'unsupported';
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return 'unsupported';
  if (waiting) return 'update-ready';
  await reg.update().catch(() => {});
  const deadline = Date.now() + 20000; // let a freshly found build finish downloading
  while (Date.now() < deadline) {
    if (waiting || reg.waiting) { if (!waiting && reg.waiting) publish(reg.waiting); return 'update-ready'; }
    if (!reg.installing) break;
    await new Promise(r => setTimeout(r, 300));
  }
  if (reg.waiting) { publish(reg.waiting); return 'update-ready'; }
  return 'up-to-date';
}

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

export function applyUpdate() { waiting?.postMessage('SKIP_WAITING'); }

export function useUpdateAvailable() {
  const [w, setW] = useState<ServiceWorker | null>(waiting);
  useEffect(() => { listeners.add(setW); return () => { listeners.delete(setW); }; }, []);
  return !!w;
}

/** Windows app only: the GitHub-Releases update state (downloading / ready / new portable version). */
export function useDesktopUpdate(): DesktopUpdateStatus | null {
  const [s, setS] = useState<DesktopUpdateStatus | null>(null);
  useEffect(() => {
    const d = getDesktop();
    if (!d) return;
    d.updater.status().then(setS).catch(() => {});
    return d.updater.onStatus(setS);
  }, []);
  return s;
}
