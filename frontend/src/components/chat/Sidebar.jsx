import { memo, useDeferredValue, useState } from "react";
import { Search, SquarePen, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useSearch } from "../../hooks/useSearch";
import { idOf, listTime, messagePreview } from "../../lib/format";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import Avatar from "../Avatar";
import Logo from "../Logo";
import ThemeToggle from "../ThemeToggle";
import { ChatListSkeleton } from "./ChatSkeleton";

const ChatRow = memo(function ChatRow({ chat, isActive, onOpen }) {
  const id = idOf(chat);
  const myId = useAuthStore((state) => idOf(state.user));
  const isOnline = useChatStore((state) => Boolean(state.online[id]));
  const isTyping = useChatStore((state) => Boolean(state.typing[id]));
  const { lastMessage, unreadCount } = chat;
  const prefix = lastMessage && idOf(lastMessage.senderId) === myId ? "You: " : "";
  return (
    <li>
      <button
        className="chat-row"
        type="button"
        aria-current={isActive ? "true" : undefined}
        onClick={() => onOpen(chat)}
      >
        <Avatar person={chat} online={isOnline} />
        <span className="chat-row-text">
          <span className="chat-row-line">
            <strong>{chat.fullName}</strong>
            <time>{listTime(lastMessage?.createdAt)}</time>
          </span>
          <span className="chat-row-line">
            {isTyping ? (
              <span className="typing-text">typing…</span>
            ) : (
              <span className="chat-row-preview" data-unread={unreadCount > 0}>
                {prefix}
                {messagePreview(lastMessage)}
              </span>
            )}
            {unreadCount > 0 && (
              <span className="badge">
                {unreadCount > 99 ? "99+" : unreadCount}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
});

function SearchSection({ title, search, empty, children }) {
  return (
    <section>
      <h2 className="list-title">{title}</h2>
      {search.status === "loading" && <p className="list-note">Searching…</p>}
      {search.status === "error" && <p className="list-note">Search isn’t working right now.</p>}
      {search.status === "ready" && !search.results.length && <p className="list-note">{empty}</p>}
      <ul>{search.results.map(children)}</ul>
    </section>
  );
}

function SearchResults({ text, chats, activeId, onOpen, onOpenMessage }) {
  const people = useSearch("/messages/people", text);
  const messages = useSearch("/messages/search", text);
  const query = text.trim().toLowerCase();
  const matches = chats.filter((chat) => chat.fullName?.toLowerCase().includes(query));
  const known = new Set(matches.map(idOf));
  const others = {
    ...people,
    results: people.results.filter((person) => !known.has(idOf(person))),
  };
  return (
    <>
      {matches.length > 0 && (
        <section>
          <h2 className="list-title">Chats</h2>
          <ul>
            {matches.map((chat) => (
              <ChatRow
                key={idOf(chat)}
                chat={chat}
                isActive={idOf(chat) === activeId}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </section>
      )}
      {query.length < 2 ? (
        <p className="list-note">Keep typing to search people and messages.</p>
      ) : (
        <>
          <SearchSection title="People" search={others} empty="No one else by that name.">
            {(person) => (
              <li key={idOf(person)}>
                <button className="chat-row" type="button" onClick={() => onOpen(person)}>
                  <Avatar person={person} />
                  <span className="chat-row-text">
                    <strong>{person.fullName}</strong>
                    <span className="chat-row-preview">
                      {person.username ? `@${person.username}` : person.bio}
                    </span>
                  </span>
                </button>
              </li>
            )}
          </SearchSection>
          <SearchSection title="Messages" search={messages} empty="No messages with those words.">
            {(message) => (
              <li key={idOf(message)}>
                <button className="chat-row" type="button" onClick={() => onOpenMessage(message)}>
                  <Avatar person={message.partner} />
                  <span className="chat-row-text">
                    <span className="chat-row-line">
                      <strong>{message.partner?.fullName}</strong>
                      <time>{listTime(message.createdAt)}</time>
                    </span>
                    <span className="chat-row-preview">{message.text}</span>
                  </span>
                </button>
              </li>
            )}
          </SearchSection>
        </>
      )}
    </>
  );
}

export default function Sidebar({ activeId, theme, toggleTheme, searchRef }) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const chats = useChatStore((state) => state.chats);
  const status = useChatStore((state) => state.chatsStatus);
  const hasMore = useChatStore((state) => Boolean(state.chatsBefore));
  const { openChat, loadChats, loadMoreChats } = useChatStore.getState();
  const [text, setText] = useState("");
  const searchText = useDeferredValue(text);
  const isSearching = Boolean(text.trim());

  const [open] = useState(() => (person) => {
    openChat(idOf(person), person);
    navigate(`/chat/${idOf(person)}`);
    setText("");
  });
  function openMessage(message) {
    const { partner } = message;
    openChat(idOf(partner), partner);
    navigate(`/chat/${idOf(partner)}`, { state: { jumpTo: idOf(message) } });
    setText("");
  }

  return (
    <aside className="sidebar" aria-label="Chats">
      <header className="sidebar-top">
        <Logo to="/chat" />
        <button
          className="icon-button"
          type="button"
          aria-label="New chat"
          title="New chat"
          onClick={() => searchRef.current?.focus()}
        >
          <SquarePen size={18} />
        </button>
      </header>
      <div className="search-box">
        <Search size={17} aria-hidden="true" />
        <input
          ref={searchRef}
          type="text"
          role="searchbox"
          aria-label="Search people and messages"
          placeholder="Search people and messages"
          maxLength={80}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && setText("")}
        />
        {text && (
          <button type="button" aria-label="Clear search" onClick={() => setText("")}>
            <X size={16} />
          </button>
        )}
      </div>
      <nav className="chat-list" aria-label={isSearching ? "Search results" : "Your chats"}>
        {isSearching ? (
          <SearchResults
            text={searchText}
            chats={chats}
            activeId={activeId}
            onOpen={open}
            onOpenMessage={openMessage}
          />
        ) : (
          <>
            {status === "loading" && <ChatListSkeleton />}
            {status === "error" && (
              <div className="list-note">
                <p>Your chats didn’t load.</p>
                <button className="button small" type="button" onClick={loadChats}>
                  Try again
                </button>
              </div>
            )}
            {status === "ready" && chats.length === 0 && (
              <p className="list-note">No chats yet. Search for someone’s name to say hello.</p>
            )}
            <ul>
              {chats.map((chat) => (
                <ChatRow
                  key={idOf(chat)}
                  chat={chat}
                  isActive={idOf(chat) === activeId}
                  onOpen={open}
                />
              ))}
            </ul>
            {hasMore && (
              <button className="button small list-more" type="button" onClick={loadMoreChats}>
                Show more chats
              </button>
            )}
          </>
        )}
      </nav>
      <footer className="sidebar-bottom">
        <Link to="/profile" className="me">
          <Avatar person={user} size={36} />
          <span>
            <strong>{user.fullName}</strong>
            <small>Profile and settings</small>
          </span>
        </Link>
        <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
      </footer>
    </aside>
  );
}
