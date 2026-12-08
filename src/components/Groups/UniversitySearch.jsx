import Input from "../ui/Input";
import Button from "../ui/Button";
import { Icon2 } from "./GroupsPrimitives";
import StudentCard from "./StudentCard";

export default function UniversitySearch({
  query,
  onQueryChange,
  queryLower,
  students,
  sent,
  saved,
  connected,
  onSend,
  onOpenChat,
  onSeeProfile,
}) {
  const filtered = queryLower
    ? students.filter((student) => {
        const hay = `${student.name} ${student.university} ${student.branch} ${student.id}`.toLowerCase();
        return hay.includes(queryLower);
      })
    : students;

  const onlineCount = students.filter((s) => s.online).length;

  return (
    <>
      <div className="g-live-bar">
        <span className={`g-status-pill${connected ? " online" : ""}`}>
          <i aria-hidden="true" />
          {connected ? "Live connected" : "Connecting…"}
        </span>
        <span className="g-live-meta">
          {students.length} verified student{students.length === 1 ? "" : "s"} ·{" "}
          {onlineCount} online
        </span>
      </div>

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
          placeholder="Search by student name or university (e.g. Chitkara University)"
          aria-label="Search students or university"
          autoComplete="off"
        />
      </label>

      {filtered.length === 0 && (
        <div className="g-hint">
          <p>
            {students.length === 0
              ? "No other verified students are registered yet. Log in with a second @chitkara.edu.in account in another tab/browser to connect and chat live!"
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
              Show all students
            </Button>
          )}
        </div>
      )}

      {filtered.length > 0 && (
        <>
          <p className="g-uni">
            {queryLower ? `Matches for “${query.trim()}”` : "Verified Students"}
            <span>
              {filtered.length} student{filtered.length === 1 ? "" : "s"}
            </span>
          </p>
          <ul className="g-grid">
            {filtered.map((student, index) => {
              const isSent = sent.some(
                (request) => request.toEmail === student.email
              );
              const isConnected = saved.some(
                (room) => room.peer.email === student.email
              );

              return (
                <StudentCard
                  key={student.email}
                  student={student}
                  index={index}
                  alreadySent={isSent}
                  alreadyConnected={isConnected}
                  onSend={onSend}
                  onOpenChat={onOpenChat}
                  onSeeProfile={onSeeProfile}
                />
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
