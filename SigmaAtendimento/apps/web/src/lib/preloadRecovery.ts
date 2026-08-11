const PRELOAD_RELOAD_KEY = 'sigma:preload-reload-at';
const PRELOAD_RELOAD_WINDOW_MS = 30_000;

export function shouldReloadAfterPreloadError(storage: Pick<Storage, 'getItem' | 'setItem'>, now: number) {
    const lastReloadAt = Number(storage.getItem(PRELOAD_RELOAD_KEY) || 0);

    if (Number.isFinite(lastReloadAt) && now - lastReloadAt < PRELOAD_RELOAD_WINDOW_MS) {
        return false;
    }

    storage.setItem(PRELOAD_RELOAD_KEY, String(now));
    return true;
}

export function installPreloadRecovery() {
    const handlePreloadError = (event: Event) => {
        let shouldReload = false;

        try {
            shouldReload = shouldReloadAfterPreloadError(window.sessionStorage, Date.now());
        } catch {
            // If sessionStorage is unavailable, let React surface the error boundary.
        }

        if (!shouldReload) return;

        event.preventDefault();
        window.location.reload();
    };

    window.addEventListener('vite:preloadError', handlePreloadError);
    return () => window.removeEventListener('vite:preloadError', handlePreloadError);
}
