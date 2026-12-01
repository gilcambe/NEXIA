// Controlador para máquinas
const { createD1Driver } = require('../../lib/firebase-lite/d1-backend');
const { NEXIA_D1_TOKEN, NEXIA_D1_ACCOUNT_ID } = process.env;

const d1 = createD1Driver({ token: NEXIA_D1_TOKEN, accountId: NEXIA_D1_ACCOUNT_ID });

async function pulso(tenant, body) {
  const { nome, cpu, ram_total, ram_livre, modelos, ollama_ok } = body;
  await d1.execute('INSERT OR REPLACE INTO maquinas (nome, cpu, ram_total, ram_livre, modelos, ollama_ok, visto_em) VALUES (?, ?, ?, ?, ?, ?, ?)', 
    [nome, cpu, ram_total, ram_livre, JSON.stringify(modelos), ollama_ok ? 1 : 0, new Date().toISOString()]);
  return { status: 'ok' };
}

async function getTarefa(tenant) {
  const res = await d1.query('SELECT * FROM tarefas_locais WHERE status = "pendente" ORDER BY criado_em ASC LIMIT 1');
  if (!res.results || res.results.length === 0) return null;
  const tarefa = res.results[0];
  await d1.execute('UPDATE tarefas_locais SET status = "rodando", atualizado_em = ? WHERE id = ?', [new Date().toISOString(), tarefa.id]);
  return tarefa;
}

async function resultado(tenant, body) {
  const { id, resultado } = body;
  await d1.execute('UPDATE tarefas_locais SET status = "concluido", atualizado_em = ?, payload = ? WHERE id = ?', [new Date().toISOString(), JSON.stringify(resultado), id]);
  return { status: 'ok' };
}

module.exports = { pulso, getTarefa, resultado };
