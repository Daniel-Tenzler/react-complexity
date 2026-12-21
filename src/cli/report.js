import { analyzePaths, rankResults, failures } from "../scan/index.js";
import { baselineReport } from "../baseline/index.js";
import { formatReport, formatExplanation, relativeName } from "../report/format/index.js";
import { exploreReport } from "../report/interactive/index.js";

export async function buildReport(paths, config, parsed, oneFile, stderr) {
  const explain = parsed.explain || (oneFile && config.by !== "function" && !parsed.format && config.format === "table");
  const progress = !config.quiet && stderr.isTTY && config.format !== "json"
    ? (index, total) => stderr.write(`\rScanning ${index}/${total}`)
    : null;
  const analyzed = await analyzePaths(paths, config, progress);
  if (progress) stderr.write("\r\x1b[K");
  const ranked = rankResults(analyzed.results, config);
  const failed = failures(analyzed.results, config.failOn);
  const baseline = await baselineReport(analyzed, config, paths, parsed);
  if (baseline.baselineSaved) stderr.write(`Saved baseline ${baseline.baselineSaved}\n`);
  return { ...analyzed, ...ranked, failures: failed, explain, ...baseline };
}

export async function presentReport(report, config, parsed, io) {
  const { stdout, stderr } = io;
  if (parsed.interactive) {
    if (report.comparison) stdout.write(`${formatReport(report, config)}\n`);
    printProblems(stderr, report, config);
    return exploreReport(report, config, { ...io, editor: parsed.editor });
  }
  if (report.explain && config.format === "table" && !report.comparison) {
    printExplanations(stdout, report, config);
  } else {
    const text = formatReport(report, config);
    if (text) stdout.write(`${text}\n`);
  }
  printProblems(stderr, report, config);
}

function printExplanations(stdout, report, config) {
  const { shown, errors, total } = report;
  if (!shown.length && !errors.length) stdout.write(config.by === "function" ? "No matching functions.\n" : "No matching React files.\n");
  else stdout.write(`${shown.map(result => formatExplanation(result, config)).join("\n")}\n`);
  if (!config.quiet && !(!shown.length && errors.length)) {
    stdout.write(`${total} match${total === 1 ? "" : "es"} · ${report.filesScanned} scanned\n`);
  }
}

function printProblems(stderr, report, config) {
  for (const item of report.skipped || []) stderr.write(`Skipped ${item.file}: ${item.reason}\n`);
  for (const error of report.errors || []) stderr.write(`${relativeName(error, config)}: ${error.parseError}\n`);
  for (const item of report.failures || []) {
    stderr.write(`Failed ${item.failedValue} ${item.failedOn} > ${item.failedLimit}  ${relativeName(item, config)}\n`);
  }
  for (const item of report.comparison?.changes || []) {
    if (!item.regression) continue;
    stderr.write(`Regression +${item.delta} > tolerance ${report.comparison.tolerance}  ${item.file}${item.name ? `:${item.name}` : ""}\n`);
  }
}
