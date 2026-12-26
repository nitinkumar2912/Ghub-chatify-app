import { useState } from "react";
import { LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import AuthLayout, { FormMessage, SubmitButton } from "../components/AuthLayout";
import Field from "../components/Field";
import ResendVerification from "../components/ResendVerification";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useSubmit } from "../hooks/useSubmit";
import { useAuthStore } from "../store/useAuthStore";

export default function SignUpPage(themeProps) {
  useDocumentTitle("Create an account · mingle");
  const signup = useAuthStore((state) => state.signup);
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const [sentTo, setSentTo] = useState(null);
  const { submit, busy, error } = useSubmit(async () => {
    const result = await signup(form);
    if (result.requiresEmailVerification) setSentTo(result.email);
  });
  const bind = (name) => ({
    value: form[name],
    onChange: (event) => setForm({ ...form, [name]: event.target.value }),
  });

  if (sentTo) {
    return (
      <AuthLayout {...themeProps} title="Check your inbox">
        <p>
          We sent a link to <strong>{sentTo}</strong>. Open it to finish setting up your account.
        </p>
        <p className="muted">
          Nothing there after a minute? Look in your spam folder, then send it again.
        </p>
        <ResendVerification email={sentTo} startCooling />
        <p className="auth-switch">
          Wrong address?{" "}
          <button className="link" type="button" onClick={() => setSentTo(null)}>
            Change it
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      {...themeProps}
      title="Create your account"
      subtitle="It’s free, and takes less than a minute."
    >
      <form onSubmit={submit}>
        <Field
          label="Name"
          icon={UserRound}
          autoComplete="name"
          placeholder="How friends know you"
          maxLength={60}
          required
          {...bind("fullName")}
        />
        <Field
          label="Email"
          icon={Mail}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          {...bind("email")}
        />
        <Field
          label="Password"
          icon={LockKeyhole}
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          minLength={10}
          required
          {...bind("password")}
        />
        <FormMessage error>{error?.message}</FormMessage>
        <SubmitButton busy={busy}>Create account</SubmitButton>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
