import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout, { FormMessage, SubmitButton } from "../components/AuthLayout";
import Field from "../components/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useSubmit } from "../hooks/useSubmit";
import { useAuthStore } from "../store/useAuthStore";

export default function VerifyEmailPage(themeProps) {
  useDocumentTitle("Confirm your email · mingle");
  const navigate = useNavigate();
  const token = useSearchParams()[0].get("token");
  const isVerified = useAuthStore((state) => state.user?.emailVerified);
  const verifyEmail = useAuthStore((state) => state.verifyEmail);
  const [password, setPassword] = useState("");
  const { submit, busy, error } = useSubmit(async () => {
    await verifyEmail({ token, password });
    navigate("/chat", { replace: true });
  });

  if (isVerified) return <Navigate to="/chat" replace />;
  if (!token || error?.code === "LINK_INVALID") {
    return (
      <AuthLayout {...themeProps} title="This link doesn’t work">
        <p>It may have expired, or it was already used. If you confirmed before, just sign in.</p>
        <p className="muted">Otherwise sign in anyway and we’ll offer to send a new link.</p>
        <Link className="button primary block" to="/login">
          Go to sign in
        </Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      {...themeProps}
      title="Confirm your email"
      subtitle="Enter the password you chose when you signed up."
    >
      <form onSubmit={submit}>
        <Field
          label="Password"
          icon={LockKeyhole}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <FormMessage error>{error?.message}</FormMessage>
        <SubmitButton busy={busy}>Confirm and sign in</SubmitButton>
      </form>
    </AuthLayout>
  );
}
