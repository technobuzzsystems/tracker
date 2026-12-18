const isNativeApp =
  typeof window !== 'undefined' &&
  Boolean((window as any).Capacitor?.isNativePlatform?.());

export const environment = {
  production: true,
  apiBaseUrl: isNativeApp ? 'https://payroll.technobuzzsystems.com/api/v1' : '/api/v1',
  appName: 'Payroll System',
  version: '1.0.0',
  socketUrl: isNativeApp ? 'https://payroll.technobuzzsystems.com' : '',
};