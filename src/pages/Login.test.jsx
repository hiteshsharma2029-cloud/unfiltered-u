import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Login from "./Login.jsx";

function mockFetch(extraHandler) {
  return vi.fn(async (url, opts) => {
    if (extraHandler) return extraHandler(url, opts);
    return { ok: false, status: 404, json: async () => ({}) };
  });
}

describe("Login page validation and 2FA OTP flow", () => {
  it("validates Gmail format for New Student signup and shows Gmail spam/junk OTP note", async () => {
    vi.stubGlobal("fetch", mockFetch());
    render(<Login onContinue={vi.fn()} />);

    expect(
      screen.getByText(/Check your Junk or Spam folder in Gmail if you do not see the OTP/i)
    ).toBeInTheDocument();

    const emailInput = screen.getByLabelText("Email");
    fireEvent.change(emailInput, { target: { value: "hitesh@yahoo.com" } });

    expect(
      await screen.findByText(/Enter a valid Gmail address, e\.g\. name@gmail\.com/i)
    ).toBeInTheDocument();
  });

  it("shows College Student identity warning, allows any username <= 20 chars, validates .edu.in email, and notifies when username is taken", async () => {
    const fetchMock = mockFetch(async (url) => {
      if (String(url).startsWith("/api/username/check")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            available: false,
            message: 'Username "@Quiet.1" is already taken. Please choose another one.',
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<Login onContinue={vi.fn()} />);

    fireEvent.click(screen.getByRole("radio", { name: "College Student" }));

    expect(
      screen.getByText(/Do not enter your real name or personal details in your username that may recognise your identity/i)
    ).toBeInTheDocument();

    const usernameInput = screen.getByLabelText("Username (optional)");
    fireEvent.change(usernameInput, { target: { value: "Quiet.1" } });
    expect(
      screen.queryByText(/Uppercase letters are not allowed/i)
    ).not.toBeInTheDocument();

    fireEvent.blur(usernameInput);
    expect(
      await screen.findByText(/Username "@Quiet\.1" is already taken/i)
    ).toBeInTheDocument();

    const collegeEmailInput = screen.getByLabelText("University email");
    fireEvent.change(collegeEmailInput, {
      target: { value: "student@gmail.com" },
    });
    expect(
      screen.getByText(/Use a college email ending with @edu\.in or \.edu\.in/i)
    ).toBeInTheDocument();
  });

  it("sends OTP for any valid .edu.in college email without students.json", async () => {
    const fetchMock = mockFetch(async (url) => {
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

    const collegeEmailInput = screen.getByLabelText("University email");
    fireEvent.change(collegeEmailInput, {
      target: { value: "any.student@iitd.edu.in" },
    });
    expect(
      screen.queryByText(/Use a college email ending with @edu\.in or \.edu\.in/i)
    ).not.toBeInTheDocument();

    const sendBtn = screen.getByRole("button", { name: "Send OTP" });
    expect(sendBtn).toBeEnabled();
    fireEvent.click(sendBtn);

    expect(
      await screen.findByText(/OTP sent — check your inbox\. Expires in 5 minutes\./i)
    ).toBeInTheDocument();
  });

  it("auto-generates an anonymous username and allows optional personal email on College Student submit", async () => {
    const fetchMock = mockFetch(async (url) => {
      if (url === "/api/otp/send") {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      if (url === "/api/otp/verify") {
        return { ok: true, status: 200, json: async () => ({ verified: true }) };
      }
      if (String(url).startsWith("/api/username/check")) {
        return { ok: true, status: 200, json: async () => ({ available: true }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const onContinue = vi.fn();

    render(<Login onContinue={onContinue} />);
    fireEvent.click(screen.getByRole("radio", { name: "College Student" }));

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Hitesh Sharma" },
    });
    fireEvent.change(screen.getByLabelText("University name"), {
      target: { value: "IIT Delhi" },
    });

    const collegeEmailInput = screen.getByLabelText("University email");
    fireEvent.change(collegeEmailInput, {
      target: { value: "hitesh@iitd.edu.in" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
    const otpInput = await screen.findByLabelText("6-digit OTP");
    fireEvent.change(otpInput, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByText("Email verified");

    expect(screen.queryByLabelText(/Personal email/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Course"), {
      target: { value: "B.Tech" },
    });
    fireEvent.change(screen.getByLabelText("Branch"), {
      target: { value: "Computer Science" },
    });
    fireEvent.change(screen.getByLabelText("Graduating year"), {
      target: { value: "2028" },
    });
    fireEvent.change(screen.getByLabelText("Semester"), {
      target: { value: "4" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    const generatedRow = await screen.findByText(/^@user_\d{6} \(auto-generated\)$/);
    expect(generatedRow).toBeInTheDocument();
    expect(screen.getByText("B.Tech")).toBeInTheDocument();
    expect(screen.getByText("Computer Science")).toBeInTheDocument();
    expect(screen.getByText("2028")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continue to website" }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onContinue.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        role: "verifiedStudent",
        course: "B.Tech",
        branch: "Computer Science",
        graduatingYear: "2028",
        semester: "4",
      })
    );
    expect(onContinue.mock.calls[0][0].username).toMatch(/^user_\d{6}$/);
    expect(onContinue.mock.calls[0][0].personalEmail).toBeUndefined();
  });

  it("supports generating an anonymous random username in New Student login", async () => {
    const fetchMock = mockFetch(async (url) => {
      if (url === "/api/otp/send") {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      if (url === "/api/otp/verify") {
        return { ok: true, status: 200, json: async () => ({ verified: true }) };
      }
      if (String(url).startsWith("/api/username/check")) {
        return { ok: true, status: 200, json: async () => ({ available: true }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const onContinue = vi.fn();

    render(<Login onContinue={onContinue} />);

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Divy Abrol" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    const usernameInput = screen.getByLabelText("Username (optional)");
    await waitFor(() => {
      expect(usernameInput.value).toMatch(/^user_\d{6}$/);
    });
    const generatedUsername = usernameInput.value;
    expect(generatedUsername).not.toContain("divy");

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "divy@gmail.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
    const otpInput = await screen.findByLabelText("6-digit OTP");
    fireEvent.change(otpInput, { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByText("Email verified");

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("You’re in.")).toBeInTheDocument();
    expect(screen.getByText(`@${generatedUsername}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continue to website" }));
    expect(onContinue).toHaveBeenCalledWith(
      expect.objectContaining({
        role: "reader",
        username: generatedUsername,
      })
    );
  });
});
