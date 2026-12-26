import { Component } from "react";

const RELOADED_KEY = "mingle-reloaded-at";

/** After a deployment, a tab that is still open asks for files that no longer exist. */
function reloadOnceForNewVersion(error) {
  if (!/dynamically imported module|importing a module script/i.test(error?.message)) return;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY)) < 30_000) return;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    window.location.reload();
  } catch {
    // Without storage we cannot rule out a reload loop, so leave it to the button.
  }
}

export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error(error);
    reloadOnceForNewVersion(error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="notice-page">
        <h1>This page hit a problem</h1>
        <p>Your messages are safe. Reloading usually fixes it.</p>
        <button className="button primary" type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
