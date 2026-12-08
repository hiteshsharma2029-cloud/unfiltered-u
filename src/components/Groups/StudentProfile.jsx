import Button from "../ui/Button";
import { Identicon, Icon2 } from "./GroupsPrimitives";

export default function StudentProfile({
  profile,
  alreadySent,
  alreadyConnected,
  onSend,
  onOpenChat,
  onBack,
}) {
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
            {profile.branch && <span className="g-chip">{profile.branch}</span>}
            {profile.semester && (
              <span className="g-chip">Semester {profile.semester}</span>
            )}
            <span className="g-chip">
              {profile.university || "Chitkara University"}
            </span>
          </div>
        </div>
      </div>

      <div className="g-profile-actions">
        {alreadyConnected ? (
          <Button
            type="button"
            size="small"
            className="g-accept-btn"
            onClick={() => onOpenChat(profile)}
          >
            Open chat with {profile.name}
          </Button>
        ) : (
          <Button
            type="button"
            size="small"
            className="g-accept-btn"
            disabled={alreadySent}
            onClick={() => onSend(profile)}
          >
            {alreadySent
              ? `Request sent to ${profile.name}`
              : `Send group request to ${profile.name}`}
          </Button>
        )}
      </div>
    </div>
  );
}
