import { VISITOR_KEYS } from "@babel/types";
import { DEFAULT_REACT_PACKAGES } from "../../model/index.js";
import { unwrapExpression, isFunctionNode, calleeName } from "./ast.js";

export function isReactPackage(source, packages) {
  return packages.some((name) => source === name || source.startsWith(`${name}/`));
}

const COMPONENT_WRAPPERS = new Set(["memo", "forwardRef", "observer"]);
const PATTERN_BINDINGS = {
  Identifier(pattern, value, scope) {
    scope.set(pattern.name, value);
  },
  AssignmentPattern(pattern, value, scope) {
    declarePattern(pattern.left, value, scope);
  },
  RestElement(pattern, value, scope) {
    declarePattern(pattern.argument, value, scope);
  },
  ObjectPattern(pattern, value, scope) {
    for (const prop of pattern.properties) declarePattern(prop.value || prop.argument, value, scope);
  },
  ArrayPattern(pattern, value, scope) {
    for (const element of pattern.elements) declarePattern(element, value, scope);
  },
};
const STATEMENT_BINDINGS = {
  ImportDeclaration: declareImportStatement,
  FunctionDeclaration: declareName,
  ClassDeclaration: declareName,
  VariableDeclaration: declareVariables,
};

export function resolveBinding(state, name) {
  for (let i = state.scopes.length - 1; i >= 0; i--) {
    if (state.scopes[i].has(name)) return state.scopes[i].get(name);
  }
  return undefined;
}

export function declarePattern(pattern, value, scope) {
  PATTERN_BINDINGS[pattern?.type]?.(pattern, value, scope);
}

export function declareStatements(statements, state) {
  const scope = state.scopes.at(-1);
  for (const statement of statements || []) {
    const stmt = statement.declaration || statement;
    STATEMENT_BINDINGS[stmt.type]?.(stmt, scope, state);
  }
}

function declareImportStatement(stmt, scope, state) {
  declareImports(stmt, scope, state.options.reactPackages || DEFAULT_REACT_PACKAGES);
}

function declareName(stmt, scope) {
  if (stmt.id) scope.set(stmt.id.name, stmt);
}

function declareVariables(stmt, scope, state) {
  for (const item of stmt.declarations) declareVariable(item, scope, state.functionNames);
}

function declareImports(stmt, scope, packages) {
  const react = isReactPackage(String(stmt.source.value), packages);
  for (const spec of stmt.specifiers || []) scope.set(spec.local.name, importBinding(stmt, spec, react));
}

function importBinding(stmt, spec, react) {
  if (!react || stmt.importKind === "type" || spec.importKind === "type") return null;
  const name = spec.imported?.name || spec.imported?.value;
  return { kind: name ? "react-hook" : "react-namespace", name };
}

function declareVariable(item, scope, names) {
  const init = unwrapExpression(item.init);
  declarePattern(item.id, isFunctionNode(init) ? init : null, scope);
  const fn = unwrapWrappers(init);
  if (item.id.type === "Identifier" && isFunctionNode(fn)) names.set(fn, item.id.name);
}

function unwrapWrappers(fn) {
  let current = fn;
  while (current?.type === "CallExpression" && COMPONENT_WRAPPERS.has(calleeName(current.callee))) {
    current = unwrapExpression(current.arguments[0]);
  }
  return current;
}

export function declareFunctionVars(node, state) {
  if (skipsFunctionVars(node)) return;
  if (node.type === "VariableDeclaration" && node.kind === "var") declareStatements([node], state);
  for (const key of VISITOR_KEYS[node.type] || []) visitBindingValue(node[key], state);
}

function skipsFunctionVars(node) {
  return !node || isFunctionNode(node) || node.type === "ClassDeclaration" || node.type === "ClassExpression";
}

function visitBindingValue(value, state) {
  if (!Array.isArray(value)) return declareFunctionVars(value, state);
  for (const child of value) declareFunctionVars(child, state);
}
