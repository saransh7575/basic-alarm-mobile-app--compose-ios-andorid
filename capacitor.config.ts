import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nightbell.alarm',
  appName: 'Nightbell',
  webDir: 'dist',
  backgroundColor: '#000000',
  ios: {
    contentInset: 'always',
    backgroundColor: '#000000',
    preferredContentMode: 'mobile',
  },
  android: {
    backgroundColor: '#000000',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#000000',
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_nightbell',
      iconColor: '#F59E0B',
      sound: 'dawn_chime.wav',
    },
  },
};

export default config;
