import { DEFAULT_NOTE_THRESHOLDS } from "../../model/index.js";

export function limit(state, metric) {
  return state.options.noteThresholds?.[metric] ?? DEFAULT_NOTE_THRESHOLDS[metric];
}

export function finding(state, metric, node, message, suggestion) {
  if (!node.loc || !state.options.onFinding) return;
  state.options.onFinding({
    metric,
    message,
    location: {
      start: { line: node.loc.start.line, column: node.loc.start.column + 1 },
      end: { line: node.loc.end.line, column: node.loc.end.column + 1 },
    },
    suggestion,
  });
}

export function addMetric(state, metric, value, node) {
  state.metrics[metric] += value;
  if (value > 0) state.options.onMetricSource?.(metric, value, node, false);
}

export function maxMetric(state, metric, value, node) {
  if (value <= state.metrics[metric]) return;
  state.metrics[metric] = value;
  state.options.onMetricSource?.(metric, value, node, true);
}

export function addCognitive(state, amount, node) {
  addMetric(state, "cognitive", amount, node);
}

export function addCyclomatic(state, amount, node) {
  addMetric(state, "cyclomatic", amount, node);
}

export function countsAsDecision(op, options) {
  if (op === "??") return options.countNullish !== false;
  if (op === "&&" || op === "||") return options.countLogical !== false;
  return false;
}
