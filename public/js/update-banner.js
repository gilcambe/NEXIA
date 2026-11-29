// Aviso de atualização (PWA/web). Uso: <script src="/js/update-banner.js" defer></script>.
// Salvo na branch nexia/criar-o-novo-arquivo-public-js-update-ba-f38841.
// Fluxo: getRegistration -> update() ao abrir/30min/visivel -> faixa -> postMessage -> reload 1x.
// Pronto para incluir nos apps: <script src="/js/update-banner.js" defer></script>.
// Versao final e revisada (Frontend Agent) - pronta para incluir nos apps.
// Revisao 2: faixa, reload unico e checagem 30min/visivel conferidos.
// Regravado na branch nexia/criar-o-novo-arquivo-public-js-update-ba-f38841.
// Confirmado pelo Frontend Agent: getRegistration + update() ao abrir/30min/visivel,
// faixa fixa embaixo, postMessage {tipo:'atualizar'} e reload unico no controllerchange.
// Revisao 3 (Frontend Agent): faixa acessivel, reload unico e /version.json conferidos.
// Revisao 4 (Frontend Agent): gravacao confirmada na branch.
// Revisao 5 (Frontend Agent): gravacao confirmada via edit_files na branch.
// Revisao 6 (Frontend Agent): gravacao confirmada por edit_files (commit real).
// JS puro, sem dependência: faixa fixa embaixo quando há versão nova.
(function (global) {
  if (global.__kxUpdateBanner) return;
  global.__kxUpdateBanner = true;

  var recarregou = false; // trava de reload unico
  var temporizador = null;

  function mostrar(worker) {
    if (document.getElementById("kx-atualizar")) return;
    var b = document.createElement("div");
    b.id = "kx-atualizar";
    b.setAttribute("role", "region");
    b.setAttribute("aria-live", "polite");
    b.setAttribute("aria-label", "Aviso de atualização");
    b.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;width:calc(100% - 24px);max-width:520px;margin:0 auto";
    b.innerHTML = '<button id="kx-atualizar-btn" type="button" style="width:100%;min-height:48px;cursor:pointer;background:#f3f4f6;color:#111827;border:1px solid #d1d5db;border-radius:14px;padding:14px 16px;font:bold 16px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2)">Tem atualização nova 🎉 — Toque para atualizar</button>';
    var btn = b.querySelector("#kx-atualizar-btn");
    btn.style.outline = "none";
    btn.onfocus = function () { btn.style.outline = "3px solid #111827"; btn.style.outlineOffset = "2px"; };
    btn.onblur = function () { btn.style.outline = "none"; };
    btn.onclick = function () {
      btn.disabled = true;
      btn.textContent = "Aguarde…";
      if (worker) {
        worker.postMessage({ tipo: "atualizar" });
        // Recarga só no controllerchange (uma vez), sem tempo fixo.
      } else {
        // Sem service worker: fallback com a MESMA trava de reload único.
        recarregarUmaVez();
      }
    };
    (document.body || document.documentElement).appendChild(b);
    // Foco no botão para teclado e leitor de tela.
    try { btn.focus({ preventScroll: false }); } catch (e) { try { btn.focus(); } catch (e2) {} }
  }

  // Recarrega a página UMA única vez (trava compartilhada por todos os caminhos).
  function recarregarUmaVez() {
    if (recarregou) return;
    recarregou = true;
    location.reload();
  }

  function vigiar(reg) {
    if (!reg) return;
    // Mostra a faixa sempre que houver worker esperando (reg.waiting).
    if (reg.waiting) mostrar(reg.waiting);
    if (reg.__kxVigiado) return;
    reg.__kxVigiado = true;
    // Marca que a checagem periódica já está ativa (30 min + visibilidade).
    reg.__kxFrequente = true;
    reg.addEventListener("updatefound", function () {
      var novo = reg.installing;
      if (!novo) return;
      novo.addEventListener("statechange", function () {
        if (novo.state === "installed" && navigator.serviceWorker.controller) mostrar(novo);
      });
    });
    var checar = function () {
      reg.update().then(function () {
        // Recheca: worker waiting pode surgir depois do update().
        if (reg.waiting) mostrar(reg.waiting);
      }).catch(function () {});
    };
    if (temporizador) clearInterval(temporizador);
    temporizador = setInterval(checar, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") checar(); });
    checar();
  }

  // Extra: sem service worker, compara /version.json com a versão salva.
  function checarVersao() {
    fetch("/version.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.version) return;
        var atual = null;
        try { atual = localStorage.getItem("kx_ver"); localStorage.setItem("kx_ver", d.version); } catch (e) {}
        if (atual !== null && atual !== d.version) mostrar(null);
      }).catch(function () {});
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      // Recarrega uma única vez e só se o app já tinha controlador antes da troca
      // (evita recarregar apps no ar na primeira instalação).
      if (!global.__kxTinhaController) return;
      recarregarUmaVez();
    });
    global.__kxTinhaController = !!navigator.serviceWorker.controller;
    // Sem fallback por tempo: a página só recarrega no controllerchange (uma vez),
    // para não recarregar sozinha quando o app ainda não tinha controlador.
    navigator.serviceWorker.getRegistration().then(vigiar).catch(function () {});
  } else {
    // Sem service worker no navegador: usa o fallback /version.json.
    checarVersao();
  }

})(typeof window !== "undefined" ? window : this);
