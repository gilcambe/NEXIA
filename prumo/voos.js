'use strict';
// Kernex Finance — Radar de voos (F71, 3ª leva do compilado): rotas salvas, preço-base em reais e em milhas, links de
// busca prontos, histórico do que você anotou, aviso quando cai e se vale usar milhas. O app nunca reserva nem compra.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const dBr = (d) => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';
  const mil = (n) => Number(n).toLocaleString('pt-BR');

  MB.telas.voos = async (el) => {
    const { esc, brl, aba, formulario } = await carregarUi();
    aba('voos');
    const abrir = () => MB.abrirAba ? MB.abrirAba('voos') : MB.telas.voos(el);
    let d;
    try { d = await MB.api('voos_listar'); } catch (e) { el.innerHTML = `<div class="card verm">${esc(e.message)}</div>`; return; }
    const camposRota = (x = {}) => [
      { nome: 'origem', rotulo: 'De (código do aeroporto, ex.: VCP)', valor: x.origem }, { nome: 'destino', rotulo: 'Para (ex.: FOR)', valor: x.destino },
      { nome: 'ida', rotulo: 'Ida (opcional)', tipo: 'date', valor: x.ida }, { nome: 'volta', rotulo: 'Volta (opcional)', tipo: 'date', valor: x.volta },
      { nome: 'base_dinheiro', rotulo: 'Avisar abaixo de (R$)', tipo: 'number', valor: x.base_dinheiro }, { nome: 'base_milhas', rotulo: 'Avisar abaixo de (milhas)', tipo: 'number', valor: x.base_milhas },
      { nome: 'programa', rotulo: 'Programa de milhas (ex.: Smiles)', valor: x.programa }, { nome: 'nome', rotulo: 'Nome (ex.: Réveillon)', valor: x.nome },
    ];
    const salvar = (acao, v) => MB.api(acao, v).then((r) => { if (r && r.alerta) alert('🔔 ' + r.alerta_texto); abrir(); }).catch((e) => alert(e.message));
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">✈️ Radar de voos</h3><div class="fraco">${esc(d.aviso)}</div>
        <button class="btn" id="vo-novo" type="button" style="margin-top:8px">+ Rota</button></div>
      ${d.rotas.map((r) => `<div class="card">
        <div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(r.nome)}</b><span class="fraco">${esc(r.origem)} → ${esc(r.destino)}${r.ida ? ' · ' + dBr(r.ida) : ''}${r.volta ? '–' + dBr(r.volta) : ''}</span></div>
        ${r.alerta ? `<div class="aviso-c" style="margin:6px 0">🔔 ${esc(r.alerta_texto)}</div>` : ''}
        <div class="fraco">Base: ${r.base_dinheiro ? brl(r.base_dinheiro) : '—'}${r.base_milhas ? ' · ' + mil(r.base_milhas) + ' milhas' : ''} · menor anotado: ${r.menor_dinheiro ? brl(r.menor_dinheiro) : '—'}${r.menor_milhas ? ' · ' + mil(r.menor_milhas) + ' milhas' : ''}</div>
        ${r.milhas ? `<div class="fraco" style="margin-top:4px">${esc(r.milhas.frase)}</div>` : ''}
        <div class="linha" style="margin-top:6px">${r.links.map((l) => `<a class="btn sec mini" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.nome)}</a>`).join('')}</div>
        <div class="linha" style="margin-top:6px"><button class="btn mini" data-anotar="${esc(r.id)}" type="button">Anotar preço</button><button class="btn sec mini" data-editar="${esc(r.id)}" type="button">Editar</button></div>
        ${r.historico.length ? `<details style="margin-top:6px"><summary class="fraco">Histórico (${r.historico.length})</summary>${r.historico.map((p) => `<div class="item"><span>${dBr(p.em.slice(0, 10))}${p.onde ? ' · ' + esc(p.onde) : ''}</span><span class="v">${p.dinheiro ? brl(p.dinheiro) : ''}${p.milhas ? ' ' + mil(p.milhas) + ' mi' : ''} <button class="btn sec mini" data-apagar-preco="${esc(r.id)}" data-em="${esc(p.em)}" type="button" aria-label="Apagar">✕</button></span></div>`).join('')}</details>` : ''}
      </div>`).join('') || '<div class="card fraco">Nenhuma rota ainda. Ex.: Campinas (VCP) → Fortaleza (FOR) ou o Réveillon saindo de São Paulo (GRU).</div>'}`;
    el.querySelector('#vo-novo').onclick = () => formulario('Nova rota', camposRota(), (v) => salvar('voo_rota_salvar', v));
    el.querySelectorAll('[data-editar]').forEach((b) => { b.onclick = () => { const r = d.rotas.find((x) => x.id === b.dataset.editar); formulario('Editar rota', camposRota(r), (v) => salvar('voo_rota_salvar', { ...v, id: r.id }), () => MB.api('voo_rota_apagar', { id: r.id }).then(abrir)); }; });
    el.querySelectorAll('[data-anotar]').forEach((b) => { b.onclick = () => formulario('Preço que você viu agora', [
      { nome: 'dinheiro', rotulo: 'Em reais (ida e volta, total)', tipo: 'number' }, { nome: 'milhas', rotulo: 'Em milhas', tipo: 'number' },
      { nome: 'taxas', rotulo: 'Taxas pagas em reais na emissão com milhas', tipo: 'number' }, { nome: 'onde', rotulo: 'Onde viu (ex.: Smiles)' },
    ], (v) => salvar('voo_preco_anotar', { ...v, id: b.dataset.anotar })); });
    el.querySelectorAll('[data-apagar-preco]').forEach((b) => { b.onclick = () => MB.api('voo_preco_apagar', { id: b.dataset.apagarPreco, em: b.dataset.em }).then(abrir); });
  };
})();
