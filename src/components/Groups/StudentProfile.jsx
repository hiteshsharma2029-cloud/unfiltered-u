import Button from "../ui/Button";
import { Identicon, Icon2 } from "./GroupsPrimitives";

export default function StudentProfile({
  profile,
  alreadySent,
  alreadyConnected,
  onSend,
  onOpenChat,
  onRemoveContact,
  onBack,
}) {
  const roleLabel =
    profile.role === "reader" ? "New Student" : "Verified College Student";

  return (
    <div className="g-profile-page">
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
        Back to search
      </Button>

      <div className="g-profile-top">
        <Identicon id={profile.id} size={84} />
        <div>
          <div className="g-chat-peer-name">
            <h2 className="g-profile-name">{profile.name}</h2>
            <span
              className={`g-status-pill${profile.online ? " online" : ""}`}
            >
              <i aria-hidden="true" />
              {profile.online ? "Online" : "Offline"}
            </span>
          </div>
          <p className="g-profile-id">#{profile.id}</p>
          <div className="g-chips">
            <span className="g-chip">{roleLabel}</span>
            {profile.course && (
              <span className="g-chip">{profile.course}</span>
            )}
            {profile.branch &&
              profile.branch !== "New Student" &&
              profile.branch !== "Verified Student" && (
                <span className="g-chip">{profile.branch}</span>
              )}
            {profile.semester && (
              <span className="g-chip">Semester {profile.semester}</span>
            )}
            {profile.graduatingYear && (
              <span className="g-chip">Class of {profile.graduatingYear}</span>
            )}
            {profile.university && (
              <span className="g-chip">{profile.university}</span>
            )}
          </div>
        </div>
      </div>

      <div className="g-profile-actions">
        {alreadyConnected ? (
          <div className="g-req-actions">
            <Button
              type="button"
              size="small"
              className="g-accept-btn"
              onClick={() => onOpenChat(profile)}
            >
              Open private chat with {profile.name}
            </Button>
            {onRemoveContact && (
              <Button
                type="button"
                variant="ghost"
                size="small"
                className="g-remove"
                onClick={() => onRemoveContact(profile)}
              >
                Remove contact
              </Button>
            )}
          </div>
        ) : (
          <Button
            type="button"
            size="small"
            className="g-accept-btn"
            disabled={alreadySent}
            onClick={() => onSend(profile)}
          >
            {alreadySent
              ? `Private message invite sent to ${profile.name}`
              : `Invite ${profile.name} to private message`}
          </Button>
        )}
      </div>
    </div>
  );
}
