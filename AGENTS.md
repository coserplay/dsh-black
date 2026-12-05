# Build discipline

1. The APK comes from GitHub Actions only. Never run `flutter build`/`gradle` locally, never commit an APK.
2. Worktree stays clean: no build output, no downloaded SDKs, no binaries. `.gitignore` is enforced.
3. Every phase ends with evidence: a CI run URL + artifact, or a measured number with the command that produced it.
4. If a step cannot be done, say which capability is missing; never fake success.
