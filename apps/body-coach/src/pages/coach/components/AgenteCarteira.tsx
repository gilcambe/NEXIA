import { useState } from 'react';
import { Link } from 'react-router-dom';
import { perguntar } from '@/lib/coachAI';
import { carteiraDaIA, type Carteira } from '@/lib/agentes';
import type { LinhaAluno } from '@/lib/coach/alunos';
import { registrarRota } from '@/lib/dicasApp';

// Agente da carteira: lê os números de todos os alunos e diz com quem falar primeiro, com a mensagem pronta.
export default function AgenteCarteira({ alunos }: { alunos: LinhaAluno[] }) {
  const [r, setR] = useState<Carteira | null>(null);
  const [fase, setFase] = useState<'parado' | 'pensando'>('parado');
  const [erro, setErro] = useState('');
  const rodar = async () => {
    setFase('pensando'); setErro(''); registrarRota('/coach/alunos?ia');
    try {
      const dados = alunos.slice(0, 40).map((a) => ({ uid: a.uid, nome: a.nome, treinosSemana: a.treinosSemana, diasSemTreinar: a.diasSemTreinar, refeicoesHoje: a.refeicoesHoje, temFicha: a.temFicha, pago: a.pago }));
      const out = carteiraDaIA(await perguntar('personal', 'Revise a minha carteira de alunos desta semana.', { alunos: dados }, undefined, undefined, 'carteira'), new Set(alunos.map((a) => a.uid)));
      if (!out) throw new Error('A IA não respondeu direito. Tente de novo.');
      setR(out);
    } catch (e) { setErro((e as Error).message); } finally { setFase('parado'); }
  };
  return (
    <section className="rounded-[20px] border border-[#8b5cf6]/30 bg-gradient-to-br from-[#8b5cf6]/15 to-transparent p-3" data-testid="agente-carteira">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8b5cf6] text-lg text-white"><i className="ri-robot-2-line"></i></span>
        <div className="min-w-0 flex-1"><p className="font-heading text-sm font-bold text-foreground-950">Agente da carteira</p><p className="text-xs text-foreground-600">Com quem falar primeiro, já com a mensagem pronta.</p></div>
        {!r && <button type="button" onClick={() => void rodar()} disabled={fase === 'pensando'} className="rounded-xl bg-[#8b5cf6] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{fase === 'pensando' ? 'Lendo…' : 'Analisar'}</button>}
      </div>
      {erro && <p className="mt-2 text-xs text-red-600">{erro}</p>}
      {r && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-foreground-800">{r.resumo}</p>
          {r.prioridades.map((p) => (
            <div key={p.uid} className="rounded-xl bg-background-50 p-3">
              <p className="text-sm font-bold text-foreground-950">{p.nome} <span className="font-normal text-foreground-500">· {p.motivo}</span></p>
              <p className="mt-1 text-xs text-foreground-700">"{p.mensagem}"</p>
              <Link to={`/chat?com=${encodeURIComponent(p.uid)}&texto=${encodeURIComponent(p.mensagem)}`} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-bold text-background-50"><i className="ri-send-plane-fill"></i>Mandar</Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
