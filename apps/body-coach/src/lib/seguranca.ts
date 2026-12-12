export const salvarHashPin = (hash: string) => localStorage.setItem('pin_evolucao', hash);
export const obterHashPin = () => localStorage.getItem('pin_evolucao');
export const removerHashPin = () => localStorage.removeItem('pin_evolucao');
export const gerarHash = async (pin: string) => {
  const msgUint8 = new TextEncoder().encode(pin);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
};
