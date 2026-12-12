// Cofre das fotos do shape: PIN de 4 dígitos só neste aparelho, como hash.
// Não muda o formato salvo das fotos; só ajuda a decidir se mostra ou borra.

const CHAVE_PIN_HASH = 'bc_cofre_fotos_pin_hash';
const CHAVE_OCULTAR_COACH = 'bc_cofre_fotos_ocultar_coach';
const CHAVE_DESBLOQUEADO = 'bc_cofre_fotos_desbloqueado';
const SAL = 'body-coach-cofre-fotos-v1:';

export const COFRE_CHAVES = {
  pinHash: CHAVE_PIN_HASH,
  ocultarCoach: CHAVE_OCULTAR_COACH,
  desbloqueado: CHAVE_DESBLOQUEADO,
} as const;

export function pinValido(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

// Hash simples e repetido só para não guardar o PIN puro no aparelho.
// PIN de 4 dígitos tem só 10 mil opções: é trava visual/local, não é senha de banco.
export function hashPin(pin: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const texto = SAL + pin;
  for (let rodada = 0; rodada < 1000; rodada++) {
    for (let i = 0; i < texto.length; i++) {
      const c = texto.charCodeAt(i) + rodada;
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function local(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function sessao(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function temPin(): boolean {
  try {
    return !!local()?.getItem(CHAVE_PIN_HASH);
  } catch {
    return false;
  }
}

export function salvarPin(pin: string): boolean {
  if (!pinValido(pin)) return false;
  try {
    local()?.setItem(CHAVE_PIN_HASH, hashPin(pin));
    sessao()?.setItem(CHAVE_DESBLOQUEADO, '1');
    return true;
  } catch {
    return false;
  }
}

export function conferirPin(pin: string): boolean {
  if (!pinValido(pin)) return false;
  try {
    const guardado = local()?.getItem(CHAVE_PIN_HASH);
    return !!guardado && guardado === hashPin(pin);
  } catch {
    return false;
  }
}

export function removerPin(): void {
  try {
    local()?.removeItem(CHAVE_PIN_HASH);
    local()?.removeItem(CHAVE_OCULTAR_COACH);
    sessao()?.removeItem(CHAVE_DESBLOQUEADO);
  } catch {
    // Aparelho sem storage: nada para remover.
  }
}

export function estaDesbloqueado(): boolean {
  try {
    return temPin() && sessao()?.getItem(CHAVE_DESBLOQUEADO) === '1';
  } catch {
    return false;
  }
}

export function desbloquearFotos(): void {
  try {
    sessao()?.setItem(CHAVE_DESBLOQUEADO, '1');
  } catch {
    // Aparelho sem storage: o desbloqueio vale só na tela.
  }
}

export function bloquearFotos(): void {
  try {
    sessao()?.removeItem(CHAVE_DESBLOQUEADO);
  } catch {
    // Aparelho sem storage: nada para bloquear.
  }
}

export function ocultarDoCoach(): boolean {
  try {
    return local()?.getItem(CHAVE_OCULTAR_COACH) === '1';
  } catch {
    return false;
  }
}

export function definirOcultarDoCoach(valor: boolean): void {
  try {
    if (valor) local()?.setItem(CHAVE_OCULTAR_COACH, '1');
    else local()?.removeItem(CHAVE_OCULTAR_COACH);
  } catch {
    // Aparelho sem storage: a opção não fica guardada.
  }
}

// Para a galeria do coach usar quando o arquivo dela for adicionado ao chat.
export function deveEsconderDoCoach(): boolean {
  return temPin() && ocultarDoCoach();
}
