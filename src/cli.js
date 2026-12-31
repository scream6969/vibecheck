/**
 * Argument parsing, help text, color decisions, and the main entry point.
 */
import fs from "node:fs";
import path from "node:path";
import { analyze } from "./analyze.js";
import { createPalette, renderReport } from "./render.js";
import { round } from "./util.js";

const PACKAGE_URL = new URL("../package.json", import.meta.url);
export const VERSION = JSON.parse(fs.readFileSync(PACKAGE_URL, "utf8")).version;

export function parseArgs(argv) {
  const options = { path: null, json: false, color: null, failUnder: null, git: true, help: false, version: false };
  const errors = [];
  let positionalOnly = false;

  const setPath = (arg) => {
    if (options.path !== null) errors.push(`Unexpected argument: ${arg} (path already set to "${options.path}")`);
    else options.path = arg;
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (positionalOnly) {
      setPath(arg);
      continue;
    }
    if (arg === "--") {
      positionalOnly = true;
    } else if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "-v" || arg === "-V" || arg === "--version") {
      options.version = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--color") {
      options.color = true;
    } else if (arg === "--no-color") {
      options.color = false;
    } else if (arg === "--no-git") {
      options.git = false;
    } else if (arg === "--fail-under" || arg.startsWith("--fail-under=")) {
      const raw = arg === "--fail-under" ? argv[++i] : arg.slice("--fail-under=".length);
      if (raw == null || raw === "") {
        errors.push("--fail-under needs a number between 0 and 100");
        continue;
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        errors.push(`--fail-under expects a number between 0 and 100, got "${raw}"`);
        continue;
      }
      options.failUnder = n;
    } else if (arg.startsWith("-") && arg !== "-") {
      errors.push(`Unknown option: ${arg}`);
    } else {
      setPath(arg);
    }
  }

  return { options, errors };
}

export function helpText() {
  return [
    `vibecheck v${VERSION} — your codebase has a vibe. This tells you what it is.`,
    "",
    "Usage",
    "  vibecheck [path] [options]",
    "",
    "Options",
    "  --json             Print the full report as JSON",
    "  --fail-under <n>   Exit with code 1 if the vibe score is below n (0-100)",
    "  --no-git           Skip git history analysis",
    "  --color            Force ANSI colors even when piped",
    "  --no-color         Disable ANSI colors (NO_COLOR is also respected)",
    "  -v, --version      Print version",
    "  -h, --help         Show this help",
    "",
    "Examples",
    "  vibecheck",
    "  vibecheck ./my-app",
    "  vibecheck . --json > vibe.json",
    "  vibecheck . --fail-under 70",
    "",
  ].join("\n");
}

export function decideColor(explicit, stream = process.stdout, env = process.env) {
  if (explicit !== null && explicit !== undefined) return explicit;
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") return false;
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== "" && env.FORCE_COLOR !== "0") return true;
  return Boolean(stream && stream.isTTY);
}

export function toJsonReport({ root, report, signals: s, elapsedMs }) {
  return {
    tool: "vibecheck",
    version: VERSION,
    root,
    elapsedMs: round(elapsedMs, 2),
    score: report.score,
    grade: report.grade,
    title: report.title,
    tags: report.tags,
    verdict: report.verdict,
    categories: report.categories,
    stats: {
      files: s.fileCount,
      lines: s.totalLines,
      codeLines: s.codeLines,
      codeFiles: s.codeFiles,
      comments: s.comments,
      languages: s.languages,
      docs: s.docs,
      tests: s.tests,
      cope: s.cope,
      debug: s.debug,
      todos: s.todos,
      deps: s.deps,
      cursed: s.cursed,
      giantFiles: s.giantFiles,
      mysteryFiles: s.mysteryFiles,
      receipts: s.receipts,
      biggest: s.biggest,
      git: s.git,
    },
  };
}

/**
 * @param {string[]} argv
 * @param {{ stdout?: NodeJS.WritableStream, stderr?: NodeJS.WritableStream, cwd?: string, now?: number }} [io]
 * @returns {Promise<number>} exit code
 */
export async function main(argv = [], io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const cwd = io.cwd ?? process.cwd();

  const { options, errors } = parseArgs(argv);
  if (options.help) {
    stdout.write(helpText());
    return 0;
  }
  if (options.version) {
    stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (errors.length > 0) {
    for (const error of errors) stderr.write(`vibecheck: ${error}\n`);
    stderr.write("Run 'vibecheck --help' for usage.\n");
    return 2;
  }

  const root = path.resolve(cwd, options.path ?? ".");
  let stat;
  try {
    stat = fs.statSync(root);
  } catch {
    stderr.write(`vibecheck: no such path: ${root}\n`);
    return 2;
  }
  if (!stat.isDirectory()) {
    stderr.write(`vibecheck: not a directory: ${root}\n`);
    return 2;
  }

  const started = performance.now();
  const { signals, report } = analyze(root, { git: options.git, now: io.now });
  const elapsedMs = performance.now() - started;

  if (options.json) {
    stdout.write(`${JSON.stringify(toJsonReport({ root, report, signals, elapsedMs }), null, 2)}\n`);
  } else {
    const color = decideColor(options.color, stdout);
    const palette = createPalette(color);
    stdout.write(renderReport({ root, report, signals, elapsedMs, version: VERSION, palette }));
  }

  if (options.failUnder !== null && report.score < options.failUnder) {
    if (!options.json) {
      stdout.write(`\n  vibecheck: score ${report.score} is below --fail-under ${options.failUnder}. Ship it anyway?\n`);
    }
    return 1;
  }
  return 0;
}
