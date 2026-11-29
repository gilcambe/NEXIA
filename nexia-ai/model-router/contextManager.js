const { contarTokens } = require('../../utils/tokenCounter');
const { resumirHistorico } = require('../../utils/summary');

/**
 * Gerencia o contexto do pedido antes de enviar ao modelo.
 * Garante contagem de tokens e resumo de histórico quando excede limite.
 */
async function gerenciarContexto(req, limite = 100000) {
  const tokensIniciais = contarTokens(req);
  let novaReq = { ...req };
  let tokens = tokensIniciais;
  
  if (tokens > limite) {
    novaReq.messages = resumirHistorico(novaReq.messages || [], limite);
    tokens = contarTokens(novaReq);
    console.log(`[CONTEXT] Histórico resumido. Tokens: ${tokens}/${limite}`);
  } else {
    console.log(`[CONTEXT] Prompt dentro do limite. Tokens: ${tokens}/${limite}`);
  }
  
  return novaReq;
}

module.exports = { gerenciarContexto };
