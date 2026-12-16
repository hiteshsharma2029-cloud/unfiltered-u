import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { NavContext } from "./components/Navbar/Nanbar.jsx";
import {
  loginUser,
  logoutUser,
  markGroupsIntroSeen as markGroupsIntroSeenAction,
  setActivePage,
  setUserProfile,
} from "./store/appSlice.js";
import { syncGroupsSocket } from "./store/groupsSocket.js";

export function NavigationProvider({ children }) {
  const dispatch = useDispatch();
  const active = useSelector((state) => state.app.active);
  const user = useSelector((state) => state.app.user);
  const groupsIntroSeen = useSelector((state) => state.app.groupsIntroSeen);
  const [authModalSection, setAuthModalSection] = useState(null);

  useEffect(() => {
    syncGroupsSocket(user);
  }, [user]);

  const closeAuthModal = useCallback(() => {
    setAuthModalSection(null);
  }, []);

  const navigate = useCallback(
    (pageId) => {
      if (pageId === "home" || pageId === "login") {
        setAuthModalSection(null);
        dispatch(setActivePage(pageId));
        return;
      }

      if (!user) {
        if (pageId === "reviews" || pageId === "groups") {
          setAuthModalSection(pageId);
          return;
        }
        dispatch(setActivePage("login"));
        return;
      }

      setAuthModalSection(null);
      dispatch(setActivePage(pageId));
    },
    [dispatch, user]
  );

  const setUser = useCallback(
    (nextUser) => {
      dispatch(setUserProfile(nextUser));
    },
    [dispatch]
  );

  const login = useCallback(
    (userData) => {
      setAuthModalSection(null);
      dispatch(loginUser(userData));
    },
    [dispatch]
  );

  const logout = useCallback(() => {
    setAuthModalSection(null);
    dispatch(logoutUser());
  }, [dispatch]);

  const markGroupsIntroSeen = useCallback(() => {
    dispatch(markGroupsIntroSeenAction());
  }, [dispatch]);

  const value = useMemo(
    () => ({
      active,
      navigate,
      user,
      setUser,
      login,
      logout,
      groupsIntroSeen,
      markGroupsIntroSeen,
      authModalSection,
      closeAuthModal,
    }),
    [
      active,
      navigate,
      user,
      setUser,
      login,
      logout,
      groupsIntroSeen,
      markGroupsIntroSeen,
      authModalSection,
      closeAuthModal,
    ]
  );

  return (
    <NavContext.Provider value={value}>
      {children}
    </NavContext.Provider>
  );
}

export default NavigationProvider;
