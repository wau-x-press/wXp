import { z } from 'zod';
import { blobForUrl } from '../files';
import { PDFDocument } from 'pdf-lib';


export async function countPdfPages(input: any): Promise<any> {
    // A part that can't be read returns 0 so the app falls back to its on-screen page estimate.
    const counts = await Promise.all(input.parts.map(async p => {
      try {
        let bytes: Uint8Array | null = null;
        if (p.base64) bytes = Uint8Array.from(atob(p.base64), c => c.charCodeAt(0));
        else if (p.url) {
          const blob = await blobForUrl(p.url);
          if (!blob) return 0;
          bytes = new Uint8Array(await blob.arrayBuffer());
        }
        if (!bytes) return 0;
        return (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
      } catch (err) {
        console.error('Page count failed', err);
        return 0;
      }
    }));
    return { counts };
}
