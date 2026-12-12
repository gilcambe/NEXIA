import { createContext, useContext, useState, useEffect } from 'react';
import { obterHashPin, gerarHash } from '../lib/seguranca';

interface CofreContextType {
  trancado: boolean;
  desbloquear: (pin: string) => Promise<boolean>;
  definirPin: (pin: string) => Promise<void>;
  temPin: boolean;
}

const CofreContext = createContext<CofreContextType | undefined>(undefined);

export function CofreProvider({ children }: { children: React.ReactNode }) {
  const [trancado, setTrancado] = useState(!!obterHashPin());
  const [temPin, setTemPin] = useState(!!obterHashPin());

  const desbloquear = async (pin: string) => {
    const hash = await gerarHash(pin);
    if (hash === obterHashPin()) {
      setTrancado(false);
      return true;
    }
    return false;
  };

  const definirPin = async (pin: string) => {
    const hash = await gerarHash(pin);
    localStorage.setItem('pin_evolucao', hash);
    setTrancado(true);
    setTemPin(true);
  };

  return <CofreContext.Provider value={{ trancado, desbloquear, definirPin, temPin }}>{children}</CofreContext.Provider>;
}

export const useCofre = () => {
  const context = useContext(CofreContext);
  if (!context) throw new Error('useCofre deve ser usado dentro de um CofreProvider');
  return context;
};
