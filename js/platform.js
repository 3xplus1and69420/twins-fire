// Detección centralizada de plataforma: Móvil/APK vs. PC Desktop (>=900px)
// En Android (Capacitor nativo) SIEMPRE opera en modo Móvil.

const DESKTOP_MQ = '(min-width: 900px)';

export function isNativeAndroid() {
  try {
    return Boolean(window.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function isDesktopMode() {
  if (isNativeAndroid()) return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(DESKTOP_MQ).matches;
}

export function bindPlatformListener(onChange) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(DESKTOP_MQ);
  const handler = () => onChange(isDesktopMode());
  if (mq.addEventListener) mq.addEventListener('change', handler);
  else if (mq.addListener) mq.addListener(handler);
  return () => {
    if (mq.removeEventListener) mq.removeEventListener('change', handler);
    else if (mq.removeListener) mq.removeListener(handler);
  };
}
