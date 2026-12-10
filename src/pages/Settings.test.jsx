import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import Settings from "./Settings.jsx";
import { NavContext } from "../components/Navbar/Nanbar.jsx";

vi.mock("../components/Hero/SettingsHero", () => ({
  default: () => null,
}));

vi.mock("../global/theme", () => ({
  publishSettings: () => {},
}));

vi.mock("../store/groupsSocket.js", () => ({
  emitProfileUpdate: vi.fn().mockResolvedValue({ ok: true }),
}));

function renderSettings(user) {
  const setUser = vi.fn();
  const navValue = {
    active: "settings",
    navigate: vi.fn(),
    user,
    setUser,
    login: vi.fn(),
    logout: vi.fn(),
    groupsIntroSeen: false,
    markGroupsIntroSeen: vi.fn(),
    authModalSection: null,
    closeAuthModal: vi.fn(),
  };

  const view = render(
    <NavContext.Provider value={navValue}>
      <Settings />
    </NavContext.Provider>
  );

  fireEvent.click(screen.getByRole("tab", { name: "Personal" }));
  return { setUser, ...view };
}

describe("Settings Personal tab role-based editing", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("allows College Student to change username, semester, and personal email", () => {
    const { setUser } = renderSettings({
      role: "verifiedStudent",
      name: "Divy",
      username: "user_111111",
      email: "divy@iitd.edu.in",
      collegeEmail: "divy@iitd.edu.in",
      university: "IIT Delhi",
      personalEmail: "",
      semester: "3",
    });

    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Semester")).toBeInTheDocument();
    expect(screen.getByLabelText("Personal email (optional)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Semester"), {
      target: { value: "5" },
    });
    expect(setUser).toHaveBeenCalledWith(
      expect.objectContaining({ semester: "5" })
    );

    fireEvent.change(screen.getByLabelText("Personal email (optional)"), {
      target: { value: "divy@gmail.com" },
    });
    expect(setUser).toHaveBeenCalledWith(
      expect.objectContaining({ personalEmail: "divy@gmail.com" })
    );
  });

  it("restricts New Student in Settings to editing only username", () => {
    renderSettings({
      role: "reader",
      name: "New Fresher",
      username: "user_222222",
      email: "fresher@gmail.com",
    });

    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.queryByLabelText("Semester")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Personal email (optional)")
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
  });
});
