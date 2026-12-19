import { VISITOR_KEYS } from "@babel/types";

export const FUNCTION_NODES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "ObjectMethod",
  "ClassMethod",
  "ClassPrivateMethod",
]);

export const TS_WRAPPERS = new Set([
  "TSAsExpression",
  "TSTypeAssertion",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSInstantiationExpression",
]);

export function propertyName(property) {
  if (property?.type === "Identifier") return property.name;
  if (property?.type === "PrivateName") return property.id?.name || null;
  return null;
}

export function isMethod(node) {
  return node.type === "ClassMethod" || node.type === "ClassPrivateMethod" || node.type === "ObjectMethod";
}

export function functionName(node) {
  if (node.id?.type === "Identifier") return node.id.name;
  if (node.key && !node.computed) {
    if (node.key.type === "Identifier") return node.key.name;
    if (node.key.type === "PrivateName") return node.key.id?.name || null;
    if (node.key.type === "StringLiteral") return node.key.value;
  }
  return null;
}

export function isComponentName(name) {
  return /^[A-Z]/.test(name);
}

export function calleeName(callee) {
  if (!callee) return null;
  if (callee.type === "Identifier") return callee.name;
  if (
    (callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") &&
    !callee.computed &&
    callee.property?.type === "Identifier"
  ) {
    return callee.property.name;
  }
  return null;
}

export function isFunctionNode(node) {
  return Boolean(node && FUNCTION_NODES.has(node.type));
}

export function unwrapExpression(node) {
  let current = node;
  while (current && TS_WRAPPERS.has(current.type)) current = current.expression;
  return current;
}

export function containsJSX(node, stopAtFunction = false) {
  const pending = [node];
  while (pending.length) {
    const current = pending.pop();
    if (typeof current?.type !== "string") continue;
    if (stopAtFunction && current !== node && isFunctionNode(current)) continue;
    if (current.type === "JSXElement" || current.type === "JSXFragment") return true;
    enqueueChildren(current, pending);
  }
  return false;
}

function enqueueChildren(node, pending) {
  if (node.type.startsWith("TS")) {
    if (TS_WRAPPERS.has(node.type)) pending.push(node.expression);
    return;
  }
  for (const key of VISITOR_KEYS[node.type] || []) {
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) pending.push(child);
    } else if (value) pending.push(value);
  }
}
