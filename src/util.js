/**
 * Tiny shared helpers. No dependencies, no drama.
 */

export function clamp(n, min = 0, max = 100) {
  return Math.min(max, Math.max(min, n));
}

export function round(n, places = 0) {
  const factor = 10 ** places;
  return Math.round(n * factor) / factor;
}

export function formatNumber(n) {
  return Number(n).toLocaleString("en-US");
}

export function formatPercent(ratio, digits = 0) {
  return `${round(ratio * 100, digits).toFixed(digits)}%`;
}

export function formatRatio(n, digits = 1) {
  return round(n, digits).toFixed(digits);
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}

/** FNV-1a. Used to pick verdicts deterministically, because randomness in tests is a lie. */
export function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pick(list, seed) {
  return list[Math.abs(seed) % list.length];
}

const ANSI_RE = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text) {
  return String(text).replace(ANSI_RE, "");
}

export function formatAge(days) {
  if (days == null || Number.isNaN(days)) return "unknown";
  if (days < 1) return "today";
  if (days < 1.5) return "1 day ago";
  if (days < 14) return `${Math.round(days)} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  const years = days / 365;
  return years < 2 ? "1 year ago" : `${round(years, 1)} years ago`;
}

export function formatDuration(ms) {
  if (ms < 1000) return `${Math.max(1, Math.round(ms))} ms`;
  return `${round(ms / 1000, 2)} s`;
}

/**
 * Greedy word wrap. Words are separated on spaces; unbreakable tokens
 * longer than `width` are left alone rather than sliced.
 */
export function wrapText(text, width) {
  const lines = [];
  let current = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}
