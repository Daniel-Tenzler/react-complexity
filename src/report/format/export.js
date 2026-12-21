import { formatNumber, relativeName, outputColumns, rowValues, csvEscape, mdEscape } from "./values.js";
import { COLUMN_LABELS } from "../../model/index.js";

export function formatList(report, config) {
  return report.shown
    .map((result) => `${formatNumber(result.score)}\t${relativeName(result, config)}`)
    .join("\n");
}

export function formatCsv(report, config) {
  const columns = outputColumns(config);
  const lines = [columns.join(",")];
  report.shown.forEach((result, index) => {
    lines.push(rowValues(result, index + 1, columns, config).map(csvEscape).join(","));
  });
  return lines.join("\n");
}

export function formatMarkdown(report, config) {
  const columns = outputColumns(config);
  const header = columns.map((column) => COLUMN_LABELS[column] || column);
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
  ];
    report.shown.forEach((result, index) => {
      lines.push(`| ${rowValues(result, index + 1, columns, config).map(mdEscape).join(" | ")} |`);
    });
  return lines.join("\n");
}

export function formatJson(report, config) {
  const payload = {
    summary: {
      scanned: report.filesScanned,
      matched: report.total,
      shown: report.shown.length,
      errors: report.errors.length,
      sort: config.sort,
      by: config.by,
      config: config.configPath,
    },
    results: report.shown.map((result) => ({
      file: relativeName(result, config),
      absolutePath: result.file,
      name: result.name,
      kind: result.kind,
      location: result.location || null,
      score: result.score,
      density: result.density,
      drivers: result.drivers,
      dimensions: result.dimensions,
      metrics: result.metrics,
      breakdown: result.breakdown,
      components: result.components,
      notes: result.notes,
      findings: result.findings || [],
      metricSources: result.metricSources || {},
      parseError: result.parseError,
      partial: Boolean(result.partial),
    })),
    errors: report.errors.map((error) => ({
      file: relativeName(error, config),
      parseError: error.parseError,
    })),
    failures: (report.failures || []).map((item) => ({
      file: relativeName(item, config),
      metric: item.failedOn,
      value: item.failedValue,
      limit: item.failedLimit,
    })),
    skipped: report.skipped || [],
    ...(report.comparison ? { comparison: report.comparison } : {}),
    ...(report.baselineSaved ? { baselineSaved: report.baselineSaved } : {}),
  };
  return JSON.stringify(payload, null, config.compact ? 0 : 2);
}
