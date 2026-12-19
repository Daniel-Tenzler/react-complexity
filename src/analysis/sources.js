export function sourceInfo(code, ast) {
  const lines = code.split(/\r?\n/);
  const columns = [];
  const size = measureLines(lines, ast.comments, 1, lines.length, columns);
  return { lines, columns, size };
}

export function analysisOptions(options, ast, findings, sources, source) {
  return {
    columns: source.columns,
    countLogical: options.countLogical !== false,
    countNullish: options.countNullish !== false,
    hookPattern: options.hookPattern || "^use[A-Z]",
    program: ast.program,
    reactPackages: options.reactPackages,
    noteThresholds: options.noteThresholds,
    onFinding: (item) => findings.push(item),
    onMetricSource: (metric, value, node, maximum) => recordSource(sources, metric, value, node, maximum),
  };
}

export function recordSource(sources, metric, value, node, maximum = false) {
  if (!node?.loc || value <= 0) return;
  const entry = {
    metric,
    value,
    location: {
      start: { line: node.loc.start.line, column: node.loc.start.column + 1 },
      end: { line: node.loc.end.line, column: node.loc.end.column + 1 },
    },
  };
  if (maximum) sources[metric] = [entry];
  else (sources[metric] ||= []).push(entry);
}

export function recordSizeSources(sources, { lines, size }) {
  const node = { loc: { start: { line: 1, column: 0 }, end: { line: lines.length, column: lines.at(-1).length } } };
  recordSource(sources, "loc", size.loc, node);
  recordSource(sources, "sloc", size.sloc, node);
}

export function sourceMetrics(sources, lines) {
  return Object.fromEntries(Object.entries(sources).map(([metric, entries]) => [metric, sourceFindings(entries, lines)]));
}

export function sourceFindings(findings, lines) {
  return findings
    .sort((a, b) => a.location.start.line - b.location.start.line || a.location.start.column - b.location.start.column || a.metric.localeCompare(b.metric))
    .map((item) => ({ ...item, evidence: (lines[item.location.start.line - 1] || "").trim().slice(0, 200) }));
}

export function countSloc(source, comments, startLine, endLine, columns) {
  return measureLines(source.split(/\r?\n/), comments, startLine, endLine, columns);
}

function commentMasks(lines, comments, from, to) {
  const masks = new Map();
  for (const comment of comments || []) {
    if (!comment.loc?.end) continue;
    const { start, end } = comment.loc;
    for (let line = Math.max(from, start.line); line <= Math.min(end.line, to); line++) {
      const chars = masks.get(line) || [...lines[line - 1]];
      chars.fill(" ", line === start.line ? start.column : 0, line === end.line ? end.column : chars.length);
      masks.set(line, chars);
    }
  }
  return masks;
}

function measureLines(lines, comments, startLine, endLine, columns) {
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine);
  const masks = commentMasks(lines, comments, from, to);
  let sloc = 0;
  for (let line = from; line <= to; line++) {
    const text = masks.has(line) ? masks.get(line).join("") : (lines[line - 1] ?? "");
    const trimmed = text.trim();
    if (trimmed === "" || trimmed === "{}") continue;
    if (columns) columns[line] = text.search(/\S/);
    sloc += 1;
  }
  return { loc: Math.max(0, to - from + 1), sloc };
}

