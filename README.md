# Real Estate CRM Native

React Native application for the CRM mobile experience, built with Expo and
strict TypeScript for Android and iOS.

## Commands

```bash
npm start
npm run android
npm run ios
npm run web
```

The iOS native build requires macOS/Xcode or an Expo cloud build.

## Android APK (Windows)

Install Node.js 22.13 or newer, JDK 17, and the Android SDK, then run:

```powershell
npm ci
npm run build:android
```

The installable APK is written to `dist/android/real-estate-crm.apk`. It bundles
the app and does not need a running Metro server. Native requests default to
`https://api.magicghar.com`. To build for another backend:

```powershell
npm run build:android -- -ApiBaseUrl https://staging-api.magicghar.com
```

Set `ANDROID_HOME` if your SDK is outside `%LOCALAPPDATA%/Android/Sdk`.
The generated Android project is ignored by Git and recreated using Expo
prebuild. This APK uses the generated debug signing key for internal testing;
configure a production signing key before distributing through Google Play.
Install on a connected phone with `adb install -r dist/android/real-estate-crm.apk`,
or transfer the APK to the phone and open it to install.

The authorization update uses app version `1.0.3` (Android version code `4`).
It includes workflow permission controls, team-labelled transfer agents and
audited follow-up deletion. Deploy the matching backend before testing these
features against the live API; installing the APK does not deploy backend code.

Version `1.0.4` (Android version code `5`) fixes WhatsApp conversation opening at
the oldest message. Initial scrolling follows modal/content layout readiness,
while polling preserves position when reading older messages. Verify this with
`CRM_VERIFY_WHATSAPP_SCROLL=1 node scripts/verify-native-pages.cjs` after web export.

Version `1.0.5` (Android version code `6`) aligns employee dashboard cards with
the desktop employee bucket, including Booking on the Success card. Activity
lists request own scope and use the matching completed-history predicates. The
matching backend must be deployed for assigned-lead project access and imported
visit/meeting history corrections. `node scripts/verify-employee-dashboard-counts.cjs`
checks employee-bucket mapping without connecting to the live CRM.

## Native CRM menu

All 33 existing mobile menu destinations open app screens. The 26 CRM submenu
routes are registered in `src/types/navigation.ts`; they use React Native
components, the existing authenticated APIs, and mobile cards/forms instead of
desktop tables. Attendance reports support month/year and employee filters,
CSV sharing, calendar/graph views, live refresh, and leave workflows. Employee,
Setup, Admin, Enquiry, Automation and Account sections have native screens.

Web previews accept direct CRM paths such as
`http://localhost:8081/dashboard-cms/attendance/report`. Hosted paths under
`/mobile-new` keep that prefix. Refresh and login preserve the destination;
Back returns to the previous app screen. Native links use
`leadflow:///dashboard-cms/attendance/report` after rebuilding the app with
the configured scheme. Direct CRM routes check the same role permissions as
the menu; API authorization remains enforced by the backend.

Account records support native file selection/upload, document sharing, booking
application fields and cost calculation, and payment ledger export. Payments
and bookings reuse a request key on retries to avoid duplicate writes.

After changing the desktop permission tree or account field definitions, sync
their native data with:

```bash
node scripts/sync-permission-menu.cjs
node scripts/sync-account-fields.cjs
```

## Verification

```bash
node node_modules/typescript/bin/tsc --noEmit
node scripts/verify-native-navigation.cjs
node node_modules/expo/bin/cli export --platform web --output-dir .expo/native-menu-check
node scripts/verify-native-pages.cjs
```

The browser check uses an isolated Chrome profile and API fixtures, including
write payload checks. It never writes to the live CRM. Screenshots are saved
under `.expo/native-menu-screenshots`. Native file pickers/sharing still need
verification on a physical Android/iOS device.

APK 1.0.6 (Android versionCode 7): lead workflow fields scroll above the keyboard when focused. Measured overlap avoids duplicate keyboard padding when Android already resizes the viewport. Applies to lead lists, visit/meeting follow-up and WhatsApp lead follow-up. Keyboard regression: node scripts/verify-workflow-keyboard.cjs. Device keyboard verification remains required.


APK 1.0.7 (Android versionCode 8): company email modal uses modal-local safe-area insets and keyboard-aware scrolling for To, CC, Subject and Message. Includes 1.0.6 Remarks fix. Email send payload and backend remain unchanged. Actual Android device verification pending.


APK 1.0.8 (Android versionCode 9): Email actions on New/New Pending/Pending/Today/Future cards open the same company email template composer as Lead Details. Honors email permission and missing recipient. Includes previous safe-area and keyboard fixes.

