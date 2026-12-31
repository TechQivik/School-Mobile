// Play Store build helper (runs in GitHub Actions, workflow "Build for Play Store").
// 1. Sets versionCode / versionName so every upload is newer than the last one.
// 2. Adds release signing that reads the upload key from environment variables
//    (they come from GitHub secrets - the key itself is never stored in the code).
// Safe to run many times.
const fs = require('fs');
const path = require('path');

const gradle = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
if (!fs.existsSync(gradle)) { console.error('android/app/build.gradle not found - run "npx cap add android" first'); process.exit(1); }

const versionCode = parseInt(process.env.VERSION_CODE || '', 10);
const versionName = (process.env.VERSION_NAME || '').trim();
if (!versionCode || versionCode < 1) { console.error('VERSION_CODE is missing'); process.exit(1); }
if (!versionName) { console.error('VERSION_NAME is missing'); process.exit(1); }

let g = fs.readFileSync(gradle, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
g = g.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

if (!g.includes('signingConfigs {')) {
  const signing = `
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_FILE") ?: "upload-key.jks")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD") ?: System.getenv("ANDROID_KEYSTORE_PASSWORD")
        }
    }
`;
  g = g.replace(/(\n\s*buildTypes\s*\{)/, `${signing}$1`);
}
// use the release signing for the release build type
g = g.replace(/(buildTypes\s*\{\s*release\s*\{)(?![\s\S]{0,200}signingConfig signingConfigs\.release)/, `$1\n            signingConfig signingConfigs.release`);

// Code shrinking is off: the tested APK builds never used it, and it can break plugins (location, notifications).
g = g.replace(/minifyEnabled\s+true/g, 'minifyEnabled false');
fs.writeFileSync(gradle, g);
console.log(`Play Store build: versionCode ${versionCode}, versionName ${versionName}, release signing added.`);
