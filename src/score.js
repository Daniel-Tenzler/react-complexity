import { METRICS, METRIC_KEYS } from "./schema.js";

const groups = {
  logic: ["cognitive", "cyclomatic", "maxCyclomatic", "maxNesting"],
  rendering: ["jsxDepth", "jsxElements", "jsxExpressions", "jsxControlDepth", "conditionals", "inlineHandlers", "spreads"],
  size: ["maxFunctionLength", "maxEffectiveLength", "sloc", "jsxSloc", "logicSloc", "loc", "imports", "importHops", "functions"],
  react: ["hooks", "effects", "stateHooks", "memoHooks", "customHooks", "effectDeps", "memoDeps", "effectsWithoutDeps", "nestedComponents", "maxProps", "components"],
};

export function scoreMetrics(metrics, weights, baselines) {
  const breakdown = {};
  let score = 0;
  for (const key of METRIC_KEYS) {
    const weight = Number(weights?.[key] ?? 0);
    const baseline = Number(baselines?.[key] ?? 0);
    const raw = Number(metrics?.[key] ?? 0);
    let effective = raw;
    if (key === "sloc") effective -= (metrics.jsxSloc ?? 0) * 0.75;
    if (key === "maxFunctionLength") effective = metrics.maxEffectiveLength ?? raw;
    const excess = Math.max(0, effective - baseline);
    const limit = METRICS[key].softLimit ?? Infinity;
    const discounted = Math.min(excess, Math.max(0, effective - limit));
    const units = excess - discounted * 0.6;
    const points = units * weight;
    breakdown[key] = { raw, baseline, effective, excess, units, weight, points };
    score += points;
  }
  const sloc = Number(metrics?.sloc ?? 0);
  const density = sloc > 0 ? (score / sloc) * 100 : 0;
  return {
    score: round(score),
    dimensions: Object.fromEntries(Object.entries(groups).map(([name, keys]) =>
      [name, round(keys.reduce((sum, key) => sum + breakdown[key].points, 0))])),
    density: round(density),
    breakdown,
    drivers: topDrivers(breakdown, 3),
  };
}

export function topDrivers(breakdown, count = 3) {
  return Object.entries(breakdown)
    .filter(([, item]) => item.points > 0)
    .sort((a, b) => b[1].points - a[1].points || a[0].localeCompare(b[0]))
    .slice(0, count)
    .map(([key, item]) => ({ metric: key, points: round(item.points) }));
}

export function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
