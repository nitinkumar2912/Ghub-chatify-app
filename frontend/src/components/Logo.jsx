import { Link } from "react-router-dom";

/** Two speech bubbles that overlap: two people in one conversation. */
export function LogoMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        fill="var(--mark-back)"
        d="M20 5a9 9 0 0 1 7.6 13.8l.9 4.2a.8.8 0 0 1-1 .9l-4-1A9 9 0 1 1 20 5Z"
      />
      <path
        fill="var(--mark-front)"
        d="M12 10a9 9 0 1 1-3.6 17.2l-4.2 1.1a.8.8 0 0 1-1-1l1.2-4A9 9 0 0 1 12 10Z"
      />
    </svg>
  );
}

export default function Logo({ to = "/" }) {
  return (
    <Link className="logo" to={to} aria-label="mingle home">
      <LogoMark />
      <span>
        mingle<i>.</i>
      </span>
    </Link>
  );
}
