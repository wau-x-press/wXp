import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { DraftSettings, DraftSketch, DraftOrientation, DraftLogoMode, DraftGeneralNotes, draftExtras, DraftContact, savedDraftContact, saveDraftContact } from '../types';

const LOGO = [{ value: 'each' as DraftLogoMode, label: 'Each image' }, { value: 'top' as DraftLogoMode, label: 'Top only' }, { value: 'off' as DraftLogoMode, label: 'Off' }];
const GN_MODE = [{ value: 'general' as const, label: 'General' }, { value: 'summary' as const, label: 'Summary' }];

/** Small segmented toggle */
export function Segmented<T extends string>({ value, options, onChange, dark }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; dark?: boolean;
}) {
  return (
    <div className={cn('inline-flex rounded-md overflow-hidden border text-[10px] font-medium', dark ? 'border-gray-200' : 'border-border')}>
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn('px-2 py-1 transition-colors',
            value === o.value ? 'bg-primary text-primary-foreground' : 'bg-transparent text-muted-foreground hover:bg-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const PAPER = [{ value: 'A4' as const, label: 'A4' }, { value: 'A3' as const, label: 'A3' }];
const ORIENT = [{ value: 'landscape' as DraftOrientation, label: 'Landscape' }, { value: 'portrait' as DraftOrientation, label: 'Portrait' }];
const PER_PAGE = [{ value: '0', label: 'Auto' }, ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ value: String(n), label: String(n) }))];

/** Paper size + orientation toggles for one layout target */
export function LayoutToggles({ paperSize, orientation, onChange }: {
  paperSize: 'A4' | 'A3'; orientation: DraftOrientation;
  onChange: (p: { paperSize?: 'A4' | 'A3'; orientation?: DraftOrientation }) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <Segmented value={paperSize} options={PAPER} onChange={v => onChange({ paperSize: v })} />
      <Segmented value={orientation} options={ORIENT} onChange={v => onChange({ orientation: v })} />
    </div>
  );
}

function Row({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div>
      <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
        <span>{label}</span>
        <Switch checked={checked} onCheckedChange={onChange} />
      </label>
      {hint && <p className="text-[10px] text-muted-foreground mt-0.5">{hint}</p>}
    </div>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] text-muted-foreground">{children}</p>;
const Heading = ({ children }: { children: React.ReactNode }) => (
  <div className="text-[10px] font-bold uppercase tracking-wider text-foreground/70 pt-2 border-t border-border first:border-t-0 first:pt-0">{children}</div>
);
const PLACEMENT = [{ value: 'every' as const, label: 'Every page' }, { value: 'last' as const, label: 'Last page only' }];

/**
 * Package-wide settings. When `currentSketch` is given (overlay sidebar), the project name and
 * layout controls edit that sketch when the matching uniform toggle is off.
 */
export function PackageSettingsPanel({ settings, onSettingsChange, fallbackProjectName, currentSketch, onSketchChange }: {
  settings: DraftSettings;
  onSettingsChange: (p: Partial<DraftSettings>) => void;
  fallbackProjectName: string;
  currentSketch?: DraftSketch;
  onSketchChange?: (p: Partial<DraftSketch>) => void;
}) {
  const perPageName = !settings.uniformProjectName && currentSketch && onSketchChange;
  const perPageLayout = !settings.uniformLayout && currentSketch && onSketchChange;
  const ex = draftExtras(settings);
  const g = ex.generalNotes;
  const setG = (p: Partial<DraftGeneralNotes>) => onSettingsChange({ generalNotes: { ...g, ...p } });
  const c = settings.contact || savedDraftContact();
  const setC = (p: Partial<DraftContact>) => { const next = { ...c, ...p }; saveDraftContact(next); onSettingsChange({ contact: next }); };

  return (
    <div className="space-y-2.5">
      <Heading>Page layout</Heading>
      <Row label="Same project name on all pages" hint="One project name printed on every page." checked={settings.uniformProjectName} onChange={v => onSettingsChange({ uniformProjectName: v })} />
      {(settings.uniformProjectName || perPageName) && (
        <Input
          value={perPageName ? (currentSketch!.projectName ?? '') : settings.projectName}
          onChange={e => perPageName ? onSketchChange!({ projectName: e.target.value }) : onSettingsChange({ projectName: e.target.value })}
          placeholder={settings.projectName || fallbackProjectName || 'Project name'}
          className="h-7 text-xs"
        />
      )}
      {!settings.uniformProjectName && !currentSketch && <Hint>Set a project name on each page below.</Hint>}

      <Row label="Same layout for all pages" hint="Paper size and orientation for every image page." checked={settings.uniformLayout} onChange={v => onSettingsChange({ uniformLayout: v })} />
      {settings.uniformLayout ? (
        <LayoutToggles paperSize={settings.paperSize} orientation={settings.orientation} onChange={onSettingsChange} />
      ) : perPageLayout ? (
        <LayoutToggles
          paperSize={currentSketch!.paperSize || settings.paperSize}
          orientation={currentSketch!.orientation || settings.orientation}
          onChange={onSketchChange!}
        />
      ) : (
        <Hint>Choose size and orientation on each page below.</Hint>
      )}

      <Row label="Fit multiple sketches per page" hint="Puts several images on one page in a grid." checked={!!settings.fitToPage} onChange={v => onSettingsChange({ fitToPage: v, ...(v ? { uniformLayout: true } : {}) })} />
      {settings.fitToPage && (
        <div className="space-y-1">
          <Hint>Images per page (max 8)</Hint>
          <Segmented value={String(settings.imagesPerPage || 0)} options={PER_PAGE} onChange={v => onSettingsChange({ imagesPerPage: Number(v) })} />
        </div>
      )}

      <Heading>Look</Heading>
      <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
        <span>Logo</span>
        <Segmented value={ex.logoMode} options={LOGO} onChange={v => onSettingsChange({ logoMode: v })} />
      </div>
      <Hint>Faint wXp logo on each image, only at the top of the first page, or none.</Hint>
      <Row label="Show notes panel" hint="The white strip with project, title and notes. Off = image fills the page." checked={ex.showInfoPanel} onChange={v => onSettingsChange({ showInfoPanel: v })} />

      <Heading>Notes</Heading>
      <Row label="General / summary notes" hint="Printed under the numbered notes." checked={g.enabled} onChange={v => setG({ enabled: v })} />
      {g.enabled && (
        <div className="space-y-2">
          <Input value={g.title} onChange={e => setG({ title: e.target.value })} placeholder="General Notes" className="h-7 text-xs" />
          <Segmented value={g.mode} options={GN_MODE} onChange={v => setG({ mode: v })} />
          <Hint>{g.mode === 'summary' ? 'Summary lists every sketch title in order, plus any text below.' : 'General shows your own text below.'}</Hint>
          <Textarea value={g.text} onChange={e => setG({ text: e.target.value })}
            placeholder={g.mode === 'summary' ? 'Extra summary text (optional)' : 'General notes for the whole package...'}
            className="text-xs min-h-[70px]" />
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <span>Show on</span>
            <Segmented value={g.placement} options={PLACEMENT} onChange={v => setG({ placement: v })} />
          </div>
          <Hint>{g.placement === 'every' ? 'Appears in the side panel of every image page.' : settings.includeNotesPage ? 'Appears on the reviewer notes page.' : 'Appears on the last image page.'}</Hint>
          {!ex.showInfoPanel && (g.placement === 'every' || !settings.includeNotesPage) && (
            <p className="text-[10px] text-destructive">Turn on "Show notes panel" above for these notes to print.</p>
          )}
        </div>
      )}

      <Heading>Contact</Heading>
      <Row label="Show contact details" hint="Printed in the side panel of every page. Saved for new packages." checked={c.enabled} onChange={v => setC({ enabled: v })} />
      {c.enabled && (
        <div className="space-y-2">
          {([['email', 'showEmail', 'Email', 'you@example.com'], ['phone', 'showPhone', 'Phone', '+675 ...'], ['whatsapp', 'showWhatsapp', 'WhatsApp', '+675 ... (with country code)']] as const).map(([f, t, label, ph]) => (
            <div key={f} className="flex items-center gap-2">
              <Switch checked={c[t]} onCheckedChange={v => setC({ [t]: v } as Partial<DraftContact>)} aria-label={`Show ${label}`} />
              <Input value={c[f]} onChange={e => setC({ [f]: e.target.value } as Partial<DraftContact>)} placeholder={`${label}: ${ph}`} className="h-7 text-xs" disabled={!c[t]} />
            </div>
          ))}
          {c.showEmail && c.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.replace(/^e-?mail\s*:?\s*/i, '').trim()) && (
            <p className="text-[10px] text-destructive">That email doesn't look right — check for typos.</p>
          )}
          {!ex.showInfoPanel && <p className="text-[10px] text-destructive">Turn on "Show notes panel" above for contact details to print.</p>}
        </div>
      )}

      <Heading>Reviewer page</Heading>
      <Row label="Include reviewer notes page" hint="Adds a blank lined page at the end for sign-off." checked={settings.includeNotesPage} onChange={v => onSettingsChange({ includeNotesPage: v })} />
      {settings.includeNotesPage && (
        <div className="space-y-1">
          <Hint>Notes page layout</Hint>
          <LayoutToggles paperSize={ex.notesPagePaperSize} orientation={ex.notesPageOrientation}
            onChange={p => onSettingsChange({ ...(p.paperSize ? { notesPagePaperSize: p.paperSize } : {}), ...(p.orientation ? { notesPageOrientation: p.orientation } : {}) })} />
        </div>
      )}
    </div>
  );
}
