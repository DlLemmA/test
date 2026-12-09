import type { PostgrestError } from "@supabase/supabase-js";
import { cloudError } from "./cloudErrors";
import { invalidateWorkspaceQueries } from "./workspace";

/** A zero-row update means another device won; refetch before reporting it. */
export async function throwWriteError(error: PostgrestError): Promise<never> {
  if (error.code === "PGRST116") invalidateWorkspaceQueries();
  throw cloudError(error);
}

export function requireData<T>(data: T | null): T {
  if (data === null) throw new Error("База не вернула сохранённую строку");
  return data;
}
