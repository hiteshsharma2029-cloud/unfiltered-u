import { createSlice } from "@reduxjs/toolkit";

const USER_STORAGE_KEY = "unfiltered.user.v1";
const SETTINGS_OWNER_KEY = "unfiltered.settings.profileOwner.v1";

function loadSavedUser() {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed.email || parsed.collegeEmail)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function persistUser(user) {
  try {
    if (typeof localStorage === "undefined") return;
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
      localStorage.removeItem(SETTINGS_OWNER_KEY);
    }
  } catch {
    // Keep in-memory session working if storage is blocked.
  }
}

const initialGroupsState = {
  connected: false,
  students: [],
  recommendations: [],
  sent: [],
  received: [],
  saved: [],
  activeRoomId: null,
  messagesByRoom: {},
  typingByRoom: {},
  unreadCount: 0,
  toast: "",
};

const initialState = {
  active: "home",
  user: loadSavedUser(),
  groupsIntroSeen: false,
  groups: initialGroupsState,
  summaryCache: {},
};

const appSlice = createSlice({
  name: "app",
  initialState,
  reducers: {
    setActivePage(state, action) {
      state.active = action.payload;
      if (action.payload === "groups") {
        state.groups.unreadCount = 0;
      }
    },
    loginUser(state, action) {
      state.user = action.payload;
      state.active = "home";
      persistUser(action.payload);
    },
    logoutUser(state) {
      state.user = null;
      state.active = "home";
      state.groups = initialGroupsState;
      persistUser(null);
    },
    setUserProfile(state, action) {
      state.user = action.payload;
      persistUser(action.payload);
    },
    markGroupsIntroSeen(state) {
      state.groupsIntroSeen = true;
    },
    setSocketConnected(state, action) {
      state.groups.connected = Boolean(action.payload);
    },
    setGroupsSnapshot(state, action) {
      const snap = action.payload || {};
      state.groups.students = Array.isArray(snap.students) ? snap.students : [];
      state.groups.recommendations = Array.isArray(snap.recommendations)
        ? snap.recommendations
        : [];
      state.groups.sent = Array.isArray(snap.sent) ? snap.sent : [];
      state.groups.received = Array.isArray(snap.received) ? snap.received : [];
      state.groups.saved = Array.isArray(snap.saved) ? snap.saved : [];
      if (
        state.groups.activeRoomId &&
        !state.groups.saved.some(
          (room) => room.roomId === state.groups.activeRoomId
        )
      ) {
        state.groups.activeRoomId = null;
      }
    },
    setActiveRoom(state, action) {
      state.groups.activeRoomId = action.payload || null;
      if (action.payload) {
        state.groups.unreadCount = 0;
      }
    },
    removeSavedRoom(state, action) {
      const roomId = action.payload;
      if (!roomId) return;
      state.groups.saved = state.groups.saved.filter(
        (room) => room.roomId !== roomId
      );
      if (state.groups.activeRoomId === roomId) {
        state.groups.activeRoomId = null;
      }
    },
    setRoomHistory(state, action) {
      const { roomId, messages } = action.payload || {};
      if (!roomId || !Array.isArray(messages)) return;
      state.groups.messagesByRoom[roomId] = messages;
    },
    receiveChatMessage(state, action) {
      const msg = action.payload;
      if (!msg?.roomId) return;
      const list = state.groups.messagesByRoom[msg.roomId] || [];
      if (!list.some((item) => item.id === msg.id)) {
        list.push(msg);
        state.groups.messagesByRoom[msg.roomId] = list;
      }
    },
    setTypingUser(state, action) {
      const { roomId, senderName, typing } = action.payload || {};
      if (!roomId) return;
      state.groups.typingByRoom[roomId] = typing ? senderName : "";
    },
    incrementUnread(state) {
      state.groups.unreadCount += 1;
    },
    clearUnread(state) {
      state.groups.unreadCount = 0;
    },
    setGroupsToast(state, action) {
      state.groups.toast = String(action.payload || "");
    },
    cacheExternalSummary(state, action) {
      const { key, result } = action.payload || {};
      if (!key || !result) return;
      state.summaryCache[key] = result;
    },
  },
});

export const {
  setActivePage,
  loginUser,
  logoutUser,
  setUserProfile,
  markGroupsIntroSeen,
  setSocketConnected,
  setGroupsSnapshot,
  setActiveRoom,
  removeSavedRoom,
  setRoomHistory,
  receiveChatMessage,
  setTypingUser,
  incrementUnread,
  clearUnread,
  setGroupsToast,
  cacheExternalSummary,
} = appSlice.actions;

export default appSlice.reducer;
