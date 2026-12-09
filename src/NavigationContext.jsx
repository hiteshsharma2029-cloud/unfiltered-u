import { useCallback, useEffect, useMemo } from "react";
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

  useEffect(() => {
    syncGroupsSocket(user);
  }, [user]);

  const navigate = useCallback(
    (pageId) => {
      if (pageId === "home" || pageId === "login") {
        dispatch(setActivePage(pageId));
        return;
      }

      if (!user) {
        dispatch(setActivePage("login"));
        return;
      }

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
      dispatch(loginUser(userData));
    },
    [dispatch]
  );

  const logout = useCallback(() => {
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
    ]
  );

  return (
    <NavContext.Provider value={value}>
      {children}
    </NavContext.Provider>
  );
}

export default NavigationProvider;
