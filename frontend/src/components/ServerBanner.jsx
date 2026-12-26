import { useAuthStore } from "../store/useAuthStore";

export default function ServerBanner() {
  const isWaking = useAuthStore((state) => state.serverIsWaking);
  return (
    <div className="server-banner" role="status" data-visible={isWaking}>
      {isWaking && (
        <>
          <span className="spinner" aria-hidden="true" />
          The server is waking up. This can take up to a minute.
        </>
      )}
    </div>
  );
}
