import { useEffect, useMemo, useState } from 'react';
import Card from '@/components/base/Card';
import { useAuth } from '@/components/feature/AuthContext';
import CorpoRealista from '@/pages/evolution/corpo3d/CorpoRealista';
import { carregarTreinos } from '@/lib/ferramentas/useHistorico';
import { calcularRecuperacao, GRUPOS_RECUPE } from '@/lib/recuperacao';
import { EXERCICIOS } from '@/lib/exerciseDb';
import { corRecuperacao } from '@/lib/superpoderes';
import type { ParteCorpo } from '@/lib/avaliacao/corpoRealista';
import { useCorpoBase } from './useCorpoBase';

// Partes do corpo realista e os grupos musculares de cada uma (a pior recuperação manda na cor).
const PARTES: Record<ParteCorpo, string[]> = { ombro: ['ombros', 'costas'], torax: ['peito'], cintura: ['abdomen'], quadril: ['gluteos'], coxa: ['quadriceps', 'posterior'], panturrilha: ['panturrilha'] };

// Corpo vivo: o seu corpo, com cada músculo brilhando de vermelho (cansado) a verde (pronto).
export default function CorpoVivo() {
  const { user } = useAuth();
  const { valores, gordura, sexo, altura, avatar } = useCorpoBase();
  const [rec, setRec] = useState<Record<string, number> | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  useEffect(() => { if (user) void carregarTreinos(user.id).then((t) => setRec(calcularRecuperacao(t))).catch(() => setRec(calcularRecuperacao([]))); }, [user]);
  const brilho = useMemo(() => {
    if (!rec) return {};
    const b: Partial<Record<ParteCorpo, string>> = {};
    for (const [p, gs] of Object.entries(PARTES) as [ParteCorpo, string[]][]) b[p] = corRecuperacao(Math.min(...gs.map((x) => rec[x] ?? 100)));
    return b;
  }, [rec]);
  const prontos = rec ? GRUPOS_RECUPE.filter((g) => (rec[g.id] ?? 100) >= 80).length : 0;
  const cansados = rec ? GRUPOS_RECUPE.filter((g) => (rec[g.id] ?? 100) < 50).map((g) => g.rotulo) : [];
  const g = escolhido ? GRUPOS_RECUPE.find((x) => x.id === escolhido) : null;
  const sugestoes = g ? EXERCICIOS.filter((e) => e.grupo === g.id).slice(0, 4) : [];

  return (
    <div className="space-y-3" data-testid="corpo-vivo">
      <div className="text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-primary-500">Seu corpo agora</p>
        <p className="font-heading text-2xl font-extrabold text-foreground-950">{rec ? `${prontos} de ${GRUPOS_RECUPE.length} músculos prontos` : 'Calculando…'}</p>
        {cansados.length > 0 && <p className="text-sm text-foreground-600">Descanse hoje: {cansados.join(', ')}</p>}
      </div>
      <CorpoRealista valores={valores} sexo={sexo} altura={altura} gordura={gordura} avatar={avatar} brilho={brilho} semMarcas alto legenda="Cor pelas séries que você fez nos últimos 4 dias." />
      <div className="flex items-center justify-center gap-3 text-xs font-semibold text-foreground-600">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: corRecuperacao(10) }} />Cansado</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: corRecuperacao(60) }} />Quase</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: corRecuperacao(100) }} />Pronto</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {GRUPOS_RECUPE.map((x) => {
          const pct = rec?.[x.id] ?? 100;
          return (
            <button key={x.id} type="button" onClick={() => setEscolhido(x.id === escolhido ? null : x.id)} aria-pressed={escolhido === x.id}
              className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left ${escolhido === x.id ? 'border-primary-500 bg-primary-50' : 'border-background-200 bg-background-50'}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: corRecuperacao(pct) }} />
              <span className="flex-1 text-sm font-semibold text-foreground-900">{x.rotulo}</span>
              <span className="text-xs font-bold text-foreground-600">{pct}%</span>
            </button>
          );
        })}
      </div>
      {g && (
        <Card>
          <p className="font-heading text-base font-bold text-foreground-950">{g.rotulo}: {(rec?.[g.id] ?? 100) >= 80 ? 'pronto para treinar' : (rec?.[g.id] ?? 100) >= 50 ? 'só treino leve' : 'deixe descansar hoje'}</p>
          <ul className="mt-2 space-y-1">{sugestoes.map((e) => <li key={e.id} className="flex items-center gap-2 text-sm text-foreground-800"><i className="ri-arrow-right-s-line text-primary-500"></i>{e.nome}</li>)}</ul>
        </Card>
      )}
    </div>
  );
}
