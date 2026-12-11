// Navegador de dentro do Instagram, Facebook, TikTok etc.: o Google bloqueia o login nesses apps
// ("disallowed_useragent"). Detecta para avisar e oferecer abrir no navegador do celular.
export function navegadorInterno(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string | null {
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'TikTok';
  if (/\bLine\//i.test(ua)) return 'Line';
  return null;
}

export const ehAndroid = (ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : '') => /Android/i.test(ua);

// No Android abre direto no Chrome; no iPhone não há como forçar (a pessoa usa o menu ••• do app).
export function linkParaChrome(url: string): string {
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
