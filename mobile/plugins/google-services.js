// Firebase settings for push notifications (google-services.json from the Firebase console). Without
// the file the app still builds and runs; it just gets no push notifications.
const { existsSync } = require('fs');
const path = require('path');

module.exports = function withGoogleServicesIfPresent(config) {
  if (existsSync(path.join(__dirname, '..', 'google-services.json'))) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  return config;
};
