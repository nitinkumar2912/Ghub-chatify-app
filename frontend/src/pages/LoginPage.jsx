import { useState } from "react";
import { LockKeyhole, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import AuthLayout, { FormMessage, SubmitButton } from "../components/AuthLayout";
import Field from "../components/Field";
import ResendVerification from "../components/ResendVerification";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useSubmit } from "../hooks/useSubmit";
import { useAuthStore } from "../store/useAuthStore";

export default function LoginPage(themeProps) {
  useDocumentTitle("Sign in · mingle");
  const login = useAuthStore((state) => state.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { submit, busy, error } = useSubmit(() => login({ email, password }));

  return (
    <AuthLayout {...themeProps} title="Welcome back" subtitle="Pick up where you left off.">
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
        <Field
          label="Password"
          icon={LockKeyhole}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Link className="form-side-link" to="/forgot-password">
          Forgot password?
        </Link>
        <FormMessage error>{error?.message}</FormMessage>
        <SubmitButton busy={busy}>Sign in</SubmitButton>
        {error?.code === "EMAIL_NOT_VERIFIED" && <ResendVerification email={email} />}
      </form>
      <p className="auth-switch">
        New to mingle? <Link to="/signup">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
