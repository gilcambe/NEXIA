// Kernex Finance: e-mails do Itaú entram sozinhos (grátis, Google Apps Script).
// 1x por dia, às 7h, o script lê os e-mails de movimento da conta corrente e do cartão Itaú
// e manda cada movimento já estruturado (data, valor, descrição, tipo) para o Finance,
// que grava como lançamento — sem duplicar (o id é o hash do conteúdo).
//
// COMO LIGAR (5 minutos, no computador):
// 1. No app, aba Automático > "Ligar" e copie o link. Ele termina em ?captura=CÓDIGO.
//    Troque ?captura= por ?ingestao= e cole o link completo em CONFIG.LINK abaixo.
// 2. Abra script.google.com com a conta Google que recebe os e-mails do Itaú, crie um
//    Novo projeto, apague tudo e cole este arquivo. Salve.
// 3. No alto, escolha a função ligar e toque em Executar. Autorize a sua conta Google
//    (o script só lê os e-mails do banco e manda para o seu link). Pronto.
// Para parar: Acionadores (relógio, à esquerda) > apague "lerBanco".
//
// O QUE O SCRIPT NÃO FAZ: não lê senha, não move dinheiro, não mexe nos investimentos.
// Os investimentos ficam na Inter: o saldo vem de print (1x por mês) e a cotação diária
// vem de dados públicos de mercado (bolsai/Brapi) — nunca do Itaú.
//
// A CONFIRMAR no seu Gmail (o remetente exato do Itaú varia): se nenhum e-mail chegar,
// abra um e-mail de aviso do Itaú, veja o remetente e o assunto e ajuste CONFIG.BUSCA.

var CONFIG = {
  // Cole aqui o seu link, com ?ingestao= no lugar de ?captura= . Sem o código, nada é enviado.
  LINK: 'https://cortex.kernex.com.br/api/prumo?ingestao=COLE_O_CODIGO_AQUI',

  // Busca no Gmail: só e-mails recentes do Itaú com movimento de dinheiro.
  // A CONFIRMAR: remetente e assuntos exatos do Itaú (veja o doc docs/kernex-finance-auto-update.md).
  BUSCA: 'newer_than:2d from:(itau.com.br) ("compra aprovada" OR "pix recebido" OR "pix enviado" OR "pagamento realizado" OR "débito" OR "transferência" OR "compra no cartão")',

  // E-mails que nunca viram lançamento (código, senha, promoção).
  IGNORAR: /c[oó]digo|senha|verifica[cç][aã]o|token|promo|desconto|oferta|cashback|limite dispon|fatura (fechou|dispon)|pr[eé]-aprovad|empr[eé]stimo|sorteio|ganhe/i,
  // Quantos e-mails olhar por rodada (o limite grátis do Apps Script aguenta folgado).
  MAX_EMAILS: 50
};

function extrairValor(texto) {
  var m = /R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+(?:[.,]\d{2})?)/.exec(texto);
  if (!m) return null;
  var v = m[1].indexOf(',') >= 0 ? m[1].replace(/\./g, '').replace(',', '.') : m[1];
  var n = Number(v);
  return (n > 0 && n <= 1000000) ? Math.round(n * 100) / 100 : null;
}

function tipoDe(texto) {
  if (/receb|pix recebido|cr[eé]dito (em|na) conta|dep[oó]sito|estorno|reembolso|devolu/i.test(texto)) return 'receita';
  if (/compra|pix enviado|d[eé]bito|pagamento|boleto|transfer[eê]ncia (enviada|realizada)|saque|aprovad/i.test(texto)) return 'despesa';
  return null;
}

function descricaoDe(texto, assunto) {
  // O nome do lugar/pessoa vem depois do valor: "R$ 42,90 em PADARIA SAO JOSE" ou "Pix de R$ 1.200,00 de MARIA SILVA".
  var pos = texto.search(/R\$\s*[\d.,]+/);
  var resto = pos >= 0 ? texto.slice(pos) : texto;
  var m = /\bem\s+([A-ZÀ-Ú][A-ZÀ-Ú0-9 .&*'/-]{1,50})/.exec(resto) ||
          /\bde\s+([A-ZÀ-Ú][A-ZÀ-Ú0-9 .&*'/-]{1,50})/.exec(resto);
  var d = m ? m[1].replace(/\s+(foi|aprovad|realizad|no valor|em \d|\d{2}\/\d{2}).*$/i, '').replace(/[.,;]+$/, '').trim() : '';
  if (!d) d = (assunto || '').replace(/^(itau|itaú|aviso|alerta)\s*[-:]?\s*/i, '').trim();
  return (d || 'Movimento Itaú').slice(0, 120);
}

function dataDe(mensagem) {
  try { return Utilities.formatDate(mensagem.getDate(), 'America/Sao_Paulo', 'yyyy-MM-dd'); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}

function lerBanco() {
  var props = PropertiesService.getUserProperties();
  var lidos = JSON.parse(props.getProperty('kf_ingestao_lidos') || '[]');
  var limite = new Date(Date.now() - 2 * 864e5);
  var enviados = 0;
  GmailApp.search(CONFIG.BUSCA, 0, CONFIG.MAX_EMAILS).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      if (m.getDate() < limite || lidos.indexOf(m.getId()) >= 0) return;
      lidos.push(m.getId());
      var tudo = (m.getSubject() + '. ' + m.getPlainBody()).replace(/\s+/g, ' ').trim().slice(0, 1000);
      if (CONFIG.IGNORAR.test(tudo)) return;
      var valor = extrairValor(tudo);
      var tipo = valor ? tipoDe(tudo) : null;
      if (!valor || !tipo) return;
      var desc = descricaoDe(tudo, m.getSubject());
      var nome = /\bpix\b/i.test(tudo) ? 'Pix ' + (tipo === 'receita' ? 'de ' : 'para ') + desc : desc;
      UrlFetchApp.fetch(CONFIG.LINK, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          data: dataDe(m), valor: valor, descricao: nome.slice(0, 120),
          estabelecimento: desc.slice(0, 120), tipo: tipo, instituicao: 'Itaú',
          confianca: 0.9
        }),
        muteHttpExceptions: true
      });
      enviados++;
    });
  });
  props.setProperty('kf_ingestao_lidos', JSON.stringify(lidos.slice(-500)));
  return enviados;
}

function ligar() {
  ScriptApp.getProjectTriggers().forEach(function (g) {
    if (g.getHandlerFunction() === 'lerBanco') ScriptApp.deleteTrigger(g);
  });
  // 1x por dia, às 7h (horário de Brasília — confira o fuso do projeto em Configurações).
  ScriptApp.newTrigger('lerBanco').timeBased().atHour(7).everyDays(1).create();
  lerBanco();
}
