'use strict';

/**
 * Analisa o consumo de tokens e métricas de execução do Vault.
 * @param {Array} execucoes Lista de objetos de execução do Vault.
 */
function analisarConsumo(execucoes) {
  if (!Array.isArray(execucoes) || execucoes.length === 0) {
    return {
      total: 0,
      medidas: { tokensEntrada: 0, tokensSaida: 0, custoUsd: 0, custoDesconhecido: 0 },
      porIntencao: {},
      latencia: { p50: null, p95: null, max: null },
      desperdicio: { tokensEmFalhas: 0, execucoesFalhas: 0 },
      maiores: [],
      cacheHitRate: null
    };
  }

  const result = {
    total: execucoes.length,
    medidas: { tokensEntrada: 0, tokensSaida: 0, custoUsd: 0, custoDesconhecido: 0 },
    porIntencao: {},
    latencia: { p50: null, p95: null, max: null },
    desperdicio: { tokensEmFalhas: 0, execucoesFalhas: 0 },
    maiores: [],
    cacheHitRate: null
  };

  const duracoes = [];
  let cachedCount = 0;
  let totalComCache = 0;

  for (const x of execucoes) {
    const u = x.usage || {};
    const input = u.input_tokens || 0;
    const output = u.output_tokens || 0;

    result.medidas.tokensEntrada += input;
    result.medidas.tokensSaida += output;
    result.medidas.custoUsd += (u.cost_usd_micros || 0) / 1e6;
    if (u.cost_known === false) result.medidas.custoDesconhecido++;

    const intent = x.intent || 'desconhecido';
    if (!result.porIntencao[intent]) {
      result.porIntencao[intent] = { n: 0, tokens: 0, custoUsd: 0 };
    }
    result.porIntencao[intent].n++;
    result.porIntencao[intent].tokens += (input + output);
    result.porIntencao[intent].custoUsd += (u.cost_usd_micros || 0) / 1e6;

    if (x.status === 'failed') {
      result.desperdicio.execucoesFalhas++;
      result.desperdicio.tokensEmFalhas += (input + output);
    }

    if (x.started_at && x.finished_at) {
      const dur = Date.parse(x.finished_at) - Date.parse(x.started_at);
      if (dur >= 0) duracoes.push(dur);
    }

    result.maiores.push({ id: x.id, intent, tokens: input + output });

    if (x.cached !== undefined) {
      totalComCache++;
      if (x.cached === true) cachedCount++;
    }
  }

  if (duracoes.length > 0) {
    duracoes.sort((a, b) => a - b);
    const getP = (p) => duracoes[Math.min(Math.floor(p * duracoes.length), duracoes.length - 1)];
    result.latencia.p50 = getP(0.5);
    result.latencia.p95 = getP(0.95);
    result.latencia.max = duracoes[duracoes.length - 1];
  }

  result.maiores.sort((a, b) => b.tokens - a.tokens);
  result.maiores = result.maiores.slice(0, 10);

  if (totalComCache > 0) {
    result.cacheHitRate = cachedCount / totalComCache;
  }

  return result;
}

/**
 * Lê exportação JSON e retorna lista de execuções.
 * @param {string} texto
 */
function lerExportacao(texto) {
  try {
    const data = JSON.parse(texto);
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.executions)) return data.executions;
    return [];
  } catch {
    return [];
  }
}

module.exports = { analisarConsumo, lerExportacao };
