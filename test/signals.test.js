import test from "node:test";
import assert from "node:assert/strict";
import { collectDeps, collectSignals, detectCursed, detectLicense, isTestPath } from "../src/signals.js";
import { makeProject, removeProject, lines, reflogLine } from "./helpers.js";

const appTs = [
  "// TODO: tidy this up",
  "// FIXME: later",
  "export function greet(name: any): any {",
  "  console.log('hi', name); // eslint-disable-next-line no-console",
  "  // @ts-ignore",
  "  const value = name as any;",
  "  debugger;",
  "  return value;",
  "}",
].join("\n") + "\n";

const packageJson = `${JSON.stringify(
  {
    name: "fixture",
    dependencies: { express: "^4.18.0" },
    devDependencies: { vitest: "^1.0.0" },
  },
  null,
  2,
)}\n`;

function mainProject() {
  return makeProject({
    "README.md": lines(50, "readme"),
    LICENSE: "MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\n",
    "package.json": packageJson,
    "src/app.ts": appTs,
    "src/util.ts": "export const add = (a: number, b: number): number => a + b;\n",
    "test/app.test.ts": "import { greet } from '../src/app';\nexport const result = greet('x');\n",
    "old/final_v2.js": "export const legacy = 1;\n",
  });
}

test("collectSignals gathers docs, tests, cope, debug, debt, deps, and cursed files", () => {
  const dir = mainProject();
  try {
    const s = collectSignals(dir, { now: Date.now() });
    assert.equal(s.git, null);

    // Docs
    assert.deepEqual(s.docs.readme, { name: "README.md", lines: 50 });
    assert.equal(s.docs.license, "MIT");
    assert.equal(s.docs.changelog, false);
    assert.equal(s.docs.docsFiles, 0);

    // Tests
    assert.equal(s.tests.files, 1);
    assert.equal(s.tests.lines, 2);
    assert.ok(Math.abs(s.tests.ratio - 2 / 11) < 1e-9, `ratio was ${s.tests.ratio}`);
    assert.deepEqual(s.tests.frameworks, ["vitest"]);

    // Cope / debug / debt
    assert.equal(s.cope.any, 3);
    assert.equal(s.cope.tsIgnore, 1);
    assert.equal(s.cope.eslintDisable, 1);
    assert.equal(s.cope.total, 5);
    assert.equal(s.debug.consoleLog, 1);
    assert.equal(s.debug.debuggerStmt, 1);
    assert.equal(s.debug.total, 2);
    assert.equal(s.todos.total, 2);
    assert.equal(s.todos.TODO, 1);
    assert.equal(s.todos.FIXME, 1);
    assert.equal(s.todos.HACK, 0);

    // Code stats
    assert.equal(s.codeLines, 13);
    assert.equal(s.codeFiles, 4);
    assert.equal(s.sourceFiles, 3);
    assert.equal(s.commentLines, 3);
    assert.equal(s.languages[0].name, "TypeScript");
    assert.equal(s.languages[0].lines, 12);
    assert.ok(Math.abs(s.languages[0].share - 12 / 13) < 1e-9);

    // Names & bloat
    assert.equal(s.deps.total, 2);
    assert.deepEqual(s.deps.ecosystems, [{ name: "npm", count: 2 }]);
    assert.deepEqual(s.cursed, [{ path: "old/final_v2.js", reason: "final territory" }]);
    assert.deepEqual(s.giantFiles, []);
    assert.deepEqual(s.mysteryFiles, []);
    assert.deepEqual(s.biggest, { path: "src/app.ts", lines: 9 });
    assert.ok(s.receipts.some((r) => r.kind === "cope" && r.label === "any" && r.path === "src/app.ts"));
    assert.ok(s.receipts.some((r) => r.label === "@ts-ignore" && r.line === 5));
    assert.equal(s.truncated, false);
  } finally {
    removeProject(dir);
  }
});

test("collectSignals handles an empty directory without exploding", () => {
  const dir = makeProject({});
  try {
    const s = collectSignals(dir, { now: Date.now() });
    assert.equal(s.fileCount, 0);
    assert.equal(s.codeLines, 0);
    assert.equal(s.totalLines, 0);
    assert.equal(s.docs.readme, null);
    assert.equal(s.docs.license, null);
    assert.deepEqual(s.languages, []);
    assert.equal(s.tests.files, 0);
    assert.equal(s.tests.ratio, 0);
    assert.equal(s.cope.total, 0);
    assert.equal(s.biggest, null);
    assert.equal(s.git, null);
  } finally {
    removeProject(dir);
  }
});

test("collectSignals reads git history unless git is disabled", () => {
  const now = new Date(2026, 5, 21, 14, 0, 0).getTime();
  const ts = Math.floor(new Date(2026, 5, 20, 14, 0, 0).getTime() / 1000);
  const dir = makeProject({
    "src/index.js": "export const x = 1;\n",
    ".git/logs/HEAD": `${reflogLine({ new: 1, ts, message: "commit (initial): hello" })}\n`,
  });
  try {
    const withGit = collectSignals(dir, { now });
    assert.equal(withGit.git.commits, 1);
    assert.equal(withGit.git.lazyShare, 0);
    assert.ok(withGit.git.lastCommitAgeDays > 0.9 && withGit.git.lastCommitAgeDays < 1.1);

    const withoutGit = collectSignals(dir, { now, git: false });
    assert.equal(withoutGit.git, null);
  } finally {
    removeProject(dir);
  }
});

test("docs are detected from extensionless README and LICENSE files", () => {
  const dir = makeProject({
    README: "hello\n",
    LICENSE: "Apache License\nVersion 2.0, January 2004\n",
    "docs/guide.md": "# Guide\n",
    CHANGELOG: "1.0.0\n",
  });
  try {
    const s = collectSignals(dir, { now: Date.now() });
    assert.deepEqual(s.docs.readme, { name: "README", lines: 1 });
    assert.equal(s.docs.license, "Apache-2.0");
    assert.equal(s.docs.changelog, true);
    assert.equal(s.docs.docsFiles, 1);
  } finally {
    removeProject(dir);
  }
});

test("giant files are flagged above 800 lines", () => {
  const dir = makeProject({
    "src/chonky.js": lines(900, "const x = 1;"),
    "src/fine.js": lines(100, "const y = 2;"),
  });
  try {
    const s = collectSignals(dir, { now: Date.now() });
    assert.deepEqual(s.giantFiles, [{ path: "src/chonky.js", lines: 900 }]);
    assert.deepEqual(s.biggest, { path: "src/chonky.js", lines: 900 });
  } finally {
    removeProject(dir);
  }
});

test("unknown binary-ish files are reported as mystery files", () => {
  const dir = makeProject({
    "data.weird": "x".repeat(400),
    "tiny.weird": "x",
    ".dotfile": "x".repeat(400),
  });
  try {
    const s = collectSignals(dir, { now: Date.now() });
    assert.deepEqual(s.mysteryFiles, [{ path: "data.weird", size: 400 }]);
  } finally {
    removeProject(dir);
  }
});

test("detectCursed recognises the classics and leaves normal files alone", () => {
  const cursed = {
    "src/final.js": "final territory",
    "src/final_final_v2.js": "final territory",
    "src/notes copy.md": "versioned by filename",
    "src/config.old": "backup artifact",
    "db/backup.sql.bak": "backup artifact",
    "src/index2.js": "numbered sibling",
    "src/Untitled-1.js": "mystery meat naming",
    "docs/draft.md": "draft energy",
    "download(1).zip": "downloaded twice",
    "src/app.js~": "backup artifact",
    "src/project_v3.ts": "draft energy",
  };
  for (const [file, reason] of Object.entries(cursed)) {
    const hit = detectCursed(file);
    assert.ok(hit, `expected ${file} to be cursed`);
    assert.equal(hit.reason, reason, `wrong reason for ${file}`);
  }
  for (const fine of ["src/app.js", "src/utils.ts", "src/finality.js", "src/template.js", "README.md", "test/app.test.ts", "src/oldest.js"]) {
    assert.equal(detectCursed(fine), null, `did not expect ${fine} to be cursed`);
  }
});

test("detectLicense recognises common licenses and falls back to custom", () => {
  assert.equal(detectLicense("MIT License\n\nCopyright..."), "MIT");
  assert.equal(detectLicense("Apache License\nVersion 2.0"), "Apache-2.0");
  assert.equal(detectLicense("GNU GENERAL PUBLIC LICENSE\nVersion 3"), "GPL");
  assert.equal(detectLicense("GNU AFFERO GENERAL PUBLIC LICENSE"), "AGPL-3.0");
  assert.equal(detectLicense("Mozilla Public License Version 2.0"), "MPL-2.0");
  assert.equal(detectLicense("This is free and unencumbered software released into the public domain. UNLICENSE"), "Unlicense");
  assert.equal(detectLicense("All rights reserved, do not look at this code"), "custom");
});

test("isTestPath spots test files and ignores lookalikes", () => {
  for (const p of ["test/app.js", "tests/unit.py", "src/__tests__/x.ts", "src/app.test.tsx", "src/foo.spec.js", "pkg/test_api.py", "api_test.go", "app/test.js", "e2e/login.ts"]) {
    assert.equal(isTestPath(p), true, `expected ${p} to be a test`);
  }
  for (const p of ["src/latest.js", "src/contest.ts", "src/testing-utils.js", "src/app.js", "specification.md"]) {
    assert.equal(isTestPath(p), false, `expected ${p} not to be a test`);
  }
});

test("collectDeps counts dependencies across ecosystems and detects frameworks", () => {
  const files = [
    {
      path: "package.json",
      name: "package.json",
      content: JSON.stringify({
        dependencies: { react: "^18", lodash: "^4" },
        devDependencies: { vitest: "^1", eslint: "^9" },
        optionalDependencies: { fsevents: "^2" },
      }),
    },
    { path: "requirements.txt", name: "requirements.txt", content: "flask==2.0\npytest>=7\n# a comment\n-r other.txt\n\nnumpy\n" },
    {
      path: "pyproject.toml",
      name: "pyproject.toml",
      content: '[project]\ndependencies = ["should-be-ignored"]\n',
    },
    {
      path: "Cargo.toml",
      name: "Cargo.toml",
      content: [
        "[package]",
        'name = "demo"',
        "",
        "[dependencies]",
        'serde = { version = "1", features = ["derive"] }',
        'tokio = "1"',
        "",
        "[dev-dependencies]",
        'pretty_assertions = "1"',
        "",
        "[target.'cfg(unix)'.dependencies]",
        'libc = "0.2"',
        "",
        "[profile.release]",
        "opt-level = 3",
      ].join("\n"),
    },
    {
      path: "go.mod",
      name: "go.mod",
      content: "module example.com/demo\n\ngo 1.22\n\nrequire (\n\tgithub.com/a/b v1.0.0\n\tgithub.com/c/d v2.0.0 // indirect\n)\n\nrequire github.com/e/f v0.1.0\n",
    },
    { path: "Gemfile", name: "Gemfile", content: 'source "https://rubygems.org"\ngem "rails", "~> 7"\ngem \'rspec\'\n' },
    {
      path: "composer.json",
      name: "composer.json",
      content: JSON.stringify({
        require: { php: ">=8.1", "monolog/monolog": "^3" },
        "require-dev": { "phpunit/phpunit": "^10" },
      }),
    },
    { path: "src/app.js", name: "app.js", content: "export {};\n" },
  ];

  const deps = collectDeps(files);
  const count = (name) => deps.ecosystems.find((e) => e.name === name)?.count;
  assert.equal(count("npm"), 5);
  assert.equal(count("pip"), 3);
  assert.equal(count("cargo"), 4);
  assert.equal(count("go"), 3);
  assert.equal(count("bundler"), 2);
  assert.equal(count("composer"), 2);
  assert.equal(deps.total, 19);
  assert.deepEqual(deps.ecosystems.map((e) => e.name), ["npm", "cargo", "go", "pip", "bundler", "composer"]);
  for (const fw of ["vitest", "pytest", "rspec", "phpunit", "go test"]) {
    assert.ok(deps.frameworks.includes(fw), `expected framework ${fw}`);
  }
});

test("pyproject.toml dependencies are counted when there is no requirements.txt", () => {
  const content = [
    "[project]",
    'name = "demo"',
    "dependencies = [",
    '  "httpx>=0.27",',
    '  "rich",',
    "]",
    'version = "1.0"',
    "",
    "[tool.poetry.group.dev.dependencies]",
    'pytest = "^8"',
    'mypy = "^1"',
    "",
    "[tool.poetry.dependencies]",
    'python = "^3.11"',
    'click = "^8"',
  ].join("\n");
  const deps = collectDeps([{ path: "pyproject.toml", name: "pyproject.toml", content }]);
  const pip = deps.ecosystems.find((e) => e.name === "pip");
  assert.equal(pip.count, 5);
  assert.ok(deps.frameworks.includes("pytest"));
});

test("a broken package.json does not crash dependency detection", () => {
  const deps = collectDeps([{ path: "package.json", name: "package.json", content: "{ not json" }]);
  assert.equal(deps.total, 0);
  assert.deepEqual(deps.ecosystems, []);
});
