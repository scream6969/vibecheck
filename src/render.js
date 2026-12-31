/**
 * Pretty-prints the report. Handles colors, bars, wrapping, and the occasional
 * dramatic pause. Set NO_COLOR or pass --no-color to get plain text.
 */
import {
  formatAge,
  formatDuration,
  formatNumber,
  formatPercent,
  formatRatio,
  pluralize,
  wrapText,
} from "./util.js";
import { COPE_LABELS, DEBUG_LABELS, countList } from "./score.js";

const CODES = {
  pink: "38;5;212",
  violet: "38;5;141",
  cyan: "38;5;81",
  green: "38;5;84",
  yellow: "38;5;220",
  orange: "38;5;209",
  red: "38;5;203",
  dim: "38;5;244",
  gray: "38;5;250",
  white: "38;5;255",
  bold: "1",
  italic: "3",
};

/** Returns a set of color functions; when disabled they're all identity functions. */
export function createPalette(enabled) {
  const palette = {};
  for (const [name, code] of Object.entries(CODES)) {
    palette[name] = enabled ? (text) => `\u001b[${code}m${text}\u001b[0m` : (text) => String(text);
  }
  return palette;
}

export function colorForScore(score) {
  if (score >= 90) return "green";
  if (score >= 80) return "cyan";
  if (score >= 70) return "violet";
  if (score >= 60) return "yellow";
  if (score >= 45) return "orange";
  return "red";
}

export function bar(score, width, palette, colorKey) {
  const filled = Math.round((Math.min(100, Math.max(0, score)) / 100) * width);
  return palette[colorKey]("█".repeat(filled)) + palette.dim("░".repeat(width - filled));
}

function wrapColored(tokens, width, sep, colorFn) {
  const rows = [];
  let row = [];
  let length = 0;
  for (const token of tokens) {
    const addition = row.length === 0 ? token.length : sep.length + token.length;
    if (row.length > 0 && length + addition > width) {
      rows.push(row);
      row = [];
      length = 0;
    }
    length += row.length === 0 ? token.length : sep.length + token.length;
    row.push(token);
  }
  if (row.length > 0) rows.push(row);
  return rows.map((r) => r.map((t, i) => colorFn(t, i)).join(sep));
}

function todoSummary(todos) {
  if (todos.total === 0) return "zero TODOs — either done or in denial";
  return countList(todos, [
    ["TODO", "TODO"],
    ["FIXME", "FIXME"],
    ["HACK", "HACK"],
    ["XXX", "XXX"],
  ]);
}

function stackSummary(languages) {
  if (languages.length === 0) return "nothing but dust";
  const top = languages.slice(0, 4).map((l) => `${l.name} ${formatPercent(l.share)}`);
  if (languages.length > 4) top.push(`+${languages.length - 4} more`);
  return top.join(" · ");
}

function testsSummary(tests) {
  if (tests.files > 0) {
    return `${pluralize(tests.files, "file")} · ${formatNumber(tests.lines)} lines · ${formatRatio(tests.ratio, 2)} test:code ratio`;
  }
  if (tests.inlineTests > 0) return `${pluralize(tests.inlineTests, "inline #[test]", "inline #[test]s")} · rust-style`;
  return "none found";
}

/**
 * @param {{ root: string, report: object, signals: object, elapsedMs: number, version: string, palette: object }} input
 */
export function renderReport({ root, report, signals: s, elapsedMs, version, palette: p }) {
  const lines = [];
  const WIDTH = 74;
  const LABEL_W = 8;
  const blank = () => lines.push("");
  const heading = (title) => {
    blank();
    lines.push(`  ${p.bold(p.pink(title))}`);
  };

  blank();
  lines.push(`  ${p.bold(p.pink("vibecheck"))} ${p.dim(`v${version}`)} ${p.dim("·")} ${p.dim("your codebase has a vibe")}`);
  lines.push(`  ${p.gray(root)}`);

  // --- Score -----------------------------------------------------------------
  heading("VIBE SCORE");
  const scoreColor = report.color;
  lines.push(
    `  ${p.bold(p[scoreColor](String(report.score).padStart(3)))}${p.dim("/100")}  ${bar(report.score, 24, p, scoreColor)}  ${p.bold(
      p[scoreColor](`${report.grade} · ${report.title}`),
    )}`,
  );

  // --- Tags ------------------------------------------------------------------
  if (report.tags.length > 0) {
    heading("VIBE DNA");
    const rows = wrapColored(report.tags, WIDTH - 2, "  ", (tag, i) => p[i % 2 === 0 ? "cyan" : "violet"](tag));
    for (const row of rows) lines.push(`    ${row}`);
  }

  // --- Breakdown -------------------------------------------------------------
  heading("BREAKDOWN");
  for (const cat of report.categories) {
    const label = p.white(cat.label.padEnd(14));
    if (cat.excluded) {
      lines.push(`  ${label} ${p.dim("─".repeat(24))} ${p.dim("n/a")}`);
    } else {
      const ck = colorForScore(cat.score);
      lines.push(
        `  ${label} ${bar(cat.score, 24, p, ck)} ${p.bold(p[ck](String(cat.score).padStart(3)))} ${p.dim(`${Math.round(cat.weight * 100)}%`)}`,
      );
    }
    for (const detailLine of wrapText(cat.detail, WIDTH - 4)) {
      lines.push(`    ${p.dim(detailLine)}`);
    }
  }

  // --- Receipts --------------------------------------------------------------
  heading("THE RECEIPTS");
  const rows = [];
  rows.push(["Size", `${pluralize(s.fileCount, "file")} · ${formatNumber(s.totalLines)} lines · ${formatNumber(s.codeLines)} code`]);
  rows.push(["Stack", stackSummary(s.languages)]);
  if (s.biggest) rows.push(["Biggest", `${s.biggest.path} (${formatNumber(s.biggest.lines)} lines)`]);
  rows.push(["Tests", testsSummary(s.tests)]);
  rows.push(["Cope", s.cope.total > 0 ? countList(s.cope, COPE_LABELS) : "none. suspicious."]);
  rows.push(["Debug", s.debug.total > 0 ? countList(s.debug, DEBUG_LABELS) : "none left behind"]);
  rows.push(["Debt", todoSummary(s.todos)]);
  rows.push([
    "Deps",
    s.deps.total > 0
      ? `${s.deps.total} (${s.deps.ecosystems.map((e) => `${e.name} ${e.count}`).join(", ")})`
      : "0 — completely hermetic",
  ]);
  rows.push([
    "Git",
    s.git
      ? `${pluralize(s.git.commits, "commit")} · last ${formatAge(s.git.lastCommitAgeDays)} · ${formatPercent(
          s.git.nightOwlShare,
        )} night-owl · ${formatPercent(s.git.lazyShare)} lazy messages`
      : "no history found",
  ]);
  for (const [label, value] of rows) {
    const wrapped = wrapText(value, WIDTH - LABEL_W - 1);
    wrapped.forEach((part, i) => {
      const prefix = i === 0 ? p.pink(label.padEnd(LABEL_W)) : " ".repeat(LABEL_W);
      lines.push(`  ${prefix} ${p.white(part)}`);
    });
  }

  // --- Smoking guns ----------------------------------------------------------
  const guns = [];
  for (const r of s.receipts.slice(0, 4)) guns.push({ loc: `${r.path}:${r.line}`, label: r.label });
  for (const c of s.cursed.slice(0, 2)) guns.push({ loc: c.path, label: `cursed: ${c.reason}` });
  if (guns.length > 0) {
    heading("SMOKING GUNS");
    for (const gun of guns.slice(0, 5)) {
      lines.push(`  ${p.red("▸")} ${p.white(gun.loc)} ${p.dim("—")} ${p.dim(gun.label)}`);
    }
  }

  // --- Verdict ---------------------------------------------------------------
  heading("VERDICT");
  for (const verdictLine of wrapText(`"${report.verdict}"`, WIDTH)) {
    lines.push(`  ${p.italic(p.white(verdictLine))}`);
  }

  // --- Footer ----------------------------------------------------------------
  blank();
  const limitNote = s.truncated ? " (file limit hit)" : "";
  lines.push(
    `  ${p.dim(`Scanned ${pluralize(s.fileCount, "file")} in ${formatDuration(elapsedMs)}${limitNote} · --json for machines · --help for flags`)}`,
  );

  return `${lines.join("\n")}\n`;
}
