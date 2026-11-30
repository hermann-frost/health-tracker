/** Registers the service worker (offline support) in production builds. */
export function registerServiceWorker(canReload: () => boolean): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  // A new version took over: reload once so the page and its cached files match.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded && canReload()) {
      reloaded = true;
      location.reload();
    }
  });
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}

export function isServiceWorkerActive(): boolean {
  return Boolean(navigator.serviceWorker?.controller);
}

export async function checkForUpdate(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.update();
  } catch {
    // offline or unsupported: nothing to do
  }
}
