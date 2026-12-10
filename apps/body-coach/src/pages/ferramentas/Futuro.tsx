import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import CorpoRealista from '@/pages/evolution/corpo3d/CorpoRealista';
import { gorduraFutura, medidasFuturas, projetar } from '@/lib/superpoderes';
import { useCorpoBase } from './useCorpoBase';

const kg = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`;
const dataBr = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

// Você em 12 semanas: arraste e veja o SEU corpo mudar semana a semana, no ritmo real da sua balança.
export default function Futuro() {
  const { valores, gordura, sexo, altura, avatar, pesos, goalWeight, loading } = useCorpoBase();
  const [semanas, setSemanas] = useState(12);
  const base = useMemo(() => projetar(pesos, 1, goalWeight), [pesos, goalWeight]);
  const p = useMemo(() => projetar(pesos, Math.max(1, semanas), goalWeight), [pesos, semanas, goalWeight]);
  const kgAgora = semanas === 0 || !p ? base?.kgHoje ?? 0 : p.kgFinal;
  const v = useMemo(() => (p && semanas > 0 ? medidasFuturas({ ...valores, peso: valores.peso ?? p.kgHoje }, p.kgHoje, p.kgFinal) : valores), [valores, p, semanas]);
  const g = p && semanas > 0 ? gorduraFutura(gordura, p.kgHoje, p.kgFinal) : gordura;

  return (
    <div className="space-y-3" data-testid="futuro">
      {loading ? <p className="text-sm text-foreground-500">Carregando…</p> : !p ? (
        <Card>
          <p className="font-heading text-lg font-bold text-foreground-950">Veja o seu corpo daqui a 12 semanas</p>
          <p className="mt-1 text-sm text-foreground-700">Registre o peso pelo menos 2 vezes, com uma semana de diferença. A projeção usa a sua balança de verdade, não um chute.</p>
          <Link to="/evolution?aba=corpo" className="mt-3 block rounded-xl bg-primary-500 py-3 text-center text-sm font-bold text-background-50">Registrar peso</Link>
        </Card>
      ) : (
        <>
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-500">{semanas === 0 ? 'Você hoje' : `Você em ${semanas} semana${semanas > 1 ? 's' : ''}`}</p>
            <p className="font-heading text-4xl font-extrabold text-foreground-950" data-testid="futuro-kg">{kg(kgAgora)}</p>
            <p className="text-sm text-foreground-600">{semanas > 0 ? <>{p.kgFinal < p.kgHoje ? '−' : '+'}{kg(Math.abs(p.kgFinal - p.kgHoje))}{g != null ? ` · ${String(g).replace('.', ',')}% de gordura` : ''}</> : g != null ? `${String(g).replace('.', ',')}% de gordura` : 'Arraste para ver o futuro'}</p>
          </div>
          <CorpoRealista valores={v} sexo={sexo} altura={altura} gordura={g} avatar={avatar} semMarcas alto legenda={semanas === 0 ? 'Seu corpo com as suas medidas de hoje.' : 'Projeção no seu ritmo das últimas semanas.'} />
          <div className="rounded-2xl bg-background-100 p-4">
            <div className="flex justify-between text-xs font-semibold text-foreground-500"><span>Hoje</span><span>12 sem.</span><span>24 sem.</span></div>
            <input type="range" min={0} max={24} step={1} value={semanas} onChange={(e) => setSemanas(Number(e.target.value))} aria-label="Semanas no futuro" data-testid="futuro-semanas" className="mt-1 w-full accent-[#f97316]" />
            <p className="mt-1 text-center text-xs text-foreground-500">Arraste e veja o corpo mudar</p>
          </div>
          <Card>
            {p.dataAlvo && goalWeight ? (
              <p className="text-sm text-foreground-800">No ritmo atual ({String(p.porSemana).replace('.', ',')} kg por semana) você chega a <b>{kg(goalWeight)}</b> por volta de <b data-testid="futuro-data">{dataBr(p.dataAlvo)}</b>.</p>
            ) : (
              <p className="text-sm text-foreground-800">{Math.abs(p.porSemana) < 0.05 ? 'Seu peso está estável. Para o corpo mudar, mude o ritmo da semana: treino e comida.' : `Seu ritmo: ${String(p.porSemana).replace('.', ',')} kg por semana.`}</p>
            )}
            {p.limitada && <p className="mt-2 text-xs text-amber-700">Seu ritmo das últimas semanas foi rápido demais para manter com saúde; a projeção usa um ritmo seguro.</p>}
            <p className="mt-2 text-xs text-foreground-500">Pelas suas {p.pontosUsados} pesagens das últimas 8 semanas. É uma estimativa; cada corpo responde de um jeito.</p>
          </Card>
          <CompartilharCartao rotulo="Postar a minha meta" texto="Meu corpo daqui a 12 semanas, pelo Body Coach. Me cobra! 💪" dados={{ titulo: 'Eu daqui a 12 semanas', data: new Date(), destaque: p.dataAlvo && goalWeight ? `Meta de ${kg(goalWeight)} até ${dataBr(p.dataAlvo)}` : `${kg(p.kgFinal)} em 12 semanas`, itens: [{ rotulo: 'hoje', valor: kg(p.kgHoje) }, { rotulo: 'em 12 semanas', valor: kg(p.kgHoje + p.porSemana * 12) }, { rotulo: 'por semana', valor: `${String(p.porSemana).replace('.', ',')} kg` }, { rotulo: 'pesagens', valor: String(p.pontosUsados) }] }} />
        </>
      )}
    </div>
  );
}
