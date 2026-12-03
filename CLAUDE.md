# Bat Yam Religious Council app (המועצה הדתית בת ים)

Official app of the Bat Yam Religious Council (mdby.org.il), built with the council's approval. Hebrew-first, RTL.
Residents read everything without signing in; only council-approved editors change data; announcements and
eruv status are admin-only. The user communicates in Hebrew — answer in Hebrew.

## Layout
- `app/` — Vite + vanilla JS + Capacitor 7 (Android `app/android`, iOS `app/ios`). App id `il.org.mdby.batyam`.
  - `src/main.js` router (hash routes: home, minyanim, shuls, mikvaot, lessons, kosher, zmanim, eruv, gemachs,
    services, institutions, holidays, near, search, news, more), prefs, boot.
  - `src/views.js` all screens · `src/editor.js` editor forms, approvals, admin · `src/store.js` Firestore + bundled
    fallback · `src/ui.js` helpers (h(), icons, Waze/Maps/tel links, distance, sheet) · `src/zmanim.js` Or HaChaim
    table + prayer time math · `src/i18n.js` he/ru/fr/en UI strings · `src/push.js` push (gated by `PUSH_READY`).
  - `src/firebase-config.js` — Firebase project `mdbybatyamapp` (public web config) + `PUSH_READY = false`.
  - `public/data/*.json` bundled starting data (also the offline fallback before the admin imports to Firestore).
- `firebase/` — `firestore.rules` (published by the user), `functions/index.js` (push on new announcement; needs Blaze plan), `firebase.json`.
- `scripts/` + `data-src/` — data pipeline: `scrape_mdby.cjs` (Playwright, tables from mdby.org.il) →
  `mdby_to_app.py` (merge with Kipa minyan times `data-src/kipa_synagogues.json`) → `geocode.py` (Nominatim, cached
  in `data-src/geocache.json`) → copy `data-src/app/*.json` to `app/public/data/`. `parse_zmanim.py` builds
  `zmanim.json` from calendar.2net.co.il yearly pages (covers 2026-09-12 → 2027-10-01; refresh before Rosh Hashana 5788).
- `.github/workflows/` — `ios.yml` (macOS build; signs + TestFlight when Apple secrets exist), `pages.yml` (web app to GitHub Pages).
- `install/` — built `mdby-batyam-android.apk` + `mdby-batyam-googleplay.aab` (v2.1, versionCode 3), old promo video (v1 branding).
- `design/mockup.jpg` — approved design. `README.md` — full Hebrew guide (Firebase, push, stores, yearly updates).

## Build
```
cd app && npm ci && npm run build            # web → app/dist
npx cap sync android && cd android && ./gradlew assembleRelease bundleRelease   # needs ANDROID_HOME / local.properties
```
Release signing reads `signing/keystore.properties` (repo root, git-ignored, NOT in GitHub). Bump `versionCode`/`versionName`
in `app/android/app/build.gradle` and the "גרסה" line in `src/main.js` for every store release.
Large files can't go to the user through chat downloads; upload ≤3 MB files to their Google Drive, or push to GitHub.

## Status (Dec 2026) / open items
- Firestore connected and rules published; starting data NOT yet imported (admin does it from the app after
  creating the `admins/{uid}` doc). Push off until `google-services.json` / `GoogleService-Info.plist` arrive.
- iPhone: no Apple Developer account yet; web version via GitHub Pages pending the user enabling Pages (Settings → Pages → GitHub Actions).
- Google Play: guidance given (organization account recommended); store listing assets not yet made.
- Reading the council website's own Firebase directly was blocked — needs official access from the site maintainer.
- Price quote doc (60,000 ₪ + VAT, changes at 250 ₪/h) lives in claude.ai Docs.
- Network hosts this project needs: mdby.org.il, calendar.2net.co.il, kipa.co.il, nominatim.openstreetmap.org,
  firestore/identitytoolkit/securetoken.googleapis.com, dl.google.com (Android SDK).
