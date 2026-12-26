import { useEffect, useState } from "react";
import { useSubmit } from "../hooks/useSubmit";
import { api } from "../lib/api";
import { FormMessage } from "./AuthLayout";

const COOLDOWN_SECONDS = 60;

export default function ResendVerification({ email, startCooling = false }) {
  const [secondsLeft, setSecondsLeft] = useState(startCooling ? COOLDOWN_SECONDS : 0);
  const { submit, busy, error } = useSubmit(async () => {
    await api.post("/auth/resend-verification", { email });
    setSecondsLeft(COOLDOWN_SECONDS);
  });
  useEffect(() => {
    if (!secondsLeft) return;
    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);
  return (
    <>
      <button
        className="button block"
        type="button"
        onClick={submit}
        disabled={busy || secondsLeft > 0}
      >
        {secondsLeft ? `Send again in ${secondsLeft}s` : "Send the link again"}
      </button>
      <FormMessage error>{error?.message}</FormMessage>
    </>
  );
}
