import { memo } from "react";
import { AlertCircle, Check, CheckCheck, Clock, MoreHorizontal, Pin, Reply } from "lucide-react";
import { clockTime, idOf, messagePreview } from "../../lib/format";
import { useChatStore } from "../../store/useChatStore";

const LINK = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;
const isTouch = () => window.matchMedia("(hover: none)").matches;

/** Turns web addresses into links. Everything stays text, so nothing can inject HTML. */
function MessageText({ text }) {
  return text.split(LINK).map((part, index) =>
    index % 2 ? (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer nofollow">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function Receipt({ message }) {
  const [Icon, label] = message.isRead
    ? [CheckCheck, "Read"]
    : message.deliveredAt
      ? [CheckCheck, "Delivered"]
      : message.localStatus
        ? [Clock, "Waiting to send"]
        : [Check, "Sent"];
  return (
    <span className="receipt" data-read={message.isRead || undefined} title={label}>
      <Icon size={15} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

function Reactions({ message, myId }) {
  const { toggleReaction } = useChatStore.getState();
  const byEmoji = Map.groupBy(message.reactions, ({ emoji }) => emoji);
  return (
    <div className="reactions">
      {[...byEmoji].map(([emoji, reactions]) => {
        const isMine = reactions.some(({ userId }) => idOf(userId) === myId);
        return (
          <button
            key={emoji}
            type="button"
            aria-pressed={isMine}
            aria-label={`${emoji} ${reactions.length}`}
            onClick={() => toggleReaction(idOf(message), emoji)}
          >
            {emoji} {reactions.length > 1 && reactions.length}
          </button>
        );
      })}
    </div>
  );
}

function Message({
  message,
  myId,
  partnerName,
  isFirstInGroup,
  isHighlighted,
  onReply,
  onMenu,
  onImage,
  onJump,
}) {
  const id = idOf(message);
  const isMine = idOf(message.senderId) === myId;
  const isDeleted = Boolean(message.deletedAt);
  const isLocal = Boolean(message.localStatus);
  const { retryMessage, discardMessage } = useChatStore.getState();
  const { replyTo } = message;

  function openMenuOnTouch(event) {
    if (!isTouch() || isDeleted || isLocal || event.target.closest("a, button")) return;
    onMenu(message, event.currentTarget);
  }

  return (
    <article
      id={`message-${id}`}
      className={`message ${isMine ? "mine" : "theirs"}`}
      data-first={isFirstInGroup || undefined}
      data-highlighted={isHighlighted || undefined}
      aria-label={`${isMine ? "You" : partnerName}, ${clockTime(message.createdAt)}`}
    >
      <div
        className={`bubble ${isMine ? "mine" : "theirs"}`}
        data-deleted={isDeleted || undefined}
        onClick={openMenuOnTouch}
      >
        {replyTo && !isDeleted && (
          <button className="quote" type="button" onClick={() => onJump(idOf(replyTo))}>
            <strong>{idOf(replyTo.senderId) === myId ? "You" : partnerName}</strong>
            <span>{messagePreview(replyTo)}</span>
          </button>
        )}
        {message.image && (
          <button
            className="message-image"
            type="button"
            aria-label="Open photo"
            onClick={() => onImage(message.image)}
          >
            <img src={message.image} alt="" loading="lazy" />
          </button>
        )}
        {isDeleted ? (
          <p>Message deleted</p>
        ) : (
          message.text && (
            <p>
              <MessageText text={message.text} />
            </p>
          )
        )}
        <span className="message-meta">
          {message.isPinned && <Pin size={12} aria-label="Pinned" />}
          {message.editedAt && !isDeleted && <span>edited</span>}
          <time dateTime={message.createdAt}>{clockTime(message.createdAt)}</time>
          {isMine && !isDeleted && message.localStatus !== "failed" && (
            <Receipt message={message} />
          )}
        </span>
      </div>

      {!isDeleted && !isLocal && (
        <div className="message-tools">
          <button type="button" aria-label="Reply" title="Reply" onClick={() => onReply(message)}>
            <Reply size={16} />
          </button>
          <button
            type="button"
            aria-label="React and more"
            title="React and more"
            aria-haspopup="menu"
            onClick={(event) => onMenu(message, event.currentTarget)}
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
      )}
      {message.reactions?.length > 0 && <Reactions message={message} myId={myId} />}
      {message.localStatus === "failed" && (
        <p className="message-failed" role="alert">
          <AlertCircle size={14} /> Not sent.
          <button className="link" type="button" onClick={() => retryMessage(id)}>
            Try again
          </button>
          <button className="link" type="button" onClick={() => discardMessage(id)}>
            Discard
          </button>
        </p>
      )}
    </article>
  );
}

export default memo(Message);
