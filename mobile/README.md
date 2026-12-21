# Set Become Get app (Android and iPhone)

A Capacitor app for https://www.setbget.in. On Android the screens are inside the app, so it opens at once
and works offline; a website release still updates them (see "Screens inside the app").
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

## Screens inside the app (Android)
The app build carries the built site (`mobile/scripts/bundle-site.js` copies `frontend/public` into `www/site/`,
which is not in git; the Android workflow builds the site first). `SiteFiles.java` answers every
`https://www.setbget.in` request from those files, with the site's headers (the tools pages' Content-Security-Policy
too). Every tool engine is included (background remover and text reader too: about 70 MB in all), so every tool
works offline. Only the data server (api.setbget.in) and the reachability probe use the network.

The list of files is `app-manifest.json`, written by `frontend/build.js`: each file with its SHA-256, the pages that
show `/index.html` (the rewrites in `frontend/vercel.json`) and the headers. After each start the app reads the live
list, downloads only the files that differ from its own copy, checks each against its SHA-256, and uses them from
the next start. On a weak network it tries again a few times and keeps the files that arrived, so an update is finished
in steps; an app left open looks again once an hour. So an app release is needed only for changes to the Android code itself. iPhone still loads the site.
