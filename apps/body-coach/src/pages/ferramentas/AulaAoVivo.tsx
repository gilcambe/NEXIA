import { useState } from 'react';
import Card from '@/components/base/Card';
import { usePapel } from '@/lib/usePapel';
import { criarAula } from '@/lib/turma';

// Aula ao vivo: o coach abre uma sala de vídeo grátis (Jitsi) e todos os alunos recebem o link na conversa.
export default function AulaAoVivo() {
  const papel = usePapel();
  const [titulo, setTitulo] = useState('Aula ao vivo');
  const [quando, setQuando] = useState('agora');
  const [r, setR] = useState<{ link: string; avisados: number } | null>(null);
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  if (papel !== 'coach') return <Card><p className="text-sm text-foreground-700">Quando o seu coach abrir uma aula ao vivo, o link chega na sua Conversa. É só tocar para entrar.</p></Card>;
  const abrir = async () => {
    setIndo(true); setErro('');
    try { setR(await criarAula(titulo, quando)); } catch (e) { setErro((e as Error).message); } finally { setIndo(false); }
  };
  return (
    <div className="space-y-3" data-testid="aula-ao-vivo">
      <div className="rounded-[24px] bg-gradient-to-br from-[#ef4444] to-[#7f1d1d] p-5 text-white">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/85"><span className="h-2 w-2 animate-pulse rounded-full bg-white"></span>Ao vivo</p>
        <p className="font-heading text-2xl font-extrabold leading-tight">Dê aula para todos os alunos de uma vez</p>
        <p className="mt-1 text-sm text-white/85">Vídeo grátis. Todos recebem o link na Conversa.</p>
      </div>
      <Card>
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Título (ex.: Funcional de sábado)" className="w-full rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 text-sm" />
        <input value={quando} onChange={(e) => setQuando(e.target.value)} placeholder="Quando (ex.: sábado às 8h)" className="mt-2 w-full rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 text-sm" />
        <button type="button" onClick={() => void abrir()} disabled={indo} className="mt-3 w-full rounded-xl bg-red-500 py-3 text-sm font-bold text-white disabled:opacity-60">{indo ? 'Avisando os alunos…' : 'Abrir sala e avisar os alunos'}</button>
      </Card>
      {erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {r && (
        <Card>
          <p className="text-sm font-semibold text-foreground-900">{r.avisados} aluno(s) avisado(s).</p>
          <a href={r.link} target="_blank" rel="noopener noreferrer" className="mt-2 block rounded-xl bg-primary-500 py-3 text-center text-sm font-bold text-background-50">Entrar na sala agora</a>
          <p className="mt-2 text-xs text-foreground-500">Na primeira vez, o site de vídeo (Jitsi) pede que você entre com Google para abrir a sala. Os alunos só tocam no link.</p>
        </Card>
      )}
    </div>
  );
}
