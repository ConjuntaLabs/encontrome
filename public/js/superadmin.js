/* encontro.me — lógica do superadmin. */
(async function () {
  'use strict';
  const { api, esc, el, toast, modal, campos, tabs, badge, confirmar } = window.A;
  document.getElementById('sair').onclick = window.A.logout;
  const me = await window.A.guard(['superadmin']);
  document.getElementById('who').textContent = me.nome;

  let CFG = {};
  async function carregarCfg() { CFG = await api('/api/super/config'); }
  await carregarCfg();

  function preencher(formId, chaves) { const f = document.getElementById(formId); chaves.forEach(k => { if (f[k]) f[k].value = CFG[k] == null ? '' : CFG[k]; }); }
  async function salvarForm(e, chavesExtra) { e.preventDefault(); const c = campos(e.target); if (chavesExtra) Object.assign(c, chavesExtra); try { CFG = await api('/api/super/config', { method:'PUT', body: JSON.stringify(c) }); toast('Salvo 💜'); } catch (err) { toast(err.erro || 'Erro', true); } }

  /* site */
  preencher('formSite', ['site_titulo','site_descricao','hero_eyebrow','hero_fixo','hero_palavras','hero_sub','hero_quote','premium_titulo','premium_sub']);
  document.getElementById('formSite').addEventListener('submit', e => salvarForm(e));

  /* seções (toggles) */
  const SEC = [['sec_vitrine','Vitrine de benefícios'],['sec_eventos','Eventos'],['sec_lugares','Lugares'],['sec_feed','Feed'],['sec_oportunidades','Oportunidades'],['sec_diretorio','Diretório'],['sec_conexoes','Mural (conexões)'],['sec_impacto','Impacto'],['sec_mapa','Mapa das Conexões'],['sec_blog','Blog'],['sec_premium','Premium']];
  document.getElementById('togglesBox').innerHTML = SEC.map(([k,l]) => `<div class="field"><label><input type="checkbox" name="${k}" ${CFG[k] !== '0' ? 'checked' : ''} style="width:auto;margin-right:.5rem">${esc(l)}</label></div>`).join('');
  document.getElementById('formSecoes').addEventListener('submit', e => { e.preventDefault(); const c = campos(e.target); SEC.forEach(([k]) => c[k] = c[k] ? '1' : '0'); salvarForm2(c); });
  async function salvarForm2(c) { try { CFG = await api('/api/super/config', { method:'PUT', body: JSON.stringify(c) }); toast('Seções salvas 💜'); } catch (e) { toast(e.erro || 'Erro', true); } }

  /* impacto */
  preencher('formImpacto', ['impacto_empreendedoras','impacto_negocios','impacto_movimentado','impacto_escambos','impacto_divulgacoes']);
  document.getElementById('formImpacto').addEventListener('submit', e => salvarForm(e));

  /* contas */
  async function contas() {
    const list = await api('/api/super/contas'); const box = document.getElementById('boxContas');
    box.innerHTML = '<table class="data"><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Status</th><th>Último acesso</th><th></th></tr></thead><tbody></tbody></table>';
    const tb = box.querySelector('tbody');
    list.forEach(u => {
      const papel = u.papel === 'superadmin' ? badge('superadmin','info') : badge('admin','ok');
      const st = u.status === 'ativa' ? badge('ativa','ok') : badge('suspensa','off');
      const eu = u.id === me.id;
      let acts = '';
      if (!eu) { acts = `<button class="b ghost sm" data-st="${u.id}" data-to="${u.status==='ativa'?'suspensa':'ativa'}">${u.status==='ativa'?'Suspender':'Reativar'}</button><button class="b danger sm" data-del="${u.id}">×</button>`; }
      else acts = '<small>você</small>';
      tb.appendChild(el('tr', null, `<td><b>${esc(u.nome)}</b></td><td>${esc(u.email)}</td><td>${papel}</td><td>${st}</td><td><small>${esc((u.ultimo_acesso||'—').slice(0,16))}</small></td><td class="acts">${acts}</td>`));
    });
    box.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => { await api('/api/super/contas/'+b.dataset.st+'/status', { method:'POST', body: JSON.stringify({ status: b.dataset.to }) }); toast('Atualizado'); contas(); });
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmar('Remover esta conta da equipe?', async () => { await api('/api/super/contas/'+b.dataset.del, { method:'DELETE' }); toast('Removida'); contas(); }));
  }
  document.getElementById('addConta').onclick = () => modal.open('Nova conta da equipe',
    '<div class="field"><label>Nome</label><input name="nome"></div><div class="field"><label>E-mail</label><input name="email" type="email"></div><div class="field"><label>Senha provisória</label><input name="senha" type="password"></div><div class="field"><label>Papel</label><select name="papel"><option value="admin">Admin (gestora)</option><option value="superadmin">Superadmin (dono)</option></select></div>',
    async body => { const c = campos(body); await api('/api/super/contas', { method:'POST', body: JSON.stringify(c) }); toast('Conta criada 💜'); contas(); });

  /* visitas */
  async function visitas() {
    const v = await api('/api/super/visitas');
    document.getElementById('visKpis').innerHTML = `<div class="kpi"><div class="n">${v.hoje}</div><div class="l">visitas hoje</div></div><div class="kpi"><div class="n">${v.total}</div><div class="l">visitas no total</div></div>`;
    const max = Math.max(1, ...v.por_dia.map(d => d.n));
    document.getElementById('visDias').innerHTML = v.por_dia.length ? '<div style="display:flex;align-items:flex-end;gap:3px;height:140px">' + v.por_dia.map(d => `<div title="${esc(d.dia)}: ${d.n}" style="flex:1;background:var(--roxo);border-radius:4px 4px 0 0;height:${Math.round(d.n/max*100)}%;min-height:3px"></div>`).join('') + '</div><p class="hint" style="margin-top:.5rem">Passe o mouse para ver cada dia.</p>' : '<p class="empty">Sem dados ainda.</p>';
    document.getElementById('visPaths').innerHTML = v.top_paths.length ? '<table class="data"><thead><tr><th>Página</th><th>Visitas</th></tr></thead><tbody>' + v.top_paths.map(p => `<tr><td>${esc(p.path)}</td><td>${p.n}</td></tr>`).join('') + '</tbody></table>' : '<p class="empty">Sem dados.</p>';
  }

  /* senha */
  document.getElementById('formSenha').addEventListener('submit', async e => { e.preventDefault(); try { await api('/api/conta/senha', { method:'PUT', body: JSON.stringify(campos(e.target)) }); toast('Senha trocada'); e.target.reset(); } catch (err) { toast(err.erro || 'Erro', true); } });

  const loaders = { contas, visitas };
  tabs(id => { if (loaders[id]) loaders[id](); });
})();
