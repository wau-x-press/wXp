import { useState, useCallback } from 'react';
import { Upload, Trash2, Eye, Check, X, ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUpload } from '@/platform/upload';
import { AppState, PhotoIdData, PrintSheet } from '../types';
import { toast } from 'sonner';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
  onPrintSheet?: (s: PrintSheet) => void;
}

export default function PhotoIdEditor({ state, onChange, onPrintSheet }: Props) {
  const photoId = state.photoId;
  const setPhotoId = (p: Partial<PhotoIdData>) => onChange({ photoId: { ...photoId, ...p } });
  const { upload, isUploading } = useUpload();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(photoId.selectedPhotoIndex);

  const uploadFiles = useCallback(async (files: File[]) => {
    const newPhotos = [...photoId.photos];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const { url } = await upload(file);
        newPhotos.push(url);
      } catch {
        toast.error(`Failed to upload ${file.name}`);
      }
    }
    setPhotoId({ photos: newPhotos });
  }, [photoId.photos, upload]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    await uploadFiles(Array.from(files));
    e.target.value = '';
  };

  const removePhoto = (idx: number) => {
    const newPhotos = photoId.photos.filter((_, i) => i !== idx);
    // Update slots — clear any that referenced this photo, shift indices down
    const newSlots = photoId.slots.map(s => {
      if (s === null) return null;
      if (s === idx) return null;
      if (s > idx) return s - 1;
      return s;
    });
    if (selectedIdx === idx) setSelectedIdx(null);
    else if (selectedIdx !== null && selectedIdx > idx) setSelectedIdx(selectedIdx - 1);
    setPhotoId({ photos: newPhotos, slots: newSlots, selectedPhotoIndex: null });
  };

  const placeInSlot = (slotIdx: number) => {
    if (selectedIdx === null) {
      // If slot has photo, clear it
      if (photoId.slots[slotIdx] !== null) {
        const newSlots = [...photoId.slots];
        newSlots[slotIdx] = null;
        setPhotoId({ slots: newSlots });
      }
      return;
    }
    const newSlots = [...photoId.slots];
    newSlots[slotIdx] = selectedIdx;
    setPhotoId({ slots: newSlots });
  };

  const fillAll = () => {
    if (selectedIdx === null) return;
    setPhotoId({ slots: Array(9).fill(selectedIdx) });
  };

  const clearAll = () => {
    setPhotoId({ slots: Array(9).fill(null) });
    setSelectedIdx(null);
  };

  const filledCount = photoId.slots.filter(s => s !== null).length;

  return (
    <div className="h-full overflow-auto p-4">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between" data-tour="photo-header">
          <div>
            <h2 className="text-base font-bold text-foreground">Passport Photo Sheet</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Upload photos, place them on a 3×3 A4 grid (35×45mm each), then preview & print</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onPrintSheet?.('photoId')} disabled={filledCount === 0} className="text-xs h-8 gap-1.5">
              <Eye className="w-3.5 h-3.5" /> Preview
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left: Upload & photo library */}
          <div className="space-y-3">
            <UploadSection
              photos={photoId.photos}
              selectedIdx={selectedIdx}
              isUploading={isUploading}
              onUpload={handleUpload}
              onDropFiles={uploadFiles}
              onSelect={setSelectedIdx}
              onRemove={removePhoto}
            />
          </div>

          {/* Right: A4 Grid Preview */}
          <div className="space-y-3">
            <GridSection
              slots={photoId.slots}
              photos={photoId.photos}
              selectedIdx={selectedIdx}
              onPlaceInSlot={placeInSlot}
              onFillAll={fillAll}
              onClearAll={clearAll}
              filledCount={filledCount}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- Upload & Photo Library ---- */
function UploadSection({ photos, selectedIdx, isUploading, onUpload, onDropFiles, onSelect, onRemove }: {
  photos: string[];
  selectedIdx: number | null;
  isUploading: boolean;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDropFiles: (files: File[]) => void;
  onSelect: (idx: number | null) => void;
  onRemove: (idx: number) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useState({ current: 0 })[0];

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    dragCounter.current++;
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current <= 0) { setIsDragging(false); dragCounter.current = 0; }
  };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    setIsDragging(false); dragCounter.current = 0;
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
    if (files.length > 0) onDropFiles(files);
  };

  return (
    <div
      data-tour="photo-upload" className={`bg-card border rounded-xl p-4 space-y-3 transition-colors ${isDragging ? 'border-primary border-2 bg-primary/5' : 'border-border'}`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Photos</h3>
        <label className={`cursor-pointer ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}>
          <span className="inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
            <Upload className="w-3.5 h-3.5" />
            {isUploading ? 'Uploading…' : 'Upload'}
          </span>
          <input type="file" accept="image/*" multiple onChange={onUpload} className="hidden" disabled={isUploading} />
        </label>
      </div>

      {isDragging ? (
        <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-primary rounded-lg bg-primary/5 text-primary">
          <Upload className="w-8 h-8 mb-2 animate-bounce" />
          <p className="text-xs font-semibold">Drop photos here</p>
        </div>
      ) : photos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
          <ImageIcon className="w-10 h-10 mb-2 opacity-40" />
          <p className="text-xs">No photos uploaded yet</p>
          <p className="text-[10px] mt-1">Upload or drag & drop passport photos</p>
        </div>
      ) : (
        <>
          <p className="text-[10px] text-muted-foreground">
            {selectedIdx !== null
              ? '✓ Photo selected — click a slot on the grid to place it'
              : 'Click a photo to select it, then click a grid slot'}
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {photos.map((url, idx) => (
              <PhotoThumb
                key={idx}
                url={url}
                isSelected={selectedIdx === idx}
                onSelect={() => onSelect(selectedIdx === idx ? null : idx)}
                onRemove={() => onRemove(idx)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PhotoThumb({ url, isSelected, onSelect, onRemove }: {
  url: string; isSelected: boolean; onSelect: () => void; onRemove: () => void;
}) {
  return (
    <div className="relative group">
      <button
        onClick={onSelect}
        className={`w-full aspect-[35/45] rounded-lg overflow-hidden border-2 transition-all ${isSelected ? 'border-primary ring-2 ring-primary/30 shadow-md' : 'border-border hover:border-primary/50'}`}
      >
        <img src={url} alt="Photo" className="w-full h-full object-cover" />
        {isSelected && (
          <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
            <Check className="w-5 h-5 text-primary-foreground drop-shadow" />
          </div>
        )}
      </button>
      <button aria-label="Remove photo"
        onClick={onRemove}
        className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shadow"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

/* ---- Grid Section ---- */
function GridSection({ slots, photos, selectedIdx, onPlaceInSlot, onFillAll, onClearAll, filledCount }: {
  slots: (number | null)[];
  photos: string[];
  selectedIdx: number | null;
  onPlaceInSlot: (idx: number) => void;
  onFillAll: () => void;
  onClearAll: () => void;
  filledCount: number;
}) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 space-y-3" data-tour="photo-grid">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">A4 Layout ({filledCount}/9)</h3>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" className="text-[10px] h-7 px-2" onClick={onFillAll} disabled={selectedIdx === null}>
            Fill All
          </Button>
          <Button variant="ghost" size="sm" className="text-[10px] h-7 px-2 text-muted-foreground" onClick={onClearAll} disabled={filledCount === 0}>
            <Trash2 className="w-3 h-3 mr-1" /> Clear
          </Button>
        </div>
      </div>

      {/* A4 paper preview */}
      <div className="bg-white border border-gray-300 rounded-lg shadow-sm mx-auto" style={{ width: '100%', maxWidth: '320px', aspectRatio: '210/297' }}>
        <div className="w-full h-full flex items-center justify-center p-3">
          <div className="grid grid-cols-3 gap-2 w-full" style={{ maxWidth: '280px' }}>
            {slots.map((photoIdx, slotIdx) => (
              <SlotCell
                key={slotIdx}
                slotIdx={slotIdx}
                photoUrl={photoIdx !== null ? photos[photoIdx] : null}
                isTarget={selectedIdx !== null}
                onClick={() => onPlaceInSlot(slotIdx)}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="text-[10px] text-center text-muted-foreground">
        {selectedIdx !== null ? 'Click a slot to place the selected photo' : filledCount > 0 ? 'Click a filled slot to clear it' : 'Select a photo first, then click slots'}
      </p>
    </div>
  );
}

function SlotCell({ slotIdx, photoUrl, isTarget, onClick }: {
  slotIdx: number; photoUrl: string | null; isTarget: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`aspect-[35/45] rounded border transition-all flex items-center justify-center overflow-hidden
        ${photoUrl
          ? 'border-border hover:border-primary/60'
          : isTarget
            ? 'border-dashed border-primary/60 bg-primary/5 hover:bg-primary/10 hover:border-primary'
            : 'border-dashed border-border bg-muted/30 hover:bg-muted/50'
        }`}
    >
      {photoUrl ? (
        <img src={photoUrl} alt={`Slot ${slotIdx + 1}`} className="w-full h-full object-cover" />
      ) : (
        <span className="text-[9px] font-medium text-muted-foreground">{slotIdx + 1}</span>
      )}
    </button>
  );
}
