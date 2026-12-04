'use strict';
// Kernex Finance: aba IA (assistente). Perguntas respondidas só com números reais e a fonte;
// comandos viram proposta e só gravam depois do botão Confirmar. Também: "Posso comprar isso?" e relatório do mês.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const SUG = ['Quanto tenho disponível?', 'Quanto gastei com alimentação?', 'Qual foi minha maior despesa?', 'Quanto devo nos cartões?', 'Registre uma despesa de R$ 50 em alimentação', 'Crie um limite de R$ 300 para lazer'];
  const COR = { sim: 'var(--verde)', 'com cuidado': '#f59e0b', 'melhor esperar': '#f59e0b', 'não': 'var(--perigo)' };
  const ICONE = { sim: '✅', 'com cuidado': '🟠', 'melhor esperar': '🟠', 'não': '🔴' };

  MB.telas.assistente = async (el) => {
    const { brl, esc, aba } = await carregarUi();
    aba('assistente');
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    const temVoz = !!Speech;
    let vozAtiva = true;
    try { vozAtiva = localStorage.getItem('kf_assistente_voz') !== '0'; } catch { /* localStorage indisponível */ }
    const cart = await MB.api('cartao_listar').catch(() => ({ cartoes: [] }));
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">🤖 Pergunte ao Kernex</h3>
        <div class="fraco">Respondo só com os seus números e digo de onde vieram. Se não souber, eu falo. Nunca pago, transfiro nem invisto.</div>
        <div id="chat" aria-live="polite"></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0" id="sug">${SUG.map((s) => `<button class="btn sec mini" type="button">${esc(s)}</button>`).join('')}</div>
        <div style="display:flex;gap:8px"><input id="pergunta" placeholder="Pergunte ou peça algo…" maxlength="300" style="flex:1">${temVoz ? '<button class="btn sec" id="btn-voz" type="button" aria-label="Falar" title="Falar">🎤</button>' : ''}<button class="btn" id="enviar" type="button" aria-label="Enviar">➤</button></div>
        <div style="display:flex;justify-content:flex-end;margin-top:6px"><label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;color:var(--fraco)"><input type="checkbox" id="toggle-voz" ${vozAtiva ? 'checked' : ''}> 🔊 Ouvir respostas</label></div></div>
      <div class="card"><h3 style="margin:0 0 6px">🛒 Posso comprar isso?</h3>
        <label>Valor (R$)</label><input id="pc-valor" type="number" step="0.01" inputmode="decimal">
        <label>Parcelas</label><input id="pc-parc" type="number" value="1" min="1" max="48">
        <label>Cartão (opcional)</label><select id="pc-cartao"><option value="">À vista, no saldo</option>${cart.cartoes.map((k) => `<option value="${esc(k.id)}">${esc(k.nome)}</option>`).join('')}</select>
        <button class="btn" id="pc-ir" type="button" style="margin-top:10px">Ver se posso</button><div id="pc-res"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">📊 Relatório do mês</h3><button class="btn sec" id="rel-ir" type="button">Gerar relatório</button><div id="rel-res"></div></div>`;

    const chat = el.querySelector('#chat');
    const balao = (html, eu) => { const d = document.createElement('div'); d.style.cssText = `margin:8px 0;padding:10px 12px;border-radius:12px;background:${eu ? 'var(--azul)' : 'var(--cartao)'};border:1px solid var(--borda);${eu ? 'margin-left:24px' : 'margin-right:24px'}`; d.innerHTML = html; chat.appendChild(d); d.scrollIntoView({ block: 'nearest' }); return d; };

    const falar = (texto) => {
      if (!vozAtiva || !window.speechSynthesis) return;
      try {
        window.speechSynthesis.cancel();
        const limpo = String(texto || '').replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s.,?!:;-]/gu, ' ').trim();
        const curta = limpo.split(/\n|\.\s/)[0].slice(0, 180);
        if (!curta) return;
        const u = new SpeechSynthesisUtterance(curta);
        u.lang = 'pt-BR';
        window.speechSynthesis.speak(u);
      } catch { /* síntese não permitida ou sem suporte */ }
    };

    const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const valorDe = (t) => {
      const m = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?|\d+\.\d{1,2})/.exec(String(t).toLowerCase());
      if (!m) return NaN;
      let s = m[1];
      if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/\.\d{3}/.test(s)) s = s.replace(/\./g, '');
      return Number(s);
    };
    const extrairItens = (t) => {
      const semLista = t.replace(/\b(?:na|da|de)?\s*lista\b.*$/i, '').trim();
      const partes = semLista.split(/,|\se\s/).map((s) => s.trim()).filter(Boolean);
      const res = [];
      for (const p of partes) {
        const m = /^(\d+)\s+(.+)$/.exec(p);
        let qtd = 1; let nome = p;
        if (m) { qtd = Number(m[1]) || 1; nome = m[2]; }
        nome = nome.replace(/^(o|a|os|as|um|uma|uns|umas)\s+/i, '').trim();
        if (nome) res.push({ nome: nome.charAt(0).toUpperCase() + nome.slice(1), qtd });
      }
      return res.length ? res : [{ nome: semLista.charAt(0).toUpperCase() + semLista.slice(1), qtd: 1 }];
    };
    const nomeDaLista = (t) => {
      const m = /\b(?:na|da|de)\s+lista(?:\s+do|\s+da|\s+de)?\s+([a-z0-9\s]+)/i.exec(t);
      if (m && m[1]) {
        const l = m[1].trim();
        if (l && !['compras'].includes(l.toLowerCase())) return l.charAt(0).toUpperCase() + l.slice(1);
      }
      return 'Mercado';
    };

    const formatarExplicacao = (p) => {
      if (p.tipo === 'lista_adicionar') {
        const nomes = (p.itens || []).map((i) => `${i.nome}${i.qtd > 1 ? ` (${i.qtd})` : ''}`).join(', ');
        const n = (p.itens || []).length;
        return `Vou pôr ${n} ${n === 1 ? 'item' : 'itens'} na lista ${p.nome_lista || 'Mercado'}: ${nomes}. Confirmar?`;
      }
      if (p.tipo === 'lista_remover') return `Vou remover "${p.item}" da lista ${p.nome_lista || 'Mercado'}. Confirmar?`;
      if (p.tipo === 'registrar_despesa') return `Vou registrar uma despesa de ${brl(p.valor)} em ${p.descricao || p.categoria}. Confirmar?`;
      if (p.tipo === 'registrar_receita') return `Vou registrar uma receita de ${brl(p.valor)} (${p.descricao || 'Receita'}). Confirmar?`;
      if (p.tipo === 'conta_prevista') return `Vou agendar a conta "${p.descricao}" de ${brl(p.valor)} para o dia ${p.dia}. Confirmar?`;
      if (p.tipo === 'criar_limite') return `Vou criar um limite de ${brl(p.valor)} para ${p.categoria}. Confirmar?`;
      return 'Confirmar ação?';
    };

    const tentarRegras = (texto, tSem) => {
      if (/\b(coloca|colocar|adiciona|adicionar|põe|poe|bota|botar)\b.*\blista\b/i.test(tSem)) {
        const nomeLista = nomeDaLista(texto);
        const textoItens = texto.replace(/\b(?:na|da|de)\s+lista.*$/i, '').replace(/\b(coloca|colocar|adiciona|adicionar|põe|poe|bota|botar)\b/gi, '').trim();
        return { tipo: 'lista_adicionar', nome_lista: nomeLista, itens: extrairItens(textoItens) };
      }
      if (/\b(tira|tirar|remove|remover|apaga|apagar)\b.*\blista\b/i.test(tSem)) {
        const nomeLista = nomeDaLista(texto);
        let item = texto.replace(/\b(?:na|da|de)\s+lista.*$/i, '').replace(/\b(tira|tirar|remove|remover|apaga|apagar)\b/gi, '').trim();
        return { tipo: 'lista_remover', nome_lista: nomeLista, item: item.replace(/^(o|a|os|as)\s+/i, '') };
      }
      if (/\b(recebi|ganhei|entrou)\b/i.test(tSem)) {
        const val = valorDe(texto);
        if (val > 0) {
          const desc = texto.replace(/r\$\s*[\d.,]+|\d[\d.,]*/g, ' ').replace(/\b(de|em|com|no|na|para|uma|um|reais|real|recebi|ganhei|entrou)\b/gi, ' ').replace(/\s+/g, ' ').trim();
          return { tipo: 'registrar_receita', valor: val, descricao: desc || 'Receita' };
        }
      }
      if ((/\b(conta|boleto)\b/i.test(tSem) && /\bvence\b/i.test(tSem)) || /\bvence\s+dia\b/i.test(tSem)) {
        const val = valorDe(texto);
        const mDia = /\bdia\s*(\d{1,2})\b/i.exec(tSem);
        const dia = mDia ? Number(mDia[1]) : new Date().getDate();
        const desc = texto.replace(/r\$\s*[\d.,]+|\d[\d.,]*/g, ' ').replace(/\b(vence|vencimento|conta|boleto|dia|de|do|da|para)\b/gi, ' ').replace(/\s+/g, ' ').trim();
        return { tipo: 'conta_prevista', valor: val > 0 ? val : 0, dia, descricao: desc || 'Conta' };
      }
      return null;
    };

    const mostrarProposta = (prop, textoExplicativo) => {
      const exp = textoExplicativo || formatarExplicacao(prop);
      falar(exp);
      const b = balao(`<div>${esc(exp)}</div><div class="fraco">Nada foi gravado ainda.</div><div class="linha" style="margin-top:8px"><button class="btn mini" data-ok type="button">Confirmar</button><button class="btn sec mini" data-no type="button">Cancelar</button></div>`);
      b.querySelector('[data-ok]').onclick = async () => {
        b.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        try {
          const o = await MB.api('assistente_confirmar', { proposta: prop });
          const resp = o.resposta || 'Ação confirmada.';
          b.innerHTML = '✅ ' + esc(resp);
          falar(resp);
        } catch {
          b.querySelectorAll('button').forEach((x) => { x.disabled = false; });
        }
      };
      b.querySelector('[data-no]').onclick = () => {
        b.innerHTML = '<span class="fraco">Cancelado. Nada foi gravado.</span>';
      };
    };

    const perguntar = async (texto) => {
      if (!texto.trim()) return;
      balao(esc(texto), true);
      el.querySelector('#pergunta').value = '';
      const tSem = sem(texto);

      if (/\b(o que falta|o que tem|quais itens|itens da|ver a lista|ver lista)\b/i.test(tSem) || (/\blista\b/i.test(tSem) && /\b(falta|tem)\b/i.test(tSem))) {
        const nome = nomeDaLista(texto);
        try {
          const r = await MB.api('lista_listar');
          const listas = (r && r.listas) || [];
          const lista = listas.find((l) => sem(l.nome) === sem(nome)) || listas[0];
          if (!lista) {
            const resp = `Não encontrei a lista ${nome}.`;
            balao(`<div>${esc(resp)}</div>`);
            falar(resp);
            return;
          }
          const itensFaltam = (lista.itens || []).filter((i) => !i.comprado);
          const resp = itensFaltam.length
            ? `Na lista ${lista.nome} faltam ${itensFaltam.length} ${itensFaltam.length === 1 ? 'item' : 'itens'}: ${itensFaltam.map((i) => `${i.nome}${i.qtd > 1 ? ` (${i.qtd})` : ''}`).join(', ')}.`
            : `A lista ${lista.nome} não tem nenhum item pendente.`;
          balao(`<div>${esc(resp)}</div><div class="fraco" style="margin-top:4px">Fonte: lista de compras</div>`);
          falar(resp);
          return;
        } catch { /* segue para assistente_perguntar */ }
      }

      const propLocal = tentarRegras(texto, tSem);
      if (propLocal) {
        mostrarProposta(propLocal);
        return;
      }

      let r;
      try { r = await MB.api('assistente_perguntar', { texto }); } catch { return; }
      if (r.tipo === 'proposta') {
        mostrarProposta(r.proposta, r.resposta);
      } else {
        const resp = r.resposta || '';
        balao(`<div>${esc(resp)}</div>${r.fonte ? `<div class="fraco" style="margin-top:4px">Fonte: ${esc(r.fonte)}${r.falta && r.falta.length ? ' · falta: ' + esc(r.falta.join(', ')) : ''}</div>` : ''}`);
        falar(resp);
      }
    };

    const chkVoz = el.querySelector('#toggle-voz');
    if (chkVoz) {
      chkVoz.onchange = (e) => {
        vozAtiva = !!e.target.checked;
        try { localStorage.setItem('kf_assistente_voz', vozAtiva ? '1' : '0'); } catch { /* sem localStorage */ }
        if (!vozAtiva && window.speechSynthesis) window.speechSynthesis.cancel();
      };
    }

    const btnVoz = el.querySelector('#btn-voz');
    let rec = null;
    let gravando = false;
    if (btnVoz) {
      btnVoz.onclick = () => {
        if (gravando && rec) { rec.stop(); return; }
        try {
          rec = new Speech();
          rec.lang = 'pt-BR';
          rec.continuous = false;
          rec.interimResults = false;
          rec.onstart = () => { gravando = true; btnVoz.textContent = '⏹️'; };
          rec.onresult = (ev) => {
            const t = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
            if (t) {
              el.querySelector('#pergunta').value = t;
              perguntar(t);
            }
          };
          rec.onerror = () => { gravando = false; btnVoz.textContent = '🎤'; };
          rec.onend = () => { gravando = false; btnVoz.textContent = '🎤'; };
          rec.start();
        } catch { gravando = false; btnVoz.textContent = '🎤'; }
      };
    }

    el.querySelector('#enviar').onclick = () => perguntar(el.querySelector('#pergunta').value);
    el.querySelector('#pergunta').onkeydown = (e) => { if (e.key === 'Enter') perguntar(e.target.value); };
    if (MB.perguntaPendente) { const q = MB.perguntaPendente; MB.perguntaPendente = null; perguntar(q); } // veio do "Pergunte" do Início
    el.querySelectorAll('#sug button').forEach((b) => { b.onclick = () => perguntar(b.textContent); });

    el.querySelector('#pc-ir').onclick = async () => {
      const res = el.querySelector('#pc-res'); const valor = Number(el.querySelector('#pc-valor').value);
      if (!(valor > 0)) { res.innerHTML = '<div class="aviso-c" style="margin-top:10px">Digite o valor da compra.</div>'; return; }
      try {
        const r = await MB.api('posso_comprar', { valor, parcelas: Number(el.querySelector('#pc-parc').value) || 1, cartao_id: el.querySelector('#pc-cartao').value || undefined });
        res.innerHTML = `<div class="card" style="margin-top:10px;border-color:${COR[r.veredito]}"><div class="n" style="font-size:20px">${ICONE[r.veredito]} ${esc(r.veredito[0].toUpperCase() + r.veredito.slice(1))}</div>
          ${r.razoes.map((x) => `<div style="margin:6px 0">• ${esc(x)}</div>`).join('')}<div class="fraco">${esc(r.aviso)}</div></div>`;
      } catch { /* erro já mostrado */ }
    };
    el.querySelector('#rel-ir').onclick = async () => {
      const res = el.querySelector('#rel-res');
      try {
        const r = await MB.api('relatorio_mensal');
        const linha = (rot, v) => `<div class="item"><span>${rot}</span><span class="n">${v === null ? '<span class="fraco">sem dados</span>' : brl(v)}</span></div>`;
        res.innerHTML = `<div style="margin-top:10px">${linha('Recebeu', r.recebeu)}${linha('Gastou', r.gastou)}${linha('Economizou', r.economizou)}${linha('Gasto no mês anterior', r.gasto_mes_anterior)}
          <div class="item"><span>Investiu / juros / pontos / rendimentos</span><span class="fraco">sem dados ainda</span></div>
          ${r.onde_gastou_mais.length ? `<div class="fraco" style="margin-top:8px">Onde mais gastou</div>${r.onde_gastou_mais.map((x) => `<div class="item"><span>${esc(x.categoria)}</span><span>${brl(x.valor)}</span></div>`).join('')}` : ''}
          ${r.saude.nota !== null ? `<div class="item"><span>Saúde financeira</span><span class="n">${r.saude.nota}/100</span></div>` : ''}
          ${r.prioridades.length ? `<div class="fraco" style="margin-top:8px">Prioridades para o próximo mês</div>${r.prioridades.map((x, n) => `<div style="margin:4px 0">${n + 1}. ${esc(x)}</div>`).join('')}` : ''}</div>`;
      } catch { /* erro já mostrado */ }
    };
  };
})();
