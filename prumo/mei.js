'use strict';
// Kernex Finance: aba "MEI e notas" (dono 04/12/2026). Cadastro da MEI, notas emitidas/recebidas (XML ou à mão),
// limite do ano, DAS, declaração anual, conciliação com os lançamentos e relatório mensal das receitas (CSV).
// Não emite nota, não paga DAS e não entrega declaração: só organiza.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const NOME_TIPO = { nfe: 'NF-e', nfce: 'NFC-e', nfse: 'NFS-e', outro: 'Outro' };
  const NOME_STATUS = { pago: '✅ pago', atrasado: '⚠️ atrasado', a_vencer: '⏳ a vencer' };
  const lerArquivo = (f) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result || '')); r.onerror = falha; r.readAsText(f); });
  const baixar = (conteudo, nome) => { const blob = new Blob(['﻿' + conteudo], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };

  MB.telas.mei = async (el) => {
    const { brl, esc, aba } = await carregarUi();
    aba('mei');
    const anoAtual = new Date().getFullYear();
    let ano = String(anoAtual); let direcao = ''; let busca = '';
    const msg = (t, erro) => { const m = el.querySelector('#mei-msg'); if (m) { m.textContent = t; m.className = erro ? 'fraco verm' : 'fraco'; } };
    const chamar = async (acao, dados) => { try { return await MB.api(acao, dados); } catch (e) { msg(e.message || 'Não deu certo. Tente de novo.', true); throw e; } };

    const formConfig = (c) => `
      <div class="card"><h3 style="margin:0 0 6px">🏢 Minha MEI</h3>
        <label>CNPJ</label><input id="mc-cnpj" inputmode="numeric" value="${esc(c.cnpj || '')}" placeholder="00.000.000/0000-00">
        <label>Nome da empresa</label><input id="mc-razao" value="${esc(c.razao || '')}">
        <label>Atividade principal</label><select id="mc-ativ">${[['servicos', 'Serviços'], ['comercio', 'Comércio'], ['industria', 'Indústria']].map(([v, n]) => `<option value="${v}"${(c.atividade || 'servicos') === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <label>Data de abertura</label><input id="mc-abertura" type="date" value="${esc(c.abertura || '')}">
        <label>Valor mensal do DAS (veja no Portal do Empreendedor)</label><input id="mc-das" inputmode="decimal" value="${c.das_valor ? String(c.das_valor).replace('.', ',') : ''}" placeholder="ex.: 80,90">
        <label>Limite anual do MEI</label><input id="mc-lim" inputmode="decimal" value="${String(c.limite_anual || 81000).replace('.', ',')}">
        <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input id="mc-emp" type="checkbox"${c.tem_empregado ? ' checked' : ''} style="width:auto"> Tenho empregado</label>
        <button class="btn" id="mc-salvar" type="button" style="margin-top:8px">Salvar</button></div>`;

    const desenhar = async () => {
      const [p, l] = await Promise.all([chamar('mei_painel', { ano }), chamar('nota_listar', { ano, direcao, busca })]);
      const cfg = p.config;
      const barra = Math.min(100, p.usado_pct);
      const cor = p.usado_pct > 100 ? '#b91c1c' : p.usado_pct >= 80 ? '#d97706' : '#16a34a';
      el.innerHTML = `
        <div id="mei-msg" class="fraco" role="status" aria-live="polite"></div>
        ${p.alertas.map((a) => `<div class="card" style="border-left:4px solid ${a.nivel === 'alto' ? '#FF5A5F' : '#F5A623'}">${a.nivel === 'alto' ? '🚨' : '🔔'} ${esc(a.texto)}${a.tipo === 'das_atrasado' ? ' <button class="btn sec mini" id="mei-das-todos" type="button">Marcar atrasados como pagos</button>' : ''}</div>`).join('')}
        ${cfg ? `
        <div class="card"><h3 style="margin:0 0 6px">📈 Faturamento ${esc(ano)}</h3>
          <label>Ano</label><select id="mei-ano">${[0, 1, 2, 3].map((i) => `<option value="${anoAtual - i}"${String(anoAtual - i) === ano ? ' selected' : ''}>${anoAtual - i}</option>`).join('')}</select>
          <div style="font-size:1.6rem;font-weight:700;margin-top:8px">${brl(p.faturamento.total)}</div>
          <div class="fraco">de ${brl(p.limite.valor)}${p.limite.proporcional ? ` (proporcional: ${p.limite.meses} meses)` : ''} · ${String(p.usado_pct).replace('.', ',')}% usado · disponível ${brl(p.disponivel)}</div>
          <div class="barra" style="height:10px;margin:8px 0" role="progressbar" aria-valuenow="${p.usado_pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Limite do MEI usado"><i style="width:${barra}%;background:${cor}"></i></div>
          <div class="fraco">Com nota ${brl(p.faturamento.com_nota)} · sem nota ${brl(p.faturamento.sem_nota)} · ${p.notas_emitidas} emitida(s), ${p.notas_recebidas} recebida(s)${p.sem_conciliar ? ` · ${p.sem_conciliar} emitida(s) sem lançamento ligado` : ''}</div>
          <button class="btn" id="mei-rel" type="button" style="margin-top:8px">⬇️ Relatório mensal das receitas (CSV)</button></div>

        <div class="card"><h3 style="margin:0 0 6px">🧾 Notas fiscais</h3>
          <label for="mei-xml">Importar XML (pode escolher vários)</label><input id="mei-xml" type="file" accept=".xml,text/xml,application/xml" multiple>
          <details style="margin-top:8px"><summary>Lançar nota à mão</summary>
            <label>Tipo</label><select id="mn-tipo"><option value="nfse">NFS-e (serviço)</option><option value="nfe">NF-e (produto)</option><option value="nfce">NFC-e</option><option value="outro">Outro</option></select>
            <label>Emitida por mim ou recebida?</label><select id="mn-dir"><option value="emitida">Emitida (venda)</option><option value="recebida">Recebida (compra)</option></select>
            <label>Número</label><input id="mn-num">
            <label>Data</label><input id="mn-data" type="date">
            <label>Valor</label><input id="mn-valor" inputmode="decimal" placeholder="ex.: 1.500,00">
            <label>Cliente / fornecedor</label><input id="mn-quem">
            <label>Descrição</label><input id="mn-desc">
            <button class="btn" id="mn-salvar" type="button" style="margin-top:8px">Salvar nota</button></details>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <select id="mei-dir" aria-label="Filtrar notas"><option value="">Todas</option><option value="emitida"${direcao === 'emitida' ? ' selected' : ''}>Emitidas</option><option value="recebida"${direcao === 'recebida' ? ' selected' : ''}>Recebidas</option></select>
            <input id="mei-busca" placeholder="Buscar: número, nome ou valor" value="${esc(busca)}" style="flex:1;min-width:160px"></div>
          <div class="fraco" style="margin-top:6px">${l.notas.length} nota(s) · total válido ${brl(l.total)}</div>
          ${l.notas.map((n) => `<div class="item"><div><div class="n">${esc(NOME_TIPO[n.tipo] || n.tipo)} ${esc(n.numero || '')} · ${n.direcao === 'emitida' ? 'emitida' : 'recebida'}${n.status === 'cancelada' ? ' · <b>cancelada</b>' : ''}</div>
              <div class="fraco">${esc(n.data)} · ${esc(n.direcao === 'emitida' ? n.destinatario_nome : n.emitente_nome) || '—'}${n.descricao ? ' · ' + esc(n.descricao.slice(0, 60)) : ''}</div>
              <div class="fraco">${n.lancamento_id ? '🔗 ligada a um lançamento' : n.status === 'cancelada' ? '' : `<button class="btn sec mini" data-conc="${esc(n.id)}" type="button">Ligar a um lançamento</button> · <button class="btn sec mini" data-lancar="${esc(n.id)}" type="button">Criar lançamento da empresa</button>`} · <button class="btn sec mini" data-apagar="${esc(n.id)}" type="button">Apagar</button></div>
              <div data-cands="${esc(n.id)}"></div></div><div class="v">${brl(n.valor)}</div></div>`).join('') || '<div class="fraco">Nenhuma nota neste ano. Importe o XML da nota (o emissor manda junto com o PDF) ou lance à mão.</div>'}</div>

        <div class="card"><h3 style="margin:0 0 6px">💵 Receitas sem nota</h3>
          <div class="fraco">Venda para pessoa física sem nota também conta no limite. Informe o total do mês.</div>
          <label>Mês</label><input id="mr-mes" type="month">
          <label>Comércio</label><input id="mr-com" inputmode="decimal"><label>Indústria</label><input id="mr-ind" inputmode="decimal"><label>Serviços</label><input id="mr-ser" inputmode="decimal">
          <button class="btn" id="mr-salvar" type="button" style="margin-top:8px">Salvar mês</button></div>

        <div class="card"><h3 style="margin:0 0 6px">📅 DAS mensal</h3><div class="fraco">Vence todo dia 20 do mês seguinte (fim de semana/feriado: próximo dia útil). Pague no Portal do Empreendedor ou no app MEI.</div>
          ${p.das.slice().reverse().map((d) => `<div class="item"><div><div class="n">${esc(d.competencia)} · ${NOME_STATUS[d.status]}</div><div class="fraco">vence ${esc(d.vencimento)}${d.pago_em ? ' · pago em ' + esc(d.pago_em) : ''}</div></div><div class="v">${d.valor ? brl(d.valor) : '—'} ${d.status === 'pago' ? `<button class="btn sec mini" data-despagar="${esc(d.competencia)}" type="button">desfazer</button>` : `<button class="btn sec mini" data-pagar="${esc(d.competencia)}" type="button">marcar pago</button>`}</div></div>`).join('') || '<div class="fraco">Sem competências neste ano.</div>'}</div>

        ${p.dasn ? `<div class="card"><h3 style="margin:0 0 6px">📝 Declaração anual (DASN-SIMEI) de ${esc(p.dasn.ano)}</h3>
          <div class="fraco">Prazo: ${esc(p.dasn.prazo)} · ${p.dasn.entregue ? '✅ marcada como entregue' : '⏳ não marcada como entregue'}</div>
          <div class="item"><div class="n">Receita bruta total</div><div class="v">${brl(p.dasn.receita_total)}</div></div>
          <div class="item"><div class="n">Comércio e indústria</div><div class="v">${brl(p.dasn.receita_comercio_industria)}</div></div>
          <div class="item"><div class="n">Serviços</div><div class="v">${brl(p.dasn.receita_servicos)}</div></div>
          <div class="fraco">Teve empregado: ${p.dasn.tem_empregado ? 'sim' : 'não'}. Confira os números antes de declarar.</div>
          <button class="btn" id="mei-dasn" type="button" style="margin-top:8px">${p.dasn.entregue ? 'Desmarcar entrega' : 'Já entreguei'}</button></div>` : ''}
        <div class="card"><h3 style="margin:0 0 6px">📊 DRE da empresa ${esc(ano)}</h3><div id="mei-dre" class="fraco">Calculando…</div></div>
        <details class="card"><summary><b>🏷️ Centros de custo</b> <span class="fraco">(separe por projeto, loja ou cliente)</span></summary><div id="mei-cc" class="fraco" style="margin-top:8px">Carregando…</div></details>` : ''}
        ${formConfig(cfg || {})}
        <div class="fraco" style="margin:8px 0">${esc(p.aviso)} Fonte: ${esc(p.fonte)}. Atualizado ${esc(new Date(p.atualizado_em).toLocaleString('pt-BR'))}.</div>`;
      ligar(p);
      if (cfg) desenharDre();
    };

    // DRE gerencial (regime de caixa) e centros de custo, com os lançamentos da empresa (perfil PJ).
    const desenharDre = async () => {
      const alvo = el.querySelector('#mei-dre'); const cc = el.querySelector('#mei-cc');
      if (!alvo) return;
      const [d, c] = await Promise.all([chamar('dre_ver', { ano }), chamar('centros_listar')]);
      const linha = (n, v, forte) => `<div class="item"><div class="n"${forte ? '' : ' style="font-weight:400"'}>${esc(n)}</div><div class="v">${brl(v)}</div></div>`;
      alvo.innerHTML = d.lancamentos ? `${linha('Receita bruta', d.receita_bruta, true)}${linha('(−) Impostos (DAS e outros)', d.impostos)}${linha('= Receita líquida', d.receita_liquida, true)}
        ${d.despesas_por_categoria.map((x) => linha('(−) ' + x.categoria, x.valor)).join('')}${linha('= Resultado', d.resultado, true)}
        <div class="fraco">Margem: ${d.margem_pct == null ? '—' : String(d.margem_pct).replace('.', ',') + '%'}</div>
        ${d.por_centro.length > 1 ? '<div style="margin-top:8px"><b>Por centro de custo</b></div>' + d.por_centro.map((x) => linha(x.centro, x.resultado)).join('') : ''}
        <button class="btn sec" id="mei-dre-csv" type="button">⬇️ Baixar DRE (CSV)</button><div class="fraco" style="margin-top:6px">${esc(d.aviso)}</div>`
        : 'Sem lançamentos da empresa neste ano. Notas viram lançamentos em "Criar lançamento da empresa", e no + Lançar você pode marcar "empresa".';
      const b = el.querySelector('#mei-dre-csv'); if (b) b.onclick = async () => { const r = await chamar('dre_csv', { ano }); baixar(r.csv, r.nome_arquivo); };
      if (!cc) return;
      cc.innerHTML = c.recentes.length ? `<datalist id="mei-cc-lista">${c.centros.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`
        + c.recentes.map((l) => `<div class="item"><div><div class="n">${esc(l.descricao)}</div><div class="fraco">${esc(l.data)} · ${l.tipo === 'receita' ? '+' : '−'}${brl(l.valor)}</div></div><input list="mei-cc-lista" data-cc="${esc(l.id)}" value="${esc(l.centro_custo)}" placeholder="centro" style="max-width:140px" aria-label="Centro de custo de ${esc(l.descricao)}"></div>`).join('')
        : 'Sem lançamentos da empresa ainda.';
      cc.querySelectorAll('[data-cc]').forEach((i) => { i.onchange = async () => { await chamar('lanc_centro', { id: i.dataset.cc, centro_custo: i.value }); msg('Centro de custo salvo.'); desenharDre(); }; });
    };

    const num = (id) => (el.querySelector(id) || {}).value || '';
    const ligar = (p) => {
      const q = (s) => el.querySelector(s);
      q('#mc-salvar').onclick = async () => {
        await chamar('mei_config_salvar', { cnpj: num('#mc-cnpj'), razao: num('#mc-razao'), atividade: num('#mc-ativ'), abertura: num('#mc-abertura'), das_valor: num('#mc-das'), limite_anual: num('#mc-lim'), tem_empregado: q('#mc-emp').checked });
        await desenhar(); msg('Dados da MEI salvos.');
      };
      if (!p.config) return;
      q('#mei-ano').onchange = (e) => { ano = e.target.value; desenhar(); };
      q('#mei-dir').onchange = (e) => { direcao = e.target.value; desenhar(); };
      let t; q('#mei-busca').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { busca = e.target.value; desenhar().then(() => { const b = q('#mei-busca'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }); }, 400); };
      q('#mei-rel').onclick = async () => { const r = await chamar('mei_relatorio', { ano }); baixar(r.csv, r.nome_arquivo); };
      q('#mei-xml').onchange = async (e) => {
        const fs = [...e.target.files].slice(0, 50);
        if (!fs.length) return;
        msg('Lendo ' + fs.length + ' arquivo(s)…');
        const arquivos = await Promise.all(fs.map(async (f) => ({ nome: f.name, conteudo: f.size > 1_500_000 ? '' : await lerArquivo(f) })));
        const r = await chamar('nota_importar', { arquivos });
        await desenhar();
        msg(`${r.importadas.length} nota(s) importada(s), ${r.repetidas.length} já existia(m), ${r.rejeitadas.length} recusada(s).${r.rejeitadas.length ? ' ' + r.rejeitadas.map((x) => x.nome + ': ' + x.motivo).join(' | ') : ''}`, r.rejeitadas.length > 0);
      };
      q('#mn-salvar').onclick = async () => {
        const dir = num('#mn-dir'); const quem = num('#mn-quem');
        await chamar('nota_salvar', { tipo: num('#mn-tipo'), direcao: dir, numero: num('#mn-num'), data: num('#mn-data'), valor: num('#mn-valor'), descricao: num('#mn-desc'),
          emitente_doc: dir === 'emitida' ? p.config.cnpj : '', emitente_nome: dir === 'emitida' ? p.config.razao : quem, destinatario_nome: dir === 'emitida' ? quem : p.config.razao });
        await desenhar(); msg('Nota salva.');
      };
      q('#mr-salvar').onclick = async () => { await chamar('mei_receita_salvar', { mes: num('#mr-mes'), comercio: num('#mr-com'), industria: num('#mr-ind'), servicos: num('#mr-ser') }); await desenhar(); msg('Receitas do mês salvas.'); };
      const dasn = q('#mei-dasn'); if (dasn) dasn.onclick = async () => { await chamar('mei_dasn_marcar', { ano: p.dasn.ano, entregue: !p.dasn.entregue }); await desenhar(); };
      el.querySelectorAll('[data-pagar]').forEach((b) => { b.onclick = async () => { const v = prompt('Valor pago do DAS de ' + b.dataset.pagar + ' (deixe vazio para usar o valor cadastrado):', p.config.das_valor ? String(p.config.das_valor).replace('.', ',') : ''); if (v === null) return; await chamar('mei_das_marcar', { competencia: b.dataset.pagar, valor: v }); await desenhar(); }; });
      const todos = q('#mei-das-todos');
      if (todos) todos.onclick = async () => {
        const cs = p.das.filter((d) => d.status === 'atrasado').map((d) => d.competencia);
        if (!confirm(`Marcar ${cs.length} DAS (${cs[0]} a ${cs[cs.length - 1]}) como pagos, com o valor cadastrado?`)) return;
        await chamar('mei_das_marcar', { competencias: cs }); await desenhar(); msg(cs.length + ' DAS marcados como pagos.');
      };
      el.querySelectorAll('[data-despagar]').forEach((b) => { b.onclick = async () => { await chamar('mei_das_marcar', { competencia: b.dataset.despagar, pago: false }); await desenhar(); }; });
      el.querySelectorAll('[data-apagar]').forEach((b) => { b.onclick = async () => { if (!confirm('Apagar esta nota do Finance? O arquivo original não é afetado.')) return; await chamar('nota_apagar', { id: b.dataset.apagar }); await desenhar(); }; });
      el.querySelectorAll('[data-lancar]').forEach((b) => { b.onclick = async () => { if (!confirm('Criar um lançamento da empresa (PJ) com o valor desta nota?')) return; await chamar('nota_lancar', { nota_id: b.dataset.lancar }); await desenhar(); msg('Lançamento criado e ligado à nota.'); }; });
      el.querySelectorAll('[data-conc]').forEach((b) => { b.onclick = async () => {
        const alvo = el.querySelector(`[data-cands="${CSS.escape(b.dataset.conc)}"]`);
        const r = await chamar('nota_candidatos', { nota_id: b.dataset.conc });
        alvo.innerHTML = r.candidatos.length ? `<div class="fraco">${esc(r.aviso)}</div>` + r.candidatos.map((c) => `<div class="fraco" style="margin:4px 0">• ${esc(c.data)} · ${esc(c.descricao)} · ${brl(c.valor)} · confiança ${esc(c.confianca)} (${esc(c.motivos.join(', '))}) <button class="btn sec mini" data-ligar="${esc(c.lancamento_id)}" type="button">é este</button></div>`).join('') : '<div class="fraco">Nenhum lançamento parecido (mesmo valor e data próxima). Use "Criar lançamento da empresa".</div>';
        alvo.querySelectorAll('[data-ligar]').forEach((x) => { x.onclick = async () => { await chamar('nota_vincular', { nota_id: b.dataset.conc, lancamento_id: x.dataset.ligar }); await desenhar(); msg('Nota ligada ao lançamento.'); }; });
      }; });
    };
    await desenhar();
  };
})();
