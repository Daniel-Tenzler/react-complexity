import { isFunctionNode, containsJSX, unwrapExpression, calleeName, isReactPackage } from "./measure/index.js";
import { DEFAULT_REACT_PACKAGES } from "../model/index.js";

const WRAPPERS = new Set(["memo", "forwardRef", "lazy", "observer", "connect"]);
const CLASS_BASES = new Set(["Component", "PureComponent"]);
const COLLECTORS = {
  ExportNamedDeclaration(stmt, found) {
    if (stmt.declaration) collectStatement(stmt.declaration, found);
  },
  ExportDefaultDeclaration(stmt, found) {
    addComponent(stmt.declaration, "default", found);
  },
  FunctionDeclaration: addDeclared,
  ClassDeclaration: addDeclared,
  VariableDeclaration(stmt, found) {
    for (const declarator of stmt.declarations) addComponent(declarator.init, declaratorName(declarator), found);
  },
};

export function findComponents(ast) {
  const found = [];
  for (const stmt of ast.program?.body || []) collectStatement(stmt, found);
  return found;
}

function collectStatement(stmt, found) {
  if (!stmt) return;
  COLLECTORS[stmt.type]?.(stmt, found);
}

function addDeclared(stmt, found) {
  addComponent(stmt, stmt.id?.name || "default", found);
}

function declaratorName(declarator) {
  return declarator.id?.type === "Identifier" ? declarator.id.name : "anonymous";
}

function addComponent(node, fallbackName, found) {
  if (!node) return;
  if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
    if (isClassComponent(node)) found.push({ name: pickName(node, fallbackName), node });
    return;
  }
  const fn = isFunctionNode(node) ? node : unwrapComponentInit(node);
  if (fn && containsJSX(fn, true)) found.push({ name: pickName(fn, fallbackName), node: fn });
}

function pickName(node, fallback) {
  if (fallback && fallback !== "default" && fallback !== "anonymous") return fallback;
  return node?.id?.name || fallback || "anonymous";
}

function unwrapComponentInit(node) {
  let current = unwrapExpression(node);
  while (current && isWrapperCall(current)) current = unwrapExpression(current.arguments?.[0]);
  return isFunctionNode(current) ? current : null;
}

function isWrapperCall(node) {
  return (node.type === "CallExpression" || node.type === "OptionalCallExpression") && WRAPPERS.has(wrapperName(node.callee));
}

function wrapperName(callee) {
  return calleeName(callee) || nestedWrapperName(callee);
}

function nestedWrapperName(callee) {
  if (!callee) return null;
  if (callee.type === "CallExpression" || callee.type === "OptionalCallExpression") return calleeName(callee.callee);
  if (callee.type === "SequenceExpression") return calleeName(callee.expressions?.at(-1));
  return null;
}

function isClassComponent(node) {
  if (CLASS_BASES.has(calleeName(node.superClass))) return true;
  return (node.body?.body || []).some((member) => isRenderMethod(member) && containsJSX(member));
}

function isRenderMethod(member) {
  return (member.type === "ClassMethod" || member.type === "ClassPrivateMethod") && member.key?.name === "render";
}

export function isReact(ast, metrics, options) {
  if (metrics.jsxElements > 0 || metrics.hooks > 0 || metrics.components > 0) return true;
  const packages = options.reactPackages || DEFAULT_REACT_PACKAGES;
  return (ast.program?.body || []).some((stmt) => isReactImport(stmt, packages));
}

function isReactImport(stmt, packages) {
  return stmt.type === "ImportDeclaration" && isReactPackage(String(stmt.source.value), packages);
}
