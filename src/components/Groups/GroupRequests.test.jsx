import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import GroupRequests from "./GroupRequests.jsx";

describe("GroupRequests saved tab", () => {
  it("allows adding a group when saved list is empty", () => {
    const onAddGroup = vi.fn();

    render(
      <GroupRequests
        tab="saved"
        sent={[]}
        received={[]}
        saved={[]}
        onAddGroup={onAddGroup}
        onRemove={vi.fn()}
        onRemoveSaved={vi.fn()}
        onRespond={vi.fn()}
        onOpenRoom={vi.fn()}
        formatTime={() => "10:00 AM"}
      />
    );

    expect(screen.getByText("No saved groups yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+ Add group" }));
    expect(onAddGroup).toHaveBeenCalledTimes(1);
  });

  it("renders open, add, and remove controls for saved groups", () => {
    const onAddGroup = vi.fn();
    const onOpenRoom = vi.fn();
    const onRemoveSaved = vi.fn();

    const room = {
      roomId: "grp_123",
      type: "group",
      name: "DSA Prep",
      topic: "CS",
      members: [{ email: "a@chitkara.edu.in", name: "@quiet_senior" }],
      peer: { id: "grp123", online: true },
      createdAt: Date.now(),
      lastMessage: null,
    };

    render(
      <GroupRequests
        tab="saved"
        sent={[]}
        received={[]}
        saved={[room]}
        onAddGroup={onAddGroup}
        onRemove={vi.fn()}
        onRemoveSaved={onRemoveSaved}
        onRespond={vi.fn()}
        onOpenRoom={onOpenRoom}
        formatTime={() => "10:00 AM"}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "+ Add group" }));
    expect(onAddGroup).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Open chat" }));
    expect(onOpenRoom).toHaveBeenCalledWith("grp_123");

    fireEvent.click(screen.getByRole("button", { name: "Remove DSA Prep" }));
    expect(onRemoveSaved).toHaveBeenCalledWith(room);
  });
});
