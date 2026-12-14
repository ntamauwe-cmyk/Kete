# Kete phone app (Android and iPhone)

A native app built with Expo (React Native). One codebase makes both the Android and the iPhone app.
It uses the same Kete accounts and data as www.ketecapital.com.

## Screens
Home, Invest, My Kete, Markets, Learn (bottom tabs), plus Sign in, Stock page (logo, price, graph,
open/high/low/close, risk level, About and Order book), Lessons, Goal plan and Practice.

Market prices show only where Kete's API allows them (now: admin on the Preview, until MyStocks approves
public display). Everywhere else the app says "Live prices are coming soon". Nothing is made up.

## Run on a computer
    npm install
    npx expo start            # scan the QR code with Expo Go, or press a for an Android emulator

## Android build (this computer)
    npx expo prebuild --platform android
    cd android && ./gradlew assembleRelease      # APK for testing
    cd android && ./gradlew bundleRelease        # AAB for Google Play
For Google Play the app must be signed with the owner's own upload key (never stored in this repo).
Easiest is EAS: `npx eas-cli@latest build -p android --profile production` and let EAS manage the key,
or set up the owner's keystore in android/app/build.gradle after prebuild.

## iPhone build
Needs an Apple Developer account (owner's, US$99 a year). No Mac is needed when using EAS:
    npx eas-cli@latest login                  # the owner's Expo account
    npx eas-cli@latest build -p ios --profile production
    npx eas-cli@latest submit -p ios          # sends it to App Store Connect / TestFlight
Bundle ID: com.ketecapital.app

## Test builds against the Preview
Set EXPO_PUBLIC_KETE_API to the Preview address (the "preview" profile in eas.json does this).
