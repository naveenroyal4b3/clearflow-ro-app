import type { ExpoConfig } from 'expo/config';

// The release workflow sets ANDROID_VERSION_CODE (GitHub run number) so every Play upload is higher
// than the last. The Capacitor app already used codes up to 5, so local builds start above that.
const versionCode = Number(process.env.ANDROID_VERSION_CODE) || 100;

const config: ExpoConfig = {
  name: 'TiruFix',
  slug: 'clearflow-ro',
  version: '2.0.0',
  scheme: 'clearflow',
  // Phones are kept in portrait at run time (src/lib/orientation.ts); large screens rotate freely.
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  android: {
    // Same package as the Play Store listing, so this app installs as an update.
    package: 'com.naveenroyal4b3.clearflow',
    versionCode,
    // Keep login sessions and cached business data out of device and cloud backups.
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png'
    },
    // The app shows no ads; keep libraries from adding the advertising ID permission.
    blockedPermissions: ['com.google.android.gms.permission.AD_ID'],
    predictiveBackGestureEnabled: false
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-sharing',
    // Product photos. Choosing a photo uses Android's system photo picker, which needs no storage
    // permission; the camera permission is asked only when the owner taps "Take photo". Product
    // photos never record sound, so the microphone permission is blocked.
    ['expo-image-picker', {
      cameraPermission: 'Allow $(PRODUCT_NAME) to use the camera to take product photos.',
      photosPermission: 'Allow $(PRODUCT_NAME) to open your photos so you can choose a product photo.',
      microphonePermission: false
    }],
    // Barcode scanning at the counter and in the catalogue (the same camera permission; no sound).
    ['expo-camera', {
      cameraPermission: 'Allow $(PRODUCT_NAME) to use the camera to scan barcodes and take product photos.',
      microphonePermission: false,
      recordAudioAndroid: false,
      barcodeScannerEnabled: true
    }],
    // Taking a photo or scanning is optional, so devices without a camera can still install the app.
    './plugins/optional-camera',
    // The app name in every language, so Google Play's machine translations of the old name aren't used.
    './plugins/app-name-every-language',
    // Push notifications: jobs assigned, payments, plan ending, services due, TiruFix announcements.
    './plugins/google-services',
    ['expo-notifications', { icon: './assets/android-icon-foreground.png', color: '#197c70', defaultChannel: 'default' }],
    // Release builds: R8 removes unused code and resources, so the app is smaller and faster.
    // The keep rules cover code that native libraries reach only through JNI or reflection.
    ['expo-build-properties', {
      android: {
        enableMinifyInReleaseBuilds: true,
        enableShrinkResourcesInReleaseBuilds: true,
        extraProguardRules: [
          '-keep class com.margelo.nitro.** { *; }',
          '-dontwarn com.margelo.nitro.**',
          '-if class androidx.credentials.CredentialManager',
          '-keep class androidx.credentials.playservices.** { *; }'
        ].join('\n')
      }
    }],
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 160, resizeMode: 'contain', backgroundColor: '#f5f7f4' }]
  ],
  experiments: { typedRoutes: true }
};

export default config;
