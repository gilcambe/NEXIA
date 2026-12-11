'use strict';
// Kernex Finance — Dólar e euro (dono 11/12/2026): cotação do dia, quanto do patrimônio já acompanha moeda
// estrangeira, cofres em moeda para viagem (compras aos poucos, preço médio, quanto guardar por mês) e dicas
// educativas de proteção no exterior. Não é recomendação de investimento.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const SIMB = { USD: 'US$', EUR: '€' };
  const NOME = { USD: 'Dólar', EUR: 'Euro' };

  MB.telas.cambio = async (el) => {
    const { esc, brl, formulario, aba } = await carregarUi();
    aba('cambio');
    const msg = (t, erro) => { const m = el.querySelector('#cb-msg'); if (m) { m.textContent = t; m.className = erro ? 'fraco verm' : 'fraco'; } };
    const chamar = async (acao, dados) => { try { return await MB.api(acao, dados); } catch (e) { msg(e.message || 'Não deu certo. Tente de novo.', true); throw e; } };
    const mo = (m, v) => `${SIMB[m] || m} ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const hora = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

    const desenhar = async () => {
      const r = await chamar('cambio_resumo', {});
      const e = r.exposicao; const d = r.dicas;
      el.innerHTML = `
        <div id="cb-msg" class="fraco" role="status" aria-live="polite"></div>
        <div class="card"><h3 style="margin:0 0 6px">💱 Cotação agora</h3>
          ${r.sem_cotacao ? '<div class="fraco">Não consegui a cotação agora. Tente de novo em instantes.</div>' : Object.values(r.cotacoes).map((c) => `<div class="item"><span>${esc(NOME[c.moeda])} <span class="fraco">${esc(c.fonte)} · ${esc(hora(c.data_hora))}</span></span><span class="v">R$ ${c.venda.toFixed(4).replace('.', ',')}${c.variacao_pct ? ` <span class="fraco" style="color:${c.variacao_pct >= 0 ? '#58d68d' : '#ec7063'}">${c.variacao_pct >= 0 ? '+' : ''}${String(c.variacao_pct).replace('.', ',')}%</span>` : ''}</span></div>`).join('')}
          <div class="fraco">Cotação comercial. Na compra, banco e casa de câmbio cobram mais (spread, tarifa e IOF): compare pelo VET.</div></div>
        <div class="card"><h3 style="margin:0 0 6px">🌎 Seu patrimônio fora do real</h3>
          <div class="grande">${String(e.exterior_pct).replace('.', ',')}%</div>
          <div class="fraco">${brl(e.exterior)} de ${brl(e.total)} cadastrados acompanham moeda estrangeira.</div>
          <div class="barra" style="height:8px;margin-top:6px"><i style="width:${Math.min(100, e.exterior_pct)}%;background:#2F6BFF"></i></div>
          <div class="fraco" style="margin-top:6px">ETFs internacionais ${brl(e.partes.etf_exterior)} · BDRs ${brl(e.partes.bdr)} · contas em moeda ${brl(e.partes.contas_moeda)}${e.cripto ? ` · cripto (à parte) ${brl(e.cripto)}` : ''}</div>
          <div class="fraco">${esc(e.observacao)}</div></div>
        <div class="card"><div class="item" style="padding-top:0"><b>✈️ Cofres em moeda (viagens)</b><button class="btn sec mini" id="cb-novo" type="button">+ Cofre</button></div>
          ${r.cofres.length ? r.cofres.map((c, i) => `<div class="item" style="display:block">
            <div style="display:flex;justify-content:space-between"><b>${esc(c.nome)}</b><span>${mo(c.moeda, c.guardado)} de ${mo(c.moeda, c.meta)}</span></div>
            <div class="barra" style="height:8px;margin-top:4px"><i style="width:${c.pct}%;background:#2ecc71"></i></div>
            <div class="fraco">${c.preco_medio ? `Preço médio R$ ${String(c.preco_medio.toFixed(4)).replace('.', ',')}` : 'Nenhuma compra ainda'}${c.vale_hoje_reais != null && c.guardado ? ` · vale hoje ${brl(c.vale_hoje_reais)} (pagou ${brl(c.pago_reais)})` : ''}</div>
            <div class="fraco">Falta ${mo(c.moeda, c.falta)}${c.falta_reais_hoje != null ? ` (≈ ${brl(c.falta_reais_hoje)} hoje)` : ''}${c.por_mes_moeda ? ` · guarde ≈ ${mo(c.moeda, c.por_mes_moeda)}/mês${c.por_mes_reais_hoje ? ` (≈ ${brl(c.por_mes_reais_hoje)})` : ''} até ${esc(c.data_alvo.slice(8, 10) + '/' + c.data_alvo.slice(5, 7) + '/' + c.data_alvo.slice(0, 4))}` : c.data_alvo ? '' : ' · ponha a data da viagem para eu dizer quanto guardar por mês'}</div>
            <details><summary class="fraco">Compras (${c.compras.length})</summary>${c.compras.map((x) => `<div style="display:flex;justify-content:space-between;font-size:13px"><span>${esc(x.data.slice(8, 10) + '/' + x.data.slice(5, 7))} · ${mo(c.moeda, x.valor_moeda)} a R$ ${String(x.cotacao).replace('.', ',')}${x.onde ? ' · ' + esc(x.onde) : ''}</span><button type="button" class="chip" data-del-compra="${i}:${x.i}" aria-label="Apagar compra">🗑</button></div>`).join('') || '<div class="fraco">Nenhuma.</div>'}</details>
            <div class="linha" style="margin-top:4px"><button class="btn sec mini" type="button" data-compra="${i}">Registrar compra</button><button class="btn sec mini" type="button" data-ed="${i}">Editar</button><button class="btn sec mini" type="button" data-del="${i}">Apagar</button></div></div>`).join('')
          : '<div class="fraco">Crie um cofre para a próxima viagem (ex.: Europa, € 3.000 até julho) e registre cada compra de moeda. O app calcula o preço médio e quanto guardar por mês.</div>'}</div>
        ${d.fatos.length ? `<div class="card"><h3 style="margin:0 0 6px">📌 Com os seus números</h3>${d.fatos.map((t) => `<p style="margin:4px 0">${esc(t)}</p>`).join('')}</div>` : ''}
        <div class="card"><h3 style="margin:0 0 6px">🛡️ Formas de proteger o patrimônio no exterior</h3>${d.protecao.map((x) => `<details style="margin:6px 0"><summary><b>${esc(x.titulo)}</b></summary><p class="fraco" style="margin:4px 0">${esc(x.texto)}</p></details>`).join('')}</div>
        <div class="card"><h3 style="margin:0 0 6px">🧳 Juntar moeda para viajar</h3>${d.viagem.map((x) => `<details style="margin:6px 0"><summary><b>${esc(x.titulo)}</b></summary><p class="fraco" style="margin:4px 0">${esc(x.texto)}</p></details>`).join('')}</div>
        <div class="aviso-c">ℹ️ ${esc(r.aviso)}</div>`;

      const editar = (c) => formulario(c ? 'Editar cofre' : 'Novo cofre em moeda', [
        { nome: 'nome', rotulo: 'Nome (ex.: Viagem Europa)', valor: c && c.nome },
        { nome: 'moeda', rotulo: 'Moeda', opcoes: ['USD', 'EUR'].map((m) => `<option value="${m}"${c && c.moeda === m ? ' selected' : ''}>${NOME[m]} (${m})</option>`).join('') },
        { nome: 'meta', rotulo: 'Meta na moeda (ex.: 3000)', tipo: 'number', valor: c && c.meta },
        { nome: 'data_alvo', rotulo: 'Data da viagem', tipo: 'date', valor: c && c.data_alvo },
      ], (x) => chamar('cambio_cofre_salvar', { ...x, id: c && c.id }));
      el.querySelector('#cb-novo').onclick = () => editar(null);
      el.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => editar(r.cofres[Number(b.dataset.ed)]); });
      el.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { const c = r.cofres[Number(b.dataset.del)]; if (!confirm('Apagar o cofre "' + c.nome + '" e as compras registradas?')) return; await chamar('cambio_cofre_apagar', { id: c.id }); desenhar(); }; });
      el.querySelectorAll('[data-compra]').forEach((b) => { b.onclick = () => { const c = r.cofres[Number(b.dataset.compra)]; const ct = r.cotacoes[c.moeda];
        formulario('Compra de ' + NOME[c.moeda].toLowerCase(), [
          { nome: 'valor_moeda', rotulo: `Quanto comprou (${c.moeda})`, tipo: 'number' },
          { nome: 'cotacao', rotulo: 'Cotação que pagou (R$ por 1, com o VET)', tipo: 'number', valor: ct ? ct.compra : '' },
          { nome: 'data', rotulo: 'Data', tipo: 'date', valor: new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10) },
          { nome: 'onde', rotulo: 'Onde (ex.: conta global, casa de câmbio)' },
        ], (x) => chamar('cambio_compra_registrar', { ...x, id: c.id })); }; });
      el.querySelectorAll('[data-del-compra]').forEach((b) => { b.onclick = async () => { const [ci, i] = b.dataset.delCompra.split(':').map(Number); if (!confirm('Apagar esta compra?')) return; await chamar('cambio_compra_apagar', { id: r.cofres[ci].id, i }); desenhar(); }; });
    };
    await desenhar();
  };
})();
