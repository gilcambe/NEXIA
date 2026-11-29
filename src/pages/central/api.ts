export type Tokens = {
  cache: { hits: number; economiaTokens: number; size: number };
  semantico: { acertos: number; tamanho: number };
  usoHoje: { provedor: string; tokens: number }[];
};

export interface Dados {
  empresa?: any;
  vagas?: any;
  cortex?: any;
  tokens?: Tokens;
  // ... outras propriedades existentes
}
// ... resto do arquivo
