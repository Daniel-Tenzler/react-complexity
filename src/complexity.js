import { emptyMetrics } from "./schema.js";
import { declareStatements } from "./complexity/scope.js";
import { measureLines, classifySpan } from "./complexity/size.js";
import { TS_WRAPPERS, FUNCTION_NODES } from "./complexity/ast.js";
import { maxMetric, addCognitive, addCyclomatic, countsAsDecision, addMetric } from "./complexity/metrics.js";
import { walkIf, walkSwitch, walkTry, walkLogical, walkLoop } from "./complexity/flow.js";
import { noteCall } from "./complexity/calls.js";
import { noteImportPath } from "./complexity/imports.js";
import { walkJsxElement, walkJsxFragment } from "./complexity/jsx.js";
import { walkFunction } from "./complexity/functions.js";
import { VISITOR_KEYS } from "@babel/types";
export { calleeName, unwrapExpression, containsJSX, isFunctionNode } from "./complexity/ast.js";

const LOOP_NODES = new Set([
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "WhileStatement",
  "DoWhileStatement",
]);

const SKIP_WALK_KEYS = new Set(["typeAnnotation", "returnType", "typeParameters", "predicate"]);

export function measure(program, options, skipNodes) {
  const metrics = emptyMetrics();
  const state = {
    walk,
    walkValue,
    metrics,
    options,
    insideFunction: false,
    functionNodes: [],
    functionStack: [],
    scopes: options.context?.scopes.slice() ?? [new Map()],
    ancestors: options.onFunction ? [] : null,
    jsxDepth: 0,
    renderDepth: 0,
    markup: new Set(),
    functions: [],
    skipNodes: skipNodes || null,
    nestedDecisions: 0,
    functionNames: options.context?.functionNames ?? new WeakMap(),
  };
  if (!options.context) declareStatements(options.program?.body || (program.type === "Program" ? program.body : []), state);
  walk(program, 0, state);
  if (options.columns) measureLines(program, state);
  return metrics;
}

function walk(node, nesting, state) {
  if (!node || state.skipNodes?.has(node)) return;
  if (state.options.columns && node.loc) {
    if (node.type === "JSXElement" || node.type === "JSXFragment") classifySpan(node, true, state);
    if (node.type === "JSXExpressionContainer" || node.type === "JSXSpreadAttribute" || node.type === "JSXSpreadChild") {
      classifySpan(node, false, state);
    }
  }
  const map = (node.type === "CallExpression" || node.type === "OptionalCallExpression") &&
    ["map", "flatMap"].includes(node.callee.property?.name);
  const control = map || node.type === "ConditionalExpression" || node.type === "LogicalExpression";
  if (control) state.renderDepth++;
  state.ancestors?.push(node);
  walkNode(node, nesting, state);
  state.ancestors?.pop();
  if (control) state.renderDepth--;
}

function walkTypeScript(node, nesting, state) {
  if (TS_WRAPPERS.has(node.type)) return walk(node.expression, nesting, state);
  if (node.type === "TSParameterProperty") return walk(node.parameter, nesting, state);
  if (node.type === "TSEnumDeclaration") {
    for (const member of node.members || []) walk(member?.initializer, nesting, state);
  }
}

function noteImports(node, state) {
  if (node.importKind === "type") return;
  const specifiers = node.specifiers || [];
  if (!specifiers.length) addMetric(state, "imports", 1, node);
  let runtime = !specifiers.length;
  for (const spec of specifiers) {
    if (spec.importKind === "type") continue;
    runtime = true;
    addMetric(state, "imports", 1, spec);
  }
  if (runtime) noteImportPath(state, node, node.source);
}

function noteExportSource(node, state) {
  if (node.exportKind === "type") return;
  noteImportPath(state, node, node.source);
}

function walkAssignment(node, nesting, state) {
  if (["&&=", "||=", "??="].includes(node.operator)) {
    const logicalOp = node.operator.slice(0, -1);
    if (logicalOp !== "??") addCognitive(state, 1 + nesting, node);
    if (countsAsDecision(logicalOp, state.options)) addCyclomatic(state, 1, node);
  }
  walkChildren(node, nesting, state);
}

function walkNode(node, nesting, state) {
  if (typeof node.type !== "string" || node.declare) return;
  if (node.type.startsWith("TS")) return walkTypeScript(node, nesting, state);

  maxMetric(state, "maxNesting", nesting, node);

  switch (node.type) {
    case "BlockStatement":
      state.scopes.push(new Map());
      declareStatements(node.body, state);
      for (const statement of node.body) walk(statement, nesting, state);
      state.scopes.pop();
      return;
    case "IfStatement":
      walkIf(node, nesting, state);
      return;
    case "ConditionalExpression":
      addCognitive(state, 1 + nesting, node);
      addCyclomatic(state, 1, node);
      walk(node.test, nesting, state);
      walk(node.consequent, nesting + 1, state);
      walk(node.alternate, nesting + 1, state);
      return;
    case "SwitchStatement":
      walkSwitch(node, nesting, state);
      return;
    case "TryStatement":
      walkTry(node, nesting, state);
      return;
    case "LogicalExpression":
      walkLogical(node, nesting, state);
      return;
    case "AssignmentExpression":
      walkAssignment(node, nesting, state);
      return;
    case "VariableDeclarator":
      walk(node.id, nesting, state);
      walk(node.init, nesting, state);
      return;
    case "BreakStatement":
    case "ContinueStatement":
      if (node.label) addCognitive(state, 1 + nesting, node);
      return;
    case "CallExpression":
    case "OptionalCallExpression":
      noteCall(node, nesting, state);
      walk(node.callee, nesting, state);
      for (const arg of node.arguments || []) walk(arg, nesting, state);
      return;
    case "ImportDeclaration":
      noteImports(node, state);
      return;
    case "ExportNamedDeclaration":
    case "ExportAllDeclaration":
      noteExportSource(node, state);
      walkChildren(node, nesting, state);
      return;
    case "ImportExpression":
      noteImportPath(state, node, node.source);
      walk(node.source, nesting, state);
      walk(node.options, nesting, state);
      return;
    case "JSXElement":
      walkJsxElement(node, nesting, state);
      return;
    case "JSXFragment":
      walkJsxFragment(node, nesting, state);
      return;
    default:
      break;
  }

  if (FUNCTION_NODES.has(node.type)) {
    walkFunction(node, nesting, state);
    return;
  }

  walkChildren(node, nesting, state);
}

function walkChildren(node, nesting, state) {
  if (LOOP_NODES.has(node.type)) {
    walkLoop(node, nesting, state);
    return;
  }
  const keys = VISITOR_KEYS[node.type];
  if (!keys) return;
  for (const key of keys) {
    if (SKIP_WALK_KEYS.has(key)) continue;
    walkValue(node[key], nesting, state);
  }
}

function walkValue(value, nesting, state) {
  if (Array.isArray(value)) {
    for (const child of value) walk(child, nesting, state);
    return;
  }
  walk(value, nesting, state);
}
