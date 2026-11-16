/* encontro.me — PWA: registra o service worker e mostra o botão flutuante de instalar. */
(function () {
  'use strict';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  const jaInstalado = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (jaInstalado()) return;

  let deferred = null;
  const wrap = document.createElement('div');
  wrap.className = 'pwa-install';
  wrap.style.display = 'none';
  wrap.innerHTML = '<button class="pwa-btn" type="button"><span class="pwa-ic" aria-hidden="true">⬇</span> Instalar o app</button><button class="pwa-x" type="button" aria-label="Agora não">×</button>';
  document.body.appendChild(wrap);
  const btn = wrap.querySelector('.pwa-btn'), fechar = wrap.querySelector('.pwa-x');

  const dispensado = () => { try { return sessionStorage.getItem('pwaDismiss') === '1'; } catch { return false; } };

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e;
    if (!dispensado()) wrap.style.display = '';
  });

  btn.addEventListener('click', async () => {
    if (!deferred) return;
    wrap.style.display = 'none';
    deferred.prompt();
    try { await deferred.userChoice; } catch {}
    deferred = null;
  });
  fechar.addEventListener('click', () => { wrap.style.display = 'none'; try { sessionStorage.setItem('pwaDismiss', '1'); } catch {} });

  window.addEventListener('appinstalled', () => { wrap.style.display = 'none'; });
})();
