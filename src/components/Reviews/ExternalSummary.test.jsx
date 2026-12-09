import { describe, expect, it, vi } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import appReducer from "../../store/appSlice.js";
import ExternalSummary from "./ExternalSummary.jsx";

function renderWithStore(ui) {
  const store = configureStore({ reducer: { app: appReducer } });
  return {
    store,
    ...render(<Provider store={store}>{ui}</Provider>),
  };
}

function mockResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe("ExternalSummary component", () => {
  it("shows unreachable notice when status endpoint fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    renderWithStore(<ExternalSummary />);

    expect(
      await screen.findByText(/The external summary service can’t be reached right now/i)
    ).toBeInTheDocument();
  });

  it("fetches summary, renders citations, and caches result in Redux", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.endsWith("/api/external-summary/status")) {
        return mockResponse(200, { configured: true });
      }
      if (url.endsWith("/api/external-summary")) {
        return mockResponse(200, {
          status: "ok",
          summary: "Students praise placement support and campus labs.",
          positives: [{ text: "Strong coding culture", sources: [1] }],
          complaints: [],
          conflicts: [],
          sources: [
            {
              id: 1,
              domain: "shiksha.com",
              title: "Chitkara Reviews",
              url: "https://example.com/reviews",
            },
          ],
          cached: false,
          elapsedMs: 120,
        });
      }
      return mockResponse(404, {});
    });
    vi.stubGlobal("fetch", fetchMock);

    const { store } = renderWithStore(
      <ExternalSummary
        university="Chitkara University"
        topic="Placements & Career Support"
      />
    );

    const runBtn = await screen.findByRole("button", {
      name: /Summarize external reviews/i,
    });
    await waitFor(() => expect(runBtn).toBeEnabled());

    fireEvent.click(runBtn);

    expect(
      await screen.findByText(/Students praise placement support and campus labs/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Strong coding culture/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source 1: shiksha\.com/i })).toBeInTheDocument();
    expect(
      store.getState().app.summaryCache["chitkara university|placements & career support"]
    ).toBeTruthy();
  });

  it("handles 429 rate-limit and error retry cleanly", async () => {
    let callCount = 0;
    const fetchMock = vi.fn(async (url) => {
      if (url.endsWith("/api/external-summary/status")) {
        return mockResponse(200, { configured: true });
      }
      callCount += 1;
      if (callCount === 1) {
        return mockResponse(429, { error: "Rate limited" });
      }
      return mockResponse(500, { error: "Server error" });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithStore(
      <ExternalSummary university="Chitkara University" topic="Hostel Experience" />
    );

    const runBtn = await screen.findByRole("button", {
      name: /Summarize external reviews/i,
    });
    await waitFor(() => expect(runBtn).toBeEnabled());

    fireEvent.click(runBtn);
    expect(
      await screen.findByText(/Too many requests\. Please wait a minute and try again/i)
    ).toBeInTheDocument();

    fireEvent.click(runBtn);
    expect(
      await screen.findByText(/Couldn’t generate a summary\. Please try again/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });
});
