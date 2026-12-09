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
import { semanaAtual } from '@/lib/semanaTreinos';

// Tela Hoje (redesign 2, blueprint A1 de 09/12/2026): responde "o que eu faço agora?".
// Saudação com avatar, faixa da semana, o treino do dia em destaque (ficha do coach quando houver),
// 3 atalhos (Nutrição, Água, Check-in) e no máximo um aviso. Nenhuma função saiu do app:
// recuperação, convites, avisos no celular e avaliar o app ficam em Ferramentas; o Perfil abre pelo avatar.
function Barra({ pct, cor }: { pct: number; cor: string }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-background-200"><div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(3, Math.min(100, pct))}%` }}></div></div>;
}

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
  const firstName = profile?.nickname || profile?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'Atleta';
  const hora = now.getHours();
  const saudacao = hora < 5 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const semana = user?.id ? semanaAtual(user.id, now) : [];
  const feitosSemana = semana.filter((d) => d.feito).length;
  const kcal = Math.round(totals.calories);
  const tile = 'flex min-w-0 flex-col gap-2 rounded-[20px] border border-background-200/70 bg-background-50 p-3';

  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="hoje">
      <header className="flex items-center gap-3 pt-1">
        <Link to="/profile" aria-label="Abrir perfil" data-testid="avatar" className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-100 font-heading text-lg font-bold text-primary-700">
          {profile?.photo_data ? <img src={profile.photo_data} alt="" className="h-full w-full object-cover" /> : firstName.slice(0, 1).toUpperCase()}
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground-500">{dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}</p>
          <h1 className="truncate font-heading text-[22px] leading-tight text-foreground-950">
            {saudacao}, <span className="capitalize">{firstName}</span>
          </h1>
        </div>
        <BaixarApp icone />
      </header>

      {/* Faixa da semana: dias treinados (blueprint A1). */}
      <section className="rounded-[20px] border border-background-200/70 bg-background-50 px-3 py-2.5" data-testid="semana">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground-700">Sua semana</span>
          <span className="text-xs text-foreground-500">{feitosSemana} {feitosSemana === 1 ? 'treino' : 'treinos'}</span>
        </div>
        <ol className="grid grid-cols-7 gap-1">
          {semana.map((d) => (
            <li key={d.num} className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-semibold text-foreground-400">{d.letra}</span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${d.feito ? 'bg-emerald-500 text-white' : d.hoje ? 'border-2 border-primary-500 text-primary-700' : d.futuro ? 'text-foreground-400' : 'bg-background-100 text-foreground-500'}`} aria-label={`${d.num}${d.feito ? ', treinou' : ''}${d.hoje ? ', hoje' : ''}`}>
                {d.feito ? <i className="ri-check-line text-sm"></i> : d.num}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <TodayCard />

      <div className="grid grid-cols-3 gap-2" data-testid="atalhos-hoje">
        <Link to="/nutrition" className={tile}>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground-600"><i className="ri-restaurant-line text-primary-600"></i>Comida</span>
          <span className="font-heading text-xl font-extrabold leading-none text-foreground-950">{kcal.toLocaleString('pt-BR')}</span>
          <span className="-mt-1 truncate text-[11px] text-foreground-500">de {targets.calories.toLocaleString('pt-BR')} kcal</span>
          <Barra pct={(kcal / Math.max(1, targets.calories)) * 100} cor="bg-primary-500" />
        </Link>
        <div className={tile}>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground-600"><i className="ri-drop-line text-sky-500"></i>Água</span>
          <span className="font-heading text-xl font-extrabold leading-none text-foreground-950">{water.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}<span className="text-xs font-medium text-foreground-500"> / {waterGoal.toLocaleString('pt-BR')} L</span></span>
          <Barra pct={(water / Math.max(0.1, waterGoal)) * 100} cor="bg-sky-500" />
          <button type="button" onClick={() => addWater(0.25)} aria-label="Bebi um copo de água (250 ml)" className="rounded-lg bg-sky-50 py-1 text-xs font-bold text-sky-700">+ copo</button>
        </div>
        <button type="button" onClick={() => setFazendoCheckin((v) => !v)} aria-expanded={fazendoCheckin} className={`${tile} text-left`} data-testid="tile-checkin">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground-600"><i className="ri-heart-pulse-line text-rose-500"></i>Check-in</span>
          <span className="font-heading text-xl font-extrabold leading-none text-foreground-950">{hasCheckedToday ? (result?.score ?? '—') : '1 min'}</span>
          <span className="-mt-1 truncate text-[11px] text-foreground-500">{hasCheckedToday ? 'prontidão' : 'como você está'}</span>
          <span className={`rounded-lg py-1 text-center text-xs font-bold ${hasCheckedToday ? 'bg-emerald-50 text-emerald-700' : 'bg-primary-100 text-primary-700'}`}>{hasCheckedToday ? 'Feito ✓' : 'Fazer'}</span>
        </button>
      </div>
      {fazendoCheckin && !hasCheckedToday && <DailyCheckIn />}

      {/* Um aviso por vez: primeiro o plano; depois anamnese ou fotos (cada um só aparece quando falta). */}
      {profile && !profile.onboarding ? (
        <Link to="/onboarding" className="flex items-center gap-3 rounded-[20px] border border-primary-200 bg-primary-50 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-500 text-lg text-white"><i className="ri-magic-line"></i></span>
          <span className="min-w-0 flex-1 text-sm font-semibold text-foreground-950">Monte seu plano em 1 minuto</span>
          <i className="ri-arrow-right-s-line text-xl text-primary-700"></i>
        </Link>
      ) : (
        <>
          <AvisoAnamnese />
          <AvisoFotos />
        </>
      )}

      {/* Atalhos discretos para o que saiu da tela (nada some). */}
      <nav className="mt-auto flex flex-wrap justify-center gap-2 pt-1" aria-label="Mais atalhos" data-testid="ir-ferramentas">
        <Link to="/ferramentas" className="rounded-full border border-background-200 bg-background-50 px-3 py-1.5 text-xs font-semibold text-foreground-700"><i className="ri-apps-2-line mr-1"></i>Ferramentas</Link>
        <Link to="/ferramentas?aba=mais" className="rounded-full border border-background-200 bg-background-50 px-3 py-1.5 text-xs font-semibold text-foreground-700"><i className="ri-user-add-line mr-1"></i>Convidar</Link>
        <Link to="/ferramentas/loja" className="rounded-full border border-background-200 bg-background-50 px-3 py-1.5 text-xs font-semibold text-foreground-700"><i className="ri-store-2-line mr-1"></i>Loja</Link>
      </nav>
    </div>
  );
}
