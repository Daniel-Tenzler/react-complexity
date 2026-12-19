export function rankResults(results, config) {
  const minScore = config.minScore || 0;
  const filtered = results.filter((item) => item.score >= minScore);
  const sortKey = config.sort;
  const stringSort = sortKey === "file" || sortKey === "name";
  const direction = stringSort ? (config.reverse ? -1 : 1) : config.reverse ? 1 : -1;
  filtered.sort((a, b) => {
    const delta = compareValue(valueOf(a, sortKey), valueOf(b, sortKey));
    if (delta !== 0) return delta * direction;
    return displayName(a).localeCompare(displayName(b));
  });
  const total = filtered.length;
  const shown = config.top === 0 ? filtered : filtered.slice(0, config.top);
  return { shown, total };
}

export function failures(results, failOn = {}) {
  const failed = [];
  for (const result of results) {
    for (const [key, limit] of Object.entries(failOn)) {
      const value = key === "score" || key === "density" ? result[key] : result.metrics?.[key];
      if (typeof value === "number" && value > limit) {
        failed.push({ ...result, failedOn: key, failedValue: value, failedLimit: limit });
        break;
      }
    }
  }
  return failed;
}

function valueOf(result, key) {
  if (key === "score" || key === "density") return result[key];
  if (key === "file" || key === "name") return displayName(result);
  return result.metrics?.[key] ?? 0;
}

function compareValue(a, b) {
  if (typeof a === "string" || typeof b === "string") return String(a).localeCompare(String(b));
  return a - b;
}

function displayName(result) {
  return result.name ? `${result.file}:${result.name}` : result.file;
}
