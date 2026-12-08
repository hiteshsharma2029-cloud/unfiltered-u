import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

import Card from "../components/ui/Card";
import GroupsIntro from "../components/Animations/GroupsIntro";
import GroupTabs from "../components/Groups/GroupTabs";
import UniversitySearch from "../components/Groups/UniversitySearch";
import StudentProfile from "../components/Groups/StudentProfile";
import GroupRequests from "../components/Groups/GroupRequests";
import GroupChat from "../components/Groups/GroupChat";
import { GROUP_TABS } from "../components/Groups/GroupsData";
import { Icon2 } from "../components/Groups/GroupsPrimitives";
import { NavContext } from "../components/Navbar/Nanbar.jsx";

import "./Groups.css";

const SOCKET_URL = import.meta.env.VITE_API_BASE || undefined;

export default function Groups({
  user: userProp = null,
  introSeen = false,
  onIntroSeen = () => {},
}) {
  const nav = useContext(NavContext);
  const currentUser = userProp || nav?.user || null;
  const currentEmail = String(
    currentUser?.collegeEmail || currentUser?.email || ""
  )
    .trim()
    .toLowerCase();
  const currentName = String(currentUser?.name || currentEmail.split("@")[0] || "Student").trim();

  const [students, setStudents] = useState([]);
  const [sent, setSent] = useState([]);
  const [received, setReceived] = useState([]);
  const [saved, setSaved] = useState([]);
  const [connected, setConnected] = useState(false);

  const [tab, setTab] = useState("create");
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState(null);
  const [activeRoomId, setActiveRoomId] = useState(null);
  const [messagesByRoom, setMessagesByRoom] = useState({});
  const [typingByRoom, setTypingByRoom] = useState({});
  const [toast, setToast] = useState("");
  const [introOn, setIntroOn] = useState(!introSeen);

  const socketRef = useRef(null);
  const activeRoomRef = useRef(null);

  useEffect(() => {
    activeRoomRef.current = activeRoomId;
  }, [activeRoomId]);

  const finishIntro = () => {
    setIntroOn(false);
    onIntroSeen();
  };

  useEffect(() => {
    if (!toast) return undefined;

    const timeout = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!currentEmail) return undefined;

    const socket = io(SOCKET_URL, {
      auth: {
        email: currentEmail,
        name: currentName,
        university: currentUser?.university || "Chitkara University",
        semester: currentUser?.semester || "",
      },
    });
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));

    socket.on("groups:state", (snapshot) => {
      if (!snapshot) return;
      setStudents(Array.isArray(snapshot.students) ? snapshot.students : []);
      setSent(Array.isArray(snapshot.sent) ? snapshot.sent : []);
      setReceived(Array.isArray(snapshot.received) ? snapshot.received : []);
      setSaved(Array.isArray(snapshot.saved) ? snapshot.saved : []);
    });

    socket.on("groups:toast", (payload) => {
      if (payload?.message) setToast(payload.message);
    });

    socket.on("groups:chat:message", (msg) => {
      if (!msg?.roomId) return;
      setMessagesByRoom((prev) => {
        const list = prev[msg.roomId] || [];
        if (list.some((item) => item.id === msg.id)) return prev;
        return { ...prev, [msg.roomId]: [...list, msg] };
      });
    });

    socket.on("groups:chat:notify", (payload) => {
      if (!payload?.roomId || payload.roomId === activeRoomRef.current) return;
      setToast(`New message from ${payload.senderName}`);
    });

    socket.on("groups:chat:typing", (payload) => {
      if (!payload?.roomId) return;
      setTypingByRoom((prev) => ({
        ...prev,
        [payload.roomId]: payload.typing ? payload.senderName : "",
      }));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [currentEmail, currentName, currentUser?.university, currentUser?.semester]);

  const openRoom = useCallback((roomId) => {
    setTab("saved");
    setProfile(null);
    setActiveRoomId(roomId);

    const socket = socketRef.current;
    if (socket && roomId) {
      socket.emit("groups:chat:history", { roomId }, (resp) => {
        if (resp?.ok && Array.isArray(resp.messages)) {
          setMessagesByRoom((prev) => ({ ...prev, [roomId]: resp.messages }));
        }
      });
    }
  }, []);

  const openChatWithStudent = useCallback(
    (student) => {
      const existing = saved.find((r) => r.peer.email === student.email);
      if (existing) {
        openRoom(existing.roomId);
      }
    },
    [saved, openRoom]
  );

  const sendRequest = (student) => {
    const socket = socketRef.current;
    if (!socket || !connected) {
      setToast("Connecting to server — try again in a moment.");
      return;
    }

    socket.emit("groups:request:send", { toEmail: student.email }, (resp) => {
      if (!resp?.ok) {
        setToast(resp?.message || "Could not send request.");
        return;
      }
      if (resp.accepted && resp.roomId) {
        setToast(`Connected with ${student.name}!`);
        openRoom(resp.roomId);
        return;
      }
      if (resp.alreadyConnected && resp.roomId) {
        openRoom(resp.roomId);
        return;
      }
      setToast(`Request sent to ${student.name}`);
    });
  };

  const removeRequest = (request) => {
    const socket = socketRef.current;
    if (!socket) return;

    socket.emit("groups:request:cancel", { requestId: request.id }, (resp) => {
      if (resp?.ok) {
        setToast(`Request to ${request.toName} removed`);
      }
    });
  };

  const respondToRequest = (request, action) => {
    const socket = socketRef.current;
    if (!socket) return;

    socket.emit(
      "groups:request:respond",
      { requestId: request.id, action },
      (resp) => {
        if (!resp?.ok) {
          setToast(resp?.message || "Could not update request.");
          return;
        }
        if (action === "accept" && resp.roomId) {
          setToast(`Connected with ${request.fromName}!`);
          openRoom(resp.roomId);
        } else {
          setToast(`Declined request from ${request.fromName}`);
        }
      }
    );
  };

  const sendMessage = useCallback((roomId, text) => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        setToast("Disconnected from chat server.");
        resolve(false);
        return;
      }
      socket.emit("groups:chat:send", { roomId, text }, (resp) => {
        if (!resp?.ok) {
          setToast(resp?.message || "Message could not be sent.");
          resolve(false);
          return;
        }
        resolve(true);
      });
    });
  }, []);

  const handleTypingChange = useCallback((roomId, typing) => {
    const socket = socketRef.current;
    if (socket?.connected && roomId) {
      socket.emit("groups:chat:typing", { roomId, typing });
    }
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
    setActiveRoomId(null);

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
          Signed in as <strong>{currentName}</strong>. Connect with verified
          students from your college and chat in real time with your name
          visible.
        </p>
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
            setActiveRoomId(null);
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
              alreadySent={sent.some((r) => r.toEmail === profile.email)}
              alreadyConnected={saved.some(
                (r) => r.peer.email === profile.email
              )}
              onSend={sendRequest}
              onOpenChat={openChatWithStudent}
              onBack={() => setProfile(null)}
            />
          )}

          {tab === "create" && !profile && (
            <UniversitySearch
              query={query}
              onQueryChange={setQuery}
              queryLower={queryLower}
              students={students}
              sent={sent}
              saved={saved}
              connected={connected}
              onSend={sendRequest}
              onOpenChat={openChatWithStudent}
              onSeeProfile={setProfile}
            />
          )}

          {tab === "saved" && activeRoom && (
            <GroupChat
              room={activeRoom}
              currentUserEmail={currentEmail}
              currentUserName={currentName}
              messages={messagesByRoom[activeRoom.roomId] || []}
              typingName={typingByRoom[activeRoom.roomId] || ""}
              onBack={() => setActiveRoomId(null)}
              onSendMessage={sendMessage}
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
    </main>
  );
}
