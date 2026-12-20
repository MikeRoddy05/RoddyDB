import { useCallback, useEffect, useMemo, useState } from "react";

export function useAuth() {
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", { credentials: "include" })
      .then(async (response) => {
        if (response.status === 401) {
          if (active) setUser(null);
          return;
        }
        if (!response.ok) {
          throw new Error("Could not load authentication session");
        }
        const data = await response.json();
        if (active) setUser({ profile: data.profile });
      })
      .catch((reason) => {
        if (active) setError(reason);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signinRedirect = useCallback(() => {
    window.location.assign("/api/auth/login");
  }, []);

  const removeUser = useCallback(() => {
    window.location.assign("/api/auth/logout");
  }, []);

  return useMemo(() => ({
    error,
    isAuthenticated: Boolean(user),
    isLoading,
    removeUser,
    signinRedirect,
    user
  }), [error, isLoading, removeUser, signinRedirect, user]);
}
