import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarProgramas, verFinanceiro } from '@/lib/coach/negocio';
import {
  apagarEmpresa, apagarParceiro, linkParceiro, listarEmpresas, listarParceiros, parceiroPago, relatorioEmpresa, salvarEmpresa, salvarFidelidade, salvarParceiro, salvarProdutos,
  verFidelidadeCoach, verProdutos, type Empresa, type Parceiro, type ProdutoCoach,
} from '@/lib/coach/leva3';
import { reais } from '@/lib/ferramentas/pix';
import { confirmar } from '../../lib/dialogo';

const campo = 'w-full rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm text-foreground-900 outline-none focus:border-primary-300';
const caixa = 'space-y-2 rounded-2xl border border-background-200 bg-background-50 p-4';
const botao = 'rounded-xl bg-primary-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';

// 3ª leva do compilado: produtos no fim do treino (B42), parcerias com academia e loja (B45), pacote para empresas (B46)
// e bônus de fidelidade (B48). Sem gateway: tudo combinado e pago por Pix direto.
export default function Parcerias() {
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const avisar = (m: string) => { setMsg(m); setErro(''); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const falhar = (e: unknown) => { setErro((e as Error).message); setMsg(''); };
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to="/coach/financeiro" className="text-sm font-semibold text-primary-600"><i className="ri-arrow-left-line mr-1"></i>Financeiro</Link>
      <header>
        <h1 className="font-heading text-2xl font-bold text-foreground-950">Parcerias, empresas e fidelidade</h1>
        <p className="mt-1 text-sm text-foreground-600">Mais receita sem cobrar mais das alunas. O app organiza; os pagamentos são combinados e feitos por Pix direto.</p>
      </header>
      {msg && <p role="status" className="rounded-lg bg-accent-50 px-3 py-2 text-sm font-medium text-accent-800"><i className="ri-check-line mr-1"></i>{msg}</p>}
      {erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{erro}</p>}
      <Produtos avisar={avisar} falhar={falhar} />
      <Parceiros avisar={avisar} falhar={falhar} />
      <Empresas avisar={avisar} falhar={falhar} />
      <FidelidadeCoach avisar={avisar} falhar={falhar} />
    </div>
  );
}
interface Acoes { avisar: (m: string) => void; falhar: (e: unknown) => void }

function Produtos({ avisar, falhar }: Acoes) {
  const [lista, setLista] = useState<ProdutoCoach[]>([]);
  useEffect(() => { verProdutos().then((r) => setLista(r.produtos)).catch(() => undefined); }, []);
  const muda = (i: number, k: keyof ProdutoCoach, v: string) => setLista(lista.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  return (
    <section className={caixa} data-testid="produtos-coach">
      <h2 className="font-semibold text-foreground-950">🛍️ Produtos no fim do treino</h2>
      <p className="text-xs text-foreground-500">Seus links de afiliado (whey, creatina, roupa, garrafa). Aparecem para as suas alunas quando terminam o treino. Sem produtos aqui, o app mostra o catálogo dele.</p>
      {lista.map((p, i) => (
        <div key={i} className="grid grid-cols-1 gap-1 rounded-xl bg-background-100 p-2 sm:grid-cols-3">
          <input value={p.nome} onChange={(e) => muda(i, 'nome', e.target.value)} placeholder="Produto" maxLength={60} className={campo} />
          <input value={p.link} onChange={(e) => muda(i, 'link', e.target.value)} placeholder="https://link de afiliado" className={campo} />
          <div className="flex gap-1"><input value={p.porque} onChange={(e) => muda(i, 'porque', e.target.value)} placeholder="Por que (opcional)" maxLength={120} className={campo} /><button type="button" aria-label="Tirar" onClick={() => setLista(lista.filter((_, j) => j !== i))} className="px-2 text-red-600">✕</button></div>
        </div>
      ))}
      <div className="flex gap-2">
        <button type="button" disabled={lista.length >= 12} onClick={() => setLista([...lista, { nome: '', link: '', porque: '' }])} className="rounded-xl border border-background-200 px-3 py-2 text-sm font-semibold text-foreground-700">+ Produto</button>
        <button type="button" onClick={() => void salvarProdutos(lista).then((r) => { setLista(r.produtos); avisar('Produtos salvos.'); }).catch(falhar)} className={botao}>Salvar produtos</button>
      </div>
    </section>
  );
}

function Parceiros({ avisar, falhar }: Acoes) {
  const [lista, setLista] = useState<Parceiro[]>([]);
  const [codigo, setCodigo] = useState('');
  const [ed, setEd] = useState<Partial<Parceiro> | null>(null);
  const carregar = useCallback(() => listarParceiros().then(setLista).catch(falhar), [falhar]);
  useEffect(() => { void carregar(); listarProgramas().then((r) => setCodigo(r.codigo)).catch(() => undefined); }, [carregar]);
  return (
    <section className={caixa} data-testid="parceiros">
      <h2 className="font-semibold text-foreground-950">🤝 Parcerias com academia e loja</h2>
      <p className="text-xs text-foreground-500">Academia que indica ganha uma comissão por aluna que entra pelo link dela. Loja parceira paga para aparecer no fim do treino das suas alunas.</p>
      {lista.map((p) => (
        <div key={p.id} className="rounded-xl bg-background-100 p-3 text-sm">
          <div className="flex items-start justify-between gap-2">
            <div><b>{p.tipo === 'academia' ? '🏋️' : '🛒'} {p.nome}</b>
              <p className="text-xs text-foreground-500">{p.tipo === 'academia' ? `${p.indicadas} aluna(s) indicada(s) · ${reais(p.comissaoPorAluna)} por aluna · a pagar ${reais(p.devido)}` : `${p.destaque ? 'Em destaque' : 'Fora do destaque'}${p.valorMensal ? ` · paga ${reais(p.valorMensal)}/mês` : ''}`}</p></div>
            <div className="flex gap-2 text-xs font-semibold">
              <button type="button" onClick={() => setEd(p)} className="text-primary-700">Editar</button>
              <button type="button" onClick={async () => { if (await confirmar(`Apagar a parceria com ${p.nome}?`)) void apagarParceiro(p.id).then(carregar).catch(falhar); }} className="text-red-600">Apagar</button>
            </div>
          </div>
          {p.tipo === 'academia' && codigo && <p className="mt-1 break-all text-xs text-primary-800">Link da academia: {linkParceiro(codigo, p.codigo)}</p>}
          {p.tipo === 'academia' && p.devido > 0 && <button type="button" onClick={() => void parceiroPago(p.id, p.devido).then(() => { avisar('Comissão marcada como paga.'); void carregar(); }).catch(falhar)} className="mt-1 text-xs font-semibold text-accent-700">Marcar {reais(p.devido)} como pago</button>}
        </div>
      ))}
      {ed ? (
        <div className="space-y-2 rounded-xl border border-background-200 p-3">
          <select value={ed.tipo || 'academia'} onChange={(e) => setEd({ ...ed, tipo: e.target.value as Parceiro['tipo'] })} className={campo}><option value="academia">Academia (indica alunas)</option><option value="loja">Loja (aparece no app)</option></select>
          <input value={ed.nome || ''} onChange={(e) => setEd({ ...ed, nome: e.target.value })} placeholder="Nome" maxLength={60} className={campo} />
          {(ed.tipo || 'academia') === 'academia'
            ? <label className="block text-xs text-foreground-600">Comissão por aluna (R$)<input type="number" min={0} step="0.01" value={ed.comissaoPorAluna || ''} onChange={(e) => setEd({ ...ed, comissaoPorAluna: Number(e.target.value) })} className={campo} /></label>
            : <>
              <input value={ed.link || ''} onChange={(e) => setEd({ ...ed, link: e.target.value })} placeholder="https://site ou cupom da loja" className={campo} />
              <input value={ed.oferta || ''} onChange={(e) => setEd({ ...ed, oferta: e.target.value })} placeholder="Oferta (ex.: 10% com o cupom COACH10)" maxLength={120} className={campo} />
              <label className="block text-xs text-foreground-600">Quanto a loja paga por mês (R$, para o seu controle)<input type="number" min={0} step="0.01" value={ed.valorMensal || ''} onChange={(e) => setEd({ ...ed, valorMensal: Number(e.target.value) })} className={campo} /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ed.destaque !== false} onChange={(e) => setEd({ ...ed, destaque: e.target.checked })} className="h-4 w-4 accent-primary-500" />Mostrar no fim do treino</label>
            </>}
          <div className="flex gap-2"><button type="button" onClick={() => void salvarParceiro(ed).then(() => { setEd(null); avisar('Parceria salva.'); void carregar(); }).catch(falhar)} className={botao}>Salvar</button><button type="button" onClick={() => setEd(null)} className="rounded-xl border border-background-200 px-3 py-2 text-sm">Cancelar</button></div>
        </div>
      ) : <button type="button" onClick={() => setEd({ tipo: 'academia', destaque: true })} className="rounded-xl border border-background-200 px-3 py-2 text-sm font-semibold text-foreground-700">+ Parceria</button>}
    </section>
  );
}

function Empresas({ avisar, falhar }: Acoes) {
  const [lista, setLista] = useState<Empresa[]>([]);
  const [alunos, setAlunos] = useState<{ uid: string; nome: string }[]>([]);
  const [ed, setEd] = useState<Partial<Empresa> | null>(null);
  const [rel, setRel] = useState<{ id: string; texto: string } | null>(null);
  const carregar = useCallback(() => listarEmpresas().then(setLista).catch(falhar), [falhar]);
  useEffect(() => { void carregar(); verFinanceiro().then((f) => setAlunos(f.alunos.map((a) => ({ uid: a.uid, nome: a.nome })))).catch(() => undefined); }, [carregar]);
  const alterna = (uid: string) => { const a = ed?.alunos || []; setEd({ ...ed, alunos: a.includes(uid) ? a.filter((x) => x !== uid) : [...a, uid] }); };
  return (
    <section className={caixa} data-testid="empresas">
      <h2 className="font-semibold text-foreground-950">🏢 Treino para empresas</h2>
      <p className="text-xs text-foreground-500">Grupo de funcionários de uma empresa com relatório mensal para o RH: só quantos treinos cada um fez (nada de peso, medidas ou saúde).</p>
      {lista.map((e) => (
        <div key={e.id} className="rounded-xl bg-background-100 p-3 text-sm">
          <div className="flex items-start justify-between gap-2">
            <div><b>{e.nome}</b><p className="text-xs text-foreground-500">{e.alunos.length} participante(s){e.valorMensal ? ` · ${reais(e.valorMensal)}/mês` : ''}{e.contato ? ` · ${e.contato}` : ''}</p></div>
            <div className="flex gap-2 text-xs font-semibold">
              <button type="button" onClick={() => void relatorioEmpresa(e.id).then((r) => setRel({ id: e.id, texto: r.texto })).catch(falhar)} className="text-accent-700">Relatório</button>
              <button type="button" onClick={() => setEd(e)} className="text-primary-700">Editar</button>
              <button type="button" onClick={async () => { if (await confirmar(`Apagar ${e.nome}?`)) void apagarEmpresa(e.id).then(carregar).catch(falhar); }} className="text-red-600">Apagar</button>
            </div>
          </div>
          {rel && rel.id === e.id && <div className="mt-2"><pre className="whitespace-pre-wrap rounded-lg bg-background-50 p-2 text-xs" data-testid="relatorio-empresa">{rel.texto}</pre><button type="button" onClick={() => void navigator.clipboard?.writeText(rel.texto).then(() => avisar('Relatório copiado.'))} className="mt-1 text-xs font-semibold text-primary-700">Copiar para mandar ao RH</button></div>}
        </div>
      ))}
      {ed ? (
        <div className="space-y-2 rounded-xl border border-background-200 p-3">
          <input value={ed.nome || ''} onChange={(e) => setEd({ ...ed, nome: e.target.value })} placeholder="Nome da empresa" maxLength={60} className={campo} />
          <input value={ed.contato || ''} onChange={(e) => setEd({ ...ed, contato: e.target.value })} placeholder="Contato do RH (opcional)" maxLength={80} className={campo} />
          <label className="block text-xs text-foreground-600">Valor do pacote por mês (R$)<input type="number" min={0} step="0.01" value={ed.valorMensal || ''} onChange={(e) => setEd({ ...ed, valorMensal: Number(e.target.value) })} className={campo} /></label>
          <p className="text-xs font-semibold text-foreground-600">Participantes (da sua equipe)</p>
          <div className="max-h-48 space-y-1 overflow-auto">{alunos.map((a) => <label key={a.uid} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={(ed.alunos || []).includes(a.uid)} onChange={() => alterna(a.uid)} className="h-4 w-4 accent-primary-500" />{a.nome}</label>)}{!alunos.length && <p className="text-xs text-foreground-500">Sua equipe ainda está vazia.</p>}</div>
          <div className="flex gap-2"><button type="button" onClick={() => void salvarEmpresa(ed).then(() => { setEd(null); avisar('Empresa salva.'); void carregar(); }).catch(falhar)} className={botao}>Salvar</button><button type="button" onClick={() => setEd(null)} className="rounded-xl border border-background-200 px-3 py-2 text-sm">Cancelar</button></div>
        </div>
      ) : <button type="button" onClick={() => setEd({ alunos: [] })} className="rounded-xl border border-background-200 px-3 py-2 text-sm font-semibold text-foreground-700">+ Empresa</button>}
    </section>
  );
}

function FidelidadeCoach({ avisar, falhar }: Acoes) {
  const [cfg, setCfg] = useState<{ meses: number; bonus: string }>({ meses: 6, bonus: '' });
  const [ligado, setLigado] = useState(false);
  const [alunos, setAlunos] = useState<{ uid: string; nome: string; seguidos: number; faltam: number; ganhou: boolean }[]>([]);
  const carregar = useCallback(() => verFidelidadeCoach().then((r) => { if (r.fidelidade) { setCfg(r.fidelidade); setLigado(true); } else setLigado(false); setAlunos(r.alunos); }).catch(falhar), [falhar]);
  useEffect(() => { void carregar(); }, [carregar]);
  return (
    <section className={caixa} data-testid="fidelidade-coach">
      <h2 className="font-semibold text-foreground-950">💎 Bônus de fidelidade</h2>
      <p className="text-xs text-foreground-500">A cada tantos meses de mensalidade paga seguida, a aluna ganha um bônus (ex.: uma avaliação grátis ou 10% no mês seguinte). Ela vê quanto falta.</p>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs text-foreground-600">A cada (meses)<input type="number" min={2} max={24} value={cfg.meses} onChange={(e) => setCfg({ ...cfg, meses: Number(e.target.value) })} className={campo} /></label>
        <label className="col-span-2 text-xs text-foreground-600">Bônus<input value={cfg.bonus} onChange={(e) => setCfg({ ...cfg, bonus: e.target.value })} maxLength={120} placeholder="ex.: avaliação física grátis" className={campo} /></label>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => void salvarFidelidade(cfg.meses, cfg.bonus).then(() => { avisar('Bônus de fidelidade ligado.'); void carregar(); }).catch(falhar)} className={botao}>{ligado ? 'Salvar' : 'Ligar bônus'}</button>
        {ligado && <button type="button" onClick={() => void salvarFidelidade(0, '', true).then(() => { avisar('Bônus desligado.'); void carregar(); }).catch(falhar)} className="rounded-xl border border-background-200 px-3 py-2 text-sm">Desligar</button>}
      </div>
      {ligado && alunos.length > 0 && <ul className="space-y-1 text-sm">{alunos.map((a) => <li key={a.uid} className="flex justify-between"><span>{a.ganhou ? '🎁 ' : ''}{a.nome}</span><span className="text-xs text-foreground-500">{a.seguidos} mês(es) seguidos{a.ganhou ? ' · ganhou agora' : ` · faltam ${a.faltam}`}</span></li>)}</ul>}
    </section>
  );
}
