import { useEffect, useMemo, useState } from 'react';
import TourOverlay from './TourOverlay';
import { createPortal } from 'react-dom';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { PlayCircle, ListChecks, BookOpen, Lightbulb, Search, LifeBuoy, Compass, MousePointerClick, Eye } from 'lucide-react';
import { pageHelpFor, GLOBAL_TIPS, BASICS_TOUR, stepsFor, type PageHelp, type TourStep } from '../pageHelp';

export default function PageHelpDesk({ open, onOpenChange, pageId, phone, onOpenFullGuide }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  pageId: string; isBoqCategory: boolean; phone: boolean; onOpenFullGuide: () => void;
}) {
  const help = pageHelpFor(pageId);
  const [q, setQ] = useState('');
  const [tour, setTour] = useState<{ steps: TourStep[]; start: number } | null>(null);
  useEffect(() => { if (open) setQ(''); }, [open, pageId]);
  // Steps for this layout only (some parts exist only on the computer or only on the phone)
  const pageSteps = useMemo(() => stepsFor(help.tour, phone), [help, phone]);
  const basicSteps = useMemo(() => stepsFor(BASICS_TOUR, phone), [phone]);

  const f = useFiltered(help, q);
  const run = (steps: TourStep[], start?: TourStep) => { onOpenChange(false); setTimeout(() => setTour({ steps, start: start ? Math.max(0, steps.indexOf(start)) : 0 }), 300); };
  const s = q.trim().toLowerCase();
  const match = (st: TourStep) => !s || `${st.title} ${st.body}`.toLowerCase().includes(s);
  const pageParts = pageSteps.filter(st => st.target && match(st));
  const basicParts = basicSteps.filter(st => st.target && match(st));

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col gap-0">
          <SheetHeader className="p-5 pb-4 border-b border-border bg-primary/5 text-left">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-primary font-semibold"><LifeBuoy className="w-3.5 h-3.5" /> Help Desk · this page</div>
            <SheetTitle className="text-lg">{help.title}</SheetTitle>
            <SheetDescription className="text-sm">{help.summary}</SheetDescription>
            <div className="flex flex-col gap-2 pt-2">
              <Button className="w-full gap-2 h-11 text-sm font-semibold" onClick={() => run(pageSteps)} data-testid="tour-start-page">
                <PlayCircle className="w-5 h-5" /> Start tour of this page
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => run(basicSteps)} data-testid="tour-start-basics">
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
                <PartList parts={pageParts} onShow={st => run(pageSteps, st)} />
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
                <PartList parts={basicParts} onShow={st => run(basicSteps, st)} />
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
      {/* Portal to <body> so nothing in the app (zoom, panels, banners) can sit above the tour */}
      {tour && createPortal(<TourOverlay steps={tour.steps} startIndex={tour.start} phone={phone} onClose={() => setTour(null)} />, document.body)}
    </>
  );
}

function PartList({ parts, onShow }: { parts: TourStep[]; onShow: (s: TourStep) => void }) {
  return (
    <div className="grid gap-1.5">
      {parts.map(p => (
        <Button key={p.title} variant="outline" onClick={() => onShow(p)}
          className="h-auto justify-between text-left py-2 px-3 whitespace-normal" title="Show me where this is">
          <span className="flex flex-col items-start min-w-0">
            <span className="text-sm font-medium">{p.title}</span>
            <span className="text-[11px] text-muted-foreground font-normal line-clamp-1">{p.needs ? `Shows once there is ${p.needs}. ` : ''}{p.body}</span>
          </span>
          <Eye className="w-4 h-4 text-primary shrink-0 ml-2" />
        </Button>
      ))}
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
