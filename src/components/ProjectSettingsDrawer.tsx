import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AppState } from '../types';
import LeftPanel from './LeftPanel';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
}

export default function ProjectSettingsDrawer({ open, onOpenChange, state, onChange }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-[92vw] max-w-[420px] sm:w-[420px] p-0 bg-background border-border">
        <SheetHeader className="px-4 py-3 border-b border-border">
          <SheetTitle className="text-sm font-bold text-foreground">Project Settings</SheetTitle>
        </SheetHeader>
        <div className="h-[calc(100%-56px)] overflow-hidden">
          <LeftPanel state={state} onChange={onChange} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
