import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import Conversation from "../components/chat/Conversation";
import Sidebar from "../components/chat/Sidebar";
import { LogoMark } from "../components/Logo";
import Scene3D from "../components/Scene3D";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { idOf } from "../lib/format";
import { useChatStore } from "../store/useChatStore";

function ConnectionNotice() {
  const isOffline = useChatStore((state) => state.connection === "offline");
  return (
    <div className="connection-notice" role="status" data-visible={isOffline}>
      {isOffline && "Reconnecting. Messages you write now will be sent when you’re back online."}
    </div>
  );
}

export default function ChatPage(themeProps) {
  const { userId } = useParams();
  const searchRef = useRef(null);
  const activeId = useChatStore((state) => idOf(state.activeUser));
  const unread = useChatStore((state) =>
    state.chats.reduce((total, chat) => total + (chat.unreadCount || 0), 0),
  );
  useDocumentTitle(`${unread ? `(${unread}) ` : ""}Messages · mingle`);

  // The address decides which chat is open, so Back and shared links work.
  useEffect(() => {
    const { openChat, closeChat } = useChatStore.getState();
    if (/^[a-f\d]{24}$/i.test(userId || "")) openChat(userId.toLowerCase());
    else closeChat();
  }, [userId]);
  useEffect(() => () => useChatStore.getState().closeChat(), []);

  const isOpen = Boolean(userId && activeId);
  return (
    <div className="chat" data-open={isOpen || undefined}>
      <Sidebar activeId={activeId} searchRef={searchRef} {...themeProps} />
      <main className="chat-main">
        <ConnectionNotice />
        {isOpen ? (
          <Conversation key={activeId} />
        ) : (
          <div className="conversation-empty">
            <div className="empty-scene">
              <Scene3D layout="empty" minWidth={761} fallback={<LogoMark size={72} />} />
            </div>
            <h1>Who’s on your mind?</h1>
            <p>Choose a chat, or find someone by name or username.</p>
            <button
              className="button primary"
              type="button"
              onClick={() => searchRef.current?.focus()}
            >
              Find someone
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
