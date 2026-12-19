import { DEFAULT_EXTENSIONS, DEFAULT_SKIP_DIRS, DEFAULT_REACT_PACKAGES, DEFAULT_WEIGHTS, DEFAULT_BASELINES, DEFAULT_COLUMNS, DEFAULT_NOTE_THRESHOLDS, normalizeSort, COLUMN_LABELS, METRIC_KEYS, suggestMetric, ALWAYS_IGNORE, TEST_IGNORE, STORY_IGNORE } from "./schema.js";
import path from "node:path";
import { findConfigFile, loadConfigFile, assertKnownConfig } from "./config/files.js";
import { applyCli } from "./config/overrides.js";
import { validateNumbers, clean, zeroWeights, normalizeMetricMap, normalizeFailOn, normalizeExtensions, asArray } from "./config/values.js";
export { findConfigFile, loadConfigFile, CONFIG_FILES, assertJsonConfigPath } from "./config/files.js";
export { applyCli } from "./config/overrides.js";
export { normalizeMetricMap, normalizeExtensions, parseAssignments } from "./config/values.js";

const DEFAULT_THRESHOLDS = { medium: 40, high: 80 };

export function defaults() {
  return {
    extensions: [...DEFAULT_EXTENSIONS],
    ignore: [],
    includeTests: false,
    includeStories: false,
    useGitignore: true,
    allFiles: false,
    skipDirs: [...DEFAULT_SKIP_DIRS],
    maxFileBytes: 1_000_000,
    countLogical: true,
    countNullish: true,
    hookPattern: "^use[A-Z]",
    reactPackages: [...DEFAULT_REACT_PACKAGES],
    babelPlugins: [],
    weights: { ...DEFAULT_WEIGHTS },
    baselines: { ...DEFAULT_BASELINES },
    replaceWeights: false,
    sort: "score",
    reverse: false,
    top: 25,
    minScore: 0,
    format: "table",
    columns: [...DEFAULT_COLUMNS],
    by: "file",
    color: process.stdout.isTTY && !process.env.NO_COLOR,
    quiet: false,
    verbose: false,
    compact: false,
    failOn: {},
    thresholds: { ...DEFAULT_THRESHOLDS },
    noteThresholds: { ...DEFAULT_NOTE_THRESHOLDS },
    strict: false,
  };
}

export async function resolveConfig({ cwd = process.cwd(), paths = [], cli = {}, configPath = null } = {}) {
  const found = configPath ? path.resolve(cwd, configPath) : findConfigFile(cwd, paths);
  const fileConfig = found ? await loadConfigFile(found) : {};
  assertKnownConfig(fileConfig);
  const merged = mergeConfig(defaults(), fileConfig);
  const resolved = applyCli(merged, cli, fileConfig);
  resolved.configPath = found;
  resolved.cwd = cwd;
  resolved.sort = normalizeSort(resolved.sort);
  validateNumbers(resolved.weights, "weight");
  validateNumbers(resolved.baselines, "baseline");
  if (!["table", "json", "csv", "md", "list"].includes(resolved.format)) {
    throw new Error(`Unknown format "${resolved.format}". Use table, json, csv, md, or list.`);
  }
  if (!["file", "component", "function"].includes(resolved.by)) {
    throw new Error(`Unknown --by "${resolved.by}". Use file, component, or function.`);
  }
  if (!Number.isInteger(resolved.top) || resolved.top < 0) {
    throw new Error("--top must be a non-negative integer (0 shows every file).");
  }
  try {
    RegExp(resolved.hookPattern);
  } catch (error) {
    throw new Error(`Invalid hookPattern: ${error.message}`);
  }
  const knownColumns = new Set([...Object.keys(COLUMN_LABELS), ...METRIC_KEYS]);
  for (const column of resolved.columns) {
    if (!knownColumns.has(column)) {
      const suggestion = suggestMetric(column);
      throw new Error(`Unknown column "${column}"${suggestion ? `. Did you mean "${suggestion}"?` : ""}.`);
    }
  }
  return resolved;
}

export function mergeConfig(base, override) {
  const next = {
    ...base,
    ...clean(override),
    weights: base.replaceWeights || override.replaceWeights
      ? zeroWeights()
      : { ...base.weights },
    baselines: { ...base.baselines },
    failOn: { ...(base.failOn || {}) },
    thresholds: { ...(base.thresholds || {}) },
    noteThresholds: { ...(base.noteThresholds || {}) },
  };
  if (override.weights) next.weights = { ...next.weights, ...normalizeMetricMap(override.weights, "weight") };
  if (override.baselines) next.baselines = { ...next.baselines, ...normalizeMetricMap(override.baselines, "baseline") };
  if (override.failOn) next.failOn = { ...next.failOn, ...normalizeFailOn(override.failOn) };
  if (override.thresholds) next.thresholds = { ...next.thresholds, ...override.thresholds };
  if (override.noteThresholds) next.noteThresholds = { ...next.noteThresholds, ...override.noteThresholds };
  if (override.extensions) next.extensions = normalizeExtensions(override.extensions);
  if (override.ignore) next.ignore = asArray(override.ignore);
  if (override.columns) next.columns = asArray(override.columns);
  if (override.skipDirs) next.skipDirs = asArray(override.skipDirs);
  if (override.reactPackages) next.reactPackages = asArray(override.reactPackages);
  if (override.babelPlugins) next.babelPlugins = asArray(override.babelPlugins);
  if (override.replaceWeights) next.replaceWeights = true;
  return next;
}

export function ignorePatterns(config) {
  const patterns = [...ALWAYS_IGNORE];
  if (!config.includeTests) patterns.push(...TEST_IGNORE);
  if (!config.includeStories) patterns.push(...STORY_IGNORE);
  patterns.push(...(config.ignore || []));
  return patterns;
}

export function renderConfigJson() {
  const baselines = Object.fromEntries(
    Object.entries(DEFAULT_BASELINES).filter(([, value]) => value !== 0),
  );
  return `${JSON.stringify({
    extensions: DEFAULT_EXTENSIONS,
    ignore: [],
    sort: "score",
    top: 25,
    format: "table",
    by: "file",
    weights: DEFAULT_WEIGHTS,
    baselines,
  }, null, 2)}\n`;
}
