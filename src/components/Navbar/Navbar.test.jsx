import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import appReducer, { loginUser } from "../../store/appSlice.js";
import App from "../../App.jsx";

vi.mock("../../Animation.jsx", () => ({
  default: function MockIntro({ onComplete }) {
    return (
      <button type="button" onClick={onComplete}>
        Skip intro
      </button>
    );
  },
}));

vi.mock("../../global/GlobalBackground", () => ({
  default: () => null,
}));

vi.mock("../../pages/Home.jsx", () => ({
  default: () => <div>Home Content</div>,
}));

function renderApp(preloadedUser = null) {
  const store = configureStore({
    reducer: { app: appReducer },
  });
  if (preloadedUser) {
    store.dispatch(loginUser(preloadedUser));
  }
  const view = render(
    <Provider store={store}>
      <App />
    </Provider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
  return { store, ...view };
}

describe("Navbar auth controls and restricted section modal", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows a modal when unauthenticated user tries to open Reviews or Your groups", () => {
    renderApp(null);

    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reviews" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByText(/You cannot explore Reviews unless you are logged in/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Your groups" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByText(/You cannot explore Your groups unless you are logged in/i)
    ).toBeInTheDocument();
  });

  it("hides Login, shows user details in navbar, and allows logging out from the details modal", () => {
    renderApp({
      role: "verifiedStudent",
      name: "Hitesh Sharma",
      username: "hitesh_0614",
      email: "hitesh0614.becse25@chitkara.edu.in",
      collegeEmail: "hitesh0614.becse25@chitkara.edu.in",
      university: "Chitkara University",
      semester: "4",
      twoFactorVerified: true,
    });

    expect(screen.queryByRole("button", { name: "Login" })).not.toBeInTheDocument();

    const userBtn = screen.getByRole("button", {
      name: /Account details for @hitesh_0614/i,
    });
    expect(userBtn).toBeInTheDocument();
    expect(screen.getByText("Hitesh Sharma · College Student")).toBeInTheDocument();

    fireEvent.click(userBtn);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Chitkara University")).toBeInTheDocument();
    expect(screen.getByText("Semester 4")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
  });
});
