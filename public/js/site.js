/* encontro.me — interações da landing (agora ligadas à API). */
(function () {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const token = () => { try { return localStorage.getItem('enc_token') || ''; } catch { return ''; } };
  const api = (url, opt = {}) => fetch(url, { headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: 'Bearer ' + token() } : {}), ...(opt.headers || {}) }, ...opt }).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw d; return d; });

  /* 0. animação do logo (GSAP) — sem piscar: desliga a reserva CSS e assume */
  (function animarLogo() {
    const logo = document.querySelector('.brand-logo-link .brand-logo');
    if (!logo) return;
    if (!window.gsap || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { document.documentElement.classList.remove('logo-preanim'); return; }
    document.documentElement.classList.remove('logo-preanim');
    const ls = logo.querySelector('.ls'), sym = logo.querySelectorAll('.ls path'), lw = logo.querySelectorAll('.lw');
    gsap.set(lw, { opacity: 0, y: 16 });
    gsap.set(ls, { opacity: 1 });
    // o próprio vetor do "e" se desenha (contorno via stroke-dashoffset) e depois preenche — vetor intacto
    sym.forEach(p => { const len = p.getTotalLength(); gsap.set(p, { fillOpacity: 0, stroke: '#401970', strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round', strokeDasharray: len, strokeDashoffset: len }); });
    const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
    tl.to(sym, { strokeDashoffset: 0, duration: 0.95, ease: 'power1.inOut', stagger: 0.12 })
      .to(sym, { fillOpacity: 1, duration: 0.3 }, '-=0.1')
      .to(sym, { strokeWidth: 0, duration: 0.3 }, '<')
      .to(lw, { opacity: 1, y: 0, duration: 0.5, stagger: 0.035 }, '-=0.1');
    const link = logo.closest('a');
    if (link) link.addEventListener('mouseenter', () => gsap.fromTo(ls, { rotate: 0 }, { rotate: 8, duration: 0.2, yoyo: true, repeat: 1, transformOrigin: '50% 50%', ease: 'power1.inOut' }));
  })();

  /* 0b. animação dos títulos principais (GSAP + ScrollTrigger) */
  (function animarTitulos() {
    const html = document.documentElement;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.gsap) { html.classList.remove('anim-on'); return; }
    const temST = !!window.ScrollTrigger;
    if (temST) gsap.registerPlugin(ScrollTrigger);
    const reveal = (alvos, opts = {}) => {
      alvos = [...(alvos || [])]; if (!alvos.length) return;
      const cfg = { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.1, overwrite: 'auto' };
      if (opts.scroll && temST) cfg.scrollTrigger = { trigger: opts.scroll, start: 'top 85%', once: true };
      else cfg.delay = opts.delay || 0;
      gsap.to(alvos, cfg);
    };
    const hero = document.querySelector('.hero-copy'); if (hero) reveal(hero.children, { delay: 0.15 });
    const lh = document.querySelector('.lugar-hero .container'); if (lh) reveal(lh.children, { delay: 0.1 });
    const ah = document.querySelector('.agendar-head'); if (ah) reveal([ah], { delay: 0.1 });
    // h2: fatia em palavras (mantém elementos inline, ex. .hl-peach, como unidade)
    const prepararH2 = h2 => {
      if (h2.dataset.h2split) return [...h2.querySelectorAll('.h2wi')];
      h2.dataset.h2split = '1';
      const nos = [...h2.childNodes], alvos = []; h2.textContent = '';
      const envolver = conteudo => { const m = document.createElement('span'); m.className = 'h2w'; const i = document.createElement('span'); i.className = 'h2wi'; (typeof conteudo === 'string') ? (i.textContent = conteudo) : i.appendChild(conteudo); m.appendChild(i); h2.appendChild(m); alvos.push(i); };
      nos.forEach(n => {
        if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach(tok => { if (!tok) return; tok.trim() ? envolver(tok) : h2.appendChild(document.createTextNode(' ')); });
        else if (n.nodeType === 1) envolver(n);
      });
      return alvos;
    };
    const animaH2 = (h2, trigger) => {
      h2.style.opacity = '1'; h2.style.transform = 'none';
      const alvos = prepararH2(h2); if (!alvos.length) return;
      const cfg = { yPercent: 115, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.07 };
      if (temST) cfg.scrollTrigger = { trigger: trigger || h2, start: 'top 85%', once: true }; else cfg.delay = 0.15;
      gsap.from(alvos, cfg);
    };
    // section-heads e CTA: eyebrow/lead com fade; o h2 com o reveal em máscara
    document.querySelectorAll('.section-head').forEach(h => { reveal([...h.children].filter(c => c.tagName !== 'H2'), { scroll: h }); const h2 = h.querySelector('h2'); if (h2) animaH2(h2, h); });
    const cta = document.querySelector('.cta-inner'); if (cta) { reveal([...cta.children].filter(c => c.tagName !== 'H2'), { scroll: cta }); const h2 = cta.querySelector('h2'); if (h2) animaH2(h2, cta); }
    // h2 das páginas internas
    document.querySelectorAll('.lugar-main h2, .lugar-events h2').forEach(h2 => animaH2(h2, h2));
    // rede de segurança: se o rAF ficou pausado (aba em 2º plano) e o conteúdo acima da dobra seguiu escondido, revela
    setTimeout(() => {
      document.querySelectorAll('.hero-copy > *, .lugar-hero .container > *, .agendar-head, .brand-logo-link .ls, .brand-logo-link .lw').forEach(el => {
        if (getComputedStyle(el).opacity === '0') { gsap.set(el, { opacity: 1, y: 0, scale: 1, clearProps: 'strokeDasharray,strokeDashoffset' }); }
      });
      const cheio = document.querySelector('.brand-logo-link .ls path'); if (cheio && getComputedStyle(cheio).fillOpacity === '0') gsap.set('.brand-logo-link .ls path', { fillOpacity: 1, strokeWidth: 0 });
    }, 2600);
  })();

  /* 0c. hero — palavra que alterna (typewriter, estilo planu) */
  (function heroTyping() {
    const alvo = document.getElementById('heroTyping');
    const palavras = (window.__ENC && window.__ENC.palavras) || [];
    if (!alvo || palavras.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { alvo.textContent = palavras[0]; return; }
    alvo.classList.add('typing-on');
    let w = 0, c = 0, apagando = false;
    alvo.textContent = '';
    function passo() {
      const palavra = palavras[w];
      alvo.textContent = palavra.substring(0, c);
      if (!apagando && c < palavra.length) { c++; setTimeout(passo, 95); }
      else if (apagando && c > 0) { c--; setTimeout(passo, 55); }
      else if (!apagando) { apagando = true; setTimeout(passo, 1500); }
      else { apagando = false; w = (w + 1) % palavras.length; setTimeout(passo, 280); }
    }
    setTimeout(passo, 500);
  })();

  /* 1. header scroll + menu */
  const header = $('.site-header');
  const onScroll = () => header && header.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const toggle = $('#menuToggle'), nav = $('#mainNav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => { const open = nav.classList.toggle('open'); toggle.setAttribute('aria-expanded', open); toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu'); });
    $$('#mainNav a').forEach(a => a.addEventListener('click', () => { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }));
  }

  /* 2. vitrine — loop infinito (duplica os cards servidos) */
  const vTrack = $('#vitrineTrack');
  if (vTrack && vTrack.children.length) { const originais = [...vTrack.children].map(n => n.cloneNode(true)); originais.forEach(n => vTrack.appendChild(n)); }

  /* 3. eventos — confirmar presença */
  const eGrid = $('#eventsGrid');
  if (eGrid) eGrid.addEventListener('click', e => {
    const btn = e.target.closest('.js-confirm'); if (!btn || btn.disabled) return;
    const id = btn.dataset.evento;
    api('/api/public/evento/' + id + '/presenca', { method: 'POST', body: '{}' }).catch(() => {});
    btn.textContent = '✓ Presença confirmada'; btn.classList.remove('btn-primary'); btn.classList.add('btn-ghost'); btn.disabled = true;
  });

  /* 4. feed — curtir + publicar */
  const feedList = $('#feedList');
  if (feedList) feedList.addEventListener('click', e => {
    const btn = e.target.closest('.js-like'); if (!btn) return;
    const id = btn.dataset.post, span = $('span', btn);
    api('/api/public/feed/' + id + '/like', { method: 'POST', body: '{}' }).then(d => {
      if (typeof d.likes === 'number') { span.textContent = d.likes; btn.classList.toggle('liked', d.curtido); }
    }).catch(() => {});
  });
  const fPub = $('#feedPublish'), fIn = $('#feedInput');
  if (fPub && fIn) fPub.addEventListener('click', () => {
    const texto = fIn.value.trim(); if (!texto) return;
    if (!token()) { location.href = '/entrar?r=/%23feed'; return; }
    api('/api/membro/feed', { method: 'POST', body: JSON.stringify({ texto }) }).then(() => location.reload()).catch(err => alert(err.erro || 'Faça login para publicar'));
  });

  /* 5. diretório — filtros (mostra/esconde os cards servidos) */
  const dirFilters = $('#dirFilters'), dirGrid = $('#dirGrid');
  if (dirFilters && dirGrid) dirFilters.addEventListener('click', e => {
    const b = e.target.closest('.filter-btn'); if (!b) return;
    $$('.filter-btn', dirFilters).forEach(x => x.classList.remove('active')); b.classList.add('active');
    const cat = b.dataset.cat;
    $$('.dir-card', dirGrid).forEach(c => { c.style.display = (cat === 'Todas' || c.dataset.cat === cat) ? '' : 'none'; });
  });

  /* 6. contadores */
  function animateCount(node) {
    const target = +node.dataset.target, prefix = node.dataset.prefix || '', suffix = node.dataset.suffix || '', dur = 1600, start = performance.now();
    (function step(now) { const t = Math.min((now - start) / dur, 1), eased = 1 - Math.pow(1 - t, 3); node.textContent = prefix + Math.round(target * eased).toLocaleString('pt-BR') + suffix; if (t < 1) requestAnimationFrame(step); })(performance.now());
  }

  /* 7. mapa das conexões (a partir das conexões reais) */
  const SVGNS = 'http://www.w3.org/2000/svg', XLINK = 'http://www.w3.org/1999/xlink';
  const COLORS = { buy: '#F2A15E', rec: '#C9B8F0', part: '#ffffff' };
  const POS = [{ x: 170, y: 120 }, { x: 460, y: 80 }, { x: 730, y: 150 }, { x: 250, y: 340 }, { x: 560, y: 360 }, { x: 760, y: 330 }];
  function drawMap() {
    const svg = $('#connMap'); if (!svg || svg.dataset.drawn) return; svg.dataset.drawn = '1';
    const conex = (window.__ENC && window.__ENC.conexoes) || [];
    if (!conex.length) return;
    // nós únicos (na ordem em que aparecem), até 6 posições
    const nodes = []; const idx = {};
    const push = (nome, href) => { if (idx[nome] == null && nodes.length < POS.length) { idx[nome] = nodes.length; nodes.push({ nome, href, ...POS[nodes.length] }); } };
    conex.forEach(c => { push(c.de_nome, c.de_href); push(c.para_nome, c.para_href); });
    const links = conex.filter(c => idx[c.de_nome] != null && idx[c.para_nome] != null)
      .map(c => ({ a: nodes[idx[c.de_nome]], b: nodes[idx[c.para_nome]], tipo: c.tipo, rotulo: c.rotulo }));
    const mk = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    links.forEach((lk, i) => {
      const line = mk('line', { x1: lk.a.x, y1: lk.a.y, x2: lk.b.x, y2: lk.b.y, stroke: COLORS[lk.tipo] || '#fff', 'stroke-width': 2.5, 'stroke-linecap': 'round', class: 'map-line', opacity: 0 });
      line.style.transition = 'opacity .5s, stroke-width .4s ease'; svg.appendChild(line); lk.lineEl = line;
      const mx = (lk.a.x + lk.b.x) / 2, my = (lk.a.y + lk.b.y) / 2;
      const lbl = mk('text', { x: mx, y: my - 6, 'text-anchor': 'middle', class: 'map-flow', opacity: 0 }); lbl.style.transition = 'opacity .45s ease'; lbl.textContent = lk.rotulo; svg.appendChild(lbl);
      setTimeout(() => { line.setAttribute('opacity', .9); lbl.setAttribute('opacity', 1); }, 250 * i);
    });
    nodes.forEach((n, i) => {
      const a = mk('a', { class: 'map-node', opacity: 0 }); a.setAttribute('href', n.href || '#'); a.setAttributeNS(XLINK, 'xlink:href', n.href || '#');
      a.appendChild(mk('circle', { cx: n.x, cy: n.y, r: 9, fill: '#fff' }));
      a.appendChild(mk('circle', { cx: n.x, cy: n.y, r: 18, fill: 'rgba(255,255,255,.15)' }));
      const t = mk('text', { x: n.x, y: n.y + 36, 'text-anchor': 'middle', class: 'map-label' }); t.textContent = n.nome; a.appendChild(t);
      svg.appendChild(a); n.lineW = a; setTimeout(() => { a.style.transition = 'opacity .5s'; a.setAttribute('opacity', 1); }, 120 * i);
    });
    // pulso suave nas linhas (sem alterar os rótulos reais)
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && links.length) {
      setInterval(() => { const lk = links[Math.floor(Math.random() * links.length)]; lk.lineEl.setAttribute('stroke-width', 4.5); setTimeout(() => lk.lineEl.setAttribute('stroke-width', 2.5), 500); }, 2000);
    }
  }

  /* 8. observers */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((en, obs) => en.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); obs.unobserve(e.target); } }), { threshold: 0.12 });
    $$('.reveal').forEach(x => io.observe(x));
    const so = new IntersectionObserver((en, obs) => en.forEach(e => { if (e.isIntersecting) { $$('.stat-num', e.target).forEach(animateCount); obs.unobserve(e.target); } }), { threshold: 0.3 });
    const sg = $('#statsGrid'); if (sg) so.observe(sg);
    const mo = new IntersectionObserver((en, obs) => en.forEach(e => { if (e.isIntersecting) { drawMap(); obs.unobserve(e.target); } }), { threshold: 0.2 });
    const ms = $('#mapa'); if (ms) mo.observe(ms);
  } else { $$('.reveal').forEach(x => x.classList.add('in')); $$('.stat-num').forEach(animateCount); drawMap(); }

  /* 9. CTA — lead */
  const form = $('#ctaForm'), note = $('#ctaNote');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const nome = form.nome.value.trim(), empresa = form.empresa.value.trim(), email = form.email.value.trim();
    if (!nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { note.textContent = 'Preencha seu nome e um e-mail válido 💜'; return; }
    api('/api/public/lead', { method: 'POST', body: JSON.stringify({ nome, empresa, email, origem: 'cta' }) })
      .then(() => { note.textContent = `Boas-vindas, ${nome.split(' ')[0]}! Em breve entraremos em contato. ✨`; form.reset(); })
      .catch(() => { note.textContent = 'Não consegui registrar agora. Tente de novo em instantes.'; });
  });

  /* 9b. agendamento (perfil da empreendedora) */
  const AG = window.__AG;
  if (AG && document.getElementById('agendar')) {
    const escH = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const money = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const brd = iso => String(iso).split('-').reverse().join('/');
    let me = null; if (token()) api('/api/auth/me').then(d => { me = d; }).catch(() => {});
    function overlay() {
      let bg = document.getElementById('agBg');
      if (bg) return bg;
      bg = document.createElement('div'); bg.id = 'agBg'; bg.className = 'ag-bg';
      bg.innerHTML = '<div class="ag-modal"><button class="ag-x" aria-label="Fechar">×</button><div class="ag-body"></div></div>';
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg || e.target.classList.contains('ag-x')) bg.classList.remove('show'); });
      return bg;
    }
    async function abrir(servId) {
      const serv = AG.servicos.find(s => String(s.id) === String(servId)); if (!serv) return;
      const bg = overlay(), body = bg.querySelector('.ag-body'); bg.classList.add('show');
      body.innerHTML = '<p style="padding:1rem 0">Carregando horários...</p>';
      let dias; try { dias = await api('/api/public/agenda/' + AG.slug + '/horarios'); } catch { body.innerHTML = '<p>Não foi possível carregar os horários agora.</p>'; return; }
      const souMembro = me && me.papel === 'membro' && me.status === 'ativa';
      const temMembro = serv.preco_membro != null;
      if (!dias.length) { body.innerHTML = `<h3>${escH(serv.nome)}</h3><p>Sem horários disponíveis no momento. Volte mais tarde. 💜</p>`; return; }
      const precoMostra = (souMembro && temMembro) ? serv.preco_membro : serv.preco;
      body.innerHTML = `<h3>${escH(serv.nome)}</h3>
        <p class="ag-price">${money(precoMostra)} <small>· ${serv.duracao_min} min</small>${(souMembro && temMembro) ? ' <span class="ag-tag">preço de membro 💜</span>' : ''}</p>
        ${(!souMembro && temMembro) ? `<p class="ag-hint">Membros da comunidade pagam ${money(serv.preco_membro)}. <a href="/entrar?r=/participantes/${AG.slug}%23agendar">Entrar</a></p>` : ''}
        <label class="ag-field">Dia<select id="agData"></select></label>
        <label class="ag-field">Horário<select id="agHora"></select></label>
        ${souMembro ? '' : '<label class="ag-field">Seu nome<input id="agNome" autocomplete="name"></label>'}
        <label class="ag-field">WhatsApp<input id="agWhats" placeholder="(11) 90000-0000"></label>
        ${souMembro ? '' : '<label class="ag-field">E-mail<input id="agEmail" type="email" autocomplete="email"></label>'}
        <button class="btn btn-primary" id="agOk" style="width:100%;margin-top:.6rem">Confirmar agendamento</button>
        <p class="ag-note" id="agNote" role="status"></p>`;
      const dataSel = body.querySelector('#agData'), horaSel = body.querySelector('#agHora');
      dataSel.innerHTML = dias.map(d => `<option value="${d.data}">${brd(d.data)}</option>`).join('');
      const fillHoras = () => { const d = dias.find(x => x.data === dataSel.value); horaSel.innerHTML = (d ? d.horas : []).map(h => `<option>${h}</option>`).join(''); };
      dataSel.addEventListener('change', fillHoras); fillHoras();
      body.querySelector('#agOk').addEventListener('click', async () => {
        const note = body.querySelector('#agNote'), btn = body.querySelector('#agOk');
        const payload = { servico_id: serv.id, data: dataSel.value, hora: horaSel.value, whatsapp: (body.querySelector('#agWhats') || {}).value || '' };
        if (!souMembro) { payload.nome = (body.querySelector('#agNome') || {}).value || ''; payload.email = (body.querySelector('#agEmail') || {}).value || ''; if (payload.nome.trim().length < 2) { note.textContent = 'Informe seu nome.'; return; } }
        btn.disabled = true; note.textContent = 'Enviando...';
        try {
          await api('/api/public/agenda/' + AG.slug + '/agendar', { method: 'POST', body: JSON.stringify(payload) });
          body.innerHTML = `<h3>Pedido enviado! 💜</h3><p>Seu horário para <b>${escH(serv.nome)}</b> em <b>${brd(payload.data)} às ${payload.hora}</b> foi solicitado.</p><p>${escH(AG.empresa)} vai confirmar em breve${souMembro ? ' — você recebe o aviso no seu painel.' : '.'}</p><button class="btn btn-primary" id="agClose" style="width:100%">Fechar</button>`;
          body.querySelector('#agClose').onclick = () => bg.classList.remove('show');
        } catch (err) { btn.disabled = false; note.textContent = err.erro || 'Não foi possível agendar.'; }
      });
    }
    document.querySelectorAll('.js-agendar').forEach(b => b.addEventListener('click', () => abrir(b.dataset.servico)));
  }

  /* 10. premium — lista de espera */
  const premium = $('#premiumBtn');
  if (premium) premium.addEventListener('click', () => {
    const email = prompt('Deixe seu e-mail para entrar na lista de espera da área premium:'); if (!email) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { alert('E-mail inválido'); return; }
    api('/api/public/lead', { method: 'POST', body: JSON.stringify({ nome: email.split('@')[0], email: email.trim(), origem: 'premium' }) })
      .then(() => { premium.textContent = '✓ Você está na lista!'; premium.disabled = true; }).catch(() => alert('Tente de novo em instantes.'));
  });
})();
