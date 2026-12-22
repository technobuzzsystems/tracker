const isNativeApp =
  typeof window !== 'undefined' &&
  (Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && !window.location.port));

export const environment = {
  production: true,
  apiBaseUrl: isNativeApp ? 'https://tracker.technobuzzsystems.com/api/v1' : '/api/v1',
  appName: 'Siddhivinayak Field Operations',
  version: '1.0.10',
  socketUrl: isNativeApp ? 'https://tracker.technobuzzsystems.com' : '',
};
