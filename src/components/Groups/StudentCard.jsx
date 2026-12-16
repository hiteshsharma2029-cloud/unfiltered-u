import Card from "../ui/Card";
import Button from "../ui/Button";
import { Identicon, Icon2 } from "./GroupsPrimitives";

export default function StudentCard({
  student,
  index,
  alreadySent,
  alreadyConnected,
  reason = "",
  onSend,
  onOpenChat,
  onRemoveContact,
  onSeeProfile,
}) {
  const roleLabel =
    student.role === "reader" ? "New Student" : "College Student";

  return (
    <Card as="li" className="g-card" style={{ "--n": index }}>
      <div className="g-card-top">
        <Identicon id={student.id} />
        <div className="g-card-id">
          <div className="g-name-row">
            <span className="g-name-text">{student.name}</span>
            <span
              className={`g-online-dot${student.online ? " on" : ""}`}
              title={student.online ? "Online now" : "Offline"}
              aria-label={student.online ? "Online" : "Offline"}
            />
          </div>
          <small>
            #{student.id} · {student.university || roleLabel}
          </small>
        </div>
        {alreadyConnected ? (
          <Button
            type="button"
            variant="ghost"
            size="small"
            className="g-plus done"
            aria-label={`Chat with ${student.name}`}
            title="Already connected — open chat"
            onClick={() => onOpenChat(student)}
          >
            <Icon2 size={17} stroke={2.1}>
              <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
            </Icon2>
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="small"
            className={`g-plus${alreadySent ? " done" : ""}`}
            disabled={alreadySent}
            title={
              alreadySent
                ? `Private message invite sent to ${student.name}`
                : `Invite ${student.name} to private message`
            }
            aria-label={
              alreadySent
                ? `Invite sent to ${student.name}`
                : `Invite ${student.name} to private message`
            }
            onClick={() => onSend(student)}
          >
            <Icon2 size={18} stroke={2.2}>
              {alreadySent ? (
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              ) : (
                <path d="M12 5v14M5 12h14" />
              )}
            </Icon2>
          </Button>
        )}
      </div>

      {reason && <p className="g-rec-reason">{reason}</p>}

      <div className="g-card-bottom">
        <span className="g-chip">
          {[
            student.course || roleLabel,
            student.branch && student.branch !== "New Student" && student.branch !== "Verified Student"
              ? student.branch
              : null,
            student.semester ? `Sem ${student.semester}` : null,
            student.graduatingYear ? `Class of ${student.graduatingYear}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <div className="g-req-actions">
          {alreadyConnected && onRemoveContact && (
            <Button
              type="button"
              variant="ghost"
              size="small"
              className="g-remove"
              aria-label={`Remove ${student.name}`}
              onClick={() => onRemoveContact(student)}
            >
              Remove
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="small"
            className="g-see"
            onClick={() => onSeeProfile(student)}
          >
            See profile
            <Icon2 size={14} stroke={2.2}>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </Icon2>
          </Button>
        </div>
      </div>
    </Card>
  );
}
