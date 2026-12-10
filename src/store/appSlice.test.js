import { beforeEach, describe, expect, it, vi } from "vitest";
import reducer, {
  cacheExternalSummary,
  clearUnread,
  incrementUnread,
  loginUser,
  logoutUser,
  receiveChatMessage,
  removeSavedRoom,
  setActivePage,
  setActiveRoom,
  setGroupsSnapshot,
  setUserProfile,
} from "./appSlice.js";

describe("appSlice Redux reducer", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it("logs a user in and clears state cleanly on logout", () => {
    const initial = reducer(undefined, { type: "@@INIT" });
    const loggedIn = reducer(
      initial,
      loginUser({ name: "Hitesh", email: "hitesh@gmail.com", role: "reader" })
    );
    expect(loggedIn.user?.name).toBe("Hitesh");
    expect(loggedIn.active).toBe("home");

    const withUnread = reducer(loggedIn, incrementUnread());
    expect(withUnread.groups.unreadCount).toBe(1);

    const loggedOut = reducer(withUnread, logoutUser());
    expect(loggedOut.user).toBeNull();
    expect(loggedOut.groups.unreadCount).toBe(0);
  });

  it("clears unread badge when navigating to groups page", () => {
    let state = reducer(undefined, { type: "@@INIT" });
    state = reducer(state, incrementUnread());
    state = reducer(state, incrementUnread());
    expect(state.groups.unreadCount).toBe(2);

    state = reducer(state, setActivePage("groups"));
    expect(state.active).toBe("groups");
    expect(state.groups.unreadCount).toBe(0);

    state = reducer(state, incrementUnread());
    state = reducer(state, clearUnread());
    expect(state.groups.unreadCount).toBe(0);
  });

  it("deduplicates incoming socket messages by id and stores group snapshots", () => {
    let state = reducer(undefined, { type: "@@INIT" });
    const msg = {
      id: "m1",
      roomId: "room-abc",
      senderEmail: "a@chitkara.edu.in",
      senderName: "@quiet_senior",
      text: "Hello!",
    };

    state = reducer(state, receiveChatMessage(msg));
    state = reducer(state, receiveChatMessage(msg));
    expect(state.groups.messagesByRoom["room-abc"]).toHaveLength(1);

    state = reducer(
      state,
      setGroupsSnapshot({
        students: [{ id: "6da3ec58", name: "Hitesh" }],
        recommendations: [{ id: "6da3ec58", reason: "Same university" }],
        sent: [],
        received: [],
        saved: [],
      })
    );
    expect(state.groups.students).toHaveLength(1);
    expect(state.groups.recommendations).toHaveLength(1);
  });

  it("caches external AI summary responses by normalized key", () => {
    const initial = reducer(undefined, { type: "@@INIT" });
    const result = { status: "ok", summary: "Positive hostel feedback." };
    const next = reducer(
      initial,
      cacheExternalSummary({ key: "chitkara university|hostels", result })
    );
    expect(next.summaryCache["chitkara university|hostels"]).toEqual(result);
  });

  it("persists user and updated username across page refreshes and clears on logout", async () => {
    let state = reducer(undefined, { type: "@@INIT" });
    state = reducer(
      state,
      loginUser({
        name: "Hitesh",
        username: "hitesh_1234",
        email: "hitesh@gmail.com",
        role: "reader",
      })
    );

    state = reducer(
      state,
      setUserProfile({ ...state.user, username: "custom_hitesh" })
    );

    vi.resetModules();
    const { default: reloadedReducer } = await import("./appSlice.js");
    const restored = reloadedReducer(undefined, { type: "@@INIT" });
    expect(restored.user?.username).toBe("custom_hitesh");
    expect(restored.user?.email).toBe("hitesh@gmail.com");

    const loggedOut = reloadedReducer(restored, logoutUser());
    expect(loggedOut.user).toBeNull();
    expect(localStorage.getItem("unfiltered.user.v1")).toBeNull();
  });

  it("removes a saved contact/group room and clears activeRoomId when removed", () => {
    let state = reducer(undefined, { type: "@@INIT" });
    state = reducer(
      state,
      setGroupsSnapshot({
        students: [],
        recommendations: [],
        sent: [],
        received: [],
        saved: [
          { roomId: "dm-1", type: "dm", peer: { id: "p1", name: "@peer" } },
          { roomId: "grp-2", type: "group", name: "Study", peer: { id: "g2" } },
        ],
      })
    );
    state = reducer(state, setActiveRoom("dm-1"));
    expect(state.groups.activeRoomId).toBe("dm-1");

    state = reducer(state, removeSavedRoom("dm-1"));
    expect(state.groups.saved).toHaveLength(1);
    expect(state.groups.saved[0].roomId).toBe("grp-2");
    expect(state.groups.activeRoomId).toBeNull();
  });
});
