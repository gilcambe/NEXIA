'use strict';
const cache = require('../../../nexia-ai/model-router/cache');
const cacheSemantico = require('../../../nexia-ai/model-router/cache-semantico');
const { getUso } = require('../../../nexia-ai/model-router/cota');

async function buscar(env, deps = {}) {
  const getCache = deps.getCache || (() => cache.getSharedCache());
  const getCacheSemantico = deps.getCacheSemantico || (() => cacheSemantico.getCacheSemantico());
  
  return {
    cache: getCache().stats(),
    semantico: getCacheSemantico().stats(),
    usoHoje: await getUso(env)
  };
}

module.exports = { buscar };
