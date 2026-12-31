import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Create a throwaway project directory from a { relativePath: content } map. */
export function makeProject(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vibecheck-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return dir;
}

export function removeProject(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

/** Collects writes in memory; looks enough like a stream for `main`. */
export function captureStream() {
  let data = "";
  return {
    isTTY: false,
    write(chunk) {
      data += String(chunk);
      return true;
    },
    get data() {
      return data;
    },
  };
}

export function lines(count, prefix = "line") {
  return `${Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}`).join("\n")}\n`;
}

const SHA_CHARS = "0123456789abcdef";

export function fakeSha(seed) {
  let out = "";
  for (let i = 0; i < 40; i++) out += SHA_CHARS[(seed + i) % 16];
  return out;
}

/** Build a line in git's reflog format. */
export function reflogLine({ old = 0, new: next = 1, name = "Test Human", email = "test@example.com", ts, tz = "+0000", message }) {
  return `${fakeSha(old)} ${fakeSha(next)} ${name} <${email}> ${ts} ${tz}\t${message}`;
}
