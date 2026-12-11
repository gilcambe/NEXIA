// B04 (compilado de 10/12/2026): volume da semana por grupo muscular e técnicas usadas no treino.
// Volume = séries × repetições × carga, somado por grupo. A semana começa na segunda-feira (dia local).
import { rotuloTecnica } from './tecnicas';

export interface TreinoComGrupo {
  done_at: string;
  series_por_grupo?: Record<string, number>;
  volume_por_grupo?: Record<string, number>;
  tecnicas?: Record<string, string[]>;
}

export const NOME_GRUPO: Record<string, string> = {
  peito: 'Peito', costas: 'Costas', ombros: 'Ombros', biceps: 'Bíceps', triceps: 'Tríceps', quadriceps: 'Quadríceps',
  posterior: 'Posterior de coxa', gluteos: 'Glúteos', panturrilha: 'Panturrilha', abdomen: 'Abdômen',
};

export function inicioDaSemana(agora = new Date()): Date {
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export interface VolumeGrupo { grupo: string; nome: string; series: number; kg: number }

export function volumeDaSemana(treinos: TreinoComGrupo[], agora = new Date()): VolumeGrupo[] {
  const ini = inicioDaSemana(agora).getTime();
  const fim = ini + 7 * 86400000;
  const soma = new Map<string, VolumeGrupo>();
  for (const t of treinos) {
    const quando = new Date(t.done_at).getTime();
    if (!(quando >= ini && quando < fim)) continue;
    const grupos = new Set([...Object.keys(t.series_por_grupo ?? {}), ...Object.keys(t.volume_por_grupo ?? {})]);
    for (const g of grupos) {
      const v = soma.get(g) ?? { grupo: g, nome: NOME_GRUPO[g] ?? g, series: 0, kg: 0 };
      v.series += Number(t.series_por_grupo?.[g]) || 0;
      v.kg += Number(t.volume_por_grupo?.[g]) || 0;
      soma.set(g, v);
    }
  }
  return [...soma.values()].map((v) => ({ ...v, kg: Math.round(v.kg) })).sort((a, b) => b.kg - a.kg || b.series - a.series);
}

/** Texto das técnicas de um treino: "Drop-set em Supino; Cluster em Agachamento". */
export function textoTecnicas(tecnicas?: Record<string, string[]>): string {
  return Object.entries(tecnicas ?? {}).flatMap(([ex, ts]) => ts.map((t) => `${rotuloTecnica(t)} em ${ex}`)).filter((s) => !s.startsWith(' em ')).join('; ');
}

/** Técnicas e volume por grupo de um treino que está sendo salvo. */
export function resumoDoTreino(exercicios: { name: string; grupo?: string; sets: { weight: number; reps: number; completed?: boolean; tecnica?: string | null }[] }[]) {
  const volume_por_grupo: Record<string, number> = {};
  const tecnicas: Record<string, string[]> = {};
  for (const e of exercicios) {
    const feitos = e.sets.filter((s) => s.completed !== false);
    if (e.grupo) volume_por_grupo[e.grupo] = (volume_por_grupo[e.grupo] ?? 0) + feitos.reduce((t, s) => t + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
    const ts = [...new Set(feitos.map((s) => s.tecnica).filter((x): x is string => !!x))];
    if (ts.length) tecnicas[e.name] = ts;
  }
  return { volume_por_grupo, tecnicas };
}
