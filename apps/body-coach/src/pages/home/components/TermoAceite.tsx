import { useEffect, useState } from 'react';
import { chatApi } from '@/lib/chat';

// Aluno: o termo de responsabilidade/contrato do personal, para ler e aceitar com o nome completo.
export default function TermoAceite() {
  const [termo, setTermo] = useState<{ texto: string; versao: string } | null>(null);
  const [aceito, setAceito] = useState(true);
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [li, setLi] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    let vivo = true;
    chatApi<{ termo: { texto: string; versao: string } | null; aceito?: boolean }>({ acao: 'termo_meu' })
      .then((r) => { if (vivo) { setTermo(r.termo); setAceito(!!r.aceito); } }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  if (!termo || aceito) return null;

  const aceitar = async () => {
    setEnviando(true); setErro('');
    try { await chatApi({ acao: 'termo_aceitar', nome, versao: termo.versao, aparelho: navigator.userAgent.slice(0, 200) }); setAceito(true); }
    catch (e) { setErro((e as Error).message); }
    finally { setEnviando(false); }
  };
  return (
    <section className="rounded-[20px] border border-secondary-300 bg-secondary-50 p-3" data-testid="termo-aceite">
      <p className="text-sm font-semibold text-foreground-900"><i className="ri-quill-pen-line mr-1 text-secondary-700"></i>Seu personal pede que você leia e aceite o termo</p>
      {!aberto ? (
        <button type="button" onClick={() => setAberto(true)} className="mt-2 w-full rounded-xl bg-secondary-500 py-2.5 text-sm font-semibold text-white">Ler o termo</button>
      ) : (
        <div className="mt-2 space-y-2">
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-background-50 p-3 font-sans text-sm text-foreground-800">{termo.texto}</pre>
          <label className="flex items-start gap-2 text-sm text-foreground-800"><input type="checkbox" checked={li} onChange={(e) => setLi(e.target.checked)} className="mt-1" />Li e concordo com o termo acima.</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="Seu nome completo" aria-label="Seu nome completo" className="w-full rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-sm" />
          {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
          <button type="button" disabled={!li || nome.trim().split(/\s+/).length < 2 || enviando} onClick={() => void aceitar()} className="w-full rounded-xl bg-secondary-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50" data-testid="termo-aceitar">{enviando ? 'Enviando...' : 'Aceito'}</button>
        </div>
      )}
    </section>
  );
}
