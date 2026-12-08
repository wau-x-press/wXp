// Reset view (v6.0) — Caleb's "one button refits everything": every window back to its default
// place and size, extra page windows / Prices / Notes / Calc closed, split view closed, fold panels
// back to how they start, open dialogs closed, zoom back to 100 % and every page scrolled to the
// top. Look settings and data are never touched. Button in the header and the dock, Ctrl+Alt+0.
import { zoomReset } from './useViewport';
import { resetFolds } from './panelFold';

export const RESET_VIEW_EVENT = 'wxp:reset-view';

export function resetView() {
  // Close open dialogs, menus and sheets (they all close on Escape)
  for (let i = 0; i < 3; i++) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  (document.activeElement as HTMLElement | null)?.blur?.();
  // Windows, split view, column / panel widths
  window.dispatchEvent(new Event('wxp:reset-layout'));
  // Notes, Calc and anything else App keeps open
  window.dispatchEvent(new Event(RESET_VIEW_EVENT));
  resetFolds();
  zoomReset();
  requestAnimationFrame(() => {
    document.querySelectorAll<HTMLElement>('main *').forEach(el => { if (el.scrollTop > 0) el.scrollTop = 0; if (el.scrollLeft > 0) el.scrollLeft = 0; });
  });
}
