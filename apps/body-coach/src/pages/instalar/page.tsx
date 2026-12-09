import { Link } from 'react-router-dom';
import InstallButton from '@/components/feature/InstallButton';
import { LINK_APP, LINK_PLAY, qualAparelho } from '@/lib/instalar';

// /instalar: leva cada aparelho ao jeito certo de ter o app. Android: pelo Chrome (Instalar app), porque na
// Play Store o app ainda está em teste fechado e só os testadores o encontram.
export default function Instalar() {
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
  const aparelho = qualAparelho(navigator.userAgent, standalone, navigator.maxTouchPoints, navigator.platform);
  return (
    <main className="mx-auto min-h-screen max-w-md space-y-5 bg-background-50 px-4 py-8 text-foreground-950">
      <header className="text-center">
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={72} height={72} className="mx-auto rounded-2xl" />
        <h1 className="mt-3 font-heading text-2xl font-bold">Instalar o Body Coach</h1>
        <p className="mt-1 text-sm text-foreground-600">Abre como app, em tela cheia, sem a barra de endereço.</p>
      </header>

      {aparelho === 'instalado' && (
        <section className="rounded-2xl border border-primary-300 bg-primary-100 p-4 text-center" data-testid="instalar-ok">
          <p className="font-semibold">O app já está instalado neste aparelho.</p>
          <Link to="/" className="mt-3 inline-block rounded-xl bg-primary-500 px-5 py-3 font-semibold text-background-50">Abrir o app</Link>
        </section>
      )}

      {aparelho === 'android' && (
        <section className="space-y-3 rounded-2xl border border-background-200 p-4" data-testid="instalar-android">
          <div className="flex justify-center"><InstallButton /></div>
          <p className="font-semibold">No Android, pelo Chrome:</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground-700">
            <li>Toque nos <b>3 pontinhos</b> <i className="ri-more-2-fill"></i> no canto de cima.</li>
            <li>Toque em <b>“Instalar app”</b> (ou “Adicionar à tela inicial” → <b>Instalar</b>).</li>
            <li>Abra o Body Coach pelo ícone novo: ele abre em tela cheia, como app.</li>
          </ol>
          <p className="text-xs text-foreground-500">É testador da Play Store? <a href={LINK_PLAY} target="_blank" rel="noopener noreferrer" className="underline">Baixe pela loja</a>.</p>
        </section>
      )}

      {aparelho === 'iphone' && (
        <section className="space-y-2 rounded-2xl border border-background-200 p-4" data-testid="instalar-iphone">
          <p className="font-semibold">No iPhone, pelo Safari:</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground-700">
            <li>Toque em <i className="ri-share-box-line"></i> Compartilhar.</li>
            <li>Toque em “Adicionar à Tela de Início”.</li>
            <li>Abra o Body Coach pelo ícone novo: ele abre em tela cheia.</li>
          </ol>
        </section>
      )}

      {aparelho === 'computador' && (
        <section className="space-y-3 rounded-2xl border border-background-200 p-4" data-testid="instalar-computador">
          <p className="text-sm text-foreground-700">No celular, abra <b>{LINK_APP.replace('https://', '')}instalar</b> e siga o passo a passo. Neste computador, instale pelo botão abaixo ou pelo ícone de instalar na barra de endereço.</p>
          <div className="flex justify-center"><InstallButton /></div>
        </section>
      )}

      <p className="text-center"><Link to="/" className="text-sm text-foreground-500 underline">Continuar no navegador</Link></p>
    </main>
  );
}
