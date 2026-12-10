import { useWakeLock } from './useWakeLock';

// Nome antigo da trava de tela (Wake Lock, grátis no Chrome e no iPhone com iOS 16.4+).
// Mantido por compatibilidade: a implementação única vive em useWakeLock.
// Use useWakeLock em código novo.
export function useTelaLigada(ativo: boolean) {
  useWakeLock(ativo);
}
