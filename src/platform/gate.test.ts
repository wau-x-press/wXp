// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { checkPassword, GATE } from './gate';
import fs from 'node:fs';

// The real password is never stored in the repository. Run with WXP_TEST_PASSWORD=<password> to check it.
const PW = process.env.WXP_TEST_PASSWORD;

describe('start-up password', () => {
  it('rejects wrong passwords', async () => {
    for (const bad of ['', 'password', '12345', 'wxp']) expect(await checkPassword(bad)).toBe(false);
  });
  it.skipIf(!PW)('accepts the real password and nothing close to it', async () => {
    expect(await checkPassword(PW!)).toBe(true);
    for (const near of [PW!.slice(0, -1), PW!.toUpperCase() + 'x', PW! + ' ', ' ' + PW!]) expect(await checkPassword(near)).toBe(false);
  });
  it.skipIf(!PW)('the password itself is not written anywhere in the source', () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
    expect(walk('src').filter(f => fs.readFileSync(f, 'utf8').includes(PW!))).toEqual([]);
    expect(GATE.hash).not.toContain(PW!);
  });
});
