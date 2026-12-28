// True inside the iOS/Android app (Capacitor), false in a normal browser.
// The app's web view also reports its hostname as "localhost", so code that
// treats localhost as "local development" must check this first.
export const isNativeApp = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

// Local development in a desktop browser (not the native app).
export const isLocalDevBrowser = (): boolean =>
  typeof window !== 'undefined' && !isNativeApp() && ['localhost', '127.0.0.1'].includes(window.location.hostname);

// Which app this is, or 'web' in a browser.
export const appPlatform = (): 'web' | 'android' | 'ios' => {
  if (!isNativeApp()) return 'web';
  const platform = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  return platform === 'ios' ? 'ios' : 'android';
};
