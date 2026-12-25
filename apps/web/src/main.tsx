import { render } from 'preact';
import { App } from './App.js';
import './styles/global.css';

async function checkForReleaseUpdate(
  swReg?: ServiceWorkerRegistration
): Promise<void> {
  try {
    const res = await fetch(`./release.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return;
    const data = (await res.json()) as { version?: string };
    if (!data.version || data.version === __APP_VERSION__) return;

    const guardKey = 'moialbum-reloaded-ver';
    if (sessionStorage.getItem(guardKey) === data.version) return;
    sessionStorage.setItem(guardKey, data.version);

    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('moialbum-shell-'))
          .map((k) => caches.delete(k))
      );
    }
    await swReg?.update().catch(() => {});
    window.location.reload();
  } catch {
    // Offline; ignore release check
  }
}

if (import.meta.env.PROD) {
  let swReg: ServiceWorkerRegistration | undefined;
  let reloading = false;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          swReg = reg;
          checkForReleaseUpdate(reg);
        })
        .catch(() => {});
    });
  } else {
    window.addEventListener('load', () => checkForReleaseUpdate());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForReleaseUpdate(swReg);
    }
  });
}

render(<App />, document.getElementById('app')!);
