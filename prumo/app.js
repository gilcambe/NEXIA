// Prumo: casca do app (login Google, abas, chamada à API /api/prumo).
// Cada aba é um arquivo próprio (carteira.js, gastos.js, compras.js, objetivos.js) que registra
// window.MB.telas[nome] = function (elemento) { ... }. Se o arquivo não existir, mostra "Em breve".
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ABAS = ['inicio', 'documentos', 'contas', 'cartoes', 'dividas', 'investimentos', 'economizar', 'metas', 'familia', 'impostos', 'mei', 'horas', 'regras', 'leiloes', 'cambio', 'simuladores', 'analise', 'boleto', 'datas', 'comprar', 'vender', 'desafios', 'voos', 'conversa', 'alertas', 'conexoes', 'assistente', 'carteira', 'gastos', 'compras', 'objetivos', 'orcamento', 'consultor', 'pontos', 'viagens', 'ajuda', 'mercado', 'robos', 'aposentadoria', 'fluxo', 'carreira', 'mes', 'patrimonio', 'beneficios', 'perfil', 'painel', 'automatico', 'saldos'];
  // Redesign fase 2: cada tela antiga "mora" numa das 5 abas de baixo (a aba fica acesa) ou no Perfil.
  const CASA = { inicio: 'inicio', painel: 'inicio', automatico: 'inicio', mes: 'mes', orcamento: 'mes', contas: 'mes', cartoes: 'mes', gastos: 'mes', compras: 'mes', fluxo: 'mes', documentos: 'mes', carreira: 'mes', conexoes: 'mes', horas: 'mes', regras: 'mes', simuladores: 'mes', analise: 'mes', boleto: 'mes', comprar: 'mes', desafios: 'mes',
    patrimonio: 'patrimonio', investimentos: 'patrimonio', carteira: 'patrimonio', saldos: 'patrimonio', mercado: 'patrimonio', robos: 'patrimonio', dividas: 'patrimonio', aposentadoria: 'patrimonio', leiloes: 'patrimonio', cambio: 'patrimonio', datas: 'patrimonio', vender: 'patrimonio', objetivos: 'patrimonio', metas: 'patrimonio',
    beneficios: 'beneficios', pontos: 'beneficios', viagens: 'beneficios', voos: 'beneficios' };
  const TITULO = { inicio: 'Início', mes: 'Mês', patrimonio: 'Patrimônio e futuro', beneficios: 'Benefícios', perfil: 'Perfil', painel: 'Painel' };
  const btnMenu = $('btn-menu');
  const navAbas = $('abas');
  const fundoMenu = $('fundo-menu');
  const tituloAba = $('titulo-aba');
  let usuario = null;

  function toggleGrupo(btn) {
    const id = btn.dataset.grupo;
    if (!id) return;
    const grupo = $(`grupo-${id}`);
    const aberto = !grupo.hidden;
    grupo.hidden = aberto;
    btn.setAttribute('aria-expanded', String(!aberto));
  }

  function mostrarErro(msg) {
    const el = $('erro');
    el.textContent = msg;
    el.hidden = !msg;
    if (msg) setTimeout(() => { if (el.textContent === msg) el.hidden = true; }, 8000);
  }

  // opts.silencioso: chamada opcional (gráfico, cotação, score) não mostra a faixa vermelha de erro.
  const LEITURA_IMG = /^ler_print$|_ler$/;
  async function api(acao, dados, opts) {
    const avisar = (m) => { if (!(opts && opts.silencioso)) mostrarErro(m); };
    if (!usuario) { mostrarErro('Entre com sua conta.'); throw new Error('sem login'); }
    let r;
    // Nada pode ficar esperando para sempre: LER imagem (holerite, print, PDF) tem até 3 min, o resto até 25 s.
    // 17/11: só ler_print tinha 3 min; salario_ler e os *_print_ler desistiam em 25 s e o holerite nunca era lido.
    const limite = LEITURA_IMG.test(String(acao)) ? 180000 : 25000;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const relogio = setTimeout(() => { if (ctrl) ctrl.abort(); }, limite);
    try {
      const token = await Promise.race([usuario.getIdToken(), new Promise((_, n) => setTimeout(() => n(new Error('login demorou')), 15000))]);
      r = await fetch('/api/prumo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(Object.assign({}, dados || {}, { acao })),
        signal: ctrl ? ctrl.signal : undefined,
      });
    } catch (e) {
      const msg = (ctrl && ctrl.signal.aborted) ? 'O servidor demorou para responder. Tente de novo.' : 'Sem internet agora. Tente de novo quando a conexão voltar.';
      avisar(msg);
      const err = new Error(msg); err.status = 0; err.mostrar = true; throw err;
    } finally { clearTimeout(relogio); }
    let j = {};
    try { j = await r.json(); } catch { /* resposta vazia */ }
    if (!r.ok) {
      const msg = j.error || 'Algo deu errado. Tente de novo.';
      avisar(msg);
      const e = new Error(msg); e.status = r.status; e.dados = j; throw e;
    }
    return j;
  }

  let abrindo = 0;
  const carregados = {};
  function carregarScript(nome) {
    if (carregados[nome]) return carregados[nome];
    if (window.MB && window.MB.telas && typeof window.MB.telas[nome] === 'function') {
      return Promise.resolve(true);
    }
    carregados[nome] = new Promise((ok) => {
      const s = document.createElement('script');
      s.src = '/prumo/' + nome + '.js';
      s.onload = () => ok(true);
      s.onerror = () => { delete carregados[nome]; ok(false); };
      document.body.appendChild(s);
    });
    return carregados[nome];
  }

  function criarDadosExemplo() {
    const lista = [];
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth() + 1;
    for (let p = 13; p >= 0; p -= 1) {
      const idx = (mes - 1) - p;
      const a = ano + Math.floor(idx / 12);
      const m = ((idx % 12) + 12) % 12 + 1;
      const mm = String(m).padStart(2, '0');
      lista.push({ data: `${a}-${mm}-05`, valor: 6500, tipo: 'entrada', categoria: 'Salário' });
      lista.push({ data: `${a}-${mm}-10`, valor: 350, tipo: 'entrada', categoria: 'Rendimentos' });
      lista.push({ data: `${a}-${mm}-06`, valor: 1800, tipo: 'saida', categoria: 'Moradia' });
      lista.push({ data: `${a}-${mm}-12`, valor: 1200, tipo: 'saida', categoria: 'Alimentação', cartao: 'Nubank' });
      lista.push({ data: `${a}-${mm}-15`, valor: 450, tipo: 'saida', categoria: 'Transporte', cartao: 'Itaú' });
      lista.push({ data: `${a}-${mm}-18`, valor: 300, tipo: 'saida', categoria: 'Lazer', cartao: 'Nubank' });
      lista.push({ data: `${a}-${mm}-22`, valor: 250, tipo: 'saida', categoria: 'Saúde' });
    }
    return lista;
  }

  function obterPainelExec() {
    return (typeof window !== 'undefined' && window.MB && window.MB.painelExec)
      || (typeof require === 'function' ? (() => { try { return require('./painel-exec.js'); } catch { return null; } })() : null);
  }

  function renderPainel(transacoes, filtros, container) {
    const exec = obterPainelExec();
    const el = container || (typeof document !== 'undefined' ? document.createElement('div') : { innerHTML: '', toString() { return this.innerHTML; } });
    if (!exec) return el;
    const f = Object.assign({}, exec.getFiltrosPadrao(), filtros || {});
    const txs = Array.isArray(transacoes) ? transacoes : [];
    const filtradas = exec.filtrarTransacoes(txs, f);
    const totais = exec.calcularTotais(filtradas);
    const insuficiente = exec.verificarDadosInsuficientes(txs);

    const fmtMoeda = (v) => 'R$ ' + (Number.isFinite(Number(v)) ? Number(v) : 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtPct = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0).toFixed(2).replace('.', ',') + '%';
    const corStatus = (s) => (s === 'vermelho' ? '#ef4444' : s === 'amarelo' ? '#f59e0b' : '#10b981');
    const iconeStatus = (s) => (s === 'vermelho' ? '🔴' : s === 'amarelo' ? '🟡' : '🟢');

    const patrimonio = txs.reduce((acc, t) => acc + (t && t.tipo === 'entrada' ? Number(t.valor) || 0 : -(Number(t && t.valor) || 0)), 0);
    const faturaCartoes = filtradas.filter((t) => t && t.tipo === 'saida' && (t.cartao || t.conta)).reduce((acc, t) => acc + (Number(t.valor) || 0), 0);

    const evolucao = exec.calcularEvolucao12Meses(txs, f.ano, f.mes);
    const ranking = exec.calcularRankingCategorias(filtradas, 10);
    const comp = exec.calcularComparativo(txs, f.ano, f.mes);
    const medias = typeof exec.calcularMedia3Meses === 'function' ? exec.calcularMedia3Meses(txs, f.ano, f.mes) : {};

    const cartoesGasto = {};
    for (const t of filtradas) {
      if (t && t.tipo === 'saida' && (t.cartao || t.conta)) {
        const c = t.cartao || t.conta;
        cartoesGasto[c] = (cartoesGasto[c] || 0) + (Number(t.valor) || 0);
      }
    }
    const listaCartoes = Object.keys(cartoesGasto).map((cartao) => ({ cartao, gasto: cartoesGasto[cartao] }));

    const semafors = exec.calcularSemafors(
      totais,
      ranking.map((r) => ({ categoria: r.categoria, total: r.total, media: medias[r.categoria] != null ? medias[r.categoria] : r.total })),
      listaCartoes
    );
    const insights = exec.gerarInsights(totais, evolucao, ranking, comp, semafors);

    let html = '';
    // 6 cartões no topo (semáforo aplicado em Saldo e % Poupada)
    html += '<div class="painel-cards">'
      + `<div class="painel-card"><div>Entradas</div><strong style="color:#10b981">${fmtMoeda(totais.entradas)}</strong></div>`
      + `<div class="painel-card"><div>Saídas</div><strong style="color:#ef4444">${fmtMoeda(totais.saidas)}</strong></div>`
      + `<div class="painel-card" style="border-left:4px solid ${corStatus(semafors.saldo)}"><div>Saldo ${iconeStatus(semafors.saldo)}</div><strong>${fmtMoeda(totais.saldo)}</strong></div>`
      + `<div class="painel-card" style="border-left:4px solid ${corStatus(semafors.pctPoupada)}"><div>% Poupada ${iconeStatus(semafors.pctPoupada)}</div><strong>${fmtPct(totais.pctPoupada)}</strong></div>`
      + `<div class="painel-card"><div>Fatura Cartões</div><strong>${fmtMoeda(faturaCartoes)}</strong></div>`
      + `<div class="painel-card"><div>Patrimônio</div><strong>${fmtMoeda(patrimonio)}</strong></div>`
      + '</div>';

    if (insuficiente) {
      html += '<div class="faixa aviso" style="margin:16px 0;padding:12px;background:#fef3c7;color:#92400e;border-radius:8px">Dados insuficientes para gerar análises completas</div>';
      el.innerHTML = html;
      return el;
    }

    // Semáforos e Alertas (Categorias e Cartões alertados)
    const catAlertadas = (semafors.categorias || []).filter((c) => c.status === 'amarelo' || c.status === 'vermelho');
    const cartAlertados = (semafors.cartoes || []).filter((c) => c.status === 'amarelo' || c.status === 'vermelho');
    if (catAlertadas.length || cartAlertados.length) {
      html += '<div class="painel-card" style="margin-bottom:16px">'
        + '<h4 style="margin:0 0 8px">Semáforos e Alertas</h4>'
        + '<div style="display:flex;flex-direction:column;gap:6px">';
      for (const c of catAlertadas) {
        const bg = c.status === 'vermelho' ? '#fee2e2' : '#fef3c7';
        const txt = c.status === 'vermelho' ? '#991b1b' : '#92400e';
        html += `<div style="display:flex;align-items:center;gap:8px;font-size:13px;padding:6px 10px;border-radius:6px;background:${bg};color:${txt}"><span>${iconeStatus(c.status)}</span><span><strong>${c.categoria}</strong>: ${c.status === 'vermelho' ? 'Gasto crítico (>30% acima da média)' : 'Atenção (>10% acima da média)'}</span></div>`;
      }
      for (const c of cartAlertados) {
        const bg = c.status === 'vermelho' ? '#fee2e2' : '#fef3c7';
        const txt = c.status === 'vermelho' ? '#991b1b' : '#92400e';
        html += `<div style="display:flex;align-items:center;gap:8px;font-size:13px;padding:6px 10px;border-radius:6px;background:${bg};color:${txt}"><span>${iconeStatus(c.status)}</span><span><strong>Cartão ${c.cartao}</strong>: ${c.status === 'vermelho' ? 'Limite ultrapassado' : 'Atenção (>80% do limite)'}</span></div>`;
      }
      html += '</div></div>';
    }

    // Gráfico e Tabela de evolução (12 meses): colunas Mês, Entradas, Saídas, Saldo
    const nMeses = evolucao.length || 1;
    const maxVal = Math.max(1, ...evolucao.map((e) => Math.max(Number(e.entradas) || 0, Number(e.saidas) || 0)));
    const saldos = evolucao.map((e) => Number(e.saldo) || 0);
    const minS = Math.min(0, ...saldos);
    const maxS = Math.max(0, ...saldos);
    const spanS = (maxS - minS) || 1;
    const ySaldo = (s) => 100 - ((Number(s) - minS) / spanS) * 100;
    const pontosLinha = evolucao.map((e, i) => `${(((i + 0.5) / nMeses) * 100).toFixed(2)},${ySaldo(e.saldo).toFixed(2)}`).join(' ');
    const colunas = evolucao.map((e) => {
      const he = Math.round(((Number(e.entradas) || 0) / maxVal) * 100);
      const hs = Math.round(((Number(e.saidas) || 0) / maxVal) * 100);
      return `<div class="painel-col" title="${e.mesNome}: entradas ${fmtMoeda(e.entradas)}, saídas ${fmtMoeda(e.saidas)}, saldo ${fmtMoeda(e.saldo)}"><div class="painel-par"><div class="painel-barra entrada" style="height:${he}%"></div><div class="painel-barra saida" style="height:${hs}%"></div></div></div>`;
    }).join('');
    const rotulos = evolucao.map((e) => `<div class="painel-mes" title="${e.mesNome}">${String(e.mesNome).slice(0, 3)}</div>`).join('');

    html += '<div class="painel-card" style="margin-bottom:16px">'
      + '<h4 style="margin:0 0 8px">Evolução 12 Meses</h4>'
      + '<div class="painel-legenda"><span class="painel-dot entrada"></span>Entradas<span class="painel-dot saida"></span>Saídas<span class="painel-dot linha"></span>Saldo</div>'
      + '<div class="painel-grafico"><div class="painel-plot">'
      + '<div class="painel-barras">' + colunas + '</div>'
      + `<svg class="painel-linha" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pontosLinha}" fill="none" stroke="#3b82f6" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`
      + '</div><div class="painel-meses">' + rotulos + '</div></div>'
      + '<div class="painel-tabela-wrap" style="margin-top:12px"><table class="painel-tabela"><thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Saldo</th></tr></thead><tbody>'
      + evolucao.map((e) => `<tr><td>${e.mesNome}</td><td style="color:#10b981">${fmtMoeda(e.entradas)}</td><td style="color:#ef4444">${fmtMoeda(e.saidas)}</td><td style="font-weight:600">${fmtMoeda(e.saldo)}</td></tr>`).join('')
      + '</tbody></table></div>'
      + '</div>';

    // Ranking Top 10 Categorias
    html += '<div class="painel-card" style="margin-bottom:16px"><h4 style="margin:0 0 8px">Top 10 Categorias</h4><div style="display:flex;flex-direction:column;gap:8px">'
      + (ranking.length
        ? ranking.map((r) => `<div><div style="display:flex;justify-content:space-between;font-size:13px"><span>${r.categoria}</span><span>${fmtMoeda(r.total)} (${fmtPct(r.pctDoTotal)})</span></div><div style="background:var(--borda);border-radius:4px;height:8px;overflow:hidden"><div style="background:#3b82f6;height:100%;width:${Math.min(100, Number(r.pctDoTotal) || 0)}%"></div></div></div>`).join('')
        : '<div style="font-size:13px;color:var(--fraco)">Sem gastos no período.</div>')
      + '</div></div>';

    // Comparativo
    html += '<div class="painel-card" style="margin-bottom:16px"><h4 style="margin:0 0 8px">Comparativo</h4><div class="painel-tabela-wrap"><table class="painel-tabela"><thead><tr><th>Métrica</th><th>Atual</th><th>Mês Anterior</th><th>Ano Passado</th></tr></thead><tbody>'
      + `<tr><td>Entradas</td><td>${fmtMoeda(comp.atual.entradas)}</td><td>${fmtMoeda(comp.anterior.entradas)}</td><td>${fmtMoeda(comp.mesmoMesAnoPassado.entradas)}</td></tr>`
      + `<tr><td>Saídas</td><td>${fmtMoeda(comp.atual.saidas)}</td><td>${fmtMoeda(comp.anterior.saidas)}</td><td>${fmtMoeda(comp.mesmoMesAnoPassado.saidas)}</td></tr>`
      + `<tr><td>Saldo</td><td>${fmtMoeda(comp.atual.saldo)}</td><td>${fmtMoeda(comp.anterior.saldo)}</td><td>${fmtMoeda(comp.mesmoMesAnoPassado.saldo)}</td></tr>`
      + '</tbody></table></div></div>';

    // Insights em 4 caixas
    html += '<div class="painel-insights-grid">'
      + `<div class="painel-card"><h4 style="margin:0 0 6px">📌 Conclusões</h4><ul style="margin:0;padding-left:16px;font-size:13px">${insights.conclusoes.map((c) => `<li>${c}</li>`).join('')}</ul></div>`
      + `<div class="painel-card"><h4 style="margin:0 0 6px">⚠️ Riscos</h4><ul style="margin:0;padding-left:16px;font-size:13px">${insights.riscos.map((r) => `<li>${r}</li>`).join('')}</ul></div>`
      + `<div class="painel-card"><h4 style="margin:0 0 6px">💡 Oportunidades</h4><ul style="margin:0;padding-left:16px;font-size:13px">${insights.oportunidades.map((o) => `<li>${o}</li>`).join('')}</ul></div>`
      + `<div class="painel-card"><h4 style="margin:0 0 6px">🎯 Recomendações</h4><ul style="margin:0;padding-left:16px;font-size:13px">${insights.recomendacoes.map((rc) => `<li>${rc}</li>`).join('')}</ul></div>`
      + '</div>';

    el.innerHTML = html;
    return el;
  }

  async function telaPainel(alvo) {
    if (!obterPainelExec()) await carregarScript('painel-exec');
    const exec = obterPainelExec();
    let transacoes = [];
    try {
      const res = await MB.api('extrato', {}, { silencioso: true });
      if (res && Array.isArray(res.lancamentos) && res.lancamentos.length) {
        transacoes = res.lancamentos;
      }
    } catch { /* dados de exemplo como fallback */ }
    if (!transacoes.length) transacoes = criarDadosExemplo();

    const filtros = exec ? exec.getFiltrosPadrao() : { ano: new Date().getFullYear(), mes: new Date().getMonth() + 1 };

    const anos = [...new Set(transacoes.map((t) => {
      const d = String(t && t.data ? t.data : '');
      return d.slice(0, 4);
    }).filter((a) => /^\d{4}$/.test(a)))].sort().reverse();
    if (!anos.includes(String(filtros.ano))) anos.unshift(String(filtros.ano));

    const cats = [...new Set(transacoes.map((t) => t && t.categoria).filter(Boolean))].sort();
    const carts = [...new Set(transacoes.map((t) => t && (t.cartao || t.conta)).filter(Boolean))].sort();
    const MESES_LABEL = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    alvo.innerHTML = '<style>'
      + '.painel-wrap{max-width:100%;box-sizing:border-box;overflow-x:hidden}'
      + '.painel-filtros{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}'
      + '.painel-filtros select{flex:1 1 120px;min-width:0;padding:8px;border-radius:6px;border:1px solid var(--borda);background:var(--cartao);color:var(--texto);font-size:14px;box-sizing:border-box}'
      + '.painel-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:16px}'
      + '.painel-card{padding:12px;border-radius:8px;background:var(--cartao);color:var(--texto);border:1px solid var(--borda);box-sizing:border-box}'
      + '.painel-tabela-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}'
      + '.painel-tabela{width:100%;border-collapse:collapse;font-size:13px;min-width:280px}'
      + '.painel-tabela th,.painel-tabela td{padding:6px 8px;text-align:left;border-bottom:1px solid var(--borda)}'
      + '.painel-insights-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:16px}'
      + '.painel-grafico{margin-top:4px}'
      + '.painel-plot{position:relative;height:120px}'
      + '.painel-barras{height:100%;display:flex;align-items:stretch}'
      + '.painel-col{flex:1;display:flex;align-items:flex-end;justify-content:center;min-width:0}'
      + '.painel-par{display:flex;align-items:flex-end;gap:2px;height:100%;width:100%;justify-content:center}'
      + '.painel-barra{width:40%;max-width:10px;border-radius:2px 2px 0 0}'
      + '.painel-barra.entrada{background:#10b981}'
      + '.painel-barra.saida{background:#ef4444}'
      + '.painel-linha{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}'
      + '.painel-meses{display:flex;margin-top:4px}'
      + '.painel-mes{flex:1;text-align:center;font-size:10px;color:var(--fraco);min-width:0;overflow:hidden;white-space:nowrap}'
      + '.painel-legenda{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--fraco);margin-bottom:6px;flex-wrap:wrap}'
      + '.painel-dot{width:10px;height:10px;border-radius:2px;display:inline-block}'
      + '.painel-dot.entrada{background:#10b981}'
      + '.painel-dot.saida{background:#ef4444}'
      + '.painel-dot.linha{background:#3b82f6}'
      + '@media(max-width:600px){.painel-cards{grid-template-columns:1fr}.painel-insights-grid{grid-template-columns:1fr}.painel-tabela{font-size:12px}.painel-filtros select{flex:1 1 100%}}'
      + '</style>'
      + '<div class="painel-wrap">'
      + '<div class="painel-filtros">'
      + `<select id="pn-filtro-ano" aria-label="Ano">${anos.map((a) => `<option value="${a}" ${Number(a) === filtros.ano ? 'selected' : ''}>${a}</option>`).join('')}</select>`
      + `<select id="pn-filtro-mes" aria-label="Mês">${MESES_LABEL.map((m, i) => `<option value="${i + 1}" ${i + 1 === filtros.mes ? 'selected' : ''}>${m}</option>`).join('')}</select>`
      + `<select id="pn-filtro-cat" aria-label="Categoria"><option value="">Todas as categorias</option>${cats.map((c) => `<option value="${c}">${c}</option>`).join('')}</select>`
      + `<select id="pn-filtro-cartao" aria-label="Cartão ou Conta"><option value="">Todos os cartões/contas</option>${carts.map((c) => `<option value="${c}">${c}</option>`).join('')}</select>`
      + '</div>'
      + '<div id="pn-conteudo"></div>'
      + '</div>';

    const conteiner = alvo.querySelector('#pn-conteudo');
    const atualizar = () => {
      const sAno = alvo.querySelector('#pn-filtro-ano');
      const sMes = alvo.querySelector('#pn-filtro-mes');
      const sCat = alvo.querySelector('#pn-filtro-cat');
      const sCart = alvo.querySelector('#pn-filtro-cartao');
      filtros.ano = sAno && sAno.value ? Number(sAno.value) : null;
      filtros.mes = sMes && sMes.value ? Number(sMes.value) : null;
      filtros.categoria = (sCat && sCat.value) || null;
      filtros.cartao = (sCart && sCart.value) || null;
      renderPainel(transacoes, filtros, conteiner);
    };

    alvo.querySelectorAll('.painel-filtros select').forEach((sel) => { sel.onchange = atualizar; });
    renderPainel(transacoes, filtros, conteiner);
  }

  window.MB = window.MB || {};
  window.MB.telas = window.MB.telas || {};
  window.MB.telas.painel = telaPainel;
  window.MB.renderPainel = renderPainel;

  // Dono 19/11 ("simplifique"): o botão único "Mandar documento" do Início deixa o arquivo aqui e abre a aba certa;
  // a aba pega o arquivo uma vez só (pegarPendente) e já começa a ler. Expira em 2 minutos.
  let pendente = null;
  MB.deixarPendente = (aba, modo, arquivos) => { pendente = { aba, modo, arquivos: [...arquivos], em: Date.now() }; };
  MB.pegarPendente = (aba) => { const p = pendente; if (!p || p.aba !== aba || Date.now() - p.em > 120000) return null; pendente = null; return p; };

  // Entrega o documento do botão único ao leitor da aba (o mesmo que a pessoa usaria tocando no botão de lá).
  const LEITOR = { holerite: '#sal-arq', ponto: '#sal-arq', fatura: '#ca-fat-arq', doc: '#kf-arq', fgts: '#apo-fgts-arq', cnis: '#apo-arq', score: '#score-arq', milhas: '#pp-arq', divida: '#dv-ler-arq', conta: '#ct-ler-arq', carteira: '#arq', saldos: '#sl-arq' };
  function entregarPendente(nome, alvo) {
    const p = MB.pegarPendente(nome);
    if (!p) return;
    let n = 0;
    const tentar = () => { // o card do score, por exemplo, aparece um pouco depois da aba
      const inp = alvo.querySelector(LEITOR[p.modo] || '#kf-arq');
      if (inp && typeof inp.onchange === 'function') { inp.onchange({ target: { files: p.arquivos }, modo: p.modo }); return; }
      if (++n < 25) setTimeout(tentar, 300);
    };
    tentar();
  }

  // Dono 19/11: "nenhuma tela tem voltar; o voltar do celular fecha o app". Cada tela entra no histórico do navegador:
  // o voltar do celular (e o botão ← no topo) volta para a tela anterior; janelas abertas fecham primeiro.
  const PRINCIPAIS = ['inicio', 'mes', 'patrimonio', 'beneficios'];
  function marcarHistorico(nome, opts) {
    if (opts && opts.historico) return;
    try { const st = history.state; if (!st || st.aba !== nome) history.pushState({ aba: nome }, '', location.pathname + location.search); } catch { /* sem histórico */ }
  }
  function abertoPorCima() {
    const f = document.querySelector('.kl-fundo'); if (f) { f.remove(); return true; }
    const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; }
    return false;
  }
  if (typeof window.addEventListener === 'function') window.addEventListener('popstate', (e) => {
    if (abertoPorCima()) { try { history.pushState({ aba: atual }, '', location.pathname + location.search); } catch { /* segue */ } return; }
    const nome = (e.state && e.state.aba) || 'inicio';
    abrirAba(nome, { historico: true });
  });
  let atual = 'inicio';
  async function abrirAba(nome, opts) {
    if (nome !== 'documentos' && window.MB) window.MB.mesLancamentos = null; // dono 03/12: volta sempre para o mês atual
    if (!ABAS.includes(nome)) nome = 'carteira';
    marcarHistorico(nome, opts);
    atual = nome;
    const bv = $('voltar'); if (bv) bv.hidden = PRINCIPAIS.includes(nome);
    document.querySelectorAll('#abas button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aba === nome)));
    const btn = document.querySelector(`#abas button[data-aba="${nome}"]`);
    tituloAba.textContent = TITULO[nome] || (btn && btn.textContent ? btn.textContent.trim() : '');
    document.querySelectorAll('#barra button[data-ir]').forEach((b) => { if (b.dataset.ir === (CASA[nome] || '')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    window.scrollTo(0, 0);
    try { localStorage.setItem('prumo-aba', nome); } catch { /* sem armazenamento */ }
    const grupo = btn && btn.closest('.grupo');
    if (grupo) {
      grupo.hidden = false;
      const t = grupo.previousElementSibling;
      if (t && t.hasAttribute('data-mais')) document.body.classList.add('ver-tudo');
      if (t && t.classList.contains('titulo-grupo')) t.setAttribute('aria-expanded', 'true');
    }
    fecharMenu();
    if (MB.prepararAviso && nome !== 'inicio' && nome !== 'mes') MB.prepararAviso(); // guarda o "antes" para o aviso do que mudou
    const el = $('conteudo');
    const vez = ++abrindo;
    el.innerHTML = '<p class="em-breve">Carregando…</p>';
    const ok = await carregarScript(nome);
    if (vez !== abrindo) return; // a pessoa já tocou em outra aba
    const tela = window.MB.telas[nome];
    if (!ok || typeof tela !== 'function') { el.innerHTML = '<p class="em-breve">Não consegui carregar esta aba. Feche e abra o app.</p>'; return; }
    // Cada abertura desenha num quadro próprio: uma aba antiga que termina tarde não apaga a aba nova.
    const alvo = document.createElement('div');
    el.appendChild(alvo);
    try {
      // Mantém o "Carregando…" visível até a aba desenhar; no máximo 30 s.
      await Promise.race([tela(alvo), new Promise((_, n) => setTimeout(() => n(Object.assign(new Error('A aba demorou demais para abrir.'), { mostrar: true })), 30000))]);
      if (vez !== abrindo) return;
      if (!alvo.textContent.trim() && !alvo.querySelector('img,svg,canvas,input,button')) throw Object.assign(new Error('A aba abriu vazia.'), { mostrar: true });
      const aviso = el.querySelector(':scope > .em-breve'); if (aviso) aviso.remove();
      entregarPendente(nome, alvo);
    } catch (e) {
      if (vez !== abrindo) return;
      // Nunca deixa a aba em branco: mostra o motivo e um botão para tentar de novo.
      const msg = (e && e.message && (e.status || e.mostrar)) ? e.message : 'Não consegui abrir esta aba agora.';
      el.innerHTML = '<div class="faixa erro" style="margin:0 0 12px"></div><button class="btn" type="button">Tentar de novo</button>';
      el.querySelector('.faixa').textContent = msg;
      el.querySelector('button').onclick = () => abrirAba(nome);
    }
  }

  async function verAvisos() {
    try {
      const r = await api('avisos');
      const lista = (r && r.avisos) || [];
      const el = $('aviso');
      if (!lista.length) { el.hidden = true; return; }
      el.textContent = lista.map((a) => (a.tipo === 'pontos'
        ? `✈️ ${a.saldo.toLocaleString('pt-BR')} pontos da ${a.programa} vencem em ${a.dias} dia(s).`
        : `🛒 Lembrete: na lista "${a.nome}" ainda faltam ${a.faltam} item(ns).`)).join(' ');
      el.hidden = false;
    } catch { /* aviso é opcional */ }
  }

  function fecharMenu() {
    navAbas.classList.remove('aberto');
    if (btnMenu) btnMenu.setAttribute('aria-expanded', 'false');
    if (fundoMenu) fundoMenu.hidden = true;
  }

  function abrirMenu() {
    navAbas.classList.add('aberto');
    if (btnMenu) btnMenu.setAttribute('aria-expanded', 'true');
    if (fundoMenu) fundoMenu.hidden = false;
  }

  function mostrar(logado) {
    $('tela-entrar').hidden = logado;
    $('tela-app').hidden = !logado;
    $('abas').hidden = !logado;
    $('sair').hidden = true; // "Sair" mora no Perfil (redesign)
    if ($('barra')) $('barra').hidden = !logado;
    if ($('avatar')) $('avatar').hidden = !logado;
    if (!logado) $('aviso').hidden = true;
    if (!logado) fecharMenu();
  }

  // Junta no MB que já existe (cache-api.js e outros scripts carregados antes guardam funções nele).
  window.MB = Object.assign(window.MB || {}, { api, usuario: () => usuario, telas: window.MB && window.MB.telas ? window.MB.telas : {}, abrirAba, mostrarErro });
  MB.abrirLancar = async () => { const ok = MB.lancar || await carregarScript('lancar'); if (ok && MB.lancar) MB.lancar.abrir(); else mostrarErro('Não consegui abrir o Lançar. Feche e abra o app.'); };

  // Mostra o motivo real do erro de login (código do Firebase) para ficar fácil de corrigir.
  function msgLogin(e) {
    const c = (e && e.code) || 'desconhecido';
    if (c === 'auth/unauthorized-domain') return `Este endereço (${location.hostname}) ainda não está liberado no Firebase. (${c})`;
    if (c === 'auth/web-storage-unsupported' || c === 'auth/operation-not-supported-in-this-environment') return `Abra o link direto no Chrome (não dentro de outro app) e tente de novo. (${c})`;
    if (c === 'auth/network-request-failed') return `Sem internet agora. Tente de novo. (${c})`;
    return `Não consegui entrar com o Google. Tente de novo. (${c})`;
  }

  async function iniciar() {
    let cfg;
    try {
      const r = await fetch('/api/firebase-config');
      cfg = await r.json();
      if (!r.ok || !cfg.apiKey) throw new Error('sem config');
    } catch {
      mostrar(false);
      mostrarErro('Não consegui conectar agora. Feche e abra o app de novo.');
      return;
    }
    if (!firebase.apps.length) firebase.initializeApp(cfg);
    const auth = firebase.auth();
    $('entrar').onclick = async () => {
      mostrarErro('');
      try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
      catch (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
          await auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider());
        } else if (!(e && e.code === 'auth/popup-closed-by-user')) {
          mostrarErro(msgLogin(e));
        }
      }
    };
    auth.getRedirectResult().catch((e) => mostrarErro(msgLogin(e)));
    $('sair').onclick = () => auth.signOut();
    MB.sair = () => auth.signOut();
    // Barra de baixo: 4 telas e o "+ Lançar" (folha que sobe com foto, PDF, extrato e digitar).
    document.querySelectorAll('#barra button[data-ir]').forEach((b) => { b.onclick = () => (b.dataset.ir === 'lancar' ? MB.abrirLancar() : abrirAba(b.dataset.ir)); });
    if ($('avatar')) $('avatar').onclick = () => abrirAba('perfil');
    if ($('voltar')) $('voltar').onclick = () => { if (history.state && history.state.aba && history.length > 1) history.back(); else abrirAba('inicio'); };
    document.querySelectorAll('#abas button').forEach((b) => { b.onclick = () => abrirAba(b.dataset.aba); });
    document.querySelectorAll('.titulo-grupo').forEach((b) => { b.onclick = () => toggleGrupo(b); });
    // Menu curto (dono 19/11): "Mais telas" mostra o resto; fica lembrado neste aparelho.
    const vm = document.getElementById('ver-mais');
    const mostrarTudo = (sim) => { document.body.classList.toggle('ver-tudo', sim); if (vm) { vm.setAttribute('aria-expanded', String(sim)); vm.textContent = sim ? '➖ Menos telas' : '➕ Mais telas'; } };
    let tudo = false; try { tudo = localStorage.getItem('kf-ver-tudo') === '1'; } catch { tudo = false; }
    mostrarTudo(tudo);
    if (vm) vm.onclick = () => { tudo = !tudo; mostrarTudo(tudo); try { localStorage.setItem('kf-ver-tudo', tudo ? '1' : '0'); } catch { /* sem guardar */ } };
    if (btnMenu) btnMenu.onclick = () => { if (navAbas.classList.contains('aberto')) fecharMenu(); else abrirMenu(); };
    if (fundoMenu) fundoMenu.onclick = fecharMenu;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharMenu(); });
    document.getElementById('fechar-menu').onclick = fecharMenu;
    auth.onAuthStateChanged((u) => {
      usuario = u;
      const av = $('avatar');
      if (av && u) { const ini = String(u.displayName || u.email || '?').trim().charAt(0).toUpperCase(); av.textContent = ini; if (u.photoURL) { const im = document.createElement('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = u.photoURL; im.onerror = () => { av.textContent = ini; }; av.textContent = ''; av.appendChild(im); } }
      if (window.MB.api && typeof window.MB.api.limpar === 'function') window.MB.api.limpar();
      mostrar(!!u);
      if (u) {
        let ultima = 'inicio';
        try { ultima = localStorage.getItem('prumo-aba') || 'inicio'; } catch { /* sem armazenamento */ }
        // Aberto pelo "Compartilhar" do Android: pega os arquivos guardados pelo service worker e vai ao Salário.
        const qtdComp = new URLSearchParams(location.search).get('compartilhado');
        if (qtdComp !== null) {
          try { history.replaceState(null, '', '/prumo/'); } catch { /* segue */ }
          (async () => {
            const arqs = []; let textoComp = '';
            try {
              const c = await caches.open('kf-compartilhado');
              for (const k of await c.keys()) { const r = await c.match(k); if (r.headers.get('X-Texto')) { textoComp = await r.text(); await c.delete(k); continue; } const b = await r.blob(); if (b.size) arqs.push(new File([b], decodeURIComponent(r.headers.get('X-Nome') || 'arquivo'), { type: b.type || r.headers.get('Content-Type') || '' })); await c.delete(k); }
            } catch { /* sem arquivos */ }
            // Dono 04/12/2026: texto compartilhado (notificação do banco, mensagem) e XML de nota vão para a Conversa (o agente identifica).
            const xmls = arqs.filter((f) => /.xml$/i.test(f.name) || /xml/.test(f.type));
            if (textoComp || (xmls.length && xmls.length === arqs.length)) { window.MB.conversaPendente = { texto: textoComp, arquivos: xmls }; return abrirAba('conversa'); }
            if (!arqs.length) { mostrarErro('O arquivo compartilhado chegou vazio. Tente de novo ou mande um print.'); return abrirAba(ultima); }
            // Pergunta o que é e leva o arquivo à tela certa (a tela lê com o mesmo caminho do botão dela).
            const DEST = [
              ['auto', '🔎 Descobrir sozinho (recomendado)', null],
              ['investimentos', 'Investimentos (corretora, banco, cripto)', 'carteira', '#arq'],
              ['saldos', 'Previdência, FGTS ou saldo sem cotação (Brasilprev, MetLife, Caixa...)', 'saldos', '#sl-arq'],
              ['holerite', 'Holerite / contracheque', 'orcamento'], ['ponto', 'Folha de ponto', 'orcamento'],
              ['documento', 'Extrato, fatura, comprovante, nota, boleto', 'documentos', '#kf-arq', '#kf-ler'],
              ['conta', 'Conta (luz, água, internet, aluguel...)', 'contas', '#ct-ler-arq'], ['cartao', 'Cartão de crédito', 'cartoes', '#ca-ler-arq'],
              ['divida', 'Dívida / contrato / boleto de acordo', 'dividas', '#dv-ler-arq'], ['score', 'Score (Serasa, SPC, Boa Vista)', 'inicio', '#score-arq'],
              ['milhas', 'Milhas / pontos', 'pontos', '#pp-arq'], ['cnis', 'CNIS (extrato do INSS)', 'aposentadoria', '#apo-arq'],
            ];
            const dlg = document.createElement('dialog');
            dlg.innerHTML = '<h3 style="margin-top:0">' + (arqs.length === 1 ? 'Arquivo recebido' : arqs.length + ' arquivos recebidos') + '</h3><label>O que é?</label><select id="kf-dest">'
              + DEST.map((d) => '<option value="' + d[0] + '">' + d[1] + '</option>').join('') + '</select><div class="linha" style="margin-top:16px"><button type="button" class="btn sec" id="kf-dest-nao">Cancelar</button><button type="button" class="btn" id="kf-dest-ok">Ler</button></div>';
            document.body.appendChild(dlg); dlg.showModal();
            dlg.querySelector('#kf-dest-nao').onclick = () => { dlg.close(); dlg.remove(); abrirAba(ultima); };
            dlg.querySelector('#kf-dest-ok').onclick = async () => {
              const d = DEST.find((x) => x[0] === dlg.querySelector('#kf-dest').value) || DEST[0];
              dlg.close(); dlg.remove();
              if (d[0] === 'auto') { // dono 03/12: cada arquivo vai sozinho para o lugar certo
                const ok = MB.lancar || await carregarScript('lancar');
                if (!ok || !MB.separarEntregar) return mostrarErro('Não consegui abrir o leitor. Use o + Lançar.');
                const m = document.createElement('div'); m.style.cssText = 'position:fixed;left:12px;right:12px;top:80px;z-index:50;background:#121b33;border:1px solid #3b5bdb;border-radius:14px;padding:12px'; document.body.appendChild(m);
                try { await MB.separarEntregar(arqs, m, () => m.remove()); } catch (e) { m.remove(); mostrarErro((e && e.message) || 'Não consegui ler agora.'); }
                return;
              }
              if (d[2] === 'orcamento') { MB.compartilhados = arqs; MB.compartilhadoTipo = d[0]; return abrirAba('orcamento'); }
              await abrirAba(d[2]);
              // Espera a tela desenhar o campo de arquivo (até 8 s) e entrega os arquivos a ele.
              let inp = null;
              for (let i = 0; i < 40 && !inp; i++) { inp = document.querySelector(d[3]); if (!inp) await new Promise((r) => setTimeout(r, 200)); }
              if (!inp) return mostrarErro('Não achei onde ler este arquivo. Abra a tela e use o botão de print.');
              try { const dt = new DataTransfer(); arqs.forEach((f) => dt.items.add(f)); inp.files = dt.files; } catch { return mostrarErro('Este celular não deixou passar o arquivo. Use o botão de print na tela.'); }
              if (d[4]) { const bt = document.querySelector(d[4]); if (bt) bt.click(); } else inp.dispatchEvent(new Event('change'));
            };
          })();
        } else {
          // O app sempre tem o Início embaixo no histórico: voltar de qualquer tela chega nele; do Início, sai.
          try { history.replaceState({ aba: 'inicio' }, '', location.pathname + location.search); } catch { /* segue */ }
          abrirAba(ultima, ultima === 'inicio' ? { historico: true } : undefined);
        }
        // Redesign fase 7: os avisos (pontos vencendo etc.) agora ficam no "Atenção" do Início, no máximo 3; a faixa de cima saiu.
        void verAvisos;
      }
    });
  }

  // Redesign fase 3: depois de gravar qualquer coisa que mexe nos números, um aviso mostra o que mudou
  // ("Pode gastar hoje: R$ X → R$ Y"). O "antes" é o último painel lido; as telas pegam um logo ao abrir.
  const apiCache = MB.criarCacheApi(api);
  const MUDA = new Set(['lanc_dividir', 'voo_rota_salvar', 'voo_rota_apagar', 'voo_preco_anotar', 'voo_preco_apagar', 'desafio_salvar', 'desafio_apagar', 'vender_salvar', 'vender_apagar', 'cashback_salvar', 'cashback_apagar', 'cupom_salvar', 'cupom_apagar', 'promo_cartao_salvar', 'promo_cartao_apagar', 'cashback_marcar_usado', 'boleto_lancar', 'doc_confirmar', 'pagamento_salvar', 'cartao_salvar', 'conta_salvar', 'divida_salvar', 'gasto_salvar', 'orcamento_salvar', 'carteira_salvar', 'fgts_salvar', 'previsto_confirmar', 'previsto_adiar', 'lanc_editar', 'lanc_apagar', 'cadastro_apagar', 'desfazer', 'salario_config', 'ponto_salvar', 'invest_dividendo_salvar', 'pontos_salvar', 'score_salvar', 'conta_apagar', 'cartao_apagar', 'divida_apagar', 'pagamento_apagar', 'lote_apagar', 'vale_gasto', 'vale_salvar', 'fatura_gravar', 'fatura_pagar', 'fatura_despagar', 'fatura_pagamento_vincular', 'regras_aplicar_antigos', 'regras_desfazer_aplicacao']);
  let ultimoPainel = null; let avisoMudou = null;
  const apiAviso = async (acao, dados, opts) => {
    const r = await apiCache(acao, dados, opts);
    if (acao === 'painel_resumo') ultimoPainel = r;
    else if (MUDA.has(acao) && ultimoPainel && !(opts && opts.semAviso)) {
      const antes = ultimoPainel; clearTimeout(avisoMudou);
      avisoMudou = setTimeout(async () => { if (MB.lancar || await carregarScript('lancar')) MB.lancar.oQueMudou(antes); }, 400);
    }
    return r;
  };
  apiAviso.limpar = apiCache.limpar;
  MB.painelAgora = () => ultimoPainel;
  MB.prepararAviso = () => { if (!ultimoPainel) apiAviso('painel_resumo', {}, { silencioso: true }).catch(() => {}); };
  window.MB.api = apiAviso;

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/prumo/sw.js', { scope: '/prumo/' }).catch(() => {});
  iniciar();
})();
