// Feedback curto na tela ao registrar uma série: incentivo + o que falta + o que vem depois.
// Puro, sem tela (dá para testar sem React). A voz do coach continua falando a frase dela;
// aqui é o equivalente visual, para quem treina com o som desligado.
import type { TecnicaAvancada } from './tecnicas';
import { rotuloTecnica } from './tecnicas';

export interface FeedbackSerieInput {
  serie: number; // série que acabou de ser registrada (1-based)
  totalSeries: number;
  carga: number;
  reps: number;
  porTempo?: boolean; // prancha/isometria: reps guarda os segundos
  recorde?: boolean;
  tecnica?: TecnicaAvancada | null;
  proximoExercicio?: string | null; // próximo exercício da sessão, se houver
}

export interface FeedbackSerie {
  titulo: string;
  detalhe: string;
}

const INCENTIVOS = ['Boa! Mandou bem.', 'Isso aí, série no bolso.', 'Excelente execução.', 'Forte! Respira e recupera.', 'Mais uma vencida.', 'Show! Foco na próxima.'];

export function feedbackAposSerie(x: FeedbackSerieInput): FeedbackSerie {
  const titulo = x.recorde ? 'Recorde pessoal!' : INCENTIVOS[(x.serie + x.reps) % INCENTIVOS.length];
  const feito = x.porTempo ? `${x.reps} s` : `${String(x.carga).replace('.', ',')} kg × ${x.reps}`;
  const tecnica = rotuloTecnica(x.tecnica);
  const restam = Math.max(0, x.totalSeries - x.serie);
  const falta = restam > 0 ? `Falta${restam > 1 ? 'm' : ''} ${restam} ${restam > 1 ? 'séries' : 'série'}.` : 'Última série deste exercício.';
  // Só na última série diz o que vem depois (próximo exercício ou fim do treino).
  const depois = restam === 0 ? (x.proximoExercicio ? ` Depois: ${x.proximoExercicio}.` : ' Depois: finalizar o treino.') : '';
  return { titulo, detalhe: `${feito}${tecnica ? ` · ${tecnica}` : ''}. ${falta}${depois}` };
}
