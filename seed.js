/* encontro.me — seed. Popula o banco com o conteúdo atual da landing.
   Uso: node seed.js            (semeia o que estiver faltando)
        node seed.js --reset     (apaga tudo e recria) */
'use strict';
const { db, all, get, run, cfgGet, cfgSet } = require('./db');
const { hashSenha, slugificar } = require('./lib');

const RESET = process.argv.includes('--reset');
if (RESET) {
  for (const t of ['feed_likes','feed_posts','presencas','eventos','vitrine','escambo','divulgacao','mural','conexoes','blog_posts','leads','participantes','lugares','visitas'])
    db.exec(`DELETE FROM ${t}`);
  db.exec(`DELETE FROM usuarios WHERE papel = 'membro' OR email LIKE '%@encontro.me'`);
  console.log('· reset: conteúdo apagado');
}

/* ---------- usuários base ---------- */
function ensureUser({ email, senha, nome, papel, status }) {
  const e = email.toLowerCase();
  let u = get('SELECT * FROM usuarios WHERE email = ?', e);
  if (!u) { run('INSERT INTO usuarios (nome, email, senha_hash, papel, status) VALUES (?, ?, ?, ?, ?)', nome, e, hashSenha(senha), papel, status); u = get('SELECT * FROM usuarios WHERE email = ?', e); console.log('· usuário', papel, e); }
  return u;
}
// Contas demo (senhas fracas conhecidas) só fora de produção. Em produção o dono
// entra por SUPERADMIN_EMAIL/SUPERADMIN_SENHA; force com SEED_DEMO=1 se precisar.
const DEMO = process.env.SEED_DEMO === '1' || process.env.NODE_ENV !== 'production';
const SUPER_EMAIL = (process.env.SUPERADMIN_EMAIL || 'thiagovernetti@gmail.com');
const SUPER_SENHA = process.env.SUPERADMIN_SENHA || (DEMO ? 'super-local' : '');
if (SUPER_SENHA) ensureUser({ email: SUPER_EMAIL, senha: SUPER_SENHA, nome: 'Thiago (dono)', papel: 'superadmin', status: 'ativa' });
else console.log('· superadmin: defina SUPERADMIN_EMAIL + SUPERADMIN_SENHA (nenhum dono criado neste boot)');
if (DEMO) ensureUser({ email: 'admin@encontro.me', senha: 'admin-local', nome: 'Gestora da comunidade', papel: 'admin', status: 'ativa' });

/* ---------- config (defaults só se faltarem) ---------- */
const DEFAULTS = {
  site_titulo: 'encontro.me — Conexões que geram negócios, oportunidades e crescimento',
  site_descricao: 'A comunidade de mulheres empreendedoras onde conexões viram negócios. Eventos, escambo, divulgação mútua, diretório e o Mapa das Conexões.',
  hero_eyebrow: 'comunidade · mulheres empreendedoras',
  hero_fixo: 'Conexões que geram',
  hero_palavras: 'negócios, parcerias, oportunidades, crescimento',
  hero_sub: 'A encontro.me é uma produtora de encontros: reúne mulheres empreendedoras, lugares parceiros e público para venderem juntas. Cada evento vira uma feira viva.',
  hero_quote: '"Quando uma mulher cresce sozinha é uma conquista. Quando cresce em comunidade, o impacto é muito maior."',
  impacto_empreendedoras: '250',
  impacto_negocios: '180',
  impacto_movimentado: '350',
  impacto_escambos: '85',
  impacto_divulgacoes: '120',
  premium_titulo: 'Para associadas que querem ir além',
  premium_sub: 'Uma camada exclusiva de desenvolvimento contínuo para acelerar seu negócio.',
  // toggles de seção
  sec_vitrine: '1', sec_eventos: '1', sec_lugares: '1', sec_feed: '1', sec_oportunidades: '1',
  sec_diretorio: '1', sec_conexoes: '1', sec_impacto: '1', sec_mapa: '1', sec_blog: '1', sec_premium: '1',
};
for (const [k, v] of Object.entries(DEFAULTS)) if (get('SELECT 1 FROM config WHERE chave = ?', k) == null) cfgSet(k, v);

/* ---------- lugares ---------- */
const LUGARES = [
  { slug:'cafe-35', nome:'Café 35', tipo:'Cafeteria', emoji:'☕', tone:0, bairro:'Centro', cidade:'São Paulo · SP', capacidade:'até 30 pessoas', instagram:'@cafe35', endereco:'Rua das Conexões, 35 · Centro', descricao:'Uma cafeteria acolhedora no coração da cidade, parceira da comunidade para cafés com networking e encontros mais intimistas. Ambiente leve, perfeito para conversas que viram negócio.', beneficios:['10% de desconto para participantes da comunidade','Espaço reservado para encontros do EncontroME','Wi-fi e tomadas para trabalhar à vontade'] },
  { slug:'espaco-lilas', nome:'Espaço Lilás', tipo:'Espaço de eventos', emoji:'💜', tone:1, bairro:'Zona Sul', cidade:'São Paulo · SP', capacidade:'até 80 pessoas', instagram:'@espacolilas', endereco:'Av. Empreendedoras, 1200 · Zona Sul', descricao:'Um espaço versátil e charmoso para os eventos da comunidade, ideal para o EncontroME Amigas e celebrações. Estrutura completa para receber as participantes com conforto.', beneficios:['Condição especial para eventos de associadas','Estrutura completa de som e luz','Estacionamento no local'] },
  { slug:'coworking-conexao', nome:'Coworking Conexão', tipo:'Coworking', emoji:'🤝', tone:2, bairro:'Vila Olímpia', cidade:'São Paulo · SP', capacidade:'até 50 pessoas', instagram:'@coworkingconexao', endereco:'Rua da Colaboração, 88 · Vila Olímpia', descricao:'Coworking moderno que sedia as Rodadas de Negócios, com salas de reunião e um ambiente colaborativo feito para conexões acontecerem.', beneficios:['Day-use gratuito na primeira visita','Salas de reunião para fechar parcerias','Café e copa inclusos'] },
  { slug:'auditorio-invictta', nome:'Auditório Invictta', tipo:'Auditório', emoji:'🎓', tone:3, bairro:'Centro', cidade:'São Paulo · SP', capacidade:'até 120 pessoas', instagram:'@invicttaimoveis', endereco:'Av. Central, 500 · Centro', descricao:'Auditório equipado para workshops e palestras, parceiro da comunidade nos eventos de capacitação. Estrutura audiovisual completa para grandes encontros.', beneficios:['Estrutura audiovisual completa','Condição parceira para workshops','Recepção dedicada aos participantes'] },
];
if (get('SELECT COUNT(*) n FROM lugares').n === 0) {
  LUGARES.forEach((l, i) => run(`INSERT INTO lugares (slug,nome,tipo,emoji,tone,bairro,cidade,capacidade,instagram,endereco,descricao,beneficios,ordem) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    l.slug, l.nome, l.tipo, l.emoji, l.tone, l.bairro, l.cidade, l.capacidade, l.instagram, l.endereco, l.descricao, JSON.stringify(l.beneficios), i));
  console.log('· lugares:', LUGARES.length);
}
const lugarId = slug => (get('SELECT id FROM lugares WHERE slug = ?', slug) || {}).id || null;

/* ---------- participantes (diretório) ---------- */
const PARTS = [
  { slug:'lara-moda', nome:'Lara Souza', empresa:'Lara Moda', categoria:'Moda', tone:0, cidade:'São Paulo · SP', instagram:'@laramoda', whatsapp:'(11) 90000-0001', descricao:'Moda autoral feminina, peças exclusivas produzidas em pequenos lotes com muito cuidado.', beneficio:'👗 Brinde exclusivo para associadas da comunidade' },
  { slug:'invictta-imobiliaria', nome:'Bia Martins', empresa:'Invictta Imobiliária', categoria:'Imóveis', tone:1, cidade:'Campinas · SP', instagram:'@invicttaimoveis', whatsapp:'(19) 90000-0002', descricao:'Consultoria imobiliária com foco em ajudar mulheres a conquistarem o primeiro imóvel.', beneficio:'🏠 Consultoria gratuita para participantes' },
  { slug:'croche-lara', nome:'Lara Pinto', empresa:'Crochê Lara', categoria:'Artesanato', tone:2, cidade:'Sorocaba · SP', instagram:'@crochelara', whatsapp:'(15) 90000-0003', descricao:'Peças artesanais em crochê feitas à mão, sob encomenda e com identidade própria.', beneficio:'🧶 Frete grátis durante o mês' },
  { slug:'cr-comunicacao', nome:'Camila Reis', empresa:'CR Comunicação', categoria:'Marketing', tone:3, cidade:'São Paulo · SP', instagram:'@crcomunicacao', whatsapp:'(11) 90000-0004', descricao:'Branding e gestão de redes sociais para pequenas marcas que querem crescer com consistência.', beneficio:'🎨 Diagnóstico de marca gratuito' },
  { slug:'marina-fotografia', nome:'Marina Lopes', empresa:'Marina Fotografia', categoria:'Serviços', tone:4, cidade:'Santos · SP', instagram:'@marinafoto', whatsapp:'(13) 90000-0005', descricao:'Fotografia de marca e ensaios profissionais para empreendedoras destacarem seus negócios.', beneficio:'📸 20% de desconto para a comunidade' },
  { slug:'studio-bella', nome:'Bella Cruz', empresa:'Studio Bella', categoria:'Beleza', tone:0, cidade:'São Paulo · SP', instagram:'@studiobella', whatsapp:'(11) 90000-0006', descricao:'Skincare natural e cuidados personalizados, com produtos pensados para cada tipo de pele.', beneficio:'💄 Amostra grátis na primeira visita' },
  { slug:'doce-encontro', nome:'Helena Dias', empresa:'Doce Encontro', categoria:'Alimentação', tone:1, cidade:'Jundiaí · SP', instagram:'@doceencontro', whatsapp:'(11) 90000-0007', descricao:'Confeitaria artesanal para eventos e presentes, com receitas afetivas e ingredientes selecionados.', beneficio:'🍰 Kit degustação com 15% off' },
  { slug:'viva-bem', nome:'Sofia Nunes', empresa:'Viva Bem', categoria:'Saúde', tone:2, cidade:'São Paulo · SP', instagram:'@vivabem', whatsapp:'(11) 90000-0008', descricao:'Nutrição e bem-estar para empreendedoras que querem cuidar da saúde sem abrir mão da rotina.', beneficio:'🥗 Primeira consulta como cortesia' },
  { slug:'mente-em-foco', nome:'Júlia Alves', empresa:'Mente em Foco', categoria:'Educação', tone:3, cidade:'Online', instagram:'@menteemfoco', whatsapp:'(11) 90000-0009', descricao:'Cursos de produtividade e gestão para autônomas organizarem o negócio e a vida.', beneficio:'🎓 Aula experimental gratuita' },
];
if (get('SELECT COUNT(*) n FROM participantes').n === 0) {
  PARTS.forEach((p, i) => run(`INSERT INTO participantes (slug,nome,empresa,categoria,cidade,instagram,whatsapp,descricao,beneficio,tone,visivel,ordem) VALUES (?,?,?,?,?,?,?,?,?,?,1,?)`,
    p.slug, p.nome, p.empresa, p.categoria, p.cidade, p.instagram, p.whatsapp, p.descricao, p.beneficio, p.tone, i));
  console.log('· participantes:', PARTS.length);
  // agenda de exemplo no perfil da Lara Moda (deixa o agendamento público /agendar/lara-moda vivo)
  run("UPDATE participantes SET agenda_ativa = 1, agenda_dias = '1,2,3,4,5,6', agenda_horarios = '09:00,10:00,11:00,14:00,15:00,16:00', agenda_aviso = 'Confirmo cada horário por WhatsApp. Membros da comunidade têm preço especial. 💜' WHERE slug = 'lara-moda'");
  const laraId = get("SELECT id FROM participantes WHERE slug = 'lara-moda'").id;
  [['Consultoria de estilo', 'Análise de estilo e cartela de cores', 60, 120, 90],
   ['Personal shopper', 'Acompanhamento de compras, por hora', 120, 250, 200],
   ['Ajuste de peça', 'Pequenos ajustes sob medida', 30, 60, null]]
    .forEach((s, i) => run('INSERT INTO servicos (participante_id, nome, descricao, duracao_min, preco, preco_membro, ordem) VALUES (?,?,?,?,?,?,?)', laraId, s[0], s[1], s[2], s[3], s[4], i));
  console.log('· agenda (Lara): 3 serviços');
  if (DEMO) {
    // contas-demo de membro + escambos, para testar a área logada (só fora de produção)
    const demo = ensureUser({ email: 'lara@encontro.me', senha: 'membro-local', nome: 'Lara Souza', papel: 'membro', status: 'ativa' });
    run('UPDATE participantes SET usuario_id = ? WHERE slug = ?', demo.id, 'lara-moda');
    run("INSERT INTO escambo (usuario_id, ofereco, procuro, status) VALUES (?, 'Consultoria de estilo (1h)', 'Design de identidade visual', 'aberto')", demo.id);
    const demo2 = ensureUser({ email: 'marina@encontro.me', senha: 'membro-local', nome: 'Marina Lopes', papel: 'membro', status: 'ativa' });
    run('UPDATE participantes SET usuario_id = ? WHERE slug = ?', demo2.id, 'marina-fotografia');
    run("INSERT INTO escambo (usuario_id, ofereco, procuro, status) VALUES (?, 'Ensaio de marca (fotos de produto)', 'Gestão de redes sociais', 'aberto')", demo2.id);
    console.log('· escambos-demo: 2 (Lara, Marina)');
  }
}
const partId = slug => (get('SELECT id FROM participantes WHERE slug = ?', slug) || {}).id || null;

/* ---------- eventos ---------- */
const EVENTOS = [
  { dia:'28', mes:'jun', titulo:'Café com Networking', hora:'09h00 às 11h30', lugar:'cafe-35', area:'Centro', emoji:'☕', tone:0 },
  { dia:'12', mes:'jul', titulo:'EncontroME Amigas', hora:'19h00 às 22h00', lugar:'espaco-lilas', area:'Zona Sul', emoji:'💜', tone:1 },
  { dia:'24', mes:'jul', titulo:'Rodada de Negócios', hora:'14h00 às 18h00', lugar:'coworking-conexao', area:'Vila Olímpia', emoji:'🤝', tone:2 },
  { dia:'09', mes:'ago', titulo:'Workshop de Vendas', hora:'09h00 às 12h00', lugar:'auditorio-invictta', area:'Centro', emoji:'🎓', tone:3 },
];
if (get('SELECT COUNT(*) n FROM eventos').n === 0) {
  EVENTOS.forEach(e => run(`INSERT INTO eventos (dia,mes,titulo,hora,lugar_id,area,emoji,tone) VALUES (?,?,?,?,?,?,?,?)`,
    e.dia, e.mes, e.titulo, e.hora, lugarId(e.lugar), e.area, e.emoji, e.tone));
  console.log('· eventos:', EVENTOS.length);
}

/* ---------- vitrine de benefícios ---------- */
const VITRINE = [
  { emoji:'☕', tone:0, categoria:'Alimentação', nome:'Café 35', titulo:'10% de desconto para participantes da comunidade.', tag:'Cupom ativo' },
  { emoji:'🏠', tone:1, categoria:'Imóveis', nome:'Invictta Imobiliária', titulo:'Consultoria gratuita para o primeiro imóvel.', tag:'Benefício' },
  { emoji:'🧶', tone:2, categoria:'Artesanato', nome:'Crochê Lara', titulo:'Frete grátis durante todo o mês.', tag:'Promoção' },
  { emoji:'💄', tone:3, categoria:'Beleza', nome:'Studio Bella', titulo:'Lançamento: linha de skincare natural.', tag:'Lançamento' },
  { emoji:'📸', tone:4, categoria:'Serviços', nome:'Marina Fotografia', titulo:'Ensaio de marca com 20% off para associadas.', tag:'Desconto' },
  { emoji:'👗', tone:0, categoria:'Moda', nome:'Lara Moda', titulo:'Nova coleção outono com brinde exclusivo.', tag:'Destaque' },
  { emoji:'🎨', tone:2, categoria:'Marketing', nome:'CR Comunicação', titulo:'Diagnóstico de marca gratuito este mês.', tag:'Benefício' },
  { emoji:'🍰', tone:1, categoria:'Alimentação', nome:'Doce Encontro', titulo:'Kit degustação com 15% para a comunidade.', tag:'Cupom' },
];
if (get('SELECT COUNT(*) n FROM vitrine').n === 0) {
  VITRINE.forEach((v, i) => run(`INSERT INTO vitrine (nome,categoria,titulo,tag,emoji,tone,ordem) VALUES (?,?,?,?,?,?,?)`,
    v.nome, v.categoria, v.titulo, v.tag, v.emoji, v.tone, i));
  console.log('· vitrine:', VITRINE.length);
}

/* ---------- feed ---------- */
const FEED = [
  { tone:0, autor:'Lara · Lara Moda', texto:'Hoje fechamos parceria com duas participantes do EncontroME! 💜 Juntas no kit de inverno.', curtidas:34, comentarios:8 },
  { tone:2, autor:'Camila · CR Comunicação', texto:'Procuro fornecedor de brindes personalizados para um evento em agosto. Alguma indicação da comunidade?', curtidas:12, comentarios:15 },
  { tone:3, autor:'Marina · Marina Fotografia', texto:'Lançamos nossa nova coleção de ensaios de marca! Quem quiser fechar com benefício de associada, chama. 📸', curtidas:47, comentarios:6 },
  { tone:1, autor:'Bia · Invictta Imobiliária', texto:'Que Rodada de Negócios incrível ontem. Saí com 3 reuniões marcadas. O escambo está vivo! ✨', curtidas:58, comentarios:11 },
];
if (get('SELECT COUNT(*) n FROM feed_posts').n === 0) {
  // insere em ordem inversa para o mais "recente" (Lara) ficar no topo
  [...FEED].reverse().forEach(p => run(`INSERT INTO feed_posts (autor_nome,tone,texto,curtidas,comentarios,status) VALUES (?,?,?,?,?,'publicado')`,
    p.autor, p.tone, p.texto, p.curtidas, p.comentarios));
  console.log('· feed:', FEED.length);
}

/* ---------- mural (procuro / indico / parceria) ---------- */
const MURAL = [
  { tipo:'procuro', texto:'Procuro designer para criação de catálogo.' },
  { tipo:'indico', texto:'Indico a empresa X para embalagens — atendimento impecável.' },
  { tipo:'procuro', texto:'Procuro fornecedor de brindes personalizados.' },
  { tipo:'parceria', texto:'Busco parceiras para kit de Dia das Mães.' },
  { tipo:'parceria', texto:'Espaço disponível para co-criação de evento.' },
  { tipo:'parceria', texto:'Patrocínio aberto para a próxima Rodada de Negócios.' },
];
if (get('SELECT COUNT(*) n FROM mural').n === 0) {
  MURAL.forEach(m => run(`INSERT INTO mural (tipo,texto,status) VALUES (?,?,'publicado')`, m.tipo, m.texto));
  console.log('· mural:', MURAL.length);
}

/* ---------- blog ---------- */
const BLOG = [
  { slug:'cafe-com-amigas-vira-parceria', titulo:'Como transformar um café com amigas em parceria de negócios', tag:'Networking', thumb:1, resumo:'O passo a passo das conexões que viram contrato.', conteudo:'Todo grande negócio começa por uma conversa. Dentro da comunidade, vemos isso acontecer toda semana.\n\n## Comece pelo relacionamento\nAntes de propor qualquer coisa, conheça a jornada da outra empreendedora. Pergunte, escute, encontre o ponto em comum.\n\n## Transforme afinidade em projeto\nQuando há confiança, uma ideia de parceria surge naturalmente. Combine entregas, prazos e o que cada uma ganha.' },
  { slug:'vender-em-comunidade', titulo:'Vender em comunidade: por que juntas vendemos mais', tag:'Vendas', thumb:2, resumo:'Estratégias de venda colaborativa para pequenas marcas.', conteudo:'Vender sozinha é caro e cansativo. Vender em comunidade multiplica o alcance de cada uma.\n\n## Divulgação mútua\nQuando você divulga outra marca e ela divulga a sua, as duas chegam a públicos novos sem gastar nada.\n\n## Eventos como feira viva\nCada encontro é uma vitrine. Leve seus produtos, conheça as outras e feche vendas no mesmo dia.' },
  { slug:'historia-de-escambo', titulo:'Da Lara Moda à CR Comunicação: uma história de escambo', tag:'Histórias', thumb:3, resumo:'Como uma troca virou crescimento para as duas marcas.', conteudo:'A Lara precisava de uma nova identidade visual. A Camila precisava renovar o guarda-roupa de trabalho.\n\n## A troca\nElas combinaram um escambo: roupas da Lara Moda por um projeto de branding da CR Comunicação. Sem dinheiro trocando de mãos.\n\n## O resultado\nHoje as duas são parceiras fixas e indicam uma à outra para toda a comunidade.' },
];
if (get('SELECT COUNT(*) n FROM blog_posts').n === 0) {
  BLOG.forEach(b => run(`INSERT INTO blog_posts (slug,titulo,resumo,conteudo,tag,thumb,publicado,publicado_em) VALUES (?,?,?,?,?,?,1,datetime('now'))`,
    b.slug, b.titulo, b.resumo, b.conteudo, b.tag, b.thumb));
  console.log('· blog:', BLOG.length);
}

/* ---------- conexões do mapa (relações reais entre participantes/lugares) ---------- */
const CONEX = [
  { de:'lara-moda', para:'cr-comunicacao', tipo:'buy', rotulo:'contratou' },
  { de:'cr-comunicacao', para:'invictta-imobiliaria', tipo:'rec', rotulo:'indicou' },
  { de:'invictta-imobiliaria', paraLugar:'espaco-lilas', tipo:'part', rotulo:'patrocinou' },
  { de:'marina-fotografia', para:'lara-moda', tipo:'buy', rotulo:'fotografou' },
  { de:'studio-bella', para:'cr-comunicacao', tipo:'buy', rotulo:'contratou' },
  { de:'marina-fotografia', para:'studio-bella', tipo:'part', rotulo:'parceria' },
];
if (get('SELECT COUNT(*) n FROM conexoes').n === 0) {
  const pNome = slug => (get('SELECT empresa FROM participantes WHERE slug = ?', slug) || {}).empresa || slug;
  const lNome = slug => (get('SELECT nome FROM lugares WHERE slug = ?', slug) || {}).nome || slug;
  CONEX.forEach(c => {
    const deNome = pNome(c.de), deHref = '/participantes/' + c.de;
    const paraNome = c.paraLugar ? lNome(c.paraLugar) : pNome(c.para);
    const paraHref = c.paraLugar ? '/lugares/' + c.paraLugar : '/participantes/' + c.para;
    run(`INSERT INTO conexoes (de_nome,de_href,para_nome,para_href,tipo,rotulo) VALUES (?,?,?,?,?,?)`,
      deNome, deHref, paraNome, paraHref, c.tipo, c.rotulo);
  });
  console.log('· conexões:', CONEX.length);
}

console.log('\nSeed concluído.');
if (DEMO) {
  console.log('  superadmin:', SUPER_EMAIL, '/', SUPER_SENHA === 'super-local' ? 'super-local (defina SUPERADMIN_SENHA)' : '(env)');
  console.log('  admin:      admin@encontro.me / admin-local');
  console.log('  membro:     lara@encontro.me / membro-local');
} else {
  console.log('  produção: contas demo desativadas. Dono via SUPERADMIN_EMAIL/SUPERADMIN_SENHA.');
}
