import { parseAssignments } from "../config/index.js";
import path from "node:path";
import { lstatSync } from "node:fs";

export function toCli(parsed) {
  return {
    weights: parseAssignments(parsed.weight),
    baselines: parseAssignments(parsed.baseline),
    failOn: parseAssignments(parsed.failOn),
    ext: parsed.ext,
    ignore: parsed.ignore,
    columns: parsed.columns,
    sort: parsed.sort,
    top: parsed.top,
    minScore: parsed.minScore,
    maxScore: parsed.maxScore,
    format: parsed.format,
    by: parsed.by,
    includeTests: parsed.includeTests,
    includeStories: parsed.includeStories,
    allFiles: parsed.allFiles,
    noGitignore: parsed.noGitignore,
    reverse: parsed.reverse,
    quiet: parsed.quiet,
    verbose: parsed.verbose,
    compact: parsed.compact,
    strict: parsed.strict,
    noColor: parsed.noColor,
    color: parsed.color,
    replaceWeights: parsed.replaceWeights,
  };
}

export function publicConfig(config) {
  return {
    configPath: config.configPath,
    extensions: config.extensions,
    ignore: config.ignore,
    includeTests: config.includeTests,
    includeStories: config.includeStories,
    useGitignore: config.useGitignore,
    allFiles: config.allFiles,
    skipDirs: config.skipDirs,
    sort: config.sort,
    reverse: config.reverse,
    top: config.top,
    minScore: config.minScore,
    format: config.format,
    columns: config.columns,
    by: config.by,
    failOn: config.failOn,
    thresholds: config.thresholds,
    countLogical: config.countLogical,
    countNullish: config.countNullish,
    hookPattern: config.hookPattern,
    replaceWeights: config.replaceWeights,
    weights: config.weights,
    baselines: config.baselines,
  };
}

export function displayRootFor(paths, cwd) {
  const abs = paths.map((entry) => path.resolve(cwd, entry));
  const inside = abs.every((entry) => entry === cwd || entry.startsWith(`${cwd}${path.sep}`));
  if (inside) return cwd;
  if (abs.length === 1) {
    try {
      return lstatSync(abs[0]).isDirectory() ? abs[0] : path.dirname(abs[0]);
    } catch {
      return cwd;
    }
  }
  return cwd;
}

export function isFile(target) {
  try {
    return lstatSync(target).isFile();
  } catch {
    return false;
  }
}
