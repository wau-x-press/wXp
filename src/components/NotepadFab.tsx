import { useState, useEffect, useRef, useCallback } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Trash2, Plus, StickyNote, Pencil, Mic, MicOff, ChevronDown, Square, Circle, MapPin, Minus } from 'lucide-react';
import { toast } from 'sonner';
import { getNotes, saveNotes, NOTES_CHANGED_EVENT, type NoteItem } from '../store';
import { useVoiceNote, fmtDuration, type VoiceNoteResult } from '../lib/useVoiceNote';
import { correctTranscript } from '../lib/transcriptCleanup';
import { isMac } from '../shortcuts';
import { duplicateNoteIds } from '../platform/rollover';

export const TOGGLE_VOICE_NOTE_EVENT = 'wxp:toggle-voice-note';

/** Hook to get the live open-note count for badge display */
export function useNoteCount() {
  const [count, setCount] = useState(() => getNotes().filter(n => !n.completed).length);
  useEffect(() => {
    const update = () => setCount(getNotes().filter(n => !n.completed).length);
    window.addEventListener(NOTES_CHANGED_EVENT, update);
    const interval = setInterval(update, 10000);
    return () => { window.removeEventListener(NOTES_CHANGED_EVENT, update); clearInterval(interval); };
  }, []);
  return count;
}

/* ---- Speech Recognition support ---- */
function getSpeechRecognition(): (new () => any) | null {
  const w = window as any;
  if (w.wxpDesktop) return null; // Windows app: use Win+H (Windows dictation) in the note box
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function useSpeechToText(onResult: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);
  const stoppedByUserRef = useRef(false);
  const supported = typeof window !== 'undefined' && !!getSpeechRecognition();

  const stop = useCallback(() => {
    stoppedByUserRef.current = true;
    if (recRef.current) { try { recRef.current.stop(); } catch { /* */ } }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const SR = getSpeechRecognition();
    if (!SR) return;
    try { recRef.current?.abort(); } catch { /* */ }
    stoppedByUserRef.current = false;
    const rec = new SR();
    rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
    recRef.current = rec;
    let finalTranscript = '';
    rec.onresult = (e: any) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalTranscript += t;
        else interim += t;
      }
      onResult(finalTranscript + interim);
    };
    rec.onend = () => {
      if (stoppedByUserRef.current) { setListening(false); if (finalTranscript) onResult(finalTranscript); return; }
      setTimeout(() => { if (stoppedByUserRef.current) return; try { rec.start(); } catch { setListening(false); } }, 300);
    };
    rec.onerror = (e: any) => {
      const err = e?.error || '';
      if (['not-allowed', 'service-not-allowed', 'language-not-supported'].includes(err)) { stoppedByUserRef.current = true; setListening(false); }
    };
    rec.start(); setListening(true);
  }, [onResult]);

  const toggle = useCallback(() => { if (listening) stop(); else start(); }, [listening, stop, start]);
  useEffect(() => () => { stoppedByUserRef.current = true; try { recRef.current?.abort(); } catch { /* */ } }, []);
  return { listening, toggle, supported };
}

function sortNotes(notes: NoteItem[]): NoteItem[] {
  return [...notes].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export default function NotepadFab({ open, onClose, context, onMinimise }: { open: boolean; onClose: () => void; context?: string; onMinimise?: () => void }) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const contextRef = useRef(context);
  contextRef.current = context;

  const onVoiceDone = useCallback(async ({ transcript, durationSec }: VoiceNoteResult) => {
    if (!transcript) { toast('Nothing was heard — try again'); return; }
    const id = `note_${Date.now()}`;
    const { text, by } = await correctTranscript(transcript);
    const note: NoteItem = {
      id, text, rawText: transcript, cleanedBy: by, completed: false,
      createdAt: new Date().toISOString(), durationSec, context: contextRef.current,
    };
    const next = sortNotes([note, ...getNotes()]);
    setNotes(next); saveNotes(next);
    toast.success(by === 'ai' ? 'Voice note saved · AI cleaned' : 'Voice note saved · Tidied', { description: text.slice(0, 90) });
  }, []);
  const rec = useVoiceNote(onVoiceDone);

  // Global toggle (Ctrl/⌘+Shift+Space) from anywhere in the app
  useEffect(() => {
    const h = () => rec.toggle();
    window.addEventListener(TOGGLE_VOICE_NOTE_EVENT, h);
    return () => window.removeEventListener(TOGGLE_VOICE_NOTE_EVENT, h);
  }, [rec.toggle]);
  useEffect(() => {
    const h = () => setNotes(sortNotes(getNotes()));
    window.addEventListener(NOTES_CHANGED_EVENT, h);
    return () => window.removeEventListener(NOTES_CHANGED_EVENT, h);
  }, []);
  const [newText, setNewText] = useState('');
  const [shown, setShown] = useState(50);
  const [confirmMerge, setConfirmMerge] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const baseTextRef = useRef('');
  const onVoiceResult = useCallback((transcript: string) => {
    const base = baseTextRef.current;
    const spacer = base && !base.endsWith(' ') ? ' ' : '';
    setNewText(base + spacer + transcript);
  }, []);
  const voice = useSpeechToText(onVoiceResult);

  const handleVoiceToggle = () => {
    if (!voice.listening) baseTextRef.current = newText;
    voice.toggle();
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewText(e.target.value);
    if (!voice.listening) baseTextRef.current = e.target.value;
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
  };

  // Load notes on mount + when opened
  useEffect(() => { setNotes(sortNotes(getNotes())); }, []);
  useEffect(() => { if (open) { setNotes(sortNotes(getNotes())); setTimeout(() => inputRef.current?.focus(), 100); } }, [open]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[data-tour="dock-notes"]')) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, onClose]);

  const persist = (updated: NoteItem[]) => { setNotes(updated); saveNotes(updated); };

  const handleAdd = () => {
    const text = newText.trim();
    if (!text) return;
    const note: NoteItem = { id: `note_${Date.now()}`, text, completed: false, createdAt: new Date().toISOString() };
    persist(sortNotes([note, ...notes]));
    setNewText('');
    inputRef.current?.focus();
  };

  const handleToggle = (id: string, completed: boolean) => {
    persist(sortNotes(notes.map(n => n.id === id ? { ...n, completed } : n)));
  };
  const handleDelete = (id: string) => { persist(notes.filter(n => n.id !== id)); };
  const handleUpdate = (id: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    persist(notes.map(n => n.id === id ? { ...n, text: trimmed } : n));
  };
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAdd(); }
  };

  const dupIds = duplicateNoteIds(notes);
  const incomplete = notes.filter(n => !n.completed).length;
  const completed = notes.filter(n => n.completed).length;

  return (
    <>
      {/* Floating recording pill — visible while recording with the panel closed */}
      {rec.recording && !open && (
        <button onClick={rec.toggle}
          className="fixed bottom-20 right-4 z-[9998] flex items-center gap-2 pl-3 pr-4 h-11 rounded-full bg-destructive text-destructive-foreground shadow-xl max-w-[80vw] animate-in fade-in slide-in-from-bottom-2">
          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full rounded-full bg-destructive-foreground opacity-75 animate-ping" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-destructive-foreground" /></span>
          <span className="text-xs font-semibold tabular-nums">{fmtDuration(rec.elapsed)}</span>
          <span className="text-xs truncate opacity-90">{rec.transcript || 'Recording… tap to stop'}</span>
          <Square className="w-3.5 h-3.5 shrink-0 fill-current" />
        </button>
      )}
      {/* Floating panel */}
      {open && (
        <div
          ref={panelRef}
          className="fixed top-12 right-2 z-[9998] w-[320px] max-h-[min(480px,70vh)] bg-card border border-border rounded-xl shadow-xl flex flex-col overflow-hidden animate-in slide-in-from-top-2 fade-in duration-200"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-border/50 bg-muted/30 shrink-0">
            <div className="flex items-center gap-2">
              <StickyNote className="w-3.5 h-3.5 text-primary" />
              <span className="text-xs font-semibold text-foreground">Notepad</span>
              {notes.length > 0 && (
                <span className="text-[10px] text-muted-foreground">
                  {incomplete} open{completed > 0 ? ` · ${completed} done` : ''}
                </span>
              )}
            </div>
            <div className="flex items-center gap-0.5">
              {onMinimise && (
                <button aria-label="Minimise Notepad" title="Minimise to the dock bar" data-tour="notes-min" onClick={onMinimise} className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded hover:bg-muted">
                  <Minus className="w-4 h-4" />
                </button>
              )}
              <button aria-label="Close Notepad" onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded hover:bg-muted">
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Voice note record bar */}
          {rec.supported && (
            <div className="px-3 pt-2.5 pb-2 border-b border-border/30 shrink-0">
              <button onClick={rec.toggle}
                className={`w-full flex items-center gap-2.5 h-10 px-3 rounded-lg text-xs font-semibold transition-colors ${rec.recording ? 'bg-destructive text-destructive-foreground' : 'bg-primary/10 text-primary hover:bg-primary/15'}`}>
                {rec.recording
                  ? <><Square className="w-3.5 h-3.5 fill-current" /> Stop &amp; save <span className="ml-auto tabular-nums font-mono">{fmtDuration(rec.elapsed)}</span></>
                  : <><Circle className="w-3.5 h-3.5 fill-current" /> Record voice note <span className="ml-auto text-[10px] font-normal opacity-70">{isMac ? '⌘⇧Space' : 'Ctrl+Shift+Space'}</span></>}
              </button>
              {rec.recording && (
                <p className="text-[11px] text-muted-foreground mt-1.5 line-clamp-3 italic">{rec.transcript || 'Listening… describe the fix you see.'}</p>
              )}
              {!rec.recording && context && (
                <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1 truncate"><MapPin className="w-3 h-3 shrink-0" /> Saves as text, auto-corrected · {context}</p>
              )}
            </div>
          )}

          {/* Add input */}
          <div className="px-3 py-2 border-b border-border/30 shrink-0">
            <div className="flex items-start gap-1.5">
              <textarea
                ref={inputRef}
                value={newText}
                onChange={handleTextChange}
                onKeyDown={handleKeyDown}
                placeholder={voice.listening ? 'Listening…' : 'Quick note…'}
                rows={1}
                className={`text-xs min-h-[32px] max-h-[100px] flex-1 resize-none rounded-md border bg-background px-2.5 py-1.5 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${voice.listening ? 'border-destructive/50 bg-destructive/5' : 'border-input'}`}
              />
              {voice.supported && (
                <button
                  onClick={handleVoiceToggle}
                  className={`h-7 w-7 flex items-center justify-center rounded-md shrink-0 transition-colors ${voice.listening ? 'bg-destructive text-destructive-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                  aria-label={voice.listening ? 'Stop listening' : 'Voice input'}
                >
                  {voice.listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                onClick={handleAdd}
                disabled={!newText.trim()}
                className="h-7 w-7 flex items-center justify-center rounded-md shrink-0 text-primary hover:bg-primary/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                aria-label="Add note"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Notes list */}
          <div className="flex-1 overflow-y-auto min-h-0">
            {notes.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <StickyNote className="w-6 h-6 mb-1.5 opacity-30" />
                <p className="text-[11px]">No notes yet</p>
              </div>
            ) : (
              <div className="py-0.5">
                {notes.slice(0, shown).map(note => (
                  <NoteRow key={note.id} note={note}
                    onToggle={() => handleToggle(note.id, !note.completed)}
                    onDelete={() => handleDelete(note.id)}
                    onUpdate={(text) => handleUpdate(note.id, text)}
                  />
                ))}
                {notes.length > shown && (
                  <button onClick={() => setShown(n => n + 100)} className="w-full text-[11px] text-primary py-2 hover:bg-muted/30">
                    Show more ({notes.length - shown} hidden)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Merge exact duplicates (asks first) */}
          {dupIds.length > 0 && (
            <div className="px-3 py-1.5 border-t border-border/30 shrink-0 text-[11px]" data-tour="notes-merge">
              {!confirmMerge ? (
                <button onClick={() => setConfirmMerge(true)} className="text-primary hover:underline">
                  {dupIds.length} repeated {dupIds.length === 1 ? 'note' : 'notes'} found · Merge duplicates
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground flex-1">Keep the oldest of each repeat and remove {dupIds.length}?</span>
                  <button onClick={() => { const drop = new Set(dupIds); persist(notes.filter(n => !drop.has(n.id))); setConfirmMerge(false); toast.success(`${drop.size} repeated notes merged`); }} className="px-2 py-0.5 rounded bg-primary text-primary-foreground">Merge</button>
                  <button onClick={() => setConfirmMerge(false)} className="px-2 py-0.5 rounded hover:bg-muted">Cancel</button>
                </div>
              )}
            </div>
          )}

          {/* Clear completed */}
          {completed > 0 && (
            <div className="px-3 py-1.5 border-t border-border/30 shrink-0">
              <button onClick={() => persist(notes.filter(n => !n.completed))} className="text-[10px] text-muted-foreground hover:text-destructive transition-colors">
                Clear {completed} completed
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* ── Note Row ── */
function NoteRow({ note, onToggle, onDelete, onUpdate }: {
  note: NoteItem; onToggle: () => void; onDelete: () => void; onUpdate: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(note.text);
  const [expanded, setExpanded] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const isLong = note.text.length > 120 || note.text.split('\n').length > 3;

  useEffect(() => {
    if (editing) {
      setEditText(note.text);
      setTimeout(() => {
        if (editRef.current) {
          editRef.current.focus();
          editRef.current.style.height = 'auto';
          editRef.current.style.height = editRef.current.scrollHeight + 'px';
          editRef.current.selectionStart = editRef.current.value.length;
        }
      }, 50);
    }
  }, [editing]);

  const commitEdit = () => {
    const trimmed = editText.trim();
    if (!trimmed) onDelete();
    else if (trimmed !== note.text) onUpdate(trimmed);
    setEditing(false);
  };

  return (
    <div className={`group flex items-start gap-2 px-3 py-1.5 hover:bg-muted/30 transition-colors ${note.completed ? 'opacity-50' : ''}`}>
      <Checkbox checked={note.completed} onCheckedChange={onToggle} className="mt-0.5 shrink-0" />
      {editing ? (
        <textarea
          ref={editRef} value={editText}
          onChange={e => { setEditText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; }}
          onBlur={commitEdit}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEdit(); } if (e.key === 'Escape') setEditing(false); }}
          rows={2}
          className="text-xs flex-1 leading-relaxed min-w-0 bg-muted/50 border border-border rounded px-1.5 py-1 outline-none focus:border-primary/50 text-foreground resize-none overflow-auto max-h-[160px]"
        />
      ) : (
        <div className="flex-1 min-w-0">
          <span
            onClick={() => !note.completed && setEditing(true)}
            {...(!note.completed ? { role: 'button', tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditing(true); } } } : {})}
            className={`text-xs leading-relaxed break-words block ${note.completed ? 'line-through text-muted-foreground' : 'text-foreground cursor-text hover:bg-muted/20 rounded px-0.5 -mx-0.5'} ${isLong && !expanded ? 'line-clamp-2' : ''}`}
            style={isLong && !expanded ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as React.CSSProperties : undefined}
            title={note.completed ? undefined : 'Tap to edit'}
          >
            {note.text}
          </span>
          {isLong && !editing && (
            <button onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }} className="text-[10px] text-primary hover:text-primary/80 font-medium mt-0.5">
              {expanded ? 'Less' : 'More'}
            </button>
          )}
          {(note.durationSec || note.context) && (
            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-muted-foreground">
              {note.durationSec ? <Mic className="w-2.5 h-2.5 shrink-0" /> : null}
              <span className="truncate">
                {new Date(note.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                {note.context ? ` · ${note.context}` : ''}
              </span>
            </div>
          )}
          {note.cleanedBy && (
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-px rounded bg-primary/10 text-primary">{note.cleanedBy === 'ai' ? 'AI cleaned' : 'Tidied'}</span>
              {note.rawText && note.rawText !== note.text && (
                <button onClick={e => { e.stopPropagation(); setShowRaw(v => !v); }} className="text-[10px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline">
                  {showRaw ? 'Hide original' : 'Show original'}
                </button>
              )}
            </div>
          )}
          {showRaw && note.rawText && <p className="text-[11px] text-muted-foreground italic mt-0.5 bg-muted/40 rounded px-1.5 py-1">{note.rawText}</p>}
        </div>
      )}
      <div className="flex items-center gap-0.5 shrink-0 mt-0.5">
        {!note.completed && !editing && (
          <button onClick={() => setEditing(true)} className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 text-muted-foreground hover:text-foreground transition-all" aria-label="Edit">
            <Pencil className="w-3 h-3" />
          </button>
        )}
        <button onClick={onDelete} className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 text-muted-foreground hover:text-destructive transition-all" aria-label="Delete">
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
