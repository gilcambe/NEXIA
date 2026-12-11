'use strict';
// 3ª leva do compilado (Body Coach): B43 aula avulsa, B47 vídeo pago, B41 desafio pago, B42 produtos, B45 parcerias,
// B46 empresas, B48 fidelidade, B37 agenda do treino (dias, aviso antes, remarcar e avisar o coach).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { executar } = require('../../netlify/functions/body-coach-chat.js');
const L3 = require('../../netlify/functions/body-coach/leva3.js');
const push = require('../../netlify/functions/body-coach/push.js');

function fakeDb() {
  const dados = {};
  let n = 0;
  const lista = (p) => Object.entries(dados[p] || {}).map(([id, d]) => ({ id, data: () => d }));
  const col = (p) => ({
    doc: (id) => {
      if (id === '') throw new Error('Path must be a non-empty string'); // igual ao Firestore de verdade
      return {
      get: async () => ({ id, exists: !!(dados[p] || {})[id], data: () => (dados[p] || {})[id] }),
      set: async (v, o) => { (dados[p] ||= {})[id] = o && o.merge ? { ...((dados[p] || {})[id] || {}), ...v } : v; },
      delete: async () => { delete (dados[p] || {})[id]; },
      collection: (sub) => col(`${p}/${id}/${sub}`),
    }; },
    add: async (v) => { const id = `m${++n}`; (dados[p] ||= {})[id] = v; return { id }; },
    where: (campo, op, val) => ({ limit: () => ({ get: async () => ({ docs: lista(p).filter((d) => (op === 'array-contains' ? (d.data()[campo] || []).includes(val) : d.data()[campo] === val)) }) }) }),
    orderBy: (campo) => ({ limit: (k) => ({ get: async () => ({ docs: lista(p).sort((a, b) => String(b.data()[campo]).localeCompare(String(a.data()[campo]))).slice(0, k) }) }) }),
  });
  return { collection: col, dados };
}
const PIX = { acao: 'pix_config', tipo: 'cpf', chave: '12345678909', nome: 'Gil Coach', cidade: 'Recife', valor: 150, vencimento: 10 };
async function montar() {
  const db = fakeDb();
  const [, c] = await executar({ acao: 'perfil', papel: 'coach', nome: 'Gil' }, 'coach1', db);
  for (const [id, nome] of [['ana', 'Ana'], ['bob', 'Bob']]) { await executar({ acao: 'perfil', papel: 'aluno', nome }, id, db); await executar({ acao: 'vincular', codigo: c.perfil.codigo }, id, db); }
  await executar({ acao: 'perfil', papel: 'aluno', nome: 'Eva' }, 'eva', db); // sem coach
  await executar(PIX, 'coach1', db);
  return { db, codigo: c.perfil.codigo };
}
const treino = (db, uid, iso) => db.collection('bodycoach_users').doc(uid).collection('workouts').add({ done_at: iso });

test('B43/B47: aula e vídeo exigem link; comprador sem equipe compra, não entra na equipe e só vê o vídeo depois do Pix confirmado', async () => {
  const { db } = await montar();
  assert.equal((await executar({ acao: 'programa_salvar', tipo: 'aula', titulo: 'Treino de 20 min', preco: 19.9 }, 'coach1', db))[0], 400);
  const [s, r] = await executar({ acao: 'programa_salvar', tipo: 'aula', titulo: 'Treino de 20 min', preco: 19.9, video: 'https://youtu.be/abc' }, 'coach1', db);
  assert.equal(s, 200, JSON.stringify(r));
  // a loja pública abre com aula sem ficha (antes: doc('') quebrava e a loja dava 503)
  const [sl, loja] = await require('../../netlify/functions/body-coach/negocio.js').lojaVer({ codigo: db.dados.bc_diretorio.coach1.codigo }, db);
  assert.equal(sl, 200); assert.ok(loja.programas.some((p) => p.id === r.id));
  const [, c] = await executar({ acao: 'compra_criar', programa: r.id }, 'eva', db);
  let [, m] = await executar({ acao: 'compras_minhas' }, 'eva', db);
  assert.equal(m.compras[0].tipo, 'aula'); assert.equal(m.compras[0].video, undefined);
  assert.equal((await executar({ acao: 'compra_confirmar', id: c.compra.id, ok: true }, 'coach1', db))[0], 200);
  [, m] = await executar({ acao: 'compras_minhas' }, 'eva', db);
  assert.equal(m.compras[0].video, 'https://youtu.be/abc');
  assert.ok(!db.dados.bc_diretorio.eva.coachUid, 'aula avulsa não coloca na equipe');
  assert.equal((await executar({ acao: 'programa_salvar', tipo: 'video', titulo: 'Técnica de agachamento', preco: 9, video: 'javascript:alert(1)' }, 'coach1', db))[0], 400);
});

test('B41: desafio pago com meta e prêmio; progresso pelos treinos e o coach marca o prêmio entregue', async () => {
  const { db } = await montar();
  assert.equal((await executar({ acao: 'programa_salvar', tipo: 'desafio', titulo: 'Desafio 30', preco: 30, dias: 30, metaTreinos: 2 }, 'coach1', db))[0], 400); // sem prêmio
  const [, r] = await executar({ acao: 'programa_salvar', tipo: 'desafio', titulo: 'Desafio 30', preco: 30, dias: 30, metaTreinos: 2, premio: '1 mês grátis' }, 'coach1', db);
  const [, loja] = await require('../../netlify/functions/body-coach/negocio.js').lojaVer({ codigo: db.dados.bc_diretorio.coach1.codigo }, db);
  const pub = loja.programas.find((p) => p.id === r.id);
  assert.equal(pub.tipo, 'desafio'); assert.equal(pub.premio, '1 mês grátis'); assert.equal(pub.video, undefined);
  const [, c] = await executar({ acao: 'compra_criar', programa: r.id }, 'ana', db);
  await executar({ acao: 'compra_confirmar', id: c.compra.id, ok: true }, 'coach1', db);
  const agora = Date.now();
  await treino(db, 'ana', new Date(agora + 1000).toISOString());
  await treino(db, 'ana', new Date(agora + 2000).toISOString()); // mesmo dia conta 1
  let [, p] = await executar({ acao: 'desafio_participantes', programa: r.id }, 'coach1', db);
  assert.equal(p.participantes[0].feitos, 1); assert.equal(p.participantes[0].completou, false);
  await treino(db, 'ana', new Date(agora + 86400000 + 5000).toISOString());
  [, p] = await executar({ acao: 'desafio_participantes', programa: r.id }, 'coach1', db);
  assert.equal(p.participantes[0].completou, true);
  await executar({ acao: 'desafio_premio_entregue', compra: c.compra.id }, 'coach1', db);
  [, p] = await executar({ acao: 'desafio_participantes', programa: r.id }, 'coach1', db);
  assert.equal(p.participantes[0].premioEntregue, true);
  assert.equal((await executar({ acao: 'desafio_participantes', programa: r.id }, 'ana', db))[0], 403);
});

test('B42 e B45: produtos do coach e loja parceira aparecem para a aluna; academia indica e a comissão é controlada', async () => {
  const { db, codigo } = await montar();
  await executar({ acao: 'produtos_salvar', produtos: [{ nome: 'Creatina', link: 'https://amzn.to/x' }, { nome: 'Ruim', link: 'http://x' }] }, 'coach1', db);
  const [, loja] = await executar({ acao: 'parceiro_salvar', tipo: 'loja', nome: 'Loja Fit', link: 'https://lojafit.com', oferta: '10% COACH10' }, 'coach1', db);
  assert.ok(loja.codigo);
  const [, v] = await executar({ acao: 'produtos_ver' }, 'ana', db);
  assert.deepEqual(v.produtos.map((p) => p.nome), ['Creatina']); assert.equal(v.parceiros[0].oferta, '10% COACH10');
  assert.deepEqual((await executar({ acao: 'produtos_ver' }, 'eva', db))[1].produtos, []);
  assert.equal((await executar({ acao: 'produtos_salvar', produtos: [] }, 'ana', db))[0], 403);
  const [, ac] = await executar({ acao: 'parceiro_salvar', tipo: 'academia', nome: 'Academia X', comissaoPorAluna: 20 }, 'coach1', db);
  assert.equal((await executar({ acao: 'parceiro_registrar', codigo: ac.codigo }, 'ana', db))[0], 200);
  assert.equal((await executar({ acao: 'parceiro_registrar', codigo: ac.codigo }, 'bob', db))[0], 200);
  assert.equal((await executar({ acao: 'parceiro_registrar', codigo: 'ZZZZZZ' }, 'eva', db))[0], 409);
  let [, l] = await executar({ acao: 'parceiros_listar' }, 'coach1', db);
  const a = l.parceiros.find((x) => x.tipo === 'academia');
  assert.equal(a.indicadas, 2); assert.equal(a.devido, 40);
  await executar({ acao: 'parceiro_pago', id: ac.id, valor: 40 }, 'coach1', db);
  [, l] = await executar({ acao: 'parceiros_listar' }, 'coach1', db);
  assert.equal(l.parceiros.find((x) => x.tipo === 'academia').devido, 0);
  assert.ok(codigo);
});

test('B46: empresa só com alunos da equipe; relatório do mês só com número de treinos', async () => {
  const { db } = await montar();
  const [, e] = await executar({ acao: 'empresa_salvar', nome: 'Empresa Y', alunos: ['ana', 'bob', 'eva'], valorMensal: 900 }, 'coach1', db);
  const [, lst] = await executar({ acao: 'empresas_listar' }, 'coach1', db);
  assert.deepEqual(lst.empresas[0].alunos, ['ana', 'bob']);
  await treino(db, 'ana', '2026-11-03T12:00:00Z'); await treino(db, 'ana', '2026-11-05T12:00:00Z'); await treino(db, 'ana', '2026-11-07T12:00:00Z'); await treino(db, 'ana', '2026-11-09T12:00:00Z');
  await treino(db, 'bob', '2026-11-03T12:00:00Z'); await treino(db, 'bob', '2026-10-03T12:00:00Z');
  const [, r] = await executar({ acao: 'empresa_relatorio', id: e.id, mes: '2026-11' }, 'coach1', db);
  assert.equal(r.ativos, 1); assert.equal(r.media, 2.5);
  assert.match(r.texto, /Ana: 4 treino/); assert.match(r.texto, /Bob: 1 treino/); assert.doesNotMatch(r.texto, /peso|kg/i);
  await executar({ acao: 'empresa_apagar', id: e.id }, 'coach1', db);
  assert.equal((await executar({ acao: 'empresas_listar' }, 'coach1', db))[1].empresas.length, 0);
});

test('B48: fidelidade conta meses pagos seguidos e mostra quanto falta', async () => {
  assert.equal(L3.mesesSeguidos({ '2026-12': { pago: true }, '2026-11': { pago: true }, '2026-10': { pago: true }, '2026-08': { pago: true } }, '2026-12'), 3);
  assert.equal(L3.mesesSeguidos({ '2026-11': { pago: true }, '2026-10': { pago: true } }, '2026-12'), 2); // dezembro ainda não pago
  const f = L3.fidelidade({ meses: 3, bonus: 'Avaliação grátis' }, { '2026-12': { pago: true }, '2026-11': { pago: true }, '2026-10': { pago: true } }, '2026-12');
  assert.equal(f.ganhou, true); assert.equal(f.faltam, 3);
  const { db } = await montar();
  assert.equal((await executar({ acao: 'fidelidade_salvar', meses: 1, bonus: 'x' }, 'coach1', db))[0], 400);
  await executar({ acao: 'fidelidade_salvar', meses: 6, bonus: 'Avaliação grátis' }, 'coach1', db);
  const [, a] = await executar({ acao: 'fidelidade_ver' }, 'ana', db);
  assert.equal(a.fidelidade.meses, 6); assert.equal(a.fidelidade.faltam, 6);
  const [, c] = await executar({ acao: 'fidelidade_ver' }, 'coach1', db);
  assert.equal(c.alunos.length, 2);
});

test('B37: dias e aviso antes; às 22:00 quem faltou é remarcado para amanhã e o coach recebe aviso', async () => {
  const p = push.prefsLimpas({ treino: { ativo: true, hora: '07:00', antes: 60, dias: [1, 3, 9], remarcar: true } });
  assert.deepEqual(p.treino.dias, [1, 3]); assert.equal(push.horaAviso(p.treino), '06:00');
  assert.ok(push.horariosDe(p).includes('06:00'));
  assert.equal(push.horaAviso({ hora: '00:30', antes: 60 }), '23:30');
  assert.deepEqual(push.prefsLimpas({ treino: { ativo: true } }).treino.dias, [0, 1, 2, 3, 4, 5, 6]);
  const { db } = await montar();
  // quarta-feira 22:00 em Brasília = quinta 01:00 UTC
  const t = Date.parse('2026-12-10T01:00:00Z');
  await db.collection('bc_push').doc('ana').set({ prefs: { treino: { ativo: true, hora: '19:00', dias: [3], remarcar: true } }, treinoRemarcar: true, subs: [] });
  await db.collection('bc_push').doc('bob').set({ prefs: { treino: { ativo: true, hora: '19:00', dias: [3], remarcar: true } }, treinoRemarcar: true, subs: [] });
  await db.collection('bc_diretorio').doc('bob').set({ ultimoTreino: Date.parse('2026-12-09T20:00:00Z') }, { merge: true }); // bob treinou
  const { remarcarFaltas } = require('../../netlify/functions/body-coach/lembretes.js');
  assert.equal(await remarcarFaltas(db, t), 1);
  assert.equal(db.dados.bc_push.ana.remarcadoPara, '2026-12-10');
  assert.equal(await remarcarFaltas(db, t), 0, 'não remarca duas vezes no mesmo dia');
});

test('telas: Parcerias no coach, produtos no fim do treino, agenda nos avisos e tipos de venda', () => {
  const src = path.join(__dirname, '../../apps/body-coach/src');
  const ler = (f) => fs.readFileSync(path.join(src, f), 'utf8');
  assert.match(ler('router/config.tsx'), /coach\/parcerias/);
  assert.match(ler('pages/coach/Financeiro.tsx'), /link-parcerias/);
  assert.match(ler('pages/workout/page.tsx'), /<ProdutosFimTreino \/>/);
  assert.match(ler('pages/avisos/page.tsx'), /AgendaTreino/);
  assert.match(ler('pages/coach/Programas.tsx'), /tipo-venda/);
  assert.match(ler('pages/loja/page.tsx'), /desafio-progresso/);
  assert.match(ler('pages/chat/Convite.tsx'), /bc_parceiro/);
  // outra conta no mesmo aparelho não herda o papel da anterior
  assert.match(ler('components/feature/AuthContext.tsx'), /bc_papel_uid/);
  // navegador do Instagram/Facebook: aviso para abrir no navegador (o Google bloqueia o login lá dentro)
  assert.match(ler('pages/auth/page.tsx'), /aviso-navegador-interno/);
  // volta do login por redirecionamento: a tela de entrar leva para dentro do app
  assert.match(ler('pages/auth/page.tsx'), /!loading && user && !agindo\.current/);
  assert.match(ler('lib/navegadorInterno.ts'), /Instagram/);
  assert.match(ler('lib/navegadorInterno.ts'), /FBAN/);
  // aula e vídeo não mostram "semanas"
  assert.match(ler('pages/coach/Programas.tsx'), /p\.tipo === 'aula' \|\| p\.tipo === 'video' \? ''/);
});

test('perfil do personal para o aluno: foto, bio, cidade, especialidades e loja; sem Pix nem e-mail', async () => {
  const { db } = await montar();
  db.dados.bc_diretorio.coach1.foto = 'data:image/png;base64,AAA';
  const [sm] = await executar({ acao: 'marca_salvar', nome: 'Gil Personal', cor: 'laranja', bio: 'Personal há 8 anos', cidade: 'Recife', especialidades: ['Emagrecimento', 'Força'], atendeOnline: true, whats: '(81) 99999-0000' }, 'coach1', db);
  assert.equal(sm, 200);
  await executar({ acao: 'programa_salvar', tipo: 'aula', titulo: 'Aula 1', preco: 10, video: 'https://youtu.be/x' }, 'coach1', db);
  const [s1, r] = await executar({ acao: 'meu_personal' }, 'ana', db);
  assert.equal(s1, 200);
  assert.equal(r.personal.nome, 'Gil Personal');
  assert.equal(r.personal.foto, 'data:image/png;base64,AAA');
  assert.equal(r.personal.bio, 'Personal há 8 anos');
  assert.equal(r.personal.cidade, 'Recife');
  assert.deepEqual(r.personal.especialidades, ['Emagrecimento', 'Força']);
  assert.equal(r.personal.alunos, 2); assert.equal(r.personal.programas, 1); assert.ok(r.personal.codigo);
  assert.equal(r.personal.whats, '81999990000');
  assert.ok(!JSON.stringify(r).includes('12345678909'), 'não manda a chave Pix');
  assert.equal((await executar({ acao: 'meu_personal' }, 'eva', db))[1].personal, null, 'sem personal');
  assert.equal((await executar({ acao: 'meu_personal' }, 'coach1', db))[1].personal, null, 'coach não vê');
  const home = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/pages/home/page.tsx'), 'utf8');
  assert.match(home, /<MeuPersonal \/>/);
});
