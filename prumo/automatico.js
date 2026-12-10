'use strict';
// Dono 03/12: "Tudooo deve ser automaticamente". Mostra o que andou sozinho hoje, liga a captura das notificações do
// banco e diz com honestidade o que ainda depende da pessoa (sem status falso).
(function () {
  const MB = window.MB;
  const carregarUi = () => MB.ui ? Promise.resolve(MB.ui) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/prumo/ui.js'; s.onload = () => ok(MB.ui); s.onerror = falha; document.body.appendChild(s); });
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const hora = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const dataBr = (d) => String(d || '').split('-').reverse().join('/');

  MB.telas.automatico = async (el) => {
    const { esc, aba } = await carregarUi();
    aba('automatico');
    const st = await MB.api('automatico_status');
    const u = st.ultimo || {};
    const fixas = u.contas_fixas || [];
    const inv = u.investimentos;
    const linha = (ic, titulo, txt, extra) => `<div class="card"><b>${ic} ${titulo}</b><div class="sub" style="margin-top:4px">${txt}</div>${extra || ''}</div>`;
    el.innerHTML = `<h2 style="margin:4px 0 12px">🔄 Automático</h2>
      <p class="sub" style="margin:0 0 12px">4 vezes por dia (6h, 12h, 18h e 22h, e quando você abre o app) eu atualizo sozinho o que dá. ${u.em ? 'Última vez: ' + esc(hora(u.em)) + '.' : 'Ainda não rodou.'}</p>
      <button class="btn" type="button" id="au-agora" style="width:100%;margin-bottom:12px">Atualizar agora</button>
      ${linha('📅', 'Contas fixas e assinaturas', fixas.length
        ? 'Entraram como previstas este mês (pode editar ou apagar):<br>' + fixas.map((f) => `• ${esc(f.descricao)}: ${brl(f.valor)} em ${esc(dataBr(f.data))}`).join('<br>')
        : 'Quando um gasto ou entrada se repete 3 meses (aluguel, internet, Netflix, salário...), eu ponho o do mês sozinho, na data de sempre.')}
      ${linha('🏦', 'Bancos (Meu Pluggy, só se você já usa)', st.bancos_conectados
        ? (u.bancos ? (u.bancos.ok ? `Sincronizado: ${u.bancos.novos} movimento(s) novo(s).` : 'Não sincronizou hoje: ' + esc(u.bancos.erro || '') + '. Tento de novo na próxima rodada.') : 'Conectado. Sincroniza 4 vezes por dia.')
        : 'Não conectado. Sem pagar nada, use as notificações do celular ou o Gmail logo abaixo.', st.bancos_conectados ? '' : '<button class="btn sec" type="button" id="au-bancos" style="margin-top:8px">Ligar bancos</button>')}
      ${linha('🔔', 'Avisos do banco (celular ou Gmail, grátis)', st.captura_ligada
        ? `Ligado. ${st.captura_ultima ? 'Última notificação recebida: ' + esc(hora(st.captura_ultima)) + '.' : 'Nenhuma notificação chegou ainda.'} ${st.gmail_ultima ? 'Gmail: última ingestão ' + esc(hora(st.gmail_ultima)) + ' (' + (st.gmail_qtd || 0) + ' movimento(s)).' : 'Gmail (1x por dia, às 7h): ainda não rodou.'} Cada compra ou Pix entra na hora, marcado para conferir.`
        : 'Cada compra ou Pix que o banco avisar no celular ou por e-mail entra sozinho.', `<div id="au-cap"></div><button class="btn sec" type="button" id="au-ligar" style="margin-top:8px">${st.captura_ligada ? 'Gerar link novo' : 'Ligar'}</button>${st.captura_ligada ? '<button class="btn sec" type="button" id="au-desligar" style="margin:8px 0 0 8px">Desligar</button>' : ''}`)}
      ${linha('📈', 'Investimentos e patrimônio', inv && inv.automatica
        ? `${inv.itens_automaticos} de ${inv.itens} investimentos andam sozinhos pela cotação da bolsa e pelo CDI. O histórico do dia é guardado sozinho.${inv.pedir_print ? ' Seus prints têm ' + inv.dias_desde_print + ' dias: mande novos para conferir.' : ''}`
        : 'Mande os prints da corretora uma vez; depois ações, FIIs e CDBs andam sozinhos.', '<button class="btn sec" type="button" id="au-inv" style="margin-top:8px">📷 Mandar prints</button>')}
      ${linha('🏛️', 'Previdência, FGTS e outros sem cotação', inv && inv.saldos_manuais
        ? (inv.saldos_manuais_velhos ? `⚠️ ${inv.saldos_manuais_velhos} de ${inv.saldos_manuais} com saldo de mais de 30 dias. Não existe fonte pública grátis para eles: mande o print do site (MetLife, Caixa) ou digite.` : `${inv.saldos_manuais} saldo(s) atualizados há menos de 30 dias. Eu aviso todo mês quando passar disso.`)
        : 'Nenhum cadastrado.', '<button class="btn sec" type="button" id="au-saldos" style="margin-top:8px">🔄 Atualizar saldos</button>')}
      ${linha('🧮', 'Gastos do mês, metas, orçamento e categorias', 'Sempre calculados na hora com o que entrou. Quando você corrige uma categoria, eu aprendo e uso nas próximas.')}
      <div class="card"><b>✋ Ainda precisa de você</b><div class="sub" style="margin-top:4px">
        • Dinheiro em espécie e vale-refeição sem notificação: fale ou digite (🎤).<br>
        • Fatura do cartão item a item: o e-mail do Itaú só traz o total. Importe o OFX do Itaú 1x por semana em "Importar extrato" para quebrar a fatura em compras.<br>
        • Investimentos na Inter: o saldo vem de print 1x por mês em "Atualizar saldos"; a cotação diária (FIIs e IVVB11) vem de dados públicos de mercado (bolsai/Brapi), nunca do Itaú.<br>
        • Previdência, FGTS e fundos sem código na bolsa: 1 print por mês em "Atualizar saldos" (não existe cotação pública grátis; eu lembro quando passar de 30 dias).<br>
        • iPhone: o iOS não deixa apps lerem notificações. Use o Atalhos com o SMS do banco (passo a passo em "Ligar"), os bancos (Open Finance) ou mande na Conversa.<br>
        • Holerite, fatura em PDF e FGTS: mande o arquivo uma vez por mês (o banco não envia isso por Open Finance grátis).
      </div></div>`;
    el.querySelector('#au-agora').onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Atualizando…'; try { await MB.api('rotina_automatica', { forcar: true }); } catch { /* erro já mostrado */ } MB.abrirAba('automatico'); };
    const bb = el.querySelector('#au-bancos'); if (bb) bb.onclick = () => MB.abrirAba('perfil');
    el.querySelector('#au-inv').onclick = () => MB.abrirAba('patrimonio');
    el.querySelector('#au-saldos').onclick = () => { MB.saldosIds = null; MB.abrirAba('saldos'); };
    const des = el.querySelector('#au-desligar'); if (des) des.onclick = async () => { if (!confirm('Desligar a captura das notificações? O link atual para de funcionar.')) return; await MB.api('captura_link', { desligar: true }); MB.abrirAba('automatico'); };
    el.querySelector('#au-ligar').onclick = async () => {
      const r = await MB.api('captura_link');
      const link = location.origin + '/api/prumo?captura=' + r.token;
      el.querySelector('#au-cap').innerHTML = `<p class="sub" style="margin:8px 0 4px">Tudo grátis (dono 04/12/2026: nada pago; o MacroDroid limita a versão grátis). Escolha o seu celular:</p>
        <details open><summary><b>Android: app Automate (grátis)</b></summary><ol class="sub" style="padding-left:18px;margin:8px 0">
        <li>Instale o <b>Automate</b> (LlamaLab, grátis na Play Store) e permita "acesso às notificações".</li>
        <li>Novo fluxo. Bloco <b>Notification posted?</b>: escolha os apps dos seus bancos; em "Title" e "Message" crie as variáveis <b>titulo</b> e <b>texto</b>.</li>
        <li>Ligue a saída "Yes" ao bloco <b>HTTP request</b>: método <b>POST</b>, cole o link abaixo, corpo <b>{titulo} {texto}</b>. Ligue o fim de volta ao primeiro bloco.</li>
        <li>Toque em Start. Pronto: cada compra ou Pix entra sozinho, marcado para conferir.</li></ol></details>
        <details><summary><b>iPhone: app Atalhos (já vem no iPhone)</b></summary><ol class="sub" style="padding-left:18px;margin:8px 0">
        <li>Atalhos → Automação → Nova → <b>Mensagem</b>: remetente = número/nome do SMS do banco (ou "a mensagem contém" Compra, Pix).</li>
        <li>Marque <b>Executar imediatamente</b>.</li>
        <li>Ação <b>Obter conteúdo de URL</b>: cole o link abaixo, método <b>POST</b>, corpo <b>JSON</b> com o campo <b>texto</b> = Mensagem.</li>
        <li>Pronto. (Só funciona para bancos que mandam SMS; os outros, ligue em "Bancos".)</li></ol></details>
        <details><summary><b>Gmail: banco que avisa por e-mail (grátis, sem celular)</b></summary><ol class="sub" style="padding-left:18px;margin:8px 0">
        <li>No computador, abra <b>script.google.com</b> com a conta Google que recebe os e-mails do banco e toque em <b>Novo projeto</b>.</li>
        <li>Apague o que estiver lá e cole o script (botão <b>Copiar script do Gmail</b> abaixo). Salve.</li>
        <li>No alto, escolha a função <b>ligar</b> e toque em <b>Executar</b>. Autorize a sua conta Google (o script só lê os e-mails do banco e manda para o seu link).</li>
        <li>Pronto: a cada 10 minutos, compra, Pix e transferência que chegarem por e-mail entram sozinhos, marcados para conferir. Grátis (Google Apps Script).</li></ol>
        <button class="btn sec" type="button" id="au-gmail" style="width:100%">Copiar script do Gmail</button></details>
        <details><summary><b>Gmail estruturado (Itaú, 1x por dia às 7h) — recomendado</b></summary><p class="sub" style="margin:8px 0">O script novo lê os e-mails do Itaú (conta corrente e cartão) e já manda o movimento pronto (data, valor, descrição, tipo). O script está em <b>scripts/gmail-ingestao.gs</b> no repo: cole o link de ingestão abaixo no CONFIG.LINK dele e ligue o acionador diário das 7h. Passo a passo em docs/kernex-finance-auto-update.md. Os investimentos ficam na Inter e não passam por aqui: andam pela cotação (bolsai/Brapi).</p>
        <button class="btn sec" type="button" id="au-ingestao" style="width:100%">Copiar link de ingestão do Gmail</button></details>
        <details><summary><b>Qualquer celular: Compartilhar</b></summary><p class="sub" style="margin:8px 0">Instale o Kernex Finance na tela inicial. Em qualquer mensagem, print, PDF ou XML de nota, toque em <b>Compartilhar → Kernex Fin</b>: vai para a <b>Conversa</b>, que identifica e pede para confirmar.</p></details>
        <input id="au-link" readonly value="${esc(link)}" style="width:100%;min-width:0"><button class="btn" type="button" id="au-copiar" style="margin-top:8px;width:100%">Copiar link</button>
        <p class="sub">Este link é só seu: não mande para ninguém. Se vazar, toque em "Gerar link novo".</p>`;
      el.querySelector('#au-gmail').onclick = async () => { const sc = scriptGmail(link); try { await navigator.clipboard.writeText(sc); MB.ui.ok('Script copiado. Cole no script.google.com.'); } catch { prompt('Copie o script:', sc); } };
      const ing = el.querySelector('#au-ingestao'); if (ing) ing.onclick = async () => { const li = location.origin + '/api/prumo?ingestao=' + r.token; try { await navigator.clipboard.writeText(li); MB.ui.ok('Link de ingestão copiado. Cole no CONFIG.LINK do script scripts/gmail-ingestao.gs.'); } catch { prompt('Copie o link de ingestão:', li); } };
      el.querySelector('#au-copiar').onclick = async () => { try { await navigator.clipboard.writeText(link); MB.ui.ok('Link copiado.'); } catch { el.querySelector('#au-link').select(); } };
    };
  };
  // Dono 04/12/2026: "Meu Pluggy é pago". Alternativa grátis: Google Apps Script lê os e-mails de aviso do banco no Gmail
  // da própria pessoa e manda o texto para o link de captura (mesmo caminho do Automate/Atalhos). Nada passa por terceiros.
  function scriptGmail(link) {
    return [
      '// Kernex Finance: e-mails do banco entram sozinhos (grátis, Google Apps Script).',
      '// Este link é só seu. Para parar: Acionadores (relógio, à esquerda) -> apague "lerBanco".',
      "var LINK = '" + link + "';",
      "var BUSCA = 'newer_than:2d (\"compra aprovada\" OR \"compra no cartão\" OR \"compra no débito\" OR \"pix recebido\" OR \"pix enviado\" OR \"recebeu um pix\" OR \"transferência recebida\" OR \"transferência enviada\" OR \"pagamento realizado\" OR \"pagamento de boleto\")';",
      "function lerBanco() {",
      "  var props = PropertiesService.getUserProperties();",
      "  var lidos = JSON.parse(props.getProperty('lidos') || '[]');",
      "  var limite = new Date(Date.now() - 2 * 864e5);",
      "  GmailApp.search(BUSCA, 0, 30).forEach(function (t) {",
      "    t.getMessages().forEach(function (m) {",
      "      if (m.getDate() < limite || lidos.indexOf(m.getId()) >= 0) return;",
      "      var tudo = (m.getSubject() + '. ' + m.getPlainBody()).replace(/\\s+/g, ' ');",
      "      var i = tudo.search(/R\\$\\s*\\d/);",
      "      if (i >= 0) UrlFetchApp.fetch(LINK, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ texto: tudo.slice(Math.max(0, i - 160), i + 60) }), muteHttpExceptions: true });",
      "      lidos.push(m.getId());",
      "    });",
      "  });",
      "  props.setProperty('lidos', JSON.stringify(lidos.slice(-300)));",
      "}",
      'function ligar() {',
      "  ScriptApp.getProjectTriggers().forEach(function (g) { if (g.getHandlerFunction() === 'lerBanco') ScriptApp.deleteTrigger(g); });",
      "  ScriptApp.newTrigger('lerBanco').timeBased().everyMinutes(10).create();",
      '  lerBanco();',
      '}',
    ].join('\n');
  }
})();
