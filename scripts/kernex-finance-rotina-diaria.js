'use strict';
// Kernex Finance (dono 03/12: "Tudooo deve ser automaticamente"): rotina do dia para cada pessoa, sem abrir o app.
// Contas fixas do mês, bancos (Meu Pluggy, se ligado) e investimentos pela cotação. Sem credencial do banco, pula.
const p = require('../netlify/functions/prumo');

async function rodar(deps = {}) {
  const temFb = !!(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || process.env.FIREBASE_SERVICE_ACCOUNT || deps.db);
  if (!temFb) { console.log('sem credencial do banco, pulei'); return { status: 'sem_banco', pessoas: 0 }; }
  const db = deps.db ? deps.db() : p.deps.db();
  const snap = await db.collection('prumo_users').get();
  let ok = 0; let falhas = 0;
  for (const d of (snap && snap.docs) || []) {
    try { const [st] = await p.agir(d.id, { acao: 'rotina_automatica' }); if (st === 200) ok++; else falhas++; }
    catch (e) { falhas++; console.warn('rotina falhou para uma pessoa:', e && e.message); }
  }
  console.log(`Rotina automática: ${ok} pessoa(s) atualizada(s), ${falhas} falha(s).`);
  return { status: 'ok', pessoas: ok, falhas };
}

if (require.main === module) rodar().then(() => process.exit(0), (e) => { console.error(e && e.message); process.exit(1); });
module.exports = { rodar };
