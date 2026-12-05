'use strict';
// Rotina automática (GitHub Actions 4x/dia): com KF_FORCAR roda de novo no mesmo dia; contas fixas não duplicam.
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../../netlify/functions/prumo.js');
const { rodar } = require('../../scripts/kernex-finance-rotina-diaria.js');
const fs = require('node:fs');

function banco() {
  const dados = new Map();
  const col = (caminho) => ({
    doc: (id) => ({ collection: (n) => col(`${caminho}/${id}/${n}`), set: async (v) => { dados.set(`${caminho}/${id}`, v); }, delete: async () => { dados.delete(`${caminho}/${id}`); },
      get: async () => { const v = dados.get(`${caminho}/${id}`); return { exists: !!v, data: () => v }; } }),
    get: async () => ({ docs: [...dados.entries()].filter(([k]) => k.startsWith(caminho + '/') && !k.slice(caminho.length + 1).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }),
  });
  return { collection: col, dados };
}

test('rotina forçada roda duas vezes no mesmo dia sem duplicar contas fixas', async () => {
  const b = banco(); p.deps.db = () => b; p.deps.agora = () => new Date('2026-12-04T12:00:00Z');
  b.dados.set('prumo_users/u1', { nome: 'x' });
  for (const m of ['2026-10-05', '2026-11-05']) b.dados.set(`prumo_users/u1/lancamentos/l${m}`, { data: m, descricao: 'Netflix', estabelecimento: 'Netflix', valor: 39.9, tipo: 'despesa', categoria: 'assinaturas', moeda: 'BRL', perfil: 'pf' });
  const r1 = await rodar({ db: () => b, forcar: true });
  const r2 = await rodar({ db: () => b, forcar: true });
  assert.equal(r1.pessoas, 1); assert.equal(r2.pessoas, 1); assert.equal(r2.falhas, 0);
  const autos = [...b.dados.keys()].filter((k) => /\/lancamentos\/auto-/.test(k));
  assert.ok(autos.length <= 1, 'conta fixa do mês não duplica');
  const cfg = b.dados.get('prumo_users/u1/config/automatico');
  assert.equal(cfg.ultimo_dia, '2026-12-04');
});

test('workflow passa a chave do banco com o nome gravado (CLIEND) e roda 4x por dia', () => {
  const y = fs.readFileSync(require('node:path').join(__dirname, '../../.github/workflows/kf-rotina-automatica.yml'), 'utf8');
  assert.match(y, /PLUGGY_CLIEND_ID: \$\{\{ secrets\.PLUGGY_CLIEND_ID \}\}/);
  assert.match(y, /KF_FORCAR: '1'/);
  assert.match(y, /cron: '10 1,9,15,21 \* \* \*'/);
});
