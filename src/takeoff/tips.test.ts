/** v6.1.2 (note 42): every Take-Off field and row column must have a hover-help sentence. */
import { describe, it, expect } from 'vitest';
import { KINDS } from './kinds';

describe('hover help covers every Take-Off field', () => {
  it('every kind field and row column has a tip', () => {
    const missing: string[] = [];
    for (const k of KINDS) for (const f of k.fields) {
      for (const x of f.t === 'rows' ? [f, ...f.cols] : [f]) if (!x.tip || x.tip.trim().length < 10) missing.push(`${k.id}.${x.k}`);
    }
    expect(missing).toEqual([]);
  });
});
