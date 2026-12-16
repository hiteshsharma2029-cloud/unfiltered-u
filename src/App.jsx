import { Suspense, lazy, useContext, useEffect, useLayoutEffect, useState } from "react";
import Intro from "./Animation.jsx";

import GlobalBackground from "./global/GlobalBackground";
import Navbar, { NavContext } from "./components/Navbar/Nanbar.jsx";
import Button from "./components/ui/Button";

import Home from "./pages/Home.jsx";

import { NavigationProvider } from "./NavigationContext.jsx";

const Login = lazy(() => import("./pages/Login.jsx"));
const Review = lazy(() => import("./pages/Review.jsx"));
const Settings = lazy(() => import("./pages/Settings"));
const Groups = lazy(() => import("./pages/Groups.jsx"));

function PageLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        minHeight: "55vh",
        display: "grid",
        placeItems: "center",
        color: "var(--uu-text-muted, #9696a0)",
        fontSize: "0.95rem",
        fontWeight: 600,
        letterSpacing: "0.06em",
      }}
    >
      Loading…
    </div>
  );
}

function AccessNotice({ title, message, navigate, showLogin = true }) {
  return (
    <section
      className="uu-route-placeholder"
      aria-labelledby="uu-access-title"
      style={{
<<<<<<< HEAD
        width: "min(calc(100% - 32px), 1120px)",
        minHeight: "60vh",
        marginInline: "auto",
        paddingBlock: "clamp(48px, 10vh, 120px)",
=======
        width: "min(calc(100% - 48px), 1120px)",
        minHeight: "60vh",
        marginInline: "auto",
        paddingBlock: "clamp(72px, 12vh, 140px)",
>>>>>>> e2cd312f39e5b0146d2b22dff09645bd53889ec8
        color: "var(--uu-text, #fff)",
      }}
    >
      <p
        style={{
          margin: "0 0 14px",
          color: "var(--uu-text-muted, #9696a0)",
          fontSize: ".75rem",
          fontWeight: 700,
          letterSpacing: ".2em",
          textTransform: "uppercase",
        }}
      >
        UNFILTERED U
      </p>

      <h1
        id="uu-access-title"
        style={{
          margin: 0,
<<<<<<< HEAD
          fontSize: "clamp(1.75rem, 6vw, 3.5rem)",
          fontWeight: 800,
          letterSpacing: "-.04em",
          lineHeight: 1.1,
          overflowWrap: "break-word",
=======
          fontSize: "clamp(2rem, 5vw, 3.5rem)",
          fontWeight: 800,
          letterSpacing: "-.04em",
          lineHeight: 1.1,
>>>>>>> e2cd312f39e5b0146d2b22dff09645bd53889ec8
        }}
      >
        {title}
      </h1>

      <p
        style={{
          maxWidth: 620,
          marginTop: 18,
          color: "var(--uu-text-muted, #9696a0)",
          lineHeight: 1.7,
        }}
      >
        {message}
      </p>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          marginTop: 26,
        }}
      >
        <Button
          variant="secondary"
          onClick={() => navigate("home")}
        >
          Back to Home
        </Button>

        {showLogin && (
          <Button onClick={() => navigate("login")}>
            Switch account / Login
          </Button>
        )}
      </div>
    </section>
  );
}

function AuthRequiredModal({ section, onClose, onLogin }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const sectionLabel = section === "reviews" ? "Reviews" : "Your groups";

  return (
    <div
      className="uu-nav-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="uu-nav-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="uu-auth-modal-title"
      >
        <div className="uu-nav-modal-head">
          <div>
            <p className="uu-nav-modal-kicker">Login required</p>
            <h2 id="uu-auth-modal-title">Sign in to continue</h2>
          </div>
          <button
            type="button"
            className="uu-nav-modal-close"
            onClick={onClose}
            aria-label="Close login notice"
          >
            ✕
          </button>
        </div>

        <p className="uu-nav-modal-body">
          You cannot explore {sectionLabel} unless you are logged in. Please log
          in as a new student or verified college student first.
        </p>

        <div className="uu-nav-modal-actions">
          <button
            type="button"
            className="uu-nav-modal-btn secondary"
            onClick={onClose}
          >
            Close
          </button>
          <button
            type="button"
            className="uu-nav-modal-btn primary"
            onClick={onLogin}
          >
            Go to Login
          </button>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const {
    active,
    navigate,
    user,
    login,
    groupsIntroSeen,
    markGroupsIntroSeen,
    authModalSection,
    closeAuthModal,
  } = useContext(NavContext);

  useLayoutEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });
  }, [active]);

  let page;

  switch (active) {
    case "home":
      page = <Home />;
      break;

    case "login":
      page = <Login onContinue={login} />;
      break;

    case "reviews":
      page = user ? (
        <Review user={user} />
      ) : (
        <AccessNotice
          title="Login required"
          message="Log in to read college reviews and explore external review summaries."
          navigate={navigate}
        />
      );
      break;

    case "groups":
      page = user ? (
        <Groups
          user={user}
          introSeen={groupsIntroSeen}
          onIntroSeen={markGroupsIntroSeen}
        />
      ) : (
        <AccessNotice
          title="Login required"
          message="Log in as a new student or verified college student to create groups and message peers."
          navigate={navigate}
        />
      );
      break;

    case "settings":
      page = user ? (
        <Settings />
      ) : (
        <AccessNotice
          title="Login required"
          message="Log in to open Settings and manage your preferences."
          navigate={navigate}
        />
      );
      break;

    default:
      page = <Home />;
  }

  const blockedSection = !user
    ? authModalSection ||
      (active === "reviews" || active === "groups" ? active : null)
    : null;

  return (
    <div className="uu-app-shell">
      <GlobalBackground />

      <Navbar />

      <div className="uu-page-content" key={active}>
        <Suspense fallback={<PageLoader />}>{page}</Suspense>
      </div>

      {blockedSection && (
        <AuthRequiredModal
          section={blockedSection}
          onClose={() => {
            closeAuthModal();
            if (active === "reviews" || active === "groups") {
              navigate("home");
            }
          }}
          onLogin={() => {
            closeAuthModal();
            navigate("login");
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  const [showIntro, setShowIntro] = useState(true);

  return (
    <NavigationProvider>
      {showIntro ? (
        <Intro onComplete={() => setShowIntro(false)} />
      ) : (
        <AppContent />
      )}
    </NavigationProvider>
  );
}