/* encontro.me — núcleo compartilhado dos painéis (membro/admin/superadmin). */
(function () {
  'use strict';
  const token = () => { try { return localStorage.getItem('enc_token') || ''; } catch { return ''; } };
  const logout = () => { try { localStorage.removeItem('enc_token'); } catch {} location.href = '/entrar'; };
  async function api(url, opt = {}) {
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: 'Bearer ' + token() } : {}), ...(opt.headers || {}) }, ...opt });
    if (r.status === 401) { logout(); throw { erro: 'Sessão expirada' }; }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw d; return d;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  let toastEl;
  function toast(msg, err) { if (!toastEl) { toastEl = el('div', 'toast'); document.body.appendChild(toastEl); } toastEl.className = 'toast' + (err ? ' err' : ''); toastEl.textContent = msg; requestAnimationFrame(() => toastEl.classList.add('show')); clearTimeout(toast._t); toast._t = setTimeout(() => toastEl.classList.remove('show'), 2600); }

  /* modal reutilizável: openModal(titulo, htmlCorpo, onSave) */
  function modal() {
    let bg = document.querySelector('.modal-bg');
    if (!bg) { bg = el('div', 'modal-bg', '<div class="modal"><h3></h3><div class="mbody"></div><div class="foot"><button class="b ghost" data-x>Cancelar</button><button class="b" data-ok>Salvar</button></div></div>'); document.body.appendChild(bg); bg.addEventListener('click', e => { if (e.target === bg || e.target.hasAttribute('data-x')) close(); }); }
    const titEl = bg.querySelector('h3'), body = bg.querySelector('.mbody'), ok = bg.querySelector('[data-ok]');
    function close() { bg.classList.remove('show'); }
    function open(titulo, htmlCorpo, onSave, okLabel) { titEl.textContent = titulo; body.innerHTML = htmlCorpo; ok.textContent = okLabel || 'Salvar'; ok.style.display = onSave ? '' : 'none'; const h = async () => { try { ok.disabled = true; await onSave(body); close(); } catch (e) { toast(e.erro || 'Erro ao salvar', true); } finally { ok.disabled = false; } }; ok.onclick = onSave ? h : null; bg.classList.add('show'); const f = body.querySelector('input,textarea,select'); if (f) f.focus(); }
    return { open, close, body };
  }
  const M = modal();
  /* lê os campos [name] dentro de um container */
  const campos = c => { const o = {}; c.querySelectorAll('[name]').forEach(i => { o[i.name] = i.type === 'checkbox' ? (i.checked ? 1 : 0) : i.value; }); return o; };

  async function confirmar(msg, onYes) { M.open('Confirmar', `<p>${esc(msg)}</p>`, async () => { await onYes(); }, 'Confirmar'); }

  const pausar = () => new Promise(() => {}); // interrompe o fluxo enquanto a página redireciona
  async function guard(papeis) {
    if (!token()) { location.href = '/entrar'; return pausar(); }
    let me; try { me = await api('/api/auth/me'); } catch { location.href = '/entrar'; return pausar(); }
    if (papeis && !papeis.includes(me.papel)) { location.href = me.papel === 'membro' ? '/painel' : (me.papel === 'admin' ? '/admin' : '/superadmin'); return pausar(); }
    return me;
  }

  /* navegação por abas (sidebar + .view) */
  function tabs(onChange) {
    const links = [...document.querySelectorAll('.app-side a[data-view]')];
    const views = [...document.querySelectorAll('.view')];
    function show(id) {
      links.forEach(a => a.classList.toggle('active', a.dataset.view === id));
      views.forEach(v => v.classList.toggle('on', v.id === 'view-' + id));
      location.hash = id; if (onChange) onChange(id);
    }
    links.forEach(a => a.addEventListener('click', e => { e.preventDefault(); show(a.dataset.view); }));
    show((location.hash || '').slice(1) || (links[0] && links[0].dataset.view));
    return { show };
  }

  const badge = (txt, tipo) => `<span class="badge ${tipo || 'info'}">${esc(txt)}</span>`;

  /* ---------- notificações (sino no topo) ---------- */
  const ICONE = { membro: '👥', lead: '📨', moderacao: '🛡️', aprovacao: '💜', info: '🔔' };
  function quando(iso) { if (!iso) return ''; const t = Date.parse(String(iso).replace(' ', 'T') + 'Z'); if (!t) return ''; const s = (Date.now() - t) / 1000; if (s < 90) return 'agora'; if (s < 3600) return 'há ' + Math.round(s / 60) + ' min'; if (s < 86400) return 'há ' + Math.round(s / 3600) + ' h'; const d = Math.round(s / 86400); return d === 1 ? 'ontem' : 'há ' + d + ' dias'; }
  function initNotificacoes() {
    const top = document.querySelector('.app-top'); if (!top) return;
    const wrap = el('div', 'notif-wrap');
    wrap.innerHTML = `<button class="notif-bell" id="notifBell" aria-label="Notificações">🔔<span class="notif-dot" id="notifDot" hidden></span></button>
      <div class="notif-pop" id="notifPop" hidden><div class="notif-head"><b>Notificações</b><button id="notifLer">Marcar todas lidas</button></div><div class="notif-list" id="notifList"></div></div>`;
    const spacer = top.querySelector('.spacer'); if (spacer) spacer.after(wrap); else top.appendChild(wrap);
    const bell = wrap.querySelector('#notifBell'), pop = wrap.querySelector('#notifPop'), dot = wrap.querySelector('#notifDot'), list = wrap.querySelector('#notifList');
    async function carregar() {
      let d; try { d = await api('/api/notificacoes'); } catch { return; }
      if (d.nao_lidas > 0) { dot.hidden = false; dot.textContent = d.nao_lidas > 9 ? '9+' : d.nao_lidas; } else dot.hidden = true;
      list.innerHTML = d.lista.length ? '' : '<p class="notif-empty">Nenhuma notificação ainda.</p>';
      d.lista.forEach(n => {
        const item = el(n.link ? 'a' : 'div', 'notif-item' + (n.lida ? '' : ' nova'));
        if (n.link) item.href = n.link;
        item.innerHTML = `<span class="ni-ic">${ICONE[n.tipo] || '🔔'}</span><span class="ni-tx">${esc(n.texto)}<small>${quando(n.criado_em)}</small></span>`;
        item.addEventListener('click', () => { if (!n.lida) api('/api/notificacoes/ler/' + n.id, { method: 'POST', body: '{}' }).catch(() => {}); });
        list.appendChild(item);
      });
    }
    bell.addEventListener('click', e => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) carregar(); });
    document.addEventListener('click', e => { if (!wrap.contains(e.target)) pop.hidden = true; });
    wrap.querySelector('#notifLer').addEventListener('click', async e => { e.stopPropagation(); try { await api('/api/notificacoes/ler', { method: 'POST', body: '{}' }); carregar(); } catch {} });
    carregar();
    setInterval(carregar, 45000);
  }

  window.A = { token, logout, api, esc, el, toast, modal: M, campos, confirmar, guard, tabs, badge, initNotificacoes };
  /* auto-inicia o sino nas páginas de painel (depois que o token já está no storage) */
  if (document.querySelector('.app-top') && token()) setTimeout(initNotificacoes, 300);
})();
