import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'groups-store.json');
const MAX_MESSAGES_PER_ROOM = 500;

const stripControlChars = (value, keepNewlines = false) => {
  let out = '';
  for (const ch of String(value || '')) {
    const code = ch.charCodeAt(0);
    const allowedNewline = keepNewlines && (code === 10 || code === 13 || code === 9);
    if ((code >= 32 && code !== 127) || allowedNewline) {
      out += ch;
    } else if (!keepNewlines) {
      out += ' ';
    }
  }
  return out;
};

const cleanText = (value, max = 120) =>
  stripControlChars(value, false)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const cleanUsername = (value) => {
  const raw = stripControlChars(String(value || ''), false)
    .trim()
    .replace(/^@+/, '');
  if (!raw || raw.length > 20 || /[<>]/.test(raw)) return '';
  return raw;
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const isValidEmail = (email) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);

const userIdFromEmail = (email) =>
  crypto.createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 8);

const roomIdFromEmails = (emailA, emailB) =>
  crypto
    .createHash('sha256')
    .update([normalizeEmail(emailA), normalizeEmail(emailB)].sort().join('|'))
    .digest('hex')
    .slice(0, 16);

const displayNameFor = (user) => {
  if (!user) return 'Student';
  if (user.username) return `@${user.username}`;
  return user.name || user.email?.split('@')[0] || 'Student';
};

function loadStore() {
  const empty = { users: {}, requests: [], rooms: {}, messages: {} };
  try {
    if (!fs.existsSync(STORE_PATH)) return empty;
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      users: raw?.users && typeof raw.users === 'object' ? raw.users : {},
      requests: Array.isArray(raw?.requests) ? raw.requests : [],
      rooms: raw?.rooms && typeof raw.rooms === 'object' ? raw.rooms : {},
      messages: raw?.messages && typeof raw.messages === 'object' ? raw.messages : {},
    };
  } catch (e) {
    console.warn('Could not read groups store, starting fresh:', e.message);
    return empty;
  }
}

function saveStore(store) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {
    console.warn('Could not persist groups store:', e.message);
  }
}

export function attachGroupsChat(io) {
  const store = loadStore();
  const onlineSockets = new Map(); // email -> Set<socketId>

  const isUsernameTaken = (username, excludeEmail = '') => {
    const wanted = String(username || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();
    if (!wanted) return false;
    const excluded = normalizeEmail(excludeEmail);
    return Object.values(store.users).some((u) => {
      if (!u || normalizeEmail(u.email) === excluded) return false;
      const existing = String(u.username || '')
        .trim()
        .replace(/^@+/, '')
        .toLowerCase();
      return existing === wanted;
    });
  };

  const isOnline = (email) => {
    const set = onlineSockets.get(normalizeEmail(email));
    return Boolean(set && set.size > 0);
  };

  const toPublicUser = (user) => ({
    id: user.id,
    email: user.email,
    role: user.role || 'verifiedStudent',
    name: displayNameFor(user),
    username: user.username || '',
    hasUsername: Boolean(user.username),
    university:
      user.university ||
      (user.role === 'reader' ? 'Prospective Student' : 'College Student'),
    branch:
      user.branch ||
      (user.role === 'reader' ? 'New Student' : ''),
    course: user.course || '',
    graduatingYear: user.graduatingYear || '',
    semester: user.semester || '',
    online: isOnline(user.email),
  });

  const buildSnapshot = (viewerEmail) => {
    const email = normalizeEmail(viewerEmail);
    const viewer = store.users[email] || null;
    const me = viewer ? toPublicUser(viewer) : null;

    const students = Object.values(store.users)
      .filter((u) => u.email !== email)
      .map(toPublicUser)
      .sort(
        (a, b) =>
          Number(b.role === 'verifiedStudent') - Number(a.role === 'verifiedStudent') ||
          Number(b.online) - Number(a.online) ||
          a.name.localeCompare(b.name)
      );

    const sent = store.requests
      .filter((r) => r.status === 'pending' && r.fromEmail === email)
      .map((r) => {
        const peer = store.users[r.toEmail];
        const pub = peer ? toPublicUser(peer) : null;
        return {
          id: r.id,
          type: r.type || 'dm',
          roomId: r.roomId || null,
          groupName: r.groupName || '',
          toEmail: r.toEmail,
          toId: pub?.id || userIdFromEmail(r.toEmail),
          toName: pub?.name || r.toEmail.split('@')[0],
          university: pub?.university || 'Chitkara University',
          semester: pub?.semester || '',
          online: isOnline(r.toEmail),
          time: r.createdAt,
        };
      })
      .sort((a, b) => b.time - a.time);

    const received = store.requests
      .filter((r) => r.status === 'pending' && r.toEmail === email)
      .map((r) => {
        const peer = store.users[r.fromEmail];
        const pub = peer ? toPublicUser(peer) : null;
        return {
          id: r.id,
          type: r.type || 'dm',
          roomId: r.roomId || null,
          groupName: r.groupName || '',
          fromEmail: r.fromEmail,
          fromId: pub?.id || userIdFromEmail(r.fromEmail),
          fromName: pub?.name || r.fromEmail.split('@')[0],
          fromRole: pub?.role || 'verifiedStudent',
          university: pub?.university || 'Chitkara University',
          semester: pub?.semester || '',
          online: isOnline(r.fromEmail),
          time: r.createdAt,
        };
      })
      .sort((a, b) => b.time - a.time);

    const saved = Object.values(store.rooms)
      .filter((room) => Array.isArray(room.members) && room.members.includes(email))
      .map((room) => {
        const type = room.type || 'dm';
        const msgs = store.messages[room.id] || [];
        const lastMessage = msgs.length ? msgs[msgs.length - 1] : null;
        const memberList = room.members.map((m) =>
          store.users[m]
            ? toPublicUser(store.users[m])
            : toPublicUser({
                id: userIdFromEmail(m),
                email: m,
                name: m.split('@')[0],
                role: 'verifiedStudent',
              })
        );
        const peerUser =
          type === 'dm'
            ? memberList.find((m) => m.email !== email) || memberList[0]
            : null;

        return {
          roomId: room.id,
          type,
          name: type === 'group' ? room.name : peerUser?.name || 'Chat',
          topic: room.topic || '',
          createdBy: room.createdBy || '',
          members: memberList,
          peer: peerUser || {
            id: room.id.slice(0, 8),
            email: '',
            role: 'group',
            name: room.name || 'Study Group',
            university: room.topic || `${memberList.length} members`,
            semester: '',
            online: memberList.some((m) => m.email !== email && m.online),
          },
          createdAt: room.createdAt,
          lastMessageAt: room.lastMessageAt || room.createdAt,
          lastMessage: lastMessage
            ? {
                senderEmail: lastMessage.senderEmail,
                senderName: lastMessage.senderName,
                text: lastMessage.text,
                createdAt: lastMessage.createdAt,
              }
            : null,
        };
      })
      .sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));

    // Recommendations: suggest verified college students not yet in a DM or pending DM with viewer
    const connectedDmEmails = new Set(
      saved.filter((r) => r.type === 'dm').map((r) => r.peer.email)
    );
    const pendingDmEmails = new Set([
      ...sent.filter((r) => r.type === 'dm').map((r) => r.toEmail),
      ...received.filter((r) => r.type === 'dm').map((r) => r.fromEmail),
    ]);

    const recommendations = students
      .filter(
        (s) =>
          s.role === 'verifiedStudent' &&
          !connectedDmEmails.has(s.email) &&
          !pendingDmEmails.has(s.email)
      )
      .map((s) => {
        const sem = Number(s.semester) || 0;
        let score = 0;
        const reasons = [];
        if (s.online) {
          score += 3;
          reasons.push('Online now');
        }
        if (sem >= 4) {
          score += 2;
          reasons.push(`Senior · Sem ${sem}`);
        } else if (sem > 0) {
          score += 1;
          reasons.push(`Sem ${sem}`);
        }
        if (viewer?.role === 'reader') {
          reasons.unshift('Verified college student');
        } else if (viewer?.university && s.university === viewer.university) {
          score += 2;
          reasons.unshift('Same university');
        } else {
          reasons.unshift('Verified student');
        }
        return {
          ...s,
          score,
          reason: reasons.slice(0, 2).join(' · '),
        };
      })
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .slice(0, 4);

    return { me, students, sent, received, saved, recommendations };
  };

  const emitStateToUser = (email) => {
    const clean = normalizeEmail(email);
    if (!isOnline(clean)) return;
    io.to(`user:${clean}`).emit('groups:state', buildSnapshot(clean));
  };

  const emitStateToAllOnline = () => {
    for (const email of onlineSockets.keys()) {
      emitStateToUser(email);
    }
  };

  const joinRoomForUserSockets = (email, roomId) => {
    const set = onlineSockets.get(normalizeEmail(email));
    if (!set) return;
    for (const sid of set) {
      io.sockets.sockets.get(sid)?.join(`room:${roomId}`);
    }
  };

  const leaveRoomForUserSockets = (email, roomId) => {
    const set = onlineSockets.get(normalizeEmail(email));
    if (!set) return;
    for (const sid of set) {
      io.sockets.sockets.get(sid)?.leave(`room:${roomId}`);
    }
  };

  const ensureDmRoom = (emailA, emailB) => {
    const a = normalizeEmail(emailA);
    const b = normalizeEmail(emailB);
    const roomId = roomIdFromEmails(a, b);
    if (!store.rooms[roomId]) {
      const now = Date.now();
      store.rooms[roomId] = {
        id: roomId,
        type: 'dm',
        members: [a, b].sort(),
        createdAt: now,
        lastMessageAt: now,
      };
      if (!store.messages[roomId]) store.messages[roomId] = [];
    }
    joinRoomForUserSockets(a, roomId);
    joinRoomForUserSockets(b, roomId);
    return store.rooms[roomId];
  };

  const cancelRequestForEmail = (rawEmail, requestId) => {
    const email = normalizeEmail(rawEmail);
    const id = String(requestId || '');
    const idx = store.requests.findIndex(
      (r) => r.id === id && r.status === 'pending' && r.fromEmail === email
    );
    if (idx === -1) {
      return { ok: false, message: 'Request not found.' };
    }
    const [removed] = store.requests.splice(idx, 1);
    saveStore(store);
    emitStateToUser(email);
    emitStateToUser(removed.toEmail);
    return { ok: true };
  };

  const removeSavedRoomForEmail = (rawEmail, rawRoomId) => {
    const email = normalizeEmail(rawEmail);
    const roomId = String(rawRoomId || '');
    const room = store.rooms[roomId];
    if (!room || !Array.isArray(room.members) || !room.members.includes(email)) {
      return { ok: false, message: 'Saved group not found.' };
    }

    const previousMembers = [...room.members];

    if ((room.type || 'dm') === 'dm') {
      for (const memberEmail of previousMembers) {
        leaveRoomForUserSockets(memberEmail, roomId);
      }
      delete store.rooms[roomId];
      delete store.messages[roomId];
      store.requests = store.requests.filter(
        (r) =>
          !(
            (r.type || 'dm') === 'dm' &&
            previousMembers.includes(r.fromEmail) &&
            previousMembers.includes(r.toEmail)
          )
      );
    } else {
      room.members = room.members.filter((m) => m !== email);
      leaveRoomForUserSockets(email, roomId);
      if (room.members.length === 0) {
        delete store.rooms[roomId];
        delete store.messages[roomId];
        store.requests = store.requests.filter((r) => r.roomId !== roomId);
      }
    }

    saveStore(store);
    for (const memberEmail of previousMembers) {
      emitStateToUser(memberEmail);
    }
    return { ok: true, roomId };
  };

  io.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    const email = normalizeEmail(auth.email);
    if (!isValidEmail(email)) {
      return next(new Error('Valid email is required'));
    }
    const role = auth.role === 'reader' ? 'reader' : 'verifiedStudent';
    const fallbackName = email.split('@')[0];
    socket.data.user = {
      id: userIdFromEmail(email),
      email,
      role,
      name: cleanText(auth.name, 50) || fallbackName,
      username: cleanUsername(auth.username),
      university:
        cleanText(auth.university, 80) ||
        (role === 'reader' ? 'Prospective Student' : 'College Student'),
      branch:
        cleanText(auth.branch, 60) ||
        (role === 'reader' ? 'New Student' : ''),
      course: cleanText(auth.course, 60),
      graduatingYear: cleanText(auth.graduatingYear, 10),
      semester: cleanText(auth.semester, 10),
    };
    return next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const email = user.email;

    let initialUsername = user.username;
    let duplicateUsernameWarning = '';
    if (initialUsername && isUsernameTaken(initialUsername, email)) {
      duplicateUsernameWarning = `Username "@${initialUsername}" is already taken — assigned a temporary handle instead.`;
      initialUsername = '';
      user.username = '';
    }

    store.users[email] = {
      ...store.users[email],
      ...user,
      username: initialUsername,
      updatedAt: Date.now(),
    };
    saveStore(store);

    if (!onlineSockets.has(email)) onlineSockets.set(email, new Set());
    onlineSockets.get(email).add(socket.id);

    socket.join(`user:${email}`);
    for (const room of Object.values(store.rooms)) {
      if (Array.isArray(room.members) && room.members.includes(email)) {
        socket.join(`room:${room.id}`);
      }
    }

    emitStateToAllOnline();
    if (duplicateUsernameWarning) {
      socket.emit('groups:toast', { message: duplicateUsernameWarning });
    }

    socket.on('groups:profile:update', (payload, ack) => {
      const raw = stripControlChars(String(payload?.username || ''), false)
        .trim()
        .replace(/^@+/, '');
      if (raw && (raw.length > 20 || /[<>]/.test(raw))) {
        return ack?.({
          ok: false,
          message: 'Use up to 20 characters (no < or >).',
        });
      }
      const nextUsername = cleanUsername(raw);
      if (nextUsername && isUsernameTaken(nextUsername, email)) {
        return ack?.({
          ok: false,
          error: 'username_taken',
          message: `Username "@${nextUsername}" is already taken. Choose a different one.`,
        });
      }

      const previousUser = store.users[email] || user;
      const oldLabel = displayNameFor(previousUser);

      const nextName =
        typeof payload?.name === 'string'
          ? cleanText(payload.name, 50) || previousUser.name
          : previousUser.name;
      const nextUniversity =
        typeof payload?.university === 'string'
          ? cleanText(payload.university, 80) || previousUser.university
          : previousUser.university;
      const nextSemester =
        typeof payload?.semester === 'string'
          ? cleanText(payload.semester, 10)
          : previousUser.semester;

      store.users[email] = {
        ...previousUser,
        name: nextName,
        university: nextUniversity,
        semester: nextSemester,
        username: nextUsername,
        updatedAt: Date.now(),
      };
      socket.data.user.name = nextName;
      socket.data.user.university = nextUniversity;
      socket.data.user.semester = nextSemester;
      socket.data.user.username = nextUsername;

      const newLabel = displayNameFor(store.users[email]);
      const notifyChats = Boolean(payload?.notifyChats);
      let notifiedRooms = 0;

      if (notifyChats && oldLabel !== newLabel) {
        const now = Date.now();
        const noticeText = `${oldLabel} changed their username to ${newLabel}.`;
        const notifiedPeers = new Set();

        for (const room of Object.values(store.rooms)) {
          if (!Array.isArray(room.members) || !room.members.includes(email)) {
            continue;
          }

          const msg = {
            id: crypto.randomUUID(),
            roomId: room.id,
            type: 'system',
            senderEmail: email,
            senderId: store.users[email].id,
            senderName: newLabel,
            text: noticeText,
            createdAt: now,
          };

          const list = store.messages[room.id] || [];
          list.push(msg);
          if (list.length > MAX_MESSAGES_PER_ROOM) {
            list.splice(0, list.length - MAX_MESSAGES_PER_ROOM);
          }
          store.messages[room.id] = list;
          room.lastMessageAt = now;
          notifiedRooms += 1;

          io.to(`room:${room.id}`).emit('groups:chat:message', msg);
          for (const memberEmail of room.members) {
            if (memberEmail !== email) {
              io.to(`user:${memberEmail}`).emit('groups:chat:notify', {
                roomId: room.id,
                senderName: newLabel,
                text: noticeText,
              });
              if (!notifiedPeers.has(memberEmail)) {
                notifiedPeers.add(memberEmail);
                io.to(`user:${memberEmail}`).emit('groups:toast', {
                  message: noticeText,
                });
              }
            }
          }
        }
      }

      saveStore(store);
      emitStateToAllOnline();
      return ack?.({
        ok: true,
        username: nextUsername,
        notifiedChats: notifyChats && oldLabel !== newLabel,
        notifiedRooms,
      });
    });

    socket.on('groups:create', (payload, ack) => {
      const groupName = cleanText(payload?.name, 60);
      const topic = cleanText(payload?.topic, 60);
      const inviteEmails = Array.isArray(payload?.inviteEmails)
        ? [...new Set(payload.inviteEmails.map(normalizeEmail))]
        : [];

      if (groupName.length < 2) {
        return ack?.({ ok: false, message: 'Enter a group name (min 2 chars).' });
      }

      const now = Date.now();
      const roomId = `grp_${crypto.randomUUID().slice(0, 12)}`;
      store.rooms[roomId] = {
        id: roomId,
        type: 'group',
        name: groupName,
        topic: topic || 'Study Group',
        createdBy: email,
        members: [email],
        createdAt: now,
        lastMessageAt: now,
      };
      store.messages[roomId] = [];
      joinRoomForUserSockets(email, roomId);

      const meLabel = displayNameFor(store.users[email]);
      const invited = [];
      for (const targetEmail of inviteEmails) {
        if (!targetEmail || targetEmail === email || !store.users[targetEmail]) continue;
        const reqEntry = {
          id: crypto.randomUUID(),
          type: 'group',
          roomId,
          groupName,
          fromEmail: email,
          toEmail: targetEmail,
          status: 'pending',
          createdAt: now,
        };
        store.requests.push(reqEntry);
        invited.push(targetEmail);
        io.to(`user:${targetEmail}`).emit('groups:toast', {
          message: `${meLabel} invited you to group "${groupName}"`,
        });
      }

      saveStore(store);
      emitStateToUser(email);
      for (const targetEmail of invited) {
        emitStateToUser(targetEmail);
      }
      return ack?.({ ok: true, roomId, invitedCount: invited.length });
    });

    socket.on('groups:invite:member', (payload, ack) => {
      const roomId = String(payload?.roomId || '');
      const toEmail = normalizeEmail(payload?.toEmail);
      const room = store.rooms[roomId];

      if (!room || room.type !== 'group' || !room.members.includes(email)) {
        return ack?.({ ok: false, message: 'Group not accessible.' });
      }
      if (!isValidEmail(toEmail) || toEmail === email || !store.users[toEmail]) {
        return ack?.({ ok: false, message: 'Student not found.' });
      }
      if (room.members.includes(toEmail)) {
        return ack?.({ ok: false, message: 'Student is already in this group.' });
      }
      const duplicate = store.requests.find(
        (r) =>
          r.status === 'pending' &&
          r.type === 'group' &&
          r.roomId === roomId &&
          r.toEmail === toEmail
      );
      if (duplicate) {
        return ack?.({ ok: true, alreadySent: true });
      }

      const reqEntry = {
        id: crypto.randomUUID(),
        type: 'group',
        roomId,
        groupName: room.name,
        fromEmail: email,
        toEmail,
        status: 'pending',
        createdAt: Date.now(),
      };
      store.requests.push(reqEntry);
      saveStore(store);

      const meLabel = displayNameFor(store.users[email]);
      emitStateToUser(email);
      emitStateToUser(toEmail);
      io.to(`user:${toEmail}`).emit('groups:toast', {
        message: `${meLabel} invited you to group "${room.name}"`,
      });
      return ack?.({ ok: true, requestId: reqEntry.id });
    });

    socket.on('groups:request:send', (payload, ack) => {
      const toEmail = normalizeEmail(payload?.toEmail);
      if (!isValidEmail(toEmail) || toEmail === email || !store.users[toEmail]) {
        return ack?.({ ok: false, message: 'Student not found.' });
      }

      const existingRoomId = roomIdFromEmails(email, toEmail);
      if (store.rooms[existingRoomId]) {
        return ack?.({ ok: true, alreadyConnected: true, roomId: existingRoomId });
      }

      const duplicate = store.requests.find(
        (r) =>
          r.status === 'pending' &&
          (r.type || 'dm') === 'dm' &&
          r.fromEmail === email &&
          r.toEmail === toEmail
      );
      if (duplicate) {
        return ack?.({ ok: true, alreadySent: true });
      }

      const meLabel = displayNameFor(store.users[email]);

      // If the other user already sent us a DM request, accept it immediately.
      const inverseIdx = store.requests.findIndex(
        (r) =>
          r.status === 'pending' &&
          (r.type || 'dm') === 'dm' &&
          r.fromEmail === toEmail &&
          r.toEmail === email
      );
      if (inverseIdx !== -1) {
        store.requests.splice(inverseIdx, 1);
        const room = ensureDmRoom(email, toEmail);
        saveStore(store);
        emitStateToUser(email);
        emitStateToUser(toEmail);
        io.to(`user:${toEmail}`).emit('groups:toast', {
          message: `${meLabel} accepted your request — chat is ready!`,
        });
        return ack?.({ ok: true, accepted: true, roomId: room.id });
      }

      const reqEntry = {
        id: crypto.randomUUID(),
        type: 'dm',
        fromEmail: email,
        toEmail,
        status: 'pending',
        createdAt: Date.now(),
      };
      store.requests.push(reqEntry);
      saveStore(store);

      emitStateToUser(email);
      emitStateToUser(toEmail);
      io.to(`user:${toEmail}`).emit('groups:toast', {
        message: `New private message invite from ${meLabel}`,
      });
      return ack?.({ ok: true, requestId: reqEntry.id });
    });

    socket.on('groups:request:cancel', (payload, ack) => {
      return ack?.(cancelRequestForEmail(email, payload?.requestId));
    });

    socket.on('groups:request:respond', (payload, ack) => {
      const requestId = String(payload?.requestId || '');
      const action = payload?.action === 'accept' ? 'accept' : 'decline';
      const idx = store.requests.findIndex(
        (r) => r.id === requestId && r.status === 'pending' && r.toEmail === email
      );
      if (idx === -1) {
        return ack?.({ ok: false, message: 'Request not found.' });
      }

      const [reqEntry] = store.requests.splice(idx, 1);
      const meLabel = displayNameFor(store.users[email]);
      let roomId = null;

      if (action === 'accept') {
        if (reqEntry.type === 'group' && reqEntry.roomId && store.rooms[reqEntry.roomId]) {
          const room = store.rooms[reqEntry.roomId];
          if (!room.members.includes(email)) {
            room.members.push(email);
          }
          joinRoomForUserSockets(email, room.id);
          roomId = room.id;
          for (const memberEmail of room.members) {
            if (memberEmail !== email) {
              io.to(`user:${memberEmail}`).emit('groups:toast', {
                message: `${meLabel} joined "${room.name}"!`,
              });
              emitStateToUser(memberEmail);
            }
          }
        } else {
          const room = ensureDmRoom(reqEntry.fromEmail, reqEntry.toEmail);
          roomId = room.id;
          io.to(`user:${reqEntry.fromEmail}`).emit('groups:toast', {
            message: `${meLabel} accepted your private chat invite!`,
          });
        }
      }

      saveStore(store);
      emitStateToUser(email);
      emitStateToUser(reqEntry.fromEmail);
      return ack?.({ ok: true, action, roomId });
    });

    socket.on('groups:saved:remove', (payload, ack) => {
      return ack?.(removeSavedRoomForEmail(email, payload?.roomId));
    });

    socket.on('groups:chat:history', (payload, ack) => {
      const roomId = String(payload?.roomId || '');
      const room = store.rooms[roomId];
      if (!room || !room.members.includes(email)) {
        return ack?.({ ok: false, message: 'Chat room not accessible.' });
      }
      socket.join(`room:${roomId}`);
      return ack?.({
        ok: true,
        roomId,
        messages: store.messages[roomId] || [],
      });
    });

    socket.on('groups:chat:send', (payload, ack) => {
      const roomId = String(payload?.roomId || '');
      const text = stripControlChars(payload?.text, true)
        .trim()
        .slice(0, 1000);

      const room = store.rooms[roomId];
      if (!room || !room.members.includes(email)) {
        return ack?.({ ok: false, message: 'Chat room not accessible.' });
      }
      if (!text) {
        return ack?.({ ok: false, message: 'Message cannot be empty.' });
      }

      const currentProfile = store.users[email] || user;
      const senderLabel = displayNameFor(currentProfile);
      const msg = {
        id: crypto.randomUUID(),
        roomId,
        senderEmail: email,
        senderId: currentProfile.id,
        senderName: senderLabel,
        text,
        createdAt: Date.now(),
      };

      const list = store.messages[roomId] || [];
      list.push(msg);
      if (list.length > MAX_MESSAGES_PER_ROOM) {
        list.splice(0, list.length - MAX_MESSAGES_PER_ROOM);
      }
      store.messages[roomId] = list;
      room.lastMessageAt = msg.createdAt;
      saveStore(store);

      io.to(`room:${roomId}`).emit('groups:chat:message', msg);
      for (const memberEmail of room.members) {
        emitStateToUser(memberEmail);
        if (memberEmail !== email) {
          io.to(`user:${memberEmail}`).emit('groups:chat:notify', {
            roomId,
            senderName: senderLabel,
            text,
          });
        }
      }

      return ack?.({ ok: true, message: msg });
    });

    socket.on('groups:chat:typing', (payload) => {
      const roomId = String(payload?.roomId || '');
      const room = store.rooms[roomId];
      if (!room || !room.members.includes(email)) return;
      const currentProfile = store.users[email] || user;
      socket.to(`room:${roomId}`).emit('groups:chat:typing', {
        roomId,
        senderEmail: email,
        senderName: displayNameFor(currentProfile),
        typing: Boolean(payload?.typing),
      });
    });

    socket.on('disconnect', () => {
      const set = onlineSockets.get(email);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineSockets.delete(email);
        }
      }
      emitStateToAllOnline();
    });
  });

  return {
    isUsernameTaken,
    cleanUsername,
    removeSavedRoomForEmail,
    cancelRequestForEmail,
  };
}
