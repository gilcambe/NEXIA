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

async function registrarLicao(assinatura, causa, resolvido, issue) {
  const l = LICOES.find(x => x.assinatura === assinatura);
  if (l) {
    l.cont++;
  } else {
    LICOES.push({ assinatura, licao: resolvido, cont: 1 });
  }
  
  // Persistir no Cofre (Vault Memory)
  const { vault } = require('../../lib/vault'); // Ajuste o caminho conforme o projeto
  await vault.set(`licao:${assinatura}`, { assinatura, causa, resolvido, issue, cont: l ? l.cont : 1 });

  // Verificar se precisa abrir issue (apenas se ainda não existir para essa assinatura)
  if (l && l.cont >= 3) {
    const { github } = require('../../lib/github-client');
    const titulo = `Corrigir de vez: ${assinatura}`;
    
    // Lista issues abertas para evitar duplicação
    const issues = await github.listIssues({ state: 'open' });
    const jaExiste = issues.some(i => i.title === titulo);
    
    if (!jaExiste) {
      await github.createIssue({
        title: titulo,
        body: `Esta assinatura travou 3 vezes. Causa: ${causa}. Resolução: ${resolvido}.`
      });
    }
  }
}

module.exports = {
  LICOES,
  licoesParaPrompt,
  registrarLicao
};
