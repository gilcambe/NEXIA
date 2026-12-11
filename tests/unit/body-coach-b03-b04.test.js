// B03/B04 (compilado de 10/12/2026): recorde (PR) ao lado do exercício no treino; técnicas avançadas e volume
// por grupo muscular guardados no treino e mostrados no histórico (volume = séries × repetições × carga, semanal).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const { pathToFileURL } = require('node:url');

const SRC = path.join(__dirname, '../../apps/body-coach/src');
async function carregar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b04-'));
  for (const f of ['tecnicas', 'volumeGrupo']) {
    const src = fs.readFileSync(path.join(SRC, 'lib', `${f}.ts`), 'utf8').replace(/from '\.\/tecnicas'/, "from './tecnicas.mjs'");
    fs.writeFileSync(path.join(dir, `${f}.mjs`), ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  }
  return import(pathToFileURL(path.join(dir, 'volumeGrupo.mjs')).href);
}

test('B04: resumo do treino soma kg por grupo e guarda as técnicas por exercício', async () => {
  const { resumoDoTreino } = await carregar();
  const r = resumoDoTreino([
    { name: 'Supino', grupo: 'peito', sets: [{ weight: 40, reps: 10, completed: true, tecnica: 'drop' }, { weight: 40, reps: 8, completed: true }] },
    { name: 'Crucifixo', grupo: 'peito', sets: [{ weight: 10, reps: 12, completed: true, tecnica: 'negativa' }] },
    { name: 'Agachamento', grupo: 'quadriceps', sets: [{ weight: 60, reps: 10, completed: true, tecnica: 'cluster' }, { weight: 60, reps: 10, completed: true, tecnica: 'cluster' }] },
  ]);
  assert.deepStrictEqual(r.volume_por_grupo, { peito: 40 * 10 + 40 * 8 + 10 * 12, quadriceps: 1200 });
  assert.deepStrictEqual(r.tecnicas, { Supino: ['drop'], Crucifixo: ['negativa'], Agachamento: ['cluster'] });
});

test('B04: volume da semana soma treinos de dias diferentes do mesmo grupo e ignora a semana passada', async () => {
  const { volumeDaSemana, textoTecnicas } = await carregar();
  const agora = new Date(2026, 11, 10, 12); // quinta-feira, 10/12/2026
  const v = volumeDaSemana([
    { done_at: new Date(2026, 11, 7, 9).toISOString(), series_por_grupo: { peito: 4 }, volume_por_grupo: { peito: 1000 } }, // segunda
    { done_at: new Date(2026, 11, 9, 9).toISOString(), series_por_grupo: { peito: 3, costas: 4 }, volume_por_grupo: { peito: 500, costas: 1500 } },
    { done_at: new Date(2026, 11, 5, 9).toISOString(), series_por_grupo: { peito: 9 }, volume_por_grupo: { peito: 9999 } }, // sábado passado
  ], agora);
  assert.deepStrictEqual(v.map((g) => [g.grupo, g.series, g.kg]), [['peito', 7, 1500], ['costas', 4, 1500]]);
  assert.strictEqual(v[0].nome, 'Peito');
  assert.strictEqual(textoTecnicas({ Supino: ['drop'], Agachamento: ['cluster'] }), 'Drop-set em Supino; Cluster em Agachamento');
  assert.strictEqual(textoTecnicas(undefined), '');
});

test('B03/B04: telas ligadas — recorde no treino, técnicas e volume no histórico, campos salvos no treino', () => {
  const pag = fs.readFileSync(path.join(SRC, 'pages/workout/page.tsx'), 'utf8');
  assert.match(pag, /data-testid="recorde-exercicio"/);
  assert.match(pag, /volume_por_grupo: volumePorGrupo/);
  assert.match(pag, /tecnicas: tecnicasUsadas/);
  const hist = fs.readFileSync(path.join(SRC, 'pages/evolution/HistoricoTreinos.tsx'), 'utf8');
  assert.match(hist, /data-testid="volume-semana"/);
  assert.match(hist, /data-testid="tecnicas-treino"/);
});
