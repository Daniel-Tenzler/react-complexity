import { relativeName, paint, formatNumber, scoreColor, formatPrecise } from "./values.js";
import { METRICS } from "../schema.js";

export function formatExplanation(result, config) {
  const color = config.color;
  const name = relativeName(result, config);
  const lines = [];
  lines.push(paint(name, color, "\x1b[1m"));
  lines.push(
    `  score ${paint(formatNumber(result.score), color, scoreColor(result.score, config))}   density ${formatNumber(result.density)} / 100 lines   ${result.metrics.sloc} sloc   ${result.metrics.loc} loc`,
  );
  if (result.components?.length) lines.push(`  components: ${result.components.join(", ")}`);
  if (result.dimensions) {
    lines.push("  " + Object.entries(result.dimensions).map(([name, points]) => `${name} ${formatPrecise(points)}`).join("   "));
    lines.push(`  ${result.metrics.logicSloc} non-markup lines   ${result.metrics.jsxSloc} JSX lines   ${result.metrics.maxEffectiveLength} effective longest function`);
  }
  appendBreakdown(lines, result, config);
  appendSources(lines, result, config);
  appendNotes(lines, result);
  appendFindings(lines, result, config);
  if (result.parseError) lines.push("", `  parse: ${result.parseError}`);
  lines.push("", "  score = Σ max(0, raw - base) × weight");
  return lines.join("\n");
}

function appendBreakdown(lines, result, config) {
  lines.push("", "  points    metric                raw   base    units   weight");
  const rows = Object.entries(result.breakdown)
    .filter(([, item]) => config.verbose || item.points > 0 || item.raw > 0)
    .sort((a, b) => b[1].points - a[1].points || a[0].localeCompare(b[0]));
  for (const [key, item] of rows) {
    if (!config.verbose && item.points === 0 && item.weight === 0) continue;
    lines.push(
      `  ${formatPrecise(item.points).padStart(7)}   ${key.padEnd(20)} ${String(item.raw).padStart(4)} ${String(item.baseline).padStart(6)} ${formatPrecise(item.units ?? item.excess).padStart(8)}   ${formatPrecise(item.weight).padStart(6)}   ${METRICS[key].description}`,
    );
  }
}

function appendSources(lines, result, config) {
  const sources = metricSourceEntries(result, config);
  if (sources.length) {
    lines.push("", "  metric sources (raw contributions; maxima identify the first highest location):");
    const file = relativeName({ file: result.file }, config);
    for (const [index, source] of sources.entries()) {
      const { line, column } = source.location.start;
      lines.push(`    ${config.numberFindings ? `[s${index + 1}] ` : ""}${file}:${line}:${column} — ${source.metric}: ${source.value}`);
      if (source.evidence) lines.push(`      > ${source.evidence}`);
      if (source.ranges) lines.push(`      scope: ${source.ranges.map((range) => `${file}:${range.start.line}:${range.start.column}–${range.end.line}:${range.end.column}`).join(", ")}`);
    }
  }
}

function appendNotes(lines, result) {
  if (result.metrics.hooks > 0) {
    lines.push("");
    lines.push(
      `  hooks ${result.metrics.hooks}: state ${result.metrics.stateHooks}, effect ${result.metrics.effects}, memo ${result.metrics.memoHooks}, custom ${result.metrics.customHooks}`,
    );
  }
  if (result.notes?.length) {
    lines.push("");
    lines.push("  notes:");
    for (const note of result.notes) lines.push(`    - ${note}`);
  }
}

function appendFindings(lines, result, config) {
  if (result.findings?.length) {
    lines.push("");
    lines.push("  findings (review signals, not confirmed defects):");
    const file = relativeName({ file: result.file }, config);
    for (const [index, finding] of result.findings.entries()) {
      const { line, column } = finding.location.start;
      lines.push(`    ${config.numberFindings ? `[${index + 1}] ` : ""}${file}:${line}:${column} — ${finding.message}`);
      if (finding.evidence) lines.push(`      > ${finding.evidence}`);
      lines.push(`      ${finding.suggestion}`);
    }
  }
}

export function metricSourceEntries(result, config) {
  return Object.entries(result.breakdown || {})
    .filter(([, item]) => config.verbose || (item.weight !== 0 && (item.points > 0 || item.raw > 0)))
    .sort((a, b) => b[1].points - a[1].points || a[0].localeCompare(b[0]))
    .flatMap(([metric]) => result.metricSources?.[metric] || []);
}
