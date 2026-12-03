'use strict';
// Dono 03/12: "não tem opção de atualizar os valores como da previdência... está mostrando valores antigos".
// Tela única para atualizar previdência, FGTS e tudo sem cotação: digitando ou lendo o print, sempre com a data à vista.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const num = (v) => (Number(v) || 0).toFixed(2).replace('.', ',');
  const dataBr = (d) => String(d || '').split('-').reverse().join('/');

  MB.telas.saldos = async (el) => {
    const { brl, esc, aba, reduzir, ok } = await carregarUi();
    aba('saldos');
    const r = await MB.api('saldos_pendentes');
    const ids = MB.saldosIds && MB.saldosIds.length ? MB.saldosIds : null;
    const todos = r.itens || [];
    const lista = ids ? todos.filter((i) => ids.includes(i.id)) : todos;
    const quando = (i) => i.data_valor ? `de ${esc(dataBr(i.data_valor))}${i.dias ? ` (há ${i.dias} dia${i.dias > 1 ? 's' : ''})` : ' (hoje)'}` : 'sem data';
    if (!todos.length) { el.innerHTML = '<div class="card"><b>✅ Nada para atualizar à mão</b><div class="sub" style="margin-top:4px">Todos os seus investimentos andam sozinhos pela cotação ou pelo CDI.</div></div>'; return; }
    el.innerHTML = `<h2 style="margin:4px 0 8px">🔄 Atualizar saldos</h2>
      <p class="sub" style="margin:0 0 12px">Previdência, FGTS e o que não tem cotação na bolsa. Digite o saldo de hoje ou mande o print do site ou app (MetLife, FGTS da Caixa, banco).</p>
      <button class="btn" type="button" id="sl-print" style="width:100%;min-height:48px">📷 Ler do print</button>
      <input type="file" id="sl-arq" accept="image/*" multiple hidden>
      <div id="sl-msg"></div>
      <div class="card" style="margin-top:12px">${lista.map((i) => `<div class="sl-it" data-id="${esc(i.id)}" style="padding:10px 0;border-bottom:1px solid var(--borda,#2a3350)">
        <div style="font-weight:600">${esc(i.nome)}</div>
        <div class="sub" ${i.velho ? 'style="color:#f5b041"' : ''}>Agora: ${brl(i.valor)} · ${quando(i)}${i.velho ? ' ⚠️ antigo' : ''}</div>
        <label style="margin-top:6px">Saldo de hoje (R$)</label><input class="sl-v" inputmode="decimal" autocomplete="off" placeholder="${esc(num(i.valor))}" style="width:100%;min-width:0">
        <div class="sub sl-nota"></div></div>`).join('')}</div>
      ${ids && todos.length > lista.length ? '<button class="btn sec" type="button" id="sl-todos" style="width:100%;margin-top:8px">Ver todos os saldos</button>' : ''}
      <button class="btn" type="button" id="sl-salvar" style="width:100%;margin-top:12px;min-height:48px">Salvar saldos</button>`;
    let doPrint = false;
    const tds = el.querySelector('#sl-todos'); if (tds) tds.onclick = () => { MB.saldosIds = null; MB.abrirAba('saldos'); };
    const arq = el.querySelector('#sl-arq');
    el.querySelector('#sl-print').onclick = () => arq.click();
    arq.onchange = async (ev) => {
      const files = [...((ev && ev.target && ev.target.files) || arq.files || [])].filter((f) => !f.type || /^image\//.test(f.type)).slice(0, 5);
      if (!files.length) return;
      const msg = el.querySelector('#sl-msg');
      msg.innerHTML = '<div class="card">📷 Lendo o print… leva até 1 minuto.</div>';
      try {
        const lidos = await MB.api('ler_print', { imagens: await Promise.all(files.map(reduzir)) });
        const { propostas } = await MB.api('saldo_casar', { lidos, ids: lista.map((i) => i.id) });
        let n = 0;
        for (const p of propostas) {
          const it = el.querySelector(`.sl-it[data-id="${CSS.escape(p.id)}"]`); if (!it || !(p.novo > 0)) continue;
          n++; it.querySelector('.sl-v').value = num(p.novo);
          it.querySelector('.sl-nota').innerHTML = p.como === 'dividido'
            ? `📷 O print mostra só o total (${brl(p.total)}). Dividi na mesma proporção de antes: confira cada conta no site e corrija se precisar.`
            : '📷 Lido do print. Confira.';
        }
        doPrint = n > 0;
        msg.innerHTML = n ? `<div class="card">✅ Achei ${n} saldo(s) no print. Confira e toque em Salvar.</div>` : '<div class="card">Não achei esses saldos no print. Tente um print onde apareça o valor, ou digite.</div>';
      } catch { msg.innerHTML = '<div class="card">Não consegui ler o print agora. Digite o saldo ou tente de novo.</div>'; }
    };
    el.querySelector('#sl-salvar').onclick = async (e) => {
      const itens = [...el.querySelectorAll('.sl-it')].map((n) => ({ id: n.dataset.id, valor: n.querySelector('.sl-v').value.trim() })).filter((x) => x.valor);
      if (!itens.length) { MB.mostrarErro('Digite pelo menos um saldo novo ou leia um print.'); return; }
      e.target.disabled = true;
      try {
        const res = await MB.api('saldo_atualizar', { itens, fonte: doPrint ? 'print' : 'digitado' });
        ok('Saldos atualizados.');
        el.innerHTML = `<div class="card"><b>✅ ${res.atualizados.length} saldo(s) atualizado(s) em ${esc(dataBr(res.data))}</b>${res.atualizados.map((a) => `<div class="sub" style="margin-top:6px">${esc(a.nome)}: ${brl(a.antes)} → <b>${brl(a.depois)}</b> (${a.diferenca >= 0 ? '+' : '−'} ${brl(Math.abs(a.diferenca))})</div>`).join('')}</div>
          <button class="btn" type="button" id="sl-volta" style="width:100%">Ver Patrimônio</button>`;
        el.querySelector('#sl-volta').onclick = () => MB.abrirAba('patrimonio');
      } catch { e.target.disabled = false; }
    };
  };
})();
