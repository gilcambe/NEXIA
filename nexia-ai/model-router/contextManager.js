const { contarTokens } = require('./tokenCounter');
const { resumirHistorico } = require('./summary');

/**
 * Gerencia o contexto do pedido antes de enviar ao modelo.
 */
async function gerenciarContexto(req, limite = 100000) {
  let tokens = contarTokens(req);
  let novaReq = { ...req };
  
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
