// Aviso de atualização (PWA/web). Uso: <script src="/js/update-banner.js" defer></script>.
// Faz checagem ao abrir, a cada 30 min e quando a aba volta a ficar visível.
// JS puro, sem dependência: faixa fixa embaixo quando há versão nova.
// Pronto para incluir em qualquer app ou site (arquivo único, sem build).
// Contrato de uso: <script src="/js/update-banner.js" defer></script>.
// Contrato: reg = navigator.serviceWorker.getRegistration(); reg.update() ao abrir,
// a cada 30 min e quando a aba volta a ficar visível; reg.waiting ou updatefound
// com worker instalado e controller ja existente mostram a faixa; ao tocar envia
// {tipo:'atualizar'} ao worker que espera e recarrega uma vez no controllerchange.
(function (global) {
  if (global.__kxUpdateBanner) return;
  global.__kxUpdateBanner = true;

  var recarregou = false; // trava de reload unico (uma vez por carregamento)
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
      } else {
        recarregarUmaVez();
      }
    };
    (document.body || document.documentElement).appendChild(b);
    try { btn.focus({ preventScroll: false }); } catch (e) { try { btn.focus(); } catch (e2) {} }
  }

  function recarregarUmaVez() {
    if (recarregou) return;
    recarregou = true;
    var faixa = document.getElementById("kx-atualizar");
    if (faixa) { faixa.setAttribute("aria-busy", "true"); }
    location.reload();
  }

  function vigiar(reg) {
    if (!reg) return;
    if (reg.waiting) mostrar(reg.waiting);
    if (reg.__kxVigiado) return;
    reg.__kxVigiado = true;
    reg.addEventListener("updatefound", function () {
      var novo = reg.installing;
      if (!novo) return;
      novo.addEventListener("statechange", function () {
        if (novo.state === "installed" && navigator.serviceWorker.controller) mostrar(novo);
      });
    });
    var checar = function () {
      var tentando = false;
      try {
        var promessa = reg.update();
        if (promessa && typeof promessa.then === "function") {
          tentando = true;
          promessa.then(function () {
            if (reg.waiting) mostrar(reg.waiting);
          }).catch(function () {});
        }
      } catch (e) {}
      if (!tentando && reg.waiting) mostrar(reg.waiting);
    };
    if (temporizador) clearInterval(temporizador);
    temporizador = setInterval(checar, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") checar(); });
    checar();
  }

  function checarVersao() {
    if ("serviceWorker" in navigator) return;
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
    global.__kxTinhaController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!global.__kxTinhaController) return;
      recarregarUmaVez();
    });
    navigator.serviceWorker.getRegistration().then(vigiar).catch(function () {});
  } else {
    checarVersao();
  }

})(typeof window !== "undefined" ? window : this);
