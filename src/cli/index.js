import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { assertJsonConfigPath, renderConfigJson, resolveConfig } from "../config/index.js";
import { helpText } from "../report/format/index.js";
import { parseArgv } from "./arguments.js";
import { toCli, displayRootFor, publicConfig, isFile } from "./options.js";
import { buildReport, presentReport } from "./report.js";

export { parseArgv };

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

export async function main(argv = process.argv.slice(2), io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const cwd = io.cwd || process.cwd();
  try {
    const parsed = parseArgv(argv);
    if (parsed.help || parsed.version || parsed.init) {
      stdout.write(`${immediateCommand(parsed, cwd)}\n`);
      return 0;
    }
    const paths = parsed.positionals.length ? parsed.positionals : ["."];
    const config = await resolveConfig({ cwd, paths: parsed.positionals, cli: toCli(parsed), configPath: parsed.config || null });
    configureOutput(config, parsed, stdout);
    config.displayRoot = displayRootFor(paths, cwd);
    if (parsed.showConfig) {
      stdout.write(`${JSON.stringify(publicConfig(config), null, 2)}\n`);
      return 0;
    }
    validateTerminal(parsed, config, io.stdin || process.stdin, stdout);
    const oneFile = paths.length === 1 && isFile(path.resolve(cwd, paths[0]));
    const report = await buildReport(paths, config, parsed, oneFile, stderr);
    await presentReport(report, config, parsed, { ...io, stdout, stderr });
    return exitCode(report, config, oneFile);
  } catch (error) {
    stderr.write(`${error.message}\n`);
    return 1;
  }
}

function immediateCommand(parsed, cwd) {
  if (parsed.help) return helpText();
  if (parsed.version) return pkg.version;
  const target = path.resolve(cwd, parsed.initPath || parsed.positionals[0] || "react-complexity.config.json");
  assertJsonConfigPath(target);
  try {
    writeFileSync(target, renderConfigJson(), { flag: parsed.force ? "w" : "wx" });
  } catch (error) {
    if (error.code !== "EEXIST" || parsed.force) throw error;
    throw new Error(`Refusing to overwrite ${target}. Pass --force to replace it.`);
  }
  return `Wrote ${target}`;
}

function configureOutput(config, parsed, stdout) {
  const machine = config.format !== "table";
  if (machine || parsed.noColor || process.env.NO_COLOR !== undefined || !stdout.isTTY) config.color = false;
  if (parsed.color && !machine) config.color = true;
}

function validateTerminal(parsed, config, stdin, stdout) {
  if (parsed.editor !== undefined && !parsed.interactive) throw new Error("--editor requires --interactive.");
  if (!parsed.interactive) return;
  if (config.format !== "table") throw new Error("--interactive requires --format table. Omit --interactive for machine-readable output.");
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("--interactive requires an interactive terminal (stdin and stdout). Omit it for piped output.");
}

function exitCode(report, config, oneFile) {
  if (oneFile && report.errors.length && !report.shown.length) return 1;
  if (report.errors.length && config.strict) return 1;
  return report.failures.length || report.comparison?.summary.regressions ? 1 : 0;
}
