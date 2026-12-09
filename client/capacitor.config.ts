import type { CapacitorConfig } from '@capacitor/cli';

// iOS and Android apps for HandyMan. They ship the static export of this
// Next.js client (npm run build:mobile -> out/) and talk to the hosted API.
// See ../MOBILE.md.
const config: CapacitorConfig = {
  // PLACEHOLDER: replace with the final bundle ID before the first store upload.
  // It cannot be changed after an app is published.
  appId: 'com.denzel.handyman',
  appName: 'HandyMan',
  webDir: 'out',
  backgroundColor: '#f5fafa',
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#f5fafa',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#fbbf24',
    },
  },
};

export default config;
