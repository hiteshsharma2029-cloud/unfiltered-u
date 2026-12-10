import { useState } from "react";
import Input from "../ui/Input";
import Button from "../ui/Button";
import { Icon2 } from "./GroupsPrimitives";
import StudentCard from "./StudentCard";

export default function UniversitySearch({
  query,
  onQueryChange,
  queryLower,
  students,
  recommendations = [],
  sent,
  saved,
  connected,
  initialCreateOpen = false,
  onSend,
  onCreateGroup,
  onOpenChat,
  onRemoveContact,
  onSeeProfile,
}) {
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [groupName, setGroupName] = useState("");
  const [groupTopic, setGroupTopic] = useState("");
  const [selectedEmails, setSelectedEmails] = useState([]);
  const [creating, setCreating] = useState(false);

  const collegeStudents = students.filter((s) => s.role !== "reader");

  const filtered = queryLower
    ? students.filter((student) => {
        const hay = [
          student.name,
          student.username,
          student.university,
          student.branch,
          student.course,
          student.graduatingYear,
          student.semester
            ? `sem ${student.semester} semester ${student.semester} ${student.semester}`
            : "",
          student.id,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(queryLower);
      })
    : students;

  const onlineCount = students.filter((s) => s.online).length;

  const toggleInvite = (email) => {
    setSelectedEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const handleCreateSubmit = async (event) => {
    event.preventDefault();
    if (groupName.trim().length < 2 || creating) return;
    setCreating(true);
    const ok = await onCreateGroup({
      name: groupName.trim(),
      topic: groupTopic.trim(),
      inviteEmails: selectedEmails,
    });
    setCreating(false);
    if (ok) {
      setGroupName("");
      setGroupTopic("");
      setSelectedEmails([]);
      setCreateOpen(false);
    }
  };

  const renderCard = (student, index, reason = "") => {
    const isSent = sent.some(
      (request) => (request.type || "dm") === "dm" && request.toEmail === student.email
    );
    const isConnected = saved.some(
      (room) => room.type === "dm" && room.peer.email === student.email
    );

    return (
      <StudentCard
        key={`${reason ? "rec-" : ""}${student.email}`}
        student={student}
        index={index}
        alreadySent={isSent}
        alreadyConnected={isConnected}
        reason={reason}
        onSend={onSend}
        onOpenChat={onOpenChat}
        onRemoveContact={onRemoveContact}
        onSeeProfile={onSeeProfile}
      />
    );
  };

  return (
    <>
      <div className="g-live-bar">
        <div className="g-live-left">
          <span className={`g-status-pill${connected ? " online" : ""}`}>
            <i aria-hidden="true" />
            {connected ? "Live connected" : "Connecting…"}
          </span>
          <span className="g-live-meta">
            {students.length} user{students.length === 1 ? "" : "s"} available ·{" "}
            {onlineCount} online
          </span>
        </div>

        <Button
          type="button"
          size="small"
          className="g-accept-btn"
          onClick={() => setCreateOpen((open) => !open)}
        >
          {createOpen ? "Close group form" : "+ Create new group"}
        </Button>
      </div>

      {createOpen && (
        <form className="g-create-box" onSubmit={handleCreateSubmit}>
          <div className="g-create-head">
            <h3>Create a group</h3>
            <p>
              Name your group and invite any available college students to join.
            </p>
          </div>

          <div className="g-create-fields">
            <input
              type="text"
              maxLength={60}
              required
              placeholder="Group name (e.g. Chitkara Freshers Help)"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
            <input
              type="text"
              maxLength={60}
              placeholder="Topic / University (optional)"
              value={groupTopic}
              onChange={(e) => setGroupTopic(e.target.value)}
            />
          </div>

          {collegeStudents.length > 0 && (
            <div className="g-create-invites">
              <span className="g-create-label">
                Invite college students ({selectedEmails.length} selected):
              </span>
              <div className="g-invite-chips">
                {collegeStudents.map((s) => {
                  const picked = selectedEmails.includes(s.email);
                  return (
                    <button
                      key={s.email}
                      type="button"
                      className={`g-invite-chip${picked ? " on" : ""}`}
                      onClick={() => toggleInvite(s.email)}
                    >
                      <span>{s.name}</span>
                      {s.semester && <small>Sem {s.semester}</small>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="g-create-actions">
            <Button
              type="submit"
              size="small"
              className="g-accept-btn"
              disabled={groupName.trim().length < 2 || creating}
            >
              {creating ? "Creating…" : "Create group & send invites"}
            </Button>
          </div>
        </form>
      )}

      <label className="gsearch">
        <Icon2 size={20}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </Icon2>
        <Input
          id="groups-university-search"
          name="universitySearch"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search by username, branch, course, graduating year, semester, or university"
          aria-label="Search by username, branch, course, graduating year, semester, or university"
          autoComplete="off"
        />
      </label>

      {!queryLower && recommendations.length > 0 && (
        <section className="g-rec-section" aria-label="Recommended students">
          <p className="g-uni">
            Recommended college students
            <span>Top picks for you</span>
          </p>
          <ul className="g-grid">
            {recommendations.map((student, index) =>
              renderCard(student, index, student.reason)
            )}
          </ul>
        </section>
      )}

      {filtered.length === 0 && (
        <div className="g-hint">
          <p>
            {students.length === 0
              ? "No other users are available yet. Open a second browser tab and log in as a College Student to invite, recommend, and chat in real time!"
              : "No matching students found."}
          </p>
          {queryLower && (
            <Button
              type="button"
              variant="ghost"
              size="small"
              className="g-suggest"
              onClick={() => onQueryChange("")}
            >
              Show all users
            </Button>
          )}
        </div>
      )}

      {filtered.length > 0 && (
        <>
          <p className="g-uni">
            {queryLower ? `Matches for “${query.trim()}”` : "Available students"}
            <span>
              {filtered.length} user{filtered.length === 1 ? "" : "s"}
            </span>
          </p>
          <ul className="g-grid">
            {filtered.map((student, index) => renderCard(student, index))}
          </ul>
        </>
      )}
    </>
  );
}
