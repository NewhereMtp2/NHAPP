import * as React from "react";

// Stub auth context. Real auth = Supabase session + JWT (J2 backend already issues a
// dev JWT). Roles drive which surfaces a user may see in the UI; the server is the
// source of truth for access (ADR-014/037).
export type Role = "anonymous" | "user" | "partner_admin" | "admin" | "super_admin";

export interface AuthState {
  roles: Role[];
  hasRole: (role: Role) => boolean;
}

const AuthContext = React.createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Stub: a logged-out visitor. Wired to the real session in a later increment.
  const value = React.useMemo<AuthState>(
    () => ({
      roles: ["anonymous"],
      hasRole: (role) => role === "anonymous",
    }),
    [],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
