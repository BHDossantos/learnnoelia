# Store release: listing text + screenshots

Everything the App Store and Google Play listings need, kept in the repo so it can
be pushed with one command per store instead of typed into two consoles.

```
store/
  fastlane/metadata/ios/        fastlane deliver layout (name, subtitle, promo text,
                                description, keywords, URLs, category, copyright,
                                review notes — no demo credentials in git)
  fastlane/metadata/android/    fastlane supply layout (title, short + full description,
                                default changelog)
  screenshots/capture.mjs       Playwright script: opens https://learnnoelia.com with the
                                app's "LearnNoeliaApp" user-agent token, signed out
  check_metadata.py             character limits + banned-buzzword check
  check_screenshots.py          pixel-size check
```

## Screenshots (no secrets)

`.github/workflows/store-screenshots.yml` runs on pull requests that touch `store/**`
and on demand. It captures 6 signed-out screens per size and uploads them as the
`store-screenshots` artifact:

| Folder | Pixels | Store slot |
|---|---|---|
| `ios-6.9/` | 1320 x 2868 | iPhone 6.9" |
| `ios-6.5/` | 1284 x 2778 | iPhone 6.5" |
| `ipad-13/` | 2064 x 2752 | iPad 13" (the Capacitor iOS template builds for iPhone and iPad) |
| `play-phone/` | 1080 x 1920 | Play phone |
| `play-feature-graphic.png` | 1024 x 500 | Play feature graphic |

On demand: `gh workflow run store-screenshots.yml`

## Push to the stores (one command each)

These reuse the secrets `mobile-release.yml` already uses; nothing new to add.

| Store | Secrets that must exist (Settings > Secrets and variables > Actions) | Command |
|---|---|---|
| App Store Connect | `APPSTORE_API_KEY_ID`, `APPSTORE_API_ISSUER_ID`, `APPSTORE_API_PRIVATE_KEY` (App Manager role or higher) | `gh workflow run store-metadata.yml -f platform=ios` |
| Google Play | `PLAY_SERVICE_ACCOUNT_JSON` (service account with permission to edit the store listing) | `gh workflow run store-metadata.yml -f platform=android` |

Add `-f screenshots=false` to push text only.

What the push does **not** do, on purpose:
- It never uploads a build and never submits for review. Builds go through
  `mobile-release.yml`; submitting stays a person's click in each console.
- It does not fill App Privacy, Data safety, age rating / content rating, pricing,
  or the demo account's sign-in details. Those are entered by hand in the consoles
  (answers are prepared in the store kit outside this repo).

Before the first iOS push, the app record for `com.learnnoelia.app` must exist in
App Store Connect with an editable version (one is created when the first build is
uploaded to TestFlight). Before the first Play push, the app must exist in Play
Console (it does, from the October internal-track upload) and the service account
needs listing permissions.

Not yet run: neither push command has been executed. The deliver/supply flags were
written from fastlane's documented options and need one supervised first run.
