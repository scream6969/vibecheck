# Changelog

All notable vibes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Nothing yet. The vibes are stable.

## [1.0.0] - 2026-12-30

### Added

- `vibecheck [path]` — scans a project and prints a colorized vibe report.
- Five scored categories: Documentation, Tests, Restraint, Structure, and Commit Karma.
- `--json` for machine-readable reports (pipe it into `jq`, a dashboard, or your feelings).
- `--fail-under <n>` for using vibes as a CI gate. Yes, really.
- `--no-git` to skip history analysis, and `--color` / `--no-color` for terminal control.
- Git analysis straight from `.git/logs/HEAD` — no `git` binary required.
- Detectors for cope markers, debug residue, TODO debt, cursed filenames, giant files, and dependency bloat.
- Vibe DNA tags, deterministic verdicts, and a "Smoking Guns" section for receipts.
- 63 tests on `node:test`, zero runtime dependencies.
