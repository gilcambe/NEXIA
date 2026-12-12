import { useEffect, useState } from 'react';
import { meuDepoimento, salvarDepoimento, apagarDepoimento } from '@/lib/coach/alunos';

export interface DepoimentoPublico {
  nome: string;
  nota: number;
  texto: string;
  em?: number | null;
}

// Lista pública da loja: só depoimentos aprovados, só primeiro nome.
export function ListaDepoimentos({ depoimentos }: { depoimentos: DepoimentoPublico[] }) {
  if (!depoimentos?.length) return null;
  return (
    <section data-testid="depoimentos-loja" className="space-y-2 rounded-2xl border border-background-200 bg-background-50 p-4">
      <h2 className="font-heading text-base font-bold text-foreground-950">Depoimentos de alunos</h2>
      <ul className="space-y-3">
        {depoimentos.map((d, i) => (
          <li key={i} className="border-t border-background-200 pt-2 first:border-t-0 first:pt-0">
            <p className="text-sm text-foreground-950">
              <span aria-label={`Nota ${d.nota} de 5`}>{'★'.repeat(d.nota)}{'☆'.repeat(5 - d.nota)}</span>{' '}
              <strong>{d.nome.split(' ')[0]}</strong>
            </p>
            <p className="text-sm text-foreground-600">{d.texto}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Formulário do aluno: criar, editar e apagar o próprio depoimento.
export default function DepoimentoCoach({ coachUid }: { coachUid: string }) {
  const [nota, setNota] = useState(5);
  const [texto, setTexto] = useState('');
  const [aprovado, setAprovado] = useState(false);
  const [tem, setTem] = useState(false);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!coachUid) return;
    meuDepoimento(coachUid)
      .then((r) => {
        if (r.depoimento) {
          setNota(r.depoimento.nota);
          setTexto(r.depoimento.texto);
          setTem(true);
          setAprovado(!!r.depoimento.aprovado);
        }
      })
      .catch((e: Error) => setErro(e.message));
  }, [coachUid]);

  async function salvar() {
    setOcupado(true);
    setErro('');
    setMsg('');
    try {
      const r = await salvarDepoimento(coachUid, nota, texto.trim());
      setTem(true);
      setAprovado(!!r.depoimento.aprovado);
      setMsg('Depoimento salvo. Aparece na loja depois que o coach aprovar.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui salvar.');
    } finally {
      setOcupado(false);
    }
  }

  async function apagar() {
    setOcupado(true);
    setErro('');
    setMsg('');
    try {
      await apagarDepoimento(coachUid);
      setTem(false);
      setAprovado(false);
      setNota(5);
      setTexto('');
      setMsg('Depoimento apagado.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui apagar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section data-testid="depoimento-coach" className="space-y-3 rounded-2xl border border-background-200 bg-background-50 p-4">
      <h2 className="font-heading text-base font-bold text-foreground-950">Avaliar meu coach</h2>
      <p className="text-xs text-foreground-500">Só aparece na loja depois que o coach aprovar. Você pode editar ou apagar quando quiser.</p>
      {erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{erro}</p>}
      {msg && <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-700">{msg}</p>}
      <div className="flex gap-1" aria-label="Nota de 1 a 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => setNota(n)} aria-pressed={nota === n} aria-label={`Nota ${n}`} className={`h-10 w-10 rounded-lg text-lg ${nota >= n ? 'bg-primary-500 text-white' : 'border border-background-200 text-foreground-600'}`}>
            {nota >= n ? '★' : '☆'}
          </button>
        ))}
      </div>
      <label className="block text-sm text-foreground-600">
        Depoimento
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={280} rows={3} className="mt-1 w-full rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-sm text-foreground-950" placeholder="Como é treinar com ele?" />
      </label>
      <p className="text-right text-xs text-foreground-500">{texto.length}/280</p>
      {tem && <p className="text-xs text-foreground-500">{aprovado ? 'Aprovado e visível na loja.' : 'Enviado, aguardando aprovação do coach.'}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={ocupado || !texto.trim()} onClick={() => void salvar()} className="flex-1 rounded-lg bg-primary-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Salvar depoimento</button>
        {tem && <button type="button" disabled={ocupado} onClick={() => void apagar()} className="rounded-lg border border-background-200 px-3 py-2 text-sm font-semibold text-red-600">Apagar</button>}
      </div>
    </section>
  );
}
