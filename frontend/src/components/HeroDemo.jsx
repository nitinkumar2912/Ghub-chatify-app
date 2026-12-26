import { useEffect, useRef, useState } from "react";
import { CheckCheck, SendHorizontal } from "lucide-react";
import { useTilt } from "../hooks/useTilt";
import Avatar from "./Avatar";

const MAYA = { _id: "000000000001", fullName: "Maya" };
const OPENING = [
  { id: 1, text: "You have to see the sky right now" },
  { id: 2, mine: true, text: "Already on the balcony 🌇", reaction: "❤️" },
  { id: 3, text: "Of course you are. Tea in ten?" },
];
const REPLIES = [
  "Knew you’d say that 😄",
  "Okay, putting the kettle on.",
  "Tell me everything when I get there.",
  "This is why you’re my favourite person to text.",
];

/** A small working chat for visitors to try. Nothing here leaves the browser. */
export default function HeroDemo() {
  const [messages, setMessages] = useState(OPENING);
  const [text, setText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const replyCount = useRef(0);
  const timer = useRef(null);
  const threadRef = useRef(null);
  const tiltRef = useTilt();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [messages, isTyping]);

  function send(event) {
    event.preventDefault();
    if (!text.trim()) return;
    setMessages((list) => [...list, { id: Date.now(), mine: true, text: text.trim() }]);
    setText("");
    setIsTyping(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const reply = REPLIES[replyCount.current++ % REPLIES.length];
      setIsTyping(false);
      setMessages((list) => [...list, { id: Date.now(), text: reply }]);
    }, 1400);
  }
  const react = (id) =>
    setMessages((list) =>
      list.map((item) =>
        item.id === id ? { ...item, reaction: item.reaction ? null : "❤️" } : item,
      ),
    );

  return (
    <section className="demo tilt" ref={tiltRef} aria-label="Try the chat">
      <header>
        <Avatar person={MAYA} size={40} online />
        <div>
          <strong>Maya</strong>
          <small>{isTyping ? "typing…" : "Online"}</small>
        </div>
        <span className="demo-tag">Demo, try it</span>
      </header>
      <div
        className="demo-thread"
        ref={threadRef}
        role="log"
        aria-label="Demo messages"
        tabIndex={0}
      >
        {messages.map(({ id, mine, text: body, reaction }) => (
          <div className={`message ${mine ? "mine" : "theirs"}`} data-first key={id}>
            <button
              type="button"
              className={`bubble ${mine ? "mine" : "theirs"}`}
              onClick={() => react(id)}
              title="React with a heart"
            >
              {body}
              {mine && (
                <span className="receipt" data-read>
                  <CheckCheck size={15} aria-hidden="true" />
                </span>
              )}
            </button>
            {reaction && (
              <span className="reactions" key={reaction}>
                <span>{reaction}</span>
              </span>
            )}
          </div>
        ))}
        {isTyping && (
          <span className="bubble theirs typing-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
      <form className="composer-row" onSubmit={send}>
        <input
          aria-label="Write to Maya"
          placeholder="Say something to Maya"
          maxLength={120}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button className="send-button" type="submit" aria-label="Send" disabled={!text.trim()}>
          <SendHorizontal size={18} />
        </button>
      </form>
    </section>
  );
}
