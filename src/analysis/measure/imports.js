import { unwrapExpression } from "./ast.js";
import { addMetric } from "./metrics.js";

export function parentHops(specifier) {
  if (typeof specifier !== "string" || !specifier.startsWith(".")) return 0;
  const path = specifier.split(/[?#]/, 1)[0];
  return path.split(/[\\/]/).filter((segment) => segment === "..").length;
}

export function specifierText(node) {
  const value = unwrapExpression(node);
  if (value?.type === "StringLiteral") return value.value;
  if (value?.type === "TemplateLiteral" && value.expressions.length === 0) return value.quasis[0]?.value?.cooked ?? null;
  return null;
}

export function noteImportPath(state, node, specifierNode) {
  const hops = parentHops(specifierText(specifierNode));
  if (hops <= 0) return;
  const located = specifierNode?.loc ? specifierNode : node;
  addMetric(state, "importHops", hops, located);
}
