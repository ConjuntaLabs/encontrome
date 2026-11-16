/* encontro.me — SSR das páginas públicas (home, lugar, participante, blog).
   Reproduz o markup/classes do projeto original, agora lendo do banco. */
'use strict';
const { all, get, cfgAll } = require('./db');
const { esc, initials, tone, corta, fmtMoney } = require('./lib');
const { LOGO_HEADER, LOGO_SYMBOL } = require('./logosvg');

const CANONICAL_HOST = process.env.CANONICAL_HOST || '';
const SITE_URL = CANONICAL_HOST ? `https://${CANONICAL_HOST}` : '';
const canon = p => SITE_URL ? SITE_URL + p : null;        // só quando há domínio canônico
const INDEXAVEL = !!CANONICAL_HOST;                        // sem domínio (local/preview) → noindex

const BRAND_SVG = `<svg viewBox="0 0 64 48" width="38" height="28"><path d="M2 28 H22 M40 26 a16 16 0 1 0 -3 9.6 M24 26 H56" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Quicksand:wght@400;500;600;700&display=swap" rel="stylesheet">`;

function header(nav) {
  return `<header class="site-header" id="topo">
    <div class="container header-inner">
      <a href="/" class="brand brand-logo-link" aria-label="encontro.me">${LOGO_HEADER}</a>
      <nav class="main-nav" id="mainNav" aria-label="Navegação principal">
        ${nav}
        <a href="/entrar" class="nav-login">Entrar</a>
        <a href="/cadastro" class="btn btn-primary btn-sm nav-cta">Quero fazer parte</a>
      </nav>
      <button class="menu-toggle" id="menuToggle" aria-label="Abrir menu" aria-expanded="false"><span></span><span></span><span></span></button>
    </div>
  </header>`;
}
const NAV_HOME = `<a href="#vitrine">Benefícios</a><a href="#eventos">Eventos</a><a href="#lugares">Lugares</a><a href="#oportunidades">Oportunidades</a><a href="#diretorio">Participantes</a><a href="#mapa">Mapa</a>`;
const NAV_INTERNA = `<a href="/#lugares">Lugares</a><a href="/#eventos">Eventos</a><a href="/#diretorio">Participantes</a><a href="/blog">Blog</a>`;

function footer() {
  return `<footer class="site-footer">
    <div class="container footer-inner">
      <div class="footer-brand">
        <span class="brand brand-footer">${LOGO_HEADER}</span>
        <p>uma produtora de encontros · mulheres empreendedoras</p>
      </div>
      <nav class="footer-nav" aria-label="Rodapé">
        <a href="/#vitrine">Benefícios</a><a href="/#eventos">Eventos</a><a href="/#oportunidades">Oportunidades</a>
        <a href="/#diretorio">Participantes</a><a href="/#mapa">Mapa das Conexões</a><a href="/blog">Blog</a>
      </nav>
    </div>
    <div class="container footer-bottom">
      <span>© ${new Date().getFullYear()} encontro.me — todos os direitos reservados.</span>
      <span>feito em comunidade 💜</span>
    </div>
  </footer>`;
}

/* casca HTML comum */
function layout({ title, desc, canonical, bodyClass = '', nav = NAV_HOME, main, scripts = '', noindex = false }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
${(noindex || !INDEXAVEL) ? '<meta name="robots" content="noindex">' : ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#4A15BD">
<link rel="apple-touch-icon" href="/img/icon-192.png">
${FONTS}
<link rel="stylesheet" href="/css/style.css">
<script>if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('logo-preanim','anim-on');</script>
<noscript><style>html.anim-on .hero-copy>*,html.anim-on .section-head>*,html.anim-on .cta-inner>*,html.anim-on .lugar-hero .container>*,html.anim-on .agendar-head,html.logo-preanim .lw,html.logo-preanim .ls{opacity:1!important;transform:none!important}</style></noscript>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"></script>
</head>
<body class="${bodyClass}">
${header(nav)}
${main}
${footer()}
${scripts}
<script defer src="/js/pwa.js"></script>
</body>
</html>`;
}

/* ---------------- HOME ---------------- */
function home() {
  const cfg = cfgAll();
  const on = k => cfg[k] !== '0';
  const parts = all('SELECT * FROM participantes WHERE visivel = 1 ORDER BY destaque DESC, ordem, id');
  const lugares = all('SELECT * FROM lugares WHERE visivel = 1 ORDER BY ordem, id');
  const eventos = all('SELECT e.*, l.nome lugar_nome, l.slug lugar_slug FROM eventos e LEFT JOIN lugares l ON l.id = e.lugar_id WHERE e.visivel = 1 ORDER BY e.id');
  const vitrine = all('SELECT * FROM vitrine WHERE ativo = 1 ORDER BY ordem, id');
  const feed = all('SELECT * FROM feed_posts WHERE status = ? ORDER BY id DESC LIMIT 12', 'publicado');
  const mural = all('SELECT * FROM mural WHERE status = ? ORDER BY id DESC', 'publicado');
  const blog = all('SELECT * FROM blog_posts WHERE publicado = 1 ORDER BY COALESCE(publicado_em, criado_em) DESC LIMIT 3');
  const conexoes = all('SELECT de_nome, de_href, para_nome, para_href, tipo, rotulo FROM conexoes ORDER BY id');

  /* hero */
  const heroFixo = esc(cfg.hero_fixo || 'Conexões que geram');
  const heroPalavras = (cfg.hero_palavras || 'negócios, parcerias, oportunidades, crescimento').split(',').map(s => s.trim()).filter(Boolean);
  const pills = vitrine.slice(0, 3).map((v, i) => `<div class="float-pill pill-${'abc'[i]}">${esc(v.emoji)} ${esc(v.nome)} · ${esc(corta(v.titulo, 22))}</div>`).join('');

  /* vitrine (carrossel) */
  const vitrineCards = vitrine.map(v => `<article class="vitrine-card">
      <div class="vitrine-top" style="background:${tone(v.tone)}">${esc(v.emoji)}</div>
      <div class="vitrine-body"><span class="cat">${esc(v.categoria)}</span><h4>${esc(v.nome)}</h4><p>${esc(v.titulo)}</p><span class="vitrine-tag">${esc(v.tag)}</span></div>
    </article>`).join('');

  /* eventos */
  const eventosCards = eventos.map(ev => {
    const local = (ev.lugar_nome || ev.area || '') + (ev.lugar_nome && ev.area ? ' · ' + ev.area : (!ev.lugar_nome && ev.area ? '' : ''));
    const localTxt = ev.lugar_nome ? `${ev.lugar_nome}${ev.area ? ' · ' + ev.area : ''}` : (ev.area || '');
    const localHtml = ev.lugar_slug ? `<a class="event-place" href="/lugares/${esc(ev.lugar_slug)}">${esc(localTxt)}</a>` : esc(localTxt);
    return `<article class="event-card reveal">
      <div class="event-photo" style="background:${tone(ev.tone)}"><span class="event-emoji">${esc(ev.emoji)}</span><span class="event-date"><span class="d">${esc(ev.dia)}</span><span class="m">${esc(ev.mes)}</span></span></div>
      <div class="event-body"><h3>${esc(ev.titulo)}</h3>
        <div class="event-meta"><span>🕒 ${esc(ev.hora)}</span><span>📍 ${localHtml}</span></div>
        <button class="btn btn-primary btn-sm js-confirm" data-evento="${ev.id}">Confirmar presença</button>
      </div></article>`;
  }).join('');

  /* lugares */
  const placesCards = lugares.map(lg => `<a class="place-card" href="/lugares/${esc(lg.slug)}">
      <div class="place-top" style="background:${tone(lg.tone)}"><span class="place-emoji">${esc(lg.emoji)}</span><span class="place-type">${esc(lg.tipo)}</span></div>
      <div class="place-body"><h3>${esc(lg.nome)}</h3><span class="place-loc">📍 ${esc(lg.bairro)} · ${esc(lg.cidade)}</span><p>${esc(lg.descricao)}</p><span class="place-cta">Ver lugar →</span></div>
    </a>`).join('');

  /* feed */
  const feedPosts = feed.map(p => {
    const likes = p.curtidas + (get('SELECT COUNT(*) n FROM feed_likes WHERE post_id = ?', p.id).n || 0);
    const quem = (p.autor_nome || '').split('·')[0].trim() || 'Comunidade';
    return `<article class="feed-post">
      <div class="feed-head"><div class="avatar" style="background:${tone(p.tone)}">${esc(initials(quem))}</div><div class="meta"><b>${esc(p.autor_nome || quem)}</b><small>${esc(tempoRel(p.criado_em))}</small></div></div>
      <p>${esc(p.texto)}</p>
      <div class="feed-actions"><button class="js-like" data-post="${p.id}" data-likes="${likes}">❤️ <span>${likes}</span></button><button>💬 <span>${p.comentarios}</span></button><button>🔄 Compartilhar</button></div>
    </article>`;
  }).join('');

  /* diretório */
  const cats = ['Todas', ...[...new Set(parts.map(p => p.categoria).filter(Boolean))]];
  const filtros = cats.map((c, i) => `<button class="filter-btn${i === 0 ? ' active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  const dirCards = parts.map(p => `<article class="dir-card" data-cat="${esc(p.categoria)}">
      <div class="dir-top"><div class="dir-avatar" style="background:${tone(p.tone)}">${esc(initials(p.nome))}</div><div><h3>${esc(p.nome)}</h3><span class="company">${esc(p.empresa)}</span></div></div>
      <span class="dir-cat">${esc(p.categoria)}</span>
      <p>${esc(p.descricao)}</p>
      <div class="dir-benefit">${esc(p.beneficio)}</div>
      <div class="dir-foot">
        ${p.instagram ? `<a class="dir-social" href="https://instagram.com/${esc(p.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener" aria-label="Instagram">📷</a>` : ''}
        ${p.whatsapp ? `<a class="dir-social" href="https://wa.me/55${esc(p.whatsapp.replace(/\D/g, ''))}" target="_blank" rel="noopener" aria-label="WhatsApp">💬</a>` : ''}
        <span class="city">📍 ${esc(p.cidade)}</span>
      </div>
      <a class="dir-perfil" href="/participantes/${esc(p.slug)}">Ver perfil →</a></article>`).join('');

  /* mural */
  const muralCol = (tipo, cls) => mural.filter(m => m.tipo === tipo).map(m => `<div class="board-card ${cls}">"${esc(m.texto)}"</div>`).join('');
  const muralIndic = [...mural.filter(m => m.tipo === 'procuro').map(m => `<div class="board-card seek">"${esc(m.texto)}"</div>`),
                      ...mural.filter(m => m.tipo === 'indico').map(m => `<div class="board-card give">"${esc(m.texto)}"</div>`)].join('');
  const muralParc = muralCol('parceria', 'partner');

  /* blog */
  const blogCards = blog.map(b => `<article class="blog-card">
      <div class="blog-thumb thumb-${b.thumb}"><span class="tag">${esc(b.tag)}</span></div>
      <h3>${esc(b.titulo)}</h3><p>${esc(b.resumo)}</p><a href="/blog/${esc(b.slug)}" class="btn btn-link">Ler artigo →</a></article>`).join('');

  /* impacto */
  const stat = (target, label, prefix = '', suffix = '') => `<div class="stat-card"><span class="stat-num" data-target="${target}"${prefix ? ` data-prefix="${esc(prefix)}"` : ''}${suffix ? ` data-suffix="${esc(suffix)}"` : ''}>0</span><span class="stat-label">${esc(label)}</span></div>`;
  const stats = [
    stat(cfg.impacto_empreendedoras || 0, 'empreendedoras cadastradas'),
    stat(cfg.impacto_negocios || 0, 'negócios gerados'),
    stat(cfg.impacto_movimentado || 0, 'movimentados em negócios', 'R$ ', ' mil'),
    stat(cfg.impacto_escambos || 0, 'escambos realizados'),
    stat(cfg.impacto_divulgacoes || 0, 'divulgações mútuas concluídas'),
  ].join('');

  const sec = (cond, html) => cond ? html : '';
  const main = `<main>
    <section class="hero">
      <div class="hero-blob blob-1" aria-hidden="true"></div><div class="hero-blob blob-2" aria-hidden="true"></div>
      <div class="container hero-inner">
        <div class="hero-copy">
          <span class="eyebrow eyebrow-light">${esc(cfg.hero_eyebrow || '')}</span>
          <h1 class="hero-title"><span class="hero-fixo">${heroFixo}</span><br><span class="hl typing" id="heroTyping" aria-label="${esc(heroPalavras.join(', '))}">${esc(heroPalavras[0] || '')}</span></h1>
          <p class="hero-sub">${esc(cfg.hero_sub || '')}</p>
          <div class="hero-actions">
            <a href="/cadastro" class="btn btn-primary">Quero fazer parte</a>
            <a href="#eventos" class="btn btn-ghost">Próximo evento</a>
            <a href="#diretorio" class="btn btn-link">Conheça as participantes →</a>
          </div>
          <p class="hero-quote">${esc(cfg.hero_quote || '')}</p>
        </div>
        <div class="hero-art reveal" aria-hidden="true">
          <div class="laco-card"><svg viewBox="0 0 120 90" width="160" height="120" class="laco-big"><path d="M6 52 H40 M74 48 a28 28 0 1 0 -5 17 M44 48 H104" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></svg><span>o laço que une</span></div>
          ${pills}
        </div>
      </div>
    </section>

    ${sec(on('sec_vitrine'), `<section class="section" id="vitrine">
      <div class="container"><header class="section-head"><span class="eyebrow">vitrine das associadas</span><h2>O que as empreendedoras estão oferecendo este mês</h2><p class="section-lead">Promoções, benefícios exclusivos, lançamentos e cupons — tudo circulando dentro da comunidade.</p></header></div>
      <div class="carousel" id="vitrineCarousel"><div class="carousel-track" id="vitrineTrack">${vitrineCards}</div></div>
    </section>`)}

    ${sec(on('sec_eventos'), `<section class="section section-soft" id="eventos">
      <div class="container"><header class="section-head"><span class="eyebrow">calendário</span><h2>Próximos eventos da comunidade</h2><p class="section-lead">Encontros que aproximam, conectam e geram negócios. Confirme sua presença.</p></header>
      <div class="events-grid" id="eventsGrid">${eventosCards}</div></div>
    </section>`)}

    ${sec(on('sec_lugares'), `<section class="section" id="lugares">
      <div class="container"><header class="section-head"><span class="eyebrow">lugares parceiros</span><h2>Onde a comunidade se encontra</h2><p class="section-lead">Cafés, espaços e coworkings parceiros que recebem nossos eventos. Conheça cada lugar e os benefícios para participantes.</p></header>
      <div class="places-grid" id="placesGrid">${placesCards}</div></div>
    </section>`)}

    ${sec(on('sec_feed'), `<section class="section" id="feed">
      <div class="container"><header class="section-head"><span class="eyebrow">feed da comunidade</span><h2>O que está acontecendo agora</h2><p class="section-lead">Novidades, conquistas, vagas e lançamentos — publicados pelas próprias participantes.</p></header>
      <div class="feed-wrap">
        <div class="feed-compose"><div class="avatar avatar-you">+</div><input type="text" id="feedInput" placeholder="Compartilhe uma novidade com a comunidade..." aria-label="Escrever publicação"><button class="btn btn-primary btn-sm" id="feedPublish">Publicar</button></div>
        <div class="feed-list" id="feedList">${feedPosts}</div>
      </div></div>
    </section>`)}

    ${sec(on('sec_oportunidades'), `<section class="section section-deep" id="oportunidades">
      <div class="container"><header class="section-head section-head-light"><span class="eyebrow eyebrow-light">área de oportunidades</span><h2>Onde a troca vira crescimento</h2><p class="section-lead">Duas das áreas mais fortes da comunidade: trocar serviços e amplificar o alcance umas das outras.</p></header>
      <div class="opp-grid">
        <article class="opp-card"><div class="opp-icon">🤝</div><h3>Escambo Empreendedor</h3><p>Você cadastra o que <strong>oferece</strong> e o que <strong>procura receber</strong>. A comunidade conecta as trocas.</p>
          <div class="escambo-demo"><div class="escambo-side offer"><span>Ofereço</span>Sessão fotográfica profissional</div><div class="escambo-swap" aria-hidden="true">⇄</div><div class="escambo-side want"><span>Procuro</span>Consultoria financeira</div></div>
          <blockquote class="case">"Através do Escambo recebi uma nova identidade visual e ofereci uma sessão fotográfica."<cite>— caso de sucesso real da comunidade</cite></blockquote>
          <a href="/cadastro" class="btn btn-ghost btn-on-deep">Cadastrar minha troca</a></article>
        <article class="opp-card"><div class="opp-icon">📣</div><h3>Divulgação Mútua</h3><p><strong>Eu divulgo você, você divulga eu.</strong> Cadastre seu Instagram, serviço e material — o sistema organiza duplas e grupos.</p>
          <ul class="check-list"><li>Divulgação realizada</li><li>Alcance gerado e mensurado</li><li>Prints da publicação registrados</li></ul>
          <div class="duo-demo" aria-hidden="true"><span class="duo-chip">@laramoda</span><span class="duo-link">divulga ⇄ divulga</span><span class="duo-chip">@crcomunicacao</span></div>
          <a href="/cadastro" class="btn btn-ghost btn-on-deep">Entrar em uma dupla</a></article>
      </div></div>
    </section>`)}

    ${sec(on('sec_diretorio'), `<section class="section" id="diretorio">
      <div class="container"><header class="section-head"><span class="eyebrow">diretório de negócios</span><h2>Conheça as participantes</h2><p class="section-lead">O catálogo completo da comunidade. Filtre por categoria e descubra quem está perto de você.</p></header>
      <div class="filters" id="dirFilters" role="tablist" aria-label="Filtrar por categoria">${filtros}</div>
      <div class="dir-grid" id="dirGrid">${dirCards}</div></div>
    </section>`)}

    ${sec(on('sec_conexoes'), `<section class="section section-soft" id="conexoes">
      <div class="container"><header class="section-head"><span class="eyebrow">conexões</span><h2>Procuro · Indico · Faço parceria</h2><p class="section-lead">O mural onde necessidades encontram soluções dentro da própria comunidade.</p></header>
      <div class="board-grid">
        <div class="board-col"><h3 class="board-title">📌 Mural de Indicações</h3>${muralIndic}</div>
        <div class="board-col"><h3 class="board-title">🤝 Banco de Parcerias</h3>${muralParc}</div>
      </div></div>
    </section>`)}

    ${sec(on('sec_impacto'), `<section class="section" id="impacto">
      <div class="container"><header class="section-head"><span class="eyebrow">resultados</span><h2>O impacto da comunidade</h2><p class="section-lead">Painel atualizado com o que circula entre as participantes.</p></header>
      <div class="stats-grid" id="statsGrid">${stats}</div></div>
    </section>`)}

    ${sec(on('sec_mapa'), `<section class="section section-deep" id="mapa">
      <div class="container"><header class="section-head section-head-light"><span class="eyebrow eyebrow-light">o diferencial</span><h2>O Mapa das Conexões</h2><p class="section-lead">Uma rede viva que mostra quem comprou de quem, quem indicou quem e quem fez parceria com quem. O dinheiro e as oportunidades circulando dentro da própria comunidade.</p></header>
      <svg id="connMap" viewBox="0 0 900 460" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa de conexões entre participantes da comunidade"></svg>
      <div class="map-legend"><span><i class="dot-buy"></i> contratou / comprou</span><span><i class="dot-rec"></i> indicou</span><span><i class="dot-part"></i> fez parceria</span></div></div>
    </section>`)}

    ${sec(on('sec_blog'), `<section class="section" id="blog">
      <div class="container"><header class="section-head"><span class="eyebrow">blog encontro.me</span><h2>Conteúdo para crescer</h2><p class="section-lead">Empreendedorismo feminino, marketing, vendas, gestão e histórias das participantes.</p></header>
      <div class="blog-grid">${blogCards}</div></div>
    </section>`)}

    ${sec(on('sec_premium'), `<section class="section section-soft" id="premium">
      <div class="container premium-inner">
        <div class="premium-copy"><span class="eyebrow">área premium · em breve</span><h2>${esc(cfg.premium_titulo || '')}</h2><p class="section-lead">${esc(cfg.premium_sub || '')}</p>
          <ul class="premium-list"><li>🎓 Cursos e mentorias</li><li>📚 Materiais e gravações de palestras</li><li>💬 Comunidade exclusiva</li><li>💼 Rodadas de negócios online</li></ul></div>
        <div class="premium-card"><span class="premium-badge">Premium</span><h3>Lista de espera aberta</h3><p>Seja avisada quando a área premium for lançada e garanta condição de fundadora.</p>
          <button class="btn btn-primary" id="premiumBtn">Entrar na lista</button></div>
      </div>
    </section>`)}

    <section class="cta-final" id="participar">
      <div class="cta-blob" aria-hidden="true"></div>
      <div class="container cta-inner">
        <span class="eyebrow eyebrow-light">faça parte</span>
        <h2>Onde mulheres se <span class="hl-peach">encontram</span> para crescer.</h2>
        <p>Cadastre-se e comece a transformar conexões em negócios reais.</p>
        <form class="cta-form" id="ctaForm" novalidate>
          <input type="text" name="nome" placeholder="Seu nome" aria-label="Seu nome" required>
          <input type="text" name="empresa" placeholder="Sua empresa / marca" aria-label="Sua empresa">
          <input type="email" name="email" placeholder="Seu melhor e-mail" aria-label="Seu e-mail" required>
          <button type="submit" class="btn btn-peach">Quero fazer parte</button>
        </form>
        <p class="cta-note" id="ctaNote" role="status"></p>
      </div>
    </section>
  </main>`;

  const dados = { conexoes, palavras: heroPalavras };
  const scripts = `<script>window.__ENC=${JSON.stringify(dados).replace(/</g, '\\u003c')};</script><script src="/js/site.js" defer></script>`;
  return layout({ title: cfg.site_titulo, desc: cfg.site_descricao, canonical: canon('/'), nav: NAV_HOME, main, scripts });
}

/* tempo relativo simples */
function tempoRel(iso) {
  if (!iso) return '';
  const t = Date.parse(String(iso).replace(' ', 'T') + 'Z');
  if (!t) return '';
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'agora há pouco';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

/* card de serviço (reusado no perfil e na página de agendamento) */
function cardServico(s) {
  return `<article class="servico-card">
    <h3>${esc(s.nome)}</h3>${s.descricao ? `<p class="servico-desc">${esc(s.descricao)}</p>` : ''}
    <div class="servico-precos"><span class="servico-dur">⏱ ${s.duracao_min} min</span><span class="servico-preco">${fmtMoney(s.preco)}</span></div>
    ${s.preco_membro != null ? `<div class="servico-membro">💜 Membros: <b>${fmtMoney(s.preco_membro)}</b></div>` : ''}
    <button class="btn btn-primary btn-sm js-agendar" data-servico="${s.id}">Agendar</button>
  </article>`;
}

/* ---------------- AGENDAR (link de agendamento dedicado, estilo marque.med.br) ---------------- */
function paginaAgendar(slug) {
  const p = get('SELECT * FROM participantes WHERE slug = ? AND visivel = 1', slug);
  if (!p || !p.agenda_ativa) return null;
  const servicos = all('SELECT id, nome, descricao, duracao_min, preco, preco_membro FROM servicos WHERE participante_id = ? AND ativo = 1 ORDER BY ordem, id', p.id);
  if (!servicos.length) return null;
  const main = `<main>
    <section class="section" id="agendar">
      <div class="container" style="max-width:760px">
        <a class="lugar-back" href="/participantes/${esc(p.slug)}">← Ver perfil de ${esc(p.empresa)}</a>
        <div class="agendar-head">
          <span class="perfil-avatar-big" style="background:${tone(p.tone)}">${esc(initials(p.nome))}</span>
          <div><span class="eyebrow">agende um horário</span><h1>${esc(p.empresa)}</h1><p class="agendar-sub">${esc(p.nome)}${p.cidade ? ' · 📍 ' + esc(p.cidade) : ''}</p></div>
        </div>
        ${p.agenda_aviso ? `<p class="agendar-aviso">${esc(p.agenda_aviso)}</p>` : '<p class="agendar-aviso">Escolha um serviço e reserve seu horário. Membros da comunidade têm preço especial. 💜</p>'}
        <div class="servicos-grid" style="margin-top:1.4rem">${servicos.map(cardServico).join('')}</div>
      </div>
    </section>
  </main>`;
  const scripts = `<script>window.__AG=${JSON.stringify({ slug: p.slug, empresa: p.empresa, servicos }).replace(/</g, '\\u003c')};</script>` + headerScript();
  return layout({ title: `Agendar com ${p.empresa} · encontro.me`, desc: `Agende um horário com ${p.empresa} (${p.nome}) na comunidade encontro.me.`, canonical: canon('/agendar/' + p.slug), nav: NAV_INTERNA, main, scripts });
}

/* ---------------- LUGAR ---------------- */
function paginaLugar(slug) {
  const lg = get('SELECT * FROM lugares WHERE slug = ? AND visivel = 1', slug);
  if (!lg) return null;
  const benef = JSON.parse(lg.beneficios || '[]');
  const eventos = all('SELECT * FROM eventos WHERE lugar_id = ? AND visivel = 1 ORDER BY id', lg.id);
  const eventosHtml = eventos.length
    ? `<div class="events-grid">${eventos.map(ev => `<article class="event-card">
        <div class="event-photo" style="background:${tone(ev.tone)}"><span class="event-emoji">${esc(ev.emoji)}</span><span class="event-date"><span class="d">${esc(ev.dia)}</span><span class="m">${esc(ev.mes)}</span></span></div>
        <div class="event-body"><h3>${esc(ev.titulo)}</h3><div class="event-meta"><span>🕒 ${esc(ev.hora)}</span><span>📍 ${esc(lg.nome)}${ev.area ? ' · ' + esc(ev.area) : ''}</span></div>
        <a class="btn btn-primary btn-sm" href="/#participar">Confirmar presença</a></div></article>`).join('')}</div>`
    : `<p class="lugar-empty">Nenhum evento agendado neste lugar por enquanto. Fique de olho na agenda da comunidade. 💜</p>`;
  const main = `<main>
    <section class="lugar-hero"><div class="lugar-blob" aria-hidden="true"></div>
      <div class="container"><a class="lugar-back" href="/#lugares">← Lugares parceiros</a>
        <span class="lugar-emoji-big" aria-hidden="true">${esc(lg.emoji)}</span><span class="lugar-type">${esc(lg.tipo)}</span>
        <h1>${esc(lg.nome)}</h1><p class="lugar-loc">📍 ${esc(lg.bairro)} · ${esc(lg.cidade)}</p></div>
    </section>
    <section class="section"><div class="container lugar-body">
      <div class="lugar-main"><h2>Sobre o lugar</h2><p class="lead">${esc(lg.descricao)}</p>
        <h2 style="margin-top:2rem">Benefícios para participantes</h2><ul class="lugar-benef">${benef.map(b => `<li>${esc(b)}</li>`).join('')}</ul></div>
      <aside class="lugar-info"><h3>Informações</h3><dl>
        <div><dt>Tipo</dt><dd>${esc(lg.tipo)}</dd></div><div><dt>Capacidade</dt><dd>${esc(lg.capacidade)}</dd></div>
        <div><dt>Endereço</dt><dd>${esc(lg.endereco)}</dd></div><div><dt>Instagram</dt><dd>${esc(lg.instagram)}</dd></div></dl>
        <a class="btn btn-primary" href="/#participar">Quero participar dos eventos</a></aside>
    </div></section>
    <section class="section section-soft lugar-events"><div class="container"><h2>Próximos eventos neste lugar</h2>${eventosHtml}</div></section>
  </main>`;
  return layout({ title: `${lg.nome} — Lugar parceiro · encontro.me`, desc: `${lg.nome} — ${lg.tipo} parceira da comunidade encontro.me em ${lg.bairro}. Benefícios e próximos eventos no local.`, canonical: canon('/lugares/' + lg.slug), nav: NAV_INTERNA, main, scripts: headerScript() });
}

/* ---------------- PARTICIPANTE ---------------- */
function paginaParticipante(slug) {
  const p = get('SELECT * FROM participantes WHERE slug = ? AND visivel = 1', slug);
  if (!p) return null;
  const servicos = p.agenda_ativa ? all('SELECT id, nome, descricao, duracao_min, preco, preco_membro FROM servicos WHERE participante_id = ? AND ativo = 1 ORDER BY ordem, id', p.id) : [];
  const agendaSec = (p.agenda_ativa && servicos.length) ? `
    <section class="section section-soft" id="agendar">
      <div class="container">
        <header class="section-head"><span class="eyebrow">agende um horário</span><h2>Serviços de ${esc(p.empresa)}</h2>
        ${p.agenda_aviso ? `<p class="section-lead">${esc(p.agenda_aviso)}</p>` : '<p class="section-lead">Escolha um serviço e reserve seu horário. Membros da comunidade têm preço especial. 💜</p>'}</header>
        <div class="servicos-grid">${servicos.map(cardServico).join('')}</div>
      </div>
    </section>` : '';
  const main = `<main>
    <section class="lugar-hero"><div class="lugar-blob" aria-hidden="true"></div>
      <div class="container"><a class="lugar-back" href="/#diretorio">← Participantes</a>
        <div class="perfil-head"><span class="perfil-avatar-big" style="background:${tone(p.tone)}">${esc(initials(p.nome))}</span>
          <div><span class="lugar-type">${esc(p.categoria)}</span><h1>${esc(p.empresa)}</h1><p class="lugar-loc">${esc(p.nome)} · 📍 ${esc(p.cidade)}</p></div></div></div>
    </section>
    <section class="section"><div class="container lugar-body">
      <div class="lugar-main"><h2>Sobre</h2><p class="lead">${esc(p.descricao)}</p>
        <h2 style="margin-top:2rem">Benefício para a comunidade</h2><ul class="lugar-benef"><li>${esc(p.beneficio)}</li></ul></div>
      <aside class="lugar-info"><h3>Contato</h3><dl>
        <div><dt>Empresa</dt><dd>${esc(p.empresa)}</dd></div><div><dt>Categoria</dt><dd>${esc(p.categoria)}</dd></div>
        <div><dt>Cidade</dt><dd>${esc(p.cidade)}</dd></div><div><dt>Instagram</dt><dd>${esc(p.instagram)}</dd></div>
        <div><dt>WhatsApp</dt><dd>${esc(p.whatsapp)}</dd></div></dl>
        ${agendaSec ? '<a class="btn btn-primary" href="#agendar">Agendar um horário</a>' : '<a class="btn btn-primary" href="/#participar">Conectar com a comunidade</a>'}</aside>
    </div></section>
    ${agendaSec}
  </main>`;
  const scriptsPerfil = (agendaSec ? `<script>window.__AG=${JSON.stringify({ slug: p.slug, empresa: p.empresa, servicos }).replace(/</g, '\\u003c')};</script>` : '') + headerScript();
  return layout({ title: `${p.empresa} — ${p.nome} · encontro.me`, desc: `${p.empresa} (${p.nome}) — ${p.categoria} na comunidade encontro.me. ${corta(p.descricao, 120)}`, canonical: canon('/participantes/' + p.slug), nav: NAV_INTERNA, main, scripts: scriptsPerfil });
}

/* ---------------- BLOG ---------------- */
function paginaBlogIndex() {
  const posts = all('SELECT * FROM blog_posts WHERE publicado = 1 ORDER BY COALESCE(publicado_em, criado_em) DESC');
  const cards = posts.map(b => `<article class="blog-card"><div class="blog-thumb thumb-${b.thumb}"><span class="tag">${esc(b.tag)}</span></div><h3>${esc(b.titulo)}</h3><p>${esc(b.resumo)}</p><a href="/blog/${esc(b.slug)}" class="btn btn-link">Ler artigo →</a></article>`).join('') || '<p class="section-lead">Em breve, novos conteúdos. 💜</p>';
  const main = `<main><section class="section"><div class="container"><header class="section-head"><span class="eyebrow">blog encontro.me</span><h2>Conteúdo para crescer</h2><p class="section-lead">Empreendedorismo feminino, marketing, vendas, gestão e histórias das participantes.</p></header><div class="blog-grid">${cards}</div></div></section></main>`;
  return layout({ title: 'Blog · encontro.me', desc: 'Conteúdo sobre empreendedorismo feminino, marketing, vendas e histórias da comunidade encontro.me.', canonical: canon('/blog'), nav: NAV_INTERNA, main, scripts: headerScript() });
}
function paginaBlogPost(slug) {
  const { md, minutosLeitura } = require('./lib');
  const b = get('SELECT * FROM blog_posts WHERE slug = ? AND publicado = 1', slug);
  if (!b) return null;
  const main = `<main>
    <section class="lugar-hero"><div class="lugar-blob" aria-hidden="true"></div>
      <div class="container"><a class="lugar-back" href="/blog">← Blog</a><span class="lugar-type">${esc(b.tag)}</span><h1>${esc(b.titulo)}</h1>
      <p class="lugar-loc">${esc(b.autor)} · ${minutosLeitura(b.conteudo)} min de leitura</p></div></section>
    <section class="section"><div class="container" style="max-width:760px"><div class="post-corpo">${md(b.conteudo)}</div>
      <p style="margin-top:2.5rem"><a class="btn btn-primary" href="/cadastro">Fazer parte da comunidade</a></p></div></section>
  </main>`;
  return layout({ title: `${b.titulo} · encontro.me`, desc: b.resumo || corta(b.conteudo, 150), canonical: canon('/blog/' + b.slug), nav: NAV_INTERNA, main, scripts: headerScript() });
}

/* páginas internas usam só o header-scroll */
function headerScript() { return `<script src="/js/site.js" defer></script>`; }

/* ---------------- 404 ---------------- */
function pagina404() {
  const main = `<main><section class="section" style="text-align:center;min-height:50vh;display:flex;align-items:center">
    <div class="container"><h1 style="font-size:2.4rem">Página não encontrada 🔎</h1>
    <p class="section-lead" style="margin:1rem auto 2rem;max-width:520px">Esta página não existe ou saiu do ar. Volte para a comunidade.</p>
    <a class="btn btn-primary" href="/">Voltar para a home</a></div></section></main>`;
  return layout({ title: 'Página não encontrada · encontro.me', desc: 'Esta página não existe.', nav: NAV_INTERNA, main, noindex: true, scripts: headerScript() });
}

module.exports = { layout, home, paginaLugar, paginaParticipante, paginaAgendar, paginaBlogIndex, paginaBlogPost, pagina404 };
