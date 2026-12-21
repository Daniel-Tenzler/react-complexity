import { parseSource } from "./analysis/parser.js";
import { resultFrom, buildNotes, componentShareFindings, sharedComponentNote } from "./analysis/results.js";
import { emptyMetrics } from "./schema.js";
import { measure } from "./complexity.js";
import { analysisOptions, sourceInfo, recordSource, recordSizeSources, sourceFindings, sourceMetrics } from "./analysis/sources.js";
import { findComponents, isReact } from "./analysis/components.js";
import { functionCollector } from "./analysis/functions.js";
import { moduleRemainder } from "./analysis/module.js";
export { findComponents } from "./analysis/components.js";
export { parseSource } from "./analysis/parser.js";
export { countSloc } from "./analysis/sources.js";

export function analyzeSource(code, filename = "input.jsx", options = {}) {
  return analyzeParsed(prepareSource(code, filename, options), filename, options);
}

function prepareSource(code, filename, options) {
  const parsed = parseSource(code, filename, options);
  if (!parsed.error) parsed.source = sourceInfo(code, parsed.ast);
  return parsed;
}

function analyzeParsed(parsed, filename, options, onFunction) {
  if (parsed.error) {
    return resultFrom(filename, emptyMetrics(), options, {
      parseError: parsed.error,
      components: [],
      react: false,
      notes: [],
    });
  }

  let metrics;
  const findings = [];
  const sources = {};
  try {
    metrics = measure(parsed.ast.program, { ...analysisOptions(options, parsed.ast, findings, sources, parsed.source), onFunction });
  } catch (error) {
    const message = error instanceof RangeError ? "File is too deeply nested to analyze" : error.message;
    return resultFrom(filename, emptyMetrics(), options, {
      parseError: message,
      components: [],
      react: false,
      notes: [],
    });
  }

  Object.assign(metrics, parsed.source.size);
  const components = findComponents(parsed.ast);
  parsed.components = components;
  metrics.components = components.length;
  for (const component of components) recordSource(sources, "components", 1, component.node);
  recordSizeSources(sources, parsed.source);
  const react = isReact(parsed.ast, metrics, options);
  const notes = buildNotes(metrics, options.noteThresholds, {
    componentNames: components.map((item) => item.name),
  });
  findings.push(...componentShareFindings(components, options.noteThresholds));
  const parseError = parsed.recovered ? parsed.recovered : null;
  if (parseError) notes.unshift("Parse recovered with errors; score may be incomplete");
  return resultFrom(filename, metrics, options, {
    parseError,
    components: components.map((item) => item.name),
    react,
    notes,
    partial: Boolean(parsed.recovered),
    findings: sourceFindings(findings, parsed.source.lines),
    metricSources: sourceMetrics(sources, parsed.source.lines),
  });
}

export function analyzeComponents(code, filename = "input.jsx", options = {}) {
  return analyzeUnits(code, filename, options, "component");
}

export function analyzeFunctions(code, filename = "input.jsx", options = {}) {
  return analyzeUnits(code, filename, options, "function");
}

function analyzeUnits(code, filename, options, kind) {
  const parsed = prepareSource(code, filename, options);
  const functions = [];
  const byFunction = kind === "function";
  const fileResult = analyzeParsed(parsed, filename, options, byFunction ? functionCollector(functions) : undefined);
  if (fileResult.parseError && !fileResult.partial) return [fileResult];
  const components = parsed.components;
  const units = byFunction ? functions : components;
  if (!units.length) return byFunction && !fileResult.parseError ? [] : [fileResult];
  const componentNodes = new Set(components.map(item => item.node));
  const context = { parsed, fileResult, options, kind, componentNodes, components };
  const results = units.map(unit => analyzeUnit(unit, context));
  if (byFunction) return results;
  const moduleRow = moduleRemainder(parsed.ast, units, fileResult, results, parsed.source, options);
  if (moduleRow) results.push(moduleRow);
  return results;
}

function analyzeUnit(unit, { parsed, fileResult, options, kind, componentNodes, components }) {
  const { node, name } = unit;
  const { lines } = parsed.source;
  const findings = [];
  const sources = {};
  let metrics;
  try {
    const settings = analysisOptions(options, parsed.ast, findings, sources, parsed.source);
    metrics = measure(node, { ...settings, context: unit.context });
  } catch (error) {
    return { ...fileResult, name, kind, parseError: error.message, partial: false, findings: [], metricSources: {} };
  }
  const { start, end } = node.loc;
  metrics.loc = end.line - start.line + 1;
  metrics.sloc = metrics.logicSloc + metrics.jsxSloc;
  metrics.components = Number(componentNodes.has(node));
  for (const key of ["components", "loc", "sloc"]) recordSource(sources, key, metrics[key], node);
  const notes = buildNotes(metrics, options.noteThresholds);
  if (parsed.recovered) notes.unshift("Parse recovered with errors; score may be incomplete");
  if (kind === "component") {
    const shared = sharedComponentNote(unit, components, options.noteThresholds);
    if (shared) notes.push(shared);
  }
  return resultFrom(fileResult.file, metrics, options, {
    name,
    kind,
    parseError: parsed.recovered || null,
    partial: Boolean(parsed.recovered),
    components: metrics.components ? [name] : [],
    react: fileResult.react,
    notes,
    findings: sourceFindings(findings, lines),
    metricSources: sourceMetrics(sources, lines),
    location: {
      start: { line: start.line, column: start.column + 1 },
      end: { line: end.line, column: end.column + 1 },
    },
  });
}
