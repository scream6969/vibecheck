<div align="center">

# ✨ vibecheck

**Your codebase has a vibe. This tells you what it is.**

[![zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square)](#)
[![node >= 20](https://img.shields.io/badge/node-%3E%3D20-blueviolet?style=flat-square)](#)
[![tests 63 passing](https://img.shields.io/badge/tests-63%20passing-brightgreen?style=flat-square)](#)
[![license MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![vibe coded](https://img.shields.io/badge/vibe%20coded-yes%20unfortunately-ff69b4?style=flat-square)](#)

</div>

> A zero-dependency CLI that scans any project and delivers a completely unscientific
> vibe score, a breakdown you didn't ask for, and a verdict you probably deserve.

## Wait, what?

Point `vibecheck` at a folder and it looks at the evidence: docs, tests, type-system
cope, leftover `console.log`s, cursed filenames like `final_final_v2.js`, TODO debt,
dependency bloat, and what your git history says about your sleep schedule.

It doesn't call an LLM, upload your code, or phone home. It's a handful of plain
Node.js files reading text from disk. The "AI" is a regular expression with a
superiority complex. It works on any language — JavaScript, Rust, Python, Go, or
that one folder of shell scripts — because mostly it just reads text and judges.

## Quick start

Requires **Node.js 20+**. Nothing else.

```bash
git clone https://github.com/scream6969/vibecheck.git
cd vibecheck
node bin/vibecheck.js .
npm test          # 63 tests, no install step needed
```

Want the `vibecheck` command everywhere? Link it:

```bash
npm link
vibecheck ../some-other-project
```

No install step, no lockfile, no transitive dependency holding your CI hostage.
It's zero-dependency, so cloning is basically installing.

## Usage

```text
vibecheck [path] [options]
```

| Option | What it does |
| --- | --- |
| `path` | Project directory to judge (default: current directory) |
| `--json` | Print the full report as JSON |
| `--fail-under <n>` | Exit with code `1` if the score is below `n` (0–100). For CI, or dares |
| `--no-git` | Skip git history analysis |
| `--color` / `--no-color` | Force or disable ANSI colors. `NO_COLOR` and `FORCE_COLOR` are respected too |
| `-v`, `--version` | Print the version |
| `-h`, `--help` | Print help |

Exit codes: `0` = judged successfully (even if the score hurts), `1` = below
`--fail-under`, `2` = bad usage.

## Sample output

This is `vibecheck .` run on this very repository (colors not included):

```text
  vibecheck v1.0.0 · your codebase has a vibe
  C:\Users\akash\Documents\Default Project\vibecheck

  VIBE SCORE
   95/100  ███████████████████████░  S · Immaculate Vibes

  VIBE DNA
    #readme-enjoyer  #test-royalty  #zero-deps-zen  #one-language-wonder

  BREAKDOWN
  Documentation  ████████████████████████ 100 15%
    README.md (254 lines) · MIT license · comments 3.7%
  Tests          ████████████████████████ 100 20%
    7 test files · 1,183 test lines · 0.67 test:code ratio
  Restraint      ██████████████████████░░  92 25%
    1.4 cope/KLOC · 2.0 debug/KLOC · 0 TODOs · 0 deps
  Structure      ████████████████████████ 100 20%
    0 cursed files · 0 giant files (>800 lines) · 0 mystery files
  Commit Karma   ████████████████████░░░░  85 20%
    8 commits · last today · 0% night-owl · 0% lazy messages

  THE RECEIPTS
  Size     24 files · 3,401 lines · 2,936 code
  Stack    JavaScript 100%
  Biggest  src/signals.js (574 lines)
  Tests    7 files · 1,183 lines · 0.67 test:code ratio
  Cope     eslint-disable 4
  Debug    console.log 3 · debugger 3
  Debt     zero TODOs — either done or in denial
  Deps     0 — completely hermetic
  Git      8 commits · last today · 0% night-owl · 0% lazy messages

  SMOKING GUNS
  ▸ src/score.js:30 — eslint-disable
  ▸ src/signals.js:114 — eslint-disable
  ▸ src/signals.js:457 — eslint-disable
  ▸ src/score.js:38 — debugger

  VERDICT
  "Clean, tested, documented. Somewhere, a staff engineer shed a single
  tear. The README is longer than some of the modules, and honestly?
  Respect."

  Scanned 24 files in 31 ms · --json for machines · --help for flags
```

## How the score works

Five categories, each scored 0–100, combined with fixed weights:

| Category | Weight | What moves it |
| --- | --- | --- |
| **Documentation** | 15% | README length, a license file, contributing/changelog/docs, comment ratio |
| **Tests** | 20% | Number of test files and the test-to-code line ratio. Small projects get a pass |
| **Restraint** | 25% | Cope markers, debug residue, TODO/FIXME debt, dependency count |
| **Structure** | 20% | Cursed filenames, giant files (over 800 lines), mystery files with unknown extensions |
| **Commit Karma** | 20% | Commit count, recency, share of commits between midnight and 5am, lazy commit messages |

If there's no git history, Commit Karma is marked `n/a` and the other weights are
renormalised so the score stays out of 100. No points are invented or destroyed.

### Grades

| Score | Grade | Title | What it means |
| --- | --- | --- | --- |
| 90–100 | S | Immaculate Vibes | Suspiciously well cared for |
| 80–89 | A | Certified Good Vibes | Would clone without reading the source |
| 70–79 | B | Solid Vibes | Ships. The TODOs are load-bearing |
| 60–69 | C | Questionable Vibes | It runs, allegedly |
| 45–59 | D | Fermented Vibes | Held together by hope and one very specific Node version |
| 0–44 | F | Biohazard | The linter makes no eye contact |

### Vibe DNA

Tags that tell you what kind of repo you're standing in. A project gets up to seven.
Spot any of these:

`#readme-enjoyer` · `#docs-desert` · `#test-royalty` · `#test-optional` ·
`#cope-heavy` · `#zero-deps-zen` · `#dependency-hoarder` · `#minimalist` ·
`#single-file-symphony` · `#3am-warrior` · `#ancient` · `#lazy-messages` ·
`#cursed-artifacts` · `#big-file-energy` · `#todo-hoarder` · `#no-git-no-glory` ·
`#one-language-wonder` · `#suspiciously-clean`

### What counts as what

- **Cope:** `any` in TypeScript positions, `@ts-ignore`, `@ts-nocheck`,
  `eslint-disable`, `# type: ignore`, `# noqa`, `.unwrap()`.
- **Debug residue:** `console.log` / `console.debug` / `console.trace`, `debugger`,
  `dbg!`, `binding.pry`, `breakpoint()`.
- **Debt:** `TODO`, `FIXME`, `HACK`, `XXX` — counted in comments only, because
  counting the word "TODO" inside random strings would just be slander.
- **Cursed filenames:** `final`, `final_v2`, `final_final`, `notes copy`,
  `backup.sql.bak`, `index2.js`, `Untitled-1.js`, `draft.md`, `(1)` downloads, and
  other artifacts of a life lived without version control.
- **Dependencies:** counted from `package.json`, `Cargo.toml`, `requirements.txt`,
  `pyproject.toml`, `go.mod`, `Gemfile`, and `composer.json`.

Restraint is a joke, not a static analysis. `any` in a throwaway script is not a war
crime. Markers are scored per 1,000 lines with a 400-line floor, so tiny projects
don't get shredded over one `console.log`. Verdicts are deterministic: the base roast
and its kicker are picked by hashing the project path, so the same repo always gets
the same verdict. CI-friendly, feelings-unfriendly.

## JSON output

`vibecheck . --json` prints one JSON object (abridged here):

```json
{
  "tool": "vibecheck",
  "version": "1.0.0",
  "root": "C:\\path\\to\\your\\project",
  "score": 95,
  "grade": "S",
  "title": "Immaculate Vibes",
  "tags": ["#readme-enjoyer", "#zero-deps-zen", "#one-language-wonder"],
  "verdict": "...",
  "categories": [
    { "key": "documentation", "label": "Documentation", "score": 100, "weight": 0.15, "appliedWeight": 0.15, "detail": "..." }
  ],
  "stats": {
    "files": 20,
    "lines": 3500,
    "languages": [{ "name": "JavaScript", "files": 12, "lines": 2100, "share": 0.95 }],
    "tests": { "files": 6, "lines": 900, "ratio": 0.6, "frameworks": [] },
    "git": { "commits": 7, "lastCommitAgeDays": 0, "nightOwlShare": 0 }
  }
}
```

## Use it as a CI gate

`--fail-under` makes the vibe gate exit non-zero when standards slip:

```yaml
- name: Check the vibes
  run: node bin/vibecheck.js . --fail-under 70
```

For a single repository that already has vibe debt, set the number just below your
current score. Ratchet it up as you pay things down. Or don't. We're a CLI, not a cop.

## How it works

| File | Job |
| --- | --- |
| `bin/vibecheck.js` | Tiny executable shim |
| `src/cli.js` | Argument parsing, help, color policy, exit codes |
| `src/scan.js` | Walks the directory, skips `node_modules`/build output/binaries/lockfiles, reads text |
| `src/git.js` | Parses `.git/logs/HEAD` directly — no `git` binary required |
| `src/signals.js` | Collects the evidence: markers, languages, deps, cursed files |
| `src/score.js` | Weights the evidence, assigns a grade, DNA tags, and a verdict |
| `src/render.js` | Bars, colors, wrapping, and the occasional dramatic pause |
| `src/analyze.js` | One function that ties scan + signals + score together |

The git trick is the fun one: `.git/logs/HEAD` is a plain text reflog, so vibecheck can
read commit times, messages, and authors from it on any OS without shelling out to
anything.

## Vibe-driven development

This repo was built in one sitting with an AI pair programmer, which means it is
legally required to disclose that it is vibe coded. The vibe in question is "zero
dependencies, boring Node APIs, suspiciously thorough tests". There are 63 tests on
`node:test`, no build step, and the whole thing fits in your head in an afternoon.

**Dogfooding disclaimer:** vibecheck scans its own source. Its pattern tables
literally contain strings like `eslint-disable` and `@ts-ignore`, so it dutifully
flags its own regexes as cope. We left that in. A vibe checker that exempts itself
from the vibe check is just marketing.

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). The
short version: zero runtime dependencies, deterministic output, add a test, and write
commit messages a human can read. The tool counts lazy messages, and it will count
yours.

## License

[MIT](LICENSE) © 2026 akash
