import path from "node:path";
import { existsSync, readFileSync, lstatSync } from "node:fs";

export const CONFIG_FILES = [
  "react-complexity.config.json",
  ".react-complexity.json",
];

export function assertJsonConfigPath(filePath) {
  if (path.extname(filePath).toLowerCase() !== ".json") {
    throw new Error(`Only JSON configuration files (.json) are supported: ${filePath}`);
  }
}

export async function loadConfigFile(filePath) {
  assertJsonConfigPath(filePath);
  if (!existsSync(filePath)) throw new Error(`Config not found: ${filePath}`);
  return parseJsonConfig(readFileSync(filePath, "utf8"), filePath);
}

export function findConfigFile(cwd, paths = []) {
  const dirs = [];
  for (const entry of paths) {
    const abs = path.resolve(cwd, entry);
    const stat = lstatSync(abs, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink()) continue;
    dirs.push(...ancestorsUntilGit(stat.isDirectory() ? abs : path.dirname(abs)));
  }
  dirs.push(...ancestorsUntilGit(cwd));
  for (const dir of new Set(dirs)) {
    const config = configInDirectory(dir);
    if (config) return config;
  }
  return null;
}

function configInDirectory(dir) {
  for (const name of CONFIG_FILES) {
    const candidate = path.join(dir, name);
    if (lstatSync(candidate, { throwIfNoEntry: false })?.isFile()) return candidate;
  }
  const pkgPath = path.join(dir, "package.json");
  if (!lstatSync(pkgPath, { throwIfNoEntry: false })?.isFile()) return null;
  try {
    const pkg = JSON.parse(stripJsonComments(readFileSync(pkgPath, "utf8")));
    return pkg.reactComplexity && typeof pkg.reactComplexity === "object" ? pkgPath : null;
  } catch {
    return null;
  }
}

function ancestorsUntilGit(start) {
  const chain = [start];
  let dir = start;
  if (existsSync(path.join(dir, ".git"))) return chain;
  for (let i = 0; i < 16; i++) {
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
    chain.push(dir);
    if (existsSync(path.join(dir, ".git"))) return chain;
  }
  return [start];
}

const KNOWN_CONFIG_KEYS = new Set([
  "extensions",
  "ignore",
  "includeTests",
  "includeStories",
  "useGitignore",
  "allFiles",
  "skipDirs",
  "maxFileBytes",
  "countLogical",
  "countNullish",
  "hookPattern",
  "reactPackages",
  "babelPlugins",
  "weights",
  "baselines",
  "replaceWeights",
  "sort",
  "reverse",
  "top",
  "minScore",
  "format",
  "columns",
  "by",
  "color",
  "quiet",
  "verbose",
  "compact",
  "failOn",
  "thresholds",
  "noteThresholds",
  "strict",
  "$schema",
]);

export function assertKnownConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("Config must be an object");
  }
  for (const key of Object.keys(config)) {
    if (!KNOWN_CONFIG_KEYS.has(key)) throw new Error(`Unknown config key "${key}". Run --help for options.`);
  }
}

function parseJsonConfig(text, filePath) {
  try {
    const value = JSON.parse(stripJsonComments(text));
    if (path.basename(filePath) === "package.json") return value.reactComplexity || {};
    return value;
  } catch (error) {
    throw new Error(`Invalid JSON in ${filePath}: ${error.message}`);
  }
}

function stripJsonComments(text) {
  return text.replace(/\\"|"(?:\\.|[^"\\])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (match, comment) => (comment ? "" : match));
}
