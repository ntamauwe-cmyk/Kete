# Kete Android app

The Kete Android app opens the Kete website full screen as a Trusted Web Activity. It has no browser bar and uses Kete's own icon and splash. Inside the app the site switches to its app look: a floating tab bar, product tiles and page transitions.

- Package: `com.ketecapital.app`, version 1.0.0 (versionCode 1)
- Opens: `https://www.ketecapital.com/?source=app#overview`
- Needs Chrome (or another browser that supports Trusted Web Activities) on the phone. Without one, it falls back to a Custom Tab.

## Build

```
./gradlew assembleDebug -PketeHost=kete-git-kete-brand-assets-rae-horison-technologies.vercel.app   # test APK for the Preview
./gradlew bundleRelease                                                                          # Play Store bundle for www.ketecapital.com
```

## Signing for Google Play (owner only)

The signing key is never stored in this project, in chat or in git.

1. Create an upload key once on your own computer. Keep the file and passwords in your password manager:
   `keytool -genkeypair -v -keystore kete-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Before building, set these environment variables in your own terminal:
   `KETE_UPLOAD_KEYSTORE` (the path to the .jks file), `KETE_UPLOAD_STORE_PASSWORD`, `KETE_UPLOAD_KEY_PASSWORD`, and `KETE_UPLOAD_KEY_ALIAS=upload`
3. Run `./gradlew bundleRelease`. The signed bundle is `app/build/outputs/bundle/release/app-release.aab`.
4. In Play Console, turn on Play App Signing and upload the .aab to Internal testing.
5. Copy the **App signing key SHA-256** from Play Console (Setup, then App integrity). Add it to `public/.well-known/assetlinks.json` on the website. Remove the test (debug) fingerprint before the live launch. Without this step the app shows a browser bar.

## Store listing assets

- `store/play-icon-512.png`: the 512×512 icon.
- Still needed: a 1024×500 feature graphic and phone screenshots.
