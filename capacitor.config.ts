import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.techqivik.smartschool',
  appName: 'Smart School AI',
  webDir: 'www',
  android: {
    // Loads the app from https://localhost inside the phone (this origin is allowed by the backend CORS list).
    // Bus driver's live location: keeps GPS updates coming after 5 minutes in the background (background-geolocation plugin).
    useLegacyBridge: true,
  },
};

export default config;
