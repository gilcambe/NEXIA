const { contarTokens } = require('./tokenCounter');
const { resumirHistorico } = require('./summary');

/**
 * Gerencia o contexto do pedido antes de enviar ao modelo.
 */
function gerenciarContexto(req, limite = 100000) {
  let tokens = contarTokens(req);
  let novaReq = { ...req };
  
  if (tokens > limite) {
    novaReq.messages = resumirHistorico(novaReq.messages || [], limite);
  }
  
  return { req: novaReq, tokens: contarTokens(novaReq) };
}

module.exports = { gerenciarContexto };
