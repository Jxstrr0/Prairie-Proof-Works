// Turns on offline play (the service worker in sw-template.js) and shows
// a small bar when a new version of the game is ready.
//
// Only in the built game: `npm run dev` skips it, so changes show at once
// while working on the code.

/** The bar under the top bar: "A new version is ready. Reload". */
function showUpdateBar(worker: ServiceWorker): void {
  if (document.querySelector('.update-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<p>A new version of the game is ready.</p>
    <button type="button" class="button" id="update-reload">Reload</button>`;
  document.body.append(bar);
  bar.querySelector('#update-reload')?.addEventListener('click', () => {
    // The game saves as it goes, so reloading loses nothing.
    worker.postMessage('ppw-update');
  });
}

export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // Reload once the new version has taken over (after the Reload tap).
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        // Only offer an update when an older version is already running here.
        const offer = (worker: ServiceWorker | null): void => {
          if (worker && navigator.serviceWorker.controller) showUpdateBar(worker);
        };
        offer(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed') offer(worker);
          });
        });
      })
      .catch(() => {
        // Private mode or blocked: the game still works, just not offline.
      });
  });
}
