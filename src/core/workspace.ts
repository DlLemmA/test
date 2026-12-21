import type { PostgrestError } from "@supabase/supabase-js";
import { useQueryCache } from "@pinia/colada";
import { customerKeys, parcelKeys } from "./queryKeys";
import { getActivePinia } from "pinia";
import { cloudError } from "./cloudErrors";
import { isTestSession } from "./auth";
import type { DbSnapshot } from "./dbSchema";
import type { Json } from "./supabase.types";
import { getSupabaseClient } from "./supabase";
import { replaceTestStore } from "./testStore";

function throwIfError(error: PostgrestError | null): void {
  if (error) throw cloudError(error);
}

/** The signed-in account is real, but it is not invited to this workspace. */
export class WorkspaceAccessError extends Error {
  constructor() {
    super("Этот аккаунт не добавлен в общий доступ");
    this.name = "WorkspaceAccessError";
  }
}

/** RLS is silent about missing membership; ask explicitly so the UI can explain it. */
export async function assertWorkspaceMember(): Promise<void> {
  if (isTestSession()) return;
  const { data, error } = await getSupabaseClient().rpc("is_workspace_member");
  throwIfError(error);
  if (data !== true) {
    throw new WorkspaceAccessError();
  }
}

/** Atomic remote replacement used by demo seed and deterministic fixtures. */
export async function replaceWorkspace(snapshotToReplace: DbSnapshot): Promise<void> {
  if (isTestSession()) {
    replaceTestStore(snapshotToReplace);
    return;
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc("replace_workspace", {
    p_snapshot: snapshotToReplace as unknown as Json,
  });
  throwIfError(error);
}

export function invalidateWorkspaceQueries(): void {
  if (!getActivePinia()) return;
  const queryCache = useQueryCache();
  void Promise.all([
    queryCache.invalidateQueries({ key: customerKeys.all }),
    queryCache.invalidateQueries({ key: parcelKeys.all }),
  ]).catch(() => undefined);
}
