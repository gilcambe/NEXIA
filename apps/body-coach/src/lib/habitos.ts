// Hábitos passados pelo coach (servidor: netlify/functions/body-coach/habitos.js).
export type IconeHabito = 'agua' | 'passos' | 'sono' | 'proteina' | 'mobilidade' | 'fruta' | 'sol' | 'livre';
export interface Habito { id: string; nome: string; icone: IconeHabito }

export const ICONE_HABITO: Record<IconeHabito, string> = {
  agua: 'ri-drop-line', passos: 'ri-walk-line', sono: 'ri-moon-line', proteina: 'ri-restaurant-line',
  mobilidade: 'ri-body-scan-line', fruta: 'ri-leaf-line', sol: 'ri-sun-line', livre: 'ri-check-double-line',
};

// Sugestões de um toque para o coach (ele ajusta o texto).
export const SUGESTOES: Omit<Habito, 'id'>[] = [
  { nome: 'Beber 3 L de água', icone: 'agua' },
  { nome: '8 mil passos', icone: 'passos' },
  { nome: 'Dormir 7 horas', icone: 'sono' },
  { nome: 'Proteína em todas as refeições', icone: 'proteina' },
  { nome: '10 min de mobilidade', icone: 'mobilidade' },
  { nome: '2 frutas e verduras', icone: 'fruta' },
  { nome: '15 min de sol', icone: 'sol' },
];
