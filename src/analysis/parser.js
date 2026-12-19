import { parse } from "@babel/parser";

const BASE_PLUGINS = ["jsx", "typescript"];

export function parseSource(code, filename, options = {}) {
  const extra = Array.isArray(options.babelPlugins) ? options.babelPlugins : [];
  const attempts = [
    [...BASE_PLUGINS, ...extra, "importAttributes", "exportDefaultFrom", "decorators-legacy", "decoratorAutoAccessors"],
    [...BASE_PLUGINS, ...extra, "importAttributes", "deprecatedImportAssert", "exportDefaultFrom", "decorators-legacy", "decoratorAutoAccessors"],
    [...BASE_PLUGINS, ...extra, ["decorators", { decoratorsBeforeExport: false }], "decoratorAutoAccessors"],
    [...BASE_PLUGINS, ...extra, ["decorators", { decoratorsBeforeExport: true }], "decoratorAutoAccessors"],
    [...BASE_PLUGINS, ...extra, "decorators-legacy"],
    [...BASE_PLUGINS, ...extra],
  ];
  let lastError = null;
  let best = null;
  for (const plugins of attempts) {
    try {
      const ast = parse(code, {
        sourceType: "unambiguous",
        sourceFilename: filename,
        plugins,
        errorRecovery: true,
        allowReturnOutsideFunction: true,
        allowUndeclaredExports: true,
        tokens: false,
      });
      const errors = ast.errors || [];
      if (!errors.length) return { ast, error: null, recovered: null };
      if (!best || errors.length < best.errors.length) best = { ast, errors };
    } catch (error) {
      lastError = error;
    }
  }
  if (best) return { ast: best.ast, error: null, recovered: best.errors[0].message };
  return { ast: null, error: lastError ? lastError.message : "Parse failed", recovered: null };
}
