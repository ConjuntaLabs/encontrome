/* encontro.me — servidor (Node 22 + node:sqlite).
   Site público SSR + login + área do membro (/painel) + admin (/admin) + superadmin (/superadmin). */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const DB = require('./db');
const { db, all, get, run, cfgAll, cfgSet, UPLOAD_DIR } = DB;
const L = require('./lib');
const { esc, slugificar, hashSenha, confereSenha, assinar, lerToken, soDigitos, hoje } = L;
const R = require('./render');

const PORT = Number(process.env.PORT || 4600);
const PUBLIC = path.join(__dirname, 'public');
const CANONICAL_HOST = process.env.CANONICAL_HOST || '';
const SITE_URL = CANONICAL_HOST ? `https://${CANONICAL_HOST}` : `http://localhost:${PORT}`;

/* garante um superadmin a partir do env (produção sem seed) */
(function ensureSuper() {
  const email = (process.env.SUPERADMIN_EMAIL || '').toLowerCase().trim();
  const senha = process.env.SUPERADMIN_SENHA || '';
  if (!email || !senha) return;
  const u = get('SELECT * FROM usuarios WHERE email = ?', email);
  if (!u) run('INSERT INTO usuarios (nome, email, senha_hash, papel, status) VALUES (?, ?, ?, ?, ?)', 'Dono', email, hashSenha(senha), 'superadmin', 'ativa');
  else if (u.papel !== 'superadmin') run('UPDATE usuarios SET papel = ?, status = ? WHERE id = ?', 'superadmin', 'ativa', u.id);
})();

/* ================= HTTP helpers ================= */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8' };

function enviar(res, status, corpo, tipo = 'application/json; charset=utf-8', extra = {}) {
  const buf = Buffer.isBuffer(corpo) ? corpo : Buffer.from(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
  res.writeHead(status, { 'Content-Type': tipo, 'Content-Length': buf.length, ...extra });
  res.end(buf);
}
const json = (res, dados, status = 200) => enviar(res, status, dados);
const erro = (res, status, msg) => json(res, { erro: msg }, status);
const html = (res, corpo, status = 200) => enviar(res, status, corpo, MIME['.html'], { 'Cache-Control': 'no-cache' });

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > 6e6) { falha(Object.assign(new Error('Corpo grande demais'), { status: 413 })); req.destroy(); } else partes.push(c); });
    req.on('end', () => { if (!partes.length) return ok({}); try { ok(JSON.parse(Buffer.concat(partes).toString())); } catch { falha(Object.assign(new Error('JSON inválido'), { status: 400 })); } });
    req.on('error', falha);
  });
}

function servirArquivo(req, res, rel, base = PUBLIC) {
  const f = path.normalize(path.join(base, rel));
  if (!f.startsWith(base)) return false;
  let alvo = f, st;
  try { st = fs.statSync(alvo); if (st.isDirectory()) { alvo = path.join(alvo, 'index.html'); st = fs.statSync(alvo); } if (!st.isFile()) return false; } catch { return false; }
  const ext = path.extname(alvo), mod = st.mtime.toUTCString();
  const cache = ['.html', '.css', '.js', '.json'].includes(ext) ? 'no-cache' : 'public, max-age=3600';
  if (req.headers['if-modified-since'] === mod) { res.writeHead(304, { 'Cache-Control': cache, 'Last-Modified': mod }); res.end(); return true; }
  enviar(res, 200, fs.readFileSync(alvo), MIME[ext] || 'application/octet-stream', { 'Cache-Control': cache, 'Last-Modified': mod });
  return true;
}

/* visitas sem cookie: conta por dia+path */
function contarVisita(p) { try { run('INSERT INTO visitas (dia, path, n) VALUES (?, ?, 1) ON CONFLICT(dia, path) DO UPDATE SET n = n + 1', hoje(), p); } catch {} }

/* ================= autenticação ================= */
function quem(req) {
  const h = req.headers.authorization || '';
  const d = lerToken(h.startsWith('Bearer ') ? h.slice(7) : '');
  if (!d || !d.uid) return null;
  const u = get('SELECT id, nome, email, papel, status FROM usuarios WHERE id = ?', d.uid);
  return (u && u.status !== 'suspensa') ? u : null;
}
const ehAdmin = u => u && (u.papel === 'admin' || u.papel === 'superadmin');
const ehSuper = u => u && u.papel === 'superadmin';

/* ================= notificações ================= */
function notificar(usuarioId, tipo, texto, link) {
  if (!usuarioId) return;
  try { run('INSERT INTO notificacoes (usuario_id, tipo, texto, link) VALUES (?, ?, ?, ?)', usuarioId, tipo, String(texto).slice(0, 300), link || ''); } catch {}
}
function notificarEquipe(tipo, texto, link) {
  for (const a of all("SELECT id FROM usuarios WHERE papel IN ('admin','superadmin') AND status = 'ativa'")) notificar(a.id, tipo, texto, link);
}

/* ================= agenda ================= */
const csv = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const formatarData = iso => { const p = String(iso).split('-'); return p.length === 3 ? `${p[2]}/${p[1]}` : iso; };
/* slots livres: dias/horários configurados menos o que já está reservado (não cancelado) */
function horariosLivres(part, dias = 21) {
  const dow = new Set(csv(part.agenda_dias).map(Number));
  const slots = csv(part.agenda_horarios);
  if (!dow.size || !slots.length) return [];
  const ini = new Date(); ini.setHours(12, 0, 0, 0); ini.setDate(ini.getDate() + 1);  // a partir de amanhã
  const fim = new Date(ini); fim.setDate(fim.getDate() + dias);
  const iso = d => d.toISOString().slice(0, 10);
  const ocup = all(`SELECT data, hora FROM agendamentos WHERE participante_id = ? AND status != 'cancelado' AND data BETWEEN ? AND ?`, part.id, iso(ini), iso(fim));
  const tomado = new Set(ocup.map(o => o.data + ' ' + o.hora));
  const saida = [];
  for (const d = new Date(ini); d < fim; d.setDate(d.getDate() + 1)) {
    if (!dow.has(d.getDay())) continue;
    const dia = iso(d);
    const horas = slots.filter(h => !tomado.has(dia + ' ' + h));
    if (horas.length) saida.push({ data: dia, horas });
  }
  return saida;
}

/* ================= CRUD genérico do admin ================= */
const normaliza = v => (v && typeof v === 'object') ? JSON.stringify(v) : (typeof v === 'boolean' ? Number(v) : v);
const precoNulo = (k, v) => (k === 'preco_membro' && (v === '' || v == null)) ? null : normaliza(v);
const ADMIN_TABELAS = {
  lugares:      { cols: ['slug','nome','tipo','emoji','tone','bairro','cidade','capacidade','instagram','endereco','descricao','beneficios','foto','visivel','ordem'], ordem: 'ordem, id', slugDe: 'nome' },
  eventos:      { cols: ['dia','mes','ano','titulo','hora','lugar_id','area','emoji','tone','descricao','link_inscricao','data_iso','visivel'], ordem: 'id DESC' },
  participantes:{ cols: ['slug','nome','empresa','categoria','cidade','instagram','whatsapp','descricao','beneficio','tone','foto','destaque','visivel','ordem'], ordem: 'ordem, id', slugDe: 'empresa' },
  vitrine:      { cols: ['participante_id','nome','categoria','titulo','tag','emoji','tone','ativo','ordem'], ordem: 'ordem, id' },
  blog_posts:   { cols: ['slug','titulo','resumo','conteudo','tag','thumb','autor','publicado','publicado_em'], ordem: 'COALESCE(publicado_em, criado_em) DESC', slugDe: 'titulo' },
  conexoes:     { cols: ['de_nome','de_href','para_nome','para_href','tipo','rotulo'], ordem: 'id' },
  mural:        { cols: ['autor_nome','tipo','texto','status'], ordem: 'id DESC' },
  feed_posts:   { cols: ['autor_nome','tone','texto','imagem','curtidas','comentarios','status'], ordem: 'id DESC' },
};
function crudAdmin(res, tabela, id, m, corpo) {
  const t = ADMIN_TABELAS[tabela]; if (!t) return erro(res, 404, 'Recurso não encontrado');
  if (m === 'GET' && !id) return json(res, all(`SELECT * FROM ${tabela} ORDER BY ${t.ordem}`));
  if (m === 'GET') { const r = get(`SELECT * FROM ${tabela} WHERE id = ?`, id); return r ? json(res, r) : erro(res, 404, 'Não encontrado'); }
  if (m === 'DELETE' && id) { const r = run(`DELETE FROM ${tabela} WHERE id = ?`, id); return r.changes ? json(res, { ok: true }) : erro(res, 404, 'Não encontrado'); }
  if (m === 'POST' || (m === 'PUT' && id)) {
    const corpoSlug = () => {
      if (!t.slugDe) return;
      if (!corpo.slug) corpo.slug = corpo[t.slugDe] || '';
      let base = slugificar(corpo.slug) || tabela.slice(0, 4), s = base, i = 1;
      while (get(`SELECT 1 FROM ${tabela} WHERE slug = ? AND id != ?`, s, id || 0)) s = `${base}-${++i}`;
      corpo.slug = s;
    };
    corpoSlug();
    const cols = t.cols.filter(c => corpo[c] !== undefined);
    if (!cols.length) return erro(res, 400, 'Nada para salvar');
    if (m === 'PUT') {
      const r = run(`UPDATE ${tabela} SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map(c => normaliza(corpo[c])), id);
      return r.changes ? json(res, get(`SELECT * FROM ${tabela} WHERE id = ?`, id)) : erro(res, 404, 'Não encontrado');
    }
    const r = run(`INSERT INTO ${tabela} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map(c => normaliza(corpo[c])));
    return json(res, get(`SELECT * FROM ${tabela} WHERE id = ?`, Number(r.lastInsertRowid)), 201);
  }
  return erro(res, 405, 'Método não permitido');
}

/* ================= API ================= */
async function api(req, res, url, partes) {
  const m = req.method;
  const corpo = (m === 'POST' || m === 'PUT' || m === 'PATCH') ? await lerCorpo(req) : {};

  /* ---------- público ---------- */
  if (partes[1] === 'public') {
    const r = partes[2];
    if (r === 'lead' && m === 'POST') {
      const nome = String(corpo.nome || '').trim(), email = String(corpo.email || '').trim().toLowerCase();
      if (nome.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro(res, 400, 'Informe nome e e-mail válidos');
      const origem = corpo.origem === 'premium' ? 'premium' : 'cta';
      run('INSERT INTO leads (nome, empresa, email, telefone, origem) VALUES (?, ?, ?, ?, ?)', nome.slice(0, 80), String(corpo.empresa || '').slice(0, 80), email, String(corpo.telefone || '').slice(0, 30), origem);
      notificarEquipe('lead', `Novo lead${origem === 'premium' ? ' (lista premium)' : ''}: ${nome}`, '/admin#leads');
      return json(res, { ok: true }, 201);
    }
    if (r === 'feed' && partes[4] === 'like' && m === 'POST') {
      const id = Number(partes[3]); const p = get('SELECT * FROM feed_posts WHERE id = ?', id); if (!p) return erro(res, 404, 'Post não encontrado');
      const u = quem(req); const chave = u ? { col: 'usuario_id', val: u.id } : { col: 'anon', val: anonId(req) };
      const existe = get(`SELECT id FROM feed_likes WHERE post_id = ? AND ${chave.col} = ?`, id, chave.val);
      let curtido;
      if (existe) { run('DELETE FROM feed_likes WHERE id = ?', existe.id); curtido = false; }
      else { try { run(`INSERT INTO feed_likes (post_id, ${chave.col}) VALUES (?, ?)`, id, chave.val); } catch {} curtido = true; }
      const likes = p.curtidas + get('SELECT COUNT(*) n FROM feed_likes WHERE post_id = ?', id).n;
      return json(res, { likes, curtido });
    }
    if (r === 'agenda' && partes[3]) {
      const part = get('SELECT * FROM participantes WHERE slug = ? AND visivel = 1', partes[3]);
      if (!part || !part.agenda_ativa) return erro(res, 404, 'Esta participante não está com agendamento aberto.');
      if (partes[4] === 'horarios') return json(res, horariosLivres(part));
      if (partes[4] === 'agendar' && m === 'POST') {
        const serv = get('SELECT * FROM servicos WHERE id = ? AND participante_id = ? AND ativo = 1', Number(corpo.servico_id), part.id);
        if (!serv) return erro(res, 400, 'Escolha um serviço válido');
        const data = String(corpo.data || ''), hora = String(corpo.hora || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{1,2}:\d{2}$/.test(hora)) return erro(res, 400, 'Data ou horário inválidos');
        const diaLivre = horariosLivres(part).find(d => d.data === data);
        if (!diaLivre || !diaLivre.horas.includes(hora)) return erro(res, 409, 'Esse horário não está mais disponível. Escolha outro.');
        const usr = quem(req); const souMembro = usr && usr.papel === 'membro' && usr.status === 'ativa';
        const nome = souMembro ? usr.nome : String(corpo.nome || '').trim();
        if (nome.length < 2) return erro(res, 400, 'Informe seu nome');
        const temPrecoMembro = serv.preco_membro != null && serv.preco_membro !== '';
        const usouMembro = souMembro && temPrecoMembro;
        const preco = usouMembro ? Number(serv.preco_membro) : Number(serv.preco || 0);
        const r2 = run(`INSERT INTO agendamentos (participante_id, servico_id, servico_nome, usuario_id, cliente_nome, cliente_whatsapp, cliente_email, data, hora, duracao_min, preco_aplicado, membro, status)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'pendente')`,
          part.id, serv.id, serv.nome, souMembro ? usr.id : null, nome.slice(0, 80),
          String(corpo.whatsapp || (souMembro ? '' : '')).slice(0, 30), String(corpo.email || usr?.email || '').slice(0, 120),
          data, hora, serv.duracao_min, preco, usouMembro ? 1 : 0);
        notificar(part.usuario_id, 'agenda', `Novo agendamento: ${serv.nome} em ${formatarData(data)} às ${hora} — ${nome}`, '/painel#agenda');
        return json(res, { ok: true, status: 'pendente', preco, membro: usouMembro }, 201);
      }
      const usr = quem(req); const souMembro = usr && usr.papel === 'membro' && usr.status === 'ativa';
      const servicos = all('SELECT id, nome, descricao, duracao_min, preco, preco_membro FROM servicos WHERE participante_id = ? AND ativo = 1 ORDER BY ordem, id', part.id);
      return json(res, { empresa: part.empresa, slug: part.slug, aviso: part.agenda_aviso || '', sou_membro: !!souMembro, servicos });
    }
    if (r === 'evento' && partes[4] === 'presenca' && m === 'POST') {
      const id = Number(partes[3]); if (!get('SELECT 1 FROM eventos WHERE id = ?', id)) return erro(res, 404, 'Evento não encontrado');
      const u = quem(req);
      try { run('INSERT INTO presencas (evento_id, usuario_id, nome, email) VALUES (?, ?, ?, ?)', id, u ? u.id : null, u ? u.nome : String(corpo.nome || ''), u ? u.email : String(corpo.email || '')); } catch {}
      return json(res, { ok: true }, 201);
    }
    return erro(res, 404, 'Rota pública não encontrada');
  }

  /* ---------- auth ---------- */
  if (partes[1] === 'auth') {
    if (partes[2] === 'login' && m === 'POST') {
      const email = String(corpo.email || '').trim().toLowerCase();
      const u = get('SELECT * FROM usuarios WHERE email = ?', email);
      if (!u || !confereSenha(corpo.senha, u.senha_hash)) return erro(res, 401, 'E-mail ou senha incorretos');
      if (u.status === 'suspensa') return erro(res, 403, 'Esta conta está suspensa. Fale com a equipe.');
      run(`UPDATE usuarios SET ultimo_acesso = datetime('now') WHERE id = ?`, u.id);
      return json(res, { token: assinar({ uid: u.id }), papel: u.papel, status: u.status, nome: u.nome });
    }
    if (partes[2] === 'cadastro' && m === 'POST') {
      const nome = String(corpo.nome || '').trim(), empresa = String(corpo.empresa || '').trim(), email = String(corpo.email || '').trim().toLowerCase();
      if (nome.length < 3) return erro(res, 400, 'Informe seu nome');
      if (empresa.length < 2) return erro(res, 400, 'Informe o nome da sua empresa/marca');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro(res, 400, 'E-mail inválido');
      if (String(corpo.senha || '').length < 6) return erro(res, 400, 'A senha precisa de pelo menos 6 caracteres');
      if (get('SELECT 1 FROM usuarios WHERE email = ?', email)) return erro(res, 409, 'Já existe uma conta com esse e-mail');
      let base = slugificar(empresa) || 'participante', slug = base, i = 1;
      while (get('SELECT 1 FROM participantes WHERE slug = ?', slug)) slug = `${base}-${++i}`;
      db.exec('BEGIN');
      try {
        const u = run('INSERT INTO usuarios (nome, email, senha_hash, papel, status) VALUES (?, ?, ?, ?, ?)', nome, email, hashSenha(corpo.senha), 'membro', 'pendente');
        run(`INSERT INTO participantes (usuario_id, slug, nome, empresa, categoria, cidade, instagram, whatsapp, descricao, beneficio, visivel) VALUES (?,?,?,?,?,?,?,?,?,?,0)`,
          Number(u.lastInsertRowid), slug, nome, empresa, String(corpo.categoria || 'Serviços'), String(corpo.cidade || ''), String(corpo.instagram || ''), String(corpo.whatsapp || ''), String(corpo.descricao || ''), String(corpo.beneficio || ''));
        db.exec('COMMIT');
        notificarEquipe('membro', `Nova participante: ${empresa} aguardando aprovação`, '/admin#membros');
        return json(res, { token: assinar({ uid: Number(u.lastInsertRowid) }), papel: 'membro', status: 'pendente', nome }, 201);
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
    if (partes[2] === 'me') { const u = quem(req); if (!u) return erro(res, 401, 'Sessão expirada'); const part = u.papel === 'membro' ? get('SELECT slug, visivel FROM participantes WHERE usuario_id = ?', u.id) : null; return json(res, { ...u, participante: part }); }
    return erro(res, 404, 'Rota não encontrada');
  }

  const u = quem(req);
  if (!u) return erro(res, 401, 'Faça login de novo');

  /* ---------- notificações (qualquer papel logado) ---------- */
  if (partes[1] === 'notificacoes') {
    if (m === 'GET') return json(res, {
      lista: all('SELECT * FROM notificacoes WHERE usuario_id = ? ORDER BY id DESC LIMIT 50', u.id),
      nao_lidas: get('SELECT COUNT(*) n FROM notificacoes WHERE usuario_id = ? AND lida = 0', u.id).n,
    });
    if (m === 'POST' && partes[2] === 'ler') {
      if (partes[3]) run('UPDATE notificacoes SET lida = 1 WHERE id = ? AND usuario_id = ?', Number(partes[3]), u.id);
      else run('UPDATE notificacoes SET lida = 1 WHERE usuario_id = ?', u.id);
      return json(res, { ok: true });
    }
    return erro(res, 404, 'Rota não encontrada');
  }

  /* ---------- conta (qualquer papel) ---------- */
  if (partes[1] === 'conta' && partes[2] === 'senha' && m === 'PUT') {
    const row = get('SELECT senha_hash FROM usuarios WHERE id = ?', u.id);
    if (!confereSenha(corpo.atual, row.senha_hash)) return erro(res, 400, 'A senha atual não confere');
    if (String(corpo.nova || '').length < 6) return erro(res, 400, 'A nova senha precisa de pelo menos 6 caracteres');
    run('UPDATE usuarios SET senha_hash = ? WHERE id = ?', hashSenha(corpo.nova), u.id);
    return json(res, { ok: true });
  }

  /* ---------- membro ---------- */
  if (partes[1] === 'membro') {
    if (u.papel !== 'membro') return erro(res, 403, 'Área das participantes');
    const part = get('SELECT * FROM participantes WHERE usuario_id = ?', u.id);
    if (!part) return erro(res, 404, 'Perfil não encontrado');
    return apiMembro(res, u, part, partes, m, corpo);
  }

  /* ---------- admin ---------- */
  if (partes[1] === 'admin') {
    if (!ehAdmin(u)) return erro(res, 403, 'Só para a equipe');
    return apiAdmin(res, u, partes, m, corpo);
  }

  /* ---------- superadmin ---------- */
  if (partes[1] === 'super') {
    if (!ehSuper(u)) return erro(res, 403, 'Só para o dono');
    return apiSuper(res, u, partes, m, corpo);
  }

  return erro(res, 404, 'Rota não encontrada');
}

/* fingerprint leve do visitante (sem cookie) para o like */
function anonId(req) {
  const base = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '') + '|' + (req.headers['user-agent'] || '');
  return crypto.createHash('sha256').update(base + L.SEGREDO).digest('hex').slice(0, 24);
}

/* ---------- API membro ---------- */
function apiMembro(res, u, part, partes, m, corpo) {
  const r = partes[2];
  if (r === 'resumo' && m === 'GET') return json(res, {
    perfil: part,
    feed: get('SELECT COUNT(*) n FROM feed_posts WHERE usuario_id = ?', u.id).n,
    escambo: get('SELECT COUNT(*) n FROM escambo WHERE usuario_id = ?', u.id).n,
    divulgacao: get('SELECT COUNT(*) n FROM divulgacao WHERE usuario_id = ?', u.id).n,
    mural: get('SELECT COUNT(*) n FROM mural WHERE usuario_id = ?', u.id).n,
    agenda_ativa: part.agenda_ativa,
    agend_pendentes: get("SELECT COUNT(*) n FROM agendamentos WHERE participante_id = ? AND status = 'pendente'", part.id).n,
    agend_total: get('SELECT COUNT(*) n FROM agendamentos WHERE participante_id = ?', part.id).n,
  });
  // ---- visão da comunidade (leitura) ----
  if (r === 'feed-comunidade' && m === 'GET') {
    const posts = all("SELECT * FROM feed_posts WHERE status = 'publicado' ORDER BY id DESC LIMIT 60");
    return json(res, posts.map(p => ({ id: p.id, autor_nome: p.autor_nome, tone: p.tone, texto: p.texto, comentarios: p.comentarios, criado_em: p.criado_em,
      curtidas: p.curtidas + get('SELECT COUNT(*) n FROM feed_likes WHERE post_id = ?', p.id).n,
      curtido: !!get('SELECT 1 FROM feed_likes WHERE post_id = ? AND usuario_id = ?', p.id, u.id),
      meu: p.usuario_id === u.id })));
  }
  if (r === 'escambo-comunidade' && m === 'GET') {
    return json(res, all(`SELECT e.id, e.ofereco, e.procuro, e.criado_em, e.usuario_id, p.empresa, p.nome, p.slug, p.whatsapp, p.instagram
      FROM escambo e JOIN participantes p ON p.usuario_id = e.usuario_id
      WHERE e.status = 'aberto' AND p.visivel = 1 ORDER BY e.id DESC LIMIT 100`).map(e => ({ ...e, meu: e.usuario_id === u.id })));
  }

  if (r === 'perfil') {
    if (m === 'GET') return json(res, part);
    if (m === 'PUT') {
      const cols = ['empresa','categoria','cidade','instagram','whatsapp','descricao','beneficio','tone','foto'].filter(c => corpo[c] !== undefined);
      if (cols.length) run(`UPDATE participantes SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map(c => corpo[c]), part.id);
      if (corpo.nome) run('UPDATE participantes SET nome = ? WHERE id = ?', String(corpo.nome).trim(), part.id);
      return json(res, get('SELECT * FROM participantes WHERE id = ?', part.id));
    }
  }
  // ---- serviços (catálogo de agendamento) ----
  if (r === 'servicos') {
    const id = partes[3] ? Number(partes[3]) : null;
    const cols = ['nome', 'descricao', 'duracao_min', 'preco', 'preco_membro', 'ativo', 'ordem'];
    if (m === 'GET') return json(res, all('SELECT * FROM servicos WHERE participante_id = ? ORDER BY ordem, id', part.id));
    if (m === 'POST' && !id) {
      const c = cols.filter(k => corpo[k] !== undefined);
      if (!String(corpo.nome || '').trim()) return erro(res, 400, 'Informe o nome do serviço');
      const rr = run(`INSERT INTO servicos (participante_id, ${c.join(', ')}) VALUES (?, ${c.map(() => '?').join(', ')})`, part.id, ...c.map(k => precoNulo(k, corpo[k])));
      return json(res, get('SELECT * FROM servicos WHERE id = ?', Number(rr.lastInsertRowid)), 201);
    }
    if (m === 'PUT' && id) {
      const c = cols.filter(k => corpo[k] !== undefined); if (!c.length) return erro(res, 400, 'Nada para salvar');
      const rr = run(`UPDATE servicos SET ${c.map(k => `${k} = ?`).join(', ')} WHERE id = ? AND participante_id = ?`, ...c.map(k => precoNulo(k, corpo[k])), id, part.id);
      return rr.changes ? json(res, get('SELECT * FROM servicos WHERE id = ?', id)) : erro(res, 404, 'Não encontrado');
    }
    if (m === 'DELETE' && id) { const rr = run('DELETE FROM servicos WHERE id = ? AND participante_id = ?', id, part.id); return rr.changes ? json(res, { ok: true }) : erro(res, 404, 'Não encontrado'); }
  }
  // ---- configuração da agenda ----
  if (r === 'agenda-config') {
    if (m === 'GET') return json(res, get('SELECT agenda_ativa, agenda_dias, agenda_horarios, agenda_aviso FROM participantes WHERE id = ?', part.id));
    if (m === 'PUT') {
      const cols = ['agenda_ativa', 'agenda_dias', 'agenda_horarios', 'agenda_aviso'].filter(k => corpo[k] !== undefined);
      if (cols.length) run(`UPDATE participantes SET ${cols.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, ...cols.map(k => normaliza(corpo[k])), part.id);
      return json(res, get('SELECT agenda_ativa, agenda_dias, agenda_horarios, agenda_aviso FROM participantes WHERE id = ?', part.id));
    }
  }
  // ---- agendamentos recebidos ----
  if (r === 'agendamentos') {
    const id = partes[3] ? Number(partes[3]) : null;
    if (m === 'GET') return json(res, all("SELECT * FROM agendamentos WHERE participante_id = ? ORDER BY (status = 'pendente') DESC, data, hora", part.id));
    if (m === 'POST' && id && partes[4] === 'status') {
      const st = ['confirmado', 'cancelado', 'concluido'].includes(corpo.status) ? corpo.status : null;
      if (!st) return erro(res, 400, 'Status inválido');
      const ag = get('SELECT * FROM agendamentos WHERE id = ? AND participante_id = ?', id, part.id);
      if (!ag) return erro(res, 404, 'Não encontrado');
      run('UPDATE agendamentos SET status = ? WHERE id = ?', st, id);
      if (ag.usuario_id) {
        const msg = st === 'confirmado' ? `Seu horário com ${part.empresa} (${ag.servico_nome}, ${formatarData(ag.data)} às ${ag.hora}) foi confirmado! ✅`
          : st === 'cancelado' ? `Seu horário com ${part.empresa} (${ag.servico_nome}, ${formatarData(ag.data)}) foi cancelado.`
          : `Seu atendimento com ${part.empresa} foi concluído. 💜`;
        notificar(ag.usuario_id, 'agenda', msg, '/painel');
      }
      return json(res, { ok: true });
    }
  }

  const ativa = u.status === 'ativa';
  // feed / escambo / divulgacao / mural — do próprio membro
  const minhasTabelas = {
    feed: { tabela: 'feed_posts', cols: ['texto', 'imagem'], criar: c => ({ autor_nome: `${part.nome.split(' ')[0]} · ${part.empresa}`, tone: part.tone, status: ativa ? 'publicado' : 'pendente' }) },
    escambo: { tabela: 'escambo', cols: ['ofereco', 'procuro', 'status'] },
    divulgacao: { tabela: 'divulgacao', cols: ['instagram', 'servico', 'material', 'status'] },
    mural: { tabela: 'mural', cols: ['tipo', 'texto'], criar: c => ({ autor_nome: `${part.nome.split(' ')[0]} · ${part.empresa}`, status: ativa ? 'publicado' : 'pendente' }) },
  };
  const mt = minhasTabelas[r];
  if (mt) {
    const id = partes[3] ? Number(partes[3]) : null;
    if (m === 'GET') return json(res, all(`SELECT * FROM ${mt.tabela} WHERE usuario_id = ? ORDER BY id DESC`, u.id));
    if (m === 'POST' && !id) {
      const base = mt.criar ? mt.criar(corpo) : {};
      const campos = { ...base }; mt.cols.forEach(c => { if (corpo[c] !== undefined) campos[c] = corpo[c]; });
      campos.usuario_id = u.id;
      const ks = Object.keys(campos);
      const rr = run(`INSERT INTO ${mt.tabela} (${ks.join(', ')}) VALUES (${ks.map(() => '?').join(', ')})`, ...ks.map(k => normaliza(campos[k])));
      const novo = get(`SELECT * FROM ${mt.tabela} WHERE id = ?`, Number(rr.lastInsertRowid));
      if ((r === 'feed' || r === 'mural') && novo.status === 'pendente') notificarEquipe('moderacao', `${part.empresa} publicou no ${r === 'feed' ? 'feed' : 'mural'} — aguardando aprovação`, '/admin#moderacao');
      return json(res, novo, 201);
    }
    if (m === 'PUT' && id) {
      const cols = mt.cols.filter(c => corpo[c] !== undefined); if (!cols.length) return erro(res, 400, 'Nada para salvar');
      const rr = run(`UPDATE ${mt.tabela} SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ? AND usuario_id = ?`, ...cols.map(c => normaliza(corpo[c])), id, u.id);
      return rr.changes ? json(res, get(`SELECT * FROM ${mt.tabela} WHERE id = ?`, id)) : erro(res, 404, 'Não encontrado');
    }
    if (m === 'DELETE' && id) { const rr = run(`DELETE FROM ${mt.tabela} WHERE id = ? AND usuario_id = ?`, id, u.id); return rr.changes ? json(res, { ok: true }) : erro(res, 404, 'Não encontrado'); }
  }
  return erro(res, 404, 'Rota não encontrada');
}

/* ---------- API admin ---------- */
function apiAdmin(res, u, partes, m, corpo) {
  const r = partes[2];
  if (r === 'resumo' && m === 'GET') return json(res, {
    membros_pendentes: get("SELECT COUNT(*) n FROM usuarios WHERE papel = 'membro' AND status = 'pendente'").n,
    membros_ativos: get("SELECT COUNT(*) n FROM usuarios WHERE papel = 'membro' AND status = 'ativa'").n,
    participantes: get('SELECT COUNT(*) n FROM participantes WHERE visivel = 1').n,
    lugares: get('SELECT COUNT(*) n FROM lugares').n,
    eventos: get('SELECT COUNT(*) n FROM eventos').n,
    posts_blog: get('SELECT COUNT(*) n FROM blog_posts').n,
    feed_pendente: get("SELECT COUNT(*) n FROM feed_posts WHERE status = 'pendente'").n,
    mural_pendente: get("SELECT COUNT(*) n FROM mural WHERE status = 'pendente'").n,
    leads: get('SELECT COUNT(*) n FROM leads WHERE visto = 0').n,
  });
  // moderação de membros
  if (r === 'membros') {
    if (m === 'GET') return json(res, all(`SELECT u.id, u.nome, u.email, u.status, u.criado_em, p.slug, p.empresa, p.categoria, p.cidade
      FROM usuarios u LEFT JOIN participantes p ON p.usuario_id = u.id WHERE u.papel = 'membro' ORDER BY u.status = 'pendente' DESC, u.id DESC`));
    const id = Number(partes[3]); const acao = partes[4];
    if (m === 'POST' && id) {
      if (acao === 'aprovar') { run("UPDATE usuarios SET status = 'ativa' WHERE id = ? AND papel = 'membro'", id); run('UPDATE participantes SET visivel = 1 WHERE usuario_id = ?', id); notificar(id, 'aprovacao', 'Seu cadastro foi aprovado! Seu perfil já está no diretório da comunidade. 💜', '/painel'); return json(res, { ok: true }); }
      if (acao === 'suspender') { run("UPDATE usuarios SET status = 'suspensa' WHERE id = ? AND papel = 'membro'", id); run('UPDATE participantes SET visivel = 0 WHERE usuario_id = ?', id); notificar(id, 'moderacao', 'Sua conta foi suspensa. Fale com a equipe da comunidade.', '/painel'); return json(res, { ok: true }); }
      if (acao === 'reativar') { run("UPDATE usuarios SET status = 'ativa' WHERE id = ? AND papel = 'membro'", id); run('UPDATE participantes SET visivel = 1 WHERE usuario_id = ?', id); notificar(id, 'aprovacao', 'Sua conta foi reativada. Bem-vinda de volta! 💜', '/painel'); return json(res, { ok: true }); }
    }
    return erro(res, 404, 'Ação inválida');
  }
  // moderação (mudar status) de feed/mural/escambo/divulgacao
  if (['feed','mural','escambo','divulgacao'].includes(r) && partes[3] === 'moderar') {
    const tabela = { feed: 'feed_posts', mural: 'mural', escambo: 'escambo', divulgacao: 'divulgacao' }[r];
    if (m === 'GET') return json(res, all(`SELECT * FROM ${tabela} ORDER BY id DESC LIMIT 300`));
    return erro(res, 405, 'Método não permitido');
  }
  if (['feed','mural','escambo','divulgacao'].includes(r) && partes[3] && partes[4] === 'status' && m === 'POST') {
    const tabela = { feed: 'feed_posts', mural: 'mural', escambo: 'escambo', divulgacao: 'divulgacao' }[r];
    const id = Number(partes[3]), st = String(corpo.status || '').trim();
    const dono = (get(`SELECT usuario_id FROM ${tabela} WHERE id = ?`, id) || {}).usuario_id;
    run(`UPDATE ${tabela} SET status = ? WHERE id = ?`, st, id);
    const nomes = { feed: 'publicação no feed', mural: 'recado no mural', escambo: 'troca de escambo', divulgacao: 'pedido de divulgação' };
    if (dono && st === 'oculto') notificar(dono, 'moderacao', `Sua ${nomes[r]} foi ocultada pela moderação.`, '/painel');
    if (dono && st === 'publicado') notificar(dono, 'aprovacao', `Sua ${nomes[r]} foi aprovada e está no ar. 💜`, '/painel');
    return json(res, { ok: true });
  }
  // leads
  if (r === 'leads') {
    if (m === 'GET') return json(res, all('SELECT * FROM leads ORDER BY id DESC LIMIT 500'));
    if (m === 'POST' && partes[3] === 'visto') { run('UPDATE leads SET visto = 1'); return json(res, { ok: true }); }
    if (m === 'DELETE' && partes[3]) { run('DELETE FROM leads WHERE id = ?', Number(partes[3])); return json(res, { ok: true }); }
  }
  // CRUD de conteúdo
  if (ADMIN_TABELAS[r]) return crudAdmin(res, r, partes[3] ? Number(partes[3]) : null, m, corpo);
  // listas auxiliares (para selects do painel)
  if (r === 'opcoes' && m === 'GET') return json(res, {
    lugares: all('SELECT id, nome FROM lugares ORDER BY nome'),
    participantes: all('SELECT id, empresa, slug FROM participantes ORDER BY empresa'),
  });
  return erro(res, 404, 'Rota não encontrada');
}

/* ---------- API superadmin ---------- */
function apiSuper(res, u, partes, m, corpo) {
  const r = partes[2];
  if (r === 'config') {
    if (m === 'GET') return json(res, cfgAll());
    if (m === 'PUT') { for (const [k, v] of Object.entries(corpo || {})) cfgSet(k, v); return json(res, cfgAll()); }
  }
  if (r === 'contas') {
    if (m === 'GET') return json(res, all("SELECT id, nome, email, papel, status, ultimo_acesso, criado_em FROM usuarios WHERE papel IN ('superadmin','admin') ORDER BY papel, id"));
    if (m === 'POST' && !partes[3]) {
      const nome = String(corpo.nome || '').trim(), email = String(corpo.email || '').trim().toLowerCase();
      if (nome.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro(res, 400, 'Informe nome e e-mail válidos');
      if (String(corpo.senha || '').length < 6) return erro(res, 400, 'Senha de ao menos 6 caracteres');
      if (get('SELECT 1 FROM usuarios WHERE email = ?', email)) return erro(res, 409, 'Já existe conta com esse e-mail');
      const papel = corpo.papel === 'superadmin' ? 'superadmin' : 'admin';
      run('INSERT INTO usuarios (nome, email, senha_hash, papel, status) VALUES (?, ?, ?, ?, ?)', nome, email, hashSenha(corpo.senha), papel, 'ativa');
      return json(res, { ok: true }, 201);
    }
    const id = Number(partes[3]);
    if (m === 'POST' && id && partes[4] === 'status') { if (id === u.id) return erro(res, 400, 'Você não pode alterar a própria conta aqui'); run('UPDATE usuarios SET status = ? WHERE id = ?', corpo.status === 'suspensa' ? 'suspensa' : 'ativa', id); return json(res, { ok: true }); }
    if (m === 'DELETE' && id) { if (id === u.id) return erro(res, 400, 'Você não pode remover a própria conta'); run("DELETE FROM usuarios WHERE id = ? AND papel IN ('admin','superadmin')", id); return json(res, { ok: true }); }
  }
  if (r === 'visitas' && m === 'GET') {
    return json(res, {
      hoje: get('SELECT COALESCE(SUM(n),0) s FROM visitas WHERE dia = ?', hoje()).s,
      total: get('SELECT COALESCE(SUM(n),0) s FROM visitas').s,
      por_dia: all("SELECT dia, SUM(n) n FROM visitas WHERE dia >= date('now','-29 days') GROUP BY dia ORDER BY dia"),
      top_paths: all('SELECT path, SUM(n) n FROM visitas GROUP BY path ORDER BY n DESC LIMIT 15'),
    });
  }
  return erro(res, 404, 'Rota não encontrada');
}

/* ================= páginas ================= */
const PAGINAS_PROTEGIDAS = { '/painel': 'painel.html', '/admin': 'admin.html', '/superadmin': 'superadmin.html' };

async function roteador(req, res) {
  let url;
  try { url = new URL(req.url, SITE_URL); } catch { return html(res, R.pagina404(), 404); }
  const caminho = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
  const partes = caminho.split('/').filter(Boolean);

  // healthcheck (Docker/Dokploy)
  if (caminho === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('ok'); }

  // API
  if (partes[0] === 'api') { try { return await api(req, res, url, ['api', ...partes.slice(1)]); } catch (e) { return erro(res, e.status || 500, e.message || 'Erro no servidor'); } }

  if (req.method !== 'GET' && req.method !== 'HEAD') return erro(res, 405, 'Método não permitido');

  // estáticos (css/js/img) e uploads
  if (['css', 'js', 'img', 'favicon.ico', 'favicon.svg', 'robots.txt', 'manifest.webmanifest', 'sw.js'].includes(partes[0])) { if (servirArquivo(req, res, caminho)) return; return html(res, R.pagina404(), 404); }
  if (partes[0] === 'uploads') { if (servirArquivo(req, res, partes.slice(1).join('/'), UPLOAD_DIR)) return; return html(res, R.pagina404(), 404); }

  // páginas de app (login, cadastro, painéis) — HTML estático guiado por /api
  if (caminho === '/entrar' || caminho === '/cadastro') { if (servirArquivo(req, res, caminho.slice(1) + '.html')) return; }
  if (caminho === '/sair') { return html(res, `<!doctype html><meta charset=utf-8><script>try{localStorage.removeItem('enc_token')}catch(e){};location.href='/'</script>`); }
  if (PAGINAS_PROTEGIDAS[caminho]) { if (servirArquivo(req, res, PAGINAS_PROTEGIDAS[caminho])) return; }

  // páginas públicas SSR
  if (caminho === '/') { contarVisita('/'); return html(res, R.home()); }
  if (caminho === '/blog') { contarVisita('/blog'); return html(res, R.paginaBlogIndex()); }
  if (partes[0] === 'blog' && partes[1]) { const p = R.paginaBlogPost(partes[1]); if (p) { contarVisita(caminho); return html(res, p); } return html(res, R.pagina404(), 404); }
  if (partes[0] === 'lugares' && partes[1]) { const p = R.paginaLugar(partes[1]); if (p) { contarVisita(caminho); return html(res, p); } return html(res, R.pagina404(), 404); }
  if (partes[0] === 'participantes' && partes[1]) { const p = R.paginaParticipante(partes[1]); if (p) { contarVisita(caminho); return html(res, p); } return html(res, R.pagina404(), 404); }
  if (partes[0] === 'agendar' && partes[1]) { const p = R.paginaAgendar(partes[1]); if (p) { contarVisita(caminho); return html(res, p); } return html(res, R.pagina404(), 404); }

  return html(res, R.pagina404(), 404);
}

http.createServer((req, res) => { roteador(req, res).catch(e => { try { erro(res, 500, 'Erro no servidor'); } catch {} console.error(e); }); })
  .listen(PORT, () => console.log(`encontro.me no ar em ${SITE_URL}`));
