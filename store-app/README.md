# Open Envelopes for Android and iPhone

A small Expo app that keeps a list of budgets and shows each household's own
site in a web view. Signing in goes through the phone's browser, because
passkeys don't work in a web view for addresses the app can't know in advance.
How it works: [docs/code/store-app.md](../docs/code/store-app.md).

This folder has its own licence, [MIT](LICENSE). Don't copy code from the rest
of the repository (AGPL-3.0) into it.

```sh
npm ci
npm test                                       # the helpers
npx expo prebuild --platform android --no-install
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The build needs JDK 17 and the Android SDK, and leaves
`android/app/build/outputs/apk/release/app-release.apk`, signed with Android's
debug key: for trying out, not for the stores. The "Store app" workflow makes
the file for Google Play (`scripts/play-build.sh`), signed with a key that is
kept out of the repository. `store/` has the store page's text and pictures.
Both: [docs/ops/google-play.md](../docs/ops/google-play.md).
