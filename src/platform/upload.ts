import { useCallback, useState } from 'react';
import { saveFile } from './files';

/** Same shape as the old Zite `useUpload()`: `const { upload, isUploading } = useUpload()`. */
export function useUpload() {
  const [isUploading, setUploading] = useState(false);
  const upload = useCallback(async (file: File | Blob, name?: string): Promise<{ url: string; id: string }> => {
    setUploading(true);
    try { return await saveFile(file, name); }
    finally { setUploading(false); }
  }, []);
  return { upload, isUploading };
}

/** Non-hook version for plain functions. */
export const uploadFile = (file: File | Blob, name?: string) => saveFile(file, name);
