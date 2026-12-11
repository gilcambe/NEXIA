'use strict';
// Kernex Finance — Análise do mês (2ª leva do compilado de 10/12/2026): este mês × mês passado por categoria (F15),
// previsão do próximo mês pela média de 6 meses (F30), compras fora do normal (F33) e cobranças que ficaram mais
// caras (F26). Para dividir uma compra em categorias (F12), use ✂️ na lista de Lançamentos.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const CAT = { alimentacao: 'Alimentação', mercado: 'Mercado', moradia: 'Moradia', transporte: 'Transporte', saude: 'Saúde', educacao: 'Educação', lazer: 'Lazer', compras: 'Compras', assinaturas: 'Assinaturas', familia: 'Família', financeiro: 'Financeiro', impostos: 'Impostos', investimentos: 'Investimentos', pets: 'Pets', viagem: 'Viagem', outros: 'Outros' };
  const nomeCat = (k) => CAT[k] || String(k || 'outros').replace(/_/g, ' ');
  const mesBr = (m) => m ? m.slice(5) + '/' + m.slice(0, 4) : '';

  MB.telas.analise = async (el) => {
    const { esc, brl, aba } = await carregarUi();
    aba('analise');
    el.innerHTML = '<div class="card fraco">Analisando os seus lançamentos…</div>';
    let d;
    try { d = await MB.api('analise_mes', MB.mesLancamentos ? { mes: MB.mesLancamentos } : {}); } catch (e) { el.innerHTML = `<div class="card verm">${esc(e.message || 'Não deu certo.')}</div>`; return; }
    const c = d.comparativo, p = d.previsao;
    const seta = (v) => v > 0 ? `<span style="color:#ec7063">▲ ${brl(v)}</span>` : v < 0 ? `<span style="color:#58d68d">▼ ${brl(-v)}</span>` : '<span class="fraco">igual</span>';
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">📊 ${mesBr(c.mes)} × ${mesBr(c.mes_anterior)}</h3>
        <div class="fraco">${c.ate_dia ? `Comparando até o dia ${c.ate_dia} dos dois meses (mês em andamento).` : 'Mês inteiro.'}</div>
        <div class="grande" style="margin-top:6px">${brl(c.total)} <span style="font-size:15px">${seta(c.diferenca)}${c.variacao_pct != null ? ` (${c.variacao_pct > 0 ? '+' : ''}${c.variacao_pct}%)` : ''}</span></div>
        <div class="fraco">Mês anterior: ${brl(c.total_anterior)}</div>
        ${c.categorias.slice(0, 8).map((x) => `<div class="item" data-testid="cat-comparada"><span>${esc(nomeCat(x.categoria))}<br><span class="fraco">${brl(x.mes_anterior)} → ${brl(x.este_mes)}</span></span><span class="v">${seta(x.diferenca)}</span></div>`).join('') || '<p class="fraco">Sem gastos para comparar ainda.</p>'}</div>
      <div class="card"><h3 style="margin:0 0 6px">🔮 Previsão de ${mesBr(p.proximo_mes)}</h3>
        ${p.total == null ? `<p class="fraco">${esc(p.aviso)}</p>` : `<div class="grande">≈ ${brl(p.total)}</div><div class="fraco">Média de ${p.meses_usados} meses (menor ${brl(p.menor_mes)}, maior ${brl(p.maior_mes)}).</div>
        ${p.categorias.slice(0, 6).map((x) => `<div class="item"><span>${esc(nomeCat(x.categoria))}</span><span class="v">${brl(x.previsto)}</span></div>`).join('')}<div class="fraco">${esc(p.aviso)}</div>`}</div>
      <div class="card"><h3 style="margin:0 0 6px">🚨 Fora do normal</h3>
        ${d.fora_do_padrao.map((x) => `<div class="item" data-testid="fora-padrao"><span>${esc(x.descricao)}<br><span class="fraco">${x.data.slice(8, 10)}/${x.data.slice(5, 7)} · ${esc(nomeCat(x.categoria))} · costuma ser ${brl(x.normal)}</span></span><span class="v">${brl(x.valor)}<br><span class="fraco">${String(x.vezes).replace('.', ',')}×</span></span></div>`).join('') || '<p class="fraco">Nenhuma compra muito acima do normal neste mês. 👍</p>'}</div>
      <div class="card"><h3 style="margin:0 0 6px">📈 Cobranças que ficaram mais caras</h3>
        ${d.mais_caras.map((x) => `<div class="item"><span>${esc(x.descricao)}<br><span class="fraco">${brl(x.antes)} → ${brl(x.agora)} (+${x.aumento_pct}%)</span></span><span class="v">+${brl(x.a_mais_no_ano)}<br><span class="fraco">por ano</span></span></div>`).join('') || '<p class="fraco">Nenhuma cobrança fixa aumentou.</p>'}
        <div class="fraco">Vale conferir se o aumento foi avisado ou se dá para trocar de plano.</div></div>
      <div class="aviso-c">✂️ Uma compra tem coisas de categorias diferentes (ex.: mercado com farmácia)? Em <b>Lançamentos</b>, toque em ✂️ para dividir.</div>`;
  };
})();
