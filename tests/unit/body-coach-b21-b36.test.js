// B21 (menopausa ajusta o treino do dia pelos sintomas) e B36 (previsão de 90 dias e efeito de faltar 1 treino/semana).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const { pathToFileURL } = require('node:url');

const SRC = path.join(__dirname, '../../apps/body-coach/src');
async function carregarTs(arq) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b21-'));
  const src = fs.readFileSync(path.join(SRC, 'lib', arq + '.ts'), 'utf8');
  fs.writeFileSync(path.join(dir, arq + '.mjs'), ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  return import(pathToFileURL(path.join(dir, arq + '.mjs')).href);
}
// A função de menopausa é pura e fica no dayPlan (que importa muitos módulos): extrai só ela para testar.
async function ajusteMenopausa() {
  const s = fs.readFileSync(path.join(SRC, 'lib/dayPlan.ts'), 'utf8');
  const i = s.indexOf('export type SintomaMenopausa'); const j = s.indexOf('const AVISO_CICLO');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b21m-'));
  fs.writeFileSync(path.join(dir, 'm.mjs'), ts.transpileModule(s.slice(i, j), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  return (await import(pathToFileURL(path.join(dir, 'm.mjs')).href)).ajusteMenopausa;
}

test('B21: desligado não muda nada; sono/cansaço dá mais reserva; cada sintoma tem aviso', async () => {
  const f = await ajusteMenopausa();
  assert.strictEqual(f(null), null);
  assert.strictEqual(f({ ligado: false, sintomas: ['sono'] }), null);
  const base = f({ ligado: true, sintomas: [] });
  assert.strictEqual(base.rirExtra, 0); assert.match(base.avisos[0], /massa muscular e ossos/);
  const r = f({ ligado: true, sintomas: ['sono', 'cansaco', 'articulacao', 'fogacho'] });
  assert.strictEqual(r.rirExtra, 1);
  assert.ok(r.avisos.some((a) => /aqueça/i.test(a)) && r.avisos.some((a) => /Calorões/.test(a)));
});

test('B21: treino do dia e Perfil ligados', () => {
  const plan = fs.readFileSync(path.join(SRC, 'lib/dayPlan.ts'), 'utf8');
  assert.match(plan, /ajusteMenopausa\(e\.respostas\.menopausa/);
  assert.match(fs.readFileSync(path.join(SRC, 'pages/profile/page.tsx'), 'utf8'), /<MenopausaCard \/>/);
  assert.match(fs.readFileSync(path.join(SRC, 'pages/profile/components/MenopausaCard.tsx'), 'utf8'), /data-testid="menopausa-ligar"/);
});

test('B36: 90 dias no ritmo atual e faltando 1 treino por semana', async () => {
  const { projetar90, treinosPorSemana } = await carregarTs('previsao90');
  const p = projetar90(70, -0.35, 3); // perde 0,35 kg/semana treinando 3x
  assert.strictEqual(p.em90, 65.5); // 70 − 0,35 × 12,86
  assert.strictEqual(p.seFaltar1, 67); // ritmo × 2/3
  assert.strictEqual(projetar90(70, -0.35, 1).seFaltar1, null, 'com 1 treino/semana não simula faltar');
  assert.strictEqual(projetar90(70, 0, 3), null);
  assert.strictEqual(projetar90(null, -0.3, 3), null);
  const agora = new Date(2026, 11, 29, 12);
  const datas = Array.from({ length: 12 }, (_, i) => new Date(2026, 11, 28 - i * 2, 9).toISOString()); // 12 treinos em 24 dias
  assert.strictEqual(treinosPorSemana(datas, agora), 3);
});

test('B36: Resumo da Evolução mostra a previsão com aviso de estimativa', () => {
  const s = fs.readFileSync(path.join(SRC, 'pages/evolution/ResumoEvolucao.tsx'), 'utf8');
  assert.match(s, /data-testid="previsao-90"/);
  assert.match(s, /não é promessa/);
});
