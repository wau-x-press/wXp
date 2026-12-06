// Phone only: "View" shows things the way the computer does (compact rows, document previews);
// "Edit" turns the page into big tap-friendly cards. Remembered on this device.
import { useEffect, useState } from 'react';
import { kv } from '../platform/kv';

export type PhoneMode = 'view' | 'edit';
const KEY = 'wxp_phone_mode_v1';
const EVT = 'wxp:phone-mode';

export const getPhoneMode = (): PhoneMode => (kv.getItem(KEY) === 'view' ? 'view' : 'edit');
export function setPhoneMode(m: PhoneMode) { kv.setItem(KEY, m); window.dispatchEvent(new CustomEvent(EVT, { detail: m })); }
export function usePhoneMode(): [PhoneMode, (m: PhoneMode) => void] {
  const [m, setM] = useState<PhoneMode>(getPhoneMode);
  useEffect(() => { const h = () => setM(getPhoneMode()); window.addEventListener(EVT, h); return () => window.removeEventListener(EVT, h); }, []);
  return [m, setPhoneMode];
}
