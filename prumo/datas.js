'use strict';
// Kernex Finance — Datas (2ª leva do compilado de 10/12/2026): calendário de proventos estimado dos próximos 12 meses
// (F80) e as datas de promoção do varejo para planejar compras grandes (F58).
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mesBr = (m) => MES[Number(m.slice(5, 7)) - 1] + '/' + m.slice(2, 4);

  MB.telas.datas = async (el) => {
    const { esc, brl, aba } = await carregarUi();
    aba('datas');
    el.innerHTML = '<div class="card" id="dt-prov"><div class="fraco">Buscando os proventos dos seus ativos…</div></div><div class="card" id="dt-promo"></div>';
    MB.api('promocoes_calendario').then((r) => {
      el.querySelector('#dt-promo').innerHTML = `<h3 style="margin:0 0 6px">🛍️ Datas de promoção</h3>
        ${r.datas.map((x) => `<div class="item" data-testid="promo"><span><b>${esc(x.nome)}</b><br><span class="fraco">${esc(x.dica)}</span></span><span class="v">${x.data.slice(8, 10)}/${x.data.slice(5, 7)}<br><span class="fraco">${x.dias === 0 ? 'hoje' : 'em ' + x.dias + ' dia(s)'}</span></span></div>`).join('')}
        <div class="fraco">${esc(r.aviso)} Vai comprar algo grande? Use o robô de preço para acompanhar antes.</div>`;
    }).catch((e) => { el.querySelector('#dt-promo').innerHTML = `<div class="verm">${esc(e.message)}</div>`; });
    try {
      const p = await MB.api('proventos_calendario');
      const max = Math.max(1, ...p.meses.map((m) => m.total));
      el.querySelector('#dt-prov').innerHTML = `<h3 style="margin:0 0 6px">💰 Proventos previstos (12 meses)</h3>
        ${p.ativos ? `<div class="grande">≈ ${brl(p.total_12m)}</div><div class="fraco">≈ ${brl(p.media_mes)} por mês, em ${p.ativos} ativo(s) com código na bolsa.</div>
        ${p.meses.map((m) => `<details class="item" style="display:block"><summary style="display:flex;justify-content:space-between;gap:8px"><span style="width:52px">${mesBr(m.mes)}</span><span style="flex:1;align-self:center;background:#26345c;border-radius:6px;height:8px"><span style="display:block;height:8px;border-radius:6px;background:#58d68d;width:${Math.round((m.total / max) * 100)}%"></span></span><span class="v">${brl(m.total)}</span></summary>
          ${m.itens.map((x) => `<div class="fraco">${esc(x.ticker)}: ${brl(x.valor)} (${brl(x.por_cota)} por cota)</div>`).join('') || '<div class="fraco">Nada previsto.</div>'}</details>`).join('')}`
        : '<p class="fraco">Cadastre na Carteira ações ou FIIs com o código (ex.: ITSA4, MXRF11) e a quantidade para ver o calendário.</p>'}
        <div class="fraco">${esc(p.aviso)}</div>`;
    } catch (e) { el.querySelector('#dt-prov').innerHTML = `<div class="verm">${esc(e.message)}</div>`; }
  };
})();
