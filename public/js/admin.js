/* encontro.me — lógica do painel admin. */
(async function () {
  'use strict';
  const { api, esc, el, toast, modal, campos, tabs, badge, confirmar } = window.A;
  document.getElementById('sair').onclick = window.A.logout;
  const me = await window.A.guard(['admin', 'superadmin']);
  document.getElementById('who').textContent = me.nome;
  if (me.papel === 'superadmin') document.getElementById('linkSuper').style.display = '';

  let OPC = { lugares: [], participantes: [] };
  try { OPC = await api('/api/admin/opcoes'); } catch {}

  /* --------- especificações dos formulários --------- */
  const F = {
    participantes: { titulo: 'participante', campos: [
      { k:'nome', label:'Nome' }, { k:'empresa', label:'Empresa / marca' },
      { k:'categoria', label:'Categoria' }, { k:'cidade', label:'Cidade' },
      { k:'instagram', label:'Instagram' }, { k:'whatsapp', label:'WhatsApp' },
      { k:'descricao', label:'Sobre', type:'textarea' }, { k:'beneficio', label:'Benefício' },
      { k:'tone', label:'Cor (0-4)', type:'number' }, { k:'ordem', label:'Ordem', type:'number' },
      { k:'destaque', label:'Destaque', type:'checkbox' }, { k:'visivel', label:'Visível no site', type:'checkbox' } ],
      colunas: r => `<td><b>${esc(r.nome)}</b><br><small>${esc(r.empresa)}</small></td><td>${esc(r.categoria)}</td><td>${esc(r.cidade||'—')}</td><td>${r.visivel?badge('visível','ok'):badge('oculto','off')}</td>`,
      cab: '<th>Participante</th><th>Categoria</th><th>Cidade</th><th>Status</th><th></th>' },
    lugares: { titulo: 'lugar', campos: [
      { k:'nome', label:'Nome' }, { k:'tipo', label:'Tipo' }, { k:'emoji', label:'Emoji' },
      { k:'bairro', label:'Bairro' }, { k:'cidade', label:'Cidade' }, { k:'capacidade', label:'Capacidade' },
      { k:'instagram', label:'Instagram' }, { k:'endereco', label:'Endereço' },
      { k:'descricao', label:'Descrição', type:'textarea' },
      { k:'beneficios', label:'Benefícios (um por linha)', type:'lines' },
      { k:'tone', label:'Cor (0-4)', type:'number' }, { k:'ordem', label:'Ordem', type:'number' }, { k:'visivel', label:'Visível', type:'checkbox' } ],
      colunas: r => `<td>${esc(r.emoji)} <b>${esc(r.nome)}</b></td><td>${esc(r.tipo)}</td><td>${esc(r.cidade||'—')}</td><td>${r.visivel?badge('visível','ok'):badge('oculto','off')}</td>`,
      cab: '<th>Lugar</th><th>Tipo</th><th>Cidade</th><th>Status</th><th></th>' },
    eventos: { titulo: 'evento', campos: [
      { k:'dia', label:'Dia' }, { k:'mes', label:'Mês (ex.: jul)' }, { k:'titulo', label:'Título' },
      { k:'hora', label:'Horário' }, { k:'lugar_id', label:'Lugar', type:'select', options:()=>[{v:'',t:'—'}].concat(OPC.lugares.map(l=>({v:l.id,t:l.nome}))) },
      { k:'area', label:'Área / bairro' }, { k:'emoji', label:'Emoji' }, { k:'tone', label:'Cor (0-4)', type:'number' },
      { k:'descricao', label:'Descrição', type:'textarea' }, { k:'link_inscricao', label:'Link de inscrição' }, { k:'visivel', label:'Visível', type:'checkbox' } ],
      colunas: r => `<td><b>${esc(r.dia)}/${esc(r.mes)}</b></td><td>${esc(r.titulo)}</td><td>${esc(r.hora||'—')}</td><td>${r.visivel?badge('visível','ok'):badge('oculto','off')}</td>`,
      cab: '<th>Data</th><th>Evento</th><th>Hora</th><th>Status</th><th></th>' },
    vitrine: { titulo: 'oferta', campos: [
      { k:'nome', label:'Marca' }, { k:'categoria', label:'Categoria' }, { k:'titulo', label:'Oferta (texto)' },
      { k:'tag', label:'Tag' }, { k:'emoji', label:'Emoji' }, { k:'tone', label:'Cor (0-4)', type:'number' },
      { k:'ordem', label:'Ordem', type:'number' }, { k:'ativo', label:'Ativo', type:'checkbox' } ],
      colunas: r => `<td>${esc(r.emoji)} <b>${esc(r.nome)}</b></td><td>${esc(r.categoria)}</td><td>${esc(r.tag)}</td><td>${r.ativo?badge('ativo','ok'):badge('off','off')}</td>`,
      cab: '<th>Marca</th><th>Categoria</th><th>Tag</th><th>Status</th><th></th>' },
    blog: { tabela:'blog_posts', titulo: 'artigo', campos: [
      { k:'titulo', label:'Título' }, { k:'tag', label:'Tag' }, { k:'thumb', label:'Capa (1-3)', type:'number' },
      { k:'resumo', label:'Resumo', type:'textarea' }, { k:'conteudo', label:'Conteúdo (## título, - lista, **negrito**)', type:'textarea' },
      { k:'autor', label:'Autor' }, { k:'publicado', label:'Publicado', type:'checkbox' } ],
      colunas: r => `<td><b>${esc(r.titulo)}</b></td><td>${esc(r.tag||'—')}</td><td>${r.publicado?badge('publicado','ok'):badge('rascunho','wait')}</td>`,
      cab: '<th>Título</th><th>Tag</th><th>Status</th><th></th>' },
    mural: { titulo: 'recado', campos: [
      { k:'autor_nome', label:'Autor (opcional)' }, { k:'tipo', label:'Tipo', type:'select', options:()=>[{v:'procuro',t:'Procuro'},{v:'indico',t:'Indico'},{v:'parceria',t:'Parceria'}] },
      { k:'texto', label:'Texto', type:'textarea' }, { k:'status', label:'Status', type:'select', options:()=>[{v:'publicado',t:'Publicado'},{v:'oculto',t:'Oculto'},{v:'pendente',t:'Pendente'}] } ],
      colunas: r => `<td>${badge(r.tipo,'info')}</td><td>${esc(r.texto)}</td><td>${r.status==='publicado'?badge('publicado','ok'):badge(r.status,'wait')}</td>`,
      cab: '<th>Tipo</th><th>Texto</th><th>Status</th><th></th>' },
    conexoes: { titulo: 'conexão', campos: [
      { k:'de_nome', label:'De (nome)' }, { k:'de_href', label:'De (link)', placeholder:'/participantes/slug' },
      { k:'para_nome', label:'Para (nome)' }, { k:'para_href', label:'Para (link)', placeholder:'/participantes/slug' },
      { k:'tipo', label:'Tipo', type:'select', options:()=>[{v:'buy',t:'Contratou / comprou'},{v:'rec',t:'Indicou'},{v:'part',t:'Parceria'}] },
      { k:'rotulo', label:'Rótulo', placeholder:'contratou, indicou...' } ],
      colunas: r => `<td><b>${esc(r.de_nome)}</b></td><td>${esc(r.rotulo)} ${badge(r.tipo,'info')}</td><td>${esc(r.para_nome)}</td>`,
      cab: '<th>De</th><th>Relação</th><th>Para</th><th></th>' },
  };

  function buildField(f, obj) {
    const v = obj ? (obj[f.k] == null ? '' : obj[f.k]) : (f.type === 'checkbox' ? 1 : '');
    if (f.type === 'checkbox') return `<div class="field"><label><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''} style="width:auto;margin-right:.4rem">${esc(f.label)}</label></div>`;
    if (f.type === 'textarea') return `<div class="field"><label>${esc(f.label)}</label><textarea name="${f.k}">${esc(v)}</textarea></div>`;
    if (f.type === 'lines') { let arr = v; try { if (typeof v === 'string' && v.startsWith('[')) arr = JSON.parse(v); } catch {} const txt = Array.isArray(arr) ? arr.join('\n') : esc(v); return `<div class="field"><label>${esc(f.label)}</label><textarea name="${f.k}">${esc(txt)}</textarea></div>`; }
    if (f.type === 'select') return `<div class="field"><label>${esc(f.label)}</label><select name="${f.k}">${f.options().map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}>${esc(o.t)}</option>`).join('')}</select></div>`;
    return `<div class="field"><label>${esc(f.label)}</label><input name="${f.k}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder||'')}"></div>`;
  }

  function crud(view) {
    const spec = F[view], tabela = spec.tabela || view, box = document.getElementById('box' + cap(view));
    async function load() {
      const list = await api('/api/admin/' + tabela);
      box.innerHTML = list.length ? `<table class="data"><thead><tr>${spec.cab}</tr></thead><tbody></tbody></table>` : '<p class="empty">Nada cadastrado ainda.</p>';
      const tb = box.querySelector('tbody');
      list.forEach(r => { const tr = el('tr', null, spec.colunas(r) + `<td class="acts"><button class="b ghost sm" data-ed="${r.id}">Editar</button><button class="b danger sm" data-del="${r.id}">×</button></td>`); tb && tb.appendChild(tr); });
      box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => abrir(list.find(x => x.id == b.dataset.ed)));
      box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmar('Excluir este item?', async () => { await api('/api/admin/' + tabela + '/' + b.dataset.del, { method:'DELETE' }); toast('Excluído'); load(); }));
    }
    function abrir(obj) {
      const html = spec.campos.map(f => buildField(f, obj)).join('');
      modal.open((obj ? 'Editar ' : 'Novo ') + spec.titulo, html, async body => {
        const c = campos(body);
        spec.campos.forEach(f => { if (f.type === 'lines') c[f.k] = JSON.stringify(String(c[f.k] || '').split('\n').map(s => s.trim()).filter(Boolean)); });
        if (obj) await api('/api/admin/' + tabela + '/' + obj.id, { method:'PUT', body: JSON.stringify(c) });
        else await api('/api/admin/' + tabela, { method:'POST', body: JSON.stringify(c) });
        toast('Salvo 💜'); load(); try { OPC = await api('/api/admin/opcoes'); } catch {}
      });
    }
    const addBtn = document.getElementById('add' + cap(view)); if (addBtn) addBtn.onclick = () => abrir(null);
    return load;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* --------- resumo --------- */
  async function resumo() {
    const r = await api('/api/admin/resumo');
    document.getElementById('kpis').innerHTML = [
      ['membros_pendentes','a aprovar'],['membros_ativos','membros ativos'],['participantes','no diretório'],['lugares','lugares'],
      ['eventos','eventos'],['posts_blog','posts no blog'],['feed_pendente','feed pendente'],['mural_pendente','mural pendente'],['leads','leads novos']
    ].map(([k,l]) => `<div class="kpi"><div class="n">${r[k]}</div><div class="l">${l}</div></div>`).join('');
    pill('pMemb', r.membros_pendentes); pill('pMod', r.feed_pendente + r.mural_pendente); pill('pLead', r.leads);
  }
  function pill(id, n) { const e = document.getElementById(id); if (!e) return; if (n > 0) { e.textContent = n; e.style.display = ''; } else e.style.display = 'none'; }

  /* --------- membros --------- */
  async function membros() {
    const list = await api('/api/admin/membros'); const box = document.getElementById('boxMembros');
    box.innerHTML = list.length ? '<table class="data"><thead><tr><th>Participante</th><th>E-mail</th><th>Status</th><th></th></tr></thead><tbody></tbody></table>' : '<p class="empty">Nenhum membro ainda.</p>';
    const tb = box.querySelector('tbody');
    list.forEach(u => {
      const st = u.status === 'ativa' ? badge('ativa','ok') : u.status === 'pendente' ? badge('pendente','wait') : badge('suspensa','off');
      let acts = '';
      if (u.status === 'pendente') acts = `<button class="b sm" data-aprovar="${u.id}">Aprovar</button>`;
      else if (u.status === 'ativa') acts = `<button class="b danger sm" data-suspender="${u.id}">Suspender</button>`;
      else acts = `<button class="b sm" data-reativar="${u.id}">Reativar</button>`;
      const tr = el('tr', null, `<td><b>${esc(u.empresa||u.nome)}</b><br><small>${esc(u.nome)} · ${esc(u.categoria||'')}</small></td><td>${esc(u.email)}</td><td>${st}</td><td class="acts">${u.slug?`<a class="b ghost sm" href="/participantes/${esc(u.slug)}" target="_blank">ver</a>`:''}${acts}</td>`);
      tb.appendChild(tr);
    });
    const act = (attr, acao, msg) => box.querySelectorAll('[data-'+attr+']').forEach(b => b.onclick = async () => { await api('/api/admin/membros/'+b.dataset[attr]+'/'+acao, { method:'POST', body:'{}' }); toast(msg); membros(); resumo(); });
    act('aprovar','aprovar','Membro aprovada 💜'); act('suspender','suspender','Membro suspensa'); act('reativar','reativar','Membro reativada');
  }

  /* --------- moderação --------- */
  async function moderacao() {
    const box = document.getElementById('boxMod'); box.innerHTML = '';
    const blocos = [ ['feed','Feed','texto'], ['mural','Mural','texto'], ['escambo','Escambo','ofereco'], ['divulgacao','Divulgação','instagram'] ];
    for (const [r, titulo, campoTxt] of blocos) {
      const list = await api('/api/admin/' + r + '/moderar');
      const p = el('div', 'panel'); p.innerHTML = `<h2>${titulo}</h2><div class="mbody"></div>`;
      const mb = p.querySelector('.mbody');
      if (!list.length) mb.innerHTML = '<p class="empty">Nada aqui.</p>';
      else { const tbl = el('table', 'data', '<thead><tr><th>Conteúdo</th><th>Status</th><th></th></tr></thead><tbody></tbody>'); const tb = tbl.querySelector('tbody');
        list.forEach(x => { const txt = r === 'escambo' ? `${esc(x.ofereco)} ⇄ ${esc(x.procuro)}` : r === 'divulgacao' ? `${esc(x.instagram)} · ${esc(x.servico||'')}` : esc(x[campoTxt]);
          const ocultar = ['oculto'].includes(x.status);
          const alvo = ocultar ? 'publicado' : 'oculto';
          const tr = el('tr', null, `<td>${(x.autor_nome?'<small>'+esc(x.autor_nome)+'</small><br>':'')}${txt}</td><td>${x.status==='publicado'?badge('publicado','ok'):x.status==='pendente'?badge('pendente','wait'):badge('oculto','off')}</td><td class="acts"><button class="b ghost sm" data-id="${x.id}" data-st="${alvo}">${ocultar?'Publicar':'Ocultar'}</button></td>`);
          tb.appendChild(tr); });
        mb.appendChild(tbl);
        tbl.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => { await api('/api/admin/'+r+'/'+b.dataset.id+'/status', { method:'POST', body: JSON.stringify({ status: b.dataset.st }) }); toast('Atualizado'); moderacao(); resumo(); });
      }
      box.appendChild(p);
    }
  }

  /* --------- leads --------- */
  async function leads() {
    const list = await api('/api/admin/leads'); const box = document.getElementById('boxLeads');
    box.innerHTML = list.length ? '<table class="data"><thead><tr><th>Nome</th><th>E-mail</th><th>Origem</th><th>Quando</th><th></th></tr></thead><tbody></tbody></table>' : '<p class="empty">Nenhum lead ainda.</p>';
    const tb = box.querySelector('tbody');
    list.forEach(x => { const tr = el('tr', null, `<td><b>${esc(x.nome)}</b>${x.empresa?'<br><small>'+esc(x.empresa)+'</small>':''}${x.visto?'':' '+badge('novo','wait')}</td><td>${esc(x.email)}</td><td>${badge(x.origem==='premium'?'premium':'cadastro', x.origem==='premium'?'info':'ok')}</td><td><small>${esc((x.criado_em||'').slice(0,16))}</small></td><td class="acts"><button class="b danger sm" data-del="${x.id}">×</button></td>`); tb.appendChild(tr); });
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await api('/api/admin/leads/'+b.dataset.del, { method:'DELETE' }); leads(); });
  }
  document.getElementById('lerLeads').onclick = async () => { await api('/api/admin/leads/visto', { method:'POST', body:'{}' }); toast('Marcados como vistos'); leads(); resumo(); };

  const loaders = { resumo, membros, moderacao, leads,
    participantes: crud('participantes'), lugares: crud('lugares'), eventos: crud('eventos'),
    vitrine: crud('vitrine'), blog: crud('blog'), mural: crud('mural'), conexoes: crud('conexoes') };
  tabs(id => { if (loaders[id]) loaders[id](); });
  resumo();
})();
