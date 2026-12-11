'use strict';
// Kernex Finance — Monitor de leilões (F61–F70, compilado de 10/12/2026). Lista de lotes com nota, lance, custo total,
// teto e tempo restante; detalhe com a decomposição do custo, motivos da nota, checklist de risco, comparador com a
// referência e simulador de revenda; buscas salvas; histórico de vendidos. O monitor não dá lance, não se habilita e
// não compra: só acompanha, calcula e alerta.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const COR = { verde: '#2ecc71', amarelo: '#f5b041', vermelho: '#ec7063' };
  const SIMNAO = (v) => `<option value="nao"${v ? '' : ' selected'}>Não</option><option value="sim"${v ? ' selected' : ''}>Sim</option>`;

  MB.telas.leiloes = async (el) => {
    const { esc, brl, formulario, aba } = await carregarUi();
    aba('leiloes');
    const msg = (t, erro) => { const m = el.querySelector('#lei-msg'); if (m) { m.textContent = t; m.className = erro ? 'fraco verm' : 'fraco'; } };
    const chamar = async (acao, dados) => { try { return await MB.api(acao, dados); } catch (e) { msg(e.message || 'Não deu certo. Tente de novo.', true); throw e; } };
    const resta = (iso) => { if (!iso) return ''; const m = Math.round((Date.parse(iso) - Date.now()) / 60000); if (m <= 0) return 'encerrado'; return m < 120 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} dias`; };

    const editarLote = (l, tipo) => {
      const x = l || { tipo, riscos: {}, revenda: {} };
      const rk = x.riscos || {}; const rv = x.revenda || {};
      const campos = [
        { nome: 'titulo', rotulo: x.tipo === 'imovel' ? 'Imóvel (ex.: Apto 2 dorm. · bairro)' : 'Carro (ex.: HB20S 1.6 2019)', valor: x.titulo },
        { nome: 'url_original', rotulo: 'Link do lote (https://…)', valor: x.url_original },
        { nome: 'leiloeiro', rotulo: 'Leiloeiro', valor: x.leiloeiro },
        { nome: 'lance_atual', rotulo: 'Lance atual (R$)', tipo: 'number', valor: x.lance_atual },
        { nome: 'encerra_em', rotulo: 'Encerra em', tipo: 'datetime-local', valor: x.encerra_em ? new Date(Date.parse(x.encerra_em) - 3 * 3600000).toISOString().slice(0, 16) : '' },
        { nome: 'referencia_mercado', rotulo: x.tipo === 'imovel' ? 'Valor de mercado (R$, opcional — sem ele usa a avaliação)' : 'Referência FIPE ou mercado (R$)', tipo: 'number', valor: x.referencia_mercado },
        { nome: 'referencia_fonte', rotulo: 'De onde veio a referência', valor: x.referencia_fonte },
        { nome: 'comissao_pct', rotulo: 'Comissão do leiloeiro (%) — do edital', tipo: 'number', valor: x.comissao_pct },
      ];
      if (x.tipo === 'carro') campos.push({ nome: 'ano', rotulo: 'Ano', tipo: 'number', valor: x.ano }, { nome: 'patio', rotulo: 'Taxa de pátio (R$)', tipo: 'number', valor: x.patio }, { nome: 'logistica_estimada', rotulo: 'Logística até a sua cidade (R$, estimativa)', tipo: 'number', valor: x.logistica_estimada }, { nome: 'doc_estimada', rotulo: 'Documentação (R$, estimativa)', tipo: 'number', valor: x.doc_estimada });
      else campos.push({ nome: 'avaliacao', rotulo: 'Avaliação do edital (R$)', tipo: 'number', valor: x.avaliacao }, { nome: 'itbi_pct', rotulo: 'ITBI + cartório (%) — vazio = estimativa de 5%', tipo: 'number', valor: x.itbi_pct }, { nome: 'desocupacao_estimada', rotulo: 'Desocupação (R$, estimativa)', tipo: 'number', valor: x.desocupacao_estimada },
        { nome: 'ocupacao', rotulo: 'Ocupação (só marque se a fonte informar)', opcoes: `<option value=""${!rk.ocupacao ? ' selected' : ''}>Não confirmada</option><option value="ocupado"${rk.ocupacao === 'ocupado' ? ' selected' : ''}>Ocupado</option><option value="desocupado"${rk.ocupacao === 'desocupado' ? ' selected' : ''}>Desocupado (confirmado pela fonte)</option>` });
      campos.push({ nome: 'estrutural', rotulo: 'Dano estrutural (longarina, caixa de roda, coluna)?', opcoes: SIMNAO(rk.estrutural) }, { nome: 'sinistro', rotulo: 'Sinistro?', opcoes: SIMNAO(rk.sinistro) },
        { nome: 'dividas', rotulo: 'Dívidas a conferir (IPVA, multas, IPTU, condomínio)?', opcoes: SIMNAO(rk.dividas) }, { nome: 'documentacao', rotulo: 'Documentação pendente?', opcoes: SIMNAO(rk.documentacao) },
        { nome: 'visita', rotulo: 'Visita possível?', opcoes: `<option value=""${rk.visita == null ? ' selected' : ''}>Não sei</option><option value="sim"${rk.visita === true ? ' selected' : ''}>Sim</option><option value="nao"${rk.visita === false ? ' selected' : ''}>Não</option>` },
        { nome: 'preco_venda', rotulo: 'Revenda: preço provável (R$)', tipo: 'number', valor: rv.preco_venda }, { nome: 'reparo', rotulo: 'Revenda: reparos (R$)', tipo: 'number', valor: rv.reparo },
        { nome: 'anuncio', rotulo: 'Revenda: anúncio e venda (R$)', tipo: 'number', valor: rv.anuncio }, { nome: 'meses', rotulo: 'Revenda: tempo para vender (meses)', tipo: 'number', valor: rv.meses });
      formulario(l ? 'Editar lote' : x.tipo === 'imovel' ? 'Novo imóvel' : 'Novo lote de carro', campos, (d) => chamar('leilao_lote_salvar', {
        ...x, ...d, id: x.id, tipo: x.tipo, encerra_em: d.encerra_em ? d.encerra_em + ':00-03:00' : '',
        riscos: { estrutural: d.estrutural === 'sim', sinistro: d.sinistro === 'sim', dividas: d.dividas === 'sim', documentacao: d.documentacao === 'sim', ocupacao: d.ocupacao || (x.tipo === 'imovel' ? null : rk.ocupacao), visita: d.visita === 'sim' ? true : d.visita === 'nao' ? false : null },
        revenda: { preco_venda: d.preco_venda, reparo: d.reparo, anuncio: d.anuncio, meses: d.meses },
      }), l && (() => chamar('leilao_lote_apagar', { id: l.id })));
    };

    const desenhar = async () => {
      const r = await chamar('leilao_listar', {});
      const cfg = r.config || {};
      const lotes = r.lotes || [];
      el.innerHTML = `
        <div id="lei-msg" class="fraco" role="status" aria-live="polite"></div>
        <div class="aviso-c">🔨 ${esc(r.aviso)} Preços, taxas e comissões aparecem com a fonte; o que é estimativa está escrito "estimativa".</div>
        ${(r.alertas || []).map((a) => `<div class="aviso-c" style="border-color:#f5b041">🔔 ${esc(a.texto)}</div>`).join('')}
        <div class="card"><h3 style="margin:0 0 6px">🔎 Suas buscas</h3>
          <div class="fraco">Carros: ${esc((cfg.modelos || []).join(', ') || 'modelos não definidos')}${cfg.ano_min ? ' · ano ' + esc(cfg.ano_min) + '+' : ''}${cfg.teto_total_carro ? ' · até ' + brl(cfg.teto_total_carro) + ' no total' : ''}<br>
          Imóveis (${esc(cfg.uf || 'SP')}): ${esc([...(cfg.cidades || []), ...(cfg.bairros || [])].join(', ') || 'cidades/bairros não definidos')}${cfg.teto_lance_imovel ? ' · lance até ' + brl(cfg.teto_lance_imovel) : ''}<br>
          Margem alvo ${esc(cfg.margem_pct != null ? cfg.margem_pct : 15)}% · alerta a partir da nota ${esc(cfg.score_min != null ? cfg.score_min : 70)}</div>
          <div class="linha" style="margin-top:8px"><button class="btn sec" id="lei-cfg" type="button">Editar buscas</button><button class="btn sec" id="lei-caixa" type="button">🏠 Buscar imóveis da Caixa</button><button class="btn sec" id="lei-carro" type="button">🚗 + Lote de carro</button><button class="btn sec" id="lei-imovel" type="button">🏢 + Imóvel de outro leiloeiro</button></div></div>
        <div class="card"><h3 style="margin:0 0 6px">📋 Lotes (${lotes.length})</h3>
          ${lotes.length ? lotes.map((l, i) => { const a = l.avaliacao_lote; const t = l.teto; return `<div class="item" style="display:block">
            <div style="display:flex;justify-content:space-between;gap:8px"><span><b style="color:${COR[a.cor]}">● ${a.score}</b> <b>${esc(l.titulo)}</b>${l.status !== 'aberto' ? ` <span class="fraco">(${esc(l.status)}${l.preco_final ? ' por ' + brl(l.preco_final) : ''})</span>` : ''}</span><span class="fraco">${esc(resta(l.encerra_em))}</span></div>
            <div class="fraco">Lance ${brl(l.lance_atual)} · total ${brl(l.custo.total)}${t ? ` · teto ${brl(t.teto_lance)} de lance (${brl(t.teto_total)} no total)` : ''}${l.url_original ? ` · <a href="${esc(l.url_original)}" target="_blank" rel="noopener noreferrer">ver lote</a>` : ''}</div>
            <div class="fraco">👉 ${esc(a.recomendacao)}</div>
            <details><summary class="fraco">Detalhe: custo, motivos, risco, mercado e revenda</summary>
              <div style="margin-top:6px"><b>Custo total</b>${l.custo.partes.map((p) => `<div style="display:flex;justify-content:space-between"><span>${esc(p.nome)} <span class="fraco">(${esc(p.fonte)})</span></span><span>${brl(p.valor)}</span></div>`).join('')}<div style="display:flex;justify-content:space-between;font-weight:700"><span>Total</span><span>${brl(l.custo.total)}</span></div></div>
              <div style="margin-top:6px"><b>Por que a nota ${a.score}</b><br>${a.motivos.map((m) => '· ' + esc(m)).join('<br>')}</div>
              ${l.comparador ? `<div style="margin-top:6px"><b>Leilão × mercado</b><br>Referência ${brl(l.comparador.referencia)} (${esc(l.comparador.fonte)}) · diferença ${brl(l.comparador.diferenca)} (${esc(String(l.comparador.diferenca_pct).replace('.', ','))}%)</div>` : '<div class="fraco" style="margin-top:6px">Sem referência de mercado.</div>'}
              ${l.revenda_sim ? `<div style="margin-top:6px"><b>Revenda</b><br>Venda ${brl(l.revenda_sim.preco_venda)} (${esc(l.revenda_sim.fonte_preco)}) − custo ${brl(l.revenda_sim.custo_total)} − reparos ${brl(l.revenda_sim.reparo)} − anúncio ${brl(l.revenda_sim.anuncio)} = <b>${brl(l.revenda_sim.lucro)}</b>${l.revenda_sim.margem_pct != null ? ` (${esc(String(l.revenda_sim.margem_pct).replace('.', ','))}%)` : ''}${l.revenda_sim.meses ? ` em ~${esc(l.revenda_sim.meses)} mês(es)` : ''}</div>` : ''}
              <div class="linha" style="margin-top:6px"><button class="btn sec mini" type="button" data-ed="${i}">Editar / checklist</button>${l.tipo === 'carro' ? `<button class="btn sec mini" type="button" data-fipe="${i}">Buscar FIPE</button>` : ''}${l.status === 'aberto' ? `<button class="btn sec mini" type="button" data-enc="${i}">Registrar preço final</button>` : ''}<button class="btn sec mini" type="button" data-del="${i}">Apagar</button></div>
            </details></div>`; }).join('') : '<div class="fraco">Nenhum lote ainda. Configure as buscas e toque em "Buscar imóveis da Caixa", ou cole o link de um lote de carro.</div>'}</div>
        <div class="card"><h3 style="margin:0 0 6px">🗂️ Histórico de vendidos</h3><input id="lei-hq" placeholder="Pesquisar por modelo ou bairro" autocomplete="off"><div id="lei-hist" class="fraco" style="margin-top:6px">Toque em pesquisar.</div><button class="btn sec mini" id="lei-hbtn" type="button">Pesquisar</button></div>`;

      el.querySelector('#lei-cfg').onclick = () => formulario('Suas buscas de leilão', [
        { nome: 'modelos', rotulo: 'Carros: modelos (separe por vírgula)', valor: (cfg.modelos || []).join(', ') },
        { nome: 'ano_min', rotulo: 'Carros: ano mínimo', tipo: 'number', valor: cfg.ano_min },
        { nome: 'teto_total_carro', rotulo: 'Carros: teto do custo total (R$)', tipo: 'number', valor: cfg.teto_total_carro },
        { nome: 'uf', rotulo: 'Imóveis: estado (UF)', valor: cfg.uf || 'SP' },
        { nome: 'cidades', rotulo: 'Imóveis: cidades (vírgula)', valor: (cfg.cidades || []).join(', ') },
        { nome: 'bairros', rotulo: 'Imóveis: bairros (vírgula)', valor: (cfg.bairros || []).join(', ') },
        { nome: 'teto_lance_imovel', rotulo: 'Imóveis: lance máximo (R$)', tipo: 'number', valor: cfg.teto_lance_imovel },
        { nome: 'teto_total_imovel', rotulo: 'Imóveis: teto do custo total (R$)', tipo: 'number', valor: cfg.teto_total_imovel },
        { nome: 'margem_pct', rotulo: 'Margem alvo sobre a referência (%)', tipo: 'number', valor: cfg.margem_pct != null ? cfg.margem_pct : 15 },
        { nome: 'score_min', rotulo: 'Avisar lotes com nota a partir de', tipo: 'number', valor: cfg.score_min != null ? cfg.score_min : 70 },
      ], (d) => chamar('leilao_config_salvar', d));
      el.querySelector('#lei-caixa').onclick = async () => { msg('Buscando a lista da Caixa…'); const x = await chamar('leilao_importar_caixa', {}); msg(`${x.achados} imóvel(is) nas suas buscas, ${x.novos} novo(s). Ocupação: a lista da Caixa não informa — aparece como "não confirmada".`); desenhar(); };
      el.querySelector('#lei-carro').onclick = () => editarLote(null, 'carro');
      el.querySelector('#lei-imovel').onclick = () => editarLote(null, 'imovel');
      el.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => editarLote(lotes[Number(b.dataset.ed)]); });
      el.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { const l = lotes[Number(b.dataset.del)]; if (!confirm('Apagar "' + l.titulo + '"?')) return; await chamar('leilao_lote_apagar', { id: l.id }); desenhar(); }; });
      el.querySelectorAll('[data-enc]').forEach((b) => { b.onclick = () => { const l = lotes[Number(b.dataset.enc)]; formulario('Preço final vendido', [{ nome: 'preco_final', rotulo: 'Vendido por (R$)', tipo: 'number' }], (d) => chamar('leilao_encerrar', { id: l.id, preco_final: d.preco_final })); }; });
      el.querySelectorAll('[data-fipe]').forEach((b) => { b.onclick = () => { const l = lotes[Number(b.dataset.fipe)]; formulario('Tabela FIPE', [{ nome: 'marca', rotulo: 'Marca (ex.: Hyundai)' }, { nome: 'modelo', rotulo: 'Modelo (ex.: HB20S 1.6)', valor: l.modelo || '' }, { nome: 'ano', rotulo: 'Ano', tipo: 'number', valor: l.ano }],
        async (d) => { const f = await chamar('leilao_fipe', d); msg(`FIPE: ${brl(f.valor)} — ${f.modelo} ${f.ano} (${f.mes_referencia}).`); await chamar('leilao_lote_salvar', { ...l, modelo: d.modelo, ano: d.ano, referencia_mercado: f.valor, referencia_fonte: f.fonte }); }); }; });
      el.querySelector('#lei-hbtn').onclick = async () => {
        const h = await chamar('leilao_historico', { q: el.querySelector('#lei-hq').value });
        el.querySelector('#lei-hist').innerHTML = (h.vendidos || []).map((x) => `${esc(x.data.slice(8, 10) + '/' + x.data.slice(5, 7) + '/' + x.data.slice(0, 4))} · ${esc(x.titulo)} · ${esc(x.leiloeiro || '')} · vendido ${brl(x.preco_final)} (total ${brl(x.custo_total)})${x.teto_lance ? ' · teto ' + brl(x.teto_lance) : ''}`).join('<br>') || 'Nada encontrado.';
      };
    };
    await desenhar();
  };
})();
