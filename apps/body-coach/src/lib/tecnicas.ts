// Técnicas avançadas de treino: o que o aluno pode marcar em cada série registrada.
// "Bi-set" não entra aqui: ele é do exercício (junta dois exercícios, sem descanso entre eles)
// e já existe no treino; aqui ficam as técnicas que mudam como UMA série é feita.
export type TecnicaAvancada = 'drop' | 'restpause' | 'cluster' | 'negativa';

export interface TecnicaInfo {
  id: TecnicaAvancada;
  nome: string;
  descricao: string;
}

export const TECNICAS_AVANCADAS: TecnicaInfo[] = [
  { id: 'drop', nome: 'Drop-set', descricao: 'Tira ~20% da carga e segue sem descanso.' },
  { id: 'restpause', nome: 'Rest-pause', descricao: '15 s de pausa e mais repetições com a mesma carga.' },
  { id: 'cluster', nome: 'Cluster', descricao: '20 s de pausa e mais repetições com a mesma carga.' },
  { id: 'negativa', nome: 'Negativa lenta', descricao: 'Descida controlada em 3 a 4 segundos.' },
];

export const rotuloTecnica = (tecnica?: TecnicaAvancada | string | null): string =>
  TECNICAS_AVANCADAS.find((t) => t.id === tecnica)?.nome ?? '';

// O que acontece logo depois de registrar uma série com a técnica:
// descansoSeg null = sem descanso (segue direto); número = descanso curto;
// undefined = descanso normal do exercício. A fala é o aviso do coach por voz.
export function efeitoTecnica(tecnica?: TecnicaAvancada | string | null): { descansoSeg: number | null | undefined; fala: string } | null {
  switch (tecnica) {
    case 'drop':
      return { descansoSeg: null, fala: 'Drop-set: tire uns 20% da carga e continue, sem descanso.' };
    case 'restpause':
      return { descansoSeg: 15, fala: 'Rest-pause: 15 segundos e faça mais repetições com a mesma carga.' };
    case 'cluster':
      return { descansoSeg: 20, fala: 'Cluster: 20 segundos e faça mais repetições com a mesma carga.' };
    case 'negativa':
      return { descansoSeg: undefined, fala: 'Negativa lenta: controle a descida em 3 a 4 segundos.' };
    default:
      return null;
  }
}
