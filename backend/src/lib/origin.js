/**
 * Browsers always send Origin on cross-site writes and WebSocket handshakes. Requests without
 * it come from tools such as curl, which cannot carry another person's cookies.
 */
export function isOriginAllowed(origin, host, allowedOrigins) {
  if (!origin || allowedOrigins.includes(origin)) return true;
  try {
    // The page and the API are served by the same deployment.
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
