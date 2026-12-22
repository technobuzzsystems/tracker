import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.siddhivinayak.groups',
  appName: 'Siddhivinayak Groups',
  webDir: 'dist/Payroll-System/browser',
  server: {
    url: 'https://tracker.technobuzzsystems.com/',
    cleartext: false,
    allowNavigation: ['tracker.technobuzzsystems.com']
  }
};

export default config;
