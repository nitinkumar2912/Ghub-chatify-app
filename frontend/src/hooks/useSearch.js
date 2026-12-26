import { useEffect, useState } from "react";
import { api } from "../lib/api";

const IDLE = { query: "", status: "idle", results: [] };

/** Searches shortly after typing stops, and ignores answers to older questions. */
export function useSearch(path, text) {
  const query = text.trim();
  const [state, setState] = useState(IDLE);
  useEffect(() => {
    if (!path || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(path, { params: { q: query }, signal: controller.signal });
        setState({ query, status: "ready", results: data });
      } catch {
        if (!controller.signal.aborted) setState({ query, status: "error", results: [] });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, query]);

  if (!path || query.length < 2) return IDLE;
  return state.query === query ? state : { query, status: "loading", results: [] };
}
