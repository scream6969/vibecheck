import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scanDirectory, countLines, extensionOf, shouldIgnoreFile } from "../src/scan.js";
import { makeProject, removeProject } from "./helpers.js";

test("scanDirectory reads text files and skips the usual noise", () => {
  const dir = makeProject({
    "README.md": "# Hello\n",
    "src/app.js": "export const x = 1;\n",
    "node_modules/pkg/index.js": "module.exports = 1;\n",
    "dist/bundle.js": "console.log('built');\n",
    "package-lock.json": "{}",
    "styles.min.css": "body{color:red}",
    "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]),
    ".github/workflows/ci.yml": "name: CI\n",
    ".hidden/secret.js": "nope\n",
  });
  try {
    const result = scanDirectory(dir);
    assert.deepEqual(
      result.files.map((f) => f.path),
      [".github/workflows/ci.yml", "README.md", "src/app.js"],
    );
    assert.equal(result.truncated, false);
    const app = result.files.find((f) => f.path === "src/app.js");
    assert.equal(app.ext, "js");
    assert.equal(app.lines, 1);
    assert.equal(result.skipped.binary, 1);
  } finally {
    removeProject(dir);
  }
});

test("scanDirectory skips binary content even with a text extension", () => {
  const dir = makeProject({
    "src/weird.js": Buffer.from([0x63, 0x6f, 0x6e, 0x73, 0x74, 0x00, 0x01, 0x02]),
    "src/ok.js": "export const ok = true;\n",
  });
  try {
    const result = scanDirectory(dir);
    assert.deepEqual(result.files.map((f) => f.path), ["src/ok.js"]);
    assert.equal(result.skipped.binary, 1);
  } finally {
    removeProject(dir);
  }
});

test("scanDirectory respects maxFileBytes and reports skipped large files", () => {
  const dir = makeProject({ "big.txt": "a".repeat(2048), "small.txt": "ok\n" });
  try {
    const result = scanDirectory(dir, { maxFileBytes: 500 });
    assert.deepEqual(result.files.map((f) => f.path), ["small.txt"]);
    assert.equal(result.skipped.large, 1);
  } finally {
    removeProject(dir);
  }
});

test("scanDirectory truncates at maxFiles and flags it", () => {
  const dir = makeProject({ "a.js": "1\n", "b.js": "2\n", "c.js": "3\n" });
  try {
    const result = scanDirectory(dir, { maxFiles: 2 });
    assert.equal(result.files.length, 2);
    assert.equal(result.truncated, true);
  } finally {
    removeProject(dir);
  }
});

test("scanDirectory works on an empty directory", () => {
  const dir = makeProject({});
  try {
    const result = scanDirectory(dir);
    assert.deepEqual(result.files, []);
    assert.equal(result.truncated, false);
  } finally {
    removeProject(dir);
  }
});

test("countLines handles empty, trailing newline, and CRLF", () => {
  assert.equal(countLines(""), 0);
  assert.equal(countLines("one"), 1);
  assert.equal(countLines("one\n"), 1);
  assert.equal(countLines("one\ntwo"), 2);
  assert.equal(countLines("one\ntwo\n"), 2);
  assert.equal(countLines("one\r\ntwo\r\n"), 2);
});

test("extensionOf handles dotfiles and casing", () => {
  assert.equal(extensionOf(".gitignore"), "");
  assert.equal(extensionOf("index.TS"), "ts");
  assert.equal(extensionOf("archive.tar.gz"), "gz");
  assert.equal(extensionOf("Makefile"), "");
});

test("shouldIgnoreFile flags lockfiles and minified output", () => {
  assert.equal(shouldIgnoreFile("package-lock.json"), true);
  assert.equal(shouldIgnoreFile("yarn.lock"), true);
  assert.equal(shouldIgnoreFile("app.min.js"), true);
  assert.equal(shouldIgnoreFile("app.js.map"), true);
  assert.equal(shouldIgnoreFile("__snapshots__/x.snap"), true);
  assert.equal(shouldIgnoreFile("app.js"), false);
  assert.equal(shouldIgnoreFile("README.md"), false);
});
