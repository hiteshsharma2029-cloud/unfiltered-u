import { describe, expect, it } from "vitest";
import reducer, {
  cacheExternalSummary,
  clearUnread,
  incrementUnread,
  loginUser,
  logoutUser,
  receiveChatMessage,
  setActivePage,
  setGroupsSnapshot,
} from "./appSlice.js";

describe("appSlice Redux reducer", () => {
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
});
