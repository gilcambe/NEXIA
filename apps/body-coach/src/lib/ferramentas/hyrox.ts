// Hyrox: a prova (8 × 1 km de corrida + 8 estações) e o simulado cronometrado. Puro.
export const ESTACOES = [
  { nome: 'SkiErg', alvo: '1.000 m', adaptar: 'Remo ou bike forte 4 min' },
  { nome: 'Sled Push', alvo: '50 m', adaptar: 'Empurrar esteira desligada ou agachamento 40 reps' },
  { nome: 'Sled Pull', alvo: '50 m', adaptar: 'Remada com elástico pesado 40 reps' },
  { nome: 'Burpee Broad Jump', alvo: '80 m', adaptar: '40 burpees com salto à frente' },
  { nome: 'Remo', alvo: '1.000 m', adaptar: 'Remo 4 min' },
  { nome: 'Farmers Carry', alvo: '200 m', adaptar: 'Carregar 2 halteres pesados 200 m' },
  { nome: 'Sandbag Lunges', alvo: '100 m', adaptar: 'Afundo andando com peso 100 m' },
  { nome: 'Wall Balls', alvo: '100 reps', adaptar: '100 agachamentos com arremesso' },
] as const;

export interface Trecho { nome: string; tipo: 'corrida' | 'estacao' }
// 16 trechos: corrida antes de cada estação.
export const TRECHOS: Trecho[] = ESTACOES.flatMap((e, i) => [{ nome: `Corrida ${i + 1} · 1 km`, tipo: 'corrida' as const }, { nome: e.nome, tipo: 'estacao' as const }]);

// Tempos de referência (aproximados) de quem termina no meio do pelotão, em minutos.
export const REFERENCIA: Record<string, number> = { 'Open masculino': 90, 'Open feminino': 100, 'Pro masculino': 75, 'Pro feminino': 85 };

export const fmt = (seg: number) => {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

export interface ResultadoHyrox { total: number; corrida: number; estacoes: number; parciais: number[]; pior: string; melhorCorrida: number }
export function resumirSimulado(parciais: number[]): ResultadoHyrox {
  const corrida = parciais.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0);
  const estacoes = parciais.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0);
  let pior = '', piorT = -1;
  parciais.forEach((t, i) => { if (i % 2 === 1 && t > piorT) { piorT = t; pior = TRECHOS[i].nome; } });
  const voltas = parciais.filter((_, i) => i % 2 === 0);
  return { total: corrida + estacoes, corrida, estacoes, parciais, pior, melhorCorrida: voltas.length ? Math.min(...voltas) : 0 };
}

// Plano de 8 semanas até a prova (3 a 4 sessões por semana).
export const PLANO_8 = [
  { semana: 1, foco: 'Base', sessoes: ['Corrida leve 30 min', 'Hyrox base (treinos prontos)', 'Força: agachamento, terra e remada'] },
  { semana: 2, foco: 'Base', sessoes: ['Corrida leve 35 min', 'Hyrox base', 'Força + 100 wall balls em séries'] },
  { semana: 3, foco: 'Corrida cansada', sessoes: ['Tiros 6 × 400 m', 'Hyrox intervalado', 'Força + carregar peso 4 × 50 m'] },
  { semana: 4, foco: 'Descarga', sessoes: ['Corrida leve 30 min', 'Mobilidade', 'Hyrox base leve'] },
  { semana: 5, foco: 'Ritmo de prova', sessoes: ['Tiros 5 × 1 km', 'Hyrox intervalado', 'Força + burpees 4 × 10'] },
  { semana: 6, foco: 'Simulado', sessoes: ['Corrida 40 min', 'Meio Hyrox (simulado)', 'Força leve'] },
  { semana: 7, foco: 'Afinar', sessoes: ['Tiros 4 × 1 km', 'Hyrox intervalado curto', 'Mobilidade'] },
  { semana: 8, foco: 'Semana da prova', sessoes: ['Corrida leve 20 min', 'Ativação 15 min (2 dias antes)', 'Prova! 🏁'] },
];
