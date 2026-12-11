'use strict';
// Kernex Finance — Comprar melhor (3ª leva do compilado): comparar em 3 lojas antes de comprar (links de afiliado da
// mesma conta do Body Coach), ofertas reais do robô, cupom + cashback + pontos somados, cashback que ficou para trás,
// cupons sem vencidos e promoções do cartão. O app nunca compra.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const dataBr = (d) => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';

  MB.telas.comprar = async (el) => {
    const { esc, brl, aba, formulario } = await carregarUi();
    aba('comprar');
    const abrir = () => MB.abrirAba ? MB.abrirAba('comprar') : MB.telas.comprar(el);
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">🔎 Comparar antes de comprar</h3>
        <label for="cp-prod">Produto</label><input id="cp-prod" placeholder="ex.: creatina 300g, fone bluetooth">
        <label for="cp-preco">Preço que você viu (opcional, para somar cupom + cashback + pontos)</label><input id="cp-preco" type="number" step="0.01" inputmode="decimal">
        <button class="btn" id="cp-ok" type="button" style="margin-top:8px">Comparar</button><div id="cp-out" style="margin-top:8px"></div></div>
      <div id="cp-visao"><div class="card fraco">Carregando…</div></div>`;
    const out = el.querySelector('#cp-out');
    el.querySelector('#cp-ok').onclick = async () => {
      const produto = el.querySelector('#cp-prod').value;
      try {
        const r = await MB.api('comparar_produto', { produto, preco: el.querySelector('#cp-preco').value });
        out.innerHTML = r.lojas.map((l) => `<div class="item"><span><b>${esc(l.nome)}</b>${l.cashback ? `<br><span class="fraco">💸 ${esc(l.cashback.app)} ${String(l.cashback.pct).replace('.', ',')}%</span>` : ''}${l.cupons.length ? `<br><span class="fraco">🎟️ ${l.cupons.map((x) => esc(x.codigo) + (x.tipo === 'reais' ? ' ' + brl(x.desconto) : ' ' + x.desconto + '%')).join(' · ')}</span>` : ''}
            ${l.empilhado ? `<br><span class="fraco">Pagando ${brl(l.empilhado.pago)}, volta ${brl(l.empilhado.ganho_total - (l.empilhado.cupom ? l.empilhado.cupom.desconto : 0))}: custo final <b>${brl(l.empilhado.custo_final)}</b></span>` : ''}</span>
            <a class="btn sec mini" href="${esc(l.url)}" target="_blank" rel="noopener sponsored" data-loja="${esc(l.loja)}">Ver preços</a></div>`).join('')
          + (r.ofertas.length ? `<div class="fraco" style="margin-top:8px">Ofertas encontradas pelo robô:</div>${r.ofertas.map((o) => `<div class="item"><span>${esc(o.titulo)}<br><span class="fraco">${esc(o.loja)}${o.desconto ? ' · -' + o.desconto + '%' : ''}</span></span><span class="v">${o.preco ? brl(o.preco) : ''}${o.link ? `<br><a href="${esc(o.link)}" target="_blank" rel="noopener sponsored">abrir</a>` : ''}</span></div>`).join('')}` : '')
          + `<div class="fraco">${esc(r.aviso)}</div>`;
        out.querySelectorAll('[data-loja]').forEach((a) => { a.addEventListener('click', () => { MB.api('afiliado_clique', { produto, loja: a.dataset.loja }).catch(() => {}); }); });
      } catch (e) { out.innerHTML = `<div class="verm">${esc(e.message)}</div>`; }
    };

    let v;
    try { v = await MB.api('compras_visao'); } catch (e) { el.querySelector('#cp-visao').innerHTML = `<div class="card verm">${esc(e.message)}</div>`; return; }
    const lista = (itens, linha, vazio) => itens.length ? itens.map(linha).join('') : `<p class="fraco">${vazio}</p>`;
    el.querySelector('#cp-visao').innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">🛒 O que você costuma comprar está em oferta</h3>
        ${lista(v.habituais_em_oferta, (h) => `<div class="fraco" style="margin-top:6px">Você comprou "${esc(h.termo)}" ${h.vezes} vezes:</div>${h.ofertas.map((o) => `<div class="item"><span>${esc(o.titulo)}</span><span class="v">${o.preco ? brl(o.preco) : ''}${o.link ? `<br><a href="${esc(o.link)}" target="_blank" rel="noopener sponsored">abrir</a>` : ''}</span></div>`).join('')}`, 'Nada do que você compra com frequência apareceu nas ofertas do robô agora.')}</div>
      <div class="card"><h3 style="margin:0 0 6px">💸 Cashback que ficou para trás (60 dias)</h3>
        ${v.cashback_perdido.itens.length ? `<div class="grande">${brl(v.cashback_perdido.total)}</div>` : ''}
        ${lista(v.cashback_perdido.itens, (x) => `<div class="item"><span>${esc(x.descricao)}<br><span class="fraco">${dataBr(x.data)} · ${esc(x.app)} ${String(x.pct).replace('.', ',')}%</span></span><span class="v">${brl(x.perdido)}${x.id ? `<br><button class="btn sec mini" data-usado="${esc(x.id)}" type="button">Usei</button>` : ''}</span></div>`, 'Cadastre abaixo as lojas em que você tem cashback (Méliuz, Inter, app da loja) para eu avisar.')}</div>
      <div class="card"><h3 style="margin:0 0 6px">Cashback por loja</h3>
        ${lista(v.cashbacks, (x) => `<div class="item" data-ed="cashback" data-id="${esc(x.id)}"><span>${esc(x.loja)}<br><span class="fraco">${esc(x.app)}${x.validade ? ' · até ' + dataBr(x.validade) : ''}</span></span><span class="v">${String(x.pct).replace('.', ',')}%</span></div>`, 'Nenhum cadastrado.')}
        <button class="btn sec mini" id="add-cb" type="button">+ Cashback</button></div>
      <div class="card"><h3 style="margin:0 0 6px">🎟️ Cupons</h3>
        ${lista(v.cupons, (x) => `<div class="item" data-ed="cupom" data-id="${esc(x.id)}" style="${x.vencido ? 'opacity:.5' : ''}"><span><b>${esc(x.codigo)}</b> ${x.testado ? '✅' : ''}<br><span class="fraco">${esc(x.loja)}${x.validade ? ' · até ' + dataBr(x.validade) : ''}${x.vencido ? ' · vencido' : ''}</span></span><span class="v">${x.tipo === 'reais' ? brl(x.desconto) : x.desconto + '%'}</span></div>`, 'Nenhum cupom guardado.')}
        <button class="btn sec mini" id="add-cupom" type="button">+ Cupom</button></div>
      <div class="card"><h3 style="margin:0 0 6px">💳 Promoções do cartão</h3>
        ${lista(v.promos_cartao, (x) => `<div class="item" data-ed="promo_cartao" data-id="${esc(x.id)}"><span>${esc(x.descricao)}<br><span class="fraco">${esc(x.cartao)}</span></span><span class="v" style="${x.dias <= 7 ? 'color:#f5b041' : ''}">${x.dias === 0 ? 'hoje' : x.dias + ' dia(s)'}</span></div>`, 'Anote aqui pontos em dobro, desconto em loja ou anuidade grátis por gasto, com a data final.')}
        <button class="btn sec mini" id="add-promo" type="button">+ Promoção</button></div>
      <div class="card"><h3 style="margin:0 0 6px">🔗 Links de afiliado clicados</h3>
        ${lista(v.afiliado.produtos, (x) => `<div class="item"><span>${esc(x.produto)}<br><span class="fraco">${Object.entries(x.lojas).map(([k, n]) => esc(k) + ' ' + n).join(' · ')}</span></span><span class="v">${x.cliques}</span></div>`, 'Ainda nenhum clique.')}
        <div class="fraco">${esc(v.afiliado.aviso)}</div></div>`;

    const salvar = (acao, d) => MB.api(acao, d).then(abrir).catch((e) => alert(e.message));
    const CAMPOS = {
      cashback: (x = {}) => [{ nome: 'loja', rotulo: 'Loja (ex.: Netshoes)', valor: x.loja }, { nome: 'app', rotulo: 'Onde (ex.: Méliuz)', valor: x.app }, { nome: 'pct', rotulo: '% de cashback', tipo: 'number', valor: x.pct }, { nome: 'validade', rotulo: 'Até (opcional)', tipo: 'date', valor: x.validade }],
      cupom: (x = {}) => [{ nome: 'loja', rotulo: 'Loja', valor: x.loja }, { nome: 'codigo', rotulo: 'Código', valor: x.codigo }, { nome: 'desconto', rotulo: 'Desconto', tipo: 'number', valor: x.desconto },
        { nome: 'tipo', rotulo: 'Tipo do desconto', opcoes: `<option value="pct"${x.tipo !== 'reais' ? ' selected' : ''}>%</option><option value="reais"${x.tipo === 'reais' ? ' selected' : ''}>R$</option>` }, { nome: 'minimo', rotulo: 'Compra mínima (R$, opcional)', tipo: 'number', valor: x.minimo }, { nome: 'validade', rotulo: 'Validade', tipo: 'date', valor: x.validade },
        { nome: 'testado', rotulo: 'Já testei e funcionou?', opcoes: `<option value="">Não</option><option value="1"${x.testado ? ' selected' : ''}>Sim</option>` }],
      promo_cartao: (x = {}) => [{ nome: 'cartao', rotulo: 'Cartão', valor: x.cartao }, { nome: 'descricao', rotulo: 'Promoção (ex.: pontos em dobro no iFood)', valor: x.descricao }, { nome: 'ate', rotulo: 'Até quando', tipo: 'date', valor: x.ate }],
    };
    const TIT = { cashback: 'Cashback', cupom: 'Cupom', promo_cartao: 'Promoção do cartão' };
    const lista2 = { cashback: v.cashbacks, cupom: v.cupons, promo_cartao: v.promos_cartao };
    el.querySelector('#add-cb').onclick = () => formulario('Novo cashback', CAMPOS.cashback(), (d) => salvar('cashback_salvar', d));
    el.querySelector('#add-cupom').onclick = () => formulario('Novo cupom', CAMPOS.cupom(), (d) => salvar('cupom_salvar', { ...d, testado: !!d.testado }));
    el.querySelector('#add-promo').onclick = () => formulario('Nova promoção do cartão', CAMPOS.promo_cartao(), (d) => salvar('promo_cartao_salvar', d));
    el.querySelectorAll('[data-ed]').forEach((n) => { n.style.cursor = 'pointer'; n.onclick = () => {
      const t = n.dataset.ed; const x = lista2[t].find((i) => i.id === n.dataset.id); if (!x) return;
      formulario('Editar ' + TIT[t].toLowerCase(), CAMPOS[t](x), (d) => salvar(t + '_salvar', { ...d, id: x.id, testado: t === 'cupom' ? !!d.testado : undefined }), () => salvar(t + '_apagar', { id: x.id }));
    }; });
    el.querySelectorAll('[data-usado]').forEach((bt) => { bt.onclick = () => salvar('cashback_marcar_usado', { id: bt.dataset.usado }); });
  };
})();
