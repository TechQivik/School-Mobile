// Runs after "npx cap sync" (package.json hook "capacitor:sync:after"), so the APK built by GitHub Actions gets:
//   - a white school-cap notification icon (instead of a grey square),
//   - the school-blue accent colour, and
//   - the "School notices" channel as the default (pop-up + sound).
// Sheet 24 Dec (mobile #12). Safe to run many times.
const fs = require('fs');
const path = require('path');
const main = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
if (!fs.existsSync(main) || (process.env.CAPACITOR_PLATFORM_NAME && process.env.CAPACITOR_PLATFORM_NAME !== 'android')) process.exit(0);
const write = (rel, text) => { const f = path.join(main, 'res', rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
write('drawable/ic_stat_school.xml', `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF" android:pathData="M12,3L1,9l11,6 9,-4.91V17h2V9L12,3zM5,13.18v4L12,21l7,-3.82v-4L12,17l-7,-3.82z"/>
</vector>
`);
write('values/tq_notify.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="tq_notification_accent">#1447E6</color>
</resources>
`);
const manifest = path.join(main, 'AndroidManifest.xml');
let xml = fs.readFileSync(manifest, 'utf8');
const metas = [
  ['com.google.firebase.messaging.default_notification_icon', 'android:resource="@drawable/ic_stat_school"'],
  ['com.google.firebase.messaging.default_notification_color', 'android:resource="@color/tq_notification_accent"'],
  ['com.google.firebase.messaging.default_notification_channel_id', 'android:value="school"'],
];
for (const [name, attr] of metas) {
  if (xml.includes(name)) continue;
  xml = xml.replace(/<application([^>]*)>/, (m) => `${m}\n        <meta-data android:name="${name}" ${attr} />`);
}
// v39: camera for QR card scanning and face attendance (the in-app camera asks the user first).
for (const perm of ['android.permission.CAMERA']) {
  if (!xml.includes(`"${perm}"`)) xml = xml.replace(/<application/, `<uses-permission android:name="${perm}" />\n    <application`);
}
if (!xml.includes('android.hardware.camera')) xml = xml.replace(/<application/, '<uses-feature android:name="android.hardware.camera" android:required="false" />\n    <application');
fs.writeFileSync(manifest, xml);
console.log('Notification icon, colour and channel added to the Android project.');
