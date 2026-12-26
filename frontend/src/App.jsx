import { lazy, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import ChatSkeleton from "./components/chat/ChatSkeleton";
import ServerBanner from "./components/ServerBanner";
import { useTheme } from "./hooks/useTheme";
import { useAuthStore } from "./store/useAuthStore";

const HomePage = lazy(() => import("./pages/HomePage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SignUpPage = lazy(() => import("./pages/SignUpPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));

/** Pages for signed-in people. Shows the outline of the app until we know who is here. */
function SignedIn() {
  const status = useAuthStore((state) => state.status);
  const isSignedIn = useAuthStore((state) => Boolean(state.user));
  if (isSignedIn) return <Outlet />;
  return status === "loading" ? <ChatSkeleton /> : <Navigate to="/login" replace />;
}

/** Pages for visitors. The form is usable at once, without waiting for the server. */
function SignedOut() {
  const isSignedIn = useAuthStore((state) => Boolean(state.user));
  return isSignedIn ? <Navigate to="/chat" replace /> : <Outlet />;
}

export default function App() {
  const themeProps = useTheme();
  const loadSession = useAuthStore((state) => state.loadSession);
  const { pathname } = useLocation();
  useEffect(() => {
    loadSession();
  }, [loadSession]);

  return (
    <>
      <ServerBanner />
      <Suspense fallback={pathname.startsWith("/chat") ? <ChatSkeleton /> : null}>
        <Routes>
          <Route path="/" element={<HomePage {...themeProps} />} />
          <Route path="/verify-email" element={<VerifyEmailPage {...themeProps} />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage {...themeProps} />} />
          <Route path="/reset-password" element={<ResetPasswordPage {...themeProps} />} />
          <Route element={<SignedOut />}>
            <Route path="/login" element={<LoginPage {...themeProps} />} />
            <Route path="/signup" element={<SignUpPage {...themeProps} />} />
          </Route>
          <Route element={<SignedIn />}>
            <Route path="/chat/:userId?" element={<ChatPage {...themeProps} />} />
            <Route path="/profile" element={<ProfilePage {...themeProps} />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
