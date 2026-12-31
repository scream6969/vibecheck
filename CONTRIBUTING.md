# Contributing to vibecheck

First off: thank you for caring about vibes. Second: this is a small, zero-dependency
project, so the bar for contributing is low and the bar for adding a dependency is
astronomically high.

## Ground rules

1. **No runtime dependencies.** Node's standard library is enough. If you think you
   need a package, you probably need a smaller function.
2. **It has to be funny, but it has to work.** A roast is only good if the receipts are
   accurate. If a detector is noisy, fix the detector instead of deleting the test.
3. **Deterministic output.** Same project in, same report out. Verdicts are picked by
   hashing the project path — don't introduce `Math.random()`.
4. **Keep it offline.** No network calls. The whole point is that this runs anywhere
   and doesn't send your code to a server to be judged. It judges locally.

## Getting started

```bash
git clone <your-fork-url> vibecheck
cd vibecheck
node --test          # 63 tests, no install step needed
node bin/vibecheck.js .
```

Node 20 or newer is required. That's it. There is no build step, no bundler, no config
file to copy.

## Project layout

| Path | What it does |
| --- | --- |
| `bin/vibecheck.js` | Executable entry point |
| `src/cli.js` | Argument parsing, help text, exit codes |
| `src/scan.js` | Walks the directory, skips noise, reads text files |
| `src/git.js` | Parses `.git/logs/HEAD` directly |
| `src/signals.js` | Collects evidence: markers, debt, languages, deps, cursed files |
| `src/score.js` | Turns signals into categories, score, grade, tags, verdict |
| `src/render.js` | Terminal report, colors, bars, wrapping |
| `src/analyze.js` | One function that ties scan + signals + score together |
| `test/` | One test file per module, using `node:test` |

## Adding a detector

Most changes live in `src/signals.js` and `src/score.js`.

- A new **marker** (like a debug statement) goes into the marker regexes at the top of
  `signals.js`, gets counted per language in the main loop, and should come with a
  fixture test in `test/signals.test.js`.
- A new **category scoring rule** goes into the matching `score*` function in
  `score.js`, and needs a test in `test/score.test.js` that pins the arithmetic.
- A new **tag** goes into `collectTags()`, and a new **verdict** or **kicker** goes into
  the tables in `score.js`.

If you add a category or change the weights, update the table in the README and
`WEIGHTS` in `score.js` together. They are supposed to tell the same story.

## Tests

```bash
node --test
```

The tests create throwaway projects in `os.tmpdir()`, so they never touch your real
repos. If you add a test that writes outside a temp directory, the vibes will be
reviewed harshly.

## Commit messages

Please write something a human can read. `fix`, `wip`, `update`, and `.` are all
counted as "lazy messages" by the tool itself, and we'd hate for the changelog to
roast its own contributors.

## Pull requests

- Keep the diff focused. One vibe per PR.
- Run `node --test` and `node bin/vibecheck.js . --fail-under 70` before opening it.
- Screenshots or pasted terminal output for rendering changes are very welcome
  (use `--color` and a real terminal, not a pipe).

## Reporting issues

Include what you scanned (`--json` output is gold), what you expected the vibe to be,
and what it said instead. If the tool was rude to you, that's a feature — but if it was
wrong, that's a bug.
