import { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import { buscarPersonais, type Personal } from '@/lib/turma';

const ESPS = ['Emagrecimento', 'Hipertrofia', 'Hyrox', 'Corrida', '60+', 'Gestante', 'Reabilitação', 'Luta', 'Funcional', 'Nutrição'];

// Encontre um personal: quem treina sozinho acha um coach pela cidade e especialidade (só quem escolheu aparecer).
export default function Personais() {
  const [cidade, setCidade] = useState('');
  const [esp, setEsp] = useState('');
  const [lista, setLista] = useState<Personal[] | null>(null);
  const [erro, setErro] = useState('');
  const [buscando, setBuscando] = useState(false);
  const buscar = async (e?: string) => {
    setBuscando(true); setErro('');
    try { setLista((await buscarPersonais(cidade.trim(), e ?? esp)).personais); } catch (x) { setErro((x as Error).message); } finally { setBuscando(false); }
  };
  return (
    <div className="space-y-3" data-testid="personais">
      <div className="rounded-[24px] bg-gradient-to-br from-[#0ea5e9] to-[#1e3a8a] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-wider text-white/80">Encontre um personal</p>
        <p className="font-heading text-2xl font-extrabold leading-tight">Um profissional para o seu objetivo</p>
        <p className="mt-1 text-sm text-white/85">Ele monta seu treino e sua dieta e acompanha tudo aqui no app.</p>
      </div>
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); void buscar(); }} className="flex gap-2">
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Sua cidade" className="min-w-0 flex-1 rounded-xl border border-background-200 bg-background-50 px-3 py-2.5 text-sm" />
          <button type="submit" className="rounded-xl bg-primary-500 px-4 text-sm font-bold text-background-50" disabled={buscando}>{buscando ? '…' : 'Buscar'}</button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">{ESPS.map((e) => <button key={e} type="button" onClick={() => { const n = esp === e ? '' : e; setEsp(n); void buscar(n); }} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${esp === e ? 'bg-primary-500 text-background-50' : 'border border-background-200 text-foreground-600'}`}>{e}</button>)}</div>
      </Card>
      {erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {lista && lista.length === 0 && <p className="py-4 text-center text-sm text-foreground-500">Ninguém nessa busca ainda. Tente sem a cidade ou outra especialidade.</p>}
      {lista?.map((p) => (
        <Card key={p.codigo}>
          <div className="flex items-start gap-3">
            {p.foto ? <img src={p.foto} alt={p.nome} className="h-14 w-14 rounded-2xl object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-500/15 text-xl font-bold text-primary-500">{p.nome.slice(0, 1)}</span>}
            <div className="min-w-0 flex-1">
              <p className="font-heading text-base font-bold text-foreground-950">{p.nome}</p>
              <p className="text-xs text-foreground-500">{p.cidade || 'Cidade não informada'}{p.online ? ' · atende online' : ''}</p>
              <div className="mt-1 flex flex-wrap gap-1">{p.especialidades.map((e) => <span key={e} className="rounded-full bg-background-100 px-2 py-0.5 text-[11px] font-semibold text-foreground-700">{e}</span>)}</div>
            </div>
          </div>
          {p.bio && <p className="mt-2 text-sm text-foreground-700">{p.bio}</p>}
          <Link to={`/loja/${p.codigo}`} className="mt-3 block rounded-xl bg-primary-500 py-2.5 text-center text-sm font-bold text-background-50">Ver página e falar com {p.nome.split(' ')[0]}</Link>
        </Card>
      ))}
    </div>
  );
}
