'use strict';
// Kernex Finance: dinheiro PREVISTO (data futura). Só conta como recebido/pago depois que cair.
// Botões "✅ Caiu" / "✅ Paguei" confirmam antes; "Ainda não caiu" adia a data. O servidor decide; aqui só desenha.
(function () {
  const MB = window.MB = window.MB || {};
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const brl = (v) => {
    const n = Number(v) || 0;
    const [i, d] = Math.abs(n).toFixed(2).split('.');
    return `${n < 0 ? '-' : ''}R$ ${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`;
  };
  const dm = (d) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? `${m[2]}/${m[1]}` : ''; };

  /** Uma linha de item previsto. item = { tipo:'receber'|'pagar', nome, data, valor, colecao, id }. */
  function linha(x) {
    const receber = x.tipo !== 'pagar';
    const botoes = x.colecao && x.id
      ? `<div class="linha" style="margin:4px 0 8px"><button type="button" class="btn mini" data-prv="confirmar" data-colecao="${esc(x.colecao)}" data-id="${esc(x.id)}">${receber ? '✅ Caiu' : '✅ Paguei'}</button>`
        + `<button type="button" class="btn sec mini" data-prv="adiar" data-colecao="${esc(x.colecao)}" data-id="${esc(x.id)}">${receber ? 'Ainda não caiu' : 'Ainda não paguei'}</button>`
        + `<button type="button" class="btn sec mini" data-prv="editar" data-colecao="${esc(x.colecao)}" data-id="${esc(x.id)}" aria-label="Editar">✏️</button>`
        + `<button type="button" class="btn sec mini" data-prv="apagar" data-colecao="${esc(x.colecao)}" data-id="${esc(x.id)}" aria-label="Apagar">🗑️</button></div>`
      : '<div class="fraco" style="margin-bottom:6px">Estimativa pela parcela cadastrada.</div>';
    return `<div class="item"><span>${esc(x.nome)} <span class="fraco">${esc(dm(x.data))}</span></span><span class="v">${brl(x.valor)}</span></div>${botoes}`;
  }

  /** Cartão "Previsto" com a receber e a pagar (itens vêm do servidor). Vazio se não há nada previsto. */
  function cartao(itens, titulo) {
    const lista = Array.isArray(itens) ? itens : [];
    if (!lista.length) return '';
    return `<div class="card" id="prv-cartao"><b>${esc(titulo || 'Previsto')}</b><div class="fraco">Ainda não aconteceu: só conta quando cair.</div>${lista.map(linha).join('')}</div>`;
  }

  /** Liga os botões [data-prv] dentro de el. Confere se o botão existe antes de ligar. */
  function ligar(el) {
    if (!el || typeof el.querySelectorAll !== 'function') return;
    const ui = MB.ui || {};
    el.querySelectorAll('[data-prv]').forEach((b) => {
      if (!b) return;
      const corpo = () => ({ colecao: b.dataset.colecao, id: b.dataset.id });
      if (b.dataset.prv === 'confirmar') {
        b.onclick = () => MB.api('previsto_confirmar', corpo()).then(() => { if (ui.ok) ui.ok('✅ Confirmado.'); if (ui.recarregar) ui.recarregar(); });
      } else if (b.dataset.prv === 'apagar') {
        const acao = { lancamentos: 'lanc_apagar', pagamentos: 'pagamento_apagar' }[b.dataset.colecao];
        b.onclick = () => { if (!acao || !confirm('Tem certeza que quer apagar este item?')) return; MB.api(acao, { id: b.dataset.id }).then(() => { if (ui.ok) ui.ok('🗑️ Apagado.'); if (ui.recarregar) ui.recarregar(); }); };
      } else if (b.dataset.prv === 'editar') {
        b.onclick = () => {
          const dialog = document.createElement('dialog');
          dialog.innerHTML = '<h3 style="margin-top:0">Editar item</h3><label>Novo nome</label><input type="text" id="prv-edit-nome" value="" required><label style="margin-top:12px;display:block">Novo valor</label><input type="number" id="prv-edit-valor" value="" required><label style="margin-top:12px;display:block">Nova data</label><input type="date" id="prv-edit-data" required><div class="linha" style="margin-top:16px"><button type="button" class="btn sec" id="prv-edit-cancel">Cancelar</button><button type="button" class="btn" id="prv-edit-ok">Confirmar</button></div>';
          document.body.appendChild(dialog);
          dialog.showModal();
          dialog.querySelector('#prv-edit-cancel').onclick = () => { dialog.close(); dialog.remove(); };
          dialog.querySelector('#prv-edit-ok').onclick = async () => {
            const nome = dialog.querySelector('#prv-edit-nome').value;
            const valor = dialog.querySelector('#prv-edit-valor').value;
            const data = dialog.querySelector('#prv-edit-data').value;
            if (!nome || !valor || !data) { alert('Preencha todos os campos.'); return; }
            dialog.close(); dialog.remove();
            MB.api('previsto_editar', { ...corpo(), nome, valor, data }).then(() => {
              if (ui.ok) ui.ok('✏️ Editado.');
              if (ui.recarregar) ui.recarregar();
            }).catch((e) => { if (ui.ok) ui.ok('Erro: ' + e.message); });
          };
        };
      } else if (b.dataset.prv === 'adiar') {
        b.onclick = () => {
          const dialog = document.createElement('dialog');
          dialog.innerHTML = '<h3 style="margin-top:0">Adiar data</h3><label>Nova data</label><input type="date" id="prv-nova-data" required><div class="linha" style="margin-top:16px"><button type="button" class="btn sec" id="prv-adiar-cancel">Cancelar</button><button type="button" class="btn" id="prv-adiar-ok">Confirmar</button></div>';
          document.body.appendChild(dialog);
          dialog.showModal();
          dialog.querySelector('#prv-adiar-cancel').onclick = () => { dialog.close(); dialog.remove(); };
          dialog.querySelector('#prv-adiar-ok').onclick = async () => {
            const data = dialog.querySelector('#prv-nova-data').value;
            if (!data) { alert('Escolha uma data.'); return; }
            dialog.close(); dialog.remove();
            MB.api('previsto_adiar', { ...corpo(), data }).then(() => {
              if (ui.ok) ui.ok('📅 Adiado.');
              if (ui.recarregar) ui.recarregar();
            }).catch((e) => { if (ui.ok) ui.ok('Erro: ' + e.message); });
          };
        };
      }
    });
  }

  MB.previsto = { cartao, linha, ligar };
})();
