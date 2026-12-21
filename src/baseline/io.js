import { readFile, writeFile } from "node:fs/promises";
import { validateBaseline } from "./validate.js";

export async function readBaseline(filename) {
  return validateBaseline(parseBaseline(filename, await readText(filename)));
}

export async function writeBaseline(filename, baseline, { force = false } = {}) {
  validateBaseline(baseline);
  try {
    await writeFile(filename, `${JSON.stringify(baseline, null, 2)}\n`, { flag: force ? "w" : "wx" });
  } catch (error) {
    if (error.code === "EEXIST") throw new Error(`Refusing to overwrite baseline ${filename}. Pass --force to replace it.`);
    throw new Error(`Cannot write baseline ${filename}: ${error.message}`);
  }
}

async function readText(filename) {
  try {
    return await readFile(filename, "utf8");
  } catch (error) {
    throw new Error(`Cannot read baseline ${filename}: ${error.message}`);
  }
}

function parseBaseline(filename, text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid baseline JSON in ${filename}: ${error.message}`);
  }
}
