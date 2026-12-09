import { useEffect, useRef, useState } from 'react';
import './Login.css';

const DOMAIN = '@chitkara.edu.in';
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

function isInStudentList(email, students) {
  const wanted = email.trim().toLowerCase();

  return students.some(
    (student) =>
      student &&
      typeof student.email === 'string' &&
      student.email.trim().toLowerCase() === wanted
  );
}

function checkGmailEmail(input) {
  const email = input.value.trim();

  if (email === '') return 'Enter your email';

  if (!/^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(email)) {
    return 'Enter a valid Gmail address, e.g. name@gmail.com';
  }

  return '';
}

function checkUniversityEmail(input, students) {
  if (input.value.trim() === '') return 'Enter your university email';

  if (!input.checkValidity()) return 'Enter a valid university email';

  if (!input.value.trim().toLowerCase().endsWith(DOMAIN)) {
    return 'Use your @chitkara.edu.in email';
  }

  if (!isInStudentList(input.value, students)) {
    return 'Email does not exist';
  }

  return '';
}

function checkUsername(value) {
  const clean = String(value || '').trim();
  if (clean === '') return '';
  if (!/^[a-z0-9_]{3,20}$/i.test(clean)) {
    return 'Use 3–20 letters, numbers or underscores.';
  }
  return '';
}

const EMPTY = {
  name: '',
  username: '',
  email: '',
  university: '',
  collegeEmail: '',
  personalEmail: '',
  semester: '',
};

const emptyOtpState = () => ({
  sent: false,
  verified: false,
  code: '',
  loading: false,
  error: '',
  cooldown: 0,
});

async function requestEmailOtp(email, name) {
  const response = await fetch('/api/otp/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name }),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok && data.ok, data };
}

async function verifyEmailOtp(email, code) {
  const response = await fetch('/api/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code }),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok && data.verified, data };
}

export default function Login({ onContinue }) {
  const [mode, setMode] = useState('new');
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(null);
  const [loginResult, setLoginResult] = useState(null);

  const [students, setStudents] = useState([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [studentsLoadError, setStudentsLoadError] = useState(false);

  const [otp, setOtp] = useState({
    email: emptyOtpState(),
    collegeEmail: emptyOtpState(),
  });
  const cooldownTimers = useRef({});

  useEffect(() => {
    const timers = cooldownTimers.current;
    return () => {
      Object.values(timers).forEach(clearInterval);
    };
  }, []);

  useEffect(() => {
    fetch('/students.json')
      .then((response) => {
        if (!response.ok) {
          throw new Error('Unable to load student records');
        }

        return response.json();
      })
      .then((data) => {
        setStudents(Array.isArray(data.students) ? data.students : []);
        setStudentsLoaded(true);
        setStudentsLoadError(false);
      })
      .catch(() => {
        setStudentsLoaded(false);
        setStudentsLoadError(true);
      });
  }, []);

  const clearTimers = () => {
    Object.values(cooldownTimers.current).forEach(clearInterval);
    cooldownTimers.current = {};
  };

  const set = (key) => (e) => {
    setValues({ ...values, [key]: e.target.value });
    setErrors({ ...errors, [key]: '' });
  };

  const setEmail = (key, check) => (e) => {
    const input = e.target;

    setValues({ ...values, [key]: input.value });

    setErrors({
      ...errors,
      [key]: input.value.trim() === '' ? '' : check(input),
    });
  };

  const switchMode = (next) => {
    setMode(next);
    setErrors({});
    setOtp({
      email: emptyOtpState(),
      collegeEmail: emptyOtpState(),
    });
    clearTimers();
  };

  const sendOtp = async (fieldKey, targetEmail) => {
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail) return;

    if (fieldKey === 'collegeEmail') {
      if (!studentsLoaded) {
        setErrors((prev) => ({
          ...prev,
          collegeEmail: studentsLoadError
            ? 'Unable to load student records. Refresh the page and try again.'
            : 'Student records are still loading. Please try again.',
        }));
        return;
      }
      if (!cleanEmail.toLowerCase().endsWith(DOMAIN)) {
        setErrors((prev) => ({ ...prev, collegeEmail: 'Use your @chitkara.edu.in email' }));
        return;
      }
      if (!isInStudentList(cleanEmail, students)) {
        setErrors((prev) => ({ ...prev, collegeEmail: 'Email does not exist' }));
        return;
      }
    }

    setOtp((prev) => ({
      ...prev,
      [fieldKey]: { ...prev[fieldKey], loading: true, error: '' },
    }));

    try {
      const { ok, data } = await requestEmailOtp(cleanEmail, values.name.trim());
      if (!ok) {
        if (data?.error === 'email_not_found' && fieldKey === 'collegeEmail') {
          setErrors((prev) => ({
            ...prev,
            collegeEmail: data?.message || 'Email does not exist',
          }));
        }
        const retrySec = Number(data?.retryAfterSeconds) || 0;
        setOtp((prev) => ({
          ...prev,
          [fieldKey]: {
            ...prev[fieldKey],
            loading: false,
            error: data?.message || 'Failed to send OTP.',
            ...(retrySec > 0 ? { cooldown: retrySec } : {}),
          },
        }));
        return;
      }

      const cooldownSec = Number(data?.resendAfterSeconds) || 60;
      setOtp((prev) => ({
        ...prev,
        [fieldKey]: {
          ...prev[fieldKey],
          loading: false,
          sent: true,
          cooldown: cooldownSec,
        },
      }));

      if (cooldownTimers.current[fieldKey]) {
        clearInterval(cooldownTimers.current[fieldKey]);
      }

      cooldownTimers.current[fieldKey] = setInterval(() => {
        setOtp((prev) => {
          const nextCooldown = prev[fieldKey].cooldown - 1;
          if (nextCooldown <= 0) {
            clearInterval(cooldownTimers.current[fieldKey]);
            delete cooldownTimers.current[fieldKey];
          }
          return {
            ...prev,
            [fieldKey]: {
              ...prev[fieldKey],
              cooldown: Math.max(0, nextCooldown),
            },
          };
        });
      }, 1000);
    } catch {
      setOtp((prev) => ({
        ...prev,
        [fieldKey]: {
          ...prev[fieldKey],
          loading: false,
          error: 'Network error. Make sure the backend server is running and try again.',
        },
      }));
    }
  };

  const verifyOtp = async (fieldKey, targetEmail) => {
    const code = otp[fieldKey].code.trim();
    if (!code) return;

    setOtp((prev) => ({
      ...prev,
      [fieldKey]: { ...prev[fieldKey], loading: true, error: '' },
    }));

    try {
      const { ok, data } = await verifyEmailOtp(targetEmail.trim(), code);
      if (ok) {
        if (cooldownTimers.current[fieldKey]) {
          clearInterval(cooldownTimers.current[fieldKey]);
          delete cooldownTimers.current[fieldKey];
        }
        setErrors((prev) => ({ ...prev, [fieldKey]: '' }));
        setOtp((prev) => ({
          ...prev,
          [fieldKey]: {
            ...prev[fieldKey],
            loading: false,
            verified: true,
            error: '',
            cooldown: 0,
          },
        }));
      } else {
        setOtp((prev) => ({
          ...prev,
          [fieldKey]: {
            ...prev[fieldKey],
            loading: false,
            error: data?.message || 'Incorrect code.',
          },
        }));
      }
    } catch {
      setOtp((prev) => ({
        ...prev,
        [fieldKey]: {
          ...prev[fieldKey],
          loading: false,
          error: 'Network error. Please try again.',
        },
      }));
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();

    const form = e.target;
    const newErrors = {};

    if (mode === 'new') {
      newErrors.email = checkGmailEmail(form.elements.email);
      if (!newErrors.email && !otp.email.verified) {
        newErrors.email = otp.email.sent
          ? 'Please verify the OTP sent to your email before continuing.'
          : 'Please verify your email with an OTP before continuing.';
      }
    } else {
      newErrors.collegeEmail = studentsLoaded
        ? checkUniversityEmail(form.elements.collegeEmail, students)
        : studentsLoadError
          ? 'Unable to load student records. Refresh the page and try again.'
          : 'Student records are still loading. Please try again.';

      if (!newErrors.collegeEmail && !otp.collegeEmail.verified) {
        newErrors.collegeEmail = otp.collegeEmail.sent
          ? 'Please verify the OTP sent to your university email before continuing.'
          : 'Please verify your university email with an OTP before continuing.';
      }

      newErrors.personalEmail = checkGmailEmail(form.elements.personalEmail);
      newErrors.username = checkUsername(values.username);
    }

    setErrors(newErrors);

    if (
      newErrors.email ||
      newErrors.collegeEmail ||
      newErrors.personalEmail ||
      newErrors.username
    ) {
      return;
    }

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (mode === 'college') {
      const collegeEmail = values.collegeEmail.trim().toLowerCase();
      const username = values.username.trim().toLowerCase();

      setLoginResult({
        role: 'verifiedStudent',
        name: values.name.trim(),
        username,
        university: values.university.trim(),
        email: collegeEmail,
        collegeEmail,
        personalEmail: values.personalEmail.trim(),
        semester: values.semester,
        twoFactorVerified: true,
      });

      setSubmitted([
        ['Name', values.name.trim()],
        ['Username', username ? `@${username}` : 'Not set (name visible)'],
        ['University', values.university.trim()],
        ['University email', collegeEmail],
        ['Personal email', values.personalEmail.trim()],
        ['Semester', values.semester],
        ['Verification', '2-Step Verified'],
      ]);
    } else {
      setLoginResult({
        role: 'reader',
        name: values.name.trim(),
        email: values.email.trim(),
        twoFactorVerified: true,
      });

      setSubmitted([
        ['Name', values.name.trim()],
        ['Email', values.email.trim()],
        ['Verification', '2-Step Verified'],
      ]);
    }
  };

  const reset = () => {
    setValues(EMPTY);
    setErrors({});
    setSubmitted(null);
    setLoginResult(null);
    setOtp({
      email: emptyOtpState(),
      collegeEmail: emptyOtpState(),
    });
    clearTimers();
  };

  const renderOtpBlock = (fieldKey, emailValue) => {
    const state = otp[fieldKey];
    const hasFieldError = Boolean(errors[fieldKey] && !errors[fieldKey].includes('OTP'));
    const canVerify = state.sent && state.code.length === 6;

    return (
      <>
        {!state.verified && (
          <div className="otp-row">
            {state.sent && (
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6-digit OTP"
                aria-label="6-digit OTP"
                value={state.code}
                onChange={(e) =>
                  setOtp((prev) => ({
                    ...prev,
                    [fieldKey]: {
                      ...prev[fieldKey],
                      code: e.target.value.replace(/\D/g, '').slice(0, 6),
                      error: '',
                    },
                  }))
                }
              />
            )}

            <button
              type="button"
              className="otp-send-btn"
              disabled={
                !emailValue.trim() ||
                hasFieldError ||
                state.loading ||
                (!canVerify && state.cooldown > 0)
              }
              onClick={() =>
                canVerify
                  ? verifyOtp(fieldKey, emailValue)
                  : sendOtp(fieldKey, emailValue)
              }
            >
              {state.loading
                ? '…'
                : canVerify
                  ? 'Verify'
                  : state.cooldown > 0
                    ? `Resend (${state.cooldown}s)`
                    : state.sent
                      ? 'Resend OTP'
                      : 'Send OTP'}
            </button>
          </div>
        )}

        {state.sent && !state.verified && !state.error && (
          <p className="otp-info">
            OTP sent — check your inbox. Expires in 5 minutes.
          </p>
        )}

        {state.error && (
          <p className="otp-err" role="alert">
            {state.error}
          </p>
        )}

        {state.verified && (
          <p className="otp-verified-badge" role="status">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            Email verified
          </p>
        )}
      </>
    );
  };

  return (
    <main className="uu-login-page">
      <div className="wrapper">
        <header className="brand">
          <h1 className="wordmark" aria-label="UNFILTERED U">
            <span aria-hidden="true">U</span>
            <span className="script" aria-hidden="true">
              nfiltered
            </span>
            <span aria-hidden="true">U</span>
          </h1>

          <p className="tag">Because You Deserve Truth.</p>
        </header>

        <section className="card" aria-labelledby="title">
          {submitted ? (
            <div className="done">
              <div className="tick" aria-hidden="true">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </div>

              <h2 id="title">You’re in.</h2>
              <p>Welcome to UNFILTERED U.</p>

              <dl>
                {submitted.map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>

              {onContinue && (
                <button
                  type="button"
                  className="submit uu-login-continue"
                  onClick={() => onContinue(loginResult)}
                >
                  Continue to website
                </button>
              )}

              <button
                type="button"
                className="again"
                onClick={reset}
              >
                Start over
              </button>
            </div>
          ) : (
            <>
              <h2 id="title">Get started</h2>

              <p className="sub">
                Tell us who you are so we can set things up for you.
              </p>

              <div
                className="toggle"
                data-mode={mode}
                role="radiogroup"
                aria-label="I am a"
              >
                <span className="thumb" aria-hidden="true" />

                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'new'}
                  onClick={() => switchMode('new')}
                >
                  New Student
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'college'}
                  onClick={() => switchMode('college')}
                >
                  College Student
                </button>
              </div>

              <form
                onSubmit={onSubmit}
                noValidate
                autoComplete="on"
                key={mode}
              >
                <div className="fields">
                  <div className="field">
                    <label htmlFor="name">Name</label>

                    <input
                      id="name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      placeholder="Your full name"
                      required
                      value={values.name}
                      onChange={set('name')}
                    />
                  </div>

                  {mode === 'new' && (
                    <div
                      className={`field${errors.email ? ' invalid' : ''}`}
                    >
                      <label htmlFor="email">Email</label>

                      <input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        placeholder="you@example.com"
                        required
                        value={values.email}
                        onChange={(e) => {
                          setEmail('email', checkGmailEmail)(e);
                          setOtp((prev) => ({ ...prev, email: emptyOtpState() }));
                        }}
                        onBlur={(e) => {
                          if (e.target.value !== '') {
                            setErrors({
                              ...errors,
                              email: checkGmailEmail(e.target),
                            });
                          }
                        }}
                      />

                      {errors.email && (
                        <p className="err" role="alert">
                          {errors.email}
                        </p>
                      )}

                      {renderOtpBlock('email', values.email)}
                    </div>
                  )}

                  {mode === 'college' && (
                    <>
                      <div
                        className={`field${errors.username ? ' invalid' : ''}`}
                      >
                        <label htmlFor="username">
                          Username (optional)
                        </label>

                        <input
                          id="username"
                          name="username"
                          type="text"
                          autoComplete="username"
                          autoCapitalize="off"
                          spellCheck="false"
                          maxLength={20}
                          placeholder="e.g. quiet_senior"
                          value={values.username}
                          onChange={(e) => {
                            const val = e.target.value;
                            setValues({ ...values, username: val });
                            setErrors({
                              ...errors,
                              username: checkUsername(val),
                            });
                          }}
                        />

                        {errors.username && (
                          <p className="err" role="alert">
                            {errors.username}
                          </p>
                        )}

                        {!values.username.trim() && (
                          <p className="uu-privacy-warn" role="note">
                            If you do not enter a username, your personal
                            details with your real name will be shown to
                            others — sharing them is your responsibility, not
                            ours.
                          </p>
                        )}
                      </div>

                      <div className="field">
                        <label htmlFor="university">
                          University name
                        </label>

                        <input
                          id="university"
                          name="university"
                          type="text"
                          autoComplete="organization"
                          placeholder="Your university"
                          required
                          value={values.university}
                          onChange={set('university')}
                        />
                      </div>

                      <div
                        className={`field${
                          errors.collegeEmail ? ' invalid' : ''
                        }`}
                      >
                        <label htmlFor="collegeEmail">
                          University email
                        </label>

                        <input
                          id="collegeEmail"
                          name="collegeEmail"
                          type="email"
                          inputMode="email"
                          autoComplete="off"
                          spellCheck="false"
                          placeholder="abcd0614.becse25@chitkara.edu.in"
                          required
                          value={values.collegeEmail}
                          onChange={(e) => {
                            setEmail(
                              'collegeEmail',
                              (input) =>
                                studentsLoaded
                                  ? checkUniversityEmail(input, students)
                                  : studentsLoadError
                                    ? 'Unable to load student records. Refresh the page and try again.'
                                    : 'Student records are still loading. Please try again.'
                            )(e);
                            setOtp((prev) => ({
                              ...prev,
                              collegeEmail: emptyOtpState(),
                            }));
                          }}
                          onBlur={(e) => {
                            if (e.target.value !== '') {
                              setErrors({
                                ...errors,
                                collegeEmail: studentsLoaded
                                  ? checkUniversityEmail(e.target, students)
                                  : studentsLoadError
                                    ? 'Unable to load student records. Refresh the page and try again.'
                                    : 'Student records are still loading. Please try again.',
                              });
                            }
                          }}
                        />

                        {errors.collegeEmail && (
                          <p className="err" role="alert">
                            {errors.collegeEmail}
                          </p>
                        )}

                        {renderOtpBlock('collegeEmail', values.collegeEmail)}
                      </div>

                      <div
                        className={`field${
                          errors.personalEmail ? ' invalid' : ''
                        }`}
                      >
                        <label htmlFor="personalEmail">
                          Personal email
                        </label>

                        <input
                          id="personalEmail"
                          name="personalEmail"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          placeholder="you@example.com"
                          required
                          value={values.personalEmail}
                          onChange={setEmail('personalEmail', checkGmailEmail)}
                          onBlur={(e) => {
                            if (e.target.value !== '') {
                              setErrors({
                                ...errors,
                                personalEmail: checkGmailEmail(e.target),
                              });
                            }
                          }}
                        />

                        {errors.personalEmail && (
                          <p className="err" role="alert">
                            {errors.personalEmail}
                          </p>
                        )}
                      </div>

                      <div className="field">
                        <label htmlFor="semester">Semester</label>

                        <select
                          id="semester"
                          name="semester"
                          required
                          value={values.semester}
                          onChange={set('semester')}
                        >
                          <option value="" disabled>
                            Select semester
                          </option>

                          {SEMESTERS.map((semester) => (
                            <option key={semester} value={semester}>
                              Semester {semester}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>

                <button type="submit" className="submit">
                  Continue
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
