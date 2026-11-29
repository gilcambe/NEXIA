'use strict';
const { getSharedCache } = require('../../../nexia-ai/model-router/cache');
const { getCacheSemantico } = require('../../../nexia-ai/model-router/cache-semantico');
const { getUso } = require('../../../nexia-ai/model-router/cota');

async function buscar(env = process.env, o = {}) {
  const { carregarCacheDoD1 } = require('../../../nexia-ai/model-router/cache');
  const { carregarSemanticoDoD1 } = require('../../../nexia-ai/model-router/cache-semantico');
  const { carregarUsoDoD1 } = require('../../../nexia-ai/model-router/cota');

  const ok = await carregarCacheDoD1(env, o) && await carregarSemanticoDoD1(env, o) && await carregarUsoDoD1(env, o);
  if (!ok) return { configurado: false };

  const cache = getSharedCache();
  const semantico = getCacheSemantico();
  const uso = getUso();
  
  const hoje = o.hoje || new Date().toISOString().slice(0, 10);
  const doDia = uso.doDia(hoje);
  const usoHoje = Object.entries(doDia).map(([provedor, v]) => ({
    provedor, pedidos: v.requests, tokens: v.tokens, semCota: v.errors
  }));
  const totalHoje = usoHoje.reduce((acc, curr) => ({ 
    pedidos: acc.pedidos + curr.pedidos, tokens: acc.tokens + curr.tokens 
  }), { pedidos: 0, tokens: 0 });

  return {
    configurado: true,
    cache: { guardadas: cache.size, acertos: cache.stats().hits, economiaTokens: cache.stats().economiaTokens },
    semantico: { guardadas: semantico.stats().tamanho, acertos: semantico.stats().acertos },
    usoHoje,
    totalHoje
  };
}

module.exports = { buscar };
