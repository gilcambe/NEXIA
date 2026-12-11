'use strict';
// Kernex Finance — Simuladores (2ª leva do compilado de 10/12/2026): parcelado × à vista, empréstimo pelo custo
// total (CET), decisão grande em 12 meses, troco arredondado com os seus gastos reais e renda extra com horas
// livres. Contas, não recomendação.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });

  MB.telas.simuladores = async (el) => {
    const { esc, brl, aba } = await carregarUi();
    aba('simuladores');
    const n = (id) => el.querySelector('#' + id).value;
    const campo = (id, rot, val, tipo = 'number') => `<label>${esc(rot)}</label><input id="${id}" type="${tipo}" step="0.01" inputmode="decimal" value="${esc(val == null ? '' : val)}">`;
    const saida = (id, html) => { el.querySelector('#' + id).innerHTML = html; };
    const rodar = async (tipo, dados, alvo, mostrar) => { try { const r = await MB.api('simulador', { tipo, ...dados }); saida(alvo, mostrar(r)); } catch (e) { saida(alvo, `<div class="fraco verm">${esc(e.message || 'Não deu certo.')}</div>`); } };
    const pc = (v) => String(v).replace('.', ',') + '%';

    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">💳 Parcelado ou à vista?</h3>
        ${campo('pv-av', 'Preço à vista (R$)')}${campo('pv-p', 'Valor da parcela (R$)')}${campo('pv-n', 'Número de parcelas')}${campo('pv-r', 'Quanto seu dinheiro rende por mês (%)', 0.8)}
        <button class="btn" id="pv-ok" type="button" style="margin-top:8px">Calcular</button><div id="pv-out" style="margin-top:8px"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">🏦 Empréstimo ou financiamento</h3><div class="fraco">Compare até 3 ofertas pelo custo total.</div>
        ${[1, 2, 3].map((i) => `<details${i === 1 ? ' open' : ''}><summary class="fraco">Oferta ${i}</summary>${campo(`em-nome${i}`, 'Banco', '', 'text')}${campo(`em-v${i}`, 'Valor (R$)')}${campo(`em-t${i}`, 'Taxa ao mês (%)')}${campo(`em-n${i}`, 'Parcelas')}${campo(`em-x${i}`, 'Tarifas + seguro (R$)', 0)}</details>`).join('')}
        <button class="btn" id="em-ok" type="button" style="margin-top:8px">Comparar</button><div id="em-out" style="margin-top:8px"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">🚗 Decisão grande (ex.: carro)</h3>
        ${campo('dg-p', 'Preço (R$)')}${campo('dg-e', 'Entrada (R$)', 0)}${campo('dg-t', 'Taxa do financiamento ao mês (%)', 0)}${campo('dg-n', 'Parcelas', 0)}
        ${campo('dg-s', 'Seguro por ano (R$)', 0)}${campo('dg-i', 'IPVA (% do valor, SP ≈ 4)', 4)}${campo('dg-m', 'Manutenção por ano (R$)', 0)}${campo('dg-c', 'Combustível por mês (R$)', 0)}${campo('dg-sb', 'Quanto sobra por mês hoje (R$)')}
        <button class="btn" id="dg-ok" type="button" style="margin-top:8px">Simular 12 meses</button><div id="dg-out" style="margin-top:8px"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">🪙 Troco para a reserva</h3><div class="fraco">Com os seus gastos dos últimos 3 meses.</div>
        <label>Arredondar para os próximos</label><select id="tr-p"><option value="1">R$ 1</option><option value="5">R$ 5</option><option value="10">R$ 10</option></select>
        <button class="btn" id="tr-ok" type="button" style="margin-top:8px">Calcular</button><div id="tr-out" style="margin-top:8px"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">⏱️ Renda extra com horas livres</h3>
        ${campo('re-h', 'Horas livres por semana')}${campo('re-v', 'Valor da hora (R$) — vazio usa o da tela Horas')}
        <button class="btn" id="re-ok" type="button" style="margin-top:8px">Calcular</button><div id="re-out" style="margin-top:8px"></div></div>
      <div class="aviso-c">ℹ️ Simulações com os números que você informa. Não são recomendação; taxas, IPVA, seguro e impostos reais estão nos contratos e órgãos oficiais.</div>`;

    el.querySelector('#pv-ok').onclick = () => rodar('parcelado', { avista: n('pv-av'), parcela: n('pv-p'), parcelas: n('pv-n'), rendimento_mes_pct: n('pv-r') }, 'pv-out', (r) =>
      `<div><b>${r.melhor === 'avista' ? '✅ À vista sai melhor' : '✅ Parcelar compensa'}</b></div><div class="fraco">${esc(r.explicacao)}</div><div class="fraco">Total parcelado ${brl(r.total_parcelado)} · a mais ${brl(r.a_mais)} (${pc(r.a_mais_pct)}) · juros embutidos ${pc(r.juros_mes_pct)} ao mês (${pc(r.juros_ano_pct)} ao ano)</div>`);
    el.querySelector('#em-ok').onclick = () => rodar('emprestimo', { ofertas: [1, 2, 3].map((i) => ({ nome: n(`em-nome${i}`) || `Oferta ${i}`, valor: n(`em-v${i}`), taxa_mes_pct: n(`em-t${i}`), parcelas: n(`em-n${i}`), tarifas: n(`em-x${i}`) })).filter((o) => o.valor) }, 'em-out', (r) =>
      r.ofertas.map((o, i) => `<div class="item"><span>${i === 0 ? '🏆 ' : ''}<b>${esc(o.nome)}</b><br><span class="fraco">parcela ${brl(o.parcela)} · CET ${pc(o.cet_mes_pct)} ao mês (${pc(o.cet_ano_pct)} ao ano)</span></span><span class="v">${brl(o.total_pago)}<br><span class="fraco">juros ${brl(o.juros_total)}</span></span></div>`).join('') + `<div class="fraco">${esc(r.aviso)}</div>`);
    el.querySelector('#dg-ok').onclick = () => rodar('decisao', { preco: n('dg-p'), entrada: n('dg-e'), taxa_mes_pct: n('dg-t'), parcelas: n('dg-n'), seguro_ano: n('dg-s'), ipva_pct: n('dg-i'), manutencao_ano: n('dg-m'), combustivel_mes: n('dg-c'), sobra_mes_hoje: n('dg-sb') }, 'dg-out', (r) =>
      `<div class="grande">${brl(r.custo_mes)}/mês</div><div class="fraco">Parcela ${brl(r.parcela)} + IPVA ${brl(r.ipva_mes)}/mês + seguro, manutenção e combustível = ${brl(r.custo_mes)}. Em 12 meses: ${brl(r.custo_12_meses)} (com a entrada).</div>`
      + (r.sobra_depois != null ? `<div style="margin-top:6px"><b style="color:${r.cabe ? '#58d68d' : '#ec7063'}">${r.cabe ? 'Cabe' : 'Não cabe'} na sobra</b>: de ${brl(r.sobra_mes_hoje)} passa a ${brl(r.sobra_depois)} por mês.</div>` : '<div class="fraco">Informe quanto sobra por mês para ver se cabe.</div>') + `<div class="fraco">${esc(r.aviso)}</div>`);
    el.querySelector('#tr-ok').onclick = () => rodar('troco', { passo: n('tr-p') }, 'tr-out', (r) => `<div><b>${brl(r.por_mes)}/mês</b> · ${brl(r.em_12_meses)} em 12 meses</div><div class="fraco">${esc(r.explicacao)}</div><div class="fraco">${esc(r.como_fazer)}</div>`);
    el.querySelector('#re-ok').onclick = () => rodar('renda_extra', { horas_semana: n('re-h'), valor_hora: n('re-v') }, 're-out', (r) => `<div><b>${brl(r.por_mes)}/mês</b> · ${brl(r.por_semana)}/semana · ${brl(r.por_ano)}/ano</div><div class="fraco">${esc(r.aviso)}</div>`);
  };
})();
