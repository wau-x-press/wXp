/**
 * Start-up password for every wXp build (website, Windows .exe, Android .apk): the same screen, shown before the app opens.
 * The password is never written in the code: only a salted PBKDF2-SHA256 fingerprint is, so reading the source does not reveal it.
 * To change it:  node scripts/make-gate.mjs "new password"   and paste the three values it prints below.
 *
 * Honest limits: this keeps casual visitors out. It does not encrypt the data stored on a device, and anyone able to edit the
 * app's own files could remove the screen. Keep private information out of the code and out of public releases (see docs).
 */
export const GATE = {
  salt: '1ccd2a553f03d524efd029394e55e561',
  hash: '25d5390a1174f0408ceb7cfabfd0c3b5a7ec7ff536f3cfc48d7b65e665486f8e',
  iterations: 210000,
};

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => new Uint8Array(h.match(/../g)!.map(x => parseInt(x, 16)));

export async function fingerprint(password: string, saltHex = GATE.salt, iterations = GATE.iterations): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations }, key, 256));
}

export async function checkPassword(password: string): Promise<boolean> {
  try {
    const got = await fingerprint(password);
    let diff = got.length ^ GATE.hash.length; // constant-time style compare
    for (let i = 0; i < GATE.hash.length; i++) diff |= (got.charCodeAt(i) || 0) ^ GATE.hash.charCodeAt(i);
    return diff === 0;
  } catch { return false; }
}

const FLAG = 'wxp-unlocked';
/** Stays unlocked across reloads of the same window; closing the app/tab locks it again. */
export const isUnlocked = () => { try { return sessionStorage.getItem(FLAG) === '1'; } catch { return false; } };
export const markUnlocked = () => { try { sessionStorage.setItem(FLAG, '1'); } catch { /* ignore */ } };
