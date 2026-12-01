-- D1 Schema for NEXIA Local Machines
-- tables: maquinas, tarefas_locais

CREATE TABLE IF NOT EXISTS maquinas (
  nome TEXT PRIMARY KEY,
  cpu TEXT,
  ram_total TEXT,
  ram_livre TEXT,
  modelos TEXT,
  ollama_ok INTEGER DEFAULT 0,
  visto_em TEXT
);

CREATE TABLE IF NOT EXISTS tarefas_locais (
  id TEXT PRIMARY KEY,
  nome TEXT,
  payload TEXT,
  status TEXT DEFAULT 'pendente',
  criado_em TEXT,
  atualizado_em TEXT
);
