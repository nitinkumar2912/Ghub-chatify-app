import toast from "react-hot-toast";
import { useAuthStore } from "../store/useAuthStore";
import { idOf } from "./format";

let audio;
function playChime() {
  try {
    audio ||= new AudioContext();
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.setValueAtTime(740, now);
    oscillator.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(now + 0.21);
  } catch {
    // Browsers block sound until the person has interacted with the page.
  }
}

export function notifyMessage(message, sender) {
  const user = useAuthStore.getState().user;
  const senderId = idOf(sender);
  if (user?.mutedUsers?.some((id) => idOf(id) === senderId)) return;
  const prefs = user?.notificationPrefs ?? {};
  const name = sender?.fullName || "Someone";

  if (prefs.sound !== false) playChime();
  if (!document.hidden) {
    toast(`New message from ${name}`, { id: `message-${senderId}` });
    return;
  }
  if (prefs.desktop && "Notification" in window && Notification.permission === "granted") {
    const text = prefs.messagePreview === false ? "" : message.text || "Sent a photo";
    try {
      const notification = new Notification(name, {
        body: text || "You have a new message",
        icon: sender?.profilePic || "/icon-192.png",
        tag: `mingle-${senderId}`,
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch {
      // Chrome on Android only allows notifications from a service worker.
    }
  }
}
