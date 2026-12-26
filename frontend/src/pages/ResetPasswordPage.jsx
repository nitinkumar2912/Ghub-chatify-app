import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import toast from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout, { FormMessage, SubmitButton } from "../components/AuthLayout";
import Field from "../components/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useSubmit } from "../hooks/useSubmit";
import { api } from "../lib/api";
import { useAuthStore } from "../store/useAuthStore";

export default function ResetPasswordPage(themeProps) {
  useDocumentTitle("Choose a new password · mingle");
  const navigate = useNavigate();
  const token = useSearchParams()[0].get("token");
  const [password, setPassword] = useState("");
  const { submit, busy, error } = useSubmit(async () => {
    const { data } = await api.post("/auth/reset-password", { token, password });
    // The server ended every session, including one in this browser.
    useAuthStore.setState({ user: null });
    toast.success(data.message);
    navigate("/login", { replace: true });
  });

  if (!token || error?.code === "LINK_INVALID") {
    return (
      <AuthLayout {...themeProps} title="This link doesn’t work">
        <p>Reset links work once and expire after an hour.</p>
        <Link className="button primary block" to="/forgot-password">
          Get a new link
        </Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      {...themeProps}
      title="Choose a new password"
      subtitle="You’ll be signed out on every device."
    >
      <form onSubmit={submit}>
        <Field
          label="New password"
          icon={LockKeyhole}
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          minLength={10}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <FormMessage error>{error?.message}</FormMessage>
        <SubmitButton busy={busy}>Save password</SubmitButton>
      </form>
    </AuthLayout>
  );
}
