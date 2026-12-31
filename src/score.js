/**
 * The "science". Turns raw signals into a 0–100 vibe score, a grade, some tags,
 * and a verdict written by a robot that has seen too many repositories.
 *
 * The weights are arbitrary, the confidence is not.
 */
import { clamp, formatAge, formatNumber, formatPercent, formatRatio, hashString, pick, pluralize } from "./util.js";

export const WEIGHTS = {
  documentation: 0.15,
  tests: 0.2,
  restraint: 0.25,
  structure: 0.2,
  karma: 0.2,
};

export const GRADES = [
  { min: 90, grade: "S", title: "Immaculate Vibes", color: "green" },
  { min: 80, grade: "A", title: "Certified Good Vibes", color: "cyan" },
  { min: 70, grade: "B", title: "Solid Vibes", color: "violet" },
  { min: 60, grade: "C", title: "Questionable Vibes", color: "yellow" },
  { min: 45, grade: "D", title: "Fermented Vibes", color: "orange" },
  { min: 0, grade: "F", title: "Biohazard", color: "red" },
];

const COPE_LABELS = [
  ["any", "any"],
  ["tsIgnore", "@ts-ignore"],
  ["tsNocheck", "@ts-nocheck"],
  ["eslintDisable", "eslint-disable"],
  ["typeIgnore", "# type: ignore"],
  ["noqa", "# noqa"],
  ["unwrap", ".unwrap()"],
];

const DEBUG_LABELS = [
  ["consoleLog", "console.log"],
  ["debuggerStmt", "debugger"],
  ["dbg", "dbg!"],
  ["pry", "binding.pry"],
  ["breakpoint", "breakpoint()"],
];

function countList(counts, pairs) {
  const parts = [];
  for (const [key, label] of pairs) {
    if (counts[key] > 0) parts.push(`${label} ${formatNumber(counts[key])}`);
  }
  return parts.join(" · ");
}

export function gradeFor(score) {
  return GRADES.find((g) => score >= g.min) ?? GRADES[GRADES.length - 1];
}

function scoreDocs(s) {
  let score = 0;
  const readme = s.docs.readme;
  if (readme) {
    score += 40;
    if (readme.lines >= 40) score += 15;
    if (readme.lines >= 120) score += 15;
  }
  if (s.docs.license) score += 15;
  if (s.docs.contributing || s.docs.changelog) score += 5;
  if (s.docs.docsFiles > 0) score += 5;
  if (s.codeLines > 0) {
    const ratio = s.comments.ratio;
    score += ratio >= 0.05 ? 15 : ratio >= 0.02 ? 10 : ratio > 0 ? 5 : 0;
  } else {
    score += 5;
  }
  score = clamp(Math.round(score));

  const parts = [];
  parts.push(readme ? `${readme.name} (${formatNumber(readme.lines)} lines)` : "no README");
  parts.push(s.docs.license ? `${s.docs.license} license` : "no license");
  parts.push(`comments ${formatPercent(s.comments.ratio, 1)}`);
  if (s.docs.docsFiles > 0) parts.push(`${pluralize(s.docs.docsFiles, "docs page")}`);
  return { score, detail: parts.join(" · ") };
}

function scoreTests(s) {
  const t = s.tests;
  const frameworks = t.frameworks.length > 0 ? t.frameworks.join(", ") : null;

  if (s.codeLines === 0) {
    return { score: 60, detail: "No code, no bugs. Can't argue with that." };
  }
  if (t.files === 0 && t.inlineTests === 0) {
    if (s.codeLines < 80) {
      return { score: 68, detail: `Only ${formatNumber(s.codeLines)} code lines — too small to bully about tests.` };
    }
    if (frameworks) {
      return { score: 10, detail: `0 test files · ${frameworks} installed, never used (aspirational)` };
    }
    return { score: 0, detail: "0 test files · it works on your machine" };
  }
  if (t.files === 0) {
    const score = clamp(Math.round(22 + Math.min(48, t.inlineTests * 8)));
    return { score, detail: `${pluralize(t.inlineTests, "inline #[test]", "inline #[test]s")} · rust-style testing` };
  }

  const filesPts = t.files === 1 ? 20 : t.files <= 3 ? 30 : 40;
  const r = t.ratio;
  const ratioPts = r >= 0.5 ? 60 : r >= 0.25 ? 45 : r >= 0.1 ? 30 : r >= 0.03 ? 15 : 8;
  const cap = t.files === 1 ? 64 : t.files <= 3 ? 88 : 100;
  const score = clamp(Math.min(cap, filesPts + ratioPts));
  const detail = `${pluralize(t.files, "test file")} · ${formatNumber(t.lines)} test lines · ${formatRatio(r, 2)} test:code ratio`;
  return { score, detail: frameworks ? `${detail} · ${frameworks}` : detail };
}

function scoreRestraint(s) {
  if (s.codeLines === 0) return { score: 92, detail: "No code, no cope. Suspicious." };

  const kloc = Math.max(s.codeLines, 400) / 1000;
  const copePerKloc = s.cope.total / kloc;
  const debugPerKloc = s.debug.total / kloc;
  const todoPerKloc = s.todos.total / kloc;
  const copePts = Math.min(48, copePerKloc * 3.4);
  const debugPts = Math.min(24, debugPerKloc * 1.8);
  const todoPts = Math.min(14, todoPerKloc * 0.5);
  const deps = s.deps.total;
  const depsPts = deps === 0 ? 0 : deps <= 5 ? 3 : deps <= 15 ? 8 : deps <= 30 ? 14 : 20;
  const score = clamp(Math.round(100 - (copePts + debugPts + todoPts + depsPts)));

  const depsLabel =
    deps === 0 ? "0 deps" : `${pluralize(deps, "dep")} (${s.deps.ecosystems.map((e) => `${e.name} ${e.count}`).join(", ")})`;
  const detail = `${formatRatio(copePerKloc, 1)} cope/KLOC · ${formatRatio(debugPerKloc, 1)} debug/KLOC · ${pluralize(
    s.todos.total,
    "TODO",
  )} · ${depsLabel}`;
  return { score, detail };
}

function scoreStructure(s) {
  if (s.codeLines === 0) {
    return { score: 85, detail: `${pluralize(s.fileCount, "file")} · no code to judge` };
  }
  let penalty = 0;
  penalty += Math.min(45, s.cursed.length * 12);
  penalty += Math.min(30, s.giantFiles.reduce((sum, f) => sum + (f.lines > 1500 ? 16 : 8), 0));
  penalty += Math.min(18, s.mysteryFiles.length * 6);
  const score = clamp(Math.round(100 - penalty));
  const detail = `${pluralize(s.cursed.length, "cursed file")} · ${pluralize(s.giantFiles.length, "giant file")} (>800 lines) · ${pluralize(
    s.mysteryFiles.length,
    "mystery file",
  )}`;
  return { score, detail };
}

function scoreKarma(s) {
  const g = s.git;
  if (!g || g.commits === 0) {
    return { score: null, excluded: true, detail: "no git history — not mad, just disappointed" };
  }
  let score = 0;
  score += g.commits >= 50 ? 35 : g.commits >= 15 ? 28 : g.commits >= 5 ? 20 : g.commits >= 2 ? 13 : 8;
  const age = g.lastCommitAgeDays;
  score += age <= 7 ? 25 : age <= 30 ? 20 : age <= 90 ? 14 : age <= 365 ? 7 : 2;
  const night = g.nightOwlShare;
  score += night <= 0.1 ? 20 : night <= 0.25 ? 13 : night <= 0.4 ? 7 : 2;
  const lazy = g.lazyShare;
  score += lazy <= 0.05 ? 20 : lazy <= 0.15 ? 14 : lazy <= 0.3 ? 8 : 3;
  const detail = `${pluralize(g.commits, "commit")} · last ${formatAge(age)} · ${formatPercent(night)} night-owl · ${formatPercent(
    lazy,
  )} lazy messages`;
  return { score: clamp(score), detail };
}

export function collectTags(s) {
  const tags = [];
  const add = (tag) => {
    if (!tags.includes(tag)) tags.push(tag);
  };
  const copePerKloc = s.codeLines > 0 ? (s.cope.total / Math.max(s.codeLines, 400)) * 1000 : 0;

  if (s.docs.readme && s.docs.readme.lines >= 100) add("#readme-enjoyer");
  if (!s.docs.readme && s.codeLines > 0) add("#docs-desert");
  if (s.tests.files >= 2 && s.tests.ratio >= 0.5) add("#test-royalty");
  if (s.tests.files === 0 && s.tests.inlineTests === 0 && s.codeLines >= 80) add("#test-optional");
  if (copePerKloc >= 4) add("#cope-heavy");
  if (s.deps.total === 0) add("#zero-deps-zen");
  if (s.deps.total >= 25) add("#dependency-hoarder");
  if (s.codeLines > 0 && s.codeLines < 400) add("#minimalist");
  if (s.codeFiles === 1) add("#single-file-symphony");
  if (s.git && s.git.commits >= 3 && s.git.nightOwlShare >= 0.3) add("#3am-warrior");
  if (s.git && s.git.lastCommitAgeDays > 180) add("#ancient");
  if (s.git && s.git.commits >= 5 && s.git.lazyShare >= 0.2) add("#lazy-messages");
  if (s.cursed.length >= 1) add("#cursed-artifacts");
  if (s.giantFiles.length >= 1) add("#big-file-energy");
  if (s.todos.total >= 20) add("#todo-hoarder");
  if (!s.git) add("#no-git-no-glory");
  if (s.codeFiles >= 4 && s.languages.length > 0 && s.languages[0].share >= 0.8) add("#one-language-wonder");
  if (s.codeLines > 0 && s.cope.total === 0 && s.debug.total === 0 && s.cursed.length === 0 && s.todos.total === 0) {
    add("#suspiciously-clean");
  }
  return tags.slice(0, 7);
}

const VERDICTS = {
  S: [
    "Genuinely lovely. Are you okay? This level of care is suspicious.",
    "Immaculate vibes. Docs, tests, restraint — stop showing off.",
    "This is the repo people link to when they say 'write it like this'.",
    "A rare specimen. Future you just sent a thank-you note from the future.",
    "Clean, tested, documented. Somewhere, a staff engineer shed a single tear.",
  ],
  A: [
    "Certified good vibes. Nothing here would embarrass you in a code review.",
    "This codebase has its life together. Not perfect, but the kind of 'not perfect' you can ship.",
    "Strong vibes. The kind of repo you'd clone without reading the source first.",
    "Polished. The minor sins are load-bearing, but they're carrying very little.",
    "Would recommend. The vibes are clean and the receipts mostly check out.",
  ],
  B: [
    "Solid vibes. Nothing here will make a senior dev cry, but the TODOs are definitely load-bearing.",
    "It ships, it works, and nobody knows exactly why. Respect.",
    "The codebase equivalent of a clean-ish room with one drawer you never open.",
    "Reasonably chill. A few red flags, but they're the decorative kind.",
    "Good enough is a real engineering achievement. This is good enough.",
  ],
  C: [
    "Questionable vibes. It runs, and that's doing a lot of heavy lifting.",
    "The engineering equivalent of gas-station sushi: probably fine, but you're gambling.",
    "Momentum over method here. It works until someone reads it too closely.",
    "Chaotic neutral. There are good decisions in here, hiding behind several bold ones.",
    "I've seen worse. I've also seen better. This is firmly in the 'thoughts and prayers' tier.",
  ],
  D: [
    "Fermented vibes. This repo was held together by hope and one very specific Node version.",
    "The code works, allegedly. The evidence is circumstantial.",
    "This is what happens when 'just ship it' wins every argument.",
    "A bold experiment in skipping every step you'd normally not skip.",
    "Technically a codebase. Spiritually a group chat at 3am.",
  ],
  F: [
    "Biohazard. Not even the linter makes eye contact.",
    "This isn't a codebase, it's a crime scene with a package.json.",
    "I've graded crime scenes higher. At least those get cleaned up.",
    "The vibes are not immaculate. The vibes have been taken into custody.",
    "On the bright side, it can only get better. Statistically. Probably.",
  ],
};

const KICKERS = [
  {
    when: (s) => s.git && s.git.commits >= 3 && s.git.nightOwlShare >= 0.3,
    line: "A suspicious number of commits happened between midnight and 5am, which explains everything.",
  },
  {
    when: (s) => s.cursed.length >= 1,
    line: "The filenames alone tell a story, and it's a cry for help.",
  },
  {
    when: (s) => s.tests.files === 0 && s.tests.inlineTests === 0 && s.codeLines >= 80,
    line: "The test suite is 'it works on my machine', and the machine is tired.",
  },
  {
    when: (s) => s.codeLines > 0 && (s.cope.total / Math.max(s.codeLines, 400)) * 1000 >= 4,
    line: "The type system has been politely asked to leave.",
  },
  {
    when: (s) => s.git && s.git.commits >= 5 && s.git.lazyShare >= 0.2,
    line: "The commit history reads like a series of small panics.",
  },
  {
    when: (s) => s.giantFiles.length >= 1,
    line: "One file is doing most of the heavy lifting, emotionally and structurally.",
  },
  {
    when: (s) => s.todos.total >= 15,
    line: "There are enough TODOs in here to qualify as a roadmap.",
  },
  {
    when: (s) => s.deps.total >= 25,
    line: "The dependency tree has its own gravity at this point.",
  },
  {
    when: (s) => !s.git,
    line: "No git history, so I'm grading purely on vibes and the evidence.",
  },
  {
    when: (s) => s.docs.readme && s.docs.readme.lines >= 120,
    line: "The README is longer than some of the modules, and honestly? Respect.",
  },
];

export function buildVerdict(s, grade, seed) {
  const base = pick(VERDICTS[grade], seed);
  const kickers = KICKERS.filter((k) => k.when(s));
  if (kickers.length === 0) return base;
  return `${base} ${pick(kickers, seed + 1).line}`;
}

/**
 * @param {ReturnType<import("./signals.js").collectSignals>} signals
 */
export function scoreProject(signals) {
  const s = signals;
  const seed = hashString(s.root.toLowerCase());

  const docs = scoreDocs(s);
  const tests = scoreTests(s);
  const restraint = scoreRestraint(s);
  const structure = scoreStructure(s);
  const karma = scoreKarma(s);

  const scored = [
    { key: "documentation", label: "Documentation", weight: WEIGHTS.documentation, ...docs },
    { key: "tests", label: "Tests", weight: WEIGHTS.tests, ...tests },
    { key: "restraint", label: "Restraint", weight: WEIGHTS.restraint, ...restraint },
    { key: "structure", label: "Structure", weight: WEIGHTS.structure, ...structure },
    { key: "karma", label: "Commit Karma", weight: WEIGHTS.karma, ...karma },
  ];

  const categories = [];
  let weightedSum = 0;
  let appliedWeightTotal = 0;
  for (const cat of scored) {
    const excluded = Boolean(cat.excluded);
    const appliedWeight = excluded ? 0 : cat.weight;
    appliedWeightTotal += appliedWeight;
    if (!excluded) weightedSum += cat.score * appliedWeight;
    categories.push({
      key: cat.key,
      label: cat.label,
      score: excluded ? null : cat.score,
      weight: cat.weight,
      appliedWeight,
      excluded,
      detail: cat.detail,
    });
  }

  const finalScore = appliedWeightTotal > 0 ? Math.round(weightedSum / appliedWeightTotal) : 50;
  const gradeInfo = gradeFor(finalScore);
  const tags = collectTags(s);
  const verdict = buildVerdict(s, gradeInfo.grade, seed);

  return {
    score: finalScore,
    grade: gradeInfo.grade,
    title: gradeInfo.title,
    color: gradeInfo.color,
    tags,
    verdict,
    categories,
  };
}

export { COPE_LABELS, DEBUG_LABELS, countList };
