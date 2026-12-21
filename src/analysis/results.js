import { scoreMetrics } from "../model/score.js";
import { DEFAULT_NOTE_THRESHOLDS } from "../model/index.js";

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

export function buildNotes(metrics, thresholds = {}, details = {}) {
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
  if (metrics.components >= limits.components) notes.push(componentFileNote(metrics.components, details.componentNames));
  if (metrics.spreads >= limits.spreads) notes.push(`${metrics.spreads} JSX prop spreads`);
  return notes;
}

export function componentFileNote(count, names) {
  const listed = names?.length ? `: ${names.join(", ")}` : "";
  return `${count} components in one file${listed}`;
}

export function sharedComponentNote(component, components, thresholds = {}) {
  const limit = { ...DEFAULT_NOTE_THRESHOLDS, ...thresholds }.components;
  if (!component || components.length < limit) return null;
  const others = components.filter((item) => item.node !== component.node).map((item) => item.name);
  return others.length ? `shares this file with ${others.join(", ")}` : null;
}

export function componentShareFindings(components, thresholds = {}) {
  const limit = { ...DEFAULT_NOTE_THRESHOLDS, ...thresholds }.components;
  if (components.length < limit) return [];
  return components.flatMap((component) => {
    if (!component.node?.loc) return [];
    const others = components.filter((item) => item.node !== component.node).map((item) => item.name);
    if (!others.length) return [];
    const { start, end } = component.node.loc;
    return [{
      metric: "components",
      message: `Component ${component.name} shares this file with ${others.join(", ")}`,
      location: {
        start: { line: start.line, column: start.column + 1 },
        end: { line: end.line, column: end.column + 1 },
      },
      suggestion: "Consider giving each component its own file. Several components in one module are harder to understand than the same components split apart.",
    }];
  });
}
