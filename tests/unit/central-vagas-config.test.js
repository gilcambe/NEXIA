'use strict';
// Testes do fluxo de pausar/ligar/ordem da Central (issue ia-vagas-estado).
const test = require('node:test');
const assert = require('node:assert');
const v = require('../../netlify/functions/central/ia-vagas');

function ghFalso(issues = []) {
  const chamadas = [];
  const gh = async (caminho, init = {}) => {
    chamadas.push({ caminho, metodo: init.method || 'GET', body: init.body || '' });
    if (caminho.startsWith('/issues?')) return issues;
    if (caminho === '/issues' && init.method === 'POST') return { number: 99 };
    return {};
  };
  return { gh, chamadas };
}

test('pausar não apaga a chave e a ordem é gravada na issue de estado', async () => {
  const corpo = v.corpoEstado({ 1: { provedor: 'groq' }, 2: { provedor: 'groq' } });
  const f = ghFalso([{ number: 50, body: corpo }]);
  const p = await v.organizar(f.gh, { acao: 'vaga-pausar', vaga: 1, ligadas: [1, 2] });
  assert.equal(p.status, 200);
  const patch = f.chamadas.find(c => c.metodo === 'PATCH');
  assert.ok(patch.body.includes('"pausada": true'));
  const o = await v.organizar(f.gh, { acao: 'vaga-subir', vaga: 2, ligadas: [1, 2] });
  assert.equal(o.status, 200);
  assert.ok(f.chamadas.some(c => c.metodo === 'PATCH' && c.body.includes('"ordem"')));
});
