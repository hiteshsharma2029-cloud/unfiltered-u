// /*
//  * UNFILTERED U — external review summary backend.
//  * Flow: validate -> cache/dedupe -> Serper web search -> Groq summarises ONLY the retrieved snippets -> JSON to React.
//  * API keys come from environment variables and never reach the browser.
//  */
// import 'dotenv/config';
// import crypto from 'node:crypto';
// import http from 'node:http';
// import express from 'express';
// import nodemailer from 'nodemailer';
// import { Server } from 'socket.io';
// import { attachGroupsChat } from './groupsChat.js';
// import {
//   cleanUniversityName,
//   getSummaryStatus,
//   handleExternalSummary,
// } from './summaryService.js';

// const PORT = process.env.PORT || 8787;
// const cleanName = cleanUniversityName;

// /* ---------------- 2-step verification (6-digit OTP) ---------------- */
// const OTP_TTL_MS = 5 * 60 * 1000;
// const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
// const OTP_MAX_ATTEMPTS = 5;
// const otpChallenges = new Map();
// const emailOtpChallenges = new Map();
// const otpHits = new Map();

// const otpLimited = (ip) => {
//   const now = Date.now();
//   const arr = (otpHits.get(ip) || []).filter((t) => now - t < 60000);
//   arr.push(now);
//   otpHits.set(ip, arr);
//   return arr.length > 12;
// };

// const pruneMap = (map) => {
//   const now = Date.now();
//   for (const [key, entry] of map) {
//     if (entry.expiresAt <= now) map.delete(key);
//   }
// };

// const pruneOtpChallenges = () => {
//   pruneMap(otpChallenges);
//   pruneMap(emailOtpChallenges);
// };

// const hashOtp = (code, salt) =>
//   crypto.createHmac('sha256', salt).update(String(code)).digest('hex');

// const maskEmail = (email) => {
//   const [local = '', domain = ''] = String(email).split('@');
//   if (!domain) return email;
//   const visible = local.slice(0, Math.min(2, local.length));
//   return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
// };

// const isValidEmail = (email) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);

// let mailTransporter = null;
// let mailTransporterKey = '';

// const isSmtpConfigured = () =>
//   Boolean(String(process.env.SMTP_EMAIL || '').trim() && String(process.env.SMTP_APP_PASSWORD || '').trim());

// const isResendConfigured = () =>
//   Boolean(String(process.env.RESEND_API_KEY || '').trim() && String(process.env.OTP_FROM_EMAIL || '').trim());

// const isOtpConfigured = () => isSmtpConfigured() || isResendConfigured();

// function getMailTransporter() {
//   const user = String(process.env.SMTP_EMAIL || '').trim();
//   const pass = String(process.env.SMTP_APP_PASSWORD || '').replace(/\s+/g, '');
//   const key = `${user}:${pass}`;
//   if (!mailTransporter || mailTransporterKey !== key) {
//     mailTransporter = nodemailer.createTransport({
//       service: 'gmail',
//       auth: { user, pass },
//     });
//     mailTransporterKey = key;
//   }
//   return { transporter: mailTransporter, from: user };
// }

// async function sendOtpEmail(to, name, code) {
//   if (isSmtpConfigured()) {
//     const { transporter, from } = getMailTransporter();
//     const safeName = cleanName(name || '') || 'there';
//     await transporter.sendMail({
//       from: `"UNFILTERED U" <${from}>`,
//       to,
//       subject: 'Your UNFILTERED U verification code',
//       text: `Hi ${safeName},\n\nYour 6-digit UNFILTERED U verification code is: ${code}\n\nThis code expires in 5 minutes. If you did not request this code, you can safely ignore this email.\n`,
//       html: `<div style="font-family:Inter,Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#0e1322;color:#f4f6ff;border-radius:16px;border:1px solid #262d47;">
//         <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#9ea6c8;">UNFILTERED U</p>
//         <h2 style="margin:0 0 12px;font-size:20px;">Verify your login</h2>
//         <p style="margin:0 0 18px;color:#c7cde6;line-height:1.5;">Hi ${safeName}, enter this 6-digit code to finish 2-step verification:</p>
//         <div style="font-size:28px;font-weight:800;letter-spacing:0.22em;text-align:center;padding:14px 16px;border-radius:12px;background:#161d34;border:1px solid #8b7cff;color:#ffffff;">${code}</div>
//         <p style="margin:16px 0 0;font-size:12px;color:#9ea6c8;">Expires in 5 minutes. Never share this code with anyone.</p>
//       </div>`,
//     });
//     return true;
//   }

//   if (isResendConfigured()) {
//     const r = await fetch('https://api.resend.com/emails', {
//       method: 'POST',
//       headers: {
//         'Content-Type': 'application/json',
//         Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
//       },
//       body: JSON.stringify({
//         from: process.env.OTP_FROM_EMAIL,
//         to: [to],
//         subject: 'Your UNFILTERED U verification code',
//         text: `Hi ${name || 'there'},\n\nYour 6-digit UNFILTERED U verification code is: ${code}\nThis code expires in 5 minutes.\n`,
//       }),
//       signal: AbortSignal.timeout(10000),
//     });
//     if (!r.ok) throw new Error(`resend ${r.status}`);
//     return true;
//   }

//   return false;
// }

// async function issueOtpChallenge({ map, key, email, name }) {
//   const prev = map.get(key);
//   if (prev) {
//     const waitMs = OTP_RESEND_COOLDOWN_MS - (Date.now() - prev.createdAt);
//     if (waitMs > 0) {
//       const waitSec = Math.ceil(waitMs / 1000);
//       return {
//         status: 429,
//         body: {
//           ok: false,
//           error: 'cooldown',
//           retryAfterSeconds: waitSec,
//           message: `Please wait ${waitSec}s before requesting a new code.`,
//         },
//       };
//     }
//     map.delete(key);
//   }

//   const code = String(crypto.randomInt(100000, 1000000));
//   const salt = crypto.randomBytes(16).toString('hex');
//   const now = Date.now();

//   try {
//     await sendOtpEmail(email, name, code);
//   } catch (e) {
//     console.error('OTP email send failed:', e.message);
//     return {
//       status: 502,
//       body: {
//         ok: false,
//         error: 'email_send_failed',
//         message: 'Could not send verification email. Check your SMTP_EMAIL and SMTP_APP_PASSWORD in .env.',
//       },
//     };
//   }

//   const entry = {
//     key,
//     email,
//     salt,
//     codeHash: hashOtp(code, salt),
//     createdAt: now,
//     expiresAt: now + OTP_TTL_MS,
//     attempts: 0,
//   };
//   map.set(key, entry);
//   return { status: 200, entry };
// }

// function verifyOtpFromMap(map, key, rawCode) {
//   const code = String(rawCode || '').replace(/\D/g, '').slice(0, 6);
//   if (!key || code.length !== 6) {
//     return { status: 400, body: { verified: false, error: 'bad_request', message: 'Enter the 6-digit verification code.' } };
//   }

//   const entry = map.get(key);
//   if (!entry) {
//     return { status: 410, body: { verified: false, error: 'expired', message: 'Verification code expired. Please request a new code.' } };
//   }

//   if (entry.attempts >= OTP_MAX_ATTEMPTS) {
//     map.delete(key);
//     return { status: 429, body: { verified: false, error: 'too_many_attempts', message: 'Too many wrong attempts. Request a new code.' } };
//   }

//   const expected = Buffer.from(entry.codeHash, 'hex');
//   const actual = Buffer.from(hashOtp(code, entry.salt), 'hex');
//   const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

//   if (!match) {
//     entry.attempts += 1;
//     const attemptsRemaining = Math.max(0, OTP_MAX_ATTEMPTS - entry.attempts);
//     if (attemptsRemaining === 0) {
//       map.delete(key);
//       return { status: 429, body: { verified: false, error: 'too_many_attempts', message: 'Too many wrong attempts. Request a new code.' } };
//     }
//     return {
//       status: 400,
//       body: {
//         verified: false,
//         error: 'invalid_code',
//         attemptsRemaining,
//         message: `Incorrect code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
//       },
//     };
//   }

//   map.delete(key);
//   return {
//     status: 200,
//     body: {
//       verified: true,
//       email: entry.email,
//       verifiedAt: new Date().toISOString(),
//     },
//   };
// }

// /* ---------------- routes ---------------- */
// const corsOrigins = process.env.FRONTEND_URL
//   ? process.env.FRONTEND_URL.split(',').map((s) => s.trim()).filter(Boolean)
//   : true;

// const app = express();
// app.use((req, res, next) => {
//   const origin = req.headers.origin;
//   if (corsOrigins === true && origin) {
//     res.setHeader('Access-Control-Allow-Origin', origin);
//     res.setHeader('Vary', 'Origin');
//   } else if (Array.isArray(corsOrigins) && origin && corsOrigins.includes(origin)) {
//     res.setHeader('Access-Control-Allow-Origin', origin);
//     res.setHeader('Vary', 'Origin');
//   }
//   res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
//   res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
//   if (req.method === 'OPTIONS') return res.sendStatus(204);
//   return next();
// });
// app.use(express.json({ limit: '2kb' }));
// const healthPayload = () => ({
//   ok: true,
//   service: 'unfiltered-u-api',
//   uptimeSeconds: Math.round(process.uptime()),
//   otp: {
//     configured: isOtpConfigured(),
//     provider: isResendConfigured() ? 'resend' : isSmtpConfigured() ? 'smtp' : null
//   },
//   summary: getSummaryStatus(),
// });

// app.get('/', (_req, res) => {
//   res.json(healthPayload());
// });

// app.get('/health', (_req, res) => {
//   res.json(healthPayload());
// });
// app.get('/api/auth/2fa/status', (_req, res) => {
//   res.json({ configured: isOtpConfigured() });
// });

// app.post('/api/otp/send', async (req, res) => {
//   if (!isOtpConfigured()) {
//     return res.status(503).json({
//       ok: false,
//       error: 'email_not_configured',
//       message: 'Email verification is not configured on the server. Add SMTP_EMAIL and SMTP_APP_PASSWORD in .env.',
//     });
//   }
//   if (otpLimited(req.ip)) {
//     return res.status(429).json({ ok: false, error: 'rate_limited', message: 'Too many OTP requests. Please wait a minute.' });
//   }
//   pruneOtpChallenges();

//   const email = String(req.body?.email || '').trim().toLowerCase();
//   const name = cleanName(req.body?.name || '');
//   if (!isValidEmail(email)) {
//     return res.status(400).json({ ok: false, error: 'invalid_email', message: 'Please provide a valid email address.' });
//   }

//   const result = await issueOtpChallenge({ map: emailOtpChallenges, key: email, email, name });
//   if (result.status !== 200) {
//     return res.status(result.status).json(result.body);
//   }

//   res.json({
//     ok: true,
//     maskedEmail: maskEmail(email),
//     expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
//     resendAfterSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
//   });
// });

// app.post('/api/otp/verify', (req, res) => {
//   pruneOtpChallenges();
//   const email = String(req.body?.email || '').trim().toLowerCase();
//   const result = verifyOtpFromMap(emailOtpChallenges, email, req.body?.code);
//   res.status(result.status).json(result.body);
// });

// app.post('/api/auth/2fa/request', async (req, res) => {
//   if (!isOtpConfigured()) {
//     return res.status(503).json({
//       error: 'email_not_configured',
//       message: 'Email verification is not configured on the server. Add SMTP_EMAIL and SMTP_APP_PASSWORD in .env.',
//     });
//   }
//   if (otpLimited(req.ip)) return res.status(429).json({ error: 'rate_limited', message: 'Too many OTP requests. Please wait a minute.' });
//   pruneOtpChallenges();

//   const email = String(req.body?.email || '').trim().toLowerCase();
//   const name = cleanName(req.body?.name || '');
//   const previousChallengeId = String(req.body?.previousChallengeId || '');

//   if (!isValidEmail(email)) {
//     return res.status(400).json({ error: 'invalid_email', message: 'Please provide a valid email address.' });
//   }

//   if (previousChallengeId && otpChallenges.has(previousChallengeId)) {
//     const prev = otpChallenges.get(previousChallengeId);
//     const waitMs = OTP_RESEND_COOLDOWN_MS - (Date.now() - prev.createdAt);
//     if (waitMs > 0) {
//       return res.status(429).json({
//         error: 'cooldown',
//         retryAfterSeconds: Math.ceil(waitMs / 1000),
//         message: `Please wait ${Math.ceil(waitMs / 1000)}s before requesting a new code.`,
//       });
//     }
//     otpChallenges.delete(previousChallengeId);
//   }

//   const challengeId = crypto.randomUUID();
//   const result = await issueOtpChallenge({ map: otpChallenges, key: challengeId, email, name });
//   if (result.status !== 200) {
//     return res.status(result.status).json(result.body);
//   }

//   res.json({
//     challengeId,
//     maskedEmail: maskEmail(email),
//     expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
//     resendAfterSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
//     delivery: 'email',
//   });
// });

// app.post('/api/auth/2fa/verify', (req, res) => {
//   pruneOtpChallenges();
//   const challengeId = String(req.body?.challengeId || '').trim();
//   const result = verifyOtpFromMap(otpChallenges, challengeId, req.body?.code);
//   res.status(result.status).json(result.body);
// });

// app.get('/api/external-summary/status', (_q, res) => {
//   res.json(getSummaryStatus());
// });

// app.post('/api/external-summary', handleExternalSummary);

// const httpServer = http.createServer(app);
// const io = new Server(httpServer, {
//   cors: {
//     origin: corsOrigins,
//     methods: ['GET', 'POST'],
//     credentials: true,
//   },
// });
// const {
//   isUsernameTaken,
//   cleanUsername,
//   removeSavedRoomForEmail,
//   cancelRequestForEmail,
// } = attachGroupsChat(io);

// app.post('/api/groups/saved/remove', (req, res) => {
//   const email = String(req.body?.email || '').trim().toLowerCase();
//   const roomId = String(req.body?.roomId || '').trim();
//   if (!isValidEmail(email) || !roomId) {
//     return res.status(400).json({ ok: false, message: 'Invalid request.' });
//   }
//   const result = removeSavedRoomForEmail(email, roomId);
//   return res.status(result.ok ? 200 : 404).json(result);
// });

// app.post('/api/groups/request/cancel', (req, res) => {
//   const email = String(req.body?.email || '').trim().toLowerCase();
//   const requestId = String(req.body?.requestId || '').trim();
//   if (!isValidEmail(email) || !requestId) {
//     return res.status(400).json({ ok: false, message: 'Invalid request.' });
//   }
//   const result = cancelRequestForEmail(email, requestId);
//   return res.status(result.ok ? 200 : 404).json(result);
// });

// app.get('/api/username/check', (req, res) => {
//   const raw = String(req.query?.username || '');
//   const email = String(req.query?.email || '').trim().toLowerCase();
//   const clean = cleanUsername(raw);
//   if (!clean) {
//     return res.status(400).json({
//       available: false,
//       error: 'invalid_username',
//       message: 'Username must be 1–20 characters (no < or >).',
//     });
//   }
//   const taken = isUsernameTaken(clean, email);
//   return res.json({
//     available: !taken,
//     username: clean,
//     ...(taken
//       ? {
//           message: `Username "@${clean}" is already taken. Please choose another one.`,
//         }
//       : {}),
//   });
// });

// httpServer.listen(PORT,'0.0.0.0', () => {
//   const summary = getSummaryStatus();
//   console.log(
//     `Summary + Groups Socket API on :${PORT} (summary: ${summary.searchProvider || 'none'} + ${summary.aiProvider || 'none'})`
//   );
// });

/*
 * UNFILTERED U — external review summary backend.
 * Flow: validate -> cache/dedupe -> Serper web search -> Groq summarises ONLY the retrieved snippets -> JSON to React.
 * API keys come from environment variables and never reach the browser.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import nodemailer from 'nodemailer';
import { Server } from 'socket.io';
import { attachGroupsChat } from './groupsChat.js';
import {
  cleanUniversityName,
  getSummaryStatus,
  handleExternalSummary,
} from './summaryService.js';

const PORT = process.env.PORT || 8787;
const cleanName = cleanUniversityName;

/* ---------------- 2-step verification (6-digit OTP) ---------------- */
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const otpChallenges = new Map();
const emailOtpChallenges = new Map();
const otpHits = new Map();

const otpLimited = (ip) => {
  const now = Date.now();
  const arr = (otpHits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  otpHits.set(ip, arr);
  return arr.length > 12;
};

const pruneMap = (map) => {
  const now = Date.now();
  for (const [key, entry] of map) {
    if (entry.expiresAt <= now) map.delete(key);
  }
};

const pruneOtpChallenges = () => {
  pruneMap(otpChallenges);
  pruneMap(emailOtpChallenges);
};

const hashOtp = (code, salt) =>
  crypto.createHmac('sha256', salt).update(String(code)).digest('hex');

const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email).split('@');
  if (!domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
};

const isValidEmail = (email) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);

let mailTransporter = null;
let mailTransporterKey = '';

const isSmtpConfigured = () =>
  Boolean(
    String(process.env.SMTP_EMAIL || '').trim() &&
    String(process.env.SMTP_APP_PASSWORD || '').trim()
  );

const isResendConfigured = () =>
  Boolean(
    String(process.env.RESEND_API_KEY || '').trim() &&
    String(process.env.OTP_FROM_EMAIL || '').trim()
  );

const isOtpConfigured = () => isResendConfigured() || isSmtpConfigured();

function getMailTransporter() {
  const user = String(process.env.SMTP_EMAIL || '').trim();
  const pass = String(process.env.SMTP_APP_PASSWORD || '').replace(/\s+/g, '');
  const key = `${user}:${pass}`;

  if (!mailTransporter || mailTransporterKey !== key) {
    mailTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass },
    });
    mailTransporterKey = key;
  }

  return { transporter: mailTransporter, from: user };
}

/* ---------------- OTP EMAIL DELIVERY ---------------- */
async function sendOtpEmail(to, name, code) {
  // 1. Resend is preferred.
  if (isResendConfigured()) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: process.env.OTP_FROM_EMAIL,
        to: [to],
        subject: 'Your UNFILTERED U verification code',
        text: `Hi ${name || 'there'},\n\nYour 6-digit UNFILTERED U verification code is: ${code}\nThis code expires in 5 minutes.\n`,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!r.ok) {
      const errorDetails = await r.text();
      throw new Error(`Resend error ${r.status}: ${errorDetails}`);
    }

    return true;
  }

  // 2. SMTP is used only when Resend is not configured.
  if (isSmtpConfigured()) {
    const { transporter, from } = getMailTransporter();
    const safeName = cleanName(name || '') || 'there';

    await transporter.sendMail({
      from: `"UNFILTERED U" <${from}>`,
      to,
      subject: 'Your UNFILTERED U verification code',
      text: `Hi ${safeName},\n\nYour 6-digit UNFILTERED U verification code is: ${code}\n\nThis code expires in 5 minutes. If you did not request this code, you can safely ignore this email.\n`,
      html: `<div style="font-family:Inter,Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#0e1322;color:#f4f6ff;border-radius:16px;border:1px solid #262d47;">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#9ea6c8;">UNFILTERED U</p>
        <h2 style="margin:0 0 12px;font-size:20px;">Verify your login</h2>
        <p style="margin:0 0 18px;color:#c7cde6;line-height:1.5;">Hi ${safeName}, enter this 6-digit code to finish 2-step verification:</p>
        <div style="font-size:28px;font-weight:800;letter-spacing:0.22em;text-align:center;padding:14px 16px;border-radius:12px;background:#161d34;border:1px solid #8b7cff;color:#ffffff;">${code}</div>
        <p style="margin:16px 0 0;font-size:12px;color:#9ea6c8;">Expires in 5 minutes. Never share this code with anyone.</p>
      </div>`,
    });

    return true;
  }

  return false;
}

async function issueOtpChallenge({ map, key, email, name }) {
  const prev = map.get(key);

  if (prev) {
    const waitMs = OTP_RESEND_COOLDOWN_MS - (Date.now() - prev.createdAt);

    if (waitMs > 0) {
      const waitSec = Math.ceil(waitMs / 1000);

      return {
        status: 429,
        body: {
          ok: false,
          error: 'cooldown',
          retryAfterSeconds: waitSec,
          message: `Please wait ${waitSec}s before requesting a new code.`,
        },
      };
    }

    map.delete(key);
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const now = Date.now();

  try {
    await sendOtpEmail(email, name, code);
  } catch (e) {
    console.error('OTP email send failed:', e.message);

    return {
      status: 502,
      body: {
        ok: false,
        error: 'email_send_failed',
        message: 'Could not send verification email. Check your email provider configuration and server logs.',
      },
    };
  }

  const entry = {
    key,
    email,
    salt,
    codeHash: hashOtp(code, salt),
    createdAt: now,
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
  };

  map.set(key, entry);
  return { status: 200, entry };
}

function verifyOtpFromMap(map, key, rawCode) {
  const code = String(rawCode || '').replace(/\D/g, '').slice(0, 6);

  if (!key || code.length !== 6) {
    return {
      status: 400,
      body: {
        verified: false,
        error: 'bad_request',
        message: 'Enter the 6-digit verification code.',
      },
    };
  }

  const entry = map.get(key);

  if (!entry) {
    return {
      status: 410,
      body: {
        verified: false,
        error: 'expired',
        message: 'Verification code expired. Please request a new code.',
      },
    };
  }

  if (entry.attempts >= OTP_MAX_ATTEMPTS) {
    map.delete(key);

    return {
      status: 429,
      body: {
        verified: false,
        error: 'too_many_attempts',
        message: 'Too many wrong attempts. Request a new code.',
      },
    };
  }

  const expected = Buffer.from(entry.codeHash, 'hex');
  const actual = Buffer.from(hashOtp(code, entry.salt), 'hex');
  const match = expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual);

  if (!match) {
    entry.attempts += 1;
    const attemptsRemaining = Math.max(0, OTP_MAX_ATTEMPTS - entry.attempts);

    if (attemptsRemaining === 0) {
      map.delete(key);

      return {
        status: 429,
        body: {
          verified: false,
          error: 'too_many_attempts',
          message: 'Too many wrong attempts. Request a new code.',
        },
      };
    }

    return {
      status: 400,
      body: {
        verified: false,
        error: 'invalid_code',
        attemptsRemaining,
        message: `Incorrect code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`,
      },
    };
  }

  map.delete(key);

  return {
    status: 200,
    body: {
      verified: true,
      email: entry.email,
      verifiedAt: new Date().toISOString(),
    },
  };
}

/* ---------------- routes ---------------- */
const corsOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((s) => s.trim()).filter(Boolean)
  : true;

const app = express();

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (corsOrigins === true && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (Array.isArray(corsOrigins) && origin && corsOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.sendStatus(204);

  return next();
});

app.use(express.json({ limit: '2kb' }));

/* ---------------- health check ---------------- */
const healthPayload = () => ({
  ok: true,
  service: 'unfiltered-u-api',
  uptimeSeconds: Math.round(process.uptime()),
  otp: {
    configured: isOtpConfigured(),
    provider: isResendConfigured() ? 'resend' : isSmtpConfigured() ? 'smtp' : null,
  },
  summary: getSummaryStatus(),
});

app.get('/', (_req, res) => {
  res.json(healthPayload());
});

app.get('/health', (_req, res) => {
  res.json(healthPayload());
});

app.get('/api/auth/2fa/status', (_req, res) => {
  res.json({ configured: isOtpConfigured() });
});

/* ---------------- email OTP routes ---------------- */
app.post('/api/otp/send', async (req, res) => {
  if (!isOtpConfigured()) {
    return res.status(503).json({
      ok: false,
      error: 'email_not_configured',
      message: 'Email verification is not configured. Add RESEND_API_KEY and OTP_FROM_EMAIL, or SMTP_EMAIL and SMTP_APP_PASSWORD.',
    });
  }

  if (otpLimited(req.ip)) {
    return res.status(429).json({
      ok: false,
      error: 'rate_limited',
      message: 'Too many OTP requests. Please wait a minute.',
    });
  }

  pruneOtpChallenges();

  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = cleanName(req.body?.name || '');

  if (!isValidEmail(email)) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_email',
      message: 'Please provide a valid email address.',
    });
  }

  const result = await issueOtpChallenge({
    map: emailOtpChallenges,
    key: email,
    email,
    name,
  });

  if (result.status !== 200) {
    return res.status(result.status).json(result.body);
  }

  res.json({
    ok: true,
    maskedEmail: maskEmail(email),
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    resendAfterSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
  });
});

app.post('/api/otp/verify', (req, res) => {
  pruneOtpChallenges();

  const email = String(req.body?.email || '').trim().toLowerCase();
  const result = verifyOtpFromMap(emailOtpChallenges, email, req.body?.code);

  res.status(result.status).json(result.body);
});

/* ---------------- authentication 2FA routes ---------------- */
app.post('/api/auth/2fa/request', async (req, res) => {
  if (!isOtpConfigured()) {
    return res.status(503).json({
      error: 'email_not_configured',
      message: 'Email verification is not configured. Add RESEND_API_KEY and OTP_FROM_EMAIL, or SMTP_EMAIL and SMTP_APP_PASSWORD.',
    });
  }

  if (otpLimited(req.ip)) {
    return res.status(429).json({
      error: 'rate_limited',
      message: 'Too many OTP requests. Please wait a minute.',
    });
  }

  pruneOtpChallenges();

  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = cleanName(req.body?.name || '');
  const previousChallengeId = String(req.body?.previousChallengeId || '');

  if (!isValidEmail(email)) {
    return res.status(400).json({
      error: 'invalid_email',
      message: 'Please provide a valid email address.',
    });
  }

  if (previousChallengeId && otpChallenges.has(previousChallengeId)) {
    const prev = otpChallenges.get(previousChallengeId);
    const waitMs = OTP_RESEND_COOLDOWN_MS - (Date.now() - prev.createdAt);

    if (waitMs > 0) {
      return res.status(429).json({
        error: 'cooldown',
        retryAfterSeconds: Math.ceil(waitMs / 1000),
        message: `Please wait ${Math.ceil(waitMs / 1000)}s before requesting a new code.`,
      });
    }

    otpChallenges.delete(previousChallengeId);
  }

  const challengeId = crypto.randomUUID();

  const result = await issueOtpChallenge({
    map: otpChallenges,
    key: challengeId,
    email,
    name,
  });

  if (result.status !== 200) {
    return res.status(result.status).json(result.body);
  }

  res.json({
    challengeId,
    maskedEmail: maskEmail(email),
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    resendAfterSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    delivery: 'email',
  });
});

app.post('/api/auth/2fa/verify', (req, res) => {
  pruneOtpChallenges();

  const challengeId = String(req.body?.challengeId || '').trim();
  const result = verifyOtpFromMap(otpChallenges, challengeId, req.body?.code);

  res.status(result.status).json(result.body);
});

/* ---------------- external summary routes ---------------- */
app.get('/api/external-summary/status', (_q, res) => {
  res.json(getSummaryStatus());
});

app.post('/api/external-summary', handleExternalSummary);

/* ---------------- HTTP + Socket.IO ---------------- */
const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

const {
  isUsernameTaken,
  cleanUsername,
  removeSavedRoomForEmail,
  cancelRequestForEmail,
} = attachGroupsChat(io);

/* ---------------- groups routes ---------------- */
app.post('/api/groups/saved/remove', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const roomId = String(req.body?.roomId || '').trim();

  if (!isValidEmail(email) || !roomId) {
    return res.status(400).json({
      ok: false,
      message: 'Invalid request.',
    });
  }

  const result = removeSavedRoomForEmail(email, roomId);

  return res.status(result.ok ? 200 : 404).json(result);
});

app.post('/api/groups/request/cancel', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const requestId = String(req.body?.requestId || '').trim();

  if (!isValidEmail(email) || !requestId) {
    return res.status(400).json({
      ok: false,
      message: 'Invalid request.',
    });
  }

  const result = cancelRequestForEmail(email, requestId);

  return res.status(result.ok ? 200 : 404).json(result);
});

app.get('/api/username/check', (req, res) => {
  const raw = String(req.query?.username || '');
  const email = String(req.query?.email || '').trim().toLowerCase();
  const clean = cleanUsername(raw);

  if (!clean) {
    return res.status(400).json({
      available: false,
      error: 'invalid_username',
      message: 'Username must be 1–20 characters (no < or >).',
    });
  }

  const taken = isUsernameTaken(clean, email);

  return res.json({
    available: !taken,
    username: clean,
    ...(taken
      ? {
          message: `Username "@${clean}" is already taken. Please choose another one.`,
        }
      : {}),
  });
});

/* ---------------- start server ---------------- */
httpServer.listen(PORT, '0.0.0.0', () => {
  const summary = getSummaryStatus();

  console.log(
    `Summary + Groups Socket API on :${PORT} (summary: ${summary.searchProvider || 'none'} + ${summary.aiProvider || 'none'})`
  );
});
