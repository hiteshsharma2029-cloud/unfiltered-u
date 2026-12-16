import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import StudentCard from "./StudentCard.jsx";

const sampleStudent = {
  id: "6da3ec58",
  name: "@quiet_senior",
  university: "Chitkara University (CU), Rajpura, Punjab",
  role: "verifiedStudent",
  semester: "5",
  online: true,
};

describe("StudentCard component", () => {
  it("renders student details, online indicator, and triggers invite & profile callbacks", () => {
    const onSend = vi.fn();
    const onSeeProfile = vi.fn();

    render(
      <ul>
        <StudentCard
          student={sampleStudent}
          index={0}
          alreadySent={false}
          alreadyConnected={false}
          reason="Online now · Same university · Senior (Sem 5)"
          onSend={onSend}
          onOpenChat={vi.fn()}
          onSeeProfile={onSeeProfile}
        />
      </ul>
    );

    expect(screen.getByText("@quiet_senior")).toBeInTheDocument();
    expect(screen.getByLabelText("Online")).toBeInTheDocument();
    expect(screen.getByText(/College Student · Sem 5/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Online now · Same university · Senior/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Invite @quiet_senior to private message/i })
    );
    expect(onSend).toHaveBeenCalledWith(sampleStudent);

    fireEvent.click(screen.getByRole("button", { name: /See profile/i }));
    expect(onSeeProfile).toHaveBeenCalledWith(sampleStudent);
  });

  it("disables invite button when request is already sent", () => {
    render(
      <ul>
        <StudentCard
          student={sampleStudent}
          index={0}
          alreadySent={true}
          alreadyConnected={false}
          onSend={vi.fn()}
          onOpenChat={vi.fn()}
          onSeeProfile={vi.fn()}
        />
      </ul>
    );

    const sentBtn = screen.getByRole("button", {
      name: /Invite sent to @quiet_senior/i,
    });
    expect(sentBtn).toBeDisabled();
  });

  it("renders open chat button when already connected", () => {
    const onOpenChat = vi.fn();
    render(
      <ul>
        <StudentCard
          student={sampleStudent}
          index={0}
          alreadySent={false}
          alreadyConnected={true}
          onSend={vi.fn()}
          onOpenChat={onOpenChat}
          onSeeProfile={vi.fn()}
        />
      </ul>
    );

    const chatBtn = screen.getByRole("button", {
      name: /Chat with @quiet_senior/i,
    });
    fireEvent.click(chatBtn);
    expect(onOpenChat).toHaveBeenCalledWith(sampleStudent);
  });
});
