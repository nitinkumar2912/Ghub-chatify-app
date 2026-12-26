import { ArrowRight, Check, CheckCheck, Clock, Pin, Search } from "lucide-react";
import { Link } from "react-router-dom";
import Avatar from "../components/Avatar";
import HeroDemo from "../components/HeroDemo";
import Logo from "../components/Logo";
import Scene3D from "../components/Scene3D";
import ThemeToggle from "../components/ThemeToggle";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useAuthStore } from "../store/useAuthStore";

const STEPS = [
  ["Make your account", "A name, an email and a password. Confirm the email and you’re in."],
  ["Find someone", "Search by name or username. Your email is never shown to anyone."],
  ["Say hello", "They’ll see it the moment they’re around."],
];

const CHATS = [
  ["000000000002", "Arjun", "Sent you the notes", "2", "lit"],
  ["000000000000", "Sara", "typing…", "Live", "outlined"],
  ["000000000003", "Kabir", "See you at six", "Read", ""],
  ["000000000004", "Nani", "Call me when you’re home", "Pinned", ""],
];

function Facts({ side, items }) {
  return (
    <dl className={`facts ${side}`}>
      {items.map(([value, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function HomePage({ theme, toggleTheme }) {
  useDocumentTitle("mingle · Good conversations, a little closer");
  const isSignedIn = useAuthStore((state) => Boolean(state.user));
  const start = isSignedIn
    ? { to: "/chat", label: "Open your messages" }
    : { to: "/signup", label: "Start chatting, it’s free" };

  return (
    <div className="home">
      <header className="home-top">
        <Logo />
        <nav aria-label="Main">
          <div className="home-top-links">
            <a className="home-top-link" href="#features">
              Features
            </a>
            <a className="home-top-link" href="#how">
              How it works
            </a>
          </div>
          <div className="home-top-actions">
            <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
            <Link className="button small" to={isSignedIn ? "/chat" : "/login"}>
              {isSignedIn ? "Open chat" : "Sign in"}
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="glow" aria-hidden="true" />
          <Scene3D layout="hero" />
          <div className="hero-copy">
            <h1>
              Good things happen when we <em>mingle.</em>
            </h1>
            <p>
              A cosy place for the people who make your day better. No feeds and no public rooms.
              Just you, them, and whatever comes next.
            </p>
            <div className="button-row">
              <Link className="button primary large" to={start.to}>
                {start.label} <ArrowRight size={18} />
              </Link>
              <a className="button large" href="#features">
                See what’s inside
              </a>
            </div>
          </div>
          <Facts
            side="start"
            items={[
              ["1:1", "every conversation"],
              ["0", "feeds to scroll"],
            ]}
          />
          <Facts
            side="end"
            items={[
              ["Free", "no card needed"],
              ["Live", "typing and read ticks"],
            ]}
          />
          <div className="stage">
            <div className="stage-card start" aria-hidden="true">
              <p className="stage-title">Your people</p>
              <ul className="stage-chats">
                {CHATS.map(([_id, fullName, text, label, look]) => (
                  <li key={_id}>
                    <Avatar person={{ _id, fullName }} size={36} />
                    <span>
                      <strong>{fullName}</strong>
                      <small>{text}</small>
                    </span>
                    <span className={`pill ${look}`}>{label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <HeroDemo />
            <div className="stage-card end" aria-hidden="true">
              <p className="stage-title">Written in a tunnel</p>
              <ol className="timeline">
                <li style={{ "--at": "0%" }}>Train’s in a tunnel</li>
                <li style={{ "--at": "6%" }}>Save me a seat</li>
                <li className="sent" style={{ "--at": "50%" }}>
                  Both sent
                </li>
                <li className="sent" style={{ "--at": "56%" }}>
                  In order
                </li>
                <li className="sent" style={{ "--at": "62%" }}>
                  Only once
                </li>
              </ol>
            </div>
          </div>
        </section>

        <section className="features" id="features">
          <h2>
            The little details that keep a conversation <em>going</em>
          </h2>

          <article className="feature">
            <div>
              <h3>You always know it got there</h3>
              <p>
                Messages arrive as you send them. One tick for sent, two for delivered, and they
                light up when they’ve been read.
              </p>
            </div>
            <div className="feature-stage">
              <ul className="feature-art receipts-art" aria-hidden="true">
                <li>
                  <Check size={18} /> Sent
                </li>
                <li>
                  <CheckCheck size={18} /> Delivered
                </li>
                <li data-read>
                  <CheckCheck size={18} /> Read
                </li>
              </ul>
            </div>
          </article>

          <article className="feature flip">
            <div>
              <h3>Lost signal? Keep writing</h3>
              <p>
                Go into a tunnel mid-sentence. mingle holds on to your messages and sends them, in
                order and only once, when you’re back.
              </p>
            </div>
            <div className="feature-stage">
              <div className="feature-art" aria-hidden="true">
                <p className="bubble mine">
                  Train’s in a tunnel, back in five
                  <span className="receipt">
                    <Clock size={15} />
                  </span>
                </p>
                <p className="bubble mine">
                  Save me a seat!
                  <span className="receipt">
                    <Clock size={15} />
                  </span>
                </p>
                <small>Waiting for a connection</small>
              </div>
            </div>
          </article>

          <article className="feature">
            <div>
              <h3>Find that thing they said</h3>
              <p>
                Pin the address, the plan, the joke. Or search for any part of a word and jump
                straight to the message.
              </p>
            </div>
            <div className="feature-stage">
              <div className="feature-art" aria-hidden="true">
                <p className="art-search">
                  <Search size={16} /> noodle
                </p>
                <p className="bubble theirs">
                  The <mark>noodle</mark> place is behind the station, blue door
                </p>
                <small>
                  <Pin size={13} /> Pinned
                </small>
              </div>
            </div>
          </article>
        </section>

        <section className="how" id="how">
          <h2>
            Three steps to your first <em>hello</em>
          </h2>
          <ol>
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="closing">
          <Scene3D layout="closing" minWidth={881} />
          <h2>
            Someone would love to <em>hear from you.</em>
          </h2>
          <Link className="button primary large" to={start.to}>
            {start.label} <ArrowRight size={18} />
          </Link>
        </section>
      </main>

      <footer className="home-bottom">
        <Logo />
        <p>Good conversations, a little closer.</p>
      </footer>
    </div>
  );
}
