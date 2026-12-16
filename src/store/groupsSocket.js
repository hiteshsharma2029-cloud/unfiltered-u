import { io } from "socket.io-client";
import { store } from "./index.js";
import {
  incrementUnread,
  receiveChatMessage,
  setGroupsSnapshot,
  setGroupsToast,
  setRoomHistory,
  setSocketConnected,
  setTypingUser,
} from "./appSlice.js";

const API_BASE = String(import.meta.env.VITE_API_BASE || "").trim().replace(/\/+$/, "");
const SOCKET_URL = API_BASE || undefined;

let activeSocket = null;
let connectedEmail = "";

export function syncGroupsSocket(user) {
  const email = String(user?.collegeEmail || user?.email || "")
    .trim()
    .toLowerCase();

  if (!user || !email) {
    if (activeSocket) {
      activeSocket.disconnect();
      activeSocket = null;
      connectedEmail = "";
      store.dispatch(setSocketConnected(false));
    }
    return;
  }

  if (activeSocket && connectedEmail === email) {
    return;
  }

  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }

  const name = String(user?.name || email.split("@")[0] || "Student").trim();
  const socket = io(SOCKET_URL, {
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 10,
    timeout: 20000,
    auth: {
      email,
      role: user?.role || "verifiedStudent",
      name,
      username: user?.username || "",
      university:
        user?.university ||
        (user?.role === "reader" ? "Prospective Student" : "College Student"),
      branch: user?.branch || "",
      course: user?.course || "",
      graduatingYear: user?.graduatingYear || "",
      semester: user?.semester || "",
    },
  });

  activeSocket = socket;
  connectedEmail = email;

  socket.on("connect", () => {
    store.dispatch(setSocketConnected(true));
  });

  socket.on("disconnect", () => {
    store.dispatch(setSocketConnected(false));
  });

  socket.on("connect_error", () => {
    store.dispatch(setSocketConnected(false));
  });

  socket.on("groups:state", (snapshot) => {
    store.dispatch(setGroupsSnapshot(snapshot));
  });

  socket.on("groups:toast", (payload) => {
    if (payload?.message) {
      store.dispatch(setGroupsToast(payload.message));
    }
  });

  socket.on("groups:chat:message", (msg) => {
    store.dispatch(receiveChatMessage(msg));
  });

  socket.on("groups:chat:notify", (payload) => {
    const state = store.getState().app;
    const viewingRoom =
      state.active === "groups" &&
      state.groups.activeRoomId === payload?.roomId;
    if (!viewingRoom) {
      store.dispatch(incrementUnread());
      if (payload?.senderName) {
        store.dispatch(setGroupsToast(`New message from ${payload.senderName}`));
      }
    }
  });

  socket.on("groups:chat:typing", (payload) => {
    store.dispatch(setTypingUser(payload));
  });
}

export function emitProfileUpdate(
  username,
  { notifyChats = false, name, university, semester } = {}
) {
  return new Promise((resolve) => {
    if (!activeSocket || !activeSocket.connected) {
      resolve({ ok: true, localOnly: true });
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ ok: true, timedOut: true });
      }
    }, 1500);
    const payload = { username, notifyChats: Boolean(notifyChats) };
    if (typeof name === "string") payload.name = name;
    if (typeof university === "string") payload.university = university;
    if (typeof semester === "string") payload.semester = semester;
    activeSocket.emit("groups:profile:update", payload, (resp) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(resp || { ok: false, message: "Could not update profile." });
      }
    });
  });
}

export function emitCreateGroup({ name, topic, inviteEmails }) {
  return new Promise((resolve) => {
    if (!activeSocket || !activeSocket.connected) {
      resolve({ ok: false, message: "Connecting to server — try again in a moment." });
      return;
    }
    activeSocket.emit(
      "groups:create",
      { name, topic, inviteEmails },
      (resp) => {
        resolve(resp || { ok: false, message: "Could not create group." });
      }
    );
  });
}

export function emitInviteToGroup({ roomId, toEmail }) {
  return new Promise((resolve) => {
    if (!activeSocket || !activeSocket.connected) {
      resolve({ ok: false, message: "Connecting to server — try again in a moment." });
      return;
    }
    activeSocket.emit("groups:invite:member", { roomId, toEmail }, (resp) => {
      resolve(resp || { ok: false, message: "Could not send group invite." });
    });
  });
}

export function emitGroupRequestSend(toEmail) {
  return new Promise((resolve) => {
    if (!activeSocket || !activeSocket.connected) {
      resolve({ ok: false, message: "Connecting to server — try again in a moment." });
      return;
    }
    activeSocket.emit("groups:request:send", { toEmail }, (resp) => {
      resolve(resp || { ok: false, message: "Could not send request." });
    });
  });
}

async function postJsonFallback(url, body, fallbackMessage) {
  try {
    const response = await fetch(`${API_BASE}${url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (data && typeof data.ok === "boolean") {
      return data;
    }
    return { ok: false, message: fallbackMessage };
  } catch {
    return { ok: false, message: fallbackMessage };
  }
}

export function emitGroupRequestCancel(requestId) {
  return new Promise((resolve) => {
    const fallback = () =>
      postJsonFallback(
        "/api/groups/request/cancel",
        { email: connectedEmail, requestId },
        "Could not remove request."
      );

    if (!activeSocket || !activeSocket.connected) {
      fallback().then(resolve);
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        fallback().then(resolve);
      }
    }, 1800);
    activeSocket.emit("groups:request:cancel", { requestId }, (resp) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(resp || { ok: false, message: "Could not remove request." });
      }
    });
  });
}

export function emitGroupRequestRespond(requestId, action) {
  return new Promise((resolve) => {
    if (!activeSocket) {
      resolve({ ok: false, message: "Not connected." });
      return;
    }
    activeSocket.emit("groups:request:respond", { requestId, action }, (resp) => {
      resolve(resp || { ok: false, message: "Could not update request." });
    });
  });
}

export function emitRemoveSavedGroup(roomId) {
  return new Promise((resolve) => {
    const fallback = () =>
      postJsonFallback(
        "/api/groups/saved/remove",
        { email: connectedEmail, roomId },
        "Could not remove saved group."
      );

    if (!activeSocket || !activeSocket.connected) {
      fallback().then(resolve);
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        fallback().then(resolve);
      }
    }, 1800);
    activeSocket.emit("groups:saved:remove", { roomId }, (resp) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(resp || { ok: false, message: "Could not remove saved group." });
      }
    });
  });
}

export function loadRoomChatHistory(roomId) {
  if (!activeSocket || !roomId) return;
  activeSocket.emit("groups:chat:history", { roomId }, (resp) => {
    if (resp?.ok && Array.isArray(resp.messages)) {
      store.dispatch(setRoomHistory({ roomId, messages: resp.messages }));
    }
  });
}

export function emitChatMessage(roomId, text) {
  return new Promise((resolve) => {
    if (!activeSocket || !activeSocket.connected) {
      store.dispatch(setGroupsToast("Disconnected from chat server."));
      resolve(false);
      return;
    }
    activeSocket.emit("groups:chat:send", { roomId, text }, (resp) => {
      if (!resp?.ok) {
        store.dispatch(setGroupsToast(resp?.message || "Message could not be sent."));
        resolve(false);
        return;
      }
      resolve(true);
    });
  });
}

export function emitChatTyping(roomId, typing) {
  if (activeSocket?.connected && roomId) {
    activeSocket.emit("groups:chat:typing", { roomId, typing });
  }
}
