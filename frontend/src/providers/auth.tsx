import * as React from "react";

import { authClient } from "@/lib/auth-client";
import { apiFetch } from "@/lib/api";

// Real auth = self-hosted GoTrue session (ADR-039). After login we call POST /auth/sync,
// which provisions the local user and returns the authoritative roles. The server remains
// the source of truth for access (ADR-014/037); these roles only drive UI gating.
export type Role = "anonymous" | "user" | "partner_admin" | "partner_member" | "admin" | "super_admin";

interface SyncResponse {
  roles: string[];
}

export interface AuthState {
  roles: Role[];
  loading: boolean;
  hasRole: (role: Role) => boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<Role[]>;
}

const AuthContext = React.createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [roles, setRoles] = React.useState<Role[]>(["anonymous"]);
  const [loading, setLoading] = React.useState(true);

  const sync = React.useCallback(async (): Promise<Role[]> => {
    try {
      const me = await apiFetch<SyncResponse>("/auth/sync", { method: "POST" });
      const next = (me.roles as Role[]) ?? ["user"];
      setRoles(next);
      return next;
    } catch {
      setRoles(["anonymous"]);
      return ["anonymous"];
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    authClient.getSession().then(async ({ data }) => {
      if (!active) return;
      if (data.session) await sync();
      setLoading(false);
    });
    const { data: sub } = authClient.onAuthStateChange((_event, session) => {
      if (session) void sync();
      else setRoles(["anonymous"]);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [sync]);

  const value = React.useMemo<AuthState>(
    () => ({
      roles,
      loading,
      hasRole: (role) => roles.includes(role),
      signIn: async (email, password) => {
        const { error } = await authClient.signInWithPassword({ email, password });
        return { error: error?.message ?? null };
      },
      signUp: async (email, password) => {
        const { error } = await authClient.signUp({ email, password });
        return { error: error?.message ?? null };
      },
      signOut: async () => {
        await authClient.signOut();
        setRoles(["anonymous"]);
      },
      refreshRoles: sync,
    }),
    [roles, loading, sync],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
