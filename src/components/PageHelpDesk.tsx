import { useEffect, useMemo, useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { PlayCircle, ListChecks, BookOpen, Lightbulb, Search, X, ChevronLeft, ChevronRight, LifeBuoy, Compass, MousePointerClick, Eye } from 'lucide-react';
import { pageHelpFor, GLOBAL_TIPS, BASICS_TOUR, type PageHelp, type TourStep } from '../pageHelp';

export default function PageHelpDesk({ open, onOpenChange, pageId, onOpenFullGuide }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  pageId: string; isBoqCategory: boolean; onOpenFullGuide: () => void;
}) {
  const help = pageHelpFor(pageId);
  const [q, setQ] = useState('');
  const [tour, setTour] = useState<{ steps: TourStep[]; start?: TourStep } | null>(null);
  const [avail, setAvail] = useState<Set<TourStep>>(new Set());
  useEffect(() => {
    if (!open) return;
    setQ('');
    // Which parts are on screen right now (measured before the panel covers the page)
    const found = [...help.tour, ...BASICS_TOUR].filter(s => s.target && findTarget(s.target));
    setAvail(new Set(found));
    if (import.meta.env.DEV) {
      const missing = help.tour.filter(s => s.target && !found.includes(s));
      if (missing.length) console.warn(`[Help Desk] "${pageId}" tour targets not found — update pageHelp.ts:`, missing.map(s => `${s.title} → ${s.target}`));
    }
  }, [open, pageId]); // eslint-disable-line react-hooks/exhaustive-deps

  const f = useFiltered(help, q);
  const run = (steps: TourStep[], start?: TourStep) => { onOpenChange(false); setTimeout(() => setTour({ steps, start }), 250); };
  const s = q.trim().toLowerCase();
  const match = (st: TourStep) => !s || `${st.title} ${st.body}`.toLowerCase().includes(s);
  const pageParts = help.tour.filter(st => st.target && match(st));
  const basicParts = BASICS_TOUR.filter(match);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col gap-0">
          <SheetHeader className="p-5 pb-4 border-b border-border bg-primary/5 text-left">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-primary font-semibold"><LifeBuoy className="w-3.5 h-3.5" /> Help Desk · this page</div>
            <SheetTitle className="text-lg">{help.title}</SheetTitle>
            <SheetDescription className="text-sm">{help.summary}</SheetDescription>
            <div className="flex flex-col gap-2 pt-2">
              <Button className="w-full gap-2 h-11 text-sm font-semibold" onClick={() => run(help.tour)}>
                <PlayCircle className="w-5 h-5" /> Start tour of this page
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => run(BASICS_TOUR)}>
                  <Compass className="w-4 h-4" /> App basics tour
                </Button>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { onOpenChange(false); onOpenFullGuide(); }}>
                  <BookOpen className="w-4 h-4" /> Full guide
                </Button>
              </div>
            </div>
          </SheetHeader>
          <div className="px-5 py-3 border-b border-border">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search this page's help…" className="pl-8 h-9" aria-label="Search help" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
            {pageParts.length > 0 && (
              <section>
                <SectionTitle icon={MousePointerClick} label="Quick show · this page" />
                <p className="text-[11px] text-muted-foreground -mt-1 mb-2">Tap any part to see where it is and what it does.</p>
                <PartList parts={pageParts} avail={avail} onShow={st => run(help.tour, st)} />
              </section>
            )}
            {f.tasks.length > 0 && (
              <section>
                <SectionTitle icon={ListChecks} label="How to" />
                <Accordion type="single" collapsible defaultValue={q ? 'task-0' : undefined} key={q}>
                  {f.tasks.map((t, i) => (
                    <AccordionItem key={t.title} value={`task-${i}`}>
                      <AccordionTrigger className="text-sm py-3">{t.title}</AccordionTrigger>
                      <AccordionContent>
                        <ol className="space-y-2">
                          {t.steps.map((s, n) => (
                            <li key={n} className="flex gap-2.5 text-sm">
                              <span className="w-5 h-5 shrink-0 rounded-full bg-primary/15 text-primary text-[11px] font-bold flex items-center justify-center">{n + 1}</span>
                              <span className="text-foreground/90">{s}</span>
                            </li>
                          ))}
                        </ol>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </section>
            )}
            {f.terms.length > 0 && (
              <section>
                <SectionTitle icon={BookOpen} label="What things mean" />
                <dl className="space-y-2.5">
                  {f.terms.map(t => (
                    <div key={t.name} className="flex gap-3 text-sm">
                      <dt className="shrink-0"><Badge variant="secondary" className="font-mono">{t.name}</Badge></dt>
                      <dd className="text-muted-foreground">{t.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {f.tips.length > 0 && (
              <section>
                <SectionTitle icon={Lightbulb} label="Shortcuts & tips" />
                <ul className="space-y-2">
                  {f.tips.map(t => <li key={t} className="text-sm text-muted-foreground flex gap-2"><span className="text-primary">•</span>{t}</li>)}
                </ul>
              </section>
            )}
            {basicParts.length > 0 && (
              <section className="rounded-lg border border-border bg-muted/30 p-3">
                <SectionTitle icon={Compass} label="App basics · every page" />
                <p className="text-[11px] text-muted-foreground -mt-1 mb-2">Search, notes, prices and the main sections — the same everywhere.</p>
                <PartList parts={basicParts} avail={avail} onShow={st => run(BASICS_TOUR, st)} />
              </section>
            )}
            {f.tasks.length + f.terms.length + f.tips.length + pageParts.length + basicParts.length === 0 && (
              <div className="text-center py-10 text-sm text-muted-foreground">
                Nothing on this page matches "{q}".
                <Button variant="link" size="sm" onClick={() => { onOpenChange(false); onOpenFullGuide(); }}>Search the full guide</Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
      {tour && <Tour steps={tour.steps} start={tour.start} onClose={() => setTour(null)} />}
    </>
  );
}

function PartList({ parts, avail, onShow }: { parts: TourStep[]; avail: Set<TourStep>; onShow: (s: TourStep) => void }) {
  return (
    <div className="grid gap-1.5">
      {parts.map(p => {
        const on = avail.has(p);
        return (
          <Button key={p.title} variant="outline" disabled={!on} onClick={() => onShow(p)}
            className="h-auto justify-between text-left py-2 px-3 whitespace-normal" title={on ? 'Show me' : 'Not on screen right now'}>
            <span className="flex flex-col items-start min-w-0">
              <span className="text-sm font-medium">{p.title}</span>
              <span className="text-[11px] text-muted-foreground font-normal line-clamp-1">{on ? p.body : 'Not on screen right now'}</span>
            </span>
            <Eye className="w-4 h-4 text-primary shrink-0 ml-2" />
          </Button>
        );
      })}
    </div>
  );
}

function SectionTitle({ icon: Icon, label }: { icon: typeof BookOpen; label: string }) {
  return <h3 className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground mb-2"><Icon className="w-3.5 h-3.5 text-primary" />{label}</h3>;
}

function useFiltered(help: PageHelp, q: string) {
  return useMemo(() => {
    const s = q.trim().toLowerCase();
    const has = (...t: string[]) => !s || t.join(' ').toLowerCase().includes(s);
    return {
      tasks: help.tasks.filter(t => has(t.title, ...t.steps)),
      terms: help.terms.filter(t => has(t.name, t.meaning)),
      tips: [...help.tips, ...GLOBAL_TIPS].filter(t => has(t)),
    };
  }, [help, q]);
}

/* ---- Spotlight tour ---- */
// Targets: a CSS selector list, or "text:Label" to find a visible button/heading/label by its text.
function findTarget(t?: string): HTMLElement | null {
  if (!t) return null;
  const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;
  for (const alt of t.split(', ')) {
    if (alt.startsWith('text:')) {
      const want = alt.slice(5).trim().toLowerCase();
      const els = Array.from(document.querySelectorAll('button, h2, h3, h4, label, [role="tab"], th, a')).filter(visible);
      const txt = (el: Element) => (el.textContent || '').trim().toLowerCase();
      const hit = els.find(el => txt(el) === want) || els.find(el => txt(el).startsWith(want));
      if (hit) return hit as HTMLElement;
    } else {
      for (const el of Array.from(document.querySelectorAll(alt))) if (visible(el)) return el as HTMLElement;
    }
  }
  return null;
}

function Tour({ steps: allSteps, start, onClose }: { steps: TourStep[]; start?: TourStep; onClose: () => void }) {
  // Skip steps whose target isn't on screen (e.g. desktop-only parts on a phone)
  const [steps] = useState(() => {
    const f = allSteps.filter(s => !s.target || findTarget(s.target));
    return f.length ? f : allSteps;
  });
  const [i, setI] = useState(() => Math.max(0, start ? steps.indexOf(start) : 0));
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];

  useEffect(() => {
    const measure = () => {
      const el = findTarget(step.target);
      if (el) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); setRect(el.getBoundingClientRect()); }
      else setRect(null);
    };
    measure();
    const t = setTimeout(measure, 300);
    const track = () => { const el = findTarget(step.target); setRect(el ? el.getBoundingClientRect() : null); };
    window.addEventListener('resize', track);
    window.addEventListener('scroll', track, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', track); window.removeEventListener('scroll', track, true); };
  }, [step]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); i < steps.length - 1 ? setI(i + 1) : onClose(); }
      if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [i, steps.length, onClose]);

  const pad = 6;
  const last = i === steps.length - 1;
  // Place card below the target if room, else above; centered when no target
  const cardTop = rect ? (rect.bottom + 240 < window.innerHeight ? rect.bottom + 12 : Math.max(12, rect.top - 252)) : undefined;
  const cardLeft = rect ? Math.max(12, Math.min(rect.left, window.innerWidth - 352)) : undefined;

  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Page tour">
      {rect ? (
        <div className="absolute rounded-lg ring-2 ring-primary pointer-events-none transition-all duration-300"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px hsl(var(--background) / 0.75)' }} />
      ) : <div className="absolute inset-0 bg-background/75" />}
      <div className={`absolute w-[340px] max-w-[calc(100vw-24px)] rounded-xl border border-border bg-card shadow-lg p-4 ${rect ? '' : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2'}`}
        style={rect ? { top: cardTop, left: cardLeft } : undefined}>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] uppercase tracking-wider text-primary font-semibold">Step {i + 1} of {steps.length}</span>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose} aria-label="Close tour" autoFocus><X className="w-3.5 h-3.5" /></Button>
        </div>
        <h4 className="font-semibold text-sm mb-1">{step.title}</h4>
        <p className="text-sm text-muted-foreground">{step.body}</p>
        <div className="flex items-center justify-between mt-4">
          <div className="flex gap-1">{steps.map((_, n) => <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-4 bg-primary' : 'w-1.5 bg-muted'}`} />)}</div>
          <div className="flex gap-1.5">
            {i > 0 && <Button size="sm" variant="outline" onClick={() => setI(i - 1)}><ChevronLeft className="w-4 h-4" /></Button>}
            <Button size="sm" onClick={() => last ? onClose() : setI(i + 1)}>{last ? 'Done' : <>Next <ChevronRight className="w-4 h-4 ml-0.5" /></>}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
