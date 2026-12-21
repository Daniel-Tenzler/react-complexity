import ignore from "ignore";
import path from "node:path";
import { lstat, readdir, realpath } from "node:fs/promises";
import { ignorePatterns } from "../config/index.js";
import { ignoredPath, loadParentGitignores, addGitignore } from "./ignore.js";

const HARD_SKIP = new Set(["node_modules", ".git"]);

export async function collectFiles(paths, config) {
  const scan = createScan(config);
  const roots = paths.length ? paths : [config.cwd];
  for (const root of roots) await collectRoot(root, roots.length, scan);
  return { files: [...new Set(scan.files)], skipped: scan.skipped };
}

function createScan(config) {
  return {
    config,
    base: ignore({ ignorecase: false }).add(ignorePatterns(config)),
    files: [],
    skipped: [],
    seen: new Set(),
  };
}

async function collectRoot(root, rootCount, scan) {
  const abs = path.resolve(scan.config.cwd, root);
  const info = await rootInfo(abs, root);
  if (info.isSymbolicLink()) {
    scan.skipped.push({ file: abs, reason: "Symbolic link" });
    return;
  }
  if (info.isFile()) return collectExplicitFile(abs, rootCount, scan);
  if (!info.isDirectory() || !(await markSeen(abs, scan.seen))) return;
  const layers = scan.config.useGitignore ? await loadParentGitignores(abs) : [];
  await walk(abs, abs, layers, scan);
}

async function collectExplicitFile(abs, rootCount, scan) {
  if (rootCount > 1 && await explicitFileIgnored(abs, scan)) return;
  scan.files.push(abs);
}

async function rootInfo(abs, root) {
  try {
    return await lstat(abs);
  } catch {
    throw new Error(`Path not found: ${root}`);
  }
}

async function walk(dir, root, layers, scan) {
  const entries = await readEntries(dir, scan);
  if (!entries) return;
  for (const entry of entries) await visit(entry, dir, root, layers, scan);
}

async function readEntries(dir, scan) {
  try {
    return await readdir(dir, { withFileTypes: true });
  } catch (error) {
    scan.skipped.push({ file: dir, reason: error.message });
    return null;
  }
}

async function visit(entry, dir, root, layers, scan) {
  if (entry.isSymbolicLink()) return;
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return visitDirectory(full, entry.name, root, layers, scan);
  if (entry.isFile()) considerFile(full, root, layers, scan);
}

async function visitDirectory(full, name, root, layers, scan) {
  if (shouldSkipDir(name, scan.config) || ignoredPath(full, root, true, scan.base, layers)) return;
  if (!(await markSeen(full, scan.seen))) return;
  const nextLayers = layers.slice();
  await addGitignore(full, nextLayers);
  await walk(full, root, nextLayers, scan);
}

function considerFile(full, root, layers, scan) {
  if (!hasExtension(path.basename(full), scan.config.extensions)) return;
  if (ignoredPath(full, root, false, scan.base, layers)) return;
  scan.files.push(full);
}

function shouldSkipDir(name, config) {
  return HARD_SKIP.has(name) || config.skipDirs.includes(name);
}

async function explicitFileIgnored(abs, scan) {
  const layers = scan.config.useGitignore ? await loadParentGitignores(path.dirname(abs)) : [];
  if (!matchesExplicitExtension(path.basename(abs), scan.config.extensions)) return false;
  return ignoredPath(abs, path.dirname(abs), false, scan.base, layers);
}

export function normalizePaths(paths) {
  if (paths == null) return ["."];
  return Array.isArray(paths) ? paths : [paths];
}

// `.d.ts` matches a configured `.ts` suffix, but directory walks still skip it
// unless `.d.ts` itself is configured. Explicit multi-path scans use the wider check.
function hasExtension(name, extensions) {
  const lower = name.toLowerCase();
  if (isSkippedDeclaration(lower, extensions)) return false;
  return matchesSuffix(lower, extensions);
}

function matchesExplicitExtension(name, extensions) {
  const lower = name.toLowerCase();
  return hasExtension(name, extensions) || matchesSuffix(lower, extensions);
}

function isSkippedDeclaration(lower, extensions) {
  return lower.endsWith(".d.ts") && !extensions.some((ext) => ext.toLowerCase() === ".d.ts");
}

function matchesSuffix(lower, extensions) {
  return extensions.some((ext) => lower.endsWith(ext.toLowerCase()));
}

async function markSeen(target, seen) {
  let real = target;
  try {
    real = await realpath(target);
  } catch {
    real = target;
  }
  if (seen.has(real)) return false;
  seen.add(real);
  return true;
}
