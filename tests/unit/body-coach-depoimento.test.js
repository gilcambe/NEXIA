'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { negocio, lojaVer } = require(path.join(__dirname, '..', '..', 'netlify', 'functions', 'body-coach', 'negocio.js'));

const DIA = 86400000;

function criarDb() {
  const colecoes = new Map();
  let seq = 0;
  const colecao = (nome) => {
    if (!colecoes.has(nome)) colecoes.set(nome, new Map());
    return colecoes.get(nome);
  };
  function docRef(nome, id) {
    return {
      id,
      async get() {
        const dados = colecao(nome).get(id);
        return { id, exists: !!dados, data: () => (dados ? { ...dados } : undefined) };
      },
      async set(dados, opts) {
        const atual = colecao(nome).get(id) || {};
        colecao(nome).set(id, opts && opts.merge ? { ...atual, ...dados } : { ...dados });
        return {};
      },
      async delete() { colecao(nome).delete(id); },
    };
  }
  function query(nome, filtros = [], limite = null) {
    return {
      where(campo, op, valor) { return query(nome, [...filtros, { campo, valor }], limite); },
      limit(n) { return query(nome, filtros, n); },
      async get() {
        let docs = [...colecao(nome).entries()].map(([id, dados]) => ({ id, data: () => ({ ...dados }) }));
        docs = docs.filter((d) => filtros.every((f) => d.data()[f.campo] === f.valor));
        if (limite != null) docs = docs.slice(0, limite);
        return { docs };
      },
    };
  }
  return {
    collection(nome) {
      return {
        doc(id) { return docRef(nome, id); },
        where(campo, op, valor) { return query(nome, [{ campo, valor }]); },
        limit(n) { return query(nome, [], n); },
        async add(dados) { const id = `auto${++seq}`; colecao(nome).set(id, { ...dados }); return { id }; },
        async get() { return query(nome).get(); },
      };
    },
    seed(nome, id, dados) { colecao(nome).set(id, { ...dados }); },
  };
}

function montar() {
  const db = criarDb();
  db.seed('bc_diretorio', 'coach1', { papel: 'coach', nome: 'Ana Coach', codigo: 'ABC123' });
  db.seed('bc_diretorio', 'coach2', { papel: 'coach', nome: 'Outro Coach', codigo: 'XYZ789' });
  const aluno = (extra = {}) => ({ papel: 'aluno', coachUid: 'coach1', nome: 'Maria Silva', desde: Date.now() - 40 * DIA, ...extra });
  const coach = { papel: 'coach', nome: 'Ana Coach' };
  return { db, aluno, coach };
}

const chamar = (db, body, uid, eu) => negocio(body, uid, db, eu, {});

test('depoimento: aluno de outro coach não pode', async () => {
  const { db, aluno } = montar();
  const [status] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach2', nota: 5, texto: 'Ótimo coach' }, 'aluno1', aluno());
  assert.equal(status, 403);
});

test('depoimento: aluno há menos de 30 dias não pode', async () => {
  const { db, aluno } = montar();
  const [status] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach1', nota: 5, texto: 'Ótimo coach' }, 'aluno1', aluno({ desde: Date.now() - 10 * DIA }));
  assert.equal(status, 403);
});

test('depoimento: nota inválida e texto maior que 280 não podem', async () => {
  const { db, aluno } = montar();
  const [s1] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach1', nota: 6, texto: 'Ótimo' }, 'aluno1', aluno());
  assert.equal(s1, 400);
  const [s2] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach1', nota: 5, texto: 'x'.repeat(281) }, 'aluno1', aluno());
  assert.equal(s2, 400);
});

test('depoimento: não aprovado não aparece na loja; aprovado aparece só com primeiro nome', async () => {
  const { db, aluno, coach } = montar();
  const [status, resp] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach1', nota: 5, texto: 'Treino ótimo, recomendo' }, 'aluno1', aluno());
  assert.equal(status, 200);
  assert.equal(resp.depoimento.aprovado, false);

  const [, loja1] = await lojaVer({ codigo: 'ABC123' }, db);
  assert.deepEqual(loja1.depoimentos, []);

  const [sPend] = await chamar(db, { acao: 'depoimento_aprovar', id: resp.depoimento.id, ok: true }, 'coach2', { papel: 'coach', nome: 'Outro' });
  assert.equal(sPend, 404);

  const [sAp] = await chamar(db, { acao: 'depoimento_aprovar', id: resp.depoimento.id, ok: true }, 'coach1', coach);
  assert.equal(sAp, 200);

  const [, loja2] = await lojaVer({ codigo: 'ABC123' }, db);
  assert.equal(loja2.depoimentos.length, 1);
  assert.equal(loja2.depoimentos[0].nome, 'Maria');
  assert.equal(loja2.depoimentos[0].nota, 5);
  assert.equal(loja2.depoimentos[0].texto, 'Treino ótimo, recomendo');
  assert.equal(loja2.notaMedia, 5);
});

test('depoimento: editar o próprio volta para pendente e apagar some', async () => {
  const { db, aluno, coach } = montar();
  const [, r1] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach1', nota: 5, texto: 'Muito bom' }, 'aluno1', aluno());
  await chamar(db, { acao: 'depoimento_aprovar', id: r1.depoimento.id, ok: true }, 'coach1', coach);

  const [, r2] = await chamar(db, { acao: 'depoimento_salvar', coachUid: 'coach1', nota: 4, texto: 'Bom, mas podia melhorar' }, 'aluno1', aluno());
  assert.equal(r2.depoimento.nota, 4);
  assert.equal(r2.depoimento.aprovado, false);
  const [, loja] = await lojaVer({ codigo: 'ABC123' }, db);
  assert.deepEqual(loja.depoimentos, []);

  const [, meu] = await chamar(db, { acao: 'depoimento_meu', coachUid: 'coach1' }, 'aluno1', aluno());
  assert.equal(meu.depoimento.texto, 'Bom, mas podia melhorar');

  const [sDel] = await chamar(db, { acao: 'depoimento_apagar', coachUid: 'coach1' }, 'aluno1', aluno());
  assert.equal(sDel, 200);
  const [, meu2] = await chamar(db, { acao: 'depoimento_meu', coachUid: 'coach1' }, 'aluno1', aluno());
  assert.equal(meu2.depoimento, null);
});
