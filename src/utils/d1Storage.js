'use strict';
// Atalho para o banco de reserva D1 (Cloudflare, grátis) usado pelo placar de cota.
// Serve para ler/gravar documentos e consultar a tabela em testes (driver em memória).
// Sem NEXIA_D1_TOKEN/NEXIA_D1_ACCOUNT_ID, createD1StorageFromEnv devolve null.
const { createMemoryDriver } = require('../../lib/firebase-lite/d1-backend');

/** Driver de teste em memória (mesma interface do driver D1). */
function createD1Storage({ driver } = {}) {
  const d = driver || createMemoryDriver();
  return {
    driver: d,
    /** Lê um documento pelo caminho (ex.: 'ia_cota/uso'). */
    async doc(path) { return (await d.get([path])).get(path) || null; },
    /** Grava (upsert) um documento com campos simples. */
    async setDoc(path, fields) {
      const atual = await this.doc(path);
      const agora = new Date().toISOString();
      await d.apply([{ type: 'upsert', path, fields, create_time: (atual && atual.create_time) || agora, update_time: agora }]);
      return true;
    },
    /** Consulta crua (para conferir a tabela no teste). */
    async run(paths) { return d.get(paths); },
  };
}

/** Storage do ambiente real (env com NEXIA_D1_TOKEN/NEXIA_D1_ACCOUNT_ID). */
function createD1StorageFromEnv(env = process.env) {
  if (!env.NEXIA_D1_TOKEN || !env.NEXIA_D1_ACCOUNT_ID) return null;
  const { createD1Driver } = require('../../lib/firebase-lite/d1-backend');
  return createD1Storage({ driver: createD1Driver({ token: env.NEXIA_D1_TOKEN, accountId: env.NEXIA_D1_ACCOUNT_ID }) });
}

module.exports = { createD1Storage, createD1StorageFromEnv };
