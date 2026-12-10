'use strict';
// Superpoderes (09/12/2026): personal pela câmera, raio-X do prato, aparelho, futuro, corpo vivo e ajuste do coach.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const { pathToFileURL } = require('node:url');

const LIB = path.join(__dirname, '../../apps/body-coach/src/lib');

async function carregar(arquivo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-super-'));
  const out = ts.transpileModule(fs.readFileSync(path.join(LIB, arquivo), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const f = path.join(dir, path.basename(arquivo).replace('.ts', '.mjs'));
  fs.writeFileSync(f, out);
  return import(pathToFileURL(f).href);
}

// corpo de lado (perfil esquerdo visível), coordenadas normalizadas
function corpo({ tronco = 0, joelhoFrente = 0, quadrilCaido = 0 } = {}) {
  const p = [];
  for (let i = 0; i < 33; i += 1) p[i] = { x: 0.5, y: 0.5, visibility: 0.1 };
  const rad = (tronco * Math.PI) / 180;
  const quadril = { x: 0.5, y: 0.55, visibility: 0.9 };
  p[23] = quadril;
  p[11] = { x: quadril.x + Math.sin(rad) * 0.3, y: quadril.y - Math.cos(rad) * 0.3, visibility: 0.9 };
  p[13] = { x: p[11].x, y: p[11].y + 0.15, visibility: 0.9 };
  p[15] = { x: p[11].x, y: p[11].y + 0.28, visibility: 0.9 };
  p[27] = { x: 0.5, y: 0.95, visibility: 0.9 };
  p[31] = { x: 0.56, y: 0.96, visibility: 0.9 };
  p[25] = { x: 0.52 + joelhoFrente, y: 0.75 + quadrilCaido, visibility: 0.9 };
  return p;
}

test('forma: agachamento com tronco muito inclinado pede "peito para cima"', async () => {
  const { checarForma } = await carregar('ferramentas/formaExercicio.ts');
  assert.deepEqual(checarForma('agachamento', corpo({ tronco: 20 }), true).map((f) => f.id), []);
  assert.ok(checarForma('agachamento', corpo({ tronco: 65 }), true).some((f) => f.id === 'tronco'));
  // em cima (não embaixo) não cobra o tronco
  assert.equal(checarForma('agachamento', corpo({ tronco: 65 }), false).length, 0);
});

test('forma: joelho muito à frente da ponta do pé', async () => {
  const { checarForma } = await carregar('ferramentas/formaExercicio.ts');
  assert.ok(checarForma('agachamento', corpo({ joelhoFrente: 0.2 }), true).some((f) => f.id === 'joelhoFrente'));
});

test('forma: corpo invisível não gera falha', async () => {
  const { checarForma } = await carregar('ferramentas/formaExercicio.ts');
  const p = corpo();
  for (const q of p) q.visibility = 0.1;
  assert.deepEqual(checarForma('agachamento', p, true), []);
});

test('forma: nota da repetição e falador sem repetir', async () => {
  const { notaDaRep, mediaNotas, Falador, FALHAS, rotuloNota } = await carregar('ferramentas/formaExercicio.ts');
  assert.equal(notaDaRep([]), 100);
  assert.equal(notaDaRep(['tronco', 'tronco']), 80);
  assert.equal(notaDaRep(['tronco', 'quadril', 'curta', 'cotovelo']), 30);
  assert.equal(mediaNotas([100, 80]), 90);
  assert.equal(rotuloNota(95), 'Execução perfeita');
  const f = new Falador(3);
  assert.equal(f.quadro([FALHAS.tronco], 0), null);
  assert.equal(f.quadro([FALHAS.tronco], 30), null);
  assert.equal(f.quadro([FALHAS.tronco], 60)?.id, 'tronco');
  assert.deepEqual(f.confirmadas(), ['tronco']);
  assert.equal(f.quadro([FALHAS.tronco], 3000), null, 'mesma frase não repete antes de 6 s');
  assert.equal(f.quadro([FALHAS.tronco], 7000)?.id, 'tronco');
  assert.equal(f.quadro([], 7100), null);
  assert.deepEqual(f.confirmadas(), []);
});

test('lerJson aceita cercas e texto em volta', async () => {
  const { lerJson } = await carregar('superpoderes.ts');
  assert.deepEqual(lerJson('Aqui: ```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(lerJson('sem json'), null);
  assert.equal(lerJson('[1,2]'), null);
});

test('raio-X: normaliza itens, caixa e totais', async () => {
  const { normalizarRaioX, somar } = await carregar('superpoderes.ts');
  const itens = normalizarRaioX({ itens: [
    { nome: 'Arroz branco', gramas: 150, kcal: 192.4, p: 4, c: 42, g: 0, box: [100, 100, 500, 600] },
    { nome: 'Frango', gramas: '120', kcal: 198, p: 37, c: 0, g: 5, box: [600, 0, 500, 300] },
    { nome: '', kcal: 50 },
    { nome: 'Nada', kcal: 0 },
  ] });
  assert.equal(itens.length, 2);
  assert.deepEqual(itens[0].box, [100, 100, 500, 600]);
  assert.equal(itens[1].box, null, 'caixa invertida vira null');
  assert.equal(itens[0].kcal, 192);
  assert.deepEqual(somar(itens), { kcal: 390, p: 41, c: 42, g: 5 });
  assert.deepEqual(normalizarRaioX(null), []);
});

test('raio-X: sugere tirar do item menos proteico e pôr proteína', async () => {
  const { ajustarPrato } = await carregar('superpoderes.ts');
  const prato = [
    { nome: 'Arroz', gramas: 300, kcal: 384, p: 8, c: 84, g: 1, box: null },
    { nome: 'Frango', gramas: 100, kcal: 165, p: 31, c: 0, g: 4, box: null },
  ];
  const d = ajustarPrato(prato, { kcal: 350, p: 40 });
  assert.match(d[0], /Tire ~\d+ g de arroz/);
  const d2 = ajustarPrato([{ nome: 'Salada', gramas: 100, kcal: 30, p: 2, c: 5, g: 0, box: null }], { kcal: 900, p: 80 });
  assert.ok(d2.some((x) => /Ponha \+\d+ g de peito de frango/.test(x)));
  const d3 = ajustarPrato(prato.slice(1), { kcal: 200, p: 20 });
  assert.match(d3[0], /na medida/);
});

test('aparelho: normaliza resposta e o caso "não é aparelho"', async () => {
  const { normalizarAparelho } = await carregar('superpoderes.ts');
  const a = normalizarAparelho({ aparelho: 'Leg press 45°', musculos: ['Quadríceps', 'Glúteos', 3], exercicios: [{ nome: 'Leg press', como: 'Pés na largura do quadril.' }, { como: 'sem nome' }], passos: ['a', 'b', 'c', 'd', 'e'], erros: ['x'], seguranca: 'Trave antes de sair.' });
  assert.equal(a.aparelho, 'Leg press 45°');
  assert.deepEqual(a.musculos, ['Quadríceps', 'Glúteos']);
  assert.equal(a.exercicios.length, 1);
  assert.equal(a.passos.length, 4);
  const b = normalizarAparelho({ aparelho: '', motivo: 'É um gato.' });
  assert.equal(b.aparelho, '');
  assert.equal(b.motivo, 'É um gato.');
});

test('futuro: tendência dos pesos, limite saudável e data do alvo', async () => {
  const { projetar, escalaSilhueta } = await carregar('superpoderes.ts');
  const agora = Date.parse('2026-12-09T12:00:00Z');
  const dia = 86400000;
  const pts = [0, 7, 14, 21, 28].map((d) => ({ data: new Date(agora - (28 - d) * dia).toISOString(), kg: 90 - d * 0.1 }));
  const p = projetar(pts, 12, 85, agora);
  assert.ok(p);
  assert.ok(Math.abs(p.porSemana + 0.7) < 0.05, `perde ~0,7 kg/semana (veio ${p.porSemana})`);
  assert.equal(p.limitada, false);
  assert.ok(p.kgFinal < p.kgHoje);
  assert.ok(p.dataAlvo && p.dataAlvo > '2026-12-09');
  // ritmo absurdo é limitado a 1% do peso por semana
  const rapido = [{ data: new Date(agora - 10 * dia).toISOString(), kg: 100 }, { data: new Date(agora).toISOString(), kg: 90 }];
  const r = projetar(rapido, 12, null, agora);
  assert.equal(r.limitada, true);
  assert.ok(r.porSemana >= -0.91);
  // poucos dados
  assert.equal(projetar([{ data: new Date(agora).toISOString(), kg: 80 }], 12, null, agora), null);
  assert.ok(escalaSilhueta(90, 80) < 1 && escalaSilhueta(90, 80) >= 0.82);
});

test('corpo vivo: cor por recuperação e o pior grupo da região manda', async () => {
  const { coresDoCorpo, corRecuperacao } = await carregar('superpoderes.ts');
  assert.equal(corRecuperacao(0), 'hsl(0, 78%, 52%)');
  assert.equal(corRecuperacao(100), 'hsl(130, 78%, 44%)');
  const c = coresDoCorpo({ quadriceps: 100, posterior: 20, peito: 100 });
  assert.equal(c.coxa, corRecuperacao(20));
  assert.equal(c.peito, corRecuperacao(100));
});

test('futuro: medidas do boneco fantasma diminuem ao perder peso', async () => {
  const { medidasFuturas } = await carregar('superpoderes.ts');
  const m = medidasFuturas({ cintura: 90, braco: 35, altura: 1.8, sexo: 'M' }, 90, 81);
  assert.ok(m.cintura < 90 && m.cintura > 80);
  assert.ok(m.braco < 35 && m.braco > 33);
  assert.equal(m.altura, 1.8);
});

test('ajuste do coach: normaliza e aplica na ficha', async () => {
  const { normalizarAjuste, aplicarAjuste } = await carregar('superpoderes.ts');
  assert.equal(normalizarAjuste({ acao: 'manter' }), null, 'sem resumo não serve');
  const a = normalizarAjuste({ resumo: 'Semana boa.', acao: 'xyz', sinais: ['a'] });
  assert.equal(a.acao, 'manter');
  const ficha = { nome: 'ABC', obs: '', dias: [{ titulo: 'A', exercicios: [{ id: 'x', nome: 'Supino', grupo: 'peito', series: 4, reps: '8–12', descanso: 90, carga: '40 kg', obs: '' }, { id: 'y', nome: 'Rosca', grupo: 'biceps', series: 1, reps: '12', descanso: 60, carga: '2x12,5 kg', obs: '' }] }] };
  const sobe = aplicarAjuste(ficha, 'subir_carga');
  assert.equal(sobe.dias[0].exercicios[0].carga, '42 kg');
  assert.equal(sobe.dias[0].exercicios[1].carga, '2x13 kg');
  assert.equal(ficha.dias[0].exercicios[0].carga, '40 kg', 'não muda a original');
  const menos = aplicarAjuste(ficha, 'reduzir_volume');
  assert.deepEqual(menos.dias[0].exercicios.map((e) => e.series), [3, 1]);
  const leve = aplicarAjuste(ficha, 'descarga');
  assert.equal(leve.dias[0].exercicios[0].series, 2);
  assert.equal(leve.dias[0].exercicios[0].carga, '32 kg');
});
