import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { SESSION_EXPIRED } from "./lib/api";
import { useAuthStore } from "./store/useAuthStore";
import { useChatStore } from "./store/useChatStore";
import "./index.css";

// The live connection follows the signed-in user. This runs outside React, so it is ready
// before any page that needs it renders.
useAuthStore.subscribe(({ user }, previous) => {
  if (user?._id === previous.user?._id) return;
  if (user) useChatStore.getState().connect(user._id);
  else useChatStore.getState().disconnect();
});
window.addEventListener(SESSION_EXPIRED, () => useAuthStore.setState({ user: null }));

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
        <Toaster
          containerStyle={{ top: 76 }}
          position="top-center"
          toastOptions={{ className: "toast", duration: 3500 }}
        />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      // The app works without it. It only opens more slowly while the server is asleep.
    });
  });
}
