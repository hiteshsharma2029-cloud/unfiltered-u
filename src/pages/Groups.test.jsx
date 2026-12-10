import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import appReducer, {
  loginUser,
  setGroupsSnapshot,
  setRoomHistory,
} from "../store/appSlice.js";
import Groups from "./Groups.jsx";
import * as groupsSocket from "../store/groupsSocket.js";

vi.mock("../components/Animations/GroupsIntro", () => ({
  default: () => null,
}));

function renderGroups() {
  const store = configureStore({
    reducer: { app: appReducer },
  });
  store.dispatch(
    loginUser({
      role: "verifiedStudent",
      name: "Divy",
      username: "divy_old",
      email: "divy@chitkara.edu.in",
      collegeEmail: "divy@chitkara.edu.in",
      university: "Chitkara University",
      semester: "3",
    })
  );
  store.dispatch(
    setGroupsSnapshot({
      students: [
        {
          id: "p1",
          email: "peer@gmail.com",
          role: "reader",
          name: "@peer_user",
          username: "peer_user",
          university: "Prospective Student",
          online: true,
        },
        {
          id: "p2",
          email: "senior@iitd.edu.in",
          role: "verifiedStudent",
          name: "@quiet_senior",
          username: "quiet_senior",
          university: "IIT Delhi",
          course: "B.Tech",
          branch: "Computer Science",
          graduatingYear: "2027",
          semester: "6",
          online: true,
        },
      ],
      recommendations: [],
      sent: [],
      received: [],
      saved: [
        {
          roomId: "dm_peer",
          type: "dm",
          peer: {
            id: "p1",
            email: "peer@gmail.com",
            name: "@peer_user",
            university: "Prospective Student",
            semester: "",
            online: true,
          },
          members: [],
          createdAt: Date.now(),
          lastMessage: null,
        },
      ],
    })
  );
  store.dispatch(
    setRoomHistory({
      roomId: "dm_peer",
      messages: [
        {
          id: "sys-1",
          roomId: "dm_peer",
          type: "system",
          text: "@divy_old changed their username to @divy_new.",
          createdAt: Date.now(),
        },
      ],
    })
  );

  const view = render(
    <Provider store={store}>
      <Groups introSeen />
    </Provider>
  );
  return { store, ...view };
}

describe("Groups contact removal and username change notification permission", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("asks user permission before notifying chats on username change", async () => {
    const spy = vi
      .spyOn(groupsSocket, "emitProfileUpdate")
      .mockResolvedValue({ ok: true, username: "divy_new" });

    renderGroups();

    fireEvent.click(screen.getByRole("button", { name: "Change username" }));
    fireEvent.change(screen.getByPlaceholderText(/Enter username/i), {
      target: { value: "divy_new" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Notify your chats?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Yes, notify chats" }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith("divy_new", { notifyChats: true });
    });

    fireEvent.click(screen.getByRole("button", { name: "Change username" }));
    fireEvent.change(screen.getByPlaceholderText(/Enter username/i), {
      target: { value: "divy_quiet" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(
      screen.getByRole("button", { name: "No, keep it private" })
    );

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith("divy_quiet", { notifyChats: false });
    });
  });

  it("removes a saved contact and renders system username notifications in chat", async () => {
    const removeSpy = vi
      .spyOn(groupsSocket, "emitRemoveSavedGroup")
      .mockResolvedValue({ ok: true, roomId: "dm_peer" });
    vi.spyOn(groupsSocket, "loadRoomChatHistory").mockImplementation(() => {});
    vi.spyOn(groupsSocket, "emitChatTyping").mockImplementation(() => {});

    const { store } = renderGroups();

    fireEvent.click(screen.getByRole("tab", { name: /Your saved groups/i }));
    expect(screen.getByText("@peer_user")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open chat" }));
    expect(
      await screen.findByText("@divy_old changed their username to @divy_new.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove chat" }));

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith("dm_peer");
      expect(store.getState().app.groups.saved).toHaveLength(0);
    });
  });

  it("searches students by username, branch, course, graduating year, and semester in the same search bar", () => {
    renderGroups();

    const searchInput = screen.getByRole("searchbox");

    for (const term of ["quiet_senior", "Computer Science", "B.Tech", "2027", "Sem 6"]) {
      fireEvent.change(searchInput, { target: { value: term } });
      expect(screen.getByText("@quiet_senior")).toBeInTheDocument();
      expect(screen.queryByText("@peer_user")).not.toBeInTheDocument();
    }
  });
});
