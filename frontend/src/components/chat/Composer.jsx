import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ImagePlus, SendHorizontal, Smile, X } from "lucide-react";
import toast from "react-hot-toast";
import { idOf, messagePreview } from "../../lib/format";
import { compressImage, IMAGE_TYPES } from "../../lib/image";
import { useChatStore } from "../../store/useChatStore";

const EMOJI = [
  ..."😀😂🥹😍😊😎🤔😅😭😡🙄😴👍👏🙏💪👋🤝❤️🔥✨🎉☕🌿".matchAll(
    /\p{Extended_Pictographic}\uFE0F?/gu,
  ),
].map(([emoji]) => emoji);
const MAX_LENGTH = 2000;
const TYPING_PAUSE_MS = 2500;
const TYPING_REPEAT_MS = 3000;
// Unsent text per conversation, kept while the app is open.
const drafts = new Map();

/** Tells the other person when typing starts and stops, without an event per key press. */
function createTypingSignal(userId) {
  let lastSent = 0;
  let timer;
  return function signal(isTyping) {
    const { sendTyping } = useChatStore.getState();
    clearTimeout(timer);
    if (!isTyping) {
      if (lastSent) sendTyping(userId, false);
      lastSent = 0;
      return;
    }
    if (Date.now() - lastSent > TYPING_REPEAT_MS) {
      sendTyping(userId, true);
      lastSent = Date.now();
    }
    timer = setTimeout(() => signal(false), TYPING_PAUSE_MS);
  };
}

/** Give this a `key` per conversation and per edited message, so its state starts fresh. */
export default function Composer({ userId, myId, partnerName, replyTo, editing, onDone, onSent }) {
  const draftKey = `${myId}:${userId}`;
  const [text, setText] = useState(() => editing?.text ?? drafts.get(draftKey) ?? "");
  const [image, setImage] = useState(null);
  const [isPickingEmoji, setIsPickingEmoji] = useState(false);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const [signalTyping] = useState(() => createTypingSignal(userId));
  const canSend = Boolean(text.trim() || image);

  useEffect(() => {
    if (editing || replyTo || window.matchMedia("(hover: hover)").matches) inputRef.current.focus();
  }, [editing, replyTo]);

  useEffect(() => () => signalTyping(false), [signalTyping]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, [text]);

  function update(value) {
    setText(value);
    if (editing) return;
    drafts.set(draftKey, value);
    signalTyping(Boolean(value.trim()));
  }

  function insertEmoji(emoji) {
    const { selectionStart, selectionEnd } = inputRef.current;
    const next = text.slice(0, selectionStart) + emoji + text.slice(selectionEnd);
    if (next.length > MAX_LENGTH) return;
    update(next);
    setIsPickingEmoji(false);
    inputRef.current.focus();
  }

  async function attach(file) {
    if (!file) return;
    try {
      setImage(await compressImage(file, { maxSize: 1600, quality: 0.84 }));
      inputRef.current?.focus();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function submit(event) {
    event?.preventDefault();
    if (!canSend) return;
    const store = useChatStore.getState();
    if (editing) {
      const isUnchanged = text.trim() === editing.text;
      if (isUnchanged || (await store.editMessage(idOf(editing), text.trim()))) onDone();
      return;
    }
    signalTyping(false);
    store.sendMessage({ text: text.trim(), image, replyTo });
    drafts.delete(draftKey);
    setText("");
    setImage(null);
    onDone();
    onSent();
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      if (isPickingEmoji) setIsPickingEmoji(false);
      else onDone();
      return;
    }
    const isSend = event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing;
    // On a phone keyboard, Enter should start a new line.
    if (isSend && !window.matchMedia("(pointer: coarse)").matches) submit(event);
  }

  const context = editing || replyTo;
  return (
    <form className="composer" onSubmit={submit}>
      {context && (
        <div className="composer-context">
          <span>
            <strong>
              {editing
                ? "Editing message"
                : `Replying to ${idOf(replyTo.senderId) === myId ? "yourself" : partnerName}`}
            </strong>
            <span>{messagePreview(context)}</span>
          </span>
          <button className="icon-button" type="button" aria-label="Cancel" onClick={onDone}>
            <X size={16} />
          </button>
        </div>
      )}
      {image && (
        <div className="composer-image">
          <img src={image} alt="Photo to send" />
          <button type="button" aria-label="Remove photo" onClick={() => setImage(null)}>
            <X size={14} />
          </button>
        </div>
      )}
      {isPickingEmoji && (
        <div className="emoji-panel" role="group" aria-label="Emoji">
          {EMOJI.map((emoji) => (
            <button key={emoji} type="button" onClick={() => insertEmoji(emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      )}
      <div className="composer-row">
        {!editing && (
          <>
            <button
              className="icon-button"
              type="button"
              aria-label="Add a photo"
              title="Add a photo"
              onClick={() => fileRef.current.click()}
            >
              <ImagePlus size={20} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_TYPES}
              hidden
              onChange={(event) => {
                attach(event.target.files[0]);
                event.target.value = "";
              }}
            />
          </>
        )}
        <button
          className="icon-button"
          type="button"
          aria-label="Add an emoji"
          title="Add an emoji"
          aria-expanded={isPickingEmoji}
          onClick={() => setIsPickingEmoji(!isPickingEmoji)}
        >
          <Smile size={20} />
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          maxLength={MAX_LENGTH}
          aria-label={`Message ${partnerName}`}
          placeholder="Write a message"
          value={text}
          onChange={(event) => update(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            const file = [...event.clipboardData.files].find(({ type }) =>
              type.startsWith("image/"),
            );
            if (!file || editing) return;
            event.preventDefault();
            attach(file);
          }}
        />
        <button
          className="send-button"
          type="submit"
          disabled={!canSend}
          aria-label={editing ? "Save" : "Send"}
        >
          <SendHorizontal size={19} />
        </button>
      </div>
    </form>
  );
}
