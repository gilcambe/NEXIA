-- D1 Schema for Nexia Machines
DROP TABLE IF EXISTS maquinas;
CREATE TABLE maquinas (
  nome TEXT PRIMARY KEY,
  cpu TEXT,
  ram_total TEXT,
  ram_livre TEXT,
  modelos TEXT,
  ollama_ok INTEGER DEFAULT 0,
  visto_em TEXT
);

DROP TABLE IF EXISTS tarefas_locais;
CREATE TABLE tarefas_locais (
  id TEXT PRIMARY KEY,
  nome TEXT,
  payload TEXT,
  status TEXT, -- 'pendente', 'rodando', 'concluido', 'erro'
  criado_em TEXT,
  atualizado_em TEXT
);
