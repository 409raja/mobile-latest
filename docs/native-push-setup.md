# Native Android push setup

Status: integration implemented; external Firebase/Expo projects and device delivery testing are still required. Do not describe push as live until the physical-device tests below pass. No new APK was built for this integration.

## 1. Firebase

Create a Firebase project for TrackLead CRM. Register an Android app with the EXISTING package name com.magicghar.crm (do not rename the package). Download google-services.json and put it at CRMBackend/mobileNew/google-services.json. The dynamic app config will pick it up. GOOGLE_SERVICES_JSON can point to another local location.

Create/configure Firebase Cloud Messaging HTTP v1 service account credentials and upload them to the Expo/EAS project's Android push credentials. This private JSON belongs in secure credential storage, never in frontend source, APK, or Git. Follow https://docs.expo.dev/push-notifications/fcm-credentials/ for the current console steps.

## 2. Expo project

Sign in to your own Expo account with EAS CLI, create/link the TrackLead project using eas init from CRMBackend/mobileNew. Use the real EAS project UUID; do not invent a project ID. Set extra.eas.projectId in app.json (eas init normally sets this), or EXPO_PROJECT_ID in the build environment. app.config.js preserves the existing config and adds the notifications plugin. Registration stays inactive when no project ID is configured.

If Expo enhanced push security is enabled, set EXPO_ACCESS_TOKEN on the BACKEND server to an authorized Expo access token. Restart the backend with its updated environment. Existing browser VAPID credentials remain unchanged.

No CRM database migration to Firebase is involved. Native Expo token registrations reuse push_subscriptions with an expo: endpoint prefix; no new database column is required.

## 3. Deploy and build

Deploy backend changes and run npm run build, then restart crm-backend. Install frontend dependencies using npm ci. Build a NEW APK only after both external configurations above are ready; the already-created v1.0.9 APK does not contain this native push integration. Preserve the existing signing key and Android package name for updates.

Local Android APK builds remain supported; using Expo Push does not require moving backend hosting or the CRM database.

## 4. Device acceptance checks

Use a physical Android device, allow notification permission, and confirm POST /push-notifications/native-subscribe succeeds after login. The server associates tokens with the authenticated user/company. A token may follow the current signed-in account; logout attempts to remove its previous subscription. Registration retries on app activation and native token updates.

1. Call authenticated POST /push-notifications/test and verify real device delivery (HTTP success alone does NOT prove delivery).
2. Send a CRM chat message and an inbound WhatsApp message to an assigned lead. Check foreground, background, and a normally closed app; Android force-stop and battery restrictions may prevent delivery until reopened.
3. Tap a notification; confirm the correct authorized conversation opens. WhatsApp targets are resolved against the authenticated inbox, never automatically accepted. Unknown/unassigned WhatsApp contacts are not broadcast to unrelated employees.
4. Confirm app-icon dot/badge on a supported launcher. Background pushes use badge 1 as an unread indicator, not an asserted exact unread total. Opening the app updates the badge from the bell's actual unread totals. Launcher settings determine dot/count availability.
5. Open/read a conversation, refresh bell, and confirm its notification/badge clears. Test Mark All Read, denied permission, token expiry, uninstall, logout and a different account sign-in.
6. Check Expo ticket/receipt logs. DeviceNotRegistered tickets/receipts remove stale registrations. Receipt tracking is in memory; restart discards pending receipts and does not retry already accepted messages. Provider outages are logged without failing CRM writes. This is best-effort delivery, not a durable notification outbox.

No live push sends or Firebase/Expo project creation have been performed by the code implementation itself.
