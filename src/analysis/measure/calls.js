import { calleeName, unwrapExpression, propertyName, functionName, isMethod } from "./ast.js";
import { noteImportPath } from "./imports.js";
import { addMetric, addCognitive, finding } from "./metrics.js";
import { resolveBinding } from "./scope.js";

const EFFECT_HOOKS = new Set([
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
  "useImperativeHandle",
]);

const STATE_HOOKS = new Set(["useState", "useReducer"]);

const MEMO_HOOKS = new Set(["useMemo", "useCallback"]);

const REACT_HOOKS = new Set([
  ...EFFECT_HOOKS, ...STATE_HOOKS, ...MEMO_HOOKS,
  "useContext", "useRef", "useDebugValue", "useId", "useTransition",
  "useDeferredValue", "useSyncExternalStore", "useActionState", "useOptimistic", "useEffectEvent",
]);

export function noteCall(node, nesting, state) {
  const name = calleeName(node.callee);
  const hook = hookName(node.callee, state);
  if (hook) {
    addMetric(state, "hooks", 1, node);
    if (EFFECT_HOOKS.has(hook)) {
      addMetric(state, "effects", 1, node);
      noteDeps(node, state, "effectDeps", "effectsWithoutDeps", hook === "useImperativeHandle" ? 2 : 1);
    } else if (STATE_HOOKS.has(hook)) {
      addMetric(state, "stateHooks", 1, node);
    } else if (MEMO_HOOKS.has(hook)) {
      addMetric(state, "memoHooks", 1, node);
      noteDeps(node, state, "memoDeps", null);
    } else {
      addMetric(state, "customHooks", 1, node);
    }
  }
  if (isRecursiveCall(node, state)) addCognitive(state, 1, node);
  if (name === "require") {
    addMetric(state, "imports", 1, node);
    noteImportPath(state, node, node.arguments?.[0]);
  }
  if (node.callee?.type === "Import") noteImportPath(state, node, node.arguments?.[0]);
  void nesting;
}

function noteDeps(node, state, depsKey, missingKey, index = 1) {
  const deps = node.arguments?.[index];
  const expr = unwrapExpression(deps);
  if (!deps || (expr?.type === "Identifier" && expr.name === "undefined")) {
    if (missingKey) {
      addMetric(state, missingKey, 1, node);
      finding(state, missingKey, node, `${calleeName(node.callee)} has no dependency array`,
        "This runs after every applicable render and may be intentional. Review synchronization needs; do not add an empty array without checking dependencies.");
    }
    return;
  }
  if (expr?.type === "ArrayExpression" && depsKey) {
    for (const item of expr.elements.filter((item) => item && item.type !== "SpreadElement")) addMetric(state, depsKey, 1, item);
  }
}

function isRecursiveCall(node, state) {
  const current = state.functionNodes.at(-1);
  const callee = node.callee;
  if (!current || !callee) return false;
  if (callee.type === "Identifier") return resolveBinding(state, callee.name) === current;
  if (
    (callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") &&
    !callee.computed &&
    callee.object?.type === "ThisExpression"
  ) {
    const propName = propertyName(callee.property);
    return Boolean(propName) && functionName(current) === propName && isMethod(current);
  }
  return false;
}

function hookName(callee, state) {
  if (callee?.type === "Identifier") {
    const binding = resolveBinding(state, callee.name);
    const name = binding?.kind === "react-hook" ? binding.name : callee.name;
    if (!isHookName(name, state.options.hookPattern)) return null;
    // Known React hooks bound to something else must not acquire React semantics.
    if (binding !== undefined && binding?.kind !== "react-hook" && REACT_HOOKS.has(name)) return null;
    return name;
  }
  if (!isReactMember(callee, state)) return null;
  const name = calleeName(callee);
  return isHookName(name, state.options.hookPattern) ? name : null;
}

function isReactMember(callee, state) {
  if (!["MemberExpression", "OptionalMemberExpression"].includes(callee?.type)) return false;
  if (callee.computed || callee.object?.type !== "Identifier") return false;
  const binding = resolveBinding(state, callee.object.name);
  return binding?.kind === "react-namespace" || (binding === undefined && callee.object.name === "React");
}

function isHookName(name, pattern) {
  if (!name) return false;
  try {
    return new RegExp(pattern || "^use[A-Z]").test(name);
  } catch {
    return /^use[A-Z]/.test(name);
  }
}
