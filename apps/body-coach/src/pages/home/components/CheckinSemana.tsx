import { useEffect, useState } from 'react';
import { chatApi } from '@/lib/chat';

// Aluno: check-in da semana que o coach pediu. Some quando já respondeu (mostra só uma linha de "feito").
type Tipo = 'nota' | 'numero' | 'texto';
interface Pergunta { id: string; texto: string; tipo: Tipo }

export default function CheckinSemana() {
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]);
  const [respondido, setRespondido] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [r, setR] = useState<Record<string, string | number>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let vivo = true;
    chatApi<{ perguntas: Pergunta[]; respondido: boolean }>({ acao: 'checkin_meu' }).then((x) => { if (vivo) { setPerguntas(x.perguntas || []); setRespondido(x.respondido); } }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  if (!perguntas.length) return null;
  if (respondido) return <p className="rounded-xl bg-accent-50 px-3 py-2 text-xs font-medium text-accent-800" data-testid="checkin-feito"><i className="ri-checkbox-circle-line mr-1"></i>Check-in da semana enviado ao seu coach.</p>;

  const enviar = async () => {
    setEnviando(true); setErro('');
    try { await chatApi({ acao: 'checkin_responder', respostas: r }); setRespondido(true); }
    catch (e) { setErro((e as Error).message); }
    finally { setEnviando(false); }
  };
  return (
    <section className="rounded-[20px] border border-primary-200 bg-primary-50 p-3" data-testid="checkin-semana">
      <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} className="flex w-full items-center justify-between text-left">
        <span className="text-sm font-semibold text-foreground-900"><i className="ri-survey-line mr-1 text-primary-600"></i>Check-in da semana</span>
        <span className="text-xs font-semibold text-primary-700">{aberto ? 'Fechar' : `Responder (${perguntas.length})`}</span>
      </button>
      {aberto && (
        <div className="mt-2 space-y-3">
          {perguntas.map((p) => (
            <div key={p.id}>
              <p className="text-sm font-medium text-foreground-900">{p.texto}</p>
              {p.tipo === 'nota' && (
                <div className="mt-1 grid grid-cols-5 gap-1.5" role="group" aria-label={p.texto}>
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={r[p.id] === n} onClick={() => setR({ ...r, [p.id]: n })} className={`rounded-lg py-2 text-sm font-semibold ${r[p.id] === n ? 'bg-primary-500 text-background-50' : 'border border-background-200 bg-background-50 text-foreground-700'}`}>{n}</button>)}
                </div>
              )}
              {p.tipo === 'numero' && <input inputMode="decimal" value={String(r[p.id] ?? '')} onChange={(e) => setR({ ...r, [p.id]: e.target.value })} className="mt-1 w-32 rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm" aria-label={p.texto} />}
              {p.tipo === 'texto' && <textarea value={String(r[p.id] ?? '')} onChange={(e) => setR({ ...r, [p.id]: e.target.value })} maxLength={500} rows={2} className="mt-1 w-full rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm" aria-label={p.texto} />}
            </div>
          ))}
          {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
          <button type="button" disabled={enviando || !Object.keys(r).length} onClick={() => void enviar()} className="w-full rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-background-50 disabled:opacity-50 dark:text-foreground-950">{enviando ? 'Enviando...' : 'Enviar ao coach'}</button>
        </div>
      )}
    </section>
  );
}
