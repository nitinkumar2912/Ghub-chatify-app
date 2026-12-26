// One JSON object per line, so Render's log search can filter by level or event.
function write(level, event, details = {}) {
  const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...details });
  if (level === "error" || level === "warn") console.error(line);
  else console.info(line);
}

export const logger = {
  info: (event, details) => write("info", event, details),
  warn: (event, details) => write("warn", event, details),
  error: (event, error, details = {}) =>
    write("error", event, { message: error?.message ?? String(error), ...details }),
};
