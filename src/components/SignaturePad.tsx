import { useRef, useEffect, useCallback, useState } from 'react';
import { Eraser, PenTool, Check, RotateCw, RotateCcw, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUpload } from '@/platform/upload';
import { toast } from 'sonner';

interface Props {
  value: string;
  onChange: (dataUrl: string) => void;
}

export default function SignaturePad({ value, onChange }: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const { upload, isUploading } = useUpload();

  // Upload the signature as a small PNG file and store only its URL (keeps backups lean)
  const handleAccept = async (sig: string) => {
    setModalOpen(false);
    if (!sig || !sig.startsWith('data:')) { onChange(sig); return; }
    try {
      const blob = await (await fetch(sig)).blob();
      const { url } = await upload(new File([blob], `signature-${Date.now()}.png`, { type: 'image/png' }));
      onChange(url);
    } catch {
      toast.warning('Signature saved on this device only — upload failed. It will still print.');
      onChange(sig);
    }
  };

  // Fix a signature that was saved sideways: turn it a quarter turn and save it again
  const turnSaved = async () => {
    if (!value) return;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('load')); img.src = value; });
      const c = document.createElement('canvas');
      c.width = img.height; c.height = img.width;
      const ctx = c.getContext('2d')!;
      ctx.translate(c.width / 2, c.height / 2); ctx.rotate(Math.PI / 2);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      await handleAccept(c.toDataURL('image/png'));
    } catch { toast.warning('Could not turn this signature. Sign again with Edit Signature.'); }
  };

  return (
    <div className="space-y-3">
      {isUploading ? (
        <div className="rounded-lg border border-border bg-secondary/20 flex items-center justify-center gap-2 min-h-[80px] text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Saving signature…
        </div>
      ) : value ? (
        <div className="rounded-lg border border-border bg-white p-3 flex items-center justify-center min-h-[80px]">
          <img src={value} alt="Your signature" className="max-h-[60px] w-auto" />
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border/50 bg-secondary/20 flex items-center justify-center min-h-[80px]">
          <span className="text-sm text-muted-foreground">No signature yet</span>
        </div>
      )}

      <Button
        variant="outline"
        className="w-full gap-2 border-border/50 hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-colors"
        onClick={() => setModalOpen(true)}
      >
        <PenTool className="w-4 h-4" />
        {value ? 'Edit Signature' : 'Tap to Sign'}
      </Button>
      {value && (
        <Button variant="ghost" size="sm" className="w-full gap-2 text-muted-foreground" onClick={turnSaved} data-tour="signature-turn">
          <RotateCcw className="w-3.5 h-3.5 scale-x-[-1]" /> Turn signature a quarter turn
        </Button>
      )}

      {modalOpen && (
        <SignatureModal
          initialValue={value}
          onAccept={handleAccept}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}

function SignatureModal({ initialValue, onAccept, onClose }: { initialValue: string; onAccept: (sig: string) => void; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const isDrawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const hasDrawn = useRef(false);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';

    if (initialValue) {
      hasDrawn.current = true;
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(rect.width / img.width, rect.height / img.height, 1);
        const x = (rect.width - img.width * scale) / 2;
        const y = (rect.height - img.height * scale) / 2;
        ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
      };
      img.src = initialValue;
    }
  }, [initialValue]);

  // Focus trap: keep Tab cycling within the modal
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const getFocusable = () => modal.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [tabindex]:not([tabindex="-1"]), input:not([disabled]), canvas'
    );
    // Focus first button on open
    const focusable = getFocusable();
    if (focusable.length > 0) focusable[0].focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const els = getFocusable();
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    modal.addEventListener('keydown', handleKeyDown);
    return () => modal.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const t = setTimeout(setupCanvas, 50);
    window.addEventListener('resize', setupCanvas);
    document.body.style.overflow = 'hidden';

    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', setupCanvas);
      document.body.style.overflow = '';
    };
  }, [setupCanvas]);

  const getPoint = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      const touch = e.touches[0];
      return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
    }
    return { x: (e as React.MouseEvent).clientX - rect.left, y: (e as React.MouseEvent).clientY - rect.top };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    isDrawing.current = true;
    hasDrawn.current = true;
    lastPoint.current = getPoint(e);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !lastPoint.current) return;

    const point = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPoint.current = point;
  };

  const endDraw = () => {
    isDrawing.current = false;
    lastPoint.current = null;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasDrawn.current = false;
  };

  const accept = () => {
    const canvas = canvasRef.current;
    if (!canvas) { onAccept(''); return; }
    if (!hasDrawn.current) { onAccept(''); return; }

    const ctx = canvas.getContext('2d');
    if (!ctx) { onAccept(''); return; }

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { data, width, height } = imageData;

    let minX = width, minY = height, maxX = 0, maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) { onAccept(''); return; }

    const pad = 10;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;

    const navy = { r: 15, g: 43, b: 70 };
    const cropped = ctx.getImageData(minX, minY, cropW, cropH);
    const cd = cropped.data;
    for (let i = 0; i < cd.length; i += 4) {
      if (cd[i + 3] > 10) {
        cd[i] = navy.r;
        cd[i + 1] = navy.g;
        cd[i + 2] = navy.b;
      }
    }

    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = cropW;
    tmpCanvas.height = cropH;
    const tmpCtx = tmpCanvas.getContext('2d')!;
    tmpCtx.putImageData(cropped, 0, 0);

    // Phone held upright (tall pad): the person turns the phone sideways to sign, so the picture is turned back.
    // Wide pad (computer, laptop, phone already sideways): the signature is already the right way up.
    const tallPad = (containerRef.current?.getBoundingClientRect().height || 0) > (containerRef.current?.getBoundingClientRect().width || 0);
    if (!tallPad) { onAccept(tmpCanvas.toDataURL('image/png')); return; }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cropH;
    outCanvas.height = cropW;
    const outCtx = outCanvas.getContext('2d')!;
    outCtx.translate(0, cropW);
    outCtx.rotate(-Math.PI / 2);
    outCtx.drawImage(tmpCanvas, 0, 0);

    onAccept(outCanvas.toDataURL('image/png'));
  };

  return (
    <div ref={modalRef} className="fixed inset-0 z-50 bg-background flex flex-col" style={{ touchAction: 'none' }} role="dialog" aria-modal="true" aria-label="Sign your name">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0 bg-card">
        <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground hover:text-foreground" onClick={onClose}>
          <X className="w-4 h-4" /> Cancel
        </Button>
        <h3 className="text-sm font-bold text-foreground tracking-wide uppercase">Sign Below</h3>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground hover:text-foreground" onClick={clear}>
            <Eraser className="w-4 h-4" /> Clear
          </Button>
          <Button size="sm" className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm" onClick={accept}>
            <Check className="w-4 h-4" /> Accept
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground sm:hidden">
        <RotateCw className="w-3.5 h-3.5" />
        <span>Rotate your phone to landscape for best results</span>
      </div>

      <div ref={containerRef} className="flex-1 relative mx-3 mb-3 rounded-lg border-2 border-dashed border-border">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 cursor-crosshair touch-none"
          aria-label="Signature drawing area"
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
      </div>
    </div>
  );
}
