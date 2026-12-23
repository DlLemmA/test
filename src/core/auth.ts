// ============================================
// Magic-link auth state. The app shell mounts before auth settles, so the
// router guard awaits waitForAuth() instead of flashing the sign-in screen
// while the stored session or PKCE callback is still being exchanged.
// ============================================

import type { AuthError, Session } from "@supabase/supabase-js";
import { shallowRef } from "vue";
import { clearTestStore } from "./testStore";
import { seedDemoTestStoreIfEmpty } from "./testSeed";
import { getSupabaseClient, redirectUrl } from "./supabase";
import { isTestMode, setTestMode } from "./testMode";

const TEST_SESSION = {
  access_token: "e2e",
  token_type: "bearer",
  expires_in: 3600,
  refresh_token: "e2e",
  user: { id: "e2e-user", email: "e2e@example.test" },
} as unknown as Session;

export const authSession = shallowRef<Session | null>(null);
export const authReady = shallowRef(false);

let unsubscribe: (() => void) | null = null;
let authInitStarted = false;
let authReadyWaiter: (() => void) | null = null;

function markAuthReady(): void {
  authReady.value = true;
  authReadyWaiter?.();
  authReadyWaiter = null;
}

/** Resolves once the initial auth check has settled (or immediately if it never started). */
export function waitForAuth(): Promise<void> {
  if (authReady.value || !authInitStarted) return Promise.resolve();
  return new Promise((resolve) => {
    authReadyWaiter = resolve;
  });
}

export function isTestSession(): boolean {
  return isTestMode();
}

export function enableTestSession(): void {
  setTestMode(true);
  seedDemoTestStoreIfEmpty();
  authSession.value = TEST_SESSION;
  markAuthReady();
}

function authMessage(error: AuthError): Error {
  return new Error(error.message || "Ошибка входа");
}

export async function initAuth(): Promise<void> {
  authInitStarted = true;
  authReady.value = false;

  if (isTestSession()) {
    seedDemoTestStoreIfEmpty();
    authSession.value = TEST_SESSION;
    markAuthReady();
    return;
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw authMessage(error);
    authSession.value = data.session;

    unsubscribe?.();
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      authSession.value = session;
      if (!session) clearTestStore();
    });
    unsubscribe = () => subscription.subscription.unsubscribe();
  } finally {
    // The guard must stop waiting even when the check failed; the caller
    // decides whether to show an error or the sign-in screen.
    markAuthReady();
  }
}

export async function sendMagicLink(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectUrl() },
  });
  if (error) throw authMessage(error);
}

export async function signOut(): Promise<void> {
  const wasTestSession = isTestSession();
  setTestMode(false);
  if (!wasTestSession) await getSupabaseClient().auth.signOut();
  authSession.value = null;
  clearTestStore();
}
