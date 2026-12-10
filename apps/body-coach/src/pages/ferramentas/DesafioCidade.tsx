import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import CompartilharCartao from '@/components/feature/CompartilharCartao';
import { guardarCidade, minhaCidade, rankingCidade, type RankingCidade } from '@/lib/turma';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const medalha = (p: number) => (p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : `${p}º`);

// Desafio da cidade: quem mais treina na sua cidade neste mês. Cada treino ou corrida salvo no app vale 1 ponto por dia.
export default function DesafioCidade() {
  const [cidade, setCidade] = useState(minhaCidade());
  const [r, setR] = useState<RankingCidade | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  const buscar = async (c: string) => {
    if (!c.trim()) return;
    setErro(''); setCarregando(true);
    try { guardarCidade(c); setR(await rankingCidade(c)); } catch (e) { setErro((e as Error).message); } finally { setCarregando(false); }
  };
  useEffect(() => { if (cidade) void buscar(cidade); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const mes = r ? MESES[Number(r.mes.slice(5, 7)) - 1] : '';
  const titulo = r && r.minhaPos === 1 ? `Mais ativo de ${r.cidade}` : r && r.minhaPos ? `${r.minhaPos}º mais ativo de ${r.cidade}` : '';

  return (
    <div className="space-y-3" data-testid="desafio-cidade">
      <div className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#0ea5e9,#6366f1_55%,#a21caf)] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/75">Desafio da cidade</p>
        <p className="mt-1 font-heading text-2xl font-extrabold leading-tight">{r ? `${r.cidade} · ${mes}` : 'Quem treina mais na sua cidade?'}</p>
        {r && r.minhaPos > 0
          ? <p className="mt-2 text-sm text-white/90">Você está em <strong className="bc-surgir inline-block font-heading text-xl">{r.minhaPos}º</strong> de {r.total} com {r.meusPontos} {r.meusPontos === 1 ? 'dia treinado' : 'dias treinados'}.</p>
          : <p className="mt-2 text-sm text-white/90">Cada dia com treino ou corrida salvo no app vale 1 ponto. O ranking zera todo mês.</p>}
      </div>

      <Card>
        <div className="flex gap-2">
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Sua cidade" className="min-w-0 flex-1 rounded-xl border border-background-200 bg-background-50 px-3 py-3 text-sm" />
          <button type="button" onClick={() => void buscar(cidade)} className="rounded-xl bg-primary-500 px-4 text-sm font-bold text-background-50">{carregando ? '...' : 'Ver'}</button>
        </div>
        {erro && <p className="mt-2 text-xs text-red-500">{erro}</p>}
      </Card>

      {r && (
        <Card>
          <h3 className="font-heading text-base font-bold text-foreground-950">Ranking de {mes}</h3>
          {r.top.length === 0 ? (
            <p className="mt-2 text-sm text-foreground-600">Ninguém pontuou ainda em {r.cidade}. Treine hoje e seja o primeiro! 🏁</p>
          ) : (
            <ul className="mt-2 divide-y divide-background-200">
              {r.top.map((l) => (
                <li key={l.pos} className={`flex items-center gap-3 py-2 text-sm ${l.eu ? 'font-bold text-primary-500' : 'text-foreground-800'}`}>
                  <span className="w-8 text-center text-base">{medalha(l.pos)}</span>
                  <span className="min-w-0 flex-1 truncate">{l.nome}{l.eu ? ' (você)' : ''}</span>
                  <span className="text-xs text-foreground-500">{l.minutos} min</span>
                  <span className="w-8 text-right font-heading text-lg font-bold">{l.pontos}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-foreground-500">Só aparece o primeiro nome e a inicial. Conta o que você salva em <Link to="/workout" className="font-semibold text-primary-500">Treino</Link> e em <Link to="/ferramentas/corrida" className="font-semibold text-primary-500">Corrida</Link>.</p>
        </Card>
      )}

      {r && r.minhaPos > 0 && (
        <CompartilharCartao rotulo="Postar meu lugar na cidade" texto={`Sou o ${r.minhaPos}º mais ativo de ${r.cidade} no Body Coach. Duvido você me passar! 🏆`}
          dados={{ titulo, data: new Date(), destaque: `${r.minhaPos}º`, itens: [{ rotulo: 'dias treinados', valor: String(r.meusPontos) }, { rotulo: 'pessoas', valor: String(r.total) }, { rotulo: 'mês', valor: mes }, { rotulo: 'cidade', valor: r.cidade }] }} />
      )}
    </div>
  );
}
