import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

interface MobileEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  /** Use bottom sheet instead of centered dialog */
  sheet?: boolean;
}

export default function MobileEditDialog({ open, onOpenChange, title, children, sheet }: MobileEditDialogProps) {
  if (sheet) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-hidden flex flex-col rounded-t-2xl p-0">
          <SheetHeader className="px-4 pt-4 pb-2 shrink-0 border-b border-border/60">
            <SheetTitle className="text-sm font-bold">{title}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-auto px-4 py-3">
            {children}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-hidden flex flex-col p-0 rounded-xl">
        <DialogHeader className="px-4 pt-4 pb-2 shrink-0 border-b border-border/60">
          <DialogTitle className="text-sm font-bold">{title}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-auto px-4 py-3">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
