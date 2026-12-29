# Tizen VoT for Android TV

Unofficial personal builds of [TizenTube Cobalt 2.0.3](https://github.com/reisxd/TizenTubeCobalt/releases/tag/v2.0.3) with the player from this branch. This is a repack of the upstream binaries, not a Chromium source build. Upstream code and third-party notices remain subject to the original licenses.

Download the artifact from the latest successful [Android run](https://github.com/Sergeydigl3/TizenTube/actions?query=branch%3Aandroid-ci). Unzip it and install the ARM64 APK on 64-bit Android TV or the ARM APK on 32-bit Android TV. Requires Android 7.0 or later. Look for **Tizen VoT**. The app ID is `io.gh.sergeydigl3.ttv.android`, so the official app can stay installed.

Enable **TizenTube Settings → Video Player Settings → Patch Video Player UI → Show Voice-over Translation (VoT) Button**. See [VoT privacy and usage](../docs/VoT.md). The new app uses its own profile.

## Build and update

Push to `android-ci` to build both APKs. Use an empty commit to trigger another build. This branch is separate from the upstream PR. The workflow builds the player, commits v.js if changed, checks the exact file served by jsDelivr, verifies both upstream APK hashes and replaces the two equal-length player URLs, package ID and app label. The script URL uses the first 11 characters of the Git revision. Install a new APK to pick up a newer player.

Run `git pull --ff-only` before editing the branch after a build. To bring in changes from the fork, merge its main branch into android-ci, then push. The workflow does not modify main or create a release. Artifacts expire after 30 days.

The signing job requires repository secrets VOT_ANDROID_KEYSTORE (base64 PKCS12 with alias vot) and VOT_ANDROID_PASSWORD. Keep the signing key private and backed up. Only builds signed by the same key can update this installation.
