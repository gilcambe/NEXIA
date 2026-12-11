import { useEffect, useState } from 'react';
import { verProdutos, type ProdutoCoach } from '@/lib/coach/leva3';
import { linkMercadoLivre, PRODUTOS } from '@/lib/ferramentas/loja';

// B42 (3ª leva): ao fim do treino, o que ajuda na recuperação. Primeiro os links de afiliado do coach e a loja parceira;
// sem coach (ou sem produtos), 3 itens do catálogo do app com o link de afiliado da NEXIA.
const BASICOS = ['Creatina', 'Whey', 'Garrafa'];
export default function ProdutosFimTreino() {
  const [dados, setDados] = useState<{ coach: string | null; produtos: ProdutoCoach[]; parceiros: { nome: string; link: string; oferta: string }[] } | null>(null);
  useEffect(() => { verProdutos().then(setDados).catch(() => setDados({ coach: null, produtos: [], parceiros: [] })); }, []);
  if (!dados) return null;
  const doCoach = dados.produtos.slice(0, 3);
  const catalogo = doCoach.length ? [] : BASICOS.map((b) => PRODUTOS.find((p) => p.nome.toLowerCase().includes(b.toLowerCase()))).filter((p): p is NonNullable<typeof p> => !!p).slice(0, 3)
    .map((p) => ({ nome: p.nome, link: linkMercadoLivre(p.busca), porque: p.porque }));
  const itens = [...doCoach, ...catalogo];
  if (!itens.length && !dados.parceiros.length) return null;
  return (
    <div className="mx-auto mt-5 max-w-md rounded-2xl border border-background-200 bg-background-50 p-4 text-left" data-testid="produtos-fim-treino">
      <p className="text-sm font-semibold text-foreground-900">{doCoach.length ? `Recomendado por ${dados.coach}` : 'Para a recuperação'}</p>
      <ul className="mt-2 space-y-2">
        {itens.map((p) => (
          <li key={p.nome + p.link} className="flex items-center justify-between gap-2">
            <span className="text-sm text-foreground-800">{p.nome}{p.porque && <span className="block text-xs text-foreground-500">{p.porque}</span>}</span>
            <a href={p.link} target="_blank" rel="noopener noreferrer sponsored" className="shrink-0 rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-semibold text-white">Ver</a>
          </li>
        ))}
        {dados.parceiros.map((p) => (
          <li key={p.link} className="flex items-center justify-between gap-2 rounded-xl bg-accent-50 p-2">
            <span className="text-sm text-foreground-800">🤝 {p.nome}{p.oferta && <span className="block text-xs text-accent-800">{p.oferta}</span>}</span>
            <a href={p.link} target="_blank" rel="noopener noreferrer sponsored" className="shrink-0 rounded-lg bg-accent-600 px-3 py-1.5 text-xs font-semibold text-white">Ver</a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-foreground-400">Links de afiliado ou parceiro: a compra sai pelo mesmo preço para você.</p>
    </div>
  );
}
