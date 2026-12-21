import { spawn } from "node:child_process";
import { editorLaunch } from "./launch.js";

export { splitEditorCommand } from "./command.js";
export { editorLaunch } from "./launch.js";

export async function openInEditor(file, location, options = {}) {
  const launch = editorLaunch(file, location, options);
  // A terminal editor shares our foreground process group. Let it handle Ctrl-C
  // without also terminating the explorer that should resume when it exits.
  const interrupt = () => {};
  if (launch.terminal) process.on("SIGINT", interrupt);
  try {
    await startEditor(launch, options);
  } finally {
    if (launch.terminal) process.off("SIGINT", interrupt);
  }
  return launch;
}

function startEditor(launch, options) {
  const start = options.spawn || spawn;
  return new Promise((resolve, reject) => {
    const child = start(launch.command, launch.args, spawnOptions(launch, options));
    child.once("error", (error) => reject(editorError(error)));
    if (launch.terminal) waitForExit(child, resolve, reject);
    else child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

function spawnOptions(launch, options) {
  return {
    cwd: options.cwd,
    env: options.env || process.env,
    shell: false,
    stdio: launch.terminal ? "inherit" : "ignore",
    detached: !launch.terminal,
  };
}

function editorError(error) {
  return new Error(`Could not launch editor: ${error.message}. Set --editor, VISUAL, or EDITOR.`);
}

function waitForExit(child, resolve, reject) {
  child.once("exit", (code, signal) => {
    if (code === 0) resolve();
    else reject(new Error(`Editor exited ${signal ? `with signal ${signal}` : `with code ${code}`}.`));
  });
}
