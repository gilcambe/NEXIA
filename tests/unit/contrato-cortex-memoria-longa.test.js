"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { criarMemoria } = require("../../nexia-ai/memoria-longa/index.js");

function criarArmazenarMap() {
  const mapa = new Map();
  return {
    get: (id) => mapa.get(id),
    set: (id, obj) => {
      mapa.set(id, obj);
    },
    del: (id) => mapa.delete(id),
    list: () => Array.from(mapa.values())
  };
}

test("gravar, listar, editar, apagar e formato do registro", () => {
  const mem = criarMemoria({ armazenar: criarArmazenarMap() });

  const res = mem.gravar({
    escopo: "usuario:u1",
    categoria: "preferencia",
    texto: "Prefere respostas objetivas",
    origem: "chat",
    sensivel: false
  });

  assert.equal(res.ok, true);
  assert.equal(typeof res.id, "string");
  assert.match(res.id, /^mem_\d+$/);

  const lista = mem.listar("usuario:u1");
  assert.equal(lista.length, 1);
  assert.equal(lista[0].id, res.id);
  assert.equal(lista[0].escopo, "usuario:u1");
  assert.equal(lista[0].categoria, "preferencia");
  assert.equal(lista[0].texto, "Prefere respostas objetivas");
  assert.equal(lista[0].origem, "chat");
  assert.equal(lista[0].sensivel, false);
  assert.equal(typeof lista[0].criado_em, "string");
  assert.match(lista[0].criado_em, /^\d{4}-\d{2}-\d{2}T/);

  const editado = mem.editar(res.id, "Prefere respostas curtas com exemplos");
  assert.equal(editado.ok, true);
  assert.equal(mem.listar("usuario:u1")[0].texto, "Prefere respostas curtas com exemplos");

  mem.apagar(res.id);
  assert.deepEqual(mem.listar("usuario:u1"), []);
});

test("recusa CPF, cartao, conta bancaria, senha e entrada invalida no gravar e editar", () => {
  const mem = criarMemoria({ armazenar: criarArmazenarMap() });

  const recusados = [
    "Meu CPF e 123.456.789-09",
    "Cartao 4532 1111 2222 3333",
    "senha: x",
    "conta: 12345-6"
  ];

  for (const texto of recusados) {
    const r = mem.gravar({
      escopo: "usuario:u1",
      categoria: "seguranca",
      texto,
      origem: "chat",
      sensivel: true
    });
    assert.equal(r.ok, false);
    assert.equal(typeof r.motivo, "string");
    assert.ok(r.motivo.length > 0);
  }

  const invalida = mem.gravar(null);
  assert.equal(invalida.ok, false);
  assert.equal(mem.listar("usuario:u1").length, 0);

  const ok = mem.gravar({
    escopo: "usuario:u1",
    categoria: "nota",
    texto: "Usa editor Vim",
    origem: "chat",
    sensivel: false
  });
  assert.equal(ok.ok, true);

  const editRecusado = mem.editar(ok.id, "senha: x");
  assert.equal(editRecusado.ok, false);
  assert.equal(mem.listar("usuario:u1")[0].texto, "Usa editor Vim");
});

test("isolamento entre escopos, busca sem acento, limite n e apagarEscopo", () => {
  const mem = criarMemoria({ armazenar: criarArmazenarMap() });

  mem.gravar({
    escopo: "projeto:A",
    categoria: "nota",
    texto: "Reunião sobre café da manhã",
    origem: "ata",
    sensivel: false
  });
  mem.gravar({
    escopo: "projeto:A",
    categoria: "nota",
    texto: "a".repeat(500),
    origem: "ata",
    sensivel: false
  });
  mem.gravar({
    escopo: "projeto:B",
    categoria: "nota",
    texto: "Café expresso exclusivo do projeto B",
    origem: "ata",
    sensivel: false
  });

  assert.equal(mem.listar("projeto:A").length, 2);
  assert.equal(mem.listar("projeto:B").length, 1);

  const buscaA = mem.buscar("projeto:A", "reuniao cafe");
  assert.equal(buscaA.length, 1);
  assert.equal(buscaA[0].escopo, "projeto:A");
  assert.equal(buscaA[0].texto, "Reunião sobre café da manhã");

  assert.deepEqual(mem.buscar("projeto:A", "exclusivo"), []);

  for (let i = 1; i <= 4; i += 1) {
    mem.gravar({
      escopo: "usuario:lim",
      categoria: "nota",
      texto: `Registro numero ${i} sobre arquitetura`,
      origem: "cli",
      sensivel: false
    });
  }
  assert.equal(mem.buscar("usuario:lim", "arquitetura").length, 3);
  assert.equal(mem.buscar("usuario:lim", "arquitetura", 2).length, 2);

  mem.apagarEscopo("projeto:A");
  assert.deepEqual(mem.listar("projeto:A"), []);
  assert.equal(mem.listar("projeto:B").length, 1);
});

test("pausar e retomar por escopo", () => {
  const mem = criarMemoria({ armazenar: criarArmazenarMap() });

  mem.pausar("usuario:p1");
  const pausado = mem.gravar({
    escopo: "usuario:p1",
    categoria: "nota",
    texto: "Nao deve gravar enquanto pausado",
    origem: "chat",
    sensivel: false
  });
  assert.equal(pausado.ok, false);
  assert.equal(mem.listar("usuario:p1").length, 0);

  const outroEscopo = mem.gravar({
    escopo: "usuario:p2",
    categoria: "nota",
    texto: "Escopo p2 continua ativo",
    origem: "chat",
    sensivel: false
  });
  assert.equal(outroEscopo.ok, true);

  mem.retomar("usuario:p1");
  const retomado = mem.gravar({
    escopo: "usuario:p1",
    categoria: "nota",
    texto: "Agora deve gravar normalmente",
    origem: "chat",
    sensivel: false
  });
  assert.equal(retomado.ok, true);
  assert.equal(mem.listar("usuario:p1").length, 1);
});

test("exportar e importar em outro escopo reproduz itens permitidos e contabiliza recusados", () => {
  const mem = criarMemoria({ armazenar: criarArmazenarMap() });

  mem.gravar({
    escopo: "projeto:origem",
    categoria: "decisao",
    texto: "Usar banco relacional",
    origem: "reuniao",
    sensivel: false
  });
  mem.gravar({
    escopo: "projeto:origem",
    categoria: "estilo",
    texto: "Padrao de codigo em portugues",
    origem: "reuniao",
    sensivel: false
  });

  const jsonExportado = mem.exportar("projeto:origem");
  assert.equal(typeof jsonExportado, "string");
  JSON.parse(jsonExportado);

  const resumo = mem.importar("projeto:destino", jsonExportado);
  assert.equal(resumo.entraram, 2);
  assert.equal(resumo.recusados, 0);

  const destino = mem.listar("projeto:destino");
  assert.equal(destino.length, 2);
  assert.deepEqual(
    destino.map((x) => x.texto).sort(),
    ["Padrao de codigo em portugues", "Usar banco relacional"]
  );
  assert.ok(destino.every((x) => x.escopo === "projeto:destino"));

  const misto = JSON.stringify([
    { categoria: "nota", texto: "Item permitido", origem: "import", sensivel: false },
    { categoria: "nota", texto: "123.456.789-09", origem: "import", sensivel: true },
    { categoria: "nota", texto: "senha: x", origem: "import", sensivel: true }
  ]);
  const resumoMisto = mem.importar("projeto:misto", misto);
  assert.equal(resumoMisto.entraram, 1);
  assert.equal(resumoMisto.recusados, 2);
  assert.deepEqual(
    mem.listar("projeto:misto").map((x) => x.texto),
    ["Item permitido"]
  );
});
