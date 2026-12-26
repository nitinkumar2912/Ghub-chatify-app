export const idOf = (value) => String(value?._id ?? value ?? "");

export const initials = (name) =>
  (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => [...part][0])
    .join("")
    .toUpperCase();

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

function daysAgo(date) {
  const startOfDay = (value) => new Date(value).setHours(0, 0, 0, 0);
  return Math.round((startOfDay(Date.now()) - startOfDay(date)) / 86_400_000);
}

export const clockTime = (value) => time.format(new Date(value));
export const isSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

export function listTime(value) {
  if (!value) return "";
  const days = daysAgo(value);
  if (days <= 0) return clockTime(value);
  return days === 1 ? "Yesterday" : shortDate.format(new Date(value));
}

export function dayLabel(value) {
  const days = daysAgo(value);
  if (days <= 0) return "Today";
  return days === 1 ? "Yesterday" : longDate.format(new Date(value));
}

export function lastSeenLabel(value) {
  if (!value) return "Offline";
  const label = listTime(value);
  return `Last seen ${label === "Yesterday" ? "yesterday" : label}`;
}

export function messagePreview(message) {
  if (!message) return "Say hello";
  if (message.deletedAt) return "Message deleted";
  return message.text || "Sent a photo";
}
