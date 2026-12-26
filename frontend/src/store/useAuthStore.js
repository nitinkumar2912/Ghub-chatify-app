import toast from "react-hot-toast";
import { create } from "zustand";
import { api, errorMessage } from "../lib/api";
import { useChatStore } from "./useChatStore";

const WAKING_AFTER_MS = 3000;
const GIVE_UP_AFTER_MS = 150_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let sessionRequest = null;

export const useAuthStore = create((set, get) => ({
  user: null,
  /** "loading" until the server has said who is signed in. */
  status: "loading",
  /** True while the first answer takes longer than usual, as after a cold start. */
  serverIsWaking: false,
  /** True after giving up. `loadSession` starts again. */
  serverIsDown: false,

  /** Asks who is signed in, and keeps asking while the server is starting up. */
  loadSession: () => {
    sessionRequest ||= (async () => {
      const startedAt = Date.now();
      set({ serverIsDown: false });
      const wakingTimer = setTimeout(() => set({ serverIsWaking: true }), WAKING_AFTER_MS);
      for (let attempt = 0; get().status === "loading"; attempt++) {
        try {
          const { data } = await api.post("/auth/session", undefined, { timeout: 70_000 });
          // While the server sleeps, Render can answer with its own HTML page.
          if (data?.user === undefined) throw new Error("This answer is not from our server");
          // Someone may have signed in while this request was on its way.
          if (get().status === "loading") set({ user: data.user, status: "ready" });
        } catch {
          // Any error here means "no answer yet", never "signed out".
          if (Date.now() - startedAt > GIVE_UP_AFTER_MS) {
            set({ serverIsDown: true });
            break;
          }
          await sleep(Math.min(1000 * 1.5 ** attempt, 8000));
        }
      }
      clearTimeout(wakingTimer);
      set({ serverIsWaking: false });
      sessionRequest = null;
    })();
    return sessionRequest;
  },

  setUser: (user) => set({ user, status: "ready" }),
  patchUser: (changes) => set((state) => ({ user: state.user && { ...state.user, ...changes } })),

  signup: async (form) => {
    const { data } = await api.post("/auth/signup", form);
    if (!data.requiresEmailVerification) get().setUser(data);
    return data;
  },
  login: async (form) => {
    const { data } = await api.post("/auth/login", form);
    get().setUser(data);
  },
  verifyEmail: async (form) => {
    const { data } = await api.post("/auth/verify-email", form);
    get().setUser(data);
  },

  logout: async ({ everywhere = false } = {}) => {
    const userId = get().user?._id;
    try {
      await api.post(everywhere ? "/auth/logout-all" : "/auth/logout");
      useChatStore.getState().clearOutbox(userId);
      set({ user: null });
    } catch (error) {
      toast.error(errorMessage(error, "Could not sign out"));
    }
  },

  updateProfile: async (changes) => {
    const { data } = await api.patch("/auth/update-user-profile", changes);
    get().setUser(data);
  },
  updateProfilePic: async (profilePic) => {
    const { data } = await api.put("/auth/update-profile", { profilePic });
    get().setUser(data);
  },
}));
