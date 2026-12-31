import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { main, parseArgs, decideColor, helpText, VERSION } from "../src/cli.js";
import { captureStream, lines, makeProject, reflogLine, removeProject } from "./helpers.js";

test("parseArgs handles flags and a positional path", () => {
  const { options, errors } = parseArgs(["src", "--json", "--no-git", "--fail-under=70", "--color"]);
  assert.deepEqual(errors, []);
  assert.equal(options.path, "src");
  assert.equal(options.json, true);
  assert.equal(options.git, false);
  assert.equal(options.failUnder, 70);
  assert.equal(options.color, true);
});

test("parseArgs lets later color flags win and accepts --fail-under with a space", () => {
  const { options, errors } = parseArgs(["--color", "--no-color", "--fail-under", "55"]);
  assert.deepEqual(errors, []);
  assert.equal(options.color, false);
  assert.equal(options.failUnder, 55);
  assert.equal(options.path, null);
});

test("parseArgs treats everything after -- as positional", () => {
  const { options, errors } = parseArgs(["--json", "--", "--weird-name"]);
  assert.deepEqual(errors, []);
  assert.equal(options.path, "--weird-name");
  assert.equal(options.json, true);
});

test("parseArgs reports bad input instead of guessing", () => {
  assert.match(parseArgs(["--nope"]).errors[0], /Unknown option: --nope/);
  assert.match(parseArgs(["a", "b"]).errors[0], /Unexpected argument: b/);
  assert.ok(parseArgs(["--fail-under"]).errors.length > 0);
  assert.match(parseArgs(["--fail-under", "abc"]).errors[0], /between 0 and 100/);
  assert.match(parseArgs(["--fail-under", "101"]).errors[0], /between 0 and 100/);
  assert.match(parseArgs(["--fail-under", "-3"]).errors[0], /between 0 and 100/);
  assert.match(parseArgs(["--fail-under="]).errors[0], /needs a number/);
});

test("help and version exit cleanly", async () => {
  const helpOut = captureStream();
  assert.equal(await main(["--help"], { stdout: helpOut, stderr: captureStream() }), 0);
  assert.equal(helpOut.data, helpText());
  assert.match(helpOut.data, /Usage/);
  assert.match(helpOut.data, /--fail-under/);

  const versionOut = captureStream();
  assert.equal(await main(["-v"], { stdout: versionOut, stderr: captureStream() }), 0);
  assert.equal(versionOut.data, `${VERSION}\n`);
});

test("unknown options, missing paths, and files exit with code 2", async () => {
  const dir = makeProject({ "file.txt": "just a file\n" });
  try {
    const stderr = captureStream();
    assert.equal(await main(["--wat"], { stdout: captureStream(), stderr }), 2);
    assert.match(stderr.data, /Unknown option: --wat/);
    assert.match(stderr.data, /--help/);

    const missingErr = captureStream();
    assert.equal(await main([path.join(dir, "nope")], { stdout: captureStream(), stderr: missingErr }), 2);
    assert.match(missingErr.data, /no such path/);

    const fileErr = captureStream();
    assert.equal(await main([path.join(dir, "file.txt")], { stdout: captureStream(), stderr: fileErr }), 2);
    assert.match(fileErr.data, /not a directory/);
  } finally {
    removeProject(dir);
  }
});

test("--json prints a machine-readable report", async () => {
  const dir = makeProject({
    "README.md": lines(120, "docs"),
    "src/index.js": "export const x = 1;\n",
  });
  try {
    const stdout = captureStream();
    const stderr = captureStream();
    const code = await main([dir, "--json"], { stdout, stderr, now: Date.now() });
    assert.equal(code, 0);
    assert.equal(stderr.data, "");
    const json = JSON.parse(stdout.data);
    assert.equal(json.tool, "vibecheck");
    assert.equal(json.version, VERSION);
    assert.equal(json.root, dir);
    assert.equal(typeof json.score, "number");
    assert.ok(["S", "A", "B", "C", "D", "F"].includes(json.grade));
    assert.equal(json.categories.length, 5);
    assert.equal(json.stats.files, 2);
    assert.equal(json.stats.git, null);
    assert.equal(json.stats.docs.readme.lines, 120);
    assert.ok(Array.isArray(json.tags));
    assert.equal(typeof json.verdict, "string");
  } finally {
    removeProject(dir);
  }
});

test("--fail-under gates the exit code in both human and JSON modes", async () => {
  const dir = makeProject({ "notes.md": "hi\n" });
  try {
    const human = captureStream();
    assert.equal(await main([dir, "--fail-under", "100"], { stdout: human, stderr: captureStream() }), 1);
    assert.match(human.data, /below --fail-under 100/);
    assert.ok(!human.data.includes("\u001b["), "piped stdout should stay plain");

    assert.equal(await main([dir, "--fail-under", "10"], { stdout: captureStream(), stderr: captureStream() }), 0);

    const jsonOut = captureStream();
    assert.equal(await main([dir, "--json", "--fail-under", "100"], { stdout: jsonOut, stderr: captureStream() }), 1);
    const json = JSON.parse(jsonOut.data);
    assert.ok(json.score < 100);
    assert.equal(JSON.stringify(json).includes("fail-under"), false);
  } finally {
    removeProject(dir);
  }
});

test("colors are opt-in when piped and can be forced or disabled", async () => {
  const dir = makeProject({ "README.md": lines(10, "docs"), "src/a.js": "export const a = 1;\n" });
  try {
    const plain = captureStream();
    assert.equal(await main([dir], { stdout: plain, stderr: captureStream() }), 0);
    assert.ok(!plain.data.includes("\u001b["));

    const forced = captureStream();
    assert.equal(await main([dir, "--color"], { stdout: forced, stderr: captureStream() }), 0);
    assert.ok(forced.data.includes("\u001b["));

    const disabled = captureStream();
    assert.equal(await main([dir, "--color", "--no-color"], { stdout: disabled, stderr: captureStream() }), 0);
    assert.ok(!disabled.data.includes("\u001b["));
  } finally {
    removeProject(dir);
  }
});

test("git history is included by default and skipped with --no-git", async () => {
  const now = new Date(2026, 5, 21, 14, 0, 0).getTime();
  const ts = Math.floor(new Date(2026, 5, 20, 14, 0, 0).getTime() / 1000);
  const dir = makeProject({
    "README.md": lines(10, "docs"),
    "src/a.js": "export const a = 1;\n",
    ".git/logs/HEAD": `${reflogLine({ new: 1, ts, message: "commit (initial): hello" })}\n`,
  });
  try {
    const withGit = captureStream();
    await main([dir, "--json"], { stdout: withGit, stderr: captureStream(), now });
    const jsonWith = JSON.parse(withGit.data);
    assert.equal(jsonWith.stats.git.commits, 1);
    assert.ok(jsonWith.categories.find((c) => c.key === "karma").score !== null);

    const withoutGit = captureStream();
    await main([dir, "--json", "--no-git"], { stdout: withoutGit, stderr: captureStream(), now });
    const jsonWithout = JSON.parse(withoutGit.data);
    assert.equal(jsonWithout.stats.git, null);
    assert.equal(jsonWithout.categories.find((c) => c.key === "karma").excluded, true);
  } finally {
    removeProject(dir);
  }
});

test("decideColor respects explicit flags, NO_COLOR, FORCE_COLOR, and TTY", () => {
  const tty = { isTTY: true };
  const piped = { isTTY: false };
  assert.equal(decideColor(null, piped, {}), false);
  assert.equal(decideColor(null, tty, {}), true);
  assert.equal(decideColor(null, tty, { NO_COLOR: "1" }), false);
  assert.equal(decideColor(null, piped, { FORCE_COLOR: "1" }), true);
  assert.equal(decideColor(null, piped, { FORCE_COLOR: "0" }), false);
  assert.equal(decideColor(true, piped, { NO_COLOR: "1" }), true);
  assert.equal(decideColor(false, tty, { FORCE_COLOR: "1" }), false);
});
