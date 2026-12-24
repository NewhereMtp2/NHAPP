import * as React from "react";

import { authClient } from "@/lib/auth-client";
import { ApiError, apiFetch } from "@/lib/api";
import {
  type SignupConsent,
  clearConsent,
  pendingConsent,
} from "@/lib/signup-consent";
import { queryClient } from "@/lib/query-client";

// Real auth = self-hosted GoTrue session (ADR-039). After login we call POST /auth/sync,
// which provisions the local user and returns the authoritative roles. The server remains
// the source of truth for access (ADR-014/037); these roles only drive UI gating.
export type Role =
  | "anonymous"
  | "user"
  | "partner_admin"
  | "partner_member"
  | "admin"
  | "super_admin";

interface SyncResponse {
  roles: string[];
  mfa_required?: boolean;
}

export interface AuthState {
  roles: Role[];
  loading: boolean;
  /** An admin whose session has not passed two-factor yet (ADR-111). */
  mfaRequired: boolean;
  hasRole: (role: Role) => boolean;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null }>;
  /** Passwordless (ADR-092): one email carrying a magic link AND a 6-digit code. */
  requestEmailCode: (
    email: string,
    options?: { locale?: string; displayName?: string },
  ) => Promise<{ error: string | null }>;
  verifyEmailCode: (
    email: string,
    code: string,
  ) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  /** True when a signed-in identity has no account yet and must tick 18+ / CGU first. */
  consentRequired: boolean;
  giveConsent: (consent: SignupConsent) => Promise<Role[]>;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<Role[]>;
  // Password recovery via GoTrue (ADR-039): email a reset link, then set the new password
  // from the recovery session GoTrue establishes when the link is followed.
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (password: string) => Promise<{ error: string | null }>;
}

const AuthContext = React.createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [roles, setRoles] = React.useState<Role[]>(["anonymous"]);
  const [loading, setLoading] = React.useState(true);

  const [consentRequired, setConsentRequired] = React.useState(false);
  const [mfaRequired, setMfaRequired] = React.useState(false);

  // The consent parked by the sign-up screen rides along the first sync (ADR-092); the server
  // only reads it when this sync creates the account.
  const sync = React.useCallback(
    async (consent?: SignupConsent): Promise<Role[]> => {
      const body = consent ?? pendingConsent();
      try {
        const me = await apiFetch<SyncResponse>("/auth/sync", {
          method: "POST",
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        clearConsent();
        setConsentRequired(false);
        const next = (me.roles as Role[]) ?? ["user"];
        setMfaRequired(Boolean(me.mfa_required));
        setRoles(next);
        return next;
      } catch (err) {
        setConsentRequired(
          err instanceof ApiError &&
            err.problem.code === "adult_confirmation_required",
        );
        setRoles(["anonymous"]);
        return ["anonymous"];
      }
    },
    [],
  );

  // Single sync source: onAuthStateChange delivers the initial session (INITIAL_SESSION) on
  // subscribe, so we don't also call getSession() — that double-fired POST /auth/sync. Dedup by
  // access token so repeated events (SIGNED_IN/TOKEN_REFRESHED) for the same session don't resync.
  const lastToken = React.useRef<string | null>(null);
  React.useEffect(() => {
    const { data: sub } = authClient.onAuthStateChange((_event, session) => {
      const token = session?.access_token ?? null;
      if (token && token !== lastToken.current) {
        lastToken.current = token;
        void sync().finally(() => setLoading(false));
      } else {
        if (!token) {
          lastToken.current = null;
          setRoles(["anonymous"]);
        }
        setLoading(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [sync]);

  const value = React.useMemo<AuthState>(
    () => ({
      roles,
      loading,
      mfaRequired,
      hasRole: (role) => roles.includes(role),
      signIn: async (email, password) => {
        // Log in from a clean slate: if a previous session is still around (e.g. switching from a
        // partner to an admin account without signing out first), its token/roles must not linger
        // and mis-drive the post-login redirect. Clears the stale server-state cache too.
        await authClient.signOut();
        queryClient.clear();
        const { error } = await authClient.signInWithPassword({
          email,
          password,
        });
        return { error: error?.message ?? null };
      },
      signUp: async (email, password) => {
        const { error } = await authClient.signUp({ email, password });
        return { error: error?.message ?? null };
      },
      signOut: async () => {
        await authClient.signOut();
        setRoles(["anonymous"]);
        // Server-state cache is keyed globally (["me"], ["profile"], …), not per user. Without
        // this, the next account to log in reads the previous user's cached data — the avatar
        // and name stay stale until each query happens to refetch.
        queryClient.clear();
      },
      refreshRoles: () => sync(),
      consentRequired,
      giveConsent: (consent) => sync(consent),
      requestEmailCode: async (email, options) => {
        const { error } = await authClient.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              ...(options?.locale ? { locale: options.locale } : {}),
              ...(options?.displayName
                ? { display_name: options.displayName }
                : {}),
            },
          },
        });
        return { error: error ? (error.code ?? error.message) : null };
      },
      verifyEmailCode: async (email, code) => {
        const { error } = await authClient.verifyOtp({
          email,
          token: code,
          type: "email",
        });
        return { error: error ? (error.code ?? error.message) : null };
      },
      signInWithGoogle: async () => {
        const { error } = await authClient.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            scopes: "email profile",
          },
        });
        return { error: error?.message ?? null };
      },
      requestPasswordReset: async (email) => {
        const { error } = await authClient.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        return { error: error?.message ?? null };
      },
      updatePassword: async (password) => {
        const { error } = await authClient.updateUser({ password });
        return { error: error?.message ?? null };
      },
    }),
    [roles, loading, mfaRequired, sync, consentRequired],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
