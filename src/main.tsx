import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ErrorBoundary } from 'react-error-boundary';
import { kvReady } from './platform/kv';
import { registerServiceWorker } from './platform/updates';
import UpdateBanner from './components/UpdateBanner';
import RescueImagesDialog from './components/RescueImagesDialog';
import ProjectsFolderDialog from './components/ProjectsFolderDialog';
import PasswordGate from './components/PasswordGate';
import { isUnlocked } from './platform/gate';
import { flushNow } from './platform/kv';
import { getDesktop } from './platform/electron';
import { applyLook } from './lib/look';

function ErrorFallback({ error }: { error: Error }) {
  return (
    <div className="fixed inset-0 grid place-items-center p-4">
      <div className="w-full max-w-xl rounded border-t-4 border-t-red-500 bg-white p-4 shadow-lg text-gray-900">
        <h3 className="mb-2 font-medium">wXp hit a problem</h3>
        <p className="mb-3 text-sm text-gray-600">Your data is stored on this device and has not been touched. Reload to continue; if it keeps happening, tell me the message below.</p>
        <pre className="overflow-auto rounded border-l-4 border-red-500 bg-red-50 p-3 font-mono text-xs text-red-900">{error.message}</pre>
        <button type="button" onClick={() => location.reload()} className="mt-3 rounded border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100">Reload</button>
      </div>
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);

// Load everything from IndexedDB into memory BEFORE the first render, so all the (synchronous)
// storage code in the app sees a complete workspace. Then import App, which reads it at module/initial-state time.
function openApp() {
  kvReady.then(async () => {
    applyLook();
    const { default: App } = await import('./App');
    root.render(
      <StrictMode>
        <ErrorBoundary fallbackRender={p => <ErrorFallback error={p.error} />}>
          <UpdateBanner />
          <RescueImagesDialog />
          <ProjectsFolderDialog />
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  });
}
// Password first, on every build (web, .exe, .apk): nothing of the app is shown until it is right.
if (isUnlocked()) openApp(); else root.render(<PasswordGate onUnlock={openApp} />);
getDesktop()?.onFlushRequest(flushNow);
registerServiceWorker();
