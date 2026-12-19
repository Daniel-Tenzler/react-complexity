import { scoreMetrics } from "../score.js";
import { DEFAULT_NOTE_THRESHOLDS } from "../schema.js";

export function resultFrom(filename, metrics, options, extra) {
  const scored = scoreMetrics(metrics, options.weights, options.baselines);
  return {
    file: filename,
    name: null,
    kind: "file",
    findings: [],
    metricSources: {},
    metrics,
    ...scored,
    ...extra,
  };
}

export function buildNotes(metrics, thresholds = {}) {
  const limits = { ...DEFAULT_NOTE_THRESHOLDS, ...thresholds };
  const notes = [];
  if (metrics.cognitive >= limits.cognitive) notes.push(`cognitive complexity ${metrics.cognitive}`);
  if (metrics.jsxDepth >= limits.jsxDepth) notes.push(`JSX nesting is ${metrics.jsxDepth}`);
  if (metrics.hooks >= limits.hooks) notes.push(`${metrics.hooks} hook calls`);
  if (metrics.effects >= limits.effects) notes.push(`${metrics.effects} effect hooks`);
  if (metrics.effectsWithoutDeps >= limits.effectsWithoutDeps) {
    notes.push(`${metrics.effectsWithoutDeps} effect${metrics.effectsWithoutDeps === 1 ? "" : "s"} with no dependency array`);
  }
  if (metrics.conditionals >= limits.conditionals) notes.push(`${metrics.conditionals} conditional renders`);
  if (metrics.inlineHandlers >= limits.inlineHandlers) notes.push(`${metrics.inlineHandlers} inline JSX handlers`);
  if (metrics.nestedComponents >= limits.nestedComponents) {
    notes.push(`${metrics.nestedComponents} nested component${metrics.nestedComponents === 1 ? "" : "s"}`);
  }
  if (metrics.maxFunctionLength >= limits.maxFunctionLength) {
    notes.push(`longest function is ${metrics.maxFunctionLength} lines`);
  }
  if (metrics.components >= limits.components) notes.push(`${metrics.components} components in one file`);
  if (metrics.spreads >= limits.spreads) notes.push(`${metrics.spreads} JSX prop spreads`);
  return notes;
}
