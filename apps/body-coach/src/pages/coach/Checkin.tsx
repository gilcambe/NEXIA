import { useEffect, useState } from 'react';
import { chatApi } from '@/lib/chat';

// Check-in semanal (coach): monta as perguntas, liga/desliga, vê quem respondeu nesta semana e o histórico de cada aluno.
type Tipo = 'nota' | 'numero' | 'texto';
interface Pergunta { id: string; texto: string; tipo: Tipo }
interface Painel { semana: string; responderam: number; alunos: { uid: string; nome: string; respondeu: boolean }[] }
interface Hist { perguntas: Pergunta[]; historico: { semana: string; respostas: Record<string, string | number> }[] }

const TIPO_NOME: Record<Tipo, string> = { nota: 'Nota 1 a 5', numero: 'Número', texto: 'Texto' };
const campo = 'w-full rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm text-foreground-900 outline-none focus:border-primary-300';
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export default function Checkin() {
  const [perguntas, setPerguntas] = useState<Pergunta[] | null>(null);
  const [ativo, setAtivo] = useState(false);
  const [editando, setEditando] = useState(false);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [vendo, setVendo] = useState<{ nome: string; h: Hist } | null>(null);
  const [msg, setMsg] = useState('');

  const carregar = () => {
    void chatApi<{ ativo: boolean; perguntas: Pergunta[] }>({ acao: 'checkin_config_ver' }).then((r) => { setPerguntas(r.perguntas); setAtivo(r.ativo); setEditando(!r.ativo); }).catch((e: Error) => setMsg(e.message));
    void chatApi<Painel>({ acao: 'checkin_painel' }).then(setPainel).catch(() => undefined);
  };
  useEffect(carregar, []);

  const salvar = async (liga: boolean) => {
    if (!perguntas) return;
    setMsg('');
    try { const r = await chatApi<{ ativo: boolean; perguntas: Pergunta[] }>({ acao: 'checkin_config_salvar', perguntas, ativo: liga }); setPerguntas(r.perguntas); setAtivo(r.ativo); setEditando(false); setMsg(liga ? 'Check-in ligado: seus alunos já podem responder esta semana.' : 'Check-in desligado.'); }
    catch (e) { setMsg((e as Error).message); }
  };
  const ver = async (uid: string, nome: string) => {
    try { setVendo({ nome, h: await chatApi<Hist>({ acao: 'checkin_do_aluno', aluno: uid }) }); } catch (e) { setMsg((e as Error).message); }
  };

  if (!perguntas) return <p className="mx-auto max-w-2xl p-4 text-sm text-foreground-500">{msg || <><i className="ri-loader-4-line mr-2 animate-spin"></i>Carregando...</>}</p>;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3" data-testid="checkin-coach">
      <h1 className="font-heading text-2xl font-bold text-foreground-950">Check-in semanal</h1>
      <p className="text-sm text-foreground-600">Toda semana seus alunos respondem as mesmas perguntas. Você acompanha peso, sono, dieta e treino sem precisar perguntar um por um.</p>
      {msg && <p role="status" className="rounded-lg bg-accent-50 px-3 py-2 text-sm text-accent-800">{msg}</p>}

      {ativo && painel && (
        <section className="rounded-2xl border border-background-200 bg-background-50 p-3">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold text-foreground-900">Semana de {dm(painel.semana)}</p>
            <p className="text-xs text-foreground-500" data-testid="checkin-contagem">{painel.responderam} de {painel.alunos.length} responderam</p>
          </div>
          <ul className="mt-1 divide-y divide-background-200">
            {painel.alunos.map((a) => (
              <li key={a.uid} className="flex items-center gap-2 py-2 text-sm">
                <i className={a.respondeu ? 'ri-checkbox-circle-fill text-green-600' : 'ri-time-line text-foreground-400'}></i>
                <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                <button type="button" onClick={() => void ver(a.uid, a.nome)} className="rounded-lg border border-background-200 px-2.5 py-1 text-xs font-semibold text-foreground-700">Ver respostas</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2 rounded-2xl border border-background-200 bg-background-50 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground-900">Perguntas ({perguntas.length})</p>
          {ativo && !editando && <button type="button" onClick={() => setEditando(true)} className="text-xs font-semibold text-primary-600">Editar</button>}
        </div>
        {!editando ? (
          <ol className="list-decimal space-y-0.5 pl-5 text-sm text-foreground-700">{perguntas.map((p) => <li key={p.id}>{p.texto} <span className="text-xs text-foreground-500">({TIPO_NOME[p.tipo]})</span></li>)}</ol>
        ) : (
          <>
            {perguntas.map((p, i) => (
              <div key={p.id} className="flex gap-1.5">
                <input value={p.texto} maxLength={80} onChange={(e) => setPerguntas(perguntas.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)))} className={campo} aria-label={`Pergunta ${i + 1}`} />
                <select value={p.tipo} onChange={(e) => setPerguntas(perguntas.map((x, k) => (k === i ? { ...x, tipo: e.target.value as Tipo } : x)))} className="w-28 shrink-0 rounded-lg border border-background-200 bg-background-50 px-1.5 text-xs" aria-label={`Tipo da pergunta ${i + 1}`}>
                  {(Object.keys(TIPO_NOME) as Tipo[]).map((t) => <option key={t} value={t}>{TIPO_NOME[t]}</option>)}
                </select>
                <button type="button" onClick={() => setPerguntas(perguntas.filter((_, k) => k !== i))} aria-label={`Tirar pergunta ${i + 1}`} className="shrink-0 px-1 text-red-600"><i className="ri-close-line"></i></button>
              </div>
            ))}
            {perguntas.length < 12 && <button type="button" onClick={() => setPerguntas([...perguntas, { id: Math.random().toString(36).slice(2, 10), texto: '', tipo: 'nota' }])} className="w-full rounded-lg border border-dashed border-primary-300 py-2 text-sm font-semibold text-primary-700">+ Pergunta</button>}
            <button type="button" disabled={!perguntas.some((p) => p.texto.trim())} onClick={() => void salvar(true)} className="w-full rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-background-50 disabled:opacity-50 dark:text-foreground-950" data-testid="checkin-ligar">{ativo ? 'Salvar perguntas' : 'Ligar check-in semanal'}</button>
          </>
        )}
        {ativo && <button type="button" onClick={() => void salvar(false)} className="w-full rounded-xl border border-background-200 py-2 text-xs font-semibold text-foreground-600">Desligar check-in</button>}
      </section>

      {vendo && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Check-ins de ${vendo.nome}`} onClick={() => setVendo(null)}>
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-background-50 p-4 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h3 className="font-heading text-lg font-bold text-foreground-950">{vendo.nome}</h3><button type="button" onClick={() => setVendo(null)} aria-label="Fechar" className="p-1 text-foreground-500"><i className="ri-close-line text-xl"></i></button></div>
            {!vendo.h.historico.length && <p className="mt-2 text-sm text-foreground-500">Ainda não respondeu nenhum check-in.</p>}
            {vendo.h.historico.map((c) => (
              <div key={c.semana} className="mt-3 rounded-xl border border-background-200 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground-500">Semana de {dm(c.semana)}</p>
                <dl className="mt-1 space-y-1 text-sm">
                  {vendo.h.perguntas.filter((p) => c.respostas[p.id] != null).map((p) => (
                    <div key={p.id} className="flex justify-between gap-3"><dt className="text-foreground-600">{p.texto}</dt><dd className="shrink-0 text-right font-semibold text-foreground-900">{p.tipo === 'nota' ? `${c.respostas[p.id]}/5` : String(c.respostas[p.id])}</dd></div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
