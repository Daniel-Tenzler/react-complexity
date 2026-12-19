import { zeroWeights, normalizeMetricMap, normalizeFailOn, normalizeExtensions, asArray } from "./values.js";

export function applyCli(config, cli, fileConfig = {}) {
  const next = copyConfig(config);
  applyScoring(next, cli, fileConfig);
  applyFlags(next, cli);
  if (cli.ext?.length || cli.extensions) next.extensions = normalizeExtensions(cli.ext?.length ? cli.ext : cli.extensions);
  if (cli.ignore) next.ignore = [...next.ignore, ...asArray(cli.ignore)];
  if (cli.columns?.length) next.columns = asArray(cli.columns);
  if (cli.sort) next.sort = cli.sort;
  if (cli.top !== undefined) next.top = cli.top;
  if (cli.minScore !== undefined) next.minScore = cli.minScore;
  if (cli.format) next.format = cli.format;
  if (cli.by) next.by = cli.by;
  return next;
}

function copyConfig(config) {
  return {
    ...config,
    weights: { ...config.weights },
    baselines: { ...config.baselines },
    failOn: { ...(config.failOn || {}) },
    thresholds: { ...(config.thresholds || {}) },
    noteThresholds: { ...(config.noteThresholds || {}) },
    ignore: [...(config.ignore || [])],
    extensions: [...(config.extensions || [])],
    columns: [...(config.columns || [])],
    skipDirs: [...(config.skipDirs || [])],
  };
}

function applyScoring(next, cli, fileConfig) {
  if (cli.replaceWeights) {
    next.replaceWeights = true;
    next.weights = {
      ...zeroWeights(),
      ...normalizeMetricMap(fileConfig.weights || {}, "weight"),
    };
  }
  if (cli.weights) next.weights = { ...next.weights, ...normalizeMetricMap(cli.weights, "weight") };
  if (cli.baselines) next.baselines = { ...next.baselines, ...normalizeMetricMap(cli.baselines, "baseline") };
  if (cli.failOn) next.failOn = { ...next.failOn, ...normalizeFailOn(cli.failOn) };
  if (cli.maxScore !== undefined) next.failOn = { ...next.failOn, score: cli.maxScore };
}

function applyFlags(next, cli) {
  for (const key of ["includeTests", "includeStories", "allFiles", "reverse", "quiet", "verbose", "compact", "strict"]) {
    if (cli[key]) next[key] = true;
  }
  if (cli.noGitignore || cli.useGitignore === false) next.useGitignore = false;
  if (cli.useGitignore === true) next.useGitignore = true;
  if (cli.noColor || process.env.NO_COLOR !== undefined) next.color = false;
  if (cli.color) next.color = true;
}
