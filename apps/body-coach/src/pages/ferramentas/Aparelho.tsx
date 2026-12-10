import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import { useAuth } from '@/components/feature/AuthContext';
import { compressImageToDataUrl } from '@/lib/userData';
import { perguntar } from '@/lib/coachAI';
import { lerJson, normalizarAparelho, type Aparelho as AparelhoIA } from '@/lib/superpoderes';
import { carregarTreinos } from '@/lib/ferramentas/useHistorico';
import { historicoPorExercicio, type ResumoExercicio } from '@/lib/ferramentas/historicoCarga';
import { EXERCICIOS, demoDoExercicio } from '@/lib/exerciseDb';
import DemoExecucao from '@/components/feature/DemoExecucao';

const semAcento = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Palavras em comum entre dois nomes de exercício (ignora "de", "com", "na"...).
function parecido(a: string, b: string): number {
  const fora = new Set(['de', 'da', 'do', 'com', 'na', 'no', 'em', 'e', 'a', 'o']);
  const pa = new Set(semAcento(a).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !fora.has(w)));
  return semAcento(b).split(/[^a-z0-9]+/).filter((w) => pa.has(w)).length;
}

// Aponte para o aparelho: foto da máquina -> IA grátis diz qual é, como usar, erros comuns
// e a carga sugerida pelo histórico do próprio aluno.
export default function Aparelho() {
  const { user } = useAuth();
  const arq = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState('');
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  const [r, setR] = useState<AparelhoIA | null>(null);
  const [hist, setHist] = useState<ResumoExercicio[]>([]);
  useEffect(() => { if (user) void carregarTreinos(user.id).then((t) => setHist(historicoPorExercicio(t))).catch(() => {}); }, [user]);

  const ler = async (f: File) => {
    setLendo(true); setErro(''); setR(null);
    try {
      const img = await compressImageToDataUrl(f, 1024, 220_000);
      setFoto(img);
      const txt = await perguntar('personal', 'Que aparelho é este e como uso?', {}, img, undefined, 'aparelho');
      const a = normalizarAparelho(lerJson(txt));
      if (!a.aparelho) setErro(a.motivo || 'Não reconheci um aparelho de academia. Tente de novo, com o aparelho inteiro na foto.');
      else setR(a);
    } catch (e) { setErro((e as Error).message); } finally { setLendo(false); }
  };

  // Último registro do aluno no exercício mais parecido com o do aparelho.
  const meu = useMemo(() => {
    if (!r?.exercicios[0]) return null;
    const alvo = `${r.exercicios[0].nome} ${r.aparelho}`;
    let melhor: { h: ResumoExercicio; n: number } | null = null;
    for (const h of hist) { const n = parecido(alvo, h.nome); if (n > 0 && (!melhor || n > melhor.n)) melhor = { h, n }; }
    return melhor?.h ?? null;
  }, [r, hist]);
  const demo = useMemo(() => {
    if (!r?.exercicios[0]) return null;
    let melhor: { id: string; nome: string; n: number } | null = null;
    for (const e of EXERCICIOS) { const n = parecido(r.exercicios[0].nome, e.nome); if (n > 1 && demoDoExercicio(e.id) && (!melhor || n > melhor.n)) melhor = { id: e.id, nome: e.nome, n }; }
    return melhor;
  }, [r]);
  const sugestao = meu ? Math.round(meu.ultimo.carga * (meu.ultimo.reps >= 12 ? 1.05 : 1) * 2) / 2 : null;

  return (
    <div className="space-y-3" data-testid="aparelho">
      <input ref={arq} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void ler(f); }} />
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#1f2937] to-[#0b0f17] p-5 text-white">
        {foto ? <img src={foto} alt="Foto do aparelho" className="absolute inset-0 h-full w-full object-cover opacity-40" /> : null}
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-wider text-[#fdba74]">Só no Body Coach</p>
          <p className="mt-1 font-heading text-2xl font-extrabold leading-tight">Não sabe usar a máquina?<br />Aponte a câmera.</p>
          <p className="mt-1 text-sm text-white/75">O app diz qual é, como ajustar, o erro mais comum e a carga para você.</p>
          <button type="button" onClick={() => arq.current?.click()} disabled={lendo} data-testid="aparelho-foto"
            className="mt-4 w-full rounded-2xl bg-[#ffffff] py-3.5 text-base font-bold text-[#c2410c] disabled:opacity-70">
            <i className={lendo ? 'ri-loader-4-line mr-2 animate-spin' : 'ri-camera-lens-line mr-2'}></i>{lendo ? 'Reconhecendo o aparelho…' : r ? 'Outro aparelho' : 'Fotografar o aparelho'}
          </button>
        </div>
      </div>
      {erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {r && (
        <>
          <Card>
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground-500">Este é o</p>
            <h2 className="font-heading text-2xl font-extrabold text-foreground-950" data-testid="aparelho-nome">{r.aparelho}</h2>
            {r.musculos.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{r.musculos.map((m) => <span key={m} className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">{m}</span>)}</div>}
            {sugestao != null && meu && (
              <div className="mt-3 rounded-2xl bg-emerald-50 p-3" data-testid="aparelho-carga">
                <p className="text-xs font-semibold text-emerald-700">Sua carga</p>
                <p className="font-heading text-xl font-extrabold text-foreground-950">{String(sugestao).replace('.', ',')} kg <span className="text-sm font-medium text-foreground-600">hoje</span></p>
                <p className="text-xs text-foreground-600">Última vez em {meu.nome}: {String(meu.ultimo.carga).replace('.', ',')} kg × {meu.ultimo.reps}.</p>
              </div>
            )}
          </Card>
          {r.passos.length > 0 && (
            <Card>
              <h3 className="font-heading text-base font-bold text-foreground-950">Como usar</h3>
              <ol className="mt-2 space-y-2">{r.passos.map((p, i) => <li key={i} className="flex gap-3 text-sm text-foreground-800"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-500 text-xs font-bold text-background-50">{i + 1}</span>{p}</li>)}</ol>
            </Card>
          )}
          {r.erros.length > 0 && (
            <Card>
              <h3 className="font-heading text-base font-bold text-foreground-950">Erros comuns</h3>
              <ul className="mt-2 space-y-1.5">{r.erros.map((p, i) => <li key={i} className="flex gap-2 text-sm text-foreground-800"><i className="ri-close-circle-fill text-red-500"></i>{p}</li>)}</ul>
              {r.seguranca && <p className="mt-2 flex gap-2 text-sm text-foreground-700"><i className="ri-shield-check-fill text-emerald-500"></i>{r.seguranca}</p>}
            </Card>
          )}
          {r.exercicios.length > 0 && (
            <Card>
              <h3 className="font-heading text-base font-bold text-foreground-950">Exercícios neste aparelho</h3>
              <ul className="mt-2 divide-y divide-background-200/70">{r.exercicios.map((e) => <li key={e.nome} className="py-2"><p className="text-sm font-semibold text-foreground-950">{e.nome}</p><p className="text-xs text-foreground-600">{e.como}</p></li>)}</ul>
            </Card>
          )}
          {demo && <Card padding="p-0" className="overflow-hidden"><DemoExecucao id={demo.id} nome={demo.nome} className="aspect-[4/3] w-full" /><p className="px-4 py-2 text-xs text-foreground-600">Demonstração: {demo.nome}</p></Card>}
          <div>
            <Link to={`/chat?texto=${encodeURIComponent(`Dúvida no aparelho ${r.aparelho}: `)}`} className="block rounded-xl border border-background-200 py-3 text-center text-sm font-semibold text-foreground-800"><i className="ri-question-answer-line mr-1"></i>Perguntar ao coach</Link>
          </div>
        </>
      )}
      <p className="text-xs text-foreground-400">A foto vai só para a IA grátis reconhecer o aparelho e não fica salva.</p>
    </div>
  );
}
