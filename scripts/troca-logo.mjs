import fs from 'node:fs';
const laçoAuth = '<svg viewBox="0 0 64 48" width="40" height="30"><path d="M2 28 H22 M40 26 a16 16 0 1 0 -3 9.6 M24 26 H56" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="brand-word">encontro<span class="dot">.</span>me</span>';
const laçoApp = '<svg viewBox="0 0 64 48" width="30" height="22" style="color:#fff"><path d="M2 28 H22 M40 26 a16 16 0 1 0 -3 9.6 M24 26 H56" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>\n  <span class="brand-word">encontro<span class="dot">.</span>me</span>';
const pwaMeta = '<link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#4A15BD"><link rel="apple-touch-icon" href="/img/icon-192.png">';
const ancoraFav = '<link rel="icon" href="/favicon.svg" type="image/svg+xml">';

function edita(arq, {authBrand, appBrand, addPwaJs}) {
  let s = fs.readFileSync(arq, 'utf8'); let n = 0;
  if (authBrand && s.includes(laçoAuth)) { s = s.replace(laçoAuth, '<img src="/img/logo.svg" alt="encontro.me" class="auth-logo">'); n++; }
  if (appBrand && s.includes(laçoApp)) { s = s.replace(laçoApp, '<img src="/img/logo-white.svg" alt="encontro.me" class="app-logo">'); n++; }
  if (s.includes(ancoraFav) && !s.includes('rel="manifest"')) { s = s.replace(ancoraFav, ancoraFav + '\n' + pwaMeta); n++; }
  if (addPwaJs && !s.includes('/js/pwa.js')) { s = s.replace('</body>', '<script defer src="/js/pwa.js"></script>\n</body>'); n++; }
  fs.writeFileSync(arq, s);
  console.log(arq.split('/').pop(), '→', n, 'alterações');
}
edita('public/entrar.html', { authBrand: true, addPwaJs: true });
edita('public/cadastro.html', { authBrand: true, addPwaJs: true });
edita('public/painel.html', { appBrand: true });
edita('public/admin.html', { appBrand: true });
edita('public/superadmin.html', { appBrand: true });
