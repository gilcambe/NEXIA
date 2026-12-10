import { useState } from 'react';
import { useNutrition } from '@/components/feature/NutritionContext';
import Card from '@/components/base/Card';
import MacroSummary from './components/MacroSummary';
import MealList from './components/MealList';
import WaterTracker from './components/WaterTracker';
import WeeklyTrend from './components/WeeklyTrend';
import AddMealModal from './components/AddMealModal';
import CardapioDoDia from './components/CardapioDoDia';
import PlanoNutricionista from './components/PlanoNutricionista';
import LembretesRefeicoes from './components/LembretesRefeicoes';
import AjusteSemanal from './components/AjusteSemanal';
import ReceitaIA from './components/ReceitaIA';
import ReceitasProntas from './components/ReceitasProntas';
import TrocarAlimentoLivre from './components/TrocarAlimentoLivre';
import ComerFora from './components/ComerFora';
import BebidaFimDeSemana from './components/BebidaFimDeSemana';
import { RefeicaoRapida } from './components/RefeicaoRapida';
import Favoritas from './components/Favoritas';
import AjudaRefeicao from './components/AjudaRefeicao';
import Abas, { useAba } from '@/components/base/Abas';

const ABAS = [
  { id: 'hoje', label: 'Hoje', icone: 'ri-restaurant-2-line' },
  { id: 'cardapio', label: 'Cardápio', icone: 'ri-book-open-line' },
  { id: 'ferramentas', label: 'Ideias', icone: 'ri-magic-line' },
] as const;

const FERRAMENTAS = [
  { id: 'rapida', label: 'Comi algo', icone: 'ri-restaurant-line' },
  { id: 'receita', label: 'Receita IA', icone: 'ri-bowl-line' },
  { id: 'ajuste', label: 'Ajuste', icone: 'ri-scales-3-line' },
  { id: 'tendencia', label: 'Semana', icone: 'ri-line-chart-line' },
  { id: 'receitas', label: 'Receitas fit', icone: 'ri-book-2-line' },
  { id: 'trocar', label: 'Trocar', icone: 'ri-arrow-left-right-line' },
  { id: 'fora', label: 'Comer fora', icone: 'ri-store-2-line' },
  { id: 'bebida', label: 'Bebida', icone: 'ri-goblet-line' },
] as const;

// Horários de refeição compactos (blueprint A5): no lugar do vazio grande, 4 linhas com "+".
// A refeição registrada cai na linha pelo horário em que foi anotada.
const HORARIOS = [
  { nome: 'Café da manhã', sugestao: 'sugestão 7h–9h', de: 0, ate: 10.5 },
  { nome: 'Almoço', sugestao: 'sugestão 12h–14h', de: 10.5, ate: 15 },
  { nome: 'Lanche', sugestao: 'sugestão 16h', de: 15, ate: 18.5 },
  { nome: 'Jantar', sugestao: 'sugestão 20h', de: 18.5, ate: 24 },
];
function horaDe(t: string) { const [h, m] = String(t || '').split(':').map(Number); return (Number.isFinite(h) ? h : 12) + (Number.isFinite(m) ? m / 60 : 0); }
function Horarios({ meals, onAdd }: { meals: { id: string; name: string; time: string; calories: number }[]; onAdd: () => void }) {
  return (
    <ul className="divide-y divide-background-200" data-testid="horarios-refeicao">
      {HORARIOS.map((h) => {
        const itens = meals.filter((m) => { const x = horaDe(m.time); return x >= h.de && x < h.ate; });
        const kcal = Math.round(itens.reduce((t, m) => t + (m.calories || 0), 0));
        return (
          <li key={h.nome} className="flex items-center gap-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-background-100 text-foreground-600"><i className="ri-restaurant-line"></i></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground-950">{h.nome}</span>
              <span className="block truncate text-xs text-foreground-500">{itens.length ? itens.map((m) => m.name).join(', ') : h.sugestao}</span>
            </span>
            {kcal > 0 && <span className="text-xs font-semibold text-foreground-700">{kcal} kcal</span>}
            <button type="button" onClick={onAdd} aria-label={`Registrar ${h.nome}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-lg text-primary-700"><i className="ri-add-line"></i></button>
          </li>
        );
      })}
    </ul>
  );
}

export default function Nutrition() {
  const { meals, water, waterGoal, targets, addMeal, removeMeal, addWater, resetWater, loading, error, reload } = useNutrition();
  const [showAdd, setShowAdd] = useState(false);
  const [aba, setAba] = useAba(ABAS.map((a) => a.id), 'hoje');
  const [ferramenta, setFerramenta] = useState<(typeof FERRAMENTAS)[number]['id']>('rapida');

  const mealCount = meals.length;

  return (
    <div className="flex flex-1 flex-col gap-2 pb-16 alto:gap-2.5 lg:pb-0">
      {/* Registrar refeição fixo na zona do polegar (blueprint A5) */}
      <button onClick={() => setShowAdd(true)} data-testid="registrar-refeicao" className="fixed inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-30 flex items-center justify-center gap-2 rounded-xl bg-primary-600 py-3.5 text-base font-semibold text-background-50 shadow-lg lg:static lg:shadow-none">
        <i className="ri-add-line text-lg"></i>Registrar refeição
      </button>
      <h1 className="font-heading text-xl font-bold text-foreground-950">Nutrição</h1>

      <Abas abas={ABAS} atual={aba} onMudar={setAba} rotulo="Partes da nutrição" />

      {/* Hoje: o que comeu, quanto falta e a água. O resto fica nas outras abas, sem rolar. */}
      {aba === 'hoje' && (
        <>
          <Card padding="p-3">
            <MacroSummary meals={meals} targets={targets} />
          </Card>
          <Favoritas />
          <Card padding="p-3" className="flex flex-1 flex-col">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-semibold text-foreground-950">Refeições de hoje</h2>
              <span className="text-xs text-foreground-400">{mealCount ? `${mealCount} registradas` : 'nenhuma ainda'}</span>
            </div>
            {error && !loading ? (
              <div className="rounded-lg bg-primary-100/70 p-3 text-center">
                <p className="text-sm text-foreground-700">{error}</p>
                <button
                  onClick={reload}
                  className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary-500 px-4 py-2 text-sm font-semibold text-background-50 transition hover:bg-primary-600"
                >
                  <i className="ri-refresh-line"></i>
                  Tentar novamente
                </button>
              </div>
            ) : loading ? (
              <div className="flex items-center justify-center gap-2 p-3 text-sm text-foreground-500">
                <i className="ri-loader-4-line animate-spin"></i>
                Carregando...
              </div>
            ) : (
              <>
                <Horarios meals={meals} onAdd={() => setShowAdd(true)} />
                {meals.length > 0 && <details className="text-sm"><summary className="cursor-pointer py-1 text-xs font-medium text-foreground-500">Ver ou apagar o que registrou ({meals.length})</summary><MealList meals={meals} onRemove={removeMeal} /></details>}
              </>
            )}
            <div className="mt-auto border-t border-background-200 pt-2">
              <WaterTracker consumed={water} goal={waterGoal} onAdd={addWater} onReset={resetWater} />
            </div>
          </Card>
        </>
      )}

      {aba === 'cardapio' && (
        <>
          <CardapioDoDia />
          <PlanoNutricionista />
          <LembretesRefeicoes />
        </>
      )}

      {/* Ideias: uma ferramenta por vez, escolhida numa grade de 4 (cabe sem rolar). */}
      {aba === 'ferramentas' && (
        <>
          {/* "O que comer agora" saiu da aba Hoje (tela limpa) e abre aqui primeiro */}
          <AjudaRefeicao />
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Ferramentas de nutrição">
            {FERRAMENTAS.map((f) => (
              <button key={f.id} type="button" onClick={() => setFerramenta(f.id)} aria-pressed={ferramenta === f.id} className={`flex flex-col items-center gap-0.5 rounded-xl border px-1 py-1.5 text-[11px] font-medium leading-tight ${ferramenta === f.id ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-background-200 bg-background-50 text-foreground-600'}`}>
                <i className={`${f.icone} text-lg`}></i>{f.label}
              </button>
            ))}
          </div>
          {ferramenta === 'rapida' && <RefeicaoRapida />}
          {ferramenta === 'receita' && <ReceitaIA />}
          {ferramenta === 'receitas' && <ReceitasProntas />}
          {ferramenta === 'trocar' && <TrocarAlimentoLivre />}
          {ferramenta === 'fora' && <ComerFora />}
          {ferramenta === 'bebida' && <BebidaFimDeSemana />}
          {ferramenta === 'ajuste' && <AjusteSemanal />}
          {ferramenta === 'tendencia' && (
            <Card padding="p-3">
              <div className="mb-2 flex items-center gap-2">
                <i className="ri-line-chart-line text-lg text-primary-500"></i>
                <h2 className="font-heading text-sm font-semibold text-foreground-950">Tendência semanal</h2>
              </div>
              <WeeklyTrend />
            </Card>
          )}
        </>
      )}

      {showAdd && <AddMealModal onClose={() => setShowAdd(false)} onAdd={addMeal} />}
    </div>
  );
}