import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/analyze.js";
import { bar, colorForScore, createPalette, renderReport } from "../src/render.js";
import { stripAnsi } from "../src/util.js";
import { lines, makeProject, removeProject } from "./helpers.js";

function renderFixture(files, { color = false, elapsedMs = 12.3 } = {}) {
  const dir = makeProject(files);
  const { signals, report } = analyze(dir, { now: Date.now() });
  const output = renderReport({
    root: dir,
    report,
    signals,
    elapsedMs,
    version: "9.9.9",
    palette: createPalette(color),
  });
  return { dir, output, report, signals };
}

test("createPalette is identity when disabled and wraps ANSI when enabled", () => {
  const plain = createPalette(false);
  assert.equal(plain.pink("hi"), "hi");
  assert.equal(plain.bold("hi"), "hi");

  const fancy = createPalette(true);
  const painted = fancy.pink("hi");
  assert.notEqual(painted, "hi");
  assert.ok(painted.includes("\u001b["));
  assert.equal(stripAnsi(painted), "hi");
  assert.equal(stripAnsi(fancy.bold(fancy.cyan("x"))), "x");
});

test("bar renders the right proportion of filled and empty cells", () => {
  const palette = createPalette(false);
  assert.equal(bar(0, 10, palette, "green"), "░".repeat(10));
  assert.equal(bar(100, 10, palette, "green"), "█".repeat(10));
  assert.equal(bar(50, 10, palette, "green"), "█████░░░░░");
  assert.equal(bar(78, 20, palette, "green"), "█".repeat(16) + "░".repeat(4));
  assert.equal(bar(150, 4, palette, "green"), "████");
  assert.equal(bar(-5, 4, palette, "green"), "░░░░");
});

test("colorForScore maps score bands to the grade colors", () => {
  assert.equal(colorForScore(95), "green");
  assert.equal(colorForScore(80), "cyan");
  assert.equal(colorForScore(75), "violet");
  assert.equal(colorForScore(61), "yellow");
  assert.equal(colorForScore(50), "orange");
  assert.equal(colorForScore(10), "red");
});

test("renderReport produces a complete plain-text report", () => {
  const { dir, output } = renderFixture({
    "README.md": lines(30, "docs"),
    "src/app.js": "export const x = 1;\n",
  });
  try {
    assert.ok(!output.includes("\u001b["), "plain output must not contain ANSI codes");
    for (const expected of [
      "vibecheck",
      "v9.9.9",
      "VIBE SCORE",
      "VIBE DNA",
      "BREAKDOWN",
      "Documentation",
      "Tests",
      "Restraint",
      "Structure",
      "Commit Karma",
      "THE RECEIPTS",
      "VERDICT",
      "no git history",
      dir,
      "Scanned 2 files in 12 ms",
    ]) {
      assert.ok(output.includes(expected), `expected output to include "${expected}"`);
    }
    assert.ok(!output.includes("SMOKING GUNS"), "nothing incriminating in this fixture");
    assert.ok(output.endsWith("\n"));
  } finally {
    removeProject(dir);
  }
});

test("renderReport lists smoking guns when there is evidence", () => {
  const { dir, output } = renderFixture({
    "src/app.ts": "// TODO: fix this\nconst x: any = 1;\n",
    "old/final.js": "export const legacy = 1;\n",
  });
  try {
    assert.ok(output.includes("SMOKING GUNS"));
    assert.ok(output.includes("src/app.ts:2"));
    assert.ok(output.includes("any"));
    assert.ok(output.includes("old/final.js"));
    assert.ok(output.includes("cursed: final territory"));
    assert.ok(output.includes("TODO 1"));
  } finally {
    removeProject(dir);
  }
});

test("colored output is the same report with ANSI paint on top", () => {
  const dir = makeProject({
    "README.md": lines(40, "docs"),
    "src/index.js": "console.log('hello');\n",
  });
  try {
    const { signals, report } = analyze(dir, { now: Date.now() });
    const render = (color) =>
      renderReport({ root: dir, report, signals, elapsedMs: 12.3, version: "9.9.9", palette: createPalette(color) });
    const plain = render(false);
    const colored = render(true);
    assert.ok(!plain.includes("\u001b["));
    assert.ok(colored.includes("\u001b["));
    assert.equal(stripAnsi(colored), plain);
  } finally {
    removeProject(dir);
  }
});

test("renderReport handles an empty project without crashing", () => {
  const { dir, output } = renderFixture({});
  try {
    assert.ok(output.includes("VIBE SCORE"));
    assert.ok(output.includes("Scanned 0 files"));
    assert.ok(output.includes("nothing but dust") || output.includes("Stack"));
  } finally {
    removeProject(dir);
  }
});
