import { openEstimateFor } from '../lib/autoEstimate';
import { useEffect, useMemo, useState } from 'react';
import { Lightbulb, Copy, Check, X, SkipForward, Zap, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AppState } from '../types';
import { scanNotesForIdeas, getIdeaStates, setIdeaState, effectiveStatus, formatForZite, type DetectedIdea } from '../ideasScanner';
import { computeInsights } from '../efficiencyInsights';
import { saveDescription } from '../descriptionLibrary';

export default function IdeasButton({ state }: { state: AppState }) {
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    window.addEventListener('wxp:ideas-changed', bump);
    window.addEventListener('storage', bump);
    const iv = setInterval(bump, 15000); // pick up new notes automatically
    return () => { window.removeEventListener('wxp:ideas-changed', bump); window.removeEventListener('storage', bump); clearInterval(iv); };
  }, []);

  const ideas = useMemo(() => {
    const states = getIdeaStates();
    return scanNotesForIdeas().filter(i => effectiveStatus(i, states) === 'new');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, open]);
  const insights = useMemo(() => (open ? computeInsights(state) : []), [open, state, tick]);

  return (
    <>
      <Button variant="ghost" size="sm" className="relative h-8 px-2 gap-1" onClick={() => setOpen(true)} title="Ideas & efficiency insights">
        <Lightbulb className="w-4 h-4" />
        {ideas.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] leading-4 text-center">{ideas.length}</span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader><SheetTitle className="flex items-center gap-2"><Sparkles className="w-4 h-4" /> Smart Assistant</SheetTitle></SheetHeader>
          <Tabs defaultValue="ideas" className="mt-4">
            <TabsList className="w-full">
              <TabsTrigger value="ideas" className="flex-1">💡 Ideas ({ideas.length})</TabsTrigger>
              <TabsTrigger value="insights" className="flex-1"><Zap className="w-3.5 h-3.5 mr-1" /> Efficiency</TabsTrigger>
            </TabsList>
            <TabsContent value="ideas" className="space-y-3 mt-3">
              {ideas.length === 0 && <p className="text-sm text-muted-foreground py-8 text-center">No new ideas found in your notes. Write things like "add…", "fix…" or "idea:" in the Notepad and they'll show up here.</p>}
              {ideas.map(i => <IdeaCard key={i.id} idea={i} />)}
            </TabsContent>
            <TabsContent value="insights" className="space-y-3 mt-3">
              {insights.length === 0 && <p className="text-sm text-muted-foreground py-8 text-center">All clear — nothing to improve right now.</p>}
              {insights.map(ins => (
                <div key={ins.id} className="rounded-lg border border-border p-3 space-y-1.5">
                  <p className="text-sm font-semibold">{ins.title}</p>
                  <p className="text-xs text-muted-foreground break-words">{ins.detail}</p>
                  <p className="text-xs">→ {ins.suggestion}</p>
                  {ins.fix?.description && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { saveDescription(ins.fix!.description!); toast.success('Saved to Description Library'); setTick(t => t + 1); }}>
                      {ins.fix.label}
                    </Button>
                  )}
                  {ins.fix?.entryId && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setOpen(false); window.dispatchEvent(new Event('wxp:show-prices')); window.dispatchEvent(new Event('wxp:go-price-entry')); const id = ins.fix!.entryId; setTimeout(() => openEstimateFor(id), 250); }}>
                      {ins.fix.label}
                    </Button>
                  )}
                  {ins.fix?.buildId && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('wxp:open-build-pricing', { detail: { buildId: ins.fix!.buildId } })); }}>
                      {ins.fix.label}
                    </Button>
                  )}
                </div>
              ))}
            </TabsContent>
          </Tabs>
        </SheetContent>
      </Sheet>
    </>
  );
}

function IdeaCard({ idea }: { idea: DetectedIdea }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const mark = (status: 'develop' | 'skipped' | 'never') => setIdeaState(idea.id, { status, hash: idea.hash, answers });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatForZite(idea, answers));
      setCopied(true); toast.success('Copied — paste it into your Claude chat');
      setTimeout(() => setCopied(false), 1500);
    } catch { toast.error('Could not copy to clipboard'); }
  };

  return (
    <div className="rounded-lg border border-border p-3 space-y-2">
      <div className="flex items-center gap-2"><Badge variant="secondary" className="text-[10px]">{idea.area}</Badge></div>
      <p className="text-sm italic">"{idea.text}"</p>
      <p className="text-xs text-muted-foreground">{idea.proposal}</p>
      {idea.questions.map(q => (
        <div key={q.id}>
          <p className="text-xs font-medium mb-1">{q.q}</p>
          <div className="flex flex-wrap gap-1">
            {q.options.map(o => (
              <Button key={o} size="sm" variant={answers[q.id] === o ? 'default' : 'outline'} onClick={() => setAnswers(a => ({ ...a, [q.id]: o }))}
                className="h-6 px-2 text-[11px] rounded-full">{o}</Button>
            ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5 pt-1">
        <Button size="sm" className="h-7 text-xs gap-1" onClick={async () => { await copy(); mark('develop'); }}><Check className="w-3 h-3" /> Yes, develop</Button>
        <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={copy}>{copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy for Zite</Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => mark('skipped')}><SkipForward className="w-3 h-3" /> Skip</Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground" onClick={() => mark('never')}><X className="w-3 h-3" /> Never</Button>
      </div>
    </div>
  );
}
