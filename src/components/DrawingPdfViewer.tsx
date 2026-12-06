import { useState, useMemo, useEffect } from 'react';
import { X, ZoomIn, ZoomOut, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DrawingEntry } from '../types';

interface Props {
  base64: string;
  drawing: DrawingEntry;
  onClose: () => void;
}

export default function DrawingPdfViewer({ base64, drawing, onClose }: Props) {
  const [zoom, setZoom] = useState(0.7);

  const blobUrl = useMemo(() => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) byteNumbers[i] = byteCharacters.charCodeAt(i);
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/pdf' });
    return URL.createObjectURL(blob);
  }, [base64]);

  useEffect(() => {
    return () => URL.revokeObjectURL(blobUrl);
  }, [blobUrl]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.ctrlKey || e.metaKey) return; // Ctrl +/− is the app zoom
      if (e.key === '+' || e.key === '=') setZoom(z => Math.min(z + 0.1, 2));
      if (e.key === '-') setZoom(z => Math.max(z - 0.1, 0.3));
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${drawing.number} - ${drawing.title || 'Drawing'}.pdf`;
    a.click();
  };

  const handlePrint = () => {
    const printWindow = window.open(blobUrl, '_blank');
    if (printWindow) {
      printWindow.addEventListener('load', () => {
        printWindow.print();
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/[0.98] flex flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 bg-card border-b border-border shrink-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-sm font-bold text-primary">{drawing.number}</span>
          <span className="text-sm truncate text-foreground">{drawing.title || 'Untitled'}</span>
          <span className="text-xs text-muted-foreground">Rev {drawing.revision}</span>
          <span className="text-xs px-1.5 py-0.5 bg-primary/20 text-primary rounded">Preview</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {/* Zoom controls */}
          <div className="flex items-center gap-0.5 bg-secondary rounded-lg p-0.5 mr-2">
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-accent" onClick={() => setZoom(z => Math.max(z - 0.1, 0.3))} title="Zoom out (-)">
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <span className="text-xs font-mono w-14 text-center text-muted-foreground">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-accent" onClick={() => setZoom(z => Math.min(z + 0.1, 2))} title="Zoom in (+)">
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
          </div>

          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground hover:bg-accent gap-1" onClick={handleDownload}>
            <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Download PDF</span>
          </Button>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground hover:bg-accent gap-1" onClick={handlePrint}>
            <Printer className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Print</span>
          </Button>
          <div className="w-px h-5 bg-border mx-1" />
          <button aria-label="Close" onClick={onClose} className="ml-1 p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* PDF content */}
      <div className="flex-1 overflow-auto min-h-0 bg-background">
        <div className="flex justify-center py-6 px-4">
          <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}>
            <iframe
              src={`${blobUrl}#toolbar=0&navpanes=0`}
              title={`Preview: ${drawing.number}`}
              style={{ width: '297mm', height: '210mm', border: 'none', background: '#fff' }}
            />
          </div>
        </div>
      </div>

      {/* Status bar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-card border-t border-border text-[10px] text-muted-foreground shrink-0">
        <span>{drawing.number} — {drawing.title || 'Untitled'} · Rev {drawing.revision}</span>
        <span>Esc to close · +/- to zoom</span>
      </div>
    </div>
  );
}
