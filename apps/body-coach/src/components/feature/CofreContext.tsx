import { createContext, useContext, useState, useEffect } from 'react';
import { createContext, useContext, useState } from 'react';
import { obterHashPin, gerarHash, salvarHashPin } from '../../lib/seguranca';

interface CofreContextType {
  trancado: boolean;
  setTrancado: (v: boolean) => void;
  desbloquear: (pin: string) => Promise<boolean>;
  definirPin: (pin: string) => Promise<void>;
  temPin: boolean;
}

const CofreContext = createContext<CofreContextType | undefined>(undefined);

export function CofreProvider({ children }: { children: React.ReactNode }) {
  const [temPin] = useState(!!obterHashPin());
  const [trancado, setTrancado] = useState(temPin);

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
    salvarHashPin(hash);
    setTrancado(true);
  };

  return <CofreContext.Provider value={{ trancado, setTrancado, desbloquear, definirPin, temPin }}>{children}</CofreContext.Provider>;
}

export const useCofre = () => {
  const context = useContext(CofreContext);
  if (!context) throw new Error('useCofre deve ser usado dentro de um CofreProvider');
  return context;
};
