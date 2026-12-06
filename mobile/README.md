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

## Links open in the app
A www.setbget.in link (a typing room shared on WhatsApp, a job) opens in the app when it is installed.
- Android (App Links): the `autoVerify` intent filter in `AndroidManifest.xml` plus
  `frontend/.well-known/assetlinks.json`, which names the release signing key's SHA-256 fingerprint.
  A new signing key means a new fingerprint there. `setbget.in` only redirects to www, so it is not claimed.
- iPhone (Universal Links): needs a paid Apple Developer team. Then add the Associated Domains
  capability (`applinks:www.setbget.in`) in Xcode and serve `/.well-known/apple-app-site-association`
  with `TEAMID.in.setbget.app`. `SceneDelegate.openSiteLink` already opens the page.

## Offline
The website's service worker keeps Number Rush and every file tool you have opened. Android's web view
runs it as is. On iPhone a web view runs service workers only for "app-bound domains": `WKAppBoundDomains`
in `Info.plist` with `ios.limitsNavigationsToAppBoundDomains`. That list also limits which sites the
web view may load at all, so every server the site talks to is on it (API, race server, fonts, YouTube);
a new outside server must be added there too (at most 10).
