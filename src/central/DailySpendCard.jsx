import React from 'react';
import { utilBarColor } from './utilBarColor';
import { freeLimitOf } from './matrizUsage';
import { getUsage } from '@/services/api';

/**
 * Percentual de uso do limite gratuito de um provedor.
 * Aceita pct/percent/percentual direto ou calcula used/limit.
 */
function percentual(provider) {
  const direto = provider?.pct ?? provider?.percent ?? provider?.percentual;
  if (direto !== undefined && direto !== null && direto !== '') return Number(direto) || 0;
  const used = Number(provider?.used ?? provider?.usage ?? provider?.requests ?? 0) || 0;
  // Limite gratuito real da matriz (dados da matriz), que vem em /api/usage (parte 2).
  const limit = Number(provider?.limit ?? provider?.freeLimit ?? provider?.free_limit ?? provider?.max ?? 0) || 0;
  if (limit > 0) return (used / limit) * 100;
  // Sem limite informado pela API, usa o limite grátis da matriz (parte 2).
  const daMatriz = freeLimitOf(provider?.name || provider?.provider || provider?.model);
  if (daMatriz > 0) return (used / daMatriz) * 100;
  return 0;
}

/**
 * Componente DailySpendCard - Exibe o uso de cada provedor de IA.
 * Cores: >70% amarelo, >90% vermelho.
 */
const DailySpendCard = () => {
  const [usageData, setUsageData] = React.useState([]);
  const [status, setStatus] = React.useState('loading');

  React.useEffect(() => {
    let cancelado = false;
    const fetchUsage = async () => {
      try {
        // getUsage (parte 2) consulta /api/usage e devolve { providers: [...] } com uso e limite grátis por IA.
        const resp = await getUsage();
        if (cancelado) return;
        if (resp.error || !resp.data) {
          console.error('Falha ao consultar /api/usage:', resp.error);
          setStatus('error');
          return;
        }
        const bruto = resp.data;
        const list = Array.isArray(bruto)
          ? bruto
          : (Array.isArray(bruto?.providers) ? bruto.providers : null);
        if (!list) {
          console.error('/api/usage nao devolveu a lista de provedores.');
          setStatus('error');
          return;
        }
        setUsageData(list);
        setStatus('ready');
      } catch {
        if (cancelado) return;
        console.error('Erro ao carregar uso das IAs.');
        setStatus('error');
      }
    };
    fetchUsage();
    // Atualiza o gasto do dia quando a aba volta a ficar visível.
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') fetchUsage();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      cancelado = true;
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, []);

  if (status === 'loading') {
    return (
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Gasto de hoje</h2>
        <p className="text-slate-500 text-sm">Carregando uso das IAs...</p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Gasto de hoje</h2>
        <p className="text-red-600 text-sm">
          Não foi possível carregar o uso das IAs. Confira seu acesso e tente atualizar a página.
        </p>
      </div>
    );
  }

  if (!Array.isArray(usageData) || usageData.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Gasto de hoje</h2>
        <p className="text-slate-500 text-sm">Nenhum provedor com uso hoje.</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5">
      <h2 className="font-semibold text-slate-900 mb-4">Gasto de hoje</h2>
      <p className="text-slate-500 text-xs mb-3">
        Gasto de hoje — uso do limite grátis de cada IA (dados da matriz): amarelo acima de 70%, vermelho acima de 90%.
      </p>
      <div className="space-y-3">
        {usageData.map((provider) => {
          const pct = Number(percentual(provider) ?? 0);
          const nome = provider?.name || provider?.provider || provider?.model || 'Provedor';
          return (
          <div key={provider?.id || nome} className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-slate-700 font-medium">{nome}</span>
              <span className="text-slate-500" aria-hidden="true">{Math.round(pct)}%</span>
            </div>
            <div
              className="relative h-2 rounded-full bg-slate-100 overflow-hidden"
              role="progressbar"
              aria-label={`Uso de ${nome}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
              aria-valuetext={`${Math.round(pct)}% do limite grátis`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${utilBarColor(pct)}`}
                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
              ></div>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
};

export default React.memo(DailySpendCard);
