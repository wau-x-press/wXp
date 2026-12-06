import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { kv, kvReady } from './kv';
import { scanRemoteImages, rescueRemoteImages, rescueFromFiles } from './rescueImages';
import { getFile } from './files';

const A = 'https://uploads.zite.com/org/zite-uploads/x/sig-1.png';
const B = 'https://uploads.zite.com/org/zite-uploads/x/gone.png';

describe('rescue Zite images', () => {
  it('copies reachable images, rewrites every reference, leaves dead links alone', async () => {
    await kvReady;
    kv.setItem('wxp_session_v3a', JSON.stringify({ sig: A, again: A, dead: B, other: 'https://example.com/a.png' }));
    kv.setItem('wxp_projects_v3a', JSON.stringify([{ state: { sig: A } }]));
    expect(scanRemoteImages().sort()).toEqual([A, B].sort());
    const fake = (async (u: string) => u === A ? new Response('PNGDATA', { headers: { 'content-type': 'image/png' } }) : new Response('no', { status: 404 })) as any;
    const r = await rescueRemoteImages(undefined, fake);
    expect(r.saved).toBe(1); expect(r.failed.length).toBe(1); expect(r.rewrittenKeys).toBe(2);
    const s = JSON.parse(kv.getItem('wxp_session_v3a')!);
    expect(s.sig).toMatch(/^wxp-files\//); expect(s.again).toBe(s.sig); expect(s.dead).toBe(B); expect(s.other).toContain('example.com');
    expect(JSON.parse(kv.getItem('wxp_projects_v3a')!)[0].state.sig).toBe(s.sig);
    expect((await getFile(s.sig.replace('wxp-files/', '')))?.size).toBe(7);
  });

  it('matches hand-saved files by saved name or original name', async () => {
    const S1 = 'https://uploads.zite.com/o/z/AbC123_spacely-ai-standard-1_2.jpg';
    const S2 = 'https://uploads.zite.com/o/z/Qwe456_105517.jpg';
    kv.setItem('wxp_session_v3a', JSON.stringify({ a: S1, b: S2, c: S1 }));
    const r = await rescueFromFiles([
      new File(['x'], 'AbC123_spacely-ai-standard-1_2 (1).jpg', { type: 'image/jpeg' }), // " (1)" added by browser
      new File(['y'], '105517.jpg', { type: 'image/jpeg' }),                              // original name
      new File(['z'], 'random.jpg', { type: 'image/jpeg' }),
    ]);
    expect(r.matched).toBe(2); expect(r.unmatched).toEqual(['random.jpg']);
    const s = JSON.parse(kv.getItem('wxp_session_v3a')!);
    expect(s.a).toMatch(/^wxp-files\//); expect(s.c).toBe(s.a); expect(s.b).toMatch(/^wxp-files\//); expect(scanRemoteImages()).toEqual([]);
  });
});
