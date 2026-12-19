import { normalizePaths, collectFiles } from "./scan/files.js";
import { lstat, readFile } from "node:fs/promises";
import { analyzeFunctions, analyzeComponents, analyzeSource } from "./analyze.js";
export { collectFiles } from "./scan/files.js";
export { rankResults, failures } from "./scan/ranking.js";

export async function analyzePaths(paths, config, onProgress) {
  const list = normalizePaths(paths);
  const { files, skipped } = await collectFiles(list, config);
  const results = [];
  const errors = [];
  let index = 0;
  for (const file of files) {
    index += 1;
    if (onProgress) onProgress(index, files.length, file);
    let code;
    try {
      const info = await lstat(file);
      if (!info.isFile()) throw new Error("Not a regular file");
      if (info.size > config.maxFileBytes) {
        errors.push({
          file,
          parseError: `File exceeds maxFileBytes (${info.size} > ${config.maxFileBytes})`,
          kind: "file",
        });
        continue;
      }
      code = await readFile(file, "utf8");
    } catch (error) {
      errors.push({ file, parseError: error.message, kind: "file" });
      continue;
    }
    collectUnits(code, file, config, results, errors);
  }
  return { results, errors, filesScanned: files.length, skipped };
}

function collectUnits(code, file, config, results, errors) {
  const units = config.by === "function" ? analyzeFunctions(code, file, config)
    : config.by === "component" ? analyzeComponents(code, file, config)
    : [analyzeSource(code, file, config)];
  // Recovered parse errors affect the entire file, not just an individual row.
  const partial = units.find(unit => unit.partial && unit.parseError);
  if (partial) errors.push(partial);
  for (const unit of units) {
    if (unit.parseError && !unit.partial) {
      errors.push(unit);
      continue;
    }
    if (config.by === "function" && unit.kind !== "function") continue;
    if (config.allFiles || unit.react) results.push(unit);
  }
}
