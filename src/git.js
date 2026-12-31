/**
 * Reads git history straight from .git/logs/HEAD. No git binary required.
 * The reflog is the only place we need, and it's a plain text file.
 */
import fs from "node:fs";
import path from "node:path";

const DAY_MS = 24 * 60 * 60 * 1000;

const LAZY_MESSAGES = new Set([
  ".", "..", "...", "fix", "fixes", "fixed", "wip", "update", "updates", "updated",
  "test", "tests", "tmp", "temp", "stuff", "changes", "change", "final", "done",
  "ok", "okay", "asdf", "idk", "misc", "more", "progress", "commit", "save",
  "saving", "push", "bugfix", "bug fix", "quick fix", "minor", "minor fix",
  "oops", "whoops", "ugh", "aaa", "sdf", "test123", "small fix", "small changes",
  "various fixes", "a", "b", "c", "x", "y", "z", "1", "2", "3",
]);

const LAZY_PATTERN = /^(fix|update|add|change|edit|remove)(ed|es|ing)?\s+(stuff|things|files?|code|bug|bugs|it|this|that)?$/;

export function normalizeMessage(message) {
  return String(message).trim().toLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ").trim();
}

export function isLazyMessage(message) {
  const normalized = normalizeMessage(message);
  if (!normalized) return true;
  if (LAZY_MESSAGES.has(normalized)) return true;
  return LAZY_PATTERN.test(normalized);
}

/** Resolve the real git dir, following a `gitdir:` pointer for worktrees/submodules. */
export function resolveGitDir(rootDir) {
  const dotGit = path.join(rootDir, ".git");
  let stat;
  try {
    stat = fs.statSync(dotGit);
  } catch {
    return null;
  }
  if (stat.isDirectory()) return dotGit;
  if (stat.isFile()) {
    try {
      const text = fs.readFileSync(dotGit, "utf8");
      const match = /^gitdir:\s*(.+)$/m.exec(text);
      if (match) return path.resolve(rootDir, match[1].trim());
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Parse `.git/logs/HEAD` reflog lines into commit entries.
 * Handles the standard format:
 *   <old-sha> <new-sha> <name> <<email>> <unix-seconds> <tz>\t<message>
 */
export function parseReflog(text) {
  const commits = [];
  const lines = String(text).split(/\r?\n/);
  for (const raw of lines) {
    if (!raw) continue;
    const tab = raw.indexOf("\t");
    if (tab < 0) continue;
    const head = raw.slice(0, tab);
    const message = raw.slice(tab + 1).trim();
    // Reflog includes checkouts, resets, clones... only actual commits count.
    if (!/^commit\b/.test(message) && !/^merge\b/.test(message)) continue;
    if (/^merge\b.*fast-forward/i.test(message)) continue;

    const match = /^(.*?)\s+(\d+)\s+([+-]\d{4})$/.exec(head);
    if (!match) continue;
    const timestamp = Number(match[2]);
    const who = /^([0-9a-f]+)\s+([0-9a-f]+)\s+(.*?)\s+<([^>]*)>$/.exec(match[1]);
    if (!who) continue;
    // "commit: fix typo" -> "fix typo"; "commit (amend): x" -> "x"; "merge feat: ..." -> "..."
    const subject = message
      .replace(/^commit(?: \([^)]*\))?:\s*/, "")
      .replace(/^merge\s+[^:]*:\s*/, "")
      .trim();
    commits.push({
      ts: timestamp,
      sha: who[2],
      author: who[3],
      email: who[4],
      message: subject || message,
    });
  }
  return commits;
}

/**
 * @param {string} rootDir
 * @param {number} [now] epoch milliseconds
 * @returns {null | { commits: number, lastCommitAgeDays: number, firstCommitAgeDays: number, nightOwlShare: number, lazyShare: number, authors: number }}
 */
export function readGitInfo(rootDir, now = Date.now()) {
  try {
    const gitDir = resolveGitDir(rootDir);
    if (!gitDir) return null;
    const logPath = path.join(gitDir, "logs", "HEAD");
    if (!fs.existsSync(logPath)) return null;
    const text = fs.readFileSync(logPath, "utf8");
    const commits = parseReflog(text);
    if (commits.length === 0) return null;

    const nowSec = Math.floor(now / 1000);
    const first = commits[0];
    const last = commits[commits.length - 1];
    const nightOwl = commits.filter((c) => {
      const hour = new Date(c.ts * 1000).getHours();
      return hour >= 0 && hour < 5;
    }).length;
    const lazy = commits.filter((c) => isLazyMessage(c.message)).length;
    const authors = new Set(commits.map((c) => c.email.toLowerCase())).size;

    return {
      commits: commits.length,
      lastCommitAgeDays: round4(Math.max(0, (nowSec - last.ts) / (DAY_MS / 1000))),
      firstCommitAgeDays: round4(Math.max(0, (nowSec - first.ts) / (DAY_MS / 1000))),
      nightOwlShare: round4(nightOwl / commits.length),
      lazyShare: round4(lazy / commits.length),
      authors,
    };
  } catch {
    return null;
  }
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}
