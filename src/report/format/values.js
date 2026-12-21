import { METRIC_KEYS } from "../../model/index.js";
import path from "node:path";
import { round } from "../../model/score.js";

export function tableColumns(config) {
  const columns = config.columns?.length ? [...config.columns] : ["rank", "score", "density", "file"];
  if (!columns.includes("file")) columns.push("file");
  return columns;
}

export function outputColumns(config) {
  const columns = config.columns?.length ? [...config.columns] : ["rank", "score", "density", "file"];
  if (!columns.includes("file")) columns.push("file");
  return columns;
}

export function rowValues(result, rank, columns, config) {
  return columns.map((column) => {
    if (column === "rank") return String(rank);
    if (column === "file") return relativeName(result, config);
    if (column === "name") return result.name || "";
    if (column === "score") return formatNumber(result.score);
    if (column === "density") return formatNumber(result.density);
    if (METRIC_KEYS.includes(column)) return String(result.metrics?.[column] ?? 0);
    return "";
  });
}

export function relativeName(result, cwdOrConfig) {
  const cwd = typeof cwdOrConfig === "string" ? cwdOrConfig : cwdOrConfig.cwd;
  const base = typeof cwdOrConfig === "string" ? cwd : cwdOrConfig.displayRoot || cwd;
  const file = result.file ? path.relative(base, result.file) || path.basename(result.file) : result.file;
  const shown = file.startsWith("..") ? result.file : file;
  const line = result.kind === "function" && result.location ? `:${result.location.start.line}` : "";
  return result.name ? `${shown}${line}:${result.name}` : shown;
}

export function formatNumber(value) {
  const number = round(Number(value) || 0);
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
}

export function formatPrecise(value) {
  return String(round(Number(value) || 0, 3));
}

export function scoreColor(score, config) {
  if (score >= (config.thresholds?.high ?? 80)) return "\x1b[31m";
  if (score >= (config.thresholds?.medium ?? 40)) return "\x1b[33m";
  return "\x1b[32m";
}

export function paint(text, enabled, code) {
  if (!enabled) return text;
  return `${code}${text}\x1b[0m`;
}

export function padStart(text, width) {
  const value = String(text);
  return " ".repeat(Math.max(0, width - visibleLength(value))) + value;
}

export function padEnd(text, width) {
  const value = String(text);
  return value + " ".repeat(Math.max(0, width - visibleLength(value)));
}

export function visibleLength(text) {
  return String(text).replace(/\x1b\[[0-9;]*m/g, "").length;
}

export function mdEscape(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function csvEscape(value) {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}
