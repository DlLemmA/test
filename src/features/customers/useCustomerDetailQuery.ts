// Server state for a single customer detail, owned by pinia-colada.
import { useQuery } from "@pinia/colada";
import { getCustomerStatement } from "@/features/statements/service";
import type { CustomerStatement } from "@/features/statements/service";

export function useCustomerDetailQuery(customerId: number) {
  return useQuery({
    key: ["customers", "detail", customerId],
    query: async () => {
      if (!Number.isInteger(customerId) || customerId <= 0) return null;
      return getCustomerStatement(customerId);
    },
    enabled: Number.isInteger(customerId) && customerId > 0,
  });
}
