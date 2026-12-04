# Set Become Get app (Android and iPhone)

A Capacitor shell around https://www.setbget.in, so a website release updates the app too.
App ID: `in.setbget.app`.

- After changing `capacitor.config.json` or `www/`: `npm install` then `npx cap sync`
- iPhone: open `ios/App/App.xcodeproj` in Xcode and run
- Android: GitHub → Actions → "Android app" builds a test APK (download it from the run)
- Icons and splash screens: `swift make-icons.swift`

Google sign-in is hidden inside the app (Google blocks it in embedded browsers).
