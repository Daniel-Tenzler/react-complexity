import { existsSync } from "node:fs";
import path from "node:path";
import { splitEditorCommand } from "./command.js";

const SUPPORTED = "code, code-insiders, cursor, zed, subl, vim, nvim, vi, or nano";
const GUI_NAMES = new Set(["code", "code-insiders", "cursor"]);

const EDITORS = {
  code: { args: vscodeArgs },
  "code-insiders": { args: vscodeArgs },
  cursor: { args: vscodeArgs },
  subl: { args: locationArgs },
  sublime_text: { args: locationArgs },
  zed: { args: locationArgs },
  vim: { terminal: true, args: vimArgs },
  nvim: { terminal: true, args: vimArgs },
  vi: { terminal: true, args: vimArgs },
  nano: { terminal: true, args: nanoArgs },
};

const WINDOWS_APPS = {
  code: { binary: "Code.exe", folder: "Microsoft VS Code" },
  "code-insiders": { binary: "Code - Insiders.exe", folder: "Microsoft VS Code Insiders" },
  cursor: { binary: "Cursor.exe", folder: "cursor" },
};

export function editorLaunch(file, location = {}, options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const [command, ...extra] = splitEditorCommand(chosenEditor(options, env));
  const name = editorName(command);
  const spec = EDITORS[name];
  if (!spec) throw new Error(`Unsupported editor "${name}". Use ${SUPPORTED} (or a path to one).`);
  const line = positiveInt(location.line);
  const column = positiveInt(location.column);
  const target = path.resolve(options.cwd || process.cwd(), file);
  return {
    command: resolveExecutable(command, name, platform, env, options.exists || existsSync),
    args: [...extra, ...spec.args(target, line, column)],
    terminal: Boolean(spec.terminal),
    target,
    line,
    column,
  };
}

function chosenEditor(options, env) {
  return options.editor ?? (env.VISUAL?.trim() || env.EDITOR?.trim() || "code");
}

function editorName(command) {
  return path.win32.basename(command).replace(/\.(exe|cmd|bat)$/i, "").toLowerCase();
}

function positiveInt(value) {
  return Number.isInteger(value) && value > 0 ? value : 1;
}

function vscodeArgs(target, line, column) {
  return ["--reuse-window", "--goto", `${target}:${line}:${column}`];
}

function locationArgs(target, line, column) {
  return [`${target}:${line}:${column}`];
}

function vimArgs(target, line, column) {
  return [`+call cursor(${line},${column})`, "--", target];
}

function nanoArgs(target, line, column) {
  return [`+${line},${column}`, "--", target];
}

function resolveExecutable(command, name, platform, env, exists) {
  if (platform === "win32" && GUI_NAMES.has(name)) return windowsGuiExecutable(command, name, env, exists);
  if (/\.(cmd|bat)$/i.test(command)) {
    throw new Error("Batch editor commands are not supported. Specify the editor executable instead.");
  }
  return command;
}

function windowsGuiExecutable(command, name, env, exists) {
  if (/\.exe$/i.test(command)) return command;
  const app = WINDOWS_APPS[name];
  const found = guiCandidates(command, name, app, env, exists).find((candidate) => exists(candidate));
  if (!found) throw new Error(`Cannot locate ${app.binary}. Pass --editor with its full .exe path, or choose another installed editor.`);
  return found;
}

function guiCandidates(command, name, app, env, exists) {
  const candidates = [];
  if (/[\\/]/.test(command)) candidates.push(path.win32.resolve(path.win32.dirname(command), "..", app.binary));
  for (const dir of pathEntries(env)) pushPathCandidate(candidates, dir, name, app, exists);
  if (env.LOCALAPPDATA) candidates.push(path.win32.join(env.LOCALAPPDATA, "Programs", app.folder, app.binary));
  for (const root of programRoots(env)) candidates.push(path.win32.join(root, app.folder, app.binary));
  return candidates;
}

function pathEntries(env) {
  return (env.PATH || env.Path || "").split(";").filter(Boolean);
}

function pushPathCandidate(candidates, dir, name, app, exists) {
  const clean = dir.replace(/^"|"$/g, "");
  candidates.push(path.win32.join(clean, app.binary));
  if (exists(path.win32.join(clean, `${name}.cmd`))) candidates.push(path.win32.resolve(clean, "..", app.binary));
}

function programRoots(env) {
  return [env.ProgramFiles, env["ProgramFiles(x86)"]].filter(Boolean);
}
