/**
 * Look settings (v6.0): theme, accent colour, text size, spacing and desk wallpaper (built-in or
 * your own picture, with dim and blur). Kept on this device only (src/lib/look.ts), never in a
 * save file. Opened from View ▸ Look settings, the palette button in the header, or the phone Menu.
 */
import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Palette, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { usePrefs, writePrefs, resetPrefs } from '@/lib/prefs';
import { OPEN_LOOK_EVENT, useLook, writeLook, resetLook, setWallpaperPicture, readWallpaperPicture, wallpaperCss, type Theme, type Accent, type TextSize, type Spacing, type Wallpaper } from '@/lib/look';

const THEMES: { id: Theme; label: string; note: string; bg: string; card: string; fg: string }[] = [
  { id: 'teal', label: 'Dark teal', note: 'The new wXp look', bg: '#0b1112', card: '#1a1f21', fg: '#2bbfa8' },
  { id: 'light', label: 'Light', note: 'Best in bright sun on site', bg: '#e9eff2', card: '#ffffff', fg: '#0e7c74' },
  { id: 'contrast', label: 'High contrast', note: 'Strongest text and borders', bg: '#000000', card: '#0f0f0f', fg: '#2ef5d4' },
  { id: 'classic', label: 'Classic', note: 'The look before v6.0', bg: '#161a21', card: '#1f242c', fg: '#58b4f5' },
];
const ACCENTS: { id: Accent; label: string; color: string }[] = [
  { id: 'teal', label: 'Teal', color: 'hsl(172 64% 48%)' },
  { id: 'blue', label: 'Blue', color: 'hsl(205 92% 64%)' },
  { id: 'green', label: 'Green', color: 'hsl(150 62% 50%)' },
  { id: 'amber', label: 'Amber', color: 'hsl(38 95% 58%)' },
  { id: 'purple', label: 'Purple', color: 'hsl(265 80% 72%)' },
];
const TEXTS: { id: TextSize; label: string }[] = [{ id: 's', label: 'S' }, { id: 'm', label: 'M' }, { id: 'l', label: 'L' }, { id: 'xl', label: 'XL' }];
const SPACINGS: { id: Spacing; label: string }[] = [{ id: 'compact', label: 'Compact' }, { id: 'normal', label: 'Normal' }, { id: 'roomy', label: 'Roomy' }];
const WALLS: { id: Wallpaper; label: string }[] = [{ id: 'glow', label: 'Glow' }, { id: 'aurora', label: 'Aurora' }, { id: 'blueprint', label: 'Blueprint' }, { id: 'plain', label: 'Plain' }, { id: 'custom', label: 'My picture' }];

function Section({ title, children, tour }: { title: string; children: React.ReactNode; tour?: string }) {
  return (
    <section data-tour={tour} className="space-y-2">
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

export default function LookSettings() {
  const [open, setOpen] = useState(false);
  const look = useLook();
  const prefs = usePrefs();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pic, setPic] = useState<string | null>(null);
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener(OPEN_LOOK_EVENT, h);
    return () => window.removeEventListener(OPEN_LOOK_EVENT, h);
  }, []);
  useEffect(() => { if (open) setPic(readWallpaperPicture()); }, [open, look.wallpaper]);
  const seg = (on: boolean) => `h-9 flex-1 rounded-lg text-xs font-semibold transition-colors ${on ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-muted/60 text-muted-foreground hover:text-foreground'}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto" data-tour="look-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Palette className="w-5 h-5 text-primary" /> Preferences</DialogTitle>
          <DialogDescription>How wXp looks and behaves on this device. Changes show straight away and never go in a save file.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <Section title="Theme" tour="look-theme">
            <div className="grid grid-cols-2 gap-2">
              {THEMES.map(t => (
                <button key={t.id} type="button" onClick={() => writeLook({ theme: t.id })} aria-pressed={look.theme === t.id}
                  className={`relative text-left rounded-xl border p-2.5 transition-colors ${look.theme === t.id ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50'}`}>
                  <div className="h-12 rounded-lg mb-2 p-1.5 flex gap-1.5" style={{ background: t.bg }}>
                    <div className="w-1/3 rounded" style={{ background: t.card }} />
                    <div className="flex-1 rounded p-1 flex flex-col gap-1" style={{ background: t.card }}>
                      <div className="h-1.5 w-2/3 rounded-full" style={{ background: t.fg }} />
                      <div className="h-1.5 w-1/2 rounded-full opacity-40" style={{ background: t.fg }} />
                    </div>
                  </div>
                  <div className="text-xs font-semibold">{t.label}</div>
                  <div className="text-[11px] text-muted-foreground">{t.note}</div>
                  {look.theme === t.id && <Check className="absolute top-2 right-2 w-4 h-4 text-primary" />}
                </button>
              ))}
            </div>
          </Section>
          <Section title="Accent colour" tour="look-accent">
            <div className="flex gap-2 flex-wrap">
              {ACCENTS.map(a => (
                <button key={a.id} type="button" onClick={() => writeLook({ accent: a.id })} aria-pressed={look.accent === a.id} title={a.label}
                  className={`h-9 px-3 rounded-lg flex items-center gap-2 text-xs font-medium border ${look.accent === a.id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50'}`}>
                  <span className="w-4 h-4 rounded-full" style={{ background: a.color }} /> {a.label}
                </button>
              ))}
            </div>
          </Section>
          <div className="grid sm:grid-cols-2 gap-5">
            <Section title="Text size" tour="look-text">
              <div className="flex gap-1.5">{TEXTS.map(t => <button key={t.id} type="button" className={seg(look.text === t.id)} onClick={() => writeLook({ text: t.id })} aria-pressed={look.text === t.id}>{t.label}</button>)}</div>
            </Section>
            <Section title="Spacing (table rows)">
              <div className="flex gap-1.5">{SPACINGS.map(t => <button key={t.id} type="button" className={seg(look.spacing === t.id)} onClick={() => writeLook({ spacing: t.id })} aria-pressed={look.spacing === t.id}>{t.label}</button>)}</div>
            </Section>
          </div>
          <Section title="Desk wallpaper (behind the windows)" tour="look-wallpaper">
            <div className="grid grid-cols-5 gap-1.5">
              {WALLS.map(w => (
                <button key={w.id} type="button" aria-pressed={look.wallpaper === w.id}
                  onClick={() => { if (w.id === 'custom' && !pic) fileRef.current?.click(); else writeLook({ wallpaper: w.id }); }}
                  className={`rounded-lg border overflow-hidden text-[11px] font-medium ${look.wallpaper === w.id ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50'}`}>
                  <div className="h-10" style={{ background: w.id === 'custom' && !pic ? undefined : wallpaperCss(w.id, pic) }}>
                    {w.id === 'custom' && !pic && <div className="h-full grid place-items-center text-muted-foreground"><ImagePlus className="w-4 h-4" /></div>}
                  </div>
                  <div className="py-1">{w.label}</div>
                </button>
              ))}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden"
              onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { await setWallpaperPicture(f); setPic(readWallpaperPicture()); toast.success('Wallpaper set'); } catch { toast.error('That picture could not be read'); } }} />
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => fileRef.current?.click()}><ImagePlus className="w-3.5 h-3.5" /> {pic ? 'Choose another picture' : 'Use my own picture'}</Button>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 pt-1">
              <label className="text-xs space-y-2"><span className="flex justify-between"><span>Dim</span><span className="text-muted-foreground font-mono">{look.dim}%</span></span>
                <Slider value={[look.dim]} min={0} max={90} step={5} onValueChange={v => writeLook({ dim: v[0] })} aria-label="Dim the wallpaper" /></label>
              <label className="text-xs space-y-2"><span className="flex justify-between"><span>Blur</span><span className="text-muted-foreground font-mono">{look.blur}px</span></span>
                <Slider value={[look.blur]} min={0} max={24} step={1} onValueChange={v => writeLook({ blur: v[0] })} aria-label="Blur the wallpaper" /></label>
            </div>
          </Section>
          <Section title="Help" tour="prefs-help">
            <div className="flex gap-1.5">
              {[{ ms: 0, label: 'Off' }, { ms: 300, label: 'Quick' }, { ms: 500, label: 'Normal' }, { ms: 1000, label: 'Slow' }].map(o => (
                <button key={o.ms} type="button" className={seg(prefs.hoverHelpMs === o.ms)} aria-pressed={prefs.hoverHelpMs === o.ms} onClick={() => writePrefs({ hoverHelpMs: o.ms })}>{o.label}</button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">Hover help: rest the pointer on a heading or button and a small card says what it is. Computer only.</p>
          </Section>
          <Section title="Windows" tour="prefs-windows">
            <label className="flex items-center justify-between gap-3 text-xs">
              <span>Snap a window when I drop it on a screen edge</span>
              <button type="button" role="switch" aria-checked={prefs.edgeSnap} onClick={() => writePrefs({ edgeSnap: !prefs.edgeSnap })}
                className={`h-6 w-11 rounded-full border transition-colors ${prefs.edgeSnap ? 'bg-primary border-primary' : 'bg-muted border-border'}`}>
                <span className={`block h-4 w-4 rounded-full bg-background transition-transform ${prefs.edgeSnap ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </label>
          </Section>
          <div className="flex justify-between items-center pt-1 border-t border-border/60">
            <Button variant="ghost" size="sm" className="h-8 text-xs gap-1.5" onClick={() => { resetLook(); resetPrefs(); toast.success('Back to the default look and preferences'); }}><RotateCcw className="w-3.5 h-3.5" /> Default look</Button>
            <Button size="sm" className="h-8" onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The desk background: wallpaper with dim and blur (computer layout only). */
export function DeskWallpaper() {
  const look = useLook();
  const [pic, setPic] = useState<string | null>(() => readWallpaperPicture());
  useEffect(() => { setPic(readWallpaperPicture()); }, [look.wallpaper]);
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none" data-wallpaper={look.wallpaper}>
      <div className="absolute inset-0" style={{ background: wallpaperCss(look.wallpaper, pic), filter: look.blur ? `blur(${look.blur}px)` : undefined, transform: look.blur ? 'scale(1.06)' : undefined }} />
      {look.dim > 0 && <div className="absolute inset-0" style={{ background: `rgb(0 0 0 / ${look.dim / 100})` }} />}
    </div>
  );
}
