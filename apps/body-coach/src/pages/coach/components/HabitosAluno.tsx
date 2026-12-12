import { useEffect, useState } from 'react';
import { chatApi } from '@/lib/chat';
import { ICONE_HABITO, SUGESTOES, type Habito } from '@/lib/habitos';

interface Resp { metas: Habito[]; adesao7: number | null; adesao30: number | null; ultimos: { data: string; feitos: number }[] }
const campo = 'w-full rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm text-foreground-900 outline-none focus:border-primary-300';
const novoId = () => Math.random().toString(36).slice(2, 10);

// Coach: hábitos do dia a dia deste aluno (até 8) e a adesão dele.
export default function HabitosAluno({ uid, nome }: { uid: string; nome: string }) {
  const [r, setR] = useState<Resp | null>(null);
  const [metas, setMetas] = useState<Habito[]>([]);
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    chatApi<Resp>({ acao: 'habitos_do_aluno', aluno: uid }).then((x) => { setR(x); setMetas(x.metas); }).catch(() => setR({ metas: [], adesao7: null, adesao30: null, ultimos: [] }));
  }, [uid]);

  const mudou = JSON.stringify(metas) !== JSON.stringify(r?.metas ?? []);
  const salvar = async () => {
    setSalvando(true); setMsg('');
    try { const x = await chatApi<Resp>({ acao: 'habitos_definir', aluno: uid, metas }); setR((v) => (v ? { ...v, ...x, metas: x.metas } : v)); setMetas(x.metas); setMsg(`Hábitos enviados para ${nome}.`); }
    catch (e) { setMsg((e as Error).message); }
    finally { setSalvando(false); }
  };
  const adicionar = (h: Omit<Habito, 'id'>) => { if (metas.length < 8 && !metas.some((m) => m.nome === h.nome)) setMetas([...metas, { ...h, id: novoId() }]); };

  if (!r) return null;
  const max = Math.max(1, metas.length);
  return (
    <div className="rounded-2xl border border-background-200 bg-background-50" data-testid="habitos-aluno">
      <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left">
        <span className="text-sm font-semibold text-foreground-900"><i className="ri-checkbox-multiple-line mr-1 text-primary-600"></i>Hábitos do dia a dia</span>
        <span className="text-xs text-foreground-500">{r.metas.length ? `${r.adesao7 ?? 0}% na semana · ${r.adesao30 ?? 0}% no mês` : 'nenhum ainda'} <i className={aberto ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'}></i></span>
      </button>
      {aberto && (
        <div className="space-y-2 border-t border-background-200 p-3">
          {r.metas.length > 0 && (
            <div className="flex items-end gap-1" aria-label="Últimos 7 dias">
              {r.ultimos.map((d) => (
                <div key={d.data} className="flex flex-1 flex-col items-center gap-0.5">
                  <div className="flex h-10 w-full items-end rounded bg-background-100"><div className="w-full rounded bg-primary-500" style={{ height: `${Math.round((d.feitos / max) * 100)}%` }}></div></div>
                  <span className="text-[10px] text-foreground-500">{d.data.slice(8, 10)}</span>
                </div>
              ))}
            </div>
          )}
          <ul className="space-y-1">
            {metas.map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-lg bg-background-100/70 px-2.5 py-1.5 text-sm">
                <i className={`${ICONE_HABITO[m.icone]} text-primary-600`}></i>
                <input value={m.nome} maxLength={40} onChange={(e) => setMetas(metas.map((x) => (x.id === m.id ? { ...x, nome: e.target.value } : x)))} className="min-w-0 flex-1 bg-transparent outline-none" aria-label="Nome do hábito" />
                <button type="button" onClick={() => setMetas(metas.filter((x) => x.id !== m.id))} aria-label={`Tirar ${m.nome}`} className="p-1 text-red-600"><i className="ri-close-line"></i></button>
              </li>
            ))}
          </ul>
          {metas.length < 8 && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {SUGESTOES.filter((s) => !metas.some((m) => m.nome === s.nome)).map((s) => (
                  <button key={s.nome} type="button" onClick={() => adicionar(s)} className="rounded-full border border-background-200 px-2.5 py-1 text-xs font-medium text-foreground-700"><i className={`${ICONE_HABITO[s.icone]} mr-1`}></i>{s.nome}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={40} placeholder="Outro hábito (ex.: alongar antes de dormir)" className={campo} aria-label="Novo hábito" />
                <button type="button" disabled={texto.trim().length < 3} onClick={() => { adicionar({ nome: texto.trim(), icone: 'livre' }); setTexto(''); }} className="shrink-0 rounded-lg border border-primary-300 px-3 text-sm font-semibold text-primary-700 disabled:opacity-40">Pôr</button>
              </div>
            </>
          )}
          {msg && <p role="status" className="text-xs text-foreground-600">{msg}</p>}
          <button type="button" disabled={!mudou || salvando || metas.some((m) => !m.nome.trim())} onClick={() => void salvar()} className="w-full rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-background-50 disabled:opacity-50 dark:text-foreground-950" data-testid="habitos-salvar">
            {salvando ? 'Enviando...' : `Enviar hábitos para ${nome}`}
          </button>
        </div>
      )}
    </div>
  );
}
