import { createContext, useContext, useState, ReactNode } from "react";
import { api } from "../lib/api";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface AuthContextValue {
  user: CurrentUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(() => {
    const raw = localStorage.getItem("medcore_user");
    return raw ? JSON.parse(raw) : null;
  });

  async function login(email: string, password: string) {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("medcore_token", data.token);
    localStorage.setItem("medcore_user", JSON.stringify(data.user));
    setUser(data.user);
  }

  function logout() {
    api.post("/auth/logout").catch(() => void 0);
    localStorage.removeItem("medcore_token");
    localStorage.removeItem("medcore_user");
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

// Role → sidebar item visibility map, mirrors server-side RBAC (section 3–4 of the spec).
export const ROLE_MENU: Record<string, string[]> = {
  STAFF: ["patients", "registration", "appointments", "queue"],
  NURSE: ["queue", "patients", "appointments"],
  DOCTOR: ["emr", "patients", "appointments", "lab", "rx-templates"],
  ADMIN: ["admin-users", "admin-departments", "admin-medications", "admin-lab-tests", "admin-icd10", "admin-options", "rx-templates"],
  PATIENT: ["portal"],
};

export function canSee(role: string | undefined, key: string) {
  if (!role) return false;
  const allowed = ROLE_MENU[role] || [];
  return allowed.includes("*") || allowed.includes(key);
}
