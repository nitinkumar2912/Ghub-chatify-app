import { useState } from "react";
import { Mail } from "lucide-react";
import { Link } from "react-router-dom";
import AuthLayout, { FormMessage, SubmitButton } from "../components/AuthLayout";
import Field from "../components/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useSubmit } from "../hooks/useSubmit";
import { api } from "../lib/api";

export default function ForgotPasswordPage(themeProps) {
  useDocumentTitle("Reset your password · mingle");
  const [email, setEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const { submit, busy, error } = useSubmit(async () => {
    await api.post("/auth/forgot-password", { email });
    setIsSent(true);
  });

  return (
    <AuthLayout
      {...themeProps}
      title={isSent ? "Check your inbox" : "Forgot your password?"}
      subtitle={isSent ? undefined : "We’ll email you a link to choose a new one."}
    >
      {isSent ? (
        <p>
          If <strong>{email}</strong> has an account, a reset link is on its way. It works for one
          hour. Check your spam folder too.
        </p>
      ) : (
        <form onSubmit={submit}>
          <Field
            label="Email"
            icon={Mail}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <FormMessage error>{error?.message}</FormMessage>
          <SubmitButton busy={busy}>Email me a link</SubmitButton>
        </form>
      )}
      <p className="auth-switch">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthLayout>
  );
}
