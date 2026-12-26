import { useAuthStore } from "../store/useAuthStore";

export default function ServerBanner() {
  const isWaking = useAuthStore((state) => state.serverIsWaking);
  const isDown = useAuthStore((state) => state.serverIsDown);
  const loadSession = useAuthStore((state) => state.loadSession);
  return (
    <div className="server-banner" role="status" data-visible={isWaking || isDown}>
      {isWaking && (
        <>
          <span className="spinner" aria-hidden="true" />
          The server is waking up. This can take up to a minute.
        </>
      )}
      {isDown && (
        <>
          We can’t reach the server.
          <button className="button small" type="button" onClick={loadSession}>
            Try again
          </button>
        </>
      )}
    </div>
  );
}
