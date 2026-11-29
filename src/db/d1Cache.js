'use strict';

const { createHash } = require('node:crypto');

/**
 * Chave de cache = sha256 do que foi pedido (system + mensagens).
 * O módulo continua exportando createHash para o router usar a mesma fórmula.
 */
function gerarChave(req) {
  const normalizar = t => String(t == null ? '' : typeof t === 'string' ? t : JSON.stringify(t)).replace(/\s+/g, ' ').trim().toLowerCase();
  const msgs = ((req && req.messages) || []).map(m => ({ role: m && m.role, content: normalizar(m && m.content) }));
  return createHash('sha256').update(JSON.stringify({ system: normalizar(req && req.system), messages: msgs })).digest('hex');
}

/** Cache no D1 para respostas sem ferramentas. */
async function createD1Cache({ d1, tableName = 'router_cache', ttlDays = 7 } = {}) {
  if (!d1) throw new Error('D1 database required');

  // Cria a tabela se não existir
  await d1.prepare(`CREATE TABLE IF NOT EXISTS ${tableName} (chave TEXT PRIMARY KEY, valor TEXT, expires_at TEXT)`).run();

  return {
    async get(k) {
      const now = new Date();
      const result = await d1.prepare(`SELECT valor FROM ${tableName} WHERE chave = ? AND expires_at > ?`).bind(k, now.toISOString()).first();
      return result ? (typeof result.valor === 'string' ? JSON.parse(result.valor) : result.valor) : undefined;
    },
    async set(k, valor) {
      const expiresAt = new Date(Date.now() + ttlDays * 24 * 3600e3).toISOString();
      await d1.prepare(`INSERT OR REPLACE INTO ${tableName} (chave, valor, expires_at) VALUES (?, ?, ?)`).bind(k, JSON.stringify(valor), expiresAt).run();
    }
  };
}

module.exports = { createD1Cache, gerarChave };
