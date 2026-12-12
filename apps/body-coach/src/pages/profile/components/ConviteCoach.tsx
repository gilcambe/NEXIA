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

  const [verCartao, setVerCartao] = useState(false);
  return (
    <Card>
      {verCartao && <CartaoVisita nome={nome} especialidades={especialidades} cidade={cidade} linkConvite={window.location.origin + '/convite/' + codigo} onClose={() => setVerCartao(false)} />}
      <h3 className="mb-2 font-heading text-lg font-bold">Convide seus alunos</h3>
      <p className="mb-4 text-sm text-foreground-600">Seu código: <strong className="text-foreground-900">{codigo}</strong></p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={copiar} className="rounded-xl bg-primary-500 py-2.5 font-semibold text-white">Copiar link</button>
        <button onClick={() => setVerCartao(true)} className="rounded-xl border border-primary-300 font-semibold text-primary-700">Cartão de visita</button>
      </div>
    </Card>
  );
}
