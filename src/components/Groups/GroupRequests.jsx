import Button from "../ui/Button";
import { Empty, Identicon, Icon2 } from "./GroupsPrimitives";

export default function GroupRequests({
  tab,
  sent,
  received = [],
  saved = [],
  onRemove,
  onRemoveSaved,
  onAddGroup,
  onRespond,
  onOpenRoom,
  formatTime,
}) {
  if (tab === "saved") {
    if (saved.length === 0) {
      return (
        <div className="g-saved-empty">
          <Empty
            title="No saved groups yet."
            text="Create a group or accept a private message invite to start chatting in real time."
            icon="saved"
          />
          {onAddGroup && (
            <Button
              type="button"
              size="small"
              className="g-accept-btn"
              onClick={onAddGroup}
            >
              + Add group
            </Button>
          )}
        </div>
      );
    }

    return (
      <>
        {onAddGroup && (
          <div className="g-saved-toolbar">
            <Button
              type="button"
              size="small"
              className="g-accept-btn"
              onClick={onAddGroup}
            >
              + Add group
            </Button>
          </div>
        )}

        <ul className="g-sent" aria-live="polite">
          {saved.map((room) => {
            const isGroup = room.type === "group";
            const title = isGroup ? room.name : room.peer.name;
            const subtitle = room.lastMessage
              ? room.lastMessage.type === "system"
                ? room.lastMessage.text
                : `${room.lastMessage.senderName}: ${room.lastMessage.text}`
              : isGroup
                ? `Group · ${room.members?.length || 1} member${(room.members?.length || 1) === 1 ? "" : "s"}${room.topic ? ` · ${room.topic}` : ""}`
                : `${room.peer.university}${room.peer.semester ? ` · Sem ${room.peer.semester}` : ""}`;

            return (
              <li key={room.roomId} className="g-sent-row">
                <Identicon id={room.peer.id} size={46} />
                <span className="g-card-id">
                  <span className="g-name-row">
                    <span className="g-name-text">{title}</span>
                    {isGroup && <span className="g-type-tag">Group</span>}
                    <span
                      className={`g-online-dot${room.peer.online ? " on" : ""}`}
                      title={room.peer.online ? "Online" : "Offline"}
                    />
                  </span>
                  <small>{subtitle}</small>
                </span>

                <span className="g-pending">
                  <small>
                    {formatTime(room.lastMessage?.createdAt || room.createdAt)}
                  </small>
                </span>

                <div className="g-req-actions">
                  <Button
                    type="button"
                    size="small"
                    className="g-accept-btn"
                    onClick={() => onOpenRoom(room.roomId)}
                  >
                    Open chat
                  </Button>
                  {onRemoveSaved && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="small"
                      className="g-remove"
                      aria-label={`Remove ${title}`}
                      onClick={() => onRemoveSaved(room)}
                    >
                      <Icon2 size={15} stroke={2.2}>
                        <path d="M6 6l12 12M18 6L6 18" />
                      </Icon2>
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  if (tab === "received") {
    if (received.length === 0) {
      return (
        <Empty
          title="No requests received."
          text="Private message and group invites from other students will show up here in real time."
          icon="received"
        />
      );
    }

    return (
      <ul className="g-sent" aria-live="polite">
        {received.map((request) => {
          const isGroupInvite = request.type === "group";
          return (
            <li key={request.id} className="g-sent-row">
              <Identicon id={request.fromId} size={46} />
              <span className="g-card-id">
                <span className="g-name-row">
                  <span className="g-name-text">{request.fromName}</span>
                  <span className="g-type-tag">
                    {isGroupInvite
                      ? `Group: ${request.groupName}`
                      : "Private DM"}
                  </span>
                  <span
                    className={`g-online-dot${request.online ? " on" : ""}`}
                    title={request.online ? "Online" : "Offline"}
                  />
                </span>
                <small>
                  #{request.fromId} · {request.university}
                  {request.semester ? ` · Sem ${request.semester}` : ""} ·{" "}
                  {formatTime(request.time)}
                </small>
              </span>

              <div className="g-req-actions">
                <Button
                  type="button"
                  size="small"
                  className="g-accept-btn"
                  onClick={() => onRespond(request, "accept")}
                >
                  Accept
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  className="g-remove"
                  onClick={() => onRespond(request, "decline")}
                >
                  Decline
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  if (tab !== "sent") return null;

  if (sent.length === 0) {
    return (
      <Empty
        title="No requests sent yet."
        text="Invites you send will show up here."
        icon="sent"
      />
    );
  }

  return (
    <ul className="g-sent" aria-live="polite">
      {sent.map((request) => {
        const isGroupInvite = request.type === "group";
        return (
          <li key={request.id} className="g-sent-row">
            <Identicon id={request.toId} size={46} />
            <span className="g-card-id">
              <span className="g-name-row">
                <span className="g-name-text">{request.toName}</span>
                <span className="g-type-tag">
                  {isGroupInvite
                    ? `Group: ${request.groupName}`
                    : "Private DM"}
                </span>
                <span
                  className={`g-online-dot${request.online ? " on" : ""}`}
                  title={request.online ? "Online" : "Offline"}
                />
              </span>
              <small>
                #{request.toId} · {request.university}
              </small>
            </span>
            <span className="g-pending">
              <i aria-hidden="true" />
              Pending
              <small>{formatTime(request.time)}</small>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="small"
              className="g-remove"
              aria-label={`Remove request to ${request.toName}`}
              onClick={() => onRemove(request)}
            >
              <Icon2 size={15} stroke={2.2}>
                <path d="M6 6l12 12M18 6L6 18" />
              </Icon2>
              Remove request
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
