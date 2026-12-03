'use strict';
// Dono 03/12: "não tem opção de mandar os prints dos investimentos... nada está sendo atualizado".
// Regras: print de corretora vai para a Carteira (botão no Patrimônio, + Lançar e Compartilhar); o Patrimônio usa o
// valor do dia (cotação/CDI) e grava o histórico sozinho; nunca diz "atualizado sozinho" sem cotação de verdade.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ler = (f) => fs.readFileSync(path.join(__dirname, '../../prumo', f), 'utf8');

function banco() {
  const dados = new Map();
  const filhos = (c) => [...dados.entries()].filter(([k]) => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'));
  const col = (c) => ({
    path: c,
    doc: (id) => ({ set: async (v) => { dados.set(`${c}/${id}`, v); }, delete: async () => { dados.delete(`${c}/${id}`); },
      get: async () => ({ exists: dados.has(`${c}/${id}`), data: () => dados.get(`${c}/${id}`) }), collection: (n) => col(`${c}/${id}/${n}`) }),
    get: async () => ({ docs: filhos(c).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }),
    where: () => col(c), orderBy: () => col(c), limit: () => col(c),
  });
  return { dados, db: { collection: col } };
}

test('IA1: print de corretora/investimentos vai para a Carteira', () => {
  const t = require('../../netlify/functions/prumo-lib/tipo.js');
  assert.deepEqual(t.DESTINO.investimentos, { aba: 'carteira', modo: 'carteira', nome: 'investimentos' });
  assert.match(t.TIPO_DOC, /"investimentos"/);
  const app = ler('app.js');
  assert.match(app, /carteira: '#arq'/, 'LEITOR entrega à Carteira');
  assert.match(app, /\['investimentos', 'Investimentos[^\]]*'carteira', '#arq'\]/, 'Compartilhar tem a opção Investimentos');
});

test('IA2: Patrimônio tem o botão de prints e a Carteira aceita arquivos vindos de fora', () => {
  const pt = ler('patrimonio.js');
  assert.match(pt, /id="kp-prints"/); assert.match(pt, /id="kp-arq"/);
  assert.match(pt, /MB\.deixarPendente\('carteira', 'carteira'/);
  assert.match(ler('carteira.js'), /arq\.onchange = async \(ev\)/);
  assert.match(ler('carteira.js'), /ev\.target\.files/);
});

test('IA3: Patrimônio usa a cotação do dia, grava histórico sozinho e pede print novo depois de 30 dias', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco();
  p.deps.db = () => b.db;
  p.deps.agora = () => new Date('2026-12-03T15:00:00Z');
  p.deps.fetch = async () => { throw new Error('sem rede no teste'); };
  const s = await p.agir('u1', { acao: 'carteira_salvar', nome: 'Petrobras PN', tipo: 'acoes', ticker: 'PETR4', quantidade: 10, valor: 300, data_valor: '2026-11-01' });
  assert.equal(s[0], 200);
  await b.db.collection('prumo_users').doc('u1').collection('cotacoes').doc('PETR4').set({ preco: 35, fonte: 'guardada', data_hora: '2026-12-03T14:00:00Z' });
  const r = await p.agir('u1', { acao: 'patrimonio_resumo' });
  assert.equal(r[0], 200);
  const acoes = r[1].composicao.find((x) => x.id === 'acoes_fiis');
  assert.equal(acoes.valor, 350, '10 cotas × R$ 35');
  assert.equal(r[1].atualizacao.automatica, true);
  assert.equal(r[1].atualizacao.desde_print, 50);
  assert.equal(r[1].atualizacao.pedir_print, true);
  const foto = b.dados.get('prumo_users/u1/historico/2026-12-03');
  assert.equal(foto.total, 350); assert.equal(foto.origem, 'cotacoes');
  delete p.deps.fetch;
});

test('IA4: sem código nem quantidade não finge atualização automática', async () => {
  const p = require('../../netlify/functions/prumo.js');
  const b = banco();
  p.deps.db = () => b.db;
  p.deps.agora = () => new Date('2026-12-03T15:00:00Z');
  p.deps.fetch = async () => { throw new Error('sem rede no teste'); };
  await p.agir('u2', { acao: 'carteira_salvar', nome: 'Previdência XP', tipo: 'previdencia', valor: 1000, data_valor: '2026-12-01' });
  const r = await p.agir('u2', { acao: 'patrimonio_resumo' });
  assert.equal(r[1].atualizacao.automatica, false);
  assert.equal(r[1].atualizacao.pedir_print, false);
  assert.equal(r[1].composicao.find((x) => x.id === 'previdencia').valor, 1000);
  delete p.deps.fetch;
});
