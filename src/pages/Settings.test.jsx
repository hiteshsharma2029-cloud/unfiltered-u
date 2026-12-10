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

function renderSettings(user, openViaDirectButton = true) {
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

  if (openViaDirectButton) {
    fireEvent.click(
      screen.getByRole("button", { name: "Edit personal details" })
    );
  }
  return { setUser, ...view };
}

describe("Settings Edit personal details button and role-based editing", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("opens personal details via direct button and lets College Student edit only username and semester without personal email", () => {
    const { setUser } = renderSettings({
      role: "verifiedStudent",
      name: "Divy",
      username: "user_111111",
      email: "divy@iitd.edu.in",
      collegeEmail: "divy@iitd.edu.in",
      university: "IIT Delhi",
      course: "B.Tech",
      branch: "CSE",
      graduatingYear: "2028",
      semester: "3",
    });

    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Semester")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Personal email/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("University name")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Semester"), {
      target: { value: "5" },
    });
    expect(setUser).toHaveBeenCalledWith(
      expect.objectContaining({ semester: "5" })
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
    expect(screen.queryByLabelText(/Personal email/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
  });
});
