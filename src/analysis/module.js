import { analysisOptions, sourceFindings, sourceMetrics } from "./sources.js";
import { measure } from "./measure/index.js";
import { buildNotes, resultFrom } from "./results.js";

export function moduleRemainder(ast, units, fileResult, componentResults, source, options) {
  let metrics;
  const findings = [];
  const sources = {};
  const coveredSloc = componentResults.reduce((sum, item) => sum + item.metrics.sloc, 0);
  const coveredLoc = componentResults.reduce((sum, item) => sum + item.metrics.loc, 0);
  const remainingSloc = Math.max(0, fileResult.metrics.sloc - coveredSloc);
  try {
    const settings = analysisOptions(options, ast, findings, sources, source);
    // Components on the same line each consume a line in the existing module budget.
    metrics = measure(ast.program, { ...settings, remainingSloc }, new Set(units.map((unit) => unit.node)));
  } catch {
    return null;
  }
  if (metrics.cognitive === 0 && metrics.cyclomatic === 0 && metrics.hooks === 0 && metrics.jsxElements === 0 && metrics.importHops === 0) return null;
  metrics.components = 0;
  const coveredLines = new Set();
  for (const unit of units) {
    for (let line = unit.node.loc.start.line; line <= unit.node.loc.end.line; line++) coveredLines.add(line);
  }
  const { lines } = source;
  const lastLine = lines.length;
  metrics.loc = Math.max(0, fileResult.metrics.loc - coveredLoc);
  metrics.sloc = remainingSloc;
  const ranges = [];
  for (let line = 1; line <= lastLine; line++) {
    if (coveredLines.has(line)) continue;
    const start = line;
    while (line < lastLine && !coveredLines.has(line + 1)) line++;
    ranges.push({ start: { line: start, column: 1 }, end: { line, column: lines[line - 1].length + 1 } });
  }
  for (const metric of ["loc", "sloc", "jsxSloc", "logicSloc"]) {
    if (metrics[metric] <= 0 || !ranges.length) continue;
    sources[metric] = [{ metric, value: metrics[metric], location: ranges[0], ranges }];
  }
  const notes = buildNotes(metrics, options.noteThresholds);
  if (fileResult.partial) notes.unshift("Parse recovered with errors; score may be incomplete");
  return {
    ...resultFrom(fileResult.file, metrics, options, {
      parseError: fileResult.parseError,
      partial: Boolean(fileResult.partial),
      components: [],
      react: true,
      notes,
      findings: sourceFindings(findings, lines),
      metricSources: sourceMetrics(sources, lines),
    }),
    name: "(module)",
    kind: "module",
  };
}
