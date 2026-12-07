import { toast } from 'sonner';
import { useState, useRef } from 'react';
import { Plus, Trash2, Upload, Printer, ChevronUp, ChevronDown, Image, X, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUpload } from '@/platform/upload';
import { AppState, PosterData, PrintSheet } from '../types';
import MobileEditDialog from './MobileEditDialog';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
  onPrintSheet?: (s: PrintSheet) => void;
}

export default function PosterEditor({ state, onChange, onPrintSheet }: Props) {
  const poster = state.poster;
  const setPoster = (p: Partial<PosterData>) => onChange({ poster: { ...poster, ...p } });
  const isMobile = state.viewMode === 'mobile';
  const [editSection, setEditSection] = useState<string | null>(null);

  if (isMobile) {
    return (
      <div className="flex-1 overflow-auto p-3 space-y-2">
        <PsMobileCard tour="poster-headline" title="Headline & Subtitle" onEdit={() => setEditSection('headline')}>
          <div className="text-xs text-foreground font-bold truncate">{poster.headline || '—'}</div>
          <div className="text-[10px] text-muted-foreground truncate">{poster.subtitle || '—'}</div>
        </PsMobileCard>

        <PsMobileCard tour="poster-branding" title="Company Branding" onEdit={() => setEditSection('branding')}>
          <div className="text-xs text-foreground">{poster.companyName || '—'}</div>
          <div className="text-[10px] text-muted-foreground truncate">{poster.tagline || '—'}</div>
        </PsMobileCard>

        <PsMobileCard tour="poster-images" title="Images" onEdit={() => setEditSection('images')}>
          <div className="text-[10px] text-muted-foreground">{poster.galleryImages.length} hero image(s) · {poster.floorPlanUrl ? 'Floor plan ✓' : 'No floor plan'}</div>
        </PsMobileCard>

        <PsMobileCard title="Highlight Callout" onEdit={() => setEditSection('callout')}>
          <div className="text-[10px] text-muted-foreground truncate">{poster.highlightCallout || '—'}</div>
        </PsMobileCard>

        <PsMobileCard tour="poster-badges" title={`Feature Badges (${poster.featureBadges.length})`} onEdit={() => setEditSection('badges')}>
          <div className="flex flex-wrap gap-1">{poster.featureBadges.slice(0, 4).map((b, i) => <span key={i} className="text-[9px] bg-muted rounded px-1.5 py-0.5">{b}</span>)}</div>
        </PsMobileCard>

        <PsMobileCard tour="poster-features" title={`Features (${poster.services.length})`} onEdit={() => setEditSection('features')}>
          {poster.services.slice(0, 3).map(s => <div key={s.id} className="text-[10px] text-muted-foreground truncate">{s.title}</div>)}
        </PsMobileCard>

        <PsMobileCard tour="poster-contact" title="Contact" onEdit={() => setEditSection('contact')}>
          <div className="text-[10px] text-muted-foreground">{poster.contactPhone || '—'} · {poster.contactEmail || '—'}</div>
        </PsMobileCard>

        {/* Edit dialogs use same full forms - we open them on desktop content */}
        <MobileEditDialog open={editSection === 'headline'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Headline & Subtitle">
          <div className="space-y-3">
            <div><label className="text-xs text-muted-foreground">Headline</label><textarea value={poster.headline} onChange={e => setPoster({ headline: e.target.value })} className="w-full mt-1 min-h-[56px] px-3 py-2 text-sm bg-muted rounded-md border border-border" rows={2} /></div>
            <div><label className="text-xs text-muted-foreground">Subtitle</label><input value={poster.subtitle} onChange={e => setPoster({ subtitle: e.target.value })} className="w-full mt-1 h-10 px-3 text-sm bg-muted rounded-md border border-border" /></div>
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'branding'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Company Branding">
          <div className="space-y-3">
            <div><label className="text-xs text-muted-foreground">Company Name</label><input value={poster.companyName} onChange={e => setPoster({ companyName: e.target.value })} className="w-full mt-1 h-10 px-3 text-sm bg-muted rounded-md border border-border" /></div>
            <div><label className="text-xs text-muted-foreground">Tagline</label><textarea value={poster.tagline} onChange={e => setPoster({ tagline: e.target.value })} className="w-full mt-1 min-h-[48px] px-3 py-2 text-sm bg-muted rounded-md border border-border" rows={2} /></div>
            <div><label className="text-xs text-muted-foreground">Logo</label><ImageUploadBtn url={poster.logoUrl} onUrl={url => setPoster({ logoUrl: url })} label="Upload Logo" /></div>
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'images'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Images">
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Upload 1–4 hero images.</p>
            <GalleryUpload images={poster.galleryImages} onChange={galleryImages => setPoster({ galleryImages })} />
            <div><label className="text-xs text-muted-foreground">Floor Plan</label><ImageUploadBtn url={poster.floorPlanUrl} onUrl={url => setPoster({ floorPlanUrl: url })} label="Upload Floor Plan" /></div>
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'callout'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Highlight Callout">
          <textarea value={poster.highlightCallout} onChange={e => setPoster({ highlightCallout: e.target.value })} className="w-full min-h-[80px] px-3 py-2 text-sm bg-muted rounded-md border border-border" rows={3} />
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'badges'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Feature Badges">
          <BadgesList badges={poster.featureBadges} onChange={featureBadges => setPoster({ featureBadges })} />
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'features'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Features / Selling Points">
          <ServicesList services={poster.services} onChange={services => setPoster({ services })} />
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'contact'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Contact Information">
          <div className="space-y-3">
            {[{ k: 'contactPhone', l: 'Phone' }, { k: 'contactEmail', l: 'Email' }, { k: 'contactAddress', l: 'Address' }, { k: 'contactWhatsapp', l: 'WhatsApp' }].map(f => (
              <div key={f.k}><label className="text-xs text-muted-foreground">{f.l}</label><input value={(poster as any)[f.k]} onChange={e => setPoster({ [f.k]: e.target.value } as any)} className="w-full mt-1 h-10 px-3 text-sm bg-muted rounded-md border border-border" /></div>
            ))}
          </div>
        </MobileEditDialog>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-3 md:p-4 space-y-5">
      {/* Print */}
      <div className="flex items-center justify-end md:hidden">
        {onPrintSheet && (
          <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5" onClick={() => onPrintSheet('poster')}>
            <Printer className="w-3.5 h-3.5" /> Print Poster
          </Button>
        )}
      </div>

      {/* Headline & Subtitle */}
      <Section tour="poster-headline" title="Headline & Subtitle">
        <Field label="Headline (big bold text)">
          <Textarea value={poster.headline} onChange={e => setPoster({ headline: e.target.value })} placeholder='e.g. 3 BEDROOM\nLOW SET HOME DESIGN' className="text-base min-h-[56px]" rows={2} />
        </Field>
        <Field label="Subtitle">
          <Input value={poster.subtitle} onChange={e => setPoster({ subtitle: e.target.value })} placeholder="Stylish. Functional. Built for Modern Living." className="h-11 text-base" />
        </Field>
      </Section>

      {/* Company Branding */}
      <Section tour="poster-branding" title="Company Branding">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 [&>*]:mt-0">
          <Field label="Company Name">
            <Input value={poster.companyName} onChange={e => setPoster({ companyName: e.target.value })} className="h-11 text-base" />
          </Field>
          <Field label="Logo">
            <ImageUploadBtn url={poster.logoUrl} onUrl={url => setPoster({ logoUrl: url })} label="Upload Logo" />
          </Field>
        </div>
        <Field label="Tagline / Descriptor">
          <Textarea value={poster.tagline} onChange={e => setPoster({ tagline: e.target.value })} placeholder="BUILDING & CIVIL WORKS&#10;PLAN. DESIGN & CONSTRUCT" className="text-base min-h-[48px]" rows={2} />
        </Field>
      </Section>

      {/* Hero & Floor Plan Images */}
      <Section tour="poster-images" title="Images">
        <p className="text-sm text-muted-foreground mb-2">Upload 1–4 hero images (3D renders). The first image is the main hero.</p>
        <GalleryUpload images={poster.galleryImages} onChange={galleryImages => setPoster({ galleryImages })} />
        <div className="mt-3">
          <Field label="Floor Plan Image (optional)">
            <ImageUploadBtn url={poster.floorPlanUrl} onUrl={url => setPoster({ floorPlanUrl: url })} label="Upload Floor Plan" />
          </Field>
        </div>
      </Section>

      {/* Highlight Callout */}
      <Section title="Highlight Callout Badge">
        <p className="text-sm text-muted-foreground mb-1">Appears as a bold badge overlaid on the poster.</p>
        <Textarea value={poster.highlightCallout} onChange={e => setPoster({ highlightCallout: e.target.value })} placeholder="COMPACT.&#10;COMFORTABLE.&#10;BUILT TO LAST." className="text-base min-h-[56px]" rows={3} />
      </Section>

      {/* Feature Badges */}
      <Section tour="poster-badges" title="Feature Badges (bottom banner)">
        <p className="text-sm text-muted-foreground mb-1">Shown in the gold banner at the bottom with checkmark icons.</p>
        <BadgesList badges={poster.featureBadges} onChange={featureBadges => setPoster({ featureBadges })} />
      </Section>

      {/* Services / Features */}
      <Section tour="poster-features" title="Features / Selling Points">
        <p className="text-sm text-muted-foreground mb-1">Shown with checkmark icons on the poster sidebar.</p>
        <ServicesList services={poster.services} onChange={services => setPoster({ services })} />
      </Section>

      {/* Contact Info */}
      <Section tour="poster-contact" title="Contact Information">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 [&>*]:mt-0">
          <Field label="Phone"><Input value={poster.contactPhone} onChange={e => setPoster({ contactPhone: e.target.value })} placeholder="+675 ..." className="h-11 text-base" /></Field>
          <Field label="WhatsApp"><Input value={poster.contactWhatsapp} onChange={e => setPoster({ contactWhatsapp: e.target.value })} placeholder="+675 ..." className="h-11 text-base" /></Field>
          <Field label="Email"><Input value={poster.contactEmail} onChange={e => setPoster({ contactEmail: e.target.value })} placeholder="info@..." className="h-11 text-base" /></Field>
          <Field label="Address"><Input value={poster.contactAddress} onChange={e => setPoster({ contactAddress: e.target.value })} placeholder="City, Province" className="h-11 text-base" /></Field>
        </div>
      </Section>
    </div>
  );
}

/* ── Shared helpers ── */

function Section({ title, children, tour }: { title: string; children: React.ReactNode; tour?: string }) {
  return (
    <div data-tour={tour} className="bg-card border border-border/50 shadow-sm border-l-[3px] border-l-[hsl(var(--gold))] rounded-xl p-4 md:p-5">
      <h4 className="text-[13px] font-bold text-foreground mb-4 uppercase tracking-wider">{title}</h4>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-1.5 first:mt-0">
      <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</Label>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function ImageUploadBtn({ url, onUrl, label }: { url: string; onUrl: (u: string) => void; label: string }) {
  const { upload, isUploading } = useUpload();
  const ref = useRef<HTMLInputElement>(null);
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { const { url: u } = await upload(file); onUrl(u); } catch { toast.error('Upload failed — please try again'); }
    e.target.value = '';
  };
  return (
    <div className="flex items-center gap-2">
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      {url ? (
        <div className="flex items-center gap-2">
          <img src={url} alt="" className="h-8 object-contain rounded" />
          <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => onUrl('')}>Remove</Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5" onClick={() => ref.current?.click()} disabled={isUploading}>
          <Upload className="w-3 h-3" /> {isUploading ? 'Uploading…' : label}
        </Button>
      )}
    </div>
  );
}

function BadgesList({ badges, onChange }: { badges: string[]; onChange: (b: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...badges, v.toUpperCase()]);
    setDraft('');
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {badges.map((b, i) => (
          <span key={i} className="inline-flex items-center gap-1 bg-warning/15 text-warning text-[10px] font-semibold px-2 py-0.5 rounded">
            ✓ {b}
            <button onClick={() => onChange(badges.filter((_, j) => j !== i))} aria-label="Remove badge" className="hover:text-destructive"><X className="w-2.5 h-2.5" /></button>
          </span>
        ))}
      </div>
      <div className="flex gap-1">
        <Input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())} placeholder="e.g. ENERGY EFFICIENT" className="h-7 text-xs flex-1" />
        <Button aria-label="Add" variant="outline" size="sm" className="h-7 text-xs" onClick={add}><Plus className="w-3 h-3" /></Button>
      </div>
    </div>
  );
}

function ServicesList({ services, onChange }: { services: PosterData['services']; onChange: (s: PosterData['services']) => void }) {
  const addService = () => onChange([...services, { id: `svc_${Date.now()}`, title: 'New Feature', description: '' }]);
  const updateService = (id: string, patch: Partial<PosterData['services'][0]>) => onChange(services.map(s => s.id === id ? { ...s, ...patch } : s));
  const removeService = (id: string) => onChange(services.filter(s => s.id !== id));
  const moveService = (id: string, dir: 'up' | 'down') => {
    const idx = services.findIndex(s => s.id === id);
    if (idx === -1) return;
    const newIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= services.length) return;
    const arr = [...services];
    [arr[idx], arr[newIdx]] = [arr[newIdx], arr[idx]];
    onChange(arr);
  };

  return (
    <div className="space-y-1.5">
      {services.map((svc, i) => (
        <div key={svc.id} className="flex items-start gap-1.5 bg-background/50 rounded-md p-2 border border-border/30">
          <div className="flex flex-col gap-0.5 shrink-0 mt-1">
            <button onClick={() => moveService(svc.id, 'up')} disabled={i === 0} aria-label={`Move ${svc.title || 'feature'} up`} className={i === 0 ? 'text-muted-foreground/20' : 'text-muted-foreground hover:text-foreground'}><ChevronUp className="w-3 h-3" /></button>
            <button onClick={() => moveService(svc.id, 'down')} disabled={i === services.length - 1} aria-label={`Move ${svc.title || 'feature'} down`} className={i === services.length - 1 ? 'text-muted-foreground/20' : 'text-muted-foreground hover:text-foreground'}><ChevronDown className="w-3 h-3" /></button>
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <Input value={svc.title} onChange={e => updateService(svc.id, { title: e.target.value })} className="h-7 text-xs font-medium" placeholder="Feature title" />
            <Input value={svc.description} onChange={e => updateService(svc.id, { description: e.target.value })} className="h-7 text-xs text-muted-foreground" placeholder="Brief description (optional)" />
          </div>
          <button onClick={() => removeService(svc.id)} aria-label={`Delete ${svc.title || 'feature'}`} className="text-destructive/70 hover:text-destructive shrink-0 mt-1"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="w-full text-xs h-7 gap-1" onClick={addService}>
        <Plus className="w-3 h-3" /> Add Feature
      </Button>
    </div>
  );
}

function GalleryUpload({ images, onChange }: { images: string[]; onChange: (imgs: string[]) => void }) {
  const { upload, isUploading } = useUpload();
  const ref = useRef<HTMLInputElement>(null);
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || images.length >= 4) return;
    try { const { url } = await upload(file); onChange([...images, url]); } catch { toast.error('Image upload failed — please try again.'); }
    e.target.value = '';
  };
  const removeImage = (idx: number) => onChange(images.filter((_, i) => i !== idx));

  return (
    <div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      {images.length > 0 && (
        <div className={`grid ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2 mb-2`}>
          {images.map((url, i) => (
            <div key={i} className={`relative group rounded-lg overflow-hidden border border-border/50 ${images.length === 3 && i === 0 ? 'col-span-2' : ''}`}>
              <img src={url} alt={`Render ${i + 1}`} className="w-full h-32 object-contain bg-black/5" />
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center">
                <button onClick={() => removeImage(i)} aria-label="Remove image" className="text-destructive-foreground bg-destructive/60 rounded p-1 hover:bg-destructive/80"><Trash2 className="w-4 h-4" /></button>
              </div>
              {i === 0 && <span className="absolute top-1 left-1 text-[8px] bg-black/60 text-white px-1.5 py-0.5 rounded">HERO</span>}
            </div>
          ))}
        </div>
      )}
      {images.length < 4 && (
        <Button variant="outline" size="sm" className="w-full text-xs h-8 gap-1.5" onClick={() => ref.current?.click()} disabled={isUploading}>
          <Image className="w-3.5 h-3.5" /> {isUploading ? 'Uploading…' : `Add 3D Render (${images.length}/4)`}
        </Button>
      )}
    </div>
  );
}

function PsMobileCard({ title, onEdit, children, tour }: { title: string; onEdit: () => void; children: React.ReactNode; tour?: string }) {
  return (
    <button type="button" data-tour={tour} className="bg-card rounded-lg border border-border/60 p-3 active:bg-muted/40 transition-colors cursor-pointer w-full text-left" onClick={onEdit}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.1em]">{title}</span>
        <Pencil className="w-3 h-3 text-muted-foreground" aria-hidden="true" />
      </div>
      {children}
    </button>
  );
}
