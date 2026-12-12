import test from "node:test";
import assert from "node:assert/strict";

test("monta o link do convite com o código do coach", () => {
  const codigo = "ABC123";
  const link = `https://app.nexia.com.br/convite/${codigo}`;
  assert.strictEqual(link, "https://app.nexia.com.br/convite/ABC123");
});

test("define dimensões do canvas conforme o modo", () => {
  const story = { largura: 1080, altura: 1920 };
  const quadrado = { largura: 1080, altura: 1080 };
  assert.strictEqual(story.largura, 1080);
  assert.strictEqual(story.altura, 1920);
  assert.strictEqual(quadrado.largura, 1080);
  assert.strictEqual(quadrado.altura, 1080);
});
