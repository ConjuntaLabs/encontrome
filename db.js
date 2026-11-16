/* encontro.me — banco (Node 22 + node:sqlite) e helpers de consulta.
   Reutilizado por server.js e seed.js. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'encontrome.sqlite');
const UPLOAD_DIR = path.join(path.dirname(DB_PATH), 'uploads'); // sempre ao lado do banco (sobrevive no volume do Railway)
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'membro',          -- superadmin | admin | membro
  status TEXT NOT NULL DEFAULT 'pendente',        -- pendente | ativa | suspensa
  ultimo_acesso TEXT,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS participantes (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER UNIQUE REFERENCES usuarios(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  nome TEXT NOT NULL,                              -- nome da empreendedora
  empresa TEXT NOT NULL,
  categoria TEXT DEFAULT 'Serviços',
  cidade TEXT DEFAULT '',
  instagram TEXT DEFAULT '',
  whatsapp TEXT DEFAULT '',
  descricao TEXT DEFAULT '',
  beneficio TEXT DEFAULT '',
  tone INTEGER DEFAULT 0,
  foto TEXT DEFAULT '',
  destaque INTEGER DEFAULT 0,                      -- aparece com prioridade
  visivel INTEGER DEFAULT 1,
  ordem INTEGER DEFAULT 0,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS lugares (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  nome TEXT NOT NULL,
  tipo TEXT DEFAULT 'Espaço',
  emoji TEXT DEFAULT '📍',
  tone INTEGER DEFAULT 0,
  bairro TEXT DEFAULT '',
  cidade TEXT DEFAULT '',
  capacidade TEXT DEFAULT '',
  instagram TEXT DEFAULT '',
  endereco TEXT DEFAULT '',
  descricao TEXT DEFAULT '',
  beneficios TEXT DEFAULT '[]',                    -- JSON array
  foto TEXT DEFAULT '',
  visivel INTEGER DEFAULT 1,
  ordem INTEGER DEFAULT 0,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY,
  dia TEXT NOT NULL,
  mes TEXT NOT NULL,
  ano TEXT DEFAULT '',
  titulo TEXT NOT NULL,
  hora TEXT DEFAULT '',
  lugar_id INTEGER REFERENCES lugares(id) ON DELETE SET NULL,
  area TEXT DEFAULT '',
  emoji TEXT DEFAULT '📅',
  tone INTEGER DEFAULT 0,
  descricao TEXT DEFAULT '',
  link_inscricao TEXT DEFAULT '',
  data_iso TEXT DEFAULT '',                        -- para ordenar
  visivel INTEGER DEFAULT 1,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS presencas (
  id INTEGER PRIMARY KEY,
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  nome TEXT DEFAULT '', email TEXT DEFAULT '',
  criado_em TEXT DEFAULT (datetime('now')),
  UNIQUE(evento_id, usuario_id));

CREATE TABLE IF NOT EXISTS vitrine (
  id INTEGER PRIMARY KEY,
  participante_id INTEGER REFERENCES participantes(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,                              -- nome da marca exibido
  categoria TEXT DEFAULT '',
  titulo TEXT DEFAULT '',                          -- texto da oferta
  tag TEXT DEFAULT 'Benefício',
  emoji TEXT DEFAULT '✨',
  tone INTEGER DEFAULT 0,
  ativo INTEGER DEFAULT 1,
  ordem INTEGER DEFAULT 0,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS feed_posts (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
  autor_nome TEXT DEFAULT '',                      -- "Lara · Lara Moda"
  tone INTEGER DEFAULT 0,
  texto TEXT NOT NULL,
  imagem TEXT DEFAULT '',
  curtidas INTEGER DEFAULT 0,                       -- base de exibição (soma com feed_likes reais)
  comentarios INTEGER DEFAULT 0,
  status TEXT DEFAULT 'publicado',                 -- publicado | oculto | pendente
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS feed_likes (
  id INTEGER PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
  anon TEXT DEFAULT '',                            -- fingerprint leve p/ visitante
  criado_em TEXT DEFAULT (datetime('now')),
  UNIQUE(post_id, usuario_id), UNIQUE(post_id, anon));

CREATE TABLE IF NOT EXISTS escambo (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
  ofereco TEXT NOT NULL,
  procuro TEXT NOT NULL,
  status TEXT DEFAULT 'aberto',                    -- aberto | fechado | oculto
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS divulgacao (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
  instagram TEXT NOT NULL,
  servico TEXT DEFAULT '',
  material TEXT DEFAULT '',
  status TEXT DEFAULT 'aberto',                    -- aberto | em_dupla | concluido | oculto
  dupla_id INTEGER,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS mural (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
  autor_nome TEXT DEFAULT '',
  tipo TEXT NOT NULL,                              -- procuro | indico | parceria
  texto TEXT NOT NULL,
  status TEXT DEFAULT 'publicado',                 -- publicado | oculto | pendente
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS conexoes (
  id INTEGER PRIMARY KEY,
  de_nome TEXT NOT NULL,                           -- quem gerou a conexão
  de_href TEXT DEFAULT '',
  para_nome TEXT NOT NULL,
  para_href TEXT DEFAULT '',
  tipo TEXT NOT NULL DEFAULT 'buy',                -- buy | rec | part
  rotulo TEXT DEFAULT '',                          -- "contratou", "indicou"...
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS blog_posts (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  titulo TEXT NOT NULL,
  resumo TEXT DEFAULT '',
  conteudo TEXT DEFAULT '',
  tag TEXT DEFAULT '',
  thumb INTEGER DEFAULT 1,                          -- 1..3 (gradiente)
  autor TEXT DEFAULT 'Equipe encontro.me',
  publicado INTEGER DEFAULT 0,
  publicado_em TEXT,
  atualizado_em TEXT DEFAULT (datetime('now')),
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  empresa TEXT DEFAULT '',
  email TEXT NOT NULL,
  telefone TEXT DEFAULT '',
  origem TEXT DEFAULT 'cta',                        -- cta | premium
  obs TEXT DEFAULT '',
  visto INTEGER DEFAULT 0,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS servicos (
  id INTEGER PRIMARY KEY,
  participante_id INTEGER NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  descricao TEXT DEFAULT '',
  duracao_min INTEGER DEFAULT 60,
  preco REAL DEFAULT 0,
  preco_membro REAL,                               -- NULL = sem desconto para membros
  ativo INTEGER DEFAULT 1,
  ordem INTEGER DEFAULT 0,
  criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS agendamentos (
  id INTEGER PRIMARY KEY,
  participante_id INTEGER NOT NULL REFERENCES participantes(id) ON DELETE CASCADE,
  servico_id INTEGER REFERENCES servicos(id) ON DELETE SET NULL,
  servico_nome TEXT DEFAULT '',                    -- congela o nome na hora da reserva
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,  -- membro que agendou (se logado)
  cliente_nome TEXT NOT NULL,
  cliente_whatsapp TEXT DEFAULT '',
  cliente_email TEXT DEFAULT '',
  data TEXT NOT NULL,                              -- YYYY-MM-DD
  hora TEXT NOT NULL,                              -- HH:MM
  duracao_min INTEGER DEFAULT 60,
  preco_aplicado REAL DEFAULT 0,
  membro INTEGER DEFAULT 0,                         -- 1 = pagou preço de membro
  status TEXT DEFAULT 'pendente',                   -- pendente | confirmado | cancelado | concluido
  obs TEXT DEFAULT '',
  criado_em TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS agend_part ON agendamentos(participante_id, data);

CREATE TABLE IF NOT EXISTS notificacoes (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo TEXT DEFAULT 'info',                         -- info | membro | lead | moderacao | aprovacao
  texto TEXT NOT NULL,
  link TEXT DEFAULT '',
  lida INTEGER DEFAULT 0,
  criado_em TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS notif_user ON notificacoes(usuario_id, lida);

CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT DEFAULT '');

CREATE TABLE IF NOT EXISTS visitas (
  dia TEXT NOT NULL,
  path TEXT NOT NULL,
  n INTEGER DEFAULT 0,
  PRIMARY KEY (dia, path));
`);

/* colunas que cheguem depois: ALTER só quando faltam */
function coluna(tabela, nome, def) {
  if (!db.prepare(`PRAGMA table_info(${tabela})`).all().some(c => c.name === nome))
    db.exec(`ALTER TABLE ${tabela} ADD COLUMN ${nome} ${def}`);
}

/* agenda da empreendedora (migrações) */
coluna('participantes', 'agenda_ativa', 'INTEGER DEFAULT 0');
coluna('participantes', 'agenda_dias', "TEXT DEFAULT '1,2,3,4,5'");          // 0=dom ... 6=sáb
coluna('participantes', 'agenda_horarios', "TEXT DEFAULT '09:00,10:00,11:00,14:00,15:00,16:00'");
coluna('participantes', 'agenda_aviso', "TEXT DEFAULT ''");                   // recado exibido no agendamento

/* statements em cache */
const stmts = new Map();
const q = sql => { let s = stmts.get(sql); if (!s) { s = db.prepare(sql); stmts.set(sql, s); } return s; };
const all = (sql, ...a) => q(sql).all(...a);
const get = (sql, ...a) => q(sql).get(...a);
const run = (sql, ...a) => q(sql).run(...a);

/* config como key/value com defaults */
const cfgGet = (chave, def = '') => { const r = get('SELECT valor FROM config WHERE chave = ?', chave); return r ? r.valor : def; };
const cfgSet = (chave, valor) => run('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', chave, String(valor));
const cfgAll = () => Object.fromEntries(all('SELECT chave, valor FROM config').map(r => [r.chave, r.valor]));

module.exports = { db, DATA_DIR, DB_PATH, UPLOAD_DIR, coluna, q, all, get, run, cfgGet, cfgSet, cfgAll };
