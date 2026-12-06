import { useState, useEffect } from 'react';
import { FileText, Trash2, Download, Upload, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { getBuiltInTemplates, getUserTemplates, saveAsTemplate, deleteTemplate } from '../store';
import type { BOQTemplate, Category } from '../types';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  currentCategories: Category[];
  onLoadTemplate: (categories: Category[]) => void;
}

export default function TemplatesDialog({ open, onOpenChange, currentCategories, onLoadTemplate }: Props) {
  const [userTemplates, setUserTemplates] = useState<BOQTemplate[]>([]);
  const [saveName, setSaveName] = useState('');
  const [showSave, setShowSave] = useState(false);
  const [confirmLoad, setConfirmLoad] = useState<BOQTemplate | null>(null);

  const builtIn = getBuiltInTemplates();

  useEffect(() => {
    if (open) setUserTemplates(getUserTemplates());
  }, [open]);

  const handleSave = () => {
    const name = saveName.trim();
    if (!name) return;
    saveAsTemplate(name, currentCategories);
    setUserTemplates(getUserTemplates());
    setSaveName('');
    setShowSave(false);
    toast.success(`Template "${name}" saved`);
  };

  const handleDelete = (id: string) => {
    deleteTemplate(id);
    setUserTemplates(getUserTemplates());
    toast.success('Template deleted');
  };

  const handleLoad = (tmpl: BOQTemplate) => {
    // Give items fresh IDs so they don't clash
    const freshCats = tmpl.categories.map(cat => {
      const catId = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      return {
        ...cat,
        id: catId,
        items: cat.items.map(it => ({
          ...it,
          id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          categoryId: catId,
          overrides: {},
          locked: false,
          qty: it.qty || 0,
          rate: it.rate || 0,
          total: 0,
        })),
      };
    });
    onLoadTemplate(freshCats);
    onOpenChange(false);
    toast.success(`Template "${tmpl.name}" loaded`);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border">
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              BOQ Templates
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Load a preset or saved template, or save your current BOQ structure.
            </p>
          </DialogHeader>

          <div className="flex-1 overflow-auto px-4 py-3 space-y-4">
            {/* Save current */}
            {showSave ? (
              <div className="flex items-center gap-2">
                <Input
                  value={saveName} onChange={e => setSaveName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setShowSave(false); }}
                  placeholder="Template name…" className="text-xs h-8" autoFocus
                />
                <Button size="sm" className="h-8 text-xs shrink-0" onClick={handleSave} disabled={!saveName.trim()}>Save</Button>
                <Button size="sm" variant="ghost" className="h-8 text-xs shrink-0" onClick={() => setShowSave(false)}>Cancel</Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" className="w-full text-xs h-8 gap-1.5" onClick={() => setShowSave(true)}>
                <Upload className="w-3 h-3" /> Save Current BOQ as Template
              </Button>
            )}

            <Separator />

            {/* Built-in templates */}
            <div>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Built-in Presets</p>
              <div className="space-y-1.5">
                {builtIn.map(tmpl => (
                  <TemplateCard key={tmpl.id} tmpl={tmpl} onLoad={() => setConfirmLoad(tmpl)} />
                ))}
              </div>
            </div>

            {/* User templates */}
            {userTemplates.length > 0 && (
              <>
                <Separator />
                <div>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                    Saved Templates
                    <Badge variant="secondary" className="text-[9px] ml-2">{userTemplates.length} / 20</Badge>
                  </p>
                  <div className="space-y-1.5">
                    {userTemplates.map(tmpl => (
                      <TemplateCard key={tmpl.id} tmpl={tmpl} onLoad={() => setConfirmLoad(tmpl)} onDelete={() => handleDelete(tmpl.id)} />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmLoad} onOpenChange={(v) => { if (!v) setConfirmLoad(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Load Template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will replace <strong>all your current BOQ categories and items</strong> with the "{confirmLoad?.name}" template. Your price database and materials library will be preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirmLoad) handleLoad(confirmLoad); setConfirmLoad(null); }}>
              Load Template
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TemplateCard({ tmpl, onLoad, onDelete }: { tmpl: BOQTemplate; onLoad: () => void; onDelete?: () => void }) {
  const catCount = tmpl.categories.length;
  const itemCount = tmpl.categories.reduce((sum, c) => sum + c.items.length, 0);
  const dateStr = tmpl.timestamp && !tmpl.builtIn ? formatDate(tmpl.timestamp) : '';

  return (
    <div className="flex items-center gap-3 p-2.5 rounded-lg border border-border hover:bg-accent/50 transition-colors">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          {tmpl.builtIn && <Star className="w-3 h-3 text-warning shrink-0 fill-current" />}
          <span className="text-xs font-semibold truncate">{tmpl.name}</span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          {catCount} categories · {itemCount} items
          {dateStr && ` · ${dateStr}`}
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button variant="outline" size="sm" className="text-xs h-7 px-2.5 gap-1" onClick={onLoad}>
          <Download className="w-3 h-3" /> Load
        </Button>
        {onDelete && (
          <Button variant="ghost" size="icon" aria-label="Delete template" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={onDelete}>
            <Trash2 className="w-3 h-3" />
          </Button>
        )}
      </div>
    </div>
  );
}

function formatDate(iso: string) {
  try {
    const d = new Date(iso);
    const mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
    return `${d.getDate()} ${mon} ${d.getFullYear()}`;
  } catch { return ''; }
}
