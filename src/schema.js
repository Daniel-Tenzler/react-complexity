import { METRICS } from "./schema/metrics.js";
export { METRICS } from "./schema/metrics.js";
export { DEFAULT_SKIP_DIRS, DEFAULT_EXTENSIONS, DEFAULT_REACT_PACKAGES, TEST_IGNORE, STORY_IGNORE, ALWAYS_IGNORE } from "./schema/files.js";

export const METRIC_KEYS = Object.keys(METRICS);

export const DEFAULT_WEIGHTS = Object.fromEntries(
  METRIC_KEYS.map((key) => [key, METRICS[key].weight]),
);

export const DEFAULT_BASELINES = Object.fromEntries(
  METRIC_KEYS.map((key) => [key, METRICS[key].baseline]),
);

export const DEFAULT_COLUMNS = [
  "rank",
  "score",
  "density",
  ...METRIC_KEYS.filter((key) => METRICS[key].column),
  "file",
];

export const COLUMN_LABELS = {
  rank: "#",
  score: "Score",
  density: "/100",
  file: "File",
  name: "Name",
  ...Object.fromEntries(METRIC_KEYS.map((key) => [key, METRICS[key].label])),
};

export const SORT_ALIASES = {
  complexity: "score",
  dens: "density",
  cogn: "cognitive",
  cyc: "cyclomatic",
  jsx: "jsxDepth",
  lines: "sloc",
  hook: "hooks",
  effect: "effects",
};

export const SPECIAL_SORTS = new Set(["score", "density", "file"]);

export const DEFAULT_NOTE_THRESHOLDS = {
  jsxDepth: 8,
  effects: 3,
  hooks: 8,
  cognitive: 20,
  maxFunctionLength: 80,
  nestedComponents: 1,
  inlineHandlers: 4,
  effectsWithoutDeps: 1,
  components: 2,
  conditionals: 6,
  spreads: 5,
};

export function emptyMetrics() {
  return Object.fromEntries(METRIC_KEYS.map((key) => [key, 0]));
}

export function normalizeSort(sort) {
  if (!sort) return "score";
  const key = SORT_ALIASES[sort] || sort;
  if (!SPECIAL_SORTS.has(key) && !METRICS[key]) {
    throw new Error(`Unknown sort "${sort}". Use score, density, file, or a metric name.`);
  }
  return key;
}

export function suggestMetric(name) {
  const lower = String(name).toLowerCase();
  const exact = METRIC_KEYS.find((key) => key.toLowerCase() === lower);
  if (exact) return exact;
  const prefix = METRIC_KEYS.find((key) => key.toLowerCase().startsWith(lower));
  if (prefix) return prefix;
  let best = null;
  let bestScore = 3;
  for (const key of METRIC_KEYS) {
    const distance = levenshtein(lower, key.toLowerCase());
    if (distance < bestScore) {
      best = key;
      bestScore = distance;
    }
  }
  return bestScore <= 2 ? best : null;
}

function levenshtein(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
    }
  }
  return rows[a.length][b.length];
}
