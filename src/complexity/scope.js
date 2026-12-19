import { DEFAULT_REACT_PACKAGES } from "../schema.js";
import { unwrapExpression, isFunctionNode, calleeName } from "./ast.js";
import { VISITOR_KEYS } from "@babel/types";

export function resolveBinding(state, name) {
  for (let i = state.scopes.length - 1; i >= 0; i--) {
    if (state.scopes[i].has(name)) return state.scopes[i].get(name);
  }
  return undefined;
}

export function declarePattern(pattern, value, scope) {
  if (!pattern) return;
  if (pattern.type === "Identifier") scope.set(pattern.name, value);
  else if (pattern.type === "AssignmentPattern") declarePattern(pattern.left, value, scope);
  else if (pattern.type === "RestElement") declarePattern(pattern.argument, value, scope);
  else if (pattern.type === "ObjectPattern") {
    for (const prop of pattern.properties) declarePattern(prop.value || prop.argument, value, scope);
  } else if (pattern.type === "ArrayPattern") {
    for (const element of pattern.elements) declarePattern(element, value, scope);
  }
}

export function declareStatements(statements, state) {
  const scope = state.scopes.at(-1);
  for (const statement of statements || []) {
    const stmt = statement.declaration || statement;
    switch (stmt.type) {
      case "ImportDeclaration":
        declareImports(stmt, scope, state.options.reactPackages || DEFAULT_REACT_PACKAGES);
        break;
      case "FunctionDeclaration":
      case "ClassDeclaration":
        if (stmt.id) scope.set(stmt.id.name, stmt);
        break;
      case "VariableDeclaration":
        for (const item of stmt.declarations) declareVariable(item, scope, state.functionNames);
        break;
    }
  }
}

function declareImports(stmt, scope, packages) {
  const source = String(stmt.source.value);
  const react = packages.some(pkg => source === pkg || source.startsWith(`${pkg}/`));
  for (const spec of stmt.specifiers || []) {
    const runtime = stmt.importKind !== "type" && spec.importKind !== "type";
    const name = spec.imported?.name || spec.imported?.value;
    const kind = name ? "react-hook" : "react-namespace";
    scope.set(spec.local.name, react && runtime ? { kind, name } : null);
  }
}

function declareVariable(item, scope, names) {
  let fn = unwrapExpression(item.init);
  declarePattern(item.id, isFunctionNode(fn) ? fn : null, scope);
  if (item.id.type !== "Identifier") return;
  while (fn?.type === "CallExpression" && ["memo", "forwardRef", "observer"].includes(calleeName(fn.callee))) {
    fn = unwrapExpression(fn.arguments[0]);
  }
  if (isFunctionNode(fn)) names.set(fn, item.id.name);
}

export function declareFunctionVars(node, state) {
  if (!node || isFunctionNode(node) || node.type === "ClassDeclaration" || node.type === "ClassExpression") return;
  if (node.type === "VariableDeclaration" && node.kind === "var") {
    declareStatements([node], state);
  }
  for (const key of VISITOR_KEYS[node.type] || []) {
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) declareFunctionVars(child, state);
    } else declareFunctionVars(value, state);
  }
}
