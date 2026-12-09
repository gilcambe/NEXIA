import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/components/feature/AuthContext';
import { getUserDoc } from '@/lib/userData';
import { DIVISOES } from '@/lib/dayPlan';
import { fichaDoPerfil, treinoDaFicha, type Ficha } from '@/lib/ficha';
import { diaDaFichaCoach, sessaoDaFichaCoach, temFichaCoach } from '@/lib/coach/fichaCoach';
import { gravarOuGuardar } from '@/lib/pendentes';
import { lerAndamento, seriesFeitas } from '@/lib/treinoAndamento';
import { usePapel } from '@/lib/usePapel';

export default function TodayCard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profile, setProfile] = useState<{ onboarding?: Record<string, unknown>; ficha?: Partial<Ficha>; mobility?: string[]; ficha_coach?: unknown; ficha_coach_dia?: number } | null>(null);
  const [trocando, setTrocando] = useState(false);
  const papel = usePapel(false);
  const andamento = user?.id ? lerAndamento(user.id) : null;

  useEffect(() => {
    if (!user?.id) return;
    getUserDoc<{ onboarding?: Record<string, unknown>; ficha?: Partial<Ficha>; mobility?: string[]; ficha_coach?: unknown; ficha_coach_dia?: number }>(user.id, 'profile', 'main')
      .then((data) => {
        if (data) setProfile(data);
      })
      .catch(() => {});
  }, [user?.id]);

  // Mesmo treino que a ficha e o botão INICIAR TREINO abrem: o próximo dia do ciclo da ficha.
  const ficha = profile?.onboarding ? fichaDoPerfil(profile) : null;
  const respostas = profile?.onboarding ? { ...profile.onboarding, mobility: profile.mobility ?? [] } : null;
  let treino: ReturnType<typeof treinoDaFicha> | null = null;
  try {
    treino = ficha && respostas ? treinoDaFicha(respostas, ficha.divisao, ficha.proximoDia) : null;
  } catch {
    treino = null;
  }
  const dia = ficha ? DIVISOES[ficha.divisao].dias[ficha.proximoDia] : null;

  // A ficha que o coach montou vem antes da automática.
  const fc = temFichaCoach(profile?.ficha_coach) ? profile.ficha_coach : null;
  const sessaoCoach = fc ? sessaoDaFichaCoach(fc, diaDaFichaCoach(fc, profile?.ficha_coach_dia)) : null;

  // Opções para "Mudar treino de hoje": os dias do ciclo da ficha ativa. Escolher um passa a ser o treino de hoje e o ciclo segue dali.
  const opcoes: { titulo: string; escolher: () => Record<string, unknown> }[] = fc
    ? fc.dias.map((d, i) => ({ titulo: d.titulo || `Treino ${i + 1}`, escolher: () => ({ ficha_coach_dia: i }) }))
    : ficha
      ? DIVISOES[ficha.divisao].dias.map((d, i) => ({ titulo: d.titulo, escolher: () => ({ ficha: { divisao: ficha.divisao, proximoDia: i } }) }))
      : [];
  const escolherTreino = (o: (typeof opcoes)[number]) => {
    if (!user?.id) return;
    const dados = o.escolher();
    setProfile((p) => (p ? { ...p, ...dados } : p));
    setTrocando(false);
    void gravarOuGuardar(user.id, 'profile', 'main', dados, true).catch(() => {});
  };

  const title = andamento ? andamento.session.title : sessaoCoach ? sessaoCoach.title : dia ? dia.titulo : 'Treino de hoje';
  const subtitle = andamento
    ? `Em andamento · ${seriesFeitas(andamento)} séries feitas`
    : sessaoCoach && fc
      ? `${sessaoCoach.exercises.length} exercícios · ~${sessaoCoach.estimatedMinutes} min`
      : treino && ficha
        ? `Ficha ${DIVISOES[ficha.divisao].nome} · ${treino.sessao.estimatedMinutes} min · ${treino.sessao.exercises.length} exercícios`
        : 'Responda o questionário e o treino do seu plano aparece aqui.';

  const nomesExercicios = (andamento ? andamento.session.exercises : sessaoCoach ? sessaoCoach.exercises : treino ? treino.sessao.exercises : []).map((e) => e.name);
  // Rótulo do herói: deixa claro de quem é o treino (a ficha do coach vem antes da do app).
  const rotulo = andamento ? 'Treino em andamento' : sessaoCoach && fc ? `Treino de hoje · Ficha ${fc.coach ? `de ${fc.coach}` : 'do coach'}` : 'Treino de hoje · Plano do app';
  const semFichaDoCoach = papel === 'aluno' && !fc && !andamento;

  return (
    <section className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-primary-400 via-primary-500 to-primary-700 p-4 text-white shadow-xl shadow-primary-700/30" data-testid="heroi-treino">
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/20 blur-2xl"></div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-white/85">{rotulo}</p>
      <h2 className="relative mt-1 font-heading text-[28px] font-extrabold leading-tight">{title}</h2>
      <p className="mt-0.5 text-xs text-white/70">{subtitle}</p>
      {semFichaDoCoach && <p className="mt-1 text-xs font-medium text-white/90" data-testid="sem-ficha-coach">Seu coach ainda não enviou a ficha. Até lá, use o plano do app.</p>}

      {nomesExercicios.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" data-testid="exercicios-hoje">
          {nomesExercicios.slice(0, 2).map((n) => (
            <li key={n} className="max-w-full truncate rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium" title={n}>{n}</li>
          ))}
          {nomesExercicios.length > 2 && <li className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium">+{nomesExercicios.length - 2}</li>}
        </ul>
      )}

      <button
        onClick={() => navigate('/workout')}
        className="relative mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ffffff] py-3.5 text-base font-extrabold text-[#c2410c] shadow-lg transition active:scale-[0.98]"
      >
        <i className="ri-play-fill text-lg"></i>
        {andamento ? 'Continuar treino' : 'Iniciar treino'}
      </button>

      {opcoes.length > 1 && !andamento && (
        <div className="mt-2">
          <button onClick={() => setTrocando((v) => !v)} className="inline-flex items-center gap-2 text-sm font-semibold text-white/90" data-testid="mudar-treino" aria-expanded={trocando}>
            <i className="ri-shuffle-line"></i>Mudar treino
          </button>
          {trocando && (
            <ul className="mt-2 flex flex-col gap-1.5" data-testid="lista-treinos">
              {opcoes.map((o, i) => (
                <li key={i}>
                  <button onClick={() => escolherTreino(o)} className="w-full rounded-lg bg-background-50/10 px-3 py-2 text-left text-sm">{o.titulo}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
