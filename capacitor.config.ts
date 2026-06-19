import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.moyo.project',
  appName: 'MOYO',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
