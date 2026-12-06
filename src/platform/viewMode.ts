// The screen layout (phone / laptop / desktop) belongs to THIS device, never to a project or a save file.
// 'auto' (the default) picks the layout from the screen width and follows rotation/resizing.
import { kv } from './kv';

export type ViewMode = 'desktop' | 'laptop' | 'mobile';
export type ViewChoice = ViewMode | 'auto';
const KEY = 'wxp_view_choice_v1';

export function autoViewMode(width = typeof window !== 'undefined' ? window.innerWidth : 1920): ViewMode {
  if (width < 768) return 'mobile';
  if (width < 1280) return 'laptop';
  return 'desktop';
}
export function getViewChoice(): ViewChoice {
  const v = kv.getItem(KEY);
  return v === 'desktop' || v === 'laptop' || v === 'mobile' ? v : 'auto';
}
export function setViewChoice(c: ViewChoice) { kv.setItem(KEY, c); }
export function resolveViewMode(choice = getViewChoice()): ViewMode { return choice === 'auto' ? autoViewMode() : choice; }
