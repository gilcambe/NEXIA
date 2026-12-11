'use strict';
// Redesign: aba Mês (plano, tela 5). Entrou / Falta entrar / Saiu, o salário com a origem, a agenda do que falta pagar
// (vermelho só se vence em até 3 dias e passa do saldo), gastos por categoria contra a média de 3 meses e UMA dica.
(function () {
  const MB = window.MB;
  const carregar = () => MB.hub ? Promise.resolve(MB.hub) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/hubs.js'; s.onload = () => ok(MB.hub); s.onerror = falha; document.body.appendChild(s); });
  const CAT = { moradia: 'Moradia', alimentacao: 'Mercado e comida', transporte: 'Transporte', saude: 'Saúde', educacao: 'Educação', familia: 'Família', lazer: 'Lazer', compras: 'Compras', assinaturas: 'Assinaturas', financeiro: 'Financeiro', impostos: 'Impostos', investimentos: 'Investimentos', renda: 'Renda', outros: 'Outros' };
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const dm = (d) => (d ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}` : 'sem dia');
  MB.telas.mes = async (el) => {
    const H = await carregar(); const U = await H.ui(); U.aba('mes');
    const p = await MB.api('painel_resumo');
    const m = p.mes_detalhe || { entrou: 0, falta_entrar: 0, saiu: 0, a_pagar_itens: [], categorias: [] };
    const s = m.salario;
    const ad = s && s.adiantamento;
    const nomeMes = `${MESES[Number(p.mes.slice(5, 7)) - 1]} ${p.mes.slice(0, 4)}`;
    el.innerHTML = `<div class="kh">
      <div class="kh-larga"><h2>${nomeMes}</h2><div class="sub">${p.dias_restantes} dia(s) para acabar o mês</div></div>
      <div class="kh-kpis kh-larga" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="card"><div class="r">Entrou</div><div class="v" style="font-size:clamp(13px,3.7vw,18px)">${H.val(m.entrou, 'kh-in')}</div></div>
        <div class="card"><div class="r">Falta entrar</div><div class="v" style="font-size:clamp(13px,3.7vw,18px)">${H.val(m.falta_entrar, 'kh-in')}</div></div>
        <div class="card"><div class="r">Saiu</div><div class="v" style="font-size:clamp(13px,3.7vw,18px)">${H.val(m.saiu, '')}</div></div>
      </div>
      <section class="card"><b>💼 Salário</b>${s ? `<div class="kh-ag"><span>Líquido do mês <span class="sub">(${s.fonte === 'holerite' ? 'holerite' : 'estimado'})</span></span><b>${H.brl(s.liquido)}</b></div>`
        + (ad ? `<div class="kh-ag"><span>Adiantamento ${dm(ad.data)} <span class="sub">${ad.status === 'caiu' ? (ad.automatico ? 'estimado, não lançado' : 'recebido') : 'previsto'}</span></span><span>${H.brl(ad.valor)}</span></div>` : '')
        + `<div class="kh-ag"><span>Falta receber (dia ${String(s.data_salario || '').slice(8, 10) || '30'})</span><b class="kh-in">${H.brl(m.falta_entrar)}</b></div>`
        : '<p class="sub" style="margin:6px 0 0">Mande o holerite ou informe o salário para eu calcular o que ainda cai.</p>'}
        <button class="btn sec" type="button" data-ir="orcamento">Ver salário e holerite</button></section>
      <section class="card"><div style="display:flex;justify-content:space-between"><b>📅 A pagar até o fim do mês</b><b class="kh-out">${H.brl(m.a_pagar_total || 0)}</b></div>
        ${m.a_pagar_itens.length ? m.a_pagar_itens.map((x) => `<div class="kh-ag"><span>${dm(x.data)} · ${H.esc(x.nome)}${x.risco ? ' <b class="kh-neg">· falta saldo</b>' : ''}</span><span class="${x.risco ? 'kh-neg' : 'kh-out'}" style="font-weight:600;white-space:nowrap">${H.brl(x.valor)}${x.fatura_id ? ` <button class="btn sec mini" type="button" style="margin-top:0" data-pagar-fatura="${H.esc(x.fatura_id)}" data-valor="${x.valor}">Pagar</button>` : ''}</span></div>`).join('')
          : '<p class="sub" style="margin:8px 0 0">Nada a pagar cadastrado. Mande a fatura ou cadastre as contas fixas.</p>'}
        <button class="btn sec" type="button" id="km-fatura">＋ Lançar fatura do cartão</button>
</section>
      ${(p.proximos_meses || []).length ? `<section class="card kh-larga" id="km-prox"><b>🔜 Próximos meses</b><div class="sub" style="margin-top:2px">Faturas, parcelas, contas fixas e contas já lançadas. Toque no mês.</div><div id="km-chips" style="display:flex;gap:6px;overflow-x:auto;margin:10px 0 4px;padding-bottom:4px">${p.proximos_meses.map((x, i) => `<button type="button" class="chip" data-m="${i}" aria-pressed="${i === 0}" style="white-space:nowrap;border:1px solid var(--borda);color:var(--texto);${i === 0 ? 'background:#2F6BFF' : ''}">${MESES[Number(x.mes.slice(5, 7)) - 1].slice(0, 3)} · ${H.brl(x.total)}</button>`).join('')}</div><div id="km-lista"></div></section>` : ''}
      <section class="card kh-larga"><b>🛒 Gastos por categoria</b>
        ${m.categorias.length ? m.categorias.slice(0, 8).map((c) => `<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:14px"><span>${H.esc(CAT[c.categoria] || c.categoria)} <span class="sub">${c.pct}%</span></span><span>${H.brl(c.valor)}</span></div>
          <div class="barra" style="height:8px;margin-top:4px"><i style="width:${c.pct}%;background:${c.acima_pct != null && c.acima_pct > 20 ? '#F5A623' : '#2F6BFF'}"></i></div>${c.media3 != null ? `<div class="sub">média de 3 meses: ${H.brl(c.media3)}</div>` : ''}</div>`).join('')
          : '<p class="sub" style="margin:8px 0 0">Nenhum gasto neste mês ainda. Toque em + Lançar.</p>'}
        ${m.dica ? `<div class="aviso-c" style="margin-top:12px">💡 ${H.esc((CAT[m.dica.categoria] || m.dica.categoria) + m.dica.texto.slice(m.dica.categoria.length))} <button class="btn sec mini" type="button" data-ir="documentos" style="margin-top:6px">Ver os gastos</button></div>` : ''}</section>
      ${H.lista([
        ['horas', '⏱️', 'Horas de consultoria', 'Cronômetro, totais do mês e quanto cai na PJ'],
        ['comprar', '🛒', 'Comprar melhor', 'Comparar lojas, cupons, cashback e promoções do cartão'],
        ['desafios', '🎯', 'Desafio de economia', '30 dias, progresso real e um prêmio para você'],
        ['cartoes', '💳', 'Cartões e faturas', 'Mande a fatura e veja quando vence'],
        ['contas', '🏦', 'Contas do banco', 'Saldo de cada conta'],
        ['documentos', '🧾', 'Lançamentos', 'Tudo que entrou e saiu, com editar e apagar'],
        ['boleto', '🧾', 'Lançar boleto', 'Cole a linha digitável ou use a câmera'],
        ['analise', '📊', 'Análise do mês', 'Comparar com o mês passado, previsão e gastos fora do normal'],
        ['simuladores', '🧮', 'Simuladores', 'Parcelar, empréstimo, carro, troco e renda extra'],
        ['regras', '🏷️', 'Regras de categoria', 'Descrição → categoria nos próximos lançamentos'],
        ['orcamento', '💼', 'Salário e holerite', 'Adiantamento, 13º, horas extras'],
        ['gastos', '🛒', 'Gastos (aba antiga)', 'Compras no cartão por categoria'],
        ['fluxo', '📈', 'Fluxo de caixa', 'Quanto ainda entra e sai nos próximos meses'],
        ['carreira', '🧭', 'Carreira e renda', 'Simular aumento e renda extra'],
        ['compras', '🧺', 'Lista de compras', 'Listas do mercado'],
      ])}
    </div>`;
    H.ligar(el);
    el.querySelector('#km-fatura').onclick = () => U.formulario('Lançar fatura do cartão', [
      { nome: 'nome', rotulo: 'Cartão (ex.: Itaú Uniclass)', valor: '' },
      { nome: 'valor', rotulo: 'Total da fatura (R$)', tipo: 'number', valor: '' },
      { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'date', valor: '' },
    ], (d) => MB.api('fatura_gravar', { nome: d.nome, valor: Number(d.valor), vencimento: d.vencimento }));
    // Próximos meses: um mês por vez (chips), com a lista do que vai sair.
    const pm = p.proximos_meses || []; const lst = el.querySelector('#km-lista');
    const ver = (i) => { const x = pm[i]; if (!x || !lst) return; el.querySelectorAll('#km-chips .chip').forEach((b) => { const on = Number(b.dataset.m) === i; b.setAttribute('aria-pressed', String(on)); b.style.background = on ? '#2F6BFF' : ''; });
      lst.innerHTML = `<div style="display:flex;justify-content:space-between;margin-top:6px"><b>${MESES[Number(x.mes.slice(5, 7)) - 1]} ${x.mes.slice(0, 4)}</b><b class="kh-out">${H.brl(x.total)}</b></div>` + (x.itens.length ? x.itens.map((it, j) => `<div class="kh-ag"><span>${dm(it.data)} · ${H.esc(it.nome)}</span><span style="white-space:nowrap"><span class="kh-out" style="font-weight:600">${H.brl(it.valor)}</span>${it.id ? ` <button type="button" class="chip" data-ed="${j}" aria-label="Editar">✏️</button> <button type="button" class="chip" data-del="${j}" aria-label="Apagar">🗑</button>` : ''}</span></div>`).join('') : '<p class="sub">Nada previsto neste mês.</p>'); };
    el.querySelectorAll('#km-chips .chip').forEach((b) => { b.onclick = () => ver(Number(b.dataset.m)); });
    // F03 (10/12/2026): "Pagar fatura" — grava o pagamento ligado à fatura (pago_em), sem criar segunda despesa.
    el.querySelectorAll('[data-pagar-fatura]').forEach((b) => { b.onclick = () => U.formulario('Pagar fatura', [
      { nome: 'pago_em', rotulo: 'Pago em', tipo: 'date', valor: new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10) },
      { nome: 'valor', rotulo: 'Valor pago (R$)', tipo: 'number', valor: b.dataset.valor },
    ], (d) => MB.api('fatura_pagar', { fatura_id: b.dataset.pagarFatura, pago_em: d.pago_em, valor: Number(d.valor) })); });
    // Dono 20/11: "tudo deve ter incluir, editar e apagar". Conta e fatura lançadas: editar valor/data ou apagar.
    let mesAberto = 0; const verAntes = ver; const verMes = (i) => { mesAberto = i; verAntes(i); };
    el.querySelectorAll('#km-chips .chip').forEach((b) => { b.onclick = () => verMes(Number(b.dataset.m)); });
    if (lst) lst.onclick = async (ev) => {
      const bt = ev.target.closest('[data-ed],[data-del]'); if (!bt) return;
      const it = (pm[mesAberto] || { itens: [] }).itens[Number(bt.dataset.ed ?? bt.dataset.del)]; if (!it || !it.id) return;
      if (bt.dataset.del !== undefined) { if (!confirm('Apagar "' + it.nome + '"?')) return; await MB.api('lanc_apagar', { id: it.id }); MB.abrirAba('mes'); return; }
      U.formulario('Editar ' + it.nome, [
        { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', valor: it.valor },
        { nome: 'data', rotulo: 'Vence em', tipo: 'date', valor: it.data || '' },
      ], (d) => MB.api('lanc_editar', { id: it.id, valor: Number(d.valor), data: d.data }));
    };
    ver(0);
    // Plano 09/12 (Fase 3, T3.5): fatura que hoje é um lançamento só ("Fatura aberta...") pode ser detalhada
    // nas compras. A soma das compras tem que bater com o total (o servidor recusa e mostra a diferença);
    // o total do mês não muda: sai o agregado, entram os itens. Só lê quando a tela abre.
    MB.api('fatura_agregadas').then((r) => {
      const lista = (r && r.itens) || []; if (!lista.length) return;
      const box = document.createElement('section'); box.className = 'card kh-larga'; box.style.border = '1px solid #2F6BFF';
      box.innerHTML = `<b>🧾 Fatura sem detalhe</b><div class="sub" style="margin-top:2px">Hoje ela é um valor só. Detalhe nas compras para ver por categoria — o total do mês não muda.</div>`
        + lista.map((x, i) => `<div class="kh-ag"><span>${dm(x.data)} · ${H.esc(x.descricao)}</span><b>${H.brl(x.valor)}</b></div>`
          + `<button class="btn sec" type="button" data-itemizar="${i}">Detalhar em compras</button><div data-editor="${i}"></div>`).join('');
      const alvo = el.querySelector('.kh'); if (alvo && alvo.children[1]) alvo.insertBefore(box, alvo.children[1]); else if (alvo) alvo.appendChild(box);
      const opcoesCat = Object.entries(CAT).map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
      const linhaItem = (d) => `<div class="kl-dois" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px" data-linha>
        <input type="date" data-c="data" value="${d || ''}" style="min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid var(--borda);background:#0B1530;color:var(--texto);font-size:16px">
        <input type="number" step="0.01" min="0.01" data-c="valor" placeholder="Valor (R$)" style="min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid var(--borda);background:#0B1530;color:var(--texto);font-size:16px">
        <input type="text" data-c="descricao" placeholder="Onde comprou" style="min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid var(--borda);background:#0B1530;color:var(--texto);font-size:16px">
        <select data-c="categoria" style="min-height:44px;padding:8px 12px;border-radius:12px;border:1px solid var(--borda);background:#0B1530;color:var(--texto);font-size:16px">${opcoesCat}</select></div>`;
      box.onclick = async (ev) => {
        const bt = ev.target.closest('[data-itemizar],[data-mais],[data-salvar]'); if (!bt) return;
        const x = lista[Number(bt.dataset.itemizar ?? bt.dataset.mais ?? bt.dataset.salvar)]; if (!x) return;
        const ed = box.querySelector(`[data-editor="${lista.indexOf(x)}"]`); if (!ed) return;
        if (bt.dataset.itemizar !== undefined) {
          ed.innerHTML = `<div data-itens>${linhaItem(x.data)}${linhaItem(x.data)}</div>
            <div class="sub" data-soma style="margin-top:8px"></div>
            <div style="display:flex;gap:8px;margin-top:8px"><button class="btn sec" type="button" data-mais="${lista.indexOf(x)}">＋ Outra compra</button>
            <button class="btn sec" type="button" data-salvar="${lista.indexOf(x)}">Salvar detalhamento</button></div>
            <div class="sub" data-msg style="margin-top:8px"></div>`;
          const soma = () => { const t = [...ed.querySelectorAll('[data-linha]')].reduce((s, l) => s + (Number(l.querySelector('[data-c=valor]').value) || 0), 0);
            ed.querySelector('[data-soma]').textContent = `Soma das compras: ${H.brl(t)} · Total da fatura: ${H.brl(x.valor)}${Math.abs(t - x.valor) < 0.005 ? ' · bateu ✓' : ` · falta ${H.brl(x.valor - t)}`}`; };
          ed.oninput = soma; soma(); return;
        }
        if (bt.dataset.mais !== undefined) { ed.querySelector('[data-itens]').insertAdjacentHTML('beforeend', linhaItem(x.data)); return; }
        const itens = [...ed.querySelectorAll('[data-linha]')].map((l) => ({ data: l.querySelector('[data-c=data]').value, descricao: l.querySelector('[data-c=descricao]').value, estabelecimento: l.querySelector('[data-c=descricao]').value, valor: Number(l.querySelector('[data-c=valor]').value), tipo: 'despesa', categoria: l.querySelector('[data-c=categoria]').value })).filter((i) => i.descricao && i.valor > 0);
        const msg = ed.querySelector('[data-msg]'); if (!itens.length) { msg.textContent = 'Falta pelo menos uma compra com descrição e valor.'; return; }
        bt.disabled = true; const resp = await MB.api('fatura_itemizar', { id: x.id, itens }).catch((e) => ({ error: String(e && e.message || e) }));
        if (resp && resp.error) { msg.textContent = resp.error; bt.disabled = false; return; }
        MB.abrirAba('mes');
      };
    }).catch(() => {});
    // Plano 09/12 (Fase 1): a mesma fatura lançada 2 vezes. Mostra o par e tira a cópia só com o toque da pessoa
    // (a cópia vai para "arquivados", dá para desfazer). Só lê quando a tela abre; nada de atualização automática.
    MB.api('fatura_duplicadas').then((r) => {
      const pares = (r && r.pares) || []; if (!pares.length) return;
      const box = document.createElement('section'); box.className = 'card kh-larga'; box.style.border = '1px solid #F5A623';
      box.innerHTML = `<b>⚠️ Fatura lançada 2 vezes</b><div class="sub" style="margin-top:2px">A cópia infla o "Saiu". Tirar a cópia guarda ela em arquivados (dá para desfazer).</div>`
        + pares.map((x, i) => `<div class="kh-ag"><span>${dm(x.duplicado.data)} · ${H.esc(x.duplicado.descricao)} <span class="sub">(igual a ${H.esc(x.canonico.descricao)} de ${dm(x.canonico.data)})</span></span><b>${H.brl(x.duplicado.valor)}</b></div>`
          + `<button class="btn sec" type="button" data-dup="${i}">Tirar a cópia de ${H.brl(x.duplicado.valor)}</button>`).join('');
      const alvo = el.querySelector('.kh'); if (alvo && alvo.children[1]) alvo.insertBefore(box, alvo.children[1]); else if (alvo) alvo.appendChild(box);
      box.onclick = async (ev) => {
        const bt = ev.target.closest('[data-dup]'); if (!bt) return; const x = pares[Number(bt.dataset.dup)];
        if (!x || !confirm(`Tirar a cópia "${x.duplicado.descricao}" de ${H.brl(x.duplicado.valor)}? A fatura "${x.canonico.descricao}" fica.`)) return;
        bt.disabled = true; await MB.api('fatura_duplicada_remover', { id: x.duplicado.id }); MB.abrirAba('mes');
      };
    }).catch(() => {});
  };
})();
