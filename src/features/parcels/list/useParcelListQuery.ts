// Server state for the parcel list, owned by pinia-colada.
import { useQuery } from "@pinia/colada";
import { getParcelStatements } from "@/features/statements/service";
import { toParcelListRows } from "./model/parcelListFilter";

export function useParcelListQuery() {
  return useQuery({
    key: ["parcels", "list"],
    query: async () => toParcelListRows(await getParcelStatements()),
  });
}
