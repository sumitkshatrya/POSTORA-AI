import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getStoredToken, setStoredToken } from "@/lib/api";
import type { BusinessProfile, User } from "@/types";

interface AuthContextValue {
  user: User | null;
  businesses: BusinessProfile[];
  activeBusiness: BusinessProfile | null;
  isLoading: boolean;
  setActiveBusinessId: (id: string) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    timezone?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const ACTIVE_BIZ_KEY = "postora_active_business_id";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [businesses, setBusinesses] = useState<BusinessProfile[]>([]);
  const [activeBusinessId, setActiveBizState] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_BIZ_KEY)
  );
  const [isLoading, setIsLoading] = useState(true);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const { user: me } = await apiRequest<{ user: User }>("/auth/me");
      const { businesses: bizList } = await apiRequest<{ businesses: BusinessProfile[] }>("/business");
      setUser(me);
      setBusinesses(bizList);
      setActiveBizState((prev) => {
        if (prev && bizList.some((b) => b._id === prev)) return prev;
        const firstId = bizList[0]?._id || null;
        if (firstId) localStorage.setItem(ACTIVE_BIZ_KEY, firstId);
        return firstId;
      });
    } catch {
      setUser(null);
      setBusinesses([]);
      setStoredToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      void loadWorkspaceData();
    } else {
      setIsLoading(false);
    }
  }, [loadWorkspaceData]);

  const setActiveBusinessId = (id: string) => {
    localStorage.setItem(ACTIVE_BIZ_KEY, id);
    setActiveBizState(id);
  };

  const login = async (email: string, password: string): Promise<User> => {
    const data = await apiRequest<{ user: User; token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(data.token);
    await loadWorkspaceData();
    return data.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    timezone?: string;
  }): Promise<User> => {
    const data = await apiRequest<{ user: User; token: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredToken(data.token);
    await loadWorkspaceData();
    return data.user;
  };

  const logout = async (): Promise<void> => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken(null);
    localStorage.removeItem(ACTIVE_BIZ_KEY);
    setUser(null);
    setBusinesses([]);
    setActiveBizState(null);
  };

  const activeBusiness =
    businesses.find((b) => b._id === activeBusinessId) || businesses[0] || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        businesses,
        activeBusiness,
        isLoading,
        setActiveBusinessId,
        login,
        register,
        logout,
        refreshSession: loadWorkspaceData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
