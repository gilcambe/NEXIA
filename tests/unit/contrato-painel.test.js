const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

// carregar o módulo a ser testado
const painel = require('../../netlify/functions/prumo-lib/painel-exec');

describe('painel‑exec módulo', () => {
  test('cálculo dos cartões do topo - caso típico', () => {
    const data = {
      entradas: 1000,
      saidas: 400,
      poupada: 600,
      faturaCartoes: 200,
      patrimonio: 5000,
    };
    const top = painel.calcTopCards(data);
    assert.deepStrictEqual(top, {
      entradas: 1000,
      saidas: 400,
      saldo: 600,
      percPoupada: 60,
      faturaCartoes: 200,
      patrimonio: 5000,
    });
  });

  test('semáforo saldo - borda zero', () => {
    const data = { saldo: 0, entradas: 1000 };
    const status = painel.getSemaforoStatus(data);
    assert.strictEqual(status.saldo, 'amarelo');
  });

  test('validação de dados insuficientes - entrada inválida', () => {
    const data = { meses: [{ entradas: 100 }], categorias: [] };
    const aviso = painel.validateData(data);
    assert.strictEqual(aviso, 'Dados insuficientes: menos de 2 meses ou sem categorias.');
  });
});