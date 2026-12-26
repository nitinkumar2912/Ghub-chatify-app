import { idOf, initials } from "../lib/format";

const TONES = 5;
const toneOf = (id) => (id ? parseInt(id.slice(-4), 16) % TONES || 0 : 0);

/** Decorative: the person's name is always written next to it. */
export default function Avatar({ person, size = 44, online = false }) {
  return (
    <span
      className="avatar"
      data-tone={toneOf(idOf(person))}
      style={{ "--size": `${size}px` }}
      aria-hidden="true"
    >
      {person?.profilePic ? (
        <img src={person.profilePic} alt="" width={size} height={size} loading="lazy" />
      ) : (
        initials(person?.fullName)
      )}
      {online && <i className="avatar-online" />}
    </span>
  );
}
