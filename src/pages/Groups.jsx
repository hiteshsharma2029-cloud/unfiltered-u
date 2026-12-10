import { useCallback, useContext, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import GroupsIntro from "../components/Animations/GroupsIntro";
import GroupTabs from "../components/Groups/GroupTabs";
import UniversitySearch from "../components/Groups/UniversitySearch";
import StudentProfile from "../components/Groups/StudentProfile";
import GroupRequests from "../components/Groups/GroupRequests";
import GroupChat from "../components/Groups/GroupChat";
import { GROUP_TABS } from "../components/Groups/GroupsData";
import { Icon2 } from "../components/Groups/GroupsPrimitives";
import { NavContext } from "../components/Navbar/Nanbar.jsx";
import {
  removeSavedRoom,
  setActiveRoom,
  setGroupsToast,
  setUserProfile,
} from "../store/appSlice.js";
import {
  emitChatMessage,
  emitChatTyping,
  emitCreateGroup,
  emitGroupRequestCancel,
  emitGroupRequestRespond,
  emitGroupRequestSend,
  emitInviteToGroup,
  emitProfileUpdate,
  emitRemoveSavedGroup,
  loadRoomChatHistory,
} from "../store/groupsSocket.js";

import "./Groups.css";

export default function Groups({
  user: userProp = null,
  introSeen = false,
  onIntroSeen = () => {},
}) {
  const dispatch = useDispatch();
  const nav = useContext(NavContext);
  const storeUser = useSelector((state) => state.app.user);
  const currentUser = userProp || storeUser || nav?.user || null;
  const currentEmail = String(
    currentUser?.collegeEmail || currentUser?.email || ""
  )
    .trim()
    .toLowerCase();

  const isCollegeStudent = currentUser?.role === "verifiedStudent";
  const currentUsername = String(currentUser?.username || "").trim();
  const currentDisplayName = currentUsername
    ? `@${currentUsername}`
    : String(currentUser?.name || currentEmail.split("@")[0] || "Student").trim();

  const {
    students,
    recommendations,
    sent,
    received,
    saved,
    connected,
    activeRoomId,
    messagesByRoom,
    typingByRoom,
    toast,
  } = useSelector((state) => state.app.groups);

  const [tab, setTab] = useState("create");
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState(null);
  const [introOn, setIntroOn] = useState(!introSeen);
  const [createBoxRequested, setCreateBoxRequested] = useState(false);

  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState(currentUsername);
  const [usernameError, setUsernameError] = useState("");
  const [pendingUsername, setPendingUsername] = useState(null);

  const finishIntro = () => {
    setIntroOn(false);
    onIntroSeen();
  };

  useEffect(() => {
    if (!toast) return undefined;

    const timeout = window.setTimeout(() => dispatch(setGroupsToast("")), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast, dispatch]);

  const openRoom = useCallback(
    (roomId) => {
      setTab("saved");
      setProfile(null);
      dispatch(setActiveRoom(roomId));
      loadRoomChatHistory(roomId);
    },
    [dispatch]
  );

  const openChatWithStudent = useCallback(
    (student) => {
      const existing = saved.find(
        (r) => r.type === "dm" && r.peer.email === student.email
      );
      if (existing) {
        openRoom(existing.roomId);
      }
    },
    [saved, openRoom]
  );

  const commitUsernameChange = async (clean, notifyChats) => {
    setPendingUsername(null);
    const resp = await emitProfileUpdate(clean, { notifyChats });
    if (resp && resp.ok === false) {
      setUsernameError(resp.message || "Could not update username.");
      dispatch(setGroupsToast(resp.message || "Could not update username."));
      return;
    }

    if (currentUser) {
      dispatch(setUserProfile({ ...currentUser, username: clean }));
    }
    try {
      const savedSettings = JSON.parse(
        localStorage.getItem("unfiltered.settings.v4") || "{}"
      );
      if (savedSettings && typeof savedSettings === "object") {
        savedSettings.me = { ...(savedSettings.me || {}), user: clean };
        localStorage.setItem(
          "unfiltered.settings.v4",
          JSON.stringify(savedSettings)
        );
      }
    } catch {
      // Ignore storage errors if unavailable.
    }

    setUsernameError("");
    setEditingUsername(false);
    dispatch(
      setGroupsToast(
        clean
          ? notifyChats
            ? `Username updated to @${clean} & chats notified`
            : `Username updated to @${clean} (quietly)`
          : "Username cleared"
      )
    );
  };

  const saveUsername = async (event) => {
    event.preventDefault();
    const clean = usernameDraft.trim().replace(/^@+/, "");
    if (clean && (clean.length > 20 || /[<>]/.test(clean))) {
      setUsernameError("Use up to 20 characters (no < or >).");
      return;
    }

    if (clean === currentUsername) {
      setUsernameError("");
      setEditingUsername(false);
      return;
    }

    setPendingUsername(clean);
  };

  const createGroup = async ({ name, topic, inviteEmails }) => {
    const resp = await emitCreateGroup({ name, topic, inviteEmails });
    if (!resp?.ok) {
      dispatch(setGroupsToast(resp?.message || "Could not create group."));
      return false;
    }
    dispatch(
      setGroupsToast(
        resp.invitedCount > 0
          ? `Group "${name}" created & ${resp.invitedCount} invite${resp.invitedCount === 1 ? "" : "s"} sent!`
          : `Group "${name}" created!`
      )
    );
    if (resp.roomId) {
      openRoom(resp.roomId);
    }
    return true;
  };

  const inviteToGroup = async (roomId, toEmail) => {
    const resp = await emitInviteToGroup({ roomId, toEmail });
    if (!resp?.ok) {
      dispatch(setGroupsToast(resp?.message || "Could not send invite."));
      return false;
    }
    dispatch(
      setGroupsToast(
        resp.alreadySent ? "Invite already pending." : "Group invite sent!"
      )
    );
    return true;
  };

  const sendRequest = async (student) => {
    const resp = await emitGroupRequestSend(student.email);
    if (!resp?.ok) {
      dispatch(setGroupsToast(resp?.message || "Could not send invite."));
      return;
    }
    if (resp.accepted && resp.roomId) {
      dispatch(setGroupsToast(`Connected with ${student.name}!`));
      openRoom(resp.roomId);
      return;
    }
    if (resp.alreadyConnected && resp.roomId) {
      openRoom(resp.roomId);
      return;
    }
    dispatch(setGroupsToast(`Private message invite sent to ${student.name}`));
  };

  const removeRequest = async (request) => {
    const resp = await emitGroupRequestCancel(request.id);
    if (resp?.ok) {
      dispatch(setGroupsToast(`Invite to ${request.toName} removed`));
    } else {
      dispatch(
        setGroupsToast(resp?.message || "Could not remove request.")
      );
    }
  };

  const removeSavedGroup = async (room) => {
    const title =
      room.type === "group" ? room.name : room.peer?.name || "saved chat";
    const resp = await emitRemoveSavedGroup(room.roomId);
    if (!resp?.ok) {
      dispatch(
        setGroupsToast(resp?.message || "Could not remove saved group.")
      );
      return false;
    }
    dispatch(removeSavedRoom(room.roomId));
    dispatch(setGroupsToast(`Removed "${title}" from saved groups`));
    return true;
  };

  const removeContactFromProfile = async (student) => {
    const existing = saved.find(
      (r) => r.type === "dm" && r.peer.email === student.email
    );
    if (!existing) return;
    await removeSavedGroup(existing);
  };

  const openAddSavedGroup = () => {
    setProfile(null);
    dispatch(setActiveRoom(null));
    setCreateBoxRequested(true);
    setTab("create");
  };

  const respondToRequest = async (request, action) => {
    const resp = await emitGroupRequestRespond(request.id, action);
    if (!resp?.ok) {
      dispatch(setGroupsToast(resp?.message || "Could not update request."));
      return;
    }
    if (action === "accept" && resp.roomId) {
      dispatch(
        setGroupsToast(
          request.type === "group"
            ? `Joined "${request.groupName}"!`
            : `Connected with ${request.fromName}!`
        )
      );
      openRoom(resp.roomId);
    } else {
      dispatch(setGroupsToast(`Declined invite from ${request.fromName}`));
    }
  };

  const sendMessage = useCallback(
    (roomId, text) => emitChatMessage(roomId, text),
    []
  );

  const handleTypingChange = useCallback((roomId, typing) => {
    emitChatTyping(roomId, typing);
  }, []);

  const queryLower = query.trim().toLowerCase();
  const activeRoom = saved.find((r) => r.roomId === activeRoomId) || null;
  const tabIndex = GROUP_TABS.findIndex((item) => item.id === tab);

  const onTabKey = (event) => {
    const count = GROUP_TABS.length;

    const nextIndex = {
      ArrowRight: (tabIndex + 1) % count,
      ArrowLeft: (tabIndex - 1 + count) % count,
      Home: 0,
      End: count - 1,
    }[event.key];

    if (nextIndex === undefined) return;

    event.preventDefault();
    setTab(GROUP_TABS[nextIndex].id);
    setProfile(null);
    dispatch(setActiveRoom(null));

    document.getElementById(`gtab-${GROUP_TABS[nextIndex].id}`)?.focus();
  };

  const formatTime = (time) =>
    new Date(time).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });

  return (
    <main
      id="top"
      className={`groups wrap${introOn ? "" : " is-ready"}`}
    >
      {introOn && <GroupsIntro onDone={finishIntro} />}

      <header className="groups-head">
        <p className="eyebrow">Your groups</p>

        <h1 className="groups-title">
          Find your <span className="script">people</span>.
        </h1>

        <p className="groups-sub">
          Signed in as <strong>{currentDisplayName}</strong>{" "}
          ({isCollegeStudent ? "College Student" : "New Student"}). Create study
          groups, get college student recommendations, and send private message
          invites in real time.
        </p>

        {currentUser && (
          <div className="g-username-bar">
            {!editingUsername ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  className="g-see"
                  onClick={() => {
                    setUsernameDraft(currentUsername);
                    setUsernameError("");
                    setEditingUsername(true);
                  }}
                >
                  {currentUsername ? "Change username" : "Set username"}
                </Button>
                {!currentUsername && (
                  <span className="g-username-note">
                    No username set — your real name is visible by your choice.
                  </span>
                )}
              </>
            ) : (
              <form className="g-username-form" onSubmit={saveUsername}>
                <input
                  type="text"
                  maxLength={20}
                  placeholder="Enter username (max 20 chars)"
                  value={usernameDraft}
                  onChange={(e) => {
                    setUsernameDraft(e.target.value);
                    setUsernameError("");
                  }}
                />
                <Button type="submit" size="small" className="g-accept-btn">
                  Save
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  className="g-remove"
                  onClick={() => setEditingUsername(false)}
                >
                  Cancel
                </Button>
                {usernameError && (
                  <span className="g-username-err" role="alert">
                    {usernameError}
                  </span>
                )}
              </form>
            )}
          </div>
        )}
      </header>

      <GroupTabs
        tab={tab}
        sent={sent}
        received={received}
        saved={saved}
        onChange={(nextTab) => {
          setTab(nextTab);
          setProfile(null);
          if (nextTab !== "saved") {
            dispatch(setActiveRoom(null));
          }
        }}
        onKeyDown={onTabKey}
      />

      <Card
        as="section"
        id="gpanel"
        className="gpanel glass"
        role="tabpanel"
        aria-labelledby={`gtab-${tab}`}
      >
        <div
          className="gpane"
          key={`${tab}-${profile ? "profile" : activeRoom ? activeRoom.roomId : "main"}`}
        >
          {tab === "create" && profile && (
            <StudentProfile
              profile={profile}
              alreadySent={sent.some(
                (r) => (r.type || "dm") === "dm" && r.toEmail === profile.email
              )}
              alreadyConnected={saved.some(
                (r) => r.type === "dm" && r.peer.email === profile.email
              )}
              onSend={sendRequest}
              onOpenChat={openChatWithStudent}
              onRemoveContact={removeContactFromProfile}
              onBack={() => setProfile(null)}
            />
          )}

          {tab === "create" && !profile && (
            <UniversitySearch
              key={createBoxRequested ? "create-open" : "create-default"}
              query={query}
              onQueryChange={setQuery}
              queryLower={queryLower}
              students={students}
              recommendations={recommendations}
              sent={sent}
              saved={saved}
              connected={connected}
              initialCreateOpen={createBoxRequested}
              onSend={sendRequest}
              onCreateGroup={createGroup}
              onOpenChat={openChatWithStudent}
              onRemoveContact={removeContactFromProfile}
              onSeeProfile={setProfile}
            />
          )}

          {tab === "saved" && activeRoom && (
            <GroupChat
              room={activeRoom}
              currentUserEmail={currentEmail}
              currentUserName={currentDisplayName}
              students={students}
              messages={messagesByRoom[activeRoom.roomId] || []}
              typingName={typingByRoom[activeRoom.roomId] || ""}
              onBack={() => dispatch(setActiveRoom(null))}
              onRemoveRoom={removeSavedGroup}
              onSendMessage={sendMessage}
              onInviteMember={inviteToGroup}
              onTypingChange={handleTypingChange}
              formatTime={formatTime}
            />
          )}

          {((tab === "saved" && !activeRoom) ||
            tab === "sent" ||
            tab === "received") && (
            <GroupRequests
              tab={tab}
              sent={sent}
              received={received}
              saved={saved}
              onRemove={removeRequest}
              onRemoveSaved={removeSavedGroup}
              onAddGroup={openAddSavedGroup}
              onRespond={respondToRequest}
              onOpenRoom={openRoom}
              formatTime={formatTime}
            />
          )}
        </div>
      </Card>

      <div
        className={`g-toast${toast ? " show" : ""}`}
        role="status"
        aria-live="polite"
      >
        <Icon2 size={16} stroke={2.2}>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </Icon2>
        {toast}
      </div>

      {pendingUsername !== null && (
        <div
          className="g-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingUsername(null);
          }}
        >
          <div
            className="g-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="g-notify-username-title"
          >
            <h2 id="g-notify-username-title">Notify your chats?</h2>
            <p>
              You are changing your username
              {currentUsername ? ` from @${currentUsername}` : ""} to{" "}
              {pendingUsername ? `@${pendingUsername}` : "your real name"}. Do
              you want to notify your existing chats about this change?
            </p>
            <div className="g-modal-actions">
              <Button
                type="button"
                variant="ghost"
                size="small"
                className="g-remove"
                onClick={() => setPendingUsername(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="small"
                className="g-see"
                onClick={() => commitUsernameChange(pendingUsername, false)}
              >
                No, keep it private
              </Button>
              <Button
                type="button"
                size="small"
                className="g-accept-btn"
                onClick={() => commitUsernameChange(pendingUsername, true)}
              >
                Yes, notify chats
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
