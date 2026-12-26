import { useState } from "react";
import { errorMessage } from "../lib/api";

/** Runs a form's request and keeps its "busy" and "error" state. */
export function useSubmit(send, fallback = "Something went wrong. Please try again.") {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await send();
    } catch (cause) {
      setError({ message: errorMessage(cause, fallback), code: cause.response?.data?.code });
    } finally {
      setBusy(false);
    }
  }
  return { submit, busy, error };
}
