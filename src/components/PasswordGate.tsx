import { useEffect, useRef, useState } from 'react';
import { checkPassword, markUnlocked } from '@/platform/gate';

/** The first thing every wXp build shows. Nothing of the app (or your data) is loaded until the password is right. */
export default function PasswordGate({ onUnlock }: { onUnlock: () => void }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const fails = useRef(0);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || wait > 0 || !pw) return;
    setBusy(true); setError('');
    const ok = await checkPassword(pw);
    setBusy(false);
    if (ok) { markUnlocked(); onUnlock(); return; }
    fails.current += 1; setPw('');
    setError('Wrong password.');
    if (fails.current >= 3) setWait(Math.min(60, 2 ** (fails.current - 2)));
  };

  return (
    <div className="fixed inset-0 grid place-items-center p-4 bg-background text-foreground">
      <form onSubmit={submit} className="w-full max-w-xs rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="mb-1 text-3xl font-bold tracking-tight">w<span className="text-primary">X</span>p</div>
        <p className="mb-4 text-sm text-muted-foreground">Enter the password to open wXp.</p>
        <input
          type="password" autoFocus autoComplete="off" value={pw} onChange={e => setPw(e.target.value)} aria-label="Password"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
        <div className="mt-2 min-h-5 text-xs text-destructive" role="alert">{wait > 0 ? `Too many tries. Wait ${wait}s.` : error}</div>
        <button type="submit" disabled={busy || wait > 0 || !pw} className="mt-2 h-10 w-full rounded-md bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {busy ? 'Checking…' : 'Open'}
        </button>
      </form>
    </div>
  );
}
