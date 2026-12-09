import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/components/feature/AuthContext';
import { useReadiness } from '@/components/feature/ReadinessContext';
import { useNutrition } from '@/components/feature/NutritionContext';
import DailyCheckIn from './components/DailyCheckIn';
import TodayCard from './components/TodayCard';
import AvisoAnamnese from './components/AvisoAnamnese';
import AvisoFotos from './components/AvisoFotos';
import BaixarApp from '@/components/feature/BaixarApp';

// Tela Hoje (redesign, blueprint A1 de 09/12/2026): responde "o que eu faço agora?".
// Um herói (o treino do dia, com a ficha do coach quando houver), 3 atalhos (Nutrição, Água, Check-in)
// e no máximo um aviso. O resto mudou de endereço: recuperação, convites, avisos no celular e
// avaliar o app ficam em Ferramentas; o Perfil abre pelo avatar.
export default function Home() {
  const { profile, user, loading } = useAuth();
  const { hasCheckedToday, result } = useReadiness();
  const { totals, targets, water, waterGoal, addWater } = useNutrition();
  const navigate = useNavigate();
  const [fazendoCheckin, setFazendoCheckin] = useState(false);

  // Quem ainda não montou o plano vai uma vez para o passo a passo de 1 minuto.
  useEffect(() => {
    if (loading || !user || !profile || profile.onboarding) return;
    const chave = `bc_ob_oferecido_${user.id}`;
    try {
      if (localStorage.getItem(chave)) return;
      localStorage.setItem(chave, '1');
    } catch { return; }
    navigate('/onboarding');
  }, [loading, user, profile, navigate]);

  const now = new Date();
  const dateStr = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const firstName = profile?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'Atleta';
  const hora = now.getHours();
  const saudacao = hora < 5 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const tile = 'flex min-w-0 flex-col justify-between gap-1 rounded-2xl border border-background-200 bg-background-50 p-3';

  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="hoje">
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate font-heading text-xl font-bold leading-tight text-foreground-950">
            {saudacao}, <span className="capitalize">{firstName}</span>
          </h1>
          <p className="text-xs font-medium text-foreground-500">{dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <BaixarApp />
          <Link to="/profile" aria-label="Abrir perfil" data-testid="avatar" className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-primary-100 font-semibold text-primary-700">
            {profile?.photo_data ? <img src={profile.photo_data} alt="" className="h-full w-full object-cover" /> : firstName.slice(0, 1).toUpperCase()}
          </Link>
        </div>
      </header>

      <TodayCard />

      <div className="grid grid-cols-3 gap-2" data-testid="atalhos-hoje">
        <Link to="/nutrition" className={tile}>
          <span className="text-xs font-semibold text-foreground-600">Nutrição</span>
          <span className="font-heading text-lg font-bold leading-none text-foreground-950">{Math.round(totals.calories).toLocaleString('pt-BR')}</span>
          <span className="truncate text-[11px] text-foreground-500">de {targets.calories.toLocaleString('pt-BR')} kcal</span>
        </Link>
        <div className={tile}>
          <span className="text-xs font-semibold text-foreground-600">Água</span>
          <span className="font-heading text-lg font-bold leading-none text-foreground-950">{water.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}<span className="text-xs font-medium text-foreground-500"> / {waterGoal} L</span></span>
          <button type="button" onClick={() => addWater(0.25)} aria-label="Bebi um copo de água (250 ml)" className="rounded-lg bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800">+ copo</button>
        </div>
        <button type="button" onClick={() => setFazendoCheckin((v) => !v)} aria-expanded={fazendoCheckin} className={`${tile} text-left`} data-testid="tile-checkin">
          <span className="text-xs font-semibold text-foreground-600">Check-in</span>
          <span className="text-[11px] text-foreground-500">{hasCheckedToday ? `Prontidão ${result?.score ?? '—'}` : 'Leva 1 min'}</span>
          <span className={`rounded-lg px-2 py-1 text-center text-xs font-semibold ${hasCheckedToday ? 'bg-emerald-100 text-emerald-800' : 'bg-primary-100 text-primary-700'}`}>{hasCheckedToday ? 'Feito ✓' : 'Fazer agora'}</span>
        </button>
      </div>
      {fazendoCheckin && !hasCheckedToday && <DailyCheckIn />}

      {/* Um aviso por vez: primeiro o plano; depois anamnese ou fotos (cada um só aparece quando falta). */}
      {profile && !profile.onboarding ? (
        <Link to="/onboarding" className="flex items-center gap-3 rounded-2xl border border-primary-300 bg-primary-100 p-3">
          <i className="ri-magic-line text-xl text-primary-600"></i>
          <span className="min-w-0 flex-1 text-sm font-semibold text-foreground-950">Monte seu plano em 1 minuto</span>
          <i className="ri-arrow-right-s-line text-xl text-primary-700"></i>
        </Link>
      ) : (
        <>
          <AvisoAnamnese />
          <AvisoFotos />
        </>
      )}

      <Link to="/ferramentas" className="mt-auto py-1 text-center text-xs font-medium text-foreground-500 underline" data-testid="ir-ferramentas">
        Ferramentas, convites e mais
      </Link>
    </div>
  );
}
