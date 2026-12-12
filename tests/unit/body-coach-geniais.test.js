'use strict';
// Ideias geniais (10/12/2026): previsão de desistência, chamada do coach, gêmeo digital, fantasma da corrida,
// coach no fone, desafio da cidade, loja com afiliado e as tarefas novas da IA (clone do coach e antes/depois).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const { pathToFileURL } = require('node:url');
const { acoesTurma, rankingCidade, chaveCidade } = require('../../netlify/functions/body-coach/turma.js');

const LIB = path.join(__dirname, '../../apps/body-coach/src/lib');
async function carregar(arquivo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-geniais-'));
  const out = ts.transpileModule(fs.readFileSync(path.join(LIB, arquivo), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const f = path.join(dir, 'm.mjs');
  fs.writeFileSync(f, out);
  return import(pathToFileURL(f).href);
}

function fakeDb() {
  const dados = {};
  let n = 0;
  const col = (nome) => ({
    doc: (id) => ({
      get: async () => ({ data: () => (dados[`${nome}/${id}`] ? JSON.parse(JSON.stringify(dados[`${nome}/${id}`])) : undefined) }),
      set: async (v, o) => { dados[`${nome}/${id}`] = o && o.merge ? { ...(dados[`${nome}/${id}`] || {}), ...v } : v; },
    }),
    add: async (v) => { const id = `id${++n}`; dados[`${nome}/${id}`] = v; return { id }; },
  });
  return { collection: col, dados };
}

const aluno = (x) => ({ uid: 'u', nome: 'Ana', foto: '', ultimoTreino: null, treinouHoje: false, diasSemTreinar: 1, treinosSemana: 3, refeicoesHoje: 2, temFicha: true, temDieta: true, pago: true, avisou: false, anamnese: 'ok', ...x });

test('previsão de desistência: sumido, sem ficha e sem pagar é risco alto; quem treinou hoje é baixo', async () => {
  const g = await carregar('geniais.ts');
  const r = g.riscoDesistir(aluno({ diasSemTreinar: 8, treinosSemana: 0, temFicha: false, pago: false }));
  assert.equal(r.nivel, 'alto');
  assert.ok(r.motivos.includes('8 dias sem treinar') && r.motivos.includes('mensalidade em aberto'));
  assert.equal(g.riscoDesistir(aluno({ treinouHoje: true, diasSemTreinar: 0 })).nivel, 'baixo');
  // parceiro não paga a este coach: não conta mensalidade
  assert.ok(!g.riscoDesistir(aluno({ pago: false, vinculo: 'parceiro' })).motivos.includes('mensalidade em aberto'));
  assert.ok(!g.riscoDesistir(aluno({ pago: false }), false).motivos.includes('mensalidade em aberto'), 'coach sem cobrança');
});

test('chamada do coach: só depois de 3 dias e uma vez por dia; recado usa o primeiro nome', async () => {
  const g = await carregar('geniais.ts');
  assert.equal(g.deveLigar(2, false), false);
  assert.equal(g.deveLigar(3, false), true);
  assert.equal(g.deveLigar(5, true), false);
  assert.equal(g.deveLigar(null, false), false);
  const f = g.fraseChamada('Gildivan Bezerra', 9, 'Luana Souza');
  assert.match(f, /^Oi, Gildivan!/);
  assert.match(f, /recado de Luana/);
  assert.match(f, /9 dias/);
});

test('gêmeo digital: dormir pouco perde músculo; treinar e cortar açúcar emagrece mais', async () => {
  const g = await carregar('geniais.ts');
  const base = { kg: 90, gordura: 28, sexo: 'M' };
  const bom = g.simularGemeo(base, { sonoH: 8, treinosSemana: 4, deficitKcal: 400, semAcucar: true, passos: 9000 }, 12);
  const ruim = g.simularGemeo(base, { sonoH: 5.5, treinosSemana: 0, deficitKcal: 400, semAcucar: false, passos: 4000 }, 12);
  assert.ok(bom.kg < ruim.kg, 'hábitos bons emagrecem mais');
  assert.ok(bom.gordura < ruim.gordura, 'e baixam mais a gordura');
  assert.ok(ruim.massaMagraKg < 0 && bom.massaMagraKg > ruim.massaMagraKg, 'sono ruim e sem treino perdem músculo');
  assert.equal(ruim.energia, 'baixa');
  assert.equal(bom.energia, 'alta');
  assert.ok(ruim.textos.some((t) => /músculo/.test(t)));
  const parado = g.simularGemeo(base, { sonoH: 7, treinosSemana: 0, deficitKcal: 0, semAcucar: false, passos: 5000 }, 12);
  assert.equal(parado.kg, 90, 'sem mudança, o peso fica');
});

test('fantasma: melhor ritmo do mesmo tipo e metros à frente/atrás', async () => {
  const g = await carregar('geniais.ts');
  const treinos = [
    { cardio: [{ tipo: 'Corrida', minutos: 30, km: 5 }] }, // 360 s/km
    { cardio: [{ tipo: 'Corrida', minutos: 25, km: 5 }] }, // 300 s/km (recorde)
    { cardio: [{ tipo: 'Corrida', minutos: 3, km: 0.5 }] }, // curto demais: ignora
    { cardio: [{ tipo: 'Bike', minutos: 30, km: 15 }] },
  ];
  assert.equal(g.melhorRitmo(treinos, 'Corrida'), 300);
  assert.equal(g.melhorRitmo(treinos, 'Caminhada'), null);
  assert.equal(g.vantagemFantasma(1.1, 300, 300), 100);
  assert.equal(g.vantagemFantasma(0.9, 300, 300), -100);
});

test('coach no fone: fala km, ritmo, batimento e o fantasma', async () => {
  const g = await carregar('geniais.ts');
  const f = g.fraseKm(2, 330, { fc: 185, fcMax: 190, fantasmaM: -40 });
  assert.match(f, /2 quilômetros/);
  assert.match(f, /5 minutos e 30 segundos/);
  assert.match(f, /diminua/);
  assert.match(f, /40 metros à frente/);
  assert.match(g.fraseKm(1, 300), /^1 quilômetro\. Ritmo de 5 minutos por/);
});

test('desafio da cidade: pontua 1 por dia ao postar, ranking por cidade e mês, só primeiro nome e inicial', async () => {
  const db = fakeDb();
  assert.equal(chaveCidade('  São Paulo! '), 'sao paulo');
  await acoesTurma({ acao: 'grupo_postar', tipo: 'corrida', titulo: 'Corrida', minutos: 30, cidade: 'São Paulo' }, 'ana', db, { nome: 'Ana Maria Silva' });
  await acoesTurma({ acao: 'grupo_postar', tipo: 'treino', titulo: 'Treino', minutos: 50, cidade: 'sao paulo' }, 'ana', db, { nome: 'Ana Maria Silva' });
  await acoesTurma({ acao: 'grupo_postar', tipo: 'treino', titulo: 'Treino', minutos: 40, cidade: 'Sao Paulo' }, 'bia', db, { nome: 'Bia' });
  const [st, r] = await acoesTurma({ acao: 'cidade_ranking', cidade: 'SÃO PAULO' }, 'bia', db, null);
  assert.equal(st, 200);
  assert.equal(r.total, 2);
  assert.equal(r.top[0].nome, 'Ana S.', 'só primeiro nome + inicial');
  assert.equal(r.top[0].pontos, 1, 'dois treinos no mesmo dia = 1 ponto');
  assert.equal(r.top[0].minutos, 80, 'desempate por minutos: Ana na frente');
  assert.equal(r.minhaPos, 2);
  assert.equal(r.top[1].eu, true);
  assert.equal((await acoesTurma({ acao: 'cidade_ranking', cidade: '' }, 'bia', db, null))[0], 400);
  const [, outra] = await acoesTurma({ acao: 'cidade_ranking', cidade: 'Recife' }, 'bia', db, null);
  assert.equal(outra.total, 0);
  assert.equal(rankingCidade({}, 'x').minhaPos, 0);
});

test('IA: clone do coach e antes/depois são tarefas próprias; antes/depois exige foto', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../netlify/functions/body-coach-ai.js'), 'utf8');
  assert.match(src, /const CLONE = '/);
  assert.match(src, /const ESPELHO = '/);
  assert.match(src, /clone \? CLONE : espelho \? ESPELHO/);
  assert.match(src, /\(aparelho \|\| raiox \|\| espelho\) && !images/);
});

test('rota da conversa encaminha as ações da cidade para turma.js', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../netlify/functions/body-coach-chat.js'), 'utf8');
  assert.match(src, /\^\(grupo\|academia\|personais\|aula\|cidade\)_/);
});

test('dicas do app: uma por dia, pula o que já usou, o que dispensou e o que já viu 2 vezes', async () => {
  const d = await carregar('dicasApp.ts');
  const vazio = { ultimoDia: '', vezes: {}, nunca: [], desligadas: false };
  const primeira = d.proximaDica('aluno', [], vazio, '2026-12-10');
  assert.equal(primeira.id, d.DICAS_ALUNO[0].id);
  assert.equal(d.proximaDica('aluno', [], { ...vazio, ultimoDia: '2026-12-10' }, '2026-12-10'), null, 'uma por dia');
  assert.equal(d.proximaDica('aluno', [], { ...vazio, desligadas: true }, '2026-12-10'), null, 'desligou');
  const usou = d.proximaDica('aluno', ['/ferramentas/contador'], vazio, '2026-12-10');
  assert.notEqual(usou.id, 'camera', 'já abriu a tela: não mostra');
  assert.notEqual(d.proximaDica('aluno', [], { ...vazio, nunca: ['camera'] }, '2026-12-10').id, 'camera');
  assert.equal(d.proximaDica('aluno', [], { ...vazio, vezes: { camera: 1 } }, '2026-12-10').id, d.DICAS_ALUNO[1].id, 'gira: a menos vista primeiro');
  // modo bolso só conta com ?bolso, não só por abrir o treino
  const bolso = d.DICAS_ALUNO.find((x) => x.id === 'bolso');
  assert.equal(d.jaUsou(bolso, ['/workout']), false);
  assert.equal(d.jaUsou(bolso, ['/workout?bolso=1']), true);
  assert.equal(d.proximaDica('coach', [], vazio, '2026-12-10').id, 'c-carteira');
  const todas = d.DICAS_ALUNO.map((x) => x.rota);
  assert.equal(d.faltam('aluno', todas), 1, 'só a dica do coach de IA (rota "/") não some por rota');
  assert.equal(new Set(d.DICAS_ALUNO.map((x) => x.id)).size, d.DICAS_ALUNO.length, 'ids únicos');
});

test('dicas do app: toda rota de dica existe no app (ferramenta ou tela)', () => {
  const src = fs.readFileSync(path.join(LIB, 'dicasApp.ts'), 'utf8');
  const ferramentas = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/pages/ferramentas/page.tsx'), 'utf8');
  const rotas = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/router/config.tsx'), 'utf8');
  for (const [, rota] of src.matchAll(/rota: '([^']+)'/g)) {
    const p = rota.split('?')[0];
    if (p === '/') continue;
    const f = p.match(/^\/ferramentas\/(.+)$/);
    if (f) assert.match(ferramentas, new RegExp(`id: '${f[1]}'`), `ferramenta ${f[1]}`);
    else assert.ok(rotas.includes(`path: "${p.slice(1)}"`), `tela ${p}`);
  }
});

test('a chamada do coach saiu do app (o dono não quis): a tela inicial não toca mais como ligação', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const home = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/pages/home/page.tsx'), 'utf8');
  assert.doesNotMatch(home, /ChamadaCoach/);
  assert.ok(!fs.existsSync(path.join(__dirname, '../../apps/body-coach/src/pages/home/components/ChamadaCoach.tsx')));
});

test('montar ficha: coach assiste e grava o vídeo do exercício sem sair da ficha', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../apps/body-coach/src/pages/coach/components/FichaEditor.tsx'), 'utf8');
  assert.match(src, /import VideoDoCoach from '@\/components\/feature\/VideoDoCoach'/);
  assert.match(src, /data-testid="escolher-assistir"/); // ▶ na lista de escolher exercício
  assert.match(src, /data-testid="ficha-video"/); // vídeo dentro do exercício já na ficha
  assert.match(src, /<VideoDoCoach id=\{id\} nome=\{nome\}/); // demonstração + gravar/enviar da galeria
});

test('importar por PDF, foto ou print: dieta do coach e modelos de ficha', () => {
  const ler = (p) => require('fs').readFileSync(require('path').join(__dirname, '../../apps/body-coach/src', p), 'utf8');
  const dieta = ler('pages/coach/components/DietaEditor.tsx');
  assert.doesNotMatch(dieta, /accept="application\/pdf/); // aceita foto e print, não só PDF
  assert.match(dieta, /textoDoArquivo/); // OCR/pdf.js
  assert.match(dieta, /perguntar\('nutrologo'.*'dieta'\)/); // IA monta as refeições
  assert.match(ler('pages/coach/ModeloEditar.tsx'), /<ImportarFicha onFicha=/);
});
