'use strict';
// Kernex Finance: aba Investimentos. Rentabilidade, concentração, calendário, cotação com fonte e simulador de juros compostos.
// Cálculos vêm do servidor (motor). Cotação sem fonte/data não é aceita; velha aparece como "desatualizada".
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });

  // Dono 03/12: a data de cada saldo sempre à vista (um valor antigo nunca parece atual).
  const quando = (x) => {
    if (!x.data_valor) return ' · <b style="color:#f5b041">sem data: toque para atualizar</b>';
    const dias = Math.max(0, Math.round((Date.now() - Date.parse(x.data_valor + 'T12:00:00Z')) / 86400000));
    const d = x.data_valor.split('-').reverse().join('/');
    return dias > 30 ? ` · <b style="color:#f5b041">saldo de ${d} (há ${dias} dias): toque para atualizar</b>` : ` · saldo de ${d}${dias ? ` (há ${dias} dia${dias > 1 ? 's' : ''})` : ' (hoje)'}`;
  };
  MB.telas.investimentos = async (el) => {
    const { brl, esc, TIPOS, formulario, aba } = await carregarUi();
    aba('investimentos');
    let timer = null;
    const parar = () => { if (timer) { clearInterval(timer); timer = null; } };
    const render = async (v) => {
      const c = v.concentracao;
      const pct = (n) => String(n).replace('.', ',');
      
      let paradoHtml = '';
      if (v.parado) {
        const p = v.parado;
        paradoHtml = `
        <div class="card">
          <div class="n">💸 Dinheiro parado</div>
          <div class="fraco" style="margin-top:4px">Você deixou de ganhar <b>${brl(p.anual)}</b> este ano (<b>${brl(p.mensal)}</b>/mês) com base no seu saldo médio sem render nos últimos 3 meses e no CDI real.</div>
          ${p.podeRender ? `<div class="fraco" style="margin-top:6px">Reserva ideal intocável: ${brl(p.reserva)} · Valor que pode render (acima da reserva): <b>${brl(p.podeRender)}</b></div>` : ''}
          ${p.opcoes && p.opcoes.length ? `
            <div style="margin-top:10px;font-size:13px;font-weight:600">Opções de liquidez diária (estimativa anual líquida de IR):</div>
            <div style="display:grid;gap:6px;margin-top:6px">
              ${p.opcoes.map(o => `<div class="item" style="padding:6px 0"><div><div class="n">${esc(o.nome)}</div><div class="fraco">${esc(o.detalhe)}</div></div><div class="v">${brl(o.rendimentoLiquido)}</div></div>`).join('')}
            </div>
            <div class="fraco" style="margin-top:6px">Cálculo neutro considerando tabela regressiva de IR. Nenhuma recomendação de banco ou produto específico.</div>
          ` : ''}
        </div>`;
      }

      el.innerHTML = `
        <div class="card"><div class="fraco">Total investido (carteira)</div><div class="grande">${c.total === null ? '—' : brl(c.total)}</div>
          <div class="fraco">${c.total === null ? esc(c.lacuna) : `${c.diversificacao} tipo(s) de investimento · proventos recebidos no ano ${brl(v.proventos_recebidos_ano)}`}</div></div>
        ${v.lacunas.map((l) => `<div class="card"><div class="fraco">ℹ️ ${esc(l)}</div></div>`).join('')}
        ${c.alertas.length ? `<div class="card"><div class="n">⚠️ Concentração</div>${c.alertas.map((a) => `<div class="fraco">• ${esc(a)}</div>`).join('')}</div>` : ''}
        ${paradoHtml}
        ${v.itens.length ? `<div class="card"><h3 style="margin:0 0 6px">Seus ativos</h3>${v.itens.map((x) => `<div class="item" data-id="${esc(x.id)}"><div><div class="n">${esc(x.nome)}</div><div class="fraco">${esc(TIPOS[x.tipo] || x.tipo)}${x.rentabilidade ? ` · rentabilidade ${pct(x.rentabilidade.pct)}%` : ''}${x.cotacao ? x.cotacao.estimado ? ` · cotação estimada pelo CDI (${esc(x.cotacao.fonte)})` : ` · cotação ${brl(x.cotacao.preco)} (${esc(x.cotacao.fonte)})${x.cotacao.desatualizada ? ' <b class="verm">desatualizada</b>' : ''}` : ''}${x.sem_fonte ? quando(x) : ''}</div></div><div class="v">${brl(x.valor)}</div></div>`).join('')}<div class="fraco">Toque num ativo para atualizar o saldo${v.itens.some((y) => !y.sem_fonte) ? ' ou a cotação' : ''}.</div><button class="btn" id="att-saldos" type="button" style="width:100%;margin:8px 0">🔄 Atualizar saldos (previdência, FGTS…)</button><button class="btn sec" id="limpar-carteira" type="button">🧹 Limpar e refazer a carteira</button></div>` : ''}
        <div class="card"><h3 style="margin:0 0 6px">📅 Próximos 60 dias</h3>${v.calendario.length ? v.calendario.map((x) => `<div class="item"><div><div class="n">${esc(x.nome)}</div><div class="fraco">${x.tipo === 'vencimento' ? 'Vencimento' : 'Provento (' + esc(x.tipo) + ')'} · ${esc(x.data)}</div></div><div class="v">${brl(x.valor)}</div></div>`).join('') : '<div class="fraco">Nada a vencer ou receber. Cadastre vencimentos na carteira e proventos aqui.</div>'}
          <button class="btn sec" id="novo-prov" type="button" style="margin-top:8px">+ Provento</button></div>
        <div class="card"><h3 style="margin:0 0 6px">🧮 Simulador de aportes</h3>
          <div class="fraco">Usa a taxa que você informar, fixa, sem imposto e sem inflação.</div>
          <label>Valor inicial (R$)</label><input id="si-ini" type="number" step="0.01" inputmode="decimal" placeholder="0">
          <label>Aporte por mês (R$)</label><input id="si-ap" type="number" step="0.01" inputmode="decimal" placeholder="0">
          <label>Taxa por mês (%)</label><input id="si-tx" type="number" step="0.01" inputmode="decimal" placeholder="0,8">
          <label>Prazo (anos)</label><input id="si-an" type="number" step="1" inputmode="numeric" placeholder="10">
          <button class="btn" id="si-ir" type="button" style="margin-top:10px">Simular</button><div id="si-res"></div></div>
        <div class="card"><button class="btn sec" id="an-ir" type="button">🔎 Observações sobre minha carteira</button><div id="an-res"></div></div>
        <div class="fraco" style="margin:8px 0">${esc(v.aviso)}</div>`;

      const atts = el.querySelector('#att-saldos'); if (atts) atts.onclick = () => { MB.saldosIds = null; MB.abrirAba('saldos'); };
      el.querySelectorAll('.item[data-id]').forEach((i) => {
        i.onclick = () => {
          const x = v.itens.find((y) => y.id === i.dataset.id);
          if (x.sem_fonte) { MB.saldosIds = [x.id]; MB.abrirAba('saldos'); return; } // dono 03/12: previdência/FGTS = atualizar saldo
          formulario('Cotação de ' + x.nome, [
            { nome: 'preco', rotulo: 'Preço por unidade (R$)', tipo: 'number' },
            { nome: 'fonte', rotulo: 'Fonte (site, corretora, extrato)' },
            { nome: 'data_hora', rotulo: 'Data e hora (AAAA-MM-DDTHH:MM, vazio = agora)' },
          ], async (f) => { const o = { id: x.id, preco: Number(f.preco), fonte: f.fonte }; if (f.data_hora) o.data_hora = new Date(f.data_hora).toISOString(); await MB.api('invest_cotacao', o); MB.ui.ok('Cotação salva.'); }, null);
        };
      });
      const lc = el.querySelector('#limpar-carteira'); // só existe quando há ativos (#3954)
      if (lc) lc.onclick = async () => {
        if ((prompt('Isso apaga TODOS os investimentos salvos para você mandar os prints de novo. Para confirmar, escreva LIMPAR') || '').toUpperCase() !== 'LIMPAR') return;
        await MB.api('carteira_limpar', { confirmar: 'LIMPAR' });
        MB.telas.investimentos(el);
      };
      el.querySelector('#novo-prov').onclick = () => formulario('Novo provento', [
        { nome: 'ativo', rotulo: 'Ativo' }, { nome: 'data', rotulo: 'Data (AAAA-MM-DD)' }, { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number' },
      ], async (f) => { await MB.api('invest_dividendo_salvar', { ...f, valor: Number(f.valor) }); MB.ui.ok('Provento salvo.'); }, null);
      el.querySelector('#si-ir').onclick = async () => {
        const res = el.querySelector('#si-res');
        try {
          const r = await MB.api('invest_simular', { inicial: el.querySelector('#si-ini').value, aporte: el.querySelector('#si-ap').value, taxa_mes: el.querySelector('#si-tx').value, anos: el.querySelector('#si-an').value });
          res.innerHTML = `<div class="card" style="margin-top:8px"><div class="n">Em ${r.premissas.anos} ano(s): ${brl(r.final)}</div><div class="fraco">Você coloca ${brl(r.investido)} · rende ${brl(r.rendimento)}</div><div class="fraco">${esc(r.aviso)}</div></div>`;
        } catch (e) { res.innerHTML = `<div class="fraco verm">${esc(e.message || 'Não consegui simular.')}</div>`; }
      };
      el.querySelector('#an-ir').onclick = async () => {
        const r = await MB.api('invest_analise');
        el.querySelector('#an-res').innerHTML = `<div style="margin-top:8px">${r.observacoes.length ? r.observacoes.map((o) => `<div class="fraco">• ${esc(o)}</div>`).join('') : '<div class="fraco">Nada de especial a apontar com os dados cadastrados.</div>'}<div class="fraco" style="margin-top:4px">Fonte: ${esc(r.fonte)}. ${esc(r.aviso)}</div></div>`;
      };
    };
    const carregar = async () => { const vv = await MB.api('invest_visao'); render(vv); if (vv.em_pregao && !timer) timer = setInterval(carregar, 60000); };
    await carregar();
    return parar;
  };
})();
