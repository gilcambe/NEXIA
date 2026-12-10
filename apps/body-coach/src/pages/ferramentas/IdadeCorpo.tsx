import { useEffect, useMemo, useState } from 'react';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import { useAuth } from '@/components/feature/AuthContext';
import { listUserDocs } from '@/lib/userData';
import { carregarTreinos } from '@/lib/ferramentas/useHistorico';
import { gorduraPeloImc, idadeDoCorpo } from '@/lib/idadeCorpo';
import { useCorpoBase } from './useCorpoBase';

// Idade do corpo: "seu corpo tem X anos" e o que fazer para rejuvenescer. Feito para postar e desafiar os amigos.
export default function IdadeCorpo() {
  const { user, profile } = useAuth();
  const { valores, gordura, sexo, altura, pesos } = useCorpoBase();
  const [extra, setExtra] = useState<{ fc: number | null; sono: number | null; treinos: number } | null>(null);
  const [idadeManual, setIdadeManual] = useState('');
  useEffect(() => {
    if (!user) return;
    void (async () => {
      const cs = await listUserDocs<{ rhr?: number | null; sleep_hours?: number | null }>(user.id, 'daily_readiness', 'check_in_date', 'desc').catch(() => []);
      const ult = cs.slice(0, 14);
      const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
      const fc = media(ult.map((c) => Number(c.rhr)).filter((n) => n > 30 && n < 120));
      const sono = media(ult.map((c) => Number(c.sleep_hours)).filter((n) => n > 2 && n < 14));
      const t = await carregarTreinos(user.id).catch(() => []);
      const desde = Date.now() - 28 * 86400000;
      const treinos = t.filter((w) => Date.parse(w.done_at) >= desde).length / 4;
      setExtra({ fc: fc && Math.round(fc), sono: sono && Math.round(sono * 10) / 10, treinos: Math.round(treinos * 10) / 10 });
    })();
  }, [user]);
  const onb = (profile as unknown as { onboarding?: { age?: number; idade?: number } } | null)?.onboarding;
  const idadeReal = Number(idadeManual) || Number(onb?.age ?? onb?.idade) || 0;
  const s: 'M' | 'F' = sexo === 'F' ? 'F' : 'M';
  const peso = pesos[pesos.length - 1]?.kg ?? valores.peso;
  const g = gordura ?? (peso && altura && idadeReal ? gorduraPeloImc(peso, altura, idadeReal, s) : null);
  const r = useMemo(() => (idadeReal && extra ? idadeDoCorpo({ idade: idadeReal, sexo: s, gordura: g, cinturaCm: valores.cintura ?? null, alturaCm: altura, fcRepouso: extra.fc, sonoH: extra.sono, treinosSemana: extra.treinos }) : null), [idadeReal, extra, s, g, valores.cintura, altura]);

  return (
    <div className="space-y-3" data-testid="idade-corpo">
      {!idadeReal && (
        <Card>
          <label className="block text-sm font-semibold text-foreground-900">Qual a sua idade?
            <input type="number" inputMode="numeric" value={idadeManual} onChange={(e) => setIdadeManual(e.target.value)} className="mt-1 w-full rounded-xl border border-background-200 bg-background-50 px-3 py-3 text-lg" />
          </label>
        </Card>
      )}
      {r && (
        <>
          <div className="relative overflow-hidden rounded-[28px] bg-[radial-gradient(circle_at_30%_20%,#7c3aed,#1e1b4b_60%,#0b0f17)] p-6 text-center text-white">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/70">Seu corpo tem</p>
            <p className="bc-surgir font-heading text-8xl font-extrabold leading-none" data-testid="idade-corpo-valor">{r.idade}</p>
            <p className="text-lg font-semibold">anos</p>
            <p className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-bold ${r.diferenca <= 0 ? 'bg-emerald-400/20 text-emerald-300' : 'bg-rose-400/20 text-rose-300'}`}>
              {r.diferenca === 0 ? 'Igual à sua idade' : r.diferenca < 0 ? `${-r.diferenca} anos mais jovem que a sua idade` : `${r.diferenca} anos a mais que a sua idade`}
            </p>
          </div>
          {r.alavancas.length > 0 && (
            <Card>
              <h3 className="font-heading text-base font-bold text-foreground-950">Como rejuvenescer</h3>
              <ul className="mt-2 space-y-2">{r.alavancas.map((a) => <li key={a.id} className="flex items-center gap-3 text-sm text-foreground-800"><span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 font-heading text-sm font-extrabold text-emerald-700">−{String(a.anos).replace('.', ',')}</span>{a.texto}</li>)}</ul>
            </Card>
          )}
          <CompartilharCartao rotulo="Postar e desafiar os amigos" texto="Meu corpo tem essa idade. E o seu? Descubra no Body Coach 👇" dados={{ titulo: 'Idade do corpo', data: new Date(), destaque: `Meu corpo tem ${r.idade} anos`, itens: [{ rotulo: 'idade real', valor: String(idadeReal) }, { rotulo: 'idade do corpo', valor: String(r.idade) }, { rotulo: 'diferença', valor: `${r.diferenca > 0 ? '+' : ''}${r.diferenca}` }, { rotulo: 'treinos/semana', valor: String(extra?.treinos ?? 0).replace('.', ',') }] }} />
          <p className="text-xs text-foreground-500">Estimativa com {r.usados} sinais (gordura, cintura, batimento em repouso, sono e treinos). Não é exame médico. Quanto mais check-ins e medidas, mais precisa.</p>
        </>
      )}
    </div>
  );
}
