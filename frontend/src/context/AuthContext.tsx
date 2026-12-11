import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { authApi, SESSION_EXPIRED, type OwnerSignupPayload, type UserProfile } from "../api/client";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  // set when the session ran out mid-use, so we can send them back to the right login page
  expiredRole: "owner" | "operator" | null;
  refreshUser: () => Promise<void>;
  loginOwner: (email: string, password: string) => Promise<UserProfile>;
  loginOperator: (email: string, password: string) => Promise<UserProfile>;
  signupOwner: (payload: OwnerSignupPayload) => Promise<UserProfile>;
  logout: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [expiredRole, setExpiredRole] = useState<"owner" | "operator" | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  const refreshUser = async () => {
    try {
      const profile = await authApi.me();
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshUser();
  }, []);

  useEffect(() => {
    const onExpired = () => {
      if (!userRef.current) return;
      setExpiredRole(userRef.current.role);
      setUser(null);
    };
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
  }, []);

  const loginOwner = async (email: string, password: string) => {
    const res = await authApi.loginOwner(email, password);
    setExpiredRole(null);
    setUser(res.user);
    return res.user;
  };

  const loginOperator = async (email: string, password: string) => {
    const res = await authApi.loginOperator(email, password);
    setExpiredRole(null);
    setUser(res.user);
    return res.user;
  };

  const signupOwner = async (payload: OwnerSignupPayload) => {
    const res = await authApi.signupOwner(payload);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await authApi.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, expiredRole, refreshUser, loginOwner, loginOperator, signupOwner, logout, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
