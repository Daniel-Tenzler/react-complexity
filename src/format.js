import { formatJson, formatCsv, formatMarkdown, formatList } from "./format/export.js";
import { formatExplanation } from "./format/explain.js";
import { formatPrecise, csvEscape, mdEscape, visibleLength, padEnd, tableColumns, rowValues, relativeName, padStart, paint, scoreColor } from "./format/values.js";
import { COLUMN_LABELS, METRIC_KEYS, DEFAULT_WEIGHTS } from "./schema.js";
import path from "node:path";
export { formatExplanation, metricSourceEntries } from "./format/explain.js";
export { formatPrecise, relativeName, formatNumber } from "./format/values.js";
export { helpText } from "./format/help.js";

export function formatReport(report, config) {
  if (config.format === "json") return formatJson(report, config);
  if (report.comparison) return formatBaselineComparison(report.comparison, config);
  if (config.format === "csv") return formatCsv(report, config);
  if (config.format === "md") return formatMarkdown(report, config);
  if (config.format === "list") return formatList(report, config);
  if (report.explain) return formatExplanations(report, config);
  return formatTable(report, config);
}

export function formatBaselineComparison(comparison, config) {
  const headers = ["Status", "Before", "After", "Delta", "Regression", "File"];
  const rows = comparison.changes.map((item) => [
    item.status,
    item.previousScore === null ? "—" : formatPrecise(item.previousScore),
    item.currentScore === null ? "—" : formatPrecise(item.currentScore),
    `${item.delta > 0 ? "+" : ""}${formatPrecise(item.delta)}`,
    item.regression ? "yes" : "no",
    `${item.file}${item.name ? `:${item.name}` : ""}`,
  ]);
  if (config.format === "csv") return [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
  if (config.format === "md") return [headers, headers.map(() => "---"), ...rows].map((row) => `| ${row.map(mdEscape).join(" | ")} |`).join("\n");
  if (config.format === "list") return rows.map((row) => row.join("\t")).join("\n");
  const widths = headers.map((header, index) => rows.reduce((width, row) => Math.max(width, visibleLength(row[index])), header.length));
  const lines = [`Baseline: ${comparison.file || "(in memory)"} · score tolerance ${comparison.tolerance}`];
  if (rows.length) {
    lines.push(headers.map((cell, i) => padEnd(cell, widths[i])).join("  "));
    for (const row of rows) lines.push(row.map((cell, i) => padEnd(cell, widths[i])).join("  "));
  } else lines.push("No complexity changes.");
  if (!config.quiet) {
    const s = comparison.summary;
    lines.push("", `${s.new} new · ${s.worsened} worsened · ${s.improved} improved · ${s.removed} removed · ${s.unchanged} unchanged · ${s.regressions} regressions`);
  }
  return lines.join("\n");
}

function formatTable(report, config) {
  const columns = tableColumns(config);
  const rows = report.shown.map((result, index) => rowValues(result, index + 1, columns, config));
  const header = columns.map((column) => COLUMN_LABELS[column] || column);
  const widths = header.map((label, index) => {
    const cellWidths = rows.map((row) => visibleLength(row[index]));
    return Math.max(label.length, ...cellWidths, 1);
  });
  const lines = [];
  lines.push(paintRow(header, widths, columns, null, config, true));
  if (rows.length === 0) {
    lines.push(config.by === "function" ? "No matching functions." : "No matching React files.");
    lines.push("Looks for .jsx .tsx .js .ts, and skips tests, stories, node_modules, and .gitignore.");
    lines.push("Pass a project path, or try --all-files, --include-tests, or --ext jsx,tsx.");
  } else {
    report.shown.forEach((result, index) => {
      lines.push(paintRow(rows[index], widths, columns, result, config, false));
    });
  }
  const foot = footer(report, config);
  if (foot) lines.push("", foot);
  if (report.errors?.length) {
    lines.push("", `Parse issues (${report.errors.length}):`);
    for (const error of report.errors) {
      lines.push(`  ${relativeName(error, config)}: ${error.parseError}`);
    }
  }
  return lines.join("\n");
}

function paintRow(cells, widths, columns, result, config, header) {
  const rendered = cells.map((cell, index) => {
    const width = widths[index];
    const text = columns[index] === "file" || header ? padEnd(cell, width) : padStart(cell, width);
    if (!header && columns[index] === "score" && config.color) {
      return paint(text, true, scoreColor(result.score, config));
    }
    if (header && config.color) return paint(text, true, "\x1b[2m");
    return text;
  });
  return rendered.join("  ");
}

function weightLabel(config) {
  const custom = METRIC_KEYS.some((key) => config.weights?.[key] !== DEFAULT_WEIGHTS[key]);
  return custom ? "custom weights" : "default weights";
}

function formatExplanations(report, config) {
  const parts = report.shown.map((result) => formatExplanation(result, config));
  parts.push(footer(report, config));
  return parts.filter(Boolean).join("\n");
}

function footer(report, config) {
  if (config.quiet) return "";
  const bits = [
    `${report.total} match${report.total === 1 ? "" : "es"}`,
    `${report.filesScanned} scanned`,
    `sort ${config.sort}`,
    config.by && config.by !== "file" ? `by ${config.by}` : null,
    config.configPath ? `config ${path.relative(config.cwd, config.configPath) || config.configPath}` : weightLabel(config),
  ].filter(Boolean);
  return bits.join(" · ");
}
