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
      <p class="sub" style="margin:0 0 12px">Todo dia às 6h (e quando você abre o app) eu atualizo sozinho o que dá. ${u.em ? 'Última vez: ' + esc(hora(u.em)) + '.' : 'Ainda não rodou.'}</p>
      <button class="btn" type="button" id="au-agora" style="width:100%;margin-bottom:12px">Atualizar agora</button>
      ${linha('📅', 'Contas fixas e assinaturas', fixas.length
        ? 'Entraram como previstas este mês (pode editar ou apagar):<br>' + fixas.map((f) => `• ${esc(f.descricao)}: ${brl(f.valor)} em ${esc(dataBr(f.data))}`).join('<br>')
        : 'Quando um gasto ou entrada se repete 3 meses (aluguel, internet, Netflix, salário...), eu ponho o do mês sozinho, na data de sempre.')}
      ${linha('🏦', 'Bancos (Open Finance grátis)', st.bancos_conectados
        ? (u.bancos ? (u.bancos.ok ? `Sincronizado: ${u.bancos.novos} movimento(s) novo(s).` : 'Não sincronizou hoje: ' + esc(u.bancos.erro || '') + '. Tento de novo amanhã.') : 'Conectado. Sincroniza 1 vez por dia.')
        : 'Não conectado. Ligando, gastos e saldos dos bancos entram sozinhos 1 vez por dia.', st.bancos_conectados ? '' : '<button class="btn sec" type="button" id="au-bancos" style="margin-top:8px">Ligar bancos</button>')}
      ${linha('🔔', 'Notificações do banco (Android e iPhone)', st.captura_ligada
        ? `Ligado. ${st.captura_ultima ? 'Última notificação recebida: ' + esc(hora(st.captura_ultima)) + '.' : 'Nenhuma notificação chegou ainda.'} Cada compra ou Pix entra na hora, marcado para conferir.`
        : 'Cada compra ou Pix que o banco avisar no celular entra sozinho na hora.', `<div id="au-cap"></div><button class="btn sec" type="button" id="au-ligar" style="margin-top:8px">${st.captura_ligada ? 'Gerar link novo' : 'Ligar'}</button>${st.captura_ligada ? '<button class="btn sec" type="button" id="au-desligar" style="margin:8px 0 0 8px">Desligar</button>' : ''}`)}
      ${linha('📈', 'Investimentos e patrimônio', inv && inv.automatica
        ? `${inv.itens_automaticos} de ${inv.itens} investimentos andam sozinhos pela cotação da bolsa e pelo CDI. O histórico do dia é guardado sozinho.${inv.pedir_print ? ' Seus prints têm ' + inv.dias_desde_print + ' dias: mande novos para conferir.' : ''}`
        : 'Mande os prints da corretora uma vez; depois ações, FIIs e CDBs andam sozinhos.', '<button class="btn sec" type="button" id="au-inv" style="margin-top:8px">📷 Mandar prints</button>')}
      ${linha('🏛️', 'Previdência, FGTS e outros sem cotação', inv && inv.saldos_manuais
        ? (inv.saldos_manuais_velhos ? `⚠️ ${inv.saldos_manuais_velhos} de ${inv.saldos_manuais} com saldo de mais de 30 dias. Não existe fonte pública grátis para eles: mande o print do site (MetLife, Caixa) ou digite.` : `${inv.saldos_manuais} saldo(s) atualizados há menos de 30 dias. Eu aviso todo mês quando passar disso.`)
        : 'Nenhum cadastrado.', '<button class="btn sec" type="button" id="au-saldos" style="margin-top:8px">🔄 Atualizar saldos</button>')}
      ${linha('🧮', 'Gastos do mês, metas, orçamento e categorias', 'Sempre calculados na hora com o que entrou. Quando você corrige uma categoria, eu aprendo e uso nas próximas.')}
      <div class="card"><b>✋ Ainda precisa de você</b><div class="sub" style="margin-top:4px">
        • Dinheiro em espécie e vale-refeição sem notificação: fale ou digite (🎤).<br>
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
        <details><summary><b>Qualquer celular: Compartilhar</b></summary><p class="sub" style="margin:8px 0">Instale o Kernex Finance na tela inicial. Em qualquer mensagem, print, PDF ou XML de nota, toque em <b>Compartilhar → Kernex Fin</b>: vai para a <b>Conversa</b>, que identifica e pede para confirmar.</p></details>
        <input id="au-link" readonly value="${esc(link)}" style="width:100%;min-width:0"><button class="btn" type="button" id="au-copiar" style="margin-top:8px;width:100%">Copiar link</button>
        <p class="sub">Este link é só seu: não mande para ninguém. Se vazar, toque em "Gerar link novo".</p>`;
      el.querySelector('#au-copiar').onclick = async () => { try { await navigator.clipboard.writeText(link); MB.ui.ok('Link copiado.'); } catch { el.querySelector('#au-link').select(); } };
    };
  };
})();
