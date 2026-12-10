import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import { useWakeLock } from '@/lib/useWakeLock';
import { ESTACOES, PLANO_8, REFERENCIA, TRECHOS, fmt, resumirSimulado } from '@/lib/ferramentas/hyrox';
import { postarNosGrupos } from '@/lib/turma';

const CHAVE = 'bc_hyrox_resultados';
type Res = { em: number; total: number; parciais: number[] };

// Hyrox: a prova explicada, simulado cronometrado trecho a trecho e plano de 8 semanas.
export default function Hyrox() {
  const [aba, setAba] = useState<'simulado' | 'prova' | 'plano'>('simulado');
  const [inicio, setInicio] = useState<number | null>(null);
  const [marcas, setMarcas] = useState<number[]>([]);
  const [agora, setAgora] = useState(Date.now());
  const [fim, setFim] = useState<Res | null>(null);
  const [historico, setHistorico] = useState<Res[]>(() => { try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch { return []; } });
  const [postado, setPostado] = useState('');
  const t = useRef<number | null>(null);
  useWakeLock(inicio != null && !fim);
  useEffect(() => {
    if (inicio == null || fim) return;
    t.current = window.setInterval(() => setAgora(Date.now()), 250);
    return () => { if (t.current) clearInterval(t.current); };
  }, [inicio, fim]);

  const passo = marcas.length;
  const ultimo = marcas[marcas.length - 1] ?? inicio ?? 0;
  const proximo = () => {
    const n = [...marcas, Date.now()];
    setMarcas(n);
    if (n.length === TRECHOS.length && inicio) {
      const parciais = n.map((m, i) => (m - (i ? n[i - 1] : inicio)) / 1000);
      const r = { em: Date.now(), total: parciais.reduce((a, b) => a + b, 0), parciais };
      setFim(r);
      const h = [r, ...historico].slice(0, 20);
      setHistorico(h);
      try { localStorage.setItem(CHAVE, JSON.stringify(h)); } catch { /* sem armazenamento */ }
      try { navigator.vibrate?.([80, 60, 160]); } catch { /* sem vibração */ }
    }
  };
  const recomecar = () => { setInicio(null); setMarcas([]); setFim(null); setPostado(''); };
  const melhor = historico.length ? Math.min(...historico.map((h) => h.total)) : null;
  const res = fim ? resumirSimulado(fim.parciais) : null;

  return (
    <div className="space-y-3" data-testid="hyrox">
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#facc15] via-[#f97316] to-[#b91c1c] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-wider text-white/80">Hyrox</p>
        <p className="font-heading text-2xl font-extrabold leading-tight">8 km de corrida + 8 estações</p>
        <p className="mt-1 text-sm text-white/85">Cronometre o seu simulado, veja onde perde tempo e poste o resultado.</p>
        {melhor != null && <p className="mt-2 inline-block rounded-full bg-black/25 px-3 py-1 text-xs font-bold">Seu melhor: {fmt(melhor)}</p>}
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-background-200/70 p-1">
        {([['simulado', 'Simulado'], ['prova', 'A prova'], ['plano', 'Plano 8 sem.']] as const).map(([id, n]) => <button key={id} type="button" onClick={() => setAba(id)} className={`rounded-xl py-2 text-sm font-semibold ${aba === id ? 'bg-background-50 text-foreground-950' : 'text-foreground-500'}`}>{n}</button>)}
      </div>

      {aba === 'simulado' && !fim && (
        <Card>
          {inicio == null ? (
            <>
              <p className="text-sm text-foreground-700">Faça os 16 trechos (pode adaptar as estações). Toque em <b>Próximo</b> ao terminar cada um.</p>
              <button type="button" onClick={() => { setInicio(Date.now()); setAgora(Date.now()); }} className="mt-3 w-full rounded-2xl bg-primary-500 py-4 text-base font-bold text-background-50" data-testid="hyrox-iniciar"><i className="ri-timer-flash-line mr-2"></i>Começar simulado</button>
            </>
          ) : (
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-foreground-500">Trecho {passo + 1} de {TRECHOS.length}</p>
              <p className="font-heading text-2xl font-extrabold text-foreground-950">{TRECHOS[passo]?.nome}</p>
              {TRECHOS[passo]?.tipo === 'estacao' && <p className="text-xs text-foreground-500">{ESTACOES[Math.floor(passo / 2)].alvo} · sem o aparelho: {ESTACOES[Math.floor(passo / 2)].adaptar}</p>}
              <p className="mt-3 font-heading text-6xl font-extrabold tabular-nums text-primary-500">{fmt((agora - ultimo) / 1000)}</p>
              <p className="text-sm text-foreground-600">Total {fmt((agora - inicio) / 1000)}</p>
              <div className="mt-3 flex justify-center gap-1">{TRECHOS.map((x, i) => <span key={i} className={`h-1.5 w-4 rounded-full ${i < passo ? 'bg-primary-500' : i === passo ? 'bg-primary-300' : 'bg-background-200'}`} />)}</div>
              <button type="button" onClick={proximo} className="mt-4 w-full rounded-2xl bg-primary-500 py-5 text-lg font-extrabold text-background-50 active:scale-[0.98]" data-testid="hyrox-proximo">Próximo <i className="ri-arrow-right-line"></i></button>
              <button type="button" onClick={recomecar} className="mt-2 w-full py-1 text-xs text-foreground-500">Cancelar</button>
            </div>
          )}
        </Card>
      )}

      {aba === 'simulado' && fim && res && (
        <>
          <Card>
            <p className="text-center text-xs font-semibold uppercase tracking-wide text-foreground-500">Seu Hyrox</p>
            <p className="text-center font-heading text-5xl font-extrabold text-foreground-950" data-testid="hyrox-total">{fmt(res.total)}</p>
            {melhor != null && res.total <= melhor && <p className="text-center text-sm font-bold text-emerald-500">Novo recorde pessoal!</p>}
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-background-100 py-2"><p className="font-heading text-lg font-bold">{fmt(res.corrida)}</p><p className="text-[11px] text-foreground-500">corrida</p></div>
              <div className="rounded-xl bg-background-100 py-2"><p className="font-heading text-lg font-bold">{fmt(res.estacoes)}</p><p className="text-[11px] text-foreground-500">estações</p></div>
            </div>
            <p className="mt-3 text-sm text-foreground-700">Onde você mais perdeu tempo: <b>{res.pior}</b>. Treine essa estação 2× por semana.</p>
            <p className="mt-1 text-xs text-foreground-500">Referência de quem fica no meio do pelotão: {Object.entries(REFERENCIA).map(([k, v]) => `${k} ~${v} min`).join(' · ')}.</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-foreground-700">{res.parciais.map((p, i) => <li key={i} className="flex justify-between"><span className="truncate">{TRECHOS[i].nome}</span><b>{fmt(p)}</b></li>)}</ul>
          </Card>
          <CompartilharCartao rotulo="Postar meu tempo de Hyrox" texto="Meu simulado de Hyrox no Body Coach 🔥" dados={{ titulo: 'Simulado de Hyrox', data: new Date(fim.em), destaque: `Tempo total: ${fmt(res.total)}`, itens: [{ rotulo: 'corrida', valor: fmt(res.corrida) }, { rotulo: 'estações', valor: fmt(res.estacoes) }, { rotulo: 'melhor km', valor: fmt(res.melhorCorrida) }, { rotulo: 'trechos', valor: '16' }] }} />
          <button type="button" onClick={() => void postarNosGrupos({ tipo: 'hyrox', titulo: `Simulado de Hyrox: ${fmt(res.total)}`, minutos: Math.round(res.total / 60), km: 8, kcal: Math.round(res.total / 60 * 11) }).then((n) => setPostado(n ? `Postado em ${n} disputa(s)!` : 'Você ainda não está em nenhuma disputa.'))} className="w-full rounded-xl border border-background-200 py-3 text-sm font-semibold text-foreground-800"><i className="ri-trophy-line mr-1"></i>Postar nas minhas disputas</button>
          {postado && <p className="text-center text-xs text-foreground-600">{postado}</p>}
          <button type="button" onClick={recomecar} className="w-full py-2 text-sm font-semibold text-primary-500">Fazer outro simulado</button>
        </>
      )}

      {aba === 'prova' && (
        <Card>
          <ol className="space-y-2">{ESTACOES.map((e, i) => <li key={e.nome} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-500 text-xs font-bold text-background-50">{i + 1}</span><span><b className="text-foreground-950">1 km + {e.nome}</b> <span className="text-foreground-600">({e.alvo})</span><br /><span className="text-xs text-foreground-500">Sem o aparelho: {e.adaptar}</span></span></li>)}</ol>
          <Link to="/ferramentas/treinos-prontos?cat=Hyrox" className="mt-3 block rounded-xl bg-primary-500 py-3 text-center text-sm font-bold text-background-50">Treinos de Hyrox guiados por voz</Link>
        </Card>
      )}

      {aba === 'plano' && (
        <div className="space-y-2">{PLANO_8.map((s) => <Card key={s.semana}><p className="text-xs font-bold uppercase tracking-wide text-primary-500">Semana {s.semana} · {s.foco}</p><ul className="mt-1 space-y-0.5">{s.sessoes.map((x) => <li key={x} className="text-sm text-foreground-800">• {x}</li>)}</ul></Card>)}</div>
      )}
    </div>
  );
}
