import { Link } from 'react-router-dom';

// Botão discreto "Baixar app" nas telas principais (coach, aluno e quem treina sozinho).
// Leva para /instalar, que mostra o passo certo para Android, iPhone ou computador.
// Some quando o app já está instalado (Play Store ou tela de início abrem sem a barra do navegador).
function jaInstalado() {
  try {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

export default function BaixarApp() {
  if (jaInstalado()) return null;
  return (
    <Link to="/instalar" data-testid="baixar-app" className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-background-200 px-2.5 text-xs font-semibold text-foreground-700">
      <i className="ri-download-2-line text-primary-600" aria-hidden="true"></i>Baixar app
    </Link>
  );
}
