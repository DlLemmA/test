import { shallowRef } from "vue";
import { authReady, authSession, initAuth, signOut } from "@/core/auth";
import { toastState } from "@/core/state";
import { assertWorkspaceMember, WorkspaceAccessError } from "@/core/workspace";

/** Whether the database is ready to serve screen facts. */
export const dbReady = shallowRef(false);

/** Retryable startup failure shown in the shell while the session is kept. */
export const bootError = shallowRef<string | null>(null);
export const bootBusy = shallowRef(false);

function bootErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Не удалось подключиться к данным. Проверьте соединение и попробуйте ещё раз.";
}

/**
 * Runs the startup sequence in the background after the shell has mounted.
 * A transient network failure keeps the session and offers a retry; only a
 * confirmed non-member is signed out.
 */
export async function bootApp(): Promise<void> {
  if (bootBusy.value) return;
  bootBusy.value = true;
  bootError.value = null;
  try {
    if (!authReady.value) await initAuth();
    if (authSession.value) {
      await assertWorkspaceMember();
      dbReady.value = true;
    }
  } catch (error) {
    console.error("Failed to initialize app:", error);
    const message = bootErrorMessage(error);
    if (authSession.value && error instanceof WorkspaceAccessError) {
      toastState.add({ message, type: "error" });
      try {
        await signOut();
      } catch {
        authSession.value = null;
      }
    } else if (authSession.value) {
      bootError.value = message;
    } else {
      toastState.add({ message: "Ошибка инициализации: " + message, type: "error" });
    }
  } finally {
    bootBusy.value = false;
  }
}
