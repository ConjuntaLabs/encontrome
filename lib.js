/* encontro.me — helpers puros (sem estado de banco além do segredo em arquivo). */
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('./db');

/* segredo dos tokens: env ou arquivo gerado uma vez no volume */
const SEGREDO = process.env.SEGREDO || (() => {
  const f = path.join(DATA_DIR, '.segredo');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'));
  return fs.readFileSync(f, 'utf8').trim();
})();

const slugificar = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csv = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const soDigitos = s => String(s || '').replace(/\D/g, '');
const corta = (s, n) => (s = String(s || ''), s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[,.;:·\s-]+$/, '') + '…');
const hoje = () => new Date().toISOString().slice(0, 10);
const agora = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const codigo = (pref, n = 6) => pref + '-' + Array.from(crypto.randomBytes(n), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const initials = name => String(name || '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '·';
const fmtMoney = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* paleta de gradientes (idêntica ao main.js original) */
const TONES = [
  'linear-gradient(135deg,#5a22d6,#401970)',
  'linear-gradient(135deg,#C9B8F0,#4A15BD)',
  'linear-gradient(135deg,#F2A15E,#4A15BD)',
  'linear-gradient(135deg,#7c4ad6,#401970)',
  'linear-gradient(135deg,#f7b377,#4A15BD)'
];
const tone = i => TONES[((Number(i) || 0) % TONES.length + TONES.length) % TONES.length];

function hashSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return sal + ':' + crypto.scryptSync(String(senha), sal, 64).toString('hex');
}
function confereSenha(senha, hash) {
  const [sal, h] = String(hash).split(':');
  if (!sal || !h) return false;
  const a = crypto.scryptSync(String(senha), sal, 64), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function assinar(dados, dias = 30) {
  const corpo = Buffer.from(JSON.stringify({ ...dados, exp: Date.now() + dias * 864e5 })).toString('base64url');
  return corpo + '.' + crypto.createHmac('sha256', SEGREDO).update(corpo).digest('base64url');
}
function lerToken(t) {
  const [corpo, sig] = String(t || '').split('.');
  if (!corpo || !sig) return null;
  const certo = crypto.createHmac('sha256', SEGREDO).update(corpo).digest('base64url');
  if (sig.length !== certo.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(certo))) return null;
  try { const d = JSON.parse(Buffer.from(corpo, 'base64url').toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}

/* markdown mínimo para posts do blog: parágrafos, ## subtítulo, - lista, **negrito**, [txt](/link) */
function md(texto) {
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)/g, (_, a, u) => `<a href="${u}"${u.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${a}</a>`);
  return String(texto || '').replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => {
    if (b.startsWith('## ')) return `<h2>${inline(b.slice(3))}</h2>`;
    if (b.split('\n').every(l => /^- /.test(l))) return `<ul>${b.split('\n').map(l => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${inline(b).replace(/\n/g, '<br>')}</p>`;
  }).join('\n');
}
const minutosLeitura = t => Math.max(1, Math.round(String(t || '').split(/\s+/).length / 200));

module.exports = { SEGREDO, slugificar, esc, csv, soDigitos, corta, hoje, agora, codigo, initials, fmtMoney, TONES, tone, hashSenha, confereSenha, assinar, lerToken, md, minutosLeitura };
