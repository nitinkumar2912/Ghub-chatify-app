export function ChatListSkeleton() {
  return (
    <div aria-hidden="true">
      {[62, 48, 70, 55, 66].map((width) => (
        <div className="chat-row" key={width}>
          <span className="skeleton circle" />
          <span className="chat-row-text">
            <span className="skeleton" style={{ width: `${width}%` }} />
            <span className="skeleton" style={{ width: `${width + 20}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}

export function MessagesSkeleton() {
  return (
    <div className="messages-skeleton" aria-hidden="true">
      {[38, 52, 30, 44, 60].map((width, index) => (
        <span
          className={`skeleton bubble ${index % 2 ? "mine" : "theirs"}`}
          style={{ width: `${width}%` }}
          key={width}
        />
      ))}
    </div>
  );
}

/** The outline of the chat page, shown while we find out who is signed in. */
export default function ChatSkeleton() {
  return (
    <div className="chat" role="status" aria-label="Loading your messages">
      <div className="sidebar">
        <div className="sidebar-top">
          <span className="skeleton" style={{ width: 110, height: 26 }} />
        </div>
        <ChatListSkeleton />
      </div>
      <div className="conversation">
        <MessagesSkeleton />
      </div>
    </div>
  );
}
