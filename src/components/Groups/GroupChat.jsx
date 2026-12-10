import { useEffect, useRef, useState } from "react";

import Button from "../ui/Button";
import { Empty, Identicon, Icon2 } from "./GroupsPrimitives";

export default function GroupChat({
  room,
  currentUserEmail,
  currentUserName,
  students = [],
  messages,
  typingName,
  onBack,
  onRemoveRoom,
  onSendMessage,
  onInviteMember,
  onTypingChange,
  formatTime,
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages.length, typingName]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      onTypingChange(room.roomId, false);
    };
  }, [room.roomId, onTypingChange]);

  const handleDraftChange = (event) => {
    const value = event.target.value;
    setDraft(value);
    onTypingChange(room.roomId, value.trim().length > 0);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(room.roomId, false);
    }, 1500);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    onTypingChange(room.roomId, false);
    const ok = await onSendMessage(room.roomId, text);
    setSending(false);
    if (ok) {
      setDraft("");
    }
  };

  const isGroup = room.type === "group";
  const peer = room.peer;
  const memberEmails = new Set((room.members || []).map((m) => m.email));
  const invitableStudents = isGroup
    ? students.filter((s) => s.role !== "reader" && !memberEmails.has(s.email))
    : [];

  const handleInviteClick = async () => {
    if (!inviteEmail || !onInviteMember) return;
    const ok = await onInviteMember(room.roomId, inviteEmail);
    if (ok) setInviteEmail("");
  };

  return (
    <div className="g-chat">
      <div className="g-chat-head">
        <div className="g-chat-head-actions">
          <Button
            type="button"
            variant="ghost"
            size="small"
            className="g-back"
            onClick={onBack}
          >
            <Icon2 size={16} stroke={2}>
              <path d="M15 5l-7 7 7 7" />
            </Icon2>
            Back to groups
          </Button>
          {onRemoveRoom && (
            <Button
              type="button"
              variant="ghost"
              size="small"
              className="g-remove"
              onClick={() => onRemoveRoom(room)}
            >
              <Icon2 size={15} stroke={2.2}>
                <path d="M6 6l12 12M18 6L6 18" />
              </Icon2>
              {isGroup ? "Remove group" : "Remove chat"}
            </Button>
          )}
        </div>

        <div className="g-chat-peer">
          <Identicon id={peer.id} size={42} />
          <div className="g-chat-peer-meta">
            <div className="g-chat-peer-name">
              <span>{isGroup ? room.name : peer.name}</span>
              <span
                className={`g-status-pill${peer.online ? " online" : ""}`}
              >
                <i aria-hidden="true" />
                {peer.online ? "Online" : "Offline"}
              </span>
            </div>
            <small>
              {isGroup
                ? `${room.members?.length || 1} member${(room.members?.length || 1) === 1 ? "" : "s"}: ${(room.members || []).map((m) => m.name).join(", ")}`
                : `#${peer.id} · ${peer.university}${peer.semester ? ` · Sem ${peer.semester}` : ""}`}
            </small>
          </div>
        </div>
      </div>

      {isGroup && invitableStudents.length > 0 && (
        <div className="g-group-invite-bar">
          <select
            aria-label="Invite college student to group"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          >
            <option value="">Invite a college student to this group…</option>
            {invitableStudents.map((s) => (
              <option key={s.email} value={s.email}>
                {s.name} ({s.university}
                {s.semester ? ` · Sem ${s.semester}` : ""})
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="small"
            className="g-accept-btn"
            disabled={!inviteEmail}
            onClick={handleInviteClick}
          >
            Send invite
          </Button>
        </div>
      )}

      <div className="g-chat-messages" aria-live="polite">
        {messages.length === 0 ? (
          <Empty
            title={`Start chatting in ${isGroup ? room.name : peer.name}`}
            text="Messages appear in real time with your chosen display name."
            icon="saved"
          />
        ) : (
          messages.map((msg) => {
            if (msg.type === "system") {
              return (
                <div
                  key={msg.id}
                  className="g-msg-system"
                  role="status"
                >
                  <span>{msg.text}</span>
                  <small>{formatTime(msg.createdAt)}</small>
                </div>
              );
            }

            const isMe =
              String(msg.senderEmail || "").toLowerCase() ===
              String(currentUserEmail || "").toLowerCase();
            const displayName =
              msg.senderName || (isMe ? currentUserName : peer.name);

            return (
              <div
                key={msg.id}
                className={`g-msg${isMe ? " me" : ""}`}
              >
                <div className="g-msg-meta">
                  <span className="g-msg-sender">
                    {isMe ? `You (${displayName})` : displayName}
                  </span>
                  <span className="g-msg-time">
                    {formatTime(msg.createdAt)}
                  </span>
                </div>
                <p className="g-msg-text">{msg.text}</p>
              </div>
            );
          })
        )}

        {typingName && (
          <p className="g-chat-typing">{typingName} is typing…</p>
        )}
        <div ref={bottomRef} />
      </div>

      <form className="g-chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={draft}
          maxLength={1000}
          onChange={handleDraftChange}
          placeholder={`Message ${isGroup ? room.name : peer.name} as ${currentUserName}…`}
          aria-label={`Message ${isGroup ? room.name : peer.name}`}
          autoComplete="off"
        />
        <Button
          type="submit"
          size="small"
          className="g-chat-send"
          disabled={!draft.trim() || sending}
        >
          {sending ? "Sending…" : "Send"}
        </Button>
      </form>
    </div>
  );
}
