import { metricSourceEntries, relativeName } from "../format/index.js";
import { openInEditor } from "../editor/index.js";

export const DETAIL_HELP = "o opens this entry · o N opens finding N · o sN opens metric source sN · b back to rankings · q quit";

function editorLocation({ selected, config, errors }, token) {
  const fallback = selected.location?.start || { line: 1, column: 1 };
  if (!token) return fallback;
  const source = token.startsWith("s");
  const number = Number(source ? token.slice(1) : token);
  const items = source ? metricSourceEntries(selected, config) : selected.findings;
  const finding = items?.[number - 1];
  if (finding) return finding.location.start || fallback;
  errors.write(source ? "Choose a valid metric source number from this entry.\n" : "Choose a valid finding number from this entry.\n");
}

export async function handleDetail(session, command) {
  const { input, output, errors, rl, io, selected, config } = session;
  if (!/^o(?:\s+s?\d+)?$/.test(command)) return output.write(`${DETAIL_HELP}\n`);
  const location = editorLocation(session, command.slice(1).trim());
  if (!location) return;
  const wasRaw = input.isRaw;
  rl?.pause();
  if (rl && wasRaw) input.setRawMode(false);
  try {
    await (io.openEditor || openInEditor)(selected.file, location, { editor: io.editor, cwd: config.cwd });
    output.write(`Editor launched: ${relativeName({ file: selected.file }, config)}:${location.line}:${location.column}\n`);
  } catch (error) {
    errors.write(`${error.message}\n`);
  } finally {
    if (rl && !rl.closed && wasRaw) input.setRawMode(true);
    rl?.resume();
  }
}
