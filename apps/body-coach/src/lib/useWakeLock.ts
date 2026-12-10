import { useEffect } from 'react';

// Mantém a tela acesa enquanto `ativo` (durante o treino), para não apagar com a mão suada.
// Sem suporte do navegador, simplesmente não faz nada.
// Pede a trava de novo sempre que o navegador a solta sozinho (tela apagou, aba oculta,
// bateria fraca): o treino continua sem o aluno precisar tocar na tela.
// Com a tela apagada de propósito, o treino não depende da trava: o descanso conta pelo
// relógio (DescansoTimer), o fim do descanso é avisado pelo service worker (avisos) ou
// pelo áudio mudo da tela bloqueada (treinoBloqueado), e o andamento fica salvo no celular.
export function useWakeLock(ativo: boolean) {
  useEffect(() => {
    if (!ativo || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelado = false;
    let pedindo = false;
    const pedir = () => {
      if (cancelado || pedindo || document.visibilityState !== 'visible') return;
      pedindo = true;
      navigator.wakeLock.request('screen').then((l) => {
        pedindo = false;
        if (cancelado) { void l.release(); return; }
        lock = l;
        // O navegador pode soltar a trava sozinho (ex.: bateria fraca): pede de novo.
        l.addEventListener('release', () => { if (!cancelado) { lock = null; pedir(); } });
      }).catch(() => { pedindo = false; /* negado ou aba oculta */ });
    };
    pedir();
    const voltou = () => { if (document.visibilityState === 'visible') pedir(); };
    document.addEventListener('visibilitychange', voltou);
    return () => {
      cancelado = true;
      document.removeEventListener('visibilitychange', voltou);
      void lock?.release();
    };
  }, [ativo]);
}
