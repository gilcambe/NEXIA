import { useEffect, useState } from 'react';
import { chatApi } from '@/lib/chat';
import { ICONE_HABITO, type Habito } from '@/lib/habitos';

// Aluno: os hábitos que o coach passou, para marcar hoje. Some quando o coach não passou nenhum.
export default function HabitosHoje() {
  const [metas, setMetas] = useState<Habito[]>([]);
  const [feitos, setFeitos] = useState<string[]>([]);
  const [semana, setSemana] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    chatApi<{ metas: Habito[]; hoje: string[]; semana?: number | null }>({ acao: 'habitos_meus' })
      .then((r) => { if (vivo) { setMetas(r.metas || []); setFeitos(r.hoje || []); setSemana(r.semana ?? null); } }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  if (!metas.length) return null;

  const marcar = async (id: string) => {
    const feito = !feitos.includes(id);
    setFeitos((f) => (feito ? [...f, id] : f.filter((x) => x !== id))); // responde na hora; o servidor confirma
    try { const r = await chatApi<{ hoje: string[]; semana?: number | null }>({ acao: 'habito_marcar', id, feito }); setFeitos(r.hoje); setSemana(r.semana ?? null); }
    catch { setFeitos((f) => (feito ? f.filter((x) => x !== id) : [...f, id])); }
  };
  const n = feitos.filter((id) => metas.some((m) => m.id === id)).length;
  return (
    <section className="rounded-[20px] border border-background-200 bg-background-50 p-3" data-testid="habitos-hoje">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-foreground-900"><i className="ri-checkbox-multiple-line mr-1 text-primary-600"></i>Hábitos de hoje</p>
        <p className="text-xs text-foreground-500">{n} de {metas.length}{semana != null ? ` · semana ${semana}%` : ''}</p>
      </div>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {metas.map((m) => {
          const ok = feitos.includes(m.id);
          return (
            <li key={m.id}>
              <button type="button" onClick={() => void marcar(m.id)} aria-pressed={ok} className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm ${ok ? 'border-primary-300 bg-primary-50 text-foreground-900' : 'border-background-200 text-foreground-800'}`}>
                <i className={`${ok ? 'ri-checkbox-circle-fill text-primary-600' : 'ri-checkbox-blank-circle-line text-foreground-400'} text-lg`}></i>
                <i className={`${ICONE_HABITO[m.icone]} text-foreground-500`}></i>
                <span className={`min-w-0 flex-1 ${ok ? 'line-through decoration-primary-400' : ''}`}>{m.nome}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
