import { VISITOR_KEYS } from "@babel/types";
import { declareStatements } from "./scope.js";
import { classifySpan } from "./size.js";
import { TS_WRAPPERS, FUNCTION_NODES } from "./ast.js";
import { maxMetric, addCognitive, addCyclomatic, countsAsDecision, addMetric } from "./metrics.js";
import { walkIf, walkSwitch, walkTry, walkLogical, walkLoop } from "./flow.js";
import { noteCall } from "./calls.js";
import { noteImportPath } from "./imports.js";
import { walkJsxElement, walkJsxFragment } from "./jsx.js";
import { walkFunction } from "./functions.js";

const SKIP_WALK_KEYS = new Set(["typeAnnotation", "returnType", "typeParameters", "predicate"]);
const RENDER_CALLS = new Set(["map", "flatMap"]);
const MARKUP_NODES = new Set(["JSXElement", "JSXFragment"]);
const LOGIC_NODES = new Set(["JSXExpressionContainer", "JSXSpreadAttribute", "JSXSpreadChild"]);
const ASSIGNMENT_OPS = new Set(["&&=", "||=", "??="]);

const NODE_WALKERS = {
  BlockStatement: walkBlock,
  IfStatement: walkIf,
  ConditionalExpression: walkConditional,
  SwitchStatement: walkSwitch,
  TryStatement: walkTry,
  LogicalExpression: walkLogical,
  AssignmentExpression: walkAssignment,
  VariableDeclarator: walkVariable,
  BreakStatement: walkJump,
  ContinueStatement: walkJump,
  CallExpression: walkCall,
  OptionalCallExpression: walkCall,
  ImportDeclaration: noteImports,
  ExportNamedDeclaration: walkExport,
  ExportAllDeclaration: walkExport,
  ImportExpression: walkImport,
  JSXElement: walkJsxElement,
  JSXFragment: walkJsxFragment,
  ForStatement: walkLoop,
  ForInStatement: walkLoop,
  ForOfStatement: walkLoop,
  WhileStatement: walkLoop,
  DoWhileStatement: walkLoop,
};

export function prepareState(metrics, options, skipNodes) {
  return {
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
}

export function walk(node, nesting, state) {
  if (!node || state.skipNodes?.has(node)) return;
  classifyNode(node, state);
  const control = isRenderControl(node);
  if (control) state.renderDepth++;
  state.ancestors?.push(node);
  walkNode(node, nesting, state);
  state.ancestors?.pop();
  if (control) state.renderDepth--;
}

function classifyNode(node, state) {
  if (!state.options.columns || !node.loc) return;
  if (MARKUP_NODES.has(node.type)) classifySpan(node, true, state);
  if (LOGIC_NODES.has(node.type)) classifySpan(node, false, state);
}

function isRenderControl(node) {
  if (node.type === "ConditionalExpression" || node.type === "LogicalExpression") return true;
  if (node.type !== "CallExpression" && node.type !== "OptionalCallExpression") return false;
  return RENDER_CALLS.has(node.callee.property?.name);
}

function walkNode(node, nesting, state) {
  if (typeof node.type !== "string" || node.declare) return;
  if (node.type.startsWith("TS")) return walkTypeScript(node, nesting, state);
  maxMetric(state, "maxNesting", nesting, node);
  const visit = NODE_WALKERS[node.type];
  if (visit) return visit(node, nesting, state);
  if (FUNCTION_NODES.has(node.type)) return walkFunction(node, nesting, state);
  walkChildren(node, nesting, state);
}

function walkTypeScript(node, nesting, state) {
  if (TS_WRAPPERS.has(node.type)) return walk(node.expression, nesting, state);
  if (node.type === "TSParameterProperty") return walk(node.parameter, nesting, state);
  if (node.type !== "TSEnumDeclaration") return;
  for (const member of node.members || []) walk(member?.initializer, nesting, state);
}

function walkBlock(node, nesting, state) {
  state.scopes.push(new Map());
  declareStatements(node.body, state);
  for (const statement of node.body) walk(statement, nesting, state);
  state.scopes.pop();
}

function walkConditional(node, nesting, state) {
  addCognitive(state, 1 + nesting, node);
  addCyclomatic(state, 1, node);
  walk(node.test, nesting, state);
  walk(node.consequent, nesting + 1, state);
  walk(node.alternate, nesting + 1, state);
}

function walkAssignment(node, nesting, state) {
  if (ASSIGNMENT_OPS.has(node.operator)) noteAssignment(node, nesting, state);
  walkChildren(node, nesting, state);
}

function noteAssignment(node, nesting, state) {
  const logicalOp = node.operator.slice(0, -1);
  if (logicalOp !== "??") addCognitive(state, 1 + nesting, node);
  if (countsAsDecision(logicalOp, state.options)) addCyclomatic(state, 1, node);
}

function walkVariable(node, nesting, state) {
  walk(node.id, nesting, state);
  walk(node.init, nesting, state);
}

function walkJump(node, nesting, state) {
  if (node.label) addCognitive(state, 1 + nesting, node);
}

function walkCall(node, nesting, state) {
  noteCall(node, nesting, state);
  walk(node.callee, nesting, state);
  for (const arg of node.arguments || []) walk(arg, nesting, state);
}

function noteImports(node, _nesting, state) {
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

function walkExport(node, nesting, state) {
  if (node.exportKind !== "type") noteImportPath(state, node, node.source);
  walkChildren(node, nesting, state);
}

function walkImport(node, nesting, state) {
  noteImportPath(state, node, node.source);
  walk(node.source, nesting, state);
  walk(node.options, nesting, state);
}

function walkChildren(node, nesting, state) {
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
