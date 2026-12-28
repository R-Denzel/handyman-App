# HandyMan on iOS and Android

The phone apps are built with [Capacitor](https://capacitorjs.com). They package the
same Next.js client as the website, exported as static files, inside a native iOS and
Android shell. The apps talk to the same Express API as the website, so the backend
must be hosted somewhere reachable over **https** before a phone can use the app.

```
client/
  capacitor.config.ts     app id, name, splash/status bar settings
  android/                Android Studio project (commit it)
  ios/                    Xcode project, Swift Package Manager (commit it)
  assets/                 source images for the app icon and splash screen
  scripts/build-mobile.mjs  static export for the apps -> client/out
```

## What you need

| | Android | iOS |
|---|---|---|
| Computer | Windows, Mac or Linux | **Mac only** (Xcode) |
| Tools | Node 24+, [Android Studio](https://developer.android.com/studio) (includes JDK and SDK) | Node 24+, a current Xcode |
| To publish | Google Play Console account (one-off US$25) | Apple Developer Program (US$99/year) |

No Mac? iOS builds can be done on a cloud Mac service (for example Codemagic, Ionic
Appflow or GitHub Actions macOS runners). The Android app can be built on Windows.

## Build and run

From `client/`:

```bash
npm install

# 1. Point the app at the hosted backend (no trailing /api needed) and sync it in.
#    Windows PowerShell:  $env:NEXT_PUBLIC_API_URL="https://api.example.com"; npm run cap:sync
NEXT_PUBLIC_API_URL=https://api.example.com npm run cap:sync

# 2. Open the native project, then press Run in Android Studio / Xcode.
npx cap open android
npx cap open ios        # Mac only
```

Optional variables at build time, same as the website:

- `NEXT_PUBLIC_SOCKET_URL`: a Socket.IO server for instant updates. Without it the app
  polls the API every 5 seconds (as on Vercel).
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: restrict the key to the app's bundle id / package name.

Re-run `npm run cap:sync` after every change to the client code.

### Testing against a server on your own computer

The Android emulator reaches your computer at `http://10.0.2.2:5000`; a real phone
needs your computer's LAN address. Phones block plain `http` by default, so for quick
local testing either use an https tunnel (for example `ngrok http 5000`) or test in the
browser instead.

## Backend settings for the apps

- The server always accepts requests from the apps' origins (`capacitor://localhost`
  on iOS, `https://localhost` on Android). `CORS_ORIGIN` can now hold several
  comma-separated web origins.
- Vercel hosting works: the app uses polling there, as the website does.

## Google sign-in on Android

The app opens Android's own account picker (`@capawesome/capacitor-google-sign-in`), because
Google blocks its web button inside apps. It reads the web client ID from the server, so
nothing has to be set at build time. Google also checks that the app was signed with a key it
knows, so create one **Android** client per signing key in Google Cloud (project "HandyMan App",
Google Auth Platform > Clients > Create client > Android):

- Package name: `com.handymanofficial.app`
- SHA-1 fingerprint, from whichever key signed that build:
  - **Run from Android Studio** (debug key):
    `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`
    (Windows PowerShell: `"$env:USERPROFILE\.android\debug.keystore"` as the path)
  - **Installed from Google Play:** the **app signing key** shown in Play Console under app
    signing. It is not the upload key.
  - **Release APK installed by hand:** the upload key.

These client IDs are not entered anywhere else. If the button says sign-in did not work on this
phone, a missing or wrong fingerprint is the most likely cause.

**iPhone:** the button is hidden and the plugin is left out (`ios.includePlugins` in
`capacitor.config.ts`), because Apple asks apps that offer Google sign-in to offer an
equivalent privacy-focused option such as Sign in with Apple. When adding any other plugin for iOS, add it to that list.

## Icons and splash screen

Generated from `client/assets/` (made from the existing logo in `client/public/`):

- `icon-only.png` (1024×1024), `icon-foreground.png` + `icon-background.png` (Android adaptive icon)
- `splash.png`, `splash-dark.png` (2732×2732)

To change them, replace those files and run `npm run mobile:assets` (downloads `@capacitor/assets` on first use), then commit the
updated `android/` and `ios/` folders. The current icon was upscaled from a 512 px
logo; a 1024 px original would look sharper on the App Store.

## Job page URLs

Static export cannot serve `/customer/job/<id>` for ids it does not know at build time,
so job pages now use `/customer/job?id=<id>` and `/handyman/job?id=<id>` on the web too.

## Before publishing: still to decide or supply

1. **Bundle id / package name: decided, `com.handymanofficial.app`.** It is set in
   `client/capacitor.config.ts`, `android/app/build.gradle` (`applicationId`,
   `namespace`, plus the `MainActivity.java` package) and the Xcode project
   (`PRODUCT_BUNDLE_IDENTIFIER`). It cannot change after the first store upload. If a
   store says it is taken, change it in all of those places before uploading.
2. **Hosted https backend URL** for `NEXT_PUBLIC_API_URL`.
3. **Apple Developer Program** membership (for TestFlight / App Store) and a Mac or cloud Mac.
   Set the signing team in Xcode under Signing & Capabilities.
4. **Google Play Console** account and an upload keystore (Android Studio:
   Build > Generate Signed App Bundle). Keep the keystore and passwords safe and out of git.
5. **Final 1024 px icon** (optional, see above).
6. **Store listing:** privacy policy URL (required, the app uses location and microphone),
   screenshots, description, support email.
7. **Maps key** (optional) restricted to the app ids.

## Permissions the apps ask for

- Location while the app is open: finding nearby handymen and live tracking that the
  user turns on for a job. No background location.
- No microphone. The "Describe by voice" button only shows in browsers that support
  speech recognition; the apps' web views don't, so it is hidden there. People can
  still use their keyboard's voice typing.

Wording is in `ios/App/App/Info.plist`; Android permissions are in
`android/app/src/main/AndroidManifest.xml`.

## Releasing the Android app on Google Play

### 1. Build the release bundle (on the Windows PC)

From `client/`, in PowerShell:

```
$env:NEXT_PUBLIC_API_URL="https://handyman-app-phi-six.vercel.app"
npm run cap:sync
```

Before each new upload, raise `versionCode` (1, 2, 3...) and `versionName` in
`android/app/build.gradle`. Google Play refuses a bundle whose `versionCode` it has seen.

Then in Android Studio (project `client/android`): **Build > Generate Signed App Bundle
or APK > Android App Bundle**.

- First time: **Create new...** key store. Save it **outside** the project folder, for
  example `C:\Users\Pc\Documents\handyman-keys\upload-key.jks`. Pick a strong password,
  alias `upload`, validity 25+ years.
- This is your **upload key**. Back up the `.jks` file and both passwords somewhere safe
  (a password manager plus a USB stick). Never put them in git, chat or email. If it is
  lost, Google can reset it, but that takes days.
- Choose the **release** build variant. The bundle lands in
  `client/android/app/release/app-release.aab`.

### 2. Upload it

In [Play Console](https://play.google.com/console): **Create app** (name HandyMan,
app, free). Then **Test and release > Testing > Internal testing > Create new release**,
keep **Play App Signing** on (Google holds the final signing key), and upload the `.aab`.

### 3. Google sign-in on the Play version

Play re-signs the app with Google's key, which has a different SHA-1 from the debug key.
Copy the **App signing key certificate SHA-1** from **Test and release > App integrity >
App signing** and add it as another Android OAuth client (package
`com.handymanofficial.app`) in Google Cloud. Without it, Google sign-in fails in the Play
version while still working in debug builds.

### 4. Getting to production

A personal developer account made after 13 Nov 2023 must run a **closed test with at
least 12 testers opted in for 14 days in a row** before it can apply for production.
Fill in the store listing, Data safety, content rating, target audience and app access
forms (answers in the "HandyMan store submission answers" doc) while the test runs.
