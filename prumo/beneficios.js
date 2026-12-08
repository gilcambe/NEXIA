'use strict';
// Redesign: aba Benefícios (plano, tela 7). Quanto valem seus pontos (milheiro editável), o que vence em 30/60/90 dias,
// os programas e os cartões com anuidade e pontos por real. Nunca pede senha de programa.
(function () {
  const MB = window.MB;
  const carregar = () => MB.hub ? Promise.resolve(MB.hub) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/hubs.js'; s.onload = () => ok(MB.hub); s.onerror = falha; document.body.appendChild(s); });
  const COR = { 30: '#FF5A5F', 60: '#F5A623', 90: '#5B8DFF' };
  const dmy = (d) => (d ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}/${String(d).slice(0, 4)}` : 'sem vencimento');
  const U = MB.ui || {};
  const H = MB.hub || {};
    MB.telas.beneficios = async function (el) {

  // --- Render principal ---
  const render = async () => {
    const H = await carregar(); const U = await H.ui(); U.aba('beneficios');
    const [r, vl] = await Promise.all([MB.api('beneficios_resumo'), MB.api('vale_listar').catch(() => ({ vales: [], total: 0 }))]);
    const n = (v) => Number(v || 0).toLocaleString('pt-BR');
    el.innerHTML = `<div class="kh">
      <section class="card kh-larga" style="background:linear-gradient(140deg,#17255A 0%,#121B33 65%)"><div class="sub">Seus pontos valem cerca de</div>
        <div style="font-size:32px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums">${r.valor_estimado > 0 ? H.brl(r.valor_estimado) : '<span class="kh-zero">—</span>'}</div>
        <div class="sub">${n(r.total_pontos)} pontos · estimativa com o milheiro que você define</div>
        ${r.vencendo.length ? r.vencendo.slice(0, 3).map((p) => `<div class="kh-ag"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${COR[p.faixa]};margin-right:6px"></span>${n(p.saldo)} pts ${H.esc(p.programa)} vencem em ${p.dias} dia(s)</span></div>`).join('') + '<div class="sub" style="margin-top:6px">Use, transfira ou resgate antes de vencer.</div>' : ''}
      </section>
      <section class="card"><b>🍽️ Vale refeição e alimentação</b>${vl.vales.length ? vl.vales.map((v) => `<div class="kh-ag"><span>${H.esc(v.nome)}<br><span class="sub">${H.esc(v.tipo_nome)}${v.recarga > 0 ? ' · recarga ' + H.brl(v.recarga) + (v.dia_recarga ? ' dia ' + v.dia_recarga : '') : ''}</span></span><span style="text-align:right"><b class="kh-in">${H.brl(v.saldo)}</b><br><button class="btn sec mini" type="button" data-vg="${H.esc(v.id)}" style="margin-top:4px">Lançar gasto</button> <button class="btn sec mini" type="button" data-ve="${H.esc(v.id)}" aria-label="Editar" style="margin-top:4px">✏️</button> <button class="btn sec mini" type="button" data-vd="${H.esc(v.id)}" aria-label="Apagar" style="margin-top:4px">🗑</button></span></div>`).join('')
        : '<p class="sub" style="margin:6px 0 0">Cadastre o seu Ticket, VR, Alelo ou Sodexo: saldo e quanto cai por mês.</p>'}
        <button class="btn sec" type="button" id="kb-vale-novo">➕ Cadastrar vale</button></section>
      <section class="card"><b>🧾 Gastos dos vales</b><div id="kb-gastos-lista"></div></section>
      <section class="card"><b>✈️ Programas</b>${r.programas.length ? r.programas.map((p) => `<div class="kh-ag"><span>${H.esc(p.programa)}<br><span class="sub">${p.validade ? 'vence ' + dmy(p.validade) : 'sem vencimento'} · milheiro ${H.brl(p.valor_milheiro)}</span></span><span style="text-align:right"><b>${n(p.saldo)}</b><br><span class="sub">${H.brl(p.valor)}</span> <button class="btn sec mini" type="button" data-mil="${H.esc(p.id)}" aria-label="Editar">✏️</button></span></div>`).join('')
        : '<p class="sub" style="margin:6px 0 0">Nenhum programa ainda. Mande o print do app (Smiles, Latam Pass, Livelo, pontos do cartão).</p>'}
        <button class="btn sec" type="button" data-ir="pontos">Ver milhas e pontos</button></section>
      <section class="card"><b>💳 Cartões e benefícios</b>${r.cartoes.length ? r.cartoes.map((k) => `<div class="kh-ag"><span>${H.esc(k.nome)}<br><span class="sub">${k.pontos_por_real ? String(k.pontos_por_real).replace('.', ',') + ' pt por real' : 'pontos por real não informado'}${k.cashback_pct ? ' · cashback ' + String(k.cashback_pct).replace('.', ',') + '%' : ''}</span></span><span class="${k.anuidade > 0 ? 'kh-out' : 'kh-zero'}">${k.anuidade > 0 ? 'anuidade ' + H.brl(k.anuidade) : 'sem anuidade'}</span></div>`).join('')
        : '<p class="sub" style="margin:6px 0 0">Nenhum cartão cadastrado.</p>'}
        <button class="btn sec" type="button" data-ir="cartoes">Ver cartões</button></section>
      ${H.lista([
        ['viagens', '🧳', 'Viagens', 'Planejar com milhas'],
        ['economizar', '💡', 'Economizar', 'Onde dá para gastar menos'],
        ['impostos', '🧾', 'Impostos', 'IR, IPVA, IPTU'],
      ])}
      <p class="sub kh-larga" style="text-align:center">${H.esc(r.aviso)}</p>
    </div>`;
    H.ligar(el);
    // Lista de gastos de vale: cada gasto com editar (✏️) e apagar (🗑).
    const gastos = vl.gastos || [];
    const listaGastos = el.querySelector('#kb-gastos-lista');
    if (listaGastos) {
      listaGastos.innerHTML = gastos.length
        ? gastos.map((g) => `<div class="kh-ag" data-gasto="${H.esc(g.id)}"><span>${H.esc(g.descricao || 'Gasto')}<br><span class="sub">${H.esc(g.vale_nome || '')}${g.data ? ' · ' + dmy(g.data) : ''}</span></span><span style="text-align:right"><b class="kh-in">${H.brl(g.valor)}</b><br><button class="btn sec mini" type="button" data-vge="${H.esc(g.id)}" aria-label="Editar gasto" style="margin-top:4px">✏️</button> <button class="btn sec mini" type="button" data-vgd="${H.esc(g.id)}" aria-label="Apagar gasto" style="margin-top:4px">🗑</button></span></div>`).join('')
        : '<p class="sub" style="margin:6px 0 0">Nenhum gasto lançado ainda.</p>';
    }
    const formVale = (v) => U.formulario(v ? 'Editar ' + v.nome : 'Cadastrar vale', [
      { nome: 'nome', rotulo: 'Nome (ex.: Ticket Restaurante)', valor: v ? v.nome : '' },
      { nome: 'tipo', rotulo: 'Tipo', opcoes: U.opcoes(vl.tipos || { refeicao: 'Vale refeição', alimentacao: 'Vale alimentação', outro: 'Outro benefício' }, v ? v.tipo : 'refeicao') },
      { nome: 'saldo', rotulo: 'Saldo de hoje (R$)', tipo: 'number', valor: v ? v.saldo : '' },
      { nome: 'recarga', rotulo: 'Quanto cai por mês (R$)', tipo: 'number', valor: v ? v.recarga : '' },
      { nome: 'dia_recarga', rotulo: 'Dia que cai (1 a 31)', tipo: 'number', valor: v ? v.dia_recarga : '' },
    ], (d) => MB.api('vale_salvar', { ...d, id: v ? v.id : undefined }), v ? () => MB.api('vale_apagar', { id: v.id }) : null);
    el.querySelector('#kb-vale-novo').onclick = () => formVale(null);
    el.querySelectorAll('[data-ve]').forEach((b) => { b.onclick = () => { const v = vl.vales.find((x) => x.id === b.dataset.ve); if (v) { U.formulario('Editar ' + v.nome, [{ nome: 'nome', rotulo: 'Nome (ex.: Ticket Restaurante)', valor: v.nome }, { nome: 'tipo', rotulo: 'Tipo', opcoes: U.opcoes(vl.tipos || { refeicao: 'Vale refeição', alimentacao: 'Vale alimentação', outro: 'Outro benefício' }, v ? v.tipo : 'refeicao') }, { nome: 'saldo', rotulo: 'Saldo de hoje (R$)', tipo: 'number', valor: v.saldo }, { nome: 'recarga', rotulo: 'Quanto cai por mês (R$)', tipo: 'number', valor: v.recarga }, { nome: 'dia_recarga', rotulo: 'Dia que cai (1 a 31)', tipo: 'number', valor: v.dia_recarga || '' }], (d) => MB.api('vale_salvar', { ...d, id: v.id }), v ? () => MB.api('vale_apagar', { id: v.id }) : null); } }; });

  // Botões de editar e apagar em vales e gastos
  el.querySelectorAll('[data-ve]').forEach((b) => {
  b.onclick = () => formVale(vl.vales.find((x) => x.id === b.dataset.ve));
  });
  el.querySelectorAll('[data-vg]').forEach((b) => {
  b.onclick = () => {
  const v = vl.vales.find((x) => x.id === b.dataset.vg);
  if (confirm('Deseja apagar o gasto "' + v.nome + '"?')) {
  MB.api('vale_apagar', { id: v.id });
  }
  };
  });
    el.querySelectorAll('[data-vd]').forEach((b) => { b.onclick = () => { if (confirm('Tem certeza que deseja apagar este vale?')) MB.api('vale_apagar', { id: b.dataset.vd }).then(() => MB.telas.beneficios(el)); }; });
    el.querySelectorAll('[data-vg]').forEach((b) => { b.onclick = () => { const v = vl.vales.find((x) => x.id === b.dataset.vg);
      U.formulario('Gasto no ' + v.nome, [{ nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', valor: '' }, { nome: 'descricao', rotulo: 'O que foi', valor: 'Almoço' }, { nome: 'data', rotulo: 'Data', tipo: 'date', valor: U.hoje() }],
        (d) => MB.api('vale_gasto', { id: v.id, valor: Number(d.valor), descricao: d.descricao, data: d.data })); }; });
    el.querySelectorAll('[data-vge]').forEach((b) => { b.onclick = () => {
      const g = (vl.gastos || []).find((x) => x.id === b.dataset.vge);
      if (!g) return;
      U.formulario('Editar gasto do ' + g.vale_nome, [
        { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', valor: g.valor },
        { nome: 'descricao', rotulo: 'O que foi', valor: g.descricao || '' },
        { nome: 'data', rotulo: 'Data', tipo: 'date', valor: g.data || U.hoje() },
      ], (d) => MB.api('vale_gasto', { vale_id: g.vale_id || g.id_vale || '', id: g.id, valor: Number(d.valor), descricao: d.descricao, data: d.data }),
        null);
    }; });
    el.querySelectorAll('[data-vgd]').forEach((b) => { b.onclick = () => {
      if (confirm('Tem certeza que deseja apagar este gasto?')) {
        MB.api('vale_gasto_apagar', { id: b.dataset.vgd }).then(() => MB.telas.beneficios(el));
      }
    }; });
    el.querySelectorAll('[data-mil]').forEach((b) => { b.onclick = () => {
      const p = r.programas.find((x) => x.id === b.dataset.mil);
      U.formulario('Editar ' + p.programa, [{ nome: 'saldo', rotulo: 'Saldo de pontos', tipo: 'number', valor: p.saldo }, { nome: 'valor_milheiro', rotulo: 'Valor do milheiro (R$ por 1.000 pontos)', tipo: 'number', valor: p.valor_milheiro }, { nome: 'validade', rotulo: 'Vencimento', tipo: 'date', valor: p.validade || '' }],
        (d) => MB.api('pontos_salvar', { id: p.id, programa: p.programa, saldo: Number(d.saldo), valor_milheiro: Number(d.valor_milheiro), validade: d.validade || '' }));
    }; });
  };

