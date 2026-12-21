let deferredInstall = null;
let installing = false;
let installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstall = event;
});
window.addEventListener('appinstalled', () => {
  installed = true;
  deferredInstall = null;
  const dialog = document.getElementById('install-help');
  if (dialog.open) dialog.close();
});
function showInstallHelp() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosChrome = ios && /CriOS/i.test(ua);
  const android = /Android/i.test(ua);
  const safari = /Macintosh.*Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
  const steps = installed ? 'You’re already using Split as an app.' :
    iosChrome ? 'In Chrome, tap Share next to the address bar, choose Add to Home Screen, then tap Add.' :
    ios ? 'In Safari, open Share, then tap Add to Home Screen. Turn on Open as Web App if shown, then tap Add.' :
    android ? 'Open the browser menu, then tap Install app or Add to Home screen.' :
    safari ? 'In Safari, choose File → Add to Dock.' :
    'Look for the install icon in the address bar, or open your browser menu and choose Install app. If your browser doesn’t offer it, try Chrome or Edge.';
  const dialog = document.getElementById('install-help');
  document.getElementById('install-steps').textContent = steps;
  if (!dialog.open) dialog.showModal();
}
document.addEventListener('click', async event => {
  if (!event.target.closest('#install-split') || installing) return;
  if (installed || !deferredInstall) { showInstallHelp(); return; }
  const prompt = deferredInstall;
  deferredInstall = null;
  installing = true;
  try { await prompt.prompt(); }
  catch { showInstallHelp(); }
  finally { installing = false; }
});
