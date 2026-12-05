# DSH Black

DeepSeek Harness mobile client, built from zero. The APK is produced **only** by GitHub Actions
(see `.github/workflows/apk.yml`); nothing is built or packaged on the local device.

## Layout

| path | role |
|---|---|
| `app/` | Flutter application source (`lib/` is authoritative, platform folders are generated in CI) |
| `.github/workflows/apk.yml` | the only build path: `flutter create` → overwrite `lib/` → `flutter build apk --release` → artifact |
| `scripts/push.mjs` | pushes the working tree through the GitHub Contents API (git push over TLS is unreliable from this host) |

## Status

Phase 1 — APK pipeline. A minimal but real Flutter shell is committed; the job builds it and uploads
`app-release.apk`. Feature work (DSH engine, terminal, game subsystem, root ladder) follows on top of a
green pipeline, so every later change is verified by an actual artifact.

## Honesty rules

* No placeholder, no simulation, no "should work". A claim needs a log line, an artifact or a measured number.
* Local build/packaging is forbidden by the task statement — CI is the only compiler.
