import { isFunctionNode, containsJSX, unwrapExpression, calleeName } from "../complexity.js";
import { DEFAULT_REACT_PACKAGES } from "../schema.js";

const WRAPPERS = new Set(["memo", "forwardRef", "lazy", "observer", "connect"]);

export function findComponents(ast) {
  const found = [];
  for (const stmt of ast.program?.body || []) collectStatement(stmt, found);
  return found;
}

function collectStatement(stmt, found) {
  if (!stmt) return;
  if (stmt.type === "ExportNamedDeclaration") {
    if (stmt.declaration) collectStatement(stmt.declaration, found);
    return;
  }
  if (stmt.type === "ExportDefaultDeclaration") {
    addComponent(stmt.declaration, "default", found);
    return;
  }
  if (stmt.type === "FunctionDeclaration" || stmt.type === "ClassDeclaration") {
    addComponent(stmt, stmt.id?.name || "default", found);
    return;
  }
  if (stmt.type === "VariableDeclaration") {
    for (const declarator of stmt.declarations) {
      const name = declarator.id?.type === "Identifier" ? declarator.id.name : "anonymous";
      addComponent(declarator.init, name, found);
    }
  }
}

function addComponent(node, fallbackName, found) {
  if (!node) return;
  if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
    if (isClassComponent(node)) found.push({ name: pickName(node, fallbackName), node });
    return;
  }
  if (isFunctionNode(node)) {
    if (containsJSX(node, true)) found.push({ name: pickName(node, fallbackName), node });
    return;
  }
  const fn = unwrapComponentInit(node);
  if (fn && containsJSX(fn, true)) found.push({ name: pickName(fn, fallbackName), node: fn });
}

function pickName(node, fallback) {
  if (fallback && fallback !== "default" && fallback !== "anonymous") return fallback;
  return node?.id?.name || fallback || "anonymous";
}

function unwrapComponentInit(node) {
  let current = unwrapExpression(node);
  while (current && (current.type === "CallExpression" || current.type === "OptionalCallExpression")) {
    const name = wrapperName(current.callee);
    if (!name || !WRAPPERS.has(name)) break;
    current = unwrapExpression(current.arguments?.[0]);
  }
  return isFunctionNode(current) ? current : null;
}

function wrapperName(callee) {
  const direct = calleeName(callee);
  if (direct) return direct;
  if (!callee) return null;
  if (callee.type === "CallExpression" || callee.type === "OptionalCallExpression") return calleeName(callee.callee);
  if (callee.type === "SequenceExpression") return calleeName(callee.expressions?.at(-1));
  return null;
}

function isClassComponent(node) {
  const superName = calleeName(node.superClass);
  if (superName === "Component" || superName === "PureComponent") return true;
  const body = node.body?.body || [];
  return body.some(
    (member) =>
      (member.type === "ClassMethod" || member.type === "ClassPrivateMethod") &&
      member.key?.name === "render" &&
      containsJSX(member),
  );
}

export function isReact(ast, metrics, options) {
  if (metrics.jsxElements > 0 || metrics.hooks > 0 || metrics.components > 0) return true;
  const packages = options.reactPackages || DEFAULT_REACT_PACKAGES;
  for (const stmt of ast.program?.body || []) {
    if (stmt.type !== "ImportDeclaration") continue;
    const source = String(stmt.source.value);
    if (packages.some((name) => source === name || source.startsWith(`${name}/`))) return true;
  }
  return false;
}
