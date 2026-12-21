import { emptyMetrics } from "../../model/index.js";
import { declareStatements, isReactPackage } from "./scope.js";
import { measureLines } from "./size.js";
import { prepareState, walk } from "./walk.js";

export { calleeName, unwrapExpression, containsJSX, isFunctionNode } from "./ast.js";
export { isReactPackage };

export function measure(program, options, skipNodes) {
  const metrics = emptyMetrics();
  const state = prepareState(metrics, options, skipNodes);
  if (!options.context) declareStatements(programBody(program, options), state);
  walk(program, 0, state);
  if (options.columns) measureLines(program, state);
  return metrics;
}

function programBody(program, options) {
  return options.program?.body || (program.type === "Program" ? program.body : []);
}
