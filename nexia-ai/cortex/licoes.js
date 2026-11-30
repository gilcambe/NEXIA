/**
 * Lições do Cortex em CommonJS
 */

const LICOES = [
  { assinatura: "modelo-gratis-longo", licao: "modelos grátis ignoram especificação longa, quebre em passos pequenos", cont: 0 },
  { assinatura: "edicao-inexistente", licao: "use arquivos novos em vez de editar trechos", cont: 0 },
  { assinatura: "falta-await", licao: "sempre await em funções assíncronas", cont: 0 },
  { assinatura: "funcao-inventada", licao: "não invente funções que não existem, leia o arquivo antes", cont: 0 },
  { assinatura: "caminho-inexistente", licao: "cite só caminhos que existem", cont: 0 }
];

function licoesParaPrompt(assinaturaAtual = "") {
  // Busca lições parecidas e retorna até 3
  return LICOES
    .filter(l => !assinaturaAtual || l.assinatura.includes(assinaturaAtual.split('-')[0]))
    .slice(0, 3)
    .map((l, index) => `${index + 1}. ${l.licao}`)
    .join('\n');
}

function registrarLicao(assinatura, causa, resolvido, issue) {
  const l = LICOES.find(x => x.assinatura === assinatura);
  if (l) {
    l.cont++;
  } else {
    LICOES.push({ assinatura, licao: resolvido, cont: 1 });
  }
}

module.exports = {
  LICOES,
  licoesParaPrompt
};
