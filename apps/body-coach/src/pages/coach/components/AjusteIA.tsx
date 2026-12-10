import { useState } from 'react';
import { chatApi } from '@/lib/chat';
import { perguntar } from '@/lib/coachAI';
import type { FichaCoach } from '@/lib/coach/fichaCoach';
import { aplicarAjuste, lerJson, NOME_ACAO, normalizarAjuste, type Ajuste } from '@/lib/superpoderes';

interface Dados { nome: string; treinos: unknown[]; checkins: unknown[]; pesos: unknown[] }

// A IA revisa a semana do aluno (treinos, check-ins e peso) e já prepara o ajuste da ficha.
// O coach só aprova com 1 toque: a ficha nova vai para o aluno e a mensagem pronta vai na conversa.
export default function AjusteIA({ uid, nome, ficha, onAprovar }: { uid: string; nome: string; ficha: FichaCoach | null; onAprovar: (f: FichaCoach, msg: string) => Promise<void> }) {
  const [fase, setFase] = useState<'parado' | 'pensando' | 'pronto' | 'feito'>('parado');
  const [a, setA] = useState<Ajuste | null>(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');

  const revisar = async () => {
    setFase('pensando'); setErro(''); setA(null);
    try {
      const d = await chatApi<Dados>({ acao: 'ajuste_dados', com: uid });
      if (!d.treinos.length && !d.checkins.length) { setErro(`${nome} ainda não tem treinos nem check-ins nas últimas 2 semanas para a IA analisar.`); setFase('parado'); return; }
      const fichaResumo = ficha ? ficha.dias.map((x) => `${x.titulo}: ${x.exercicios.map((e) => `${e.nome} ${e.series}x${e.reps}${e.carga ? ` ${e.carga}` : ''}`).join('; ')}`).join(' | ').slice(0, 1500) : 'sem ficha do coach';
      const txt = await perguntar('personal', `Revise a semana de ${nome} e sugira o ajuste.`, { aluno: d.nome, treinos_14_dias: d.treinos, checkins_7_dias: d.checkins, pesos: d.pesos, ficha_atual: fichaResumo }, undefined, undefined, 'ajuste');
      const r = normalizarAjuste(lerJson(txt));
      if (!r) throw new Error('A IA não respondeu direito. Tente de novo.');
      setA(r); setMsg(r.mensagem); setFase('pronto');
    } catch (e) { setErro((e as Error).message); setFase('parado'); }
  };

  const aprovar = async () => {
    if (!a) return;
    try {
      if (ficha && a.acao !== 'manter') await onAprovar(aplicarAjuste(ficha, a.acao), msg);
      if (msg.trim()) await chatApi({ acao: 'enviar', com: uid, texto: msg.trim() });
      setFase('feito');
    } catch (e) { setErro((e as Error).message); }
  };

  return (
    <section className="overflow-hidden rounded-[22px] border border-primary-500/30 bg-gradient-to-br from-primary-500/15 to-transparent p-4" data-testid="ajuste-ia">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-500 text-lg text-background-50"><i className="ri-sparkling-2-line"></i></span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-base font-extrabold text-foreground-950">Ajuste da semana pela IA</p>
          <p className="text-xs text-foreground-600">Lê treinos, check-ins e peso de {nome} e prepara a ficha nova.</p>
        </div>
      </div>
      {fase === 'parado' && <button type="button" onClick={() => void revisar()} className="mt-3 w-full rounded-xl bg-primary-500 py-3 text-sm font-bold text-background-50" data-testid="ajuste-revisar">Revisar a semana de {nome}</button>}
      {fase === 'pensando' && <p className="mt-3 flex items-center gap-2 text-sm text-foreground-700"><i className="ri-loader-4-line animate-spin text-primary-500"></i>Lendo a semana de {nome}…</p>}
      {erro && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{erro}</p>}
      {fase === 'pronto' && a && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-foreground-800" data-testid="ajuste-resumo">{a.resumo}</p>
          {a.sinais.length > 0 && <div className="flex flex-wrap gap-1.5">{a.sinais.map((s) => <span key={s} className="rounded-full bg-background-100 px-2.5 py-1 text-xs font-medium text-foreground-700">{s}</span>)}</div>}
          <div className="rounded-xl bg-background-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary-600">Sugestão</p>
            <p className="font-heading text-base font-bold text-foreground-950" data-testid="ajuste-acao">{NOME_ACAO[a.acao]}</p>
            {a.motivo && <p className="text-xs text-foreground-600">{a.motivo}</p>}
            {!ficha && a.acao !== 'manter' && <p className="mt-1 text-xs text-amber-700">{nome} ainda não tem ficha sua; só a mensagem será enviada.</p>}
          </div>
          <label className="block text-xs font-semibold text-foreground-600">Mensagem para {nome}
            <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-background-200 bg-background-50 px-3 py-2 text-sm text-foreground-900" />
          </label>
          <button type="button" onClick={() => void aprovar()} className="w-full rounded-xl bg-primary-500 py-3 text-sm font-bold text-background-50" data-testid="ajuste-aprovar"><i className="ri-check-double-line mr-1"></i>Aprovar e enviar</button>
          <button type="button" onClick={() => setFase('parado')} className="w-full py-1.5 text-xs font-medium text-foreground-500">Ignorar</button>
        </div>
      )}
      {fase === 'feito' && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"><i className="ri-check-line mr-1"></i>Pronto! {nome} já recebeu{a && ficha && a.acao !== 'manter' ? ' a ficha ajustada e' : ''} a mensagem.</p>}
    </section>
  );
}
