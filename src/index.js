import { analyzeComponents, analyzeFunctions, analyzeSource } from "./analysis/index.js";
import { resolveConfig } from "./config/index.js";
import { analyzePaths, failures, rankResults } from "./scan/index.js";
import { METRICS, METRIC_KEYS, DEFAULT_WEIGHTS, DEFAULT_BASELINES } from "./model/index.js";
import { baselineReport } from "./baseline/index.js";

export { analyzeSource, analyzeComponents, analyzeFunctions, resolveConfig, analyzePaths, rankResults, failures };
export { METRICS, METRIC_KEYS, DEFAULT_WEIGHTS, DEFAULT_BASELINES };
export { createBaseline, compareBaseline, readBaseline, writeBaseline, BASELINE_VERSION } from "./baseline/index.js";

export async function analyze(paths, options = {}) {
  const list = paths == null ? ["."] : Array.isArray(paths) ? paths : [paths];
  const config = await resolveConfig({
    cwd: options.cwd || process.cwd(),
    paths: list,
    cli: options,
    configPath: options.config || null,
  });
  const analyzed = await analyzePaths(list, config);
  const ranked = rankResults(analyzed.results, config);
  const failed = failures(analyzed.results, config.failOn);
  const baseline = await baselineReport(analyzed, config, list, options);
  return { ...analyzed, ...ranked, failed, config, ...baseline };
}
