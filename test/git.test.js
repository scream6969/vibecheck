import test from "node:test";
import assert from "node:assert/strict";
import { parseReflog, isLazyMessage, normalizeMessage, readGitInfo, resolveGitDir } from "../src/git.js";
import { makeProject, removeProject, reflogLine } from "./helpers.js";

function localTs(year, month, day, hour, minute = 0) {
  return Math.floor(new Date(year, month - 1, day, hour, minute, 0, 0).getTime() / 1000);
}

test("parseReflog keeps commits and merges, drops checkout/reset/fast-forward noise", () => {
  const text = [
    reflogLine({ old: 0, new: 1, ts: 1700000000, message: "commit (initial): first" }),
    reflogLine({ old: 1, new: 2, ts: 1700000100, message: "commit: second" }),
    reflogLine({ old: 2, new: 2, ts: 1700000200, message: "checkout: moving from main to feat" }),
    reflogLine({ old: 2, new: 3, ts: 1700000300, message: "merge feat: Fast-forward" }),
    reflogLine({ old: 3, new: 4, ts: 1700000400, message: "merge feat: Merge made by the 'ort' strategy." }),
    reflogLine({ old: 4, new: 3, ts: 1700000500, message: "reset: moving to HEAD~1" }),
    "garbage line with no tab",
    "",
  ].join("\n");

  const commits = parseReflog(text);
  assert.deepEqual(
    commits.map((c) => c.message),
    ["first", "second", "Merge made by the 'ort' strategy."],
  );
  assert.equal(commits[0].ts, 1700000000);
  assert.equal(commits[0].email, "test@example.com");
  assert.equal(commits[0].author, "Test Human");
});

test("isLazyMessage catches the classics without flagging real messages", () => {
  for (const lazy of [".", "fix", "FIX.", "wip", "update", "asdf", "test", "oops!", "Add stuff", "fix things", "changes", ""]) {
    assert.equal(isLazyMessage(lazy), true, `expected "${lazy}" to be lazy`);
  }
  for (const fine of ["feat: add scanner", "Fix typo in README", "Add tests for parser", "initial commit", "refactor: extract bar()"]) {
    assert.equal(isLazyMessage(fine), false, `expected "${fine}" to be fine`);
  }
});

test("normalizeMessage lowercases, strips trailing punctuation, and collapses whitespace", () => {
  assert.equal(normalizeMessage("  Fix   Stuff!! "), "fix stuff");
  assert.equal(normalizeMessage("WIP..."), "wip");
});

test("resolveGitDir follows a gitdir pointer file", () => {
  const dir = makeProject({ ".git": "gitdir: ../actual-git\n", "actual-git/HEAD": "ref: refs/heads/main\n" });
  try {
    assert.equal(resolveGitDir(dir).endsWith("actual-git"), true);
  } finally {
    removeProject(dir);
  }
});

test("readGitInfo computes commits, age, night-owl share, and lazy share from the reflog", () => {
  const first = localTs(2026, 6, 1, 14);
  const last = localTs(2026, 6, 11, 2);
  const now = localTs(2026, 6, 21, 14) * 1000;
  const text = [
    reflogLine({ new: 1, ts: first, message: "commit (initial): begin" }),
    reflogLine({ new: 2, ts: first + 3600, message: "commit: add parser" }),
    reflogLine({ new: 3, ts: localTs(2026, 6, 2, 2, 15), message: "commit: wip" }),
    reflogLine({ new: 4, ts: localTs(2026, 6, 3, 3, 30), message: "commit: fix" }),
    reflogLine({ new: 5, ts: localTs(2026, 6, 4, 1, 5), message: "commit: stuff" }),
    reflogLine({ new: 6, ts: last, message: "commit: actual feature", email: "other@example.com" }),
  ].join("\n");

  const dir = makeProject({ ".git/logs/HEAD": `${text}\n` });
  try {
    const info = readGitInfo(dir, now);
    assert.equal(info.commits, 6);
    assert.equal(info.nightOwlShare, 0.6667);
    assert.equal(info.lazyShare, 0.5);
    assert.equal(info.authors, 2);
    assert.ok(Math.abs(info.lastCommitAgeDays - 10.5) < 0.01, `age was ${info.lastCommitAgeDays}`);
    assert.ok(Math.abs(info.firstCommitAgeDays - 20) < 0.01, `first age was ${info.firstCommitAgeDays}`);
  } finally {
    removeProject(dir);
  }
});

test("readGitInfo returns null when there is no git history", () => {
  const dir = makeProject({ "README.md": "# nothing to see\n" });
  try {
    assert.equal(readGitInfo(dir), null);
  } finally {
    removeProject(dir);
  }
});

test("readGitInfo returns null when .git exists but has no reflog", () => {
  const dir = makeProject({ ".git/HEAD": "ref: refs/heads/main\n" });
  try {
    assert.equal(readGitInfo(dir), null);
  } finally {
    removeProject(dir);
  }
});
