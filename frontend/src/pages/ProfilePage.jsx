import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, LockKeyhole } from "lucide-react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { FormMessage, SubmitButton } from "../components/AuthLayout";
import Avatar from "../components/Avatar";
import { ConfirmDialog } from "../components/Dialog";
import Field from "../components/Field";
import ThemeToggle from "../components/ThemeToggle";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useSubmit } from "../hooks/useSubmit";
import { api, errorMessage } from "../lib/api";
import { compressImage, IMAGE_TYPES } from "../lib/image";
import { useAuthStore } from "../store/useAuthStore";
import { useChatStore } from "../store/useChatStore";

function PhotoPicker({ user }) {
  const updateProfilePic = useAuthStore((state) => state.updateProfilePic);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      await updateProfilePic(await compressImage(file, { maxSize: 512, quality: 0.88 }));
      toast.success("Photo updated");
    } catch (error) {
      toast.error(
        error.config ? errorMessage(error, "Could not upload this photo") : error.message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="photo-picker">
      <Avatar person={user} size={88} />
      <div>
        <h1>{user.fullName}</h1>
        <p className="muted">{user.email}</p>
        <button
          className="button small"
          type="button"
          disabled={busy}
          onClick={() => inputRef.current.click()}
        >
          <Camera size={16} /> {busy ? "Uploading…" : "Change photo"}
        </button>
        <input ref={inputRef} type="file" accept={IMAGE_TYPES} hidden onChange={upload} />
      </div>
    </div>
  );
}

function DetailsForm({ user }) {
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const [form, setForm] = useState({
    fullName: user.fullName,
    username: user.username || "",
    bio: user.bio || "",
  });
  const { submit, busy, error } = useSubmit(async () => {
    await updateProfile(form);
    toast.success("Profile saved");
  });
  const bind = (name) => ({
    value: form[name],
    onChange: (event) => setForm({ ...form, [name]: event.target.value }),
  });
  return (
    <form className="panel" onSubmit={submit}>
      <h2>About you</h2>
      <Field label="Name" autoComplete="name" maxLength={60} required {...bind("fullName")} />
      <Field
        label="Username"
        autoComplete="username"
        maxLength={30}
        hint="Friends can find you with this. Letters, numbers and underscores."
        {...bind("username")}
      />
      <div className="field">
        <label htmlFor="bio">Bio</label>
        <textarea id="bio" rows={3} maxLength={200} {...bind("bio")} />
      </div>
      <FormMessage error>{error?.message}</FormMessage>
      <SubmitButton busy={busy}>Save changes</SubmitButton>
    </form>
  );
}

const PREFERENCES = [
  ["sound", "Sound", "Play a soft chime for new messages."],
  ["desktop", "Desktop notifications", "Shown while mingle is open in another tab."],
  ["messagePreview", "Show message text", "Include what was said in the notification."],
];

function NotificationSettings({ user }) {
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const [busy, setBusy] = useState(false);
  async function change(key, enabled) {
    if (key === "desktop" && enabled) {
      if (!("Notification" in window)) {
        toast.error("This browser does not support notifications");
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        toast.error("Allow notifications in your browser settings first");
        return;
      }
    }
    setBusy(true);
    try {
      await updateProfile({ notificationPrefs: { [key]: enabled } });
    } catch (error) {
      toast.error(errorMessage(error, "Could not save this setting"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>Notifications</h2>
      {PREFERENCES.map(([key, label, hint]) => (
        <label className="switch-row" key={key}>
          <span>
            <strong>{label}</strong>
            <small>{hint}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            disabled={busy}
            checked={user.notificationPrefs?.[key] ?? key !== "desktop"}
            onChange={(event) => change(key, event.target.checked)}
          />
        </label>
      ))}
    </section>
  );
}

function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const { submit, busy, error } = useSubmit(async () => {
    const { data } = await api.post("/auth/change-password", { currentPassword, newPassword });
    setCurrentPassword("");
    setNewPassword("");
    toast.success(data.message);
  });
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Password</h2>
      <Field
        label="Current password"
        icon={LockKeyhole}
        type="password"
        autoComplete="current-password"
        required
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
      />
      <Field
        label="New password"
        icon={LockKeyhole}
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters. Other devices will be signed out."
        minLength={10}
        required
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
      />
      <FormMessage error>{error?.message}</FormMessage>
      <SubmitButton busy={busy}>Change password</SubmitButton>
    </form>
  );
}

function BlockedPeople() {
  const setBlocked = useChatStore((state) => state.setBlocked);
  const [people, setPeople] = useState([]);
  useEffect(() => {
    let isCurrent = true;
    api
      .get("/messages/people/blocked")
      .then(({ data }) => isCurrent && setPeople(data))
      .catch((error) => toast.error(errorMessage(error, "Could not load blocked people")));
    return () => {
      isCurrent = false;
    };
  }, []);
  async function unblock(id) {
    if (await setBlocked(id, false)) setPeople((list) => list.filter(({ _id }) => _id !== id));
  }
  return (
    <section className="panel">
      <h2>Blocked people</h2>
      {people.length === 0 && <p className="muted">You haven’t blocked anyone.</p>}
      {people.map((person) => (
        <div className="blocked-row" key={person._id}>
          <Avatar person={person} size={36} />
          <span>{person.fullName}</span>
          <button className="button small" type="button" onClick={() => unblock(person._id)}>
            Unblock
          </button>
        </div>
      ))}
    </section>
  );
}

export default function ProfilePage({ theme, toggleTheme }) {
  useDocumentTitle("Your profile · mingle");
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [isConfirming, setIsConfirming] = useState(false);
  return (
    <div className="profile">
      <header className="profile-top">
        <Link className="button small" to="/chat">
          <ArrowLeft size={16} /> Messages
        </Link>
        <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
      </header>
      <main>
        <PhotoPicker user={user} />
        <DetailsForm user={user} />
        <NotificationSettings user={user} />
        <PasswordForm />
        <BlockedPeople />
        <section className="panel">
          <h2>Sign out</h2>
          <div className="button-row">
            <button className="button" type="button" onClick={() => logout()}>
              Sign out
            </button>
            <button className="button" type="button" onClick={() => setIsConfirming(true)}>
              Sign out everywhere
            </button>
          </div>
        </section>
      </main>
      {isConfirming && (
        <ConfirmDialog
          title="Sign out everywhere?"
          text="Every phone and computer using this account, including this one, will need to sign in again."
          action="Sign out everywhere"
          onClose={() => setIsConfirming(false)}
          onConfirm={() => logout({ everywhere: true })}
        />
      )}
    </div>
  );
}
