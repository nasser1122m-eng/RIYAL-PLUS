// The visitor, without an account: what they told us (their name, their cards) is kept in their browser.
import { useCallback, useEffect, useState } from "react";
import { clearDeviceData, currentUser, onUserChange } from "@/app/api/base44Client";

export function AuthProvider({ children }) {
  return children;
}

export function useAuth() {
  const [user, setUser] = useState(() => currentUser());
  useEffect(() => onUserChange(() => setUser(currentUser())), []);
  const logout = useCallback(() => {
    clearDeviceData();
    window.location.assign("/");
  }, []);
  return { user, isAuthenticated: true, isLoadingAuth: false, authError: null, refresh: async () => user, logout, navigateToLogin: () => {} };
}
