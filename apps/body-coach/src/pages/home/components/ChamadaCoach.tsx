import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/components/feature/AuthContext';
import { carregarTreinos } from '@/lib/ferramentas/useHistorico';
import { diasSemTreinar } from '@/lib/ferramentas/conquistas';
import { papelEContatos } from '@/lib/papelCoach';
import { falar, vozDisponivel } from '@/lib/ferramentas/vozCoach';
import { deveLigar, fraseChamada } from '@/lib/geniais';

const hoje = () => new Date().toISOString().slice(0, 10);

// "O coach está ligando": quando o aluno some 3+ dias, o app toca como uma ligação e, ao atender,
// fala um recado de voz (voz do próprio celular, grátis). Uma vez por dia no máximo.
export default function ChamadaCoach() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [chamada, setChamada] = useState<{ quem: string; texto: string } | null>(null);
  const [atendida, setAtendida] = useState(false);
  const som = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!user) return;
    let vivo = true;
    void (async () => {
      const forcar = new URLSearchParams(location.search).get('chamada') === '1';
      let ja = false;
      try { ja = localStorage.getItem('bc_chamada_dia') === hoje(); } catch { /* sem armazenamento */ }
      const treinos = await carregarTreinos(user.id).catch(() => []);
      const dias = diasSemTreinar(treinos.map((t) => new Date(t.done_at)));
      if (!forcar && !deveLigar(dias, ja)) return;
      const info = await papelEContatos().catch(() => null);
      const coach = info?.papel === 'aluno' ? info.contatos[0]?.nome : undefined;
      const nome = String((profile as unknown as { name?: string; full_name?: string } | null)?.name ?? (profile as unknown as { full_name?: string } | null)?.full_name ?? '');
      if (vivo) setChamada({ quem: coach || 'Body Coach', texto: fraseChamada(nome, dias ?? 3, coach) });
    })();
    return () => { vivo = false; };
  }, [user, profile]);

  // Toque discreto + vibração enquanto não atende.
  useEffect(() => {
    if (!chamada || atendida) return;
    try { navigator.vibrate?.([400, 200, 400, 1200, 400, 200, 400]); } catch { /* sem vibração */ }
    let ctx: AudioContext | null = null;
    try {
      ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      som.current = ctx;
      for (let i = 0; i < 4; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = i % 2 ? 660 : 880; g.gain.value = 0.05;
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + i * 0.7); o.stop(ctx.currentTime + i * 0.7 + 0.35);
      }
    } catch { /* sem áudio */ }
    return () => { void ctx?.close().catch(() => {}); };
  }, [chamada, atendida]);

  if (!chamada) return null;
  const fechar = () => {
    try { localStorage.setItem('bc_chamada_dia', hoje()); } catch { /* sem armazenamento */ }
    try { window.speechSynthesis?.cancel(); } catch { /* sem voz */ }
    setChamada(null);
  };
  const atender = () => { setAtendida(true); if (vozDisponivel()) falar(chamada.texto, true); };

  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-[radial-gradient(circle_at_50%_30%,#3b1d10,#0b0f17_70%)] px-6 py-16 text-white" role="dialog" aria-label="Chamada do coach" data-testid="chamada-coach">
      <div className="text-center">
        <p className="text-sm text-white/60">{atendida ? 'Recado de voz' : 'Chamada do Body Coach'}</p>
        <div className="relative mx-auto mt-8 flex h-32 w-32 items-center justify-center">
          {!atendida && <span className="absolute inset-0 animate-ping rounded-full bg-primary-500/30" />}
          <span className="relative flex h-28 w-28 items-center justify-center rounded-full bg-primary-500 font-heading text-5xl font-bold text-background-50">{chamada.quem.charAt(0).toUpperCase()}</span>
        </div>
        <p className="mt-6 font-heading text-3xl font-bold">{chamada.quem}</p>
        {atendida && <p className="mx-auto mt-5 max-w-xs text-base leading-relaxed text-white/85">"{chamada.texto}"</p>}
      </div>
      {atendida ? (
        <div className="w-full max-w-xs space-y-2">
          <button type="button" onClick={() => { fechar(); navigate('/ferramentas/treinos-prontos'); }} className="w-full rounded-2xl bg-primary-500 py-4 text-lg font-bold text-background-50">Bora, 20 minutos!</button>
          <button type="button" onClick={fechar} className="w-full py-3 text-sm text-white/60">Agora não</button>
        </div>
      ) : (
        <div className="flex w-full max-w-xs justify-between">
          <button type="button" onClick={fechar} aria-label="Recusar" className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-3xl"><i className="ri-phone-fill rotate-[135deg]"></i></button>
          <button type="button" onClick={atender} aria-label="Atender" className="bc-reluz flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-3xl"><i className="ri-phone-fill"></i></button>
        </div>
      )}
    </div>
  );
}
