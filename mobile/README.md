# Set Become Get app (Android and iPhone)

A Capacitor shell around https://www.setbget.in, so a website release updates the app too.
App ID: `in.setbget.app`.

- After changing `capacitor.config.json` or `www/`: `npm install` then `npx cap sync`
- iPhone: open `ios/App/App.xcodeproj` in Xcode and run
- Android: GitHub → Actions → "Android app" builds a test APK (download it from the run)
- Icons and splash screens: `swift make-icons.swift`

Google sign-in opens the phone's browser (Google blocks it inside app windows) and returns to the
app through `setbget://signin` with a one-time code. See `backend/src/services/appSignin.service.js`.
The app has no website footer; social links and information pages are on the Services tab.
