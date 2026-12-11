'use strict';
// Kernex Finance — Boleto (F20, 2ª leva do compilado de 10/12/2026): cole a linha digitável ou aponte a câmera para o
// código de barras; o app confere os números, mostra valor, vencimento e banco e lança como conta a pagar. Não paga nada.
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const dataBr = (d) => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';

  MB.telas.boleto = async (el) => {
    const { esc, brl, aba } = await carregarUi();
    aba('boleto');
    const temCamera = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    el.innerHTML = `
      <div class="card"><h3 style="margin:0 0 6px">🧾 Lançar boleto</h3>
        <label for="bo-cod">Linha digitável ou código de barras</label>
        <textarea id="bo-cod" rows="2" inputmode="numeric" placeholder="Cole aqui os números do boleto" style="width:100%"></textarea>
        <div class="linha" style="margin-top:8px"><button class="btn" id="bo-ler" type="button">Conferir</button>${temCamera ? '<button class="btn sec" id="bo-cam" type="button">📷 Ler com a câmera</button>' : ''}</div>
        ${temCamera ? '' : '<div class="fraco" style="margin-top:6px">Este navegador não lê código de barras pela câmera; cole a linha digitável (no app do banco: "copiar código").</div>'}
        <video id="bo-video" playsinline muted style="width:100%;border-radius:10px;margin-top:8px" hidden></video>
        <div id="bo-out" style="margin-top:8px"></div></div>
      <div class="aviso-c">ℹ️ O app só confere e anota o boleto como conta a pagar. Para pagar, use o app do seu banco. Confira sempre o nome de quem recebe antes de pagar.</div>`;
    const out = el.querySelector('#bo-out'); const cod = el.querySelector('#bo-cod');
    const mostrar = (r) => {
      out.innerHTML = `<div class="item"><span>${r.tipo === 'bancario' ? esc(r.banco) : esc(r.segmento)}<br><span class="fraco">${r.tipo === 'bancario' ? 'Boleto bancário' : 'Conta de consumo / imposto'} · números conferidos ✅</span></span><span class="v">${r.valor ? brl(r.valor) : '—'}</span></div>
        ${r.observacao ? `<div class="fraco">${esc(r.observacao)}</div>` : ''}
        <label>Descrição</label><input id="bo-desc" value="${esc(r.tipo === 'bancario' ? 'Boleto ' + r.banco : r.segmento)}">
        <label>Valor (R$)</label><input id="bo-valor" type="number" step="0.01" value="${r.valor || ''}">
        <label>Vencimento</label><input id="bo-venc" type="date" value="${r.vencimento || ''}">
        ${r.vencimento ? `<div class="fraco">Vence em ${dataBr(r.vencimento)}.</div>` : ''}
        <button class="btn" id="bo-lancar" type="button" style="margin-top:8px">Lançar como conta a pagar</button>`;
      el.querySelector('#bo-lancar').onclick = async () => {
        try {
          const x = await MB.api('boleto_lancar', { codigo: cod.value, descricao: el.querySelector('#bo-desc').value, valor: el.querySelector('#bo-valor').value, vencimento: el.querySelector('#bo-venc').value });
          out.innerHTML = `<div>✅ Lançado: <b>${esc(x.descricao)}</b>, ${brl(x.valor)}, vence ${dataBr(x.vencimento)}. Aparece no Mês, em "a pagar".</div>`; cod.value = '';
        } catch (e) { out.insertAdjacentHTML('beforeend', `<div class="verm">${esc(e.message)}</div>`); }
      };
    };
    const conferir = async () => { try { mostrar(await MB.api('boleto_ler', { codigo: cod.value })); } catch (e) { out.innerHTML = `<div class="verm">${esc(e.message)}</div>`; } };
    el.querySelector('#bo-ler').onclick = conferir;
    const cam = el.querySelector('#bo-cam');
    if (cam) cam.onclick = async () => {
      const video = el.querySelector('#bo-video'); let stream;
      try {
        const det = new window.BarcodeDetector({ formats: ['itf'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = stream; video.hidden = false; await video.play();
        out.innerHTML = '<div class="fraco">Aponte para o código de barras, com o boleto deitado…</div>';
        const fim = Date.now() + 30000;
        while (Date.now() < fim && !el.querySelector('#bo-video[hidden]')) {
          const achou = (await det.detect(video)).map((b) => String(b.rawValue || '').replace(/\D/g, '')).find((v) => v.length === 44);
          if (achou) { cod.value = achou; break; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch (e) { out.innerHTML = `<div class="verm">Não deu para usar a câmera: ${esc(e.message || 'permissão negada')}. Cole a linha digitável.</div>`; }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      video.hidden = true;
      if (cod.value) conferir(); else if (!out.querySelector('.verm')) out.innerHTML = '<div class="fraco">Não consegui ler. Tente com mais luz ou cole a linha digitável.</div>';
    };
  };
})();
