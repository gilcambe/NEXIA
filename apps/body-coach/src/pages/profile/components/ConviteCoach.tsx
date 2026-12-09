import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import { useAuth } from '@/components/feature/AuthContext';
import { chatApi, type Contato } from '@/lib/chat';
import { virarCoach } from '@/lib/papelCoach';

// Perfil do coach: link próprio para convidar alunos. Cada aluno que abre o link entra na equipe deste coach.
export default function ConviteCoach() {
  const { user, profile } = useAuth();
  const [info, setInfo] = useState<{ papel: 'coach' | 'aluno' | 'nenhum'; codigo?: string; alunos: Contato[] } | null>(null);
  const [msg, setMsg] = useState('');

  const carregar = async () => {
    try { const r = await chatApi<{ papel: 'coach' | 'aluno'; codigo?: string; contatos: Contato[] }>({ acao: 'contatos' }); setInfo({ papel: r.papel, codigo: r.codigo, alunos: r.contatos }); }
    catch { setInfo({ papel: 'nenhum', alunos: [] }); }
  };
  useEffect(() => { if (user) void carregar(); }, [user]);

  const virarCoachClick = async () => {
    setMsg('');
    try { if (await virarCoach(profile?.nickname || profile?.full_name || user?.email?.split('@')[0] || 'Coach', profile?.photo_data ?? '')) await carregar(); }
    catch (e) { setMsg((e as Error).message); }
  };

  if (!info) return null;
  const link = info.codigo ? `${window.location.origin}${import.meta.env.BASE_URL}c/${info.codigo}` : '';
  const copiar = async () => { try { await navigator.clipboard.writeText(link); setMsg('Link copiado! Cole no WhatsApp.'); } catch { setMsg('Não consegui copiar. Segure o link e copie.'); } };
  const compartilhar = async () => { try { await navigator.share({ title: 'Meu treino no Body Coach', text: 'Entre na minha equipe de treino:', url: link }); } catch { /* cancelou */ } };

  return (
    <Card padding="p-3">
      <div className="flex items-center gap-2"><i className="ri-group-line text-lg text-primary-500"></i><h2 className="font-heading text-sm font-semibold text-foreground-950">Sou coach / personal</h2></div>
      {info.papel === 'coach' ? (
        <>
          <p className="mt-2 text-sm text-foreground-600">Envie este link para os seus alunos. Quem abrir entra na sua equipe e já fala com você. Cada aluno só vê a própria conversa.</p>
          <p className="mt-2 break-all rounded-lg border border-background-200 bg-background-100 px-3 py-2 text-xs text-foreground-800" aria-label="Seu link de convite">{link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => void copiar()} className="rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-background-50"><i className="ri-file-copy-line mr-1"></i>Copiar link</button>
            {typeof navigator.share === 'function' && <button onClick={() => void compartilhar()} className="rounded-xl border border-primary-300 px-4 py-2 text-sm font-semibold text-primary-700"><i className="ri-share-line mr-1"></i>Compartilhar</button>}
            <Link to="/chat" className="rounded-xl border border-background-200 px-4 py-2 text-sm font-medium text-foreground-700">Ver meus alunos ({info.alunos.length})</Link>
            <Link to="/coach/evolucao" className="rounded-xl border border-background-200 px-4 py-2 text-sm font-medium text-foreground-700">Evolução dos alunos</Link>
            <Link to="/coach/demonstracoes" className="rounded-xl border border-background-200 px-4 py-2 text-sm font-medium text-foreground-700"><i className="ri-video-add-line mr-1"></i>Minhas demonstrações</Link>
          </div>
          <p className="mt-2 text-xs text-foreground-500">Código: <strong>{info.codigo}</strong></p>
        </>
      ) : info.papel === 'aluno' && info.alunos.length ? (
        <div className="mt-1 flex items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-foreground-600">Você está na equipe de {info.alunos[0].nome}. Também treina pessoas?</p>
          <button onClick={() => void virarCoachClick()} className="shrink-0 rounded-lg border border-primary-300 px-3 py-1.5 text-xs font-semibold text-primary-700">Virar coach</button>
        </div>
      ) : (
        <>
          <div className="mt-1 flex items-center gap-2">
            <p className="min-w-0 flex-1 text-xs text-foreground-600">Treina outras pessoas? Ganhe seu link de convite.</p>
            <button onClick={() => void virarCoachClick()} className="shrink-0 rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-semibold text-background-50">Ativar modo coach</button>
          </div>
        </>
      )}
      {msg && <p role="status" className="mt-2 text-sm text-primary-700">{msg}</p>}
    </Card>
  );
}
