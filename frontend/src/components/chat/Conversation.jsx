import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Copy,
  Flag,
  MoreVertical,
  Pencil,
  Pin,
  Reply,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { useSubmit } from "../../hooks/useSubmit";
import { api } from "../../lib/api";
import { dayLabel, idOf, isSameDay, lastSeenLabel, messagePreview } from "../../lib/format";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { FormMessage } from "../AuthLayout";
import Avatar from "../Avatar";
import Dialog, { ConfirmDialog } from "../Dialog";
import { MessagesSkeleton } from "./ChatSkeleton";
import Composer from "./Composer";
import Menu, { MenuItem } from "./Menu";
import Message from "./Message";

const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🎉", "✨", "🔥"];
const NEAR_BOTTOM_PX = 120;
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function Header({ person, onBack, onMenu }) {
  const id = idOf(person);
  const isOnline = useChatStore((state) => Boolean(state.online[id]));
  const isTyping = useChatStore((state) => Boolean(state.typing[id]));
  const seenAt = useChatStore((state) => state.lastSeen[id]) || person.lastSeen;
  return (
    <header className="conversation-top">
      <button
        className="icon-button back"
        type="button"
        aria-label="Back to chats"
        onClick={onBack}
      >
        <ArrowLeft size={20} />
      </button>
      <Avatar person={person} size={40} online={isOnline} />
      <div className="conversation-person">
        <h1>{person.fullName || "…"}</h1>
        <p aria-live="polite" className={isTyping ? "typing-text" : undefined}>
          {isTyping ? "typing…" : isOnline ? "Online" : seenAt && lastSeenLabel(seenAt)}
        </p>
      </div>
      <button
        className="icon-button"
        type="button"
        aria-label="Conversation options"
        aria-haspopup="menu"
        onClick={(event) => onMenu(event.currentTarget)}
      >
        <MoreVertical size={20} />
      </button>
    </header>
  );
}

function PinnedBar({ pinned, onJump }) {
  const [index, setIndex] = useState(0);
  if (!pinned.length) return null;
  const position = index % pinned.length;
  const message = pinned[position];
  return (
    <button
      className="pinned-bar"
      type="button"
      onClick={() => {
        onJump(idOf(message));
        setIndex(position + 1);
      }}
    >
      <Pin size={15} aria-hidden="true" />
      <span className="sr-only">Pinned message: </span>
      <span>{messagePreview(message)}</span>
      {pinned.length > 1 && (
        <small>
          {position + 1} of {pinned.length}
        </small>
      )}
    </button>
  );
}

function ReportDialog({ person, onClose }) {
  const [reason, setReason] = useState("");
  const { submit, busy, error } = useSubmit(async () => {
    const { data } = await api.post(`/messages/people/${idOf(person)}/report`, { reason });
    toast.success(data.message);
    onClose();
  });
  return (
    <Dialog title={`Report ${person.fullName}`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="report-reason">What happened?</label>
          <textarea
            id="report-reason"
            rows={4}
            minLength={4}
            maxLength={500}
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <p className="field-hint">They won’t be told. To stop messages from them, block them.</p>
        </div>
        <FormMessage error>{error?.message}</FormMessage>
        <div className="dialog-actions">
          <button className="button" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" type="submit" disabled={busy}>
            Send report
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Keeps the view at the newest message, or exactly where the reader left it. */
function useMessageScroll(messages) {
  const listRef = useRef(null);
  const previous = useRef({ height: 0, firstId: "", lastId: "" });
  const isAtBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const scrollToBottom = useCallback((behavior = "auto") => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior });
  }, []);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const firstId = idOf(messages[0]);
    const lastId = idOf(messages.at(-1));
    const before = previous.current;
    const olderWereAdded = before.firstId && firstId !== before.firstId && lastId === before.lastId;
    if (olderWereAdded) list.scrollTop += list.scrollHeight - before.height;
    else if (isAtBottom.current) list.scrollTop = list.scrollHeight;
    previous.current = { height: list.scrollHeight, firstId, lastId };
  }, [messages]);

  // Photos make the list taller once they load.
  const hasList = messages.length > 0;
  useEffect(() => {
    const content = listRef.current?.firstElementChild;
    if (!content) return;
    const observer = new ResizeObserver(() => {
      if (isAtBottom.current) scrollToBottom();
      previous.current.height = listRef.current?.scrollHeight ?? 0;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [hasList, scrollToBottom]);

  const onScroll = useCallback(() => {
    const { scrollTop, scrollHeight, clientHeight } = listRef.current;
    isAtBottom.current = scrollHeight - scrollTop - clientHeight < NEAR_BOTTOM_PX;
    setShowJump(!isAtBottom.current);
    if (scrollTop < NEAR_BOTTOM_PX) useChatStore.getState().loadOlder();
  }, []);
  const stickToBottom = useCallback(() => {
    isAtBottom.current = true;
    scrollToBottom();
  }, [scrollToBottom]);

  const scrollToMessage = useCallback((messageId) => {
    // Otherwise the list would follow the newest message again when its size changes.
    isAtBottom.current = false;
    document.getElementById(`message-${messageId}`)?.scrollIntoView({ block: "center" });
  }, []);

  return { listRef, onScroll, showJump, scrollToBottom, stickToBottom, scrollToMessage };
}

export default function Conversation() {
  const navigate = useNavigate();
  const location = useLocation();
  const myId = useAuthStore((state) => idOf(state.user));
  const person = useChatStore((state) => state.activeUser);
  const messages = useChatStore((state) => state.messages);
  const pinned = useChatStore((state) => state.pinned);
  const status = useChatStore((state) => state.messagesStatus);
  const hasOlder = useChatStore((state) => Boolean(state.olderCursor));
  const { loadOlder, loadUntil, markRead, retryChat, setBlocked, setMuted, togglePin } =
    useChatStore.getState();
  const personId = idOf(person);
  const isMuted = useAuthStore((state) =>
    Boolean(state.user?.mutedUsers?.some((id) => idOf(id) === personId)),
  );

  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [highlighted, setHighlighted] = useState(null);
  const { listRef, onScroll, showJump, scrollToBottom, stickToBottom, scrollToMessage } =
    useMessageScroll(messages);

  const closeMenu = useCallback(() => setMenu(null), []);
  const closeDialog = useCallback(() => setDialog(null), []);
  const openMessageMenu = useCallback((message, anchor) => setMenu({ message, anchor }), []);
  const openImage = useCallback((image) => setDialog({ type: "image", image }), []);
  const startReply = useCallback((message) => {
    setEditing(null);
    setReplyTo(message);
  }, []);
  const finishComposing = useCallback(() => {
    setEditing(null);
    setReplyTo(null);
  }, []);

  const jumpTo = useCallback(
    async (messageId) => {
      if (!(await loadUntil(messageId))) {
        toast("That message is too far back to open");
        return;
      }
      setHighlighted(messageId);
      requestAnimationFrame(() => scrollToMessage(messageId));
    },
    [loadUntil, scrollToMessage],
  );
  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(null), 2500);
    return () => clearTimeout(timer);
  }, [highlighted]);

  // A search result opens the chat and then goes to the message.
  const jumpTarget = location.state?.jumpTo;
  useEffect(() => {
    if (!jumpTarget || status !== "ready") return;
    navigate(location.pathname, { replace: true, state: null });
    requestAnimationFrame(() => jumpTo(jumpTarget));
  }, [jumpTarget, status, jumpTo, navigate, location.pathname]);

  useEffect(() => {
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [markRead]);

  async function block() {
    if (!(await setBlocked(personId, true))) return;
    toast.success(`${person.fullName} is blocked`);
    navigate("/chat", { replace: true });
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Your browser didn’t allow copying");
    }
  }

  const canWrite = status !== "unavailable";
  return (
    <section className="conversation" aria-label={`Conversation with ${person.fullName}`}>
      <Header
        person={person}
        onBack={() => navigate("/chat")}
        onMenu={(anchor) => setMenu({ anchor })}
      />
      <PinnedBar pinned={pinned} onJump={jumpTo} />

      <div
        className="messages"
        ref={listRef}
        onScroll={onScroll}
        tabIndex={0}
        role="log"
        aria-label="Messages"
      >
        <div className="messages-inner">
          {status === "loading" && !messages.length && <MessagesSkeleton />}
          {status === "error" && (
            <div className="empty">
              <p>These messages didn’t load.</p>
              <button className="button small" type="button" onClick={retryChat}>
                Try again
              </button>
            </div>
          )}
          {status === "unavailable" && (
            <div className="empty">
              <p>This person isn’t available.</p>
            </div>
          )}
          {status === "ready" && !messages.length && (
            <div className="empty">
              <Avatar person={person} size={72} />
              <h2>Say hello to {person.fullName}</h2>
              {person.bio && <p>{person.bio}</p>}
            </div>
          )}
          {hasOlder && (
            <button className="button small older" type="button" onClick={loadOlder}>
              Load older messages
            </button>
          )}
          {messages.map((message, index) => {
            const before = messages[index - 1];
            const isNewDay = !before || !isSameDay(before.createdAt, message.createdAt);
            const isFirstInGroup =
              isNewDay ||
              idOf(before.senderId) !== idOf(message.senderId) ||
              new Date(message.createdAt) - new Date(before.createdAt) > GROUP_WINDOW_MS;
            return (
              // The client id stays the same when "sending" becomes "sent".
              <div key={message.clientMessageId || idOf(message)}>
                {isNewDay && <p className="day">{dayLabel(message.createdAt)}</p>}
                <Message
                  message={message}
                  myId={myId}
                  partnerName={person.fullName}
                  isFirstInGroup={isFirstInGroup}
                  isHighlighted={highlighted === idOf(message)}
                  onReply={startReply}
                  onMenu={openMessageMenu}
                  onImage={openImage}
                  onJump={jumpTo}
                />
              </div>
            );
          })}
        </div>
      </div>
      {showJump && (
        <button
          className="jump-down"
          type="button"
          aria-label="Go to newest message"
          onClick={() => scrollToBottom("smooth")}
        >
          <ArrowDown size={18} />
        </button>
      )}

      {canWrite && (
        <Composer
          key={`${personId}-${idOf(editing)}`}
          userId={personId}
          myId={myId}
          partnerName={person.fullName}
          replyTo={replyTo}
          editing={editing}
          onDone={finishComposing}
          onSent={stickToBottom}
        />
      )}

      {menu?.message && (
        <Menu anchor={menu.anchor} label="Message options" onClose={closeMenu}>
          <div className="menu-reactions">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="menuitem"
                aria-label={`React with ${emoji}`}
                onClick={() => useChatStore.getState().toggleReaction(idOf(menu.message), emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
          <MenuItem icon={Reply} onClick={() => startReply(menu.message)}>
            Reply
          </MenuItem>
          {menu.message.text && (
            <MenuItem icon={Copy} onClick={() => copy(menu.message.text)}>
              Copy text
            </MenuItem>
          )}
          <MenuItem icon={Pin} onClick={() => togglePin(idOf(menu.message))}>
            {menu.message.isPinned ? "Unpin" : "Pin"}
          </MenuItem>
          {idOf(menu.message.senderId) === myId && (
            <>
              {menu.message.text && (
                <MenuItem
                  icon={Pencil}
                  onClick={() => {
                    setReplyTo(null);
                    setEditing(menu.message);
                  }}
                >
                  Edit
                </MenuItem>
              )}
              <MenuItem
                icon={Trash2}
                danger
                onClick={() => setDialog({ type: "delete", message: menu.message })}
              >
                Delete
              </MenuItem>
            </>
          )}
        </Menu>
      )}
      {menu && !menu.message && (
        <Menu anchor={menu.anchor} label="Conversation options" onClose={closeMenu}>
          <MenuItem icon={isMuted ? Bell : BellOff} onClick={() => setMuted(personId, !isMuted)}>
            {isMuted ? "Unmute" : "Mute"}
          </MenuItem>
          <MenuItem icon={Flag} onClick={() => setDialog({ type: "report" })}>
            Report
          </MenuItem>
          <MenuItem icon={Ban} danger onClick={() => setDialog({ type: "block" })}>
            Block
          </MenuItem>
        </Menu>
      )}

      {dialog?.type === "image" && (
        <Dialog title="Photo" wide onClose={closeDialog}>
          <img className="full-image" src={dialog.image} alt="Shared in this conversation" />
        </Dialog>
      )}
      {dialog?.type === "delete" && (
        <ConfirmDialog
          title="Delete this message?"
          text={`It will be removed for you and ${person.fullName}. This can’t be undone.`}
          action="Delete"
          onClose={closeDialog}
          onConfirm={() => useChatStore.getState().deleteMessage(idOf(dialog.message))}
        />
      )}
      {dialog?.type === "block" && (
        <ConfirmDialog
          title={`Block ${person.fullName}?`}
          text="Neither of you will be able to send messages or see when the other is online. You can undo this in your profile."
          action="Block"
          onClose={closeDialog}
          onConfirm={block}
        />
      )}
      {dialog?.type === "report" && <ReportDialog person={person} onClose={closeDialog} />}
    </section>
  );
}
