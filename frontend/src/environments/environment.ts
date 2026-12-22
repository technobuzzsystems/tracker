const isNativeApp =
  typeof window !== 'undefined' &&
  Boolean((window as any).Capacitor?.isNativePlatform?.());

export const environment = {
  production: true,
  apiBaseUrl: isNativeApp ? 'https://tracker.technobuzzsystems.com/api/v1' : '/api/v1',
  appName: 'Siddhivinayak Field Operations',
  version: '1.0.0',
  socketUrl: isNativeApp ? 'https://tracker.technobuzzsystems.com' : '',
};
