'use strict';
// Kernex Finance: tela "Regras de categoria" (Workstream 5, dono 10/12/2026). A pessoa cria uma regra
// "descrição ou estabelecimento → categoria" e os PRÓXIMOS lançamentos que batem com ela já entram com
// essa categoria (no documento, no extrato, na notificação do banco e no "digitar rápido").
// Os lançamentos já gravados nunca mudam por criar, mudar ou apagar uma regra. F04 (10/12/2026): o botão
// "Aplicar regras aos antigos" muda os antigos em "Outros" só quando a pessoa pede (com prévia e desfazer). A categoria que a pessoa escolhe na hora de confirmar também nunca é trocada pela regra.
// As regras ficam em config/categorias (o mesmo lugar das categorias aprendidas ao corrigir um lançamento).
(function () {
  const MB = window.MB;
  const CATS = { moradia: 'Moradia', alimentacao: 'Mercado e comida', transporte: 'Transporte', saude: 'Saúde', educacao: 'Educação', familia: 'Família', lazer: 'Lazer', compras: 'Compras', assinaturas: 'Assinaturas', financeiro: 'Financeiro', impostos: 'Impostos', investimentos: 'Investimentos', renda: 'Renda', outros: 'Outros' };
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });

  MB.telas.regras = async (el) => {
    const { esc, aba } = await carregarUi();
    aba('regras');
    const msg = (t, erro) => { const m = el.querySelector('#regras-msg'); if (m) { m.textContent = t; m.className = erro ? 'fraco verm' : 'fraco'; } };
    const chamar = async (acao, dados) => { try { return await MB.api(acao, dados); } catch (e) { msg(e.message || 'Não deu certo. Tente de novo.', true); throw e; } };

    const desenhar = async () => {
      const r = await chamar('regras_listar', {});
      const regras = r.regras || [];
      el.innerHTML = `
        <div id="regras-msg" class="fraco" role="status" aria-live="polite"></div>
        <div class="card"><h3 style="margin:0 0 6px">🏷️ Regras de categoria</h3>
          <div class="fraco">Quando um lançamento novo tiver essa descrição ou for desse estabelecimento, ele já entra com a categoria da regra. Os lançamentos que já estão gravados não mudam — e se você escolher outra categoria na hora de confirmar, a sua escolha vale.</div>
          <label>Descrição ou estabelecimento</label><input id="rg-texto" placeholder="Ex.: Padaria do Zé, Uber, Netflix" maxlength="120" autocomplete="off">
          <label>Categoria</label><select id="rg-cat">${Object.entries(CATS).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select>
          <button class="btn" id="rg-salvar" type="button" style="margin-top:8px">Salvar regra</button></div>
        ${regras.length ? `<div class="card"><h3 style="margin:0 0 6px">🔁 Lançamentos antigos</h3>
          <div class="fraco">Aplica as regras ao que já está gravado em "Outros". Primeiro mostra quantos mudariam; só grava se você confirmar. A categoria que você escolheu à mão não muda.</div>
          <button class="btn sec" id="rg-antigos" type="button" style="margin-top:8px">Aplicar regras aos antigos</button>
          <button class="btn sec" id="rg-desfazer" type="button" style="margin-top:8px">Desfazer a última aplicação</button></div>` : ''}
        <div class="card"><h3 style="margin:0 0 6px">📋 Suas regras (${regras.length})</h3>
          ${regras.length ? regras.map((x) => `<div class="item" style="display:flex;justify-content:space-between;gap:8px;align-items:center">
            <span><b>${esc(x.texto)}</b><br><span class="fraco">→ ${esc(CATS[x.categoria] || x.categoria)}</span></span>
            <button class="btn sec mini" type="button" data-del="${esc(x.chave)}" aria-label="Apagar regra ${esc(x.texto)}">✕</button></div>`).join('')
          : '<div class="fraco">Nenhuma regra ainda. Ex.: "Padaria do Zé" → Mercado e comida. A correção que você faz ao editar um lançamento também vira regra sozinha.</div>'}</div>`;
      el.querySelector('#rg-salvar').onclick = async () => {
        const texto = el.querySelector('#rg-texto').value.trim();
        if (!texto) { msg('Escreva a descrição ou o estabelecimento da regra.', true); return; }
        await chamar('regras_salvar', { texto, categoria: el.querySelector('#rg-cat').value });
        msg(`Regra salva: "${texto}" → ${CATS[el.querySelector('#rg-cat').value]}. Vale para os próximos lançamentos.`);
        desenhar();
      };
      const ant = el.querySelector('#rg-antigos');
      if (ant) ant.onclick = async () => {
        const p = await chamar('regras_aplicar_antigos', {});
        if (!p.mudariam) { msg('Nenhum lançamento antigo em "Outros" bate com as suas regras.'); return; }
        const resumo = Object.entries(p.por_categoria).map(([k, n]) => n + ' → ' + (CATS[k] || k)).join(', ');
        if (!confirm(p.mudariam + ' lançamento(s) antigo(s) mudariam de categoria (' + resumo + '). Aplicar?')) return;
        const r = await chamar('regras_aplicar_antigos', { aplicar: true });
        msg(r.mudariam + ' lançamento(s) antigo(s) receberam a categoria da regra. Dá para desfazer.');
      };
      const desf = el.querySelector('#rg-desfazer');
      if (desf) desf.onclick = async () => {
        if (!confirm('Voltar para "Outros" os lançamentos que a última aplicação mudou?')) return;
        const r = await chamar('regras_desfazer_aplicacao', {});
        msg(r.voltaram + ' lançamento(s) voltaram para "Outros".');
      };
      el.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Apagar esta regra? Os lançamentos já gravados não mudam.')) return;
          await chamar('regras_apagar', { chave: b.dataset.del });
          msg('Regra apagada. Os lançamentos já gravados não mudam.');
          desenhar();
        };
      });
    };
    await desenhar();
  };
})();
