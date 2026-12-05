'use strict';
// Kernex Finance (dono 03/12: "Tudooo deve ser automaticamente"): rotina para cada pessoa, sem abrir o app.
// Contas fixas do mês, bancos (Meu Pluggy, se ligado) e investimentos pela cotação. Sem credencial do banco, pula.
// KF_FORCAR=1 (GitHub Actions, 4x por dia): roda mesmo se já rodou hoje, para buscar o banco de novo (nada duplica).
const p = require('../netlify/functions/prumo');

async function rodar(deps = {}) {
  const temFb = !!(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || process.env.FIREBASE_SERVICE_ACCOUNT || deps.db);
  if (!temFb) { console.log('sem credencial do banco, pulei'); return { status: 'sem_banco', pessoas: 0 }; }
  const db = deps.db ? deps.db() : p.deps.db();
  const forcar = deps.forcar != null ? !!deps.forcar : process.env.KF_FORCAR === '1';
  const snap = await db.collection('prumo_users').get();
  let ok = 0; let falhas = 0; let bancosOk = 0; let bancosErro = 0; let novos = 0;
  for (const d of (snap && snap.docs) || []) {
    try {
      const [st, r] = await p.agir(d.id, { acao: 'rotina_automatica', ...(forcar ? { forcar: true } : {}) });
      if (st === 200) ok++; else falhas++;
      if (r && r.bancos) { if (r.bancos.ok) { bancosOk++; novos += Number(r.bancos.novos) || 0; } else bancosErro++; }
    } catch (e) { falhas++; console.warn('rotina falhou para uma pessoa:', e && e.message); }
  }
  console.log(`Rotina automática: ${ok} pessoa(s) atualizada(s), ${falhas} falha(s). Bancos: ${bancosOk} ok (${novos} lançamento(s) novo(s)), ${bancosErro} com erro.`);
  return { status: 'ok', pessoas: ok, falhas, bancos_ok: bancosOk, bancos_erro: bancosErro, novos };
}

if (require.main === module) rodar().then(() => process.exit(0), (e) => { console.error(e && e.message); process.exit(1); });
module.exports = { rodar };
