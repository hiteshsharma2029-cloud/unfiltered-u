import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Login from "./Login.jsx";

function mockStudentsFetch(extraHandler) {
  return vi.fn(async (url, opts) => {
    if (url === "/students.json") {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          students: [
            {
              name: "Hitesh Sharma",
              email: "hitesh0614.becse25@chitkara.edu.in",
            },
          ],
        }),
      };
    }
    if (extraHandler) return extraHandler(url, opts);
    return { ok: false, status: 404, json: async () => ({}) };
  });
}

describe("Login page validation and 2FA OTP flow", () => {
  it("validates Gmail format for New Student signup", async () => {
    vi.stubGlobal("fetch", mockStudentsFetch());
    render(<Login onContinue={vi.fn()} />);

    const emailInput = screen.getByLabelText("Email");
    fireEvent.change(emailInput, { target: { value: "hitesh@yahoo.com" } });

    expect(
      await screen.findByText(/Enter a valid Gmail address, e\.g\. name@gmail\.com/i)
    ).toBeInTheDocument();
  });

  it("shows privacy notice without username and rejects unknown university emails", async () => {
    vi.stubGlobal("fetch", mockStudentsFetch());
    render(<Login onContinue={vi.fn()} />);

    fireEvent.click(screen.getByRole("radio", { name: "College Student" }));

    expect(
      screen.getByText(/If you do not enter a username, your personal details with your real name will be shown/i)
    ).toBeInTheDocument();

    const collegeEmailInput = await screen.findByLabelText("University email");
    await waitFor(() => {
      fireEvent.change(collegeEmailInput, {
        target: { value: "unknown9999.becse25@chitkara.edu.in" },
      });
      expect(screen.getByText("Email does not exist")).toBeInTheDocument();
    });
  });

  it("sends OTP when a valid registered Chitkara email is entered", async () => {
    const fetchMock = mockStudentsFetch(async (url) => {
      if (url === "/api/otp/send") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Login onContinue={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: "College Student" }));

    const collegeEmailInput = await screen.findByLabelText("University email");
    await waitFor(() => {
      fireEvent.change(collegeEmailInput, {
        target: { value: "hitesh0614.becse25@chitkara.edu.in" },
      });
      expect(screen.queryByText("Email does not exist")).not.toBeInTheDocument();
    });

    const sendBtn = screen.getByRole("button", { name: "Send OTP" });
    expect(sendBtn).toBeEnabled();
    fireEvent.click(sendBtn);

    expect(
      await screen.findByText(/OTP sent — check your inbox\. Expires in 5 minutes\./i)
    ).toBeInTheDocument();
  });
});
