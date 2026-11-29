export type Tokens = {
  cache: { hits: number; economiaTokens: number; size: number };
  semantico: { acertos: number; tamanho: number };
  usoHoje: { provedor: string; tokens: number }[];
};

export interface Parte { id: string; nome: string; icone?: any; }
export interface Produto { id: string; site: string; nome: string; }
export interface Dados {
  empresa?: any;
  vagas?: any;
  cortex?: any;
  tokens?: Tokens;
  produtos?: Produto[];
  links?: any[];
  [key: string]: any;
}
// ... resto do arquivo
