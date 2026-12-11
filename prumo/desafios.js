'use strict';
// Kernex Finance — Desafio de economia (F52, 3ª leva do compilado): 7 a 90 dias, progresso pelos lançamentos reais e um
// prêmio que você escolhe se dar quando completar.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const ST = { andando: ['⏳', 'Em andamento', '#2F6BFF'], ganhou: ['🏆', 'Concluído!', '#58d68d'], nao_deu: ['💪', 'Não deu desta vez', '#ec7063'], desistiu: ['⏹️', 'Encerrado', '#9fb0d6'] };

  MB.telas.desafios = async (el) => {
    const { esc, brl, aba, formulario, CATS } = await carregarUi();
    aba('desafios');
    const abrir = () => MB.abrirAba ? MB.abrirAba('desafios') : MB.telas.desafios(el);
    let d;
    try { d = await MB.api('desafio_listar'); } catch (e) { el.innerHTML = `<div class="card verm">${esc(e.message)}</div>`; return; }
    const cats = CATS || {};
    const op = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');
    const campos = (x = {}) => [
      { nome: 'tipo', rotulo: 'Tipo', opcoes: op(d.tipos, x.tipo || 'economizar') },
      { nome: 'meta', rotulo: 'Meta (R$ para economizar ou teto; ou nº de dias sem gastar)', tipo: 'number', valor: x.meta },
      { nome: 'categoria', rotulo: 'Categoria (obrigatória para teto e dias sem gastar)', opcoes: '<option value="">Todas</option>' + op(cats, x.categoria) },
      { nome: 'dias', rotulo: 'Duração (dias)', tipo: 'number', valor: x.dias || 30 },
      { nome: 'inicio', rotulo: 'Começa em', tipo: 'date', valor: x.inicio },
      { nome: 'premio', rotulo: 'Seu prêmio quando completar (ex.: um jantar)', valor: x.premio },
      { nome: 'nome', rotulo: 'Nome (opcional)', valor: x.nome },
    ];
    const salvar = (v, extra = {}) => MB.api('desafio_salvar', { ...v, ...extra }).then(abrir).catch((e) => alert(e.message));
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">🎯 Desafios de economia</h3>
        <div class="fraco">${d.ganhos ? `🏆 ${d.ganhos} desafio(s) concluído(s).` : 'Escolha um desafio de 30 dias e um prêmio para você.'}</div>
        <div class="linha" style="margin-top:8px"><button class="btn" id="ds-novo" type="button">+ Novo desafio</button><button class="btn sec" id="ds-500" type="button">Economizar R$ 500 em 30 dias</button></div></div>
      ${d.itens.map((x) => { const p = x.progresso; const s = ST[p.status]; return `<div class="card" data-ds="${esc(x.id)}" style="cursor:pointer">
        <div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(x.nome)}</b><span style="color:${s[2]}">${s[0]} ${s[1]}</span></div>
        <div style="background:#26345c;border-radius:6px;height:10px;margin:8px 0"><div style="height:10px;border-radius:6px;background:${s[2]};width:${Math.min(100, p.pct)}%"></div></div>
        <div class="fraco">${esc(p.frase)} ${p.status === 'andando' ? `Faltam ${p.dias_faltam} dia(s).` : ''}</div>
        ${x.premio ? `<div class="fraco">🎁 Prêmio: ${esc(x.premio)}</div>` : ''}</div>`; }).join('')}`;
    el.querySelector('#ds-novo').onclick = () => formulario('Novo desafio', campos(), (v) => salvar(v));
    el.querySelector('#ds-500').onclick = () => formulario('Economizar R$ 500 em 30 dias', campos({ tipo: 'economizar', meta: 500, dias: 30 }), (v) => salvar(v));
    el.querySelectorAll('[data-ds]').forEach((n) => { n.onclick = () => { const x = d.itens.find((i) => i.id === n.dataset.ds);
      formulario('Editar desafio', [...campos(x), { nome: 'desistiu', rotulo: 'Encerrar antes do fim?', opcoes: `<option value="">Não</option><option value="1"${x.desistiu ? ' selected' : ''}>Sim</option>` }], (v) => salvar({ ...v, desistiu: !!v.desistiu }, { id: x.id }), () => MB.api('desafio_apagar', { id: x.id }).then(abrir)); }; });
  };
})();
