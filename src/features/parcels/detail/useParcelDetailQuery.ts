// Server state for a single parcel detail, owned by pinia-colada.
import { useQuery } from "@pinia/colada";
import { getParcelStatement } from "@/features/statements/service";
import type { ParcelStatement } from "@/features/statements/service";

export function useParcelDetailQuery(parcelId: number) {
  return useQuery({
    key: ["parcels", "detail", parcelId],
    query: async () => {
      if (!Number.isInteger(parcelId) || parcelId <= 0) return null;
      return getParcelStatement(parcelId);
    },
    enabled: Number.isInteger(parcelId) && parcelId > 0,
  });
}