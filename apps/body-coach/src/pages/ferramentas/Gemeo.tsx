import { useMemo, useState } from 'react';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import CorpoRealista from '@/pages/evolution/corpo3d/CorpoRealista';
import { medidasFuturas } from '@/lib/superpoderes';
import { simularGemeo, type Habitos } from '@/lib/geniais';
import { useCorpoBase } from './useCorpoBase';

const kg = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`;

function Controle({ rotulo, valor, min, max, passo, onChange, texto }: { rotulo: string; valor: number; min: number; max: number; passo: number; onChange: (n: number) => void; texto: string }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-sm"><span className="font-semibold text-foreground-900">{rotulo}</span><span className="font-heading font-bold text-primary-500">{texto}</span></span>
      <input type="range" min={min} max={max} step={passo} value={valor} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[var(--color-primary-500,#f97316)]" />
    </label>
  );
}

// Gêmeo digital: uma cópia do seu corpo que responde "e se eu...?". Mexa nos hábitos e veja o corpo mudar.
export default function Gemeo() {
  const { valores, gordura, sexo, altura, avatar, pesos, loading } = useCorpoBase();
  const kgHoje = pesos[pesos.length - 1]?.kg ?? valores.peso ?? 0;
  const [h, setH] = useState<Habitos>({ sonoH: 7, treinosSemana: 3, deficitKcal: 300, semAcucar: false, passos: 7000 });
  const [semanas, setSemanas] = useState(12);
  const muda = (p: Partial<Habitos>) => setH((x) => ({ ...x, ...p }));
  const s = useMemo(() => (kgHoje ? simularGemeo({ kg: kgHoje, gordura, sexo: sexo === 'F' ? 'F' : 'M' }, h, semanas) : null), [kgHoje, gordura, sexo, h, semanas]);
  const v = useMemo(() => (s ? medidasFuturas({ ...valores, peso: kgHoje }, kgHoje, s.kg) : valores), [valores, kgHoje, s]);

  if (loading) return <p className="text-sm text-foreground-500">Carregando…</p>;
  if (!kgHoje) return <Card><p className="text-sm text-foreground-700">Registre o seu peso em Evolução para criar o seu gêmeo digital.</p></Card>;

  return (
    <div className="space-y-3" data-testid="gemeo">
      <div className="rounded-[28px] bg-[radial-gradient(circle_at_30%_20%,#14b8a6,#0f3d3a_60%,#0b0f17)] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/70">Seu gêmeo digital</p>
        <p className="mt-1 font-heading text-2xl font-extrabold leading-tight">E se você mudasse só isso?</p>
        {s && (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/10 p-2"><p className="font-heading text-xl font-bold">{kg(s.kg)}</p><p className="text-[11px] text-white/70">em {semanas} sem.</p></div>
            <div className="rounded-xl bg-white/10 p-2"><p className="font-heading text-xl font-bold">{s.gordura != null ? `${String(s.gordura).replace('.', ',')}%` : '—'}</p><p className="text-[11px] text-white/70">gordura</p></div>
            <div className="rounded-xl bg-white/10 p-2"><p className="font-heading text-xl font-bold">{s.energia === 'alta' ? '⚡ alta' : s.energia === 'baixa' ? '🪫 baixa' : '🙂 ok'}</p><p className="text-[11px] text-white/70">energia</p></div>
          </div>
        )}
      </div>

      <CorpoRealista valores={v} sexo={sexo} altura={altura} gordura={s?.gordura ?? gordura} avatar={avatar} semMarcas alto legenda={`Hoje ${kg(kgHoje)} → gêmeo ${s ? kg(s.kg) : ''}`} />

      <Card>
        <div className="space-y-3">
          <Controle rotulo="Sono por noite" valor={h.sonoH} min={4} max={9} passo={0.5} onChange={(n) => muda({ sonoH: n })} texto={`${String(h.sonoH).replace('.', ',')} h`} />
          <Controle rotulo="Treinos por semana" valor={h.treinosSemana} min={0} max={7} passo={1} onChange={(n) => muda({ treinosSemana: n })} texto={`${h.treinosSemana}x`} />
          <Controle rotulo="Comer a menos por dia" valor={h.deficitKcal} min={0} max={1000} passo={50} onChange={(n) => muda({ deficitKcal: n })} texto={`${h.deficitKcal} kcal`} />
          <Controle rotulo="Passos por dia" valor={h.passos} min={2000} max={15000} passo={500} onChange={(n) => muda({ passos: n })} texto={h.passos.toLocaleString('pt-BR')} />
          <Controle rotulo="Daqui a" valor={semanas} min={2} max={24} passo={1} onChange={setSemanas} texto={`${semanas} semanas`} />
          <button type="button" onClick={() => muda({ semAcucar: !h.semAcucar })} aria-pressed={h.semAcucar} className={`w-full rounded-xl border py-2.5 text-sm font-semibold ${h.semAcucar ? 'border-primary-500 bg-primary-500/15 text-primary-500' : 'border-background-200 text-foreground-700'}`}>
            {h.semAcucar ? '✓ Cortei o açúcar' : 'E se eu cortar o açúcar?'}
          </button>
        </div>
      </Card>

      {s && s.textos.length > 0 && (
        <Card>
          <h3 className="font-heading text-base font-bold text-foreground-950">O que o seu gêmeo aprendeu</h3>
          <ul className="mt-2 space-y-2 text-sm text-foreground-800">{s.textos.map((t) => <li key={t} className="flex gap-2"><i className="ri-sparkling-2-line mt-0.5 text-primary-500"></i>{t}</li>)}</ul>
        </Card>
      )}

      {s && (
        <CompartilharCartao rotulo="Postar meu gêmeo" texto="Meu gêmeo digital no Body Coach mostrou onde eu chego. Bora? 💪"
          dados={{ titulo: 'Meu gêmeo digital', data: new Date(), destaque: kg(s.kg), itens: [{ rotulo: 'semanas', valor: String(semanas) }, { rotulo: 'treinos/sem', valor: `${h.treinosSemana}x` }, { rotulo: 'sono', valor: `${String(h.sonoH).replace('.', ',')} h` }, { rotulo: 'gordura', valor: s.gordura != null ? `${String(s.gordura).replace('.', ',')}%` : '—' }] }} />
      )}
      <p className="text-center text-[11px] text-foreground-500">Simulação com base em regras de gasto calórico. Não é promessa nem diagnóstico.</p>
    </div>
  );
}
