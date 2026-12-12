import { useEffect, useState } from 'react';
import { chatApi } from '@/lib/chat';

// Termo de responsabilidade e contrato (coach): escreve ou usa o modelo, liga, vê quem aceitou e imprime o registro.
interface Aceite { nome: string; em: number; versao: string; texto: string; aparelho: string }
interface Aluno { uid: string; nome: string; situacao: 'aceito' | 'pendente' | 'versao_antiga'; aceite?: Aceite }
const SIT: Record<Aluno['situacao'], [string, string]> = {
  aceito: ['Aceito', 'text-green-700'],
  pendente: ['Ainda não aceitou', 'text-foreground-500'],
  versao_antiga: ['Aceitou a versão antiga', 'text-secondary-800'],
};
const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export default function Termo() {
  const [texto, setTexto] = useState<string | null>(null);
  const [ativo, setAtivo] = useState(false);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [editando, setEditando] = useState(false);
  const [msg, setMsg] = useState('');

  const carregar = () => {
    void chatApi<{ ativo: boolean; texto: string }>({ acao: 'termo_ver' }).then((r) => { setTexto(r.texto); setAtivo(r.ativo); setEditando(!r.ativo); }).catch((e: Error) => setMsg(e.message));
    void chatApi<{ alunos: Aluno[] }>({ acao: 'termo_painel' }).then((r) => setAlunos(r.alunos)).catch(() => undefined);
  };
  useEffect(carregar, []);

  const salvar = async (liga: boolean) => {
    if (texto == null) return;
    setMsg('');
    try {
      const r = await chatApi<{ ativo: boolean; mudou: boolean }>({ acao: 'termo_salvar', texto, ativo: liga });
      setAtivo(r.ativo); setEditando(false);
      setMsg(!liga ? 'Termo desligado.' : r.mudou ? 'Termo salvo. Seus alunos vão ver e aceitar ao abrir o app.' : 'Nada mudou no texto.');
      carregar();
    } catch (e) { setMsg((e as Error).message); }
  };
  // Registro para imprimir/salvar em PDF: texto aceito, nome digitado, data e aparelho.
  const imprimir = (a: Aluno) => {
    if (!a.aceite) return;
    const w = window.open('', '_blank');
    if (!w) { setMsg('Libere as janelas do navegador para imprimir.'); return; }
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Termo — ${esc(a.aceite.nome)}</title><body style="font-family:sans-serif;max-width:720px;margin:24px auto;line-height:1.5"><pre style="white-space:pre-wrap;font-family:inherit">${esc(a.aceite.texto)}</pre><hr><p><b>Aceito eletronicamente por:</b> ${esc(a.aceite.nome)}<br><b>Data e hora:</b> ${quando(a.aceite.em)}<br><b>Versão do termo:</b> ${esc(a.aceite.versao)}<br><b>Aparelho:</b> ${esc(a.aceite.aparelho || '—')}</p><script>print()</script></body>`);
    w.document.close();
  };

  if (texto == null) return <p className="mx-auto max-w-2xl p-4 text-sm text-foreground-500">{msg || <><i className="ri-loader-4-line mr-2 animate-spin"></i>Carregando...</>}</p>;
  const aceitos = alunos.filter((a) => a.situacao === 'aceito').length;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3" data-testid="termo-coach">
      <h1 className="font-heading text-2xl font-bold text-foreground-950">Termo e contrato</h1>
      <p className="text-sm text-foreground-600">O aluno lê e aceita no app digitando o nome completo. Fica guardado o texto exato, a data, a hora e o aparelho. Se você mudar o texto, todos aceitam de novo.</p>
      {msg && <p role="status" className="rounded-lg bg-accent-50 px-3 py-2 text-sm text-accent-800">{msg}</p>}

      {ativo && (
        <section className="rounded-2xl border border-background-200 bg-background-50 p-3">
          <p className="text-sm font-semibold text-foreground-900" data-testid="termo-contagem">{aceitos} de {alunos.length} alunos aceitaram</p>
          <ul className="mt-1 divide-y divide-background-200">
            {alunos.map((a) => (
              <li key={a.uid} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium text-foreground-900">{a.nome}</span><span className={`block text-xs ${SIT[a.situacao][1]}`}>{SIT[a.situacao][0]}{a.aceite ? ` · ${quando(a.aceite.em)}` : ''}</span></span>
                {a.aceite && <button type="button" onClick={() => imprimir(a)} className="shrink-0 rounded-lg border border-background-200 px-2.5 py-1 text-xs font-semibold text-foreground-700"><i className="ri-printer-line mr-1"></i>Registro</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2 rounded-2xl border border-background-200 bg-background-50 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground-900">Texto do termo</p>
          {ativo && !editando && <button type="button" onClick={() => setEditando(true)} className="text-xs font-semibold text-primary-600">Editar</button>}
        </div>
        {editando
          ? <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={8000} rows={14} className="w-full rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-sm text-foreground-900" aria-label="Texto do termo" />
          : <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap font-sans text-sm text-foreground-700">{texto}</pre>}
        {editando && <p className="text-xs text-foreground-500">Modelo de partida: ajuste ao seu jeito de trabalhar. Para valor jurídico maior, peça a um advogado para revisar.</p>}
        {editando && <button type="button" onClick={() => void salvar(true)} className="w-full rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-background-50 dark:text-foreground-950" data-testid="termo-ligar">{ativo ? 'Salvar termo' : 'Ligar termo para os alunos'}</button>}
        {ativo && <button type="button" onClick={() => void salvar(false)} className="w-full rounded-xl border border-background-200 py-2 text-xs font-semibold text-foreground-600">Desligar termo</button>}
      </section>
    </div>
  );
}
