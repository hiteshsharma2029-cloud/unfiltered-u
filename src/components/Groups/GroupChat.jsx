import { useEffect, useRef, useState } from "react";

import Button from "../ui/Button";
import { Empty, Identicon, Icon2 } from "./GroupsPrimitives";

export default function GroupChat({
  room,
  currentUserEmail,
  currentUserName,
  messages,
  typingName,
  onBack,
  onSendMessage,
  onTypingChange,
  formatTime,
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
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

  const peer = room.peer;

  return (
    <div className="g-chat">
      <div className="g-chat-head">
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

        <div className="g-chat-peer">
          <Identicon id={peer.id} size={42} />
          <div className="g-chat-peer-meta">
            <div className="g-chat-peer-name">
              <span>{peer.name}</span>
              <span
                className={`g-status-pill${peer.online ? " online" : ""}`}
              >
                <i aria-hidden="true" />
                {peer.online ? "Online" : "Offline"}
              </span>
            </div>
            <small>
              #{peer.id} · {peer.university}
              {peer.semester ? ` · Sem ${peer.semester}` : ""}
            </small>
          </div>
        </div>
      </div>

      <div className="g-chat-messages" aria-live="polite">
        {messages.length === 0 ? (
          <Empty
            title={`Start chatting with ${peer.name}`}
            text="Your messages appear in real time with your name."
            icon="saved"
          />
        ) : (
          messages.map((msg) => {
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
          placeholder={`Message ${peer.name} as ${currentUserName}…`}
          aria-label={`Message ${peer.name}`}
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
