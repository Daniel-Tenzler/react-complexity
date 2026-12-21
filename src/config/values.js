import { METRIC_KEYS, METRICS, suggestMetric } from "../model/index.js";

export function clean(override) {
  const next = {};
  for (const [key, value] of Object.entries(override || {})) {
    if (value !== undefined) next[key] = value;
  }
  return next;
}

export function zeroWeights() {
  return Object.fromEntries(METRIC_KEYS.map((key) => [key, 0]));
}

export function normalizeMetricMap(map, label) {
  const next = {};
  for (const [key, value] of Object.entries(map || {})) {
    if (!METRICS[key]) {
      const suggestion = suggestMetric(key);
      throw new Error(
        `Unknown ${label} "${key}"${suggestion ? `. Did you mean "${suggestion}"?` : ""}. Run --help for metric names.`,
      );
    }
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`${label} ${key} must be a number`);
    next[key] = number;
  }
  return next;
}

export function normalizeFailOn(map) {
  const next = {};
  for (const [key, value] of Object.entries(map || {})) {
    if (key !== "score" && key !== "density" && !METRICS[key]) {
      const suggestion = suggestMetric(key);
      throw new Error(`Unknown fail-on metric "${key}"${suggestion ? `. Did you mean "${suggestion}"?` : ""}.`);
    }
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`fail-on ${key} must be a number`);
    next[key] = number;
  }
  return next;
}

export function validateNumbers(map, label) {
  for (const [key, value] of Object.entries(map)) {
    if (!Number.isFinite(value)) throw new Error(`${label} ${key} must be a number`);
  }
}

export function normalizeExtensions(value) {
  return asArray(value).map((ext) => {
    const text = String(ext).trim();
    if (!text) return text;
    return text.startsWith(".") ? text : `.${text}`;
  });
}

export function asArray(value) {
  if (Array.isArray(value)) return value.flatMap((item) => String(item).split(",")).map((item) => item.trim()).filter(Boolean);
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseAssignments(values) {
  const map = {};
  for (const value of values || []) {
    for (const part of String(value).split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const index = trimmed.indexOf("=");
      if (index === -1) throw new Error(`Expected name=value, got "${trimmed}"`);
      const name = trimmed.slice(0, index).trim();
      const raw = trimmed.slice(index + 1).trim();
      const number = Number(raw);
      if (raw === "" || !Number.isFinite(number)) throw new Error(`Expected a number for ${name}, got "${raw}"`);
      map[name] = number;
    }
  }
  return map;
}
