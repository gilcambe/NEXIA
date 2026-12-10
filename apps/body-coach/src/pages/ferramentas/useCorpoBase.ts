import { useMemo } from 'react';
import { useAuth } from '@/components/feature/AuthContext';
import { useProgressData } from '@/hooks/useProgressData';
import { montarSerie } from '@/lib/avaliacao/serie';

// Medidas do aluno para o corpo realista (a mais recente de cada parte), % de gordura e a lista de pesos.
export function useCorpoBase() {
  const { user, profile } = useAuth();
  const { entries, perfil, goalWeight, loading } = useProgressData(user?.id);
  const serie = useMemo(() => montarSerie(entries, perfil), [entries, perfil]);
  const valores = useMemo(() => {
    const v: Record<string, number> = {};
    for (const s of serie) for (const [k, n] of Object.entries(s.av.valores)) if (n != null && Number.isFinite(n)) v[k] = n as number;
    return v;
  }, [serie]);
  const gordura = [...serie].reverse().find((s) => s.m.gordura != null)?.m.gordura ?? null;
  const pesos = useMemo(() => entries.filter((e) => e.weight_kg != null).map((e) => ({ data: e.taken_at, kg: e.weight_kg as number })), [entries]);
  const avatar = (profile as unknown as { avatar?: unknown } | null)?.avatar;
  return { valores, gordura, sexo: perfil.sexo, altura: perfil.altura, avatar, pesos, goalWeight, loading };
}

