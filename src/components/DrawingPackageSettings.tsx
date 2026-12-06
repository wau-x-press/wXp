import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DrawingSettings, PaperSize, TitleBlockData, ProjectDetails } from '../types';
import { LayoutToggles } from './DraftPackageSettings';

const Heading = ({ children }: { children: React.ReactNode }) => (
  <div className="text-[10px] font-bold uppercase tracking-wider text-foreground/70 pt-3 border-t border-border first:border-t-0 first:pt-0">{children}</div>
);
const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] text-muted-foreground">{children}</p>;

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div>
      <label className="flex items-center justify-between gap-2 text-xs cursor-pointer"><span>{label}</span><Switch checked={checked} onCheckedChange={onChange} /></label>
      <Hint>{hint}</Hint>
    </div>
  );
}

const TB_FIELDS: { key: keyof TitleBlockData; label: string; placeholder?: string }[] = [
  { key: 'projectName', label: 'Project name' },
  { key: 'client', label: 'Client' },
  { key: 'jobNo', label: 'Job No.' },
  { key: 'issue', label: 'Issue', placeholder: 'A' },
  { key: 'designedBy', label: 'Designed by' },
  { key: 'drawnBy', label: 'Drawn by' },
  { key: 'checkedBy', label: 'Checked by' },
  { key: 'scale', label: 'Default scale', placeholder: '1:100' },
  { key: 'companyName', label: 'Company name', placeholder: 'wXp' },
];

/** Package-wide settings for the drawing set: layout + shared title block details. */
export default function DrawingPackageSettings({ settings, onSettingsChange, paperSize, onPaperSizeChange, titleBlock, onTitleBlockChange, project }: {
  settings: DrawingSettings;
  onSettingsChange: (p: Partial<DrawingSettings>) => void;
  paperSize: PaperSize;
  onPaperSizeChange: (p: PaperSize) => void;
  titleBlock: TitleBlockData;
  onTitleBlockChange: (p: Partial<TitleBlockData>) => void;
  project: ProjectDetails;
}) {
  const fallback: Partial<Record<keyof TitleBlockData, string>> = { projectName: project.name, client: project.client };
  return (
    <div className="space-y-3">
      <Heading>Page layout</Heading>
      <div className="space-y-1.5">
        <LayoutToggles paperSize={paperSize} orientation={settings.orientation}
          onChange={p => { if (p.paperSize) onPaperSizeChange(p.paperSize); if (p.orientation) onSettingsChange({ orientation: p.orientation }); }} />
        <Hint>Default paper and orientation for the set.</Hint>
      </div>
      <Toggle label="Same layout for all sheets" checked={settings.uniformLayout} onChange={v => onSettingsChange({ uniformLayout: v })}
        hint={settings.uniformLayout ? 'Every sheet uses the layout above.' : 'Each drawing can pick its own paper size and orientation.'} />

      <Heading>Package</Heading>
      <Toggle label="Drawing register sheet first" checked={settings.includeRegisterSheet} onChange={v => onSettingsChange({ includeRegisterSheet: v })}
        hint="Print Preview starts with the register table (numbers, revisions, status)." />

      <Heading>Title block (all sheets)</Heading>
      <Hint>Shown in the title block strip of every drawing. Title, revision, scale and status are set per drawing.</Hint>
      <div className="grid grid-cols-2 gap-2">
        {TB_FIELDS.map(f => (
          <div key={f.key} className="space-y-1 min-w-0">
            <Label htmlFor={`tb-${f.key}`} className="text-[11px] text-muted-foreground">{f.label}</Label>
            <Input id={`tb-${f.key}`} className="h-8 text-xs" value={(titleBlock[f.key] as string) || ''}
              placeholder={fallback[f.key] || f.placeholder} onChange={e => onTitleBlockChange({ [f.key]: e.target.value })} />
          </div>
        ))}
      </div>
    </div>
  );
}
