import fs from 'node:fs';
const svg = fs.readFileSync('public/img/logo.svg','utf8');
// extrai paths na ordem, com d e fill
const paths = [...svg.matchAll(/<path\s+d="([^"]+)"\s+fill="([^"]+)"/g)].map(m=>({d:m[1],fill:m[2]}));
console.error('paths encontrados:', paths.length);
// ordem conhecida: 0..9 = palavra "ncontro.me", 10..11 = símbolo, 12 = assinatura
const palavra = paths.slice(0,10);
const simbolo = paths.slice(10,12);
const assinatura = paths[12];
// --- header logo: símbolo + palavra (sem assinatura), letras com classe .lw ---
const simboloG = `<g class="ls">${simbolo.map(p=>`<path d="${p.d}" fill="${p.fill}"/>`).join('')}</g>`;
const palavraG = `<g class="lw-wrap">${palavra.map(p=>`<path class="lw" d="${p.d}" fill="${p.fill}"/>`).join('')}</g>`;
const LOGO_HEADER = `<svg class="brand-logo" viewBox="0 0 732 82" role="img" aria-label="encontro.me" xmlns="http://www.w3.org/2000/svg">${simboloG}${palavraG}</svg>`;
// --- símbolo isolado (ícone/footer), em branco opcional via currentColor ---
const LOGO_SYMBOL = `<svg class="brand-sym" viewBox="0 0 100 80" role="img" aria-label="encontro.me" xmlns="http://www.w3.org/2000/svg">${simbolo.map(p=>`<path d="${p.d}" fill="${p.fill}"/>`).join('')}</svg>`;
// --- ícone app (512): símbolo branco centralizado em quadrado roxo arredondado ---
// símbolo ocupa x0..100 y0..80; centraliza num 512 com padding
const icon = `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="112" fill="#4A15BD"/><g transform="translate(140 176) scale(2.3)" fill="#ffffff">${simbolo.map(p=>`<path d="${p.d}"/>`).join('')}</g></svg>`;
fs.writeFileSync('public/img/icon.svg', icon);
fs.writeFileSync('logosvg.js', `/* encontro.me — markup do logo (gerado de public/img/logo.svg por scripts/gen-logo.mjs) */\n'use strict';\nmodule.exports = {\n  LOGO_HEADER: ${JSON.stringify(LOGO_HEADER)},\n  LOGO_SYMBOL: ${JSON.stringify(LOGO_SYMBOL)}\n};\n`);
console.error('gerado: logosvg.js, public/img/icon.svg');
console.error('símbolo paths:', simbolo.map(p=>p.d.slice(0,8)));
console.error('assinatura y de amostra:', assinatura.d.slice(0,20));
