'use strict';
// Cache permanente no Cloudflare D1 para o router (mesma ligação de cota.js).
// Arquivo CommonJS (require/module.exports), como o resto do projeto Node.
const TABELA = 'router_cache'; // nome da tabela no D1
const TTL_MS = 7 * 24 * 3600e3; // 7 dias

function driverD1(env = process.env) {
  if (!env.NEXIA_D1_TOKEN || !env.NEXIA_D1_ACCOUNT_ID) return null;
  const { createD1Driver } = require('../../lib/firebase-lite/d1-backend');
  return createD1Driver({ token: env.NEXIA_D1_TOKEN, accountId: env.NEXIA_D1_ACCOUNT_ID, databaseName: 'nexia-cortex' });
}

let tabelaPronta = null;
async function garantirTabela(d) {
  if (!tabelaPronta) {
    tabelaPronta = d.apply([{ type: 'create_table', sql: `CREATE TABLE IF NOT EXISTS ${TABELA} (chave TEXT PRIMARY KEY, valor TEXT, expires_at INTEGER)` }])
      .catch(e => { tabelaPronta = null; throw e; });
  }
  await tabelaPronta;
}

/** Remove as linhas vencidas (TTL). Falha não derruba a leitura. */
async function limparVencidos(d, env = process.env) {
  await d.apply([{ type: 'delete_expired', sql: `DELETE FROM ${TABELA} WHERE expires_at <= ${Date.now()}` }]);
}

async function lerCache(chave, env = process.env) {
  try {
    const d = driverD1(env);
    if (!d) return null;
    await garantirTabela(d);
    await limparVencidos(d, env);
    const doc = (await d.get([`${TABELA}/${chave}`])).get(`${TABELA}/${chave}`);
    if (!doc || !doc.fields) return null;
    const exp = Number(doc.fields.expires_at && doc.fields.expires_at.integerValue);
    if (!exp || exp < Date.now()) return null;
    const v = doc.fields.valor && doc.fields.valor.stringValue;
    return v ? JSON.parse(v) : null;
  } catch (e) { console.warn('[d1Cache] falha ao ler:', e && e.message); return null; }
}

async function gravarCache(chave, valor, env = process.env, ttlMs = TTL_MS) {
  try {
    const d = driverD1(env);
    if (!d) return false;
    await garantirTabela(d);
    const agora = new Date().toISOString();
    const exp = Date.now() + ttlMs;
    const fields = { valor: { stringValue: JSON.stringify(valor) }, expires_at: { integerValue: String(exp) }, create_time: { timestampValue: agora }, update_time: { timestampValue: agora } };
    await d.apply([{ type: 'upsert', path: `${TABELA}/${chave}`, fields, create_time: agora, update_time: agora }]);
    return true;
  } catch (e) { console.warn('[d1Cache] falha ao gravar:', e && e.message); return false; }
}

module.exports = { TABELA, TTL_MS, driverD1, garantirTabela, limparVencidos, lerCache, gravarCache };
