import { existsSync } from "node:fs";

// Commands are tokenized, never evaluated by a shell. Backslashes remain literal
// so quoted Windows executable paths work just like POSIX paths.
export function splitEditorCommand(command) {
  if (typeof command !== "string" || !command.trim()) throw new Error("Editor command must not be empty.");
  if (existsSync(command)) return [command];
  const tokens = tokenize(command.trim());
  if (!tokens.length) throw new Error("Editor command must not be empty.");
  return tokens;
}

function tokenize(command) {
  const tokens = [];
  let token = "";
  let quote = null;
  for (const char of command) ({ token, quote } = takeChar(char, token, quote, tokens));
  if (quote) throw new Error("Unclosed quote in editor command.");
  if (token) tokens.push(token);
  return tokens;
}

function takeChar(char, token, quote, tokens) {
  if (quote) return quotedChar(char, token, quote);
  if (char === '"' || char === "'") return { token, quote: char };
  if (!/\s/.test(char)) return { token: token + char, quote: null };
  if (token) tokens.push(token);
  return { token: "", quote: null };
}

function quotedChar(char, token, quote) {
  if (char === quote) return { token, quote: null };
  return { token: token + char, quote };
}
