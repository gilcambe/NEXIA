// Atalho para o app de benefício de academia do aluno (Wellhub, TotalPass), como o atalho de música:
// o Body Coach não se conecta a eles (só academias parceiras têm API), apenas abre o app para o check-in.
// Android: abre o app instalado; se não tiver, cai na Play Store. iPhone e computador: página oficial na loja.
// Lojas conferidas em 12/12/2026 (Play: com.gympass e com.totalpassmobile; App Store: 703761434 e 1506830649).
import { ehAndroid } from './navegadorInterno';

export interface AppAcademia { id: 'wellhub' | 'totalpass'; nome: string; pacote: string; play: string; appStore: string; cor: string }

export const APPS_ACADEMIA: AppAcademia[] = [
  { id: 'wellhub', nome: 'Wellhub', pacote: 'com.gympass', play: 'https://play.google.com/store/apps/details?id=com.gympass', appStore: 'https://apps.apple.com/br/app/id703761434', cor: '#D8385E' },
  { id: 'totalpass', nome: 'TotalPass', pacote: 'com.totalpassmobile', play: 'https://play.google.com/store/apps/details?id=com.totalpassmobile', appStore: 'https://apps.apple.com/br/app/id1506830649', cor: '#1D1D1B' },
];

const ehIphone = (ua: string) => /iPhone|iPad|iPod/i.test(ua);

export function linkAppAcademia(app: AppAcademia, ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string {
  if (ehAndroid(ua)) return `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${app.pacote};S.browser_fallback_url=${encodeURIComponent(app.play)};end`;
  if (ehIphone(ua)) return app.appStore;
  return app.play;
}
