'use strict';
// Redesign: aba Benefícios (plano, tela 7). Quanto valem seus pontos (milheiro editável), o que vence em 30/60/90 dias,
// os programas e os cartões com anuidade e pontos por real. Nunca pede senha de programa.
(function () {
  const MB = window.MB;
  const carregar = () => MB.hub ? Promise.resolve(MB.hub) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/hubs.js'; s.onload = () => ok(MB.hub); s.onerror = falha; document.body.appendChild(s); });
  const dmy = (d) => (d ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}/${String(d).slice(0, 4)}` : 'sem vencimento');
  const COR = { 30: '#FF5A5F', 60: '#F5A623', 90: '#5B8DFF' };
  MB.telas.beneficios = async (el) => {
    const H = await carregar(); const U = await H.ui(); U.aba('beneficios');
    const [r, vl] = await Promise.all([MB.api('beneficios_resumo'), MB.api('vale_listar').catch(() => ({ vales: [], total: 0 }))]);
    const n = (v) => Number(v || 0).toLocaleString('pt-BR');
    el.innerHTML = `<div class="kh">
      <section class="card kh-larga" style="background:linear-gradient(140deg,#17255A 0%,#121B33 65%)"><div class="sub">Seus pontos valem cerca de</div>
        <div style="font-size:32px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums">${r.valor_estimado > 0 ? H.brl(r.valor_estimado) : '<span class="kh-zero">—</span>'}</div>
        <div class="sub">${n(r.total_pontos)} pontos · estimativa com o milheiro que você define</div>
        ${r.vencendo.length ? r.vencendo.slice(0, 3).map((p) => `<div class="kh-ag"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${COR[p.faixa]};margin-right:6px"></span>${n(p.saldo)} pts ${H.esc(p.programa)} vencem em ${p.dias} dia(s)</span></div>`).join('') + '<div class="sub" style="margin-top:6px">Use, transfira ou resgate antes de vencer.</div>' : ''}
      </section>
      <section class="card"><b>🍽️ Vale refeição e alimentação</b>${vl.vales.length ? vl.vales.map((v) => {
        const gastos = (Array.isArray(v.gastos) ? v.gastos : (Array.isArray(vl.gastos) ? vl.gastos.filter((g) => g.vale_id === v.id || g.id_vale === v.id) : []));
        return `<div class="kh-ag"><span>${H.esc(v.nome)}<br><span class="sub">${H.esc(v.tipo_nome || v.tipo || '')}${v.recarga > 0 ? ' · recarga ' + H.brl(v.recarga) + (v.dia_recarga ? ' dia ' + v.dia_recarga : '') : ''}</span></span><span style="text-align:right"><b class="kh-in">${H.brl(v.saldo)}</b><br><button class="btn sec mini" type="button" data-vg="${H.esc(v.id)}" style="margin-top:4px">Lançar gasto</button> <button class="btn sec mini" type="button" data-ve="${H.esc(v.id)}" aria-label="Editar" style="margin-top:4px">✏️</button> <button class="btn sec mini" type="button" data-vd="${H.esc(v.id)}" aria-label="Apagar" style="margin-top:4px">🗑</button></span></div>` +
          (gastos.length ? gastos.map((g) => {
            const gid = g.id || g.gasto_id;
            return `<div class="kh-ag" style="margin-left:14px;padding:4px 0;font-size:13px;border-top:1px dashed rgba(255,255,255,0.08)"><span>${H.esc(g.descricao || 'Gasto')}<br><span class="sub">${g.data ? dmy(g.data) : ''}</span></span><span style="text-align:right"><b class="kh-out">-${H.brl(g.valor)}</b><br><button class="btn sec mini" type="button" data-ge="${H.esc(gid)}" data-gvid="${H.esc(v.id)}" aria-label="Editar" style="margin-top:2px">✏️</button> <button class="btn sec mini" type="button" data-gd="${H.esc(gid)}" data-gvid="${H.esc(v.id)}" aria-label="Apagar" style="margin-top:2px">🗑</button></span></div>`;
          }).join('') : '');
      }).join('')
        : '<p class="sub" style="margin:6px 0 0">Cadastre o seu Ticket, VR, Alelo ou Sodexo: saldo e quanto cai por mês.</p>'}
        <button class="btn sec" type="button" id="kb-vale-novo">➕ Cadastrar vale</button></section>
      <section class="card"><b>✈️ Programas</b>${r.programas.length ? r.programas.map((p) => `<div class="kh-ag"><span>${H.esc(p.programa)}<br><span class="sub">${p.validade ? 'vence ' + dmy(p.validade) : 'sem vencimento'} · milheiro ${H.brl(p.valor_milheiro)}</span></span><span style="text-align:right"><b>${n(p.saldo)}</b><br><span class="sub">${H.brl(p.valor)}</span> <button class="btn sec mini" type="button" data-mil="${H.esc(p.id)}" aria-label="Editar">✏️</button></span></div>`).join('')
        : '<p class="sub" style="margin:6px 0 0">Nenhum programa ainda. Mande o print do app (Smiles, Latam Pass, Livelo, pontos do cartão).</p>'}
        <button class="btn sec" type="button" data-ir="pontos">Ver milhas e pontos</button></section>
      <section class="card"><b>💳 Cartões e benefícios</b>${r.cartoes.length ? r.cartoes.map((k) => `<div class="kh-ag"><span>${H.esc(k.nome)}<br><span class="sub">${k.pontos_por_real ? String(k.pontos_por_real).replace('.', ',') + ' pt por real' : 'pontos por real não informado'}${k.cashback_pct ? ' · cashback ' + String(k.cashback_pct).replace('.', ',') + '%' : ''}</span></span><span class="${k.anuidade > 0 ? 'kh-out' : 'kh-zero'}">${k.anuidade > 0 ? 'anuidade ' + H.brl(k.anuidade) : 'sem anuidade'}</span></div>`).join('')
        : '<p class="sub" style="margin:6px 0 0">Nenhum cartão cadastrado.</p>'}
        <button class="btn sec" type="button" data-ir="cartoes">Ver cartões</button></section>
      ${H.lista([
        ['viagens', '🧳', 'Viagens', 'Planejar com milhas'],
        ['voos', '✈️', 'Radar de voos', 'Rotas salvas, preço em reais e milhas, aviso quando cai'],
        ['economizar', '💡', 'Economizar', 'Onde dá para gastar menos'],
        ['impostos', '🧾', 'Impostos', 'IR, IPVA, IPTU'],
        ['conversa', '💬', 'Conversa', 'Mande texto, áudio, foto ou nota'],
        ['mei', '🏢', 'MEI e notas', 'Notas, limite, DAS e declaração'],
      ])}
      <p class="sub kh-larga" style="text-align:center">${H.esc(r.aviso)}</p>
    </div>`;
    H.ligar(el);
    const uiForm = (MB.ui && MB.ui.formulario) ? MB.ui : U;
    const formVale = (v) => uiForm.formulario(v ? 'Editar ' + v.nome : 'Cadastrar vale', [
      { nome: 'nome', rotulo: 'Nome (ex.: Ticket Restaurante)', valor: v ? v.nome : '' },
      { nome: 'tipo', rotulo: 'Tipo', opcoes: U.opcoes(vl.tipos || { refeicao: 'Vale refeição', alimentacao: 'Vale alimentação', outro: 'Outro benefício' }, v ? v.tipo : 'refeicao') },
      { nome: 'saldo', rotulo: 'Saldo de hoje (R$)', tipo: 'number', valor: v ? v.saldo : '' },
      { nome: 'recarga', rotulo: 'Quanto cai por mês (R$)', tipo: 'number', valor: v ? v.recarga : '' },
      { nome: 'dia_recarga', rotulo: 'Dia que cai (1 a 31)', tipo: 'number', valor: v ? v.dia_recarga : '' },
    ], async (d) => { await MB.api('vale_salvar', { ...d, id: v ? v.id : undefined }); MB.telas.beneficios(el); }, v ? async () => { if (confirm('Apagar o vale ' + v.nome + '?')) { await MB.api('vale_apagar', { id: v.id }); MB.telas.beneficios(el); } } : null);
    el.querySelector('#kb-vale-novo').onclick = () => formVale(null);
    el.querySelectorAll('[data-ve]').forEach((b) => { b.onclick = () => formVale(vl.vales.find((x) => x.id === b.dataset.ve)); });
    el.querySelectorAll('[data-vd]').forEach((b) => { b.onclick = async () => {
      const v = vl.vales.find((x) => x.id === b.dataset.vd);
      if (v && confirm('Apagar o vale ' + v.nome + '?')) { await MB.api('vale_apagar', { id: v.id }); MB.telas.beneficios(el); }
    }; });
    el.querySelectorAll('[data-vg]').forEach((b) => { b.onclick = () => { const v = vl.vales.find((x) => x.id === b.dataset.vg);
      if (!v) return;
      uiForm.formulario('Gasto no ' + v.nome, [{ nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', valor: '' }, { nome: 'descricao', rotulo: 'O que foi', valor: 'Almoço' }, { nome: 'data', rotulo: 'Data', tipo: 'date', valor: U.hoje() }],
        async (d) => { await MB.api('vale_gasto', { id: v.id, vale_id: v.id, valor: Number(d.valor), descricao: d.descricao, data: d.data }); MB.telas.beneficios(el); }); }; });
    const acharGasto = (gid, vid) => {
      const v = vl.vales.find((x) => x.id === vid);
      const lista = v ? (Array.isArray(v.gastos) ? v.gastos : (Array.isArray(vl.gastos) ? vl.gastos.filter((x) => x.vale_id === v.id || x.id_vale === v.id) : [])) : (vl.gastos || []);
      return { v, g: lista.find((x) => String(x.id || x.gasto_id) === String(gid)) };
    };
    const formGasto = (v, g) => {
      const gid = g.id || g.gasto_id;
      const vid = v ? v.id : g.vale_id;
      uiForm.formulario('Editar gasto' + (v ? ' - ' + v.nome : ''), [
        { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', valor: g.valor },
        { nome: 'descricao', rotulo: 'O que foi', valor: g.descricao || '' },
        { nome: 'data', rotulo: 'Data', tipo: 'date', valor: g.data || U.hoje() },
      ], async (d) => {
        const dados = { id: gid, gasto_id: gid, vale_id: vid, valor: Number(d.valor), descricao: d.descricao, data: d.data };
        try { await MB.api('vale_gasto_salvar', dados); } catch { await MB.api('vale_gasto', dados); }
        MB.telas.beneficios(el);
      }, async () => {
        if (confirm('Apagar este gasto?')) {
          try { await MB.api('vale_gasto_apagar', { id: gid, gasto_id: gid, vale_id: vid }); } catch { await MB.api('vale_apagar_gasto', { id: gid, gasto_id: gid, vale_id: vid }); }
          MB.telas.beneficios(el);
        }
      });
    };
    el.querySelectorAll('[data-ge]').forEach((b) => { b.onclick = () => {
      const { v, g } = acharGasto(b.dataset.ge, b.dataset.gvid);
      if (g) formGasto(v, g);
    }; });
    el.querySelectorAll('[data-gd]').forEach((b) => { b.onclick = async () => {
      const { v, g } = acharGasto(b.dataset.gd, b.dataset.gvid);
      const gid = b.dataset.gd;
      const vid = v ? v.id : (g ? g.vale_id : b.dataset.gvid);
      const desc = g && g.descricao ? ` o gasto "${g.descricao}"` : 'este gasto';
      if (confirm(`Apagar ${desc}?`)) {
        try { await MB.api('vale_gasto_apagar', { id: gid, gasto_id: gid, vale_id: vid }); } catch { await MB.api('vale_apagar_gasto', { id: gid, gasto_id: gid, vale_id: vid }); }
        MB.telas.beneficios(el);
      }
    }; });
    el.querySelectorAll('[data-mil]').forEach((b) => { b.onclick = () => {
      const p = r.programas.find((x) => x.id === b.dataset.mil);
      U.formulario('Editar ' + p.programa, [{ nome: 'saldo', rotulo: 'Saldo de pontos', tipo: 'number', valor: p.saldo }, { nome: 'valor_milheiro', rotulo: 'Valor do milheiro (R$ por 1.000 pontos)', tipo: 'number', valor: p.valor_milheiro }, { nome: 'validade', rotulo: 'Vencimento', tipo: 'date', valor: p.validade || '' }],
        (d) => MB.api('pontos_salvar', { id: p.id, programa: p.programa, saldo: Number(d.saldo), valor_milheiro: Number(d.valor_milheiro), validade: d.validade || '' }));
    }; });
  };
})();
