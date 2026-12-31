/**
 * Turns a directory into the raw evidence: sizes, markers, debts, cope, git karma.
 * Everything here is deterministic and offline. No LLM was consulted. It's just vibes.
 */
import { scanDirectory } from "./scan.js";
import { readGitInfo } from "./git.js";

const C_STYLE = ["//", "/*", "*"];
const HASH_STYLE = ["#"];

const LANGUAGES = new Map(
  Object.entries({
    js: { name: "JavaScript", kind: "code", comments: C_STYLE },
    mjs: { name: "JavaScript", kind: "code", comments: C_STYLE },
    cjs: { name: "JavaScript", kind: "code", comments: C_STYLE },
    jsx: { name: "JavaScript", kind: "code", comments: C_STYLE },
    ts: { name: "TypeScript", kind: "code", comments: C_STYLE },
    mts: { name: "TypeScript", kind: "code", comments: C_STYLE },
    cts: { name: "TypeScript", kind: "code", comments: C_STYLE },
    tsx: { name: "TypeScript", kind: "code", comments: C_STYLE },
    py: { name: "Python", kind: "code", comments: HASH_STYLE },
    pyw: { name: "Python", kind: "code", comments: HASH_STYLE },
    rs: { name: "Rust", kind: "code", comments: C_STYLE },
    go: { name: "Go", kind: "code", comments: C_STYLE },
    rb: { name: "Ruby", kind: "code", comments: HASH_STYLE },
    java: { name: "Java", kind: "code", comments: C_STYLE },
    kt: { name: "Kotlin", kind: "code", comments: C_STYLE },
    kts: { name: "Kotlin", kind: "code", comments: C_STYLE },
    swift: { name: "Swift", kind: "code", comments: C_STYLE },
    c: { name: "C", kind: "code", comments: C_STYLE },
    h: { name: "C", kind: "code", comments: C_STYLE },
    cpp: { name: "C++", kind: "code", comments: C_STYLE },
    cc: { name: "C++", kind: "code", comments: C_STYLE },
    cxx: { name: "C++", kind: "code", comments: C_STYLE },
    hpp: { name: "C++", kind: "code", comments: C_STYLE },
    hh: { name: "C++", kind: "code", comments: C_STYLE },
    cs: { name: "C#", kind: "code", comments: C_STYLE },
    php: { name: "PHP", kind: "code", comments: ["//", "/*", "*", "#"] },
    ex: { name: "Elixir", kind: "code", comments: HASH_STYLE },
    exs: { name: "Elixir", kind: "code", comments: HASH_STYLE },
    hs: { name: "Haskell", kind: "code", comments: ["--"] },
    lua: { name: "Lua", kind: "code", comments: ["--"] },
    zig: { name: "Zig", kind: "code", comments: ["//"] },
    dart: { name: "Dart", kind: "code", comments: C_STYLE },
    scala: { name: "Scala", kind: "code", comments: C_STYLE },
    clj: { name: "Clojure", kind: "code", comments: [";"] },
    cljs: { name: "Clojure", kind: "code", comments: [";"] },
    r: { name: "R", kind: "code", comments: HASH_STYLE },
    sh: { name: "Shell", kind: "code", comments: HASH_STYLE },
    bash: { name: "Shell", kind: "code", comments: HASH_STYLE },
    zsh: { name: "Shell", kind: "code", comments: HASH_STYLE },
    ps1: { name: "PowerShell", kind: "code", comments: HASH_STYLE },
    bat: { name: "Batch", kind: "code", comments: ["::", "rem "] },
    cmd: { name: "Batch", kind: "code", comments: ["::", "rem "] },
    vue: { name: "Vue", kind: "code", comments: ["//", "/*", "*", "<!--"] },
    svelte: { name: "Svelte", kind: "code", comments: ["//", "/*", "*", "<!--"] },
    sql: { name: "SQL", kind: "code", comments: ["--"] },
    html: { name: "HTML", kind: "markup", comments: ["<!--"] },
    htm: { name: "HTML", kind: "markup", comments: ["<!--"] },
    css: { name: "CSS", kind: "markup", comments: ["/*", "*"] },
    scss: { name: "CSS", kind: "markup", comments: ["//", "/*", "*"] },
    sass: { name: "CSS", kind: "markup", comments: ["//", "/*", "*"] },
    less: { name: "CSS", kind: "markup", comments: ["//", "/*", "*"] },
    md: { name: "Markdown", kind: "prose", comments: [] },
    mdx: { name: "Markdown", kind: "prose", comments: [] },
    markdown: { name: "Markdown", kind: "prose", comments: [] },
    txt: { name: "Text", kind: "prose", comments: [] },
    rst: { name: "reStructuredText", kind: "prose", comments: [] },
    adoc: { name: "AsciiDoc", kind: "prose", comments: [] },
    json: { name: "JSON", kind: "config", comments: [] },
    jsonc: { name: "JSON", kind: "config", comments: [] },
    json5: { name: "JSON", kind: "config", comments: [] },
    yml: { name: "YAML", kind: "config", comments: [] },
    yaml: { name: "YAML", kind: "config", comments: [] },
    toml: { name: "TOML", kind: "config", comments: [] },
    xml: { name: "XML", kind: "config", comments: [] },
    ini: { name: "INI", kind: "config", comments: [] },
    cfg: { name: "Config", kind: "config", comments: [] },
    conf: { name: "Config", kind: "config", comments: [] },
    env: { name: "Dotenv", kind: "config", comments: [] },
    properties: { name: "Properties", kind: "config", comments: [] },
    csv: { name: "CSV", kind: "data", comments: [] },
    tsv: { name: "CSV", kind: "data", comments: [] },
    ipynb: { name: "Jupyter", kind: "data", comments: [] },
  }),
);

const SPECIAL_FILES = new Map([
  ["makefile", { name: "Makefile", kind: "config", comments: [] }],
  ["gnumakefile", { name: "Makefile", kind: "config", comments: [] }],
  ["dockerfile", { name: "Dockerfile", kind: "config", comments: [] }],
  ["containerfile", { name: "Dockerfile", kind: "config", comments: [] }],
  ["cmakelists.txt", { name: "CMake", kind: "config", comments: [] }],
  ["justfile", { name: "Just", kind: "config", comments: [] }],
  ["gemfile", { name: "Ruby", kind: "code", comments: HASH_STYLE }],
  ["rakefile", { name: "Ruby", kind: "code", comments: HASH_STYLE }],
  ["podfile", { name: "Ruby", kind: "code", comments: HASH_STYLE }],
  ["fastfile", { name: "Ruby", kind: "code", comments: HASH_STYLE }],
  ["vagrantfile", { name: "Ruby", kind: "code", comments: HASH_STYLE }],
  ["brewfile", { name: "Ruby", kind: "code", comments: HASH_STYLE }],
  ["jenkinsfile", { name: "Groovy", kind: "code", comments: C_STYLE }],
  ["procfile", { name: "Procfile", kind: "config", comments: [] }],
]);

const TODO_RE = /\b(TODO|FIXME|HACK|XXX)\b/g;
const CONSOLE_RE = /\bconsole\.(?:log|debug|trace)\s*\(/g;
const DEBUGGER_RE = /\bdebugger\b/;
const DBG_RE = /\bdbg!\s*\(/g;
const PRY_RE = /\bbinding\.pry\b/g;
const BREAKPOINT_RE = /\bbreakpoint\s*\(\s*\)/g;
const ANY_RE = /(?::\s*any\b|\bas\s+any\b|<any>|\bany\s*\[\s*\]|,\s*any\s*[>\]]|\bany\s*,)/g;
const TS_IGNORE_RE = /@ts-ignore\b/g;
const TS_NOCHECK_RE = /@ts-nocheck\b/g;
const ESLINT_RE = /eslint-disable(?:-next-line|-line)?\b/g;
const TYPE_IGNORE_RE = /#\s*type:\s*ignore\b/g;
const NOQA_RE = /#\s*noqa\b/g;
const UNWRAP_RE = /\.unwrap\s*\(\s*\)/g;

const JS_FRAMEWORKS = {
  vitest: "vitest",
  jest: "jest",
  mocha: "mocha",
  ava: "ava",
  tap: "tap",
  uvu: "uvu",
  jasmine: "jasmine",
  karma: "karma",
  cypress: "cypress",
  "@playwright/test": "playwright",
  "@japa/runner": "japa",
  "@web/test-runner": "web-test-runner",
};

export function languageFor(file) {
  const lower = file.name.toLowerCase();
  if (SPECIAL_FILES.has(lower)) return SPECIAL_FILES.get(lower);
  if (LANGUAGES.has(file.ext)) return LANGUAGES.get(file.ext);
  if (lower.startsWith(".")) return { name: "Config", kind: "config", comments: [] };
  if (/^(readme|licen[cs]e|copying|changelog|contributing|authors|notice)(\.|$)/i.test(file.name)) {
    return { name: "Text", kind: "prose", comments: [] };
  }
  return { name: "Other", kind: "unknown", comments: [] };
}

const TEST_DIR_RE = /(^|\/)(__tests__|__mocks__|tests?|specs?|e2e|cypress|playwright)(\/|$)/i;
const TEST_FILE_RE = /\.(test|spec)\.[a-z0-9]+$/i;

export function isTestPath(filePath) {
  if (TEST_DIR_RE.test(filePath) || TEST_FILE_RE.test(filePath)) return true;
  if (/(^|\/)test_[^/]+\.py$/i.test(filePath)) return true;
  if (/_test\.(go|rb|exs?|dart)$/i.test(filePath)) return true;
  if (/(^|\/)tests?\.(js|mjs|cjs|ts)$/i.test(filePath)) return true;
  return false;
}

/**
 * Flag files that suggest a project has been through some things.
 * Purely name-based, which is exactly as scientific as it sounds.
 */
export function detectCursed(filePath) {
  const base = filePath.split("/").pop() || "";
  const lower = base.toLowerCase();
  const lastDot = lower.lastIndexOf(".");
  const hasExt = lastDot > 0;
  const stem = hasExt ? lower.slice(0, lastDot) : lower;
  const ext = hasExt ? lower.slice(lastDot + 1) : "";
  const reasons = [];

  if (["bak", "old", "orig", "tmp", "temp", "swp", "swo", "rej"].includes(ext) || base.endsWith("~")) {
    reasons.push("backup artifact");
  }
  if (/\(\d+\)/.test(stem)) reasons.push("downloaded twice");
  if (
    /(^|[\s._-])(final|final[-_ ]?v?\d+|really[-_ ]?final|actual[-_ ]?final|last[-_ ]?final|final[-_ ]?final)([-_ ]?(copy|new|old|done|v?\d+))?$/.test(
      stem,
    )
  ) {
    reasons.push("final territory");
  }
  if (/[\s._-](old|backup|bak|copy|temp|tmp|new|latest|orig)([-_ ]?\d+)?$/.test(stem)) reasons.push("versioned by filename");
  if (/(^|[\s._-])(untitled|scratch|junk|stuff|misc|asdf|temp|tmp|foo|bar|baz)([-_ ]?\d+)?$/.test(stem)) {
    reasons.push("mystery meat naming");
  }
  if (/(^|[\s._-])(?:file|script|index|main|app|test|code|doc|new|copy)\d+$/.test(stem)) reasons.push("numbered sibling");
  if (/(^|[\s._-])(draft|wip|v\d+|version[-_ ]?\d+|rev\d*)$/.test(stem)) reasons.push("draft energy");

  if (reasons.length === 0) return null;
  return { path: filePath, reason: reasons[0] };
}

function countQuoted(line) {
  return (line.match(/["'][^"']+["']/g) || []).length;
}

function countCargoDeps(text) {
  let inDeps = false;
  let count = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      inDeps = /(^|\.)(dependencies|dev-dependencies|build-dependencies)$/.test(header[1].trim());
      continue;
    }
    if (inDeps && /^[A-Za-z0-9_"'-]+\s*=/.test(line)) count += 1;
  }
  return count;
}

function countPyprojectDeps(text) {
  let section = "";
  let inArray = false;
  let count = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1].trim();
      inArray = false;
      continue;
    }
    if (section === "project") {
      if (/^dependencies\s*=\s*\[/.test(line)) {
        count += countQuoted(line);
        inArray = !line.includes("]");
      } else if (inArray) {
        count += countQuoted(line);
        if (line.includes("]")) inArray = false;
      }
    } else if (/^tool\.poetry(\.group\.[^.]+)?\.(dev-)?dependencies$/.test(section)) {
      if (/^[A-Za-z0-9_"'-]+\s*=/.test(line) && !/^python\s*=/.test(line)) count += 1;
    }
  }
  return count;
}

function countGoDeps(text) {
  let inBlock = false;
  let count = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//")) continue;
    if (/^require\s*\($/.test(line)) {
      inBlock = true;
      continue;
    }
    if (inBlock) {
      if (line === ")") {
        inBlock = false;
        continue;
      }
      count += 1;
      continue;
    }
    if (/^require\s+\S+\s+\S+/.test(line)) count += 1;
  }
  return count;
}

/** Dependency bloat, by ecosystem. Rough counts are fine — it's a vibe check, not a lockfile audit. */
export function collectDeps(files) {
  const root = new Map();
  for (const f of files) {
    if (!f.path.includes("/")) root.set(f.name.toLowerCase(), f);
  }
  const ecosystems = [];
  const frameworks = new Set();
  const add = (name, count) => {
    if (count > 0) ecosystems.push({ name, count });
  };

  const pkg = root.get("package.json");
  if (pkg) {
    try {
      const json = JSON.parse(pkg.content);
      const size = (obj) => (obj && typeof obj === "object" && !Array.isArray(obj) ? Object.keys(obj).length : 0);
      add("npm", size(json.dependencies) + size(json.devDependencies) + size(json.optionalDependencies));
      for (const dep of [...Object.keys(json.dependencies || {}), ...Object.keys(json.devDependencies || {})]) {
        if (JS_FRAMEWORKS[dep]) frameworks.add(JS_FRAMEWORKS[dep]);
      }
    } catch {
      // A broken package.json is its own vibe. Move on.
    }
  }

  const cargo = root.get("cargo.toml");
  if (cargo) add("cargo", countCargoDeps(cargo.content));

  const requirementFiles = [...root.values()].filter((f) => /^requirements[\w.-]*\.txt$/i.test(f.name));
  const pyproject = root.get("pyproject.toml");
  let pipDeps = 0;
  let pipText = "";
  for (const f of requirementFiles) {
    pipDeps += f.content.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#") && !l.trim().startsWith("-")).length;
    pipText += `\n${f.content}`;
  }
  if (requirementFiles.length === 0 && pyproject) {
    pipDeps = countPyprojectDeps(pyproject.content);
    pipText = pyproject.content;
  }
  add("pip", pipDeps);
  if (/pytest/i.test(pipText)) frameworks.add("pytest");

  const goMod = root.get("go.mod");
  if (goMod) {
    add("go", countGoDeps(goMod.content));
    frameworks.add("go test");
  }

  const gemfile = root.get("gemfile");
  if (gemfile) {
    const lines = gemfile.content.split(/\r?\n/);
    add("bundler", lines.filter((l) => /^\s*gem\s+["']/.test(l)).length);
    if (/gem\s+["']rspec/.test(gemfile.content)) frameworks.add("rspec");
  }

  const composer = root.get("composer.json");
  if (composer) {
    try {
      const json = JSON.parse(composer.content);
      const req = Object.keys({ ...(json.require || {}), ...(json["require-dev"] || {}) }).filter((k) => k.toLowerCase() !== "php");
      add("composer", req.length);
      if (req.includes("phpunit/phpunit")) frameworks.add("phpunit");
      if (req.includes("pestphp/pest")) frameworks.add("pest");
    } catch {
      // ignore
    }
  }

  ecosystems.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
  const total = ecosystems.reduce((sum, e) => sum + e.count, 0);
  return { total, ecosystems, frameworks: [...frameworks] };
}

export function detectLicense(text) {
  const lower = String(text).toLowerCase();
  if (lower.includes("mit license") || lower.includes("permission is hereby granted, free of charge")) return "MIT";
  if (lower.includes("apache license")) return "Apache-2.0";
  if (lower.includes("gnu affero")) return "AGPL-3.0";
  if (lower.includes("gnu lesser general public")) return "LGPL";
  if (lower.includes("gnu general public")) return "GPL";
  if (lower.includes("mozilla public license")) return "MPL-2.0";
  if (lower.includes("unlicense")) return "Unlicense";
  if (lower.includes("isc license") || lower.includes("permission to use, copy, modify, and/or distribute")) return "ISC";
  if (lower.includes("bsd")) return "BSD";
  if (lower.includes("creative commons")) return "CC";
  return "custom";
}

function detectTestFrameworks(deps, root, inlineTests) {
  const frameworks = new Set(deps.frameworks);
  if (inlineTests > 0) frameworks.add("cargo test");
  const cargo = root.get("cargo.toml");
  if (cargo && /\[dev-dependencies\]/.test(cargo.content) && inlineTests === 0) frameworks.add("cargo test");
  return [...frameworks];
}

export function collectSignals(rootDir, options = {}) {
  const now = options.now ?? Date.now();
  const scan = scanDirectory(rootDir, options.scan);
  const files = scan.files;
  const rootFiles = files.filter((f) => !f.path.includes("/"));
  const rootByName = new Map(rootFiles.map((f) => [f.name.toLowerCase(), f]));

  let totalLines = 0;
  let codeLines = 0;
  let commentLines = 0;
  let codeFiles = 0;
  let testFiles = 0;
  let testLines = 0;
  let inlineTests = 0;
  const allLangs = new Map();
  const codeLangs = new Map();
  const addLang = (map, info, f) => {
    const entry = map.get(info.name) || { name: info.name, files: 0, lines: 0 };
    entry.files += 1;
    entry.lines += f.lines;
    map.set(info.name, entry);
  };

  const cope = { total: 0, any: 0, tsIgnore: 0, tsNocheck: 0, eslintDisable: 0, typeIgnore: 0, noqa: 0, unwrap: 0 };
  const debug = { total: 0, consoleLog: 0, debuggerStmt: 0, dbg: 0, pry: 0, breakpoint: 0 };
  const todos = { total: 0, TODO: 0, FIXME: 0, HACK: 0, XXX: 0 };
  const receipts = [];

  const note = (kind, label, f, lineNo, line) => {
    if (receipts.length >= 12) return;
    const last = receipts[receipts.length - 1];
    if (last && last.path === f.path && last.line === lineNo) return;
    receipts.push({ kind, label, path: f.path, line: lineNo, text: line.trim().slice(0, 80) });
  };
  const bumpCope = (key, count, label, f, lineNo, line) => {
    if (!count) return;
    cope[key] += count;
    cope.total += count;
    note("cope", label, f, lineNo, line);
  };
  const bumpDebug = (key, count, label, f, lineNo, line) => {
    if (!count) return;
    debug[key] += count;
    debug.total += count;
    note("debug", label, f, lineNo, line);
  };

  for (const f of files) {
    const info = languageFor(f);
    f.lang = info.name;
    f.kind = info.kind;
    totalLines += f.lines;
    addLang(allLangs, info, f);

    const isCode = info.kind === "code" || info.kind === "markup";
    if (!isCode) continue;
    codeLines += f.lines;
    codeFiles += 1;
    addLang(codeLangs, info, f);

    if (isTestPath(f.path)) {
      testFiles += 1;
      testLines += f.lines;
    }
    if (info.name === "Rust") inlineTests += (f.content.match(/#\[test\]/g) || []).length;

    const comments = info.comments || [];
    const jsLike = info.name === "JavaScript" || info.name === "TypeScript" || info.name === "Vue" || info.name === "Svelte";
    const tsLike = info.name === "TypeScript" || info.name === "Vue" || info.name === "Svelte";
    const lines = f.content.split(/\r?\n/);

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const trimmed = line.trim();
      if (!trimmed) continue;
      const lineNo = idx + 1;

      // Debt lives in comments. Counting marker words inside random strings or
      // regex literals would just be slander, and this tool is already rude enough.
      const isCommentLine = !trimmed.startsWith("#!") && comments.some((prefix) => trimmed.startsWith(prefix));
      if (isCommentLine) {
        commentLines += 1;
        const todoMatches = line.match(TODO_RE);
        if (todoMatches) {
          for (const token of todoMatches) {
            todos[token] += 1;
            todos.total += 1;
          }
          if (todoMatches.includes("TODO") || todoMatches.includes("FIXME")) note("todo", todoMatches[0], f, lineNo, line);
        }
      }

      if (jsLike) {
        const consoleMatches = line.match(CONSOLE_RE);
        if (consoleMatches) bumpDebug("consoleLog", consoleMatches.length, "console.log", f, lineNo, line);
        if (DEBUGGER_RE.test(line)) bumpDebug("debuggerStmt", 1, "debugger", f, lineNo, line);
        const eslintMatches = line.match(ESLINT_RE);
        if (eslintMatches) bumpCope("eslintDisable", eslintMatches.length, "eslint-disable", f, lineNo, line);
      }

      if (tsLike) {
        const anyMatches = line.match(ANY_RE);
        if (anyMatches) bumpCope("any", anyMatches.length, "any", f, lineNo, line);
        const ignoreMatches = line.match(TS_IGNORE_RE);
        if (ignoreMatches) bumpCope("tsIgnore", ignoreMatches.length, "@ts-ignore", f, lineNo, line);
        const nocheckMatches = line.match(TS_NOCHECK_RE);
        if (nocheckMatches) bumpCope("tsNocheck", nocheckMatches.length, "@ts-nocheck", f, lineNo, line);
      }

      if (info.name === "Python") {
        const bpMatches = line.match(BREAKPOINT_RE);
        if (bpMatches) bumpDebug("breakpoint", bpMatches.length, "breakpoint()", f, lineNo, line);
        const typeMatches = line.match(TYPE_IGNORE_RE);
        if (typeMatches) bumpCope("typeIgnore", typeMatches.length, "# type: ignore", f, lineNo, line);
        const noqaMatches = line.match(NOQA_RE);
        if (noqaMatches) bumpCope("noqa", noqaMatches.length, "# noqa", f, lineNo, line);
      }

      if (info.name === "Rust") {
        const dbgMatches = line.match(DBG_RE);
        if (dbgMatches) bumpDebug("dbg", dbgMatches.length, "dbg!", f, lineNo, line);
        const unwrapMatches = line.match(UNWRAP_RE);
        if (unwrapMatches) bumpCope("unwrap", unwrapMatches.length, ".unwrap()", f, lineNo, line);
      }

      if (info.name === "Ruby") {
        const pryMatches = line.match(PRY_RE);
        if (pryMatches) bumpDebug("pry", pryMatches.length, "binding.pry", f, lineNo, line);
      }
    }
  }

  // --- Docs -----------------------------------------------------------------
  const readmeFile =
    rootFiles.find((f) => /^readme(\.(md|mdx|markdown|txt|rst|adoc))?$/i.test(f.name)) ||
    rootFiles.find((f) => /^readme/i.test(f.name)) ||
    null;
  const licenseFile = rootFiles.find((f) => /^(licen[cs]e|copying)(\.(md|txt|rst))?$/i.test(f.name)) || null;
  const docsFiles = files.filter((f) => f.path.startsWith("docs/") && /\.(md|mdx|rst|txt|adoc)$/i.test(f.name)).length;
  const docs = {
    readme: readmeFile ? { name: readmeFile.name, lines: readmeFile.lines } : null,
    license: licenseFile ? detectLicense(licenseFile.content) : null,
    changelog: rootFiles.some((f) => /^(changelog|changes|history|releases?)(\.(md|mdx|txt|rst))?$/i.test(f.name)),
    contributing: rootFiles.some((f) => /^contributing(\.(md|mdx|txt|rst))?$/i.test(f.name)),
    docsFiles,
  };

  // --- Tests & deps -----------------------------------------------------------
  const depsResult = collectDeps(files);
  const productionLines = Math.max(0, codeLines - testLines);
  const tests = {
    files: testFiles,
    lines: testLines,
    ratio: testLines / Math.max(productionLines, 1),
    frameworks: detectTestFrameworks(depsResult, rootByName, inlineTests),
    inlineTests,
  };
  const deps = { total: depsResult.total, ecosystems: depsResult.ecosystems };

  // --- Names, sizes, artifacts ------------------------------------------------
  const codeFileList = files.filter((f) => f.kind === "code" || f.kind === "markup");
  const cursed = files.map((f) => detectCursed(f.path)).filter(Boolean);
  const giantFiles = codeFileList
    .filter((f) => f.lines > 800)
    .map((f) => ({ path: f.path, lines: f.lines }))
    .sort((a, b) => b.lines - a.lines || (a.path < b.path ? -1 : 1));
  const mysteryFiles = files
    .filter((f) => f.kind === "unknown" && !f.name.startsWith(".") && f.size >= 200)
    .map((f) => ({ path: f.path, size: f.size }));
  const codeReceipts = receipts
    .slice()
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "cope" ? -1 : 1))
    .slice(0, 6);

  const biggestPool = codeFileList.length > 0 ? codeFileList : files;
  let biggest = null;
  for (const f of biggestPool) {
    if (!biggest || f.lines > biggest.lines) biggest = { path: f.path, lines: f.lines };
  }

  // --- Language stack ---------------------------------------------------------
  const stackMap = codeLines > 0 ? codeLangs : allLangs;
  const stackBase = codeLines > 0 ? codeLines : totalLines;
  const languages = [...stackMap.values()]
    .map((l) => ({ ...l, share: stackBase > 0 ? l.lines / stackBase : 0 }))
    .sort((a, b) => b.lines - a.lines || (a.name < b.name ? -1 : 1));

  const git = options.git === false ? null : readGitInfo(scan.root, now);

  return {
    root: scan.root,
    fileCount: files.length,
    totalLines,
    codeLines,
    codeFiles,
    sourceFiles: codeFiles - testFiles,
    commentLines,
    comments: { lines: commentLines, ratio: codeLines > 0 ? commentLines / codeLines : 0 },
    languages,
    docs,
    tests,
    cope,
    debug,
    todos,
    deps,
    cursed,
    giantFiles,
    mysteryFiles,
    receipts: codeReceipts,
    biggest,
    git,
    skipped: scan.skipped,
    truncated: scan.truncated,
  };
}
