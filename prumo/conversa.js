'use strict';
// Kernex Finance: aba Conversa, um "WhatsApp interno" (dono 04/12/2026). Texto, áudio (gravar e soltar), foto/PDF e XML.
// O agente (servidor: prumo-lib/agente.js) identifica o que é; tudo que grava aparece como prévia com Confirmar/Cancelar.
// Grátis: áudio transcrito pela IA grátis do servidor; resposta falada pela voz do próprio celular (speechSynthesis).
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const CSS = `.cv{display:flex;flex-direction:column;height:calc(100vh - 190px);min-height:380px;background:#0b1328;border:1px solid var(--borda);border-radius:14px;overflow:hidden}
.cv-topo{display:flex;align-items:center;gap:10px;padding:10px 12px;background:#121B33;border-bottom:1px solid var(--borda)}.cv-av{width:36px;height:36px;border-radius:50%;background:#2F6BFF;display:grid;place-items:center;font-weight:700}
.cv-topo .t{flex:1}.cv-topo b{display:block}.cv-topo small{color:var(--fraco)}.cv-topo button{background:none;border:0;color:var(--texto);font-size:20px;cursor:pointer;min-width:40px;min-height:40px}
.cv-lista{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:6px}
.cv-b{max-width:82%;padding:8px 10px;border-radius:12px;white-space:pre-wrap;word-wrap:break-word;font-size:15px;line-height:1.35}
.cv-b.eu{align-self:flex-end;background:#1f5d3a;border-bottom-right-radius:4px}.cv-b.ag{align-self:flex-start;background:#1a2547;border-bottom-left-radius:4px}
.cv-b .h{display:block;text-align:right;font-size:11px;color:#9fb0d6;margin-top:3px}.cv-b .tr{display:block;font-size:13px;color:#cfe;opacity:.85;margin-top:4px;font-style:italic}
.cv-b .acoes{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.cv-b .acoes button{flex:1;min-height:38px;border-radius:10px;border:0;cursor:pointer;font-size:14px}
.cv-sim{background:#2ECC71;color:#062}.cv-nao{background:#3a1717;color:#fecaca}.cv-abrir{background:#16244a;color:var(--texto)}
.cv-estado{font-size:12px;color:var(--fraco);margin-top:6px}
.cv-barra{display:flex;gap:6px;align-items:flex-end;padding:8px;background:#121B33;border-top:1px solid var(--borda)}
.cv-barra textarea{flex:1;resize:none;min-height:44px;max-height:120px;padding:10px 12px;border-radius:22px;border:1px solid var(--borda);background:#0b1530;color:var(--texto);font-size:16px;font-family:inherit}
.cv-bt{width:44px;height:44px;border-radius:50%;border:0;cursor:pointer;font-size:20px;flex:none;background:#16244a;color:var(--texto)}.cv-bt.env{background:#2ECC71;color:#062}
.cv-bt.grav{background:#FF5A5F;animation:cvp 1s infinite}@keyframes cvp{50%{opacity:.6}}
.cv-dig{align-self:flex-start;color:var(--fraco);font-size:13px;padding:4px 8px}
.cv-menu{display:flex;gap:6px;padding:8px;background:#121B33;border-top:1px solid var(--borda)}.cv-menu button{flex:1;min-height:44px;border:0;border-radius:10px;background:#16244a;color:var(--texto);font-size:14px;cursor:pointer}
.cv-menu[hidden],.cv-dicas[hidden]{display:none}
.cv-dicas{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px}.cv-dicas button{background:#16244a;color:var(--texto);border:0;border-radius:16px;padding:6px 10px;font-size:13px;cursor:pointer}`;
  const DICAS = ['Quanto gastei hoje?', 'Gastei 42 no almoço', 'Quais contas vencem amanhã?', 'Quanto já faturei na MEI?', 'Paguei o DAS do mês passado'];
  const hora = (iso) => { try { return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const lerDataUrl = (f) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result || '')); r.onerror = falha; r.readAsDataURL(f); });
  const lerTexto = (f) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result || '')); r.onerror = falha; r.readAsText(f); });

  MB.telas.conversa = async (el) => {
    const { esc, aba, reduzir } = await carregarUi();
    aba('conversa');
    if (!document.getElementById('cv-css')) { const st = document.createElement('style'); st.id = 'cv-css'; st.textContent = CSS; document.head.appendChild(st); }
    let falar = false; try { falar = localStorage.getItem('kf-conversa-voz') === '1'; } catch { /* sem armazenamento */ }
    const podeGravar = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    el.innerHTML = `<div class="cv" role="region" aria-label="Conversa com o assistente">
      <div class="cv-topo"><div class="cv-av" aria-hidden="true">K</div><div class="t"><b>Assistente Kernex</b><small>texto, áudio, foto, PDF ou XML de nota</small></div>
        <button type="button" id="cv-voz" aria-pressed="${falar}" title="Ler respostas em voz alta">${falar ? '🔊' : '🔈'}</button><button type="button" id="cv-limpar" title="Apagar conversa" aria-label="Apagar conversa">🗑️</button></div>
      <div class="cv-lista" id="cv-lista" aria-live="polite"></div>
      <div class="cv-dicas" id="cv-dicas">${DICAS.map((d) => `<button type="button">${esc(d)}</button>`).join('')}</div>
      <div class="cv-menu" id="cv-menu" hidden><button type="button" data-arq="foto">📷 Foto ou print</button><button type="button" data-arq="pdf">📄 PDF</button><button type="button" data-arq="xml">🧾 XML da nota</button></div>
      <div class="cv-barra">
        <button type="button" class="cv-bt" id="cv-anexo" aria-label="Mandar foto, PDF ou XML" title="Foto, PDF ou XML">📎</button>
        <input type="file" id="cv-arq-foto" accept="image/*" hidden><input type="file" id="cv-arq-pdf" accept="application/pdf,.pdf" hidden><input type="file" id="cv-arq-xml" accept=".xml,text/xml,application/xml" hidden>
        <textarea id="cv-txt" rows="1" placeholder="Mensagem" aria-label="Mensagem"></textarea>
        <button type="button" class="cv-bt env" id="cv-acao" aria-label="${podeGravar ? 'Gravar áudio' : 'Enviar'}">${podeGravar ? '🎤' : '➤'}</button>
      </div></div>`;
    const lista = el.querySelector('#cv-lista'); const txt = el.querySelector('#cv-txt'); const acao = el.querySelector('#cv-acao');
    const rolar = () => { lista.scrollTop = lista.scrollHeight; };

    const bolha = (m) => {
      const div = document.createElement('div');
      div.className = 'cv-b ' + (m.de === 'eu' ? 'eu' : 'ag'); div.dataset.id = m.id || '';
      let html = esc(m.texto || '');
      if (m.transcricao) html = '🎤 Áudio<span class="tr">"' + esc(m.transcricao) + '"</span>';
      if (m.proposta && m.status === 'pendente') html += '<div class="acoes"><button type="button" class="cv-sim">✅ Confirmar</button><button type="button" class="cv-nao">Cancelar</button></div>';
      else if (m.proposta) html += `<div class="cv-estado">${m.status === 'confirmada' ? '✅ confirmado' : m.status === 'cancelada' ? '✖ cancelado' : '⚠️ não gravado'}</div>`;
      if (m.abrir) html += `<div class="acoes"><button type="button" class="cv-abrir">Abrir ${esc(m.abrir === 'mei' ? 'MEI e notas' : m.abrir)}</button></div>`;
      if (m.relatorio) html += '<div class="acoes"><button type="button" class="cv-pdf cv-abrir">📄 Gerar PDF</button></div>';
      if (m.fonte === 'ia') html += '<div class="cv-estado">entendido pela IA: confira antes de confirmar</div>';
      div.innerHTML = html + `<span class="h">${hora(m.criado_em)}</span>`;
      const sim = div.querySelector('.cv-sim'); const nao = div.querySelector('.cv-nao'); const ab = div.querySelector('.cv-abrir');
      if (sim) sim.onclick = () => resolver(m, 'conversa_confirmar', div);
      if (nao) nao.onclick = () => resolver(m, 'conversa_cancelar', div);
      if (ab && !ab.classList.contains('cv-pdf')) ab.onclick = () => MB.abrirAba(m.abrir);
      const pdf = div.querySelector('.cv-pdf');
      if (pdf) pdf.onclick = async () => {
        const w = window.open('', '_blank'); // abre já no toque (iPhone bloqueia janela aberta depois de esperar a rede)
        if (!w) return bolha({ de: 'agente', texto: 'O navegador bloqueou a janela. Permita pop-ups para gerar o PDF.', criado_em: new Date().toISOString() });
        try { w.document.write('<p style="font-family:sans-serif">Montando o relatório…</p>'); } catch { /* segue */ }
        try {
          if (!MB.relatorioHtml) await new Promise((ok, falha) => { const sc = document.createElement('script'); sc.src = '/prumo/ajuda.js'; sc.onload = ok; sc.onerror = falha; document.body.appendChild(sc); });
          const r = await MB.api('relatorio_anual', { ano: new Date().getFullYear() });
          w.document.open(); w.document.write(MB.relatorioHtml(r)); w.document.close(); w.focus(); w.print();
        } catch (e) { try { w.close(); } catch { /* já fechada */ } bolha({ de: 'agente', texto: 'Não consegui gerar: ' + (e.message || 'erro'), criado_em: new Date().toISOString() }); }
      };
      lista.appendChild(div); rolar();
      return div;
    };
    const dizer = (t) => { if (!falar || !window.speechSynthesis) return; try { const u = new SpeechSynthesisUtterance(String(t).replace(/[•✅⚠️✖🎤]/g, '').replace(/R\$\s?/g, '').slice(0, 400)); u.lang = 'pt-BR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* sem voz */ } };
    const digitando = () => { const d = document.createElement('div'); d.className = 'cv-dig'; d.textContent = 'digitando…'; lista.appendChild(d); rolar(); return d; };

    const mandar = async (corpo, previa) => {
      el.querySelector('#cv-dicas').hidden = true;
      const minha = previa ? bolha({ de: 'eu', texto: previa, criado_em: new Date().toISOString() }) : null;
      const dig = digitando();
      try {
        const r = await MB.api('conversa_enviar', corpo);
        if (minha) minha.remove();
        dig.remove();
        for (const m of r.mensagens || []) { bolha(m); if (m.de !== 'eu') dizer(m.texto); }
      } catch (e) { dig.remove(); bolha({ de: 'agente', texto: 'Não consegui enviar: ' + (e.message || 'sem internet') + '. Tente de novo.', criado_em: new Date().toISOString() }); }
    };
    const resolver = async (m, qual, div) => {
      div.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      try {
        const r = await MB.api(qual, { id: m.id });
        const est = document.createElement('div'); est.className = 'cv-estado'; est.textContent = qual === 'conversa_confirmar' ? (r.ok ? '✅ confirmado' : '⚠️ não gravado') : '✖ cancelado';
        const ac = div.querySelector('.acoes'); if (ac) ac.replaceWith(est);
        for (const x of r.mensagens || []) { bolha(x); dizer(x.texto); }
      } catch { div.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
    };

    // Botão da direita: 🎤 quando vazio (toque para gravar, toque de novo para enviar), ➤ quando há texto.
    let gravador = null; let pedacos = []; let inicio = 0;
    const atualizarBotao = () => { if (gravador) return; const temTexto = txt.value.trim().length > 0; acao.textContent = temTexto || !podeGravar ? '➤' : '🎤'; acao.setAttribute('aria-label', temTexto || !podeGravar ? 'Enviar' : 'Gravar áudio'); };
    txt.oninput = () => { txt.style.height = 'auto'; txt.style.height = Math.min(120, txt.scrollHeight) + 'px'; atualizarBotao(); };
    txt.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); acao.click(); } };
    acao.onclick = async () => {
      const t = txt.value.trim();
      if (t && !gravador) { txt.value = ''; txt.oninput(); return mandar({ texto: t }, t); }
      if (!podeGravar) return;
      if (gravador) { gravador.stop(); return; }
      let fluxo;
      try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return bolha({ de: 'agente', texto: 'Sem permissão para o microfone. Libere nas configurações do navegador ou escreva.', criado_em: new Date().toISOString() }); }
      pedacos = []; inicio = Date.now();
      gravador = new MediaRecorder(fluxo);
      gravador.ondataavailable = (e) => { if (e.data && e.data.size) pedacos.push(e.data); };
      gravador.onstop = async () => {
        fluxo.getTracks().forEach((t2) => t2.stop());
        const tipo = gravador.mimeType || 'audio/webm'; gravador = null;
        acao.classList.remove('grav'); atualizarBotao(); txt.placeholder = 'Mensagem';
        if (Date.now() - inicio < 700) return; // toque sem fala
        const dataUrl = await lerDataUrl(new Blob(pedacos, { type: tipo }));
        if (dataUrl.length > 6_000_000) return bolha({ de: 'agente', texto: 'Áudio longo demais. Mande um mais curto.', criado_em: new Date().toISOString() });
        mandar({ audio: dataUrl }, '🎤 Áudio (transcrevendo…)');
      };
      gravador.start();
      acao.classList.add('grav'); acao.textContent = '⏹'; acao.setAttribute('aria-label', 'Parar e enviar áudio'); txt.placeholder = 'Gravando… toque ⏹ para enviar';
      setTimeout(() => { if (gravador && gravador.state === 'recording') gravador.stop(); }, 180000);
    };
    // Um seletor por tipo (18/11: seletor misto abria o gerenciador do Android e o arquivo chegava com 0 KB).
    const menu = el.querySelector('#cv-menu');
    el.querySelector('#cv-anexo').onclick = () => { menu.hidden = !menu.hidden; };
    menu.querySelectorAll('[data-arq]').forEach((b) => { b.onclick = () => { menu.hidden = true; el.querySelector('#cv-arq-' + b.dataset.arq).click(); }; });
    const mandarArquivo = async (f) => {
      if (!f) return;
      const xml = /\.xml$/i.test(f.name) || /xml/.test(f.type);
      if (f.size > 8_000_000) return bolha({ de: 'agente', texto: 'Arquivo grande demais (até 8 MB).', criado_em: new Date().toISOString() });
      const conteudo = xml ? await lerTexto(f) : /^image\//.test(f.type) ? await reduzir(f) : await lerDataUrl(f);
      mandar({ arquivo: { nome: f.name, conteudo } }, '📎 ' + f.name);
    };
    el.querySelectorAll('[id^="cv-arq-"]').forEach((i) => { i.onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; await mandarArquivo(f); }; });
    el.querySelectorAll('#cv-dicas button').forEach((b) => { b.onclick = () => mandar({ texto: b.textContent }, b.textContent); });
    el.querySelector('#cv-voz').onclick = (e) => { falar = !falar; try { localStorage.setItem('kf-conversa-voz', falar ? '1' : '0'); } catch { /* ok */ } e.target.textContent = falar ? '🔊' : '🔈'; e.target.setAttribute('aria-pressed', String(falar)); if (!falar && window.speechSynthesis) speechSynthesis.cancel(); };
    el.querySelector('#cv-limpar').onclick = async () => { if (!confirm('Apagar toda a conversa? Os lançamentos já confirmados continuam no app.')) return; await MB.api('conversa_limpar'); lista.innerHTML = ''; el.querySelector('#cv-dicas').hidden = false; };

    const r = await MB.api('conversa_listar');
    if (!r.mensagens.length) bolha({ de: 'agente', texto: 'Oi! Me mande o que quiser, do jeito que mandaria no WhatsApp:\n• "gastei 42 no almoço" ou um áudio\n• foto do comprovante, fatura ou PDF\n• o XML da nota fiscal\n• perguntas: "quanto gastei hoje?"\nEu só gravo depois que você confirmar.', criado_em: new Date().toISOString() });
    else { el.querySelector('#cv-dicas').hidden = true; r.mensagens.forEach(bolha); }
    // Veio do "Compartilhar" do celular (texto de notificação, XML...): manda sozinho.
    const pend = MB.conversaPendente; MB.conversaPendente = null;
    if (pend) { if (pend.texto) await mandar({ texto: pend.texto.slice(0, 600) }, pend.texto.slice(0, 600)); for (const f of pend.arquivos || []) await mandarArquivo(f); }
    txt.focus();
  };
})();
