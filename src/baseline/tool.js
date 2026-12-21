import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const require = createRequire(import.meta.url);

export const BASELINE_VERSION = 1;
// Bump when measurement/scoring semantics change, even without a package release.
export const ANALYSIS_VERSION = 3;
export const TOOL_NAME = pkg.name;

export function toolIdentity() {
  return {
    name: pkg.name,
    version: pkg.version,
    analysisVersion: ANALYSIS_VERSION,
    parserVersion: require("@babel/parser/package.json").version,
    typesVersion: require("@babel/types/package.json").version,
  };
}
