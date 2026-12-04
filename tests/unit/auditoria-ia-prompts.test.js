const { acharPrompts } = require('../../nexia-ai/auditoria-ia/prompts');
const assert = require('assert');

// Simula caso de crase multilinha e repetidos
const arquivos = [{
  caminho: 'teste.js',
  texto: `
    const p1 = { system: \`Você é um assistente
      que responde perguntas
      e ajuda com código.\` };
    const p2 = { system: \`Você é um assistente
      que responde perguntas
      e ajuda com código.\` };
  `
}];

try {
  const auditoria = acharPrompts(arquivos, { minChars: 10 });
  console.log('Auditoria:', JSON.stringify(auditoria, null, 2));
  
  assert.strictEqual(auditoria.repetidos.length, 1, 'Deveria ter prompts repetidos');
  assert.strictEqual(auditoria.prompts.length, 2, 'Deveria encontrar 2 prompts');
  console.log('Testes de auditoria passaram.');
} catch (e) {
  console.error('Falha nos testes de auditoria:', e);
  process.exit(1);
}
