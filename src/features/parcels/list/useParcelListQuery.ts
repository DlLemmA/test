// Server state for the parcel list, owned by pinia-colada.
import { defineQueryOptions, useQuery } from "@pinia/colada";
import { getParcelStatements } from "@/features/statements/service";
import { parcelKeys } from "@/core/queryKeys";
import { toParcelListRows } from "./model/parcelListFilter";

export const parcelListQuery = defineQueryOptions({
  key: parcelKeys.list(),
  query: async () => toParcelListRows(await getParcelStatements()),
});

export function useParcelListQuery() {
  return useQuery(parcelListQuery);
}
