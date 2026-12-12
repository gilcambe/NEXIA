import { useState } from 'react';
import { marcarAula, type Compra } from '@/lib/coach/negocio';

// Quem comprou o curso: módulos, aulas (abre o vídeo), marcar como vista, progresso e o certificado ao terminar.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export default function CursoAberto({ compra, aluno }: { compra: Compra; aluno: string }) {
  const c = compra.curso;
  const [feitas, setFeitas] = useState<string[]>(c?.feitas ?? []);
  const [concluido, setConcluido] = useState<number | null>(c?.concluido ?? null);
  const [erro, setErro] = useState('');
  if (!c) return null;
  const pct = c.total ? Math.round((feitas.length / c.total) * 100) : 0;

  const marcar = async (chave: string) => {
    const feita = !feitas.includes(chave);
    setFeitas((f) => (feita ? [...f, chave] : f.filter((x) => x !== chave)));
    try { const r = await marcarAula(compra.id, chave, feita); setFeitas(r.feitas); setConcluido(r.concluido); }
    catch (e) { setErro((e as Error).message); setFeitas((f) => (feita ? f.filter((x) => x !== chave) : [...f, chave])); }
  };
  const certificado = () => {
    const w = window.open('', '_blank');
    if (!w) { setErro('Libere as janelas do navegador para abrir o certificado.'); return; }
    const data = new Date(concluido ?? Date.now()).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    const horas = c.total;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Certificado — ${esc(compra.titulo)}</title><style>@page{size:A4 landscape;margin:0}body{margin:0;font-family:Georgia,serif;background:#fff}.c{box-sizing:border-box;width:297mm;height:210mm;padding:22mm;border:10px double #f97316;display:flex;flex-direction:column;justify-content:center;text-align:center;color:#1f2226}h1{font-size:44px;letter-spacing:4px;margin:0 0 8mm}p{font-size:18px;margin:3mm 0}.n{font-size:34px;font-weight:bold;margin:6mm 0}.a{margin-top:16mm;font-size:16px}</style><div class="c"><h1>CERTIFICADO</h1><p>Certificamos que</p><p class="n">${esc(aluno)}</p><p>concluiu o curso <b>${esc(compra.titulo)}</b>, com ${horas} aula${horas === 1 ? '' : 's'}, em ${data}.</p><p class="a">${esc(c.coach || 'Seu coach')}<br><small>Body Coach</small></p></div><script>print()</script>`);
    w.document.close();
  };

  return (
    <div className="mt-3 space-y-2 rounded-xl bg-background-100/70 p-3" data-testid="curso-aberto">
      <div className="flex items-center justify-between text-xs font-semibold text-foreground-700"><span>{feitas.length} de {c.total} aulas</span><span>{pct}%</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-background-200"><div className="h-full rounded-full bg-accent-500" style={{ width: `${pct}%` }}></div></div>
      {c.modulos.map((m, i) => (
        <div key={i}>
          <p className="mt-2 text-sm font-bold text-foreground-900">{i + 1}. {m.titulo}</p>
          <ul className="mt-1 space-y-1">
            {m.aulas.map((a, j) => {
              const k = `${i}-${j}`; const ok = feitas.includes(k);
              return (
                <li key={k} className="flex items-center gap-2 rounded-lg bg-background-50 px-2.5 py-2 text-sm">
                  <button type="button" onClick={() => void marcar(k)} aria-pressed={ok} aria-label={ok ? `Desmarcar ${a.titulo}` : `Marcar ${a.titulo} como vista`} className="shrink-0"><i className={`${ok ? 'ri-checkbox-circle-fill text-accent-600' : 'ri-checkbox-blank-circle-line text-foreground-400'} text-xl`}></i></button>
                  <span className={`min-w-0 flex-1 ${ok ? 'text-foreground-500 line-through' : 'text-foreground-900'}`}>{a.titulo}</span>
                  <a href={a.video} target="_blank" rel="noopener noreferrer" onClick={() => { if (!ok) void marcar(k); }} className="shrink-0 rounded-lg bg-accent-600 px-2.5 py-1 text-xs font-semibold text-white">▶ Assistir</a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {erro && <p role="alert" className="text-xs text-red-600">{erro}</p>}
      {concluido
        ? <button type="button" onClick={certificado} className="mt-2 w-full rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-white" data-testid="curso-certificado">🎓 Baixar meu certificado</button>
        : <p className="mt-1 text-xs text-foreground-500">Termine todas as aulas para liberar o certificado.</p>}
    </div>
  );
}
