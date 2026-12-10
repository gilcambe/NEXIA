'use strict';
// Turma (09/12/2026): disputas entre amigos, feed, academias, busca de personal e aula ao vivo; e as contas
// de Hyrox, idade do corpo, agentes e o catálogo da loja.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const { pathToFileURL } = require('node:url');
const { acoesTurma, placar } = require('../../netlify/functions/body-coach/turma.js');

// Banco de mentira (só o que turma.js usa).
function fakeDb() {
  const dados = {};
  let n = 0;
  const col = (nome) => ({
    doc: (id) => ({
      get: async () => ({ data: () => (dados[`${nome}/${id}`] ? JSON.parse(JSON.stringify(dados[`${nome}/${id}`])) : undefined) }),
      set: async (v, o) => { dados[`${nome}/${id}`] = o && o.merge ? { ...(dados[`${nome}/${id}`] || {}), ...v } : v; },
      collection: (sub) => col(`${nome}/${id}/${sub}`),
    }),
    add: async (v) => { const id = `id${++n}`; dados[`${nome}/${id}`] = v; return { id }; },
    where: (campo, _op, valor) => ({
      limit: () => ({
        get: async () => ({ docs: Object.entries(dados).filter(([k, v]) => k.startsWith(`${nome}/`) && k.split('/').length === nome.split('/').length + 1 && v[campo] === valor).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }),
      }),
    }),
  });
  return { collection: col, dados };
}

test('disputa: criar, entrar, postar, placar de dias e palmas', async () => {
  const db = fakeDb();
  const [s1, c] = await acoesTurma({ acao: 'grupo_criar', nomeGrupo: 'Galera', nome: 'Ana' }, 'ana', db, null);
  assert.equal(s1, 200);
  const codigo = c.codigo;
  assert.equal((await acoesTurma({ acao: 'grupo_ver', codigo }, 'bia', db, null))[0], 403, 'quem não entrou não vê');
  assert.equal((await acoesTurma({ acao: 'grupo_entrar', codigo, nome: 'Bia' }, 'bia', db, null))[0], 200);
  const [, p1] = await acoesTurma({ acao: 'grupo_postar', tipo: 'corrida', titulo: 'Corrida', minutos: 30, km: 5, kcal: 300 }, 'ana', db, null);
  assert.equal(p1.postados, 1);
  await acoesTurma({ acao: 'grupo_postar', tipo: 'treino', minutos: 50 }, 'ana', db, null); // mesmo dia: não soma ponto
  await acoesTurma({ acao: 'grupo_postar', tipo: 'xyz', minutos: 20 }, 'bia', db, null);
  const [, g] = await acoesTurma({ acao: 'grupo_ver', codigo }, 'bia', db, null);
  assert.equal(g.placar[0].uid, 'ana');
  assert.equal(g.placar[0].pontos, 1, '1 ponto por dia, não por post');
  assert.equal(g.placar[0].minutos, 80);
  assert.equal(g.atividades.length, 3);
  assert.equal(g.atividades.find((a) => a.uid === 'bia').tipo, 'treino', 'tipo inválido vira treino');
  const id = g.atividades.find((a) => a.uid === 'ana').id;
  const [, pal] = await acoesTurma({ acao: 'grupo_palmas', id }, 'bia', db, null);
  assert.deepEqual(pal, { palmas: 1, dei: true });
  const [, pal2] = await acoesTurma({ acao: 'grupo_palmas', id }, 'bia', db, null);
  assert.equal(pal2.palmas, 0, 'segundo toque tira a palma');
  assert.equal((await acoesTurma({ acao: 'grupo_palmas', id }, 'intruso', db, null))[0], 403);
  const [, meus] = await acoesTurma({ acao: 'grupo_meus' }, 'bia', db, null);
  assert.equal(meus.grupos.length, 1);
  await acoesTurma({ acao: 'grupo_sair', codigo }, 'bia', db, null);
  assert.equal((await acoesTurma({ acao: 'grupo_meus' }, 'bia', db, null))[1].grupos.length, 0);
});

test('disputa: foto grande demais é recusada e temporada vencida registra o campeão', async () => {
  const db = fakeDb();
  const [, { codigo }] = await acoesTurma({ acao: 'grupo_criar', nome: 'Ana' }, 'ana', db, null);
  assert.equal((await acoesTurma({ acao: 'grupo_postar', foto: `data:image/jpeg;base64,${'A'.repeat(200000)}` }, 'ana', db, null))[0], 400);
  await acoesTurma({ acao: 'grupo_postar', minutos: 10 }, 'ana', db, null);
  const k = `bc_grupos/${codigo}`;
  db.dados[k].temporada = { n: 1, inicio: 0, fim: Date.now() - 1000 };
  for (const [chave, v] of Object.entries(db.dados)) if (chave.startsWith('bc_grupo_ativ/')) v.em = Date.now() - 5000;
  const [, g] = await acoesTurma({ acao: 'grupo_ver', codigo }, 'ana', db, null);
  assert.equal(g.temporada.n, 2);
  assert.equal(g.campeoes[0].uid, 'ana');
});

test('placar: desempate por minutos e quem não postou aparece com zero', () => {
  const g = { membros: { a: { nome: 'A' }, b: { nome: 'B' }, c: { nome: 'C' } }, temporada: { inicio: 0, fim: Infinity } };
  const l = placar(g, [
    { uid: 'a', dia: '2026-12-01', minutos: 30, em: 1 }, { uid: 'b', dia: '2026-12-01', minutos: 60, em: 1 },
  ]);
  assert.deepEqual(l.map((x) => x.uid), ['b', 'a', 'c']);
  assert.equal(l[2].pontos, 0);
});

test('academia: nota, preço e horário cheio', async () => {
  const db = fakeDb();
  await acoesTurma({ acao: 'academia_avaliar', id: 'node/123', nome: 'Smart', nota: 5, preco: 1, cheio: [18, 19, 99] }, 'u1', db, null);
  await acoesTurma({ acao: 'academia_avaliar', id: 'node/123', nota: 3, preco: 3, cheio: [18] }, 'u2', db, null);
  const [, r] = await acoesTurma({ acao: 'academia_ver', ids: ['node/123', 'node/9'] }, 'u1', db, null);
  assert.deepEqual(r.academias.node_123, { media: 4, votos: 2, preco: 2, cheio: [18, 19], minha: 5 });
  assert.equal(r.academias.node_9, undefined);
});

test('personal: só aparece quem escolheu, filtra cidade e especialidade, online entra em qualquer cidade', async () => {
  const db = fakeDb();
  await db.collection('bc_diretorio').doc('c1').set({ papel: 'coach', codigo: 'LU1', nome: 'Luana', buscavel: true, cidade: 'Recife', especialidades: ['Hyrox', 'Emagrecimento'] });
  await db.collection('bc_diretorio').doc('c2').set({ papel: 'coach', codigo: 'JO2', nome: 'João', buscavel: false, cidade: 'Recife' });
  await db.collection('bc_diretorio').doc('c3').set({ papel: 'coach', codigo: 'MA3', nome: 'Maria', buscavel: true, cidade: 'São Paulo', atendeOnline: true, especialidades: ['Corrida'] });
  const r = async (cidade, especialidade) => (await acoesTurma({ acao: 'personais_buscar', cidade, especialidade }, 'x', db, null))[1].personais.map((p) => p.nome).sort();
  assert.deepEqual(await r('recife', ''), ['Luana', 'Maria']);
  assert.deepEqual(await r('recife', 'hyrox'), ['Luana']);
  assert.deepEqual(await r('', 'corrida'), ['Maria']);
});

test('aula ao vivo: só coach, manda o link para cada aluno', async () => {
  const db = fakeDb();
  await db.collection('bc_diretorio').doc('a1').set({ coachUid: 'co' });
  await db.collection('bc_diretorio').doc('a2').set({ coachUid: 'co' });
  assert.equal((await acoesTurma({ acao: 'aula_criar' }, 'a1', db, { papel: 'aluno' }))[0], 403);
  const [s, r] = await acoesTurma({ acao: 'aula_criar', titulo: 'Funcional' }, 'co', db, { papel: 'coach', nome: 'Luana' });
  assert.equal(s, 200);
  assert.match(r.link, /^https:\/\/meet\.jit\.si\/BodyCoach-[A-Z0-9]{12}$/);
  assert.equal(r.avisados, 2);
  const msgs = Object.entries(db.dados).filter(([k]) => k.includes('/mensagens/'));
  assert.equal(msgs.length, 2);
  assert.ok(msgs[0][1].texto.includes(r.link));
});

async function carregar(arquivos) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-turma-'));
  const SRC = path.join(__dirname, '../../apps/body-coach/src/lib');
  for (const f of arquivos) {
    const out = ts.transpileModule(fs.readFileSync(path.join(SRC, f), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
      .replace(/from '\.\/(?:ferramentas\/)?(\w+)'/g, "from './$1.mjs'");
    fs.writeFileSync(path.join(dir, `${path.basename(f, '.ts')}.mjs`), out);
  }
  return (nome) => import(pathToFileURL(path.join(dir, `${nome}.mjs`)).href);
}

test('hyrox: 16 trechos e resumo do simulado', async () => {
  const m = await (await carregar(['ferramentas/hyrox.ts']))('hyrox');
  assert.equal(m.TRECHOS.length, 16);
  const parciais = Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? 300 : i === 7 ? 400 : 200));
  const r = m.resumirSimulado(parciais);
  assert.equal(r.total, 8 * 300 + 7 * 200 + 400);
  assert.equal(r.pior, 'Burpee Broad Jump');
  assert.equal(m.fmt(3725), '1:02:05');
});

test('idade do corpo: hábitos bons rejuvenescem, ruins envelhecem, e mostra o que mais ajuda', async () => {
  const { idadeDoCorpo, gorduraPeloImc } = await (await carregar(['idadeCorpo.ts']))('idadeCorpo');
  const bom = idadeDoCorpo({ idade: 40, sexo: 'M', gordura: 12, cinturaCm: 80, alturaCm: 180, fcRepouso: 52, sonoH: 8, treinosSemana: 5 });
  assert.ok(bom.idade < 40, `bom = ${bom.idade}`);
  const ruim = idadeDoCorpo({ idade: 40, sexo: 'M', gordura: 30, cinturaCm: 105, alturaCm: 175, fcRepouso: 80, sonoH: 5, treinosSemana: 0 });
  assert.ok(ruim.idade > 45, `ruim = ${ruim.idade}`);
  assert.equal(ruim.alavancas.length, 3);
  assert.ok(ruim.alavancas[0].anos >= ruim.alavancas[1].anos);
  assert.ok(ruim.idade <= 55, 'no máximo 15 anos a mais');
  assert.equal(idadeDoCorpo({ idade: 30, sexo: 'F' }).idade, 30, 'sem dados = a própria idade');
  assert.ok(gorduraPeloImc(80, 180, 30, 'M') > 10);
});

test('agentes: plano da IA, plano local e carteira só com alunos reais', async () => {
  const imp = await carregar(['superpoderes.ts', 'agentes.ts']);
  const { planoDaIA, planoLocal, carteiraDaIA } = await imp('agentes');
  assert.equal(planoDaIA('nada'), null);
  const p = planoDaIA('{"titulo":"Bora!","passos":[{"hora":"manhã","texto":"Água"},{"hora":"xx","texto":"Treino"}],"alerta":""}');
  assert.equal(p.passos[1].hora, 'tarde');
  const l = planoLocal({ prontidao: 30, kcalFalta: 1000, protFalta: 80, aguaFaltaL: 2, fezCheckin: true });
  assert.match(l.alerta, /pegue leve/);
  assert.ok(l.passos.some((x) => /leve/.test(x.texto)));
  const c = carteiraDaIA('{"resumo":"Semana ok.","prioridades":[{"uid":"a1","nome":"Ana","motivo":"sumiu","mensagem":"Oi!"},{"uid":"inventado","mensagem":"x"}]}', new Set(['a1']));
  assert.equal(c.prioridades.length, 1);
});

test('loja: centenas de produtos, ids únicos e todos com busca', async () => {
  const imp = await carregar(['ferramentas/lojaCatalogo.ts', 'ferramentas/loja.ts']);
  const { PRODUTOS, linkAmazon } = await imp('loja');
  assert.ok(PRODUTOS.length >= 250, `${PRODUTOS.length} produtos`);
  assert.equal(new Set(PRODUTOS.map((p) => p.id)).size, PRODUTOS.length, 'ids repetidos');
  assert.ok(PRODUTOS.every((p) => p.busca && p.nome && p.categoria));
  assert.match(linkAmazon('whey'), /tag=/);
});
