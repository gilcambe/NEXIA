import { useEffect, useState } from 'react';
import { useAuth } from '@/components/feature/AuthContext';
import { useNutrition } from '@/components/feature/NutritionContext';
import { useReadiness } from '@/components/feature/ReadinessContext';
import { perguntar } from '@/lib/coachAI';
import { planoDaIA, planoLocal, type PlanoDia } from '@/lib/agentes';

const ICONE = { manhã: 'ri-sun-line', tarde: 'ri-sun-cloudy-line', noite: 'ri-moon-line' } as const;

// Agente do dia: uma vez por dia a IA monta o dia do aluno (treino, comida, água e sono) a partir do check-in.
// Fica guardado no celular até o dia seguinte; sem IA, um plano simples aparece na hora.
export default function AgenteDia({ treinoHoje }: { treinoHoje?: string | null }) {
  const { user } = useAuth();
  const { totals, targets, water, waterGoal } = useNutrition();
  const { today, result, hasCheckedToday } = useReadiness();
  const [plano, setPlano] = useState<PlanoDia | null>(null);
  const [aberto, setAberto] = useState(false);
  const hoje = new Date().toISOString().slice(0, 10);
  const chave = user ? `bc_agente_dia_${user.id}_${hoje}_${hasCheckedToday ? 'c' : 's'}` : '';

  useEffect(() => {
    if (!chave) return;
    try { const g = localStorage.getItem(chave); if (g) { setPlano(JSON.parse(g)); return; } } catch { /* sem armazenamento */ }
    const ctx = {
      treino: treinoHoje ?? null, prontidao: result?.score ?? null, dor: today?.pain_level ?? null, sonoH: today?.sleep_hours ?? null,
      kcalFalta: Math.max(0, targets.calories - totals.calories), protFalta: Math.max(0, targets.protein - totals.protein), aguaFaltaL: Math.max(0, waterGoal - water), fezCheckin: hasCheckedToday,
    };
    const local = planoLocal(ctx);
    setPlano(local);
    void perguntar('coach', 'Monte o meu dia.', { hoje: ctx }, undefined, undefined, 'dia')
      .then((r) => { const p = planoDaIA(r); if (p) { setPlano(p); try { localStorage.setItem(chave, JSON.stringify(p)); } catch { /* sem armazenamento */ } } })
      .catch(() => { /* fica o plano local */ });
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!plano) return null;
  return (
    <section className="overflow-hidden rounded-[20px] border border-[#8b5cf6]/30 bg-gradient-to-br from-[#8b5cf6]/15 to-transparent" data-testid="agente-dia">
      <button type="button" onClick={() => setAberto((a) => !a)} className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={aberto}>
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8b5cf6] text-lg text-white"><i className="ri-sparkling-2-fill"></i>{plano.ia && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-background-50"></span>}</span>
        <span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-wider text-[#a78bfa]">Seu agente montou o dia</span><span className="block truncate font-heading text-sm font-bold text-foreground-950">{plano.titulo}</span></span>
        <i className={`ri-arrow-down-s-line text-xl text-foreground-500 transition-transform ${aberto ? 'rotate-180' : ''}`}></i>
      </button>
      {aberto && (
        <div className="space-y-2 px-3 pb-3">
          {plano.alerta && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{plano.alerta}</p>}
          {plano.passos.map((p, i) => <p key={i} className="bc-surgir flex items-start gap-2 text-sm text-foreground-800"><i className={`${ICONE[p.hora]} mt-0.5 text-[#a78bfa]`}></i>{p.texto}</p>)}
        </div>
      )}
    </section>
  );
}
