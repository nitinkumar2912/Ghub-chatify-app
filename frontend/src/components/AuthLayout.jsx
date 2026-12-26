import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

export default function AuthLayout({ theme, toggleTheme, title, subtitle, children }) {
  return (
    <div className="auth">
      <div className="auth-main">
        <header className="auth-top">
          <Logo />
          <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
        </header>
        <main className="auth-card">
          <h1>{title}</h1>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
        </main>
      </div>
      <aside className="auth-art" aria-hidden="true">
        <div className="auth-art-thread">
          <p className="bubble theirs">Made it home. The rain waited for me.</p>
          <p className="bubble mine">Told you it would ☔</p>
          <p className="bubble theirs">Same time next week?</p>
          <p className="bubble mine">Wouldn’t miss it.</p>
        </div>
        <p className="auth-art-line">
          Good conversations, <em>a little closer.</em>
        </p>
      </aside>
    </div>
  );
}

export function FormMessage({ error, children }) {
  if (!children) return null;
  return (
    <div
      className={error ? "form-message error" : "form-message"}
      role={error ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

export function SubmitButton({ busy, children }) {
  return (
    <button className="button primary block" type="submit" disabled={busy}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
