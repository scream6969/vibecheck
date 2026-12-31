/**
 * Walks a project directory and returns text files we can reasonably judge.
 * Skips the usual suspects: node_modules, build output, binaries, lockfiles.
 */
import fs from "node:fs";
import path from "node:path";

export const IGNORED_DIRS = new Set([
  "node_modules",
  "bower_components",
  "jspm_packages",
  "vendor",
  "dist",
  "build",
  "out",
  "target",
  "coverage",
  ".nyc_output",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".tox",
  ".venv",
  "venv",
  "env",
  ".next",
  ".nuxt",
  ".output",
  ".svelte-kit",
  ".astro",
  ".turbo",
  ".parcel-cache",
  ".cache",
  ".gradle",
  ".idea",
  ".vscode",
  "Pods",
  "DerivedData",
  "tmp",
  "temp",
]);

const IGNORED_FILES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "cargo.lock",
  "poetry.lock",
  "uv.lock",
  "pdm.lock",
  "composer.lock",
  "gemfile.lock",
  "go.sum",
  "flake.lock",
  "pipfile.lock",
]);

const BINARY_EXTS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "tiff", "psd", "heic", "avif",
  "woff", "woff2", "ttf", "otf", "eot",
  "mp3", "mp4", "wav", "ogg", "flac", "webm", "mov", "avi", "mkv",
  "zip", "gz", "tgz", "bz2", "xz", "7z", "rar", "tar",
  "jar", "war", "class", "exe", "dll", "so", "dylib", "bin", "dat", "wasm",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "sqlite", "sqlite3", "db", "pyc", "pyo", "o", "a", "lib", "pdb", "npy", "pkl", "pickle",
]);

const MAX_FILE_BYTES = 512 * 1024;
const MAX_FILES = 20000;
const MAX_DEPTH = 16;
const BINARY_SNIFF_BYTES = 8192;

export function shouldIgnoreFile(name) {
  const lower = name.toLowerCase();
  if (IGNORED_FILES.has(lower)) return true;
  if (lower.endsWith(".lock") || lower.endsWith(".lockb")) return true;
  if (/\.min\.(js|mjs|cjs|css)$/.test(lower)) return true;
  if (lower.endsWith(".map") || lower.endsWith(".snap")) return true;
  return false;
}

/** Extension without the dot, lowercase. Dotfiles like `.gitignore` have no extension. */
export function extensionOf(name) {
  const ext = path.extname(name);
  return ext.startsWith(".") ? ext.slice(1).toLowerCase() : "";
}

function isBinary(buffer) {
  const limit = Math.min(buffer.length, BINARY_SNIFF_BYTES);
  for (let i = 0; i < limit; i++) {
    if (buffer[i] === 0) return true;
  }
  return false;
}

export function countLines(text) {
  if (text.length === 0) return 0;
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) count++;
  }
  if (!text.endsWith("\n")) count++;
  return count;
}

/**
 * @param {string} rootDir
 * @param {{ maxFiles?: number, maxFileBytes?: number }} [options]
 */
export function scanDirectory(rootDir, options = {}) {
  const root = path.resolve(rootDir);
  const maxFiles = options.maxFiles ?? MAX_FILES;
  const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES;
  const files = [];
  const skipped = { binary: 0, large: 0 };
  let truncated = false;

  const stack = [{ abs: root, rel: "", depth: 0 }];
  while (stack.length > 0 && !truncated) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir.abs, { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    const subdirs = [];
    for (const entry of entries) {
      if (truncated) break;
      const name = entry.name;
      if (entry.isSymbolicLink()) continue;
      const rel = dir.rel ? `${dir.rel}/${name}` : name;

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(name)) continue;
        // Hidden dirs are mostly tooling noise; .github is the one worth reading.
        if (name.startsWith(".") && name !== ".github") continue;
        if (dir.depth >= MAX_DEPTH) continue;
        subdirs.push({ abs: path.join(dir.abs, name), rel, depth: dir.depth + 1 });
        continue;
      }
      if (!entry.isFile()) continue;
      if (shouldIgnoreFile(name)) continue;

      const abs = path.join(dir.abs, name);
      let size;
      try {
        size = fs.statSync(abs).size;
      } catch {
        continue;
      }
      if (size > maxFileBytes) {
        skipped.large++;
        continue;
      }
      const ext = extensionOf(name);
      if (BINARY_EXTS.has(ext)) {
        skipped.binary++;
        continue;
      }
      let buffer;
      try {
        buffer = fs.readFileSync(abs);
      } catch {
        continue;
      }
      if (isBinary(buffer)) {
        skipped.binary++;
        continue;
      }

      let content = buffer.toString("utf8");
      if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
      files.push({
        path: rel,
        name,
        ext,
        size,
        lines: countLines(content),
        content,
      });

      if (files.length >= maxFiles) {
        truncated = true;
        break;
      }
    }
    for (let i = subdirs.length - 1; i >= 0; i--) stack.push(subdirs[i]);
  }

  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { root, files, skipped, truncated };
}
