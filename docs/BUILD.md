# Building the Android APK

Everything runs in the lab box `amir-kabir`, never on claude-dev.

## Build
    tools/box.sh run 'bash tools/apk/build-apk.sh'     # syncs the project, builds
    tools/box.sh pull out/amir-kabir.apk ./apk-out      # copy the APK back (to a local folder)

Output in the box: `/srv/game/out/amir-kabir.apk`. First run ~3 min (downloads ~215 MB),
later runs ~15 s. Toolchain lives in `/srv/android` (survives syncs). If `www/index.html` is
missing a placeholder page is used (inside the box only).

## How it works
No Gradle, no Android SDK installer: Google hosts (dl.google.com, maven.google.com) are
unreachable from the box. The script uses: aapt2 (compile/link) -> javac -> d8 -> zip dex in
-> zipalign -> apksigner. A ~150-line `MainActivity.java` (no AndroidX) shows a WebView.
`www/` is packed into `assets/www` and served from `https://appassets.androidplatform.net/`
(a virtual secure origin), so ES modules, fetch(), WebGL2 and localStorage work. file:// would not.
Files: `tools/apk/{build-apk.sh,AndroidManifest.xml,res/,java/}`; optional `tools/apk/icon.png`
(1024x1024, resized with ImageMagick); otherwise a plain blue/gold placeholder icon.

## Install on a phone
- adb: enable Developer options + USB debugging, then `adb install -r amir-kabir.apk`.
- By file: copy the APK to the phone (USB, Telegram, cloud), open it, allow "install unknown apps"
  for that file manager, install. Play Protect may warn: debug-signed, not from the store.
- Debug the page: `chrome://inspect` on a PC with the phone attached (WebView debugging is on).
- Updates install over older builds (same key kept in `/srv/android/debug.keystore`; versionCode
  = minutes since 1970). Lose the keystore and the phone needs an uninstall first.

## App settings
Name امیرکبیر, id `game.amirkabir.khorasan`, minSdk 24, targetSdk 36 (Android 16), landscape
only (sensorLandscape), immersive full-screen (sticky), hardware accelerated, DOM storage on,
no permissions at all (no INTERNET), links to other hosts blocked.
Back button: the page gets a cancelable `backbutton` event on `document`; call
`e.preventDefault()` to say "handled". If unhandled: first press does nothing, a second press
within 2 s exits. Page requirements: viewport meta with `viewport-fit=cover` (present now);
use `env(safe-area-inset-*)` for notches; audio autoplay is allowed in the app, but still call
`audioContext.resume()` on the first touch to be safe.

## Toolchain and licences
| Part | Version | Source | Licence |
|---|---|---|---|
| OpenJDK (javac, keytool) | 21.0.13 | Debian apt | GPLv2 + Classpath Exception |
| apksigner | 35.0.2 | Debian apt | Apache-2.0 |
| zipalign | 36.0.0 (Debian 10.0.0+r36) | Debian apt | Apache-2.0 |
| aapt2 | 8.13.2-14304508 | Google Maven via maven.aliyun.com mirror | Apache-2.0 |
| R8/D8 | 8.13.25 | same mirror | BSD-3-Clause |
| android.jar API 36 (Robolectric `android-all` 16-robolectric-13921718-2) | | Maven Central | Apache-2.0 |
| ImageMagick (only with icon.png) | Debian | apt | ImageMagick (Apache-like) |
Downloads are checked against the repository's `.sha1` (this proves transfer integrity, not
origin: the Google artifacts come from a third-party mirror). The APK contains our code and
`www/` only; no third-party libraries. Fonts in `www/` carry their own licence (OFL for Vazirmatn).

## Verified / not verified
Verified (in box): build succeeds twice (second run 15 s); `apksigner verify` OK (v2+v3 schemes;
no v1, fine for minSdk 24); manifest via `aapt2 dump`: id, name, minSdk 24, targetSdk 36,
sensorLandscape, hardwareAccelerated, zero permissions; every `www` file is inside the APK;
classes.dex and icons present.
NOT verified: **not run on a device or emulator** (no KVM in the box, no Google system images
reachable). So untested at runtime: WebView loading, immersive mode, back handling, WebGL2 on
real GPUs, audio. Please test on a real phone before relying on it.
Not done by design: release signing, Play Store bundle (.aab), shrinking/obfuscation.
