'use strict';
// Dono 03/12: "como se tivesse uma Alexa dentro". Botão 🎤 em todas as telas: a pessoa fala (ou digita)
// "gastei 30 no uber e 50 no mercado", "coloca arroz e leite na lista do mercado", "conta de luz de 180 vence dia 10"
// ou "quanto gastei este mês?". O servidor entende (falar_entender, só regras, nada grava) e cada pedido vai para o
// lugar certo DEPOIS que a pessoa toca Confirmar. Voz grátis do próprio navegador (SpeechRecognition / speechSynthesis).
(function () {
  const MB = window.MB = window.MB || {};
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const CATS = { alimentacao: 'Mercado e comida', moradia: 'Casa e contas', transporte: 'Transporte', saude: 'Saúde', educacao: 'Educação', lazer: 'Lazer', compras: 'Compras', assinaturas: 'Assinaturas', familia: 'Família', impostos: 'Impostos', investimentos: 'Investimentos', financeiro: 'Financeiro', renda: 'Salário e renda', outros: 'Outros' };
  const EXEMPLOS = ['Gastei 30 no Uber e 50 no mercado', 'Recebi 3.500 de salário', 'Coloca arroz, feijão e 2 leites na lista do mercado', 'Conta de luz de 180 vence dia 10', 'O que falta na lista do mercado?', 'Quanto gastei este mês?'];
  const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const guardado = (k, padrao) => { try { const v = localStorage.getItem(k); return v === null ? padrao : v; } catch { return padrao; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

  const st = document.createElement('style');
  st.textContent = `.kf-falar{position:fixed;right:16px;bottom:calc(86px + env(safe-area-inset-bottom));width:56px;height:56px;border-radius:50%;border:0;background:var(--verde);color:#fff;font-size:26px;box-shadow:0 6px 18px #2f6bff66;z-index:25;cursor:pointer;display:grid;place-items:center}
#barra[hidden] + .kf-falar{display:none}
#conteudo{padding-bottom:72px}
.kf-fundo{position:fixed;inset:0;background:#000a;z-index:40;display:flex;align-items:flex-end;justify-content:center}
.kf-folha{background:var(--cartao);width:100%;max-width:560px;max-height:88vh;overflow:auto;border-radius:20px 20px 0 0;padding:10px 16px calc(16px + env(safe-area-inset-bottom));border:1px solid var(--borda);color:var(--texto)}
.kf-folha h3{margin:4px 0;font-size:18px}.kf-folha .kf-sub{color:var(--fraco);font-size:13px;margin:0 0 10px}
.kf-pega{width:40px;height:4px;border-radius:4px;background:var(--borda);margin:0 auto 8px}
.kf-ouvir{display:flex;gap:6px;align-items:center}.kf-ouvir input{flex:1;min-width:0;width:100%;min-height:48px;padding:8px 12px;border-radius:12px;border:1px solid var(--borda);background:#0B1530;color:var(--texto);font-size:16px}
.kf-mic{flex:0 0 auto;min-width:46px;padding:0 10px;min-height:48px;border-radius:12px;border:1px solid var(--borda);background:#162140;color:var(--texto);font-size:22px;cursor:pointer}.kf-mic.ouvindo{border-color:var(--perda);color:var(--perda);animation:kf-pulsa 1s infinite}
@keyframes kf-pulsa{50%{box-shadow:0 0 0 6px #ff5a5f33}}
.kf-ex{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.kf-ex button{background:none;border:1px solid var(--borda);color:var(--fraco);border-radius:999px;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer}
.kf-ped{border:1px solid var(--borda);border-radius:14px;padding:10px 12px;margin:10px 0;background:#0f1830}
.kf-ped h4{margin:0 0 6px;font-size:14px;display:flex;justify-content:space-between;gap:8px}
.kf-lin{display:grid;grid-template-columns:1fr 96px 34px;gap:6px;align-items:center;margin:6px 0}.kf-lin input,.kf-lin select,.kf-ped input,.kf-ped select{min-height:40px;padding:6px 8px;border-radius:10px;border:1px solid var(--borda);background:#0B1530;color:var(--texto);font-size:15px;width:100%;box-sizing:border-box}
.kf-lin .kf-meta{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
.kf-x{min-height:34px;border-radius:10px;border:1px solid var(--borda);background:none;color:var(--fraco);cursor:pointer}
.kf-chips{display:flex;flex-wrap:wrap;gap:6px}.kf-chips span{border:1px solid var(--borda);border-radius:999px;padding:4px 6px 4px 10px;font-size:14px}.kf-chips button{background:none;border:0;color:var(--fraco);cursor:pointer;font-size:14px}
.kf-resp{white-space:pre-line}.kf-ok{color:var(--ganho)}.kf-erro{color:var(--perda)}
.kf-acoes{display:flex;gap:8px;margin-top:12px}.kf-acoes .btn{flex:1;margin-top:0}
.kf-fala{display:flex;align-items:center;gap:6px;color:var(--fraco);font-size:13px;margin-top:10px}.kf-fala input{width:auto;min-height:0}`;
  if (document.head) document.head.appendChild(st);

  // ---------- voz ----------
  let vozLigada = guardado('kf-voz-falar', '1') === '1';
  function dizer(texto) {
    if (!vozLigada || !texto || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(texto).replace(/R\$\s?/g, '').slice(0, 400));
      u.lang = 'pt-BR';
      const v = (window.speechSynthesis.getVoices() || []).find((x) => /pt(-|_)BR/i.test(x.lang));
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch { /* sem fala */ }
  }

  // ---------- botão flutuante ----------
  function montarBotao() {
    if (document.getElementById('kf-falar')) return;
    const b = document.createElement('button');
    b.id = 'kf-falar'; b.type = 'button'; b.className = 'kf-falar';
    b.setAttribute('aria-label', 'Falar com o Kernex'); b.title = 'Falar (gasto, entrada, lista, conta ou pergunta)';
    b.textContent = '🎤';
    b.onclick = () => abrir({ ouvir: true });
    const barra = document.getElementById('barra');
    if (barra && barra.parentNode) barra.parentNode.insertBefore(b, barra.nextSibling); else document.body.appendChild(b);
  }

  let folhaAtual = null;
  function fechar() { if (folhaAtual) { folhaAtual.remove(); folhaAtual = null; } try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* nada */ } }

  function abrir(opts) {
    fechar();
    const f = document.createElement('div'); f.className = 'kf-fundo';
    f.innerHTML = `<div class="kf-folha" role="dialog" aria-modal="true" aria-label="Falar com o Kernex"><div class="kf-pega"></div>
      <h3>🎤 Fale com o Kernex</h3><p class="kf-sub">Gasto, entrada, lista de compras, conta a pagar, saldo do banco ou da previdência, dívida ou pergunta. Eu mostro o que entendi e só gravo quando você confirmar.</p>
      <div class="kf-ouvir"><input id="kf-texto" placeholder="${SR ? 'Toque no microfone ou digite…' : 'Digite o que você quer…'}" autocomplete="off" maxlength="600">${SR ? '<button type="button" class="kf-mic" id="kf-mic" aria-label="Falar">🎤</button>' : ''}<button type="button" class="kf-mic" id="kf-ir" aria-label="Enviar">➤</button></div>
      <div class="kf-ex" id="kf-ex">${EXEMPLOS.map((e) => `<button type="button">${esc(e)}</button>`).join('')}</div>
      <div id="kf-res" aria-live="polite"></div>
      <div class="kf-acoes"><button type="button" class="btn sec" id="kf-listas">🛒 Minhas listas de compras</button></div>
      <label class="kf-fala"><input type="checkbox" id="kf-fala" ${vozLigada ? 'checked' : ''}> Responder falando</label></div>`;
    document.body.appendChild(f); folhaAtual = f;
    f.onclick = (e) => { if (e.target === f) fechar(); };
    const campo = f.querySelector('#kf-texto');
    const ir = () => processar(campo.value);
    f.querySelector('#kf-ir').onclick = ir;
    campo.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ir(); } };
    f.querySelectorAll('#kf-ex button').forEach((b) => { b.onclick = () => { campo.value = b.textContent; ir(); }; });
    f.querySelector('#kf-fala').onchange = (e) => { vozLigada = e.target.checked; guardar('kf-voz-falar', vozLigada ? '1' : '0'); if (!vozLigada) try { window.speechSynthesis.cancel(); } catch { /* nada */ } };
    f.querySelector('#kf-listas').onclick = () => { fechar(); if (MB.abrirAba) MB.abrirAba('compras'); };
    const mic = f.querySelector('#kf-mic');
    if (mic) mic.onclick = () => ouvir(campo, mic);
    if (opts && opts.ouvir && mic) ouvir(campo, mic); else setTimeout(() => campo.focus(), 50);
  }

  let rec = null;
  function ouvir(campo, mic) {
    if (rec) { try { rec.stop(); } catch { /* nada */ } return; }
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* nada */ }
    rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
    let final = '';
    mic.classList.add('ouvindo'); campo.placeholder = 'Estou ouvindo…';
    rec.onresult = (ev) => {
      let parcial = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) final += r[0].transcript; else parcial += r[0].transcript; }
      campo.value = (final + ' ' + parcial).trim();
    };
    rec.onerror = (e) => { const res = folhaAtual && folhaAtual.querySelector('#kf-res'); if (res && e && e.error !== 'no-speech' && e.error !== 'aborted') res.innerHTML = `<p class="kf-erro">${e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'O microfone está bloqueado. Abra o Finance no Chrome, toque no cadeado ao lado do endereço, libere o Microfone e toque no 🎤 de novo. Enquanto isso, você pode digitar.' : e.error === 'network' ? 'O reconhecimento de voz precisa de internet. Tente de novo ou digite.' : 'Não consegui ouvir. Tente de novo ou digite.'}</p>`; };
    rec.onend = () => { mic.classList.remove('ouvindo'); campo.placeholder = 'Toque no microfone ou digite…'; rec = null; if (final.trim()) processar(final.trim()); };
    try { rec.start(); } catch { mic.classList.remove('ouvindo'); rec = null; }
  }

  // ---------- entender e mostrar ----------
  let pedidos = [];
  async function processar(texto) {
    const t = String(texto || '').trim();
    const res = folhaAtual && folhaAtual.querySelector('#kf-res');
    if (!t || !res) return;
    const ex = folhaAtual.querySelector('#kf-ex'); if (ex) ex.hidden = true;
    res.innerHTML = '<p class="kf-sub">⏳ Entendendo…</p>';
    let r;
    try { r = await MB.api('falar_entender', { texto: t, ultima_lista: guardado('kf-ultima-lista', '') || undefined }, { silencioso: true }); }
    catch (e) { res.innerHTML = `<p class="kf-erro">${esc((e && e.message) || 'Não consegui agora. Tente de novo.')}</p>`; return; }
    pedidos = (r && r.pedidos) || [];
    if (!pedidos.length) { res.innerHTML = `<p>${esc(r.resposta || 'Não entendi.')}</p>`; dizer(r.resposta); return; }
    res.innerHTML = '';
    const falas = [];
    let precisaConfirmar = false;
    for (let i = 0; i < pedidos.length; i++) {
      const p = pedidos[i];
      const box = document.createElement('div'); box.className = 'kf-ped'; box.dataset.i = i;
      res.appendChild(box);
      if (p.tipo === 'lancamentos') { precisaConfirmar = true; desenharLanc(box, p); falas.push(p.resumo); }
      else if (p.tipo === 'lista' && p.acao !== 'ler') { precisaConfirmar = true; desenharLista(box, p); falas.push(p.resumo); }
      else if (p.tipo === 'conta') { precisaConfirmar = true; desenharConta(box, p); falas.push(p.resumo); }
      else if ((p.tipo === 'saldo' || p.tipo === 'divida') && p.alvo) { precisaConfirmar = true; desenharSaldo(box, p); falas.push(p.resumo); }
      else if (p.tipo === 'lista') { box.innerHTML = '<h4>🛒 Lista</h4><p class="kf-sub">⏳ Lendo…</p>'; falas.push(await lerLista(box, p)); }
      else if (p.tipo === 'pergunta') { box.innerHTML = `<h4>🤖 ${esc(p.texto)}</h4><p class="kf-sub">⏳ Vendo seus números…</p>`; falas.push(await perguntar(box, p.texto)); }
      else { box.innerHTML = `<p>${esc(p.resumo)}</p>`; falas.push(p.resumo); }
    }
    if (precisaConfirmar) {
      const ac = document.createElement('div'); ac.className = 'kf-acoes';
      ac.innerHTML = '<button type="button" class="btn sec" id="kf-cancelar">Cancelar</button><button type="button" class="btn" id="kf-confirmar">✅ Confirmar</button>';
      res.appendChild(ac);
      ac.querySelector('#kf-cancelar').onclick = () => { res.innerHTML = '<p class="kf-sub">Cancelado. Nada foi gravado.</p>'; };
      ac.querySelector('#kf-confirmar').onclick = () => confirmar(res);
      falas.push('Toque em Confirmar para gravar.');
    }
    dizer(falas.filter(Boolean).join(' '));
  }

  const opcoesCat = (sel) => Object.entries(CATS).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v}</option>`).join('');
  function desenharLanc(box, p) {
    const desenha = () => {
      box.innerHTML = `<h4>${p.lancamentos.length > 1 ? `💸 ${p.lancamentos.length} lançamentos` : (p.lancamentos[0] && p.lancamentos[0].tipo === 'receita' ? '💰 Entrada' : '💸 Gasto')}</h4>` + p.lancamentos.map((l, j) => `<div class="kf-lin" data-j="${j}">
        <input data-c="descricao" value="${esc(l.descricao)}" aria-label="Descrição" maxlength="80"><input data-c="valor" inputmode="decimal" value="${Number(l.valor).toFixed(2).replace('.', ',')}" aria-label="Valor"><button type="button" class="kf-x" data-x aria-label="Tirar">✕</button>
        <div class="kf-meta"><select data-c="tipo" aria-label="Tipo"><option value="despesa"${l.tipo === 'despesa' ? ' selected' : ''}>− Saiu</option><option value="receita"${l.tipo === 'receita' ? ' selected' : ''}>+ Entrou</option></select><select data-c="categoria" aria-label="Categoria">${opcoesCat(l.categoria)}</select><input data-c="data" type="date" value="${esc(l.data)}" aria-label="Data"></div></div>`).join('');
      box.querySelectorAll('.kf-lin').forEach((lin) => {
        const l = p.lancamentos[Number(lin.dataset.j)];
        lin.querySelectorAll('[data-c]').forEach((inp) => { inp.onchange = () => { const c = inp.dataset.c; l[c] = c === 'valor' ? Number(String(inp.value).replace(/\./g, '').replace(',', '.')) : inp.value; }; });
        lin.querySelector('[data-x]').onclick = () => { p.lancamentos.splice(Number(lin.dataset.j), 1); if (!p.lancamentos.length) box.remove(); else desenha(); };
      });
    };
    desenha();
  }
  function desenharLista(box, p) {
    const desenha = () => {
      box.innerHTML = `<h4>🛒 ${p.acao === 'remover' ? 'Tirar da lista' : 'Pôr na lista'}</h4><input data-lista value="${esc(p.lista)}" aria-label="Nome da lista" maxlength="80" style="margin-bottom:8px">
        <div class="kf-chips">${p.itens.map((it, j) => `<span>${it.qtd && it.qtd !== 1 ? esc(String(it.qtd).replace('.', ',')) + (it.unidade ? ' ' + esc(it.unidade) : '') + ' ' : (it.unidade ? '1 ' + esc(it.unidade) + ' ' : '')}${esc(it.nome)} <button type="button" data-x="${j}" aria-label="Tirar ${esc(it.nome)}">✕</button></span>`).join('')}</div>`;
      box.querySelector('[data-lista]').onchange = (e) => { p.lista = e.target.value.trim() || 'Mercado'; };
      box.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { p.itens.splice(Number(b.dataset.x), 1); if (!p.itens.length) box.remove(); else desenha(); }; });
    };
    desenha();
  }
  function desenharConta(box, p) {
    const c = p.conta;
    box.innerHTML = `<h4>📅 Conta a pagar</h4><div class="kf-lin"><input data-c="descricao" value="${esc(c.descricao)}" aria-label="Conta" maxlength="80"><input data-c="valor" inputmode="decimal" value="${Number(c.valor).toFixed(2).replace('.', ',')}" aria-label="Valor"><button type="button" class="kf-x" data-x aria-label="Tirar">✕</button>
      <div class="kf-meta" style="grid-template-columns:1fr 1fr"><select data-c="categoria" aria-label="Categoria">${opcoesCat(c.categoria)}</select><input data-c="vencimento" type="date" value="${esc(c.vencimento)}" aria-label="Vencimento"></div></div>`;
    box.querySelectorAll('[data-c]').forEach((inp) => { inp.onchange = () => { const k = inp.dataset.c; c[k] = k === 'valor' ? Number(String(inp.value).replace(/\./g, '').replace(',', '.')) : inp.value; }; });
    box.querySelector('[data-x]').onclick = () => { p.cancelado = true; box.remove(); };
  }

  // Dono 03/12: saldo de conta, de investimento (previdência, FGTS…) e dívida falados vão para o lugar certo.
  const numBr = (v) => (Number(v) || 0).toFixed(2).replace('.', ',');
  const lerNum = (v) => Number(String(v).replace(/\./g, '').replace(',', '.'));
  function desenharSaldo(box, p) {
    const a = p.alvo; const v = p.tipo === 'divida' ? p.divida.saldo : p.saldo.valor;
    const titulo = { conta: `🏦 Saldo de ${a.nome}`, conta_nova: `🏦 Conta nova: ${a.nome}`, investimento: '📈 Saldo de investimento', investimento_novo: `📈 Investimento novo: ${a.nome}`, divida: `📉 Dívida com ${a.nome}`, divida_nova: `📉 Dívida nova: ${a.nome}` }[a.destino] || 'Saldo';
    if (a.destino === 'investimento') {
      box.innerHTML = `<h4>${esc(titulo)}</h4>${a.itens.map((it, k) => `<div class="kf-lin"><span style="flex:1;min-width:0">${esc(it.nome)}<br><span class="kf-sub">antes ${brl(it.antes)}</span></span><input data-k="${k}" inputmode="decimal" value="${it.novo != null ? numBr(it.novo) : ''}" aria-label="Saldo novo" style="max-width:130px"></div>`).join('')}${a.dividido ? `<p class="kf-sub">Você falou o total (${brl(v)}): dividi na proporção de antes. Confira.</p>` : ''}<button type="button" class="kf-x" data-x aria-label="Tirar">✕ tirar</button>`;
      box.querySelectorAll('[data-k]').forEach((inp) => { inp.onchange = () => { a.itens[Number(inp.dataset.k)].novo = lerNum(inp.value); }; });
    } else {
      const antes = a.antes != null ? `antes ${brl(a.antes)}` : (/nova|novo/.test(a.destino) ? 'ainda não existe: vou criar' : '');
      box.innerHTML = `<h4>${esc(titulo)}</h4><div class="kf-lin"><span class="kf-sub" style="flex:1">${esc(antes)}</span><input data-v inputmode="decimal" value="${numBr(v)}" aria-label="Valor" style="max-width:150px"></div><button type="button" class="kf-x" data-x aria-label="Tirar">✕ tirar</button>`;
      box.querySelector('[data-v]').onchange = (e) => { p.valorNovo = lerNum(e.target.value); };
    }
    const x = box.querySelector('[data-x]'); if (x) x.onclick = () => { p.cancelado = true; box.remove(); };
  }

  async function lerLista(box, p) {
    try {
      const { listas } = await MB.api('lista_listar', {}, { silencioso: true });
      const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const l = p.lista ? listas.find((x) => norm(x.nome) === norm(p.lista)) || listas.find((x) => norm(x.nome).includes(norm(p.lista))) : (listas.length === 1 ? listas[0] : null);
      if (!l) {
        const txt = listas.length ? `Suas listas: ${listas.map((x) => `${x.nome} (faltam ${x.faltam})`).join(', ')}.` : 'Você ainda não tem lista. Diga, por exemplo: "coloca arroz na lista do mercado".';
        box.innerHTML = `<h4>🛒 Listas</h4><p class="kf-resp">${esc(txt)}</p>`; return txt;
      }
      guardar('kf-ultima-lista', l.nome);
      const falta = (l.itens || []).filter((i) => !i.comprado);
      const txt = falta.length ? `Na lista ${l.nome} faltam ${falta.length}: ${falta.map((i) => (i.qtd > 1 ? i.qtd + ' ' : '') + i.nome).join(', ')}.` : `A lista ${l.nome} está completa.`;
      box.innerHTML = `<h4>🛒 ${esc(l.nome)}</h4><p class="kf-resp">${esc(txt)}</p><button type="button" class="btn sec mini" data-abrir>Abrir lista</button>`;
      box.querySelector('[data-abrir]').onclick = () => { fechar(); MB.abrirAba && MB.abrirAba('compras'); };
      return txt;
    } catch (e) { box.innerHTML = `<p class="kf-erro">${esc((e && e.message) || 'Não consegui ler a lista.')}</p>`; return ''; }
  }

  async function perguntar(box, texto) {
    try {
      const r = await MB.api('assistente_perguntar', { texto }, { silencioso: true });
      if (r.tipo === 'proposta') {
        box.innerHTML = `<h4>🤖 ${esc(texto)}</h4><p>${esc(r.resposta)}</p><div class="kf-acoes"><button type="button" class="btn" data-ok>Confirmar</button></div>`;
        box.querySelector('[data-ok]').onclick = async (e) => {
          e.target.disabled = true;
          try { const o = await MB.api('assistente_confirmar', { proposta: r.proposta }, { silencioso: true }); box.innerHTML = `<p class="kf-ok">✅ ${esc(o.resposta)}</p>`; dizer(o.resposta); atualizarTela(); }
          catch (err) { e.target.disabled = false; box.insertAdjacentHTML('beforeend', `<p class="kf-erro">${esc((err && err.message) || 'Não consegui.')}</p>`); }
        };
        return r.resposta + ' Toque em Confirmar.';
      }
      box.innerHTML = `<h4>🤖 ${esc(texto)}</h4><p class="kf-resp">${esc(r.resposta)}</p>${r.fonte ? `<p class="kf-sub">Fonte: ${esc(r.fonte)}</p>` : ''}`;
      return r.resposta;
    } catch (e) { box.innerHTML = `<p class="kf-erro">${esc((e && e.message) || 'Não consegui responder agora.')}</p>`; return ''; }
  }

  function atualizarTela() {
    try { if (MB.api && MB.api.limpar) MB.api.limpar(); } catch { /* nada */ }
    let atual = 'inicio'; try { atual = localStorage.getItem('prumo-aba') || 'inicio'; } catch { /* nada */ }
    if (MB.abrirAba) MB.abrirAba(atual);
  }

  // ---------- gravar o que a pessoa confirmou ----------
  async function confirmar(res) {
    const bt = res.querySelector('#kf-confirmar'); if (bt) { bt.disabled = true; bt.textContent = 'Gravando…'; }
    const linhas = [];
    const lancs = [];
    for (const p of pedidos) {
      if (p.tipo === 'lancamentos') for (const l of p.lancamentos) if (Number(l.valor) > 0) lancs.push({ data: l.data, descricao: l.descricao, valor: Number(l.valor), tipo: l.tipo, categoria: l.categoria, documento: 'voz', forcar: true });
      if (p.tipo === 'conta' && !p.cancelado && Number(p.conta.valor) > 0) lancs.push({ data: p.conta.vencimento, vencimento: p.conta.vencimento, descricao: p.conta.descricao, valor: Number(p.conta.valor), tipo: 'despesa', categoria: p.conta.categoria || 'outros', documento: 'voz', forcar: true });
    }
    let erro = false;
    if (lancs.length) {
      try {
        const r = await MB.api('doc_confirmar', { lancamentos: lancs, nome: 'Falado' }, { silencioso: true });
        linhas.push(`✅ ${r.gravados} ${r.gravados === 1 ? 'lançamento gravado' : 'lançamentos gravados'}.`);
        if (r.rejeitados && r.rejeitados.length) linhas.push(`Não gravei: ${r.rejeitados.map((x) => `${x.descricao} (${x.motivo})`).join(', ')}.`);
      } catch (e) { erro = true; linhas.push(`❌ ${(e && e.message) || 'Não consegui gravar os lançamentos.'}`); }
    }
    for (const p of pedidos) {
      if ((p.tipo !== 'saldo' && p.tipo !== 'divida') || !p.alvo || p.cancelado) continue;
      const v = p.valorNovo != null ? p.valorNovo : (p.tipo === 'divida' ? p.divida.saldo : p.saldo.valor);
      const corpo = { alvo: p.alvo, valor: v, nome: p.alvo.nome, tipo_divida: p.divida && p.divida.tipo_divida };
      if (p.alvo.destino === 'investimento') corpo.itens = p.alvo.itens.filter((it) => it.novo != null && it.novo >= 0).map((it) => ({ id: it.id, valor: String(it.novo).replace('.', ',') }));
      try { const r = await MB.api('saldo_falado_gravar', corpo, { silencioso: true }); linhas.push('✅ ' + (r.texto || (r.atualizados ? `${r.atualizados.length} saldo(s) atualizado(s).` : 'Atualizado.'))); }
      catch (e) { erro = true; linhas.push(`❌ ${(e && e.message) || 'Não consegui gravar o saldo.'}`); }
    }
    for (const p of pedidos) {
      if (p.tipo !== 'lista' || p.acao === 'ler' || !p.itens.length || !document.body.contains(res)) continue;
      try {
        const r = await MB.api('lista_itens', { lista: p.lista, acao_lista: p.acao, itens: p.itens }, { silencioso: true });
        guardar('kf-ultima-lista', r.lista.nome);
        linhas.push('✅ ' + r.resposta);
      } catch (e) { erro = true; linhas.push(`❌ ${(e && e.message) || 'Não consegui mexer na lista.'}`); }
    }
    if (!linhas.length) linhas.push('Nada para gravar.');
    res.innerHTML = `<p class="${erro ? 'kf-erro' : 'kf-ok'} kf-resp">${esc(linhas.join('\n'))}</p><div class="kf-acoes"><button type="button" class="btn sec" id="kf-mais">🎤 Falar mais</button><button type="button" class="btn" id="kf-fim">Pronto</button></div>`;
    res.querySelector('#kf-fim').onclick = fechar;
    res.querySelector('#kf-mais').onclick = () => abrir({ ouvir: true });
    dizer(linhas.join(' ').replace(/[✅❌]/g, ''));
    if (!erro) atualizarTela();
  }

  MB.falar = { abrir, processar, fechar, dizer };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarBotao); else montarBotao();
  // Atalho: /prumo/?falar=1 abre já ouvindo (para atalho na tela do celular).
  try { if (/[?&]falar=1/.test(location.search)) setTimeout(() => { if (MB.usuario && MB.usuario()) abrir({ ouvir: true }); }, 1500); } catch { /* nada */ }
})();
