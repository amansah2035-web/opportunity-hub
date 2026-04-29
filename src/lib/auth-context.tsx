import type { ReactNode } from "react";

/**
 * Authentication has been removed. This module exposes a stub auth context so
 * existing components that imported `useAuth` keep compiling and behave as if
 * a single shared "System" user is always logged in.
 */

const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000001";

const fakeUser = {
  id: SYSTEM_USER_ID,
  email: "system@public.local",
  user_metadata: { display_name: "System" },
} as unknown as { id: string; email: string; user_metadata: Record<string, unknown> };

const fakeSession = {
  user: fakeUser,
  access_token: "public",
} as unknown as { user: typeof fakeUser; access_token: string };

const value = {
  session: fakeSession,
  user: fakeUser,
  loading: false,
  signOut: async () => {
    /* no-op — auth removed */
  },
};

export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAuth() {
  return value;
}
