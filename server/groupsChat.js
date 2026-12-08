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

  const isOnline = (email) => {
    const set = onlineSockets.get(normalizeEmail(email));
    return Boolean(set && set.size > 0);
  };

  const toPublicUser = (user) => ({
    id: user.id,
    email: user.email,
    name: user.name,
    university: user.university,
    branch: user.branch,
    semester: user.semester,
    online: isOnline(user.email),
  });

  const buildSnapshot = (viewerEmail) => {
    const email = normalizeEmail(viewerEmail);
    const me = store.users[email] ? toPublicUser(store.users[email]) : null;

    const students = Object.values(store.users)
      .filter((u) => u.email !== email)
      .map(toPublicUser)
      .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));

    const sent = store.requests
      .filter((r) => r.status === 'pending' && r.fromEmail === email)
      .map((r) => {
        const peer = store.users[r.toEmail];
        return {
          id: r.id,
          toEmail: r.toEmail,
          toId: peer?.id || userIdFromEmail(r.toEmail),
          toName: peer?.name || r.toEmail.split('@')[0],
          university: peer?.university || 'Chitkara University',
          semester: peer?.semester || '',
          online: isOnline(r.toEmail),
          time: r.createdAt,
        };
      })
      .sort((a, b) => b.time - a.time);

    const received = store.requests
      .filter((r) => r.status === 'pending' && r.toEmail === email)
      .map((r) => {
        const peer = store.users[r.fromEmail];
        return {
          id: r.id,
          fromEmail: r.fromEmail,
          fromId: peer?.id || userIdFromEmail(r.fromEmail),
          fromName: peer?.name || r.fromEmail.split('@')[0],
          university: peer?.university || 'Chitkara University',
          semester: peer?.semester || '',
          online: isOnline(r.fromEmail),
          time: r.createdAt,
        };
      })
      .sort((a, b) => b.time - a.time);

    const saved = Object.values(store.rooms)
      .filter((room) => Array.isArray(room.members) && room.members.includes(email))
      .map((room) => {
        const peerEmail = room.members.find((m) => m !== email) || email;
        const peerUser = store.users[peerEmail] || {
          id: userIdFromEmail(peerEmail),
          email: peerEmail,
          name: peerEmail.split('@')[0],
          university: 'Chitkara University',
          branch: 'Verified Student',
          semester: '',
        };
        const msgs = store.messages[room.id] || [];
        const lastMessage = msgs.length ? msgs[msgs.length - 1] : null;
        return {
          roomId: room.id,
          peer: toPublicUser(peerUser),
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

    return { me, students, sent, received, saved };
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

  const ensureRoom = (emailA, emailB) => {
    const a = normalizeEmail(emailA);
    const b = normalizeEmail(emailB);
    const roomId = roomIdFromEmails(a, b);
    if (!store.rooms[roomId]) {
      const now = Date.now();
      store.rooms[roomId] = {
        id: roomId,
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

  io.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    const email = normalizeEmail(auth.email);
    if (!isValidEmail(email)) {
      return next(new Error('Valid verified student email is required'));
    }
    const fallbackName = email.split('@')[0];
    socket.data.user = {
      id: userIdFromEmail(email),
      email,
      name: cleanText(auth.name, 50) || fallbackName,
      university: cleanText(auth.university, 80) || 'Chitkara University',
      branch: cleanText(auth.branch, 60) || 'Verified Student',
      semester: cleanText(auth.semester, 10),
    };
    return next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const email = user.email;

    store.users[email] = {
      ...store.users[email],
      ...user,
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
        (r) => r.status === 'pending' && r.fromEmail === email && r.toEmail === toEmail
      );
      if (duplicate) {
        return ack?.({ ok: true, alreadySent: true });
      }

      // If the other user already sent us a request, accept it immediately.
      const inverseIdx = store.requests.findIndex(
        (r) => r.status === 'pending' && r.fromEmail === toEmail && r.toEmail === email
      );
      if (inverseIdx !== -1) {
        store.requests.splice(inverseIdx, 1);
        const room = ensureRoom(email, toEmail);
        saveStore(store);
        emitStateToUser(email);
        emitStateToUser(toEmail);
        io.to(`user:${toEmail}`).emit('groups:toast', {
          message: `${user.name} accepted your request — chat is ready!`,
        });
        return ack?.({ ok: true, accepted: true, roomId: room.id });
      }

      const reqEntry = {
        id: crypto.randomUUID(),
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
        message: `New group request from ${user.name}`,
      });
      return ack?.({ ok: true, requestId: reqEntry.id });
    });

    socket.on('groups:request:cancel', (payload, ack) => {
      const requestId = String(payload?.requestId || '');
      const idx = store.requests.findIndex(
        (r) => r.id === requestId && r.status === 'pending' && r.fromEmail === email
      );
      if (idx === -1) {
        return ack?.({ ok: false, message: 'Request not found.' });
      }
      const [removed] = store.requests.splice(idx, 1);
      saveStore(store);
      emitStateToUser(email);
      emitStateToUser(removed.toEmail);
      return ack?.({ ok: true });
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
      let roomId = null;

      if (action === 'accept') {
        const room = ensureRoom(reqEntry.fromEmail, reqEntry.toEmail);
        roomId = room.id;
        io.to(`user:${reqEntry.fromEmail}`).emit('groups:toast', {
          message: `${user.name} accepted your request!`,
        });
      }

      saveStore(store);
      emitStateToUser(email);
      emitStateToUser(reqEntry.fromEmail);
      return ack?.({ ok: true, action, roomId });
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
      const msg = {
        id: crypto.randomUUID(),
        roomId,
        senderEmail: email,
        senderId: currentProfile.id,
        senderName: currentProfile.name,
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
            senderName: currentProfile.name,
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
        senderName: currentProfile.name,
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
}
