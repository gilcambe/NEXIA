'use strict';
// Kernex Finance: aba "Horas de consultoria" (dono 10/12/2026). Cronômetro por cliente (o início fica
// gravado no servidor, então continua mesmo com o app fechado), lançamento manual, totais do mês
// por cliente e estimativa de quanto cai na conta PJ (MEI: bruto − DAS fixo − custos fixos).
// Horas nunca viram lançamento sozinhas: só o botão "Faturar" cria a receita PJ.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const baixar = (conteudo, nome) => { const blob = new Blob(['﻿' + conteudo], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
  const fmtTempo = (min) => { const m = Math.max(0, Math.round(min || 0)); const h = Math.floor(m / 60); return h ? `${h}h ${String(m % 60).padStart(2, '0')}min` : `${m}min`; };
  const numBR = (v) => Number(String(v == null ? '' : v).replace(/\./g, '').replace(',', '.'));

  MB.telas.horas = async (el) => {
    const { brl, esc, aba } = await carregarUi();
    aba('horas');
    let mes = hojeLocal().slice(0, 7);
    let timer = null;
    const msg = (t, erro) => { const m = el.querySelector('#horas-msg'); if (m) { m.textContent = t; m.className = erro ? 'fraco verm' : 'fraco'; } };
    const chamar = async (acao, dados) => { try { return await MB.api(acao, dados); } catch (e) { msg(e.message || 'Não deu certo. Tente de novo.', true); throw e; } };

    const desenhar = async () => {
      if (timer) { clearInterval(timer); timer = null; }
      const r = await chamar('horas_resumo', { mes });
      const clientes = r.clientes || [];
      const ativo = r.timer_ativo;
      const cfg = r.config || {};
      const sessoes = r.sessoes || [];
      const nomeCliente = (id) => (clientes.find((c) => c.id === id) || {}).nome || 'Cliente removido';
      el.innerHTML = `
        <div id="horas-msg" class="fraco" role="status" aria-live="polite"></div>
        <div class="card"><h3 style="margin:0 0 6px">⏱️ Cronômetro</h3>
          ${ativo ? `<div style="font-size:1.6rem;font-weight:700" id="horas-tempo">${fmtTempo((Date.now() - Date.parse(ativo.inicio)) / 60000)}</div>
            <div class="fraco">Rodando para ${esc(nomeCliente(ativo.cliente_id))} desde ${esc(String(ativo.inicio).slice(11, 16))} — continua mesmo com o app fechado.</div>
            <button class="btn" id="horas-parar" type="button" style="margin-top:8px">⏹️ Parar e registrar</button>`
          : `<label>Cliente</label><select id="horas-cliente">${clientes.filter((c) => c.ativo !== false).map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}${c.valor_hora ? ` — ${brl(c.valor_hora)}/h` : ''}</option>`).join('') || '<option value="">Cadastre um cliente abaixo</option>'}</select>
            <label>Descrição (opcional)</label><input id="horas-desc" placeholder="Ex.: suporte Taking, PO36082">
            <button class="btn" id="horas-iniciar" type="button" style="margin-top:8px" ${clientes.length ? '' : 'disabled'}>▶️ Iniciar</button>
            ${clientes.length ? '' : '<div class="fraco">Cadastre o primeiro cliente para começar.</div>'}`}
        </div>
        <div class="card"><h3 style="margin:0 0 6px">📅 Resumo do mês</h3>
          <label>Mês</label><input id="horas-mes" type="month" value="${esc(mes)}">
          <div style="font-size:1.6rem;font-weight:700;margin-top:8px">${brl(r.bruto)}</div>
          <div class="fraco">${esc(r.horas)} trabalhadas · ${r.por_cliente.length} cliente(s)</div>
          <div style="margin-top:8px">${r.deducoes.map((d) => `<div style="display:flex;justify-content:space-between"><span>${esc(d.nome)}</span><span>${d.valor == null ? '—' : '− ' + brl(d.valor)}</span></div>`).join('')}</div>
          <div style="display:flex;justify-content:space-between;font-weight:700;margin-top:6px"><span>Líquido estimado (MEI)</span><span>${r.liquido_estimado == null ? 'configure o DAS' : brl(r.liquido_estimado)}</span></div>
          <div class="fraco" style="margin-top:6px">${r.premissas.map(esc).join('<br>')}<br>${esc(r.aviso)}</div>
          ${r.por_cliente.map((p) => `<div style="display:flex;justify-content:space-between;margin-top:4px;align-items:center"><span>${esc(p.cliente)} · ${esc(p.horas)}</span><span>${brl(p.bruto)} <button class="btn sec mini" type="button" style="margin-top:0" data-relatorio="${esc(p.cliente_id)}">📄 Relatório e nota</button></span></div>`).join('')}
          <button class="btn sec" id="horas-csv" type="button" style="margin-top:8px">⬇️ Exportar CSV do mês</button></div>
        <div class="card"><h3 style="margin:0 0 6px">✍️ Lançar horas à mão</h3>
          <label>Cliente</label><select id="hm-cliente">${clientes.filter((c) => c.ativo !== false).map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select>
          <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px"><div style="grid-column:1/-1"><label>Data</label><input id="hm-data" type="date" value="${hojeLocal()}"></div>
          <div><label>Início</label><input id="hm-ini" type="time" value="09:00"></div><div><label>Fim</label><input id="hm-fim" type="time" value="10:00"></div></div>
          <label>Descrição</label><input id="hm-desc" placeholder="Ex.: suporte Taking">
          <button class="btn" id="hm-salvar" type="button" style="margin-top:8px">Salvar sessão</button></div>
        <div class="card"><h3 style="margin:0 0 6px">🗂️ Sessões do mês</h3>
          ${sessoes.length ? sessoes.map((s) => `<div class="item" style="display:flex;justify-content:space-between;gap:8px;align-items:center">
            <span>${esc(String(s.data).slice(8, 10))}/${esc(String(s.data).slice(5, 7))} · ${esc(nomeCliente(s.cliente_id))} · ${fmtTempo(s.minutos)}${s.descricao ? ` · ${esc(s.descricao)}` : ''}<br><span class="fraco">${esc(s.status)}${s.valor_bruto != null ? ` · ${brl(s.valor_bruto)}` : ''}</span></span>
            <span style="display:flex;gap:6px">${s.status === 'pendente' ? `<button class="btn sec mini" type="button" data-fat="${esc(s.id)}">Faturar</button><button class="btn sec mini" type="button" data-del="${esc(s.id)}" aria-label="Apagar sessão">✕</button>` : s.status === 'faturado' ? `<button class="btn sec mini" type="button" data-pago="${esc(s.id)}">Marcar pago</button>` : ''}</span></div>`).join('')
          : '<div class="fraco">Nenhuma sessão neste mês.</div>'}</div>
        <div class="card"><h3 style="margin:0 0 6px">👥 Clientes</h3>
          ${clientes.map((c) => `<div style="display:flex;justify-content:space-between"><span>${esc(c.nome)}${c.ativo === false ? ' (inativo)' : ''}</span><span class="fraco">${c.valor_hora ? brl(c.valor_hora) + '/h' : 'R$ 50,00/h (padrão)'}</span></div>`).join('') || '<div class="fraco">Nenhum cliente ainda.</div>'}
          <details style="margin-top:8px"><summary>Adicionar cliente</summary>
            <label>Nome</label><input id="hc-nome" placeholder="Ex.: Taking Results">
            <label>Valor da hora (R$) — vazio usa o padrão</label><input id="hc-valor" inputmode="decimal" placeholder="50,00">
            <button class="btn" id="hc-salvar" type="button" style="margin-top:8px">Salvar cliente</button></details></div>
        <div class="card"><h3 style="margin:0 0 6px">⚙️ Configuração</h3>
          <label>Valor padrão da hora (R$)</label><input id="hg-valor" inputmode="decimal" value="${cfg.valor_hora_padrao ? String(cfg.valor_hora_padrao).replace('.', ',') : '50,00'}">
          <label>Valor mensal do DAS (R$) — se vazio, usa o da aba MEI e notas</label><input id="hg-das" inputmode="decimal" value="${cfg.das_valor ? String(cfg.das_valor).replace('.', ',') : ''}" placeholder="ex.: 80,90">
          <label>Custos fixos mensais (um por linha: nome; valor)</label><textarea id="hg-custos" rows="3" placeholder="Contador; 150,00">${(cfg.custos_fixos || []).map((f) => `${f.nome}; ${String(f.valor).replace('.', ',')}`).join('\n')}</textarea>
          <button class="btn" id="hg-salvar" type="button" style="margin-top:8px">Salvar configuração</button></div>`;
      if (ativo) {
        const t0 = Date.parse(ativo.inicio);
        timer = setInterval(() => { const e = el.querySelector('#horas-tempo'); if (e) e.textContent = fmtTempo((Date.now() - t0) / 60000); }, 30000);
        el.querySelector('#horas-parar').onclick = async () => { await chamar('horas_timer_parar', {}); msg('Sessão registrada.'); desenhar(); };
      } else {
        const bi = el.querySelector('#horas-iniciar');
        if (bi) bi.onclick = async () => { await chamar('horas_timer_iniciar', { cliente_id: el.querySelector('#horas-cliente').value, descricao: el.querySelector('#horas-desc').value }); desenhar(); };
      }
      el.querySelector('#horas-mes').onchange = (e) => { mes = e.target.value || mes; desenhar(); };
      // F07 (10/12/2026): relatório do mês por cliente (copiar / imprimir em PDF) e rascunho de NFS-e com os dados da última nota.
      el.querySelectorAll('[data-relatorio]').forEach((bt) => { bt.onclick = async () => {
        const x = await chamar('horas_relatorio', { mes, cliente_id: bt.dataset.relatorio });
        const n = x.rascunho_nfse; const ns = x.nfse_salva || {};
        const d = document.createElement('dialog'); d.style.maxWidth = '640px';
        d.innerHTML = '<h3 style="margin-top:0">📄 ' + esc(x.cliente) + ' — ' + esc(x.mes.slice(5) + '/' + x.mes.slice(0, 4)) + '</h3>'
          + '<pre id="hr-txt" style="white-space:pre-wrap;font-size:13px;background:#0B1530;padding:10px;border-radius:10px">' + esc(x.texto) + '</pre>'
          + '<div class="linha"><button class="btn sec" type="button" data-x="copiar">Copiar relatório</button><button class="btn sec" type="button" data-x="pdf">Imprimir / salvar PDF</button></div>'
          + '<h4>🧾 Rascunho da NFS-e</h4><div class="fraco">' + esc(n.aviso) + '</div>'
          + '<pre id="hr-nf" style="white-space:pre-wrap;font-size:13px;background:#0B1530;padding:10px;border-radius:10px">' + esc(['Tomador: ' + (n.tomador || ''), 'CNPJ/CPF: ' + (n.documento || '(preencha abaixo)'), 'Município: ' + (n.municipio || '(preencha abaixo)'), 'Código do serviço: ' + (n.codigo_servico || '(preencha abaixo)'), 'Valor: ' + brl(n.valor), 'Descrição: ' + n.descricao].join('\n')) + '</pre>'
          + '<button class="btn sec" type="button" data-x="copiar-nf">Copiar dados da nota</button>'
          + '<details style="margin-top:8px"><summary class="fraco">Dados da nota deste cliente (ficam guardados para o próximo mês)</summary>'
          + [['tomador', 'Tomador (razão social)'], ['documento', 'CNPJ/CPF do tomador'], ['municipio', 'Município'], ['codigo_servico', 'Código do serviço'], ['descricao', 'Descrição padrão do serviço'], ['referencia', 'Referência (ex.: nº do pedido)']].map(([k, r]) => '<label>' + esc(r) + '</label><input data-nf="' + k + '" value="' + esc(ns[k] || '') + '">').join('')
          + '<button class="btn" type="button" data-x="salvar-nf" style="margin-top:8px">Salvar dados da nota</button></details>'
          + '<div class="linha" style="margin-top:12px"><button class="btn sec" type="button" data-x="fechar">Fechar</button></div>';
        document.body.appendChild(d); d.showModal(); d.addEventListener('close', () => d.remove());
        const copiar = async (t) => { try { await navigator.clipboard.writeText(t); msg('Copiado.'); } catch { msg('Não deu para copiar; selecione o texto e copie.', true); } };
        d.querySelector('[data-x=fechar]').onclick = () => d.close();
        d.querySelector('[data-x=copiar]').onclick = () => copiar(x.texto);
        d.querySelector('[data-x=copiar-nf]').onclick = () => copiar(d.querySelector('#hr-nf').textContent);
        d.querySelector('[data-x=pdf]').onclick = () => { const w = window.open('', '_blank'); if (!w) { msg('Libere as janelas do site para imprimir.', true); return; } w.document.write('<title>Relatório de horas</title><pre style="font:14px/1.5 system-ui;white-space:pre-wrap">' + esc(x.texto) + '</pre>'); w.document.close(); w.print(); };
        d.querySelector('[data-x=salvar-nf]').onclick = async () => { const dados = { cliente_id: bt.dataset.relatorio }; d.querySelectorAll('[data-nf]').forEach((i) => { dados[i.dataset.nf] = i.value.trim(); }); await chamar('horas_nfse_salvar', dados); d.close(); msg('Dados da nota salvos. Abra o relatório de novo para ver o rascunho atualizado.'); };
      }; });
      el.querySelector('#horas-csv').onclick = async () => { const x = await chamar('horas_exportar', { mes }); baixar(x.csv, x.nome_arquivo); };
      el.querySelector('#hm-salvar').onclick = async () => {
        await chamar('horas_sessao_salvar', { cliente_id: el.querySelector('#hm-cliente').value, data: el.querySelector('#hm-data').value, inicio: el.querySelector('#hm-ini').value, fim: el.querySelector('#hm-fim').value, descricao: el.querySelector('#hm-desc').value });
        msg('Sessão salva.'); desenhar();
      };
      el.querySelectorAll('[data-fat]').forEach((b) => { b.onclick = async () => { if (!confirm('Faturar esta sessão? Ela vira uma receita PJ no Finance.')) return; await chamar('horas_sessao_faturar', { id: b.dataset.fat }); msg('Faturada: receita PJ criada no Finance.'); desenhar(); }; });
      el.querySelectorAll('[data-pago]').forEach((b) => { b.onclick = async () => { await chamar('horas_sessao_pago', { id: b.dataset.pago }); desenhar(); }; });
      el.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (!confirm('Apagar esta sessão?')) return; await chamar('horas_sessao_apagar', { id: b.dataset.del }); desenhar(); }; });
      el.querySelector('#hc-salvar').onclick = async () => {
        await chamar('horas_cliente_salvar', { nome: el.querySelector('#hc-nome').value, valor_hora: el.querySelector('#hc-valor').value ? numBR(el.querySelector('#hc-valor').value) : null });
        msg('Cliente salvo.'); desenhar();
      };
      el.querySelector('#hg-salvar').onclick = async () => {
        const custos = el.querySelector('#hg-custos').value.split('\n').map((l) => { const [nome, valor] = l.split(';'); return { nome: (nome || '').trim(), valor: valor ? numBR(valor) : NaN }; }).filter((f) => f.nome);
        await chamar('horas_config_salvar', { valor_hora_padrao: numBR(el.querySelector('#hg-valor').value), das_valor: el.querySelector('#hg-das').value ? numBR(el.querySelector('#hg-das').value) : null, custos_fixos: custos });
        msg('Configuração salva.'); desenhar();
      };
    };
    await desenhar();
  };
})();
