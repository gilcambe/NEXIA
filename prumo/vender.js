'use strict';
// Kernex Finance — Vender o que não usa (3ª leva do compilado): itens parados das compras antigas (F50), foto vira
// anúncio com a IA grátis (F78) e negociador que sugere resposta dentro do seu mínimo (F79). O app nunca vende sozinho.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const ESTADO = { novo: 'Novo', otimo: 'Ótimo', bom: 'Bom', usado: 'Usado', defeito: 'Com defeito' };
  const STATUS = { rascunho: '📝 Rascunho', anunciado: '📣 Anunciado', vendido: '✅ Vendido' };

  MB.telas.vender = async (el) => {
    const { esc, brl, aba, formulario, reduzir } = await carregarUi();
    aba('vender');
    const abrir = () => MB.abrirAba ? MB.abrirAba('vender') : MB.telas.vender(el);
    let d;
    try { d = await MB.api('vender_listar'); } catch (e) { el.innerHTML = `<div class="card verm">${esc(e.message)}</div>`; return; }
    const op = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');
    const campos = (x = {}) => [
      { nome: 'nome', rotulo: 'Item', valor: x.nome }, { nome: 'titulo', rotulo: 'Título do anúncio (até 60 letras)', valor: x.titulo },
      { nome: 'descricao', rotulo: 'Descrição', valor: x.descricao }, { nome: 'estado', rotulo: 'Estado', opcoes: op(ESTADO, x.estado || 'bom') },
      { nome: 'valor_pago', rotulo: 'Quanto pagou (R$)', tipo: 'number', valor: x.valor_pago }, { nome: 'comprado_em', rotulo: 'Comprado em', tipo: 'date', valor: x.comprado_em },
      { nome: 'preco_anuncio', rotulo: 'Preço do anúncio (R$)', tipo: 'number', valor: x.preco_anuncio || (x.preco && x.preco.sugerido) },
      { nome: 'preco_minimo', rotulo: 'Mínimo que aceita (R$)', tipo: 'number', valor: x.preco_minimo || (x.preco && x.preco.minimo) },
      { nome: 'faq_entrega', rotulo: 'Entrega/retirada (resposta pronta)', valor: x.faq && x.faq.entrega }, { nome: 'faq_troca', rotulo: 'Aceita troca? (resposta pronta)', valor: x.faq && x.faq.troca },
      { nome: 'status', rotulo: 'Situação', opcoes: op({ rascunho: 'Rascunho', anunciado: 'Anunciado', vendido: 'Vendido' }, x.status || 'rascunho') },
      { nome: 'vendido_por', rotulo: 'Vendido por (R$, se vendeu)', tipo: 'number', valor: x.vendido_por },
    ];
    const salvar = (dados, extra = {}) => MB.api('vender_salvar', { ...dados, ...extra }).then(abrir).catch((e) => alert(e.message));
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">📦 Vender o que não usa</h3>
        ${d.ja_vendido ? `<div class="fraco">Já vendido: <b>${brl(d.ja_vendido)}</b></div>` : ''}
        <div class="linha" style="margin-top:6px"><button class="btn" id="vd-foto" type="button">📷 Foto vira anúncio</button><button class="btn sec" id="vd-novo" type="button">✍️ Preencher</button></div>
        <input type="file" id="vd-arq" accept="image/*" capture="environment" hidden><div id="vd-msg" class="fraco" style="margin-top:6px"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">Seus itens</h3>
        ${d.itens.map((x) => `<div class="item" data-item="${esc(x.id)}"><span><b>${esc(x.titulo || x.nome)}</b><br><span class="fraco">${STATUS[x.status] || ''} · ${esc(ESTADO[x.estado] || '')}${x.preco_minimo ? ' · mínimo ' + brl(x.preco_minimo) : ''}</span></span><span class="v">${x.status === 'vendido' ? brl(x.vendido_por) : brl(x.preco_anuncio || (x.preco && x.preco.sugerido))}</span></div>
          <div class="linha" style="margin:4px 0 10px"><button class="btn sec mini" data-copiar="${esc(x.id)}" type="button">📋 Copiar anúncio</button><button class="btn sec mini" data-negociar="${esc(x.id)}" type="button">💬 Responder comprador</button>${x.links.map((l) => `<a class="btn sec mini" href="${esc(l.url)}" target="_blank" rel="noopener">Ver no ${esc(l.nome)}</a>`).join('')}</div>`).join('') || '<p class="fraco">Nenhum item ainda. Use a foto ou as sugestões abaixo.</p>'}
        <div id="vd-neg"></div></div>
      <div class="card"><h3 style="margin:0 0 6px">💡 Pode virar dinheiro (das suas compras)</h3>
        ${d.sugestoes.map((s, i) => `<div class="item"><span>${esc(s.nome)}<br><span class="fraco">pago ${brl(s.valor_pago)} há ${s.idade_meses} meses</span></span><span class="v">${s.preco ? '≈ ' + brl(s.preco.sugerido) : ''}<br><button class="btn sec mini" data-sug="${i}" type="button">Vender</button></span></div>`).join('') || '<p class="fraco">Não achei compras antigas de objetos de valor.</p>'}
        <div class="fraco">${esc(d.aviso)}</div></div>
      <div class="aviso-c">ℹ️ O app prepara o anúncio e sugere respostas. Quem anuncia, responde e fecha a venda é você. Combine a entrega em lugar público.</div>`;
    el.querySelector('#vd-novo').onclick = () => formulario('Novo item para vender', campos(), (x) => salvar(x));
    el.querySelectorAll('[data-sug]').forEach((b) => { b.onclick = () => { const s = d.sugestoes[Number(b.dataset.sug)]; formulario('Vender ' + s.nome, campos({ nome: s.nome, valor_pago: s.valor_pago, comprado_em: s.comprado_em, preco: s.preco }), (x) => salvar(x, { origem_id: s.origem_id })); }; });
    el.querySelectorAll('[data-item]').forEach((n) => { n.style.cursor = 'pointer'; n.onclick = () => { const x = d.itens.find((i) => i.id === n.dataset.item); formulario('Editar item', campos(x), (v) => salvar(v, { id: x.id, origem_id: x.origem_id }), () => MB.api('vender_apagar', { id: x.id }).then(abrir)); }; });
    el.querySelectorAll('[data-copiar]').forEach((b) => { b.onclick = async () => { const x = d.itens.find((i) => i.id === b.dataset.copiar); try { await navigator.clipboard.writeText(x.anuncio.texto); b.textContent = '✅ Copiado'; } catch { prompt('Copie o anúncio:', x.anuncio.texto); } }; });
    el.querySelectorAll('[data-negociar]').forEach((b) => { b.onclick = () => {
      const x = d.itens.find((i) => i.id === b.dataset.negociar); const box = el.querySelector('#vd-neg');
      box.innerHTML = `<div class="card" style="margin:8px 0 0"><b>💬 ${esc(x.titulo || x.nome)}</b><label>Mensagem do comprador</label><textarea id="vd-txt" rows="3" style="width:100%" placeholder="ex.: faz por 200?"></textarea><button class="btn" id="vd-sug" type="button" style="margin-top:6px">Sugerir resposta</button><div id="vd-resp" style="margin-top:6px"></div></div>`;
      box.querySelector('#vd-sug').onclick = async () => {
        try { const r = await MB.api('vender_negociar', { id: x.id, mensagem: box.querySelector('#vd-txt').value });
          box.querySelector('#vd-resp').innerHTML = `${r.nota ? `<div class="fraco">${esc(r.nota)}</div>` : ''}<div class="card" style="margin:6px 0;white-space:pre-wrap">${esc(r.sugestao)}</div><button class="btn sec mini" id="vd-cp" type="button">📋 Copiar resposta</button><div class="fraco">${esc(r.aviso)}</div>`;
          box.querySelector('#vd-cp').onclick = () => navigator.clipboard.writeText(r.sugestao).catch(() => prompt('Copie:', r.sugestao));
        } catch (e) { box.querySelector('#vd-resp').innerHTML = `<div class="verm">${esc(e.message)}</div>`; }
      };
    }; });
    const arq = el.querySelector('#vd-arq'); const msg = el.querySelector('#vd-msg');
    el.querySelector('#vd-foto').onclick = () => arq.click();
    arq.onchange = async () => {
      if (!arq.files[0]) return; msg.textContent = 'Olhando a foto…';
      try { const img = await reduzir(arq.files[0]); const r = await MB.api('vender_foto', { imagens: [img] }); msg.textContent = r.aviso;
        formulario('Anúncio a partir da foto', campos(r.rascunho), (x) => salvar(x));
      } catch (e) { msg.textContent = e.message; }
      arq.value = '';
    };
  };
})();
