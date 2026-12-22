import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.siddhivinayak.groups',
  appName: 'Siddhivinayak Field Tracker',
  webDir: 'dist/Payroll-System/browser',
  backgroundColor: '#ffffff',
  server: {
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: ['tracker.technobuzzsystems.com']
  },
  android: {
    backgroundColor: '#ffffff',
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false
  }
};

export default config;
