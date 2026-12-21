import { round } from "../model/score.js";
import { canonical, entryKey } from "./paths.js";
import { validateBaseline } from "./validate.js";

export function compareBaseline(baseline, current, tolerance = 0) {
  assertComparable(baseline, current, tolerance);
  const previous = new Map(baseline.entries.map((item) => [entryKey(item), item]));
  const changes = [];
  const summary = { new: 0, worsened: 0, improved: 0, removed: 0, unchanged: 0, regressions: 0 };
  for (const entry of current.entries) recordCurrent(entry, previous, changes, summary, tolerance);
  for (const entry of previous.values()) recordRemoved(entry, changes, summary);
  changes.sort(bySeverity);
  return { tolerance, summary, changes };
}

function assertComparable(baseline, current, tolerance) {
  validateBaseline(baseline);
  validateBaseline(current);
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error("baselineTolerance must be a non-negative finite number.");
  if (!sameValue(baseline.tool, current.tool)) {
    throw new Error("Baseline analyzer version differs. Review the tool upgrade and regenerate the baseline.");
  }
  const changed = changedSettings(baseline.settings, current.settings);
  if (changed.length) {
    throw new Error(`Baseline settings differ: ${changed.join(", ")}. Use the same scoring/scan settings or regenerate the baseline.`);
  }
}

function sameValue(left, right) {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}

function changedSettings(before, after) {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names].filter((name) => !sameValue(before[name], after[name]));
}

function recordCurrent(entry, previous, changes, summary, tolerance) {
  const before = previous.get(entryKey(entry));
  previous.delete(entryKey(entry));
  const delta = round(entry.score - (before?.score ?? 0));
  const status = changeStatus(before, delta);
  summary[status] += 1;
  if (status === "unchanged") return;
  const regression = delta > tolerance;
  if (regression) summary.regressions += 1;
  changes.push({ ...entry, status, previousScore: before?.score ?? null, currentScore: entry.score, delta, regression });
}

function recordRemoved(entry, changes, summary) {
  summary.removed += 1;
  changes.push({
    ...entry,
    status: "removed",
    previousScore: entry.score,
    currentScore: null,
    delta: round(-entry.score),
    regression: false,
  });
}

function changeStatus(before, delta) {
  if (!before) return "new";
  if (delta > 0) return "worsened";
  if (delta < 0) return "improved";
  return "unchanged";
}

function bySeverity(a, b) {
  return Number(b.regression) - Number(a.regression) || b.delta - a.delta || entryKey(a).localeCompare(entryKey(b));
}
