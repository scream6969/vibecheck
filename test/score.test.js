import test from "node:test";
import assert from "node:assert/strict";
import { WEIGHTS, gradeFor, collectTags, scoreProject, buildVerdict } from "../src/score.js";

function baseSignals(overrides = {}) {
  const base = {
    root: "C:/fake/project",
    fileCount: 10,
    totalLines: 1400,
    codeLines: 1000,
    codeFiles: 8,
    sourceFiles: 7,
    commentLines: 40,
    comments: { lines: 40, ratio: 0.04 },
    languages: [{ name: "JavaScript", files: 8, lines: 1000, share: 1 }],
    docs: {
      readme: { name: "README.md", lines: 60 },
      license: "MIT",
      changelog: false,
      contributing: false,
      docsFiles: 0,
    },
    tests: { files: 3, lines: 400, ratio: 0.4, frameworks: ["vitest"], inlineTests: 0 },
    cope: { total: 0, any: 0, tsIgnore: 0, tsNocheck: 0, eslintDisable: 0, typeIgnore: 0, noqa: 0, unwrap: 0 },
    debug: { total: 0, consoleLog: 0, debuggerStmt: 0, dbg: 0, pry: 0, breakpoint: 0 },
    todos: { total: 0, TODO: 0, FIXME: 0, HACK: 0, XXX: 0 },
    deps: { total: 0, ecosystems: [] },
    cursed: [],
    giantFiles: [],
    mysteryFiles: [],
    receipts: [],
    biggest: { path: "src/index.js", lines: 200 },
    git: { commits: 20, lastCommitAgeDays: 3, firstCommitAgeDays: 100, nightOwlShare: 0.05, lazyShare: 0.05, authors: 1 },
    skipped: { binary: 0, large: 0 },
    truncated: false,
  };
  return { ...base, ...overrides };
}

const categoryByKey = (report, key) => report.categories.find((c) => c.key === key);

test("weights add up to a whole vibe", () => {
  const sum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `weights summed to ${sum}`);
});

test("grade boundaries are where we think they are", () => {
  assert.equal(gradeFor(100).grade, "S");
  assert.equal(gradeFor(90).grade, "S");
  assert.equal(gradeFor(89).grade, "A");
  assert.equal(gradeFor(80).grade, "A");
  assert.equal(gradeFor(79).grade, "B");
  assert.equal(gradeFor(70).grade, "B");
  assert.equal(gradeFor(69).grade, "C");
  assert.equal(gradeFor(60).grade, "C");
  assert.equal(gradeFor(59).grade, "D");
  assert.equal(gradeFor(45).grade, "D");
  assert.equal(gradeFor(44).grade, "F");
  assert.equal(gradeFor(0).grade, "F");
});

test("a solid project with history scores 91 and an S", () => {
  const report = scoreProject(baseSignals());
  assert.equal(categoryByKey(report, "documentation").score, 80);
  assert.equal(categoryByKey(report, "tests").score, 75);
  assert.equal(categoryByKey(report, "restraint").score, 100);
  assert.equal(categoryByKey(report, "structure").score, 100);
  assert.equal(categoryByKey(report, "karma").score, 93);
  // 80*.15 + 75*.2 + 100*.25 + 100*.2 + 93*.2 = 90.6
  assert.equal(report.score, 91);
  assert.equal(report.grade, "S");
  assert.equal(report.title, "Immaculate Vibes");
  assert.equal(report.color, "green");
  assert.equal(typeof report.verdict, "string");
  assert.ok(report.verdict.length > 20);
});

test("karma is excluded and weights are renormalised when there is no git history", () => {
  const report = scoreProject(baseSignals({ git: null }));
  const karma = categoryByKey(report, "karma");
  assert.equal(karma.excluded, true);
  assert.equal(karma.score, null);
  assert.equal(karma.appliedWeight, 0);
  // (12 + 15 + 25 + 20) / 0.8 = 90
  assert.equal(report.score, 90);
  assert.equal(report.grade, "S");
  assert.ok(report.tags.includes("#no-git-no-glory"));
  assert.ok(report.verdict.includes("No git history"));
});

test("zero-tests projects get roasted and tagged", () => {
  const report = scoreProject(
    baseSignals({ tests: { files: 0, lines: 0, ratio: 0, frameworks: [], inlineTests: 0 } }),
  );
  assert.equal(categoryByKey(report, "tests").score, 0);
  assert.ok(report.tags.includes("#test-optional"));
  assert.ok(report.verdict.includes("it works on my machine"));
  assert.ok(report.score < 90);
});

test("a configured-but-unused test framework earns a participation point", () => {
  const report = scoreProject(
    baseSignals({ tests: { files: 0, lines: 0, ratio: 0, frameworks: ["vitest"], inlineTests: 0 } }),
  );
  assert.equal(categoryByKey(report, "tests").score, 10);
  assert.match(categoryByKey(report, "tests").detail, /aspirational/);
});

test("tiny projects are not bullied about missing tests", () => {
  const report = scoreProject(
    baseSignals({
      codeLines: 40,
      codeFiles: 1,
      sourceFiles: 1,
      fileCount: 3,
      tests: { files: 0, lines: 0, ratio: 0, frameworks: [], inlineTests: 0 },
      docs: { readme: null, license: null, changelog: false, contributing: false, docsFiles: 0 },
    }),
  );
  assert.equal(categoryByKey(report, "tests").score, 68);
  assert.match(categoryByKey(report, "tests").detail, /too small/);
  assert.ok(report.tags.includes("#minimalist"));
  assert.ok(report.tags.includes("#single-file-symphony"));
  assert.ok(report.tags.includes("#docs-desert"));
});

test("cursed files, giant files, and mystery files all hurt structure", () => {
  const report = scoreProject(
    baseSignals({
      cursed: [
        { path: "a/final.js", reason: "final territory" },
        { path: "a/index2.js", reason: "numbered sibling" },
      ],
      giantFiles: [{ path: "src/big.js", lines: 1600 }],
      mysteryFiles: [{ path: "data.weird", size: 400 }],
    }),
  );
  // 2 cursed = 24, one 1500+ line giant = 16, one mystery = 6 -> 100 - 46 = 54
  assert.equal(categoryByKey(report, "structure").score, 54);
  const tags = collectTags(baseSignals({ cursed: [{ path: "x", reason: "final territory" }] }));
  assert.ok(tags.includes("#cursed-artifacts"));
});

test("cope, debug residue, debt, and dependencies all chip away at restraint", () => {
  const report = scoreProject(
    baseSignals({
      codeLines: 1000,
      cope: { total: 10, any: 10, tsIgnore: 0, tsNocheck: 0, eslintDisable: 0, typeIgnore: 0, noqa: 0, unwrap: 0 },
      debug: { total: 5, consoleLog: 5, debuggerStmt: 0, dbg: 0, pry: 0, breakpoint: 0 },
      todos: { total: 20, TODO: 20, FIXME: 0, HACK: 0, XXX: 0 },
      deps: { total: 8, ecosystems: [{ name: "npm", count: 8 }] },
    }),
  );
  const restraint = categoryByKey(report, "restraint");
  // cope: min(48, 10*3.4)=34, debug: 5*1.8=9, debt: 20*.5=10, deps 8 -> 8. Total penalty 61.
  assert.equal(restraint.score, 39);
  assert.match(restraint.detail, /10\.0 cope\/KLOC/);
  assert.match(restraint.detail, /8 deps \(npm 8\)/);
  const tags = collectTags(
    baseSignals({
      cope: { total: 10, any: 10, tsIgnore: 0, tsNocheck: 0, eslintDisable: 0, typeIgnore: 0, noqa: 0, unwrap: 0 },
    }),
  );
  assert.ok(tags.includes("#cope-heavy"));
  assert.ok(tags.includes("#todo-hoarder") === false);
});

test("small projects use a 400-line floor so one console.log is not a war crime", () => {
  const report = scoreProject(
    baseSignals({
      codeLines: 100,
      debug: { total: 1, consoleLog: 1, debuggerStmt: 0, dbg: 0, pry: 0, breakpoint: 0 },
    }),
  );
  // kloc = 0.4, 1/0.4 = 2.5 debug/KLOC * 1.8 = 4.5 -> 96
  assert.equal(categoryByKey(report, "restraint").score, 96);
});

test("commit karma rewards volume, recency, and clean messages, and punishes chaos", () => {
  const messy = scoreProject(
    baseSignals({
      git: { commits: 6, lastCommitAgeDays: 400, firstCommitAgeDays: 900, nightOwlShare: 0.5, lazyShare: 0.6, authors: 3 },
    }),
  );
  // volume 20 + age 2 + night 2 + lazy 3 = 27
  assert.equal(categoryByKey(messy, "karma").score, 27);
  assert.ok(messy.tags.includes("#3am-warrior"));
  assert.ok(messy.tags.includes("#ancient"));
  assert.ok(messy.tags.includes("#lazy-messages"));

  const shiny = scoreProject(
    baseSignals({
      git: { commits: 60, lastCommitAgeDays: 1, firstCommitAgeDays: 200, nightOwlShare: 0.02, lazyShare: 0.01, authors: 2 },
    }),
  );
  assert.equal(categoryByKey(shiny, "karma").score, 100);

  const single = scoreProject(
    baseSignals({
      git: { commits: 1, lastCommitAgeDays: 0, firstCommitAgeDays: 0, nightOwlShare: 0, lazyShare: 0, authors: 1 },
    }),
  );
  // volume 8 + age 25 + night 20 + lazy 20 = 73
  assert.equal(categoryByKey(single, "karma").score, 73);
});

test("documentation scoring follows README length, license, extras, and comments", () => {
  const empty = scoreProject(
    baseSignals({ docs: { readme: null, license: null, changelog: false, contributing: false, docsFiles: 0 } }),
  );
  // no README/license -> only comment ratio (4% -> 10)
  assert.equal(categoryByKey(empty, "documentation").score, 10);
  assert.match(categoryByKey(empty, "documentation").detail, /no README/);

  const deluxe = scoreProject(
    baseSignals({
      comments: { lines: 80, ratio: 0.08 },
      docs: { readme: { name: "README.md", lines: 150 }, license: "MIT", changelog: true, contributing: true, docsFiles: 2 },
    }),
  );
  // 40 + 15 + 15 + 15 + 5 + 5 + 15 = 110 -> clamped to 100
  assert.equal(categoryByKey(deluxe, "documentation").score, 100);
  assert.ok(deluxe.tags.includes("#readme-enjoyer"));
});

test("collectTags surfaces the expected vibes", () => {
  const tags = collectTags(
    baseSignals({
      tests: { files: 4, lines: 700, ratio: 0.7, frameworks: ["vitest"], inlineTests: 0 },
      deps: { total: 0, ecosystems: [] },
      languages: [
        { name: "JavaScript", files: 10, lines: 1000, share: 0.95 },
        { name: "CSS", files: 1, lines: 50, share: 0.05 },
      ],
      git: { commits: 30, lastCommitAgeDays: 0.5, firstCommitAgeDays: 30, nightOwlShare: 0.4, lazyShare: 0, authors: 1 },
    }),
  );
  for (const tag of ["#test-royalty", "#zero-deps-zen", "#one-language-wonder", "#3am-warrior", "#suspiciously-clean"]) {
    assert.ok(tags.includes(tag), `expected ${tag} in ${tags.join(" ")}`);
  }
  assert.ok(tags.length <= 7);

  const hoarder = collectTags(
    baseSignals({
      deps: { total: 40, ecosystems: [{ name: "npm", count: 40 }] },
      todos: { total: 25, TODO: 25, FIXME: 0, HACK: 0, XXX: 0 },
    }),
  );
  assert.ok(hoarder.includes("#dependency-hoarder"));
  assert.ok(hoarder.includes("#todo-hoarder"));
});

test("verdicts are deterministic for the same root, and different roots get variety", () => {
  const a = scoreProject(baseSignals({ root: "c:/one" }));
  const b = scoreProject(baseSignals({ root: "c:/one" }));
  assert.equal(a.verdict, b.verdict);

  const verdicts = new Set();
  for (let i = 0; i < 30; i++) verdicts.add(scoreProject(baseSignals({ root: `c:/project-${i}` })).verdict);
  assert.ok(verdicts.size > 1, "expected some variety across project paths");
});

test("a pristine project gets a kicker about its suspiciously clean nature", () => {
  const verdict = buildVerdict(baseSignals({ codeLines: 0, cope: { total: 0 } }), "S", 12345);
  assert.equal(typeof verdict, "string");
  assert.ok(verdict.length > 0);
});

test("rust inline tests get credit without needing test files", () => {
  const report = scoreProject(
    baseSignals({ tests: { files: 0, lines: 0, ratio: 0, frameworks: ["cargo test"], inlineTests: 4 } }),
  );
  // 22 + min(48, 32) = 54
  assert.equal(categoryByKey(report, "tests").score, 54);
  assert.match(categoryByKey(report, "tests").detail, /inline/);
});

test("a docs-only project still gets a sensible report", () => {
  const report = scoreProject(
    baseSignals({
      codeLines: 0,
      codeFiles: 0,
      sourceFiles: 0,
      fileCount: 2,
      totalLines: 80,
      docs: { readme: { name: "README.md", lines: 80 }, license: null, changelog: false, contributing: false, docsFiles: 0 },
      tests: { files: 0, lines: 0, ratio: 0, frameworks: [], inlineTests: 0 },
      languages: [{ name: "Markdown", files: 2, lines: 80, share: 1 }],
    }),
  );
  // README (55) + docs-only participation ribbon (5)
  assert.equal(categoryByKey(report, "documentation").score, 60);
  assert.equal(categoryByKey(report, "tests").score, 60);
  assert.equal(categoryByKey(report, "restraint").score, 92);
  assert.equal(categoryByKey(report, "structure").score, 85);
  assert.ok(Number.isInteger(report.score));
  assert.ok(report.score >= 0 && report.score <= 100);
});
