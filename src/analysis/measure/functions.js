import { functionName, isComponentName, isMethod, containsJSX } from "./ast.js";
import { addMetric, finding, maxMetric, limit } from "./metrics.js";
import { declarePattern, declareFunctionVars } from "./scope.js";

export function walkFunction(node, nesting, state) {
  const name = state.functionNames.get(node) || functionName(node);
  state.options.onFunction?.(node, name, state.ancestors, {
    scopes: state.scopes.slice(),
    functionNames: state.functionNames,
  });
  const isComponent = noteComponent(node, name, state);
  addMetric(state, "functions", 1, node);
  if (node.loc) {
    state.functions.push(node);
    const length = node.loc.end.line - node.loc.start.line + 1;
    maxMetric(state, "maxFunctionLength", length, node);
  }
  walkBody(node, nesting, state, isComponent, name);
}

function noteComponent(node, name, state) {
  const isComponent = Boolean(name && (isComponentName(name) || (isMethod(node) && name === "render")) && containsJSX(node, true));
  if (isComponent && state.functionStack.some((frame) => frame.isComponent)) {
    addMetric(state, "nestedComponents", 1, node);
    finding(state, "nestedComponents", node, `Component ${name} is defined inside another component`,
      "Consider moving it to module scope and passing its inputs as props; nested definitions can reset child state.");
  }
  return isComponent;
}

function walkBody(node, nesting, state, isComponent, name) {
  const propCount = countProps(node);
  const bodyNesting = state.insideFunction ? nesting + 1 : 0;
  const cycBefore = state.metrics.cyclomatic;
  const cognitiveBefore = state.metrics.cognitive;
  const nestedBefore = state.nestedDecisions;
  const prevInside = state.insideFunction;
  state.insideFunction = true;
  state.scopes.push(new Map());
  if (node.id?.name) state.scopes.at(-1).set(node.id.name, node);
  for (const param of node.params || []) declarePattern(param, null, state.scopes.at(-1));
  declareFunctionVars(node.body, state);
  state.functionNodes.push(node);
  state.functionStack.push({ seenJSX: false, isComponent });
  maxMetric(state, "maxNesting", bodyNesting, node);

  state.walkValue(node.params, bodyNesting, state);
  state.walk(node.body, bodyNesting, state);

  const frame = state.functionStack.pop();
  state.functionNodes.pop();
  state.scopes.pop();
  state.insideFunction = prevInside;
  const ownDecisions = state.metrics.cyclomatic - cycBefore - (state.nestedDecisions - nestedBefore);
  state.nestedDecisions += ownDecisions;
  const mccabe = 1 + ownDecisions;
  maxMetric(state, "maxCyclomatic", mccabe, node);
  if (frame.seenJSX || frame.isComponent) {
    maxMetric(state, "maxProps", propCount, node.params?.[0] || node);
  }
  const cognitive = state.metrics.cognitive - cognitiveBefore;
  if (cognitive >= limit(state, "cognitive")) {
    finding(state, "cognitive", node, `${name || "Anonymous function"} has cognitive complexity ${cognitive} (including nested functions)`,
      "Review nested branches and mixed responsibilities; guard clauses or focused helpers may simplify this function.");
  }
  const length = node.loc ? node.loc.end.line - node.loc.start.line + 1 : 0;
  if (length >= limit(state, "maxFunctionLength")) {
    finding(state, "maxFunctionLength", node, `${name || "Anonymous function"} spans ${length} lines`,
      "Check for distinct responsibilities before extracting smaller functions; length alone is not a defect.");
  }
}

function countProps(fn) {
  const params = fn.params || [];
  if (params.length === 0) return 0;
  let first = params[0];
  if (first.type === "AssignmentPattern") first = first.left;
  if (first.type === "ObjectPattern") return first.properties.filter((prop) => prop.type !== "RestElement").length;
  return 0;
}
