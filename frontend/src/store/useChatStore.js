import toast from "react-hot-toast";
import { io } from "socket.io-client";
import { create } from "zustand";
import {
  api,
  errorMessage,
  isTemporary,
  isUnauthorized,
  refreshSession,
  SESSION_EXPIRED,
  SOCKET_URL,
} from "../lib/api";
import { idOf } from "../lib/format";
import { notifyMessage } from "../lib/notify";
import { readStorage, writeStorage } from "../lib/storage";
import { useAuthStore } from "./useAuthStore";

const PAGE_SIZE = 50;
const OUTBOX_RETRY_MS = 5000;
const TYPING_TIMEOUT_MS = 6000;
const isPending = (message) => Boolean(message.localStatus);

/** Adds or replaces messages, keeps them in order, and leaves unsent ones at the end. */
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [idOf(message), message]));
  for (const message of incoming) {
    // A sent message starts under its client id and is then replaced by the stored one.
    if (message.clientMessageId && idOf(message) !== message.clientMessageId)
      byId.delete(message.clientMessageId);
    byId.set(idOf(message), message);
  }
  return [...byId.values()].sort(
    (a, b) =>
      isPending(a) - isPending(b) ||
      new Date(a.createdAt) - new Date(b.createdAt) ||
      (idOf(a) < idOf(b) ? -1 : 1),
  );
}

const byLatestMessage = (a, b) =>
  new Date(b.lastMessage?.createdAt || 0) - new Date(a.lastMessage?.createdAt || 0);

function upsertChat(chats, partner, changes) {
  const id = idOf(partner);
  const previous = chats.find((chat) => idOf(chat) === id);
  const next = {
    unreadCount: 0,
    ...previous,
    ...partner,
    ...(typeof changes === "function" ? changes(previous) : changes),
  };
  return [next, ...chats.filter((chat) => idOf(chat) !== id)].sort(byLatestMessage);
}

const emptyConversation = {
  activeUser: null,
  messages: [],
  pinned: [],
  olderCursor: null,
  messagesStatus: "idle",
  isLoadingOlder: false,
};
const signedOut = {
  ...emptyConversation,
  socket: null,
  userId: null,
  connection: "connecting",
  chats: [],
  chatsStatus: "loading",
  chatsBefore: null,
  online: {},
  lastSeen: {},
  typing: {},
};

let retryTimer;
let isFlushing = false;
const typingTimers = new Map();
const outboxKey = (userId) => `mingle-outbox-${userId}`;

export const useChatStore = create((set, get) => {
  const isActive = (userId) => idOf(get().activeUser) === userId;
  const isReading = (userId) => isActive(userId) && !document.hidden;

  function saveOutbox(outbox) {
    set({ outbox });
    // Photos are too large for localStorage, so only text survives a reload.
    writeStorage(
      outboxKey(get().userId),
      outbox.filter(({ image }) => !image),
    );
  }

  function applyUpdate(message) {
    const inActiveChat = isActive(message.senderId) || isActive(message.receiverId);
    set((state) => ({
      pinned: inActiveChat
        ? [message, ...state.pinned.filter((item) => idOf(item) !== idOf(message))]
            .filter((item) => item.isPinned)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        : state.pinned,
      messages: state.messages.some((item) => idOf(item) === idOf(message))
        ? mergeMessages(state.messages, [message])
        : state.messages,
      chats: state.chats.map((chat) =>
        idOf(chat.lastMessage) === idOf(message) ? { ...chat, lastMessage: message } : chat,
      ),
    }));
  }

  function patchMessages(ids, changes) {
    const targets = new Set(ids.map(String));
    const patch = (message) =>
      message && targets.has(idOf(message)) ? { ...message, ...changes(message) } : message;
    set((state) => ({
      messages: state.messages.map(patch),
      chats: state.chats.map((chat) => ({ ...chat, lastMessage: patch(chat.lastMessage) })),
    }));
  }

  /** Runs a request for one message and shows the result everywhere it appears. */
  async function change(request, failure) {
    try {
      applyUpdate((await request()).data);
      return true;
    } catch (error) {
      toast.error(errorMessage(error, failure));
      return false;
    }
  }

  async function fetchLatest(userId) {
    const [{ data }, pinned] = await Promise.all([
      api.get(`/messages/${userId}`, { params: { limit: PAGE_SIZE } }),
      // Pins are an extra. The conversation still opens without them.
      api.get(`/messages/${userId}/pinned`).catch(() => null),
    ]);
    if (!isActive(userId)) return;
    if (pinned) set({ pinned: pinned.data });
    set((state) => {
      const known = new Set(state.messages.map(idOf));
      // After a long time offline there can be a gap between the old and new pages.
      const hasGap = data.hasMore && !data.messages.some((message) => known.has(idOf(message)));
      const kept = hasGap ? state.messages.filter(isPending) : state.messages;
      const isFirstPage = !state.messages.some((message) => !isPending(message));
      return {
        messages: mergeMessages(kept, data.messages),
        olderCursor: hasGap || isFirstPage ? data.nextCursor : state.olderCursor,
        messagesStatus: "ready",
      };
    });
    get().markRead();
  }

  function setTyping(userId, isTyping) {
    clearTimeout(typingTimers.get(userId));
    // Clears itself in case the "stopped typing" event is lost.
    if (isTyping)
      typingTimers.set(
        userId,
        setTimeout(() => setTyping(userId, false), TYPING_TIMEOUT_MS),
      );
    set((state) => ({ typing: { ...state.typing, [userId]: isTyping } }));
  }

  function onNewMessage({ partner, ...message }) {
    const partnerId = idOf(partner);
    const incoming = idOf(message.senderId) === partnerId;
    const reading = isReading(partnerId);
    set((state) => ({
      messages: isActive(partnerId) ? mergeMessages(state.messages, [message]) : state.messages,
      chats: upsertChat(state.chats, partner, (previous) => ({
        lastMessage: message,
        unreadCount: reading ? 0 : (previous?.unreadCount || 0) + (incoming ? 1 : 0),
      })),
    }));
    if (!incoming) return;
    setTyping(partnerId, false);
    if (reading) get().markRead();
    else notifyMessage(message, partner);
  }

  async function onConnectError(socket, error) {
    set({ connection: "offline" });
    // socket.io retries lost connections by itself, but not ones the server refused.
    if (socket.active) return;
    if (error.message === "UNAUTHENTICATED") {
      try {
        await refreshSession();
      } catch (refreshError) {
        if (isUnauthorized(refreshError)) {
          window.dispatchEvent(new Event(SESSION_EXPIRED));
          return;
        }
      }
    }
    setTimeout(() => {
      if (get().socket === socket) socket.connect();
    }, 2000);
  }

  return {
    ...signedOut,
    outbox: [],

    connect: (userId) => {
      if (get().userId === userId) return;
      if (get().userId) get().disconnect();
      const socket = io(SOCKET_URL, { withCredentials: true, reconnectionDelayMax: 15_000 });
      set({ socket, userId, outbox: readStorage(outboxKey(userId), []) });

      socket.on("connect", () => {
        set({ connection: "online" });
        // Anything sent before this moment never reached this tab, so ask for it. That is also
        // true the first time: a message can arrive between loading the page and connecting.
        get().resync();
        get().flushOutbox();
      });
      socket.on("disconnect", (reason) => {
        set({ connection: "offline", typing: {}, online: {} });
        // The server closed it on purpose, so check whether we are still signed in.
        if (reason === "io server disconnect") socket.connect();
      });
      socket.on("connect_error", (error) => onConnectError(socket, error));
      socket.on("presence:snapshot", (ids) =>
        set({ online: Object.fromEntries(ids.map((id) => [id, true])) }),
      );
      socket.on("presence:update", ({ userId: id, online, lastSeen }) =>
        set((state) => ({
          online: { ...state.online, [id]: online },
          lastSeen: lastSeen ? { ...state.lastSeen, [id]: lastSeen } : state.lastSeen,
        })),
      );
      socket.on("typing:update", ({ userId: id, isTyping }) => setTyping(id, isTyping));
      socket.on("message:new", onNewMessage);
      socket.on("message:updated", applyUpdate);
      socket.on("message:delivered", ({ messageIds, deliveredAt }) =>
        patchMessages(messageIds, () => ({ deliveredAt })),
      );
      socket.on("message:read", ({ messageIds, readAt }) =>
        patchMessages(messageIds, (message) => ({
          isRead: true,
          readAt,
          deliveredAt: message.deliveredAt || readAt,
        })),
      );
      socket.on("conversation:read", ({ withUserId }) =>
        set((state) => ({
          chats: state.chats.map((chat) =>
            idOf(chat) === withUserId ? { ...chat, unreadCount: 0 } : chat,
          ),
        })),
      );
      get().loadChats();
    },

    disconnect: () => {
      const { socket } = get();
      socket?.removeAllListeners();
      socket?.disconnect();
      clearTimeout(retryTimer);
      typingTimers.forEach(clearTimeout);
      typingTimers.clear();
      set({ ...signedOut, outbox: [] });
    },

    resync: async () => {
      const activeId = idOf(get().activeUser);
      await Promise.all([
        get().loadChats(),
        activeId ? fetchLatest(activeId).catch(() => {}) : undefined,
      ]);
    },

    loadChats: async () => {
      try {
        const { data } = await api.get("/messages/chats");
        set({ chats: data.chats, chatsBefore: data.nextBefore, chatsStatus: "ready" });
      } catch {
        // Keep showing the list we already have, if there is one.
        set((state) => ({ chatsStatus: state.chats.length ? "ready" : "error" }));
      }
    },
    loadMoreChats: async () => {
      const before = get().chatsBefore;
      if (!before) return;
      set({ chatsBefore: null });
      try {
        const { data } = await api.get("/messages/chats", { params: { before } });
        set((state) => {
          const known = new Set(state.chats.map(idOf));
          return {
            chats: [...state.chats, ...data.chats.filter((chat) => !known.has(idOf(chat)))],
            chatsBefore: data.nextBefore,
          };
        });
      } catch (error) {
        set({ chatsBefore: before });
        toast.error(errorMessage(error, "Could not load more chats"));
      }
    },

    /** Opens a conversation. `person` is optional when only the id is known, as from a link. */
    openChat: async (userId, person) => {
      if (isActive(userId)) return;
      const pending = get().outbox.filter((item) => item.receiverId === userId);
      const known = person || get().chats.find((chat) => idOf(chat) === userId);
      set({
        ...emptyConversation,
        activeUser: known || { _id: userId, fullName: "" },
        messages: pending,
        messagesStatus: "loading",
      });
      try {
        if (!known) {
          const { data } = await api.get(`/messages/people/${userId}`);
          if (isActive(userId)) set({ activeUser: data });
        }
        await fetchLatest(userId);
      } catch (error) {
        if (!isActive(userId)) return;
        const unavailable = !isTemporary(error);
        set({ messagesStatus: unavailable ? "unavailable" : "error" });
      }
    },
    retryChat: () => {
      const { activeUser } = get();
      set({ activeUser: null });
      return get().openChat(idOf(activeUser), activeUser.fullName ? activeUser : undefined);
    },
    closeChat: () => set(emptyConversation),

    loadOlder: async () => {
      const { activeUser, olderCursor, isLoadingOlder } = get();
      if (!olderCursor || isLoadingOlder) return false;
      const userId = idOf(activeUser);
      set({ isLoadingOlder: true });
      try {
        const { data } = await api.get(`/messages/${userId}`, {
          params: { cursor: olderCursor, limit: PAGE_SIZE },
        });
        if (!isActive(userId)) return false;
        set((state) => ({
          messages: mergeMessages(state.messages, data.messages),
          olderCursor: data.nextCursor,
        }));
        return true;
      } catch (error) {
        toast.error(errorMessage(error, "Could not load older messages"));
        return false;
      } finally {
        if (isActive(userId)) set({ isLoadingOlder: false });
      }
    },
    /** Loads older pages until a message is present. Returns false when it is too far back. */
    loadUntil: async (messageId) => {
      const isLoaded = () => get().messages.some((message) => idOf(message) === messageId);
      for (let page = 0; page < 20 && !isLoaded(); page++) if (!(await get().loadOlder())) break;
      return isLoaded();
    },

    markRead: () => {
      const userId = idOf(get().activeUser);
      if (!userId || !isReading(userId)) return;
      get().socket?.emit("message:read", { withUserId: userId });
      set((state) => ({
        chats: state.chats.map((chat) =>
          idOf(chat) === userId && chat.unreadCount ? { ...chat, unreadCount: 0 } : chat,
        ),
      }));
    },
    sendTyping: (toUserId, isTyping) => {
      if (get().connection === "online") get().socket.emit("typing:update", { toUserId, isTyping });
    },

    /** Shows the message at once and hands it to the outbox, which does the sending. */
    sendMessage: ({ text, image, replyTo }) => {
      const { activeUser, userId, outbox } = get();
      const clientMessageId = crypto.randomUUID();
      const message = {
        _id: clientMessageId,
        clientMessageId,
        senderId: userId,
        receiverId: idOf(activeUser),
        text,
        image,
        replyTo,
        createdAt: new Date().toISOString(),
        localStatus: "sending",
      };
      saveOutbox([...outbox, message]);
      set((state) => ({
        messages: mergeMessages(state.messages, [message]),
        chats: upsertChat(state.chats, activeUser, { lastMessage: message }),
      }));
      return get().flushOutbox();
    },

    /** Sends waiting messages one at a time, so they arrive in the order they were written. */
    flushOutbox: async () => {
      if (isFlushing) return;
      isFlushing = true;
      clearTimeout(retryTimer);
      const owner = get().userId;
      try {
        for (;;) {
          const item = get().outbox.find(({ localStatus }) => localStatus !== "failed");
          if (!item || get().userId !== owner) return;
          const show = (message) => {
            if (isActive(item.receiverId))
              set((state) => ({ messages: mergeMessages(state.messages, [message]) }));
          };
          const setStatus = (localStatus) => {
            const next = { ...item, localStatus };
            saveOutbox(get().outbox.map((entry) => (idOf(entry) === idOf(item) ? next : entry)));
            show(next);
          };
          try {
            const { data } = await api.post(`/messages/send/${item.receiverId}`, {
              text: item.text,
              image: item.image || undefined,
              clientMessageId: item.clientMessageId,
              replyTo: item.replyTo ? idOf(item.replyTo) : undefined,
            });
            if (get().userId !== owner) return;
            saveOutbox(get().outbox.filter((entry) => idOf(entry) !== idOf(item)));
            show(data);
            set((state) => ({
              chats: state.chats.map((chat) =>
                idOf(chat.lastMessage) === item.clientMessageId
                  ? { ...chat, lastMessage: data }
                  : chat,
              ),
            }));
          } catch (error) {
            if (get().userId !== owner) return;
            if (isTemporary(error)) {
              setStatus("queued");
              retryTimer = setTimeout(() => get().flushOutbox(), OUTBOX_RETRY_MS);
              return;
            }
            setStatus("failed");
            toast.error(errorMessage(error, "Message could not be sent"));
          }
        }
      } finally {
        isFlushing = false;
      }
    },
    retryMessage: (messageId) => {
      saveOutbox(
        get().outbox.map((item) =>
          idOf(item) === messageId ? { ...item, localStatus: "sending" } : item,
        ),
      );
      patchMessages([messageId], () => ({ localStatus: "sending" }));
      return get().flushOutbox();
    },
    discardMessage: (messageId) => {
      saveOutbox(get().outbox.filter((item) => idOf(item) !== messageId));
      set((state) => ({ messages: state.messages.filter((item) => idOf(item) !== messageId) }));
      get().loadChats();
    },
    clearOutbox: (userId) => {
      set({ outbox: [] });
      writeStorage(outboxKey(userId), []);
    },

    editMessage: (id, text) =>
      change(() => api.patch(`/messages/${id}`, { text }), "Could not edit this message"),
    deleteMessage: (id) =>
      change(() => api.delete(`/messages/${id}`), "Could not delete this message"),
    toggleReaction: (id, emoji) =>
      change(() => api.post(`/messages/${id}/reactions`, { emoji }), "Could not add this reaction"),
    togglePin: (id) => change(() => api.post(`/messages/${id}/pin`), "Could not pin this message"),

    setBlocked: async (userId, blocked) => {
      try {
        const { data } = await api.post(`/messages/people/${userId}/block`, { blocked });
        useAuthStore.getState().patchUser({ blockedUsers: data.blockedUsers });
        if (blocked) {
          saveOutbox(get().outbox.filter((item) => item.receiverId !== userId));
          set((state) => ({ chats: state.chats.filter((chat) => idOf(chat) !== userId) }));
        } else {
          get().loadChats();
        }
        return true;
      } catch (error) {
        toast.error(errorMessage(error, "Could not update this person"));
        return false;
      }
    },
    setMuted: async (userId, muted) => {
      try {
        const { data } = await api.post(`/messages/people/${userId}/mute`, { muted });
        useAuthStore.getState().patchUser({ mutedUsers: data.mutedUsers });
        toast.success(muted ? "Notifications muted" : "Notifications on");
      } catch (error) {
        toast.error(errorMessage(error, "Could not update notifications"));
      }
    },
  };
});
