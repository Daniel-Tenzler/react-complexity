import path from "node:path";
import { BASELINE_VERSION, TOOL_NAME } from "./tool.js";
import { entryKey } from "./paths.js";

const KINDS = new Set(["file", "component", "module", "function"]);
const SHAPE_ERROR = "Invalid baseline: expected tool metadata, settings, and entries.";
const ENTRY_ERROR = "Invalid baseline entry: expected a relative POSIX path, kind, name, and finite score.";

export function assertComplete(report) {
  if (!isIncomplete(report)) return;
  const issue = firstIssue(report);
  const detail = issue ? issueDetail(issue) : "";
  throw new Error(`Cannot save or compare a baseline from an incomplete scan.${detail} Fix parse/read errors and skipped paths first.`);
}

export function validateBaseline(baseline) {
  if (!baseline || baseline.schemaVersion !== BASELINE_VERSION) {
    throw new Error(`Unsupported baseline schema version. Expected ${BASELINE_VERSION}; regenerate the baseline.`);
  }
  if (!hasShape(baseline)) throw new Error(SHAPE_ERROR);
  assertEntries(baseline.entries);
  return baseline;
}

function isIncomplete(report) {
  return Boolean(report.errors?.length || report.skipped?.length || report.results.some((item) => item.parseError || item.partial));
}

function firstIssue(report) {
  return report.errors?.[0] || report.skipped?.[0] || report.results.find((item) => item.parseError || item.partial);
}

function issueDetail(issue) {
  return ` ${issue.file || "Input"}: ${issue.parseError || issue.reason || "partial analysis"}.`;
}

function hasShape(baseline) {
  return hasTool(baseline.tool) && hasSettings(baseline.settings) && Array.isArray(baseline.entries);
}

function hasTool(tool) {
  return tool?.name === TOOL_NAME
    && typeof tool.version === "string"
    && typeof tool.parserVersion === "string"
    && typeof tool.typesVersion === "string"
    && Number.isInteger(tool.analysisVersion);
}

function hasSettings(settings) {
  return Boolean(settings) && typeof settings === "object" && !Array.isArray(settings);
}

function assertEntries(entries) {
  const seen = new Set();
  for (const entry of entries) {
    assertEntry(entry);
    assertUnique(entry, seen);
  }
}

function assertEntry(entry) {
  if (!isEntry(entry)) throw new Error(ENTRY_ERROR);
}

function isEntry(entry) {
  return Boolean(entry) && isPortablePath(entry.file) && KINDS.has(entry.kind) && isEntryName(entry.name) && Number.isFinite(entry.score);
}

function isPortablePath(file) {
  return typeof file === "string"
    && file.length > 0
    && !file.includes("\\")
    && !path.posix.isAbsolute(file)
    && !/^[a-z]:/i.test(file)
    && path.posix.normalize(file) === file;
}

function isEntryName(name) {
  return name === null || (typeof name === "string" && name.length > 0);
}

function assertUnique(entry, seen) {
  const id = entryKey(entry);
  if (seen.has(id)) throw new Error(`Duplicate baseline entry: ${entry.file}${entry.name ? `:${entry.name}` : ""}`);
  seen.add(id);
}
