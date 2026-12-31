import { collectSignals } from "./signals.js";
import { scoreProject } from "./score.js";

/**
 * One-stop shop: scan the directory, gather evidence, hand down a verdict.
 * @param {string} rootDir
 * @param {{ git?: boolean, now?: number, scan?: object }} [options]
 */
export function analyze(rootDir, options = {}) {
  const signals = collectSignals(rootDir, options);
  const report = scoreProject(signals);
  return { signals, report };
}
