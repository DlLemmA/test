// Server state for the parcel list, owned by pinia-colada.
import { defineQueryOptions, useQuery } from "@pinia/colada";
import { getParcelListFacts } from "@/features/statements/service";
import { parcelKeys } from "@/core/queryKeys";

export const parcelListQuery = defineQueryOptions({
  key: parcelKeys.list(),
  query: () => getParcelListFacts(),
});

export function useParcelListQuery() {
  return useQuery(parcelListQuery);
}
