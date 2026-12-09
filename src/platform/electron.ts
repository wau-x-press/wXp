/**
 * The desktop (.exe) bridge. `window.wxpDesktop` exists only inside the Electron shell (electron/preload.cjs);
 * in the browser and the Android app it is undefined and every screen behaves exactly as before.
 */
export interface DesktopUpdateStatus {
  state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'manual' | 'unsupported' | 'error';
  current?: string; version?: string; percent?: number; url?: string; message?: string;
}
export interface DesktopEntry { name: string; kind: 'file' | 'directory'; size: number; mtimeMs: number }
export interface WxpDesktop {
  isDesktop: true;
  platform: string;
  info(): Promise<{ version: string; packaged: boolean; installed: boolean; platform: string; userData: string; channel?: 'stable' | 'beta'; betaBuild?: string }>;
  /** Restart in Beta mode (the test version, own storage) or back in the normal app. Older shells lack it. */
  switchChannel?(to: 'stable' | 'beta'): Promise<{ ok: boolean; cancelled?: boolean; message?: string }>;
  openExternal(url: string): Promise<boolean>;
  workspace: { get(): Promise<string | null>; choose(): Promise<string | null>; forget(): Promise<boolean> };
  fs: {
    stat(p: string): Promise<{ kind: 'file' | 'directory'; size: number; mtimeMs: number } | null>;
    list(p: string): Promise<DesktopEntry[]>;
    read(p: string): Promise<{ data: Uint8Array; mtimeMs: number }>;
    write(p: string, data: Uint8Array): Promise<boolean>;
    mkdir(p: string): Promise<boolean>;
    remove(p: string, recursive?: boolean): Promise<boolean>;
    pickFolder(): Promise<string | null>;
  };
  /** The shell asks for the last edit to be saved before the window closes or an update restarts the app. */
  onFlushRequest(cb: () => Promise<void> | void): void;
  printToPDF(o: { html: string; widthMm: number; heightMm: number }): Promise<Uint8Array>;
  updater: {
    status(): Promise<DesktopUpdateStatus>; check(): Promise<DesktopUpdateStatus>; install(): Promise<boolean>;
    onStatus(cb: (s: DesktopUpdateStatus) => void): () => void;
  };
}

export const getDesktop = (): WxpDesktop | undefined => (typeof window === 'undefined' ? undefined : (window as any).wxpDesktop);
export const isDesktop = () => !!getDesktop();
