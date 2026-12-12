import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { chatApi } from '@/lib/chat';

type Personal = {
  nome: string; foto: string; logo: string; bio: string; cidade: string; especialidades: string[];
  atendeOnline: boolean; whats: string; alunos: number; programas: number; codigo: string;
};

// Cartão "Seu personal" para o aluno: foto, nome e um resumo do perfil (o que o personal preencheu em Minha marca).
// Só aparece para quem tem personal.
export default function MeuPersonal() {
  const [p, setP] = useState<Personal | null>(null);
  const [aberto, setAberto] = useState(false);
  const [horarios, setHorarios] = useState<{ data: string; hora: string; duracao: number; local: string; cancelado: boolean }[]>([]);
  useEffect(() => {
    let vivo = true;
    chatApi<{ personal: Personal | null }>({ acao: 'meu_personal' }).then((r) => { if (vivo) setP(r.personal); }).catch(() => undefined);
    chatApi<{ horarios: typeof horarios }>({ acao: 'meus_horarios' }).then((r) => { if (vivo) setHorarios(r.horarios || []); }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  if (!p) return null;
  const foto = p.foto || p.logo;
  const detalhes = [p.cidade, p.atendeOnline ? 'atende online' : '', p.alunos > 1 ? `${p.alunos} alunos` : ''].filter(Boolean).join(' · ');
  return (
    <section data-testid="meu-personal" className="rounded-[20px] border border-background-200 bg-background-50 p-3">
      <div className="flex items-center gap-3">
        {foto
          ? <img src={foto} alt={`Foto de ${p.nome}`} className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-primary-300" />
          : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-500 text-xl font-bold text-white">{p.nome.slice(0, 1).toUpperCase()}</span>}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary-600">Seu personal</p>
          <p className="truncate font-heading text-base font-bold text-foreground-950">{p.nome}</p>
          {detalhes && <p className="truncate text-xs text-foreground-500">{detalhes}</p>}
        </div>
        <Link to="/chat" className="shrink-0 rounded-xl bg-primary-500 px-3 py-2 text-xs font-semibold text-white">Conversar</Link>
      </div>
      {horarios.length > 0 && (
        <div className="mt-2 rounded-xl bg-primary-50 px-3 py-2" data-testid="meus-horarios">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary-700"><i className="ri-calendar-schedule-line mr-1"></i>Próximos horários</p>
          <ul className="mt-0.5 space-y-0.5 text-xs text-foreground-800">
            {horarios.slice(0, 3).map((h) => (
              <li key={h.data + h.hora} className={h.cancelado ? 'text-foreground-400 line-through' : ''}>
                {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${h.data}T12:00:00Z`).getUTCDay()]} {h.data.slice(8, 10)}/{h.data.slice(5, 7)} às <b>{h.hora}</b>{h.local ? ` · ${h.local}` : ''}{h.cancelado ? ' · cancelado' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.especialidades.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {p.especialidades.map((e) => <span key={e} className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700">{e}</span>)}
        </div>
      )}
      {p.bio && (
        <button type="button" onClick={() => setAberto((v) => !v)} className={`mt-2 block w-full text-left text-xs text-foreground-700 ${aberto ? '' : 'line-clamp-2'}`} aria-expanded={aberto}>
          {p.bio}
        </button>
      )}
      {(p.programas > 0 || p.whats) && (
        <div className="mt-2 flex gap-2 text-xs font-semibold">
          {p.programas > 0 && p.codigo && <Link to={`/loja/${p.codigo}`} className="rounded-lg border border-background-200 px-2.5 py-1.5 text-foreground-800">Programas ({p.programas})</Link>}
          {p.whats && <a href={`https://wa.me/${p.whats}`} target="_blank" rel="noreferrer" className="rounded-lg border border-background-200 px-2.5 py-1.5 text-emerald-700">WhatsApp</a>}
        </div>
      )}
    </section>
  );
}
