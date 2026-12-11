// B01 (compilado de 10/12/2026): todo exercício do banco tem demonstração — própria (webp ou jpg do free-exercise-db,
// domínio público) ou a "parecida" — e todo arquivo apontado existe no disco. O Superman passou a ter demo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '../../apps/body-coach/src/lib/exerciseDb.ts'), 'utf8');
const PASTA = path.join(__dirname, '../../apps/body-coach/public/exercicios');
const conj = (nome) => new Set([...(new RegExp(`${nome} = new Set\\(\\[([^\\]]*)\\]`).exec(SRC)[1].matchAll(/'([^']+)'/g))].map((m) => m[1]));
const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

test('B01: todo exercício tem demonstração e os arquivos existem', () => {
  const webp = conj('IDS_COM_DEMO'); const jpg = conj('IDS_DEMO_JPG');
  const parecida = Object.fromEntries([...(/const DEMO_PARECIDA[^{]*\{([^}]*)\}/.exec(SRC)[1].matchAll(/'([^']+)': '([^']+)'/g))].map((m) => [m[1], m[2]]));
  const ids = [...SRC.matchAll(/ex\('([^']+)'/g)].map((m) => slug(m[1]));
  assert.ok(ids.length >= 80);
  for (const id of ids) {
    const arqs = jpg.has(id) ? [`${id}-0.jpg`, `${id}-1.jpg`] : webp.has(id) ? [`${id}-0.webp`, `${id}-1.webp`] : parecida[id] && webp.has(parecida[id]) ? [`${parecida[id]}-0.webp`, `${parecida[id]}-1.webp`] : null;
    assert.ok(arqs, `sem demonstração: ${id}`);
    for (const a of arqs) assert.ok(fs.existsSync(path.join(PASTA, a)), `falta o arquivo ${a}`);
  }
  assert.ok(jpg.has('superman'));
  assert.ok(fs.readFileSync(path.join(PASTA, 'CREDITOS.txt'), 'utf8').includes('free-exercise-db'));
});
