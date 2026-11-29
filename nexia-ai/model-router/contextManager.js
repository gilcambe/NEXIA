'use strict';
// Reaproveita contexto.js (contagem + resumo + corte real) para garantir que o prompt
// enviado ao modelo respeite o limite configurado por NEXIA_LIMITE_CONTEXTO ou req.limiteContexto.
const { encolher, tokensDoPedido } = require('./contexto');
const { contarTokens } = require('../../utils/tokenCounter');
const { resumirHistorico } = require('../../utils/summary');

/**
 * Gerencia o contexto do pedido antes de enviar ao modelo.
 * Garante contagem de tokens e corte real quando excede o limite.
 * Reaproveita encolher() de contexto.js que já faz corte + log antes/depois.
 */
async function gerenciarContexto(req, limite, env = process.env) {
  // Usa o limite explícito se fornecido, senão contexto.js resolve de req/env.
  const reqComLimite = limite ? { ...req, limiteContexto: limite } : req;
  const { req: reqEncolhido, antes, depois, resumidas } = encolher(reqComLimite, env);
  // Recontagem com utils/tokenCounter: confere o tamanho real do que vai ao modelo.
  const tokensFinais = contarTokens(reqEncolhido);
  const limiteFinal = (reqEncolhido && reqEncolhido.limiteContexto) || env.NEXIA_LIMITE_CONTEXTO || 6000;
  if (tokensFinais > limiteFinal && Array.isArray(reqEncolhido.messages)) {
    // Ainda acima do limite: resumo do histórico (utils/summary) e corte final.
    reqEncolhido.messages = resumirHistorico(reqEncolhido.messages, limiteFinal);
    console.log(`[CONTEXT] Histórico resumido por utils/summary. Tokens: ${tokensFinais} -> ${contarTokens(reqEncolhido)} (limite ${limiteFinal})`);
  }
  if (resumidas > 0) {
    console.log(`[CONTEXT] Histórico resumido: ${resumidas} mensagens antigas. Tokens: ${antes} -> ${depois}`);
  } else {
    console.log(`[CONTEXT] Prompt dentro do limite. Tokens: ${antes}`);
  }
  return reqEncolhido;
}

module.exports = { gerenciarContexto };
