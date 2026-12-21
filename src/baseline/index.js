import path from "node:path";
import { ignorePatterns } from "../config/index.js";
import { BASELINE_VERSION, toolIdentity } from "./tool.js";
import { canonical, entryKey, relativePath } from "./paths.js";
import { assertComplete, validateBaseline } from "./validate.js";
import { compareBaseline } from "./compare.js";
import { readBaseline, writeBaseline } from "./io.js";

export { BASELINE_VERSION };
export { validateBaseline, compareBaseline, readBaseline, writeBaseline };

const SETTINGS = [
  "by", "weights", "baselines", "countLogical", "countNullish", "hookPattern",
  "reactPackages", "babelPlugins", "extensions", "includeTests", "includeStories",
  "useGitignore", "allFiles", "skipDirs", "maxFileBytes",
];

export function createBaseline(report, config, paths = ["."]) {
  assertComplete(report);
  const baseline = {
    schemaVersion: BASELINE_VERSION,
    tool: toolIdentity(),
    settings: canonical(snapshotSettings(config, paths)),
    entries: report.results.map((item) => entryFrom(item, config.cwd)).sort(byKey),
  };
  validateBaseline(baseline);
  return baseline;
}

function snapshotSettings(config, paths) {
  return {
    ...Object.fromEntries(SETTINGS.map((name) => [name, config[name]])),
    ignore: ignorePatterns(config),
    paths: scanPaths(paths, config.cwd),
  };
}

function scanPaths(paths, cwd) {
  const list = paths.length ? paths : ["."];
  return [...new Set(list.map((file) => relativePath(file, cwd)))].sort();
}

function entryFrom(item, cwd) {
  return {
    file: relativePath(item.file, cwd),
    name: item.name ?? null,
    kind: item.kind,
    score: item.score,
  };
}

function byKey(a, b) {
  return entryKey(a).localeCompare(entryKey(b));
}

// Shared CLI/library workflow: baseline comparisons always use unfiltered results.
export async function baselineReport(report, config, paths, options = {}) {
  assertBaselineOptions(options);
  if (!options.saveBaseline && !options.compareBaseline) return {};
  const current = createBaseline(report, config, paths);
  if (options.compareBaseline) return { comparison: await loadComparison(current, config, options) };
  return { baselineSaved: await saveBaselineFile(current, report, config, options) };
}

function assertBaselineOptions(options) {
  assertPathOption(options, "saveBaseline");
  assertPathOption(options, "compareBaseline");
  if (options.saveBaseline && options.compareBaseline) throw new Error("Use --save-baseline or --compare-baseline, not both.");
  if (options.baselineTolerance !== undefined && !options.compareBaseline) {
    throw new Error("--baseline-tolerance requires --compare-baseline.");
  }
}

function assertPathOption(options, name) {
  const value = options[name];
  if (value === undefined) return;
  if (typeof value === "string" && value.trim()) return;
  throw new Error(`${name} must be a non-empty file path.`);
}

async function loadComparison(current, config, options) {
  const filename = path.resolve(config.cwd, options.compareBaseline);
  const comparison = compareBaseline(await readBaseline(filename), current, options.baselineTolerance ?? 0);
  return { file: relativePath(filename, config.cwd), ...comparison };
}

async function saveBaselineFile(current, report, config, options) {
  const filename = path.resolve(config.cwd, options.saveBaseline);
  if (report.results.some((item) => path.resolve(item.file) === filename)) {
    throw new Error("Refusing to overwrite an analyzed source file with a baseline.");
  }
  await writeBaseline(filename, current, { force: options.force });
  return relativePath(filename, config.cwd);
}
